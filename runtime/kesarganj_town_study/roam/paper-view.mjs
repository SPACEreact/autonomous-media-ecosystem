// Kesarganj Paper + Watercolor 100 FPS Vertical Slice Scene (Turnoff Hero Slice, Z-up).
// Plain script module (no import/export or closing script tags) bundled by pack.py and lookdev_server.py.

function kp_computeSplitNormals(pos, tri, vc, cosCrease = 0.615) {
  const numTris = (tri.length / 3) | 0;
  const faceN = new Float32Array(numTris * 3);
  const unitN = new Float32Array(numTris * 3);
  const head = new Int32Array(vc).fill(-1);
  const next = new Int32Array(numTris * 3);
  const cornerTri = new Int32Array(numTris * 3);

  for (let ti = 0; ti < numTris; ti++) {
    const t = ti * 3;
    const ia = tri[t], ib = tri[t + 1], ic = tri[t + 2];
    const a = ia * 3, b = ib * 3, c = ic * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    faceN[t] = nx; faceN[t + 1] = ny; faceN[t + 2] = nz;
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-8) {
      unitN[t] = nx / len; unitN[t + 1] = ny / len; unitN[t + 2] = nz / len;
    } else {
      unitN[t + 2] = 1.0;
    }
    for (let k = 0; k < 3; k++) {
      const ci = t + k;
      const vi = tri[ci];
      cornerTri[ci] = ti;
      next[ci] = head[vi];
      head[vi] = ci;
    }
  }

  const out = new Float32Array(numTris * 9);
  for (let ci = 0; ci < numTris * 3; ci++) {
    const ti = (ci / 3) | 0;
    const t = ti * 3;
    const n0x = unitN[t], n0y = unitN[t + 1], n0z = unitN[t + 2];
    const vi = tri[ci];
    let sx = 0, sy = 0, sz = 0;
    for (let e = head[vi]; e !== -1; e = next[e]) {
      const tj = cornerTri[e] * 3;
      const dot = n0x * unitN[tj] + n0y * unitN[tj + 1] + n0z * unitN[tj + 2];
      if (dot >= cosCrease) {
        sx += faceN[tj];
        sy += faceN[tj + 1];
        sz += faceN[tj + 2];
      }
    }
    const len = Math.hypot(sx, sy, sz);
    const o = ci * 3;
    if (len > 1e-8) {
      out[o] = sx / len; out[o + 1] = sy / len; out[o + 2] = sz / len;
    } else {
      out[o] = n0x; out[o + 1] = n0y; out[o + 2] = n0z;
    }
  }
  return out;
}

function kp_computeNormals(pos, tri, vc) {
  const nrm = new Float32Array(vc * 3);
  for (let t = 0; t + 2 < tri.length; t += 3) {
    const a = tri[t] * 3;
    const b = tri[t + 1] * 3;
    const c = tri[t + 2] * 3;
    const ux = pos[b] - pos[a];
    const uy = pos[b + 1] - pos[a + 1];
    const uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a];
    const vy = pos[c + 1] - pos[a + 1];
    const vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    nrm[a] += nx; nrm[a + 1] += ny; nrm[a + 2] += nz;
    nrm[b] += nx; nrm[b + 1] += ny; nrm[b + 2] += nz;
    nrm[c] += nx; nrm[c + 1] += ny; nrm[c + 2] += nz;
  }
  for (let i = 0; i < vc; i++) {
    const o = i * 3;
    const len = Math.hypot(nrm[o], nrm[o + 1], nrm[o + 2]);
    if (len > 1e-8) {
      nrm[o] /= len;
      nrm[o + 1] /= len;
      nrm[o + 2] /= len;
    } else {
      nrm[o + 2] = 1.0;
    }
  }
  return nrm;
}

