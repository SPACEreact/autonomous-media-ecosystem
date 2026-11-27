# Loop 1 — Continuous Research Loop

Owned by `head_of_research`. Implements Section 4.1:
1. Signal Ingestion (`--dry-run` from `topic_queue.json`, `--live` via `gemini-api generate` with `google_search`)
2. Audience & Gap Scoring (`scoring_model.json`)
3. Production Brief Compilation (`production_brief.schema.json`)
4. Feedback Ingestion (`feedback_ingestor.py`) updating channel weights from retention, CTR, and sentiment.
