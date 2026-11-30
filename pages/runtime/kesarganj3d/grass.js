// GPU-instanced wind-swept interactive grass across Kesarganj's riverbanks,
// Shiva grove meadow, chowk park borders, and orchard verges (1 draw call).
import * as THREE from 'three';
import * as TX from './textures.js?v=mx32jk6m';
import { swayUniforms } from './foliage.js?v=mx32jk6m';

function createTuftGeometry() {
  // 4 crossed tapered blades per tuft (12 triangles total -> fuller, lush clumping)
  const positions = [];
  const colors = [];
  const baseC = new THREE.Color('#3b6226');
  const tipC = new THREE.Color('#a6c64e');
  const blades = [
    { ang: 0.0,   w: 0.095, h: 0.36, lean: 0.09 },
    { ang: 0.82,  w: 0.088, h: 0.30, lean: 0.12 },
    { ang: 1.65,  w: 0.090, h: 0.33, lean: 0.10 },
    { ang: 2.45,  w: 0.082, h: 0.27, lean: 0.11 },
  ];
  const pushV = (x, y, z, col) => { positions.push(x, y, z); colors.push(col.r, col.g, col.b); };
  for (const b of blades) {
    const ca = Math.cos(b.ang), sa = Math.sin(b.ang);
    const nx = -sa, nz = ca;
    const hw = b.w * 0.5, mh = b.h * 0.52, mw = hw * 0.55;
    const blx = -ca * hw, blz = -sa * hw;
    const brx =  ca * hw, brz =  sa * hw;
    const mlx = -ca * mw + nx * b.lean * 0.45, mlz = -sa * mw + nz * b.lean * 0.45;
    const mrx =  ca * mw + nx * b.lean * 0.45, mrz =  sa * mw + nz * b.lean * 0.45;
    const tx  = nx * b.lean, tz = nz * b.lean;
    const midC = baseC.clone().lerp(tipC, 0.55);

    // Lower quad (2 tris)
    pushV(blx, 0, blz, baseC); pushV(brx, 0, brz, baseC); pushV(mrx, mh, mrz, midC);
    pushV(blx, 0, blz, baseC); pushV(mrx, mh, mrz, midC); pushV(mlx, mh, mlz, midC);
    // Upper tip triangle
    pushV(mlx, mh, mlz, midC); pushV(mrx, mh, mrz, midC); pushV(tx, b.h, tz, tipC);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

// Curated earth/meadow zones avoiding paved lane, ghat stone steps, buildings, and river water
const ZONES = [
  // Riverbank embankment & tree verges (south of ghat steps edge)
  { x0: -32, x1: -13, z0: -37.8, z1: -31.8, clusters: 110, per: 6 },
  { x0: -2.0, x1: 32, z0: -39.5, z1: -31.8, clusters: 210, per: 7 },
  // Shiva grove meadow & far bank across the causeway
  { x0: -12, x1: 38, z0: -134, z1: -87.5, clusters: 360, per: 7 },
  // Clock Tower Chowk park flowerbed margins
  { x0: -23.5, x1: -7.5, z0: 6.5, z1: 19.0, clusters: 95, per: 6 },
  // Aarav's lane & western tree verges
  { x0: -35.5, x1: -19.5, z0: -31.5, z1: -8.5, clusters: 120, per: 6 },
  // Station embankment & bazaar shoulders (safely outside central lane |z| < 3.6)
  { x0: 11.0, x1: 35.0, z0: -18.0, z1: -8.5, clusters: 90, per: 6 },
];

export function buildGrass(scene, { col, low = false } = {}) {
  const factor = low ? 0.35 : 1.0;
  let seed = 7717;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

  const placements = [];
  for (const z of ZONES) {
    const nc = Math.round(z.clusters * factor);
    for (let c = 0; c < nc; c++) {
      const cx = z.x0 + rnd() * (z.x1 - z.x0);
      const cz = z.z0 + rnd() * (z.z1 - z.z0);
      for (let i = 0; i < z.per; i++) {
        const ang = rnd() * 6.283, rad = 0.08 + rnd() * 0.52;
        const x = cx + Math.cos(ang) * rad;
        const zz = cz + Math.sin(ang) * rad;
        // Keep clear of main bazaar street paving & ghat stone steps
        if (Math.abs(zz) < 3.6) continue;
        if (x > -14.5 && x < -1.5 && zz < -38.0 && zz > -43.0) continue;
        // Keep Shiva dhuni pit & courtyard plinth clear
        if (Math.hypot(x - 14, zz + 116) < 4.8) continue;
        if (col) {
          const g = col.ground(x, zz, 2.2);
          // Only grow on true earth ground (y ~ 0); skip raised stone plinths, ghat chhatris & steps
          if (g.water || !Number.isFinite(g.y) || g.y > 0.14 || g.y < -0.25) continue;
          if (col.blocked(x, zz, g.y, 0.28)) continue;
          placements.push([x, g.y, zz, rnd()]);
        } else {
          placements.push([x, 0, zz, rnd()]);
        }
      }
    }
  }

  const grassUniforms = {
    uCamPos: { value: new THREE.Vector3() },
    uPlayerPos: { value: new THREE.Vector3(0, -100, 0) },
    uWet: { value: 0 },
  };

  const geo = createTuftGeometry();
  const mat = new THREE.MeshToonMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    gradientMap: TX.toonRamp(),
  });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, swayUniforms, grassUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float kgT, kgWind, uWet;
        uniform vec3 uCamPos, uPlayerPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 instPos = instanceMatrix[3].xyz;
        float h = clamp(position.y / 0.34, 0.0, 1.0);
        // Smooth distance cull fade (34m -> 46m) so horizon stays fast without popping
        float distFade = 1.0 - smoothstep(34.0, 46.0, distance(instPos.xz, uCamPos.xz));
        transformed *= distFade;
        // Rolling wind gust waves weighted quadratically by blade height
        float ph = instPos.x * 0.45 + instPos.z * 0.35;
        float gust = sin(kgT * 2.1 + ph) + 0.45 * cos(kgT * 3.4 - instPos.x * 0.7);
        float swayAmt = (0.065 + 0.045 * kgWind) * h * h;
        transformed.x += gust * swayAmt;
        transformed.z += sin(kgT * 1.6 + ph * 1.3) * swayAmt * 0.55;
        // Interactive bend-away as player walks through grass
        vec2 dp = instPos.xz - uPlayerPos.xz;
        float d2 = dot(dp, dp);
        if (d2 < 1.0 && abs(instPos.y - uPlayerPos.y) < 1.2) {
          float push = (1.0 - sqrt(d2)) * 0.32 * h;
          vec2 dir = dp * inversesqrt(max(d2, 1e-4));
          transformed.x += dir.x * push;
          transformed.z += dir.y * push;
          transformed.y *= (1.0 - push * 0.55);
        }`);
  };
  mat.customProgramCacheKey = () => 'kgInstancedGrass';

  const count = placements.length;
  const im = new THREE.InstancedMesh(geo, mat, count);
  im.castShadow = false;
  im.receiveShadow = true;
  im.frustumCulled = false;
  im.userData.keep = true;
  im.userData.noBake = true;
  im.name = 'kesarganj_grass';

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), colC = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const [x, y, z, r] = placements[i];
    p.set(x, y, z);
    e.set(0, r * Math.PI * 2, (r - 0.5) * 0.14);
    q.setFromEuler(e);
    const xzSc = 0.85 + r * 0.55;
    const ySc = 0.75 + ((i * 37) % 100) / 100 * 0.75;
    s.set(xzSc, ySc, xzSc);
    m4.compose(p, q, s);
    im.setMatrixAt(i, m4);

    // Rich sunlit emerald/olive variation + 5% warm marigold/wildflower tufts
    if (r > 0.95) colC.set('#d99028');
    else if (r > 0.93) colC.set('#cc507a');
    else colC.setHSL(0.24 + (r - 0.5) * 0.05, 0.42 + r * 0.16, 0.86 + r * 0.24);
    im.setColorAt(i, colC);
  }
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  scene.add(im);

  return {
    mesh: im,
    count,
    update(camera, playerPos, wet = 0) {
      grassUniforms.uCamPos.value.copy(camera.position);
      if (playerPos) grassUniforms.uPlayerPos.value.copy(playerPos);
      grassUniforms.uWet.value = wet;
    },
  };
}
