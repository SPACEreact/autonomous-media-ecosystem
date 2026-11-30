// Live 3D pixelfx engine for Kesarganj: renders open-source pixelfx effects from
// runtime/motion_kit/vendor/pixelfx into crisp nearest-neighbour DataTextures placed as
// Y-cylindrical billboards and water-surface planes across the town (zero backdrop cards).
import * as THREE from 'three';
import { createFrame, clearFrame, createFx, composite } from '../motion_kit/vendor/pixelfx/src/core/index.js?v=mx31b7me';
import * as fxLightningStrike from '../motion_kit/vendor/pixelfx/src/fx/lightning/lightning-strike.js?v=mx31b7me';
import * as fxStormCloud from '../motion_kit/vendor/pixelfx/src/fx/lightning/storm-cloud.js?v=mx31b7me';
import * as fxThunderclap from '../motion_kit/vendor/pixelfx/src/fx/lightning/thunderclap.js?v=mx31b7me';
import * as fxCampfire from '../motion_kit/vendor/pixelfx/src/fx/fire/campfire.js?v=mx31b7me';
import * as fxBrazier from '../motion_kit/vendor/pixelfx/src/fx/fire/brazier.js?v=mx31b7me';
import * as fxCandle from '../motion_kit/vendor/pixelfx/src/fx/fire/candle.js?v=mx31b7me';
import * as fxTorch from '../motion_kit/vendor/pixelfx/src/fx/fire/torch.js?v=mx31b7me';
import * as fxSpiritFlame from '../motion_kit/vendor/pixelfx/src/fx/fire/spirit-flame.js?v=mx31b7me';
import * as fxFallingLeaves from '../motion_kit/vendor/pixelfx/src/fx/weather/falling-leaves.js?v=mx31b7me';
import * as fxCherryBlossoms from '../motion_kit/vendor/pixelfx/src/fx/weather/cherry-blossoms.js?v=mx31b7me';
import * as fxFireflies from '../motion_kit/vendor/pixelfx/src/fx/weather/fireflies.js?v=mx31b7me';
import * as fxShootingStars from '../motion_kit/vendor/pixelfx/src/fx/weather/shooting-stars.js?v=mx31b7me';
import * as fxLeafStorm from '../motion_kit/vendor/pixelfx/src/fx/nature/leaf-storm.js?v=mx31b7me';
import * as fxButterfly from '../motion_kit/vendor/pixelfx/src/fx/critters/butterfly.js?v=mx31b7me';
import * as fxWisp from '../motion_kit/vendor/pixelfx/src/fx/critters/wisp.js?v=mx31b7me';
import * as fxFishSchool from '../motion_kit/vendor/pixelfx/src/fx/critters/fish-school.js?v=mx31b7me';
import * as fxRipples from '../motion_kit/vendor/pixelfx/src/fx/water/ripples.js?v=mx31b7me';
import * as fxBlessing from '../motion_kit/vendor/pixelfx/src/fx/holy/blessing.js?v=mx31b7me';

const NEEM_PAL = {
  palette: ['#24441a', '#3b6725', '#5a8a31', '#95b644', '#d4c252', '#f3e596'],
  reds:    ['#681a34', '#9e2a54', '#cc4884', '#eb78ae', '#fcb8d8', '#fceaf2'],
  golds:   ['#563910', '#8c641c', '#c89628', '#ebc044', '#fde07a', '#fcf5ca'],
};
const PETAL_PAL = {
  palette: ['#781634', '#c43466', '#ec6ea4', '#fca8cc', '#fcdce8', '#fcf2f6'],
};
const AARTI_FIRE = {
  palette: ['#4a1712', '#8a1f17', '#c9281f', '#f2561d', '#ff8a2a', '#ffc23d', '#ffe26b', '#fff3a6', '#ffffff'],
};
const STORM_BOLT_PAL = {
  palette: ['#18103a', '#2c1e6e', '#563ed2', '#827eff', '#b4d6ff', '#e4f6ff', '#ffffff'],
};

