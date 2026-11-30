// The four corners and the shared landmarks, built set by set from the painted
// references in out/world/codex (set_balcony, set_rhea_room, set_aarav_home).
// Interiors are real rooms with walls, a ceiling and a window, so sunlight only
// enters through the window. Props that come from Polyfork / Poly Haven are
// pushed into PROPS (world coords) and placed by assets.js.
import * as THREE from 'three';
import * as TX from './textures.js?v=mx39670h';
import { LANDMARKS, mat, box, cyl, lathe, wire, rope, canopy, windows, building, practicalLights, fairyLights } from './town.js?v=mx39670h';

export const PROPS = [];          // [ 'pf:id' | 'ph:id', [x,y,z], height, rotY ]
function rng(seed) { return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296); }
const Q = rng(77031);
const qpick = (a) => a[Math.floor(Q() * a.length)];

// ---------- small builders ----------
function group(parent, x, y, z, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g); return g;
}
function plane(w, h, material, x, y, z, parent, ry = 0, rx = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material.isMaterial ? material : mat(material, { side: THREE.DoubleSide }));
  m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
// world position of a local point in group g (g must sit directly under the town group)
function W(g, x, y, z) { return new THREE.Vector3(x, y, z).applyEuler(g.rotation).add(g.position).toArray(); }
function prop(g, id, x, y, z, h, ry = 0) { PROPS.push([id, W(g, x, y, z), h, ry + g.rotation.y]); }
const plasterM = (color, key, w, h, seed = 70) => TX.texMat('plaster', color + key, () => TX.plaster(color, seed), w, h);
const wallM = (color, key, w, h, seed = 70) => TX.texMat('iplaster', color + key, () => TX.plaster(color, seed), w, h);
const tileM = (w, d, base = '#bfa58a', key = '') => TX.texMat('tile', base + key, () => TX.tiles(base), w, d * 1.55);
const woodM = (w, h, color = '#c99a6e', key = '') => TX.texMat('wood', key + color, () => TX.wood(), w, h, { color });
const checksM = (a, b) => TX.texMat('checks', a + b, () => TX.checks(a, b), 0.6, 0.9, { side: THREE.DoubleSide });
const floralM = (bg, a, b) => TX.texMat('floral', bg + a + b, () => TX.floral(bg, a, b), 1.2, 1.8, { side: THREE.DoubleSide });
function light(g, color, intensity, dist, x, y, z) {
  const l = new THREE.PointLight(color, intensity, dist, 1.6); l.position.set(x, y, z); g.add(l); return l;
}
const glow = (c, k = 1.4) => ({ emissive: c, emissiveIntensity: k });

// A wall of width w (local x), height h, thickness t, with one optional hole
// { x: centre, y: bottom, w, h }. Pieces are symmetric in z.
function holedWall(g, w, h, t, hole, material, x, y, z, ry = 0) {
  const wg = group(g, x, y, z, ry);
  if (!hole) { box(w, h, t, material, 0, h / 2, 0, wg); return wg; }
  const l = hole.x - hole.w / 2 + w / 2, r = w / 2 - (hole.x + hole.w / 2), top = h - hole.y - hole.h;
  if (l > 0.01) box(l, h, t, material, -w / 2 + l / 2, h / 2, 0, wg);
  if (r > 0.01) box(r, h, t, material, w / 2 - r / 2, h / 2, 0, wg);
  if (hole.y > 0.01) box(hole.w, hole.y, t, material, hole.x, hole.y / 2, 0, wg);
  if (top > 0.01) box(hole.w, top, t, material, hole.x, hole.y + hole.h + top / 2, 0, wg);
  return wg;
}

function hingedDoor(parent, name, x, y, z, width, height, swing) {
  const hinge = group(parent, x - width/2, y, z);
  hinge.name = name;
  hinge.userData.keep = true;
  hinge.userData.door = { swing, target:0, angle:0 };
  const leaf = box(width-.04,height-.04,.065,woodM(width,height,'#ad7b51','door'),width/2,height/2,0,hinge);
  leaf.userData.movingCollider = true;
  for (const side of [-1,1]) {
    box(.24,height-.30,.018,'#805331',width*.32,height/2,side*.037,hinge);
    box(.10,.042,.064,'#b99255',width-.11,1.02,side*.075,hinge);
  }
  return hinge;
}

// The stair bay shares the same collision meshes in roam and the shot scene.
export function buildResidentialCore(g, name, width, depth, top, stories, color) {
  const wall=plasterM(color,name,width,3.1);
  const floor=tileM(width,depth,'#ac9680',name);
  const h=top/stories, halfW=width/2, halfD=depth/2;
  const lane=1.18, bay=2*lane+.12, split=halfW-bay;
  const front=halfD-1.16, rear=-halfD+1.16;
  const stairZ=(front+rear)/2, run=front-rear;
  const tread=run/9, rise=h/18;
  const entranceX=split+lane*.5;
  g.userData.house=name;
  const route=[[entranceX,0,halfD+.53],[entranceX,0,front+.26]];
  g.userData.stairRoute=route;
  holedWall(g,width,top,.18,{x:entranceX,y:0,w:1.08,h:2.26},wall,0,0,halfD);
  holedWall(g,width,top,.18,null,wall,0,0,-halfD);
  for (const sign of [-1,1]) holedWall(g,depth,top,.18,null,wall,sign*halfW,0,0,Math.PI/2);
  hingedDoor(g,name+'-entrance',entranceX,0,halfD,1.08,2.23,1.48);
  box(1.6,.12,.68,floor,entranceX,.06,halfD+.30,g);
  box(width,.10,depth,floor,0,-.05,0,g);
  for (let level=0;level<stories;level++) {
    const y=level*h;
    for(let j=0;j<9;j++){
      const up=front-(j+.5)*tread;
      const back=rear+(j+.5)*tread;
      box(lane+.016,.15,tread+.016,floor,split+lane*.5,y+(j+1)*rise-.075,up,g);
      box(lane+.016,.15,tread+.016,floor,halfW-lane*.5,y+(j+10)*rise-.075,back,g);
    }
    for(let j=0;j<9;j++) route.push([entranceX,y+(j+1)*rise,front-(j+.5)*tread]);
    route.push([entranceX,y+h*.5,rear-.47],[halfW-lane*.5,y+h*.5,rear-.47]);
    for(let j=0;j<9;j++) route.push([halfW-lane*.5,y+(j+10)*rise,rear+(j+.5)*tread]);
    route.push([halfW-lane*.5,y+h,front+.43],[entranceX,y+h,front+.43]);
    box(bay,.16,halfD+rear,floor,split+bay/2,y+h*.5-.08,(rear-halfD)/2,g);
    box(.08,.85,run,'#987d65',split+bay/2,y+h*.5+.08,stairZ,g);
    const above=y+h;
    box(width-bay,.16,depth,floor,-bay/2,above-.08,0,g);
    box(bay,.16,halfD-front,floor,split+bay/2,above-.08,(halfD+front)/2,g);
    holedWall(g,depth,h,.12,{x:-front-.42,y:0,w:.91,h:2.13},wall,split,y,0,Math.PI/2);
    if (level===0) {
      const roomX=(-halfW+split)/2;
      // A doorway from the living area into the kitchen; the toilet opens off the kitchen.
      holedWall(g,width-bay,2.65,.12,{x:.22,y:0,w:.84,h:2.08},wall,roomX,y,-.52);
      hingedDoor(g,name+'-kitchen',roomX+.22,y,-.52,.84,2.06,1.48);
      const wcX=-halfW+.66, wcDepth=1.63;
      holedWall(g,wcDepth,2.65,.12,null,wall,-halfW+1.3,y,-halfD+wcDepth/2,Math.PI/2);
      holedWall(g,1.3,2.65,.12,{x:0,y:0,w:.77,h:2.07},wall,wcX,y,-halfD+wcDepth);
      hingedDoor(g,name+'-toilet',wcX,y,-halfD+wcDepth,.77,2.05,-1.48);
      box(.38,.36,.50,'#ece5d1',wcX,y+.18,-halfD+.42,g);
      box(.31,.48,.14,'#e2dcc7',wcX,y+.44,-halfD+.19,g);
      table(g,1.05,.50,.81,split-.67,y,-halfD+.39,'#8c6d51');
      steelGlass(g,split-.68,y+.81,-halfD+.38);
      const sink = group(g,split-.68,y+.82,-halfD+.50);
      box(.34,.035,.28,'#b1b7b6',0,0,0,sink);
      box(.27,.018,.21,'#667b7d',0,.021,0,sink);
      cyl(.016,.016,.23,'#b7c0c0',0,.135,-.105,sink,10);
      box(.035,.036,.126,'#bbc8c5',0,.235,-.054,sink);
      const tap=group(sink,0,.218,0);
      tap.name=name+'-kitchen-tap';
      tap.userData.tap=true;

      table(g,.95,.58,.48,-halfW+.76,y,1.35,'#956e47');
    } else {
      box(1.16,.32,1.88,woodM(1.16,1.88,'#9e704c','house-bed'),-halfW+.78,y+.16,-1.18,g);
      box(1.10,.15,1.84,checksM('#b66d54','#e5d0a9'),-halfW+.78,y+.395,-1.18,g);
      box(.44,.09,.29,'#e8d9bd',-halfW+.78,y+.51,-1.86,g);
      box(.74,1.55,.48,woodM(.74,1.55,'#986744','house-almirah'),split-.48,y+.775,-2.7,g);
    }
  }
  // Guard the two open edges at roof level, leaving the top flight and landing open.
  railing(g,split,-halfD,split,name==='vikram'?front-.44:front,top,.94);
  railing(g,split,rear,halfW,rear,top,.94);
}

