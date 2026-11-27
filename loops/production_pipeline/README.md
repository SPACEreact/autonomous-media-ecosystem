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

## Evidence-linked editorial pilot

`tech-001` is a short, screen-led iPhone battery explainer. Its authored scenes
live in the Tech topic queue and are copied through by the research compiler.
Each scene includes a direct source URL, a section locator, and the wording
checked against that source. Use a new scene for a separate claim with different
evidence. Evidence appears in the storyboard, never in the recorded narration.
This optional path is not a migration of all existing briefs.

QA blocks when evidence is missing, narration has changed since review, or the
script narration differs from the brief. This checks traceability, not whether
a URL actually supports a claim. Read the source again before updating
`reviewed_narration`; a link alone is not proof.

Replay without media API calls:

```sh
python loops/research_loop/run_research.py --channel 01_tech_lifestyle_news --dry-run --out-dir scratch/editorial
python loops/production_pipeline/run_pipeline.py --channel 01_tech_lifestyle_news --brief scratch/editorial/01_tech_lifestyle_news/briefs/BRIEF-01_T-tech-001.json --dry-run --out-dir scratch/editorial
```

For the pilot capture, record the device model and iOS version and keep any
personal usage details out of frame. If the update notice is absent, present
it as an illustrative text card with the conditional wording. Before publishing,
review the actual capture, voice timing, and any on-screen statements.
