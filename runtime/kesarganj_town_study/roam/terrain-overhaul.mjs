// Phases 1 & 5: Terrain, road, puddles, stone scatter, and building/stone weathering.
// Plain script module (no import/export or closing script tags) bundled by pack.py and lookdev_server.py.
// Z-up coordinate system: ground plane is XY, elevation is Z.

const TO_FALLBACK_TEX_CACHE = {
  albedo: null,
  normal: null,
  rough: null,
  moss: null,
  damp: null,
  masonry: null,
  roof: null,
  edge: null,
  shadowDisc: null,
  leafFallback: null,
};

function toMakeSolidDataTexture(r, g, b, a, srgb = false) {
  if (typeof THREE === 'undefined') return null;
  const data = new Uint8Array([
    r, g, b, a, r, g, b, a,
    r, g, b, a, r, g, b, a,
  ]);
  const tex = new THREE.DataTexture(data, 2, 2, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function toGetFallbackTextures() {
  if (typeof THREE === 'undefined') return TO_FALLBACK_TEX_CACHE;
  if (!TO_FALLBACK_TEX_CACHE.albedo) {
    TO_FALLBACK_TEX_CACHE.albedo = toMakeSolidDataTexture(162, 132, 102, 255, true);
    TO_FALLBACK_TEX_CACHE.normal = toMakeSolidDataTexture(128, 128, 255, 255, false);
    TO_FALLBACK_TEX_CACHE.rough = toMakeSolidDataTexture(218, 218, 218, 255, false);
    TO_FALLBACK_TEX_CACHE.moss = toMakeSolidDataTexture(0, 0, 0, 255, false);
    TO_FALLBACK_TEX_CACHE.damp = toMakeSolidDataTexture(0, 0, 0, 255, false);
    TO_FALLBACK_TEX_CACHE.masonry = toMakeSolidDataTexture(156, 98, 72, 255, true);
    TO_FALLBACK_TEX_CACHE.roof = toMakeSolidDataTexture(148, 82, 56, 255, true);
    TO_FALLBACK_TEX_CACHE.edge = toMakeSolidDataTexture(0, 0, 255, 255, false);
  }
  return TO_FALLBACK_TEX_CACHE;
}

function toMakeContactShadowTexture() {
  if (TO_FALLBACK_TEX_CACHE.shadowDisc) return TO_FALLBACK_TEX_CACHE.shadowDisc;
  if (typeof THREE === 'undefined') return null;
  const size = 64;
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
      grad.addColorStop(0.42, 'rgba(255, 255, 255, 0.56)');
      grad.addColorStop(0.76, 'rgba(255, 255, 255, 0.16)');
      grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      TO_FALLBACK_TEX_CACHE.shadowDisc = tex;
      return tex;
    }
  }
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size * 2 - 1;
      const dy = (y + 0.5) / size * 2 - 1;
      const d = Math.min(1, Math.hypot(dx, dy));
      const a = Math.pow(Math.max(0, 1 - d), 1.85);
      const idx = (y * size + x) * 4;
      pixels[idx] = 255;
      pixels[idx + 1] = 255;
      pixels[idx + 2] = 255;
      pixels[idx + 3] = Math.round(a * 235);
    }
  }
  const tex = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  TO_FALLBACK_TEX_CACHE.shadowDisc = tex;
  return tex;
}

function toMakeFallbackLeafTexture() {
  if (TO_FALLBACK_TEX_CACHE.leafFallback) return TO_FALLBACK_TEX_CACHE.leafFallback;
  if (typeof THREE === 'undefined') return null;
  const size = 64;
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    if (g) {
      g.clearRect(0, 0, size, size);
      g.fillStyle = '#c98834';
      g.beginPath();
      g.ellipse(32, 32, 20, 9, 0.35, 0, Math.PI * 2);
      g.fill();
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      TO_FALLBACK_TEX_CACHE.leafFallback = tex;
      return tex;
    }
  }
  const tex = toMakeSolidDataTexture(200, 140, 56, 255, true);
  TO_FALLBACK_TEX_CACHE.leafFallback = tex;
  return tex;
}

function toEnsureWorldVaryings(shader) {
  const hasVertPos = /\bvarying\s+vec3\s+roamPosition\b/.test(shader.vertexShader);
  const hasVertNrm = /\bvarying\s+vec3\s+roamWorldNormal\b/.test(shader.vertexShader);
  if (!hasVertPos || !hasVertNrm) {
    const decl =
      (hasVertPos ? '' : 'varying vec3 roamPosition;\n') +
      (hasVertNrm ? '' : 'varying vec3 roamWorldNormal;\n');
    const assign =
      (hasVertPos ? '' : 'roamPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;\n') +
      (hasVertNrm
        ? ''
        : 'vec3 to_wn = (modelMatrix * vec4(normal, 0.0)).xyz;\n' +
          'float to_wnLen = dot(to_wn, to_wn);\n' +
          'roamWorldNormal = to_wnLen > 1e-8 ? to_wn * inversesqrt(to_wnLen) : vec3(0.0, 0.0, 1.0);\n');
    shader.vertexShader = decl + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n${assign}`
    );
  }
  const hasFragPos = /\bvarying\s+vec3\s+roamPosition\b/.test(shader.fragmentShader);
  const hasFragNrm = /\bvarying\s+vec3\s+roamWorldNormal\b/.test(shader.fragmentShader);
  if (!hasFragPos || !hasFragNrm) {
    const fDecl =
      (hasFragPos ? '' : 'varying vec3 roamPosition;\n') +
      (hasFragNrm ? '' : 'varying vec3 roamWorldNormal;\n');
    shader.fragmentShader = fDecl + shader.fragmentShader;
  }
}

function toResolveSharedUniforms(opts = {}) {
  const src = opts.uniforms || {};
  const env = opts.envConfig || null;
  const atlases = opts.atlases || {};
  const td = atlases.terrainDetail || {};
  const wm = atlases.weatheringMaps || {};
  const fb = toGetFallbackTextures();
  const turnoff = opts.turnoff || null;

  const makeVec3 = (x, y, z) =>
    typeof THREE !== 'undefined' && typeof THREE.Vector3 === 'function'
      ? new THREE.Vector3(x, y, z)
      : { x, y, z };
  const makeVec4 = (x, y, z, w) =>
    typeof THREE !== 'undefined' && typeof THREE.Vector4 === 'function'
      ? new THREE.Vector4(x, y, z, w)
      : { x, y, z, w };
  const makeCol = (r, g, b) =>
    typeof THREE !== 'undefined' && typeof THREE.Color === 'function'
      ? new THREE.Color(r, g, b)
      : { r, g, b };

  return {
    uToDetailAlbedo: src.uToDetailAlbedo || { value: td.albedo || td.map || fb.albedo },
    uToDetailNormal: src.uToDetailNormal || { value: td.normalMap || fb.normal },
    uToDetailRough: src.uToDetailRough || { value: td.roughnessMap || fb.rough },
    uToMossMask: src.uToMossMask || { value: wm.mossMask || fb.moss },
    uToDampStreaks: src.uToDampStreaks || { value: wm.dampStreaks || fb.damp },
    uToAgedMasonry: src.uToAgedMasonry || { value: wm.agedMasonry || fb.masonry },
    uToWeatheredRoof: src.uToWeatheredRoof || { value: wm.weatheredRoof || fb.roof },
    uToRoamEdge: src.uToRoamEdge || { value: (turnoff && turnoff.texture) || fb.edge },
    uToRoamEdgeBounds: src.uToRoamEdgeBounds || {
      value: (turnoff && turnoff.bounds) || makeVec4(16, 0, 150, 210),
    },
    uToSunDir: src.uToSunDir || opts.uSunDir || opts.sunDirUniform || { value: makeVec3(0.42, -0.58, 0.69) },
    uToSunLightScale: src.uToSunLightScale || opts.uSunLightScale || opts.sunLightScaleUniform || { value: 1.08 },
    uToSkyTop: src.uToSkyTop || opts.uSkyTopColor || { value: makeCol(0.38, 0.56, 0.84) },
    uToSkyHorizon: src.uToSkyHorizon || opts.uSkyHorizonColor || { value: makeCol(0.96, 0.72, 0.48) },
    uToNight: src.uToNight || opts.uNightFactor || { value: 0.0 },
    uToSunset: src.uToSunset || opts.uSunsetFactor || { value: 0.35 },
    uToTime: src.uToTime || opts.uOverhaulTime || opts.waterTime || { value: 0.0 },
    uToWeatherStrength: src.uToWeatherStrength || {
      value: env && env.painterly && Number.isFinite(env.painterly.weatheringStrength)
        ? env.painterly.weatheringStrength
        : 0.78,
    },
    uToMossBlend: src.uToMossBlend || {
      value: env && env.painterly && Number.isFinite(env.painterly.mossBlend)
        ? env.painterly.mossBlend
        : 0.76,
    },
    uToPuddleStrength: src.uToPuddleStrength || {
      value: Number.isFinite(opts.puddleStrength) ? opts.puddleStrength : 1.0,
    },
    uToBumpMult: src.uToBumpMult || {
      value: env && env.painterly && Number.isFinite(env.painterly.bumpMult)
        ? env.painterly.bumpMult
        : 0.85,
    },
  };
}

function toInjectColorAnchor(fragSrc, snippet) {
  if (fragSrc.includes('diffuseColor*=paint;')) {
    return fragSrc.replace('diffuseColor*=paint;', `diffuseColor*=paint;\n${snippet}`);
  }
  if (fragSrc.includes('diffuseColor *= paint;')) {
    return fragSrc.replace('diffuseColor *= paint;', `diffuseColor *= paint;\n${snippet}`);
  }
  if (fragSrc.includes('#include <map_fragment>')) {
    return fragSrc.replace('#include <map_fragment>', `#include <map_fragment>\n${snippet}`);
  }
  return fragSrc.replace('#include <color_fragment>', `#include <color_fragment>\n${snippet}`);
}