// Window in a wall plane: frame, iron grill, sill, two shutters swung open
// to the outside (dir = +1 means outside is +z of the frame group).
function windowFrame(g, x, y, z, w, h, { ry = 0, shutter = '#4f7a5a', frame = '#6e4a2e', dir = 1, arch = false, swing = 1.25 } = {}) {
  const f = group(g, x, y, z, ry);
  for (const sx of [-1, 1]) box(0.08, h + 0.16, 0.2, frame, sx * (w / 2 + 0.04), h / 2, 0, f);
  box(w + 0.16, 0.08, 0.2, frame, 0, h + 0.04, 0, f);
  box(w + 0.36, 0.07, 0.42, frame, 0, -0.035, 0.04 * dir, f);                       // sill, both sides
  for (let i = 1; i < 6; i++) box(0.022, h, 0.022, '#2d2a2a', -w / 2 + i * w / 6, h / 2, 0, f);
  box(w, 0.022, 0.022, '#2d2a2a', 0, h * 0.5, 0, f);
  for (const sx of [-1, 1]) {
    const hinge = group(f, sx * w / 2, 0, dir * 0.1, sx * dir * -swing);
    box(w / 2, h, 0.04, shutter, sx * w / 4, h / 2, 0, hinge);
    for (let k = 0; k < 4; k++) box(w / 2 - 0.1, 0.03, 0.05, '#3f634a', sx * w / 4, 0.15 + k * h / 4, 0, hinge);
  }
  if (arch) {
    const a = new THREE.Mesh(new THREE.TorusGeometry(w / 2 + 0.04, 0.05, 4, 12, Math.PI), mat(frame));
    a.position.set(0, h + 0.04, 0); f.add(a);
    const fan = new THREE.Mesh(new THREE.CircleGeometry(w / 2, 12, 0, Math.PI), mat('#2d2a2a', { side: THREE.DoubleSide }));
    fan.position.set(0, h + 0.04, -0.02 * dir); f.add(fan);
  }
  return f;
}

// Ornate iron railing between two points on a slab, with a low brick kerb.
function railing(g, x1, z1, x2, z2, y, h = 1.0, color = '#2d2a2a') {
  const len = Math.hypot(x2 - x1, z2 - z1), r = group(g, (x1 + x2) / 2, y, (z1 + z2) / 2, -Math.atan2(z2 - z1, x2 - x1));
  box(len, 0.28, 0.2, plasterM('#d9a77c', 'kerb', len, 0.3), 0, 0.14, 0, r);
  box(len, 0.06, 0.08, color, 0, h, 0, r); box(len, 0.04, 0.05, color, 0, 0.36, 0, r); box(len, 0.04, 0.05, color, 0, h - 0.2, 0, r);
  const n = Math.max(2, Math.round(len / 0.2));
  for (let i = 0; i <= n; i++) box(0.025, h - 0.3, 0.025, color, -len / 2 + i * len / n, 0.28 + (h - 0.3) / 2, 0, r);
  const ring = new THREE.TorusGeometry(0.07, 0.012, 4, 10);
  for (let i = 0; i < n; i++) {
    const t = new THREE.Mesh(ring, mat(color)); t.position.set(-len / 2 + (i + 0.5) * len / n, h - 0.29, 0); r.add(t);
    if (i % 2 === 0) { const t2 = new THREE.Mesh(ring, mat(color)); t2.position.set(-len / 2 + (i + 0.5) * len / n, 0.47, 0); r.add(t2); }
  }
  return r;
}

function table(g, w, d, h, x, y, z, color = '#7a5230', ry = 0) {
  const t = group(g, x, y, z, ry);
  box(w, 0.04, d, woodM(w, d, color, 'tbl'), 0, h - 0.02, 0, t);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.04, h - 0.04, 0.04, color, sx * (w / 2 - 0.05), (h - 0.04) / 2, sz * (d / 2 - 0.05), t);
  box(w - 0.1, 0.03, 0.03, color, 0, 0.12, d / 2 - 0.05, t);
  return t;
}
function woodChair(g, x, y, z, ry, color = '#6e4a2e') {
  const c = group(g, x, y, z, ry);
  box(0.44, 0.04, 0.42, woodM(.44, .42, color, 'chair-seat'), 0, 0.46, 0, c);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.04, 0.46, 0.04, color, sx * 0.19, 0.23, sz * 0.18, c);
  for (const sx of [-1, 1]) box(0.04, 0.5, 0.04, color, sx * 0.19, 0.72, -0.18, c);
  for (let k = 0; k < 3; k++) box(0.38, 0.05, 0.025, woodM(.38, .05, color, 'chair-back'), 0, 0.62 + k * 0.15, -0.19, c);
  return c;
}
function books(g, x, y, z, len, ry = 0, depth = 0.18) {
  const b = group(g, x, y, z, ry); let cx = -len / 2;
  while (cx < len / 2 - 0.03) {
    const w = 0.025 + Q() * 0.035, h = 0.17 + Q() * 0.09;
    box(w, h, depth, qpick(['#8a3b2f', '#3f5d6e', '#d9a441', '#5d6b4a', '#efe2c4', '#7a4fa0', '#c9473a', '#2f8a7a']), cx + w / 2, h / 2, 0, b);
    cx += w + 0.004;
  }
  return b;
}
function steelGlass(g, x, y, z) { return lathe([[0, 0], [0.028, 0], [0.036, 0.09], [0.034, 0.095]], '#d6dadf', x, y, z, g, 10); }
function tiffin(g, x, y, z) {
  const t = group(g, x, y, z);
  for (let k = 0; k < 3; k++) lathe([[0, 0], [0.09, 0], [0.095, 0.01], [0.095, 0.085], [0.088, 0.09]], '#cfd3d8', 0, k * 0.09, 0, t, 14);
  for (const s of [-1, 1]) box(0.012, 0.32, 0.02, '#a9aeb3', s * 0.1, 0.17, 0, t);
  const h = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 4, 12, Math.PI), mat('#a9aeb3')); h.position.y = 0.33; t.add(h);
  return t;
}
function tulsi(g, x, y, z, s = 1) {
  const t = group(g, x, y, z); t.scale.setScalar(s);
  lathe([[0, 0], [0.13, 0], [0.18, 0.28], [0.2, 0.3], [0.17, 0.32], [0, 0.32]], '#b4643a', 0, 0, 0, t, 12);
  for (let i = 0; i < 9; i++) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07 + Q() * 0.05, 0), mat(qpick(['#4f7d3a', '#3f6428', '#6a8a38'])));
    b.position.set((Q() - 0.5) * 0.26, 0.38 + Q() * 0.32, (Q() - 0.5) * 0.26); b.castShadow = true; t.add(b);
  }
  return t;
}
function fairyString(g, a, b, n, sag = 0.08, color = '#ffd27a') {
  const pts = wire(g, a, b, sag, '#3a3a3a', 0.004);
  for (let i = 1; i < n; i++) {
    const p = pts[Math.round(i * 16 / n)];
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.018, 5, 4), new THREE.MeshBasicMaterial({ color }));
    m.position.copy(p); m.position.y -= 0.015; g.add(m); fairyLights.push(m);
  }
  return pts;
}

