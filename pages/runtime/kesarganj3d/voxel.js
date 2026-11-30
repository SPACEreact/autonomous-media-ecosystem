// Sprite-stack characters in 3D: each rig part is the stack of slices carved by
// tools/stack_character.py, drawn as instanced voxels so the character holds up
// at eye level and from any side. Parts hang on a joint hierarchy with a 3D pose
// library, a procedural walk cycle and path following. Same interface as the 2D
// Puppet in rig.js (root, track, tint, update(t, camera)).
import * as THREE from 'three';
import { voxelGeometry } from './voxmesh.js?v=mx323qnm';
import * as TX from './textures.js?v=mx323qnm';

// Joint rotations in radians. The character faces +z. Arms hang down; x < 0
// swings a limb forward, z rotation lifts it sideways (negative for the right
// arm, which sits on -x).
// The swing meets the planted phase at equal position and speed.
export function strideFoot(phase, {stride,duty,lift}) {
  const p=((phase%1)+1)%1;
  const half=stride*duty/2;
  if(p<duty) return {z:half-p*stride,y:0,planted:true};
  const swing=(p-duty)/(1-duty), q=smooth(swing);
  const tangent=-stride*(1-duty);
  const z=-half+q*2*half+tangent*swing*(1-swing)*(1-2*swing);
  return {z,y:lift*Math.sin(Math.PI*q),planted:false};
}

