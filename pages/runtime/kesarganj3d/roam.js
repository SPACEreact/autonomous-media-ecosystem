// Roam Kesarganj: walk the whole town in the shot look (same toon town, voxel
// cast, life layer and pixel post pass), with a day/night clock, weather,
// ambience and teleports to every corner. Built to stay light: renders at the
// pixel-art resolution, batches static meshes, uses box colliders.
import * as THREE from 'three';
import { buildSetFx } from './set_fx.js?v=mx39670h';
import { makeChaiBucket, makeChaiCup, makeTowerShutter } from './chai_props.js?v=mx39670h';
import { makeNewspaper } from './newspaper.js?v=mx39670h';
import { buildTown, setTimeOfDay, sunSkyDir, syncSkyDome, steamEmitters, windowLights, fairyLights, LANDMARKS } from './town.js?v=mx39670h';
import { dressInteriors } from './decor.js?v=mx39670h';
import { preloadPhotos, dressTown, placePlayerBicycle } from './assets.js?v=mx39670h';
import { buildLife } from './life.js?v=mx39670h';
import { loadVoxelPuppet, voxelPuppetFromDoc } from './voxel.js?v=mx39670h';
import { makeTownsfolk, KINDS } from './townsfolk.js?v=mx39670h';
import { makePost } from './post.js?v=mx39670h';
import { collectColliders, mergeStatic, dedupeMaterials, mergeLocal } from './optimize.js?v=mx39670h';
import { makeWeather, ORDER } from './weather.js?v=mx39670h';
import { makeWater } from './water.js?v=mx39670h';
import { makeAmbience } from './audio.js?v=mx39670h';
import { patchDetail, detailUniforms } from './detail.js?v=mx39670h';
import { makeSoundscape } from './soundscape.js?v=mx39670h';
import { makeHorizon, widenSky, terrainHeight, RIVER } from './horizon.js?v=mx39670h';
import { makeImpostorForest } from './impostor_forest.js?v=mx39670h';
import { buildShrine } from './shrine.js?v=mx39670h';
import { buildLine, makeTrain } from './train.js?v=mx39670h';
import { makeNav } from './nav.js?v=mx39670h';
import { makeRoutines } from './routine.js?v=mx39670h';
import { makeRitual } from './ritual.js?v=mx39670h';
import { makeMist, makeGlow } from './atmos.js?v=mx39670h';
import { loadCastPuppet } from './cast3d.js?v=mx39670h';
import { addLeafCards, addLeafCardsToModels, batchFoliage, swayUniforms } from './foliage.js?v=mx39670h';
import { makeProbes } from './probes.js?v=mx39670h';
import { buildPixelFxWorld } from './pixelfx_world.js?v=mx39670h';
import { buildAnimals } from './animals.js?v=mx39670h';
import { buildGrass } from './grass.js?v=mx39670h';
import { installWorldTaste } from './world-taste-hook.js?v=mx39670h';

const Q = new URLSearchParams(location.search);
if (Q.get('hud') === '0') document.body.classList.add('photo');
const $ = (id) => document.getElementById(id);
// ---------- settings: quality preset, pixel size, view, sensitivity (saved locally) ----------
const PRESETS = {
  // tone 1: AgX over the HDR target with emissive-only bloom; split: teal shadows / amber highlights;
  // dof: max blur px of the centre-focused depth of field (the HD-2D diorama look)
  pixel: { pix: 3, palette: 0.65, outline: 0.55, dither: 0.05, shoulder: 0, sharp: 0, shadow: 1024, tone: 0, split: 0, dof: 0 },
  crisp: { pix: 2, palette: 0.28, outline: 0.42, dither: 0.025, shoulder: 0.22, sharp: 0.3, shadow: 1024, tone: 1, split: 0.28, dof: 0.4, expo: 1.25, punch: 1.18, bloomTh: 1.55, vig: 0.32, ao: 1.1, rays: 0.9 },
  hd:    { pix: 1, palette: 0.0, outline: 0.0, dither: 0.012, shoulder: 0.25, sharp: 0.18, shadow: 1024, tone: 1, split: 0.28, dof: 0.55, expo: 1.25, punch: 1.18, bloomTh: 1.55, vig: 0.32, ao: 1.1, rays: 0.9 },
  low:   { pix: 4, palette: 0.65, outline: 0.55, dither: 0.05, shoulder: 0, sharp: 0, shadow: 0, tone: 0, split: 0, dof: 0 },
};
const saved = (() => { try { return JSON.parse(localStorage.getItem('kesarganj.roam') || '{}'); } catch { return {}; } })();
const defaultQuality = matchMedia('(pointer: coarse)').matches ? 'low' : 'crisp';
const S = Object.assign({ q: defaultQuality, fov: 66, sens: 1, palette: null, pix: null }, saved);
if (Q.get('q')) S.q = Q.get('q');
if (Q.get('pix')) S.pix = Number(Q.get('pix'));
if (!Object.hasOwn(PRESETS, S.q)) S.q = defaultQuality;
const P0 = () => PRESETS[S.q];
const save = () => { try { localStorage.setItem('kesarganj.roam', JSON.stringify(S)); } catch { /* private mode */ } };
let PIX = S.pix || P0().pix;
const LOW = S.q === 'low';
const status = (s) => { $('load').textContent = s; };

