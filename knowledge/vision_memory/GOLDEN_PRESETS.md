# Visual Iteration & Golden Preset Ledger

Auto-maintained by `vision-trajectory-memory`. Total trajectories: **7** | Approved golden presets: **7**.

> Always query `python loops/vision_memory/trajectory_store.py recommend ...` before starting any visual generation or render loop so you begin from a proven trajectory instead of wasting quota from zero.

## Garbhagriha 3D Sacred 5-Wick Brass Deepam Sanctum (9:16) (`bhakti_sacred_diya_3d_9x16`)
- **Channel:** `03_bhakti_spiritual` | **Engine:** `bhakti_threejs_25d` | **Type:** `3d_sacred_sanctum_diya` | **Aspect:** `9:16`
- **Origin:** `vision_loop` | **Iterations:** 2
- **Final Verified Visual:** `pilots/contact_sheets/03_bhakti_v3_sacred_diya_3d_sheet.png`
- **Goal:** Photoreal Linear HDR 3D brass deepam + carved sandstone temple pillars + layered volumetric saffron-white flame + sculpted lotus petals in 9:16.
- **How We Reached Final Quality (Iteration Deltas):**
  - Step 1 (`needs_refinement`): Iteration 1 stills inspected: (1) Additive flame RGB > 1.15 clipped all 5 flames into uniform white blobs losing saffron/vermilion fire gradient; (2) 4-sided ConeGeometry lotus rings looked like stiff spikes clipping the sandstone plinth; (3) low-poly sphere petals looked hexagonal and overlapped flames; (4) high key + low bloom threshold washed out brass mandala detail; (5) header text lacked backing pill against top embers and Act 1 spark looked like a plain white ball.
  - Step 2 (`approved`): Iteration 2 stills (03.36, 10.63, 18.46, 25.17s) inspected: rich warm saffron-to-white-gold flame cores with zero blowout, beveled lotus collar seated cleanly without plinth clipping, curved marigold petals keeping flame zone clear, crisp brass mandala contrast, and high-legibility header/caption pills.
    - `camera.rail_z_range`: `[1.46, 1.6]` -> `[1.44, 1.56]`
    - `flame_shader.blending`: `AdditiveBlending` -> `NormalBlending` — _Prevent white-clip blowout in Linear HDR when overlaid on glowing brass mandala_
    - `flame_shader.core_height_max`: `0.92` -> `0.56` — _Restrict incandescent core to base-mid while keeping warm amber/crimson flame taper visible_
    - `flame_shader.core_rgb`: `[2.15, 1.85, 1.25]` -> `[1.65, 1.32, 0.68]`
    - `flame_shader.mid_rgb`: `[1.55, 0.72, 0.1]` -> `[1.18, 0.62, 0.08]`
    - `flame_shader.outer_rgb`: `[1.15, 0.28, 0.04]` -> `[0.95, 0.3, 0.03]`
    - `flame_shader.turbulence_tip_flicker`: `False` -> `True`
    - `lighting_and_post.bloom_strength`: `0.28` -> `0.21`
- **NEVER DO (Anti-Patterns & Fixes):**
  - **`additive_flame_white_clip_blowout`**: AdditiveBlending + HDR RGB > 1.8 turns layered flames into flat solid white cones against bright brass. **Fix:** Use NormalBlending with saffron/crimson outer taper, core_height_max <= 0.56, bloom_threshold >= 0.95, and bloom_strength <= 0.22.
  - **`low_poly_cone_lotus_and_flame_zone_petals`**: 4-segment ConeGeometry looks spiky and intersects plinths; low-seg petals orbiting r < 0.30 block flames. **Fix:** Use ExtrudeGeometry curved lotus petals on a dedicated collar ring and constrain falling petals to r >= 0.31.