function makeChannel(mod, { opts = {}, layer = 'both', fps = 14, additive = false, fog = true, alphaTest = 0.04 } = {}) {
  const [W, H] = mod.meta.size || [128, 128];
  const org = mod.meta.origin || [W / 2, H / 2];
  const frame = createFrame(W, H, -org[0], -org[1]);
  const rgba = new Uint8ClampedArray(W * H * 4);
  const tex = new THREE.DataTexture(rgba, W, H, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.flipY = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 1,
    alphaTest,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });

  const makeFx = (o = opts) => createFx(mod, { x: 0, y: 0, ...o });
  const ch = {
    mod, W, H, org, layer, fps, accum: 1 / fps, active: false,
    fx: makeFx(opts), frame, rgba, tex, mat, baseOpts: opts,
    retrigger(seedOffset = 1, preAdvance = 0) {
      ch.fx = makeFx({ ...ch.baseOpts, seed: (ch.baseOpts.seed ?? 5) + seedOffset });
      if (preAdvance > 0) ch.fx.update(preAdvance);
      ch.accum = 1 / ch.fps;
    },
    tick(dt) {
      ch.accum += dt;
      const step = 1 / ch.fps;
      if (ch.accum < step) return;
      const adv = Math.min(0.15, ch.accum);
      ch.accum = 0;
      ch.fx.update(adv);
      clearFrame(ch.frame);
      if (ch.layer === 'front') ch.fx.draw(ch.frame, 'front');
      else ch.fx.draw(ch.frame);
      composite(ch.frame, ch.rgba, null, 1);
      ch.tex.needsUpdate = true;
    },
  };
  ch.tick(1 / fps);
  return ch;
}

function addInstance(parent, list, ch, pos, height, {
  flat = false, offsetRotY = 0, maxDist = 75, cond = null, name = 'pixelfx',
  matClone = false,
} = {}) {
  const aspect = ch.W / ch.H;
  const width = height * aspect;
  const geo = new THREE.PlaneGeometry(width, height);
  // Shift geometry so local y=0 aligns with pixelfx meta.origin[1] (bottom anchor on ground!)
  if (!flat) {
    const shiftY = ((ch.org[1] / ch.H) - 0.5) * height;
    geo.translate(0, shiftY, 0);
  }
  const mat = matClone ? ch.mat.clone() : ch.mat;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(...pos);
  if (flat) { mesh.rotation.x = -Math.PI / 2; mesh.rotation.z = offsetRotY; }
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = ch.mat.blending === THREE.AdditiveBlending ? 7 : 4;
  mesh.userData.keep = true;
  mesh.userData.noBake = true;
  mesh.name = name;
  parent.add(mesh);
  const inst = { mesh, ch, flat, maxDistSq: maxDist * maxDist, cond, mat, oneShot: false };
  list.push(inst);
  return inst;
}

