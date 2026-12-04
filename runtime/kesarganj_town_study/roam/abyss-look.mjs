// Kesarganj Abyssal Garden Prototype (?look=abyss)
// Plain script module (no import/export statements, no external fetches, no closing script tags).
// Adapts two techniques from Abyssal Garden (https://github.com/Noniv/abyssal-garden) to Z-up WebGL2:
//   1. Pre-baked 3D skylight, openness & directional occlusion volume (tVol)
//   2. 4-octave triplanar procedural detail & normal-bump shader (W_DETAIL + tri)
//
// Adapted from Abyssal Garden
// Copyright (c) 2026 Maksymilian Dendura
// Licensed under the MIT License (https://opensource.org/licenses/MIT):
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.

function createAbyssLook(renderer, scene, sunDirVec) {
  // 1. GPU-baked 512x512 tileable procedural detail texture (RG = normal slope, B = height, A = mottle)
  //    Adapted from Abyssal Garden W_DETAIL (shaders.js:98-131).
  function bakeDetailTexture() {
    const SIZE = 512;
    const rt = new THREE.WebGLRenderTarget(SIZE, SIZE, {
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: true,
    });
    const bakeMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { uSize: { value: SIZE } },
      vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform float uSize;
        float h31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }
        vec3 h33(vec3 p) {
          p = fract(p * vec3(0.1031, 0.1030, 0.0973));
          p += dot(p, p.yxz + 33.33);
          return fract((p.xxy + p.yxx) * p.zyx);
        }
        float ss(float a, float b, float x) {
          float t = clamp((x - a) / (b - a), 0.0, 1.0);
          return t * t * (3.0 - 2.0 * t);
        }
        float hp(vec2 p, float per) { return h31(vec3(p - per * floor(p / per), per)); }
        float tn(vec2 p, float per) {
          vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hp(i, per), hp(i + vec2(1.0, 0.0), per), u.x),
            mix(hp(i + vec2(0.0, 1.0), per), hp(i + vec2(1.0, 1.0), per), u.x),
            u.y
          );
        }
        float tf(vec2 uv, float per, int n) {
          float a = 0.5, s = 0.0, pr = per;
          for (int i = 0; i < 8; i++) {
            if (i >= n) break;
            s += a * tn(uv * pr + float(i) * 7.3, pr);
            pr *= 2.0;
            a *= 0.5;
          }
          return s / max(1.0 - 2.0 * a, 0.001);
        }
        vec3 tw(vec2 p, float per) {
          vec2 i = floor(p), f = fract(p);
          vec2 d = vec2(9.0);
          float id = 0.0;
          for (int x = -1; x <= 1; x++) {
            for (int y = -1; y <= 1; y++) {
              vec2 o = vec2(float(x), float(y));
              vec2 c = i + o;
              vec2 cw = c - per * floor(c / per);
              vec3 hh = h33(vec3(cw, per));
              vec2 r = o + hh.xy - f;
              float l = dot(r, r);
              if (l < d.x) { d.y = d.x; d.x = l; id = hh.z; }
              else if (l < d.y) { d.y = l; }
            }
          }
          return vec3(sqrt(d), id);
        }
        float H(vec2 uv) {
          vec2 wq = uv + 0.11 * (vec2(tf(uv, 3.0, 4), tf(uv + 0.5, 3.0, 4)) - 0.5);
          float f = tf(wq, 3.0, 8);
          float r1 = 1.0 - abs(tf(wq + 1.7, 5.0, 6) * 2.0 - 1.0);
          float cr = min(abs(tf(wq + 4.1, 4.0, 5) * 2.0 - 1.0) * 7.0, 1.0);
          float cr2 = min(abs(tf(wq.yx + 2.3, 9.0, 4) * 2.0 - 1.0) * 9.0, 1.0);
          vec3 pt = tw(wq * 29.0, 29.0);
          float pit = (1.0 - ss(0.0, 0.34, pt.x)) * step(0.62, pt.z);
          return f * 0.50 + r1 * r1 * 0.24 + cr * cr2 * 0.26 - pit * 0.07;
        }
        void main() {
          vec2 uv = gl_FragCoord.xy / uSize;
          float e = 1.0 / uSize;
          float h = H(uv);
          float gx = H(uv + vec2(e, 0.0)) - H(uv - vec2(e, 0.0));
          float gy = H(uv + vec2(0.0, e)) - H(uv - vec2(0.0, e));
          vec2 s = clamp(vec2(gx, gy) * uSize * 0.5 * 0.075, vec2(-1.0), vec2(1.0));
          gl_FragColor = vec4(-s * 0.5 + 0.5, h, tf(uv + 3.7, 3.0, 5));
        }
      `,
    });
    const bakeScene = new THREE.Scene();
    const bakeQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bakeMat);
    bakeQuad.frustumCulled = false;
    bakeScene.add(bakeQuad);
    const bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const prevRT = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    const prevTone = renderer.toneMapping;
    renderer.autoClear = true;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(bakeScene, bakeCam);
    renderer.setRenderTarget(prevRT);
    renderer.autoClear = prevAutoClear;
    renderer.toneMapping = prevTone;

    bakeQuad.geometry.dispose();
    bakeMat.dispose();
    return rt;
  }

  // 2. Load-time 3D skylight, openness & directional occlusion volume (tVol, Z-up)
  //    Adapted from Abyssal Garden world.js:342-357.
  const VOL_MIN = new THREE.Vector3(-32, -32, -6);
  const VOL_MAX = new THREE.Vector3(176, 240, 30);
  const VOL_SIZE = new THREE.Vector3().subVectors(VOL_MAX, VOL_MIN);
  const VOL_INV_SIZE = new THREE.Vector3(1 / VOL_SIZE.x, 1 / VOL_SIZE.y, 1 / VOL_SIZE.z);
  const NX = 192, NY = 240, NZ = 36;

  function bakeVolume3D() {
    const N = NX * NY * NZ;
    let solid = new Uint8Array(N);
    let canopy = new Float32Array(N);
    const dx = VOL_SIZE.x / NX, dy = VOL_SIZE.y / NY, dz = VOL_SIZE.z / NZ;
    const invDx = 1 / dx, invDy = 1 / dy, invDz = 1 / dz;
    const strideY = NX, strideZ = NX * NY;

    const stampBox = (x0, y0, z0, x1, y1, z1) => {
      const ix0 = Math.max(0, Math.floor((x0 - VOL_MIN.x) * invDx));
      const ix1 = Math.min(NX - 1, Math.floor((x1 - VOL_MIN.x) * invDx));
      const iy0 = Math.max(0, Math.floor((y0 - VOL_MIN.y) * invDy));
      const iy1 = Math.min(NY - 1, Math.floor((y1 - VOL_MIN.y) * invDy));
      const iz0 = Math.max(0, Math.floor((z0 - VOL_MIN.z) * invDz));
      const iz1 = Math.min(NZ - 1, Math.floor((z1 - VOL_MIN.z) * invDz));
      for (let z = iz0; z <= iz1; z++) {
        const oz = z * strideZ;
        for (let y = iy0; y <= iy1; y++) {
          const oy = oz + y * strideY;
          for (let x = ix0; x <= ix1; x++) solid[oy + x] = 1;
        }
      }
    };

    const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
    const matW = new THREE.Matrix4();
    const SOLID_NAME_RE = /^paper-static-(plaster|roof|stone|prop|ground|road)|windmill-view-farmhouse|turnoff-windmill/;

    scene.updateMatrixWorld(true);
    scene.traverse((obj) => {
      if (!obj || !obj.isMesh || obj.isSkinnedMesh || !obj.geometry) return;
      const nm = obj.name || '';
      const parentNm = obj.parent?.name || '';

      // Tree canopies: soft absorber spheres from aCrown attribute
      if (nm === 'paper-tree-canopies' && obj.isInstancedMesh) {
        const crownAttr = obj.geometry.getAttribute('aCrown');
        if (crownAttr) {
          const seen = new Set();
          const count = obj.count || crownAttr.count;
          for (let i = 0; i < count; i++) {
            const cx = crownAttr.getX(i), cy = crownAttr.getY(i), cz = crownAttr.getZ(i), cr = crownAttr.getW(i);
            const key = `${Math.round(cx * 2)},${Math.round(cy * 2)},${Math.round(cz * 2)}`;
            if (seen.has(key)) continue;
            seen.add(key);
            va.set(cx, cy, cz).applyMatrix4(obj.matrixWorld);
            const r = Math.max(1.0, cr * 0.88);
            const r2 = r * r;
            const ix0 = Math.max(0, Math.floor((va.x - r - VOL_MIN.x) * invDx));
            const ix1 = Math.min(NX - 1, Math.floor((va.x + r - VOL_MIN.x) * invDx));
            const iy0 = Math.max(0, Math.floor((va.y - r - VOL_MIN.y) * invDy));
            const iy1 = Math.min(NY - 1, Math.floor((va.y + r - VOL_MIN.y) * invDy));
            const iz0 = Math.max(0, Math.floor((va.z - r * 0.72 - VOL_MIN.z) * invDz));
            const iz1 = Math.min(NZ - 1, Math.floor((va.z + r * 0.85 - VOL_MIN.z) * invDz));
            for (let z = iz0; z <= iz1; z++) {
              const pz = VOL_MIN.z + (z + 0.5) * dz - va.z;
              const oz = z * strideZ;
              for (let y = iy0; y <= iy1; y++) {
                const py = VOL_MIN.y + (y + 0.5) * dy - va.y;
                const oy = oz + y * strideY;
                for (let x = ix0; x <= ix1; x++) {
                  const px = VOL_MIN.x + (x + 0.5) * dx - va.x;
                  const d2 = px * px + py * py + (pz * 1.15) * (pz * 1.15);
                  if (d2 < r2) {
                    const dens = Math.max(0, 1 - d2 / r2);
                    const idx = oy + x;
                    if (dens > canopy[idx]) canopy[idx] = dens;
                  }
                }
              }
            }
          }
        }
        return;
      }

      if (!SOLID_NAME_RE.test(nm) && !SOLID_NAME_RE.test(parentNm)) return;

      const pos = obj.geometry.attributes.position;
      if (!pos) return;
      const idxAttr = obj.geometry.index;
      const triCount = idxAttr ? idxAttr.count : pos.count;
      const isGround = /^paper-static-(ground|road)/.test(nm);
      const pad = isGround ? 0.15 : 0.42;
      matW.copy(obj.matrixWorld);

      for (let t = 0; t + 2 < triCount; t += 3) {
        const ia = idxAttr ? idxAttr.getX(t) : t;
        const ib = idxAttr ? idxAttr.getX(t + 1) : t + 1;
        const ic = idxAttr ? idxAttr.getX(t + 2) : t + 2;
        va.fromBufferAttribute(pos, ia).applyMatrix4(matW);
        vb.fromBufferAttribute(pos, ib).applyMatrix4(matW);
        vc.fromBufferAttribute(pos, ic).applyMatrix4(matW);

        const minX = Math.min(va.x, vb.x, vc.x) - pad, maxX = Math.max(va.x, vb.x, vc.x) + pad;
        const minY = Math.min(va.y, vb.y, vc.y) - pad, maxY = Math.max(va.y, vb.y, vc.y) + pad;
        const minZ = Math.min(va.z, vb.z, vc.z), maxZ = Math.max(va.z, vb.z, vc.z);
        if (maxX < VOL_MIN.x || minX > VOL_MAX.x || maxY < VOL_MIN.y || minY > VOL_MAX.y || maxZ < VOL_MIN.z || minZ > VOL_MAX.z) continue;

        const ix0 = Math.max(0, Math.floor((minX - VOL_MIN.x) * invDx));
        const ix1 = Math.min(NX - 1, Math.floor((maxX - VOL_MIN.x) * invDx));
        const iy0 = Math.max(0, Math.floor((minY - VOL_MIN.y) * invDy));
        const iy1 = Math.min(NY - 1, Math.floor((maxY - VOL_MIN.y) * invDy));

        if ((ix1 - ix0 + 1) * (iy1 - iy0 + 1) <= 9) {
          const iz0 = Math.max(0, Math.floor((minZ - VOL_MIN.z) * invDz) - (isGround ? 1 : 0));
          const iz1 = Math.min(NZ - 1, Math.floor((maxZ - VOL_MIN.z) * invDz));
          for (let z = iz0; z <= iz1; z++) {
            const oz = z * strideZ;
            for (let y = iy0; y <= iy1; y++) {
              const oy = oz + y * strideY;
              for (let x = ix0; x <= ix1; x++) solid[oy + x] = 1;
            }
          }
        } else {
          // Exact 2D barycentric Z interpolation for larger ground/roof/bridge triangles
          const denom = (vb.y - vc.y) * (va.x - vc.x) + (vc.x - vb.x) * (va.y - vc.y);
          if (Math.abs(denom) < 1e-6) {
            stampBox(minX, minY, minZ, maxX, maxY, maxZ);
            continue;
          }
          const invDenom = 1 / denom;
          for (let y = iy0; y <= iy1; y++) {
            const py = VOL_MIN.y + (y + 0.5) * dy;
            for (let x = ix0; x <= ix1; x++) {
              const px = VOL_MIN.x + (x + 0.5) * dx;
              const l1 = ((vb.y - vc.y) * (px - vc.x) + (vc.x - vb.x) * (py - vc.y)) * invDenom;
              const l2 = ((vc.y - va.y) * (px - vc.x) + (va.x - vc.x) * (py - vc.y)) * invDenom;
              const l3 = 1 - l1 - l2;
              if (l1 >= -0.12 && l2 >= -0.12 && l3 >= -0.12) {
                const pz = l1 * va.z + l2 * vb.z + l3 * vc.z;
                const iz = Math.floor((pz - VOL_MIN.z) * invDz);
                if (iz >= 0 && iz < NZ) solid[iz * strideZ + y * strideY + x] = 1;
                if (isGround && iz - 1 >= 0 && iz - 1 < NZ) solid[(iz - 1) * strideZ + y * strideY + x] = 1;
              }
            }
          }
        }
      }
    });

    // Openness (R): 2-pass separable [1, 2, 1]/4 3D blur of free space
    let openA = new Float32Array(N);
    let openB = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      openA[i] = solid[i] ? 0.0 : Math.max(0.25, 1.0 - canopy[i] * 0.25);
    }
    for (let pass = 0; pass < 2; pass++) {
      // Blur X
      for (let z = 0; z < NZ; z++) {
        const oz = z * strideZ;
        for (let y = 0; y < NY; y++) {
          const oy = oz + y * strideY;
          for (let x = 0; x < NX; x++) {
            const xl = x > 0 ? x - 1 : 0, xr = x < NX - 1 ? x + 1 : NX - 1;
            openB[oy + x] = (openA[oy + xl] + 2 * openA[oy + x] + openA[oy + xr]) * 0.25;
          }
        }
      }
      // Blur Y
      for (let z = 0; z < NZ; z++) {
        const oz = z * strideZ;
        for (let y = 0; y < NY; y++) {
          const yl = y > 0 ? y - 1 : 0, yr = y < NY - 1 ? y + 1 : NY - 1;
          const oy = oz + y * strideY, oyl = oz + yl * strideY, oyr = oz + yr * strideY;
          for (let x = 0; x < NX; x++) {
            openA[oy + x] = (openB[oyl + x] + 2 * openB[oy + x] + openB[oyr + x]) * 0.25;
          }
        }
      }
      // Blur Z
      for (let z = 0; z < NZ; z++) {
        const zl = z > 0 ? z - 1 : 0, zr = z < NZ - 1 ? z + 1 : NZ - 1;
        const oz = z * strideZ, ozl = zl * strideZ, ozr = zr * strideZ;
        for (let i = 0; i < strideZ; i++) {
          openB[oz + i] = (openA[ozl + i] + 2 * openA[oz + i] + openA[ozr + i]) * 0.25;
        }
      }
      const sw = openA; openA = openB; openB = sw;
    }

    // Top-down skylight sweep (G) + angled sun visibility sweep (B)
    const volBytes = new Uint8Array(N * 4);
    const sliceXY = NX * NY;
    let skyPrev = new Float32Array(sliceXY).fill(1.0);
    let skyNext = new Float32Array(sliceXY);
    let skyTmp = new Float32Array(sliceXY);

    let sunPrev = new Float32Array(sliceXY).fill(1.0);
    let sunNext = new Float32Array(sliceXY);
    let sunTmp = new Float32Array(sliceXY);

    const sx = sunDirVec ? sunDirVec.x : 0.54;
    const sy = sunDirVec ? sunDirVec.y : -0.80;
    const sz = Math.max(0.32, sunDirVec ? sunDirVec.z : 0.28);
    const stepX = (sx / sz) * (dz / dx);
    const stepY = (sy / sz) * (dz / dy);

    for (let z = NZ - 1; z >= 0; z--) {
      const oz = z * strideZ;

      // Separable [1, 2, 1]/4 XY blur for skylight
      for (let y = 0; y < NY; y++) {
        const row = y * NX;
        for (let x = 0; x < NX; x++) {
          const i = row + x;
          skyTmp[i] = (skyPrev[x > 0 ? i - 1 : i] + 2 * skyPrev[i] + skyPrev[x < NX - 1 ? i + 1 : i]) * 0.25;
        }
      }
      // Shifted + softened sampling for directional sun rays
      for (let y = 0; y < NY; y++) {
        const row = y * NX;
        const fy = Math.max(0, Math.min(NY - 1.001, y + stepY));
        const y0 = Math.floor(fy), y1 = Math.min(NY - 1, y0 + 1), ty = fy - y0;
        for (let x = 0; x < NX; x++) {
          const fx = Math.max(0, Math.min(NX - 1.001, x + stepX));
          const x0 = Math.floor(fx), x1 = Math.min(NX - 1, x0 + 1), tx = fx - x0;
          const s00 = sunPrev[y0 * NX + x0], s10 = sunPrev[y0 * NX + x1];
          const s01 = sunPrev[y1 * NX + x0], s11 = sunPrev[y1 * NX + x1];
          sunTmp[row + x] = (s00 * (1 - tx) + s10 * tx) * (1 - ty) + (s01 * (1 - tx) + s11 * tx) * ty;
        }
      }

      for (let y = 0; y < NY; y++) {
        const row = y * NX;
        const rowL = (y > 0 ? y - 1 : 0) * NX;
        const rowR = (y < NY - 1 ? y + 1 : NY - 1) * NX;
        for (let x = 0; x < NX; x++) {
          const i = row + x;
          const bSky = (skyTmp[rowL + x] + 2 * skyTmp[i] + skyTmp[rowR + x]) * 0.25;
          const bSun = (sunTmp[rowL + x] + 6 * sunTmp[i] + sunTmp[rowR + x]) * 0.125;
          const o = oz + i;
          const isSol = solid[o] > 0;
          const can = canopy[o];
          skyNext[i] = bSky * (isSol ? 0.10 : 1.0) * (1.0 - Math.min(0.45, can * 0.40));
          sunNext[i] = bSun * (isSol ? 0.06 : 1.0) * (1.0 - Math.min(0.62, can * 0.56));

          const p4 = o * 4;
          volBytes[p4] = Math.max(0, Math.min(255, Math.round(openA[o] * 255)));
          volBytes[p4 + 1] = Math.max(0, Math.min(255, Math.round(bSky * 255)));
          volBytes[p4 + 2] = Math.max(0, Math.min(255, Math.round(bSun * 255)));
          volBytes[p4 + 3] = 255;
        }
      }
      let t = skyPrev; skyPrev = skyNext; skyNext = t;
      t = sunPrev; sunPrev = sunNext; sunNext = t;
    }

    // Shed temporary CPU bake arrays
    solid = null; canopy = null; openA = null; openB = null;
    skyPrev = null; skyNext = null; skyTmp = null;
    sunPrev = null; sunNext = null; sunTmp = null;

    const tex3D = new THREE.Data3DTexture(volBytes, NX, NY, NZ);
    tex3D.format = THREE.RGBAFormat;
    tex3D.type = THREE.UnsignedByteType;
    tex3D.minFilter = THREE.LinearFilter;
    tex3D.magFilter = THREE.LinearFilter;
    tex3D.wrapS = THREE.ClampToEdgeWrapping;
    tex3D.wrapT = THREE.ClampToEdgeWrapping;
    tex3D.wrapR = THREE.ClampToEdgeWrapping;
    tex3D.generateMipmaps = false;
    tex3D.unpackAlignment = 1;
    tex3D.needsUpdate = true;
    return tex3D;
  }

  const detailRT = renderer.capabilities.isWebGL2 ? bakeDetailTexture() : null;
  const volTex = renderer.capabilities.isWebGL2 && typeof THREE.Data3DTexture === 'function' ? bakeVolume3D() : null;

  const uniforms = {
    uAbyssOn: { value: 1.0 },
    uAbyssDetail: { value: detailRT ? detailRT.texture : null },
    uAbyssVol: { value: volTex },
    uAbyssVolMin: { value: VOL_MIN },
    uAbyssVolInvSize: { value: VOL_INV_SIZE },
    uAbyssShadowCol: { value: new THREE.Color(0x555686) }, // Style guide Pillar 2: cool slate-violet
  };

  function getRoleFlags(role) {
    const triplanar =
      role === 'ground' || role === 'road' || role === 'ridge' ||
      role === 'plaster' || role === 'stone' || role === 'roof' || role === 'bark';
    const bump =
      role === 'stone' ? 0.58 :
      role === 'bark' ? 0.62 :
      role === 'roof' ? 0.44 :
      role === 'road' ? 0.42 :
      role === 'ground' || role === 'ridge' ? 0.34 :
      role === 'plaster' ? 0.28 : 0.0;
    const scale =
      role === 'plaster' ? 0.85 :
      role === 'roof' ? 1.15 :
      role === 'bark' ? 1.25 :
      role === 'stone' ? 0.95 : 0.72;
    const texAmt =
      role === 'plaster' ? 0.16 :
      role === 'roof' ? 0.22 :
      role === 'stone' ? 0.28 :
      role === 'road' ? 0.22 :
      role === 'ground' || role === 'ridge' ? 0.18 :
      role === 'bark' ? 0.24 : 0.0;
    return { triplanar, bump, scale, texAmt };
  }

  function injectShader(shader, role, lit) {
    Object.assign(shader.uniforms, uniforms);
    const cfg = getRoleFlags(role);

    const header = `
      uniform float uAbyssOn;
      uniform sampler2D uAbyssDetail;
      uniform sampler3D uAbyssVol;
      uniform vec3 uAbyssVolMin, uAbyssVolInvSize, uAbyssShadowCol;
      struct AbTri { float h; float c; vec3 n; };
      AbTri abTriSample(vec3 p, vec3 n, float s) {
        vec3 w = pow(abs(n), vec3(4.0));
        w /= max(w.x + w.y + w.z, 0.0001);
        vec4 x = texture2D(uAbyssDetail, p.zy * s);
        vec4 y = texture2D(uAbyssDetail, p.xz * s);
        vec4 z = texture2D(uAbyssDetail, p.xy * s);
        AbTri o;
        o.h = x.b * w.x + y.b * w.y + z.b * w.z;
        o.c = x.a * w.x + y.a * w.y + z.a * w.z;
        vec2 a = x.rg * 2.0 - 1.0;
        vec2 b = y.rg * 2.0 - 1.0;
        vec2 c = z.rg * 2.0 - 1.0;
        o.n = vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(c.x, c.y, 0.0) * w.z;
        return o;
      }
      vec4 abSampleVol(vec3 p) {
        vec3 uvw = clamp((p - uAbyssVolMin) * uAbyssVolInvSize, vec3(0.002), vec3(0.998));
        return texture(uAbyssVol, uvw);
      }
    `;

    let fs = (cfg.triplanar ? '#define AB_TRIPLANAR\n' : '') +
      (role === 'water' ? '#define AB_WATER\n' : '') +
      (role === 'character' ? '#define AB_CHAR\n' : '') +
      (role === 'canopy' || role === 'botanical' ? '#define AB_FOLIAGE\n' : '') +
      header + '\n' + shader.fragmentShader;

    if (lit) {
      // 4-octave triplanar procedural detail & normal perturbation before dream lighting
      const triSnippet = cfg.triplanar
        ? `
          float abDist = length(drW - cameraPosition);
          float abTs = ${cfg.scale.toFixed(3)};
          float abMidK = 1.0 - smoothstep(10.0, 52.0, abDist);
          float abCloseK = 1.0 - smoothstep(1.8, 12.0, abDist);
          AbTri abA = abTriSample(drW, abGeoN, 0.14 * abTs);
          AbTri abB = abTriSample(drW, abGeoN, 0.52 * abTs);
          AbTri abC = abB;
          if (abMidK > 0.01) abC = abTriSample(drW, abGeoN, 2.10 * abTs);
          AbTri abF = abC;
          if (abCloseK > 0.01) abF = abTriSample(drW, abGeoN, 6.80 * abTs);
          float abHgt = abA.h * 0.45 + abB.h * 0.35 + abC.h * 0.20;
          vec3 abSlope = abA.n * 0.42 + abB.n * 0.52 + abC.n * 0.42 * abMidK + abF.n * 0.32 * abCloseK;
          vec3 abWorldN = normalize(abGeoN + abSlope * ${cfg.bump.toFixed(3)});
          drN = normalize((viewMatrix * vec4(abWorldN, 0.0)).xyz);
          float abGrain = mix(0.84, 1.16, abHgt) * mix(1.0, 0.90 + 0.20 * abF.h, abCloseK);
          float abMod = mix(1.0, abGrain * (0.94 + 0.12 * abB.c), ${cfg.texAmt.toFixed(3)});
          diffuseColor.rgb *= abMod;
          reflectedLight.directDiffuse *= abMod;
          reflectedLight.indirectDiffuse *= abMod;`
        : '';

      fs = fs.replace(
        'vec3 drN = normalize(normal);',
        `vec3 drN = normalize(normal);
        vec3 abGeoN = normalize((vec4(drN, 0.0) * viewMatrix).xyz);
        if (uAbyssOn > 0.5) {${triSnippet}
        }`
      );

      // Pre-baked 3D skylight, openness AO & angled sun occlusion (tVol) + triplanar bump relief
      const hookTarget = 'reflectedLight.indirectDiffuse += uDrRimCol * drF * uDrRim * (0.30 + 0.70 * drT) * 0.55;';
      const bumpLight = cfg.triplanar
        ? `float abBumpLit = clamp(dot(drN, drL) - dot(normalize(normal), drL), -0.45, 0.45);
          reflectedLight.directDiffuse *= (1.0 + abBumpLit * 0.95);`
        : '';
      fs = fs.replace(
        hookTarget,
        `${hookTarget}
        if (uAbyssOn > 0.5) {
          ${bumpLight}
          vec4 abV1 = abSampleVol(drW + abGeoN * 0.85);
          vec4 abV2 = abSampleVol(drW + abGeoN * 2.40);
          float abOpen = clamp(abV1.r * 0.58 + abV2.r * 0.42, 0.0, 1.0);
          float abSky = abV1.g;
          float abSunVis = mix(abV1.b, abV2.b, 0.35);
          #ifdef AB_WATER
            reflectedLight.directDiffuse *= mix(0.62, 1.02, abSunVis);
            reflectedLight.indirectDiffuse *= mix(0.74, 1.0, abOpen);
          #else
            float abAo = mix(0.58, 1.0, smoothstep(0.06, 0.80, abOpen) * (0.45 + 0.55 * abSky));
            #ifdef AB_CHAR
              abAo = mix(0.68, 1.0, abOpen * (0.5 + 0.5 * abSky));
              float abDirShade = mix(0.66, 1.0, abSunVis);
            #elif defined(AB_FOLIAGE)
              float abDirShade = mix(0.68, 1.05, abSunVis);
            #else
              float abDirShade = mix(0.70, 1.06, abSunVis);
            #endif
            reflectedLight.directDiffuse *= abDirShade;
            reflectedLight.indirectDiffuse *= abAo;
            // Lateral cool slate-violet sky bounce on vertical surfaces (Abyssal side() adapted to Pillar 2)
            float abSide = (1.0 - abs(abGeoN.z)) * smoothstep(0.15, 0.85, abV2.r);
            vec3 abCoolBounce = uAbyssShadowCol * (0.28 + 0.34 * abSky) * (0.35 + 0.65 * abSide);
            reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, mix(drBase, max(drBase, vec3(0.28)), 0.40) * uAbyssShadowCol * 0.44);
            reflectedLight.indirectDiffuse += mix(drBase, max(drBase, vec3(0.24)), 0.25) * abCoolBounce * 0.60;
          #endif
        }`
      );
    }

    shader.fragmentShader = fs;
  }

  return {
    uniforms,
    injectShader,
    detailRT,
    volTex,
  };
}
