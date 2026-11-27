---
name: sprite-anchor-rig
description: >-
  Use this skill when building or animating the modular 2D AI Sprite Anchor for
  01_tech_lifestyle_news or B2B presenter videos—controlling interchangeable
  eyebrows, eyes, mouth visemes, nose, ears, and desk props (pen fidgeting,
  writing notes, throwing paper) composited over real footage, AI media, and
  code-generated overlays.
---

# Modular 2D AI Sprite Anchor & Hybrid B-Roll Rig

**Engine Module:** `loops/production_pipeline/engines/sprite_anchor_engine.py`  
**Rig Definition:** `channels/01_tech_lifestyle_news/anchor_rig/rig_manifest.json`

## 1. Modular Part Layers
The 2D sprite anchor separates facial expression and prop choreography into independent swappable layers:
- **Face & Head:** `head_angles` (`front`, `three_quarter_left`, `three_quarter_right`), `ears`, `nose`
- **Expressions:** `eyebrows` (`neutral`, `raised_curious`, `furrowed_skeptical`, `surprised`, `focused`), `eyes` (`open`, `half_blink`, `closed_blink`, `wide`, `glance_screen`), `mouth_visemes` (`closed`, `smile`, `smirk`, `open_a`, `open_e`, `open_o`, `gasp`)
- **Hands & Desk Props:** `idle_desk`, `pen_fidgeting`, `writing_notes`, `throwing_paper`, `pointing_broll`, `holding_phone`, `palms_up_explain`

## 2. Hybrid Stage Composition
Each beat pairs an anchor expression preset with one of three B-roll modes:
1. `real_footage` — authentic smartphone/desktop screen recordings or live camera clips.
2. `ai_generated` — `gemini-nano-banana-2.1` + `gemini-omni-1.2-flash` visual demonstrations.
3. `code_overlay` — deterministic Python/PIL programmatic diagrams, highlight badges, and comparison cards.

## 3. Generating Sprite Assets
Use `gemini_sprite_sheet_prompts` in `rig_manifest.json` with `gemini-nano-banana-2.1` (`-i` base reference chaining) to generate transparent PNG part layers, or use `sprite_anchor_engine.py` directly for instant Pillow procedural sprite previews and compositing.