export function buildPixelFxWorld(scene, { shrine, weather, low = false } = {}) {
  const root = new THREE.Group();
  root.name = 'pixelfx_world';
  root.userData.keep = true;
  root.userData.noBake = true;
  scene.add(root);

  const channels = [];
  const reg = (mod, cfg) => { const c = makeChannel(mod, cfg); channels.push(c); return c; };

  // ---- Effect channels (shared DataTextures across same-type instances) ----
  const chCampfire   = reg(fxCampfire,      { opts: { ...AARTI_FIRE, seed: 3, height: 26 }, fps: 16, additive: true, alphaTest: 0.01 });
  const chBrazier    = reg(fxBrazier,       { opts: { ...AARTI_FIRE, seed: 7 }, fps: 15, additive: true, alphaTest: 0.01 });
  const chTorch      = reg(fxTorch,         { opts: { ...AARTI_FIRE, seed: 4 }, fps: 16, additive: true, alphaTest: 0.01 });
  const chCandle     = reg(fxCandle,        { opts: { seed: 2 }, fps: 12, additive: true, alphaTest: 0.01 });
  const chSpirit     = reg(fxSpiritFlame,   { opts: { seed: 9 }, fps: 14, additive: true, fog: false, alphaTest: 0.01 });
  const chWisp       = reg(fxWisp,          { opts: { seed: 11 }, fps: 14, additive: true, fog: false, alphaTest: 0.01 });
  const chLeavesA    = reg(fxFallingLeaves, { opts: { ...NEEM_PAL, seed: 8 }, layer: 'front', fps: 14, alphaTest: 0.22 });
  const chLeavesB    = reg(fxFallingLeaves, { opts: { ...NEEM_PAL, seed: 17 }, layer: 'front', fps: 14, alphaTest: 0.22 });
  const chPetals     = reg(fxCherryBlossoms,{ opts: { ...PETAL_PAL, seed: 5 }, layer: 'front', fps: 14, alphaTest: 0.22 });
  const chLeafStorm  = reg(fxLeafStorm,     { opts: { seed: 12 }, fps: 15, alphaTest: 0.14 });
  const chFireflies  = reg(fxFireflies,     { opts: { seed: 2 }, layer: 'front', fps: 14, additive: true, alphaTest: 0.02 });
  const chButter     = reg(fxButterfly,     { opts: { seed: 6 }, fps: 15, alphaTest: 0.12 });
  const chStars      = reg(fxShootingStars, { opts: { seed: 4 }, layer: 'front', fps: 12, additive: true, fog: false, alphaTest: 0.02 });
  const chRipples    = reg(fxRipples,       { opts: { seed: 3 }, fps: 12, alphaTest: 0.06 });
  const chFish       = reg(fxFishSchool,    { opts: { seed: 5 }, fps: 14, alphaTest: 0.08 });
  const chBlessing   = reg(fxBlessing,      { opts: { seed: 8 }, fps: 14, additive: true, alphaTest: 0.02 });
  const chStormCloud = reg(fxStormCloud,    { opts: { seed: 10 }, fps: 12, fog: false, alphaTest: 0.08 });
  const chBoltA      = reg(fxLightningStrike,{ opts: { ...STORM_BOLT_PAL, seed: 5 }, layer: 'front', fps: 24, additive: false, fog: false, alphaTest: 0.03 });
  const chBoltB      = reg(fxLightningStrike,{ opts: { ...STORM_BOLT_PAL, seed: 14 }, layer: 'front', fps: 24, additive: false, fog: false, alphaTest: 0.03 });
  const chThunder    = reg(fxThunderclap,   { opts: { ...STORM_BOLT_PAL, seed: 6 }, layer: 'front', fps: 24, additive: true, fog: false, alphaTest: 0.02 });

  const instances = [];

  // 1. Fire: Shiva dhuni campfire, Ghat aarti fire, Tapri chulha brazier, mandir torches, diyas, spirit flames
  const dhuniPos = shrine?.altarPos ? [shrine.altarPos.x, shrine.altarPos.y + 0.45, shrine.altarPos.z] : [14, 0.45, -116];
  addInstance(root, instances, chCampfire, dhuniPos, 3.2, { maxDist: 140, name: 'pfx_dhuni_fire' });
  addInstance(root, instances, chCampfire, [-9.0, 0.25, -40.5], 2.0, {
    maxDist: 90, name: 'pfx_ghat_aarti_fire',
    cond: (st) => st.hours >= 16.4 || st.hours < 6.4,
  });
  addInstance(root, instances, chBrazier, [-0.55, 0.96, -3.12], 0.56, { maxDist: 36, name: 'pfx_tapri_chulha' });

  // Mandir doorway twin mashal torches & diyas
  for (const x of [-20.5, -23.5]) {
    addInstance(root, instances, chTorch, [x, 1.55, -38.6], 1.25, {
      maxDist: 75, name: 'pfx_mandir_torch',
      cond: (st) => st.night > 0.15 || st.hours >= 17.0 || st.hours < 6.5,
    });
  }
  const diyaSpots = [
    [0.4, 1.88, -3.75], [-21.1, 1.12, -38.8], [-22.9, 1.12, -38.8],
    [-11.8, -0.35, -41.4], [-9.2, -0.35, -41.4], [-6.5, -0.35, -41.4], [-4.2, -0.35, -41.4],
  ];
  for (const p of diyaSpots) {
    addInstance(root, instances, chCandle, p, 0.45, {
      maxDist: 55, name: 'pfx_diya_candle',
      cond: (st) => st.night > 0.12 || st.hours >= 16.8 || st.hours < 6.5,
    });
  }

  // Spirit flames & drifting wisps at Shiva grove during midnight ritual (23:00-04:00)
  for (const [dx, dz] of [[-2.6, 0.8], [2.8, -0.5], [0.4, -2.9]]) {
    addInstance(root, instances, chSpirit, [dhuniPos[0] + dx, 0.25, dhuniPos[2] + dz], 1.9, {
      maxDist: 130, name: 'pfx_spirit_flame',
      cond: (st) => st.ritualActive || (st.night > 0.4 && (st.hours >= 22.8 || st.hours < 4.2)),
    });
  }
  for (const [x, z] of [[6, -54], [14, -74], [dhuniPos[0] - 4, dhuniPos[2] + 5], [dhuniPos[0] + 4, dhuniPos[2] + 4]]) {
    addInstance(root, instances, chWisp, [x, 0.8, z], 2.1, {
      maxDist: 130, name: 'pfx_wisp',
      cond: (st) => st.ritualActive || (st.night > 0.4 && (st.hours >= 22.8 || st.hours < 4.2)),
    });
  }

  // 2. Falling Leaves, Blossoms & Leaf Storms under canopies & along lane
  const leafSpots = [
    [chLeavesA, [-2.4, 0.2, -5.8], 3.8],    // Tapri neem tree
    [chLeavesB, [16.5, 0.2, -5.4], 4.0],    // East bazaar shade tree
    [chLeavesA, [-29.0, 0.2, 5.5], 4.0],    // West lane tree
    [chLeavesB, [-13.5, 0.2, 10.5], 3.8],   // Clock tower chowk
    [chLeavesA, [-18.5, 0.2, -35.5], 3.8],  // Mandir embankment tree
    [chLeavesB, [0.5, 0.2, -34.5], 3.8],    // Ghat tree
    [chLeavesA, [dhuniPos[0] + 8.5, 0.2, dhuniPos[2] + 3.0], 4.2], // Shiva banyan
  ];
  for (const [ch, p, h] of leafSpots) {
    if (low && h < 3.9) continue;
    addInstance(root, instances, ch, p, h, { maxDist: 55, name: 'pfx_falling_leaves' });
  }
  for (const p of [[-10.6, 0.2, -4.3], [-21.5, 0.4, -37.2], [-15.2, 0.3, 12.2]]) {
    addInstance(root, instances, chPetals, p, 3.0, { maxDist: 50, name: 'pfx_petals' });
  }
  for (const p of [[-3.5, 0.05, 1.4], [-14.0, 0.1, 12.5], [-8.0, 0.1, -37.0]]) {
    addInstance(root, instances, chLeafStorm, p, 1.9, {
      maxDist: 65, name: 'pfx_leaf_storm',
      cond: (st) => st.wind > 1.45,
    });
  }

  // 3. Fireflies, Butterflies, Shooting Stars, River Ripples/Fish & Blessing Motes
  const fireflySpots = [
    [-14.0, 0.2, -37.2], [4.5, 0.2, -37.0], [-2.5, 0.3, -5.8],
    [dhuniPos[0] - 4, 0.3, dhuniPos[2] + 4], [dhuniPos[0] + 9, 0.3, dhuniPos[2] + 4],
    [-25.0, 0.3, -23.5],
  ];
  for (const p of fireflySpots) {
    addInstance(root, instances, chFireflies, p, 3.0, {
      maxDist: 70, name: 'pfx_fireflies',
      cond: (st) => (st.night > 0.25 || st.hours >= 17.8 || st.hours < 5.8) && st.rain < 0.35,
    });
  }
  for (const p of [[-10.4, 0.35, -3.7], [2.4, 0.35, -2.5], [-2.2, 0.25, -37.2], [6.5, 0.25, -36.5], [-14.5, 0.35, 11.2]]) {
    addInstance(root, instances, chButter, p, 0.48, {
      maxDist: 38, name: 'pfx_butterflies',
      cond: (st) => st.night < 0.25 && st.rain < 0.15,
    });
  }
  const starInst = addInstance(root, instances, chStars, [0, 56, -155], 115, {
    maxDist: 420, name: 'pfx_shooting_stars',
    cond: (st) => st.night > 0.45 && st.cloud < 0.45 && st.rain < 0.1,
  });

  // Flat water ripples & fish schools around boats and ghat steps
  for (const [x, z, rot] of [[-13.0, -49.0, 0.3], [-5.0, -48.0, -0.4], [3.0, -52.0, 1.1]]) {
    addInstance(root, instances, chRipples, [x, -1.03, z], 3.4, { flat: true, offsetRotY: rot, maxDist: 85, name: 'pfx_ripples' });
  }
  for (const [x, z, rot] of [[-9.5, -44.2, 0.1], [-2.0, -46.5, -0.3], [6.0, -45.5, 0.5]]) {
    addInstance(root, instances, chFish, [x, -1.04, z], 2.2, { flat: true, offsetRotY: rot, maxDist: 65, name: 'pfx_fish_school' });
  }

  // Mandir & Shiva altar blessing motes during dawn / evening aarti
  addInstance(root, instances, chBlessing, [-22.0, 0.9, -38.6], 3.2, {
    maxDist: 75, name: 'pfx_blessing',
    cond: (st) => (st.hours >= 5.0 && st.hours <= 7.5) || (st.hours >= 16.8 && st.hours <= 20.8),
  });

  // 4. Monsoon Storm Clouds & Dynamic Lightning Strikes + Thunderclap
  const cloudSpots = [[-26, 22, -78], [18, 24, -84], [-4, 26, -108]];
  for (const p of cloudSpots) {
    addInstance(root, instances, chStormCloud, p, 19, {
      maxDist: 280, name: 'pfx_storm_cloud',
      cond: (st) => st.storm > 0.25 || st.cloud > 0.65,
    });
  }

  const bolts = [
    { ch: chBoltA, mesh: null, life: 0, maxLife: 2.2 },
    { ch: chBoltB, mesh: null, life: 0, maxLife: 2.2 },
  ];
  for (let i = 0; i < bolts.length; i++) {
    const inst = addInstance(root, instances, bolts[i].ch, [0, 0, -90], 46, {
      maxDist: 360, name: `pfx_lightning_${i}`, cond: () => false,
    });
    inst.oneShot = true;
    inst.mesh.scale.x = 1.3;
    inst.mesh.visible = false;
    bolts[i].inst = inst;
    bolts[i].mesh = inst.mesh;
  }
  const thunderInst = addInstance(root, instances, chThunder, [0, 0, -90], 18, {
    maxDist: 360, name: 'pfx_thunderclap', cond: () => false,
  });
  thunderInst.oneShot = true;
  thunderInst.mesh.visible = false;
  let boltCursor = 0, boltSeed = 1, thunderLife = 0;

  function triggerBolt(camera) {
    const b = bolts[boltCursor++ % bolts.length];
    boltSeed += 7;
    // Fast-forward 0.62s through sigil charge-up so peak forked lightning strikes almost immediately with flash!
    b.ch.retrigger(boltSeed, 0.62);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1);
    fwd.normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const dist = 52 + ((boltSeed * 19) % 36);
    const lat = (((boltSeed * 31) % 32) - 16);
    const bx = THREE.MathUtils.clamp(camera.position.x + fwd.x * dist + right.x * lat, -70, 70);
    const bz = THREE.MathUtils.clamp(camera.position.z + fwd.z * dist + right.z * lat, -155, 15);
    b.mesh.position.set(bx, -0.8, bz);
    b.mesh.visible = true;
    b.life = b.maxLife;
    // Thunderclap burst slightly ahead of strike base
    chThunder.retrigger(boltSeed + 3, 0.08);
    thunderInst.mesh.position.set(bx, -0.5, bz);
    thunderInst.mesh.visible = true;
    thunderLife = 1.75;
  }

  // Register on weather object if provided
  if (weather) {
    const prevOnBolt = weather.onBolt;
    weather._pfxHooked = true;
    weather._prevOnBolt = prevOnBolt;
  }

  return {
    root,
    channels,
    instances,
    triggerBolt,
    update(t, dt, camera, state = {}) {
      const st = { hours: 12, night: 0, wind: 1, rain: 0, cloud: 0, storm: 0, ritualActive: false, ...state };
      for (const ch of channels) ch.active = false;

      // Update active one-shot lightning timers
      for (const b of bolts) {
        if (b.life > 0) {
          b.life -= dt;
          b.mesh.visible = b.life > 0;
          if (b.life > 0) b.ch.active = true;
        } else {
          b.mesh.visible = false;
        }
      }
      if (thunderLife > 0) {
        thunderLife -= dt;
        thunderInst.mesh.visible = thunderLife > 0;
        if (thunderLife > 0) thunderInst.ch.active = true;
      } else {
        thunderInst.mesh.visible = false;
      }

      const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
      for (const it of instances) {
        if (it.oneShot) {
          if (it.mesh.visible) {
            it.mesh.rotation.y = Math.atan2(cx - it.mesh.position.x, cz - it.mesh.position.z);
          }
          continue;
        }
        const okCond = it.cond ? it.cond(st) : true;
        if (!okCond) { it.mesh.visible = false; continue; }
        const dx = cx - it.mesh.position.x, dy = cy - it.mesh.position.y, dz = cz - it.mesh.position.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        const vis = d2 <= it.maxDistSq;
        it.mesh.visible = vis;
        if (!vis) continue;
        it.ch.active = true;
        if (!it.flat) {
          it.mesh.rotation.y = Math.atan2(dx, dz);
        }
      }

      // Tick only active pixelfx channels (zero wasted CPU when out of sight / wrong time)
      for (const ch of channels) {
        if (ch.active) ch.tick(dt);
      }
      if (starInst.mesh.visible) {
        starInst.mesh.position.set(cx * 0.6, 56, cz - 145);
        starInst.mesh.rotation.y = Math.atan2(cx - starInst.mesh.position.x, cz - starInst.mesh.position.z);
      }
    },
  };
}
