"""Render 9:16 Bright Daylight HD-2D Pixel Art + Three.js Finance Diorama Reel via Playwright + Mixkit mastering."""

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
CH04_BRAND = REPO_ROOT / "channels" / "04_finance_wealth" / "brand"


class _HD2DHTTPHandler(http.server.SimpleHTTPRequestHandler):
    """Serve film directory while mapping /node_modules/three/* and /brand/* cleanly."""

    def translate_path(self, path: str) -> str:
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean.startswith("/node_modules/three/"):
            return str(THREE_SRC / clean[len("/node_modules/three/") :])
        if clean.startswith("/brand/"):
            return str(CH04_BRAND / clean[len("/brand/") :])
        return super().translate_path(path)

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        return


def _prepare_audio_and_script(film_dir: Path) -> dict:
    _, manifest = load_channel_manifest(REPO_ROOT, "04_finance_wealth")
    renders_dir = film_dir / "renders"
    renders_dir.mkdir(parents=True, exist_ok=True)
    disclaimer = manifest["compliance_rules"]["mandatory_disclaimer_text"]

    vo_text = (
        "Fifty rupees a day feels like one cup of chai—barely anything. "
        "But put that same fifty rupees into a simple compounding index every single day, "
        "and watch these stacks grow past fifteen lakhs over twenty years. "
        "Wealth isn't magic; it's tiny daily habits left alone. "
        "Educational content only — not personalized financial, investment, or tax advice."
    )
    script_path = film_dir / "script.md"
    script_path.write_text(
        "# The Rs 50 Chai Rule — Vikram Mehta (Sunlit HD-2D)\n\n"
        f"{vo_text}\n\n"
        f"## Mandatory Disclosure\n{disclaimer}\n\n"
        f"## B2B CTA\n{manifest['inbound_cta']}\n",
        encoding="utf-8",
    )

    audio = generate_audio_bundle(
        vo_text=vo_text,
        voice="Puck",
        music_prompt="soft piano upbeat",
        renders_dir=renders_dir,
        music_mood="tech",
        repo_root=REPO_ROOT,
    )
    total_dur = round(audio["vo_duration"] + 0.6, 2)
    save_json(
        film_dir / "captions_data.json",
        {"total": total_dur, "words": audio["words"], "disclaimer": disclaimer},
    )
    return {"audio": audio, "script_path": script_path, "total_dur": total_dur}


def render_hd2d_sunlit(mode: str, subframes: int) -> dict:
    film_dir = Path(__file__).resolve().parent
    prep = _prepare_audio_and_script(film_dir)
    audio = prep["audio"]
    total_dur = prep["total_dur"]

    handler = functools.partial(_HD2DHTTPHandler, directory=str(film_dir))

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
                print(f"[hd2d-sunlit] GPU: {gpu_name}", flush=True)
                effective_n = subframes if "swiftshader" not in gpu_name.lower() else min(subframes, 2)
                print(f"[hd2d-sunlit] Effective subframes n={effective_n}", flush=True)

                if mode == "stills":
                    stills_dir.mkdir(parents=True, exist_ok=True)
                    sample_ts = [
                        round(total_dur * 0.12, 2),
                        round(total_dur * 0.40, 2),
                        round(total_dur * 0.68, 2),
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
                raw_mp4 = film_dir / "renders" / "raw_hd2d_sunlit.mp4"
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
                            print(f"[hd2d-sunlit] Frame {idx + 1}/{total_frames}", flush=True)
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
    whoosh_sfx = resolve_mixkit_audio(REPO_ROOT, "wind whoosh", "sfx")
    bell_sfx = sfx_dir / "giant-bell_b8f1dc31.mp3"
    sfx_events = [
        (whoosh_sfx, 0.20, 0.35),
        (whoosh_sfx, total_dur * 0.36, 0.42),
        (bell_sfx, total_dur * 0.65, 0.48),
    ]

    final_mp4 = REPO_ROOT / "pilots" / "04_finance_v5_hd2d_sunlit_threejs_9x16.mp4"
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

    brief_path = REPO_ROOT / "channels" / "04_finance_wealth" / "briefs" / "LIVE-04_F-hd2d-sunlit-chai-rule.json"
    audit = run_qa_for_pilot(REPO_ROOT, "04_finance_wealth", brief_path, prep["script_path"], film_dir / "qa_audit.json")
    sheet = extract_contact_sheet(
        final_mp4,
        REPO_ROOT / "pilots" / "contact_sheets" / "04_finance_v5_hd2d_sunlit_sheet.png",
        fractions=(0.12, 0.40, 0.68, 0.90),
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
    parser = argparse.ArgumentParser(description="Render 9:16 Bright Daylight HD-2D Three.js Finance Diorama")
    parser.add_argument("--mode", choices=["stills", "video"], default="stills")
    parser.add_argument("--n", type=int, default=4, help="Sub-frame accumulation samples per frame")
    args = parser.parse_args(argv)
    res = render_hd2d_sunlit(args.mode, args.n)
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
