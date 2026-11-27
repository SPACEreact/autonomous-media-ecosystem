// The 1% Fee Leak — 3D Mechanical Compounding Engine (9:16, 24fps)
// Combines: 3d-animator (Linear HDR, MSAA, Bloom, ACES, CubicBezierCurve3, DoF, RoomEnvironment)
//         + anatomy-mechanical-animator (interlocking machined brass gears, leak valve, twin glass columns)
//         + ingested GLSL shaders (createCrystalMeltShaderParams + createFadingGridShaderParams)

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  createCrystalMeltShaderParams,
  createFadingGridShaderParams,
  easeOutBack,
} from '/knowledge_reusable/vfx_juice_8_steps_shaders.js';
import { W, H, clamp, lerp, seg, smooth, easeOut, easeInOut, backOut, halton, hash } from './lib.js';

let capData = {
  total: 18.0,
  words: [],
  disclaimer: 'Educational content only — not personalized financial, investment, or tax advice.',
};
try {
  const resp = await fetch('./captions_data.json');
  if (resp.ok) capData = await resp.json();
} catch (_) {
  // Fallback defaults
}

export const total = capData.total || 18.0;
const SHUTTER = 0.5 / 24;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- Linear HDR Renderer + Environment Reflections ----------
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
scene.background = new THREE.Color(0x03050b);
scene.fog = new THREE.FogExp2(0x03050b, 0.22);

const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.82;

function add(geo, material, x, y, z, parent = scene) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

// Materials
const slateMat = new THREE.MeshStandardMaterial({ color: 0x161b26, roughness: 0.55, metalness: 0.35 });
const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x263042, roughness: 0.32, metalness: 0.82 });
const brassMat = new THREE.MeshStandardMaterial({ color: 0xe6ad3e, roughness: 0.22, metalness: 0.92 });
const copperMat = new THREE.MeshStandardMaterial({ color: 0xc96b3b, roughness: 0.26, metalness: 0.88 });
const crimsonDropMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.24, 0.28) });
const goldIngotMat = new THREE.MeshStandardMaterial({ color: 0xf6c344, roughness: 0.20, metalness: 0.94 });

// Floor + Ingested fwidth() Radial-Fading Engineering Grid
add(new THREE.PlaneGeometry(8, 8), new THREE.MeshStandardMaterial({ color: 0x070a12, roughness: 0.88 }), 0, 0, 0).rotation.x = -Math.PI / 2;
const gridMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(3.2, 3.2),
  new THREE.ShaderMaterial(
    createFadingGridShaderParams(THREE, {
      line: 0x3b6fa0,
      center: 0xe79b38,
      gridSize: 0.11,
      fadeRadius: 1.45,
    })
  )
);
gridMesh.rotation.x = -Math.PI / 2;
gridMesh.position.y = 0.0012;
scene.add(gridMesh);

// ---------- Machined Engine Chassis Bed (seated cleanly on y = 0) ----------
const machine = new THREE.Group();
scene.add(machine);
add(new RoundedBoxGeometry(0.56, 0.045, 0.34, 4, 0.008), slateMat, 0, 0.0225, -0.02, machine);
add(new RoundedBoxGeometry(0.50, 0.032, 0.26, 4, 0.006), darkSteelMat, 0, 0.061, -0.02, machine);

// Subtle warm brass corner studs on chassis bed
for (const sx of [-0.24, 0.24]) {
  for (const sz of [-0.15, 0.11]) {
    add(new THREE.CylinderGeometry(0.010, 0.012, 0.012, 12), brassMat, sx, 0.050, sz, machine);
  }
}

