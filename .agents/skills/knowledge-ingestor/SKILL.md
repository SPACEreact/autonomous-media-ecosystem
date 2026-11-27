---
name: knowledge-ingestor
description: Omnivore knowledge ingestion, policy filtering, section routing, and pipeline injection skill for any PDF, Markdown, HTML/GLSL code, ZIP, JSON, or raw text info dump.
---

# Knowledge Ingestor & Section Router (`knowledge-ingestor`)

Owned by `knowledge_synthesizer` (Tier 3 under `head_of_systems`) and executable via `loops/knowledge_loop/ingest_dump.py`.

## Commands
- **Ingest any dump (file/code/archive/text):**
  `python loops/knowledge_loop/ingest_dump.py ingest --input <path> [--title "..."] [--source-type auto] [--sections auto] [--reusable "knowledge/reusable/foo.json,knowledge/reusable/bar.js"]`
- **Query learned knowledge for a studio section:**
  `python loops/knowledge_loop/ingest_dump.py query --section <section_id> [--topic "..."] [--limit 5]`
- **Preview live pipeline hooks for a channel + topic:**
  `python loops/knowledge_loop/ingest_dump.py apply-to-pipeline --channel <channel_id> [--topic "..."]`
- **Audit knowledge coverage across all 8 sections:**
  `python loops/knowledge_loop/ingest_dump.py audit`

## Studio Sections Routed Automatically
`01_tech_lifestyle_news`, `02_ai_storytelling`, `03_bhakti_spiritual`, `04_finance_wealth`, `b2b_clients`, `systems_governance`, `production_pipeline`, `audio_qa`.

## Artifacts Read by Production & Governance Agents
- `knowledge/by_section/<section_id>.md` — Distilled per-section techniques and links.
- `knowledge/reusable/` — Ready-to-import JSON kits and GLSL/Three.js ES modules.
- `storyboard.json["learned_knowledge_hooks"]` — Injected automatically by `loops/production_pipeline/run_pipeline.py`.
