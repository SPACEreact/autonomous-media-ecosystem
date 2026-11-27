# Studio portrait look renderer

The storyboard is a shot plan. The renderer decides which pixels to draw, frame
by frame. This renderer intentionally builds original **style proofs** before
a full production render. It does not regenerate your complete brief, script,
real product footage, narration, or captions. Existing production engines are
unchanged.

## Run the look

Requires Python 3, Node.js, and FFmpeg. No accounts, media APIs, or external assets.

```sh
python loops/production_pipeline/render_studio_preview.py --storyboard path/to/storyboard.json --out-dir scratch/look-tech
```

The storyboard is the JSON already emitted by the production pipeline. For a
small local trial, supply `{"channel_id":"02_ai_storytelling","scenes":[{}]}`.
Select another shot using `--scene 2` if that shot exists; use a new output
directory to keep multiple takes. Its channel selects the base scene. Outputs
are PNG, MP4, and a JSON receipt with actual settings and a source scene pointer.

- **Tech:** dimensional desk and a stylized device display; use authentic product
  footage separately for data or UI claims.
- **Story:** layered village, stacked façades, parallax, held character poses and
  intermittent motion smears.
- **Bhakti:** temple depth, a small lit diya, directed light shafts, particles,
  and pixel reflections.
- **Finance:** warm ledger, layered bars and coin shapes; dummy visuals with no
  implied financial data or recommendations.

Shared implementation: 180×320 integer RGB raster, 4×4 adjacent-color dithering,
4× nearest-neighbor output (720×1280), 24 fps × 96 frames. Character/effect
poses start on twos; discrete camera offsets can update every frame.
Foreground and background depths use different parallax offsets. Rain and a
glyph overlay are optional, not indiscriminate global treatments.

## Adapt and compare

A storyboard scene can carry explicit settings. Omit any field to keep the
channel default. Palette order: sky, light, land, shade, dark, tint, accent, shine.

```json
{
  "visual_prompt": "A quiet village after rain",
  "studio_preview": {
    "effects": {"rain": true, "smears": false, "particles": true},
    "palette": ["#59426e", "#e5a67b", "#766481", "#574a65",
                "#3d364f", "#8b9d79", "#e07965", "#ffe0a0"]
  }
}
```

Supported booleans: `rain`, `ascii`, `rays`, `smears`, `particles`. Some
switches are specific to scene types (rays to Bhakti, smears to Story).
`--rain` and `--ascii` can enable their effects without editing the storyboard.
The prompt itself is logged for the reviewer; it is not parsed into geometry.

Run `node runtime/pixel_motion/studio/test.cjs` for deterministic frames, distinct
channel looks, optional effect and palette differences, and input guards. In an
actual preview, check phone framing, subject clarity at ignition or impact, and
whether the effect helps the shot. Add new looks with their own fixture and retain
the accepted settings; don't label an initial preview as founder-approved.
