# Kesarganj playable town

Extract the ZIP and open **Kesarganj.html** in a browser with WebGL2. The
playtest runs offline. It opens in free walking at the highway turnoff.

## Controls

- **Move** with WASD or hold the on-screen movement buttons. Drag to look.
- **Interact** with E or the on-screen action.
- **Film** with C or **Camera**. Drag to pan and use WASD to move with the
  HUD hidden. Press C or tap the top-right corner to restore the HUD and
  touch movement buttons.
- **Resume** by reopening the page in the same browser. Progress saves on
  land. Reloading mid-crossing returns to the last saved dock. A local HTTP
  server gives the build a stable origin for testing persistence.
- **Find a route** from the compass map. Choose **Guided route** at a named
  stop if you want route assistance. A labeled map fallback is available
  when WebGL2 is unavailable or with the `#map` URL fragment.

## River crossing

Use **Board ferry** at the ghat or temple jetty. You can explore the temple
climb and east jungle pool from the far landing, then board again to return
to town. The boat stays visible during boarding and disembarking.

Choose **Steer the ferry** to explore between the bridges. W and S row
forward and reverse. A and D steer. The touch buttons provide the same
controls. **Dock and step ashore** appears when a jetty is within reach.

## Rhea's Grove investigation

Walk to Rhea’s house and choose **Investigate the grove**.
Follow the trail from the watchtower and aim at the figure. **Record the figure**
appears when it is within range and in the frame. Run back along the trail after
it turns. The phone drops, its camera holds on the approaching Witness, then
the feed cuts and control returns to the player. Completion survives reload.
Use E or the on-screen interaction buttons. The story requires WebGL2.

## Build from source

Run from the town-study folder with Blender 4.3, Python 3 and Node.js.

    bash roam/build.sh /tmp/kesarganj

The script uses the checked-in Rhea GLB to reproduce the art pipeline. It
exports the playtest to `/tmp/kesarganj/roam/Kesarganj.html` and runs the
route, collision, UI, Grove, piloting and wildlife checks.

## Monsoon Gouache review build

The founder-selected A palette is the reference. The optional real-time
candidate adds directional shadows from the scene geometry and near-surface
pigment detail. It uses the same world, route, collision field and continuous
distance fog as the baseline.

    KESARGANJ_LOOK=gouache bash roam/build.sh /tmp/kesarganj-gouache

The settings in `gouache.json` are candidate settings awaiting visual approval.
For a matched comparison, use the turnoff looking south (yaw −π/2, tilt −0.05,
960×540), the 14th ghat-to-dock route sample (yaw 0.24, tilt −0.08, 540×960)
and the temple landing (yaw 3.68, tilt −0.03, 960×540). Compare at one second,
with the same time and camera on both builds.

### Soft Horizon candidate

Run the second look with the same geometry, cameras and time:

    KESARGANJ_LOOK=gouache-finish bash roam/build.sh /tmp/kesarganj-gouache-finish

`gouache-finish.json` records the candidate's fog, sky and lighting settings.
The horizon color feeds both the sky and distance fog. The shader moves the
river highlight into broken diagonal strokes, adds a darker near-water color,
and gives plaster and grass their own distance-filtered pigment. The sky adds
one triangle per frame and keeps the scene's triangle counts unchanged.

## Current limits

Walking uses a collision field from the rendered streets, approaches and
trails on each bank. The railway bridge is accessible through its overlook.
Hero house interiors, an accessible Vikram balcony, the four cast routines
and the large jungle animals are upcoming. See [ACCEPTANCE.md](ACCEPTANCE.md)
for the tested scenarios, software frame intervals and physical-device work
still required.

### Warm Turnoff candidate

    KESARGANJ_LOOK=gouache-turnoff bash roam/build.sh /tmp/kesarganj-turnoff

The reference pass warms direct light, cools shade, adds a layered southern
ridgeline outside the playable bounds, and gives the horizon broken clouds.
Compare at the turnoff using the Soft Horizon camera settings above. The
route and collision exports are byte-identical to Soft Horizon. The ridges
add 972 triangles, with no additional pedestrian destinations.

### Turnoff grass, vines and lighting candidate

    KESARGANJ_LOOK=gouache-verge bash roam/build.sh /tmp/kesarganj-verge

The seed in `gouache-verge.json` reproduces the rooted grass patches and
wall-projected foliage. A 128-by-192 world-space occlusion texture uses the
existing canopy and building meshes to resolve light and shadow on the road.
The path and collision files match Warm Turnoff byte for byte.