- **Golden Preset Snapshot:**
```json
{
  "flame_shader": {
    "blending": "NormalBlending",
    "outer_rgb": [
      0.95,
      0.3,
      0.03
    ],
    "mid_rgb": [
      1.18,
      0.62,
      0.08
    ],
    "core_rgb": [
      1.65,
      1.32,
      0.68
    ],
    "core_height_max": 0.56,
    "turbulence_tip_flicker": true
  },
  "lotus_geometry": {
    "type": "extrude_beveled_lotus_petal",
    "interpenetrating_altar": false
  },
  "petals": {
    "geometry": "curved_cupped_plane_3x3",
    "min_orbit_radius": 0.31
  },
  "lighting_and_post": {
    "sanctum_key_intensity": 0.68,
    "diya_light_max": 2.45,
    "bloom_strength": 0.21,
    "bloom_threshold": 0.96
  },
  "camera": {
    "fov": 40,
    "rail_z_range": [
      1.44,
      1.56
    ],
    "subframes": 4
  },
  "overlay": {
    "header_pill": true,
    "spark_trail": true
  }
}
```

## Buy-Borrow-Die 3D Executive Desk & CRT Terminal (9:16) (`buy_borrow_die_3d_9x16`)
- **Channel:** `04_finance_wealth` | **Engine:** `threejs_3d_animator_finance` | **Type:** `3d_terminal_explainer` | **Aspect:** `9:16`
- **Origin:** `vision_loop` | **Iterations:** 2
- **Final Verified Visual:** `pilots/contact_sheets/04_finance_wealth_v3_3d_sheet.png`
- **Goal:** Beveled 3D CRT financial terminal + crimson/emerald showdown pillars + neon-to-lit lighting flip in 9:16.
- **How We Reached Final Quality (Iteration Deltas):**
  - Step 1 (`needs_refinement`): Close camera RAIL Z cropped CRT terminal bezel in 9:16 portrait frame and software SwiftShader slowed subframe accumulation.
  - Step 2 (`approved`): Full CRT terminal bezel, gold bullion, and showdown bars stay comfortably inside 9:16 frame with smooth 4x GPU DoF.
    - `camera.rail_z_range`: `[0.58, 0.95]` -> `[0.78, 1.18]` — _Prevent CRT bezel horizontal cropping in 9:16 viewport_
    - `camera.subframes`: `2` -> `4` — _Clean bokeh DoF and motion blur once hardware D3D11 ANGLE is enabled_
    - `chromium.angle`: `default` -> `d3d11` — _Hardware GPU acceleration via --use-gl=angle --use-angle=d3d11_
    - `chromium.gl`: `swiftshader` -> `angle`
- **NEVER DO (Anti-Patterns & Fixes):**
  - **`crt_bezel_crop_on_9x16`**: Camera RAIL Z below 0.78m crops the beveled CRT terminal edges in 9:16 portrait mode. **Fix:** Maintain CubicBezierCurve3 RAIL Z in [0.78, 1.18] at FOV 46 and pass --use-gl=angle --use-angle=d3d11.
- **Golden Preset Snapshot:**
```json
{
  "camera": {
    "fov": 46,
    "rail_z_range": [
      0.78,
      1.18
    ],
    "subframes": 4
  },
  "post": {
    "bloom_strength": 0.22,
    "bloom_radius": 0.4,
    "bloom_threshold": 0.92,
    "exposure": 0.95,
    "caption_y": 980,
    "disclaimer_bar_h": 64
  },
  "chromium": {
    "gl": "angle",
    "angle": "d3d11"
  }
}
```

## 1% Hidden Fee Leak 3D Mechanical Anatomy (9:16) (`fee_leak_anatomy_3d_9x16`)
- **Channel:** `04_finance_wealth` | **Engine:** `threejs_3d_animator_finance` | **Type:** `3d_anatomy_explainer` | **Aspect:** `9:16`
- **Origin:** `vision_loop` | **Iterations:** 2
- **Final Verified Visual:** `pilots/contact_sheets/04_finance_v4_3d_anatomy_sheet.png`
- **Goal:** Linear HDR + GLSL Fresnel/uMelt + twin glass cylinders + machined brass gears with crisp Selective Bloom in 9:16.
- **How We Reached Final Quality (Iteration Deltas):**
  - Step 1 (`rejected`): NaN in HalfFloatType buffer from unclamped pow(1.0 - dot(...), 2.2) and zero fwidth(coord) poisoned UnrealBloomPass into a black square at t=14.31s; glass cylinder appeared milky and twin columns clipped in 9:16.
  - Step 2 (`approved`): All 4 stills (t=2.45, 8.59, 13.91, 18.00s) inspected: zero black bloom artifacts, crisp ruby melt vs emerald pillar, translucent glass housing, full twin-column framing in 9:16.
    - `camera.fov`: `46` -> `40` — _Match narrower 9:16 vertical lens alongside retracted RAIL Z [1.50, 1.62]_
    - `camera.rail_z_range`: `[1.1, 1.24]` -> `[1.5, 1.62]` — _Keep both outer cylinders inside 720px safe width throughout arc_
    - `chromium.angle`: `default` -> `d3d11` — _Engage hardware Intel UHD 630 WebGL instead of slow SwiftShader_
    - `chromium.gl`: `swiftshader` -> `angle`
    - `crystal_palettes.clean.deep`: `0x047857` -> `0x022c22`
    - `crystal_palettes.clean.mid`: `0x10b981` -> `0x059669`
    - `crystal_palettes.clean.tip`: `0xd1fae5` -> `0x34d399`
    - `crystal_palettes.leak.deep`: `0x7f1d1d` -> `0x45060b`
