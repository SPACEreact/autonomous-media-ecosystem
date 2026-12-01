# Autonomous Media Ecosystem & Video-Ad Agency

## Start here: the shared media factory

Use [the factory runbook](docs/factory.md) for the root `run_research.py` and
`run_production.py` entry points, SQLite, and the Bhakti cache replay.
Everything below is retained for historical context and legacy prototypes;
it is not the active factory runtime.


End-to-end architecture for a self-expanding, multi-channel AI video network and B2B subscription service, powered by the Google Ultra subscription and initialized by Antigravity.

## Commercial Flywheel
1. **Audience Showcase & Ad Revenue** — Automated multi-channel publishing across high-retention niches builds organic reach, watch time, and recurring ad revenue.
2. **Brand Collaborations** — Niche authority attracts sponsors across consumer tech, faith-tech, fintech, and storytelling IP.
3. **B2B Video-Ad Subscription** — Viewers, founders, and brand partners subscribe to the automated video-ad system via isolated client instances.

## Directory Map
```text
autonomous-media-ecosystem/
├── .agents/skills/skill-finder/       # Antigravity Skill-Finding Skill
├── config/
│   ├── ceo_directives.md              # Tier 0 mandate, pricing placeholders & gates
│   ├── google_ultra_stack.md          # Mapping of Google Ultra tools to pipeline stages
│   ├── skill_registry.json            # Live index of approved & discovered skills
│   └── schemas/                       # JSON schemas for handoffs, channels, briefs, QA, gaps
├── agents/
│   ├── ROSTER.json                    # Machine-readable Tier 0–3 hierarchy
│   ├── tier1_orchestrator/            # COO persona, routing rules, daily digest template
│   ├── tier2_heads/                   # Research, Creative, Growth, B2B Sales, Systems
│   └── tier3_specialists/             # Scriptwriter, Visual/Anim, Audio/Voice, QA, Outreach
├── channels/
│   ├── 01_tech_lifestyle_news/        # Tech News & Lifestyle
│   ├── 02_ai_storytelling/            # AI Storytelling (public-domain novel serialization)
│   ├── 03_bhakti_spiritual/           # Bhakti & Spiritual
│   ├── 04_finance_wealth/             # Finance & Wealth
│   └── _channel_template/             # Modular blueprint for spawning new channels
├── clients/
│   └── _client_template/              # Isolated workspace template for B2B subscribers
├── loops/
│   ├── common/                        # Shared schema validator & JSONL metrics logger
│   ├── research_loop/                 # Loop 1: Continuous signal ingestion & scoring
│   ├── production_pipeline/           # Loop 2: Script -> Visual -> Audio -> QA Gate
│   ├── client_loop/                   # Loop 3: B2B prospecting & client spawning
│   └── skill_finder/                  # Self-expansion engine, sandbox & channel spawner
└── tests/
    └── test_ecosystem.py              # Automated validation & sandbox tests
```

## Quickstart CLI Commands
Run all commands from the repository root (`autonomous-media-ecosystem/`):

```powershell
# 1. Run automated verification suite
python -m unittest discover -s tests -v

# 2. Loop 1 — Continuous Research Loop (dry-run vs live)
python loops/research_loop/run_research.py --channel all --dry-run
python loops/research_loop/feedback_ingestor.py --channel 01_tech_lifestyle_news --watch-time 64.5 --ctr 7.2 --sentiment 0.85

# 3. Loop 2 — Automated Video Production Pipeline (dry-run vs live)
python loops/production_pipeline/run_pipeline.py --channel 01_tech_lifestyle_news --brief <path-to-brief.json> --dry-run
python loops/production_pipeline/qa_gate.py --channel 04_finance_wealth --brief <brief.json> --script <script.md>

# 4. Loop 3 — Client Acquisition & Fulfillment
python loops/client_loop/outbound_prospector.py --channel all --dry-run
python loops/client_loop/spawn_client.py --slug acme-fintech --name "Acme Fintech" --vertical fintech --tier growth

# 5. Self-Expansion — Skill-Finding Skill & Channel Spawner
python loops/skill_finder/skill_finder.py audit
python loops/skill_finder/spawn_channel.py --slug 05_health_longevity --name "Health & Longevity" --niche "Evidence-based longevity habits" --tone "Calm, scientific, practical" --visual-style "Clean editorial motion graphics" --b2b-target "Digital health startups"
```

