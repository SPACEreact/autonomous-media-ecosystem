---
name: anti-slop-visual-direction
description: >-
  Use this skill when designing B2B client video ads, tech/SaaS explainers, or
  finance data visuals to apply a free open-source doodle-to-motion workflow
  (Excalidraw, Rough.js, UI/UX Pro Max, Taste Skill, Magic UI, Huashu Motion)
  that eliminates generic AI visual slop.
---

# Anti-Slop Visual Direction & Doodle-to-Motion Workflow

Consolidates six MIT/open-source creative engineering tools (zero paid software) for `head_of_creative`, `visual_animation_director`, `scriptwriter`, and `head_of_b2b_sales`.

## Stage 1 — Concept Sketching (`Excalidraw` + `Rough.js`)
- **Upstream Repos:** `excalidraw/excalidraw`, `rough-stuff/rough`
- **When to Use:** `04_finance_wealth` compounding/liquidity visuals and `01_tech_lifestyle_news` system explanations.
- **Rule:** Draft structural diagrams with clear spatial hierarchy and hand-drawn clarity *before* animating in `gemini-omni-1.2-flash`. Avoid dense unreadable text walls; max 5–7 words per visual callout.

## Stage 2 — Design System & Anti-Slop Discipline (`UI/UX Pro Max` + `Taste Skill`)
- **Upstream Repos:** `nextlevelbuilder/ui-ux-pro-max-skill`, `Leonxlnx/taste-skill`
- **Checklist Before Storyboarding Any Tech or Client Ad:**
  1. **Industry Palette Lock:** Select 1 primary background, 1 neutral surface, and 1 high-contrast accent matching the vertical (e.g., deep navy + emerald for fintech; warm off-white + cobalt for productivity SaaS).
  2. **Typography Discipline:** Pair at most 2 fonts (display + crisp sans); enforce >= 4.5:1 contrast for on-screen captions and callouts.
  3. **Zero AI Slop:** Ban generic purple-cyan neon gradients, random floating glowing orbs, and cluttered symmetrical card grids.

## Stage 3 — UI Motion & Commercial Launch Films (`Magic UI` + `Huashu Motion`)
- **Upstream Repos:** `magicuidesign/magicui`, `alchaincyf/huashu-motion`
- **When to Use:** B2B client demo videos (`clients/<slug>/`) and `01_tech_lifestyle_news` SaaS reviews.
- **Execution Rules:**
  - Use kinetic UI reveal beats (problem state -> 1-tap interaction -> measurable outcome) instead of slow raw screen recordings.
  - Pair visual beats with custom `lyria-3.5` tempo-matched audio cues.
  - Support frame-level revision loops via `project.json` shot caching so only revised shots re-render.