function toInjectNormalAnchor(fragSrc, snippet) {
  const arb = 'normal=perturbNormalArb(-vViewPosition,normal,vec2(dFdx(relief),dFdy(relief)),faceDirection);';
  const arbSp = 'normal = perturbNormalArb(-vViewPosition, normal, vec2(dFdx(relief), dFdy(relief)), faceDirection);';
  if (fragSrc.includes(arb)) {
    return fragSrc.replace(arb, `${arb}\n${snippet}`);
  }
  if (fragSrc.includes(arbSp)) {
    return fragSrc.replace(arbSp, `${arbSp}\n${snippet}`);
  }
  if (fragSrc.includes('#include <normal_fragment_maps>')) {
    return fragSrc.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${snippet}`);
  }
  return fragSrc.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n${snippet}`);
}

function injectTerrainOverhaulShader(shader, opts = {}) {
  if (!shader || typeof shader.vertexShader !== 'string' || typeof shader.fragmentShader !== 'string') {
    return shader;
  }
  if (shader.fragmentShader.includes('to_terrainOverhaulApplied')) {
    return shader;
  }

  const tile = Number.isFinite(opts.tile) ? opts.tile : 2;
  const flag = Number.isFinite(opts.flag) ? opts.flag : 0;
  if (tile !== 1 && tile !== 2 && tile !== 6) {
    return shader;
  }

  shader.uniforms = shader.uniforms || {};
  const shared = toResolveSharedUniforms(opts);
  for (const [k, v] of Object.entries(shared)) {
    if (!shader.uniforms[k]) shader.uniforms[k] = v;
  }

  toEnsureWorldVaryings(shader);

  const isGroundOrRoad = tile === 1 || tile === 2;
  const isTempleStone = flag === 15;

  const fragHeader = `
    uniform sampler2D uToDetailAlbedo;
    uniform sampler2D uToDetailNormal;
    uniform sampler2D uToDetailRough;
    uniform sampler2D uToMossMask;
    uniform sampler2D uToAgedMasonry;
    uniform sampler2D uToRoamEdge;
    uniform vec4 uToRoamEdgeBounds;
    uniform vec3 uToSunDir;
    uniform vec3 uToSkyTop;
    uniform vec3 uToSkyHorizon;
    uniform float uToSunLightScale;
    uniform float uToNight;
    uniform float uToSunset;
    uniform float uToTime;
    uniform float uToWeatherStrength;
    uniform float uToMossBlend;
    uniform float uToPuddleStrength;
    uniform float uToBumpMult;

    float to_hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    float to_noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = to_hash(i);
      float b = to_hash(i + vec2(1.0, 0.0));
      float c = to_hash(i + vec2(0.0, 1.0));
      float d = to_hash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }
    float to_fbm(vec2 p) {
      float sum = 0.0;
      sum += to_noise(p) * 0.56;
      sum += to_noise(p * 2.13 + vec2(5.2, 1.3)) * 0.29;
      sum += to_noise(p * 4.61 + vec2(2.1, 8.7)) * 0.15;
      return sum;
    }
    vec3 to_triplanar(sampler2D tex, vec3 pos, vec3 absN, float scale) {
      vec3 w = absN * absN * absN * absN;
      w /= max(dot(w, vec3(1.0)), 0.0001);
      vec3 q = pos / max(scale, 0.001);
      return texture2D(tex, q.yz).rgb * w.x
           + texture2D(tex, q.xz).rgb * w.y
           + texture2D(tex, q.xy).rgb * w.z;
    }
    vec3 to_safeNorm(vec3 v, vec3 fb) {
      float l2 = dot(v, v);
      return l2 > 1e-8 ? v * inversesqrt(l2) : fb;
    }
    vec3 to_perturbNormalArb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDir) {
      vec3 vSigmaX = dFdx(surf_pos);
      vec3 vSigmaY = dFdy(surf_pos);
      vec3 vN = surf_norm;
      vec3 R1 = cross(vSigmaY, vN);
      vec3 R2 = cross(vN, vSigmaX);
      float fDet = dot(vSigmaX, R1) * faceDir;
      vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
      return to_safeNorm(abs(fDet) * surf_norm - vGrad, surf_norm);
    }
  `;

  const colorSnippet = `
    // to_terrainOverhaulApplied
    vec2 to_xy = roamPosition.xy;
    vec3 to_wN = to_safeNorm(roamWorldNormal, vec3(0.0, 0.0, 1.0));
    vec3 to_absN = abs(to_wN);
    vec2 to_edgeUv = (to_xy - uToRoamEdgeBounds.xy) / max(uToRoamEdgeBounds.zw, vec2(0.001));
    float to_seamFade = smoothstep(0.0, 0.025, min(min(to_edgeUv.x, to_edgeUv.y), min(1.0 - to_edgeUv.x, 1.0 - to_edgeUv.y)));
    vec4 to_edge = texture2D(uToRoamEdge, clamp(to_edgeUv, vec2(0.001), vec2(0.999)));

    vec3 to_detA = texture2D(uToDetailAlbedo, to_xy / 2.25).rgb;
    vec2 to_rotXY = vec2(to_xy.x * 0.80 - to_xy.y * 0.60, to_xy.x * 0.60 + to_xy.y * 0.80);
    vec3 to_detB = texture2D(uToDetailAlbedo, to_rotXY / 0.94).rgb;
    float to_detRough = texture2D(uToDetailRough, to_xy / 1.85).r;

    float to_macroFbm = to_fbm(to_xy * 0.24);
    float to_midFbm = to_fbm(to_xy * 0.92 + vec2(4.7, 1.9));
    float to_fineNoise = to_noise(to_xy * 5.6 + vec2(9.1, 3.4));
    float to_microNoise = to_noise(to_xy * 13.5 + vec2(1.8, 6.2));

    float to_puddleWater = 0.0;
    float to_puddleRim = 0.0;
    float to_rutMask = 0.0;
    float to_gravelMask = 0.0;
    float to_dampSoil = 0.0;
    float to_mossAmt = 0.0;

    ${isGroundOrRoad ? `
      float to_roadRaw = to_edge.r;
      float to_creep = (to_midFbm - 0.5) * 0.19 + (to_fineNoise - 0.5) * 0.075 + (to_microNoise - 0.5) * 0.03;
      float to_roadWeight = smoothstep(0.41, 0.61, to_roadRaw + to_creep);
      float to_roadW = mix(${tile === 2 ? '1.0' : '0.0'}, to_roadWeight, to_seamFade);

      // Warm reddish-ochre earth road matching founder reference
      vec3 to_dirtLight = vec3(0.44, 0.25, 0.14);
      vec3 to_dirtRich = vec3(0.28, 0.145, 0.085);
      vec3 to_dirtDust = vec3(0.55, 0.35, 0.21);
      vec3 to_earthGrad = mix(to_dirtRich, to_dirtLight, smoothstep(0.26, 0.76, to_macroFbm * 0.62 + to_midFbm * 0.38));
      float to_detGrain = mix(0.80, 1.24, dot(to_detA * 0.62 + to_detB * 0.38, vec3(0.36, 0.44, 0.20)));
      vec3 to_roadCol = mix(diffuseColor.rgb * vec3(1.14, 0.95, 0.82), to_earthGrad * to_detGrain, 0.62);

      // Compacted parallel walking tracks & wheel ruts along road center
      float to_rutWarp = (to_macroFbm - 0.5) * 0.055 + (to_midFbm - 0.5) * 0.022;
      float to_rDist = to_roadRaw + to_rutWarp;
      float to_rutA = exp(-pow(max(abs(to_rDist - 0.69) / 0.068, 0.0001), 2.0));
      float to_rutB = exp(-pow(max(abs(to_rDist - 0.88) / 0.064, 0.0001), 2.0));
      to_rutMask = clamp((to_rutA + to_rutB) * smoothstep(0.55, 0.65, to_roadRaw) * to_seamFade, 0.0, 1.0);
      float to_centerRidge = exp(-pow(max(abs(to_rDist - 0.785) / 0.052, 0.0001), 2.0)) * smoothstep(0.60, 0.72, to_roadRaw) * to_seamFade;
      to_roadCol *= mix(vec3(1.0), vec3(0.72, 0.65, 0.61), to_rutMask * 0.84);
      to_roadCol = mix(to_roadCol, to_dirtDust * to_detGrain, to_centerRidge * 0.30);

      // Non-uniform clustered fine gravel patches (stronger toward road shoulders)
      float to_gCluster = smoothstep(0.45, 0.75, to_fbm(to_xy * 0.52 + vec2(3.1, 7.4)));
      float to_vergeBias = smoothstep(0.82, 0.46, to_roadRaw) * 0.55 + 0.45;
      to_gravelMask = clamp(to_gCluster * to_vergeBias, 0.0, 1.0);
      float to_pebbleSpeck = smoothstep(0.50, 0.74, to_detB.r);
      vec3 to_gravelTint = mix(vec3(0.24, 0.17, 0.12), vec3(0.58, 0.46, 0.34), to_pebbleSpeck);
      to_roadCol = mix(to_roadCol, to_roadCol * 0.52 + to_gravelTint * 0.70, to_gravelMask * 0.54);

      // Darker damp soil pockets on flatter ground/road
      to_dampSoil = smoothstep(0.54, 0.82, to_fbm(to_xy * 0.31 + vec2(11.3, 4.7))) * smoothstep(0.90, 0.98, to_wN.z);
      to_roadCol *= mix(vec3(1.0), vec3(0.62, 0.53, 0.46), to_dampSoil * 0.72);

      // Rain puddles on flat road surfaces + two hero turnoff lane puddles
      float to_flatRoad = smoothstep(0.945, 0.985, to_wN.z) * smoothstep(0.54, 0.67, to_roadRaw) * to_seamFade * uToPuddleStrength;
      float to_pNoise = to_fbm(to_xy * 0.44 + vec2(17.2, -5.8)) * 0.72 + to_midFbm * 0.28;
      float to_procPuddle = smoothstep(0.64, 0.78, to_pNoise);
      vec2 to_p1 = (to_xy - vec2(55.05, 166.35)) / vec2(0.76, 1.08);
      float to_h1 = 1.0 - length(to_p1) + (to_midFbm - 0.5) * 0.58 + (to_fineNoise - 0.5) * 0.20;
      vec2 to_p2 = (to_xy - vec2(56.02, 161.55)) / vec2(0.62, 0.88);
      float to_h2 = 1.0 - length(to_p2) + (to_midFbm - 0.5) * 0.54 + (to_fineNoise - 0.5) * 0.20;
      float to_heroPuddle = max(smoothstep(0.04, 0.36, to_h1), smoothstep(0.05, 0.38, to_h2));
      float to_puddleRaw = max(to_procPuddle * 0.85, to_heroPuddle) * to_flatRoad;
      to_puddleRim = smoothstep(0.06, 0.38, to_puddleRaw) * (1.0 - smoothstep(0.40, 0.68, to_puddleRaw));
      to_puddleWater = smoothstep(0.42, 0.78, to_puddleRaw);

      to_roadCol *= mix(vec3(1.0), vec3(0.44, 0.37, 0.32), to_puddleRim * 0.80);
      to_roadCol = mix(to_roadCol, to_roadCol * vec3(0.32, 0.27, 0.23), to_puddleWater * 0.82);

      // Rich layered meadow grass + feathered clover margin
      vec3 to_grassWarm = vec3(0.23, 0.32, 0.085);
      vec3 to_grassDeep = vec3(0.095, 0.185, 0.065);
      vec3 to_grassDry = vec3(0.32, 0.26, 0.11);
      vec3 to_meadowCol = mix(to_grassDeep, to_grassWarm, smoothstep(0.25, 0.75, to_macroFbm * 0.65 + to_midFbm * 0.35));
      to_meadowCol = mix(to_meadowCol, to_grassDry, smoothstep(0.66, 0.88, to_midFbm) * 0.35);
      to_meadowCol *= mix(0.86, 1.16, dot(to_detA, vec3(0.3, 0.5, 0.2)));
      to_meadowCol = mix(diffuseColor.rgb, to_meadowCol * 1.12, 0.52);

      // Clover & lush grass-tuft encroachment along road border
      float to_vergeZone = smoothstep(0.04, 0.44, to_roadW) * (1.0 - smoothstep(0.56, 0.94, to_roadW));
      float to_clover = smoothstep(0.46, 0.76, to_noise(to_xy * 3.8 + vec2(2.3, 6.1)));
      vec3 to_cloverCol = vec3(0.14, 0.27, 0.08) * (0.85 + 0.30 * to_microNoise);
      to_meadowCol = mix(to_meadowCol, to_cloverCol, to_clover * to_vergeZone * 0.62);

      // Grounded dark root/moss seam near building bases
      float to_wallNear = (1.0 - smoothstep(0.05, 0.56, to_edge.b + (to_midFbm - 0.5) * 0.16)) * to_seamFade;
      to_meadowCol = mix(to_meadowCol, to_meadowCol * vec3(0.56, 0.62, 0.48), to_wallNear * 0.55);

      // Expose earthy strata on steep banks
      float to_steepBank = smoothstep(0.76, 0.40, to_wN.z);
      to_meadowCol = mix(to_meadowCol, to_dirtRich * (0.85 + 0.30 * to_detA.r), to_steepBank * 0.68);

      diffuseColor.rgb = mix(to_meadowCol, to_roadCol, to_roadW);
      // Organic dappled sunlight variation
      float to_dapple = smoothstep(0.36, 0.76, to_fbm(to_xy * 0.34 + vec2(3.1, 1.7)));
      diffuseColor.rgb *= mix(0.90, 1.09, to_dapple);
    ` : `
      // Stone / boulders / retaining walls / ghat steps (tile === 6)
      vec3 to_masonry = to_triplanar(uToAgedMasonry, roamPosition, to_absN, 1.85);
      vec3 to_mossMap = to_triplanar(uToMossMask, roamPosition, to_absN, 2.35);
      float to_stoneTone = mix(0.86, 1.14, to_macroFbm * 0.6 + to_midFbm * 0.4);
      vec3 to_stoneCol = mix(diffuseColor.rgb, diffuseColor.rgb * to_masonry * 1.38, ${isTempleStone ? '0.26' : '0.42'}) * to_stoneTone;

      float to_groundZ = to_edge.g * 14.0;
      float to_above = roamPosition.z - to_groundZ;
      float to_foundMoss = (1.0 - smoothstep(0.10, 0.78, to_above)) * smoothstep(-0.30, 0.04, to_above) * to_seamFade;
      float to_northUpBias = clamp(to_wN.z * 0.68 + max(to_wN.y, 0.0) * 0.32, 0.0, 1.0);
      float to_crevice = smoothstep(0.34, 0.76, to_mossMap.r + (to_midFbm - 0.5) * 0.25);
      float to_mossScale = ${isTempleStone ? '0.42' : '0.92'} * uToWeatherStrength * uToMossBlend;
      to_mossAmt = clamp((to_foundMoss * 0.78 + to_northUpBias * 0.65) * to_crevice * to_mossScale, 0.0, 0.86);

      vec3 to_mossCol = mix(vec3(0.11, 0.19, 0.06), vec3(0.27, 0.37, 0.12), to_mossMap.g);
      to_mossCol += vec3(0.28, 0.30, 0.16) * to_mossMap.b * 0.35;
      to_stoneCol = mix(to_stoneCol, to_mossCol, to_mossAmt);

      // Ground-level mud splash
      float to_mudZone = (1.0 - smoothstep(0.04, 0.46, to_above)) * smoothstep(-0.25, 0.02, to_above) * to_seamFade;
      float to_mudAmt = clamp(to_mudZone * smoothstep(0.32, 0.72, to_fineNoise) * ${isTempleStone ? '0.35' : '0.78'} * uToWeatherStrength, 0.0, 0.72);
      to_stoneCol = mix(to_stoneCol, vec3(0.26, 0.15, 0.095), to_mudAmt);

      diffuseColor.rgb = to_stoneCol;
    `}
  `;

  const roughSnippet = `
    #include <roughnessmap_fragment>
    ${isGroundOrRoad ? `
      roughnessFactor = clamp(mix(0.86, 0.96, to_detRough), 0.15, 1.0);
      roughnessFactor = mix(roughnessFactor, 0.76, to_gravelMask * 0.42);
      roughnessFactor = mix(roughnessFactor, 0.68, to_rutMask * 0.68);
      roughnessFactor = mix(roughnessFactor, 0.58, to_dampSoil * 0.72);
      roughnessFactor = mix(roughnessFactor, 0.42, to_puddleRim * 0.82);
      roughnessFactor = mix(roughnessFactor, 0.085, to_puddleWater);
    ` : `
      roughnessFactor = clamp(mix(roughnessFactor, 0.94, to_mossAmt), 0.25, 1.0);
    `}
  `;

  const metalnessSnippet = `
    #include <metalnessmap_fragment>
    ${isGroundOrRoad ? `
      metalnessFactor = mix(metalnessFactor, 0.08, to_puddleWater);
    ` : ''}
  `;

  const normalSnippet = `
    ${isGroundOrRoad ? `
      vec3 to_dN = texture2D(uToDetailNormal, to_xy / 1.55).xyz * 2.0 - 1.0;
      float to_microH = (to_dN.x * 0.42 + to_dN.y * 0.42 + (to_detB.r - 0.5) * 0.35) * 0.028 * uToBumpMult;
      to_microH += to_gravelMask * (to_detB.g - 0.5) * 0.022 * uToBumpMult;
      to_microH -= to_rutMask * 0.018;
      to_microH *= (1.0 - to_puddleWater);
      normal = to_perturbNormalArb(-vViewPosition, normal, vec2(dFdx(to_microH), dFdy(to_microH)), faceDirection);
      if (to_puddleWater > 0.01) {
        float to_ripX = sin(to_xy.x * 13.0 + uToTime * 2.1 + to_xy.y * 4.5) * 0.007;
        float to_ripY = cos(to_xy.y * 11.5 - uToTime * 1.7 + to_xy.x * 3.8) * 0.007;
        vec3 to_flatViewN = to_safeNorm((viewMatrix * vec4(to_ripX, to_ripY, 1.0, 0.0)).xyz, vec3(0.0, 0.0, 1.0));
        normal = to_safeNorm(mix(normal, to_flatViewN, to_puddleWater * 0.96), normal);
      }
    ` : `
      vec3 to_sN = to_triplanar(uToDetailNormal, roamPosition, to_absN, 1.45) * 2.0 - 1.0;
      float to_stoneH = (to_sN.x * 0.4 + to_sN.y * 0.4 + to_mossAmt * 0.35) * 0.022 * uToBumpMult;
      normal = to_perturbNormalArb(-vViewPosition, normal, vec2(dFdx(to_stoneH), dFdy(to_stoneH)), faceDirection);
    `}
  `;

  const lightsEndSnippet = `
    #include <lights_fragment_end>
    ${isGroundOrRoad ? `
      if (to_puddleWater > 0.005) {
        vec3 to_viewVec = to_safeNorm(cameraPosition - roamPosition, vec3(0.0, 0.0, 1.0));
        float to_ripWX = sin(to_xy.x * 13.0 + uToTime * 2.1 + to_xy.y * 4.5) * 0.011;
        float to_ripWY = cos(to_xy.y * 11.5 - uToTime * 1.7 + to_xy.x * 3.8) * 0.011;
        vec3 to_puddleWN = to_safeNorm(vec3(to_ripWX, to_ripWY, 1.0), vec3(0.0, 0.0, 1.0));
        vec3 to_refl = reflect(-to_viewVec, to_puddleWN);
        float to_ndv = clamp(dot(to_puddleWN, to_viewVec), 0.0, 1.0);
        float to_fresnel = 0.06 + 0.94 * pow(max(1.0 - to_ndv, 0.0001), 3.8);

        float to_skyUp = pow(max(clamp(to_refl.z, 0.0, 1.0), 0.0001), 0.62);
        vec3 to_skyRefl = mix(uToSkyHorizon, uToSkyTop, to_skyUp);
        to_skyRefl = mix(to_skyRefl, vec3(0.06, 0.09, 0.16), uToNight * 0.80);
        float to_cloudMod = 0.84 + 0.24 * to_midFbm;
        to_skyRefl *= to_cloudMod;

        vec3 to_sDir = to_safeNorm(uToSunDir, vec3(0.42, -0.58, 0.69));
        float to_sAlign = max(dot(to_refl, to_sDir), 0.0);
        vec3 to_sunCorona = mix(vec3(1.12, 0.84, 0.52), vec3(1.20, 0.68, 0.34), uToSunset)
          * pow(max(to_sAlign, 0.0001), 7.0) * 0.32 * (1.0 - uToNight * 0.90);
        float to_sunGlint = pow(max(to_sAlign, 0.0001), 24.0) * 0.45 * uToSunLightScale * (1.0 - uToNight * 0.92);

        float to_nightAtten = 1.0 - uToNight * 0.78;
        vec3 to_puddleSky = clamp((to_skyRefl + to_sunCorona) * to_fresnel * to_puddleWater * 0.76 * to_nightAtten, vec3(0.0), vec3(0.95));
        reflectedLight.indirectSpecular += to_puddleSky;
        reflectedLight.directSpecular += vec3(1.12, 0.86, 0.52) * to_sunGlint * to_puddleWater * 0.72;
      }
    ` : ''}
  `;

  let frag = fragHeader + '\n' + shader.fragmentShader;
  frag = toInjectColorAnchor(frag, colorSnippet);
  if (frag.includes('#include <roughnessmap_fragment>')) {
    frag = frag.replace('#include <roughnessmap_fragment>', roughSnippet);
  }
  if (isGroundOrRoad && frag.includes('#include <metalnessmap_fragment>')) {
    frag = frag.replace('#include <metalnessmap_fragment>', metalnessSnippet);
  }
  frag = toInjectNormalAnchor(frag, normalSnippet);
  if (isGroundOrRoad && frag.includes('#include <lights_fragment_end>')) {
    frag = frag.replace('#include <lights_fragment_end>', lightsEndSnippet);
  }
  shader.fragmentShader = frag;
  return shader;
}