- **NEVER DO (Anti-Patterns & Fixes):**
  - **`glsl_nan_bloom_poison`**: Unclamped pow(1.0 - dot(N,V), 2.2) or unguarded fwidth(coord) injects NaN into HalfFloatType target and poisons UnrealBloomPass into a black square. **Fix:** Always clamp ndotv [0,1], floor fwidth with max(fwidth(coord), vec2(1e-4)), and clamp gl_FragColor <= 2.2.
  - **`milky_glass_and_cropped_columns`**: Glass opacity 0.28 + envMapIntensity 1.0 washes out internal crystal colors; close Z < 1.3m clips outer columns in 9:16. **Fix:** Use glassMat color 0x64748b, opacity 0.13, envMapIntensity 0.35 with FOV 40 and RAIL Z 1.50..1.62m.
- **Golden Preset Snapshot:**
```json
{
  "glsl": {
    "ndotv_clamped": true,
    "fwidth_floor": 0.0001,
    "output_clamp_max": 2.2
  },
  "glassMat": {
    "color": "0x64748b",
    "opacity": 0.13,
    "envMapIntensity": 0.35,
    "roughness": 0.1
  },
  "crystal_palettes": {
    "leak": {
      "deep": "0x45060b",
      "mid": "0xb91c1c",
      "tip": "0xef4444"
    },
    "clean": {
      "deep": "0x022c22",
      "mid": "0x059669",
      "tip": "0x34d399"
    }
  },
  "camera": {
    "fov": 40,
    "rail_z_range": [
      1.5,
      1.62
    ],
    "subframes": 4
  },
  "post": {
    "bloom_strength": 0.24,
    "bloom_radius": 0.42,
    "bloom_threshold": 0.9,
    "exposure": 1.05
  },
  "chromium": {
    "gl": "angle",
    "angle": "d3d11"
  }
}
```

## Vikram Mehta Sunlit Chai-Table HD-2D Pixel Diorama (9:16 Three.js) (`hd2d_sunlit_pixel_threejs_9x16`)
- **Channel:** `04_finance_wealth` | **Engine:** `threejs_3d_animator_finance` | **Type:** `hd2d_sunlit_pixel_diorama` | **Aspect:** `9:16`
- **Origin:** `vision_loop` | **Iterations:** 2
- **Final Verified Visual:** `pilots/contact_sheets/04_finance_v5_hd2d_sunlit_sheet.png`
- **Goal:** Bright morning Kodak Portra daylight Three.js tabletop combining NearestFilter Nano Banana HD-2D pixel sprites, 3D voxel gold stacks, and crisp sunlit cityscape depth (strictly NOT dark).
- **How We Reached Final Quality (Iteration Deltas):**
  - Step 1 (`needs_refinement`): Iteration 1 stills inspected: (1) Frame 02.70 had unloaded backdrop texture leaving dark-gray fog sky behind chai; (2) Full heroBg image showed a duplicate blurred notebook/coin box right behind the 3D props; (3) Camera Z 0.94..1.05 clipped chai on left edge and vault on right edge, and Year-20 coin tower overlapped vault sprite.
  - Step 2 (`approved`): Iteration 2 verified: awaited texture decoding fixed blank frame 0, sky-only UV crop removed duplicate background table, teal balcony railing framed the skyline cleanly, and adjusted sprite/rail X/Z eliminated left/right edge cropping and vault-to-coin collision.
    - `camera.rail_z_range`: `[0.94, 1.05]` -> `[1.24, 1.32]` — _Keep chai glass and emerald vault completely inside 9:16 margins across entire crane sweep_
    - `coin_stacks.collides_with_vault`: `True` -> `False` — _Center 5 voxel coin pillars in [-0.078, 0.066] cleanly between chai and vault_
    - `coin_stacks.x_range`: `[-0.095, 0.128]` -> `[-0.078, 0.066]`
    - `sprites.chai_size`: `0.24` -> `0.165`
    - `sprites.chai_x`: `-0.22` -> `-0.155`
    - `sprites.vault_size`: `0.28` -> `0.195`
    - `sprites.vault_x`: `0.21` -> `0.162`
    - `textures.async_await_before_ready`: `False` -> `True` — _Await Promise.all(TextureLoader) before setting window.__ready so frame 0 renders sunlit cityscape_
