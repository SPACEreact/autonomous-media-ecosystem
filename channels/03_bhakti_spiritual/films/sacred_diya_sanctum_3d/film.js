// Garbhagriha — The Sacred Brass Diya (9:16, 24fps Linear HDR Three.js Cinema — Iteration 2 Refined)
// Inherits proven golden preset from `fee_leak_anatomy_3d_9x16`:
//   HalfFloatType MSAA(4), NoToneMapping -> Selective Bloom -> ACES Grade, FOV 40, RAIL Z 1.44..1.56m,
//   NaN-safe clamped GLSL shaders (ndotv [0,1], fwidth floor 1e-4, frag clamp <= 2.2), pure function of t.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { createFadingGridShaderParams } from '/knowledge_reusable/vfx_juice_8_steps_shaders.js';
import { W, H, clamp, lerp, seg, smooth, easeInOut, backOut, halton, hash } from './lib.js';

let capData = {
  total: 27.97,
  words: [],
  disclaimer: 'Garbhagriha · Agamic Temple Symbolism',
};
try {
  const resp = await fetch('./captions_data.json');
  if (resp.ok) capData = await resp.json();
} catch (_) {
  // Standalone defaults
}

export const total = capData.total || 27.97;
const SHUTTER = 0.5 / 24;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- Linear HDR Renderer + Environment ----------
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({
  canvas: stage,
  antialias: false,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const accum = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false });

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x080403);
scene.fog = new THREE.FogExp2(0x080403, 0.22);

const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.44;

function add(geo, material, x, y, z, parent = scene) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

// ---------- Procedural Carved Sandstone & Hammered Brass Canvas Textures ----------
function createSandstoneTextures() {
  const albedo = Object.assign(document.createElement('canvas'), { width: 512, height: 512 });
  const bump = Object.assign(document.createElement('canvas'), { width: 512, height: 512 });
  const ca = albedo.getContext('2d');
  const cb = bump.getContext('2d');

  ca.fillStyle = '#361f12';
  ca.fillRect(0, 0, 512, 512);
  cb.fillStyle = '#808080';
  cb.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 2000; i++) {
    const x = hash(i * 1.37) * 512;
    const y = hash(i * 2.91) * 512;
    const w = 4 + hash(i * 3.13) * 14;
    const h = 2 + hash(i * 4.71) * 6;
    const shade = Math.floor(38 + hash(i * 5.23) * 42);
    ca.fillStyle = `rgba(${shade + 24}, ${shade + 4}, ${Math.max(10, shade - 10)}, 0.36)`;
    ca.fillRect(x, y, w, h);
    const bVal = Math.floor(96 + hash(i * 6.17) * 60);
    cb.fillStyle = `rgba(${bVal}, ${bVal}, ${bVal}, 0.42)`;
    cb.fillRect(x, y, w, h);
  }
  for (let y = 64; y < 512; y += 64) {
    ca.fillStyle = 'rgba(18, 9, 4, 0.55)';
    ca.fillRect(0, y - 2, 512, 3);
    cb.fillStyle = 'rgba(35, 35, 35, 0.78)';
    cb.fillRect(0, y - 2, 512, 3);
    ca.strokeStyle = 'rgba(190, 134, 72, 0.22)';
    ca.lineWidth = 2;
    for (let x = 24; x < 512; x += 48) {
      ca.beginPath();
      ca.arc(x, y - 32, 12, 0, Math.PI * 2);
      ca.stroke();
      cb.strokeStyle = 'rgba(185, 185, 185, 0.40)';
      cb.beginPath();
      cb.arc(x, y - 32, 12, 0, Math.PI * 2);
      cb.stroke();
    }
  }
  const texA = new THREE.CanvasTexture(albedo);
  texA.colorSpace = THREE.SRGBColorSpace;
  texA.wrapS = texA.wrapT = THREE.RepeatWrapping;
  const texB = new THREE.CanvasTexture(bump);
  texB.wrapS = texB.wrapT = THREE.RepeatWrapping;
  return { map: texA, bumpMap: texB };
}

