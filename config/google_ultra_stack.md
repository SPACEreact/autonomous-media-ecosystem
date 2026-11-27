# Google Ultra & Local Stack Mapping

**CLI Baseline Verified:** `gemini-api 0.4.6` (keyring authenticated), `python 3.13.7`, `ffmpeg`, `gdrive` plugin (OAuth2 connected).  
**Model Policy:** Use only current Gemini 3.5 / 3.8 / 4 / Omni 1.2 / Lyria 3.5 / Nano Banana 2.1 models. Never use deprecated `gemini-2.5-*`, `gemini-2.0-*`, or `gemini-1.5-*` models.

---

## Pipeline Stage Mapping

| Pipeline Stage | Owning Tier 2 / Tier 3 | Google Ultra / Local Tool | Exact Model / Agent ID | CLI / SDK Invocation Pattern |
|---|---|---|---|---|
| **1. Deep Trend & Competitor Research** | Head of Research | `gemini-api agent run` | `deep-research-preview-04-2026` | `gemini-api agent run "<query>" --agent deep-research-preview-04-2026 --background --jq ".id"` |
| **2. Rapid Signal Ingestion & Scoring** | Head of Research | `gemini-api generate` + `google_search` | `gemini-4-hydrogen` | `gemini-api generate "<prompt>" -m gemini-4-hydrogen --stream=false --body '{"tools":[{"type":"google_search"}]}'` |
| **3. Scriptwriting & Novel Adaptation** | Head of Creative -> Scriptwriter | `gemini-api generate` (structured JSON) | `gemini-4-neon` (complex) / `gemini-4-hydrogen` (standard) | `gemini-api generate "<prompt>" -m gemini-4-neon --stream=false --body '{"response_format":...}'` |
| **4. Character Sheets, Storyboards & Thumbnails** | Head of Creative / Growth -> Visual Director | `gemini-api image` | `gemini-nano-banana-2.1` | `gemini-api image "<prompt>" -m gemini-nano-banana-2.1 --aspect-ratio 16:9 --image-size 2K --out scene.png` (chain `-i ref.png` for character consistency) |
| **5. Animated Video Sequences** | Head of Creative -> Visual Director | `gemini-api video` / `gemini-omni-flash-api` | `gemini-omni-1.2-flash` | `gemini-api video "<prompt>" -m gemini-omni-1.2-flash --aspect-ratio 16:9 --resolution 1080p -i first_frame.png --out clip.mp4` |
| **6. Interactive 3D / Real-Time World Prototypes** | Head of Systems / Creative | `genie-4-live-world` / `threejs-25d-playbook` | `models/genie-4` | Google GenAI SDK `interactions.connect` (for interactive showcases) |
| **7. Voiceover & Multi-Speaker Dialogue** | Head of Creative -> Audio Producer | `gemini-api tts` | `gemini-3.8-flash-tts` | `gemini-api tts -f script_vo.txt -m gemini-3.8-flash-tts --voice Kore --out vo.wav` (`--multi-speaker` for dialogue) |
| **8. Soundscapes & Background Music** | Head of Creative -> Audio Producer | `gemini-api music` | `lyria-3.5` | `gemini-api music "<mood prompt>" -m lyria-3.5 --out bgm.wav` |
| **9. Captions & Subtitles** | Head of Creative -> Audio Producer | `gemini-api transcribe` | `gemini-3.5-transcribe` | `gemini-api transcribe -i vo.wav -m gemini-3.5-transcribe --format srt --out captions.srt` |
| **10. Assembly, Ducking & Mastering** | Head of Creative -> Audio/Visual | Local `ffmpeg` | `ffmpeg` (GPL build) | Concat scenes, mix `vo.wav` + ducked `bgm.wav`, mux/burn `captions.srt` into final MP4 |
| **11. Multimodal QA & Compliance Audit** | Head of Creative -> QA Auditor | `gemini-api analyze` + `qa_gate.py` | `gemini-4-neon` / `gemini-4-hydrogen` | `gemini-api analyze -i final.mp4 "<compliance audit prompt>" -m gemini-4-neon` + deterministic `loops/production_pipeline/qa_gate.py` |
| **12. Review Staging & Cloud Delivery** | COO / Growth / B2B Sales | `gdrive` plugin CLI | Google Drive OAuth2 | Upload pilot & client deliverables to CEO / client review folders |
| **13. Skill Sandboxing & Remote Agents** | Head of Systems | Local `sandbox_runner.py` + `gemini-api environments` | `antigravity-preview-09-2026` | Local isolated tempdir subprocess check; remote sandbox via `--agent antigravity-preview-09-2026` |

