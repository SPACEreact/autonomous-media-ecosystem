// GPU-instanced Z-up painterly ground vegetation, wildflower beds, ferns, and shrubs for Kesarganj.
// Plain script module (no import/export or closing script tags) bundled by pack.py and lookdev_server.py.

function kv_makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function kv_hash2(ix, iy, seed) {
  let h = (ix * 374761393 + iy * 668265263 + (seed | 0) * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function kv_noise2(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = kv_hash2(ix, iy, seed);
  const b = kv_hash2(ix + 1, iy, seed);
  const c = kv_hash2(ix, iy + 1, seed);
  const d = kv_hash2(ix + 1, iy + 1, seed);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

function kv_fbm2(x, y, seed) {
  return (
    kv_noise2(x, y, seed) * 0.56 +
    kv_noise2(x * 2.09 + 4.1, y * 2.09 - 2.3, seed + 37) * 0.29 +
    kv_noise2(x * 4.27 - 1.7, y * 4.27 + 6.4, seed + 91) * 0.15
  );
}

function kv_clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function kv_resolvePreset(presetOrName, envConfig) {
  if (presetOrName && typeof presetOrName === 'object') return presetOrName;
  if (typeof presetOrName === 'string' && envConfig && typeof envConfig.getPreset === 'function') {
    return envConfig.getPreset(presetOrName);
  }
  if (typeof presetOrName === 'string' && typeof KESARGANJ_QUALITY_PRESETS === 'object') {
    return KESARGANJ_QUALITY_PRESETS[presetOrName] || KESARGANJ_QUALITY_PRESETS.high;
  }
  return (envConfig && envConfig.preset) || { foliageDensity: 1.0, grassDistance: 68, treeCardLod: 1.0 };
}

function kv_buildTerrainSampler(index, buffer, turnoff) {
  const groundSet = new Set(['ground', 'bank']);
  const roadSet = new Set([
    'road',
    'gravel',
    'Town turnoff ramp',
    'Aarav ghat approach',
    'Station bridge walkway',
  ]);
  const boulderSet = new Set(['Turnoff boulders', 'Broken rocks along the far bank grade']);

  const minX = -28;
  const maxX = 174;
  const minY = -26;
  const maxY = 236;
  const cell = 3.0;
  const cols = Math.ceil((maxX - minX) / cell);
  const rows = Math.ceil((maxY - minY) / cell);
  const groundBuckets = new Array(cols * rows);
  const roadBuckets = new Array(cols * rows);

  // Flat typed arrays for compact triangle storage: [x0,y0,z0, x1,y1,z1, x2,y2,z2, nz]
  const groundTris = [];
  const roadTris = [];
  const boulders = [];
  const trunkBases = [];

  const objects = (index && Array.isArray(index.objects)) ? index.objects : [];

  function pushTriToBuckets(trisArr, buckets, ax, ay, az, bx, by, bz, cx, cy, cz) {
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nzRaw = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nzRaw) || 1;
    const nz = Math.abs(nzRaw) / len;
    if (nz < 0.2) return;

    const triIdx = trisArr.length;
    trisArr.push(ax, ay, az, bx, by, bz, cx, cy, cz, nz);

    const x0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - minX) / cell));
    const x1 = Math.min(cols - 1, Math.floor((Math.max(ax, bx, cx) - minX) / cell));
    const y0 = Math.max(0, Math.floor((Math.min(ay, by, cy) - minY) / cell));
    const y1 = Math.min(rows - 1, Math.floor((Math.max(ay, by, cy) - minY) / cell));
    for (let gy = y0; gy <= y1; gy++) {
      for (let gx = x0; gx <= x1; gx++) {
        const bi = gy * cols + gx;
        if (!buckets[bi]) buckets[bi] = [];
        buckets[bi].push(triIdx);
      }
    }
  }

  function extractComponents(obj, minVerts) {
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
      const ra = find(a);
      const rb = find(b);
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
        c = {
          minx: 1e9, miny: 1e9, minz: 1e9,
          maxx: -1e9, maxy: -1e9, maxz: -1e9,
          verts: [],
        };
        map.set(r, c);
      }
      const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
      if (x < c.minx) c.minx = x;
      if (y < c.miny) c.miny = y;
      if (z < c.minz) c.minz = z;
      if (x > c.maxx) c.maxx = x;
      if (y > c.maxy) c.maxy = y;
      if (z > c.maxz) c.maxz = z;
      c.verts.push(x, y, z);
    }
    const out = [];
    for (const c of map.values()) {
      if (c.verts.length >= minVerts * 3) out.push(c);
    }
    return out;
  }

  if (buffer) {
    for (const m of objects) {
      const isGround = groundSet.has(m.name);
      const isRoad = roadSet.has(m.name);
      if (isGround || isRoad) {
        const pos = new Float32Array(buffer, m.p, m.vc * 3);
        const idx = new Uint32Array(buffer, m.i, m.ic);
        const targetTris = isRoad ? roadTris : groundTris;
        const targetBuckets = isRoad ? roadBuckets : groundBuckets;
        for (let t = 0; t < idx.length; t += 3) {
          const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
          pushTriToBuckets(
            targetTris,
            targetBuckets,
            pos[a], pos[a + 1], pos[a + 2],
            pos[b], pos[b + 1], pos[b + 2],
            pos[c], pos[c + 1], pos[c + 2]
          );
        }
      } else if (boulderSet.has(m.name)) {
        for (const c of extractComponents(m, 6)) {
          const rx = (c.maxx - c.minx) * 0.5;
          const ry = (c.maxy - c.miny) * 0.5;
          boulders.push({
            x: (c.minx + c.maxx) * 0.5,
            y: (c.miny + c.maxy) * 0.5,
            z: c.minz,
            r: Math.max(0.28, Math.max(rx, ry)),
          });
        }
      }
    }
  }

  function queryTris(trisArr, buckets, x, y) {
    const gx = Math.floor((x - minX) / cell);
    const gy = Math.floor((y - minY) / cell);
    if (gx < 0 || gx >= cols || gy < 0 || gy >= rows) return null;
    const list = buckets[gy * cols + gx];
    if (!list || !list.length) return null;
    let bestZ = -1e9;
    let bestNz = 1.0;
    let hit = false;
    for (let k = 0; k < list.length; k++) {
      const i = list[k];
      const ax = trisArr[i], ay = trisArr[i + 1], az = trisArr[i + 2];
      const bx = trisArr[i + 3], by = trisArr[i + 4], bz = trisArr[i + 5];
      const cx = trisArr[i + 6], cy = trisArr[i + 7], cz = trisArr[i + 8];
      const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(den) < 1e-6) continue;
      const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / den;
      const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / den;
      const w = 1 - u - v;
      if (u >= -0.002 && v >= -0.002 && w >= -0.002) {
        const z = u * az + v * bz + w * cz;
        if (!hit || z > bestZ) {
          bestZ = z;
          bestNz = trisArr[i + 9];
          hit = true;
        }
      }
    }
    return hit ? { z: bestZ, nz: bestNz } : null;
  }

  // Extract ground-touching tree trunks (flag===4) for fern/ivy/shade clustering
  if (buffer) {
    const seenTrunk = new Set();
    for (const m of objects) {
      if (m.flag !== 4) continue;
      for (const c of extractComponents(m, 8)) {
        const h = c.maxz - c.minz;
        const w = Math.max(c.maxx - c.minx, c.maxy - c.miny);
        if (h < 2.2 || w < 0.42 || w > 8.0) continue;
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
        const g = queryTris(groundTris, groundBuckets, bx, by);
        if (!g || Math.abs(c.minz - g.z) > 0.95) continue;
        const key = `${Math.round(bx)}:${Math.round(by)}`;
        if (seenTrunk.has(key)) continue;
        seenTrunk.add(key);
        let rSum = 0;
        for (let k = 0; k < c.verts.length; k += 3) {
          if (c.verts[k + 2] <= zCut) {
            rSum += Math.hypot(c.verts[k] - bx, c.verts[k + 1] - by);
          }
        }
        trunkBases.push({
          x: bx,
          y: by,
          z: g.z,
          r: kv_clamp(rSum / bn, 0.28, 1.45),
        });
      }
    }
  }

  // Turnoff RGBA texture CPU lookup
  const hasTurnoff = Boolean(
    turnoff &&
      turnoff.texture &&
      turnoff.texture.image &&
      turnoff.texture.image.data &&
      turnoff.bounds
  );
  const tData = hasTurnoff ? turnoff.texture.image.data : null;
  const tW = hasTurnoff ? (turnoff.texture.image.width || 300) : 0;
  const tH = hasTurnoff ? (turnoff.texture.image.height || 420) : 0;
  const tOx = hasTurnoff ? turnoff.bounds.x : 16;
  const tOy = hasTurnoff ? turnoff.bounds.y : 0;
  const tBw = hasTurnoff ? turnoff.bounds.z : 150;
  const tBh = hasTurnoff ? turnoff.bounds.w : 210;

  function sampleTurnoff(x, y) {
    if (!hasTurnoff) return { inBounds: false, roadDist: -4.0, elev: 0, wallDist: 3.2 };
    const u = (x - tOx) / tBw;
    const v = (y - tOy) / tBh;
    if (u < 0 || u > 1 || v < 0 || v > 1) {
      return { inBounds: false, roadDist: -6.0, elev: 0, wallDist: 3.2 };
    }
    const fx = kv_clamp(u * (tW - 1), 0, tW - 1.001);
    const fy = kv_clamp(v * (tH - 1), 0, tH - 1.001);
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const tx = fx - ix;
    const ty = fy - iy;
    const i00 = (iy * tW + ix) * 4;
    const i10 = (iy * tW + ix + 1) * 4;
    const i01 = ((iy + 1) * tW + ix) * 4;
    const i11 = ((iy + 1) * tW + ix + 1) * 4;
    const bilerp = (ch) => {
      const a = tData[i00 + ch] + (tData[i10 + ch] - tData[i00 + ch]) * tx;
      const b = tData[i01 + ch] + (tData[i11 + ch] - tData[i01 + ch]) * tx;
      return (a + (b - a) * ty) / 255;
    };
    const r = bilerp(0);
    const g = bilerp(1);
    const b = bilerp(2);
    return {
      inBounds: true,
      roadDist: (r - 0.5) * 4.0,
      elev: g * 14.0,
      wallDist: b * 3.2,
    };
  }

  // Oriented house bounding boxes to prevent placing grass inside house interiors
  const houseBoxes = ((index && Array.isArray(index.houses)) ? index.houses : []).map((h) => {
    const ang = Number(h.angle) || 0;
    return {
      x: h.pose[0],
      y: h.pose[1],
      z: h.pose[2],
      hw: (h.width || 4.0) * 0.5 + 0.25,
      hd: (h.depth || 4.0) * 0.5 + 0.25,
      cos: Math.cos(-ang),
      sin: Math.sin(-ang),
      profile: h.profile || '',
      front: h.front || 1,
      angle: ang,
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

  // Spatial hash for fast O(1) nearest-boulder and nearest-trunk queries
  const nearCell = 6.0;
  const nearCols = Math.ceil((maxX - minX) / nearCell);
  const nearRows = Math.ceil((maxY - minY) / nearCell);
  const boulderGrid = new Array(nearCols * nearRows);
  const trunkGrid = new Array(nearCols * nearRows);

  function insertIntoGrid(grid, item) {
    const gx = Math.floor((item.x - minX) / nearCell);
    const gy = Math.floor((item.y - minY) / nearCell);
    if (gx < 0 || gx >= nearCols || gy < 0 || gy >= nearRows) return;
    const bi = gy * nearCols + gx;
    if (!grid[bi]) grid[bi] = [];
    grid[bi].push(item);
  }

  for (let i = 0; i < boulders.length; i++) insertIntoGrid(boulderGrid, boulders[i]);
  for (let i = 0; i < trunkBases.length; i++) insertIntoGrid(trunkGrid, trunkBases[i]);

  function queryNearestDist(grid, x, y) {
    const gx = Math.floor((x - minX) / nearCell);
    const gy = Math.floor((y - minY) / nearCell);
    let best = 99;
    for (let dy = -1; dy <= 1; dy++) {
      const ry = gy + dy;
      if (ry < 0 || ry >= nearRows) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const rx = gx + dx;
        if (rx < 0 || rx >= nearCols) continue;
        const list = grid[ry * nearCols + rx];
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          const d = Math.hypot(x - item.x, y - item.y) - item.r;
          if (d < best) best = d;
        }
      }
    }
    return best;
  }

  function nearestBoulderDist(x, y) {
    return queryNearestDist(boulderGrid, x, y);
  }

  function nearestTrunkDist(x, y) {
    return queryNearestDist(trunkGrid, x, y);
  }

  function samplePoint(x, y) {
    if (insideHouse(x, y)) return null;
    const g = queryTris(groundTris, groundBuckets, x, y);
    if (!g) return null;
    if (g.z <= 0.28 || g.nz < 0.60) return null;
    const rd = queryTris(roadTris, roadBuckets, x, y);
    const onRoadMesh = Boolean(rd && rd.z >= g.z - 0.14);
    const to = sampleTurnoff(x, y);
    if (onRoadMesh && to.roadDist > -0.22) return null;
    return {
      x,
      y,
      z: g.z,
      nz: g.nz,
      roadDist: to.roadDist,
      wallDist: to.wallDist,
      inTurnoffBounds: to.inBounds,
      boulderDist: nearestBoulderDist(x, y),
      trunkDist: nearestTrunkDist(x, y),
    };
  }

  return {
    samplePoint,
    sampleTurnoff,
    boulders,
    trunkBases,
    houseBoxes,
    insideHouse,
  };
}

