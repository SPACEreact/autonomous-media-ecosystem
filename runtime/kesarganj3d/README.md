# Kesarganj 3D stage

A coded 3D version of the shared town from `docs/world/world_bible.md`, with
rigged 2D cut-out puppets, a JSON shot format, and a headless frame renderer.
Local only: Three.js from `runtime/motion_kit`, the Playwright Chromium binary,
and FFmpeg. No paid APIs and no npm installs.

## Pieces

- `town.js`: procedural low-poly town in meters with fixed landmarks
  (`LANDMARKS`): tapri, Vikram's balcony, Rhea's terrace room, clock tower,
  mandir, ghat, platform 2. `setTimeOfDay` drives the sun, sky, window lights,
  lantern and street lamps, fairy lights and the clock hands.
- `corners.js`: the corners built from the painted refs in `out/world/codex`:
  Vikram's 2nd floor verandah (door, lantern, ornate railing, slate, sunset),
  Rhea's terrace room (real walls, window framing the clock tower, desk, ring
  light, CRT shelf, fairy lights), Aarav's room (house turned to face the
  mandir, souvenir shelf, diya, grandmother's photo), river + ghat + mandir
  (shikhara, mandapa, Nandi, chhatris, cane umbrellas, boats, far bank),
  platform 2 (canopy, valance, sleepers, tea stall, signal) and the chowk
  (fence, flower beds, post box, hand pump). Model props go into `PROPS`.
- `voxel.js` + `tools/stack_character.py`: sprite-stack characters. The carver
  intersects the FRONT, SIDE and BACK views of a turnaround sheet
  (`out/world/codex/*_sheet.png`) into a voxel hull, colours each voxel from the
  view its smoothed normal faces, quantises to one palette with a mode filter,
  strips line-art ink (anything much darker than its 5x5 neighbourhood; hair and
  sandals exempt), stamps a crisp pixel-art face from `spec.face` (brows, eyes,
  lip line; `"face": null` keeps the painted one), splits it into rig parts and writes `NAME.stack.png` (classic slice strip,
  feet first) and `NAME.vox.json`. `VoxelPuppet` draws the parts as instanced
  voxels on a joint hierarchy with `POSES3D`, a distance-driven gait with
  planted feet and two-bone leg IK (after loktar00/sprite-stack-animation),
  hip bob from the planted leg, and path following. Faces blink every 3-5 s and
  flap visemes (~6 syllables/s, 0-2 voxel openings) during talk, explain and
  story poses, or during explicit `speech: [[t0, t1], ...]` intervals. Use a
  `.vox.json` rig in a shot actor, with optional `path: [{t, pos:[x,z]}]`,
  `face` and `speech`. `tapri_open` now uses voxel Kabir.
- Cast rigs: `out/world/rig/{kabir,rhea,vikram,aarav}.vox.json`. Per-character
  carve specs live in `tools/specs/*.json` (Kabir uses the defaults): body
  fractions measured from each sheet's front-view row runs, optional `knee` for
  visible thighs (Vikram's tucked shirt, Rhea's jeans) and `face.glasses`. Rhea's
  hands stay in her pockets, so her arms are carved into the torso (`arm_l: 0`,
  `arm_r: 1`); she gestures with head and torso only. Re-carve with
  `python tools/stack_character.py out/world/codex/NAME_sheet.png out/world/rig NAME --height 128 --spec tools/specs/NAME.json`.
- `townsfolk.js`: procedural voxel townsfolk (man, woman in sari, elder, kid,
  sadhu) in the same format.
- `life.js`: wind in leaves and plants, cloth ripple (laundry, curtains,
  gamchas, tarp), flag flutter, kites on strings, crow and pigeon flocks,
  chulha smoke and incense, lamp flicker, river drift, boat bob, cloud drift,
  walking and chatting townsfolk kept out of the camera's sightline.
- `stage.js` + `index.html`: loads a shot, places actors at landmark anchors,
  animates the camera, steam puffs, then a pixel post pass (low-res render,
  nearest upscale, sRGB, posterize, 4x4 Bayer dither).
- `render.mjs`: serves the repo, drives Chromium over DevTools, writes PNG
  frames and an H.264 MP4.