// =====================================================================
// Vikram's 2nd floor verandah: deep covered balcony above Kabir's tapri,
// door and lantern on the back wall, ornate railing, sunset over the lane.
// =====================================================================
function vikram(parent) {
  const g = group(parent, 4.5, 0, -9);
  const wall = '#e3b493', P = (w, h, k) => plasterM(wall, k, w, h, 71);
  buildResidentialCore(g,'vikram',7,8,6.3,2,wall);
  windows(g, 7, 6.3, 8, 2, 1);
  // 2nd floor slab projecting over the tapri, tiled
  box(5.55,.16,2.72,tileM(5.55,2.72,'#b9a083','v'),-.725,6.22,1.62,g);

  box(7.4, 0.2, 1.8, tileM(7.4, 1.8, '#b9a083', 'v'), 0, 6.2, 4.9, g);
  box(7.5, 0.14, 0.14, '#9b6a4a', 0, 6.1, 5.82, g);
  const DX = 1.6;
  const roomWall = P(7,3.1,'v2');
  holedWall(g,5.8,3.1,.19,{x:DX+.60,y:0,w:1.08,h:2.21},roomWall,-.60,6.3,.36);
  holedWall(g,7,3.1,.19,null,roomWall,0,6.3,-4);
  holedWall(g,4.36,3.1,.19,null,roomWall,-3.5,6.3,-1.82,Math.PI/2);
  holedWall(g,4.36,3.1,.19,null,roomWall,2.30,6.3,-1.82,Math.PI/2);
  hingedDoor(g,'vikram-balcony-door',DX,6.3,.36,1.08,2.21,1.48);
  table(g,1.18,.54,.78,-2.42,6.3,-2.95,'#825736');
  box(.94,.55,.51,woodM(.94,.55,'#92724d','room-trunk'),2.59,6.575,-3.39,g);
  windowFrame(g, -1.2, 7.2, 0.42, 1.2, 1.3, { dir: 1, shutter: '#5f7d8a', swing: 1.52 });
  box(0.16, 0.12, 0.03, '#efe8da', DX + 0.75, 7.5, 0.42, g);                               // switchboard
  box(0.05, 0.05, 0.25, '#2d2a2a', DX + 0.85, 8.35, 0.55, g);                              // lantern bracket
  prop(g, 'ph:vintage_oil_lamp', DX + 0.85, 7.98, 0.66, 0.36);
  const lan = light(g, '#ffb35c', 0, 5, DX + 0.85, 8.2, 0.75); practicalLights.push(lan);
  // side wall (west) closes the verandah, east side open to the sunset
  holedWall(g, 5.4, 3.1, 0.25, { x: 0.4, y: 0.9, w: 0.9, h: 1.1 }, P(5.4, 3.1, 'v3'), -3.38, 6.3, 3.1, Math.PI / 2);
  // roof over the back half, pillar, parapet up top
  box(7.4, 0.22, 7.0, '#cbb59a', 0, 9.51, -0.5, g);
  box(0.3, 3.1, 0.3, P(0.3, 3.1, 'v4'), 3.25, 7.85, 2.85, g);
  for (const [w, x, z, ry] of [[7.4, 0, 2.95, 0], [7.0, 3.6, -0.5, 1], [7.0, -3.6, -0.5, 1]]) {
    const pm = box(w, 0.6, 0.18, wall, x, 9.92, z, g); if (ry) pm.rotation.y = Math.PI / 2;
  }
  // railings on the open edges
  railing(g, -3.25, 5.7, 3.5, 5.7, 6.3);
  railing(g, 3.6, 3.0, 3.6, 5.7, 6.3);
  railing(g, 3.6, 0.45, 3.6, 2.7, 6.3);
  // the evening corner: chairs, table with ledger and chai, tulsi, tiffin
  prop(g, 'ph:plastic_monobloc_chair_01', 0.3, 6.3, 1.35, 0.82, 0.5);
  prop(g, 'ph:plastic_monobloc_chair_01', -0.6, 6.3, 1.15, 0.82, 0.2);
  table(g, 0.6, 0.5, 0.62, 1.7, 6.3, 3.3, '#7a5230', 0.2);
  box(0.3, 0.04, 0.22, '#efe2c4', 1.65, 6.94, 3.3, g).rotation.y = 0.3;                    // ledger
  box(0.3, 0.01, 0.22, '#8a3b2f', 1.65, 6.915, 3.3, g).rotation.y = 0.3;
  steelGlass(g, 1.9, 6.92, 3.2);
  tiffin(g, -0.3, 6.3, 2.1);
  box(0.36, 0.42, 0.36, '#7a5230', 3.05, 6.51, 3.5, g);                                    // stool
  tulsi(g, 3.05, 6.72, 3.5);
  // chalk slate hung on the east railing, facing into the verandah
  const sl = group(g, 3.55, 6.95, 1.55, -Math.PI / 2);
  box(0.8, 0.56, 0.04, '#7a5230', 0, 0, 0.02, sl);
  box(0.72, 0.48, 0.05, TX.texMat('slate', 'v', () => TX.slate(31), 0.72, 0.48), 0, 0, 0, sl);
  for (const sz of [1.25, 1.85]) wire(parent, W(g, 3.56, 7.2, sz), W(g, 3.6, 7.3, sz), 0, '#3a3a3a', 0.006);
  // clothes line with a gamcha and a kurta
  const line = wire(parent, W(g, 3.25, 9.0, 2.7), W(g, -0.6, 9.0, 0.5), 0.18, '#e6e0d0', 0.006);
  const towel = plane(0.45, 0.8, checksM('#c43a32', '#f1e4c8'), 0, 0, 0, parent); towel.position.copy(line[6]); towel.position.y -= 0.42; towel.rotation.y = 0.1;
  const kurta = plane(0.5, 0.9, '#e9e2cf', 0, 0, 0, parent); kurta.position.copy(line[10]); kurta.position.y -= 0.47; kurta.rotation.y = 0.1;
  towel.userData.cloth = kurta.userData.cloth = 'top';
  plane(0.6, 0.4, checksM('#d98a3a', '#8a3b2f'), DX, 6.32, 1.0, g, 0, -Math.PI / 2);   // doormat
  prop(g, 'pf:hanging-plant-basket-66a002', 2.6, 8.55, 2.0, 0.9);
  wire(parent, W(g, 2.6, 9.4, 2.0), W(g, 2.6, 9.42, 2.0), 0, '#3a3a3a', 0.006);
  prop(g, 'pf:bougainvillea-cb4728', 3.2, 6.3, 5.3, 1.6);
  prop(g, 'ph:potted_plant_01', -3.0, 6.3, 5.2, 0.8);
  prop(g, 'pf:rooftop-water-tank-5c6c16', 1.7, 9.62, -1.5, 1.9, 0.3);
  prop(g, 'pf:rooftop-ac-unit-6ccb3c', -2.0, 9.62, -2.6, 0.8);
  return g;
}

