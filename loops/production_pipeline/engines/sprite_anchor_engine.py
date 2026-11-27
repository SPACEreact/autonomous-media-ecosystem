"""Engine 1 (`sprite_anchor_hybrid`): 2D Modular AI Sprite Anchor + Hybrid Real/AI/Code B-Roll."""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFont

from loops.common.config_loader import load_json, save_json


def _load_font(size: int) -> ImageFont.ImageFont:
    for candidate in ("C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf"):
        if Path(candidate).is_file():
            return ImageFont.truetype(candidate, size=size)
    return ImageFont.load_default()


def _draw_eyebrow(draw: ImageDraw.ImageDraw, cx: int, y: int, side: int, style: str) -> None:
    """Draw left (side=-1) or right (side=1) interchangeable eyebrow."""
    x0 = cx + side * 42
    x1 = cx + side * 12
    if style == "raised_curious":
        pts = [(x0, y - 8 if side == 1 else y), (cx + side * 27, y - 16), (x1, y - 10)]
    elif style == "furrowed_skeptical":
        pts = [(x0, y - 10), (cx + side * 27, y - 4), (x1, y + 6)]
    elif style == "surprised":
        pts = [(x0, y - 14), (cx + side * 27, y - 22), (x1, y - 14)]
    elif style == "focused":
        pts = [(x0, y - 4), (cx + side * 27, y - 6), (x1, y + 2)]
    else:
        pts = [(x0, y), (cx + side * 27, y - 5), (x1, y)]
    draw.line(pts, fill=(30, 35, 48, 255), width=5)


def _draw_eye(draw: ImageDraw.ImageDraw, cx: int, y: int, side: int, style: str) -> None:
    """Draw interchangeable eye states."""
    ex = cx + side * 27
    if style == "closed_blink":
        draw.arc([ex - 12, y - 5, ex + 12, y + 7], start=15, end=165, fill=(25, 30, 42, 255), width=4)
        return
    if style == "half_blink":
        draw.chord([ex - 12, y - 4, ex + 12, y + 10], start=0, end=180, fill=(255, 255, 255, 255), outline=(25, 30, 42, 255), width=3)
        draw.ellipse([ex - 4, y + 1, ex + 4, y + 7], fill=(25, 30, 42, 255))
        return
    r = 12 if style == "wide" else 9
    draw.ellipse([ex - 12, y - r, ex + 12, y + r], fill=(255, 255, 255, 255), outline=(25, 30, 42, 255), width=3)
    pupil_dx = 6 if style in {"glance_screen", "side_eye"} else 0
    pupil_dy = -2 if style == "side_eye" else 0
    draw.ellipse([ex - 5 + pupil_dx, y - 5 + pupil_dy, ex + 5 + pupil_dx, y + 5 + pupil_dy], fill=(25, 30, 42, 255))


def _draw_mouth(draw: ImageDraw.ImageDraw, cx: int, y: int, viseme: str) -> None:
    """Draw interchangeable mouth visemes."""
    if viseme == "smile":
        draw.arc([cx - 22, y - 10, cx + 22, y + 14], start=15, end=165, fill=(40, 28, 30, 255), width=4)
    elif viseme == "smirk":
        draw.line([(cx - 18, y + 2), (cx + 6, y + 4), (cx + 22, y - 6)], fill=(40, 28, 30, 255), width=4)
    elif viseme == "awkward_grin":
        draw.rounded_rectangle([cx - 24, y - 6, cx + 24, y + 7], radius=5, fill=(248, 250, 252, 255), outline=(40, 28, 30, 255), width=3)
        draw.line([(cx - 20, y), (cx + 20, y)], fill=(148, 163, 184, 255), width=2)
    elif viseme in {"open_a", "open_o", "gasp"}:
        rx = 18 if viseme == "open_a" else 13
        ry = 14 if viseme == "gasp" else 10
        draw.ellipse([cx - rx, y - ry, cx + rx, y + ry], fill=(165, 62, 72, 255), outline=(40, 28, 30, 255), width=3)
    elif viseme == "open_e":
        draw.rounded_rectangle([cx - 22, y - 7, cx + 22, y + 7], radius=5, fill=(245, 245, 245, 255), outline=(40, 28, 30, 255), width=3)
    else:
        draw.line([(cx - 18, y), (cx + 18, y)], fill=(40, 28, 30, 255), width=4)


