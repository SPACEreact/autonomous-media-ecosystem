// Kesarganj Film Director: shot-scripted cinematography for in-game video.
// Plain script module (no import/export), packed after dream-look.mjs. World is Z-up, metres.
//
//  * Actors walk on a navigation grid baked from the real scene geometry, so they leave a house
//    through its door and walk around walls, trees and the windmill instead of through them.
//  * Walk speed is matched to the measured stride of the walk clip (no foot sliding); starts,
//    stops and turns accelerate; head looks ahead along the path.
//  * Work actions are solved in world space on the skeleton: two-bone arm and leg IK, distributed
//    spine bend, fingers curled around the tool, the tool fitted to the actual palms every frame.
//  * Face: expression layer (brows, lids, mouth) on the existing painted face rig.
//  * Camera: physical lenses (focal length on a Super 35 gate, f-stop, focus distance), moves
//    (dolly, crane, track, orbit, handheld), rack focus, cuts on one continuous performance.
//  * Post: depth-of-field bokeh from the depth buffer, anamorphic streaks, halation, lens
//    distortion, chromatic aberration, film grade (CDL + split tone + print contrast), grain,
//    gate letterbox; optional sub-frame accumulation for 180-degree shutter motion blur.

const FILM_SENSOR_W_MM = 24.89;   // Super 35

const FILM_LENSES = {
  // spherical, warm, gentle falloff
  cooke: { squeeze: 1, ca: 0.6, distort: 0.012, vig: 0.28, streak: 0, hal: 0.22, bokehCat: 0.0, gate: 0 },
  // anamorphic: oval bokeh, blue streak flares, barrel distortion, 2.39 gate
  anamorphic: { squeeze: 0.6, ca: 1.1, distort: 0.045, vig: 0.38, streak: 0.55, hal: 0.3, bokehCat: 0.25, gate: 2.39 },
  // vintage Soviet look: swirly cat-eye bokeh, strong CA and vignette
  helios: { squeeze: 1, ca: 1.8, distort: 0.02, vig: 0.5, streak: 0, hal: 0.35, bokehCat: 0.7, gate: 0 },
  // macro: clean, tiny depth of field, slight CA
  macro: { squeeze: 1, ca: 0.4, distort: 0.004, vig: 0.22, streak: 0, hal: 0.18, bokehCat: 0.1, gate: 0 },
  clean: { squeeze: 1, ca: 0.2, distort: 0, vig: 0.15, streak: 0, hal: 0.12, bokehCat: 0, gate: 0 },
};

const FILM_GRADES = {
  // print-film emulation: warm highlights, teal shadows, rolled-off contrast
  // clean morning: neutralises the golden palette's yellow, teal shade, warm skin
  morning: { exposure: 1.1, slope: [0.96, 1.0, 1.07], offset: [-0.006, 0.0, 0.012], power: [1.02, 1.0, 0.98], sat: 1.04, contrast: 0.3, shadow: [0.3, 0.46, 0.55], high: [0.95, 0.8, 0.62], split: 0.14, grain: 0.035, black: 0.015 },
  kodak2383: { exposure: 1.08, slope: [1.02, 1.0, 0.96], offset: [0.004, -0.004, -0.012], power: [1.0, 1.02, 1.06], sat: 1.06, contrast: 0.32, shadow: [0.32, 0.46, 0.52], high: [1.0, 0.82, 0.6], split: 0.16, grain: 0.05, black: 0.018 },
  golden: { exposure: 1.06, slope: [1.08, 1.0, 0.86], offset: [0.01, 0.0, -0.016], power: [0.96, 1.0, 1.08], sat: 1.1, contrast: 0.26, shadow: [0.36, 0.4, 0.5], high: [1.0, 0.78, 0.5], split: 0.2, grain: 0.045, black: 0.02 },
  monsoon: { exposure: 0.95, slope: [0.94, 1.02, 1.04], offset: [-0.01, 0.0, 0.01], power: [1.06, 1.0, 0.98], sat: 0.9, contrast: 0.3, shadow: [0.24, 0.42, 0.46], high: [0.92, 0.96, 1.0], split: 0.18, grain: 0.06, black: 0.02 },
  bleach: { exposure: 1.0, slope: [1.0, 1.0, 1.0], offset: [0, 0, 0], power: [1.05, 1.05, 1.05], sat: 0.62, contrast: 0.55, shadow: [0.4, 0.44, 0.48], high: [1.0, 0.96, 0.9], split: 0.1, grain: 0.07, black: 0.01 },
  night: { exposure: 1.1, slope: [0.86, 0.96, 1.1], offset: [-0.005, 0.0, 0.015], power: [1.08, 1.02, 0.96], sat: 0.85, contrast: 0.35, shadow: [0.16, 0.26, 0.44], high: [1.0, 0.8, 0.55], split: 0.25, grain: 0.08, black: 0.012 },
  neutral: { exposure: 1.0, slope: [1, 1, 1], offset: [0, 0, 0], power: [1, 1, 1], sat: 1, contrast: 0.15, shadow: [0.5, 0.5, 0.5], high: [0.5, 0.5, 0.5], split: 0, grain: 0.03, black: 0.0 },
};

// -------------------------------------------------------------------------------------------
// Shot scripts. One continuous performance (actors' timeline) covered by camera setups (shots)
// that cut on the same clock, so continuity is exact across cuts.
const FILM_SCRIPTS = {
  'farmer-returns': {
    title: 'The Farmer Returns',
    tod: [7.4, 8.1], weather: 'clear', palette: 'golden', grade: 'morning',
    marks: {
      inside: [64.15, 161.55], porch: [64.0, 156.9],
      // the bare strip between the plots runs at y = 173.5 + 0.11 (x - 70.3)
      strip: [70.3, 173.5], strip2: [71.25, 173.6], stripEast: [75.4, 174.06], mill: [74.6, 166.0, 6.5],
    },
    actors: [{
      id: 'farmer', arch: 'farmer', tint: 0xb88d51, start: 'inside', yaw: -Math.PI / 2, prop: 'hoe', propMode: 'shoulder',
      timeline: [
        { do: 'idle', dur: 1.6, face: 'calm' },
        { do: 'walk', to: 'porch', speed: 1.05, face: 'calm' },
        { do: 'look', at: 'mill', dur: 1.4, face: 'content' },
        { do: 'walk', to: 'strip', speed: 1.2, face: 'calm', faceYaw: 0.11 },
        { do: 'ready', dur: 1.1, face: 'focused' },
        { do: 'hoe', strokes: 4, face: 'focused' },
        { do: 'wipeBrow', dur: 2.6, face: 'tired' },
        { do: 'hoe', strokes: 2, face: 'focused' },
        { do: 'step', to: 'strip2', faceYaw: 0.11 },
        { do: 'hoe', strokes: 2, face: 'focused' },
        { do: 'inspectSoil', dur: 5.2, face: 'content' },
        { do: 'look', at: 'mill', dur: 4.0, face: 'smile' },
      ],
    }],
    // Cameras on the work strip stay between the wheat plots; the solver rotates/lifts any setup
    // whose line of sight is blocked and clears crop near the lens.
    shots: [
      { dur: 4.2, name: 'establishing crane', lens: 'anamorphic', mm: 24, fstop: 5.6,
        from: { at: [63.0, 147.0, 4.2] }, to: { at: [63.5, 149.8, 2.4] }, look: { at: [64.0, 159.5, 2.2] }, lookTo: { at: [64.6, 159.5, 1.5] }, focus: { at: [64.0, 159.0, 1.5] } },
      { until: [2, 1.0], name: 'out the door', lens: 'cooke', mm: 35, fstop: 2.8, handheld: 0.25,
        from: { at: [62.4, 153.9, 1.7] }, to: { at: [62.7, 154.3, 1.7] }, look: { actor: 'farmer', bone: 'chest' }, focus: { actor: 'farmer', bone: 'head' }, follow: 0.35 },
      { dur: 6.5, name: 'telephoto walk', lens: 'cooke', mm: 85, fstop: 2.8,
        from: { actor: 'farmer', offset: [2.0, -11.5, 1.5] }, look: { actor: 'farmer', bone: 'chest' }, focus: { actor: 'farmer', bone: 'head' }, follow: 0.6 },
      { until: [4, 3.2], name: 'low follow', lens: 'cooke', mm: 24, fstop: 4,
        from: { actor: 'farmer', offset: [-2.1, -0.7, 0.32] }, look: { actor: 'farmer', bone: 'head', offset: [3, 0, 0.35] }, focus: { actor: 'farmer', bone: 'chest' }, follow: 0.45 },
      { until: [4, 0.6], name: 'arrive at the field', lens: 'cooke', mm: 50, fstop: 2.8,
        from: { at: [75.4, 174.06, 2.8] }, to: { at: [75.0, 174.02, 2.5] }, look: { actor: 'farmer', bone: 'chest' }, focus: { actor: 'farmer', bone: 'head' }, follow: 0.5 },
      { dur: 3.6, name: 'hands on the handle', lens: 'cooke', mm: 40, fstop: 4, focusSnap: true,
        from: { actor: 'farmer', offset: [2.1, 0.5, 1.25] }, look: { actor: 'farmer', bone: 'hands' }, focus: { actor: 'farmer', bone: 'hands' }, follow: 0.3 },
      { until: [6, 0], name: 'macro blade', lens: 'macro', mm: 40, fstop: 8, focusSnap: true, clear: 0.9,
        from: { actor: 'farmer', offset: [1.9, 0.3, 0.5] }, look: { actor: 'farmer', at: [0.85, 0.0, 0.08] }, focus: { actor: 'farmer', at: [0.85, 0.0, 0.08] }, follow: 0.35 },
      { until: [7, 0.5], name: 'close-up wipe', lens: 'cooke', mm: 65, fstop: 2.8, handheld: 0.35, focusSnap: true,
        from: { actor: 'farmer', offset: [2.3, 0.5, 1.5] }, look: { actor: 'farmer', bone: 'face' }, focus: { actor: 'farmer', bone: 'face' }, follow: 0.3 },
      { until: [10, 0.15], name: 'slow orbit', lens: 'anamorphic', mm: 35, fstop: 2.8,
        orbit: { actor: 'farmer', radius: 3.5, height: 1.6, fromDeg: 25, degPerSec: 5 }, look: { actor: 'farmer', bone: 'chest' }, focus: { actor: 'farmer', bone: 'chest' } },
      { until: [11, 0.6], name: 'soil in hand', lens: 'macro', mm: 40, fstop: 5.6, focusSnap: true,
        from: { actor: 'farmer', offset: [2.3, -0.3, 1.0] }, look: { actor: 'farmer', bone: 'chest' }, focus: { actor: 'farmer', bone: 'handR' }, follow: 0.3,
        rack: { to: { actor: 'farmer', bone: 'face' }, after: 3.4, dur: 0.9 } },
      { dur: 6.0, name: 'toward the mill', lens: 'anamorphic', mm: 32, fstop: 4,
        from: { at: [70.25, 175.9, 1.9] }, to: { at: [69.9, 176.6, 2.5] }, look: { actor: 'farmer', bone: 'head' }, lookTo: { at: [71.8, 172.4, 1.9] }, focus: { actor: 'farmer', bone: 'head' }, follow: 0.6, fadeOut: 1.4 },
    ],
  },
  // Four townsfolk share one dawn at the ghat: the water-bearer comes down the steps, the boatman
  // waits at the jetty, the priest watches the river, and a schoolgirl runs past to the boat.
  'ghat-dawn': {
    title: 'Ghat at Dawn',
    tod: [6.35, 6.9], todSpan: 46, weather: 'clear', palette: 'golden', grade: 'morning', rays: 1, bloom: 0.11,
    marks: {
      lane: [60.55, 65.4], ghatTop: [67.0, 59.0], edge: [70.4, 56.25], jetty: [74.6, 52.4], girlStop: [72.6, 54.5],
      pujariSpot: [65.6, 61.2], river: [80.0, 60.0, 1.4], far: [84.0, 50.0, 1.6],
    },
    actors: [
      { id: 'lata', arch: 'lata_waterbearer', start: 'lane', yaw: -0.7, timeline: [
        { do: 'idle', dur: 0.8 },
        { do: 'walk', to: 'ghatTop', speed: 0.95 },
        { do: 'walk', to: 'edge', speed: 0.8 },
        { do: 'look', at: 'river', dur: 6 },
        { do: 'talk', at: 'mallah', dur: 12 },
        { do: 'look', at: 'far', dur: 30 },
      ] },
      { id: 'mallah', arch: 'ghat_mallah', start: 'jetty', yaw: 2.39, timeline: [
        { do: 'look', at: 'far', dur: 12 },
        { do: 'look', at: 'lata', dur: 9 },
        { do: 'talk', at: 'lata', dur: 12 },
        { do: 'look', at: 'pinky', dur: 30 },
      ] },
      { id: 'pujari', arch: 'mandir_pujari', start: 'pujariSpot', yaw: -0.15, timeline: [
        { do: 'look', at: 'river', dur: 20 },
        { do: 'look', at: 'lata', dur: 8 },
        { do: 'look', at: 'river', dur: 30 },
      ] },
      { id: 'pinky', arch: 'pinky_schoolgirl', start: [64.0, 73.6], yaw: -1.3, timeline: [
        { do: 'idle', dur: 9.5 },
        { do: 'walk', to: 'ghatTop', speed: 1.75 },
        { do: 'walk', to: 'girlStop', speed: 1.5 },
        { do: 'talk', at: 'mallah', dur: 30 },
      ] },
    ],
    shots: [
      { dur: 6.0, name: 'river establishing', lens: 'anamorphic', mm: 24, fstop: 5.6,
        from: { at: [83.0, 64.5, 5.0] }, to: { at: [79.5, 62.0, 3.0] }, look: { at: [67.0, 60.0, 1.4] }, lookTo: { at: [66.0, 61.5, 1.6] }, focus: { at: [67.0, 60.0, 1.4] } },
      { dur: 6.0, name: 'water-bearer descends', lens: 'cooke', mm: 50, fstop: 2.8,
        from: { actor: 'lata', offset: [3.4, 1.6, 1.45] }, look: { actor: 'lata', bone: 'chest' }, focus: { actor: 'lata', bone: 'head' }, follow: 0.55 },
      { dur: 4.0, name: 'boatman waits', lens: 'cooke', mm: 65, fstop: 2.8, focusSnap: true, handheld: 0.2,
        from: { actor: 'mallah', offset: [2.2, -1.1, 1.55] }, look: { actor: 'mallah', bone: 'face' }, focus: { actor: 'mallah', bone: 'face' }, follow: 0.3 },
      { dur: 5.0, name: 'run to the river', lens: 'cooke', mm: 35, fstop: 2.8,
        from: { at: [62.6, 63.8, 1.3] }, to: { at: [63.4, 63.0, 1.3] }, look: { actor: 'pinky', bone: 'chest' }, focus: { actor: 'pinky', bone: 'head' }, follow: 0.3 },
      { dur: 5.0, name: 'priest on the steps', lens: 'cooke', mm: 85, fstop: 2.0, focusSnap: true,
        from: { actor: 'pujari', offset: [3.2, 0.9, 1.6] }, look: { actor: 'pujari', bone: 'face' }, focus: { actor: 'pujari', bone: 'face' }, follow: 0.4,
        rack: { to: { actor: 'lata', bone: 'head' }, after: 2.6, dur: 1.1 } },
      { dur: 6.0, name: 'at the water', lens: 'anamorphic', mm: 35, fstop: 2.8,
        orbit: { actor: 'lata', radius: 3.2, height: 1.45, fromDeg: -40, degPerSec: 6 }, look: { actor: 'lata', bone: 'chest' }, focus: { actor: 'lata', bone: 'face' } },
      { dur: 6.0, name: 'conversation', lens: 'cooke', mm: 50, fstop: 2.0,
        from: { actor: 'lata', offset: [-1.1, 0.55, 1.62] }, look: { actor: 'mallah', bone: 'face' }, focus: { actor: 'mallah', bone: 'face' }, follow: 0.5 },
      { dur: 7.0, name: 'ghat wide', lens: 'anamorphic', mm: 28, fstop: 5.6,
        from: { at: [65.5, 64.0, 2.2] }, to: { at: [63.5, 66.0, 6.5] }, look: { at: [71.5, 55.5, 1.0] }, lookTo: { at: [74.0, 54.0, 1.2] }, focus: { at: [71.5, 55.5, 1.0] }, fadeOut: 2.0 },
    ],
  },
};

if (typeof AAINA_FILMS !== 'undefined') Object.assign(FILM_SCRIPTS, AAINA_FILMS);

