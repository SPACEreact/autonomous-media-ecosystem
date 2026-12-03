# Farm props pipeline

Props are modelled with [Forma](https://github.com/wrong-nebula/forma) (GPL-3.0 tool; the exported models are ours), then cleaned in headless Blender (`pip install bpy==5.3.0`).

```bash
forma eval --strict --scene --out build/cart.glb cart.forma        # one per .forma file
python blend_props.py -- build models                               # smooth/bevel, rename, sculpted soil clods
python blend_preview.py -- models                                   # optional Cycles check render
```

`models/` holds the outputs. Copy them to `models/props/` next to `cast_manifest.json` on the site; `farm-props.mjs` places them by the farmhouse and swaps the film's macro clods for `clods.glb`.

| Model | What it is |
|---|---|
| `kudal.glb` | draw hoe |
| `hansiya.glb` | sickle |
| `hal.glb` | wooden plough |
| `cart.glb` | bullock cart |
| `kuan.glb` | village well with pulley and brass bucket |
| `clods.glb` | 8 displaced soil clods |

`ez-tree-export.*` exports trees from `@dgreenheck/ez-tree` (MIT) as GLB. They are not used in the game yet: each tree is 2.2–2.8 MB because the 1K textures are embedded.
