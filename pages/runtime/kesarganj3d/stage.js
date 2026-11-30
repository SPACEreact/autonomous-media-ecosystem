// Stage: loads a shot JSON, builds the town, places puppets, animates the
// camera, and renders deterministic frames through a pixel-art post pass.
// window.stageReady resolves when loaded; window.renderFrame(i) draws frame i.
import * as THREE from 'three';
import { buildTown, setTimeOfDay, steamEmitters, windowLights, fairyLights, LANDMARKS } from './town.js?v=mx31b7me';
import { makeGlow } from './atmos.js?v=mx31b7me';
import { loadCastPuppet } from './cast3d.js?v=mx31b7me';
import { addLeafCards, addLeafCardsToModels, batchFoliage, swayUniforms } from './foliage.js?v=mx31b7me';
import { loadVoxelPuppet } from './voxel.js?v=mx31b7me';
import { buildLife } from './life.js?v=mx31b7me';
import { preloadPhotos, dressTown } from './assets.js?v=mx31b7me';
import { makePost } from './post.js?v=mx31b7me';
import { makeWater } from './water.js?v=mx31b7me';
import { collectColliders } from './optimize.js?v=mx31b7me';
import { makeWeather } from './weather.js?v=mx31b7me';
import { buildSetFx } from './set_fx.js?v=mx31b7me';
import { setUpChai } from './ek_chai.js?v=mx31b7me';
import { dressInteriors } from './decor.js?v=mx31b7me';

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
  if (a.speech_levels) {
    const { start, rate, mouth } = a.speech_levels;
    const updateFace = p.updateFace.bind(p);
    p.updateFace = (t) => {
      updateFace(t);
      const frame = (t - start) * rate;
      const i = Math.floor(frame);
      const first = mouth[i] ?? 0;
      const next = mouth[i + 1] ?? 0;
      p.faceState.open = THREE.MathUtils.lerp(first, next, frame - i);
    };
  }
  if (shot.name === 'ek_chai' && !p.mh) throw new Error('Expected current founder model: ' + a.id);
  scene.add(p.root); actors.push(p);
}

// The blocking check uses the same solids as walk mode, sampled along each authored path.
window.checkShotBlocking = () => {
  const solids = collectColliders(scene);
  const findings = [];
  for (const [i,actor] of actors.entries()) {
    if (!actor.path) continue;
    const y=shot.actors[i].pos[1];
    for (let k=1;k<actor.path.length;k++) {
      const a=actor.path[k-1], b=actor.path[k];
      const n=Math.ceil(Math.hypot(b.pos[0]-a.pos[0],b.pos[1]-a.pos[1])/.08);
      for(let j=1;j<=n;j++) {
        const f=j/n, x=THREE.MathUtils.lerp(a.pos[0],b.pos[0],f), z=THREE.MathUtils.lerp(a.pos[1],b.pos[1],f);
        if(solids.blocked(x,z,y,.17,[.48,1.05,1.55])) {
          findings.push({actor:shot.actors[i].id,segment:k,position:[x,y,z],time:THREE.MathUtils.lerp(a.t,b.t,f)});
          break;
        }
      }
    }
  }
  return findings;
};

const setFx=buildSetFx(scene);
for(const tap of shot.running_taps??[]) setFx.toggleTap(tap);
const playChai = shot.name === 'ek_chai' ? setUpChai(scene, actors, shot.props_timeline, setFx) : null;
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
let shotWeather=null;
if(shot.weather) {
  sun.position.sub(sun.target.position);
  shotWeather=makeWeather(scene,{sun,hemi,bounce,post,life,water,renderer,
    puddleSpots:[[2.5,.012,-1.2,1.6],[-8.2,.012,1.5,1.8],[-13.1,.012,5.9,1.98]]});
  sun.position.add(sun.target.position);
  shotWeather.set(shot.weather);
  shotWeather.setWet(shot.wet ?? .76);
}
const stageRoof=shotWeather?collectColliders(scene):null;
let previousFrame;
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
  const focus=playChai?.(t,camera);
  if(focus!=null && c.dof) post.uniforms.dof.value.x=focus;
  if(shotWeather) {
    const dt=previousFrame===i-1?1/FPS:6;
    const floor=stageRoof.ground(camera.position.x,camera.position.z,camera.position.y+.1);
    const roof=stageRoof.ground(camera.position.x,camera.position.z,camera.position.y+8);
    shotWeather.update(t,dt,H,camera,Number.isFinite(floor.y)?floor.y:0);
    post.uniforms.rainK.value=roof.y>camera.position.y+.28?0:shotWeather.state.rain*2.6;
    post.uniforms.time.value=t;
  }
  previousFrame=i;
  setFx.update(t,camera,{rain:shotWeather?.state.rain ?? 0,night,hour:H});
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
