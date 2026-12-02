// Procedural 300gsm cold-press paper substrate, wet-on-wet watercolor washes, and 4x2 cut-paper botanical atlas.
// Plain script module (no import/export or closing script tags) bundled by pack.py and lookdev_server.py.

const PAPER_BOTANICAL_SPEC = Object.freeze([
  { index: 0, id: 'grass_fan', label: 'Scalloped watercolor grass blade fan', col: 0, row: 0 },
  { index: 1, id: 'white_daisies', label: 'Bold white watercolor daisies cluster', col: 1, row: 0 },
  { index: 2, id: 'orange_marigolds', label: 'Lush orange/gold watercolor marigold cluster', col: 2, row: 0 },
  { index: 3, id: 'lavender_spikes', label: 'Tall lavender-purple watercolor flower spikes', col: 3, row: 0 },
  { index: 4, id: 'magenta_bougainvillea', label: 'Cascading magenta/rose bougainvillea paper spray', col: 0, row: 1 },
  { index: 5, id: 'fern_ivy_spray', label: 'Painted green watercolor fern & ivy spray', col: 1, row: 1 },
  { index: 6, id: 'meadow_wildflowers', label: 'Mixed pink/yellow meadow wildflower paper cluster', col: 2, row: 1 },
  { index: 7, id: 'fallen_leaves', label: 'Painted golden-amber fallen paper leaves cluster', col: 3, row: 1 },
]);

const PAPER_CANOPY_SPEC = Object.freeze([
  { index: 0, id: 'sunlit_chartreuse_cluster', label: 'Sunlit chartreuse watercolor foliage rosette', col: 0, row: 0 },
  { index: 1, id: 'sage_mid_rosette', label: 'Olive-sage mid-crown watercolor foliage cluster', col: 1, row: 0 },
  { index: 2, id: 'viridian_shade_bough', label: 'Cool viridian-teal shaded watercolor bough', col: 0, row: 1 },
  { index: 3, id: 'warm_banyan_spray', label: 'Dappled warm banyan watercolor leaf spray', col: 1, row: 1 },
]);

function buildAtlasTileTable(specList, cols, rows, atlasPx, padPx) {
  const byId = {};
  const list = specList.map((entry) => {
    const u0 = entry.col / cols;
    const u1 = (entry.col + 1) / cols;
    // CanvasTexture uses flipY=true by default: canvas row 0 (top) maps to upper V.
    const v1 = 1 - entry.row / rows;
    const v0 = 1 - (entry.row + 1) / rows;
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
      repeat: Object.freeze([1 / cols, 1 / rows]),
      uCenter: (u0 + u1) * 0.5,
      vCenter: (v0 + v1) * 0.5,
    });
    byId[entry.id] = tile;
    return tile;
  });
  return { list: Object.freeze(list), byId: Object.freeze(byId) };
}

const PAPER_BOTANICAL_TILES = buildAtlasTileTable(PAPER_BOTANICAL_SPEC, 4, 2, 1024, 6);
const PAPER_CANOPY_TILES = buildAtlasTileTable(PAPER_CANOPY_SPEC, 2, 2, 1024, 8);

function getPaperBotanicalUV(idOrIndex) {
  if (typeof idOrIndex === 'number' && Number.isFinite(idOrIndex)) {
    const idx = ((Math.floor(idOrIndex) % 8) + 8) % 8;
    return PAPER_BOTANICAL_TILES.list[idx];
  }
  const key = String(idOrIndex || '').trim().toLowerCase();
  if (PAPER_BOTANICAL_TILES.byId[key]) return PAPER_BOTANICAL_TILES.byId[key];
  const fuzzy = PAPER_BOTANICAL_TILES.list.find((t) => t.id.includes(key) || key.includes(t.id));
  return fuzzy || PAPER_BOTANICAL_TILES.list[0];
}

function getPaperCanopyUV(idOrIndex) {
  if (typeof idOrIndex === 'number' && Number.isFinite(idOrIndex)) {
    const idx = ((Math.floor(idOrIndex) % 4) + 4) % 4;
    return PAPER_CANOPY_TILES.list[idx];
  }
  const key = String(idOrIndex || '').trim().toLowerCase();
  if (PAPER_CANOPY_TILES.byId[key]) return PAPER_CANOPY_TILES.byId[key];
  const fuzzy = PAPER_CANOPY_TILES.list.find((t) => t.id.includes(key) || key.includes(t.id));
  return fuzzy || PAPER_CANOPY_TILES.list[0];
}

function ptMakeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRand() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ptMakeCanvas2D(w, h) {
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

function ptConfigureTex(tex, { repeat = true, srgb = true, anisotropy = 4, flipY = true } = {}) {
  if (!tex) return tex;
  if (typeof THREE !== 'undefined') {
    tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  }
  tex.flipY = flipY;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.max(1, anisotropy || 1);
  tex.needsUpdate = true;
  return tex;
}

function ptHash2(ix, iy, px, py, seed) {
  const x = ((ix % px) + px) % px;
  const y = ((iy % py) + py) % py;
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function ptFillPeriodicNoise(out, size, periodX, periodY, octaves, seed, shearSlope = 0) {
  const area = size * size;
  out.fill(0);
  let amp = 0.5;
  let norm = 0;
  let px = Math.max(2, Math.round(periodX));
  let py = Math.max(2, Math.round(periodY));

  const gx0Arr = new Int32Array(size);
  const gx1Arr = new Int32Array(size);
  const sxArr = new Float32Array(size);

  for (let oct = 0; oct < octaves; oct++) {
    const s = seed + oct * 97;
    const grid = new Float32Array(px * py);
    for (let gy = 0; gy < py; gy++) {
      const rOff = gy * px;
      for (let gx = 0; gx < px; gx++) {
        let h = (gx * 374761393 + gy * 668265263 + s * 1442695041) | 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        grid[rOff + gx] = ((h ^ (h >>> 16)) >>> 0) / 4294967295;
      }
    }

    for (let x = 0; x < size; x++) {
      const gx = (x / size) * px;
      const x0 = Math.floor(gx);
      const fx = gx - x0;
      gx0Arr[x] = ((x0 % px) + px) % px;
      gx1Arr[x] = (gx0Arr[x] + 1) % px;
      sxArr[x] = fx * fx * (3 - 2 * fx);
    }

    for (let y = 0; y < size; y++) {
      const gy = (y / size) * py;
      const y0 = Math.floor(gy);
      const fy = gy - y0;
      const sy = fy * fy * (3 - 2 * fy);
      const wy0 = (((y0 % py) + py) % py) * px;
      const wy1 = (((y0 + 1) % py) % py) * px;
      const row = y * size;
      if (shearSlope === 0) {
        for (let x = 0; x < size; x++) {
          const ix0 = gx0Arr[x];
          const ix1 = gx1Arr[x];
          const fx = sxArr[x];
          const a = grid[wy0 + ix0];
          const b = grid[wy0 + ix1];
          const c = grid[wy1 + ix0];
          const d = grid[wy1 + ix1];
          const val = (a + (b - a) * fx) * (1 - sy) + (c + (d - c) * fx) * sy;
          out[row + x] += val * amp;
        }
      } else {
        const sh = ((shearSlope * y) % px + px) % px;
        for (let x = 0; x < size; x++) {
          let ix0 = gx0Arr[x] + sh;
          if (ix0 >= px) ix0 -= px;
          let ix1 = ix0 + 1;
          if (ix1 >= px) ix1 -= px;
          const fx = sxArr[x];
          const a = grid[wy0 + ix0];
          const b = grid[wy0 + ix1];
          const c = grid[wy1 + ix0];
          const d = grid[wy1 + ix1];
          const val = (a + (b - a) * fx) * (1 - sy) + (c + (d - c) * fx) * sy;
          out[row + x] += val * amp;
        }
      }
    }
    norm += amp;
    amp *= 0.5;
    px *= 2;
    py *= 2;
  }
  const inv = 1 / (norm || 1);
  for (let i = 0; i < area; i++) {
    out[i] *= inv;
  }
  return out;
}

function ptSmoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / Math.max(1e-6, e1 - e0)));
  return t * t * (3 - 2 * t);
}

function ptWrapStroke(ctx, size, fn, cx, cy, pad) {
  const hasBounds = typeof cx === 'number' && typeof cy === 'number' && typeof pad === 'number';
  for (let dy = -size; dy <= size; dy += size) {
    if (hasBounds && (cy + pad + dy < 0 || cy - pad + dy > size)) continue;
    for (let dx = -size; dx <= size; dx += size) {
      if (hasBounds && (cx + pad + dx < 0 || cx - pad + dx > size)) continue;
      ctx.save();
      ctx.translate(dx, dy);
      fn();
      ctx.restore();
    }
  }
}

