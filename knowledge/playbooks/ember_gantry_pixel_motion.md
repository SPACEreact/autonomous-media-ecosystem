# Ember Gantry — pixel motion recipe (founder approved)

**Goal:** Match the upper reference's sharp block pixels, stepped sunset shading,
warm pools of light and intentional animation cadence without reusing its art or
Instagram interface. Built entirely with code. This is a dusk variant, not a
change to the studio's bright-daylight default.

## Reproduce
1. Open `runtime/pixel_motion/ember_gantry/pixel-launch.html` in a browser. It has no external dependencies. Scrub
   using the timeline and switch between “On twos” and “On ones”.
2. To export the exact drawing code from a terminal: install Node.js and FFmpeg,
   then run `node export.cjs .` from `runtime/pixel_motion/ember_gantry/`. The exporter also runs the
   timing and deterministic-frame checks. The resulting PNG is a still at frame
   52, just after ignition; the MP4 has no audio.
3. For a new scene, keep the canvas grid, palette logic, timing and scaling.
   Swap only the spatial layout, subject silhouettes, and shot beats. Recheck
   the silhouettes and readable light/dark separation at actual phone size.

## Settings worth keeping
- Author in integer coordinates on a 304×192 grid. Render polygons as integer
  scanline spans; draw outlines with Bresenham steps; never blur.
- Choose a limited palette by layer: plum sky, coral along the horizon, muted
  purple distant buildings, navy near silhouettes, and warm cream highlights.
  Use the 4×4 ordered dither matrix in the code to mix only adjacent colors.
  Keep some large flat shapes so the texture doesn't compete with the subject.
- Build the sky and skyline as a reusable plate. Move only the rocket, exhaust
  and smoke. Use seeds 45176 (city) and 12671 (smoke) for this exact study.
- Output 24 frames per second. Default to `floor(frame / 2) * 2`: two frames
  per pose, 12 poses per second. Use the time sequence in the HTML: anticipation,
  ignition at 1.35 s, lift at 2.45 s, departure and cut back to the pad.
- Scale 3× with nearest-neighbor to 912×576 (or another integer factor).
  Do not bilinearly resize for master export. H.264 is the phone preview;
  the PNG is a pixel-exact still. The export is landscape like the upper
  reference panel, not a finished vertical Reel.

## Check before approval
- Pause on the launchpad: the tower reads as a separate silhouette, the
  window is warm without soft blur, and the brightest pixels pull the eye
  to the rocket. Check the exhaust at ignition and the transition at liftoff.
- Verify the same seed/frame yields identical RGB data and adjacent held
  frames match; switching to on-ones gives distinct moving frames.
- Verified locally: headless drawing and button handlers via Node, still
  visually inspected, MP4 probed at 912×576, 24 fps, 192 frames, 8 seconds.
  Actual browser-device behavior was not separately exercised.
- Reference: user's upper screenshot from @science_in_8bit. Channel background:
  https://sciencein8bit.com/guide/. This study infers a visual technique from
  the reference; it does not claim to use the creator's actual production code.
- Recipe approved by the founder on 2026-11-27. This is not approval to publish a channel video.