def _draw_hand_prop(draw: ImageDraw.ImageDraw, cx: int, desk_y: int, hand_prop: str, phase: float) -> None:
    """Draw modular desk hands and animated props (pen fidgeting, writing, throwing paper, etc.)."""
    skin = (242, 198, 165, 255)
    outline = (30, 35, 48, 255)
    if hand_prop == "pen_fidgeting":
        angle_off = int(14 * math.sin(phase * math.pi * 4))
        draw.ellipse([cx - 70, desk_y - 36, cx - 36, desk_y - 8], fill=skin, outline=outline, width=3)
        draw.line([(cx - 60, desk_y - 24 + angle_off), (cx - 18, desk_y - 54 - angle_off)], fill=(37, 99, 235, 255), width=7)
    elif hand_prop == "writing_notes":
        draw.rectangle([cx - 75, desk_y - 22, cx + 25, desk_y + 22], fill=(250, 248, 240, 255), outline=outline, width=2)
        scribble_x = cx - 55 + int(40 * (phase % 1.0))
        draw.line([(cx - 60, desk_y - 4), (scribble_x, desk_y - 4)], fill=(55, 65, 81, 255), width=3)
        draw.ellipse([scribble_x - 10, desk_y - 30, scribble_x + 18, desk_y - 6], fill=skin, outline=outline, width=3)
        draw.line([(scribble_x, desk_y - 8), (scribble_x + 16, desk_y - 48)], fill=(16, 185, 129, 255), width=6)
    elif hand_prop == "throwing_paper":
        # Tossing arm + arcing crumpled paper ball
        draw.line([(cx + 68, desk_y - 10), (cx + 115, desk_y - 75)], fill=(51, 65, 85, 255), width=18)
        draw.ellipse([cx + 102, desk_y - 90, cx + 130, desk_y - 64], fill=skin, outline=outline, width=3)
        px = cx + 135 + int(90 * phase)
        py = desk_y - 95 - int(75 * math.sin(phase * math.pi))
        draw.polygon([(px - 14, py), (px - 4, py - 14), (px + 12, py - 8), (px + 15, py + 9), (px - 3, py + 13)], fill=(241, 245, 249, 255), outline=outline)
    elif hand_prop == "pointing_broll":
        draw.line([(cx + 62, desk_y - 12), (cx + 95, desk_y - 110)], fill=(51, 65, 85, 255), width=18)
        draw.ellipse([cx + 80, desk_y - 130, cx + 110, desk_y - 98], fill=skin, outline=outline, width=3)
    elif hand_prop == "holding_phone":
        draw.rounded_rectangle([cx - 95, desk_y - 95, cx - 45, desk_y - 15], radius=8, fill=(15, 23, 42, 255), outline=(148, 163, 184, 255), width=3)
        draw.ellipse([cx - 88, desk_y - 52, cx - 58, desk_y - 26], fill=skin, outline=outline, width=3)
    else:
        draw.ellipse([cx - 66, desk_y - 26, cx - 34, desk_y], fill=skin, outline=outline, width=3)
        draw.ellipse([cx + 34, desk_y - 26, cx + 66, desk_y], fill=skin, outline=outline, width=3)