function ptBuildColdPressSubstrate(size = 512, seed = 4101) {
  const area = size * size;
  const coarse = new Float32Array(area);
  const fine = new Float32Array(area);
  const tooth = new Float32Array(area);

  ptFillPeriodicNoise(coarse, size, 16, 16, 3, seed);
  ptFillPeriodicNoise(fine, size, 38, 38, 2, seed + 31);
  for (let i = 0; i < area; i++) {
    const rawTooth = coarse[i] * 0.60 + fine[i] * 0.40;
    tooth[i] = Math.max(0.03, Math.min(0.97, 0.5 + (rawTooth - 0.5) * 1.62));
  }

  // 4-direction periodic wool-felt & cotton-rag fibers (0, 90, +45, -45 deg)
  const fv = new Float32Array(area);
  const fh = new Float32Array(area);
  const fd1 = new Float32Array(area);
  const fd2 = new Float32Array(area);
  ptFillPeriodicNoise(fv, size, 56, 10, 2, seed + 101, 0);
  ptFillPeriodicNoise(fh, size, 10, 56, 2, seed + 137, 0);
  ptFillPeriodicNoise(fd1, size, 48, 12, 2, seed + 173, 1);
  ptFillPeriodicNoise(fd2, size, 48, 12, 2, seed + 211, -1);

  const felt = new Float32Array(area);
  for (let i = 0; i < area; i++) {
    const rawFelt = (fv[i] + fh[i] + fd1[i] + fd2[i]) * 0.25;
    felt[i] = Math.max(0.03, Math.min(0.97, 0.5 + (rawFelt - 0.5) * 1.75));
  }

  // Delicate curved cotton-rag wisps painted seamlessly onto a canvas and blended into felt
  const wispCanvas = ptMakeCanvas2D(size, size);
  if (wispCanvas) {
    const wCtx = wispCanvas.getContext('2d');
    wCtx.fillStyle = 'rgb(128,128,128)';
    wCtx.fillRect(0, 0, size, size);
    const rng = ptMakeRng(seed + 313);
    for (let i = 0; i < 300; i++) {
      let cx = rng() * size;
      let cy = rng() * size;
      let ang = rng() * Math.PI * 2;
      const pts = [[cx, cy]];
      for (let s = 0; s < 3; s++) {
        ang += (rng() - 0.5) * 1.1;
        const step = 5 + rng() * 6;
        cx += Math.cos(ang) * step;
        cy += Math.sin(ang) * step;
        pts.push([cx, cy]);
      }
      const shade = rng() > 0.5 ? 216 : 44;
      ptWrapStroke(wCtx, size, () => {
        wCtx.beginPath();
        wCtx.moveTo(pts[0][0], pts[0][1]);
        wCtx.lineTo(pts[1][0], pts[1][1]);
        wCtx.lineTo(pts[2][0], pts[2][1]);
        wCtx.lineTo(pts[3][0], pts[3][1]);
        wCtx.strokeStyle = `rgba(${shade},${shade},${shade},0.42)`;
        wCtx.lineWidth = 1.25;
        wCtx.lineCap = 'round';
        wCtx.stroke();
      });
    }
    const wData = wCtx.getImageData(0, 0, size, size).data;
    for (let i = 0; i < area; i++) {
      const wVal = wData[i * 4] / 255;
      felt[i] = Math.max(0.02, Math.min(0.98, felt[i] * 0.60 + wVal * 0.40));
    }
  }

  // Directional micro-emboss relief (0.5 neutral)
  const emboss = new Float32Array(area);
  for (let y = 0; y < size; y++) {
    const ym = ((y - 1 + size) % size) * size;
    const yp = ((y + 1) % size) * size;
    const row = y * size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const gx = tooth[row + xp] - tooth[row + xm];
      const gy = tooth[yp + x] - tooth[ym + x];
      emboss[row + x] = Math.max(0.02, Math.min(0.98, 0.5 + (gx + gy) * 2.65));
    }
  }

  const canvas = ptMakeCanvas2D(size, size);
  if (canvas) {
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let i = 0; i < area; i++) {
      const idx = i * 4;
      data[idx] = Math.round(tooth[i] * 255);
      data[idx + 1] = Math.round(felt[i] * 255);
      data[idx + 2] = Math.round(emboss[i] * 255);
      data[idx + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }

  return { canvas, tooth, felt, emboss };
}