// Curved multi-segment 3D grass-blade tuft geometry (Z-up, anchored at z=0)
function kv_buildGrassTuftGeometry() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const sways = [];
  const indices = [];

  // 6 radially splayed curved blades (3 segments each = 7 verts, 5 tris per blade -> 30 tris)
  const bladeConfigs = [
    { angle: 0.0, offset: 0.02, lean: 0.18, h: 1.00, w: 0.19 },
    { angle: 1.08, offset: 0.04, lean: 0.24, h: 0.88, w: 0.17 },
    { angle: 2.15, offset: 0.03, lean: 0.21, h: 0.94, w: 0.18 },
    { angle: 3.22, offset: 0.05, lean: 0.27, h: 0.82, w: 0.17 },
    { angle: 4.30, offset: 0.03, lean: 0.22, h: 0.96, w: 0.18 },
    { angle: 5.34, offset: 0.04, lean: 0.25, h: 0.85, w: 0.16 },
  ];

  const segs = 3;
  for (let b = 0; b < bladeConfigs.length; b++) {
    const cfg = bladeConfigs[b];
    const cx = Math.cos(cfg.angle);
    const cy = Math.sin(cfg.angle);
    const px = -cy;
    const py = cx;
    const baseIdx = positions.length / 3;

    for (let s = 0; s < segs; s++) {
      const t = s / segs;
      const arch = t * t * cfg.lean;
      const halfW = cfg.w * (1.0 - t * 0.52);
      const z = t * cfg.h;
      const r = cfg.offset + arch;
      const midX = cx * r;
      const midY = cy * r;

      const nx = cx * 0.45;
      const ny = cy * 0.45;
      const nz = 0.89;

      positions.push(midX - px * halfW, midY - py * halfW, z);
      normals.push(nx, ny, nz);
      uvs.push(0.08 + t * 0.06, t);
      sways.push(t);

      positions.push(midX + px * halfW, midY + py * halfW, z);
      normals.push(nx, ny, nz);
      uvs.push(0.92 - t * 0.06, t);
      sways.push(t);
    }

    // Tip vertex
    const tipR = cfg.offset + cfg.lean * 1.15;
    positions.push(cx * tipR, cy * tipR, cfg.h);
    normals.push(cx * 0.35, cy * 0.35, 0.93);
    uvs.push(0.5, 1.0);
    sways.push(1.0);

    for (let s = 0; s < segs - 1; s++) {
      const r0 = baseIdx + s * 2;
      const r1 = r0 + 2;
      indices.push(r0, r0 + 1, r1 + 1, r0, r1 + 1, r1);
    }
    const topRow = baseIdx + (segs - 1) * 2;
    const tipIdx = baseIdx + segs * 2;
    indices.push(topRow, topRow + 1, tipIdx);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aSway', new THREE.Float32BufferAttribute(sways, 1));
  geo.setIndex(indices);
  return geo;
}