export const POSES3D = {
  stand:   { upper_arm_r: [0.02, 0, -0.06], upper_arm_l: [0.02, 0, 0.06], forearm_r: [-0.12, 0, 0], forearm_l: [-0.12, 0, 0] },
  talk:    { upper_arm_r: [-0.25, 0, -0.12], forearm_r: [-1.05, 0.3, 0], upper_arm_l: [0.02, 0, 0.07], forearm_l: [-0.15, 0, 0], head: [0.04, 0, 0.04] },
  explain: { upper_arm_r: [-0.35, 0, -0.28], upper_arm_l: [-0.35, 0, 0.28], forearm_r: [-1.0, 0.5, 0], forearm_l: [-1.0, -0.5, 0], head: [0.03, 0, 0] },
  story:   { upper_arm_r: [-0.45, 0, -0.75], upper_arm_l: [-0.45, 0, 0.75], forearm_r: [-0.55, 0, -0.15], forearm_l: [-0.55, 0, 0.15], head: [-0.06, 0, -0.05], torso: [-0.03, 0, 0] },
  wave:    { upper_arm_l: [-0.1, 0, 2.5], forearm_l: [0, 0, 0.35], upper_arm_r: [0.02, 0, -0.06], forearm_r: [-0.12, 0, 0], head: [0, 0, 0.06] },
  sip:     { upper_arm_r: [-0.45, 0, -0.12], forearm_r: [-2.15, 0.35, 0], upper_arm_l: [0.02, 0, 0.06], forearm_l: [-0.12, 0, 0], head: [-0.08, 0, 0] },
  // both forearms resting on a balcony rail, leaning in to take in the view
  lean:    { upper_arm_r: [-1.05, 0, -0.18], upper_arm_l: [-1.05, 0, 0.18], forearm_r: [-0.55, 0, 0.35], forearm_l: [-0.55, 0, -0.35], torso: [0.22, 0, 0], head: [-0.12, 0.15, 0] },
  think:   { upper_arm_r: [-0.3, 0, -0.1], forearm_r: [-2.0, 0.6, 0], upper_arm_l: [-0.2, 0, 0.25], forearm_l: [-1.3, -0.6, 0], head: [0.08, 0, -0.08] },
};
const JOINTS = ['torso', 'head', 'upper_arm_r', 'upper_arm_l', 'forearm_r', 'forearm_l', 'leg_r', 'leg_l'];
let ramp, sharedFaceMat, sharedBodyMat, sharedContactMat, sharedContactGeo;
function voxelRamp() {
  if (!ramp) { ramp = new THREE.DataTexture(new Uint8Array([168, 204, 236, 255]), 4, 1, THREE.RedFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true; }
  return ramp;
}
const smooth = (k) => k * k * (3 - 2 * k);
const lerp = (a, b, k) => a + (b - a) * k;

export function voxelPuppetFromDoc(doc) { return new VoxelPuppet(doc); }

export async function loadVoxelPuppet(url) {
  const doc = await (await fetch(url)).json();
  return new VoxelPuppet(doc);
}

export class VoxelPuppet {
  constructor(doc) {
    const s = doc.voxel_m, J = doc.joints;
    this.s = s;
    this.root = new THREE.Group();          // feet on the ground, at the actor's position
    this.root.userData.keep = true;         // moves: never batched or used as a collider
    this.root.userData.noBake = true;       // and stays out of the bounce-light capture
    this.doc = doc;                         // face.js reads the face anchors and palette
    this.body = new THREE.Group(); this.root.add(this.body);
    const cx = doc.size[0] / 2, cz = J.torso.at[2];
    const P = (p) => new THREE.Vector3((p[0] - cx) * s, p[1] * s, (p[2] - cz) * s);
    // share voxel puppet materials & contact disc across townsfolk so Three.js batches shaders/uniforms
    sharedFaceMat ??= new THREE.MeshToonMaterial({ gradientMap: voxelRamp(), color: '#ffffff' });
    sharedBodyMat ??= new THREE.MeshToonMaterial({ gradientMap: voxelRamp(), color: '#ffffff', vertexColors: true });
    this.mat = sharedFaceMat;
    this.bodyMat = sharedBodyMat;
    this.tinted = false;
    this._sh = true;
    const pal = doc.palette.map(([r, g, b]) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace));
    this.parts = {}; this.legs = {};
    for (const name of JOINTS) {
      const j = J[name]; if (!j) continue;
      const g = new THREE.Group();
      const at = P(j.at);
      // legs hang from the body, not the torso, so torso bob and breathing never lift the feet
      const parent = name.startsWith('leg_') ? null : j.parent;
      if (parent) { g.position.copy(at.clone().sub(P(J[parent].at))); this.parts[parent].add(g); }
      else { g.position.copy(at); this.body.add(g); }
      const vox = doc.parts[name] || [];
      // legs: g is the hip with a hidden thigh under the kurta; the visible voxels
      // hang from a knee at the top of the leg strip, so two-bone IK can plant feet
      // (Kabir's thighs are hidden by the kurta: knee = top of the leg strip; townsfolk give
      // an explicit knee height and their thigh voxels ride on the hip)
      const groups = [[g, at, vox]];
      if (name.startsWith('leg_') && vox.length) {
        let top = 0, xs = 0, zs = 0;
        for (const [x, y, z] of vox) { top = Math.max(top, y); xs += x; zs += z; }
        const ky = j.knee !== undefined ? j.knee : top + 1;
        const knee = P([xs / vox.length + 0.5, ky, zs / vox.length + 0.5]);
        const shin = new THREE.Group(); shin.position.copy(knee.clone().sub(at)); g.add(shin);
        groups[0] = [g, at, vox.filter((v) => v[1] >= ky)];
        groups.push([shin, knee, vox.filter((v) => v[1] < ky)]);
        this.legs[name] = { hip: g, shin, Lt: at.y - knee.y, Ls: knee.y, dx: knee.x - at.x, dz: knee.z - at.z };
      }
      for (const [holder, origin, list] of groups) {
        if (!list.length) continue;
        const base = [cx + origin.x / s, origin.y / s, cz + origin.z / s];
        const mesh = new THREE.Mesh(voxelGeometry(list, s, base, pal), this.bodyMat);
        mesh.castShadow = true; mesh.receiveShadow = true; holder.add(mesh);
      }
      g.userData.rest = g.position.clone();
      this.parts[name] = g;
    }
    // face overlays on the head: skin lids for blinks, a mouth slot for visemes.
    // Both sit a fraction of a voxel proud of the carved face and share the tinted material.
    this.facial = null;
    const F = doc.face, head = this.parts.head;
    if (F && head) {
      const ho = P(J.head.at);
      const quad = (x, y, z, w, c) => {
        const im = new THREE.InstancedMesh(new THREE.BoxGeometry(s * w, s, s * 0.5), this.mat, 1);
        im.setMatrixAt(0, new THREE.Matrix4()); im.setColorAt(0, pal[c]);
        im.castShadow = false; im.receiveShadow = false;
        im.position.copy(P([x + w / 2, y + 0.5, z - 0.1]).sub(ho)); im.visible = false; head.add(im);
        return im;
      };
      // mouth interior: darker than the lip line, opens downward from it
      const want = doc.palette[F.lip].map((v) => v * 0.5);
      const dist = (c) => (c[0] - want[0]) ** 2 + (c[1] - want[1]) ** 2 + (c[2] - want[2]) ** 2;
      const inner = doc.palette.reduce((b, c, i) => (dist(c) < dist(doc.palette[b]) ? i : b), 0);
      const mouth = quad(F.mouth[0], F.mouth[1], F.mouth[2], F.mouth_w, inner);
      mouth.userData.top = mouth.position.y + s / 2;
      this.facial = { lids: F.eyes.map(([x, y, z]) => quad(x, y, z, F.eye_w, F.skin)), mouth, w: F.mouth_w };
    }
    this.speech = null;                   // [[t0, t1], ...] seconds of speech; null = talk poses
    // soft contact shadow under the feet (shared geometry + material)
    sharedContactGeo ??= new THREE.CircleGeometry(0.36, 20);
    sharedContactMat ??= TX.contactMaterial(0.62);
    const blob = new THREE.Mesh(sharedContactGeo, sharedContactMat);
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.012; blob.scale.set(1, 0.72, 1); blob.renderOrder = 1; this.root.add(blob);
    this.track = [{ t: 0, pose: 'stand' }];
    this.path = null;                     // [{t, pos:[x,z]}] in world metres
    this.face = 'camera';                 // radians, or 'camera'
    this.tint = new THREE.Color('#ffffff');
    this.heading = 0;
    // gait (after loktar00/sprite-stack-animation): stride = ground covered by two steps
    this.gait = { stride: 1.15, duty: 0.6, lift: 0.07, twist: 0.07, arm: 0.32 };
  }

  // crossfade the pose track (0.45 s)
  pose(t) {
    const tr = this.track; let i = 0;
    while (i + 1 < tr.length && tr[i + 1].t <= t) i++;
    const cur = POSES3D[tr[i].pose] || POSES3D.stand;
    const prev = i > 0 ? (POSES3D[tr[i - 1].pose] || POSES3D.stand) : cur;
    const k = smooth(Math.min(1, (t - tr[i].t) / 0.45));
    const out = {};
    for (const j of JOINTS) {
      const a = prev[j] || [0, 0, 0], b = cur[j] || [0, 0, 0];
      out[j] = [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
    }
    out._wave = tr[i].pose === 'wave' ? k : (tr[i - 1]?.pose === 'wave' ? 1 - k : 0);
    return out;
  }

  // position along the path and how fast we are moving there
  where(t) {
    const p = this.path;
    if (!p || p.length === 0) return null;
    let i = 0; while (i + 1 < p.length && p[i + 1].t <= t) i++;
    const a = p[i], b = p[Math.min(i + 1, p.length - 1)];
    const k = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0;
    const e = this.linear ? k : smooth(k);
    const x = lerp(a.pos[0], b.pos[0], e), z = lerp(a.pos[1], b.pos[1], e);
    const len = Math.hypot(b.pos[0] - a.pos[0], b.pos[1] - a.pos[1]);
    const v = b.t > a.t && k > 0 && k < 1 ? len / (b.t - a.t) * (this.linear ? 1 : 6 * k * (1 - k)) : (this.linear && b.t > a.t && k > 0 ? len / (b.t - a.t) : 0);
    return { x, z, v, dir: Math.atan2(b.pos[0] - a.pos[0], b.pos[1] - a.pos[1]), dist: lerp(0, len, e) + (a.d0 || 0) };
  }

  update(t, camera) {
    // walking
    if (this.path && !this.path._d) {
      let d = 0;
      this.path.forEach((p, i) => { p.d0 = d; if (i + 1 < this.path.length) d += Math.hypot(this.path[i + 1].pos[0] - p.pos[0], this.path[i + 1].pos[1] - p.pos[1]); });
      this.path._d = true;
    }
    const w = this.where(t);
    let moving = 0;
    if (w) {
      this.root.position.x = w.x; this.root.position.z = w.z;
      moving = Math.min(1, w.v / 0.6);
    }
    // facing: walking direction, else the given heading or the camera
    let want = this.heading;
    if (w && moving > 0.05) want = w.dir;
    else if (typeof this.face === 'number') want = this.face;
    else if (camera) want = Math.atan2(camera.position.x - this.root.position.x, camera.position.z - this.root.position.z);
    let d = want - this.heading; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.heading += d * (this.lastT === undefined ? 1 : Math.min(1, (t - this.lastT) * 5));
    this.lastT = t;
    this.root.rotation.y = this.heading;

    const P = this.pose(t);
    // distance-driven gait: the step clock runs on metres walked, so planted feet never slide
    const G = this.gait, cyc = w ? w.dist / G.stride : 0;
    const feet = {};
    for (const [name, off] of [['leg_r', 0], ['leg_l', 0.5]]) {
      const { z, y, planted }=strideFoot(cyc+off,G);
      feet[name]={z:z*moving,y:y*moving,planted};
    }
    // hip height from the planted leg, so the body dips between steps (two bobs per stride)
    let drop = 0;
    for (const n in this.legs) {
      const L = this.legs[n], f = feet[n]; if (!f.planted) continue;
      const reach = L.Lt + L.Ls - 0.004;
      drop = Math.max(drop, reach - Math.sqrt(Math.max(0, reach * reach - f.z * f.z)));
    }
    this.body.position.y = -drop;
    this._gaitState = { moving, cyc, feet, drop };
    // two-bone IK per leg in the walking plane: thigh from hip to knee, shin from knee to sole
    for (const n in this.legs) {
      const L = this.legs[n], f = feet[n];
      const dy = -(L.hip.position.y - drop) + f.y, dz = f.z - L.dz;       // sole target relative to the hip
      const d = Math.min(Math.hypot(dy, dz), L.Lt + L.Ls - 1e-4);
      const a0 = Math.atan2(dz, -dy);                                       // forward angle of the hip-to-foot line
      const a1 = Math.acos(Math.min(1, (L.Lt * L.Lt + d * d - L.Ls * L.Ls) / (2 * L.Lt * d)));
      const K = Math.acos(Math.max(-1, Math.min(1, (L.Lt * L.Lt + L.Ls * L.Ls - d * d) / (2 * L.Lt * L.Ls))));
      L.ik = [-(a0 + a1), Math.PI - K];
    }
    // arms swing against the legs; hips follow the leading leg, shoulders counter-turn
    const sw = Math.cos(cyc * Math.PI * 2) * moving;
    P.upper_arm_r[0] += G.arm * sw; P.upper_arm_l[0] -= G.arm * sw;
    P.forearm_r[0] += -0.25 * moving; P.forearm_l[0] += -0.25 * moving;
    P.torso[1] -= G.twist * sw; P.torso[0] += 0.04 * moving;
    this.body.rotation.y = G.twist * 0.6 * sw;
    if (P._wave) P.forearm_l[2] += Math.sin(t * 9) * 0.35 * P._wave;
    // idle life: breathing, a small weight shift, head drift
    const breath = Math.sin(t * 1.7);
    P.torso[2] += Math.sin(t * 0.6) * 0.012 * (1 - moving);
    P.head[1] += Math.sin(t * 0.45 + 1) * 0.12 * (1 - moving);
    P.head[0] += Math.sin(t * 2.3) * 0.015 * (1 - moving) + Math.abs(Math.sin(cyc * Math.PI * 2)) * 0.03 * moving;
    for (const j of JOINTS) { const g = this.parts[j]; if (g) g.rotation.set(...P[j]); }
    for (const n in this.legs) { const L = this.legs[n]; L.hip.rotation.set(L.ik[0], 0, 0); L.shin.rotation.set(L.ik[1], 0, 0); }
    const T = this.parts.torso;
    if (T) {
      T.position.y = T.userData.rest.y + breath * 0.002;
      T.scale.set(1 + breath * 0.004, 1 + breath * 0.006, 1 + breath * 0.008);
    }
    if (this.facial) this.updateFace(t);
    if (this.tint.r !== 1 || this.tint.g !== 1 || this.tint.b !== 1 || this.tinted) {
      if (!this.tinted) {
        this.mat = sharedFaceMat.clone(); this.bodyMat = sharedBodyMat.clone();
        this.body.traverse((o) => { if (o.isMesh) o.material = o.isInstancedMesh ? this.mat : this.bodyMat; });
        this.tinted = true;
      }
      this.mat.color.copy(this.tint); this.bodyMat.color.copy(this.tint);
    }
  }

  setShadow(on) {
    if (this._sh === on) return;
    this._sh = on;
    this.body.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) o.castShadow = on; });
  }

  // is this moment speech? explicit [[t0, t1]] intervals, else any talking pose
  speaking(t) {
    if (this.speech) return this.speech.some(([a, b]) => t >= a && t < b);
    const tr = this.track; let i = 0;
    while (i + 1 < tr.length && tr[i + 1].t <= t) i++;
    return ['talk', 'explain', 'story'].includes(tr[i].pose) && t - tr[i].t > 0.2;
  }

  updateFace(t) {
    const F = this.facial, s = this.s;
    // blinks: roughly every 3-5 s, two frames shut, now and then a double blink
    const h = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
    let shut = false;
    for (let k = Math.floor(t / 4) - 1; k <= Math.floor(t / 4); k++) {
      const at = k * 4 + h(k) * 2.6;
      if (t >= at && t < at + 0.11) shut = true;
      if (h(k + 50) < 0.25 && t >= at + 0.25 && t < at + 0.34) shut = true;
    }
    for (const lid of F.lids) lid.visible = shut;
    // visemes: ~6 syllables a second, each with its own openness (0 shut, 1 ajar,
    // 2 open) and width (narrow for o/u), quantised to whole voxels so it stays pixel art
    const m = F.mouth;
    if (!this.speaking(t)) { m.visible = false; return; }
    const syl = t * 6.2, n = Math.floor(syl), f = syl - n;
    const amp = h(n) < 0.18 ? 0 : h(n) < 0.85 ? 1 : 2;
    const open = Math.round(amp * Math.sin(Math.PI * f));
    m.visible = open > 0;
    const narrow = h(n + 99) < 0.3 && F.w > 2 ? (F.w - 1) / F.w : 1;
    m.scale.set(narrow, open, 1);
    m.position.y = m.userData.top - open * s / 2;
  }
}
