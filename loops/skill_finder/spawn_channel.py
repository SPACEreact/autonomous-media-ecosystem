"""Channel-Spawning Protocol (Section 5.2): clones _channel_template into a new modular channel."""

from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from loops.common.config_loader import load_json, save_json, validate_against_schema
from loops.common.metrics_logger import log_metric


def spawn_channel(
    repo_root: Path,
    slug: str,
    name: str,
    niche: str,
    tone: str,
    visual_style: str,
    b2b_target: str,
    aspect_ratio: str = "16:9",
) -> Path:
    """Clone channels/_channel_template into channels/<slug> and validate manifest."""
    from loops.common.factory_contract import require_feature
    require_feature("skill_finder")
    if not re.fullmatch(r"[a-z0-9_]+", slug):
        raise ValueError(f"Invalid channel slug '{slug}'; use lowercase alphanumeric and underscores only.")

    template_dir = repo_root / "channels" / "_channel_template"
    target_dir = repo_root / "channels" / slug
    if target_dir.exists():
        raise FileExistsError(f"Channel directory already exists: {target_dir}")

    shutil.copytree(template_dir, target_dir)
    manifest_path = target_dir / "manifest.json"
    manifest = load_json(manifest_path)
    manifest.update(
        {
            "channel_id": slug,
            "display_name": name,
            "status": "pilot_pending_ceo_signoff",
            "niche": niche,
            "content_positioning": f"Automated authority channel for {niche}.",
            "aspect_ratio": aspect_ratio,
            "tone": tone,
            "visual_style": visual_style,
            "b2b_target_verticals": [v.strip() for v in b2b_target.split(",") if v.strip()],
        }
    )
    errors = validate_against_schema(manifest, repo_root / "config" / "schemas" / "channel_manifest.schema.json")
    if errors:
        shutil.rmtree(target_dir, ignore_errors=True)
        raise ValueError(f"Spawned manifest failed schema validation: {'; '.join(errors)}")

    save_json(manifest_path, manifest)

    for qfile in ("topic_queue.json", "sponsor_targets.json"):
        qpath = target_dir / qfile
        if qpath.is_file():
            qdata = load_json(qpath)
            qdata["channel_id"] = slug
            save_json(qpath, qdata)

    log_metric(repo_root, "skill_finder", "spawn_channel", "ok", {"channel_id": slug, "status": manifest["status"]})
    return target_dir


def main(argv: list[str] | None = None) -> int:
    from loops.common.factory_contract import require_feature
    require_feature("skill_finder")
    parser = argparse.ArgumentParser(description="Spawn a new modular channel from _channel_template")
    parser.add_argument("--repo-root", type=Path, default=REPO_ROOT)
    parser.add_argument("--slug", required=True)
    parser.add_argument("--name", required=True)
    parser.add_argument("--niche", required=True)
    parser.add_argument("--tone", required=True)
    parser.add_argument("--visual-style", required=True)
    parser.add_argument("--b2b-target", required=True)
    parser.add_argument("--aspect-ratio", default="16:9", choices=["16:9", "9:16"])
    args = parser.parse_args(argv)

    created = spawn_channel(
        repo_root=args.repo_root.resolve(),
        slug=args.slug,
        name=args.name,
        niche=args.niche,
        tone=args.tone,
        visual_style=args.visual_style,
        b2b_target=args.b2b_target,
        aspect_ratio=args.aspect_ratio,
    )
    print(json.dumps({"channel_id": args.slug, "path": str(created), "status": "pilot_pending_ceo_signoff"}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
