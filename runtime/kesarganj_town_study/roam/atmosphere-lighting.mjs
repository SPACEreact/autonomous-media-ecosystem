// Phases 2 & 6: 4-TOD cinematic lighting, adaptive shadows, upgraded sky dome,
// 5-layer atmospheric vastness + distant countryside, and filmic painterly post-processing.
// Plain script module (no import/export statements, no external fetches, no closing script tags).
// Coordinate system: Z-UP (XY ground/horizon plane, +Z zenith).

const ATMO_TOD_FALLBACK_KEYS = [
  {
    h: 0.0,
    horizon: 0x10192b,
    zenith: 0x050a16,
    fog: 0x10192b,
    fogDensity: 0.0046,
    sunColor: 0x84a2de,
    sunIntensity: 0.44,
    ambientColor: 0x324c7d,
    ambientGround: 0x182133,
    ambientIntensity: 0.66,
    bounceColor: 0x3e5b90,
    bounceIntensity: 0.25,
    bloomStrength: 0.30,
    sunset: 0.0,
    night: 1.0,
    mist: 0.62,
    sunElev: 0.48,
    sunAz: -0.92,
    lanternGlow: 1.0,
  },
  {
    h: 5.9,
    horizon: 0xf6cba8,
    zenith: 0x6c92c8,
    fog: 0xebd1be,
    fogDensity: 0.0062,
    sunColor: 0xffb676,
    sunIntensity: 2.35,
    ambientColor: 0xb6c4e6,
    ambientGround: 0x917056,
    ambientIntensity: 1.38,
    bounceColor: 0x9cb8e8,
    bounceIntensity: 0.48,
    bloomStrength: 0.28,
    sunset: 0.88,
    night: 0.16,
    mist: 0.96,
    sunElev: 0.22,
    sunAz: -0.88,
    lanternGlow: 0.48,
  },
  {
    h: 7.0,
    horizon: 0xf0d9c0,
    zenith: 0x6ea0d4,
    fog: 0xe6dacb,
    fogDensity: 0.0048,
    sunColor: 0xffd79d,
    sunIntensity: 2.72,
    ambientColor: 0xa4c6f2,
    ambientGround: 0x9a785c,
    ambientIntensity: 1.56,
    bounceColor: 0x9bc0f2,
    bounceIntensity: 0.58,
    bloomStrength: 0.22,
    sunset: 0.46,
    night: 0.0,
    mist: 0.78,
    sunElev: 0.37,
    sunAz: -0.72,
    lanternGlow: 0.14,
  },
  {
    h: 9.2,
    horizon: 0xe2eaf0,
    zenith: 0x72a6d6,
    fog: 0xdce8f0,
    fogDensity: 0.0038,
    sunColor: 0xffe6bd,
    sunIntensity: 2.94,
    ambientColor: 0x9ec8f4,
    ambientGround: 0xa67e5a,
    ambientIntensity: 1.62,
    bounceColor: 0x96bff2,
    bounceIntensity: 0.60,
    bloomStrength: 0.20,
    sunset: 0.14,
    night: 0.0,
    mist: 0.46,
    sunElev: 0.58,
    sunAz: -0.52,
    lanternGlow: 0.0,
  },
  {
    h: 14.5,
    horizon: 0xe0ebf0,
    zenith: 0x689dd0,
    fog: 0xdce8ee,
    fogDensity: 0.0032,
    sunColor: 0xfff0d4,
    sunIntensity: 3.05,
    ambientColor: 0x99c4f5,
    ambientGround: 0xab7e5b,
    ambientIntensity: 1.68,
    bounceColor: 0x90b6f2,
    bounceIntensity: 0.64,
    bloomStrength: 0.18,
    sunset: 0.0,
    night: 0.0,
    mist: 0.26,
    sunElev: 0.75,
    sunAz: -0.92,
    lanternGlow: 0.0,
  },
  {
    h: 17.75,
    horizon: 0xffd094,
    zenith: 0x6983b8,
    fog: 0xe8b98b,
    fogDensity: 0.0048,
    sunColor: 0xffba68,
    sunIntensity: 2.88,
    ambientColor: 0x98afe4,
    ambientGround: 0xa07052,
    ambientIntensity: 1.64,
    bounceColor: 0x86a4e2,
    bounceIntensity: 0.62,
    bloomStrength: 0.26,
    sunset: 1.0,
    night: 0.08,
    mist: 0.84,
    sunElev: 0.265,
    sunAz: -1.12,
    lanternGlow: 0.72,
  },
  {
    h: 19.4,
    horizon: 0x424a78,
    zenith: 0x161f3d,
    fog: 0x313c62,
    fogDensity: 0.0054,
    sunColor: 0x9c96d8,
    sunIntensity: 0.68,
    ambientColor: 0x52669c,
    ambientGround: 0x2d354f,
    ambientIntensity: 0.80,
    bounceColor: 0x566ca4,
    bounceIntensity: 0.30,
    bloomStrength: 0.30,
    sunset: 0.38,
    night: 0.78,
    mist: 0.82,
    sunElev: 0.22,
    sunAz: -1.04,
    lanternGlow: 0.94,
  },
  {
    h: 21.5,
    horizon: 0x121c30,
    zenith: 0x060b18,
    fog: 0x111b2e,
    fogDensity: 0.0048,
    sunColor: 0x88a8e6,
    sunIntensity: 0.46,
    ambientColor: 0x355084,
    ambientGround: 0x1a2436,
    ambientIntensity: 0.68,
    bounceColor: 0x425e94,
    bounceIntensity: 0.27,
    bloomStrength: 0.30,
    sunset: 0.04,
    night: 0.98,
    mist: 0.64,
    sunElev: 0.48,
    sunAz: -0.92,
    lanternGlow: 1.0,
  },
  {
    h: 24.0,
    horizon: 0x10192b,
    zenith: 0x050a16,
    fog: 0x10192b,
    fogDensity: 0.0046,
    sunColor: 0x84a2de,
    sunIntensity: 0.44,
    ambientColor: 0x324c7d,
    ambientGround: 0x182133,
    ambientIntensity: 0.66,
    bounceColor: 0x3e5b90,
    bounceIntensity: 0.25,
    bloomStrength: 0.30,
    sunset: 0.0,
    night: 1.0,
    mist: 0.62,
    sunElev: 0.48,
    sunAz: -0.92,
    lanternGlow: 1.0,
  },
];

function atmoClamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function atmoSmoothstep(edge0, edge1, x) {
  const t = atmoClamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function atmoLerpHex(hexA, hexB, f, out) {
  const ar = ((hexA >> 16) & 255) / 255;
  const ag = ((hexA >> 8) & 255) / 255;
  const ab = (hexA & 255) / 255;
  const br = ((hexB >> 16) & 255) / 255;
  const bg = ((hexB >> 8) & 255) / 255;
  const bb = (hexB & 255) / 255;
  out.setRGB(
    ar + (br - ar) * f,
    ag + (bg - ag) * f,
    ab + (bb - ab) * f,
    THREE.SRGBColorSpace
  );
  return out;
}

function sampleFallbackAtmoTod(todHours, out) {
  const h = ((Number.isFinite(todHours) ? todHours : 14.5) % 24 + 24) % 24;
  let idx = 0;
  while (idx < ATMO_TOD_FALLBACK_KEYS.length - 2 && ATMO_TOD_FALLBACK_KEYS[idx + 1].h < h) {
    idx++;
  }
  const a = ATMO_TOD_FALLBACK_KEYS[idx];
  const b = ATMO_TOD_FALLBACK_KEYS[idx + 1];
  const f = atmoSmoothstep(a.h, b.h, h);
  atmoLerpHex(a.horizon, b.horizon, f, out.horizon);
  atmoLerpHex(a.zenith, b.zenith, f, out.zenith);
  atmoLerpHex(a.fog, b.fog, f, out.fog);
  atmoLerpHex(a.sunColor, b.sunColor, f, out.sunColor);
  atmoLerpHex(a.ambientColor, b.ambientColor, f, out.ambientColor);
  atmoLerpHex(a.ambientGround, b.ambientGround, f, out.ambientGround);
  atmoLerpHex(a.bounceColor, b.bounceColor, f, out.bounceColor);
  out.tod = h;
  out.fogDensity = a.fogDensity + (b.fogDensity - a.fogDensity) * f;
  out.sunIntensity = a.sunIntensity + (b.sunIntensity - a.sunIntensity) * f;
  out.ambientIntensity = a.ambientIntensity + (b.ambientIntensity - a.ambientIntensity) * f;
  out.bounceIntensity = a.bounceIntensity + (b.bounceIntensity - a.bounceIntensity) * f;
  out.bloomStrength = a.bloomStrength + (b.bloomStrength - a.bloomStrength) * f;
  out.sunset = a.sunset + (b.sunset - a.sunset) * f;
  out.night = a.night + (b.night - a.night) * f;
  out.mist = a.mist + (b.mist - a.mist) * f;
  out.sunElev = a.sunElev + (b.sunElev - a.sunElev) * f;
  out.sunAz = a.sunAz + (b.sunAz - a.sunAz) * f;
  out.lanternGlow = a.lanternGlow + (b.lanternGlow - a.lanternGlow) * f;
  return out;
}

function buildDistantLandscape(scene, envConfig, index) {
  const distantGroup = new THREE.Group();
  distantGroup.name = 'Kesarganj_Distant_Landscape';

  // Kesarganj town center in world XY (Z-up)
  const cx = 72.0;
  const cy = 105.0;

  const sharedUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.42, -0.87, 0.26).normalize() },
    uHorizon: { value: new THREE.Color(0xffd094) },
    uZenith: { value: new THREE.Color(0x6983b8) },
    uMistWarm: { value: new THREE.Color(0xffd79e) },
    uMistCool: { value: new THREE.Color(0xa6b7da) },
    uSunColor: { value: new THREE.Color(0xffba68) },
    uNight: { value: 0 },
    uSunset: { value: 1 },
    uMistAmt: { value: 0.84 },
    uAerial: { value: 0.85 },
  };

  // Smooth deterministic hash/fbm in JS for perimeter hills & treeline geometry
  function hash1(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }
  function smoothNoise1(x) {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f);
    return hash1(i) * (1 - u) + hash1(i + 1) * u;
  }
  function fbmAngle(theta, freq, seed) {
    let a = 0;
    let w = 0.55;
    let p = theta * freq + seed * 17.3;
    for (let i = 0; i < 4; i++) {
      a += (Math.sin(p) * 0.5 + 0.5) * 0.6 + smoothNoise1(p * 0.85) * 0.4;
      p = p * 2.07 + 4.3;
      w *= 0.5;
    }
    return a * 0.42;
  }

  // Valley corridor attenuation: keeps river entry/exit (NNE & SSW) open toward plains
  function valleyCorridorFactor(theta) {
    // River roughly runs N-S along x ~ 95..120 (from y=-23 to y=233)
    const dirX = Math.cos(theta);
    const dirY = Math.sin(theta);
    const riverSouth = atmoSmoothstep(0.55, 0.96, -dirY + dirX * 0.18);
    const riverNorth = atmoSmoothstep(0.62, 0.97, dirY + dirX * 0.22);
    return 1.0 - 0.62 * Math.max(riverSouth, riverNorth);
  }

  // 1. Layered Treeline Silhouette Ribbons (2 concentric organic forest rings)
  function createTreelineRing(radius, segs, baseZ, minH, maxH, layerIndex, seed) {
    const pos = new Float32Array((segs + 1) * 2 * 3);
    const uv = new Float32Array((segs + 1) * 2 * 2);
    const col = new Float32Array((segs + 1) * 2 * 3);
    const indices = [];

    const baseCol = new THREE.Color();
    const crownCol = new THREE.Color();

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const theta = t * Math.PI * 2;
      const radWobble = radius + (Math.sin(theta * 5 + seed) * 8.0 + Math.cos(theta * 11 - seed) * 4.5);
      const x = cx + Math.cos(theta) * radWobble;
      const y = cy + Math.sin(theta) * radWobble;

      const crownWave =
        Math.pow(Math.abs(Math.sin(theta * 24 + seed)), 0.65) * 0.46 +
        Math.pow(Math.abs(Math.cos(theta * 47 - seed * 1.7)), 0.72) * 0.34 +
        fbmAngle(theta, 9.0, seed) * 0.45;
      const corridor = valleyCorridorFactor(theta);
      const topZ = baseZ + (minH + (maxH - minH) * atmoClamp(crownWave * 0.78, 0, 1)) * (0.45 + 0.55 * corridor);
      const botZ = baseZ - 6.0;

      const v0 = i * 2;
      const v1 = v0 + 1;
      pos[v0 * 3] = x;
      pos[v0 * 3 + 1] = y;
      pos[v0 * 3 + 2] = botZ;
      pos[v1 * 3] = x;
      pos[v1 * 3 + 1] = y;
      pos[v1 * 3 + 2] = topZ;

      uv[v0 * 2] = t * 12.0;
      uv[v0 * 2 + 1] = 0.0;
      uv[v1 * 2] = t * 12.0;
      uv[v1 * 2 + 1] = 1.0;

      const tintVar = 0.88 + 0.24 * hash1(i * 3.1 + seed);
      if (layerIndex === 0) {
        baseCol.setRGB(0.14 * tintVar, 0.21 * tintVar, 0.16 * tintVar, THREE.SRGBColorSpace);
        crownCol.setRGB(0.24 * tintVar, 0.33 * tintVar, 0.20 * tintVar, THREE.SRGBColorSpace);
      } else {
        baseCol.setRGB(0.17 * tintVar, 0.23 * tintVar, 0.24 * tintVar, THREE.SRGBColorSpace);
        crownCol.setRGB(0.26 * tintVar, 0.33 * tintVar, 0.28 * tintVar, THREE.SRGBColorSpace);
      }
      col[v0 * 3] = baseCol.r;
      col[v0 * 3 + 1] = baseCol.g;
      col[v0 * 3 + 2] = baseCol.b;
      col[v1 * 3] = crownCol.r;
      col[v1 * 3 + 1] = crownCol.g;
      col[v1 * 3 + 2] = crownCol.b;

      if (i < segs) {
        const n0 = v0 + 2;
        const n1 = v0 + 3;
        indices.push(v0, n0, v1, v1, n0, n1);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const layerMix = layerIndex === 0 ? 0.42 : 0.66;
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: true,
      fog: false,
      uniforms: {
        uSunDir: sharedUniforms.uSunDir,
        uHorizon: sharedUniforms.uHorizon,
        uMistWarm: sharedUniforms.uMistWarm,
        uMistCool: sharedUniforms.uMistCool,
        uSunColor: sharedUniforms.uSunColor,
        uNight: sharedUniforms.uNight,
        uSunset: sharedUniforms.uSunset,
        uMistAmt: sharedUniforms.uMistAmt,
        uAerial: sharedUniforms.uAerial,
        uLayerMix: { value: layerMix },
      },
      vertexShader: `
        attribute vec3 color;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        void main() {
          vColor = color;
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir, uHorizon, uMistWarm, uMistCool, uSunColor;
        uniform float uNight, uSunset, uMistAmt, uAerial, uLayerMix;
        varying vec3 vColor, vWorldPos;
        varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                     mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        void main() {
          // Soft organic foliage silhouette fringe near top edge
          float leafTex = noise(vec2(vUv.x * 16.0, vUv.y * 6.5)) * 0.65 + noise(vec2(vUv.x * 38.0, vUv.y * 14.0)) * 0.35;
          float topFade = 1.0 - smoothstep(0.76, 1.0, vUv.y + (leafTex - 0.5) * 0.22);
          if (topFade < 0.04) discard;

          vec3 viewVec = vWorldPos - cameraPosition;
          float dist = length(viewVec);
          vec3 viewDir = viewVec / max(dist, 0.0001);
          vec3 sDir = uSunDir / max(length(uSunDir), 0.0001);

          // Sunlit crown rim & warm backlit translucency
          float mie = pow(max(dot(viewDir, sDir), 0.0001), 4.0);
          float rim = smoothstep(0.42, 0.96, vUv.y) * (0.28 + 0.72 * mie) * (1.0 - uNight * 0.85);
          vec3 albedo = vColor * mix(vec3(0.72, 0.78, 0.96), vec3(1.15, 0.98, 0.76), 1.0 - uNight * 0.65);
          albedo += uSunColor * rim * (0.24 + 0.38 * uSunset);

          // Valley Z-height mist + directional aerial perspective
          float heightMist = exp(-max(0.0, vWorldPos.z - 2.0) * 0.085);
          float distHaze = 1.0 - exp(-max(0.0, dist - 55.0) * 0.0052 * max(0.35, uAerial));
          float mistStrength = clamp(max(uLayerMix, distHaze) * (0.65 + 0.45 * heightMist) * mix(0.45, 1.05, uMistAmt), 0.0, 0.92);
          vec3 scatterCol = mix(uMistCool, uMistWarm, clamp(mie * 0.85 + uSunset * 0.22, 0.0, 1.0));
          scatterCol = mix(uHorizon, scatterCol, 0.62);

          vec3 col = mix(albedo, scatterCol, mistStrength);
          gl_FragColor = vec4(col, topFade);
          #include <colorspace_fragment>
        }
      `,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'Distant_Treeline_' + layerIndex;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.noNormalInk = true;
    mesh.renderOrder = -20 + layerIndex;
    return mesh;
  }

  // 2. Expanded Rolling Valley Hill Skirts (outer 360-degree countryside hills)
  function createHillSkirt(innerR, outerR, radialSegs, ringSegs, maxHeight, layerIdx, seed) {
    const cols = radialSegs + 1;
    const rows = ringSegs + 1;
    const vertCount = cols * rows;
    const pos = new Float32Array(vertCount * 3);
    const col = new Float32Array(vertCount * 3);
    const indices = [];

    const lowCol = new THREE.Color();
    const highCol = new THREE.Color();

    for (let r = 0; r < rows; r++) {
      const rf = r / ringSegs;
      const rad = innerR + (outerR - innerR) * rf;
      const profile = Math.sin(rf * Math.PI * 0.92);
      for (let a = 0; a < cols; a++) {
        const theta = (a / radialSegs) * Math.PI * 2;
        const x = cx + Math.cos(theta) * rad;
        const y = cy + Math.sin(theta) * rad;
        const ridgeNoise =
          fbmAngle(theta, 3.0 + layerIdx * 1.5, seed) * 0.62 +
          fbmAngle(theta + rf * 0.45, 7.0, seed + 5.1) * 0.38;
        const corridor = valleyCorridorFactor(theta);
        const z = -6.0 + maxHeight * profile * (0.28 + 0.72 * ridgeNoise) * (0.35 + 0.65 * corridor) * (0.55 + 0.45 * rf);

        const idx = r * cols + a;
        pos[idx * 3] = x;
        pos[idx * 3 + 1] = y;
        pos[idx * 3 + 2] = z;

        if (layerIdx === 0) {
          lowCol.setRGB(0.20, 0.28, 0.23, THREE.SRGBColorSpace);
          highCol.setRGB(0.32, 0.38, 0.29, THREE.SRGBColorSpace);
        } else {
          lowCol.setRGB(0.24, 0.30, 0.34, THREE.SRGBColorSpace);
          highCol.setRGB(0.36, 0.40, 0.44, THREE.SRGBColorSpace);
        }
        const hMix = atmoClamp(z / Math.max(1, maxHeight), 0, 1);
        col[idx * 3] = lowCol.r + (highCol.r - lowCol.r) * hMix;
        col[idx * 3 + 1] = lowCol.g + (highCol.g - lowCol.g) * hMix;
        col[idx * 3 + 2] = lowCol.b + (highCol.b - lowCol.b) * hMix;
      }
    }

    for (let r = 0; r < ringSegs; r++) {
      for (let a = 0; a < radialSegs; a++) {
        const i0 = r * cols + a;
        const i1 = i0 + 1;
        const i2 = i0 + cols;
        const i3 = i2 + 1;
        indices.push(i0, i1, i2, i2, i1, i3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: true,
      fog: false,
      uniforms: {
        uSunDir: sharedUniforms.uSunDir,
        uHorizon: sharedUniforms.uHorizon,
        uZenith: sharedUniforms.uZenith,
        uMistWarm: sharedUniforms.uMistWarm,
        uMistCool: sharedUniforms.uMistCool,
        uSunColor: sharedUniforms.uSunColor,
        uNight: sharedUniforms.uNight,
        uSunset: sharedUniforms.uSunset,
        uMistAmt: sharedUniforms.uMistAmt,
        uAerial: sharedUniforms.uAerial,
        uOuterR: { value: outerR },
        uCenterXY: { value: new THREE.Vector2(cx, cy) },
      },
      vertexShader: `
        attribute vec3 color;
        varying vec3 vColor, vWorldPos, vWorldNormal;
        void main() {
          vColor = color;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz + vec3(0.0, 0.0, 0.0001));
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir, uHorizon, uZenith, uMistWarm, uMistCool, uSunColor;
        uniform float uNight, uSunset, uMistAmt, uAerial, uOuterR;
        uniform vec2 uCenterXY;
        varying vec3 vColor, vWorldPos, vWorldNormal;
        void main() {
          vec3 sDir = uSunDir / max(length(uSunDir), 0.0001);
          vec3 n = vWorldNormal / max(length(vWorldNormal), 0.0001);
          vec3 viewVec = vWorldPos - cameraPosition;
          float dist = length(viewVec);
          vec3 viewDir = viewVec / max(dist, 0.0001);

          float ndl = clamp(dot(n, sDir) * 0.5 + 0.5, 0.0, 1.0);
          vec3 shadowTint = mix(vec3(0.46, 0.54, 0.72), vec3(0.24, 0.30, 0.48), uNight);
          vec3 litTint = mix(uSunColor * 0.85 + vec3(0.28), vec3(0.45, 0.55, 0.76), uNight);
          vec3 litCol = vColor * mix(shadowTint, litTint, ndl);

          float mie = pow(max(dot(viewDir, sDir), 0.0001), 3.6);
          float heightMist = exp(-max(0.0, vWorldPos.z - 4.0) * 0.042);
          float radialDist = length(vWorldPos.xy - uCenterXY);
          float farMix = smoothstep(uOuterR * 0.45, uOuterR * 0.98, radialDist);
          float distHaze = 1.0 - exp(-max(0.0, dist - 70.0) * 0.0046 * max(0.35, uAerial));
          float atmo = clamp(max(distHaze, farMix * 0.85) * (0.70 + 0.35 * heightMist) * mix(0.55, 1.08, uMistAmt), 0.18, 0.97);

          vec3 scatterCol = mix(uMistCool, uMistWarm, clamp(mie * 0.88 + uSunset * 0.18, 0.0, 1.0));
          scatterCol = mix(uHorizon, scatterCol, 0.55);
          vec3 col = mix(litCol, scatterCol, atmo);

          // Seamless horizon dissolve on outer skirt rim
          float edgeAlpha = 1.0 - smoothstep(uOuterR * 0.90, uOuterR * 1.0, radialDist);
          gl_FragColor = vec4(col, edgeAlpha);
          #include <colorspace_fragment>
        }
      `,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'Distant_Valley_Hills_' + layerIdx;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.noNormalInk = true;
    mesh.renderOrder = -30 + layerIdx;
    return mesh;
  }

  // 3. Low-Lying Luminous Valley Mist Ribbons (behind watchtower, river gorge, far fields)
  const mistPlaneConfigs = [
    // [x, y, z, width, height, yawRad, warmBias]
    [40, 114, 4.6, 74, 24, 0.28, 1.0],
    [28, 86, 4.2, 78, 26, -0.35, 0.9],
    [94, 72, 2.4, 90, 28, 0.58, 0.65],
    [118, 138, 3.8, 84, 24, -0.48, 0.5],
    [52, 32, 3.6, 92, 26, 0.18, 0.75],
  ];

  const mistMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uMistWarm: sharedUniforms.uMistWarm,
      uMistCool: sharedUniforms.uMistCool,
      uNight: sharedUniforms.uNight,
      uSunset: sharedUniforms.uSunset,
      uMistAmt: sharedUniforms.uMistAmt,
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime, uNight, uSunset, uMistAmt;
      uniform vec3 uSunDir, uMistWarm, uMistCool;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        vec2 e = (vUv - 0.5) * 2.0;
        float feather = pow(max(0.0001, 1.0 - dot(e, e)), 2.1);
        vec2 q = vWorldPos.xy * vec2(0.055, 0.09) + vec2(uTime * 0.018, vWorldPos.z * 0.14);
        float wisp = noise(q) * 0.65 + noise(q * 2.15 + vec2(3.4, 1.9)) * 0.35;
        vec3 viewVec = vWorldPos - cameraPosition;
        float dist = length(viewVec);
        vec3 viewDir = viewVec / max(dist, 0.0001);
        vec3 sDir = uSunDir / max(length(uSunDir), 0.0001);
        float mie = pow(max(dot(viewDir, sDir), 0.0001), 3.0);

        float distFade = smoothstep(14.0, 44.0, dist) * (1.0 - smoothstep(190.0, 320.0, dist));
        vec3 mistCol = mix(uMistCool, uMistWarm, clamp(mie * 0.90 + uSunset * 0.18, 0.0, 1.0));
        float alpha = feather * distFade * smoothstep(0.28, 0.84, wisp) * clamp(uMistAmt * 0.24, 0.0, 0.36) * (1.0 - uNight * 0.45);
        if (alpha < 0.003) discard;
        gl_FragColor = vec4(mistCol, alpha);
        #include <colorspace_fragment>
      }
    `,
  });

  const mistGeo = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < mistPlaneConfigs.length; i++) {
    const [mx, my, mz, mw, mh, yaw] = mistPlaneConfigs[i];
    const m = new THREE.Mesh(mistGeo, mistMat);
    m.position.set(mx, my, mz);
    m.scale.set(mw, mh, 1);
    m.rotation.set(Math.PI * 0.43, 0, yaw, 'ZYX');
    m.userData.noNormalInk = true;
    m.castShadow = false;
    m.receiveShadow = false;
    m.renderOrder = 15;
    distantGroup.add(m);
  }

  distantGroup.add(createTreelineRing(176, 96, 1.0, 14, 27, 0, 1.3));
  distantGroup.add(createTreelineRing(238, 96, 2.0, 18, 34, 1, 4.7));
  distantGroup.add(createHillSkirt(246, 355, 84, 5, 44, 0, 2.9));
  distantGroup.add(createHillSkirt(340, 462, 72, 4, 68, 1, 7.1));

  if (scene && typeof scene.add === 'function') {
    scene.add(distantGroup);
  }

  distantGroup.userData.uniforms = sharedUniforms;
  return distantGroup;
}

function createAtmosphereAndLighting(scene, renderer, camera, envConfig, index) {
  const cfg = envConfig || (typeof createEnvConfig === 'function' ? createEnvConfig() : null);
  let activePreset = (cfg && cfg.preset) || {
    name: 'high',
    shadowMapSize: 2048,
    shadowUpdateInterval: 1,
    bloomEnabled: true,
    aoQuality: 'medium',
  };

  // Core Z-up Lighting Rig: Warm golden sun, violet-blue skylight + earth bounce, soft counter-bounce
  const ambient = new THREE.HemisphereLight(0x9eb0dc, 0xa8724e, 1.44);
  ambient.position.set(0, 0, 1); // +Z up
  scene.add(ambient);

  const bounce = new THREE.DirectionalLight(0x8ea6dc, 0.54);
  bounce.position.set(-42, 65, 24);
  bounce.castShadow = false;
  scene.add(bounce);

  const sun = new THREE.DirectionalLight(0xffba68, 2.88);
  sun.castShadow = true;
  const initShadowSize = Number(activePreset.shadowMapSize) || 1024;
  const initFrustumHalf = initShadowSize >= 1536 ? 28 : initShadowSize >= 1024 ? 26 : 22;
  sun.shadow.mapSize.set(initShadowSize, initShadowSize);
  Object.assign(sun.shadow.camera, {
    left: -initFrustumHalf,
    right: initFrustumHalf,
    top: initFrustumHalf,
    bottom: -initFrustumHalf,
    near: 0.5,
    far: 165,
  });
  sun.shadow.camera.up.set(0, 0, 1);
  sun.shadow.normalBias = 0.16;
  sun.shadow.bias = -0.00038;
  sun.shadow.radius = 2.4;
  sun.shadow.autoUpdate = false;
  scene.add(sun, sun.target);

  const rawDirect = index && index.look && Array.isArray(index.look.direct_light)
    ? index.look.direct_light
    : [0.44, -0.58, 0.68];
  const baseRayDir = new THREE.Vector3(rawDirect[0], rawDirect[1], rawDirect[2]).normalize();
  const ray = baseRayDir.clone().multiplyScalar(74);
  const shadowTarget = new THREE.Vector3(1e5, 0, 0);
  const lastSunDir = new THREE.Vector3();
  let shadowFrameCounter = 0;

  if (!scene.fog) {
    scene.fog = new THREE.FogExp2(0xe8b98b, 0.0036);
  }

  // Shared uniforms exported for materials / SSS / cast
  const sunDirUniform = { value: baseRayDir.clone() };
  const sunLightScaleUniform = { value: 1.08 };
  const lanternGlowUniform = { value: 0.72 };

  // Upgraded Z-up Sky Dome with Golden Backlit Horizon, Pastel Cumulus Clouds,
  // Twinkling Stars, Glowing Moon, Mie Halo & Subtle Crepuscular Sky Shafts
  const skyGeo = new THREE.SphereGeometry(490, 40, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      horizon: { value: new THREE.Color(0xffd094) },
      zenith: { value: new THREE.Color(0x6983b8) },
      night: { value: 0.08 },
      dream: { value: 0.0 },
      uTime: { value: 0.0 },
      uSunset: { value: 1.0 },
      sunDir: { value: baseRayDir.clone() },
      uMoonDir: { value: new THREE.Vector3(0.24, -0.78, 0.58).normalize() },
      uSunColor: { value: new THREE.Color(0xffba68) },
      uCloudDrift: { value: 0.008 },
      uSkySat: { value: 1.04 },
      uHorizonHaze: { value: 0.85 },
    },
    vertexShader: `
      varying vec3 skyDirection;
      void main() {
        skyDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 skyDirection;
      uniform vec3 horizon, zenith, sunDir, uMoonDir, uSunColor;
      uniform float night, dream, uTime, uSunset, uCloudDrift, uSkySat, uHorizonHaze;

      float hash(vec2 v) {
        return fract(sin(dot(v, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 v) {
        vec2 i = floor(v), f = fract(v);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float a = 0.0, w = 0.52;
        for (int i = 0; i < 4; i++) {
          a += noise(p) * w;
          p = p * 2.07 + vec2(13.1, 7.7);
          w *= 0.5;
        }
        return a;
      }

      void main() {
        vec3 d = skyDirection / max(length(skyDirection), 0.0001);
        vec3 sDir = sunDir / max(length(sunDir), 0.0001);
        vec3 mDir = uMoonDir / max(length(uMoonDir), 0.0001);

        // Smooth multi-stop Z-up sky gradient: warm horizon -> pastel mid-band -> lavender-blue zenith
        float zNorm = smoothstep(-0.04, 0.78, d.z);
        vec3 midBand = mix(horizon, zenith, 0.44);
        midBand = mix(midBand, vec3(0.95, 0.78, 0.80), uSunset * 0.24 * (1.0 - night));
        vec3 baseSky = mix(horizon, midBand, pow(max(smoothstep(-0.03, 0.30, d.z), 0.0001), 0.82));
        baseSky = mix(baseSky, zenith, pow(max(zNorm, 0.0001), 1.12));

        // Directional backlit horizon glow toward sun azimuth
        vec2 dXY = d.xy / max(length(d.xy), 0.0001);
        vec2 sXY = sDir.xy / max(length(sDir.xy), 0.0001);
        float azAlign = pow(max(dot(dXY, sXY) * 0.5 + 0.5, 0.0001), 2.4);
        float hd = (d.z - 0.035) * 5.2;
        float horizonBand = exp(-(hd * hd)) * (1.0 - night * 0.82);
        vec3 warmGlowCol = mix(vec3(1.04, 0.90, 0.76), vec3(1.24, 0.78, 0.44), uSunset);
        baseSky = mix(baseSky, warmGlowCol, horizonBand * (0.26 + 0.48 * uSunset) * (0.45 + 0.55 * azAlign) * clamp(uHorizonHaze, 0.3, 1.4));

        // Twinkling painterly stars & glowing silver moon at dusk/night
        float starMask = smoothstep(0.18, 0.78, night) * smoothstep(0.04, 0.32, d.z);
        if (starMask > 0.001) {
          vec2 sg = (d.xy / max(0.22, d.z + 0.28)) * 56.0;
          vec2 sid = floor(sg);
          vec2 sf = fract(sg) - 0.5;
          float rnd = hash(sid);
          if (rnd > 0.952) {
            float tw = 0.65 + 0.35 * sin(uTime * 2.1 + rnd * 43.1);
            float pt = smoothstep(0.36, 0.05, length(sf));
            vec3 starCol = mix(vec3(0.88, 0.94, 1.15), vec3(1.12, 0.96, 0.78), fract(rnd * 19.7));
            baseSky += starCol * pt * starMask * tw * 1.10;
          }
        }
        float mDot = max(0.0, dot(d, mDir));
        float moonDisc = smoothstep(0.9983, 0.9991, mDot) * smoothstep(0.0, 0.12, d.z);
        float moonHalo = pow(max(mDot, 0.0001), 26.0) * smoothstep(-0.04, 0.18, d.z);
        float moonVis = smoothstep(0.24, 0.84, night);
        baseSky += vec3(0.72, 0.84, 1.08) * moonHalo * 0.46 * moonVis;
        baseSky = mix(baseSky, vec3(0.97, 0.98, 1.06), moonDisc * 0.92 * moonVis);

        // Soft sunlit pastel cumulus clouds (creamy-peach tops, delicate lavender-rose undersides)
        vec2 dome = d.xy / max(0.15, d.z + 0.19) + vec2(uTime * uCloudDrift, uTime * uCloudDrift * 0.5);
        float c1 = fbm(dome * 1.08 + vec2(1.4, -0.8));
        float c2 = fbm(dome * 2.35 + vec2(-3.2, 2.1));
        float cloudShape = c1 * 0.72 + c2 * 0.28;
        float bank = smoothstep(0.45, 0.74, cloudShape) * smoothstep(0.015, 0.18, d.z) * (1.0 - smoothstep(0.50, 0.94, d.z));
        float sunFace = dot(d, sDir) * 0.5 + 0.5;
        float ridgeLight = smoothstep(0.32, 0.84, c1 - c2 * 0.22 + max(0.0, d.z) * 0.22 + sunFace * 0.16);

        vec3 cloudShadow = mix(vec3(0.74, 0.82, 0.94), vec3(0.82, 0.82, 0.94), dream);
        cloudShadow = mix(cloudShadow, vec3(0.72, 0.58, 0.74), uSunset * 0.68);
        cloudShadow = mix(cloudShadow, vec3(0.15, 0.20, 0.32), night * 0.88);

        vec3 cloudLit = mix(vec3(1.12, 1.08, 1.02), vec3(1.18, 1.10, 1.00), dream);
        cloudLit = mix(cloudLit, vec3(1.26, 0.86, 0.58), uSunset * 0.78);
        cloudLit = mix(cloudLit, vec3(0.38, 0.46, 0.64), night * 0.85);

        vec3 cloudCol = mix(cloudShadow, cloudLit, ridgeLight);
        vec3 skyCol = mix(baseSky, cloudCol, bank * (0.82 - night * 0.36));

        // Solar disc + luminous golden Mie corona + subtle sky-space crepuscular rays
        float sDot = max(0.0, dot(d, sDir));
        float dayVis = (1.0 - smoothstep(0.42, 0.88, night)) * smoothstep(-0.08, 0.08, d.z);
        float broadMie = pow(max(sDot, 0.0001), 4.5) * (0.24 + 0.22 * dream + 0.44 * uSunset);
        float tightCorona = pow(max(sDot, 0.0001), 28.0) * (0.36 + 0.52 * uSunset);
        float sunDisc = smoothstep(0.9968, 0.9985, sDot);

        // Gentle radial crepuscular shafts fanning from sun direction
        vec3 sRight = cross(sDir, vec3(0.0, 0.0, 1.0));
        sRight = sRight / max(length(sRight), 0.0001);
        vec3 sUp = cross(sRight, sDir);
        float rayAng = atan(dot(d, sUp), dot(d, sRight));
        float shaftNoise = 0.5 + 0.5 * sin(rayAng * 11.0 + uTime * 0.08) * cos(rayAng * 7.0 - uTime * 0.05);
        float skyShafts = pow(max(sDot, 0.0001), 7.5) * (0.10 + 0.14 * uSunset) * shaftNoise * (1.0 - bank * 0.45);

        vec3 sunHue = mix(vec3(1.14, 0.92, 0.62), vec3(1.26, 0.76, 0.40), uSunset);
        skyCol += sunHue * (broadMie + tightCorona + skyShafts) * dayVis;
        skyCol = mix(skyCol, mix(vec3(1.26, 1.14, 0.88), vec3(1.30, 0.90, 0.54), uSunset), sunDisc * 0.88 * dayVis);

        float skyLum = dot(skyCol, vec3(0.2126, 0.7152, 0.0722));
        skyCol = mix(vec3(skyLum), skyCol, uSkySat);
        gl_FragColor = vec4(skyCol, 1.0);
      }
    `,
  });

  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.name = 'Kesarganj_Sky_Dome';
  sky.renderOrder = -100;
  sky.userData.noNormalInk = true;
  scene.add(sky);

  // 5-Layer Atmospheric Vastness & Distant Landscape
  const distantGroup = buildDistantLandscape(scene, cfg, index);

  // Reusable scratch objects for zero-allocation per-frame updates
  const todScratch = {
    horizon: new THREE.Color(),
    zenith: new THREE.Color(),
    fog: new THREE.Color(),
    sunColor: new THREE.Color(),
    ambientColor: new THREE.Color(),
    ambientGround: new THREE.Color(),
    bounceColor: new THREE.Color(),
  };
  const templeAir = new THREE.Color(0xc4d4ec);
  const templeZenith = new THREE.Color(0x5589d2);
  const templeSun = new THREE.Color(0xffd79e);
  const templeFill = new THREE.Color(0xb6cff8);
  const laneAir = new THREE.Color(0xb8d2ea);
  const laneSky = new THREE.Color(0x4b87d6);
  const laneSun = new THREE.Color(0xffdfa8);
  const laneFill = new THREE.Color(0x94c8ff);
  const warmSunTarget = new THREE.Color(0xffb866);
  const cHor = new THREE.Color();
  const cZen = new THREE.Color();
  const cFog = new THREE.Color();
  const cSun = new THREE.Color();
  const cAmbSky = new THREE.Color();
  const cAmbGround = new THREE.Color();
  const cBounce = new THREE.Color();
  const cMistWarm = new THREE.Color();
  const cMistCool = new THREE.Color();
  const heroEveningDir = new THREE.Vector3(Math.cos(-1.12) * Math.cos(0.265), Math.sin(-1.12) * Math.cos(0.265), Math.sin(0.265)).normalize();
  const nightMoonDir = new THREE.Vector3(0.24, -0.78, 0.58).normalize();
  const curSunDir = new THREE.Vector3();
  const eyeVec = new THREE.Vector3();
  const camForward = new THREE.Vector3();
  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const sunWorldPos = new THREE.Vector3();
  const sunProj = new THREE.Vector3();

  let currentTod = 14.5;
  let prevTodForShadow = -999;
  let currentSunset = 0.0;
  let currentNight = 0.0;
  let currentMist = 0.26;
  let currentBloomStrength = 0.20;
  let postState = null;

  function setQuality(presetOrName) {
    let next = activePreset;
    if (typeof presetOrName === 'string') {
      if (cfg && typeof cfg.getPreset === 'function') {
        if (cfg.quality !== presetOrName && typeof cfg.setQuality === 'function') {
          cfg.setQuality(presetOrName);
        }
        next = cfg.getPreset(presetOrName);
      }
    } else if (presetOrName && typeof presetOrName === 'object') {
      next = presetOrName;
    }
    if (!next) return activePreset;
    activePreset = next;

    const sz = Number(next.shadowMapSize) || 1024;
    let shadowChanged = false;
    if (sun.shadow.mapSize.x !== sz || sun.shadow.mapSize.y !== sz) {
      if (sun.shadow.map) {
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
      sun.shadow.mapSize.set(sz, sz);
      shadowChanged = true;
    }
    const frustumHalf = sz >= 1536 ? 28 : sz >= 1024 ? 26 : 22;
    if (sun.shadow.camera.right !== frustumHalf) {
      sun.shadow.camera.left = -frustumHalf;
      sun.shadow.camera.right = frustumHalf;
      sun.shadow.camera.top = frustumHalf;
      sun.shadow.camera.bottom = -frustumHalf;
      sun.shadow.camera.updateProjectionMatrix();
      shadowChanged = true;
    }
    sun.shadow.radius = sz >= 1536 ? 2.4 : sz >= 1024 ? 2.0 : 1.5;
    if (shadowChanged) {
      sun.shadow.needsUpdate = true;
      if (renderer && renderer.shadowMap) renderer.shadowMap.needsUpdate = true;
    }
    return activePreset;
  }

  if (cfg && typeof cfg.onChange === 'function') {
    cfg.onChange((api, reason) => {
      if (reason === 'quality' || reason === 'reset') {
        setQuality(api.preset);
      }
    });
  }

  function update(time = 0, tod = null, eye = null, nearTemple = 0, nearLane = 0, night = 0, dt = 1 / 60) {
    const t = Number.isFinite(time) ? time : 0;
    const resolvedTod = Number.isFinite(tod) ? tod : (cfg && Number.isFinite(cfg.tod) ? cfg.tod : 14.5);
    currentTod = ((resolvedTod % 24) + 24) % 24;

    if (eye) {
      if (Array.isArray(eye)) eyeVec.set(eye[0] || 0, eye[1] || 0, eye[2] || 0);
      else eyeVec.copy(eye);
    } else {
      eyeVec.copy(camera.position);
    }
    sky.position.copy(eyeVec);

    const atmoCfg = (cfg && cfg.atmosphere) || {};
    const paintCfg = (cfg && cfg.painterly) || {};
    const fogScale = Number.isFinite(atmoCfg.fogScale) ? atmoCfg.fogScale : 0.78;
    const fogMult = Number.isFinite(atmoCfg.fogDensityMult) ? atmoCfg.fogDensityMult : 1.0;
    const aerial = Number.isFinite(atmoCfg.aerialPerspective) ? atmoCfg.aerialPerspective : 0.85;
    const sunScatterMult = Number.isFinite(atmoCfg.sunScatter) ? atmoCfg.sunScatter : 1.0;
    const horizonHaze = Number.isFinite(atmoCfg.horizonHaze) ? atmoCfg.horizonHaze : 0.85;
    const mistOpacity = Number.isFinite(atmoCfg.mistOpacity) ? atmoCfg.mistOpacity : 1.0;
    const cloudDrift = Number.isFinite(atmoCfg.cloudDriftSpeed) ? atmoCfg.cloudDriftSpeed : 0.008;
    const skySat = Number.isFinite(atmoCfg.skySaturation) ? atmoCfg.skySaturation : 1.04;
    const sunWarmth = Number.isFinite(paintCfg.sunWarmth) ? paintCfg.sunWarmth : 1.08;

    // Sample fallback for golden-hero rich palette & blend with envConfig curves if present
    const k = sampleFallbackAtmoTod(currentTod, todScratch);
    const extTod = cfg && typeof cfg.sampleTod === 'function' ? cfg.sampleTod(currentTod) : null;

    // Keep golden evening rich & luminous (never crushed dark at 17.75)
    const extNight = extTod ? extTod.night : k.night;
    const effNight = atmoClamp(Math.max(Number(night) || 0, k.night * 0.72 + extNight * 0.28), 0, 1);
    const sunsetAmt = atmoClamp(k.sunset * (1.0 - Math.max(0, effNight - 0.35) * 0.85), 0, 1);
    const mistAmt = atmoClamp(k.mist * mistOpacity, 0.1, 1.65);

    const nTemple = atmoClamp(Number(nearTemple) || 0, 0, 1);
    const nLane = atmoClamp(Number(nearLane) || 0, 0, 1);

    cHor.copy(k.horizon).lerp(templeAir, nTemple * 0.58).lerp(laneAir, nLane * 0.45);
    cZen.copy(k.zenith).lerp(templeZenith, nTemple * 0.62).lerp(laneSky, nLane * 0.45);
    cFog.copy(k.fog).lerp(templeAir, nTemple * 0.58).lerp(laneAir, nLane * 0.45);
    cSun.copy(k.sunColor).lerp(templeSun, nTemple * 0.55).lerp(laneSun, nLane * 0.45);
    cSun.lerp(warmSunTarget, atmoClamp((sunWarmth - 1.0) * 0.5, 0, 0.45) * (1.0 - effNight));
    cAmbSky.copy(k.ambientColor).lerp(templeFill, nTemple * 0.55).lerp(laneFill, nLane * 0.45);
    cAmbGround.copy(k.ambientGround);
    cBounce.copy(k.bounceColor);

    // Directional scattering mist colors: warm peach-gold toward sun, cool pale lavender-blue away
    cMistWarm.setRGB(1.0, 0.84, 0.62, THREE.SRGBColorSpace).lerp(cHor, 0.28);
    cMistCool.setRGB(0.65, 0.74, 0.88, THREE.SRGBColorSpace).lerp(cZen, 0.22);
    if (effNight > 0.2) {
      cMistWarm.lerp(cFog, effNight * 0.90);
      cMistCool.lerp(cFog, effNight * 0.92);
    }

    // Smooth solar/lunar direction: guarantees upper-left golden backlighting at 17.2-17.9
    const elev = k.sunElev;
    const az = k.sunAz;
    curSunDir.set(Math.cos(az) * Math.cos(elev), Math.sin(az) * Math.cos(elev), Math.sin(elev)).normalize();
    const afternoonWeight = Math.max(0, 1.0 - Math.abs(currentTod - 14.5) / 2.6);
    if (afternoonWeight > 0) {
      curSunDir.lerp(baseRayDir, afternoonWeight * 0.72).normalize();
    }
    const heroGoldenWeight = atmoSmoothstep(16.2, 17.4, currentTod) * (1.0 - atmoSmoothstep(18.2, 19.2, currentTod));
    if (heroGoldenWeight > 0) {
      curSunDir.lerp(heroEveningDir, heroGoldenWeight * 0.92).normalize();
    }
    if (effNight > 0.55) {
      curSunDir.lerp(nightMoonDir, atmoSmoothstep(0.55, 0.92, effNight)).normalize();
    }

    ray.copy(curSunDir).multiplyScalar(74);
    sunDirUniform.value.copy(curSunDir);
    sunLightScaleUniform.value = THREE.MathUtils.lerp(0.18, sunWarmth, 1.0 - effNight);
    lanternGlowUniform.value = extTod ? Math.max(k.lanternGlow, extTod.lanternGlow) : k.lanternGlow;

    // Gentle scene.fog (kept restrained so 5-layer aerial perspective carries vastness without grey wall)
    scene.fog.color.copy(cFog);
    scene.fog.density = (k.fogDensity * fogMult * 0.58 + 0.0045 * nTemple + 0.0028 * nLane) * fogScale;

    ambient.color.copy(cAmbSky);
    ambient.groundColor.copy(cAmbGround);
    ambient.intensity = k.ambientIntensity + 0.14 * nTemple + 0.16 * nLane;

    sun.color.copy(cSun);
    sun.intensity = (k.sunIntensity - 0.14 * nTemple - 0.08 * nLane) * sunWarmth;

    bounce.color.copy(cBounce);
    bounce.intensity = k.bounceIntensity;
    bounce.position.set(-curSunDir.x * 58, -curSunDir.y * 58, 22);

    // Sky dome uniforms
    skyMat.uniforms.horizon.value.copy(cHor);
    skyMat.uniforms.zenith.value.copy(cZen);
    skyMat.uniforms.night.value = effNight;
    skyMat.uniforms.dream.value = Math.max(nTemple, nLane);
    skyMat.uniforms.uTime.value = t;
    skyMat.uniforms.uSunset.value = sunsetAmt;
    skyMat.uniforms.sunDir.value.copy(curSunDir);
    skyMat.uniforms.uSunColor.value.copy(cSun);
    skyMat.uniforms.uCloudDrift.value = cloudDrift;
    skyMat.uniforms.uSkySat.value = skySat;
    skyMat.uniforms.uHorizonHaze.value = horizonHaze;

    // Distant landscape atmospheric uniforms
    const distU = distantGroup.userData.uniforms;
    if (distU) {
      distU.uTime.value = t;
      distU.uSunDir.value.copy(curSunDir);
      distU.uHorizon.value.copy(cHor);
      distU.uZenith.value.copy(cZen);
      distU.uMistWarm.value.copy(cMistWarm);
      distU.uMistCool.value.copy(cMistCool);
      distU.uSunColor.value.copy(cSun);
      distU.uNight.value = effNight;
      distU.uSunset.value = sunsetAmt;
      distU.uMistAmt.value = mistAmt;
      distU.uAerial.value = aerial;
    }

    // Shadow frustum tracking + texel-stabilized cadence (never re-render shadow map when static)
    shadowFrameCounter++;
    const updateInterval = Math.max(1, Number(activePreset.shadowUpdateInterval) || 1);
    const todJumped = Math.abs(currentTod - prevTodForShadow) > 0.04;
    const distSq = shadowTarget.distanceToSquared(eyeVec);
    const movedFar = distSq > 144;
    const movedStep = distSq > 3.0;
    const sunShifted = lastSunDir.distanceToSquared(curSunDir) > 0.004;
    if (todJumped || movedFar || sunShifted || (movedStep && (shadowFrameCounter % updateInterval === 0))) {
      // Snap shadow target slightly to reduce shimmering
      shadowTarget.set(
        Math.round(eyeVec.x * 2) * 0.5,
        Math.round(eyeVec.y * 2) * 0.5,
        Math.round(eyeVec.z * 2) * 0.5
      );
      lastSunDir.copy(curSunDir);
      prevTodForShadow = currentTod;
      sun.target.position.copy(shadowTarget);
      sun.position.copy(shadowTarget).add(ray);
      sun.shadow.needsUpdate = true;
      if (renderer && renderer.shadowMap) renderer.shadowMap.needsUpdate = true;
    }

    currentSunset = sunsetAmt;
    currentNight = effNight;
    currentMist = mistAmt;
    const cfgBloom = Number.isFinite(paintCfg.bloomStrength) ? paintCfg.bloomStrength : k.bloomStrength;
    currentBloomStrength = activePreset.bloomEnabled === false ? 0.0 : Math.min(0.32, Math.max(cfgBloom, k.bloomStrength) * 0.92);

    // Sync post uniforms if already built
    if (postState) {
      postState.compMat.uniforms.uBloomDyn.value = currentBloomStrength;
      postState.compMat.uniforms.uFogColor.value.copy(cFog);
      postState.compMat.uniforms.uMistWarm.value.copy(cMistWarm);
      postState.compMat.uniforms.uMistCool.value.copy(cMistCool);
      postState.compMat.uniforms.uAtmoFog.value = mistAmt * aerial;
      postState.compMat.uniforms.uSunScatter.value = sunsetAmt * sunScatterMult;
      postState.compMat.uniforms.uNight.value = effNight;
      postState.compMat.uniforms.uSunDir.value.copy(curSunDir);
      postState.compMat.uniforms.uSunColor.value.copy(cSun);
    }

    return {
      tod: currentTod,
      night: effNight,
      sunset: sunsetAmt,
      mist: mistAmt,
      lanternGlow: lanternGlowUniform.value,
      sunDir: curSunDir,
    };
  }

  function buildPost(sceneRT, normalRT, bloomA, bloomB, quadGeo) {
    const qGeo = quadGeo || new THREE.PlaneGeometry(2, 2);
    const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const makeQuad = (mat) => {
      const s = new THREE.Scene();
      s.add(new THREE.Mesh(qGeo, mat));
      return s;
    };

    const rtOpts = {
      type: bloomA ? bloomA.texture.type : THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    };
    const shaftRT = new THREE.WebGLRenderTarget(
      Math.max(1, (bloomA && bloomA.width) || 320),
      Math.max(1, (bloomA && bloomA.height) || 180),
      rtOpts
    );

    const extractMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null },
        threshold: { value: 0.62 },
        knee: { value: 0.44 },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float threshold, knee;
        varying vec2 vUv;
        void main() {
          vec3 c = texture2D(tDiffuse, vUv).rgb;
          float br = max(c.r, max(c.g, c.b));
          float soft = clamp(br - threshold + knee, 0.0, 2.0 * knee);
          soft = (soft * soft) / (4.0 * knee + 0.0001);
          float w = max(soft, br - threshold) / max(br, 0.0001);
          // Warm golden bias for restrained sun/lantern glow
          vec3 tint = mix(vec3(1.0), vec3(1.06, 0.96, 0.84), 0.35);
          gl_FragColor = vec4(c * clamp(w, 0.0, 1.0) * tint, 1.0);
        }
      `,
    });

    const blurMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null },
        dir: { value: new THREE.Vector2(1, 0) },
        texel: { value: new THREE.Vector2(0.003, 0.003) },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec2 dir, texel;
        varying vec2 vUv;
        void main() {
          vec2 o = dir * texel;
          vec3 s = texture2D(tDiffuse, vUv).rgb * 0.227027;
          s += texture2D(tDiffuse, clamp(vUv + o * 1.3846, vec2(0.001), vec2(0.999))).rgb * 0.316216;
          s += texture2D(tDiffuse, clamp(vUv - o * 1.3846, vec2(0.001), vec2(0.999))).rgb * 0.316216;
          s += texture2D(tDiffuse, clamp(vUv + o * 3.2308, vec2(0.001), vec2(0.999))).rgb * 0.070270;
          s += texture2D(tDiffuse, clamp(vUv - o * 3.2308, vec2(0.001), vec2(0.999))).rgb * 0.070270;
          gl_FragColor = vec4(s, 1.0);
        }
      `,
    });

    // Screen-space volumetric crepuscular sun shafts (quarter-res radial depth-occlusion scatter)
    const shaftMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        uSunScreenUV: { value: new THREE.Vector2(0.18, 0.82) },
        uSunVisible: { value: 0.0 },
        uShaftTaps: { value: 6.0 },
        camNear: { value: camera.near || 0.065 },
        camFar: { value: camera.far || 560 },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D tDiffuse, tDepth;
        uniform vec2 uSunScreenUV;
        uniform float uSunVisible, uShaftTaps, camNear, camFar;
        varying vec2 vUv;
        float linDepth(vec2 uv) {
          float z = texture2D(tDepth, clamp(uv, vec2(0.001), vec2(0.999))).r * 2.0 - 1.0;
          return (2.0 * camNear * camFar) / max(camFar + camNear - z * (camFar - camNear), 0.0001);
        }
        void main() {
          if (uSunVisible <= 0.005 || uShaftTaps < 0.5) {
            gl_FragColor = vec4(0.0);
            return;
          }
          vec2 delta = (uSunScreenUV - vUv);
          float distToSun = length(delta);
          float taps = clamp(uShaftTaps, 1.0, 8.0);
          vec2 stepUv = delta * (0.78 / taps);
          vec2 uv = vUv;
          float accum = 0.0;
          float decay = 1.0;
          float decayStep = mix(0.76, 0.84, (taps - 4.0) * 0.25);
          for (int i = 0; i < 8; i++) {
            if (float(i) >= taps) break;
            uv += stepUv;
            vec2 cuv = clamp(uv, vec2(0.002), vec2(0.998));
            float d = linDepth(cuv);
            float skyOpen = smoothstep(65.0, 260.0, d);
            vec3 skyTap = texture2D(tDiffuse, cuv).rgb;
            float tapLum = dot(skyTap, vec3(0.35, 0.45, 0.20));
            accum += skyOpen * clamp(tapLum, 0.0, 1.6) * decay;
            decay *= decayStep;
          }
          float radialFalloff = exp(-distToSun * 1.45);
          float energy = (accum / taps) * radialFalloff * uSunVisible;
          gl_FragColor = vec4(vec3(energy), 1.0);
        }
      `,
    });

    const compMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null },
        tBloom: { value: null },
        tShafts: { value: shaftRT.texture },
        tDepth: { value: null },
        tNormal: { value: null },
        hasDepth: { value: renderer.capabilities.isWebGL2 ? 1 : 0 },
        hasNormal: { value: 0 },
        texel: { value: new THREE.Vector2(0.001, 0.001) },
        resolution: { value: new THREE.Vector2(1280, 720) },
        camNear: { value: camera.near || 0.065 },
        camFar: { value: camera.far || 560 },
        uCamPos: { value: new THREE.Vector3() },
        uCamForward: { value: new THREE.Vector3(0, -1, 0) },
        uCamRight: { value: new THREE.Vector3(-1, 0, 0) },
        uCamUp: { value: new THREE.Vector3(0, 0, 1) },
        uTanHalfFov: { value: Math.tan(THREE.MathUtils.degToRad(camera.fov || 61.9) * 0.5) },
        uAspect: { value: camera.aspect || 1.777 },
        uBloomDyn: { value: 0.22 },
        uFogColor: { value: new THREE.Color(0xe8b98b) },
        uMistWarm: { value: new THREE.Color(0xffd79e) },
        uMistCool: { value: new THREE.Color(0xa6b7da) },
        uSunDir: { value: baseRayDir.clone() },
        uSunColor: { value: new THREE.Color(0xffba68) },
        uAtmoFog: { value: 0.72 },
        uSunScatter: { value: 1.0 },
        uNight: { value: 0.0 },
        uShaftStrength: { value: 0.34 },
        uAoStrength: { value: 0.30 },
        uAoTaps: { value: 6.0 },
        // Painterly tuning (live uniforms, clean filmic defaults near 0 outline / 0 posterization)
        uNormalInk: { value: 0.02 },
        uInkStrength: { value: 0.02 },
        uLumaEdgeStrength: { value: 0.04 },
        uInkDist: { value: 52.0 },
        uInkColor: { value: new THREE.Vector3(0.24, 0.21, 0.28) },
        uPaperGrain: { value: 0.035 },
        uPaperRelief: { value: 0.16 },
        uShadowCool: { value: 0.36 },
        uVibrance: { value: 1.14 },
        uGouacheSteps: { value: 0.0 },
        uPigmentPool: { value: 0.06 },
        uFeltGrain: { value: 0.08 },
        uPaperTint: { value: new THREE.Vector3(1.01, 0.995, 0.97) },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D tDiffuse, tBloom, tShafts, tDepth, tNormal;
        uniform float hasDepth, hasNormal, camNear, camFar, uTanHalfFov, uAspect;
        uniform float uBloomDyn, uAtmoFog, uSunScatter, uNight, uShaftStrength;
        uniform float uAoStrength, uAoTaps;
        uniform float uNormalInk, uInkStrength, uLumaEdgeStrength, uInkDist;
        uniform float uPaperGrain, uPaperRelief, uShadowCool, uVibrance, uGouacheSteps, uPigmentPool, uFeltGrain;
        uniform vec2 texel, resolution;
        uniform vec3 uCamPos, uCamForward, uCamRight, uCamUp;
        uniform vec3 uFogColor, uMistWarm, uMistCool, uSunDir, uSunColor;
        uniform vec3 uInkColor, uPaperTint;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float paperNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        float rotNoise(vec2 p) {
          const mat2 r1 = mat2(0.80, 0.60, -0.60, 0.80);
          const mat2 r2 = mat2(0.88, -0.47, 0.47, 0.88);
          return paperNoise(r1 * p) * 0.58 + paperNoise(r2 * p * 1.93 + vec2(5.1, 2.7)) * 0.42;
        }
        float linDepth(vec2 uv) {
          float z = texture2D(tDepth, clamp(uv, vec2(0.001), vec2(0.999))).r * 2.0 - 1.0;
          return (2.0 * camNear * camFar) / max(camFar + camNear - z * (camFar - camNear), 0.0001);
        }

        // ACES Filmic tone mapping with soft luminance shadow retention
        vec3 acesFilmic(vec3 x) {
          x = max(x, vec3(0.0));
          vec3 a = x * (2.51 * x + 0.03);
          vec3 b = x * (2.43 * x + 0.59) + 0.14;
          return clamp(a / max(b, vec3(0.0001)), 0.0, 1.0);
        }

        void main() {
          vec3 hdr = texture2D(tDiffuse, vUv).rgb;
          vec3 bloom = (uBloomDyn > 0.001) ? texture2D(tBloom, vUv).rgb : vec3(0.0);
          float shaft = (uShaftStrength > 0.001) ? texture2D(tShafts, vUv).r * uShaftStrength : 0.0;
          vec3 col = hdr + bloom * uBloomDyn + uSunColor * shaft * (0.68 + 0.42 * uSunScatter);

          float dC = hasDepth > 0.5 ? linDepth(vUv) : 100.0;
          float isSky = smoothstep(camFar * 0.84, camFar * 0.94, dC);

          // Subtle Depth-Based Contact AO (grounds stones, curbs, buildings, characters without black halos)
          if (hasDepth > 0.5 && uAoStrength > 0.005 && uAoTaps > 0.5 && isSky < 0.99 && dC < 85.0) {
            float radiusPx = clamp(24.0 / max(dC, 1.5), 1.6, 7.5);
            float baseAng = hash(vUv * resolution) * 6.283185;
            float aoSum = 0.0;
            float tapCount = 0.0;
            for (int i = 0; i < 8; i++) {
              if (float(i) >= uAoTaps) break;
              float ang = baseAng + float(i) * (6.283185 / max(uAoTaps, 1.0));
              vec2 off = vec2(cos(ang), sin(ang)) * texel * radiusPx * (0.65 + 0.45 * fract(float(i) * 0.618));
              float dS = linDepth(vUv + off);
              float dz = dC - dS;
              float rangeCheck = smoothstep(1.85, 0.12, abs(dz));
              float occ = smoothstep(0.035, 0.42, dz) * rangeCheck;
              aoSum += occ;
              tapCount += 1.0;
            }
            float ao = 1.0 - (aoSum / max(tapCount, 1.0)) * uAoStrength * (1.0 - smoothstep(42.0, 82.0, dC)) * (1.0 - isSky);
            col *= clamp(ao, 0.62, 1.0);
          }

          // Optional Whisper-Soft Painterly Edge / Crease Accent (near 0 by default -> zero black comic outlines)
          if (hasNormal > 0.5 && (uNormalInk > 0.015 || uInkStrength > 0.015)) {
            vec3 nC = texture2D(tNormal, vUv).rgb;
            float isGeom = step(0.05, length(nC));
            vec3 nN = texture2D(tNormal, clamp(vUv + vec2(0.0, texel.y), vec2(0.0), vec2(1.0))).rgb;
            vec3 nS = texture2D(tNormal, clamp(vUv - vec2(0.0, texel.y), vec2(0.0), vec2(1.0))).rgb;
            vec3 nE = texture2D(tNormal, clamp(vUv + vec2(texel.x, 0.0), vec2(0.0), vec2(1.0))).rgb;
            vec3 nW = texture2D(tNormal, clamp(vUv - vec2(texel.x, 0.0), vec2(0.0), vec2(1.0))).rgb;
            float nDiff = length(nN - nS) + length(nE - nW);
            float nFade = 1.0 - smoothstep(16.0, uInkDist, dC);
            float treadAtten = (nC.z > 0.75 && isGeom > 0.5) ? 0.35 : 1.0;
            float edge = smoothstep(0.58, 1.20, nDiff) * uNormalInk * nFade * isGeom * treadAtten;
            if (hasDepth > 0.5 && uInkStrength > 0.015) {
              float dR = linDepth(vUv + vec2(texel.x, 0.0));
              float dL = linDepth(vUv - vec2(texel.x, 0.0));
              float dU = linDepth(vUv + vec2(0.0, texel.y));
              float dD = linDepth(vUv - vec2(0.0, texel.y));
              float dGrad = abs(dR - dL) + abs(dU - dD);
              edge = max(edge, smoothstep(1.05, 3.2, dGrad / max(dC * 0.08, 0.08)) * uInkStrength * nFade);
            }
            col = mix(col, col * uInkColor, clamp(edge, 0.0, 0.45));
          }

          // Subtle pigment pooling in local contrast (never darkens sky or flat treads)
          if (uPigmentPool > 0.01 && isSky < 0.99) {
            vec3 cN = texture2D(tDiffuse, clamp(vUv + vec2(0.0, texel.y), vec2(0.0), vec2(1.0))).rgb;
            vec3 cS = texture2D(tDiffuse, clamp(vUv - vec2(0.0, texel.y), vec2(0.0), vec2(1.0))).rgb;
            vec3 cE = texture2D(tDiffuse, clamp(vUv + vec2(texel.x, 0.0), vec2(0.0), vec2(1.0))).rgb;
            vec3 cW = texture2D(tDiffuse, clamp(vUv - vec2(texel.x, 0.0), vec2(0.0), vec2(1.0))).rgb;
            float lEdge = length(cN - cS) + length(cE - cW);
            col *= 1.0 - clamp(lEdge * uPigmentPool * 0.25 * (1.0 - isSky), 0.0, 0.16);
          }

          // 5-Layer Z-Up Distance + Height + Sun-Directional Atmospheric Scattering
          if (hasDepth > 0.5 && uAtmoFog > 0.01 && isSky < 0.995) {
            vec2 ndc = vUv * 2.0 - 1.0;
            vec3 rayUnnorm = uCamForward + uCamRight * (ndc.x * uTanHalfFov * uAspect) + uCamUp * (ndc.y * uTanHalfFov);
            vec3 worldDir = rayUnnorm / max(length(rayUnnorm), 0.0001);
            float viewDist = dC / max(dot(worldDir, uCamForward), 0.12);
            vec3 worldPos = uCamPos + worldDir * viewDist;

            vec3 sDir = uSunDir / max(length(uSunDir), 0.0001);
            float mie = pow(max(dot(worldDir, sDir), 0.0001), 3.4);

            // Height-dependent golden valley mist (stronger near valley floor z = 1.5..12m)
            float heightMist = exp(-max(0.0, worldPos.z - 1.8) * 0.072);
            float mistWisp = 0.86 + 0.28 * rotNoise(vUv * vec2(5.2, 3.1));
            float distFade = 1.0 - exp(-max(0.0, viewDist - 16.0) * 0.0044 * max(0.35, uAtmoFog));
            float valleyVeil = distFade * (0.42 + 0.62 * heightMist) * mistWisp * clamp(uAtmoFog * 0.52, 0.0, 0.72) * (1.0 - isSky);

            vec3 scatterCol = mix(uMistCool, uMistWarm, clamp(mie * 0.88 + uSunScatter * 0.20, 0.0, 1.0));
            scatterCol = mix(uFogColor, scatterCol, 0.68);
            col = mix(col, scatterCol, clamp(valleyVeil, 0.0, 0.74));
          }

          // ACES Filmic Tone Mapping + Shadow Color Retention (never crushed black!)
          vec3 mapped = acesFilmic(col * 0.96);
          float rawLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          float mappedLuma = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
          vec3 chromaSafe = col * (mappedLuma / max(rawLuma, 0.0001));
          col = mix(mapped, clamp(chromaSafe, 0.0, 1.0), 0.24);

          // Optional tiny gouache step (0.0 by default -> smooth filmic gradients)
          if (uGouacheSteps > 0.01) {
            float gl = dot(col, vec3(0.2126, 0.7152, 0.0722));
            float bands = 6.0;
            float scaled = gl * bands;
            float qLuma = (floor(scaled) + smoothstep(0.15, 0.85, fract(scaled))) / bands;
            col *= mix(gl, qLuma, clamp(uGouacheSteps * 0.35, 0.0, 0.45)) / max(gl, 0.0001);
          }

          // Cool violet-blue shadow tint & subtle warm highlight balance
          float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
          float sat = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
          col = mix(vec3(l), col, uVibrance - 0.16 * sat);

          float shMask = smoothstep(0.42, 0.05, l);
          vec3 coolShadowShift = mix(vec3(1.03, 1.01, 0.97), vec3(0.91, 0.95, 1.11), shMask);
          col = mix(col, col * coolShadowShift, clamp(uShadowCool, 0.0, 0.65));

          // Whisper-soft painterly paper tooth (subtle surface warmth without harsh grain)
          if (uPaperGrain > 0.002) {
            vec2 px = vUv * resolution;
            float skyFade = isSky > 0.5 ? 0.88 : smoothstep(220.0, 400.0, dC) * 0.82;
            float surfaceAtten = (1.0 - skyFade) * (0.45 + 0.55 * smoothstep(0.04, 0.28, l));
            float h0 = rotNoise(px * 0.24);
            float hX = rotNoise((px + vec2(1.4, 0.0)) * 0.24);
            col *= 1.0 + (h0 - 0.5) * (uPaperGrain + uFeltGrain * 0.04) * surfaceAtten;
            col *= 1.0 + (hX - h0) * uPaperRelief * 0.28 * surfaceAtten;
          }

          col *= mix(vec3(1.0), uPaperTint, 0.18 + smoothstep(0.08, 0.45, l) * 0.22);
          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
          #include <colorspace_fragment>
        }
      `,
    });

    postState = {
      qGeo,
      postCam,
      shaftRT,
      extractMat,
      blurMat,
      shaftMat,
      compMat,
      extractScene: makeQuad(extractMat),
      blurScene: makeQuad(blurMat),
      shaftScene: makeQuad(shaftMat),
      compScene: makeQuad(compMat),
    };
    return postState;
  }

  const savedClearColor = new THREE.Color();

  function renderPost(
    sceneRT,
    normalRT,
    bloomA,
    bloomB,
    hasDepth,
    skyMesh,
    laneHaze,
    noNormalInkObjects = [],
    canopyObjects = [],
    normalOverrideMat = null,
    canopyMaskMat = null
  ) {
    if (!postState) {
      buildPost(sceneRT, normalRT, bloomA, bloomB, null);
    }

    const w = Math.max(1, sceneRT.width || 1280);
    const h = Math.max(1, sceneRT.height || 720);
    const bw = Math.max(1, (bloomA && bloomA.width) || (w >> 2) || 320);
    const bh = Math.max(1, (bloomA && bloomA.height) || (h >> 2) || 180);

    if (postState.shaftRT.width !== bw || postState.shaftRT.height !== bh) {
      postState.shaftRT.setSize(bw, bh);
    }

    // Read painterly params cleanly; keep outlines near 0 by default (softening legacy 0.42/0.45 interim values)
    const pCfg = (cfg && cfg.painterly) || {};
    const rawNormalInk = Number.isFinite(pCfg.normalInk) ? pCfg.normalInk : 0.0;
    const rawInkStrength = Number.isFinite(pCfg.inkStrength) ? pCfg.inkStrength : 0.0;
    const effNormalInk = (rawNormalInk === 0.42 || rawNormalInk <= 0.04) ? 0.0 : rawNormalInk * 0.25;
    const effInkStrength = (rawInkStrength === 0.45 || rawInkStrength <= 0.04) ? 0.0 : rawInkStrength * 0.25;
    const effLumaEdge = Number.isFinite(pCfg.lumaEdgeStrength)
      ? (pCfg.lumaEdgeStrength === 0.16 ? 0.03 : pCfg.lumaEdgeStrength * 0.35)
      : 0.03;
    const effGouache = Number.isFinite(pCfg.gouacheSteps)
      ? (pCfg.gouacheSteps <= 0.06 ? 0.0 : pCfg.gouacheSteps * 0.4)
      : 0.0;
    const isLowPreset = activePreset.name === 'low';
    const isMediumPreset = activePreset.name === 'medium';

    const cu = postState.compMat.uniforms;
    cu.texel.value.set(1 / w, 1 / h);
    cu.resolution.value.set(w, h);
    cu.camNear.value = camera.near || 0.065;
    cu.camFar.value = camera.far || 560;
    cu.uTanHalfFov.value = Math.tan(THREE.MathUtils.degToRad(camera.fov || 61.9) * 0.5);
    cu.uAspect.value = camera.aspect || w / h;

    camera.updateMatrixWorld();
    cu.uCamPos.value.copy(camera.position);
    camForward.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
    camRight.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
    camUp.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();
    cu.uCamForward.value.copy(camForward);
    cu.uCamRight.value.copy(camRight);
    cu.uCamUp.value.copy(camUp);

    cu.uNormalInk.value = effNormalInk;
    cu.uInkStrength.value = effInkStrength;
    cu.uLumaEdgeStrength.value = effLumaEdge;
    cu.uGouacheSteps.value = effGouache;
    if (Number.isFinite(pCfg.inkDist)) cu.uInkDist.value = pCfg.inkDist;
    if (Array.isArray(pCfg.inkColor) && pCfg.inkColor.length >= 3) {
      cu.uInkColor.value.set(pCfg.inkColor[0], pCfg.inkColor[1], pCfg.inkColor[2]);
    }
    if (Number.isFinite(pCfg.paperGrain)) cu.uPaperGrain.value = isLowPreset ? 0.0 : Math.min(0.08, pCfg.paperGrain * 0.45);
    if (Number.isFinite(pCfg.paperRelief)) cu.uPaperRelief.value = isLowPreset ? 0.0 : Math.min(0.32, pCfg.paperRelief * 0.36);
    if (Number.isFinite(pCfg.feltGrain)) cu.uFeltGrain.value = isLowPreset ? 0.0 : Math.min(0.18, pCfg.feltGrain * 0.35);
    if (Number.isFinite(pCfg.shadowCool)) cu.uShadowCool.value = Math.min(0.55, pCfg.shadowCool * 0.85);
    if (Number.isFinite(pCfg.vibrance)) cu.uVibrance.value = pCfg.vibrance;
    if (Number.isFinite(pCfg.pigmentPool)) cu.uPigmentPool.value = isLowPreset ? 0.0 : Math.min(0.14, pCfg.pigmentPool * 0.3);
    if (Array.isArray(pCfg.paperTint) && pCfg.paperTint.length >= 3) {
      cu.uPaperTint.value.set(pCfg.paperTint[0], pCfg.paperTint[1], pCfg.paperTint[2]);
    }

    const aoQ = isLowPreset ? 'off' : String(activePreset.aoQuality || 'medium').toLowerCase();
    cu.uAoTaps.value = aoQ === 'off' ? 0.0 : aoQ === 'low' ? 4.0 : aoQ === 'high' ? 8.0 : 6.0;
    cu.uAoStrength.value = aoQ === 'off' ? 0.0 : aoQ === 'low' ? 0.22 : aoQ === 'high' ? 0.34 : 0.28;

    postState.blurMat.uniforms.texel.value.set(1.25 / bw, 1.25 / bh);

    // 1. Render main HDR scene + depth into sceneRT
    renderer.setRenderTarget(sceneRT);
    renderer.clear();
    renderer.render(scene, camera);

    // 2. Skip expensive full-scene normal pass when outline ink is near zero!
    const needNormalPass = Boolean(normalRT && normalOverrideMat && (effNormalInk > 0.015 || effInkStrength > 0.015));
    cu.hasNormal.value = needNormalPass ? 1 : 0;
    if (needNormalPass) {
      renderer.getClearColor(savedClearColor);
      const savedAlpha = renderer.getClearAlpha();
      const prevSkyVis = skyMesh ? skyMesh.visible : false;
      const prevHazeVis = laneHaze ? laneHaze.visible : false;
      const prevOverride = scene.overrideMaterial;
      const prevAutoClear = renderer.autoClear;
      const noInkSet = new Set(Array.isArray(noNormalInkObjects) ? noNormalInkObjects : []);
      const hiddenForNormal = [];
      scene.traverse((obj) => {
        if (!obj.visible) return;
        if (
          obj === skyMesh ||
          obj === laneHaze ||
          obj === distantGroup ||
          noInkSet.has(obj) ||
          obj.userData?.noNormalInk ||
          obj.isSprite ||
          obj.material?.blending === THREE.AdditiveBlending
        ) {
          obj.visible = false;
          hiddenForNormal.push(obj);
        }
      });
      scene.overrideMaterial = normalOverrideMat;
      renderer.setRenderTarget(normalRT);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      renderer.render(scene, camera);
      if (Array.isArray(canopyObjects) && canopyObjects.length && canopyMaskMat) {
        const childVis = scene.children.map((ch) => {
          const v = ch.visible;
          ch.visible = false;
          return v;
        });
        for (const c of canopyObjects) c.visible = true;
        scene.overrideMaterial = canopyMaskMat;
        renderer.autoClear = false;
        renderer.render(scene, camera);
        renderer.autoClear = prevAutoClear;
        for (let idx = 0; idx < scene.children.length; idx++) {
          scene.children[idx].visible = childVis[idx];
        }
      }
      scene.overrideMaterial = prevOverride;
      for (const obj of hiddenForNormal) obj.visible = true;
      if (skyMesh) skyMesh.visible = prevSkyVis;
      if (laneHaze) laneHaze.visible = prevHazeVis;
      renderer.setClearColor(savedClearColor, savedAlpha);
    }

    // 3. Restrained Golden Bloom + Screen-Space Volumetric Sun Shafts
    // Completely skip bloom extract/blur passes when bloomEnabled is false (e.g. low preset)
    const bloomEnabled = activePreset.bloomEnabled !== false && currentBloomStrength > 0.001 && bloomA && bloomB;
    if (bloomEnabled) {
      postState.extractMat.uniforms.tDiffuse.value = sceneRT.texture;
      renderer.setRenderTarget(bloomA);
      renderer.render(postState.extractScene, postState.postCam);
      const blurPasses = isMediumPreset ? 1 : 2;
      for (let pass = 0; pass < blurPasses; pass++) {
        postState.blurMat.uniforms.tDiffuse.value = bloomA.texture;
        postState.blurMat.uniforms.dir.value.set(1 + pass * 0.7, 0);
        renderer.setRenderTarget(bloomB);
        renderer.render(postState.blurScene, postState.postCam);
        postState.blurMat.uniforms.tDiffuse.value = bloomB.texture;
        postState.blurMat.uniforms.dir.value.set(0, 1 + pass * 0.7);
        renderer.setRenderTarget(bloomA);
        renderer.render(postState.blurScene, postState.postCam);
      }
    }

    // Volumetric crepuscular sun shafts through tree canopies (SKIPPED on low preset or night)
    const allowShafts = Boolean(hasDepth && !isLowPreset && currentNight < 0.85 && bloomB);
    sunWorldPos.copy(camera.position).addScaledVector(curSunDir, 450);
    sunProj.copy(sunWorldPos).project(camera);
    const sunDotFwd = camForward.dot(curSunDir);
    const sunVis = allowShafts ? atmoSmoothstep(0.05, 0.55, sunDotFwd) * (1.0 - atmoSmoothstep(0.45, 0.85, currentNight)) : 0.0;

    if (sunVis > 0.005) {
      const su = postState.shaftMat.uniforms;
      su.tDiffuse.value = sceneRT.texture;
      su.tDepth.value = sceneRT.depthTexture;
      su.uSunScreenUV.value.set(sunProj.x * 0.5 + 0.5, sunProj.y * 0.5 + 0.5);
      su.uSunVisible.value = sunVis;
      su.uShaftTaps.value = isMediumPreset ? 4.0 : activePreset.name === 'high' ? 6.0 : 8.0;
      su.camNear.value = camera.near || 0.065;
      su.camFar.value = camera.far || 560;
      renderer.setRenderTarget(postState.shaftRT);
      renderer.render(postState.shaftScene, postState.postCam);

      if (!isMediumPreset) {
        // Soft blur pass on high/cinematic to eliminate radial stepping
        postState.blurMat.uniforms.tDiffuse.value = postState.shaftRT.texture;
        postState.blurMat.uniforms.dir.value.set(1.1, 0);
        renderer.setRenderTarget(bloomB);
        renderer.render(postState.blurScene, postState.postCam);
        postState.blurMat.uniforms.tDiffuse.value = bloomB.texture;
        postState.blurMat.uniforms.dir.value.set(0, 1.1);
        renderer.setRenderTarget(postState.shaftRT);
        renderer.render(postState.blurScene, postState.postCam);
      }

      cu.uShaftStrength.value = (0.20 + 0.24 * currentSunset) * sunVis;
    } else {
      cu.uShaftStrength.value = 0.0;
    }

    // 4. Final Filmic Composite
    cu.tDiffuse.value = sceneRT.texture;
    cu.tBloom.value = bloomA ? bloomA.texture : sceneRT.texture;
    cu.tShafts.value = postState.shaftRT.texture;
    cu.tDepth.value = hasDepth ? sceneRT.depthTexture : null;
    cu.tNormal.value = normalRT ? normalRT.texture : null;
    cu.hasDepth.value = hasDepth ? 1 : 0;
    cu.uBloomDyn.value = bloomEnabled ? currentBloomStrength : 0.0;

    renderer.setRenderTarget(null);
    renderer.render(postState.compScene, postState.postCam);
  }

  return {
    sun,
    ambient,
    bounce,
    sky,
    distantGroup,
    uniforms: {
      sunDir: sunDirUniform,
      sunLightScale: sunLightScaleUniform,
      lanternGlow: lanternGlowUniform,
    },
    update,
    setQuality,
    buildPost,
    renderPost,
  };
}