function enhanceTerrainMaterial(material, opts = {}) {
  if (!material) return material;
  const tile = Number.isFinite(opts.tile) ? opts.tile : 2;
  const flag = Number.isFinite(opts.flag) ? opts.flag : 0;
  if (tile !== 1 && tile !== 2 && tile !== 6) return material;

  const prevCompile = material.onBeforeCompile;
  const prevKey = typeof material.customProgramCacheKey === 'function' ? material.customProgramCacheKey() : '';
  const tag = `to-terrain-${tile}-${flag}`;
  material.customProgramCacheKey = () => (prevKey ? `${prevKey}:${tag}` : tag);
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') {
      prevCompile.call(material, shader, renderer);
    }
    injectTerrainOverhaulShader(shader, { ...opts, tile, flag });
  };
  material.needsUpdate = true;
  return material;
}

function injectBuildingWeatheringShader(shader, opts = {}) {
  if (!shader || typeof shader.vertexShader !== 'string' || typeof shader.fragmentShader !== 'string') {
    return shader;
  }
  if (shader.fragmentShader.includes('bw_buildingWeatheringApplied')) {
    return shader;
  }

  const tile = Number.isFinite(opts.tile) ? opts.tile : 0;
  const flag = Number.isFinite(opts.flag) ? opts.flag : 0;
  if (tile !== 0 && tile !== 6 && tile !== 7) {
    return shader;
  }

  shader.uniforms = shader.uniforms || {};
  const shared = toResolveSharedUniforms(opts);
  for (const [k, v] of Object.entries(shared)) {
    if (!shader.uniforms[k]) shader.uniforms[k] = v;
  }

  toEnsureWorldVaryings(shader);

  const fragHeader = `
    ${/\buniform\s+sampler2D\s+uToMossMask\b/.test(shader.fragmentShader) ? '' : 'uniform sampler2D uToMossMask;'}
    ${/\buniform\s+sampler2D\s+uToDampStreaks\b/.test(shader.fragmentShader) ? '' : 'uniform sampler2D uToDampStreaks;'}
    ${/\buniform\s+sampler2D\s+uToAgedMasonry\b/.test(shader.fragmentShader) ? '' : 'uniform sampler2D uToAgedMasonry;'}
    ${/\buniform\s+sampler2D\s+uToWeatheredRoof\b/.test(shader.fragmentShader) ? '' : 'uniform sampler2D uToWeatheredRoof;'}
    ${/\buniform\s+sampler2D\s+uToRoamEdge\b/.test(shader.fragmentShader) ? '' : 'uniform sampler2D uToRoamEdge;'}
    ${/\buniform\s+vec4\s+uToRoamEdgeBounds\b/.test(shader.fragmentShader) ? '' : 'uniform vec4 uToRoamEdgeBounds;'}
    ${/\buniform\s+float\s+uToWeatherStrength\b/.test(shader.fragmentShader) ? '' : 'uniform float uToWeatherStrength;'}
    ${/\buniform\s+float\s+uToMossBlend\b/.test(shader.fragmentShader) ? '' : 'uniform float uToMossBlend;'}

    float bw_hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    float bw_noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(bw_hash(i), bw_hash(i + vec2(1.0, 0.0)), f.x),
        mix(bw_hash(i + vec2(0.0, 1.0)), bw_hash(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }
    float bw_fbm(vec2 p) {
      return bw_noise(p) * 0.56
           + bw_noise(p * 2.17 + vec2(4.1, 7.3)) * 0.29
           + bw_noise(p * 4.53 + vec2(8.7, 1.9)) * 0.15;
    }
    vec3 bw_triplanar(sampler2D tex, vec3 pos, vec3 absN, float scale) {
      vec3 w = absN * absN * absN * absN;
      w /= max(dot(w, vec3(1.0)), 0.0001);
      vec3 q = pos / max(scale, 0.001);
      return texture2D(tex, q.yz).rgb * w.x
           + texture2D(tex, q.xz).rgb * w.y
           + texture2D(tex, q.xy).rgb * w.z;
    }
    vec3 bw_safeNorm(vec3 v, vec3 fb) {
      float l2 = dot(v, v);
      return l2 > 1e-8 ? v * inversesqrt(l2) : fb;
    }
  `;

  const isTempleStone = flag === 15;

  const colorSnippet = `
    // bw_buildingWeatheringApplied
    vec3 bw_wN = bw_safeNorm(roamWorldNormal, vec3(0.0, 0.0, 1.0));
    vec3 bw_absN = abs(bw_wN);
    vec2 bw_edgeUv = (roamPosition.xy - uToRoamEdgeBounds.xy) / max(uToRoamEdgeBounds.zw, vec2(0.001));
    float bw_seamFade = smoothstep(0.0, 0.025, min(min(bw_edgeUv.x, bw_edgeUv.y), min(1.0 - bw_edgeUv.x, 1.0 - bw_edgeUv.y)));
    vec4 bw_edge = texture2D(uToRoamEdge, clamp(bw_edgeUv, vec2(0.001), vec2(0.999)));
    float bw_groundZ = mix(min(roamPosition.z, 4.5), bw_edge.g * 14.0, bw_seamFade);
    float bw_above = roamPosition.z - bw_groundZ;

    float bw_upBias = clamp(bw_wN.z, 0.0, 1.0);
    float bw_northBias = clamp(bw_wN.y, 0.0, 1.0);
    float bw_shadeBias = clamp(0.32 + 0.44 * bw_northBias + 0.34 * bw_upBias, 0.0, 1.0);

    vec3 bw_mossSample = bw_triplanar(uToMossMask, roamPosition, bw_absN, 2.45);
    vec3 bw_dampSample = texture2D(uToDampStreaks, vec2((roamPosition.x * bw_absN.y + roamPosition.y * bw_absN.x + roamPosition.x * 0.35) * 0.23, roamPosition.z * 0.22)).rgb;
    vec3 bw_masonrySample = bw_triplanar(uToAgedMasonry, roamPosition, bw_absN, 1.50);
    vec3 bw_roofSample = bw_triplanar(uToWeatheredRoof, roamPosition, bw_absN, 2.30);

    float bw_mossAmt = 0.0;
    float bw_dampAmt = 0.0;

    ${tile === 0 ? `
      // Plaster walls: foundation moss, ground mud splash, peeling plaster -> aged masonry, eave water streaks
      float bw_creepH = 0.26 + bw_fbm(roamPosition.xy * 0.72) * 0.62;
      float bw_foundZone = (1.0 - smoothstep(bw_creepH * 0.25, bw_creepH, bw_above)) * smoothstep(-0.35, 0.05, bw_above);
      float bw_eaveCrevice = smoothstep(0.56, 0.88, bw_mossSample.r) * (bw_upBias * 0.65 + bw_northBias * 0.35) * 0.42;
      bw_mossAmt = clamp((bw_foundZone * bw_mossSample.r * (0.55 + 0.70 * bw_shadeBias) * bw_seamFade + bw_eaveCrevice) * uToWeatherStrength * uToMossBlend, 0.0, 0.85);

      vec3 bw_mossCol = mix(vec3(0.11, 0.20, 0.07), vec3(0.28, 0.38, 0.13), bw_mossSample.g);
      bw_mossCol += vec3(0.30, 0.32, 0.18) * bw_mossSample.b * 0.35;

      // Ground-level mud/dirt splash (0..0.60m above ground)
      float bw_splashH = 0.22 + bw_fbm(roamPosition.xy * 2.35 + vec2(3.7, 8.1)) * 0.38;
      float bw_splashZone = (1.0 - smoothstep(0.04, bw_splashH, bw_above)) * smoothstep(-0.30, 0.02, bw_above);
      float bw_splashMask = clamp(bw_splashZone * smoothstep(0.30, 0.74, bw_noise(roamPosition.xy * 5.6 + roamPosition.z * 3.1)) * bw_seamFade * uToWeatherStrength, 0.0, 0.76);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.29, 0.165, 0.095), bw_splashMask);

      // Subtle peeling plaster exposing aged masonry underneath
      float bw_peelMacro = bw_fbm(roamPosition.xy * 0.90 + vec2(roamPosition.z * 0.88, 4.1));
      float bw_peelMicro = bw_noise(roamPosition.xy * 3.8 + roamPosition.z * 2.9);
      float bw_peelField = bw_peelMacro * 0.72 + bw_peelMicro * 0.28;
      float bw_peelBand = smoothstep(0.18, 0.68, bw_above) * (1.0 - smoothstep(3.2, 6.0, bw_above));
      float bw_peelMask = smoothstep(0.65, 0.78, bw_peelField) * bw_peelBand * bw_seamFade * uToWeatherStrength;
      float bw_peelRim = smoothstep(0.58, 0.65, bw_peelField) * (1.0 - smoothstep(0.65, 0.73, bw_peelField)) * bw_peelBand * bw_seamFade * uToWeatherStrength;
      diffuseColor.rgb *= mix(1.0, 0.78, bw_peelRim * 0.62);
      diffuseColor.rgb = mix(diffuseColor.rgb, bw_masonrySample * vec3(0.96, 0.88, 0.80), bw_peelMask * 0.80);

      // Apply moss after masonry peel so moss naturally bridges wall crevices
      diffuseColor.rgb = mix(diffuseColor.rgb, bw_mossCol, bw_mossAmt);

      // Subtle vertical water streaks below eaves
      float bw_streakZone = smoothstep(0.75, 2.1, bw_above) * (1.0 - smoothstep(0.55, 0.95, bw_upBias));
      bw_dampAmt = clamp(bw_dampSample.r * (0.45 + 0.55 * bw_dampSample.b) * bw_streakZone * uToWeatherStrength, 0.0, 0.40);
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.68, 0.67, 0.64), bw_dampAmt);
    ` : tile === 7 ? `
      // Weathered khaprel clay roof variation & mossy eaves
      float bw_roofPatch = bw_fbm(roamPosition.xy * 0.82 + vec2(1.4, 5.2));
      vec3 bw_tileVar = mix(diffuseColor.rgb, diffuseColor.rgb * (bw_roofSample * 1.46), 0.56);
      bw_tileVar *= mix(0.86, 1.14, bw_roofPatch);

      float bw_slopeMask = smoothstep(0.22, 0.86, bw_upBias);
      float bw_eaveDrop = smoothstep(0.40, 0.78, bw_mossSample.r) * (0.42 + 0.58 * bw_northBias) * bw_slopeMask;
      bw_mossAmt = clamp(bw_eaveDrop * uToWeatherStrength * uToMossBlend * 0.82, 0.0, 0.76);
      vec3 bw_roofMossCol = mix(vec3(0.13, 0.21, 0.07), vec3(0.27, 0.37, 0.13), bw_mossSample.g);
      bw_tileVar = mix(bw_tileVar, bw_roofMossCol, bw_mossAmt);

      bw_dampAmt = clamp(bw_dampSample.r * 0.28 * uToWeatherStrength, 0.0, 0.32);
      diffuseColor.rgb = bw_tileVar * mix(vec3(1.0), vec3(0.76, 0.74, 0.70), bw_dampAmt);
    ` : `
      // Stone walls / foundations / boulders (tile === 6)
      float bw_stoneVar = mix(0.88, 1.12, bw_fbm(roamPosition.xy * 0.65 + roamPosition.z * 0.4));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * bw_masonrySample * 1.35, ${isTempleStone ? '0.24' : '0.40'}) * bw_stoneVar;
      float bw_foundZone = (1.0 - smoothstep(0.12, 0.82, bw_above)) * smoothstep(-0.30, 0.04, bw_above) * bw_seamFade;
      float bw_northUp = clamp(bw_upBias * 0.66 + bw_northBias * 0.34, 0.0, 1.0);
      bw_mossAmt = clamp((bw_foundZone * 0.76 + bw_northUp * 0.62) * smoothstep(0.36, 0.78, bw_mossSample.r) * ${isTempleStone ? '0.42' : '0.88'} * uToWeatherStrength * uToMossBlend, 0.0, 0.84);
      vec3 bw_stoneMoss = mix(vec3(0.11, 0.19, 0.06), vec3(0.27, 0.37, 0.12), bw_mossSample.g);
      diffuseColor.rgb = mix(diffuseColor.rgb, bw_stoneMoss, bw_mossAmt);
      float bw_mudZone = (1.0 - smoothstep(0.04, 0.48, bw_above)) * smoothstep(-0.25, 0.02, bw_above) * bw_seamFade;
      float bw_mudMask = clamp(bw_mudZone * smoothstep(0.32, 0.72, bw_noise(roamPosition.xy * 5.2)) * ${isTempleStone ? '0.35' : '0.74'} * uToWeatherStrength, 0.0, 0.70);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.26, 0.15, 0.095), bw_mudMask);
    `}
  `;

  const roughSnippet = `
    #include <roughnessmap_fragment>
    roughnessFactor = clamp(mix(roughnessFactor, 0.96, bw_mossAmt), 0.25, 1.0);
    roughnessFactor = clamp(mix(roughnessFactor, 0.64, bw_dampAmt * 0.65), 0.25, 1.0);
  `;

  let frag = fragHeader + '\n' + shader.fragmentShader;
  frag = toInjectColorAnchor(frag, colorSnippet);
  if (frag.includes('#include <roughnessmap_fragment>')) {
    frag = frag.replace('#include <roughnessmap_fragment>', roughSnippet);
  }
  shader.fragmentShader = frag;
  return shader;
}