---

## Aspect Ratio & Resolution Standards
- **Long-form YouTube / Showcase:** `16:9` at `1080p` (`1920x1080`), escalating to `4k` only for flagship client or hero releases.
- **Shorts / Reels / Vertical B2B Ads:** `9:16` at `1080p` (`1080x1920`).
- **Source Clip Optimization:** Omni 1.2 Flash generates `3s–15s` clips (`3s–10s` for first/last frame transitions and extensions up to `30s` total); stitch multi-beat sequences cleanly via `ffmpeg`.

---

## Open-Source Visual & Motion Extensions (Zero Paid Software)
Cataloged in `loops/skill_finder/trusted_sources.json` and wrapped in `.agents/skills/stickman-explainer-director` & `.agents/skills/anti-slop-visual-direction`:

| Open-Source Tool (MIT) | Pipeline Role | Best-Fit Channels / Clients |
|---|---|---|
| `kaomei/stickman-video-director` | Director Mode planning, 3-beat clip pacing, continuity locks, `project.json` shot caching | `01_tech_lifestyle_news`, `04_finance_wealth`, `02_ai_storytelling` |
| `excalidraw/excalidraw` + `rough-stuff/rough` | Hand-drawn whiteboard concept diagrams & financial math visuals | `04_finance_wealth`, `01_tech_lifestyle_news` |
| `nextlevelbuilder/ui-ux-pro-max-skill` + `Leonxlnx/taste-skill` | Industry palettes, font pairings, anti-slop layout & contrast discipline | `01_tech_lifestyle_news`, `04_finance_wealth`, B2B clients |
| `magicuidesign/magicui` + `alchaincyf/huashu-motion` | Kinetic SaaS UI components & commercial launch-film pacing | `01_tech_lifestyle_news`, B2B SaaS & fintech client ads |
| `wheresryan22/anatomy` | Interactive isometric mechanical diagrams & working metaphors (SVG/Three.js, zero Blender) | `01_tech_lifestyle_news`, `04_finance_wealth`, B2B SaaS ads |
| `ToHD` (`https://tohd.video`) | Free unlimited local WebGPU Real-ESRGAN upscaler (720p → HD/4K, no watermark) | `02_ai_storytelling`, `03_bhakti_spiritual`, `01_tech_lifestyle_news` |
| `3d-animator` (`.agents/skills/3d-animator`) | Three.js 3D film kit: linear HDR, ACES, selective bloom, DoF, `CubicBezierCurve3` camera, `CanvasTexture` screens | `04_finance_wealth`, B2B SaaS/fintech 3D ads |

---

## 4-Channel Render Engine Matrix

| Channel | Engine ID | Visual & Motion Stack |
|---|---|---|
| `01_tech_lifestyle_news` | `sprite_anchor_hybrid` | Modular 2D AI sprite anchor (`eyebrows`, `eyes`, `mouth`, `nose`, `ears`, `pen_fidgeting`/`writing_notes`/`throwing_paper`) composited over real footage + `gemini-omni-1.2-flash` + code-generated `PIL` overlays |
| `02_ai_storytelling` | `stickman_cinematic` | Stickman Cinematic (`stickman-explainer-director` / `kaomei/stickman-video-director`) with 3-beat clip pacing, continuity locks, and 3-view character sheets |
| `03_bhakti_spiritual` | `bhakti_threejs_25d` | Reverent 2D devotional sprites (`gemini-nano-banana-2.1`) animated in deterministic Three.js 2.5D scenes (`threejs-25d-playbook` + Playwright/FFmpeg export) |
| `04_finance_wealth` | `python_code_finance` | 100% Python code-generated animated charts & data storytelling (`PIL` + `numpy` + `ffmpeg`, zero AI video credits) with baked-in disclaimer bar |

