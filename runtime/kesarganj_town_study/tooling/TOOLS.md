# Which references help the river town?

Ten tools across the supplied screenshots. This is a selection note and a measured export baseline, not an instruction to install everything. No upstream code or reference screenshots are included; the working stack remains Blender and Three.js.

| Tool | Decision for Kesarganj | What would make it worth using |
| --- | --- | --- |
| [Material Maker](https://rodzill4.github.io/material-maker/doc/export.html) | **Try offline.** Export color and roughness for rain-darkened ghat stone, with slight normals only if they hold up at phone size. Use the same maps in Blender and Three.js; no Godot runtime. | Judge one matched ghat shot and its blurred thumbnail. Look for wet/dry value separation and subdued warm/cool shifts, not indiscriminate grit. Add plaster or moss only after stone earns its place. |
| [meshoptimizer / gltfpack](https://meshoptimizer.org/gltf/) | **Try on a single export cell.** Split distant forest into cullable cells and cut distant canopy geometry separately from compression. Do not pack colliders, landmarks, stairs, or skins as if they were disposable art. | Compare transfer size, triangle counts, decoded bounds and named anchors, then actual phone decode and frame times. Keep the decoder-free asset until it passes. |
| [Recast / Detour](https://github.com/recastnavigation/recastnavigation), [WebAssembly port](https://github.com/isaac-mason/recast-navigation-js) | **Trial for NPC routes after the first playable ghat.** Bake a small navmesh from collider geometry. Keep ferry state separate; never add a normal walking link across the river. | Two people pass a corner, stairs succeed, unreachable destinations fail clearly, and walking cannot reach the temple. Compare with Roam's current grid. Recast does not animate knees or plant feet. |
| [ozz-animation](https://github.com/guillaumeblanc/ozz-animation) | **Defer.** Skeletal sampling, blending and format conversion, not authored motion. The cast has skins but no clips. Author in Blender and use baked glTF clips in Three.js. | Revisit only if runtime sampling for many characters becomes a measured bottleneck after motion is authored. |
| [Jolt](https://github.com/jrouwe/JoltPhysics) | **Defer.** Useful if a moving boat, hand props, or rigid-body contacts justify another physics layer. Not a replacement for gait, planted feet or boarding animation. | Test boarding on a moving deck in an isolated slice before replacing existing walker collision. |
| [Terrain3D](https://github.com/TokisanGames/Terrain3D) | **Technique reference.** Height-aware material blends, regional detail levels, foliage instances. An editable terrain system for Godot, not a drop-in. | Keep the hand-drawn river and landmark positions. No engine migration. |
| [Effekseer](https://github.com/Effekseer/Effekseer) | **Defer.** A real effect editor with WebGL support, but a sparse instanced effect is simpler for fireflies and a subtle boat wake. | Revisit when one more complex effect needs reuse in several scenes. |
| [FastNoise2](https://github.com/Auburn/FastNoise2) | **Maybe offline.** Noise could enrich hill silhouettes or vegetation bands outside the authored core. It should not move banks, steps or lanes. | Evaluate if baking is slow at larger scale or terrain silhouettes look repetitive. |
| [Voxel Tools](https://github.com/Zylann/godot_voxel) | **Skip.** Digging and volumetric terrain are not in the brief. Model underpasses or roots as explicit meshes. | Revisit only if editable terrain or extensive tunnels become core mechanics. |
| [bgfx](https://github.com/bkaradzic/bgfx) | **Skip.** A renderer library, not an art pass or a complete engine. | No benefit demonstrated for the current web target. |

## Measured baseline: do not ship the raw scout to a phone

Blender 4.3.2 geometry-only export from the town study: **32,257,128 raw bytes**, **9,226,810 gzip-6 bytes**, **515,688 triangles**, **35 primitives**, and **zero baked textures**. Eight leaf meshes account for **313,824 triangles (61%)**. The shared wood batch adds 124,800 triangles; it includes branches and architecture. Distant foliage is the first place to cut geometry, not the ghat stairs or Rhea's silhouette. Gzip is an offline proxy, not a browser transfer result. These are asset primitives, not measured GPU draw calls; no characters, material bakes or fog are included.

From this folder, with the original study built:

    blender -b '/path/to/Kesarganj - Town Blockout.blend' -t 8 --python-exit-code 1 --python export.py -- /tmp/town-static.glb
    python3 glb_budget.py /tmp/town-static.glb

With a version-pinned upstream gltfpack, proposed experiment for one **static forest cell only**:

    gltfpack -i forest-cell.glb -o forest-cell-packed.glb -c -kn -km -ke
    python3 glb_budget.py forest-cell.glb forest-cell-packed.glb

This is a follow-up, not a measured gltfpack result. Preserve named anchors, verify decoded geometry, and configure [the Three.js Meshopt decoder](https://threejs.org/docs/pages/GLTFLoader.html#setMeshoptDecoder) before a runtime test. First compare packing without aggressive simplification. Change distant triangle counts separately to tell transfer wins from render wins.

## Order of work

1. **Look:** one original stone material in the existing river-light shot. The water remains the dominant bright shape; the stone should not steal attention.
2. **Motion:** the real Rhea model, one walk/stop/turn and down-step, filmed at eye level. Require contact at actual tread height, planted shoes, and visible weight transfer. Navigation and physics comparisons do not replace this test.
3. **Scale:** split woodland into cullable chunks and compare a lighter far canopy against the baseline. Add Recast only if the existing walking routes cannot reliably handle the new layout and blocking actors.