function createHammeredBrassBump() {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  const g = c.getContext('2d');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const x = hash(i * 2.13) * 256;
    const y = hash(i * 4.59) * 256;
    const r = 3 + hash(i * 7.77) * 7;
    const v = Math.floor(108 + hash(i * 9.31) * 42);
    g.fillStyle = `rgba(${v}, ${v}, ${v}, 0.30)`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(155, 155, 155, 0.22)';
  g.lineWidth = 1;
  for (let y = 0; y < 256; y += 3) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

const stoneTex = createSandstoneTextures();
const brassBump = createHammeredBrassBump();

const sandstoneMat = new THREE.MeshStandardMaterial({
  map: stoneTex.map,
  bumpMap: stoneTex.bumpMap,
  bumpScale: 0.011,
  roughness: 0.88,
  metalness: 0.03,
});
const darkGraniteMat = new THREE.MeshStandardMaterial({
  color: 0x130e0c,
  roughness: 0.30,
  metalness: 0.20,
});
const antiqueBrassMat = new THREE.MeshStandardMaterial({
  color: 0xc98a2c,
  bumpMap: brassBump,
  bumpScale: 0.0028,
  roughness: 0.24,
  metalness: 0.93,
});
const brightGoldMat = new THREE.MeshStandardMaterial({
  color: 0xeab338,
  roughness: 0.16,
  metalness: 0.95,
});
const bronzeMandalaMat = new THREE.MeshStandardMaterial({
  color: 0xa66e1e,
  bumpMap: brassBump,
  bumpScale: 0.002,
  roughness: 0.25,
  metalness: 0.92,
});
const copperAccentMat = new THREE.MeshStandardMaterial({
  color: 0xb04d1f,
  roughness: 0.30,
  metalness: 0.88,
});

// ---------- Sculpted Beveled Lotus Petal Geometry (Fix #2: replaces stiff 4-seg pyramids) ----------
function makeLotusPetalGeometry(width = 0.044, height = 0.072, depth = 0.008) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(width * 0.65, height * 0.18, width * 0.55, height * 0.68, 0, height);
  s.bezierCurveTo(-width * 0.55, height * 0.68, -width * 0.65, height * 0.18, 0, 0);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.002,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}
const mandalaPetalGeo = makeLotusPetalGeometry(0.042, 0.078, 0.007);
const altarPetalGeo = makeLotusPetalGeometry(0.036, 0.046, 0.006);

// ---------- Sanctum Granite Floor + Warm Gold Geometry Grid ----------
const floor = add(new THREE.PlaneGeometry(8, 8), darkGraniteMat, 0, 0, 0);
floor.rotation.x = -Math.PI / 2;

const sacredGrid = new THREE.Mesh(
  new THREE.PlaneGeometry(3.4, 3.4),
  new THREE.ShaderMaterial(
    createFadingGridShaderParams(THREE, {
      line: 0x78350f,
      center: 0xd97706,
      gridSize: 0.16,
      fadeRadius: 1.50,
    })
  )
);
sacredGrid.rotation.x = -Math.PI / 2;
sacredGrid.position.y = 0.0012;
scene.add(sacredGrid);

const floorRing = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.006, 12, 64), brightGoldMat);
floorRing.rotation.x = Math.PI / 2;
floorRing.position.y = 0.004;
scene.add(floorRing);

// ---------- Sanctum Backdrop Wall + Warm Niche Alcove ----------
const wallMat = new THREE.MeshStandardMaterial({
  map: stoneTex.map,
  bumpMap: stoneTex.bumpMap,
  bumpScale: 0.014,
  color: 0x4c301e,
  roughness: 0.92,
});
add(new THREE.BoxGeometry(3.2, 2.8, 0.12), wallMat, 0, 0.9, -0.98);
add(new THREE.BoxGeometry(0.14, 1.85, 0.16), sandstoneMat, -0.44, 0.72, -0.84);
add(new THREE.BoxGeometry(0.14, 1.85, 0.16), sandstoneMat, 0.44, 0.72, -0.84);
add(new THREE.BoxGeometry(1.12, 0.18, 0.22), sandstoneMat, 0, 1.48, -0.80);

const alcoveCanvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
{
  const ag = alcoveCanvas.getContext('2d');
  const rad = ag.createRadialGradient(128, 128, 8, 128, 128, 128);
  rad.addColorStop(0, 'rgba(234, 118, 28, 0.34)');
  rad.addColorStop(0.45, 'rgba(146, 64, 14, 0.16)');
  rad.addColorStop(1, 'rgba(8, 4, 3, 0)');
  ag.fillStyle = rad;
  ag.fillRect(0, 0, 256, 256);
}
const alcoveTex = new THREE.CanvasTexture(alcoveCanvas);
alcoveTex.colorSpace = THREE.SRGBColorSpace;
const alcoveGlow = new THREE.Mesh(
  new THREE.PlaneGeometry(1.05, 1.05),
  new THREE.MeshBasicMaterial({ map: alcoveTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
);
alcoveGlow.position.set(0, 0.56, -0.89);
scene.add(alcoveGlow);

// ---------- 4 Carved Fluted Sandstone Temple Pillars + Overhead Architrave ----------
function buildTemplePillar(x, z, scale = 1.0) {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);
  grp.scale.setScalar(scale);
  scene.add(grp);

  add(new THREE.BoxGeometry(0.24, 0.08, 0.24), sandstoneMat, 0, 0.04, 0, grp);
  add(new THREE.BoxGeometry(0.19, 0.06, 0.19), sandstoneMat, 0, 0.11, 0, grp);
  add(new THREE.CylinderGeometry(0.088, 0.105, 0.07, 16), sandstoneMat, 0, 0.175, 0, grp);

  add(new THREE.CylinderGeometry(0.072, 0.082, 0.92, 16), sandstoneMat, 0, 0.67, 0, grp);
  for (let f = 0; f < 8; f++) {
    const a = (f / 8) * Math.PI * 2;
    add(new THREE.CylinderGeometry(0.008, 0.009, 0.84, 6), sandstoneMat, Math.cos(a) * 0.074, 0.67, Math.sin(a) * 0.074, grp);
  }
  add(new THREE.TorusGeometry(0.080, 0.008, 8, 24), antiqueBrassMat, 0, 0.42, 0, grp).rotation.x = Math.PI / 2;
  add(new THREE.TorusGeometry(0.076, 0.008, 8, 24), antiqueBrassMat, 0, 0.92, 0, grp).rotation.x = Math.PI / 2;

  add(new THREE.CylinderGeometry(0.115, 0.072, 0.08, 16), sandstoneMat, 0, 1.17, 0, grp);
  add(new THREE.BoxGeometry(0.25, 0.08, 0.25), sandstoneMat, 0, 1.25, 0, grp);
}

buildTemplePillar(-0.46, -0.34, 0.96);
buildTemplePillar(0.46, -0.34, 0.96);
buildTemplePillar(-0.34, -0.68, 0.90);
buildTemplePillar(0.34, -0.68, 0.90);
add(new THREE.BoxGeometry(1.26, 0.12, 0.22), sandstoneMat, 0, 1.28, -0.34);

// ---------- Stepped Circular Sandstone Altar Plinth + Clean Seated Lotus Collar ----------
const altar = new THREE.Group();
scene.add(altar);
const altarPts = [
  new THREE.Vector2(0.0, 0.0),
  new THREE.Vector2(0.36, 0.0),
  new THREE.Vector2(0.36, 0.036),
  new THREE.Vector2(0.31, 0.048),
  new THREE.Vector2(0.31, 0.080),
  new THREE.Vector2(0.255, 0.095),
  new THREE.Vector2(0.250, 0.125),
  new THREE.Vector2(0.0, 0.125),
];
add(new THREE.LatheGeometry(altarPts, 48), sandstoneMat, 0, 0, 0, altar);
// Dedicated brass collar ring holding sculpted lotus petals cleanly without clipping sandstone
const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.246, 0.008, 10, 48), antiqueBrassMat);
collarRing.rotation.x = Math.PI / 2;
collarRing.position.y = 0.126;
altar.add(collarRing);

for (let i = 0; i < 16; i++) {
  const a = (i / 16) * Math.PI * 2;
  const pMesh = add(altarPetalGeo, copperAccentMat, Math.cos(a) * 0.248, 0.124, Math.sin(a) * 0.248, altar);
  pMesh.rotation.order = 'YXZ';
  pMesh.rotation.y = -a + Math.PI * 0.5;
  pMesh.rotation.x = 1.05; // Gently flared outward lotus gallery around altar rim
}

// ---------- Hero Sculpture: Ornate Standing 5-Wick Temple Brass Deepam ----------
const deepam = new THREE.Group();
deepam.position.set(0, 0.125, 0);
scene.add(deepam);

const deepamPts = [
  new THREE.Vector2(0.0, 0.0),
  new THREE.Vector2(0.155, 0.0),
  new THREE.Vector2(0.162, 0.014),
  new THREE.Vector2(0.135, 0.028),
  new THREE.Vector2(0.105, 0.050),
  new THREE.Vector2(0.052, 0.072),
  new THREE.Vector2(0.042, 0.095),
  new THREE.Vector2(0.058, 0.120),
  new THREE.Vector2(0.036, 0.155),
  new THREE.Vector2(0.032, 0.215),
  new THREE.Vector2(0.054, 0.242),
  new THREE.Vector2(0.030, 0.268),
  new THREE.Vector2(0.048, 0.292),
  new THREE.Vector2(0.135, 0.312),
  new THREE.Vector2(0.188, 0.342),
  new THREE.Vector2(0.194, 0.365),
  new THREE.Vector2(0.172, 0.368),
  new THREE.Vector2(0.140, 0.332),
  new THREE.Vector2(0.042, 0.324),
  new THREE.Vector2(0.032, 0.355),
  new THREE.Vector2(0.048, 0.390),
  new THREE.Vector2(0.024, 0.425),
  new THREE.Vector2(0.012, 0.460),
  new THREE.Vector2(0.0, 0.478),
];
const deepamBody = add(new THREE.LatheGeometry(deepamPts, 64), antiqueBrassMat, 0, 0, 0, deepam);
deepamBody.castShadow = true;

