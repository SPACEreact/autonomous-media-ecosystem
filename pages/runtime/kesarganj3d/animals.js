// Rigged animated wildlife for Kesarganj using Polyfork CC-BY skeletal GLBs:
// cows, goats, street dogs, cats, pecking/scatter pigeons, and perching/flying crows.
// Every animal drives its real THREE.AnimationMixer with stride-matched Walk/Run speed,
// crossFaded Idle/Lounge/Fly clips, and smooth terrain grounding.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import * as TX from './textures.js?v=mx31b7me';

const PF = new URL('../../out/assets/polyfork/models/', import.meta.url).href;
const SPECIES = ['cow', 'dog', 'cat', 'goat', 'crow', 'pigeon'];
const DEFAULT_STRIDE = { cow: 0.47, dog: 0.29, cat: 0.133, goat: 0.39, crow: 0.115, pigeon: 0.07 };

function makeToonTint(mat, tint) {
  const col = mat.color ? mat.color.clone() : new THREE.Color('#ffffff');
  if (tint) col.multiply(new THREE.Color(tint));
  return new THREE.MeshToonMaterial({
    color: col,
    map: mat.map || null,
    vertexColors: !!mat.vertexColors,
    transparent: !!mat.transparent,
    opacity: mat.opacity ?? 1,
    alphaTest: mat.alphaTest || (mat.map && mat.transparent ? 0.5 : 0),
    side: mat.side,
    gradientMap: TX.toonRamp(),
  });
}

function playClip(a, name, timeScale = 1, fade = 0.35) {
  const next = a.actions[name] || a.actions.Idle || Object.values(a.actions)[0];
  if (!next) return;
  next.timeScale = timeScale;
  if (a.curAction === next) return;
  next.reset().setEffectiveWeight(1).play();
  if (a.curAction) a.curAction.crossFadeTo(next, fade, true);
  a.curAction = next;
}

