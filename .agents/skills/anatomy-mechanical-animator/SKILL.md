---
name: anatomy-mechanical-animator
description: >-
  Use this skill when explaining abstract technical, SaaS, or financial systems
  (rate limiters, caches, OS background indexing, compounding engines, fintech
  ledgers) by turning them into deterministic animated isometric mechanical
  machines rendered with SVG, HTML, or Three.js/WebGL for Playwright + FFmpeg export.
---

# Anatomy Mechanical Diagram Animator

Adapts the open-source workflow from [wheresryan22/anatomy](https://github.com/wheresryan22/anatomy) onto our zero-Blender Playwright + Three.js + FFmpeg production stack.

## 1. Core Concept: Physical Working Metaphor
Never explain a system using static boxes and arrows when a physical mechanism makes the logic immediately obvious:
- **Background AI Indexing Drain (`01_tech_lifestyle_news`):** A battery reservoir with a constantly spinning hidden gear train until toggled off.
- **Compounding & Fee Drag (`04_finance_wealth`):** Dual geared waterwheels or compounding chambers where a `1%` leak valve visibly diverts capital over 20 cycles.
- **SaaS B2B Product Demos (`clients/`):** Pin-tumbler locks, routing conveyor switches, or synchronized mechanical valves showing the client's product solving chaos.

## 2. Deterministic Export Rules (Zero Blender)
1. Author self-contained HTML using crisp SVG layers or Three.js/WebGL isometric geometry.
2. Drive all gears, pistons, fluid levels, and camera moves deterministically via `window.renderAtTime(seconds)` (never `Math.random()`).
3. Capture frames via headless Chrome + Playwright and encode directly to H.264 MP4 via `ffmpeg`.
4. Optionally pass 720p exports through **ToHD** (`https://tohd.video`, local WebGPU Real-ESRGAN) when 4K client upscaling is needed at zero API cost.
