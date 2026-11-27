// Vikram Mehta — The Rs 50 Chai Rule (Sunlit HD-2D Pixel Art + Three.js Cinema, 9:16 24fps — Iteration 2)
// Bright Morning Daylight Identity (STRICTLY NOT DARK):
//   Awaited NearestFilter Nano Banana HD-2D sprites + sky-cropped balcony skyline backdrop + teal balcony pickets,
//   Real 3D oak tabletop + voxel gold coin stacks + PCFShadowMap sunlight + Kodak Portra Daylight Grade.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { W, H, clamp, lerp, seg, smooth, easeInOut, backOut, halton, hash } from './lib.js';

let capData = {
  total: 22.49,
  words: [],
  disclaimer: 'Educational content only — not personalized financial, investment, or tax advice.',
};
try {
  const resp = await fetch('./captions_data.json');
  if (resp.ok) capData = await resp.json();
} catch (_) {
  // Standalone defaults
}

export const total = capData.total || 22.49;
const SHUTTER = 0.5 / 24;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- Fix #1: Await Texture Decoding BEFORE First Frame ----------
const texLoader = new THREE.TextureLoader();
function loadPixelTexAsync(url) {
  return new Promise((resolve, reject) => {
    texLoader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.generateMipmaps = true;
        resolve(tex);
      },
      undefined,
      reject
    );
  });
}

const [heroBgTex, chaiTex, vaultTex] = await Promise.all([
  loadPixelTexAsync('/brand/visual_identity_hero.png'),
  loadPixelTexAsync('./assets/prop_chai_glass.png'),
  loadPixelTexAsync('./assets/prop_coin_machine.png'),
]);

// Crop ONLY the sunlit balcony skyline + trees + morning sky (top 48%) so background never duplicates tabletop props!
heroBgTex.wrapS = THREE.ClampToEdgeWrapping;
heroBgTex.wrapT = THREE.ClampToEdgeWrapping;
heroBgTex.repeat.set(1.0, 0.48);
heroBgTex.offset.set(0.0, 0.52);

// ---------- Bright Daylight Linear HDR Renderer ----------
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
scene.background = new THREE.Color(0xdbeaf2);
scene.fog = new THREE.FogExp2(0xf5e8d0, 0.055);

const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.68;

