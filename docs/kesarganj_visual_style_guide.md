# Kesarganj 3D Visual Style Guide & Asset Catalog

> **Status:** `pending_user_approval` | **Engine:** Three.js + WebGL2 (`kesarganj3d_roam`) | **Coordinate System:** Z-up (`XY` ground plane, `+Z` zenith)

---

## 1. Art Direction & Composition Rules

Kesarganj targets **painterly animated-film realism**: lush, warm-backlit rural Indian village storytelling with soft volumetric atmosphere, tactile surface weathering, and organic foliage silhouettes.

### Core Visual Pillars

1. **Zero Comic Black Outlines & Zero Cel Posterization**
   - `env-config.mjs` sets `normalInk: 0.0`, `inkStrength: 0.0`, `lumaEdgeStrength: 0.03`, and `gouacheSteps: 0.0` by default.
   - In `atmosphere-lighting.mjs`, when `effNormalInk <= 0.015 && effInkStrength <= 0.015`, the fullscreen `normalRT` outline pass is skipped completely, eliminating dark contour lines around roofs, stairs, trunks, and distant ridges (legacy `0.42`/`0.45` values are normalized to `0.0`).
   - All procedural scatter, vegetation, canopies, props, sky, and distant landscape layers tag `userData.noNormalInk = true`.
2. **Warm Golden Backlight vs. Cool Slate-Violet Shadows**
   - Hero lighting (`golden_hero` at `17.0h`, `evening` at `17.75h`) positions warm golden-amber sunlight upper-left (`sunElev = 0.24..0.265`, `sunAz = -0.98..-1.12`) with `sunWarmth: 1.10`.
   - Shadows are never crushed black: a cool sky `HemisphereLight` (`0x98afe4` / `0x99c4f5`), counter-directional `bounce` light (`0x86a4e2` / `0x90b6f2`), 24% chroma retention inside `acesFilmic()`, and `coolShadowShift` (`uShadowCool`) keep shadow areas rich slate-violet and readable.
   - Foliage and tree canopies compute view-dependent backlit subsurface scattering (`uSssStrength: 0.68`) so sunlit outer leaf rims glow warm olive-gold against cool emerald interiors.
3. **5-Layer Atmospheric Depth**
   - **Layer 1 (Foreground):** Mossy verge boulders, pebble clusters, fallen leaves, rain puddles, stone flowerbed curbs, and wind-animated grasses/wildflowers.
   - **Layer 2 (Midground Village):** Weathered plaster walls (foundation moss, mud splash, peeling masonry, water streaks), khaprel clay roofs, clotheslines, terracotta *matkas*, villagers/animals, and hero canopy rosettes casting dappled alpha-cutout shadows.
   - **Layer 3 (Valley Mist Ribbons):** 5 Z-up `mistPlaneConfigs` hovering over the tower pasture, river gorge, and far fields (`uMistWarm` peach-gold toward sun, `uMistCool` lavender-blue away).
   - **Layer 4 (Concentric Treeline Silhouettes):** 2 scalloped organic treeline rings (`r = 176m`, `r = 238m`) with NNE/SSW river-valley corridor attenuation.
   - **Layer 5 (Outer Hills & Sky Dome):** 2 rolling hill skirts (`r = 246..355m`, `r = 340..462m`) + `490m` procedural sky dome with pastel cumulus clouds, Mie corona, crepuscular rays, night stars, and moon.
4. **4-TOD (+ Golden Hero) Mood Continuity**
   - `morning` (`7.0h`), `afternoon` (`14.5h`), `golden_hero` (`17.0h`), `evening` (`17.75h`), and `night` (`21.5h`) interpolate smoothly through `sampleKesarganjTod()` and `atmosphere-lighting.mjs`.
   - At night (`21.5h`), horizon/fog deepen to dark indigo-navy (`0x121c30` / `0x111b2e`), puddle reflections attenuate by `(1.0 - uToNight * 0.78)`, interior window curtains glow (`emissiveIntensity` up to `~1.16`), butterflies hide, and bank fireflies pulse.

