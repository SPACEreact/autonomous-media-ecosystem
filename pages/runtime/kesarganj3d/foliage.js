// Leaf cards: every canopy blob in the town gets a shell of flat planes, each painted with a
// pixel-art leaf cluster (nearest filtered, alpha tested), so trees read as leaves with a broken
// silhouette and cast dappled shadows. The blob stays inside as the dense shaded core. Cards are
// one InstancedMesh per canopy, parented to the blob, so life.js wind sway moves them too.
import * as THREE from 'three';
import * as TX from './textures.js?v=mx39670h';

let tex;
function leafTexture() {
  if (tex) return tex;
  // 32x32 pixel art: overlapping pointed leaves (peepal / neem feel) in three tones and a dark edge
  const S = 32, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S), d = img.data;
  let seed = 5; const R = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const put = (x, y, r, gg, b) => { if (x < 0 || y < 0 || x >= S || y >= S) return; const i = (y * S + x) * 4; d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255; };
  const tones = [[120, 122, 118], [172, 175, 168], [232, 235, 226]];   // values only: each card is tinted
  for (let k = 0; k < 7; k++) {
    const cx = 6 + R() * 20, cy = 6 + R() * 20, a = R() * Math.PI, len = 7 + R() * 6, wid = 2.4 + R() * 1.6;
    const ca = Math.cos(a), sa = Math.sin(a);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const u = dx * ca + dy * sa, v = -dx * sa + dy * ca;          // along / across the leaf
      const t = u / len;
      if (t < -1 || t > 1) continue;
      const half = wid * (1 - t * t) * (t > 0 ? 1 - t * 0.35 : 1);   // pointed tip
      const av = Math.abs(v);
      if (av > half) continue;
      const tone = av > half - 0.9 ? [78, 80, 76] : (v > 0 ? tones[2] : tones[1]);
      const mid = av < 0.5 ? tones[0] : tone;                        // midrib
      put(x, y, ...mid);
    }
  }
  g.putImageData(img, 0, 0);
  tex = new THREE.CanvasTexture(c);
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function addLeafCards(life, { density = 18, max = 220 } = {}) {
  const map = leafTexture();
  const mats = new Map();
  const card = new THREE.PlaneGeometry(1, 1);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), n = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  let canopies = 0, cards = 0;
  for (const it of life.leaves) {
    const o = it.o, r = o.geometry.parameters.radius;
    const R = r * Math.max(o.scale.x, o.scale.y, o.scale.z);
    const N = Math.max(24, Math.min(max, Math.round(density * R * R)));
    const base = o.material.color;
    const key = base.getHexString();
    if (!mats.has(key)) {
      const m = new THREE.MeshToonMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, gradientMap: TX.toonRamp(), color: '#ffffff' });
      m.userData.kgLeaf = true; mats.set(key, m);
    }
    const im = new THREE.InstancedMesh(card, mats.get(key), N);
    im.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5 });
    im.castShadow = false; im.receiveShadow = true;
    let s = (Math.floor(o.position.x * 73 + o.position.z * 37 + o.position.y * 11) >>> 0) || 1;
    const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    const size = Math.min(0.9, Math.max(0.35, R * 0.5)) / Math.max(o.scale.x, o.scale.y, o.scale.z);
    for (let i = 0; i < N; i++) {
      // a shell around the blob, thicker on top where the light lands
      const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, up = Math.max(u, rnd() * 2 - 1);
      n.set(Math.sqrt(1 - up * up) * Math.cos(th), up, Math.sqrt(1 - up * up) * Math.sin(th));
      p.copy(n).multiplyScalar(r * (0.82 + rnd() * 0.36));
      // face mostly outward with a random roll and tilt, never edge-on to everything
      q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      e.set((rnd() - 0.5) * 1.2, (rnd() - 0.5) * 1.2, rnd() * Math.PI * 2);
      q.multiply(new THREE.Quaternion().setFromEuler(e));
      const k = size * (0.75 + rnd() * 0.5); sc.set(k, k, k);
      m4.compose(p, q, sc); im.setMatrixAt(i, m4);
      // tint from the canopy colour: lighter on top, a little hue drift per card
      col.copy(base).multiplyScalar(1.25 + 0.4 * n.y + (rnd() - 0.5) * 0.3);
      col.offsetHSL((rnd() - 0.5) * 0.03, 0, 0);
      im.setColorAt(i, col);
    }
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.userData.keep = true; im.name = 'leaf_cards';
    o.add(im); canopies++; cards += N;
  }
  return { canopies, cards };
}

