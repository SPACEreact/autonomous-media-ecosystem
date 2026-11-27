"""Feedback Ingestion (Section 4.1 step 4): feeds retention, CTR, and sentiment into Loop 1."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from loops.common.config_loader import load_channel_manifest, load_json, save_json
from loops.common.metrics_logger import log_metric, utc_now_iso


def ingest_feedback(
    repo_root: Path,
    channel_id: str,
    watch_time_pct: float,
    ctr_pct: float,
    sentiment: float,
    out_path: Path | None = None,
) -> dict:
    """Record post-publication analytics and compute scoring multiplier nudges."""
    cdir, _ = load_channel_manifest(repo_root, channel_id)
    history_path = out_path or (cdir / "feedback_history.json")
    history = load_json(history_path) if history_path.is_file() else {"channel_id": channel_id, "entries": []}

    entry = {
        "timestamp": utc_now_iso(),
        "watch_time_pct": watch_time_pct,
        "ctr_pct": ctr_pct,
        "comment_sentiment": sentiment,
        "recommended_focus": "retention_hook" if watch_time_pct < 50.0 else ("thumbnail_title" if ctr_pct < 5.0 else "scale_winner"),
    }
    history["entries"].append(entry)
    save_json(history_path, history)
    log_metric(repo_root, "research_loop", "feedback_ingest", "ok", {"channel_id": channel_id, **entry})
    return entry


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Ingest post-publication metrics into Research Loop")
    parser.add_argument("--repo-root", type=Path, default=REPO_ROOT)
    parser.add_argument("--channel", required=True)
    parser.add_argument("--watch-time", type=float, required=True, help="Average view duration percentage (0-100)")
    parser.add_argument("--ctr", type=float, required=True, help="Click-through rate percentage (0-100)")
    parser.add_argument("--sentiment", type=float, required=True, help="Comment sentiment score (-1.0 to 1.0)")
    parser.add_argument("--out-path", type=Path, default=None)
    args = parser.parse_args(argv)

    entry = ingest_feedback(
        repo_root=args.repo_root.resolve(),
        channel_id=args.channel,
        watch_time_pct=args.watch_time,
        ctr_pct=args.ctr,
        sentiment=args.sentiment,
        out_path=args.out_path.resolve() if args.out_path else None,
    )
    print(json.dumps(entry, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