// ---------- Procedurally Machined Brass Gears (ExtrudeGeometry with teeth + spokes) ----------
function makeGearGeometry(teeth, outerR, rootR, holeR, depth) {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.34;
    const a3 = a0 + step * 0.66;
    const a4 = a0 + step * 0.78;
    const pts = [
      [Math.cos(a0) * rootR, Math.sin(a0) * rootR],
      [Math.cos(a1) * rootR, Math.sin(a1) * rootR],
      [Math.cos(a2) * outerR, Math.sin(a2) * outerR],
      [Math.cos(a3) * outerR, Math.sin(a3) * outerR],
      [Math.cos(a4) * rootR, Math.sin(a4) * rootR],
    ];
    if (i === 0) shape.moveTo(pts[0][0], pts[0][1]);
    for (let k = (i === 0 ? 1 : 0); k < pts.length; k++) shape.lineTo(pts[k][0], pts[k][1]);
  }
  shape.closePath();

  const bore = new THREE.Path();
  bore.absarc(0, 0, holeR, 0, Math.PI * 2, true);
  shape.holes.push(bore);

  // 4 machined weight-reduction spoke cutouts around center hub
  const midR = (holeR + rootR) * 0.52;
  const spokeHoleR = (rootR - holeR) * 0.24;
  if (spokeHoleR > 0.008) {
    for (let s = 0; s < 4; s++) {
      const sa = (s * Math.PI) / 2 + Math.PI / 4;
      const hole = new THREE.Path();
      hole.absarc(Math.cos(sa) * midR, Math.sin(sa) * midR, spokeHoleR, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.002,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

const gearAssembly = new THREE.Group();
gearAssembly.position.set(0, 0.16, 0.098);
machine.add(gearAssembly);

const gLeft = add(makeGearGeometry(12, 0.056, 0.044, 0.011, 0.018), brassMat, -0.095, 0.0, 0, gearAssembly);
const gCenter = add(makeGearGeometry(16, 0.072, 0.060, 0.014, 0.022), copperMat, 0.0, -0.026, 0.002, gearAssembly);
const gRight = add(makeGearGeometry(10, 0.048, 0.036, 0.010, 0.018), brassMat, 0.095, 0.0, 0, gearAssembly);

// Steel axles protruding cleanly through gear bores
for (const [gx, gy] of [[-0.095, 0], [0, -0.026], [0.095, 0]]) {
  const axle = add(new THREE.CylinderGeometry(0.0085, 0.0085, 0.042, 16), darkSteelMat, gx, gy, 0.002, gearAssembly);
  axle.rotation.x = Math.PI / 2;
}

// ---------- Twin Glass Compounding Cylinders + GLSL Fresnel & uMelt Pillars ----------
const glassMat = new THREE.MeshPhysicalMaterial({
  color: 0x64748b,
  roughness: 0.10,
  metalness: 0.04,
  transparent: true,
  opacity: 0.13,
  envMapIntensity: 0.35,
  clearcoat: 0.85,
  depthWrite: false,
});

function buildCylinderHousing(xPos, accentMat) {
  const grp = new THREE.Group();
  grp.position.set(xPos, 0.077, -0.035);
  machine.add(grp);

  // Machined base collar & top brass cap
  add(new THREE.CylinderGeometry(0.096, 0.102, 0.024, 32), brassMat, 0, 0.012, 0, grp);
  add(new THREE.CylinderGeometry(0.088, 0.088, 0.014, 32), darkSteelMat, 0, 0.030, 0, grp);
  add(new THREE.CylinderGeometry(0.098, 0.094, 0.024, 32), brassMat, 0, 0.455, 0, grp);
  add(new THREE.CylinderGeometry(0.050, 0.068, 0.024, 24), accentMat, 0, 0.478, 0, grp);

  // 3 slim brass tie-rods framing the glass cylinder
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.52;
    add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.43, 10), brassMat, Math.cos(a) * 0.092, 0.238, Math.sin(a) * 0.092, grp);
  }

  // Outer transparent glass cylinder
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.084, 0.415, 32, 1, true), glassMat);
  glass.position.set(0, 0.242, 0);
  grp.add(glass);

  return grp;
}

const leftCyl = buildCylinderHousing(-0.155, copperMat);
const rightCyl = buildCylinderHousing(0.155, brassMat);

