"""Render 9:16 3D Sacred Brass Diya Sanctum Reel via Playwright + Three.js + Mixkit -14 LUFS mastering."""

from __future__ import annotations

import argparse
import functools
import http.server
import json
import math
import socketserver
import subprocess
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

REPO_ROOT = Path(__file__).resolve().parents[4]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from loops.common.config_loader import load_channel_manifest, save_json
from loops.production_pipeline.engines.godmode_bridge import resolve_mixkit_audio
from loops.production_pipeline.pilot_media_utils import (
    extract_contact_sheet,
    generate_audio_bundle,
    master_video_with_audio_and_captions,
    probe_duration,
    probe_media,
    run_qa_for_pilot,
)

CHROME_EXE = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
THREE_SRC = Path(r"C:\godmode-25d-anime-studio\node_modules\three")
REUSABLE_ROOT = REPO_ROOT / "knowledge" / "reusable"


class _SanctumHTTPHandler(http.server.SimpleHTTPRequestHandler):
    """Serve film directory while mapping /node_modules/three/* and /knowledge_reusable/*."""

    def translate_path(self, path: str) -> str:
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean.startswith("/node_modules/three/"):
            return str(THREE_SRC / clean[len("/node_modules/three/") :])
        if clean.startswith("/knowledge_reusable/"):
            return str(REUSABLE_ROOT / clean[len("/knowledge_reusable/") :])
        return super().translate_path(path)

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        return


def _prepare_audio_and_script(film_dir: Path) -> dict:
    _, manifest = load_channel_manifest(REPO_ROOT, "03_bhakti_spiritual")
    renders_dir = film_dir / "renders"
    renders_dir.mkdir(parents=True, exist_ok=True)

    vo_text = (
        "Before a single mantra is spoken in an ancient Indian temple, one brass lamp is lit in the dark sanctum. "
        "The oil represents our attachments, the cotton wick our ego, and as the sacred flame rises, both dissolve into pure golden light. "
        "A single diya does not fight the darkness—it simply remembers the light within. May this calm stay with you today."
    )
    script_path = film_dir / "script.md"
    script_path.write_text(
        "# Garbhagriha — The Sacred Brass Diya\n\n"
        f"{vo_text}\n\n"
        f"## Attribution & B2B CTA\n{manifest['inbound_cta']}\nSubscribe to our B2B Video-Ad System for serene devotional storytelling.\n",
        encoding="utf-8",
    )

    audio = generate_audio_bundle(
        vo_text=vo_text,
        voice="Charon",
        music_prompt="soft piano reflective",
        renders_dir=renders_dir,
        music_mood="bhakti",
        repo_root=REPO_ROOT,
    )
    total_dur = round(audio["vo_duration"] + 0.8, 2)
    save_json(
        film_dir / "captions_data.json",
        {"total": total_dur, "words": audio["words"]},
    )
    return {"audio": audio, "script_path": script_path, "total_dur": total_dur}


