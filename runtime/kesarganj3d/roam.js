// Roam Kesarganj: walk the whole town in the shot look (same toon town, voxel
// cast, life layer and pixel post pass), with a day/night clock, weather,
// ambience and teleports to every corner. Built to stay light: renders at the
// pixel-art resolution, batches static meshes, uses box colliders.
import * as THREE from 'three';
import { buildTown, setTimeOfDay, steamEmitters, windowLights, fairyLights, LANDMARKS } from './town.js';
import { dressInteriors } from './decor.js';
import { preloadPhotos, dressTown } from './assets.js';
import { buildLife } from './life.js';
import { loadVoxelPuppet, voxelPuppetFromDoc } from './voxel.js';
import { makeTownsfolk, KINDS } from './townsfolk.js';
import { makePost } from './post.js';
import { collectColliders, mergeStatic, dedupeMaterials } from './optimize.js';
import { makeWeather, ORDER } from './weather.js';
import { makeWater } from './water.js';
import { makeAmbience } from './audio.js';
import { patchDetail, detailUniforms } from './detail.js';
import { attachFace } from './face.js';
import { makeSoundscape } from './soundscape.js';
import { makeHorizon, widenSky } from './horizon.js';
import { buildShrine } from './shrine.js';
import { buildLine, makeTrain } from './train.js';
import { makeNav } from './nav.js';
import { makeRoutines } from './routine.js';
import { makeRitual } from './ritual.js';
import { makeMist, makeGlow } from './atmos.js';
import { loadCastPuppet } from './cast3d.js';
import { addLeafCards, addLeafCardsToModels } from './foliage.js';
import { makeProbes } from './probes.js';

const Q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
// ---------- settings: quality preset, pixel size, view, sensitivity (saved locally) ----------
const PRESETS = {
  // tone 1: AgX over the HDR target with emissive-only bloom; split: teal shadows / amber highlights;
  // dof: max blur px of the centre-focused depth of field (the HD-2D diorama look)
  pixel: { pix: 3, palette: 0.65, outline: 0.55, dither: 0.05, shoulder: 0, sharp: 0, shadow: 1024, tone: 0, split: 0, dof: 0 },
  crisp: { pix: 2, palette: 0.28, outline: 0.42, dither: 0.025, shoulder: 0.22, sharp: 0.3, shadow: 2048, tone: 1, split: 0.35, dof: 0.4, expo: 1.25, punch: 1.18, bloomTh: 1.55, vig: 0.32, ao: 1.1, rays: 0.9 },
  hd:    { pix: 1, palette: 0.0, outline: 0.0, dither: 0.012, shoulder: 0.25, sharp: 0.18, shadow: 2048, tone: 1, split: 0.35, dof: 0.55, expo: 1.25, punch: 1.18, bloomTh: 1.55, vig: 0.32, ao: 1.1, rays: 0.9 },
  low:   { pix: 4, palette: 0.65, outline: 0.55, dither: 0.05, shoulder: 0, sharp: 0, shadow: 0, tone: 0, split: 0, dof: 0 },
};
const saved = (() => { try { return JSON.parse(localStorage.getItem('kesarganj.roam') || '{}'); } catch { return {}; } })();
const S = Object.assign({ q: 'crisp', fov: 66, sens: 1, palette: null, pix: null }, saved);
if (Q.get('q')) S.q = Q.get('q');
if (Q.get('pix')) S.pix = Number(Q.get('pix'));
if (!PRESETS[S.q]) S.q = 'crisp';
const P0 = () => PRESETS[S.q];
const save = () => { try { localStorage.setItem('kesarganj.roam', JSON.stringify(S)); } catch { /* private mode */ } };
let PIX = S.pix || P0().pix;
const LOW = S.q === 'low';
const status = (s) => { $('load').textContent = s; };

// ---------- renderer at pixel resolution, CSS upscales with nearest ----------
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = !LOW; renderer.shadowMap.type = THREE.PCFShadowMap;   // r0.187 dropped PCFSoft; softness comes from shadow.radius
let IN_W = 2, IN_H = 2;
const camera = new THREE.PerspectiveCamera(S.fov, 1, 0.08, 400);
let post;
function resize() {
  IN_W = Math.max(160, Math.round(innerWidth / PIX)); IN_H = Math.max(90, Math.round(innerHeight / PIX));
  renderer.setSize(IN_W, IN_H, false);
  canvas.style.imageRendering = PIX >= 2 ? 'pixelated' : 'auto';
  if (post) post.uniforms.rs.value = 3 / PIX;
  camera.aspect = IN_W / IN_H; camera.updateProjectionMatrix();
  post?.resize(IN_W, IN_H);
}
resize(); addEventListener('resize', resize);

