"""Render 9:16 Tell-Tale Heart film using engulfed GSAP + Rough.js + Sakuga/Line-Art/PixelFX Arsenal + Mixkit mastering."""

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
MOTION_KIT_ROOT = REPO_ROOT / "runtime" / "motion_kit"


class _ArsenalHTTPHandler(http.server.SimpleHTTPRequestHandler):
    """Serve film files and map /motion_kit/* to workspace runtime/motion_kit/* cleanly."""

    def translate_path(self, path: str) -> str:
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean.startswith("/motion_kit/"):
            rel = clean[len("/motion_kit/") :]
            return str(MOTION_KIT_ROOT / rel)
        return super().translate_path(path)

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        return


def _prepare_audio_and_script(film_dir: Path) -> dict:
    _, manifest = load_channel_manifest(REPO_ROOT, "02_ai_storytelling")
    renders_dir = film_dir / "renders"
    renders_dir.mkdir(parents=True, exist_ok=True)

    vo_text = (
        "True! Nervous — very, very dreadfully nervous I had been and am; why will you say that I am mad? "
        "Every midnight I crept silently with my shuttered lantern, until a single dim ray fell upon his pale blue vulture eye. "
        "And now, from beneath the floorboards, louder and louder beats the hideous tell-tale heart!"
    )
    script_path = film_dir / "script.md"
    script_path.write_text(
        "# The Tell-Tale Heart (1843 — Public Domain)\n\n"
        f"{vo_text}\n\n"
        f"## B2B CTA\n{manifest['inbound_cta']}\n",
        encoding="utf-8",
    )

    audio = generate_audio_bundle(
        vo_text=vo_text,
        voice="Charon",
        music_prompt="cinematic dramatic suspense",
        renders_dir=renders_dir,
        music_mood="storytelling",
        repo_root=REPO_ROOT,
    )
    total_dur = round(audio["vo_duration"] + 0.8, 2)
    save_json(
        film_dir / "captions_data.json",
        {"total": total_dur, "words": audio["words"]},
    )
    return {"audio": audio, "script_path": script_path, "total_dur": total_dur}


def render_arsenal_film(mode: str) -> dict:
    film_dir = Path(__file__).resolve().parent
    prep = _prepare_audio_and_script(film_dir)
    audio = prep["audio"]
    total_dur = prep["total_dur"]

    handler = functools.partial(_ArsenalHTTPHandler, directory=str(film_dir))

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
                    args=["--use-gl=angle", "--use-angle=d3d11", "--ignore-gpu-blocklist"],
                )
                page = browser.new_page(viewport={"width": 720, "height": 1280})
                page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="load")
                page.wait_for_function("() => window.__ready === true", timeout=30000)

                if mode == "stills":
                    stills_dir.mkdir(parents=True, exist_ok=True)
                    sample_ts = [
                        round(total_dur * 0.12, 2),
                        round(total_dur * 0.42, 2),
                        round(total_dur * 0.74, 2),
                        round(total_dur * 0.92, 2),
                    ]
                    saved_stills: list[str] = []
                    for t_val in sample_ts:
                        page.evaluate(f"window.renderAt({t_val})")
                        png_bytes = page.locator("#stage").screenshot(type="png")
                        spath = stills_dir / f"still_{t_val:05.2f}.png"
                        spath.write_bytes(png_bytes)
                        saved_stills.append(str(spath))
                    browser.close()
                    return {"mode": "stills", "stills": saved_stills, "total_dur": total_dur}

                fps = 24
                total_frames = int(math.ceil(total_dur * fps))
                raw_mp4 = film_dir / "renders" / "raw_arsenal_film.mp4"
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
                        page.evaluate(f"window.renderAt({t_val:.6f})")
                        ff.stdin.write(page.locator("#stage").screenshot(type="png"))
                        if idx % 60 == 0 or idx == total_frames - 1:
                            print(f"[arsenal-film] Frame {idx + 1}/{total_frames}", flush=True)
                finally:
                    ff.stdin.close()
                    err = ff.stderr.read().decode("utf-8", errors="replace") if ff.stderr else ""
                    rc = ff.wait()
                    if rc != 0:
                        raise RuntimeError(f"FFmpeg PNG pipe failed ({rc}): {err}")
                browser.close()
        finally:
            httpd.shutdown()

    boom_sfx = resolve_mixkit_audio(REPO_ROOT, "cinematic boom", "sfx")
    whoosh_sfx = resolve_mixkit_audio(REPO_ROOT, "wind whoosh", "sfx")
    sfx_events = [
        (whoosh_sfx, total_dur * 0.33, 0.55),
        (boom_sfx, total_dur * 0.66, 0.72),
        (boom_sfx, total_dur * 0.78, 0.78),
        (boom_sfx, total_dur * 0.89, 0.65),
    ]

    final_mp4 = REPO_ROOT / "pilots" / "02_ai_storytelling_v2_arsenal_9x16.mp4"
    master_video_with_audio_and_captions(
        raw_video=raw_mp4,
        vo_wav=audio["vo_wav"],
        bgm_path=audio["bgm_path"],
        srt_path=audio["srt_path"],
        final_mp4=final_mp4,
        target_duration=total_dur,
        burn_captions=False,  # Word-by-word kinetic captions rendered inside scene.js
        sfx_events=sfx_events,
    )

    brief_path = REPO_ROOT / "channels" / "02_ai_storytelling" / "briefs" / "LIVE-02_S-telltale-heart-arsenal.json"
    audit = run_qa_for_pilot(REPO_ROOT, "02_ai_storytelling", brief_path, prep["script_path"], film_dir / "qa_audit.json")
    sheet = extract_contact_sheet(
        final_mp4,
        REPO_ROOT / "pilots" / "contact_sheets" / "02_ai_storytelling_v2_arsenal_sheet.png",
        fractions=(0.12, 0.42, 0.74, 0.92),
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
    parser = argparse.ArgumentParser(description="Render 9:16 Tell-Tale Heart arsenal film")
    parser.add_argument("--mode", choices=["stills", "video"], default="stills")
    args = parser.parse_args(argv)
    res = render_arsenal_film(args.mode)
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
