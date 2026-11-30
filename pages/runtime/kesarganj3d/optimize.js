// Lightweight runtime helpers for roam mode.
// collectColliders: oriented boxes for every solid static mesh, in a spatial hash,
//   so walking uses a few cheap box tests instead of raycasting triangles.
// mergeStatic: bakes static meshes into one mesh per (material, 24 m cell), which
//   turns thousands of draw calls into a few hundred and keeps frustum culling.
// Anything that moves (life layer, cloth, water, sky, lights, puppets) is left alone.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const MOVING = ['sway', 'bob', 'flutter', 'cloth', 'water', 'graze', 'keep'];

function isDynamic(o, keep) {
  for (let p = o; p; p = p.parent) {
    if (keep.has(p)) return true;
    const u = p.userData;
    if (u && MOVING.some((k) => u[k])) return true;
  }
  return false;
}

// ---------- colliders ----------
export function collectColliders(root, keep = new Set()) {
  root.updateMatrixWorld(true);
  const list = [];
  const moving = [];
  const wb = new THREE.Box3();
  root.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || !m.visible) return;
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    if (!mat || mat.fog === false) return;                         // sky dome, sun disc
    const water = !!m.userData.water;
    if (m.userData.movingCollider) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      moving.push(m);
      return;
    }
    if (!water && isDynamic(m, keep)) return;
    const g = m.geometry;
    if (g.type === 'TubeGeometry' && g.parameters.radius < .035) return;
    if (!g.boundingBox) g.computeBoundingBox();
    wb.copy(g.boundingBox).applyMatrix4(m.matrixWorld);
    const s = wb.getSize(new THREE.Vector3());
    if (!water && Math.max(s.x, s.y, s.z) < 0.12) return;          // crumbs, buttons, leaves
    if (g.type === 'IcosahedronGeometry' && wb.min.y > 1.8) return;  // canopy blobs above head height
    const inv = m.matrixWorld.clone().invert();
    const sc = new THREE.Vector3().setFromMatrixScale(inv);
    list.push({ inv, min: g.boundingBox.min.clone(), max: g.boundingBox.max.clone(), wmin: wb.min.clone(), wmax: wb.max.clone(), r: (sc.x + sc.z) / 2, water });
  });
  const CELL = 4, grid = new Map();
  const key = (i, k) => i * 73856093 ^ k * 19349663;
  list.forEach((c, idx) => {
    for (let i = Math.floor(c.wmin.x / CELL); i <= Math.floor(c.wmax.x / CELL); i++)
      for (let k = Math.floor(c.wmin.z / CELL); k <= Math.floor(c.wmax.z / CELL); k++) {
        const kk = key(i, k); if (!grid.has(kk)) grid.set(kk, []); grid.get(kk).push(idx);
      }
  });
  const near = (x, z) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || [];
  const mInv = new THREE.Matrix4();
  const p = new THREE.Vector3(), o = new THREE.Vector3(), d = new THREE.Vector3();

  return {
    count: list.length + moving.length,
    // highest surface under (x, z) at or below y; returns {y, water}
    ground(x, z, y) {
      let best = -Infinity, wat = false;
      for (const i of near(x, z)) {
        const c = list[i];
        if (c.wmin.y > y || x < c.wmin.x - 0.01 || x > c.wmax.x + 0.01 || z < c.wmin.z - 0.01 || z > c.wmax.z + 0.01) continue;
        o.set(x, y, z).applyMatrix4(c.inv); d.set(x, y - 1, z).applyMatrix4(c.inv).sub(o);
        // ray / box slab test in local space; t is in world metres since d maps 1 m down
        let t0 = 0, t1 = 60, hit = true;
        for (const ax of ['x', 'y', 'z']) {
          if (Math.abs(d[ax]) < 1e-9) { if (o[ax] < c.min[ax] - 1e-4 || o[ax] > c.max[ax] + 1e-4) { hit = false; break; } continue; }
          let a = (c.min[ax] - o[ax]) / d[ax], b = (c.max[ax] - o[ax]) / d[ax]; if (a > b) [a, b] = [b, a];
          t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) { hit = false; break; }
        }
        if (hit && y - t0 > best) { best = y - t0; wat = c.water; }
      }
      return { y: best, water: wat };
    },
    // is a body of radius r standing at (x, feet, z) overlapping something solid?
    blocked(x, z, feet, r = 0.26, heights = [0.5, 1.0, 1.5]) {
      for (const mesh of moving) {
        if (Math.abs(mesh.matrixWorld.elements[12]-x)>2 || Math.abs(mesh.matrixWorld.elements[14]-z)>2) continue;
        mesh.updateWorldMatrix(true,false);
        const inv = mInv.copy(mesh.matrixWorld).invert();
        const box = mesh.geometry.boundingBox;
        for (const h of heights) {
          p.set(x,feet+h,z).applyMatrix4(inv);
          if (p.y>=box.min.y && p.y<=box.max.y &&
              p.x>=box.min.x-r && p.x<=box.max.x+r &&
              p.z>=box.min.z-r && p.z<=box.max.z+r) return true;
        }
      }
      for (const i of near(x, z)) {
        const c = list[i];
        if (c.water || x < c.wmin.x - r || x > c.wmax.x + r || z < c.wmin.z - r || z > c.wmax.z + r) continue;
        const rl = r * c.r;
        for (const h of heights) {
          const y = feet + h; if (y < c.wmin.y || y > c.wmax.y) continue;
          p.set(x, y, z).applyMatrix4(c.inv);
          if (p.x > c.min.x - rl && p.x < c.max.x + rl && p.y > c.min.y - rl && p.y < c.max.y + rl && p.z > c.min.z - rl && p.z < c.max.z + rl) {
            return true;
          }
        }
      }
      return false;
    },
  };
}

