// Exposed-face voxel mesher: one BufferGeometry per body part holding only the
// cube faces that touch air, coloured per vertex. A carved character drops from
// ~12 triangles per voxel (hidden faces included) to roughly 2 to 3, with one
// draw call per part, and reads identically.
import * as THREE from 'three';

const DIRS = [
  [1, 0, 0, [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]],
  [-1, 0, 0, [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]]],
  [0, 1, 0, [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]],
  [0, -1, 0, [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
  [0, 0, 1, [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]]],
  [0, 0, -1, [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]],
];

// list: [[x, y, z, paletteIndex], ...] in voxel units; s: metres per voxel;
// base: voxel-space corner that maps to the holder's origin; pal: THREE.Color[] (linear)
const G = 1.02;   // cubes overlap 2% like the old instanced boxes, so part seams never open
export function voxelGeometry(list, s, base, pal) {
  const key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
  const occ = new Set(list.map(([x, y, z]) => key(x, y, z)));
  const pos = [], nor = [], col = [];
  for (const [x, y, z, c] of list) {
    const k = pal[c];
    for (const [dx, dy, dz, quad] of DIRS) {
      if (occ.has(key(x + dx, y + dy, z + dz))) continue;
      const v = quad.map(([a, b, d]) => [(x + 0.5 + (a - 0.5) * G - base[0]) * s, (y + 0.5 + (b - 0.5) * G - base[1]) * s, (z + 0.5 + (d - 0.5) * G - base[2]) * s]);
      for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...v[i]); nor.push(dx, dy, dz); col.push(k.r, k.g, k.b); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}