// Normalized crystal column geometry (y from 0 to 1) so vHeight matches uMelt GLSL threshold cleanly!
const normColGeo = new THREE.CylinderGeometry(0.062, 0.066, 1.0, 24, 16);
normColGeo.translate(0, 0.5, 0);

const leakMeltMat = new THREE.ShaderMaterial(
  createCrystalMeltShaderParams(THREE, { deep: 0x45060b, mid: 0xb91c1c, tip: 0xef4444 })
);
const cleanMeltMat = new THREE.ShaderMaterial(
  createCrystalMeltShaderParams(THREE, { deep: 0x022c22, mid: 0x059669, tip: 0x34d399 })
);

const leftPillar = new THREE.Mesh(normColGeo, leakMeltMat);
leftPillar.position.set(0, 0.036, 0);
leftPillar.scale.set(1, 0.36, 1);
leftCyl.add(leftPillar);

const rightPillar = new THREE.Mesh(normColGeo, cleanMeltMat);
rightPillar.position.set(0, 0.036, 0);
rightPillar.scale.set(1, 0.38, 1);
rightCyl.add(rightPillar);

// ---------- Left Cylinder 1% Leak Valve & Animated Crimson Droplets ----------
const valvePipe = new THREE.Group();
valvePipe.position.set(-0.245, 0.165, -0.02);
machine.add(valvePipe);
const spigot = add(new THREE.CylinderGeometry(0.011, 0.011, 0.085, 16), copperMat, 0.02, 0, 0, valvePipe);
spigot.rotation.z = Math.PI / 2;
const elbow = add(new THREE.CylinderGeometry(0.012, 0.014, 0.036, 16), brassMat, -0.022, -0.016, 0, valvePipe);
// Catch basin cup beneath leak valve
add(new THREE.CylinderGeometry(0.036, 0.026, 0.024, 24), darkSteelMat, -0.022, -0.148, 0, valvePipe);
const puddle = new THREE.Mesh(
  new THREE.CylinderGeometry(0.024, 0.024, 0.004, 20),
  crimsonDropMat
);
puddle.position.set(-0.022, -0.137, 0);
valvePipe.add(puddle);

const drops = [];
for (let i = 0; i < 6; i++) {
  const drop = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 12, 12), crimsonDropMat);
  drop.position.set(-0.022, -0.04, 0);
  valvePipe.add(drop);
  drops.push(drop);
}

// ---------- Stacked Gold Bullion beside Right Clean Cylinder ----------
const bullionGroup = new THREE.Group();
bullionGroup.position.set(0.210, 0.046, 0.115);
bullionGroup.rotation.y = -0.32;
machine.add(bullionGroup);
const ingots = [];
for (let i = 0; i < 4; i++) {
  const ing = add(
    new RoundedBoxGeometry(0.072, 0.020, 0.036, 3, 0.004),
    goldIngotMat,
    (i % 2 === 0 ? -0.008 : 0.010),
    0.010 + Math.floor(i / 2) * 0.022,
    (i % 2) * 0.018,
    bullionGroup
  );
  ingots.push(ing);
}

// ---------- Diegetic Front Glass Console (HDR CanvasTexture with selective bloom) ----------
const consoleGrp = new THREE.Group();
consoleGrp.position.set(0, 0.056, 0.168);
consoleGrp.rotation.x = -0.58;
machine.add(consoleGrp);
add(new RoundedBoxGeometry(0.34, 0.115, 0.022, 3, 0.006), darkSteelMat, 0, 0, 0, consoleGrp);

const dispCanvas = Object.assign(document.createElement('canvas'), { width: 680, height: 220 });
const dctx = dispCanvas.getContext('2d');
const dispTex = new THREE.CanvasTexture(dispCanvas);
dispTex.colorSpace = THREE.SRGBColorSpace;
dispTex.anisotropy = 8;
const dispMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(0.312, 0.094),
  new THREE.MeshBasicMaterial({ map: dispTex, color: new THREE.Color(1.45, 1.45, 1.45) })
);
dispMesh.position.set(0, 0, 0.013);
consoleGrp.add(dispMesh);

