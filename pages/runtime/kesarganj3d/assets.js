// Third-party asset layer: Poly Haven CC0 photo textures for surfaces and
// Polyfork CC BY 4.0 / Poly Haven CC0 models for props, all converted to the
// town's toon shading so they sit in one hand-crafted look.
// Assets are downloaded by tools/fetch_polyhaven.py and tools/fetch_polyfork.py
// into out/assets/ (not tracked). Missing assets are skipped with a warning.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import * as TX from './textures.js?v=mx39670h';
import { LANDMARKS } from './town.js?v=mx39670h';
import { PROPS } from './corners.js?v=mx39670h';
import { mergeLocal } from './optimize.js?v=mx39670h';

const OUT = new URL('../../out/', import.meta.url).href;
const PH = OUT + 'assets/polyhaven';
const PF = OUT + 'assets/polyfork/models';
const TR = OUT + 'world/trompe';
const USE_TROMPE = new URLSearchParams(location.search).get('trompe') !== '0';

// Surface kinds used by town.js -> Poly Haven texture ids (baseline when ?trompe=0)
const PHOTO = {
  plaster: ['yellow_plaster', 'worn_plaster_wall', 'red_plaster_weathered', 'painted_plaster_wall', 'white_rough_plaster'],
  brick: ['red_brick'],
  wood: ['brown_planks_05'],
  dirt: ['dry_ground_01'],
  stone: ['sandstone_blocks_05'],
  shutter: ['rusty_metal_shutter'],
};
// Painted overcast albedo maps from out/world/trompe/ (default)
const TROMPE_URLS = {
  plaster: [
    `${TR}/plaster_ochre.jpg`,
    `${TR}/plaster_terracotta.jpg`,
    `${TR}/plaster_limecream.jpg`,
    `${TR}/plaster_sandstone_wash.jpg`,
    `${TR}/plaster_indigo_fade.jpg`,
  ],
  brick: [`${TR}/brick_kesarganj.jpg`],
  dirt: [`${TR}/dirt_bazaar_cobble.jpg`],
  stone: [`${TR}/stone_ghat_sandstone.jpg`],
  clockTower: [`${TR}/clock_tower_sandstone.jpg`],
  mandir: [`${TR}/mandir_carved_sandstone.jpg`],
};
// Real-world size (m) one texture tile covers.
const TILE_M = USE_TROMPE
  ? { plaster: 3.2, brick: 2.0, wood: 1.5, dirt: 2.35, stone: 2.2, shutter: 2.2, clockTower: 3.0, mandir: 2.8 }
  : { plaster: 2.5, brick: 1.6, wood: 1.2, dirt: 3.5, stone: 2.5, shutter: 2.0 };

export async function preloadPhotos() {
  const loader = new THREE.TextureLoader();
  const out = {};
  const kinds = new Set([...Object.keys(PHOTO), ...(USE_TROMPE ? Object.keys(TROMPE_URLS) : [])]);
  for (const kind of kinds) {
    out[kind] = [];
    const urls = (USE_TROMPE && TROMPE_URLS[kind])
      ? TROMPE_URLS[kind]
      : (PHOTO[kind] || []).map((id) => `${PH}/textures/${id}/${id}_diff_1k.jpg`);
    for (const url of urls) {
      try {
        const t = await loader.loadAsync(url);
        t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
        t.generateMipmaps = true; t.anisotropy = USE_TROMPE ? 4 : 1; out[kind].push(t);
      } catch { console.warn('missing texture', url); }
    }
  }
  TX.usePhotos(out, TILE_M, { trompe: USE_TROMPE });
}

const gltfCache = new Map();
const loader = new GLTFLoader();
async function loadModel(url) {
  if (!gltfCache.has(url)) gltfCache.set(url, loader.loadAsync(url).then((g) => g.scene).catch(() => null));
  const src = await gltfCache.get(url);
  if (!src) { console.warn('missing model', url); return null; }
  const obj = SkeletonUtils.clone(src);
  obj.traverse((m) => {
    if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const toon = mats.map((s) => new THREE.MeshToonMaterial({
      color: s.color ? s.color.clone() : new THREE.Color('#ffffff'), map: s.map || null,
      vertexColors: !!s.vertexColors, transparent: !!s.transparent, opacity: s.opacity ?? 1,
      alphaTest: s.alphaTest || (s.map && s.transparent ? 0.5 : 0), side: s.side, gradientMap: TX.toonRamp(),
    }));
    m.material = Array.isArray(m.material) ? toon : toon[0];
    m.castShadow = true; m.receiveShadow = true;
  });
  return obj;
}

