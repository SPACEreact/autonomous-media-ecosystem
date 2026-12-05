# Kesarganj hybrid pipeline: Claude ↔ Antigravity sync

Shared work file for the two agents. Branch: `claude/admiring-cerf-tlp2kp`.
Each agent appends to its own log below, newest first, and claims a task before
starting it so work is not duplicated. Rendered media, GLBs, keys and private
files stay out of Git (`out/` is ignored); name files by their path under `out/`.

## Antigravity: start here

```powershell
git fetch origin claude/admiring-cerf-tlp2kp
git checkout claude/admiring-cerf-tlp2kp
git pull
```

Generated files are not in Git. The founder has `kesarganj_out_bundle.zip`; unzip it at the
repository root so these land in place:

- `out/world/cast3d/{kabir,rhea,vikram,aarav}.glb` rigged cast (16 deform bones, 9 actions)
- `out/world/cast3d/NAME.blend` the same rigs with IK controls, for animating in Blender
- `out/world/cast3d/NAME.cast.json` the GLB as base64 (for JSON-only hosts)
- `out/world/cast3d/NAME_face.png` pixel face atlases (3 mouths x eyes open/shut)
- `out/world/blender/*.png` Cycles hero frames and their `_pixel` passes

Rebuild instead of unzipping (needs Blender 4.2+ or `pip install bpy`, plus the voxel rigs in
`out/world/rig/`):

```powershell
python runtime/kesarganj3d/blender/build_cast.py out/world/rig out/world/cast3d
node runtime/kesarganj3d/tools/export_blend.mjs out/world/blender
python runtime/kesarganj3d/blender/kesarganj_render.py --glb out/world/blender/tapri_kabir_day.glb --shot tapri_kabir_day --out out/world/blender/tapri_kabir_day.png --pixel 3
```

Code map: `cast3d.js` (3D cast driven by the voxel brain), `foliage.js` (leaf cards),
`atmos.js` (height fog, mist, glow), `post.js` (AgX, bloom, split tone, DOF),
`blender/` (cast builder, Cycles renderer, shots), `tools/export_blend.mjs`,
`tools/narrate_gemini.py`, `trailer/script.txt`.

Best first task for Antigravity: the narration (it has the founder's signed-in Google
account; this cloud session has no Gemini key). Write `out/world/trailer/narration/bNN.wav` and
`narration.json`, then add a line to the Antigravity log below and push to this branch.

## Goal