// ---------- world ----------
const scene = new THREE.Scene();
const hemi = new THREE.HemisphereLight('#bcd4ff', '#8a5a3a', 0.8); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff1d8', 2); sun.castShadow = !LOW;
const SH = P0().shadow || 512; sun.shadow.mapSize.set(SH, SH); sun.shadow.radius = 2.5;
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 220 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; scene.add(sun, sun.target);
const bounce = new THREE.DirectionalLight('#ffb27a', 0.9); bounce.position.set(2, 1.2, 10); scene.add(bounce);

status('painting walls');
await preloadPhotos();
status('raising the town');
buildTown(scene);
status('dressing the lanes');
await dressTown(scene);
{ const [ax, , az] = LANDMARKS.aaravHome.pos, [mx, , mz] = LANDMARKS.mandir.pos; dressInteriors(scene, -Math.atan2(mx - ax, az - mz)); }
status('raising the statue');
const shrine = buildShrine(scene);
buildLine(scene);
let hours = Number(Q.get('t') || 7.2), lastTod = -1;
// haze reaches past the plain now: fields fade out by ~460 m, the ridges are blended to it
// and takes some of the sun's colour, so distance reads warm at golden hour
const stretchFog = () => { if (scene.fog) { scene.fog.near = 70; scene.fog.far = 460; scene.fog.color.lerp(sun.color, 0.2); } };
setTimeOfDay(scene, sun, hemi, hours); stretchFog();

// the cast at home; they turn to you and talk when you come close
status('waking the cast');
const HOMES = {
  kabir: { pos: [0.15, 0, -2.35], idle: ['stand', 'sip', 'stand', 'think'] },
  vikram: { pos: [5.2, 6.3, -6.4], idle: ['stand', 'think', 'stand'] },
  rhea: { pos: [-16.4, 9.8, -7.6], idle: ['stand', 'think', 'stand'] },
  aarav: { pos: [-25.74, 0.36, -27.19], idle: ['stand', 'story', 'stand'] },
};
const cast = {};
for (const name of Object.keys(HOMES)) {
  try {
    const p = await loadCastPuppet(`/out/world/rig/${name}.vox.json`);
    p.root.position.set(...HOMES[name].pos); p.speech = []; p.root.userData.keep = true;
    p.track = [{ t: 0, pose: 'stand' }]; p.home = HOMES[name]; p.talking = false;
    scene.add(p.root); cast[name] = p;
  } catch { console.warn('missing rig', name); }
}

// life layer (wind, cloth, kites, birds, smoke), with our own looping townsfolk
const life = buildLife(scene, { duration: 6, townsfolk: false, camera: [{ pos: [0, 0, 0], look: [0, 0, 1] }] });
// leaf cards over every canopy (pixel-art leaves on flat planes)
console.info('leaf cards', addLeafCards(life, { density: LOW ? 8 : 18 }), addLeafCardsToModels(scene, { perM2: LOW ? 3 : 7 }));
const folks = [];
{
  let seed = 11; const R = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const routes = [[0, [-34, 2.4], [34, 2.4], 6], [0, [34, 0.9], [-34, 0.9], 5], [0, [-26, 6], [-4, 6], 2], [0, [-18, -39.6], [2, -39.6], 3], [1, [12, -23.2], [36, -23.2], 3], [0.3, [-21, 7.4], [-9, 7.4], 2]];
  for (const [y, a, b, n] of routes) for (let i = 0; i < n; i++) {
    const kind = KINDS[Math.floor(R() * KINDS.length)];
    const f = voxelPuppetFromDoc(makeTownsfolk(40 + folks.length, kind));
    const speed = (kind === 'kid' ? 1.35 : kind === 'elder' ? 0.8 : 1.1) * (0.9 + R() * 0.2);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), off = (R() - 0.5) * 0.5;
    // back and forth along the lane for a long while: one leg per crossing
    const path = []; let t = -R() * len / speed;
    for (let leg = 0; leg < 60; leg++) { path.push({ t, pos: leg % 2 ? [b[0], b[1] + off] : [a[0], a[1] + off] }); t += len / speed + 1.5 + R() * 3; }
    f.path = path; f.linear = true; f.root.position.y = y; f.root.userData.keep = true;
    if (kind === 'kid' || kind === 'elder') f.gait.stride = 0.8;
    scene.add(f.root); folks.push(f);
  }
}

// kettle steam at the tapri
const steamTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
const puffs = [];
for (const e of steamEmitters) for (let i = 0; i < 12; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, depthWrite: false }));
  s.userData = { e, phase: i / 12 }; scene.add(s); puffs.push(s);
}

const water = life.water ? makeWater(life.water) : null;
if (life.water) life.water.scale.x = 8;                        // the river runs on out of sight both ways

