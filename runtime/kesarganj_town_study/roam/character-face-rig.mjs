// Calibrated Head-bone watercolor eye-blink & mouth-movement face rig for Kesarganj villagers.
// Plain script module (no ES module syntax, no external URLs/fetches, no closing script tags).

function frClamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function frMakeRng(seed) {
  let s = ((seed | 0) ^ 0x85ebca6b) >>> 0;
  if (!s) s = 246813579;
  return function next() {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function frFindHeadBone(root) {
  if (!root || typeof root.traverse !== 'function') return null;
  let headBone = null;
  let fallbackGroup = null;
  root.traverse((o) => {
    if (!o) return;
    const nm = o.name || '';
    if (o.isBone && /head/i.test(nm) && !/(end|top|tip)/i.test(nm) && !headBone) {
      headBone = o;
    } else if (!fallbackGroup && !o.isMesh && /head/i.test(nm)) {
      fallbackGroup = o;
    }
  });
  return headBone || fallbackGroup;
}

function frCalibrateHeadMetrics(root, headBone) {
  const headScale = new THREE.Vector3(1, 1, 1);
  if (typeof headBone.getWorldScale === 'function') {
    headBone.getWorldScale(headScale);
  }
  const sx = Math.abs(headScale.x) > 1e-4 ? Math.abs(headScale.x) : 1.0;
  const sy = Math.abs(headScale.y) > 1e-4 ? Math.abs(headScale.y) : 1.0;
  const sz = Math.abs(headScale.z) > 1e-4 ? Math.abs(headScale.z) : 1.0;

  const invHead = new THREE.Matrix4();
  if (headBone.matrixWorld) {
    invHead.copy(headBone.matrixWorld).invert();
  }

  const eyePtsL = [];
  const eyePtsR = [];
  const skinTris = [];
  const fallbackFrontTris = [];
  let skinHex = 0xba9874;
  let foundSkinColor = false;
  const v = new THREE.Vector3();
  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();

  function toHeadMetric(mesh, vi, out) {
    if (mesh.isSkinnedMesh && typeof mesh.getVertexPosition === 'function' && mesh.skeleton && mesh.skeleton.boneMatrices) {
      mesh.getVertexPosition(vi, out);
    } else {
      const pos = mesh.geometry.attributes.position;
      if (typeof pos.getX === 'function') {
        out.set(pos.getX(vi), pos.getY(vi), pos.getZ(vi));
      } else {
        out.set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]);
      }
    }
    if (mesh.matrixWorld) out.applyMatrix4(mesh.matrixWorld);
    out.applyMatrix4(invHead);
    out.x *= sx;
    out.y *= sy;
    out.z *= sz;
    return out;
  }

  if (typeof root.traverse === 'function') {
    root.traverse((o) => {
      if (!o || !o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      const geom = o.geometry;
      const pos = geom.attributes.position;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const groups = (geom.groups && geom.groups.length)
        ? geom.groups
        : [{ start: 0, count: geom.index ? geom.index.count : pos.count, materialIndex: 0 }];

      for (let gIdx = 0; gIdx < groups.length; gIdx++) {
        const grp = groups[gIdx];
        const mat = mats[grp.materialIndex || 0];
        const matName = ((mat && mat.name) || o.name || '').toLowerCase();
        const isEye = /(eye|cornea|iris)/i.test(matName) && !/brow/.test(matName);
        const isSkin = /(skin|face)/i.test(matName);

        if (isSkin && !foundSkinColor && mat && mat.color && typeof mat.color.getHex === 'function') {
          skinHex = mat.color.getHex();
          foundSkinColor = true;
        }
        const collectFallback = !isEye && !isSkin && (/head/i.test(o.name || '') || !matName);
        if (!isEye && !isSkin && !collectFallback) continue;

        const idx = geom.index;
        const end = grp.start + grp.count;
        if (isEye) {
          const step = end - grp.start > 1500 ? 2 : 1;
          for (let k = grp.start; k < end; k += step) {
            const vi = idx ? (typeof idx.getX === 'function' ? idx.getX(k) : idx.array[k]) : k;
            toHeadMetric(o, vi, v);
            if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)) continue;
            if (v.y >= 0.02 && v.y <= 0.16 && v.z >= 0.05 && Math.abs(v.x) >= 0.012 && Math.abs(v.x) <= 0.075) {
              if (v.x >= 0) eyePtsL.push([v.x, v.y, v.z]);
              else eyePtsR.push([v.x, v.y, v.z]);
            }
          }
        } else {
          const targetTris = isSkin ? skinTris : fallbackFrontTris;
          for (let k = grp.start; k + 2 < end; k += 3) {
            const i0 = idx ? (typeof idx.getX === 'function' ? idx.getX(k) : idx.array[k]) : k;
            const i1 = idx ? (typeof idx.getX === 'function' ? idx.getX(k + 1) : idx.array[k + 1]) : (k + 1);
            const i2 = idx ? (typeof idx.getX === 'function' ? idx.getX(k + 2) : idx.array[k + 2]) : (k + 2);
            toHeadMetric(o, i0, va);
            toHeadMetric(o, i1, vb);
            toHeadMetric(o, i2, vc);
            const maxZ = Math.max(va.z, vb.z, vc.z);
            const maxY = Math.max(va.y, vb.y, vc.y);
            const minY = Math.min(va.y, vb.y, vc.y);
            if (maxZ < 0.05 || maxY < -0.02 || minY > 0.15) continue;
            if (Math.min(va.x, vb.x, vc.x) > 0.04 || Math.max(va.x, vb.x, vc.x) < -0.04) continue;
            targetTris.push([va.x, va.y, va.z, vb.x, vb.y, vb.z, vc.x, vc.y, vc.z]);
          }
        }
      }
    });
  }

  function sampleFrontSkinZ(qx, qy) {
    const tris = skinTris.length ? skinTris : fallbackFrontTris;
    let bestZ = -Infinity;
    for (let i = 0; i < tris.length; i++) {
      const t = tris[i];
      const ax = t[0], ay = t[1], az = t[2];
      const bx = t[3], by = t[4], bz = t[5];
      const cx = t[6], cy = t[7], cz = t[8];
      const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(den) < 1e-8) continue;
      const u = ((by - cy) * (qx - cx) + (cx - bx) * (qy - cy)) / den;
      const w1 = ((cy - ay) * (qx - cx) + (ax - cx) * (qy - cy)) / den;
      const w2 = 1.0 - u - w1;
      if (u >= -0.02 && w1 >= -0.02 && w2 >= -0.02) {
        const z = u * az + w1 * bz + w2 * cz;
        if (z > bestZ) bestZ = z;
      }
    }
    return bestZ > -Infinity ? bestZ : null;
  }

  function summarize(pts) {
    if (!pts.length) return null;
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    const sum = [0, 0, 0];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      for (let a = 0; a < 3; a++) {
        if (p[a] < min[a]) min[a] = p[a];
        if (p[a] > max[a]) max[a] = p[a];
        sum[a] += p[a];
      }
    }
    return {
      center: [sum[0] / pts.length, sum[1] / pts.length, sum[2] / pts.length],
      min,
      max,
    };
  }

  const le = summarize(eyePtsL);
  const re = summarize(eyePtsR);

  const leftEye = le
    ? {
        x: le.center[0],
        y: le.center[1],
        zCenter: le.center[2],
        zFront: le.max[2],
        rx: frClamp((le.max[0] - le.min[0]) * 0.54, 0.011, 0.019),
        ry: frClamp((le.max[1] - le.min[1]) * 0.54, 0.010, 0.018),
      }
    : { x: 0.040, y: 0.085, zCenter: 0.104, zFront: 0.118, rx: 0.014, ry: 0.013 };

  const rightEye = re
    ? {
        x: re.center[0],
        y: re.center[1],
        zCenter: re.center[2],
        zFront: re.max[2],
        rx: frClamp((re.max[0] - re.min[0]) * 0.54, 0.011, 0.019),
        ry: frClamp((re.max[1] - re.min[1]) * 0.54, 0.010, 0.018),
      }
    : { x: -0.039, y: 0.085, zCenter: 0.104, zFront: 0.118, rx: 0.014, ry: 0.013 };

  const eyeY = (leftEye.y + rightEye.y) * 0.5;
  const mouthY = eyeY - 0.057;
  const sampledCenterZ = sampleFrontSkinZ(0.0, mouthY);
  const sampledLeftZ = sampleFrontSkinZ(0.010, mouthY);
  const sampledRightZ = sampleFrontSkinZ(-0.010, mouthY);
  const mouthZ = sampledCenterZ !== null
    ? Math.max(sampledCenterZ, sampledLeftZ ?? sampledCenterZ, sampledRightZ ?? sampledCenterZ)
    : (Math.max(leftEye.zFront, rightEye.zFront) + 0.012);

  const upperZ = sampleFrontSkinZ(0.0, mouthY + 0.005);
  const lowerZ = sampleFrontSkinZ(0.0, mouthY - 0.005);
  const mouthPitch = (upperZ !== null && lowerZ !== null)
    ? frClamp(Math.atan2(upperZ - lowerZ, 0.010) * 0.65, -0.15, 0.38)
    : 0.10;

  return {
    headScale: [sx, sy, sz],
    leftEye,
    rightEye,
    mouth: {
      x: (leftEye.x + rightEye.x) * 0.5,
      y: mouthY,
      z: mouthZ,
      pitch: mouthPitch,
      width: frClamp(Math.abs(leftEye.x - rightEye.x) * 0.36, 0.022, 0.032),
    },
    skinHex,
  };
}

