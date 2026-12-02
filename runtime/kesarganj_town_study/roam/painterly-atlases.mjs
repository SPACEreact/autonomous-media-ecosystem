// Deterministic seeded offscreen canvas atlases & seamless weathering maps for Yoru Watercolor.
// Plain script module (no import/export or closing script tags) bundled by pack.py and lookdev_server.py.

const FOLIAGE_ATLAS_SPEC = Object.freeze([
  { index: 0, id: 'wild_grass_tuft', label: 'Wild grass tuft', col: 0, row: 0 },
  { index: 1, id: 'tall_wild_grass', label: 'Tall wild grass', col: 1, row: 0 },
  { index: 2, id: 'white_daisies', label: 'White daisies', col: 2, row: 0 },
  { index: 3, id: 'yellow_wildflowers', label: 'Yellow wildflowers', col: 3, row: 0 },
  { index: 4, id: 'orange_marigolds', label: 'Orange marigolds', col: 0, row: 1 },
  { index: 5, id: 'purple_village_flowers', label: 'Purple village flowers', col: 1, row: 1 },
  { index: 6, id: 'magenta_bougainvillea', label: 'Magenta bougainvillea spray', col: 2, row: 1 },
  { index: 7, id: 'woodland_fern', label: 'Woodland fern frond', col: 3, row: 1 },
  { index: 8, id: 'broad_leaf_weed', label: 'Broad-leaf weed', col: 0, row: 2 },
  { index: 9, id: 'clover_ground_cover', label: 'Clover ground cover', col: 1, row: 2 },
  { index: 10, id: 'fallen_leaves_twigs', label: 'Fallen leaves/twigs', col: 2, row: 2 },
  { index: 11, id: 'ivy_cluster', label: 'Ivy cluster', col: 3, row: 2 },
  { index: 12, id: 'hanging_marigold_garland', label: 'Hanging marigold garland', col: 0, row: 3 },
  { index: 13, id: 'riverside_reeds', label: 'Riverside reeds', col: 1, row: 3 },
  { index: 14, id: 'small_wildflowers', label: 'Small wildflowers', col: 2, row: 3 },
  { index: 15, id: 'dry_straw_debris', label: 'Dry straw/debris', col: 3, row: 3 },
]);

const CANOPY_ATLAS_SPEC = Object.freeze([
  { index: 0, id: 'banyan_cluster', label: 'Banyan layered leaf cluster', col: 0, row: 0 },
  { index: 1, id: 'neem_spray', label: 'Neem airy leaf spray', col: 1, row: 0 },
  { index: 2, id: 'mango_crown', label: 'Mango lush crown clump', col: 0, row: 1 },
  { index: 3, id: 'sunlit_edge_tuft', label: 'Sunlit edge foliage tuft', col: 1, row: 1 },
]);

function buildGridTileTable(specList, gridCols, gridRows, atlasPx, padPx) {
  const byId = {};
  const list = specList.map((entry) => {
    const u0 = entry.col / gridCols;
    const u1 = (entry.col + 1) / gridCols;
    // CanvasTexture uses flipY=true by default: canvas row 0 (top) maps to V in [1 - 1/rows, 1].
    const v1 = 1 - entry.row / gridRows;
    const v0 = 1 - (entry.row + 1) / gridRows;
    const padU = padPx / atlasPx;
    const padV = padPx / atlasPx;
    const tile = Object.freeze({
      index: entry.index,
      id: entry.id,
      label: entry.label,
      col: entry.col,
      row: entry.row,
      u0,
      v0,
      u1,
      v1,
      uMin: u0 + padU,
      vMin: v0 + padV,
      uMax: u1 - padU,
      vMax: v1 - padV,
      offset: Object.freeze([u0, v0]),
      repeat: Object.freeze([1 / gridCols, 1 / gridRows]),
      uCenter: (u0 + u1) * 0.5,
      vCenter: (v0 + v1) * 0.5,
    });
    byId[entry.id] = tile;
    return tile;
  });
  return { list: Object.freeze(list), byId: Object.freeze(byId) };
}

const FOLIAGE_ATLAS_TILES = buildGridTileTable(FOLIAGE_ATLAS_SPEC, 4, 4, 1024, 4);
const CANOPY_ATLAS_TILES = buildGridTileTable(CANOPY_ATLAS_SPEC, 2, 2, 1024, 6);

function getFoliageTileUV(idOrIndex) {
  if (typeof idOrIndex === 'number') {
    const idx = ((Math.floor(idOrIndex) % 16) + 16) % 16;
    return FOLIAGE_ATLAS_TILES.list[idx];
  }
  return FOLIAGE_ATLAS_TILES.byId[idOrIndex] || FOLIAGE_ATLAS_TILES.list[0];
}

function getCanopyTileUV(idOrIndex) {
  if (typeof idOrIndex === 'number') {
    const idx = ((Math.floor(idOrIndex) % 4) + 4) % 4;
    return CANOPY_ATLAS_TILES.list[idx];
  }
  return CANOPY_ATLAS_TILES.byId[idOrIndex] || CANOPY_ATLAS_TILES.list[0];
}

function makeSeededRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRand() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2Periodic(ix, iy, period, seed) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function periodicNoise2D(u, v, period, seed) {
  const gx = u * period;
  const gy = v * period;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2Periodic(x0, y0, period, seed);
  const b = hash2Periodic(x0 + 1, y0, period, seed);
  const c = hash2Periodic(x0, y0 + 1, period, seed);
  const d = hash2Periodic(x0 + 1, y0 + 1, period, seed);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

function periodicFbm2D(u, v, basePeriod, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += periodicNoise2D(u, v, period, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / (norm || 1);
}

function makeCanvas2D(w, h) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(w, h);
  }
  return null;
}

