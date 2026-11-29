"""Kesarganj trailer, 16:9, cut to the narration beats.

  python trailer16.py shots  OUT_DIR            # 16:9 copies of shots/trailer/*.json -> OUT_DIR/shots/
  python trailer16.py render OUT_DIR            # render them with render.mjs -> OUT_DIR/clips/NAME/NAME.mp4
  python trailer16.py cut    OUT_DIR [--narration DIR] [--beats JSON]

The edit is a list of beats (b01..b11 from trailer/script.txt). Each beat lasts as long as its
narration line (narration.json from narrate_gemini.py, or --beats with the logged seconds) plus a
breath, and is covered by its Three.js shots.
The title lands on b02 ("Ye hai... Kesarganj") and on the last beat. With --narration the beat
WAVs are placed at their beat starts over the score, which ducks under the voice; without it the
cut has the score only and is written as *_picture.mp4 (a picture lock, not a finished trailer).
"""
import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
K = HERE.parent
FPS = 24
W, H = 1920, 1080
X = 0.4                                   # crossfade
LEAD = 1.4                                # picture before the first line
BREATH = 0.55                             # gap after each line
EXTRA = {'b02': 1.1, 'b08': 0.9, 'b09': 0.5, 'b11': 3.6}   # held moments: title, the turn to night, the end
# logged by Antigravity (founder recording), used when no narration.json is given
LOGGED = {'b01': 7.536, 'b02': 2.132, 'b03': 6.257, 'b04': 6.106, 'b05': 3.375, 'b06': 3.727,
          'b07': 3.621, 'b08': 5.159, 'b09': 11.582, 'b10': 3.445, 'b11': 4.221}

# beat -> [(source, weight)]: 'clip:NAME' (Three.js shot)
EDIT = {
    'b01': [('clip:t01_dawn_river', 1, [('critters/bird', 'over', 1.0, 'top')]), ('clip:t02_rooftops_wide', 1)],
    'b02': [('clip:t04_chowk_low', 1)],
    'b03': [('clip:t05_rhea_rack', 1)],
    'b04': [('clip:t03_pov_lane', 1, [('weather/falling-leaves', 'over', 0.9, 'full')])],
    'b05': [('clip:t08_kettle_rack', 1)],
    'b06': [('clip:t11_vikram_sunset', 1)],
    'b07': [('clip:t09_aarav', 1, [('weather/god-rays', 'screen', 0.55, 'full')])],
    'b08': [('clip:t06_platform_low', 1), ('clip:t07_kabir_walk', 1)],
    'b09': [('clip:t12_ghat_diyas', 1, [('weather/fog', 'screen', 0.5, 'full'), ('critters/ghost', 'over', 0.9, 'right'), ('critters/wisp', 'over', 1.0, 'left')])],
    'b10': [('clip:t02_rooftops_wide', 1, [('weather/fireflies', 'screen', 0.8, 'full')])],
    'b11': [('clip:t13_finale', 1, [('weather/fireflies', 'screen', 0.6, 'full')])],
}
TITLE_BEATS = ('b02', 'b11')
NIGHT = {'t12_ghat_diyas': 21.0}
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'


def run(cmd, **kw):
    r = subprocess.run(cmd, **kw)
    if r.returncode:
        sys.exit(f'failed: {" ".join(map(str, cmd))[:300]}')
    return r


def duration(p):
    return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(p)],
                                capture_output=True, text=True, check=True).stdout.strip())


def timeline(beats):
    """[(beat, start, span)]: each beat holds its line plus a breath (and any held moment)."""
    out, t = [], 0.0
    for i, b in enumerate(EDIT):
        span = beats[b] + BREATH + EXTRA.get(b, 0) + (LEAD if i == 0 else 0)
        out.append((b, t, span)); t += span
    return out


def cmd_shots(out):
    d = Path(out) / 'shots'; d.mkdir(parents=True, exist_ok=True)
    plan = timeline(LOGGED)
    need = {}
    for b, _, span in plan:
        tot = sum(e[1] for e in EDIT[b])
        for src, w, *_ in EDIT[b]:
            if src.startswith('clip:'):
                need[src[5:]] = span * w / tot + X + 0.3
    for name, secs in need.items():
        s = json.load(open(K / 'shots' / 'trailer' / f'{name}.json'))
        k = max(1.0, secs / s.get('duration', 5))
        s['duration'] = round(secs, 2)
        for c in s['camera']:
            c['t'] = round(c['t'] * k, 3)
            c['fov'] = round(c.get('fov', 50) * 0.6, 2)       # 9:16 vertical fov -> a 16:9 frame of similar width
        for a in s.get('actors', []):
            for key in ('track', 'path', 'speech'):
                for e in a.get(key, []) or []:
                    if isinstance(e, dict) and 't' in e:
                        e['t'] = round(e['t'] * k, 3)
                    elif isinstance(e, list):
                        e[:] = [round(v * k, 3) for v in e]
        if name in NIGHT:
            s['time_of_day'] = NIGHT[name]          # the bhoot beat belongs to the night
        s.update(name=name, output=[W, H], pixel_scale=2, tone='agx', split=0.8, palette_mix=0.18, outline=0.35)
        json.dump(s, open(d / f'{name}.json', 'w'), indent=1)
    print(len(need), 'shots ->', d)


