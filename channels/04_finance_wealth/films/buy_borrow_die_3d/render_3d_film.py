"""Render Buy-Borrow-Die 3D vertical finance film via Playwright + Three.js + Mixkit mastering."""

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


class _FilmHTTPHandler(http.server.SimpleHTTPRequestHandler):
    """Serve film directory while mapping /node_modules/three/* to C:\\godmode-25d-anime-studio\\node_modules\\three\\*."""

    def translate_path(self, path: str) -> str:
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean.startswith("/node_modules/three/"):
            rel = clean[len("/node_modules/three/") :]
            return str(THREE_SRC / rel)
        return super().translate_path(path)

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        return


def _prepare_audio_and_script(film_dir: Path) -> dict:
    _, manifest = load_channel_manifest(REPO_ROOT, "04_finance_wealth")
    renders_dir = film_dir / "renders"
    renders_dir.mkdir(parents=True, exist_ok=True)
    disclaimer = manifest["compliance_rules"]["mandatory_disclaimer_text"]

    vo_text = (
        "This sounds completely illegal, but billionaires use this tax rule every day—and it is one hundred percent legal. "
        "Ninety-nine percent of people sell assets for cash and pay up to thirty-seven percent in taxes. "
        "The wealthy never sell. They borrow cash against their portfolio at zero percent tax, while their investments keep compounding. "
        "Educational content only — not personalized financial, investment, or tax advice."
    )
    script_path = film_dir / "script.md"
    script_path.write_text(
        f"# Why Billionaires Borrow Instead of Selling\n\n{vo_text}\n\n## Mandatory Disclosure\n{disclaimer}\n",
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
    total_dur = round(audio["vo_duration"] + 0.5, 2)
    save_json(
        film_dir / "captions_data.json",
        {"total": total_dur, "words": audio["words"], "disclaimer": disclaimer},
    )
    return {"audio": audio, "script_path": script_path, "total_dur": total_dur}


def render_3d_film(mode: str, subframes: int) -> dict:
    film_dir = Path(__file__).resolve().parent
    prep = _prepare_audio_and_script(film_dir)
    audio = prep["audio"]
    total_dur = prep["total_dur"]

    handler = functools.partial(_FilmHTTPHandler, directory=str(film_dir))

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
                print(f"[3d-animator] GPU: {gpu_name}", flush=True)
                # Use full 4x sub-frame accumulation on hardware GPU; cap at 2x on software SwiftShader
                effective_n = subframes if "swiftshader" not in gpu_name.lower() else min(subframes, 2)
                print(f"[3d-animator] Effective subframes n={effective_n}", flush=True)

                if mode == "stills":
                    stills_dir.mkdir(parents=True, exist_ok=True)
                    sample_ts = [0.4, round(total_dur * 0.22, 2), round(total_dur * 0.52, 2), round(total_dur * 0.88, 2)]
                    saved_stills: list[str] = []
                    for t_val in sample_ts:
                        page.evaluate(f"window.renderAt({t_val}, {effective_n})")
                        png_bytes = page.locator("#stage").screenshot(type="png")
                        spath = stills_dir / f"still_{t_val:05.2f}.png"
                        spath.write_bytes(png_bytes)
                        saved_stills.append(str(spath))
                    browser.close()
                    return {"mode": "stills", "stills": saved_stills, "total_dur": total_dur}

                # Full video capture at 24fps piped straight into ffmpeg
                fps = 24
                total_frames = int(math.ceil(total_dur * fps))
                raw_mp4 = film_dir / "renders" / "raw_3d_film.mp4"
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
                            print(f"[3d-animator] Frame {idx + 1}/{total_frames}", flush=True)
                finally:
                    ff.stdin.close()
                    err = ff.stderr.read().decode("utf-8", errors="replace") if ff.stderr else ""
                    rc = ff.wait()
                    if rc != 0:
                        raise RuntimeError(f"FFmpeg PNG pipe failed ({rc}): {err}")
                browser.close()
        finally:
            httpd.shutdown()

    # Master with VO + real Mixkit dramatic score + real Mixkit SFX + -14 LUFS loudnorm
    boom_sfx = resolve_mixkit_audio(REPO_ROOT, "cinematic boom", "sfx")
    whoosh_sfx = resolve_mixkit_audio(REPO_ROOT, "wind whoosh", "sfx")
    sfx_events = [
        (boom_sfx, 0.05, 0.65),
        (whoosh_sfx, total_dur * 0.14, 0.48),
        (whoosh_sfx, total_dur * 0.34, 0.48),
        (boom_sfx, total_dur * 0.66, 0.55),
    ]

    final_mp4 = REPO_ROOT / "pilots" / "04_finance_wealth_v3_3d_animator_9x16.mp4"
    master_video_with_audio_and_captions(
        raw_video=raw_mp4,
        vo_wav=audio["vo_wav"],
        bgm_path=audio["bgm_path"],
        srt_path=audio["srt_path"],
        final_mp4=final_mp4,
        target_duration=total_dur,
        burn_captions=False,  # Word-by-word kinetic captions rendered inside 3D grade pass
        sfx_events=sfx_events,
    )

    brief_path = REPO_ROOT / "channels" / "04_finance_wealth" / "briefs" / "LIVE-04_F-live-fin-001.json"
    audit = run_qa_for_pilot(REPO_ROOT, "04_finance_wealth", brief_path, prep["script_path"], film_dir / "qa_audit.json")
    sheet = extract_contact_sheet(
        final_mp4,
        REPO_ROOT / "pilots" / "contact_sheets" / "04_finance_wealth_v3_3d_sheet.png",
        fractions=(0.04, 0.24, 0.54, 0.88),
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
    parser = argparse.ArgumentParser(description="Render 3d-animator finance reel")
    parser.add_argument("--mode", choices=["stills", "video"], default="stills")
    parser.add_argument("--n", type=int, default=4, help="Sub-frame accumulation samples per frame")
    args = parser.parse_args(argv)
    res = render_3d_film(args.mode, args.n)
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
