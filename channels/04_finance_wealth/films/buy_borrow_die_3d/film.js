// Buy · Borrow · Die — 3D Vertical Finance Cinema (9:16, 24fps, 3d-animator kit)
// Pure function of t: zero clocks, zero Math.random(), sub-frame DoF + motion blur + ACES grade.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { W, H, clamp, lerp, seg, smooth, easeOut, easeInOut, backOut, spring, halton, hash } from './lib.js';
import { setStyle } from './styles.js';

let capData = { total: 24.0, words: [], disclaimer: 'Educational breakdown of legal rules — not personal financial advice.' };
try {
  const resp = await fetch('./captions_data.json');
  if (resp.ok) capData = await resp.json();
} catch (_) {
  // Fallback defaults when opened standalone
}

export const total = capData.total || 24.0;
const SHUTTER = 0.5 / 24;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- Linear HDR Renderer ----------
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas: stage, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const accum = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false });

// ---------- Scene & Real-Metre Executive Studio ----------
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x060810);
const mat = (color, roughness = 0.65, metalness = 0.05) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
function add(geo, material, x, y, z, parent = scene) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
function contactPatch(x, z, rx, rz) {
  const p = new THREE.Mesh(
    new THREE.PlaneGeometry(rx, rz),
    new THREE.MeshBasicMaterial({ color: 0x050608, transparent: true, opacity: 0.52, depthWrite: false })
  );
  p.rotation.x = -Math.PI / 2;
  p.position.set(x, 0.0012, z);
  p.userData.lockLit = true;
  scene.add(p);
  return p;
}

// Back wall with framed architectural window + warm dusk skyline behind glass (never blank)
const wallMat = mat(0x1f2633, 0.9, 0.02);
add(new THREE.BoxGeometry(2.6, 2.2, 0.06), wallMat, -1.65, 0.9, -0.92);
add(new THREE.BoxGeometry(2.6, 2.2, 0.06), wallMat, 1.65, 0.9, -0.92);
add(new THREE.BoxGeometry(1.1, 0.75, 0.06), wallMat, 0, -0.1, -0.92);
add(new THREE.BoxGeometry(1.1, 0.75, 0.06), wallMat, 0, 1.38, -0.92);
// Window frame mullions
const frameMat = mat(0x11151d, 0.45, 0.4);
add(new THREE.BoxGeometry(0.03, 0.85, 0.08), frameMat, 0, 0.65, -0.91);
add(new THREE.BoxGeometry(0.95, 0.03, 0.08), frameMat, 0, 0.65, -0.91);

// Dusk skyline canvas outside window
const skyCanvas = Object.assign(document.createElement('canvas'), { width: 512, height: 512 });
{
  const g = skyCanvas.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.55, '#4c1d3d');
  grad.addColorStop(1, '#d97706');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);
  g.fillStyle = '#090d16';
  for (let i = 0; i < 14; i++) {
    const bw = 28 + (i % 3) * 16;
    const bh = 90 + ((i * 53) % 140);
    g.fillRect(i * 38, 512 - bh, bw, bh);
    g.fillStyle = '#fde68a';
    for (let wy = 512 - bh + 12; wy < 495; wy += 18) {
      if ((wy + i) % 3 === 0) g.fillRect(i * 38 + 6, wy, 5, 8);
    }
    g.fillStyle = '#090d16';
  }
}
const skyTex = new THREE.CanvasTexture(skyCanvas);
skyTex.colorSpace = THREE.SRGBColorSpace;
const skyBack = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.2), new THREE.MeshBasicMaterial({ map: skyTex, color: new THREE.Color(1.2, 1.1, 1.0) }));
skyBack.position.set(0, 0.65, -1.25);
skyBack.userData.lockLit = true;
scene.add(skyBack);

// Executive Walnut Desk (y = 0 is top surface)
add(new RoundedBoxGeometry(2.2, 0.06, 1.1, 4, 0.012), mat(0x3a2417, 0.42, 0.08), 0, -0.03, 0.05);
add(new THREE.PlaneGeometry(8, 6), mat(0x0d111a, 0.9), 0, -0.75, 0).rotation.x = -Math.PI / 2;

