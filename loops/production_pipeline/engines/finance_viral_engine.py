"""Engine 5 (`python_viral_vertical_finance`): 100/100 Viral 9:16 Layman Dark-Truth Wealth Engine."""

from __future__ import annotations

import math
import re
import subprocess
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFont

from loops.common.config_loader import load_channel_manifest, load_json, save_json
from loops.production_pipeline.engines.godmode_bridge import resolve_mixkit_audio
from loops.production_pipeline.pilot_media_utils import (
    extract_contact_sheet,
    generate_audio_bundle,
    master_video_with_audio_and_captions,
    probe_duration,
    probe_media,
    run_qa_for_pilot,
)

OBSIDIAN = (7, 11, 20)
SLATE_CARD = (17, 25, 42)
BORDER_DIM = (42, 58, 86)
WHITE = (248, 250, 252)
MUTED = (148, 163, 184)
NEON_GREEN = (34, 197, 94)
GOLD = (250, 204, 21)
CRIMSON = (239, 68, 68)
DARK_RED = (95, 18, 28)

POWER_WORDS = {
    "ILLEGAL", "LEGAL", "TAX", "TAXES", "ZERO", "0%", "RICH", "WEALTHY", "BILLIONAIRES",
    "BORROW", "LOAN", "ASSETS", "SELL", "MILLION", "TRICK", "LOOPHOLE", "BANKS", "BANK",
    "CHEATING", "SECRET", "FOREVER", "NEVER", "99%", "1%", "IRS", "RULE", "CASH",
}


def _font(size: int, bold: bool = True) -> ImageFont.ImageFont:
    paths = (
        ["C:/Windows/Fonts/impact.ttf", "C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arialbd.ttf"]
        if bold
        else ["C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf"]
    )
    # Prefer Segoe UI Bold for clean modern viral readability
    if bold:
        paths = ["C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arialbd.ttf"]
    for p in paths:
        if Path(p).is_file():
            return ImageFont.truetype(p, size=size)
    return ImageFont.load_default()


