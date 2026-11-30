# Vision Trajectory Guide — `kesarganj3d_roam`

Recorded trajectories for `kesarganj3d_roam`: **1**.

## Kesarganj World-Taste + Trompe Architecture (`kesarganj_world_taste_trompe_v1`, status=`approved`)
- **Channel:** `02_ai_storytelling` | **Aspect:** `16:9` | **Visual Type:** `threejs_town_world`
- **Final Image:** `out/world/world_taste/run4_morning_sheet.png`
- **Pitfall Guards:**
  - `kesarganj3d_roam_step_1_pitfall`: Run 1 baseline: chowk camera clipped by brown wall, wide camera blocked by rooftop tank, HDR unsharp mask sharp=0.18 creates halo fringe around hills and Adiyogi silhouette, plaster/dirt surfaces read noisy and muddy. -> Fix: ao_fade: none -> 28..70m; look.bounce: 0.55 -> 0.62; look.giHemi: 0.42 -> 0.54
  - `kesarganj3d_roam_step_2_pitfall`: Run 2 trompe pass: huge upgrade across bazaar pavers, lime plaster walls, clock tower brick bands, and mandir masonry with zero errors. Still visible: 12px dark sky halo above mountains and Adiyogi caused by skyDome depth (~1200 < far 1600) triggering depth AO, plus slightly dark shadow side on east-facing street buildings. -> Fix: ao_fade: none -> 28..70m; look.bounce: 0.55 -> 0.62; look.giHemi: 0.42 -> 0.54
- **Key Winning Deltas:**
  - `tile_m.dirt`: `4.0` -> `2.35` ()
  - `tile_m.stone`: `2.8` -> `2.2` ()
  - `water.deep`: `None` -> `#19404d` ()
  - `water.fresnel_pow`: `None` -> `4.5` ()
  - `water.glint_lobes`: `None` -> `[38, 260]` ()
  - `water.shallow`: `None` -> `#356d6a` ()
  - `water.shore_wet`: `None` -> `0.16` ()
