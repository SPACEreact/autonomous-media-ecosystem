// Kesarganj: procedural low-poly town, laid out from docs/world/world_bible.md.
// Units are meters. +x east, +z toward the default camera (south), +y up.
// The bazaar lane runs east-west along z = 0. Every landmark has a fixed position.
import * as THREE from 'three';
import * as TX from './textures.js?v=mx31b7me';
import { buildResidentialCore, buildCorners } from './corners.js?v=mx31b7me';

export const LANDMARKS = {
  tapri:       { pos: [0, 0, -3.2],   note: "Kabir's chai tapri, north side of bazaar lane" },
  balcony:     { pos: [4.5, 6.2, -5], note: "Vikram's 2nd floor balcony, overlooks the tapri" },
  rheaRoom:    { pos: [-15, 9.4, -7], note: "Rhea's terrace room, sees the clock tower" },
  clockTower:  { pos: [-15, 0, 12],   note: 'Clock tower chowk' },
  aaravHome:   { pos: [-26, 0, -26],  note: 'Aarav home, near the old Shiv mandir' },
  mandir:      { pos: [-22, 0, -40],  note: 'Old Shiv mandir above the ghat' },
  ghat:        { pos: [-8, 0, -40],   note: 'River ghat steps' },
  platform2:   { pos: [24, 0, -24],   note: 'Railway station, platform 2' },
};

// Seeded random so the town is identical on every render.
function rng(seed) { return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296); }
const R = rng(20261128);
const pick = (a) => a[Math.floor(R() * a.length)];

const WALLS = ['#e8c9a0', '#d9a77c', '#c98f72', '#e3b9a4', '#cfc29a', '#b9a58a', '#e6d3b3', '#d18c6a'];
const TRIM = ['#7c4a32', '#5d6b4a', '#3f5d6e', '#8a3b2f'];
const mats = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!mats.has(key)) mats.set(key, new THREE.MeshToonMaterial({ color, gradientMap: TX.toonRamp(), ...opts }));
  return mats.get(key);
}
function box(w, h, d, color, x, y, z, parent, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), color.isMaterial ? color : mat(color, opts));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
function cyl(rt, rb, h, color, x, y, z, parent, seg = 10, opts) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color, opts));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}

// Window lights are collected so time of day can switch them on at dusk.
export const windowLights = [];
const WIN_MATS = [null, null];
function windows(g, w, h, d, floors, faceZ) {
  const cols = Math.max(1, Math.floor(w / 2.2));
  for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
    const x = -w / 2 + (c + 0.5) * (w / cols);
    const y = 1.6 + f * 3.1;
    // two shared materials (lights on / off) instead of one per window, so the windows batch
    const on = R() < 0.7;
    WIN_MATS[on ? 1 : 0] ??= new THREE.MeshBasicMaterial({ color: '#2b2230' });
    const lit = WIN_MATS[on ? 1 : 0];
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.3), lit);
    win.position.set(x, y, faceZ * (d / 2 + 0.01)); if (faceZ < 0) win.rotation.y = Math.PI;
    g.add(win); windowLights.push({ mat: lit, on });
    const trim = pick(TRIM), fz = faceZ * (d / 2 + 0.04);
    box(1.1, 0.12, 0.25, trim, x, y - 0.72, faceZ * (d / 2 + 0.1), g);          // sill
    box(1.1, 0.1, 0.12, trim, x, y + 0.7, fz, g);                              // lintel
    for (const sx of [-0.5, 0.5]) box(0.08, 1.4, 0.08, trim, x + sx, y, fz, g); // frame
    for (let b = 1; b < 4; b++) box(0.025, 1.3, 0.03, '#2d2a2a', x - 0.45 + b * 0.225, y, fz + faceZ * 0.03, g); // grill
    if (R() < 0.5) for (const sx of [-1, 1]) {                                  // open shutters
      const sh = box(0.45, 1.3, 0.04, trim, x + sx * 0.78, y, fz + faceZ * 0.05, g); sh.rotation.y = sx * faceZ * 0.5;
    }
    if (f > 0 && R() < 0.28) {                                                  // small balcony
      box(1.6, 0.12, 0.7, '#cbb59a', x, y - 0.85, faceZ * (d / 2 + 0.35), g);
      for (let r = 0; r <= 8; r++) box(0.025, 0.7, 0.025, '#2d2a2a', x - 0.8 + r * 0.2, y - 0.45, faceZ * (d / 2 + 0.68), g);
      box(1.6, 0.04, 0.04, '#2d2a2a', x, y - 0.1, faceZ * (d / 2 + 0.68), g);
      if (R() < 0.6) bougainvillea(g, x + 0.6, y - 0.3, faceZ * (d / 2 + 0.6));
    }
  }
}