// ---------- material dedupe ----------
// Surfaces clone their texture just to set a repeat, so nearly every mesh has its
// own material. Bake repeat/offset into the UVs, share one texture per image, and
// share one material per look; batching then actually merges.
export function dedupeMaterials(root, keep = new Set(), keepMats = new Set()) {
  const texes = new Map(), mats = new Map();
  let before = new Set(), after = new Set();
  root.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || Array.isArray(m.material) || isDynamic(m, keep)) return;
    const mt = m.material; before.add(mt);
    if (keepMats.has(mt) || mt.fog === false || mt.isShaderMaterial) return;
    let map = mt.map;
    if (map && m.geometry.attributes.uv && (map.repeat.x !== 1 || map.repeat.y !== 1 || map.offset.x || map.offset.y || map.rotation)) {
      map.updateMatrix();
      const g = m.geometry.clone(), uv = g.attributes.uv, v = new THREE.Vector2();
      for (let i = 0; i < uv.count; i++) { v.fromBufferAttribute(uv, i).applyMatrix3(map.matrix); uv.setXY(i, v.x, v.y); }
      m.geometry = g;
      const tk = map.source.uuid + '|' + map.wrapS + map.wrapT + map.magFilter;
      if (!texes.has(tk)) { const t = map.clone(); t.repeat.set(1, 1); t.offset.set(0, 0); t.rotation = 0; t.needsUpdate = true; texes.set(tk, t); }
      map = texes.get(tk);
    } else if (map) {
      const tk = map.source.uuid + '|' + map.wrapS + map.wrapT + map.magFilter + '|id';
      if (!texes.has(tk)) texes.set(tk, map);
      map = texes.get(tk);
    }
    const key = [mt.type, mt.color?.getHexString(), map?.uuid, mt.gradientMap?.uuid, mt.transparent, mt.opacity, mt.side, mt.alphaTest,
      mt.vertexColors, mt.emissive?.getHexString(), mt.emissiveIntensity, mt.depthWrite, mt.alphaMap?.uuid].join('|');
    if (!mats.has(key)) { const n = mt.clone(); n.map = map; mats.set(key, n); }
    m.material = mats.get(key); after.add(m.material);
  });
  return { before: before.size, after: after.size };
}