// Model trees (glTF): scatter cards over the green leaf surfaces of tree-like models, area
// weighted, facing out along the surface normal. The leaf mesh is kept out of static batching.
const TREEISH = /shade-tree|bougainvillea|plant-basket/;
const LEAFY = /crown|sway|foliage|canopy|leaves|bougainvillea-body|plant/;
export function addLeafCardsToModels(scene, { perM2 = 7, max = 2600 } = {}) {
  const map = leafTexture();
  const pivots = []; scene.traverse((o) => { if (o.userData.model && TREEISH.test(o.userData.model)) pivots.push(o); });
  const card = new THREE.PlaneGeometry(1, 1);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nrm = new THREE.Vector3(), p = new THREE.Vector3(), ws = new THREE.Vector3();
  const q = new THREE.Quaternion(), e = new THREE.Euler(), m4 = new THREE.Matrix4(), sc = new THREE.Vector3(), col = new THREE.Color();
  let cards = 0, meshes = 0;
  scene.updateMatrixWorld(true);
  for (const pv of pivots) pv.traverse((m) => {
    if (!m.isMesh || m.name === 'leaf_cards') return;
    const mc = (Array.isArray(m.material) ? m.material[0] : m.material).color;
    const vcol = m.geometry.attributes.color;
    const green = mc && mc.g > mc.r * 1.1 && mc.g > mc.b * 1.15;
    if (!green && !(vcol && LEAFY.test(m.name))) return;
    const pos = m.geometry.attributes.position, idx = m.geometry.index;
    const tri = idx ? idx.count / 3 : pos.count / 3;
    m.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), ws);
    const k = (ws.x + ws.y + ws.z) / 3;
    // area table in world m2
    const area = new Float32Array(tri); let tot = 0;
    const vi = (i) => (idx ? idx.getX(i) : i);
    for (let i = 0; i < tri; i++) {
      a.fromBufferAttribute(pos, vi(i * 3)); b.fromBufferAttribute(pos, vi(i * 3 + 1)); c.fromBufferAttribute(pos, vi(i * 3 + 2));
      tot += b.sub(a).cross(c.sub(a)).length() * 0.5 * k * k; area[i] = tot;
    }
    const N = Math.min(max, Math.round(tot * perM2)); if (N < 8) return;
    const im = new THREE.InstancedMesh(card, new THREE.MeshToonMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, gradientMap: TX.toonRamp(), color: '#ffffff' }), N);
    im.material.userData.kgLeaf = true;
    im.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5 });
    im.castShadow = false; im.receiveShadow = true;
    let s = 977 + meshes * 131; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const r = rnd() * tot; let lo = 0, hi = tri - 1; while (lo < hi) { const md = (lo + hi) >> 1; if (area[md] < r) lo = md + 1; else hi = md; }
      a.fromBufferAttribute(pos, vi(lo * 3)); b.fromBufferAttribute(pos, vi(lo * 3 + 1)); c.fromBufferAttribute(pos, vi(lo * 3 + 2));
      let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
      p.copy(a).addScaledVector(b.clone().sub(a), u).addScaledVector(c.clone().sub(a), v);
      nrm.copy(b).sub(a).cross(c.clone().sub(a)).normalize();
      p.addScaledVector(nrm, (0.05 + rnd() * 0.12) / k);
      q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nrm); e.set((rnd() - 0.5) * 1.3, (rnd() - 0.5) * 1.3, rnd() * 6.283); q.multiply(new THREE.Quaternion().setFromEuler(e));
      const z = (0.42 + rnd() * 0.3) / k; sc.set(z, z, z);
      m4.compose(p, q, sc); im.setMatrixAt(i, m4);
      if (vcol) col.fromBufferAttribute(vcol, vi(lo * 3)); else col.copy(mc);
      col.multiplyScalar(1.15 + (rnd() - 0.5) * 0.35 + 0.25 * Math.max(0, nrm.y)); im.setColorAt(i, col);
    }
    im.name = 'leaf_cards'; im.userData.keep = true; m.userData.keep = true; m.add(im); cards += N; meshes++;
  });
  return { meshes, cards };
}