add(new THREE.TorusGeometry(0.058, 0.008, 12, 32), brightGoldMat, 0, 0.120, 0, deepam).rotation.x = Math.PI / 2;
add(new THREE.TorusGeometry(0.054, 0.008, 12, 32), brightGoldMat, 0, 0.242, 0, deepam).rotation.x = Math.PI / 2;
add(new THREE.TorusGeometry(0.186, 0.009, 12, 48), brightGoldMat, 0, 0.362, 0, deepam).rotation.x = Math.PI / 2;

const oilPoolMat = new THREE.MeshPhysicalMaterial({
  color: 0xd97706,
  emissive: 0x78350f,
  emissiveIntensity: 0.40,
  roughness: 0.08,
  metalness: 0.05,
  transmission: 0.25,
});
add(new THREE.CylinderGeometry(0.165, 0.125, 0.016, 40), oilPoolMat, 0, 0.340, 0, deepam);

// ---------- Fix #1: Dual-Zone Layered Living Flame Shader (NormalBlending Rich Saffron-Amber Envelope + Compact Hot Core) ----------
function makeFlameMaterial(seedVal) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIgnite: { value: 0 },
      uSeed: { value: seedVal },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uIgnite;
      uniform float uSeed;
      varying float vH;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        vH = clamp(position.y, 0.0, 1.0);
        vec3 pos = position;
        float sway = sin(uTime * 6.8 + vH * 5.6 + uSeed) * 0.022 * vH * vH;
        float swayZ = cos(uTime * 5.2 + vH * 4.8 + uSeed * 1.3) * 0.015 * vH * vH;
        float breathe = 1.0 + 0.06 * sin(uTime * 10.5 + uSeed) * (1.0 - vH);
        pos.x = pos.x * breathe + sway;
        pos.z = pos.z * breathe + swayZ;
        pos *= max(0.001, uIgnite);
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIgnite;
      uniform float uSeed;
      varying float vH;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        float ndotv = clamp(abs(dot(normalize(vNormalV), normalize(vViewDir))), 0.0, 1.0);
        float pulse = 0.93 + 0.07 * sin(uTime * 11.5 + uSeed);

        // Rich saffron-vermilion outer fire tongue, luminous amber mid, compact hot white-gold base heart
        vec3 baseBlue = vec3(0.28, 0.45, 0.92);
        vec3 tipCrimson = vec3(0.72, 0.14, 0.02);
        vec3 outerOrange = vec3(0.95, 0.30, 0.03);
        vec3 midGold = vec3(1.18, 0.62, 0.08);
        vec3 hotCore = vec3(1.65, 1.32, 0.68);

        float coreMask = smoothstep(0.52, 0.92, ndotv) * (1.0 - smoothstep(0.14, 0.56, vH));
        vec3 col = mix(outerOrange, tipCrimson, smoothstep(0.55, 0.98, vH));
        col = mix(col, midGold, smoothstep(0.22, 0.72, ndotv) * (1.0 - vH * 0.45));
        col = mix(col, baseBlue, smoothstep(0.14, 0.02, vH) * (1.0 - ndotv * 0.5) * 0.65);
        col = mix(col, hotCore, coreMask);

        float silhouetteFade = smoothstep(0.0, 0.10, vH) * (1.0 - smoothstep(0.68, 1.0, vH));
        float edgeSoft = 0.32 + 0.68 * pow(ndotv, 0.85);
        float alpha = clamp(uIgnite * pulse * silhouetteFade * edgeSoft, 0.0, 0.96);
        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.85)), alpha);
      }
    `,
  });
}

const flamePts = [];
for (let i = 0; i <= 24; i++) {
  const k = i / 24;
  // Sleek traditional oil-lamp flame taper
  const r = Math.sin(Math.pow(k, 0.52) * Math.PI) * (1.0 - k * 0.52) * 0.25;
  flamePts.push(new THREE.Vector2(Math.max(0.0, r), k));
}
const flameGeo = new THREE.LatheGeometry(flamePts, 28);
const cottonMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.95 });

const wickSpecs = [
  { x: 0, z: 0.184, r: 0.0, igniteAt: 0.20, scale: 0.118, seed: 1.1 },
  { x: -0.174, z: 0.056, r: -1.26, igniteAt: 0.30, scale: 0.092, seed: 2.3 },
  { x: 0.174, z: 0.056, r: 1.26, igniteAt: 0.34, scale: 0.092, seed: 3.7 },
  { x: -0.108, z: -0.148, r: -2.51, igniteAt: 0.38, scale: 0.090, seed: 5.1 },
  { x: 0.108, z: -0.148, r: 2.51, igniteAt: 0.42, scale: 0.090, seed: 6.4 },
];

const flames = [];
wickSpecs.forEach((ws) => {
  const spout = add(new THREE.ConeGeometry(0.022, 0.048, 12), copperAccentMat, ws.x, 0.362, ws.z, deepam);
  spout.rotation.x = Math.PI * 0.36;
  spout.rotation.z = -ws.r * 0.4;

  add(new THREE.CylinderGeometry(0.004, 0.006, 0.022, 8), cottonMat, ws.x, 0.370, ws.z, deepam);

  const fMat = makeFlameMaterial(ws.seed);
  const fMesh = new THREE.Mesh(flameGeo, fMat);
  fMesh.position.set(ws.x, 0.374, ws.z);
  fMesh.scale.set(ws.scale, ws.scale * 1.48, ws.scale);
  fMesh.renderOrder = 2;
  deepam.add(fMesh);
  flames.push({ mesh: fMesh, mat: fMat, igniteAt: ws.igniteAt });
});

// Refined Act 1 Descending Sacred Spark (Flame-teardrop ember + radial aura sprite)
const sparkGroup = new THREE.Group();
scene.add(sparkGroup);
const sparkMat = makeFlameMaterial(9.7);
sparkMat.uniforms.uIgnite.value = 1.0;
const sparkTeardrop = new THREE.Mesh(flameGeo, sparkMat);
sparkTeardrop.scale.set(0.024, 0.046, 0.024);
const sparkHaloMat = new THREE.MeshBasicMaterial({
  map: alcoveTex,
  color: 0xfbbf24,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  opacity: 0.85,
});
const sparkHalo = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.14), sparkHaloMat);
sparkHalo.position.y = 0.018;
sparkGroup.add(sparkTeardrop, sparkHalo);

// ---------- Sculpted Golden Lotus Mandala Halo behind Deepam ----------
const mandala = new THREE.Group();
mandala.position.set(0, 0.56, -0.26);
scene.add(mandala);

add(new THREE.TorusGeometry(0.28, 0.0075, 14, 64), bronzeMandalaMat, 0, 0, 0, mandala);
add(new THREE.TorusGeometry(0.21, 0.005, 12, 48), antiqueBrassMat, 0, 0, 0, mandala);
const petalsRing = new THREE.Group();
mandala.add(petalsRing);
for (let i = 0; i < 12; i++) {
  const a = (i / 12) * Math.PI * 2;
  const pet = new THREE.Mesh(mandalaPetalGeo, i % 2 === 0 ? brightGoldMat : bronzeMandalaMat);
  pet.position.set(Math.cos(a) * 0.214, Math.sin(a) * 0.214, 0);
  pet.rotation.z = a - Math.PI / 2;
  petalsRing.add(pet);
}
const triA = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.004, 6, 3), brightGoldMat);
const triB = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.004, 6, 3), brightGoldMat);
triB.rotation.z = Math.PI / 3;
mandala.add(triA, triB);

// ---------- Volumetric Soft Temple Light Shafts ----------
function makeGodRay(xPos, zPos, rotZ) {
  const geo = new THREE.ConeGeometry(0.32, 1.5, 20, 1, true);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uIntensity: { value: 0.08 } },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float ndotv = clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0);
        float beam = pow(ndotv, 1.8) * smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
        vec3 col = vec3(1.0, 0.70, 0.26) * uIntensity * beam;
        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.2)), clamp(beam * uIntensity, 0.0, 0.28));
      }
    `,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(xPos, 0.85, zPos);
  m.rotation.z = rotZ;
  scene.add(m);
  return mat;
}
const rayMatL = makeGodRay(-0.18, -0.18, -0.22);
const rayMatR = makeGodRay(0.20, -0.24, 0.19);