function enhanceBuildingMaterial(material, tile, flag = 0, turnoff = null, atlases = null, envConfig = null) {
  if (!material) return material;
  const resolvedTile = Number.isFinite(tile) ? tile : 0;
  const resolvedFlag = Number.isFinite(flag) ? flag : 0;
  if (resolvedTile !== 0 && resolvedTile !== 6 && resolvedTile !== 7) {
    return material;
  }

  const prevCompile = material.onBeforeCompile;
  const prevKey = typeof material.customProgramCacheKey === 'function' ? material.customProgramCacheKey() : '';
  const tag = `bw-weather-${resolvedTile}-${resolvedFlag}`;
  material.customProgramCacheKey = () => (prevKey ? `${prevKey}:${tag}` : tag);
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') {
      prevCompile.call(material, shader, renderer);
    }
    injectBuildingWeatheringShader(shader, {
      tile: resolvedTile,
      flag: resolvedFlag,
      turnoff,
      atlases,
      envConfig,
    });
  };
  material.needsUpdate = true;
  return material;
}

function toMakeScatterRng(seed) {
  let s = (seed >>> 0) || 1;
  return function nextRand() {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toBuildHeightSampler(index, buffer) {
  const cellSize = 2.5;
  const cells = new Map();
  const roadNames = new Set([
    'road',
    'gravel',
    'Town turnoff ramp',
    'Aarav ghat approach',
    'Station bridge walkway',
  ]);
  const groundNames = new Set(['ground', 'bank', 'Ghat shore path']);
  const treeCanopies = [];

  if (index && Array.isArray(index.objects) && buffer && buffer.byteLength > 0) {
    for (const m of index.objects) {
      if (!m || !m.name) continue;
      if (m.flag === 5 || m.name.startsWith('leaf') || m.name.startsWith('peepal')) {
        if (Array.isArray(m.bounds) && m.bounds.length === 2) {
          const cx = (m.bounds[0][0] + m.bounds[1][0]) * 0.5;
          const cy = (m.bounds[0][1] + m.bounds[1][1]) * 0.5;
          const rad = Math.max(1.8, Math.min(7.5, Math.hypot(m.bounds[1][0] - m.bounds[0][0], m.bounds[1][1] - m.bounds[0][1]) * 0.45));
          treeCanopies.push({ cx, cy, rad });
        }
        continue;
      }
      const isRoad = roadNames.has(m.name);
      const isGround = groundNames.has(m.name);
      if (!isRoad && !isGround) continue;
      if (!Number.isFinite(m.p) || !Number.isFinite(m.i) || !Number.isFinite(m.vc) || !Number.isFinite(m.ic)) continue;
      if (m.p + m.vc * 12 > buffer.byteLength || m.i + m.ic * 4 > buffer.byteLength) continue;

      const pos = new Float32Array(buffer, m.p, m.vc * 3);
      const tris = new Uint32Array(buffer, m.i, m.ic);
      for (let t = 0; t + 2 < tris.length; t += 3) {
        const i0 = tris[t] * 3;
        const i1 = tris[t + 1] * 3;
        const i2 = tris[t + 2] * 3;
        const x0 = pos[i0], y0 = pos[i0 + 1], z0 = pos[i0 + 2];
        const x1 = pos[i1], y1 = pos[i1 + 1], z1 = pos[i1 + 2];
        const x2 = pos[i2], y2 = pos[i2 + 1], z2 = pos[i2 + 2];
        const den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
        if (Math.abs(den) < 1e-6) continue;

        const ux = x1 - x0, uy = y1 - y0, uz = z1 - z0;
        const vx = x2 - x0, vy = y2 - y0, vz = z2 - z0;
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nzRaw = ux * vy - uy * vx;
        const nLen = Math.hypot(nx, ny, nzRaw) || 1;
        let nz = nzRaw / nLen;
        if (nz < 0) nz = -nz;

        const entry = { x0, y0, z0, x1, y1, z1, x2, y2, z2, den, nz, isRoad };
        const minX = Math.floor(Math.min(x0, x1, x2) / cellSize);
        const maxX = Math.floor(Math.max(x0, x1, x2) / cellSize);
        const minY = Math.floor(Math.min(y0, y1, y2) / cellSize);
        const maxY = Math.floor(Math.max(y0, y1, y2) / cellSize);
        for (let cy = minY; cy <= maxY; cy++) {
          for (let cx = minX; cx <= maxX; cx++) {
            const key = `${cx}:${cy}`;
            let arr = cells.get(key);
            if (!arr) {
              arr = [];
              cells.set(key, arr);
            }
            arr.push(entry);
          }
        }
      }
    }
  }

  function sample(x, y) {
    const cx = Math.floor(x / cellSize);
    const cy = Math.floor(y / cellSize);
    const arr = cells.get(`${cx}:${cy}`);
    if (!arr || !arr.length) return null;
    let bestZ = -Infinity;
    let bestNz = 1.0;
    let bestRoad = false;
    for (let i = 0; i < arr.length; i++) {
      const tr = arr[i];
      const u = ((tr.y1 - tr.y2) * (x - tr.x2) + (tr.x2 - tr.x1) * (y - tr.y2)) / tr.den;
      const v = ((tr.y2 - tr.y0) * (x - tr.x2) + (tr.x0 - tr.x2) * (y - tr.y2)) / tr.den;
      const w = 1 - u - v;
      if (u < -0.001 || v < -0.001 || w < -0.001) continue;
      const z = u * tr.z0 + v * tr.z1 + w * tr.z2;
      if (z > bestZ) {
        bestZ = z;
        bestNz = tr.nz;
        bestRoad = tr.isRoad;
      }
    }
    if (!Number.isFinite(bestZ)) return null;
    return { z: bestZ, nz: bestNz, isRoad: bestRoad };
  }

  return { sample, treeCanopies };
}

function toMakeTurnoffReader(turnoff) {
  const img = turnoff && turnoff.texture && turnoff.texture.image ? turnoff.texture.image : null;
  const data = img && img.data ? img.data : null;
  const width = img && img.width ? img.width : 0;
  const height = img && img.height ? img.height : 0;
  const bounds = turnoff && turnoff.bounds ? turnoff.bounds : null;

  return function sampleMask(x, y) {
    if (!data || !width || !height || !bounds) {
      return { inBounds: false, roadVal: 0.25, elev: 0, wallDist: 1.0 };
    }
    const u = (x - bounds.x) / Math.max(1e-4, bounds.z);
    const v = (y - bounds.y) / Math.max(1e-4, bounds.w);
    if (u <= 0.01 || u >= 0.99 || v <= 0.01 || v >= 0.99) {
      return { inBounds: false, roadVal: 0.25, elev: 0, wallDist: 1.0 };
    }
    const ix = Math.max(0, Math.min(width - 1, Math.floor(u * width)));
    const iy = Math.max(0, Math.min(height - 1, Math.floor(v * height)));
    const idx = (iy * width + ix) * 4;
    return {
      inBounds: true,
      roadVal: data[idx] / 255,
      elev: (data[idx + 1] / 255) * 14.0,
      wallDist: data[idx + 2] / 255,
    };
  };
}

function toInsideHeroHouseFootprint(x, y) {
  return (x >= 44.6 && x <= 51.4 && y >= 153.8 && y <= 160.2) ||
         (x >= 43.0 && x <= 49.0 && y >= 161.8 && y <= 168.0);
}

function toCreateSculptedRockGeometry(detail, seed, flattenBase) {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const lobeA = Math.sin(x * 3.1 + y * 2.4 + seed) * Math.cos(z * 2.7 - seed * 0.5);
    const lobeB = Math.cos(x * 5.3 - z * 4.1 + seed * 1.7) * 0.5;
    const lobeC = Math.sin(y * 6.2 + z * 3.9 - seed * 0.9) * 0.35;
    const rad = 1.0 + 0.16 * lobeA + 0.09 * lobeB + 0.05 * lobeC;
    let nx = x * rad;
    let ny = y * rad * 0.92;
    let nz = z * rad * 0.74;
    if (flattenBase && nz < -0.26) {
      nz = -0.26 + (nz + 0.26) * 0.28;
    }
    pos.setXYZ(i, nx, ny, nz);
  }
  geo.computeVertexNormals();
  return geo;
}

function toCreateFallenLeafQuadGeometry(tileUV) {
  const geo = new THREE.PlaneGeometry(1, 1, 2, 2);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const u0 = tileUV ? tileUV.uMin : 0.504;
  const v0 = tileUV ? tileUV.vMin : 0.254;
  const u1 = tileUV ? tileUV.uMax : 0.746;
  const v1 = tileUV ? tileUV.vMax : 0.496;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // Gentle arch so fallen leaf clusters never z-fight flat ground
    const arch = Math.max(0, 0.045 * (1 - (x * x + y * y) * 1.4));
    pos.setZ(i, arch);
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, u0 + (u1 - u0) * u, v0 + (v1 - v0) * v);
  }
  geo.computeVertexNormals();
  return geo;
}

