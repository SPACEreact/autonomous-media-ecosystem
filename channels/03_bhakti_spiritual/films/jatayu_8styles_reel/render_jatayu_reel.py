"""Render 9:16 Jatayu x Pushpak Viman 8-Styles Reel using shared rig + Punchy VFX/Lightning Kit + Mixkit -14 LUFS mastering."""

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
REUSABLE_ROOT = REPO_ROOT / "knowledge" / "reusable"


class _JatayuHTTPHandler(http.server.SimpleHTTPRequestHandler):
    """Serve film directory and map /knowledge_reusable/* to workspace knowledge/reusable/*."""

    def translate_path(self, path: str) -> str:
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean.startswith("/knowledge_reusable/"):
            rel = clean[len("/knowledge_reusable/") :]
            return str(REUSABLE_ROOT / rel)
        return super().translate_path(path)

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        return


def _compute_stage_windows(words: list[dict], total_dur: float) -> tuple[list[list[float]], float, list[float]]:
    """Align each of the 8 art style cards & strike SFX timestamps directly to the spoken style words."""
    cues = ["lippan", "madhubani", "shadow", "warli", "anime", "cyanotype", "pichwai", "tanjore"]
    end_cue = "which"
    starts: list[float] = []
    for cue in cues:
        hit = next((float(w["start"]) for w in words if cue in str(w["word"]).lower()), None)
        starts.append(hit if hit is not None else (2.0 + len(starts) * 2.0))
    end_grid_start = next(
        (float(w["start"]) for w in words if end_cue in str(w["word"]).lower()),
        max(starts[-1] + 2.5, total_dur - 4.0),
    )
    windows: list[list[float]] = []
    strikes: list[float] = []
    for i, st in enumerate(starts):
        en = starts[i + 1] if i + 1 < len(starts) else end_grid_start
        windows.append([round(st, 3), round(en, 3)])
        strikes.append(round(st + 0.5 * (en - st), 3))
    return windows, round(end_grid_start, 3), strikes


def _prepare_audio_and_script(film_dir: Path) -> dict:
    _, manifest = load_channel_manifest(REPO_ROOT, "03_bhakti_spiritual")
    renders_dir = film_dir / "renders"
    renders_dir.mkdir(parents=True, exist_ok=True)

    vo_text = (
        "One timeless Ramayana hero moment—Jatayu diving to strike the golden Pushpak Viman—imagined across eight art styles. "
        "Lippan from Gujarat. Madhubani from Bihar. Shadow Puppet from Andhra Pradesh. Warli from Maharashtra. "
        "Anime Cel. Cyanotype Blueprint. Pichwai from Nathdwara. And golden Tanjore from Tamil Nadu. "
        "Which style should we animate next?"
    )
    script_path = film_dir / "script.md"
    script_path.write_text(
        "# Jatayu x Pushpak Viman — 8 Inspired Art Styles\n\n"
        f"{vo_text}\n\n"
        f"## Attribution & CTA\nDigital animations inspired by Indian traditional art forms.\n"
        f"{manifest['inbound_cta']}\nSubscribe to our B2B Video-Ad System.\n",
        encoding="utf-8",
    )

    audio = generate_audio_bundle(
        vo_text=vo_text,
        voice="Charon",
        music_prompt="dramatic epic Indian orchestral",
        renders_dir=renders_dir,
        music_mood="storytelling",
        repo_root=REPO_ROOT,
    )
    total_dur = max(20.6, round(audio["vo_duration"] + 1.0, 2))
    card_windows, end_grid_start, strike_times = _compute_stage_windows(audio["words"], total_dur)
    save_json(
        film_dir / "captions_data.json",
        {
            "total": total_dur,
            "words": audio["words"],
            "card_windows": card_windows,
            "end_grid_start": end_grid_start,
            "strike_times": strike_times,
        },
    )
    return {
        "audio": audio,
        "script_path": script_path,
        "total_dur": total_dur,
        "card_windows": card_windows,
        "end_grid_start": end_grid_start,
        "strike_times": strike_times,
    }