function building(parent, x, z, w, d, floors, { face = 1, tank = R() < 0.6, parapet = true } = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
  const h = floors * 3.1 + 0.4;
  const wall = pick(WALLS); box(w, h, d, TX.texMat('plaster', wall + (R() * 4 | 0), () => TX.plaster(wall, (R() * 1e6) | 0), w, h), 0, h / 2, 0, g);
  box(w + 0.3, 0.5, d + 0.3, '#8f6f5a', 0, 0.25, 0, g); // plinth
  windows(g, w, h, d, floors, face);
  if (parapet) for (const [pw, px, pz, rot] of [[w, 0, face * (d / 2 - 0.1), 0], [d, w / 2 - 0.1, 0, 1], [d, -w / 2 + 0.1, 0, 1]]) {
    const pm = box(pw, 0.7, 0.2, wall, px, h + 0.35, pz, g); if (rot) pm.rotation.y = Math.PI / 2;
  }
  shopfront(g, w, d, face);
  if (tank) {
    cyl(0.6, 0.6, 1.2, '#2a2a2e', w / 4, h + 1.1, 0, g, 12);
    for (const s of [-1, 1]) box(0.08, 0.6, 0.08, '#555', w / 4 + s * 0.4, h + 0.3, 0, g);
  }
  return { group: g, height: h };
}

