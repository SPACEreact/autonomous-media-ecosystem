# Multi-Agent Handoff Board

Shared coordination state for Antigravity (Gemini), Claude Code, and Codex CLI. Keep under 50 lines by editing in place.

## Roles & Lanes
- **Antigravity / Gemini:** Orchestration, visual QA, browser previews, inline UI decks, and Git sync.
- **Claude Code:** Kesarganj world bible, creative direction, sprite prompt packs, and visual look proofs.
- **Codex CLI:** Python factory runtime, schema/test hardening, and automated code review (`codex review`).

## Current Sync State (2026-11-28)
- **Repo baseline:** `main` fast-forwarded to `origin/main` (`cb07e85`). Root rules saved in `AGENTS.md`, `GEMINI.md`, and `CLAUDE.md`.
- **Claude updates in working tree:** Drafted `docs/world/world_bible.md` (Kesarganj shared town) and `docs/world/sprite_prompt_pack.md` (172 dry-run parts), vendored `sprite-stacking` MIT skill + `cliffside_study_stack` 30-slice proof (`out/cliffside-study-stack/`), and updated `channels/*/creator_persona.json`, `channels/*/visual_identity.json`, and `agents/channel_creators/*.md`.
- **Antigravity updates:** Created `GEMINI.md`, built interactive Kesarganj & line-art visualizers in brain artifacts, and added `scripts/agent_bridge.py` to connect `claude` and `codex` CLIs.

- **Claude, Kesarganj 3D (`runtime/kesarganj3d/`):** all corners built in `corners.js` with shots per corner; stills via `out/world/corners.sh`. Kabir rig legs fixed (`tools/slice_rig.py`). Sprite-stack voxel Kabir with IK walk, blinks, procedural visemes, despeckled carve and stamped pixel face (`voxel.js`, `tools/stack_character.py`); `tapri_open` uses it. Rhea, Vikram, Aarav carved (`tools/specs/*.json`) and placed in their corner shots; `lookdev_cast` lineup, townsfolk, `life.js` (wind, cloth, kites, birds, smoke), post bloom/god rays/AO. Assets in `out/assets/` (Polyfork CC BY 4.0 credits in its manifest).
- **Claude, trailer + roam:** 51.5 s no-text trailer cut (`shots/trailer/`, `tools/trailer_score.py` local raga score, `tools/cut_trailer.py`; output `out/world/trailer/kesarganj_trailer.mp4`). Free-roam `roam.html` (`node runtime/kesarganj3d/tools/serve.mjs 8791`): weather, night, ambience, colliders, batching (~60 fps on UHD 630), `decor.js` lived-in rooms and wall ads, `water.js` river. Voxel cast now face-culled (`voxmesh.js`). `stage.js` now shares `post.js`, `water.js`, `decor.js` with roam (A/B stills in `out/world/3d/ab/`); the cut trailer predates this, re-render to refresh.
- **Claude, roam quality pass:** look presets (Crisp default, HD, Pixel art), `detail.js` anti-repetition, `face.js` painted faces with eye tracking, `soundscape.js` proximity audio (9 Mixkit files approved and in `out/assets/audio/`, ~6 MB, synth fallback; N switches score), free camera, jump, zoom, settings panel. 42 to 60 fps on UHD 630 in the pane.
- **Claude, living town pass:** `horizon.js` (endless plain, villages, three ridges), `shrine.js` (original Shiva bust across the river, secret grove, causeway), `train.js` (line to the horizon, timetabled local, K cab ride), `nav.js` + `routine.js` (A* walkers with jobs, homes, tapri stories, gully cricket, vlogger streams, commuters), `ritual.js` (23:00 to 04:00 sadhus and ghosts at the dhuni). Roam ~46 fps. Rain uses a top-down roof height map (`weather.js` `makeRoofMap`, roam passes `renderer`): dry under roofs, awnings and trees, splashes land on the top surface.
- **Claude, live roam:** https://spacereact.github.io/autonomous-media-ecosystem/ served from the orphan `gh-pages` branch (site only, 61 MB). Rebuild with `node runtime/kesarganj3d/tools/build_pages.mjs out/pages/autonomous-media-ecosystem`, test with `node runtime/kesarganj3d/tools/serve.mjs 8799 out/pages`, then force-push a fresh one-commit `gh-pages`. Mixkit audio is excluded (licence); Polyfork CC BY credits in `credits.html`. AI Studio rebuild brief: `docs/world/kesarganj_google_ai_studio_rebuild.txt`.
- **Claude, Instagram looks:** proposal in `docs/world/instagram_looks.md`; mockups via `runtime/kesarganj3d/ig/igmock.mjs` into `out/ig_mockups/` (8 PNGs). Topics are samples pending research.

## Active Locks & Pending Gates
- **Lock:** Claude is iterating `runtime/kesarganj3d/*.js`. Tapri chalk menu "चाय 10/-" (another agent, `textures.js`) approved by founder 2026-11-28 as an in-world exception to `zero text`.
- **Uncommitted Claude edits:** `agents/channel_creators/*.md`, `channels/*/creator_persona.json`, `channels/*/visual_identity.json`, `docs/world/*`, `config/skill_registry.json`, `knowledge/visual_references/*`. Coordinate before editing.
- **Founder gates pending:** Instagram looks and handles (`docs/world/instagram_looks.md`), Kesarganj persona edits, paid Nano Banana sprite generation (`--dry-run` only), and `libflite`-enabled FFmpeg install for `run_production.py`.
