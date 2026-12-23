# Multi-Agent Handoff Board

Shared coordination state for Antigravity (Gemini), Claude Code, and Codex CLI. Keep under 50 lines by editing in place.

## Roles & Lanes
- **Antigravity / Gemini:** Orchestration, visual QA, browser previews, Colab/Pages deploy, and Git sync.
- **Claude Code:** Kesarganj world bible, creative direction, Blender town-study pipeline, and sprite prompt packs.
- **Codex CLI:** Python factory runtime, schema/test hardening, and automated code review (`codex review`).

## Live release state (2026-12-20; branch heads checked 2026-12-23)
- **Live source:** `kesarganj/storybook-live`, runtime pin `bd9dc63665f9c852ad2f6463a6d2b13054e2a04e`. Start the next town art pass here, not from `main`.
- **Live artifact:** `gh-pages` commit `de413f2fb2a1795d3bb45dc89f3a0fdb3844838f`, [playtest](https://spacereact.github.io/autonomous-media-ecosystem/). Silk Cotton Spring / Lantern Hour, solid canopies by default, two-thumb input fixes and ferry-channel guard. Payload SHA-256 `8191e8a2e5a8cc6e054d041a422a1ee27703b313a17e0f1b0e310237259cf53c`; all 23 public chunks verified on Dec 20. Physical Android acceptance remains open.
- **Repack input:** original Pages `93b5b308ee0b64d134efdcc7bc95b248a2af0b45` and Studio source `860efe2ac19d2ec73efd5e91b582ce0e931e934f`. `roam/repack_live.py` expects this original tree and loader; manifest `base_source` is not the deployed patched-source SHA. For new modules/assets, extend the verified repack path explicitly. See [release recipe](runtime/kesarganj_town_study/roam/STORYBOOK_RELEASE.md). Preserve earlier chunk URLs for cached loaders.

## Historical sync state (2026-12-01; not the current release recipe)
- **Repo baseline:** Streamlined `main` synced with `kesarganj/playable-town`; removed legacy `runtime/kesarganj3d/`, `pages/`, and `runtime/kesarganj_rebuild/`, relocating canonical cast GLBs (`aarav`, `kabir`, `rhea`, `vikram`) to `assets/cast3d/`. Superseded remote branches were pruned at that time.
- **Kesarganj Playable Town (`runtime/kesarganj_town_study/`):**
  - Sculpted custom Blender 5.3 houses (`custom_houses.py`, `house_plan.py`), feathered roads, 360° distant mountain rings, grounded grass/wildflowers/boulders/flowering vines (`roam/turnoff_details.py`), and full-town RGBA decal/noise transitions (`roam/painted-edges.mjs`).
  - Three.js Monsoon Watercolor + HDR Bloom renderer (`roam/three-view.mjs`, `roam/temple-look.mjs`, `roam/lane-houses.mjs`) with painted cumulus sky, depth+luma wet-edge contours, and cold-press paper tooth.
  - Cross-platform Windows/POSIX build & verify: `python runtime/kesarganj_town_study/roam/build.py --out out/playable-town --pages-dir out/gh-pages-dist` (runs `verify.py`, 6 Blender stages, `pack.py --generated-materials --three`, all 6 Node checks, and outputs gzip-chunked `gh-pages` bundle).
  - Cloud GPU Compute: `runtime/kesarganj_town_study/roam/kesarganj_colab_gpu.ipynb` (Colab L4/A100 Blender Cycles OptiX + WebGL2 QA).
- **Kesarganj Studio (2026-12-06, Claude, branch `claude/kesarganj-studio`):** shot compiler, mocap transplant, village minds, auto camera, passes, WebCodecs recorder, phone camera, splat backdrops, voice/lip/VACE/prop-factory tooling. See `roam/FILM.md` → Studio. This was later the original input for the Dec 20 storybook deployment.
- **Episode & Media Factory:** `docs/world/episode_01_pehli_ghanti.md` preserved; shared media factory (`run_research.py`, `run_production.py`, `channels/`, `loops/`, `tests/`) active.

## Founder Gates Pending
- Instagram looks and handles (`docs/world/instagram_looks.md`), Kesarganj persona edits, paid Nano Banana sprite generation (`--dry-run` only), and `libflite`-enabled FFmpeg install for `run_production.py`.
