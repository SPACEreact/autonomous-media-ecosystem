"""Continuous Research Loop (Section 4.1): signal ingestion, weighted scoring, and brief compilation."""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from loops.common.config_loader import (
    list_channel_dirs,
    load_channel_manifest,
    load_json,
    save_json,
    validate_against_schema,
)
from loops.common.metrics_logger import log_metric, utc_now_iso


def compute_weighted_score(
    signals: dict[str, float],
    scoring_model: dict[str, Any],
    channel_id: str,
) -> dict[str, float]:
    """Compute weighted topic score with optional channel multipliers."""
    weights = scoring_model["weights"]
    multipliers = scoring_model.get("channel_multipliers", {}).get(channel_id, {})
    raw_terms = {}
    weight_sum = 0.0
    weighted_total = 0.0
    for key, base_w in weights.items():
        eff_w = float(base_w) * float(multipliers.get(key, 1.0))
        val = float(signals.get(key, 75.0))
        raw_terms[key] = round(val, 2)
        weighted_total += val * eff_w
        weight_sum += eff_w
    total = round(weighted_total / weight_sum, 2) if weight_sum > 0 else 0.0
    return {"total_score": total, **raw_terms}


def _load_creator_context(cdir: Path) -> dict[str, Any]:
    """Load optional per-channel individual creator persona and bright HD-2D visual identity."""
    persona_path = cdir / "creator_persona.json"
    identity_path = cdir / "visual_identity.json"
    return {
        "creator": load_json(persona_path) if persona_path.is_file() else {},
        "visual_identity": load_json(identity_path) if identity_path.is_file() else {},
    }


