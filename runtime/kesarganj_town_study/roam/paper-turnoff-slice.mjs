// Turnoff Hero Slice (100 FPS Paper + Watercolor vertical slice) for Kesarganj (Z-up).
// Plain script module (no import/export or closing script tags) bundled by pack.py and lookdev_server.py.

function kp_makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function kp_clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function kp_getBotanicalTileUV(paperTex, idx) {
  if (paperTex && typeof paperTex.getPaperBotanicalUV === 'function') {
    const t = paperTex.getPaperBotanicalUV(idx);
    if (t && Number.isFinite(t.uMin)) return t;
  }
  const i = ((Math.floor(idx) % 8) + 8) % 8;
  const col = i % 4;
  const row = Math.floor(i / 4);
  const pad = 4 / 1024;
  const u0 = col / 4;
  const u1 = (col + 1) / 4;
  const v1 = 1 - row / 2;
  const v0 = 1 - (row + 1) / 2;
  return {
    index: i,
    u0,
    v0,
    u1,
    v1,
    uMin: u0 + pad,
    vMin: v0 + pad,
    uMax: u1 - pad,
    vMax: v1 - pad,
  };
}

function kp_getCanopyTileUV(paperTex, idx) {
  if (paperTex && typeof paperTex.getPaperCanopyUV === 'function') {
    const t = paperTex.getPaperCanopyUV(idx);
    if (t && Number.isFinite(t.uMin)) return t;
  }
  const i = ((Math.floor(idx) % 4) + 4) % 4;
  const col = i % 2;
  const row = Math.floor(i / 2);
  const pad = 8 / 1024;
  const u0 = col / 2;
  const u1 = (col + 1) / 2;
  const v1 = 1 - row / 2;
  const v0 = 1 - (row + 1) / 2;
  return {
    index: i,
    u0,
    v0,
    u1,
    v1,
    uMin: u0 + pad,
    vMin: v0 + pad,
    uMax: u1 - pad,
    vMax: v1 - pad,
  };
}

function kp_buildFallbackGlowTex() {
  const size = 64;
  const px = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x / (size - 1) - 0.5) * 2.0;
      const dy = (y / (size - 1) - 0.5) * 2.0;
      const d = kp_clamp(Math.hypot(dx, dy), 0, 1);
      const a = Math.pow(1.0 - d, 2.2) * (0.45 + 0.55 * Math.pow(1.0 - d, 2.4));
      const idx = (y * size + x) * 4;
      px[idx] = 255;
      px[idx + 1] = 242;
      px[idx + 2] = 198;
      px[idx + 3] = Math.round(kp_clamp(a, 0, 1) * 255);
    }
  }
  const tex = new THREE.DataTexture(px, size, size, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function kp_makeMaterial(opts) {
  if (typeof createWatercolorMaterial === 'function') {
    return createWatercolorMaterial(opts);
  }
  const mat = new THREE.MeshLambertMaterial({
    color: opts.tint !== undefined ? opts.tint : 0xffffff,
    map: opts.washMap || null,
    vertexColors: Boolean(opts.vertexColors),
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    alphaTest: opts.alphaTest || 0,
    transparent: Boolean(opts.transparent),
    opacity: opts.opacity !== undefined ? opts.opacity : 1.0,
  });
  return mat;
}

function kp_buildSliceSampler(index, buffer, turnoff) {
  const SLICE_MIN_X = -32;
  const SLICE_MAX_X = 182;
  const SLICE_MIN_Y = -8;
  const SLICE_MAX_Y = 216;
  const CELL = 4.0;
  const COLS = Math.ceil((SLICE_MAX_X - SLICE_MIN_X) / CELL);
  const ROWS = Math.ceil((SLICE_MAX_Y - SLICE_MIN_Y) / CELL);
  const buckets = new Array(COLS * ROWS);
  const tris = [];

  const groundSet = new Set(['ground', 'bank', 'road', 'gravel', 'Town turnoff ramp']);
  const objects = (index && Array.isArray(index.objects)) ? index.objects : [];

  if (buffer && buffer.byteLength > 0) {
    for (const m of objects) {
      if (!groundSet.has(m.name)) continue;
      if (m.bounds && (m.bounds[1][0] < SLICE_MIN_X || m.bounds[0][0] > SLICE_MAX_X || m.bounds[1][1] < SLICE_MIN_Y || m.bounds[0][1] > SLICE_MAX_Y)) {
        continue;
      }
      const pos = new Float32Array(buffer, m.p, m.vc * 3);
      const idx = new Uint32Array(buffer, m.i, m.ic);
      for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
        const ax = pos[a], ay = pos[a + 1], az = pos[a + 2];
        const bx = pos[b], by = pos[b + 1], bz = pos[b + 2];
        const cx = pos[c], cy = pos[c + 1], cz = pos[c + 2];
        const minX = Math.min(ax, bx, cx), maxX = Math.max(ax, bx, cx);
        const minY = Math.min(ay, by, cy), maxY = Math.max(ay, by, cy);
        if (maxX < SLICE_MIN_X || minX > SLICE_MAX_X || maxY < SLICE_MIN_Y || minY > SLICE_MAX_Y) continue;

        const ti = tris.length;
        tris.push(ax, ay, az, bx, by, bz, cx, cy, cz);
        const gx0 = Math.max(0, Math.floor((minX - SLICE_MIN_X) / CELL));
        const gx1 = Math.min(COLS - 1, Math.floor((maxX - SLICE_MIN_X) / CELL));
        const gy0 = Math.max(0, Math.floor((minY - SLICE_MIN_Y) / CELL));
        const gy1 = Math.min(ROWS - 1, Math.floor((maxY - SLICE_MIN_Y) / CELL));
        for (let gy = gy0; gy <= gy1; gy++) {
          for (let gx = gx0; gx <= gx1; gx++) {
            const bi = gy * COLS + gx;
            if (!buckets[bi]) buckets[bi] = [];
            buckets[bi].push(ti);
          }
        }
      }
    }
  }

  const maskData = turnoff && turnoff.texture && turnoff.texture.image ? turnoff.texture.image.data : null;
  const maskW = turnoff && turnoff.texture && turnoff.texture.image ? (turnoff.texture.image.width || 300) : 300;
  const maskH = turnoff && turnoff.texture && turnoff.texture.image ? (turnoff.texture.image.height || 420) : 420;
  const maskBounds = turnoff && turnoff.bounds ? turnoff.bounds : { x: 16, y: 0, z: 150, w: 210 };

  function sampleTurnoff(x, y) {
    if (!maskData) return { roadDist: -4.0, elev: 5.2, wallDist: 3.2 };
    const u = (x - maskBounds.x) / Math.max(1e-4, maskBounds.z);
    const v = (y - maskBounds.y) / Math.max(1e-4, maskBounds.w);
    if (u < 0 || u > 1 || v < 0 || v > 1) return { roadDist: -4.0, elev: 5.2, wallDist: 3.2 };
    const ix = kp_clamp(Math.round(u * (maskW - 1)), 0, maskW - 1);
    const iy = kp_clamp(Math.round(v * (maskH - 1)), 0, maskH - 1);
    const off = (iy * maskW + ix) * 4;
    return {
      roadDist: (maskData[off] / 255 - 0.5) * 4.0,
      elev: (maskData[off + 1] / 255) * 14.0,
      wallDist: (maskData[off + 2] / 255) * 3.2,
    };
  }

  function sampleGroundZ(x, y, fallbackZ = 5.2) {
    const gx = Math.floor((x - SLICE_MIN_X) / CELL);
    const gy = Math.floor((y - SLICE_MIN_Y) / CELL);
    let bestZ = -1e9;
    if (gx >= 0 && gx < COLS && gy >= 0 && gy < ROWS) {
      const list = buckets[gy * COLS + gx];
      if (list) {
        for (let k = 0; k < list.length; k++) {
          const i = list[k];
          const ax = tris[i], ay = tris[i + 1], az = tris[i + 2];
          const bx = tris[i + 3], by = tris[i + 4], bz = tris[i + 5];
          const cx = tris[i + 6], cy = tris[i + 7], cz = tris[i + 8];
          const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
          if (Math.abs(den) < 1e-6) continue;
          const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / den;
          const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / den;
          const w = 1 - u - v;
          if (u >= -0.003 && v >= -0.003 && w >= -0.003) {
            const z = u * az + v * bz + w * cz;
            if (z > bestZ) bestZ = z;
          }
        }
      }
    }
    if (bestZ > -1e8) return bestZ;
    if (maskData && x >= 16 && x <= 166 && y >= 0 && y <= 210) {
      const ev = sampleTurnoff(x, y).elev;
      if (Number.isFinite(ev) && ev > 0.05) return ev;
    }
    return fallbackZ;
  }

  const houses = Array.isArray(index && index.houses) ? index.houses : [];
  const sliceHouses = houses.filter((h) => h && Array.isArray(h.pose));
  const houseBoxes = sliceHouses.map((h) => {
    const a = Number(h.angle) || 0;
    return {
      x: h.pose[0],
      y: h.pose[1],
      hw: (h.width || 4.4) * 0.5 + 0.25,
      hd: (h.depth || 4.4) * 0.5 + 0.25,
      cos: Math.cos(-a),
      sin: Math.sin(-a),
    };
  });

  function insideHouse(x, y) {
    for (let i = 0; i < houseBoxes.length; i++) {
      const hb = houseBoxes[i];
      const dx = x - hb.x;
      const dy = y - hb.y;
      if (Math.abs(dx) > 9 || Math.abs(dy) > 9) continue;
      const lx = dx * hb.cos - dy * hb.sin;
      const ly = dx * hb.sin + dy * hb.cos;
      if (Math.abs(lx) < hb.hw && Math.abs(ly) < hb.hd) return true;
    }
    return false;
  }

  const exclusionCircles = [
    [52.0, 174.0, 2.0],
    [55.6, 155.8, 1.9],
    [48.0, 198.0, 2.2],
    [53.3, 155.8, 1.0],
    [59.8, 168.4, 1.3],
    [61.5, 166.1, 1.2],
    [41.6, 170.2, 0.9],
    [49.8, 153.2, 1.0],
    [51.3, 165.4, 0.9],
    [52.6, 164.6, 0.9],
    [52.4, 157.1, 1.0],
  ];
  const walkCorridors = [];
  const interiors = Array.isArray(index && index.interiors) ? index.interiors : [];
  for (const intr of interiors) {
    if (Array.isArray(intr.doorway)) {
      exclusionCircles.push([intr.doorway[0], intr.doorway[1], 1.1]);
      if (Array.isArray(intr.laneAnchor)) {
        walkCorridors.push([intr.doorway[0], intr.doorway[1], intr.laneAnchor[0], intr.laneAnchor[1], 1.15]);
      }
    }
  }

  function distToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy;
    if (l2 < 1e-6) return Math.hypot(px - ax, py - ay);
    const t = kp_clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  function isSafeGround(x, y, minRoadClear = 0.36) {
    if (insideHouse(x, y)) return false;
    const to = sampleTurnoff(x, y);
    if (to.roadDist > -minRoadClear) return false;
    for (let i = 0; i < exclusionCircles.length; i++) {
      const c = exclusionCircles[i];
      if (Math.hypot(x - c[0], y - c[1]) < c[2]) return false;
    }
    for (let i = 0; i < walkCorridors.length; i++) {
      const w = walkCorridors[i];
      if (distToSegment(x, y, w[0], w[1], w[2], w[3]) < w[4]) return false;
    }
    return true;
  }

  return {
    sampleTurnoff,
    sampleGroundZ,
    insideHouse,
    isSafeGround,
  };
}

function kp_extractComponents(buffer, obj, minVerts = 3) {
  const pos = new Float32Array(buffer, obj.p, obj.vc * 3);
  const idx = new Uint32Array(buffer, obj.i, obj.ic);
  const par = new Int32Array(obj.vc);
  for (let k = 0; k < obj.vc; k++) par[k] = k;

  function find(x) {
    while (par[x] !== x) {
      par[x] = par[par[x]];
      x = par[x];
    }
    return x;
  }
  function unite(a, b) {
    const ra = find(a), rb = find(b);
    if (ra !== rb) par[rb] = ra;
  }
  for (let t = 0; t < idx.length; t += 3) {
    unite(idx[t], idx[t + 1]);
    unite(idx[t + 1], idx[t + 2]);
  }

  const map = new Map();
  for (let v = 0; v < obj.vc; v++) {
    const r = find(v);
    let c = map.get(r);
    if (!c) {
      c = { minx: 1e9, miny: 1e9, minz: 1e9, maxx: -1e9, maxy: -1e9, maxz: -1e9, sx: 0, sy: 0, sz: 0, n: 0, verts: [] };
      map.set(r, c);
    }
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    if (x < c.minx) c.minx = x;
    if (y < c.miny) c.miny = y;
    if (z < c.minz) c.minz = z;
    if (x > c.maxx) c.maxx = x;
    if (y > c.maxy) c.maxy = y;
    if (z > c.maxz) c.maxz = z;
    c.sx += x;
    c.sy += y;
    c.sz += z;
    c.n++;
    c.verts.push(x, y, z);
  }
  const out = [];
  for (const c of map.values()) {
    if (c.n >= minVerts) out.push(c);
  }
  return out;
}

// Compact inner watercolor-paper canopy core (56 tris, recessed inside layered leaf rosettes across whole town)
function kp_buildSculptedPaperCanopyGeo() {
  const geo = new THREE.SphereGeometry(0.49, 7, 5);
  const pos = geo.attributes.position;
  const sway = new Float32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, y, z) || 1;
    const theta = Math.atan2(y, x);
    const phi = Math.acos(kp_clamp(z / r, -1, 1));
    const cloud =
      0.98 +
      0.26 * Math.sin(theta * 3.0 + 0.4) * Math.sin(phi * 2.0) +
      0.12 * Math.cos(theta * 5.0 - phi * 3.0);
    const zSquash = z > 0 ? 0.91 : 0.67;
    pos.setXYZ(i, x * cloud, y * cloud * 0.92, z * cloud * zSquash);
    sway[i] = kp_clamp((z / 0.42) * 0.5 + 0.5, 0.08, 1.0);
  }
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    const pLen = Math.hypot(px, py, pz) || 1;
    const nx = nrm.getX(i) * 0.40 + (px / pLen) * 0.60;
    const ny = nrm.getY(i) * 0.40 + (py / pLen) * 0.60;
    const nz = nrm.getZ(i) * 0.40 + (pz / pLen) * 0.60 + 0.28;
    const nInv = 1 / (Math.hypot(nx, ny, nz) || 1);
    nrm.setXYZ(i, nx * nInv, ny * nInv, nz * nInv);
  }
  geo.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
  return geo;
}

