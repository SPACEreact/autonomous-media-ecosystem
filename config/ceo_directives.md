# CEO Directives & Tier 0 Governance

**Executive Sponsor:** CEO (Human Founder)  
**Chief Orchestrator:** COO Agent (Tier 1)  
**Infrastructure Baseline:** Google Ultra Subscription (Consolidated Stack)  
**Status:** Phases 1–3 Initialized — Pending CEO Sign-Off for Phase 4 Pilot Batch

---

## 1. Strategic Mandate & Dual-Engine Commercial Flywheel
1. **Audience Showcase & Ad Revenue:** Operate four foundational high-trust automated media channels (`01_tech_lifestyle_news`, `02_ai_storytelling`, `03_bhakti_spiritual`, `04_finance_wealth`) that earn organic reach, watch time, and platform ad revenue while serving as live proof-of-work portfolios.
2. **Brand Collaborations:** Leverage niche authority to attract sponsors across consumer tech, SaaS, publishing/IP, faith-tech, and fintech verticals.
3. **B2B Video-Ad Subscription:** Convert inbound viewers and outbound prospects into recurring subscribers using isolated client production instances (`clients/<client_slug>/`) running the exact same automated pipeline.

---

## 2. Mandatory CEO Approval Gates (Tier 0)
No Tier 1–3 agent may bypass these gates:

| Gate ID | Trigger | Required CEO Action |
|---|---|---|
| **GATE-01** | New channel launch (`spawn_channel.py` -> pilot batch) | Review pilot QA batch & sign off before public publishing |
| **GATE-02** | B2B subscription pricing & custom contracts | Approve tier pricing below and any non-standard SOW |
| **GATE-03** | Copyright & IP clearance (`02_ai_storytelling`) | Approve any non-public-domain licensed IP |
| **GATE-04** | Skill-Finder Escalation (`ceo_escalation_rules.json`) | Explicit sign-off for paid external accounts, irreversible publishing permissions, or legal/financial commitments |
| **GATE-05** | Strategic brand collaborations | Approve sponsor category fit, fee floor, and disclosure terms |

---

## 3. B2B Video-Ad Subscription Pricing Placeholders
> **Action Required (`[CEO_DECISION_REQUIRED]`):** Confirm or adjust monthly pricing, deliverables, and SLA commitments before activating Phase 5 inbound/outbound sales capture.

| Tier | Target Client | Monthly Price | Included Deliverables | Turnaround / Revision Policy |
|---|---|---|---|---|
| **Starter** | Solo founders, indie faith-tech / SaaS creators | `[CEO_DECISION_REQUIRED: e.g., $499/mo]` | `[CEO_DECISION_REQUIRED: e.g., 4 short-form video ads/mo]` | `[CEO_DECISION_REQUIRED: e.g., 48h / 1 revision]` |
| **Growth** | Funded startups, fintech & consumer tech brands | `[CEO_DECISION_REQUIRED: e.g., $1,499/mo]` | `[CEO_DECISION_REQUIRED: e.g., 12 video ads + A/B hooks]` | `[CEO_DECISION_REQUIRED: e.g., 24h / 2 revisions]` |
| **Enterprise** | Multi-brand agencies, publishers, financial institutions | `[CEO_DECISION_REQUIRED: e.g., Custom $3,500+/mo]` | `[CEO_DECISION_REQUIRED: e.g., Dedicated daily cadence + custom character sheets]` | `[CEO_DECISION_REQUIRED: e.g., Priority SLA]` |

---

## 4. Channel Legal, Copyright & Compliance Boundaries
- **`01_tech_lifestyle_news`:** Verify factual claims against primary sources/URLs; disclose any sponsored segments clearly.
- **`02_ai_storytelling`:** Strictly **public-domain works** (pre-1928 US / verified expired copyright globally, or explicit public-domain classics such as *Sherlock Holmes*, *Panchatantra*, *Frankenstein*, *The Art of War*) unless written license clearance is approved under **GATE-03**.
- **`03_bhakti_spiritual`:** Uphold devotional reverence, cultural accuracy, and non-sensationalist tone; prohibit clickbait fear-mongering, miracle-cure claims, or disrespectful visual depictions.
- **`04_finance_wealth`:** Mandatory educational / non-financial-advice disclaimer in both script narration/captions and description metadata; prohibit guaranteed return claims or personalized investment directives.

---

## 5. Operational KPIs & Daily CEO Digest Cadence
- **Digest Cadence:** COO compiles `agents/tier1_orchestrator/daily_digest_template.md` daily at `09:00` local time.
- **Core Metrics Tracked (`loops/metrics.jsonl`):** Research brief acceptance rate, first-pass QA gate pass rate, cost/latency per stage, post-publication retention & CTR, inbound/outbound B2B lead conversions, and weekly Skill-Finder self-expansion audit count.

---

## 6. Pending Phase 4 Launch Decisions (`[CEO_DECISION_REQUIRED]`)
1. Confirm exact display names / handles for the 4 launch channels (currently using blueprint placeholders).
2. Confirm B2B pricing placeholders in Section 3.
3. Authorize Phase 4 live execution: run Loop 1 (`run_research.py --live`) and produce **1 pilot video per channel** (4 total) for CEO review before any external publishing.

---

## 7. Command Center Budget, R&D & Talent Gap Governance
- **Extra Monthly Tool Acquisition Cap:** **INR 5,000 / month** hard cap (excluding baseline stack: Google AI Studio, ChatGPT, and Adobe Creative Cloud).
- **Open-Source First Mandate:** Free, open-source software and GitHub repositories remain Tier-1 infrastructure; any paid proposal requires proving free tools/local hardware fall short, exact INR/month impact, and projected speed/quality ROI.
- **Zero-Blender Policy:** All 3D workflows (`3d-animator`, `threejs-25d-playbook`, `vfx_juice_8_steps_shaders.js`, `idol-3d-splat`) execute exclusively via Three.js/WebGL and Playwright (no Blender runtime or MCP).
- **Multi-Angle Autonomous Cinematography:** Storytelling (`02_ai_storytelling`) blends Wide, Medium, Low/High, and Close-Up camera angles driven deterministically.
- **Mass-Market India Finance (`04_finance_wealth`):** Practical, realistic "Golden Mantras" tailored cleanly across Tier 3, Tier 2, and Tier 1 viewers without extreme deprivation clickbait.
- **5th Channel Reserved Slot & 6-7 Month HR Roadmap:** A 5th vertical slot remains ready under the 5-Manager architecture, while `loops/knowledge_loop/talent_gap_log.json` tracks repeated creative/localization bottlenecks for future Freelance vs. Full-Time hiring proposals.


## 8. Founder visual references and editorial judgment

Founder reference drops teach the studio what feels right. Learn the underlying purpose of the visual and recommend where it belongs; a bare reference does not assign a build. The studio can use different techniques for different moments while preserving each channel's identity.

- **Storytelling:** Use scenery, depth, framing, and held motion to reveal what matters at the right moment.
- **Finance and tech:** Use tactile animation to explain; do not let ornament distort quantities, labels, or real product behavior.
- **Bhakti and mood-led scenes:** Use atmosphere to support the subject and the intended feeling, with restraint.

When a build is requested, prefer a current capability or proven recipe and choose the smallest test that answers the editorial question. Existing launch, rights, spending, and publishing gates are unchanged. See the [studio visual playbook](../knowledge/playbooks/studio_visual_reference_playbook.md).
