# Kesarganj • River reveal

One opt-in painterly camera shot, staged on the wet-stone ghat and the original baked Rhea action. This is a style approval candidate, not the old movement-test camera and not a live browser build. Keeps the town's sketch topology and temple location.

**Composition.** A single warm pool on the river is the primary event. The near bank and overhanging leaves read as dark shapes. The opposite jungle and temple sit behind a thin layer of river haze. Rhea comes out from behind the tree, then crosses the lower part of the river light. The 31 mm portrait camera moves sideways less than 0.6 m; it does not chase every landmark.

**Surfaces.** Original scale-aware brushlike variation on bark, moss and water; warm color confined to the bright water mask; off-camera cool fill on Rhea without changing her skin or clothing. Hand-cut sandstone remains. Cut the cosmetic ground mesh back where it crossed the stone in the portrait frame. Do not change the stair solids or Rhea's action just to fix the image.

**Rejected versions.** The first angle pointed at the rail and dock, so the river had no composition and the temple was missing rather than withheld. The second aimed up the river but showed terrain intersecting stair edges. The final staging moved the camera a little higher, cleared the apparent edge, and checked the beginning, middle and end.

## Render

Use the original Rhea model and the baked rhea-stair.blend from RHEA_GHAT.md. No network assets or additional libraries in Blender.

    blender -b /tmp/rhea-ghat/rhea-stair.blend -t 10 --python-exit-code 1 --python river_reveal.py -- /tmp/reveal --preview
    blender -b /tmp/reveal/river-reveal.blend -t 10 --python-exit-code 1 -o /tmp/reveal/frame- -a
    ffmpeg -framerate 24 -start_number 1 -i /tmp/reveal/frame-%04d.png -vf 'nlmeans=s=6:p=5:r=9,hqdn3d=2.2:1.7:3.7:3' -c:v libx264 -crf 17 -pix_fmt yuv420p -movflags +faststart /tmp/reveal.mp4

This is a short, silent cinematic shot rather than a complete scene. The still-frame visual treatment is a candidate for approval. The walk uses the existing verified five plants; performance timing, the approach from the gully, and boat interactions are not demonstrated in this clip. No deployment or changes to the base study.

The shot was checked by comparing world coordinates of all 163 posed joints across all 56 frames and the ghat tread vertices against the unstyled movement study. The checksums matched exactly. This comparison does not claim engine runtime parity or boat collision verification.
