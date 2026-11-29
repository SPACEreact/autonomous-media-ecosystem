// Stage: loads a shot JSON, builds the town, places puppets, animates the
// camera, and renders deterministic frames through a pixel-art post pass.
// window.stageReady resolves when loaded; window.renderFrame(i) draws frame i.
import * as THREE from 'three';
import { buildTown, setTimeOfDay, steamEmitters, windowLights, fairyLights, LANDMARKS } from './town.js?v=mx1whenc';
import { makeGlow } from './atmos.js?v=mx1whenc';
import { loadCastPuppet } from './cast3d.js?v=mx1whenc';
import { addLeafCards, addLeafCardsToModels, batchFoliage, swayUniforms } from './foliage.js?v=mx1whenc';
import { loadVoxelPuppet } from './voxel.js?v=mx1whenc';
import { buildLife } from './life.js?v=mx1whenc';
import { preloadPhotos, dressTown } from './assets.js?v=mx1whenc';
import { makePost } from './post.js?v=mx1whenc';
import { makeWater } from './water.js?v=mx1whenc';
import { dressInteriors } from './decor.js?v=mx1whenc';

const smooth = (k) => k * k * (3 - 2 * k);
const params = new URLSearchParams(location.search);
const shot = await (await fetch(params.get('shot'))).json();
const OUT_W = shot.output?.[0] ?? 1080, OUT_H = shot.output?.[1] ?? 1920;
const PIX = shot.pixel_scale ?? 3;                // 1080x1920 / 3 = 360x640 internal
const IN_W = Math.round(OUT_W / PIX), IN_H = Math.round(OUT_H / PIX);

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setSize(OUT_W, OUT_H, false); renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, OUT_W / OUT_H, 0.1, 400);
const hemi = new THREE.HemisphereLight('#bcd4ff', '#8a5a3a', 0.8); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff1d8', 2); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 200 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.025; scene.add(sun); scene.add(sun.target);
// warm low bounce from the sunlit lane, no shadows: keeps camera-facing fronts readable
const bounce = new THREE.DirectionalLight('#ffb27a', shot.bounce ?? 0.9); bounce.position.set(2, 1.2, 10); scene.add(bounce);
await preloadPhotos();
buildTown(scene);
await dressTown(scene);
// lived-in rooms, tactile floors and painted wall ads (shot.decor: false for the bare sets)
if (shot.decor !== false) { const [ax, , az] = LANDMARKS.aaravHome.pos, [mx, , mz] = LANDMARKS.mandir.pos; dressInteriors(scene, -Math.atan2(mx - ax, az - mz)); }
setTimeOfDay(scene, sun, hemi, shot.time_of_day ?? 17);
// keep the shadow frustum centred where the shot happens
const sc = shot.shadow_center ?? [shot.camera[0].look[0], 0, shot.camera[0].look[2]];
sun.target.position.set(...sc); sun.position.add(sun.target.position);
const se = shot.shadow_extent ?? 30;
Object.assign(sun.shadow.camera, { left: -se, right: se, top: se, bottom: -se }); sun.shadow.camera.updateProjectionMatrix();
hemi.intensity *= shot.hemi ?? 1; sun.intensity *= shot.sun ?? 1;

// steam: soft billboard puffs rising from emitters with deterministic phases
const steamTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'); const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c);
})();
const puffs = [];
for (const e of steamEmitters) for (let i = 0; i < 14; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, depthWrite: false }));
  s.userData = { e, phase: i / 14 }; scene.add(s); puffs.push(s);
}

// puppets
const actors = [];
for (const a of shot.actors ?? []) {
  // shot.cast3d: false keeps the voxel bodies; otherwise a rigged 3D body is used when one exists
  const p = shot.cast3d === false ? await loadVoxelPuppet(a.rig) : await loadCastPuppet(a.rig);
  const anchor = a.anchor ? LANDMARKS[a.anchor].pos : [0, 0, 0];
  p.root.position.set(anchor[0] + a.pos[0], a.pos[1], anchor[2] + a.pos[2]);
  if (a.path) p.path = a.path.map((k) => ({ t: k.t, pos: [anchor[0] + k.pos[0], anchor[2] + k.pos[1]] }));
  if (a.face !== undefined) p.face = a.face;
  p.track = a.track ?? p.track;
  if (a.tint) p.tint.set(a.tint);
  if (a.speech) p.speech = a.speech;
  scene.add(p.root); actors.push(p);
}