export async function buildAnimals(scene, { col } = {}) {
  const root = new THREE.Group();
  root.name = 'kesarganj_animals';
  root.userData.keep = true;
  root.userData.noBake = true;
  scene.add(root);

  const loader = new GLTFLoader();
  const bank = new Map();
  await Promise.all(SPECIES.map(async (sp) => {
    try {
      const gltf = await loader.loadAsync(`${PF}${sp}-base.glb`);
      bank.set(sp, gltf);
    } catch (e) {
      console.warn('missing animal rig', sp, e?.message || e);
    }
  }));

  const agents = [];

  function spawn({
    sp, height, tint = null, pos, rotY = 0, shadow = true,
    mode = 'patrol', waypoints = null, speed = 0.75, idleMin = 3, idleMax = 7,
    flyHeight = 0, flyRadius = 8, flySpeed = 0.45, groundSnap = true, phase = 0,
  }) {
    const gltf = bank.get(sp);
    if (!gltf) return null;
    const obj = SkeletonUtils.clone(gltf.scene);
    const box = new THREE.Box3().setFromObject(obj);
    const sz = box.getSize(new THREE.Vector3());
    const scale = height / Math.max(sz.y, 1e-3);
    obj.scale.setScalar(scale);

    // Normalize feet cleanly onto local y=0 centered in XZ inside pivot
    obj.position.set(
      -(box.min.x + sz.x / 2) * scale,
      -box.min.y * scale,
      -(box.min.z + sz.z / 2) * scale,
    );

    const pivot = new THREE.Group();
    pivot.position.set(...pos);
    pivot.rotation.y = rotY;
    pivot.userData.keep = true;
    pivot.userData.noBake = true;
    pivot.name = `animal_${sp}_${agents.length}`;
    pivot.add(obj);
    root.add(pivot);

    obj.traverse((m) => {
      if (!m.isMesh) return;
      const ms = Array.isArray(m.material) ? m.material : [m.material];
      const toon = ms.map((s) => makeToonTint(s, tint));
      m.material = Array.isArray(m.material) ? toon : toon[0];
      m.castShadow = shadow;
      m.receiveShadow = true;
      if (m.isSkinnedMesh) m.frustumCulled = false;
    });

    const mixer = new THREE.AnimationMixer(obj);
    const actions = {};
    const strides = {};
    for (const clip of gltf.animations || []) {
      actions[clip.name] = mixer.clipAction(clip);
      const rawStride = clip.userData?.stride || DEFAULT_STRIDE[sp] || 0.3;
      strides[clip.name] = rawStride * scale;
    }

    const a = {
      sp, pivot, obj, scale, mixer, actions, strides, curAction: null,
      mode, waypoints: waypoints || [pos], wpIdx: 0, speed,
      idleMin, idleMax, state: 'idle', timer: 1 + (phase % 3),
      flyHeight, flyRadius, flySpeed, groundSnap,
      center: new THREE.Vector3(...pos),
      heading: rotY, phase,
      startPos: new THREE.Vector3(...pos),
    };
    const startClip = (mode === 'lounge' && actions.Lounge) ? 'Lounge'
      : (mode === 'fly_circle' && actions.Fly) ? 'Fly'
      : 'Idle';
    playClip(a, startClip, 1, 0);
    mixer.update((phase * 0.7) % 3);
    agents.push(a);
    return a;
  }

  // ---- Cast of 17 animated Kesarganj animals ----
  // 3 Cows (bazaar lane stroller, riverbank grazer, Shiva meadow cow)
  spawn({
    sp: 'cow', height: 1.38, tint: '#f3ede2', pos: [-7.5, 0, 2.1], rotY: 1.1, phase: 0.4,
    waypoints: [[-10.5, 0, 2.2], [-3.8, 0, 2.3], [3.5, 0, 2.0], [-5.2, 0, 1.9]],
    speed: 0.55, idleMin: 4, idleMax: 9,
  });
  spawn({
    sp: 'cow', height: 1.42, tint: '#c89b72', pos: [4.2, 0, -37.2], rotY: -0.6, phase: 2.1,
    waypoints: [[0.5, 0, -37.4], [6.8, 0, -36.5], [10.2, 0, -37.6], [3.2, 0, -38.1]],
    speed: 0.52, idleMin: 4, idleMax: 8,
  });
  spawn({
    sp: 'cow', height: 1.40, tint: '#dfd6ca', pos: [9.5, 0, -106], rotY: 0.4, phase: 4.3,
    waypoints: [[5.5, 0, -106], [12.5, 0, -104], [20.5, 0, -108], [14.0, 0, -110]],
    speed: 0.54, idleMin: 5, idleMax: 10,
  });

  // 3 Goats (Clock Tower chowk, Aarav lane, East riverbank grass)
  spawn({
    sp: 'goat', height: 0.72, tint: '#ebe3d5', pos: [-20.4, 0, 14.0], rotY: 2.1, phase: 1.1,
    waypoints: [[-20.8, 0, 14.2], [-18.5, 0, 16.5], [-13.2, 0, 16.8], [-19.4, 0, 11.4]],
    speed: 0.65, idleMin: 2.5, idleMax: 6,
  });
  spawn({
    sp: 'goat', height: 0.70, tint: '#b59272', pos: [-28.5, 0, -18.0], rotY: 0.3, phase: 3.4,
    waypoints: [[-29.2, 0, -18.5], [-24.5, 0, -15.5], [-22.2, 0, -19.2], [-27.0, 0, -21.5]],
    speed: 0.62, idleMin: 3, idleMax: 6.5,
  });
  spawn({
    sp: 'goat', height: 0.74, tint: '#d4c8b8', pos: [8.5, 0, -35.4], rotY: -1.3, phase: 5.0,
    waypoints: [[5.2, 0, -35.8], [9.8, 0, -34.2], [11.5, 0, -36.8]],
    speed: 0.64, idleMin: 2.5, idleMax: 6,
  });

  // 2 Friendly street dogs (Bazaar patrol, Ghat/Station path)
  spawn({
    sp: 'dog', height: 0.56, tint: '#d29c64', pos: [5.4, 0, 1.4], rotY: -0.9, phase: 0.8,
    waypoints: [[5.4, 0, 1.4], [-1.5, 0, 1.8], [-6.8, 0, 1.1], [2.2, 0, 2.3]],
    speed: 0.88, idleMin: 2.5, idleMax: 5.5,
  });
  spawn({
    sp: 'dog', height: 0.54, tint: '#b68960', pos: [-2.0, 0, -36.2], rotY: 0.5, phase: 2.9,
    waypoints: [[-2.0, 0, -36.2], [-9.5, 0, -36.8], [-15.2, 0, -35.4], [3.5, 0, -34.8]],
    speed: 0.92, idleMin: 2.5, idleMax: 5.5,
  });

  // 2 Cats (Rhea terrace windowsill lounger + Mandir steps prowler)
  spawn({
    sp: 'cat', height: 0.25, tint: '#e4b37a', pos: [-15.9, 10.68, -6.68], rotY: -1.4, shadow: false,
    mode: 'lounge', groundSnap: false, phase: 1.2,
  });
  spawn({
    sp: 'cat', height: 0.27, tint: '#8d8b90', pos: [-19.4, 0.1, -38.6], rotY: 0.7, shadow: false,
    waypoints: [[-19.4, 0.1, -38.6], [-16.2, 0.1, -38.2], [-15.4, 0.1, -39.4]],
    speed: 0.42, idleMin: 3, idleMax: 7, phase: 3.7,
  });

  // 4 Pigeons (scatter cleanly if player walks close)
  for (const [p, wps, ph] of [
    [[-14.0, 0.3, 15.6], [[-14.0, 0.3, 15.6], [-13.1, 0.3, 15.9], [-14.4, 0.3, 16.2]], 0.5],
    [[-13.5, 0.3, 16.0], [[-13.5, 0.3, 16.0], [-14.6, 0.3, 15.7], [-13.2, 0.3, 16.3]], 2.2],
    [[22.4, 1.0, -22.0], [[22.4, 1.0, -22.0], [23.3, 1.0, -22.3], [21.8, 1.0, -22.5]], 3.8],
    [[22.9, 1.0, -22.3], [[22.9, 1.0, -22.3], [22.1, 1.0, -21.8], [23.6, 1.0, -22.1]], 5.1],
  ]) {
    spawn({
      sp: 'pigeon', height: 0.19, pos: p, waypoints: wps, rotY: ph,
      shadow: false, mode: 'pigeon', speed: 0.32, idleMin: 1.5, idleMax: 4, groundSnap: false, phase: ph,
    });
  }

  // 3 Crows (vikram roof perch + gliding Fly loops over ghat & bazaar)
  spawn({
    sp: 'crow', height: 0.28, pos: [7.8, 10.22, -2.05], rotY: -1.2, shadow: false,
    mode: 'perch', groundSnap: false, phase: 0.9,
  });
  spawn({
    sp: 'crow', height: 0.34, pos: [-8, 11.5, -46], rotY: 0, shadow: false,
    mode: 'fly_circle', flyHeight: 11.5, flyRadius: 11.0, flySpeed: 0.42, groundSnap: false, phase: 1.5,
  });
  spawn({
    sp: 'crow', height: 0.34, pos: [-4, 13.0, -6], rotY: 1.5, shadow: false,
    mode: 'fly_circle', flyHeight: 13.0, flyRadius: 14.0, flySpeed: -0.35, groundSnap: false, phase: 4.1,
  });

  const targetV = new THREE.Vector3();

  return {
    root,
    agents,
    update(t, dt, camera, playerPos) {
      const stepDt = Math.min(0.05, Math.max(0, dt));
      const cx = camera.position.x, cz = camera.position.z;
      for (const a of agents) {
        const dxC = cx - a.pivot.position.x, dzC = cz - a.pivot.position.z;
        const d2 = dxC * dxC + dzC * dzC;
        a.pivot.visible = d2 < 85 * 85;
        if (!a.pivot.visible) continue;

        if (a.mode === 'fly_circle') {
          const ang = t * a.flySpeed + a.phase;
          const nx = a.center.x + Math.cos(ang) * a.flyRadius;
          const nz = a.center.z + Math.sin(ang) * a.flyRadius;
          const ny = a.flyHeight + Math.sin(t * 1.1 + a.phase) * 0.9;
          const vx = -Math.sin(ang) * Math.sign(a.flySpeed);
          const vz = Math.cos(ang) * Math.sign(a.flySpeed);
          a.pivot.position.set(nx, ny, nz);
          a.pivot.rotation.y = Math.atan2(vx, vz);
          playClip(a, 'Fly', 1.15);
          a.mixer.update(stepDt);
          continue;
        }

        if (a.mode === 'lounge') {
          const clip = (Math.sin(t * 0.12 + a.phase) > 0.55 && a.actions.Idle) ? 'Idle' : (a.actions.Lounge ? 'Lounge' : 'Idle');
          playClip(a, clip, 0.85, 0.6);
          a.mixer.update(stepDt);
          continue;
        }

        if (a.mode === 'perch') {
          a.pivot.rotation.y = a.startPos ? a.phase + Math.sin(t * 0.4 + a.phase) * 0.35 : a.heading;
          playClip(a, 'Idle', 0.9, 0.4);
          a.mixer.update(stepDt);
          continue;
        }

        // Player interaction: pigeons scatter-run; dogs pause and turn curiously toward player
        if (playerPos) {
          const dP = Math.hypot(playerPos.x - a.pivot.position.x, playerPos.z - a.pivot.position.z);
          if (a.sp === 'pigeon' && dP < 2.4 && Math.abs(playerPos.y - a.pivot.position.y) < 1.2) {
            const awayX = a.pivot.position.x - playerPos.x, awayZ = a.pivot.position.z - playerPos.z;
            const len = Math.max(0.1, Math.hypot(awayX, awayZ));
            const runSpd = 0.85;
            a.pivot.position.x += (awayX / len) * runSpd * stepDt;
            a.pivot.position.z += (awayZ / len) * runSpd * stepDt;
            a.pivot.rotation.y = Math.atan2(awayX, awayZ);
            playClip(a, 'Run', runSpd / (a.strides.Run || 0.08));
            a.mixer.update(stepDt);
            continue;
          }
          if (a.sp === 'dog' && dP < 3.6 && Math.abs(playerPos.y - a.pivot.position.y) < 1.2) {
            const want = Math.atan2(playerPos.x - a.pivot.position.x, playerPos.z - a.pivot.position.z);
            let diff = want - a.heading; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
            a.heading += diff * Math.min(1, stepDt * 4.5);
            a.pivot.rotation.y = a.heading;
            playClip(a, 'Idle', 1.15);
            a.mixer.update(stepDt);
            continue;
          }
        }

        // Standard patrol <-> idle state machine
        a.timer -= stepDt;
        if (a.state === 'idle') {
          playClip(a, 'Idle', 1.0);
          if (a.timer <= 0 && a.waypoints.length > 1) {
            a.wpIdx = (a.wpIdx + 1) % a.waypoints.length;
            a.state = 'walk';
          }
        } else {
          const wp = a.waypoints[a.wpIdx];
          targetV.set(wp[0], a.pivot.position.y, wp[2]);
          const dx = targetV.x - a.pivot.position.x, dz = targetV.z - a.pivot.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.14) {
            a.state = 'idle';
            a.timer = a.idleMin + ((Math.sin(t * 7.3 + a.phase) * 0.5 + 0.5) * (a.idleMax - a.idleMin));
            playClip(a, 'Idle', 1.0);
          } else {
            const step = Math.min(dist, a.speed * stepDt);
            a.pivot.position.x += (dx / dist) * step;
            a.pivot.position.z += (dz / dist) * step;
            const want = Math.atan2(dx, dz);
            let diff = want - a.heading; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
            a.heading += diff * Math.min(1, stepDt * 5.0);
            a.pivot.rotation.y = a.heading;
            if (a.groundSnap && col) {
              const g = col.ground(a.pivot.position.x, a.pivot.position.z, a.pivot.position.y + 0.6);
              if (!g.water && Number.isFinite(g.y) && Math.abs(g.y - a.pivot.position.y) < 0.5) {
                a.pivot.position.y = g.y;
              }
            }
            playClip(a, 'Walk', a.speed / (a.strides.Walk || 0.3));
          }
        }
        a.mixer.update(stepDt);
      }
    },
  };
}