// pot plants: the scanned plants run to ~500k triangles each, a few pixels tall here.
// Swap in hand-built Indian pots (tulsi, money plant) in the toon style.
function potPlant(h, seed) {
  const g = new THREE.Group(), R = (k) => Math.abs(Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1;
  const terracotta = new THREE.MeshToonMaterial({ color: '#b5603c' }), band = new THREE.MeshToonMaterial({ color: '#efe2c4' });
  const ph = h * 0.32, pr = h * 0.2;
  const pot = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [pr * 0.7, 0], [pr, ph * 0.55], [pr * 0.95, ph * 0.9], [pr * 1.08, ph * 0.95], [pr * 1.05, ph], [0, ph]].map(([x, y]) => new THREE.Vector2(x, y)), 10), terracotta);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(pr * 0.99, pr * 0.93, ph * 0.08, 10), band); b.position.y = ph * 0.6;
  g.add(pot, b);
  const leafC = ['#4f7d3a', '#5f8a3a', '#3f6428'];
  if (R(1) < 0.5) {                                               // tulsi: dense bushy clusters
    for (let i = 0; i < 9; i++) { const l = new THREE.Mesh(new THREE.IcosahedronGeometry(h * (0.1 + R(i + 2) * 0.06), 0), new THREE.MeshToonMaterial({ color: leafC[i % 3] }));
      l.position.set((R(i + 9) - 0.5) * pr * 1.6, ph + h * (0.12 + R(i + 20) * 0.5), (R(i + 30) - 0.5) * pr * 1.6); l.scale.y = 1.3; g.add(l); }
  } else {                                                        // money plant / snake plant: strap leaves
    for (let i = 0; i < 9; i++) { const l = new THREE.Mesh(new THREE.ConeGeometry(h * 0.045, h * (0.45 + R(i + 3) * 0.35), 4), new THREE.MeshToonMaterial({ color: leafC[i % 3] }));
      const a = i / 9 * Math.PI * 2; l.position.set(Math.cos(a) * pr * 0.4, ph + h * 0.22, Math.sin(a) * pr * 0.4); l.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35); g.add(l); }
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  return g;
}
{
  const swap = [];
  scene.traverse((o) => { if (o.parent && o.name?.startsWith('potted_plant') && !swap.includes(o.parent)) swap.push(o.parent); });
  const piv = new Set(); for (const o of swap) { let p = o; while (p.parent && p.parent.type === 'Group' && !p.userData.sway) p = p.parent; piv.add(p.userData.sway ? p : o); }
  let n = 0;
  for (const p of piv) {
    const bb = new THREE.Box3().setFromObject(p); const h = bb.max.y - bb.min.y;
    const plant = potPlant(h, n++); plant.position.set((bb.min.x + bb.max.x) / 2, bb.min.y, (bb.min.z + bb.max.z) / 2);
    p.parent.add(plant); p.parent.remove(p);
  }
  console.info('pot plants swapped', n);
}

// ---------- post, weather, colliders, batching ----------
status('mixing the light');
const pr = P0();
post = await makePost(renderer, IN_W, IN_H, { ao: LOW ? 0 : 0.6, palette_mix: S.palette ?? pr.palette, outline: pr.outline, dither: pr.dither, shoulder: pr.shoulder, sharp: pr.sharp, rs: 3 / PIX,
  hdr: !LOW, tone: pr.tone, split: pr.split, dof: [8, 6, pr.dof], dof_auto: 1 });
const lanePuddles = []; for (let i = 0; i < 16; i++) lanePuddles.push([-30 + i * 4 + Math.sin(i * 7) * 1.5, 0, -1.8 + ((i * 37) % 9) * 0.5, 0.8 + (i % 3) * 0.5]);
const keepMats = new Set([...windowLights.map((w) => w.mat), ...fairyLights.map((f) => f.material)]);
console.info('materials', dedupeMaterials(scene, new Set(), keepMats));
sun.target.position.set(0, 0, 0);
// lamps, lit windows, fairy lights and flames run hot at night so only they bloom
// starting grade from the Antigravity look review (rounds 1-3 against the Cycles frames)
// then Claude rounds 1-5 toward the founder's references (painterly air, muted ground, vivid red accents)
const LOOK = { sun: 1.25, hemi: 0.62, bounce: 0.55, sat: 0.72, bloom: 0.55, grade: new THREE.Vector3(0.95, 1.0, 1.06),
  fog: 1.2, expo: 1.4, nightExpo: 0.62, gloss: 2.5, accent: 0.5, lift: 0.5, liftCol: [0.07, 0.075, 0.095], glow: 0.85, rain: 1, rays: 1.8, gi: 1.0, giHemi: 0.65 };
const glow = makeGlow(scene, { dynamic: [...windowLights.map((w) => w.mat), ...fairyLights.map((f) => f.material)], extra: shrine.flames.map((f) => f.material) });
glow.capture(); console.info('glow materials', glow.count());
// mist banks at the foot of the statue and along the causeway
const mist = makeMist(scene, [[4, 3, -118, 34, 0.5], [24, 3, -121, 30, 0.45], [14, 2.5, -112, 40, 0.4], [14, 6, -136, 50, 0.35],
  [8, 1.2, -62, 26, 0.3], [20, 1.2, -76, 26, 0.3], [-30, 1.5, -70, 60, 0.25], [50, 1.5, -66, 60, 0.25]]);
