// Export the live roam town to GLB for the Blender renderer (blender/kesarganj_render.py).
// Loads roam in headless Chromium at each shot's hour and weather, cleans the scene for an
// offline path tracer and writes one GLB per shot:
//   - InstancedMesh (horizon groves and huts, sleepers, masts, the mala) is baked into
//     plain meshes with vertex colours, because importers drop per-instance colours,
//   - the painted sky, sun disc, moon, cloud shell, steam, mist, puddle and contact-shadow
//     decals, rain and splashes are left out: Blender makes all of them physically,
//   - the river is tagged kg_river and every material carries extras.kg (kind, flags) so the
//     renderer can rebuild it as PBR, emissive or water.
// Needs three's GLTFExporter at runtime/motion_kit/node_modules/three/examples/jsm/exporters/.
// Usage: node runtime/kesarganj3d/tools/export_blend.mjs OUT_DIR [--shots FILE] [--only NAME] [--root DIR]
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : d; };
const SHOTS = opt('--shots', path.join(HERE, '../blender/shots.json'));
const ONLY = opt('--only', null);
const ROOT = path.resolve(opt('--root', path.join(HERE, '../../..')));
const OUT = path.resolve(args[0] || path.join(ROOT, 'out/world/blender'));
fs.mkdirSync(OUT, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const port = server.address().port;

const shots = JSON.parse(fs.readFileSync(SHOTS, 'utf8')).shots.filter((s) => !ONLY || s.name === ONLY);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const s of shots) {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.on('pageerror', (e) => console.warn('page error', e.message));
  await page.goto(`http://127.0.0.1:${port}/runtime/kesarganj3d/roam.html?t=${s.t}&w=${s.w}&at=${s.at ?? 0}&q=hd`);
  await page.waitForFunction(() => window.roam, null, { timeout: 300000 });
  // let routines settle everyone into place for this hour, then freeze the clock
  await page.evaluate((t) => { document.getElementById('run').click(); window.roam.hours = t; }, s.t);
  await page.waitForTimeout(8000);
  const b64 = await page.evaluate(async (cam) => {
    const THREE = await import('three');
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
    const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
    const R = window.roam, scene = R.scene;
    // pose everything for this instant: one last update with the camera where the shot sits
    R.camera.position.set(...cam.cam); R.camera.lookAt(...cam.look); R.camera.updateMatrixWorld();
    scene.updateMatrixWorld(true);
    const out = new THREE.Scene();
    const kindOf = (m) => m.isMeshToonMaterial ? 'toon' : m.isMeshBasicMaterial ? 'basic' : m.isMeshLambertMaterial ? 'lambert' : m.isMeshStandardMaterial ? 'standard' : m.isShaderMaterial ? 'shader' : 'other';
    const tag = (m, extra = {}) => { m.userData = { kg: { kind: kindOf(m), transparent: !!m.transparent, opacity: m.opacity ?? 1, additive: m.blending === THREE.AdditiveBlending, vc: !!m.vertexColors, ...extra } }; return m; };
    const flags = (src) => ({ leaf: !!src.userData?.kgLeaf, face: !!(src.map && src.map.magFilter === THREE.NearestFilter && !src.userData?.kgLeaf) });
    const plain = (src) => {                                   // exporter-friendly copy of a material
      const m = new THREE.MeshStandardMaterial({ color: src.color ? src.color.clone() : new THREE.Color(1, 1, 1), map: src.map || null, vertexColors: !!src.vertexColors,
        transparent: !!src.transparent, opacity: src.opacity ?? 1, side: src.side, alphaTest: src.alphaTest || 0, roughness: src.roughness ?? 0.8, metalness: src.metalness ?? 0 });
      if (src.emissive && src.emissiveIntensity) { m.emissive.copy(src.emissive); m.emissiveIntensity = src.emissiveIntensity; }
      tag(m, { kind: kindOf(src), ...flags(src) }); m.name = src.name || kindOf(src); return m;
    };
    const mats = new Map(); const conv = (m) => { if (!mats.has(m)) mats.set(m, plain(m)); return mats.get(m); };
    let n = 0, skipped = 0;
    const visible = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    scene.traverse((o) => {
      if (!o.isMesh || !visible(o) || o.matrixWorld.elements.some(Number.isNaN)) return;   // unplaced actors
      const src = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!src) return;
      // sky, sun disc, moon and cloud shell (fog:false), decals and soft sprites (no depth write)
      const river = o === R.life?.water;
      if (!river && (src.fog === false || src.isShaderMaterial || (src.transparent && src.depthWrite === false && src.blending !== THREE.AdditiveBlending))) { skipped++; return; }
      let geo, mat;
      if (o.isInstancedMesh) {                                 // bake instances with their colours
        const parts = [], m4 = new THREE.Matrix4(), c = new THREE.Color();
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m4); const g = o.geometry.clone().applyMatrix4(m4); if (g.index) g.toNonIndexed();
          const nv = g.attributes.position.count, col = new Float32Array(nv * 3);
          if (o.instanceColor) o.getColorAt(i, c); else c.setRGB(1, 1, 1);
          for (let k = 0; k < nv; k++) col.set([c.r, c.g, c.b], k * 3);
          for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
          g.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts.push(g.index ? g.toNonIndexed() : g);
        }
        if (!parts.length) return;
        geo = mergeGeometries(parts, false); if (!geo) return;
        mat = plain(src); mat.vertexColors = true; mat.userData.kg.vc = true;
        for (const g of parts) if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      } else if (o.isSkinnedMesh) {                            // bake the current pose of the rigged cast
        const g0 = o.geometry, n = g0.attributes.position.count, pos = new Float32Array(n * 3), v = new THREE.Vector3();
        for (let i = 0; i < n; i++) { o.getVertexPosition(i, v); pos.set([v.x, v.y, v.z], i * 3); }
        geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        for (const a of ['uv', 'color']) if (g0.attributes[a]) geo.setAttribute(a, g0.attributes[a]);
        if (g0.index) geo.setIndex(g0.index);
        geo.computeVertexNormals(); mat = conv(src);
      } else { geo = o.geometry; mat = conv(src); }
      const isRiver = river;
      if (isRiver) { mat = tag(new THREE.MeshStandardMaterial({ color: '#2c4a40', roughness: 0.05 }), { kind: 'water' }); mat.name = 'kg_water'; }
      const m = new THREE.Mesh(geo, mat); m.name = isRiver ? 'kg_river' : (o.name || 'm') + '_' + (n++);
      o.matrixWorld.decompose(m.position, m.quaternion, m.scale);
      m.userData = { kg: { cast: o.castShadow, receive: o.receiveShadow } };
      out.add(m);
    });
    // practical lights at their current strengths (lanterns, bulbs, stove, dhuni, train)
    let nl = 0;
    scene.traverse((o) => {
      if (!o.isPointLight || o.intensity <= 0 || !visible(o) || o.matrixWorld.elements.some(Number.isNaN)) return;
      const l = new THREE.PointLight(o.color, o.intensity, o.distance, o.decay); o.getWorldPosition(l.position); l.name = 'kg_light_' + (nl++); out.add(l);
    });
    out.userData = { kg: { hours: R.hours, meshes: n, skipped, lights: nl, fog: R.scene.fog ? '#' + R.scene.fog.color.getHexString() : null } };
    const buf = await new GLTFExporter().parseAsync(out, { binary: true, onlyVisible: true, maxTextureSize: 1024 });
    let s = ''; const u8 = new Uint8Array(buf); for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    console.info('export', JSON.stringify(out.userData.kg));
    return btoa(s);
  }, s);
  const file = path.join(OUT, `${s.name}.glb`);
  fs.writeFileSync(file, Buffer.from(b64, 'base64'));
  console.log(s.name, (fs.statSync(file).size / 1e6).toFixed(1), 'MB');
  await page.close();
}
await browser.close(); server.close();