// 2-plane crossed tilted watercolor-paper canopy rosette (4 tris, outward cup tilt)
function kp_buildCanopyRosetteGeo() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const sways = [];
  const indices = [];

  const planes = [
    { yaw: 0.0, tilt: 0.28 },
    { yaw: Math.PI * 0.34, tilt: -0.26 },
    { yaw: Math.PI * 0.68, tilt: 0.38 },
  ];

  for (let p = 0; p < planes.length; p++) {
    const pl = planes[p];
    const cy = Math.cos(pl.yaw), sy = Math.sin(pl.yaw);
    const ct = Math.cos(pl.tilt), st = Math.sin(pl.tilt);
    const b = positions.length / 3;
    const corners = [
      [-0.64, 0.0, -0.52, 0, 0, 0.22],
      [0.64, 0.0, -0.52, 1, 0, 0.22],
      [-0.64, 0.0, 0.62, 0, 1, 1.00],
      [0.64, 0.0, 0.62, 1, 1, 1.00],
    ];
    for (let k = 0; k < corners.length; k++) {
      const [lx, ly0, lz0, u, v, sw] = corners[k];
      // Tilt slightly forward/backward around X, then rotate by plane yaw around Z
      const ly = ly0 * ct - lz0 * st;
      const lz = ly0 * st + lz0 * ct;
      const wx = lx * cy - ly * sy;
      const wy = lx * sy + ly * cy;
      positions.push(wx, wy, lz);
      // Upward-biased outward normal so canopy rosettes catch soft sky wash instead of hard card edges
      const nx = -sy * ct * 0.55;
      const ny = cy * ct * 0.55;
      const nz = 0.84;
      const nInv = 1 / (Math.hypot(nx, ny, nz) || 1);
      normals.push(nx * nInv, ny * nInv, nz * nInv);
      uvs.push(u, v);
      sways.push(sw);
    }
    indices.push(b, b + 1, b + 3, b, b + 3, b + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aSway', new THREE.Float32BufferAttribute(sways, 1));
  geo.setIndex(indices);
  return geo;
}

// Sculpted 5-buttress mossy watercolor root collar (10x3 segments)
function kp_buildRootCollarGeo() {
  const segs = 10;
  const rings = [
    { z: -0.22, r: 1.56, lobe: 0.42, moss: 0.94 },
    { z: 0.08, r: 1.02, lobe: 0.22, moss: 0.52 },
    { z: 0.40, r: 0.56, lobe: 0.06, moss: 0.12 },
    { z: 0.76, r: 0.31, lobe: 0.00, moss: 0.0 },
  ];
  const positions = [], uvs = [], colors = [], indices = [];
  const cTmp = new THREE.Color();
  for (let ri = 0; ri < rings.length; ri++) {
    const ring = rings[ri];
    const v = ri / (rings.length - 1);
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const ang = u * Math.PI * 2;
      const buttress = Math.max(0, Math.cos(ang * 5.0 + 0.35));
      const longRoot = Math.pow(Math.max(0, Math.cos(ang - 0.64)), 14);
      const taper = (1 - v) * (1 - v);
      const rad = ring.r * (1.0 + ring.lobe * buttress * buttress + taper * longRoot * 0.96 + 0.05 * Math.sin(ang * 8.0) * (1 - v));
      const zw = ring.z + (ri === rings.length - 1 ? 0.06 * Math.sin(ang * 5.0) : 0.04 * buttress * (1 - v));
      positions.push(Math.cos(ang) * rad, Math.sin(ang) * rad, zw);
      uvs.push(u * 1.5, v * 0.45);

      // Convert sRGB bark/moss tones to linear: warm chestnut bark [0.42, 0.28, 0.18] -> moss [0.24, 0.34, 0.16]
      const m = ring.moss * (0.58 + 0.42 * buttress);
      const sr = 0.42 * (1 - m) + 0.24 * m;
      const sg = 0.28 * (1 - m) + 0.34 * m;
      const sb = 0.18 * (1 - m) + 0.16 * m;
      cTmp.setRGB(sr, sg, sb, THREE.SRGBColorSpace);
      colors.push(cTmp.r, cTmp.g, cTmp.b);
    }
  }
  const stride = segs + 1;
  for (let ri = 0; ri < rings.length - 1; ri++) {
    for (let s = 0; s < segs; s++) {
      const a = ri * stride + s, b = a + 1, c = (ri + 1) * stride + s, d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// 2-plane gently curved folded-paper fan (~35 deg standup V-fold, 8 triangles)
function kp_buildFoldedPaperFanGeo() {
  const foldHalfRad = (17.5 * Math.PI) / 180;
  const cf = Math.cos(foldHalfRad);
  const sf = Math.sin(foldHalfRad);
  const positions = [];
  const normals = [];
  const uvs = [];
  const sways = [];
  const indices = [];

  // Left half-wing (-0.5..0) and right half-wing (0..+0.5) meeting at central fold crease
  const wings = [
    { x0: -0.50, y0: sf * 0.50, x1: 0.0, y1: 0.0, u0: 0.0, u1: 0.5, nx: -sf, ny: -cf },
    { x0: 0.0, y0: 0.0, x1: 0.50, y1: sf * 0.50, u0: 0.5, u1: 1.0, nx: sf, ny: -cf },
  ];

  for (let w = 0; w < wings.length; w++) {
    const wg = wings[w];
    const b0 = positions.length / 3;
    const rows = [
      { z: -0.02, curveY: 0.0, v: 0.0, sway: 0.0 },
      { z: 1.00, curveY: -0.14, v: 1.0, sway: 1.0 },
    ];
    for (let r = 0; r < rows.length; r++) {
      const rw = rows[r];
      const nLen = Math.hypot(wg.nx, wg.ny, 0.42) || 1;
      positions.push(wg.x0, wg.y0 + rw.curveY, rw.z);
      normals.push(wg.nx / nLen, wg.ny / nLen, 0.42 / nLen);
      uvs.push(wg.u0, rw.v);
      sways.push(rw.sway);

      positions.push(wg.x1, wg.y1 + rw.curveY, rw.z);
      normals.push(wg.nx / nLen, wg.ny / nLen, 0.42 / nLen);
      uvs.push(wg.u1, rw.v);
      sways.push(rw.sway);
    }
    indices.push(b0, b0 + 1, b0 + 3, b0, b0 + 3, b0 + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aSway', new THREE.Float32BufferAttribute(sways, 1));
  geo.setIndex(indices);
  return geo;
}

function kp_buildMeadowRibbonClump() {
  const positions = [];
  const colors = [];
  const sways = [];
  const indices = [];
  const seed = kp_makeRng(188731);
  const root = new THREE.Color(0x48562a);
  const leaf = new THREE.Color(0x879744);
  const tip = new THREE.Color(0xc2cd86);
  const color = new THREE.Color();

  for (let i = 0; i < 4; i++) {
    const angle = i * 2.39996 + seed() * 0.65;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const px = dx * (0.03 + seed() * 0.11), py = dy * (0.03 + seed() * 0.11);
    const height = 0.56 + seed() * 0.44;
    const lean = 0.14 + seed() * 0.28;
    const width = 0.017 + seed() * 0.016;
    const tint = 0.85 + seed() * 0.24;
    const start = positions.length / 3;

    for (const [h, taper] of [[0, 0.56], [0.48, 0.92], [1, 0]]) {
      color.copy(h <= 0.48 ? root : leaf)
        .lerp(h <= 0.48 ? leaf : tip, h <= 0.48 ? h / 0.48 : (h - 0.48) / 0.52)
        .multiplyScalar(tint);
      const reach = lean * h * h;
      for (const side of taper > 0 ? [-1, 1] : [0]) {
        positions.push(
          px + dx * reach - dy * width * taper * side,
          py + dy * reach + dx * width * taper * side,
          h * height
        );
        colors.push(color.r, color.g, color.b);
        sways.push(h);
      }
    }
    indices.push(start, start + 2, start + 1, start + 1, start + 2, start + 3,
      start + 2, start + 4, start + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('aSway', new THREE.Float32BufferAttribute(sways, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function kp_mergeNonIndexed(parts) {
  const expanded = [];
  let totalVerts = 0;
  for (const p of parts) {
    const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry;
    expanded.push({ part: p, geo: g });
    totalVerts += g.attributes.position.count;
  }
  const pos = new Float32Array(totalVerts * 3);
  const nrm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const col = new Float32Array(totalVerts * 3);
  const sway = new Float32Array(totalVerts);
  const phase = new Float32Array(totalVerts);

  let offset = 0;
  const vTmp = new THREE.Vector3();
  const nTmp = new THREE.Vector3();
  const nMat = new THREE.Matrix3();

  for (const item of expanded) {
    const p = item.part;
    const g = item.geo;
    const pAttr = g.attributes.position;
    const nAttr = g.attributes.normal;
    const uAttr = g.attributes.uv;
    const sAttr = g.attributes.aSway;
    const count = pAttr.count;
    nMat.getNormalMatrix(p.matrix);
    const c = p.color || new THREE.Color(0xffffff);
    const ph = Number.isFinite(p.phase) ? p.phase : 0.0;

    for (let i = 0; i < count; i++) {
      const vi = offset + i;
      vTmp.fromBufferAttribute(pAttr, i).applyMatrix4(p.matrix);
      pos[vi * 3] = vTmp.x;
      pos[vi * 3 + 1] = vTmp.y;
      pos[vi * 3 + 2] = vTmp.z;
      if (nAttr) {
        nTmp.fromBufferAttribute(nAttr, i).applyMatrix3(nMat).normalize();
        nrm[vi * 3] = nTmp.x;
        nrm[vi * 3 + 1] = nTmp.y;
        nrm[vi * 3 + 2] = nTmp.z;
      } else {
        nrm[vi * 3 + 2] = 1.0;
      }
      if (uAttr) {
        uv[vi * 2] = uAttr.getX(i);
        uv[vi * 2 + 1] = uAttr.getY(i);
      }
      col[vi * 3] = c.r;
      col[vi * 3 + 1] = c.g;
      col[vi * 3 + 2] = c.b;
      sway[vi] = sAttr ? sAttr.getX(i) : 0.0;
      phase[vi] = ph;
    }
    offset += count;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
  out.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  out.computeBoundingSphere();
  return out;
}

function buildPaperTurnoffSlice(scene, index, buffer, turnoff, paperTex, wind, sunDirUniform, skyUniforms, timeUniform, world = null) {
  const group = new THREE.Group();
  group.name = 'kesarganj-paper-turnoff-slice';
  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  const rng = kp_makeRng(202612029);
  const sampler = kp_buildSliceSampler(index, buffer, turnoff);
  const paperMap = paperTex ? paperTex.coldPressPaper : null;
  const glowHaloMap = (paperTex && paperTex.paperGlowHalo) ? paperTex.paperGlowHalo : kp_buildFallbackGlowTex();
  const skyTopU = (skyUniforms && (skyUniforms.skyTop || skyUniforms.uSkyTop)) || { value: new THREE.Color(0x88b0dc) };
  const skyHorU = (skyUniforms && (skyUniforms.skyHorizon || skyUniforms.uSkyHorizon)) || { value: new THREE.Color(0xf6d4aa) };
  const nightU = (skyUniforms && (skyUniforms.night || skyUniforms.uNight)) || { value: 0.0 };
  const shadowTintU = (skyUniforms && (skyUniforms.shadowTint || skyUniforms.uShadowTint)) || { value: new THREE.Color(0x525d8e) };
  const warmLiftU = (skyUniforms && (skyUniforms.warmLift || skyUniforms.uWarmLift)) || { value: new THREE.Color(0xfff1cf) };
  const glowU = (skyUniforms && (skyUniforms.glow || skyUniforms.uGlow || skyUniforms.uWpGlow)) || { value: 0.50 };
  const eveningU = (skyUniforms && (skyUniforms.evening || skyUniforms.uEvening || skyUniforms.uWpEvening)) || { value: 0.0 };
  const sliceMat = (opts) => kp_makeMaterial({
    paperMap,
    sunDirUniform,
    skyTopUniform: skyTopU,
    skyHorizonUniform: skyHorU,
    nightUniform: nightU,
    shadowTintUniform: shadowTintU,
    warmLiftUniform: warmLiftU,
    glowUniform: glowU,
    eveningUniform: eveningU,
    timeUniform,
    ...opts,
  });
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // Suppress legacy slice flag===5 meshes if present in scene
  let suppressedCanopies = 0;
  function suppressLegacyCanopies(list = null) {
    if (Array.isArray(list)) {
      for (const o of list) {
        if (o) {
          o.visible = false;
          suppressedCanopies++;
        }
      }
    }
    if (scene && typeof scene.traverse === 'function') {
      scene.traverse((obj) => {
        if (!obj || !obj.isMesh || obj.isInstancedMesh) return;
        const name = obj.name || '';
        const isLegacy =
          (obj.userData && obj.userData.objectFlag === 5) ||
          /^(leaf\d+|peepal\d+)$/.test(name) ||
          name === 'Turnoff wall vines' ||
          name === 'Turnoff wall blossoms';
        if (isLegacy && obj.visible) {
          obj.visible = false;
          suppressedCanopies++;
        }
      });
    }
  }
  suppressLegacyCanopies();

  // ---------------------------------------------------------------------------
  // 1. Whole-Town Layered Watercolor Tree Canopies (2 InstancedMeshes: cores + rosettes)
  //    & Bark-Matched Mossy Root Collars (1 InstancedMesh) across ENTIRE Kesarganj map
  // ---------------------------------------------------------------------------
  const canopyCells = new Map();
  const missingTrunkCells = new Map();
  const trunkFlares = [];
  const seenTrunks = new Set();
  const objects = (index && Array.isArray(index.objects)) ? index.objects : [];

  function isLandmarkZone(x, y) {
    return (
      (x >= 14 && x <= 86 && y >= 100 && y <= 198) || // Turnoff + north lane + watchtower + houses
      (x >= 50 && x <= 90 && y >= 72 && y <= 125) ||  // Village Chowk / Kabir's tapri
      (x >= 52 && x <= 86 && y >= 44 && y <= 74) ||   // Riverbank Ghat & jetty
      (x >= 18 && x <= 48 && y >= 88 && y <= 134) ||  // Forest Grove & Pond
      (x >= 110 && x <= 146 && y >= 54 && y <= 84)    // East Bank Temple terrace
    );
  }

  if (buffer && buffer.byteLength > 0) {
    for (const m of objects) {
      if (m.flag === 5) {
        for (const c of kp_extractComponents(buffer, m, 3)) {
          const cx = c.sx / c.n, cy = c.sy / c.n, cz = c.sz / c.n;
          const rad = Math.max(0.85, Math.max(c.maxx - c.minx, c.maxy - c.miny, c.maxz - c.minz) * 0.5);
          const inHero = cx >= 28 && cx <= 74 && cy >= 134 && cy <= 186;
          const inHub = !inHero && isLandmarkZone(cx, cy);
          const cell = inHero ? 3.80 : (inHub ? 6.00 : 10.50);
          const tier = inHero ? 2 : (inHub ? 1 : 0);
          const key = `${tier}:${Math.round(cx / cell)}:${Math.round(cy / cell)}:${Math.round(cz / cell)}`;
          let slot = canopyCells.get(key);
          if (!slot) {
            slot = { x: cx, y: cy, z: cz, rad, n: 1, inHero, inHub };
            canopyCells.set(key, slot);
          } else {
            const n = slot.n + 1;
            slot.x = (slot.x * slot.n + cx) / n;
            slot.y = (slot.y * slot.n + cy) / n;
            slot.z = (slot.z * slot.n + cz) / n;
            slot.rad = Math.max(slot.rad, rad);
            slot.inHero = slot.inHero || inHero;
            slot.inHub = slot.inHub || inHub;
            slot.n = n;
          }
        }
      } else if (m.flag === 4) {
        for (const c of kp_extractComponents(buffer, m, 8)) {
          const h = c.maxz - c.minz;
          const w = Math.max(c.maxx - c.minx, c.maxy - c.miny);
          if (h < 2.0 || w < 0.36 || w > 8.5) continue;
          const cx = c.sx / c.n, cy = c.sy / c.n;
          const inHero = cx >= 28 && cx <= 74 && cy >= 134 && cy <= 186;
          const inHub = !inHero && isLandmarkZone(cx, cy);

          // Record trunk crown peak fallback for any trunk missing flag===5 foliage nearby
          const mCell = inHero ? 3.5 : (inHub ? 4.4 : 4.8);
          const mKey = `${Math.round(cx / mCell)}:${Math.round(cy / mCell)}:${Math.round(c.maxz / 4.0)}`;
          const prev = missingTrunkCells.get(mKey);
          if (!prev || c.maxz > prev.maxz) {
            missingTrunkCells.set(mKey, {
              x: cx,
              y: cy,
              z: c.maxz + 0.55,
              maxz: c.maxz,
              rad: kp_clamp(w * 0.62, 1.85, 3.85),
              inHero,
              inHub,
            });
          }

          // Root-flare collars across major visible town hubs (Turnoff, Chowk, Grove/Pond, Ghat, Temple)
          if (cx < 14 || cx > 144 || cy < 44 || cy > 198) continue;
          let bx = 0, by = 0, bn = 0;
          const zCut = c.minz + 0.65;
          for (let k = 0; k < c.verts.length; k += 3) {
            if (c.verts[k + 2] <= zCut) {
              bx += c.verts[k];
              by += c.verts[k + 1];
              bn++;
            }
          }
          if (!bn) continue;
          bx /= bn;
          by /= bn;
          const gz = sampler.sampleGroundZ(bx, by, c.minz);
          if (Math.abs(c.minz - gz) > 1.05) continue;
          const tStep = (bx >= 22 && bx <= 82 && by >= 120 && by <= 196) ? 1.5 : 3.2;
          const tKey = `${Math.round(bx / tStep)}:${Math.round(by / tStep)}`;
          if (seenTrunks.has(tKey)) continue;
          seenTrunks.add(tKey);

          let rSum = 0;
          for (let k = 0; k < c.verts.length; k += 3) {
            if (c.verts[k + 2] <= zCut) rSum += Math.hypot(c.verts[k] - bx, c.verts[k + 1] - by);
          }
          if (trunkFlares.length < 180) {
            trunkFlares.push({ x: bx, y: by, z: gz, r: kp_clamp(rSum / bn, 0.30, 1.32), yaw: rng() * Math.PI * 2 });
          }
        }
      }
    }
  }

  // Merge any bare trunk tops that lack an actual F5 canopy nearby in XY + Z so 0 bare skeletons remain
  const f5CanopyList = Array.from(canopyCells.values());
  let fallbackTrunkCount = 0;
  for (const tc of missingTrunkCells.values()) {
    let hasCanopy = false;
    for (let i = 0; i < f5CanopyList.length; i++) {
      const c = f5CanopyList[i];
      if (
        Math.hypot(c.x - tc.x, c.y - tc.y) <= 4.4 &&
        c.z >= tc.maxz - 2.4 &&
        c.z <= tc.maxz + 6.5
      ) {
        hasCanopy = true;
        break;
      }
    }
    if (!hasCanopy) {
      fallbackTrunkCount++;
      canopyCells.set(`fb:${Math.round(tc.x)}:${Math.round(tc.y)}:${Math.round(tc.maxz)}`, {
        x: tc.x,
        y: tc.y,
        z: tc.maxz - 0.10,
        rad: kp_clamp(tc.rad * 1.18, 2.25, 4.10),
        n: 1,
        inHero: tc.inHero,
        inHub: tc.inHub,
        isFallback: true,
      });
    }
  }

  if (turnoff) bakeTreeContactWash(turnoff, trunkFlares, canopyCells.values(), sampler.sampleGroundZ);

  // Crown Z bands per tree column so upper puffs catch warm golden-chartreuse light & lower puffs cool airy viridian
  const colZBounds = new Map();
  for (const c of canopyCells.values()) {
    const k = `${Math.round(c.x / 6)}:${Math.round(c.y / 6)}`;
    let b = colZBounds.get(k);
    if (!b) {
      b = { minZ: c.z, maxZ: c.z };
      colZBounds.set(k, b);
    } else {
      if (c.z < b.minZ) b.minZ = c.z;
      if (c.z > b.maxZ) b.maxZ = c.z;
    }
  }

  // Prioritize Hero, Hub, and fallback crowns ahead of far forest F5 entries so rosette cap never starves visible crowns
  const orderedCanopies = Array.from(canopyCells.values()).sort((a, b) => {
    const pa = (a.isFallback ? 3 : 0) + (a.inHero ? 2 : (a.inHub ? 1 : 0));
    const pb = (b.isFallback ? 3 : 0) + (b.inHero ? 2 : (b.inHub ? 1 : 0));
    return pb - pa;
  });

  const canopyLobes = [];
  const canopyRosettes = [];
  const maxRosettes = 2100;
  // One flowering mass per landmark, masked by the existing crown coordinates.
  // These are palette accents on the existing trees, not new collidable geometry.
  const blossomAnchors = [[57,170,6],[41,132,6.8],[62,110,5.5],[63,63,6.2],[133,74,5.5]];
  for (const c of orderedCanopies) {
    const bloom = blossomAnchors.some(([x,y,r]) => Math.hypot(c.x-x,c.y-y)<r);
    const grove = Math.sin(c.x*.092 + c.y*.055)*Math.cos(c.y*.101);
    const cb = colZBounds.get(`${Math.round(c.x / 6)}:${Math.round(c.y / 6)}`) || { minZ: c.z - 2, maxZ: c.z + 2 };
    const crownT = kp_clamp((c.z - cb.minZ) / Math.max(1.8, cb.maxZ - cb.minZ), 0, 1);
    const tone = kp_clamp(crownT * 0.78 + (rng() - 0.5) * 0.14, 0, 1);

    // Compact recessed inner wash core (~0.52x) tucked well inside airy outer leaf-spray boughs
    const coreScale = c.inHero
      ? kp_clamp(c.rad * 0.44, 0.55, 1.02)
      : c.inHub
        ? kp_clamp(c.rad * 0.54, 0.68, 1.24)
        : kp_clamp(c.rad * 0.66, 0.85, 1.48);
    const outerScale = c.inHero
      ? kp_clamp(c.rad * 0.96, 1.08, 2.04)
      : c.inHub
        ? kp_clamp(c.rad * 1.14, 1.32, 2.40)
        : kp_clamp(c.rad * 1.32, 1.65, 2.85);
    const variation = rng();
    const coreTint = bloom
      ? (tone > .45 ? 0xb5647a : 0x754a67)
      : tone > 0.62
        ? (grove > .13 ? 0xa2bd76 : 0x849f72)
        : tone > 0.32
          ? (variation > .5 ? 0x759761 : 0x537e66)
          : (variation > .5 ? 0x3e6d63 : 0x4a765b);
    canopyLobes.push({
      x: c.x + (rng() - 0.5) * 0.65,
      y: c.y + (rng() - 0.5) * 0.65,
      z: c.z + (crownT > 0.5 ? 0.16 : -0.04) + (rng() - 0.5) * 0.34,
      sx: coreScale * (1.07 + rng() * 0.52),
      sy: coreScale * (0.91 + rng() * 0.64),
      sz: coreScale * (0.76 + rng() * 0.46),
      rx: (rng() - 0.5) * 0.34,
      ry: (rng() - 0.5) * 0.34,
      yaw: rng() * Math.PI * 2,
      tint: coreTint,
      crown: [c.x, c.y, c.z, outerScale],
    });

    // Tiered layered watercolor foliage rosettes across the WHOLE TOWN (airy asymmetric boughs, capped <= 2500)
    const rosetteCount = c.isFallback
      ? (c.inHero ? 4 : 3)
      : (c.inHero ? (crownT > 0.45 ? 4 : 3) : (c.inHub ? 3 : 2));
    for (let r = 0; r < rosetteCount && canopyRosettes.length < maxRosettes; r++) {
      const ang = (r / rosetteCount) * Math.PI * 2 + rng() * 1.85;
      const radial = outerScale * (c.inHero ? (0.48 + rng() * 0.68) : (0.52 + rng() * 0.72));
      const zBias = (crownT - 0.40) * 1.05 + (rng() - 0.45) * outerScale * 0.88;
      const rTone = kp_clamp(crownT * 0.72 + (zBias > 0.15 ? 0.18 : -0.10) + (rng() - 0.5) * 0.18, 0, 1);

      let tileIdx = 1; // sage_mid_rosette
      let rTint = 0xcfe0a8;
      const leafRoll = rng();
      if (bloom && (rTone > .38 || r === 0)) {
        tileIdx = 3;
        rTint = leafRoll > .45 ? 0xffdfce : 0xf0cbd4;
      } else if (rTone > 0.59) {
        tileIdx = 0;
        rTint = grove > .13 ? 0xe4edbd : 0xcfe6bb;
      } else if (rTone > 0.30) {
        tileIdx = 1;
        rTint = leafRoll > .5 ? 0xd0e6be : 0xbadad0;
      } else {
        tileIdx = 2;
        rTint = leafRoll > .5 ? 0xa7cec1 : 0x99bdb1;
      }

      const rScale = outerScale * (c.inHero ? (1.11 + rng() * 0.62) : (c.inHub ? (1.27 + rng() * 0.61) : (1.42 + rng() * 0.58)));
      canopyRosettes.push({
        x: c.x + Math.cos(ang) * radial,
        y: c.y + Math.sin(ang) * radial,
        z: c.z + zBias,
        tileIdx,
        sx: rScale * (0.80 + rng() * 0.48),
        sy: rScale * (0.80 + rng() * 0.48),
        sz: rScale * (0.68 + rng() * 0.44),
        rx: (rng() - 0.5) * 0.92,
        ry: (rng() - 0.5) * 0.92,
        yaw: ang + (rng() - 0.5) * 1.45,
        tint: rTint,
        crown: [c.x, c.y, c.z, outerScale],
      });
    }
  }

  const canopyGeo = kp_buildSculptedPaperCanopyGeo();
  const canopyMat = kp_makeMaterial({
    role: 'canopy',
    cloudNormalAttr: 'aCrown',
    washMap: paperTex ? paperTex.watercolorMeadow : null,
    paperMap: paperMap,
    tint: 0xffffff,
    vertexColors: false,
    wind,
    windOpts: { instanced: true, heightAttr: 'aSway', phaseAttr: 'aPhase', strength: 0.16, stiffness: 0.48, flutter: 0.20 },
    sunDirUniform,
    skyTopUniform: skyTopU,
    skyHorizonUniform: skyHorU,
    nightUniform: nightU,
    shadowTintUniform: shadowTintU,
    warmLiftUniform: warmLiftU,
    glowUniform: glowU,
    eveningUniform: eveningU,
    timeUniform,
  });
  const canopyMesh = new THREE.InstancedMesh(canopyGeo, canopyMat, Math.max(1, canopyLobes.length));
  canopyMesh.name = 'paper-tree-canopies';
  canopyMesh.castShadow = true;
  canopyMesh.receiveShadow = true;
  canopyMesh.frustumCulled = false;

  const canopyPhases = new Float32Array(Math.max(1, canopyLobes.length));
  const canopyCrowns = new Float32Array(Math.max(1, canopyLobes.length) * 4);
  for (let i = 0; i < canopyLobes.length; i++) {
    const it = canopyLobes[i];
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(it.rx, it.ry, it.yaw);
    dummy.scale.set(it.sx, it.sy, it.sz);
    dummy.updateMatrix();
    canopyMesh.setMatrixAt(i, dummy.matrix);
    color.setHex(it.tint, THREE.SRGBColorSpace);
    canopyMesh.setColorAt(i, color);
    canopyPhases[i] = (i * 0.6180339887) % 1;
    canopyCrowns.set(it.crown, i * 4);
  }
  canopyGeo.setAttribute('aCrown', new THREE.InstancedBufferAttribute(canopyCrowns, 4));
  canopyGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(canopyPhases, 1));
  canopyMesh.instanceMatrix.needsUpdate = true;
  if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;
  canopyMesh.count = canopyLobes.length;
  group.add(canopyMesh);

  // Outer layered paperCanopyAtlas watercolor rosettes (1 InstancedMesh)
  const rosetteGeo = kp_buildCanopyRosetteGeo();
  const rosetteMat = kp_makeMaterial({
    role: 'canopy',
    cloudNormalAttr: 'aCrown',
    washMap: paperTex ? paperTex.paperCanopyAtlas : null,
    paperMap: paperMap,
    tint: 0xffffff,
    vertexColors: false,
    doubleSide: true,
    alphaTest: 0.36,
    uvRectAttr: 'aUvRect',
    wind,
    windOpts: { instanced: true, heightAttr: 'aSway', phaseAttr: 'aPhase', strength: 0.26, stiffness: 0.40, flutter: 0.30 },
    sunDirUniform,
    skyTopUniform: skyTopU,
    skyHorizonUniform: skyHorU,
    nightUniform: nightU,
    shadowTintUniform: shadowTintU,
    warmLiftUniform: warmLiftU,
    glowUniform: glowU,
    eveningUniform: eveningU,
    timeUniform,
  });
  const rosetteMesh = new THREE.InstancedMesh(rosetteGeo, rosetteMat, Math.max(1, canopyRosettes.length));
  rosetteMesh.name = 'paper-tree-canopy-rosettes';
  rosetteMesh.castShadow = false;
  rosetteMesh.receiveShadow = true;
  rosetteMesh.frustumCulled = false;

  const rosetteUvRects = new Float32Array(Math.max(1, canopyRosettes.length) * 4);
  const rosettePhases = new Float32Array(Math.max(1, canopyRosettes.length));
  const rosetteCrowns = new Float32Array(Math.max(1, canopyRosettes.length) * 4);
  for (let i = 0; i < canopyRosettes.length; i++) {
    const it = canopyRosettes[i];
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(it.rx, it.ry, it.yaw);
    dummy.scale.set(it.sx, it.sy, it.sz);
    dummy.updateMatrix();
    rosetteMesh.setMatrixAt(i, dummy.matrix);
    color.setHex(it.tint, THREE.SRGBColorSpace);
    rosetteMesh.setColorAt(i, color);
    const uvTile = kp_getCanopyTileUV(paperTex, it.tileIdx);
    rosetteUvRects[i * 4] = uvTile.uMin;
    rosetteUvRects[i * 4 + 1] = uvTile.vMin;
    rosetteUvRects[i * 4 + 2] = uvTile.uMax;
    rosetteUvRects[i * 4 + 3] = uvTile.vMax;
    rosettePhases[i] = (i * 0.3819660113) % 1;
    rosetteCrowns.set(it.crown, i * 4);
  }
  rosetteGeo.setAttribute('aCrown', new THREE.InstancedBufferAttribute(rosetteCrowns, 4));
  rosetteGeo.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(rosetteUvRects, 4));
  rosetteGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(rosettePhases, 1));
  rosetteMesh.instanceMatrix.needsUpdate = true;
  if (rosetteMesh.instanceColor) rosetteMesh.instanceColor.needsUpdate = true;
  rosetteMesh.count = canopyRosettes.length;
  group.add(rosetteMesh);

  // Root-flare collars (1 InstancedMesh)
  const rootGeo = kp_buildRootCollarGeo();
  const rootMat = kp_makeMaterial({
    role: 'bark',
    washMap: paperTex ? paperTex.watercolorBark : null,
    paperMap: paperMap,
    vertexColors: true,
    sunDirUniform,
    skyTopUniform: skyTopU,
    skyHorizonUniform: skyHorU,
    nightUniform: nightU,
    shadowTintUniform: shadowTintU,
    warmLiftUniform: warmLiftU,
    glowUniform: glowU,
    eveningUniform: eveningU,
    timeUniform,
  });
  const rootMesh = new THREE.InstancedMesh(rootGeo, rootMat, Math.max(1, trunkFlares.length));
  rootMesh.name = 'paper-root-collars';
  rootMesh.castShadow = true;
  rootMesh.receiveShadow = true;
  rootMesh.frustumCulled = false;
  for (let i = 0; i < trunkFlares.length; i++) {
    const tf = trunkFlares[i];
    dummy.position.set(tf.x, tf.y, tf.z);
    dummy.rotation.set(0, 0, tf.yaw);
    dummy.scale.set(tf.r, tf.r, kp_clamp(0.88 + tf.r * 0.6, 0.92, 1.65));
    dummy.updateMatrix();
    rootMesh.setMatrixAt(i, dummy.matrix);
  }
  rootMesh.instanceMatrix.needsUpdate = true;
  rootMesh.count = trunkFlares.length;
  group.add(rootMesh);

  // ---------------------------------------------------------------------------
  // 2. Curated Cut-Paper Watercolor Grass & Flowerbeds (2 InstancedMesh calls)
  // ---------------------------------------------------------------------------
  const grassFernItems = [];
  const flowerVineItems = [];

  const houses = Array.isArray(index && index.houses) ? index.houses : [];
  const pinkCottage = houses.find((h) => h.profile === 'tile-cottage') || {
    pose: [46, 165, 5.556219], width: 4.2, depth: 4.6, angle: 0.2, profile: 'tile-cottage',
  };
  const blueHouse = houses.find((h) => h.profile === 'blue-balcony') || {
    pose: [48, 157, 5.565146], width: 5.0, depth: 5.0, angle: 0.06, profile: 'blue-balcony',
  };

  function houseLocalToWorld(house, u, v, h = 0) {
    const ca = Math.cos(house.angle || 0), sa = Math.sin(house.angle || 0);
    return [
      house.pose[0] + u * ca - v * sa,
      house.pose[1] + u * sa + v * ca,
      house.pose[2] + h,
    ];
  }

  const fenceLines = [
    [[56.8, 158.6], [58.0, 160.8], [59.2, 163.0], [60.2, 164.6]],
    [[47.6, 169.4], [46.2, 171.2], [44.8, 173.0]],
  ];

  // Curated pink cottage & blue house flowerbeds + left meadow drift
  const flowerBeds = [
    // Pink cottage stone-curbed front garden (tall lavender spikes near wall, daisies + marigolds forward)
    { x0: 48.2, x1: 51.6, y0: 162.2, y1: 168.5, count: 145, kind: 'cottage' },
    // Blue house corner curb bed
    { x0: 50.1, x1: 52.6, y0: 154.0, y1: 160.2, count: 80, kind: 'blue' },
    // Left pasture boulders & fence wildflower drift (pink/yellow clusters + white daisies)
    { x0: 56.2, x1: 64.5, y0: 156.5, y1: 172.0, count: 130, kind: 'left_verge' },
  ];

  for (const bed of flowerBeds) {
    for (let i = 0; i < bed.count; i++) {
      const px = bed.x0 + rng() * (bed.x1 - bed.x0);
      const py = bed.y0 + rng() * (bed.y1 - bed.y0);
      if (!sampler.isSafeGround(px, py, 0.28)) continue;
      const gz = sampler.sampleGroundZ(px, py, 5.4);
      const to = sampler.sampleTurnoff(px, py);

      if (bed.kind === 'left_verge') {
        const roll = rng();
        const tileIdx = roll < 0.44 ? 6 : roll < 0.72 ? 1 : roll < 0.88 ? 2 : 3;
        flowerVineItems.push({
          x: px, y: py, z: gz - 0.01,
          tileIdx,
          sx: 0.42 + rng() * 0.24,
          sy: 0.42 + rng() * 0.24,
          sz: (tileIdx === 3 ? 0.58 : 0.42) + rng() * 0.22,
          yaw: rng() * Math.PI * 2,
          tint: tileIdx === 6 ? 0xffeef6 : tileIdx === 2 ? 0xfff2d8 : tileIdx === 3 ? 0xf6eeff : 0xfffcf6,
        });
      } else {
        const nearWall = to.wallDist < 1.35;
        const r = rng();
        if (nearWall && r < 0.45) {
          flowerVineItems.push({
            x: px, y: py, z: gz - 0.01,
            tileIdx: 3, // tall lavender-purple flower spikes
            sx: 0.48 + rng() * 0.20,
            sy: 0.48 + rng() * 0.20,
            sz: 0.68 + rng() * 0.26,
            yaw: rng() * Math.PI * 2,
            tint: 0xf6eeff,
          });
        } else if (r < 0.74) {
          flowerVineItems.push({
            x: px, y: py, z: gz - 0.01,
            tileIdx: 1, // bold white daisies
            sx: 0.46 + rng() * 0.20,
            sy: 0.46 + rng() * 0.20,
            sz: 0.44 + rng() * 0.18,
            yaw: rng() * Math.PI * 2,
            tint: 0xfffdf8,
          });
        } else {
          flowerVineItems.push({
            x: px, y: py, z: gz - 0.01,
            tileIdx: 2, // orange/gold marigold cluster
            sx: 0.46 + rng() * 0.20,
            sy: 0.46 + rng() * 0.20,
            sz: 0.46 + rng() * 0.18,
            yaw: rng() * Math.PI * 2,
            tint: 0xfff4e0,
          });
        }
      }

      if (rng() < 0.56) {
        grassFernItems.push({
          x: px + (rng() - 0.5) * 0.25,
          y: py + (rng() - 0.5) * 0.25,
          z: gz - 0.01,
          tileIdx: rng() < 0.28 ? 5 : 0,
          sx: 0.44 + rng() * 0.22,
          sy: 0.44 + rng() * 0.22,
          sz: 0.40 + rng() * 0.22,
          yaw: rng() * Math.PI * 2,
          tint: 0xe6f2b4,
        });
      }
    }
  }

  // Lush asymmetrical multi-angle bougainvillea cascades along pinkCottage sunlit eave, arch crown,
  // left garden wall top & blueHouse balcony (strictly 0 instances inside pinkCottage archway [v in 0.0..1.42, h < 2.34])
  const cascadeBougainvillea = [
    // Pink cottage upper-right sunlit eave & roof slope cascade
    { h: pinkCottage, u: 2.26, v: -0.22, hz: 2.52, sc: 0.72, aspect: 1.04, tile: 4, rx: 0.72, ry: -0.35, dy: 0.25, tint: 0xffe2ef },
    { h: pinkCottage, u: 2.34, v: -0.52, hz: 2.66, sc: 0.66, aspect: 0.94, tile: 4, rx: 0.95, ry: 0.28, dy: -0.55, tint: 0xfff0f7 },
    { h: pinkCottage, u: 2.26, v: -0.82, hz: 2.48, sc: 0.70, aspect: 1.08, tile: 4, rx: 0.58, ry: -0.48, dy: 0.45, tint: 0xffdcee },
    { h: pinkCottage, u: 2.20, v: -1.18, hz: 2.60, sc: 0.68, aspect: 0.96, tile: 4, rx: 0.88, ry: 0.42, dy: -0.35, tint: 0xffeaf4 },
    { h: pinkCottage, u: 2.04, v: -1.58, hz: 2.76, sc: 0.64, aspect: 0.92, tile: 4, rx: 0.92, ry: -0.30, dy: 0.65, tint: 0xffe0ee },
    { h: pinkCottage, u: 2.24, v: -1.86, hz: 2.44, sc: 0.58, aspect: 1.12, tile: 4, rx: 0.62, ry: 0.36, dy: -0.30, tint: 0xffd8ec },
    { h: pinkCottage, u: 2.20, v: -1.48, hz: 2.36, sc: 0.54, aspect: 1.12, tile: 5, rx: 0.52, ry: 0.35, dy: -0.20, tint: 0xdff0c4 },
    // Pink cottage upper arch crown & left garden wall top draping
    { h: pinkCottage, u: 2.32, v: 0.26, hz: 2.58, sc: 0.62, aspect: 0.94, tile: 4, rx: 0.85, ry: -0.25, dy: 0.35, tint: 0xffe8f3 },
    { h: pinkCottage, u: 2.30, v: 0.82, hz: 2.62, sc: 0.64, aspect: 0.98, tile: 4, rx: 0.78, ry: 0.32, dy: -0.45, tint: 0xfff1f8 },
    { h: pinkCottage, u: 2.26, v: 1.38, hz: 2.56, sc: 0.66, aspect: 1.04, tile: 4, rx: 0.68, ry: 0.45, dy: 0.30, tint: 0xffe2ef },
    { h: pinkCottage, u: 2.20, v: 1.80, hz: 2.64, sc: 0.66, aspect: 0.96, tile: 4, rx: 0.90, ry: -0.22, dy: -0.60, tint: 0xffebf4 },
    { h: pinkCottage, u: 2.52, v: -2.25, hz: 1.36, sc: 0.54, aspect: 1.10, tile: 4, rx: 0.58, ry: -0.38, dy: 0.40, tint: 0xffe6f2 },
    { h: pinkCottage, u: 2.56, v: -2.75, hz: 1.24, sc: 0.50, aspect: 1.04, tile: 4, rx: 0.72, ry: 0.25, dy: -0.45, tint: 0xffdcee },
    // Pink cottage left window ledge & right wall pier sprays (hugging walls, outside arch)
    { h: pinkCottage, u: 2.20, v: 1.66, hz: 1.78, sc: 0.54, aspect: 1.06, tile: 4, rx: 0.62, ry: 0.38, dy: 0.40, tint: 0xffeaf4 },
    { h: pinkCottage, u: 2.18, v: 1.88, hz: 1.54, sc: 0.50, aspect: 1.14, tile: 5, rx: 0.48, ry: -0.35, dy: -0.25, tint: 0xd8ecbe },
    { h: pinkCottage, u: 2.16, v: -0.28, hz: 1.88, sc: 0.52, aspect: 1.08, tile: 4, rx: 0.54, ry: -0.42, dy: 0.30, tint: 0xffeaf4 },
    { h: pinkCottage, u: 2.16, v: -1.68, hz: 1.48, sc: 0.48, aspect: 1.12, tile: 5, rx: 0.52, ry: 0.30, dy: -0.40, tint: 0xe2f2cc },
    // Blue house upper balcony & eave corner bougainvillea spills
    { h: blueHouse, u: 2.58, v: -1.48, hz: 2.94, sc: 0.62, aspect: 1.06, tile: 4, rx: 0.78, ry: 0.32, dy: 0.25, tint: 0xffe8f3 },
    { h: blueHouse, u: 2.60, v: -0.82, hz: 3.12, sc: 0.56, aspect: 0.96, tile: 4, rx: 0.85, ry: -0.28, dy: -0.40, tint: 0xfff0f8 },
    { h: blueHouse, u: 2.60, v: 1.18, hz: 3.04, sc: 0.60, aspect: 1.04, tile: 4, rx: 0.74, ry: 0.36, dy: 0.35, tint: 0xffe4f0 },
    { h: blueHouse, u: 2.58, v: 1.84, hz: 2.74, sc: 0.52, aspect: 1.16, tile: 5, rx: 0.55, ry: -0.32, dy: -0.30, tint: 0xd8ecb8 },
  ];
  for (let i = 0; i < cascadeBougainvillea.length; i++) {
    const it = cascadeBougainvillea[i];
    const wp = houseLocalToWorld(it.h, it.u, it.v, it.hz);
    flowerVineItems.push({
      x: wp[0], y: wp[1], z: wp[2],
      tileIdx: it.tile,
      sx: it.sc * (0.90 + rng() * 0.22),
      sy: it.sc * (0.86 + rng() * 0.22),
      sz: it.sc * it.aspect * (0.90 + rng() * 0.20),
      yaw: (it.h.angle || 0) + it.dy + (rng() - 0.5) * 0.35,
      rx: it.rx + (rng() - 0.5) * 0.18,
      ry: it.ry + (rng() - 0.5) * 0.18,
      tint: it.tint,
    });
  }

  // Soften BOTH road shoulders (y in [134..188], roadDist in [-0.10..-1.65]) & enrich left meadow
  const shoulderGrassGoal = grassFernItems.length + 125;
  for (let i = 0; i < 950 && grassFernItems.length < shoulderGrassGoal; i++) {
    const px = 38 + rng() * 28;
    const py = 135 + rng() * 52;
    if (!sampler.isSafeGround(px, py, 0.10)) continue;
    const to = sampler.sampleTurnoff(px, py);
    if (to.roadDist > -0.10 || to.roadDist < -1.75) continue;
    const gz = sampler.sampleGroundZ(px, py, to.elev);
    const edgeTight = to.roadDist > -0.65;
    const tileIdx = edgeTight ? (rng() < 0.85 ? 0 : 7) : (rng() < 0.72 ? 0 : 5);
    const sc = edgeTight ? (0.34 + rng() * 0.18) : (0.42 + rng() * 0.22);
    grassFernItems.push({
      x: px, y: py, z: gz - 0.02,
      tileIdx,
      sx: sc,
      sy: sc,
      sz: tileIdx === 7 ? sc * 0.32 : sc * (0.78 + rng() * 0.30),
      yaw: rng() * Math.PI * 2,
      rx: (rng() - 0.5) * 0.16,
      tint: tileIdx === 7 ? 0xffe6b8 : (rng() > 0.4 ? 0xecf5bc : 0xd8eaa8),
    });
    if (!edgeTight && rng() < 0.28) {
      const fRoll = rng();
      const fTile = fRoll < 0.40 ? 1 : fRoll < 0.72 ? 6 : 2;
      flowerVineItems.push({
        x: px + (rng() - 0.5) * 0.24,
        y: py + (rng() - 0.5) * 0.24,
        z: gz - 0.015,
        tileIdx: fTile,
        sx: 0.36 + rng() * 0.18,
        sy: 0.36 + rng() * 0.18,
        sz: 0.36 + rng() * 0.18,
        yaw: rng() * Math.PI * 2,
        tint: fTile === 1 ? 0xfffcf6 : fTile === 6 ? 0xffeef6 : 0xfff2d8,
      });
    }
  }

  // Curated verge, boulder-base & pasture wild grass fans
  const grassCap = 440;
  for (let i = 0; i < 620 && grassFernItems.length < grassCap; i++) {
    const px = 30 + rng() * 42;
    const py = 136 + rng() * 48;
    if (!sampler.isSafeGround(px, py, 0.28)) continue;
    const to = sampler.sampleTurnoff(px, py);
    const inVerge = to.roadDist <= -0.28 && to.roadDist >= -3.8;
    const nearWall = to.wallDist < 2.0;
    if (!inVerge && !nearWall && rng() > 0.32) continue;

    const gz = sampler.sampleGroundZ(px, py, to.elev);
    const roll = rng();
    const tileIdx = roll < 0.70 ? 0 : roll < 0.88 ? 5 : 7;
    const sc = tileIdx === 7 ? (0.46 + rng() * 0.20) : (0.42 + rng() * 0.24);
    grassFernItems.push({
      x: px, y: py, z: gz - 0.015,
      tileIdx,
      sx: sc,
      sy: sc,
      sz: tileIdx === 7 ? sc * 0.35 : sc * (0.85 + rng() * 0.35),
      yaw: rng() * Math.PI * 2,
      tint: tileIdx === 7 ? 0xffe6b8 : (rng() > 0.45 ? 0xeef6c0 : 0xd4e8a4),
    });
  }

  // Rich mossy grass, fern & wildflower tufts nestled tightly around town tree trunk bases
  for (const tf of trunkFlares) {
    const inHeroTree = tf.y >= 130 && tf.y <= 192;
    const tuftCount = inHeroTree ? 6 : 2;
    for (let k = 0; k < tuftCount && grassFernItems.length < 720; k++) {
      const ang = (k / tuftCount) * Math.PI * 2 + rng() * 0.65;
      const dist = tf.r * (0.95 + rng() * 0.90);
      const px = tf.x + Math.cos(ang) * dist;
      const py = tf.y + Math.sin(ang) * dist;
      if (inHeroTree ? !sampler.isSafeGround(px, py, 0.22) : sampler.insideHouse(px, py)) continue;
      const gz = sampler.sampleGroundZ(px, py, tf.z);
      const tIdx = k % 3 === 0 ? 5 : k % 3 === 1 ? 0 : 7;
      grassFernItems.push({
        x: px, y: py, z: gz - 0.015,
        tileIdx: tIdx,
        sx: 0.48 + rng() * 0.22,
        sy: 0.48 + rng() * 0.22,
        sz: tIdx === 7 ? 0.18 : (0.42 + rng() * 0.18),
        yaw: ang + (rng() - 0.5) * 0.8,
        tint: tIdx === 7 ? 0xffe2ae : tIdx === 5 ? 0xd8ecac : 0xe4f2b8,
      });
    }
    const flCount = inHeroTree ? 2 : 1;
    for (let f = 0; f < flCount; f++) {
      const ang = rng() * Math.PI * 2;
      const dist = tf.r * (1.25 + rng() * 0.95);
      const px = tf.x + Math.cos(ang) * dist;
      const py = tf.y + Math.sin(ang) * dist;
      if (inHeroTree ? !sampler.isSafeGround(px, py, 0.26) : sampler.insideHouse(px, py)) continue;
      const gz = sampler.sampleGroundZ(px, py, tf.z);
      const fTile = f === 0 ? 1 : (rng() < 0.5 ? 2 : 6);
      flowerVineItems.push({
        x: px, y: py, z: gz - 0.01,
        tileIdx: fTile,
        sx: 0.40 + rng() * 0.18,
        sy: 0.40 + rng() * 0.18,
        sz: 0.38 + rng() * 0.16,
        yaw: rng() * Math.PI * 2,
        tint: fTile === 1 ? 0xfffdf8 : fTile === 2 ? 0xfff2d8 : 0xffeef6,
      });
    }
  }

  // Compact drifts of cutout plants at the hero trees, plus extra root-hugging ferns/wildflowers
  // around the framing meadow & foreground trunks (`00_evening_meadow_match.png`).
  const vergeRng = kp_makeRng(173912);
  const grassBeforeDrifts = grassFernItems.length, flowersBeforeDrifts = flowerVineItems.length;
  for (const root of trunkFlares) {
    if (root.x < 38 || root.x > 87 || root.y < 140 || root.y > 186) continue;
    const isFramingTree = root.x >= 58 && root.y >= 142 && root.y <= 184;
    const driftCount = isFramingTree ? 6 : 4;
    for (let drift = 0; drift < driftCount; drift++) {
      const angle = root.yaw + drift * (isFramingTree ? 1.05 : 1.77);
      const reach = root.r * (isFramingTree ? (0.95 + 1.35 * vergeRng()) : (1.8 + 1.9 * vergeRng()));
      const cx = root.x + Math.cos(angle) * reach;
      const cy = root.y + Math.sin(angle) * reach;
      const blades = isFramingTree ? 6 : 5;
      for (let blade = 0; blade < blades; blade++) {
        const x = cx + (vergeRng() - 0.5) * 1.32;
        const y = cy + (vergeRng() - 0.5) * 1.32;
        if (!sampler.isSafeGround(x, y, 0.36)) continue;
        const z = sampler.sampleGroundZ(x, y, root.z);
        const scale = 0.44 + vergeRng() * 0.52;
        const yaw = vergeRng() * Math.PI * 2;
        const isFern = isFramingTree ? (blade % 2 === 0) : (blade % 3 === 0);
        grassFernItems.push({
          x, y, z: z - 0.032,
          tileIdx: isFern ? 5 : 0,
          sx: scale, sy: scale, sz: scale * 0.86, yaw,
          tint: isFern ? 0xb4ce8a : (blade % 2 ? 0xaec882 : 0xe6ebb0),
        });
        if (blade < 2) {
          const fRoll = vergeRng();
          const fTile = fRoll < 0.42 ? 3 : (fRoll < 0.72 ? 6 : (fRoll < 0.88 ? 2 : 1));
          flowerVineItems.push({
            x: x + (vergeRng() - 0.5) * 0.22,
            y: y + (vergeRng() - 0.5) * 0.22,
            z: z - 0.024,
            tileIdx: fTile,
            sx: scale * 0.66, sy: scale * 0.66, sz: scale * (fTile === 3 ? 0.92 : 0.74), yaw,
            tint: fTile === 1 ? 0xfffcf6 : (fTile === 6 ? 0xffeef6 : 0xf5eafa),
          });
        }
      }
    }
    // Lush arched fern fans hugging the framing meadow trunk bases [72..84, 150..168]
    if (root.x >= 72 && root.x <= 85 && root.y >= 150 && root.y <= 170) {
      for (let fn = 0; fn < 8; fn++) {
        const ang = (fn / 8) * Math.PI * 2 + vergeRng() * 0.45;
        const reach = root.r * (1.26 + 0.62 * vergeRng());
        const fx = root.x + Math.cos(ang) * reach;
        const fy = root.y + Math.sin(ang) * reach;
        if (sampler.insideHouse(fx, fy)) continue;
        const fz = sampler.sampleGroundZ(fx, fy, root.z);
        const sc = 0.74 + vergeRng() * 0.36;
        grassFernItems.push({
          x: fx, y: fy, z: fz - 0.028,
          tileIdx: 5,
          sx: sc, sy: sc, sz: sc * 0.88,
          yaw: ang + Math.PI * 0.5 + (vergeRng() - 0.5) * 0.4,
          rx: 0.22,
          tint: fn % 2 === 0 ? 0xa8c87e : 0xc0da92,
        });
      }
    }
  }

  // Curated sunlit evening foreground meadow clusters (x in [61..82], y in [154..166])
  // + lush pockets nestled between the framing right-foreground and left-midground tree roots
  const meadowPocketSeeds = [
    [63.2, 159.4], [65.5, 156.8], [67.8, 161.2], [70.4, 157.5],
    [72.6, 163.4], [74.5, 158.8], [76.8, 155.8], [79.2, 160.2],
    [66.2, 164.0], [69.0, 155.2], [73.8, 160.8], [77.6, 162.8],
  ];
  for (let pi = 0; pi < meadowPocketSeeds.length; pi++) {
    const [mx, my] = meadowPocketSeeds[pi];
    for (let s = 0; s < 5; s++) {
      const px = mx + (vergeRng() - 0.5) * 1.95;
      const py = my + (vergeRng() - 0.5) * 1.95;
      if (!sampler.isSafeGround(px, py, 0.42)) continue;
      const gz = sampler.sampleGroundZ(px, py, 5.2);
      const sc = 0.46 + vergeRng() * 0.42;
      const isFern = (s % 3 === 0);
      grassFernItems.push({
        x: px, y: py, z: gz - 0.030,
        tileIdx: isFern ? 5 : 0,
        sx: sc, sy: sc, sz: sc * (isFern ? 0.84 : 0.78),
        yaw: vergeRng() * Math.PI * 2,
        rx: isFern ? 0.16 : 0.06,
        tint: isFern ? 0xe4f0a8 : 0xf6f8c8,
      });
      if (s < 3) {
        const fRoll = vergeRng();
        const fTile = fRoll < 0.44 ? 3 : (fRoll < 0.76 ? 6 : 1);
        flowerVineItems.push({
          x: px + (vergeRng() - 0.5) * 0.28,
          y: py + (vergeRng() - 0.5) * 0.28,
          z: gz - 0.022,
          tileIdx: fTile,
          sx: sc * 0.68, sy: sc * 0.68,
          sz: sc * (fTile === 3 ? 0.90 : 0.72),
          yaw: vergeRng() * Math.PI * 2,
          tint: fTile === 3 ? 0xf8f0ff : (fTile === 6 ? 0xfff6d2 : 0xfffcf6),
        });
      }
    }
  }

  const heroGrassCount = grassFernItems.length - grassBeforeDrifts;
  const heroFlowerCount = flowerVineItems.length - flowersBeforeDrifts;

  // Base ferns & wildflowers nestled around foreground fence posts
  for (const line of fenceLines) {
    for (const [fx, fy] of line) {
      if (!sampler.isSafeGround(fx, fy, 0.28)) continue;
      const gz = sampler.sampleGroundZ(fx, fy, 5.4);
      for (let k = 0; k < 2; k++) {
        const ox = fx + (rng() - 0.5) * 0.46;
        const oy = fy + (rng() - 0.5) * 0.46;
        grassFernItems.push({
          x: ox, y: oy, z: gz - 0.01,
          tileIdx: k === 0 ? 5 : 0,
          sx: 0.44 + rng() * 0.16,
          sy: 0.44 + rng() * 0.16,
          sz: 0.42 + rng() * 0.16,
          yaw: rng() * Math.PI * 2,
          tint: 0xdcf0b0,
        });
      }
      flowerVineItems.push({
        x: fx + (rng() - 0.5) * 0.38,
        y: fy + (rng() - 0.5) * 0.38,
        z: gz - 0.01,
        tileIdx: rng() < 0.5 ? 6 : 2,
        sx: 0.42 + rng() * 0.16,
        sy: 0.42 + rng() * 0.16,
        sz: 0.40 + rng() * 0.16,
        yaw: rng() * Math.PI * 2,
        tint: 0xffeef6,
      });
    }
  }

  // Whole-Town Roadside, Chowk, Pond, Grove, Ghat & Temple Flowers and Grass via world.routes
  {
    const routeList = (world && Array.isArray(world.routes) && world.routes.length > 0)
      ? world.routes
      : [
          { points: [[49, 152, 5.77], [43, 129, 4.90], [59, 116, 3.60], [61, 103, 3.20], [72, 95, 2.78], [75, 104, 3.68], [88, 117, 4.20]] },
          { points: [[72, 95, 2.78], [64, 74, 2.15], [67, 59, 1.56], [75, 52, 0.51]] },
          { points: [[43, 129, 4.90], [30, 115, 4.42], [26, 98, 4.27]] },
          { points: [[116, 66, 0.51], [127.55, 70, 7.76], [151, 109, 4.20]] },
          { points: [[67, 59, 1.56], [35, 49, 3.40], [38, 27, 2.90], [46, 12, 2.71]] },
        ];
    const seenRouteGrass = new Set();
    const townGrassCap = 980 + heroGrassCount;
    const townFlowerCap = 640 + heroFlowerCount;

    for (let ri = 0; ri < routeList.length && grassFernItems.length < townGrassCap; ri++) {
      const rt = routeList[ri];
      if (!rt || rt.a === 'dock' && rt.b === 'landing') continue; // skip over-water ferry crossing!
      const pts = Array.isArray(rt.points) ? rt.points : [];
      if (pts.length < 2) continue;

      let accDist = 0;
      for (let pi = 0; pi < pts.length - 1 && grassFernItems.length < townGrassCap; pi++) {
        const a = pts[pi], b = pts[pi + 1];
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const segLen = Math.hypot(dx, dy);
        if (segLen < 0.05) continue;
        accDist += segLen;
        if (accDist < 2.35 && pi > 0) continue;
        accDist = 0;

        const rx = a[0], ry = a[1], rz = Number.isFinite(a[2]) ? a[2] : 3.5;
        if (ry >= 134 && ry <= 190 && rx >= 34 && rx <= 72) continue; // Turnoff already densely dressed!
        if (rz < 0.65) continue; // skip submerged ferry ramp/river edge

        const nx = -dy / segLen, ny = dx / segLen;
        for (const side of [-1, 1]) {
          if (grassFernItems.length >= townGrassCap) break;
          const off = 1.25 + rng() * 1.95;
          const px = rx + nx * side * off + (rng() - 0.5) * 0.5;
          const py = ry + ny * side * off + (rng() - 0.5) * 0.5;
          if (sampler.insideHouse(px, py)) continue;
          const rk = `${Math.round(px / 1.4)}:${Math.round(py / 1.4)}`;
          if (seenRouteGrass.has(rk)) continue;
          seenRouteGrass.add(rk);

          const gz = sampler.sampleGroundZ(px, py, rz);
          if (gz < 0.68 || Math.abs(gz - rz) > 1.75) continue;

          const roll = rng();
          const tIdx = roll < 0.68 ? 0 : roll < 0.88 ? 5 : 7;
          const sc = tIdx === 7 ? (0.44 + rng() * 0.18) : (0.44 + rng() * 0.24);
          grassFernItems.push({
            x: px, y: py, z: gz - 0.015,
            tileIdx: tIdx,
            sx: sc, sy: sc,
            sz: tIdx === 7 ? sc * 0.34 : sc * (0.85 + rng() * 0.35),
            yaw: rng() * Math.PI * 2,
            tint: tIdx === 7 ? 0xffe4b4 : (rng() > 0.45 ? 0xeaf4ba : 0xd4e8a4),
          });

          if (flowerVineItems.length < townFlowerCap && rng() < 0.48) {
            const fRoll = rng();
            const fTile = fRoll < 0.32 ? 2 : fRoll < 0.62 ? 1 : fRoll < 0.84 ? 6 : 3;
            flowerVineItems.push({
              x: px + (rng() - 0.5) * 0.35,
              y: py + (rng() - 0.5) * 0.35,
              z: gz - 0.01,
              tileIdx: fTile,
              sx: 0.44 + rng() * 0.22,
              sy: 0.44 + rng() * 0.22,
              sz: (fTile === 3 ? 0.64 : 0.44) + rng() * 0.22,
              yaw: rng() * Math.PI * 2,
              tint: fTile === 1 ? 0xfffcf6 : fTile === 2 ? 0xfff2d8 : fTile === 3 ? 0xf6eeff : 0xffeef6,
            });
          }
        }
      }
    }

    // Extra festive marigold & jasmine clusters around Chowk Tapri, Forest Pond, Riverbank Ghat & Temple Terrace
    const hubGardens = [
      { cx: 72.0, cy: 95.0, r: 4.5, n: 18, z: 2.78 },  // Kabir's Tapri / Chowk
      { cx: 67.0, cy: 59.0, r: 4.5, n: 16, z: 1.56 },  // Riverbank Ghat
      { cx: 26.5, cy: 98.5, r: 5.0, n: 16, z: 4.27 },  // Forest Pond
      { cx: 127.5, cy: 70.0, r: 4.5, n: 18, z: 7.76 }, // Temple terrace
    ];
    for (const hg of hubGardens) {
      for (let i = 0; i < hg.n && flowerVineItems.length < townFlowerCap + 80; i++) {
        const ang = rng() * Math.PI * 2;
        const dist = 1.1 + rng() * hg.r;
        const px = hg.cx + Math.cos(ang) * dist;
        const py = hg.cy + Math.sin(ang) * dist;
        if (sampler.insideHouse(px, py)) continue;
        const gz = sampler.sampleGroundZ(px, py, hg.z);
        if (gz < 0.68 || Math.abs(gz - hg.z) > 2.0) continue;
        const fTile = i % 3 === 0 ? 2 : (i % 3 === 1 ? 1 : 6);
        flowerVineItems.push({
          x: px, y: py, z: gz - 0.01,
          tileIdx: fTile,
          sx: 0.48 + rng() * 0.20,
          sy: 0.48 + rng() * 0.20,
          sz: 0.46 + rng() * 0.20,
          yaw: rng() * Math.PI * 2,
          tint: fTile === 2 ? 0xfff2d8 : (fTile === 1 ? 0xfffcf6 : 0xffeef6),
        });
      }
    }
  }

  const fieldRandom = kp_makeRng(202612031);
  const grassPatches = [
    [59.2, 170.3, 3.5, 4.5, 115],
    [49.7, 172.0, 2.6, 3.0, 83],
    [58.7, 155.2, 2.9, 4.1, 88],
    [44.1, 136.2, 3.2, 4.2, 105],
    [33.6, 121.0, 2.3, 3.1, 70],
  ];
  for (const [cx, cy, rx, ry, count] of grassPatches) {
    for (let i = 0; i < count; i++) {
      const angle = fieldRandom() * Math.PI * 2;
      const radius = Math.sqrt(fieldRandom());
      const x = cx + Math.cos(angle) * rx * radius;
      const y = cy + Math.sin(angle) * ry * radius;
      if (!sampler.isSafeGround(x, y, 0.48)) continue;
      const z = sampler.sampleGroundZ(x, y);
      const tall = (0.72 + fieldRandom() * 0.86) * (1.0 - 0.13 * radius);
      grassFernItems.push({
        x, y, z: z - 0.035, tileIdx: 0,
        sx: 0.43 + fieldRandom() * 0.35, sy: 0.62, sz: tall,
        yaw: fieldRandom() * Math.PI * 2,
        tint: fieldRandom() < 0.55 ? 0xd0d394 : 0xa6bd78,
      });
    }
  }

  const millSite = [74.6, 166.0];
  const wheatItems = [];
  const furrowPositions = [];
  const furrowColors = [];
  // Two plots separated by a bare strip, with small gaps along the outer rows.
  for (const [x0, x1, y0, y1] of [[68.6, 81.7, 167.9, 172.7], [69.4, 81.7, 174.0, 178.8]]) {
    for (let row = y0; row <= y1; row += 0.51) {
      const taper = Math.abs(row - (y0 + y1) * 0.5) / (y1 - y0);
      for (let col = x0 + taper * 1.5; col <= x1 - taper; col += 0.43) {
        const x = col + (fieldRandom() - 0.5) * 0.27;
        const y = row + (fieldRandom() - 0.5) * 0.25 + (col - x0) * 0.11;
        if (!sampler.isSafeGround(x, y, 0.55) || Math.hypot(x - millSite[0], y - millSite[1]) < 3.1
            || trunkFlares.some(t => Math.hypot(x - t.x, y - t.y) < 1.3)) continue;
        const z = sampler.sampleGroundZ(x, y);
        const colY = row + (col - x0) * 0.11;
        const soil = color.setHex(Math.round((row-y0)/0.51) % 2 === 0 ? 0xab844e : 0x96734b, THREE.SRGBColorSpace);
        for (const [dx, dy] of [[-0.215,-0.19],[0.215,-0.14],[0.215,0.24],[-0.215,-0.19],[0.215,0.24],[-0.215,0.19]]) {
          const vx = col + dx, vy = colY + dy;
          furrowPositions.push(vx, vy, sampler.sampleGroundZ(vx, vy, z) + 0.032);
          furrowColors.push(soil.r, soil.g, soil.b);
        }
        if (fieldRandom() < 0.035) continue;
        wheatItems.push({
          x, y, z: z - 0.035, sx: 0.40 + fieldRandom() * 0.21, sy: 0.48,
          sz: 0.79 + fieldRandom() * 0.46, yaw: fieldRandom() * Math.PI * 2,
          tint: fieldRandom() < 0.58 ? 0xffedb0 : 0xe4b973,
        });
      }
    }
  }

  function makeBotanicalBatch(name, items, windStrength, wheatMap = null) {
    const geo = kp_buildFoldedPaperFanGeo();
    const mat = kp_makeMaterial({
      role: 'botanical',
      washMap: wheatMap ?? paperTex?.paperBotanicalAtlas ?? null,
      paperMap,
      vertexColors: false,
      doubleSide: true,
      alphaTest: 0.40,
      uvRectAttr: 'aUvRect',
      nightUniform: nightU,
      wind,
      windOpts: { instanced: true, heightAttr: 'aSway', phaseAttr: 'aPhase', strength: windStrength, stiffness: 0.38, flutter: 0.28 },
      sunDirUniform,
      skyTopUniform: skyTopU,
      skyHorizonUniform: skyHorU,
      timeUniform,
    });

    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;

    const uvRects = new Float32Array(Math.max(1, items.length) * 4);
    const phases = new Float32Array(Math.max(1, items.length));
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(it.rx || 0, it.ry || 0, it.yaw || 0);
      dummy.scale.set(it.sx, it.sy, it.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      color.setHex(it.tint || 0xffffff, THREE.SRGBColorSpace);
      mesh.setColorAt(i, color);
      const t = wheatMap ? { uMin: 0, vMin: 0, uMax: 1, vMax: 1 } : kp_getBotanicalTileUV(paperTex, it.tileIdx);
      uvRects[i * 4] = t.uMin;
      uvRects[i * 4 + 1] = t.vMin;
      uvRects[i * 4 + 2] = t.uMax;
      uvRects[i * 4 + 3] = t.vMax;
      phases[i] = (i * 0.6180339887) % 1;
    }
    geo.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(uvRects, 4));
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.count = items.length;
    return mesh;
  }

  // grass, ferns, flowers and vines: one atlas type table (aUvRect per instance), one instanced draw
  const grassFernMesh = makeBotanicalBatch('paper-grass-and-ferns', grassFernItems.concat(flowerVineItems), 0.26);
  const meadowWalker = { value: new THREE.Vector4(0, 0, 0, 0) };
  const meadowBend = { value: new THREE.Vector4(1.10, 0.24, 0.13, 0) };
  function applyMeadowParting(grassMaterial, detailScale = 1) {
    const compileGrass = grassMaterial.onBeforeCompile;
    const grassProgram = grassMaterial.customProgramCacheKey();
    grassMaterial.customProgramCacheKey = () => grassProgram + ':walk-parting:' + detailScale;
    grassMaterial.onBeforeCompile = function (shader, renderer) {
      compileGrass.call(this, shader, renderer);
      shader.uniforms.uMeadowWalker = meadowWalker;
      shader.uniforms.uMeadowBend = meadowBend;
      const swayDeclaration = shader.vertexShader.includes('attribute float aSway;')
        ? '' : 'attribute float aSway;\n';
      shader.vertexShader = swayDeclaration + 'uniform vec4 uMeadowWalker;\nuniform vec4 uMeadowBend;\n' + shader.vertexShader.replace(
        '#include <project_vertex>', `
        #ifdef USE_INSTANCING
        if (uMeadowWalker.w > 0.0) {
          vec3 fromWalker = (modelMatrix * instanceMatrix[3]).xyz - uMeadowWalker.xyz;
          float distSq = dot(fromWalker.xy, fromWalker.xy);
          float groundMatch = 1.0 - smoothstep(0.25, 0.75, abs(fromWalker.z));
          if (uMeadowBend.w > 0.0 && distSq < 64.0) {
            // Tilt-shift framing makes the small cutout tips hard to read from above.
            float detail = ${detailScale.toFixed(3)} * uMeadowBend.w * (1.0 - smoothstep(9.0, 64.0, distSq)) * groundMatch;
            transformed.xy *= 1.0 + detail * aSway;
            transformed.z += max(0.0, transformed.z) * detail;
          }
          if (distSq < uMeadowBend.x && groundMatch > 0.0) {
            float bend = (1.0 - smoothstep(0.04, uMeadowBend.x, distSq))
                       * groundMatch * aSway * aSway;
            #ifdef USE_INSTANCING_COLOR
            vColor.rgb *= mix(vec3(1.0), vec3(1.45, 1.38, 1.12), bend * min(1.0, uMeadowBend.w));
            #endif
            vec2 away = fromWalker.xy * inversesqrt(max(distSq, 0.01));
            vec3 offset = vec3(away * uMeadowBend.y, -uMeadowBend.z) * bend;
            // The instance basis is orthogonal but includes per-plant scale.
            mat3 meadowBasis = mat3(modelMatrix) * mat3(instanceMatrix);
            vec3 axisX = meadowBasis[0], axisY = meadowBasis[1], axisZ = meadowBasis[2];
            transformed += vec3(
              dot(offset, axisX) / dot(axisX, axisX),
              dot(offset, axisY) / dot(axisY, axisY),
              dot(offset, axisZ) / dot(axisZ, axisZ)
            );
          }
        }
        #endif
        #include <project_vertex>`);
    };
  }
  applyMeadowParting(grassFernMesh.material);
  group.add(grassFernMesh);

  // Let the tall grass connect across the shoulders in this stretch. Open
  // glades, cottage doors and the worn center of the lane keep their own shapes.
  const meadowRandom = kp_makeRng(678052);
  const meadowClumps = [];
  for (const [cx, cy, rx, ry, rowStep] of [[61.1, 167.7, 6.5, 10.0, 0.52],
                                           [55.1, 177.2, 3.8, 5.9, 0.54],
                                           [49.4, 171.5, 4.0, 5.9, 0.52],
                                           [61.35, 154.7, 5.0, 5.2, 0.58],
                                           [37, 155, 9, 14, 1.85],
                                           [56, 116, 12, 15, 1.75],
                                           [84, 142, 10, 16, 1.95]]) {
    for (let gy = -ry; gy <= ry; gy += rowStep) {
      for (let gx = -rx; gx <= rx; gx += rowStep) {
        const ox = gx + (meadowRandom() - 0.5) * 0.32;
        const oy = gy + (meadowRandom() - 0.5) * 0.32;
        const edge = Math.hypot(ox / rx, oy / ry);
        if (edge >= 1.0 || meadowRandom() < Math.max(0, edge - 0.72) * 2.5) continue;
        const x = cx + ox, y = cy + oy;
        if (!sampler.isSafeGround(x, y, 0.20) || sampler.sampleTurnoff(x, y).wallDist < 0.64) continue;
        if(Math.abs(x-64)<2.65&&Math.abs(y-161)<2.5)continue;
        if (trunkFlares.some(tree => Math.abs(tree.x-x) < 0.65 && Math.abs(tree.y-y) < 0.65)) continue;
        if (x > 67.5 && x < 83.0 && y > 167.0 && y < 181.0) continue; // leave planted wheat rows legible
        // More short blades near the road, with longer drifts farther back.
        const road = sampler.sampleTurnoff(x, y).roadDist;
        const edgeHeight = 0.42 + 0.58 * kp_clamp((-road - 0.19) / 0.68, 0, 1);
        const drift = 0.83 + 0.23 * Math.sin(x * 0.83 + y * 0.47);
        meadowClumps.push({
          x, y, z: sampler.sampleGroundZ(x, y) - 0.035,
          height: (0.72 + meadowRandom() * 0.78) * edgeHeight * drift,
          phase: meadowRandom(), width: 0.80 + meadowRandom() * 0.55,
          yaw: meadowRandom() * Math.PI * 2,
        });
      }
    }
  }
  const meadowGeo = kp_buildMeadowRibbonClump();
  const meadowMat = sliceMat({
    role: 'botanical', vertexColors: true, doubleSide: true, wind,
    windOpts: {
      cacheKey: 'meadow-ribbons', instanced: true, heightAttr: 'aSway', phaseAttr: 'aPhase',
      strength: 0.98, stiffness: 0.16, flutter: 0.13, gustScale: 0.25,
    },
  });
  applyMeadowParting(meadowMat, 0.11);
  const meadowMesh = new THREE.InstancedMesh(meadowGeo, meadowMat, meadowClumps.length);
  meadowMesh.name = 'turnoff-meadow-ribbons';
  const meadowPhases = new Float32Array(meadowClumps.length);
  for (let i = 0; i < meadowClumps.length; i++) {
    const clump = meadowClumps[i];
    dummy.position.set(clump.x, clump.y, clump.z);
    dummy.rotation.set(0, 0, clump.yaw);
    dummy.scale.set(clump.width, clump.width, clump.height);
    dummy.updateMatrix();
    meadowMesh.setMatrixAt(i, dummy.matrix);
    meadowMesh.setColorAt(i, color.setHex(clump.phase < 0.40 ? 0xe5ecc2 : 0xfff9db, THREE.SRGBColorSpace));
    meadowPhases[i] = clump.phase;
  }
  meadowGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(meadowPhases, 1));
  meadowMesh.computeBoundingSphere();
  meadowMesh.boundingSphere.radius += 1.2;
  group.add(meadowMesh);

  // A small field house faces the windmill. Its eastern window is physically open:
  // the mill stays in the sightline from inside after the lamps come on (batched into 1 draw).
  const homeSite = [64.0, 161.0];
  const homeZ = sampler.sampleGroundZ(...homeSite);
  const farmHome = new THREE.Group();
  farmHome.name = 'windmill-view-farmhouse';
  farmHome.position.set(homeSite[0], homeSite[1], homeZ);
  group.add(farmHome);
  const homeParts = [];
  const homeUnitBox = new THREE.BoxGeometry(1, 1, 1);
  const homeBox = (w, d, h, x, y, z, hex) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(w, d, h);
    dummy.updateMatrix();
    homeParts.push({ geometry: homeUnitBox, matrix: dummy.matrix.clone(), color: new THREE.Color(hex) });
  };
  const cHomePlaster = 0xd4b99b, cHomeWood = 0x624939, cHomeRoof = 0x986349;
  homeBox(4.6, 4.2, .18, 0, 0, .08, cHomeWood);
  homeBox(4.6, .16, 3.15, 0, 2.1, 1.68, cHomePlaster);
  homeBox(4.6, .16, .65, 0, -2.1, 2.90, cHomePlaster);
  homeBox(1.55, .16, 2.50, -1.53, -2.1, 1.33, cHomePlaster);
  homeBox(1.55, .16, 2.50, 1.53, -2.1, 1.33, cHomePlaster);
  homeBox(.18, 4.2, 3.15, -2.3, 0, 1.68, cHomePlaster);
  const winY = 0, winHalf = 1.18;
  homeBox(.18, 2.1 - winHalf, 3.15, 2.3, -(2.1 + winHalf) / 2, 1.68, cHomePlaster);
  homeBox(.18, 2.1 - winHalf, 3.15, 2.3, (2.1 + winHalf) / 2, 1.68, cHomePlaster);
  homeBox(.18, 2 * winHalf, .80, 2.3, winY, .48, cHomePlaster);
  homeBox(.18, 2 * winHalf, .32, 2.3, winY, 3.09, cHomePlaster);
  homeBox(.25, 2.55, .12, 2.43, winY, .93, cHomeWood);
  homeBox(.25, 2.55, .12, 2.43, winY, 2.88, cHomeWood);
  for (const side of [-1, 1]) homeBox(.25, .10, 1.95, 2.43, winY + side * winHalf, 1.92, cHomeWood);
  homeBox(4.85, 4.5, .30, 0, 0, 3.40, cHomeRoof);
  homeBox(4.6, 4.2, .24, 0, 0, 3.67, cHomeRoof);
  const farmHomeMesh = new THREE.Mesh(
    kp_mergeNonIndexed(homeParts),
    sliceMat({ role: 'plaster', vertexColors: true, doubleSide: true })
  );
  farmHomeMesh.name = 'windmill-view-farmhouse-mesh';
  farmHomeMesh.castShadow = true;
  farmHomeMesh.receiveShadow = true;
  farmHome.add(farmHomeMesh);
  homeUnitBox.dispose();
  const windowLamp = new THREE.PointLight(0xffaa64, 0, 7, 2);
  windowLamp.position.set(2.12, .25, 2.0);
  farmHome.add(windowLamp);

  // Frost collects slowly on open ground and in shaded tree pockets during prolonged snow.
  const frostCanvas = document.createElement('canvas');frostCanvas.width=frostCanvas.height=64;
  const frostInk=frostCanvas.getContext('2d');
  const frostFade=frostInk.createRadialGradient(32,32,3,32,32,32);
  frostFade.addColorStop(0,'rgba(215,235,239,0.82)');frostFade.addColorStop(.55,'rgba(202,226,234,0.57)');frostFade.addColorStop(1,'rgba(205,230,239,0)');
  frostInk.fillStyle=frostFade;frostInk.fillRect(0,0,64,64);
  const frostMat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(frostCanvas),transparent:true,depthWrite:false,side:THREE.DoubleSide,opacity:0,polygonOffset:true,polygonOffsetFactor:-1});
  const frostGeo=new THREE.PlaneGeometry(1,1);
  const frostLocations=[];
  const frostRandom=kp_makeRng(88413);
  for(const [cx,cy,rx,ry] of [[55,166,24,19],[36,125,17,23],[96,137,23,27],[129,96,15,19],[80,182,17,10]]){
    for(let n=0;n<220;n++){
      const x=cx+(frostRandom()*2-1)*rx,y=cy+(frostRandom()*2-1)*ry;
      if(!sampler.isSafeGround(x,y,0.20)||sampler.sampleTurnoff(x,y).wallDist<0.4||Math.abs(x-64)<2.65&&Math.abs(y-161)<2.5)continue;
      if(x>68&&x<82&&y>168&&y<181)continue;
      frostLocations.push([x,y]);
    }
  }
  for(let n=0;n<260;n++){
    const x=47+frostRandom()*18,y=150+frostRandom()*30;
    const site=sampler.sampleTurnoff(x,y);
    if(!sampler.insideHouse(x,y)&&site.roadDist>-.12&&site.wallDist>.9)frostLocations.push([x,y]);
  }
  const frostMesh=new THREE.InstancedMesh(frostGeo,frostMat,frostLocations.length);
  frostMesh.name='slow-accumulating-frost';
  for(let i=0;i<frostLocations.length;i++){
    const [x,y]=frostLocations[i],size=.50+frostRandom()*1.25;
    dummy.position.set(x,y,sampler.sampleGroundZ(x,y)+.045);
    dummy.rotation.set(0,0,frostRandom()*Math.PI);dummy.scale.set(size,size,1);dummy.updateMatrix();frostMesh.setMatrixAt(i,dummy.matrix);
  }
  frostMesh.computeBoundingSphere();frostMesh.visible=false;group.add(frostMesh);
  let snowDuration=0,frostAmount=0;

  // Golden ears and dark stem brushwork share a single cutout and instanced draw.
  const wheatCanvas = document.createElement('canvas');
  wheatCanvas.width = 128;
  wheatCanvas.height = 256;
  const wheatInk = wheatCanvas.getContext('2d');
  wheatInk.lineCap = 'round';
  for (const [base, tip, top] of [[20, 12, 70], [38, 32, 42], [57, 63, 21], [71, 78, 55], [92, 105, 32], [109, 119, 70]]) {
    const stem = wheatInk.createLinearGradient(0, top, 0, 254);
    stem.addColorStop(0, '#d9aa51');
    stem.addColorStop(1, '#75613a');
    wheatInk.strokeStyle = stem;
    wheatInk.lineWidth = 3.5;
    wheatInk.beginPath();
    wheatInk.moveTo(base, 254);
    wheatInk.quadraticCurveTo(base - 6, 164, tip, top);
    wheatInk.stroke();
    for (let i = 0; i < 4; i++) {
      for (const side of [-1, 1]) {
        wheatInk.fillStyle = i % 2 ? '#d29542' : '#f0c877';
        wheatInk.beginPath();
        wheatInk.ellipse(tip + side * 3, top + 5 + i * 6, 2.7, 5.8, side * 0.52, 0, Math.PI * 2);
        wheatInk.fill();
      }
    }
    wheatInk.strokeStyle = '#aa7832';
    wheatInk.lineWidth = 1;
    wheatInk.beginPath();
    wheatInk.moveTo(tip, top + 7);
    wheatInk.lineTo(tip + 1.4, top - 9);
    wheatInk.stroke();
  }
  const wheatMap = new THREE.CanvasTexture(wheatCanvas);
  wheatMap.colorSpace = THREE.SRGBColorSpace;
  group.add(makeBotanicalBatch('paper-wheat-fields', wheatItems, 0.37, wheatMap));
  const furrows = new THREE.BufferGeometry();
  furrows.setAttribute('position', new THREE.Float32BufferAttribute(furrowPositions, 3));
  furrows.setAttribute('color', new THREE.Float32BufferAttribute(furrowColors, 3));
  furrows.computeVertexNormals();
  const farmSoil = new THREE.Mesh(furrows, sliceMat({ role: 'prop', vertexColors: true }));
  farmSoil.name = 'wheat-field-furrows';
  group.add(farmSoil);

  const mill = new THREE.Group();
  mill.name = 'turnoff-windmill';
  mill.position.set(...millSite, sampler.sampleGroundZ(...millSite));
  mill.rotation.z = -1.86;
  group.add(mill);
  const millRotor = new THREE.Group();
  millRotor.name = 'windmill-sails';
  millRotor.position.set(0, -2.34, 5.3);
  mill.add(millRotor);
  const millPaint = sliceMat({ role: 'prop', vertexColors: true });
  const makeMillPiece = (parts, geometry, tint, x, y, z, rx = 0, ry = 0, rz = 0) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    parts.push({ geometry, color: new THREE.Color(tint), matrix: dummy.matrix.clone() });
  };
  const millBody = [];
  const millSails = [];
  const box = (parts, w, d, h, tint, x, y, z) => {
    makeMillPiece(parts, new THREE.BoxGeometry(w, d, h), tint, x, y, z);
  };
  makeMillPiece(millBody, new THREE.CylinderGeometry(2.15, 2.46, 1.05, 9), 0x7a7162, 0, 0, -0.17, Math.PI / 2);
  makeMillPiece(millBody, new THREE.CylinderGeometry(1.58, 2.16, 6.05, 9), 0xd7b892, 0, 0, 3.0, Math.PI / 2);
  makeMillPiece(millBody, new THREE.CylinderGeometry(1.72, 1.76, 0.27, 9), 0x946c50, 0, 0, 6.04, Math.PI / 2);
  makeMillPiece(millBody, new THREE.ConeGeometry(1.98, 2.1, 9), 0x92563d, 0, 0, 7.13, Math.PI / 2);
  box(millBody, 0.96, 0.27, 1.68, 0x795139, 0, -1.99, 0.94);
  box(millBody, 1.13, 0.16, 0.20, 0xb68859, 0, -2.12, 1.81);
  box(millBody, 0.48, 0.18, 0.48, 0x604c44, -0.85, -1.63, 3.23);
  box(millBody, 0.66, 0.19, 0.11, 0xaf805a, -0.85, -1.69, 2.97);
  box(millBody, 0.62, 1.42, 0.64, 0x815238, 0, -1.76, 5.3);
  makeMillPiece(millSails, new THREE.CylinderGeometry(0.40, 0.47, 0.28, 9), 0x92603e, 0, -0.10, 0);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 0.5;
    const sail = (w, d, h, tint, x, z) => {
      makeMillPiece(millSails, new THREE.BoxGeometry(w, d, h), tint,
        x * Math.cos(a) + z * Math.sin(a), -0.12, -x * Math.sin(a) + z * Math.cos(a), 0, a, 0);
    };
    sail(0.16, 0.22, 4.35, 0x62432c, 0, 2.13);
    sail(0.80, 0.08, 2.46, 0xf2e4c4, 0.49, 2.90);
    sail(0.08, 0.10, 2.48, 0x8b613e, 0.91, 2.90);
    for (let j = 0; j < 6; j++) sail(0.91, 0.14, 0.075, 0x986b46, 0.46, 1.68 + j * 0.49);
  }
  for (const [parent, parts] of [[mill, millBody], [millRotor, millSails]]) {
    parent.add(new THREE.Mesh(kp_mergeNonIndexed(parts), millPaint));
    parts.forEach(({ geometry }) => geometry.dispose());
  }

  // ---------------------------------------------------------------------------
  // 3. Handcrafted Paper-Craft Storytelling Props (6 draw calls total)
  // ---------------------------------------------------------------------------

  // 3A. Low painted stone flowerbed curbing (1 InstancedMesh)
  const curbSpots = [];
  function pushCurbRun(points, spacing = 0.40) {
    for (let i = 0; i < points.length - 1; i++) {
      const ax = points[i][0], ay = points[i][1];
      const bx = points[i + 1][0], by = points[i + 1][1];
      const len = Math.hypot(bx - ax, by - ay);
      if (len < 0.2) continue;
      const yaw = Math.atan2(by - ay, bx - ax);
      const steps = Math.max(1, Math.round(len / spacing));
      for (let s = 0; s < steps; s++) {
        const f = (s + 0.5) / steps;
        const x = ax + (bx - ax) * f;
        const y = ay + (by - ay) * f;
        if (!sampler.isSafeGround(x, y, 0.38)) continue;
        const gz = sampler.sampleGroundZ(x, y, 5.4);
        curbSpots.push({
          x, y, z: gz + 0.12,
          yaw: yaw + (rng() - 0.5) * 0.08,
          sx: 0.92 + rng() * 0.2,
          sy: 0.90 + rng() * 0.2,
          sz: 0.88 + rng() * 0.25,
          tint: rng() > 0.45 ? 0x9c8e7c : 0x867c6e,
        });
      }
    }
  }
  pushCurbRun([
    houseLocalToWorld(pinkCottage, -1.75, 2.94),
    houseLocalToWorld(pinkCottage, 2.74, 2.94),
    houseLocalToWorld(pinkCottage, 2.74, 1.72),
  ]);
  pushCurbRun([
    houseLocalToWorld(pinkCottage, 2.66, -0.35),
    houseLocalToWorld(pinkCottage, 2.66, -5.25),
  ]);
  pushCurbRun([
    houseLocalToWorld(blueHouse, 2.95, 2.45),
    houseLocalToWorld(blueHouse, 2.95, 1.45),
  ]);

  const curbGeo = new THREE.BoxGeometry(0.36, 0.24, 0.28);
  const curbMat = kp_makeMaterial({
    role: 'stone',
    washMap: paperTex ? paperTex.watercolorPlaster : null,
    paperMap: paperMap,
    vertexColors: false,
    sunDirUniform,
    skyTopUniform: skyTopU,
    skyHorizonUniform: skyHorU,
    nightUniform: nightU,
    shadowTintUniform: shadowTintU,
    warmLiftUniform: warmLiftU,
    glowUniform: glowU,
    eveningUniform: eveningU,
    timeUniform,
  });
  const curbMesh = new THREE.InstancedMesh(curbGeo, curbMat, Math.max(1, curbSpots.length));
  curbMesh.name = 'paper-stone-curbs';
  curbMesh.castShadow = true;
  curbMesh.receiveShadow = true;
  for (let i = 0; i < curbSpots.length; i++) {
    const it = curbSpots[i];
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(0, 0, it.yaw);
    dummy.scale.set(it.sx, it.sy, it.sz);
    dummy.updateMatrix();
    curbMesh.setMatrixAt(i, dummy.matrix);
    color.setHex(it.tint, THREE.SRGBColorSpace);
    curbMesh.setColorAt(i, color);
  }
  curbMesh.instanceMatrix.needsUpdate = true;
  if (curbMesh.instanceColor) curbMesh.instanceColor.needsUpdate = true;
  curbMesh.count = curbSpots.length;
  group.add(curbMesh);

  // 3B. Rustic timber pasture fences, architectural eave/rafter trim, doorway lanterns & terracotta matkas (1 batched Mesh)
  const fenceParts = [];
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const postGeo = new THREE.CylinderGeometry(0.055, 0.070, 1.08, 7);
  postGeo.rotateX(Math.PI * 0.5); // Z-up
  const postCapGeo = new THREE.CylinderGeometry(0.074, 0.068, 0.075, 7);
  postCapGeo.rotateX(Math.PI * 0.5);
  const railGeo = new THREE.CylinderGeometry(0.036, 0.040, 1.0, 6);
  railGeo.rotateZ(Math.PI * 0.5); // along X

  function addFenceLine(pts) {
    const validPosts = [];
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i];
      if (!sampler.isSafeGround(x, y, 0.40)) continue;
      const z = sampler.sampleGroundZ(x, y, 5.4);
      validPosts.push([x, y, z]);
      dummy.position.set(x, y, z + 0.47);
      dummy.rotation.set((rng() - 0.5) * 0.05, (rng() - 0.5) * 0.05, rng() * Math.PI);
      dummy.scale.set(1, 1, 0.94 + rng() * 0.12);
      dummy.updateMatrix();
      fenceParts.push({ geometry: postGeo, matrix: dummy.matrix.clone(), color: new THREE.Color(0x9a6d48) });
      // Hewn post cap
      dummy.position.set(x, y, z + 0.99);
      dummy.rotation.set(0, 0, rng() * Math.PI);
      dummy.scale.setScalar(1.0);
      dummy.updateMatrix();
      fenceParts.push({ geometry: postCapGeo, matrix: dummy.matrix.clone(), color: new THREE.Color(0xae7f56) });
    }
    const unitX = new THREE.Vector3(1, 0, 0);
    const segVec = new THREE.Vector3();
    const segQuat = new THREE.Quaternion();
    const segScale = new THREE.Vector3();
    const segPos = new THREE.Vector3();
    const segMat = new THREE.Matrix4();
    for (let i = 0; i < validPosts.length - 1; i++) {
      const a = validPosts[i], b = validPosts[i + 1];
      segVec.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const len = segVec.length();
      if (len < 0.25 || len > 3.5) continue;
      segVec.divideScalar(len);
      segQuat.setFromUnitVectors(unitX, segVec);
      segScale.set(len, 1, 1);
      for (const rz of [0.34, 0.74]) {
        segPos.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5 + rz);
        segMat.compose(segPos, segQuat, segScale);
        fenceParts.push({ geometry: railGeo, matrix: segMat.clone(), color: new THREE.Color(0xb4865e) });
      }
      // Rustic diagonal cross-brace timber per fence span
      const bVec = new THREE.Vector3(b[0] - a[0], b[1] - a[1], (b[2] + 0.72) - (a[2] + 0.34));
      const bLen = bVec.length();
      if (bLen > 0.3) {
        bVec.divideScalar(bLen);
        segQuat.setFromUnitVectors(unitX, bVec);
        segScale.set(bLen, 0.78, 0.78);
        segPos.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5 + 0.53);
        segMat.compose(segPos, segQuat, segScale);
        fenceParts.push({ geometry: railGeo, matrix: segMat.clone(), color: new THREE.Color(0xa67852) });
      }
    }
  }
  for (const line of fenceLines) addFenceLine(line);

  // Terracotta matkas (water pots) beside pink cottage & blue house steps
  const matkaProfile = [
    new THREE.Vector2(0.00, 0.00),
    new THREE.Vector2(0.11, 0.03),
    new THREE.Vector2(0.22, 0.20),
    new THREE.Vector2(0.20, 0.34),
    new THREE.Vector2(0.10, 0.43),
    new THREE.Vector2(0.13, 0.48),
    new THREE.Vector2(0.09, 0.48),
  ];
  const matkaGeo = new THREE.LatheGeometry(matkaProfile, 12);
  matkaGeo.rotateX(Math.PI * 0.5);
  const matkaSpots = [
    houseLocalToWorld(pinkCottage, 2.38, 1.38, 0.0),
    houseLocalToWorld(pinkCottage, 2.48, 1.88, 0.0),
    houseLocalToWorld(blueHouse, 2.86, 1.38, 0.0),
  ];
  for (let i = 0; i < matkaSpots.length; i++) {
    const [mx, my] = matkaSpots[i];
    const gz = sampler.sampleGroundZ(mx, my, 5.4);
    dummy.position.set(mx, my, gz);
    dummy.rotation.set(0, 0, rng() * Math.PI * 2);
    dummy.scale.setScalar(0.95 + i * 0.08);
    dummy.updateMatrix();
    fenceParts.push({ geometry: matkaGeo, matrix: dummy.matrix.clone(), color: new THREE.Color(i === 1 ? 0xc8643a : 0xb85630) });
  }

  // Hand-painted warm honey-cedar / cinnamon teak louvered shutter/door panel covering blueHouse lower-right ochre hatch
  {
    const bhAngle = blueHouse.angle || 0;
    const panelU = 2.685; // 2.5cm proud of mesh.bin ochre face at u=2.660
    const panelV = 1.610; // spans ochre v=[0.990..2.230]
    const panelW = 1.32;
    const panelH = 1.70;  // covers h=[0.01..1.71]
    const railH = 0.085;
    const stileW = 0.095;

    function pushShutterBox(du, dv, dh, sx, sy, sz, hexTint, rx = 0, ry = 0) {
      const wp = houseLocalToWorld(blueHouse, panelU + du, panelV + dv, dh);
      dummy.position.set(wp[0], wp[1], wp[2]);
      dummy.rotation.set(rx, ry, bhAngle, 'ZYX');
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      fenceParts.push({ geometry: unitBox, matrix: dummy.matrix.clone(), color: new THREE.Color(hexTint) });
    }

    pushShutterBox(-0.005, 0, 0.85, 0.045, panelW - 0.06, panelH - 0.06, 0x865938);
    pushShutterBox(0.014, -(panelW * 0.5 - stileW * 0.5), 0.85, 0.055, stileW, panelH, 0xba804c);
    pushShutterBox(0.014, +(panelW * 0.5 - stileW * 0.5), 0.85, 0.055, stileW, panelH, 0xba804c);
    pushShutterBox(0.014, 0, 0.85, 0.052, 0.070, panelH - railH * 1.5, 0xae7443);
    pushShutterBox(0.016, 0, 0.85 + panelH * 0.5 - railH * 0.5, 0.060, panelW, railH, 0xba804c);
    pushShutterBox(0.016, 0, 0.85 - panelH * 0.5 + railH * 0.5, 0.060, panelW, railH, 0xba804c);
    pushShutterBox(0.015, 0, 0.78, 0.052, panelW - stileW, 0.075, 0xae7443);

    const leafSpan = (panelW - stileW * 2.5) * 0.5;
    for (const side of [-1, 1]) {
      const vc = side * (leafSpan * 0.5 + 0.042);
      for (let sl = 0; sl < 6; sl++) {
        const hz = 0.24 + sl * 0.21;
        pushShutterBox(0.016, vc, hz, 0.036, leafSpan - 0.04, 0.052, (sl % 2 === 0 ? 0xd2975e : 0xc38851), 0, -0.34);
      }
      pushShutterBox(0.042, side * 0.085, 0.82, 0.028, 0.042, 0.065, 0xf2c66d);
    }
  }

  // Architectural finishing: pinkCottage & blueHouse painted wood eave fascia + exposed rafter tails + 3 brass lanterns
  function pushHouseWoodBox(house, u, v, h, sx, sy, sz, hexTint, rx = 0, ry = 0) {
    const wp = houseLocalToWorld(house, u, v, h);
    dummy.position.set(wp[0], wp[1], wp[2]);
    dummy.rotation.set(rx, ry, house.angle || 0, 'ZYX');
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    fenceParts.push({ geometry: unitBox, matrix: dummy.matrix.clone(), color: new THREE.Color(hexTint) });
  }
  function pushLanternCage(wx, wy, wz, armDx, armDy) {
    // Wall/post mounting bracket + brass cap/base + dark iron vertical struts around warm lantern core
    if (Math.abs(armDx) > 0.01 || Math.abs(armDy) > 0.01) {
      const len = Math.hypot(armDx, armDy);
      dummy.position.set(wx - armDx * 0.5, wy - armDy * 0.5, wz + 0.16);
      dummy.rotation.set(0, 0, Math.atan2(armDy, armDx));
      dummy.scale.set(len, 0.042, 0.045);
      dummy.updateMatrix();
      fenceParts.push({ geometry: unitBox, matrix: dummy.matrix.clone(), color: new THREE.Color(0x524034) });
    }
    dummy.position.set(wx, wy, wz + 0.12);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(0.16, 0.16, 0.05);
    dummy.updateMatrix();
    fenceParts.push({ geometry: unitBox, matrix: dummy.matrix.clone(), color: new THREE.Color(0x9a6d38) });
    dummy.position.set(wx, wy, wz - 0.12);
    dummy.scale.set(0.14, 0.14, 0.045);
    dummy.updateMatrix();
    fenceParts.push({ geometry: unitBox, matrix: dummy.matrix.clone(), color: new THREE.Color(0x885e2e) });
    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI * 0.5) + Math.PI * 0.25;
      dummy.position.set(wx + Math.cos(a) * 0.065, wy + Math.sin(a) * 0.065, wz);
      dummy.scale.set(0.022, 0.022, 0.22);
      dummy.updateMatrix();
      fenceParts.push({ geometry: unitBox, matrix: dummy.matrix.clone(), color: new THREE.Color(0x4a392d) });
    }
  }

  // Pink cottage front eave fascia, 9 exposed rafter tails & front gable bargeboards
  pushHouseWoodBox(pinkCottage, 2.46, 0, 3.01, 0.075, 5.28, 0.12, 0x9b6842);
  pushHouseWoodBox(pinkCottage, -2.46, 0, 3.01, 0.075, 5.28, 0.12, 0x8e5e3a);
  for (let r = -4; r <= 4; r++) {
    pushHouseWoodBox(pinkCottage, 2.38, r * 0.56, 2.91, 0.22, 0.075, 0.085, 0xb0794d);
  }
  const gableLen = Math.hypot(2.44, 1.38);
  const gablePitch = Math.atan2(1.38, 2.44);
  for (const sideV of [-2.63, 2.63]) {
    pushHouseWoodBox(pinkCottage, -1.22, sideV, 3.74, gableLen, 0.08, 0.11, 0xa26e46, 0, -gablePitch);
    pushHouseWoodBox(pinkCottage, 1.22, sideV, 3.74, gableLen, 0.08, 0.11, 0xa26e46, 0, gablePitch);
  }

  // Blue house upper front eave fascia & 8 exposed rafter tails
  pushHouseWoodBox(blueHouse, 2.12, 0.60, 5.99, 0.075, 4.24, 0.12, 0x9b6842);
  for (let r = 0; r < 8; r++) {
    pushHouseWoodBox(blueHouse, 2.04, -1.25 + r * 0.53, 5.89, 0.22, 0.075, 0.085, 0xb0794d);
  }

  // 3 Hanging doorway & Turnoff lantern post lanterns (warm brass/iron cages)
  const lPink = houseLocalToWorld(pinkCottage, 2.58, -0.02, 2.26);
  const pca = Math.cos(pinkCottage.angle || 0), psa = Math.sin(pinkCottage.angle || 0);
  pushLanternCage(lPink[0], lPink[1], lPink[2], pca * 0.28, psa * 0.28);

  const lBlue = houseLocalToWorld(blueHouse, 2.84, 0.30, 2.24);
  const bca = Math.cos(blueHouse.angle || 0), bsa = Math.sin(blueHouse.angle || 0);
  pushLanternCage(lBlue[0], lBlue[1], lBlue[2], bca * 0.26, bsa * 0.26);

  const postX = 56.2, postY = 158.9;
  const postZ = sampler.sampleGroundZ(postX, postY, 5.2);
  dummy.position.set(postX, postY, postZ + 0.96);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(0.095, 0.095, 1.98);
  dummy.updateMatrix();
  fenceParts.push({ geometry: unitBox, matrix: dummy.matrix.clone(), color: new THREE.Color(0x9a6d48) });
  const lPost = [postX - 0.30, postY + 0.06, postZ + 1.66];
  pushLanternCage(lPost[0], lPost[1], lPost[2], -0.32, 0.06);

  // Additional sculpted town lantern posts at Village Chowk, Riverbank Ghat & East Temple Terrace (shared 6-hub Night spill)
  const extraTownPosts = [
    { x: 70.2, y: 96.4, armX: 0.28, armY: -0.08, defZ: 2.75 },  // Village Chowk / Kabir's tapri
    { x: 66.2, y: 60.8, armX: 0.24, armY: -0.14, defZ: 1.75 },  // Riverbank Ghat approach (clear of camera->cast view)
    { x: 127.3, y: 68.7, armX: -0.26, armY: 0.10, defZ: 7.76 }, // East Bank Temple terrace
  ];
  const lanternSpots = [
    { x: lPink[0], y: lPink[1], z: lPink[2], lx: lPink[0] + pca * 0.22, ly: lPink[1] + psa * 0.22, lz: lPink[2] - 0.08, dist: 14 },
    { x: lBlue[0], y: lBlue[1], z: lBlue[2], lx: lBlue[0] + bca * 0.22, ly: lBlue[1] + bsa * 0.22, lz: lBlue[2] - 0.08, dist: 14 },
    { x: lPost[0], y: lPost[1], z: lPost[2], lx: lPost[0] - 0.14, ly: lPost[1] + 0.04, lz: lPost[2] - 0.04, dist: 14 },
  ];
  for (const tp of extraTownPosts) {
    const gz = sampler.sampleGroundZ(tp.x, tp.y, tp.defZ);
    dummy.position.set(tp.x, tp.y, gz + 0.96);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(0.095, 0.095, 1.98);
    dummy.updateMatrix();
    fenceParts.push({ geometry: unitBox, matrix: dummy.matrix.clone(), color: new THREE.Color(0x9a6d48) });
    const lx = tp.x + tp.armX, ly = tp.y + tp.armY, lz = gz + 1.66;
    pushLanternCage(lx, ly, lz, tp.armX, tp.armY);
    lanternSpots.push({ x: lx, y: ly, z: lz, lx, ly, lz, dist: 14 });
  }
  if (typeof setWatercolorLanterns === 'function') {
    setWatercolorLanterns(lanternSpots.map((ls) => [ls.x, ls.y, ls.z]));
  }

  const fenceMatkaGeo = kp_mergeNonIndexed(fenceParts);
  const fenceMatkaMat = sliceMat({
    role: 'prop',
    washMap: paperTex ? paperTex.watercolorBark : null,
    vertexColors: true,
  });
  const fenceMatkaMesh = new THREE.Mesh(fenceMatkaGeo, fenceMatkaMat);
  fenceMatkaMesh.name = 'paper-fences-and-matkas';
  fenceMatkaMesh.castShadow = true;
  fenceMatkaMesh.receiveShadow = true;
  group.add(fenceMatkaMesh);

  // 3C. Mossy paper-boulders along verges (1 InstancedMesh)
  const boulderSpots = [
    [58.4, 165.4, 0.58], [59.8, 162.8, 0.46], [57.2, 169.0, 0.52],
    [60.8, 159.4, 0.54], [48.2, 169.8, 0.44], [49.4, 171.2, 0.40],
    [54.6, 149.2, 0.48], [44.2, 160.2, 0.52],
  ];
  const boulderGeo = new THREE.IcosahedronGeometry(0.65, 1);
  {
    const bp = boulderGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
      const n = 1.0 + 0.14 * Math.sin(x * 4.1 + y * 3.3) * Math.cos(z * 3.7);
      bp.setXYZ(i, x * n * 1.15, y * n, z * n * 0.62);
    }
    boulderGeo.computeVertexNormals();
  }
  const boulderMat = kp_makeMaterial({
    role: 'stone',
    washMap: paperTex ? paperTex.watercolorMeadow : null,
    paperMap: paperMap,
    vertexColors: false,
    sunDirUniform,
    skyTopUniform: skyTopU,
    skyHorizonUniform: skyHorU,
    nightUniform: nightU,
    shadowTintUniform: shadowTintU,
    warmLiftUniform: warmLiftU,
    glowUniform: glowU,
    eveningUniform: eveningU,
    timeUniform,
  });
  const boulderMesh = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderSpots.length);
  boulderMesh.name = 'paper-mossy-boulders';
  boulderMesh.castShadow = true;
  boulderMesh.receiveShadow = true;
  for (let i = 0; i < boulderSpots.length; i++) {
    const [bx, by, sc] = boulderSpots[i];
    const gz = sampler.sampleGroundZ(bx, by, 5.4);
    dummy.position.set(bx, by, gz + sc * 0.14);
    dummy.rotation.set((rng() - 0.5) * 0.2, (rng() - 0.5) * 0.2, rng() * Math.PI * 2);
    dummy.scale.set(sc * 1.1, sc, sc * 0.9);
    dummy.updateMatrix();
    boulderMesh.setMatrixAt(i, dummy.matrix);
    color.setHex(i % 2 === 0 ? 0x72845a : 0x7e7a68, THREE.SRGBColorSpace);
    boulderMesh.setColorAt(i, color);
  }
  boulderMesh.instanceMatrix.needsUpdate = true;
  if (boulderMesh.instanceColor) boulderMesh.instanceColor.needsUpdate = true;
  group.add(boulderMesh);

  // 3D. Overhead clothesline + colorful cut-paper garments swaying in wind (1 Mesh)
  const clothParts = [];
  const lineA = new THREE.Vector3(50.48, 157.80, 9.58);
  const lineB = new THREE.Vector3(60.05, 150.15, 9.05);
  const ropeSegs = 12;
  const lineDir = new THREE.Vector3().subVectors(lineB, lineA);
  const lineYaw = Math.atan2(lineDir.y, lineDir.x);
  const ropeBitGeo = new THREE.CylinderGeometry(0.012, 0.012, 1.0, 5);
  ropeBitGeo.rotateZ(Math.PI * 0.5);

  function catenaryPt(t) {
    const p = new THREE.Vector3().lerpVectors(lineA, lineB, t);
    p.z -= Math.sin(Math.PI * t) * 0.58;
    return p;
  }
  for (let s = 0; s < ropeSegs; s++) {
    const p0 = catenaryPt(s / ropeSegs);
    const p1 = catenaryPt((s + 1) / ropeSegs);
    const len = p0.distanceTo(p1);
    const pitch = -Math.asin(kp_clamp((p1.z - p0.z) / Math.max(0.01, len), -0.8, 0.8));
    dummy.position.copy(p0).lerp(p1, 0.5);
    dummy.rotation.set(0, pitch, lineYaw);
    dummy.scale.set(len * 1.02, 1, 1);
    dummy.updateMatrix();
    clothParts.push({ geometry: ropeBitGeo, matrix: dummy.matrix.clone(), color: new THREE.Color(0x524030), phase: 0 });
  }

  const garmentColors = [0xd95f44, 0xf6ebd4, 0xe3a844, 0x527aa6, 0xce524a, 0xf3e4c2, 0xc97c3e, 0x6c8ca8];
  const clothGeo = new THREE.PlaneGeometry(0.62, 0.78, 2, 3);
  clothGeo.translate(0, -0.39, 0);
  clothGeo.rotateX(Math.PI * 0.5); // vertical hang in Z-up, Y-top is z=0, bottom is z=-0.78
  {
    const cp = clothGeo.attributes.position;
    const sw = new Float32Array(cp.count);
    for (let i = 0; i < cp.count; i++) {
      sw[i] = kp_clamp(-cp.getZ(i) / 0.78, 0, 1);
    }
    clothGeo.setAttribute('aSway', new THREE.BufferAttribute(sw, 1));
  }
  for (let g = 0; g < garmentColors.length; g++) {
    const t = 0.14 + (g / (garmentColors.length - 1)) * 0.72;
    const pt = catenaryPt(t);
    dummy.position.set(pt.x, pt.y, pt.z);
    dummy.rotation.set(0, 0, lineYaw + (rng() - 0.5) * 0.15);
    dummy.scale.set(0.85 + rng() * 0.35, 1, 0.82 + rng() * 0.32);
    dummy.updateMatrix();
    clothParts.push({
      geometry: clothGeo,
      matrix: dummy.matrix.clone(),
      color: new THREE.Color(garmentColors[g]),
      phase: g * 0.23,
    });
  }
  const clotheslineGeo = kp_mergeNonIndexed(clothParts);
  const clotheslineMat = kp_makeMaterial({
    role: 'prop',
    washMap: paperTex ? paperTex.watercolorPlaster : null,
    paperMap: paperMap,
    doubleSide: true,
    vertexColors: true,
    wind,
    windOpts: { instanced: false, heightAttr: 'aSway', phaseAttr: 'aPhase', strength: 0.24, stiffness: 0.32, flutter: 0.35 },
    sunDirUniform,
    skyTopUniform: skyTopU,
    skyHorizonUniform: skyHorU,
    nightUniform: nightU,
    shadowTintUniform: shadowTintU,
    warmLiftUniform: warmLiftU,
    glowUniform: glowU,
    eveningUniform: eveningU,
    timeUniform,
  });
  const clotheslineMesh = new THREE.Mesh(clotheslineGeo, clotheslineMat);
  clotheslineMesh.name = 'paper-clothesline';
  clotheslineMesh.castShadow = true;
  clotheslineMesh.receiveShadow = true;
  group.add(clotheslineMesh);

  // 3E. Soft translucent billboarded cream-white watercolor smoke puffs (1 InstancedMesh, 14 puffs)
  const smokeCount = 14;
  const smokeGeo = new THREE.PlaneGeometry(1.0, 1.0);
  const smokeTexSize = 64;
  const smokePixels = new Uint8Array(smokeTexSize * smokeTexSize * 4);
  for (let py = 0; py < smokeTexSize; py++) {
    for (let px = 0; px < smokeTexSize; px++) {
      const dx = (px / (smokeTexSize - 1) - 0.5) * 2.0;
      const dy = (py / (smokeTexSize - 1) - 0.5) * 2.0;
      const dist = Math.hypot(dx, dy);
      const wisp = 1.0 + 0.14 * Math.sin(Math.atan2(dy, dx) * 3.0 + 0.6);
      const alpha = kp_clamp(Math.pow(kp_clamp(1.0 - dist / wisp, 0, 1), 1.75), 0, 1);
      const idx = (py * smokeTexSize + px) * 4;
      smokePixels[idx] = 255;
      smokePixels[idx + 1] = 248;
      smokePixels[idx + 2] = 236;
      smokePixels[idx + 3] = Math.round(alpha * 255);
    }
  }
  const smokeTex = new THREE.DataTexture(smokePixels, smokeTexSize, smokeTexSize, THREE.RGBAFormat);
  smokeTex.minFilter = smokeTex.magFilter = THREE.LinearFilter;
  smokeTex.needsUpdate = true;

  const smokeMat = new THREE.MeshBasicMaterial({
    map: smokeTex,
    color: 0xfff6e6,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, smokeCount);
  smokeMesh.name = 'paper-chimney-smoke';
  smokeMesh.frustumCulled = false;
  smokeMesh.renderOrder = 12;
  const smokeSources = [
    [46.06, 158.52, 12.80],
    [44.81, 164.05, 10.72],
  ];
  const smokeStates = [];
  for (let i = 0; i < smokeCount; i++) {
    const src = smokeSources[i < 9 ? 0 : 1];
    smokeStates.push({
      bx: src[0], by: src[1], bz: src[2],
      phase: (i / smokeCount) + rng() * 0.08,
      speed: 0.15 + rng() * 0.07,
    });
  }
  group.add(smokeMesh);

  // 3F. ~36 drifting painted paper leaves (1 InstancedMesh)
  const leafCount = 36;
  const leafGeo = new THREE.PlaneGeometry(0.16, 0.09);
  {
    const lp = leafGeo.attributes.position;
    for (let i = 0; i < lp.count; i++) {
      lp.setZ(i, 0.025 * Math.abs(lp.getX(i) / 0.08));
    }
    leafGeo.computeVertexNormals();
  }
  const leafMat = sliceMat({
    role: 'prop',
    vertexColors: false,
    doubleSide: true,
  });
  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  leafMesh.name = 'paper-drifting-leaves';
  leafMesh.frustumCulled = false;
  const leafColors = [0xe8b64c, 0xd88836, 0xb8b84a, 0xf2ca64];
  const leafStates = [];
  for (let i = 0; i < leafCount; i++) {
    const lx = 42 + rng() * 24;
    const ly = 148 + rng() * 28;
    const gz = sampler.sampleGroundZ(lx, ly, 5.4);
    leafStates.push({
      x: lx,
      y: ly,
      z: gz + 1.05 + rng() * 5.6,
      minZ: gz + 0.90,
      vx: 0, vy: 0, vz: -0.25 - rng() * 0.25,
      phase: rng() * Math.PI * 2,
      spin: 1.4 + rng() * 1.8,
      scale: 0.8 + rng() * 0.6,
    });
    color.setHex(leafColors[i % leafColors.length], THREE.SRGBColorSpace);
    leafMesh.setColorAt(i, color);
  }
  if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
  group.add(leafMesh);

  // 3G. Night & Golden Hour Lantern Magic (1 Halo InstancedMesh + 1 Firefly InstancedMesh; 0 PointLight shader overhead)
  const lanternLights = [];

  const glowPlaneGeo = new THREE.PlaneGeometry(1.0, 1.0);

  // Warm hearth interior doorway & window amber glow planes (NormalBlending prevents white-yellow blowout)
  const doorwayAuras = [
    { house: blueHouse, u: 2.38, v: 0.52, h: 1.16, w: 1.06, zH: 1.74, tint: 0xffa034, haloR: 1.48 },
    { house: blueHouse, u: 2.02, v: 0.60, h: 4.52, w: 0.88, zH: 1.12, tint: 0xffb84c, haloR: 1.18 },
    { house: pinkCottage, u: 2.18, v: 0.72, h: 1.16, w: 1.02, zH: 1.68, tint: 0xffa034, haloR: 1.06 },
    { house: pinkCottage, u: 2.15, v: -0.95, h: 1.68, w: 0.94, zH: 0.90, tint: 0xffb84c, haloR: 0.80 },
  ];
  const interiorGlowMat = new THREE.MeshBasicMaterial({
    map: glowHaloMap,
    color: 0xffffff,
    transparent: true,
    opacity: 0.78,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const interiorGlowMesh = new THREE.InstancedMesh(glowPlaneGeo, interiorGlowMat, doorwayAuras.length);
  interiorGlowMesh.name = 'paper-interior-glows';
  interiorGlowMesh.frustumCulled = false;
  interiorGlowMesh.renderOrder = 13;
  for (let i = 0; i < doorwayAuras.length; i++) {
    const da = doorwayAuras[i];
    const wp = houseLocalToWorld(da.house, da.u, da.v, da.h);
    dummy.position.set(wp[0], wp[1], wp[2]);
    dummy.rotation.set(Math.PI * 0.5, 0, (da.house.angle || 0) + Math.PI * 0.5, 'ZYX');
    dummy.scale.set(da.w, da.zH, 1.0);
    dummy.updateMatrix();
    interiorGlowMesh.setMatrixAt(i, dummy.matrix);
    color.setHex(da.tint, THREE.SRGBColorSpace);
    interiorGlowMesh.setColorAt(i, color);

    const ap = houseLocalToWorld(da.house, da.u + 0.36, da.v, da.h);
    da.ax = ap[0];
    da.ay = ap[1];
    da.az = ap[2];
  }
  interiorGlowMesh.instanceMatrix.needsUpdate = true;
  if (interiorGlowMesh.instanceColor) interiorGlowMesh.instanceColor.needsUpdate = true;
  group.add(interiorGlowMesh);

  const lanternHaloCount = lanternSpots.length * 2 + doorwayAuras.length; // flame cores + wide halos + doorway tangerine spills
  const lanternHaloMat = new THREE.MeshBasicMaterial({
    map: glowHaloMap,
    color: 0xffffff,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const lanternHaloMesh = new THREE.InstancedMesh(glowPlaneGeo, lanternHaloMat, lanternHaloCount);
  lanternHaloMesh.name = 'paper-lantern-halos';
  lanternHaloMesh.frustumCulled = false;
  lanternHaloMesh.renderOrder = 14;
  for (let i = 0; i < lanternSpots.length; i++) {
    color.setHex(0xfff0be, THREE.SRGBColorSpace);
    lanternHaloMesh.setColorAt(i, color);
    color.setHex(0xff9834, THREE.SRGBColorSpace);
    lanternHaloMesh.setColorAt(lanternSpots.length + i, color);
  }
  for (let i = 0; i < doorwayAuras.length; i++) {
    color.setHex(0xff9c38, THREE.SRGBColorSpace);
    lanternHaloMesh.setColorAt(lanternSpots.length * 2 + i, color);
  }
  if (lanternHaloMesh.instanceColor) lanternHaloMesh.instanceColor.needsUpdate = true;
  group.add(lanternHaloMesh);

  const fireflyCount = 136;
  const fireflyMat = new THREE.MeshBasicMaterial({
    map: glowHaloMap,
    color: 0xffffff,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const fireflyMesh = new THREE.InstancedMesh(glowPlaneGeo, fireflyMat, fireflyCount);
  fireflyMesh.name = 'paper-fireflies';
  fireflyMesh.frustumCulled = false;
  fireflyMesh.renderOrder = 15;
  const fireflyStates = [];
  const fireflyZones = [
    { x0: 47.5, w: 6.0, y0: 153.5, h: 16.5, defZ: 5.4, n: 18 }, // Turnoff cottages
    { x0: 55.5, w: 18.0, y0: 148.0, h: 28.0, defZ: 5.2, n: 34 }, // Turnoff pasture, meadow clearing & framing trees
    { x0: 48.0, w: 26.0, y0: 152.0, h: 18.0, defZ: 5.3, n: 24 }, // Delicate twilight pollen/firefly motes in evening clearing
    { x0: 66.0, w: 14.0, y0: 88.0, h: 18.0, defZ: 2.8, n: 20 }, // Village Chowk / Kabir's tapri
    { x0: 21.0, w: 14.0, y0: 93.0, h: 26.0, defZ: 4.3, n: 18 }, // Forest Grove & Pond
    { x0: 61.0, w: 15.0, y0: 50.0, h: 16.0, defZ: 1.5, n: 12 }, // Riverbank Ghat
    { x0: 120.0, w: 14.0, y0: 62.0, h: 16.0, defZ: 7.7, n: 10 }, // East Temple terrace
  ];
  for (let zi = 0; zi < fireflyZones.length; zi++) {
    const fz = fireflyZones[zi];
    for (let j = 0; j < fz.n && fireflyStates.length < fireflyCount; j++) {
      const i = fireflyStates.length;
      const fx = fz.x0 + rng() * fz.w;
      const fy = fz.y0 + rng() * fz.h;
      const gz = sampler.sampleGroundZ(fx, fy, fz.defZ);
      fireflyStates.push({
        bx: fx,
        by: fy,
        bz: gz + 0.45 + rng() * 2.1,
        phase: rng() * Math.PI * 2,
        speed: 0.65 + rng() * 0.95,
        scale: 0.09 + rng() * 0.07,
      });
      color.setHex(i % 3 === 0 ? 0xfff2a2 : (i % 3 === 1 ? 0xffe07a : 0xd8f68c), THREE.SRGBColorSpace);
      fireflyMesh.setColorAt(i, color);
    }
  }
  if (fireflyMesh.instanceColor) fireflyMesh.instanceColor.needsUpdate = true;
  fireflyMesh.count = fireflyStates.length;
  group.add(fireflyMesh);

  // ---------------------------------------------------------------------------
  // 4. Cast Character Styling (dynamic moving contact shadows handled by character-look.mjs)
  // ---------------------------------------------------------------------------

  function styleCharacterRoot(root) {
    if (!root || typeof root.traverse !== 'function') return root;
    root.traverse((obj) => {
      if (!obj || !obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const nextMats = mats.map((m) => {
        if (!m) return m;
        if (m.userData && m.userData.kpStyled) return m;
        const wcMat = sliceMat({
          role: 'character',
          washMap: m.map || null,
          tint: m.color ? m.color.getHex() : 0xffffff,
          vertexColors: Boolean(m.vertexColors || obj.geometry?.attributes?.color),
          doubleSide: m.side === THREE.DoubleSide,
          alphaTest: m.alphaTest || 0,
        });
        wcMat.userData = wcMat.userData || {};
        wcMat.userData.kpStyled = true;
        return wcMat;
      });
      obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
    });
    return root;
  }

  // ---------------------------------------------------------------------------
  // 5. Zero-Alloc Frame Update (TOD-responsive lanterns, fireflies, smoke & leaves)
  // ---------------------------------------------------------------------------
  function deriveTodFactor(todState) {
    if (!todState || typeof todState !== 'object') {
      return { night: nightU.value || 0.0, lanternGlow: 0.48, glow: glowU.value || 0.52 };
    }
    let night = Number.isFinite(todState.night) ? kp_clamp(todState.night, 0, 1) : null;
    if (night === null && Number.isFinite(todState.tod)) {
      const tod = ((todState.tod % 24) + 24) % 24;
      if (tod >= 19.0 || tod <= 5.2) night = 1.0;
      else if (tod > 17.3 && tod < 19.0) night = (tod - 17.3) / 1.7;
      else if (tod > 5.2 && tod < 6.6) night = 1.0 - (tod - 5.2) / 1.4;
      else night = 0.0;
    }
    if (night === null) night = nightU.value || 0.0;

    let lanternGlow = Number.isFinite(todState.lanternGlow) ? kp_clamp(todState.lanternGlow, 0, 1.5) : null;
    if (lanternGlow === null) {
      if (Number.isFinite(todState.tod)) {
        const tod = ((todState.tod % 24) + 24) % 24;
        if (tod >= 18.6 || tod <= 5.4) lanternGlow = 1.0;
        else if (tod >= 16.5 && tod < 18.6) lanternGlow = 0.30 + 0.70 * ((tod - 16.5) / 2.1);
        else if (tod > 5.4 && tod <= 7.4) lanternGlow = 1.0 - 0.85 * ((tod - 5.4) / 2.0);
        else lanternGlow = 0.0;
      } else {
        lanternGlow = kp_clamp(0.45 + night * 0.55, 0, 1);
      }
    }
    const glow = Number.isFinite(todState.glow) ? kp_clamp(todState.glow, 0, 1.5) : kp_clamp(Math.max(lanternGlow, glowU.value || 0), 0, 1.5);
    return { night, lanternGlow, glow };
  }

  function update(time, eye, dt, todState = null) {
    snowDuration=todState?.weather==='snow'?Math.min(240,snowDuration+Math.max(0,dt)):Math.max(0,snowDuration-Math.max(0,dt)*2);
    const frostTarget=kp_clamp((snowDuration-15)/65,0,0.78);
    frostAmount+= (frostTarget-frostAmount)*(1-Math.exp(-Math.max(0,dt)*.5));
    frostMat.opacity=frostAmount;frostMesh.visible=frostAmount>.008;
    windowLamp.intensity=(todState?.night||0)*.85;
    const walkerPose = todState?.walkerPose;
    if (walkerPose) meadowWalker.value.set(walkerPose[0], walkerPose[1], walkerPose[2], 1);
    else meadowWalker.value.w = 0;
    // Bend a wider patch so the response reads from the elevated camera.
    if (todState?.diorama) meadowBend.value.set(25.0, 0.95, 0.19, 1.10);
    else meadowBend.value.set(1.10, 0.24, 0.13, 0);

    const t = Number.isFinite(time) ? time : 0;
    const stepDt = Number.isFinite(dt) ? Math.min(0.05, Math.max(0.001, dt)) : 0.016;
    const millWind = wind?.uniforms;
    const sailRate = 0.20 + (millWind?.uWindStrength.value ?? 0.3) * 0.65
                           + (millWind?.uWindGust.value ?? 0.2) * 0.22;
    millRotor.rotation.y += sailRate * stepDt;
    const ex = eye ? (Array.isArray(eye) ? eye[0] : eye.x) : 52.0;
    const ey = eye ? (Array.isArray(eye) ? eye[1] : eye.y) : 174.0;
    const { night, lanternGlow, glow } = deriveTodFactor(todState);
    if (todState && Number.isFinite(night)) nightU.value = night;
    if (todState && Number.isFinite(glow)) glowU.value = glow;
    if (todState && Number.isFinite(todState.evening)) eveningU.value = kp_clamp(todState.evening, 0, 1);

    const effGlow = kp_clamp(Math.max(lanternGlow, glow), 0, 1.25);

    // Warm hearth interior doorway & window glows (NormalBlending capped at 0.78 -> zero white/yellow blowout)
    interiorGlowMesh.visible = effGlow > 0.04;
    interiorGlowMat.opacity = kp_clamp(effGlow * 0.78, 0, 0.78);

    // Billboarded lantern flame cores, glow halos & exterior doorway tangerine spills (max opacity 0.38)
    const haloActive = effGlow > 0.02;
    lanternHaloMesh.visible = haloActive;
    lanternHaloMat.opacity = kp_clamp(0.10 + effGlow * 0.28, 0, 0.38);
    for (let i = 0; i < lanternSpots.length; i++) {
      const flicker = 1.0 + 0.055 * Math.sin(t * 4.3 + i * 2.1) + 0.03 * Math.cos(t * 7.7 + i);
      if (lanternLights[i]) lanternLights[i].intensity = 4.6 * effGlow * flicker;
      if (haloActive) {
        const ls = lanternSpots[i];
        const billYaw = Math.atan2(ey - ls.y, ex - ls.x);
        const pinkTrim = i === 0 ? 0.65 : 0.85;
        // Tight flame core
        dummy.position.set(ls.x, ls.y, ls.z);
        dummy.rotation.set(Math.PI * 0.5, 0, billYaw + Math.PI * 0.5, 'ZYX');
        dummy.scale.setScalar((0.24 + 0.12 * effGlow) * flicker * (i === 0 ? 0.80 : 1.0));
        dummy.updateMatrix();
        lanternHaloMesh.setMatrixAt(i, dummy.matrix);
        // Soft wide golden spill halo
        dummy.scale.setScalar((0.68 + 0.88 * effGlow) * flicker * pinkTrim);
        dummy.updateMatrix();
        lanternHaloMesh.setMatrixAt(lanternSpots.length + i, dummy.matrix);
      }
    }
    if (haloActive) {
      for (let i = 0; i < doorwayAuras.length; i++) {
        const da = doorwayAuras[i];
        const flicker = 1.0 + 0.04 * Math.sin(t * 3.1 + i * 1.7);
        const billYaw = Math.atan2(ey - da.ay, ex - da.ax);
        dummy.position.set(da.ax, da.ay, da.az);
        dummy.rotation.set(Math.PI * 0.5, 0, billYaw + Math.PI * 0.5, 'ZYX');
        dummy.scale.setScalar(da.haloR * (0.42 + 0.58 * effGlow) * flicker);
        dummy.updateMatrix();
        lanternHaloMesh.setMatrixAt(lanternSpots.length * 2 + i, dummy.matrix);
      }
      lanternHaloMesh.instanceMatrix.needsUpdate = true;
    }

    // Drifting evening/night fireflies & warm twilight pollen motes
    const ffFactor = kp_clamp((effGlow - 0.14) / 0.86, 0, 1);
    fireflyMesh.visible = ffFactor > 0.02;
    fireflyMat.opacity = 0.86 * ffFactor;
    if (fireflyMesh.visible) {
      for (let i = 0; i < fireflyStates.length; i++) {
        const ff = fireflyStates[i];
        const wx = ff.bx + Math.sin(t * ff.speed + ff.phase) * 0.85 + Math.cos(t * 0.35 + i) * 0.35;
        const wy = ff.by + Math.cos(t * ff.speed * 0.82 + ff.phase) * 0.85;
        const wz = ff.bz + Math.sin(t * 1.4 + ff.phase * 1.7) * 0.28;
        const twinkle = 0.38 + 0.62 * (0.5 + 0.5 * Math.sin(t * 3.4 + ff.phase * 2.3));
        const billYaw = Math.atan2(ey - wy, ex - wx);
        dummy.position.set(wx, wy, wz);
        dummy.rotation.set(Math.PI * 0.5, 0, billYaw + Math.PI * 0.5, 'ZYX');
        dummy.scale.setScalar(ff.scale * twinkle * (0.45 + 0.55 * ffFactor));
        dummy.updateMatrix();
        fireflyMesh.setMatrixAt(i, dummy.matrix);
      }
      fireflyMesh.instanceMatrix.needsUpdate = true;
    }

    // Tone smoke smoothly at night
    smokeMat.color.setRGB(1.0 - 0.36 * night, 0.97 - 0.32 * night, 0.92 - 0.20 * night);

    // Animate billboarded watercolor smoke puffs rising cleanly from chimneys
    for (let i = 0; i < smokeCount; i++) {
      const s = smokeStates[i];
      const age = (s.phase + t * s.speed) % 1;
      const wSample = wind && typeof wind.sampleWind === 'function' ? wind.sampleWind(s.bx, s.by, s.bz, t) : [0.22, 0.10, 0.06];
      const driftX = wSample[0] * age * 0.85 + Math.sin(t * 1.0 + i) * 0.09 * age;
      const driftY = wSample[1] * age * 0.85 + Math.cos(t * 0.85 + i) * 0.09 * age;
      const riseZ = age * 2.55;
      const wx = s.bx + driftX;
      const wy = s.by + driftY;
      const wz = s.bz + riseZ;
      const billYaw = Math.atan2(ey - wy, ex - wx);
      const sc = (0.38 + age * 0.92) * Math.sin(Math.min(1, age * 1.08) * Math.PI);
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(Math.PI * 0.5, 0, billYaw + Math.PI * 0.5, 'ZYX');
      dummy.scale.setScalar(Math.max(0.01, sc));
      dummy.updateMatrix();
      smokeMesh.setMatrixAt(i, dummy.matrix);
    }
    smokeMesh.instanceMatrix.needsUpdate = true;

    // Animate ~36 painted paper leaves drifting across Turnoff lane
    for (let i = 0; i < leafCount; i++) {
      const lf = leafStates[i];
      const wSample = wind && typeof wind.sampleWind === 'function' ? wind.sampleWind(lf.x, lf.y, lf.z, t) : [0.35, 0.15, 0.05];
      lf.x += (wSample[0] * 0.85 + Math.sin(t * 1.6 + lf.phase) * 0.28) * stepDt;
      lf.y += (wSample[1] * 0.85 + Math.cos(t * 1.3 + lf.phase) * 0.28) * stepDt;
      lf.z += (lf.vz + wSample[2] * 0.25) * stepDt;
      if (lf.z < (lf.minZ || 6.0) || lf.x > 68 || lf.y > 180) {
        lf.x = 42 + ((i * 7.13) % 20);
        lf.y = 148 + ((i * 11.7) % 26);
        const gz = sampler.sampleGroundZ(lf.x, lf.y, 5.4);
        lf.minZ = gz + 0.90;
        lf.z = gz + 5.2 + (i % 5) * 0.7;
      }
      dummy.position.set(lf.x, lf.y, lf.z);
      dummy.rotation.set(
        Math.sin(t * lf.spin + lf.phase) * 0.7,
        Math.cos(t * lf.spin * 0.8 + lf.phase) * 0.5,
        t * lf.spin * 0.6 + lf.phase
      );
      dummy.scale.setScalar(lf.scale);
      dummy.updateMatrix();
      leafMesh.setMatrixAt(i, dummy.matrix);
    }
    leafMesh.instanceMatrix.needsUpdate = true;
  }

  const stats = {
    drawCalls: 19,
    meadowBladeInstances: meadowClumps.length * 4,
    wheatInstances: wheatItems.length,
    canopyCores: canopyLobes.length,
    canopyRosettes: canopyRosettes.length,
    rootCollars: trunkFlares.length,
    grassFernInstances: grassFernItems.length,
    flowerVineInstances: flowerVineItems.length,
    stoneCurbs: curbSpots.length,
    boulders: boulderSpots.length,
    interiorGlows: doorwayAuras.length,
    lanternLights: 0,
    lanternHalos: lanternHaloCount,
    fireflies: fireflyStates.length,
    smokePuffs: smokeCount,
    driftingLeaves: leafCount,
    castShadows: 0,
    suppressedCanopies,
  };

  return {
    group,
    update,
    styleCharacterRoot,
    suppressLegacyCanopies,
    stats,
  };
}