// Place a model with its base on y, scaled so its height is h meters.
async function place(parent, url, [x, y, z], h, rotY = 0) {
  const obj = await loadModel(url);
  if (!obj) return null;
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const s = h / Math.max(size.y, 1e-3);
  obj.scale.setScalar(s);
  obj.position.set(x - (box.min.x + size.x / 2) * s, y - box.min.y * s, z - (box.min.z + size.z / 2) * s);
  const pivot = new THREE.Group(); pivot.position.set(x, 0, z); obj.position.x -= x; obj.position.z -= z;
  pivot.rotation.y = rotY; pivot.add(obj); parent.add(pivot); pivot.userData.model = url;
  return pivot;
}
// pot plants: the scanned plants ran to ~500k triangles each, a few pixels tall here.
// Swap in hand-built Indian pots (tulsi, money plant) in the toon style.
let potMats;
function potPlant(h, seed) {
  potMats ??= {
    terracotta: new THREE.MeshToonMaterial({ color: '#b5603c' }),
    band: new THREE.MeshToonMaterial({ color: '#efe2c4' }),
    leaves: ['#4f7d3a', '#5f8a3a', '#3f6428'].map((c) => new THREE.MeshToonMaterial({ color: c })),
  };
  const g = new THREE.Group(), R = (k) => Math.abs(Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1;
  const { terracotta, band, leaves } = potMats;
  const ph = h * 0.32, pr = h * 0.2;
  const pot = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [pr * 0.7, 0], [pr, ph * 0.55], [pr * 0.95, ph * 0.9], [pr * 1.08, ph * 0.95], [pr * 1.05, ph], [0, ph]].map(([x, y]) => new THREE.Vector2(x, y)), 10), terracotta);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(pr * 0.99, pr * 0.93, ph * 0.08, 10), band); b.position.y = ph * 0.6;
  g.add(pot, b);
  if (R(1) < 0.5) {                                               // tulsi: dense bushy clusters
    for (let i = 0; i < 9; i++) { const l = new THREE.Mesh(new THREE.IcosahedronGeometry(h * (0.1 + R(i + 2) * 0.06), 0), leaves[i % 3]);
      l.position.set((R(i + 9) - 0.5) * pr * 1.6, ph + h * (0.12 + R(i + 20) * 0.5), (R(i + 30) - 0.5) * pr * 1.6); l.scale.y = 1.3; g.add(l); }
  } else {                                                        // money plant / snake plant: strap leaves
    for (let i = 0; i < 9; i++) { const l = new THREE.Mesh(new THREE.ConeGeometry(h * 0.045, h * (0.45 + R(i + 3) * 0.35), 4), leaves[i % 3]);
      const a = i / 9 * Math.PI * 2; l.position.set(Math.cos(a) * pr * 0.4, ph + h * 0.22, Math.sin(a) * pr * 0.4); l.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35); g.add(l); }
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  mergeLocal(g);
  return g;
}
// Replace ultra-dense Poly Haven scans (20k-30k tris each) with light toon geometry
let propMats;
function getPropMats() {
  return propMats ??= {
    iron: new THREE.MeshToonMaterial({ color: '#2b2d30' }),
    lantern: new THREE.MeshBasicMaterial({ color: '#ffd59a' }),
    wicker: new THREE.MeshToonMaterial({ color: '#b8844c' }),
    wickerRim: new THREE.MeshToonMaterial({ color: '#8f5e32' }),
    can: new THREE.MeshToonMaterial({ color: '#5b6658' }),
    canCap: new THREE.MeshToonMaterial({ color: '#8f8878' }),
  };
}
function streetLamp(h) {
  const g = new THREE.Group(), m = getPropMats(), s = h / 4.0;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * s, 0.16 * s, 0.7 * s, 6), m.iron); base.position.y = 0.35 * s;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * s, 0.09 * s, 3.0 * s, 6), m.iron); post.position.y = 2.0 * s;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24 * s, 0.18 * s, 6), m.iron); cap.position.y = 3.92 * s;
  const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.12 * s, 0), m.lantern); bulb.position.y = 3.74 * s;
  g.add(base, post, cap);
  base.castShadow = post.castShadow = true; cap.castShadow = false;
  mergeLocal(g);
  bulb.castShadow = false; g.add(bulb);
  return g;
}
function wickerBasket(h) {
  const g = new THREE.Group(), m = getPropMats(), r = h * 0.65;
  const pts = [[0, 0], [r * 0.65, 0], [r * 0.95, h * 0.6], [r, h * 0.92], [r * 0.85, h * 0.92], [r * 0.8, h * 0.55], [0, h * 0.12]].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 10), m.wicker);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.94, h * 0.08, 5, 10), m.wickerRim); rim.rotation.x = Math.PI / 2; rim.position.y = h * 0.94;
  body.castShadow = body.receiveShadow = true; rim.castShadow = true;
  g.add(body, rim); mergeLocal(g);
  return g;
}
function metalJerrycan(h) {
  const g = new THREE.Group(), m = getPropMats();
  const body = new THREE.Mesh(new THREE.BoxGeometry(h * 0.72, h * 0.88, h * 0.38), m.can); body.position.y = h * 0.44;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(h * 0.42, h * 0.1, h * 0.12), m.can); handle.position.set(0, h * 0.93, 0);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.07, h * 0.08, h * 0.12, 6), m.canCap); cap.position.set(h * 0.22, h * 0.94, 0);
  body.castShadow = body.receiveShadow = true;
  g.add(body, handle, cap); mergeLocal(g);
  return g;
}
const pf = (id) => `${PF}/${id}.glb`;
const ph = (id) => `${PH}/models/${id}/${id}_1k.gltf`;