// ---------- Fix #3: Curved Organic Marigold Petals Orbiting OUTSIDE Flame Radius (r >= 0.31) ----------
const EMBER_N = 180;
const emberGeo = new THREE.BufferGeometry();
const emberPos = new Float32Array(EMBER_N * 3);
emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
const emberPts = new THREE.Points(
  emberGeo,
  new THREE.PointsMaterial({ color: 0xfde68a, size: 0.0055, transparent: true, opacity: 0.50, blending: THREE.AdditiveBlending, depthWrite: false })
);
scene.add(emberPts);

const curvedPetalGeo = new THREE.PlaneGeometry(0.017, 0.024, 3, 3);
{
  const posAttr = curvedPetalGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    // Natural cup-shaped marigold petal curve + slight tip curl
    posAttr.setZ(i, -(px * px * 16.0 + py * py * 8.0));
  }
  curvedPetalGeo.computeVertexNormals();
}
const marigoldMat = new THREE.MeshStandardMaterial({
  color: 0xf97316,
  emissive: 0x9a3412,
  emissiveIntensity: 0.22,
  roughness: 0.58,
  side: THREE.DoubleSide,
});
const petals = [];
for (let i = 0; i < 28; i++) {
  const pm = new THREE.Mesh(curvedPetalGeo, marigoldMat);
  scene.add(pm);
  petals.push(pm);
}

