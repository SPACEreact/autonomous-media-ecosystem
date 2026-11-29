// Exposed-face 2D greedy voxel mesher: merges adjacent coplanar same-colour voxel faces into
// maximal rectangles while keeping the 2% cube overlap pad so part seams never open.
// Drops carved character triangle counts by ~15x with identical pixel-art shading.
import * as THREE from 'three';

// list: [[x, y, z, paletteIndex], ...] in voxel units; s: metres per voxel;
// base: voxel-space corner that maps to the holder's origin; pal: THREE.Color[] (linear)
const G = 1.02, PAD = (G - 1) * 0.5;
export function voxelGeometry(list, s, base, pal) {
  const key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
  const occ = new Set(list.map(([x, y, z]) => key(x, y, z)));
  const pos = [], nor = [], col = [];
  const p = [0, 0, 0], q = [0, 0, 0], nrm = [0, 0, 0];
  const pushV = (kCoord, uCoord, vCoord, axis, uAx, vAx, kCol) => {
    q[axis] = (kCoord - base[axis]) * s; q[uAx] = (uCoord - base[uAx]) * s; q[vAx] = (vCoord - base[vAx]) * s;
    pos.push(q[0], q[1], q[2]); nor.push(nrm[0], nrm[1], nrm[2]); col.push(kCol.r, kCol.g, kCol.b);
  };
  for (let axis = 0; axis < 3; axis++) {
    const uAx = (axis + 1) % 3, vAx = (axis + 2) % 3;
    for (const sign of [1, -1]) {
      nrm[0] = nrm[1] = nrm[2] = 0; nrm[axis] = sign;
      const slices = new Map();
      for (const v of list) {
        p[0] = v[0]; p[1] = v[1]; p[2] = v[2]; p[axis] += sign;
        if (occ.has(key(p[0], p[1], p[2]))) continue;
        const k = v[axis], ck = (v[uAx] + 512) * 4096 + (v[vAx] + 512);
        let sl = slices.get(k);
        if (!sl) { sl = new Map(); slices.set(k, sl); }
        sl.set(ck, v[3]);
      }
      for (const [k, cells] of slices) {
        let minU = 1e9, maxU = -1e9, minV = 1e9, maxV = -1e9;
        for (const ck of cells.keys()) {
          const ui = Math.floor(ck / 4096) - 512, vi = (ck & 4095) - 512;
          if (ui < minU) minU = ui; if (ui > maxU) maxU = ui;
          if (vi < minV) minV = vi; if (vi > maxV) maxV = vi;
        }
        const uw = maxU - minU + 1, vh = maxV - minV + 1;
        const grid = new Int32Array(uw * vh).fill(-1);
        for (const [ck, c] of cells) grid[(Math.floor(ck / 4096) - 512 - minU) * vh + ((ck & 4095) - 512 - minV)] = c;
        const kC = k + (sign > 0 ? 1 + PAD : -PAD);
        for (let ui = 0; ui < uw; ui++) {
          for (let vi = 0; vi < vh; ) {
            const ci = grid[ui * vh + vi];
            if (ci < 0) { vi++; continue; }
            let h = 1; while (vi + h < vh && grid[ui * vh + vi + h] === ci) h++;
            let w = 1;
            outer: while (ui + w < uw) {
              for (let dh = 0; dh < h; dh++) if (grid[(ui + w) * vh + vi + dh] !== ci) break outer;
              w++;
            }
            for (let dw = 0; dw < w; dw++) for (let dh = 0; dh < h; dh++) grid[(ui + dw) * vh + vi + dh] = -1;
            const u0 = minU + ui - PAD, u1 = minU + ui + w + PAD, v0 = minV + vi - PAD, v1 = minV + vi + h + PAD, kCol = pal[ci];
            if (sign > 0) {
              pushV(kC, u0, v0, axis, uAx, vAx, kCol); pushV(kC, u1, v0, axis, uAx, vAx, kCol); pushV(kC, u1, v1, axis, uAx, vAx, kCol);
              pushV(kC, u0, v0, axis, uAx, vAx, kCol); pushV(kC, u1, v1, axis, uAx, vAx, kCol); pushV(kC, u0, v1, axis, uAx, vAx, kCol);
            } else {
              pushV(kC, u0, v0, axis, uAx, vAx, kCol); pushV(kC, u1, v1, axis, uAx, vAx, kCol); pushV(kC, u1, v0, axis, uAx, vAx, kCol);
              pushV(kC, u0, v0, axis, uAx, vAx, kCol); pushV(kC, u0, v1, axis, uAx, vAx, kCol); pushV(kC, u1, v1, axis, uAx, vAx, kCol);
            }
            vi += h;
          }
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}