// 3-plane star / crossed angled foliage card geometry (60 deg apart + outward tilt + top-view rosette)
function kv_buildStarCardGeometry(outTiltRad = 0.19, includeTopRosette = true) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const sways = [];
  const indices = [];

  const planes = 3;
  for (let i = 0; i < planes; i++) {
    const yaw = (i / planes) * Math.PI;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    // Perpendicular outward tilt direction
    const tx = -sy * Math.sin(outTiltRad);
    const ty = cy * Math.sin(outTiltRad);
    const tz = Math.cos(outTiltRad);

    const hw = 0.5;
    const b0 = positions.length / 3;
    const nx = -sy * 0.55;
    const ny = cy * 0.55;
    const nz = 0.835;

    // Bottom left, bottom right, top right, top left (anchored at z=-0.03)
    positions.push(-cy * hw, -sy * hw, -0.03);
    normals.push(nx, ny, nz);
    uvs.push(0.0, 0.0);
    sways.push(0.0);

    positions.push(cy * hw, sy * hw, -0.03);
    normals.push(nx, ny, nz);
    uvs.push(1.0, 0.0);
    sways.push(0.0);

    positions.push(cy * hw + tx, sy * hw + ty, tz);
    normals.push(nx, ny, nz);
    uvs.push(1.0, 1.0);
    sways.push(1.0);

    positions.push(-cy * hw + tx, -sy * hw + ty, tz);
    normals.push(nx, ny, nz);
    uvs.push(0.0, 1.0);
    sways.push(1.0);

    indices.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
  }

  if (includeTopRosette) {
    // Low tilted cup plane so overhead angles still read as lush clustered foliage
    const b0 = positions.length / 3;
    const r = 0.42;
    positions.push(-r, -r, 0.14);
    normals.push(0, 0, 1);
    uvs.push(0.05, 0.05);
    sways.push(0.28);

    positions.push(r, -r, 0.22);
    normals.push(0, 0, 1);
    uvs.push(0.95, 0.05);
    sways.push(0.32);

    positions.push(r, r, 0.34);
    normals.push(0, 0, 1);
    uvs.push(0.95, 0.95);
    sways.push(0.45);

    positions.push(-r, r, 0.26);
    normals.push(0, 0, 1);
    uvs.push(0.05, 0.95);
    sways.push(0.38);

    indices.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aSway', new THREE.Float32BufferAttribute(sways, 1));
  geo.setIndex(indices);
  return geo;
}

// 3-plane arched splayed frond geometry for woodland ferns, broad-leaf weeds, and clover
function kv_buildFernRosetteGeometry() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const sways = [];
  const indices = [];

  const fronds = 3;
  for (let i = 0; i < fronds; i++) {
    const yaw = (i / fronds) * Math.PI * 2 + 0.22;
    const cx = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const px = -sy;
    const py = cx;
    const b0 = positions.length / 3;

    // 3 cross-rows along arched frond from center root outward
    const steps = [
      { r: 0.02, z: 0.0, w: 0.34, v: 0.0, sway: 0.0 },
      { r: 0.34, z: 0.36, w: 0.44, v: 0.5, sway: 0.45 },
      { r: 0.68, z: 0.26, w: 0.36, v: 1.0, sway: 1.0 },
    ];
    for (let s = 0; s < steps.length; s++) {
      const st = steps[s];
      const mx = cx * st.r;
      const my = sy * st.r;
      const nx = cx * 0.28;
      const ny = sy * 0.28;
      const nz = 0.96;

      positions.push(mx - px * st.w, my - py * st.w, st.z);
      normals.push(nx, ny, nz);
      uvs.push(0.04, st.v);
      sways.push(st.sway);

      positions.push(mx + px * st.w, my + py * st.w, st.z);
      normals.push(nx, ny, nz);
      uvs.push(0.96, st.v);
      sways.push(st.sway);
    }
    indices.push(b0, b0 + 1, b0 + 3, b0, b0 + 3, b0 + 2);
    indices.push(b0 + 2, b0 + 3, b0 + 5, b0 + 2, b0 + 5, b0 + 4);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aSway', new THREE.Float32BufferAttribute(sways, 1));
  geo.setIndex(indices);
  return geo;
}

