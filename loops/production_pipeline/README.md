# Loop 2 — Automated Video Production Pipeline

Owned by `head_of_creative`. Implements Section 4.2:
1. **Scripting & Adaptation** (`gemini-4-neon` / `gemini-4-hydrogen`)
2. **Visual & Animation Generation** (`gemini-nano-banana-2.1` + `gemini-omni-1.2-flash`)
3. **Audio & Assembly** (`gemini-3.8-flash-tts` + `lyria-3.5` + `gemini-3.5-transcribe` + `ffmpeg`)
4. **QA & Compliance Gate** (`qa_gate.py` + `gemini-api analyze`)

Use `--dry-run` to inspect all generated artifacts, exact CLI commands, and run the real `qa_gate.py` audit without spending media-generation quota.

Before a live run or an explicit local video encode, the runner audits the brief
and script and writes `qa_audit.json`. A blocked input exits with status 2
without dispatching a renderer or a media command, even with `--force`. A pure
dry run still emits planning artifacts for diagnosis. This is the existing
brief/script gate moved earlier; it is not a verification of rendered media or
the accuracy of individual source claims.
