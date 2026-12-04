// Calibrated Head-bone watercolor eye-blink, multi-viseme mouth, and vibe facial accents for Kesarganj villagers.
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

function frIsAnimalRoot(root) {
  if (!root) return false;
  if (root.userData && root.userData.isAnimal !== undefined) return Boolean(root.userData.isAnimal);
  if (root.userData && root.userData.isStylizedCast) return false;
  let animal = false;
  const animalRe = /(cow|bull|calf|dog|puppy|cat|kitten|goat|squirrel|peacock|peafowl|parrot|stork|bird|animalarmature|muzzle|hoof|hooves|horn|horns|beak|snout|wing_l|wing_r|fan_l|fan_r|goat_mat|cat_albedo|lambert2sg|tail_)/i;
  if (typeof root.traverse === 'function') {
    root.traverse((o) => {
      if (animal || !o) return;
      const parts = [o.name || ''];
      if (o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (let i = 0; i < ms.length; i++) {
          if (ms[i] && ms[i].name) parts.push(ms[i].name);
        }
      }
      if (animalRe.test(parts.join(' ').toLowerCase())) animal = true;
    });
  }
  return animal;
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
  let hasExistingBrows = false;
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
        if (/\beyebrows?\b/i.test(matName)) hasExistingBrows = true;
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
            if (maxZ < 0.05 || maxY < -0.02 || minY > 0.16) continue;
            if (Math.min(va.x, vb.x, vc.x) > 0.06 || Math.max(va.x, vb.x, vc.x) < -0.06) continue;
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

  const browZ = sampleFrontSkinZ(0.0, eyeY + 0.018) ?? (Math.max(leftEye.zFront, rightEye.zFront) + 0.008);
  const cheekLZ = sampleFrontSkinZ(0.042, mouthY + 0.022) ?? (mouthZ - 0.008);
  const cheekRZ = sampleFrontSkinZ(-0.042, mouthY + 0.022) ?? (mouthZ - 0.008);

  return {
    headScale: [sx, sy, sz],
    leftEye,
    rightEye,
    eyeY,
    browZ,
    cheekLZ,
    cheekRZ,
    hasExistingBrows,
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
  const creaseCol = new THREE.Color(skinHex).lerp(new THREE.Color(0x523124), 0.26);
  const lashCol = new THREE.Color(0x2d1c15);

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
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
      if (v > 0.86) col = lashCol;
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

// Layered watercolor eye: warm cream sclera, rich umber/hazel iris, dark pupil, catchlight, and kajal lash arc
function frBuildEyeHighlightGeo(rx, ry) {
  const geo = new THREE.BufferGeometry();
  const verts = [];
  const colors = [];
  const indices = [];

  function pushDisc(cx, cy, cz, radX, radY, innerCol, outerCol, segs = 10) {
    const base = verts.length / 3;
    verts.push(cx, cy, cz);
    colors.push(innerCol.r, innerCol.g, innerCol.b);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      verts.push(cx + Math.cos(a) * radX, cy + Math.sin(a) * radY, cz - 0.0002);
      colors.push(outerCol.r, outerCol.g, outerCol.b);
    }
    for (let i = 1; i <= segs; i++) {
      indices.push(base, base + i, base + i + 1);
    }
  }

  // 1. Soft cream sclera oval
  pushDisc(0, 0, -0.0004, rx * 0.88, ry * 0.72, new THREE.Color(0xf7efe2), new THREE.Color(0xe6d8c5), 12);
  // 2. Warm dark umber iris
  pushDisc(0, 0, 0.0, rx * 0.50, ry * 0.54, new THREE.Color(0x4b2e1e), new THREE.Color(0x2c1b12), 12);
  // 3. Deep pupil
  pushDisc(0, 0, 0.0003, rx * 0.24, ry * 0.26, new THREE.Color(0x181210), new THREE.Color(0x1f1714), 8);
  // 4. Crisp cream-white catchlight upper-left
  pushDisc(-rx * 0.16, ry * 0.18, 0.0006, rx * 0.14, ry * 0.14, new THREE.Color(0xfff9ee), new THREE.Color(0xf8edd8), 6);

  // 5. Delicate upper kajal / lash arch
  const lashBase = verts.length / 3;
  const lashCol = new THREE.Color(0x261712);
  const lashSegs = 6;
  for (let i = 0; i <= lashSegs; i++) {
    const t = i / lashSegs;
    const ang = (0.14 + t * 0.72) * Math.PI;
    const lx = Math.cos(ang) * rx * 0.88;
    const ly = Math.sin(ang) * ry * 0.76;
    verts.push(lx, ly, 0.0004);
    colors.push(lashCol.r, lashCol.g, lashCol.b);
    verts.push(lx * 1.04, ly + ry * 0.14, 0.0002);
    colors.push(lashCol.r, lashCol.g, lashCol.b);
  }
  for (let i = 0; i < lashSegs; i++) {
    const a = lashBase + i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  if (typeof geo.computeVertexNormals === 'function') geo.computeVertexNormals();
  return geo;
}

function frBuildEyebrowGeo(rx, browHex, isLeft) {
  const geo = new THREE.BufferGeometry();
  const segs = 6;
  const verts = [];
  const colors = [];
  const indices = [];
  const col = new THREE.Color(browHex);
  const sign = isLeft ? 1 : -1;

  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * 2.0 - 1.0; // -1..1
    const x = t * rx * 1.15;
    const arch = Math.cos(t * Math.PI * 0.5) * 0.0032 - t * sign * 0.0012;
    const thick = 0.0024 * (1.0 - t * t * 0.55);
    const z = -(x * x) * 4.5;
    verts.push(x, arch, z);
    colors.push(col.r, col.g, col.b);
    verts.push(x, arch + thick, z - 0.0002);
    colors.push(col.r * 0.88, col.g * 0.88, col.b * 0.88);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  if (typeof geo.computeVertexNormals === 'function') geo.computeVertexNormals();
  return geo;
}

function frBuildCheekBlushGeo(skinHex) {
  const geo = new THREE.BufferGeometry();
  const segs = 10;
  const centerCol = new THREE.Color(skinHex).lerp(new THREE.Color(0xdc6e58), 0.25);
  const edgeCol = new THREE.Color(skinHex);
  const verts = [0, 0, 0.0005];
  const colors = [centerCol.r, centerCol.g, centerCol.b];
  const indices = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    verts.push(Math.cos(a) * 0.015, Math.sin(a) * 0.010, -0.0006);
    colors.push(edgeCol.r, edgeCol.g, edgeCol.b);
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

function frBuildMouthCavityGeo(halfW, halfH) {
  const geo = new THREE.BufferGeometry();
  const segs = 14;
  const verts = [0, 0, 0.0002];
  const colors = [0.22, 0.07, 0.08];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const x = Math.cos(a) * halfW;
    const y = Math.sin(a) * halfH;
    const z = -(x * x) * 6.5;
    verts.push(x, y, z);
    colors.push(0.36, 0.12, 0.13);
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
  const cols = 8;
  const rows = 2;
  const verts = [];
  const colors = [];
  const indices = [];

  const lipCol = new THREE.Color(skinHex).lerp(new THREE.Color(0xb65446), 0.78);
  const edgeCol = new THREE.Color(skinHex).lerp(new THREE.Color(0x913b31), 0.60);
  const thickness = isUpper ? 0.0030 : 0.0034;

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const t = (u - 0.5) * 2.0;
      const x = t * halfW;
      const taper = Math.max(0.16, 1.0 - t * t * 0.85);
      const smileCurve = t * t * 0.0024;
      const cupidsBow = isUpper ? Math.cos(t * Math.PI * 2.0) * 0.0008 * (1.0 - Math.abs(t)) : 0.0;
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

function frBuildForeheadMarkGeo(kind) {
  const geo = new THREE.BufferGeometry();
  const verts = [];
  const colors = [];
  const indices = [];

  if (kind === 'tilak') {
    const col = new THREE.Color(0xebd088);
    const dotCol = new THREE.Color(0xc82c26);
    const w = 0.0024;
    const h = 0.011;
    verts.push(-w, 0, 0, w, 0, 0, w * 0.8, h, 0, -w * 0.8, h, 0);
    for (let i = 0; i < 4; i++) colors.push(col.r, col.g, col.b);
    indices.push(0, 1, 2, 0, 2, 3);
    // Tiny kumkum dot inside tilak
    const b = 4;
    verts.push(0, h * 0.35, 0.0003);
    colors.push(dotCol.r, dotCol.g, dotCol.b);
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      verts.push(Math.cos(a) * 0.0018, h * 0.35 + Math.sin(a) * 0.0018, 0.0002);
      colors.push(dotCol.r, dotCol.g, dotCol.b);
    }
    for (let i = 1; i <= 6; i++) indices.push(b, b + i, b + i + 1);
  } else {
    // Bindi (kumkum crimson or emerald teal)
    const col = kind === 'bindi_teal' ? new THREE.Color(0x1b7a78) : new THREE.Color(0xc81f26);
    const rim = new THREE.Color(0xf6df8e);
    verts.push(0, 0, 0.0003);
    colors.push(col.r, col.g, col.b);
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      verts.push(Math.cos(a) * 0.0038, Math.sin(a) * 0.0038, 0.0001);
      colors.push(rim.r, rim.g, rim.b);
    }
    for (let i = 1; i <= 10; i++) indices.push(0, i, i + 1);
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  if (typeof geo.computeVertexNormals === 'function') geo.computeVertexNormals();
  return geo;
}

function frBuildMustacheGeo(halfW, style) {
  const geo = new THREE.BufferGeometry();
  const segs = 10;
  const verts = [];
  const colors = [];
  const indices = [];

  const hairHex = style === 'elder' ? 0x7a736b : (style === 'salt_pepper' ? 0x5c544d : 0x2c1f18);
  const col = new THREE.Color(hairHex);
  const w = halfW * 1.32;

  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * 2.0 - 1.0; // -1..1
    const absT = Math.abs(t);
    const x = t * w;
    const arch = -absT * 0.0042 + (style === 'elder' && absT > 0.72 ? (absT - 0.72) * 0.012 : 0.0);
    const thick = (style === 'elder' ? 0.0062 : 0.0048) * (0.45 + 0.55 * (1.0 - absT * 0.7));
    const z = -(x * x) * 5.2;
    verts.push(x, arch, z);
    colors.push(col.r * 0.92, col.g * 0.92, col.b * 0.92);
    verts.push(x, arch + thick, z + 0.0008);
    colors.push(col.r, col.g, col.b);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  if (typeof geo.computeVertexNormals === 'function') geo.computeVertexNormals();
  return geo;
}

function frBuildSpectaclesGroup(metrics, mat) {
  const gGroup = new THREE.Group();
  gGroup.name = 'face-gold-spectacles';
  const zLens = Math.max(metrics.leftEye.zFront, metrics.rightEye.zFront) + 0.0065;
  const goldCol = new THREE.Color(0xdca944);

  function colorize(g) {
    const pos = g.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      cols[i * 3] = goldCol.r;
      cols[i * 3 + 1] = goldCol.g;
      cols[i * 3 + 2] = goldCol.b;
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    return g;
  }

  if (typeof THREE.TorusGeometry === 'function') {
    for (const eye of [metrics.leftEye, metrics.rightEye]) {
      const rim = new THREE.Mesh(colorize(new THREE.TorusGeometry(0.0175, 0.0016, 6, 16)), mat);
      rim.position.set(eye.x, eye.y, zLens);
      rim.userData.noNormalInk = true;
      gGroup.add(rim);
    }
    // Nose bridge arch
    const bridge = new THREE.Mesh(colorize(new THREE.TorusGeometry(0.011, 0.0014, 5, 10, Math.PI)), mat);
    bridge.position.set(0, metrics.eyeY + 0.001, zLens + 0.001);
    bridge.userData.noNormalInk = true;
    gGroup.add(bridge);
  }
  if (typeof THREE.CylinderGeometry === 'function') {
    for (const side of [-1, 1]) {
      const armGeo = new THREE.CylinderGeometry(0.0012, 0.0012, 0.095, 5);
      if (typeof armGeo.rotateX === 'function') armGeo.rotateX(Math.PI / 2);
      const arm = new THREE.Mesh(colorize(armGeo), mat);
      arm.position.set(side * 0.068, metrics.eyeY + 0.003, zLens - 0.048);
      arm.rotation.y = side * 0.24;
      arm.userData.noNormalInk = true;
      gGroup.add(arm);
    }
  }
  return gGroup;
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

  function applyPose(rig, blink01, mouthOpen01, visemeWave, visemeShape = 0) {
    const b = frClamp(blink01, 0, 1);
    const m = frClamp(mouthOpen01, 0, 1);
    rig.currentBlink = b;
    rig.currentMouthOpen = m;

    const upperRot = -0.82 + b * 0.90;
    const lowerRot = 0.58 - b * 0.62;
    rig.upperLidL.rotation.x = upperRot;
    rig.upperLidR.rotation.x = upperRot;
    rig.lowerLidL.rotation.x = lowerRot;
    rig.lowerLidR.rotation.x = lowerRot;

    const eyeShineVis = b < 0.72;
    rig.eyeShineL.visible = eyeShineVis;
    rig.eyeShineR.visible = eyeShineVis;

    if (rig.browL && rig.browR) {
      const browLift = m * 0.0018;
      rig.browL.position.y = rig.browBaseY + browLift;
      rig.browR.position.y = rig.browBaseY + browLift;
      rig.browL.rotation.z = m * 0.04;
      rig.browR.rotation.z = -m * 0.04;
    }

    // Multi-viseme mouth aperture: closed smile / ah / oh / eh
    const ohFactor = Math.max(0, visemeShape);
    const ehFactor = Math.max(0, -visemeShape);
    const widthScale = (0.86 + 0.22 * visemeWave * m + (1.0 - m) * 0.14) * (1.0 - ohFactor * 0.22 + ehFactor * 0.16);
    const heightScale = Math.max(0.05, m * (1.0 + ohFactor * 0.18 - ehFactor * 0.16));

    rig.mouthGroup.position.y = rig.mouthBaseY - m * 0.0014;
    rig.mouthCavity.visible = m > 0.04;
    rig.mouthCavity.scale.set(widthScale, heightScale, 1.0);
    rig.mouthTeeth.visible = m > 0.28;
    rig.mouthTeeth.position.y = 0.0012 + m * 0.0012;
    rig.upperLip.position.y = m * 0.0018;
    rig.upperLip.scale.set(widthScale, 1.0, 1.0);
    rig.lowerLip.position.y = -m * 0.0068 * (1.0 + ohFactor * 0.12);
    rig.lowerLip.scale.set(widthScale, 1.0, 1.0);
  }

  function attach(root, attachOpts = {}) {
    if (!root) return null;
    if (!root.userData) root.userData = {};
    if (root.userData.isAnimal || frIsAnimalRoot(root)) {
      root.userData.isAnimal = true;
      return null;
    }
    if (root.userData.__faceRigAttached) {
      return root.userData.__faceRigHandle || null;
    }

    const headBone = frFindHeadBone(root);
    if (!headBone) return null;

    if (typeof root.updateMatrixWorld === 'function') root.updateMatrixWorld(true);
    if (typeof root.traverse === 'function') {
      root.traverse((o) => {
        if (o && o.isSkinnedMesh && o.skeleton && typeof o.skeleton.update === 'function') {
          o.skeleton.update();
        }
      });
    }
    if (typeof root.updateMatrixWorld === 'function') root.updateMatrixWorld(true);

    const metrics = frCalibrateHeadMetrics(root, headBone);
    const seed = attachOpts.roleSeed !== undefined ? Number(attachOpts.roleSeed) || rigs.length + 1 : rigs.length + 1;
    const rng = frMakeRng(seed * 97 + 13);

    const vibe = attachOpts.vibe || root.userData.charVibe || null;
    const vibeId = (vibe && vibe.id) || root.userData.vibeId || attachOpts.vibeId || `villager_${seed}`;
    const vibeName = (vibe && vibe.name) || root.userData.vibeName || attachOpts.vibeName || 'Kesarganj Villager';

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

    const upperLidL = new THREE.Mesh(frBuildCurvedEyelidGeo(le.rx * 1.12, le.ry * 1.14, eyeRzL, metrics.skinHex, true), sharedMat);
    const lowerLidL = new THREE.Mesh(frBuildCurvedEyelidGeo(le.rx * 1.10, le.ry * 1.10, eyeRzL, metrics.skinHex, false), sharedMat);
    const upperLidR = new THREE.Mesh(frBuildCurvedEyelidGeo(re.rx * 1.12, re.ry * 1.14, eyeRzR, metrics.skinHex, true), sharedMat);
    const lowerLidR = new THREE.Mesh(frBuildCurvedEyelidGeo(re.rx * 1.10, re.ry * 1.10, eyeRzR, metrics.skinHex, false), sharedMat);

    const eyeShineL = new THREE.Mesh(frBuildEyeHighlightGeo(le.rx, le.ry), sharedMat);
    const eyeShineR = new THREE.Mesh(frBuildEyeHighlightGeo(re.rx, re.ry), sharedMat);
    eyeShineL.position.set(0, 0, eyeRzL - 0.0005);
    eyeShineR.position.set(0, 0, eyeRzR - 0.0005);

    const browColor = vibe && vibe.silverHair ? 0x6f6860 : 0x2c1e16;
    const browBaseY = metrics.eyeY + Math.max(le.ry, re.ry) * 1.28;
    let browL = null;
    let browR = null;
    if (!metrics.hasExistingBrows) {
      browL = new THREE.Mesh(frBuildEyebrowGeo(le.rx, browColor, true), sharedMat);
      browR = new THREE.Mesh(frBuildEyebrowGeo(re.rx, browColor, false), sharedMat);
      browL.position.set(le.x, browBaseY, le.zFront + 0.0018);
      browR.position.set(re.x, browBaseY, le.zFront + 0.0018);
      faceRigGroup.add(browL, browR);
    }

    // Subtle soft cheek blush
    const blushGeo = frBuildCheekBlushGeo(metrics.skinHex);
    const blushL = new THREE.Mesh(blushGeo, sharedMat);
    const blushR = new THREE.Mesh(blushGeo, sharedMat);
    blushL.position.set(le.x + 0.004, metrics.mouth.y + 0.025, metrics.cheekLZ + 0.0012);
    blushR.position.set(re.x - 0.004, metrics.mouth.y + 0.025, metrics.cheekRZ + 0.0012);
    blushL.rotation.y = 0.42;
    blushR.rotation.y = -0.42;

    for (const m of [upperLidL, lowerLidL, upperLidR, lowerLidR, eyeShineL, eyeShineR, browL, browR, blushL, blushR]) {
      if (!m) continue;
      m.castShadow = false;
      m.receiveShadow = false;
      m.userData.noNormalInk = true;
    }

    eyePivotL.add(eyeShineL, upperLidL, lowerLidL);
    eyePivotR.add(eyeShineR, upperLidR, lowerLidR);
    faceRigGroup.add(eyePivotL, eyePivotR, blushL, blushR);

    // Mouth assembly flush on calibrated lower-face plane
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

    // Vibe-driven facial accents (bindi / tilak / mustache / gold spectacles)
    const accentKind = attachOpts.faceAccent || (vibe && vibe.faceAccent) || 'none';
    if (accentKind && accentKind !== 'none') {
      const markMesh = new THREE.Mesh(frBuildForeheadMarkGeo(accentKind), sharedMat);
      markMesh.name = `face-${accentKind}`;
      markMesh.position.set(0, metrics.eyeY + (accentKind === 'tilak' ? 0.018 : 0.015), metrics.browZ + 0.0022);
      markMesh.userData.noNormalInk = true;
      faceRigGroup.add(markMesh);
    }

    const mustacheKind = attachOpts.mustache || (vibe && vibe.mustache) || 'none';
    if (mustacheKind && mustacheKind !== 'none') {
      const musMesh = new THREE.Mesh(frBuildMustacheGeo(halfW, mustacheKind), sharedMat);
      musMesh.name = `face-mustache-${mustacheKind}`;
      musMesh.position.set(mouthSpec.x, mouthSpec.y + 0.0072, mouthSpec.z + 0.0032);
      musMesh.rotation.x = mouthSpec.pitch;
      musMesh.userData.noNormalInk = true;
      faceRigGroup.add(musMesh);
    }

    if (attachOpts.spectacles || (vibe && vibe.spectacles)) {
      faceRigGroup.add(frBuildSpectaclesGroup(metrics, sharedMat));
    }

    headBone.add(faceRigGroup);

    const rig = {
      root,
      headBone,
      faceRigGroup,
      vibeId,
      vibeName,
      upperLidL,
      lowerLidL,
      upperLidR,
      lowerLidR,
      eyeShineL,
      eyeShineR,
      browL,
      browR,
      browBaseY,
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

    applyPose(rig, overrideState.active ? overrideState.blink01 : 0.0, overrideState.active ? overrideState.mouthOpen01 : 0.0, 0.5, 0);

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
        if (dx * dx + dy * dy > 3600) continue; // > 60m cull
      }

      visCount++;

      if (overrideState.active) {
        applyPose(rig, overrideState.blink01, overrideState.mouthOpen01, 0.65, 0.2);
        continue;
      }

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

      let mouthOpen = 0.0;
      let visemeWave = 0.5;
      let visemeShape = 0.0;
      if (rig.isTalking) {
        const phraseCycle = (t * 0.16 + rig.talkPhase * 0.2) % 1.0;
        if (phraseCycle < 0.64) {
          const s1 = Math.sin(t * rig.talkSpeed + rig.talkPhase);
          const s2 = Math.cos(t * (rig.talkSpeed * 1.63) + rig.talkPhase * 1.4);
          const raw = Math.max(0.0, s1 * 0.55 + s2 * 0.45);
          mouthOpen = frClamp(raw * 0.92, 0.0, 0.95);
          visemeWave = 0.5 + 0.5 * Math.sin(t * (rig.talkSpeed * 0.72) + rig.talkPhase);
          visemeShape = Math.sin(t * 3.1 + rig.talkPhase);
        } else {
          mouthOpen = 0.02;
        }
      }

      applyPose(rig, blink, mouthOpen, visemeWave, visemeShape);
    }

    stats.visibleCount = visCount;
  }

  function forceExpression(blink01 = 0, mouthOpen01 = 0) {
    overrideState.active = true;
    overrideState.blink01 = frClamp(Number(blink01) || 0, 0, 1);
    overrideState.mouthOpen01 = frClamp(Number(mouthOpen01) || 0, 0, 1);
    for (let i = 0; i < rigs.length; i++) {
      applyPose(rigs[i], overrideState.blink01, overrideState.mouthOpen01, 0.65, 0.2);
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
      actors: rigs.map((r) => ({
        name: r.root?.name || r.headBone?.name || 'villager',
        vibeId: r.vibeId,
        vibeName: r.vibeName,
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
