"""Outbound B2B Prospector (Section 4.3 step 2): builds tailored sample demo ad concepts (draft-only)."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from loops.common.config_loader import list_channel_dirs, load_channel_manifest, load_json, save_json
from loops.common.metrics_logger import log_metric, utc_now_iso


def generate_prospect_briefs(
    repo_root: Path,
    channel_arg: str = "all",
    out_dir: Path | None = None,
) -> list[Path]:
    """Compile tailored demo-ad concept drafts from channel sponsor_targets.json."""
    from loops.common.factory_contract import require_feature
    require_feature("client_loop")
    channel_ids = [d.name for d in list_channel_dirs(repo_root)] if channel_arg == "all" else [channel_arg]
    output_files: list[Path] = []
    target_root = out_dir or (repo_root / "loops" / "client_loop" / "draft_proposals")

    for cid in channel_ids:
        cdir, manifest = load_channel_manifest(repo_root, cid)
        targets_path = cdir / "sponsor_targets.json"
        if not targets_path.is_file():
            continue
        targets = load_json(targets_path)
        prospects = targets.get("prospects", [])
        package = {
            "channel_id": cid,
            "proof_of_work_channel": manifest["display_name"],
            "generated_at": utc_now_iso(),
            "status": "DRAFT_AWAITING_CEO_OUTREACH_APPROVAL",
            "proposals": [
                {
                    "company": p["company"],
                    "vertical": p["vertical"],
                    "priority": p.get("priority", "medium"),
                    "diagnosed_ad_gap": p["observed_ad_gap"],
                    "tailored_demo_concept": p["proposed_demo_angle"],
                    "recommended_aspect_ratio": manifest["aspect_ratio"],
                }
                for p in prospects
            ],
        }
        out_path = target_root / f"{cid}_prospects.json"
        save_json(out_path, package)
        output_files.append(out_path)

    log_metric(repo_root, "client_loop", "outbound_prospect", "ok", {"files": len(output_files)})
    return output_files


def main(argv: list[str] | None = None) -> int:
    from loops.common.factory_contract import require_feature
    require_feature("client_loop")
    parser = argparse.ArgumentParser(description="Generate tailored B2B demo concepts from sponsor targets")
    parser.add_argument("--repo-root", type=Path, default=REPO_ROOT)
    parser.add_argument("--channel", default="all")
    parser.add_argument("--dry-run", action="store_true", help="Compile draft proposals without external sends")
    parser.add_argument("--out-dir", type=Path, default=None)
    args = parser.parse_args(argv)

    files = generate_prospect_briefs(
        repo_root=args.repo_root.resolve(),
        channel_arg=args.channel,
        out_dir=args.out_dir.resolve() if args.out_dir else None,
    )
    print(json.dumps({"draft_files": [str(f) for f in files], "count": len(files)}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
