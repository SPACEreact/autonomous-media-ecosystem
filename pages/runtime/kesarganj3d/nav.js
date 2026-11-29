// Walkable grid for townsfolk, sampled once from the roam colliders: a cell is
// open when there is ground at street or platform height, no water, and nothing
// solid at body height. A* over 8 neighbours, then string-pulled so walkers cut
// straight across open ground instead of zig-zagging along cells.
export function makeNav(col, { x0 = -48, x1 = 52, z0 = -46, z1 = 24, cell = 0.5, yMax = 1.3 } = {}) {
  const W = Math.round((x1 - x0) / cell), H = Math.round((z1 - z0) / cell);
  const hgt = new Float32Array(W * H).fill(NaN), open = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell;
    const g = col.ground(x, z, yMax + 0.6);
    if (g.y === -Infinity || g.water || g.y < -0.6 || g.y > yMax) continue;
    if (col.blocked(x, z, g.y, 0.22)) continue;
    hgt[j * W + i] = g.y; open[j * W + i] = 1;
  }
  // a cell is only walkable if its neighbours are within a step (no ledges)
  const ok = (i, j) => i >= 0 && j >= 0 && i < W && j < H && open[j * W + i] === 1;
  const idx = (x, z) => [Math.floor((x - x0) / cell), Math.floor((z - z0) / cell)];
  const step = (a, b) => Math.abs(hgt[a] - hgt[b]) < 0.45;
  function nearestOpen(x, z) {
    const [ci, cj] = idx(x, z);
    for (let r = 0; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      if (ok(ci + di, cj + dj)) return [ci + di, cj + dj];
    }
    return null;
  }
  // line of sight across open cells (for string pulling)
  function clear(a, b) {
    const [ai, aj] = a, [bi, bj] = b, n = Math.max(Math.abs(bi - ai), Math.abs(bj - aj)) * 2;
    let prev = aj * W + ai;
    for (let k = 1; k <= n; k++) {
      const i = Math.round(ai + (bi - ai) * k / n), j = Math.round(aj + (bj - aj) * k / n);
      if (!ok(i, j)) return false; const c = j * W + i; if (!step(prev, c)) return false; prev = c;
    }
    return true;
  }
  const cache = new Map();
  function find(ax, az, bx, bz) {
    const s = nearestOpen(ax, az), e = nearestOpen(bx, bz);
    if (!s || !e) return null;
    const key = `${s}|${e}`; if (cache.has(key)) return cache.get(key);
    const N = W * H, gS = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const heap = [], push = (f, c) => { heap.push([f, c]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    const si = s[1] * W + s[0], ei = e[1] * W + e[0], ex = e[0], ez = e[1];
    gS[si] = 0; push(0, si);
    let found = false, it = 0;
    while (heap.length && it++ < 60000) {
      const [, c] = pop(); if (closed[c]) continue; closed[c] = 1;
      if (c === ei) { found = true; break; }
      const ci = c % W, cj = (c / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const ni = ci + di, nj = cj + dj; if (!ok(ni, nj)) continue;
        if (di && dj && (!ok(ci + di, cj) || !ok(ci, cj + dj))) continue;     // no corner cutting
        const n = nj * W + ni; if (closed[n] || !step(c, n)) continue;
        const g = gS[c] + (di && dj ? 1.414 : 1);
        if (g < gS[n]) { gS[n] = g; from[n] = c; push(g + Math.hypot(ni - ex, nj - ez), n); }
      }
    }
    if (!found) { cache.set(key, null); return null; }
    const cells = []; for (let c = ei; c !== -1; c = from[c]) cells.push([c % W, (c / W) | 0]); cells.reverse();
    const pulled = [cells[0]]; let a = 0;
    for (let k = 2; k < cells.length; k++) if (!clear(cells[a], cells[k])) { pulled.push(cells[k - 1]); a = k - 1; }
    if (cells.length > 1) pulled.push(cells[cells.length - 1]);
    const pts = pulled.map(([i, j]) => [x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell]);
    cache.set(key, pts); return pts;
  }
  return {
    W, H, x0, z0, cell, open, hgt, find,
    // ground height under a walker (street, steps, platform)
    height(x, z) { const [i, j] = idx(x, z); const h = i >= 0 && j >= 0 && i < W && j < H ? hgt[j * W + i] : NaN; return Number.isNaN(h) ? null : h; },
    isOpen(x, z) { const [i, j] = idx(x, z); return ok(i, j); },
    // debug: the grid as a picture (open cells shaded by height)
    toCanvas(scale = 3) {
      const c = document.createElement('canvas'); c.width = W * scale; c.height = H * scale; const g = c.getContext('2d');
      g.fillStyle = '#222'; g.fillRect(0, 0, c.width, c.height);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (open[j * W + i]) { const y = hgt[j * W + i]; g.fillStyle = y > 0.6 ? '#6a8ac0' : y < -0.1 ? '#c0a06a' : '#9ab07a'; g.fillRect(i * scale, j * scale, scale, scale); }
      g.fillStyle = '#fff'; g.font = '10px sans-serif';
      for (let x = Math.ceil(x0 / 10) * 10; x < x1; x += 10) { g.fillRect((x - x0) / cell * scale, 0, 1, c.height); g.fillText(x, (x - x0) / cell * scale + 2, 10); }
      for (let z = Math.ceil(z0 / 10) * 10; z < z1; z += 10) { g.fillRect(0, (z - z0) / cell * scale, c.width, 1); g.fillText(z, 2, (z - z0) / cell * scale - 2); }
      return c;
    },
  };
}
