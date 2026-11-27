"""Engine 4 (`python_code_finance`): 100% Python Code-Generated Finance Data Video Renderer."""

from __future__ import annotations

import math
import subprocess
import tempfile
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from loops.common.config_loader import save_json

NAVY_BG = (11, 18, 32)
CARD_BG = (22, 34, 56)
GRID_COLOR = (45, 62, 92)
TEXT_PRIMARY = (248, 250, 252)
TEXT_MUTED = (148, 163, 184)
EMERALD = (16, 185, 129)
AMBER = (245, 158, 11)
ROSE = (244, 63, 94)


def _load_font(size: int) -> ImageFont.ImageFont:
    for candidate in ("C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf"):
        if Path(candidate).is_file():
            return ImageFont.truetype(candidate, size=size)
    return ImageFont.load_default()


def _ease_out_cubic(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return 1.0 - pow(1.0 - t, 3)


def _build_chart_spec(manifest: dict[str, Any], brief: dict[str, Any]) -> dict[str, Any]:
    """Build deterministic financial chart parameters from the brief."""
    topic_lower = brief["topic"].lower()
    disclaimer = manifest.get("compliance_rules", {}).get(
        "mandatory_disclaimer_text",
        "Educational content only — not personalized financial, investment, or tax advice.",
    )
    if "fee" in topic_lower or "expense" in topic_lower:
        return {
            "chart_type": "compounding_comparison",
            "title": brief["topic"][:64],
            "subtitle": "20-Year Portfolio Value ($10,000 Initial + $500/mo @ 8% Gross Return)",
            "series": [
                {"label": "0.05% Index Fee", "annual_net": 0.0795, "color": EMERALD},
                {"label": "1.05% High Fee", "annual_net": 0.0695, "color": AMBER},
            ],
            "years": 20,
            "disclaimer": disclaimer,
        }
    return {
        "chart_type": "bar_comparison",
        "title": brief["topic"][:64],
        "subtitle": "Annual Purchasing Power & Yield Comparison (Illustrative %)",
        "bars": [
            {"label": "Standard Checking", "value": 0.4, "color": ROSE},
            {"label": "High-Yield Savings", "value": 4.1, "color": AMBER},
            {"label": "T-Bill Ladder", "value": 4.8, "color": EMERALD},
        ],
        "max_val": 6.0,
        "disclaimer": disclaimer,
    }


def render_finance_frame(spec: dict[str, Any], progress: float, size: tuple[int, int] = (1280, 720)) -> Image.Image:
    """Render a single crisp anti-slop financial visual frame at progress in [0.0, 1.0]."""
    w, h = size
    eased = _ease_out_cubic(progress)
    img = Image.new("RGB", (w, h), NAVY_BG)
    draw = ImageDraw.Draw(img)

    f_title = _load_font(max(24, w // 38))
    f_sub = _load_font(max(16, w // 64))
    f_label = _load_font(max(18, w // 56))
    f_disc = _load_font(max(14, w // 76))

    # Header
    margin_x = int(w * 0.06)
    draw.text((margin_x, int(h * 0.06)), spec["title"], fill=TEXT_PRIMARY, font=f_title)
    draw.text((margin_x, int(h * 0.13)), spec["subtitle"], fill=TEXT_MUTED, font=f_sub)

    # Chart card
    card_box = [margin_x, int(h * 0.21), w - margin_x, int(h * 0.85)]
    draw.rounded_rectangle(card_box, radius=20, fill=CARD_BG, outline=GRID_COLOR, width=2)

    plot_x0 = card_box[0] + 90
    plot_y0 = card_box[1] + 55
    plot_x1 = card_box[2] - 70
    plot_y1 = card_box[3] - 75

    # Horizontal gridlines
    for step in range(5):
        gy = int(plot_y0 + (plot_y1 - plot_y0) * (step / 4.0))
        draw.line([(plot_x0, gy), (plot_x1, gy)], fill=GRID_COLOR, width=1)

    if spec["chart_type"] == "compounding_comparison":
        years = int(spec["years"])
        max_val = 310000.0
        for s_idx, series in enumerate(spec["series"]):
            r = series["annual_net"] / 12.0
            pts: list[tuple[int, int]] = []
            visible_years = max(1, int(round(years * eased)))
            final_val = 10000.0
            for yr in range(visible_years + 1):
                months = yr * 12
                val = 10000.0 * pow(1 + r, months) + (500.0 * ((pow(1 + r, months) - 1) / r) if months > 0 else 0.0)
                final_val = val
                px = int(plot_x0 + (plot_x1 - plot_x0) * (yr / years))
                py = int(plot_y1 - (plot_y1 - plot_y0) * min(1.0, val / max_val))
                pts.append((px, py))
            if len(pts) >= 2:
                draw.line(pts, fill=tuple(series["color"]), width=5)
            last_x, last_y = pts[-1]
            draw.ellipse([last_x - 6, last_y - 6, last_x + 6, last_y + 6], fill=tuple(series["color"]))
            draw.text((plot_x0 + 20, plot_y0 + 10 + s_idx * 34), f"{series['label']}: ${final_val:,.0f}", fill=tuple(series["color"]), font=f_label)
    else:
        bars = spec["bars"]
        max_val = float(spec["max_val"])
        slot_w = (plot_x1 - plot_x0) // len(bars)
        bar_w = int(slot_w * 0.45)
        for idx, bar in enumerate(bars):
            bx0 = plot_x0 + idx * slot_w + (slot_w - bar_w) // 2
            bx1 = bx0 + bar_w
            cur_val = float(bar["value"]) * eased
            bh = int((plot_y1 - plot_y0) * min(1.0, cur_val / max_val))
            by0 = plot_y1 - bh
            draw.rounded_rectangle([bx0, by0, bx1, plot_y1], radius=10, fill=tuple(bar["color"]))
            draw.text((bx0, max(plot_y0, by0 - 32)), f"{cur_val:.1f}%", fill=TEXT_PRIMARY, font=f_label)
            draw.text((bx0 - 10, plot_y1 + 16), bar["label"], fill=TEXT_MUTED, font=f_sub)

    # Mandatory non-financial-advice disclaimer bar baked into every frame
    bar_y0 = int(h * 0.90)
    draw.rectangle([0, bar_y0, w, h], fill=(7, 12, 22))
    draw.line([(0, bar_y0), (w, bar_y0)], fill=EMERALD, width=2)
    draw.text((margin_x, bar_y0 + 18), spec["disclaimer"], fill=TEXT_MUTED, font=f_disc)
    return img


def render_finance_video(
    manifest: dict[str, Any],
    brief: dict[str, Any],
    work_dir: Path,
    render_mp4: bool = False,
    fps: int = 24,
    duration_sec: float = 3.0,
) -> dict[str, Any]:
    """Generate spec + preview PNG always, and encode 100% Python MP4 via ffmpeg when requested."""
    spec = _build_chart_spec(manifest, brief)
    spec_path = work_dir / "chart_spec.json"
    save_json(spec_path, spec)

    renders_dir = work_dir / "renders"
    renders_dir.mkdir(parents=True, exist_ok=True)
    preview_path = renders_dir / "preview_frame.png"
    render_finance_frame(spec, progress=0.85, size=(1280, 720)).save(preview_path, format="PNG")

    artifacts: dict[str, str] = {
        "chart_spec": str(spec_path),
        "preview_frame_png": str(preview_path),
    }

    mp4_path = renders_dir / "finance_visual.mp4"
    if render_mp4:
        total_frames = max(2, int(round(fps * duration_sec)))
        with tempfile.TemporaryDirectory(prefix="fin_frames_") as ftmp:
            ftmp_path = Path(ftmp)
            for idx in range(total_frames):
                prog = idx / max(1, total_frames - 1)
                frame = render_finance_frame(spec, progress=prog, size=(1280, 720))
                # Ensure numpy array pipeline compatibility for downstream processing
                arr = np.asarray(frame, dtype=np.uint8)
                Image.fromarray(arr).save(ftmp_path / f"frame_{idx:04d}.png", format="PNG")
            subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-framerate",
                    str(fps),
                    "-i",
                    str(ftmp_path / "frame_%04d.png"),
                    "-c:v",
                    "libx264",
                    "-pix_fmt",
                    "yuv420p",
                    str(mp4_path),
                ],
                check=True,
                capture_output=True,
                timeout=120,
            )
        artifacts["finance_visual_mp4"] = str(mp4_path)

    return {
        "engine": "python_code_finance",
        "artifacts": artifacts,
        "commands": [],  # Zero AI video generation calls needed
    }
