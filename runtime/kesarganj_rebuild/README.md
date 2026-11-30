# Kesarganj rebuild · The Grove
**Prototype, not a Roam update.** One original location, rebuilt from a blank scene. Existing Kesarganj, its published Roam, character files, and episodes are untouched. This scene is deliberately a different style: a hand-carved nighttime set with a limited teal/slate palette, a single warm focal point, and no screen-space pixel grain, fake focus, or weather overlay.

## What is here
- An authored playable path, enclosing forest and shrine. The same original gate, scenery, and placeholder silhouette are authored in Blender and exported as GLB to an independent Three.js viewer.
- Desktop and touch walk controls. The gate stops the player when closed, rotates its collision with the visible gate, stops before sweeping through the player, and opens a traversable route. E or the on-screen control works near the gate. The shrine steps raise the walking camera in three increments.
- **Play camera test** uses the same web scene and lights as walking mode. The Blender scene is an offline shot reference with independently authored lighting using that same geometry. It is not a capture of the browser.
- The silhouette is a rough timing stand-in, not a finished character rig. There is no Rhea animation, episode, or new canon in this pass.

## Run
The complete preview package contains the offline Three.js files and the built `assets/grove.glb`. From this directory, run `python3 -m http.server 8788 --bind 127.0.0.1` and open `http://127.0.0.1:8788` in a WebGL 2 browser. WASD or arrows to walk, drag on the canvas to look and E to interact. On touch, use the on-screen joystick and gate button.

For a source-only checkout, use a temporary npm prefix to obtain the pinned browser dependency, then regenerate the original scene with Blender 4.3 or later:

```sh
npm install --prefix /tmp/kesarganj-three three@0.187.0
node prepare_vendor.mjs /tmp/kesarganj-three/node_modules/three
blender -b --factory-startup --python build_grove.py -- ./assets --no-still
node test.mjs
node verify-loader.mjs  # Node >= 22.15, real Three.js asset decode
blender -b ./assets/grove-look.blend --python render_preview.py -- ./preview-frames
```

The `--no-still` switch skips rendering the reference still. The vendored files must be from the same Three.js version (r187; see `vendor/LICENSE`). No proprietary asset downloads are needed. Generated media and local servers do not publish anything.

## How this scales without turning into another patch pile
1. Lock the art direction from a shot that has one clearly readable subject. Limit colors by scene and make the foreground, stage and background separate by light and depth, not blur.
2. One physical prop for both uses: name the mesh and define its clearance before animating it. Verify both camera modes. For a future human performance proof, test foot plant, clearance, hand contact, and eye-line in one continuous shot; a render passing the gate test is not a character pass.
3. Second location in daylight is the transfer test. Only expand to more streets and actors once this look and daylight both hold at phone size. Keep the authored source, camera values, and acceptance check together. No new canon style until Himanshu approves it.

Reference study: [Maurice Däppen's Three.js saloon](https://daeppen.dev/work/portfolio_x1) for an authored time-of-day and camera around one set; [Bruno Simon's portfolio source](https://github.com/brunosimon/folio-2025) for an interactive world whose movement is treated as part of the design. Original Kesarganj assets in this experiment do not copy either.

## Painterly candidate
Use **Switch to gouache** to compare surface-bound material painting, a warmer practical key, and calmer distance. The package includes both GLBs; source build steps and fixed camera settings are in [PAINTERLY.md](PAINTERLY.md). No change to the release default.

For the tree-only alternate and exact comparisons, see [TREES.md](TREES.md).

The porch surfaces and low walls now share their dimensions with walking. Existing GLBs need no re-export: run `python3 grove_layout.py assets/grove.json` once, then run the Node checks. The full build command writes matched layout metadata automatically.
