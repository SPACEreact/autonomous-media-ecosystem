// Modular batched & GPU-instanced Kesarganj storytelling props grounded to real terrain & house coordinates.
// Plain-script module (no import/export, no external fetches, no closing script tags) bundled by pack.py and lookdev_server.py.

function buildVillageProps(scene, index, buffer, turnoff, atlases, wind, envConfig) {
  const group = new THREE.Group();
  group.name = 'village-props-group';
  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  // ---------------------------------------------------------------------------
  // 1. Deterministic RNG & Spatial Ground / Walkability / Clearance Samplers
  // ---------------------------------------------------------------------------
  function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return function next() {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rng = makeRng(20260517);

  const GROUND_NAMES = new Set([
    'ground', 'bank', 'road', 'gravel',
    'Town turnoff ramp', 'Aarav ghat approach', 'Ghat shore path',
  ]);

  // Build coarse 2D triangle spatial hash from mesh.bin for exact Z grounding
  const GRID_OX = 10;
  const GRID_OY = 0;
  const GRID_STEP = 2.0;
  const GRID_W = 80;
  const GRID_H = 106;
  const groundCells = new Array(GRID_W * GRID_H);
  const groundTris = []; // flat [ax,ay,az, bx,by,bz, cx,cy,cz, ...]

  if (index && Array.isArray(index.objects) && buffer && buffer.byteLength > 0) {
    for (const m of index.objects) {
      if (!GROUND_NAMES.has(m.name)) continue;
      if (!Number.isFinite(m.p) || !Number.isFinite(m.i) || !m.vc || !m.ic) continue;
      if (m.p + m.vc * 12 > buffer.byteLength || m.i + m.ic * 4 > buffer.byteLength) continue;
      const pos = new Float32Array(buffer, m.p, m.vc * 3);
      const tri = new Uint32Array(buffer, m.i, m.ic);
      for (let t = 0; t < tri.length; t += 3) {
        const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3;
        const ax = pos[a], ay = pos[a + 1], az = pos[a + 2];
        const bx = pos[b], by = pos[b + 1], bz = pos[b + 2];
        const cx = pos[c], cy = pos[c + 1], cz = pos[c + 2];
        const minX = Math.min(ax, bx, cx), maxX = Math.max(ax, bx, cx);
        const minY = Math.min(ay, by, cy), maxY = Math.max(ay, by, cy);
        if (maxX < GRID_OX || minX > GRID_OX + GRID_W * GRID_STEP) continue;
        if (maxY < GRID_OY || minY > GRID_OY + GRID_H * GRID_STEP) continue;

        const triIdx = groundTris.length;
        groundTris.push(ax, ay, az, bx, by, bz, cx, cy, cz);

        const ix0 = Math.max(0, Math.floor((minX - GRID_OX) / GRID_STEP));
        const ix1 = Math.min(GRID_W - 1, Math.floor((maxX - GRID_OX) / GRID_STEP));
        const iy0 = Math.max(0, Math.floor((minY - GRID_OY) / GRID_STEP));
        const iy1 = Math.min(GRID_H - 1, Math.floor((maxY - GRID_OY) / GRID_STEP));
        for (let iy = iy0; iy <= iy1; iy++) {
          const row = iy * GRID_W;
          for (let ix = ix0; ix <= ix1; ix++) {
            const cell = row + ix;
            if (!groundCells[cell]) groundCells[cell] = [];
            groundCells[cell].push(triIdx);
          }
        }
      }
    }
  }

  const maskData = turnoff && turnoff.texture && turnoff.texture.image ? turnoff.texture.image.data : null;
  const maskW = turnoff && turnoff.texture && turnoff.texture.image ? (turnoff.texture.image.width || 300) : 300;
  const maskH = turnoff && turnoff.texture && turnoff.texture.image ? (turnoff.texture.image.height || 420) : 420;
  const maskBounds = turnoff && turnoff.bounds ? turnoff.bounds : { x: 16, y: 0, z: 150, w: 210 };

  function sampleTurnoffPixel(x, y) {
    if (!maskData) return null;
    const u = (x - maskBounds.x) / Math.max(1e-4, maskBounds.z);
    const v = (y - maskBounds.y) / Math.max(1e-4, maskBounds.w);
    if (u < 0 || u > 1 || v < 0 || v > 1) return null;
    const ix = Math.max(0, Math.min(maskW - 1, Math.round(u * (maskW - 1))));
    const iy = Math.max(0, Math.min(maskH - 1, Math.round(v * (maskH - 1))));
    const off = (iy * maskW + ix) * 4;
    return [maskData[off], maskData[off + 1], maskData[off + 2]];
  }

  function sampleRoadMeters(x, y) {
    const px = sampleTurnoffPixel(x, y);
    if (!px) return -4.0;
    return (px[0] / 255 - 0.5) * 4.0;
  }

  function sampleGroundZ(x, y, fallbackZ = 5.0) {
    const ix = Math.floor((x - GRID_OX) / GRID_STEP);
    const iy = Math.floor((y - GRID_OY) / GRID_STEP);
    let bestZ = -Infinity;

    if (ix >= 0 && ix < GRID_W && iy >= 0 && iy < GRID_H) {
      const list = groundCells[iy * GRID_W + ix];
      if (list) {
        for (let k = 0; k < list.length; k++) {
          const t = list[k];
          const ax = groundTris[t], ay = groundTris[t + 1], az = groundTris[t + 2];
          const bx = groundTris[t + 3], by = groundTris[t + 4], bz = groundTris[t + 5];
          const cx = groundTris[t + 6], cy = groundTris[t + 7], cz = groundTris[t + 8];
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
    if (bestZ > -Infinity) return bestZ;

    const px = sampleTurnoffPixel(x, y);
    if (px && px[1] > 0) return (px[1] / 255) * 14.0;
    return fallbackZ;
  }

  // Exclusion corridors: doorways, interior walk spurs, camera poses, cast spots
  const exclusionCircles = [
    [52.0, 174.0, 2.2],  // 01_turnoff_lane cam
    [55.6, 155.8, 2.1],  // 02_blue_house_courtyard cam
    [61.0, 103.0, 2.2],  // 03_village_chowk cam
    [67.0, 59.0, 2.2],   // 04_riverbank_ghat cam
    [116.0, 66.0, 2.2],  // 05_temple_ascent cam
    [48.0, 198.0, 2.4],  // 06_village_panorama cam
    [52.2, 155.3, 1.3],  // turnoff dog
    [59.8, 168.4, 1.4],  // grazing cow 1
    [61.5, 166.1, 1.3],  // grazing cow 2
    [41.6, 170.2, 1.0],  // foreground goat
    [49.8, 153.2, 1.1],  // blue-balcony peacock
    [51.3, 165.4, 1.0],  // turnoff villager 1
    [52.6, 164.6, 1.0],  // turnoff villager 2
    [52.4, 157.1, 1.1],  // blue-balcony stoop villager
    [70.3, 95.3, 1.4],   // tapri dog
    [72.0, 92.25, 1.1],  // chaiwala
  ];
  const walkCorridors = [];
  const interiors = Array.isArray(index && index.interiors) ? index.interiors : [];
  for (const intr of interiors) {
    if (Array.isArray(intr.doorway) && Array.isArray(intr.laneAnchor)) {
      walkCorridors.push([intr.doorway[0], intr.doorway[1], intr.laneAnchor[0], intr.laneAnchor[1], 1.25]);
    }
    if (Array.isArray(intr.doorway)) {
      exclusionCircles.push([intr.doorway[0], intr.doorway[1], 1.15]);
    }
  }

  function distToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy;
    if (l2 < 1e-6) return Math.hypot(px - ax, py - ay);
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  function isSafeGroundProp(x, y, minRoadClear = 0.55, corridorScale = 1.0) {
    if (sampleRoadMeters(x, y) > -minRoadClear) return false;
    for (let i = 0; i < exclusionCircles.length; i++) {
      const c = exclusionCircles[i];
      if (Math.hypot(x - c[0], y - c[1]) < c[2] * corridorScale) return false;
    }
    for (let i = 0; i < walkCorridors.length; i++) {
      const w = walkCorridors[i];
      if (distToSegment(x, y, w[0], w[1], w[2], w[3]) < w[4] * corridorScale) return false;
    }
    return true;
  }

  // Local-to-world helper matching custom_houses.py convention
  function houseLocalToWorld(house, u, v, h = 0) {
    const hx = house.pose[0], hy = house.pose[1], hz = house.pose[2];
    const ca = Math.cos(house.angle || 0), sa = Math.sin(house.angle || 0);
    return [
      hx + u * ca - v * sa,
      hy + u * sa + v * ca,
      hz + h,
    ];
  }

  const houses = Array.isArray(index && index.houses) ? index.houses : [];
  const pinkCottage = houses.find((h) => h.profile === 'tile-cottage') || {
    pose: [46, 165, 5.556219], width: 4.2, depth: 4.6, floors: 1, angle: 0.2, wall: 'terracotta', front: -1, profile: 'tile-cottage',
  };
  const blueHouse = houses.find((h) => h.profile === 'blue-balcony') || {
    pose: [48, 157, 5.565146], width: 5.0, depth: 5.0, floors: 2, angle: 0.06, wall: 'turquoise', front: -1, profile: 'blue-balcony',
  };
  const twinCottage = houses.find((h) => h.profile === 'twin-cottage') || null;
  const vikramHouse = houses.find((h) => h.profile === 'balcony-terrace') || null;
  const bazaarHouses = houses.filter((h) => h.profile === 'bazaar-shop');

  // ---------------------------------------------------------------------------
  // 2. Shared Geometry Merging & Wind/Atlas Helpers
  // ---------------------------------------------------------------------------
  function mergeNonIndexedParts(parts) {
    let totalVerts = 0;
    for (const p of parts) {
      totalVerts += p.geometry.attributes.position.count;
    }
    const pos = new Float32Array(totalVerts * 3);
    const nrm = new Float32Array(totalVerts * 3);
    const uv = new Float32Array(totalVerts * 2);
    const col = new Float32Array(totalVerts * 3);
    const phase = new Float32Array(totalVerts);

    let offset = 0;
    const vTmp = new THREE.Vector3();
    const nTmp = new THREE.Vector3();
    const nMat = new THREE.Matrix3();

    for (const p of parts) {
      const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry;
      const pAttr = g.attributes.position;
      const nAttr = g.attributes.normal;
      const uAttr = g.attributes.uv;
      const count = pAttr.count;
      const mat = p.matrix;
      nMat.getNormalMatrix(mat);
      const c = p.color || new THREE.Color(0xffffff);
      const ph = Number.isFinite(p.phase) ? p.phase : 0.0;

      for (let i = 0; i < count; i++) {
        const vi = offset + i;
        vTmp.fromBufferAttribute(pAttr, i).applyMatrix4(mat);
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

        // Subtle vertex AO darkening near bottom if requested
        const ao = p.aoBottom ? (0.76 + 0.24 * Math.min(1, Math.max(0, uAttr ? uAttr.getY(i) : 1))) : 1.0;
        col[vi * 3] = c.r * ao;
        col[vi * 3 + 1] = c.g * ao;
        col[vi * 3 + 2] = c.b * ao;
        phase[vi] = ph;
      }
      offset += count;
    }

    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    out.computeBoundingSphere();
    return out;
  }

  function wireWindSafe(material, opts) {
    if (wind && typeof wind.applyGlobalWind === 'function') {
      wind.applyGlobalWind(material, wind, opts);
    }
    return material;
  }

  const foliageMap = atlases && atlases.foliageAtlas ? atlases.foliageAtlas.map : null;
  function getTileRect(idOrIdx) {
    if (atlases && typeof atlases.getFoliageTileUV === 'function') {
      const t = atlases.getFoliageTileUV(idOrIdx);
      return [t.uMin, t.vMin, t.uMax - t.uMin, t.vMax - t.vMin];
    }
    const idx = typeof idOrIdx === 'number' ? idOrIdx : 0;
    const col = idx % 4, row = Math.floor(idx / 4) % 4;
    const pad = 4 / 1024;
    return [col / 4 + pad, 1 - (row + 1) / 4 + pad, 0.25 - pad * 2, 0.25 - pad * 2];
  }

  // ---------------------------------------------------------------------------
  // 3. Low Weathered Stone Flowerbed Curbing (InstancedMesh, 1 draw call)
  // ---------------------------------------------------------------------------
  const stonePlacements = [];
  function pushStoneRun(points, zOffset = 0.0, blockSpacing = 0.40) {
    for (let i = 0; i < points.length - 1; i++) {
      const ax = points[i][0], ay = points[i][1];
      const bx = points[i + 1][0], by = points[i + 1][1];
      const segLen = Math.hypot(bx - ax, by - ay);
      if (segLen < 0.2) continue;
      const yaw = Math.atan2(by - ay, bx - ax);
      const steps = Math.max(1, Math.round(segLen / blockSpacing));
      for (let s = 0; s < steps; s++) {
        const f = (s + 0.5) / steps;
        const x = ax + (bx - ax) * f;
        const y = ay + (by - ay) * f;
        if (!isSafeGroundProp(x, y, 0.42)) continue;
        const gz = sampleGroundZ(x, y, points[i][2] || 5.4);
        stonePlacements.push({
          x,
          y,
          z: gz + 0.13 + zOffset,
          yaw: yaw + (rng() - 0.5) * 0.08,
          tiltX: (rng() - 0.5) * 0.05,
          tiltY: (rng() - 0.5) * 0.05,
          sx: 0.92 + rng() * 0.22,
          sy: 0.90 + rng() * 0.24,
          sz: 0.86 + rng() * 0.30,
        });
      }
    }
  }

  // Pink cottage north-side & east-corner flowerbed retaining curb (open around doorway v=0.72)
  {
    const nw = houseLocalToWorld(pinkCottage, -1.75, 2.94);
    const ne = houseLocalToWorld(pinkCottage, 2.74, 2.94);
    const doorN = houseLocalToWorld(pinkCottage, 2.74, 1.72);
    pushStoneRun([nw, ne, doorN], 0.0, 0.39);

    const doorS = houseLocalToWorld(pinkCottage, 2.66, -0.35);
    const gardenEnd = houseLocalToWorld(pinkCottage, 2.66, -5.25);
    pushStoneRun([doorS, gardenEnd], 0.0, 0.39);
  }
  // Blue house front terrace corner border
  {
    const b1 = houseLocalToWorld(blueHouse, 2.95, 2.45);
    const b2 = houseLocalToWorld(blueHouse, 2.95, 1.45);
    pushStoneRun([b1, b2], 0.0, 0.38);
  }
  // Twin cottage & bazaar shop front low garden borders
  if (twinCottage) {
    const f = twinCottage.front || -1;
    const p1 = houseLocalToWorld(twinCottage, -2.2, f * 2.55);
    const p2 = houseLocalToWorld(twinCottage, 0.6, f * 2.55);
    pushStoneRun([p1, p2], 0.0, 0.42);
  }
  if (bazaarHouses.length) {
    const bh = bazaarHouses[0];
    const f = bh.front || -1;
    const p1 = houseLocalToWorld(bh, -1.6, f * (bh.depth * 0.5 + 0.48));
    const p2 = houseLocalToWorld(bh, 1.2, f * (bh.depth * 0.5 + 0.48));
    pushStoneRun([p1, p2], 0.0, 0.40);
  }

  const stoneGeo = new THREE.BoxGeometry(0.38, 0.24, 0.32, 2, 1, 2);
  {
    const p = stoneGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
      const topNarrow = vz > 0.05 ? 0.88 : 1.0;
      const chip = 1.0 + 0.08 * Math.sin(vx * 18.0 + vy * 14.0) * Math.cos(vz * 16.0);
      p.setXYZ(i, vx * topNarrow * chip, vy * topNarrow * chip, vz * chip);
    }
    stoneGeo.computeVertexNormals();
  }
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: atlases && atlases.terrainDetail ? atlases.terrainDetail.map : null,
    normalMap: atlases && atlases.terrainDetail ? atlases.terrainDetail.normalMap : null,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.94,
    metalness: 0.02,
  });
  const stoneMesh = new THREE.InstancedMesh(stoneGeo, stoneMat, Math.max(1, stonePlacements.length));
  stoneMesh.castShadow = true;
  stoneMesh.receiveShadow = true;
  {
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const stonePalette = [0x8b8173, 0x7c7468, 0x978b7a, 0x6f7460, 0x837a6e];
    for (let i = 0; i < stonePlacements.length; i++) {
      const s = stonePlacements[i];
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(s.tiltX, s.tiltY, s.yaw);
      dummy.scale.set(s.sx, s.sy, s.sz);
      dummy.updateMatrix();
      stoneMesh.setMatrixAt(i, dummy.matrix);
      col.setHex(stonePalette[i % stonePalette.length], THREE.SRGBColorSpace);
      stoneMesh.setColorAt(i, col);
    }
    stoneMesh.count = stonePlacements.length;
    stoneMesh.instanceMatrix.needsUpdate = true;
    if (stoneMesh.instanceColor) stoneMesh.instanceColor.needsUpdate = true;
  }
  group.add(stoneMesh);

  // ---------------------------------------------------------------------------
  // 4. Rustic Bamboo / Wooden Post-and-Rail Fences (1 batched Mesh draw call)
  // ---------------------------------------------------------------------------
  const fenceLines = [
    // Turnoff foreground-right verge behind pink cottage north flowerbed & in front of goat (41.6, 170.2)
    [[44.6, 169.8], [42.8, 170.8], [40.9, 171.4], [38.9, 171.7]],
    // Turnoff left pasture verge (behind cows & framing watchtower view, strictly off road)
    [[59.4, 158.2], [61.3, 157.3], [63.2, 156.6], [65.1, 156.1]],
    [[62.8, 169.2], [64.7, 167.7], [66.4, 166.0]],
    // Watchtower garden outer border
    [[36.2, 134.8], [38.0, 133.1], [39.7, 131.3]],
    // Ghat / Aarav pasture border
    [[69.4, 76.6], [71.1, 74.9], [72.6, 73.1]],
  ];

  const fenceParts = [];
  const postBaseGeo = new THREE.CylinderGeometry(0.044, 0.058, 1.02, 6, 1);
  postBaseGeo.rotateX(Math.PI / 2); // Z-up cylinder
  const railBaseGeo = new THREE.CylinderGeometry(0.028, 0.032, 1.0, 5, 1);
  railBaseGeo.rotateZ(Math.PI / 2); // along +X when yaw=0

  const fencePalette = [0x826546, 0x74583c, 0x90714f, 0x69533b];
  let fencePostCount = 0;

  for (let l = 0; l < fenceLines.length; l++) {
    const pts = fenceLines[l];
    const resolved = [];
    for (const [x, y] of pts) {
      if (!isSafeGroundProp(x, y, 0.65)) continue;
      const gz = sampleGroundZ(x, y, 5.2);
      resolved.push([x, y, gz]);
    }
    if (resolved.length < 2) continue;

    for (let i = 0; i < resolved.length; i++) {
      const [px, py, pz] = resolved[i];
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion().setFromEuler(
        new THREE.Euler((rng() - 0.5) * 0.07, (rng() - 0.5) * 0.07, rng() * Math.PI * 2)
      );
      const s = new THREE.Vector3(1.0, 1.0, 0.92 + rng() * 0.18);
      m.compose(new THREE.Vector3(px, py, pz + 0.44), q, s);
      fenceParts.push({
        geometry: postBaseGeo,
        matrix: m,
        color: new THREE.Color(fencePalette[(fencePostCount++) % fencePalette.length]).convertSRGBToLinear(),
        aoBottom: true,
      });

      if (i < resolved.length - 1) {
        const [nx, ny, nz] = resolved[i + 1];
        const dx = nx - px, dy = ny - py, dz = nz - pz;
        const len = Math.hypot(dx, dy, dz);
        if (len < 0.25) continue;
        const yaw = Math.atan2(dy, dx);
        const pitch = -Math.atan2(dz, Math.hypot(dx, dy));
        for (const railZ of [0.34, 0.68]) {
          const rm = new THREE.Matrix4();
          const rq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, pitch + (rng() - 0.5) * 0.02, yaw, 'ZYX'));
          const rs = new THREE.Vector3(len + 0.06, 1.0, 1.0);
          rm.compose(
            new THREE.Vector3((px + nx) * 0.5, (py + ny) * 0.5, (pz + nz) * 0.5 + railZ),
            rq,
            rs
          );
          fenceParts.push({
            geometry: railBaseGeo,
            matrix: rm,
            color: new THREE.Color(fencePalette[(i + l) % fencePalette.length]).convertSRGBToLinear(),
            aoBottom: false,
          });
        }
      }
    }
  }

  let fenceMesh = null;
  if (fenceParts.length > 0) {
    const fenceGeo = mergeNonIndexedParts(fenceParts);
    const fenceMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
      map: atlases && atlases.terrainDetail ? atlases.terrainDetail.map : null,
    });
    fenceMesh = new THREE.Mesh(fenceGeo, fenceMat);
    fenceMesh.castShadow = true;
    fenceMesh.receiveShadow = true;
    group.add(fenceMesh);
  }

  // ---------------------------------------------------------------------------
  // 5. Overhead Clotheslines & Wind-Swaying Garments (2 draw calls)
  // ---------------------------------------------------------------------------
  const clotheslineSpecs = [
    {
      // Hero turnoff lane clothesline: Blue house upper balcony post -> Midground left tree trunk
      a: [50.48, 157.80, 9.58],
      b: [60.05, 150.15, 9.05],
      sag: 0.56,
      count: 8,
    },
    {
      // Inner village alley clothesline: Vikram's balcony -> opposite shop parapet
      a: [76.55, 106.45, 7.82],
      b: [67.55, 105.55, 6.45],
      sag: 0.42,
      count: 6,
    },
  ];

  const ropeParts = [];
  const garmentParts = [];
  const pinGeo = new THREE.BoxGeometry(0.024, 0.036, 0.075);
  const garmentColors = [0xdc563c, 0xf8eed8, 0xe8a83e, 0x5c7c9c, 0xd87476, 0x769c6a, 0xee923e, 0xf2e8d4];

  function buildGarmentSubdividedPlane(w, h, cols = 4, rows = 5, style = 0) {
    const g = new THREE.BufferGeometry();
    const verts = [];
    const uvs = [];
    const indices = [];
    for (let r = 0; r <= rows; r++) {
      const v = r / rows; // 0 at top pinned edge, 1 at bottom billowing hem
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        let x = (u - 0.5) * w;
        if (style === 1 && v < 0.35) {
          // Slight kurta/shirt sleeve flare near top
          x *= 1.0 + (1.0 - v / 0.35) * 0.16;
        }
        const z = -v * h;
        const drapeY = Math.sin(u * Math.PI * 3.0) * 0.024 * v;
        verts.push(x, drapeY, z);
        uvs.push(u, v);
      }
    }
    const stride = cols + 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * stride + c;
        const b = a + 1;
        const d = a + stride;
        const e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }

  let garmentTotal = 0;
  for (let lineIdx = 0; lineIdx < clotheslineSpecs.length; lineIdx++) {
    const spec = clotheslineSpecs[lineIdx];
    const pA = new THREE.Vector3(...spec.a);
    const pB = new THREE.Vector3(...spec.b);
    const curvePts = [];
    const segs = 16;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const pt = new THREE.Vector3().lerpVectors(pA, pB, t);
      pt.z -= 4 * spec.sag * t * (1 - t);
      curvePts.push(pt);
    }
    const curve = new THREE.CatmullRomCurve3(curvePts);
    const ropeTube = new THREE.TubeGeometry(curve, 20, 0.014, 5, false);
    ropeParts.push({
      geometry: ropeTube,
      matrix: new THREE.Matrix4(),
      color: new THREE.Color(0x524030).convertSRGBToLinear(),
    });

    const lineDir = new THREE.Vector3().subVectors(pB, pA);
    lineDir.z = 0;
    const lineYaw = Math.atan2(lineDir.y, lineDir.x);

    for (let k = 0; k < spec.count; k++) {
      const t = 0.12 + (k / Math.max(1, spec.count - 1)) * 0.76 + (rng() - 0.5) * 0.02;
      const pt = curve.getPointAt(Math.max(0.05, Math.min(0.95, t)));
      const gw = 0.38 + rng() * 0.34;
      const gh = 0.54 + rng() * 0.34;
      const gGeo = buildGarmentSubdividedPlane(gw, gh, 4, 5, k % 2);
      const gm = new THREE.Matrix4();
      const gq = new THREE.Quaternion().setFromEuler(
        new THREE.Euler((rng() - 0.5) * 0.06, 0, lineYaw + (rng() - 0.5) * 0.12, 'ZYX')
      );
      gm.compose(pt, gq, new THREE.Vector3(1, 1, 1));
      const gCol = new THREE.Color(garmentColors[(garmentTotal + lineIdx * 2) % garmentColors.length]).convertSRGBToLinear();

      garmentParts.push({
        geometry: gGeo,
        matrix: gm,
        color: gCol,
        phase: (garmentTotal * 1.73 + rng() * 2.0),
      });

      // Two wooden clothespins at top corners
      for (const side of [-0.36, 0.36]) {
        const pm = new THREE.Matrix4();
        const pinPos = new THREE.Vector3(
          pt.x + Math.cos(lineYaw) * gw * side,
          pt.y + Math.sin(lineYaw) * gw * side,
          pt.z + 0.02
        );
        pm.compose(pinPos, gq, new THREE.Vector3(1, 1, 1));
        ropeParts.push({
          geometry: pinGeo,
          matrix: pm,
          color: new THREE.Color(0xa67c4e).convertSRGBToLinear(),
        });
      }
      garmentTotal++;
    }
  }

  const ropeMesh = new THREE.Mesh(
    mergeNonIndexedParts(ropeParts),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.0 })
  );
  ropeMesh.castShadow = true;
  group.add(ropeMesh);

  const garmentMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: new THREE.Color(0x221c18),
    emissiveIntensity: 0.14,
    roughness: 0.82,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  garmentMat.customProgramCacheKey = () => 'village-clothesline-cloth';
  garmentMat.onBeforeCompile = (shader) => {
    if (shader.fragmentShader.includes('#include <lights_fragment_end>')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * 0.24;'
      );
    }
  };
  wireWindSafe(garmentMat, {
    cacheKey: 'village-clothesline',
    heightAttr: 'uv.y',
    heightExponent: 1.5,
    strength: 0.95,
    stiffness: 0.20,
    flutter: 0.45,
    instanced: false,
    phaseAttr: 'aPhase',
    bendZFactor: 0.24,
  });
  const garmentMesh = new THREE.Mesh(mergeNonIndexedParts(garmentParts), garmentMat);
  garmentMesh.castShadow = true;
  garmentMesh.receiveShadow = true;
  garmentMesh.userData.noNormalInk = true;
  group.add(garmentMesh);

  // ---------------------------------------------------------------------------
  // 6. Cascading Bougainvillea, Climbing Ivy & Flowerbed Blooms (2 draw calls)
  // ---------------------------------------------------------------------------
  // A: Hanging / cascading sprays & wall-clinging ivy (aSway = 1.0 - uv.y so top stays anchored!)
  const hangingCards = [];
  function pushHangingCard(x, y, z, yaw, pitch, roll, sx, sy, tileId, tintHex, swayWeight = 0.85) {
    hangingCards.push({
      x, y, z, yaw, pitch, roll, sx, sy,
      tile: getTileRect(tileId),
      tint: tintHex,
      phase: rng() * Math.PI * 2,
      swayWeight,
    });
  }

  // Pink cottage (tile-cottage) cascading magenta bougainvillea over arched doorway (doorway v=0.72, arch top h=2.42)
  {
    const archPts = [
      [2.24, -0.32, 2.28], [2.26, -0.14, 2.48], [2.28, 0.12, 2.66],
      [2.30, 0.44, 2.78], [2.30, 0.72, 2.82], [2.30, 1.02, 2.76],
      [2.28, 1.34, 2.62], [2.26, 1.58, 2.42], [2.24, 1.76, 2.20],
      // Left & right pilaster cascades (strictly outside doorway v in [0.12, 1.32])
      [2.24, -0.24, 1.88], [2.25, -0.30, 1.48], [2.24, -0.22, 1.10],
      [2.24, 1.62, 1.84], [2.25, 1.68, 1.44],
      // Garden wall coping cascade
      [2.16, -2.85, 1.98], [2.18, -3.55, 2.02], [2.18, -4.25, 1.96], [2.16, -4.95, 1.92],
    ];
    const bTints = [0xffffff, 0xffd8ea, 0xf8c6e0, 0xffecf4];
    for (let i = 0; i < archPts.length; i++) {
      const [u, v, h] = archPts[i];
      const wPos = houseLocalToWorld(pinkCottage, u, v, h);
      const facing = (pinkCottage.angle || 0);
      pushHangingCard(
        wPos[0], wPos[1], wPos[2],
        facing + (rng() - 0.5) * 0.75,
        (rng() - 0.5) * 0.28,
        (rng() - 0.5) * 0.26,
        0.74 + rng() * 0.38,
        0.72 + rng() * 0.36,
        6, // magenta_bougainvillea
        bTints[i % bTints.length],
        0.85
      );
    }

    // Festive marigold toran hanging gently across the top arch crown (z ~ 8.05)
    for (const vToran of [0.34, 0.72, 1.10]) {
      const tPos = houseLocalToWorld(pinkCottage, 2.24, vToran, 2.46);
      pushHangingCard(
        tPos[0], tPos[1], tPos[2],
        (pinkCottage.angle || 0) + Math.PI * 0.5,
        0.05,
        0.0,
        0.42,
        0.48,
        12, // hanging_marigold_garland
        0xffeacc,
        0.70
      );
    }

    // Climbing green ivy patches on pink cottage north & east plaster walls (avoiding windows, offset 9-12cm clear of wall!)
    const ivySpotsPink = [
      // North wall (wall outer surface ~2.34, offset outward to 2.46; window at u=0)
      [-1.48, 2.46, 1.58], [-1.14, 2.47, 2.08], [-0.90, 2.46, 1.16],
      [1.24, 2.46, 1.86], [1.62, 2.47, 1.38],
      // East corner & south garden wall (wall outer surface ~2.10..2.17, offset outward to 2.26)
      [2.26, 2.06, 1.96], [2.25, -2.18, 1.46], [2.25, -3.18, 1.28],
    ];
    for (const [u, v, h] of ivySpotsPink) {
      const wPos = houseLocalToWorld(pinkCottage, u, v, h);
      const isNorth = v > 2.25;
      pushHangingCard(
        wPos[0], wPos[1], wPos[2],
        (pinkCottage.angle || 0) + (isNorth ? 0.0 : Math.PI * 0.5) + (rng() - 0.5) * 0.08,
        0.0,
        (rng() - 0.5) * 0.42,
        0.74 + rng() * 0.40,
        0.78 + rng() * 0.42,
        11, // ivy_cluster
        0xdcecc8,
        0.22
      );
    }
  }

  // Blue house climbing ivy & upper balcony bougainvillea (clear of exterior stairs & offset 9cm off wall)
  {
    const blueIvy = [
      [2.62, 2.42, 2.16], [2.28, 1.98, 4.92], [2.28, 1.48, 5.26], [-2.02, 2.48, 2.10],
    ];
    for (const [u, v, h] of blueIvy) {
      const wPos = houseLocalToWorld(blueHouse, u, v, h);
      const isNorth = v > 2.35;
      pushHangingCard(
        wPos[0], wPos[1], wPos[2],
        (blueHouse.angle || 0) + (isNorth ? 0.0 : Math.PI * 0.5) + (rng() - 0.5) * 0.08,
        0.0,
        (rng() - 0.5) * 0.36,
        0.78 + rng() * 0.32,
        0.82 + rng() * 0.36,
        11,
        0xd4e8c4,
        0.20
      );
    }
    for (const [u, v, h] of [[2.72, 1.28, 4.28], [2.66, 0.85, 4.35]]) {
      const wPos = houseLocalToWorld(blueHouse, u, v, h);
      pushHangingCard(
        wPos[0], wPos[1], wPos[2],
        (blueHouse.angle || 0) + (rng() - 0.5) * 0.6,
        0.15,
        0.0,
        0.78,
        0.76,
        6,
        0xffd8ea,
        0.82
      );
    }
  }

  // Climbing ivy wrapping the big foreground-left turnoff tree trunk (60.2, 149.7) & (62.27, 173.72)
  for (const [tx, ty, tz] of [[60.20, 149.72, 4.3], [62.27, 173.72, 5.0], [54.52, 146.38, 4.8]]) {
    for (let k = 0; k < 4; k++) {
      const ang = k * 1.55 + rng() * 0.4;
      const rad = 0.46;
      pushHangingCard(
        tx + Math.cos(ang) * rad,
        ty + Math.sin(ang) * rad,
        tz + 0.9 + k * 0.75,
        ang + Math.PI * 0.5,
        0.05,
        0.0,
        0.65,
        0.95,
        11,
        0xcbe2b8,
        0.20
      );
    }
  }

  // Build atlas card geometry (vertical Z-up quad centered in X, Z in [-0.5, 0.5])
  function makeAtlasCardGeometry(swayTopAnchored) {
    const g = new THREE.PlaneGeometry(1.0, 1.0, 1, 2);
    // PlaneGeometry is XY; rotate +90deg around X so width=X, height=Z, normal=+Y
    g.rotateX(Math.PI / 2);
    const uv = g.attributes.uv;
    const sway = new Float32Array(uv.count);
    for (let i = 0; i < uv.count; i++) {
      const v = uv.getY(i); // 0 bottom, 1 top
      sway[i] = swayTopAnchored ? (1.0 - v) : v;
    }
    g.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
    g.computeVertexNormals();
    return g;
  }

  function makeAtlasInstancedMesh(cards, swayTopAnchored, windOpts) {
    const geo = makeAtlasCardGeometry(swayTopAnchored);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: foliageMap,
      alphaTest: foliageMap ? 0.36 : 0.0,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    mat.customProgramCacheKey = () => `village-foliage-card-${swayTopAnchored ? 'hang' : 'up'}`;
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'attribute vec4 aTileUV;\nattribute float aPhase;\nvarying vec2 vAtlasUv;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvAtlasUv = aTileUV.xy + uv * aTileUV.zw;'
        );
      shader.fragmentShader =
        'varying vec2 vAtlasUv;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          '#ifdef USE_MAP\n  diffuseColor *= texture2D( map, vAtlasUv );\n#endif'
        );
      if (wind && typeof wind.injectGlobalWind === 'function') {
        wind.injectGlobalWind(shader, { ...windOpts, controller: wind, instanced: true, heightAttr: 'aSway', phaseAttr: 'aPhase' });
      }
    };

    const count = Math.max(1, cards.length);
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.noNormalInk = true;

    const tileAttr = new Float32Array(count * 4);
    const phaseAttr = new Float32Array(count);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(c.pitch, c.roll, c.yaw, 'ZYX');
      dummy.scale.set(c.sx, 1.0, c.sy);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      col.setHex(c.tint || 0xffffff, THREE.SRGBColorSpace);
      mesh.setColorAt(i, col);

      tileAttr[i * 4] = c.tile[0];
      tileAttr[i * 4 + 1] = c.tile[1];
      tileAttr[i * 4 + 2] = c.tile[2];
      tileAttr[i * 4 + 3] = c.tile[3];
      phaseAttr[i] = c.phase * (c.swayWeight ?? 1.0);
    }
    geo.setAttribute('aTileUV', new THREE.InstancedBufferAttribute(tileAttr, 4));
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phaseAttr, 1));
    mesh.count = cards.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return mesh;
  }

  const hangingFoliageMesh = makeAtlasInstancedMesh(hangingCards, true, {
    strength: 0.24,
    stiffness: 0.60,
    flutter: 0.28,
    heightExponent: 1.6,
  });
  group.add(hangingFoliageMesh);

  // B: Upright flowerbed plants inside stone-curbed beds + flowering pots
  const uprightCards = [];
  function pushFlowerCluster(x, y, z, scale = 0.45, tileId = 2, tintHex = 0xffffff) {
    // Two crossed cards so it reads full from every angle
    const yaw = rng() * Math.PI;
    for (let k = 0; k < 2; k++) {
      uprightCards.push({
        x, y, z: z + scale * 0.45,
        yaw: yaw + k * Math.PI * 0.48,
        pitch: (rng() - 0.5) * 0.14,
        roll: 0,
        sx: scale,
        sy: scale,
        tile: getTileRect(tileId),
        tint: tintHex,
        phase: rng() * Math.PI * 2,
      });
    }
  }

  // Fill inside pink cottage north flowerbed (u in [-1.4..+2.45], v = +2.62) & east garden bed (u = +2.38, v in [-5.0..-0.5])
  {
    const bedTiles = [2, 3, 4, 5, 14]; // daisies, yellow, marigolds, purple spikes, mixed
    for (let u = -1.35; u <= 2.45; u += 0.44) {
      const wp = houseLocalToWorld(pinkCottage, u, 2.62 + (rng() - 0.5) * 0.18);
      if (!isSafeGroundProp(wp[0], wp[1], 0.35)) continue;
      const gz = sampleGroundZ(wp[0], wp[1], 5.6);
      const tileId = u < 0.2 ? (rng() > 0.4 ? 3 : 4) : (rng() > 0.35 ? 2 : 5);
      pushFlowerCluster(wp[0], wp[1], gz - 0.02, 0.42 + rng() * 0.18, tileId, 0xffffff);
    }
    for (let v = -5.0; v <= -0.55; v += 0.46) {
      const wp = houseLocalToWorld(pinkCottage, 2.38 + (rng() - 0.5) * 0.16, v);
      if (!isSafeGroundProp(wp[0], wp[1], 0.35)) continue;
      const gz = sampleGroundZ(wp[0], wp[1], 5.5);
      const tileId = bedTiles[Math.floor(rng() * bedTiles.length)];
      pushFlowerCluster(wp[0], wp[1], gz - 0.02, 0.44 + rng() * 0.16, tileId, 0xffffff);
    }
  }

  // ---------------------------------------------------------------------------
  // 7. Terracotta Clay Water Pots (Matkas) & Flowering Pots (1 InstancedMesh)
  // ---------------------------------------------------------------------------
  const potProfile = [
    new THREE.Vector2(0.00, 0.00),
    new THREE.Vector2(0.11, 0.00),
    new THREE.Vector2(0.19, 0.10),
    new THREE.Vector2(0.22, 0.21),
    new THREE.Vector2(0.18, 0.31),
    new THREE.Vector2(0.11, 0.37),
    new THREE.Vector2(0.145, 0.41),
    new THREE.Vector2(0.135, 0.42),
    new THREE.Vector2(0.095, 0.37),
  ];
  const potGeo = new THREE.LatheGeometry(potProfile, 12);
  potGeo.rotateX(Math.PI / 2); // Z-up
  potGeo.computeVertexNormals();

  const potSpecs = [];
  function addPotSpot(x, y, scale = 1.0, withFlowers = false, zOverride = null) {
    if (!isSafeGroundProp(x, y, 0.38, 0.65)) return;
    const gz = zOverride !== null ? zOverride : sampleGroundZ(x, y, 5.2);
    potSpecs.push({ x, y, z: gz - 0.015, scale, yaw: rng() * Math.PI * 2 });
    if (withFlowers) {
      pushFlowerCluster(x, y, gz + 0.36 * scale, 0.36 * scale, rng() > 0.45 ? 4 : 2, 0xfff6e8);
    }
  }

  // Pink cottage doorway flanking matkas (hugging arch pillars outside doorway opening)
  {
    const m1 = houseLocalToWorld(pinkCottage, 2.52, -0.28);
    const m2 = houseLocalToWorld(pinkCottage, 2.74, -0.58);
    const m3 = houseLocalToWorld(pinkCottage, 2.54, 1.72);
    const m4 = houseLocalToWorld(pinkCottage, 2.78, 2.02);
    addPotSpot(m1[0], m1[1], 1.12, false);
    addPotSpot(m2[0], m2[1], 0.88, true);
    addPotSpot(m3[0], m3[1], 1.05, true);
    addPotSpot(m4[0], m4[1], 0.82, false);
  }
  // Blue house north stoop matkas (far from dog at 52.2, 155.3)
  {
    const b1 = houseLocalToWorld(blueHouse, 2.86, 1.48);
    const b2 = houseLocalToWorld(blueHouse, 3.04, 1.82);
    addPotSpot(b1[0], b1[1], 1.08, false);
    addPotSpot(b2[0], b2[1], 0.85, true);
  }
  // Kabir's tapri, twin cottage, Aarav's house doorways
  addPotSpot(70.55, 92.45, 1.15, false);
  addPotSpot(70.95, 92.25, 0.90, false);
  addPotSpot(73.65, 92.55, 1.05, true);
  if (twinCottage) {
    const f = twinCottage.front || -1;
    const t1 = houseLocalToWorld(twinCottage, -1.65, f * 2.38);
    const t2 = houseLocalToWorld(twinCottage, 1.45, f * 2.38);
    addPotSpot(t1[0], t1[1], 1.0, true);
    addPotSpot(t2[0], t2[1], 0.92, false);
  }
  if (vikramHouse) {
    const f = vikramHouse.front || -1;
    const v1 = houseLocalToWorld(vikramHouse, -1.8, f * 2.45);
    addPotSpot(v1[0], v1[1], 1.02, true);
  }

  const potMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.02,
    map: atlases && atlases.terrainDetail ? atlases.terrainDetail.map : null,
  });
  const potMesh = new THREE.InstancedMesh(potGeo, potMat, Math.max(1, potSpecs.length));
  potMesh.castShadow = true;
  potMesh.receiveShadow = true;
  {
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const clayTones = [0xb85e3c, 0xa85032, 0xc46b44, 0x99492f];
    for (let i = 0; i < potSpecs.length; i++) {
      const p = potSpecs[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, 0, p.yaw);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      potMesh.setMatrixAt(i, dummy.matrix);
      col.setHex(clayTones[i % clayTones.length], THREE.SRGBColorSpace);
      potMesh.setColorAt(i, col);
    }
    potMesh.count = potSpecs.length;
    potMesh.instanceMatrix.needsUpdate = true;
    if (potMesh.instanceColor) potMesh.instanceColor.needsUpdate = true;
  }
  group.add(potMesh);

  // Now create the upright flowerbed & potted flowers InstancedMesh
  const uprightFoliageMesh = makeAtlasInstancedMesh(uprightCards, false, {
    strength: 0.28,
    stiffness: 0.50,
    flutter: 0.24,
    heightExponent: 1.8,
  });
  group.add(uprightFoliageMesh);

  // ---------------------------------------------------------------------------
  // 8. Wooden Porch Benches / Charpais, Louvered Shutters & Warm Interior Curtains
  // ---------------------------------------------------------------------------
  const woodParts = [];
  const legGeo = new THREE.CylinderGeometry(0.032, 0.024, 0.42, 6);
  legGeo.rotateX(Math.PI / 2);
  const frameBeamGeo = new THREE.BoxGeometry(1, 1, 1);

  function addCharpaiOrBench(cx, cy, yaw, isCharpai = true) {
    if (!isSafeGroundProp(cx, cy, 0.55)) return;
    const gz = sampleGroundZ(cx, cy, 4.5);
    const len = isCharpai ? 1.48 : 1.28;
    const wid = isCharpai ? 0.72 : 0.40;
    const h = 0.40;
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const woodCol = new THREE.Color(0x6e4a2e).convertSRGBToLinear();
    const ropeCol = new THREE.Color(0xc5a874).convertSRGBToLinear();

    // 4 turned legs
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const lx = cx + (sx * len * 0.44) * ca - (sy * wid * 0.42) * sa;
        const ly = cy + (sx * len * 0.44) * sa + (sy * wid * 0.42) * ca;
        const lm = new THREE.Matrix4().compose(
          new THREE.Vector3(lx, ly, gz + h * 0.5),
          new THREE.Quaternion(),
          new THREE.Vector3(1, 1, 1)
        );
        woodParts.push({ geometry: legGeo, matrix: lm, color: woodCol, aoBottom: true });
      }
    }
    // Side & end frame rails
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, yaw));
    for (const sy of [-1, 1]) {
      const rx = cx - (sy * wid * 0.42) * sa;
      const ry = cy + (sy * wid * 0.42) * ca;
      const rm = new THREE.Matrix4().compose(
        new THREE.Vector3(rx, ry, gz + h),
        q,
        new THREE.Vector3(len, 0.06, 0.07)
      );
      woodParts.push({ geometry: frameBeamGeo, matrix: rm, color: woodCol });
    }
    for (const sx of [-1, 1]) {
      const rx = cx + (sx * len * 0.44) * ca;
      const ry = cy + (sx * len * 0.44) * sa;
      const rm = new THREE.Matrix4().compose(
        new THREE.Vector3(rx, ry, gz + h),
        q,
        new THREE.Vector3(0.06, wid, 0.07)
      );
      woodParts.push({ geometry: frameBeamGeo, matrix: rm, color: woodCol });
    }
    // Seat planks or charpai woven coir surface
    const deckMat = new THREE.Matrix4().compose(
      new THREE.Vector3(cx, cy, gz + h + 0.012),
      q,
      new THREE.Vector3(len - 0.12, wid - 0.10, 0.032)
    );
    woodParts.push({ geometry: frameBeamGeo, matrix: deckMat, color: isCharpai ? ropeCol : woodCol });
  }

  // Place benches & charpai cleanly along safe courtyards / tea stall
  {
    const c1 = houseLocalToWorld(pinkCottage, 2.75, -3.75);
    addCharpaiOrBench(c1[0], c1[1], (pinkCottage.angle || 0) + Math.PI * 0.5, false);
  }
  addCharpaiOrBench(70.2, 94.0, 0.12, false);  // Kabir's tapri bench
  addCharpaiOrBench(73.8, 93.8, -0.18, true);  // Tapri charpai
  addCharpaiOrBench(60.4, 118.8, 0.28, true);  // Old houses chowk charpai

  let woodMesh = null;
  if (woodParts.length > 0) {
    woodMesh = new THREE.Mesh(
      mergeNonIndexedParts(woodParts),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.90, metalness: 0.02 })
    );
    woodMesh.castShadow = true;
    woodMesh.receiveShadow = true;
    group.add(woodMesh);
  }

  // Warm glowing interior side-drape curtains tucked inside key house windows (leaving center mullions & interior clear)
  const curtainParts = [];
  const curtainPlaneGeo = new THREE.PlaneGeometry(0.18, 0.90);
  curtainPlaneGeo.rotateX(Math.PI / 2);

  function addWindowCurtain(house, u, v, h, yawOffset, tintHex, spanOffset = 0.27) {
    const yaw = (house.angle || 0) + yawOffset;
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const wp = houseLocalToWorld(house, u, v, h);
    for (const side of [-1, 1]) {
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(wp[0] + side * spanOffset * ca, wp[1] + side * spanOffset * sa, wp[2]),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, yaw)),
        new THREE.Vector3(1, 1, 1)
      );
      curtainParts.push({
        geometry: curtainPlaneGeo,
        matrix: m,
        color: new THREE.Color(tintHex).convertSRGBToLinear(),
      });
    }
  }

  addWindowCurtain(pinkCottage, 0.0, 2.02, 1.56, 0.0, 0xffe0a4, 0.31);       // Pink cottage north open window (inside wall)
  addWindowCurtain(pinkCottage, 1.82, -0.95, 1.56, Math.PI * 0.5, 0xffd896, 0.31); // Pink cottage east open window (inside wall)
  addWindowCurtain(blueHouse, 1.98, 0.60, 4.52, Math.PI * 0.5, 0xffd692, 0.32); // Blue house upper window (behind glass)
  addWindowCurtain(blueHouse, -0.30, 2.86, 4.50, 0.0, 0xffcc84, 0.30);          // Blue house north window (behind glass)

  const curtainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: new THREE.Color(0xffaa40),
    emissiveIntensity: 0.35,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const curtainMesh = new THREE.Mesh(mergeNonIndexedParts(curtainParts), curtainMat);
  curtainMesh.castShadow = false;
  curtainMesh.receiveShadow = false;
  curtainMesh.userData.noNormalInk = true;
  group.add(curtainMesh);

  // ---------------------------------------------------------------------------
  // 9. Quality Scaling, Update Loop & Stats
  // ---------------------------------------------------------------------------
  let currentQuality = (envConfig && envConfig.preset && envConfig.preset.name) || 'high';

  function applyQuality(preset) {
    const name = (preset && preset.name) || (typeof preset === 'string' ? preset : 'high');
    currentQuality = name;
    const density = preset && Number.isFinite(preset.foliageDensity) ? preset.foliageDensity : 1.0;
    const ratio = Math.max(0.35, Math.min(1.0, density));
    hangingFoliageMesh.count = Math.max(8, Math.round(hangingCards.length * ratio));
    uprightFoliageMesh.count = Math.max(6, Math.round(uprightCards.length * ratio));
    stoneMesh.count = Math.max(10, Math.round(stonePlacements.length * Math.min(1.0, ratio + 0.25)));
    if (name === 'low') {
      potMesh.castShadow = false;
      stoneMesh.castShadow = false;
      if (fenceMesh) fenceMesh.castShadow = false;
    } else {
      potMesh.castShadow = true;
      stoneMesh.castShadow = true;
      if (fenceMesh) fenceMesh.castShadow = true;
    }
  }
  if (envConfig && envConfig.preset) {
    applyQuality(envConfig.preset);
  }

  function update(time = 0, night = 0) {
    const duskGlow = Math.max(0, Math.min(1, night));
    curtainMat.emissiveIntensity = 0.24 + duskGlow * 0.92 + Math.sin(time * 3.1) * 0.025;
  }

  const stats = {
    drawCalls: 2 + (fenceMesh ? 1 : 0) + (woodMesh ? 1 : 0) + 5, // stone + rope + garment + 2 foliage + pots + curtains + fence + wood
    stoneCurbBlocks: stonePlacements.length,
    fenceParts: fenceParts.length,
    clotheslines: clotheslineSpecs.length,
    garments: garmentTotal,
    hangingVineSprays: hangingCards.length,
    flowerbedCards: uprightCards.length,
    terracottaPots: potSpecs.length,
    benchesAndShutters: woodParts.length,
    curtainWindows: curtainParts.length,
    get quality() { return currentQuality; },
  };
  stats.drawCalls = [stoneMesh, fenceMesh, ropeMesh, garmentMesh, hangingFoliageMesh, uprightFoliageMesh, potMesh, woodMesh, curtainMesh].filter(Boolean).length;

  return {
    group,
    update,
    setQuality: applyQuality,
    stats,
  };
}