// ---------- static batching ----------
export function mergeStatic(root, keep = new Set(), cell = 64, keepMats = new Set()) {
  root.updateMatrixWorld(true);
  const groups = new Map(), vcolMats = new Map(), victims = [];
  const c = new THREE.Vector3(), sz = new THREE.Vector3(), box = new THREE.Box3();
  root.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || Array.isArray(m.material) || !m.visible) return;
    const mt = m.material;
    if (mt.fog === false || m.userData.staticCollision || isDynamic(m, keep) || m.morphTargetInfluences) return;
    const g = m.geometry;
    if (!g.attributes.position) return;
    const attrs = Object.keys(g.attributes).filter((a) => ['position', 'normal', 'uv', 'color'].includes(a)).sort();
    if (!attrs.includes('normal')) return;
    if (!g.boundingBox) g.computeBoundingBox();
    box.copy(g.boundingBox).applyMatrix4(m.matrixWorld);
    box.getCenter(c); box.getSize(sz);
    const useVcol = mt.isMeshToonMaterial && !mt.map && !mt.alphaMap && !mt.transparent && !mt.vertexColors && (!mt.emissive || mt.emissive.getHex() === 0) && !keepMats.has(mt) && sz.x * sz.z <= 20;
    let k, grpAttrs = attrs, batchMat = mt;
    if (useVcol) {
      const mk = (mt.gradientMap?.uuid || '') + '|' + mt.side;
      if (!vcolMats.has(mk)) {
        const bm = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: mt.gradientMap, side: mt.side });
        bm.userData.kgBatch = true; vcolMats.set(mk, bm);
      }
      batchMat = vcolMats.get(mk); grpAttrs = ['position', 'normal', 'color'];
      k = ['vcol', mk, m.castShadow, m.receiveShadow, Math.floor(c.x / cell), Math.floor(c.z / cell)].join('|');
    } else {
      k = [mt.uuid, attrs.join(','), m.castShadow, m.receiveShadow, Math.floor(c.x / cell), Math.floor(c.z / cell)].join('|');
    }
    if (!groups.has(k)) groups.set(k, { mat: batchMat, attrs: grpAttrs, vcol: useVcol, cast: m.castShadow, recv: m.receiveShadow, list: [] });
    groups.get(k).list.push(m); victims.push(m);
  });
  let before = victims.length, after = 0;
  for (const grp of groups.values()) {
    if (grp.list.length < 2) { before--; continue; }      // nothing to gain
    const geos = grp.list.map((m) => {
      let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const a of Object.keys(g.attributes)) if (!grp.attrs.includes(a) || (grp.vcol && a === 'color')) g.deleteAttribute(a);
      g.morphAttributes = {}; g.clearGroups();
      g.applyMatrix4(m.matrixWorld);
      if (grp.vcol) {
        const col = new Float32Array(g.attributes.position.count * 3), mc = m.material.color;
        for (let i = 0; i < col.length; i += 3) { col[i] = mc.r; col[i + 1] = mc.g; col[i + 2] = mc.b; }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      }
      if (m.matrixWorld.determinant() < 0) {                    // mirrored: restore winding
        for (const a of grp.attrs) {
          const at = g.attributes[a], n = at.itemSize, arr = at.array;
          for (let i = 0; i < at.count; i += 3) for (let j = 0; j < n; j++) { const t = arr[(i + 1) * n + j]; arr[(i + 1) * n + j] = arr[(i + 2) * n + j]; arr[(i + 2) * n + j] = t; }
        }
      }
      return g;
    });
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    for (const m of grp.list) { m.parent?.remove(m); }
    const mesh = new THREE.Mesh(merged, grp.mat); mesh.castShadow = grp.cast; mesh.receiveShadow = grp.recv;
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    root.add(mesh); after++;
  }
  return { meshesMerged: before, drawsAfter: after, groups: groups.size };
}

// Merge a moving group's parts (a train, a cart) into one mesh per material, in the group's own
// space, so it still moves as one but costs a handful of draws instead of hundreds.
export function mergeLocal(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), m4 = new THREE.Matrix4();
  const by = new Map();
  group.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || Array.isArray(m.material) || m.morphTargetInfluences) return;
    const g = m.geometry; if (!g.attributes.position || !g.attributes.normal) return;
    const attrs = Object.keys(g.attributes).filter((a) => ['position', 'normal', 'uv', 'color'].includes(a)).sort();
    const k = m.material.uuid + '|' + attrs.join(',') + '|' + m.castShadow + m.receiveShadow;
    if (!by.has(k)) by.set(k, { mat: m.material, attrs, cast: m.castShadow, recv: m.receiveShadow, list: [] });
    by.get(k).list.push(m);
  });
  let before = 0, after = 0;
  for (const grp of by.values()) {
    if (grp.list.length < 2) continue;
    const geos = grp.list.map((m) => {
      let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const a of Object.keys(g.attributes)) if (!grp.attrs.includes(a)) g.deleteAttribute(a);
      g.morphAttributes = {}; g.clearGroups();
      m4.multiplyMatrices(inv, m.matrixWorld); g.applyMatrix4(m4);
      return g;
    });
    const merged = mergeGeometries(geos, false); if (!merged) continue;
    for (const m of grp.list) m.parent?.remove(m);
    const mesh = new THREE.Mesh(merged, grp.mat); mesh.castShadow = grp.cast; mesh.receiveShadow = grp.recv;
    group.add(mesh); before += grp.list.length; after++;
  }
  return { before, after };
}