## Implementation Status
| Phase | Milestone | Status |
|---|---|---|
| **Phase 1** | Workspace & Governance | Complete |
| **Phase 2** | Agent Hierarchy Setup | Complete |
| **Phase 3** | Skill-Finder Activation | Complete |
| **Phase 4** | Research & Pilot Batch | Ready — Awaiting CEO Sign-Off |
| **Phase 5** | Launch & B2B Funnel | Scaffolded — Awaiting Phase 4 Review |

## Sync & Update From Anywhere
Keep skills, sunlit HD-2D visual identities (`config/channel_visual_identity_bible.md`), individual creator research agents (`agents/channel_creators/`), omnivore knowledge entries (`knowledge/`), and vision-loop parameter trajectories (`knowledge/vision_memory/`) synchronized across machines:

```powershell
# Clone anywhere
git clone https://github.com/SPACEreact/autonomous-media-ecosystem.git
cd autonomous-media-ecosystem

# Pull latest updates & restore JS motion dependencies
git pull
npm --prefix runtime/motion_kit install

# Vision Trajectory Memory & Omnivore Knowledge CLI shortcuts
python loops/vision_memory/trajectory_store.py audit
python loops/vision_memory/trajectory_store.py recommend --channel 04_finance_wealth --engine threejs_3d_animator_finance --aspect-ratio 9:16 --topic "daylight pixel diorama"
python loops/knowledge_loop/ingest_dump.py audit
```


## Visual references and local pixel replay

Use [the studio visual playbook](knowledge/playbooks/studio_visual_reference_playbook.md) for incoming visuals and the [founder-approved Ember Gantry recipe](knowledge/playbooks/ember_gantry_pixel_motion.md) for a reproducible code-only study. Open `runtime/pixel_motion/ember_gantry/pixel-launch.html` locally, or run the exporter with Node.js and FFmpeg:

```sh
mkdir -p scratch
node runtime/pixel_motion/ember_gantry/export.cjs scratch
```

The local replay uses no media APIs. The studio look is shared across channels; the example is not a channel launch or a replacement for individual visual identities.

### Render a portrait look from a storyboard

A *renderer* draws real frames. The studio preview renderer produces a 4-second
MP4 and PNG from the storyboard's channel ID, with optional per-scene palette
and effect overrides. This is a locally rendered style proof, not a final
episode or an interpretation of arbitrary prompt text.

```sh
python loops/production_pipeline/render_studio_preview.py --storyboard path/to/storyboard.json --out-dir scratch/studio-preview
node runtime/pixel_motion/studio/test.cjs
```

See the [renderer recipe](runtime/pixel_motion/studio/README.md)
and [credited visual reference](knowledge/visual_references/README.md).

## Kesarganj Playable Town (Blender + Three.js Monsoon Watercolor)

Canonical cast GLBs live in `assets/cast3d/` and the streamlined town pipeline lives in `runtime/kesarganj_town_study/`:

```powershell
# Verify layout & cast GLBs
python runtime/kesarganj_town_study/verify.py assets/cast3d

# Build all 6 Blender stages, pack Three.js Monsoon Watercolor build, run all 6 Node tests, and generate gzip Pages bundle
python runtime/kesarganj_town_study/roam/build.py --out out/playable-town --pages-dir out/gh-pages-dist
```

For cloud GPU Cycles OptiX renders and remote QA, open `runtime/kesarganj_town_study/roam/kesarganj_colab_gpu.ipynb` on Google Colab (L4/A100).
