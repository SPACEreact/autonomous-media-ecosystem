---
name: motion-web-stack
description: Unified runtime guide for GSAP, Motion, Rough.js, Theatre.js, React Three Fiber, three.quarks, Three.js, Manim, and Remotion across all channels without Blender.
---

# Motion Web & Procedural Runtime Stack (`motion-web-stack`)

Unified animation runtime installed locally in `runtime/motion_kit/` and bridged from `C:\godmode-25d-anime-studio\node_modules\three` (Zero Blender Policy — `ahujasid/blender-mcp` is excluded by CEO directive).

## Local Runtime Paths
- `runtime/motion_kit/node_modules/gsap/dist/gsap.min.js` — Deterministic paused timeline scrubbing (`gsap.timeline({ paused: true }).time(tSec)`) for headless Playwright frame capture.
- `runtime/motion_kit/node_modules/roughjs/bundled/rough.js` — Hand-drawn charcoal/chalk/marker SVG and Canvas diagrams with fixed `seed` for zero frame jitter.
- `runtime/motion_kit/node_modules/motion` — Spring & gesture physics curves.
- `runtime/motion_kit/node_modules/@theatre/core` — Multi-track keyframe choreography.
- `runtime/motion_kit/node_modules/three.quarks` — Three.js GPU particle emitters (embers, petals, sparks, mist).
- `C:\godmode-25d-anime-studio\node_modules\three` — Core Three.js WebGL 2D/2.5D/3D engine.
- `runtime/motion_kit/vendor/` — Lightweight local code extracted from `sakuga-vfx`, `pixelfx`, `line-art-animation`, and `mg-styles-15`.

## Reference Toolkits (Trusted Catalog)
- **React Three Fiber** (`pmndrs/react-three-fiber`) — Declarative Three.js component scene graphs.
- **Manim** (`ManimCommunity/manim`) — Exact mathematical equation & chart choreography reference.
- **Remotion** (`remotion-dev/remotion`) — React frame-exact video composition reference (mirrored locally with Playwright + `ffmpeg` + `-14 LUFS` audio mastering).

## Deterministic Render Rule
Never use wall-clock `requestAnimationFrame` delta timing in rendered reels. Every visual library (`gsap`, `roughjs`, `three`, `three.quarks`) must be driven strictly as a pure function of `tSec` exposed on `window.renderAt(tSec)`.
