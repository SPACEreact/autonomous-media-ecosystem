// Build a static GitHub Pages bundle of the Kesarganj roam.
// Copies only what roam loads (code, three.js, cast rigs, Poly Haven CC0 and Polyfork CC BY assets),
// rewrites the absolute /out/ and /runtime/ paths to the Pages base path, and adds a landing
// page and a credits page. Mixkit audio is left out (its licence does not allow re-hosting the
// files); roam synthesises every missing sound.
// Usage: node runtime/kesarganj3d/tools/build_pages.mjs [OUT_DIR] [--base /autonomous-media-ecosystem/]
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '../../..');
const args = process.argv.slice(2);
const bi = args.indexOf('--base');
const BASE = bi >= 0 ? args.splice(bi, 2)[1] : '/autonomous-media-ecosystem/';
const OUT = path.resolve(args[0] || path.join(ROOT, 'out/pages/site'));
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) fs.rmSync(path.join(OUT, f), { recursive: true, force: true });   // keep the folder: a shell may sit in it

let files = 0, bytes = 0;
const copy = (rel, transform) => {
  const src = path.join(ROOT, rel), dst = path.join(OUT, rel);
  if (!fs.existsSync(src)) { console.warn('missing', rel); return; }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  if (transform) fs.writeFileSync(dst, transform(fs.readFileSync(src, 'utf8'))); else fs.copyFileSync(src, dst);
  files++; bytes += fs.statSync(dst).size;
};
const ls = (rel) => (fs.existsSync(path.join(ROOT, rel)) ? fs.readdirSync(path.join(ROOT, rel)) : []);
// '/out/...' and '/runtime/...' inside quotes or backticks become BASE + 'out/...'
const VER = Date.now().toString(36);
const rebase = (s) => s.replace(/(['"`])\/(out|runtime)\//g, `$1${BASE}$2/`)
  // cache-bust our own modules per build, so phones never mix old and new code
  .replace(/((?:from|import)\s*\(?\s*['"]\.\.?\/[^'"]+?\.js)(['"])/g, `$1?v=${VER}$2`).replace(/(src="[^"]+?\.js)"/g, `$1?v=${VER}"`);

// roam code
const K = 'runtime/kesarganj3d';
for (const f of ls(K)) if (f.endsWith('.js') && f !== 'bhansali_dance.js') copy(`${K}/${f}`, rebase);
for (const f of ls(`${K}/palette`)) copy(`${K}/palette/${f}`);
for (const f of ls('out/world/trompe')) if (f.endsWith('.jpg')) copy(`out/world/trompe/${f}`);
for (const f of ls('out/world/impostors')) if (f.endsWith('.webp') || f.endsWith('.json')) copy(`out/world/impostors/${f}`);
copy(`${K}/roam.html`, (s) => rebase(s).replace('<div id="help">',
  `<div id="help"><a href="${BASE}credits.html" target="_blank" style="color:inherit">Asset credits</a> · `));

// three.js r0.187 (MIT): only the modules roam imports
const T = 'runtime/motion_kit/node_modules/three';
for (const f of ['LICENSE', 'build/three.module.js', 'build/three.core.js', 'examples/jsm/loaders/GLTFLoader.js',
  'examples/jsm/utils/SkeletonUtils.js', 'examples/jsm/utils/BufferGeometryUtils.js',
  'examples/jsm/lighting/LightProbeGridWebGL.js', 'examples/jsm/lighting/LightProbeGridUtils.js']) copy(`${T}/${f}`);

// pixelfx (MIT): core engine and world VFX modules imported by pixelfx_world.js
const PFX = 'runtime/motion_kit/vendor/pixelfx/src';
for (const f of ls(`${PFX}/core`)) if (f.endsWith('.js')) copy(`${PFX}/core/${f}`);
for (const cat of ['fire', 'lightning', 'weather', 'nature', 'critters', 'water', 'holy']) {
  for (const f of ls(`${PFX}/fx/${cat}`)) if (f.endsWith('.js')) copy(`${PFX}/fx/${cat}/${f}`);
}

// cast rigs and the tapri dog (our own art)
for (const n of ['kabir', 'rhea', 'vikram', 'aarav']) copy(`out/world/rig/${n}.vox.json`);
copy('out/world/rig/dog_sleep_key.png');
// rigged 3D cast (baked assets): GLB, plus the JSON copy for hosts that only serve JSON
for (const n of ['kabir', 'rhea', 'vikram', 'aarav']) copy(`out/world/cast3d/${n}.glb`);   // Pages serves GLB; the .cast.json copy is for JSON-only hosts

// Models roam actually requests (from a live load's performance entries); assets.js knows more,
// e.g. a 95 MB tree, that roam never loads. Update this list if roam starts using another model.
const PH_MODELS = ['wooden_stool_02', 'pot_enamel_01', 'brass_pot_01', 'vintage_oil_lamp', 'planter_pot_clay', 'metal_jerrycan', 'plastic_monobloc_chair_01', 'wicker_basket_01', 'metal_trash_can', 'painted_wooden_bench', 'street_lamp_01'];
const PF_MODELS = ['clay-storage-pot-626452', 'plastic-drum-da992f', 'feed-sack-c84641', 'cargo-crate-696892', 'city-bicycle-5b67d1',
  'broad-canopy-shade-tree-e7c4a2', 'cow-base', 'dog-base', 'delivery-moped-1aa2ce', 'rental-scooter-031ee2', 'motorcycle-and-sidecar-7d39b8',
  'ceramic-pot-stall-7e9181', 'banana-plant-978d7f', 'bougainvillea-cb4728', 'country-station-building-2d8f5e', 'station-clock-post-eaaf63',
  'station-bench-5f56b4', 'station-lamp-post-7d14dd', 'tank-steam-locomotive-314bb1', 'hanging-plant-basket-66a002', 'rooftop-water-tank-5c6c16',
  'rooftop-ac-unit-6ccb3c', 'crow-base', 'cat-base', 'clothes-line-ee47e4', 'flat-river-boat-6bac37', 'painted-rowing-boat-ca5c1a',
  'mooring-bollard-2d4bc9', 'pigeon-base', 'red-post-box-f12045', 'hand-water-pump-448037', 'ox-cart-9c857f', 'goat-base'];

// Poly Haven (CC0): diffuse 1k textures and the 1k glTF models above
const PH = 'out/assets/polyhaven';
for (const d of ls(`${PH}/textures`)) for (const f of ls(`${PH}/textures/${d}`)) if (/_diff_1k\.jpg$/.test(f)) copy(`${PH}/textures/${d}/${f}`);
// The town draws these models with toon materials that read only the colour map, so the normal,
// roughness/metal (ARM) and occlusion maps are stripped from each .gltf and never shipped: lossless.
for (const d of PH_MODELS) {
  for (const f of ls(`${PH}/models/${d}`)) {
    if (/\.bin$/.test(f)) copy(`${PH}/models/${d}/${f}`);
    if (!/_1k\.gltf$/.test(f)) continue;
    let keepImgs;
    copy(`${PH}/models/${d}/${f}`, (txt) => {
      const j = JSON.parse(txt);
      for (const m of j.materials || []) { delete m.normalTexture; delete m.occlusionTexture; if (m.pbrMetallicRoughness) delete m.pbrMetallicRoughness.metallicRoughnessTexture; }
      const usedTex = new Set(); for (const m of j.materials || []) { const t = m.pbrMetallicRoughness?.baseColorTexture; if (t) usedTex.add(t.index); const e = m.emissiveTexture; if (e) usedTex.add(e.index); }
      const texMap = new Map(), imgMap = new Map(), textures = [], images = [];
      (j.textures || []).forEach((t, i) => { if (!usedTex.has(i)) return; if (!imgMap.has(t.source)) { imgMap.set(t.source, images.length); images.push(j.images[t.source]); } texMap.set(i, textures.length); textures.push({ ...t, source: imgMap.get(t.source) }); });
      for (const m of j.materials || []) { const t = m.pbrMetallicRoughness?.baseColorTexture; if (t) t.index = texMap.get(t.index); if (m.emissiveTexture) m.emissiveTexture.index = texMap.get(m.emissiveTexture.index); }
      j.textures = textures; j.images = images; keepImgs = new Set(images.map((im) => im.uri));
      return JSON.stringify(j);
    });
    for (const u of keepImgs || []) copy(`${PH}/models/${d}/${u}`);
  }
}

// Polyfork (CC BY 4.0): models plus the manifest that carries each attribution line
const PF = 'out/assets/polyfork';
copy(`${PF}/manifest.json`);
for (const m of PF_MODELS) copy(`${PF}/models/${m}.glb`);

// credits page
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const pf = fs.existsSync(path.join(ROOT, PF, 'manifest.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, PF, 'manifest.json'), 'utf8')) : {};
const shipped = new Set(PF_MODELS);
const pfRows = Object.entries(pf).filter(([k]) => shipped.has(k))
  .map(([, v]) => `<li><a href="${esc(v.page)}">${esc(v.title)}</a> by Polyfork, ${esc(v.license)}</li>`).join('\n');
const phRows = PH_MODELS.concat(ls(`${PH}/textures`)).map((d) => `<li><a href="https://polyhaven.com/a/${esc(d)}">${esc(d)}</a></li>`).join('\n');
const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
<style>body{margin:0;font:16px/1.5 system-ui,sans-serif;background:#1d1a24;color:#f3e9d8}
main{max-width:640px;margin:0 auto;padding:28px 20px 48px}h1{font-size:30px;margin:8px 0 4px;color:#ffcf7a}
a{color:#ffcf7a}.btn{display:block;text-align:center;padding:16px;margin:12px 0;border-radius:12px;background:#e68a2e;color:#1d1a24;
font-weight:700;text-decoration:none;font-size:18px}.btn.alt{background:#2a8c82;color:#f3e9d8}.small{opacity:.75;font-size:14px}
ul{padding-left:20px}li{margin:2px 0}</style></head><body><main>${body}</main></body></html>`;
fs.writeFileSync(path.join(OUT, 'credits.html'), page('Kesarganj credits', `<h1>Credits</h1>
<p>Kesarganj is a coded 3D town. Town, cast, statue, train, weather, water and all sounds are made in code for this project.</p>
<h2>Polyfork models (CC BY 4.0)</h2><p class="small">Licence: <a href="https://creativecommons.org/licenses/by/4.0/">creativecommons.org/licenses/by/4.0</a>. Models were recoloured and toon shaded.</p><ul>${pfRows}</ul>
<h2>Poly Haven (CC0)</h2><ul>${phRows}</ul>
<h2>Code</h2><ul><li><a href="https://threejs.org">three.js</a> r0.187, MIT licence</li></ul>
<p><a href="${BASE}">Back</a></p>`));

// landing page: phones get the light look by default
const roam = `${BASE}runtime/kesarganj3d/roam.html`;
fs.writeFileSync(path.join(OUT, 'index.html'), page('Kesarganj', `<h1>Kesarganj</h1>
<p>A small Indian river town that lives on its own clock. Trains come in on time, kids play gully cricket,
Kabir tells stories at the tapri, and after midnight something visits the statue across the river.</p>
<a class="btn" id="go" href="${roam}">Enter the town</a>
<a class="btn alt" href="${roam}?w=monsoon&t=12">Monsoon noon</a>
<a class="btn alt" href="${roam}?t=17.4&at=4">Evening aarti at the ghat</a>
<a class="btn alt" href="${roam}?t=0.5&at=9">Midnight at the grove</a>
<p class="small"><b>Phone:</b> left half of the screen walks, right half looks. Use the bar at the bottom for time, weather and places.<br>
<b>Computer:</b> click to look, WASD walk, Shift run, K ride the next train in, H help.</p>
<a class="btn alt" href="${roam}?q=low">Light mode for older phones</a>
<p class="small">Best on a recent phone or laptop. First load is about ${Math.round(bytes / 1e6)} MB.</p>
<p class="small"><a href="${BASE}credits.html">Asset credits</a></p>`));
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
console.log(JSON.stringify({ out: OUT, base: BASE, files, mb: +(bytes / 1e6).toFixed(1) }));
