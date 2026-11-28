// The line and the local. Platform 2 is a terminus: the track runs from a buffer
// stop just west of the platform out east across the plain to the horizon, with
// overhead wires on lattice masts. A three-coach electric local (cab at each end)
// comes in on a timetable read off the town clock, waits, and goes back out.
// Everything moves as a function of the game hour, so scrubbing time is safe.
import * as THREE from 'three';

export const LINE = { z: -19.8, rail: 0.45, west: -6, east: 780, stop: 4 };
// arrivals (game hours); each train runs in for APP h, waits DWELL h, leaves over DEP h
export const ARRIVALS = [6.2, 8.5, 11.0, 13.4, 16.1, 18.4, 21.0];
const APP = 0.9, DWELL = 0.4, DEP = 0.9, RUN = 720;

const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, ...extra });

// ---------------- the line out east (static: merged and collided with the town) ----------------
export function buildLine(parent) {
  const g = new THREE.Group(); g.name = 'line'; parent.add(g);
  const x0 = 54, x1 = LINE.east, len = x1 - x0, cx = (x0 + x1) / 2, z = LINE.z;
  const mk = (geo, mat, x, y, zz, p = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, zz); m.receiveShadow = true; p.add(m); return m; };
  mk(new THREE.BoxGeometry(len, 0.8, 4.2), toon('#6f6660'), cx, -0.15, z);                       // embankment and ballast
  for (const dz of [-0.75, 0.75]) mk(new THREE.BoxGeometry(len, 0.12, 0.08), toon('#8a8a8a'), cx, 0.39, z + dz);
  // sleepers, every 0.66 m
  const n = Math.floor(len / 0.66), sl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.1, 2.4), toon('#5b4330'), n), m4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { m4.makeTranslation(x0 + 0.33 + i * 0.66, 0.28, z); sl.setMatrixAt(i, m4); }
  sl.receiveShadow = true; g.add(sl);
  // overhead wires: masts on the north side (the platform is south) every 45 m (through the station too), contact and catenary wire
  const mastX = []; for (let x = LINE.west + 6; x < x1; x += 45) mastX.push(x);
  const pole = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 6.4, 0.28), toon('#4c5450'), mastX.length);
  const arm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.1, 3.4), toon('#4c5450'), mastX.length * 2);
  mastX.forEach((x, i) => {
    m4.makeTranslation(x, 3.0, z + 2.9); pole.setMatrixAt(i, m4);
    m4.makeTranslation(x, 5.9, z + 1.3); arm.setMatrixAt(i * 2, m4);
    m4.makeTranslation(x, 5.3, z + 1.3); arm.setMatrixAt(i * 2 + 1, m4);
  });
  pole.castShadow = true; g.add(pole, arm);
  const wireM = toon('#2a2a2a'), wl = x1 - LINE.west, wc = (x1 + LINE.west) / 2;
  mk(new THREE.BoxGeometry(wl, 0.03, 0.03), wireM, wc, 5.25, z).userData.thin = true;          // contact wire
  mk(new THREE.BoxGeometry(wl, 0.03, 0.03), wireM, wc, 6.0, z).userData.thin = true;           // catenary
  // buffer stop at the west end: a red and white beam on a frame, with a red lamp
  const bs = new THREE.Group(); bs.position.set(LINE.west + 0.4, 0, z); g.add(bs);
  mk(new THREE.BoxGeometry(0.6, 0.9, 2.6), toon('#4a3a32'), 0, 0.6, 0, bs);
  mk(new THREE.BoxGeometry(0.35, 0.45, 3.0), toon('#c9302a'), 0.3, 1.2, 0, bs);
  for (const dz of [-0.8, 0, 0.8]) mk(new THREE.BoxGeometry(0.36, 0.46, 0.3), toon('#efe6d6'), 0.3, 1.2, dz, bs);
  const lamp = mk(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff3a2a' }), 0.2, 1.75, 0, bs);
  // steps up to platform 2 at its west end (the platform top is 1 m)
  for (let k = 0; k < 4; k++) mk(new THREE.BoxGeometry(0.6, 0.25 * (k + 1), 4.2), toon(k % 2 ? '#b9a383' : '#c9b596'), 6.5 + k * 0.6, 0.125 * (k + 1), -24);
  // home signal out on the plain
  const sg = new THREE.Group(); sg.position.set(150, 0, z - 2.6); g.add(sg);
  mk(new THREE.CylinderGeometry(0.08, 0.1, 6, 6), toon('#3a3a3a'), 0, 3, 0, sg);
  const arm2 = mk(new THREE.BoxGeometry(1.1, 0.2, 0.05), toon('#c9302a'), 0.55, 5.3, 0.1, sg); arm2.rotation.z = -0.5;
  return { group: g, lamp };
}