function configureAtlasTexture(tex, options = {}) {
  if (!tex) return tex;
  const isRepeat = Boolean(options.repeat);
  const isColor = Boolean(options.srgb);
  const anisotropy = Math.max(1, options.anisotropy || 1);
  if (typeof THREE !== 'undefined') {
    tex.wrapS = isRepeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = isRepeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  }
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function wrapDraw(ctx, size, fn) {
  for (let dy = -size; dy <= size; dy += size) {
    for (let dx = -size; dx <= size; dx += size) {
      ctx.save();
      ctx.translate(dx, dy);
      fn();
      ctx.restore();
    }
  }
}

function buildNormalFromHeight(heightField, size, strength, anisotropy) {
  const c = makeCanvas2D(size, size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const at = (x, y) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heightField[wy * size + wx];
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nz = 1.0;
      const len = Math.hypot(dx, dy, nz) || 1.0;
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  if (typeof THREE === 'undefined') return c;
  return configureAtlasTexture(new THREE.CanvasTexture(c), {
    repeat: true,
    srgb: false,
    anisotropy,
  });
}

function generateTerrainDetail(anisotropy) {
  const size = 512;
  const albedoCanvas = makeCanvas2D(size, size);
  const roughCanvas = makeCanvas2D(size, size);
  if (!albedoCanvas || !roughCanvas) {
    return { albedo: null, map: null, normalMap: null, roughnessMap: null };
  }

  const aCtx = albedoCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const aImg = aCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const baseSoil = periodicFbm2D(u, v, 6, 4, 101);
      const fineGrit = periodicFbm2D(u, v, 24, 3, 211);
      const warmDust = periodicFbm2D(u, v, 4, 3, 307);

      const hVal = baseSoil * 0.55 + fineGrit * 0.45;
      height[y * size + x] = hVal;

      const idx = (y * size + x) * 4;
      const shade = 0.84 + 0.24 * baseSoil + (fineGrit - 0.5) * 0.14;
      const r = Math.min(255, Math.max(0, Math.round((152 + 24 * warmDust) * shade)));
      const g = Math.min(255, Math.max(0, Math.round((129 + 18 * warmDust) * shade)));
      const b = Math.min(255, Math.max(0, Math.round((101 + 10 * warmDust) * shade)));
      aImg.data[idx] = r;
      aImg.data[idx + 1] = g;
      aImg.data[idx + 2] = b;
      aImg.data[idx + 3] = 255;

      const rough = Math.min(255, Math.max(150, Math.round(212 + (fineGrit - 0.5) * 34 - (warmDust - 0.5) * 18)));
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Seamless painterly gouache pebbles, fine gravel dabs, and dry leaf/root speckles
  const rng = makeSeededRng(42019);
  for (let i = 0; i < 160; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const rx = 2.2 + rng() * 5.2;
    const ry = rx * (0.55 + rng() * 0.4);
    const rot = rng() * Math.PI;
    const tone = rng();
    const fill =
      tone < 0.35
        ? `rgba(118, 99, 82, ${(0.28 + rng() * 0.25).toFixed(2)})`
        : tone < 0.72
          ? `rgba(182, 162, 134, ${(0.26 + rng() * 0.24).toFixed(2)})`
          : `rgba(146, 128, 96, ${(0.24 + rng() * 0.22).toFixed(2)})`;

    wrapDraw(aCtx, size, () => {
      aCtx.beginPath();
      aCtx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
      aCtx.fillStyle = fill;
      aCtx.fill();
      aCtx.strokeStyle = 'rgba(84, 68, 54, 0.22)';
      aCtx.lineWidth = 0.9;
      aCtx.stroke();
    });

    wrapDraw(rCtx, size, () => {
      rCtx.beginPath();
      rCtx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
      rCtx.fillStyle = 'rgba(182, 182, 182, 0.35)';
      rCtx.fill();
    });

    // Stamp pebble bump into heightfield seamlessly
    const ix0 = Math.floor(px - rx - 1);
    const ix1 = Math.ceil(px + rx + 1);
    const iy0 = Math.floor(py - rx - 1);
    const iy1 = Math.ceil(py + rx + 1);
    const bump = 0.14 + rng() * 0.12;
    for (let gy = iy0; gy <= iy1; gy++) {
      for (let gx = ix0; gx <= ix1; gx++) {
        const dx = (gx - px) / rx;
        const dy = (gy - py) / ry;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1) {
          const wx = ((gx % size) + size) % size;
          const wy = ((gy % size) + size) % size;
          height[wy * size + wx] += bump * (1 - d2);
        }
      }
    }
  }

  // Organic fallen leaf & twig flecks
  for (let i = 0; i < 85; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const len = 3 + rng() * 6;
    const ang = rng() * Math.PI * 2;
    const isLeaf = rng() > 0.35;
    wrapDraw(aCtx, size, () => {
      aCtx.save();
      aCtx.translate(px, py);
      aCtx.rotate(ang);
      if (isLeaf) {
        aCtx.beginPath();
        aCtx.moveTo(-len * 0.6, 0);
        aCtx.quadraticCurveTo(0, -len * 0.36, len * 0.6, 0);
        aCtx.quadraticCurveTo(0, len * 0.36, -len * 0.6, 0);
        aCtx.fillStyle = rng() > 0.5 ? 'rgba(136, 114, 62, 0.34)' : 'rgba(110, 122, 68, 0.30)';
        aCtx.fill();
      } else {
        aCtx.beginPath();
        aCtx.moveTo(-len, 0);
        aCtx.lineTo(len, (rng() - 0.5) * 2);
        aCtx.strokeStyle = 'rgba(92, 71, 52, 0.36)';
        aCtx.lineWidth = 1.2;
        aCtx.stroke();
      }
      aCtx.restore();
    });
  }

  const normalMap = buildNormalFromHeight(height, size, 2.2, anisotropy);
  if (typeof THREE === 'undefined') {
    return { albedo: albedoCanvas, map: albedoCanvas, normalMap, roughnessMap: roughCanvas };
  }
  const albedo = configureAtlasTexture(new THREE.CanvasTexture(albedoCanvas), {
    repeat: true,
    srgb: true,
    anisotropy,
  });
  const roughnessMap = configureAtlasTexture(new THREE.CanvasTexture(roughCanvas), {
    repeat: true,
    srgb: false,
    anisotropy,
  });
  return { albedo, map: albedo, normalMap, roughnessMap };
}

function drawTaperedBlade(ctx, x0, y0, ctrlX, ctrlY, tipX, tipY, baseWidth, colDark, colMid, colTip) {
  const dx = tipX - x0;
  const dy = tipY - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  const grad = ctx.createLinearGradient(x0, y0, tipX, tipY);
  grad.addColorStop(0.0, colDark);
  grad.addColorStop(0.55, colMid);
  grad.addColorStop(1.0, colTip);

  ctx.beginPath();
  ctx.moveTo(x0 - nx * baseWidth, y0 - ny * baseWidth);
  ctx.quadraticCurveTo(ctrlX - nx * baseWidth * 0.45, ctrlY - ny * baseWidth * 0.45, tipX, tipY);
  ctx.quadraticCurveTo(ctrlX + nx * baseWidth * 0.45, ctrlY + ny * baseWidth * 0.45, x0 + nx * baseWidth, y0 + ny * baseWidth);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(34, 52, 24, 0.34)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function drawGouachePetalBlossom(ctx, cx, cy, petals, radius, outerCol, innerCol, centerCol, rng) {
  ctx.save();
  ctx.translate(cx, cy);
  const rotOffset = rng() * Math.PI * 2;
  for (let p = 0; p < petals; p++) {
    const a = rotOffset + (p / petals) * Math.PI * 2 + (rng() - 0.5) * 0.14;
    const pr = radius * (0.85 + rng() * 0.28);
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(pr * 0.48, -pr * 0.44, pr, 0);
    ctx.quadraticCurveTo(pr * 0.48, pr * 0.44, 0, 0);
    const g = ctx.createLinearGradient(0, 0, pr, 0);
    g.addColorStop(0, innerCol);
    g.addColorStop(1, outerCol);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(58, 36, 28, 0.25)';
    ctx.lineWidth = 1.0;
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2.2, radius * 0.28), 0, Math.PI * 2);
  ctx.fillStyle = centerCol;
  ctx.fill();
  ctx.restore();
}

function drawMarigoldHead(ctx, cx, cy, r, rng, warmPalette = true) {
  const rings = 3;
  for (let ring = 0; ring < rings; ring++) {
    const count = 9 - ring * 2;
    const rr = r * (1.0 - ring * 0.26);
    const col =
      ring === 0
        ? warmPalette ? '#df6218' : '#e8781d'
        : ring === 1
          ? '#f59222'
          : '#ffbe3d';
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + ring * 0.4 + rng() * 0.25;
      const px = cx + Math.cos(a) * rr * 0.46;
      const py = cy + Math.sin(a) * rr * 0.46;
      ctx.beginPath();
      ctx.ellipse(px, py, rr * 0.44, rr * 0.30, a, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 44, 8, 0.28)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.22, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd55e';
  ctx.fill();
}

function drawLeafShape(ctx, cx, cy, len, width, angle, fillCol, veinCol) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.3, -width, len * 0.8, -width * 0.7, len, 0);
  ctx.bezierCurveTo(len * 0.8, width * 0.7, len * 0.3, width, 0, 0);
  ctx.fillStyle = fillCol;
  ctx.fill();
  ctx.strokeStyle = 'rgba(28, 44, 22, 0.32)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(len * 0.08, 0);
  ctx.lineTo(len * 0.86, 0);
  ctx.strokeStyle = veinCol;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

function paintFoliageTile(ctx, ox, oy, cellSize, index, rng) {
  const pad = 12;
  const w = cellSize - pad * 2;
  const h = cellSize - pad * 2;
  const cx = ox + cellSize * 0.5;
  const bottom = oy + cellSize - pad;
  const top = oy + pad;

  ctx.save();
  ctx.beginPath();
  ctx.rect(ox + 4, oy + 4, cellSize - 8, cellSize - 8);
  ctx.clip();

  switch (index) {
    case 0: {
      // 0: Wild grass tuft
      for (let i = 0; i < 15; i++) {
        const t = (i / 14) - 0.5;
        const bx = cx + t * w * 0.42 + (rng() - 0.5) * 8;
        const bend = t * w * 0.55 + (rng() - 0.5) * 16;
        const bh = h * (0.48 + (1 - Math.abs(t)) * 0.34 + rng() * 0.14);
        drawTaperedBlade(
          ctx,
          bx,
          bottom,
          bx + bend * 0.45,
          bottom - bh * 0.58,
          bx + bend,
          bottom - bh,
          4.2 + rng() * 2.4,
          '#395729',
          '#638c3c',
          '#9ebe58'
        );
      }
      break;
    }
    case 1: {
      // 1: Tall wild grass with feathery seed plumes
      for (let i = 0; i < 13; i++) {
        const t = (i / 12) - 0.5;
        const bx = cx + t * w * 0.30;
        const bend = t * w * 0.45 + (rng() - 0.5) * 18;
        const bh = h * (0.68 + rng() * 0.24);
        const tx = bx + bend;
        const ty = bottom - bh;
        drawTaperedBlade(
          ctx,
          bx,
          bottom,
          bx + bend * 0.4,
          bottom - bh * 0.55,
          tx,
          ty,
          3.4 + rng() * 1.8,
          '#3e5c2c',
          '#6f9542',
          '#b6c768'
        );
        if (i % 2 === 0) {
          for (let s = 0; s < 5; s++) {
            const sy = ty + s * 6;
            const sx = tx - bend * (s * 0.04);
            ctx.beginPath();
            ctx.ellipse(sx + (s % 2 ? 3 : -3), sy, 3.6, 1.8, t * 0.8, 0, Math.PI * 2);
            ctx.fillStyle = '#d8cb86';
            ctx.fill();
          }
        }
      }
      break;
    }
    case 2: {
      // 2: White daisies
      for (let i = 0; i < 8; i++) {
        const t = (i / 7) - 0.5;
        const bx = cx + t * w * 0.48;
        const tx = cx + t * w * 0.66 + (rng() - 0.5) * 12;
        const ty = top + h * (0.18 + rng() * 0.36);
        drawTaperedBlade(ctx, bx, bottom, (bx + tx) * 0.5, bottom - h * 0.35, tx, ty, 3.2, '#3a5b2c', '#5b823c', '#7ea34d');
        if (i % 2 === 0) drawLeafShape(ctx, bx, bottom - 22, 28, 7, -1.1 + t, '#577f39', '#83ab54');
        drawGouachePetalBlossom(ctx, tx, ty, 10, 15 + rng() * 5, '#ffffff', '#efe8d5', '#e9a825', rng);
      }
      break;
    }
    case 3: {
      // 3: Yellow wildflowers
      for (let i = 0; i < 9; i++) {
        const t = (i / 8) - 0.5;
        const bx = cx + t * w * 0.44;
        const tx = cx + t * w * 0.68 + (rng() - 0.5) * 10;
        const ty = top + h * (0.14 + rng() * 0.38);
        drawTaperedBlade(ctx, bx, bottom, (bx + tx) * 0.5, bottom - h * 0.36, tx, ty, 2.8, '#3f5f2b', '#63893c', '#89ad4e');
        drawGouachePetalBlossom(ctx, tx, ty, 6, 13 + rng() * 5, '#ffe047', '#f5b81d', '#b86814', rng);
      }
      break;
    }
    case 4: {
      // 4: Orange marigolds
      for (let i = 0; i < 6; i++) {
        const t = (i / 5) - 0.5;
        const bx = cx + t * w * 0.36;
        const tx = cx + t * w * 0.56 + (rng() - 0.5) * 10;
        const ty = top + h * (0.20 + (i % 2) * 0.16 + rng() * 0.1);
        drawTaperedBlade(ctx, bx, bottom, (bx + tx) * 0.5, bottom - h * 0.3, tx, ty, 4.0, '#375827', '#537e35', '#769e47');
        drawLeafShape(ctx, (bx + tx) * 0.5, (bottom + ty) * 0.5, 32, 8, t > 0 ? -0.5 : -2.6, '#4c7733', '#7ca44e');
        drawMarigoldHead(ctx, tx, ty, 21 + rng() * 5, rng, true);
      }
      break;
    }
    case 5: {
      // 5: Purple village flowers
      for (let i = 0; i < 8; i++) {
        const t = (i / 7) - 0.5;
        const bx = cx + t * w * 0.42;
        const tx = cx + t * w * 0.64 + (rng() - 0.5) * 14;
        const ty = top + h * (0.16 + rng() * 0.38);
        drawTaperedBlade(ctx, bx, bottom, (bx + tx) * 0.5, bottom - h * 0.36, tx, ty, 3.0, '#3d5c32', '#5c8245', '#7ea35b');
        drawGouachePetalBlossom(ctx, tx, ty, 5, 14 + rng() * 5, '#9d6fe0', '#7044b8', '#f6d860', rng);
      }
      break;
    }
    case 6: {
      // 6: Magenta bougainvillea spray
      const bx = ox + pad + 18;
      const by = bottom - 14;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(cx - 10, oy + cellSize * 0.48, ox + cellSize - pad - 18, top + 28);
      ctx.strokeStyle = '#5c4632';
      ctx.lineWidth = 4.2;
      ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const f = 0.12 + (i / 11) * 0.82;
        const px = bx + (ox + cellSize - pad - 18 - bx) * f + (rng() - 0.5) * 26;
        const py = by + (top + 28 - by) * f + (rng() - 0.5) * 28;
        drawLeafShape(ctx, px, py, 24, 9, rng() * Math.PI * 2, '#4a7532', '#739f4c');
        drawGouachePetalBlossom(ctx, px + (rng() - 0.5) * 14, py + (rng() - 0.5) * 14, 3, 15 + rng() * 5, '#e22a7a', '#b31b5c', '#fff3c4', rng);
      }
      break;
    }
    case 7: {
      // 7: Woodland fern frond
      for (let frond = -1; frond <= 1; frond++) {
        const sway = frond * 48;
        const len = h * (frond === 0 ? 0.90 : 0.74);
        ctx.beginPath();
        ctx.moveTo(cx, bottom);
        ctx.quadraticCurveTo(cx + sway * 0.4, bottom - len * 0.55, cx + sway, bottom - len);
        ctx.strokeStyle = '#476e2e';
        ctx.lineWidth = 3.0;
        ctx.stroke();
        const steps = 11;
        for (let s = 1; s <= steps; s++) {
          const u = s / (steps + 1);
          const sx = cx + sway * u * u * 0.8 + sway * u * 0.2;
          const sy = bottom - len * u;
          const pinnaLen = (1 - u * 0.72) * 34;
          drawLeafShape(ctx, sx, sy, pinnaLen, 5.2, -0.35 + frond * 0.25, '#598738', '#83ad52');
          drawLeafShape(ctx, sx, sy, pinnaLen, 5.2, Math.PI + 0.35 + frond * 0.25, '#4d7a31', '#78a24a');
        }
      }
      break;
    }
    case 8: {
      // 8: Broad-leaf weed
      for (let i = 0; i < 6; i++) {
        const ang = -Math.PI * 0.5 + ((i / 5) - 0.5) * 1.9 + (rng() - 0.5) * 0.15;
        const len = h * (0.48 + rng() * 0.32);
        const wid = 18 + rng() * 10;
        drawLeafShape(ctx, cx, bottom - 8, len, wid, ang, i % 2 ? '#4d7b34' : '#659442', '#97be64');
      }
      break;
    }
    case 9: {
      // 9: Clover ground cover
      for (let i = 0; i < 14; i++) {
        const px = cx + (rng() - 0.5) * w * 0.72;
        const py = oy + cellSize * 0.52 + (rng() - 0.5) * h * 0.56;
        const r = 10 + rng() * 6;
        for (let l = 0; l < 3; l++) {
          const a = (l / 3) * Math.PI * 2 + rng() * 0.4;
          ctx.beginPath();
          ctx.arc(px + Math.cos(a) * r * 0.62, py + Math.sin(a) * r * 0.62, r * 0.56, 0, Math.PI * 2);
          ctx.fillStyle = l === 0 ? '#5c8c3d' : '#4a7731';
          ctx.fill();
          ctx.strokeStyle = 'rgba(30, 50, 22, 0.28)';
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
      }
      break;
    }
    case 10: {
      // 10: Fallen leaves & twigs
      for (let i = 0; i < 6; i++) {
        const x1 = cx + (rng() - 0.5) * w * 0.65;
        const y1 = oy + cellSize * 0.5 + (rng() - 0.5) * h * 0.55;
        const ang = rng() * Math.PI;
        const len = 26 + rng() * 34;
        ctx.beginPath();
        ctx.moveTo(x1 - Math.cos(ang) * len * 0.5, y1 - Math.sin(ang) * len * 0.5);
        ctx.lineTo(x1 + Math.cos(ang) * len * 0.5, y1 + Math.sin(ang) * len * 0.5);
        ctx.strokeStyle = '#6b4e35';
        ctx.lineWidth = 2.6 + rng() * 1.6;
        ctx.stroke();
      }
      const leafCols = ['#b87735', '#c9933c', '#8c552c', '#9c833f'];
      for (let i = 0; i < 11; i++) {
        const lx = cx + (rng() - 0.5) * w * 0.68;
        const ly = oy + cellSize * 0.5 + (rng() - 0.5) * h * 0.62;
        drawLeafShape(ctx, lx, ly, 24 + rng() * 14, 8 + rng() * 4, rng() * Math.PI * 2, leafCols[i % leafCols.length], '#6c4524');
      }
      break;
    }
    case 11: {
      // 11: Ivy cluster (lush organic multi-scale overlapping leaves & winding curved tendrils)
      const vinePaths = [
        { x0: cx - 54, y0: top + 12, cx1: cx - 18, cy1: top + 78, x1: cx - 36, y1: bottom - 18 },
        { x0: cx + 10, y0: top + 8, cx1: cx - 22, cy1: oy + cellSize * 0.48, x1: cx + 28, y1: bottom - 14 },
        { x0: cx + 48, y0: top + 20, cx1: cx + 12, cy1: oy + cellSize * 0.56, x1: cx + 4, y1: bottom - 26 },
        { x0: cx - 28, y0: top + 46, cx1: cx + 24, cy1: oy + cellSize * 0.44, x1: cx + 52, y1: oy + cellSize * 0.72 },
      ];
      const ivyCols = ['#2f5a25', '#3d7030', '#4f853a', '#639b44', '#38632a'];
      for (const vp of vinePaths) {
        ctx.beginPath();
        ctx.moveTo(vp.x0, vp.y0);
        ctx.quadraticCurveTo(vp.cx1, vp.cy1, vp.x1, vp.y1);
        ctx.strokeStyle = 'rgba(62, 82, 38, 0.78)';
        ctx.lineWidth = 2.0 + rng() * 1.4;
        ctx.stroke();
        const leafCount = 9 + Math.floor(rng() * 4);
        for (let k = 0; k < leafCount; k++) {
          const t = 0.06 + (k / leafCount) * 0.88 + (rng() - 0.5) * 0.05;
          const u = 1 - t;
          const px = u * u * vp.x0 + 2 * u * t * vp.cx1 + t * t * vp.x1;
          const py = u * u * vp.y0 + 2 * u * t * vp.cy1 + t * t * vp.y1;
          const side = rng() > 0.5 ? 1 : -1;
          const spread = 5 + rng() * 16;
          const lx = px + side * spread + (rng() - 0.5) * 8;
          const ly = py + (rng() - 0.5) * 14;
          const len = 18 + rng() * 18;
          const wid = len * (0.44 + rng() * 0.18);
          const ang = (side > 0 ? 0.4 : Math.PI - 0.4) + (rng() - 0.5) * 1.1;
          const fill = ivyCols[Math.floor(rng() * ivyCols.length)];
          drawLeafShape(ctx, lx, ly, len, wid, ang, fill, '#89b45b');
        }
      }
      // Extra dense foliage dabs in cluster center so silhouette feels lush & cohesive
      for (let d = 0; d < 10; d++) {
        const lx = cx + (rng() - 0.5) * w * 0.52;
        const ly = oy + cellSize * 0.48 + (rng() - 0.5) * h * 0.58;
        const len = 16 + rng() * 15;
        drawLeafShape(ctx, lx, ly, len, len * 0.52, rng() * Math.PI * 2, ivyCols[d % ivyCols.length], '#95bd67');
      }
      break;
    }
    case 12: {
      // 12: Hanging marigold garland (toran strand anchored from top)
      ctx.beginPath();
      ctx.moveTo(cx, top + 4);
      ctx.lineTo(cx, bottom - 18);
      ctx.strokeStyle = '#48682d';
      ctx.lineWidth = 3.2;
      ctx.stroke();
      for (let k = 0; k < 6; k++) {
        const gy = top + 22 + k * 34;
        if (k % 2 === 0) {
          drawLeafShape(ctx, cx, gy, 24, 8, -0.3, '#4c7a32', '#7da64d');
          drawLeafShape(ctx, cx, gy, 24, 8, Math.PI + 0.3, '#4c7a32', '#7da64d');
        }
        drawMarigoldHead(ctx, cx + (rng() - 0.5) * 6, gy, k === 5 ? 16 : 20, rng, k % 2 === 0);
      }
      break;
    }
    case 13: {
      // 13: Riverside reeds
      for (let i = 0; i < 11; i++) {
        const t = (i / 10) - 0.5;
        const bx = cx + t * w * 0.36;
        const tx = bx + t * w * 0.34 + (rng() - 0.5) * 14;
        const ty = top + h * (0.06 + rng() * 0.24);
        drawTaperedBlade(ctx, bx, bottom, (bx + tx) * 0.5, bottom - h * 0.45, tx, ty, 3.6, '#33532b', '#567c3b', '#87a656');
        if (i === 2 || i === 5 || i === 8) {
          ctx.save();
          ctx.translate(tx, ty + 18);
          ctx.rotate(t * 0.35);
          ctx.beginPath();
          ctx.ellipse(0, 0, 5.5, 19, 0, 0, Math.PI * 2);
          ctx.fillStyle = '#5c3c24';
          ctx.fill();
          ctx.restore();
        }
      }
      break;
    }
    case 14: {
      // 14: Small wildflowers (mixed pastel meadow)
      const cols = [
        ['#fff3d4', '#f2cf78', '#d97e26'],
        ['#f5c0d2', '#de7a9e', '#ffe066'],
        ['#bfd7f8', '#7ba4dc', '#ffe36e'],
      ];
      for (let i = 0; i < 11; i++) {
        const t = (i / 10) - 0.5;
        const bx = cx + t * w * 0.54;
        const tx = cx + t * w * 0.68 + (rng() - 0.5) * 12;
        const ty = top + h * (0.26 + rng() * 0.38);
        drawTaperedBlade(ctx, bx, bottom, (bx + tx) * 0.5, bottom - h * 0.28, tx, ty, 2.5, '#3d5f2d', '#628a40', '#8ab056');
        const pal = cols[i % cols.length];
        drawGouachePetalBlossom(ctx, tx, ty, 5, 9 + rng() * 4, pal[0], pal[1], pal[2], rng);
      }
      break;
    }
    case 15:
    default: {
      // 15: Dry straw & debris
      for (let i = 0; i < 16; i++) {
        const t = (i / 15) - 0.5;
        const bx = cx + t * w * 0.54 + (rng() - 0.5) * 14;
        const bend = (rng() - 0.5) * 58;
        const bh = h * (0.34 + rng() * 0.42);
        drawTaperedBlade(
          ctx,
          bx,
          bottom,
          bx + bend * 0.4,
          bottom - bh * 0.52,
          bx + bend,
          bottom - bh,
          2.6 + rng() * 1.4,
          '#7b6236',
          '#ad8f4c',
          '#d8bd74'
        );
      }
      break;
    }
  }
  ctx.restore();
}

function generateFoliageAtlas(anisotropy) {
  const size = 1024;
  const cell = 256;
  const canvas = makeCanvas2D(size, size);
  if (!canvas) {
    return { map: null, tiles: FOLIAGE_ATLAS_TILES };
  }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const rng = makeSeededRng(7331);
  for (const spec of FOLIAGE_ATLAS_SPEC) {
    paintFoliageTile(ctx, spec.col * cell, spec.row * cell, cell, spec.index, rng);
  }
  if (typeof THREE === 'undefined') {
    return { map: canvas, tiles: FOLIAGE_ATLAS_TILES };
  }
  const map = configureAtlasTexture(new THREE.CanvasTexture(canvas), {
    repeat: false,
    srgb: true,
    anisotropy,
  });
  return { map, tiles: FOLIAGE_ATLAS_TILES };
}

function paintCanopyClump(ctx, nCtx, ox, oy, cell, variant, rng) {
  const cx = ox + cell * 0.5;
  const cy = oy + cell * 0.5;
  const rad = cell * 0.36;

  // Sub-lobes forming an organic gouache silhouette
  const lobes =
    variant === 0
      ? [
          [0, 0, 1.0],
          [-0.48, 0.14, 0.72],
          [0.50, 0.10, 0.70],
          [-0.22, -0.42, 0.68],
          [0.26, -0.36, 0.65],
        ]
      : variant === 1
        ? [
            [0, -0.1, 0.85],
            [-0.55, 0.05, 0.62],
            [0.52, -0.18, 0.64],
            [0.05, 0.42, 0.58],
            [-0.30, -0.48, 0.52],
          ]
        : variant === 2
          ? [
              [0, 0.04, 1.05],
              [-0.42, -0.22, 0.74],
              [0.44, -0.18, 0.72],
              [-0.28, 0.38, 0.62],
              [0.32, 0.35, 0.60],
            ]
          : [
              [0.08, -0.04, 0.88],
              [-0.48, -0.24, 0.64],
              [0.52, 0.16, 0.62],
              [-0.18, 0.36, 0.58],
              [0.24, -0.44, 0.54],
            ];

  const count = variant === 1 ? 115 : 145;
  for (let i = 0; i < count; i++) {
    const lobe = lobes[i % lobes.length];
    const ang = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * rad * lobe[2] * 0.72;
    const lx = cx + lobe[0] * rad + Math.cos(ang) * dist;
    const ly = cy + lobe[1] * rad + Math.sin(ang) * dist;
    const rx = 18 + rng() * (variant === 1 ? 14 : 22);
    const ry = rx * (0.48 + rng() * 0.32);
    const rot = rng() * Math.PI;
    // Upper canopy dabs get brighter warm sage/olive so instance tinting shines
    const sunMix = Math.max(0, Math.min(1, 1 - (ly - (cy - rad)) / (rad * 2)));
    const r = Math.round(108 + sunMix * 74 + (rng() - 0.5) * 18);
    const g = Math.round(138 + sunMix * 68 + (rng() - 0.5) * 18);
    const b = Math.round(78 + sunMix * 36 + (rng() - 0.5) * 14);
    const a = 0.86 + rng() * 0.14;

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${r},${g},${b},${a.toFixed(2)})`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(42, 62, 32, 0.20)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();

    if (nCtx) {
      const nx = Math.max(-0.85, Math.min(0.85, (lx - cx) / rad));
      const ny = Math.max(-0.85, Math.min(0.85, (cy - ly) / rad));
      const nz = Math.sqrt(Math.max(0.1, 1 - nx * nx - ny * ny));
      const nr = Math.round((nx * 0.5 + 0.5) * 255);
      const ng = Math.round((ny * 0.5 + 0.5) * 255);
      const nb = Math.round((nz * 0.5 + 0.5) * 255);
      nCtx.save();
      nCtx.translate(lx, ly);
      nCtx.rotate(rot);
      nCtx.beginPath();
      nCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      nCtx.fillStyle = `rgb(${nr},${ng},${nb})`;
      nCtx.fill();
      nCtx.restore();
    }
  }
}

function generateCanopyAtlas(anisotropy) {
  const size = 1024;
  const cell = 512;
  const canvas = makeCanvas2D(size, size);
  const normCanvas = makeCanvas2D(size, size);
  if (!canvas) {
    return { map: null, normalMap: null, tiles: CANOPY_ATLAS_TILES };
  }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  let nCtx = null;
  if (normCanvas) {
    nCtx = normCanvas.getContext('2d');
    nCtx.fillStyle = 'rgb(128, 128, 255)';
    nCtx.fillRect(0, 0, size, size);
  }
  const rng = makeSeededRng(99173);
  for (const spec of CANOPY_ATLAS_SPEC) {
    paintCanopyClump(ctx, nCtx, spec.col * cell, spec.row * cell, cell, spec.index, rng);
  }
  if (typeof THREE === 'undefined') {
    return { map: canvas, normalMap: normCanvas, tiles: CANOPY_ATLAS_TILES };
  }
  const map = configureAtlasTexture(new THREE.CanvasTexture(canvas), {
    repeat: false,
    srgb: true,
    anisotropy,
  });
  const normalMap = normCanvas
    ? configureAtlasTexture(new THREE.CanvasTexture(normCanvas), {
        repeat: false,
        srgb: false,
        anisotropy,
      })
    : null;
  return { map, normalMap, tiles: CANOPY_ATLAS_TILES };
}

function generateWeatheringMaps(anisotropy) {
  const size = 512;
  const mossCanvas = makeCanvas2D(size, size);
  const dampCanvas = makeCanvas2D(size, size);
  const masonryCanvas = makeCanvas2D(size, size);
  const roofCanvas = makeCanvas2D(size, size);
  if (!mossCanvas || !dampCanvas || !masonryCanvas || !roofCanvas) {
    return { mossMask: null, dampStreaks: null, agedMasonry: null, weatheredRoof: null };
  }

  // 1. Seamless painterly moss patch mask
  const mCtx = mossCanvas.getContext('2d');
  const mImg = mCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = periodicFbm2D(u, v, 5, 4, 503);
      const micro = periodicFbm2D(u, v, 20, 3, 607);
      const lichen = periodicNoise2D(u, v, 36, 709);
      const mask = Math.max(0, Math.min(1, (macro * 0.72 + micro * 0.28 - 0.34) * 2.15));
      const idx = (y * size + x) * 4;
      mImg.data[idx] = Math.round(mask * 255);
      mImg.data[idx + 1] = Math.round(Math.min(1, mask * (0.75 + 0.4 * micro)) * 255);
      mImg.data[idx + 2] = Math.round((lichen > 0.76 ? (lichen - 0.76) * 4.0 : 0) * mask * 255);
      mImg.data[idx + 3] = 255;
    }
  }
  mCtx.putImageData(mImg, 0, 0);

  // 2. Seamless vertical damp / monsoon water-stain streaks
  const dCtx = dampCanvas.getContext('2d');
  const dImg = dCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const colStreak = periodicFbm2D(u, v * 0.2, 14, 3, 811);
      const fineStreak = periodicFbm2D(u, v * 0.35, 32, 2, 919);
      const tide = periodicFbm2D(u, v, 6, 3, 1021);
      const damp = Math.max(0, Math.min(1, (colStreak * 0.65 + fineStreak * 0.35 - 0.32) * 1.9));
      const rim = Math.max(0, Math.min(1, 1 - Math.abs(tide - 0.52) * 8.0));
      const idx = (y * size + x) * 4;
      dImg.data[idx] = Math.round(damp * 255);
      dImg.data[idx + 1] = Math.round(rim * 255);
      dImg.data[idx + 2] = Math.round(damp * (0.5 + 0.5 * tide) * 255);
      dImg.data[idx + 3] = 255;
    }
  }
  dCtx.putImageData(dImg, 0, 0);

  // 3. Seamless aged exposed masonry / brick under-layer
  const bCtx = masonryCanvas.getContext('2d');
  bCtx.fillStyle = '#b9ad97'; // aged lime mortar base
  bCtx.fillRect(0, 0, size, size);
  const bRng = makeSeededRng(8841);
  const rows = 12;
  const cols = 6;
  const rowH = size / rows;
  const colW = size / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = 0; c < cols; c++) {
      const bx = (c * colW + offset) % size;
      const by = r * rowH;
      const bw = colW - 5;
      const bh = rowH - 4.5;
      const warm = bRng();
      const cr = Math.round(148 + warm * 46 + (bRng() - 0.5) * 14);
      const cg = Math.round(86 + warm * 28 + (bRng() - 0.5) * 12);
      const cb = Math.round(64 + warm * 18 + (bRng() - 0.5) * 10);
      wrapDraw(bCtx, size, () => {
        bCtx.fillStyle = `rgb(${cr},${cg},${cb})`;
        bCtx.beginPath();
        bCtx.roundRect ? bCtx.roundRect(bx + 2, by + 2, bw, bh, 3) : bCtx.rect(bx + 2, by + 2, bw, bh);
        bCtx.fill();
        bCtx.strokeStyle = 'rgba(78, 52, 40, 0.36)';
        bCtx.lineWidth = 1.2;
        bCtx.stroke();
        // Gouache pigment blotch on brick face
        bCtx.fillStyle = `rgba(222, 198, 165, ${(0.08 + bRng() * 0.14).toFixed(2)})`;
        bCtx.fillRect(bx + 6, by + 5, bw * 0.55, bh * 0.35);
      });
    }
  }

  // 4. Seamless weathered roof-tile variation (khaprel clay tiles)
  const rCtx = roofCanvas.getContext('2d');
  rCtx.fillStyle = '#8b4d37';
  rCtx.fillRect(0, 0, size, size);
  const rRng = makeSeededRng(9931);
  const tileRows = 10;
  const tileCols = 12;
  const tH = size / tileRows;
  const tW = size / tileCols;
  for (let r = 0; r < tileRows; r++) {
    for (let c = 0; c < tileCols; c++) {
      const tx = c * tW;
      const ty = r * tH;
      const sun = rRng();
      const cr = Math.round(138 + sun * 52 + (rRng() - 0.5) * 16);
      const cg = Math.round(74 + sun * 34 + (rRng() - 0.5) * 14);
      const cb = Math.round(52 + sun * 22 + (rRng() - 0.5) * 10);
      wrapDraw(rCtx, size, () => {
        const grad = rCtx.createLinearGradient(tx, ty, tx + tW, ty);
        grad.addColorStop(0.0, `rgb(${Math.max(40, cr - 28)},${Math.max(30, cg - 18)},${Math.max(20, cb - 12)})`);
        grad.addColorStop(0.45, `rgb(${cr},${cg},${cb})`);
        grad.addColorStop(1.0, `rgb(${Math.max(40, cr - 18)},${Math.max(30, cg - 12)},${Math.max(20, cb - 8)})`);
        rCtx.fillStyle = grad;
        rCtx.beginPath();
        rCtx.moveTo(tx + 1, ty);
        rCtx.lineTo(tx + tW - 1, ty);
        rCtx.lineTo(tx + tW - 2, ty + tH - 3);
        rCtx.quadraticCurveTo(tx + tW * 0.5, ty + tH + 3, tx + 2, ty + tH - 3);
        rCtx.closePath();
        rCtx.fill();
        rCtx.strokeStyle = 'rgba(46, 26, 20, 0.34)';
        rCtx.lineWidth = 1.2;
        rCtx.stroke();
        if (rRng() > 0.72) {
          rCtx.fillStyle = 'rgba(84, 102, 56, 0.24)';
          rCtx.beginPath();
          rCtx.arc(tx + tW * 0.35, ty + tH * 0.6, 5 + rRng() * 5, 0, Math.PI * 2);
          rCtx.fill();
        }
      });
    }
  }

  if (typeof THREE === 'undefined') {
    return {
      mossMask: mossCanvas,
      dampStreaks: dampCanvas,
      agedMasonry: masonryCanvas,
      weatheredRoof: roofCanvas,
    };
  }

  return {
    mossMask: configureAtlasTexture(new THREE.CanvasTexture(mossCanvas), {
      repeat: true,
      srgb: false,
      anisotropy,
    }),
    dampStreaks: configureAtlasTexture(new THREE.CanvasTexture(dampCanvas), {
      repeat: true,
      srgb: false,
      anisotropy,
    }),
    agedMasonry: configureAtlasTexture(new THREE.CanvasTexture(masonryCanvas), {
      repeat: true,
      srgb: true,
      anisotropy,
    }),
    weatheredRoof: configureAtlasTexture(new THREE.CanvasTexture(roofCanvas), {
      repeat: true,
      srgb: true,
      anisotropy,
    }),
  };
}

function createPainterlyAtlases(renderer = null, envConfig = null) {
  const presetAniso =
    envConfig && envConfig.preset && Number.isFinite(envConfig.preset.anisotropyCap)
      ? envConfig.preset.anisotropyCap
      : 4;
  const hwMaxAniso =
    renderer &&
    renderer.capabilities &&
    typeof renderer.capabilities.getMaxAnisotropy === 'function'
      ? renderer.capabilities.getMaxAnisotropy()
      : 4;
  const anisotropy = Math.max(1, Math.min(presetAniso, hwMaxAniso || 1));

  const terrainDetail = generateTerrainDetail(anisotropy);
  const foliageAtlas = generateFoliageAtlas(anisotropy);
  const canopyAtlas = generateCanopyAtlas(anisotropy);
  const weatheringMaps = generateWeatheringMaps(anisotropy);

  function dispose() {
    const all = [
      terrainDetail.albedo,
      terrainDetail.normalMap,
      terrainDetail.roughnessMap,
      foliageAtlas.map,
      canopyAtlas.map,
      canopyAtlas.normalMap,
      weatheringMaps.mossMask,
      weatheringMaps.dampStreaks,
      weatheringMaps.agedMasonry,
      weatheringMaps.weatheredRoof,
    ];
    for (const tex of all) {
      if (tex && typeof tex.dispose === 'function') tex.dispose();
    }
  }

  return {
    anisotropy,
    terrainDetail,
    foliageAtlas,
    canopyAtlas,
    weatheringMaps,
    getFoliageTileUV,
    getCanopyTileUV,
    dispose,
  };
}