// ---------- renderer at pixel resolution, CSS upscales with nearest ----------
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = !LOW; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
let shadowTick = 0, giTick = 0, drsAvg = 16, drsN = 0; const DRS = Q.get('drs') !== '0';   // r0.187 dropped PCFSoft; softness comes from shadow.radius
const lastShadowPos = new THREE.Vector3(1e9, 0, 0);
let IN_W = 2, IN_H = 2;
const camera = new THREE.PerspectiveCamera(S.fov, 1, 0.08, 400);
let post;
function resize() {
  IN_W = Math.max(160, Math.round(innerWidth / PIX)); IN_H = Math.max(90, Math.round(innerHeight / PIX));
  renderer.setSize(IN_W, IN_H, false);
  canvas.style.imageRendering = PIX >= 2 ? 'pixelated' : 'auto';
  if (post) post.uniforms.rs.value = 3 / PIX;
  camera.aspect = IN_W / IN_H; camera.updateProjectionMatrix();
  camera.userData.halfH = IN_H * 0.5;
  post?.resize(IN_W, IN_H);
}
resize(); addEventListener('resize', resize);

// ---------- world ----------
const scene = new THREE.Scene();
const hemi = new THREE.HemisphereLight('#bcd4ff', '#8a5a3a', 0.8); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff1d8', 2); sun.castShadow = !LOW;
const SH = P0().shadow || 512; sun.shadow.mapSize.set(SH, SH); sun.shadow.radius = 2.5;
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 140 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; scene.add(sun, sun.target);
const bounce = new THREE.DirectionalLight('#8daed4', 0.9); bounce.position.set(2, 1.2, 10); scene.add(bounce);

status('painting walls');
await preloadPhotos();
status('raising the town');
buildTown(scene);
const setFx = buildSetFx(scene);
let nextDust=0;
const towerShutter=makeTowerShutter(scene);
let shutterSettled=false;
const doors = [];
scene.traverse(o => { if(o.userData.door) doors.push(o); });
const doorPoint = new THREE.Vector3();
function nearbyDoor() {
  if (me.fly) return null;
  let nearest = null, distance = 2.2 ** 2;
  for (const door of doors) {
    const d = door.getWorldPosition(doorPoint).distanceToSquared(me.p);
    if (d < distance) { nearest = door; distance = d; }
  }
  return nearest;
}
function useDoor() {
  const node = nearbyDoor();
  if (node) {
    const door = node.userData.door;
    door.target = door.target ? 0 : door.swing;
  }
}
const lanePaper = makeNewspaper(scene);
lanePaper.paper.position.set(.245,1.105,-2.95);
lanePaper.paper.rotation.x = -Math.PI/2+.04;
lanePaper.shape(0,.94,.24);
const tapriChai = makeChaiBucket(scene);
tapriChai.basket.userData.keep=true;
tapriChai.rope.userData.keep=true;
const {cup:roamCup,stir:stirChai}=makeChaiCup(tapriChai.basket);
roamCup.position.set(.042,.024,0);
const ropeHigh=7.44;
let liftChai=false, chaiTravel=0, chaiStop=-10;
const studioChair=scene.getObjectByName('rhea-desk-chair');
const studioLight=scene.getObjectByName('rhea-laptop-light');
const chairFeet=new THREE.Vector3();
let chairPulled=false, chairDustAt=0;
const nearChair=()=>!me.fly&&studioChair.getWorldPosition(chairFeet).distanceToSquared(me.p)<1.52;
const nearChai=()=>!me.fly && Math.hypot(me.p.x-2.49,me.p.z+3.07)<1.75 &&
  (me.p.y<1.2 || Math.abs(me.p.y-6.3)<.8);