function toResolveQualityName(presetOrName, envConfig) {
  if (typeof presetOrName === 'string' && presetOrName.trim()) {
    return presetOrName.trim().toLowerCase();
  }
  if (presetOrName && typeof presetOrName.name === 'string') {
    return presetOrName.name.trim().toLowerCase();
  }
  if (envConfig && typeof envConfig.quality === 'string') {
    return envConfig.quality.trim().toLowerCase();
  }
  return 'high';
}

function buildRoadDetailScatter(scene, index, buffer, turnoff, atlases, envConfig = null) {
  if (typeof THREE === 'undefined') {
    return {
      group: null,
      setQuality() {},
      stats: { drawCalls: 0, maxInstances: {}, activeInstances: {}, quality: 'none' },
    };
  }

  const rng = toMakeScatterRng(791923);
  const { sample: sampleHeight, treeCanopies } = toBuildHeightSampler(index, buffer);
  const sampleMask = toMakeTurnoffReader(turnoff);
  const fb = toGetFallbackTextures();

  const group = new THREE.Group();
  group.name = 'kesarganj-terrain-scatter';

  const maxStones = 380;
  const maxBoulders = 36;
  const maxShadows = 180;
  const maxLeaves = 340;

  const stoneEntries = [];
  const boulderEntries = [];
  const shadowEntries = [];
  const leafEntries = [];

  const stoneGrid = new Set();
  const boulderGrid = new Set();
  const leafGrid = new Set();

  function occupy(set, x, y, cellM) {
    const key = `${Math.round(x / cellM)}:${Math.round(y / cellM)}`;
    if (set.has(key)) return false;
    set.add(key);
    return true;
  }

  function tryPlaceBoulder(x, y, rBase, isHero = false) {
    if (boulderEntries.length >= maxBoulders) return false;
    if (toInsideHeroHouseFootprint(x, y)) return false;
    const mask = sampleMask(x, y);
    if (!isHero && mask.inBounds && (mask.roadVal > 0.43 || mask.wallDist < 0.22)) return false;
    if (isHero && mask.inBounds && mask.roadVal > 0.47) return false;
    const hit = sampleHeight(x, y);
    const z = hit ? hit.z : (mask.inBounds ? mask.elev : null);
    if (z === null || !Number.isFinite(z)) return false;
    if (hit && hit.isRoad) return false;
    if (hit && hit.nz < 0.72) return false;
    if (!occupy(boulderGrid, x, y, isHero ? 0.65 : 1.4)) return false;

    const sx = rBase * (0.88 + rng() * 0.34);
    const sy = rBase * (0.82 + rng() * 0.34);
    const sz = rBase * (0.50 + rng() * 0.26);
    const yaw = rng() * Math.PI * 2;
    const tiltX = (rng() - 0.5) * 0.16;
    const tiltY = (rng() - 0.5) * 0.16;
    boulderEntries.push({
      x,
      y,
      z: z - sz * 0.18,
      sx,
      sy,
      sz,
      yaw,
      tiltX,
      tiltY,
      tone: rng(),
    });
    if (shadowEntries.length < maxShadows) {
      shadowEntries.push({
        x,
        y,
        z: z + 0.015,
        rx: sx * 1.18,
        ry: sy * 1.18,
        yaw,
        alpha: 0.85,
      });
    }
    return true;
  }

  function tryPlaceStone(x, y, rad, forceVerge = false) {
    if (stoneEntries.length >= maxStones) return false;
    if (toInsideHeroHouseFootprint(x, y)) return false;
    const mask = sampleMask(x, y);
    if (mask.inBounds && (mask.roadVal > 0.54 || mask.wallDist < 0.10)) return false;
    if (forceVerge && mask.inBounds && mask.roadVal < 0.30) return false;
    const hit = sampleHeight(x, y);
    const z = hit ? hit.z : (mask.inBounds ? mask.elev : null);
    if (z === null || !Number.isFinite(z)) return false;
    if (hit && hit.nz < 0.76) return false;
    if (!occupy(stoneGrid, x, y, 0.22)) return false;

    const sx = rad * (0.82 + rng() * 0.45);
    const sy = rad * (0.72 + rng() * 0.40);
    const sz = rad * (0.42 + rng() * 0.28);
    const yaw = rng() * Math.PI * 2;
    stoneEntries.push({
      x,
      y,
      z: z - sz * 0.16,
      sx,
      sy,
      sz,
      yaw,
      tiltX: (rng() - 0.5) * 0.22,
      tiltY: (rng() - 0.5) * 0.22,
      tone: rng(),
    });
    if (rad >= 0.085 && shadowEntries.length < maxShadows) {
      shadowEntries.push({
        x,
        y,
        z: z + 0.012,
        rx: sx * 1.12,
        ry: sy * 1.12,
        yaw,
        alpha: 0.62,
      });
    }
    return true;
  }

  function tryPlaceLeaf(x, y, scale) {
    if (leafEntries.length >= maxLeaves) return false;
    if (toInsideHeroHouseFootprint(x, y)) return false;
    const mask = sampleMask(x, y);
    if (mask.inBounds && mask.wallDist < 0.08) return false;
    const hit = sampleHeight(x, y);
    const z = hit ? hit.z : (mask.inBounds ? mask.elev : null);
    if (z === null || !Number.isFinite(z)) return false;
    if (hit && hit.nz < 0.80) return false;
    if (!occupy(leafGrid, x, y, 0.32)) return false;

    leafEntries.push({
      x,
      y,
      z: z + 0.016,
      sx: scale * (0.85 + rng() * 0.40),
      sy: scale * (0.85 + rng() * 0.40),
      yaw: rng() * Math.PI * 2,
      tiltX: (rng() - 0.5) * 0.08,
      tiltY: (rng() - 0.5) * 0.08,
      tone: rng(),
    });
    return true;
  }

  // 1. Hero foreground mossy boulders matching target_reference.jpg (01_turnoff_lane left & right verges)
  const heroBoulders = [
    // Left foreground mossy boulder + companion rock (in lower-left & mid-left of 01_turnoff_lane)
    [57.8, 171.2, 0.56],
    [58.5, 170.5, 0.34],
    [59.8, 167.8, 0.62],
    [60.5, 167.0, 0.36],
    [60.8, 163.5, 0.54],
    [60.9, 160.2, 0.48],
    // Right/midground verges & chowk/ghat/grove anchors
    [47.4, 171.8, 0.42],
    [49.4, 168.4, 0.38],
    [47.4, 149.6, 0.48],
    [48.2, 148.9, 0.29],
    [65.2, 105.8, 0.52],
    [57.6, 101.2, 0.46],
    [69.4, 62.2, 0.48],
    [61.8, 63.4, 0.42],
    [34.2, 121.5, 0.58],
    [35.4, 118.8, 0.44],
  ];
  for (const [bx, by, br] of heroBoulders) {
    tryPlaceBoulder(bx, by, br, true);
  }

  // 2. Hero clustered verge pebbles & stones in turnoff lane, courtyard, chowk, ghat, overlook
  const heroZones = [
    { x0: 46, x1: 62, y0: 150, y1: 176, attempts: 650 }, // Turnoff lane & blue house courtyard
    { x0: 54, x1: 72, y0: 94, y1: 120, attempts: 300 },  // Village chowk
    { x0: 58, x1: 72, y0: 55, y1: 76, attempts: 240 },   // Riverbank ghat approach
    { x0: 42, x1: 56, y0: 178, y1: 196, attempts: 200 }, // Overlook / highway spur
  ];
  for (const hz of heroZones) {
    for (let i = 0; i < hz.attempts && stoneEntries.length < 240; i++) {
      const cx = hz.x0 + rng() * (hz.x1 - hz.x0);
      const cy = hz.y0 + rng() * (hz.y1 - hz.y0);
      const m = sampleMask(cx, cy);
      if (m.inBounds && m.roadVal >= 0.34 && m.roadVal <= 0.53) {
        const cluster = 2 + Math.floor(rng() * 4);
        for (let k = 0; k < cluster; k++) {
          const ox = (rng() - 0.5) * 0.55;
          const oy = (rng() - 0.5) * 0.55;
          tryPlaceStone(cx + ox, cy + oy, 0.045 + rng() * 0.095, true);
        }
      }
    }
  }

  // 3. Town-wide verge stones & secondary mossy boulders from actual turnoff verge cells
  const maskImg = turnoff && turnoff.texture && turnoff.texture.image ? turnoff.texture.image : null;
  const maskBounds = turnoff && turnoff.bounds ? turnoff.bounds : null;
  if (maskImg && maskImg.data && maskImg.width && maskImg.height && maskBounds) {
    const vergeCells = [];
    const boulderCells = [];
    const mw = maskImg.width, mh = maskImg.height, md = maskImg.data;
    for (let iy = 4; iy < mh - 4; iy += 2) {
      for (let ix = 4; ix < mw - 4; ix += 2) {
        const p = (iy * mw + ix) * 4;
        const rv = md[p] / 255;
        const wd = md[p + 2] / 255;
        if (rv >= 0.35 && rv <= 0.52 && wd >= 0.14) {
          vergeCells.push([
            maskBounds.x + ((ix + 0.5) / mw) * maskBounds.z,
            maskBounds.y + ((iy + 0.5) / mh) * maskBounds.w,
          ]);
        } else if (rv >= 0.22 && rv <= 0.41 && wd >= 0.24) {
          boulderCells.push([
            maskBounds.x + ((ix + 0.5) / mw) * maskBounds.z,
            maskBounds.y + ((iy + 0.5) / mh) * maskBounds.w,
          ]);
        }
      }
    }
    for (let i = 0; i < 600 && boulderEntries.length < maxBoulders && boulderCells.length > 0; i++) {
      const [bx, by] = boulderCells[Math.floor(rng() * boulderCells.length)];
      tryPlaceBoulder(bx + (rng() - 0.5) * 0.4, by + (rng() - 0.5) * 0.4, 0.26 + rng() * 0.34, false);
    }
    for (let i = 0; i < 1400 && stoneEntries.length < maxStones && vergeCells.length > 0; i++) {
      const [sx, sy] = vergeCells[Math.floor(rng() * vergeCells.length)];
      tryPlaceStone(sx + (rng() - 0.5) * 0.45, sy + (rng() - 0.5) * 0.45, 0.042 + rng() * 0.092, true);
    }
  }

  // 4. Scattered fallen golden leaves along turnoff lane edges, chowk & under village trees
  for (let i = 0; i < 420 && leafEntries.length < 180; i++) {
    const x = 46 + rng() * 16;
    const y = 148 + rng() * 28;
    const m = sampleMask(x, y);
    if (!m.inBounds || (m.roadVal >= 0.34 && m.roadVal <= 0.72)) {
      tryPlaceLeaf(x, y, 0.30 + rng() * 0.26);
    }
  }
  for (let t = 0; t < treeCanopies.length && leafEntries.length < maxLeaves; t++) {
    const tree = treeCanopies[t];
    const perTree = tree.cy >= 135 && tree.cy <= 185 ? 10 : 5;
    for (let k = 0; k < perTree && leafEntries.length < maxLeaves; k++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * tree.rad;
      tryPlaceLeaf(tree.cx + Math.cos(a) * r, tree.cy + Math.sin(a) * r, 0.32 + rng() * 0.28);
    }
  }
  for (let i = 0; i < 600 && leafEntries.length < maxLeaves; i++) {
    const x = 26 + rng() * 120;
    const y = 18 + rng() * 180;
    const m = sampleMask(x, y);
    if (m.inBounds && m.roadVal >= 0.35 && m.roadVal <= 0.64) {
      tryPlaceLeaf(x, y, 0.30 + rng() * 0.24);
    }
  }

  // --- Draw Call 1: Verge Stones & Pebbles ---
  const stoneGeo = toCreateSculptedRockGeometry(1, 1.7, true);
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.90,
    metalness: 0.02,
  });
  stoneMat.customProgramCacheKey = () => 'to-scatter-stones-v1';
  stoneMat.onBeforeCompile = (shader) => {
    shader.uniforms.uToDetailAlbedo = { value: (atlases && atlases.terrainDetail && atlases.terrainDetail.albedo) || fb.albedo };
    shader.uniforms.uToMossMask = { value: (atlases && atlases.weatheringMaps && atlases.weatheringMaps.mossMask) || fb.moss };
    shader.vertexShader =
      'varying vec3 toStoneWPos;\nvarying vec3 toStoneWNorm;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 to_swp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        toStoneWPos = to_swp.xyz;
        vec3 to_swn = mat3(modelMatrix) * mat3(instanceMatrix) * normal;
        float to_swnL = dot(to_swn, to_swn);
        toStoneWNorm = to_swnL > 1e-8 ? to_swn * inversesqrt(to_swnL) : vec3(0.0, 0.0, 1.0);`
      );
    shader.fragmentShader =
      'uniform sampler2D uToDetailAlbedo;\nuniform sampler2D uToMossMask;\nvarying vec3 toStoneWPos;\nvarying vec3 toStoneWNorm;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 to_stTex = texture2D(uToDetailAlbedo, toStoneWPos.xy * 0.72).rgb;
        float to_stMoss = texture2D(uToMossMask, toStoneWPos.xy * 0.55).r;
        diffuseColor.rgb *= mix(vec3(0.84, 0.80, 0.76), vec3(1.14, 1.08, 0.98), to_stTex.r);
        float to_stUp = smoothstep(0.45, 0.90, toStoneWNorm.z) * smoothstep(0.42, 0.80, to_stMoss);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.18, 0.28, 0.10), to_stUp * 0.52);`
      );
  };
  const vergeStonesInstanced = new THREE.InstancedMesh(stoneGeo, stoneMat, Math.max(1, stoneEntries.length));
  vergeStonesInstanced.name = 'verge-stones';
  vergeStonesInstanced.castShadow = false;
  vergeStonesInstanced.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < stoneEntries.length; i++) {
    const e = stoneEntries[i];
    dummy.position.set(e.x, e.y, e.z);
    dummy.rotation.set(e.tiltX, e.tiltY, e.yaw);
    dummy.scale.set(e.sx, e.sy, e.sz);
    dummy.updateMatrix();
    vergeStonesInstanced.setMatrixAt(i, dummy.matrix);
    if (e.tone < 0.35) color.setRGB(0.46, 0.41, 0.36, THREE.SRGBColorSpace);
    else if (e.tone < 0.70) color.setRGB(0.58, 0.50, 0.40, THREE.SRGBColorSpace);
    else color.setRGB(0.38, 0.36, 0.33, THREE.SRGBColorSpace);
    vergeStonesInstanced.setColorAt(i, color);
  }
  vergeStonesInstanced.count = stoneEntries.length;
  vergeStonesInstanced.instanceMatrix.needsUpdate = true;
  if (vergeStonesInstanced.instanceColor) vergeStonesInstanced.instanceColor.needsUpdate = true;
  group.add(vergeStonesInstanced);

  // --- Draw Call 2: Mossy Foreground & Verge Boulders ---
  const boulderGeo = toCreateSculptedRockGeometry(2, 4.3, true);
  const boulderMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.0,
  });
  boulderMat.customProgramCacheKey = () => 'to-scatter-boulders-v1';
  boulderMat.onBeforeCompile = (shader) => {
    shader.uniforms.uToMossMask = { value: (atlases && atlases.weatheringMaps && atlases.weatheringMaps.mossMask) || fb.moss };
    shader.uniforms.uToDetailAlbedo = { value: (atlases && atlases.terrainDetail && atlases.terrainDetail.albedo) || fb.albedo };
    shader.uniforms.uToAgedMasonry = { value: (atlases && atlases.weatheringMaps && atlases.weatheringMaps.agedMasonry) || fb.masonry };
    shader.vertexShader =
      'varying vec3 toBldWPos;\nvarying vec3 toBldLPos;\nvarying vec3 toBldWNorm;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        toBldLPos = transformed;
        vec4 to_bwp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        toBldWPos = to_bwp.xyz;
        vec3 to_bwn = mat3(modelMatrix) * mat3(instanceMatrix) * normal;
        float to_bwnL = dot(to_bwn, to_bwn);
        toBldWNorm = to_bwnL > 1e-8 ? to_bwn * inversesqrt(to_bwnL) : vec3(0.0, 0.0, 1.0);`
      );
    shader.fragmentShader =
      'uniform sampler2D uToMossMask;\nuniform sampler2D uToDetailAlbedo;\nuniform sampler2D uToAgedMasonry;\nvarying vec3 toBldWPos;\nvarying vec3 toBldLPos;\nvarying vec3 toBldWNorm;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 to_bMoss = texture2D(uToMossMask, toBldWPos.xy * 0.68).rgb;
        vec3 to_bDet = texture2D(uToDetailAlbedo, toBldWPos.xy * 0.52 + toBldWPos.z * 0.35).rgb;
        vec3 to_bRock = mix(vec3(0.32, 0.30, 0.27), vec3(0.50, 0.44, 0.36), to_bDet.r);
        diffuseColor.rgb *= to_bRock * 1.48;
        float to_upNorth = clamp(toBldWNorm.z * 0.78 + max(toBldWNorm.y, 0.0) * 0.22, 0.0, 1.0);
        float to_capMoss = smoothstep(0.22, 0.74, to_upNorth) * smoothstep(0.18, 0.64, to_bMoss.r + 0.22);
        vec3 to_mossTone = mix(vec3(0.10, 0.20, 0.055), vec3(0.28, 0.42, 0.115), to_bMoss.g);
        to_mossTone += vec3(0.22, 0.24, 0.12) * to_bMoss.b * 0.40;
        diffuseColor.rgb = mix(diffuseColor.rgb, to_mossTone, clamp(to_capMoss * 0.94, 0.0, 0.94));
        float to_baseSkirt = 1.0 - smoothstep(-0.24, 0.16, toBldLPos.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.14, 0.09), to_baseSkirt * 0.58);`
      );
  };
  const mossyBouldersInstanced = new THREE.InstancedMesh(boulderGeo, boulderMat, Math.max(1, boulderEntries.length));
  mossyBouldersInstanced.name = 'mossy-boulders';
  mossyBouldersInstanced.castShadow = true;
  mossyBouldersInstanced.receiveShadow = true;
  for (let i = 0; i < boulderEntries.length; i++) {
    const e = boulderEntries[i];
    dummy.position.set(e.x, e.y, e.z);
    dummy.rotation.set(e.tiltX, e.tiltY, e.yaw);
    dummy.scale.set(e.sx, e.sy, e.sz);
    dummy.updateMatrix();
    mossyBouldersInstanced.setMatrixAt(i, dummy.matrix);
    const v = 0.86 + e.tone * 0.24;
    color.setRGB(v, v * 0.98, v * 0.94, THREE.SRGBColorSpace);
    mossyBouldersInstanced.setColorAt(i, color);
  }
  mossyBouldersInstanced.count = boulderEntries.length;
  mossyBouldersInstanced.instanceMatrix.needsUpdate = true;
  if (mossyBouldersInstanced.instanceColor) mossyBouldersInstanced.instanceColor.needsUpdate = true;
  group.add(mossyBouldersInstanced);

  // --- Draw Call 3: Grounded Contact-Shadow Discs ---
  const shadowGeo = new THREE.PlaneGeometry(2, 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: toMakeContactShadowTexture(),
    color: 0xffffff,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const contactShadowsInstanced = new THREE.InstancedMesh(shadowGeo, shadowMat, Math.max(1, shadowEntries.length));
  contactShadowsInstanced.name = 'scatter-contact-shadows';
  contactShadowsInstanced.userData.noNormalInk = true;
  contactShadowsInstanced.renderOrder = 1;
  contactShadowsInstanced.castShadow = false;
  contactShadowsInstanced.receiveShadow = false;
  for (let i = 0; i < shadowEntries.length; i++) {
    const e = shadowEntries[i];
    dummy.position.set(e.x, e.y, e.z);
    dummy.rotation.set(0, 0, e.yaw);
    dummy.scale.set(e.rx, e.ry, 1);
    dummy.updateMatrix();
    contactShadowsInstanced.setMatrixAt(i, dummy.matrix);
    const d = 0.14 + (1 - e.alpha) * 0.10;
    color.setRGB(d * 0.95, d * 0.90, d * 1.15, THREE.SRGBColorSpace);
    contactShadowsInstanced.setColorAt(i, color);
  }
  contactShadowsInstanced.count = shadowEntries.length;
  contactShadowsInstanced.instanceMatrix.needsUpdate = true;
  if (contactShadowsInstanced.instanceColor) contactShadowsInstanced.instanceColor.needsUpdate = true;
  group.add(contactShadowsInstanced);

  // --- Draw Call 4: Fallen Golden Leaves & Organic Debris ---
  const leafTileUV =
    atlases && typeof atlases.getFoliageTileUV === 'function'
      ? atlases.getFoliageTileUV('fallen_leaves_twigs')
      : null;
  const leafGeo = toCreateFallenLeafQuadGeometry(leafTileUV);
  const leafTex =
    (atlases && atlases.foliageAtlas && atlases.foliageAtlas.map) || toMakeFallbackLeafTexture();
  const leafMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.34,
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const fallenLeavesInstanced = new THREE.InstancedMesh(leafGeo, leafMat, Math.max(1, leafEntries.length));
  fallenLeavesInstanced.name = 'fallen-golden-leaves';
  fallenLeavesInstanced.userData.noNormalInk = true;
  fallenLeavesInstanced.castShadow = false;
  fallenLeavesInstanced.receiveShadow = true;
  for (let i = 0; i < leafEntries.length; i++) {
    const e = leafEntries[i];
    dummy.position.set(e.x, e.y, e.z);
    dummy.rotation.set(e.tiltX, e.tiltY, e.yaw);
    dummy.scale.set(e.sx, e.sy, 1);
    dummy.updateMatrix();
    fallenLeavesInstanced.setMatrixAt(i, dummy.matrix);
    if (e.tone < 0.35) color.setRGB(1.04, 0.86, 0.48, THREE.SRGBColorSpace);
    else if (e.tone < 0.72) color.setRGB(0.98, 0.72, 0.36, THREE.SRGBColorSpace);
    else color.setRGB(0.86, 0.78, 0.42, THREE.SRGBColorSpace);
    fallenLeavesInstanced.setColorAt(i, color);
  }
  fallenLeavesInstanced.count = leafEntries.length;
  fallenLeavesInstanced.instanceMatrix.needsUpdate = true;
  if (fallenLeavesInstanced.instanceColor) fallenLeavesInstanced.instanceColor.needsUpdate = true;
  group.add(fallenLeavesInstanced);

  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  let currentQuality = toResolveQualityName(null, envConfig);
  const maxCounts = {
    stones: stoneEntries.length,
    boulders: boulderEntries.length,
    contactShadows: shadowEntries.length,
    fallenLeaves: leafEntries.length,
  };

  function setQuality(presetOrName) {
    const qName = toResolveQualityName(presetOrName, envConfig);
    currentQuality = qName;
    const density =
      presetOrName && Number.isFinite(presetOrName.foliageDensity)
        ? presetOrName.foliageDensity
        : qName === 'low'
          ? 0.35
          : qName === 'medium'
            ? 0.70
            : qName === 'cinematic'
              ? 1.35
              : 1.0;

    const normScale = Math.min(1.0, Math.max(0.25, density / 1.15));
    const boulderScale = qName === 'low' ? 0.65 : qName === 'medium' ? 0.82 : 1.0;

    vergeStonesInstanced.count = Math.min(stoneEntries.length, Math.max(1, Math.round(stoneEntries.length * normScale)));
    mossyBouldersInstanced.count = Math.min(boulderEntries.length, Math.max(1, Math.round(boulderEntries.length * boulderScale)));
    contactShadowsInstanced.count = Math.min(shadowEntries.length, Math.max(1, Math.round(shadowEntries.length * normScale)));
    fallenLeavesInstanced.count = Math.min(leafEntries.length, Math.max(1, Math.round(leafEntries.length * normScale)));
    mossyBouldersInstanced.castShadow = qName !== 'low';
  }

  setQuality(envConfig ? envConfig.preset || envConfig.quality : 'high');

  const stats = {
    drawCalls: 4,
    maxInstances: maxCounts,
    get activeInstances() {
      return {
        stones: vergeStonesInstanced.count,
        boulders: mossyBouldersInstanced.count,
        contactShadows: contactShadowsInstanced.count,
        fallenLeaves: fallenLeavesInstanced.count,
      };
    },
    get quality() {
      return currentQuality;
    },
  };

  return { group, setQuality, stats };
}

if (typeof window !== 'undefined') {
  window.__kesarganjTerrain = Object.freeze({
    injectTerrainOverhaulShader,
    enhanceTerrainMaterial,
    injectBuildingWeatheringShader,
    enhanceBuildingMaterial,
    buildRoadDetailScatter,
  });
}