def render_diya_3d(mode: str, subframes: int) -> dict:
    film_dir = Path(__file__).resolve().parent
    prep = _prepare_audio_and_script(film_dir)
    audio = prep["audio"]
    total_dur = prep["total_dur"]

    handler = functools.partial(_SanctumHTTPHandler, directory=str(film_dir))

    class QuietTCP(socketserver.TCPServer):
        allow_reuse_address = True

    out_dir = film_dir / "out"
    stills_dir = out_dir / "stills"
    out_dir.mkdir(parents=True, exist_ok=True)

    with QuietTCP(("127.0.0.1", 0), handler) as httpd:
        port = httpd.server_address[1]
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(
                    executable_path=CHROME_EXE,
                    headless=True,
                    args=["--use-gl=angle", "--use-angle=d3d11", "--enable-webgl", "--ignore-gpu-blocklist"],
                )
                page = browser.new_page(viewport={"width": 720, "height": 1280})
                page.goto(f"http://127.0.0.1:{port}/index.html?render=1", wait_until="load")
                page.wait_for_function("() => window.__ready === true", timeout=30000)

                gpu_name = page.evaluate(
                    "() => { const gl = document.createElement('canvas').getContext('webgl2'); "
                    "const x = gl && gl.getExtension('WEBGL_debug_renderer_info'); "
                    "return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'unknown'; }"
                )
                print(f"[sanctum-3d] GPU: {gpu_name}", flush=True)
                effective_n = subframes if "swiftshader" not in gpu_name.lower() else min(subframes, 2)
                print(f"[sanctum-3d] Effective subframes n={effective_n}", flush=True)

                if mode == "stills":
                    stills_dir.mkdir(parents=True, exist_ok=True)
                    sample_ts = [
                        round(total_dur * 0.12, 2),
                        round(total_dur * 0.38, 2),
                        round(total_dur * 0.66, 2),
                        round(total_dur * 0.90, 2),
                    ]
                    saved_stills: list[str] = []
                    for t_val in sample_ts:
                        page.evaluate(f"window.renderAt({t_val}, {effective_n})")
                        png_bytes = page.locator("#stage").screenshot(type="png")
                        spath = stills_dir / f"still_{t_val:05.2f}.png"
                        spath.write_bytes(png_bytes)
                        saved_stills.append(str(spath))
                    browser.close()
                    return {"mode": "stills", "stills": saved_stills, "total_dur": total_dur, "gpu": gpu_name}

                fps = 24
                total_frames = int(math.ceil(total_dur * fps))
                raw_mp4 = film_dir / "renders" / "raw_diya_3d.mp4"
                ff = subprocess.Popen(
                    [
                        "ffmpeg", "-y", "-f", "image2pipe", "-vcodec", "png", "-r", str(fps), "-i", "-",
                        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "fast", str(raw_mp4),
                    ],
                    stdin=subprocess.PIPE,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.PIPE,
                )
                assert ff.stdin is not None
                try:
                    for idx in range(total_frames):
                        t_val = idx / fps
                        page.evaluate(f"window.renderAt({t_val:.6f}, {effective_n})")
                        ff.stdin.write(page.locator("#stage").screenshot(type="png"))
                        if idx % 48 == 0 or idx == total_frames - 1:
                            print(f"[sanctum-3d] Frame {idx + 1}/{total_frames}", flush=True)
                finally:
                    ff.stdin.close()
                    err = ff.stderr.read().decode("utf-8", errors="replace") if ff.stderr else ""
                    rc = ff.wait()
                    if rc != 0:
                        raise RuntimeError(f"FFmpeg PNG pipe failed ({rc}): {err}")
                browser.close()
        finally:
            httpd.shutdown()

    sfx_dir = Path(r"C:\godmode-25d-anime-studio\assets\audio\sfx")
    rumble_sfx = sfx_dir / "stone-rumble_9b91760c.mp3"
    bell_sfx = sfx_dir / "giant-bell_b8f1dc31.mp3"
    whoosh_sfx = resolve_mixkit_audio(REPO_ROOT, "wind whoosh", "sfx")
    horn_sfx = sfx_dir / "brass-horn_4ebe493c.mp3"
    sfx_events = [
        (rumble_sfx, 0.15, 0.30),
        (whoosh_sfx, total_dur * 0.20, 0.36),
        (bell_sfx, total_dur * 0.24, 0.52),
        (horn_sfx, total_dur * 0.56, 0.32),
        (bell_sfx, total_dur * 0.86, 0.45),
    ]

    final_mp4 = REPO_ROOT / "pilots" / "03_bhakti_v3_sacred_diya_3d_9x16.mp4"
    master_video_with_audio_and_captions(
        raw_video=raw_mp4,
        vo_wav=audio["vo_wav"],
        bgm_path=audio["bgm_path"],
        srt_path=audio["srt_path"],
        final_mp4=final_mp4,
        target_duration=total_dur,
        burn_captions=False,
        sfx_events=sfx_events,
    )

    brief_path = REPO_ROOT / "channels" / "03_bhakti_spiritual" / "briefs" / "LIVE-03_B-sacred-diya-sanctum-3d.json"
    audit = run_qa_for_pilot(REPO_ROOT, "03_bhakti_spiritual", brief_path, prep["script_path"], film_dir / "qa_audit.json")
    sheet = extract_contact_sheet(
        final_mp4,
        REPO_ROOT / "pilots" / "contact_sheets" / "03_bhakti_v3_sacred_diya_3d_sheet.png",
        fractions=(0.12, 0.38, 0.66, 0.90),
    )
    meta = probe_media(final_mp4)
    return {
        "mode": "video",
        "mp4": str(final_mp4),
        "contact_sheet": str(sheet),
        "duration": probe_duration(final_mp4),
        "qa_passed": audit["passed"],
        "streams": [f"{s['codec_type']}:{s['codec_name']}" for s in meta.get("streams", [])],
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Render 9:16 3D Sacred Brass Diya Sanctum Reel")
    parser.add_argument("--mode", choices=["stills", "video"], default="stills")
    parser.add_argument("--n", type=int, default=4, help="Sub-frame accumulation samples per frame")
    args = parser.parse_args(argv)
    res = render_diya_3d(args.mode, args.n)
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