function awning(parent, x, y, z, w, color) {
  const geo = new THREE.PlaneGeometry(w, 1.6, 6, 2);
  const m = new THREE.Mesh(geo, TX.texMat('stripe', color, () => TX.stripes(color, '#f1e4c8'), w, 3.1, { side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2 + 0.35; m.position.set(x, y, z); m.castShadow = true; parent.add(m);
}

// ---------- Kabir's tapri: the most detailed set ----------
export const steamEmitters = [];
export const practicalLights = [];
function lathe(pts, color, x, y, z, parent, seg = 14, opts) {
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg), mat(color, opts));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
function rope(parent, a, b) { return wire(parent, a, b, 0.02, '#b8925a', 0.012); }

function tapri(parent) {
  const g = new THREE.Group(); g.position.set(...LANDMARKS.tapri.pos); parent.add(g);
  const T = LANDMARKS.tapri.pos;
  const W = (x, y, z) => [T[0] + x, T[1] + y, T[2] + z];

  // weathered brick back wall + left corner return + chipped plaster patches + stove soot
  box(3.65, 2.6, 0.25, TX.texMat('brick', '', () => TX.brick(), 3.65, 2.6), 0, 1.3, -0.9, g);
  box(0.24, 2.6, 1.45, TX.texMat('brick', 'ret', () => TX.brick(17), 1.45, 2.6), -1.82, 1.3, -0.22, g);
  for (const [px, py, pw, ph] of [[-1.1, 1.95, 1.2, 0.95], [0.9, 0.72, 1.0, 0.8], [1.4, 2.2, 0.6, 0.5]]) {
    box(pw, ph, 0.04, TX.texMat('plaster', '#d9b48a', () => TX.plaster('#d9b48a', 33), pw, ph), px, py, -0.76, g);
  }
  for (const [bx, by] of [[-0.45, 1.85], [-0.42, 1.55], [0.35, 0.85], [-1.7, 1.1]]) {
    box(0.18, 0.08, 0.06, '#9c4c36', bx, by, -0.76, g);
  }
  box(0.55, 0.65, 0.02, '#3a2c24', -0.95, 1.65, -0.76, g); // soot smudge behind kerosene stove

  // hand-lashed segmented bamboo poles (verticals + round horizontal cross-poles + diagonal jute lashings)
  for (const [px, pz, lean] of [[-1.75, 1.25, 0.03], [1.75, 1.25, -0.04], [-1.75, -0.8, 0], [1.75, -0.8, 0]]) {
    const pole = cyl(0.055, 0.068, 2.8, '#c9a35a', px, 1.4, pz, g, 8); pole.rotation.z = lean;
    for (let k = 0; k < 5; k++) cyl(0.072, 0.072, 0.03, '#9e7a3e', px, 0.4 + k * 0.55, pz, g, 8);
    for (let k = 0; k < 3; k++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.014, 4, 10), mat('#b8925a'));
      t.rotation.x = Math.PI / 2; t.position.set(px, 2.5 + k * 0.048, pz); g.add(t);
    }
    const cross = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.013, 4, 10), mat('#9c7742'));
    cross.rotation.y = Math.PI / 4; cross.rotation.x = 0.5; cross.position.set(px, 2.55, pz); g.add(cross);
  }
  for (const bz of [1.25, -0.8]) {
    const hPole = cyl(0.048, 0.052, 3.72, '#c9a35a', 0, 2.55, bz, g, 8);
    hPole.rotation.z = Math.PI / 2;
    for (let k = -3; k <= 3; k++) {
      const node = cyl(0.06, 0.06, 0.028, '#9e7a3e', k * 0.52, 2.55, bz, g, 8);
      node.rotation.z = Math.PI / 2;
    }
  }
  for (const bx of [-1.75, 1.75]) {
    const sPole = cyl(0.042, 0.046, 2.25, '#c29b52', bx, 2.56, 0.22, g, 7);
    sPole.rotation.x = Math.PI / 2;
  }

  // blue tarpaulin with sag + scalloped hanging front valance + brass eyelets + guy ropes
  const tg = new THREE.PlaneGeometry(4.2, 2.8, 12, 8);
  const p = tg.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 2.1, v = p.getY(i) / 1.4; p.setZ(i, -0.2 * (1 - u * u) * (1 - v * v) + 0.03 * Math.sin(u * 9)); }
  tg.computeVertexNormals();
  const tarpMat = TX.texMat('tarp', '', () => TX.tarp(), 4, 3.1, { side: THREE.DoubleSide, emissive: '#1a2f5c', emissiveIntensity: 0.4 });
  const tarp = new THREE.Mesh(tg, tarpMat); tarp.userData.cloth = 'edges';
  tarp.rotation.x = -Math.PI / 2 + 0.12; tarp.position.set(0, 2.66, 0.22); tarp.castShadow = true; g.add(tarp);

  const valGeo = new THREE.PlaneGeometry(4.15, 0.19, 18, 2);
  const vp = valGeo.attributes.position;
  for (let i = 0; i < vp.count; i++) {
    const x = vp.getX(i), y = vp.getY(i);
    if (y < 0) vp.setY(i, y - 0.04 * Math.abs(Math.sin(x * 3.8)));
    vp.setZ(i, 0.025 * Math.sin(x * 4.5));
  }
  valGeo.computeVertexNormals();
  const val = new THREE.Mesh(valGeo, tarpMat);
  val.position.set(0, 2.41, 1.62); val.castShadow = true; g.add(val);
  for (const ex of [-1.95, 1.95]) {
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.007, 4, 10), mat('#c99a3a'));
    eye.position.set(ex, 2.44, 1.64); g.add(eye);
  }
  rope(parent, W(-2.05, 2.38, 1.62), W(-1.75, 2.5, 1.25));
  rope(parent, W(2.05, 2.38, 1.62), W(1.75, 2.5, 1.25));

  // aged timber plank counter on stepped red-brick plinth + bottom trim rail
  for (let i = 0; i < 5; i++) {
    box(0.36, 0.24, 0.74, TX.texMat('brick', 'plinth' + i, () => TX.brick(40 + i), 0.36, 0.24), -1.35 + i * 0.62, 0.12, 0.1, g);
  }
  for (let i = 0; i < 11; i++) {
    const pw = 0.21 + ((i % 3) - 1) * 0.008;
    const pz = 0.46 + ((i % 2) ? 0.006 : -0.004);
    box(pw, 0.8, 0.045, TX.texMat('wood', 'plank' + (i % 4), () => TX.wood('#8e5c35', 10 + i), pw, 0.8, { color: i % 3 === 0 ? '#e3bd96' : (i % 2 ? '#f0d2b0' : '#cfa67e') }), -1.45 + i * 0.25, 0.65, pz, g);
  }
  box(2.74, 0.06, 0.07, '#6b4528', -0.2, 0.26, 0.47, g);
  box(2.6, 0.8, 0.66, '#5a3a22', -0.2, 0.65, 0.1, g);
  box(2.84, 0.065, 0.84, TX.texMat('wood', 'top', () => TX.wood('#9b693e', 7), 2.84, 0.84, { color: '#f3d6b4' }), -0.2, 1.06, 0.12, g);

  // softly curved draped gamcha towel with fringe tabs on left edge
  const gam = TX.texMat('checks', '', () => TX.checks('#c43a32', '#f1e4c8'), 0.4, 0.6, { side: THREE.DoubleSide });
  const g1 = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.14), gam); g1.rotation.x = -Math.PI / 2; g1.position.set(-1.24, 1.096, 0.42); g.add(g1);
  const g2Geo = new THREE.PlaneGeometry(0.34, 0.5, 4, 6);
  const gp = g2Geo.attributes.position;
  for (let i = 0; i < gp.count; i++) { gp.setZ(i, 0.015 * Math.sin(gp.getX(i) * 18) + (gp.getY(i) < 0 ? 0.015 : 0)); }
  g2Geo.computeVertexNormals();
  const g2 = new THREE.Mesh(g2Geo, gam); g2.position.set(-1.24, 0.84, 0.5); g2.rotation.x = 0.05; g2.castShadow = true; g2.userData.cloth = 'top'; g.add(g2);
  for (let f = 0; f < 6; f++) box(0.018, 0.05, 0.01, '#f1e4c8', -1.38 + f * 0.055, 0.57, 0.51, g);

  // green kerosene stove (brass tank cap, pump knob, cast-iron grate) + glowing stove light + aluminum kettle
  box(0.42, 0.2, 0.36, '#527855', -0.95, 1.2, 0.0, g);
  for (const [lx, lz] of [[-0.17, -0.14], [0.17, -0.14], [-0.17, 0.14], [0.17, 0.14]]) box(0.04, 0.1, 0.04, '#364d39', -0.95 + lx, 1.07, lz, g);
  cyl(0.032, 0.032, 0.04, '#d1a243', -0.76, 1.22, 0.12, g, 8);
  cyl(0.014, 0.014, 0.08, '#c4963a', -0.72, 1.18, 0.02, g, 6).rotation.z = Math.PI / 2;
  const grate = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.016, 5, 12), mat('#2b2a2a'));
  grate.rotation.x = Math.PI / 2; grate.position.set(-0.95, 1.305, 0.0); g.add(grate);
  const flame = lathe([[0, 0], [0.06, 0.02], [0.04, 0.07], [0, 0.11]], '#ff9a3a', -0.95, 1.3, 0.0, g, 8, { emissive: '#ff7a1a', emissiveIntensity: 1.8 });
  flame.castShadow = false;
  const stoveLight = new THREE.PointLight('#ff7b24', 0.55, 2.4, 2.0); stoveLight.position.set(-0.95, 1.24, 0.24);   // off the kettle so it doesn't glow by day g.add(stoveLight);
  const kettle = lathe([[0, 0], [0.14, 0.01], [0.17, 0.08], [0.15, 0.17], [0.07, 0.22], [0.03, 0.25], [0, 0.25]], '#d0d4d8', -0.95, 1.32, 0.0, g, 16);
  const spout = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0.12, 0.08, 0), new THREE.Vector3(0.24, 0.1, 0), new THREE.Vector3(0.27, 0.22, 0)), 8, 0.018, 6), mat('#c0c4c8'));
  kettle.add(spout);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.012, 5, 14, Math.PI), mat('#2d2a2a')); handle.position.y = 0.24; kettle.add(handle);
  steamEmitters.length = 0;
  steamEmitters.push(new THREE.Vector3(T[0] - 0.68, 1.6, T[2]));

  // steel tray with nested glass stacks
  lathe([[0, 0], [0.26, 0], [0.28, 0.02], [0.27, 0.025]], '#c8ccd0', -0.35, 1.09, 0.12, g, 20);
  for (const [sx, sz, n] of [[-0.45, 0.06, 4], [-0.3, 0.05, 5], [-0.18, 0.12, 3], [-0.38, 0.2, 2], [-0.25, 0.22, 1]]) {
    for (let k = 0; k < n; k++) lathe([[0, 0], [0.032, 0], [0.04, 0.09], [0.038, 0.095]], '#dfe3e7', sx, 1.11 + k * 0.025, sz, g, 10);
  }

  // three glass jars: rusk, round biscuits, cookies
  const glass = { transparent: true, opacity: 0.18, depthWrite: false };
  const jars = [[-.71, '#d9953e'], [-.43, '#c98a3a'], [-.15, '#e3b464']];
  jars.forEach(([jx, fill], j) => {
    lathe([[0, 0], [0.13, 0], [0.14, 0.03], [0.14, 0.3], [0.11, 0.34], [0.1, 0.36]], '#e8f0f2', jx, 1.09, 0.02, g, 16, glass).castShadow = false;
    lathe([[0, 0], [0.115, 0], [0.115, 0.05], [0, 0.05]], '#b9bdc2', jx, 1.45, 0.02, g, 16);
    for (let k = 0; k < 14; k++) {
      const yy = 1.12 + Math.floor(k / 4) * 0.06, a = (k % 4) * 1.57 + j;
      const px = jx + Math.cos(a) * 0.06, pz = 0.02 + Math.sin(a) * 0.06;
      if (j === 0) { const b = box(0.1, 0.035, 0.05, fill, px, yy, pz, g); b.rotation.y = a; }
      else if (j === 1) { const c = cyl(0.045, 0.045, 0.018, fill, px, yy, pz, g, 10); c.rotation.x = 1.2; c.rotation.z = a; }
      else { const s = new THREE.Mesh(new THREE.SphereGeometry(0.035, 7, 5), mat(fill)); s.position.set(px, yy, pz); s.scale.y = 0.6; g.add(s); }
    }
  });

  // shelf on brackets with steel canisters and a brass lota
  box(1.5, 0.05, 0.26, '#7a5230', -0.6, 1.95, -0.7, g);
  for (const bx of [-1.2, 0.0]) box(0.04, 0.18, 0.2, '#2d2a2a', bx, 1.85, -0.72, g);
  for (let i = 0; i < 3; i++) lathe([[0, 0], [0.085, 0], [0.09, 0.2], [0.07, 0.22], [0.07, 0.25], [0, 0.25]], '#c4c8cc', -1.05 + i * 0.26, 1.975, -0.7, g, 12);
  lathe([[0, 0], [0.06, 0], [0.09, 0.07], [0.05, 0.13], [0.06, 0.16], [0, 0.16]], '#c99a3a', -0.2, 1.975, -0.7, g, 12);

  // rustic timber-framed chalk menu board hanging on twine
  box(0.86, 0.76, 0.045, '#6d4729', 1.05, 1.95, -0.62, g);
  box(0.74, 0.64, 0.055, TX.texMat('slate', '', () => TX.slate(), 0.74, 0.64), 1.05, 1.95, -0.6, g);
  for (const cx of [0.75, 1.35]) wire(parent, W(cx, 2.32, -0.61), W(cx + (cx < 1 ? 0.05 : -0.05), 2.54, -0.8), 0.0, '#8f6b43', 0.008);

  // hanging brass hurricane lantern with warm glowing globe + practical PointLight
  lathe([[0, 0], [0.075, 0], [0.08, 0.04], [0.06, 0.06], [0, 0.06]], '#9c6e2c', 0.4, 1.88, -0.35, g, 10);
  lathe([[0, 0], [0.05, 0], [0.065, 0.07], [0.045, 0.14], [0, 0.14]], '#ffca6b', 0.4, 1.94, -0.35, g, 10, { emissive: '#ffae42', emissiveIntensity: 1.4 });
  lathe([[0, 0], [0.07, 0], [0.04, 0.04], [0, 0.05]], '#7d5622', 0.4, 2.08, -0.35, g, 10);
  const lamp = new THREE.PointLight('#ffb35c', 0, 6.5, 1.5); lamp.position.set(0.4, 1.98, -0.32); g.add(lamp);
  practicalLights.push(lamp);
  wire(parent, W(0.4, 2.13, -0.35), W(0.4, 2.54, -0.8), 0.0, '#3a3a3a', 0.006);

  // listener bench (planks, angled legs, cross-stretcher) + terracotta kulhad basket + milk can
  for (let i = 0; i < 3; i++) box(1.74, 0.042, 0.13, TX.texMat('wood', 'bench' + i, () => TX.wood('#8e5c35', 22 + i), 1.74, 0.13, { color: '#f0cfa8' }), 2.35, 0.47, 1.28 + i * 0.14, g);
  for (const s of [-0.7, 0.7]) {
    box(0.07, 0.45, 0.07, '#6e4f33', 2.35 + s, 0.22, 1.3, g).rotation.z = s > 0 ? -0.06 : 0.06;
    box(0.07, 0.45, 0.07, '#6e4f33', 2.35 + s, 0.22, 1.54, g).rotation.z = s > 0 ? -0.06 : 0.06;
    box(0.05, 0.05, 0.28, '#5a3f28', 2.35 + s, 0.18, 1.42, g);
  }
  box(1.38, 0.045, 0.05, '#5a3f28', 2.35, 0.18, 1.42, g);
  lathe([[0, 0], [0.19, 0], [0.2, 0.05], [0.2, 0.42], [0.12, 0.52], [0.09, 0.6], [0.11, 0.62], [0, 0.62]], '#b4b9be', 1.0, 0, 0.25, g, 16);
  // small woven basket of fresh terracotta kulhad cups beside the milk can
  lathe([[0, 0], [0.15, 0], [0.19, 0.16], [0.18, 0.18]], '#9e7544', 1.05, 0, 0.56, g, 12);
  for (const [kx, kz] of [[-0.05, -0.04], [0.05, -0.04], [0, 0.05]]) {
    lathe([[0, 0], [0.026, 0], [0.036, 0.08]], '#c86c48', 1.05 + kx, 0.13, 0.56 + kz, g, 8);
  }

  // loose red-brick curb stones & fallen golden leaves in front of the stall
  for (const [bx, bz, ry] of [[-1.65, 1.65, 0.12], [-1.32, 1.72, -0.08], [1.18, 1.78, 0.25], [1.45, 1.84, -0.15]]) {
    box(0.22, 0.07, 0.11, '#a9513c', bx, 0.035, bz, g).rotation.y = ry;
  }
  for (const [lx, lz, ry] of [[-0.85, 1.55, 0.4], [-0.25, 1.88, 1.2], [0.65, 1.68, 0.8], [1.85, 1.9, 2.1], [2.85, 1.62, 0.2]]) {
    const leaf = box(0.06, 0.008, 0.035, '#d69c3e', lx, 0.015, lz, g);
    leaf.rotation.y = ry; leaf.castShadow = false;
  }
  return g;
}