def _fetch_live_signals(manifest: dict[str, Any], creator_ctx: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    """Query gemini-api generate with google_search grounding using the channel creator's research mandate."""
    creator = (creator_ctx or {}).get("creator", {})
    creator_clause = ""
    if creator:
        benchmarks = ", ".join(b.get("name", "") for b in creator.get("benchmark_channels", []) if b.get("name"))
        creator_clause = (
            f" Act as individual creator '{creator.get('display_name', '')}' ({creator.get('relatable_vibe', '')}). "
            f"Benchmarks: {benchmarks}. Unique twist: {creator.get('our_unique_twist', '')}. "
            f"Filter rule: {creator.get('research_mandate', {}).get('filter_rule', '')}."
        )
    prompt = (
        f"Find 2 timely, high-retention video topics for channel '{manifest['channel_id']}' "
        f"({manifest['niche']}).{creator_clause} B2B verticals: {', '.join(manifest['b2b_target_verticals'])}. "
        "Return strict JSON with key 'topics' containing list of objects with keys: "
        "topic_id, title, angle, sources (array of strings), signals "
        "(object with retention_potential, search_demand, b2b_sponsor_alignment, production_feasibility 0-100)."
    )
    body = json.dumps(
        {
            "tools": [{"type": "google_search"}],
            "response_format": {"type": "text", "mime_type": "application/json"},
            "store": False,
        }
    )
    proc = subprocess.run(
        ["gemini-api", "generate", prompt, "-m", "gemini-4-hydrogen", "--stream=false", "--body", body, "--jq", "[.steps[]? | select(.type==\"model_output\") | .content[]? | select(.type==\"text\") | .text] | join(\"\")"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
        timeout=90,
    )
    parsed = json.loads(proc.stdout.strip())
    return parsed.get("topics", [])


def build_brief(
    channel_id: str,
    manifest: dict[str, Any],
    topic: dict[str, Any],
    scoring_model: dict[str, Any],
    creator_ctx: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Compile a schema-valid ProductionBrief from a scored topic + creator/visual identity."""
    scores = compute_weighted_score(topic.get("signals", {}), scoring_model, channel_id)
    creator = (creator_ctx or {}).get("creator", {})
    vis = (creator_ctx or {}).get("visual_identity", {})
    compliance_flags: dict[str, Any] = {
        "sources": topic.get("sources", manifest.get("research_sources", [])),
    }
    if channel_id == "02_ai_storytelling":
        compliance_flags["public_domain_verified"] = bool(topic.get("public_domain_verified", False))
        compliance_flags["work_title"] = topic.get("work_title", topic["title"])
        compliance_flags["copyright_status"] = topic.get("copyright_status", "UNVERIFIED")
    if channel_id == "04_finance_wealth":
        compliance_flags["requires_financial_disclaimer"] = True
        compliance_flags["mandatory_disclaimer_text"] = manifest["compliance_rules"].get(
            "mandatory_disclaimer_text",
            "Educational content only — not personalized financial, investment, or tax advice.",
        )

    visual_notes = f"{manifest['visual_style']} | Aspect ratio: {manifest['aspect_ratio']}"
    if vis:
        visual_notes = f"{vis.get('identity_name', '')} | {vis.get('art_style_formula', '')} | LUT: {vis.get('color_grading_lut', {}).get('name', '')} | Aspect ratio: {manifest['aspect_ratio']}"

    brief: dict[str, Any] = {
        "brief_id": f"BRIEF-{channel_id[:4].upper()}-{topic['topic_id']}",
        "channel_id": channel_id,
        "topic": topic["title"],
        "score_breakdown": scores,
        "hook": f"In the next 60 seconds, discover: {topic['title']} — {topic.get('angle', '')}",
        "core_narrative": topic.get("angle", manifest["content_positioning"]),
        "visual_style_notes": visual_notes,
        "b2b_cta": manifest["inbound_cta"],
        "compliance_flags": compliance_flags,
        "created_at": utc_now_iso(),
    }
    if "editorial_scenes" in topic:
        brief["editorial_scenes"] = topic["editorial_scenes"]
        if brief["editorial_scenes"]:
            brief["hook"] = brief["editorial_scenes"][0]["narration"]
    if creator:
        brief["creator_id"] = creator.get("creator_id", manifest.get("creator_id", ""))
        brief["creator_name"] = creator.get("display_name", manifest.get("creator_name", ""))
    if vis:
        brief["visual_identity_name"] = vis.get("identity_name", "")
    return brief


def run_research(
    repo_root: Path,
    channel_arg: str,
    live: bool = False,
    out_dir: Path | None = None,
) -> list[Path]:
    """Run Loop 1 for one channel or all active/pilot channels."""
    scoring_model = load_json(repo_root / "loops" / "research_loop" / "scoring_model.json")
    schema_path = repo_root / "config" / "schemas" / "production_brief.schema.json"

    if channel_arg == "all":
        channel_ids = [d.name for d in list_channel_dirs(repo_root)]
    else:
        channel_ids = [channel_arg]

    written_files: list[Path] = []
    for cid in channel_ids:
        cdir, manifest = load_channel_manifest(repo_root, cid)
        creator_ctx = _load_creator_context(cdir)
        if live:
            topics = _fetch_live_signals(manifest, creator_ctx)
        else:
            qdata = load_json(cdir / "topic_queue.json")
            topics = qdata.get("topics", [])

        briefs = [build_brief(cid, manifest, t, scoring_model, creator_ctx) for t in topics]
        briefs.sort(key=lambda b: b["score_breakdown"]["total_score"], reverse=True)

        target_dir = (out_dir / cid / "briefs") if out_dir else (cdir / "briefs")
        for brief in briefs:
            errors = validate_against_schema(brief, schema_path)
            if errors:
                raise ValueError(f"Generated brief failed schema validation: {'; '.join(errors)}")
            bpath = target_dir / f"{brief['brief_id']}.json"
            save_json(bpath, brief)
            written_files.append(bpath)

        log_metric(
            repo_root,
            "research_loop",
            "compile_briefs",
            "ok",
            {"channel_id": cid, "mode": "live" if live else "dry_run", "briefs_count": len(briefs)},
        )
    return written_files


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Loop 1: Continuous Research & Scoring")
    parser.add_argument("--repo-root", type=Path, default=REPO_ROOT)
    parser.add_argument("--channel", default="all", help="Channel ID or 'all'")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true", help="Use local topic_queue.json (no API calls)")
    mode.add_argument("--live", action="store_true", help="Query live signals via gemini-api")
    parser.add_argument("--out-dir", type=Path, default=None, help="Optional output root directory")
    args = parser.parse_args(argv)

    files = run_research(
        repo_root=args.repo_root.resolve(),
        channel_arg=args.channel,
        live=bool(args.live),
        out_dir=args.out_dir.resolve() if args.out_dir else None,
    )
    print(json.dumps({"generated_briefs": [str(f) for f in files], "count": len(files)}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