// =====================================================================
// Rhea's terrace room: a real room on the kirana shop roof. Desk under the
// window, clock tower framed outside, fairy lights, ring light, CRT shelf.
// =====================================================================
function rhea(parent) {
  const top = 9.7;                                    // roof of rheaBuilding (3 floors)
  const g = group(parent, -16.2, top, -8.6);
  const Wd = 4.6, D = 3.8, H = 2.9, t = 0.15;
  const wallC = '#ecc9a8', P = (w, h, k) => wallM(wallC, k, w, h, 72);
  box(Wd, 0.1, D, tileM(Wd, D, '#a9a49b', 'r'), 0, 0.05, 0, g);
  holedWall(g, Wd + t, H, t, { x: 0.0, y: 0.95, w: 1.3, h: 1.45 }, P(Wd, H, 'r1'), 0, 0, D / 2);
  holedWall(g, Wd + t, H, t, { x: 1.4, y: 0, w: 0.9, h: 2.1 }, P(Wd, H, 'r2'), 0, 0, -D / 2);  // door to the stairs
  hingedDoor(g,'rhea-studio-door',1.4,.1,-D/2,.90,2.00,-1.45);
  holedWall(g, D, H, t, null, P(D, H, 'r3'), -Wd / 2, 0, 0, Math.PI / 2);
  holedWall(g, D, H, t, { x: 0.3, y: 1.1, w: 0.7, h: 0.8 }, P(D, H, 'r4'), Wd / 2, 0, 0, -Math.PI / 2);
  box(Wd + 0.4, 0.16, D + 0.4, '#9b8a7a', 0, H + 0.08, 0, g);                             // roof slab
  windowFrame(g, 0.0, 0.95, D / 2, 1.3, 1.45, { shutter: '#4f7a5a', dir: 1 });
  windowFrame(g, Wd / 2, 1.1, 0.3, 0.7, 0.8, { ry: -Math.PI / 2, shutter: '#4f7a5a', dir: -1 });
  // curtain on a rod, gathered to the left of the window
  box(1.9, 0.03, 0.03, '#3a3a3a', -0.05, 2.5, D / 2 - 0.12, g);
  const cur = plane(0.55, 1.9, floralM('#f1e4c8', '#b8443a', '#4f7a5a'), -0.88, 1.55, D / 2 - 0.13, g); cur.userData.cloth = 'indoor';
  cur.geometry = new THREE.PlaneGeometry(0.55, 1.9, 6, 1);
  const cp = cur.geometry.attributes.position; for (let i = 0; i < cp.count; i++) cp.setZ(i, Math.sin(cp.getX(i) * 28) * 0.035); cur.geometry.computeVertexNormals();
  // desk with drawers, pushed against the front wall under the window's right edge
  const desk = group(g, 1.1, 0, D / 2 - 0.4);
  box(1.35, 0.05, 0.62, woodM(1.35, 0.62, '#9a6a44', 'desk'), 0, 0.76, 0, desk);
  box(0.5, 0.74, 0.58, '#8a5a34', 0.4, 0.37, 0, desk);
  for (let k = 0; k < 3; k++) { box(0.44, 0.2, 0.02, '#a8744a', 0.4, 0.14 + k * 0.23, -0.3, desk); box(0.08, 0.02, 0.02, '#c9a35a', 0.4, 0.17 + k * 0.23, -0.32, desk); }
  for (const [x, z] of [[-0.62, -0.26], [-0.62, 0.26]]) box(0.05, 0.74, 0.05, '#8a5a34', x, 0.37, z, desk);
  // laptop with a lit screen, ring light, phone on a book tripod, pen cup, steel glass of tapri chai
  const lap = group(desk, -0.3, 0.785, 0.02);
  box(0.36, 0.02, 0.25, '#4a4d52', 0, 0.01, 0, lap);
  const scr = group(lap, 0, 0.02, 0.12, 0); scr.rotation.x = -0.25;
  box(0.36, 0.24, 0.012, '#3a3d42', 0, 0.12, 0, scr);
  plane(0.33, 0.21, new THREE.MeshBasicMaterial({ color: '#a9c8e6' }), 0, 0.12, -0.008, scr, Math.PI);
  const screenLight=light(lap,'#a8cde7',.38,.52,0,.17,-.06);
  screenLight.name='rhea-laptop-light';
  const rl = group(desk, 0.38, 0.785, 0.12);
  cyl(0.008, 0.008, 0.42, '#2d2a2a', 0, 0.21, 0, rl, 5);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.022, 6, 20), mat('#fff6e6', glow('#fff2dc', 1.2))); ring.position.y = 0.5; rl.add(ring);
  cyl(0.06, 0.07, 0.02, '#2d2a2a', 0, 0.01, 0, rl, 8);
  light(desk, '#fff0d8', 1.2, 3.5, 0.38, 1.3, -0.15);
  books(desk, 0.58, 0.785, 0.05, 0.16, Math.PI / 2, 0.22);
  const ph = group(desk, 0.58, 1.06, 0.05); box(0.07, 0.13, 0.01, '#1d1d20', 0, 0.07, 0, ph); cyl(0.004, 0.004, 0.06, '#2d2a2a', 0, -0.0, 0, ph, 4);
  cyl(0.035, 0.03, 0.1, '#d9a441', -0.6, 0.835, 0.12, desk, 8);
  for (let k = 0; k < 4; k++) { const p = cyl(0.004, 0.004, 0.14, qpick(['#c9473a', '#3f5d6e', '#2d2a2a']), -0.6 + (k - 1.5) * 0.012, 0.92, 0.12, desk, 4); p.rotation.z = (k - 1.5) * 0.12; }
  steelGlass(desk, -0.55, 0.785, -0.15);
  // chair with a shawl and a red cushion, pulled out towards camera
  const ch = woodChair(g, 0.75, 0, D / 2 - 1.05, 0);
  ch.name = 'rhea-desk-chair';
  ch.userData.keep = true;
  box(0.4, 0.06, 0.38, checksM('#8a2a24', '#c9473a'), 0, 0.5, 0, ch);
  const sh = plane(0.42, 0.75, checksM('#c43a32', '#f1e4c8'), 0, 0.72, -0.22, ch); sh.rotation.x = 0.08;
  ch.traverse(o=>{if(o.isMesh&&o.geometry.type==='BoxGeometry') o.userData.movingCollider=true;});

  // low bookshelf to the left, books and a steel dabba and a plant on top
  const bs = group(g, -1.2, 0, D / 2 - 0.24);
  box(0.7, 0.95, 0.3, '#7a5230', 0, 0.475, 0, bs);
  box(0.62, 0.86, 0.04, '#4a3020', 0, 0.475, -0.12, bs);
  for (const y of [0.05, 0.36, 0.66]) { box(0.66, 0.025, 0.28, '#8a5a34', 0, y, -0.01, bs); books(bs, 0, y + 0.015, -0.02, 0.6, 0, 0.2); }
  lathe([[0, 0], [0.07, 0], [0.075, 0.16], [0.06, 0.18], [0, 0.18]], '#cfd3d8', 0.15, 0.95, 0, bs, 12);
  tulsi(bs, -0.18, 0.95, 0, 0.75);
  // wall shelf with the little CRT TV, right of the window
  const tv = group(g, 1.3, 2.0, D / 2 - 0.2);
  box(1.0, 0.04, 0.28, '#7a5230', 0, 0, 0, tv);
  for (const sx of [-0.4, 0.4]) box(0.03, 0.14, 0.2, '#2d2a2a', sx, -0.08, 0.02, tv);
  box(0.42, 0.34, 0.32, '#3d3f44', -0.12, 0.19, 0, tv);
  plane(0.32, 0.25, '#2a3a3e', -0.12, 0.2, -0.161, tv, Math.PI);
  box(0.18, 0.12, 0.16, '#c9473a', 0.3, 0.08, 0, tv);
  // fairy lights with photo prints under the shelf
  const fl = fairyString(g, [0.75, 1.85, D / 2 - 0.09], [2.2, 1.85, D / 2 - 0.09], 8, 0.1);
  for (let i = 3; i < 15; i += 3) {
    const p = plane(0.13, 0.15, '#f4efe4', fl[i].x, fl[i].y - 0.1, fl[i].z - 0.005, g, Math.PI);
    plane(0.11, 0.09, qpick(['#7fb4e6', '#d9a441', '#6f9a3a', '#c9473a']), p.position.x, p.position.y + 0.02, p.position.z - 0.003, g, Math.PI);
  }
  // ceiling fan, rug, basket, hanging plant, cat on the sill
  const fan = group(g, 0, H - 0.05, 0);
  cyl(0.015, 0.015, 0.35, '#efe8da', 0, -0.17, 0, fan, 5); cyl(0.12, 0.1, 0.1, '#efe8da', 0, -0.38, 0, fan, 10);
  for (let k = 0; k < 3; k++) { const b = box(0.5, 0.012, 0.11, '#e8e0cc', 0, -0.4, 0, fan); b.geometry.translate(0.3, 0, 0); b.rotation.y = k * 2.09 + 0.4; }
  plane(1.8, 1.2, checksM('#8a2a24', '#c9a35a'), 0.1, 0.105, 0.0, g, 0, -Math.PI / 2);
  prop(g, 'ph:wicker_basket_01', 1.75, 0.1, 0.9, 0.38);
  prop(g, 'pf:hanging-plant-basket-66a002', -0.45, 1.75, D / 2 - 0.25, 0.7);
  prop(g, 'ph:potted_plant_02', -2.0, 0.1, -1.2, 0.85);
  light(g, '#ffd27a', 0.5, 3, 1.0, 1.85, D / 2 - 0.4);
  // terrace outside: plants, the water tank, a clothes line
  prop(g, 'ph:potted_plant_01', 1.9, 0, D / 2 + 1.2, 0.7);
  prop(g, 'pf:clothes-line-ee47e4', -2.6, 0, D / 2 + 2.2, 1.6, 0.3);
  prop(g, 'pf:rooftop-water-tank-5c6c16', 2.2, 0, -0.5 - D / 2 + 0.4, 1.8, 1.2);
  return g;
}

