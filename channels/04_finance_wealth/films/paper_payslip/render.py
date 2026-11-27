"""Render matched flat and paper Finance look tests with Pillow and FFmpeg."""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

W, H, FPS, DURATION = 540, 960, 24, 6
TOTAL, PAY, WITHHELD = 3000, 2400, 600
MODES = ("flat", "paper")
PAPER = "#fbf1db"
INK = "#253c35"
PALE = "#e4d7ba"
MUTED = "#59665a"
GREEN = "#28624d"
RUST = "#924a37"
FOLD_START, FOLD_END = 1.25, 2.65
FONT_FAMILIES = {
    "regular": ("DejaVuSans.ttf", "segoeui.ttf"),
    "bold": ("DejaVuSans-Bold.ttf", "segoeuib.ttf"),
    "display": ("DejaVuSerif-Bold.ttf", "georgiab.ttf"),
}


def bounded(x: float) -> float:
    return max(0.0, min(1.0, x))


def eased(x: float) -> float:
    x = bounded(x)
    return x * x * (3 - 2 * x)


def mix(a: str, b: str, t: float) -> tuple[int, int, int]:
    return tuple(round(int(a[i:i + 2], 16) * (1 - t) + int(b[i:i + 2], 16) * t)
                 for i in (1, 3, 5))


@lru_cache(maxsize=64)
def font(size: int, kind: str, font_dir: str = "") -> ImageFont.FreeTypeFont:
    for name in FONT_FAMILIES[kind]:
        for root in (font_dir, "/usr/share/fonts/truetype/dejavu", "C:/Windows/Fonts", ""):
            candidate = str(Path(root) / name) if root else name
            try:
                return ImageFont.truetype(candidate, size=size)
            except OSError:
                pass
    raise RuntimeError("Install DejaVu fonts or point --font-dir at DejaVu/Windows fonts.")


@lru_cache(maxsize=1)
def background() -> Image.Image:
    image = Image.new("RGB", (W, H), "#eadbbd")
    d = ImageDraw.Draw(image)
    for y in range(H):
        d.line((0, y, W, y), fill=mix("#f7ecd6", "#e5d5b7", y / H))
    for y in range(9, H, 8):
        for x in range(5 + (y % 2), W, 17):
            if (x * 53 + y * 37) % 19 < 5:
                d.point((x, y), fill="#e0d0b0")
    return image


def rupees(value: int) -> str:
    return f"₹{value:,}"