function frBuildCurvedEyelidGeo(rx, ry, rz, skinHex, isUpper) {
  const geo = new THREE.BufferGeometry();
  const cols = 8;
  const rows = 4;
  const verts = [];
  const colors = [];
  const indices = [];

  const skinCol = new THREE.Color(skinHex);
  const creaseCol = new THREE.Color(skinHex).lerp(new THREE.Color(0x523124), 0.24);
  const lashCol = new THREE.Color(0x3a241b);

  // Build spherical shell cap centered at (0,0,0), facing +Z
  for (let r = 0; r <= rows; r++) {
    const v = r / rows; // 0 at outer brow/cheek anchor, 1 at lash edge
    const phi = isUpper ? (Math.PI * 0.48) * (1.0 - v) : -(Math.PI * 0.38) * (1.0 - v);
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const theta = (u - 0.5) * Math.PI * 1.12;
      const cosPhi = Math.cos(phi);
      const vx = Math.sin(theta) * cosPhi * rx;
      const vy = Math.sin(phi) * ry;
      const vz = Math.cos(theta) * cosPhi * rz;
      verts.push(vx, vy, vz);

      let col = skinCol;
      if (v > 0.88) col = lashCol;
      else if (v < 0.24) col = creaseCol;
      colors.push(col.r, col.g, col.b);
    }
  }

  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const d = a + stride;
      const e = d + 1;
      if (isUpper) indices.push(a, d, b, b, d, e);
      else indices.push(a, b, d, b, e, d);
    }
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  if (typeof geo.computeVertexNormals === 'function') geo.computeVertexNormals();
  return geo;
}

