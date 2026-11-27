"""Omnivore Knowledge & Learning Agent CLI (`knowledge_synthesizer`): ingest any info dump, route by studio section, and inject into production pipelines."""

from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
import zipfile
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from loops.common.config_loader import load_json, save_json, validate_against_schema
from loops.common.metrics_logger import log_metric, utc_now_iso

ALL_SECTIONS: tuple[str, ...] = (
    "01_tech_lifestyle_news",
    "02_ai_storytelling",
    "03_bhakti_spiritual",
    "04_finance_wealth",
    "b2b_clients",
    "systems_governance",
    "production_pipeline",
    "audio_qa",
)

SECTION_KEYWORDS: dict[str, tuple[str, ...]] = {
    "01_tech_lifestyle_news": (
        "tech",
        "saas",
        "ai anchor",
        "lifestyle",
        "changelog",
        "gadget",
        "blueprint",
        "news",
        "product",
    ),
    "02_ai_storytelling": (
        "story",
        "novel",
        "cinematography",
        "wide angle",
        "close-up",
        "medium angle",
        "storybook",
        "ramayana",
        "jatayu",
        "pushpak",
        "anime",
        "cel shading",
        "ink wash",
        "madhubani",
        "warli",
        "ukiyo",
        "narrat",
    ),
    "03_bhakti_spiritual": (
        "bhakti",
        "faith",
        "spiritual",
        "devotional",
        "temple",
        "ramayana",
        "jatayu",
        "pushpak",
        "viman",
        "kalash",
        "shikhara",
        "madhubani",
        "warli",
        "shadow puppet",
        "stained glass",
        "miniature painting",
        "devanagari",
        "faith-tech",
    ),
    "04_finance_wealth": (
        "finance",
        "wealth",
        "golden mantra",
        "investing",
        "money",
        "tier 2",
        "tier 3",
        "india",
        "rupee",
        "compounding",
        "fintech",
        "tax",
    ),
    "b2b_clients": (
        "b2b",
        "client",
        "agency",
        "sponsor",
        "subscription",
        "comment cta",
        "commercial",
        "outreach",
        "freelancer",
        "hiring",
    ),
    "systems_governance": (
        "ceo",
        "daemon",
        "auto-start",
        "budget",
        "5,000",
        "5000",
        "open-source",
        "tinkerer",
        "github",
        "talent gap",
        "hiring",
        "escalation",
        "telemetry",
        "token",
        "manager agent",
        "architecture",
    ),
    "production_pipeline": (
        "hyperframes",
        "three.js",
        "shader",
        "glsl",
        "bloom",
        "unrealbloompass",
        "shadermaterial",
        "canvas",
        "30 fps",
        "24 fps",
        "9:16",
        "16:9",
        "safe zone",
        "pure function of time",
        "easing",
        "particle",
        "camera shake",
        "vfx",
        "shockwave",
        "step 1",
    ),
    "audio_qa": (
        "lufs",
        "-14",
        "voiceover",
        "tts",
        "kokoro",
        "elevenlabs",
        "qa",
        "checklist",
        "pronunciation",
        "flicker",
        "seeded",
    ),
}


def _slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")
    return slug[:64] or "knowledge_entry"


def _detect_source_type(path: Path, explicit: str) -> str:
    if explicit != "auto":
        return explicit
    ext = path.suffix.lower()
    mapping = {
        ".pdf": "pdf",
        ".md": "markdown",
        ".markdown": "markdown",
        ".html": "html_code",
        ".htm": "html_code",
        ".js": "html_code",
        ".mjs": "html_code",
        ".ts": "html_code",
        ".py": "html_code",
        ".css": "html_code",
        ".json": "json",
        ".zip": "zip",
        ".txt": "raw_text",
    }
    return mapping.get(ext, "raw_text")


def _read_dump_text(path: Path, source_type: str) -> str:
    if source_type == "zip":
        parts: list[str] = []
        with zipfile.ZipFile(path, "r") as zf:
            for info in zf.infolist():
                parts.append(f"ZIP_MEMBER: {info.filename} ({info.file_size} bytes)")
                if info.filename.lower().endswith((".md", ".txt", ".json", ".html", ".js", ".py")) and info.file_size < 200_000:
                    parts.append(zf.read(info.filename).decode("utf-8", errors="replace"))
        return "\n".join(parts)

    if source_type == "pdf" and path.suffix.lower() == ".pdf":
        for mod_name in ("pypdf", "fitz"):
            try:
                if mod_name == "pypdf":
                    import pypdf  # type: ignore

                    reader = pypdf.PdfReader(str(path))
                    return "\n".join(page.extract_text() or "" for page in reader.pages)
                import fitz  # type: ignore

                with fitz.open(str(path)) as doc:
                    return "\n".join(page.get_text() for page in doc)
            except Exception:
                continue
        return f"PDF archive {path.name} ({path.stat().st_size} bytes)."

    return path.read_text(encoding="utf-8", errors="replace")