// ---------- Fix #4: Balanced Sanctum Contrast Lighting ----------
const diyaLight = new THREE.PointLight(0xff9430, 0.4, 2.7, 1.5);
diyaLight.position.set(0, 0.56, 0.08);
diyaLight.castShadow = true;
diyaLight.shadow.mapSize.set(1024, 1024);
diyaLight.shadow.bias = -0.0004;
scene.add(diyaLight);

const sanctumKey = new THREE.DirectionalLight(0xffcf88, 0.68);
sanctumKey.position.set(1.1, 1.85, 1.2);
sanctumKey.castShadow = true;
sanctumKey.shadow.mapSize.set(1024, 1024);
scene.add(sanctumKey);

const coolRim = new THREE.DirectionalLight(0x64748b, 0.48);
coolRim.position.set(-1.3, 1.4, -0.4);
scene.add(coolRim);

// ---------- Deterministic Pose Function ----------
function pose(t) {
  const f = clamp(t / total);

  const sparkIn = seg(f, 0.02, 0.21);
  const sparkAlpha = sparkIn > 0 && f < 0.22 ? Math.sin(clamp(seg(f, 0.02, 0.22)) * Math.PI) : 0;
  sparkGroup.visible = sparkAlpha > 0.01;
  sparkGroup.position.set(Math.sin(t * 4.0) * 0.02 * (1 - sparkIn), lerp(0.92, 0.49, smooth(sparkIn)), 0.184);
  sparkMat.uniforms.uTime.value = t;
  sparkMat.uniforms.uIgnite.value = sparkAlpha;
  sparkHaloMat.opacity = sparkAlpha * 0.72;

  let litEnergy = 0;
  flames.forEach((fl) => {
    const k = clamp(backOut(seg(f, fl.igniteAt, fl.igniteAt + 0.07)));
    fl.mat.uniforms.uTime.value = t;
    fl.mat.uniforms.uIgnite.value = k;
    litEnergy += k;
  });
  const flicker = 1.0 + 0.07 * Math.sin(t * 14.0) + 0.04 * Math.cos(t * 23.0);
  diyaLight.intensity = (0.30 + (litEnergy / 5.0) * 2.15) * flicker;
  oilPoolMat.emissiveIntensity = 0.20 + (litEnergy / 5.0) * 0.75;
  rayMatL.uniforms.uIntensity.value = 0.03 + 0.08 * smooth(seg(f, 0.20, 0.65));
  rayMatR.uniforms.uIntensity.value = 0.025 + 0.075 * smooth(seg(f, 0.28, 0.72));

  const manReveal = smooth(seg(f, 0.24, 0.62));
  mandala.scale.setScalar(lerp(0.72, 1.0, manReveal));
  petalsRing.rotation.z = t * 0.14;
  triA.rotation.z = -t * 0.09;
  triB.rotation.z = Math.PI / 3 + t * 0.09;

  for (let i = 0; i < EMBER_N; i++) {
    const rad = 0.22 + hash(i * 3.7) * 0.54;
    const ang = hash(i * 5.9) * Math.PI * 2 + t * (0.14 + hash(i * 2.3) * 0.16);
    const baseY = hash(i * 8.1) * 1.08;
    const hy = (baseY + t * (0.04 + hash(i * 4.3) * 0.05)) % 1.15;
    emberPos[i * 3] = Math.cos(ang) * rad;
    emberPos[i * 3 + 1] = hy;
    emberPos[i * 3 + 2] = Math.sin(ang) * rad - 0.1;
  }
  emberGeo.attributes.position.needsUpdate = true;

  for (let i = 0; i < petals.length; i++) {
    const pm = petals[i];
    const phase = hash(i * 11.1);
    const orbit = 0.31 + hash(i * 13.3) * 0.28; // Always keeps central r<0.31 flame zone spotless
    const ang = phase * Math.PI * 2 + t * 0.22;
    const yDrop = (1.06 - ((phase + t * 0.052) % 1.0) * 1.04);
    pm.position.set(Math.cos(ang) * orbit, Math.max(0.02, yDrop), Math.sin(ang) * orbit * 0.65);
    pm.rotation.set(t * 0.8 + i, t * 0.55 + i, Math.sin(t + i) * 0.5);
  }
}

