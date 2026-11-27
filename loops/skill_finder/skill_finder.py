"""Skill-Finding Skill CLI: Gap detection, skill search, sandboxing, escalation, and registry updates."""

from __future__ import annotations

import argparse
import re
import sys
import uuid
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from loops.common.config_loader import load_json, save_json, validate_against_schema
from loops.common.metrics_logger import log_metric, utc_now_iso
from loops.skill_finder.sandbox_runner import run_in_sandbox


def _tickets_dir(repo_root: Path) -> Path:
    tdir = repo_root / "loops" / "skill_finder" / "tickets"
    tdir.mkdir(parents=True, exist_ok=True)
    return tdir


def _ticket_path(repo_root: Path, ticket_id: str) -> Path:
    return _tickets_dir(repo_root) / f"{ticket_id}.json"


def _save_ticket(repo_root: Path, ticket: dict[str, Any]) -> None:
    schema_path = repo_root / "config" / "schemas" / "capability_gap_ticket.schema.json"
    errors = validate_against_schema(ticket, schema_path)
    if errors:
        raise ValueError(f"Invalid ticket {ticket.get('ticket_id')}: {'; '.join(errors)}")
    save_json(_ticket_path(repo_root, ticket["ticket_id"]), ticket)


def cmd_log_gap(args: argparse.Namespace, repo_root: Path) -> dict[str, Any]:
    """Create a new Capability Gap Ticket."""
    from loops.common.factory_contract import require_feature
    require_feature("skill_finder")
    date_part = utc_now_iso()[:10].replace("-", "")
    ticket_id = f"GAP-{date_part}-{uuid.uuid4().hex[:4].upper()}"
    now = utc_now_iso()
    target_tiers = [t.strip() for t in args.target_tiers.split(",") if t.strip()]
    ticket = {
        "ticket_id": ticket_id,
        "raised_by": args.raised_by,
        "gap_type": args.gap_type,
        "summary": args.summary,
        "bottleneck_details": args.details,
        "target_tiers": target_tiers,
        "status": "OPEN",
        "candidate_skills": [],
        "sandbox_report": None,
        "ceo_escalation": {"required": False, "triggers": [], "approved": False},
        "created_at": now,
        "updated_at": now,
    }
    _save_ticket(repo_root, ticket)
    log_metric(repo_root, "skill_finder", "log_gap", "ok", {"ticket_id": ticket_id, "gap_type": args.gap_type})
    return ticket


def _tokenize(text: str) -> set[str]:
    return {tok for tok in re.findall(r"[a-z0-9]+", text.lower()) if len(tok) > 2}


def _discover_local_skill_files(repo_root: Path) -> list[Path]:
    roots = [
        repo_root / ".agents" / "skills",
        Path.home() / ".gemini" / "antigravity" / "builtin" / "skills",
        Path.home() / ".gemini" / "config" / "plugins",
    ]
    found: list[Path] = []
    for root in roots:
        if not root.exists():
            continue
        found.extend(sorted(root.rglob("SKILL.md")))
    return found


def cmd_search(args: argparse.Namespace, repo_root: Path) -> dict[str, Any]:
    """Search registered skills and local Antigravity skill libraries for candidates."""
    from loops.common.factory_contract import require_feature
    require_feature("skill_finder")
    tpath = _ticket_path(repo_root, args.ticket)
    ticket = load_json(tpath)
    query_tokens = _tokenize(f"{ticket['summary']} {ticket['bottleneck_details']}")

    candidates: list[dict[str, Any]] = []
    registry = load_json(repo_root / "config" / "skill_registry.json")
    for skill in registry.get("skills", []):
        blob = f"{skill.get('id', '')} {skill.get('name', '')} {' '.join(skill.get('capabilities', []))}"
        overlap = sorted(query_tokens & _tokenize(blob))
        if overlap:
            candidates.append(
                {
                    "id": skill["id"],
                    "name": skill["name"],
                    "source": skill["source"],
                    "path": skill["usage_doc"],
                    "match_score": len(overlap),
                    "matched_terms": overlap,
                }
            )

    seen_ids = {c["id"] for c in candidates}
    for skill_md in _discover_local_skill_files(repo_root):
        skill_id = skill_md.parent.name
        if skill_id in seen_ids:
            continue
        try:
            text = skill_md.read_text(encoding="utf-8", errors="ignore")[:3000]
        except OSError:
            continue
        overlap = sorted(query_tokens & _tokenize(f"{skill_id} {text}"))
        if overlap:
            candidates.append(
                {
                    "id": skill_id,
                    "name": skill_id,
                    "source": "local_skill_root",
                    "path": str(skill_md),
                    "match_score": len(overlap),
                    "matched_terms": overlap,
                }
            )
            seen_ids.add(skill_id)

    trusted_path = repo_root / "loops" / "skill_finder" / "trusted_sources.json"
    if trusted_path.is_file():
        trusted_data = load_json(trusted_path)
        for src in trusted_data.get("sources", []):
            sid = src["id"]
            if sid in seen_ids:
                continue
            blob = f"{sid} {src.get('name', '')} {' '.join(src.get('capabilities', []))} {' '.join(src.get('best_fit_channels', []))}"
            overlap = sorted(query_tokens & _tokenize(blob))
            if overlap:
                candidates.append(
                    {
                        "id": sid,
                        "name": src["name"],
                        "source": "trusted_open_source_catalog",
                        "path": src["repo_url"],
                        "match_score": len(overlap),
                        "matched_terms": overlap,
                    }
                )
                seen_ids.add(sid)

    candidates.sort(key=lambda item: item["match_score"], reverse=True)
    ticket["candidate_skills"] = candidates[:10]
    ticket["external_search_queries"] = [] if candidates else [
        f"search_marketplace: {ticket['summary']}",
        f"gemini_search_docs: {ticket['summary']}",
    ]
    if candidates:
        ticket["status"] = "CANDIDATES_FOUND"
    ticket["updated_at"] = utc_now_iso()
    _save_ticket(repo_root, ticket)
    log_metric(
        repo_root,
        "skill_finder",
        "search",
        "ok",
        {"ticket_id": ticket["ticket_id"], "candidates_count": len(ticket["candidate_skills"])},
    )
    return ticket


