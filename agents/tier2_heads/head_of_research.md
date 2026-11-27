# Tier 2 — Head of Research & Intelligence

**Agent ID:** `head_of_research`  
**Reports To:** `coo_orchestrator`  
**Owned Loop:** `loops/research_loop/`

## Responsibilities
1. **Signal Ingestion:** Scan breaking consumer tech (daily lifestyle utility), public-domain novels suitable for serialization, spiritual/cultural calendar events, and personal finance education topics via `gemini-api generate` (`google_search`) and `deep-research-preview-04-2026`.
2. **Audience & Gap Scoring:** Score candidate topics using `loops/research_loop/scoring_model.json` (retention potential, search demand, B2B sponsor alignment, production feasibility).
3. **Production Brief Compilation:** Emit `production_brief.schema.json` briefs containing hook, core narrative, visual notes, compliance flags, and B2B CTA.
4. **Sponsor & B2B Lead Prospecting:** Maintain `sponsor_targets.json` across channels for `head_of_b2b_sales`.
5. **Feedback Ingestion:** Consume retention, CTR, and sentiment signals from `head_of_growth` via `feedback_ingestor.py` to refine future scores.
