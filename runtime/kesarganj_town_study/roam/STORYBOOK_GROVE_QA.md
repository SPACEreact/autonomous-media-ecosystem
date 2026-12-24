# Storybook Grove release gate (2026-12-24)

Himanshu chose this first playable story: Rhea investigates the grove, records the figure, doubles back, drops her phone, and the figure approaches before the picture glitches. Keep the same film beat while changing the look.

## Baseline evidence

- Pages source artifact: `de413f2fb2a1795d3bb45dc89f3a0fdb3844838f`; runtime pin `bd9dc63665f9c852ad2f6463a6d2b13054e2a04e`. Public loader and manifest fetched December 24. All 23 chunks SHA-256 matched `8191e8a2e5a8cc6e054d041a422a1ee27703b313a17e0f1b0e310237259cf53c`.
- Tested the exact reconstructed HTML on loopback with Chromium headless 159, ANGLE SwiftShader, 390 × 844 emulated mobile viewport, deterministic clock and low quality. Fresh context. This was not a physical-phone test or a complete remote asset test: the local mirror lacked external audio/cast/prop files.
- **Observed:** entry → Guided route → Rhea's house → Walk yourself → Investigate the grove. Physically moved through the collision-supported field via dispatched keyboard and pointer events, no position or story write. Reached tower, then Record the figure at [32.75, 120.242, 4.77]. Returned toward tower; at [34, 121, 4.83] story changed to ending and body gained phone-shot. Signal-lost appeared near the end. Deterministic steps advanced to complete and removed phone-shot. No new gameplay regression was established. Straight centerline following initially stuck at two edges; choosing a connected path in the baked field reached the objectives.
- **Not established:** first screenshot attempt timed out after 30 s; on a second complete quest run, same-page reload timed out after 90 s. These are software-browser test limits, not a confirmed phone bug. No frame-level claim about the approaching figure or actual return of movement, and no post-reload completion proof.

## Repeat for baseline and candidate

Serve the reconstructed game HTML and its authorized assets over HTTP. Run `node storybook-grove-smoke.cjs http://127.0.0.1:8000/game.html` from this directory with Playwright installed; set BROWSER_EXECUTABLE for a separate Chromium install. The portable harness is adapted from the observed run, syntax-checked, not yet fully rerun. It deliberately asserts completion, save and reload rather than treating timeouts as passes. Don't mutate quest/position to bypass input. The grid BFS chooses valid waypoints only. Keep the package hash for every run.

If reload hangs in software WebGL, record the actual localStorage checkpoint first, close the old browser, then open a fresh browser with the captured storage state and assert same pose and completed quest. This is a separate persistence probe, not physical device acceptance. After completion test actual movement. On a hardware-capable device also verify the low-angle framing and visible approach before glitch, sound/asset availability, and natural handoff back to Explore. Test touch on Android where available. Run ferry and collision checks and matched art captures for the proposed scene change. Keep the live deployment unchanged until the candidate is verified.
