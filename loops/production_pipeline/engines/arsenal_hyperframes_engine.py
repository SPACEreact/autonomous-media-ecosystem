"""Engine 7 (`hyperframes_motion_arsenal`): Deterministic HTML/GSAP/Rough.js/VFX Arsenal Pipeline Engine."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from loops.common.config_loader import save_json
from loops.vision_memory.trajectory_store import recommend_starting_preset


def build_arsenal_hyperframes_plan(
    repo_root: Path,
    manifest: dict[str, Any],
    brief: dict[str, Any],
    scenes: list[dict[str, Any]],
    work_dir: Path,
) -> dict[str, Any]:
    """Emit deterministic motion specification powered by the engulfed runtime/motion_kit stack."""
    motion_kit_dir = repo_root / "runtime" / "motion_kit"
    aspect_ratio = manifest.get("aspect_ratio", "9:16")
    vision_preset = recommend_starting_preset(
        repo_root,
        channel_id=manifest.get("channel_id", ""),
        engine="hyperframes_motion_arsenal",
        aspect_ratio=aspect_ratio,
        topic=brief.get("topic", ""),
    )
    spec_path = work_dir / "arsenal_hyperframes_spec.json"
    spec = {
        "engine": "hyperframes_motion_arsenal",
        "channel_id": manifest.get("channel_id"),
        "brief_id": brief.get("brief_id"),
        "topic": brief.get("topic"),
        "aspect_ratio": aspect_ratio,
        "fps": 24,
        "vision_starting_preset": vision_preset,
        "motion_kit_root": str(motion_kit_dir),
        "runtime_modules": {
            "gsap": str(motion_kit_dir / "node_modules" / "gsap" / "dist" / "gsap.min.js"),
            "roughjs": str(motion_kit_dir / "node_modules" / "roughjs" / "bundled" / "rough.js"),
            "three_quarks": str(motion_kit_dir / "node_modules" / "three.quarks"),
            "motion": str(motion_kit_dir / "node_modules" / "motion"),
            "theatre_core": str(motion_kit_dir / "node_modules" / "@theatre" / "core"),
            "sakuga_vfx_vendor": str(motion_kit_dir / "vendor" / "sakuga-vfx"),
            "pixelfx_vendor": str(motion_kit_dir / "vendor" / "pixelfx"),
            "line_art_vendor": str(motion_kit_dir / "vendor" / "line-art-animation"),
        },
        "arsenal_skills": manifest.get(
            "arsenal_skills",
            ["hyperframes", "motionmaxxing", "sakuga-vfx", "line-art-animation", "impeccable"],
        ),
        "qa_checklist": [
            "Zero AI-slop purple/cyan gradients (taste-skill / hallmark)",
            "Contrast >= 4.5:1 across overlays and bottom-safe captions (impeccable / captions-overlay)",
            "Deterministic window.renderAt(tSec) GSAP paused-timeline scrubbing (zero rAF drift)",
            "Visual still-frame inspection prior to full MP4 render",
        ],
        "scenes_count": len(scenes),
    }
    save_json(spec_path, spec)
    return {
        "engine": "hyperframes_motion_arsenal",
        "artifacts": {"arsenal_hyperframes_spec": str(spec_path)},
        "commands": [],
    }
