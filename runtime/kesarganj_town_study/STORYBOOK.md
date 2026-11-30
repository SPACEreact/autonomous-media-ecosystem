# Storybook ghat • translating the approved painting into 3D

The founder approved the **painted direction** and requested its feel in 3D. This opt-in parcel is the first 3D translation, not an approved game look. The painting is not used as a backdrop, projected texture, or geometry input. The saved 2D target can be regenerated separately with art/paint_ghat.py and an SVG renderer.

| In the painting | In the 3D set |
| --- | --- |
| The huge peepal opens like a curtain | One tapered trunk, separate roots, curved branches and folded leaf meshes. The second camera moves clear of that canopy. |
| Aged steps turn along the bank | Curved physical stone risers, with smooth worn courses and broken light at the edges. Centerline tread heights under Rhea match the original. |
| One warm broken band of light | A world-space reflection mask plus thin strokes on the water surface. They foreshorten with the camera; the still image is not sampled. |
| Depth without too much detail | Real ridges recede in three muted green ranges. A refined ribbed shikhara stays on the temple footprint, and the original Rhea model is retained. |

## Run

Build the wet-stone study and then the baked Rhea scene as in RHEA_GHAT.md. Use the locally authorized character GLB; no new asset install is needed.

    blender -b /tmp/rhea-ghat/rhea-stair.blend -t 9 --python-exit-code 1 --python storybook_ghat.py -- /tmp/storybook --final

Opens one editable scene, including both cameras and the existing Rhea action, and renders two PNGs. Omit --final for faster smaller images; add --skip-render to save the opt-in .blend and QA report without rendering. The sculpted ground here is a visual layer; the old tread mesh is hidden and retained solely for comparison, not used for the new images.

Accepted style reference: warm water surrounded by restrained cools, staggered depths, and the giant peepal as a frame. No new character design, arbitrary fantasy glow, or exact pixel copy. Judge the image at thumbnail size first. The fixed geometry/path and preserved original body motion are not style approval. No main/Pages changes, real-time shader baking, or playable release.

Validation: 120 lane probes plus 6,104 downward raycasts from actual evaluated shoe vertices across the 56-frame animation. Early beside-edge samples exposed the original 17.5 mm tread overlap; the new mesh now preserves that overlap on the central portion of the steps. Maximum old/new support delta at the shoe samples is below 0.001 mm. This is a check of the animated center lane in Blender, not player or whole-scene collision validation.