// ---------- Hero 1: Beveled Financial Terminal / CRT Monitor ----------
const term = new THREE.Group();
term.position.set(0.0, 0, -0.14);
scene.add(term);
contactPatch(0.0, -0.14, 0.56, 0.36);

const metalMat = mat(0x273142, 0.32, 0.72);
const darkBezel = mat(0x0d121b, 0.35, 0.25);
add(new RoundedBoxGeometry(0.48, 0.055, 0.30, 4, 0.01), metalMat, 0, 0.0275, 0, term); // base pedestal
add(new RoundedBoxGeometry(0.46, 0.34, 0.24, 4, 0.018), metalMat, 0, 0.22, -0.02, term); // beveled housing
add(new RoundedBoxGeometry(0.41, 0.29, 0.03, 3, 0.008), darkBezel, 0, 0.225, 0.095, term); // screen bezel

const screenCanvas = Object.assign(document.createElement('canvas'), { width: 640, height: 480 });
const sctx = screenCanvas.getContext('2d');
const screenTex = new THREE.CanvasTexture(screenCanvas);
screenTex.colorSpace = THREE.SRGBColorSpace;
screenTex.anisotropy = 8;
const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, color: new THREE.Color(1.55, 1.55, 1.55) });
const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.37, 0.25), screenMat);
screenMesh.position.set(0, 0.225, 0.112);
term.add(screenMesh);
const SCREEN_CENTER = V(0, 0.225, -0.028);

// ---------- Hero 2: Beveled Gold Bullion Stack (ExtrudeGeometry, pops frame 1!) ----------
const goldShape = new THREE.Shape();
goldShape.moveTo(-0.055, 0);
goldShape.lineTo(0.055, 0);
goldShape.lineTo(0.044, 0.028);
goldShape.lineTo(-0.044, 0.028);
goldShape.closePath();
const goldGeo = new THREE.ExtrudeGeometry(goldShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 3 });
goldGeo.center();
const goldMat = new THREE.MeshStandardMaterial({ color: 0xf5bd38, roughness: 0.22, metalness: 0.92 });

const bullionGroup = new THREE.Group();
bullionGroup.position.set(-0.27, 0, 0.18);
bullionGroup.rotation.y = 0.28;
scene.add(bullionGroup);
contactPatch(-0.27, 0.18, 0.24, 0.22);

const barOffsets = [[-0.06, 0.018, 0], [0.06, 0.018, 0], [0, 0.052, 0]];
const goldBars = barOffsets.map(([bx, by, bz]) => {
  const b = add(goldGeo, goldMat, bx, by, bz, bullionGroup);
  b.userData.baseY = by;
  return b;
});

// ---------- Hero 3: 3D Physical Bar Showdown Pillars (Crimson vs Emerald) ----------
const crimsonMat = new THREE.MeshPhysicalMaterial({ color: 0xef4444, emissive: 0x7f1d1d, emissiveIntensity: 0.9, roughness: 0.18, metalness: 0.1, transmission: 0.2 });
const emeraldMat = new THREE.MeshPhysicalMaterial({ color: 0x10b981, emissive: 0x065f46, emissiveIntensity: 1.1, roughness: 0.15, metalness: 0.12, transmission: 0.25 });
const brassMat = mat(0xd4a437, 0.28, 0.85);

const sellPillarGroup = new THREE.Group();
sellPillarGroup.position.set(-0.22, 0, 0.08);
scene.add(sellPillarGroup);
contactPatch(-0.22, 0.08, 0.13, 0.13);
const sellPillarGeo = new RoundedBoxGeometry(0.078, 1.0, 0.078, 3, 0.008);
sellPillarGeo.translate(0, 0.5, 0);
const sellPillar = add(sellPillarGeo, crimsonMat, 0, 0, 0, sellPillarGroup);