- `shots/*.json`: `tapri_open`, `town_establishing`, `balcony_open`,
  `rhea_desk_open`, `aarav_home_open`, `ghat_mandir`, `platform2_depart`,
  `chowk`. Optional keys: `shadow_center`, `shadow_extent`, `hemi`, `sun`,
  `bounce` (interiors use low `hemi` so light comes through the window),
  post: `bloom`, `rays` (god rays), `ao`, `dof: [focus_m, range_m, max_px]`,
  `wind`, `townsfolk: false`. New shots: `kabir_walk`, `lookdev_voxel`, `lookdev_life`,
  `lookdev_cast` (all four at the tapri, landscape). `balcony_open`,
  `rhea_desk_open` and `aarav_home_open` now place their presenter.

## Third-party assets

- `assets.js` loads Poly Haven photo textures (plaster, brick, planks, dirt,
  sandstone, shutter) over the procedural surfaces and places glTF props at
  fixed homes, converted to the same toon shading. Missing files are skipped.
- `tools/fetch_polyhaven.py out/assets/polyhaven`: CC0, no attribution needed.
- `tools/fetch_polyfork.py out/assets/polyfork`: CC BY 4.0. Credit is required
  wherever renders are published; lines are in `out/assets/polyfork/manifest.json`.
- Megascans is free on Fab but needs the founder's Epic login; download there
  and drop glTF into `out/assets/` to use it. Do not use unofficial mirrors.
- Look tuning: `palette/kesarganj48.png` (48 colours from the painted sets),
  `shot.palette_mix`, `shot.outline`, `shot.pixel_scale`.

## Run

```powershell
node runtime/kesarganj3d/render.mjs runtime/kesarganj3d/shots/tapri_open.json out/world/3d/tapri_open
node runtime/kesarganj3d/render.mjs runtime/kesarganj3d/shots/tapri_open.json out/world/3d/check --still 60
```

Rig sheets and renders live under `out/`, which Git ignores.

### Trailer

```powershell
sh out/world/trailer/render_all.sh
python runtime/kesarganj3d/tools/trailer_score.py out/world/trailer/score.wav
python runtime/kesarganj3d/tools/cut_trailer.py out/world/trailer/clips out/world/trailer/score.wav out/world/trailer/kesarganj_trailer.mp4
```

Twelve shots in `shots/trailer/` (rack focus, POV, macro, low and wide angles),
cut with 0.5 s crossfades. The score is raga Bhupali, synthesised locally in
numpy (tanpura, bansuri with meend, santoor, dholak, bell, river), timed to the cut.

## Roam mode

```powershell
node runtime/kesarganj3d/tools/serve.mjs 8791
```

Open `http://127.0.0.1:8791/runtime/kesarganj3d/roam.html`. Walk the whole town
in first or third person as any of the four cast, with live time of day and six
weather presets (clear, haze, cloudy, drizzle, monsoon with lightning, fog).

- Keys: WASD or arrows walk, Shift runs, X or Alt slow, Space jumps, mouse looks
  (click to lock), wheel zooms (third person: distance), right mouse holds a zoom,
  G free camera (Q/E down/up, wheel speed), V view, C cast, P place, K ride the train in, F or 1 to 6
  weather, T clock, `[` `]` time, M sound, N score, Q look preset, `,` settings, O photo mode, H help.
- Looks: Crisp (default, 2 px pixels, light palette), HD (native pixels), Pixel art
  (the shot look), Light (old devices). Pixel size, palette, field of view and look
  speed live in the settings panel and are saved in the browser.
- Touch: left half walks, right half looks.
- Query: `?t=17.5` hour, `?w=monsoon`, `?at=2` start place, `?q=hd|crisp|pixel|low`, `?pix=1.5`.
- Light by design: renders at pixel-art resolution and upscales; materials are
  deduped and static meshes batched per 24 m cell (about 4,000 meshes to 360
  draws); walking uses box colliders in a spatial hash, never triangle raycasts;
  voxel cast use face-culled meshes; rain is one GPU line set; ambience is
  synthesised in WebAudio, with no audio files.
- `decor.js`: lived-in rooms and tactile surfaces painted on tiny canvases
  (red oxide, terrazzo, block print, durrie, crochet), Rhea's almirah, diwan,
  posters, calendar, laptop edit and cricket on the TV; Aarav's gadda, matka,
  pegs; hand-painted wall ads in the lane. No readable text.
- `detail.js`: patches the town's toon materials with world-space tint drift, grime
  at the ground, rain streaks on walls and fine grain, so tiled textures stop repeating.