def draw_frame(frame: int, mode: str, font_dir: str = "") -> Image.Image:
    if mode not in MODES or not 0 <= frame < FPS * DURATION:
        raise ValueError("Unknown variant or frame out of range.")
    t = frame / FPS
    progress = eased((t - FOLD_START) / (FOLD_END - FOLD_START))
    reveal = eased((t - 2.25) / .40)
    image = background().copy()
    d = ImageDraw.Draw(image)

    def text(x, y, label, size, color=INK, kind="regular", anchor="lm"):
        d.text((x, y), label, fill=color, font=font(size, kind, font_dir), anchor=anchor)

    d.rounded_rectangle((54, 72, 196, 103), radius=12, fill=GREEN)
    text(125, 88, "MONEY, IN CONTEXT", 12, "#fff4d7", "bold", "mm")
    text(54, 158, "Where did", 50, INK, "display")
    text(54, 214, "₹3,000 go?", 50, INK, "display")
    text(54, 268, "Read a payslip in two numbers.", 21, MUTED)
    d.line((54, 313, 486, 313), fill="#c4b391", width=2)

    d.rounded_rectangle((112, 355, 428, 472), radius=9, fill="#ded0b0")
    d.rounded_rectangle((105, 347, 421, 464), radius=9, fill=PAPER, outline=PALE, width=2)
    text(263, 374, "STARTING AMOUNT", 15, MUTED, "bold", "mm")
    text(263, 417, rupees(TOTAL), 47, INK, "bold", "mm")

    d.line((270, 469, 270, 502), fill="#7f856d", width=2)
    d.ellipse((266, 498, 274, 506), fill=GREEN)
    left, inner_l, inner_r, right = 72, 258, 282, 468
    top, bottom = 527, 656
    if mode == "paper":
        width = max(13, round(186 * progress))
        fold = round(30 * (1 - progress))
        # Two hinged wings with non-coplanar corners and a short shadow sweep.
        for hinge, sign, beige, edge in (
            (inner_l, -1, "#f4e5c2", "#b49a69"), (inner_r, 1, "#eedbbe", "#b79971")
        ):
            far = hinge + sign * width
            d.polygon([(hinge, top + 9), (far + sign * 5, top + 7 + fold),
                       (far + sign * 5, bottom + 9 - fold // 3), (hinge, bottom + 11)], fill="#cfbb96")
            d.polygon([(hinge, top), (far, top + fold), (far, bottom - fold // 3),
                       (hinge, bottom)], fill=beige, outline=edge, width=2)
            d.line((hinge, top + 5, hinge, bottom - 5), fill="#fff3d3", width=3)
            for j in (16, 23):
                if width > 50:
                    d.line((hinge + sign * 12, top + j, far - sign * 12, top + j + fold),
                           fill="#e4cda4", width=1)
    else:
        for x0, x1 in ((left, inner_l), (inner_r, right)):
            d.rounded_rectangle((x0, top, x1, bottom), radius=8,
                                fill=mix("#e5d6b8", "#f8ecd0", progress), outline=PALE, width=2)
    if reveal > 0:
        for cx, label, value, color in ((165, "PAID OUT", PAY, GREEN), (375, "WITHHELD", WITHHELD, RUST)):
            # Keep the same upright, phone-readable overlay in both treatments.
            text(cx, 562, label, 15, mix("#f0dfbd", color, reveal), "bold", "mm")
            text(cx, 613, rupees(value), 36, mix("#f0dfbd", INK, reveal), "bold", "mm")

    d.rounded_rectangle((54, 716, 486, 788), radius=10, fill="#f2e7cc", outline="#cebf9e", width=1)
    if reveal > 0:
        text(270, 752, "₹2,400  +  ₹600  =  ₹3,000", 22,
             mix("#f2e7cc", GREEN, reveal), "bold", "mm")
    d.line((54, 823, 486, 823), fill="#c4b391")
    text(54, 850, "Illustrative example. Not a tax calculation.", 15, MUTED)
    text(54, 890, "VIKRAM  /  FINANCE EXPLAINER", 12, GREEN, "bold")
    return image


def render(out: Path, font_dir: str = "") -> dict:
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("FFmpeg is required for the MP4 export.")
    out.mkdir(parents=True, exist_ok=True)
    for mode in MODES:
        file = out / f"{mode}.mp4"
        cmd = [ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo",
               "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
               "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17",
               "-movflags", "+faststart", str(file)]
        with subprocess.Popen(cmd, stdin=subprocess.PIPE) as encoder:
            assert encoder.stdin is not None
            try:
                for frame in range(DURATION * FPS):
                    encoder.stdin.write(draw_frame(frame, mode, font_dir).tobytes())
            finally:
                encoder.stdin.close()
            if encoder.wait() != 0:
                raise RuntimeError(f"FFmpeg failed for {mode}.")
        draw_frame(83, mode, font_dir).save(out / f"{mode}.png")
    comparison = out / "comparison.mp4"
    sequence = out / "sequence.ffconcat"
    sequence.write_text("ffconcat version 1.0\nfile flat.mp4\nfile paper.mp4\n", encoding="utf-8")
    subprocess.run([ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-f", "concat",
                    "-safe", "1", "-i", str(sequence), "-an", "-c", "copy",
                    "-movflags", "+faststart", str(comparison)], check=True)
    result = {"width": W, "height": H, "fps": FPS, "seconds_per_variant": DURATION,
              "variants": list(MODES), "total": TOTAL, "paid_out": PAY,
              "withheld": WITHHELD, "comparison": comparison.name}
    (out / "render_receipt.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    return result


def verify(font_dir: str = "") -> None:
    assert PAY + WITHHELD == TOTAL
    for mode in MODES:
        a = draw_frame(83, mode, font_dir)
        assert a.size == (W, H) and a.tobytes() == draw_frame(83, mode, font_dir).tobytes()
        assert a.tobytes() != draw_frame(14, mode, font_dir).tobytes()
    for frame in (0, 35, 63, 83, 143):
        flat, paper = (draw_frame(frame, m, font_dir) for m in MODES)
        for common in ((0, 0, W, 518), (0, 700, W, H)):
            assert flat.crop(common).tobytes() == paper.crop(common).tobytes()
    assert draw_frame(43, "flat", font_dir).tobytes() != draw_frame(43, "paper", font_dir).tobytes()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out-dir", type=Path)
    parser.add_argument("--font-dir", default="")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    if not (args.check or args.out_dir):
        parser.error("Pass --check and/or --out-dir.")
    if args.check:
        verify(args.font_dir)
        print("PASS: total, deterministic frames, matched non-treatment regions, distinct folds.")
    if args.out_dir:
        print(json.dumps(render(args.out_dir, args.font_dir), indent=2))


if __name__ == "__main__":
    main()