// =====================================================================
// Aarav's home: one room by the old mandir. Arched window framing the
// shikhara, carved souvenir shelf, diya and grandmother's photo on a chowki.
// =====================================================================
function aarav(parent) {
  const [ax, , az] = LANDMARKS.aaravHome.pos;
  const [mx0, , mz0] = LANDMARKS.mandir.pos;
  const g = group(parent, ax, 0.3, az, -Math.atan2(mx0 - ax, az - mz0));   // back wall faces the mandir
  const Wd = 5.0, D = 4.4, H = 3.0, t = 0.2;
  const wallC = '#e2c2a2', P = (w, h, k) => wallM(wallC, k, w, h, 73);
  box(Wd + 1.2, 0.3, D + 1.2, '#9a8470', 0, -0.15, 0, g);                                 // plinth
  box(Wd, 0.06, D, tileM(Wd, D, '#9f8c7a', 'a'), 0, 0.03, 0, g);
  holedWall(g, Wd + t, H, t, { x: -0.6, y: 0.75, w: 1.2, h: 1.85 }, P(Wd, H, 'a1'), 0, 0, -D / 2);
  holedWall(g, Wd + t, H, t, { x: -1.4, y: 0, w: 1.0, h: 2.15 }, P(Wd, H, 'a2'), 0, 0, D / 2);   // front door
  holedWall(g, D, H, t, null, P(D, H, 'a3'), -Wd / 2, 0, 0, Math.PI / 2);
  holedWall(g, D, H, t, null, P(D, H, 'a4'), Wd / 2, 0, 0, -Math.PI / 2);
  box(Wd + 0.6, 0.18, D + 0.6, '#b9a58a', 0, H + 0.09, 0, g);
  for (const [w, x, z, ry] of [[Wd + 0.6, 0, D / 2 + 0.2, 0], [Wd + 0.6, 0, -D / 2 - 0.2, 0], [D + 0.6, Wd / 2 + 0.2, 0, 1], [D + 0.6, -Wd / 2 - 0.2, 0, 1]]) {
    const pm = box(w, 0.45, 0.14, '#d7c0a2', x, H + 0.4, z, g); if (ry) pm.rotation.y = Math.PI / 2;
  }
  for (let k = -1; k <= 1; k++) box(Wd, 0.14, 0.12, '#6e4a2e', 0, H - 0.08, k * 1.4 + 0.2, g);     // ceiling beams
  // painted border line around the room (kumkum red with a teal dot band)
  for (const [w, x, z, ry] of [[Wd, 0, -D / 2 + 0.11, 0], [D, -Wd / 2 + 0.11, 0, 1], [D, Wd / 2 - 0.11, 0, 1]]) {
    const b = box(w, 0.05, 0.01, '#a8382c', x, 0.62, z, g); if (ry) b.rotation.y = Math.PI / 2;
    const b2 = box(w, 0.03, 0.01, '#2f7a6e', x, 0.55, z, g); if (ry) b2.rotation.y = Math.PI / 2;
  }
  windowFrame(g, -0.6, 0.75, -D / 2, 1.2, 1.85, { shutter: '#6e4a2e', frame: '#5a3a22', dir: -1 });
  // carved wall shelf with souvenirs
  const sh = group(g, 0.62, 1.75, -D / 2 + 0.16);
  for (const y of [0, 0.5]) box(1.1, 0.04, 0.24, '#6e4a2e', 0, y, 0.0, sh);
  for (const sx of [-0.53, 0.53]) box(0.05, 0.9, 0.24, '#5a3a22', sx, 0.35, 0, sh);
  box(1.2, 0.1, 0.28, '#5a3a22', 0, 0.85, 0.01, sh);
  for (let k = 0; k < 8; k++) box(0.1, 0.08, 0.02, '#6e4a2e', -0.45 + k * 0.13, -0.06, 0.11, sh);                  // scalloped apron
  const mala = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.016, 5, 16), mat('#5a2a1a')); mala.rotation.x = 1.2; mala.position.set(0.1, 0.03, 0.02); sh.add(mala);
  lathe([[0, 0], [0.05, 0], [0.045, 0.04], [0.03, 0.1], [0.01, 0.12], [0, 0.12]], '#c99a3a', -0.3, 0.02, 0, sh, 10);    // brass bell
  lathe([[0, 0], [0.03, 0], [0.04, 0.05], [0.02, 0.12], [0, 0.13]], '#efe6d6', 0.35, 0.02, 0, sh, 8).rotation.z = 1.3;     // shankh
  lathe([[0, 0], [0.04, 0], [0.06, 0.06], [0.03, 0.1], [0.035, 0.12], [0, 0.12]], '#b07a3a', -0.3, 0.52, 0, sh, 10);     // Kashi lota
  lathe([[0, 0], [0.035, 0], [0.035, 0.08], [0, 0.11]], '#3a3a3a', 0.05, 0.52, 0, sh, 8);
  box(0.16, 0.12, 0.1, '#c9473a', 0.33, 0.58, 0, sh);
  // chowki with diya, marigolds, grandmother's photo
  const ck = group(g, 0.7, 0, -D / 2 + 0.38);
  box(1.4, 0.06, 0.48, woodM(1.4, 0.48, '#8a5a34', 'chowki'), 0, 0.45, 0, ck);
  for (const sx of [-0.62, 0.62]) box(0.08, 0.42, 0.42, '#6e4a2e', sx, 0.21, 0, ck);
  box(1.3, 0.06, 0.02, '#c9473a', 0, 0.4, 0.24, ck);
  const ph = group(ck, 0.4, 0.48, -0.05); ph.rotation.x = -0.12;
  box(0.32, 0.4, 0.03, '#6e4a2e', 0, 0.2, 0, ph);
  plane(0.25, 0.33, TX.texMat('portrait', '', () => TX.portrait(), 0.25, 0.33), 0, 0.2, 0.017, ph);
  const mg = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 4, 12, Math.PI), mat('#e88a1a')); mg.rotation.z = Math.PI; mg.position.set(0, 0.42, 0.03); ph.add(mg);
  lathe([[0, 0], [0.09, 0], [0.11, 0.02], [0.06, 0.04], [0.025, 0.06], [0.03, 0.14], [0.08, 0.16], [0, 0.16]], '#c99a3a', 0, 0.48, 0.02, ck, 12);   // diya stand
  const flame = lathe([[0, 0], [0.02, 0.01], [0.012, 0.04], [0, 0.06]], '#ffb347', 0.06, 0.64, 0.02, ck, 6, glow('#ff8a1a', 2)); flame.castShadow = false;
  light(ck, '#ffa04a', 2.2, 4.5, 0.05, 0.9, 0.2);
  lathe([[0, 0], [0.05, 0], [0.07, 0.08], [0.04, 0.16], [0.05, 0.2], [0, 0.2]], '#c99a3a', -0.35, 0.48, 0, ck, 10);
  for (let k = 0; k < 7; k++) { const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035, 0), mat(k % 3 ? '#f08c1a' : '#f2b21a')); f.position.set(-0.35 + (Q() - 0.5) * 0.12, 0.72 + Q() * 0.08, (Q() - 0.5) * 0.1); ck.add(f); }
  // tin trunk with a folded blanket, brass pot, cloth jhola on a hook, plant
  const tr = group(g, -1.75, 0, -D / 2 + 0.4);
  box(0.95, 0.5, 0.5, '#3f5d6e', 0, 0.25, 0, tr);
  for (const sx of [-0.3, 0.3]) box(0.04, 0.52, 0.52, '#2f4552', sx, 0.26, 0, tr);
  box(0.8, 0.14, 0.44, checksM('#8a2a24', '#c9a35a'), 0, 0.57, 0, tr);
  prop(g, 'ph:brass_pot_01', -0.95, 0.06, -D / 2 + 0.35, 0.32);
  const bag = group(g, Wd / 2 - 0.13, 1.25, -0.9, -Math.PI / 2);
  box(0.4, 0.45, 0.06, TX.texMat('stripe', 'jhola', () => TX.stripes('#d9c49f', '#a8382c'), 0.4, 0.45), 0, 0, 0, bag);
  wire(parent, W(g, Wd / 2 - 0.12, 1.45, -0.72), W(g, Wd / 2 - 0.12, 1.95, -0.9), 0, '#c9b38a', 0.012);
  wire(parent, W(g, Wd / 2 - 0.12, 1.95, -0.9), W(g, Wd / 2 - 0.12, 1.45, -1.08), 0, '#c9b38a', 0.012);
  box(0.05, 0.05, 0.12, '#2d2a2a', Wd / 2 - 0.1, 1.96, -0.9, g);
  plane(1.9, 1.1, checksM('#7a2a24', '#c9a35a'), 0.2, 0.065, -0.4, g, 0, -Math.PI / 2);
  prop(g, 'ph:potted_plant_02', -2.0, 0.06, 1.2, 0.9);
  prop(g, 'ph:wooden_stool_02', 1.9, 0.06, 1.3, 0.42);
  // outside: front door, tulsi chaura, neighbours' walls
  hingedDoor(g,'aarav-home-door',-1.4,.06,D/2,1.00,2.08,1.48);
  box(1.18,.16,.36,'#a98c73',-1.4,-.21,D/2+.77,g);
  box(1.18,.29,.39,'#a98c73',-1.4,-.15,D/2+.42,g);
  const tc = group(g, 0.8, 0, D / 2 + 1.6);
  box(0.6, 0.7, 0.6, '#e6d5b6', 0, 0.35, 0, tc); box(0.66, 0.06, 0.66, '#c9473a', 0, 0.7, 0, tc);
  tulsi(tc, 0, 0.73, 0, 0.9);
  return g;
}