function ptPaintWetWashToCanvas(canvas, targetSize, seed, baseRgb, bloomRgb, { feature = 6, edgeDark = 0.16, gran = 0.08, accentRgb = null, accentThresh = 0.56, accentWeight = 0.24 } = {}) {
  const wSize = targetSize >> 1; // 256x256 for soft wet-on-wet blooms, upsampled smoothly to 512x512
  const area = wSize * wSize;
  const n1 = new Float32Array(area);
  const n2 = new Float32Array(area);
  const fine = new Float32Array(area);
  const accent = accentRgb ? new Float32Array(area) : null;

  ptFillPeriodicNoise(n1, wSize, feature, feature, 3, seed);
  ptFillPeriodicNoise(n2, wSize, Math.max(3, Math.round(feature * 0.45)), Math.max(3, Math.round(feature * 0.45)), 2, seed + 41);
  ptFillPeriodicNoise(fine, wSize, 20, 20, 2, seed + 83);
  if (accent) {
    ptFillPeriodicNoise(accent, wSize, Math.max(3, Math.round(feature * 0.75)), Math.max(3, Math.round(feature * 0.75)), 3, seed + 127);
  }

  const mask = new Float32Array(area);
  for (let i = 0; i < area; i++) {
    mask[i] = Math.max(0, Math.min(1, n1[i] * 0.62 + n2[i] * 0.38));
  }

  const smallRgb = new Float32Array(area * 3);
  for (let y = 0; y < wSize; y++) {
    const ym1 = ((y - 1 + wSize) % wSize) * wSize;
    const yp1 = ((y + 1) % wSize) * wSize;
    const row = y * wSize;
    for (let x = 0; x < wSize; x++) {
      const xm1 = (x - 1 + wSize) % wSize;
      const xp1 = (x + 1) % wSize;
      const i = row + x;
      const m = mask[i];
      const gx = mask[row + xp1] - mask[row + xm1];
      const gy = mask[yp1 + x] - mask[ym1 + x];
      const ring = Math.min(1, Math.hypot(gx, gy) * 7.5) * ptSmoothstep(0.28, 0.64, m);
      const dark = (1 - ring * edgeDark) * (1 + (fine[i] - 0.5) * gran);

      let r = (baseRgb[0] * (1 - m) + bloomRgb[0] * m) * dark;
      let g = (baseRgb[1] * (1 - m) + bloomRgb[1] * m) * dark;
      let b = (baseRgb[2] * (1 - m) + bloomRgb[2] * m) * dark;
      if (accent && accentRgb) {
        const aAmt = ptSmoothstep(accentThresh, 0.88, accent[i]) * accentWeight;
        r = r * (1 - aAmt) + accentRgb[0] * dark * aAmt;
        g = g * (1 - aAmt) + accentRgb[1] * dark * aAmt;
        b = b * (1 - aAmt) + accentRgb[2] * dark * aAmt;
      }
      smallRgb[i * 3] = Math.max(0.03, Math.min(0.95, r));
      smallRgb[i * 3 + 1] = Math.max(0.03, Math.min(0.95, g));
      smallRgb[i * 3 + 2] = Math.max(0.03, Math.min(0.95, b));
    }
  }

  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(targetSize, targetSize);
  const d = img.data;
  const maskW = wSize - 1;
  for (let y = 0; y < targetSize; y++) {
    const y0 = y >> 1;
    const y1 = (y0 + 1) & maskW;
    const fy = (y & 1) * 0.5;
    const r0 = y0 * wSize;
    const r1 = y1 * wSize;
    const outRow = y * targetSize;
    for (let x = 0; x < targetSize; x++) {
      const x0 = x >> 1;
      const x1 = (x0 + 1) & maskW;
      const fx = (x & 1) * 0.5;
      const i00 = (r0 + x0) * 3;
      const i10 = (r0 + x1) * 3;
      const i01 = (r1 + x0) * 3;
      const i11 = (r1 + x1) * 3;
      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;
      const idx = (outRow + x) * 4;
      d[idx] = Math.round((smallRgb[i00] * w00 + smallRgb[i10] * w10 + smallRgb[i01] * w01 + smallRgb[i11] * w11) * 255);
      d[idx + 1] = Math.round((smallRgb[i00 + 1] * w00 + smallRgb[i10 + 1] * w10 + smallRgb[i01 + 1] * w01 + smallRgb[i11 + 1] * w11) * 255);
      d[idx + 2] = Math.round((smallRgb[i00 + 2] * w00 + smallRgb[i10 + 2] * w10 + smallRgb[i01 + 2] * w01 + smallRgb[i11 + 2] * w11) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return ctx;
}

function ptWeavePaperInPlace(ctx, substrate, size, { toothAmt = 0.14, feltAmt = 0.10 } = {}) {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  const { tooth, felt } = substrate;
  const area = size * size;
  for (let i = 0; i < area; i++) {
    const t = tooth[i];
    const mod = 1 + (t - 0.5) * toothAmt + (felt[i] - 0.5) * feltAmt;
    const coolPool = ptSmoothstep(0.55, 0.90, 1 - t) * (toothAmt * 0.34);
    const idx = i * 4;
    let r = (d[idx] / 255) * mod;
    let g = (d[idx + 1] / 255) * mod;
    let b = (d[idx + 2] / 255) * mod;
    r = r * (1 - coolPool) + r * 0.88 * coolPool;
    g = g * (1 - coolPool) + g * 0.92 * coolPool;
    b = b * (1 - coolPool) + b * 1.02 * coolPool;
    d[idx] = Math.round(Math.max(8, Math.min(244, r * 255)));
    d[idx + 1] = Math.round(Math.max(8, Math.min(244, g * 255)));
    d[idx + 2] = Math.round(Math.max(8, Math.min(244, b * 255)));
  }
  ctx.putImageData(img, 0, 0);
}

function ptPaintAmorphousWashBlotch(ctx, size, bx, by, rx, ry, rot, innerRgba, midRgba, outerTransparentRgba) {
  const bound = Math.max(rx, ry) + 2;
  ptWrapStroke(ctx, size, () => {
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(rot);
    ctx.scale(1.0, ry / Math.max(1, rx));
    const g = ctx.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
    g.addColorStop(0.0, innerRgba);
    g.addColorStop(0.62, midRgba);
    g.addColorStop(1.0, outerTransparentRgba);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }, bx, by, bound);
}

function ptBuildWatercolorEarth(size, substrate) {
  const canvas = ptMakeCanvas2D(size, size);
  if (!canvas) return null;
  // Light, airy raw-sienna & warm sand-ochre watercolor wash with organic wet-on-wet blooms (zero circular O-rings)
  const ctx = ptPaintWetWashToCanvas(canvas, size, 501, [0.87, 0.69, 0.49], [0.72, 0.48, 0.31], {
    feature: 5,
    edgeDark: 0.14,
    gran: 0.09,
    accentRgb: [0.94, 0.84, 0.68],
    accentThresh: 0.46,
    accentWeight: 0.40,
  });
  const rng = ptMakeRng(519);

  // Soft amorphous multi-lobed watercolor pigment blotches (no circular stroke outlines)
  for (let i = 0; i < 34; i++) {
    const bx = rng() * size;
    const by = rng() * size;
    const rx = 28 + rng() * 52;
    const ry = rx * (0.42 + rng() * 0.38);
    const rot = rng() * Math.PI;
    const warm = rng() > 0.42;
    ptPaintAmorphousWashBlotch(
      ctx,
      size,
      bx,
      by,
      rx,
      ry,
      rot,
      warm ? 'rgba(246, 226, 194, 0.22)' : 'rgba(168, 108, 66, 0.18)',
      warm ? 'rgba(226, 192, 148, 0.14)' : 'rgba(142, 86, 52, 0.12)',
      'rgba(0, 0, 0, 0)'
    );
  }

  // Feathery dry-brush streaks revealing warm cream paper flecks (#f8ecd6)
  for (let i = 0; i < 110; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 28 + rng() * 62;
    const wid = 2.4 + rng() * 5.0;
    const ang = (rng() - 0.5) * 0.52;
    const cream = rng() > 0.28;
    ptWrapStroke(ctx, size, () => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(0, 0, len * 0.5, wid, 0, 0, Math.PI * 2);
      ctx.fillStyle = cream
        ? `rgba(248, 236, 214, ${(0.18 + rng() * 0.18).toFixed(2)})`
        : `rgba(144, 88, 54, ${(0.09 + rng() * 0.10).toFixed(2)})`;
      ctx.fill();
      ctx.restore();
    });
  }
  // Soft irregular watercolor mineral/pebble flecks (no stroked O-rings)
  for (let i = 0; i < 95; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const rx = 2.2 + rng() * 4.6;
    const ry = rx * (0.48 + rng() * 0.35);
    const rot = rng() * Math.PI;
    const fill = rng() > 0.42 ? 'rgba(226, 196, 156, 0.28)' : 'rgba(154, 108, 76, 0.24)';
    ptWrapStroke(ctx, size, () => {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.restore();
    });
  }

  ptWeavePaperInPlace(ctx, substrate, size, { toothAmt: 0.19, feltAmt: 0.14 });
  return canvas;
}

function ptBuildWatercolorMeadow(size, substrate) {
  const canvas = ptMakeCanvas2D(size, size);
  if (!canvas) return null;
  // Luminous sunlit sap-green & spring olive-gold watercolor grass wash (zero circular O-rings)
  const ctx = ptPaintWetWashToCanvas(canvas, size, 601, [0.59, 0.79, 0.38], [0.80, 0.82, 0.44], {
    feature: 5,
    edgeDark: 0.13,
    gran: 0.08,
    accentRgb: [0.39, 0.66, 0.52],
    accentThresh: 0.48,
    accentWeight: 0.34,
  });
  const rng = ptMakeRng(617);

  // Soft amorphous watercolor grass blooms fading smoothly (no circular stroke outlines)
  for (let i = 0; i < 32; i++) {
    const bx = rng() * size;
    const by = rng() * size;
    const rx = 30 + rng() * 54;
    const ry = rx * (0.45 + rng() * 0.38);
    const rot = rng() * Math.PI;
    const sun = rng() > 0.45;
    ptPaintAmorphousWashBlotch(
      ctx,
      size,
      bx,
      by,
      rx,
      ry,
      rot,
      sun ? 'rgba(226, 234, 134, 0.20)' : 'rgba(72, 138, 94, 0.18)',
      sun ? 'rgba(186, 206, 98, 0.12)' : 'rgba(56, 112, 82, 0.12)',
      'rgba(0, 0, 0, 0)'
    );
  }

  // Broad expressive wet-on-wet watercolor grass brushstrokes + cream dry-brush flecks
  for (let i = 0; i < 110; i++) {
    const bx = rng() * size;
    const by = rng() * size;
    const ang = -Math.PI * 0.5 + (rng() - 0.5) * 1.1;
    const len = 18 + rng() * 36;
    const w = 3.5 + rng() * 5.2;
    const mode = rng();
    ptWrapStroke(ctx, size, () => {
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(0, 0, len * 0.5, w * 0.5, 0, 0, Math.PI * 2);
      ctx.fillStyle =
        mode > 0.78
          ? 'rgba(246, 238, 212, 0.20)'
          : mode > 0.36
            ? 'rgba(214, 226, 116, 0.22)'
            : 'rgba(78, 140, 96, 0.18)';
      ctx.fill();
      ctx.restore();
    });
  }
  ptWeavePaperInPlace(ctx, substrate, size, { toothAmt: 0.18, feltAmt: 0.13 });
  return canvas;
}

function ptBuildWatercolorPlaster(size, substrate) {
  const canvas = ptMakeCanvas2D(size, size);
  if (!canvas) return null;
  // Luminous warm-ivory lime-wash watercolor plaster with organic flat-brush strokes & gentle patina
  const ctx = ptPaintWetWashToCanvas(canvas, size, 701, [0.93, 0.90, 0.84], [0.84, 0.80, 0.73], {
    feature: 5,
    edgeDark: 0.11,
    gran: 0.06,
    accentRgb: [0.79, 0.85, 0.88],
    accentThresh: 0.54,
    accentWeight: 0.20,
  });
  const rng = ptMakeRng(733);

  // Soft amorphous lime-wash blooms
  for (let i = 0; i < 26; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 24 + rng() * 44;
    const ry = rx * (0.45 + rng() * 0.40);
    const rot = rng() * Math.PI;
    const warm = rng() > 0.42;
    ptPaintAmorphousWashBlotch(
      ctx,
      size,
      x,
      y,
      rx,
      ry,
      rot,
      warm ? 'rgba(252, 244, 228, 0.18)' : 'rgba(182, 174, 162, 0.12)',
      warm ? 'rgba(242, 230, 210, 0.10)' : 'rgba(168, 162, 152, 0.07)',
      'rgba(0, 0, 0, 0)'
    );
  }

  // Finer hand-brushed vertical & horizontal lime-wash plaster strokes
  for (let i = 0; i < 115; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const horiz = rng() > 0.48;
    const len = 26 + rng() * 48;
    const wid = 3.5 + rng() * 6.5;
    const ang = (horiz ? 0 : Math.PI * 0.5) + (rng() - 0.5) * 0.22;
    const tone = rng();
    ptWrapStroke(ctx, size, () => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(0, 0, len * 0.5, wid * 0.5, 0, 0, Math.PI * 2);
      ctx.fillStyle =
        tone > 0.58
          ? 'rgba(254, 248, 236, 0.17)'
          : tone > 0.22
            ? 'rgba(224, 210, 192, 0.13)'
            : 'rgba(176, 170, 164, 0.10)';
      ctx.fill();
      ctx.restore();
    }, x, y, len * 0.6 + 4);
  }

  // Gentle mineral lime flecks & subtle patina
  for (let i = 0; i < 65; i++) {
    const fx = rng() * size;
    const fy = rng() * size;
    const r = 1.1 + rng() * 2.1;
    ptWrapStroke(ctx, size, () => {
      ctx.beginPath();
      ctx.ellipse(fx, fy, r * 1.3, r, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fillStyle = rng() > 0.45 ? 'rgba(248, 240, 224, 0.26)' : 'rgba(158, 146, 134, 0.16)';
      ctx.fill();
    }, fx, fy, r * 2 + 2);
  }

  ptWeavePaperInPlace(ctx, substrate, size, { toothAmt: 0.17, feltAmt: 0.12 });
  return canvas;
}

function ptBuildWatercolorRoof(size, substrate) {
  const canvas = ptMakeCanvas2D(size, size);
  if (!canvas) return null;
  // Aged painterly warm rust-sienna terracotta watercolor roof wash with delicate sepia shingle courses
  const ctx = ptPaintWetWashToCanvas(canvas, size, 801, [0.80, 0.55, 0.41], [0.68, 0.43, 0.32], {
    feature: 6,
    edgeDark: 0.14,
    gran: 0.08,
    accentRgb: [0.89, 0.72, 0.55],
    accentThresh: 0.48,
    accentWeight: 0.36,
  });
  const rng = ptMakeRng(829);
  const rows = 9;
  const cols = 10;
  const tH = size / rows;
  const tW = size / cols;
  for (let r = 0; r < rows; r++) {
    const rowShift = (r % 2) * (tW * 0.5);
    for (let c = 0; c < cols; c++) {
      const tx = (c * tW + rowShift) % size;
      const ty = r * tH;
      const tone = rng();
      const ochreBias = rng() > 0.64 ? 16 : 0;
      const cr = Math.round(182 + tone * 28 + ochreBias * 0.5 + (rng() - 0.5) * 12);
      const cg = Math.round(115 + tone * 30 + ochreBias + (rng() - 0.5) * 12);
      const cb = Math.round(86 + tone * 22 + (rng() - 0.5) * 10);
      ptWrapStroke(ctx, size, () => {
        // Soft lip cast shadow underneath each staggered shingle course
        ctx.fillStyle = 'rgba(64, 34, 24, 0.22)';
        ctx.beginPath();
        ctx.moveTo(tx + 1.5, ty + tH * 0.72);
        ctx.lineTo(tx + tW - 1.5, ty + tH * 0.72);
        ctx.quadraticCurveTo(tx + tW * 0.5, ty + tH + 8.5, tx + 1.5, ty + tH * 0.72);
        ctx.fill();

        const grad = ctx.createLinearGradient(tx, ty, tx + tW * 0.25, ty + tH);
        grad.addColorStop(0.0, `rgba(${Math.min(242, cr + 26)},${Math.min(228, cg + 26)},${Math.min(206, cb + 22)},0.74)`);
        grad.addColorStop(0.55, `rgba(${cr},${cg},${cb},0.78)`);
        grad.addColorStop(1.0, `rgba(${Math.max(72, cr - 28)},${Math.max(48, cg - 22)},${Math.max(38, cb - 18)},0.82)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(tx + 1.5, ty + 1);
        ctx.lineTo(tx + tW - 1.5, ty + 1);
        ctx.lineTo(tx + tW - 2.5, ty + tH - 5);
        ctx.quadraticCurveTo(tx + tW * 0.5, ty + tH + 5, tx + 2.5, ty + tH - 5);
        ctx.closePath();
        ctx.fill();

        // Delicate sepia-brown hand-drawn shingle course outline (~0.55 alpha)
        ctx.strokeStyle = 'rgba(66, 38, 26, 0.52)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Hand-inked curved lower shingle scallop accent
        ctx.beginPath();
        ctx.moveTo(tx + 3.0, ty + tH - 4.8);
        ctx.quadraticCurveTo(tx + tW * 0.5, ty + tH + 5.2, tx + tW - 3.0, ty + tH - 4.8);
        ctx.strokeStyle = 'rgba(54, 30, 20, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Sunlit warm cream shingle lip highlight & subtle aged lichen/weathering patina
        if (rng() > 0.22) {
          ctx.fillStyle = 'rgba(252, 240, 214, 0.30)';
          ctx.beginPath();
          ctx.ellipse(tx + tW * 0.48, ty + tH * 0.32, tW * 0.27, tH * 0.14, -0.10, 0, Math.PI * 2);
          ctx.fill();
        }
        if (rng() > 0.72) {
          ctx.fillStyle = rng() > 0.5 ? 'rgba(98, 130, 66, 0.20)' : 'rgba(134, 114, 96, 0.18)';
          ctx.beginPath();
          ctx.arc(tx + tW * 0.36, ty + tH * 0.64, 5 + rng() * 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }, tx + tW * 0.5, ty + tH * 0.5, Math.max(tW, tH) + 12);
    }
  }
  ptWeavePaperInPlace(ctx, substrate, size, { toothAmt: 0.15, feltAmt: 0.11 });
  return canvas;
}

function ptBuildWatercolorBark(size, substrate) {
  const canvas = ptMakeCanvas2D(size, size);
  if (!canvas) return null;
  const wSize = size >> 1;
  const wArea = wSize * wSize;
  const streaks = new Float32Array(wArea);
  const wash = new Float32Array(wArea);
  ptFillPeriodicNoise(streaks, wSize, 24, 4, 3, 901);
  ptFillPeriodicNoise(wash, wSize, 6, 4, 2, 919);

  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    const sy = (y >> 1) * wSize;
    const row = y * size;
    for (let x = 0; x < size; x++) {
      const si = sy + (x >> 1);
      const t = Math.max(0, Math.min(1, streaks[si] * 0.72 + wash[si] * 0.28));
      const idx = (row + x) * 4;
      // Rich warm sienna-sepia / umber bark watercolor base with shadowed troughs
      d[idx] = Math.round((0.36 * (1 - t) + 0.68 * t) * 255);
      d[idx + 1] = Math.round((0.24 * (1 - t) + 0.48 * t) * 255);
      d[idx + 2] = Math.round((0.18 * (1 - t) + 0.33 * t) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const rng = ptMakeRng(937);

  // Rich dark sepia bark furrows with warmer sunlit chestnut-ochre ridge highlights
  for (let c = 0; c < 34; c++) {
    const baseX = (c / 34) * size + (rng() - 0.5) * 9;
    const pts = [[baseX, 0]];
    for (let s = 1; s <= 12; s++) {
      pts.push([baseX + (rng() - 0.5) * 11, (s / 12) * size]);
    }
    const isHighlight = c % 4 === 0;
    const isDeepFissure = c % 2 === 1;
    ptWrapStroke(ctx, size, () => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s][0], pts[s][1]);
      ctx.strokeStyle = isHighlight
        ? 'rgba(224, 176, 118, 0.44)'
        : isDeepFissure
          ? 'rgba(42, 27, 18, 0.68)'
          : 'rgba(68, 44, 30, 0.46)';
      ctx.lineWidth = isDeepFissure ? (1.4 + rng() * 1.8) : (2.0 + rng() * 2.4);
      ctx.lineCap = 'round';
      ctx.stroke();

      if (isDeepFissure) {
        ctx.beginPath();
        ctx.moveTo(pts[0][0] + 2.4, pts[0][1]);
        for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s][0] + 2.4, pts[s][1]);
        ctx.strokeStyle = 'rgba(42, 27, 18, 0.36)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
    }, baseX, size * 0.5, size * 0.49);
  }

  // Warm sepia cross-hatch shadow ticks along bark crevices
  for (let i = 0; i < 84; i++) {
    const hx = rng() * size;
    const hy = rng() * size;
    const len = 7 + rng() * 13;
    const ang = (rng() > 0.5 ? 0.22 : -0.26) + (rng() - 0.5) * 0.24;
    ptWrapStroke(ctx, size, () => {
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(-len * 0.5, 0);
      ctx.lineTo(len * 0.5, 0);
      ctx.strokeStyle = 'rgba(42, 27, 18, 0.48)';
      ctx.lineWidth = 0.9 + rng() * 0.6;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }, hx, hy, len);
  }

  // Soft elongated vertical watercolor moss streaks nestled along bark fissures (zero dark oval outlines)
  for (let i = 0; i < 24; i++) {
    const mx = rng() * size;
    const my = rng() * size;
    const rx = 2.5 + rng() * 3.5;
    const ry = 20 + rng() * 28;
    const rot = (rng() - 0.5) * 0.12;
    const alpha = (0.22 + rng() * 0.12).toFixed(2);
    const fill = i % 2 === 0 ? `rgba(116, 154, 58, ${alpha})` : `rgba(84, 128, 56, ${alpha})`;
    ptWrapStroke(ctx, size, () => {
      ctx.beginPath();
      ctx.ellipse(mx, my, rx, ry, rot, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    }, mx, my, ry + 4);
  }
  ptWeavePaperInPlace(ctx, substrate, size, { toothAmt: 0.16, feltAmt: 0.11 });
  return canvas;
}

function ptDrawWatercolorBlade(ctx, x0, y0, cx, cy, x1, y1, halfW, colBase, colTip, rimCol) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0.0, colBase);
  grad.addColorStop(1.0, colTip);

  ctx.beginPath();
  ctx.moveTo(x0 - nx * halfW, y0 - ny * halfW);
  ctx.quadraticCurveTo(cx - nx * halfW * 0.55, cy - ny * halfW * 0.55, x1, y1);
  ctx.quadraticCurveTo(cx + nx * halfW * 0.55, cy + ny * halfW * 0.55, x0 + nx * halfW, y0 + ny * halfW);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = rimCol || 'rgba(56, 40, 28, 0.60)';
  ctx.lineWidth = 1.25;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Delicate sepia center leaf rib along blade
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(cx, cy, x1 * 0.92 + x0 * 0.08, y1 * 0.92 + y0 * 0.08);
  ctx.strokeStyle = 'rgba(56, 40, 28, 0.34)';
  ctx.lineWidth = 0.95;
  ctx.stroke();
}

function ptDrawPaperPetalFlower(ctx, cx, cy, petals, radius, outerCol, innerCol, centerCol, rimCol, rng, veinCol = null) {
  ctx.save();
  ctx.translate(cx, cy);
  const start = rng() * Math.PI * 2;
  for (let i = 0; i < petals; i++) {
    const a = start + (i / petals) * Math.PI * 2 + (rng() - 0.5) * 0.12;
    const pr = radius * (0.90 + rng() * 0.18);
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(pr * 0.35, -pr * 0.48, pr * 0.88, -pr * 0.36, pr, 0);
    ctx.bezierCurveTo(pr * 0.88, pr * 0.36, pr * 0.35, pr * 0.48, 0, 0);
    const g = ctx.createLinearGradient(0, 0, pr, 0);
    g.addColorStop(0.0, innerCol);
    g.addColorStop(0.58, outerCol);
    g.addColorStop(1.0, outerCol);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = rimCol || 'rgba(56, 40, 28, 0.56)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (veinCol) {
      ctx.beginPath();
      ctx.moveTo(pr * 0.18, 0);
      ctx.lineTo(pr * 0.72, 0);
      ctx.strokeStyle = veinCol;
      ctx.lineWidth = 0.95;
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(4.5, radius * 0.30), 0, Math.PI * 2);
  ctx.fillStyle = centerCol;
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 40, 28, 0.54)';
  ctx.lineWidth = 1.15;
  ctx.stroke();
  ctx.restore();
}

function ptDrawMarigoldPom(ctx, cx, cy, r, rng) {
  const tiers = [
    { scale: 1.0, count: 9, col: '#de5b16', rim: 'rgba(64, 34, 20, 0.50)' },
    { scale: 0.72, count: 7, col: '#f4901e', rim: 'rgba(72, 38, 20, 0.44)' },
    { scale: 0.44, count: 5, col: '#ffc63d', rim: 'rgba(84, 46, 22, 0.36)' },
  ];
  for (const tier of tiers) {
    const rr = r * tier.scale;
    for (let i = 0; i < tier.count; i++) {
      const a = (i / tier.count) * Math.PI * 2 + tier.scale * 1.3 + rng() * 0.2;
      const px = cx + Math.cos(a) * rr * 0.44;
      const py = cy + Math.sin(a) * rr * 0.44;
      ctx.beginPath();
      ctx.ellipse(px, py, rr * 0.48, rr * 0.34, a, 0, Math.PI * 2);
      ctx.fillStyle = tier.col;
      ctx.fill();
      ctx.strokeStyle = tier.rim;
      ctx.lineWidth = 1.15;
      ctx.stroke();
    }
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.22, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe06b';
  ctx.fill();
}

function ptDrawWatercolorLeaf(ctx, cx, cy, len, wid, ang, colBase, colTip, veinCol) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  const g = ctx.createLinearGradient(0, 0, len, 0);
  g.addColorStop(0.0, colBase);
  g.addColorStop(1.0, colTip);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.28, -wid, len * 0.78, -wid * 0.72, len, 0);
  ctx.bezierCurveTo(len * 0.78, wid * 0.72, len * 0.28, wid, 0, 0);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 40, 28, 0.58)';
  ctx.lineWidth = 1.25;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(len * 0.08, 0);
  ctx.lineTo(len * 0.86, 0);
  ctx.strokeStyle = veinCol || 'rgba(56, 40, 28, 0.42)';
  ctx.lineWidth = 1.05;
  ctx.stroke();
  ctx.restore();
}

function ptPaintBotanicalTileContent(ctx, w, h, index, rng) {
  const cx = w * 0.5;
  const bottom = h - 22;
  const top = 24;

  switch (index) {
    case 0: {
      // 0: Scalloped watercolor grass blade fan with warm sunlit grass tips (#a4be56 -> #cbd268)
      const blades = [
        [-0.55, 0.56, 13, '#4c7436', '#a4be56'],
        [-0.32, 0.74, 15, '#547f3a', '#b6c95e'],
        [-0.10, 0.88, 16, '#4f7838', '#cbd268'],
        [0.12, 0.84, 15, '#59843e', '#c0cd62'],
        [0.34, 0.70, 14, '#4a7234', '#adc358'],
        [0.54, 0.52, 12, '#436930', '#a4be56'],
      ];
      for (const [spread, hFrac, hw, c0, c1] of blades) {
        const bx = cx + spread * 46;
        const tipX = cx + spread * 145 + (rng() - 0.5) * 10;
        const tipY = bottom - (h - 56) * hFrac;
        const ctrlX = bx + (tipX - bx) * 0.42;
        const ctrlY = bottom - (bottom - tipY) * 0.62;
        ptDrawWatercolorBlade(ctx, bx, bottom, ctrlX, ctrlY, tipX, tipY, hw, c0, c1, 'rgba(56, 40, 28, 0.60)');
      }
      break;
    }
    case 1: {
      // 1: Bold white watercolor daisies cluster (warm buttercup centers + fine warm sepia ink)
      const stems = [
        [cx - 44, top + 148, 34],
        [cx + 46, top + 158, 32],
        [cx - 14, top + 92, 38],
        [cx + 22, top + 215, 30],
        [cx - 52, top + 245, 28],
      ];
      for (const [tx, ty] of stems) {
        const bx = cx + (tx - cx) * 0.36;
        ptDrawWatercolorBlade(ctx, bx, bottom, (bx + tx) * 0.5, (bottom + ty) * 0.52, tx, ty, 5.5, '#4b7335', '#92b454', 'rgba(56, 40, 28, 0.56)');
      }
      ptDrawWatercolorLeaf(ctx, cx - 22, bottom - 48, 66, 20, -2.35, '#58863e', '#98bd58', 'rgba(56, 40, 28, 0.44)');
      ptDrawWatercolorLeaf(ctx, cx + 18, bottom - 56, 68, 20, -0.78, '#517e3a', '#90b654', 'rgba(56, 40, 28, 0.44)');
      for (const [tx, ty, rad] of stems) {
        ptDrawPaperPetalFlower(ctx, tx, ty, 9, rad, '#ffffff', '#efe4ca', '#f8d952', 'rgba(56, 40, 28, 0.58)', rng, 'rgba(92, 72, 54, 0.28)');
      }
      break;
    }
    case 2: {
      // 2: Lush orange/gold watercolor marigold cluster
      const blooms = [
        [cx - 38, top + 135, 36],
        [cx + 40, top + 152, 34],
        [cx + 2, top + 84, 40],
        [cx - 12, top + 218, 34],
      ];
      for (const [tx, ty] of blooms) {
        const bx = cx + (tx - cx) * 0.32;
        ptDrawWatercolorBlade(ctx, bx, bottom, (bx + tx) * 0.5, (bottom + ty) * 0.52, tx, ty, 6.2, '#476f32', '#8aad4e', 'rgba(56, 40, 28, 0.56)');
      }
      ptDrawWatercolorLeaf(ctx, cx - 18, bottom - 60, 74, 21, -2.25, '#54803a', '#96ba56', 'rgba(56, 40, 28, 0.44)');
      ptDrawWatercolorLeaf(ctx, cx + 16, bottom - 52, 72, 20, -0.82, '#4c7635', '#8cb250', 'rgba(56, 40, 28, 0.44)');
      for (const [tx, ty, rad] of blooms) {
        ptDrawMarigoldPom(ctx, tx, ty, rad, rng);
      }
      break;
    }
    case 3: {
      // 3: Tall lavender-purple watercolor flower spikes (#9e84d8 / #c9b4f4)
      const spikes = [
        [cx - 48, top + 96, 0.78],
        [cx - 4, top + 34, 1.0],
        [cx + 46, top + 82, 0.84],
      ];
      for (const [sx, sy, sc] of spikes) {
        const bx = cx + (sx - cx) * 0.30;
        ptDrawWatercolorBlade(ctx, bx, bottom, (bx + sx) * 0.5, (bottom + sy) * 0.5, sx, sy + 28, 6.0, '#486c36', '#88ae54', 'rgba(56, 40, 28, 0.58)');
        const florets = 7;
        for (let k = 0; k < florets; k++) {
          const fy = sy + 24 + k * 34 * sc;
          const fx = sx + (k % 2 ? 12 : -12) * sc;
          ptDrawPaperPetalFlower(ctx, fx, fy, 5, (20 - k * 0.9) * sc, '#c9b4f4', '#9e84d8', '#f8d952', 'rgba(56, 40, 28, 0.54)', rng, 'rgba(84, 58, 120, 0.28)');
        }
        ptDrawPaperPetalFlower(ctx, sx, sy + 6, 5, 16 * sc, '#dac9fa', '#ab92e2', '#f8d952', 'rgba(56, 40, 28, 0.54)', rng, 'rgba(84, 58, 120, 0.28)');
      }
      ptDrawWatercolorLeaf(ctx, cx - 14, bottom - 44, 72, 18, -2.3, '#527c3b', '#8cb454', 'rgba(56, 40, 28, 0.44)');
      ptDrawWatercolorLeaf(ctx, cx + 12, bottom - 40, 68, 17, -0.75, '#4d7638', '#86ae50', 'rgba(56, 40, 28, 0.44)');
      break;
    }
    case 4: {
      // 4: Airy asymmetrical cascading magenta/rose watercolor bougainvillea spray
      ctx.beginPath();
      ctx.moveTo(cx - 28, top + 34);
      ctx.bezierCurveTo(cx + 22, h * 0.34, cx - 26, h * 0.64, cx + 14, bottom - 48);
      ctx.strokeStyle = 'rgba(64, 42, 30, 0.78)';
      ctx.lineWidth = 4.8;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx - 8, top + 122);
      ctx.quadraticCurveTo(cx + 36, h * 0.38, cx + 38, h * 0.54);
      ctx.strokeStyle = 'rgba(74, 50, 36, 0.74)';
      ctx.lineWidth = 3.4;
      ctx.stroke();

      const nodes = [
        [cx - 22, top + 68, 24, -0.35],
        [cx + 12, top + 124, 28, 0.38],
        [cx + 32, top + 188, 23, 0.62],
        [cx - 22, top + 212, 28, -0.48],
        [cx + 10, top + 278, 26, 0.28],
        [cx - 12, top + 346, 24, -0.32],
        [cx + 14, top + 402, 21, 0.45],
      ];
      for (const [nx, ny, nr, ang] of nodes) {
        ptDrawWatercolorLeaf(ctx, nx - 6, ny + 6, 38, 14, ang + 2.45, '#527e3a', '#92b958', 'rgba(56, 40, 28, 0.44)');
        ptDrawWatercolorLeaf(ctx, nx + 6, ny - 4, 34, 13, ang - 0.45, '#4b7535', '#87b050', 'rgba(56, 40, 28, 0.44)');
        ptDrawPaperPetalFlower(ctx, nx, ny, 3, nr, '#f65ca4', '#a81856', '#fff6c4', 'rgba(72, 24, 44, 0.56)', rng, 'rgba(92, 20, 52, 0.30)');
        ptDrawPaperPetalFlower(ctx, nx + (rng() - 0.5) * 22, ny + 15, 3, nr * 0.78, '#fc92c4', '#cf2b75', '#fff6c4', 'rgba(72, 24, 44, 0.50)', rng, 'rgba(92, 20, 52, 0.26)');
      }
      break;
    }
    case 5: {
      // 5: Asymmetric sweeping watercolor fern & ivy spray (#5c8a44 -> #9ec05c) with fine sepia outlines
      const fronds = [
        { lean: -34, fTop: top + 58, pScale: 0.72 },
        { lean: 8, fTop: top + 36, pScale: 0.86 },
        { lean: 40, fTop: top + 98, pScale: 0.68 },
      ];
      for (const fr of fronds) {
        const fLen = (bottom - 18) - fr.fTop;
        ctx.beginPath();
        ctx.moveTo(cx, bottom - 14);
        ctx.quadraticCurveTo(cx + fr.lean * 0.42, bottom - 14 - fLen * 0.56, cx + fr.lean, fr.fTop);
        ctx.strokeStyle = 'rgba(56, 40, 28, 0.68)';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.stroke();

        const pairs = 6;
        for (let s = 1; s <= pairs; s++) {
          const u = s / (pairs + 1);
          const sx = cx + fr.lean * (u * u * 0.75 + u * 0.25);
          const sy = (bottom - 14) - fLen * u;
          const pLen = (1 - u * 0.62) * 46 * fr.pScale;
          const asym = 0.85 + rng() * 0.28;
          ptDrawWatercolorLeaf(ctx, sx, sy, pLen * asym, 11, -0.48 + fr.lean * 0.004, '#5c8a44', '#9ec05c', 'rgba(56, 40, 28, 0.50)');
          ptDrawWatercolorLeaf(ctx, sx, sy, pLen * (1.85 - asym), 11, Math.PI + 0.48 + fr.lean * 0.004, '#54803e', '#94b854', 'rgba(56, 40, 28, 0.50)');
        }
      }
      break;
    }
    case 6: {
      // 6: Mixed pink/buttercup yellow (#f8d952) meadow wildflower paper cluster with fine sepia ink lines
      const clusters = [
        { x: cx - 42, y: top + 128, r: 32, c0: '#f8bdd2', c1: '#dc6a94', cc: '#f8d952' },
        { x: cx + 40, y: top + 148, r: 30, c0: '#f8d952', c1: '#eab226', cc: '#a65414' },
        { x: cx - 4, y: top + 76, r: 34, c0: '#f8a8c6', c1: '#d25282', cc: '#f8d952' },
        { x: cx + 22, y: top + 236, r: 28, c0: '#fae36e', c1: '#eab828', cc: '#a65414' },
        { x: cx - 34, y: top + 252, r: 28, c0: '#fbd0e0', c1: '#e0729a', cc: '#f8d952' },
      ];
      for (const fl of clusters) {
        const bx = cx + (fl.x - cx) * 0.35;
        ptDrawWatercolorBlade(ctx, bx, bottom, (bx + fl.x) * 0.5, (bottom + fl.y) * 0.52, fl.x, fl.y, 5.2, '#4b7335', '#8eb252', 'rgba(56, 40, 28, 0.56)');
      }
      ptDrawWatercolorLeaf(ctx, cx - 20, bottom - 48, 66, 18, -2.3, '#56833d', '#94ba56', 'rgba(56, 40, 28, 0.44)');
      ptDrawWatercolorLeaf(ctx, cx + 18, bottom - 46, 66, 18, -0.78, '#4e7938', '#8bb252', 'rgba(56, 40, 28, 0.44)');
      for (const fl of clusters) {
        ptDrawPaperPetalFlower(ctx, fl.x, fl.y, 6, fl.r, fl.c0, fl.c1, fl.cc, 'rgba(56, 40, 28, 0.56)', rng, 'rgba(72, 46, 44, 0.26)');
      }
      break;
    }
    case 7:
    default: {
      // 7: Painted golden-amber fallen paper leaves cluster
      const leaves = [
        [cx - 46, h * 0.32, 82, 27, 0.42, '#c87228', '#eba63c', 'rgba(56, 36, 22, 0.52)'],
        [cx + 38, h * 0.38, 78, 25, 2.35, '#d68a2c', '#f4c04e', 'rgba(56, 36, 22, 0.52)'],
        [cx - 32, h * 0.56, 84, 28, -0.55, '#b65c24', '#de8b34', 'rgba(56, 36, 22, 0.52)'],
        [cx + 42, h * 0.62, 76, 24, 2.75, '#ce9234', '#eed05e', 'rgba(56, 36, 22, 0.52)'],
        [cx - 6, h * 0.46, 88, 29, 1.12, '#df9c34', '#f8cb56', 'rgba(56, 36, 22, 0.52)'],
        [cx - 14, h * 0.74, 78, 25, -0.18, '#a66828', '#cfa042', 'rgba(56, 36, 22, 0.52)'],
      ];
      for (const [lx, ly, len, wid, ang, c0, c1, vc] of leaves) {
        ptDrawWatercolorLeaf(ctx, lx - Math.cos(ang) * len * 0.45, ly - Math.sin(ang) * len * 0.45, len, wid, ang, c0, c1, vc);
      }
      break;
    }
  }
}

function ptDrawDeckleCutoutTile(atlasCtx, ox, oy, tileW, tileH, index, rng) {
  const srcCanvas = ptMakeCanvas2D(tileW, tileH);
  if (!srcCanvas) return;

  const sCtx = srcCanvas.getContext('2d');
  sCtx.clearRect(0, 0, tileW, tileH);
  ptPaintBotanicalTileContent(sCtx, tileW, tileH, index, rng);

  // Keep clean transparent outer margins (no pale cutout paper halo fringe around foreground grass/flowers)
  atlasCtx.drawImage(srcCanvas, ox, oy);
}

function ptBuildBotanicalAtlas() {
  const size = 1024;
  const cols = 4;
  const rows = 2;
  const tileW = size / cols; // 256
  const tileH = size / rows; // 512
  const canvas = ptMakeCanvas2D(size, size);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const rng = ptMakeRng(314159);
  for (const spec of PAPER_BOTANICAL_SPEC) {
    ptDrawDeckleCutoutTile(ctx, spec.col * tileW, spec.row * tileH, tileW, tileH, spec.index, rng);
  }
  return canvas;
}

function ptDrawCanopyClusterCell(atlasCtx, ox, oy, cellSize, index, rng) {
  const cellCanvas = ptMakeCanvas2D(cellSize, cellSize);
  const inkCanvas = ptMakeCanvas2D(cellSize, cellSize);
  if (!cellCanvas) return;
  const ctx = cellCanvas.getContext('2d');
  ctx.clearRect(0, 0, cellSize, cellSize);

  const cx = cellSize * 0.5;
  const cy = cellSize * 0.5;
  const maxR = cellSize * 0.34; // Leaves >= 40px transparent border on all 4 sides of 512px cell

  const palettes = [
    {
      // 0: Sunlit upper crown (Ghibli/storybook golden-lime -> olive-sage -> dusty teal-slate)
      topWash: 'rgba(228, 228, 104, 0.88)',
      midWash: 'rgba(133, 164, 82, 0.86)',
      shadeWash: 'rgba(58, 96, 94, 0.86)',
      leaves: ['#e4e468', '#cad652', '#85a452', '#3a605e', '#f8f1aa'],
    },
    {
      // 1: Olive-sage mid-crown rosette
      topWash: 'rgba(202, 214, 82, 0.86)',
      midWash: 'rgba(105, 141, 74, 0.88)',
      shadeWash: 'rgba(46, 78, 82, 0.88)',
      leaves: ['#cad652', '#85a452', '#698d4a', '#2e4e52', '#f8f1aa'],
    },
    {
      // 2: Cool airy dusty teal-slate shaded bough (never murky black-green)
      topWash: 'rgba(133, 164, 82, 0.84)',
      midWash: 'rgba(78, 120, 96, 0.88)',
      shadeWash: 'rgba(46, 78, 82, 0.90)',
      leaves: ['#85a452', '#698d4a', '#3a605e', '#2e4e52', '#cad652'],
    },
    {
      // 3: Warm dappled storybook banyan leaf spray
      topWash: 'rgba(218, 224, 96, 0.86)',
      midWash: 'rgba(116, 152, 78, 0.88)',
      shadeWash: 'rgba(52, 88, 86, 0.88)',
      leaves: ['#e4e468', '#a8c256', '#698d4a', '#3a605e', '#f8f1aa'],
    },
  ];
  const pal = palettes[index % palettes.length];

  // 1. Layered 3-tone gouache lobes: cool dusty teal-slate underside -> olive-sage mid -> golden-lime top
  const subLobes = [
    [-0.26, 0.40, 0.44, 'shade'],
    [0.24, 0.38, 0.44, 'shade'],
    [-0.48, 0.10, 0.48, 'mid'],
    [0.48, 0.06, 0.46, 'mid'],
    [0.0, 0.02, 0.68, 'mid'],
    [-0.22, -0.42, 0.46, 'top'],
    [0.26, -0.38, 0.44, 'top'],
  ];
  for (let i = 0; i < subLobes.length; i++) {
    const [lx, ly, lr, zone] = subLobes[i];
    const px = cx + lx * maxR + (rng() - 0.5) * 12;
    const py = cy + ly * maxR + (rng() - 0.5) * 12;
    const rad = maxR * lr * (0.92 + rng() * 0.16);
    const rx = rad * (0.94 + rng() * 0.16);
    const ry = rad * (0.88 + rng() * 0.16);
    const rot = rng() * Math.PI;
    const col = zone === 'top' ? pal.topWash : zone === 'shade' ? pal.shadeWash : pal.midWash;
    const g = ctx.createRadialGradient(px - rad * 0.18, py - rad * 0.24, rad * 0.08, px, py, rad);
    g.addColorStop(0.0, col);
    g.addColorStop(0.78, col);
    g.addColorStop(1.0, zone === 'shade' ? 'rgba(46, 78, 82, 0.72)' : zone === 'top' ? 'rgba(178, 198, 76, 0.68)' : 'rgba(92, 128, 72, 0.68)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();

    // Delicate inner foliage cluster contour arcs (1.35px warm sepia)
    ctx.save();
    ctx.beginPath();
    const arcStart = zone === 'top' ? Math.PI * 0.96 : zone === 'shade' ? Math.PI * 0.08 : Math.PI * 0.24;
    const arcEnd = arcStart + Math.PI * (0.82 + rng() * 0.30);
    ctx.ellipse(px, py, rx * 0.96, ry * 0.96, rot, arcStart, arcEnd);
    ctx.strokeStyle = zone === 'top' ? 'rgba(68, 56, 36, 0.34)' : 'rgba(54, 39, 28, 0.52)';
    ctx.lineWidth = 1.35;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }

  // 2. Gouache leaf clusters with delicate warm sepia ink on shaded/mid leaves (no dark ink on sunlit highlights)
  const leafCount = 86;
  for (let i = 0; i < leafCount; i++) {
    const lobe = subLobes[i % subLobes.length];
    const zone = lobe[3];
    const a = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * maxR * lobe[2] * 0.94;
    const lx = cx + lobe[0] * maxR + Math.cos(a) * dist;
    const ly = cy + lobe[1] * maxR + Math.sin(a) * dist;
    const len = 30 + rng() * 30;
    const wid = 11.5 + rng() * 11;
    const rot = Math.atan2(ly - cy, lx - cx) + (rng() - 0.5) * 1.05;
    const isHighlight = zone === 'top' && i > leafCount - 22;
    const cBase = isHighlight
      ? pal.leaves[0]
      : zone === 'shade'
        ? pal.leaves[3]
        : zone === 'top'
          ? pal.leaves[1]
          : pal.leaves[2];
    const cTip = isHighlight
      ? pal.leaves[4]
      : zone === 'shade'
        ? pal.leaves[2]
        : zone === 'top'
          ? pal.leaves[0]
          : pal.leaves[1];

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.globalAlpha = isHighlight ? 0.82 + rng() * 0.14 : 0.88 + rng() * 0.10;
    const lg = ctx.createLinearGradient(-len * 0.4, 0, len * 0.5, 0);
    lg.addColorStop(0.0, cBase);
    lg.addColorStop(1.0, cTip);
    ctx.beginPath();
    ctx.moveTo(-len * 0.45, 0);
    ctx.bezierCurveTo(-len * 0.15, -wid, len * 0.25, -wid * 0.85, len * 0.55, 0);
    ctx.bezierCurveTo(len * 0.25, wid * 0.85, -len * 0.15, wid, -len * 0.45, 0);
    ctx.fillStyle = lg;
    ctx.fill();

    // Omit dark ink on sunlit highlight leaves; delicate 1.15px warm sepia contour on shaded/mid outer leaves
    if (!isHighlight && (dist > maxR * lobe[2] * 0.46 || rng() > 0.50)) {
      ctx.strokeStyle = 'rgba(54, 39, 28, 0.52)';
      ctx.lineWidth = 1.15;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-len * 0.28, 0);
    ctx.lineTo(len * 0.40, 0);
    ctx.strokeStyle = isHighlight ? 'rgba(252, 246, 224, 0.48)' : 'rgba(54, 39, 28, 0.24)';
    ctx.lineWidth = 1.0;
    ctx.stroke();
    ctx.restore();
  }

  // 3. Delicate warm sepia-olive broken perimeter contour (inkRad = 1.25, lighter on upper sunlit crown)
  if (inkCanvas) {
    const iCtx = inkCanvas.getContext('2d');
    iCtx.clearRect(0, 0, cellSize, cellSize);
    const inkRad = 1.25;
    for (let a = 0; a < 8; a++) {
      const th = (a / 8) * Math.PI * 2;
      iCtx.drawImage(cellCanvas, Math.cos(th) * inkRad, Math.sin(th) * inkRad);
    }
    iCtx.globalCompositeOperation = 'source-in';
    const inkGrad = iCtx.createLinearGradient(0, cellSize * 0.16, 0, cellSize * 0.84);
    inkGrad.addColorStop(0.0, 'rgba(72, 60, 42, 0.24)');
    inkGrad.addColorStop(0.45, 'rgba(59, 45, 34, 0.52)');
    inkGrad.addColorStop(1.0, 'rgba(59, 45, 34, 0.64)');
    iCtx.fillStyle = inkGrad;
    iCtx.fillRect(0, 0, cellSize, cellSize);

    // Subtle organic gaps in the outer ink fringe so it reads as broken hand-sketched pen work
    iCtx.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 14; k++) {
      const ang = (k / 14) * Math.PI * 2 + rng() * 0.3;
      const gx = cx + Math.cos(ang) * maxR * (0.94 + rng() * 0.16);
      const gy = cy + Math.sin(ang) * maxR * (0.94 + rng() * 0.16);
      iCtx.beginPath();
      iCtx.arc(gx, gy, 10 + rng() * 14, 0, Math.PI * 2);
      iCtx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      iCtx.fill();
    }

    iCtx.globalCompositeOperation = 'source-over';
    iCtx.drawImage(cellCanvas, 0, 0);
    atlasCtx.drawImage(inkCanvas, ox, oy);
  } else {
    atlasCtx.drawImage(cellCanvas, ox, oy);
  }
}

function ptApplyHandloomCottonWeave(ctx, size, seed, opts = {}) {
  const weaveAmp = opts.weaveAmp != null ? opts.weaveAmp : 0.075;
  const slubAmp = opts.slubAmp != null ? opts.slubAmp : 0.045;
  const washAmp = opts.washAmp != null ? opts.washAmp : 0.055;
  const rng = ptMakeRng(seed);

  const warpGain = new Float32Array(size);
  const weftGain = new Float32Array(size);
  let wWalk = 0;
  let hWalk = 0;
  for (let i = 0; i < size; i++) {
    wWalk = wWalk * 0.72 + (rng() - 0.5) * 0.55;
    hWalk = hWalk * 0.72 + (rng() - 0.5) * 0.55;
    warpGain[i] = wWalk + (rng() > 0.94 ? (rng() - 0.35) * 0.7 : 0);
    weftGain[i] = hWalk + (rng() > 0.94 ? (rng() - 0.35) * 0.7 : 0);
  }

  const washField = new Float32Array(size * size);
  ptFillPeriodicNoise(washField, size, 4, 4, 2, seed + 17);

  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  const twoPi = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    const rowOff = y * size;
    const weftWave = Math.sin((y / 2) * twoPi * 0.5);
    const weftThread = weftGain[y];
    for (let x = 0; x < size; x++) {
      const idx = (rowOff + x) * 4;
      const warpWave = Math.sin((x / 2) * twoPi * 0.5);
      const checker = (((x >> 1) + (y >> 1)) & 1) ? 1.0 : -1.0;
      const weave = (checker * 0.55 + warpWave * 0.22 + weftWave * 0.23) * weaveAmp;
      const slub = (warpGain[x] + weftThread) * slubAmp;
      const wash = (washField[rowOff + x] - 0.5) * washAmp * 2.0;
      const mul = Math.max(0.72, Math.min(1.24, 1.0 + weave + slub + wash));
      d[idx] = Math.max(0, Math.min(255, Math.round(d[idx] * mul)));
      d[idx + 1] = Math.max(0, Math.min(255, Math.round(d[idx + 1] * mul)));
      d[idx + 2] = Math.max(0, Math.min(255, Math.round(d[idx + 2] * mul)));
    }
  }
  ctx.putImageData(img, 0, 0);
}

function ptBuildClothKhadi(size = 256) {
  const canvas = ptMakeCanvas2D(size, size);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  const rng = ptMakeRng(6101);

  ctx.fillStyle = '#ece0c5';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 18; i++) {
    const bx = rng() * size;
    const by = rng() * size;
    const rx = 26 + rng() * 38;
    const ry = rx * (0.55 + rng() * 0.35);
    const warm = rng() > 0.45;
    ptPaintAmorphousWashBlotch(
      ctx,
      size,
      bx,
      by,
      rx,
      ry,
      rng() * Math.PI,
      warm ? 'rgba(248, 238, 214, 0.28)' : 'rgba(209, 177, 130, 0.24)',
      warm ? 'rgba(236, 220, 186, 0.14)' : 'rgba(192, 156, 108, 0.14)',
      'rgba(0, 0, 0, 0)'
    );
  }

  // Organic hand-spun cotton slub fibers along warp & weft
  for (let i = 0; i < 84; i++) {
    const horiz = rng() > 0.45;
    const x = rng() * size;
    const y = rng() * size;
    const len = 10 + rng() * 24;
    const shade = rng() > 0.5 ? 'rgba(252, 245, 228, 0.42)' : 'rgba(176, 142, 96, 0.28)';
    ptWrapStroke(ctx, size, () => {
      ctx.beginPath();
      if (horiz) {
        ctx.moveTo(x - len * 0.5, y);
        ctx.quadraticCurveTo(x, y + (rng() - 0.5) * 1.6, x + len * 0.5, y);
      } else {
        ctx.moveTo(x, y - len * 0.5);
        ctx.quadraticCurveTo(x + (rng() - 0.5) * 1.6, y, x, y + len * 0.5);
      }
      ctx.strokeStyle = shade;
      ctx.lineWidth = 0.8 + rng() * 1.1;
      ctx.lineCap = 'round';
      ctx.stroke();
    }, x, y, len * 0.6 + 2);
  }

  ptApplyHandloomCottonWeave(ctx, size, 6101, { weaveAmp: 0.085, slubAmp: 0.055, washAmp: 0.07 });
  return canvas;
}

function ptDrawAjrakhFlowerStamp(ctx, cx, cy, scale, rng) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rng() - 0.5) * 0.08);
  ctx.scale(scale, scale);

  // Outer scalloped peacock-teal Ajrakh halo
  ctx.fillStyle = 'rgba(34, 118, 126, 0.86)';
  for (let p = 0; p < 8; p++) {
    const a = (p / 8) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(0, -11.5, 4.2, 7.0, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Cream-ivory hand-stamped floral petals
  ctx.fillStyle = 'rgba(246, 232, 202, 0.90)';
  for (let p = 0; p < 8; p++) {
    const a = (p / 8) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(0, -9.2, 2.3, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Deep indigo inner ring + mustard core
  ctx.beginPath();
  ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
  ctx.fillStyle = '#18374c';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, 3.1, 0, Math.PI * 2);
  ctx.fillStyle = '#dfa43b';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, 1.3, 0, Math.PI * 2);
  ctx.fillStyle = '#f8ebd0';
  ctx.fill();
  ctx.restore();
}

function ptBuildClothBlockPrint(size = 256) {
  const canvas = ptMakeCanvas2D(size, size);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  const rng = ptMakeRng(6203);

  ctx.fillStyle = '#1b3e54';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 16; i++) {
    const bx = rng() * size;
    const by = rng() * size;
    const rx = 28 + rng() * 40;
    const ry = rx * (0.6 + rng() * 0.3);
    const teal = rng() > 0.45;
    ptPaintAmorphousWashBlotch(
      ctx,
      size,
      bx,
      by,
      rx,
      ry,
      rng() * Math.PI,
      teal ? 'rgba(42, 114, 122, 0.28)' : 'rgba(18, 42, 66, 0.30)',
      teal ? 'rgba(32, 86, 98, 0.16)' : 'rgba(22, 52, 74, 0.16)',
      'rgba(0, 0, 0, 0)'
    );
  }

  // 4x4 staggered Ajrakh block-print floral lattice (64px seamless repeat)
  const step = size / 4; // 64
  for (let gy = 0; gy < 4; gy++) {
    for (let gx = 0; gx < 4; gx++) {
      const cx = gx * step + step * 0.5 + (rng() - 0.5) * 1.4;
      const cy = gy * step + step * 0.5 + (rng() - 0.5) * 1.4;
      ptWrapStroke(ctx, size, () => {
        ptDrawAjrakhFlowerStamp(ctx, cx, cy, 0.96, rng);
      }, cx, cy, 22);

      // Corner mustard & cream Ajrakh diamond buds at lattice intersections
      const vx = gx * step;
      const vy = gy * step;
      ptWrapStroke(ctx, size, () => {
        ctx.save();
        ctx.translate(vx, vy);
        ctx.fillStyle = 'rgba(222, 166, 62, 0.88)';
        ctx.beginPath();
        ctx.moveTo(0, -6.5);
        ctx.lineTo(6.5, 0);
        ctx.lineTo(0, 6.5);
        ctx.lineTo(-6.5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(246, 232, 200, 0.85)';
        ctx.beginPath();
        ctx.arc(0, 0, 2.1, 0, Math.PI * 2);
        ctx.fill();
        // Tiny connecting block-print stem dots
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + Math.PI * 0.25;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 11, Math.sin(a) * 11, 1.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(228, 178, 78, 0.72)';
          ctx.fill();
        }
        ctx.restore();
      }, vx, vy, 16);
    }
  }

  ptApplyHandloomCottonWeave(ctx, size, 6203, { weaveAmp: 0.075, slubAmp: 0.04, washAmp: 0.05 });
  return canvas;
}

function ptDrawZariBand(ctx, size, yCenter, bandHalfH) {
  // Gold zari base stripe & metallic edge guard lines
  const grad = ctx.createLinearGradient(0, yCenter - bandHalfH, 0, yCenter + bandHalfH);
  grad.addColorStop(0.0, '#c88824');
  grad.addColorStop(0.22, '#f2ca68');
  grad.addColorStop(0.50, '#fae08c');
  grad.addColorStop(0.78, '#e4b248');
  grad.addColorStop(1.0, '#b9781e');

  ptWrapStroke(ctx, size, () => {
    ctx.fillStyle = grad;
    ctx.fillRect(0, yCenter - bandHalfH, size, bandHalfH * 2);

    // Dark crimson woven fretwork inset
    ctx.fillStyle = 'rgba(132, 18, 28, 0.84)';
    ctx.fillRect(0, yCenter - bandHalfH * 0.42, size, bandHalfH * 0.84);

    // Repeating gold temple triangles (kumbha) + lotus diamond motifs (16px pitch)
    const pitch = 16;
    const count = Math.round(size / pitch);
    ctx.fillStyle = '#f8dc84';
    for (let i = 0; i < count; i++) {
      const x = i * pitch;
      // Top temple tips
      ctx.beginPath();
      ctx.moveTo(x, yCenter - bandHalfH);
      ctx.lineTo(x + pitch * 0.5, yCenter - bandHalfH - 6.5);
      ctx.lineTo(x + pitch, yCenter - bandHalfH);
      ctx.closePath();
      ctx.fill();

      // Bottom temple tips
      ctx.beginPath();
      ctx.moveTo(x, yCenter + bandHalfH);
      ctx.lineTo(x + pitch * 0.5, yCenter + bandHalfH + 6.5);
      ctx.lineTo(x + pitch, yCenter + bandHalfH);
      ctx.closePath();
      ctx.fill();

      // Center gold zari diamond inside crimson inset
      ctx.beginPath();
      ctx.moveTo(x + pitch * 0.5, yCenter - bandHalfH * 0.34);
      ctx.lineTo(x + pitch * 0.82, yCenter);
      ctx.lineTo(x + pitch * 0.5, yCenter + bandHalfH * 0.34);
      ctx.lineTo(x + pitch * 0.18, yCenter);
      ctx.closePath();
      ctx.fill();
    }

    // Fine gold zari border threads
    ctx.strokeStyle = 'rgba(255, 238, 172, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, yCenter - bandHalfH * 0.56);
    ctx.lineTo(size, yCenter - bandHalfH * 0.56);
    ctx.moveTo(0, yCenter + bandHalfH * 0.56);
    ctx.lineTo(size, yCenter + bandHalfH * 0.56);
    ctx.stroke();
  }, size * 0.5, yCenter, bandHalfH + 8);
}

function ptBuildClothZariBorder(size = 256) {
  const canvas = ptMakeCanvas2D(size, size);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  const rng = ptMakeRng(6307);

  ctx.fillStyle = '#b4232c';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 18; i++) {
    const bx = rng() * size;
    const by = rng() * size;
    const rx = 24 + rng() * 38;
    const ry = rx * (0.55 + rng() * 0.35);
    const bright = rng() > 0.45;
    ptPaintAmorphousWashBlotch(
      ctx,
      size,
      bx,
      by,
      rx,
      ry,
      rng() * Math.PI,
      bright ? 'rgba(218, 66, 58, 0.28)' : 'rgba(136, 18, 32, 0.28)',
      bright ? 'rgba(198, 48, 46, 0.15)' : 'rgba(154, 24, 34, 0.15)',
      'rgba(0, 0, 0, 0)'
    );
  }

  // Ornamental gold-zari woven sari borders at seam (0/256) and mid-panel
  ptDrawZariBand(ctx, size, 0, 18);
  ptDrawZariBand(ctx, size, size * 0.5, 13);

  // Small woven gold buti dots in the vermilion field
  const butiPitch = 32;
  for (let gy = 0; gy < 8; gy++) {
    const y = gy * butiPitch + 16;
    if (y < 30 || y > size - 30 || Math.abs(y - size * 0.5) < 24) continue;
    for (let gx = 0; gx < 8; gx++) {
      const x = gx * butiPitch + ((gy & 1) ? 16 : 0);
      ptWrapStroke(ctx, size, () => {
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(244, 206, 104, 0.85)';
        ctx.fill();
      }, x, y, 4);
    }
  }

  ptApplyHandloomCottonWeave(ctx, size, 6307, { weaveAmp: 0.075, slubAmp: 0.045, washAmp: 0.05 });
  return canvas;
}

function ptDrawBandhaniDot(ctx, x, y, r, ringColor, coreColor) {
  // Soft dye-resist cream/saffron halo + pin-tied center dot
  ctx.beginPath();
  ctx.arc(x, y, r * 1.45, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 242, 212, 0.24)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = ringColor;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x, y, r * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = coreColor;
  ctx.fill();
}

function ptBuildClothBandhani(size = 256) {
  const canvas = ptMakeCanvas2D(size, size);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  const rng = ptMakeRng(6409);

  // Rich festive magenta-crimson & saffron tie-dye gradient base
  ctx.fillStyle = '#bf235d';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 20; i++) {
    const bx = rng() * size;
    const by = rng() * size;
    const rx = 26 + rng() * 44;
    const ry = rx * (0.6 + rng() * 0.35);
    const saffron = rng() > 0.42;
    ptPaintAmorphousWashBlotch(
      ctx,
      size,
      bx,
      by,
      rx,
      ry,
      rng() * Math.PI,
      saffron ? 'rgba(238, 134, 38, 0.36)' : 'rgba(156, 20, 74, 0.32)',
      saffron ? 'rgba(222, 86, 52, 0.18)' : 'rgba(182, 26, 82, 0.16)',
      'rgba(0, 0, 0, 0)'
    );
  }

  // Seamless 4x4 Bandhani tie-dye diamond lattice (64px cell)
  const cell = size / 4; // 64
  const half = cell * 0.5; // 32
  for (let gy = 0; gy < 4; gy++) {
    for (let gx = 0; gx < 4; gx++) {
      const cx = gx * cell + half;
      const cy = gy * cell + half;
      ptWrapStroke(ctx, size, () => {
        // Diamond outline made of individual hand-tied ring dots (6 per side)
        const steps = 5;
        const corners = [
          [cx, cy - half],
          [cx + half, cy],
          [cx, cy + half],
          [cx - half, cy],
        ];
        for (let e = 0; e < 4; e++) {
          const a = corners[e];
          const b = corners[(e + 1) % 4];
          for (let s = 0; s < steps; s++) {
            const t = s / steps;
            const dx = a[0] + (b[0] - a[0]) * t + (rng() - 0.5) * 1.1;
            const dy = a[1] + (b[1] - a[1]) * t + (rng() - 0.5) * 1.1;
            ptDrawBandhaniDot(ctx, dx, dy, 2.35, '#fff4da', '#d83858');
          }
        }
        // Central saffron/ivory rosette of tied dots
        ptDrawBandhaniDot(ctx, cx, cy, 3.0, '#ffeaa8', '#c82652');
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2;
          const px = cx + Math.cos(ang) * 9.5 + (rng() - 0.5) * 0.9;
          const py = cy + Math.sin(ang) * 9.5 + (rng() - 0.5) * 0.9;
          ptDrawBandhaniDot(ctx, px, py, 2.1, '#fff6e0', '#e0523c');
        }
      }, cx, cy, half + 5);
    }
  }

  ptApplyHandloomCottonWeave(ctx, size, 6409, { weaveAmp: 0.075, slubAmp: 0.04, washAmp: 0.055 });
  return canvas;
}

function ptBuildGlowHalo() {
  const size = 128;
  const canvas = ptMakeCanvas2D(size, size);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const cx = size * 0.5;
  const cy = size * 0.5;

  // Soft outer watercolor peach-gold bloom
  const outer = ctx.createRadialGradient(cx, cy, 2, cx, cy, size * 0.48);
  outer.addColorStop(0.0, 'rgba(255, 250, 234, 0.96)');
  outer.addColorStop(0.18, 'rgba(255, 232, 174, 0.82)');
  outer.addColorStop(0.42, 'rgba(255, 198, 102, 0.44)');
  outer.addColorStop(0.72, 'rgba(255, 162, 72, 0.14)');
  outer.addColorStop(1.0, 'rgba(255, 148, 60, 0.0)');
  ctx.fillStyle = outer;
  ctx.fillRect(0, 0, size, size);

  // Subtle organic watercolor halo variation so lantern glows feel hand-painted
  const rng = ptMakeRng(9941);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rng() * 0.4;
    const ox = cx + Math.cos(a) * 6;
    const oy = cy + Math.sin(a) * 6;
    const g = ctx.createRadialGradient(ox, oy, 1, ox, oy, size * 0.34);
    g.addColorStop(0.0, 'rgba(255, 244, 210, 0.16)');
    g.addColorStop(0.6, 'rgba(255, 188, 92, 0.08)');
    g.addColorStop(1.0, 'rgba(255, 160, 68, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ox, oy, size * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

function ptBuildCanopyAtlas() {
  const size = 1024;
  const cols = 2;
  const rows = 2;
  const cellSize = size / cols; // 512
  const canvas = ptMakeCanvas2D(size, size);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const rng = ptMakeRng(812937);
  for (const spec of PAPER_CANOPY_SPEC) {
    ptDrawCanopyClusterCell(ctx, spec.col * cellSize, spec.row * cellSize, cellSize, spec.index, rng);
  }
  return canvas;
}

function createPaperWatercolorTextures(renderer = null) {
  const hwMaxAniso =
    renderer &&
    renderer.capabilities &&
    typeof renderer.capabilities.getMaxAnisotropy === 'function'
      ? renderer.capabilities.getMaxAnisotropy()
      : 4;
  const anisotropy = Math.max(1, Math.min(4, hwMaxAniso || 1));

  const texSize = 512;
  const substrate = ptBuildColdPressSubstrate(texSize, 4101);
  const earthCanvas = ptBuildWatercolorEarth(texSize, substrate);
  const meadowCanvas = ptBuildWatercolorMeadow(texSize, substrate);
  const plasterCanvas = ptBuildWatercolorPlaster(texSize, substrate);
  const roofCanvas = ptBuildWatercolorRoof(texSize, substrate);
  const barkCanvas = ptBuildWatercolorBark(texSize, substrate);
  const atlasCanvas = ptBuildBotanicalAtlas();
  const canopyCanvas = ptBuildCanopyAtlas();
  const haloCanvas = ptBuildGlowHalo();
  const clothSize = 256;
  const khadiCanvas = ptBuildClothKhadi(clothSize);
  const blockPrintCanvas = ptBuildClothBlockPrint(clothSize);
  const zariBorderCanvas = ptBuildClothZariBorder(clothSize);
  const bandhaniCanvas = ptBuildClothBandhani(clothSize);

  const wrapTex = (canvas, opts) => {
    if (!canvas) return null;
    if (typeof THREE === 'undefined') return canvas;
    return ptConfigureTex(new THREE.CanvasTexture(canvas), opts);
  };

  const coldPressPaper = wrapTex(substrate.canvas, { repeat: true, srgb: false, anisotropy, flipY: true });
  const watercolorEarth = wrapTex(earthCanvas, { repeat: true, srgb: true, anisotropy, flipY: true });
  const watercolorMeadow = wrapTex(meadowCanvas, { repeat: true, srgb: true, anisotropy, flipY: true });
  const watercolorPlaster = wrapTex(plasterCanvas, { repeat: true, srgb: true, anisotropy, flipY: true });
  const watercolorRoof = wrapTex(roofCanvas, { repeat: true, srgb: true, anisotropy, flipY: true });
  const watercolorBark = wrapTex(barkCanvas, { repeat: true, srgb: true, anisotropy, flipY: true });
  const paperBotanicalAtlas = wrapTex(atlasCanvas, { repeat: false, srgb: true, anisotropy, flipY: true });
  const paperCanopyAtlas = wrapTex(canopyCanvas, { repeat: false, srgb: true, anisotropy, flipY: true });
  const paperGlowHalo = wrapTex(haloCanvas, { repeat: false, srgb: true, anisotropy: 1, flipY: true });
  const clothKhadi = wrapTex(khadiCanvas, { repeat: true, srgb: true, anisotropy, flipY: true });
  const clothBlockPrint = wrapTex(blockPrintCanvas, { repeat: true, srgb: true, anisotropy, flipY: true });
  const clothZariBorder = wrapTex(zariBorderCanvas, { repeat: true, srgb: true, anisotropy, flipY: true });
  const clothBandhani = wrapTex(bandhaniCanvas, { repeat: true, srgb: true, anisotropy, flipY: true });

  function dispose() {
    const all = [
      coldPressPaper,
      watercolorEarth,
      watercolorMeadow,
      watercolorPlaster,
      watercolorRoof,
      watercolorBark,
      paperBotanicalAtlas,
      paperCanopyAtlas,
      paperGlowHalo,
      clothKhadi,
      clothBlockPrint,
      clothZariBorder,
      clothBandhani,
    ];
    for (const tex of all) {
      if (tex && typeof tex.dispose === 'function') tex.dispose();
    }
  }

  return {
    anisotropy,
    coldPressPaper,
    watercolorEarth,
    watercolorMeadow,
    watercolorPlaster,
    watercolorRoof,
    watercolorBark,
    paperBotanicalAtlas,
    paperCanopyAtlas,
    paperGlowHalo,
    clothKhadi,
    clothBlockPrint,
    clothZariBorder,
    clothBandhani,
    botanicalTiles: PAPER_BOTANICAL_TILES,
    canopyTiles: PAPER_CANOPY_TILES,
    getPaperBotanicalUV,
    getPaperCanopyUV,
    dispose,
  };
}

if (typeof window !== 'undefined') {
  window.__kesarganjPaperTextures = Object.freeze({
    PAPER_BOTANICAL_SPEC,
    PAPER_BOTANICAL_TILES,
    PAPER_CANOPY_SPEC,
    PAPER_CANOPY_TILES,
    getPaperBotanicalUV,
    getPaperCanopyUV,
    createPaperWatercolorTextures,
  });
}
