# Kesarganj roadmap: visuals, film studio, FPS

This is a reply to the Lane B handoff (2026-12-04). It is based on `main` at 79102d4 and is ranked by impact against effort. Everything keeps the style guide: warm key against slate-violet `#555686` shadow, no outlines, and a ceiling of 60 draws and 400k triangles on mobile.

## 0. Corrections to the handoff

| Handoff says | In the repo |
|---|---|
| `render_cinematic_mp4.py` is the capture tool | It does not exist. Offline capture is `roam/film-shoot.cjs` (frame-stepped, motion-blur sub-frames, sound mix). See `roam/FILM.md`. |
| Research docs live in `out/research/…` | `out/` is gitignored, so the Abyssal breakdown, the audit, `baseline.json` and `after.json` exist only on one machine. Commit the markdown findings under `docs/` (not the cloned repo, not renders). |
| The film studio needs DOF, rack focus, eased rigs, 1080p/4K and deterministic capture | These already exist: depth bokeh with lens profiles, `rack`, `focusSnap`, dolly/crane/track/orbit/handheld moves, an occlusion-aware camera solver, `--w/--h`, and a fixed-step clock. The real gaps are listed in section 2. |
| SwiftShader at about 11 fps is the FPS problem | SwiftShader is a CPU rasteriser. Its fps tracks per-pixel cost × pixel count and says nothing useful about a phone GPU. Use it only as a relative fragment-cost probe at a fixed resolution, and measure real fps on one mid-range Android phone and one integrated-GPU laptop. |
| The handoff includes a local Windows path | Keep machine-local paths out of commits (AGENTS.md). |

## 1. FPS first (quick wins, do today)

Fragment cost is the bottleneck: draws and triangles are already inside budget. Ranked:

1. **Quality tiers driven by live frame time.** Add `?q=low|mid|high|film`, then auto-step down when the p90 frame time over 2 s is above 18 ms and up when it is below 12 ms. Each tier sets these together:

   | Knob | low | mid | high | film |
   |---|---|---|---|---|
   | pixel ratio | 0.75 | 1.0 | min(dpr, 1.5) | 1.0 at target resolution |
   | triplanar octaves | 0 | 2 | 3 | 4 |
   | shadow filter | 4-tap dithered | PCF | PCFSoft | PCFSoft at 2048 |
   | post | 8-bit, no halation | 8-bit, bloom at ½ res | HDR | HDR + film grade |

   DRS (`?drs=`) already exists, so hang the tiers off the same controller.
2. **Triplanar from 12 taps to at most 4.**
   - Bake octaves A and B (macro and mid) into the static meshes' vertex colour or a world-XY lightmap once at load. Terrain is static, and the shading is world-space.
   - Keep one runtime octave, biplanar rather than triplanar: sample the 2 dominant axes, not 3.
   - Close range only: add the fine octave with stochastic single-axis selection, IGN-dithered and resolved by the existing grain.
   - Expected result: about 3× fewer taps on nearby ground, with the same look at diorama distance.
3. **Post pass from 17 taps to about 6 per pixel.**
   - Halation currently re-reads 8 full-resolution taps on every pixel, even when the tilt-shift radius is 0. Replace it with a ½ → ¼ → ⅛ downsample chain (13-tap Karis on the first level), then tent-upsample. That is the bloom item from section 3, and it is also cheaper.
   - Skip the tilt loop entirely in Explore view (`uTilt == 0`) with a separate shader define, not a branch.
4. **Shadows.**
   - The static-map refresh (`autoUpdate = false`) is right. Keep it.
   - Use `PCFShadowMap` at mid tier, and add a 4-tap Vogel disc rotated by IGN on the low tier.
   - Bake static contact shadow under trees and walls into the ground once. `bakeTreeContactWash` already does this for trees; extend it to walls.
5. **Replace runtime `tVol` with a bake on low and mid tiers.** Sample the 3D volume once per vertex at load into a vertex attribute for static meshes. Keep the per-pixel lookup only for characters and moving props, which need it, at high and film tiers.
6. **Characters.** Use `castBudget` count 4 on mid and 2 on low. Beyond 25 m, swap far residents to 1 skinned draw with frozen animation (an impostor or a pose-baked static mesh).

