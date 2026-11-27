"""Structured JSONL telemetry logger for COO oversight across all loops."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def utc_now_iso() -> str:
    """Return current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def log_metric(
    repo_root: Path,
    loop_name: str,
    event: str,
    status: str,
    details: dict[str, Any] | None = None,
    metrics_path: Path | None = None,
) -> dict[str, Any]:
    """Append a structured metric event to loops/metrics.jsonl."""
    target = metrics_path or (repo_root / "loops" / "metrics.jsonl")
    target.parent.mkdir(parents=True, exist_ok=True)
    record = {
        "timestamp": utc_now_iso(),
        "loop": loop_name,
        "event": event,
        "status": status,
        "details": details or {},
    }
    with target.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(record, ensure_ascii=False) + "\n")
    return record
