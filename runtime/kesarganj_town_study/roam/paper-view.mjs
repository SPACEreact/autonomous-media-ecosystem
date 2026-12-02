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

  const paperMap = paperTex ? paperTex.coldPressPaper : null;
  const sky = typeof createWatercolorSky === 'function'
    ? createWatercolorSky(sunDirUniform, timeUniform, paperMap)
    : null;
  if (sky) scene.add(sky);

  const skyTopU = sky ? sky.material.uniforms.uTopColor : { value: new THREE.Color(0x7daee0) };
  const skyMidU = sky ? sky.material.uniforms.uMidColor : { value: new THREE.Color(0xd8b4cc) };
  const skyHorU = sky ? sky.material.uniforms.uHorizonColor : { value: new THREE.Color(0xf7b888) };
  const skySunGlowU = sky ? sky.material.uniforms.uSunGlowColor : { value: new THREE.Color(0xffe09c) };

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
  sun.shadow.bias = -0.0006;
  sun.shadow.autoUpdate = false;
  scene.add(sun, sun.target);

  // Build role materials via createWatercolorMaterial (#75)
  const edgeMap = turnoff ? turnoff.texture : null;
  const edgeBounds = turnoff ? turnoff.bounds : new THREE.Vector4(16, 0, 150, 210);

  function makeRoleMaterial(role) {
    if (role === 'warm_window') {
      return new THREE.MeshBasicMaterial({ color: 0xffd27a, toneMapped: false, side: THREE.DoubleSide });
    }
    if (role === 'emissive_lamp') {
      return new THREE.MeshBasicMaterial({ color: 0xffdf8a, toneMapped: false, side: THREE.DoubleSide });
    }
    if (typeof createWatercolorMaterial === 'function') {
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
      const matRole = role === 'ridge' ? 'ground' : role;
      return createWatercolorMaterial({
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
        timeUniform,
      });
    }
    return new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  }

  // Batch & slice-cull index.objects into <= 12 static draw calls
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
    if (m.flag === 1) return null; // Far-south river water outside Turnoff vertical slice

    const isRidge = m.name.startsWith('Distant ridge') || m.name.startsWith('South ridge');
    const isTerrain = groundNames.has(m.name) || roadNames.has(m.name);

    if (!isRidge && !isTerrain && m.flag !== 4 && m.bounds && m.bounds[1][1] < 112) {
      return null;
    }
    if (m.flag === 4 && m.bounds && (m.bounds[1][0] < 14 || m.bounds[0][0] > 86 || m.bounds[1][1] < 100 || m.bounds[0][1] > 196)) {
      return null;
    }

    if (m.name === 'warm windows' || m.flag === 9) {
      return { role: 'warm_window', castShadow: false, receiveShadow: false, filterMode: 'prop' };
    }
    if (m.flag === 8) {
      return { role: 'emissive_lamp', castShadow: false, receiveShadow: false, filterMode: 'prop' };
    }
    if (isRidge) {
      return { role: 'ridge', castShadow: false, receiveShadow: false, filterMode: 'none' };
    }
    if (roadNames.has(m.name)) {
      return { role: 'road', castShadow: false, receiveShadow: true, filterMode: 'terrain' };
    }
    if (groundNames.has(m.name)) {
      return { role: 'ground', castShadow: false, receiveShadow: true, filterMode: 'terrain' };
    }
    if (plasterSet.has(m.name)) {
      return { role: 'plaster', castShadow: true, receiveShadow: true, filterMode: 'prop' };
    }
    if (roofSet.has(m.name)) {
      return { role: 'roof', castShadow: true, receiveShadow: true, filterMode: 'prop' };
    }
    if (m.flag === 4) {
      return { role: 'bark', castShadow: true, receiveShadow: true, filterMode: 'bark' };
    }
    if (m.flag === 3 || m.name === 'Turnoff boulders' || m.name === 'Ghat shore path') {
      return { role: 'stone', castShadow: false, receiveShadow: true, filterMode: 'prop' };
    }
    return { role: 'prop', castShadow: false, receiveShadow: true, filterMode: 'prop' };
  }

  const buckets = new Map();
  function getBucket(spec) {
    const key = `${spec.role}:${spec.castShadow ? 1 : 0}:${spec.receiveShadow ? 1 : 0}`;
    let b = buckets.get(key);
    if (!b) {
      b = {
        spec,
        pos: [],
        nrm: [],
        col: [],
        idx: [],
        vertCount: 0,
      };
      buckets.set(key, b);
    }
    return b;
  }

  const tmpCol = new THREE.Color();
  const warmPaper = new THREE.Color(0xfaf4e8);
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

    const bucket = getBucket(spec);
    const remap = new Int32Array(m.vc).fill(-1);
    const yCut = spec.filterMode === 'terrain' ? 100 : (spec.filterMode === 'bark' ? 100 : (spec.filterMode === 'prop' ? 112 : -1e9));
    const isBarkFilter = spec.filterMode === 'bark';
    const tintMix = spec.role === 'warm_window' || spec.role === 'emissive_lamp' ? 0.0 : 0.14;

    for (let t = 0; t + 2 < tri.length; t += 3) {
      const ia = tri[t];
      const ib = tri[t + 1];
      const ic = tri[t + 2];
      if (yCut > -1e8) {
        const ya = xyz[ia * 3 + 1];
        const yb = xyz[ib * 3 + 1];
        const yc = xyz[ic * 3 + 1];
        if (ya < yCut && yb < yCut && yc < yCut) continue;
        if (isBarkFilter) {
          const cy = (ya + yb + yc) / 3;
          const cx = (xyz[ia * 3] + xyz[ib * 3] + xyz[ic * 3]) / 3;
          if (cx < 14 || cx > 86 || cy < 100 || cy > 196) continue;
        }
      }

      const vIndices = [ia, ib, ic];
      for (let k = 0; k < 3; k++) {
        const vi = vIndices[k];
        let mapped = remap[vi];
        if (mapped === -1) {
          mapped = bucket.vertCount++;
          remap[vi] = mapped;
          const p3 = vi * 3;
          const c4 = vi * 4;
          bucket.pos.push(xyz[p3], xyz[p3 + 1], xyz[p3 + 2]);
          bucket.nrm.push(nrm[p3], nrm[p3 + 1], nrm[p3 + 2]);
          tmpCol.setRGB(rgba[c4] / 255, rgba[c4 + 1] / 255, rgba[c4 + 2] / 255, THREE.SRGBColorSpace);
          if (tintMix > 0) tmpCol.lerp(warmPaper, tintMix);
          bucket.col.push(tmpCol.r, tmpCol.g, tmpCol.b);
        }
        bucket.idx.push(mapped);
      }
      staticTriCount++;
    }
  }

  for (const [key, b] of buckets.entries()) {
    if (!b.idx.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    geo.setIndex(b.idx);
    const meshObj = new THREE.Mesh(geo, makeRoleMaterial(b.spec.role));
    meshObj.name = `paper-static-${key}`;
    meshObj.castShadow = b.spec.castShadow;
    meshObj.receiveShadow = b.spec.receiveShadow;
    scene.add(meshObj);
    staticMeshCount++;
  }

  // Turnoff Paper + Watercolor Hero Slice (trees, cut-paper grass/flowerbeds, curbs, clothesline, boulders, smoke, leaves)
  const slice = typeof buildPaperTurnoffSlice === 'function'
    ? buildPaperTurnoffSlice(
        scene,
        index,
        buffer,
        turnoff,
        paperTex,
        wind,
        sunDirUniform,
        { skyTop: skyTopU, skyHorizon: skyHorU },
        timeUniform
      )
    : null;

  // Cast population (distance-culled to Turnoff slice <= 58m)
  const castHolders = new Set();
  const castSystem = typeof createCastPopulation === 'function'
    ? createCastPopulation(scene, index, world, {
        waterTime: timeUniform,
        sunDirUniform,
        applyCastWatercolor: (root) => (slice ? slice.styleCharacterRoot(root) : root),
        enhanceCastRoot: (root) => {
          if (root) castHolders.add(root);
          return slice ? slice.styleCharacterRoot(root) : root;
        },
      })
    : null;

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
  const cNightMid = new THREE.Color(0x1f2b48);
  const cSunGlow = new THREE.Color(0xffe09c);
  const cSunGlowNight = new THREE.Color(0x526b9c);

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

    const maxW = 1152;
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

    if (envConfig && typeof envConfig.sampleTod === 'function') {
      const k = envConfig.sampleTod(tod, todScratch);
      const effNight = Math.max(night || 0, k.night || 0);
      const az = k.sunAz;
      const elev = k.sunElev;
      sunDirUniform.value.set(Math.cos(az) * Math.cos(elev), Math.sin(az) * Math.cos(elev), Math.sin(elev)).normalize();
      sun.color.copy(k.sunColor);
      sun.intensity = Math.max(0.40, k.sunIntensity * 0.94);
      ambient.color.copy(k.ambientColor).lerp(warmPaper, 0.28);
      ambient.groundColor.copy(k.ambientGround).lerp(warmPaper, 0.36);
      ambient.intensity = k.ambientIntensity * 1.38;
      bounce.intensity = Math.max(0.55, k.bounceIntensity * 1.15);
      scene.fog.color.copy(k.fog);
      scene.fog.density = k.fogDensity * 0.40 * fogMult;

      skyTopU.value.copy(k.zenith);
      skyHorU.value.copy(k.horizon);
      cMid.copy(cWarmMid).lerp(cNightMid, effNight * 0.88);
      if (effNight < 0.25 && Math.abs(tod - 14.5) < 2.0) {
        cMid.lerp(k.zenith, 0.45);
      }
      skyMidU.value.copy(cMid);
      skySunGlowU.value.copy(cSunGlow).lerp(cSunGlowNight, effNight * 0.85);
    }

    // Update sun shadow map ONLY when camera moves > 3.5m or sun direction shifts noticeably
    if (
      shadowTarget.distanceToSquared(camera.position) > 12.25 ||
      lastSunDir.distanceToSquared(sunDirUniform.value) > 0.004
    ) {
      shadowTarget.copy(camera.position);
      lastSunDir.copy(sunDirUniform.value);
      sun.target.position.copy(shadowTarget);
      sun.position.copy(shadowTarget).addScaledVector(sunDirUniform.value, 68);
      sun.shadow.needsUpdate = true;
    }

    timeUniform.value = time;
    wind?.update(time, dt);
    slice?.update(time, eye, dt);

    placeNear(deck, ferry?.pose, ferry?.yaw, 0, eye);
    placeNear(witness, shot?.actor, shot?.yaw, 0, eye);

    castSystem?.update(time, dt, eye, night);
    const activeSliceCast = [];
    for (const hObj of castHolders) {
      if (!hObj || !hObj.position) continue;
      const hx = hObj.position.x;
      const hy = hObj.position.y;
      if (hx >= 32 && hx <= 68 && hy >= 142 && hy <= 182) {
        const d2 = (hx - eye[0]) * (hx - eye[0]) + (hy - eye[1]) * (hy - eye[1]);
        activeSliceCast.push({ hObj, d2 });
      } else {
        hObj.visible = false;
      }
    }
    if (activeSliceCast.length > 8) {
      activeSliceCast.sort((a, b) => a.d2 - b.d2);
    }
    for (let i = 0; i < activeSliceCast.length; i++) {
      activeSliceCast[i].hObj.visible = i < 8;
    }

    if (post) {
      post.render(scene, camera, time, sunDirUniform.value);
    } else {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    }

    perf?.endFrame(frameStartMs);
  };
}