function paperScene(canvas, index, buffer, world, materialBytesOverride = null) {
  const envConfig = typeof createEnvConfig === 'function' ? createEnvConfig('medium') : null;
  if (envConfig) {
    const hasUrlTod = typeof location !== 'undefined' && /[?&]tod=/.test(location.search || '');
    if (!hasUrlTod) envConfig.tod = 17.0;
  }

  const isCaptureMode = typeof location !== 'undefined' && /(?:^|[?&])capture=1(?:&|$)/.test(location.search || '');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    preserveDrawingBuffer: isCaptureMode,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setPixelRatio(1.0);
  renderer.info.autoReset = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(61.9, 1, 0.12, 560);
  camera.up.set(0, 0, 1);

  const perf = typeof createPerfTracker === 'function' ? createPerfTracker(renderer, envConfig) : null;
  const wind = typeof createWindController === 'function' ? createWindController(envConfig) : null;
  const paperTex = typeof createPaperWatercolorTextures === 'function' ? createPaperWatercolorTextures(renderer) : null;
  const turnoff = typeof turnoffPaintMask === 'function' ? turnoffPaintMask(index, buffer) : null;

  const sunDirUniform = { value: new THREE.Vector3(Math.cos(-0.98) * Math.cos(0.24), Math.sin(-0.98) * Math.cos(0.24), Math.sin(0.24)).normalize() };
  const timeUniform = { value: 0.0 };
  const nightUniform = { value: 0.0 };
  const eveningUniform = { value: 0.0 };
  const glowUniform = { value: 0.50 };
  const shadowTintUniform = { value: new THREE.Color(0x555686) };
  const warmLiftUniform = { value: new THREE.Color(0xfff0c8) };

  const paperMap = paperTex ? paperTex.coldPressPaper : null;
  const sky = typeof createWatercolorSky === 'function'
    ? createWatercolorSky(sunDirUniform, timeUniform, paperMap)
    : null;
  if (sky) scene.add(sky);

  const skyTopU = sky ? sky.material.uniforms.uTopColor : { value: new THREE.Color(0x7daee0) };
  const skyMidU = sky ? sky.material.uniforms.uMidColor : { value: new THREE.Color(0xd8b4cc) };
  const skyHorU = sky ? sky.material.uniforms.uHorizonColor : { value: new THREE.Color(0xf7b888) };
  const skySunGlowU = sky ? sky.material.uniforms.uSunGlowColor : { value: new THREE.Color(0xffe09c) };
  const skyNightU = sky ? sky.material.uniforms.uNight : nightUniform;
  const skySunsetU = sky ? sky.material.uniforms.uSunset : { value: 0.82 };
  const skyCloudTopU = sky ? sky.material.uniforms.uCloudTopColor : { value: new THREE.Color(0xfff5e4) };
  const skyCloudShadowU = sky ? sky.material.uniforms.uCloudShadowColor : { value: new THREE.Color(0x9ea8cc) };
  const skyMoonDirU = sky && sky.material.uniforms.uMoonDir ? sky.material.uniforms.uMoonDir : null;
  if (skyMoonDirU) skyMoonDirU.value.set(-0.40, -0.76, 0.46).normalize();

  scene.fog = new THREE.FogExp2(0xf0c99e, 0.0022);

  const ambient = new THREE.HemisphereLight(0xc4d8ff, 0xf2dfc2, 1.95);
  ambient.position.set(0, 0, 1);
  scene.add(ambient);

  const bounce = new THREE.DirectionalLight(0xaac8f6, 0.65);
  bounce.position.set(-40, 35, 22);
  scene.add(bounce);

  const sun = new THREE.DirectionalLight(0xffd696, 2.75);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 5;
  sun.shadow.camera.far = 180;
  sun.shadow.camera.left = -42;
  sun.shadow.camera.right = 42;
  sun.shadow.camera.top = 42;
  sun.shadow.camera.bottom = -42;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 2.0;
  scene.add(sun, sun.target);

  // Build cached role materials via createWatercolorMaterial (#75, #118)
  const edgeMap = turnoff ? turnoff.texture : null;
  const edgeBounds = turnoff ? turnoff.bounds : new THREE.Vector4(16, 0, 150, 210);
  const roleMaterialCache = new Map();

  function makeRoleMaterial(role) {
    if (roleMaterialCache.has(role)) return roleMaterialCache.get(role);
    let mat;
    if (role === 'warm_window') {
      mat = new THREE.MeshBasicMaterial({ color: 0xffd27a, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });   // sits on the wall: no z-fight shimmer
    } else if (role === 'emissive_lamp') {
      mat = new THREE.MeshBasicMaterial({ color: 0xffdf8a, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });   // sits on the wall: no z-fight shimmer
    } else if (typeof createWatercolorMaterial === 'function') {
      const washMap =
        role === 'road' ? paperTex?.watercolorEarth
        : role === 'ground' || role === 'ridge' ? paperTex?.watercolorMeadow
        : role === 'plaster' ? paperTex?.watercolorPlaster
        : role === 'roof' ? paperTex?.watercolorRoof
        : role === 'bark' ? paperTex?.watercolorBark
        : role === 'stone' ? paperTex?.watercolorPlaster
        : null;
      const secondWashMap =
        role === 'road' ? paperTex?.watercolorMeadow
        : role === 'ground' ? paperTex?.watercolorEarth
        : null;
      const matRole = role === 'ridge' ? 'ground' : (role === 'river' ? 'water' : role);
      mat = createWatercolorMaterial({
        role: matRole,
        washMap,
        secondWashMap,
        paperMap,
        edgeMap: ['road', 'ground', 'plaster'].includes(matRole) ? edgeMap : null,
        edgeBounds,
        vertexColors: true,
        doubleSide: true,
        sunDirUniform,
        skyTopUniform: skyTopU,
        skyHorizonUniform: skyHorU,
        nightUniform,
        shadowTintUniform,
        warmLiftUniform,
        eveningUniform,
        glowUniform,
        timeUniform,
      });
    } else {
      mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    }
    roleMaterialCache.set(role, mat);
    return mat;
  }

  // Partition full town static geometry into 112m x 112m frustum-culled spatial chunks per role
  const CHUNK_SIZE = 1024.0;   // large chunks: fewer static draw calls (mobile budget)
  const plasterSet = new Set(['cream', 'ivory', 'ochre', 'pink', 'brick', 'turquoise', 'teal', 'terracotta', 'plaster_peel']);
  const roofSet = new Set(['roof', 'red', 'terracotta_roof', 'moss_roof', 'slate_roof']);
  const grassNames = new Set(['grass', 'Turnoff verge grass', 'reed']);
  const flowerNames = new Set(['Turnoff wildflowers', 'flower0', 'flower1', 'flower2', 'flower3', 'flower4']);
  const wallFoliageNames = new Set(['Turnoff wall vines', 'Turnoff wall blossoms']);
  const roadNames = new Set(['road', 'gravel', 'Town turnoff ramp', 'Aarav ghat approach', 'Station bridge walkway']);
  const groundNames = new Set(['ground', 'bank']);

  function classifyObject(m) {
    if (!m || !m.name) return null;
    if (m.flag === 5 || grassNames.has(m.name) || flowerNames.has(m.name) || wallFoliageNames.has(m.name) || m.name.startsWith('fleck')) return null;

    if (m.flag === 1) {
      return { role: 'river', castShadow: false, receiveShadow: true, filterMode: 'none' };
    }

    const isRidge = m.name.startsWith('Distant ridge') || m.name.startsWith('South ridge');
    if (m.name === 'lamp' || m.name === 'warm windows' || m.flag === 9) {
      return { role: 'warm_window', castShadow: false, receiveShadow: false, filterMode: 'chunk' };
    }
    if (m.flag === 8) {
      return { role: 'emissive_lamp', castShadow: false, receiveShadow: false, filterMode: 'chunk' };
    }
    if (isRidge) {
      return { role: 'ridge', castShadow: false, receiveShadow: false, filterMode: 'none' };
    }
    if (roadNames.has(m.name)) {
      return { role: 'road', castShadow: false, receiveShadow: true, filterMode: 'chunk', walkSurface: true };
    }
    if (groundNames.has(m.name)) {
      return { role: 'ground', castShadow: false, receiveShadow: true, filterMode: 'chunk', walkSurface: true };
    }
    if (plasterSet.has(m.name)) {
      return { role: 'plaster', castShadow: true, receiveShadow: true, filterMode: 'chunk' };
    }
    if (roofSet.has(m.name)) {
      return { role: 'roof', castShadow: true, receiveShadow: true, filterMode: 'chunk' };
    }
    if (m.flag === 4) {
      return { role: 'bark', castShadow: true, receiveShadow: true, filterMode: 'chunk' };
    }
    if (m.flag === 3 || m.name === 'Turnoff boulders' || m.name === 'Ghat shore path') {
      return { role: 'stone', castShadow: false, receiveShadow: true, filterMode: 'chunk', walkSurface: true };
    }
    return { role: 'prop', castShadow: false, receiveShadow: true, filterMode: 'chunk' };
  }

  // Lightweight 2m spatial terrain heightfield for seamless town-wide free walking
  const HG_MIN_X = -120;
  const HG_MIN_Y = -120;
  const HG_CELL = 2.0;
  const HG_W = 171; // covers [-120..220]
  const HG_H = 181; // covers [-120..240]
  const heightGrid = new Float32Array(HG_W * HG_H).fill(NaN);

  function recordTerrainSample(x, y, z) {
    if (!Number.isFinite(z) || z < -5 || z > 24) return;
    const gx = Math.round((x - HG_MIN_X) / HG_CELL);
    const gy = Math.round((y - HG_MIN_Y) / HG_CELL);
    if (gx < 0 || gx >= HG_W || gy < 0 || gy >= HG_H) return;
    const idx = gy * HG_W + gx;
    const cur = heightGrid[idx];
    if (!Number.isFinite(cur) || z > cur) heightGrid[idx] = z;
  }

  function sampleTerrainHeight(x, y, fallbackZ = 5.0) {
    const gx = Math.round((x - HG_MIN_X) / HG_CELL);
    const gy = Math.round((y - HG_MIN_Y) / HG_CELL);
    for (let rad = 0; rad <= 3; rad++) {
      let bestSum = 0;
      let bestCount = 0;
      for (let oy = -rad; oy <= rad; oy++) {
        for (let ox = -rad; ox <= rad; ox++) {
          if (rad > 0 && Math.max(Math.abs(ox), Math.abs(oy)) !== rad) continue;
          const ix = gx + ox;
          const iy = gy + oy;
          if (ix < 0 || ix >= HG_W || iy < 0 || iy >= HG_H) continue;
          const h = heightGrid[iy * HG_W + ix];
          if (Number.isFinite(h)) {
            bestSum += h;
            bestCount++;
          }
        }
      }
      if (bestCount > 0) return bestSum / bestCount;
    }
    return fallbackZ;
  }

  if (typeof window !== 'undefined') {
    window.__paperTerrainHeight = sampleTerrainHeight;
  }

  const buckets = new Map();
  function getBucket(spec, chunkTag) {
    const key = `${spec.role}:${spec.castShadow ? 1 : 0}:${spec.receiveShadow ? 1 : 0}:${chunkTag}`;
    let b = buckets.get(key);
    if (!b) {
      b = {
        spec,
        chunkTag,
        pos: [],
        nrm: [],
        col: [],
        idx: [],
        vertCount: 0,
        remap: null,
      };
      buckets.set(key, b);
    }
    return b;
  }

  const tmpCol = new THREE.Color();
  const warmPaper = new THREE.Color(0xfaf4e8);
  const warmPlasterPaper = new THREE.Color(0xf3e4c7);
  const riverTintCol = new THREE.Color(0x4b87a8);
  const barkWarmLo = new THREE.Color(0x8e5d3a);
  const barkWarmHi = new THREE.Color(0xb87e52);
  const ghatStoneLift = new THREE.Color(0x5c6448);
  let staticMeshCount = 0;
  let staticTriCount = 0;

  function pushBucketVertex(bucket, vi, xyz, rgba, nx, ny, nz, spec, isGhatRiser) {
    const mapped = bucket.vertCount++;
    const p3 = vi * 3;
    const c4 = vi * 4;
    const px = xyz[p3];
    const py = xyz[p3 + 1];
    const pz = xyz[p3 + 2];
    if (spec.walkSurface) recordTerrainSample(px, py, pz);
    bucket.pos.push(px, py, pz);
    bucket.nrm.push(nx, ny, nz);
    const r8 = rgba[c4];
    const g8 = rgba[c4 + 1];
    const b8 = rgba[c4 + 2];
    tmpCol.setRGB(r8 / 255, g8 / 255, b8 / 255, THREE.SRGBColorSpace);
    if (spec.role === 'river') {
      tmpCol.lerp(riverTintCol, 0.32);
    } else if (spec.role === 'bark') {
      const lumT = THREE.MathUtils.clamp((g8 - 30) / 48, 0, 1);
      const wave = 0.5 + 0.5 * Math.sin(px * 0.7 + py * 0.5 + pz * 0.9);
      tmpCol.copy(barkWarmLo).lerp(barkWarmHi, THREE.MathUtils.clamp(lumT * 0.65 + wave * 0.35, 0, 1));
    } else if (spec.role !== 'warm_window' && spec.role !== 'emissive_lamp') {
      if (isGhatRiser) tmpCol.lerp(ghatStoneLift, 0.48);
      const chromaSpread = Math.max(r8, g8, b8) - Math.min(r8, g8, b8);
      const isDistantLandmark = spec.role === 'prop' && (chromaSpread < 22 || py < 130 || px > 82);
      if (isDistantLandmark) {
        tmpCol.lerp(warmPlasterPaper, 0.42);
      } else {
        tmpCol.lerp(warmPaper, 0.14);
      }
    }
    bucket.col.push(tmpCol.r, tmpCol.g, tmpCol.b);
    return mapped;
  }

  for (const m of (index.objects || [])) {
    const spec = classifyObject(m);
    if (!spec) continue;
    if (!m.vc || !m.ic) continue;
    const isGhatRiser = m.name === 'Storybook curved ghat, physical tread mesh' && m.vc === 4032;

    const xyz = new Float32Array(buffer, m.p, m.vc * 3);
    const rgba = new Uint8Array(buffer, m.c, m.vc * 4);
    const tri = new Uint32Array(buffer, m.i, m.ic);
    const cornerNrm = kp_computeSplitNormals(xyz, tri, m.vc, 0.615);

    const touchedBuckets = [];
    const isUnchunked = spec.filterMode === 'none';

    for (let t = 0; t + 2 < tri.length; t += 3) {
      const ia = tri[t];
      const ib = tri[t + 1];
      const ic = tri[t + 2];

      const cx = (xyz[ia * 3] + xyz[ib * 3] + xyz[ic * 3]) / 3;
      const cy = (xyz[ia * 3 + 1] + xyz[ib * 3 + 1] + xyz[ic * 3 + 1]) / 3;
      if (spec.walkSurface) {
        const cz = (xyz[ia * 3 + 2] + xyz[ib * 3 + 2] + xyz[ic * 3 + 2]) / 3;
        recordTerrainSample(cx, cy, cz);
      }

      const chunkTag = isUnchunked ? 'ridge' : `${Math.floor((cx + 512) / CHUNK_SIZE)}_${Math.floor((cy + 512) / CHUNK_SIZE)}`;
      const bucket = getBucket(spec, chunkTag);
      if (!bucket.remap) {
        bucket.remap = new Int32Array(m.vc).fill(-1);
        bucket.splitRemap = new Map();
        touchedBuckets.push(bucket);
      }

      const vIndices = [ia, ib, ic];
      for (let k = 0; k < 3; k++) {
        const vi = vIndices[k];
        const c3 = (t + k) * 3;
        const nx = cornerNrm[c3];
        const ny = cornerNrm[c3 + 1];
        const nz = cornerNrm[c3 + 2];

        let mapped = bucket.remap[vi];
        if (mapped !== -1) {
          const m3 = mapped * 3;
          const dot = bucket.nrm[m3] * nx + bucket.nrm[m3 + 1] * ny + bucket.nrm[m3 + 2] * nz;
          if (dot < 0.995) {
            mapped = -1;
            const list = bucket.splitRemap.get(vi);
            if (list) {
              for (let s = 0; s < list.length; s++) {
                const sm = list[s];
                const sm3 = sm * 3;
                if (bucket.nrm[sm3] * nx + bucket.nrm[sm3 + 1] * ny + bucket.nrm[sm3 + 2] * nz >= 0.995) {
                  mapped = sm;
                  break;
                }
              }
            }
            if (mapped === -1) {
              mapped = pushBucketVertex(bucket, vi, xyz, rgba, nx, ny, nz, spec, isGhatRiser);
              if (list) list.push(mapped);
              else bucket.splitRemap.set(vi, [mapped]);
            }
          }
        } else {
          mapped = pushBucketVertex(bucket, vi, xyz, rgba, nx, ny, nz, spec, isGhatRiser);
          bucket.remap[vi] = mapped;
        }
        bucket.idx.push(mapped);
      }
      staticTriCount++;
    }

    for (let i = 0; i < touchedBuckets.length; i++) {
      touchedBuckets[i].remap = null;
      touchedBuckets[i].splitRemap = null;
    }
  }

  for (const [key, b] of buckets.entries()) {
    if (!b.idx.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    geo.setIndex(b.idx);
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    const meshObj = new THREE.Mesh(geo, makeRoleMaterial(b.spec.role));
    meshObj.name = `paper-static-${key}`;
    meshObj.castShadow = b.spec.castShadow;
    meshObj.receiveShadow = b.spec.receiveShadow;
    meshObj.frustumCulled = true;
    scene.add(meshObj);
    staticMeshCount++;
  }

  const warmWindowMat = roleMaterialCache.get('warm_window') || null;
  const emissiveLampMat = roleMaterialCache.get('emissive_lamp') || null;

  // Turnoff Paper + Watercolor Hero Slice (trees, cut-paper grass/flowerbeds, curbs, boulders, lanterns, fireflies, smoke, leaves)
  const slice = typeof buildPaperTurnoffSlice === 'function'
    ? buildPaperTurnoffSlice(
        scene,
        index,
        buffer,
        turnoff,
        paperTex,
        wind,
        sunDirUniform,
        {
          skyTop: skyTopU,
          skyHorizon: skyHorU,
          night: nightUniform,
          shadowTint: shadowTintUniform,
          warmLift: warmLiftUniform,
          evening: eveningUniform,
          glow: glowUniform,
        },
        timeUniform,
        world
      )
    : null;

  // 110% Indian village character look & dynamic contact shadow system (#143)
  const charLook = typeof createCharacterLookSystem === 'function'
    ? createCharacterLookSystem(scene, {
        wind,
        envConfig,
        paperTex,
        paperMap,
        useWatercolor: true,
        sunDirUniform,
        skyTopUniform: skyTopU,
        skyHorizonUniform: skyHorU,
        timeUniform,
        nightUniform,
        shadowTintUniform,
        warmLiftUniform,
        eveningUniform,
        glowUniform,
      })
    : null;

  // Human villager facial blink + mouth-movement rig (#120, #143)
  const faceRig = typeof createCharacterFaceRigSystem === 'function'
    ? createCharacterFaceRigSystem({
        paperMap,
        sunDirUniform,
        skyTopUniform: skyTopU,
        skyHorizonUniform: skyHorU,
        timeUniform,
        nightUniform,
        shadowTintUniform,
        warmLiftUniform,
        glowUniform,
      })
    : null;

  function kp_isHumanCastRoot(root) {
    if (!root || typeof root.traverse !== 'function') return false;
    if (root.userData && root.userData.isAnimal) return false;
    if (root.userData && root.userData.charVibe) return true;
    let foundFaceMat = false;
    let foundHeadBone = false;
    root.traverse((o) => {
      if (!o) return;
      if (o.isBone && /head/i.test(o.name || '') && !/(end|top|tip)/i.test(o.name || '')) {
        foundHeadBone = true;
      }
      if (o.isMesh && o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (let i = 0; i < ms.length; i++) {
          const nm = (ms[i] && ms[i].name) || '';
          if (/(eye|cornea|iris|eyebrow|skin|face)/i.test(nm)) {
            foundFaceMat = true;
          }
        }
      }
    });
    return foundHeadBone && foundFaceMat;
  }

  function kp_styleCastWithNames(root) {
    if (!root || !slice || typeof slice.styleCharacterRoot !== 'function') return root;
    const origNames = new WeakMap();
    root.traverse?.((o) => {
      if (!o || !o.isMesh || !o.material) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      origNames.set(o, ms.map((m) => (m && m.name) || ''));
    });
    slice.styleCharacterRoot(root);
    root.traverse?.((o) => {
      const names = origNames.get(o);
      if (!names || !o.material) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (let i = 0; i < ms.length; i++) {
        if (ms[i] && !ms[i].name && names[i]) ms[i].name = names[i];
      }
    });
    return root;
  }


  const castHolders = new Set();
  const castFaceEntries = [];
  let castVisibleSummary = { count: 0, visibleCount: 0, total: 0, vibes: [] };
  if (typeof window !== 'undefined') {
    window.__kesarganjCastVisible = () => castVisibleSummary;
  }

  const castSystem = typeof createCastPopulation === 'function'
    ? createCastPopulation(scene, index, world, {
        camera,
        waterTime: timeUniform,
        sunDirUniform,
        applyCastWatercolor: (root) => (charLook ? root : kp_styleCastWithNames(root)),
        enhanceCastRoot: (root, opts) => {
          if (root) castHolders.add(root);
          const roleSeed = opts?.roleSeed ?? castHolders.size;
          if (charLook) {
            charLook.enhanceCastRoot(root, { ...opts, roleSeed });
          } else {
            kp_styleCastWithNames(root);
          }
          if (faceRig && opts?.faceRig !== false && !root?.userData?.isStylizedCast && kp_isHumanCastRoot(root)) {
            const attached = faceRig.attach(root, {
              roleSeed,
              mode: 'talk',
              vibe: root.userData?.charVibe || null,
            });
            if (attached) {
              let hb = null;
              root.traverse?.((o) => {
                if (!hb && o && o.isBone && /head/i.test(o.name || '') && !/(end|top|tip)/i.test(o.name || '')) {
                  hb = o;
                }
              });
              if (hb) castFaceEntries.push({ holder: root, headBone: hb });
            }
          }
          return root;
        },
      })
    : null;

  if (typeof window !== 'undefined' && window.__kesarganjFaceRig && typeof window.__kesarganjFaceRig.getState === 'function') {
    const origGetFaceState = window.__kesarganjFaceRig.getState;
    const tmpHeadPos = new THREE.Vector3();
    const tmpHeadQuat = new THREE.Quaternion();
    const tmpHeadFwd = new THREE.Vector3();
    window.__kesarganjFaceRig.getState = () => {
      const st = origGetFaceState();
      if (st) {
        const origActors = Array.isArray(st.actors) ? st.actors : [];
        const fullActors = [];
        for (let i = 0; i < castFaceEntries.length; i++) {
          const ce = castFaceEntries[i];
          const base = origActors[i] ? { ...origActors[i] } : { name: ce?.holder?.userData?.vibeName || 'villager', blink: 0, mouthOpen: 0 };
          if (ce && ce.headBone && ce.holder) {
            ce.holder.updateMatrixWorld(true);
            ce.headBone.getWorldPosition(tmpHeadPos);
            ce.headBone.getWorldQuaternion(tmpHeadQuat);
            tmpHeadFwd.set(0, 0, 1).applyQuaternion(tmpHeadQuat);
            base.headWorldPos = [
              Number(tmpHeadPos.x.toFixed(4)),
              Number(tmpHeadPos.y.toFixed(4)),
              Number(tmpHeadPos.z.toFixed(4)),
            ];
            base.faceNormal = [
              Number(tmpHeadFwd.x.toFixed(4)),
              Number(tmpHeadFwd.y.toFixed(4)),
              Number(tmpHeadFwd.z.toFixed(4)),
            ];
            base.yaw = Number(ce.holder.rotation.z.toFixed(4));
            base.visible = Boolean(ce.holder.visible);
            if (!base.vibeId && ce.holder.userData?.vibeId) {
              base.vibeId = ce.holder.userData.vibeId;
              base.vibeName = ce.holder.userData.vibeName || ce.holder.userData.vibeId;
            }
          }
          fullActors.push(base);
        }
        st.actors = fullActors;
      }
      return st;
    };
  }

  // Fallback wildlife/ferry props hidden when outside 58m Turnoff radius
  const { deck, witness } = typeof roamPropMeshes === 'function'
    ? roamPropMeshes((xyz, rgba, indices, flag) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
        g.setIndex(new THREE.BufferAttribute(indices, 1));
        g.computeVertexNormals();
        const cols = new Float32Array(xyz.length);
        const c = new THREE.Color();
        for (let i = 0, j = 0; i < xyz.length; i += 3, j++) {
          c.setRGB(rgba[j * 4] / 255, rgba[j * 4 + 1] / 255, rgba[j * 4 + 2] / 255, THREE.SRGBColorSpace);
          cols.set([c.r, c.g, c.b], i);
        }
        g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
        const m = makeRoleMaterial('prop');
        const out = new THREE.Mesh(g, m);
        out.castShadow = true;
        out.receiveShadow = true;
        return out;
      })
    : { deck: null, witness: null };
  if (deck) scene.add(deck);
  if (witness) scene.add(witness);

  if (typeof window !== 'undefined') {
    Object.defineProperty(window, '__kesarganjLook', {
      configurable: true,
      value: Object.freeze({
        style: 'paper-watercolor-slice',
        contactWash: Boolean(turnoff),
        postProcessing: false,
        shadowMaps: true,
        staticBatches: staticMeshCount,
        staticTriangles: staticTriCount,
        sliceStats: slice ? slice.stats : null,
      }),
    });

    if (!window.__kesarganjCycle) {
      let localTod = envConfig ? envConfig.tod : 17.0;
      let localFog = 1.0;
      let localCam = null;
      window.__kesarganjCycle = {
        getState: () => ({ tod: localTod, phase: 'Golden', nightVal: 0, cycleSpeed: 0, fog: localFog }),
        setTime: (h) => {
          if (Number.isFinite(Number(h))) localTod = ((Number(h) % 24) + 24) % 24;
          if (envConfig) envConfig.tod = localTod;
          return window.__kesarganjCycle.getState();
        },
        setSpeed: () => window.__kesarganjCycle.getState(),
        setFog: (f) => {
          if (Number.isFinite(Number(f))) localFog = Math.max(0.2, Math.min(2.2, Number(f)));
          return window.__kesarganjCycle.getState();
        },
        setCameraOverride: (cam) => {
          localCam = cam ? { pose: [...cam.pose], yaw: Number(cam.yaw), tilt: Number(cam.tilt), fov: cam.fov != null ? Number(cam.fov) : 61.9 } : null;
        },
        getCameraOverride: () => localCam,
        step: () => window.__kesarganjCycle.getState(),
      };
    }
  }

  // Dream Diorama look (dream-look.mjs): palette sheet, painterly shading, weather, cameras, single post pass
  const dream = typeof createDreamLook === 'function'
    ? createDreamLook(renderer, scene, camera, {
        ambient, sun, bounce, sunDir: sunDirUniform, timeUniform, night: nightUniform, glow: glowUniform,
        skyTop: skyTopU, skyHor: skyHorU, skyMid: skyMidU, skyGlow: skySunGlowU, skyNight: skyNightU, skySunset: skySunsetU,
        cloudTop: skyCloudTopU, cloudShadow: skyCloudShadowU,
        shadowTint: shadowTintUniform, warmLift: warmLiftUniform, windowMat: warmWindowMat, lampMat: emissiveLampMat,
        lanterns: typeof getSharedWatercolorLanterns === 'function' ? getSharedWatercolorLanterns() : [],
      })
    : null;
  dream?.init();
  // Film director: scripted actors, cinema camera and film post for in-game shoots (?film=<script>).
  if (typeof createFarmProps === 'function') createFarmProps({ scene });
  if (typeof createSplinePaths === 'function') createSplinePaths({ scene });
  const film = typeof createFilmDirector === 'function' && dream ? createFilmDirector({ renderer, scene, camera, dream }) : null;
  for (const h of (window.__kesarganjFrameHooks || [])) { try { h.init?.(scene, { index, world, timeUniform, sunDirUniform, camera }); } catch (e) { console.error(e); } }

  const direction = new THREE.Vector3();
  const todScratch = {
    horizon: new THREE.Color(),
    zenith: new THREE.Color(),
    fog: new THREE.Color(),
    sunColor: new THREE.Color(),
    ambientColor: new THREE.Color(),
    ambientGround: new THREE.Color(),
  };
  const cMid = new THREE.Color(0xd8b4cc);
  const cWarmMid = new THREE.Color(0xd8b4cc);
  const cDayMid = new THREE.Color(0xb8d4eb);
  const cMorningMid = new THREE.Color(0xa6d2ec);
  const cNightMid = new THREE.Color(0x1f2b48);
  const cSunGlow = new THREE.Color(0xffe09c);
  const cSunGlowMorning = new THREE.Color(0xfff5dc);
  const cSunGlowNight = new THREE.Color(0x526b9c);
  const cMoonLight = new THREE.Color(0x90aee6);

  const cSkyTopMorning = new THREE.Color(0x4b94d4);
  const cSkyHorMorning = new THREE.Color(0xf4d6c4);
  const cSunMorning = new THREE.Color(0xfff1da);

  const cCloudTopMorning = new THREE.Color(0xfffaf2);
  const cCloudTopGolden = new THREE.Color(0xffe4bc);
  const cCloudTopNight = new THREE.Color(0x4e6699);
  const cCloudShMorning = new THREE.Color(0x88acd8);
  const cCloudShGolden = new THREE.Color(0xa090bc);
  const cCloudShNight = new THREE.Color(0x1b2747);

  const cShTintMorning = new THREE.Color(0x3e6aa8);
  const cShTintDay = new THREE.Color(0x4e6e9e);
  const cShTintGolden = new THREE.Color(0x555686);
  const cShTintNight = new THREE.Color(0x1b2952);
  const cWarmLiftDay = new THREE.Color(0xfff6e2);
  const cWarmLiftGolden = new THREE.Color(0xfff0c8);
  const cWarmLiftNight = new THREE.Color(0x5d75a8);

  const cWinDay = new THREE.Color(0xcabca0);
  const cWinEvening = new THREE.Color(0xff9f34);
  const cWinNight = new THREE.Color(0xffd274);
  const cLampDay = new THREE.Color(0xd9c89f);
  const cLampEvening = new THREE.Color(0xffb340);
  const cLampNight = new THREE.Color(0xffdf8a);

  const cEveningSky = new THREE.Color(0x8d9ec2);
  const cEveningMid = new THREE.Color(0xf4dbc0);
  const cEveningHorizon = new THREE.Color(0xffefd6);
  const cEveningAir = new THREE.Color(0xf5d9b8);
  const cEveningFill = new THREE.Color(0xa8b8e2);
  const cEveningGround = new THREE.Color(0xb59c6c);
  const cEveningSun = new THREE.Color(0xffcf84);

  const castFrustum = new THREE.Frustum();
  const projScreenMatrix = new THREE.Matrix4();
  const tmpCastSphere = new THREE.Sphere(new THREE.Vector3(), 2.2);
  let previous = null;
  let eyeHeight = null;
  let shadowBaked = false;
  let shadowFilmMode = false;
  const lastShadowFocus = new THREE.Vector3(1e9, 1e9, 1e9);
  const lastShadowSunDir = new THREE.Vector3(0, 0, 1);
  const curShadowFocus = new THREE.Vector3();

  function placeNear(object, pose, yaw = 0, pitch = 0, eye = null) {
    if (!object) return;
    if (!pose) {
      object.visible = false;
      return;
    }
    if (eye) {
      const dx = pose[0] - eye[0];
      const dy = pose[1] - eye[1];
      if (dx * dx + dy * dy > 58 * 58) {
        object.visible = false;
        return;
      }
    }
    object.visible = true;
    object.position.fromArray(pose);
    object.rotation.set(0, -pitch, yaw, 'ZYX');
  }

  return (roam, yaw, tilt, time, ferry, shot, night = 0, env = null) => {
    renderer.info.reset();

    const dt = previous === null ? 1 / 60 : Math.max(0, Math.min(0.15, time - previous));
    previous = time;

    const maxW = 1088;
    const scale = Math.min(1.0, maxW / Math.max(1, innerWidth));
    const w = Math.max(1, Math.floor(innerWidth * scale));
    const h = Math.max(1, Math.floor(innerHeight * scale));
    if (!dream?.on && renderer.getPixelRatio() !== 1) renderer.setPixelRatio(1);
    if (!dream?.on && (canvas.width !== w || canvas.height !== h)) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    const camOverride = env?.camOverride || window.__kesarganjCycle?.getCameraOverride?.() || null;
    const p = roam.pose;
    const shotCamera = shot?.camera;
    eyeHeight = eyeHeight === null ? p[2] : THREE.MathUtils.damp(eyeHeight, p[2], 19, dt);
    const filmEye = film?.active ? film.eye : null;
    const eye = filmEye ? filmEye : camOverride
      ? camOverride.pose
      : shotCamera
        ? [shotCamera.pose[0], shotCamera.pose[1], shotCamera.pose[2] + shotCamera.eyeHeight]
        : [p[0], p[1], eyeHeight + 1.61 + (roam.leg?.mode === 'ferry' ? 0.018 * Math.sin(time * 2) : 0)];
    const heading = camOverride?.yaw ?? shotCamera?.yaw ?? yaw;
    const pitch = camOverride?.tilt ?? shotCamera?.tilt ?? tilt;
    const targetFov = camOverride?.fov ?? 61.9;
    if (Math.abs(camera.fov - targetFov) > 0.01) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    }
    camera.position.fromArray(eye);
    direction.set(Math.cos(heading) * Math.cos(pitch), Math.sin(heading) * Math.cos(pitch), Math.sin(pitch));
    camera.lookAt(direction.add(camera.position));
    if (sky) sky.position.copy(camera.position);
    if (dream?.placeCamera(eye, heading, pitch, dt, !camOverride && !shotCamera && !film?.active) && sky) sky.position.copy(camera.position);

    const hasExplicitTod = env && Number.isFinite(env.tod);
    const tod = hasExplicitTod ? env.tod : (envConfig ? envConfig.tod : 17.0);
    if (envConfig && hasExplicitTod) envConfig.tod = tod;
    const fogMult = env && Number.isFinite(env.fog) ? Math.max(0.2, env.fog) : 1.0;

    let effNight = Math.max(0, Math.min(1, night || 0));
    let sunsetFactor = 0.0;
    let lanternGlow = 0.0;
    let eveningFactor = 0.0;

    if (envConfig && typeof envConfig.sampleTod === 'function') {
      const k = envConfig.sampleTod(tod, todScratch);
      effNight = Math.max(effNight, k.night || 0);
      const hr = ((tod % 24) + 24) % 24;
      const goldenBand = Math.max(0, 1.0 - Math.abs(hr - 17.15) / 2.1);
      const evening = 1.0 - THREE.MathUtils.smoothstep(Math.abs(hr - 17.75), 0.15, 1.05);
      eveningFactor = evening;
      eveningUniform.value = evening;
      const dawnBand = Math.max(0, 1.0 - Math.abs(hr - 6.35) / 1.8);
      const morningBand = Math.max(0, 1.0 - Math.abs(hr - 7.3) / 2.8);
      const dayToMorning = morningBand * (1.0 - goldenBand) * (1.0 - effNight);
      sunsetFactor = Math.max(goldenBand, dawnBand * 0.45) * (1.0 - effNight);
      lanternGlow = Math.max(
        effNight, evening * 0.92,
        THREE.MathUtils.smoothstep(hr, 16.2, 18.4) * 0.78 +
          (hr < 6.4 ? THREE.MathUtils.smoothstep(6.4 - hr, 0, 1.8) * 0.65 : 0)
      );

      const az = THREE.MathUtils.lerp(k.sunAz, -1.05, evening);
      const elev = THREE.MathUtils.lerp(k.sunElev, 0.27, evening);
      sunDirUniform.value.set(Math.cos(az) * Math.cos(elev), Math.sin(az) * Math.cos(elev), Math.sin(elev)).normalize();
      sun.position.copy(sunDirUniform.value).multiplyScalar(68);
      sun.color.copy(k.sunColor).lerp(cSunMorning, dayToMorning * 0.65).lerp(cMoonLight, effNight * 0.84).lerp(cEveningSun, evening);
      const daySunInt = THREE.MathUtils.lerp(Math.max(0.40, k.sunIntensity * 0.94), 0.22, effNight);
      sun.intensity = THREE.MathUtils.lerp(daySunInt, 2.85, evening * (1.0 - effNight));
      ambient.color.copy(k.ambientColor).lerp(warmPaper, 0.28 * (1.0 - effNight * 0.85));
      ambient.groundColor.copy(k.ambientGround).lerp(warmPaper, 0.36 * (1.0 - effNight * 0.88));
      ambient.intensity = THREE.MathUtils.lerp(k.ambientIntensity * 1.38, 0.68, effNight);
      bounce.intensity = THREE.MathUtils.lerp(Math.max(0.55, k.bounceIntensity * 1.15), 0.22, effNight);
      scene.fog.color.copy(k.fog).lerp(cSkyHorMorning, dayToMorning * 0.35);
      scene.fog.color.lerp(cEveningAir, evening);
      scene.fog.density = THREE.MathUtils.lerp(k.fogDensity * THREE.MathUtils.lerp(0.38, 0.28, effNight), 0.0086, evening) * fogMult;
      ambient.color.lerp(cEveningFill, evening);
      ambient.groundColor.lerp(cEveningGround, evening);
      ambient.intensity *= 1 - evening * 0.06;
      bounce.intensity *= 1 - evening * 0.10;

      skyTopU.value.copy(k.zenith).lerp(cSkyTopMorning, dayToMorning * 0.72);
      skyHorU.value.copy(k.horizon).lerp(cSkyHorMorning, dayToMorning * 0.60);
      cMid.copy(cDayMid).lerp(cMorningMid, dayToMorning).lerp(cWarmMid, goldenBand).lerp(cNightMid, effNight * 0.92);
      skyTopU.value.lerp(cEveningSky, evening);
      skyHorU.value.lerp(cEveningHorizon, evening);
      skyMidU.value.copy(cMid).lerp(cEveningMid, evening);
      skySunGlowU.value.copy(cSunGlow).lerp(cSunGlowMorning, dayToMorning * 0.75).lerp(cSunGlowNight, effNight * 0.85);

      skyNightU.value = effNight;
      skySunsetU.value = sunsetFactor;
      skyCloudTopU.value.copy(cCloudTopMorning).lerp(cCloudTopGolden, goldenBand).lerp(cCloudTopNight, effNight);
      skyCloudShadowU.value.copy(cCloudShMorning).lerp(cCloudShGolden, goldenBand).lerp(cCloudShNight, effNight);

      nightUniform.value = effNight;
      shadowTintUniform.value.copy(cShTintDay).lerp(cShTintMorning, dayToMorning).lerp(cShTintGolden, goldenBand).lerp(cShTintNight, effNight);
      warmLiftUniform.value.copy(cWarmLiftDay).lerp(cWarmLiftGolden, goldenBand).lerp(cWarmLiftNight, effNight);

    }

    const glowDrive = Math.max(lanternGlow, eveningFactor * 0.92);
    glowUniform.value = glowDrive;

    if (warmWindowMat) {
      warmWindowMat.color.copy(cWinDay).lerp(cWinNight, glowDrive).lerp(cWinEvening, eveningFactor * (1.0 - effNight));
    }
    if (emissiveLampMat) {
      emissiveLampMat.color.copy(cLampDay).lerp(cLampNight, glowDrive).lerp(cLampEvening, eveningFactor * (1.0 - effNight));
    }

    const dreamState = dream?.applyPalette({ tod, night: effNight, glow: glowDrive, fogMult });
    const sliceGlow = dreamState ? dreamState.glow : glowDrive;
    timeUniform.value = time;
    wind?.update(time, dt);
    slice?.update(time, eye, dt, {
      tod,
      night: dreamState ? dreamState.night : effNight,
      lanternGlow: sliceGlow,
      walkerPose: env?.walkerPose,
      diorama: dream?.isDiorama,
      weather: dream?.weather,
    });

    placeNear(deck, ferry?.pose, ferry?.yaw, 0, eye);
    placeNear(witness, shot?.actor, shot?.yaw, 0, eye);

    castSystem?.update(time, dt, eye, effNight);
    for (const h of (window.__kesarganjFrameHooks || [])) { try { h.update?.(time, dt, eye, effNight); } catch (e) { console.error(e); } }
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    castFrustum.setFromProjectionMatrix(projScreenMatrix);

    const activeCast = [];
    const castBudget = dream?.on && !film?.active ? dream.castBudget : null;   // dream look: nearest N people at full detail
    const maxCastDistSq = castBudget ? castBudget.dist * castBudget.dist : 105 * 105;
    const nearRadiusSq = 2.5 * 2.5;
    for (const hObj of castHolders) {
      if (!hObj || !hObj.position) continue;
      if (!film?.active && hObj.userData?.isFilmActor) {
        hObj.visible = false;
        continue;
      }
      const hx = hObj.position.x;
      const hy = hObj.position.y;
      const hz = hObj.position.z;
      const dx = hx - eye[0];
      const dy = hy - eye[1];
      const d2 = dx * dx + dy * dy;
      if (d2 <= maxCastDistSq) {
        tmpCastSphere.center.set(hx, hy, hz + 0.9);
        const inFrustum = d2 <= nearRadiusSq || castFrustum.intersectsSphere(tmpCastSphere);
        const sortKey = inFrustum ? d2 : d2 + 16000;
        activeCast.push({ hObj, sortKey });
      } else {
        hObj.visible = false;
      }
    }
    activeCast.sort((a, b) => a.sortKey - b.sortKey);

    let visCount = 0;
    const visVibes = new Set();
    for (let i = 0; i < activeCast.length; i++) {
      const entry = activeCast[i];
      const show = i < (castBudget ? castBudget.count : 30);
      entry.hObj.visible = show;
      if (show) {
        visCount++;
        const vid = entry.hObj.userData?.vibeId || entry.hObj.userData?.vibeName;
        if (vid) visVibes.add(vid);
      }
    }
    castVisibleSummary = {
      count: visCount,
      visibleCount: visCount,
      total: castHolders.size,
      vibes: Array.from(visVibes),
    };

    charLook?.update(time, dt, eye, effNight);
    faceRig?.update(time, dt, eye);
    film?.update(dt);

    // Directional shadow map: texel-snapped focus, static/rarely updated for mobile budget
    curShadowFocus.set(
      eye[0] + Math.cos(heading) * 14,
      eye[1] + Math.sin(heading) * 14,
      eye[2] - 1.2
    );
    // Film mode: a 4096 map over +-24 m centred on what the shot looks at (crisp contact shadows
    // under feet, tools and props); roam keeps the 1024 map over +-42 m.
    const filmShadow = Boolean(film?.active && film.shadowFocus);
    if (filmShadow) curShadowFocus.set(film.shadowFocus[0], film.shadowFocus[1], film.shadowFocus[2]);
    if (filmShadow !== shadowFilmMode) {
      shadowFilmMode = filmShadow;
      const res = filmShadow ? 4096 : 1024, ext = filmShadow ? 24 : 42;
      sun.shadow.mapSize.set(res, res);
      sun.shadow.camera.left = -ext; sun.shadow.camera.right = ext; sun.shadow.camera.top = ext; sun.shadow.camera.bottom = -ext;
      sun.shadow.normalBias = filmShadow ? 0.02 : 0.04;
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      shadowBaked = false;
    }
    const focusMoved = curShadowFocus.distanceToSquared(lastShadowFocus) > 36.0;
    const sunMoved = sunDirUniform.value.distanceToSquared(lastShadowSunDir) > 0.0004;
    if (!shadowBaked || focusMoved || sunMoved || film?.active) {
      const snap = (sun.shadow.camera.right - sun.shadow.camera.left) / sun.shadow.mapSize.x;
      sun.target.position.set(
        Math.round(curShadowFocus.x / snap) * snap,
        Math.round(curShadowFocus.y / snap) * snap,
        Math.round(curShadowFocus.z / snap) * snap
      );
      sun.target.updateMatrixWorld();
      sun.position.copy(sun.target.position).addScaledVector(sunDirUniform.value, 75);
      sun.updateMatrixWorld();
      sun.shadow.camera.updateProjectionMatrix();
      for (const hObj of castHolders) {
        const castShadow = Boolean(hObj.visible);
        hObj.traverse?.((o) => { if (o.isMesh || o.isSkinnedMesh) o.castShadow = castShadow; });
      }
      renderer.shadowMap.needsUpdate = true;
      lastShadowFocus.copy(curShadowFocus);
      lastShadowSunDir.copy(sunDirUniform.value);
      shadowBaked = true;
    }

    renderer.info.reset();
    if (film?.active) film.render(scene, dt, time, sliceGlow);
    else if (dream?.on) dream.render(scene, camera, dt, time, sliceGlow, eye);
    else renderer.render(scene, camera);

    perf?.tick();
  };
}