- **NEVER DO (Anti-Patterns & Fixes):**
  - **`unawaited_texture_and_duplicate_hero_desk`**: Synchronous window.__ready leaves frame 0 with blank fog sky, and uncropped full-scene 9:16 backdrop places a blurry second desk behind 3D foreground props. **Fix:** Await TextureLoader via Promise.all before rendering and UV-crop sky/skyline (v=0.52..1.0) behind a 3D balcony railing.
  - **`daylight_overbloom_washout`**: Standard dark-scene bloom (threshold <= 0.90) washes out sunlit cream plaster and bright pixels. **Fix:** Keep bloom threshold >= 0.98 and strength <= 0.14 with Kodak Portra warm highlight + cool shadow lift grading.
- **Golden Preset Snapshot:**
```json
{
  "textures": {
    "async_await_before_ready": true,
    "bg_uv_crop_sky_only": true
  },
  "camera": {
    "fov": 40,
    "rail_z_range": [
      1.24,
      1.32
    ],
    "subframes": 4
  },
  "sprites": {
    "chai_x": -0.155,
    "chai_size": 0.165,
    "vault_x": 0.162,
    "vault_size": 0.195
  },
  "coin_stacks": {
    "x_range": [
      -0.078,
      0.066
    ],
    "collides_with_vault": false
  },
  "daylight_post": {
    "bloom_threshold": 0.98,
    "bloom_strength": 0.14,
    "exposure": 1.06
  }
}
```

## Jatayu x Pushpak Viman 8 Indian Art Styles Reel (9:16) (`jatayu_8styles_reel_9x16`)
- **Channel:** `03_bhakti_spiritual` | **Engine:** `hyperframes_motion_arsenal` | **Type:** `indian_folk_styles_reel` | **Aspect:** `9:16`
- **Origin:** `vision_loop` | **Iterations:** 2
- **Final Verified Visual:** `pilots/contact_sheets/03_bhakti_jatayu_8styles_sheet.png`
- **Goal:** Cue-synced 8-style showcase with readable silhouette impact VFX inside safe 9:16 card bounds.
- **How We Reached Final Quality (Iteration Deltas):**
  - Step 1 (`needs_refinement`): Fixed 2s style card cuts drifted behind spoken voiceover cues, and the opaque flat white disc in Lippan washed out Jatayu and the golden Kalash.
  - Step 2 (`approved`): Each card switch and Mixkit strike SFX lands directly on its spoken region cue; Lippan radial starburst preserves Jatayu silhouette cleanly.
    - `cue_sync.card_window_mode`: `fixed_2s` -> `words_json_cue_windows` — _Drive card start/end windows directly from words.json timestamps via _compute_stage_windows_
    - `cue_sync.strike_sfx_mode`: `fixed_offset` -> `window_midpoint`
    - `lippan_strike.flash_style`: `opaque_flat_disc` -> `radial_starburst` — _Keep Jatayu and Kalash readable through translucent gold-white radial glow_
    - `lippan_strike.radial_gradient_stop_mid`: `1.0` -> `0.48`
    - `lippan_strike.rays_count`: `0` -> `8` — _Add 8 crisp mirror-burst rays instead of solid white circle_
