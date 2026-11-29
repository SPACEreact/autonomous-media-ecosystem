# Three.js upgrade plan for Kesarganj (from a full scan of mrdoob/three.js)

Scanned: `mrdoob/three.js` main at `2d80cc8` (6,100 files: `examples/jsm/*`, every `webgl_*` and
`webgpu_*` example), checked against the version roam actually runs, **three r0.187** (WebGLRenderer).
Every item below ships in r0.187 unless marked *WebGPU*. Ranked by visual gain per millisecond, held to
the 60 fps budget (one scene render + our single post pass today).

## Tier 1: biggest gain, cheap at runtime

| # | Library (import from `three/addons/...`) | What it gives Kesarganj | Runtime cost | Notes |
| --- | --- | --- | --- | --- |
| 1 | `lighting/LightProbeGridWebGL.js` | **Baked bounce light (diffuse GI)** in every lit material, toon included (r0.187's core `lights_fragment_begin` reads `NUM_LIGHT_PROBE_GRIDS`). Sunlit lane glows into the tapri, red brick tints the floor, interiors stop being flat. This is the closest thing to Cycles' indirect light. | 7 texture3D taps per pixel; bake is GPU-only (`bake(renderer, scene, { bounces: 1 })`), can be sliced across frames with `start`/`count` when the hour changes | One grid per area (lane, ghat, grove); ~1 probe per 2 m |
| 2 | `lights/SunLight.js` + `SunLightShadow.js` | **Cascaded sun shadows**: crisp contact shadows at your feet and real shadows to the horizon, instead of today's 40 m box that follows the player | 3–4 cascade renders of shadow casters (we already render one 2048 map) | Replaces the `DirectionalLight`; `LightProbeGridWebGL` bakes with it already |
| 3 | `math/MeshSurfaceSampler.js` | **Grass, moss, weeds, lichen, litter** scattered on real surfaces: grass in lane cracks and along wall bases, moss on ghat steps and the north side of stones, tufts on roofs and the riverbank, petals at the mandir | Instanced alpha cards (same path as `foliage.js` leaf cards, ~1 draw per kind per cell) | Weight by normal (up for grass, north and down-facing for moss), height and wetness; wind from `life.js` |
| 4 | `math/SimplexNoise.js`, `math/ImprovedNoise.js` | **Procedural detail masks**: moss/damp/soot gradients, puddle maps, terrain variation; feeds #3 and #5 | Bake to textures at load | Keeps us free of downloaded texture packs |
| 5 | `geometries/DecalGeometry.js` | **Projected decals**: monsoon water stains, moss creep, soot above the chulha, paan stains, tyre marks, torn posters, rangoli at doorsteps | One small mesh per decal, batched | Cheap way to make walls read as lived in |
| 6 | `loaders/LUTCubeLoader.js` (+ the `LUTPass` shader) | **Film LUTs** graded from the founder's references (golden dust, teal rain, blue night), blended by weather and hour, folded into our `post.js` | One 3D texture read per pixel | Grade the LUTs once in Resolve or Blender's compositor and save `.cube` |
| 7 | `postprocessing/SMAAPass.js` (or `TAARenderPass.js` for stills) | **Anti-aliasing** for the HD look (none today): clean silhouettes on bamboo, wires, leaf cards | SMAA ~0.5 ms at 1080p | TAA only for photo mode and trailer frames |

## Tier 2: strong gain, budget it per preset

| # | Library | Gain | Cost / gate |
| --- | --- | --- | --- |
| 8 | `objects/Water.js` (planar reflection) | River mirrors the mandir, the Adiyogi and the sky like the Cycles frames | One extra half-res scene render: HD preset only, and only when the river is on screen |
| 9 | `objects/Reflector.js` | Puddle mirrors in the monsoon lane (lamps and signs upside down in the water) | Same as #8; a few small reflectors only when wet and close |
| 10 | `postprocessing/GTAOPass.js` | Physically based ambient occlusion (better grounding than our 8-tap depth AO) | ~1–2 ms at half res; could replace our AO in HD |
| 11 | `shaders/SubsurfaceScatteringShader.js` | Light through ears, fingers, leaves and the tarp at golden hour | Material-level, cheap; port into the toon patch |
| 12 | `objects/Lensflare.js` | Sun and lamp flares (the founder's lightning/glow references) | Few sprites |
| 13 | `misc/ProgressiveLightMap.js` | Baked soft shadows and AO into lightmaps for the static town | Heavy bake at load; better done offline (see Strategy below) |
| 14 | `objects/Sky.js` + PMREM | Physical sky that also lights `MeshStandardMaterial` props through IBL | One PMREM bake per hour change |
| 15 | `objects/GaussianSplat.js` | Photoreal captured props or set pieces (a real tapri, a real banyan) where rights allow | Sorting cost; few splats only |

## Strategy: let Blender light the town, let Three.js play it

The single largest jump toward the Cycles frames is to **bake Cycles lighting into lightmaps**
(AO + indirect, per hour bucket: dawn, noon, golden, night) from the same GLB export
(`tools/export_blend.mjs`), and load them in roam as `aoMap`/`lightMap`. Runtime cost is one texture
read; quality is Cycles' own bounce and contact shadows. Pair it with #1 (probes) for moving people.

## WebGPU-only (phase 2, if we move roam to WebGPURenderer + TSL)

`webgpu_volume_lighting*` (true volumetric light shafts through fog, the Cyberpunk-India look),
`webgpu_custom_fog_scattering`, `webgpu_postprocessing_ssr_stochastic`, `webgpu_upscaling_taau`,
`webgpu_compute_particles_rain` (millions of GPU raindrops), `webgpu_tsl_procedural_terrain`,
`webgpu_postprocessing_sss`, `webgpu_volume_cloud`. This is a rewrite of `post.js`, `detail.js` and the
fog chunk into TSL, so it is a separate project, not a tweak.

## Order of work

1. Light-probe grid (#1) and cascaded sun (#2): the lighting foundation everything else sits on.
2. Grass and moss scatter (#3, #4) plus decals (#5): the "lived in" detail layer.
3. AA (#7) and LUT grading from the references (#6).
4. Water and puddle reflections (#8, #9) for the HD preset.
5. Cycles lightmap bake (Strategy).
