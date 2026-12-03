# Blender diorama render

Renders the town in Cycles from the game's diorama camera.

1. Serve the packed game on `http://localhost:8822/index.html` (with `models/` beside it).
2. `node export_scene.cjs <outdir>`: exports world-space meshes, colours, UVs, textures and the diorama camera to `scene.json`, `scene.bin` and `tex*.png`. It also saves `game_view.png` for comparison.
3. `node capture_ground.cjs <outdir> 50 168 110 2048`: captures the painted ground (wash textures, spline paths) from a top-down orthographic-like camera and saves the projection to `ground_cam.json`.
4. `SX=42 SZ=55 blender -b --python blend_diorama.py -- <outdir> <out.png> <samples> [percent]`: builds the scene, projects the ground capture back onto the terrain, and renders with a sun, Nishita sky, depth of field and Standard view.

Renders and exports stay outside the repository.
