# Autonomous Media Ecosystem — Engulfed Production Arsenal (Zero-Blender Policy)

Consolidated registry of all animation frameworks, agent skills, VFX kits, and runtime libraries ingested from the CEO's X/Twitter arsenal drop.

## Explicit Exclusion
- **`ahujasid/blender-mcp` — EXCLUDED.** Per CEO directive (*"no blender tho... use three.js for 3d pipeline"*), Blender MCP is permanently excluded. All 3D scenes use Three.js (`C:\godmode-25d-anime-studio\node_modules\three` + `.agents/skills/3d-animator`), `three.quarks`, `idol-3d-splat`, and headless Chromium/Playwright.

## Installed Workspace Skills (`.agents/skills/` — 15 Newly Engulfed)

| Skill ID | Upstream Repo | Local Skill Path | Primary Channels |
|---|---|---|---|
| `line-art-animation` | `JDhruv14/line-art-animation` | `.agents/skills/line-art-animation/SKILL.md` | `02_ai_storytelling`, `01_tech_lifestyle_news` |
| `sakuga-vfx` | `finktheartist/sakuga-vfx` | `.agents/skills/sakuga-vfx/SKILL.md` | `01_tech_lifestyle_news`, `02_ai_storytelling`, `03_bhakti_spiritual` |
| `pixelfx` | `patch-gg/pixelfx` | `.agents/skills/pixelfx/SKILL.md` | `02_ai_storytelling` |
| `motionmaxxing` | `Tejashmakwana/motionmaxxing` | `.agents/skills/motionmaxxing/SKILL.md` | `01`, `02`, `04`, B2B clients |
| `reanimate` | `NiazMorshed2007/reanimate` | `.agents/skills/reanimate/SKILL.md` | `02_ai_storytelling`, Systems R&D |
| `hallmark` | `Nutlope/hallmark` | `.agents/skills/hallmark/SKILL.md` | `01`, `03`, QA Audit, B2B clients |
| `kubai-icons` | `kubai087/kubai-icons` | `.agents/skills/kubai-icons/SKILL.md` | `01_tech_lifestyle_news`, `04_finance_wealth`, B2B clients |
| `video-explainer` | `petergyang/video-explainer` | `.agents/skills/video-explainer/SKILL.md` | `04_finance_wealth`, Scriptwriter |
| `huashu-motion` | `alchaincyf/huashu-motion` | `.agents/skills/huashu-motion/SKILL.md` | `01_tech_lifestyle_news`, B2B clients |
| `taste-skill` | `Leonxlnx/taste-skill` | `.agents/skills/taste-skill/SKILL.md` | `01`, `04`, QA Audit, B2B clients |
| `impeccable` | `pbakaus/impeccable` | `.agents/skills/impeccable/SKILL.md` | `01`, `02`, `03`, `04`, QA Audit |
| `hyperframes` | `heygen-com/hyperframes` | `.agents/skills/hyperframes/SKILL.md` | `01`, `02`, `04`, B2B clients |
| `mg-styles-15` | `Vincentwei1021/mg-styles-15` | `.agents/skills/mg-styles-15/SKILL.md` | `01_tech_lifestyle_news`, `04_finance_wealth`, B2B clients |
| `idol-3d-splat` | `speridlabs/idol-sdk` | `.agents/skills/idol-3d-splat/SKILL.md` | `03_bhakti_spiritual`, `02_ai_storytelling` |
| `motion-web-stack` | `GSAP / Motion / Rough.js / Theatre.js / R3F / three.quarks / Three.js / Manim / Remotion` | `.agents/skills/motion-web-stack/SKILL.md` | All channels + B2B clients |

## Local Runtime Stack (`runtime/motion_kit/`)
- `runtime/motion_kit/package.json` (`gsap`, `roughjs`, `three.quarks`, `motion`, `@theatre/core`)
- `runtime/motion_kit/vendor/` (`sakuga-vfx`, `pixelfx`, `line-art-animation`); `mg-styles-15` lives once, in `.agents/skills/mg-styles-15`
- Shared Three.js bridge: `C:\godmode-25d-anime-studio\node_modules\three`
