# Studio Visual Identity & Individual Creator Bible (Sunlit HD-2D × Three.js)

> **Executive Mandate:** Bright cinematic daylight as the channel default, handcrafted **32-bit HD-2D pixel art** generated via **Nano Banana (`gemini-nano-banana-2.1`)**, mounted inside **Three.js 3D depth** with warm **Kodak Portra / Fuji Velvia daylight color grading**, owned individually by four relatable human creators who research and front each channel.

---

## 1. Cross-Channel Aesthetic System (What Ties All 4 Channels Together)
1. **Daylight default (`is_dark_mode: false`):** Backgrounds live in sunlit morning/golden-hour values (`#F6EFE6`, `#FAF3E3`, `#F4E4CC`, `#F7F1E3`) with lifted cool-teal shadow floors and warm highlights—never black voids or generic purple/cyan neon.
2. **Tactile HD-2D Pixel Art (`THREE.NearestFilter`):** All custom props and world backdrops use crisp Nano Banana 32-bit pixel art sampled with `NearestFilter` so pixels stay sharp and handcrafted inside real 3D lighting, cast shadows (`PCFShadowMap`), and shallow optical DoF (`n=4` subframes).
3. **High-Threshold Highlight Bloom Only:** `bloom.threshold >= 0.96`, `bloom.strength <= 0.16` so bright sunlit plaster and paper never wash out into fog.
4. **Approachable Individual Ownership:** Every video feels like an independent, obsessed, friendly creator sharing craft over coffee/chai or a morning walk—never faceless corporate motion graphics.

---

## 2. Four Channel Identities & Individual Creator Research Agents

| Channel ID | Creator & Agent Doc | Niche Benchmarks Researched | Our Bright HD-2D Twist | Signature Palette |
|---|---|---|---|---|
| `01_tech_lifestyle_news` | **Rhea Kapoor** ([rhea_kapoor.md](../agents/channel_creators/rhea_kapoor.md)) | MKBHD, Cleo Abram, Tech Burner | **Sunlit Tactile HD-2D Tech Desk** (oak desk, open morning window, pixel gadget holograms) | Cream `#F6EFE6`, Oak `#E6D3B8`, Teal `#1E7A7A`, Coral `#E86A4A` |
| `02_ai_storytelling` | **Kabir Sen** ([kabir_sen.md](../agents/channel_creators/kabir_sen.md)) | Kurzgesagt, Fern, Indie Pixel Essayists | **Golden-Hour Ghibli × HD-2D Pixel Storybook** (coastal cliffside study, sunlit miniature worlds) | Linen `#FAF3E3`, Cerulean `#5BA4CF`, Terracotta `#C85A32`, Moss `#5E8048` |
| `03_bhakti_spiritual` | **Aarav Shastri** ([aarav_shastri.md](../agents/channel_creators/aarav_shastri.md)) | Epified, Hyper Quest | **Brahma-Muhurta Sunlit Courtyard HD-2D** (morning carved sandstone courtyard, lotus pond, bright marigold glow) | Sandstone `#F4E4CC`, Apricot `#FCE7CE`, Saffron `#E68A2E`, River Teal `#2A8C82` |
| `04_finance_wealth` | **Vikram Mehta** ([vikram_mehta.md](../agents/channel_creators/vikram_mehta.md)) | Humphrey Yang, Labour Law Advisor, Ankur Warikoo, Sharan | **Sunlit Chai-Table Tactile Ledger HD-2D** (morning balcony table, pixel cutting chai, 3D voxel coin towers) | Paper `#F7F1E3`, Teak `#E5C9A1`, Emerald `#1B8A5A`, Brass `#D49B2A` |


## 3. Founder-approved pixel motion baseline

The [studio visual playbook](../knowledge/playbooks/studio_visual_reference_playbook.md) defines how to read incoming references and craft original looks. The common standard is crisp pixel construction where appropriate, selective dithering, readable depth, an intentional palette, and purposeful motion. The daylight system above is the default for channel identity. An intentional dusk, interior, or low-light scene may be used for a specific beat when the focal subject stays readable, as in the approved [Ember Gantry study](../knowledge/playbooks/ember_gantry_pixel_motion.md). A new reference is not approval to change a channel's default palette.

The [machine-readable style contract](studio_visual_style.json) is loaded into the production storyboard before visual planning; compare the resulting shot to the contract rather than treating the prompt as proof of compliance.