function useSet() {
  if (ridingBike) toggleBike();
  else if (nearbyDoor()) useDoor();
  else if (nearChai()) { liftChai=!liftChai; chaiStop=-1; }
  else if (nearChair()) chairPulled=!chairPulled;
  else {
    const tap=setFx.nearestTap(me.p);
    if(tap) setFx.toggleTap(tap);
    else if(canMount()) toggleBike();
  }
}
function updateChai(t,dt) {
  const prev=chaiTravel;
  chaiTravel=THREE.MathUtils.clamp(chaiTravel+(liftChai?dt/2.8:-dt/2.8),0,1);
  const p=THREE.MathUtils.smoothstep(chaiTravel,0,1);
  tapriChai.basket.position.y=THREE.MathUtils.lerp(1.25,6.93,p);
  tapriChai.basket.rotation.y=Math.sin(p*Math.PI)*.11;
  const ropeLow=tapriChai.basket.position.y+.32;
  tapriChai.rope.position.y=(ropeLow+ropeHigh)/2;
  tapriChai.rope.scale.y=ropeHigh-ropeLow;
  if(prev!==chaiTravel&&(chaiTravel===0||chaiTravel===1)) chaiStop=t;
  stirChai(t-chaiStop);
}
updateChai(0,0);
status('dressing the lanes');
const dressedTown = await dressTown(scene,{stream:true});
const bike=await placePlayerBicycle(scene);
const wheels=bike?['wheel-front','wheel-rear'].map(n=>bike.getObjectByName(n)).filter(Boolean):[];
let ridingBike=false, oldMode='fp', lastSpray=0;
const canMount=()=>bike&&!me.fly&&!me.ride&&bike.position.distanceToSquared(me.p)<1.5;
function toggleBike() {
  if(ridingBike) { ridingBike=false; me.mode=oldMode; return; }
  if(!canMount()) return;
  oldMode=me.mode;
  me.mode='fp';
  ridingBike=true;
  me.p.copy(bike.position);
}
{ const [ax, , az] = LANDMARKS.aaravHome.pos, [mx, , mz] = LANDMARKS.mandir.pos; dressInteriors(scene, -Math.atan2(mx - ax, az - mz)); }
status('raising the statue');
const shrine = buildShrine(scene);
buildLine(scene);
let hours = Number(Q.get('t') || 6.55);
// haze reaches past the plain now: fields fade out by ~460 m, the ridges are blended to it
// and takes some of the sun's colour, so distance reads warm at golden hour
const stretchFog = () => { if (scene.fog) { scene.fog.near = 70; scene.fog.far = 460; scene.fog.color.lerp(sun.color, 0.22); } };
setTimeOfDay(scene, sun, hemi, hours, 0); stretchFog();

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
    const p = await loadCastPuppet(new URL(`../../out/world/rig/${name}.vox.json`, import.meta.url).href);
    p.roamGait=true;
    p.root.position.set(...HOMES[name].pos); p.speech = []; p.root.userData.keep = true; p.root.userData.noBake = true;
    p.track = [{ t: 0, pose: 'stand' }]; p.home = HOMES[name]; p.talking = false;
    scene.add(p.root); cast[name] = p;
  } catch (err) { console.warn('missing rig', name, err?.message || err); }
}

// life layer (wind, cloth, kites, birds, smoke), with our own looping townsfolk
const life = buildLife(scene, { duration: 6, townsfolk: false, camera: [{ pos: [0, 0, 0], look: [0, 0, 1] }] });
// leaf cards over every canopy (pixel-art leaves on flat planes)
console.info('leaf cards', addLeafCards(life, { density: LOW ? 6 : 12, max: 140 }), addLeafCardsToModels(scene, { perM2: LOW ? 2 : 4, max: 900 }));
// canopies + cards batched per 24 m cell, wind sway on the GPU (was ~1,700 draws)
console.info('foliage batches', batchFoliage(scene, life));
const folks = [];
{
  let seed = 11; const R = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const routes = [[0, [-34, 2.4], [34, 2.4], 3], [0, [34, 0.9], [-34, 0.9], 3], [0, [-26, 6], [-4, 6], 1], [0, [-18, -39.6], [2, -39.6], 2], [1, [12, -23.2], [36, -23.2], 2], [0.3, [-21, 7.4], [-9, 7.4], 1]];
  for (const [y, a, b, n] of routes) for (let i = 0; i < n; i++) {
    const kind = KINDS[Math.floor(R() * KINDS.length)];
    const f = voxelPuppetFromDoc(makeTownsfolk(40 + folks.length, kind));
    const speed = (kind === 'kid' ? 1.35 : kind === 'elder' ? 0.8 : 1.1) * (0.9 + R() * 0.2);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), off = (R() - 0.5) * 0.5;
    // back and forth along the lane for a long while: one leg per crossing
    const path = []; let t = -R() * len / speed;
    for (let leg = 0; leg < 60; leg++) { path.push({ t, pos: leg % 2 ? [b[0], b[1] + off] : [a[0], a[1] + off] }); t += len / speed + 1.5 + R() * 3; }
    f.path = path; f.linear = true; f.root.position.y = y; f.root.userData.keep = true; f.root.userData.noBake = true;
    if (kind === 'kid' || kind === 'elder') f.gait.stride = 0.8;
    scene.add(f.root); folks.push(f);
  }
}