- `soundscape.js`: proximity sounds placed in the town (kettle, lane voices, river,
  ghat birds, mandir bell at dawn and dusk, station horn and bell, Vikram's radio,
  Rhea's fan, clock tower chime on the hour, footsteps by surface). Files listed in
  `out/assets/audio/manifest.json` are used; anything missing is synthesised.
  Current files are Mixkit (free licence; IDs in the manifest), re-encoded to about 6 MB.
  N switches the score between two tracks and off.
- `atmos.js`: height fog (patches Three's fog chunks: haze pools low and thins with altitude, plus
  a distance ground mist), mist banks at the statue base and along the causeway, and HDR glow that
  pushes bulbs, lit windows, fairy lights and the dhuni past 1.0 at night.
- Cinema look (roam Crisp and HD): half-float target through AgX with a punch curve, bloom only past
  the HDR threshold (emissives), teal/violet shadows and amber highlights, centre-focused depth of
  field, PCF soft shadows, gradient contact shadows, and wet lanes that mirror the sky, sun and every
  lamp when it rains (`detail.js`, driven by `weather.js`). Shots opt in with `"tone": "agx"`,
  `"split"`, `"exposure"`, `"bloom_threshold"`; Pixel art and Light keep the old look.
- `water.js`: one shader for the river: swell, ripples, fresnel, stepped glint,
  shore foam, a light net in the shallows, rain rings.
- `horizon.js`: the plain past the town edge (one 1.5 km vertex-coloured terrain of
  fields, instanced groves and villages), the river carried out of sight both ways,
  and three haze-blended ridges with snow on the far range. The sky dome, stars
  and low sun are pushed out past the ridges; fog fades the plain by about 460 m.
- `shrine.js`: across the river, a dark steel bust of Shiva as the first yogi on a
  stepped plinth (sculpted head, matted locks, crescent moon, tripundra and third
  eye, serpent, rudraksha mala), a secret grove at its foot (dhuni, tridents, bells,
  banyan) and an old stone causeway east of the ghat, half awash. Places: Old causeway, Adiyogi grove.
- `train.js`: the line runs from a buffer stop at platform 2 east to the horizon on an
  embankment, with overhead wires on masts. A three-coach electric local arrives at
  06:12, 08:30, 11:00, 13:24, 16:06, 18:24 and 21:00 (game time), waits, and leaves;
  horns and a rumble that rides with it. K rides the next one in from the driver's cab
  and drops you on platform 2.
- `nav.js` + `routine.js`: a walk grid sampled from the colliders (A*, string-pulled) and
  a timetable for everyone: shopkeepers, tapri regulars, women at the pump, ghat and
  mandir, commuters who take the train, a sadhu, elders at the chowk benches, kids
  playing gully cricket in the lane (07:00 to 08:42, 16:00 to 18:36). Everyone goes home
  at night. Kabir tells a story when two or more sit at his tapri. Rhea streams from her
  room 06:24 and 19:00 and shoots in the lane late morning; Vikram streams from the
  verandah at 17:36 and sits at the chowk at noon; Aarav streams the aarti at the ghat at
  04:54 and 17:24. Streaming means phone up, a red light on, mouth going.
- `ritual.js`: 23:00 to 04:00, ash-smeared sadhus in black keep the dhuni, arms rising with
  the damru, and pale visitors come over the water to circle the fire and bow to the statue.
- `ig/`: Instagram look mockups for the four channels (`node runtime/kesarganj3d/ig/igmock.mjs`):
  in-world stills plus a 1080x1920 profile grid and reel frame each, into `out/ig_mockups/`.

## Live on GitHub Pages

https://spacereact.github.io/autonomous-media-ecosystem/ (landing page, phone friendly) serves a static
bundle from the orphan `gh-pages` branch. `tools/build_pages.mjs` copies only what roam loads, rewrites
`/out/` and `/runtime/` to the Pages base path, and writes `index.html` and `credits.html` (Polyfork
CC BY 4.0 lines). Mixkit audio is left out, so the live site uses synthesised sound.

```powershell
node runtime/kesarganj3d/tools/build_pages.mjs out/pages/autonomous-media-ecosystem
node runtime/kesarganj3d/tools/serve.mjs 8799 out/pages
```

Test at `http://127.0.0.1:8799/autonomous-media-ecosystem/index.html`, then publish the folder as a
fresh one-commit `gh-pages` branch. If roam starts loading another model, add it to `PH_MODELS` or `PF_MODELS`.

## The cast (Kabir, Rhea, Vikram, Aarav)

The four are the world's reason to exist: each has a backstory and a real Instagram handle
(`ig/` mocks their profiles). In roam and shots they are rigged 3D bodies with pixel-art faces:

- `tools/build_cast.py` (Python, numpy/scipy/Pillow, no Blender) builds `out/world/cast3d/NAME.glb`
  (+ `NAME.cast.json`, the GLB as base64 for JSON-only hosts) on the MakeHuman CC0 base: gender, age,
  build and a South Asian mix from MakeHuman's macro targets, scaled to the voxel rig's height and posed to
  its rest; the 163-bone MakeHuman rig and weights; outfit layers from MakeHuman's fitted helpers (tights
  for tops and trousers, skirt for kurta hems, a scalp cap or strand layer for hair) per `OUTFIT`, coloured
  from the carve; high-poly eyes with a painted iris; brows, lips and facial hair from face landmarks;
  16 expression units as sparse morph targets. About 36k triangles and 1.8 MB each.
  `python runtime/kesarganj3d/tools/build_cast.py MH_DIR out/world/rig out/world/cast3d` with MH_DIR holding
  MakeHuman's `base.obj`, `default.mhskel`, `default_weights.mhw`, `high-poly.obj/.mhclo` and `targets/`.