function kv_makeFoliageMaterial(atlases, wind, envConfig, opts = {}) {
  const mapTex = atlases && atlases.foliageAtlas ? atlases.foliageAtlas.map : null;
  const alphaCutoff = opts.alphaTest || (envConfig && envConfig.vegetation ? envConfig.vegetation.alphaTest : 0.40);
  const sssStrength = (envConfig && envConfig.painterly ? envConfig.painterly.sssStrength : 0.60) * (opts.sssScale || 1.0);

  const camPosU = { value: new THREE.Vector3(52, 174, 7.8) };
  const maxDistU = { value: opts.maxDist || 68.0 };
  const sunDirU = { value: new THREE.Vector3(-0.62, -0.46, 0.63).normalize() };
  const sunLightU = { value: 1.05 };
  const sssU = { value: sssStrength };

  const mat = new THREE.MeshStandardMaterial({
    map: mapTex,
    alphaTest: alphaCutoff,
    roughness: opts.roughness || 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
    vertexColors: false,
  });

  const cacheTag = opts.cacheKey || 'kv-foliage-v1';
  mat.customProgramCacheKey = () => cacheTag;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCamPos = camPosU;
    shader.uniforms.uMaxDist = maxDistU;
    shader.uniforms.uSunDir = sunDirU;
    shader.uniforms.uSunLightScale = sunLightU;
    shader.uniforms.uSssStrength = sssU;

    // IMPORTANT: Call injectGlobalWind FIRST so its #include <begin_vertex> block is inserted
    // below our begin_vertex declaration block (ensuring kv_distFade is declared before wind uses it).
    if (typeof injectGlobalWind === 'function') {
      injectGlobalWind(shader, {
        controller: wind,
        instanced: true,
        heightAttr: 'aSway',
        phaseAttr: 'aPhase',
        strength: opts.windStrength ?? 0.34,
        stiffness: opts.windStiffness ?? 0.38,
        flutter: opts.windFlutter ?? 0.36,
        bendZFactor: 0.22,
      });

      // Align world-space wind vector back into rotated instance-local space via orthogonal instance columns
      shader.vertexShader = shader.vertexShader.replace(
        'transformed += kw_computeWindOffset(transformed, kw_worldPt, kw_objOrigin, kw_hRaw, kw_phase);',
        `vec3 kw_wOff = kw_computeWindOffset(transformed, kw_worldPt, kw_objOrigin, kw_hRaw, kw_phase);
        vec3 kw_c0 = instanceMatrix[0].xyz;
        vec3 kw_c1 = instanceMatrix[1].xyz;
        vec3 kw_c2 = instanceMatrix[2].xyz;
        transformed += vec3(
          dot(kw_wOff, kw_c0) / max(dot(kw_c0, kw_c0), 0.0001),
          dot(kw_wOff, kw_c1) / max(dot(kw_c1, kw_c1), 0.0001),
          dot(kw_wOff, kw_c2) / max(dot(kw_c2, kw_c2), 0.0001)
        ) * step(0.005, kv_distFade);`
      );
    }

    shader.vertexShader = `
      attribute vec4 aUvRect;
      varying vec2 vAtlasUv;
      varying float vSwayMask;
      varying float vInstVar;
      varying vec3 vVegWorldPos;
      varying vec3 vVegWorldNormal;
      uniform vec3 uCamPos;
      uniform float uMaxDist;
    ` + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vAtlasUv = aUvRect.xy + uv * aUvRect.zw;
      vSwayMask = clamp(aSway, 0.0, 1.0);
      vec3 kv_origin = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      float kv_distXY = length(kv_origin.xy - uCamPos.xy);
      float kv_distFade = 1.0 - smoothstep(uMaxDist * 0.72, max(uMaxDist, 1.0), kv_distXY);
      vInstVar = fract(sin(dot(kv_origin.xy, vec2(12.9898, 78.233)) + kv_origin.z * 0.41) * 43758.5453);
      transformed *= kv_distFade;`
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vVegWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
      vec3 kv_nRaw = mat3(instanceMatrix) * objectNormal;
      float kv_nLen = dot(kv_nRaw, kv_nRaw);
      vVegWorldNormal = kv_nLen > 0.00001 ? (mat3(modelMatrix) * (kv_nRaw * inversesqrt(kv_nLen))) : vec3(0.0, 0.0, 1.0);`
    );

    const rootAoMin = (opts.rootAoMin ?? 0.66).toFixed(2);
    const sssTint = opts.sssTint || [1.05, 1.12, 0.44];

    shader.fragmentShader = `
      varying vec2 vAtlasUv;
      varying float vSwayMask;
      varying float vInstVar;
      varying vec3 vVegWorldPos;
      varying vec3 vVegWorldNormal;
      uniform vec3 uSunDir;
      uniform float uSunLightScale;
      uniform float uSssStrength;
    ` + shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D(map, vAtlasUv);
        diffuseColor *= sampledDiffuseColor;
      #endif
      float kv_rootAo = mix(${rootAoMin}, 1.08, vSwayMask);
      vec3 kv_pigmentShift = mix(vec3(0.90, 0.96, 0.94), vec3(1.10, 1.05, 0.88), vInstVar);
      diffuseColor.rgb *= kv_rootAo * kv_pigmentShift;`
    ).replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      {
        vec3 kv_vVec = cameraPosition - vVegWorldPos;
        float kv_vLen2 = dot(kv_vVec, kv_vVec);
        vec3 kv_viewDir = kv_vLen2 > 0.00001 ? kv_vVec * inversesqrt(kv_vLen2) : vec3(0.0, 0.0, 1.0);
        float kv_sLen2 = dot(uSunDir, uSunDir);
        vec3 kv_sunD = kv_sLen2 > 0.00001 ? uSunDir * inversesqrt(kv_sLen2) : vec3(0.0, 0.0, 1.0);
        float kv_back = pow(max(clamp(dot(kv_viewDir, -kv_sunD), 0.0, 1.0), 0.0001), 2.8) * step(0.005, clamp(dot(kv_viewDir, -kv_sunD), 0.0, 1.0));
        float kv_nLen2 = dot(vVegWorldNormal, vVegWorldNormal);
        vec3 kv_n = (kv_nLen2 > 0.00001 ? vVegWorldNormal * inversesqrt(kv_nLen2) : vec3(0.0, 0.0, 1.0)) * (gl_FrontFacing ? 1.0 : -1.0);
        float kv_ndl = dot(kv_n, kv_sunD);
        float kv_wrap = clamp((kv_ndl + 0.55) / 1.55, 0.0, 1.0);
        float kv_thin = 0.45 + 0.55 * vSwayMask;
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(${sssTint.join(',')}) * (kv_back * 0.92 * kv_thin + kv_wrap * 0.24) * uSssStrength * uSunLightScale;
      }`
    );
  };

  return {
    material: mat,
    uniforms: { camPosU, maxDistU, sunDirU, sunLightU, sssU },
  };
}

