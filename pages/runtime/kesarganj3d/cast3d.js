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
import { VoxelPuppet } from './voxel.js?v=mx39670h';
import * as TX from './textures.js?v=mx39670h';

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

async function retryAsync(fn, tries = 4, delayMs = 450) {
  let err;
  for (let i = 0; i < tries; i++) {
    try { return await fn(); } catch (e) {
      err = e;
      if (i + 1 < tries) await new Promise((r) => setTimeout(r, delayMs * (i + 1)));
    }
  }
  throw err;
}

async function loadGLTF(base) {                     // the founder's rigged model, versioned so phones refetch it
  return retryAsync(() => loader.loadAsync(`${base}.glb?v=rig10`));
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
    this.skinned = []; this.faceMat = null; this.morph = null; this.morphs = [];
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
        const mark = (m) => { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace(/}\s*$/, '  gl_FragColor.a = 0.0;\n}'); }; m.customProgramCacheKey = () => 'cast-mark'; return m; };
        if (src.map) {                                   // scanned founder model (texture + baked vertex colours)
          // up close: the texture, mipmapped (atlas gaps are edge-padded); far: the baked vertex colours,
          // which never shimmer at phone resolution. Both keep the cast off the palette snap (alpha 0).
          src.map.colorSpace = THREE.SRGBColorSpace; src.map.anisotropy = 4;
          const near = mark(new THREE.MeshLambertMaterial({ map: src.map }));
          const far = o.geometry.attributes.color ? mark(new THREE.MeshLambertMaterial({ vertexColors: true })) : near;
          o.receiveShadow = false; o.material = far; this.lod = { mesh: o, near, far };
        } else if (o.geometry.attributes.color) {
          o.material = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, color: '#ffffff' });
        } else {
          // multi-primitive sub-meshes (e.g. mouth cavity, teeth) without texture or vertex colors
          o.receiveShadow = false;
          o.material = mark(new THREE.MeshLambertMaterial({ color: src.color ? src.color.clone() : '#220b0d' }));
        }
        if (o.morphTargetDictionary && 'mouth-open' in o.morphTargetDictionary) {
          this.morphs.push(o);
          if (!this.morph) { this.morph = o; }
          if (src.map) this.skinMat = o.material;
        }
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
        const jw = new THREE.Matrix4().multiplyMatrices(rootInv, src.matrixWorld);
        this.bind.push({ b, src, off: jw.clone().invert().multiply(bw) });
      }
    }
    this._m = new THREE.Matrix4(); this._p = new THREE.Matrix4();
    // Character-space bind capture for MakeHuman/Blender rigs (immune to Blender bone roll)
    this.mhBones = {};
    this.mhBind = { armL: 0.45, armR: 0.45, foreL: 0.45, foreR: 0.45, lThigh: 0.40, lShin: 0.42, hipY: 0.90 };
    if (this.mh) {
      this.model.updateMatrixWorld(true);
      const modelInv = new THREE.Matrix4().copy(this.model.matrixWorld).invert();
      const bm = new THREE.Matrix4(), bq = new THREE.Quaternion(), bp = new THREE.Vector3(), bs = new THREE.Vector3();
      const MH_NAMES = [
        'root', 'pelvis.L', 'pelvis.R', 'spine01', 'spine02', 'spine03', 'spine04', 'spine05',
        'neck01', 'head', 'jaw',
        'clavicle.L', 'clavicle.R', 'upperarm01.L', 'upperarm01.R', 'lowerarm01.L', 'lowerarm01.R',
        'wrist.L', 'wrist.R', 'hand.L', 'hand.R', 'fingers.L', 'fingers.R', 'thumb.L', 'thumb.R',
        'upperleg01.L', 'upperleg01.R', 'lowerleg01.L', 'lowerleg01.R', 'foot.L', 'foot.R', 'toe.L', 'toe.R'
      ];
      for (const n of MH_NAMES) {
        const bn = bone(n);
        if (!bn) continue;
        bm.multiplyMatrices(modelInv, bn.matrixWorld);
        bm.decompose(bp, bq, bs);
        this.mhBones[n] = {
          b: bn,
          restLocalQ: bn.quaternion.clone(),
          restPos: bn.position.clone(),
          restWorldPos: bp.clone(),
          restWorldQ: bq.clone(),
          restWorldQInv: bq.clone().invert(),
        };
      }
      // Measure bind A-pose arm abduction & leg segment lengths directly from skeleton
      const wp = (n) => this.mhBones[n]?.restWorldPos;
      if (wp('upperarm01.L') && wp('lowerarm01.L')) {
        const vL = wp('lowerarm01.L').clone().sub(wp('upperarm01.L'));
        this.mhBind.armL = Math.atan2(vL.x, -vL.y);
      }
      if (wp('upperarm01.R') && wp('lowerarm01.R')) {
        const vR = wp('lowerarm01.R').clone().sub(wp('upperarm01.R'));
        this.mhBind.armR = Math.atan2(-vR.x, -vR.y);
      }
      if (wp('lowerarm01.L') && wp('wrist.L')) {
        const fL = wp('wrist.L').clone().sub(wp('lowerarm01.L'));
        this.mhBind.foreL = Math.atan2(fL.x, -fL.y);
      }
      if (wp('lowerarm01.R') && wp('wrist.R')) {
        const fR = wp('wrist.R').clone().sub(wp('lowerarm01.R'));
        this.mhBind.foreR = Math.atan2(-fR.x, -fR.y);
      }
      if (wp('upperleg01.L') && wp('lowerleg01.L') && wp('foot.L')) {
        this.mhBind.lThigh = wp('upperleg01.L').distanceTo(wp('lowerleg01.L'));
        this.mhBind.lShin = wp('lowerleg01.L').distanceTo(wp('foot.L'));
        this.mhBind.hipY = wp('upperleg01.L').y;
      }
      if (this.mhBones.root) this.mhRootRestY = this.mhBones.root.restPos.y;
      // Character-space palm mount on hand.R for phone / prop gripping (aligned to dropped vertical-arm frame)
      const hR = this.mhBones['hand.R'], fR = this.mhBones['fingers.R'];
      if (hR) {
        const mount = new THREE.Group();
        mount.name = 'mh_palm_mount_R';
        const pHand = hR.restWorldPos.clone();
        const pFin = fR ? fR.restWorldPos.clone() : pHand.clone().add(new THREE.Vector3(-0.07, -0.05, 0));
        const palmWorld = pHand.lerp(pFin, 0.45);
        palmWorld.y -= 0.022;
        this.model.updateMatrixWorld(true);
        const wPos = this.model.localToWorld(palmWorld.clone());
        hR.b.worldToLocal(wPos);
        mount.position.copy(wPos);
        // Cancel restWorldQ and arm bind slope (rz = +foreR) so mount axes match dropped vertical right arm:
        // palm faces +X (inward), back of hand faces -X (outward), thumb points +Z (up when elbow bends), fingers point -Y (down)
        const dForeRInv = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -this.mhBind.foreR);
        mount.quaternion.copy(hR.restWorldQInv).multiply(dForeRInv);
        const s0 = new THREE.Vector3();
        hR.b.getWorldScale(s0);
        const mScale = new THREE.Vector3();
        this.model.getWorldScale(mScale);
        mount.scale.setScalar((mScale.x || 1) / (s0.x || 1));
        hR.b.add(mount);

        const socket = new THREE.Group();
        socket.name = 'mh_phone_socket_R';
        // In dropped vertical-arm frame (+X=palm/inward, -X=back-of-hand/outward, +Z=thumb/up, -Y=fingers):
        // phone X (width) -> -Y (along fingers/palm width), phone Y (top/+led) -> +Z (thumb=UP when arm raised), phone Z (front/+led) -> -X (outward toward street), screen (-Z) -> +X (into palm/speaker)
        const basis = new THREE.Matrix4().makeBasis(
          new THREE.Vector3(0, -1, 0),
          new THREE.Vector3(0, 0, 1),
          new THREE.Vector3(-1, 0, 0)
        );
        socket.quaternion.setFromRotationMatrix(basis);
        mount.add(socket);
        this.handMountR = mount;
        this.phoneSocketR = socket;
      }
    }
    this.charName = String(doc.name || '').toLowerCase();
    let hh = 0; for (const ch of this.charName) hh = (hh * 31 + ch.charCodeAt(0)) % 997;
    this.phase = hh / 997 * 6.283; this._e = new THREE.Euler(); this._q = new THREE.Quaternion();
    this._poseCur = {};
    this._lastUpdateT = undefined;
    this.livePhone = false;
    this.faceState = { shut: false, open: 0 };
  }

  getBone(n) {
    return this.mhBones[n]?.b || this.model?.getObjectByName(n) || this.model?.getObjectByName(n.replace(/[.\[\]:\/]/g, '')) || null;
  }

  attachPhone(ph, glow) {
    const parent = this.phoneSocketR || this.parts?.forearm_r || this.root;
    ph.position.set(0, 0, 0);
    ph.rotation.set(0, 0, 0);
    ph.scale.setScalar(1);
    parent.add(ph);
    if (glow) {
      glow.position.set(0, 0.04, 0.04);
      parent.add(glow);
    }
    return parent;
  }

  // Apply an exact character-space rotation (rx, ry, rz in 'YXZ' order) onto a Blender/MakeHuman bone
  setCharRot(n, rx, ry, rz) {
    const r = this.mhBones[n];
    if (!r) return;
    this._q.setFromEuler(this._e.set(rx, ry, rz, 'YXZ'));
    r.b.quaternion.copy(r.restLocalQ).multiply(r.restWorldQInv).multiply(this._q).multiply(r.restWorldQ);
  }

  // Apply Q_left * D_right conjugated into character space so arm/elbow/wrist poses work cleanly in dropped vertical frame
  setArmRotQ(n, qPose, preZ = 0, postZ = 0) {
    const r = this.mhBones[n];
    if (!r) return;
    const zAx = new THREE.Vector3(0, 0, 1);
    const q = new THREE.Quaternion();
    if (postZ) q.multiply(new THREE.Quaternion().setFromAxisAngle(zAx, postZ));
    q.multiply(qPose);
    if (preZ) q.multiply(new THREE.Quaternion().setFromAxisAngle(zAx, preZ));
    r.b.quaternion.copy(r.restLocalQ).multiply(r.restWorldQInv).multiply(q).multiply(r.restWorldQ);
  }

  update(t, camera) {
    super.update(t, camera);
    if (camera && this.root.position.distanceToSquared(camera.position) > 2025) return;
    this.root.updateMatrixWorld(true);
    if (this.lod) {                                      // texture while the character reads clearly in the street
      const d = camera ? this.root.position.distanceTo(camera.position) : 0;
      this.lod.mesh.material = this.skinMat = d < 16 ? this.lod.near : this.lod.far;
    }
    if (this.mh) this.animateMH(t);
    // copy joints onto bones, parents first (bind list is ordered root to tips)
    else for (const { b, src, off } of this.bind) {
      this._m.multiplyMatrices(src.matrixWorld, off);
      this._p.copy(b.parent.matrixWorld).invert();
      this._m.premultiply(this._p);
      this._m.decompose(b.position, b.quaternion, b.scale);
      b.updateMatrix();
      b.updateWorldMatrix(false, false);
    }
    if (this.morphs.length) {                                    // expressions on the face rig (all primitives in lockstep)
      const f = this.faceState;
      const dtM = this._lastMorphT === undefined ? 1 : t - this._lastMorphT;
      this._lastMorphT = t;
      const mAlpha = (dtM <= 0 || dtM > 0.25) ? 1 : 1 - Math.exp(-18 * dtM);
      const bAlpha = (dtM <= 0 || dtM > 0.25) ? 1 : 1 - Math.exp(-28 * dtM);
      const poseNow = this.mh ? (this.poseName(t) || 'stand') : 'stand';
      const speaking = this.speaking(t);
      const moodSmile = this.expression === 'smile' ? 0.72
        : (poseNow === 'wave' ? 0.55
        : (poseNow === 'story' || poseNow === 'talk' || poseNow === 'explain') ? 0.34
        : (poseNow === 'think' ? 0.06 : 0.14));
      const smileTarget = Math.min(0.85, moodSmile + (speaking ? 0.14 : 0));
      const browDown = poseNow === 'think' ? 0.42 : 0;
      const browUpBase = f.brow || (speaking ? 0.18 + 0.10 * Math.sin(t * 2.1 + this.phase) : 0);

      for (const mo of this.morphs) {
        const d = mo.morphTargetDictionary, m = mo.morphTargetInfluences;
        const ease = (k, v, a = mAlpha) => { if (d[k] !== undefined) m[d[k]] += (v - m[d[k]]) * a; };
        ease('eye-left-closure', f.shut ? 1 : 0, bAlpha);
        ease('eye-right-closure', f.shut ? 1 : 0, bAlpha);
        ease('mouth-open', f.open ?? 0);
        ease('jaw-drop', f.jaw ?? 0);
        ease('mouth-lower-lip-depressor', f.depress ?? 0);
        ease('mouth-pursing', f.purse ?? 0);
        ease('mouth-retraction', f.retract ?? 0);
        ease('mouth-corner-puller', smileTarget);
        ease('eyebrows-left-up', browUpBase);
        ease('eyebrows-right-up', browUpBase);
        ease('eyebrows-left-down', browDown);
        ease('eyebrows-right-down', browDown);
        ease('nose-wrinkle', f.wrinkle ?? 0);
      }
    }
    if (this.faceMat) {
      const { shut, open } = this.faceState;
      this.faceMat.map.offset.set(Math.min(2, open) / 3, shut ? 0.5 : 0);
      this.faceMat.color.copy(this.tint);
    }
    if (this.skinMat) this.skinMat.color.copy(this.tint);
  }

  // Full character-space skeletal driver for founder-scanned MakeHuman rigs
  animateMH(t) {
    // Reset all driven bones to bind rest first
    for (const r of Object.values(this.mhBones)) r.b.quaternion.copy(r.restLocalQ);

    const ph = this.phase, talk = this.speaking(t) ? 1 : 0;
    const gs = this._gaitState;
    const moving = gs ? gs.moving : 0;
    const feet = gs ? gs.feet : null;
    const G = this.gait || { stride: 1.15, duty: 0.6, lift: 0.07 };
    const half = G.stride * G.duty / 2;

    const br = Math.sin(t * 1.6 + ph), sw = Math.sin(t * 0.42 + ph);
    const look = Math.sin(t * 0.27 + ph * 2) + 0.35 * Math.sin(t * 0.67 + ph);

    // 2-bone leg IK + ankle grounding + pelvic drop & sway
    const lT = this.mhBind.lThigh || 0.40, lS = this.mhBind.lShin || 0.42;
    const reachMax = lT + lS - 0.004;
    let drop = 0, walkYaw = 0, walkSwayX = 0, armSwL = 0, armSwR = 0;

    if (feet && moving > 0.01) {
      const cycRad = (gs.cyc || 0) * Math.PI * 2;
      for (const [fKey, f] of [['leg_l', feet.leg_l], ['leg_r', feet.leg_r]]) {
        if (!f || !f.planted) continue;
        drop = Math.max(drop, reachMax - Math.sqrt(Math.max(0, reachMax * reachMax - f.z * f.z)));
      }
      walkYaw = 0.06 * moving * Math.sin(cycRad);
      walkSwayX = 0.012 * moving * Math.sin(cycRad);
      armSwL = 0.32 * moving * Math.sin(cycRad);
      armSwR = -0.32 * moving * Math.sin(cycRad);
    }

    if (this.model) {
      // Pin planted foot cleanly to y=0 without sinking or floating
      this.model.position.set(walkSwayX, -drop * 0.96, 0);
    }

    // Determine active pose + dt-smooth channel blending
    const poseName = this.poseName(t) || 'stand';
    const P = MH_POSES[poseName] || MH_POSES.stand;
    const prevT = this._lastUpdateT;
    const dt = prevT === undefined ? 1 : t - prevT;
    const poseChanged = this._lastPoseName !== poseName;
    this._lastUpdateT = t;
    this._lastPoseName = poseName;
    const alpha = (prevT === undefined || dt < 0 || dt > 0.25 || (dt === 0 && poseChanged)) ? 1 : (dt === 0 ? 0 : 1 - Math.exp(-9 * dt));
    const ch = (k, def = 0) => {
      const tgt = P[k] !== undefined ? P[k] : def;
      const cur = this._poseCur[k] !== undefined ? this._poseCur[k] : tgt;
      const nxt = cur + (tgt - cur) * alpha;
      this._poseCur[k] = nxt;
      return nxt;
    };

    const gMul = 1 - Math.min(1, moving * 1.15); // quiet upper-body gestures cleanly while walking
    const spPitch = ch('spPitch'), spYaw = ch('spYaw'), spRoll = ch('spRoll');
    const hdPitch = ch('hdPitch'), hdRoll = ch('hdRoll');

    // Root pelvic bounce / yaw + subtle hip sway when standing
    const idleHipYaw = (1 - moving) * 0.025 * sw;
    this.setCharRot('root', 0.02 * moving + spPitch * 0.15 * gMul, walkYaw + idleHipYaw + spYaw * 0.25 * gMul, -0.02 * moving * Math.sin((gs?.cyc || 0) * Math.PI * 2) + spRoll * 0.2 * gMul);
    this.setCharRot('pelvis.L', 0, 0, -0.015 * moving * Math.sin((gs?.cyc || 0) * Math.PI * 2));
    this.setCharRot('pelvis.R', 0, 0, +0.015 * moving * Math.sin((gs?.cyc || 0) * Math.PI * 2));

    // Spine counter-twist during walk + breathing + expressive pose lean & head look
    this.setCharRot('spine01', 0.03 * moving + spPitch * 0.35 * gMul, -0.45 * walkYaw + spYaw * 0.3 * gMul, 0.015 * sw * (1 - moving));
    this.setCharRot('spine03', 0.010 * br + 0.02 * moving + spPitch * 0.45 * gMul, -0.35 * walkYaw + 0.025 * sw * (1 - moving) + spYaw * 0.4 * gMul, spRoll * 0.5 * gMul);
    this.setCharRot('spine05', 0.014 * br + 0.015 * talk * Math.sin(t * 2.3) + spPitch * 0.2 * gMul, 0.02 * sw * (1 - moving), -0.012 * sw * (1 - moving));
    this.setCharRot('neck01', 0.015 + hdPitch * 0.4 * gMul, 0.09 * look * (1 - 0.5 * moving), hdRoll * 0.3 * gMul);
    this.setCharRot('head',
      0.03 * Math.sin(t * 0.55 + ph) + talk * 0.045 * Math.sin(t * 3.1) + hdPitch * 0.6 * gMul,
      0.14 * look * (1 - 0.5 * moving) + talk * 0.06 * Math.sin(t * 1.3),
      0.02 * sw * (1 - moving) + hdRoll * 0.7 * gMul
    );
    // Subtle synchronized jaw articulation accompanying mouth-open / jaw-drop morphs
    if (this.faceState?.jaw) {
      this.setCharRot('jaw', 0.055 * this.faceState.jaw, 0, 0);
    }

    // Solve left & right legs via analytical 2-bone IK
    for (const [fKey, side] of [['leg_l', 'L'], ['leg_r', 'R']]) {
      const f = feet ? feet[fKey] : null;
      const z = f ? f.z : 0;
      const fy = f ? f.y : 0;
      const hY = (lT + lS) - drop - fy - 0.008;
      const dSq = Math.min(reachMax * reachMax, Math.max(0.08 * 0.08, z * z + hY * hY));
      const d = Math.sqrt(dSq);
      const cosA = Math.max(-1, Math.min(1, (lT * lT + dSq - lS * lS) / (2 * lT * d)));
      const cosB = Math.max(-1, Math.min(1, (lT * lT + lS * lS - dSq) / (2 * lT * lS)));
      const a = Math.acos(cosA);
      const knee = Math.max(0.03, Math.PI - Math.acos(cosB));
      const fwdAngle = Math.atan2(z, hY);
      const hipX = -(fwdAngle + a);
      const kneeX = knee;

      let ankleX = -(hipX + kneeX);
      let toeX = 0;
      if (f && moving > 0.05) {
        if (f.planted) {
          const pushRatio = Math.max(0, (-z / (half || 0.34)) - 0.35) / 0.65;
          const strikeRatio = Math.max(0, (z / (half || 0.34)) - 0.55) / 0.45;
          toeX = -0.35 * pushRatio * moving;
          ankleX += (0.14 * pushRatio - 0.08 * strikeRatio) * moving;
        } else {
          ankleX = -(hipX + kneeX) * 0.65 + 0.12 * moving;
          toeX = 0.08 * moving;
        }
      }
      const sgn = side === 'L' ? 1 : -1;
      const splayY = (1 - moving) * (side === 'L' ? 0.025 : -0.025);
      this.setCharRot(`upperleg01.${side}`, hipX, splayY, sgn * -0.015);
      this.setCharRot(`lowerleg01.${side}`, kneeX, 0, 0);
      this.setCharRot(`foot.${side}`, ankleX, 0, sgn * 0.01);
      this.setCharRot(`toe.${side}`, toeX, 0, 0);
    }

    // Relaxed A-pose drop baseline + vertical-arm conjugated poses + live phone overlay + talk micro-gestures
    const clear = this.charName === 'aarav' ? 0.19 : (this.charName === 'kabir' ? 0.185 : 0.14);
    const clearR = this.charName === 'aarav' ? 0.22 : clear;
    const dropL = -(this.mhBind.armL - clear);
    const dropR = +(this.mhBind.armR - clearR);
    const dForeL = -(this.mhBind.foreL - clear * 0.72);
    const dForeR = +(this.mhBind.foreR - clearR * 0.72);

    const holdPhone = this.livePhone || poseName === 'phone';
    const PH = MH_POSES.phone;
    const waveOsc = poseName === 'wave' ? Math.sin(t * 6.5) * 0.18 * gMul : 0;
    const talkBeatL = (poseName === 'explain' || poseName === 'story') ? Math.sin(t * 2.6 + ph) * 0.12 : Math.sin(t * 1.9 + ph) * 0.04;
    const talkBeatR = (poseName === 'talk' || poseName === 'explain' || poseName === 'story') ? Math.sin(t * 3.1 + ph + 1) * 0.14 : Math.sin(t * 2.2 + ph) * 0.04;

    const elbowWalkL = -0.22 * Math.max(0, armSwL) - 0.14 * moving;
    const elbowWalkR = -0.22 * Math.max(0, armSwR) - 0.14 * moving;

    // Vertical-arm helper: upperarm = Q_pose * D_drop; child arm/wrist/hand = D_pre^-1 * Q_pose * D_post
    const qVert = (rx, ry, rz) => new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));

    // Left arm in clean dropped-vertical frame (rx < 0 = fwd/up, ry > 0 = inward, rz > 0 = outward)
    this.setCharRot('clavicle.L', 0, -0.08 * armSwL, -0.045 + 0.012 * br + ch('clLZ') * gMul);
    this.setArmRotQ('upperarm01.L', qVert(
      0.04 + 0.025 * sw * (1 - moving) - armSwL + ch('uaLX') * gMul,
      0.04 + ch('uaLY') * gMul,
      0.012 * br + ch('uaLZ') * gMul
    ), dropL, 0);
    this.setArmRotQ('lowerarm01.L', qVert(
      -0.20 + ch('laLX') * gMul + elbowWalkL + talkBeatL * talk * gMul - 0.15 * moving,
      -0.12 + ch('laLY') * gMul,
      ch('laLZ') * gMul
    ), dForeL, -dropL);
    this.setArmRotQ('wrist.L', qVert(ch('wrLX') * gMul, ch('wrLY') * gMul, -0.04 + ch('wrLZ') * gMul), dForeL, -dForeL);
    this.setArmRotQ('hand.L', qVert(0, 0, -0.04), dForeL, -dForeL);
    this.setCharRot('fingers.L', 0, 0, ch('fgL', -0.32));
    this.setCharRot('thumb.L', -0.10, -0.15, -0.18);

    // Right arm (livePhone locks right arm into steady chest-high phone-holding posture even while walking)
    const rMul = holdPhone ? 1 : gMul;
    const pUaRX = holdPhone ? PH.uaRX : ch('uaRX');
    const pUaRY = holdPhone ? PH.uaRY : ch('uaRY');
    const pUaRZ = holdPhone ? PH.uaRZ : ch('uaRZ');
    const pLaRX = holdPhone ? PH.laRX : ch('laRX');
    const pLaRY = holdPhone ? PH.laRY : ch('laRY');
    const pLaRZ = holdPhone ? (PH.laRZ || 0) : ch('laRZ');
    const pWrRX = holdPhone ? (PH.wrRX || 0) : ch('wrRX');
    const pWrRY = holdPhone ? (PH.wrRY || 0) : ch('wrRY');
    const pWrRZ = holdPhone ? (PH.wrRZ || 0) : ch('wrRZ');
    const pFgR = holdPhone ? PH.fgR : ch('fgR', 0.32);

    this.setCharRot('clavicle.R', 0, holdPhone ? 0 : -0.08 * armSwR, +0.045 - 0.012 * br + (holdPhone ? (PH.clRZ || 0) : ch('clRZ') * gMul));
    this.setArmRotQ('upperarm01.R', qVert(
      0.04 - 0.025 * sw * (1 - moving) - (holdPhone ? 0 : armSwR) + pUaRX * rMul,
      -0.04 + pUaRY * rMul + waveOsc * 0.2,
      -0.012 * br + pUaRZ * rMul - waveOsc
    ), dropR, 0);
    this.setArmRotQ('lowerarm01.R', qVert(
      -0.20 + pLaRX * rMul + (holdPhone ? 0 : elbowWalkR + talkBeatR * talk * gMul - 0.15 * moving),
      +0.14 + pLaRY * rMul,
      pLaRZ * rMul + waveOsc * 0.35
    ), dForeR, -dropR);
    this.setArmRotQ('wrist.R', qVert(pWrRX * rMul, pWrRY * rMul, +0.04 + pWrRZ * rMul + waveOsc * 0.4), dForeR, -dForeR);
    this.setArmRotQ('hand.R', qVert(0, 0, +0.05), dForeR, -dForeR);
    this.setCharRot('fingers.R', 0, 0, pFgR);
    this.setCharRot('thumb.R', holdPhone ? -0.22 : -0.10, +0.15, holdPhone ? 0.32 : +0.18);
  }

  poseName(t) {
    const tr = this.track;
    if (!tr || !tr.length) return 'stand';
    let i = 0;
    while (i + 1 < tr.length && tr[i + 1].t <= t) i++;
    return tr[i].pose || 'stand';
  }

  // Continuous multi-viseme lip-sync, blinks/double-blinks, and stressed-syllable brow accents
  updateFace(t) {
    const h = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
    let shut = false;
    const tOff = t + this.phase * 0.4;
    for (let k = Math.floor(tOff / 4) - 1; k <= Math.floor(tOff / 4); k++) {
      const at = k * 4 + h(k) * 2.6;
      if (tOff >= at && tOff < at + 0.12) shut = true;
      if (h(k + 50) < 0.28 && tOff >= at + 0.26 && tOff < at + 0.36) shut = true;
    }
    let open = 0, jaw = 0, depress = 0, purse = 0, retract = 0, brow = 0, wrinkle = 0;
    if (this.speaking(t)) {
      const syl = t * 6.8 + this.phase * 1.3;
      const n = Math.floor(syl), f = syl - n;
      const env = Math.pow(Math.sin(Math.PI * Math.min(1, f * 1.15)), 0.85);
      const vis = h(n);
      if (vis < 0.15) {
        // Bilabial / brief closure
        purse = 0.08 * env;
      } else if (vis < 0.56) {
        // Open AA / AH vowel
        const amp = 0.68 + 0.32 * h(n + 7);
        open = Math.min(1, amp * env);
        jaw = 0.60 * open;
        depress = 0.34 * env;
        retract = 0.08 * env;
      } else if (vis < 0.79) {
        // Rounded OO / OH vowel
        open = 0.34 * env;
        jaw = 0.26 * env;
        purse = (0.58 + 0.24 * h(n + 11)) * env;
      } else {
        // Wide EE / I vowel
        open = 0.28 * env;
        jaw = 0.20 * env;
        retract = (0.56 + 0.22 * h(n + 19)) * env;
      }
      // Stressed syllable eyebrow accent + tiny nostril/cheek warmth
      const stress = h(n + 23) > 0.62 ? env : 0;
      brow = 0.16 + 0.12 * Math.sin(t * 2.1 + this.phase) + 0.28 * stress;
      wrinkle = 0.06 * stress;
    }
    this.faceState = { shut, open, jaw, depress, purse, retract, brow, wrinkle };
  }
}