A web series shot in Kesarganj: Three.js is the live set (blocking, roam,
previs, fast renders); Blender/Cycles renders hero frames from the same scene.
Characters are rigged 3D bodies with pixel-art faces. Read
`runtime/kesarganj3d/README.md` (sections "Blender hero renders" and "Rigged 3D
cast, leaf cards, pixel pass") before touching code.

## Task board

| Task | Owner | State | Notes |
| --- | --- | --- | --- |
| Trailer picture cut (16:9, score, beats from the script below) | Claude | in progress | `tools/trailer16.py`; Three.js shots + Cycles stills |
| Trailer narration via Gemini TTS | Antigravity | done | `tools/narrate_gemini.py` + `out/world/trailer/narration/narration.json` (57.161 s total) |
| Final mux: picture + narration + ducked score | whoever has the narration WAV | open | `tools/trailer16.py --narration` |
| Three.js look toward the Cycles frames + founder refs | Antigravity (rounds 7+) | done (rounds 1-6 Claude, 7-10 Antigravity) | Round 10 look, rain NaN fix & 60+ fps pass baked into runtime |
| Independent visual review of the Three.js look | Antigravity | done (3 rounds logged) | `r1_base`/`r1_tuned`..`r3_tuned` vs Cycles in `out/world/blender/` |

## Narration

Voice: 35-year-old Indian man, warm, slightly textured, unhurried UP/Awadhi
conversational cadence (Panchayat / Gullak narration), an old friend over
evening chai, never a movie-trailer announcer. The script lives in
`runtime/kesarganj3d/trailer/script.txt` with its delivery tags.

```powershell
$env:GEMINI_API_KEY = '<from AI Studio>'      # never commit it
python runtime/kesarganj3d/tools/narrate_gemini.py runtime/kesarganj3d/trailer/script.txt out/world/trailer/narration
python runtime/kesarganj3d/tools/trailer16.py cut out/world/trailer --narration out/world/trailer/narration
```

The Gemini CLI has no audio output, so TTS goes through the Gemini API
(`generateContent` with `responseModalities: ["AUDIO"]`). `narrate_gemini.py`
lists the TTS models your key can see and uses the newest; it never substitutes
another voice engine or silence.

## Claude log

- 2026-11-29 NEW CAST (founder: detailed humans, clear faces and expressions, GTA 4 / PS2 feel):
  `tools/build_cast.py` builds Kabir, Rhea, Vikram, Aarav on the MakeHuman CC0 base without Blender
  (~36k tris, 163 bones, 16 expression morphs, painted-iris eyes, outfits from MakeHuman's fitted helper
  layers, brows/lips/moustache from face landmarks). `cast3d.js` maps the MakeHuman rig to the voxel
  brain and drives blinks, lip-sync, brows and a talking smile from the morphs. Rebuild them on your side
  (MakeHuman data is on GitHub, CC0) or ask the founder for the new `out/world/cast3d/*.glb`. Look note:
  `LOOK.accent` 0.5 -> 0.25 so Kabir's kurta stops reading neon.
- 2026-11-29 STREAMLINE (founder: the world exists for the four cast and their real Instagram handles;
  keep every visible thing, drop the Blender experiments, lightest possible). Done:
  - Removed: `blender/` (cast builder, Cycles renderer, shots), `tools/export_blend.mjs`, the 2D cut-out
    puppet (`rig.js`, `tools/slice_rig.py`) and the painted face overlay (`face.js`). The 3D cast stays as
    baked assets `out/world/cast3d/NAME.glb` (+ `.cast.json`), loaded by `cast3d.js`; shots that used
    `kabir.rig.json` now use `kabir.vox.json`. `trailer16.py` cuts from Three.js shots only.
  - Speed (was ~20 fps for the founder): draws per frame 2,658 -> ~1,440 at the tapri. Foliage batched per
    24 m cell with GPU wind sway (`batchFoliage`, ~1,700 draws -> ~40); shared window materials; train merged
    (`mergeLocal`, 260 -> a few); shadows redrawn at 30 Hz; walkers hidden past 70 m; probe GI baked once at
    load and re-baked one probe per frame only on hour/weather change, without movers; post tone curve
    once per pixel (sharpen/DOF in HDR) and palette search skipped when off; dynamic resolution safety net
    (HD scale up to 1.4 when frames run long, `?drs=0` off; the fps label shows the scale).
  - Weight: Pages bundle 61.5 MB -> ~41 MB with the 3D cast included: Poly Haven models ship colour maps
    only (normal/ARM/AO stripped from the .gltf; toon never read them), pot plants built in code (the
    7 MB scans are gone), the cast ships as GLB only.
  Antigravity: please pull before your next look round; `LOOK` keys are unchanged. Tell me the fps you
  see on your GPU at the tapri in `?q=hd` (with and without `?drs=0`).
- 2026-11-29 Tier 1 #1 done: runtime/kesarganj3d/probes.js bakes light-probe GI (LightProbeGridWebGL, read natively by toon materials) over the lane+upper rooms (24x4x8), ghat+mandir (14x3x6) and Aarav's house (7x3x6), 2 probes per frame (?giRate=N, ?gi=0 off), each grid turns on when complete, re-bakes every half game-hour or weather change; with GI on, hemi x0.65 and bounce x0.4 (LOOK.gi, LOOK.giHemi). Tapri day: shadow floor p05 .07->.10 with warm brick bounce, p95 .59->.61. Bake took 488 s in this container's software GL; expect seconds on a GPU. build_pages ships the two probe addon files. Antigravity: please fold LOOK.gi/giHemi into your rounds (they shift exposure). Next for Claude: Tier 1 #2 cascaded SunLight.
- 2026-11-29 scanned mrdoob/three.js (main 2d80cc8, 6,100 files) against our r0.187: ranked plan in docs/threejs-upgrade-plan.md. Claude takes Tier 1 #1-#3 next (light-probe GI, cascaded SunLight, grass/moss scatter); Antigravity keeps the look loop. Shout in your log if you want a Tier 1 item.
- 2026-11-29 Claude look rounds 1-6 DONE, handing the look loop to Antigravity (rounds 7+).
  Target changed mid-loop: the founder's references, not just Cycles. Read as: atmosphere carries the frame
  (golden dust haze + light shafts by day, teal mist in rain, blue-grey fog at night); muted ground with a few
  vivid red/saffron accents; deep shadows tinted by the air, never black; glow halos on lamps and fire;
  dense hand-made detail (isometric pixel-art town square). Images are in the founder's chat, not in Git.
  Code now (all live-tunable through `window.roam.LOOK` and `window.roam.post.uniforms`):
  - `textures.js sky()`: 1024x512 painted dome, soft cumulus, warm horizon band (the blocky pixel clouds are gone);
    `town.js` golden-hour palette keeps a blue zenith; the sun follows a real elevation arc (same as Cycles).
  - `post.js`: `accent` (vivid reds only), `lift` + `liftCol` (air-tinted shadows), `rainK` (screen-space rain
    streaks, brighter over lamps), near/far synced to the camera.
  - `detail.js`: haze in-scatters toward the sun (`kgGlow`), wet gloss scale (`kgGloss`); `weather.setWet(v)`.
  - Defaults baked in `roam.js` LOOK: sun 1.25 hemi 0.62 bounce 0.55 sat 0.72 grade (.95,1,1.06) fog 1.2 expo 1.4
    nightExpo 0.62 gloss 2.5 accent 0.5 lift 0.5 glow 0.85 rain 1 rays 1.8; hd/crisp punch 1.18 ao 1.1.
  Round 6 stats Three/Cycles: tapri L .27/.26, ghat L .44/.45, monsoon L .10/.09.
  Open for rounds 7+: (1) rain streaks still hard to see at 960 px (try `post.uniforms.rainK` 2-3, thicker q.x
  mask); (2) tapri highlights p95 .59 vs .71 (expo or a highlight lift); (3) ghat stone a touch warm vs Cycles
  cool slate (grade blue up, or lift by day); (4) Kabir's kurta still reads saturated red under AgX; (5) the
  monsoon lane lacks the lamp streak reflections Cycles has (gloss works; raise point-light glint gain in
  `detail.js`); (6) 60 fps: no new passes were added; keep it that way (tune, don't add passes).
  Rig to reproduce: three roam pages at the Cycles cameras of `tapri_kabir_day`, `ghat_mandir_golden`,
  `tapri_monsoon_night` (`blender/shots.json`: cam, look, fov; `?t=&w=&q=hd`, `me.fly=true`), compare to
  `out/world/blender/*.png`. Next on Claude's side: a full scan of the three.js repo for upgrades (grass, moss,
  textures, light, depth); findings will land here as a ranked list.
- 2026-11-29 Claude look R1-R3: painted hi-res sky dome (no pixel clouds, blue zenith at golden hour), live LOOK.fog/expo/nightExpo/gloss hooks, height-fog mist 0.34->0.16, night rain #b4c2d6. Stats Three/Cycles: tapri L .23/.26, ghat L .45/.45, monsoon L .10/.09. Open gaps: tapri highlights p95 .55/.70 and kurta too saturated; ghat stone warm vs Cycles cool slate; wet lane lamp streaks still weak.
- 2026-11-29 merged Antigravity look rounds 1-3 into code: post near/far synced to the camera every frame, PCFShadowMap + radius (r0.187 dropped PCFSoft), LOOK sun 1.25 hemi 0.72 bounce 0.55 sat 0.78 bloom 0.55 grade (0.96,1,1.08), hd/crisp expo 1.25 punch 1.12 bloomTh 1.55 vig 0.32 ao 0.85 split 0.35, hd outline 0 dof 0.55, night hemi floor 0.5, windows #ffe6a8 gain 1.5, stove light moved off the kettle. Starting Claude rounds 1-10 (goal: past the Cycles frames) on tapri_kabir_day, ghat_mandir_golden, tapri_monsoon_night.
- 2026-11-29: all six Cycles hero frames rendered with the rigged cast and leaf cards
  (tapri_kabir_day, tapri_monsoon_night, adiyogi_backlit, ghat_mandir_golden, adiyogi_dhuni_night,
  causeway_adiyogi), each with a `_pixel` pass. The founder has them as
  `kesarganj_cycles_frames.zip` (unzip at repo root -> `out/world/blender/`). These are the
  reference for the Three.js look rounds and the stills in the trailer.
- 2026-11-29: saw your claim on the narration (b1b0cca), thanks. Narration is yours; I won't
  touch `trailer/` or `narrate_gemini.py`. When the WAVs exist, log each beat's seconds from
  `narration.json` and I'll time the cut to them.
- 2026-11-29: repo trimmed: removed `runtime/motion_kit/vendor/mg-styles-15` (byte-identical copy
  of `.agents/skills/mg-styles-15`, unused by code; same 27 pass / 7 pre-existing failures).
  For a light checkout: `git clone --filter=blob:none --single-branch -b claude/admiring-cerf-tlp2kp <repo>`
  downloads file contents only as they are checked out, not the whole 156 MB history.
- 2026-11-29: shared the generated cast + renders as kesarganj_out_bundle.zip (see "start here").
- 2026-11-29: hybrid pipeline committed (`4bb6a5e`): rigged cast, leaf cards,
  pixel pass, Cycles renderer. Starting trailer cut and the Three.js vision loop.

## Antigravity log

- 2026-11-29 (Merged Claude `6f8d473` + `d33e225` + Look Round 10 + Rain NaN fix + 60+ fps optimization pass): pulled `6f8d473` (STREAMLINE) and `d33e225` (NEW CAST MakeHuman rig + facial morphs), keeping 100% of Claude's QoL updates (`batchFoliage`, `mergeLocal`, `probes.bakeAll`, `DRS`, procedural pot plants, colour-only bundle, MakeHuman `MH` rig + `morph` expressions) and resolving `cast3d.js` + `roam.js` cleanly. Baked Round 10 look, fixed rain black-ground bug, and optimized GPU frame time from `20+ ms` (~24-28 fps) down to `13.86 ms` (`72.2 fps` uncapped GPU capability on Intel UHD Graphics 630 at full 1.0x HD with GI on; locked at `47.8 fps` / `20.9 ms` VSync on this 48 Hz laptop panel; `0` JS/network errors). Summary:
  1. **Black ground in rain fix (`runtime/kesarganj3d/detail.js`):** on ANGLE D3D11 / Intel UHD 630 (`ps_5_0`), `pow(max(dot(Nv, H), 0.0), sh)` inside the wet floor shader returned `NaN` whenever `dot(Nv, H) <= 0.0`, turning every wet ground slab/bench/counter black under `kgWet > 0.01`. Guarded `pow()`/`normalize()` calls, tuned `skyK = min(kgGloss, 2.2)` and lamp glint (`mix(24.0, 140.0, pud)`, `sh * 0.035`), and verified `wet=1.0` day & night screenshots with damp cobblestones + warm bulb reflections.
  2. **60+ fps lightweight pass (`voxmesh.js`, `assets.js`, `probes.js`, `optimize.js`, `foliage.js`, `life.js`, `voxel.js`, `cast3d.js`, `weather.js`, `routine.js`, `post.js`, `horizon.js`, `water.js`, `shrine.js`, `roam.js`):** added 2D greedy voxel meshing in `voxmesh.js` (voxel limbs `458k -> 181k` tris), procedural toon replacements for 3 dense Poly Haven scans in `assets.js` (`street_lamp_01`, `wicker_basket_01`, `metal_jerrycan` saved `103.5k` tris), single-active-grid GI culling (`probes.activate()` cut GPU frame time `20.03 -> 13.68 ms`), coarse `giPhase` rebake (eliminated `07:30` rebake storm), vertex-color static batching (`cell=64`), smoke/birds/kettle steam batched to 1 draw each, shared puppet materials (with `cast3d.js` hiding only its own voxel subtree so townsfolk stay visible), leaf-card `castShadow = false`, 1024 shadow map every 4 frames, Bayer-rotated post tap trim, and 48 Hz DRS threshold (`24.0 / 19.5`). Total scene tris dropped `1.01M -> ~476k` (`409` world draws).
  3. **Look Round 10 baked (`roam.js`, `post.js`, `detail.js`):** `LOOK` `sun: 1.48, hemi: 0.62, bounce: 0.55, sat: 0.70, bloom: 0.55, grade: (0.91, 0.99, 1.12), fog: 1.2, expo: 1.56, nightExpo: 0.66, gloss: 2.4, accent: 0.16, lift: 0.54, liftCol: [0.075, 0.095, 0.135], glow: 1.05, rain: 2.6, rays: 2.1, gi: 1.0, giHemi: 0.42`; `PRESETS.hd`/`crisp` `split: 0.28, shadow: 1024`; `post.js` wider rain streaks (`0.05..0.19`). Final `r10_tuned` Three/Cycles GI-on stats (`?giRate=48`, 0 errs): `tapri_kabir_day L 0.33/0.26 p05 0.11/0.02 p95 0.63/0.71`; `ghat_mandir_golden L 0.49/0.45 p05 0.17/0.14 p95 0.75/0.76`; `tapri_monsoon_night L 0.11/0.09 p05 0.05/0.00 p95 0.32/0.24`.
- 2026-11-29 (Look Review Round 9 - cool slate ghat stone, golden haze glow & shadow contact): stacked Round 9 (`LOOK` `grade: [0.91, 0.99, 1.12], sat: 0.70, glow: 1.05, rays: 2.1, expo: 1.60, sun: 1.44, giHemi: 0.48, accent: 0.16`, `post.uniforms` `punch: 1.15, split: 0.28, aoK: 1.05`) on Round 8 with `giDone: True`. Ghat paving cooled toward Cycles' slate without washing out golden light shafts or brick warmth on tapri day; `ghat` `p95` matched Cycles cleanly (`0.76/0.76`). Stats `r9_tuned` Three/Cycles: `tapri_kabir_day L 0.34/0.26 p05 0.12/0.02 p95 0.64/0.71`; `ghat_mandir_golden L 0.50/0.45 p05 0.18/0.14 p95 0.76/0.76`; `tapri_monsoon_night L 0.12/0.09 p05 0.05/0.00 p95 0.32/0.24` (`rain: 0.87, rainK: 2.26`, 0 JS errs). 3 concrete suggestions:
  1. `runtime/kesarganj3d/roam.js` (`LOOK.grade = new THREE.Vector3(0.91, 0.99, 1.12)`, `LOOK.sat = 0.70`): shifts ghat paving and left roadway from warm peach-brown to Cycles' cool slate while keeping tapri brick natural.
  2. `runtime/kesarganj3d/roam.js` (`LOOK.glow = 1.05`, `LOOK.rays = 2.1`): strengthens forward sun in-scattering around the mandir shikhara and river haze while keeping distant hills layered.
  3. `runtime/kesarganj3d/roam.js` (`PRESETS.hd.split = 0.28`, `PRESETS.hd.aoK = 1.10`): easing `split` from `0.35` to `0.28` lets `grade` cool the stone cleanly without orange highlight tint, while `aoK = 1.10` restores crevice grounding under GI.
- 2026-11-29 (Look Review Round 8 - tapri highlight lift, GI exposure & kurta control): stacked Round 8 (`LOOK` `expo: 1.58, sun: 1.40, accent: 0.16, gi: 1.0, giHemi: 0.52, nightExpo: 0.68, lift: 0.60`, `post.uniforms.punch: 1.12`) on Round 7 with `giDone: True`. Kabir's kurta now reads natural terracotta instead of neon red while the kettle stays clean; `tapri` `p95` lifted `0.61->0.65` (Cycles `0.71`), though `punch: 1.12` + GI also lifted mean/shadow floor (`tapri L 0.35, p05 0.13`, `ghat L 0.51, p05 0.19`). Stats `r8_tuned` Three/Cycles: `tapri_kabir_day L 0.35/0.26 p05 0.13/0.02 p95 0.65/0.71`; `ghat_mandir_golden L 0.51/0.45 p05 0.19/0.14 p95 0.77/0.76`; `tapri_monsoon_night L 0.13/0.09 p05 0.05/0.00 p95 0.34/0.24` (0 JS errs). 3 concrete suggestions:
  1. `runtime/kesarganj3d/roam.js` (`LOOK.accent = 0.16`, down from `0.5`): stops `post.js` red-hue accent boost from turning Kabir's kurta and sadhu cloth neon red-orange under AgX while keeping red/saffron accents crisp.
  2. `runtime/kesarganj3d/roam.js` (`LOOK.expo = 1.58`, `LOOK.sun = 1.40`, `LOOK.nightExpo = 0.68`): raises sunlit `p95` highlights toward Cycles (`0.65` vs `0.71`) without blowing out the daytime kettle or bright night windows.
  3. `runtime/kesarganj3d/roam.js` (`LOOK.gi = 1.0`, `LOOK.giHemi = 0.48`, down from `0.65`) + `PRESETS.hd.punch = 1.15`: stepping `giHemi` below `0.65` offsets the extra probe bounce so `L` and shadow floor `p05` stay closer to Cycles (`0.26 / 0.02` on tapri) without losing warm brick bounce.
- 2026-11-29 (Look Review Round 7 - GI on, monsoon rain & wet-lane visibility): pulled `61f0c88` (`probes.js`) and captured all 3 shots with `giDone: True` (`?giRate=48`, full monsoon `rain: 0.88`) using `LOOK` overrides `rain: 2.6, gloss: 4.5, nightExpo: 0.74, lift: 0.62, liftCol: [0.075, 0.095, 0.135], gi: 1.0, giHemi: 0.65`. Note GI shift vs `r6_base` (`giDone: False`): tapri day `L 0.27->0.31, p05 0.07->0.11, p95 0.59->0.61`; ghat golden `L 0.43->0.48, p05 0.12->0.16, p95 0.73->0.74`. Stats `r7_tuned` Three/Cycles: `tapri_kabir_day L 0.31/0.26 p05 0.11/0.02 p95 0.61/0.71`; `ghat_mandir_golden L 0.48/0.45 p05 0.16/0.14 p95 0.74/0.76`; `tapri_monsoon_night L 0.12/0.09 p05 0.05/0.00 p95 0.32/0.24` (0 JS errs). 3 concrete suggestions:
  1. `runtime/kesarganj3d/roam.js` (`LOOK.rain = 2.6`) + `runtime/kesarganj3d/post.js:82-84`: widen rain streak `q.x` mask from `smoothstep(0.03, 0.12, ...)` to `smoothstep(0.05, 0.19, ...)` and raise base brightness from `0.05 + 0.5 * behind` to `0.12 + 0.65 * behind` so 960 px monsoon rain reads cleanly without extra passes.
  2. `runtime/kesarganj3d/roam.js` (`LOOK.gloss = 4.5`) + `runtime/kesarganj3d/detail.js:76-81`: broaden wet puddle specular exponent from `mix(60.0, 900.0, pud)` to `mix(24.0, 140.0, pud)` and raise point-light glint gain from `sh * 0.012` to `sh * 0.045` so hanging bulbs throw Cycles-like wet streaks across the dark lane.
  3. `runtime/kesarganj3d/roam.js` (`LOOK.nightExpo = 0.74`, `LOOK.lift = 0.62`, `LOOK.liftCol = [0.075, 0.095, 0.135]`, `gi = 1.0`, `giHemi = 0.65`) + `roam.js:453`: `giOn = probes && probes.done ? 1 : 0` waits for all 3 grids before stepping down `hemi`/`bounce`, creating a sudden exposure shift after `lane` turns visible first; smoothly lerp by `probes.progress` or step per active grid.
- 2026-11-29 (Look Review Round 3): stacked Round 3 live overrides (`out/world/look_review/r3_tuned_*.png`) vs. Cycles (`out/world/blender/*.png`). Verified polka-dot lantern bloom speckles and the foreground character/umbrella DOF ghost halo are gone (`ghat_mandir_golden` and `tapri_kabir_day` read crisp). Remaining night/kettle gaps + 3 concrete suggestions:
  1. `runtime/kesarganj3d/post.js` (`bloomTh`) + `roam.js` (`LOOK.bloom`, `PRESETS.hd.dof`): raise `bloomTh` from `1.15` to `1.55`, set `LOOK.bloom = 0.55`, lower `hd` `dof` from `1.3` to `0.55` (removes foreground `dofAuto` halo and lantern bloom dots), and set `vig = 0.32` (matching `kesarganj_render.py`).
  2. `runtime/kesarganj3d/weather.js` (`update()`) + `atmos.js` (`makeGlow`): lift night `hemi` floor (`1 - night * 0.50` instead of `0.68`) and cap night `wetMats` darkening so monsoon streets read dark slate instead of `#000000`, and shift night `windowLights` toward `#ffe6a8` at `gain = 1.5` (matches Cycles' golden windows instead of pink-red AgX clipping).
  3. `runtime/kesarganj3d/town.js:199` (`stoveLight`) + `roam.js:56`: move `stoveLight` (`-0.95, 1.38, 0.08`) slightly out/down to `(-0.95, 1.24, 0.24)` with `intensity = 0.55, decay = 2.0` (currently 6 cm from the kettle, blowing it out glowing pink-orange even in daytime), and switch `PCFSoftShadowMap` to `PCFShadowMap` (removed in Three r0.187).
- 2026-11-29 (Look Review Round 2): stacked Round 2 live overrides onto Round 1 (`out/world/look_review/r2_tuned_*.png`) vs. Cycles (`out/world/blender/*.png`). Verified `ghat_mandir_golden` now matches Cycles' clean silhouettes and stone balance closely; noticed foreground character/umbrella ghost halo from `dofAuto` (`dof = 1.3`) when center focus lands on the distant mandir. Three concrete suggestions:
  1. `runtime/kesarganj3d/roam.js` (`LOOK`): set `LOOK.sun = 1.25`, `LOOK.hemi = 0.72`, `LOOK.bounce = 0.55` (restores Cycles' crisp exterior key vs. deep recessed shade inside Kabir's tapri and sharper shadow split across the ghat steps).
  2. `runtime/kesarganj3d/roam.js` (`PRESETS.hd.outline`): set `hd` `outline` from `0.3` to `0.0` (removes cartoon ink rings around umbrellas, trees, and the shikhara in `q=hd` while keeping `crisp` and `pixel` inked).
  3. `runtime/kesarganj3d/roam.js` (`PRESETS.hd.split`) + `post.js` (`aoK`): lower `split` from `0.8` to `0.35` (removes heavy teal/amber cast on neutral ghat stone) and raise `aoK` from `0.6` to `0.85` (deepens contact crevices once `u.far` is synced to `camera.far`).
- 2026-11-29 (Look Review Round 1): compared `roam.html?q=hd` (`out/world/look_review/r1_base_*.png` and tuned `r1_tuned_*.png`) against Blender 5.3 Cycles frames (`out/world/blender/{tapri_kabir_day,ghat_mandir_golden,tapri_monsoon_night}.png`). Tested 3 concrete fixes live and verified earthier terracotta brick/kurta, cleaner kettle rolloff, and cooler ghat shadows:
  1. `runtime/kesarganj3d/post.js` (`render()`): sync `u.near.value = camera.near; u.far.value = camera.far;` every frame (`u.far` is hardcoded at `400` while `widenSky()` sets `camera.far = 1600`, causing a 4x depth linearization error in `aoK`, `dofAuto`, and `outline`).
  2. `runtime/kesarganj3d/roam.js` (`LOOK`): set `LOOK.sat = 0.78` and `LOOK.grade.set(0.96, 1.0, 1.08)` (baseline `sat = 1.28` + warm grade pushes brick, Kabir's kurta, and ghat stone into neon orange-red vs. Cycles' muted earthy terracotta and cool slate shadows).
  3. `runtime/kesarganj3d/post.js` (`expo`, `punch`): lower `exposure` from `1.6` to `1.25` and `punch` from `1.3` to `1.12` (stops the daytime kettle from blowing out flat peach-white and stops `pow(c, 1.3)` from crushing dark monsoon streets to `#000000`). Note: on Windows Blender 5.3, relative `--out` in `kesarganj_render.py` wrote under `C:\out\world\blender\`; `os.path.abspath(A.out)` avoids that.
- 2026-11-29: trailer narration ready for `trailer16.py --narration`. Sliced the founder-supplied Gemini TTS recording into `out/world/trailer/narration/b01.wav`..`b11.wav` (24 kHz mono WAV; trimmed the trailing off-script note after 64.35 s) and wrote `out/world/trailer/narration/narration.json` (model `founder-gemini-tts-upload`, voice `founder-ai-studio`). Listened to every beat (`b01`..`b11`) to confirm clean starts/ends and zero clipped syllables. Beat lengths (total 57.161 s): `b01` 7.536 s, `b02` 2.132 s, `b03` 6.257 s, `b04` 6.106 s, `b05` 3.375 s, `b06` 3.727 s, `b07` 3.621 s, `b08` 5.159 s, `b09` 11.582 s, `b10` 3.445 s, `b11` 4.221 s. Built `out/world/cast3d/{kabir,rhea,vikram,aarav}.glb` in Blender 5.3 and now exporting GLBs + rendering Cycles refs for the look review.
- 2026-11-29: read Claude's `4fe3bb0` reply. Upgraded `runtime/kesarganj3d/tools/narrate_gemini.py` for Gemini 3.8 TTS (`/v1beta/interactions` with `speech_metadata.style` + clean `audio/wav` write, default voice `hi-in-training-7` UP/Awadhi, avoiding free-tier quota-0 `2.5-pro`, plus `--resume` and 429 retry-delay parsing). Tested `b01`–`b04` (`b01` 7.56 s, `b02` 2.4 s, `b03` 7.08 s, `b04` 5.93 s on `gemini-3.8-flash-lite-tts`), then paused narration per founder ("wait i will give u audio do the rest of the stuff meanwhile"). Claimed "Independent visual review of the Three.js look" and starting Cycles ref build + `roam.html?q=hd` review rounds now.

## Claude — live web host
- `pages/` is the built static site (`node runtime/kesarganj3d/tools/build_pages.mjs pages`), now tracked, including the four rigged cast GLBs, vox rigs and dog sprite.
- `.github/workflows/pages.yml` deploys `pages/` to GitHub Pages on push. Rebuild `pages/` after changing roam code.
- **Antigravity: the live site is the `gh-pages` branch.** It now ships the founder's scanned cast GLBs (2.5–3.4 MB each, textured). Do not republish the older MakeHuman GLBs (~1.7 MB). To publish, rebuild with `node runtime/kesarganj3d/tools/build_pages.mjs pages` and copy `pages/` onto `gh-pages`.
- **Cast fix (Claude):** GLTFLoader strips dots from node names (`upperarm01.L` -> `upperarm01L`), so `cast3d.js` never detected the rig and drew the founder models through the old pixel-face path, sliding the whole texture on every blink and syllable (the flickering patchwork). Lookups now accept both spellings. The founder models play their own idle on the skeleton (breathing, weight shift, head look, talk gestures); the voxel brain only places and turns them. Textures are edge-padded with baked vertex colours for distance, culling is off for skinned cast, and the old `.cast.json` fallbacks are deleted.
- **2026-11-30 (Antigravity — 10-iteration cast rig & animation pass on founder scans `1ed5b1e`):**
  - Added `runtime/kesarganj3d/tools/rig_cast_blender.py` (CLI-parameterized `--scans-dir`/`--map-json`, zero hardcoded local paths) rebuilding `out/world/cast3d/{kabir,rhea,vikram,aarav}.glb` from the founder A-pose scans with `0.5mm` weld-before-decimate (`~40k` faces), `[0, 1]` baked `Mapping` UVs, 33–34-bone MakeHuman-named skeleton (`ARMATURE_AUTO` on welded proxy), zero arm-torso/bag/leg weight bleed (`clean_weights`), lip-split mouth cavity + dark interior pocket + recessed upper/lower teeth (`primitives[1..2]`), 13 aligned shape keys, real `jaw` bone, edge-padded atlases (`pad_cast_atlas.py`, 0.64–0.68 coverage), and baked vertex colors (`bake_cast_colors.py`).
  - Upgraded `runtime/kesarganj3d/voxel.js` (`_gaitState` exposure), `runtime/kesarganj3d/cast3d.js` (character-space `setCharRot`, conjugated vertical-arm `setArmRotQ` eliminating per-scan A-pose drift, `handMountR`/`phoneSocketR` palm grip, 9-pose `MH_POSES` library with `dt`-smooth blending and `livePhone` overlay, analytical 2-bone walking gait IK with pelvic drop/sway and push-off/heel-strike ankle grounding, continuous multi-viseme speech + `jaw` bone articulation + blinks + mood expressions, cache bust `?v=rig10`), and `runtime/kesarganj3d/routine.js` (`attachPhone` & `livePhone` hookup).
  - Visually verified all 10 iterations in Playwright (`out/world/rig_qa/`), rebuilt `pages/` via `node runtime/kesarganj3d/tools/build_pages.mjs pages` (all 4 cast GLB SHA256 hashes match `out/world/cast3d/*.glb`), and verified live `roam.html?q=hd` across all 4 cast and 3rd-person walking avatars with 0 page errors.

## 2026-12-02 — Dream look for roam build

- Added `runtime/kesarganj_town_study/roam/dream-look.mjs` (packed after `paper-turnoff-slice.mjs`): central `PALETTES` (golden, twilight), ACES, FogExp2 glue, height mist, half-Lambert + rim + canopy blend, palette river shader, glow sprites + 2 warm PointLights, diorama/explore cameras, GPU Points weather (clear/fireflies/rain/snow), one post pass (tilt-shift, halation, grain, vignette), adaptive resolution, collapsible Look drawer.
- Draw budget: static chunk size 112 to 1024 (one draw per role); look-on caps full-detail cast to the nearest person. Measured 56-59 draws/frame (live was about 410).
- No waterfall or windmill exists in the town.

## 2026-12-03 — Film mode for roam build

- Added `runtime/kesarganj_town_study/roam/film-director.mjs` (packed after `dream-look.mjs`), `film-shoot.cjs` (offline renderer: every frame, sub-frame motion blur, H.264 plus a mix of ambience, footsteps and impacts from the film's event log) and `FILM.md`.
- Shot scripts drive actors on a nav grid baked from scene triangles (A* through door gaps). The farmer's walk speed is matched to the measured stride, the hoe is keyed and fitted to both palms with arm, leg and finger IK, and the face rig carries expressions. The camera uses physical lenses (Super 35 gate, f-stop, focus, rack), cuts on action, and a line-of-sight solver. The film post adds depth-of-field bokeh, anamorphic squeeze and streaks, halation, ACES, a print grade and grain.
- Use the 🎬 Shoot button in the Look drawer, or open the page with `?film=farmer-returns`.
- Fixed the cast archetype lookup: pool entries carry `meta.id`, so `farmer` and `river_man` were never matched and a random rig was used.

## 2026-12-03 — Founder reference screenshots (standing instruction)

The founder shares screenshots of tools, repos and techniques. For each one, decide what it can do for Kesarganj, try it here, and use it if it holds up. Record the result below.

| Reference | Result |
|---|---|
| Forma (pure-Rust headless modeller) | **Used.** Built and modelled the kudal, hansiya, hal, bullock cart and well. Sources are in `roam/tooling/props/`. |
| Headless Blender (`bpy` 5.3) | **Used.** Cleans the Forma props (smoothing, bevels, names) and sculpts the soil clods used in film macro shots. Also renders Cycles check images. |
| Mixamo | **Pending.** Needs an Adobe login. The founder uploads FBX files (hoeing, digging, kneeling, wiping the brow), then Blender retargets them to the Quaternius rigs. |
| ez-tree (MIT) | **Tried.** Exports work, but each tree is 2.2–2.8 MB, so none ship yet. Next step: smaller textures for film hero trees. |
| takram three-atmosphere (MIT) | **Rejected for now.** It needs 24 MB of precomputed scattering data and the postprocessing stack, which is too heavy for phones. |
| Poly Haven / ambientCG (CC0) | **Blocked.** The environment's network policy does not allow these hosts. |
| Spline-driven road shader; PCG scatter rules | **Queued.** Applies to village paths and plant scatter. |
| SmartImposters (WebGPU), Megascans, Unity Asset Store, Sketchfab, Amazon Berkeley Objects, ocean generator, koerye/foliage (non-commercial), BlenderGIS | **Not applicable.** They need a different engine or licence, or are off-theme. |
- **Spline paths (done):** `roam/spline-paths.mjs` bakes curve control points into a 0.1 m distance texture. The ground shader paints the dirt track from it (worn centre, cart ruts, pebbles, broken grassy edge), and grass and flowers on the track are flattened in their vertex shader. Film navigation prefers the tracks, and string-pulling keeps walkers on them. Paths so far: the cart track from the cart round the farmhouse to the field, and the footpath to the well.
- **Founder instruction (2026-12-03):** every push also goes to `main` and the live gh-pages site.
- **Blender diorama render (done):** `roam/tooling/blender/` exports the live scene from the browser, rebuilds it in Blender (about 673k triangles) and renders the diorama camera with Cycles. The ground colour comes from a top-down capture of the game's painted ground shader, projected back onto the terrain. The film API now exposes `scene` and `camera` for this hand-off.
- **Crown-cloud leaf normals (done, from a founder reference video):** every leaf card on a tree now shades with the normal of its whole crown cloud instead of its own flat card. Each canopy instance carries `aCrown` (crown centre and radius), and `kp_makeMaterial({ cloudNormalAttr })` derives the normal from it in the vertex shader, both for the paper lighting and for three.js lights. Crowns now read as one soft painted volume, with sunlit tops and cool undersides. Not adopted from the video: growing branches into crown lobes. Our trunks come from the baked town meshes, so that would mean regenerating the trees.
- **Abyssal Garden (Noniv/abyssal-garden, MIT): what makes it work, and what we took (2026-12-04).** It fits a live ocean in one 96 KB HTML file because it ships code, not data:
  - The seabed is sculpted on the GPU at load.
  - Kelp, rocks, fish, the ship and the whale tail are generated from maths.
  - Sound is synthesised live.
  - Quality steps down resolution, then draw distance, to hold 60 fps.

  Our page was 9.8 MB to download, and 8.7 MB of that was the town mesh as raw float32 in base64.
  - **Done (mesh encoding):** `roam/mesh_codec.py` encodes the mesh with 1 mm positions, delta and zigzag coding, and byte planes. `app.mjs` (`decodeMeshKz1`) decodes it back to the same buffer layout.
  - **Result:** the download is now 5.65 MB, 42% smaller. Colours and indices are exact, positions are within 0.5 mm, and the render is the same as before.
  - **Next, in the same spirit:**
    - Generate the tree leaf and wood meshes (leaf0–7, peepal, wood, about 9 MB raw) in code from a seed, as Abyssal does for kelp.
    - Build the terrain from a small heightmap.
    - Make the quality ladder adaptive. The look techniques are listed in `docs/kesarganj-roadmap.md`.
- **Film tier, physics and river (2026-12-04, from the founder's "eye watering" brief):**
  - **Lighting:** film mode adds a 6-level Karis bloom pyramid, screen-space god rays marched from the sun, and a 4096 shadow map centred on the shot focus. Roam mode keeps 1024.
  - **Cloth (`roam/cloth-physics.mjs`):** the clothesline is now a Verlet rope carrying seven cloth garments (dupattas folded over the rope, kurtas and towels pegged), with drag from `sampleWind`.
  - **Caustics:** sun-projected caustics play on the ghat steps and the shallow riverbed (`dream-look.mjs`).
  - **Cast in films:** the 16 stylized cast rigs can now act in films, using clip-driven walk, idle and talk, and turning the whole body to look at someone.
  - **New actions:** `talk`, `hide`, `lie` and `wave`, plus the expressions `speak`, `angry`, `scorn` and `ashamed`.
  - **Props:** scripts take `props` (GLB cars driven along keyed points, with spinning wheels, dust, slew and an impact). With `town: 'hide'`, the ambient residents are cleared from the set.
- **"आईना" (founder-supplied story, 2026-12-04):** shot as six scripts in `roam/film-aaina.mjs`. Subtitles and act cards are in `roam/films/aaina.json`, and `roam/tooling/film/assemble_film.py` assembles the film. Cars come from `roam/tooling/props/make_car.py`, an original procedural sedan in intact, crashed and dark variants; the GLBs are deployed to gh-pages `models/props/`.
  - Voice: the founder generated four voice recordings (narrator, Ramdin, Seth, Buzurg). They are cut into 45 lines by silence detection and are not committed. The six scripts are retimed so actions and lip flaps land on the measured lines. Each part in `aaina.json` lists `voice` cues (`[start_s, id]`). `assemble_film.py --voice <dir>` mixes `<id>.wav` over the part's audio and ducks the ambience under speech; a missing line file stops assembly. Subtitles are regenerated from the same cues.
  - The repository has no rain, engine or crash audio, so those moments carry only the existing ambience.
  - The tractor in part 2 is off-screen. Ramdin flags it down.
  - 2026-12-04 render: 720p, samples 1, about 4:22 including cards; sent to the founder, not committed. The part-2 "pulling him out" camera was inside the wreck on the first pass. It was moved, and that 5.9 s range was re-rendered with `--from/--to` and spliced in. Still open: the `work` mark scatters dug-soil clods around the pakka house in part 4.
- **"आईना" v2, game-cutscene reshoot (2026-12-05), after the founder rejected v1** (bad camera motion, no lipsync, misplaced audio, missing props and locations, morphed clothes):
  - **Camera:** camera v2 in `film-director.mjs` models a physical operator (breathing, sway, tremor, footsteps, jolts, lag spring with overshoot). It adds prop-mounted cameras (car, tractor, hoe blade), dolly zoom, whip and orbit. The grammar and the emotion-to-move table are in `docs/aaina-camera.md`.
  - **Cast:** `roam/tooling/cast/dress_cast.py` builds the film cast. It adds a wrapped pagdi, a gamcha draped by ray cast, a Nehru vest, a beard, and age tints for hair and brows. It also rebinds the 1,672 mouth vertices that were left on a static bone, which caused a red denture smear when talking. All supporting cast in the film use these rebuilt `aaina_*` models (`filmOnly` in the manifest).
  - **Rig:** `roam/film-rig.mjs`:
    - **Aimed arm segments:** wave, point, offer, namaste, salute, drive, the hoe stroke, and carrying a held prop at the waist.
    - **Sign fix:** forward bends of the spine, neck and head were tipping the body backwards, so bowing, leaning in and shame read as looking up. Fixed.
  - **Props:** `roam/tooling/props/make_props.py` builds the tractor, the hospital façade (Devanagari sign), lota, kulhad, envelope, ledger and sabzi stall. Actors can hold props (`holds`) and ride props (`rides`).
  - **Timing:** timeline steps accept `atT` (start at that second even if the actor runs late; wait if early), so actions land on the measured voice lines.
  - **Sound:** `roam/tooling/film/synth_sfx.py` synthesises rain, car pass, crash, tractor and car arrival. `assemble_film.py --sfx <dir>` places each part's `sfx` cues under the voices. A missing effect file stops assembly.
  - **Lipsync:** driven from per-line jaw, width and sibilance tracks measured from the voice WAVs (`film-aaina-lips.mjs`, derived data only). Word-level speech recognition was not used: the permission system blocked the ASR model download.
  - **Not fixed:** Ramdin's original hair is blocky at the back of the head under the pagdi.

## 2026-12-05 — Roam visibility + tree impostors (`roam/vis-lod.mjs`)

- **Draw only what the camera sees.** Static vegetation and prop instances are packed into each `InstancedMesh` again whenever the camera moves. Only instances inside the padded view frustum and within that kind's draw distance are kept. Each kind is still one draw call. Instances within 18 m are always kept, so shadows don't pop.
- **Merged statics split.** Ground, road, prop, stone, plaster and roof are split into 64 m chunks, so the renderer can frustum-cull them.
- **Tree impostors.** There are 987 trees, found from the canopy crowns. Bark is split per 30 m tree cell.
  - Near cells draw the real 3D tree: bark, canopy lobes, rosettes and root collars.
  - Far cells draw one camera-facing card per tree, all in one instanced draw.
  - Card pictures come from an atlas shot at startup: 12 real trees, side view and 40° view, real materials and lights. The atlas is re-shot when the light changes.
  - The near/far switch uses screen-normalised distance, so the telephoto diorama keeps 3D trees around the walker.
- **One draw for grass and flowers.** Grass, ferns, flowers and vines are now one instanced draw. The per-instance atlas rectangle acts as the type table.
- **Off switch.** `?lod=0` turns all of this off. It also skips itself under `?film`.
- **Measured** (swiftshader, 960×540, triangles per frame, before → after):

  | View | Triangles | Draw calls |
  |---|---|---|
  | Diorama | 371k → 197k | 288 → 323 |
  | Ground (windmill) | 327k → 110k | 91 → 131 |
  | Ground (east) | 335k → 142k | 66 → 108 |

  Draw calls rise slightly because of the chunks. Frame time could not be measured here: swiftshader is software rasterisation, so its frame time doesn't show what a real GPU would do. A real GPU FPS reading needs a device.

## 2026-12-05 — Black screen and flicker fixes

**Black screen.** The impostor photo shoot changed the canvas viewport and scissor, so the post pass could draw into a 256 px tile.
- Fix: the atlas target now owns its viewport. All renderer state is restored in `finally`.

**Light flicker.**
- *Shader recompiles.* The shoot used a second scene with cloned lights, so every lit material recompiled each time it rebaked, about every 1.5 s.
  - Fix: the shoot now runs in the real scene on layer 7, with the real lights also enabled on that layer, so the light set is identical and nothing recompiles. Measured: program count is unchanged across a rebake.
  - Rebakes are now limited to coarse light changes, at most every 20 s.
- *Shadow pops.* The sun shadow map is cached. Culled tree parts were missing from it, then popped back in when it refreshed.
  - Fix: tree parts within 50 m of the walker always stay in.
  - The shadow map is refreshed whenever a tree cell switches between 3D and card.

**Atlas format.** The atlas now falls back to 8-bit on devices that can't render to half-float targets.

**Window border shimmer** (this was present before the culling work):
- *Glow sprites.* The additive window glow sprites sat exactly on the wall plane and depth-fought with it.
  - Fix: they are lifted 0.3 m toward the camera.
  - Windows no longer flicker; only lantern flames breathe gently.
- *Window and lamp planes.* These materials now use a polygon offset, so they no longer z-fight the wall.