// -------------------------------------------------------------------------------------------
function createFilmDirector(ctx) {
  const { renderer, scene, camera, dream } = ctx;
  const V3 = THREE.Vector3, Q = THREE.Quaternion;
  const clamp = THREE.MathUtils.clamp;
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const smoother = (t) => { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
  const easeIn3 = (t) => { t = clamp(t, 0, 1); return t * t * t; };
  const easeOut2 = (t) => { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t); };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const qs = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();

  const F = {
    active: false, script: null, t: 0, shotIdx: -1, actors: [], marks: {}, nav: null, events: [],
    capture: null, savedNear: camera.near, savedFar: camera.far, ready: false, pendingName: null,
  };

  // ------------------------------------------------------------------------------------------
  // Navigation grid baked from scene triangles.
  const WALK_RE = /^paper-static-(ground|road|ridge)|wheat-field-furrows/;
  const SOLID_RE = /^paper-static-(plaster|stone|roof|bark|prop|warm_window|emissive_lamp)|windmill|farmhouse|trunk|root|boulder|fence|curb|matka|clothesline|lantern|post|well|cart|wall|hut|house|shop|tree/i;
  const SOFT_RE = /grass|meadow|wheat(?!-field)|flower|botanical|blade|leaf|leaves|canopy|rosette|frost|firefl|smoke|glow|weather|sky|cloud|water|river|fog|mist|petal|sparkle|dust|film-/i;

  function forEachTri(root, cb, filter) {
    const a = new V3(), b = new V3(), c = new V3(), m = new THREE.Matrix4(), im = new THREE.Matrix4();
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || o.isSkinnedMesh || !o.geometry) return;
      const kind = filter(o);
      if (!kind) return;
      const g = o.geometry, pos = g.attributes.position; if (!pos) return;
      const idx = g.index; const n = idx ? idx.count : pos.count;
      const count = o.isInstancedMesh ? o.count : 1;
      for (let k = 0; k < count; k++) {
        if (o.isInstancedMesh) { o.getMatrixAt(k, im); m.multiplyMatrices(o.matrixWorld, im); } else m.copy(o.matrixWorld);
        for (let i = 0; i + 2 < n; i += 3) {
          const ia = idx ? idx.getX(i) : i, ib = idx ? idx.getX(i + 1) : i + 1, ic = idx ? idx.getX(i + 2) : i + 2;
          a.fromBufferAttribute(pos, ia).applyMatrix4(m); b.fromBufferAttribute(pos, ib).applyMatrix4(m); c.fromBufferAttribute(pos, ic).applyMatrix4(m);
          cb(a, b, c, kind);
        }
      }
    });
  }

  function buildNav(x0, y0, x1, y1, cell = 0.2) {
    const W = Math.ceil((x1 - x0) / cell), H = Math.ceil((y1 - y0) / cell), N = W * H;
    const ground = new Float32Array(N).fill(-1e9), block = new Uint8Array(N);
    const ci = (x) => Math.floor((x - x0) / cell), cj = (y) => Math.floor((y - y0) / cell);
    const e1 = new V3(), e2 = new V3(), nrm = new V3();
    function fillTri(a, b, c, fn) {
      const minX = Math.max(0, ci(Math.min(a.x, b.x, c.x))), maxX = Math.min(W - 1, ci(Math.max(a.x, b.x, c.x)));
      const minY = Math.max(0, cj(Math.min(a.y, b.y, c.y))), maxY = Math.min(H - 1, cj(Math.max(a.y, b.y, c.y)));
      if (minX > maxX || minY > maxY) return;
      const d = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
      if (Math.abs(d) < 1e-9) return;
      for (let j = minY; j <= maxY; j++) for (let i = minX; i <= maxX; i++) {
        const px = x0 + (i + 0.5) * cell, py = y0 + (j + 0.5) * cell;
        const l1 = ((b.y - c.y) * (px - c.x) + (c.x - b.x) * (py - c.y)) / d;
        const l2 = ((c.y - a.y) * (px - c.x) + (a.x - c.x) * (py - c.y)) / d;
        const l3 = 1 - l1 - l2;
        if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) continue;
        fn(j * W + i, l1 * a.z + l2 * b.z + l3 * c.z);
      }
    }
    function lineCells(p, q, fn) {
      const L = Math.hypot(q.x - p.x, q.y - p.y), n = Math.max(1, Math.ceil(L / (cell * 0.5)));
      for (let s = 0; s <= n; s++) {
        const t = s / n, x = p.x + (q.x - p.x) * t, y = p.y + (q.y - p.y) * t;
        const i = ci(x), j = cj(y); if (i >= 0 && j >= 0 && i < W && j < H) fn(j * W + i);
      }
    }
    const inBox = (a, b, c) => Math.max(a.x, b.x, c.x) >= x0 && Math.min(a.x, b.x, c.x) <= x1 && Math.max(a.y, b.y, c.y) >= y0 && Math.min(a.y, b.y, c.y) <= y1;
    // pass 1: terrain surfaces
    forEachTri(scene, (a, b, c) => {
      if (!inBox(a, b, c)) return;
      e1.subVectors(b, a); e2.subVectors(c, a); nrm.crossVectors(e1, e2).normalize();
      if (Math.abs(nrm.z) < 0.55) return;
      fillTri(a, b, c, (k, z) => { if (z > ground[k]) ground[k] = z; });
    }, (o) => (WALK_RE.test(o.name || '') ? 1 : 0));
    // fill holes in terrain from neighbours
    for (let pass = 0; pass < 6; pass++) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i; if (ground[k] > -1e8) continue;
      let s = 0, n = 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue; const g = ground[jj * W + ii]; if (g > -1e8) { s += g; n++; } }
      if (n) ground[k] = s / n;
    }
    const g0 = ground.slice();
    // pass 2: solids. Low horizontal faces become floors/steps; everything between ankle and head blocks.
    const named = (o) => {
      let n = o.name || '', p = o.parent;
      for (let d = 0; d < 3 && p; d++, p = p.parent) n += ' ' + (p.name || '');
      if (SOFT_RE.test(n) && !/farmhouse|windmill|trunk|root|boulder|fence/i.test(n)) return 0;
      return SOLID_RE.test(n) ? 2 : 0;
    };
    forEachTri(scene, (a, b, c) => {
      if (!inBox(a, b, c)) return;
      const cx = (a.x + b.x + c.x) / 3, cy = (a.y + b.y + c.y) / 3;
      const i = ci(cx), j = cj(cy); if (i < 0 || j < 0 || i >= W || j >= H) return;
      const g = g0[j * W + i]; if (g < -1e8) return;
      const zmin = Math.min(a.z, b.z, c.z), zmax = Math.max(a.z, b.z, c.z);
      e1.subVectors(b, a); e2.subVectors(c, a); nrm.crossVectors(e1, e2); const area = nrm.length(); nrm.normalize();
      if (nrm.z > 0.7 && zmax < g + 0.45) { fillTri(a, b, c, (k, z) => { if (z > ground[k] && z < g0[k] + 0.45) ground[k] = z; }); return; }
      if (zmax < g + 0.18 || zmin > g + 1.85) return;
      if (area < 1e-6 || Math.abs(nrm.z) < 0.2) { lineCells(a, b, (k) => { block[k] = 1; }); lineCells(b, c, (k) => { block[k] = 1; }); lineCells(c, a, (k) => { block[k] = 1; }); }
      else fillTri(a, b, c, (k) => { block[k] = 1; });
    }, named);
    // water / steep drops are not walkable
    for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
      const k = j * W + i;
      if (Math.abs(ground[k + 1] - ground[k - 1]) > 0.9 || Math.abs(ground[k + W] - ground[k - W]) > 0.9) block[k] = 1;
    }
    // clearance: distance (m) to nearest blocked cell, capped at 1.2 m (two-pass chamfer)
    const clr = new Float32Array(N).fill(1.2);
    // spline paths (spline-paths.mjs) are cheaper to walk, so routes follow the dirt tracks
    const pathK = new Float32Array(N).fill(1);
    const SPL = typeof window !== 'undefined' ? window.__kesarganjPaths : null;
    if (SPL) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const t = SPL.at(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell); pathK[j * W + i] = t < 0.7 ? 0.55 : t < 1.0 ? 0.75 : 1; }
    for (let k = 0; k < N; k++) if (block[k]) clr[k] = 0;
    const D1 = cell, D2 = cell * Math.SQRT2;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i; let v = clr[k];
      if (i > 0) v = Math.min(v, clr[k - 1] + D1); if (j > 0) v = Math.min(v, clr[k - W] + D1);
      if (i > 0 && j > 0) v = Math.min(v, clr[k - W - 1] + D2); if (i < W - 1 && j > 0) v = Math.min(v, clr[k - W + 1] + D2);
      clr[k] = v;
    }
    for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) {
      const k = j * W + i; let v = clr[k];
      if (i < W - 1) v = Math.min(v, clr[k + 1] + D1); if (j < H - 1) v = Math.min(v, clr[k + W] + D1);
      if (i < W - 1 && j < H - 1) v = Math.min(v, clr[k + W + 1] + D2); if (i > 0 && j < H - 1) v = Math.min(v, clr[k + W - 1] + D2);
      clr[k] = v;
    }
    const RADIUS = 0.3;
    const free = (k) => clr[k] >= RADIUS && ground[k] > -1e8;
    function nearestFree(i, j) {
      for (let r = 0; r < 40; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue;
        if (free(jj * W + ii)) return [ii, jj];
      }
      return [i, j];
    }
    function los(ax, ay, bx, by) {
      const L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / (cell * 0.5)));
      const ka = cj(ay) * W + ci(ax), onPath = pathK[ka] < 1 && pathK[cj(by) * W + ci(bx)] < 1;
      for (let s = 0; s <= n; s++) {
        const t = s / n, i = ci(ax + (bx - ax) * t), j = cj(ay + (by - ay) * t);
        if (i < 0 || j < 0 || i >= W || j >= H) return false;
        const k = j * W + i; if (clr[k] < RADIUS + 0.12 || ground[k] < -1e8) return false;
        if (onPath && pathK[k] === 1) return false;     // shortcuts stay on the dirt track
      }
      return true;
    }
    function path(ax, ay, bx, by) {
      let [si, sj] = nearestFree(ci(ax), cj(ay)); let [ti, tj] = nearestFree(ci(bx), cj(by));
      const S = sj * W + si, T = tj * W + ti;
      const gS = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
      const heap = [], hk = [];
      const push = (k, f) => { heap.push(k); hk.push(f); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= hk[i]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; [hk[p], hk[i]] = [hk[i], hk[p]]; i = p; } };
      const pop = () => { const top = heap[0]; const lk = heap.pop(), lf = hk.pop(); if (heap.length) { heap[0] = lk; hk[0] = lf; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && hk[l] < hk[m]) m = l; if (r < heap.length && hk[r] < hk[m]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; [hk[m], hk[i]] = [hk[i], hk[m]]; i = m; } } return top; };
      const hz = (k) => { const i = k % W, j = (k / W) | 0, dx = Math.abs(i - ti), dy = Math.abs(j - tj); return (Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy)) * cell * 0.55; };
      gS[S] = 0; push(S, hz(S));
      const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
      let found = false, guard = 0;
      while (heap.length && guard++ < 400000) {
        const k = pop(); if (closed[k]) continue; closed[k] = 1;
        if (k === T) { found = true; break; }
        const i = k % W, j = (k / W) | 0;
        for (const [di, dj, w] of NB) {
          const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue;
          const nk = jj * W + ii; if (closed[nk] || !free(nk)) continue;
          if (di && dj && (!free(j * W + ii) || !free(jj * W + i))) continue;
          const wallCost = 1 + 2.2 * Math.max(0, (0.95 - clr[nk]) / 0.95);
          const slope = Math.abs(ground[nk] - ground[k]) / (cell * w);
          const ng = gS[k] + w * cell * wallCost * (1 + slope * 2) * pathK[nk];
          if (ng < gS[nk]) { gS[nk] = ng; from[nk] = k; push(nk, ng + hz(nk)); }
        }
      }
      const cellPts = [];
      if (found) { for (let k = T; k !== -1; k = from[k]) cellPts.push([x0 + ((k % W) + 0.5) * cell, y0 + (((k / W) | 0) + 0.5) * cell]); cellPts.reverse(); }
      else cellPts.push([ax, ay], [bx, by]);
      cellPts[0] = [ax, ay]; cellPts.push([bx, by]);
      // string-pull
      const out = [cellPts[0]]; let anchor = 0;
      for (let i = 2; i < cellPts.length; i++) {
        if (!los(cellPts[anchor][0], cellPts[anchor][1], cellPts[i][0], cellPts[i][1])) { out.push(cellPts[i - 1]); anchor = i - 1; }
      }
      out.push(cellPts[cellPts.length - 1]);
      return { pts: out, found };
    }
    function groundAt(x, y) {
      const fx = (x - x0) / cell - 0.5, fy = (y - y0) / cell - 0.5;
      const i = clamp(Math.floor(fx), 0, W - 2), j = clamp(Math.floor(fy), 0, H - 2), u = clamp(fx - i, 0, 1), v = clamp(fy - j, 0, 1);
      const g = (ii, jj) => { const z = ground[jj * W + ii]; return z > -1e8 ? z : 0; };
      return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
    }
    let blocked = 0; for (let k = 0; k < N; k++) blocked += block[k];
    return { path, groundAt, los, W, H, cell, x0, y0, block, clr, blocked };
  }

  // Centripetal Catmull-Rom resample of a polyline (keeps corners rounded like a person walks).
  function smoothPath(pts, step = 0.1) {
    if (pts.length < 2) return pts.map((p) => [p[0], p[1]]);
    const P = [pts[0], ...pts, pts[pts.length - 1]];
    const out = [];
    for (let i = 1; i < P.length - 2; i++) {
      const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
      const L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), n = Math.max(2, Math.ceil(L / step));
      for (let s = 0; s < n; s++) {
        const t = s / n, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    out.push([pts[pts.length - 1][0], pts[pts.length - 1][1]]);
    const cum = [0]; for (let i = 1; i < out.length; i++) cum.push(cum[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
    return { pts: out, cum, len: cum[cum.length - 1] };
  }
  function samplePath(P, s) {
    s = clamp(s, 0, P.len);
    let lo = 0, hi = P.cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P.cum[m] <= s) lo = m; else hi = m; }
    const seg = Math.max(1e-6, P.cum[hi] - P.cum[lo]), t = (s - P.cum[lo]) / seg;
    return [P.pts[lo][0] + (P.pts[hi][0] - P.pts[lo][0]) * t, P.pts[lo][1] + (P.pts[hi][1] - P.pts[lo][1]) * t];
  }

  // ------------------------------------------------------------------------------------------
  // Skeleton helpers (world space, axis-agnostic).
  const _q1 = new Q(), _q2 = new Q(), _v1 = new V3(), _v2 = new V3(), _v3 = new V3(), _v4 = new V3();
  function boneWorldPos(b, out) { return b.getWorldPosition(out); }
  function setBoneWorldQuat(bone, qw) {
    bone.parent.getWorldQuaternion(_q1);
    bone.quaternion.copy(_q1.invert().multiply(qw));
    bone.updateMatrixWorld(true);
  }
  function rotateBoneWorld(bone, axis, ang) {
    if (!bone || Math.abs(ang) < 1e-6) return;
    bone.getWorldQuaternion(_q2);
    const r = new Q().setFromAxisAngle(axis, ang);
    setBoneWorldQuat(bone, r.multiply(_q2));
  }
  // rotate bone so that (childWorld - boneWorld) points toward target (shortest arc), weighted
  function aimBone(bone, childWorld, target, w = 1) {
    const o = boneWorldPos(bone, new V3());
    const from = childWorld.clone().sub(o).normalize(), to = target.clone().sub(o).normalize();
    if (from.lengthSq() < 1e-8 || to.lengthSq() < 1e-8) return;
    const r = new Q().setFromUnitVectors(from, to);
    if (w < 1) r.slerp(new Q(), 1 - w);
    bone.getWorldQuaternion(_q2);
    setBoneWorldQuat(bone, r.multiply(_q2));
  }
  function twoBoneIK(upper, lower, end, target, pole, w = 1) {
    if (!upper || !lower || !end || w <= 0) return;
    const a0 = boneWorldPos(upper, new V3()), b0 = boneWorldPos(lower, new V3()), c0 = boneWorldPos(end, new V3());
    const la = a0.distanceTo(b0), lb = b0.distanceTo(c0);
    const tgt = c0.clone().lerp(target, w);
    const dir = tgt.clone().sub(a0); const d = clamp(dir.length(), Math.abs(la - lb) + 1e-3, la + lb - 1e-3); dir.normalize();
    const pv = pole.clone().sub(a0); pv.sub(dir.clone().multiplyScalar(pv.dot(dir)));
    if (pv.lengthSq() < 1e-8) pv.set(0, 0, 1).cross(dir);
    pv.normalize();
    const cosA = clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
    const elbow = a0.clone().addScaledVector(dir, la * cosA).addScaledVector(pv, la * sinA);
    aimBone(upper, b0, elbow);
    aimBone(lower, boneWorldPos(end, new V3()), a0.clone().addScaledVector(dir, d));
  }

  // ------------------------------------------------------------------------------------------
  // Props
  function makeHoe() {
    const g = new THREE.Group(); g.name = 'film-hoe';
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a6239, roughness: 0.92 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x5d6461, roughness: 0.55, metalness: 0.35 });
    // handle along local +Y from 0 (top end) to 1.32 (socket end); slightly tapered, ash-like grain via vertex colours
    const hg = new THREE.CylinderGeometry(0.0165, 0.0185, 1.32, 10, 12);
    hg.translate(0, 0.66, 0);
    const col = []; const pp = hg.attributes.position;
    for (let i = 0; i < pp.count; i++) { const y = pp.getY(i), a = Math.atan2(pp.getZ(i), pp.getX(i)); const k = 0.86 + 0.14 * Math.sin(y * 37 + Math.sin(a * 3) * 2.0) * Math.sin(y * 5.3 + 1.7); col.push(k, k * 0.97, k * 0.92); }
    hg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); wood.vertexColors = true;
    g.add(new THREE.Mesh(hg, wood));
    // forged neck + socket ring
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.021, 0.09, 10), steel); sock.position.set(0, 1.30, 0); g.add(sock);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.11, 6), steel); neck.position.set(0, 1.36, 0.045); neck.rotation.x = 1.1; g.add(neck);
    // trapezoid blade (sharpened edge thinner), perpendicular to the handle
    const sh = new THREE.Shape(); sh.moveTo(-0.075, 0); sh.lineTo(0.075, 0); sh.lineTo(0.095, -0.15); sh.lineTo(-0.095, -0.15); sh.closePath();
    const bg = new THREE.ExtrudeGeometry(sh, { depth: 0.005, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.002, bevelSegments: 1 });
    bg.translate(0, 0, -0.0025);
    const blade = new THREE.Mesh(bg, steel); blade.position.set(0, 1.40, 0.085); blade.rotation.x = -Math.PI / 2 + 0.25; g.add(blade);
    const tip = new THREE.Object3D(); tip.position.set(0, 1.40, 0.22); g.add(tip);    // cutting edge centre
    g.userData.tip = tip;
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }

  // ------------------------------------------------------------------------------------------
  // Macro detail: soil clods, pebbles, straw, ballistic soil and dust on impact (film only).
  const detail = (() => {
    const grp = new THREE.Group(); grp.name = 'film-detail'; grp.visible = false; scene.add(grp);
    const soilMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: false, roughness: 1 });
    const clodGeo = new THREE.IcosahedronGeometry(1, 1);
    { const p = clodGeo.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.72 + 0.5 * Math.abs(Math.sin(p.getX(i) * 7.1 + p.getY(i) * 5.3) * Math.cos(p.getZ(i) * 6.7)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k * 0.62); } clodGeo.computeVertexNormals(); }
    const N_CLOD = 1400, N_PEB = 260, N_STRAW = 700;
    const clods = new THREE.InstancedMesh(clodGeo, soilMat, N_CLOD); clods.name = 'film-detail-clods';
    const pebMat = new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 0.8 });
    const pebbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), pebMat, N_PEB); pebbles.name = 'film-detail-pebbles';
    const strawMat = new THREE.MeshStandardMaterial({ color: 0xd8b56a, roughness: 0.9, side: THREE.DoubleSide });
    const straw = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.06, 0.02), strawMat, N_STRAW); straw.name = 'film-detail-straw';
    for (const m of [clods, pebbles, straw]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; grp.add(m); }
    const N_FLY = 220;
    const fly = new THREE.InstancedMesh(clodGeo, soilMat, N_FLY); fly.name = 'film-detail-thrown'; fly.frustumCulled = false; fly.castShadow = true; grp.add(fly);
    const flyState = Array.from({ length: N_FLY }, () => ({ life: 0, p: new V3(), v: new V3(), s: 0.01, r: 0 }));
    let flyNext = 0;
    const dustGeo = new THREE.BufferGeometry(); const N_DUST = 600;
    const dPos = new Float32Array(N_DUST * 3), dAge = new Float32Array(N_DUST).fill(9);
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3)); dustGeo.setAttribute('aAge', new THREE.BufferAttribute(dAge, 1));
    const dustMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uScale: { value: 400 }, uCol: { value: new THREE.Color(0xc7a77c) } },
      vertexShader: 'attribute float aAge; varying float vA; uniform float uScale; void main(){ vA = aAge; vec4 mv = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * mv; gl_PointSize = uScale * (0.03 + aAge * 0.05) / -mv.z; }',
      fragmentShader: 'varying float vA; uniform vec3 uCol; void main(){ vec2 d = gl_PointCoord - .5; float r = dot(d,d); if (r > .25) discard; float a = (1. - r * 4.) * clamp(1.4 - vA, 0., 1.) * .35; gl_FragColor = vec4(uCol, a); }',
    });
    const dust = new THREE.Points(dustGeo, dustMat); dust.frustumCulled = false; dust.name = 'film-detail-dust'; grp.add(dust);
    const dVel = new Float32Array(N_DUST * 3); let dNext = 0;
    const m4 = new THREE.Matrix4(), qq = new Q(), sc = new V3(), pp = new V3(), eul = new THREE.Euler();
    let rng = 1234567; const rnd = () => { rng = (rng * 16807) % 2147483647; return rng / 2147483647; };
    const soilA = new THREE.Color(0x8a6a45), soilB = new THREE.Color(0x5e4630), tmpC = new THREE.Color();
    function scatter(nav, cx, cy, R) {
      rng = 1234567;
      for (let i = 0; i < N_CLOD; i++) {
        const a = rnd() * 6.283, r = Math.sqrt(rnd()) * R, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        const s = 0.008 + Math.pow(rnd(), 2.2) * 0.05;
        pp.set(x, y, nav.groundAt(x, y) + s * 0.25); eul.set(rnd() * 6, rnd() * 6, rnd() * 6); qq.setFromEuler(eul); sc.set(s, s * (0.7 + rnd() * 0.6), s);
        clods.setMatrixAt(i, m4.compose(pp, qq, sc)); clods.setColorAt(i, tmpC.copy(soilA).lerp(soilB, rnd()));
      }
      for (let i = 0; i < N_PEB; i++) {
        const a = rnd() * 6.283, r = Math.sqrt(rnd()) * R * 1.2, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, s = 0.006 + rnd() * 0.02;
        pp.set(x, y, nav.groundAt(x, y) + s * 0.2); eul.set(rnd() * 6, rnd() * 6, rnd() * 6); qq.setFromEuler(eul); sc.set(s, s * 0.8, s * 0.55);
        pebbles.setMatrixAt(i, m4.compose(pp, qq, sc));
      }
      for (let i = 0; i < N_STRAW; i++) {
        const a = rnd() * 6.283, r = Math.sqrt(rnd()) * R * 1.3, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, s = 0.03 + rnd() * 0.09;
        pp.set(x, y, nav.groundAt(x, y) + 0.004); eul.set((rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3, rnd() * 6.28); qq.setFromEuler(eul); sc.set(s, 1, 1);
        straw.setMatrixAt(i, m4.compose(pp, qq, sc));
      }
      for (const m of [clods, pebbles, straw]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      for (let i = 0; i < N_FLY; i++) { fly.setMatrixAt(i, m4.makeScale(0, 0, 0)); fly.setColorAt(i, tmpC.copy(soilA).lerp(soilB, rnd())); }
      fly.instanceMatrix.needsUpdate = true; if (fly.instanceColor) fly.instanceColor.needsUpdate = true;
    }
    function impact(p, dir, strength = 1) {
      for (let n = 0; n < 14 * strength; n++) {
        const f = flyState[flyNext]; flyNext = (flyNext + 1) % N_FLY;
        f.life = 0.9 + rnd() * 0.5; f.p.copy(p).add(_v1.set((rnd() - .5) * .08, (rnd() - .5) * .08, 0.01));
        f.v.set(dir.x * (0.4 + rnd() * 0.9) + (rnd() - .5) * 0.9, dir.y * (0.4 + rnd() * 0.9) + (rnd() - .5) * 0.9, 0.9 + rnd() * 1.6); f.s = 0.006 + rnd() * 0.02; f.r = rnd() * 6;
      }
      for (let n = 0; n < 70 * strength; n++) {
        const i = dNext; dNext = (dNext + 1) % N_DUST;
        dPos[i * 3] = p.x + (rnd() - .5) * .1; dPos[i * 3 + 1] = p.y + (rnd() - .5) * .1; dPos[i * 3 + 2] = p.z + rnd() * 0.05; dAge[i] = 0;
        dVel[i * 3] = (rnd() - .5) * 0.7 + dir.x * 0.3; dVel[i * 3 + 1] = (rnd() - .5) * 0.7 + dir.y * 0.3; dVel[i * 3 + 2] = 0.15 + rnd() * 0.55;
      }
    }
    function update(dt, nav, height) {
      dustMat.uniforms.uScale.value = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      for (let i = 0; i < N_FLY; i++) {
        const f = flyState[i]; if (f.life <= 0) continue;
        f.life -= dt; f.v.z -= 9.81 * dt; f.p.addScaledVector(f.v, dt); f.r += dt * 9;
        const gz = nav ? nav.groundAt(f.p.x, f.p.y) : 0;
        if (f.p.z < gz + f.s * 0.3) { f.p.z = gz + f.s * 0.3; f.v.multiplyScalar(0.25); f.v.z = Math.abs(f.v.z) * 0.2; }
        eul.set(f.r, f.r * 0.7, 0); qq.setFromEuler(eul); sc.setScalar(f.life > 0 ? f.s : 0);
        fly.setMatrixAt(i, m4.compose(f.p, qq, sc));
      }
      fly.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < N_DUST; i++) {
        if (dAge[i] > 2) continue; dAge[i] += dt;
        dVel[i * 3 + 2] -= 0.25 * dt; for (let k = 0; k < 3; k++) { dVel[i * 3 + k] *= 1 - dt * 1.6; dPos[i * 3 + k] += dVel[i * 3 + k] * dt; }
      }
      dustGeo.attributes.position.needsUpdate = true; dustGeo.attributes.aAge.needsUpdate = true;
    }
    // sculpted clods from Blender (farm-props.mjs) replace the procedural ones once loaded
    function useClodGeometry(g) { if (g && clods.geometry !== g) { clods.geometry = g; fly.geometry = g; } }
    return { grp, scatter, impact, update, useClodGeometry };
  })();

  // ------------------------------------------------------------------------------------------
  // Actors
  const EXPR = {
    calm: { brow: 0, smile: 0.1, squint: 0.05 }, content: { brow: 0.15, smile: 0.45, squint: 0.15 },
    smile: { brow: 0.25, smile: 0.9, squint: 0.3 }, focused: { brow: -0.55, smile: -0.1, squint: 0.3 },
    tired: { brow: 0.35, smile: -0.35, squint: 0.4, open: 0.35 }, worried: { brow: 0.7, smile: -0.5, squint: 0.1 },
    speak: { brow: 0.1, smile: 0.1, squint: 0.1, open: 0.6, talk: 1 }, scorn: { brow: -0.45, smile: -0.45, squint: 0.35 },
    angry: { brow: -0.85, smile: -0.55, squint: 0.45, open: 0.7, talk: 1 }, ashamed: { brow: 0.75, smile: -0.45, squint: 0.25 },
  };

  function makeActor(spec, kit) {
    const arch = kit.humanPool.find((a) => (a.meta?.id ?? a.id) === spec.arch) || kit.humanPool[0];
    const entry = kit.createRiggedActor(arch, {
      targetHeightM: arch.meta?.heightM || 1.7, instanceScale: 1, tintHex: spec.tint ?? null,
      clipPrefs: [arch.meta?.walkClip], clipFallbacks: ['walk', 'idle'], castShadow: true, groundZ: 0,
    });
    if (entry.mixer) { entry.mixer.stopAllAction(); entry.mixer = null; }       // the film owns this actor's animation
    const holder = entry.holder; holder.name = 'film-actor-' + spec.id;
    const root = entry.yawPivot.children[0]?.children[0] || entry.yawPivot;
    const bones = {};
    const rest = [];
    root.traverse((o) => { if (o.isBone) { bones[norm(o.name)] = o; rest.push([o, o.quaternion.clone(), o.position.clone()]); } });
    const B = (...names) => { for (const n of names) { const b = bones[norm(n)]; if (b) return b; } return null; };
    const sk = {
      hips: B('Hips'), abdomen: B('Abdomen'), torso: B('Torso'), chest: B('Chest', 'Torso', 'DEF-Chest', 'DEF-Spine3'), neck: B('Neck', 'DEF-Neck'), head: B('Head', 'DEF-Head'),
      shR: B('Shoulder.R'), uaR: B('UpperArm.R'), laR: B('LowerArm.R'), hR: B('Wrist.R', 'Palm.R', 'DEF-Wrist.R', 'DEF-Hand.R'),
      shL: B('Shoulder.L'), uaL: B('UpperArm.L'), laL: B('LowerArm.L'), hL: B('Wrist.L', 'Palm.L', 'DEF-Wrist.L', 'DEF-Hand.L'),
      ulL: B('UpperLeg.L'), llL: B('LowerLeg.L'), ftL: B('Foot.L', 'DEF-Foot.L'), ulR: B('UpperLeg.R'), llR: B('LowerLeg.R'), ftR: B('Foot.R', 'DEF-Foot.R'),
      fingersR: ['Index', 'Middle', 'Ring', 'Pinky'].map((f) => [1, 2, 3].map((k) => B(f + k + '.R')).filter(Boolean)),
      fingersL: ['Index', 'Middle', 'Ring', 'Pinky'].map((f) => [1, 2, 3].map((k) => B(f + k + '.L')).filter(Boolean)),
      thumbR: [1, 2, 3].map((k) => B('Thumb' + k + '.R')).filter(Boolean), thumbL: [1, 2, 3].map((k) => B('Thumb' + k + '.L')).filter(Boolean),
      midR: B('Middle1.R', 'Fingers.R', 'MiddleHand.R'), midL: B('Middle1.L', 'Fingers.L', 'MiddleHand.L'),
      idxR: B('Index1.R'), pkyR: B('Pinky1.R'), idxL: B('Index1.L'), pkyL: B('Pinky1.L'),
    };
    const mixer = new THREE.AnimationMixer(root);
    let clips = arch.gltf.animations || [];
    // stylized cast: the film drives the face, so every face bone rides rigidly on the head in the clips
    let rig = null;
    if (!B('Hips') && typeof filmRigCreateSnowRig === 'function' && qs.get('rig') !== 'off') {
      for (const [b, q, p] of rest) { b.userData.__restQ = q; b.userData.__restP = p; }
      rig = filmRigCreateSnowRig(root);
      if (rig) {
        const byKey = {}; root.traverse((o) => { if (o.isBone) byKey[FILM_RIG_KEY(o.name)] = o; });
        arch.__filmClips = arch.__filmClips || clips.map((c) => filmRigRigidFaceClip(c, byKey));
        clips = arch.__filmClips;
      }
    }
    const clip = (re) => clips.find((c) => re.test(c.name));
    const acts = {};
    for (const [k, re] of [['idle', /idle/i], ['walk', /walk/i], ['wave', /wave/i], ['talk', /talk/i]]) {
      const c = clip(re); if (!c) continue;
      const a = mixer.clipAction(c); a.play(); a.setEffectiveWeight(k === 'idle' ? 1 : 0); acts[k] = a;
    }
    // Measure the walk: distance per cycle from foot travel, and foot-contact phases.
    let stride = 1.3, contacts = [0, 0.5];
    if (acts.walk && sk.ftL && sk.ftR) {
      const dur = acts.walk.getClip().duration;
      acts.idle?.setEffectiveWeight(0); acts.walk.setEffectiveWeight(1);
      holder.position.set(0, 0, 0); holder.rotation.set(0, 0, 0);
      const xs = [], zl = [], zr = [];
      for (let s = 0; s < 40; s++) {
        mixer.setTime((s / 40) * dur); holder.updateMatrixWorld(true);
        const l = sk.ftL.getWorldPosition(new V3()), r = sk.ftR.getWorldPosition(new V3());
        xs.push(l.x); zl.push(l.z); zr.push(r.z);
      }
      const range = Math.max(...xs) - Math.min(...xs);
      if (range > 0.15 && range < 1.2) stride = range * 2;
      const lo = (arr) => arr.indexOf(Math.min(...arr)) / 40;
      contacts = [lo(zl), lo(zr)];
      acts.walk.setEffectiveWeight(0); acts.idle?.setEffectiveWeight(1); mixer.setTime(0);
    }
    const prop = spec.prop === 'hoe' ? makeHoe() : null;
    if (prop) {
      scene.add(prop);
      // the film's tool replaces any character-look hand prop (walking staff, kalash, basket)
      holder.traverse((o) => { if (/^vibe-hand[RL]-/.test(o.name || '') && !/bangles/.test(o.name)) o.visible = false; });
    }
    const A = {
      stylized: !B('Hips'),            // Blender Studio cast rigs (DEF-* bones): clip-driven body, whole-body turns to look/talk
      spec, entry, holder, root, sk, rest, mixer, acts, stride, contacts, prop, rig, heightM: arch.meta?.heightM || 1.7,
      body: {}, faceS: {}, blinkAt: 1.2 + hash01(spec.id) * 3, blinkT: 9, sacc: [0, 0], saccAt: 0, emph: [0, 0], lipPrev: 0,
      pos: new V3(), yaw: spec.yaw ?? 0, speed: 0, queue: (spec.timeline || []).map((c) => ({ ...c })), cmd: null, cmdT: 0,
      path: null, pathS: 0, walkPhase: 0, walkW: 0, propMode: spec.propMode || 'none', face: 'calm', faceCur: { ...EXPR.calm },
      look: null, lookW: 0, stroke: 0, strokePhase: 0, lastContact: [0, 0], breath: Math.random() * 6, crouch: 0, impactSent: false,
      layer: { spine: 0, hipsDrop: 0, hipsFwd: 0, headTilt: 0, armR: 0, armL: 0, legs: 0 },
      handTargetR: null, handTargetL: null, grip: 0, soilInHand: null, cmdStarts: [],
    };
    return A;
  }

  // ------------------------------------------------------------------------------------------
  // Props: GLB set pieces (cars) placed on a mark or driven along keyed [t, x, y] points.
  // Height and pitch follow the baked ground; wheels named wheel_* spin with distance travelled.
  // `show: [t0, t1]` limits when a prop exists (a crashed car replaces the moving one on impact).
  const propCache = {};
  function loadProp(url) {
    if (!propCache[url]) propCache[url] = new Promise((res, rej) => new window.KesarganjGLTFLoader().load(url, res, undefined, rej));
    return propCache[url];
  }
  function propsReady(script) {
    const need = [...new Set([...(script.props || []).map((p) => p.glb), ...(script.actors || []).flatMap((a) => (a.holds || []).map((h) => h.glb))])];
    if (!need.length || need.every((u) => propCache[u]?.done)) return true;
    if (!F.propsLoading) {
      F.propsLoading = true;
      Promise.all(need.map((u) => loadProp(u).then((g) => { propCache[u].done = g; })))
        .catch((e) => F.events.push({ t: 0, type: 'prop-error', msg: String(e?.message || e) }))
        .finally(() => { F.propsLoading = false; F.pendingName = script; });
    }
    return false;
  }
  function makeProp(spec) {
    const g = propCache[spec.glb].done;
    const holder = new THREE.Group(); holder.name = 'film-prop-' + spec.id;
    const inner = g.scene.clone(true); inner.rotation.x = Math.PI / 2;          // glTF Y-up -> town Z-up
    holder.add(inner);
    const wheels = [];
    inner.traverse((o) => {
      if (/^wheel_/i.test(o.name)) wheels.push([o, o.quaternion.clone()]);
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    scene.add(holder);
    if (window.__kesarganjDream?.patchScene) window.__kesarganjDream.patchScene();
    return { spec, holder, wheels, dist: 0, last: null, pitch: 0 };
  }
  function propPose(spec, t) {
    const P = spec.path;
    if (!P) { const m = resolveMark(spec.at); return [m[0], m[1], spec.yaw ?? 0]; }
    if (t <= P[0][0]) return [P[0][1], P[0][2], P[0][3] ?? Math.atan2(P[1][2] - P[0][2], P[1][1] - P[0][1])];
    let i = 0; while (i < P.length - 2 && t > P[i + 1][0]) i++;
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
    const u = clamp((t - b[0]) / (c[0] - b[0]), 0, 1);
    // Catmull-Rom position, eased speed at the last segment (braking)
    const cr = (k, uu) => 0.5 * ((2 * b[k]) + (-a[k] + c[k]) * uu + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * uu * uu + (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * uu * uu * uu);
    const uu = i === P.length - 2 && spec.brake ? 1 - (1 - u) * (1 - u) : u;
    const x = cr(1, uu), y = cr(2, uu), x2 = cr(1, Math.min(1, uu + 0.02)), y2 = cr(2, Math.min(1, uu + 0.02));
    let yaw = Math.hypot(x2 - x, y2 - y) > 1e-5 ? Math.atan2(y2 - y, x2 - x) : (c[3] ?? Math.atan2(c[2] - b[2], c[1] - b[1]));
    if (t >= P[P.length - 1][0] && P[P.length - 1][3] !== undefined) yaw = P[P.length - 1][3];
    return [x, y, yaw + (spec.slew ? spec.slew * smooth((t - (spec.slewAt ?? 0)) / 0.5) : 0)];
  }
  function updateProp(R, dt) {
    const s = R.spec, t = F.t;
    const on = !s.show || (t >= s.show[0] && t < s.show[1]);
    R.holder.visible = on; if (!on) return;
    const [x, y, yaw] = propPose(s, t);
    const fx = Math.cos(yaw), fy = Math.sin(yaw), half = s.half ?? 1.25;
    const zf = F.nav.groundAt(x + fx * half, y + fy * half), zb = F.nav.groundAt(x - fx * half, y - fy * half);
    const pitch = Math.atan2(zf - zb, 2 * half);
    R.holder.position.set(x, y, (zf + zb) / 2 + (s.z ?? 0));
    R.holder.rotation.order = 'ZYX'; R.holder.rotation.set(s.roll ?? 0, -pitch + (s.pitch ?? 0), yaw);
    if (R.last) {
      const d = Math.hypot(x - R.last[0], y - R.last[1]); R.dist += d;
      for (const [w, q0] of R.wheels) {
        w.quaternion.copy(q0);
        const rm = /_r(\d+)/.exec(w.name); const rr = rm ? +rm[1] / 100 : 0.30;
        if (s.wheelAxis === 'z') w.rotateZ(-R.dist / rr); else w.rotateY(-R.dist / rr);
      }
      // dust off the rear wheels on dirt at speed
      const v = d / Math.max(dt, 1e-4);
      if (s.dust && v > 3 && (R.dustT = (R.dustT || 0) + dt) > 0.12) {
        R.dustT = 0;
        const rp = new V3(x - fx * 1.3, y - fy * 1.3, F.nav.groundAt(x - fx * 1.3, y - fy * 1.3));
        detail.impact(rp, new V3(-fx, -fy, 0.2), Math.min(1, v / 12) * s.dust);
      }
    }
    if (s.impactAt !== undefined && !R.hit && t >= s.impactAt) {
      R.hit = true;
      const fp = new V3(x + fx * 2.1, y + fy * 2.1, F.nav.groundAt(x + fx * 2.1, y + fy * 2.1) + 0.4);
      detail.impact(fp, new V3(-fx, -fy, 0.6), 1); detail.impact(fp, new V3(fy, -fx, 0.4), 0.8);
      F.events.push({ t, type: 'impact', actor: s.id });
    }
    R.last = [x, y];
  }

  function resolveMark(m) {
    if (Array.isArray(m)) return m;
    if (typeof m === 'string' && F.actors) { const A = F.actors.find((a) => a.spec.id === m); if (A) return [A.pos.x, A.pos.y, 1.55]; }
    if (typeof m === 'string' && F.marks[m]) return F.marks[m];
    return null;
  }

  function startCmd(A) {
    A.cmd = A.queue.shift() || null; A.cmdT = 0; A.impactSent = false;
    if (!A.cmd) return;
    A.cmdIndex = (A.cmdIndex ?? -1) + 1; A.cmdStarts[A.cmdIndex] = F.t;
    F.events.push({ t: F.t, type: 'cmd', actor: A.spec.id, i: A.cmdIndex, do: A.cmd.do });
    if (A.cmd.face) A.face = A.cmd.face;
    const c = A.cmd;
    if (c.do === 'walk' || c.do === 'step') {
      const to = resolveMark(c.to);
      const r = F.nav.path(A.pos.x, A.pos.y, to[0], to[1]);
      A.path = smoothPath(r.pts, 0.08); A.pathS = 0;
      F.events.push({ t: F.t, type: 'path', actor: A.spec.id, found: r.found, pts: r.pts.map((p) => [+p[0].toFixed(2), +p[1].toFixed(2)]), len: +A.path.len.toFixed(2) });
    }
    if (c.do === 'hoe') { A.stroke = 0; A.strokePhase = 0; }
    if (c.do === 'mocap' && typeof filmMocapStart === 'function') filmMocapStart(A, c, F.t);
    if (c.do === 'place') {                                   // cut-hidden jump to a new mark (another place, later)
      const m = resolveMark(c.to); A.pos.set(m[0], m[1], 0); if (c.yaw !== undefined) A.yaw = c.yaw; A.path = null; A.speed = 0;
    }
  }

  // Hoe stroke keyframes in actor space (x forward, y left, z up from the feet). T = right hand
  // (top of the grip), B = blade cutting edge. Phases: raise, hang, strike, drag, settle.
  const HOE_K = [
    { p: 0.00, T: [0.30, -0.10, 0.86], B: [1.02, -0.06, 0.03] },
    { p: 0.34, T: [0.14, -0.13, 1.42], B: [0.06, -0.08, 2.32] },
    { p: 0.46, T: [0.08, -0.13, 1.46], B: [-0.12, -0.08, 2.26] },
    { p: 0.60, T: [0.34, -0.10, 0.80], B: [1.06, -0.06, -0.02] },
    { p: 0.82, T: [0.22, -0.11, 0.86], B: [0.80, -0.06, 0.01] },
    { p: 1.00, T: [0.30, -0.10, 0.86], B: [1.02, -0.06, 0.03] },
  ];
  const HOE_EASE = [smoother, (t) => t, easeIn3, easeOut2, smooth];
  const STROKE_SEC = 1.75;
  function hoeKey(ph) {
    let i = 0; while (i < HOE_K.length - 2 && ph > HOE_K[i + 1].p) i++;
    const a = HOE_K[i], b = HOE_K[i + 1], t = HOE_EASE[i]((ph - a.p) / (b.p - a.p));
    const T = a.T.map((v, k) => v + (b.T[k] - v) * t), Bv = a.B.map((v, k) => v + (b.B[k] - v) * t);
    // spine flex (rad, + = forward), hips drop (m)
    const flex = [0.3, -0.12, -0.16, 0.5, 0.42, 0.3]; const drop = [0.06, 0.0, 0.0, 0.13, 0.1, 0.06];
    return { T, B: Bv, flex: flex[i] + (flex[i + 1] - flex[i]) * t, drop: drop[i] + (drop[i + 1] - drop[i]) * t, seg: i };
  }

  const fwd = new V3(), left = new V3(), up = new V3(0, 0, 1);
  function toWorld(A, v, out = new V3()) {
    return out.set(A.pos.x, A.pos.y, A.pos.z).addScaledVector(fwd.set(Math.cos(A.yaw), Math.sin(A.yaw), 0), v[0]).addScaledVector(left.set(-Math.sin(A.yaw), Math.cos(A.yaw), 0), v[1]).addScaledVector(up, v[2]);
  }

  function updateActor(A, dt) {
    // a timeline step with `atT` starts at that film time even if the actor is running late (drops what is left before it)
    const late = A.queue.findIndex((q) => q.atT !== undefined && F.t >= q.atT);
    if (late >= 0) { A.queue.splice(0, late); A.cmd = null; A.queue[0] = { ...A.queue[0], atT: undefined }; }
    if (!A.cmd && A.queue.length && !(A.queue[0].atT > F.t)) startCmd(A);      // early: hold idle until its time
    const c = A.cmd; A.cmdT += dt;
    let targetSpeed = 0, wantYaw = null, mode = 'idle';
    if (c) {
      if (c.do === 'walk' || c.do === 'step') {
        mode = 'walk';
        const remain = A.path.len - A.pathS;
        const vmax = c.do === 'step' ? 0.7 : (c.speed || 1.15);
        targetSpeed = Math.min(vmax, Math.sqrt(2 * 1.1 * Math.max(0, remain)) + 0.05);
        const ahead = samplePath(A.path, A.pathS + 0.45), here = samplePath(A.path, A.pathS);
        if (Math.hypot(ahead[0] - here[0], ahead[1] - here[1]) > 0.05) wantYaw = Math.atan2(ahead[1] - here[1], ahead[0] - here[0]);
        if (wantYaw !== null && Math.abs(wrap(wantYaw - A.yaw)) > 1.1) targetSpeed = 0.12;     // turn before striding off
        if (remain < 0.04) {
          if (c.faceYaw !== undefined) { wantYaw = c.faceYaw; if (Math.abs(wrap(c.faceYaw - A.yaw)) > 0.05) { targetSpeed = 0; mode = 'turn'; } else A.cmd = null; }
          else A.cmd = null;
        }
      } else {
        const dur = c.do === 'hoe' ? c.strokes * STROKE_SEC : c.do === 'mocap' && typeof filmMocapDuration === 'function' ? filmMocapDuration(c) : c.dur || 1;
        if (A.cmdT >= dur) { A.cmd = null; if (c.do === 'mocap' && c.hold) A.mocapHold = A.mocap; }
        mode = c.do;
        if (A.riding && !/^(sit|drive|lie|look|talk|shout)$/.test(mode)) mode = A.riding.pose || 'sit';
        // cast rigs turn the whole body toward who/what they look at or talk to
        if (A.stylized && c.at && /^(look|talk|point|shout|give|receive|pour|fold|hands-hips)$/.test(c.do)) { const at = resolveMark(c.at); if (at) wantYaw = Math.atan2(at[1] - A.pos.y, at[0] - A.pos.x); }
        if (c.faceYaw !== undefined && c.do !== 'walk' && c.do !== 'step') wantYaw = c.faceYaw;
      }
    }
    // locomotion
    const acc = targetSpeed > A.speed ? 1.6 : 2.4;
    A.speed += clamp(targetSpeed - A.speed, -acc * dt, acc * dt);
    if (A.path && (mode === 'walk' || A.speed > 0.01)) {
      A.pathS = Math.min(A.path.len, A.pathS + A.speed * dt);
      const p = samplePath(A.path, A.pathS); A.pos.x = p[0]; A.pos.y = p[1];
    }
    if (wantYaw !== null) {
      const turnRate = mode === 'turn' ? 2.2 : 3.0;
      A.yaw += clamp(wrap(wantYaw - A.yaw), -turnRate * dt, turnRate * dt);
    }
    // motion transplant: the clip moves and turns the actor (root motion), the rig poses below
    if (mode === 'mocap' && A.mocap && typeof filmMocapRoot === 'function') { filmMocapRoot(A, F.t); wantYaw = null; A.speed = 0; A.path = null; }
    else if (A.mocapHold && !/^(idle|look|talk|shout|give|receive|point)$/.test(mode)) A.mocapHold = null;     // a held pose (seated) lasts through looks and lines
    const gz = F.nav.groundAt(A.pos.x, A.pos.y);
    A.pos.z = A.pos.z === 0 ? gz : A.pos.z + (gz - A.pos.z) * Math.min(1, dt * 12);
    // riding a prop (tractor seat, trolley bed): position and heading come from the vehicle
    A.riding = null;
    for (const rd of A.spec.rides || []) {
      if (F.t < rd.t[0] || F.t >= rd.t[1]) continue;
      const R = (F.props || []).find((r) => r.spec.id === rd.prop); if (!R || !R.holder.visible) continue;
      R.holder.updateMatrixWorld(true);
      const p = new V3(...rd.offset).applyMatrix4(R.holder.matrixWorld);
      A.pos.copy(p); A.speed = 0; A.yaw = R.holder.rotation.z + (rd.yaw || 0); wantYaw = null; A.riding = rd;
    }
    // clip weights: walk by speed (turning in place = slow stepping)
    const walking = A.speed > 0.03 || mode === 'turn';
    A.walkW += ((walking ? 1 : 0) - A.walkW) * Math.min(1, dt * 5);
    const cycle = A.acts.walk ? A.acts.walk.getClip().duration : 1;
    const rate = mode === 'turn' ? 0.55 : Math.max(0.35, A.speed / (A.stride / cycle));
    if (A.acts.walk) { A.acts.walk.setEffectiveWeight(A.walkW); A.acts.walk.timeScale = rate; }
    const waving = mode === 'wave' && !!A.acts.wave;
    if (A.acts.wave) A.acts.wave.setEffectiveWeight(waving ? 1 - A.walkW : 0);
    A.talkW = (A.talkW || 0) + (((mode === 'talk' || (A.speaking && (mode === 'look' || mode === 'idle' || mode === 'shout'))) && A.acts.talk ? (mode === 'talk' ? 1 : 0.75) : 0) - (A.talkW || 0)) * Math.min(1, dt * 4);
    if (A.acts.talk) A.acts.talk.setEffectiveWeight(A.talkW * (1 - A.walkW));
    if (A.acts.idle) A.acts.idle.setEffectiveWeight(Math.max(0, 1 - A.walkW - (waving ? 1 : 0) - A.talkW * (1 - A.walkW)));
    if ((mode === 'mocap' && A.mocap) || (mode === 'idle' && A.mocapHold)) { A.walkW = 0; for (const k in A.acts) A.acts[k].setEffectiveWeight(0); }
    // bones the clips do not key (abdomen, fingers, ...) must start each frame from rest,
    // or the procedural layers would accumulate frame over frame
    for (const [b, q, p] of A.rest) { b.quaternion.copy(q); b.position.copy(p); }
    A.mixer.update(dt);
    // footstep events
    if (A.acts.walk && A.walkW > 0.5) {
      const ph = (A.acts.walk.time / cycle) % 1;
      A.contacts.forEach((cp, i) => {
        const prev = A.lastContact[i];
        const crossed = prev <= ph ? (prev < cp && ph >= cp) : (cp > prev || cp <= ph);     // handles wrap-around
        if (crossed) F.events.push({ t: F.t, type: 'step', actor: A.spec.id, surface: 'dirt' });
        A.lastContact[i] = ph;
      });
    }
    A.holder.position.copy(A.pos); A.holder.rotation.order = 'XYZ'; A.holder.rotation.set(0, 0, A.yaw);
    A.holder.visible = !(c && c.do === 'hide');
    if (c && c.do === 'lie') {                              // on the back, face up, head toward -forward
      A.holder.rotation.order = 'ZYX'; A.holder.rotation.set(0, -Math.PI / 2, A.yaw); A.holder.position.z += 0.16;
    }
    A.holder.updateMatrixWorld(true);
    if (!A.stylized) poseLayers(A, dt, mode, c);
    if (A.rig) snowLayers(A, dt, mode, c); else faceLayer(A, dt);
  }

  // ------------------------------------------------------------------------------------------
  // Stylized cast (Snow rigs): body poses, voice-driven mouth and facial acting via film-rig.mjs.
  function hash01(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10007) / 10007; }
  function rnd(A, n) { return hash01(A.spec.id + ':' + n); }
  // facial expression targets (film-rig face parameters)
  const FACE = {
    calm: {}, content: { smile: 0.45, squint: 0.15 }, smile: { smile: 0.9, squint: 0.3, brow: 0.15 },
    focused: { browIn: -0.4, squint: 0.3 }, tired: { lid: 0.45, brow: 0.15, browIn: 0.3, smile: -0.15 },
    worried: { brow: 0.35, browIn: 0.75, smile: -0.35 }, speak: { brow: 0.1 },
    scorn: { browIn: -0.55, sneer: 0.7, smile: -0.35, squint: 0.35, lid: 0.25, browAsym: 0.35 },
    angry: { browIn: -1, brow: -0.25, sneer: 0.55, squint: 0.45, smile: -0.55, wideEyes: 0.3 },
    ashamed: { browIn: 0.85, lid: 0.6, smile: -0.4, gazeDown: 0.5 }, hesitant: { browIn: 0.55, smile: 0.1, lid: 0.25, gazeDown: 0.2 },
    grateful: { brow: 0.3, browIn: 0.45, smile: 0.55, lid: 0.1 }, pain: { browIn: 0.95, squint: 0.85, lid: 0.35, smile: -0.6, jawRest: 0.6 },
    shock: { brow: 0.95, browIn: 0.45, wideEyes: 1, jawRest: 1.4, smile: -0.55 }, recognition: { brow: 0.55, wideEyes: 0.5, smile: 0.35 }, kind: { smile: 0.5, brow: 0.2, squint: 0.25 },
    proud: { smile: 0.3, browIn: -0.15, lid: 0.15, chinUp: 0.12 },
  };
  // body attitude per expression (adds to the action pose)
  const ATTITUDE = {
    angry: { spineFwd: 0.08, neckFwd: 0.06, headFwd: -0.05 }, scorn: { headFwd: -0.12, spineFwd: -0.04 }, proud: { headFwd: -0.1, spineFwd: -0.05 },
    ashamed: { spineFwd: 0.1, neckFwd: 0.3, headFwd: 0.32, 'armL.shrug': -0.08, 'armR.shrug': -0.08 }, worried: { neckFwd: 0.05 },
    tired: { spineFwd: 0.06, neckFwd: 0.08 }, hesitant: { neckFwd: 0.08, headFwd: 0.06 }, pain: {},
  };
  const lerpK = (a, b, t) => a + (b - a) * t;
  function keyPose(keys, ph) {                       // keys: [[phase, {pose}], ...] cyclic or one-shot, smoothstep between
    let i = 0; while (i < keys.length - 2 && ph > keys[i + 1][0]) i++;
    const [p0, a] = keys[i], [p1, b] = keys[i + 1], t = smoother(clamp((ph - p0) / Math.max(1e-4, p1 - p0), 0, 1));
    const o = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = lerpK(a[k] || 0, b[k] || 0, t); return o;
  }
  // hoe (fawda) stroke on aimed arms: right hand at the handle end near the body, left hand further
  // down the handle, so the palms set the blade line. rest -> lift overhead -> chop -> drag back.
  const hoeArms = (rU, rF, lU, lF) => ({ 'armR.aimW': 1, 'armR.upF': rU[0], 'armR.upL': rU[1], 'armR.upU': rU[2], 'armR.foF': rF[0], 'armR.foL': rF[1], 'armR.foU': rF[2],
    'armL.aimW': 1, 'armL.upF': lU[0], 'armL.upL': lU[1], 'armL.upU': lU[2], 'armL.foF': lF[0], 'armL.foL': lF[1], 'armL.foU': lF[2], 'armR.grip': 0.85, 'armL.grip': 0.85 });
  const HOE_REST = hoeArms([0.3, -0.2, -0.93], [0.85, 0.45, -0.2], [0.5, 0.15, -0.85], [0.9, -0.2, -0.4]);
  const HOE_UP = hoeArms([0.55, -0.18, 0.55], [0.35, 0.3, 0.9], [0.65, 0.1, 0.72], [0.15, -0.15, 1]);
  const HOE_HIT = hoeArms([0.55, -0.15, -0.8], [0.85, 0.35, -0.35], [0.8, 0.1, -0.55], [0.7, -0.1, -0.7]);
  const HOE_DRAG = hoeArms([0.3, -0.2, -0.93], [0.8, 0.45, -0.35], [0.55, 0.12, -0.83], [0.8, -0.2, -0.55]);
  const HOE_P = [
    [0.00, { ...HOE_REST, spineFwd: 0.32, crouch: 0.05, neckFwd: 0.1 }],
    [0.34, { ...HOE_UP, spineFwd: -0.08, crouch: 0.0, neckFwd: -0.02 }],
    [0.44, { ...HOE_UP, spineFwd: -0.1, crouch: 0.0 }],
    [0.58, { ...HOE_HIT, spineFwd: 0.62, crouch: 0.13, neckFwd: 0.16 }],
    [0.82, { ...HOE_DRAG, spineFwd: 0.5, crouch: 0.1, neckFwd: 0.12 }],
    [1.00, { ...HOE_REST, spineFwd: 0.32, crouch: 0.05, neckFwd: 0.1 }],
  ];
  // direction from the right shoulder to a mark, in the actor frame [fwd, left, up]
  function pointDir(A, at) {
    const m = resolveMark(at); if (!m) return [1, -0.15, 0.05];
    const dx = m[0] - A.pos.x, dy = m[1] - A.pos.y, dz = ((F.nav.groundAt(m[0], m[1]) || 0) + (m[2] ?? 1.2)) - (A.pos.z + 1.4);
    const f = dx * Math.cos(A.yaw) + dy * Math.sin(A.yaw), l = -dx * Math.sin(A.yaw) + dy * Math.cos(A.yaw) + 0.18;
    const n = Math.hypot(f, l, dz) || 1; return [f / n, l / n, dz / n];
  }
  function actionPose(A, mode, c, t) {
    const dur = c ? (c.do === 'hoe' ? c.strokes * STROKE_SEC : c.dur || 1) : 1, u = clamp(t / dur, 0, 1);
    switch (mode) {
      case 'hoe': return keyPose(HOE_P, (t / STROKE_SEC) % 1);
      case 'ready': return { ...HOE_REST, spineFwd: 0.2, crouch: 0.02 };
      case 'wipeBrow': return keyPose([[0, {}], [0.3, { 'armR.fwd': 1.95, 'armR.out': 0.45, 'armR.elbow': 2.35, headFwd: 0.12, spineFwd: 0.05 }],
        [0.72, { 'armR.fwd': 1.95, 'armR.out': -0.15, 'armR.elbow': 2.25, 'armR.twist': 0.3, headFwd: 0.2, headRoll: -0.05, spineFwd: 0.05 }], [1, {}]], u);
      case 'inspectSoil': case 'kneel': case 'tend': {
        const inn = smoother(clamp(t / 0.9, 0, 1)) * (1 - smoother(clamp((t - dur + 0.8) / 0.8, 0, 1)));
        const work = Math.sin(t * 2.3) * 0.12;
        const k = { crouch: 0.48, 'legL.fwd': 1.55, 'legL.knee': 2.1, 'legR.fwd': 0.6, 'legR.knee': 1.7, 'legR.out': 0.15, spineFwd: 0.5, neckFwd: 0.2, headFwd: 0.15,
          'armR.fwd': 0.95 + work, 'armR.elbow': 0.75 - work, 'armL.fwd': 0.8 - work * 0.6, 'armL.elbow': 0.95, 'armR.grip': 0.4, 'armL.grip': 0.3 };
        for (const kk in k) k[kk] *= inn; return k;
      }
      case 'wave': { const g = smoother(clamp(t / 0.45, 0, 1)) * (1 - smoother(clamp((t - dur + 0.5) / 0.5, 0, 1))), w = Math.sin(t * 7.5);
        // upper arm out and up to the side, forearm upright swinging side to side (aimed, so every rig waves alike)
        return { 'armR.aimW': g, 'armR.upF': 0.25, 'armR.upL': -0.9, 'armR.upU': 0.35, 'armR.foF': 0.15, 'armR.foL': -0.15 - 0.35 * w, 'armR.foU': 1,
          'armR.wristSide': 0.25 * w * g, spineSide: -0.04 * g, headRoll: 0.04 * g }; }
      case 'point': { const g = smoother(clamp(t / 0.35, 0, 1)); const d = c && c.at ? pointDir(A, c.at) : [1, -0.15, 0.05];
        return { 'armR.aimW': g, 'armR.upF': d[0], 'armR.upL': d[1] - 0.12, 'armR.upU': d[2] - 0.2, 'armR.foF': d[0], 'armR.foL': d[1], 'armR.foU': d[2], 'armR.grip': 0.7 * g, spineFwd: 0.06 * g, neckFwd: 0.05 * g }; }
      case 'shout': return { spineFwd: 0.12, 'armR.fwd': 0.9 + 0.25 * Math.sin(t * 5.1), 'armR.elbow': 0.9, 'armR.out': 0.25, 'armL.out': 0.2, neckFwd: 0.08 };
      case 'give': { const g = smoother(clamp(t / 0.8, 0, 1)); return { 'armR.fwd': 1.05 * g, 'armR.elbow': 0.55 * g, 'armR.wrist': -0.25 * g, spineFwd: 0.1 * g }; }
      case 'receive': { const g = smoother(clamp(t / 0.8, 0, 1)); return { 'armR.fwd': 0.95 * g, 'armR.elbow': 0.75 * g, 'armL.fwd': 0.9 * g, 'armL.elbow': 0.8 * g, spineFwd: 0.12 * g, neckFwd: 0.08 * g }; }
      case 'pour': return { crouch: 0.48, 'legL.fwd': 1.55, 'legL.knee': 2.1, 'legR.fwd': 0.6, 'legR.knee': 1.7, spineFwd: 0.5, 'armR.fwd': 1.15, 'armR.elbow': 0.9, 'armR.wrist': 0.5 + 0.2 * Math.sin(t * 1.3), 'armL.fwd': 0.9, 'armL.elbow': 1.1, neckFwd: 0.2 };
      case 'ledger': return { 'armL.fwd': 0.95, 'armL.elbow': 1.45, 'armL.out': 0.12, 'armR.fwd': 0.75, 'armR.elbow': 1.25, headFwd: 0.32, neckFwd: 0.12 };
      case 'fold': return { 'armL.fwd': 0.6, 'armL.elbow': 1.9, 'armL.out': 0.2, 'armR.fwd': 0.6, 'armR.elbow': 1.9, 'armR.out': 0.2, headFwd: -0.06 };
      case 'hands-hips': return { 'armL.out': 0.55, 'armL.elbow': 1.5, 'armL.twist': 0.6, 'armR.out': 0.55, 'armR.elbow': 1.5, 'armR.twist': 0.6, spineFwd: -0.06, headFwd: -0.08 };
      case 'sit': return { crouch: 0.45, 'legL.fwd': 1.45, 'legL.knee': 1.45, 'legR.fwd': 1.4, 'legR.knee': 1.5, 'legL.out': 0.12, 'legR.out': 0.12, spineFwd: 0.08, 'armL.fwd': 0.45, 'armL.elbow': 0.9, 'armR.fwd': 0.45, 'armR.elbow': 0.9 };
      case 'drive': { const sw = Math.sin(t * 0.9) * 0.08; return { crouch: 0.45, 'legL.fwd': 1.35, 'legL.knee': 1.3, 'legR.fwd': 1.3, 'legR.knee': 1.35, spineFwd: 0.12,
        'armL.aimW': 1, 'armL.upF': 0.75, 'armL.upL': 0.2, 'armL.upU': -0.55, 'armL.foF': 0.95, 'armL.foL': -0.1 + sw, 'armL.foU': 0.15,
        'armR.aimW': 1, 'armR.upF': 0.75, 'armR.upL': -0.2, 'armR.upU': -0.55, 'armR.foF': 0.95, 'armR.foL': 0.1 + sw, 'armR.foU': 0.15, 'armR.grip': 0.8, 'armL.grip': 0.8 }; }
      case 'offer': { const g = smoother(clamp(t / 0.7, 0, 1)); return { 'armR.aimW': g, 'armR.upF': 0.6, 'armR.upL': -0.35, 'armR.upU': -0.7, 'armR.foF': 1, 'armR.foL': 0.05, 'armR.foU': 0.1, spineFwd: 0.1 * g, neckFwd: 0.06 * g }; }
      case 'drink': { const g = smoother(clamp(t / 0.6, 0, 1)); return { crouch: 0.48 * g, 'legL.fwd': 1.55 * g, 'legL.knee': 2.1 * g, 'legR.fwd': 0.6 * g, 'legR.knee': 1.7 * g, spineFwd: 0.45 * g,
        'armR.aimW': g, 'armR.upF': 0.75, 'armR.upL': -0.3, 'armR.upU': -0.55, 'armR.foF': 0.8, 'armR.foL': 0.15, 'armR.foU': -0.2, 'armL.aimW': g, 'armL.upF': 0.6, 'armL.upL': 0.3, 'armL.upU': -0.7, 'armL.foF': 0.9, 'armL.foL': -0.25, 'armL.foU': -0.1, neckFwd: 0.2 * g, headFwd: 0.2 * g }; }
      case 'salute': { const g = smoother(clamp(t / 0.4, 0, 1)) * (1 - smoother(clamp((t - dur + 0.5) / 0.5, 0, 1)));
        return { 'armR.aimW': g, 'armR.upF': 0.55, 'armR.upL': -0.5, 'armR.upU': 0.1, 'armR.foF': 0.1, 'armR.foL': 0.45, 'armR.foU': 0.9, spineFwd: 0.12 * g, neckFwd: 0.1 * g, headFwd: 0.15 * g }; }
      case 'shoo': { const w = Math.sin(t * 9); return { 'armR.aimW': 1, 'armR.upF': 0.7, 'armR.upL': -0.55, 'armR.upU': -0.1, 'armR.foF': 0.6, 'armR.foL': -0.6 + 0.35 * w, 'armR.foU': 0.2, spineFwd: -0.04, headFwd: -0.06 }; }
      case 'namaste': { const g = smoother(clamp(t / 0.5, 0, 1)) * (1 - smoother(clamp((t - dur + 0.5) / 0.5, 0, 1)));
        return { 'armR.aimW': g, 'armR.upF': 0.35, 'armR.upL': -0.25, 'armR.upU': -0.9, 'armR.foF': 0.55, 'armR.foL': 0.55, 'armR.foU': 0.6,
          'armL.aimW': g, 'armL.upF': 0.35, 'armL.upL': 0.25, 'armL.upU': -0.9, 'armL.foF': 0.55, 'armL.foL': -0.55, 'armL.foU': 0.6, headFwd: 0.18 * g, neckFwd: 0.1 * g, spineFwd: 0.08 * g }; }
      case 'lie': return { 'armR.out': 0.5, 'armL.out': 0.35, 'armR.elbow': 0.3, headRoll: 0.25, headYaw: 0.35 };
      default: return {};
    }
  }
  function voiceLine(A) {
    const V = F.script.voice; if (!V) return null;
    for (const [t0, id, who] of V) {
      if (who !== A.spec.id) continue;
      const tr = typeof kgLipsFor === 'function' ? kgLipsFor(id) : (typeof AAINA_LIPS === 'object' ? AAINA_LIPS[id] : null); if (!tr) continue;
      const len = tr.length / 3 / 30;
      if (F.t >= t0 - 0.1 && F.t < t0 + len + 0.15) return { t0, id, tr, len };
    }
    return null;
  }
  const B36 = (ch) => parseInt(ch, 36) || 0;
  function lipAt(tr, t) {
    const n = tr.length / 3, x = clamp(t * 30, 0, n - 1), i = Math.floor(x), j = Math.min(n - 1, i + 1), u = x - i;
    const g = (k, o) => B36(tr[k * 3 + o]);
    return { jaw: lerpK(g(i, 0), g(j, 0), u) / 35, wide: lerpK(g(i, 1), g(j, 1), u) / 17.5 - 1, sib: lerpK(g(i, 2), g(j, 2), u) / 35 };
  }
  function snowLayers(A, dt, mode, c) {
    const t = A.cmdT, T = F.t;
    const base = { f: new V3(Math.cos(A.yaw), Math.sin(A.yaw), 0), l: new V3(-Math.sin(A.yaw), Math.cos(A.yaw), 0), u: new V3(0, 0, 1) };
    const fexp = FACE[A.face] || FACE.calm;
    // body: action + attitude, with breathing, eased toward the target (strikes track directly)
    const want = { ...actionPose(A, mode, c, t) };
    if (A.prop && A.propMode === 'shoulder' && !/^(hoe|ready|wipeBrow|kneel|inspectSoil|tend|wave|point)$/.test(mode)) {
      Object.assign(want, { 'armR.aimW': 1, 'armR.upF': 0.35, 'armR.upL': -0.45, 'armR.upU': -0.8, 'armR.foF': 0.05, 'armR.foL': 0.2, 'armR.foU': 1, 'armR.grip': 0.8 });
    }
    // a small prop in hand (kulhad, lota, envelope, ledger): carry it at the waist, forearm forward, while idle or talking
    if (/^(idle|look|talk|turn)$/.test(mode)) for (const h of A.spec.holds || []) {
      if (h.at || F.t < h.t[0] || F.t >= h.t[1]) continue;
      const S = (h.hand || 'R').toUpperCase(), sg = S === 'R' ? -1 : 1;
      Object.assign(want, { ['arm' + S + '.aimW']: 1, ['arm' + S + '.upF']: 0.18, ['arm' + S + '.upL']: 0.12 * sg, ['arm' + S + '.upU']: -0.97,
        ['arm' + S + '.foF']: 0.9, ['arm' + S + '.foL']: -0.2 * sg, ['arm' + S + '.foU']: 0.32, ['arm' + S + '.grip']: 0.7 });
    }
    for (const [k, v] of Object.entries(ATTITUDE[A.face] || {})) want[k] = (want[k] || 0) + v;
    if (fexp.chinUp) want.headFwd = (want.headFwd || 0) - fexp.chinUp;
    const br = Math.sin(T * 1.55 + rnd(A, 'br') * 6);
    want.spineFwd = (want.spineFwd || 0) + br * 0.012;
    want['armL.shrug'] = (want['armL.shrug'] || 0) + br * 0.02; want['armR.shrug'] = (want['armR.shrug'] || 0) + br * 0.02;
    const rate = mode === 'hoe' || mode === 'wave' || mode === 'wipeBrow' ? 30 : 5;
    for (const k of new Set([...Object.keys(want), ...Object.keys(A.body)])) A.body[k] = lerpK(A.body[k] || 0, want[k] || 0, Math.min(1, dt * rate));
    if (qs.has('rigB')) { for (const k in A.body) A.body[k] = 0; for (const kv of qs.get('rigB').split(',')) { const [k, v] = kv.split(':'); if (k) A.body[k] = parseFloat(v); } }
    // voice
    const line = voiceLine(A);
    let lip = { jaw: 0, wide: 0, sib: 0 }, speaking = 0;
    if (line) { lip = lipAt(line.tr, T - line.t0 + 0.04); speaking = 1; }
    // emphasis = fast minus slow jaw envelope (stressed syllables)
    A.emph[0] = lerpK(A.emph[0], lip.jaw, Math.min(1, dt * 14)); A.emph[1] = lerpK(A.emph[1], lip.jaw, Math.min(1, dt * 2.2));
    const emph = Math.max(0, A.emph[0] - A.emph[1]);
    // look target: talk/look target, otherwise ahead
    let tgt = null;
    if (c && c.at && (c.do === 'look' || c.do === 'talk' || c.do === 'point' || c.do === 'shout' || c.do === 'give' || c.do === 'receive')) { const m = resolveMark(c.at); if (m) tgt = new V3(m[0], m[1], (F.nav.groundAt(m[0], m[1]) || 0) + (m[2] ?? 1.5)); }
    // blink: random 2-6 s, extra on line starts; ashamed blinks slow
    if (T >= A.blinkAt) { A.blinkT = 0; A.blinkAt = T + 1.8 + 4.2 * hash01(A.spec.id + Math.floor(T * 10)); }
    if (line && Math.abs(T - line.t0) < dt * 0.6) A.blinkT = 0;
    A.blinkT += dt;
    const bd = A.face === 'ashamed' || A.face === 'tired' ? 0.32 : 0.17;
    const blink = A.blinkT < bd * 0.4 ? A.blinkT / (bd * 0.4) : A.blinkT < bd ? 1 - (A.blinkT - bd * 0.4) / (bd * 0.6) : 0;
    // saccades
    if (T >= A.saccAt) { const r1 = hash01(A.spec.id + 's' + Math.floor(T * 7)), r2 = hash01(A.spec.id + 'p' + Math.floor(T * 7)); A.sacc = [(r1 - 0.5) * 0.12, (r2 - 0.5) * 0.06]; A.saccAt = T + 0.5 + 1.6 * r1; }
    // head: nods on stressed syllables, slow sway while speaking, toward the target
    let gy = 0, gp = 0;
    const H = A.rig.bones.defhead.getWorldPosition(new V3());
    if (tgt) { const d = tgt.clone().sub(H); gy = Math.atan2(d.dot(base.l), d.dot(base.f)); gp = Math.atan2(d.dot(base.u), Math.hypot(d.dot(base.l), d.dot(base.f))); }
    const P = {
      spineFwd: A.body.spineFwd || 0, spineSide: A.body.spineSide || 0, spineTwist: (A.body.spineTwist || 0) + clamp(gy, -0.6, 0.6) * 0.15,
      neckFwd: (A.body.neckFwd || 0) - gp * 0.25,
      headFwd: (A.body.headFwd || 0) + emph * 0.55 * speaking - gp * 0.35 + (fexp.gazeDown || 0) * 0.25,
      headYaw: (A.body.headYaw || 0) + clamp(gy, -0.9, 0.9) * 0.45 + speaking * 0.05 * Math.sin(T * 0.83 + rnd(A, 'hy') * 6),
      headRoll: (A.body.headRoll || 0) + speaking * 0.035 * Math.sin(T * 0.61 + 1.3),
    };
    for (const s of ['L', 'R']) {
      const aw = A.body['arm' + s + '.aimW'] || 0;
      const vec = (n) => aw > 0.001 ? [A.body['arm' + s + '.' + n + 'F'] || 0, A.body['arm' + s + '.' + n + 'L'] || 0, A.body['arm' + s + '.' + n + 'U'] || 0] : null;
      P['arm' + s] = { aimW: aw, aimUpper: vec('up'), aimFore: vec('fo'), fwd: A.body['arm' + s + '.fwd'] || 0, out: A.body['arm' + s + '.out'] || 0, elbow: A.body['arm' + s + '.elbow'] || 0, twist: A.body['arm' + s + '.twist'] || 0,
        wrist: A.body['arm' + s + '.wrist'] || 0, wristSide: A.body['arm' + s + '.wristSide'] || 0, grip: A.body['arm' + s + '.grip'] || 0, shrug: A.body['arm' + s + '.shrug'] || 0 };
      P['leg' + s] = { fwd: A.body['leg' + s + '.fwd'] || 0, knee: A.body['leg' + s + '.knee'] || 0, out: A.body['leg' + s + '.out'] || 0 };
    }
    // motion transplant overrides the body (the face layer below still runs: voice, blinks, expression)
    if (typeof filmMocapApply === 'function') {
      if (mode === 'mocap' && A.mocap) filmMocapApply(A, P);
      else if (A.mocapHold) { A.mocap = A.mocapHold; filmMocapApply(A, P, mode !== 'idle'); }      // hold: full freeze while idle, legs and seat while acting
    }
    // face: expression eased (about 0.25 s), mouth straight from the voice
    const fw = { ...fexp };
    if (speaking) { fw.brow = (fw.brow || 0) + (A.face === 'angry' || A.face === 'scorn' ? -1 : 1) * emph * 1.6; }
    for (const k of new Set([...Object.keys(fw), ...Object.keys(A.faceS)])) A.faceS[k] = lerpK(A.faceS[k] || 0, fw[k] || 0, Math.min(1, dt * 5));
    const fs = A.faceS;
    Object.assign(P, {
      jaw: Math.max(lip.jaw, (fs.jawRest || 0) * 0.35), jawRest: 1, wide: lip.wide * 0.8 + (fs.smile || 0) * 0.3, sibil: lip.sib,
      smile: fs.smile || 0, sneer: fs.sneer || 0, brow: fs.brow || 0, browIn: fs.browIn || 0, browAsym: fs.browAsym || 0, squint: fs.squint || 0,
      lid: fs.lid || 0, wideEyes: fs.wideEyes || 0, blink,
      gazeYaw: clamp(gy - P.headYaw - (P.spineTwist || 0), -0.45, 0.45) + A.sacc[0], gazePitch: clamp(gp + P.headFwd * 0.7, -0.35, 0.3) + A.sacc[1] - (fs.gazeDown || 0) * 0.45,
    });
    // crouch lowers the body (kneeling, hoeing)
    const cr = A.body.crouch || 0;
    if (cr > 0.001) { A.holder.position.z -= cr; A.holder.updateMatrixWorld(true); }
    if (qs.has('rigP')) {                                        // debug: isolate face operators (rigP=jaw:1,wide:0)
      for (const k of ['jaw', 'wide', 'sibil', 'smile', 'sneer', 'brow', 'browIn', 'browAsym', 'squint', 'lid', 'wideEyes', 'blink']) P[k] = 0;
      for (const kv of qs.get('rigP').split(',')) { const [k, v] = kv.split(':'); if (k) P[k] = parseFloat(v); }
    }
    if (qs.get('rig') !== 'nopose') A.rig.pose(P, base);
    A.speaking = speaking; A.lip = lip;
    snowProps(A, mode, c, base);
  }

  // Tools and hand props on the stylized rigs: the hoe spans the palms (or rides the shoulder,
  // or lies where it was dropped); small props (lota, envelope, ledger, kulhad) sit in a palm.
  function snowPalm(A, s) {
    const B = A.rig.bones, w = B['defwrist' + s], m = B['deffingermiddle1' + s] || w;
    return w.getWorldPosition(new V3()).lerp(m.getWorldPosition(new V3()), 0.6);
  }
  function snowProps(A, mode, c, base) {
    if (A.prop) {
      const pr = snowPalm(A, 'r'), pl = snowPalm(A, 'l');
      let top, d;
      if (c && c.dropProp && !A.propDropped) { A.propDropped = toWorld(A, [0.55, -0.35, 0.03]); A.propMode = 'ground'; }
      if (A.propMode === 'ground' && A.propDropped) { top = A.propDropped.clone(); d = base.f.clone().multiplyScalar(-1).applyAxisAngle(up, 0.5); top.z = F.nav.groundAt(top.x, top.y) + 0.03; }
      else if (/^(hoe|ready)$/.test(mode)) {
        // blade line: toward a spot on the ground ahead, except while the hoe is lifted (then along the palms)
        const ph = mode === 'hoe' ? (A.cmdT / STROKE_SEC) % 1 : 0;
        const lift = smoother(clamp((ph - 0.08) / 0.2, 0, 1)) * (1 - smoother(clamp((ph - 0.46) / 0.1, 0, 1)));
        const g = toWorld(A, [1.05, -0.02, 0]); g.z = F.nav.groundAt(g.x, g.y) + 0.05;
        const dg = g.sub(pr).normalize(), dp = pl.clone().sub(pr).normalize();
        d = dg.lerp(dp, lift).normalize(); top = pr.clone().addScaledVector(d, -0.1);
      }
      else if (/^(kneel|inspectSoil|tend|wave|point|wipeBrow)$/.test(mode)) { top = toWorld(A, [0.25, 0.32, 1.12]); d = new V3(0, 0, -1).addScaledVector(base.f, 0.08).normalize(); }
      else { d = base.f.clone().multiplyScalar(-0.8).addScaledVector(up, 0.38).addScaledVector(base.l, -0.15).normalize(); top = pr.clone().addScaledVector(d, -0.3); }
      if (A.propMode === 'ground') d.z = 0, d.normalize();
      placeHoe(A.prop, top, top.clone().addScaledVector(d, 1.36), base.f);
      A.prop.visible = true;
    }
    for (const h of A.spec.holds || []) {
      if (!h.obj) {
        const g = propCache[h.glb] && propCache[h.glb].done; if (!g) continue;
        h.obj = new THREE.Group(); const inner = g.scene.clone(true); inner.rotation.x = Math.PI / 2; h.obj.add(inner);
        inner.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        scene.add(h.obj); A.heldObjs = A.heldObjs || []; A.heldObjs.push(h.obj);
      }
      const on = F.t >= h.t[0] && F.t < h.t[1];
      h.obj.visible = on; if (!on) continue;
      if (h.at) {                                                   // resting on the ground or a surface
        const m = resolveMark(h.at); h.obj.position.set(m[0], m[1], F.nav.groundAt(m[0], m[1]) + (m[2] ?? 0)); h.obj.rotation.set(0, 0, h.yaw || 0); continue;
      }
      const s = (h.hand || 'R').toLowerCase(), wr = A.rig.bones['defwrist' + s];
      const q = wr.getWorldQuaternion(new THREE.Quaternion());
      const p = snowPalm(A, s).add(new V3(...(h.offset || [0, 0, 0])).applyQuaternion(q));
      h.obj.position.copy(p);
      // upright props (lota, kulhad) stay upright in the hand; flat ones follow the palm
      if (h.upright) h.obj.quaternion.setFromAxisAngle(up, A.yaw + (h.yaw || 0));
      else h.obj.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...(h.rot || [0, 0, 0]))));
    }
  }

  // Procedural full-body layers solved on top of the clip.
  function poseLayers(A, dt, mode, c) {
    const sk = A.sk; if (!sk.hips || !sk.ftL || !sk.ftR || !sk.head) return;
    fwd.set(Math.cos(A.yaw), Math.sin(A.yaw), 0); left.set(-Math.sin(A.yaw), Math.cos(A.yaw), 0);
    const right = left.clone().negate();
    const t = A.cmdT;
    let flex = 0, drop = 0, handR = null, handL = null, handRW = 0, handLW = 0, lookP = null, gripR = 0, gripL = 0, kneel = 0;
    A.breath += dt * (mode === 'wipeBrow' ? 2.4 : 1.6);
    const breathe = Math.sin(A.breath) * (mode === 'wipeBrow' ? 0.035 : 0.015);
    let propT = null, propB = null;           // world grip-top / blade targets for the tool
    if (mode === 'hoe') {
      const ph = (t / STROKE_SEC) % 1; const k = hoeKey(ph);
      flex = k.flex; drop = k.drop;
      propT = toWorld(A, k.T); propB = toWorld(A, k.B);
      lookP = propB.clone().lerp(toWorld(A, [1.0, -0.05, 0]), k.seg <= 1 ? 0.7 : 0.1);
      const strokeN = Math.floor(t / STROKE_SEC);
      if (ph > 0.6 && A.stroke <= strokeN) { A.stroke = strokeN + 1; detail.impact(propB.clone().setZ(F.nav.groundAt(propB.x, propB.y)), fwd.clone().multiplyScalar(-1), 1); F.events.push({ t: F.t, type: 'impact', actor: A.spec.id }); }
    } else if (mode === 'ready') {
      const k = hoeKey(0), s = smoother(t / (c.dur || 1));
      flex = 0.3 * s; drop = 0.06 * s;
      const shT = toWorld(A, [0.12, -0.2, 1.34]), shB = toWorld(A, [-0.95, -0.24, 1.75]);
      propT = shT.lerp(toWorld(A, k.T), s); propB = shB.lerp(toWorld(A, k.B), s);
    } else if (mode === 'wipeBrow') {
      const d = c.dur || 2.4, s = smooth(t / 0.6) * (1 - smooth((t - d + 0.6) / 0.6));
      flex = 0.06 * s;
      // hoe rests upright in the left hand
      propT = toWorld(A, [0.28, 0.28, 1.12]); propB = toWorld(A, [0.36, 0.34, -0.02]);
      sk.head.updateMatrixWorld(true);
      const hp = sk.head.getWorldPosition(new V3());
      const sweep = Math.sin(clamp((t - 0.5) / (d - 1.0), 0, 1) * Math.PI) * 0.09;
      handR = hp.clone().addScaledVector(fwd, 0.12).addScaledVector(up, 0.07).addScaledVector(left, 0.05 - sweep * 2);
      handRW = s; gripR = 0.25;
      lookP = hp.clone().addScaledVector(fwd, 2).addScaledVector(up, -0.6 + 0.4 * s);
    } else if (mode === 'inspectSoil') {
      const d = c.dur || 5, down = smoother(t / 1.0) * (1 - smoother((t - d + 1.1) / 1.1));
      kneel = down; flex = 0.55 * down; drop = 0.42 * down;
      propT = toWorld(A, [-0.1, 0.42, 0.06]); propB = toWorld(A, [1.05, 0.62, 0.02]);     // hoe laid on the ground
      const ground = toWorld(A, [0.55, -0.14, 0.02]);
      const lift = smoother((t - 1.3) / 1.1) * (1 - smoother((t - d + 1.3) / 0.8));
      handR = ground.clone().lerp(toWorld(A, [0.42, -0.06, 0.78 - 0.42 * down + 0.42]), lift).setZ(F.nav.groundAt(ground.x, ground.y) + 0.03 + lift * 0.62);
      handRW = down; gripR = t > 1.0 && t < d - 1.0 ? 0.75 : 0.2;
      A.soilInHand = t > 1.05 && t < d - 1.0;
      handL = toWorld(A, [0.18, 0.2, 0.62 - 0.1 * down]); handLW = down * 0.8;
      lookP = handR.clone();
      if (t > 1.05 && !A.impactSent) { A.impactSent = true; detail.impact(ground, fwd.clone().multiplyScalar(-1), 0.35); }
    } else if (mode === 'look') {
      const at = resolveMark(c.at); lookP = new V3(at[0], at[1], F.nav.groundAt(at[0], at[1]) + (at[2] ?? 1.6));
    } else if (A.propMode === 'shoulder' && A.prop) {
      propT = toWorld(A, [0.12, -0.2, 1.34]); propB = toWorld(A, [-0.95, -0.24, 1.75]);
    }
    if (mode === 'walk' || mode === 'turn' || mode === 'idle' || mode === 'look') {
      if (A.prop && (A.propMode === 'shoulder')) { propT = toWorld(A, [0.12, -0.2, 1.34]); propB = toWorld(A, [-0.95, -0.24, 1.75]); }
      if (mode === 'walk' && A.path) { const a = samplePath(A.path, A.pathS + 2.0); lookP = new V3(a[0], a[1], A.pos.z + 1.45); }
    }
    if (c && (c.do === 'hoe' || c.do === 'ready' || c.do === 'wipeBrow' || c.do === 'inspectSoil' || c.do === 'step')) A.propMode = c.do === 'inspectSoil' ? 'ground' : 'hands';
    // smooth layer values
    const L = A.layer, k = Math.min(1, dt * 9);
    L.spine += (flex - L.spine) * k; L.hipsDrop += (drop - L.hipsDrop) * k; L.kneel = (L.kneel || 0) + (kneel - (L.kneel || 0)) * k;
    // 1. hips drop + legs IK (feet stay planted)
    const footL = sk.ftL.getWorldPosition(new V3()), footR = sk.ftR.getWorldPosition(new V3());
    if (L.hipsDrop > 0.002 && A.walkW < 0.5) {
      A.entry.yawPivot.position.z = (A.entry.yawPivot.userData.baseZ ??= A.entry.yawPivot.position.z) - L.hipsDrop;
      A.holder.updateMatrixWorld(true);
      const poleF = fwd.clone().multiplyScalar(2);
      const kneelBack = L.kneel * 0.32;
      const tL = footL.clone(), tR = footR.clone().addScaledVector(fwd, -kneelBack);
      tR.z = Math.max(F.nav.groundAt(tR.x, tR.y) + 0.06, tR.z - L.kneel * 0.06);
      twoBoneIK(sk.ulL, sk.llL, sk.ftL, tL, sk.llL.getWorldPosition(new V3()).add(poleF), 1);
      twoBoneIK(sk.ulR, sk.llR, sk.ftR, tR, sk.llR.getWorldPosition(new V3()).add(poleF).addScaledVector(up, -L.kneel * 1.5), 1);
    } else if (A.entry.yawPivot.userData.baseZ !== undefined) { A.entry.yawPivot.position.z = A.entry.yawPivot.userData.baseZ; A.holder.updateMatrixWorld(true); }
    // 2. spine: distributed forward bend about the actor's right axis + breathing
    const sp = L.spine + breathe;
    rotateBoneWorld(sk.abdomen, right, -sp * 0.35); rotateBoneWorld(sk.torso, right, -sp * 0.3); if (sk.chest !== sk.torso) rotateBoneWorld(sk.chest, right, -sp * 0.35);
    // 3. head look (neck 40 %, head 60 %, clamped)
    if (lookP && sk.head) {
      A.lookP = A.lookP ? A.lookP.lerp(lookP, Math.min(1, dt * 4)) : lookP.clone();
      const hp = sk.head.getWorldPosition(new V3());
      const want = A.lookP.clone().sub(hp).normalize();
      const cur = fwd.clone();
      const yawErr = clamp(wrap(Math.atan2(want.y, want.x) - Math.atan2(cur.y, cur.x)), -1.1, 1.1);
      const pitchErr = clamp(Math.asin(clamp(want.z, -1, 1)), -0.7, 0.5);
      for (const [b, w] of [[sk.neck, 0.4], [sk.head, 0.6]]) { rotateBoneWorld(b, up, yawErr * w); rotateBoneWorld(b, right.clone().applyAxisAngle(up, yawErr * w), pitchErr * w); }
    }
    // 4. arms: tool grip (both hands on the handle) or free targets
    const prop = A.prop;
    if (prop && propT && propB && A.propMode !== 'shoulder-free') {
      const dir = propB.clone().sub(propT).normalize();
      if (A.propMode === 'ground') {
        // tool lies on the ground; hands free
      } else if (mode === 'wipeBrow') {
        handL = propT.clone(); handLW = 1; gripL = 1;
      } else if (A.propMode === 'shoulder' || (c && c.do === 'walk') || mode === 'turn' || mode === 'idle' || mode === 'look') {
        handR = propT.clone(); handRW = 1; gripR = 1;
      } else {
        handR = propT.clone(); handRW = 1; gripR = 1;
        handL = propT.clone().addScaledVector(dir, 0.42); handLW = 1; gripL = 1;
      }
    }
    const poleR = sk.laR ? sk.laR.getWorldPosition(new V3()).addScaledVector(right, 0.5).addScaledVector(up, -0.6).addScaledVector(fwd, -0.2) : null;
    const poleL = sk.laL ? sk.laL.getWorldPosition(new V3()).addScaledVector(left, 0.5).addScaledVector(up, -0.6).addScaledVector(fwd, -0.2) : null;
    A.hRw = (A.hRw || 0) + (handRW - (A.hRw || 0)) * Math.min(1, dt * 10);
    A.hLw = (A.hLw || 0) + (handLW - (A.hLw || 0)) * Math.min(1, dt * 10);
    // the IK end effector is the palm centre (wrist -> middle knuckle), so aim targets by that offset
    const palm = (h, mid) => h.getWorldPosition(new V3()).lerp(mid.getWorldPosition(new V3()), 0.55);
    if (handR && sk.uaR && A.hRw > 0.01) {
      const off = sk.hR.getWorldPosition(new V3()).sub(palm(sk.hR, sk.midR || sk.hR));
      twoBoneIK(sk.uaR, sk.laR, sk.hR, handR.clone().add(off), poleR, A.hRw);
      if (prop && gripR > 0.5 && propB) alignHand(sk.hR, sk.midR, propT, propB, right, A.hRw);
    }
    if (handL && sk.uaL && A.hLw > 0.01) {
      const off = sk.hL.getWorldPosition(new V3()).sub(palm(sk.hL, sk.midL || sk.hL));
      twoBoneIK(sk.uaL, sk.laL, sk.hL, handL.clone().add(off), poleL, A.hLw);
      if (prop && gripL > 0.5 && propB) alignHand(sk.hL, sk.midL, propT, propB, left, A.hLw);
    }
    A.gR = (A.gR || 0) + (gripR * A.hRw - (A.gR || 0)) * Math.min(1, dt * 8);
    A.gL = (A.gL || 0) + (gripL * A.hLw - (A.gL || 0)) * Math.min(1, dt * 8);
    curlFingers(sk.fingersR, sk.thumbR, sk.idxR, sk.pkyR, sk.hR, sk.midR, A.gR, A, 'R');
    curlFingers(sk.fingersL, sk.thumbL, sk.idxL, sk.pkyL, sk.hL, sk.midL, A.gL, A, 'L');
    // 5. fit the tool to the actual palms (never floats or clips the hands)
    if (prop) {
      prop.visible = true;
      let top, bot;
      if (A.propMode === 'ground' || !propT) { top = propT; bot = propB; }
      else {
        const pr = palm(sk.hR, sk.midR || sk.hR);
        if (handL && A.hLw > 0.5 && mode !== 'wipeBrow') { const pl = palm(sk.hL, sk.midL || sk.hL); const d = pl.clone().sub(pr).normalize(); top = pr.clone().addScaledVector(d, -0.07); bot = top.clone().addScaledVector(d, 1.36); }
        else if (mode === 'wipeBrow') { const pl = palm(sk.hL, sk.midL || sk.hL); const d = propB.clone().sub(propT).normalize(); top = pl.clone().addScaledVector(d, -0.18); bot = top.clone().addScaledVector(d, 1.36); }
        else { const d = propB.clone().sub(propT).normalize(); top = pr.clone().addScaledVector(d, -0.08); bot = top.clone().addScaledVector(d, 1.36); }
      }
      if (top && bot) placeHoe(prop, top, bot, fwd);
    }
    // soil in hand
    if (A.soilInHand && sk.hR) {
      if (!A.soilClump) { A.soilClump = new THREE.Group(); for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.012 + Math.random() * 0.012, 1), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x6b4f34 : 0x84643f, roughness: 1 })); m.position.set((Math.random() - .5) * 0.04, (Math.random() - .5) * 0.04, (Math.random() - .5) * 0.02); A.soilClump.add(m); } scene.add(A.soilClump); }
      A.soilClump.visible = true; A.soilClump.position.copy(palm(sk.hR, sk.midR || sk.hR)).addScaledVector(up, 0.015);
    } else if (A.soilClump) A.soilClump.visible = false;
  }

  // aim the hand so the knuckles wrap across the handle (palm faces the handle axis)
  function alignHand(hand, mid, T, Bp, side, w) {
    if (!hand || !mid) return;
    const hp = hand.getWorldPosition(new V3()), mp = mid.getWorldPosition(new V3());
    const axis = Bp.clone().sub(T).normalize();
    const cur = mp.clone().sub(hp).normalize();
    // knuckles point perpendicular to the handle, toward the body's forward-down side
    let want = cur.clone().sub(axis.clone().multiplyScalar(cur.dot(axis))).normalize();
    if (want.lengthSq() < 1e-6) return;
    aimBone(hand, mp, hp.clone().add(want), w * 0.8);
  }

  // curl each finger joint about the hand's lateral axis; the curl direction is calibrated once
  // per hand by checking which sign moves the fingertip toward the palm.
  function curlFingers(fingers, thumb, idx, pky, hand, mid, g, A, side) {
    if (!hand || !idx || !pky || g < 0.01) return;
    const lat = pky.getWorldPosition(new V3()).sub(idx.getWorldPosition(new V3())).normalize();
    const key = 'curlSign' + side;
    if (A[key] === undefined) {
      const f = fingers[1]; if (!f || f.length < 2) return;
      const tip = (f[2] || f[1]);
      const before = tip.getWorldPosition(new V3()).distanceTo(hand.getWorldPosition(new V3()));
      const q0 = f[0].quaternion.clone();
      rotateBoneWorld(f[0], lat, 0.6);
      const after = tip.getWorldPosition(new V3()).distanceTo(hand.getWorldPosition(new V3()));
      f[0].quaternion.copy(q0); f[0].updateMatrixWorld(true);
      A[key] = after < before ? 1 : -1;
    }
    const s = A[key];
    const ang = [1.15, 1.25, 0.9];
    fingers.forEach((f, fi) => f.forEach((b, j) => rotateBoneWorld(b, lat, s * g * ang[j] * (1 + fi * 0.04))));
    if (thumb.length) { const ax = mid.getWorldPosition(new V3()).sub(hand.getWorldPosition(new V3())).normalize(); thumb.forEach((b, j) => rotateBoneWorld(b, ax, s * g * (j === 0 ? 0.35 : 0.5))); }
  }

  const _m = new THREE.Matrix4();
  function placeHoe(prop, top, bot, fwdV) {
    const yAxis = bot.clone().sub(top).normalize();
    // blade edge faces forward/down: z axis = component of the actor's forward perpendicular to the handle
    let zAxis = fwdV.clone().sub(yAxis.clone().multiplyScalar(fwdV.dot(yAxis)));
    if (zAxis.lengthSq() < 1e-6) zAxis.set(0, 0, 1);
    zAxis.normalize();
    const xAxis = new V3().crossVectors(yAxis, zAxis).normalize();
    zAxis.crossVectors(xAxis, yAxis);
    _m.makeBasis(xAxis, yAxis, zAxis); prop.quaternion.setFromRotationMatrix(_m); prop.position.copy(top);
    prop.updateMatrixWorld(true);
  }

  function faceLayer(A, dt) {
    const rig = A.holder.userData?.__faceRigHandle;
    const want = EXPR[A.face] || EXPR.calm, cur = A.faceCur, k = Math.min(1, dt * 3);
    for (const key of ['brow', 'smile', 'squint', 'open']) cur[key] = (cur[key] || 0) + ((want[key] || 0) - (cur[key] || 0)) * k;
    if (!rig) return;
    rig.isTalking = false;
    if (rig.browL && rig.browR) {
      rig.browL.position.y = rig.browBaseY + cur.brow * 0.0045;
      rig.browR.position.y = rig.browBaseY + cur.brow * 0.0045;
      rig.browL.rotation.z = cur.brow * 0.12 - Math.max(0, -cur.brow) * 0.32;
      rig.browR.rotation.z = -(cur.brow * 0.12 - Math.max(0, -cur.brow) * 0.32);
    }
    const lidAdd = cur.squint * 0.28;
    if (rig.currentBlink < 0.5) { rig.upperLidL.rotation.x += lidAdd; rig.upperLidR.rotation.x += lidAdd; rig.lowerLidL.rotation.x -= lidAdd * 0.5; rig.lowerLidR.rotation.x -= lidAdd * 0.5; }
    const open = want.talk ? clamp(cur.open || 0, 0, 1) * (0.2 + 0.8 * Math.abs(Math.sin(F.t * 10.7) * Math.sin(F.t * 3.9 + A.breath)))
      : clamp(cur.open || 0, 0, 1) * (0.5 + 0.5 * Math.sin(A.breath));
    rig.mouthCavity.visible = open > 0.08; rig.mouthCavity.scale.set(0.9, Math.max(0.05, open * 0.6), 1);
    const w = 0.92 + cur.smile * 0.16;
    rig.upperLip.scale.set(w, 1, 1); rig.lowerLip.scale.set(w, 1, 1);
    rig.mouthGroup.position.y = rig.mouthBaseY + cur.smile * 0.0012 - open * 0.001;
    rig.lowerLip.position.y = -open * 0.004 + cur.smile * 0.0006;
  }

  // ------------------------------------------------------------------------------------------
  // Cinema camera
  const cam = { pos: new V3(), look: new V3(), focus: 5, init: false, vel: new V3(), lookVel: new V3() };
  function evalTarget(spec, shot, u) {
    if (!spec) return null;
    if (spec.prop) {                                         // mounted on a prop: offset [fwd, left, up] in the prop's frame
      const R = (F.props || []).find((r) => r.spec.id === spec.prop);
      if (R) { R.holder.updateMatrixWorld(true); return new V3(...(spec.offset || [0, 0, 1])).applyMatrix4(R.holder.matrixWorld); }
    }
    if (spec.at && !spec.actor) return new V3(spec.at[0], spec.at[1], F.nav.groundAt(spec.at[0], spec.at[1]) + (spec.at[2] ?? 1.6));   // z = height above ground
    const A = F.actors.find((a) => a.spec.id === spec.actor) || F.actors[0];
    if (!A) return new V3();
    if (spec.offset && !spec.bone) return toWorld(A, spec.offset);
    if (spec.actor && Array.isArray(spec.at)) return toWorld(A, spec.at);
    let p;
    const sk = A.sk;
    switch (spec.bone) {
      case 'head': p = sk.head.getWorldPosition(new V3()).addScaledVector(up, 0.06); break;
      case 'face': { const h = sk.head.getWorldPosition(new V3()); const f = (sk.neck ? h.clone().sub(sk.neck.getWorldPosition(new V3())) : up.clone()).normalize(); p = h.addScaledVector(up, 0.08).addScaledVector(fwd.set(Math.cos(A.yaw), Math.sin(A.yaw), 0), 0.09).addScaledVector(f, 0.0); break; }
      case 'hands': p = sk.hR.getWorldPosition(new V3()).lerp(sk.hL.getWorldPosition(new V3()), 0.5); break;
      case 'chest': p = (sk.chest || sk.torso).getWorldPosition(new V3()); break;
      case 'handR': p = sk.hR.getWorldPosition(new V3()); break;
      case 'handL': p = sk.hL.getWorldPosition(new V3()); break;
      case 'blade': p = A.prop ? A.prop.userData.tip.getWorldPosition(new V3()) : toWorld(A, [1, 0, 0.05]); break;
      default: p = A.pos.clone().addScaledVector(up, 1.0);
    }
    if (spec.offset) p.add(toWorld(A, spec.offset).sub(A.pos));
    return p;
  }
  // Line-of-sight solver: at each cut, rotate (then lift) a blocked setup around its subject until
  // nothing hard (walls, trunks, canopies, the mill) sits between lens and subject, and never put
  // the lens inside an actor. Crop (grass, wheat, flowers) is cleared near the lens instead.
  const ray = new THREE.Raycaster();
  const CAM_SOFT_RE = /grass|meadow|wheat|flower|botanical|blade|petal|frost|firefl|smoke|glow|weather|sky|cloud|fog|mist|sparkle|dust|film-|rosette|river|water|marker|halo|lantern-glow|point/i;
  let occluders = null;
  function getOccluders() {
    if (occluders) return occluders;
    occluders = [];
    scene.traverse((o) => {
      if (!(o.isMesh || o.isInstancedMesh) || o.isSkinnedMesh) return;
      let n = o.name || '', p = o.parent, actor = false;
      while (p) { n += ' ' + (p.name || ''); if (/film-actor|cast|villager/i.test(p.name || '') || p.userData?.__faceRigAttached) actor = true; p = p.parent; }
      if (actor || CAM_SOFT_RE.test(n) || /^face-|eyelid|brow|lip|mouth|teeth/i.test(o.name || '')) return;
      if (o.material && (Array.isArray(o.material) ? o.material[0] : o.material).transparent) return;
      occluders.push(o);
    });
    return occluders;
  }
  const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  function blocked(from, to, margin = 0.35) {
    const d = to.clone().sub(from), L = d.length(); if (L < margin + 0.3) return false;
    ray.set(from, d.multiplyScalar(1 / L)); ray.near = 0.05; ray.far = Math.max(0.1, L - margin);
    const list = getOccluders().filter(shown);
    return ray.intersectObjects(list, false).length > 0;
  }
  function insideActor(p) {
    return F.actors.some((A) => Math.hypot(p.x - A.pos.x, p.y - A.pos.y) < 0.42 && p.z > A.pos.z - 0.1 && p.z < A.pos.z + 1.9);
  }
  function applyAdj(pos, look, adj) {
    if (!adj || (!adj.deg && !adj.dz)) return pos;
    const v = pos.clone().sub(look); v.applyAxisAngle(up, THREE.MathUtils.degToRad(adj.deg));
    return v.add(look).setZ(pos.z + adj.dz);
  }
  function solveShot(i, shot, posAt, lookAt) {
    // a world point we look at (a building, the mill) is a volume: stop the ray well before it
    const margin = shot.look?.at && !shot.look.actor ? 3.5 : 0.35;
    const tries = [[0, 0]];
    for (let k = 1; k <= 8; k++) tries.push([k * 11, 0], [-k * 11, 0]);
    for (const dz of (shot.look?.actor || shot.orbit ? [0.6] : [0.6, 1.5, 3.0, 5.0])) for (let k = 0; k <= 4; k++) tries.push([k * 15, dz], [-k * 15, dz]);
    const t0 = performance.now(); let rays = 0;
    for (const [deg, dz] of tries) {
      if (performance.now() - t0 > 6000) break;
      const adj = { deg, dz };
      let ok = true;
      for (const u of [0, 0.5, 1]) {
        const p = applyAdj(posAt(u), lookAt(u), adj);
        rays++;
        if (insideActor(p) || blocked(p, lookAt(u), margin)) { ok = false; break; }
      }
      if (ok) { F.adj[i] = adj; F.events.push({ t: F.t, type: 'camera-solve', shot: i, deg, dz, rays, ms: Math.round(performance.now() - t0) }); return; }
    }
    F.adj[i] = { deg: 0, dz: 0 }; F.events.push({ t: F.t, type: 'camera-solve', shot: i, failed: true });
  }

  // ------------------------------------------------------------------------------------------
  // Camera v2. Every shot is operated: a physical camera operator (handheld), a dolly/slider with
  // drift, a mount on a prop or actor, or a crane/orbit. See docs/aaina-camera.md for the grammar.
  //   handheld: energy (0.2 locked-off breath .. 1 urgent .. 1.6 panic) or { energy, walk }
  //   drift: push-in fraction over the shot when the setup is otherwise static (default 0.05)
  //   mmTo: animate the focal length; dollyZoom: keep the subject's size while the lens changes
  //   follow / overshoot: operator lag on the subject (s) and spring damping (zeta < 1 overshoots)
  //   jolts: [[localSec, amp]] camera kicks; impacts in the scene kick a handheld camera by distance
  //   whip: seconds to whip-pan in from the previous shot's framing (blurred by the shutter samples)
  //   mountRoll: 0..1, a prop-mounted camera banks and pitches with the prop
  function gnoise(x, seed) {                                  // 1D gradient noise, smooth, deterministic, ~[-1, 1]
    const i = Math.floor(x), f = x - i;
    const g = (k) => { let h = (k * 374761393 + seed * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (((h ^ (h >>> 16)) >>> 0) / 4294967295) * 2 - 1; };
    const w = f * f * f * (f * (f * 6 - 15) + 10);
    return 2.2 * (g(i) * f * (1 - w) + g(i + 1) * (f - 1) * w);
  }
  const fbm = (x, seed) => gnoise(x, seed) * 0.62 + gnoise(x * 2.07 + 13.1, seed + 7) * 0.26 + gnoise(x * 4.31 + 5.7, seed + 19) * 0.12;
  const easeIO3 = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  function operatorShake(shot, local, camSpeed, dt) {
    const hh = typeof shot.handheld === 'object' ? shot.handheld.energy : (shot.handheld || 0);
    const e = hh > 0 ? hh : 0.12 * (shot.breath ?? 1);       // even locked-off shots breathe a little (slider on sticks)
    const T = F.t, seed = (F.shotIdx || 0) * 31 + 3;
    // breathing ~0.25 Hz (rises in panic), sway ~0.4 Hz, micro 3 Hz, all fbm so nothing loops
    const br = 0.24 + 0.16 * Math.max(0, e - 0.8);
    const out = {
      yaw: fbm(T * 0.42, seed) * 0.55 * e + fbm(T * 3.1, seed + 1) * 0.05 * e,
      pitch: Math.sin(T * 2 * Math.PI * br + seed) * 0.22 * e + fbm(T * 0.5, seed + 2) * 0.3 * e + fbm(T * 3.3, seed + 3) * 0.045 * e,
      roll: fbm(T * 0.33, seed + 4) * 0.4 * e,
      dx: fbm(T * 0.37, seed + 5) * 0.012 * e, dz: Math.sin(T * 2 * Math.PI * br + seed) * 0.006 * e,
    };
    // operator footsteps while the camera travels on foot (handheld only)
    if (hh > 0) {
      const walk = typeof shot.handheld === 'object' && shot.handheld.walk !== undefined ? shot.handheld.walk : Math.min(1, camSpeed / 0.6);
      if (walk > 0.02) {
        const ph = T * 2 * Math.PI * 1.85;
        out.dz += -Math.abs(Math.sin(ph)) * 0.011 * walk * e; out.roll += Math.sin(ph) * 0.35 * walk * e; out.pitch += Math.cos(ph * 2) * 0.12 * walk * e;
      }
    }
    // jolts: scripted kicks plus scene impacts near a handheld camera (damped 9 Hz spring)
    let kick = 0;
    for (const [at, amp] of shot.jolts || []) { const k = local - at; if (k >= 0 && k < 1.2) kick += amp * Math.exp(-k * 6) * Math.sin(k * 2 * Math.PI * 9); }
    if (hh > 0) for (const ev of F.events) {
      if (ev.type !== 'impact' || ev.t > T || T - ev.t > 1.2) continue;
      const k = T - ev.t; kick += 0.8 * hh * Math.exp(-k * 6) * Math.sin(k * 2 * Math.PI * 9);
    }
    out.pitch += kick * 1.6; out.dz += kick * 0.012; out.roll += kick * 0.6;
    return out;
  }

  function shotCamera(shot, u, dt, cut, local = 0) {
    let pos;
    if (shot.orbit) {
      const o = shot.orbit, A = F.actors.find((a) => a.spec.id === o.actor) || F.actors[0];
      const deg = o.degPerSec !== undefined ? o.fromDeg + o.degPerSec * local : o.fromDeg + (o.toDeg - o.fromDeg) * smooth(u);
      const ang = A.yaw + THREE.MathUtils.degToRad(deg);
      const r = o.radiusTo !== undefined ? o.radius + (o.radiusTo - o.radius) * smoother(u) : o.radius;
      const h = o.heightTo !== undefined ? o.height + (o.heightTo - o.height) * smoother(u) : o.height;
      pos = new V3(A.pos.x + Math.cos(ang) * r, A.pos.y + Math.sin(ang) * r, A.pos.z + h);
    } else {
      const a = evalTarget(shot.from, shot, u), b = shot.to ? evalTarget(shot.to, shot, u) : a;
      const ease = shot.ease === 'linear' ? (x) => x : shot.ease === 'in' ? (x) => x * x * x : shot.ease === 'out' ? (x) => 1 - Math.pow(1 - x, 3) : smoother;
      pos = a.lerp(b, ease(u));
    }
    let look = evalTarget(shot.look, shot, u);
    if (shot.lookTo) look.lerp(evalTarget(shot.lookTo, shot, u), smoother(u));
    // lens: animated focal length; dolly zoom keeps the subject's framing by moving along the axis
    const mm0 = shot.mm, mm = shot.mmTo ? mm0 + (shot.mmTo - mm0) * (shot.ease === 'linear' ? u : smoother(u)) : mm0;
    if (shot.dollyZoom && shot.mmTo) { const d0 = pos.distanceTo(look); pos = look.clone().add(pos.clone().sub(look).normalize().multiplyScalar(d0 * mm / mm0)); }
    // drift: a static setup still pushes in a little (attention); negative pulls back (isolation)
    if (!shot.to && !shot.orbit && !shot.dollyZoom && !(shot.from && shot.from.prop)) {
      const dr = shot.drift ?? 0.05;
      if (dr) pos = pos.clone().lerp(look, dr * smoother(u));
    }
    if (cut && F.adj[F.shotIdx] === undefined) {
      // probe the static part of the move now; actor-relative setups are probed at the current pose
      const st = (uu) => (shot.orbit || !shot.from?.at ? pos.clone() : evalTarget(shot.from, shot, uu).lerp(shot.to ? evalTarget(shot.to, shot, uu) : evalTarget(shot.from, shot, uu), smoother(uu)));
      const lk = (uu) => { const l = evalTarget(shot.look, shot, uu); if (shot.lookTo) l.lerp(evalTarget(shot.lookTo, shot, uu), smoother(uu)); return l; };
      if (shot.from && shot.from.prop) { F.adj[F.shotIdx] = { deg: 0, dz: 0 }; }
      else solveShot(F.shotIdx, shot, st, shot.from?.at ? lk : () => look.clone());
    }
    pos = applyAdj(pos, look, F.adj[F.shotIdx]);
    let focusP = evalTarget(shot.focus || shot.look, shot, u);
    if (shot.rack) { const r = shot.rack; const v = smoother((local - r.after) / (r.dur || 0.8)); if (v > 0) focusP = focusP.lerp(evalTarget(r.to, shot, u), v); }
    // whip pan in from the previous framing
    if (shot.whip && F.prevCam && local < shot.whip) {          // (whip is not drawn on the first frame of a film)
      const w = easeIO3(clamp(local / shot.whip, 0, 1));
      const d0 = F.prevCam.look.clone().sub(F.prevCam.pos).normalize(), d1 = look.clone().sub(pos).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(d0, d1); const qi = new THREE.Quaternion().slerp(q, w);
      const dist = pos.distanceTo(look);
      pos = F.prevCam.pos.clone().lerp(pos, w); look = pos.clone().add(d0.applyQuaternion(qi).multiplyScalar(dist));
    }
    // operator: spring follow (snap on cuts). zeta < 1 lets the operator overshoot and settle.
    const lag = shot.follow ?? 0.0;
    const prevPos = cam.init ? cam.pos.clone() : pos.clone();
    if (cut || !cam.init || lag <= 0) { cam.pos.copy(pos); cam.look.copy(look); cam.vel.set(0, 0, 0); cam.lookVel.set(0, 0, 0); cam.init = true; }
    else {
      const zeta = shot.overshoot ?? 1.0, w = 2 / lag;
      const spring = (x, v, target) => {                       // semi-implicit, sub-stepped
        const n = Math.max(1, Math.ceil(dt / (1 / 240)));
        for (let k = 0; k < n; k++) { const h = dt / n; const acc = target.clone().sub(x).multiplyScalar(w * w).addScaledVector(v, -2 * zeta * w); v.addScaledVector(acc, h); x.addScaledVector(v, h); }
      };
      spring(cam.pos, cam.vel, pos); spring(cam.look, cam.lookVel, look);
    }
    const camSpeed = dt > 0 ? cam.pos.distanceTo(prevPos) / dt : 0;
    const fd = cam.pos.distanceTo(focusP);
    if (dream?.U?.uDrNearClear) dream.U.uDrNearClear.value = shot.clear ?? clamp(cam.pos.distanceTo(look) * 0.55, 0, 2.4);
    cam.focus = cut || shot.focusSnap ? fd : cam.focus + (fd - cam.focus) * Math.min(1, dt * 6);
    // physical lens
    const lens = FILM_LENSES[shot.lens] || FILM_LENSES.cooke;
    const aspect = camera.aspect;
    const hfov = 2 * Math.atan(FILM_SENSOR_W_MM / (2 * mm)); F.curMM = mm;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / aspect));
    camera.near = mm >= 80 ? 0.02 : 0.05; camera.far = 900;
    camera.updateProjectionMatrix();
    camera.up.set(0, 0, 1);
    if (shot.mountRoll && shot.from && shot.from.prop) {
      const R = (F.props || []).find((r) => r.spec.id === shot.from.prop);
      if (R) camera.up.copy(new V3(0, 0, 1).applyQuaternion(R.holder.getWorldQuaternion(new THREE.Quaternion()))).lerp(new V3(0, 0, 1), 1 - shot.mountRoll).normalize();
    }
    // operator shake: rotations in degrees and small translations in the camera's own frame
    const sh = operatorShake(shot, local, camSpeed, dt);
    const right = cam.look.clone().sub(cam.pos).cross(camera.up).normalize();
    camera.position.copy(cam.pos).addScaledVector(right, sh.dx).addScaledVector(up, sh.dz);
    camera.lookAt(cam.look.clone().addScaledVector(right, sh.dx).addScaledVector(up, sh.dz));
    const D2R = THREE.MathUtils.degToRad;
    camera.rotateY(D2R(sh.yaw)); camera.rotateX(D2R(sh.pitch)); camera.rotateZ(D2R(sh.roll + (shot.roll || 0)));
    camera.updateMatrixWorld(true);
    F.camState = { pos: camera.position.clone(), look: cam.look.clone() };
    return { lens, focus: cam.focus };
  }

  // ------------------------------------------------------------------------------------------
  // Film post: DoF bokeh from depth, streaks, halation, distortion, CA, grade, grain, gate.
  const sceneRT = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: true });
  sceneRT.depthTexture = new THREE.DepthTexture(2, 2); sceneRT.depthTexture.type = THREE.UnsignedIntType;
  const accRT = new THREE.WebGLRenderTarget(2, 2, { type: THREE.FloatType, depthBuffer: false });
  // Film lighting: a 6-level bloom pyramid (Karis-weighted 13-tap downsample, tent upsample) and
  // half-resolution crepuscular rays marched from the sun through the depth buffer.
  const BLOOM_LEVELS = 6;
  const bloomRTs = Array.from({ length: BLOOM_LEVELS }, () => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false }));
  const raysRT = [0, 1].map(() => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false }));
  const FS_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const bloomDownMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { t: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 1 }, uThresh: { value: 1.0 }, uKnee: { value: 0.6 }, uExposure: { value: 1 } },
    vertexShader: FS_VERT,
    fragmentShader: `uniform sampler2D t; uniform vec2 uTexel; uniform float uFirst, uThresh, uKnee, uExposure; varying vec2 vUv;
      vec3 S(vec2 o){ return texture2D(t, vUv + o * uTexel).rgb; }
      float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
      vec3 pre(vec3 c){                                    // soft-knee threshold on exposed radiance
        c *= uExposure; float br = max(c.r, max(c.g, c.b));
        float rq = clamp(br - uThresh + uKnee, 0.0, 2.0 * uKnee); rq = rq * rq / (4.0 * uKnee + 1e-4);
        return c * max(rq, br - uThresh) / max(br, 1e-4);
      }
      void main(){
        vec3 a = S(vec2(-2, 2)), b = S(vec2(0, 2)), c = S(vec2(2, 2));
        vec3 d = S(vec2(-2, 0)), e = S(vec2(0, 0)), f = S(vec2(2, 0));
        vec3 g = S(vec2(-2, -2)), h = S(vec2(0, -2)), i = S(vec2(2, -2));
        vec3 j = S(vec2(-1, 1)), k = S(vec2(1, 1)), l = S(vec2(-1, -1)), m = S(vec2(1, -1));
        if (uFirst > 0.5) {
          // Karis average per 2x2 group: kills single-pixel fireflies (lantern glints, sun specks)
          vec3 g0 = (j + k + l + m) * 0.25, g1 = (a + b + d + e) * 0.25, g2 = (b + c + e + f) * 0.25, g3 = (d + e + g + h) * 0.25, g4 = (e + f + h + i) * 0.25;
          g0 = pre(g0); g1 = pre(g1); g2 = pre(g2); g3 = pre(g3); g4 = pre(g4);
          float w0 = 1.0 / (1.0 + lum(g0)), w1 = 1.0 / (1.0 + lum(g1)), w2 = 1.0 / (1.0 + lum(g2)), w3 = 1.0 / (1.0 + lum(g3)), w4 = 1.0 / (1.0 + lum(g4));
          gl_FragColor = vec4((g0 * w0 * 0.5 + (g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) * 0.125) / (w0 * 0.5 + (w1 + w2 + w3 + w4) * 0.125), 1.0);
        } else {
          gl_FragColor = vec4(e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125, 1.0);
        }
      }`,
  });
  const bloomUpMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
    uniforms: { t: { value: null }, uTexel: { value: new THREE.Vector2() }, uRadius: { value: 1.0 } },
    vertexShader: FS_VERT,
    fragmentShader: `uniform sampler2D t; uniform vec2 uTexel; uniform float uRadius; varying vec2 vUv;
      vec3 S(vec2 o){ return texture2D(t, vUv + o * uTexel * uRadius).rgb; }
      void main(){
        vec3 c = S(vec2(0)) * 4.0 + (S(vec2(-1, 0)) + S(vec2(1, 0)) + S(vec2(0, -1)) + S(vec2(0, 1))) * 2.0
               + S(vec2(-1, -1)) + S(vec2(1, -1)) + S(vec2(-1, 1)) + S(vec2(1, 1));
        gl_FragColor = vec4(c / 16.0, 1.0);
      }`,
  });
  const raysMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { tColor: { value: null }, tDepth: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uOn: { value: 0 }, uAspect: { value: 1 }, uFrame: { value: 0 } },
    vertexShader: FS_VERT,
    fragmentShader: `uniform sampler2D tColor, tDepth; uniform vec2 uSun; uniform float uOn, uAspect, uFrame; varying vec2 vUv;
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main(){
        if (uOn <= 0.0) { gl_FragColor = vec4(0.0); return; }
        const int N = 48;
        vec2 dv = (uSun - vUv) / float(N);
        float j = ign(gl_FragCoord.xy + uFrame * 5.588238);
        vec2 p = vUv + dv * j;
        vec3 acc = vec3(0.0); float decay = 1.0;
        for (int i = 0; i < N; i++) {
          // light passes where the ray sees open sky (far depth); roofs, trunks, canopies and people block it
          float sky = step(0.99995, texture2D(tDepth, p).x);
          vec3 c = texture2D(tColor, p).rgb;
          acc += sky * min(c, vec3(4.0)) * decay;
          decay *= 0.975; p += dv;
        }
        vec2 d = (vUv - uSun) * vec2(uAspect, 1.0);
        float falloff = 1.0 / (1.0 + dot(d, d) * 3.5);
        gl_FragColor = vec4(acc / float(N) * falloff * uOn, 1.0);
      }`,
  });
  const raysBlurMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { t: { value: null }, uTexel: { value: new THREE.Vector2() } },
    vertexShader: FS_VERT,
    fragmentShader: `uniform sampler2D t; uniform vec2 uTexel; varying vec2 vUv;
      void main(){ vec3 c = vec3(0.0); float w = 0.0;
        for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { float k = 1.0 / (1.0 + float(x * x + y * y)); c += texture2D(t, vUv + vec2(x, y) * uTexel * 1.5).rgb * k; w += k; }
        gl_FragColor = vec4(c / w, 1.0); }`,
  });
  const fxScene = new THREE.Scene(); const fxCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fxQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bloomDownMat); fxQuad.frustumCulled = false; fxScene.add(fxQuad);
  function fx(mat, target) { fxQuad.material = mat; renderer.setRenderTarget(target); renderer.render(fxScene, fxCam); }
  const sunNdc = new THREE.Vector3();
  function filmLighting(size, exposure, frame) {
    // bloom pyramid
    let w = Math.max(1, size.x >> 1), h = Math.max(1, size.y >> 1);
    for (const rt of bloomRTs) { if (rt.width !== w || rt.height !== h) rt.setSize(w, h); w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); }
    const ac = renderer.autoClear;
    let src = sceneRT.texture, sw = size.x, sh = size.y;
    for (let i = 0; i < BLOOM_LEVELS; i++) {
      const D = bloomDownMat.uniforms; D.t.value = src; D.uTexel.value.set(1 / sw, 1 / sh); D.uFirst.value = i === 0 ? 1 : 0; D.uExposure.value = exposure;
      fx(bloomDownMat, bloomRTs[i]); src = bloomRTs[i].texture; sw = bloomRTs[i].width; sh = bloomRTs[i].height;
    }
    renderer.autoClear = false;
    for (let i = BLOOM_LEVELS - 1; i > 0; i--) {
      const Uu = bloomUpMat.uniforms; Uu.t.value = bloomRTs[i].texture; Uu.uTexel.value.set(1 / bloomRTs[i].width, 1 / bloomRTs[i].height);
      fx(bloomUpMat, bloomRTs[i - 1]);
    }
    renderer.autoClear = ac;
    // crepuscular rays from the sun's screen position
    const R = raysMat.uniforms, rw = Math.max(1, size.x >> 1), rh = Math.max(1, size.y >> 1);
    for (const rt of raysRT) if (rt.width !== rw || rt.height !== rh) rt.setSize(rw, rh);
    const sd = window.__kesarganjDream?.refs?.sunDir?.value;
    let on = 0;
    if (sd && sd.z > -0.02) {
      sunNdc.copy(camera.position).addScaledVector(sd, 500).project(camera);
      const fwd = camera.getWorldDirection(new THREE.Vector3());
      const facing = fwd.dot(sd);
      if (facing > 0.05 && sunNdc.z < 1) {
        R.uSun.value.set(sunNdc.x * 0.5 + 0.5, sunNdc.y * 0.5 + 0.5);
        const offscreen = Math.max(Math.abs(sunNdc.x), Math.abs(sunNdc.y));
        on = smooth((facing - 0.05) / 0.5) * (1 - smooth((offscreen - 1.4) / 1.2)) * smooth((sd.z + 0.02) / 0.12) * (F.rays ?? 1);
      }
    }
    R.uOn.value = on; R.tColor.value = sceneRT.texture; R.tDepth.value = sceneRT.depthTexture; R.uAspect.value = size.x / size.y; R.uFrame.value = frame;
    fx(raysMat, raysRT[0]);
    raysBlurMat.uniforms.t.value = raysRT[0].texture; raysBlurMat.uniforms.uTexel.value.set(1 / rw, 1 / rh);
    fx(raysBlurMat, raysRT[1]);
    renderer.setRenderTarget(null);
    return on;
  }
  const postMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false, transparent: true,
    uniforms: {
      tColor: { value: sceneRT.texture }, tDepth: { value: sceneRT.depthTexture }, uRes: { value: new THREE.Vector2(2, 2) },
      uNear: { value: 0.05 }, uFar: { value: 900 }, uFocus: { value: 5 }, uFocal: { value: 35 }, uFstop: { value: 2.8 }, uSensorW: { value: FILM_SENSOR_W_MM },
      uMaxCoc: { value: 22 }, uSqueeze: { value: 1 }, uCat: { value: 0 }, uCA: { value: 0.6 }, uDistort: { value: 0.01 }, uVig: { value: 0.3 },
      uStreak: { value: 0 }, uHal: { value: 0.2 }, uExposure: { value: 1 }, uSlope: { value: new V3(1, 1, 1) }, uOffset: { value: new V3() }, uPower: { value: new V3(1, 1, 1) },
      uSat: { value: 1 }, uContrast: { value: 0.2 }, uShadow: { value: new V3(0.5, 0.5, 0.5) }, uHigh: { value: new V3(0.5, 0.5, 0.5) }, uSplit: { value: 0 },
      uGrain: { value: 0.04 }, uBlack: { value: 0.01 }, uGate: { value: 0 }, uFade: { value: 1 }, uTime: { value: 0 }, uWeight: { value: 1 }, uFrame: { value: 0 },
      tBloom: { value: null }, tRays: { value: null }, uBloom: { value: 0.0 }, uRays: { value: 0.0 }, uRaysCol: { value: new V3(1.0, 0.78, 0.5) },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      #include <packing>
      uniform sampler2D tColor, tDepth; uniform vec2 uRes;
      uniform float uNear, uFar, uFocus, uFocal, uFstop, uSensorW, uMaxCoc, uSqueeze, uCat, uCA, uDistort, uVig, uStreak, uHal, uExposure;
      uniform vec3 uSlope, uOffset, uPower, uShadow, uHigh; uniform float uSat, uContrast, uSplit, uGrain, uBlack, uGate, uFade, uTime, uWeight, uFrame;
      uniform sampler2D tBloom, tRays; uniform float uBloom, uRays; uniform vec3 uRaysCol;
      varying vec2 vUv;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float dist(vec2 uv){ float d = texture2D(tDepth, uv).x; return -perspectiveDepthToViewZ(d, uNear, uFar); }
      float coc(float D){
        float f = uFocal * 0.001, S = max(uFocus, f * 1.05);
        float c = (f * f / (uFstop * (S - f))) * abs(D - S) / max(D, 1e-3);
        return min(c / (uSensorW * 0.001) * uRes.x, uMaxCoc);
      }
      vec3 aces(vec3 x){
        const mat3 ACESIn = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
        const mat3 ACESOut = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
        x = ACESIn * x; vec3 a = x * (x + 0.0245786) - 0.000090537; vec3 b = x * (0.983729 * x + 0.4329510) + 0.238081;
        return clamp(ACESOut * (a / b), 0.0, 1.0);
      }
      vec3 oetf(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      void main(){
        vec2 cuv = vUv - 0.5; float r2 = dot(cuv * vec2(uRes.x / uRes.y, 1.0), cuv * vec2(uRes.x / uRes.y, 1.0));
        vec2 uv = 0.5 + cuv * (1.0 - uDistort * r2);                                  // barrel distortion
        uv += (vec2(h21(vec2(uFrame, 1.3)), h21(vec2(uFrame, 7.1))) - 0.5) * 0.0005;  // gate weave
        vec2 px = 1.0 / uRes;
        float D0 = dist(uv), c0 = coc(D0);
        // neighbourhood max CoC (foreground bleeds over sharp background)
        float cmax = c0;
        for (int i = 0; i < 8; i++) { float a = float(i) * 0.785398; vec2 o = vec2(cos(a), sin(a)) * uMaxCoc * px; cmax = max(cmax, coc(dist(uv + o)) * (dist(uv + o) < D0 ? 1.0 : 0.0)); }
        float R = max(c0, cmax);
        vec3 acc = vec3(0.0); float wsum = 0.0;
        float rot = h21(gl_FragCoord.xy + uFrame) * 6.2832;
        if (R < 0.6) { acc = texture2D(tColor, uv).rgb; wsum = 1.0; }
        else {
          for (int i = 0; i < 48; i++) {
            float fi = float(i) + 0.5; float rr = sqrt(fi / 48.0); float a = fi * 2.39996 + rot;
            vec2 o = vec2(cos(a), sin(a)) * rr;
            // cat-eye: clip the disc toward the frame edge
            vec2 edge = normalize(cuv + 1e-5); float cat = dot(o, edge); if (cat > 1.0 - uCat * length(cuv) * 1.6) continue;
            o.x *= uSqueeze;
            vec2 suv = uv + o * R * px;
            float Ds = dist(suv), cs = coc(Ds);
            float reach = (Ds < D0) ? cs : min(cs, c0);                      // background can't bleed onto focus
            float w = smoothstep(rr * R - 1.0, rr * R + 0.5, reach);
            vec3 s = texture2D(tColor, suv).rgb;
            float l = dot(s, vec3(0.2126, 0.7152, 0.0722));
            w *= 1.0 + 3.5 * smoothstep(0.9, 3.0, l * uExposure) * smoothstep(1.5, 6.0, R);      // bright bokeh discs
            acc += s * w; wsum += w;
          }
          vec3 c = texture2D(tColor, uv).rgb; float wc = smoothstep(1.2, 0.0, c0); acc += c * (wc + 0.02); wsum += wc + 0.02;
        }
        vec3 col = acc / max(wsum, 1e-4);
        // lateral chromatic aberration (sharp areas)
        vec2 caO = cuv * uCA * 0.0035 * r2 * 4.0;
        float k = smoothstep(4.0, 0.5, R);
        col.r = mix(col.r, col.r + texture2D(tColor, uv + caO).r - texture2D(tColor, uv).r, k);
        col.b = mix(col.b, col.b + texture2D(tColor, uv - caO).b - texture2D(tColor, uv).b, k);
        // halation (warm, around bright edges) and anamorphic streak (horizontal, blue)
        vec3 hal = vec3(0.0), stk = vec3(0.0);
        for (int i = 0; i < 12; i++) {
          float a = float(i) * 0.5236 + rot; vec2 o = vec2(cos(a), sin(a)) * px * uRes.y * 0.012;
          hal += max(texture2D(tColor, uv + o).rgb * uExposure - 1.0, 0.0);
          vec2 so = vec2((float(i) - 5.5) * px.x * uRes.x * 0.018, 0.0);
          stk += max(texture2D(tColor, uv + so).rgb * uExposure - 1.6, 0.0) * (1.0 - abs(float(i) - 5.5) / 6.0);
        }
        col += hal / 12.0 * uHal * vec3(1.0, 0.55, 0.35);
        col += dot(stk / 12.0, vec3(0.33)) * uStreak * vec3(0.35, 0.6, 1.2);
        // bloom pyramid (scene-referred, before the tone curve) and sun shafts through the air
        col += texture2D(tBloom, uv).rgb / max(uExposure, 1e-3) * uBloom;
        col += texture2D(tRays, uv).rgb * uRaysCol * uRays;
        // natural vignette (cos^4 with focal length) + artistic
        float fovK = uSensorW / (2.0 * uFocal);
        float cosT = 1.0 / sqrt(1.0 + r2 * fovK * fovK * 4.0);
        col *= mix(1.0, pow(cosT, 4.0), 0.9) * (1.0 - uVig * smoothstep(0.15, 0.85, r2));
        // tone map + display encode
        col = oetf(aces(col * uExposure / 0.6));                                     // same exposure bias as three's ACES
        // grade: ASC CDL, saturation, split tone, print contrast, lifted black
        col = pow(max(col * uSlope + uOffset, 0.0), uPower);
        float L = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(L), col, uSat);
        col += (uShadow - 0.5) * uSplit * pow(1.0 - L, 2.0) + (uHigh - 0.5) * uSplit * L * L;
        col = mix(col, col * col * (3.0 - 2.0 * col), uContrast);
        col = uBlack + col * (1.0 - uBlack);
        // grain: per frame, strongest in mid-tones
        vec2 g = gl_FragCoord.xy / 1.25 + vec2(uFrame * 37.0, uFrame * 91.0);
        float n = h21(floor(g)) + h21(floor(g * 0.5) + 3.1) - 1.0;
        col += n * uGrain * (0.35 + 0.65 * 4.0 * L * (1.0 - L));
        // gate letterbox + fades
        if (uGate > 0.0) { float bar = 0.5 * (1.0 - (uRes.x / uRes.y) / uGate); if (vUv.y < bar || vUv.y > 1.0 - bar) col = vec3(0.0); }
        col *= uFade;
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), uWeight);
      }`,
  });
  const postScene = new THREE.Scene(); const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat); quad.frustumCulled = false; postScene.add(quad);
  const blitMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: accRT.texture } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.0); }' });
  const blitScene = new THREE.Scene(); const blitQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blitMat); blitQuad.frustumCulled = false; blitScene.add(blitQuad);

  // ------------------------------------------------------------------------------------------
  // Shots cut either after a fixed duration or on action: `until: [cmdIndex, lead]` cuts when the
  // first actor starts timeline command cmdIndex (plus lead seconds).
  const UNTIL_EST = 5;
  function shotEnds(shot, start) {
    if (shot.until) { const A = F.actors[shot.untilActor || 0]; const ts = A?.cmdStarts[shot.until[0]]; return ts === undefined ? Infinity : ts + (shot.until[1] || 0); }
    return start + shot.dur;
  }
  function shotAt(t) {
    const shots = F.script.shots;
    if (F.curShot === undefined) { F.curShot = 0; F.curStart = 0; }
    while (F.curShot < shots.length - 1 && t >= shotEnds(shots[F.curShot], F.curStart)) { F.curStart = Math.max(F.curStart, Math.min(t, shotEnds(shots[F.curShot], F.curStart))); F.curShot++; }
    const shot = shots[F.curShot], local = t - F.curStart;
    const est = shot.dur || Math.max(1, (shotEnds(shot, F.curStart) === Infinity ? UNTIL_EST : shotEnds(shot, F.curStart) - F.curStart));
    F.done = F.curShot === shots.length - 1 && local >= (shot.dur || est);
    return { i: F.curShot, shot, u: clamp(local / est, 0, 1), local };
  }
  function totalDur() {
    if (!F.script) return 0;
    if (F.done) return F.t;
    return Math.max(F.t + 1, F.script.shots.reduce((s, x) => s + (x.dur || UNTIL_EST), 0));
  }

  function play(nameOrScript) {
    const script = typeof nameOrScript === 'string' ? FILM_SCRIPTS[nameOrScript] : nameOrScript;
    if (!script) throw new Error('Unknown film script: ' + nameOrScript);
    const kit = window.__kesarganjActorKit;
    if (!kit) { F.pendingName = nameOrScript; return false; }
    if (!propsReady(script)) return false;
    if (typeof filmMocapReady === 'function' && !filmMocapReady(script, () => { F.pendingName = script; })) return false;
    stop();
    F.script = script; F.marks = { ...(script.marks || {}) }; F.t = 0; F.shotIdx = -1; F.events = []; F.adj = {}; occluders = null; F.camState = null; F.prevCam = null;
    F.curShot = undefined; F.curStart = 0; F.done = false;
    // nav region: everything the actors visit, plus margin
    const pts = Object.values(F.marks).concat(script.actors.map((a) => resolveMark(a.start)))
      .concat((script.props || []).flatMap((p) => (p.path ? p.path.map((k) => [k[1], k[2]]) : [resolveMark(p.at)])));
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const t0 = performance.now();
    F.nav = buildNav(Math.min(...xs) - 14, Math.min(...ys) - 14, Math.max(...xs) + 14, Math.max(...ys) + 14, 0.2);
    F.events.push({ t: 0, type: 'nav', ms: Math.round(performance.now() - t0), cells: F.nav.W * F.nav.H, blocked: F.nav.blocked });
    F.actors = script.actors.map((spec) => {
      const A = makeActor(spec, kit);
      const s = resolveMark(spec.start); A.pos.set(s[0], s[1], F.nav.groundAt(s[0], s[1])); A.yaw = spec.yaw ?? 0;
      return A;
    });
    F.props = (script.props || []).map(makeProp);
    window.__kesarganjFilmTown = script.town || 'keep';
    // macro detail around the work area
    const work = F.marks.work || F.marks.strip || resolveMark(script.actors[0].start);
    detail.useClodGeometry(window.__kesarganjFarmProps?.clodGeo);
    detail.scatter(F.nav, work[0], work[1], 4.5); detail.grp.visible = true;
    if (dream?.S) { dream.S.palette = script.palette || dream.S.palette; dream.S.weather = script.weather || 'clear'; if (!dream.S.on) dream.setOn(true); }
    F.savedNear = camera.near; F.savedFar = camera.far;
    F.active = true; F.ready = true;
    document.body.classList.add('filming');
    return true;
  }
  function stop() {
    for (const A of F.actors) { A.holder.visible = false; A.holder.parent?.remove(A.holder); if (A.prop) scene.remove(A.prop); if (A.soilClump) scene.remove(A.soilClump); for (const o of A.heldObjs || []) scene.remove(o); for (const h of A.spec.holds || []) h.obj = null; }
    for (const R of (F.props || [])) scene.remove(R.holder);
    F.props = []; window.__kesarganjFilmTown = 'keep';
    F.actors = []; F.active = false; detail.grp.visible = false;
    if (dream?.U?.uDrNearClear) dream.U.uDrNearClear.value = 0;
    camera.near = F.savedNear; camera.far = F.savedFar; camera.updateProjectionMatrix();
    document.body?.classList.remove('filming');
  }

  // Called by the view each frame (after cast/face updates). Returns the eye position for culling.
  function update(dt) {
    if (!F.active && F.pendingName && window.__kesarganjActorKit) { const n = F.pendingName; F.pendingName = null; play(n); }
    if (!F.active) return null;
    F.t += dt;
    if (F.done && !F.capture && qs.get('deterministic') !== '1') { stop(); return null; }   // live preview ends
    const sc = F.script;
    if (sc.tod && window.__kesarganjCycle?.setTime) {
      const u = clamp(F.t / (sc.todSpan || 60), 0, 1); window.__kesarganjCycle.setTime(sc.tod[0] + (sc.tod[1] - sc.tod[0]) * u);
    }
    for (const R of (F.props || [])) updateProp(R, dt);
    for (const A of F.actors) updateActor(A, dt);
    if (typeof kgVoiceTick === 'function') kgVoiceTick(F);
    const s = shotAt(F.t);
    const cut = s.i !== F.shotIdx; F.shotIdx = s.i;
    if (cut) { F.events.push({ t: F.t, type: 'cut', shot: s.i, name: s.shot.name }); F.prevCam = F.camState || null; }
    const res = shotCamera(s.shot, s.u, dt, cut, s.local);
    F.curShotInfo = { i: s.i, name: s.shot.name, mm: F.curMM || s.shot.mm, local: s.local };
    // live camera operators (phone gyro, ...) add on top of the scripted camera
    for (const h of (window.__kesarganjCamHooks || [])) { try { h(camera, dt, F); } catch (e) { console.error(e); } }
    const lens = res.lens, grade = FILM_GRADES[s.shot.grade || sc.grade] || FILM_GRADES.kodak2383;
    const U = postMat.uniforms;
    U.uNear.value = camera.near; U.uFar.value = camera.far; U.uFocus.value = res.focus; U.uFocal.value = F.curMM || s.shot.mm; U.uFstop.value = s.shot.fstop || 2.8;
    U.uSqueeze.value = lens.squeeze; U.uCat.value = lens.bokehCat; U.uCA.value = lens.ca; U.uDistort.value = lens.distort; U.uVig.value = lens.vig;
    U.uStreak.value = lens.streak; U.uHal.value = lens.hal; U.uGate.value = lens.gate || sc.gate || 0;
    U.uExposure.value = grade.exposure; U.uSlope.value.fromArray(grade.slope); U.uOffset.value.fromArray(grade.offset); U.uPower.value.fromArray(grade.power);
    U.uSat.value = grade.sat; U.uContrast.value = grade.contrast; U.uShadow.value.fromArray(grade.shadow); U.uHigh.value.fromArray(grade.high); U.uSplit.value = grade.split;
    U.uGrain.value = grade.grain; U.uBlack.value = grade.black;
    const fadeIn = smooth(F.t / 0.8), fadeOut = s.shot.fadeOut && s.shot.dur ? 1 - smooth((s.local - (s.shot.dur - s.shot.fadeOut)) / s.shot.fadeOut) : 1;
    U.uFade.value = fadeIn * fadeOut;
    F.rays = s.shot.rays ?? sc.rays ?? 1; F.bloom = s.shot.bloom ?? sc.bloom ?? 0.085;
    { const fw = camera.getWorldDirection(new THREE.Vector3()); const fd = Math.min(Math.max(res.focus || 8, 2), 26);
      F.shadowFocus = [camera.position.x + fw.x * fd, camera.position.y + fw.y * fd, camera.position.z + fw.z * fd]; }
    detail.update(dt, F.nav, renderer.domElement.height);
    F.eye = [camera.position.x, camera.position.y, camera.position.z];
    return F.eye;
  }

  // Render the frame. When capturing, sub-frames accumulate (motion blur) before the blit.
  let frameNo = 0;
  const cap0 = () => (F.capture ? F.capture.frame : frameNo);
  function render(scenePass, dt, time, glow) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    if (sceneRT.width !== size.x || sceneRT.height !== size.y) { sceneRT.setSize(size.x, size.y); accRT.setSize(size.x, size.y); }
    const eye = [camera.position.x, camera.position.y, camera.position.z];
    const exp0 = renderer.toneMappingExposure;
    dream.renderFilm(scenePass, camera, dt, time, glow, eye, sceneRT);
    postMat.uniforms.uExposure.value *= exp0;       // palette/time-of-day exposure feeds the film exposure
    const PU = postMat.uniforms;
    const raysOn = filmLighting(size, PU.uExposure.value, cap0());
    PU.tBloom.value = bloomRTs[0].texture; PU.tRays.value = raysRT[1].texture;
    PU.uBloom.value = F.bloom ?? 0.085; PU.uRays.value = raysOn > 0 ? 0.55 : 0;
    const sc0 = window.__kesarganjDream?.refs?.sun?.color; if (sc0) PU.uRaysCol.value.set(sc0.r, sc0.g * 0.96, sc0.b * 0.86);
    postMat.uniforms.uRes.value.set(size.x, size.y);
    postMat.uniforms.uTime.value = time;
    const cap = F.capture;
    postMat.uniforms.uFrame.value = cap ? cap.frame : frameNo++;
    if (cap) {
      postMat.uniforms.uWeight.value = 1 / cap.samples;
      postMat.blending = THREE.CustomBlending; postMat.blendSrc = THREE.SrcAlphaFactor; postMat.blendDst = THREE.OneFactor; postMat.blendEquation = THREE.AddEquation;
      postMat.blendSrcAlpha = THREE.OneFactor; postMat.blendDstAlpha = THREE.OneFactor;
      renderer.setRenderTarget(accRT);
      if (cap.sub === 0) { const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.setClearColor(cc, ca); }
      const ac = renderer.autoClear; renderer.autoClear = false;   // sub-frames add up in accRT
      renderer.render(postScene, postCam);
      renderer.autoClear = ac;
      renderer.setRenderTarget(null);
      renderer.render(blitScene, postCam);
    } else {
      postMat.uniforms.uWeight.value = 1; postMat.blending = THREE.NoBlending;
      renderer.setRenderTarget(null); renderer.render(postScene, postCam);
    }
  }

  // Offline capture: one output frame = `samples` sub-frames spread over a 180-degree shutter.
  // Returns a PNG data URL of the finished frame.
  function renderFrame(frame, fps = 24, samples = 2, shutter = 0.5, noPng = false) {
    const step = window.__kesarganjCycle?.step; if (!step) throw new Error('deterministic stepping unavailable');
    const t0 = frame / fps, open = shutter / fps;
    for (let s = 0; s < samples; s++) {
      const target = t0 + (samples > 1 ? (s / (samples - 1) - 0.5) * open : 0);
      const dt = Math.max(1e-5, target - F.t);
      F.capture = { frame, samples, sub: s };
      step(dt);
    }
    F.capture = null;
    return noPng ? null : renderer.domElement.toDataURL('image/png');     // noPng: the caller reads the canvas itself (WebCodecs)
  }

  if (typeof window !== 'undefined') {
    window.__kesarganjFilm = {
      scripts: FILM_SCRIPTS, lenses: FILM_LENSES, grades: FILM_GRADES, play, stop, renderFrame,
      get active() { return F.active; }, get t() { return F.t; }, get duration() { return totalDur(); }, get done() { return Boolean(F.done); },
      get events() { return F.events; }, get nav() { return F.nav; }, get actors() { return F.actors; },
      get ready() { return Boolean(window.__kesarganjActorKit); },
      get scene() { return scene; }, get camera() { return camera; },   // for exports (Blender hand-off)
      get renderer() { return renderer; }, get script() { return F.script; }, get shot() { return F.curShotInfo || null; },
    };
  }
  const want = qs.get('film');
  if (want) F.pendingName = want;
  return { update, render, get active() { return F.active; }, get eye() { return F.eye || null; }, get shadowFocus() { return F.shadowFocus || null; }, play, stop };
}