const borrowPillarGroup = new THREE.Group();
borrowPillarGroup.position.set(0.22, 0, 0.08);
scene.add(borrowPillarGroup);
contactPatch(0.22, 0.08, 0.14, 0.14);
const borrowPillarGeo = new RoundedBoxGeometry(0.084, 1.0, 0.084, 3, 0.008);
borrowPillarGeo.translate(0, 0.5, 0);
const borrowPillar = add(borrowPillarGeo, emeraldMat, 0, 0, 0, borrowPillarGroup);
const borrowCap = add(new RoundedBoxGeometry(0.094, 0.014, 0.094, 2, 0.003), brassMat, 0, 0.01, 0, borrowPillarGroup);

// ---------- Hero 4: 3D Brass Banker's Desk Lamp (LatheGeometry) ----------
const lamp = new THREE.Group();
lamp.position.set(0.36, 0, -0.05);
lamp.rotation.y = -0.45;
scene.add(lamp);
contactPatch(0.36, -0.05, 0.18, 0.18);

const lathePts = [V(0.001, 0, 0), V(0.068, 0, 0), V(0.062, 0.018, 0), V(0.014, 0.032, 0), V(0.011, 0.26, 0), V(0.022, 0.28, 0)];
add(new THREE.LatheGeometry(lathePts, 32), brassMat, 0, 0, 0, lamp);
const shadeMat = new THREE.MeshStandardMaterial({ color: 0x0b5d3b, emissive: 0x10b981, emissiveIntensity: 0.4, roughness: 0.25, metalness: 0.1, side: THREE.DoubleSide });
const shade = add(new THREE.CylinderGeometry(0.055, 0.08, 0.075, 24, 1, false, 0, Math.PI), shadeMat, -0.05, 0.27, 0.03, lamp);
shade.rotation.z = Math.PI / 2;
const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff3d1 });
const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.016, 14, 10), bulbMat);
bulb.position.set(-0.05, 0.255, 0.03);
lamp.add(bulb);

// ---------- Atmospheric Dust Motes ----------
const DUST = 180;
const dustPos = new Float32Array(DUST * 3);
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(
  dustGeo,
  new THREE.PointsMaterial({ color: new THREE.Color(1.5, 1.25, 0.75), size: 0.0032, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
);
scene.add(dust);

// ---------- Lights ----------
const sun = new THREE.DirectionalLight(0xffb878, 4.2);
sun.position.set(-2.2, 2.0, 1.6);
sun.target.position.set(0, 0.18, 0);
scene.add(sun, sun.target);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -1.4, right: 1.4, top: 1.4, bottom: -1.4, near: 0.3, far: 7 });
sun.shadow.bias = -0.0005;

const sky = new THREE.DirectionalLight(0x7aa2f7, 0.65);
sky.position.set(1.5, 2.5, 1.5);
sky.target.position.set(0, 0.15, 0);
scene.add(sky, sky.target);

const lampLight = new THREE.SpotLight(0xffd28a, 0, 2.5, 0.85, 0.65, 2);
scene.add(lampLight, lampLight.target);
lampLight.castShadow = true;
lampLight.shadow.mapSize.set(1024, 1024);
lampLight.shadow.bias = -0.0005;
scene.add(new THREE.AmbientLight(0x263042, 0.22));

