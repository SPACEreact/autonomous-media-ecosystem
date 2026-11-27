# Autonomous Media Ecosystem — Workspace Governance Rules

These rules are always active within `autonomous-media-ecosystem`.

## 1. Strict Tiered Hierarchy
- **Tier 0 — CEO (Human Founder):** Sets vision, approves new channels, sets B2B pricing, defines legal/copyright boundaries, approves strategic partnerships, and holds final veto over escalated skills.
- **Tier 1 — Chief Orchestrator Agent (COO):** Decomposes CEO goals, routes tasks strictly according to `agents/tier1_orchestrator/routing_rules.json`, resolves bottlenecks, and enforces QA gates.
- **Tier 2 — Department Heads:** `head_of_research`, `head_of_creative`, `head_of_growth`, `head_of_b2b_sales`, `head_of_systems`. Own their respective loops and sign off on Tier 3 deliverables.
- **Tier 3 — Execution Specialists:** `scriptwriter`, `visual_animation_director`, `audio_voice_producer`, `qa_compliance_auditor`, `outreach_assistant`. Execute atomic deliverables only.

## 2. Mandatory CEO Approval Gates (Hard Stops)
Agents MUST pause and escalate to Tier 0 (CEO) before:
1. Launching any new channel beyond pilot testing.
2. Committing B2B subscription pricing, discounts, or custom commercial contracts.
3. Adapting any literary work not verified as public domain (`02_ai_storytelling`).
4. Publishing any `04_finance_wealth` video without the mandatory educational/non-advice disclaimer.
5. Integrating any skill or tool requiring **new paid external accounts**, **irreversible publishing permissions** (live uploads, live outreach sends), or **legal/financial commitments**.

## 3. Google Ultra Stack Discipline
- Use only current Gemini models documented in `config/google_ultra_stack.md` (`gemini-4-hydrogen`, `gemini-4-neon`, `gemini-nano-banana-2.1`, `gemini-omni-1.2-flash`, `gemini-3.8-flash-tts`, `lyria-3.5`, `gemini-3.5-transcribe`, `deep-research-preview-04-2026`, `antigravity-preview-09-2026`).
- Never use deprecated `gemini-2.5-*`, `gemini-2.0-*`, or `gemini-1.5-*` models.

## 4. Engineering & File Conventions
- All Python file reads/writes MUST explicitly specify `encoding="utf-8"`.
- Every cross-tier handoff MUST conform to `config/schemas/handoff_envelope.schema.json`.
- Every loop execution MUST append structured telemetry to `loops/metrics.jsonl`.
- Never fabricate test results, media renders, or QA passes.

## 5. Vision-Loop Trajectory Memory Mandate (`vision-trajectory-memory`)
- **Never Start From Zero:** Before generating or rendering any visual, query `python loops/vision_memory/trajectory_store.py recommend ...` (or read `storyboard.json` -> `vision_starting_preset`) to inherit proven parameters and avoid documented pitfalls.
- **Record Every Vision-Loop Iteration:** Log initial parameters, visual critiques, exact parameter deltas (`from` -> `to` + `reason`), anti-patterns, and approved golden presets via `loops/vision_memory/trajectory_store.py` so the studio compounds expertise without wasting API or render quota.

## 6. Studio visual direction and reference drops

- A reference drop is taste and research by default, not an implementation request or a backlog item. Use the [visual reference intake skill](.agents/skills/visual-reference-intake/SKILL.md) to capture what the founder responds to, where it would help, and what the repo can already reuse.
- For each planned shot, choose its main job: **explain**, **reveal**, or **set mood**. Apply the [studio visual playbook](knowledge/playbooks/studio_visual_reference_playbook.md); preserve each channel's identity and keep factual evidence readable.
- If a build is requested, reuse the existing visual trajectory, engine, and approved recipes before adding a new renderer or dependency. Use original or cleared assets, keep raw reference dumps private, and distinguish reviewed taste, unverified tests, and founder-approved recipes. The existing approval gates still apply.