function drawConsole(t) {
  const f = clamp(t / total);
  dctx.fillStyle = '#070b14';
  dctx.fillRect(0, 0, 680, 220);

  // Fine horizontal scanline sheen
  dctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 0; y < 220; y += 6) dctx.fillRect(0, y, 680, 2);

  dctx.strokeStyle = f > 0.34 && f < 0.63 ? '#ef4444' : '#f59e0b';
  dctx.lineWidth = 5;
  dctx.strokeRect(8, 8, 664, 204);

  dctx.textAlign = 'center';
  if (f < 0.34) {
    dctx.font = '700 26px "Segoe UI", Arial, sans-serif';
    dctx.fillStyle = '#fbbf24';
    dctx.fillText('INR 1,000 / MONTH INPUT', 340, 74);
    dctx.font = '900 50px "Segoe UI", Arial, sans-serif';
    dctx.fillStyle = '#f8fafc';
    dctx.fillText('1% FEE vs 0.05%', 340, 146);
  } else if (f < 0.63) {
    dctx.font = '700 26px "Segoe UI", Arial, sans-serif';
    dctx.fillStyle = '#fca5a5';
    dctx.fillText('HIDDEN FEE LEAK ACTIVE', 340, 74);
    dctx.font = '900 52px "Segoe UI", Arial, sans-serif';
    dctx.fillStyle = '#f87171';
    dctx.fillText('-38% WEALTH LOST', 340, 146);
  } else {
    dctx.font = '700 26px "Segoe UI", Arial, sans-serif';
    dctx.fillStyle = '#86efac';
    dctx.fillText('LOW-FEE INDEX LOCK', 340, 74);
    dctx.font = '900 48px "Segoe UI", Arial, sans-serif';
    dctx.fillStyle = '#34d399';
    dctx.fillText('KEEP YOUR GOLD', 340, 146);
  }
  dispTex.needsUpdate = true;
}

// ---------- Lighting & Volumetric Gold Dust Motes ----------
const sun = new THREE.DirectionalLight(0xffe1b0, 3.0);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.bias = -0.0005;
scene.add(sun);

const skyFill = new THREE.DirectionalLight(0x60a5fa, 0.85);
skyFill.position.set(1.5, 1.8, 0.5);
scene.add(skyFill);

const redGlow = new THREE.PointLight(0xef4444, 0.8, 0.9);
redGlow.position.set(-0.20, 0.25, 0.14);
scene.add(redGlow);

const emeraldGlow = new THREE.PointLight(0x10b981, 0.9, 1.1);
emeraldGlow.position.set(0.20, 0.35, 0.16);
scene.add(emeraldGlow);

// Deterministic 3D Dust Motes
const MOTE_N = 220;
const moteGeo = new THREE.BufferGeometry();
const motePos = new Float32Array(MOTE_N * 3);
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
const motePts = new THREE.Points(
  moteGeo,
  new THREE.PointsMaterial({ color: 0xfde68a, size: 0.0045, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false })
);
scene.add(motePts);