// ---------- CRT Terminal Canvas Redrawn From t ----------
function drawScreen(t) {
  const c = sctx;
  const f = t / total;
  c.fillStyle = '#07120e';
  c.fillRect(0, 0, 640, 480);

  // Top terminal status header
  c.fillStyle = '#0f2920';
  c.fillRect(0, 0, 640, 56);
  c.font = 'bold 24px Consolas, monospace';
  c.fillStyle = f < 0.14 ? '#ef4444' : '#22c55e';
  c.fillText(f < 0.14 ? '● ALERT // TAX LOOPHOLE' : '● VERIFIED // IRS SEC.1014 + SBLOC', 24, 36);

  c.textAlign = 'center';
  if (f < 0.12) {
    const pop = easeOut(seg(t, 0.0, 0.35));
    c.fillStyle = '#ef4444';
    c.font = `bold ${Math.round(58 + 8 * pop)}px "Segoe UI", Arial, sans-serif`;
    c.fillText('SOUNDS ILLEGAL', 320, 200);
    c.fillStyle = '#f8fafc';
    c.font = 'bold 34px Consolas, monospace';
    const sub = 'BUY · BORROW · DIE'.slice(0, Math.floor(seg(t, 0.3, 1.8) * 18));
    c.fillText(sub + (Math.floor(t * 3) % 2 === 0 ? '█' : ''), 320, 290);
  } else if (f < 0.32) {
    c.fillStyle = '#22c55e';
    c.font = 'bold 74px "Segoe UI", Arial, sans-serif';
    c.fillText('100% LEGAL', 320, 205);
    c.fillStyle = '#facc15';
    c.font = 'bold 34px Consolas, monospace';
    c.fillText('HOW BILLIONAIRES SKIP SELLING', 320, 295);
  } else if (f < 0.66) {
    c.fillStyle = '#ef4444';
    c.font = 'bold 46px "Segoe UI", Arial, sans-serif';
    c.fillText('SELL: UP TO -37% TAX', 320, 165);
    c.fillStyle = '#22c55e';
    c.font = 'bold 50px "Segoe UI", Arial, sans-serif';
    c.fillText('BORROW: 0% TAX EVENT', 320, 255);
    c.fillStyle = '#94a3b8';
    c.font = '26px Consolas, monospace';
    c.fillText('PLEDGE ASSETS -> KEEP COMPOUNDING', 320, 345);
  } else if (f < 0.86) {
    c.fillStyle = '#22c55e';
    c.font = 'bold 60px "Segoe UI", Arial, sans-serif';
    c.fillText('$1,000,000 INTACT', 320, 175);
    // Live exponential curve on CRT
    const prog = easeOut(seg(f, 0.66, 0.83));
    c.strokeStyle = '#22c55e';
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(90, 390);
    for (let i = 1; i <= 20; i++) {
      const u = (i / 20) * prog;
      c.lineTo(90 + u * 460, 390 - Math.pow(u, 1.8) * 165);
    }
    c.stroke();
  } else {
    c.fillStyle = '#facc15';
    c.font = 'bold 48px "Segoe UI", Arial, sans-serif';
    c.fillText('OWN ASSETS.', 320, 175);
    c.fillStyle = '#22c55e';
    c.fillText('BORROW TAX-FREE.', 320, 245);
    const askFull = 'FOLLOW FOR WEALTH MATH';
    const ask = askFull.slice(0, Math.floor(seg(f, 0.80, 0.89) * askFull.length + 1e-6));
    c.fillStyle = '#f8fafc';
    c.font = 'bold 30px Consolas, monospace';
    c.textAlign = 'left';
    const fullW = c.measureText(askFull).width;
    const xStart = 320 - fullW / 2;
    c.fillText(ask + (Math.floor(t * 3) % 2 === 0 ? ' █' : ''), xStart, 345);
    c.textAlign = 'center';
  }
  c.textAlign = 'left';

  for (let y = 0; y < 480; y += 4) {
    c.fillStyle = 'rgba(0,0,0,0.20)';
    c.fillRect(0, y, 640, 2);
  }
  screenTex.needsUpdate = true;
}

// ---------- Pose World at Time t ----------
const lampOn = (t) => (t < 0.7 ? 0 : t < 0.85 ? (Math.floor(t * 50) % 2) * 0.6 : smooth(seg(t, 0.85, 1.05)));