- **NEVER DO (Anti-Patterns & Fixes):**
  - **`lippan_flat_white_disc_obscures_silhouette`**: Flat opaque white strike circle in Lippan obscures Jatayu silhouette and drifts out of sync with VO. **Fix:** Use radial_starburst gradient (mid alpha 0.48) with 8 rays and sync card_windows to words.json cues.
- **Golden Preset Snapshot:**
```json
{
  "cue_sync": {
    "card_window_mode": "words_json_cue_windows",
    "strike_sfx_mode": "window_midpoint"
  },
  "lippan_strike": {
    "flash_style": "radial_starburst",
    "radial_gradient_stop_mid": 0.48,
    "rays_count": 8
  },
  "layout": {
    "card_x": 36,
    "card_y": 184,
    "card_w": 648,
    "card_h": 836,
    "caption_safe": true
  }
}
```

## Kesarganj World-Taste + Trompe Architecture (`kesarganj_world_taste_trompe_v1`)
- **Channel:** `02_ai_storytelling` | **Engine:** `kesarganj3d_roam` | **Type:** `threejs_town_world` | **Aspect:** `16:9`
- **Origin:** `vision_loop` | **Iterations:** 4
- **Final Verified Visual:** `out/world/world_taste/run4_morning_sheet.png`
- **Goal:** Apply world-taste art direction and trompe overcast AI-painted architectural albedo textures across Kesarganj without breaking foliage/water/post
- **How We Reached Final Quality (Iteration Deltas):**
  - Step 1 (`needs_refinement`): Run 1 baseline: chowk camera clipped by brown wall, wide camera blocked by rooftop tank, HDR unsharp mask sharp=0.18 creates halo fringe around hills and Adiyogi silhouette, plaster/dirt surfaces read noisy and muddy.
  - Step 2 (`needs_refinement`): Run 2 trompe pass: huge upgrade across bazaar pavers, lime plaster walls, clock tower brick bands, and mandir masonry with zero errors. Still visible: 12px dark sky halo above mountains and Adiyogi caused by skyDome depth (~1200 < far 1600) triggering depth AO, plus slightly dark shadow side on east-facing street buildings.
    - `ao_fade`: `None` -> `none`
    - `tile_m.brick`: `1.6` -> `2.0`
    - `tile_m.clockTower`: `None` -> `3.0`
    - `tile_m.dirt`: `3.5` -> `4.0`
    - `tile_m.mandir`: `None` -> `2.8`
    - `tile_m.plaster`: `2.5` -> `3.2`
    - `tile_m.shutter`: `2.0` -> `2.2`
    - `tile_m.stone`: `2.5` -> `2.8`
  - Step 3 (`approved`): Run 3 verified clean: distant mountain and Adiyogi sky halos completely eliminated, shadow-side masonry readable, zero clip/crush across all 6 cameras, 0.25x motion smooth, zero console/page/HTTP errors.
    - `ao_fade`: `none` -> `28..70m`
    - `look.bounce`: `0.55` -> `0.62`
    - `look.giHemi`: `0.42` -> `0.54`
    - `look.hemi`: `0.62` -> `0.78`
    - `look.sat`: `0.7` -> `0.72`
  - Step 4 (`approved`): Run 4 Morning (7.75h) and Golden Dusk (17.45h) verified with zero console/page/HTTP errors, 0.0-0.01% clip, 0.0% crush: human-scale bazaar flagstones, unified sandstone Shiv Mandir shikhara, deep teal-slate river with sun shimmer, smooth 0.25x motion, and clean horizon.
    - `tile_m.dirt`: `4.0` -> `2.35`
    - `tile_m.stone`: `2.8` -> `2.2`
    - `water.deep`: `None` -> `#19404d`
    - `water.fresnel_pow`: `None` -> `4.5`
    - `water.glint_lobes`: `None` -> `[38, 260]`
    - `water.shallow`: `None` -> `#356d6a`
    - `water.shore_wet`: `None` -> `0.16`