function kv_createInstancedBatch(name, geometry, materialObj, items, atlases, seedOffset) {
  const count = items.length;
  const mesh = new THREE.InstancedMesh(geometry, materialObj.material, Math.max(1, count));
  mesh.name = name;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.userData.noNormalInk = true;

  const uvRects = new Float32Array(Math.max(1, count) * 4);
  const phases = new Float32Array(Math.max(1, count));
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const it = items[i];
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(it.rx || 0, it.ry || 0, it.yaw || 0);
    dummy.scale.set(it.sx, it.sy, it.sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);

    if (it.tint) {
      color.setHex(it.tint, THREE.SRGBColorSpace);
    } else {
      color.setRGB(1, 1, 1);
    }
    mesh.setColorAt(i, color);

    const tile = atlases && typeof atlases.getFoliageTileUV === 'function'
      ? atlases.getFoliageTileUV(it.tileId)
      : { uMin: 0, vMin: 0, uMax: 0.25, vMax: 0.25 };
    uvRects[i * 4] = tile.uMin;
    uvRects[i * 4 + 1] = tile.vMin;
    uvRects[i * 4 + 2] = tile.uMax - tile.uMin;
    uvRects[i * 4 + 3] = tile.vMax - tile.vMin;
    phases[i] = it.phase !== undefined ? it.phase : ((i * 0.6180339887 + seedOffset) % 1);
  }

  geometry.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(uvRects, 4));
  geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.count = count;

  return { mesh, maxCount: count, materialObj };
}

