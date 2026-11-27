"""Real-Time Internet & Twitter/X Trend Scrubber (Loop 1 Live Intelligence)."""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from loops.common.config_loader import load_channel_manifest, save_json, validate_against_schema
from loops.common.metrics_logger import log_metric, utc_now_iso

SCRUB_PROMPTS = {
    "01_tech_lifestyle_news": (
        "Search the live web and Twitter/X discussions from the last 48 hours for the biggest breaking consumer AI or tech news story "
        "and how everyday people, workers, or users on Twitter/X are reacting to it (real-world impact on jobs, privacy, subscriptions, or daily life). "
        "Return strict JSON with keys: topic_id, title, breaking_news_summary, twitter_x_reactions (array of 3 crisp sentiment takeaways), "
        "everyday_human_impact, anchor_expose_hook (sharp deadpan truth exposing corporate spin), sources (array of URLs/titles), "
        "signals (object with retention_potential, search_demand, b2b_sponsor_alignment, production_feasibility 0-100)."
    ),
    "04_finance_wealth": (
        "Search the web for the highest-performing vertical finance Reels/Shorts formats and real-world legal wealth/tax loopholes or dark truths "
        "that sound illegal to everyday layman viewers but are 100% legal (e.g., asset-backed borrowing, SBLOC, Augusta Rule, Roth conversion ladder, depreciation). "
        "Return strict JSON with keys: topic_id, title, hook_sounds_illegal_100_legal, layman_translation, legal_mechanism_steps (array of 3 short strings), "
        "winning_short_format_notes, sources (array of statutory/official source names), "
        "signals (object with retention_potential, search_demand, b2b_sponsor_alignment, production_feasibility 0-100)."
    ),
    "02_ai_storytelling": (
        "Search for a dramatic public-domain classic story chapter or thriller moment trending in literary/anime storytelling reels, "
        "identifying optimal pacing profile (suspense_noir, action_epic, emotional_karuna). "
        "Return strict JSON with keys: topic_id, title, work_title, public_domain_verified (boolean), pacing_profile, angle, sources (array), "
        "signals (object with retention_potential, search_demand, b2b_sponsor_alignment, production_feasibility 0-100)."
    ),
    "03_bhakti_spiritual": (
        "Search for a deeply moving, lesser-known public-domain Ramayana, Mahabharata, or Bhagavatam episode suited for Untold Katha 9:16 vertical storytelling. "
        "Return strict JSON with keys: topic_id, title, rasa, anchor_memory, angle, sources (array), "
        "signals (object with retention_potential, search_demand, b2b_sponsor_alignment, production_feasibility 0-100)."
    ),
}


def _extract_json_block(text: str) -> dict[str, Any]:
    cleaned = text.strip()
    fence = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, flags=re.DOTALL)
    if fence:
        cleaned = fence.group(1)
    else:
        brace = re.search(r"(\{.*\})", cleaned, flags=re.DOTALL)
        if brace:
            cleaned = brace.group(1)
    return json.loads(cleaned)


def scrub_live_channel(repo_root: Path, channel_id: str, seed_json: Path | None = None) -> dict[str, Any]:
    """Query gemini-api with Google Search grounding (or ingest a live search_web JSON) and emit a brief."""
    cdir, manifest = load_channel_manifest(repo_root, channel_id)
    if seed_json is not None:
        scraped = json.loads(seed_json.read_text(encoding="utf-8"))
    else:
        prompt = SCRUB_PROMPTS.get(channel_id, SCRUB_PROMPTS["01_tech_lifestyle_news"])
        body = json.dumps({"tools": [{"type": "google_search"}], "store": False})
        last_err = ""
        scraped = None
        for model in ("gemini-4-hydrogen", "gemini-3.5-flash-lite"):
            proc = subprocess.run(
                [
                    "gemini-api", "generate", prompt,
                    "-m", model,
                    "--stream=false",
                    "--body", body,
                    "--jq", '[.steps[]? | select(.type=="model_output") | .content[]? | select(.type=="text") | .text] | join("")',
                ],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=120,
            )
            if proc.returncode == 0 and proc.stdout.strip():
                scraped = _extract_json_block(proc.stdout)
                break
            last_err = proc.stderr
        if scraped is None:
            raise RuntimeError(f"Live scrubber failed on all models: {last_err}")
    live_out_path = cdir / "briefs" / f"live_scrub_{channel_id}.json"
    save_json(live_out_path, {"scrubbed_at": utc_now_iso(), "channel_id": channel_id, "data": scraped})

    signals = scraped.get("signals", {})
    ret = float(signals.get("retention_potential", 90))
    sea = float(signals.get("search_demand", 88))
    b2b = float(signals.get("b2b_sponsor_alignment", 85))
    fea = float(signals.get("production_feasibility", 90))
    total = round(ret * 0.35 + sea * 0.25 + b2b * 0.25 + fea * 0.15, 2)

    hook = scraped.get("anchor_expose_hook") or scraped.get("hook_sounds_illegal_100_legal") or scraped.get("angle") or scraped["title"]
    narrative = scraped.get("everyday_human_impact") or scraped.get("layman_translation") or scraped.get("angle") or manifest["content_positioning"]

    compliance_flags: dict[str, Any] = {"sources": scraped.get("sources") or manifest["research_sources"]}
    if channel_id == "02_ai_storytelling":
        compliance_flags["public_domain_verified"] = bool(scraped.get("public_domain_verified", True))
    if channel_id == "04_finance_wealth":
        compliance_flags["requires_financial_disclaimer"] = True
        compliance_flags["mandatory_disclaimer_text"] = manifest["compliance_rules"].get(
            "mandatory_disclaimer_text",
            "Educational content only — not personalized financial, investment, or tax advice.",
        )

    brief = {
        "brief_id": f"LIVE-{channel_id[:4].upper()}-{scraped.get('topic_id', '001')}",
        "channel_id": channel_id,
        "topic": scraped["title"],
        "score_breakdown": {
            "total_score": total,
            "retention_potential": ret,
            "search_demand": sea,
            "b2b_sponsor_alignment": b2b,
            "production_feasibility": fea,
        },
        "hook": hook,
        "core_narrative": narrative,
        "visual_style_notes": f"{manifest['visual_style']} | Live Scrubbed {utc_now_iso()[:10]}",
        "b2b_cta": manifest["inbound_cta"],
        "compliance_flags": compliance_flags,
        "created_at": utc_now_iso(),
    }
    schema_path = repo_root / "config" / "schemas" / "production_brief.schema.json"
    errs = validate_against_schema(brief, schema_path)
    if errs:
        raise ValueError(f"Live scrubbed brief failed schema validation: {'; '.join(errs)}")
    brief_path = cdir / "briefs" / f"{brief['brief_id']}.json"
    save_json(brief_path, brief)
    log_metric(repo_root, "research_loop", "live_scrub", "ok", {"channel_id": channel_id, "brief_id": brief["brief_id"]})
    return {"live_scrub_path": str(live_out_path), "brief_path": str(brief_path), "scraped": scraped}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Real-time web & Twitter/X trend scrubber")
    parser.add_argument("--repo-root", type=Path, default=REPO_ROOT)
    parser.add_argument("--channel", required=True)
    parser.add_argument("--seed-json", type=Path, default=None, help="Optional JSON captured from Antigravity search_web")
    args = parser.parse_args(argv)
    res = scrub_live_channel(args.repo_root.resolve(), args.channel, seed_json=args.seed_json)
    print(json.dumps(res, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
