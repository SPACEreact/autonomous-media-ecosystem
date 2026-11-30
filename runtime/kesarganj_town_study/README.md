# Kesarganj: the river bend

A **provisional 3D layout and camera scout** translated from the founder’s sketch and written brief. This folder does not replace the live Roam town or designate an approved style recipe. The sketch’s topology is intentional; dimensions, architecture, and planting are editable.

- **Uphill:** highway bridge and turnoff → Rhea’s house → watchtower and garden.
- **Town:** clustered older houses; narrow gullies widen toward the edges. Kabir’s tapri sits by his house and below Vikram’s balcony. The tank sits on the town bank.
- **Downhill:** Aarav’s house → ghat and town jetty → river → opposite jetty and temple. The temple has no land route from town. The railway crosses separately; station access stays on the town side.
- **Landscape:** Dense trees outside the built core, planted garden beds, four separate pond basins, terraced waterfront. Lanes turn at terrain breaks and old property edges rather than wiggling cosmetically. Footings and paths are editable; this is not yet an architectural finish pass.

## Build and inspect

From this directory:

```bash
python3 verify.py
python3 atlas.py /path/to/output  # Pillow and DejaVu system fonts
blender -b -t 8 --python-exit-code 1 --python scene.py -- /path/to/output --save-blend
blender -b "/path/to/output/Kesarganj - Town Blockout.blend" --python-exit-code 1 --python geometry_check.py
```

Python uses metric east / uphill / elevation coordinates. `layout.json` is the source for the plan, render, and routing checks. Blender renders `01-town.png`, `02-gully.png`, and `03-ghat.png`. Add `--only 03-ghat` after the output directory for just the camera scout; `--no-render --save-blend` only saves the authored geometry. The project has no downloads, paid generators, or external textures.

The bridge and ferry access rules are tested in the authored route graph, **not** in a running game. The Three.js integration must enforce fenced transport crossings, boat boarding/disembarkation, land/water movement permissions and separate camera and actor collision. The height and tread test does not certify every doorway or street for a moving actor.

## Camera study: one dominant event

The ghat frame is about the **light across the river**, not an inventory of landmarks. Use a near-bank eye height of 1.67 m, a 39 mm lens, and asymmetrical canopy cropping. Bright water, close leaf shadow, the muted opposite bank, and light air behind the trees are the four large masses. The far shrine is deliberately small and softened; stair and blossom details sit low in frame. Favor visual separation from the forest reference (rooted silhouettes, gaps in the canopy, cool lower vegetation and warmer light), not a literal asset recreation. Evaluate the frame at thumbnail size and with a strong blur before adding detail. These are draft settings only; private source references are not included.

## Next integration gates

1. Hook ground and water surfaces into Roam, then automate the Rhea → chowk → ghat walk, two-stair transitions, crossing and return. Test Vikram’s balcony → tapri, Rhea’s window → tower, and Aarav’s preserved narrative views on the new terrain. Check arrival/departure at Platform 2. A bridge crossing is not a way to bypass the ferry.
2. Existing cast stays. On the four supplied local GLB assets, each has one 163-joint skin and no animation clips; `python3 verify.py /path/to/cast3d` repeats the read-only check. Start with Rhea: retarget to the existing skeleton, verify the skin on knees and shoulders, and bake walk/start/stop/turn, lands, and ghat step-up/down. Plant feet on actual surfaces using inverse kinematics, adjust hips, retain hand contact in boat boarding, match stride to travel speed, and test the decoded GLB animation locally. Do not replace the characters or call the bind pose a rigging success. [Blender’s glTF animation documentation](https://docs.blender.org/manual/en/5.1/addons/import_export/scene_gltf2.html) describes pose-bone export; Marmoset can [preview skeletal animation](https://docs.marmoset.co/docs/animation-getting-started/) but its [documented glTF pipeline](https://docs.marmoset.co/docs/gltf/) does not carry animation.
3. Add fish and a rare dolphin surfacing in deeper, unobstructed river reaches; keep boat collision independent of visual ripples. Place fireflies at sheltered wet edges just after dusk. Place tigers and elephants in distant forest cells, not on town streets; create sightline events and tracks instead of filling the frame with every species. Scale distance and density by camera use; deploy high-detail hero foliage only nearby. None of these motion or wildlife systems ships in this preview.
