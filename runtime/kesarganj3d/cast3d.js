// Rigged 3D cast (baked assets out/world/cast3d/NAME.glb) driven by the voxel puppet's brain.
// VoxelPuppet keeps doing everything it already does (path following, distance-driven gait
// with two-bone leg IK, pose crossfades, facing, breathing, blinks and visemes); its voxel
// meshes are hidden and every frame its joints are copied onto the skinned skeleton:
//   boneWorld = jointWorld * (jointRestWorld^-1 * boneRestWorld)
// so routines, the tapri story, streams and the player avatar all work unchanged. Bones the
// voxel rig lacks (chest, neck, hands, feet) ride rigidly on their parents.
// The face is a pixel-art atlas (3 mouth states x eyes open/shut) with nearest filtering;
// blink and viseme state move the atlas offset, so it stays crisp pixel art up close.
// The baked actions in the GLB (stand, talk, explain, story, wave, sip, think, walk, sit)
// are kept on .clips for shots that want them instead of the procedural brain.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VoxelPuppet } from './voxel.js';
import * as TX from './textures.js';

const MAP = {                       // skeleton bone <- voxel joint
  spine: 'torso', head: 'head', upper_arm_r: 'upper_arm_r', upper_arm_l: 'upper_arm_l',
  forearm_r: 'forearm_r', forearm_l: 'forearm_l',
};
const loader = new GLTFLoader();

async function loadGLTF(base) {
  // GLB first; hosts that only serve JSON get the same file as base64 in NAME.cast.json
  try {
    const r = await fetch(`${base}.glb`);
    if (r.ok && (r.headers.get('content-type') || '').indexOf('html') < 0) return await loader.parseAsync(await r.arrayBuffer(), '');
  } catch { /* fall through */ }
  const j = await (await fetch(`${base}.cast.json`)).json();
  const bin = Uint8Array.from(atob(j.glb_base64), (c) => c.charCodeAt(0));
  return loader.parseAsync(bin.buffer, '');
}

export class Cast3DPuppet extends VoxelPuppet {
  constructor(doc, gltf) {
    super(doc);
    this.is3d = true;
    // hide the voxel body and face overlays; keep the joints (and anything routines hang on them)
    this.mat.visible = false; this.bodyMat.visible = false;
    const model = gltf.scene;
    this.model = model; this.clips = gltf.animations;
    this.skinned = []; this.faceMat = null;
    const ramp = TX.toonRamp();
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      const src = o.material;
      if (src.map) {                                       // the pixel face atlas
        src.map.magFilter = src.map.minFilter = THREE.NearestFilter; src.map.generateMipmaps = false;
        src.map.colorSpace = THREE.SRGBColorSpace; src.map.needsUpdate = true;
        o.material = this.faceMat = new THREE.MeshToonMaterial({ map: src.map, gradientMap: ramp, color: '#ffffff' });
      } else {
        o.material = this.skinMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, color: '#ffffff' });
      }
      if (o.isSkinnedMesh) this.skinned.push(o);
    });
    this.root.add(model);
    model.updateMatrixWorld(true);
    // bind: rest offsets between each voxel joint and its bone
    this.root.updateMatrixWorld(true);
    const bone = (n) => model.getObjectByName(n);
    this.bind = [];
    const order = ['body', 'spine', 'chest', 'neck', 'head', 'upper_arm_r', 'forearm_r', 'hand_r', 'upper_arm_l', 'forearm_l', 'hand_l', 'leg_r', 'shin_r', 'foot_r', 'leg_l', 'shin_l', 'foot_l'];
    const rootInv = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    for (const bn of order) {
      const b = bone(bn); if (!b) continue;
      let src = null;
      if (MAP[bn]) src = this.parts[MAP[bn]];
      else if (bn === 'body') src = this.body;
      else if (bn === 'leg_r' || bn === 'leg_l') src = this.legs[bn]?.hip;
      else if (bn === 'shin_r' || bn === 'shin_l') src = this.legs['leg_' + bn.slice(-1)]?.shin;
      const bw = new THREE.Matrix4().multiplyMatrices(rootInv, b.matrixWorld);
      if (src) {
        const jw = new THREE.Matrix4().multiplyMatrices(rootInv, src.matrixWorld);
        this.bind.push({ b, src, off: jw.clone().invert().multiply(bw) });
      }
    }
    this._m = new THREE.Matrix4(); this._p = new THREE.Matrix4();
    this.faceState = { shut: false, open: 0 };
  }

  update(t, camera) {
    super.update(t, camera);
    this.root.updateMatrixWorld(true);
    // copy joints onto bones, parents first (bind list is ordered root to tips)
    for (const { b, src, off } of this.bind) {
      this._m.multiplyMatrices(src.matrixWorld, off);
      this._p.copy(b.parent.matrixWorld).invert();
      this._m.premultiply(this._p);
      this._m.decompose(b.position, b.quaternion, b.scale);
      b.updateMatrixWorld(true);
    }
    if (this.faceMat) {
      const { shut, open } = this.faceState;
      this.faceMat.map.offset.set(Math.min(2, open) / 3, shut ? 0.5 : 0);
      this.faceMat.color.copy(this.tint);
    }
    if (this.skinMat) this.skinMat.color.copy(this.tint);
  }

  // same blink / viseme timing as VoxelPuppet, written to the atlas instead of voxel quads
  updateFace(t) {
    const h = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
    let shut = false;
    for (let k = Math.floor(t / 4) - 1; k <= Math.floor(t / 4); k++) {
      const at = k * 4 + h(k) * 2.6;
      if (t >= at && t < at + 0.11) shut = true;
      if (h(k + 50) < 0.25 && t >= at + 0.25 && t < at + 0.34) shut = true;
    }
    let open = 0;
    if (this.speaking(t)) { const syl = t * 6.2, n = Math.floor(syl), f = syl - n; const amp = h(n) < 0.18 ? 0 : h(n) < 0.85 ? 1 : 2; open = Math.round(amp * Math.sin(Math.PI * f)); }
    this.faceState.shut = shut; this.faceState.open = open;
  }
}

// rig: URL of NAME.vox.json (the brain); the 3D body is looked for beside it in ../cast3d/
export async function loadCastPuppet(voxUrl, cast3dDir = null) {
  const doc = await (await fetch(voxUrl)).json();
  const name = doc.name || voxUrl.split('/').pop().replace('.vox.json', '');
  const dir = cast3dDir ?? voxUrl.replace(/rig\/[^/]+$/, 'cast3d/');
  try {
    const gltf = await loadGLTF(`${dir}${name}`);
    return new Cast3DPuppet(doc, gltf);
  } catch (e) {
    console.warn('no 3D body for', name, '- using the voxel rig', e?.message || e);
    return new VoxelPuppet(doc);
  }
}
