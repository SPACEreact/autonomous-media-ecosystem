# Vision Trajectory Guide — `hyperframes_motion_arsenal`

Recorded trajectories for `hyperframes_motion_arsenal`: **2**.

## Jatayu x Pushpak Viman 8 Indian Art Styles Reel (9:16) (`jatayu_8styles_reel_9x16`, status=`approved`)
- **Channel:** `03_bhakti_spiritual` | **Aspect:** `9:16` | **Visual Type:** `indian_folk_styles_reel`
- **Final Image:** `pilots/contact_sheets/03_bhakti_jatayu_8styles_sheet.png`
- **Pitfall Guards:**
  - `lippan_flat_white_disc_obscures_silhouette`: Flat opaque white strike circle in Lippan obscures Jatayu silhouette and drifts out of sync with VO. -> Fix: Use radial_starburst gradient (mid alpha 0.48) with 8 rays and sync card_windows to words.json cues.
- **Key Winning Deltas:**
  - `cue_sync.card_window_mode`: `fixed_2s` -> `words_json_cue_windows` (Drive card start/end windows directly from words.json timestamps via _compute_stage_windows)
  - `cue_sync.strike_sfx_mode`: `fixed_offset` -> `window_midpoint` ()
  - `lippan_strike.flash_style`: `opaque_flat_disc` -> `radial_starburst` (Keep Jatayu and Kalash readable through translucent gold-white radial glow)
  - `lippan_strike.radial_gradient_stop_mid`: `1.0` -> `0.48` ()
  - `lippan_strike.rays_count`: `0` -> `8` (Add 8 crisp mirror-burst rays instead of solid white circle)

## The Tell-Tale Heart 9:16 Line-Art & Rough.js Gothic Reel (`telltale_heart_arsenal_9x16`, status=`approved`)
- **Channel:** `02_ai_storytelling` | **Aspect:** `9:16` | **Visual Type:** `gothic_lineart_story`
- **Final Image:** `pilots/contact_sheets/02_ai_storytelling_v2_arsenal_sheet.png`
- **Pitfall Guards:**
  - `title_mullion_and_caption_collision`: Right-side title overlaps gothic window mullions and floorboard pulse overlaps y=1098 captions. -> Fix: Left-align title at x=58, set floorY=825 / board_bottom_y=1020 above y=1098 caption pill, and lock Rough.js seeds.
- **Key Winning Deltas:**
  - `layout.board_bottom_y`: `1120` -> `1020` ()
  - `layout.floor_y`: `890` -> `825` (Raise floorboard horizon so Act 3 crimson pulse stays clear above y=1098 captions)
  - `layout.title_x`: `380` -> `58` (Move opening title card clear of winX=448 gothic window mullions)
  - `layout.title_y`: `245` -> `244` ()
  - `timing.deterministic_renderAt`: `False` -> `True` ()
  - `timing.gsap_paused_timeline`: `False` -> `True` ()
  - `timing.roughjs_fixed_seeds`: `False` -> `True` (Eliminate per-frame Rough.js procedural boil)
