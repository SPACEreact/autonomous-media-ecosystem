// Across the river: a great dark bust of Shiva as the first yogi (eyes closed,
// matted locks piled high, crescent moon, third eye, ash tilak, a serpent, a
// rudraksha mala), on a stepped stone plinth facing the town. At its foot, a
// secret grove: a dhuni fire, tridents and damrus, a bell frame, flags, a banyan.
// The only way over is an old stone causeway east of the ghat, half awash.
// Original design built from sculpted primitives.
import * as THREE from 'three';

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const gauss = (x, y, sx, sy) => Math.exp(-((x / sx) ** 2 + (y / sy) ** 2));

export const SHRINE = { pos: [14, 0, -128], causeway: { x: 14, z0: -43.2, z1: -85.3 } };

function toon(color, extra = {}) { return new THREE.MeshToonMaterial({ color, ...extra }); }

// a head sculpted from one sphere: jaw, cheeks, brow, nose, closed eyes, lips, chin
function sculptHead(r) {
  const geo = new THREE.SphereGeometry(1, 48, 36), p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let { x, y, z } = v;
    y *= 1.22; z *= 0.98;
    x *= 1 - 0.3 * ss(0.1, -1.1, y);                       // jaw narrows
    x *= 1 - 0.08 * ss(0.5, 1.2, y);                       // crown
    if (z > 0) {
      const f = ss(0.0, 0.6, z);
      z -= 0.14 * f * ss(0.6, 0.0, Math.abs(x));           // a flatter face plane
      z += 0.3 * gauss(x, y + 0.12, 0.13, 0.3) * f;        // nose
      z += 0.06 * gauss(x, y + 0.36, 0.1, 0.06) * f;       // nose tip and nostrils
      z += 0.09 * gauss(Math.abs(x) < 0.6 ? 0 : 1, y - 0.24, 0.5, 0.07) * f;   // brow ridge
      z -= 0.08 * gauss(Math.abs(x) - 0.32, y - 0.08, 0.15, 0.08) * f;         // eye sockets
      z += 0.03 * gauss(Math.abs(x) - 0.32, y - 0.06, 0.14, 0.035) * f;        // closed lids
      z += 0.08 * gauss(x, y + 0.56, 0.24, 0.07) * f;      // lips
      z -= 0.035 * gauss(x, y + 0.6, 0.22, 0.015) * f;     // the line between the lips
      z += 0.07 * gauss(x, y + 0.88, 0.22, 0.12) * f;      // chin
      z += 0.05 * gauss(Math.abs(x) - 0.48, y + 0.18, 0.16, 0.2) * f;          // cheekbones
    }
    p.setXYZ(i, x * r, y * r, z * r);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildShrine(parent) {
  const root = new THREE.Group(); root.position.set(...SHRINE.pos); parent.add(root);
  const stone = toon('#8f8576'), stoneD = toon('#6f665a');
  const bronze = new THREE.MeshStandardMaterial({ color: '#57545e', roughness: 0.62, metalness: 0.12 });   // dark weathered steel, smooth-shaded so the face reads
  const ash = toon('#e8e2d6'), kum = toon('#b8201a', { emissive: '#3a0805' });
  const add = (geo, mat, x, y, z, parent = root) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };

  // ground of the grove (walkable), plinth steps
  add(new THREE.BoxGeometry(64, 0.6, 52), toon('#7a6a52'), 0, -0.3, 4);
  for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(38 - i * 5, 0.9, 22 - i * 3), i % 2 ? stoneD : stone, 0, 0.45 + i * 0.9, -6);

  // the bust: ~40 m from plinth to the top of the locks (B is scaled 1.32)
  const B = new THREE.Group(); B.position.set(0, 3.6, -6); B.scale.setScalar(1.32); root.add(B);
  const chest = add(new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), bronze, 0, 0, 0, B); chest.scale.set(13, 9.5, 6.5);
  const chestZ = (x, y) => 6.5 * Math.sqrt(Math.max(0, 1 - (x / 13) ** 2 - (y / 9.5) ** 2));
  add(new THREE.CylinderGeometry(3.0, 3.6, 7, 18), bronze, 0, 12, -0.4, B);                         // neck
  const HY = 21, HR = 5.6, headGeo = sculptHead(HR);
  add(headGeo, bronze, 0, HY, 0.2, B);
  // the front of the sculpted face at (x, y) in head space, for things laid on the skin
  const hp = headGeo.attributes.position;
  const faceZ = (x, y) => { let best = -1e9, bd = 1e9; for (let i = 0; i < hp.count; i++) { const z = hp.getZ(i); if (z <= 0) continue; const d = (hp.getX(i) - x) ** 2 + (hp.getY(i) - y) ** 2; if (d < bd) { bd = d; best = z; } } return best; };
  for (const sx of [-1, 1]) {                                                                         // ears, heavy round earrings
    const ear = add(new THREE.SphereGeometry(1, 16, 12), bronze, sx * 5.0, HY - 0.4, -0.6, B); ear.scale.set(0.55, 1.6, 0.9);
    const ring = add(new THREE.TorusGeometry(1.25, 0.34, 10, 24), bronze, sx * 5.2, HY - 3.2, -0.3, B); ring.rotation.y = Math.PI / 2;
  }
  // matted locks: a high bun of coils, ropes falling to the shoulders
  const J = new THREE.Group(); J.position.set(0, HY + 5.2, -0.8); B.add(J);
  for (let i = 0; i < 7; i++) { const t = add(new THREE.TorusGeometry(3.6 - i * 0.42, 1.0 - i * 0.06, 8, 18), bronze, 0, i * 1.05, -0.2 * i, J); t.rotation.x = Math.PI / 2 + (i % 2 ? 0.12 : -0.1); }
  add(new THREE.SphereGeometry(1.6, 12, 8), bronze, 0, 7.6, -1.2, J);
  for (let k = 0; k < 24; k++) {
    const a = Math.PI * (0.12 + 0.76 * (k / 23)), side = k % 2 ? 1 : -1, sx = Math.cos(a) * side;
    const pts = [new THREE.Vector3(sx * 4.4, HY + 4, -2.6 - Math.sin(a) * 1.5), new THREE.Vector3(sx * 5.9, HY - 2, -3.4), new THREE.Vector3(sx * (7 + (k % 3)), HY - 9, -3.0 + (k % 4) * 0.4), new THREE.Vector3(sx * (8.4 + (k % 4) * 0.8), 2.5, -1.6 + (k % 5) * 0.5)];
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.5 + (k % 3) * 0.08, 5), bronze, 0, 0, 0, B);
  }
  // crescent moon tucked into the locks
  const moon = add(new THREE.TorusGeometry(1.7, 0.42, 8, 16, Math.PI * 1.15), toon('#efe8d8', { emissive: '#6a6458', emissiveIntensity: 0.6 }), -3.4, HY + 7.6, 1.4, B); moon.rotation.set(0.3, 0.4, 2.2);
  // tripundra: three lines of ash across the forehead, laid on the skin, with the third eye at the centre
  for (let k = 0; k < 3; k++) {
    const y = 1.95 + k * 0.5, pts = [];
    for (let i = 0; i <= 16; i++) { const x = -3.1 + i / 16 * 6.2, yy = y + 0.12 * (1 - (x / 3.1) ** 2); pts.push(new THREE.Vector3(x, yy, faceZ(x, yy) + 0.06)); }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.12, 5), ash, 0, HY, 0.2, B).castShadow = false;
  }
  const eye3 = add(new THREE.SphereGeometry(0.42, 12, 10), kum, 0, HY + 2.45, 0.2 + faceZ(0, 2.45) + 0.05, B); eye3.scale.set(0.55, 1.35, 0.35);
  // the serpent round the neck, hood raised beside the head over the right shoulder
  const coil = add(new THREE.TorusGeometry(3.9, 0.6, 8, 24), bronze, 0, 11.4, -0.2, B); coil.rotation.x = Math.PI / 2 - 0.12;
  const neckS = new THREE.CatmullRomCurve3([new THREE.Vector3(3.8, 11.6, 1.4), new THREE.Vector3(6.0, 14.5, 1.8), new THREE.Vector3(7.4, 18.5, 1.3), new THREE.Vector3(7.6, 21.0, 1.6)]);
  add(new THREE.TubeGeometry(neckS, 14, 0.75, 7), bronze, 0, 0, 0, B);
  const hood = add(new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), bronze, 7.5, 21.4, 1.4, B); hood.scale.set(2.5, 2.9, 1.0); hood.rotation.x = Math.PI / 2 - 0.25;
  const shead = add(new THREE.SphereGeometry(1, 14, 10), bronze, 7.5, 21.9, 2.9, B); shead.scale.set(0.75, 0.55, 1.05);
  // rudraksha mala across the chest, resting on it
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.34, 8, 6), toon('#4a2a1a'), 72), m4 = new THREE.Matrix4();
  for (let i = 0; i < 72; i++) { const a = (i / 71 - 0.5) * 2.5, x = Math.sin(a) * 5.6, y = 8.6 - Math.cos(a) * 3.6; m4.makeTranslation(x, y, chestZ(x, y) + 0.22); beads.setMatrixAt(i, m4); }
  beads.castShadow = false; B.add(beads);
  // night: warm wash up the face from lamps at the plinth
  const wash = new THREE.PointLight('#ffb070', 0, 90, 1.4); wash.position.set(0, 8, 22); root.add(wash);

  // ---- the grove at its foot ----
  const grove = new THREE.Group(); grove.position.set(0, 0, 12); root.add(grove);
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; add(new THREE.DodecahedronGeometry(0.45 + (i % 3) * 0.12, 0), stoneD, Math.cos(a) * 3, 0.25, Math.sin(a) * 3, grove); }
  add(new THREE.CylinderGeometry(1.1, 1.3, 0.35, 16), toon('#3a3430'), 0, 0.17, 0, grove);   // dhuni pit
  const logs = new THREE.Group(); grove.add(logs);
  for (let k = 0; k < 5; k++) { const l = add(new THREE.CylinderGeometry(0.1, 0.12, 1.4, 6), toon('#4a3020'), 0, 0.45, 0, logs); l.rotation.set(0.9, k * 1.26, 0); }
  const fireMat = new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const flames = []; for (let k = 0; k < 7; k++) { const f = add(new THREE.ConeGeometry(0.22 + (k % 3) * 0.08, 0.9 + (k % 4) * 0.25, 6), fireMat, Math.cos(k) * 0.3, 0.9, Math.sin(k * 1.7) * 0.3, grove); f.castShadow = false; flames.push(f); }
  const fireLight = new THREE.PointLight('#ff8a3a', 0, 14, 1.8); fireLight.position.set(0, 1.4, 0); grove.add(fireLight);
  // tridents with damrus, a lingam on a yoni base, a bell frame, saffron flags
  for (const [x, z] of [[-4.2, -1.5], [4.4, -1.2], [-2.5, 4.2], [3, 4.4]]) {
    const tr = new THREE.Group(); tr.position.set(x, 0, z); grove.add(tr);
    add(new THREE.CylinderGeometry(0.05, 0.06, 3.2, 6), toon('#2d2a2a'), 0, 1.6, 0, tr);
    for (const sx of [-0.28, 0, 0.28]) { const p = add(new THREE.ConeGeometry(0.08, 0.6, 4), toon('#3a3a3a'), sx, 3.45 + (sx ? -0.1 : 0.05), 0, tr); if (sx) p.rotation.z = -sx * 0.6; }
    add(new THREE.TorusGeometry(0.3, 0.04, 4, 12, Math.PI), toon('#3a3a3a'), 0, 3.12, 0, tr).rotation.z = Math.PI;
    const dm = add(new THREE.CylinderGeometry(0.16, 0.08, 0.3, 10), toon('#7a4a2a'), 0, 2.6, 0.08, tr); dm.rotation.z = Math.PI / 2;
    add(new THREE.PlaneGeometry(0.5, 0.35), toon('#e8701a', { side: THREE.DoubleSide }), 0.26, 2.9, 0, tr).userData.flutter = 1;
  }
  add(new THREE.CylinderGeometry(0.9, 1.0, 0.3, 20), stone, 0, 0.15, -3.8, grove);
  add(new THREE.CapsuleGeometry(0.32, 0.4, 6, 12), toon('#2a2a2e'), 0, 0.75, -3.8, grove);
  const bf = new THREE.Group(); bf.position.set(-6.5, 0, 2); grove.add(bf);
  for (const sx of [-1.2, 1.2]) add(new THREE.CylinderGeometry(0.09, 0.1, 2.8, 6), toon('#5a3a22'), sx, 1.4, 0, bf);
  add(new THREE.CylinderGeometry(0.07, 0.07, 2.6, 6), toon('#5a3a22'), 0, 2.75, 0, bf).rotation.z = Math.PI / 2;
  for (let k = 0; k < 5; k++) add(new THREE.LatheGeometry([[0, 0], [0.16, 0], [0.13, 0.08], [0.06, 0.22], [0, 0.24]].map(([a, b]) => new THREE.Vector2(a, b)), 10), toon('#c99a3a'), -0.9 + k * 0.45, 2.35, 0, bf);
  // the banyan: a wide low canopy and hanging roots
  const ban = new THREE.Group(); ban.position.set(9, 0, 3); grove.add(ban);
  add(new THREE.CylinderGeometry(0.9, 1.4, 4.2, 10), toon('#5b4330'), 0, 2.1, 0, ban);
  for (let k = 0; k < 9; k++) { const b = add(new THREE.IcosahedronGeometry(2.6 + (k % 3) * 0.6, 1), toon(k % 2 ? '#3f5a2a' : '#4f6a32'), Math.cos(k * 0.7) * 3.6, 5.2 + (k % 2) * 0.8, Math.sin(k * 0.9) * 3); b.parent.remove(b); ban.add(b); }
  for (let k = 0; k < 14; k++) add(new THREE.CylinderGeometry(0.03, 0.03, 3.6, 4), toon('#6b5038'), Math.cos(k * 2.1) * 4, 2.6, Math.sin(k * 1.3) * 3.2, ban);

  // the old causeway from the ghat steps to the far bank, stones just above the water
  const cw = new THREE.Group(); parent.add(cw);
  const { x, z0, z1 } = SHRINE.causeway, n = Math.round((z0 - z1) / 1.05);
  for (let i = 0; i <= n; i++) {
    const z = z0 - i * 1.05, w = 1.7 + Math.sin(i * 1.7) * 0.2;
    const s = add(new THREE.BoxGeometry(w, 0.5, 1.12), i % 3 ? stone : stoneD, x + Math.sin(i * 0.35) * 0.9, -0.95 + Math.sin(i * 0.9) * 0.03, z, cw);
    s.rotation.y = Math.sin(i * 2.3) * 0.08;
  }
  add(new THREE.BoxGeometry(2.4, 0.5, 0.7), stone, x, -0.6, z0 + 0.35, cw);           // a half step down from the embankment
  add(new THREE.BoxGeometry(2.6, 0.5, 0.8), stone, x + Math.sin(n * 0.35) * 0.9, -0.6, z1 - 0.5, cw);   // and up onto the far bank

  let lastNight = -1;
  return {
    root, grove, fireLight, wash, flames,
    altarPos: new THREE.Vector3().copy(root.position).add(grove.position),
    setConeFlamesVisible(v) { for (const f of flames) f.visible = !!v; },
    update(t, night) {
      for (let k = 0; k < flames.length; k++) { const f = flames[k]; f.scale.set(1 + Math.sin(t * 9 + k) * 0.15, 1 + Math.sin(t * 13 + k * 2) * 0.3, 1); f.position.y = 0.85 + Math.sin(t * 11 + k) * 0.05; }
      fireLight.intensity = (2 + night * 10) * (0.85 + 0.15 * Math.sin(t * 17) * Math.sin(t * 7.3));
      if (Math.abs(night - lastNight) > 0.01) { wash.intensity = night * 260; lastNight = night; }
    },
  };
}