function pose(t) {
  const on = lampOn(t);
  lampLight.intensity = 4.8 * on;
  bulbMat.color.setScalar(0.15 + 5.0 * on);
  shadeMat.emissiveIntensity = 0.25 + 0.9 * on;

  // Frame 1 Motion: gold bars slam onto the desk with overshoot settle (0.0s - 0.55s)
  goldBars.forEach((bar, i) => {
    const k = backOut(seg(t, i * 0.08, 0.36 + i * 0.08));
    bar.scale.setScalar(clamp(k, 0.01, 1.3));
    bar.position.y = bar.userData.baseY + (1.0 - clamp(seg(t, i * 0.08, 0.32 + i * 0.08))) * 0.16;
  });

  // 3D Pillars rise dramatically during the tax-vs-borrow beat
  const sellH = lerp(0.015, 0.21, easeOut(seg(t, total * 0.30, total * 0.52)));
  const borrowH = lerp(0.015, 0.40, easeOut(seg(t, total * 0.36, total * 0.62)));
  sellPillar.scale.set(1, sellH, 1);
  borrowPillar.scale.set(1, borrowH, 1);
  borrowCap.position.y = borrowH + 0.007;

  // Atmospheric dust drifting deterministically
  for (let i = 0; i < DUST; i++) {
    const a = hash(i) * 6.28, s = 0.18 + 0.2 * hash(i + 99);
    dustPos[i * 3] = -0.6 + 1.2 * hash(i + 1) + 0.025 * Math.sin(t * s + a);
    const dir = hash(i + 5) < 0.33 ? -1 : 1;
    dustPos[i * 3 + 1] = 0.04 + 0.85 * hash(i + 2) + ((dir * t * 0.02 * (0.5 + hash(i + 3))) % 0.35);
    dustPos[i * 3 + 2] = -0.6 + 1.0 * hash(i + 4) + 0.025 * Math.cos(t * s * 0.8 + a);
  }
  dustGeo.attributes.position.needsUpdate = true;
}

// ---------- Camera: ONE 46° Lens, Curved Bezier Rail ----------
const camera = new THREE.PerspectiveCamera(46, W / H, 0.02, 30);
const RAIL = new THREE.CubicBezierCurve3(
  V(-0.30, 0.36, 1.18),
  V(-0.08, 0.33, 0.96),
  V(0.22, 0.31, 0.86),
  V(0.02, 0.24, 0.78)
);
const LOOK_A = V(-0.04, 0.16, -0.06);
const LOOK_B = V(0.01, 0.22, -0.05);
const eye = V(0, 0, 0), look = V(0, 0, 0), right = V(0, 0, 0), up = V(0, 0, 0);

function shoot(t, k, n) {
  const p = easeInOut(seg(t, 0.0, total - 0.5));
  RAIL.getPoint(p, eye);
  look.copy(LOOK_A).lerp(LOOK_B, p);
  camera.position.copy(eye);
  camera.up.set(0, 1, 0);
  camera.lookAt(look);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  if (n === 1) return;

  const F = eye.distanceTo(SCREEN_CENTER);
  const lens = lerp(0.006, 0.003, p);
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
  sun.position.set(-2.2 + (halton(k + 1, 11) - 0.5) * s, 2.0 + (halton(k + 1, 13) - 0.5) * s, 1.6 + (halton(k + 1, 17) - 0.5) * s);
  bulb.getWorldPosition(lampLight.position);
  lampLight.target.position.set(0.05, 0.05, 0.05);
}

// ---------- Word-by-Word Kinetic Captions + Disclaimer Overlay ----------
const capCanvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
const cg = capCanvas.getContext('2d');
const capTex = new THREE.CanvasTexture(capCanvas);
capTex.colorSpace = THREE.SRGBColorSpace;