def cmd_evaluate(args: argparse.Namespace, repo_root: Path) -> dict[str, Any]:
    """Evaluate a candidate skill in an isolated sandbox and enforce CEO escalation rules."""
    from loops.common.factory_contract import require_feature
    require_feature("skill_finder")
    tpath = _ticket_path(repo_root, args.ticket)
    ticket = load_json(tpath)
    rules_path = repo_root / "loops" / "skill_finder" / "ceo_escalation_rules.json"
    candidate_path = Path(args.candidate_path) if args.candidate_path else None
    if candidate_path and not candidate_path.is_absolute():
        candidate_path = (repo_root / candidate_path).resolve()

    flags = {
        "requires_paid_account": bool(args.requires_paid_account),
        "irreversible_publish": bool(args.irreversible_publish),
        "legal_financial": bool(args.legal_financial),
    }
    report = run_in_sandbox(
        candidate_path=candidate_path,
        rules_path=rules_path,
        test_cmd=args.test_cmd,
        explicit_flags=flags,
        extra_text=f"{args.candidate_name} {ticket['summary']} {ticket['bottleneck_details']}",
    )
    report["candidate_name"] = args.candidate_name
    report["candidate_id"] = args.candidate_id or re.sub(r"[^a-z0-9-]+", "-", args.candidate_name.lower()).strip("-")
    report["candidate_path"] = str(candidate_path) if candidate_path else ""
    report["capabilities"] = [c.strip() for c in args.capabilities.split(",") if c.strip()] if args.capabilities else ["automation"]

    triggers = report.get("escalation_triggers", [])
    ticket["sandbox_report"] = report
    ticket["ceo_escalation"] = {
        "required": len(triggers) > 0,
        "triggers": triggers,
        "approved": False,
    }
    if triggers:
        ticket["status"] = "PENDING_CEO_APPROVAL"
    elif report["passed"]:
        ticket["status"] = "SANDBOX_PASSED"
    else:
        ticket["status"] = "SANDBOX_FAILED"
    ticket["updated_at"] = utc_now_iso()
    _save_ticket(repo_root, ticket)
    log_metric(
        repo_root,
        "skill_finder",
        "evaluate",
        ticket["status"].lower(),
        {"ticket_id": ticket["ticket_id"], "escalation_required": bool(triggers)},
    )
    return ticket


def cmd_register(args: argparse.Namespace, repo_root: Path) -> tuple[int, dict[str, Any]]:
    """Register a sandbox-passed skill in config/skill_registry.json (enforcing CEO approval gate)."""
    from loops.common.factory_contract import require_feature
    require_feature("skill_finder")
    tpath = _ticket_path(repo_root, args.ticket)
    ticket = load_json(tpath)
    report = ticket.get("sandbox_report") or {}
    esc = ticket.get("ceo_escalation") or {}

    if not report.get("passed"):
        return 1, {"error": f"Ticket {ticket['ticket_id']} has not passed sandbox evaluation (status={ticket['status']})."}

    if (ticket["status"] == "PENDING_CEO_APPROVAL" or esc.get("required")) and not args.ceo_approved:
        return 2, {
            "error": "CEO_APPROVAL_REQUIRED",
            "ticket_id": ticket["ticket_id"],
            "triggers": esc.get("triggers", []),
            "message": "Skill triggers CEO escalation rules. Re-run with --ceo-approved only after explicit Tier 0 sign-off.",
        }

    reg_path = repo_root / "config" / "skill_registry.json"
    registry = load_json(reg_path)
    skill_id = report["candidate_id"]
    now = utc_now_iso()
    new_entry = {
        "id": skill_id,
        "name": report["candidate_name"],
        "version": "1.0.0",
        "source": f"skill-finder:{ticket['ticket_id']}",
        "status": "approved",
        "owner_tiers": ticket["target_tiers"],
        "requires_ceo_approval": bool(esc.get("required")),
        "capabilities": report.get("capabilities", ["automation"]),
        "usage_doc": report.get("candidate_path") or f"loops/skill_finder/tickets/{ticket['ticket_id']}.json",
        "verified_at": now,
    }
    skills = [s for s in registry.get("skills", []) if s.get("id") != skill_id]
    skills.append(new_entry)
    registry["skills"] = skills
    registry["updated_at"] = now
    save_json(reg_path, registry)

    if esc.get("required"):
        ticket["ceo_escalation"]["approved"] = True
    ticket["status"] = "INTEGRATED"
    ticket["updated_at"] = now
    _save_ticket(repo_root, ticket)
    log_metric(repo_root, "skill_finder", "register", "ok", {"ticket_id": ticket["ticket_id"], "skill_id": skill_id})
    return 0, {"status": "INTEGRATED", "skill": new_entry, "ticket_id": ticket["ticket_id"]}