// Every prop has a fixed home, like the town itself.
export async function dressTown(scene, { stream = false } = {}) {
  const g = new THREE.Group(); scene.add(g);
  const T = LANDMARKS.tapri.pos;
  const at = (dx, dy, dz) => [T[0] + dx, T[1] + dy, T[2] + dz];
  const jobs = [
    // Kabir's tapri
    [pf('clay-storage-pot-626452'), at(-1.95, 0, 0.55), 0.62, 0.3],
    [pf('plastic-drum-da992f'), at(2.63, 0, -0.62), 0.85, 0],
    [pf('feed-sack-c84641'), at(-2.3, 0, -0.2), 0.5, 0.6],
    [pf('cargo-crate-696892'), at(-2.35, 0, -0.75), 0.45, 0.2],
    [ph('wooden_stool_02'), at(3.4, 0, 0.6), 0.45, 0.4],
    [ph('wooden_stool_02'), at(-1.9, 0, 1.4), 0.45, -0.3],
    [ph('pot_enamel_01'), at(-0.55, 1.06, 0.05), 0.16, 0],
    [ph('brass_pot_01'), at(-0.85, 1.06, -0.05), 0.18, 0],
    [ph('vintage_oil_lamp'), at(0.4, 1.86, -0.55), 0.34, 0],
    [pf('city-bicycle-5b67d1'), at(2.6, 0, -0.95), 1.0, Math.PI / 2],
    [pf('broad-canopy-shade-tree-e7c4a2'), at(-2.4, 0, -2.6), 7.2, 0.4],
    // the lane
    [pf('delivery-moped-1aa2ce'), [6.8, 0, 2.9], 1.1, -0.4],
    [pf('rental-scooter-031ee2'), [-9.2, 0, -3.0], 1.1, 1.4],
    [pf('motorcycle-and-sidecar-7d39b8'), [13, 0, 3.0], 1.1, -1.6],
    [pf('ceramic-pot-stall-7e9181'), [10.4, 0, -3.5], 2.3, 0],
    [pf('banana-plant-978d7f'), [-11.6, 0, -4.2], 3.0, 0.5],
    [pf('bougainvillea-cb4728'), [-10.6, 0, -4.3], 3.4, 0],
    [pf('broad-canopy-shade-tree-e7c4a2'), [16.5, 0, -5.4], 7.5, 0.7],
    [pf('broad-canopy-shade-tree-e7c4a2'), [-29, 0, 6], 8, 2.1],
    [ph('planter_pot_clay'), [-4.6, 0, -4.2], 0.4, 0],
    [ph('potted_plant_01'), [7.6, 0, -4.3], 0.8, 0],
    [ph('potted_plant_02'), [-13.2, 0, -3.0], 0.9, 0],
    [ph('metal_jerrycan'), [8.8, 0, -4.1], 0.4, 0.4],
    // Platform 2 (deck top y = 1)
    [pf('country-station-building-2d8f5e'), [24, 1, -28.6], 6.0, 0],
    [pf('station-clock-post-eaaf63'), [19.5, 1, -23.2], 3.2, 0],
    [pf('station-bench-5f56b4'), [27, 1, -23.4], 0.9, 0],
    [pf('station-lamp-post-7d14dd'), [15, 1, -22.8], 3.4, 0],
    [pf('station-lamp-post-7d14dd'), [33, 1, -22.8], 3.4, 0],
    [pf('tank-steam-locomotive-314bb1'), [18, 0, -19.8], 3.3, Math.PI / 2],
  ];
  for (const [id, p, h, r] of PROPS) jobs.push([id.startsWith('pf:') ? pf(id.slice(3)) : ph(id.slice(3)), p, h, r]);
  let pots = 0;
  const load = async ([u, p, h, r]) => {
    if (/potted_plant|street_lamp_01|wicker_basket_01|metal_jerrycan/.test(u)) {
      const pv = new THREE.Group(); pv.position.set(p[0], 0, p[2]); pv.rotation.y = r;
      const obj = /potted_plant/.test(u) ? (pv.userData.sway = 0.035, potPlant(h, pots++))
        : /street_lamp_01/.test(u) ? streetLamp(h)
        : /wicker_basket_01/.test(u) ? wickerBasket(h) : metalJerrycan(h);
      obj.position.y = p[1]; pv.add(obj); g.add(pv); return;
    }
    const o = await place(g, u, p, h, r);
    if (!o) return null;
    if (/tree|banana|bougainvillea|plant|palm|boat/.test(u)) {
      const leafyMats = new Set();
      o.traverse((m) => { if (m.isMesh && /crown|sway|foliage|canopy|leaves|bougainvillea-body|plant/.test(m.name)) leafyMats.add(m.material.uuid); });
      mergeLocal(o);
      if (leafyMats.size) o.traverse((m) => { if (m.isMesh && !m.name && leafyMats.has(m.material.uuid)) m.name = 'foliage'; });
    }
    if (/crow|pigeon|cat/.test(u)) o.traverse((m) => { if (m.isMesh) m.castShadow = false; });
    if (/tree|banana|bougainvillea|plant|palm/.test(u)) o.userData.sway = h > 3 ? 0.012 : 0.035;   // whole-plant lean in the wind
    if (/boat/.test(u)) o.userData.bob = true;
    return o;
  };
  const deferred = [];
  const proxyMaterial = new THREE.MeshToonMaterial({color:'#827b71'});
  const canStream = /city-bicycle|moped|scooter|sidecar|red-post-box|rooftop-(?:ac-unit|water-tank)|feed-sack|plastic-drum|cargo-crate/;
  await Promise.all(jobs.map(async job => {
    if (!stream || !canStream.test(job[0])) return load(job);
    const [, [x,y,z],h,r] = job;
    const vehicle = /bicycle|moped|scooter|sidecar/.test(job[0]);
    const bounds = new THREE.BoxGeometry(vehicle ? h*1.45 : h*.74,h,vehicle ? h*.41 : h*.74);
    const proxy = new THREE.Mesh(bounds,proxyMaterial);
    proxy.name='streaming collision proxy';
    proxy.position.set(x,y+h/2,z);
    proxy.rotation.y=r;
    // Solid from startup, including for NPC navigation. Rendered detail is loaded separately.
    proxy.userData.staticCollision = true;
    proxy.castShadow=true;
    g.add(proxy);
    deferred.push({job,proxy,bounds:new THREE.Sphere(proxy.position.clone(),Math.max(h*1.7,1.25)), pending:false});
  }));
  const frustum = new THREE.Frustum(), projection = new THREE.Matrix4();
  g.userData.updateVisibleProps = camera => {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const item of deferred) {
      const visible=frustum.intersectsSphere(item.bounds);
      const near=item.bounds.center.distanceToSquared(camera.position)<64;
      if(item.model) {
        item.model.visible=visible||near;
        continue;
      }
      if(item.pending||!(visible||near)) continue;
      if(item.bounds.center.distanceToSquared(camera.position)>4225) continue;
      item.pending=true;
      void load(item.job).then(model=>{
        if(!model) return;
        item.model=model;
        item.proxy.visible=false;
      });
    }
  };
  // Biscuit, the tapri dog: a keyed 2D sprite asleep under the listener bench
  try {
    const t = await new THREE.TextureLoader().loadAsync(OUT + 'world/rig/dog_sleep_key.png');
    t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.NearestFilter;
    const w = 0.78, h = w * t.image.height / t.image.width;
    const dog = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshToonMaterial({ map: t, alphaTest: 0.5, gradientMap: TX.toonRamp(), side: THREE.DoubleSide }));
    dog.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: t, alphaTest: 0.5 });
    dog.position.set(...at(2.35, h / 2 - 0.01, 1.42)); dog.castShadow = true; g.add(dog);
    const blob = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20), TX.contactMaterial(0.65));
    blob.rotation.x = -Math.PI / 2; blob.scale.set(1, 0.35, 1); blob.position.set(...at(2.35, 0.012, 1.44)); g.add(blob);
  } catch { console.warn('missing dog sprite'); }
  return g;
}

export async function placePlayerBicycle(scene) {
  const bike=await place(scene,pf('city-bicycle-5b67d1'),[-4.3,.01,2.36],1.08,Math.PI/2);
  if (bike) {
    bike.name='player-bicycle';
    bike.userData.keep=true;
  }
  return bike;
}
