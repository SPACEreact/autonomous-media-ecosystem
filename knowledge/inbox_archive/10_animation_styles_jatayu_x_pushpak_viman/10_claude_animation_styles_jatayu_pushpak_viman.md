# 10 Animation Styles — Jatayu × Pushpak Viman (HyperFrames 9:16 & 16:9 Production Playbook)

**Source:** 13-page step-by-step animation guide uploaded by CEO.  
**Stack Adaptation (Studio Policy):** Rendered cleanly via workspace HyperFrames / Playwright + Three.js (`Zero-Blender Policy`, headless Chrome + FFmpeg, `-14 LUFS` audio mastering).

## Shot Architecture & Exact Beat Timing (5.0s Clips @ 30 fps = 150 frames)
Every style shares the exact same geometry/rig timing so cuts at **2.0s strike** align seamlessly across a 26-second vertical reel:
- **0.0–1.7 s:** Jatayu dives in from top right toward the golden Pushpak Viman sailing above a sea of clouds.
- **1.7 s:** Wings flare, talons thrown forward.
- **2.0 s · STRIKE:** Jatayu strikes the kalash on the three-tier shikhara; flash + feather burst + viman lurches/tilts and recovers by `3.0 s`.
- **2.0–5.0 s:** Jatayu beats wings and climbs away; small birds scatter after impact.

## Core Determinism & Safe-Zone Rules
1. **Pure Function of Time (`t`):** Zero cross-frame state mutation; any randomness MUST be deterministically seeded by frame/index hash.
2. **Shared Shapes Module (`shapes.js`):** Pushpak Viman (swan-neck prow, peacock-curl stern, pillared mandapa, 3-tier shikhara + kalash + saffron flag), Jatayu (white ruff, bald pink head), clouds, and flock birds share `(ctx, x, y, scale, poseParams)` across all 10 styles and both 9:16 / 16:9 aspect ratios.
3. **Instagram / Shorts Safe Zone (9:16, `1080x1920`):** `x: 60–960`, `y: 250–1500`.
4. **YouTube Title-Safe Zone (16:9, `1920x1080`):** `x: 192–1728`, `y: 108–972` (action-safe `x: 96–1824`, `y: 54–1026`).
5. **Devanagari Font Rule:** Always load `Noto Sans Devanagari` before rendering `"जटायु"` vertical columns/cartouches.

## The 10 Art Styles (Shared Timings, Painted Differently)
1. **01 Madhubani** (Mithila folk painting · Bihar) — Double ink outlines with paper gap, flat vermilion/turmeric/leaf-green/indigo, hatching/fish-scale/dot fills, almond fish eyes, red border of yellow triangles; strike = red & yellow starburst.
2. **02 Ink Wash** (Sumi-e · East Asian brush) — Overlapping darkening grey washes, dry-brush streaks, soft bleed, vermilion accent only on sun/flag/seal, vertical `"जटायु"` Devanagari column; strike = ink splatter + fast brush arc.
3. **03 Shadow Puppet** (Tholu Bommalata · Andhra Pradesh) — Translucent dyed leather puppets backlit on flickering cotton screen, punched light holes, carved outlines, bottom control rods; strike = lamp flare.
4. **04 Paper Cut-out** (Layered card · stop motion) — Stepped **12 fps inside 30 fps** container with tiny per-step jitter, thin white cut edges, soft drop shadows; strike = paper starburst.
5. **05 Stained Glass** (Temple window mosaic) — Pointed-arch frame, jewel-toned glass tiles separated by dark lead cames, backlit glow, iron bars; strike = white-gold glass star + flare.
6. **06 Anime** (TV-anime cel shading) — Saturated sky, cumulus clouds, two-tone hard cel shadows, bold ink lines, dive speed lines; strike = **3 B/W impact frames -> 1 red frame** + lens flare.
7. **07 Warli** (Tribal wall art · Maharashtra) — Rice-paste white on red-brown mud; built strictly from circles/triangles/lines (hourglass body, triangle-chain shikhara, scallop clouds), **8 fps line wobble**; strike = dotted rings.
8. **08 Blueprint** (Engineering cyanotype) — Grid, white line-work only, dimension callouts (`L = 21.6 m`, `WINGSPAN 7.4 m`, `KALASH`, `MANDAPA`), dashed dive path, top-left title block; strike = `TARGET LOCK` reticle flips at `2.00 s` to `IMPACT T+2.00s`.
9. **09 Ukiyo-e** (Edo Japanese woodblock) — Prussian-blue gradient sky, red sun, horizontal mist bands, black key-block lines, clawed foam wave clouds, `"जटायु"` cartouche + red seal, woodgrain texture overlay.
10. **10 Miniature Painting** (Pahari court miniature) — Lapis sky band + gold scroll clouds, pale wash rolling green hills with dotted trees & river, hairline outlines, burnished gold viman with pearl dots, red border with gold vine; strike = gold rays.

## 26-Second 9:16 Reel Cut Formula & Audio Mastering
- **Cut Math:** Show each 2.0-second style card starting at **`1.05 s`** of its 5.0 s clip (`2.00 s - 1.05 s = 0.95 s`), landing the strike cleanly dead-center inside every card!
- **Sequence:** Opening Title (`"10 Animation Styles"`) -> 10 x `2.0 s` cards (with numbered list left + gold-bordered card right) -> Closing CTA (`COMMENT ...` over tiled 10-clip mosaic).
- **Audio & Pronunciation QA:** Mix voiceover + background score to **`-14 LUFS`**, sync voice style names cleanly at each wipe, and verify pronunciation for `Madhubani`, `Warli`, `Ukiyo-e`, and `Jatayu`.
