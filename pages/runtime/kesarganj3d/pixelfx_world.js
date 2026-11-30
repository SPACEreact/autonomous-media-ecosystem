// Live 3D pixelfx engine for Kesarganj: renders open-source pixelfx effects from
// runtime/motion_kit/vendor/pixelfx into crisp nearest-neighbour DataTextures placed as
// Y-cylindrical billboards across the town (zero sky backdrops, sparse gentle leaves,
// soft faded neutral storm clouds & luminous silver-white lightning).
import * as THREE from 'three';
import { createFrame, clearFrame, createFx, composite, fit, rand, wrap, mix, TAU, hex } from '../motion_kit/vendor/pixelfx/src/core/index.js?v=mx323qnm';
import * as fxLightningStrike from '../motion_kit/vendor/pixelfx/src/fx/lightning/lightning-strike.js?v=mx323qnm';
import * as fxStormCloud from '../motion_kit/vendor/pixelfx/src/fx/lightning/storm-cloud.js?v=mx323qnm';
import * as fxThunderclap from '../motion_kit/vendor/pixelfx/src/fx/lightning/thunderclap.js?v=mx323qnm';
import * as fxCampfire from '../motion_kit/vendor/pixelfx/src/fx/fire/campfire.js?v=mx323qnm';
import * as fxBrazier from '../motion_kit/vendor/pixelfx/src/fx/fire/brazier.js?v=mx323qnm';
import * as fxCandle from '../motion_kit/vendor/pixelfx/src/fx/fire/candle.js?v=mx323qnm';
import * as fxTorch from '../motion_kit/vendor/pixelfx/src/fx/fire/torch.js?v=mx323qnm';
import * as fxSpiritFlame from '../motion_kit/vendor/pixelfx/src/fx/fire/spirit-flame.js?v=mx323qnm';
import * as fxFireflies from '../motion_kit/vendor/pixelfx/src/fx/weather/fireflies.js?v=mx323qnm';
import * as fxShootingStars from '../motion_kit/vendor/pixelfx/src/fx/weather/shooting-stars.js?v=mx323qnm';
import * as fxLeafStorm from '../motion_kit/vendor/pixelfx/src/fx/nature/leaf-storm.js?v=mx323qnm';
import * as fxButterfly from '../motion_kit/vendor/pixelfx/src/fx/critters/butterfly.js?v=mx323qnm';
import * as fxWisp from '../motion_kit/vendor/pixelfx/src/fx/critters/wisp.js?v=mx323qnm';
import * as fxBlessing from '../motion_kit/vendor/pixelfx/src/fx/holy/blessing.js?v=mx323qnm';

const AARTI_FIRE = {
  palette: ['#4a1712', '#8a1f17', '#c9281f', '#f2561d', '#ff8a2a', '#ffc23d', '#ffe26b', '#fff3a6', '#ffffff'],
};
// Luminous silver-white monsoon lightning without harsh dark purple rims
const STORM_BOLT_PAL = {
  palette: ['#545d72', '#76849e', '#9eb0cc', '#c8dcf2', '#e4f0ff', '#f4f9ff', '#ffffff'],
};
// Neutral desaturated monsoon slate storm clouds that blend softly into overcast skies
const MONSOON_CLOUD_OPTS = {
  cloud:   ['#5a5e64', '#6a6e74', '#7a7f86', '#8c9198', '#9ea3aa', '#b0b5bc', '#c4c8ce'],
  rain:    ['#787d84', '#8c9198', '#a2a7ae', '#b8bdc4'],
  palette: ['#727a88', '#8f98a6', '#b0bac8', '#cfd8e4', '#e5ecf5', '#f4f8fc', '#ffffff'],
  seed: 10,
};

