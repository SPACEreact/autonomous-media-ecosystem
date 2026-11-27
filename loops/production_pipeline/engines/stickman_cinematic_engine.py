"""Engine 2 (`stickman_cinematic`): Stickman Cinematic storytelling pipeline (kaomei/stickman-video-director)."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from loops.common.config_loader import save_json


def build_stickman_package(
    manifest: dict[str, Any],
    brief: dict[str, Any],
    scenes: list[dict[str, Any]],
    work_dir: Path,
    style_variant: str = "amber_noir",
) -> dict[str, Any]:
    """Build Stickman Cinematic Director Mode treatment and shot-cached render commands."""
    aspect = manifest.get("aspect_ratio", "16:9")
    treatment = {
        "engine": "stickman_cinematic",
        "upstream_skill": "kaomei/stickman-video-director",
        "style_variant": style_variant,
        "story_title": brief["topic"],
        "work_title": brief.get("compliance_flags", {}).get("work_title", brief["topic"]),
        "public_domain_verified": brief.get("compliance_flags", {}).get("public_domain_verified", False),
        "visual_lock": {
            "line_weight": "uniform 3px expressive ink silhouette",
            "lighting": "dramatic chiaroscuro amber rim light on deep charcoal backdrop" if style_variant == "amber_noir" else "warm painterly storybook wash",
            "character_sheet_protocol": "3-view (front, side, back) reference chaining via -i",
            "negative_constraints": "no 3D photorealism, no text overlays inside scene art, no stroke drift",
        },
        "scenes": [
            {
                "scene_id": s["scene_id"],
                "duration_sec": s["duration_sec"],
                "beats": s["beats"],
                "camera_direction": "Slow dolly-in silhouette framing" if s["scene_id"] == 1 else "Wide dramatic side-profile pan",
            }
            for s in scenes
        ],
    }
    treatment_path = work_dir / "director_treatment.json"
    save_json(treatment_path, treatment)

    commands: list[dict[str, Any]] = []
    renders_dir = work_dir / "renders"
    for s in scenes:
        sid = f"scene_{s['scene_id']:02d}"
        img_out = renders_dir / f"{sid}_stickman.png"
        vid_out = renders_dir / f"{sid}_stickman.mp4"
        commands.append(
            {
                "shot_id": f"{sid}_stickman_keyframe",
                "output_path": str(img_out),
                "cmd": [
                    "gemini-api",
                    "image",
                    f"Stickman Cinematic ({style_variant}): {s['visual_prompt']}",
                    "-m",
                    "gemini-nano-banana-2.1",
                    "--aspect-ratio",
                    aspect,
                    "--image-size",
                    "2K",
                    "--out",
                    str(img_out),
                ],
            }
        )
        commands.append(
            {
                "shot_id": f"{sid}_stickman_clip",
                "output_path": str(vid_out),
                "cmd": [
                    "gemini-api",
                    "video",
                    f"3-beat stickman cinematic motion ({style_variant}): {s['motion_prompt']}",
                    "-m",
                    "gemini-omni-1.2-flash",
                    "--aspect-ratio",
                    aspect,
                    "--resolution",
                    "1080p",
                    "-i",
                    str(img_out),
                    "--out",
                    str(vid_out),
                ],
            }
        )

    return {
        "engine": "stickman_cinematic",
        "artifacts": {
            "director_treatment": str(treatment_path),
        },
        "commands": commands,
    }