// baked bounce light (light-probe grids); off on the light preset
const probes = LOW || Q.get('gi') === '0' ? null : makeProbes(renderer, scene, { perFrame: Number(Q.get('giRate') || 2) });
const weather = makeWeather(scene, { sun, hemi, bounce, post, life, water, puddleSpots: lanePuddles, renderer });
status('unrolling the plain');
const horizon = makeHorizon(scene); widenSky(scene, camera);

const keep = new Set();
for (const k of ['leaves', 'swayers', 'cloths', 'flutters', 'bobs']) for (const it of life[k]) keep.add(it.o);
for (const k of life.kites) keep.add(k.g);                      // kites and birds fly: never batch them
for (const b of life.birds) keep.add(b.b);
for (const p of life.puffs) if (p.o || p.s) keep.add(p.o || p.s);
for (const f of shrine.flames) keep.add(f);
if (life.water) keep.add(life.water); if (life.sky) keep.add(life.sky);
scene.traverse((o) => { if (o.userData.keep) keep.add(o); });          // leaf-card trees, cast
status('laying the paths');
const col = collectColliders(scene, keep);
const batch = mergeStatic(scene, keep);
console.info('colliders', col.count, 'batched', batch);
// surface life: tint drift, grime and streaks so tiled textures stop repeating
console.info('detail materials', patchDetail(scene, (m) => { for (let p = m; p; p = p.parent) if (p.userData.keep) return true; return false; }));
// painted faces with eyes that follow you
const faces = []; for (const n in cast) { if (cast[n].is3d) continue; const f = attachFace(cast[n]); if (f) faces.push(f); }

// ---------- player ----------
const PLACES = [
  ['Tapri lane', [0.6, 0, 3.2], [0, -1]], ['Vikram’s verandah', [1.6, 6.3, -7.1], [1, 0]],
  ['Rhea’s room', [-16.3, 9.8, -10.0], [0.15, 1]], ['Aarav’s room', [-26.6, 0.36, -25.2], [0.3, -1]],
  ['Ghat', [-5, 0.1, -38.4], [-1, -0.25]], ['Mandir', [-15.5, 0.1, -37.5], [-1, -0.4]],
  ['Platform 2', [34, 1, -23.4], [-1, 0]], ['Clock tower chowk', [-9, 0, 4], [-0.6, 1]],
  ['Old causeway', [14, 0, -41.2], [0, -1]], ['Adiyogi grove', [14, 0, -104], [0, -1]],
];
const me = { p: new THREE.Vector3(...PLACES[0][1]), vy: 0, yaw: 0, pitch: 0, mode: 'fp', avatar: null, dist: 0, prev: new THREE.Vector3(), vel: new THREE.Vector2(), fly: false, tpDist: 3.0, zoom: 1, grounded: true, avatarFace: null };
const faceTo = ([dx, dz]) => Math.atan2(-dx, -dz);
me.yaw = faceTo(PLACES[0][2]);
function goTo(i) {
  const [, pos, dir] = PLACES[i]; me.p.set(pos[0], pos[1] + 0.4, pos[2]); me.vy = 0; me.yaw = faceTo(dir); me.pitch = 0;
  $('place').value = String(i);
}
let avatarName = null;
function setAvatar(name) {
  if (me.avatar) { scene.remove(me.avatar.root); me.avatar = null; me.avatarFace = null; }
  for (const n in cast) cast[n].root.visible = n !== name;
  avatarName = name;
  if (!name) { me.mode = 'fp'; return; }
  loadCastPuppet(`/out/world/rig/${name}.vox.json`).then((p) => { p.speech = []; p.track = [{ t: 0, pose: 'stand' }]; scene.add(p.root); me.avatar = p; me.avatarFace = p.is3d ? null : attachFace(p); me.mode = 'tp'; });
}