// =====================================================================
// River, ghat steps, chhatris, cane umbrellas, boats; the old Shiv mandir
// on its plinth above the water; far bank for depth.
// =====================================================================
function shikhara(g, x, y, z, s = 1) {
  const sg = group(g, x, y, z); sg.scale.setScalar(s); sg.rotation.y = Math.PI / 8;
  const prof = (h) => 1.95 * (1 - Math.pow(h / 5.6, 1.6) * 0.72);
  for (let i = 0; i < 9; i++) {
    const h0 = i * 0.6, h1 = h0 + 0.6;
    const tierMat = TX.hasPhoto('mandir')
      ? TX.texMat('stone', 'shik' + (i % 2), () => TX.stone('#dcc39a', 84), 3.2, 0.9, { color: i % 2 ? '#f5e8d0' : '#e5cea8' })
      : (i % 2 ? '#e8d7bb' : '#dcc39a');
    lathe([[0, h0], [prof(h0), h0], [prof(h0) + 0.07, h0 + 0.08], [prof(h1), h1 - 0.02], [0, h1]], tierMat, 0, 0, 0, sg, 8);
  }
  const am = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.2, 6, 16), mat('#dcc39a')); am.rotation.x = Math.PI / 2; am.position.y = 5.5; am.scale.z = 0.7; sg.add(am);
  lathe([[0, 0], [0.22, 0], [0.26, 0.15], [0.12, 0.32], [0.08, 0.36], [0.12, 0.4], [0, 0.5]], '#d9a441', 0, 5.6, 0, sg, 10, { emissive: '#6a4a10', emissiveIntensity: 0.4 });
  return sg;
}
function riverAndMandir(parent) {
  // river and embankment; ground ends at z = -42 (see buildTown)
  const wm = TX.texMat('water', '', () => TX.water(), 240, 60 * 3.1 / 2, { color: '#ffffff' });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(240, 60), wm);
  water.rotation.x = -Math.PI / 2; water.position.set(0, -1.1, -72); water.receiveShadow = true; water.userData.water = true; parent.add(water);
  box(240, 1.4, 0.6, TX.texMat('stone', 'bank', () => TX.stone('#b9a383', 81), 240, 1.4), 0, -0.7, -42.3, parent);
  // far bank with trees and a low line of houses
  box(240, 1.2, 24, TX.texMat('dirt', 'far', () => TX.dirt(91), 240, 24), 0, -0.6, -98, parent);
  for (let i = 0; i < 26; i++) { const x = -110 + i * 8.6 + (Q() - 0.5) * 4; canopy(parent, x, 3.4 + Q() * 2, -90 - Q() * 6, 2.6 + Q() * 1.6); cyl(0.3, 0.4, 3, '#5b4330', x, 1.5, -90, parent, 6); }
  for (let i = 0; i < 14; i++) { const w = 4 + Q() * 4, h = 3 + Q() * 5, x = -70 + i * 10 + Q() * 3; const pc = qpick(['#e8c9a0', '#d9a77c', '#e3b9a4']); if (Math.abs(x - 14) < w / 2 + 2.5) continue; box(w, h, 4, plasterM(pc, 'far' + i, w, h, 90 + i), x, h / 2, -95, parent); }   // a gap for the path to the grove
  // ghat: steps into the water, stone landing, chhatris, umbrellas, boats, diyas
  const [gx] = LANDMARKS.ghat.pos;
  const st = TX.texMat('stone', 'ghat', () => TX.stone('#cdb89a', 82), 22, 1.2);
  box(22, 0.1, 6, TX.texMat('stone', 'landing', () => TX.stone('#d6c2a2', 83), 22, 6), gx, 0.05, -39, parent);
  for (let i = 0; i < 7; i++) { const top = -0.2 * (i + 1); box(22, top + 1.8, 0.7, st, gx, (top - 1.8) / 2, -42.95 - i * 0.7, parent); }
  for (const cx of [gx - 10, gx + 10]) {
    const c = group(parent, cx, 0.1, -38.2);
    const chBase = TX.hasPhoto('stone') ? TX.texMat('stone', 'ch-base', () => TX.stone('#d6c2a2', 82), 2.4, 0.5) : '#d6c2a2';
    const chLint = TX.hasPhoto('stone') ? TX.texMat('stone', 'ch-lint', () => TX.stone('#d6c2a2', 82), 2.6, 0.25) : '#d6c2a2';
    box(2.4, 0.5, 2.4, chBase, 0, 0.25, 0, c);
    for (const sx of [-0.95, 0.95]) for (const sz of [-0.95, 0.95]) cyl(0.11, 0.13, 2.2, '#e3cfa8', sx, 1.6, sz, c, 8);
    box(2.6, 0.22, 2.6, chLint, 0, 2.8, 0, c);
    const d = new THREE.Mesh(new THREE.SphereGeometry(1.0, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat('#e8d7bb')); d.position.y = 2.9; d.castShadow = true; c.add(d);
    lathe([[0, 0], [0.12, 0], [0.15, 0.12], [0.06, 0.25], [0, 0.32]], '#d9a441', 0, 3.85, 0, c, 8);
    for (let k = 0; k < 9; k++) { const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 0), mat(k % 2 ? '#f08c1a' : '#f2c01a')); f.position.set(-1.0 + k * 0.25, 2.55 - Math.sin(k / 8 * Math.PI) * 0.25, 1.1); c.add(f); }
  }
  for (const [ux, uz, tilt] of [[gx - 6, -40.4, 0.1], [gx - 1, -40.8, -0.08], [gx + 4.5, -40.3, 0.06]]) {
    const u = group(parent, ux, 0.1, uz);
    box(1.3, 0.35, 1.0, woodM(1.3, 1.0, '#8a5a34', 'chowki'), 0, 0.18, 0, u);
    const pole = cyl(0.03, 0.04, 2.6, '#7a5a3a', 0.4, 1.3, 0, u, 5); pole.rotation.z = tilt;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.4, 14, 1, true), TX.texMat('stripe', 'umb', () => TX.stripes('#c9a35a', '#a8844a'), 3, 1, { side: THREE.DoubleSide }));
    cone.position.set(0.4 + tilt * 2.6, 2.7, 0); cone.rotation.z = tilt; cone.castShadow = true; u.add(cone);
  }
  for (let i = 0; i < 18; i++) {                                                          // diyas on the top step edge
    const d = lathe([[0, 0], [0.05, 0], [0.06, 0.03], [0, 0.03]], '#a8573e', gx - 9 + i, -0.2, -42.7, parent, 6);
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.018, 4, 3), new THREE.MeshBasicMaterial({ color: '#ffc04a' })); f.position.set(gx - 9 + i, -0.15, -42.7); parent.add(f); fairyLights.push(f);
  }
  for (const [cx, cz, c] of [[gx - 4, -42.3, '#c9473a'], [gx + 1, -42.25, '#f1e4c8'], [gx + 6, -42.3, '#d9a441']]) {          // drying saris on the steps
    plane(1.6, 0.6, c, cx, -0.39, cz - 0.8, parent, 0, -Math.PI / 2);
  }
  PROPS.push(['pf:flat-river-boat-6bac37', [gx - 5, -1.15, -49], 0.8, 0.3], ['pf:painted-rowing-boat-ca5c1a', [gx + 3, -1.15, -48], 0.7, -0.4],
    ['pf:flat-river-boat-6bac37', [gx + 11, -1.15, -52], 0.8, 1.2], ['pf:mooring-bollard-2d4bc9', [gx - 3, 0.1, -41.6], 0.4, 0]);
  for (const [px, pz] of [[gx - 6.5, -47.5], [gx + 1.5, -46.8]]) cyl(0.06, 0.08, 2.2, '#5b4330', px, -0.4, pz, parent, 5);

  // the old Shiv mandir on a tall stone plinth rising from the water
  const m = group(parent, ...LANDMARKS.mandir.pos);
  const sand = (w, h, k) => TX.texMat(TX.hasPhoto('mandir') ? 'mandir' : 'stone', 'mandir' + k, () => TX.stone('#dcc8a6', 84), w, h);
  box(8.4, 2.6, 8.4, sand(8.4, 2.6, 1), 0, 0.1, 0, m);
  box(8.8, 0.18, 8.8, '#c9b48e', 0, 1.45, 0, m);
  for (let i = 0; i < 5; i++) box(2.6, 0.28, 0.45, sand(2.6, 0.3, 2), 0, 0.14 + i * 0.28, 5.3 - i * 0.45, m);   // steps up from the town side
  // sanctum with a sindoor door frame, bell, and urushringas
  box(3.6, 3.2, 3.6, TX.hasPhoto('mandir') ? sand(3.6, 3.2, 3) : '#e8d7bb', 0, 3.14, -0.8, m);
  for (const y of [1.7, 4.6]) box(3.9, 0.2, 3.9, '#d9c49f', 0, y, -0.8, m);
  box(1.3, 2.1, 0.08, '#c95a2a', 0, 2.6, 1.02, m); box(0.95, 1.85, 0.08, '#2a1d18', 0, 2.52, 1.05, m);
  shikhara(m, 0, 4.7, -0.8, 0.9);
  for (const [sx, sz] of [[-1.5, 0.7], [1.5, 0.7], [-1.5, -2.3], [1.5, -2.3]]) shikhara(m, sx, 4.7, sz, 0.28);
  // mandapa porch: four carved pillars and a stepped roof
  for (const sx of [-1.3, 1.3]) for (const sz of [1.6, 3.4]) {
    cyl(0.16, 0.18, 2.3, '#e3cfa8', sx, 2.7, sz, m, 8); box(0.5, 0.18, 0.5, '#d9c49f', sx, 3.9, sz, m); box(0.45, 0.15, 0.45, '#d9c49f', sx, 1.62, sz, m);
  }
  for (let i = 0; i < 4; i++) {
    const porchMat = TX.hasPhoto('stone')
      ? TX.texMat('stone', 'porch' + (i % 2), () => TX.stone('#e8d7bb', 84), 3.4 - i * 0.6, 0.35, { color: i % 2 ? '#f4e6ce' : '#e3ceb0' })
      : (i % 2 ? '#e8d7bb' : '#d9c49f');
    box(3.4 - i * 0.6, 0.3, 2.6 - i * 0.5, porchMat, 0, 4.12 + i * 0.3, 2.5, m);
  }
  const bell = group(m, 0, 3.95, 2.5);
  wire(parent, W(m, 0, 3.95, 2.5), W(m, 0, 3.4, 2.5), 0, '#5a4a3a', 0.01);
  lathe([[0, 0], [0.16, 0], [0.15, 0.05], [0.1, 0.22], [0.04, 0.27], [0, 0.27]], '#c99a3a', 0, -0.85, 0, bell, 12);
  // Nandi facing the door, saffron flag, diyas along the plinth edge
  const nd = group(m, 0, 1.55, 4.3, Math.PI);
  box(0.8, 0.18, 0.5, '#6a6a68', 0, 0.09, 0, nd);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), mat('#4a4a48')); body.scale.set(0.85, 0.75, 1.35); body.position.set(0, 0.38, 0.05); body.castShadow = true; nd.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), mat('#4a4a48')); head.scale.set(0.9, 1, 1.3); head.position.set(0, 0.62, -0.42); nd.add(head);
  const hump = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 5), mat('#4a4a48')); hump.position.set(0, 0.62, -0.18); nd.add(hump);
  const pole = cyl(0.03, 0.03, 2.2, '#6a4a2a', 0.3, 11.0, -0.8, m, 5);
  const fs = new THREE.Shape(); fs.moveTo(0, 0); fs.lineTo(0.9, -0.22); fs.lineTo(0, -0.5);
  const flag = new THREE.Mesh(new THREE.ShapeGeometry(fs), mat('#ec6a22', { side: THREE.DoubleSide })); flag.position.set(0.33, 12.05, -0.8); flag.userData.flutter = true; m.add(flag);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, x = Math.cos(a) * 3.9, z = Math.sin(a) * 3.9;
    if (z > 3) continue;
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.025, 4, 3), new THREE.MeshBasicMaterial({ color: '#ffc04a' })); f.position.set(x, 1.6, z); m.add(f); fairyLights.push(f);
  }
  // peepal with red threads beside the mandir
  const [mx, , mz] = [-23.5, 0, -40];   // peepal at (-30, -36.5)
  cyl(0.45, 0.7, 4.2, '#6b5240', mx - 6.5, 2.1, mz + 3.5, parent, 8);
  for (let k = 0; k < 5; k++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.03, 4, 14), mat(k % 2 ? '#c9302a' : '#e8b41a')); t.rotation.x = Math.PI / 2; t.position.set(mx - 6.5, 1.1 + k * 0.09, mz + 3.5); parent.add(t); }
  box(2.4, 0.45, 2.4, '#d6c2a2', mx - 6.5, 0.22, mz + 3.5, parent);
  canopy(parent, mx - 6.5, 6.0, mz + 3.5, 3.4);
}

