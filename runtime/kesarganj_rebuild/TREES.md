# Peepal canopy study
The same painted grove and camera, with a tree-only geometry alternative. The original hard crown blobs are replaced by tapered forks, attached leaf sprays, a staggered canopy, and small sky openings. A measured keep-out zone clips candidate growth away from the porch and clears the finial silhouette. Existing trunk positions, colliders, scene blocking, temple, cameras and lighting are retained. Leaves around the seven hero trees have fuller branches and more sprays; farther trees use sparser geometry. This is authored differentiation, not a measured runtime LOD switch or a phone performance claim.

## Replay
Prepare the same assets as [the paint study](PAINTERLY.md), then:
```sh
blender -b assets/grove-look.blend --python paint_scene.py -- ./assets --peepals
node test.mjs
node verify-painted.mjs
node verify-peepal.mjs
```
**Peepal study** switches the painted browser scene to the alternate geometry. For fixed matched frames compare `?look=painted&frame=2.55&clean=1` with `?look=painted&trees=peepal&frame=2.55&clean=1`. The offline reference is frame 54 in the Blender scene. Compare the canopy from below and from the porch while walking before taking it live. Retain the default until reviewed.

## References
- [NParks: Ficus religiosa](https://www.nparks.gov.sg/florafaunaweb/flora/2/9/2915) for broad leaf bases and narrow tips. The shapes and placement here are handmade procedural geometry, not a scan.
- [Sand3D](https://sandflow.ai/sand3d/) as a reference for adjustable geometry written as code. No package or assets imported.
- The separate [main Roam forest](https://github.com/SPACEreact/autonomous-media-ecosystem/blob/ea3d7433f7552a26028a9461d567ce50bff3232a/runtime/kesarganj3d/impostor_forest.js) already has an eight-strip impostor path for distant trees. The reference screenshot's Godot results are not benchmarks for this project. If the new foreground shape is approved, bake farther cards from that same shape and measure overdraw on actual hardware separately.