// kettle steam at the tapri (batched into one THREE.Points)
const steamTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
const steamMeta = [];
for (const e of steamEmitters) for (let i = 0; i < 12; i++) steamMeta.push({ e, phase: i / 12 });
const stN = steamMeta.length, stPos = new Float32Array(stN * 3), stSize = new Float32Array(stN), stAlpha = new Float32Array(stN);
const steamGeo = new THREE.BufferGeometry();
steamGeo.setAttribute('position', new THREE.BufferAttribute(stPos, 3));
steamGeo.setAttribute('aSize', new THREE.BufferAttribute(stSize, 1));
steamGeo.setAttribute('aAlpha', new THREE.BufferAttribute(stAlpha, 1));
const steamUni = { uMap: { value: steamTex }, uHalfH: { value: 360 } };
const steamPts = new THREE.Points(steamGeo, new THREE.ShaderMaterial({
  uniforms: steamUni, transparent: true, depthWrite: false,
  vertexShader: `attribute float aSize, aAlpha; uniform float uHalfH; varying float vA;
    void main(){ vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv; gl_PointSize = clamp(aSize * projectionMatrix[1][1] * uHalfH / max(-mv.z, 0.2), 1.0, 256.0); }`,
  fragmentShader: `uniform sampler2D uMap; varying float vA;
    void main(){ vec4 t = texture2D(uMap, gl_PointCoord); float a = t.a * vA; if (a < 0.01) discard; gl_FragColor = vec4(t.rgb, a); }`,
}));
steamPts.frustumCulled = false; steamPts.userData.keep = true; scene.add(steamPts);
const puffs = [{ o: steamPts }];

const water = life.water ? makeWater(life.water, scene) : null;
if (life.water) life.water.scale.x = 8;                        // the river runs on out of sight both ways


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
// starting grade from Antigravity + Claude look rounds 1-10 (with GI + wet glint + rain polish)
const LOOK = { sun: 1.48, hemi: 0.78, bounce: 0.22, sat: 0.72, bloom: 0.55, grade: new THREE.Vector3(0.91, 0.99, 1.12),
  fog: 1.2, expo: 1.56, nightExpo: 0.66, gloss: 2.4, accent: 0.16, lift: 0.56, liftCol: [0.075, 0.095, 0.135], glow: 1.05, rain: 2.6, rays: 1.15, gi: 1.0, giHemi: 0.54 };
const glow = makeGlow(scene, { dynamic: [...windowLights.map((w) => w.mat), ...fairyLights.map((f) => f.material)], extra: shrine.flames.map((f) => f.material) });
glow.capture(); console.info('glow materials', glow.count());
// mist banks at the foot of the statue and along the causeway
const mist = makeMist(scene, [[4, 3, -118, 34, 0.5], [24, 3, -121, 30, 0.45], [14, 2.5, -112, 40, 0.4], [14, 6, -136, 50, 0.35],
  [8, 1.2, -62, 26, 0.3], [20, 1.2, -76, 26, 0.3], [-30, 1.5, -70, 60, 0.25], [50, 1.5, -66, 60, 0.25]]);
// baked bounce light (light-probe grids); off on the light preset
const probes = LOW || Q.get('gi') === '0' ? null : makeProbes(renderer, scene, { perFrame: Number(Q.get('giRate') || 1) });
const weather = makeWeather(scene, { sun, hemi, bounce, post, life, water, puddleSpots: lanePuddles, renderer });
status('unrolling the plain');
const horizon = makeHorizon(scene, { impostorTrees: !LOW }); widenSky(scene, camera);
const impostorForest = LOW ? null : await makeImpostorForest(scene, { terrainHeight, river: RIVER, shrineAt: [14, -126], count: 2600 });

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
const batch = mergeStatic(scene, keep, 24, keepMats);
console.info('colliders', col.count, 'batched', batch);
// surface life: tint drift, grime and streaks so tiled textures stop repeating
console.info('detail materials', patchDetail(scene, (m) => { for (let p = m; p; p = p.parent) if (p.userData.keep) return true; return false; }));