Done means: 60 fps on the reference phone at the mid tier in the turnoff, tapri, chowk and ghat shots, with 0 console errors, recorded in a committed `docs/` perf table.

## 2. Film studio (medium)

Film mode stays a separate path: `?film=` already switches scripts, cameras and grade. Add a hard split:

- **Film tier = offline only.** It should never run on phones. In film tier:
  - disable DRS
  - raise the shadow map to 2048–4096 and re-render shadows every frame
  - use full cast detail and the 4-octave triplanar
  - make the bloom pyramid and god rays (below) available
  - accept a 392-draw scene, since it is captured frame-stepped and not real time

  The roam tier never pays for any of this.
- **Gaps worth building, in order:**
  1. **Multi-actor blocking with the 16 stylized rigs.** Actors are currently driven by the farmer rig. Generalise the actor actions (`walk`, `look`, `idle`, `talk`) to any cast member by id, and make the `Talk` clip drive the face rig.
  2. **Dialogue lip-sync** from audio amplitude or phoneme timing in the script. `character-face-rig.mjs` already has mouth controls.
  3. **Look-at on all rigs**: head and eyes with eased limits. The farmer already has this; generalise it.
  4. **Per-shot light rig**: `sunAz`, `sunEl`, `fill` and `rim` as shot keys, plus `wind` gust curves per shot, hooked to the existing wind controller.
  5. **A shot list editor**: a JSON file next to `FILM_SCRIPTS`, so scripts are data, not code.
- **4K**: render tiles or 2× supersample at 1080p, then downscale in ffmpeg. SwiftShader at 4K is impractically slow without `--gpu`.

## 3. Visuals: next leap (ranked)

1. **Bloom pyramid (Karis, 5–6 levels).** It replaces the halation loop: better glow on plaster, brass, lanterns and fireflies, at lower cost. Do this together with FPS item 3.
2. **God rays, film and high tiers only.**
   - Half-resolution screen-space radial march from the sun position: 16 steps, IGN-dithered, occlusion from the depth buffer.
   - Then a depth-aware bilateral upsample.
   - Shafts through tree crowns and roof gaps at golden hour are the strongest single atmosphere upgrade.
   - Low tier: skip. Mid tier: 8 steps at quarter resolution.
3. **Caustics on the ghat steps and shallow riverbed.**
   - Project an animated caustic pattern (two scrolling Voronoi-like textures, min-combined) along the sun direction onto surfaces below the water plane.
   - Mask it by the existing baked river depth (strong in shallow water, fading with depth).
   - This adds no draws and is 1–2 taps.
4. **Contact AO.** Bake AO into vertex colour for static town meshes at export (Blender bake, or the existing `tVol` sampled per vertex). Faces where walls meet the ground, eaves and doorways get it for free at runtime.
5. **Hero separation.** Add a rim term on the character role keyed to the sun, scaled by shot backlight, plus a faint warm bounce from the ground colour under the actor. Both are cheap and go in the paper shader `character` branch.
6. **Clouds.** Add 6–10 painted cloud cards on a dome, slowly drifting, tinted by time of day, that cast soft moving shadows through a scrolling cloud-shadow texture multiplied into the sun term. This adds 1 draw.
7. **Storytelling props.** Use the existing Forma → Blender → GLB pipeline (`roam/tooling/props/`) and merge them per area into one draw: drying chillies, charpai, cow-dung cakes on walls, matka stacks, cycle, tulsi chaura and rangoli at doorways.

## 4. Order of work

1. **Today:** quality tiers and the frame-time controller (FPS 1), the post pass rewritten as a bloom pyramid (FPS 3 and visual 1), and the shadow tiers (FPS 4). Measure on real devices.
2. **Next:** bake triplanar A/B and `tVol` per vertex (FPS 2 and 5), caustics, contact AO, hero rim, clouds.
3. **Film:** split out the film tier, generalise actor control and look-at to the 16 rigs, Talk-driven face and lip-sync, per-shot light and wind keys, god rays in the film tier, and scripts as JSON.

Every step: verify on the real page (0 errors, before/after screenshots at a fixed camera), commit to `main`, and deploy gh-pages.