// ---------- Proven 9:16 Camera Framing (FOV 40, Clean Arc) ----------
const camera = new THREE.PerspectiveCamera(40, W / H, 0.05, 25);
const RAIL = new THREE.CubicBezierCurve3(
  V(-0.14, 0.52, 1.54),
  V(-0.20, 0.55, 1.44),
  V(0.16, 0.60, 1.45),
  V(0.0, 0.56, 1.56)
);
const LOOK_A = V(0.0, 0.45, -0.02);
const LOOK_B = V(0.0, 0.49, -0.04);
const eye = V(0, 0, 0), look = V(0, 0, 0), right = V(0, 0, 0), up = V(0, 0, 0);

function shoot(t, k, n) {
  const p = easeInOut(seg(t, 0.0, total - 0.3));
  RAIL.getPoint(p, eye);
  look.copy(LOOK_A).lerp(LOOK_B, p);
  camera.position.copy(eye);
  camera.up.set(0, 1, 0);
  camera.lookAt(look);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  if (n === 1) return;

  const F = eye.distanceTo(V(0, 0.48, 0));
  const lens = 0.0032;
  const a = Math.sqrt(halton(k + 1, 2)) * lens;
  const b = halton(k + 1, 3) * Math.PI * 2;
  const lx = Math.cos(b) * a, ly = Math.sin(b) * a;
  right.setFromMatrixColumn(camera.matrixWorld, 0);
  up.setFromMatrixColumn(camera.matrixWorld, 1);
  camera.position.addScaledVector(right, lx).addScaledVector(up, ly);
  camera.updateMatrixWorld();
  const e = camera.projectionMatrix.elements;
  const jx = halton(k + 1, 5) - 0.5, jy = halton(k + 1, 7) - 0.5;
  e[8] += -e[0] * lx / F + 2 * jx / W;
  e[9] += -e[5] * ly / F + 2 * jy / H;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

function jitterLights(k, n) {
  const s = n > 1 ? 0.08 : 0;
  sanctumKey.position.set(1.1 + (halton(k + 1, 11) - 0.5) * s, 1.85 + (halton(k + 1, 13) - 0.5) * s, 1.2 + (halton(k + 1, 17) - 0.5) * s);
}

// ---------- Fix #5: Header Backing Pill + Untold Katha Gold-Pop Captions ----------
const capCanvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
const cg = capCanvas.getContext('2d');
const capTex = new THREE.CanvasTexture(capCanvas);
capTex.colorSpace = THREE.SRGBColorSpace;
const POWER = new Set(['MANTRA', 'TEMPLE', 'BRASS', 'LAMP', 'SACRED', 'FLAME', 'GOLDEN', 'LIGHT', 'DIYA', 'DARKNESS', 'CALM']);

function drawOverlay(t) {
  cg.clearRect(0, 0, W, H);

  // Subtle dark pill behind top editorial tag for guaranteed contrast against embers
  cg.fillStyle = 'rgba(10, 6, 4, 0.72)';
  cg.strokeStyle = 'rgba(245, 158, 11, 0.35)';
  cg.lineWidth = 1.5;
  cg.beginPath();
  cg.roundRect(W / 2 - 205, 48, 410, 36, 18);
  cg.fill();
  cg.stroke();

  cg.textAlign = 'center';
  cg.textBaseline = 'middle';
  cg.font = '700 17px "Segoe UI", Arial, sans-serif';
  cg.fillStyle = '#fbbf24';
  cg.fillText('GARBHAGRIHA  ·  SACRED SYMBOLISM', W / 2, 66);

  const words = capData.words || [];
  let activeIdx = -1;
  for (let i = 0; i < words.length; i++) {
    if (t >= words[i].start - 0.03 && t <= words[i].end + 0.16) {
      activeIdx = i;
      break;
    }
  }
  if (activeIdx === -1) {
    for (let i = words.length - 1; i >= 0; i--) {
      if (t >= words[i].start && t <= words[i].end + 0.45) {
        activeIdx = i;
        break;
      }
    }
  }

  if (activeIdx >= 0) {
    const start = Math.floor(activeIdx / 3) * 3;
    const chunk = words.slice(start, start + 3);
    cg.font = '800 38px "Segoe UI", Arial, sans-serif';
    cg.textBaseline = 'middle';
    cg.textAlign = 'left';
    const line = chunk.map((w) => w.word.toUpperCase()).join(' ');
    const lineW = cg.measureText(line).width;
    let x = W / 2 - lineW / 2;
    const yCap = 1068;

    cg.fillStyle = 'rgba(10, 6, 4, 0.80)';
    cg.strokeStyle = 'rgba(245, 158, 11, 0.48)';
    cg.lineWidth = 2;
    cg.beginPath();
    cg.roundRect(Math.max(24, x - 26), yCap - 34, Math.min(W - 48, lineW + 52), 68, 16);
    cg.fill();
    cg.stroke();

    for (let i = 0; i < chunk.length; i++) {
      const wObj = chunk[i];
      const txt = wObj.word.toUpperCase();
      const clean = txt.replace(/[^A-Z0-9]/g, '');
      const isCur = start + i === activeIdx;
      const k = seg(t, wObj.start - 0.03, wObj.start + 0.07);
      cg.shadowColor = 'rgba(0,0,0,0.9)';
      cg.shadowBlur = 10;
      cg.fillStyle = isCur ? (POWER.has(clean) ? '#fbbf24' : '#fde68a') : '#faf3e3';
      cg.fillText(txt, x, yCap + (isCur ? -5 * backOut(k) : 0));
      x += cg.measureText(txt + ' ').width;
    }
  }
  cg.shadowBlur = 0;
  capTex.needsUpdate = true;
}

// ---------- Post Pipeline (Higher threshold 0.96 + Lower bloom 0.21 so brass stays crisp) ----------
const vert = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const addPass = new FullScreenQuad(
  new THREE.ShaderMaterial({
    uniforms: { tex: { value: null }, w: { value: 1 } },
    vertexShader: vert,
    fragmentShader: 'uniform sampler2D tex; uniform float w; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(tex, vUv).rgb * w, 1.0); }',
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendEquation: THREE.AddEquation,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  })
);
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.21, 0.40, 0.96);
const grade = new FullScreenQuad(
  new THREE.ShaderMaterial({
    uniforms: { tex: { value: accum.texture }, cap: { value: capTex }, seed: { value: 0 }, exposure: { value: 1 } },
    vertexShader: vert,
    fragmentShader: `uniform sampler2D tex, cap; uniform float seed, exposure; varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
      vec3 aces(vec3 x) { return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      void main() {
        vec2 d = vUv - 0.5; float ca = dot(d, d) * 0.004;
        vec3 c = vec3(texture2D(tex, vUv + d * ca).r, texture2D(tex, vUv).g, texture2D(tex, vUv - d * ca).b) * exposure;
        c = aces(c);
        c *= mix(1.0, 0.70, smoothstep(0.42, 0.96, length(d * vec2(1.0, 0.82)) * 1.42));
        c = srgb(c);
        c += (h(vUv * 1000.0) - 0.5) * 0.018 * (1.0 - 0.55 * dot(c, vec3(0.33)));
        vec4 k = texture2D(cap, vUv); c = c * (1.0 - k.a) + k.rgb;
        gl_FragColor = vec4(c, 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  })
);

export function renderAt(t, n = 1) {
  drawOverlay(t);
  renderer.setRenderTarget(accum);
  renderer.setClearColor(0x000000, 1);
  renderer.clear();
  for (let k = 0; k < n; k++) {
    const ts = n === 1 ? t : t + ((k + 0.5) / n - 0.5) * SHUTTER;
    pose(ts);
    shoot(ts, k, n);
    jitterLights(k, n);
    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    addPass.material.uniforms.tex.value = rt.texture;
    addPass.material.uniforms.w.value = 1 / n;
    renderer.setRenderTarget(accum);
    renderer.autoClear = false;
    addPass.render(renderer);
    renderer.autoClear = true;
  }
  bloom.render(renderer, accum, accum, 0, false);
  grade.material.uniforms.seed.value = (t * 24) % 97;
  grade.material.uniforms.exposure.value = 1.02 * smooth(seg(t, 0, 0.25)) * (1 - smooth(seg(t, total - 0.2, total)));
  renderer.setRenderTarget(null);
  grade.render(renderer);
}
window.renderAt = renderAt;
window.total = total;
