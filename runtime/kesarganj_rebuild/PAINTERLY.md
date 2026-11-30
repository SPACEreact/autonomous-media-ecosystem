# Grove art direction: monsoon gouache (candidate)
Keep the original set, same camera, and same gate interaction. Test **flat** and **painted** at frame 54 offline, or use `?look=flat&frame=2.55&clean=1` versus `?look=painted&frame=2.55&clean=1` on the same 9:16 browser viewport. These are two comparisons on their own respective cameras. Do not claim the Blender render is an in-game frame. This is not approved as the visual recipe.

## Visual targets
- **Near:** a laid path, not a glossy floor. Brush scumbling should be visible on wet slate without turning each stone into a high-contrast texture swatch. Puddles should not read as white rocks.
- **Middle:** porch is the warmest large value mass. Ochre plaster, clay and weathered timber respond distinctly under lantern light. Keep the gate bars and the figure silhouette legible.
- **Far:** cooler blue-green, lower contrast than the porch. Let texture fall away with distance. Never smear the entire image or hide contacts with a screen filter.
- Add coded pixel accents only where they signify something (e.g., phone recording, reflections, a deliberate glitch). Keep the default materials legible when the effect is off.

## Build
From the prepared rebuild (see README), add Python 3 with Pillow and NumPy, then:
```sh
python3 paint_tiles.py assets/swatches
blender -b assets/grove-look.blend --python paint_scene.py -- ./assets
node verify-painted.mjs
```
Eight repeatable original swatches use different directional strokes and hue ramps per material. Blender projects and embeds them into `grove-painted.glb`. The browser uses that same GLB and its own atmospheric lights; no extra dependencies, imported textures or post-process filter. The opt-in Look switch leaves the flat baseline available. Use locked `frame` only for repeatable comparison; normal walking uses the existing controls.

## References, not runtime dependencies
- [StarKnightt/world-taste](https://github.com/StarKnightt/world-taste): declare one hero composition, fix cameras, verify the differences visually. Do not ship references or install its code as a game dependency. Browser pass and motion acceptance remain separate from stills.
- [Atiya](https://github.com/prabinpebam/atiya): inexpensive shapes with material-specific surface direction, including bark and stone. In the grove, wood grain follows vertical projection and top-facing stone follows the ground plane. 
- [Beyond the Bend](https://github.com/perinchiang/beyond-the-bend): gouache washes and dry brush on geometry. Prioritize surface-bound marks over costly whole-screen painting.