// ---------- Bright Morning Sky Dome (NOT dark!) ----------
const skyGeo = new THREE.SphereGeometry(8.0, 24, 16);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  vertexShader: `
    varying float vY;
    void main() {
      vY = normalize(position).y;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    varying float vY;
    void main() {
      float k = clamp(vY * 0.5 + 0.5, 0.0, 1.0);
      vec3 horizon = vec3(0.95, 0.86, 0.72);
      vec3 midSky = vec3(0.70, 0.86, 0.94);
      vec3 zenith = vec3(0.42, 0.72, 0.88);
      vec3 col = mix(horizon, midSky, smoothstep(0.42, 0.66, k));
      col = mix(col, zenith, smoothstep(0.66, 0.96, k));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
scene.add(new THREE.Mesh(skyGeo, skyMat));

// ---------- Procedural Sunlit Oak Wood & Cream Ruled Ledger Textures ----------
function makeOakTexture() {
  const c = Object.assign(document.createElement('canvas'), { width: 512, height: 512 });
  const g = c.getContext('2d');
  g.fillStyle = '#cf9a62';
  g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    g.fillStyle = y % 128 === 0 ? 'rgba(180, 118, 58, 0.14)' : 'rgba(245, 212, 162, 0.14)';
    g.fillRect(0, y, 512, 62);
    g.fillStyle = 'rgba(110, 68, 30, 0.35)';
    g.fillRect(0, y + 62, 512, 2);
  }
  for (let i = 0; i < 650; i++) {
    const x = hash(i * 1.9) * 512;
    const y = hash(i * 3.7) * 512;
    const w = 18 + hash(i * 5.3) * 70;
    g.fillStyle = `rgba(130, 78, 34, ${(0.08 + hash(i * 7.1) * 0.14).toFixed(3)})`;
    g.fillRect(x, y, w, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeLedgerMatTexture() {
  const c = Object.assign(document.createElement('canvas'), { width: 512, height: 320 });
  const g = c.getContext('2d');
  g.fillStyle = '#faf4e6';
  g.fillRect(0, 0, 512, 320);
  g.strokeStyle = '#1b8a5a';
  g.lineWidth = 6;
  g.strokeRect(10, 10, 492, 300);
  g.strokeStyle = 'rgba(100, 116, 139, 0.25)';
  g.lineWidth = 2;
  for (let y = 52; y < 290; y += 34) {
    g.beginPath();
    g.moveTo(28, y);
    g.lineTo(484, y);
    g.stroke();
  }
  g.strokeStyle = 'rgba(200, 90, 50, 0.35)';
  g.beginPath();
  g.moveTo(78, 20);
  g.lineTo(78, 300);
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function add(geo, material, x, y, z, parent = scene) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

const oakMat = new THREE.MeshStandardMaterial({ map: makeOakTexture(), roughness: 0.62, metalness: 0.04 });
const creamMat = new THREE.MeshStandardMaterial({ map: makeLedgerMatTexture(), roughness: 0.85, metalness: 0.02 });
const railTealMat = new THREE.MeshStandardMaterial({ color: 0x1e6b6b, roughness: 0.42, metalness: 0.35 });
const terracottaMat = new THREE.MeshStandardMaterial({ color: 0xc85a32, roughness: 0.72, metalness: 0.05 });
const brassMat = new THREE.MeshStandardMaterial({ color: 0xe6b43c, roughness: 0.22, metalness: 0.90 });
const emeraldMat = new THREE.MeshStandardMaterial({ color: 0x1b8a5a, roughness: 0.28, metalness: 0.25 });

// ---------- Real 3D Sunlit Oak Table & Balcony Parapet Framing ----------
const tableTop = add(new RoundedBoxGeometry(1.45, 0.06, 0.86, 4, 0.012), oakMat, 0, -0.03, 0.04);
tableTop.receiveShadow = true;

const ledgerMat = add(new RoundedBoxGeometry(0.62, 0.008, 0.36, 2, 0.003), creamMat, -0.01, 0.004, 0.06);
ledgerMat.receiveShadow = true;

// Architectural Teal Iron Balcony Railing + Terracotta Edge behind table (`Fix #3`)
add(new RoundedBoxGeometry(1.70, 0.035, 0.14, 3, 0.008), terracottaMat, 0, 0.02, -0.44);
add(new RoundedBoxGeometry(1.70, 0.022, 0.028, 2, 0.005), railTealMat, 0, 0.235, -0.46);
for (let x = -0.66; x <= 0.66; x += 0.11) {
  add(new THREE.CylinderGeometry(0.008, 0.008, 0.21, 8), railTealMat, x, 0.125, -0.46);
}

// Soft contact shadow discs under props
function addSoftShadow(x, z, rx, rz, opacity = 0.24) {
  const sc = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
  const sg = sc.getContext('2d');
  const rad = sg.createRadialGradient(64, 64, 8, 64, 64, 62);
  rad.addColorStop(0, `rgba(60, 38, 22, ${opacity})`);
  rad.addColorStop(1, 'rgba(60, 38, 22, 0)');
  sg.fillStyle = rad;
  sg.fillRect(0, 0, 128, 128);
  const sTex = new THREE.CanvasTexture(sc);
  const p = new THREE.Mesh(
    new THREE.PlaneGeometry(rx, rz),
    new THREE.MeshBasicMaterial({ map: sTex, transparent: true, depthWrite: false })
  );
  p.rotation.x = -Math.PI / 2;
  p.position.set(x, 0.009, z);
  scene.add(p);
  return p;
}

// ---------- Rear Nano Banana HD-2D Sunlit Skyline Plate (Sky + Town ONLY, zero duplicate table!) ----------
const heroBgMat = new THREE.MeshBasicMaterial({ map: heroBgTex, color: new THREE.Color(1.03, 1.01, 0.97) });
const heroBgPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 1.38), heroBgMat);
heroBgPlane.position.set(0, 0.64, -0.78);
scene.add(heroBgPlane);

// ---------- Fix #2: Non-Overlapping Nano Banana Keyed Pixel Sprites Inside 9:16 Safe Bounds ----------
const chaiMat = new THREE.MeshStandardMaterial({
  map: chaiTex,
  transparent: true,
  alphaTest: 0.32,
  roughness: 0.72,
  side: THREE.DoubleSide,
});
const chaiSprite = new THREE.Mesh(new THREE.PlaneGeometry(0.165, 0.165), chaiMat);
chaiSprite.position.set(-0.155, 0.088, 0.08);
scene.add(chaiSprite);
const chaiShadow = addSoftShadow(-0.155, 0.08, 0.16, 0.10, 0.28);

