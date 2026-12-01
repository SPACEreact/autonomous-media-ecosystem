"""Produce a local, double-clickable HTML build without third-party assets or CDN calls."""
import sys,json,base64,re
from pathlib import Path
s=Path(__file__).resolve().parent
b=Path(sys.argv[1]);out=Path(sys.argv[2])
route=json.loads((b/'route.json').read_text());mesh=json.loads((b/'mesh.json').read_text())
walk=json.loads((b/'walk.json').read_text())
blob=(b/'mesh.bin').read_bytes()
assert len(blob)==mesh['bytes']
for o in mesh['objects']:
    assert all(o[k]%4==0 for k in ('p','c','i'))
    assert o['p']+o['vc']*12<=len(blob) and o['c']+o['vc']*4<=len(blob) and o['i']+o['ic']*4<=len(blob)
code='\n'.join(re.sub(r'^import .*?;\n|^export ', '',(s/f).read_text(),flags=re.M) for f in ('route.mjs','river-pilot.mjs','foot.mjs','grove-story.mjs','wildlife.mjs','view.mjs','app.mjs'))
assert '</script' not in code.lower()
css=(s/'page.css').read_text()
def payload(id,value):return '<script type="application/json" id="'+id+'">'+json.dumps(value,separators=(',',':')).replace('<','\\u003c')+'</script>'
html='''<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Kesarganj — A River Crossing</title><style>'''+css+'''</style></head>
<body><canvas id="view" aria-label="Kesarganj town"></canvas>
<canvas id="compass" width="224" height="160" aria-label="Nearby routes and compass" hidden></canvas>
<header><div class="kicker">Monsoon Gouache  /  River Crossing</div><h1>Kesarganj</h1><p id="mode">Loading the town…</p></header>
<div id="phone-glitch" aria-hidden="true" hidden></div>
<button id="camera" type="button" aria-pressed="false">Camera</button>
<footer><div id="location">Town turnoff</div><div id="status" role="status">Loading…</div><div id="menu"></div>
<div id="movement" aria-label="Walking controls"></div><div id="help">Choose a route or walk with WASD. Drag the scene to look.</div></footer>'''
html+=payload('route-data',route)+payload('mesh-index',mesh)+payload('foot-data',walk)
html+='<script type="text/plain" id="mesh-data">'+base64.b64encode(blob).decode()+'</script>'
html+='<script type="module">'+code+'</script></body></html>'
out.parent.mkdir(parents=True,exist_ok=True);out.write_text(html)
print(f'Wrote {out.name}: {out.stat().st_size} bytes, {mesh["triangles"]} triangles, {len(route["routes"])} route edges')
