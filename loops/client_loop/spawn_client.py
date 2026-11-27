"""Client Production Instance Spawner (Section 4.3 step 3): creates isolated B2B client workspaces."""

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

from loops.common.config_loader import load_json, save_json
from loops.common.metrics_logger import log_metric, utc_now_iso


def spawn_client(
    repo_root: Path,
    slug: str,
    name: str,
    vertical: str,
    tier: str = "starter",
    aspect_ratio: str = "9:16",
    cta_url: str = "[CLIENT_LANDING_PAGE_URL]",
) -> Path:
    """Clone clients/_client_template into clients/<slug> with isolated brand config."""
    from loops.common.factory_contract import require_feature
    require_feature("client_loop")
    if not re.fullmatch(r"[a-z0-9_-]+", slug):
        raise ValueError(f"Invalid client slug '{slug}'; use lowercase alphanumeric, hyphen, or underscore.")

    template_dir = repo_root / "clients" / "_client_template"
    target_dir = repo_root / "clients" / slug
    if target_dir.exists():
        raise FileExistsError(f"Client workspace already exists: {target_dir}")

    shutil.copytree(template_dir, target_dir)
    manifest_path = target_dir / "client_manifest.json"
    manifest = load_json(manifest_path)
    manifest.update(
        {
            "client_id": slug,
            "client_name": name,
            "vertical": vertical,
            "subscription_tier": tier,
            "status": "onboarding_pending_ceo_pricing_gate",
            "aspect_ratio": aspect_ratio,
            "cta_url": cta_url,
            "created_at": utc_now_iso(),
        }
    )
    if vertical.lower() == "fintech":
        manifest["compliance_requirements"]["require_financial_disclaimer"] = True
    save_json(manifest_path, manifest)

    guidelines_path = target_dir / "brand_guidelines.md"
    guidelines = guidelines_path.read_text(encoding="utf-8")
    guidelines = (
        guidelines.replace("{{CLIENT_NAME}}", name)
        .replace("{{VERTICAL}}", vertical)
        .replace("{{CTA_URL}}", cta_url)
    )
    guidelines_path.write_text(guidelines, encoding="utf-8")

    log_metric(repo_root, "client_loop", "spawn_client", "ok", {"client_id": slug, "vertical": vertical, "tier": tier})
    return target_dir


def main(argv: list[str] | None = None) -> int:
    from loops.common.factory_contract import require_feature
    require_feature("client_loop")
    parser = argparse.ArgumentParser(description="Spawn an isolated B2B client workspace")
    parser.add_argument("--repo-root", type=Path, default=REPO_ROOT)
    parser.add_argument("--slug", required=True)
    parser.add_argument("--name", required=True)
    parser.add_argument("--vertical", required=True)
    parser.add_argument("--tier", default="starter", choices=["starter", "growth", "enterprise"])
    parser.add_argument("--aspect-ratio", default="9:16", choices=["9:16", "16:9"])
    parser.add_argument("--cta-url", default="[CLIENT_LANDING_PAGE_URL]")
    args = parser.parse_args(argv)

    created = spawn_client(
        repo_root=args.repo_root.resolve(),
        slug=args.slug,
        name=args.name,
        vertical=args.vertical,
        tier=args.tier,
        aspect_ratio=args.aspect_ratio,
        cta_url=args.cta_url,
    )
    print(json.dumps({"client_id": args.slug, "path": str(created)}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
