"""Produce a local, double-clickable Yoru Watercolor HTML build without third-party assets or CDN calls."""
import argparse, base64, io, json, math, re
from pathlib import Path
from PIL import Image

s = Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('build', type=Path)
parser.add_argument('output', type=Path)
parser.add_argument('--generated-materials', action='store_true', default=True)
parser.add_argument('--three', action='store_true', default=True)
args = parser.parse_args()

b, out = args.build, args.output
route = json.loads((b / 'route.json').read_text(encoding='utf-8'))
mesh = json.loads((b / 'mesh.json').read_text(encoding='utf-8'))
walk = json.loads((b / 'walk.json').read_text(encoding='utf-8'))

if not (mesh.get('look') or {}).get('verge_occlusion'):
    parser.error('Yoru Watercolor pack requires a gouache-verge export')

names = ('lime-plaster', 'meadow', 'packed-earth', 'vine-leaves', 'bark', 'canopy', 'sandstone', 'roof')
yoru_pack = b / 'packs' / 'yoru-watercolor.bin'
if yoru_pack.is_file():
    raw = yoru_pack.read_bytes()
    size = round(math.sqrt(len(raw) / (len(names) * 3)))
    if len(raw) != len(names) * size * size * 3:
        raise ValueError(f'{yoru_pack.name} has {len(raw)} bytes, expected 8 x {size}x{size} RGB8')
else:
    size = 256
    tiles = [(s / 'materials' / f'{name}.rgb').read_bytes() for name in names]
    if any(len(tile) != size * size * 3 for tile in tiles):
        raise ValueError('Generated materials must be 256x256 RGB8 tiles')
    raw = b''.join(tiles)

tile_bytes = size * size * 3
jpeg_tiles = []
for idx in range(len(names)):
    chunk = raw[idx * tile_bytes : (idx + 1) * tile_bytes]
    im = Image.frombytes('RGB', (size, size), chunk)
    buf = io.BytesIO()
    im.save(buf, format='JPEG', quality=92, optimize=True)
    jpeg_tiles.append(base64.b64encode(buf.getvalue()).decode())

mesh['look']['generated_materials'] = {
    'size': size,
    'layers': len(names),
    'format': 'jpeg-tiles',
    'tiles': jpeg_tiles,
}

blob = (b / 'mesh.bin').read_bytes()
assert len(blob) == mesh['bytes']
for o in mesh['objects']:
    assert all(o[k] % 4 == 0 for k in ('p', 'c', 'i'))
    assert o['p'] + o['vc'] * 12 <= len(blob) and o['c'] + o['vc'] * 4 <= len(blob) and o['i'] + o['ic'] * 4 <= len(blob)

vendor = (s.parents[2] / 'loops/production_pipeline/vendor/three.module.min.js').read_bytes()
chunks = ['import * as THREE from "data:text/javascript;base64,' + base64.b64encode(vendor).decode() + '";']

gltfloader_bundle = s / 'vendor' / 'gltfloader-bundle.mjs'
if gltfloader_bundle.is_file():
    chunks.append(gltfloader_bundle.read_text(encoding='utf-8'))

for fname in (
    'env-config.mjs',
    'wind-system.mjs',
    'character-look.mjs',
    'painterly-atlases.mjs',
    'terrain-overhaul.mjs',
    'vegetation-system.mjs',
    'tree-overhaul.mjs',
    'village-props.mjs',
    'ambient-life.mjs',
    'atmosphere-lighting.mjs',
    'painted-edges.mjs',
    'lane-houses.mjs',
    'temple-look.mjs',
):
    chunks.append((s / fname).read_text(encoding='utf-8').replace('\r\n', '\n'))

cast_pop = s / 'cast-population.mjs'
if cast_pop.is_file():
    chunks.append(cast_pop.read_text(encoding='utf-8'))

chunks.append((s / 'three-view.mjs').read_text(encoding='utf-8').replace('\r\n', '\n'))
for fname in ('paper-textures.mjs', 'paper-shader.mjs', 'character-face-rig.mjs', 'paper-turnoff-slice.mjs', 'paper-view.mjs'):
    chunks.append((s / fname).read_text(encoding='utf-8').replace('\r\n', '\n'))

for fname in ('route.mjs', 'river-pilot.mjs', 'foot.mjs', 'grove-story.mjs', 'wildlife.mjs', 'audio-mix.mjs', 'view.mjs', 'app.mjs'):
    chunks.append(re.sub(r'^import .*?;\n|^export ', '', (s / fname).read_text(encoding='utf-8'), flags=re.M))

code = '\n'.join(chunks)
mesh['renderer'] = 'three'
assert '</script' not in code.lower()

css = (s / 'page.css').read_text(encoding='utf-8')
def payload(id, value):
    return '<script type="application/json" id="' + id + '">' + json.dumps(value, separators=(',', ':')).replace('<', '\\u003c') + '</script>'

html = '''<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Kesarganj — A River Crossing</title><link rel="icon" href="data:,"><style>''' + css + '''#audio-toggle{position:fixed;z-index:3;right:clamp(12px,3vw,29px);top:calc(max(12px,env(safe-area-inset-top)) + 134px);min-height:34px;padding:6px 10px;font-size:12px;backdrop-filter:blur(6px)}.filming #audio-toggle,.phone-shot #audio-toggle{visibility:hidden}</style></head>
<body><canvas id="view" aria-label="Kesarganj town"></canvas>
<canvas id="compass" width="224" height="160" aria-label="Nearby routes and compass" hidden></canvas>
<header><div class="kicker">Yoru Watercolor  /  River Crossing</div><h1>Kesarganj</h1><p id="mode">Loading the town…</p></header>
<div id="phone-glitch" aria-hidden="true" hidden></div>
<button id="camera" type="button" aria-pressed="false">Camera</button>
<button id="audio-toggle" type="button" aria-pressed="true" title="Toggle ambient audio">🔊 Sound</button>
<footer><div id="location">Town turnoff</div><div id="status" role="status">Loading…</div><div id="menu"></div>
<div id="movement" aria-label="Walking controls"></div><div id="help">Choose a route or walk with WASD. Drag the scene to look.</div></footer>'''
html += payload('route-data', route) + payload('mesh-index', mesh) + payload('foot-data', walk)
html += '<script type="text/plain" id="mesh-data">' + base64.b64encode(blob).decode() + '</script>'
html += '<script type="module">' + code + '</script></body></html>'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(html, encoding='utf-8')
print(f'Wrote {out.name}: {out.stat().st_size} bytes ({size}x{size} jpeg-tiles), {mesh["triangles"]} triangles, {len(route["routes"])} route edges')