def _extract_title(text: str, path: Path, source_type: str, explicit_title: str) -> str:
    if explicit_title.strip():
        return explicit_title.strip()
    if source_type == "html_code":
        m = re.search(r"<title>(.*?)</title>", text, flags=re.IGNORECASE | re.DOTALL)
        if m:
            return re.sub(r"\s+", " ", m.group(1)).strip()
    for line in text.splitlines():
        clean = line.strip()
        if clean.startswith("#"):
            return clean.lstrip("#").strip()
    return path.stem.replace("_", " ").replace("-", " ").title()


def _extract_techniques(text: str, source_type: str) -> list[str]:
    found: list[str] = []
    seen: set[str] = set()

    def _add(item: str) -> None:
        clean = re.sub(r"\s+", " ", item).strip(" -*#\t\r\n")
        if 4 <= len(clean) <= 180 and clean.lower() not in seen:
            seen.add(clean.lower())
            found.append(clean)

    if source_type == "html_code":
        for pat, label in (
            (r"UnrealBloomPass", "Post-processing UnrealBloomPass bloom pipeline"),
            (r"ShaderMaterial", "Custom GLSL ShaderMaterial"),
            (r"vertexShader\s*:", "Custom GLSL vertexShader stage"),
            (r"fragmentShader\s*:", "Custom GLSL fragmentShader stage"),
            (r"fwidth\s*\(", "Screen-space anti-aliased fwidth() grid shader"),
            (r"uMelt", "Top-down uMelt crystal dissolve shader uniform"),
            (r"easeOutBack", "Elastic easeOutBack overshoot animation curve"),
            (r"ACESFilmicToneMapping", "ACES Filmic tone mapping calibration"),
            (r"requestAnimationFrame", "Real-time Three.js composer loop (convert to tSec for offline capture)"),
        ):
            if re.search(pat, text):
                _add(label)
        step_matches = re.findall(r"title\s*:\s*['\"]([^'\"]+)['\"]", text)
        for sm in step_matches[:10]:
            _add(f"VFX Layer: {sm}")
        for pat in re.findall(r"//\s*=+\s*\n\s*//\s*\d+\.\s*([^\n]+)", text):
            _add(pat)

    for line in text.splitlines():
        s = line.strip()
        if s.startswith("## ") or s.startswith("### "):
            _add(s.lstrip("#").strip())
        elif s.startswith(("- **", "* **")):
            _add(s[2:].replace("**", ""))
        elif re.match(r"^\|\s*\*\*?\d*[^|]+\|", s):
            cells = [c.strip(" *`") for c in s.strip("|").split("|") if c.strip()]
            if cells and not all(set(c) <= {"-", ":"} for c in cells):
                _add(" — ".join(cells[:2]))
        if len(found) >= 16:
            break

    if not found:
        for line in text.splitlines():
            if len(line.strip()) > 20:
                _add(line.strip()[:140])
                if len(found) >= 5:
                    break
    return found[:16] or ["Ingested reference knowledge artifact"]


def _detect_sections(text: str, title: str, explicit_sections: str) -> list[str]:
    if explicit_sections and explicit_sections.lower() != "auto":
        parsed = [s.strip() for s in explicit_sections.split(",") if s.strip()]
        return [s for s in parsed if s] or ["production_pipeline", "systems_governance"]

    lower = f"{title}\n{text}".lower()
    matched: list[str] = []
    for section_id in ALL_SECTIONS:
        kws = SECTION_KEYWORDS[section_id]
        hits = sum(1 for kw in kws if kw in lower)
        if hits >= 2 or (section_id == "audio_qa" and "-14 lufs" in lower):
            matched.append(section_id)
    if not matched:
        return ["production_pipeline", "systems_governance"]
    return matched