// Sparse, slow, delicate pixel-art falling leaves built on pixelfx core
function makeSparseLeavesMod(count = 9, duration = 22) {
  const shapes = [
    (u, v) => (Math.abs(u) >= 1 ? 9 : (v * v) / (0.34 * (1 - u * u) * (1.15 - 0.3 * u))),
    (u, v) => (Math.abs(u) >= 1 ? 9 : (v * v) / (0.18 * (1 - u * u))),
  ];
  return {
    meta: {
      name: 'Sparse neem leaves', size: [220, 160], origin: [110, 152], duration, loop: true, fps: 14,
      options: {
        palette: ['#24441a', '#3b6725', '#5a8a31', '#95b644', '#d4c252', '#f3e596'],
        golds:   ['#563910', '#8c641c', '#c89628', '#ebc044', '#fde07a', '#fcf5ca'],
        seed: 8,
      },
    },
    draw(p, t, o) {
      const S = o.seed || 8;
      const ramps = [fit(o.palette, 6), fit(o.golds, 6)];
      for (let i = 0; i < count; i++) {
        const R = (k) => rand(S * 19, i, 1, k);
        const speedMul = 0.75 + R(1) * 0.45;
        const u = wrap((t / duration) * speedMul + R(2), 1);
        const fall = Math.min(1, u / 0.85);
        const fade = u < 0.1 ? u / 0.1 : u > 0.72 ? Math.max(0, 1 - (u - 0.72) / 0.13) : 1;
        if (fade <= 0.05) continue;
        const x0 = -95 + R(3) * 190;
        const drift = 12 * Math.sin(u * TAU * 1.4 + R(4) * TAU) + 6 * u;
        const x = x0 + drift;
        const y = -146 + fall * 140;
        const ang = Math.cos(u * TAU * 1.4 + R(4) * TAU) * 0.65;
        const flip = Math.cos(R(5) * TAU + u * TAU * 1.5);
        const size = 2.7 + R(6) * 1.1;
        const col = ramps[i % 2];
        const shapeFn = shapes[i % 2];
        const c = Math.cos(ang), s = Math.sin(ang), fs = 0.4 + 0.6 * Math.abs(flip);
        const ext = size + 1;
        p.shade(x - ext, y - ext, x + ext, y + ext, (px, py, out) => {
          const dx = px - x, dy = py - y, lu = (dx * c + dy * s) / size, lv = (-dx * s + dy * c) / (size * 0.85 * fs);
          const d = shapeFn(lu, lv);
          if (d > 1.25) return;
          out.a = fade;
          if (d > 1) out.c = col[0];
          else if (Math.abs(lv * size * 0.85 * fs) < 0.35 && lu > -0.8 && lu < 0.7) out.c = col[1];
          else out.c = lv < 0 ? col[3] : col[2];
        });
      }
    },
  };
}

// Sparse, delicate bougainvillea / marigold petals
function makeSparsePetalsMod(count = 10, duration = 20) {
  return {
    meta: {
      name: 'Sparse petals', size: [180, 140], origin: [90, 134], duration, loop: true, fps: 14,
      options: { palette: ['#781634', '#c43466', '#ec6ea4', '#fca8cc', '#fcdce8', '#fcf2f6'], seed: 5 },
    },
    draw(p, t, o) {
      const S = o.seed || 5;
      const C = fit(o.palette, 6);
      for (let i = 0; i < count; i++) {
        const R = (k) => rand(S * 11, i, 2, k);
        const u = wrap((t / duration) * (0.8 + R(1) * 0.4) + R(2), 1);
        const fade = u < 0.1 ? u / 0.1 : u > 0.72 ? Math.max(0, 1 - (u - 0.72) / 0.15) : 1;
        if (fade <= 0.05) continue;
        const x = -78 + R(3) * 156 + 10 * Math.sin(u * TAU * 1.6 + R(4) * TAU) + 5 * u;
        const y = -126 + Math.min(1, u / 0.85) * 120;
        const ang = u * TAU * 1.3 + R(5) * TAU;
        const len = 1.9 + R(6) * 0.9;
        const c = Math.cos(ang), s = Math.sin(ang);
        p.dot(x - c * len * 0.5, y - s * len * 0.5, C[2], fade);
        p.dot(x + c * len * 0.5, y + s * len * 0.5, C[3], fade);
        if (R(7) > 0.4) p.dot(x, y, C[4], fade * 0.8);
      }
    },
  };
}