function frBuildEyeHighlightGeo(rx, ry) {
  const geo = new THREE.BufferGeometry();
  const segs = 10;
  const verts = [0, 0, 0];
  const colors = [];
  const indices = [];

  const irisCol = new THREE.Color(0x281c16);
  const rimCol = new THREE.Color(0x463024);
  colors.push(irisCol.r, irisCol.g, irisCol.b);

  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    verts.push(Math.cos(a) * rx * 0.44, Math.sin(a) * ry * 0.48, -0.0004);
    colors.push(rimCol.r, rimCol.g, rimCol.b);
  }
  for (let i = 1; i <= segs; i++) {
    indices.push(0, i, i + 1);
  }

  // Tiny warm watercolor catchlight offset upper-left
  const cx = -rx * 0.16;
  const cy = ry * 0.18;
  const cr = rx * 0.14;
  const baseIdx = verts.length / 3;
  verts.push(cx, cy, 0.0005);
  colors.push(1.0, 0.96, 0.88);
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    verts.push(cx + Math.cos(a) * cr, cy + Math.sin(a) * cr, 0.0004);
    colors.push(1.0, 0.95, 0.84);
  }
  for (let i = 1; i <= 6; i++) {
    indices.push(baseIdx, baseIdx + i, baseIdx + i + 1);
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  if (typeof geo.computeVertexNormals === 'function') geo.computeVertexNormals();
  return geo;
}

