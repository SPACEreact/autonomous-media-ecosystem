# Channel Style Guide — 01 Tech News & Lifestyle

## Render Engine: `sprite_anchor_hybrid`
1. **Anchor Persona (`anchor_rig/anchor_persona.md` & `anchor_rig/rig_manifest.json`):**
   - **Rhea (Mid-20s Female Anchor):** Ex-Big-Tech QA analyst running an independent desk broadcast.
   - **Signature 4-Beat Rhythm (~75% practical news / ~25% character beat):**
     `polished_anchor_read` (`pen_fidgeting` / `writing_notes`) -> occasional `broadcast_blunder` (wrong sticky note / hot mic) -> `unhinged_reality_expose` (`throwing_paper`, `side_eye`, `furrowed_skeptical`) -> `awkward_recovery` (`awkward_grin`, snap back to real fix).
   - Interchangeable facial parts (`eyebrows`, `eyes`, `mouth_visemes`, `nose`, `ears`) driven by narration timing and emotion beats.
2. **Hybrid Visual Stage (3 Layer Sources):**
   - **Real Footage:** Authentic device screen recordings or real-world lifestyle clips.
   - **AI Generated Media:** Keyframes (`gemini-nano-banana-2.1`) and motion (`gemini-omni-1.2-flash`).
   - **Code-Generated Visuals:** Programmatic UI cards, callouts, and kinetic highlight overlays rendered in Python (`PIL`) / HTML.

## Voice, Pacing & B2B CTA
- **Hook (0–3s):** Open with a concrete everyday problem solved by a new tech update (`curious_hook` or `skeptical_myth_bust`).
- **Voiceover:** `gemini-3.8-flash-tts` (clear, energetic conversational pace; voice `Kore` or `Puck`).
- **Trust & CTA:** Verify release notes and place trust-first B2B CTA in description + pinned comment.
