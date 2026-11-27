"""Engine 6 (`threejs_3d_animator_finance`): Cinema 3D Three.js Vertical Finance Engine."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from loops.common.config_loader import save_json
from loops.vision_memory.trajectory_store import recommend_starting_preset


def build_3d_finance_plan(
    repo_root: Path,
    manifest: dict[str, Any],
    brief: dict[str, Any],
    work_dir: Path,
) -> dict[str, Any]:
    """Emit 3d-animator film project spec referencing the 9:16 executive studio Three.js template."""
    film_dir = repo_root / "channels" / "04_finance_wealth" / "films" / "buy_borrow_die_3d"
    aspect_ratio = manifest.get("aspect_ratio", "9:16")
    vision_preset = recommend_starting_preset(
        repo_root,
        channel_id=manifest.get("channel_id", ""),
        engine="threejs_3d_animator_finance",
        aspect_ratio=aspect_ratio,
        topic=brief.get("topic", ""),
    )
    spec_path = work_dir / "threejs_3d_animator_spec.json"
    save_json(
        spec_path,
        {
            "engine": "threejs_3d_animator_finance",
            "skill_ref": ".agents/skills/3d-animator/SKILL.md",
            "film_dir": str(film_dir),
            "aspect_ratio": aspect_ratio,
            "resolution": "720x1280",
            "fps": 24,
            "vision_starting_preset": vision_preset,
            "pipeline_features": [
                "linear_hdr_halffloat",
                "aces_grade_bloom_dof",
                "cubic_bezier_camera",
                "canvas_texture_terminal",
                "neon_to_lit_style_flip",
                "mixkit_audio_sfx_14lufs",
            ],
            "topic": brief["topic"],
        },
    )
    return {
        "engine": "threejs_3d_animator_finance",
        "artifacts": {"threejs_3d_animator_spec": str(spec_path)},
        "commands": [],
    }
