"""Load the checked-in design contract before generating a storyboard."""

import json
from pathlib import Path
from typing import Any


def load_studio_visual_style(repo_root: Path, channel_id: str) -> dict[str, Any]:
    # A partial checkout or a legacy fixture can omit this additive config.
    path = repo_root / "config" / "studio_visual_style.json"
    if not path.is_file():
        return {}
    style = json.loads(path.read_text(encoding="utf-8"))
    return {
        "version": style["version"],
        "principles": list(style["principles"]),
        "channel_direction": style["channel_directions"].get(
            channel_id, style["fallback_direction"]
        ),
        "avoid": style["avoid"],
    }


def visual_style_prompt(contract: dict[str, Any]) -> str:
    if not contract:
        return ""
    return " ".join([contract["channel_direction"], *contract["principles"]])