// ---------- Vikram's balcony on the building beside the tapri ----------
// ---------- Rhea's terrace room ----------
export const fairyLights = [];
function rheaBuilding(parent) {
  const b = { group:new THREE.Group(), height:9.7 };
  b.group.position.set(-15,0,-7);
  parent.add(b.group);
  buildResidentialCore(b.group,'rhea',8,8,9.7,3,'#ccb495');
  windows(b.group,8,b.height,8,3,1);
  box(8,.48,.14,'#ccb495',0,b.height+.24,3.94,b.group);
  box(8,.48,.14,'#ccb495',0,b.height+.24,-3.94,b.group);
  const g = b.group;
  // kirana shop shutter and awning on ground floor
  box(2.35, 2.4, 0.1, '#6c7c86', -2.1, 1.2, 4.05, g);
  awning(parent, -15, 2.8, -2.6, 4, '#c9473a');
  // fairy lights along the parapet
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffd27a' }));
    m.position.set(-3.8 + i * 0.42, b.height + 0.75 + Math.sin(i * 0.8) * 0.06, 3.9); g.add(m); fairyLights.push(m);
  }
  return b;
}

// ---------- Clock tower ----------
export let clockHands = null;
function clockTower(parent) {
  const g = new THREE.Group(); g.position.set(...LANDMARKS.clockTower.pos); parent.add(g);
  box(4.5, 0.6, 4.5, '#b9a58a', 0, 0.3, 0, g);
  box(2.6, 12, 2.6, '#b2553d', 0, 6.6, 0, g);
  for (const y of [3, 6, 9]) box(2.8, 0.2, 2.8, '#e8d7bb', 0, y, 0, g);
  box(3.0, 2.6, 3.0, '#e8d7bb', 0, 13.9, 0, g);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#e8d7bb'));
  dome.position.set(0, 15.2, 0); dome.castShadow = true; g.add(dome);
  cyl(0.05, 0.05, 1.2, '#c9a35a', 0, 17.2, 0, g, 6);
  // clock faces on all four sides; hands are driven by the shot's time of day
  clockHands = [];
  for (let s = 0; s < 4; s++) {
    const face = new THREE.Group(); face.rotation.y = s * Math.PI / 2; g.add(face);
    const dial = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), new THREE.MeshLambertMaterial({ color: '#fbf3df' }));
    dial.position.set(0, 13.9, 1.52); face.add(dial);
    const hour = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.55), new THREE.MeshBasicMaterial({ color: '#1d1a18' }));
    const minute = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.85), new THREE.MeshBasicMaterial({ color: '#1d1a18' }));
    for (const h of [hour, minute]) { h.geometry.translate(0, h.geometry.parameters.height / 2, 0); h.position.set(0, 13.9, 1.54); face.add(h); }
    clockHands.push({ hour, minute });
  }
}