def render_anchor_composite_frame(
    pose: dict[str, Any],
    canvas_size: tuple[int, int] = (1080, 1920),
    broll_label: str = "HYBRID B-ROLL STAGE",
    phase: float = 0.5,
) -> Image.Image:
    """Render a crisp 2D sprite anchor composited over a hybrid B-roll stage."""
    w, h = canvas_size
    img = Image.new("RGBA", (w, h), (15, 23, 42, 255))
    draw = ImageDraw.Draw(img)

    # Upper B-roll stage card (real footage / AI generated / code overlay)
    stage_margin = int(w * 0.06)
    stage_bottom = int(h * 0.54)
    broll_mode = pose.get("broll_mode", "code_overlay")
    stage_colors = {
        "real_footage": (24, 38, 58, 255),
        "ai_generated": (30, 41, 59, 255),
        "code_overlay": (17, 28, 45, 255),
    }
    draw.rounded_rectangle(
        [stage_margin, stage_margin, w - stage_margin, stage_bottom],
        radius=28,
        fill=stage_colors.get(broll_mode, (22, 32, 50, 255)),
        outline=(56, 189, 248, 255),
        width=4,
    )
    f_title = _load_font(max(24, w // 28))
    f_sub = _load_font(max(18, w // 40))
    draw.text((stage_margin + 36, stage_margin + 34), f"B-ROLL MODE: {broll_mode.upper()}", fill=(56, 189, 248, 255), font=f_sub)
    draw.text((stage_margin + 36, stage_margin + 86), broll_label[:48], fill=(248, 250, 252, 255), font=f_title)

    # Lower studio desk & modular 2D anchor
    cx = w // 2
    head_y = int(h * 0.72)
    desk_y = int(h * 0.90)

    # Back shoulder-length hair layer (mid-20s female anchor silhouette)
    hair_color = (34, 28, 38, 255)
    draw.rounded_rectangle([cx - 96, head_y - 98, cx + 96, head_y + 112], radius=64, fill=hair_color)
    # Tailored blazer + crisp tee collar
    draw.rounded_rectangle([cx - 115, head_y + 72, cx + 115, desk_y + 20], radius=48, fill=(20, 83, 95, 255), outline=(25, 30, 42, 255), width=4)
    draw.polygon([(cx - 32, head_y + 74), (cx + 32, head_y + 74), (cx, head_y + 135)], fill=(248, 250, 252, 255))
    # Ears + small hoop accent
    ear_off = 12 if pose.get("head_angle") == "three_quarter_left" else (-12 if pose.get("head_angle") == "three_quarter_right" else 0)
    draw.ellipse([cx - 94 + ear_off, head_y - 12, cx - 68 + ear_off, head_y + 22], fill=(242, 198, 165, 255), outline=(25, 30, 42, 255), width=3)
    draw.ellipse([cx + 68 + ear_off, head_y - 12, cx + 94 + ear_off, head_y + 22], fill=(242, 198, 165, 255), outline=(25, 30, 42, 255), width=3)
    draw.arc([cx - 90 + ear_off, head_y + 12, cx - 72 + ear_off, head_y + 30], start=0, end=270, fill=(245, 196, 81, 255), width=3)
    # Head
    draw.ellipse([cx - 78, head_y - 90, cx + 78, head_y + 82], fill=(246, 206, 174, 255), outline=(25, 30, 42, 255), width=4)
    # Layered bangs / crown
    draw.chord([cx - 82, head_y - 102, cx + 82, head_y - 26], start=180, end=360, fill=hair_color)
    draw.polygon([(cx - 78, head_y - 54), (cx - 22, head_y - 84), (cx + 12, head_y - 46)], fill=hair_color)

    face_x = cx + (10 if pose.get("head_angle") == "three_quarter_right" else (-10 if pose.get("head_angle") == "three_quarter_left" else 0))
    _draw_eyebrow(draw, face_x, head_y - 34, -1, pose.get("eyebrow", "neutral"))
    _draw_eyebrow(draw, face_x, head_y - 34, 1, pose.get("eyebrow", "neutral"))
    _draw_eye(draw, face_x, head_y - 12, -1, pose.get("eye", "open"))
    _draw_eye(draw, face_x, head_y - 12, 1, pose.get("eye", "open"))
    # Nose
    draw.line([(face_x, head_y - 4), (face_x - 6, head_y + 16), (face_x + 5, head_y + 18)], fill=(190, 138, 108, 255), width=3)
    # Mouth viseme
    _draw_mouth(draw, face_x, head_y + 42, pose.get("mouth", "smile"))

    # Studio desk
    draw.rectangle([0, desk_y, w, h], fill=(30, 41, 59, 255))
    draw.line([(0, desk_y), (w, desk_y)], fill=(100, 116, 139, 255), width=4)

    # Hands & props
    _draw_hand_prop(draw, cx, desk_y, pose.get("hand_prop", "idle_desk"), phase)
    draw.text((40, h - 54), f"EXPR: {pose.get('eyebrow')}/{pose.get('eye')}/{pose.get('mouth')} | PROP: {pose.get('hand_prop')}", fill=(148, 163, 184, 255), font=f_sub)
    return img


def build_anchor_plan(
    repo_root: Path,
    manifest: dict[str, Any],
    brief: dict[str, Any],
    scenes: list[dict[str, Any]],
    work_dir: Path,
) -> dict[str, Any]:
    """Generate anchor expression/prop timeline, Gemini sprite prompts, and local preview PNG."""
    rig_path = repo_root / "channels" / "01_tech_lifestyle_news" / "anchor_rig" / "rig_manifest.json"
    rig = load_json(rig_path) if rig_path.is_file() else {}
    presets = rig.get("expression_presets", {})

    preset_cycle = ["polished_anchor_read", "broadcast_blunder", "unhinged_reality_expose", "awkward_recovery"]
    broll_cycle = ["real_footage", "code_overlay", "ai_generated"]

    timeline: list[dict[str, Any]] = []
    for idx, scene in enumerate(scenes):
        pkey = preset_cycle[idx % len(preset_cycle)]
        preset = dict(presets.get(pkey, {"eyebrow": "raised_curious", "eye": "open", "mouth": "open_a", "hand_prop": "pen_fidgeting"}))
        preset["head_angle"] = "three_quarter_right" if idx % 2 else "front"
        editorial = "editorial_scenes" in brief
        if editorial:
            # Factual screen proof is captured or explicitly illustrated by an editor,
            # never left to the rotating synthetic B-roll generator.
            preset["broll_mode"] = "editor_supplied"
        else:
            preset["broll_mode"] = broll_cycle[idx % len(broll_cycle)]
        timeline.append(
            {
                "scene_id": scene["scene_id"],
                "preset": pkey,
                "pose": preset,
                "narration_excerpt": scene["narration"][:120],
                **({"duration_sec": scene["duration_sec"], "visual_direction": scene["visual_prompt"]}
                   if editorial else {}),
            }
        )

    timeline_path = work_dir / "anchor_timeline.json"
    persona = rig.get("persona", {})
    save_json(
        timeline_path,
        {
            "anchor_id": rig.get("anchor_id", "tech_anchor_v1"),
            "persona_name": persona.get("name", "Rhea"),
            "signature_comedy_beat": persona.get("signature_comedy_beat", "occasional_blunder_to_unhinged_reality_expose"),
            "timeline": timeline,
        },
    )

    aspect = manifest.get("aspect_ratio", "9:16")
    canvas = (720, 1280) if aspect == "9:16" else (1280, 720)
    first_pose = timeline[0]["pose"] if timeline else {"eyebrow": "raised_curious", "eye": "open", "mouth": "smile", "hand_prop": "pen_fidgeting", "broll_mode": "code_overlay"}
    preview_img = render_anchor_composite_frame(first_pose, canvas_size=canvas, broll_label=brief["topic"], phase=0.45)
    preview_path = work_dir / "renders" / "anchor_preview.png"
    preview_path.parent.mkdir(parents=True, exist_ok=True)
    preview_img.save(preview_path, format="PNG")

    commands = [
        {
            "shot_id": "anchor_sprite_sheet",
            "output_path": str(work_dir / "renders" / "anchor_sprites.png"),
            "cmd": [
                "gemini-api",
                "image",
                rig.get("gemini_sprite_sheet_prompts", {}).get("expression_sheet", "2D modular tech anchor expression sprite sheet"),
                "-m",
                "gemini-nano-banana-2.1",
                "--aspect-ratio",
                "16:9",
                "--image-size",
                "2K",
                "--out",
                str(work_dir / "renders" / "anchor_sprites.png"),
            ],
        },
        *[
            {
                "shot_id": f"hybrid_broll_scene_{item['scene_id']:02d}",
                "output_path": str(work_dir / "renders" / f"broll_{item['scene_id']:02d}.mp4"),
                "cmd": [
                    "gemini-api",
                    "video",
                    f"Hybrid B-roll ({item['pose']['broll_mode']}) supporting: {item['narration_excerpt']}",
                    "-m",
                    "gemini-omni-1.2-flash",
                    "--aspect-ratio",
                    aspect,
                    "--resolution",
                    "1080p",
                    "--out",
                    str(work_dir / "renders" / f"broll_{item['scene_id']:02d}.mp4"),
                ],
            }
            for item in timeline
            if item["pose"]["broll_mode"] == "ai_generated"
        ],
    ]

    return {
        "engine": "sprite_anchor_hybrid",
        "artifacts": {
            "anchor_timeline": str(timeline_path),
            "anchor_preview_png": str(preview_path),
        },
        "commands": commands,
    }