// ---------- player ----------
const PLACES = [
  ['Tapri lane', [0.6, 0, 3.2], [0, -1]], ['Vikram’s verandah', [1.6, 6.3, -7.1], [1, 0]],
  ['Rhea’s room', [-16.3, 9.8, -10.0], [0.15, 1]], ['Aarav’s room', [-26.6, 0.36, -25.2], [0.3, -1]],
  ['Ghat', [-5, 0.1, -38.4], [-1, -0.25]], ['Mandir', [-15.5, 0.1, -37.5], [-1, -0.4]],
  ['Platform 2', [34, 1, -23.4], [-1, 0]], ['Clock tower chowk', [-9, 0, 4], [-0.6, 1]],
  ['Old causeway', [14, 0, -41.2], [0, -1]], ['Adiyogi grove', [14, 0, -104], [0, -1]],
  ['Kabir’s house', [-3.89,0,-14.25], [0,-1]],
  ['Vikram’s house', [6.11,0,-4.46], [0,-1]],
  ['Rhea’s house', [-12.88,0,-2.40], [0,-1]],
  ['Aarav’s family wing', [-33.84,0,-22.18], [0,-1]],
];
const me = { p: new THREE.Vector3(...PLACES[0][1]), vy: 0, yaw: 0, pitch: 0, mode: 'fp', avatar: null, dist: 0, prev: new THREE.Vector3(), vel: new THREE.Vector2(), fly: false, tpDist: 3.0, zoom: 1, grounded: true };
const faceTo = ([dx, dz]) => Math.atan2(-dx, -dz);
me.yaw = faceTo(PLACES[0][2]);
let timeScale = 1, wtLocked = false;
function goTo(i) {
  wtLocked = false;
  if(ridingBike) toggleBike();
  const [, pos, dir] = PLACES[i]; me.p.set(pos[0], pos[1] + 0.4, pos[2]); me.vy = 0; me.yaw = faceTo(dir); me.pitch = 0;
  $('place').value = String(i);
}
let avatarName = null;
function setAvatar(name) {
  if (me.avatar) { scene.remove(me.avatar.root); me.avatar = null; }
  for (const n in cast) cast[n].root.visible = n !== name;
  avatarName = name;
  if (!name) { me.mode = 'fp'; return; }
  loadCastPuppet(new URL(`../../out/world/rig/${name}.vox.json`, import.meta.url).href).then((p) => { p.roamGait=true; p.speech = []; p.track = [{ t: 0, pose: 'stand' }]; scene.add(p.root); me.avatar = p;  me.mode = 'tp'; });
}

// input
const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT') return;
  if (e.target.tagName === 'INPUT') return;
  keys.add(e.code); startAudio();
  if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  if (e.code === 'Space' && !ridingBike && !me.fly && me.grounded) { me.vy = 4.6; me.grounded = false; }
  if (e.code === 'KeyG') { if(ridingBike) toggleBike(); me.fly = !me.fly; me.vy = 0; flash(me.fly ? 'Free camera: WASD, Q/E down/up, wheel speed' : 'Walking'); }
  if (e.code === 'KeyE' && !e.repeat) useSet();
  if (e.code === 'KeyO') document.body.classList.toggle('photo');
  if (e.code === 'KeyN') { const n = sounds.nextScore(); if (n !== undefined) flash(n === 'music' ? 'Score: Indian Meditations' : n === 'music_alt' ? 'Score: Meditation Sitar' : 'Score off'); }
  if (e.code === 'Comma') $('settings').classList.toggle('show');
  if (e.code === 'KeyQ' && !me.fly) cycleQuality();
  if (e.code === 'KeyV' && !ridingBike) setAvatar(avatarName ? null : 'kabir');
  if (e.code === 'KeyC' && !ridingBike) { const names = Object.keys(cast); setAvatar(names[(names.indexOf(avatarName) + 1) % names.length]); }
  if (e.code === 'KeyT') clock.run = !clock.run;
  if (e.code === 'KeyK' && !ridingBike) rideTrain();
  if (e.code === 'BracketRight') hours = (hours + 0.5) % 24;
  if (e.code === 'BracketLeft') hours = (hours + 23.5) % 24;
  if (e.code === 'KeyM') amb.toggle();
  if (e.code === 'KeyH') $('help').classList.toggle('show');
  if (e.code === 'KeyP') goTo((Number($('place').value) + 1) % PLACES.length);
  if (e.code === 'KeyF') setWeather(ORDER[(ORDER.indexOf(weather.name) + 1) % ORDER.length]);
  const d = '123456'.indexOf(e.key); if (d >= 0) setWeather(ORDER[d]);
});
$('door').addEventListener('click', useSet);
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
function endTouch(event) {
  for (const contact of event.changedTouches) {
    if (touch.move?.id === contact.identifier) { touch.move = null; touch.mx = touch.mz = 0; }
    if (touch.look?.id === contact.identifier) touch.look = null;
  }
}
canvas.addEventListener('touchend', endTouch);
canvas.addEventListener('touchcancel', endTouch);

// ---------- UI ----------
const amb = makeAmbience();
const sounds = makeSoundscape(amb);
function startAudio() { amb.start(); sounds.start(); }
// the local: comes in on the timetable; K rides the next one in from the driver's cab
const train = makeTrain(scene, sounds);
console.info('train merged', mergeLocal(scene.getObjectByName('train')));
// everyone's day: jobs, homes, the tapri, cricket, streams (A* over a walk grid sampled from the colliders)
const nav = makeNav(col);
const routines = makeRoutines({ scene, nav, cast, train, sounds, col });
// after eleven: sadhus at the dhuni, and visitors over the water
const ritual = makeRitual({ scene, shrine, sounds });
status('planting grass, wildlife & pixelfx');
const grass = buildGrass(scene, { col, low: LOW });
const animals = await buildAnimals(scene, { col, nav });
const pixelfx = buildPixelFxWorld(scene, { shrine, weather, low: LOW });
shrine.setConeFlamesVisible(false);
console.info('beauty layer', { grass: grass.count, animals: animals.agents.length, pixelfx: pixelfx.instances.length });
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
let thunderQ = 0; weather.onBolt = (d) => { thunderQ = d; amb.thunder(d); pixelfx.triggerBolt(camera); };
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