// ---------- Fill the bazaar with ordinary buildings ----------
function bazaar(parent) {
  const blocked = (x, side) => side < 0
    ? (x > -2.6 && x < 8.4) || (x > -19.6 && x < -10.4)
    : (x > -21 && x < -9);
  for (const side of [-1, 1]) {
    let x = -46;
    while (x < 46) {
      const w = 4 + R() * 3.2;
      const cx = x + w / 2;
      if (!blocked(cx, side) && !blocked(x + 0.2, side) && !blocked(x + w - 0.2, side)) {
        const d = 7 + R() * 2, floors = (side < 0 && cx > 8 && cx < 24) ? 1 + Math.floor(R() * 1.6) : 1 + Math.floor(R() * 3.2);
        building(parent, cx, side * (4.6 + d / 2) + (R() - 0.5) * 0.4, w - 0.15, d, floors, { face: -side });
      }
      x += w;
    }
  }
  for (let i = 0; i < 6; i++) awning(parent, -10 + i * 5.5, 2.6, -4.4, 3, pick(['#c9473a', '#2f8a7a', '#d9a441', '#7a4fa0']));
  // Aarav's neighbours (his own house is built in corners.js)
  for (const [x, z, w, f, face] of [[-18.5, -25.5, 6, 2, 1], [-26, -18.5, 8, 2, -1]]) building(parent, x, z, w, 6, f, { face, tank: f > 1 });
  // street lamps
  for (let i = 0; i < 6; i++) {
    const x = -20 + i * 8;
    cyl(0.06, 0.08, 4, '#2d2a2a', x, 2, 3.4, parent, 6);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd59a' }));
    bulb.position.set(x, 4.05, 3.4); parent.add(bulb);
    const l = new THREE.PointLight('#ffc274', 0, 10, 1.8); l.position.set(x, 3.9, 3.4); parent.add(l); practicalLights.push(l);
  }
  // trees
  for (const [x, z] of [[-35, -31], [8, -30], [-38, -20], [30, -14]]) {
    cyl(0.25, 0.35, 3.2, '#5b4330', x, 1.6, z, parent, 8);
    canopy(parent, x, 4.4, z, 2.4);
  }
}