// input
const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT') return;
  if (e.target.tagName === 'INPUT') return;
  keys.add(e.code); startAudio();
  if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  if (e.code === 'Space' && !me.fly && me.grounded) { me.vy = 4.6; me.grounded = false; }
  if (e.code === 'KeyG') { me.fly = !me.fly; me.vy = 0; flash(me.fly ? 'Free camera: WASD, Q/E down/up, wheel speed' : 'Walking'); }
  if (e.code === 'KeyO') document.body.classList.toggle('photo');
  if (e.code === 'KeyN') { const n = sounds.nextScore(); if (n !== undefined) flash(n === 'music' ? 'Score: Indian Meditations' : n === 'music_alt' ? 'Score: Meditation Sitar' : 'Score off'); }
  if (e.code === 'Comma') $('settings').classList.toggle('show');
  if (e.code === 'KeyQ' && !me.fly) cycleQuality();
  if (e.code === 'KeyV') setAvatar(avatarName ? null : 'kabir');
  if (e.code === 'KeyC') { const names = Object.keys(cast); setAvatar(names[(names.indexOf(avatarName) + 1) % names.length]); }
  if (e.code === 'KeyT') clock.run = !clock.run;
  if (e.code === 'KeyK') rideTrain();
  if (e.code === 'BracketRight') hours = (hours + 0.5) % 24;
  if (e.code === 'BracketLeft') hours = (hours + 23.5) % 24;
  if (e.code === 'KeyM') amb.toggle();
  if (e.code === 'KeyH') $('help').classList.toggle('show');
  if (e.code === 'KeyP') goTo((Number($('place').value) + 1) % PLACES.length);
  if (e.code === 'KeyF') setWeather(ORDER[(ORDER.indexOf(weather.name) + 1) % ORDER.length]);
  const d = '123456'.indexOf(e.key); if (d >= 0) setWeather(ORDER[d]);
});
addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('click', () => { startAudio(); if (!('ontouchstart' in window)) canvas.requestPointerLock?.()?.catch?.(() => {}); });
// mouse look: pointer lock when allowed, otherwise drag with the button held
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas && !(e.buttons & 1 && e.target === canvas)) return;
  const k = 0.0026 * S.sens * Math.min(1, camera.fov / S.fov);
  me.yaw -= e.movementX * k; me.pitch = THREE.MathUtils.clamp(me.pitch - e.movementY * k, -1.45, 1.45);
});
// wheel: third person distance, first person zoom, free camera speed; right button holds a zoom
let flySpeed = 6, zoomHold = false;
canvas.addEventListener('wheel', (e) => {
  e.preventDefault(); const d = Math.sign(e.deltaY);
  if (me.fly) flySpeed = THREE.MathUtils.clamp(flySpeed * (d > 0 ? 0.8 : 1.25), 1, 60);
  else if (me.mode === 'tp' && me.avatar) me.tpDist = THREE.MathUtils.clamp(me.tpDist + d * 0.4, 1.0, 9);
  else me.zoom = THREE.MathUtils.clamp(me.zoom * (d > 0 ? 1.12 : 0.89), 0.3, 1.25);
}, { passive: false });
canvas.addEventListener('mousedown', (e) => { if (e.button === 2) zoomHold = true; });
addEventListener('mouseup', (e) => { if (e.button === 2) zoomHold = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
// touch: left half moves, right half looks
const touch = { move: null, look: null, mx: 0, mz: 0 };
canvas.addEventListener('touchstart', (e) => { startAudio(); for (const t of e.changedTouches) { if (t.clientX < innerWidth / 2) touch.move = { id: t.identifier, x: t.clientX, y: t.clientY }; else touch.look = { id: t.identifier, x: t.clientX, y: t.clientY }; } }, { passive: true });
canvas.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) {
  if (touch.move?.id === t.identifier) { touch.mx = THREE.MathUtils.clamp((t.clientX - touch.move.x) / 60, -1, 1); touch.mz = THREE.MathUtils.clamp((t.clientY - touch.move.y) / 60, -1, 1); }
  if (touch.look?.id === t.identifier) { me.yaw -= (t.clientX - touch.look.x) * 0.005; me.pitch = THREE.MathUtils.clamp(me.pitch - (t.clientY - touch.look.y) * 0.005, -1.2, 1.2); touch.look.x = t.clientX; touch.look.y = t.clientY; }
} }, { passive: true });
canvas.addEventListener('touchend', (e) => { for (const t of e.changedTouches) { if (touch.move?.id === t.identifier) { touch.move = null; touch.mx = touch.mz = 0; } if (touch.look?.id === t.identifier) touch.look = null; } });

