"""Render 9:16 1% Fee Leak 3D Mechanical Anatomy Film via Playwright + Three.js + GLSL VFX + Mixkit mastering."""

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


class _AnatomyHTTPHandler(http.server.SimpleHTTPRequestHandler):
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
    _, manifest = load_channel_manifest(REPO_ROOT, "04_finance_wealth")
    renders_dir = film_dir / "renders"
    renders_dir.mkdir(parents=True, exist_ok=True)
    disclaimer = manifest["compliance_rules"]["mandatory_disclaimer_text"]

    vo_text = (
        "A tiny one percent fee looks harmless on paper. "
        "Put just one thousand rupees a month into this compounding engine, and watch that hidden leak drain thirty-eight percent of your final gold. "
        "Switch to a clean low-fee index, and keep every rupee compounding for you. "
        "Educational content only — not personalized financial, investment, or tax advice."
    )
    script_path = film_dir / "script.md"
    script_path.write_text(
        f"# The 1% Hidden Fee Leak — 3D Mechanical Anatomy\n\n{vo_text}\n\n## Mandatory Disclosure\n{disclaimer}\n",
        encoding="utf-8",
    )

    audio = generate_audio_bundle(
        vo_text=vo_text,
        voice="Puck",
        music_prompt="cinematic dramatic thriller",
        renders_dir=renders_dir,
        music_mood="finance",
        repo_root=REPO_ROOT,
    )
    total_dur = round(audio["vo_duration"] + 0.6, 2)
    save_json(
        film_dir / "captions_data.json",
        {"total": total_dur, "words": audio["words"], "disclaimer": disclaimer},
    )
    return {"audio": audio, "script_path": script_path, "total_dur": total_dur}


def render_anatomy_3d(mode: str, subframes: int) -> dict:
    film_dir = Path(__file__).resolve().parent
    prep = _prepare_audio_and_script(film_dir)
    audio = prep["audio"]
    total_dur = prep["total_dur"]

    handler = functools.partial(_AnatomyHTTPHandler, directory=str(film_dir))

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
                print(f"[anatomy-3d] GPU: {gpu_name}", flush=True)
                effective_n = subframes if "swiftshader" not in gpu_name.lower() else min(subframes, 2)
                print(f"[anatomy-3d] Effective subframes n={effective_n}", flush=True)

                if mode == "stills":
                    stills_dir.mkdir(parents=True, exist_ok=True)
                    sample_ts = [
                        round(total_dur * 0.12, 2),
                        round(total_dur * 0.42, 2),
                        round(total_dur * 0.68, 2),
                        round(total_dur * 0.88, 2),
                    ]
                    saved_stills: list[str] = []
                    for t_val in sample_ts:
                        page.evaluate(f"window.renderAt({t_val}, {effective_n})")
                        png_bytes = page.locator("#stage").screenshot(type="png")
                        spath = stills_dir / f"still_{t_val:05.2f}.png"
                        spath.write_bytes(png_bytes)
                        saved_stills.append(str(spath))
                    browser.close()
                    return {"mode": "stills", "stills": saved_stills, "total_dur": total_dur}

                fps = 24
                total_frames = int(math.ceil(total_dur * fps))
                raw_mp4 = film_dir / "renders" / "raw_anatomy_3d.mp4"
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
                            print(f"[anatomy-3d] Frame {idx + 1}/{total_frames}", flush=True)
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
    whoosh_sfx = resolve_mixkit_audio(REPO_ROOT, "wind whoosh", "sfx")
    boom_sfx = resolve_mixkit_audio(REPO_ROOT, "cinematic boom", "sfx")
    bell_sfx = sfx_dir / "giant-bell_b8f1dc31.mp3"
    sfx_events = [
        (rumble_sfx, 0.15, 0.38),
        (whoosh_sfx, total_dur * 0.34, 0.50),
        (boom_sfx, total_dur * 0.40, 0.62),
        (bell_sfx, total_dur * 0.72, 0.55),
    ]

    final_mp4 = REPO_ROOT / "pilots" / "04_finance_v4_3d_anatomy_vfx_9x16.mp4"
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

    brief_path = REPO_ROOT / "channels" / "04_finance_wealth" / "briefs" / "LIVE-04_F-fee-leak-3d-anatomy.json"
    audit = run_qa_for_pilot(REPO_ROOT, "04_finance_wealth", brief_path, prep["script_path"], film_dir / "qa_audit.json")
    sheet = extract_contact_sheet(
        final_mp4,
        REPO_ROOT / "pilots" / "contact_sheets" / "04_finance_v4_3d_anatomy_sheet.png",
        fractions=(0.12, 0.42, 0.68, 0.88),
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
    parser = argparse.ArgumentParser(description="Render 9:16 3D Mechanical Anatomy Finance Reel")
    parser.add_argument("--mode", choices=["stills", "video"], default="stills")
    parser.add_argument("--n", type=int, default=4, help="Sub-frame accumulation samples per frame")
    args = parser.parse_args(argv)
    res = render_anatomy_3d(args.mode, args.n)
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
