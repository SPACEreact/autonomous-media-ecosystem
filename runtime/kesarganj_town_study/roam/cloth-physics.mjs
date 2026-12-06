// Real cloth on the courtyard clothesline: a Verlet-simulated rope sags under the laundry, and every
// garment is a particle grid with stretch, shear and bend constraints, gravity, and aerodynamic drag
// against the town's wind field (sampleWind), so cloth billows, flaps and settles instead of swaying
// as one rigid card. Dupattas hang folded over the rope; kurtas and towels are pegged at two points.
// Runs as a frame hook; deterministic for a fixed dt (film capture steps it exactly).
(function registerClothPhysics() {
  if (typeof window === 'undefined') return;
  const LINE_A = [50.48, 157.80, 9.58], LINE_B = [60.05, 150.15, 9.05];
  const GARMENTS = [
    // t: position along the rope; w/h metres; kind: 'pegged' (two pegs at the top corners) or 'folded' (draped over the rope)
    { t: 0.10, w: 0.56, h: 1.70, kind: 'folded', color: 0xc8402e, border: 0xe9b54a },   // red dupatta with gold border
    { t: 0.24, w: 0.62, h: 0.80, kind: 'pegged', color: 0xf1e6cf, border: 0xf1e6cf },   // khadi kurta
    { t: 0.36, w: 0.46, h: 0.52, kind: 'pegged', color: 0xd9822b, border: 0xb34a2a },   // saffron gamcha
    { t: 0.50, w: 0.60, h: 1.90, kind: 'folded', color: 0x2f6f78, border: 0xe0c27a },   // peacock dupatta
    { t: 0.63, w: 0.66, h: 0.84, kind: 'pegged', color: 0x4a6f9c, border: 0x4a6f9c },   // indigo kurta
    { t: 0.75, w: 0.42, h: 0.48, kind: 'pegged', color: 0xe8c95a, border: 0xc0392b },   // check towel
    { t: 0.88, w: 0.58, h: 1.50, kind: 'folded', color: 0xb8336a, border: 0xf2d27a },   // rani-pink dupatta
  ];
  const ROPE_N = 30, GRAV = -9.81, ITER = 10, SUB = 3, AIR = 1.15, DAMP = 0.992;
  let iters = ITER;                       // per-frame solver iterations (distance LOD lowers it)

  const state = { ready: false, garments: 0, particles: 0, steps: 0 };
  let scene = null, rope = null, cloths = [], mesh = null, ropeMesh = null, dummy = null, simTime = 0;

  function makeRope() {
    const n = ROPE_N, p = new Float32Array(n * 3), q = new Float32Array(n * 3), inv = new Float32Array(n), mass = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      for (let a = 0; a < 3; a++) p[i * 3 + a] = q[i * 3 + a] = LINE_A[a] + (LINE_B[a] - LINE_A[a]) * t;
      p[i * 3 + 2] -= Math.sin(Math.PI * t) * 0.35; q[i * 3 + 2] = p[i * 3 + 2];
      mass[i] = 0.04; inv[i] = (i === 0 || i === n - 1) ? 0 : 1;
    }
    const len = Math.hypot(LINE_B[0] - LINE_A[0], LINE_B[1] - LINE_A[1], LINE_B[2] - LINE_A[2]) * 1.012 / (n - 1);
    return { n, p, q, inv, mass, len };
  }
  function ropeAt(t, out) {
    const f = t * (rope.n - 1), i = Math.min(rope.n - 2, Math.floor(f)), u = f - i;
    for (let a = 0; a < 3; a++) out[a] = rope.p[i * 3 + a] * (1 - u) + rope.p[(i + 1) * 3 + a] * u;
    return [i, u];
  }

  function makeCloth(g, idx) {
    const cols = 8, rows = g.kind === 'folded' ? 22 : 10;
    const n = cols * rows, p = new Float32Array(n * 3), q = new Float32Array(n * 3), inv = new Float32Array(n);
    const dirx = LINE_B[0] - LINE_A[0], diry = LINE_B[1] - LINE_A[1], dl = Math.hypot(dirx, diry);
    const ax = dirx / dl, ay = diry / dl, nx = -ay, ny = ax;                 // along-rope and across-rope axes
    const base = [0, 0, 0]; ropeAt(g.t, base);
    const dw = g.w / (cols - 1), dh = g.h / (rows - 1);
    const pins = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const k = r * cols + c, along = (c - (cols - 1) / 2) * dw;
      let x = base[0] + ax * along, y = base[1] + ay * along, z = base[2];
      if (g.kind === 'folded') {
        // hangs down one side, over the rope, and down the other side (rows 0..mid..end)
        const mid = (rows - 1) / 2, s = (r - mid) * dh;
        const side = s < 0 ? -1 : 1;
        x += nx * side * 0.035; y += ny * side * 0.035; z -= Math.abs(s);
        if (Math.abs(r - mid) < 0.6) pins.push([k, c]);
      } else {
        z -= r * dh;
        if (r === 0 && (c === 0 || c === cols - 1 || c === Math.round((cols - 1) / 2) && g.w > 0.6)) pins.push([k, c]);
      }
      p[k * 3] = q[k * 3] = x; p[k * 3 + 1] = q[k * 3 + 1] = y; p[k * 3 + 2] = q[k * 3 + 2] = z;
      inv[k] = 1;
    }
    for (const [k] of pins) inv[k] = 0;
    // constraints: structural, shear, bend (skip-one)
    const cons = [];
    const add = (a, b, stiff) => cons.push(a, b, Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]), stiff);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const k = r * cols + c;
      if (c + 1 < cols) add(k, k + 1, 1);
      if (r + 1 < rows) add(k, k + cols, 1);
      if (c + 1 < cols && r + 1 < rows) { add(k, k + cols + 1, 0.6); add(k + 1, k + cols, 0.6); }
      if (c + 2 < cols) add(k, k + 2, 0.18);
      if (r + 2 < rows) add(k, k + 2 * cols, 0.18);
    }
    // triangles
    const tri = [];
    for (let r = 0; r + 1 < rows; r++) for (let c = 0; c + 1 < cols; c++) {
      const k = r * cols + c; tri.push(k, k + cols, k + 1, k + 1, k + cols, k + cols + 1);
    }
    const pinT = pins.map(([k, c]) => [k, g.t + ((c - (cols - 1) / 2) * dw) / (dl * 1.0)]);
    return { g, idx, cols, rows, n, p, q, inv, cons: new Float32Array(cons), tri: new Uint32Array(tri), pinT, acc: new Float32Array(n * 3), phase: idx * 1.7 };
  }

  const tmp = [0, 0, 0];
  function windAt(x, y, z, t) {
    if (typeof sampleWind === 'function') {
      const w = sampleWind(x, y, z, t);
      if (w && Number.isFinite(w.x)) return [w.x, w.y, w.z || 0];
      if (Array.isArray(w)) return w;
    }
    const g = 0.6 + 0.4 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1.3);
    return [1.4 * g, 0.9 * g, 0];
  }

  function stepRope(h) {
    const R = rope;
    for (let i = 0; i < R.n; i++) {
      if (!R.inv[i]) continue;
      for (let a = 0; a < 3; a++) {
        const k = i * 3 + a, v = (R.p[k] - R.q[k]) * DAMP; R.q[k] = R.p[k];
        R.p[k] += v + (a === 2 ? GRAV * h * h * (1 + R.mass[i] * 10) : 0);
      }
    }
    for (let it = 0; it < iters; it++) for (let i = 0; i + 1 < R.n; i++) relax(R.p, R.inv, i, i + 1, R.len, 1);
  }
  function relax(P, I, a, b, rest, stiff) {
    const ax = a * 3, bx = b * 3;
    const dx = P[bx] - P[ax], dy = P[bx + 1] - P[ax + 1], dz = P[bx + 2] - P[ax + 2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, wa = I[a], wb = I[b], ws = wa + wb;
    if (!ws) return;
    const k = (d - rest) / d / ws * stiff;
    P[ax] += dx * k * wa; P[ax + 1] += dy * k * wa; P[ax + 2] += dz * k * wa;
    P[bx] -= dx * k * wb; P[bx + 1] -= dy * k * wb; P[bx + 2] -= dz * k * wb;
  }
  function stepCloth(C, h, t) {
    const P = C.p, Q = C.q, A = C.acc, n = C.n;
    A.fill(0);
    // aerodynamic force per triangle: pressure along the normal from relative wind
    const T = C.tri;
    for (let i = 0; i < T.length; i += 3) {
      const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3;
      const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
      const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
      const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;   // |n| = 2*area
      const cx = (P[a] + P[b] + P[c]) / 3, cy = (P[a + 1] + P[b + 1] + P[c + 1]) / 3, cz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
      const w = windAt(cx, cy, cz, t + C.phase * 0.13);
      const vx = ((P[a] - Q[a]) + (P[b] - Q[b]) + (P[c] - Q[c])) / (3 * h);
      const vy = ((P[a + 1] - Q[a + 1]) + (P[b + 1] - Q[b + 1]) + (P[c + 1] - Q[c + 1])) / (3 * h);
      const vz = ((P[a + 2] - Q[a + 2]) + (P[b + 2] - Q[b + 2]) + (P[c + 2] - Q[c + 2])) / (3 * h);
      const rx = w[0] * 1.6 - vx, ry = w[1] * 1.6 - vy, rz = w[2] - vz;
      const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1e-6;
      const f = AIR * (rx * nx + ry * ny + rz * nz) / nl * 0.5;          // pressure x area
      const fx = nx * f / 3, fy = ny * f / 3, fz = nz * f / 3;
      for (const k of [a, b, c]) { A[k] += fx; A[k + 1] += fy; A[k + 2] += fz; }
    }
    const m = 0.11 * (C.g.w * C.g.h) / n * 9;                             // light cotton (~110 g/m2, scaled)
    for (let i = 0; i < n; i++) {
      if (!C.inv[i]) continue;
      for (let a = 0; a < 3; a++) {
        const k = i * 3 + a, v = (P[k] - Q[k]) * DAMP; Q[k] = P[k];
        P[k] += v + (A[k] / m + (a === 2 ? GRAV : 0)) * h * h;
      }
    }
    // pins follow the rope
    for (const [k, rt] of C.pinT) { ropeAt(Math.min(0.999, Math.max(0.001, rt)), tmp); P[k * 3] = tmp[0]; P[k * 3 + 1] = tmp[1]; P[k * 3 + 2] = tmp[2] + (C.g.kind === 'folded' ? 0.012 : -0.01); }
    const K = C.cons;
    for (let it = 0; it < iters; it++) for (let j = 0; j < K.length; j += 4) relax(P, C.inv, K[j], K[j + 1], K[j + 2], K[j + 3]);
    // the rope is a solid line the folded cloth rests on: keep cloth below/beside it near the fold
    for (let i = 0; i < n; i++) {
      if (!C.inv[i]) continue;
      ropeAt(C.g.t, tmp);
      const dz = P[i * 3 + 2] - tmp[2];
      if (dz > 0.02) P[i * 3 + 2] = tmp[2] + 0.02;
    }
  }

  function buildMeshes(srcMat) {
    let vcount = 0, icount = 0;
    for (const C of cloths) { vcount += C.n * 2; icount += C.tri.length * 2; }
    const pos = new Float32Array(vcount * 3), col = new Float32Array(vcount * 3), uv = new Float32Array(vcount * 2), sway = new Float32Array(vcount), ph = new Float32Array(vcount);
    const idx = new Uint32Array(icount);
    let vo = 0, io = 0;
    const c0 = new THREE.Color(), c1 = new THREE.Color();
    for (const C of cloths) {
      C.vo = vo;
      c0.setHex(C.g.color, THREE.SRGBColorSpace); c1.setHex(C.g.border, THREE.SRGBColorSpace);
      // two layers (front/back offset along the normal) so each side lights correctly
      for (let side = 0; side < 2; side++) {
        for (let r = 0; r < C.rows; r++) for (let c = 0; c < C.cols; c++) {
          const k = r * C.cols + c, v = vo + side * C.n + k;
          const edgeR = C.g.kind === 'folded' ? Math.min(r, C.rows - 1 - r) : C.rows - 1 - r;
          const isBorder = edgeR < 1 || c === 0 || c === C.cols - 1;
          const cc = isBorder ? c1 : c0;
          const shade = 0.93 + 0.07 * ((r * 7 + c * 3) % 5) / 4;
          col[v * 3] = cc.r * shade; col[v * 3 + 1] = cc.g * shade; col[v * 3 + 2] = cc.b * shade;
          uv[v * 2] = c / (C.cols - 1); uv[v * 2 + 1] = r / (C.rows - 1);
        }
        for (let i = 0; i < C.tri.length; i += 3) {
          const b = vo + side * C.n;
          if (side === 0) { idx[io++] = b + C.tri[i]; idx[io++] = b + C.tri[i + 1]; idx[io++] = b + C.tri[i + 2]; }
          else { idx[io++] = b + C.tri[i]; idx[io++] = b + C.tri[i + 2]; idx[io++] = b + C.tri[i + 1]; }
        }
      }
      vo += C.n * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(vcount * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));     // the shader's wind sway stays off: physics moves the cloth
    geo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    mesh = new THREE.Mesh(geo, srcMat);
    mesh.name = 'cloth-physics-laundry'; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    scene.add(mesh);
    const ropeGeo = new THREE.CylinderGeometry(0.011, 0.011, 1, 6); ropeGeo.rotateZ(Math.PI / 2);
    ropeMesh = new THREE.InstancedMesh(ropeGeo, srcMat, ROPE_N - 1);
    ropeMesh.name = 'cloth-physics-rope'; ropeMesh.castShadow = true; ropeMesh.frustumCulled = false;
    const rc = new THREE.Color(0x524030);
    for (let i = 0; i < ROPE_N - 1; i++) ropeMesh.setColorAt(i, rc);
    scene.add(ropeMesh);
    dummy = new THREE.Object3D();
  }

  function writeMeshes() {
    const pos = mesh.geometry.attributes.position.array, nrm = mesh.geometry.attributes.normal.array;
    nrm.fill(0);
    for (const C of cloths) {
      const P = C.p;
      // vertex normals from the particle grid
      const nn = new Float32Array(C.n * 3);
      for (let i = 0; i < C.tri.length; i += 3) {
        const a = C.tri[i] * 3, b = C.tri[i + 1] * 3, c = C.tri[i + 2] * 3;
        const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
        const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
        const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
        for (const k of [a, b, c]) { nn[k] += nx; nn[k + 1] += ny; nn[k + 2] += nz; }
      }
      for (let i = 0; i < C.n; i++) {
        let nx = nn[i * 3], ny = nn[i * 3 + 1], nz = nn[i * 3 + 2]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        for (let side = 0; side < 2; side++) {
          const s = side ? -1 : 1, v = (C.vo + side * C.n + i) * 3;
          pos[v] = P[i * 3] + nx * 0.0025 * s; pos[v + 1] = P[i * 3 + 1] + ny * 0.0025 * s; pos[v + 2] = P[i * 3 + 2] + nz * 0.0025 * s;
          nrm[v] = nx * s; nrm[v + 1] = ny * s; nrm[v + 2] = nz * s;
        }
      }
    }
    mesh.geometry.attributes.position.needsUpdate = true; mesh.geometry.attributes.normal.needsUpdate = true;
    mesh.geometry.computeBoundingSphere();
    const R = rope.p;
    for (let i = 0; i + 1 < ROPE_N; i++) {
      const a = i * 3, b = a + 3, dx = R[b] - R[a], dy = R[b + 1] - R[a + 1], dz = R[b + 2] - R[a + 2], l = Math.hypot(dx, dy, dz);
      dummy.position.set((R[a] + R[b]) / 2, (R[a + 1] + R[b + 1]) / 2, (R[a + 2] + R[b + 2]) / 2);
      dummy.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(dx / l, dy / l, dz / l));
      dummy.scale.set(l * 1.04, 1, 1); dummy.updateMatrix(); ropeMesh.setMatrixAt(i, dummy.matrix);
    }
    ropeMesh.instanceMatrix.needsUpdate = true;
  }

  function settle(seconds) { const h = 1 / 120; for (let i = 0; i < seconds * 120; i++) { stepRope(h); for (const C of cloths) stepCloth(C, h, simTime); simTime += h; } }

  const hook = {
    init(sc) {
      scene = sc;
      let old = null; sc.traverse((o) => { if (o.name === 'paper-clothesline') old = o; });
      if (!old) { state.error = 'clothesline not found'; return; }
      old.visible = false;
      rope = makeRope();
      // garments weigh the rope down where they hang
      for (const g of GARMENTS) { const i = Math.round(g.t * (ROPE_N - 1)); rope.mass[i] += g.w * g.h * 0.11 * (g.kind === 'folded' ? 2 : 1); }
      cloths = GARMENTS.map(makeCloth);
      buildMeshes(old.material);
      settle(2.5);                                                    // start from a hung, settled state
      writeMeshes();
      state.ready = true; state.garments = cloths.length; state.particles = cloths.reduce((s, C) => s + C.n, 0) + ROPE_N;
    },
    update(time, dt, eye) {
      if (!state.ready || !(dt > 0)) return;
      // Level of detail: full simulation near the courtyard and during film capture; a lighter solve
      // at middle distance; frozen when far away (the cloth reads as still from there).
      const filming = Boolean(window.__kesarganjFilm?.capture) || Boolean(window.__kesarganjFilm?.active);
      const d = eye ? Math.hypot(eye[0] - (LINE_A[0] + LINE_B[0]) / 2, eye[1] - (LINE_A[1] + LINE_B[1]) / 2) : 0;
      if (!filming && d > 45) { state.lod = 'frozen'; return; }
      const near = filming || d < 18;
      state.lod = near ? 'full' : 'light';
      iters = near ? ITER : 4;
      const steps = near ? Math.min(8, Math.max(1, Math.round(dt * 60 * SUB / 1))) : 1;
      const h = Math.min(dt, 0.1) / steps;
      for (let s = 0; s < steps; s++) { stepRope(h); for (const C of cloths) stepCloth(C, h, time); }
      state.steps += steps;
      writeMeshes();
    },
  };
  window.__kesarganjCloth = state;
  (window.__kesarganjFrameHooks = window.__kesarganjFrameHooks || []).push(hook);
})();
