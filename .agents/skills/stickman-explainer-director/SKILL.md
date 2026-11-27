---
name: stickman-explainer-director
description: >-
  Use this skill when directing faceless explainer, whiteboard, or serialized
  narrative videos to enforce Director Mode treatment planning, 3-beat clip pacing,
  visual continuity locks, 3-view character sheets, and resumable shot caching
  on the Google Ultra stack.
---

# Stickman & Faceless Explainer Director

Adapts the open-source workflow patterns from [kaomei/stickman-video-director](https://github.com/kaomei/stickman-video-director) (MIT) onto our Google Ultra pipeline (`gemini-nano-banana-2.1` + `gemini-omni-1.2-flash` + `gemini-3.8-flash-tts` + `ffmpeg`).

## 1. Director Mode Gate (Plan Before Quota)
Never execute `--live` renders without first running `--dry-run` to inspect and approve:
1. `storyboard.json` — Scene treatments, narration timing, and 3-beat action breakdowns.
2. `continuity_lock` — Locked style preset, palette, line weight, character anchor, safe-zone framing, and negative constraints.
3. `project.json` — Resumable shot-caching manifest tracking every output asset (`planned`, `cached`, `rendered`).

## 2. Three-Beat Clip Pacing
Each 6–10s `gemini-omni-1.2-flash` clip must specify **3 timed beats** instead of a static prompt:
- **Beat 1 (0–33%):** Visual hook / framing entrance + immediate concept metaphor.
- **Beat 2 (33–66%):** Core transformation, contrast, or causal action.
- **Beat 3 (66–100%):** Payoff, visual resolution, and clean transition hold.

## 3. Visual Continuity Locks
Embed the same `continuity_lock` anchor across every scene prompt in a video:
- **Presets (`--style-preset`):**
  - `stickman_line_art`: Crisp minimalist ink-on-cream or chalk-on-charcoal stickman character, uniform 3px stroke weight, expressive gesture silhouette, zero photorealistic skin/3D clutter.
  - `rough_whiteboard`: Hand-drawn Excalidraw/Rough.js ink-sketch diagrams on warm paper, clean vector arrows, high-contrast callout highlights.
  - `saas_launch_film`: Clean kinetic UI cards, sharp geometric typography, anti-slop dark/light contrast.
  - `cinematic_storybook`: Painterly 35mm filmic lighting anchored to 3-view character sheets.
  - `sacred_luminous`: Serene traditional sacred art, warm temple lamp glow, slow dignified camera motion.
- **Safe-Zone Framing:** Keep focal action inside central 80% for `9:16` Shorts/Reels (avoiding bottom caption and right-side UI overlap).

## 4. 3-View Character Sheet Protocol
For serialized characters (`02_ai_storytelling` or recurring brand mascots), populate `front`, `side`, and `back` reference images in `character_sheets/*.json` and pass them via `-i` to `gemini-nano-banana-2.1` and `gemini-omni-1.2-flash`.
