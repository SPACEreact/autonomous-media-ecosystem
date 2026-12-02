// Restrained, believable ambient life for Kesarganj (Z-up, quality-scaled via envConfig.preset.ambientParticles).
// Plain-script module (no import/export, no external fetches, no closing script tags) bundled by pack.py and lookdev_server.py.

function buildAmbientLife(scene, index, world, wind, atlases, envConfig) {
  const group = new THREE.Group();
  group.name = 'ambient-life-group';
  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return function next() {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rng = makeRng(90421);

  function sampleWindSafe(x, y, z, t) {
    if (wind && typeof wind.sampleWind === 'function') {
      return wind.sampleWind(x, y, z, t);
    }
    const gust = 0.35 + 0.15 * Math.sin(t * 0.8 + x * 0.12);
    return [gust * 0.9, gust * 0.4, 0.04 * Math.sin(t * 1.3 + y * 0.2)];
  }

  function resolveBudget(preset) {
    if (preset && Number.isFinite(preset.ambientParticles)) {
      return Math.max(40, Math.min(480, preset.ambientParticles));
    }
    if (envConfig && envConfig.preset && Number.isFinite(envConfig.preset.ambientParticles)) {
      return Math.max(40, Math.min(480, envConfig.preset.ambientParticles));
    }
    return 260;
  }

  const sharedTime = { value: 0.0 };
  const sharedNight = { value: 0.0 };
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  // ---------------------------------------------------------------------------
  // 1. Falling Golden / Amber Leaves (InstancedMesh, 1 draw call)
  // ---------------------------------------------------------------------------
  const MAX_LEAVES = 110;
  const leafGeo = new THREE.BufferGeometry();
  {
    // Tapered curved leaf blade (Z-up, 6 verts, 4 tris)
    const verts = new Float32Array([
      -0.065,  0.000,  0.004,
       0.000, -0.028, -0.006,
       0.000,  0.000,  0.004,
       0.000,  0.028, -0.006,
       0.065,  0.000,  0.002,
    ]);
    const idx = [0, 1, 2, 0, 2, 3, 2, 1, 4, 3, 2, 4];
    leafGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    leafGeo.setIndex(idx);
    leafGeo.computeVertexNormals();
  }
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0x452b08),
    emissiveIntensity: 0.24,
    roughness: 0.72,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, MAX_LEAVES);
  leafMesh.frustumCulled = false;
  leafMesh.userData.noNormalInk = true;
  group.add(leafMesh);

  const leafPalette = [0xe8b242, 0xd88c28, 0xf2c858, 0xc87424, 0xb89c3e];
  const leaves = [];
  for (let i = 0; i < MAX_LEAVES; i++) {
    const isHeroTurnoff = i < Math.floor(MAX_LEAVES * 0.45);
    const lx = isHeroTurnoff ? (38 + rng() * 26) : (40 + rng() * 60);
    const ly = isHeroTurnoff ? (142 + rng() * 34) : (60 + rng() * 115);
    const lz = (isHeroTurnoff ? 5.8 : 4.0) + rng() * 7.5;
    leaves.push({
      hero: isHeroTurnoff,
      x: lx,
      y: ly,
      z: lz,
      rx: rng() * Math.PI * 2,
      ry: rng() * Math.PI * 2,
      rz: rng() * Math.PI * 2,
      spinX: (rng() - 0.5) * 3.2,
      spinY: (rng() - 0.5) * 2.8,
      spinZ: (rng() - 0.5) * 2.4,
      fallRate: 0.42 + rng() * 0.34,
      phase: rng() * Math.PI * 2,
      scale: 0.85 + rng() * 0.65,
      age: rng(),
      life: 6.5 + rng() * 5.5,
    });
    tmpColor.setHex(leafPalette[i % leafPalette.length], THREE.SRGBColorSpace);
    leafMesh.setColorAt(i, tmpColor);
  }
  if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;

  // ---------------------------------------------------------------------------
  // 2. Soft Rising White Chimney Smoke Wisps (InstancedMesh billboards, 1 draw call)
  // ---------------------------------------------------------------------------
  function makeSmokeTexture() {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    if (!g) return null;
    g.clearRect(0, 0, 64, 64);
    const lobes = [
      [32, 32, 26, 0.34],
      [25, 29, 17, 0.24],
      [39, 30, 16, 0.22],
      [31, 39, 18, 0.20],
    ];
    for (const [cx, cy, r, a] of lobes) {
      const grad = g.createRadialGradient(cx, cy, 1, cx, cy, r);
      grad.addColorStop(0.0, `rgba(255, 255, 255, ${a})`);
      grad.addColorStop(0.55, `rgba(255, 255, 255, ${a * 0.50})`);
      grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  const MAX_SMOKE = 72;
  const smokeGeo = new THREE.PlaneGeometry(1, 1);
  const smokeAlphaArr = new Float32Array(MAX_SMOKE);
  smokeGeo.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(smokeAlphaArr, 1));

  const smokeTex = makeSmokeTexture();
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: smokeTex,
    transparent: true,
    opacity: 1.0,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  smokeMat.customProgramCacheKey = () => 'ambient-chimney-smoke-v2';
  smokeMat.onBeforeCompile = (shader) => {
    shader.uniforms.uSmokeNight = sharedNight;
    shader.vertexShader =
      'attribute float aAlpha;\nvarying float vSmokeAlpha;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSmokeAlpha = aAlpha;');
    shader.fragmentShader =
      'uniform float uSmokeNight;\nvarying float vSmokeAlpha;\n' +
      shader.fragmentShader.replace(
        '#include <alphatest_fragment>',
        `#include <alphatest_fragment>
        diffuseColor.rgb = mix(vec3(1.58, 1.48, 1.36), vec3(0.68, 0.76, 0.92), uSmokeNight);
        diffuseColor.a *= vSmokeAlpha;`
      );
  };
  const smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, MAX_SMOKE);
  smokeMesh.frustumCulled = false;
  smokeMesh.renderOrder = 18;
  smokeMesh.userData.noNormalInk = true;
  group.add(smokeMesh);

  // Chimney world coordinates derived from house_plan + custom_houses.py
  function resolveHouseChimney(profile, fallback) {
    const houses = Array.isArray(index && index.houses) ? index.houses : [];
    const h = houses.find((it) => it.profile === profile);
    if (!h) return fallback;
    const ca = Math.cos(h.angle || 0), sa = Math.sin(h.angle || 0);
    const w = h.width || 4.5, d = h.depth || 4.5;
    if (profile === 'blue-balcony') {
      const u = -w * 0.32, v = d * 0.32;
      return [h.pose[0] + u * ca - v * sa, h.pose[1] + u * sa + v * ca, h.pose[2] + 7.32];
    }
    if (profile === 'tile-cottage') {
      const u = -w * 0.26, v = -d * 0.16;
      return [h.pose[0] + u * ca - v * sa, h.pose[1] + u * sa + v * ca, h.pose[2] + 5.22];
    }
    return fallback;
  }

  const chimneys = [
    { pos: resolveHouseChimney('blue-balcony', [46.30, 158.38, 12.88]), weight: 0.48, scale: 0.95 },
    { pos: resolveHouseChimney('tile-cottage', [45.08, 164.06, 10.78]), weight: 0.14, scale: 0.72 },
    { pos: [35.05, 143.35, 11.72], weight: 0.14, scale: 0.80 }, // spire-cottage
    { pos: [73.85, 88.85, 7.92], weight: 0.14, scale: 0.76 },   // twin-cottage
    { pos: [72.00, 92.20, 5.35], weight: 0.10, scale: 0.62 },   // Kabir's tapri stove
  ];

  const smokePuffs = [];
  for (let i = 0; i < MAX_SMOKE; i++) {
    // Assign chimney proportionally so blue-balcony always gets rich wisps
    let acc = 0;
    const rPick = (i + 0.5) / MAX_SMOKE;
    let chIdx = 0;
    for (let c = 0; c < chimneys.length; c++) {
      acc += chimneys[c].weight;
      if (rPick <= acc || c === chimneys.length - 1) {
        chIdx = c;
        break;
      }
    }
    const ch = chimneys[chIdx];
    smokePuffs.push({
      chIdx,
      age: rng(),
      life: 4.0 + rng() * 2.4,
      riseSpeed: 0.74 + rng() * 0.34,
      baseScale: ch.scale * (0.24 + rng() * 0.12),
      roll: rng() * Math.PI * 2,
      rollSpeed: (rng() - 0.5) * 0.45,
      jitterX: (rng() - 0.5) * 0.10,
      jitterY: (rng() - 0.5) * 0.10,
      x: ch.pos[0],
      y: ch.pos[1],
      z: ch.pos[2],
    });
    tmpColor.setHex(0xffffff, THREE.SRGBColorSpace);
    smokeMesh.setColorAt(i, tmpColor);
  }
  if (smokeMesh.instanceColor) smokeMesh.instanceColor.needsUpdate = true;

  // ---------------------------------------------------------------------------
  // 3. Gentle Painted Butterflies Fluttering Over Flowers (InstancedMesh, 1 draw call)
  // ---------------------------------------------------------------------------
  const MAX_BUTTERFLIES = 42;
  const bflyGeo = new THREE.BufferGeometry();
  {
    // 2 wings (hinged along X=0, Y=fore-aft, Z=0)
    const verts = new Float32Array([
      // Left wing
       0.000,  0.024, 0.0,  -0.056,  0.046, 0.0,  -0.044, -0.028, 0.0,
       0.000,  0.024, 0.0,  -0.044, -0.028, 0.0,   0.000, -0.024, 0.0,
      // Right wing
       0.000,  0.024, 0.0,   0.044, -0.028, 0.0,   0.056,  0.046, 0.0,
       0.000,  0.024, 0.0,   0.000, -0.024, 0.0,   0.044, -0.028, 0.0,
    ]);
    bflyGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    bflyGeo.computeVertexNormals();
  }
  const bflyPhaseArr = new Float32Array(MAX_BUTTERFLIES);
  bflyGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(bflyPhaseArr, 1));

  const bflyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0x3a2810),
    emissiveIntensity: 0.25,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  bflyMat.customProgramCacheKey = () => 'ambient-butterfly-flap';
  bflyMat.onBeforeCompile = (shader) => {
    shader.uniforms.uLifeTime = sharedTime;
    shader.vertexShader =
      'attribute float aPhase;\nuniform float uLifeTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float bfFlap = sin(uLifeTime * 13.5 + aPhase * 6.28318) * 0.98;
        float bfSpan = abs(transformed.x);
        float bfSign = transformed.x >= 0.0 ? 1.0 : -1.0;
        transformed.x = bfSign * bfSpan * cos(bfFlap);
        transformed.z += bfSpan * sin(bfFlap);`
      );
  };
  const bflyMesh = new THREE.InstancedMesh(bflyGeo, bflyMat, MAX_BUTTERFLIES);
  bflyMesh.frustumCulled = false;
  bflyMesh.userData.noNormalInk = true;
  group.add(bflyMesh);

  const flowerAnchors = [
    [48.5, 167.2, 6.25], // Pink cottage north flowerbed
    [49.4, 163.4, 5.95], // Pink cottage east flowerbed
    [45.5, 168.4, 6.20], // Pink cottage NW corner
    [58.6, 167.0, 5.55], // Turnoff left wildflowers
    [56.2, 160.5, 5.15], // Turnoff left verge
    [41.5, 126.8, 5.45], // Watchtower garden
    [71.6, 96.2, 3.25],  // Kabir's tapri
    [64.8, 62.5, 2.30],  // Ghat wildflowers
    [125.5, 67.8, 5.20], // Temple ascent
  ];
  const bflyPalette = [0xf59e2e, 0xffe468, 0x8cc8f8, 0xf8eed0, 0xe86c88];
  const butterflies = [];
  for (let i = 0; i < MAX_BUTTERFLIES; i++) {
    const a = flowerAnchors[i % flowerAnchors.length];
    bflyPhaseArr[i] = rng();
    butterflies.push({
      ax: a[0] + (rng() - 0.5) * 1.4,
      ay: a[1] + (rng() - 0.5) * 1.4,
      az: a[2] + rng() * 0.55,
      rx: 0.45 + rng() * 0.85,
      ry: 0.45 + rng() * 0.85,
      speed: 0.75 + rng() * 0.85,
      phase: rng() * Math.PI * 2,
      scale: 0.85 + rng() * 0.45,
    });
    tmpColor.setHex(bflyPalette[i % bflyPalette.length], THREE.SRGBColorSpace);
    bflyMesh.setColorAt(i, tmpColor);
  }
  if (bflyMesh.instanceColor) bflyMesh.instanceColor.needsUpdate = true;

  // ---------------------------------------------------------------------------
  // 4. Distant Circling Birds High Above River & Temple (InstancedMesh, 1 draw call)
  // ---------------------------------------------------------------------------
  const MAX_BIRDS = 24;
  const birdGeo = new THREE.BufferGeometry();
  {
    // Tapered soaring gull/kite silhouette (Z-up, +Y forward, X wingspan)
    const verts = new Float32Array([
      // Body & tail
       0.00,  0.18, 0.00,  -0.04, -0.02, 0.00,   0.04, -0.02, 0.00,
       0.00, -0.18, 0.00,   0.04, -0.02, 0.00,  -0.04, -0.02, 0.00,
      // Left wing
      -0.04,  0.04, 0.00,  -0.34, -0.04, 0.02,  -0.04, -0.05, 0.00,
      // Right wing
       0.04,  0.04, 0.00,   0.04, -0.05, 0.00,   0.34, -0.04, 0.02,
    ]);
    birdGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    birdGeo.computeVertexNormals();
  }
  const birdPhaseArr = new Float32Array(MAX_BIRDS);
  birdGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(birdPhaseArr, 1));

  const birdMat = new THREE.MeshStandardMaterial({
    color: 0x3b3532,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  birdMat.customProgramCacheKey = () => 'ambient-circling-bird';
  birdMat.onBeforeCompile = (shader) => {
    shader.uniforms.uLifeTime = sharedTime;
    shader.vertexShader =
      'attribute float aPhase;\nuniform float uLifeTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float bCycle = fract(uLifeTime * 0.18 + aPhase);
        float bFlapEnv = smoothstep(0.0, 0.12, bCycle) * (1.0 - smoothstep(0.32, 0.45, bCycle));
        float bSpan = max(0.0, abs(transformed.x) - 0.04);
        float bAngle = sin(uLifeTime * 9.5 + aPhase * 12.56) * 0.42 * bFlapEnv + 0.08 * (1.0 - bFlapEnv);
        transformed.z += bSpan * sin(bAngle);`
      );
  };
  const birdMesh = new THREE.InstancedMesh(birdGeo, birdMat, MAX_BIRDS);
  birdMesh.frustumCulled = false;
  birdMesh.userData.noNormalInk = true;
  group.add(birdMesh);

  const birdCircles = [
    [92, 66, 23, 18, 25.5],   // Over river & ghat
    [129, 72, 16, 14, 28.5],  // High above temple shikhara
    [102, 108, 22, 19, 27.0], // Mid river valley
    [28, 134, 20, 16, 30.0],  // Distant west forest / behind watchtower
  ];
  const birds = [];
  for (let i = 0; i < MAX_BIRDS; i++) {
    const bc = birdCircles[i % birdCircles.length];
    birdPhaseArr[i] = rng();
    birds.push({
      cx: bc[0] + (rng() - 0.5) * 6,
      cy: bc[1] + (rng() - 0.5) * 6,
      rx: bc[2] * (0.75 + rng() * 0.45),
      ry: bc[3] * (0.75 + rng() * 0.45),
      z: bc[4] + (rng() - 0.5) * 6.0,
      speed: (0.11 + rng() * 0.07) * (i % 2 ? 1 : -1),
      phase: rng() * Math.PI * 2,
      scale: 0.90 + rng() * 0.45,
    });
  }

  // ---------------------------------------------------------------------------
  // 5. Warm Sunlit Drifting Dust Motes + Subtle Dusk Bank Fireflies (1 Points draw call)
  // ---------------------------------------------------------------------------
  const MAX_MOTES = 180;
  const motePos = new Float32Array(MAX_MOTES * 3);
  const moteSeed = new Float32Array(MAX_MOTES * 4);
  const fireflyBanks = [
    [26.0, 98.0, 4.7],   // Forest pond
    [30.0, 115.0, 4.9],  // Forest grove
    [66.5, 59.5, 2.1],   // Riverbank ghat
    [151.0, 109.0, 3.6], // East pond
    [58.5, 160.0, 5.2],  // Damp turnoff meadow
  ];
  for (let i = 0; i < MAX_MOTES; i++) {
    const isFirefly = i >= Math.floor(MAX_MOTES * 0.65);
    moteSeed[i * 4] = rng();
    moteSeed[i * 4 + 1] = rng();
    moteSeed[i * 4 + 2] = isFirefly ? (1.0 + (i % fireflyBanks.length) * 0.1) : 0.0;
    moteSeed[i * 4 + 3] = rng();
    if (isFirefly) {
      const b = fireflyBanks[i % fireflyBanks.length];
      motePos[i * 3] = b[0] + (rng() - 0.5) * 7.5;
      motePos[i * 3 + 1] = b[1] + (rng() - 0.5) * 7.5;
      motePos[i * 3 + 2] = b[2] + rng() * 1.8;
    }
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeed, 4));

  const windDirUniform = wind && wind.uniforms && wind.uniforms.uWindDir
    ? wind.uniforms.uWindDir
    : { value: new THREE.Vector2(0.91, 0.41) };

  const moteMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: {
      uCamPos: { value: new THREE.Vector3(52, 174, 7.8) },
      uTime: sharedTime,
      uNight: sharedNight,
      uWindDir: windDirUniform,
    },
    vertexShader: `
      uniform vec3 uCamPos;
      uniform float uTime, uNight;
      uniform vec2 uWindDir;
      attribute vec4 aSeed;
      varying float vFade, vKind, vSeed;
      void main() {
        float isFirefly = step(0.5, aSeed.z);
        vKind = isFirefly;
        vSeed = aSeed.w;
        vec3 worldPos;
        float alpha = 1.0;
        if (isFirefly < 0.5) {
          vec3 box = vec3(22.0, 22.0, 9.0);
          vec2 windDrift = uWindDir * (uTime * (0.22 + 0.14 * aSeed.w));
          vec3 drift = vec3(
            windDrift.x + sin(uTime * 0.42 + aSeed.y * 6.2831) * 0.55,
            windDrift.y + cos(uTime * 0.36 + aSeed.x * 6.2831) * 0.55,
            sin(uTime * 0.55 + aSeed.w * 6.2831) * 0.45 + uTime * 0.03
          );
          vec3 rel = fract((aSeed.xyz * box + drift - uCamPos) / box) * box - box * 0.5;
          worldPos = uCamPos + rel;
          float edgeFade = smoothstep(11.0, 7.0, max(abs(rel.x), abs(rel.y))) * smoothstep(4.5, 2.4, abs(rel.z));
          float nearFade = smoothstep(0.65, 2.2, length(rel));
          float shimmer = 0.55 + 0.45 * sin(uTime * 1.5 + aSeed.w * 19.0);
          alpha = edgeFade * nearFade * shimmer * mix(0.46, 0.10, smoothstep(0.25, 0.85, uNight));
        } else {
          float phase = aSeed.w * 6.28318;
          worldPos = position + vec3(
            sin(uTime * 0.65 + phase) * 0.85,
            cos(uTime * 0.58 + phase * 1.3) * 0.85,
            sin(uTime * 0.95 + phase * 0.7) * 0.35
          );
          float distFade = 1.0 - smoothstep(18.0, 42.0, distance(uCamPos, worldPos));
          float pulse = pow(0.5 + 0.5 * sin(uTime * (1.8 + aSeed.x * 0.9) + phase), 2.2);
          alpha = distFade * pulse * smoothstep(0.16, 0.65, uNight) * 0.92;
        }
        vFade = alpha;
        vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
        gl_Position = projectionMatrix * mvPos;
        float baseSz = mix(20.0 + 14.0 * aSeed.w, 34.0 + 18.0 * aSeed.w, isFirefly);
        gl_PointSize = clamp(baseSz / max(1.2, -mvPos.z), 1.5, 11.0);
      }
    `,
    fragmentShader: `
      varying float vFade, vKind, vSeed;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float r = length(d) * 2.0;
        if (r > 1.0) discard;
        float glow = pow(max(0.0, 1.0 - r), 2.2);
        vec3 dustCol = mix(vec3(1.16, 0.92, 0.50), vec3(1.24, 1.04, 0.66), vSeed);
        vec3 fireflyCol = mix(vec3(0.95, 1.28, 0.44), vec3(1.25, 0.96, 0.36), vSeed);
        vec3 col = mix(dustCol, fireflyCol, vKind);
        gl_FragColor = vec4(col, glow * vFade);
        #include <colorspace_fragment>
      }
    `,
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.frustumCulled = false;
  motePoints.renderOrder = 38;
  motePoints.userData.noNormalInk = true;
  group.add(motePoints);

  // ---------------------------------------------------------------------------
  // 6. Quality Scaling & Zero-Alloc Update Loop
  // ---------------------------------------------------------------------------
  let activeLeaves = MAX_LEAVES;
  let activeSmoke = MAX_SMOKE;
  let activeButterflies = MAX_BUTTERFLIES;
  let activeBirds = MAX_BIRDS;
  let activeMotes = MAX_MOTES;
  let currentQuality = (envConfig && envConfig.preset && envConfig.preset.name) || 'high';

  function setQuality(preset) {
    const budget = resolveBudget(preset);
    if (preset && preset.name) currentQuality = preset.name;
    activeLeaves = Math.max(16, Math.min(MAX_LEAVES, Math.round(budget * 0.26)));
    activeSmoke = Math.max(14, Math.min(MAX_SMOKE, Math.round(budget * 0.18)));
    activeButterflies = Math.max(6, Math.min(MAX_BUTTERFLIES, Math.round(budget * 0.11)));
    activeBirds = Math.max(6, Math.min(MAX_BIRDS, Math.round(6 + budget * 0.045)));
    activeMotes = Math.max(36, Math.min(MAX_MOTES, Math.round(budget * 0.42)));

    leafMesh.count = activeLeaves;
    smokeMesh.count = activeSmoke;
    bflyMesh.count = activeButterflies;
    birdMesh.count = activeBirds;
    moteGeo.setDrawRange(0, activeMotes);
  }
  setQuality(envConfig && envConfig.preset ? envConfig.preset : null);

  const camVec = new THREE.Vector3(52, 174, 7.8);
  const upAxisVec = new THREE.Vector3(0, 0, 1);
  const lookVec = new THREE.Vector3();
  const rightVec = new THREE.Vector3();
  const billUpVec = new THREE.Vector3();
  const rotMat = new THREE.Matrix4();
  const qBill = new THREE.Quaternion();
  const qRoll = new THREE.Quaternion();

  function update(time = 0, dt = 1 / 60, camPos = null, night = 0) {
    const stepDt = Math.max(0.001, Math.min(0.08, Number.isFinite(dt) ? dt : 1 / 60));
    sharedTime.value = time;
    sharedNight.value = Math.max(0, Math.min(1, Number.isFinite(night) ? night : 0));

    if (camPos) {
      if (Array.isArray(camPos)) camVec.set(camPos[0], camPos[1], camPos[2]);
      else camVec.copy(camPos);
    }
    moteMat.uniforms.uCamPos.value.copy(camVec);

    // 1. Update falling leaves
    for (let i = 0; i < activeLeaves; i++) {
      const lf = leaves[i];
      lf.age += stepDt / lf.life;
      if (lf.age >= 1.0 || lf.z < 1.2) {
        lf.age = 0.0;
        if (lf.hero) {
          lf.x = 38 + rng() * 26;
          lf.y = 142 + rng() * 34;
          lf.z = 10.5 + rng() * 3.5;
        } else {
          lf.x = camVec.x + (rng() - 0.5) * 32;
          lf.y = camVec.y + (rng() - 0.5) * 32;
          lf.z = camVec.z + 2.5 + rng() * 6.5;
        }
      }
      const wv = sampleWindSafe(lf.x, lf.y, lf.z, time);
      lf.x += (wv[0] * 1.15 + Math.sin(time * 1.6 + lf.phase) * 0.28) * stepDt;
      lf.y += (wv[1] * 1.15 + Math.cos(time * 1.4 + lf.phase * 1.3) * 0.28) * stepDt;
      lf.z += (-lf.fallRate + wv[2] * 0.45 + Math.sin(time * 2.2 + lf.phase) * 0.12) * stepDt;
      lf.rx += lf.spinX * stepDt;
      lf.ry += lf.spinY * stepDt;
      lf.rz += lf.spinZ * stepDt;

      const lifeFade = Math.min(1, lf.age * 5.0) * Math.min(1, (1.0 - lf.age) * 4.5);
      dummy.position.set(lf.x, lf.y, lf.z);
      dummy.rotation.set(lf.rx, lf.ry, lf.rz);
      dummy.scale.setScalar(lf.scale * Math.max(0.01, lifeFade));
      dummy.updateMatrix();
      leafMesh.setMatrixAt(i, dummy.matrix);
    }
    leafMesh.instanceMatrix.needsUpdate = true;

    // 2. Update chimney smoke wisps (camera-facing billboards)
    const attrAlpha = smokeGeo.attributes.aAlpha;
    for (let i = 0; i < activeSmoke; i++) {
      const sp = smokePuffs[i];
      sp.age += stepDt / sp.life;
      if (sp.age >= 1.0) {
        sp.age = 0.0;
        const ch = chimneys[sp.chIdx];
        sp.x = ch.pos[0] + sp.jitterX;
        sp.y = ch.pos[1] + sp.jitterY;
        sp.z = ch.pos[2];
      }
      const wv = sampleWindSafe(sp.x, sp.y, sp.z, time);
      sp.x += wv[0] * 0.60 * stepDt;
      sp.y += wv[1] * 0.60 * stepDt;
      sp.z += (sp.riseSpeed + wv[2] * 0.25) * stepDt;
      sp.roll += sp.rollSpeed * stepDt;

      // Billboard orientation toward camVec
      lookVec.set(camVec.x - sp.x, camVec.y - sp.y, camVec.z - sp.z);
      const len = lookVec.length() || 1.0;
      lookVec.divideScalar(len);
      rightVec.crossVectors(upAxisVec, lookVec);
      if (rightVec.lengthSq() < 1e-4) rightVec.set(1, 0, 0);
      else rightVec.normalize();
      billUpVec.crossVectors(lookVec, rightVec).normalize();
      rotMat.makeBasis(rightVec, billUpVec, lookVec);
      qBill.setFromRotationMatrix(rotMat);
      qRoll.setFromAxisAngle(upAxisVec, sp.roll);
      qBill.multiply(qRoll);

      const grow = sp.baseScale * (1.0 + sp.age * 1.9);
      const alpha = Math.sin(Math.min(1, sp.age * 3.5) * Math.PI * 0.5) * Math.pow(Math.max(0, 1.0 - sp.age), 1.45) * 0.36;
      attrAlpha.setX(i, alpha);

      dummy.position.set(sp.x, sp.y, sp.z);
      dummy.quaternion.copy(qBill);
      dummy.scale.setScalar(grow);
      dummy.updateMatrix();
      smokeMesh.setMatrixAt(i, dummy.matrix);
    }
    smokeMesh.instanceMatrix.needsUpdate = true;
    attrAlpha.needsUpdate = true;

    // 3. Update fluttering butterflies (hide gently at night)
    const dayVisible = sharedNight.value < 0.72;
    bflyMesh.visible = dayVisible;
    if (dayVisible) {
      const duskScale = 1.0 - Math.max(0, (sharedNight.value - 0.35) / 0.37);
      for (let i = 0; i < activeButterflies; i++) {
        const b = butterflies[i];
        const ang = time * b.speed + b.phase;
        const bx = b.ax + Math.sin(ang) * b.rx;
        const by = b.ay + Math.sin(ang * 2.0 + 0.7) * b.ry * 0.65;
        const bz = b.az + Math.sin(ang * 3.0) * 0.24;
        const vx = Math.cos(ang) * b.rx * b.speed;
        const vy = Math.cos(ang * 2.0 + 0.7) * b.ry * 1.3 * b.speed;
        const yaw = Math.atan2(vy, vx) - Math.PI * 0.5;
        dummy.position.set(bx, by, bz);
        dummy.rotation.set(0.18, 0.0, yaw, 'ZYX');
        dummy.scale.setScalar(b.scale * Math.max(0.05, duskScale));
        dummy.updateMatrix();
        bflyMesh.setMatrixAt(i, dummy.matrix);
      }
      bflyMesh.instanceMatrix.needsUpdate = true;
    }

    // 4. Update distant circling birds
    for (let i = 0; i < activeBirds; i++) {
      const bd = birds[i];
      const ang = time * bd.speed + bd.phase;
      const bx = bd.cx + Math.cos(ang) * bd.rx;
      const by = bd.cy + Math.sin(ang) * bd.ry;
      const bz = bd.z + Math.sin(ang * 2.0 + bd.phase) * 1.4;
      const vx = -Math.sin(ang) * bd.rx * bd.speed;
      const vy = Math.cos(ang) * bd.ry * bd.speed;
      const yaw = Math.atan2(vy, vx) - Math.PI * 0.5;
      const bank = (bd.speed > 0 ? -1 : 1) * 0.22;
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(0.04, bank, yaw, 'ZYX');
      dummy.scale.setScalar(bd.scale);
      dummy.updateMatrix();
      birdMesh.setMatrixAt(i, dummy.matrix);
    }
    birdMesh.instanceMatrix.needsUpdate = true;
  }

  const stats = {
    drawCalls: 5,
    maxLeaves: MAX_LEAVES,
    maxSmoke: MAX_SMOKE,
    maxButterflies: MAX_BUTTERFLIES,
    maxBirds: MAX_BIRDS,
    maxMotes: MAX_MOTES,
    get activeTotal() {
      return activeLeaves + activeSmoke + activeButterflies + activeBirds + activeMotes;
    },
    get quality() { return currentQuality; },
  };

  return {
    group,
    update,
    setQuality,
    stats,
  };
}
