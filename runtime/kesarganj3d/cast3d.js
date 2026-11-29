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

async function loadGLTF(base) {                     // the founder's rigged model, versioned so phones refetch it
  return loader.loadAsync(`${base}.glb?v=scan3`);
}

// The scan joins the shirt to both underarms. Bias the shirt's inside seam
// toward the chest, and the sleeve past the seam toward the upper arm.
function correctVikramSleeves(mesh) {
  const bones = mesh.skeleton.bones;
  const index = n => bones.findIndex(b=>b.name===n);
  const chest = index('spine02'), left = index('upperarm02L'), right = index('upperarm02R');
  if (Math.min(chest,left,right)<0) return;
  mesh.geometry=mesh.geometry.clone();
  const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
  const smooth=THREE.MathUtils.smoothstep;
  const entries=new Map();
  for(let i=0;i<position.count;i++) {
    const x=position.getX(i), y=position.getY(i), side=Math.abs(x);
    if(side<.095 || side>.234 || y<1.17 || y>1.47) continue;
    const zone=smooth(y,1.17,1.235)*(1-smooth(y,1.385,1.47))*
      smooth(side,.095,.125)*(1-smooth(side,.208,.234))*.86;
    if(zone<.015) continue;
    const arm=x>0?left:right;
    const ownership=smooth(side,.130,.200);
    entries.clear();
    for(let j=0;j<4;j++) {
      const n=skinIndex.getComponent(i,j);
      entries.set(n,(entries.get(n)||0)+skinWeight.getComponent(i,j)*(1-zone));
    }
    entries.set(arm,(entries.get(arm)||0)+zone*ownership);
    entries.set(chest,(entries.get(chest)||0)+zone*(1-ownership));
    const strongest=[...entries].sort((a,b)=>b[1]-a[1]).slice(0,4);
    const total=strongest.reduce((s,[,w])=>s+w,0);
    for(let j=0;j<4;j++) {
      skinIndex.setComponent(i,j,strongest[j]?.[0]??0);
      skinWeight.setComponent(i,j,(strongest[j]?.[1]??0)/total);
    }
  }
  skinIndex.needsUpdate=true;
  skinWeight.needsUpdate=true;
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
    // GLTFLoader sanitises node names ('upperarm01.L' -> 'upperarm01L'), so look up both spellings
    const byName = (n) => model.getObjectByName(n) || model.getObjectByName(n.replace(/[.\[\]:\/]/g, ''));
    this.mh = !!byName('upperarm01.L');
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      o.geometry.computeBoundingSphere();
      if (o.geometry.boundingSphere) o.geometry.boundingSphere.radius = Math.max(o.geometry.boundingSphere.radius, 2.5);
      o.frustumCulled = false;   // skinned bounds lag the pose; culling made the cast blink in and out
      if (this.mh) {                                     // vertex-coloured skin and cloth, textured eyes
        const src = o.material;
        if (src.map) {                                   // scanned founder model (texture + baked vertex colours)
          // up close: the texture, mipmapped (atlas gaps are edge-padded); far: the baked vertex colours,
          // which never shimmer at phone resolution. Both keep the cast off the palette snap (alpha 0).
          src.map.colorSpace = THREE.SRGBColorSpace; src.map.anisotropy = 4;
          const mark = (m) => { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace(/}\s*$/, '  gl_FragColor.a = 0.0;\n}'); }; m.customProgramCacheKey = () => 'cast-mark'; return m; };
          const near = mark(new THREE.MeshLambertMaterial({ map: src.map }));
          const far = o.geometry.attributes.color ? mark(new THREE.MeshLambertMaterial({ vertexColors: true })) : near;
          o.receiveShadow = false; o.material = far; this.lod = { mesh: o, near, far };
        }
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
    if (doc.name==='vikram' && this.mh) for(const mesh of this.skinned) correctVikramSleeves(mesh);
    this.root.add(model);
    model.updateMatrixWorld(true);
    // bind: rest offsets between each voxel joint and its bone
    this.root.updateMatrixWorld(true);
    const bone = byName;
    const depth = (o) => { let d = 0; for (let p = o.parent; p; p = p.parent) d++; return d; };
    this.bind = [];
    const order = ['body', 'spine', 'chest', 'neck', 'head', 'upper_arm_r', 'forearm_r', 'hand_r', 'upper_arm_l', 'forearm_l', 'hand_l', 'leg_r', 'shin_r', 'foot_r', 'leg_l', 'shin_l', 'foot_l'];
    const rootInv = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    const joint = (j) => j === 'body' ? this.body : j.startsWith('hip_') ? this.legs['leg_' + j.slice(-1)]?.hip : j.startsWith('shin_') ? this.legs['leg_' + j.slice(-1)]?.shin : this.parts[j];
    const list = this.mh ? Object.keys(MH).filter((n) => bone(n)).sort((a, b) => depth(bone(a)) - depth(bone(b))) : order;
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
        const gait = /^(upperleg|lowerleg|upperarm|lowerarm)01\.[LR]$/.test(bn);
        const jw = new THREE.Matrix4().multiplyMatrices(rootInv, src.matrixWorld);
        this.bind.push({ b, src, gait, rest:b.quaternion.clone(), off: jw.clone().invert().multiply(bw) });
      }
    }
    this._m = new THREE.Matrix4(); this._p = new THREE.Matrix4();
    // founder models: own idle on the skeleton; the voxel brain only places and turns the body
    this.idleBones = {};
    if (this.mh) for (const n of ['spine01', 'spine03', 'spine05', 'neck01', 'head', 'clavicle.L', 'clavicle.R', 'upperarm01.L', 'upperarm01.R', 'lowerarm01.L', 'lowerarm01.R', 'pelvis.L', 'pelvis.R']) {
      const bn = bone(n); if (bn) this.idleBones[n] = { b: bn, q: bn.quaternion.clone() };
    }
    let hh = 0; for (const ch of String(doc.name || '')) hh = (hh * 31 + ch.charCodeAt(0)) % 997;
    this.phase = hh / 997 * 6.283; this._e = new THREE.Euler(); this._q = new THREE.Quaternion();
    this.faceState = { shut: false, open: 0 };
  }

  update(t, camera) {
    super.update(t, camera);
    if (camera && this.root.position.distanceToSquared(camera.position) > 2025) return;
    this.root.updateMatrixWorld(true);
    if (this.lod) {                                      // texture only when the face is big on screen
      const d = camera ? this.root.position.distanceTo(camera.position) : 0;
      this.lod.mesh.material = this.skinMat = d < 7 ? this.lod.near : this.lod.far;
    }
    if (this.mh) {
      this.idle(t);
      if (this.roamGait) {
        const moving = Math.min(1,(this.where(t)?.v ?? 0)/.85);
        this.root.updateMatrixWorld(true);
        for (const {b,src,off,gait,rest} of this.bind) {
          if (!gait) continue;
          if(!/arm/.test(b.name)) b.quaternion.copy(rest);
          this._m.multiplyMatrices(src.matrixWorld,off);
          this._p.copy(b.parent.matrixWorld).invert();
          this._m.premultiply(this._p);
          this._q.setFromRotationMatrix(this._m);
          b.quaternion.slerp(this._q,moving);
          b.updateWorldMatrix(false,false);
        }
      }
    }
    // copy joints onto bones, parents first (bind list is ordered root to tips)
    else for (const { b, src, off } of this.bind) {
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

  // idle: breathing, a slow weight shift, the head looking around, arms hanging loose; louder while talking
  idle(t) {
    const B = this.idleBones, ph = this.phase, talk = this.speaking(t) ? 1 : 0;
    const set = (n, x, y, z) => { const o = B[n]; if (!o) return; this._q.setFromEuler(this._e.set(x, y, z)); o.b.quaternion.copy(o.q).multiply(this._q); };
    const br = Math.sin(t * 1.6 + ph), sw = Math.sin(t * 0.37 + ph), look = Math.sin(t * 0.23 + ph * 2) + 0.4 * Math.sin(t * 0.61 + ph);
    set('spine01', 0, 0, 0.025 * sw);
    set('spine03', 0.012 * br, 0.03 * sw, 0);
    set('spine05', 0.018 * br + 0.02 * talk * Math.sin(t * 2.3), 0.02 * sw, -0.015 * sw);
    set('neck01', 0, 0.12 * look, 0);
    set('head', 0.04 * Math.sin(t * 0.5 + ph) + talk * 0.05 * Math.sin(t * 3.1), 0.2 * look + talk * 0.08 * Math.sin(t * 1.3), 0.03 * sw);
    set('clavicle.L', 0, 0, 0.02 * br); set('clavicle.R', 0, 0, -0.02 * br);
    set('upperarm01.L', 0.03 * sw, 0, 0.02 * br); set('upperarm01.R', -0.03 * sw, 0, -0.02 * br);
    set('lowerarm01.L', -0.04 - 0.12 * talk * (0.5 + 0.5 * Math.sin(t * 1.7)), 0, 0);
    set('lowerarm01.R', -0.04 - 0.18 * talk * (0.5 + 0.5 * Math.sin(t * 2.1 + 1)), 0, 0);
    set('pelvis.L', 0, 0, 0.015 * sw); set('pelvis.R', 0, 0, 0.015 * sw);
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
