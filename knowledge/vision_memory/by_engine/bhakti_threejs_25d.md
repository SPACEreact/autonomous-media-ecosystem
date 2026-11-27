# Vision Trajectory Guide — `bhakti_threejs_25d`

Recorded trajectories for `bhakti_threejs_25d`: **1**.

## Garbhagriha 3D Sacred 5-Wick Brass Deepam Sanctum (9:16) (`bhakti_sacred_diya_3d_9x16`, status=`approved`)
- **Channel:** `03_bhakti_spiritual` | **Aspect:** `9:16` | **Visual Type:** `3d_sacred_sanctum_diya`
- **Final Image:** `pilots/contact_sheets/03_bhakti_v3_sacred_diya_3d_sheet.png`
- **Pitfall Guards:**
  - `additive_flame_white_clip_blowout`: AdditiveBlending + HDR RGB > 1.8 turns layered flames into flat solid white cones against bright brass. -> Fix: Use NormalBlending with saffron/crimson outer taper, core_height_max <= 0.56, bloom_threshold >= 0.95, and bloom_strength <= 0.22.
  - `low_poly_cone_lotus_and_flame_zone_petals`: 4-segment ConeGeometry looks spiky and intersects plinths; low-seg petals orbiting r < 0.30 block flames. -> Fix: Use ExtrudeGeometry curved lotus petals on a dedicated collar ring and constrain falling petals to r >= 0.31.
- **Key Winning Deltas:**
  - `camera.rail_z_range`: `[1.46, 1.6]` -> `[1.44, 1.56]` ()
  - `flame_shader.blending`: `AdditiveBlending` -> `NormalBlending` (Prevent white-clip blowout in Linear HDR when overlaid on glowing brass mandala)
  - `flame_shader.core_height_max`: `0.92` -> `0.56` (Restrict incandescent core to base-mid while keeping warm amber/crimson flame taper visible)
  - `flame_shader.core_rgb`: `[2.15, 1.85, 1.25]` -> `[1.65, 1.32, 0.68]` ()
  - `flame_shader.mid_rgb`: `[1.55, 0.72, 0.1]` -> `[1.18, 0.62, 0.08]` ()
  - `flame_shader.outer_rgb`: `[1.15, 0.28, 0.04]` -> `[0.95, 0.3, 0.03]` ()
  - `flame_shader.turbulence_tip_flicker`: `False` -> `True` ()
  - `lighting_and_post.bloom_strength`: `0.28` -> `0.21` ()
  - `lighting_and_post.bloom_threshold`: `0.88` -> `0.96` (Stop metallic mandala rings from over-blooming; preserve chiseled pillar/brass contrast)
  - `lighting_and_post.diya_light_max`: `3.45` -> `2.45` ()
  - `lighting_and_post.sanctum_key_intensity`: `1.35` -> `0.68` (Let diya flame light carve deep atmospheric sanctum shadows)
  - `lotus_geometry.interpenetrating_altar`: `True` -> `False` (Mount petals on dedicated brass collar ring above sandstone plinth bevel)
  - `lotus_geometry.type`: `cone_4seg_pyramid` -> `extrude_beveled_lotus_petal` (Replace stiff pyramid spikes with genuine curved beveled lotus petals)
  - `overlay.header_pill`: `False` -> `True` ()
  - `overlay.spark_trail`: `False` -> `True` ()
  - `petals.geometry`: `hex_sphere_6seg` -> `curved_cupped_plane_3x3` (Eliminate low-poly hexagon look on falling marigold petals)
  - `petals.min_orbit_radius`: `0.22` -> `0.31` (Keep falling petals clear of the 5-wick flame silhouettes)