// ---------- Deterministic Scene Animation (`pose(t)`) ----------
function pose(t) {
  const f = clamp(t / total);
  const spin = t * 1.15;

  // Meshing brass gears rotating at exact tooth ratios (12 : -16 : +10)
  gLeft.rotation.z = spin;
  gCenter.rotation.z = -spin * (12 / 16) + 0.12;
  gRight.rotation.z = spin * (12 / 10);

  // Compounding crystal levels
  const growL = clamp(easeOutBack(seg(t, 0.3, total * 0.34)), 0.12, 1.0);
  const growR = clamp(easeOutBack(seg(t, 0.3, total * 0.82)), 0.12, 1.0);
  leftPillar.scale.y = lerp(0.14, 0.27, growL);
  rightPillar.scale.y = lerp(0.16, 0.385, growR);

  // Left 1% Leak Melt Dissolve ramps cleanly in Act 2
  const meltAmt = smooth(seg(t, total * 0.32, total * 0.68)) * 0.44;
  leakMeltMat.uniforms.uMelt.value = meltAmt;
  cleanMeltMat.uniforms.uMelt.value = 0.0;

  // Crimson leak droplets falling into catch basin
  for (let i = 0; i < drops.length; i++) {
    const cyc = (t * 1.4 + i / drops.length) % 1.0;
    drops[i].position.y = lerp(-0.025, -0.135, cyc * cyc);
    drops[i].scale.setScalar(meltAmt > 0.05 ? lerp(1.0, 0.75, cyc) : 0.45);
  }
  puddle.scale.setScalar(0.55 + 0.65 * clamp(meltAmt / 0.35));

  // Right gold bullion ingots settle smoothly
  for (let i = 0; i < ingots.length; i++) {
    const k = clamp(backOut(seg(t, total * (0.28 + i * 0.11), total * (0.42 + i * 0.11))));
    ingots[i].scale.setScalar(Math.max(0.01, k));
  }

  redGlow.intensity = 0.25 + 0.65 * clamp(meltAmt / 0.3);
  emeraldGlow.intensity = 0.28 + 0.72 * smooth(seg(t, total * 0.45, total * 0.90));

  for (let i = 0; i < MOTE_N; i++) {
    const hx = (hash(i * 3.1) - 0.5) * 1.4;
    const hz = (hash(i * 7.3) - 0.5) * 1.0;
    const baseY = hash(i * 11.7) * 0.72 + 0.04;
    const hy = (baseY + t * (0.015 + hash(i * 5.9) * 0.02)) % 0.76;
    motePos[i * 3] = hx + Math.sin(t * 0.7 + i) * 0.018;
    motePos[i * 3 + 1] = hy;
    motePos[i * 3 + 2] = hz;
  }
  moteGeo.attributes.position.needsUpdate = true;
}

// ---------- Single Smooth CubicBezierCurve3 Camera Move ----------
const camera = new THREE.PerspectiveCamera(40, W / H, 0.05, 25);
const RAIL = new THREE.CubicBezierCurve3(
  V(-0.06, 0.44, 1.62),   // Start: establishing view framing full machine + grid
  V(-0.11, 0.32, 1.50),   // Mid-left curve: highlights left gear + leak valve without clipping right column
  V(0.08, 0.36, 1.50),    // Swing right toward compounding emerald column + bullion
  V(0.02, 0.40, 1.56)     // Hero finish: balanced symmetric reveal + ingots + display
);
const LOOK_A = V(0.0, 0.25, -0.02);
const LOOK_B = V(-0.04, 0.24, 0.0);
const LOOK_C = V(0.0, 0.24, 0.01);
const eye = V(0, 0, 0), look = V(0, 0, 0), right = V(0, 0, 0), up = V(0, 0, 0);

function shoot(t, k, n) {
  const p = easeInOut(seg(t, 0.0, total - 0.4));
  RAIL.getPoint(p, eye);
  if (p < 0.5) look.copy(LOOK_A).lerp(LOOK_B, smooth(p * 2));
  else look.copy(LOOK_B).lerp(LOOK_C, smooth((p - 0.5) * 2));
  camera.position.copy(eye);
  camera.up.set(0, 1, 0);
  camera.lookAt(look);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  if (n === 1) return;

  const F = eye.distanceTo(V(0, 0.24, 0));
  const lens = 0.004;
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
  const s = n > 1 ? 0.12 : 0;
  sun.position.set(1.2 + (halton(k + 1, 11) - 0.5) * s, 1.9 + (halton(k + 1, 13) - 0.5) * s, 1.4 + (halton(k + 1, 17) - 0.5) * s);
}

// ---------- Clean Speech-Paced Kinetic Captions + Mandatory Financial Disclaimer ----------
const capCanvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
const cg = capCanvas.getContext('2d');
const capTex = new THREE.CanvasTexture(capCanvas);
capTex.colorSpace = THREE.SRGBColorSpace;
const POWER = new Set(['ONE', 'PERCENT', '38%', 'THIRTY-EIGHT', 'RUPEES', 'GOLD', 'LEAK', 'COMPOUNDING', 'HIDDEN']);

