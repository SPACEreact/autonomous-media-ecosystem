# Playable town milestone

The starting point was `64a01c2` on `kesarganj/river-town-layout`. Build with
`bash roam/build.sh /tmp/kesarganj` from the town-study folder. The build ran
from a detached clean worktree using Blender 4.3.2 and Node 24. It used the
checked-in Rhea source model. All generated files stayed outside the checkout.

| Area | Verified |
| --- | --- |
| Connected town | 22 walking landmarks and 23 route edges. Graph and collision tests include the grove, both pond banks, the station overlook, and both ferry approaches. The river cannot be crossed on foot. |
| Ferry | Regular round trip through the temple and east pool. A separate steering test drove both ways, aligned to both jetties and exited the boat. Movement stopped at the channel boundary. |
| Grove story | Chromium WebGL with a deterministic test clock exercised the house interaction, swept keyboard walk through the actual collision field, recording, escape, the phone scene, return to roam and reload. |
| Input and save | Chromium WebGL accepted WASD and emulated touch at 390×844. Both retained position across reload and toggled the camera HUD. Packaged UI tests also exercised the far-bank checkpoint and return to town. |
| Visual candidate | The same turnoff, vertical ghat and temple landing cameras were captured for baseline and Monsoon Gouache. Candidate settings are in `gouache.json`. The existing selected A palette is documented in the town study. |
| Environment | Fish and dolphin paths were sampled for two cycles inside the river. Fireflies appear as the scene enters evening. |

The frame-interval smoke test used Chromium WebGL with SwiftShader and 50
successive requestAnimationFrame callbacks at the turnoff. It measured
167 ms median and 483 ms p95 at 1000×650, and 67 ms median and 200 ms p95
at 390×844 with adaptive resolution. The two smaller medians relative to the
fixed-resolution run (233 ms and 100 ms) did not yield stable frame pacing.
These are software values. Hardware Android movement, extended play, thermal
performance and camera capture still need device access.

## Next milestone

Replace the solid-block hero houses with traversable interiors and connect
Vikram's balcony with a physical stair. Bring the four checked-in cast models
into the real-time view, starting with Kabir's tapri routine. Reuse Rhea's
planted-step rig study to measure gait at actual supports and bake collision-safe
routes for encounters. The game still needs those cast routines and the large
jungle animals. Keep the two river banks separated on foot and rerun the route,
story and save tests after each geometry change.