def _ease_out(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return 1.0 - pow(1.0 - t, 3)


def _draw_bg_grid(draw: ImageDraw.ImageDraw, w: int, h: int, t: float, accent: tuple[int, int, int]) -> None:
    """Subtle drifting geometric grid + radial glow bar so no frame ever feels static."""
    offset = int((t * 36.0) % 90)
    grid_col = (18, 28, 46)
    for x in range(0, w, 90):
        draw.line([(x, 0), (x, h)], fill=grid_col, width=1)
    for y in range(-90 + offset, h, 90):
        draw.line([(0, y), (w, y)], fill=grid_col, width=1)
    # Top edge accent bar
    draw.rectangle([0, 0, w, 10], fill=accent)


def _draw_kinetic_captions(
    draw: ImageDraw.ImageDraw,
    words: list[dict[str, Any]],
    t: float,
    w: int,
    y_center: int = 1260,
) -> None:
    """Render 3-4 word viral kinetic captions with gold/neon-green active word pop."""
    if not words:
        return
    active_idx = -1
    for i, item in enumerate(words):
        if item["start"] <= t <= item["end"] + 0.12:
            active_idx = i
            break
    if active_idx == -1:
        # Find nearest just-spoken word within 0.35s
        for i, item in enumerate(words):
            if item["start"] <= t <= item["end"] + 0.40:
                active_idx = i
    if active_idx == -1:
        return

    chunk_start = (active_idx // 3) * 3
    chunk = words[chunk_start : chunk_start + 3]
    f_norm = _font(64, bold=True)
    f_pop = _font(72, bold=True)

    # Measure total width of the 3-word chunk
    widths: list[int] = []
    for idx_off, item in enumerate(chunk):
        is_active = (chunk_start + idx_off) == active_idx
        fnt = f_pop if is_active else f_norm
        bbox = draw.textbbox((0, 0), item["word"].upper(), font=fnt, stroke_width=5)
        widths.append(bbox[2] - bbox[0])

    space = 24
    total_w = sum(widths) + space * max(0, len(chunk) - 1)
    # If too wide for 1080px, wrap to 2 lines cleanly
    if total_w > w - 110:
        f_norm = _font(54, bold=True)
        f_pop = _font(60, bold=True)
        widths = []
        for idx_off, item in enumerate(chunk):
            is_active = (chunk_start + idx_off) == active_idx
            fnt = f_pop if is_active else f_norm
            bbox = draw.textbbox((0, 0), item["word"].upper(), font=fnt, stroke_width=5)
            widths.append(bbox[2] - bbox[0])
        total_w = sum(widths) + 18 * max(0, len(chunk) - 1)
        space = 18

    x = (w - total_w) // 2
    # Subtle dark pill behind captions for instant contrast
    draw.rounded_rectangle([max(36, x - 34), y_center - 58, min(w - 36, x + total_w + 34), y_center + 58], radius=22, fill=(7, 11, 20, 220))

    for idx_off, item in enumerate(chunk):
        raw = item["word"].upper()
        clean = re.sub(r"[^A-Z0-9%$]", "", raw)
        is_active = (chunk_start + idx_off) == active_idx
        fnt = f_pop if is_active else f_norm
        if is_active:
            color = NEON_GREEN if clean in POWER_WORDS else GOLD
        else:
            color = WHITE
        dy = -6 if is_active else 0
        draw.text((x, y_center - 36 + dy), raw, fill=color, font=fnt, stroke_width=5, stroke_fill=(0, 0, 0))
        x += widths[idx_off] + space


def _render_viral_frame(
    t: float,
    total_dur: float,
    words: list[dict[str, Any]],
    disclaimer: str,
    w: int = 1080,
    h: int = 1920,
) -> Image.Image:
    """Render one frame of the 9:16 dark-truth viral finance reel."""
    frac = t / max(1.0, total_dur)
    img = Image.new("RGBA", (w, h), (*OBSIDIAN, 255))
    draw = ImageDraw.Draw(img)

    f_huge = _font(92, bold=True)
    f_title = _font(62, bold=True)
    f_med = _font(42, bold=True)
    f_small = _font(32, bold=False)
    f_disc = _font(22, bold=False)

    # Impact micro-shake on Beat 1 slam (first 0.35s) and Beat transitions
    shake_x, shake_y = 0, 0
    if t < 0.32:
        amp = int(16 * (1.0 - t / 0.32))
        shake_x = int(amp * math.sin(t * 75.0))
        shake_y = int(amp * math.cos(t * 62.0))

    if frac < 0.16:
        # BEAT 1 (0-3.5s): "SOUNDS ILLEGAL / 100% LEGAL" Hook Slam
        _draw_bg_grid(draw, w, h, t, CRIMSON)
        p = _ease_out(frac / 0.08)
        draw.rounded_rectangle([80 + shake_x, 210 + shake_y, w - 80 + shake_x, 450 + shake_y], radius=26, fill=DARK_RED, outline=CRIMSON, width=6)
        draw.text((135 + shake_x, 275 + shake_y), "SOUNDS ILLEGAL", fill=WHITE, font=f_huge)

        if frac > 0.04:
            draw.rounded_rectangle([110, 500, w - 110, 720], radius=26, fill=(10, 48, 28), outline=NEON_GREEN, width=6)
            draw.text((170, 558), "100% LEGAL", fill=NEON_GREEN, font=f_huge)

        draw.rounded_rectangle([80, 790, w - 80, 1070], radius=24, fill=SLATE_CARD, outline=GOLD, width=3)
        draw.text((125, 835), "THE BILLIONAIRE", fill=GOLD, font=f_title)
        draw.text((125, 920), "BUY · BORROW · DIE LOOPHOLE", fill=WHITE, font=f_med)
        draw.text((125, 990), f"IRS Sec. 1014 + SBLOC Mechanics", fill=MUTED, font=f_small)

    elif frac < 0.36:
        # BEAT 2: What 99% Do (Red) vs What The Wealthy Do (Emerald)
        _draw_bg_grid(draw, w, h, t, GOLD)
        local_p = _ease_out((frac - 0.16) / 0.08)
        draw.text((90, 140), "WHY 99% STAY BROKE", fill=GOLD, font=f_title)

        # Top card: 99% Trap
        draw.rounded_rectangle([80, 260, w - 80, 600], radius=26, fill=(45, 16, 24), outline=CRIMSON, width=5)
        draw.text((125, 295), "WHAT YOU ARE TOLD:", fill=CRIMSON, font=f_med)
        draw.text((125, 370), "Sell Assets -> Pay Up To 37% Tax", fill=WHITE, font=f_med)
        # Animated red slash line across trap
        slash_x = int(120 + (w - 240) * local_p)
        draw.line([(120, 415), (slash_x, 415)], fill=CRIMSON, width=10)
        draw.text((125, 485), "Result: Instant 1/3rd wealth haircut", fill=(252, 165, 165), font=f_small)

        # Bottom card: Wealthy Playbook
        draw.rounded_rectangle([80, 655, w - 80, 1040], radius=26, fill=(10, 40, 28), outline=NEON_GREEN, width=5)
        draw.text((125, 690), "WHAT THE WEALTHY DO:", fill=NEON_GREEN, font=f_med)
        draw.text((125, 765), "Never Sell. Borrow Against It.", fill=WHITE, font=f_title)
        draw.text((125, 875), "Debt = 0% Taxable Income Event", fill=GOLD, font=f_med)
        draw.text((125, 955), "Assets keep compounding untouched.", fill=(167, 243, 208), font=f_small)

    elif frac < 0.60:
        # BEAT 3: 3-Step Layman Mechanism Diagram
        _draw_bg_grid(draw, w, h, t, NEON_GREEN)
        local_p = (frac - 0.36) / 0.24
        draw.text((90, 130), "3-STEP LEGAL LOOPHOLE", fill=NEON_GREEN, font=f_title)

        steps = [
            ("1. OWN APPRECIATING ASSETS", "Index funds, equity, or real estate", 0.0, NEON_GREEN),
            ("2. OPEN A CREDIT LINE (SBLOC)", "Bank lends 50-65% against your portfolio", 0.30, GOLD),
            ("3. SPEND CASH AT 0% TAX", "Loans aren't income; growth beats interest", 0.62, NEON_GREEN),
        ]
        for idx, (head, sub, thresh, col) in enumerate(steps):
            y0 = 260 + idx * 275
            active = local_p >= thresh
            border = col if active else BORDER_DIM
            fill = SLATE_CARD if active else (12, 18, 30)
            draw.rounded_rectangle([80, y0, w - 80, y0 + 215], radius=24, fill=fill, outline=border, width=5 if active else 2)
            draw.text((120, y0 + 36), head, fill=col if active else MUTED, font=f_med)
            draw.text((120, y0 + 115), sub, fill=WHITE if active else MUTED, font=f_small)
            if idx < 2:
                draw.polygon([(w // 2 - 22, y0 + 225), (w // 2 + 22, y0 + 225), (w // 2, y0 + 260)], fill=col if active else BORDER_DIM)

    elif frac < 0.84:
        # BEAT 4: Animated Wealth Counter & Bar Showdown
        _draw_bg_grid(draw, w, h, t, NEON_GREEN)
        local_p = _ease_out((frac - 0.60) / 0.18)
        draw.text((90, 130), "THE $1,000,000 MATH", fill=GOLD, font=f_title)
        draw.text((90, 215), "Need $250,000 cash today? Compare:", fill=MUTED, font=f_small)

        draw.rounded_rectangle([80, 300, w - 80, 1080], radius=28, fill=SLATE_CARD, outline=BORDER_DIM, width=3)

        # Animated Bars
        bar_base_y = 920
        max_bar_h = 460
        sell_h = int(max_bar_h * 0.63 * local_p)
        hold_h = int(max_bar_h * 1.00 * local_p)

        # Left bar: Sell & Pay Tax
        draw.rounded_rectangle([180, bar_base_y - sell_h, 430, bar_base_y], radius=18, fill=CRIMSON)
        draw.text((195, max(340, bar_base_y - sell_h - 65)), f"${int(630 * local_p)}K", fill=CRIMSON, font=f_title)
        draw.text((175, bar_base_y + 25), "SELL + TAX", fill=WHITE, font=f_med)

        # Right bar: Borrow & Compound
        draw.rounded_rectangle([610, bar_base_y - hold_h, 860, bar_base_y], radius=18, fill=NEON_GREEN)
        draw.text((605, max(340, bar_base_y - hold_h - 65)), f"${int(1000 * local_p)}K+", fill=NEON_GREEN, font=f_title)
        draw.text((575, bar_base_y + 25), "BORROW (0% TAX)", fill=GOLD, font=f_med)

        if local_p > 0.7:
            draw.rounded_rectangle([130, 330, 560, 415], radius=14, fill=DARK_RED, outline=CRIMSON, width=3)
            draw.text((158, 348), "-$370,000 GONE FOREVER", fill=WHITE, font=f_small)

    else:
        # BEAT 5: Loop-Back Golden Mantra & CTA
        _draw_bg_grid(draw, w, h, t, GOLD)
        draw.rounded_rectangle([80, 220, w - 80, 760], radius=28, fill=SLATE_CARD, outline=GOLD, width=5)
        draw.text((125, 275), "THE GOLDEN MANTRA:", fill=GOLD, font=f_med)
        draw.text((125, 375), "Broke people buy liabilities.", fill=CRIMSON, font=f_title)
        draw.text((125, 480), "Rich people buy assets—", fill=WHITE, font=f_title)
        draw.text((125, 585), "and borrow tax-free forever.", fill=NEON_GREEN, font=f_title)

        draw.rounded_rectangle([80, 820, w - 80, 1050], radius=24, fill=(10, 40, 28), outline=NEON_GREEN, width=4)
        draw.text((125, 865), "FOLLOW FOR REAL WEALTH MATH", fill=NEON_GREEN, font=f_med)
        draw.text((125, 940), "Fintech teams: automate viral reels via link", fill=WHITE, font=f_small)

    # Kinetic word-by-word captions in upper-lower third (clear of UI & disclaimer)
    _draw_kinetic_captions(draw, words, t, w, y_center=1290)

    # Subtle bottom disclaimer bar (passes qa_gate.py without cluttering center stage)
    draw.rectangle([0, h - 130, w, h], fill=(5, 8, 15, 240))
    draw.line([(0, h - 130), (w, h - 130)], fill=(34, 197, 94, 160), width=2)
    draw.text((54, h - 85), disclaimer, fill=MUTED, font=f_disc)
    return img.convert("RGB")


def build_viral_finance_pilot(
    repo_root: Path,
    brief_path: Path,
    pilots_dir: Path,
    out_filename: str = "04_finance_wealth_v2_viral_9x16.mp4",
) -> dict[str, Any]:
    """Render 100/100 9:16 viral vertical finance reel with kinetic captions and Mixkit SFX/BGM."""
    cid = "04_finance_wealth"
    cdir, manifest = load_channel_manifest(repo_root, cid)
    brief = load_json(brief_path)
    work_dir = cdir / "productions" / f"VIRAL_V2_{brief['brief_id']}"
    renders_dir = work_dir / "renders"
    renders_dir.mkdir(parents=True, exist_ok=True)

    disclaimer = manifest["compliance_rules"]["mandatory_disclaimer_text"]
    vo_text = (
        "This sounds completely illegal, but billionaires use this tax rule every single day—and it is one hundred percent legal. "
        "Ninety-nine percent of people sell their investments when they need cash, losing up to thirty-seven percent straight to taxes. "
        "The wealthy never sell. Instead, they pledge their appreciating assets to a bank and borrow tax-free cash against them. "
        "Because loan proceeds are not taxable income, your million-dollar portfolio stays untouched and compounds faster than the interest. "
        "Educational content only — not personalized financial, investment, or tax advice. "
        "And that is why the rich never pay tax the way you do—because..."
    )
    script_md = (
        f"# {brief['topic']}\n\n**Format:** 9:16 Viral Dark-Truth Finance\n\n"
        f"{vo_text}\n\n## Mandatory Disclosure\n{disclaimer}\n\n## B2B CTA\n{manifest['inbound_cta']}\n"
    )
    script_path = work_dir / "script.md"
    script_path.write_text(script_md, encoding="utf-8")

    audio = generate_audio_bundle(
        vo_text=vo_text,
        voice="Puck",
        music_prompt="cinematic dramatic thriller",
        renders_dir=renders_dir,
        music_mood="finance",
        repo_root=repo_root,
    )
    target_dur = audio["vo_duration"] + 0.4

    w, h, fps = 1080, 1920, 30
    total_frames = int(math.ceil(target_dur * fps))
    raw_mp4 = renders_dir / "raw_viral_finance.mp4"

    ff = subprocess.Popen(
        [
            "ffmpeg", "-y", "-f", "rawvideo", "-vcodec", "rawvideo", "-pix_fmt", "rgb24",
            "-s", f"{w}x{h}", "-r", str(fps), "-i", "-",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "fast", str(raw_mp4),
        ],
        stdin=subprocess.PIPE,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )
    assert ff.stdin is not None
    try:
        for idx in range(total_frames):
            t = idx / fps
            frame = _render_viral_frame(t, target_dur, audio["words"], disclaimer, w=w, h=h)
            ff.stdin.write(frame.tobytes())
    finally:
        ff.stdin.close()
        stderr_out = ff.stderr.read().decode("utf-8", errors="replace") if ff.stderr else ""
        ret = ff.wait()
        if ret != 0:
            raise RuntimeError(f"FFmpeg pipe failed for viral finance v2: {stderr_out}")

    # Real Mixkit SFX hits on hook slam and beat transitions
    boom_sfx = resolve_mixkit_audio(repo_root, "cinematic boom", "sfx")
    whoosh_sfx = resolve_mixkit_audio(repo_root, "wind whoosh", "sfx")
    sfx_events = [
        (boom_sfx, 0.05, 0.65),
        (whoosh_sfx, target_dur * 0.16, 0.50),
        (whoosh_sfx, target_dur * 0.36, 0.50),
        (whoosh_sfx, target_dur * 0.60, 0.50),
        (boom_sfx, target_dur * 0.84, 0.55),
    ]

    final_mp4 = pilots_dir / out_filename
    master_video_with_audio_and_captions(
        raw_video=raw_mp4,
        vo_wav=audio["vo_wav"],
        bgm_path=audio["bgm_path"],
        srt_path=audio["srt_path"],
        final_mp4=final_mp4,
        target_duration=target_dur,
        burn_captions=False,  # Word-by-word kinetic captions already baked into Python frames!
        sfx_events=sfx_events,
    )
    audit = run_qa_for_pilot(repo_root, cid, brief_path, script_path, work_dir / "qa_audit.json")
    sheet = extract_contact_sheet(final_mp4, pilots_dir / "contact_sheets" / "04_finance_wealth_v2_sheet.png", fractions=(0.06, 0.25, 0.48, 0.75))
    meta = probe_media(final_mp4)
    return {
        "channel_id": cid,
        "mp4": str(final_mp4),
        "contact_sheet": str(sheet),
        "duration": probe_duration(final_mp4),
        "qa_passed": audit["passed"],
        "streams": [f"{s['codec_type']}:{s['codec_name']}" for s in meta.get("streams", [])],
    }


def build_viral_finance_plan(manifest: dict[str, Any], brief: dict[str, Any], work_dir: Path) -> dict[str, Any]:
    """Pipeline spec emitter for run_pipeline.py dry-runs."""
    spec_path = work_dir / "viral_finance_spec.json"
    save_json(
        spec_path,
        {
            "engine": "python_viral_vertical_finance",
            "aspect_ratio": "9:16",
            "fps": 30,
            "hook_formula": "sounds_illegal_100_percent_legal",
            "kinetic_captions": True,
            "audio_source": "mixkit_library",
            "topic": brief["topic"],
        },
    )
    return {"engine": "python_viral_vertical_finance", "artifacts": {"viral_finance_spec": str(spec_path)}, "commands": []}


def main(argv: list[str] | None = None) -> int:
    import argparse
    import json
    from loops.common.config_loader import find_repo_root

    parser = argparse.ArgumentParser(description="Build 9:16 viral finance reel")
    parser.add_argument("--brief", type=Path, default=None)
    args = parser.parse_args(argv)
    root = find_repo_root(Path(__file__))
    brief = args.brief or (root / "channels" / "04_finance_wealth" / "briefs" / "BRIEF-04_F-fin-002.json")
    res = build_viral_finance_pilot(root, brief.resolve(), root / "pilots")
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
