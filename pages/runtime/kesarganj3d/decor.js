// Lived-in layer: the small things that make Kesarganj rooms feel like somebody
// lives there, and tactile hand-made surfaces (red oxide, terrazzo, block print,
// durrie, crochet) painted on tiny canvases so it all stays light. Posters,
// calendars and wall ads are original paintings with no readable text.
import * as THREE from 'three';
import * as TX from './textures.js?v=mx1whenc';

// ---------- canvas helpers ----------
const texCache = new Map();
function canvasTex(key, w, h, paint, repeat = false) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); paint(g, w, h, rng(key.length * 977 + w));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set(key, t); return t;
}
function rng(seed) { return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296); }
// felt: fine per-pixel grain plus soft fibre strokes, so flat colour reads as material
function felt(g, w, h, R, amt = 18, fibres = 0.6) {
  const img = g.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (R() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n * 0.8; }
  g.putImageData(img, 0, 0);
  g.globalAlpha = 0.06 * fibres;
  for (let i = 0; i < w * h / 40; i++) { g.strokeStyle = R() < 0.5 ? '#000' : '#fff'; g.beginPath(); const x = R() * w, y = R() * h, a = R() * 6.28, l = 2 + R() * 5; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  g.globalAlpha = 1;
}

export const DT = {
  redOxide: () => canvasTex('redOxide', 128, 128, (g, w, h, R) => {
    g.fillStyle = '#8e3426'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '60,14,10' : '170,70,52'},${0.08 + R() * 0.1})`; g.beginPath(); g.ellipse(R() * w, R() * h, 4 + R() * 18, 3 + R() * 10, R() * 3, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(40,10,8,0.5)'; g.lineWidth = 1;                                   // the old tile joints and one hairline crack
    for (let k = 0; k <= w; k += 64) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, h); g.moveTo(0, k); g.lineTo(w, k); g.stroke(); }
    g.beginPath(); g.moveTo(20, 90); g.lineTo(38, 84); g.lineTo(44, 98); g.lineTo(60, 101); g.stroke();
    g.fillStyle = 'rgba(255,230,210,0.12)'; g.fillRect(70, 10, 40, 20);                       // polish sheen
    felt(g, w, h, R, 10, 0.3);
  }, true),
  terrazzo: () => canvasTex('terrazzo', 128, 128, (g, w, h, R) => {
    g.fillStyle = '#d9d2c4'; g.fillRect(0, 0, w, h);
    const chips = ['#8f8a80', '#b8a48a', '#5a5550', '#efe8da', '#9a6a4a', '#6f8a7a'];
    for (let i = 0; i < 520; i++) { g.fillStyle = chips[Math.floor(R() * chips.length)]; const s = 1 + R() * 3.5; g.save(); g.translate(R() * w, R() * h); g.rotate(R() * 3); g.fillRect(-s / 2, -s / 2, s, s * (0.6 + R())); g.restore(); }
    g.strokeStyle = 'rgba(80,70,60,0.35)'; for (let k = 0; k <= w; k += 64) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, h); g.moveTo(0, k); g.lineTo(w, k); g.stroke(); }
    felt(g, w, h, R, 8, 0.2);
  }, true),
  // Sanganeri-style block print: small buti motifs in two inks on off-white
  blockPrint: (bg = '#f1e4c8', a = '#a8382c', b = '#2f5a6e') => canvasTex('block' + bg + a + b, 128, 128, (g, w, h, R) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) {
      g.fillStyle = a; for (let p = 0; p < 5; p++) { const an = p / 5 * 6.28; g.beginPath(); g.ellipse(x + 8 + Math.cos(an) * 3, y + 8 + Math.sin(an) * 3, 2.2, 1.4, an, 0, 7); g.fill(); }
      g.fillStyle = b; g.beginPath(); g.arc(x + 8, y + 8, 1.5, 0, 7); g.fill();
      g.fillRect(x + 7.5, y + 11, 1, 4);
    }
    g.fillStyle = a; g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5);                     // border band
    g.fillStyle = b; for (let x = 0; x < w; x += 6) { g.fillRect(x, 6, 3, 2); g.fillRect(x, h - 8, 3, 2); }
    felt(g, w, h, R, 14, 0.8);
  }, true),
  durrie: () => canvasTex('durrie', 128, 64, (g, w, h, R) => {
    const cols = ['#2f5a6e', '#e8b41a', '#a8382c', '#efe2c4', '#2f5a6e', '#d98a3a'];
    let y = 0; let i = 0; while (y < h) { const s = 3 + Math.floor(R() * 7); g.fillStyle = cols[i++ % cols.length]; g.fillRect(0, y, w, s); y += s; }
    g.globalAlpha = 0.25; for (let x = 0; x < w; x += 2) { g.fillStyle = x % 4 ? '#000' : '#fff'; g.fillRect(x, 0, 1, h); } g.globalAlpha = 1;
    g.globalAlpha = 0.22; g.fillStyle = '#e8dccb'; g.fillRect(0, 0, w, h); g.globalAlpha = 1;   // sun-bleached from years on the floor
    felt(g, w, h, R, 16, 1);
  }),
  crochet: () => canvasTex('crochet', 64, 64, (g, w, h, R) => {
    g.fillStyle = '#efe8da'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(60,50,40,0.55)';
    for (let y = 4; y < h; y += 8) for (let x = 4; x < w; x += 8) { g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(60,50,40,0.35)'; g.beginPath(); g.arc(32, 32, 26, 0, 7); g.arc(32, 32, 16, 0, 7); g.stroke();
    felt(g, w, h, R, 10, 0.5);
  }),
  // hand-painted cinema poster, original: a sky, two faces, a burst, brush bands where a title would go
  poster: (kind, seed = 1) => canvasTex('poster' + kind + seed, 96, 132, (g, w, h, R) => {
    if (kind === 'cinema') {
      const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#2a1b4a'); sky.addColorStop(0.55, '#c9302a'); sky.addColorStop(1, '#f2a11a'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
      g.fillStyle = '#f7d46a'; for (let i = 0; i < 14; i++) { g.beginPath(); g.moveTo(26, 70); const a = i / 14 * 6.28; g.lineTo(26 + Math.cos(a) * 40, 70 + Math.sin(a) * 40); g.lineTo(26 + Math.cos(a + 0.12) * 40, 70 + Math.sin(a + 0.12) * 40); g.fill(); }
      g.fillStyle = '#c98a5a'; g.beginPath(); g.ellipse(62, 46, 20, 25, 0, 0, 7); g.fill();          // hero
      g.fillStyle = '#1f1712'; g.beginPath(); g.ellipse(62, 28, 22, 12, 0, 3.14, 6.28); g.fill(); g.fillRect(41, 26, 6, 18);
      g.fillStyle = '#1f1712'; g.fillRect(52, 42, 7, 2); g.fillRect(66, 42, 7, 2); g.fillRect(56, 60, 12, 2);
      g.fillStyle = '#d9a07a'; g.beginPath(); g.ellipse(24, 86, 12, 15, -0.2, 0, 7); g.fill();       // heroine
      g.fillStyle = '#2a1a16'; g.beginPath(); g.ellipse(20, 78, 14, 13, -0.3, 3.0, 6.6); g.fill();
      g.fillStyle = '#7a1f2a'; g.fillRect(0, 104, w, 28);
      g.fillStyle = '#f7d46a'; for (let i = 0; i < 6; i++) g.fillRect(8 + i * 14 + R() * 3, 110 + R() * 4, 9 + R() * 4, 9);   // brush blocks, not letters
    } else if (kind === 'cricket') {
      const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#7fb4e6'); sky.addColorStop(0.5, '#cfe4f0'); sky.addColorStop(0.5, '#5f8a3a'); sky.addColorStop(1, '#3f6428'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
      g.fillStyle = '#efe8da'; g.fillRect(40, 30, 14, 36); g.beginPath(); g.arc(47, 24, 7, 0, 7); g.fill();     // batsman in whites
      g.fillStyle = '#3f6fb0'; g.beginPath(); g.arc(47, 21, 7, 3.14, 6.28); g.fill();
      g.fillStyle = '#efe8da'; g.fillRect(40, 66, 6, 30); g.fillRect(49, 66, 6, 30);
      g.save(); g.translate(54, 40); g.rotate(-0.9); g.fillStyle = '#d9b47e'; g.fillRect(0, -2, 34, 5); g.restore();
      g.fillStyle = '#c9302a'; g.beginPath(); g.arc(80, 22, 3, 0, 7); g.fill();
      g.fillStyle = '#efe2c4'; for (const x of [22, 26, 30]) g.fillRect(x, 74, 2, 20);
    } else {   // the ghat at sunset: Kesarganj's own calendar picture
      const sky = g.createLinearGradient(0, 0, 0, 80); sky.addColorStop(0, '#e86a3a'); sky.addColorStop(1, '#f7d46a'); g.fillStyle = sky; g.fillRect(0, 0, w, 80);
      g.fillStyle = '#fff2c4'; g.beginPath(); g.arc(70, 46, 9, 0, 7); g.fill();
      g.fillStyle = '#7a3a2a'; g.beginPath(); g.moveTo(18, 70); g.lineTo(26, 30); g.lineTo(34, 70); g.fill(); g.fillRect(16, 66, 30, 6);
      g.fillStyle = '#3a5a6e'; g.fillRect(0, 72, w, 14); g.fillStyle = '#f7d46a'; for (let i = 0; i < 6; i++) g.fillRect(64 + R() * 14, 74 + i * 2, 6, 1);
      g.fillStyle = '#c9b38a'; for (let i = 0; i < 4; i++) g.fillRect(0, 70 + i * 3, 50 - i * 6, 2);
      // the date grid below the picture: little boxes, no numerals
      g.fillStyle = '#f4efe4'; g.fillRect(0, 86, w, 46);
      g.fillStyle = '#a8382c'; g.fillRect(0, 86, w, 6);
      for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) { g.fillStyle = c === 0 ? '#c9473a' : '#4a4038'; g.fillRect(6 + c * 12.5, 96 + r * 7, 5, 3); }
    }
    felt(g, w, h, R, 12, 0.4);
    g.fillStyle = 'rgba(240,230,210,0.25)'; g.fillRect(0, 0, w, 3); g.fillRect(w - 4, 0, 4, h);    // sun-faded edges
  }),
  // a hand-painted wall advertisement, as on Indian town walls: flat fields, big shapes, no lettering
  wallAd: (kind) => canvasTex('ad' + kind, 192, 96, (g, w, h, R) => {
    if (kind === 'chai') {
      g.fillStyle = '#f2c01a'; g.fillRect(0, 0, w, h); g.fillStyle = '#c9302a'; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14);
      g.fillStyle = '#efe8da'; g.beginPath(); g.moveTo(120, 30); g.lineTo(156, 30); g.lineTo(150, 78); g.lineTo(126, 78); g.fill();    // glass
      g.fillStyle = '#b5652a'; g.fillRect(124, 40, 29, 36);
      g.strokeStyle = '#fff8e8'; g.lineWidth = 3; for (const x of [130, 140, 150]) { g.beginPath(); g.moveTo(x, 26); g.bezierCurveTo(x - 6, 18, x + 6, 12, x, 4); g.stroke(); }
      g.fillStyle = '#7a3a1a'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(40 + i * 14, 62, 9, 5, 0.2, 0, 7); g.fill(); }  // rusks
      g.fillStyle = '#c9302a'; for (let i = 0; i < 4; i++) g.fillRect(18 + i * 22, 24, 16, 16);                                   // brush blocks
    } else {
      g.fillStyle = '#2f8a7a'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#f7d46a'; for (let i = 0; i < 10; i++) { g.beginPath(); g.moveTo(150, 30); const a = i / 10 * 6.28; g.lineTo(150 + Math.cos(a) * 60, 30 + Math.sin(a) * 60); g.lineTo(150 + Math.cos(a + 0.2) * 60, 30 + Math.sin(a + 0.2) * 60); g.fill(); }
      g.strokeStyle = '#1f1712'; g.lineWidth = 4;                                                                                // a bicycle
      for (const x of [60, 112]) { g.beginPath(); g.arc(x, 64, 18, 0, 7); g.stroke(); }
      g.beginPath(); g.moveTo(60, 64); g.lineTo(82, 40); g.lineTo(104, 40); g.lineTo(112, 64); g.moveTo(82, 40); g.lineTo(86, 64); g.lineTo(60, 64); g.moveTo(104, 40); g.lineTo(100, 30); g.stroke();
      g.fillStyle = '#efe8da'; for (let i = 0; i < 3; i++) g.fillRect(12 + i * 14, 14, 10, 10);
    }
    felt(g, w, h, R, 20, 1.2);
    g.globalAlpha = 0.25; g.fillStyle = '#e8dccb'; for (let i = 0; i < 14; i++) g.fillRect(R() * w, R() * h, 4 + R() * 12, 2 + R() * 6); g.globalAlpha = 1;  // flaking paint
  }),
  // Rhea's editing timeline: preview frame of the clock tower, tracks, waveform
  laptop: () => canvasTex('laptop', 128, 80, (g, w, h, R) => {
    g.fillStyle = '#1d1f24'; g.fillRect(0, 0, w, h);
    const pv = g.createLinearGradient(0, 4, 0, 40); pv.addColorStop(0, '#7fb4e6'); pv.addColorStop(1, '#f2c89a'); g.fillStyle = pv; g.fillRect(34, 4, 60, 34);
    g.fillStyle = '#b2553d'; g.fillRect(58, 12, 10, 26); g.fillStyle = '#efe8da'; g.beginPath(); g.arc(63, 16, 3.5, 0, 7); g.fill();
    g.fillStyle = '#2a2d33'; g.fillRect(2, 4, 28, 34); g.fillRect(98, 4, 28, 34);
    for (let i = 0; i < 4; i++) { g.fillStyle = ['#c9473a', '#d9a441', '#2f8a7a', '#7a4fa0'][i]; g.fillRect(4, 7 + i * 7, 10, 5); g.fillStyle = '#4a4d55'; g.fillRect(16, 8 + i * 7, 12, 2); }
    g.fillStyle = '#2a2d33'; g.fillRect(0, 42, w, 38);
    const tracks = [['#3f6fb0', 46], ['#7a4fa0', 54], ['#2f8a7a', 62]];
    for (const [c, y] of tracks) { let x = 4; while (x < w - 6) { const l = 8 + R() * 22; g.fillStyle = c; g.fillRect(x, y, l - 1, 6); x += l + R() * 4; } }
    g.fillStyle = '#5fa04a'; for (let x = 4; x < w - 4; x += 2) { const a = 1 + R() * 5; g.fillRect(x, 74 - a, 1, a * 2); }
    g.fillStyle = '#f2c01a'; g.fillRect(70, 42, 1, 38);
  }),
  cricketTV: () => canvasTex('tvcricket', 64, 48, (g, w, h, R) => {
    g.fillStyle = '#4f8a3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#c9b38a'; g.fillRect(24, 8, 16, 34);
    g.fillStyle = '#efe8da'; g.fillRect(30, 10, 3, 6); g.fillRect(30, 34, 3, 6); g.fillRect(14, 18, 4, 8);
    g.fillStyle = '#3f6fb0'; g.fillRect(44, 22, 4, 8); g.fillStyle = '#1d1f24'; g.fillRect(0, h - 7, w, 7);
    g.fillStyle = '#f2c01a'; g.fillRect(3, h - 5, 12, 3); g.fillStyle = '#efe8da'; g.fillRect(18, h - 5, 20, 3);
    for (let y = 0; y < h; y += 2) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, y, w, 1); }   // scanlines
  }),
  // folded newsprint: grey column blocks and one photo, no letters
  newsprint: () => canvasTex('news', 64, 48, (g, w, h, R) => {
    g.fillStyle = '#e8e2d4'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#6a6660'; g.fillRect(4, 3, w - 8, 5);
    for (let c = 0; c < 4; c++) for (let y = 11; y < h - 3; y += 2) if (!(c < 2 && y < 27)) g.fillRect(4 + c * 14.5, y, 12 - R() * 3, 1);
    g.fillStyle = '#8a8478'; g.fillRect(4, 11, 27, 15);
    felt(g, w, h, R, 8, 0.3);
  }),
  mirror: () => canvasTex('mirror', 32, 64, (g, w, h) => {
    const m = g.createLinearGradient(0, 0, w, h); m.addColorStop(0, '#c8d4dc'); m.addColorStop(0.5, '#8a9aa6'); m.addColorStop(0.55, '#dfe7ec'); m.addColorStop(1, '#7a8894');
    g.fillStyle = m; g.fillRect(0, 0, w, h); g.fillStyle = '#c9302a'; for (const [x, y] of [[6, 14], [9, 16], [24, 50]]) { g.beginPath(); g.arc(x, y, 1.3, 0, 7); g.fill(); }   // bindis stuck on the mirror
  }),
};

// ---------- tiny builders (toon, shadows on) ----------
const matCache = new Map();
function M(color, map = null, extra = {}) {
  const k = color + (map ? map.uuid : '') + JSON.stringify(extra);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshToonMaterial({ color, map, gradientMap: TX.toonRamp(), ...extra }));
  return matCache.get(k);
}
function rep(t, x, y) { const c = t.clone(); c.needsUpdate = true; c.repeat.set(x, y); return c; }
function add(parent, geo, mat, x, y, z, ry = 0, rx = 0) {
  const m = new THREE.Mesh(geo, typeof mat === 'string' ? M(mat) : mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0);
  m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}
const B = (p, w, h, d, mat, x, y, z, ry = 0) => add(p, new THREE.BoxGeometry(w, h, d), mat, x, y, z, ry);
const P = (p, w, h, mat, x, y, z, ry = 0, rx = 0) => { const m = add(p, new THREE.PlaneGeometry(w, h), mat, x, y, z, ry, rx); m.castShadow = false; return m; };
const Cy = (p, r1, r2, h, mat, x, y, z, seg = 10) => add(p, new THREE.CylinderGeometry(r1, r2, h, seg), mat, x, y, z);
const Lathe = (p, pts, mat, x, y, z, seg = 12) => add(p, new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg), mat, x, y, z);
const room = (parent, x, y, z, ry = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g); return g; };

// ---------- furniture ----------
function almirah(p, x, z, ry) {
  const a = room(p, x, 0, z, ry);
  B(a, 0.9, 1.8, 0.5, '#7f8c92', 0, 0.9, 0);
  B(a, 0.86, 0.04, 0.48, '#6a767c', 0, 0.06, 0.01);
  P(a, 0.36, 1.2, M('#ffffff', DT.mirror()), 0.21, 1.0, 0.252);                                   // mirror on one door
  B(a, 0.01, 1.62, 0.01, '#4a5258', 0, 0.94, 0.252);
  for (const sx of [-0.05, 0.05]) B(a, 0.02, 0.16, 0.03, '#c9cdd0', sx, 1.0, 0.262);
  B(a, 0.07, 0.05, 0.01, '#d9a441', -0.2, 1.42, 0.255);                                            // the one sticker
  B(a, 0.62, 0.22, 0.42, '#5a3a5a', 0, 1.91, 0);                                                    // suitcase on top
  B(a, 0.12, 0.03, 0.04, '#2d2a2a', 0, 2.03, 0);
  return a;
}
function diwan(p, x, z, ry, sheet) {
  const d = room(p, x, 0, z, ry);
  B(d, 0.9, 0.3, 1.9, '#6e4a2e', 0, 0.15, 0);
  B(d, 0.86, 0.14, 1.86, M('#ffffff', rep(sheet, 2, 4)), 0, 0.37, 0);
  const bol = add(d, new THREE.CylinderGeometry(0.11, 0.11, 0.8, 10), M('#ffffff', rep(DT.blockPrint('#a8382c', '#f1e4c8', '#e8b41a'), 2, 1)), -0.32, 0.55, 0.1); bol.rotation.x = Math.PI / 2;
  B(d, 0.6, 0.12, 0.36, '#efe8da', 0, 0.5, -0.72);
  B(d, 0.7, 0.04, 0.55, M('#ffffff', DT.blockPrint('#2f5a6e', '#efe2c4', '#e8b41a')), 0.05, 0.46, 0.55).rotation.y = 0.12;   // folded dupatta
  return d;
}
function wallClock(p, x, y, z, ry) {
  const c = room(p, x, y, z, ry);
  const r = add(c, new THREE.CylinderGeometry(0.16, 0.16, 0.04, 16), '#5a3a22', 0, 0, 0); r.rotation.x = Math.PI / 2;
  const f = add(c, new THREE.CircleGeometry(0.135, 16), '#f4efe4', 0, 0, 0.021);
  B(c, 0.012, 0.08, 0.005, '#1f1712', 0, 0.035, 0.026); const m = B(c, 0.008, 0.11, 0.005, '#1f1712', 0.03, 0.02, 0.027); m.rotation.z = -0.9;
  return c;
}
function pegRail(p, x, y, z, ry, items) {
  const r = room(p, x, y, z, ry);
  B(r, 0.9, 0.06, 0.03, '#6e4a2e', 0, 0, 0);
  items.forEach(([c, map, w, h], i) => {
    const px = -0.3 + i * 0.3; B(r, 0.02, 0.02, 0.08, '#3a2a20', px, 0, 0.04);
    const cl = P(r, w, h, map ? M('#ffffff', map, { side: THREE.DoubleSide }) : M(c, null, { side: THREE.DoubleSide }), px, -h / 2, 0.07); cl.userData.cloth = 'indoor';
  });
  return r;
}
function framed(p, tex, w, h, x, y, z, ry, frame = '#5a3a22') {
  const f = room(p, x, y, z, ry);
  B(f, w + 0.04, h + 0.04, 0.02, frame, 0, 0, 0);
  P(f, w, h, M('#ffffff', tex), 0, 0, 0.011);
  return f;
}
function shoes(p, x, z, ry) {
  const s = room(p, x, 0, z, ry);
  for (const sx of [-0.07, 0.07]) { B(s, 0.09, 0.05, 0.25, '#efe8da', sx, 0.06, 0); B(s, 0.1, 0.02, 0.26, '#c9302a', sx, 0.035, 0); }
  for (const sx of [0.25, 0.36]) B(s, 0.09, 0.02, 0.24, '#3f5d6e', sx, 0.035, 0.1);                 // hawai chappals
  return s;
}
function matka(p, x, z) {
  const m = room(p, x, 0, z);
  for (let k = 0; k < 3; k++) { const l = Cy(m, 0.012, 0.012, 0.32, '#2d2a2a', Math.cos(k * 2.09) * 0.16, 0.16, Math.sin(k * 2.09) * 0.16, 5); }
  add(m, new THREE.TorusGeometry(0.16, 0.012, 4, 16), '#2d2a2a', 0, 0.32, 0, 0, Math.PI / 2);
  Lathe(m, [[0, 0], [0.1, 0], [0.2, 0.1], [0.21, 0.2], [0.14, 0.33], [0.08, 0.36], [0.09, 0.38], [0, 0.38]], '#a8573e', 0, 0.26, 0, 14);
  Cy(m, 0.205, 0.2, 0.05, '#7a3a2a', 0, 0.42, 0, 14);                                               // the damp band where it sweats
  Cy(m, 0.1, 0.1, 0.01, '#cfd3d8', 0, 0.65, 0, 12);
  Lathe(m, [[0, 0], [0.03, 0], [0.035, 0.09], [0, 0.09]], '#cfd3d8', 0.04, 0.655, 0.02, 10);           // steel tumbler on the lid
  return m;
}

// ---------- the rooms ----------
export function dressInteriors(parent, aaravRot) {
  // Rhea's terrace room (same frame as corners.js rhea(): floor top 0.1, window wall +z)
  {
    const g = room(parent, -16.2, 9.7, -8.6);
    P(g, 4.5, 3.7, M('#ffffff', rep(DT.terrazzo(), 4, 3.4)), 0, 0.102, 0, 0, -Math.PI / 2);
    diwan(g, -1.75, 0.0, 0, DT.blockPrint());
    framed(g, DT.poster('cinema'), 0.42, 0.58, -2.21, 1.62, -0.45, Math.PI / 2, '#2d2a2a');
    framed(g, DT.poster('cricket'), 0.36, 0.5, -2.21, 1.58, 0.35, Math.PI / 2, '#efe8da');
    almirah(g, -0.75, -1.56, 0);
    pegRail(g, 0.35, 1.7, -1.8, 0, [[0, DT.blockPrint('#e88a1a', '#7a1f2a', '#2f5a6e'), 0.22, 0.9], ['#3f6fb0', null, 0.28, 0.5], ['#efe8da', null, 0.22, 0.35]]);
    shoes(g, 1.0, -1.45, 0.2);
    wallClock(g, 1.4, 2.5, -1.8, 0);
    framed(g, DT.poster('calendar'), 0.32, 0.44, 2.21, 1.6, -1.0, -Math.PI / 2, '#efe8da');
    Lathe(g, [[0, 0], [0.035, 0], [0.035, 0.2], [0.015, 0.24], [0, 0.24]], '#cfd3d8', -1.25, 0.47, 0.75, 10);   // steel bottle by the bed
    // laptop and TV screens: Rhea's edit and the match, laid over the plain screens in corners.js
    const desk = room(g, 1.1, 0, 3.8 / 2 - 0.4), lap = room(desk, -0.3, 0.785, 0.02), scr = room(lap, 0, 0.02, 0.12); scr.rotation.x = -0.25;
    P(scr, 0.33, 0.21, new THREE.MeshBasicMaterial({ map: DT.laptop() }), 0, 0.12, -0.0095, Math.PI);
    const tv = room(g, 1.3, 2.0, 3.8 / 2 - 0.2);
    P(tv, 0.32, 0.25, new THREE.MeshBasicMaterial({ map: DT.cricketTV() }), -0.12, 0.2, -0.1625, Math.PI);
    B(tv, 0.46, 0.02, 0.36, M('#ffffff', DT.crochet()), -0.12, 0.37, 0);                                   // crochet cover on the TV
  }
  // Aarav's room (corners.js aarav(): floor top 0.06, window wall -z)
  {
    const g = room(parent, -26, 0.3, -26, aaravRot);
    P(g, 4.9, 4.3, M('#ffffff', rep(DT.redOxide(), 5, 4.4)), 0, 0.062, 0, 0, -Math.PI / 2);
    const gadda = room(g, -1.95, 0.06, -0.05, 0);
    B(gadda, 0.75, 0.08, 1.8, M('#ffffff', rep(DT.blockPrint('#efe2c4', '#2f5a6e', '#a8382c'), 2, 4)), 0, 0.04, 0);
    B(gadda, 0.5, 0.1, 0.3, '#efe8da', 0, 0.12, -0.7);
    B(gadda, 0.55, 0.12, 0.4, M('#ffffff', DT.durrie()), 0, 0.14, 0.62);                                  // folded razai
    matka(g, -0.45, 1.85);
    framed(g, DT.poster('calendar', 2), 0.34, 0.47, -2.385, 1.65, 0.35, Math.PI / 2, '#efe8da');
    wallClock(g, 2.38, 2.2, 0.25, -Math.PI / 2);
    pegRail(g, 2.385, 1.75, 0.95, -Math.PI / 2, [['#efe8da', null, 0.3, 0.75], [0, DT.blockPrint('#e8701a', '#8a2a24', '#f1e4c8'), 0.2, 0.7], ['#d9c49f', null, 0.25, 0.4]]);
    const books = room(g, 1.9, 0.48, 1.3);
    ['#7a2a24', '#2f5a6e', '#c9a35a', '#5a3a22'].forEach((c, i) => B(books, 0.22, 0.04, 0.16, c, (i % 2) * 0.02, 0.02 + i * 0.04, 0).rotation.y = i * 0.15);
  }
  // Vikram's verandah (corners.js vikram(): group at (4.5, 0, -9), slab top 6.3)
  {
    const g = room(parent, 4.5, 0, -9);
    P(g, 1.7, 1.1, M('#ffffff', DT.durrie()), -0.2, 6.312, 1.35, 0, -Math.PI / 2);
    const r = room(g, 1.45, 6.94, 3.42, 0.5);                                                // transistor radio on the table
    B(r, 0.22, 0.13, 0.07, '#7a2a24', 0, 0.065, 0); P(r, 0.1, 0.08, M('#d9c49f', DT.crochet()), -0.05, 0.068, 0.036);
    B(r, 0.03, 0.03, 0.01, '#c9cdd0', 0.07, 0.08, 0.036); Cy(r, 0.003, 0.003, 0.22, '#c9cdd0', 0.09, 0.24, 0, 4).rotation.z = -0.4;
    const np = room(g, 1.95, 6.925, 3.45, -0.4);                                              // the morning paper, folded
    B(np, 0.28, 0.012, 0.2, M('#ffffff', DT.newsprint()), 0, 0, 0);
  }
  // the lane: painted wall ads above the shops, film and cricket posters at the tapri corner.
  // Walls are found by a ray from the lane so the paint always sits on real plaster.
  const ray = new THREE.Raycaster(), walls = [];
  parent.updateMatrixWorld(true);
  parent.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.material && !o.material.transparent && o.material.fog !== false) walls.push(o); });
  const onWall = (obj, x, y, dz) => {
    ray.set(new THREE.Vector3(x, y, 0.6), new THREE.Vector3(0, 0, dz)); ray.far = 8;
    const hit = ray.intersectObjects(walls, false)[0]; if (!hit) { obj.removeFromParent(); return; }
    obj.position.set(x, y, hit.point.z - dz * 0.012); obj.rotation.y = dz > 0 ? Math.PI : 0;
  };
  onWall(framed(parent, DT.wallAd('chai'), 2.4, 1.2, 0, 0, 0, 0, '#e8dccb'), -24, 3.4, 1);
  onWall(framed(parent, DT.wallAd('cycle'), 2.2, 1.1, 0, 0, 0, 0, '#e8dccb'), 18, 3.45, -1);
  for (const [k, x] of [['cinema', 3.4], ['cricket', 4.0]]) { const f = framed(parent, DT.poster(k, 3), 0.44, 0.6, 0, 0, 0, 0, '#e8dccb'); onWall(f, x, 1.75, -1); f.rotation.z = (x - 3.7) * 0.08; }
}
