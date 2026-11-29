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
import { VoxelPuppet } from './voxel.js?v=mx1vl188';
import * as TX from './textures.js?v=mx1vl188';

const MAP = {                       // skeleton bone <- voxel joint (voxel-shell bodies)
  spine: 'torso', head: 'head', upper_arm_r: 'upper_arm_r', upper_arm_l: 'upper_arm_l',
  forearm_r: 'forearm_r', forearm_l: 'forearm_l',
};
// MakeHuman bodies (tools/build_cast.py): the same joints on the 163-bone rig; spine, neck, hands,
// fingers and face ride on these
const MH = {
  root: 'body', spine05: 'torso', head: 'head',
  'upperarm01.R': 'upper_arm_r', 'upperarm01.L': 'upper_arm_l', 'lowerarm01.R': 'forearm_r', 'lowerarm01.L': 'forearm_l',
  'upperleg01.R': 'hip_r', 'upperleg01.L': 'hip_l', 'lowerleg01.R': 'shin_r', 'lowerleg01.L': 'shin_l',
};
const loader = new GLTFLoader();

async function loadGLTF(base) {
  // GLB first; hosts that only serve JSON get the same file as base64 in NAME.cast.json
  try {
    const r = await fetch(`${base}.glb?v=scan2`, { cache: "no-cache" });
    if (r.ok && (r.headers.get('content-type') || '').indexOf('html') < 0) return await loader.parseAsync(await r.arrayBuffer(), '');
  } catch { /* fall through */ }
  const j = await (await fetch(`${base}.cast.json?v=scan2`)).json();
  const bin = Uint8Array.from(atob(j.glb_base64), (c) => c.charCodeAt(0));
  return loader.parseAsync(bin.buffer, '');
}

export class Cast3DPuppet extends VoxelPuppet {
  constructor(doc, gltf) {
    super(doc);
    this.is3d = true;
    // hide only this puppet's voxel body and face overlays (without mutating shared materials);
    // keep the joints (and anything routines hang on them)
    this.body.traverse((o) => { if (o.isMesh || o.isInstancedMesh) o.visible = false; });
    const model = gltf.scene;
    this.model = model; this.clips = gltf.animations;
    this.skinned = []; this.faceMat = null; this.morph = null;
    const ramp = TX.toonRamp();
    this.mh = !!model.getObjectByName('upperarm01.L');
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      o.geometry.computeBoundingSphere();
      if (o.geometry.boundingSphere) o.geometry.boundingSphere.radius = Math.max(o.geometry.boundingSphere.radius, 2.5);
      o.frustumCulled = true;
      if (this.mh) {                                     // vertex-coloured skin and cloth, textured eyes
        const src = o.material;
        if (src.map) { src.map.colorSpace = THREE.SRGBColorSpace; src.map.generateMipmaps = false; src.map.minFilter = THREE.LinearFilter; src.map.needsUpdate = true;   // atlas gaps are edge-padded in the GLB; mips still smear across islands o.receiveShadow = false; o.material = new THREE.MeshLambertMaterial({ map: src.map });
          o.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace(/}\s*$/, '  gl_FragColor.a = 0.0;\n}'); };   // marks cast pixels for post.js: no palette snap
        }   // scanned textures: smooth light, no self-shadow acne
        else o.material = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, color: '#ffffff' });
        if (o.morphTargetDictionary && 'mouth-open' in o.morphTargetDictionary) { this.morph = o; this.skinMat = o.material; }
        if (o.isSkinnedMesh) this.skinned.push(o);
        return;
      }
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
    const depth = (o) => { let d = 0; for (let p = o.parent; p; p = p.parent) d++; return d; };
    this.bind = [];
    const order = ['body', 'spine', 'chest', 'neck', 'head', 'upper_arm_r', 'forearm_r', 'hand_r', 'upper_arm_l', 'forearm_l', 'hand_l', 'leg_r', 'shin_r', 'foot_r', 'leg_l', 'shin_l', 'foot_l'];
    const rootInv = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    const joint = (j) => j === 'body' ? this.body : j.startsWith('hip_') ? this.legs['leg_' + j.slice(-1)]?.hip : j.startsWith('shin_') ? this.legs['leg_' + j.slice(-1)]?.shin : this.parts[j];
    const list = this.mh ? Object.keys(MH).map((n) => bone(n)).filter(Boolean).sort((a, b) => depth(a) - depth(b)).map((b) => b.name) : order;
    for (const bn of list) {
      const b = bone(bn); if (!b) continue;
      let src = null;
      if (this.mh) src = joint(MH[bn]);
      else if (MAP[bn]) src = this.parts[MAP[bn]];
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
    if (camera && this.root.position.distanceToSquared(camera.position) > 2025) return;
    this.root.updateMatrixWorld(true);
    // copy joints onto bones, parents first (bind list is ordered root to tips)
    for (const { b, src, off } of this.bind) {
      this._m.multiplyMatrices(src.matrixWorld, off);
      this._p.copy(b.parent.matrixWorld).invert();
      this._m.premultiply(this._p);
      this._m.decompose(b.position, b.quaternion, b.scale);
      b.updateMatrix();
      b.updateWorldMatrix(false, false);
    }
    if (this.morph) {                                    // expressions on the face rig
      const { shut, open } = this.faceState, d = this.morph.morphTargetDictionary, m = this.morph.morphTargetInfluences;
      const ease = (k, v) => { if (d[k] !== undefined) m[d[k]] += (v - m[d[k]]) * 0.5; };
      const warm = this.speaking(t) ? 0.35 : 0.12;
      ease('eye-left-closure', shut ? 1 : 0); ease('eye-right-closure', shut ? 1 : 0);
      ease('mouth-open', open * 0.42); ease('mouth-corner-puller', warm + (this.expression === 'smile' ? 0.6 : 0));
      ease('eyebrows-left-up', this.speaking(t) ? 0.25 + 0.15 * Math.sin(t * 2.1) : 0); ease('eyebrows-right-up', this.speaking(t) ? 0.25 + 0.15 * Math.sin(t * 2.3) : 0);
      ease('mouth-pursing', open === 1 && Math.sin(t * 5.7) > 0.6 ? 0.4 : 0);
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