// ---------- UI ----------
const amb = makeAmbience();
const sounds = makeSoundscape(amb);
function startAudio() { amb.start(); sounds.start(); }
// the local: comes in on the timetable; K rides the next one in from the driver's cab
const train = makeTrain(scene, sounds);
// everyone's day: jobs, homes, the tapri, cricket, streams (A* over a walk grid sampled from the colliders)
const nav = makeNav(col);
const routines = makeRoutines({ scene, nav, cast, train, sounds });
// after eleven: sadhus at the dhuni, and visitors over the water
const ritual = makeRitual({ scene, shrine, sounds });
const hhmm = (h) => `${String(Math.floor(h % 24)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
function endRide() { me.ride = false; me.p.set(14, 1.0, -22.6); me.vy = 0; me.vel.set(0, 0); me.yaw = faceTo([0, 1]); me.pitch = 0; flash('Platform 2, Kesarganj'); }
function rideTrain() {
  if (me.ride) { endRide(); return; }
  const s = train.where(hours);
  let a = ARR_NEXT(s);
  if (!(s.phase === 'arriving' && s.x > 120)) { a = train.nextArrival(hours); hours = (a - 0.9 + 0.004 + 24) % 24; }
  me.ride = true; me.fly = false; if (avatarName) setAvatar(null); me.yaw = faceTo([-1, 0]); me.pitch = -0.04;
  flash(`Riding the ${hhmm(a)} local into Kesarganj · K to get off`);
}
const ARR_NEXT = (s) => (s.k >= 0 ? train.ARRIVALS[s.k] : 0);
let flashT = 0;
function flash(msg) { $('toast').textContent = msg; $('toast').classList.add('show'); flashT = performance.now() + 2200; }
// settings panel
function applyQuality() {
  const pr = P0(); PIX = S.pix || pr.pix; resize();
  const u = post.uniforms; u.palMix.value = S.palette ?? pr.palette; u.outline.value = pr.outline; u.dith.value = pr.dither; u.shoulder.value = pr.shoulder; u.sharp.value = pr.sharp;
  u.tone.value = LOW ? 0 : pr.tone; u.split.value = pr.split; u.dof.value.z = pr.dof;
  for (const [k, n] of [['expo', 'expo'], ['punch', 'punch'], ['bloomTh', 'bloomTh'], ['vig', 'vig'], ['ao', 'aoK'], ['rays', 'rays']]) if (pr[k] !== undefined) u[n].value = pr[k];
  $('q').value = S.q; $('pix').value = PIX; $('pixv').textContent = PIX.toFixed(1); $('pal').value = u.palMix.value; save();
}
function cycleQuality() { const o = ['pixel', 'crisp', 'hd']; S.q = o[(o.indexOf(S.q) + 1) % o.length]; S.pix = null; S.palette = null; applyQuality(); flash(`Look: ${S.q}`); }
$('q').onchange = () => { S.q = $('q').value; S.pix = null; S.palette = null; applyQuality(); $('q').blur(); };
$('pix').oninput = () => { S.pix = Number($('pix').value); applyQuality(); };
$('pal').oninput = () => { S.palette = Number($('pal').value); applyQuality(); };
$('fov').value = S.fov; $('fov').oninput = () => { S.fov = Number($('fov').value); save(); };
$('sens').value = S.sens; $('sens').oninput = () => { S.sens = Number($('sens').value); save(); };
$('gear').onclick = () => $('settings').classList.toggle('show');
let thunderQ = 0; weather.onBolt = (d) => { thunderQ = d; amb.thunder(d); };
const clock = { run: true, speed: 1 / 50 };                    // game hours per real second
function setWeather(n) { weather.set(n); for (const b of document.querySelectorAll('[data-w]')) b.classList.toggle('on', b.dataset.w === n); }
for (const b of document.querySelectorAll('[data-w]')) b.onclick = () => { amb.start(); setWeather(b.dataset.w); };
PLACES.forEach(([n], i) => { const o = document.createElement('option'); o.value = String(i); o.textContent = n; $('place').append(o); });
$('place').onchange = () => { goTo(Number($('place').value)); $('place').blur(); };
for (const n of ['', ...Object.keys(cast)]) { const o = document.createElement('option'); o.value = n; o.textContent = n ? n[0].toUpperCase() + n.slice(1) : 'First person'; $('who').append(o); }
$('who').onchange = () => { setAvatar($('who').value || null); $('who').blur(); };
$('time').oninput = () => { hours = Number($('time').value); };
$('run').onclick = () => { clock.run = !clock.run; $('run').classList.toggle('on', clock.run); };
$('snd').onclick = () => { startAudio(); amb.toggle(); };
applyQuality();
setWeather(Q.get('w') || 'clear');
goTo(Number(Q.get('at') || 0));

// ---------- loop ----------
const tmp = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3();
let last = performance.now() / 1000, t = 0, fpsT = 0, frames = 0, nightV = 0;
const EYE = 1.58, STEP = 0.48;
function step(dt) {
  // movement in the look direction on the ground plane, with a little acceleration
  let ix = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + touch.mx;
  let iz = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) + touch.mz;
  const len = Math.hypot(ix, iz); if (len > 1) { ix /= len; iz /= len; }
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight'), slow = keys.has('KeyX') || keys.has('AltLeft');
  fwd.set(-Math.sin(me.yaw), 0, -Math.cos(me.yaw)); right.set(-fwd.z, 0, fwd.x);
  me.prev.copy(me.p);
  if (me.fly) {                                                    // free camera: no collisions, fly where you look
    const sp = flySpeed * (run ? 3 : slow ? 0.3 : 1) * dt;
    const lk = new THREE.Vector3(-Math.sin(me.yaw) * Math.cos(me.pitch), Math.sin(me.pitch), -Math.cos(me.yaw) * Math.cos(me.pitch));
    me.p.addScaledVector(lk, -iz * sp).addScaledVector(right, ix * sp);
    me.p.y += ((keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0)) * sp;
    const g = col.ground(me.p.x, me.p.z, me.p.y + 0.5); return g.y === -Infinity ? 0 : g.y;
  }
  const target = run ? 4.8 : slow ? 0.9 : 2.0;
  const want = new THREE.Vector2((fwd.x * -iz + right.x * ix) * target, (fwd.z * -iz + right.z * ix) * target);
  me.vel.lerp(want, 1 - Math.exp(-dt * (len ? 12 : 16)));
  const dx = me.vel.x * dt, dz = me.vel.y * dt;
  const tryMove = (x, z) => {
    const g = col.ground(x, z, me.p.y + STEP);
    if (g.water || g.y < me.p.y - 3) return false;                  // no walking into the river or off roofs
    if (col.blocked(x, z, Math.max(me.p.y, g.y))) return false;
    me.p.x = x; me.p.z = z; return true;
  };
  if (dx || dz) { if (!tryMove(me.p.x + dx, me.p.z + dz)) { tryMove(me.p.x + dx, me.p.z) || tryMove(me.p.x, me.p.z + dz); } }
  // ground follow: step up small rises, fall under gravity
  const g = col.ground(me.p.x, me.p.z, me.p.y + STEP);
  const gy = g.y === -Infinity ? 0 : g.y;
  if (me.vy <= 0 && gy >= me.p.y - 0.02) { me.p.y = gy; me.vy = 0; me.grounded = true; }
  else { me.vy -= 16 * dt; me.p.y = Math.max(gy, me.p.y + me.vy * dt); if (me.p.y === gy && me.vy <= 0) { me.vy = 0; me.grounded = true; } else me.grounded = false; }
  return gy;
}

function frame() {
  const now = performance.now() / 1000, dt = Math.min(0.05, now - last); last = now; t += dt;
  if (clock.run) hours = (hours + dt * clock.speed) % 24;
  $('time').value = hours.toFixed(2);
  const hh = Math.floor(hours), mm = Math.floor((hours % 1) * 60);
  $('clock').textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  train.update(dt, hours, nightV);
  if (me.ride) { me.prev.copy(me.p); train.cab(me.p); me.vy = 0; if (train.state?.phase === 'dwell') endRide(); }
  const gy = me.ride ? 1.0 : step(dt);

  // time of day (throttled; town.js caches the two sky textures)
  const todH = THREE.MathUtils.clamp(hours, 5.5, 18.95);
  if (Math.abs(todH - lastTod) > 0.03) {
    sun.target.position.set(0, 0, 0);
    setTimeOfDay(scene, sun, hemi, todH); stretchFog(); glow.capture(); lastTod = todH;
    // bounce comes back off the sunlit ground and walls, opposite the sun
    bounce.position.set(-sun.position.x, Math.max(2, sun.position.y * 0.15), -sun.position.z).normalize().multiplyScalar(10);
    weather.capture();
  }
  // shadows follow the player
  // snapped to shadow texels so edges do not crawl as you walk
  { const tx = 40 / sun.shadow.mapSize.x * 4; sun.target.position.set(Math.round(me.p.x / tx) * tx, 0, Math.round(me.p.z / tx) * tx); }

  // camera: first person at eye height, or behind the avatar
  const head = tmp.set(me.p.x, me.p.y + EYE, me.p.z);
  const look = new THREE.Vector3(-Math.sin(me.yaw) * Math.cos(me.pitch), Math.sin(me.pitch), -Math.cos(me.yaw) * Math.cos(me.pitch));
  const fovT = S.fov * (zoomHold ? 0.42 : me.zoom) * (me.fly ? 1 : 1 + Math.min(0.08, Math.hypot(me.vel.x, me.vel.y) / 60));
  if (Math.abs(camera.fov - fovT) > 0.05) { camera.fov += (fovT - camera.fov) * (1 - Math.exp(-dt * 12)); camera.updateProjectionMatrix(); }
  if (me.mode === 'tp' && me.avatar && !me.fly) {
    const a = me.avatar, moved = Math.hypot(me.p.x - me.prev.x, me.p.z - me.prev.z);
    me.dist += moved;
    // drive the rig's own distance-based gait with a two-point path
    a.path = [{ t: t - dt, pos: [me.prev.x, me.prev.z], d0: me.dist - moved }, { t: t + 1e-4, pos: [me.p.x, me.p.z] }]; a.path._d = true; a.linear = true;
    if (moved > 1e-4) a.face = Math.atan2(me.p.x - me.prev.x, me.p.z - me.prev.z);
    a.root.position.y = me.p.y;
    let d = me.tpDist; const back = look.clone().multiplyScalar(-1);
    for (let s = 0.4; s <= me.tpDist; s += 0.2) { const q = head.clone().addScaledVector(back, s); if (col.blocked(q.x, q.z, q.y - 1.0, 0.12, [1.0])) { d = Math.max(0.5, s - 0.3); break; } }
    camera.position.copy(head).addScaledVector(back, d).add(new THREE.Vector3(0, 0.25, 0));
    camera.lookAt(head.x + look.x, head.y + look.y * 0.8 + 0.05, head.z + look.z);
    a.update(t, camera); me.avatarFace?.update(t, camera);
  } else {
    // a gentle head bob while walking
    const bob = me.fly ? 0 : Math.sin(t * 9) * 0.025 * Math.min(1, Math.hypot(me.p.x - me.prev.x, me.p.z - me.prev.z) / dt / 1.4);
    camera.position.set(head.x, head.y + bob, head.z);
    camera.lookAt(head.x + look.x, head.y + bob + look.y, head.z + look.z);
  }

  // cast and townsfolk: the day's timetable, stories at the tapri, cricket, streams
  routines.update(t, dt, hours, camera);
  for (const f of faces) f.update(t, camera);
  for (const f of folks) { if (f.root.position.distanceTo(camera.position) < 60) f.update(t, camera); }
  life.update(t, camera);
  for (const s of puffs) {
    const k = (t * 0.35 + s.userData.phase) % 1, e = s.userData.e;
    s.position.set(e.x + Math.sin(k * 6 + s.userData.phase * 9) * 0.08 * k, e.y + k * 1.1, e.z);
    s.scale.setScalar(0.08 + k * 0.35); s.material.opacity = 0.55 * (1 - k) * Math.min(1, k * 6);
  }
  const indoor = col.ground(me.p.x, me.p.z, me.p.y + 7).y > me.p.y + 2;
  const { night } = weather.update(t, dt, hours, camera, gy);
  // look grade on top of weather (tuned against the Cycles renders; window.roam.look to adjust live)
  { const L = LOOK, u = post.uniforms;
    const giOn = probes && probes.done ? 1 : 0;   // once bounce light is baked, the flat sky fill and fake bounce step back
    sun.intensity *= L.sun; hemi.intensity *= L.hemi * (giOn ? L.giHemi : 1); bounce.intensity *= L.bounce * (giOn ? 0.4 : 1);
    u.sat.value *= L.sat; u.bloom.value *= L.bloom; u.grade.value.multiply(L.grade);
    if (scene.fog) { scene.fog.near *= L.fog; scene.fog.far *= L.fog; }
    if (u.tone.value > 0.5) u.expo.value = (L.expo ?? P0().expo ?? 1.6) * (1 + (L.nightExpo - 1) * night);
    detailUniforms.kgGloss.value = L.gloss;
    detailUniforms.kgSunDir.value.copy(sun.position).sub(sun.target.position).normalize(); detailUniforms.kgSunCol.value.copy(sun.color).multiplyScalar(1.15);
    detailUniforms.kgGlow.value = L.glow * (1 - night);
    u.rays.value *= L.rays; u.accent.value = L.accent; u.lift.value = L.lift; u.liftCol.value.setRGB(...L.liftCol);
    u.rainK.value = L.rain * weather.state.rain; u.time.value = t;
    if (probes) { probes.rebake(`${Math.round(hours * 2)}|${weather.name}`); probes.step(L.gi); } }
  glow.update(night, post.uniforms.tone.value); mist.update(t, night, weather.state.fog);
  horizon.update(scene); shrine.update(t, night); ritual.update(t, dt, hours, camera, night); nightV = night;
  amb.update(t, { rain: weather.state.rain, wind: weather.state.wind, night, hours, indoor });
  const spd = Math.hypot(me.p.x - me.prev.x, me.p.z - me.prev.z) / Math.max(dt, 1e-3);
  sounds.update(t, dt, { camera, hours, night, rain: weather.state.rain, indoor, walking: !me.fly && me.grounded && spd > 0.4, speed: spd,
    surface: weather.state.rain > 0.3 && !indoor ? 'foot_water' : me.p.y > 5 ? 'foot_wood' : 'foot_stone' });
  if (flashT && performance.now() > flashT) { $('toast').classList.remove('show'); flashT = 0; }
  post.aimSun(sun, camera);
  if (night > 0.5) post.uniforms.sunVis.value = 0;
  post.render(scene, camera);

  frames++; fpsT += dt;
  if (fpsT > 1) { $('fps').textContent = `${Math.round(frames / fpsT)} fps`; frames = 0; fpsT = 0; }
  requestAnimationFrame(frame);
}
$('load').remove();
requestAnimationFrame(frame);
window.roam = { probes, LOOK, sun, hemi, bounce, life, glow, mist, ritual, nav, routines, col, cast, folks, train, rideTrain, shrine, horizon, scene, renderer, camera, me, post, sounds, settings: S, applyQuality, weather, goTo, setAvatar, setWeather, get hours() { return hours; }, set hours(h) { hours = h; } };
