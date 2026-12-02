// Kesarganj Paper + Watercolor 100 FPS Vertical Slice Scene (Turnoff Hero Slice, Z-up).
// Plain script module (no import/export or closing script tags) bundled by pack.py and lookdev_server.py.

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
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(61.9, 1, 0.065, 560);
  camera.up.set(0, 0, 1);

  const perf = typeof createPerfTracker === 'function' ? createPerfTracker(renderer, envConfig) : null;
  const wind = typeof createWindController === 'function' ? createWindController(envConfig) : null;
  const paperTex = typeof createPaperWatercolorTextures === 'function' ? createPaperWatercolorTextures(renderer) : null;
  const turnoff = typeof turnoffPaintMask === 'function' ? turnoffPaintMask(index, buffer) : null;

  const sunDirUniform = { value: new THREE.Vector3(Math.cos(-0.98) * Math.cos(0.24), Math.sin(-0.98) * Math.cos(0.24), Math.sin(0.24)).normalize() };
  const timeUniform = { value: 0.0 };
  const nightUniform = { value: 0.0 };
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
  Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 0.5, far: 140 });
  sun.shadow.camera.up.set(0, 0, 1);
  sun.shadow.normalBias = 0.12;
  sun.shadow.bias = -0.0005;
  sun.shadow.autoUpdate = false;
  scene.add(sun, sun.target);

  // Build cached role materials via createWatercolorMaterial (#75, #118)
  const edgeMap = turnoff ? turnoff.texture : null;
  const edgeBounds = turnoff ? turnoff.bounds : new THREE.Vector4(16, 0, 150, 210);
  const roleMaterialCache = new Map();

  function makeRoleMaterial(role) {
    if (roleMaterialCache.has(role)) return roleMaterialCache.get(role);
    let mat;
    if (role === 'warm_window') {
      mat = new THREE.MeshBasicMaterial({ color: 0xffd27a, toneMapped: false, side: THREE.DoubleSide });
    } else if (role === 'emissive_lamp') {
      mat = new THREE.MeshBasicMaterial({ color: 0xffdf8a, toneMapped: false, side: THREE.DoubleSide });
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
        edgeMap: (matRole === 'road' || matRole === 'ground') ? edgeMap : null,
        edgeBounds,
        vertexColors: true,
        doubleSide: true,
        sunDirUniform,
        skyTopUniform: skyTopU,
        skyHorizonUniform: skyHorU,
        nightUniform,
        shadowTintUniform,
        warmLiftUniform,
        timeUniform,
      });
    } else {
      mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    }
    roleMaterialCache.set(role, mat);
    return mat;
  }

  // Partition full town static geometry into 112m x 112m frustum-culled spatial chunks per role
  const CHUNK_SIZE = 112.0;
  const plasterSet = new Set(['cream', 'ivory', 'ochre', 'pink', 'brick', 'turquoise', 'teal', 'terracotta', 'plaster_peel']);
  const roofSet = new Set(['roof', 'red', 'terracotta_roof', 'moss_roof', 'slate_roof']);
  const grassNames = new Set(['grass', 'Turnoff verge grass', 'reed']);
  const flowerNames = new Set(['Turnoff wildflowers', 'flower0', 'flower1', 'flower2', 'flower3', 'flower4']);
  const wallFoliageNames = new Set(['Turnoff wall vines', 'Turnoff wall blossoms']);
  const roadNames = new Set(['road', 'gravel', 'Town turnoff ramp', 'Aarav ghat approach', 'Station bridge walkway']);
  const groundNames = new Set(['ground', 'bank']);

  function classifyObject(m) {
    if (!m || !m.name) return null;
    if (m.flag === 5 || grassNames.has(m.name) || flowerNames.has(m.name) || wallFoliageNames.has(m.name)) return null;

    if (m.flag === 1) {
      return { role: 'river', castShadow: false, receiveShadow: true, filterMode: 'none' };
    }

    const isRidge = m.name.startsWith('Distant ridge') || m.name.startsWith('South ridge');
    if (m.name === 'warm windows' || m.flag === 9) {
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
  let staticMeshCount = 0;
  let staticTriCount = 0;

  for (const m of (index.objects || [])) {
    const spec = classifyObject(m);
    if (!spec) continue;
    if (!m.vc || !m.ic) continue;

    const xyz = new Float32Array(buffer, m.p, m.vc * 3);
    const rgba = new Uint8Array(buffer, m.c, m.vc * 4);
    const tri = new Uint32Array(buffer, m.i, m.ic);
    const nrm = kp_computeNormals(xyz, tri, m.vc);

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

      const chunkTag = isUnchunked ? 'ridge' : `${Math.floor(cx / CHUNK_SIZE)}_${Math.floor(cy / CHUNK_SIZE)}`;
      const bucket = getBucket(spec, chunkTag);
      if (!bucket.remap) {
        bucket.remap = new Int32Array(m.vc).fill(-1);
        touchedBuckets.push(bucket);
      }

      const vIndices = [ia, ib, ic];
      for (let k = 0; k < 3; k++) {
        const vi = vIndices[k];
        let mapped = bucket.remap[vi];
        if (mapped === -1) {
          mapped = bucket.vertCount++;
          bucket.remap[vi] = mapped;
          const p3 = vi * 3;
          const c4 = vi * 4;
          const px = xyz[p3];
          const py = xyz[p3 + 1];
          const pz = xyz[p3 + 2];
          if (spec.walkSurface) recordTerrainSample(px, py, pz);
          bucket.pos.push(px, py, pz);
          bucket.nrm.push(nrm[p3], nrm[p3 + 1], nrm[p3 + 2]);
          const r8 = rgba[c4];
          const g8 = rgba[c4 + 1];
          const b8 = rgba[c4 + 2];
          tmpCol.setRGB(r8 / 255, g8 / 255, b8 / 255, THREE.SRGBColorSpace);
          if (spec.role === 'river') {
            tmpCol.lerp(riverTintCol, 0.32);
          } else if (spec.role !== 'warm_window' && spec.role !== 'emissive_lamp') {
            const chromaSpread = Math.max(r8, g8, b8) - Math.min(r8, g8, b8);
            const isDistantLandmark = spec.role === 'prop' && (chromaSpread < 22 || py < 130 || px > 82);
            if (isDistantLandmark) {
              tmpCol.lerp(warmPlasterPaper, 0.42);
            } else {
              tmpCol.lerp(warmPaper, 0.14);
            }
          }
          bucket.col.push(tmpCol.r, tmpCol.g, tmpCol.b);
        }
        bucket.idx.push(mapped);
      }
      staticTriCount++;
    }

    for (let i = 0; i < touchedBuckets.length; i++) {
      touchedBuckets[i].remap = null;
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

  function kp_setRootCastShadow(root, enabled) {
    if (!root || !root.traverse) return;
    if (!root.userData) root.userData = {};
    const flag = Boolean(enabled);
    if (root.userData.__kpCastShadow === flag) return;
    root.userData.__kpCastShadow = flag;
    root.traverse((o) => {
      if (o && o.isMesh && o.name !== 'character-shadow-pool') {
        o.castShadow = flag;
      }
    });
  }

  const castHolders = new Set();
  const castFaceEntries = [];
  let castVisibleSummary = { count: 0, visibleCount: 0, total: 0, vibes: [] };
  if (typeof window !== 'undefined') {
    window.__kesarganjCastVisible = () => castVisibleSummary;
  }

  const castSystem = typeof createCastPopulation === 'function'
    ? createCastPopulation(scene, index, world, {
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
          if (faceRig && kp_isHumanCastRoot(root)) {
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

  const post = typeof createPaperPostPipeline === 'function'
    ? createPaperPostPipeline(renderer, paperMap)
    : null;

  if (typeof window !== 'undefined') {
    Object.defineProperty(window, '__kesarganjLook', {
      configurable: true,
      value: Object.freeze({
        style: 'paper-watercolor-slice',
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

  const direction = new THREE.Vector3();
  const shadowTarget = new THREE.Vector3(1e5, 0, 0);
  const lastSunDir = new THREE.Vector3(1e5, 0, 0);
  let lastShadowTod = -999;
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
  const cShTintGolden = new THREE.Color(0x56548a);
  const cShTintNight = new THREE.Color(0x1b2952);
  const cWarmLiftDay = new THREE.Color(0xfff6e2);
  const cWarmLiftGolden = new THREE.Color(0xfff0c8);
  const cWarmLiftNight = new THREE.Color(0x5d75a8);

  const cWinDay = new THREE.Color(0xcabca0);
  const cWinNight = new THREE.Color(0xffd274);
  const cLampDay = new THREE.Color(0xd9c89f);
  const cLampNight = new THREE.Color(0xffdf8a);

  const cGradeWarmMorning = new THREE.Color(0xffe4c6);
  const cGradeWarmDay = new THREE.Color(0xffe4be);
  const cGradeWarmGolden = new THREE.Color(0xffd798);
  const cGradeWarmNight = new THREE.Color(0x223358);

  const cGradeCoolMorning = new THREE.Color(0x8cc2e8);
  const cGradeCoolDay = new THREE.Color(0xaacae4);
  const cGradeCoolGolden = new THREE.Color(0xb6cae6);
  const cGradeCoolNight = new THREE.Color(0x16223d);

  const cGradeShMorning = new THREE.Color(0x3b6c94);
  const cGradeShDay = new THREE.Color(0x52749a);
  const cGradeShGolden = new THREE.Color(0x555686);
  const cGradeShNight = new THREE.Color(0x1c2b52);

  const cGradeHiMorning = new THREE.Color(0xfff6e4);
  const cGradeHiDay = new THREE.Color(0xfff5e0);
  const cGradeHiGolden = new THREE.Color(0xffdfa8);
  const cGradeHiNight = new THREE.Color(0x9bb6e6);

  const gradeOpts = {
    night: 0.0,
    warmHaze: new THREE.Color(0xffd798),
    coolHaze: new THREE.Color(0xb6cae6),
    gradeShadow: new THREE.Color(0x555686),
    gradeHighlight: new THREE.Color(0xffdfa8),
    sunBeam: 0.36,
    vignette: 0.22,
  };

  const castFrustum = new THREE.Frustum();
  const projScreenMatrix = new THREE.Matrix4();
  const tmpCastSphere = new THREE.Sphere(new THREE.Vector3(), 2.2);
  let previous = null;
  let eyeHeight = null;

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
    const frameStartMs = perf ? perf.beginFrame() : 0;
    renderer.info.reset();

    const dt = previous === null ? 1 / 60 : Math.max(0, Math.min(0.15, time - previous));
    previous = time;

    const maxW = 1088;
    const scale = Math.min(1.0, maxW / Math.max(1, innerWidth));
    const w = Math.max(1, Math.floor(innerWidth * scale));
    const h = Math.max(1, Math.floor(innerHeight * scale));
    if (canvas.width !== w || canvas.height !== h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    const camOverride = env?.camOverride || window.__kesarganjCycle?.getCameraOverride?.() || null;
    const p = roam.pose;
    const shotCamera = shot?.camera;
    eyeHeight = eyeHeight === null ? p[2] : THREE.MathUtils.damp(eyeHeight, p[2], 19, dt);
    const eye = camOverride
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

    const hasExplicitTod = env && Number.isFinite(env.tod);
    const tod = hasExplicitTod ? env.tod : (envConfig ? envConfig.tod : 17.0);
    if (envConfig && hasExplicitTod) envConfig.tod = tod;
    const fogMult = env && Number.isFinite(env.fog) ? Math.max(0.2, env.fog) : 1.0;

    let effNight = Math.max(0, Math.min(1, night || 0));
    let sunsetFactor = 0.0;
    let lanternGlow = 0.0;

    if (envConfig && typeof envConfig.sampleTod === 'function') {
      const k = envConfig.sampleTod(tod, todScratch);
      effNight = Math.max(effNight, k.night || 0);
      const hr = ((tod % 24) + 24) % 24;
      const goldenBand = Math.max(0, 1.0 - Math.abs(hr - 17.15) / 2.1);
      const dawnBand = Math.max(0, 1.0 - Math.abs(hr - 6.35) / 1.8);
      const morningBand = Math.max(0, 1.0 - Math.abs(hr - 7.3) / 2.8);
      const dayToMorning = morningBand * (1.0 - goldenBand) * (1.0 - effNight);
      sunsetFactor = Math.max(goldenBand, dawnBand * 0.45) * (1.0 - effNight);
      lanternGlow = Math.max(
        effNight,
        THREE.MathUtils.smoothstep(hr, 16.2, 18.6) * 0.50 +
          (hr < 6.4 ? THREE.MathUtils.smoothstep(6.4 - hr, 0, 1.8) * 0.65 : 0)
      );

      const az = k.sunAz;
      const elev = k.sunElev;
      sunDirUniform.value.set(Math.cos(az) * Math.cos(elev), Math.sin(az) * Math.cos(elev), Math.sin(elev)).normalize();
      sun.color.copy(k.sunColor).lerp(cSunMorning, dayToMorning * 0.65).lerp(cMoonLight, effNight * 0.84);
      sun.intensity = THREE.MathUtils.lerp(Math.max(0.40, k.sunIntensity * 0.94), 0.22, effNight);
      ambient.color.copy(k.ambientColor).lerp(warmPaper, 0.28 * (1.0 - effNight * 0.85));
      ambient.groundColor.copy(k.ambientGround).lerp(warmPaper, 0.36 * (1.0 - effNight * 0.88));
      ambient.intensity = THREE.MathUtils.lerp(k.ambientIntensity * 1.38, 0.68, effNight);
      bounce.intensity = THREE.MathUtils.lerp(Math.max(0.55, k.bounceIntensity * 1.15), 0.22, effNight);
      scene.fog.color.copy(k.fog).lerp(cSkyHorMorning, dayToMorning * 0.35);
      scene.fog.density = k.fogDensity * THREE.MathUtils.lerp(0.38, 0.28, effNight) * fogMult;

      skyTopU.value.copy(k.zenith).lerp(cSkyTopMorning, dayToMorning * 0.72);
      skyHorU.value.copy(k.horizon).lerp(cSkyHorMorning, dayToMorning * 0.60);
      cMid.copy(cDayMid).lerp(cMorningMid, dayToMorning).lerp(cWarmMid, goldenBand).lerp(cNightMid, effNight * 0.92);
      skyMidU.value.copy(cMid);
      skySunGlowU.value.copy(cSunGlow).lerp(cSunGlowMorning, dayToMorning * 0.75).lerp(cSunGlowNight, effNight * 0.85);

      skyNightU.value = effNight;
      skySunsetU.value = sunsetFactor;
      skyCloudTopU.value.copy(cCloudTopMorning).lerp(cCloudTopGolden, goldenBand).lerp(cCloudTopNight, effNight);
      skyCloudShadowU.value.copy(cCloudShMorning).lerp(cCloudShGolden, goldenBand).lerp(cCloudShNight, effNight);

      nightUniform.value = effNight;
      shadowTintUniform.value.copy(cShTintDay).lerp(cShTintMorning, dayToMorning).lerp(cShTintGolden, goldenBand).lerp(cShTintNight, effNight);
      warmLiftUniform.value.copy(cWarmLiftDay).lerp(cWarmLiftGolden, goldenBand).lerp(cWarmLiftNight, effNight);

      // Update split-tone color grading & warm windows/lamps smoothly across Morning / Day / Golden / Night
      gradeOpts.night = effNight;
      gradeOpts.warmHaze
        .copy(cGradeWarmDay)
        .lerp(cGradeWarmMorning, dayToMorning)
        .lerp(cGradeWarmGolden, goldenBand)
        .lerp(cGradeWarmNight, effNight);
      gradeOpts.coolHaze
        .copy(cGradeCoolDay)
        .lerp(cGradeCoolMorning, dayToMorning)
        .lerp(cGradeCoolGolden, goldenBand)
        .lerp(cGradeCoolNight, effNight);
      gradeOpts.gradeShadow
        .copy(cGradeShDay)
        .lerp(cGradeShMorning, dayToMorning)
        .lerp(cGradeShGolden, goldenBand)
        .lerp(cGradeShNight, effNight);
      gradeOpts.gradeHighlight
        .copy(cGradeHiDay)
        .lerp(cGradeHiMorning, dayToMorning)
        .lerp(cGradeHiGolden, goldenBand)
        .lerp(cGradeHiNight, effNight);
      gradeOpts.sunBeam = THREE.MathUtils.lerp(
        0.20 - dayToMorning * 0.04 + goldenBand * 0.16,
        0.0,
        effNight
      );
      gradeOpts.vignette = THREE.MathUtils.lerp(
        0.16 - dayToMorning * 0.02 + goldenBand * 0.06,
        0.32,
        effNight
      );
    }

    if (warmWindowMat) warmWindowMat.color.copy(cWinDay).lerp(cWinNight, lanternGlow);
    if (emissiveLampMat) emissiveLampMat.color.copy(cLampDay).lerp(cLampNight, lanternGlow);

    // Update sun shadow map whenever camera moves > 3m, sun direction shifts > 0.002, or TOD changes
    if (
      shadowTarget.distanceToSquared(camera.position) > 9.0 ||
      lastSunDir.distanceTo(sunDirUniform.value) > 0.002 ||
      Math.abs(tod - lastShadowTod) > 0.04
    ) {
      shadowTarget.copy(camera.position);
      lastSunDir.copy(sunDirUniform.value);
      lastShadowTod = tod;
      sun.target.position.copy(shadowTarget);
      sun.position.copy(shadowTarget).addScaledVector(sunDirUniform.value, 68);
      sun.shadow.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
    }

    timeUniform.value = time;
    wind?.update(time, dt);
    slice?.update(time, eye, dt, { tod, night: effNight, lanternGlow });

    placeNear(deck, ferry?.pose, ferry?.yaw, 0, eye);
    placeNear(witness, shot?.actor, shot?.yaw, 0, eye);

    castSystem?.update(time, dt, eye, effNight);
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    castFrustum.setFromProjectionMatrix(projScreenMatrix);

    const activeCast = [];
    const maxCastDistSq = 105 * 105;
    const nearRadiusSq = 28 * 28;
    const shadowDistSq = 36 * 36;
    for (const hObj of castHolders) {
      if (!hObj || !hObj.position) continue;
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
        activeCast.push({ hObj, d2, sortKey });
      } else {
        hObj.visible = false;
        kp_setRootCastShadow(hObj, false);
      }
    }
    activeCast.sort((a, b) => a.sortKey - b.sortKey);

    let visCount = 0;
    let shadowCount = 0;
    const visVibes = new Set();
    for (let i = 0; i < activeCast.length; i++) {
      const entry = activeCast[i];
      const show = i < 30;
      entry.hObj.visible = show;
      if (show) {
        visCount++;
        const vid = entry.hObj.userData?.vibeId || entry.hObj.userData?.vibeName;
        if (vid) visVibes.add(vid);
        const allowShadow = shadowCount < 8 && entry.d2 <= shadowDistSq;
        kp_setRootCastShadow(entry.hObj, allowShadow);
        if (allowShadow) shadowCount++;
      } else {
        kp_setRootCastShadow(entry.hObj, false);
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

    if (post) {
      post.render(scene, camera, time, sunDirUniform.value, gradeOpts);
    } else {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    }

    perf?.endFrame(frameStartMs);
  };
}
