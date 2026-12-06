#!/usr/bin/env python3
"""Restyle a Kesarganj take with Wan2.1 VACE, driven by the game's own depth pass.

The game renders the blocking (actors, camera, light); this keeps that motion and lets the video
model paint the frames. Run on a Colab GPU (L4/A100 for 1.3B at 480p; A100 80 GB for 14B at 720p).

    # 1. depth pass (and the normal beauty take) from the game
    node film-shoot.cjs --film my-scene --passes depth --out takes/my-scene
    # 2. restyle
    pip install -U diffusers transformers accelerate ftfy imageio imageio-ffmpeg
    python vace_restyle.py --control takes/my-scene/depth.mp4 --beauty takes/my-scene/beauty.mp4 \
        --prompt "Kangra Pahari miniature painting, a village garden under a gulmohar tree, ..." \
        --out takes/my-scene/vace.mp4

Model: diffusers WanVACEPipeline, Wan-AI/Wan2.1-VACE-1.3B-diffusers (default) or -14B-diffusers.
VACE takes a control video plus a mask; mask 1 = generate guided by the control frames, mask 0 = keep
the given pixels. A long take is split into 81-frame chunks at 16 fps; each chunk after the first
keeps the last --overlap generated frames of the one before (mask 0) so the look carries across.
--beauty adds the take's first frame as a reference image so faces and costume colours hold.
Audio from --beauty (if any) is muxed back onto the result. The 16 fps output is motion-interpolated
to 60 fps by default (--out-fps).
"""
import argparse, os, subprocess, sys, tempfile

CHUNK = 81                       # Wan2.1: num_frames must be 4k+1
FPS = 16
NEG = ('photorealistic, 3d render, cgi, plastic, blurry, low quality, jpeg artifacts, deformed hands, '
       'extra fingers, text, watermark, subtitles, static frame')


def read_frames(path, fps, size):
    import imageio.v3 as iio
    from PIL import Image
    w, h = size
    with tempfile.TemporaryDirectory() as td:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-vf', f'fps={fps},scale={w}:{h}:flags=lanczos',
                        os.path.join(td, '%05d.png')], check=True)
        files = sorted(os.listdir(td))
        if not files: raise SystemExit(f'vace_restyle: no frames in {path}')
        return [Image.open(os.path.join(td, f)).convert('RGB').copy() for f in files]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--control', required=True, help='depth (or normal) pass video from film-shoot.cjs --passes')
    ap.add_argument('--beauty', default=None, help='the normal take; first frame becomes the reference image, audio is kept')
    ap.add_argument('--prompt', required=True)
    ap.add_argument('--negative', default=NEG)
    ap.add_argument('--model', default='Wan-AI/Wan2.1-VACE-1.3B-diffusers')
    ap.add_argument('--size', default='832x480', help='WxH, multiples of 16 (832x480 for 1.3B, 1280x720 for 14B)')
    ap.add_argument('--steps', type=int, default=30)
    ap.add_argument('--guidance', type=float, default=5.0)
    ap.add_argument('--overlap', type=int, default=9, help='frames carried from one chunk into the next')
    ap.add_argument('--seed', type=int, default=7)
    ap.add_argument('--no-ref', action='store_true', help='do not use the beauty first frame as reference')
    ap.add_argument('--out-fps', type=int, default=60, help='motion-interpolate the 16 fps model output to this rate (0 = keep 16)')
    ap.add_argument('--out', required=True)
    a = ap.parse_args()

    import torch
    from PIL import Image
    from diffusers import AutoencoderKLWan, WanVACEPipeline
    from diffusers.schedulers.scheduling_unipc_multistep import UniPCMultistepScheduler
    from diffusers.utils import export_to_video

    if not torch.cuda.is_available():
        raise SystemExit('vace_restyle: needs a CUDA GPU (Colab L4/A100)')
    w, h = map(int, a.size.lower().split('x'))
    if w % 16 or h % 16: raise SystemExit('vace_restyle: --size must be multiples of 16')
    ctrl = read_frames(a.control, FPS, (w, h))
    ref = None
    if a.beauty and not a.no_ref:
        ref = read_frames(a.beauty, FPS, (w, h))[0]

    vae = AutoencoderKLWan.from_pretrained(a.model, subfolder='vae', torch_dtype=torch.float32)
    pipe = WanVACEPipeline.from_pretrained(a.model, vae=vae, torch_dtype=torch.bfloat16)
    pipe.scheduler = UniPCMultistepScheduler.from_config(pipe.scheduler.config, flow_shift=3.0 if h <= 480 else 5.0)
    pipe.enable_model_cpu_offload()

    white = Image.new('L', (w, h), 255); black = Image.new('L', (w, h), 0)
    out, i, k = [], 0, 0
    gen = torch.Generator('cuda').manual_seed(a.seed)
    while i < len(ctrl):
        carry = out[-a.overlap:] if out else []
        take = ctrl[i: i + CHUNK - len(carry)]
        n = len(carry) + len(take)
        n4 = ((n - 1) // 4) * 4 + 1                      # trim to 4k+1
        if n4 < 5:                                       # tail too short: pad the control with its last frame
            take = take + [take[-1]] * (5 - n); n4 = 5
        frames = (carry + take)[:n4]
        mask = [black] * len(carry) + [white] * (n4 - len(carry))
        res = pipe(video=frames, mask=mask, reference_images=[ref] if ref is not None else None,
                   prompt=a.prompt, negative_prompt=a.negative, height=h, width=w, num_frames=n4,
                   num_inference_steps=a.steps, guidance_scale=a.guidance, generator=gen).frames[0]
        res = [Image.fromarray((f * 255).clip(0, 255).astype('uint8')) if not isinstance(f, Image.Image) else f for f in res]
        new = res[len(carry):]
        used = min(len(new), len(ctrl) - i)
        out += new[:used]
        print(f'chunk {k}: frames {i}..{i + used - 1} of {len(ctrl)}')
        i += used; k += 1

    raw = a.out + '.16fps.mp4'
    export_to_video(out, raw, fps=FPS)
    silent = a.out if not a.beauty else a.out + '.silent.mp4'
    if a.out_fps and a.out_fps != FPS:          # Wan renders 16 fps; motion-compensated interpolation up to --out-fps
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-vf', f'minterpolate=fps={a.out_fps}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1',
                        '-c:v', 'libx264', '-crf', '14', '-preset', 'slow', '-pix_fmt', 'yuv420p', silent], check=True)
        os.remove(raw)
    else:
        os.replace(raw, silent)
    if a.beauty:
        has_audio = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index',
                                    '-of', 'csv=p=0', a.beauty], capture_output=True, text=True).stdout.strip()
        if has_audio:
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', silent, '-i', a.beauty, '-map', '0:v', '-map', '1:a',
                            '-c:v', 'copy', '-c:a', 'aac', '-shortest', a.out], check=True)
            os.remove(silent)
        else:
            os.replace(silent, a.out)
    print('wrote', a.out, f'({len(out)} generated frames at {FPS} fps, delivered at {a.out_fps or FPS} fps)')


if __name__ == '__main__':
    main()