// All MH_POSES upperarm/lowerarm/wrist keys are in dropped vertical-arm coordinates:
// rx < 0 swings forward/upward; on .L rz > 0 / .R rz < 0 swings outward; laLX/laRX < 0 bends elbow cleanly forward/upward!
const MH_POSES = {
  stand: {
    spPitch: 0, spYaw: 0, spRoll: 0, hdPitch: 0, hdRoll: 0,
    uaLX: 0, uaLY: 0, uaLZ: 0, laLX: 0, laLY: 0, fgL: -0.32,
    uaRX: 0, uaRY: 0, uaRZ: 0, laRX: 0, laRY: 0, fgR: 0.32,
  },
  talk: {
    spPitch: 0.02, spYaw: 0.04, hdPitch: -0.02,
    uaLX: -0.14, uaLY: -0.08, uaLZ: 0.05, laLX: -0.55, laLY: -0.25, fgL: -0.22,
    uaRX: -0.26, uaRY: 0.10, uaRZ: -0.06, laRX: -1.15, laRY: 0.35, wrRY: -0.25, fgR: 0.16,
  },
  explain: {
    spPitch: 0.03,
    clLZ: 0.04, clRZ: -0.04,
    uaLX: -0.32, uaLY: 0.10, uaLZ: 0.12, laLX: -1.15, laLY: -0.50, wrRX: -0.12, fgL: -0.14,
    uaRX: -0.32, uaRY: -0.10, uaRZ: -0.12, laRX: -1.15, laRY: 0.50, wrRX: -0.12, fgR: 0.14,
  },
  story: {
    spPitch: -0.03, spYaw: 0.10, hdPitch: -0.04,
    clRZ: -0.05,
    uaLX: -0.22, uaLY: 0.05, uaLZ: 0.08, laLX: -0.82, laLY: -0.30, fgL: -0.18,
    uaRX: -0.48, uaRY: 0.06, uaRZ: -0.18, laRX: -1.25, laRY: 0.45, wrRY: -0.22, fgR: 0.12,
  },
  wave: {
    spPitch: -0.03, spRoll: -0.04, hdPitch: -0.04, hdRoll: 0.06,
    uaLX: 0.02, uaLZ: 0.04, laLX: -0.10, fgL: -0.30,
    clRZ: -0.22,
    uaRX: -0.22, uaRY: 0.10, uaRZ: -2.45, laRX: -0.55, laRY: 0.25, wrRX: 0.10, fgR: 0.08,
  },
  sip: {
    spPitch: 0.04, hdPitch: 0.07,
    uaLX: -0.06, uaLZ: 0.04, laLX: -0.25, fgL: -0.34,
    uaRX: -0.52, uaRY: 0.56, uaRZ: -0.04, laRX: -1.62, laRY: -0.22, wrRX: -0.15, wrRY: 0.22, fgR: 0.65,
  },
  think: {
    spPitch: 0.05, spYaw: -0.05, hdPitch: 0.04, hdRoll: 0.08,
    uaLX: -0.18, uaLY: -0.36, uaLZ: 0.06, laLX: -1.10, laLY: -0.20, fgL: -0.28,
    uaRX: -0.50, uaRY: 0.52, uaRZ: -0.04, laRX: -1.72, laRY: -0.18, wrRX: -0.10, fgR: 0.52,
  },
  lean: {
    spPitch: -0.08, spRoll: 0.04, hdPitch: 0.06, hdRoll: -0.04,
    uaLX: 0.06, uaLY: 0.04, uaLZ: 0.06, laLX: -0.32, fgL: -0.34,
    uaRX: 0.06, uaRY: -0.04, uaRZ: -0.06, laRX: -0.32, fgR: 0.34,
  },
  phone: {
    spPitch: 0.02, hdPitch: 0.05,
    clRZ: -0.05,
    uaLX: -0.06, uaLZ: 0.04, laLX: -0.18, fgL: -0.32,
    uaRX: -0.52, uaRY: 0.04, uaRZ: -0.12, laRX: -1.28, laRY: 0.42, wrRX: -0.14, wrRY: 0.38, wrRZ: -0.20, fgR: 0.58,
  },
};

// rig: URL of NAME.vox.json (the brain); the 3D body is looked for beside it in ../cast3d/
export async function loadCastPuppet(voxUrl, cast3dDir = null) {
  const doc = await retryAsync(async () => {
    const res = await fetch(voxUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  });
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