const POWER_WORDS = new Set(['ILLEGAL', 'LEGAL', 'TAX', 'TAXES', 'ZERO', '0%', 'WEALTHY', 'BILLIONAIRES', 'BORROW', 'ASSETS', 'SELL', 'MILLION', 'THIRTY-SEVEN', 'FOREVER', 'NEVER']);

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
    for (let i = 0; i < words.length; i++) {
      if (t >= words[i].start && t <= words[i].end + 0.35) activeIdx = i;
    }
  }

  if (activeIdx >= 0) {
    const start = Math.floor(activeIdx / 3) * 3;
    const chunk = words.slice(start, start + 3);
    cg.font = '800 44px "Segoe UI", Helvetica, Arial, sans-serif';
    cg.textBaseline = 'middle';
    const line = chunk.map((w) => w.word.toUpperCase()).join(' ');
    const lineW = cg.measureText(line).width;
    let x = W / 2 - lineW / 2;
    const yCap = 980;

    // Subtle dark pill behind kinetic captions
    cg.fillStyle = 'rgba(6, 10, 18, 0.72)';
    cg.beginPath();
    cg.roundRect(Math.max(24, x - 24), yCap - 38, Math.min(W - 48, lineW + 48), 76, 16);
    cg.fill();

    for (let i = 0; i < chunk.length; i++) {
      const wObj = chunk[i];
      const txt = wObj.word.toUpperCase();
      const clean = txt.replace(/[^A-Z0-9%$]/g, '');
      const isCur = start + i === activeIdx;
      const k = seg(t, wObj.start - 0.03, wObj.start + 0.07);
      cg.shadowColor = 'rgba(0,0,0,0.9)';
      cg.shadowBlur = 12;
      cg.fillStyle = isCur ? (POWER_WORDS.has(clean) ? '#22c55e' : '#facc15') : '#f8fafc';
      const dy = isCur ? -6 * backOut(k) : 0;
      cg.fillText(txt, x, yCap + dy);
      x += cg.measureText(txt + ' ').width;
    }
  }

  // Subtle compliant educational disclaimer bar at bottom
  cg.shadowBlur = 0;
  cg.fillStyle = 'rgba(5, 8, 15, 0.85)';
  cg.fillRect(0, H - 64, W, 64);
  cg.font = '500 17px "Segoe UI", Arial, sans-serif';
  cg.fillStyle = '#94a3b8';
  cg.textAlign = 'center';
  cg.fillText(capData.disclaimer || '', W / 2, H - 30);
  cg.textAlign = 'left';
  capTex.needsUpdate = true;
}

// ---------- Post: Sub-frame Accum -> Selective Bloom -> ACES Grade + Captions ----------
const vert = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const addPass = new FullScreenQuad(new THREE.ShaderMaterial({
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
}));
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.22, 0.4, 0.92);
const grade = new FullScreenQuad(new THREE.ShaderMaterial({
  uniforms: { tex: { value: accum.texture }, cap: { value: capTex }, seed: { value: 0 }, exposure: { value: 1 } },
  vertexShader: vert,
  fragmentShader: `uniform sampler2D tex, cap; uniform float seed, exposure; varying vec2 vUv;
    float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
    vec3 aces(vec3 x) { return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    void main() {
      vec2 d = vUv - 0.5; float ca = dot(d, d) * 0.006;
      vec3 c = vec3(texture2D(tex, vUv + d * ca).r, texture2D(tex, vUv).g, texture2D(tex, vUv - d * ca).b) * exposure;
      c = aces(c);
      c *= mix(1.0, 0.65, smoothstep(0.38, 0.95, length(d * vec2(1.0, 0.8)) * 1.45));
      c = srgb(c);
      c += (h(vUv * 1000.0) - 0.5) * 0.025 * (1.0 - 0.55 * dot(c, vec3(0.33)));
      vec4 k = texture2D(cap, vUv); c = c * (1.0 - k.a) + k.rgb;
      gl_FragColor = vec4(c, 1.0);
    }`,
  depthTest: false,
  depthWrite: false,
}));

// Style Flip inside the film: neon ("SOUNDS ILLEGAL") -> lit ("100% LEGAL")
const styleOverride = new URLSearchParams(location.search).get('style');
const styleAt = (t) => styleOverride || (t < total * 0.12 ? 'neon' : 'lit');

export function renderAt(t, n = 1) {
  setStyle(styleAt(t), { scene, key: sun, fill: sky, bloom, neonAt: V(-0.22, 0.74, -0.84) });
  drawScreen(t);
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
  grade.material.uniforms.exposure.value = 0.95 * smooth(seg(t, 0, 0.25)) * (1 - smooth(seg(t, total - 0.2, total)));
  renderer.setRenderTarget(null);
  grade.render(renderer);
}
window.renderAt = renderAt;
window.total = total;