function makeChannel(mod, { opts = {}, layer = 'both', fps = 14, timeScale = 1, additive = false, fog = true, alphaTest = 0.04, opacity = 1 } = {}) {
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
    opacity,
    alphaTest,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });

  const makeFx = (o = opts) => createFx(mod, { x: 0, y: 0, ...o });
  const ch = {
    mod, W, H, org, layer, fps, timeScale, accum: 1 / fps, active: false,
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
      const adv = Math.min(0.15, ch.accum) * ch.timeScale;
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
  flat = false, offsetRotY = 0, maxDist = 75, cond = null, opacityFn = null, name = 'pixelfx',
} = {}) {
  const aspect = ch.W / ch.H;
  const width = height * aspect;
  const geo = new THREE.PlaneGeometry(width, height);
  if (!flat) {
    const shiftY = ((ch.org[1] / ch.H) - 0.5) * height;
    geo.translate(0, shiftY, 0);
  }
  const mat = opacityFn ? ch.mat.clone() : ch.mat;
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
  const inst = { mesh, ch, flat, maxDistSq: maxDist * maxDist, cond, opacityFn, mat, oneShot: false };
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

  const fxSparseLeavesA = makeSparseLeavesMod(9, 22);
  const fxSparseLeavesB = makeSparseLeavesMod(8, 25);
  const fxSparsePetals  = makeSparsePetalsMod(10, 20);

  // ---- Effect channels ----
  const chCampfire   = reg(fxCampfire,       { opts: { ...AARTI_FIRE, seed: 3, height: 26 }, fps: 16, additive: true, alphaTest: 0.01 });
  const chBrazier    = reg(fxBrazier,        { opts: { ...AARTI_FIRE, seed: 7 }, fps: 15, additive: true, alphaTest: 0.01 });
  const chTorch      = reg(fxTorch,          { opts: { ...AARTI_FIRE, seed: 4 }, fps: 16, additive: true, alphaTest: 0.01 });
  const chCandle     = reg(fxCandle,         { opts: { seed: 2 }, fps: 12, additive: true, alphaTest: 0.01 });
  const chSpirit     = reg(fxSpiritFlame,    { opts: { seed: 9 }, fps: 14, additive: true, fog: false, alphaTest: 0.01 });
  const chWisp       = reg(fxWisp,           { opts: { seed: 11 }, fps: 14, additive: true, fog: false, alphaTest: 0.01 });
  const chLeavesA    = reg(fxSparseLeavesA,  { opts: { seed: 8 }, fps: 12, timeScale: 0.65, alphaTest: 0.14, opacity: 0.78 });
  const chLeavesB    = reg(fxSparseLeavesB,  { opts: { seed: 17 }, fps: 12, timeScale: 0.65, alphaTest: 0.14, opacity: 0.78 });
  const chPetals     = reg(fxSparsePetals,   { opts: { seed: 5 }, fps: 12, timeScale: 0.70, alphaTest: 0.14, opacity: 0.80 });
  const chLeafStorm  = reg(fxLeafStorm,      { opts: { seed: 12 }, fps: 14, timeScale: 0.75, alphaTest: 0.16, opacity: 0.72 });
  const chFireflies  = reg(fxFireflies,      { opts: { seed: 2 }, layer: 'front', fps: 14, additive: true, alphaTest: 0.02 });
  const chButter     = reg(fxButterfly,      { opts: { seed: 6 }, fps: 15, alphaTest: 0.12 });
  const chStars      = reg(fxShootingStars,  { opts: { seed: 4 }, layer: 'front', fps: 12, additive: true, fog: false, alphaTest: 0.02 });
  const chBlessing   = reg(fxBlessing,       { opts: { seed: 8 }, fps: 14, additive: true, alphaTest: 0.02 });
  const chStormCloud = reg(fxStormCloud,     { opts: MONSOON_CLOUD_OPTS, fps: 10, timeScale: 0.7, fog: true, alphaTest: 0.04, opacity: 0.36 });
  const chBoltA      = reg(fxLightningStrike,{ opts: { ...STORM_BOLT_PAL, seed: 5 }, layer: 'front', fps: 24, additive: true, fog: false, alphaTest: 0.01, opacity: 0.92 });
  const chBoltB      = reg(fxLightningStrike,{ opts: { ...STORM_BOLT_PAL, seed: 14 }, layer: 'front', fps: 24, additive: true, fog: false, alphaTest: 0.01, opacity: 0.92 });
  const chThunder    = reg(fxThunderclap,    { opts: { ...STORM_BOLT_PAL, seed: 6 }, layer: 'front', fps: 24, additive: true, fog: false, alphaTest: 0.02, opacity: 0.85 });

  const instances = [];

  // 1. Fire: Shiva dhuni campfire, Ghat aarti fire, Tapri chulha brazier, mandir torches, diyas, spirit flames
  const dhuniPos = shrine?.altarPos ? [shrine.altarPos.x, shrine.altarPos.y + 0.45, shrine.altarPos.z] : [14, 0.45, -116];
  addInstance(root, instances, chCampfire, dhuniPos, 3.2, { maxDist: 140, name: 'pfx_dhuni_fire' });
  addInstance(root, instances, chCampfire, [-9.0, 0.25, -40.5], 2.0, {
    maxDist: 90, name: 'pfx_ghat_aarti_fire',
    cond: (st) => st.hours >= 16.4 || st.hours < 6.4,
  });
  addInstance(root, instances, chBrazier, [-0.55, 0.96, -3.12], 0.56, { maxDist: 36, name: 'pfx_tapri_chulha' });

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

  // 2. Gentle sparse falling leaves & bougainvillea petals
  const leafSpots = [
    [chLeavesA, [-2.4, 0.3, -5.8], 3.4],    // Tapri neem
    [chLeavesB, [16.5, 0.3, -5.4], 3.5],    // East bazaar tree
    [chLeavesA, [-18.5, 0.3, -35.5], 3.4],  // Mandir tree
    [chLeavesB, [dhuniPos[0] + 8.5, 0.3, dhuniPos[2] + 3.0], 3.6], // Shiva banyan
  ];
  for (const [ch, p, h] of leafSpots) {
    if (low && h > 3.5) continue;
    addInstance(root, instances, ch, p, h, { maxDist: 45, name: 'pfx_falling_leaves' });
  }
  for (const p of [[-10.6, 0.25, -4.3], [-21.5, 0.4, -37.2]]) {
    addInstance(root, instances, chPetals, p, 2.6, { maxDist: 40, name: 'pfx_petals' });
  }
  for (const p of [[-3.5, 0.05, 1.4], [-8.0, 0.1, -37.0]]) {
    addInstance(root, instances, chLeafStorm, p, 1.8, {
      maxDist: 55, name: 'pfx_leaf_storm',
      cond: (st) => st.storm > 0.55 && st.wind > 2.0,
    });
  }

  // 3. Fireflies, Butterflies, Shooting Stars & Blessing Motes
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

  addInstance(root, instances, chBlessing, [-22.0, 0.9, -38.6], 3.2, {
    maxDist: 75, name: 'pfx_blessing',
    cond: (st) => (st.hours >= 5.0 && st.hours <= 7.5) || (st.hours >= 16.8 && st.hours <= 20.8),
  });

  // 4. Soft faded neutral Monsoon Storm Clouds & Luminous Lightning Strikes
  const cloudSpots = [[-28, 26, -104], [22, 28, -112], [-2, 32, -135]];
  for (const p of cloudSpots) {
    addInstance(root, instances, chStormCloud, p, 28, {
      maxDist: 320, name: 'pfx_storm_cloud',
      cond: (st) => st.storm > 0.3 || st.cloud > 0.72,
      opacityFn: (st) => 0.36 * Math.min(1, Math.max(st.storm, (st.cloud - 0.55) * 1.4)),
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
    inst.mesh.scale.x = 1.25;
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
    b.ch.retrigger(boltSeed, 0.62);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1);
    fwd.normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const dist = 56 + ((boltSeed * 19) % 36);
    const lat = (((boltSeed * 31) % 32) - 16);
    const bx = THREE.MathUtils.clamp(camera.position.x + fwd.x * dist + right.x * lat, -70, 70);
    const bz = THREE.MathUtils.clamp(camera.position.z + fwd.z * dist + right.z * lat, -155, 15);
    b.mesh.position.set(bx, -0.8, bz);
    b.mesh.visible = true;
    b.life = b.maxLife;
    chThunder.retrigger(boltSeed + 3, 0.08);
    thunderInst.mesh.position.set(bx, -0.5, bz);
    thunderInst.mesh.visible = true;
    thunderLife = 1.75;
  }

  if (weather) {
    weather._pfxHooked = true;
  }

  return {
    root,
    channels,
    instances,
    triggerBolt,
    update(t, dt, camera, state = {}) {
      const st = { hours: 12, night: 0, wind: 1, rain: 0, cloud: 0, storm: 0, ritualActive: false, ...state };
      for (const ch of channels) ch.active = false;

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
        if (it.opacityFn) it.mat.opacity = it.opacityFn(st);
        it.ch.active = true;
        if (!it.flat) {
          it.mesh.rotation.y = Math.atan2(dx, dz);
        }
      }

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