// ---------------- the train ----------------
function coach(len, cab0, cab1, pantograph, mats) {
  const g = new THREE.Group();
  const B = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  B(len, 0.75, 3.1, mats.maroon, 0, 1.52, 0);                         // lower band
  B(len, 0.08, 3.12, mats.yellow, 0, 1.93, 0);
  B(len, 1.95, 3.1, mats.cream, 0, 2.95, 0);                          // body
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, len, 18, 1, false, -Math.PI / 2, Math.PI), mats.roof);
  roof.rotation.z = Math.PI / 2; roof.scale.set(1, 1, 0.3); roof.position.y = 3.92; roof.castShadow = true; g.add(roof);
  B(len - 3, 0.55, 2.5, mats.dark, 0, 0.95, 0);                       // underframe and boxes
  for (const bx of [-len / 2 + 2.6, len / 2 - 2.6]) {                 // bogies with wheels
    B(2.8, 0.45, 2.5, mats.dark, bx, 0.82, 0);
    for (const wx of [-0.9, 0.9]) for (const wz of [-0.75, 0.75]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.14, 14), mats.steel); w.rotation.x = Math.PI / 2; w.position.set(bx + wx, 0.9, wz); g.add(w); }
  }
  // windows and doors down both sides
  const nw = Math.floor((len - 4) / 1.45);
  for (const side of [-1, 1]) {
    for (let i = 0; i < nw; i++) {
      const x = -len / 2 + 2.2 + i * 1.45; if (Math.abs(x - (-len / 2 + 3.2)) < 0.9 || Math.abs(x) < 0.9 || Math.abs(x - (len / 2 - 3.2)) < 0.9) continue;
      B(0.95, 0.8, 0.04, mats.glass, x, 2.85, side * 1.57);
      B(0.95, 0.05, 0.05, mats.steel, x, 2.62, side * 1.58);           // window bars, one rail
      B(0.95, 0.05, 0.05, mats.steel, x, 3.0, side * 1.58);
    }
    for (const dx of [-len / 2 + 3.2, 0, len / 2 - 3.2]) { B(1.3, 2.3, 0.04, mats.door, dx, 2.3, side * 1.57); B(0.05, 1.2, 0.05, mats.steel, dx - 0.5, 2.4, side * 1.6); B(0.05, 1.2, 0.05, mats.steel, dx + 0.5, 2.4, side * 1.6); }
  }
  // cab ends: a sloped nose with a windscreen, headlight, marker lights and a yellow warning panel
  for (const [on, dir] of [[cab0, -1], [cab1, 1]]) {
    if (!on) { B(0.3, 2.4, 2.0, mats.dark, dir * (len / 2 + 0.15), 2.3, 0); continue; }
    const ex = dir * len / 2;
    const nose = B(0.9, 2.5, 3.05, mats.cream, ex + dir * 0.4, 2.85, 0); nose.scale.set(1, 1, 1);
    B(0.95, 0.75, 3.07, mats.maroon, ex + dir * 0.42, 1.52, 0);
    B(0.97, 0.7, 2.0, mats.yellow, ex + dir * 0.45, 1.75, 0);
    const ws = B(0.06, 1.0, 2.6, mats.screen, ex + dir * 0.87, 3.15, 0); ws.rotation.z = dir * 0.12;
    const hl = new THREE.Mesh(new THREE.CircleGeometry(0.22, 14), mats.head); hl.position.set(ex + dir * 0.88, 3.95, 0); hl.rotation.y = dir * Math.PI / 2; g.add(hl);
    for (const mz of [-1.1, 1.1]) { const ml = new THREE.Mesh(new THREE.CircleGeometry(0.1, 10), mats.marker); ml.position.set(ex + dir * 0.9, 1.4, mz); ml.rotation.y = dir * Math.PI / 2; g.add(ml); }
    B(0.5, 0.35, 2.2, mats.dark, ex + dir * 0.75, 0.85, 0);           // cow catcher
  }
  if (pantograph) {                                                   // a diamond pantograph reaching for the wire
    const p = new THREE.Group(); p.position.set(-len / 4, 4.2, 0); g.add(p);
    for (const [a, y] of [[0.75, 0.38], [-0.75, 1.0]]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.0, 0.06), mats.steel); r.position.set(0, y, 0); r.rotation.z = a; p.add(r); }
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 1.6), mats.steel); shoe.position.set(0, 1.03, 0); p.add(shoe);
  }
  return g;
}

