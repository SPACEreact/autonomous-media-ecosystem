"""QA & Compliance Gate (Section 4.2 step 4): deterministic safety, copyright, devotional & finance audit."""

from __future__ import annotations

import argparse
import json
import sys
import uuid
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from loops.common.config_loader import load_channel_manifest, load_json, save_json, validate_against_schema
from loops.common.metrics_logger import log_metric, utc_now_iso

BHAKTI_FORBIDDEN_PHRASES = (
    "you won't believe",
    "do this tonight or else",
    "cursed",
    "secret miracle cure",
    "guaranteed wealth mantra",
    "shocking dark secret",
)

FINANCE_FORBIDDEN_PHRASES = (
    "guaranteed return",
    "guaranteed returns",
    "risk-free profit",
    "100% win rate",
    "get rich quick",
)


def audit_production_package(
    repo_root: Path,
    channel_id: str,
    brief: dict[str, Any],
    script_text: str,
) -> dict[str, Any]:
    """Run all compliance and quality checks and return a schema-valid QAAudit dict."""
    _, manifest = load_channel_manifest(repo_root, channel_id)
    blocking_issues: list[str] = []
    warnings: list[str] = []
    checks: dict[str, bool] = {}

    lower_script = script_text.lower()
    flags = brief.get("compliance_flags", {})

    # 1. Factual / source check
    sources = flags.get("sources") or []
    has_sources = len(sources) > 0
    checks["factual_sources_present"] = has_sources
    if not has_sources:
        blocking_issues.append("Missing verified sources in brief.compliance_flags.sources.")

    # 2. B2B CTA check
    has_cta = bool(brief.get("b2b_cta", "").strip()) and (
        "subscribe" in lower_script or "video-ad" in lower_script or "cta" in lower_script or "b2b" in lower_script
    )
    checks["b2b_cta_present"] = has_cta
    if not has_cta:
        warnings.append("Script body does not explicitly reference the B2B CTA (verify description/pinned comment).")

    # 3. Copyright safety for 02_ai_storytelling
    if channel_id == "02_ai_storytelling" or manifest.get("compliance_rules", {}).get("require_public_domain_or_license"):
        pd_ok = bool(flags.get("public_domain_verified")) or bool(flags.get("ceo_license_gate_id"))
        checks["copyright_public_domain_verified"] = pd_ok
        if not pd_ok:
            blocking_issues.append(
                "Copyright block: 02_ai_storytelling requires public_domain_verified=true or CEO GATE-03 license approval."
            )

    # 4. Devotional sensitivity for 03_bhakti_spiritual
    if channel_id == "03_bhakti_spiritual" or manifest.get("compliance_rules", {}).get("require_devotional_sensitivity"):
        bad_bhakti = [p for p in BHAKTI_FORBIDDEN_PHRASES if p in lower_script]
        devotional_ok = len(bad_bhakti) == 0
        checks["devotional_sensitivity_ok"] = devotional_ok
        if not devotional_ok:
            blocking_issues.append(f"Devotional sensitivity violation: prohibited phrases found {bad_bhakti}.")

    # 5. Financial compliance for 04_finance_wealth
    if channel_id == "04_finance_wealth" or manifest.get("compliance_rules", {}).get("require_financial_disclaimer"):
        has_disclaimer = ("not" in lower_script and "financial" in lower_script and "advice" in lower_script) or (
            "educational content only" in lower_script
        )
        checks["financial_disclaimer_present"] = has_disclaimer
        if not has_disclaimer:
            blocking_issues.append(
                "Finance compliance block: mandatory educational / non-financial-advice disclaimer missing from script."
            )
        bad_fin = [p for p in FINANCE_FORBIDDEN_PHRASES if p in lower_script]
        checks["no_prohibited_finance_claims"] = len(bad_fin) == 0
        if bad_fin:
            blocking_issues.append(f"Finance compliance block: prohibited return claims found {bad_fin}.")

    audit = {
        "audit_id": f"QA-{uuid.uuid4().hex[:8].upper()}",
        "channel_id": channel_id,
        "brief_id": brief.get("brief_id", "UNKNOWN"),
        "passed": len(blocking_issues) == 0,
        "checks": checks,
        "blocking_issues": blocking_issues,
        "warnings": warnings,
        "audited_at": utc_now_iso(),
    }
    errors = validate_against_schema(audit, repo_root / "config" / "schemas" / "qa_audit.schema.json")
    if errors:
        raise ValueError(f"Generated QA audit invalid: {'; '.join(errors)}")
    return audit


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run QA & Compliance Gate on a brief + script")
    parser.add_argument("--repo-root", type=Path, default=REPO_ROOT)
    parser.add_argument("--channel", required=True)
    parser.add_argument("--brief", type=Path, required=True)
    parser.add_argument("--script", type=Path, required=True)
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args(argv)

    repo_root = args.repo_root.resolve()
    brief = load_json(args.brief.resolve())
    script_text = args.script.resolve().read_text(encoding="utf-8")
    audit = audit_production_package(repo_root, args.channel, brief, script_text)

    if args.out:
        save_json(args.out.resolve(), audit)
    log_metric(
        repo_root,
        "production_pipeline",
        "qa_gate",
        "passed" if audit["passed"] else "blocked",
        {"channel_id": args.channel, "brief_id": audit["brief_id"], "blocking_issues": audit["blocking_issues"]},
    )
    print(json.dumps(audit, indent=2, ensure_ascii=False))
    return 0 if audit["passed"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