const WT_CAMERAS = {
  hero:   { position: [1.8, 1.65, 3.8],   target: [-0.6, 1.5, -3.5] },
  ghat:   { position: [-3.2, 2.2, -33.5], target: [-12.5, 1.4, -44.0] },
  chowk:  { position: [-10.2, 2.1, 4.8],  target: [-15.0, 5.2, 12.0] },
  away:   { position: [-11.0, 1.8, -1.5], target: [6.0, 2.6, 1.5] },
  wide:   { position: [21.5, 17.5, 16.5], target: [-11.0, 2.8, -18.0] },
  motion: { position: [-6.5, 1.9, -35.5], target: [-11.0, 1.1, -42.5] },
};
const wtTarget = new THREE.Vector3();
installWorldTaste({
  camera,
  cameras: WT_CAMERAS,
  setTimeScale: (s) => { timeScale = s; },
  beforeShot: (name) => {
    wtLocked = true;
    clock.run = false;
    const c = WT_CAMERAS[name];
    if (c) wtTarget.set(...c.target);
    renderer.shadowMap.needsUpdate = true;
  },
});

// ---------- loop ----------
const tmp = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3();
let last = performance.now() / 1000, t = 0, fpsT = 0, frames = 0, nightV = 0, lastClock = '';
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
  const target = ridingBike ? (slow?1.4:5.0) : run ? 4.8 : slow ? 0.9 : 2.0;
  const want = new THREE.Vector2((fwd.x * -iz + right.x * ix) * target, (fwd.z * -iz + right.z * ix) * target);
  me.vel.lerp(want, 1 - Math.exp(-dt * (len ? 12 : 16)));
  const dx = me.vel.x * dt, dz = me.vel.y * dt;
  const tryMove = (x, z) => {
    const g = col.ground(x, z, me.p.y + STEP);
    if (g.water || g.y < me.p.y - 3) return false;                  // no walking into the river or off roofs
    if (col.blocked(x,z,Math.max(me.p.y,g.y),ridingBike?.32:.26)) return false;
    if(ridingBike) {
      if(Math.abs(g.y-me.p.y)>.22) return false;
      for(const sign of [-1,1]) {
        const px=x+Math.sin(bike.rotation.y)*sign*.58, pz=z+Math.cos(bike.rotation.y)*sign*.58;
        if(col.blocked(px,pz,g.y,.23,[.25,.62,.95])||col.ground(px,pz,g.y+.16).water) return false;
      }
    }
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
  const now = performance.now() / 1000;
  const elapsed = now - last;
  const dt = Math.min(0.05, elapsed) * timeScale;
  last = now;
  t += dt;
  if (clock.run) hours = (hours + dt * clock.speed) % 24;
  const hh = Math.floor(hours), mm = Math.floor((hours % 1) * 60);
  const clockStr = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  if (clockStr !== lastClock) { lastClock = clockStr; $('time').value = hours.toFixed(2); $('clock').textContent = clockStr; }
  train.update(dt, hours, nightV);
  if (me.ride) { me.prev.copy(me.p); train.cab(me.p); me.vy = 0; if (train.state?.phase === 'dwell') endRide(); }
  const gy = me.ride ? 1.0 : step(dt);

  // continuous sun arc every frame (smooth sky shader, shadows & lamps with zero stepped jumps)
  sun.target.position.set(0, 0, 0);
  bounce.intensity = 0.9;
  setTimeOfDay(scene, sun, hemi, hours, t); stretchFog(); glow.capture();
  bounce.position.set(-sun.position.x, Math.max(2, sun.position.y * 0.15), -sun.position.z).normalize().multiplyScalar(10);
  weather.capture();
  // shadows follow the player (or active world-taste camera target)
  // snapped to shadow texels so edges do not crawl as you walk
  { const sx = wtLocked ? wtTarget.x : me.p.x, sz = wtLocked ? wtTarget.z : me.p.z;
    const tx = 40 / sun.shadow.mapSize.x * 4; sun.target.position.set(Math.round(sx / tx) * tx, 0, Math.round(sz / tx) * tx); }

  if (!wtLocked) {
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
      a.update(t, camera);
    } else {
      // a gentle head bob while walking
      const bob = me.fly ? 0 : Math.sin(t * 9) * 0.025 * Math.min(1, Math.hypot(me.p.x - me.prev.x, me.p.z - me.prev.z) / Math.max(dt, 1e-4) / 1.4);
      camera.position.set(head.x, head.y + bob, head.z);
      camera.lookAt(head.x + look.x, head.y + bob + look.y, head.z + look.z);
    }
  }

  // cast and townsfolk: the day's timetable, stories at the tapri, cricket, streams
  routines.update(t, dt, hours, camera);
  for (const f of folks) { const d = f.root.position.distanceTo(camera.position); f.root.visible = d < 36; f.setShadow?.(d < 16); if (d < 34) f.update(t, camera); }   // far walkers are lost in the haze anyway
  life.update(t, camera);
  steamUni.uHalfH.value = camera.userData.halfH || IN_H * 0.5;
  for (let i = 0; i < stN; i++) {
    const s = steamMeta[i], k = (t * 0.35 + s.phase) % 1, e = s.e;
    stPos[i * 3] = e.x + Math.sin(k * 6 + s.phase * 9) * 0.08 * k;
    stPos[i * 3 + 1] = e.y + k * 1.1;
    stPos[i * 3 + 2] = e.z;
    stSize[i] = 0.08 + k * 0.35;
    stAlpha[i] = 0.55 * (1 - k) * Math.min(1, k * 6);
  }
  steamGeo.attributes.position.needsUpdate = true;
  steamGeo.attributes.aSize.needsUpdate = true;
  steamGeo.attributes.aAlpha.needsUpdate = true;
  const indoor = col.ground(me.p.x, me.p.z, me.p.y + 7).y > me.p.y + 2;
  const doorButton = $('door');
  const nearby = nearbyDoor();
  const canUseBucket=nearChai();
  const canMoveChair=nearChair();
  const bikeAction=ridingBike||canMount();
  const tapAction=!me.fly&&setFx.nearestTap(me.p);
  doorButton.hidden = !nearby && !canUseBucket && !canMoveChair && !bikeAction && !tapAction;
  if (nearby || canUseBucket || canMoveChair || bikeAction || tapAction) {
    const label = ridingBike ? 'Get off bicycle' : nearby ? (nearby.userData.door.target ? 'Close door' : 'Open door')
      : canUseBucket ? (liftChai ? 'Lower chai' : 'Raise chai')
        : canMoveChair ? (chairPulled ? 'Push in chair' : 'Pull out chair')
          : tapAction ? (setFx.tapRunning(tapAction)?'Close tap':'Open tap') : 'Ride bicycle';
    if (doorButton.textContent !== label) doorButton.textContent = label;
  }
  for (const node of doors) {
    const door=node.userData.door;
    const previous=door.angle;
    door.angle=THREE.MathUtils.damp(previous,door.target,13,dt);
    node.rotation.y=door.angle;
    node.updateMatrixWorld(true);
    if(nearby===node && door.target===0 && Math.abs(door.angle-previous)>.001 &&
       col.blocked(me.p.x,me.p.z,me.p.y,.23)) {
      node.rotation.y=door.angle=previous;
      node.updateMatrixWorld(true);
    }
  }
  const chairPrev=studioChair.position.z;
  const chairNext=THREE.MathUtils.damp(chairPrev,chairPulled?.60:.92,10,dt);
  studioChair.position.z=chairNext;
  studioChair.updateMatrixWorld(true);
  if (canMoveChair && col.blocked(me.p.x,me.p.z,me.p.y)) {
    studioChair.position.z=chairPrev;
    studioChair.updateMatrixWorld(true);
  } else if (Math.abs(chairPrev-chairNext)>.0015 && t>=chairDustAt) {
    studioChair.localToWorld(chairFeet.set(-.18,.03,-.18));
    setFx.dustAt(chairFeet.x,chairFeet.y,chairFeet.z,t,.30);
    chairDustAt=t+.22;
  }
  if(studioLight) studioLight.intensity=.36+.025*Math.sin(t*6);
  updateChai(t,dt);
  const { night } = weather.update(t, dt, hours, camera, gy);
  // look grade on top of weather (window.roam.LOOK adjusts it live)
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
    u.rainK.value = indoor ? 0 : L.rain * weather.state.rain; u.time.value = t;
    if (probes) { const gp = hours < 5.5 ? 'night' : hours < 9.5 ? 'morn' : hours < 16 ? 'day' : hours < 19 ? 'gold' : 'night';
      probes.rebake(`${gp}|${weather.name}`); if (++giTick % 6 === 0) probes.step(L.gi); probes.activate(camera.position); }
    swayUniforms.kgT.value = t; swayUniforms.kgWind.value = life.wind ?? 1; }
  if (lanePaper.paper.position.distanceToSquared(camera.position) < 100) lanePaper.shape(t,.94,.24);
  glow.update(night, post.uniforms.tone.value); mist.update(t, night, weather.state.fog);
  dressedTown.userData.updateVisibleProps(camera);
  horizon.update(scene); impostorForest?.update(t, { sun, sunDir: sunSkyDir, hemi, fog: scene.fog, wind: life.wind ?? 1 }); shrine.update(t, night); ritual.update(t, dt, hours, camera, night); nightV = night;
  grass.update(camera, me.p, weather.state.wet);
  animals.update(t, dt, camera, me.p);
  pixelfx.update(t, dt, camera, { hours, night, wind: weather.state.wind, rain: weather.state.rain, cloud: weather.state.cloud, storm: weather.state.storm, ritualActive: ritual.active });
  amb.update(t, { rain: weather.state.rain, wind: weather.state.wind, night, hours, indoor });
  const spd = Math.hypot(me.p.x - me.prev.x, me.p.z - me.prev.z) / Math.max(dt, 1e-3);
  if(ridingBike) {
    const dx=me.p.x-me.prev.x, dz=me.p.z-me.prev.z;
    bike.position.copy(me.p);
    if(spd>.15) {
      const heading=Math.atan2(dx,dz);
      const yaw=heading-bike.rotation.y;
      bike.rotation.y+=Math.atan2(Math.sin(yaw),Math.cos(yaw))*Math.min(1,dt*14);
      for(const wheel of wheels) wheel.rotation.x-=Math.hypot(dx,dz)/.31;
      const puddle=lanePuddles.some(([x,,z,r])=>Math.hypot(x-me.p.x,z-me.p.z)<r*.52);
      if(puddle&&weather.state.wet>.34&&t>=lastSpray) {
        setFx.sprayAt(me.p.x,me.p.y,me.p.z,Math.sin(heading),Math.cos(heading),t);
        lastSpray=t+.11;
      }
    }
  }
  if (!ridingBike && !me.fly && me.grounded && spd>.8 && weather.state.wet<.26 && me.p.y<.32 && t>=nextDust) {
    setFx.dustAt(me.p.x,me.p.y,me.p.z,t);
    nextDust=t+.37;
  }
  const shutterClose=hours>=18 || hours<6;
  towerShutter.rotation.y=THREE.MathUtils.damp(towerShutter.rotation.y,shutterClose?0:-1.1,3.5,dt);
  if(shutterClose && !shutterSettled && towerShutter.rotation.y>-.035) {
    setFx.dustAt(-15.55,11.05,10.6,t,.26);
    shutterSettled=true;
  } else if(!shutterClose) shutterSettled=false;
  setFx.update(t,camera,{rain:weather.state.rain,night,hour:hours});
  sounds.update(t, dt, { camera, hours, night, rain: weather.state.rain, indoor, walking: !ridingBike && !me.fly && me.grounded && spd > 0.4, speed: spd,
    surface: weather.state.rain > 0.3 && !indoor ? 'foot_water' : me.p.y > 5 ? 'foot_wood' : 'foot_stone' });
  if (flashT && performance.now() > flashT) { $('toast').classList.remove('show'); flashT = 0; }
  syncSkyDome(camera);
  post.aimSun(sun, camera, sunSkyDir);
  const sunUp = THREE.MathUtils.smoothstep(sunSkyDir.y, -0.02, 0.14);
  post.uniforms.sunVis.value *= sunUp * (1 - night);
  // shadows every 4th frame (or on large movement / train ride)
  { shadowTick = (shadowTick + 1) % 4;
    const drawShadow = shadowTick === 0 || me.p.distanceToSquared(lastShadowPos) > 0.1225 || me.ride;
    renderer.shadowMap.needsUpdate = drawShadow;
    if (drawShadow) lastShadowPos.copy(me.p); }
  post.render(scene, camera);
  // dynamic resolution (safety net for slower GPUs): ease the HD render scale up to 1.4 only below ~42 fps (allows 48 Hz panels to stay 1.0x crisp)
  if (DRS && P0().pix <= 2 && !S.pix) {
    drsAvg = drsAvg * 0.95 + elapsed * 1000 * 0.05;
    if (++drsN > 45) { drsN = 0; const base = P0().pix, cur = PIX;
      const nxt = drsAvg > 24.0 ? Math.min(base * 1.4, cur + 0.1) : drsAvg < 19.5 ? Math.max(base, cur - 0.05) : cur;
      if (Math.abs(nxt - cur) > 0.01) { PIX = nxt; resize(); } }
  }

  frames++; fpsT += elapsed;
  if (fpsT > 1) {
    const extra = Q.get('stats') ? ` ·${post.stats.calls}c ·${Math.round(post.stats.tris / 1000)}k` : '';
    $('fps').textContent = `${Math.round(frames / fpsT)} fps${Math.abs(PIX - P0().pix) > 0.01 ? ` ·${PIX.toFixed(2)}x` : ''}${extra}`;
    frames = 0; fpsT = 0;
  }
  requestAnimationFrame(frame);
}
$('load').remove();
requestAnimationFrame(frame);
window.roam = { impostorForest, wtUnlock: () => { wtLocked = false; }, get propState() { return { chaiTravel, liftChai, chairPulled, ridingBike }; }, beauty: { grass, animals, pixelfx }, probes, LOOK, sun, hemi, bounce, life, glow, mist, ritual, nav, routines, col, cast, folks, train, rideTrain, shrine, horizon, scene, renderer, camera, me, post, sounds, settings: S, applyQuality, weather, goTo, setAvatar, setWeather, get hours() { return hours; }, set hours(h) { hours = h; } };