def _detect_policy_flags(text: str) -> list[str]:
    lower = text.lower()
    flags: list[str] = []
    if "blender" in lower:
        flags.append("no_blender_policy: adapt 3D concepts to Three.js/WebGL only")
    if any(tok in lower for tok in ("5,000", "5000", "paid tool", "elevenlabs", "subscription", "purchase advisory")):
        flags.append("budget_gate_check: verify against INR 5000/mo cap & Open-Source First Mandate")
    if ("copyright" in lower or "licensed" in lower) and "public domain" not in lower:
        flags.append("ip_gate_check: verify public domain or GATE-03 clearance")
    return flags


def _make_summary(title: str, techniques: list[str], sections: list[str]) -> str:
    top = "; ".join(techniques[:3])
    return f"{title} — distilled {len(techniques)} techniques ({top}) routed to {', '.join(sections)}."


def _write_entry_playbook(repo_root: Path, entry: dict[str, Any]) -> Path:
    pdir = repo_root / "knowledge" / "playbooks"
    pdir.mkdir(parents=True, exist_ok=True)
    pb_path = pdir / f"{entry['entry_id']}.md"
    lines = [
        f"# {entry['title']}",
        "",
        f"- **Entry ID:** `{entry['entry_id']}`",
        f"- **Source Type:** `{entry['source_type']}`",
        f"- **Source Path:** `{entry['source_path']}`",
        f"- **Target Sections:** {', '.join(f'`{s}`' for s in entry['target_sections'])}",
        f"- **Ingested At:** `{entry['ingested_at']}`",
        "",
        "## Summary",
        entry["summary"],
        "",
        "## Extracted Techniques",
        *[f"- {tech}" for tech in entry["extracted_techniques"]],
        "",
        "## Reusable Artifacts",
        *([f"- `{art}`" for art in entry["reusable_artifacts"]] or ["- _(None attached)_"]),
        "",
        "## Policy Flags",
        *([f"- `{flag}`" for flag in entry["policy_flags"]] or ["- _(No policy escalations triggered)_"]),
        "",
    ]
    pb_path.write_text("\n".join(lines), encoding="utf-8")
    return pb_path


def _rebuild_section_briefs(repo_root: Path, entries: list[dict[str, Any]]) -> None:
    sec_dir = repo_root / "knowledge" / "by_section"
    sec_dir.mkdir(parents=True, exist_ok=True)
    for sec in ALL_SECTIONS:
        matching = [e for e in entries if sec in e.get("target_sections", [])]
        lines = [
            f"# Learned Knowledge Brief — `{sec}`",
            "",
            f"Auto-maintained by `knowledge_synthesizer`. Matching entries: **{len(matching)}**.",
            "",
        ]
        if not matching:
            lines.append("_No entries routed to this section yet._\n")
        for ent in matching:
            lines.append(f"## {ent['title']} (`{ent['entry_id']}`)")
            lines.append(f"- **Summary:** {ent['summary']}")
            lines.append(f"- **Playbook:** `knowledge/playbooks/{ent['entry_id']}.md`")
            if ent.get("reusable_artifacts"):
                lines.append("- **Reusable Kits:** " + ", ".join(f"`{a}`" for a in ent["reusable_artifacts"]))
            if ent.get("policy_flags"):
                lines.append("- **Policy Flags:** " + "; ".join(ent["policy_flags"]))
            lines.append("- **Top Techniques:**")
            for tech in ent.get("extracted_techniques", [])[:6]:
                lines.append(f"  - {tech}")
            lines.append("")
        (sec_dir / f"{sec}.md").write_text("\n".join(lines), encoding="utf-8")


