# Multi-Agent Handoff Board

Shared coordination state for Antigravity (Gemini), Claude Code, and Codex CLI. Keep under 50 lines by editing in place.

## Roles & Lanes
- **Antigravity / Gemini:** Orchestration, visual QA, browser previews, Colab/Pages deploy, and Git sync.
- **Claude Code:** Kesarganj world bible, creative direction, Blender town-study pipeline, and sprite prompt packs.
- **Codex CLI:** Python factory runtime, schema/test hardening, and automated code review (`codex review`).

## Current Sync State (2026-12-01)
- **Repo baseline:** Streamlined `main` synced with `kesarganj/playable-town`; removed legacy `runtime/kesarganj3d/`, `pages/`, and `runtime/kesarganj_rebuild/`, relocating canonical cast GLBs (`aarav`, `kabir`, `rhea`, `vikram`) to `assets/cast3d/`. Superseded remote branches pruned; only `main` and `gh-pages` remain.
- **Kesarganj Playable Town (`runtime/kesarganj_town_study/`):**
  - Sculpted custom Blender 5.3 houses (`custom_houses.py`, `house_plan.py`), feathered roads, 360° distant mountain rings, grounded grass/wildflowers/boulders/flowering vines (`roam/turnoff_details.py`), and full-town RGBA decal/noise transitions (`roam/painted-edges.mjs`).
  - Three.js Monsoon Watercolor + HDR Bloom renderer (`roam/three-view.mjs`, `roam/temple-look.mjs`, `roam/lane-houses.mjs`) with painted cumulus sky, depth+luma wet-edge contours, and cold-press paper tooth.
  - Cross-platform Windows/POSIX build & verify: `python runtime/kesarganj_town_study/roam/build.py --out out/playable-town --pages-dir out/gh-pages-dist` (runs `verify.py`, 6 Blender stages, `pack.py --generated-materials --three`, all 6 Node checks, and outputs gzip-chunked `gh-pages` bundle).
  - Cloud GPU Compute: `runtime/kesarganj_town_study/roam/kesarganj_colab_gpu.ipynb` (Colab L4/A100 Blender Cycles OptiX + WebGL2 QA).
- **Kesarganj Studio (2026-12-06, Claude, branch `claude/kesarganj-studio`):** shot compiler, mocap transplant, village minds, auto camera, passes, WebCodecs recorder, phone camera, splat backdrops, voice/lip/VACE/prop-factory tooling. See `roam/FILM.md` → Studio. Not deployed to gh-pages (founder gate).
- **Live Playtest:** `https://spacereact.github.io/autonomous-media-ecosystem/` (orphan 1-commit `gh-pages` branch, gzip-chunked self-extracting Three.js build).
- **Episode & Media Factory:** `docs/world/episode_01_pehli_ghanti.md` preserved; shared media factory (`run_research.py`, `run_production.py`, `channels/`, `loops/`, `tests/`) active.

## Founder Gates Pending
- Instagram looks and handles (`docs/world/instagram_looks.md`), Kesarganj persona edits, paid Nano Banana sprite generation (`--dry-run` only), and `libflite`-enabled FFmpeg install for `run_production.py`.