// =====================================================================
// Platform 2: cast iron canopy with a scalloped valance, tin roof, benches,
// tea stall, sleepers and ballast, a semaphore signal.
// =====================================================================
function platform2(parent) {
  const s = group(parent, ...LANDMARKS.platform2.pos);
  box(30, 1.0, 5, TX.texMat('stone', 'plat', () => TX.stone('#c9b596', 85), 30, 5), 0, 0.5, 0, s);
  box(30, 0.06, 0.35, '#e2c24a', 0, 1.02, 2.3, s);
  box(60, 0.25, 3.4, '#6f6660', 0, 0.12, 4.2, s);                                          // ballast
  for (let i = 0; i < 90; i++) box(0.22, 0.1, 2.4, '#5b4330', -29.5 + i * 0.66, 0.28, 4.2, s);
  for (const dz of [3.45, 4.95]) box(60, 0.12, 0.08, '#8a8a8a', 0, 0.39, dz, s);
  for (let i = 0; i < 7; i++) {
    const x = -13 + i * 4.3;
    cyl(0.1, 0.13, 3.4, '#3f5a42', x, 2.7, -0.9, s, 8); box(0.34, 0.2, 0.34, '#3f5a42', x, 1.1, -0.9, s);
    for (const sz of [-1, 1]) { const b = box(0.06, 0.06, 1.3, '#3f5a42', x, 4.15, -0.9 + sz * 0.55, s); b.rotation.x = sz * 0.5; }
  }
  const roof = box(31, 0.08, 4.6, TX.texMat('tin', '', () => TX.tin(), 31, 4.6), 0, 4.55, 0.0, s); roof.rotation.x = 0.1;
  for (let i = 0; i < 124; i++) box(0.2, i % 2 ? 0.34 : 0.26, 0.03, i % 2 ? '#e8d7bb' : '#4f7a5a', -15.4 + i * 0.25, 4.22 - (i % 2 ? 0.04 : 0), 2.32, s);
  // tea stall at the far end, trunks waiting, a water tap, a dustbin
  const ts = group(s, 10.5, 1.0, -1.2);
  box(2.2, 1.0, 1.0, woodM(2.2, 1.0, '#a8744a', 'stall'), 0, 0.5, 0, ts);
  box(2.4, 0.05, 1.1, '#7a5230', 0, 1.02, 0, ts);
  box(2.4, 0.05, 1.3, TX.texMat('stripe', 'stall', () => TX.stripes('#c9473a', '#f1e4c8'), 2.4, 1.3), 0, 2.3, 0.2, ts).rotation.x = 0.2;
  for (const sx of [-1.1, 1.1]) box(0.05, 1.3, 0.05, '#5a3a22', sx, 1.65, 0.65, ts);
  for (let k = 0; k < 3; k++) lathe([[0, 0], [0.09, 0], [0.1, 0.18], [0.08, 0.22], [0, 0.22]], '#e8f0f2', -0.6 + k * 0.25, 1.05, 0.1, ts, 10, { transparent: true, opacity: 0.5, depthWrite: false });
  lathe([[0, 0], [0.12, 0], [0.14, 0.12], [0.06, 0.2], [0, 0.22]], '#d0d4d8', 0.6, 1.05, 0, ts, 12);
  for (const [x, z, w, c] of [[-4, 0.6, 0.8, '#3f5d6e'], [-3.9, 0.6, 0.6, '#8a3b2f'], [-3.2, 0.9, 0.5, '#5d6b4a']]) box(w, 0.35, 0.45, c, x, 1.18 + (c === '#8a3b2f' ? 0.35 : 0), z, s);
  PROPS.push(['pf:station-bench-5f56b4', [21, 1, -23.4], 0.9, 0], ['ph:metal_trash_can', [29, 1, -22.6], 0.7, 0]);
  // semaphore signal
  const sg = group(s, -17, 0, 6.6);
  cyl(0.08, 0.1, 6, '#3a3a3a', 0, 3, 0, sg, 6);
  box(1.1, 0.2, 0.05, '#c9302a', 0.55, 5.3, 0.1, sg).rotation.z = -0.5;
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), new THREE.MeshBasicMaterial({ color: '#7ad06a' })); lamp.position.set(0, 4.9, 0.15); sg.add(lamp);
}