function buildVegetationSystem(scene, index, buffer, turnoff, atlases, wind, envConfig) {
  const group = new THREE.Group();
  group.name = 'kesarganj-vegetation';

  const sampler = kv_buildTerrainSampler(index, buffer, turnoff);
  const rng = kv_makeRng(20261202);

  const grassItems = [];
  const flowerItems = [];
  const fernItems = [];
  const shrubItems = [];

  function pushUniqueClustered(dest, cap, pt, item) {
    if (dest.length >= cap) return;
    dest.push({
      x: pt.x,
      y: pt.y,
      z: pt.z - 0.015,
      ...item,
    });
  }

  // 1. HERO WILDFLOWER GARDEN BEDS along pink cottage curbing & blue house front (target_reference.jpg)
  // Pink cottage (tile-cottage) is at [46, 165], front faces lane (~east, x=48.1..51.6, y=162.2..168.4)
  // Blue house (blue-balcony) is at [48, 157], front faces lane (~east, x=50.2..52.8, y=154.0..160.2)
  const heroBeds = [
    // Pink cottage front curbing bed (tall purple spikes in back, white daisies + marigolds + yellow in front)
    { x0: 48.2, x1: 51.6, y0: 162.3, y1: 168.6, density: 260, hasPurpleSpikes: true, hasBougainvillea: true },
    // Blue house courtyard & veranda curbing
    { x0: 50.1, x1: 52.8, y0: 154.0, y1: 160.2, density: 150, hasPurpleSpikes: true, hasBougainvillea: true },
    // Right foreground fence & grassy verge opposite turnoff lane
    { x0: 47.0, x1: 53.4, y0: 168.6, y1: 175.8, density: 130, hasPurpleSpikes: true, hasBougainvillea: false, isLeftVerge: false },
    // Left foreground grassy verge, mossy boulders & pasture fence across the lane (56.5..64.5, 156..171.5)
    { x0: 56.5, x1: 64.5, y0: 156.0, y1: 171.5, density: 220, hasPurpleSpikes: false, hasBougainvillea: false, isLeftVerge: true },
  ];

  for (const bed of heroBeds) {
    for (let k = 0; k < bed.density; k++) {
      const px = bed.x0 + rng() * (bed.x1 - bed.x0);
      const py = bed.y0 + rng() * (bed.y1 - bed.y0);
      const pt = sampler.samplePoint(px, py);
      if (!pt) continue;
      if (pt.roadDist > -0.18) continue;

      const nearCurb = pt.wallDist < 1.55;
      const rRoll = rng();
      if (bed.isLeftVerge) {
        // Left-verge wildflower drift around boulders & pasture fence (pink/magenta, white daisies, soft yellow)
        if (rRoll < 0.36) {
          pushUniqueClustered(flowerItems, 1650, pt, {
            tileId: 'small_wildflowers',
            sx: 0.36 + rng() * 0.22,
            sy: 0.36 + rng() * 0.22,
            sz: 0.34 + rng() * 0.20,
            yaw: rng() * Math.PI * 2,
            tint: rng() > 0.35 ? 0xffd2e6 : 0xf4c2ec,
          });
        } else if (rRoll < 0.68) {
          pushUniqueClustered(flowerItems, 1650, pt, {
            tileId: 'white_daisies',
            sx: 0.32 + rng() * 0.20,
            sy: 0.32 + rng() * 0.20,
            sz: 0.32 + rng() * 0.18,
            yaw: rng() * Math.PI * 2,
            tint: 0xfffdf8,
          });
        } else if (rRoll < 0.84) {
          pushUniqueClustered(flowerItems, 1650, pt, {
            tileId: 'purple_village_flowers',
            sx: 0.34 + rng() * 0.18,
            sy: 0.34 + rng() * 0.18,
            sz: 0.42 + rng() * 0.22,
            yaw: rng() * Math.PI * 2,
            tint: 0xf6d8f8,
          });
        } else {
          pushUniqueClustered(flowerItems, 1650, pt, {
            tileId: 'yellow_wildflowers',
            sx: 0.30 + rng() * 0.18,
            sy: 0.30 + rng() * 0.18,
            sz: 0.30 + rng() * 0.18,
            yaw: rng() * Math.PI * 2,
            tint: 0xfff6d2,
          });
        }
      } else if (bed.hasPurpleSpikes && nearCurb && rRoll < 0.34) {
        // Tall lavender-purple flower spikes near cottage wall/curb
        pushUniqueClustered(flowerItems, 1650, pt, {
          tileId: 'purple_village_flowers',
          sx: 0.42 + rng() * 0.24,
          sy: 0.42 + rng() * 0.24,
          sz: 0.62 + rng() * 0.34,
          yaw: rng() * Math.PI * 2,
          tint: rng() > 0.45 ? 0xf2e8ff : 0xe4d6ff,
        });
      } else if (rRoll < 0.58) {
        // White daisies
        pushUniqueClustered(flowerItems, 1650, pt, {
          tileId: 'white_daisies',
          sx: 0.36 + rng() * 0.22,
          sy: 0.36 + rng() * 0.22,
          sz: 0.36 + rng() * 0.22,
          yaw: rng() * Math.PI * 2,
          tint: 0xfffdf8,
        });
      } else if (rRoll < 0.78) {
        // Orange marigolds & yellow wildflowers
        const isMarigold = rng() > 0.45;
        pushUniqueClustered(flowerItems, 1650, pt, {
          tileId: isMarigold ? 'orange_marigolds' : 'yellow_wildflowers',
          sx: 0.36 + rng() * 0.20,
          sy: 0.36 + rng() * 0.20,
          sz: 0.38 + rng() * 0.22,
          yaw: rng() * Math.PI * 2,
          tint: isMarigold ? 0xffefd6 : 0xfff8dc,
        });
      } else {
        // Mixed small meadow wildflowers
        pushUniqueClustered(flowerItems, 1650, pt, {
          tileId: 'small_wildflowers',
          sx: 0.34 + rng() * 0.20,
          sy: 0.34 + rng() * 0.20,
          sz: 0.32 + rng() * 0.20,
          yaw: rng() * Math.PI * 2,
          tint: rng() > 0.5 ? 0xffeef6 : 0xfaf6e8,
        });
      }

      // Lush framing grass & broad-leaf foliage under the garden bed
      if (rng() < 0.68) {
        pushUniqueClustered(grassItems, 3600, pt, {
          tileId: rng() > 0.35 ? 'wild_grass_tuft' : 'tall_wild_grass',
          sx: 0.32 + rng() * 0.22,
          sy: 0.32 + rng() * 0.22,
          sz: 0.28 + rng() * 0.22,
          yaw: rng() * Math.PI * 2,
          tint: rng() > 0.4 ? 0xd9ea9a : 0xc2dc82,
        });
      }
      if (nearCurb && rng() < 0.25) {
        pushUniqueClustered(fernItems, 1100, pt, {
          tileId: rng() > 0.5 ? 'woodland_fern' : 'broad_leaf_weed',
          sx: 0.38 + rng() * 0.20,
          sy: 0.38 + rng() * 0.20,
          sz: 0.34 + rng() * 0.18,
          yaw: rng() * Math.PI * 2,
          tint: 0xd6e8a4,
        });
      }
    }
  }

  // Cascading bougainvillea sprays over pink cottage arch & village walls
  const bougainvilleaSpots = [
    [48.2, 166.1, 7.65, 0.55],
    [48.3, 165.4, 7.45, 0.50],
    [48.1, 166.8, 7.35, 0.48],
    [48.4, 164.6, 6.75, 0.46],
    [48.6, 163.8, 6.40, 0.46],
    [50.6, 157.5, 7.55, 0.50],
    [50.4, 156.5, 7.20, 0.46],
    [50.5, 158.4, 7.15, 0.45],
  ];
  for (const [bx, by, bz, sc] of bougainvilleaSpots) {
    for (let k = 0; k < 5; k++) {
      shrubItems.push({
        x: bx + (rng() - 0.5) * 0.55,
        y: by + (rng() - 0.5) * 0.65,
        z: bz + (rng() - 0.5) * 0.55,
        tileId: 'magenta_bougainvillea',
        sx: sc * (0.85 + rng() * 0.45),
        sy: sc * (0.85 + rng() * 0.45),
        sz: sc * (0.85 + rng() * 0.45),
        yaw: rng() * Math.PI * 2,
        rx: (rng() - 0.5) * 0.3,
        ry: (rng() - 0.5) * 0.3,
        tint: rng() > 0.4 ? 0xffe6f2 : 0xf7cce4,
      });
    }
  }

  // 2. CLUSTERED VILLAGE ROAD-VERGE, HOUSE-BASE & MEADOW VEGETATION (x in [18..156], y in [8..204])
  // Uses FBM patch fields so grass & flowers form natural organic drifts instead of uniform noise!
  const candidateSteps = 22000;
  for (let i = 0; i < candidateSteps; i++) {
    // Bias 65% of samples into core village corridor, 35% into outer banks & pastures
    const inCore = i < candidateSteps * 0.65;
    const px = inCore ? (28 + rng() * 108) : (18 + rng() * 140);
    const py = inCore ? (46 + rng() * 144) : (8 + rng() * 196);

    const pt = sampler.samplePoint(px, py);
    if (!pt) continue;

    // Clustered density mask via multi-octave FBM
    const patchFbm = kv_fbm2(px * 0.14, py * 0.14, 101);
    const flowerCluster = kv_fbm2(px * 0.24 + 17.3, py * 0.24 - 9.1, 307);
    const inRoadVerge = pt.inTurnoffBounds && pt.roadDist <= -0.25 && pt.roadDist >= -3.8;
    const nearWall = pt.inTurnoffBounds && pt.wallDist <= 1.8;
    const nearBoulder = pt.boulderDist <= 1.4;
    const nearTree = pt.trunkDist <= 2.4;
    const nearShore = pt.z >= 0.30 && pt.z <= 1.15 && px >= 62 && px <= 135 && py >= 20 && py <= 115;

    // Reject bare low-patch interior areas unless near road verge, boulder, tree, wall, or shore
    const keepProb = inRoadVerge
      ? 0.52 + 0.35 * patchFbm
      : nearWall || nearBoulder
        ? 0.65
        : nearTree
          ? 0.45
          : nearShore
            ? 0.50
            : patchFbm > 0.54
              ? (patchFbm - 0.54) * 1.45
              : 0.0;

    if (rng() > keepProb) continue;

    // Shore reeds near riverbanks
    if (nearShore && rng() < 0.48 && grassItems.length < 3600) {
      pushUniqueClustered(grassItems, 3600, pt, {
        tileId: rng() > 0.35 ? 'riverside_reeds' : 'tall_wild_grass',
        sx: 0.44 + rng() * 0.28,
        sy: 0.44 + rng() * 0.28,
        sz: 0.58 + rng() * 0.42,
        yaw: rng() * Math.PI * 2,
        tint: 0xd8e8a4,
      });
      continue;
    }

    // Ferns, broad-leaf weeds, clover, and fallen leaves near tree roots, boulders, and damp walls
    const inGhatSteps = px >= 62 && px <= 83 && py >= 45 && py <= 67;
    if ((nearTree || nearWall || nearBoulder) && rng() < (inGhatSteps ? 0.24 : 0.42) && fernItems.length < 1100) {
      const ghatScale = inGhatSteps ? 0.58 : 1.0;
      const roll = rng();
      if (nearTree && roll < 0.34) {
        pushUniqueClustered(fernItems, 1100, pt, {
          tileId: 'fallen_leaves_twigs',
          sx: (0.48 + rng() * 0.30) * ghatScale,
          sy: (0.48 + rng() * 0.30) * ghatScale,
          sz: (0.16 + rng() * 0.10) * ghatScale,
          yaw: rng() * Math.PI * 2,
          tint: 0xf4deb4,
        });
      } else if (roll < 0.64) {
        if (!inGhatSteps || pt.z >= 1.95 || pt.roadDist <= -1.4) {
          pushUniqueClustered(fernItems, 1100, pt, {
            tileId: 'woodland_fern',
            sx: (0.40 + rng() * 0.24) * ghatScale,
            sy: (0.40 + rng() * 0.24) * ghatScale,
            sz: (0.34 + rng() * 0.20) * ghatScale,
            yaw: rng() * Math.PI * 2,
            tint: rng() > 0.5 ? 0xcbe296 : 0xb2d27d,
          });
        }
      } else if (roll < 0.85) {
        if (!inGhatSteps) {
          pushUniqueClustered(fernItems, 1100, pt, {
            tileId: 'broad_leaf_weed',
            sx: 0.32 + rng() * 0.18,
            sy: 0.32 + rng() * 0.18,
            sz: 0.28 + rng() * 0.16,
            yaw: rng() * Math.PI * 2,
            tint: 0xd0e49e,
          });
        } else if (flowerItems.length < 1650) {
          pushUniqueClustered(flowerItems, 1650, pt, {
            tileId: rng() > 0.45 ? 'white_daisies' : 'small_wildflowers',
            sx: 0.24 + rng() * 0.12,
            sy: 0.24 + rng() * 0.12,
            sz: 0.22 + rng() * 0.12,
            yaw: rng() * Math.PI * 2,
            tint: 0xfffdf6,
          });
        }
      } else {
        pushUniqueClustered(fernItems, 1100, pt, {
          tileId: 'clover_ground_cover',
          sx: (0.42 + rng() * 0.22) * ghatScale,
          sy: (0.42 + rng() * 0.22) * ghatScale,
          sz: (0.20 + rng() * 0.10) * ghatScale,
          yaw: rng() * Math.PI * 2,
          tint: 0xcbe296,
        });
      }
    }

    // Clustered wildflower pockets along road verges, house bases, and boulders
    if (
      (nearWall || nearBoulder || (inRoadVerge && flowerCluster > 0.56) || flowerCluster > 0.64) &&
      rng() < (nearWall ? 0.46 : 0.32) &&
      flowerItems.length < 1650
    ) {
      const fSeed = kv_noise2(px * 0.19, py * 0.19, 613);
      let tileId = 'white_daisies';
      let zMult = 1.0;
      let tint = 0xfffef8;
      if (nearWall && fSeed > 0.66) {
        tileId = 'purple_village_flowers';
        zMult = 1.48;
        tint = 0xefe3ff;
      } else if (nearWall && fSeed > 0.44) {
        tileId = 'orange_marigolds';
        zMult = 1.05;
        tint = 0xffe8cc;
      } else if (fSeed < 0.26) {
        tileId = 'yellow_wildflowers';
        tint = 0xfff5d4;
      } else if (fSeed < 0.52) {
        tileId = 'small_wildflowers';
        tint = 0xffeaf2;
      }
      const baseSc = 0.32 + rng() * 0.22;
      pushUniqueClustered(flowerItems, 1650, pt, {
        tileId,
        sx: baseSc,
        sy: baseSc,
        sz: baseSc * zMult,
        yaw: rng() * Math.PI * 2,
        tint,
      });
    }

    // Road-verge & meadow grass tufts (with warm sunlit golden tips & occasional dry straw)
    if (grassItems.length < 3600) {
      const gSeed = rng();
      const nearEdge = inRoadVerge && pt.roadDist > -0.75;
      const tileId = nearEdge && gSeed < 0.22
        ? 'dry_straw_debris'
        : gSeed < 0.72
          ? 'wild_grass_tuft'
          : 'tall_wild_grass';
      const sc = nearEdge ? 0.26 + rng() * 0.16 : 0.34 + rng() * 0.24;
      const hSc = tileId === 'tall_wild_grass' ? sc * (1.15 + rng() * 0.35) : sc * (0.85 + rng() * 0.35);
      pushUniqueClustered(grassItems, 3600, pt, {
        tileId,
        sx: sc,
        sy: sc,
        sz: hSc,
        yaw: rng() * Math.PI * 2,
        tint: patchFbm > 0.58 ? 0xe5ef9e : 0xc6de86,
      });
    }
  }

  // 3. SHRUBS, BOUGAINVILLEA & IVY ACCENTS around boulders, walls, and tree bases
  for (let i = 0; i < sampler.trunkBases.length && shrubItems.length < 320; i++) {
    const tr = sampler.trunkBases[i];
    if (rng() > 0.58) continue;
    const count = 1 + (rng() > 0.5 ? 1 : 0);
    for (let k = 0; k < count && shrubItems.length < 320; k++) {
      const ang = rng() * Math.PI * 2;
      const r = tr.r * 0.92;
      shrubItems.push({
        x: tr.x + Math.cos(ang) * r,
        y: tr.y + Math.sin(ang) * r,
        z: tr.z + 0.15 + rng() * 0.75,
        tileId: 'ivy_cluster',
        sx: 0.42 + rng() * 0.22,
        sy: 0.42 + rng() * 0.22,
        sz: 0.58 + rng() * 0.32,
        yaw: ang,
        tint: 0xcfe498,
      });
    }
  }

  for (let i = 0; i < sampler.houseBoxes.length && shrubItems.length < 360; i++) {
    const hb = sampler.houseBoxes[i];
    if (hb.profile === 'station') continue;
    if (rng() > 0.55) continue;
    const ang = hb.angle + (rng() - 0.5) * 1.4;
    const px = hb.x + Math.cos(ang) * (hb.hw + 0.35);
    const py = hb.y + Math.sin(ang) * (hb.hd + 0.35);
    const pt = sampler.samplePoint(px, py);
    if (!pt) continue;
    shrubItems.push({
      x: pt.x,
      y: pt.y,
      z: pt.z + 0.05,
      tileId: rng() > 0.35 ? 'magenta_bougainvillea' : 'ivy_cluster',
      sx: 0.52 + rng() * 0.26,
      sy: 0.52 + rng() * 0.26,
      sz: 0.56 + rng() * 0.30,
      yaw: rng() * Math.PI * 2,
      tint: 0xffeaf4,
    });
  }

  // Deterministic interleaved shuffle inside each batch so reducing mesh.count via foliageDensity
  // keeps uniform hero+village coverage without slicing off later regions!
  function interleaveShuffle(arr, seed) {
    const sRng = kv_makeRng(seed);
    // Preserve first 180 hero items in front for priority, shuffle remainder fairly
    const head = Math.min(180, Math.floor(arr.length * 0.2));
    for (let i = arr.length - 1; i > head; i--) {
      const j = head + Math.floor(sRng() * (i - head + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
  }
  interleaveShuffle(grassItems, 1117);
  interleaveShuffle(flowerItems, 2239);
  interleaveShuffle(fernItems, 3371);
  interleaveShuffle(shrubItems, 4483);

  const initPreset = kv_resolvePreset(null, envConfig);
  const initDist = Number.isFinite(initPreset.grassDistance) ? initPreset.grassDistance : 68;

  const grassMat = kv_makeFoliageMaterial(atlases, wind, envConfig, {
    cacheKey: 'kv-grass-v1',
    maxDist: initDist,
    windStrength: 0.38,
    windStiffness: 0.32,
    windFlutter: 0.35,
    sssScale: 1.12,
    sssTint: [1.05, 1.15, 0.42],
    rootAoMin: 0.58,
  });
  const flowerMat = kv_makeFoliageMaterial(atlases, wind, envConfig, {
    cacheKey: 'kv-flower-v1',
    maxDist: initDist * 0.92,
    windStrength: 0.28,
    windStiffness: 0.42,
    windFlutter: 0.32,
    sssScale: 1.05,
    sssTint: [1.18, 0.98, 0.72],
    rootAoMin: 0.68,
  });
  const fernMat = kv_makeFoliageMaterial(atlases, wind, envConfig, {
    cacheKey: 'kv-fern-v1',
    maxDist: initDist * 0.85,
    windStrength: 0.22,
    windStiffness: 0.52,
    windFlutter: 0.26,
    sssScale: 0.95,
    sssTint: [0.95, 1.12, 0.45],
    rootAoMin: 0.62,
  });
  const shrubMat = kv_makeFoliageMaterial(atlases, wind, envConfig, {
    cacheKey: 'kv-shrub-v1',
    maxDist: initDist * 1.15,
    windStrength: 0.20,
    windStiffness: 0.58,
    windFlutter: 0.34,
    sssScale: 1.0,
    sssTint: [1.16, 0.84, 0.76],
    rootAoMin: 0.72,
  });

  const batches = [
    kv_createInstancedBatch('veg-grass-tufts', kv_buildGrassTuftGeometry(), grassMat, grassItems, atlases, 0.13),
    kv_createInstancedBatch('veg-wildflowers', kv_buildStarCardGeometry(0.18, true), flowerMat, flowerItems, atlases, 0.37),
    kv_createInstancedBatch('veg-ferns-weeds', kv_buildFernRosetteGeometry(), fernMat, fernItems, atlases, 0.61),
    kv_createInstancedBatch('veg-shrubs-vines', kv_buildStarCardGeometry(0.24, true), shrubMat, shrubItems, atlases, 0.83),
  ];

  for (const b of batches) {
    group.add(b.mesh);
  }
  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  const stats = {
    drawCalls: batches.length,
    maxInstances: batches.reduce((s, b) => s + b.maxCount, 0),
    activeInstances: batches.reduce((s, b) => s + b.mesh.count, 0),
    grassCount: grassItems.length,
    flowerCount: flowerItems.length,
    fernCount: fernItems.length,
    shrubCount: shrubItems.length,
    bouldersDetected: sampler.boulders.length,
    trunkBasesDetected: sampler.trunkBases.length,
  };

  function setQuality(presetOrName) {
    const preset = kv_resolvePreset(presetOrName, envConfig);
    const density = kv_clamp(Number.isFinite(preset.foliageDensity) ? preset.foliageDensity : 1.0, 0.15, 1.35);
    const dist = Number.isFinite(preset.grassDistance) ? preset.grassDistance : 68;
    const ratio = kv_clamp(density, 0.15, 1.0);

    let active = 0;
    const distScales = [1.0, 0.92, 0.85, 1.15];
    for (let i = 0; i < batches.length; i++) {
      const b = batches[i];
      b.mesh.count = b.maxCount === 0 ? 0 : Math.max(1, Math.min(b.maxCount, Math.round(b.maxCount * ratio)));
      b.materialObj.uniforms.maxDistU.value = dist * distScales[i];
      active += b.mesh.count;
    }
    stats.activeInstances = active;
  }

  setQuality(initPreset);

  const todSample = typeof THREE !== 'undefined' ? {
    horizon: new THREE.Color(),
    zenith: new THREE.Color(),
    fog: new THREE.Color(),
    sunColor: new THREE.Color(),
    ambientColor: new THREE.Color(),
    ambientGround: new THREE.Color(),
  } : null;

  function update(time, camPos) {
    if (camPos) {
      const cx = Array.isArray(camPos) ? camPos[0] : camPos.x;
      const cy = Array.isArray(camPos) ? camPos[1] : camPos.y;
      const cz = Array.isArray(camPos) ? camPos[2] : camPos.z;
      for (let i = 0; i < batches.length; i++) {
        batches[i].materialObj.uniforms.camPosU.value.set(cx, cy, cz);
      }
    }
    if (envConfig && typeof envConfig.sampleTod === 'function' && todSample) {
      const s = envConfig.sampleTod(envConfig.tod, todSample);
      const elev = Number.isFinite(s.sunElev) ? s.sunElev : 0.45;
      const az = Number.isFinite(s.sunAz) ? s.sunAz : 0.42;
      const sx = Math.cos(az) * Math.cos(elev);
      const sy = Math.sin(az) * Math.cos(elev);
      const sz = Math.sin(elev);
      const dayScale = kv_clamp(1.0 - (s.night || 0) * 0.85, 0.12, 1.25) *
        ((envConfig.painterly && Number.isFinite(envConfig.painterly.sunWarmth)) ? envConfig.painterly.sunWarmth : 1.05);
      const sss = (envConfig.painterly && Number.isFinite(envConfig.painterly.sssStrength))
        ? envConfig.painterly.sssStrength
        : 0.60;
      for (let i = 0; i < batches.length; i++) {
        const u = batches[i].materialObj.uniforms;
        u.sunDirU.value.set(sx, sy, sz).normalize();
        u.sunLightU.value = dayScale;
        u.sssU.value = sss;
      }
    }
  }

  return {
    group,
    update,
    setQuality,
    stats,
  };
}