- `cast3d.js`: `loadCastPuppet(voxUrl)` keeps the voxel puppet as the brain (path, gait IK, poses,
  facing, breathing, blinks, visemes) and copies its joints onto the skeleton every frame, so routines,
  the tapri story, streams and the player avatar work unchanged; blinks, lip-sync, brows and a warm
  smile while talking drive the face morphs.
  No 3D body found: the voxel puppet is used.

## Look, light and speed

- `foliage.js`: pixel-art leaf cards over every canopy and the glTF shade trees, then `batchFoliage`
  merges canopies + cards per 24 m cell with the wind sway in the vertex shader (~1,700 draws -> ~40).
- `probes.js`: baked bounce light (three r0.187 `LightProbeGridWebGL`) over the lane, the ghat and
  Aarav's house; baked once behind the loading screen, then one probe per frame when the hour or
  weather changes (`?gi=0` off). Movers (`userData.noBake`) stay out of the capture.
- `post.js`: one pass. AgX on a half-float target, emissive-only bloom, air-tinted shadows (`lift`),
  vivid-red `accent`, screen-space rain, centre-focused DOF, sharpening; sharpen and DOF blur the HDR
  source so the tone curve runs once per pixel, and the palette search runs only when the palette is on.
- Roam keeps 60 fps by budget: shared window materials and a merged train (static batching works),
  shadows redrawn at 30 Hz, far walkers hidden past 70 m, and dynamic resolution (HD scale eases up to
  1.4 when frames run long, `?drs=0` off). Live look controls: `window.roam.LOOK`.
- `tools/build_pages.mjs` strips the normal, ARM and occlusion maps from Poly Haven models (the toon
  materials only read the colour map), so they are never downloaded; pot plants are built in code.

## Shot format

`time_of_day` in hours, `camera` keyframes `{t, pos, look, fov}` (smoothstep
between keys), `actors` with `rig`, `anchor` (a landmark), `pos` offset in
meters, `tint`, and `track` of `{t, pose}`.
Shots and roam share `post.js`, `water.js` and `decor.js`; set `"decor": false` or
`"water": false` on a shot for the bare set or the old river.
Optional: `"ease": "linear"` on a shot, `dof: [focus_m, range_m, max_px]` on camera
keys (interpolated, for rack focus), `speech: [[t0, t1], ...]` on actors.

## Known gaps

- Aarav's shoulder bag is carved into his right forearm, so it swings with that arm.
- Visemes are procedural, not synced to a voice track yet (needs per-shot `speech` from audio).
- Aarav's window crops the shikhara top; the balcony's east view is a plain rooftop.
- Not wired into `run_production.py` or the visual recipe cache.
- The cut trailer predates `decor.js` and `water.js` in shots; re-run `render_all.sh` and `cut_trailer.py` to refresh it.
- The river shader does not receive shadows (boats cast none on the water).
- Walkers pass through each other and through the train; the cab ride has no cab interior.
- `stage.js` shots do not load the horizon, statue, train or routines yet.
- Pot plants are swapped for light tulsi and strap-leaf pots in roam only (`assets.js` still loads the heavy ones).
