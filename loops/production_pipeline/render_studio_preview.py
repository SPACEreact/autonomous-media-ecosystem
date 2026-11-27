"""Render a local portrait style proof for a production storyboard. No media APIs."""
from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
RENDERER = REPO_ROOT / "runtime" / "pixel_motion" / "studio" / "render.cjs"
PRESETS = {
    "01_tech_lifestyle_news": "tech",
    "02_ai_storytelling": "story",
    "03_bhakti_spiritual": "bhakti",
    "04_finance_wealth": "finance",
}


def render_preview(
    storyboard: Path, output_dir: Path, scene: int = 1, *,
    rain: bool = False, ascii_effect: bool = False,
) -> dict[str, object]:
    data = json.loads(storyboard.read_text(encoding="utf-8"))
    channel = data.get("channel_id")
    if channel not in PRESETS:
        raise ValueError(f"No studio look mapped for channel {channel!r}")
    scenes = data.get("scenes", [])
    if not 1 <= scene <= len(scenes):
        raise ValueError(f"Scene {scene} is not in the storyboard")
    shot = scenes[scene - 1]
    overrides = shot.get("studio_preview", {})
    if not isinstance(overrides, dict):
        raise ValueError("studio_preview must be a JSON object")
    effects = overrides.get("effects", {})
    allowed = {"rain", "ascii", "rays", "particles", "smears"}
    if not isinstance(effects, dict) or any(
        name not in allowed or not isinstance(on, bool) for name, on in effects.items()
    ):
        raise ValueError("studio_preview.effects must contain supported boolean switches")
    config = {
        "preset": PRESETS[channel],
        "out": str(output_dir.resolve()),
        "effects": {**effects, **({"rain": True} if rain else {}), **({"ascii": True} if ascii_effect else {})},
        "palette": overrides.get("palette"),
    }
    rendered = subprocess.run(
        ["node", str(RENDERER), json.dumps(config)], check=True,
        capture_output=True, encoding="utf-8", timeout=120,
    )
    result = json.loads(rendered.stdout)
    result.update({
        "channel_id": channel,
        "storyboard": str(storyboard),
        "scene": scene,
        "scene_direction": shot.get("visual_prompt", ""),
        "look_only": True,
        "effects": config["effects"],
        "palette": config["palette"],
    })
    (output_dir / "studio_preview.json").write_text(
        json.dumps(result, indent=2) + "\n", encoding="utf-8"
    )
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--storyboard", type=Path, required=True)
    parser.add_argument("--out-dir", type=Path, required=True)
    parser.add_argument("--scene", type=int, default=1)
    parser.add_argument("--rain", action="store_true")
    parser.add_argument("--ascii", dest="ascii_effect", action="store_true")
    args = parser.parse_args()
    print(json.dumps(render_preview(
        args.storyboard, args.out_dir, args.scene, rain=args.rain, ascii_effect=args.ascii_effect,
    ), indent=2))


if __name__ == "__main__":
    main()