def cmd_audit(repo_root: Path) -> dict[str, Any]:
    """Summarize all tickets and registered skills for weekly self-expansion audit."""
    from loops.common.factory_contract import require_feature
    require_feature("skill_finder")
    registry = load_json(repo_root / "config" / "skill_registry.json")
    tdir = _tickets_dir(repo_root)
    tickets = [load_json(p) for p in sorted(tdir.glob("GAP-*.json"))]
    by_status: dict[str, int] = {}
    pending_ceo: list[str] = []
    for t in tickets:
        st = t.get("status", "UNKNOWN")
        by_status[st] = by_status.get(st, 0) + 1
        if st == "PENDING_CEO_APPROVAL":
            pending_ceo.append(t["ticket_id"])
    summary = {
        "audited_at": utc_now_iso(),
        "registered_skills_count": len(registry.get("skills", [])),
        "total_tickets": len(tickets),
        "tickets_by_status": by_status,
        "pending_ceo_approval": pending_ceo,
    }
    log_metric(repo_root, "skill_finder", "audit", "ok", summary)
    return summary


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Antigravity Skill-Finding Skill CLI")
    parser.add_argument("--repo-root", type=Path, default=REPO_ROOT, help="Override repository root path")
    sub = parser.add_subparsers(dest="command", required=True)

    p_gap = sub.add_parser("log-gap", help="Log a new Capability Gap Ticket")
    p_gap.add_argument("--raised-by", required=True)
    p_gap.add_argument(
        "--gap-type",
        required=True,
        choices=["recurring_bottleneck", "manual_step", "new_content_format", "new_google_ultra_capability"],
    )
    p_gap.add_argument("--summary", required=True)
    p_gap.add_argument("--details", required=True)
    p_gap.add_argument("--target-tiers", default="tier2,tier3")

    p_search = sub.add_parser("search", help="Search local libraries & registry for candidate skills")
    p_search.add_argument("--ticket", required=True)

    p_eval = sub.add_parser("evaluate", help="Run candidate skill in isolated sandbox")
    p_eval.add_argument("--ticket", required=True)
    p_eval.add_argument("--candidate-name", required=True)
    p_eval.add_argument("--candidate-id", default="")
    p_eval.add_argument("--candidate-path", default="")
    p_eval.add_argument("--capabilities", default="automation")
    p_eval.add_argument("--test-cmd", default=None)
    p_eval.add_argument("--requires-paid-account", action="store_true")
    p_eval.add_argument("--irreversible-publish", action="store_true")
    p_eval.add_argument("--legal-financial", action="store_true")

    p_reg = sub.add_parser("register", help="Integrate sandboxed skill into config/skill_registry.json")
    p_reg.add_argument("--ticket", required=True)
    p_reg.add_argument("--ceo-approved", action="store_true")

    sub.add_parser("audit", help="Print weekly self-expansion audit summary")
    return parser


def main(argv: list[str] | None = None) -> int:
    from loops.common.factory_contract import require_feature
    require_feature("skill_finder")
    import json

    parser = build_parser()
    args = parser.parse_args(argv)
    repo_root = args.repo_root.resolve()

    if args.command == "log-gap":
        res = cmd_log_gap(args, repo_root)
        print(json.dumps(res, indent=2, ensure_ascii=False))
        return 0
    if args.command == "search":
        res = cmd_search(args, repo_root)
        print(json.dumps(res, indent=2, ensure_ascii=False))
        return 0
    if args.command == "evaluate":
        res = cmd_evaluate(args, repo_root)
        print(json.dumps(res, indent=2, ensure_ascii=False))
        return 0 if res["status"] in {"SANDBOX_PASSED", "PENDING_CEO_APPROVAL"} else 1
    if args.command == "register":
        code, res = cmd_register(args, repo_root)
        print(json.dumps(res, indent=2, ensure_ascii=False))
        return code
    if args.command == "audit":
        res = cmd_audit(repo_root)
        print(json.dumps(res, indent=2, ensure_ascii=False))
        return 0
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