---

## 2. Shader & Asset Library Catalog

All 9 overhaul modules are plain script modules (zero `import`/`export` statements, zero `</script>` tags, zero external network fetches) bundled deterministically by `pack.py` and `lookdev_server.py` before `three-view.mjs`.

| Module | Primary Exports / Globals | Responsibility |
|---|---|---|
| [`env-config.mjs`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/runtime/kesarganj_town_study/roam/env-config.mjs) | `KESARGANJ_QUALITY_PRESETS`, `KESARGANJ_TOD_KEYFRAMES`, `KESARGANJ_TOD_PRESETS`, `sampleKesarganjTod()`, `createEnvConfig()`, `createPerfTracker()`, `window.__kesarganjEnv`, `window.__kesarganjPerf` | Quality presets, hardware auto-detection, `?quality=` & `?tod=` URL overrides, 4-TOD + `golden_hero` curves, painterly defaults, and 120-frame rolling perf telemetry. |
| [`wind-system.mjs`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/runtime/kesarganj_town_study/roam/wind-system.mjs) | `createWindController()`, `injectGlobalWind()`, `applyGlobalWind()`, `sampleWind()` | Shared Z-up travelling XY gust uniforms (`uWindTime`, `uWindDir`, `uWindStrength`, `uWindGust`, `uWindFreq`, `uWindTurbulence`), ANGLE-safe GPU vertex bend/flutter injection, and matching CPU wind sampler for leaves/smoke. |
| [`painterly-atlases.mjs`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/runtime/kesarganj_town_study/roam/painterly-atlases.mjs) | `FOLIAGE_ATLAS_TILES`, `CANOPY_ATLAS_TILES`, `getFoliageTileUV()`, `getCanopyTileUV()`, `createPainterlyAtlases()` | Seeded deterministic Canvas2D textures: `terrainDetail` (`512x512` albedo/normal/roughness), `foliageAtlas` (`1024x1024` 4x4), `canopyAtlas` (`1024x1024` 2x2 albedo+normal), and `weatheringMaps` (`512x512` moss/damp/masonry/roof). |
| [`terrain-overhaul.mjs`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/runtime/kesarganj_town_study/roam/terrain-overhaul.mjs) | `injectTerrainOverhaulShader()`, `enhanceTerrainMaterial()`, `injectBuildingWeatheringShader()`, `enhanceBuildingMaterial()`, `buildRoadDetailScatter()`, `window.__kesarganjTerrain` | Multi-scale ochre roads, wheel ruts, gravel verges, rain puddles (`roughness=0.085`, `metalness=0.08` in `#include <metalnessmap_fragment>`), triplanar building/stone weathering (tiles `0, 6, 7`), and 4 `InstancedMesh` scatter batches (stones, mossy boulders, contact shadows, fallen leaves). |
| [`vegetation-system.mjs`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/runtime/kesarganj_town_study/roam/vegetation-system.mjs) | `buildVegetationSystem()` | 4 `InstancedMesh` batches (`veg-grass-tufts`, `veg-wildflowers`, `veg-ferns-weeds`, `veg-shrubs-vines`, `6,492` total instances in Iter 3) with FBM clustering, cottage flowerbeds, ghat step scaling (`0.58x`), GPU distance fade (`kv_distFade`), backlit SSS, and world-aligned wind. |
| [`tree-overhaul.mjs`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/runtime/kesarganj_town_study/roam/tree-overhaul.mjs) | `buildTreeOverhaul()` | Suppresses legacy `flag===5` icosphere canopies; generates 3 `InstancedMesh` batches (`tree-canopy-hero` `5,610` max with alpha-cutout `customDepthMaterial`, `tree-canopy-distant` `3,837` max, and `tree-trunk-root-flares` `835` 5-buttress mossy collars) + in-place bark/moss shader enhancement on `flag===4` trunks. |
| [`village-props.mjs`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/runtime/kesarganj_town_study/roam/village-props.mjs) | `buildVillageProps()` | 9 grounded draw calls: stone flowerbed curbs (`43`), rustic wooden fences (`31` parts), 2 overhead clotheslines with 14 wind-swaying garments, bougainvillea/marigold toran/climbing ivy (`47` hanging sprays), flowerbed cards (`46`), terracotta *matkas* (`8`), benches/*charpais* (`20` parts), and split interior window curtains (`8` panels); verified `1.773m` min walkable clearance (`0` blocked). |
| [`ambient-life.mjs`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/runtime/kesarganj_town_study/roam/ambient-life.mjs) | `buildAmbientLife()` | 5 zero-allocation draw calls scaled by `ambientParticles`: falling golden leaves (`110` max), HDR cream-white chimney smoke (`72` max, `ambient-chimney-smoke-v2`), flapping butterflies (`42` max), circling birds (`24` max), and camera-centered dust motes + bank fireflies (`180` max `THREE.Points`). |
| [`atmosphere-lighting.mjs`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/runtime/kesarganj_town_study/roam/atmosphere-lighting.mjs) | `buildDistantLandscape()`, `createAtmosphereAndLighting()` | Z-up sun/hemisphere/bounce rig, texel-snapped adaptive shadows (`autoUpdate=false`), 490m sky dome, 5-layer distant landscape, quarter-res crepuscular sun shafts, restrained bloom, depth contact AO, and ACES filmic post-composite. |

---

## 3. Procedural Atlas UV Tile Tables

### Foliage Atlas (`foliageAtlas.map` — `1024x1024`, `4x4` grid, `256x256` cells, `flipY=true`, `4px` safe UV inset)

Formula: `u0 = col / 4`, `u1 = (col + 1) / 4`, `v0 = 1 - (row + 1) / 4`, `v1 = 1 - row / 4`, with `pad = 4 / 1024 = 0.00390625` (`uMin = u0 + pad`, `vMin = v0 + pad`, `uMax = u1 - pad`, `vMax = v1 - pad`).

| Index | Tile ID | Label | Grid `(col, row)` | Safe UV `[uMin, vMin, uMax, vMax]` |
|---|---|---|---|---|
| `0` | `wild_grass_tuft` | Wild grass tuft | `(0, 0)` | `[0.0039, 0.7539, 0.2461, 0.9961]` |
| `1` | `tall_wild_grass` | Tall wild grass | `(1, 0)` | `[0.2539, 0.7539, 0.4961, 0.9961]` |
| `2` | `white_daisies` | White daisies | `(2, 0)` | `[0.5039, 0.7539, 0.7461, 0.9961]` |
| `3` | `yellow_wildflowers` | Yellow wildflowers | `(3, 0)` | `[0.7539, 0.7539, 0.9961, 0.9961]` |
| `4` | `orange_marigolds` | Orange marigolds | `(0, 1)` | `[0.0039, 0.5039, 0.2461, 0.7461]` |
| `5` | `purple_village_flowers` | Purple village flowers | `(1, 1)` | `[0.2539, 0.5039, 0.4961, 0.7461]` |
| `6` | `magenta_bougainvillea` | Magenta bougainvillea spray | `(2, 1)` | `[0.5039, 0.5039, 0.7461, 0.7461]` |
| `7` | `woodland_fern` | Woodland fern frond | `(3, 1)` | `[0.7539, 0.5039, 0.9961, 0.7461]` |
| `8` | `broad_leaf_weed` | Broad-leaf weed | `(0, 2)` | `[0.0039, 0.2539, 0.2461, 0.4961]` |
| `9` | `clover_ground_cover` | Clover ground cover | `(1, 2)` | `[0.2539, 0.2539, 0.4961, 0.4961]` |
| `10` | `fallen_leaves_twigs` | Fallen leaves/twigs | `(2, 2)` | `[0.5039, 0.2539, 0.7461, 0.4961]` |
| `11` | `ivy_cluster` | Ivy cluster (organic winding tendrils) | `(3, 2)` | `[0.7539, 0.2539, 0.9961, 0.4961]` |
| `12` | `hanging_marigold_garland` | Hanging marigold garland | `(0, 3)` | `[0.0039, 0.0039, 0.2461, 0.2461]` |
| `13` | `riverside_reeds` | Riverside reeds | `(1, 3)` | `[0.2539, 0.0039, 0.4961, 0.2461]` |
| `14` | `small_wildflowers` | Small wildflowers | `(2, 3)` | `[0.5039, 0.0039, 0.7461, 0.2461]` |
| `15` | `dry_straw_debris` | Dry straw/debris | `(3, 3)` | `[0.7539, 0.0039, 0.9961, 0.2461]` |

### Canopy Atlas (`canopyAtlas.map` + `canopyAtlas.normalMap` — `1024x1024`, `2x2` grid, `512x512` cells, `flipY=true`, `6px` safe UV inset)

Formula: `pad = 6 / 1024 = 0.005859375`.

| Index | Tile ID | Label | Grid `(col, row)` | Safe UV `[uMin, vMin, uMax, vMax]` |
|---|---|---|---|---|
| `0` | `banyan_cluster` | Banyan layered leaf cluster | `(0, 0)` | `[0.0059, 0.5059, 0.4941, 0.9941]` |
| `1` | `neem_spray` | Neem airy leaf spray | `(1, 0)` | `[0.5059, 0.5059, 0.9941, 0.9941]` |
| `2` | `mango_crown` | Mango lush crown clump | `(0, 1)` | `[0.0059, 0.0059, 0.4941, 0.4941]` |
| `3` | `sunlit_edge_tuft` | Sunlit edge foliage tuft | `(1, 1)` | `[0.5059, 0.0059, 0.9941, 0.4941]` |

---

## 4. Quality Presets & Measured Telemetry

### Preset Definitions (`KESARGANJ_QUALITY_PRESETS` in `env-config.mjs`)

| Parameter | `low` | `medium` | `high` | `cinematic` |
|---|---|---|---|---|
| `shadowMapSize` | `512` | `1024` | `1536` | `2048` |
| `shadowUpdateInterval` | `8` frames | `4` frames | `2` frames | `1` frame |
| `pixelRatioCap` | `0.75` | `1.0` | `1.25` | `1.5` |
| `maxRenderWidth` | `800` | `1024` | `1280` | `1600` |
| `foliageDensity` | `0.30` | `0.65` | `1.0` | `1.35` |
| `grassDistance` | `26 m` | `44 m` | `68 m` | `95 m` |
| `treeCardLod` | `0.40` | `0.70` | `1.0` | `1.35` |
| `ambientParticles` | `80` (`90` active) | `160` (`169` active) | `260` (`271` active) | `420` (`423` active) |
| `bloomEnabled` | `false` | `true` (`1` blur pass) | `true` (`2` blur passes) | `true` (`2` blur passes) |
| `aoQuality` | `'off'` (`0` taps) | `'low'` (`4` taps) | `'medium'` (`6` taps) | `'high'` (`8` taps) |
| `postAA` | `'none'` | `'fxaa'` | `'fxaa'` | `'smaa'` |
| `anisotropyCap` | `1` | `2` | `4` | `8` |
| `waterDetail` | `'low'` | `'medium'` | `'high'` | `'cinematic'` |

### Measured QA Telemetry (`Intel(R) UHD Graphics 630` D3D11 ANGLE @ `1280x720`, `tod=17.0`)

| Run / Preset | Avg FPS (rAF) | Rolling FPS (`__kesarganjPerf`) | Avg Frame (ms) | Max P95 (ms) | Avg Draw Calls | Avg Triangles | Geo / Tex | Console Errors |
|---|---|---|---|---|---|---|---|---|
| `baseline` (`default`, 6 poses) | `10.14` | `n/a` | `98.77` | `133.3` | `n/a` | `n/a` | `n/a` | `0` |
| `iter1` `default` (`medium`, broken shaders) | `5.08` | `5.12` | `196.76` | `233.5` | `1.0` *(bug)* | `2.0` *(bug)* | `376 / 322` | `9` |
| `iter2` `default` (`medium`, 6 poses) | `11.78` | `10.77` | `84.93` | `100.1` | `524.5` | `619,619` | `380 / 330` | `0` |
| `iter3` `default` (`medium`, 6 poses) | `5.20` | `5.53` | `194.63` | `333.2` | `524.3` | `624,769` | `380 / 330` | `0` |
| `iter3` `low` (2 hero poses) | `3.67` | `5.80` | `274.92` | `399.8` | `545.0` | `573,968` | `376 / 327` | `0` |
| `iter3` `medium` (2 hero poses) | `4.23` | `6.05` | `236.61` | `449.7` | `550.0` | `649,391` | `378 / 329` | `0` |
| `iter3` `high` (2 hero poses) | `3.55` | `5.25` | `286.60` | `416.5` | `554.5` | `721,376` | `378 / 330` | `0` |
| `iter3` `cinematic` (2 hero poses) | `3.45` | `5.15` | `294.94` | `383.2` | `554.5` | `732,936` | `378 / 330` | `0` |

- **Runtime Asset Footprint (`out/playable-town/roam/`):**
  - Baseline: `28.113 MB` (`29,478,567` B; `Kesarganj.html` `24,328,624` B; `live_bundle.mjs` `329,978` B)
  - Iter 3: `28.449 MB` (`29,830,423` B; `Kesarganj.html` `24,689,868` B; `live_bundle.mjs` `681,834` B; delta `+0.336 MB`)

---

## 5. Known Limitations & Open Follow-Ups

1. **Intel UHD 630 iGPU Frame Rate vs. 60 FPS Desktop Target**
   - All QA telemetry was captured on an integrated `Intel(R) UHD Graphics 630` (`D3D11 ANGLE`, auto-selected `medium` preset) where `iter3` averaged `5.20 FPS` (`194.63 ms`) across 6 poses (`iter2` averaged `11.78 FPS` before `shadow.radius = 2.4` and the extra upper-crown canopy cap layer).
   - Desktop discrete GPU (`60 FPS` target under `high` preset) has not yet been benchmarked in this harness.
2. **Pre-Existing `mesh.bin` Courtyard Door Panel Stipple & Faint Static Road Lines**
   - In `02_blue_house_courtyard.png`, fine stippling on the right beige panel next to the blue archway and two thin dark lines across the foreground dirt road originate from the pre-exported `mesh.bin` geometry and remain visible as minor baseline artifacts.
3. **Static Exported House Geometry**
   - Village houses (`mesh.bin` / `mesh.json`) remain static exported geometry; weathering (foundation moss, mud splash, peeling plaster, damp streaks) is applied procedurally in world-space fragment shaders (`terrain-overhaul.mjs`) rather than re-authoring static house meshes.
4. **Pending Founder Visual Approval**
   - All 6 recipes in [`knowledge/vision_memory/kesarganj_overhaul/INDEX.json`](file:///c:/Users/lenovo/.gemini/antigravity/scratch/autonomous-media-ecosystem/knowledge/vision_memory/kesarganj_overhaul/INDEX.json) remain marked `approval_status: "pending_user_approval"` until founder review of `out/overhaul_qa/iter3/` and `out/overhaul_qa/comparisons/baseline_vs_iter3.png`.
