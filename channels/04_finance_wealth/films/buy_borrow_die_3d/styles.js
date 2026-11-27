// 3d-animator Style Rig (lit / clay / toon / neon)
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const STYLES = ['lit', 'clay', 'toon', 'neon'];

export const LOOK = {
  lit: { bloom: null },
  clay: { color: [0.92, 0.89, 0.83], rough: 0.88, key: 0.62, keyColor: [1.0, 0.88, 0.74], fill: 1.5, bloom: 0.12, dust: false },
  toon: { key: 0.42, keyColor: [1.0, 0.95, 0.86], fill: 2.2, sat: 1.5, light: 1.1, ink: [0.012, 0.011, 0.016], outline: 0.0028, bloom: 0, dust: false },
  neon: {
    key: 0.16, keyColor: [0.42, 0.55, 1.0], fill: 0.45, fillColor: [0.22, 0.28, 0.65], bg: [0.006, 0.008, 0.02],
    coral: [1.0, 0.28, 0.24], tube: [3.0, 0.75, 0.55], glow: 0.45, wallGlow: 0.15, bloom: 0.42, dust: true,
  },
};

const isScreen = (m) => m.isMeshBasicMaterial;
const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

function clayOf(lit) {
  if (isScreen(lit)) return lit;
  const L = LOOK.clay, c = lit.color ?? new THREE.Color(1, 1, 1);
  const col = new THREE.Color().setRGB(...L.color, THREE.SRGBColorSpace).multiplyScalar(0.88 + 0.12 * Math.min(1, Math.sqrt(lum(c))));
  return new THREE.MeshStandardMaterial({ color: col, roughness: L.rough, metalness: 0, side: lit.side, transparent: lit.transparent, opacity: lit.opacity });
}

const TOON_BANDS = (() => {
  const t = new THREE.DataTexture(new Uint8Array([70, 70, 70, 255, 160, 160, 160, 255, 255, 255, 255, 255]), 3, 1);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
})();

function toonOf(lit) {
  if (isScreen(lit)) return lit;
  const L = LOOK.toon, col = (lit.color ?? new THREE.Color(1, 1, 1)).clone(), hsl = {};
  col.getHSL(hsl, THREE.SRGBColorSpace);
  col.setHSL(hsl.h, Math.min(1, hsl.s * L.sat + 0.08), Math.min(0.85, hsl.l * L.light + 0.04), THREE.SRGBColorSpace);
  return new THREE.MeshToonMaterial({ color: col, gradientMap: TOON_BANDS, side: lit.side, transparent: lit.transparent, opacity: lit.opacity });
}

let neonRig = null;
function buildNeon(scene, at) {
  const L = LOOK.neon, g = new THREE.Group(), pts = [];
  for (let i = 0; i <= 48; i++) { const u = i / 48; pts.push(new THREE.Vector3(u * 0.42 - 0.21, 0.025 * Math.sin(u * Math.PI * 3), 0)); }
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.005, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(...L.tube) })));
  const wall = new THREE.PointLight(new THREE.Color(...L.coral), L.wallGlow, 0, 2); wall.position.set(0, 0, 0.06); g.add(wall);
  const room = new THREE.PointLight(new THREE.Color(...L.coral), L.glow, 0, 2); room.position.set(0, -0.25, 0.7); g.add(room);
  g.position.copy(at); g.visible = false; scene.add(g); return g;
}

const saved = { done: false };
export function setStyle(name = 'lit', { scene, key, fill, bloom, neonAt } = {}) {
  if (!STYLES.includes(name)) name = 'lit';
  if (!saved.done) {
    saved.done = true; saved.bg = scene.background?.clone?.() ?? scene.background; saved.bloom = bloom?.strength;
    if (key) saved.key = { c: key.color.clone(), i: key.intensity };
    if (fill) saved.fill = { c: fill.color.clone(), i: fill.intensity };
  }
  const L = LOOK[name];
  scene.traverse((o) => {
    if (o.userData.isHull) return;
    if (o.isPoints) { o.visible = name === 'lit' || !!L.dust; return; }
    if (!o.isMesh || o.userData.lockLit) return;
    o.userData.lit ??= o.material;
    const lit = o.userData.lit, map = (f) => (Array.isArray(lit) ? lit.map(f) : f(lit));
    if (name === 'clay') o.material = map((m) => (m.userData.clay ??= clayOf(m)));
    else if (name === 'toon') o.material = map((m) => (m.userData.toon ??= toonOf(m)));
    else o.material = lit;
  });
  if (name === 'neon' && !neonRig) neonRig = buildNeon(scene, neonAt ?? new THREE.Vector3(0, 0.6, -0.85));
  if (neonRig) neonRig.visible = name === 'neon';
  scene.background = name === 'neon' ? new THREE.Color(...L.bg) : saved.bg;
  if (key && saved.key) { key.color.copy(L.keyColor ? new THREE.Color(...L.keyColor) : saved.key.c); key.intensity = saved.key.i * (L.key ?? 1); }
  if (fill && saved.fill) { fill.color.copy(L.fillColor ? new THREE.Color(...L.fillColor) : saved.fill.c); fill.intensity = saved.fill.i * (L.fill ?? 1); }
  if (bloom) bloom.strength = L.bloom ?? saved.bloom;
  return name;
}