export function buildTown(scene) {
  const town = new THREE.Group(); scene.add(town);
  const gm = TX.texMat('dirt', '', () => TX.dirt(), 240, 92);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 92), gm);
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, 4); ground.receiveShadow = true; town.add(ground);
  const lm = TX.texMat('dirt', 'lane', () => TX.dirt(44), 200, 7); lm.color.set('#f2dcc4');
  const lane = new THREE.Mesh(new THREE.PlaneGeometry(200, 7), lm);
  lane.rotation.x = -Math.PI / 2; lane.position.set(0, 0.01, 0); lane.receiveShadow = true; town.add(lane);
  tapri(town); rheaBuilding(town); clockTower(town); bazaar(town); streetLife(town); skyline(town); chowk(town); buildCorners(town);
  skyDome = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false }));
  skyDome.position.set(0, -20, -10); scene.add(skyDome);
  return town;
}

// Time of day drives sun angle, sky color, window lights and practical lights.
const skyMaps = {};
export function setTimeOfDay(scene, sun, hemi, hours) {
  const k = (hours - 6) / 12;                       // 0 at 6am, 1 at 6pm
  const elev = Math.sin(Math.PI * Math.min(Math.max(k, 0), 1));
  const az = Math.PI * (1 - k);                     // east to west
  // real elevation arc (about 62 deg at noon, a few degrees at golden hour))
  const flat = new THREE.Vector3(Math.cos(az) * 60, 0, 14 + Math.sin(az) * 10).normalize();
  const el = THREE.MathUtils.degToRad(Math.max(1.5, 62 * elev - 2.5));
  sun.position.copy(flat.multiplyScalar(Math.cos(el) * 90)).setY(Math.sin(el) * 90);
  const warm = 1 - elev;
  sun.color.setRGB(1, 0.9 - warm * 0.22, 0.78 - warm * 0.42);
  sun.intensity = 2.2 + elev * 1.2;
  const sky = new THREE.Color().setRGB(0.55 + warm * 0.4, 0.7 - warm * 0.15, 0.85 - warm * 0.35);
  const dusk0 = hours >= 16.5 || hours < 7;
  if (skyDome) {                                                    // two cached skies: re-timing never repaints a canvas
    const k = dusk0 ? 'dusk' : 'day';
    skyMaps[k] ??= dusk0 ? TX.sky('#4a6fae', '#b4b9c8', '#ffc98e') : TX.sky('#4f8fd8', '#b8d6ee', '#f1e4c8');   // golden hour keeps a blue zenith
    if (skyDome.material.map !== skyMaps[k]) { skyDome.material.map = skyMaps[k]; skyDome.material.needsUpdate = true; }
  }
  scene.background = sky; scene.fog = new THREE.Fog(dusk0 ? '#e7b9a4' : '#dfe6e6', 60, 260);
  hemi.color.set(dusk0 ? '#c7a6c8' : '#c9dcf2'); hemi.groundColor.set('#9a6040'); hemi.intensity = 0.75 + elev * 0.5;
  const dusk = hours >= 17.3 || hours < 6.3;
  for (const w of windowLights) w.mat.color.set(dusk && w.on ? '#ffe6a8' : '#2b2230');
  for (const l of practicalLights) l.intensity = dusk ? 4 : (hours >= 16.5 ? 1.5 : 0);
  for (const f of fairyLights) f.material.color.set(dusk || hours < 10 ? '#ffd27a' : '#8a7a5a');
  placeSunDisc(scene, sun, hours);
  if (clockHands) for (const { hour, minute } of clockHands) {
    hour.rotation.z = -((hours % 12) / 12) * Math.PI * 2;
    minute.rotation.z = -((hours % 1)) * Math.PI * 2;
  }
}

