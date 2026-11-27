---
name: vision-trajectory-memory
description: Mandatory Retrieve -> Render -> Inspect -> Log Delta -> Promote memory loop for all visual generation and QA workflows so every iteration's parameters, vision-loop critiques, deltas, and approved golden presets are preserved across sessions.
---

# Vision Trajectory Memory (`vision-trajectory-memory`)

## Why This Exists
Never start a visual generation or render loop from zero and waste quota re-discovering the same fixes. Every visual that goes through inspection carries a **trajectory** (initial parameters -> visual critique -> exact parameter deltas -> approved golden preset & NEVER-DO anti-patterns). Learning **how we reached the final visual** lets future runs start directly from proven parameters.

## Mandatory 5-Step Discipline
1. **RETRIEVE first** before writing shaders, scene code, or image/video prompts:
   ```bash
   python loops/vision_memory/trajectory_store.py recommend --channel 04_finance_wealth --engine threejs_3d_animator_finance --aspect-ratio 9:16 --topic "your topic"
   ```
   Only a trajectory approved for the same channel, engine, and aspect ratio can supply a starting preset, parameter deltas, or settings-specific pitfalls. If none match, use the channel defaults. Leave a selector out to browse references for inspiration, not to copy settings.
   The production runner records `vision_starting_preset` in `storyboard.json`; some engines also include it in their specs. This lookup does not make every renderer apply the settings.
2. **START** logging Step 1 if running a custom visual or new visual type:
   ```bash
   python loops/vision_memory/trajectory_store.py start --id <trajectory_id> --title "<Title>" --channel <channel_id> --engine <engine> --visual-type <visual_type> --aspect-ratio 9:16 --goal "<Goal>" --params @step1_params.json --critique "<Initial observation>"
   ```
3. **RENDER & INSPECT** stills/contact sheets with `read_file` (never ship blind).
4. **LOG EVERY DELTA** whenever you adjust lighting, shaders, camera FOV/rail, safe zones, or timing:
   ```bash
   python loops/vision_memory/trajectory_store.py log-step --id <trajectory_id> --params @step2_params.json --critique "<What fixed what>" --verdict approved --deltas @deltas.json --anti-patterns @pitfalls.json --image pilots/contact_sheets/my_sheet.png
   ```
   `compute_parameter_diff` automatically diffs nested dot-notation keys against the previous step and merges your explicit `reason` strings.
5. **IMPORT REFERENCE IMAGES WITH HOW-TO-REACH DELTAS**:
   When the CEO supplies a final target image/reference, capture both the final visual AND the baseline->target parameter trajectory so agents know *how* to reproduce it:
   ```bash
   python loops/vision_memory/trajectory_store.py import-reference --id <id> --title "<Title>" --channel <channel> --engine <engine> --visual-type <type> --aspect-ratio 9:16 --goal "<Goal>" --final-image <path> --baseline-params @base.json --baseline-critique "<Why baseline falls short>" --target-params @golden.json --deltas @deltas.json --anti-patterns @pitfalls.json
   ```

## Audit Command
```bash
python loops/vision_memory/trajectory_store.py audit
```