const vaultMat = new THREE.MeshStandardMaterial({
  map: vaultTex,
  transparent: true,
  alphaTest: 0.32,
  roughness: 0.65,
  side: THREE.DoubleSide,
});
const vaultSprite = new THREE.Mesh(new THREE.PlaneGeometry(0.195, 0.195), vaultMat);
vaultSprite.position.set(0.162, 0.102, 0.02);
scene.add(vaultSprite);
const vaultShadow = addSoftShadow(0.162, 0.02, 0.19, 0.13, 0.30);

// ---------- Tactile 3D Voxel Gold Compounding Stacks (Cleanly Separated Between Chai & Vault) ----------
const stackSpecs = [
  { x: -0.078, z: 0.11, maxCoins: 3, revealAt: 0.05 },
  { x: -0.042, z: 0.08, maxCoins: 6, revealAt: 0.20 },
  { x: -0.006, z: 0.05, maxCoins: 11, revealAt: 0.34 },
  { x: 0.030, z: 0.02, maxCoins: 18, revealAt: 0.46 },
  { x: 0.066, z: -0.01, maxCoins: 26, revealAt: 0.56 },
];

const coinGeo = new RoundedBoxGeometry(0.032, 0.011, 0.032, 2, 0.002);
const coinStacks = [];
stackSpecs.forEach((sp, sIdx) => {
  const grp = new THREE.Group();
  grp.position.set(sp.x, 0.009, sp.z);
  scene.add(grp);
  addSoftShadow(sp.x, sp.z, 0.056, 0.056, 0.22);

  const coins = [];
  for (let c = 0; c < sp.maxCoins; c++) {
    const isCap = c === sp.maxCoins - 1 && sIdx >= 2;
    const cm = add(coinGeo, isCap ? emeraldMat : brassMat, 0, c * 0.012 + 0.006, 0, grp);
    cm.rotation.y = ((c * 19 + sIdx * 7) % 12) * 0.08;
    coins.push(cm);
  }
  coinStacks.push({ grp, coins, spec: sp });
});

// Floating 3D Milestone Badge positioned neatly above central growth curve
const badgeCanvas = Object.assign(document.createElement('canvas'), { width: 320, height: 110 });
const bctx = badgeCanvas.getContext('2d');
const badgeTex = new THREE.CanvasTexture(badgeCanvas);
badgeTex.colorSpace = THREE.SRGBColorSpace;
const badgeMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(0.18, 0.062),
  new THREE.MeshBasicMaterial({ map: badgeTex, transparent: true })
);
badgeMesh.position.set(0.06, 0.39, -0.01);
scene.add(badgeMesh);

function drawMilestoneBadge(t) {
  const f = clamp(t / total);
  bctx.clearRect(0, 0, 320, 110);
  bctx.fillStyle = '#faf4e8';
  bctx.strokeStyle = '#1b8a5a';
  bctx.lineWidth = 5;
  bctx.beginPath();
  bctx.roundRect(6, 6, 308, 98, 16);
  bctx.fill();
  bctx.stroke();

  bctx.textAlign = 'center';
  bctx.font = '800 24px "Segoe UI", Arial, sans-serif';
  bctx.fillStyle = '#1b8a5a';
  bctx.fillText(f > 0.54 ? '20-YEAR RESULT' : 'DAILY RS 50 HABIT', 160, 42);
  bctx.font = '900 34px "Segoe UI", Arial, sans-serif';
  bctx.fillStyle = '#243447';
  bctx.fillText(f > 0.54 ? 'RS 15.1 LAKH+' : '1 CHAI / DAY', 160, 84);
  badgeTex.needsUpdate = true;
}