export function makeTrain(scene, sounds) {
  const mats = {
    cream: toon('#ebe2cc'), maroon: toon('#7a2a26'), yellow: toon('#e2b23a'), roof: toon('#8c8f92'), dark: toon('#2c2b2a'), steel: toon('#6a6e72'),
    door: toon('#6a2420'), glass: toon('#22303a', { emissive: '#000000' }), screen: toon('#33475a', { transparent: true, opacity: 0.22, depthWrite: false }),
    head: new THREE.MeshBasicMaterial({ color: '#fff4d8' }), marker: new THREE.MeshBasicMaterial({ color: '#ff4a3a' }),
  };
  const LEN = 19.5, GAP = 0.6, N = 3;
  const g = new THREE.Group(); g.name = 'train'; g.userData.keep = true; scene.add(g);
  for (let i = 0; i < N; i++) { const c = coach(LEN, i === 0, i === N - 1, i === 1, mats); c.position.x = LEN / 2 + 0.9 + i * (LEN + GAP); g.add(c); }
  g.position.set(1e4, 0, LINE.z); g.visible = false;
  const length = N * (LEN + GAP) + 1.8;
  const head = new THREE.PointLight('#fff0d0', 0, 40, 1.5); head.position.set(-2, 3.6, 0); g.add(head);
  const tail = new THREE.PointLight('#ffd9a0', 0, 18, 1.8); tail.position.set(length / 2, 2.8, 0); g.add(tail);   // the cabin glow

  // where is the train at game hour h? x of the west nose, phase, and which run
  function where(h) {
    for (let k = 0; k < ARRIVALS.length; k++) {
      const a = ARRIVALS[k], t0 = a - APP, t2 = a + DWELL, t3 = t2 + DEP;
      if (h >= t0 && h < a) { const u = (h - t0) / APP; return { x: LINE.stop + RUN * (1 - u) ** 2, phase: 'arriving', u, k }; }
      if (h >= a && h < t2) return { x: LINE.stop, phase: 'dwell', u: (h - a) / DWELL, k };
      if (h >= t2 && h < t3) { const u = (h - t2) / DEP; return { x: LINE.stop + RUN * u * u, phase: 'leaving', u, k }; }
    }
    return { x: 1e4, phase: 'away', u: 0, k: -1 };
  }
  function nextArrival(h) { for (const a of ARRIVALS) if (a - APP > h + 0.01) return a; return ARRIVALS[0] + 24; }

  let rumble = null, lastX = 1e4, horned = new Set(), last = null;
  const front = new THREE.Vector3();
  return {
    group: g, length, where, nextArrival, ARRIVALS,
    get state() { return last; },
    // the driver's seat in the leading (west) cab, in world space
    cab(out = new THREE.Vector3()) { return out.set(g.position.x + 0.5, 1.3, LINE.z + 0.55); },
    update(dt, hours, night) {
      const s = where(hours); last = s;
      g.visible = s.x < LINE.east + 40;
      g.position.x = s.x;
      const v = dt > 0 ? Math.abs(s.x - lastX) / dt : 0; lastX = s.x;
      mats.glass.emissive.set(night > 0.3 ? '#4a3a1a' : '#000000');
      head.intensity = g.visible ? (0.4 + night * 7) : 0; tail.intensity = g.visible ? night * 3 : 0;
      // horns: far out on the plain, then again as it runs into the platform, and once as it leaves
      if (sounds && g.visible) {
        rumble ??= sounds.follower(16);
        const key = (tag) => `${s.k}:${tag}`;
        const horn = (tag) => { if (!horned.has(key(tag))) { horned.add(key(tag)); sounds.oneShot('station_horn', front.set(s.x, 3.5, LINE.z), 1.1, 40); } };
        if (s.phase === 'arriving' && s.x < 420) horn('far');
        if (s.phase === 'arriving' && s.x < 90) horn('near');
        if (s.phase === 'leaving' && s.u > 0.01) horn('out');
        rumble?.set(front.set(s.x + length * 0.4, 1.5, LINE.z), s.phase === 'dwell' ? 0.05 : Math.min(0.9, 0.15 + v / 25), v);
      } else rumble?.set(front.set(1e4, 0, 0), 0, 0);
      if (horned.size > 40) horned.clear();
    },
  };
}