- **NEVER DO (Anti-Patterns & Fixes):**
  - **`kesarganj3d_roam_step_1_pitfall`**: Run 1 baseline: chowk camera clipped by brown wall, wide camera blocked by rooftop tank, HDR unsharp mask sharp=0.18 creates halo fringe around hills and Adiyogi silhouette, plaster/dirt surfaces read noisy and muddy. **Fix:** ao_fade: none -> 28..70m; look.bounce: 0.55 -> 0.62; look.giHemi: 0.42 -> 0.54
  - **`kesarganj3d_roam_step_2_pitfall`**: Run 2 trompe pass: huge upgrade across bazaar pavers, lime plaster walls, clock tower brick bands, and mandir masonry with zero errors. Still visible: 12px dark sky halo above mountains and Adiyogi caused by skyDome depth (~1200 < far 1600) triggering depth AO, plus slightly dark shadow side on east-facing street buildings. **Fix:** ao_fade: none -> 28..70m; look.bounce: 0.55 -> 0.62; look.giHemi: 0.42 -> 0.54
- **Golden Preset Snapshot:**
```json
{
  "preset": "hd",
  "trompe": true,
  "sharp": 0.18,
  "ao_fade": "28..70m",
  "look": {
    "sun": 1.48,
    "hemi": 0.78,
    "bounce": 0.62,
    "sat": 0.72,
    "expo": 1.56,
    "giHemi": 0.54
  },
  "tile_m": {
    "plaster": 3.2,
    "brick": 2.0,
    "wood": 1.5,
    "dirt": 2.35,
    "stone": 2.2,
    "shutter": 2.2,
    "clockTower": 3.0,
    "mandir": 2.8
  },
  "water": {
    "deep": "#19404d",
    "shallow": "#356d6a",
    "fresnel_pow": 4.5,
    "glint_lobes": [
      38,
      260
    ],
    "shore_wet": 0.16
  }
}
```

## The Tell-Tale Heart 9:16 Line-Art & Rough.js Gothic Reel (`telltale_heart_arsenal_9x16`)
- **Channel:** `02_ai_storytelling` | **Engine:** `hyperframes_motion_arsenal` | **Type:** `gothic_lineart_story` | **Aspect:** `9:16`
- **Origin:** `vision_loop` | **Iterations:** 2
- **Final Verified Visual:** `pilots/contact_sheets/02_ai_storytelling_v2_arsenal_sheet.png`
- **Goal:** Deterministic GSAP + Rough.js gothic storytelling reel with zero caption/HUD overlap.
- **How We Reached Final Quality (Iteration Deltas):**
  - Step 1 (`needs_refinement`): Title card overlapped gothic window mullions on the right and loose floorboard glow collided with the y=1098 caption pill; unseeded Rough.js jittered across frames.
  - Step 2 (`approved`): Title sits cleanly in dark upper-left space beside window, floorboard crimson pulse stops well above y=1098 caption pill, and Rough.js hatching is rock-steady.
    - `layout.board_bottom_y`: `1120` -> `1020`
    - `layout.floor_y`: `890` -> `825` — _Raise floorboard horizon so Act 3 crimson pulse stays clear above y=1098 captions_
    - `layout.title_x`: `380` -> `58` — _Move opening title card clear of winX=448 gothic window mullions_
    - `layout.title_y`: `245` -> `244`
    - `timing.deterministic_renderAt`: `False` -> `True`
    - `timing.gsap_paused_timeline`: `False` -> `True`
    - `timing.roughjs_fixed_seeds`: `False` -> `True` — _Eliminate per-frame Rough.js procedural boil_
- **NEVER DO (Anti-Patterns & Fixes):**
  - **`title_mullion_and_caption_collision`**: Right-side title overlaps gothic window mullions and floorboard pulse overlaps y=1098 captions. **Fix:** Left-align title at x=58, set floorY=825 / board_bottom_y=1020 above y=1098 caption pill, and lock Rough.js seeds.
- **Golden Preset Snapshot:**
```json
{
  "layout": {
    "title_x": 58,
    "title_y": 244,
    "floor_y": 825,
    "board_bottom_y": 1020,
    "caption_pill_y": 1098
  },
  "timing": {
    "deterministic_renderAt": true,
    "gsap_paused_timeline": true,
    "roughjs_fixed_seeds": true
  }
}
```