const life = buildLife(scene, shot);
if (shot.leaf_cards !== false) { addLeafCards(life); addLeafCardsToModels(scene); batchFoliage(scene, life); }

// river shader (shot.water: false keeps the old textured plane)
const water = life.water && shot.water !== false ? makeWater(life.water) : null;
const H = shot.time_of_day ?? 17, night = Math.max(smooth(Math.min(1, Math.max(0, (H - 18.7) / 1.2))), 1 - smooth(Math.min(1, Math.max(0, (H - 4.6) / 1.1))));

// pixel post (post.js, shared with roam): low-res target, AO, DOF, outline, palette, bloom, rays
// shot.tone: "agx" renders HDR through AgX with emissive-only bloom; shot.split: teal/amber split tone
const AGX = shot.tone === 'agx';
const post = await makePost(renderer, IN_W, IN_H, { palette_mix: shot.palette_mix, outline: shot.outline, bloom: shot.bloom, rays: shot.rays, ao: shot.ao, dof: shot.dof,
  hdr: AGX, tone: AGX ? 1 : 0, exposure: shot.exposure, bloom_threshold: shot.bloom_threshold, split: shot.split });
if (AGX) { const glow = makeGlow(scene, { dynamic: [...windowLights.map((w) => w.mat), ...fairyLights.map((f) => f.material)] }); glow.capture(); glow.update(night); }

function cameraAt(t) {
  const ks = shot.camera; let i = 0;
  while (i + 1 < ks.length && ks[i + 1].t <= t) i++;
  const a = ks[i], b = ks[Math.min(i + 1, ks.length - 1)];
  const ease = shot.ease === 'linear' ? (x) => x : smooth;           // linear: steady trailer drifts
  const k = shot.cuts ? 0 : (b.t > a.t ? ease(Math.min(1, (t - a.t) / (b.t - a.t))) : 0);
  const v = (x, y) => x.map((n, j) => n + (y[j] - n) * k);
  // per-key dof [focus_m, range_m, max_px] interpolates for rack focus
  const dof = a.dof ? (b.dof ? v(a.dof, b.dof) : a.dof) : null;
  return { pos: v(a.pos, b.pos), look: v(a.look, b.look), fov: a.fov + ((b.fov ?? a.fov) - a.fov) * k, dof };
}

const FPS = shot.fps ?? 24;
window.shotInfo = { frames: Math.round((shot.duration ?? 4) * FPS), fps: FPS, name: shot.name, size: [OUT_W, OUT_H] };
window.renderFrame = (i) => {
  const t = i / FPS;
  const c = cameraAt(t);
  camera.position.set(...c.pos); camera.lookAt(...c.look); camera.fov = c.fov; camera.updateProjectionMatrix();
  if (c.dof) post.uniforms.dof.value.set(...c.dof);
  for (const p of actors) p.update(t, camera);
  life.update(t, camera); swayUniforms.kgT.value = t; swayUniforms.kgWind.value = life.wind ?? shot.wind ?? 1;
  for (const s of puffs) {
    const k = (t * 0.35 + s.userData.phase) % 1;
    const e = s.userData.e;
    s.position.set(e.x + Math.sin(k * 6 + s.userData.phase * 9) * 0.08 * k, e.y + k * 1.1, e.z);
    s.scale.setScalar(0.08 + k * 0.35); s.material.opacity = 0.55 * (1 - k) * Math.min(1, k * 6);
  }
  if (water) water.update(t, { scene, sun, night, sky: scene.fog.color.clone().lerp(new THREE.Color('#ffffff'), 0.15) });
  post.aimSun(sun, camera);
  post.render(scene, camera);
  return renderer.domElement.toDataURL('image/png');
};
window.stageReady = true;