def render_jatayu_reel(mode: str) -> dict:
    film_dir = Path(__file__).resolve().parent
    prep = _prepare_audio_and_script(film_dir)
    audio = prep["audio"]
    total_dur = prep["total_dur"]

    handler = functools.partial(_JatayuHTTPHandler, directory=str(film_dir))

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
                    st = prep["strike_times"]
                    sample_ts = [
                        4.85,                          # Title full hero beat
                        st[0],                         # 01 Lippan exact strike
                        st[1],                         # 02 Madhubani exact strike
                        st[4],                         # 05 Anime Cel + Lightning exact strike
                        st[7],                         # 08 Tanjore exact strike
                        round(prep["end_grid_start"] + 1.2, 2),  # 2x4 End Grid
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
                raw_mp4 = film_dir / "renders" / "raw_jatayu_reel.mp4"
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
                            print(f"[jatayu-8styles] Frame {idx + 1}/{total_frames}", flush=True)
                finally:
                    ff.stdin.close()
                    err = ff.stderr.read().decode("utf-8", errors="replace") if ff.stderr else ""
                    rc = ff.wait()
                    if rc != 0:
                        raise RuntimeError(f"FFmpeg PNG pipe failed ({rc}): {err}")
                browser.close()
        finally:
            httpd.shutdown()

    # Rotate multiple real Mixkit SFX across card strikes ("Variation Prevents Fatigue" rule)
    sfx_dir = Path(r"C:\godmode-25d-anime-studio\assets\audio\sfx")
    whoosh_sfx = sfx_dir / "wind-whoosh_ecc3eb20.mp3"
    sword_sfx = sfx_dir / "sword-clash_80b74456.mp3"
    drum_sfx = sfx_dir / "war-drum_fa6cb655.mp3"
    bell_sfx = sfx_dir / "giant-bell_b8f1dc31.mp3"
    boom_sfx = resolve_mixkit_audio(REPO_ROOT, "cinematic boom", "sfx")
    horn_sfx = sfx_dir / "brass-horn_4ebe493c.mp3"

    st = prep["strike_times"]
    sfx_events = [
        (horn_sfx, 0.25, 0.40),
        (whoosh_sfx, max(0.5, prep["card_windows"][0][0] - 0.3), 0.45),
        (sword_sfx, st[0], 0.56),   # 01 Lippan strike
        (drum_sfx, st[1], 0.58),    # 02 Madhubani strike
        (whoosh_sfx, st[2] - 0.25, 0.45),
        (sword_sfx, st[3], 0.56),   # 04 Warli strike
        (boom_sfx, st[4], 0.72),    # 05 Anime + Lightning strike
        (drum_sfx, st[5], 0.55),    # 06 Blueprint lock
        (sword_sfx, st[6], 0.52),   # 07 Pichwai strike
        (bell_sfx, st[7], 0.65),    # 08 Tanjore gold sweep strike
    ]

    final_mp4 = REPO_ROOT / "pilots" / "03_bhakti_jatayu_8styles_punchy_9x16.mp4"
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

    brief_path = REPO_ROOT / "channels" / "03_bhakti_spiritual" / "briefs" / "LIVE-03_B-jatayu-8styles-reel.json"
    audit = run_qa_for_pilot(REPO_ROOT, "03_bhakti_spiritual", brief_path, prep["script_path"], film_dir / "qa_audit.json")
    sheet = extract_contact_sheet(
        final_mp4,
        REPO_ROOT / "pilots" / "contact_sheets" / "03_bhakti_jatayu_8styles_sheet.png",
        fractions=(
            round(st[0] / total_dur, 3),
            round(st[2] / total_dur, 3),
            round(st[4] / total_dur, 3),
            round((prep["end_grid_start"] + 1.0) / total_dur, 3),
        ),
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
    parser = argparse.ArgumentParser(description="Render 9:16 Jatayu 8-styles showcase reel")
    parser.add_argument("--mode", choices=["stills", "video"], default="stills")
    args = parser.parse_args(argv)
    res = render_jatayu_reel(args.mode)
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