function frBuildMouthCavityGeo(halfW, halfH) {
  const geo = new THREE.BufferGeometry();
  const segs = 12;
  const verts = [0, 0, 0.0002];
  const colors = [0.22, 0.07, 0.08];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const x = Math.cos(a) * halfW;
    const y = Math.sin(a) * halfH;
    const z = -(x * x) * 6.5;
    verts.push(x, y, z);
    colors.push(0.34, 0.12, 0.13);
  }
  for (let i = 1; i <= segs; i++) {
    indices.push(0, i, i + 1);
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  if (typeof geo.computeVertexNormals === 'function') geo.computeVertexNormals();
  return geo;
}

function frBuildLipGeo(halfW, skinHex, isUpper) {
  const geo = new THREE.BufferGeometry();
  const cols = 6;
  const rows = 2;
  const verts = [];
  const colors = [];
  const indices = [];

  const lipCol = new THREE.Color(skinHex).lerp(new THREE.Color(0xb25444), 0.74);
  const edgeCol = new THREE.Color(skinHex).lerp(new THREE.Color(0x913c32), 0.56);
  const thickness = isUpper ? 0.0028 : 0.0032;

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const t = (u - 0.5) * 2.0; // -1..1
      const x = t * halfW;
      const taper = Math.max(0.18, 1.0 - t * t * 0.85);
      const smileCurve = t * t * 0.0022;
      const cupidsBow = isUpper ? Math.cos(t * Math.PI * 2.0) * 0.0007 * (1.0 - Math.abs(t)) : 0.0;
      const yBase = isUpper
        ? (v * thickness * taper + smileCurve + cupidsBow)
        : (-v * thickness * taper + smileCurve);
      const z = -(x * x) * 6.0 + (1.0 - v) * 0.0008;
      verts.push(x, yBase, z);

      const col = v > 0.5 ? edgeCol : lipCol;
      colors.push(col.r, col.g, col.b);
    }
  }

  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const d = a + stride;
      const e = d + 1;
      if (isUpper) indices.push(a, d, b, b, d, e);
      else indices.push(a, b, d, b, e, d);
    }
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  if (typeof geo.computeVertexNormals === 'function') geo.computeVertexNormals();
  return geo;
}

function frBuildTeethStripGeo(halfW) {
  const geo = new THREE.BufferGeometry();
  const w = halfW * 0.68;
  const h = 0.0026;
  const verts = [
    -w, 0, -0.0002,
     w, 0, -0.0002,
     w, -h, -0.0003,
    -w, -h, -0.0003,
  ];
  const colors = [
    0.96, 0.93, 0.86,
    0.96, 0.93, 0.86,
    0.90, 0.86, 0.78,
    0.90, 0.86, 0.78,
  ];
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex([0, 2, 1, 0, 3, 2]);
  if (typeof geo.computeVertexNormals === 'function') geo.computeVertexNormals();
  return geo;
}