let skyDome = null, sunDisc = null;
function placeSunDisc(scene, sun, hours) {
  if (!sunDisc) {
    sunDisc = new THREE.Mesh(new THREE.CircleGeometry(9, 24), new THREE.MeshBasicMaterial({ color: '#ffe0a0', fog: false }));
    const halo = new THREE.Mesh(new THREE.CircleGeometry(16, 24), new THREE.MeshBasicMaterial({ color: '#ffc890', transparent: true, opacity: 0.35, fog: false, depthWrite: false }));
    halo.position.z = -0.5; sunDisc.add(halo); scene.add(sunDisc);
  }
  const d = sun.position.clone().normalize();
  sunDisc.position.copy(d.multiplyScalar(270)); sunDisc.lookAt(0, 0, 0);
  sunDisc.visible = hours >= 16.3 && hours <= 18.6;
}

function bougainvillea(parent, x, y, z) {
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18 + R() * 0.12, 0), mat(R() < 0.75 ? '#d44a8a' : '#4f7d3a'));
    b.position.set(x + (R() - 0.5) * 0.8, y - R() * 0.9, z + (R() - 0.5) * 0.2); b.castShadow = true; parent.add(b);
  }
}

// Ground floor shop: rolling shutter half up, blank colored signboard, goods out front.
function shopfront(g, w, d, face) {
  if (R() < 0.25) return;
  const fz = face * (d / 2 + 0.06);
  const sw = Math.min(w - 1, 3.2);
  box(sw, 1.1, 0.06, TX.texMat('shutter', '', () => TX.shutter(), sw, 1.1), 0, 2.15, fz, g);
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(sw, 1.6), new THREE.MeshBasicMaterial({ color: '#3a2418' }));
  inside.position.set(0, 0.8, fz); if (face < 0) inside.rotation.y = Math.PI; g.add(inside);
  box(sw + 0.4, 0.55, 0.08, pick(['#c9473a', '#2f8a7a', '#d9a441', '#3f5d6e', '#f1e4c8']), 0, 3.0, face * (d / 2 + 0.1), g);
  for (let i = 0; i < 3; i++) box(0.35 + R() * 0.3, 0.3 + R() * 0.3, 0.3, pick(['#d9a441', '#6f9a3a', '#c9473a', '#e9d6a8']), -sw / 2 + 0.5 + i * 0.9, 0.2, face * (d / 2 + 0.4), g);
}

// Sagging electric wires, laundry lines, potted plants: the clutter that makes it feel lived in.
function wire(parent, a, b, sag, color = '#1f1a1a', r = 0.018) {
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const k = i / 16;
    pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(Math.PI * k) * sag, a[2] + (b[2] - a[2]) * k));
  }
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, r, 4), mat(color));
  m.castShadow = true; parent.add(m); return pts;
}