def ingest_dump(
    repo_root: Path,
    input_path: Path,
    title: str = "",
    source_type: str = "auto",
    sections: str = "auto",
    reusable: list[str] | None = None,
) -> dict[str, Any]:
    """Ingest any file/code/doc/zip dump into knowledge/, validate schema, and rebuild section briefs."""
    src = input_path.resolve()
    if not src.is_file():
        raise FileNotFoundError(f"Input dump not found: {src}")

    stype = _detect_source_type(src, source_type)
    raw_text = _read_dump_text(src, stype)
    resolved_title = _extract_title(raw_text, src, stype, title)
    entry_id = _slugify(title or src.stem)

    # Archive copy safely
    archive_dir = repo_root / "knowledge" / "inbox_archive" / entry_id
    archive_dir.mkdir(parents=True, exist_ok=True)
    archived_file = archive_dir / src.name
    if src.resolve() != archived_file.resolve():
        shutil.copy2(src, archived_file)

    try:
        rel_src = str(src.relative_to(repo_root.resolve())).replace("\\", "/")
    except ValueError:
        rel_src = str(archived_file.relative_to(repo_root.resolve())).replace("\\", "/")

    techniques = _extract_techniques(raw_text, stype)
    target_sections = _detect_sections(raw_text, resolved_title, sections)
    policy_flags = _detect_policy_flags(raw_text)
    reusable_list = [r.strip().replace("\\", "/") for r in (reusable or []) if r.strip()]

    entry: dict[str, Any] = {
        "entry_id": entry_id,
        "title": resolved_title,
        "source_type": stype,
        "source_path": rel_src,
        "summary": _make_summary(resolved_title, techniques, target_sections),
        "extracted_techniques": techniques,
        "reusable_artifacts": reusable_list,
        "target_sections": target_sections,
        "policy_flags": policy_flags,
        "ingested_at": utc_now_iso(),
    }

    schema_path = repo_root / "config" / "schemas" / "knowledge_entry.schema.json"
    errors = validate_against_schema(entry, schema_path)
    if errors:
        raise ValueError(f"Invalid KnowledgeEntry {entry_id}: {'; '.join(errors)}")

    entry_path = repo_root / "knowledge" / "entries" / f"{entry_id}.json"
    save_json(entry_path, entry)
    pb_path = _write_entry_playbook(repo_root, entry)

    index_path = repo_root / "knowledge" / "INDEX.json"
    if index_path.is_file():
        index_data = load_json(index_path)
        existing = [e for e in index_data.get("entries", []) if e.get("entry_id") != entry_id]
    else:
        existing = []

    all_entries: list[dict[str, Any]] = []
    for item in existing:
        ep = repo_root / "knowledge" / "entries" / f"{item['entry_id']}.json"
        if ep.is_file():
            all_entries.append(load_json(ep))
    all_entries.append(entry)
    all_entries.sort(key=lambda e: e["entry_id"])

    index_payload = {
        "schema_version": "1.0.0",
        "updated_at": utc_now_iso(),
        "total_entries": len(all_entries),
        "entries": [
            {
                "entry_id": e["entry_id"],
                "title": e["title"],
                "source_type": e["source_type"],
                "target_sections": e["target_sections"],
                "reusable_artifacts": e["reusable_artifacts"],
                "policy_flags": e["policy_flags"],
                "playbook_path": f"knowledge/playbooks/{e['entry_id']}.md",
            }
            for e in all_entries
        ],
    }
    save_json(index_path, index_payload)
    _rebuild_section_briefs(repo_root, all_entries)
    log_metric(
        repo_root,
        "knowledge_loop",
        "ingest",
        "ok",
        {"entry_id": entry_id, "sections": target_sections, "reusable_count": len(reusable_list)},
    )
    return {
        "entry": entry,
        "entry_path": str(entry_path),
        "playbook_path": str(pb_path),
        "index_path": str(index_path),
    }


def query_section_knowledge(
    repo_root: Path,
    section_id: str,
    topic: str = "",
    limit: int = 5,
) -> list[dict[str, Any]]:
    """Return top distilled knowledge hooks matching a studio section (and optional topic)."""
    index_path = repo_root / "knowledge" / "INDEX.json"
    if not index_path.is_file():
        return []
    index_data = load_json(index_path)
    topic_tokens = {tok for tok in re.findall(r"[a-z0-9]+", topic.lower()) if len(tok) > 2}

    scored: list[tuple[int, dict[str, Any]]] = []
    for item in index_data.get("entries", []):
        if section_id not in item.get("target_sections", []):
            continue
        ep = repo_root / "knowledge" / "entries" / f"{item['entry_id']}.json"
        if not ep.is_file():
            continue
        full = load_json(ep)
        blob = f"{full['title']} {full['summary']} {' '.join(full['extracted_techniques'])}".lower()
        overlap = sum(1 for tok in topic_tokens if tok in blob)
        scored.append(
            (
                overlap,
                {
                    "entry_id": full["entry_id"],
                    "title": full["title"],
                    "top_techniques": full["extracted_techniques"][:5],
                    "reusable_artifacts": full["reusable_artifacts"],
                    "policy_flags": full["policy_flags"],
                    "playbook_path": f"knowledge/playbooks/{full['entry_id']}.md",
                },
            )
        )
    scored.sort(key=lambda pair: (pair[0], pair[1]["entry_id"]), reverse=True)
    return [row for _, row in scored[:limit]]


