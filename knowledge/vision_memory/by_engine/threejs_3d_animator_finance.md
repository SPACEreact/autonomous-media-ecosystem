# Vision Trajectory Guide — `threejs_3d_animator_finance`

Recorded trajectories for `threejs_3d_animator_finance`: **3**.

## Buy-Borrow-Die 3D Executive Desk & CRT Terminal (9:16) (`buy_borrow_die_3d_9x16`, status=`approved`)
- **Channel:** `04_finance_wealth` | **Aspect:** `9:16` | **Visual Type:** `3d_terminal_explainer`
- **Final Image:** `pilots/contact_sheets/04_finance_wealth_v3_3d_sheet.png`
- **Pitfall Guards:**
  - `crt_bezel_crop_on_9x16`: Camera RAIL Z below 0.78m crops the beveled CRT terminal edges in 9:16 portrait mode. -> Fix: Maintain CubicBezierCurve3 RAIL Z in [0.78, 1.18] at FOV 46 and pass --use-gl=angle --use-angle=d3d11.
- **Key Winning Deltas:**
  - `camera.rail_z_range`: `[0.58, 0.95]` -> `[0.78, 1.18]` (Prevent CRT bezel horizontal cropping in 9:16 viewport)
  - `camera.subframes`: `2` -> `4` (Clean bokeh DoF and motion blur once hardware D3D11 ANGLE is enabled)
  - `chromium.angle`: `default` -> `d3d11` (Hardware GPU acceleration via --use-gl=angle --use-angle=d3d11)
  - `chromium.gl`: `swiftshader` -> `angle` ()

## 1% Hidden Fee Leak 3D Mechanical Anatomy (9:16) (`fee_leak_anatomy_3d_9x16`, status=`approved`)
- **Channel:** `04_finance_wealth` | **Aspect:** `9:16` | **Visual Type:** `3d_anatomy_explainer`
- **Final Image:** `pilots/contact_sheets/04_finance_v4_3d_anatomy_sheet.png`
- **Pitfall Guards:**
  - `glsl_nan_bloom_poison`: Unclamped pow(1.0 - dot(N,V), 2.2) or unguarded fwidth(coord) injects NaN into HalfFloatType target and poisons UnrealBloomPass into a black square. -> Fix: Always clamp ndotv [0,1], floor fwidth with max(fwidth(coord), vec2(1e-4)), and clamp gl_FragColor <= 2.2.
  - `milky_glass_and_cropped_columns`: Glass opacity 0.28 + envMapIntensity 1.0 washes out internal crystal colors; close Z < 1.3m clips outer columns in 9:16. -> Fix: Use glassMat color 0x64748b, opacity 0.13, envMapIntensity 0.35 with FOV 40 and RAIL Z 1.50..1.62m.
- **Key Winning Deltas:**
  - `camera.fov`: `46` -> `40` (Match narrower 9:16 vertical lens alongside retracted RAIL Z [1.50, 1.62])
  - `camera.rail_z_range`: `[1.1, 1.24]` -> `[1.5, 1.62]` (Keep both outer cylinders inside 720px safe width throughout arc)
  - `chromium.angle`: `default` -> `d3d11` (Engage hardware Intel UHD 630 WebGL instead of slow SwiftShader)
  - `chromium.gl`: `swiftshader` -> `angle` ()
  - `crystal_palettes.clean.deep`: `0x047857` -> `0x022c22` ()
  - `crystal_palettes.clean.mid`: `0x10b981` -> `0x059669` ()
  - `crystal_palettes.clean.tip`: `0xd1fae5` -> `0x34d399` ()
  - `crystal_palettes.leak.deep`: `0x7f1d1d` -> `0x45060b` ()
  - `crystal_palettes.leak.mid`: `0xef4444` -> `0xb91c1c` ()
  - `crystal_palettes.leak.tip`: `0xfef2f2` -> `0xef4444` ()
  - `glassMat.color`: `0x94a3b8` -> `0x64748b` ()
  - `glassMat.envMapIntensity`: `1.0` -> `0.35` ()
  - `glassMat.opacity`: `0.28` -> `0.13` (Eliminate milky haze so internal crystal shaders stay jewel-crisp)
  - `glsl.fwidth_floor`: `0.0` -> `0.0001` (Prevent division by zero in fwidth(coord) grid anti-aliasing)
  - `glsl.ndotv_clamped`: `False` -> `True` (Prevent NaN from pow(negative, 2.2) on grazing silhouettes in HalfFloatType RT)
  - `glsl.output_clamp_max`: `None` -> `2.2` ()

## Vikram Mehta Sunlit Chai-Table HD-2D Pixel Diorama (9:16 Three.js) (`hd2d_sunlit_pixel_threejs_9x16`, status=`approved`)
- **Channel:** `04_finance_wealth` | **Aspect:** `9:16` | **Visual Type:** `hd2d_sunlit_pixel_diorama`
- **Final Image:** `pilots/contact_sheets/04_finance_v5_hd2d_sunlit_sheet.png`
- **Pitfall Guards:**
  - `unawaited_texture_and_duplicate_hero_desk`: Synchronous window.__ready leaves frame 0 with blank fog sky, and uncropped full-scene 9:16 backdrop places a blurry second desk behind 3D foreground props. -> Fix: Await TextureLoader via Promise.all before rendering and UV-crop sky/skyline (v=0.52..1.0) behind a 3D balcony railing.
  - `daylight_overbloom_washout`: Standard dark-scene bloom (threshold <= 0.90) washes out sunlit cream plaster and bright pixels. -> Fix: Keep bloom threshold >= 0.98 and strength <= 0.14 with Kodak Portra warm highlight + cool shadow lift grading.
- **Key Winning Deltas:**
  - `camera.rail_z_range`: `[0.94, 1.05]` -> `[1.24, 1.32]` (Keep chai glass and emerald vault completely inside 9:16 margins across entire crane sweep)
  - `coin_stacks.collides_with_vault`: `True` -> `False` (Center 5 voxel coin pillars in [-0.078, 0.066] cleanly between chai and vault)
  - `coin_stacks.x_range`: `[-0.095, 0.128]` -> `[-0.078, 0.066]` ()
  - `sprites.chai_size`: `0.24` -> `0.165` ()
  - `sprites.chai_x`: `-0.22` -> `-0.155` ()
  - `sprites.vault_size`: `0.28` -> `0.195` ()
  - `sprites.vault_x`: `0.21` -> `0.162` ()
  - `textures.async_await_before_ready`: `False` -> `True` (Await Promise.all(TextureLoader) before setting window.__ready so frame 0 renders sunlit cityscape)
  - `textures.bg_uv_crop_sky_only`: `False` -> `True` (Crop top 48% of hero background (skyline/trees/roofs) to avoid duplicate desk behind 3D props)
