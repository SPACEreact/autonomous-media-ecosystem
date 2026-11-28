// 2D cut-out puppet rig living inside the 3D town.
// A rig JSON (from tools/slice_rig.py) lists parts cut from one keyed atlas,
// each with a pivot (inside the part) and a joint (inside its parent).
// The puppet is a billboard: it turns around Y to face the camera and stands
// on the ground with a contact shadow, so it obeys the town's physics.
import * as THREE from 'three';
import { toonRamp } from './textures.js';

const D = Math.PI / 180;

// Pose library: degrees per joint. Positive = counter-clockwise as seen by the camera.
// Arms: viewer-left arm swings out with negative angles, viewer-right with positive.
export const POSES = {
  stand:   { torso: 0, head: 0, upper_arm_l: -4, upper_arm_r: 4, forearm_l: -10, forearm_r: 10, leg_l: 0, leg_r: 0 },
  talk:    { torso: 1, head: -3, upper_arm_l: -16, upper_arm_r: 14, forearm_l: -48, forearm_r: 24, leg_l: 0, leg_r: 0 },
  explain: { torso: -1, head: 4, upper_arm_l: -12, upper_arm_r: 32, forearm_l: -22, forearm_r: 72, leg_l: 0, leg_r: 0 },
  story:   { torso: 2, head: -5, upper_arm_l: -26, upper_arm_r: 26, forearm_l: -34, forearm_r: 32, leg_l: -2, leg_r: 2 },
  sip:     { torso: 0, head: 5, upper_arm_l: -6, upper_arm_r: 24, forearm_l: -8, forearm_r: 122, leg_l: 0, leg_r: 0 },
  wave:    { torso: 0, head: -4, upper_arm_l: -5, upper_arm_r: 138, forearm_l: -8, forearm_r: 18, leg_l: 0, leg_r: 0 },
};

const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => k * k * (3 - 2 * k);

export class Puppet {
  constructor(rig, texture) {
    this.rig = rig;
    this.root = new THREE.Group();        // world placement, billboard yaw
    this.body = new THREE.Group();        // px -> meters scale
    const s = 1 / rig.px_per_m;
    this.body.scale.set(s, s, s);
    this.root.add(this.body);
    this.joints = {};
    texture.magFilter = THREE.NearestFilter; texture.minFilter = THREE.NearestFilter;
    texture.colorSpace = THREE.SRGBColorSpace;
    const [AW, AH] = rig.atlas_size;
    this.material = new THREE.MeshToonMaterial({
      map: texture,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      gradientMap: toonRamp(),
      emissive: '#3a2214',
      emissiveIntensity: 0.28,
    });
    this.material.color.set('#ffffff');
    const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: texture, alphaTest: 0.5 });

    const order = Object.keys(rig.parts).sort((a, b) => (rig.parts[a].parent ? 1 : 0) - (rig.parts[b].parent ? 1 : 0));
    const built = new Set();
    while (built.size < order.length) for (const name of order) {
      const p = rig.parts[name];
      if (built.has(name) || (p.parent && !built.has(p.parent))) continue;
      const [x, y, w, h] = p.rect;
      const geo = new THREE.PlaneGeometry(w, h);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, (x + uv.getX(i) * w) / AW, 1 - (y + (1 - uv.getY(i)) * h) / AH);
      }
      const mesh = new THREE.Mesh(geo, this.material);
      mesh.customDepthMaterial = depthMat; mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.renderOrder = p.z;
      mesh.position.set(w / 2 - p.pivot[0], -(h / 2 - p.pivot[1]), p.z * 0.35);
      const joint = new THREE.Group();
      joint.add(mesh);
      if (p.parent) {
        const pp = rig.parts[p.parent];
        joint.position.set(p.joint[0] - pp.pivot[0], -(p.joint[1] - pp.pivot[1]), 0);
        this.joints[p.parent].add(joint);
      } else {
        joint.position.set(0, rig.root_height_px, 0);
        this.body.add(joint);
      }
      this.joints[name] = joint; built.add(name);
    }
    if (this.joints.head) this.joints.head.scale.setScalar(0.88);
    // contact shadow under the feet
    const blob = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20),
      new THREE.MeshBasicMaterial({ color: '#2a160a', transparent: true, opacity: 0.45, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.012; blob.scale.set(1, 0.45, 1);
    this.root.add(blob);
    this.track = [{ t: 0, pose: 'stand' }];
    this.tint = new THREE.Color('#ffffff');
  }

  // Blend poses along a track of {t, pose}, with a 0.45 s crossfade.
  poseAt(t) {
    const tr = this.track;
    let i = 0; while (i + 1 < tr.length && tr[i + 1].t <= t) i++;
    const cur = POSES[tr[i].pose] || POSES.stand;
    const prev = i > 0 ? (POSES[tr[i - 1].pose] || POSES.stand) : cur;
    const k = smooth(Math.min(1, (t - tr[i].t) / 0.45));
    const out = {};
    for (const j in POSES.stand) out[j] = lerp(prev[j] ?? 0, cur[j] ?? 0, k);
    return { pose: out, name: tr[i].pose };
  }

  update(t, camera) {
    const { pose, name } = this.poseAt(t);
    // life: breathing, idle sway, talking gesture beats
    const breathe = Math.sin(t * 2 * Math.PI / 3.6);
    const talking = name === 'talk' || name === 'explain' || name === 'story';
    const beat = talking ? Math.sin(t * 5.1) * 0.5 + Math.sin(t * 3.3 + 1) * 0.5 : 0;
    const add = {
      torso: breathe * 0.8, head: Math.sin(t * 1.3) * 1.5 + beat * 3,
      upper_arm_l: breathe * -1.2 + beat * -6, upper_arm_r: breathe * 1.2 + beat * 5,
      forearm_l: beat * -10, forearm_r: beat * 8,
    };
    for (const j in this.joints) this.joints[j].rotation.z = ((pose[j] ?? 0) + (add[j] ?? 0)) * D;
    this.joints.torso.scale.y = 1 + breathe * 0.006;
    // billboard: yaw only, so feet stay planted on the ground plane
    const dx = camera.position.x - this.root.position.x, dz = camera.position.z - this.root.position.z;
    this.root.rotation.y = Math.atan2(dx, dz);
    this.material.color.copy(this.tint);
  }
}

export async function loadPuppet(rigUrl) {
  const rig = await (await fetch(rigUrl)).json();
  const base = rigUrl.slice(0, rigUrl.lastIndexOf('/') + 1);
  const tex = await new THREE.TextureLoader().loadAsync(base + rig.atlas);
  return new Puppet(rig, tex);
}