def apply_to_pipeline(repo_root: Path, channel_id: str, topic: str = "", limit: int = 6) -> list[dict[str, Any]]:
    """Combine channel-specific and general production_pipeline knowledge hooks without duplicates."""
    seen: set[str] = set()
    hooks: list[dict[str, Any]] = []
    for sec in (channel_id, "production_pipeline"):
        for item in query_section_knowledge(repo_root, sec, topic=topic, limit=limit):
            if item["entry_id"] in seen:
                continue
            seen.add(item["entry_id"])
            hooks.append(item)
            if len(hooks) >= limit:
                return hooks
    return hooks


def audit_knowledge(repo_root: Path) -> dict[str, Any]:
    """Summarize ingested knowledge coverage across all studio sections."""
    index_path = repo_root / "knowledge" / "INDEX.json"
    entries = load_json(index_path).get("entries", []) if index_path.is_file() else []
    by_section: dict[str, int] = {sec: 0 for sec in ALL_SECTIONS}
    reusable_total = 0
    policy_total = 0
    for ent in entries:
        reusable_total += len(ent.get("reusable_artifacts", []))
        policy_total += len(ent.get("policy_flags", []))
        for sec in ent.get("target_sections", []):
            by_section[sec] = by_section.get(sec, 0) + 1
    covered = [sec for sec, cnt in by_section.items() if cnt > 0]
    summary = {
        "audited_at": utc_now_iso(),
        "total_entries": len(entries),
        "sections_covered": covered,
        "entries_by_section": by_section,
        "reusable_artifacts_count": reusable_total,
        "policy_flags_count": policy_total,
    }
    log_metric(repo_root, "knowledge_loop", "audit", "ok", summary)
    return summary


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Omnivore Knowledge & Learning Agent CLI")
    parser.add_argument("--repo-root", type=Path, default=REPO_ROOT, help="Override repository root")
    sub = parser.add_subparsers(dest="command", required=True)

    p_ing = sub.add_parser("ingest", help="Ingest an info dump into knowledge/")
    p_ing.add_argument("--input", type=Path, required=True)
    p_ing.add_argument("--title", default="")
    p_ing.add_argument(
        "--source-type",
        default="auto",
        choices=["auto", "pdf", "markdown", "html_code", "json", "zip", "raw_text", "url"],
    )
    p_ing.add_argument("--sections", default="auto", help="Comma-separated target sections or 'auto'")
    p_ing.add_argument("--reusable", default="", help="Comma-separated reusable artifact paths")

    p_q = sub.add_parser("query", help="Query knowledge hooks for a section")
    p_q.add_argument("--section", required=True)
    p_q.add_argument("--topic", default="")
    p_q.add_argument("--limit", type=int, default=5)

    p_app = sub.add_parser("apply-to-pipeline", help="Resolve production pipeline hooks for a channel")
    p_app.add_argument("--channel", required=True)
    p_app.add_argument("--topic", default="")
    p_app.add_argument("--limit", type=int, default=6)

    sub.add_parser("audit", help="Audit knowledge coverage across all studio sections")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    repo_root = args.repo_root.resolve()

    if args.command == "ingest":
        reusable = [r.strip() for r in args.reusable.split(",") if r.strip()]
        res = ingest_dump(
            repo_root=repo_root,
            input_path=args.input,
            title=args.title,
            source_type=args.source_type,
            sections=args.sections,
            reusable=reusable,
        )
        print(json.dumps(res, indent=2, ensure_ascii=False))
        return 0
    if args.command == "query":
        res = query_section_knowledge(repo_root, args.section, topic=args.topic, limit=args.limit)
        print(json.dumps({"section": args.section, "hooks": res}, indent=2, ensure_ascii=False))
        return 0
    if args.command == "apply-to-pipeline":
        hooks = apply_to_pipeline(repo_root, args.channel, topic=args.topic, limit=args.limit)
        print(json.dumps({"channel": args.channel, "learned_knowledge_hooks": hooks}, indent=2, ensure_ascii=False))
        return 0
    if args.command == "audit":
        print(json.dumps(audit_knowledge(repo_root), indent=2, ensure_ascii=False))
        return 0
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