// ---------- Soft Warm Sunbeams + Floating Golden Pollen Motes ----------
function makeSunbeam(x, z, rotZ) {
  const geo = new THREE.PlaneGeometry(0.32, 1.35);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      void main() {
        float xEdge = smoothstep(0.0, 0.35, vUv.x) * (1.0 - smoothstep(0.65, 1.0, vUv.x));
        float yEdge = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.65, 1.0, vUv.y));
        float a = xEdge * yEdge * 0.12;
        gl_FragColor = vec4(1.0, 0.92, 0.72, a);
      }
    `,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, 0.52, z);
  m.rotation.z = rotZ;
  scene.add(m);
  return m;
}
makeSunbeam(-0.18, -0.18, -0.32);
makeSunbeam(0.18, -0.22, -0.32);

const MOTE_N = 100;
const moteGeo = new THREE.BufferGeometry();
const motePos = new Float32Array(MOTE_N * 3);
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
scene.add(
  new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({ color: 0xfff8dc, size: 0.0045, transparent: true, opacity: 0.60, depthWrite: false })
  )
);

// ---------- Bright Morning Daylight Lighting ----------
const hemi = new THREE.HemisphereLight(0xfffaf0, 0xd9bfa0, 1.38);
scene.add(hemi);

const morningSun = new THREE.DirectionalLight(0xfff1d6, 2.05);
morningSun.position.set(1.2, 1.9, 1.3);
morningSun.castShadow = true;
morningSun.shadow.mapSize.set(1024, 1024);
morningSun.shadow.bias = -0.0004;
scene.add(morningSun);

const skyBounce = new THREE.DirectionalLight(0xd8f0f8, 0.65);
skyBounce.position.set(-1.3, 1.1, 0.8);
scene.add(skyBounce);

// ---------- Deterministic Animation Pose ----------
function pose(t) {
  const f = clamp(t / total);

  const chaiIn = clamp(backOut(seg(t, 0.04, 0.45)));
  chaiSprite.scale.setScalar(Math.max(0.01, chaiIn));
  chaiSprite.position.y = 0.095 + Math.sin(t * 1.4) * 0.003;
  chaiShadow.scale.setScalar(chaiIn);

  const vaultIn = clamp(backOut(seg(f, 0.22, 0.32)));
  vaultSprite.scale.setScalar(Math.max(0.01, vaultIn));
  vaultSprite.position.y = 0.11 + Math.cos(t * 1.3) * 0.003;
  vaultShadow.scale.setScalar(vaultIn);

  coinStacks.forEach((stk) => {
    const k = seg(f, stk.spec.revealAt, stk.spec.revealAt + 0.18);
    stk.coins.forEach((cm, idx) => {
      const ck = clamp(backOut(clamp((k * stk.coins.length - idx) * 1.2)));
      cm.visible = ck > 0.02;
      cm.scale.setScalar(Math.max(0.01, ck));
    });
  });

  const bIn = clamp(backOut(seg(f, 0.14, 0.24)));
  badgeMesh.scale.setScalar(Math.max(0.01, bIn));
  badgeMesh.position.y = lerp(0.24, 0.40, smooth(seg(f, 0.44, 0.70))) + Math.sin(t * 1.8) * 0.004;
  badgeMesh.position.x = lerp(-0.08, 0.06, smooth(seg(f, 0.28, 0.58)));

  for (let i = 0; i < MOTE_N; i++) {
    const px = (hash(i * 3.1) - 0.5) * 1.1;
    const pz = (hash(i * 7.3) - 0.5) * 0.75;
    const baseY = hash(i * 11.7) * 0.65 + 0.03;
    const py = (baseY + t * (0.02 + hash(i * 5.9) * 0.025)) % 0.72;
    motePos[i * 3] = px + Math.sin(t * 0.8 + i) * 0.015;
    motePos[i * 3 + 1] = py;
    motePos[i * 3 + 2] = pz;
  }
  moteGeo.attributes.position.needsUpdate = true;
}

// ---------- Fix #2: Safe-Framed 9:16 Camera Rail (Z = 1.12..1.22m Keeps Chai & Vault Inside Margins) ----------
const camera = new THREE.PerspectiveCamera(40, W / H, 0.05, 25);
const RAIL = new THREE.CubicBezierCurve3(
  V(-0.12, 0.37, 1.32),
  V(-0.05, 0.39, 1.24),
  V(0.08, 0.40, 1.24),
  V(0.0, 0.38, 1.30)
);
const LOOK_A = V(-0.02, 0.16, -0.02);
const LOOK_B = V(0.02, 0.18, -0.02);
const eye = V(0, 0, 0), look = V(0, 0, 0), right = V(0, 0, 0), up = V(0, 0, 0);

function shoot(t, k, n) {
  const p = easeInOut(seg(t, 0.0, total - 0.25));
  RAIL.getPoint(p, eye);
  look.copy(LOOK_A).lerp(LOOK_B, p);
  camera.position.copy(eye);
  camera.up.set(0, 1, 0);
  camera.lookAt(look);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();

  const camYaw = Math.atan2(eye.x - look.x, eye.z - look.z);
  chaiSprite.rotation.y = camYaw * 0.35;
  vaultSprite.rotation.y = camYaw * 0.35;
  badgeMesh.rotation.y = camYaw * 0.45;

  if (n === 1) return;
  const F = eye.distanceTo(V(0, 0.16, 0.02));
  const lens = 0.0026;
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
  const s = n > 1 ? 0.06 : 0;
  morningSun.position.set(1.2 + (halton(k + 1, 11) - 0.5) * s, 1.9 + (halton(k + 1, 13) - 0.5) * s, 1.3 + (halton(k + 1, 17) - 0.5) * s);
}

// ---------- Warm Cream Editorial Header + Daylight Word-Pop Captions ----------
const capCanvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
const cg = capCanvas.getContext('2d');
const capTex = new THREE.CanvasTexture(capCanvas);
capTex.colorSpace = THREE.SRGBColorSpace;
const POWER = new Set(['FIFTY', 'CHAI', 'COMPOUNDING', 'EVERY', 'FIFTEEN', 'LAKHS', 'TWENTY', 'YEARS', 'WEALTH', 'HABITS']);

function drawOverlay(t) {
  cg.clearRect(0, 0, W, H);

  cg.fillStyle = 'rgba(250, 244, 232, 0.92)';
  cg.strokeStyle = '#1B8A5A';
  cg.lineWidth = 2;
  cg.beginPath();
  cg.roundRect(W / 2 - 220, 48, 440, 38, 19);
  cg.fill();
  cg.stroke();

  cg.textAlign = 'center';
  cg.textBaseline = 'middle';
  cg.font = '800 17px "Segoe UI", Arial, sans-serif';
  cg.fillStyle = '#243447';
  cg.fillText('VIKRAM MEHTA  ·  SUNLIT CHAI LEDGER', W / 2, 67);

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
    const yCap = 1048;

    cg.fillStyle = 'rgba(250, 244, 232, 0.94)';
    cg.strokeStyle = '#1B8A5A';
    cg.lineWidth = 2.5;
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
      cg.fillStyle = isCur ? (POWER.has(clean) ? '#1B8A5A' : '#C85A32') : '#243447';
      cg.fillText(txt, x, yCap + (isCur ? -5 * backOut(k) : 0));
      x += cg.measureText(txt + ' ').width;
    }
  }

  cg.fillStyle = 'rgba(247, 241, 227, 0.90)';
  cg.fillRect(0, H - 54, W, 54);
  cg.font = '600 15px "Segoe UI", Arial, sans-serif';
  cg.fillStyle = '#334155';
  cg.textAlign = 'center';
  cg.fillText(capData.disclaimer || '', W / 2, H - 27);
  cg.textAlign = 'left';
  capTex.needsUpdate = true;
}

// ---------- Post: Subframe Accum -> Crisp Threshold Bloom -> Kodak Portra Bright Daylight Grade ----------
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
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.14, 0.35, 0.98);
const grade = new FullScreenQuad(
  new THREE.ShaderMaterial({
    uniforms: { tex: { value: accum.texture }, cap: { value: capTex }, seed: { value: 0 }, exposure: { value: 1 } },
    vertexShader: vert,
    fragmentShader: `uniform sampler2D tex, cap; uniform float seed, exposure; varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
      vec3 aces(vec3 x) { return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      void main() {
        vec2 d = vUv - 0.5;
        vec3 c = texture2D(tex, vUv).rgb * exposure;
        c *= vec3(1.03, 1.00, 0.96);
        c = aces(c);
        c = mix(vec3(0.015, 0.025, 0.032), vec3(1.0), c);
        c *= mix(1.0, 0.90, smoothstep(0.48, 1.0, length(d * vec2(1.0, 0.85)) * 1.35));
        c = srgb(c);
        c += (h(vUv * 1000.0) - 0.5) * 0.012;
        vec4 k = texture2D(cap, vUv);
        c = c * (1.0 - k.a) + k.rgb;
        gl_FragColor = vec4(c, 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  })
);

export function renderAt(t, n = 1) {
  drawMilestoneBadge(t);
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
  grade.material.uniforms.exposure.value = 1.06 * smooth(seg(t, 0, 0.2)) * (1 - smooth(seg(t, total - 0.18, total)));
  renderer.setRenderTarget(null);
  grade.render(renderer);
}
window.renderAt = renderAt;
window.total = total;