// =====================================================================
// Clock tower chowk: tower details, iron fence, flower beds, benches,
// the red post box, a hand pump, an ox cart, a goat.
// =====================================================================
function chowkDressing(parent) {
  const [cx, , cz] = LANDMARKS.clockTower.pos;
  const g = group(parent, cx, 0, cz);
  for (let s = 0; s < 4; s++) {                       // arched recesses and corner pilasters on the tower shaft
    const f = group(g, 0, 0, 0, s * Math.PI / 2);
    for (const y of [4.2, 7.2, 10.2]) {
      box(0.6, 1.2, 0.05, '#3a2a28', 0, y, 1.31, f);
      const a = new THREE.Mesh(new THREE.CircleGeometry(0.3, 10, 0, Math.PI), mat('#3a2a28')); a.position.set(0, y + 0.6, 1.315); f.add(a);
      box(0.9, 0.08, 0.2, '#e8d7bb', 0, y - 0.64, 1.38, f);
    }
    box(0.25, 11.4, 0.25, '#c96a4d', 1.3, 6.3, 1.3, f);
  }
  for (const [w, x, z, ry] of [[6, 0, 3, 0], [6, 0, -3, 0], [6, 3, 0, 1], [6, -3, 0, 1]]) {      // iron fence on a kerb
    const r = group(g, x, 0.3, z, ry ? Math.PI / 2 : 0);
    box(w, 0.25, 0.2, '#b9a58a', 0, 0.12, 0, r); box(w, 0.04, 0.04, '#2d2a2a', 0, 0.85, 0, r);
    for (let i = 0; i <= 24; i++) { box(0.025, 0.65, 0.025, '#2d2a2a', -w / 2 + i * w / 24, 0.55, 0, r); }
  }
  for (const [x, z] of [[-2.2, 2.2], [2.2, 2.2], [-2.2, -2.2], [2.2, -2.2]]) {                // flower beds inside the fence
    box(1.2, 0.2, 1.2, '#5b4330', x, 0.4, z, g);
    for (let k = 0; k < 10; k++) { const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1 + Q() * 0.06, 0), mat(qpick(['#4f7d3a', '#5f8a3a', '#f08c1a', '#d44a8a', '#f2c01a']))); f.position.set(x + (Q() - 0.5) * 1, 0.55 + Q() * 0.12, z + (Q() - 0.5) * 1); g.add(f); }
  }
  PROPS.push(['ph:painted_wooden_bench', [cx - 3.9, 0.3, cz + 0.0], 0.8, Math.PI / 2], ['ph:painted_wooden_bench', [cx + 3.9, 0.3, cz + 0.0], 0.8, -Math.PI / 2],
    ['pf:red-post-box-f12045', [cx + 5.2, 0, cz - 4.6], 1.3, 0.3], ['pf:hand-water-pump-448037', [cx - 5.4, 0, cz - 4.2], 1.1, 0.6],
    ['pf:ox-cart-9c857f', [cx - 7.2, 0, cz + 4.5], 1.8, 1.2],
    ['ph:street_lamp_01', [cx + 4.6, 0, cz + 4.6], 4.0, 0], ['ph:street_lamp_01', [cx - 4.6, 0, cz - 4.6], 4.0, Math.PI]);
}

export function buildCorners(town) {
  vikram(town); rhea(town); aarav(town);
  const kabirHome=group(town,-5.3,0,-18.9);
  kabirHome.name='kabir-home';
  buildResidentialCore(kabirHome,'kabir',6.6,7.8,6.2,2,'#c69c76');
  const aaravAnnex=group(town,-35.0,0,-26.5);
  aaravAnnex.name='aarav-family-wing';
  buildResidentialCore(aaravAnnex,'aarav-family',6.1,7.5,6.2,2,'#cbb399');
  const stone=TX.texMat('stone','family-path',()=>TX.stone('#ad9d83',23),1,1);
  for(let i=0;i<11;i++) box(.38,.07,.54,stone,-28.1-i*.55,.04,-22.05-.13*Math.sin(i*.31),town); riverAndMandir(town); platform2(town); chowkDressing(town);
}