function createCharacterFaceRigSystem(opts = {}) {
  if (typeof THREE === 'undefined') {
    return {
      attach: () => null,
      update: () => {},
      forceExpression: () => {},
      clearOverride: () => {},
      getState: () => ({ attachedCount: 0, visibleCount: 0, override: { active: false, blink01: 0, mouthOpen01: 0 }, actors: [] }),
      stats: { attachedCount: 0, visibleCount: 0 },
    };
  }

  const sharedMat = typeof createWatercolorMaterial === 'function' && opts.useWatercolor !== false
    ? createWatercolorMaterial({
        role: 'character',
        paperMap: opts.paperMap || null,
        tint: 0xffffff,
        vertexColors: true,
        doubleSide: true,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        sunDirUniform: opts.sunDirUniform,
        skyTopUniform: opts.skyTopUniform,
        skyHorizonUniform: opts.skyHorizonUniform,
        timeUniform: opts.timeUniform,
        nightUniform: opts.nightUniform,
        shadowTintUniform: opts.shadowTintUniform,
        warmLiftUniform: opts.warmLiftUniform,
      })
    : new THREE.MeshLambertMaterial({
        color: 0xffffff,
        vertexColors: true,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
  if (!sharedMat.userData) sharedMat.userData = {};
  sharedMat.userData.noNormalInk = true;
  if (typeof createWatercolorMaterial === 'function' && opts.useWatercolor !== false) {
    sharedMat.userData.kpStyled = true;
  }

  const rigs = [];
  const overrideState = {
    active: false,
    blink01: 0.0,
    mouthOpen01: 0.0,
  };
  const stats = {
    attachedCount: 0,
    visibleCount: 0,
  };
  const tmpPos = new THREE.Vector3();

  function applyPose(rig, blink01, mouthOpen01, visemeWave) {
    const b = frClamp(blink01, 0, 1);
    const m = frClamp(mouthOpen01, 0, 1);
    rig.currentBlink = b;
    rig.currentMouthOpen = m;

    // Eyelids pivot around eye sphere center
    const upperRot = -0.82 + b * 0.90; // -0.82 (open, tucked up) -> +0.08 (closed)
    const lowerRot = 0.58 - b * 0.62;  // +0.58 (open, tucked down) -> -0.04 (closed)
    rig.upperLidL.rotation.x = upperRot;
    rig.upperLidR.rotation.x = upperRot;
    rig.lowerLidL.rotation.x = lowerRot;
    rig.lowerLidR.rotation.x = lowerRot;

    const eyeShineVis = b < 0.72;
    rig.eyeShineL.visible = eyeShineVis;
    rig.eyeShineR.visible = eyeShineVis;

    // Mouth & lip articulation
    const widthScale = 0.86 + 0.24 * visemeWave * m + (1.0 - m) * 0.14;
    rig.mouthGroup.position.y = rig.mouthBaseY - m * 0.0014;
    rig.mouthCavity.visible = m > 0.04;
    rig.mouthCavity.scale.set(widthScale, Math.max(0.05, m), 1.0);
    rig.mouthTeeth.visible = m > 0.28;
    rig.mouthTeeth.position.y = 0.0012 + m * 0.0012;
    rig.upperLip.position.y = m * 0.0018;
    rig.upperLip.scale.set(widthScale, 1.0, 1.0);
    rig.lowerLip.position.y = -m * 0.0068;
    rig.lowerLip.scale.set(widthScale, 1.0, 1.0);
  }

  function attach(root, attachOpts = {}) {
    if (!root) return null;
    if (!root.userData) root.userData = {};
    if (root.userData.__faceRigAttached) {
      return root.userData.__faceRigHandle || null;
    }

    const headBone = frFindHeadBone(root);
    if (!headBone) return null;

    if (typeof root.updateMatrixWorld === 'function') {
      root.updateMatrixWorld(true);
    }
    if (typeof root.traverse === 'function') {
      root.traverse((o) => {
        if (o && o.isSkinnedMesh && o.skeleton && typeof o.skeleton.update === 'function') {
          o.skeleton.update();
        }
      });
    }
    if (typeof root.updateMatrixWorld === 'function') {
      root.updateMatrixWorld(true);
    }

    const metrics = frCalibrateHeadMetrics(root, headBone);
    const seed = attachOpts.roleSeed !== undefined ? Number(attachOpts.roleSeed) || rigs.length + 1 : rigs.length + 1;
    const rng = frMakeRng(seed * 97 + 13);

    const faceRigGroup = new THREE.Group();
    faceRigGroup.name = 'character-face-rig';
    faceRigGroup.userData.noNormalInk = true;
    faceRigGroup.scale.set(
      1.0 / metrics.headScale[0],
      1.0 / metrics.headScale[1],
      1.0 / metrics.headScale[2]
    );

    const le = metrics.leftEye;
    const re = metrics.rightEye;
    const eyeRzL = Math.max(0.011, le.zFront - le.zCenter + 0.0022);
    const eyeRzR = Math.max(0.011, re.zFront - re.zCenter + 0.0022);

    const eyePivotL = new THREE.Group();
    eyePivotL.name = 'face-eye-L';
    eyePivotL.position.set(le.x, le.y, le.zCenter);
    const eyePivotR = new THREE.Group();
    eyePivotR.name = 'face-eye-R';
    eyePivotR.position.set(re.x, re.y, re.zCenter);

    const upperGeoL = frBuildCurvedEyelidGeo(le.rx * 1.12, le.ry * 1.14, eyeRzL, metrics.skinHex, true);
    const lowerGeoL = frBuildCurvedEyelidGeo(le.rx * 1.10, le.ry * 1.10, eyeRzL, metrics.skinHex, false);
    const upperGeoR = frBuildCurvedEyelidGeo(re.rx * 1.12, re.ry * 1.14, eyeRzR, metrics.skinHex, true);
    const lowerGeoR = frBuildCurvedEyelidGeo(re.rx * 1.10, re.ry * 1.10, eyeRzR, metrics.skinHex, false);

    const upperLidL = new THREE.Mesh(upperGeoL, sharedMat);
    const lowerLidL = new THREE.Mesh(lowerGeoL, sharedMat);
    const upperLidR = new THREE.Mesh(upperGeoR, sharedMat);
    const lowerLidR = new THREE.Mesh(lowerGeoR, sharedMat);

    const shineGeoL = frBuildEyeHighlightGeo(le.rx, le.ry);
    const shineGeoR = frBuildEyeHighlightGeo(re.rx, re.ry);
    const eyeShineL = new THREE.Mesh(shineGeoL, sharedMat);
    const eyeShineR = new THREE.Mesh(shineGeoR, sharedMat);
    eyeShineL.position.set(0, 0, eyeRzL - 0.0006);
    eyeShineR.position.set(0, 0, eyeRzR - 0.0006);

    for (const m of [upperLidL, lowerLidL, upperLidR, lowerLidR, eyeShineL, eyeShineR]) {
      m.castShadow = false;
      m.receiveShadow = false;
      m.userData.noNormalInk = true;
    }

    eyePivotL.add(eyeShineL, upperLidL, lowerLidL);
    eyePivotR.add(eyeShineR, upperLidR, lowerLidR);
    faceRigGroup.add(eyePivotL, eyePivotR);

    // Mouth group seated flush against calibrated mouth surface
    const mouthSpec = metrics.mouth;
    const halfW = mouthSpec.width * 0.5;
    const mouthGroup = new THREE.Group();
    mouthGroup.name = 'face-mouth';
    mouthGroup.position.set(mouthSpec.x, mouthSpec.y, mouthSpec.z + 0.0020);
    mouthGroup.rotation.x = mouthSpec.pitch;

    const mouthCavity = new THREE.Mesh(frBuildMouthCavityGeo(halfW * 0.88, 0.0058), sharedMat);
    const mouthTeeth = new THREE.Mesh(frBuildTeethStripGeo(halfW), sharedMat);
    const upperLip = new THREE.Mesh(frBuildLipGeo(halfW, metrics.skinHex, true), sharedMat);
    const lowerLip = new THREE.Mesh(frBuildLipGeo(halfW * 0.96, metrics.skinHex, false), sharedMat);
    upperLip.position.z = 0.0007;
    lowerLip.position.z = 0.0006;

    for (const m of [mouthCavity, mouthTeeth, upperLip, lowerLip]) {
      m.castShadow = false;
      m.receiveShadow = false;
      m.userData.noNormalInk = true;
    }

    mouthGroup.add(mouthCavity, mouthTeeth, upperLip, lowerLip);
    faceRigGroup.add(mouthGroup);

    headBone.add(faceRigGroup);

    const rig = {
      root,
      headBone,
      faceRigGroup,
      upperLidL,
      lowerLidL,
      upperLidR,
      lowerLidR,
      eyeShineL,
      eyeShineR,
      mouthGroup,
      mouthCavity,
      mouthTeeth,
      upperLip,
      lowerLip,
      mouthBaseY: mouthSpec.y,
      metrics,
      isTalking: attachOpts.mode === 'talk' || rng() < 0.65,
      blinkPeriod: 2.4 + rng() * 3.0,
      blinkTimer: rng() * 2.5,
      doubleBlinkPending: false,
      talkPhase: rng() * Math.PI * 2,
      talkSpeed: 5.5 + rng() * 3.0,
      currentBlink: 0,
      currentMouthOpen: 0,
    };

    applyPose(rig, overrideState.active ? overrideState.blink01 : 0.0, overrideState.active ? overrideState.mouthOpen01 : 0.0, 0.5);

    rigs.push(rig);
    stats.attachedCount = rigs.length;
    root.userData.__faceRigAttached = true;
    root.userData.__faceRigHandle = rig;
    return rig;
  }

  function update(time = 0, dt = 1 / 60, eye = null) {
    const stepDt = Number.isFinite(dt) && dt > 0 ? Math.min(0.15, dt) : 1 / 60;
    const t = Number.isFinite(time) ? time : 0;
    let visCount = 0;

    for (let i = 0; i < rigs.length; i++) {
      const rig = rigs[i];
      const root = rig.root;
      if (!root || !root.visible || !root.parent) continue;

      if (!overrideState.active && eye && root.position) {
        if (root.parent && root.parent.isScene) {
          tmpPos.set(root.position.x || 0, root.position.y || 0, root.position.z || 0);
        } else if (typeof root.getWorldPosition === 'function') {
          root.getWorldPosition(tmpPos);
        } else {
          tmpPos.set(root.position.x || 0, root.position.y || 0, root.position.z || 0);
        }
        const dx = tmpPos.x - (eye[0] || 0);
        const dy = tmpPos.y - (eye[1] || 0);
        if (dx * dx + dy * dy > 2025) continue; // > 45m distance cull
      }

      visCount++;

      if (overrideState.active) {
        applyPose(rig, overrideState.blink01, overrideState.mouthOpen01, 0.65);
        continue;
      }

      // Natural blink state machine (0.07s close, 0.11s open, 2.4-5.4s cadence)
      rig.blinkTimer += stepDt;
      let blink = 0.0;
      const blinkTotal = 0.18;
      if (rig.blinkTimer >= rig.blinkPeriod) {
        const bT = rig.blinkTimer - rig.blinkPeriod;
        if (bT < 0.07) {
          blink = bT / 0.07;
        } else if (bT < blinkTotal) {
          blink = 1.0 - (bT - 0.07) / 0.11;
        } else {
          if (!rig.doubleBlinkPending && ((i + Math.floor(t)) % 5 === 0)) {
            rig.doubleBlinkPending = true;
            rig.blinkTimer = rig.blinkPeriod - 0.12;
          } else {
            rig.doubleBlinkPending = false;
            rig.blinkTimer = 0.0;
          }
        }
      }

      // Conversational speech cadence (phrases & pauses)
      let mouthOpen = 0.0;
      let visemeWave = 0.5;
      if (rig.isTalking) {
        const phraseCycle = (t * 0.16 + rig.talkPhase * 0.2) % 1.0;
        if (phraseCycle < 0.64) {
          const s1 = Math.sin(t * rig.talkSpeed + rig.talkPhase);
          const s2 = Math.cos(t * (rig.talkSpeed * 1.63) + rig.talkPhase * 1.4);
          const raw = Math.max(0.0, s1 * 0.55 + s2 * 0.45);
          mouthOpen = frClamp(raw * 0.92, 0.0, 0.95);
          visemeWave = 0.5 + 0.5 * Math.sin(t * (rig.talkSpeed * 0.72) + rig.talkPhase);
        } else {
          mouthOpen = 0.02;
        }
      }

      applyPose(rig, blink, mouthOpen, visemeWave);
    }

    stats.visibleCount = visCount;
  }

  function forceExpression(blink01 = 0, mouthOpen01 = 0) {
    overrideState.active = true;
    overrideState.blink01 = frClamp(Number(blink01) || 0, 0, 1);
    overrideState.mouthOpen01 = frClamp(Number(mouthOpen01) || 0, 0, 1);
    for (let i = 0; i < rigs.length; i++) {
      applyPose(rigs[i], overrideState.blink01, overrideState.mouthOpen01, 0.65);
    }
    return getState();
  }

  function clearOverride() {
    overrideState.active = false;
    overrideState.blink01 = 0.0;
    overrideState.mouthOpen01 = 0.0;
    return getState();
  }

  function getState() {
    return {
      attachedCount: stats.attachedCount,
      visibleCount: stats.visibleCount,
      override: { ...overrideState },
      actors: rigs.slice(0, 12).map((r) => ({
        name: r.root?.name || r.headBone?.name || 'villager',
        blink: +r.currentBlink.toFixed(3),
        mouthOpen: +r.currentMouthOpen.toFixed(3),
        eyeL: r.metrics.leftEye.y.toFixed(4),
        mouthY: r.metrics.mouth.y.toFixed(4),
      })),
    };
  }

  const api = {
    attach,
    update,
    forceExpression,
    clearOverride,
    getState,
    stats,
  };

  if (typeof window !== 'undefined') {
    window.__kesarganjFaceRig = { getState, forceExpression, clearOverride };
  } else if (typeof globalThis !== 'undefined') {
    globalThis.__kesarganjFaceRig = { getState, forceExpression, clearOverride };
  }

  return api;
}