// ---------------------------------------------------------------------------------------------
// Batching: every canopy blob was its own mesh swayed on the CPU, and its leaf cards another draw;
// with ~840 canopies that was ~1,700 draws (x2 with the shadow pass). This merges blobs into one
// vertex-coloured mesh and cards into one InstancedMesh per 24 m cell, and moves the wind sway into
// the vertex shader (same motion: per-canopy phase from world position, more sway higher up).
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const swayUniforms = { kgT: { value: 0 }, kgWind: { value: 1 } };
const SWAY = `
  vec3 kgSway(vec3 p){ float ph = dot(p.xz, vec2(0.9, 0.5)) + p.y;
    float a = 0.045 * kgWind * clamp((p.y - 1.2) / 4.0, 0.0, 1.0);
    return vec3(sin(kgT * 1.3 + ph), 0.0, cos(kgT * 1.1 + ph) * 0.6) * a; }`;
function swayMaterial(mat, instanced) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, swayUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float kgT, kgWind;${SWAY}`)
      .replace('#include <project_vertex>', `
        vec4 mvPosition = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          mvPosition.xyz += kgSway((modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz);
        #else
          mvPosition.xyz += kgSway((modelMatrix * mvPosition).xyz);
        #endif
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`);
  };
  mat.customProgramCacheKey = () => (instanced ? 'kgSwayI' : 'kgSwayB');
  return mat;
}

export function batchFoliage(scene, life, { cell = 64 } = {}) {
  scene.updateMatrixWorld(true);
  const blobs = new Map(), cards = new Map();
  const key = (v) => `${Math.floor(v.x / cell)},${Math.floor(v.z / cell)}`;
  const wp = new THREE.Vector3(), m4 = new THREE.Matrix4(), c = new THREE.Color();
  let leafMat = null;
  for (const it of life.leaves) {
    const o = it.o; o.getWorldPosition(wp); const k = key(wp);
    // blob -> world-space geometry with its colour baked in
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal'].includes(a)) g.deleteAttribute(a);
    const col = new Float32Array(g.attributes.position.count * 3); c.copy(o.material.color);
    for (let i = 0; i < col.length; i += 3) { col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (!blobs.has(k)) blobs.set(k, []); blobs.get(k).push(g);
    // its leaf cards -> world matrices + colours
    for (const ch of o.children) if (ch.isInstancedMesh && ch.name === 'leaf_cards') {
      leafMat ??= ch.material;
      if (!cards.has(k)) cards.set(k, []);
      for (let i = 0; i < ch.count; i++) { ch.getMatrixAt(i, m4); m4.premultiply(ch.matrixWorld); const cc = new THREE.Color(); ch.getColorAt(i, cc); cards.get(k).push([m4.clone(), cc]); }
    }
    o.parent.remove(o);
  }
  const blobMat = swayMaterial(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: TX.toonRamp() }), false);
  const cardMat = leafMat ? swayMaterial(leafMat.clone(), true) : null;
  if (cardMat) cardMat.userData.kgLeaf = true;
  const depth = leafMat ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafMat.map, alphaTest: 0.5 }) : null;
  let draws = 0;
  for (const [k, list] of blobs) {
    const merged = mergeGeometries(list, false); if (!merged) continue;
    const m = new THREE.Mesh(merged, blobMat); m.castShadow = m.receiveShadow = true; m.name = 'canopy_batch'; m.userData.keep = true; m.userData.noBake = false;
    scene.add(m); draws++;
    const cl = cards.get(k);
    if (cl && cardMat) {
      const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), cardMat, cl.length);
      cl.forEach(([mm, cc], i) => { im.setMatrixAt(i, mm); im.setColorAt(i, cc); });
      im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; im.computeBoundingSphere();
      im.customDepthMaterial = depth; im.castShadow = false; im.receiveShadow = true; im.name = 'leaf_cards'; im.userData.keep = true; im.userData.noBake = true;
      scene.add(im); draws++;
    }
  }
  const n = life.leaves.length; life.leaves.length = 0;      // the CPU sway loop has nothing left to do
  return { canopies: n, draws };
}