def cmd_render(out, only=None):
    d = Path(out)
    for f in sorted((d / 'shots').glob('*.json')):
        if only and f.stem != only:
            continue
        mp4 = d / 'clips' / f.stem / f'{f.stem}.mp4'
        if mp4.exists():
            continue
        run(['node', str(K / 'render.mjs'), str(f), str(mp4.parent)])
        for p in mp4.parent.glob('f*.png'):
            p.unlink()


def cmd_cut(out, narration=None, beats_json=None):
    d = Path(out)
    beats = dict(LOGGED)
    meta = None
    if narration:
        meta = json.load(open(Path(narration) / 'narration.json'))
        beats.update({b: v['seconds'] for b, v in meta.items() if b in EDIT})
    elif beats_json:
        beats.update(json.load(open(beats_json)))
    plan = timeline(beats)
    total = plan[-1][1] + plan[-1][2]
    seg = d / 'segments'; seg.mkdir(parents=True, exist_ok=True)
    pieces = []
    for b, start, span in plan:
        tot = sum(e[1] for e in EDIT[b])
        for j, (src, w, *fxl) in enumerate(EDIT[b]):
            secs = span * w / tot + X
            kind, name = src.split(':')
            p = seg / f'{b}_{j}_{name}.mp4'
            title = b in TITLE_BEATS and j == len(EDIT[b]) - 1
            vf = []
            clip = d / 'clips' / name / f'{name}.mp4'
            inp = ['-i', str(clip)]
            vf.append(f'scale={W}:{H}:flags=lanczos,trim=0:{secs:.3f},setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=2')
            vf.append(f'trim=0:{secs:.3f},setpts=PTS-STARTPTS,fps={FPS},format=yuv420p')
            tplate = d / 'title.mp4'                     # title.html: the founder's plate forming out of thin air
            if title and tplate.exists():
                ts = 0.2 if b == 'b02' else max(0.3, secs - 6.2)
                fxl = (fxl[0] if fxl else []) + [('__title__', 'screen', 1.0, f'{ts:.2f}')]
                fxl = [fxl]
                title = False
            if title:
                ts = 0.6 if b == 'b02' else max(0.5, secs - 5.0)
                fade = f"alpha='if(lt(t,{ts}),0,if(lt(t,{ts + 1.0}),(t-{ts})/1.0,1))'"
                vf.append(f"drawtext=fontfile={FONT}:text='KESARGANJ':fontsize=132:fontcolor=#f6e7c8:"
                          f"x=(w-text_w)/2:y=h*0.40:shadowcolor=#000000A0:shadowx=0:shadowy=4:{fade}")
            fxl = fxl[0] if fxl else []
            fc, last = f'[0:v]{",".join(vf)}[b0]', '[b0]'
            for fi, (fid, mode, op, pos) in enumerate(fxl):
                if fid == '__title__':
                    inp += ['-i', str(d / 'title.mp4')]
                    fc += f';[{fi + 1}:v]scale={W}:{H},format=gbrp,tpad=start_duration={pos}:color=black[f{fi}];{last}format=gbrp[g{fi}];[g{fi}][f{fi}]blend=all_mode=screen:shortest=0,format=yuv420p[b{fi + 1}]'
                    last = f'[b{fi + 1}]'; continue
                fxp = d / 'fx' / f"{fid.replace('/', '_')}.mov"
                if not fxp.exists():
                    fxp.parent.mkdir(parents=True, exist_ok=True)
                    run(['node', str(HERE / 'pixelfx_overlay.mjs'), fid, f'{max(secs, 3) + 1:.2f}', str(fxp)] + ([] if pos == 'full' else ['--scale', '5']))
                inp += ['-stream_loop', '-1', '-i', str(fxp)]
                xy = {'full': '0:0', 'top': '(W-w)/2:H*0.02', 'right': 'W*0.62:H*0.38', 'left': 'W*0.12:H*0.42'}[pos]
                if mode == 'screen':
                    fc += f';[{fi + 1}:v]scale={W}:{H},format=gbrp[f{fi}];{last}format=gbrp[g{fi}];[g{fi}][f{fi}]blend=all_mode=screen:all_opacity={op},format=yuv420p[b{fi + 1}]'
                else:
                    fc += f';[{fi + 1}:v]format=argb,colorchannelmixer=aa={op}[f{fi}];{last}[f{fi}]overlay={xy}:shortest=1,format=yuv420p[b{fi + 1}]'
                last = f'[b{fi + 1}]'
            run(['ffmpeg', '-y', '-loglevel', 'error', *inp, '-filter_complex', fc, '-map', last, '-t', f'{secs:.3f}', '-an',
                 '-c:v', 'libx264', '-crf', '15', '-preset', 'medium', str(p)])
            pieces.append((p, secs))
    # crossfade the pieces
    inputs, chain, prev, off = [], [], '[0:v]', 0.0
    for p, _ in pieces:
        inputs += ['-i', str(p)]
    for i in range(1, len(pieces)):
        off += pieces[i - 1][1] - X
        chain.append(f'{prev}[{i}:v]xfade=transition=fade:duration={X}:offset={off:.3f}[v{i}]'); prev = f'[v{i}]'
    vlen = sum(s for _, s in pieces) - X * (len(pieces) - 1)
    chain.append(f'{prev}noise=alls=7:allf=t,drawbox=x=0:y=0:w=iw:h=ih*0.12:color=black:t=fill,drawbox=x=0:y=ih*0.88:w=iw:h=ih*0.12:color=black:t=fill,fade=t=in:st=0:d=1.2,fade=t=out:st={vlen - 2.2:.3f}:d=2.2,format=yuv420p[v]')   # 2.39:1 bars, film grain
    picture = d / 'picture.mp4'
    run(['ffmpeg', '-y', '-loglevel', 'error', *inputs, '-filter_complex', ';'.join(chain), '-map', '[v]',
         '-c:v', 'libx264', '-crf', '16', '-preset', 'slow', '-r', str(FPS), str(picture)])
    # score, as long as the cut
    score = d / 'score.wav'
    if not score.exists() or abs(duration(score) - vlen) > 0.5:
        run([sys.executable, str(HERE / 'trailer_score.py'), str(score), '--length', f'{vlen:.2f}'])
    if not narration:
        outp = d / 'kesarganj_trailer_picture.mp4'
        run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(picture), '-i', str(score), '-filter_complex',
             f'[1:a]atrim=0:{vlen:.3f},afade=t=out:st={vlen - 3:.3f}:d=3,loudnorm=I=-16:TP=-1.5[a]',
             '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', str(outp)])
        print('picture lock (score only, narration pending):', outp, f'{vlen:.1f}s'); return
    # narration at the beat starts, score ducked under it
    ins, parts = ['-i', str(picture), '-i', str(score)], []
    for i, (b, start, _) in enumerate(plan):
        ins += ['-i', str(Path(narration) / meta[b]['file'])]
        st = start + (LEAD if i == 0 else 0)
        ms = int(st * 1000)
        parts.append(f'[{i + 2}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={ms}|{ms}[n{i}]')
    n = len(plan)
    fc = ';'.join(parts) + ';' + ''.join(f'[n{i}]' for i in range(n)) + f'amix=inputs={n}:normalize=0,volume=1.6[vo];' \
        '[vo]asplit=2[vo1][vo2];' \
        f'[1:a]aresample=48000,atrim=0:{vlen:.3f},volume=0.8[sc];' \
        '[sc][vo1]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=450[duck];' \
        f'[duck][vo2]amix=inputs=2:normalize=0,afade=t=out:st={vlen - 3:.3f}:d=3,loudnorm=I=-15:TP=-1.5[a]'
    outp = d / 'kesarganj_trailer.mp4'
    run(['ffmpeg', '-y', '-loglevel', 'error', *ins, '-filter_complex', fc, '-map', '0:v', '-map', '[a]',
         '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', str(outp)])
    print('trailer:', outp, f'{vlen:.1f}s')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd', choices=['shots', 'render', 'cut', 'all'])
    ap.add_argument('out', nargs='?', default=str(K.parent.parent / 'out' / 'world' / 'trailer'))
    ap.add_argument('--narration'); ap.add_argument('--beats'); ap.add_argument('--only')
    a = ap.parse_args()
    if a.cmd in ('shots', 'all'):
        cmd_shots(a.out)
    if a.cmd in ('render', 'all'):
        cmd_render(a.out, a.only)
    if a.cmd in ('cut', 'all'):
        cmd_cut(a.out, a.narration, a.beats)


if __name__ == '__main__':
    main()