function streetLife(parent) {
  for (let i = 0; i < 9; i++) {
    const x = -26 + i * 6.5, y = 6 + R() * 2.5;
    wire(parent, [x, y, -4.2], [x + 2 + R() * 3, y - 0.5 + R(), 5.2], 0.9 + R() * 0.6);
    wire(parent, [x, y + 0.4, -4.2], [x + 6.5, y + 0.2, -4.2], 0.5);
  }
  for (let i = 0; i < 6; i++) {                                    // electric poles
    const x = -22 + i * 9; cyl(0.09, 0.11, 8.5, '#5a5552', x, 4.25, 4.4, parent, 6);
    box(1.2, 0.08, 0.08, '#5a5552', x, 8.2, 4.4, parent);
  }
  const laundry = ['#c9473a', '#f1e4c8', '#3f6fb0', '#d9a441', '#7a4fa0', '#ffffff', '#2f8a7a'];
  for (const [x, y, z, len] of [[-12, 9.9, -2.7, 4], [9, 6.6, -4.3, 3.5], [-3, 3.6, 5.3, 3], [15, 6.8, 5.3, 4]]) {
    const pts = wire(parent, [x, y, z], [x + len, y, z], 0.25, '#e6e0d0', 0.008);
    for (let k = 2; k < 15; k += 2 + (R() * 2 | 0)) {
      const cl = new THREE.Mesh(new THREE.PlaneGeometry(0.3 + R() * 0.25, 0.4 + R() * 0.3), mat(pick(laundry), { side: THREE.DoubleSide })); cl.userData.cloth = 'top';
      cl.position.copy(pts[k]); cl.position.y -= 0.25; cl.castShadow = true; parent.add(cl);
    }
  }
  for (let i = 0; i < 14; i++) {                                    // potted plants along the lane edge
    const x = -24 + R() * 48, z = R() < 0.5 ? -4.3 : 5.4;
    cyl(0.16, 0.12, 0.3, '#b4643a', x, 0.15, z, parent, 8);
    const p = new THREE.Mesh(new THREE.IcosahedronGeometry(0.25, 0), mat(R() < 0.3 ? '#d44a8a' : '#5f8a3a'));
    p.position.set(x, 0.45, z); p.castShadow = true; parent.add(p);
  }
}

// Neem-like canopy: clusters of faceted blobs in three greens, catching the sun.
function canopy(parent, x, y, z, r) {
  const greens = ['#3f6428', '#557a30', '#6a8a38', '#2f5022'];
  for (let i = 0; i < 16; i++) {
    const a = R() * Math.PI * 2, rr = R() * r * 0.8;
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r * (0.35 + R() * 0.3), 1), mat(pick(greens)));
    b.position.set(x + Math.cos(a) * rr, y + (R() - 0.3) * r * 0.7, z + Math.sin(a) * rr);
    b.castShadow = true; b.receiveShadow = true; parent.add(b);
  }
  for (let i = 0; i < 4; i++) {                       // branches
    const br = cyl(0.06, 0.12, r, '#5b4330', x, y - 0.6, z, parent, 5);
    br.rotation.z = (R() - 0.5) * 1.4; br.rotation.x = (R() - 0.5) * 1.0;
  }
}

// Low-detail rooftops filling every horizon so no shot looks into a void.
function skyline(parent) {
  for (let ring = 0; ring < 2; ring++) {
    const rad = 34 + ring * 16;
    for (let a = 0; a < Math.PI * 2; a += 0.09 + R() * 0.05) {
      const x = Math.cos(a) * rad, z = -8 + Math.sin(a) * rad * 0.8;
      if (z < -30) continue;                                  // keep the river view open
      if (x > -40 && x < -12 && z < -16) continue;            // Aarav's lane and the mandir sightline
      if (x > 6 && x < 44 && z < -14) continue;              // platform 2 and the tracks
      const w = 5 + R() * 5, h = (x > 12 && z > -26 && z < 12 ? 0.45 : 1) * (4 + R() * (ring ? 12 : 9));   // low to the west so the balcony sees the sunset
      const wall = pick(WALLS), tint = R() * 4 | 0, tank = R() < 0.5, tree = R() < 0.25;
      if (x > 6 && z < -10 && z > -32) continue;              // the line runs on east past the platform (draws kept so the rest stays put)
      const b = box(w, h, 6, TX.texMat('plaster', wall + tint, () => TX.plaster(wall, 9), w, h), x, h / 2, z, parent);
      b.rotation.y = -a + Math.PI / 2;
      if (tank) cyl(0.6, 0.6, 1.2, '#2a2a2e', x, h + 0.6, z, parent, 8);
      if (tree) canopy(parent, x + 3, h * 0.6, z + 2, 2.2);
    }
  }
}

// Buildings framing the clock tower chowk so the square reads as a square.
function chowk(parent) {
  const [cx, , cz] = LANDMARKS.clockTower.pos;
  for (const [dx, dz, w, face] of [[-9, 0, 6, 0], [9, 0, 6, 0], [0, 9, 14, -1], [-6, 9, 5, -1], [6, 9, 5, -1]]) {
    if (face === 0) { const b = building(parent, cx + dx, cz + dz, 7, w, 2, { face: 1 }); b.group.rotation.y = dx < 0 ? Math.PI / 2 : -Math.PI / 2; }
    else building(parent, cx + dx, cz + dz, w, 7, 2 + (R() * 2 | 0), { face });
  }
  const plinth = box(9, 0.3, 9, TX.texMat('stone', 'chowk', () => TX.stone('#d9c4a2', 61), 18, 18), cx, 0.15, cz, parent);
  plinth.receiveShadow = true;
}

export { mat, box, cyl, lathe, wire, rope, canopy, windows, building };