function drawCaption(t) {
  cg.clearRect(0, 0, W, H);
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
      if (t >= words[i].start && t <= words[i].end + 0.4) {
        activeIdx = i;
        break;
      }
    }
  }

  if (activeIdx >= 0) {
    const start = Math.floor(activeIdx / 3) * 3;
    const chunk = words.slice(start, start + 3);
    cg.font = '800 40px "Segoe UI", Arial, sans-serif';
    cg.textBaseline = 'middle';
    const line = chunk.map((w) => w.word.toUpperCase()).join(' ');
    const lineW = cg.measureText(line).width;
    let x = W / 2 - lineW / 2;
    const yCap = 1042;

    cg.fillStyle = 'rgba(5, 8, 16, 0.78)';
    cg.beginPath();
    cg.roundRect(Math.max(24, x - 24), yCap - 34, Math.min(W - 48, lineW + 48), 68, 16);
    cg.fill();

    for (let i = 0; i < chunk.length; i++) {
      const wObj = chunk[i];
      const txt = wObj.word.toUpperCase();
      const clean = txt.replace(/[^A-Z0-9%]/g, '');
      const isCur = start + i === activeIdx;
      const k = seg(t, wObj.start - 0.03, wObj.start + 0.07);
      cg.shadowColor = 'rgba(0,0,0,0.9)';
      cg.shadowBlur = 10;
      cg.fillStyle = isCur ? (POWER.has(clean) ? '#34d399' : '#fbbf24') : '#f8fafc';
      cg.fillText(txt, x, yCap + (isCur ? -5 * backOut(k) : 0));
      x += cg.measureText(txt + ' ').width;
    }
  }

  cg.shadowBlur = 0;
  cg.fillStyle = 'rgba(4, 7, 14, 0.86)';
  cg.fillRect(0, H - 58, W, 58);
  cg.font = '500 16px "Segoe UI", Arial, sans-serif';
  cg.fillStyle = '#94a3b8';
  cg.textAlign = 'center';
  cg.fillText(capData.disclaimer || '', W / 2, H - 28);
  cg.textAlign = 'left';
  capTex.needsUpdate = true;
}

// ---------- Post: Sub-frame Accum -> Selective Bloom -> ACES Grade ----------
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
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.24, 0.42, 0.90);
const grade = new FullScreenQuad(
  new THREE.ShaderMaterial({
    uniforms: { tex: { value: accum.texture }, cap: { value: capTex }, seed: { value: 0 }, exposure: { value: 1 } },
    vertexShader: vert,
    fragmentShader: `uniform sampler2D tex, cap; uniform float seed, exposure; varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
      vec3 aces(vec3 x) { return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      void main() {
        vec2 d = vUv - 0.5; float ca = dot(d, d) * 0.005;
        vec3 c = vec3(texture2D(tex, vUv + d * ca).r, texture2D(tex, vUv).g, texture2D(tex, vUv - d * ca).b) * exposure;
        c = aces(c);
        c *= mix(1.0, 0.68, smoothstep(0.40, 0.95, length(d * vec2(1.0, 0.8)) * 1.45));
        c = srgb(c);
        c += (h(vUv * 1000.0) - 0.5) * 0.020 * (1.0 - 0.55 * dot(c, vec3(0.33)));
        vec4 k = texture2D(cap, vUv); c = c * (1.0 - k.a) + k.rgb;
        gl_FragColor = vec4(c, 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  })
);

export function renderAt(t, n = 1) {
  drawConsole(t);
  drawCaption(t);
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
  grade.material.uniforms.exposure.value = 1.05 * smooth(seg(t, 0, 0.25)) * (1 - smooth(seg(t, total - 0.2, total)));
  renderer.setRenderTarget(null);
  grade.render(renderer);
}
window.renderAt = renderAt;
window.total = total;
