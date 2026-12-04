// Kesarganj Paper + Watercolor 100 FPS Vertical Slice — Shaders, Sky & Single-Pass Post
// Plain script module (no import/export statements, no external fetches, no closing script tags).
// Coordinate system: Z-UP (XY ground/horizon plane, +Z zenith). WebGL2 ANGLE-safe GLSL.

let _paperFallbackTex = null;
function getPaperFallbackTex() {
  if (_paperFallbackTex) return _paperFallbackTex;
  if (typeof THREE !== 'undefined' && typeof THREE.DataTexture === 'function') {
    const px = new Uint8Array([128, 128, 128, 255]);
    const t = new THREE.DataTexture(px, 1, 1, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    _paperFallbackTex = t;
  }
  return _paperFallbackTex;
}

let _wpSharedLanterns = null;
function getSharedWatercolorLanterns() {
  if (_wpSharedLanterns) return _wpSharedLanterns;
  const defaults = [
    [48.53, 165.49, 7.82],  // Turnoff doorway 1
    [50.82, 157.47, 7.81],  // Turnoff doorway 2
    [55.90, 158.96, 6.46],  // Turnoff lane lantern
    [58.50, 118.00, 6.80],  // Village Chowk hub
    [69.50, 56.50, 5.80],   // Riverbank Ghat hub
    [127.20, 68.50, 9.20],  // East Temple hub
  ];
  if (typeof THREE !== 'undefined' && typeof THREE.Vector3 === 'function') {
    _wpSharedLanterns = defaults.map((c) => new THREE.Vector3(c[0], c[1], c[2]));
  } else {
    _wpSharedLanterns = defaults.map((c) => ({ x: c[0], y: c[1], z: c[2] }));
  }
  return _wpSharedLanterns;
}

function setWatercolorLanterns(coords) {
  const list = getSharedWatercolorLanterns();
  if (!Array.isArray(coords) || !coords.length) return list;
  for (let i = 0; i < 6; i++) {
    const src = coords[Math.min(i, coords.length - 1)];
    if (!src) continue;
    const x = Array.isArray(src) ? src[0] : src.x;
    const y = Array.isArray(src) ? src[1] : src.y;
    const z = Array.isArray(src) ? src[2] : src.z;
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      list[i].x = x;
      list[i].y = y;
      list[i].z = z;
    }
  }
  return list;
}

function createWatercolorMaterial(opts = {}) {
  const role = String(opts.role || 'prop').toLowerCase();
  const useWorldWash =
    role === 'road' ||
    role === 'ground' ||
    role === 'plaster' ||
    role === 'roof' ||
    role === 'bark' ||
    role === 'stone';
  const hasDeckleRim =
    role === 'botanical' ||
    role === 'prop';
  const isCanopyRole = role === 'canopy';
  const isCharacterRole = role === 'character';
  const isBarkRole = role === 'bark';
  const isWaterRole = role === 'water';
  const isBotanicalRole = role === 'botanical';
  const isInkRole =
    role === 'bark' ||
    role === 'plaster' ||
    role === 'roof' ||
    role === 'prop' ||
    role === 'character';

  const matParams = {
    color: opts.tint !== undefined ? opts.tint : 0xffffff,
    vertexColors: opts.vertexColors !== undefined ? Boolean(opts.vertexColors) : (role !== 'botanical'),
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    transparent: Boolean(opts.transparent),
    alphaTest: Number.isFinite(opts.alphaTest) ? opts.alphaTest : 0,
  };
  if (opts.opacity !== undefined) matParams.opacity = opts.opacity;
  if (opts.depthWrite !== undefined) matParams.depthWrite = opts.depthWrite;
  if (opts.polygonOffset) {
    matParams.polygonOffset = true;
    matParams.polygonOffsetFactor = opts.polygonOffsetFactor ?? -1;
    matParams.polygonOffsetUnits = opts.polygonOffsetUnits ?? -1;
  }
  if (opts.map) {
    matParams.map = opts.map;
  } else if (!useWorldWash && !isWaterRole && (opts.clothMap || opts.washMap)) {
    matParams.map = opts.clothMap || opts.washMap;
  }

  const mat = new THREE.MeshLambertMaterial(matParams);

  const paperMap = opts.paperMap || getPaperFallbackTex();
  const washMap = opts.washMap || getPaperFallbackTex();
  const secondWashMap = opts.secondWashMap || washMap;
  const edgeMap = opts.edgeMap || getPaperFallbackTex();
  const edgeBounds = opts.edgeBounds || new THREE.Vector4(16, 0, 150, 210);
  const sunDirUniform = opts.sunDirUniform || { value: new THREE.Vector3(0.42, -0.87, 0.26).normalize() };
  const skyTopUniform = opts.skyTopUniform || { value: new THREE.Color(0x7daee0) };
  const skyHorizonUniform = opts.skyHorizonUniform || { value: new THREE.Color(0xffd49e) };
  const timeUniform = opts.timeUniform || { value: 0.0 };
  const nightUniform = opts.nightUniform || { value: 0.0 };
  const shadowTintUniform = opts.shadowTintUniform || { value: new THREE.Color(0x6974b0) };
  const warmLiftUniform = opts.warmLiftUniform || { value: new THREE.Color(0xfff0c8) };
  const eveningUniform = opts.eveningUniform || { value: 0 };
  const glowUniform = opts.glowUniform || { value: 0.50 };
  const lanternsUniform = opts.lanternsUniform || { value: getSharedWatercolorLanterns() };
  const uvRectAttr = opts.uvRectAttr ? (typeof opts.uvRectAttr === 'string' ? opts.uvRectAttr : 'aUvRect') : null;
  // Crown-cloud normals: each leaf card shades with the normal of its whole crown cloud (per-instance
  // centre xyz + radius w), not its own flat card, so a crown reads as one soft painted volume.
  const cloudNormalAttr = opts.cloudNormalAttr ? (typeof opts.cloudNormalAttr === 'string' ? opts.cloudNormalAttr : 'aCrown') : null;
  const hasEdgeMap = Boolean(opts.edgeMap);
  const hasSecondWash = Boolean(opts.secondWashMap);
  const worldScale =
    Number.isFinite(opts.worldScale) ? opts.worldScale
      : role === 'road' || role === 'ground' ? 0.22
      : role === 'roof' ? 0.48
      : role === 'bark' ? 0.55
      : role === 'stone' ? 0.42
      : 0.34;
  const isFlatRole = role === 'road' || role === 'ground' || role === 'roof' || isWaterRole;
  const hasWind = Boolean(opts.wind && typeof injectGlobalWind === 'function');

  const cacheTag = [
    'kp-wc',
    role,
    useWorldWash ? 'w' : 'u',
    hasEdgeMap ? 'e' : '0',
    hasSecondWash ? 'm' : '0',
    hasDeckleRim ? 'r' : '0',
    uvRectAttr ? 'a' : '0',
    cloudNormalAttr ? 'c' : '0',
    hasWind ? (opts.windOpts?.cacheKey || 'wd') : '0',
  ].join('-');

  mat.customProgramCacheKey = () => cacheTag;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWpPaperMap = { value: paperMap };
    shader.uniforms.uWpWashMap = { value: washMap };
    shader.uniforms.uWpSecondWashMap = { value: secondWashMap };
    shader.uniforms.uWpEdgeMap = { value: edgeMap };
    shader.uniforms.uWpEdgeBounds = { value: edgeBounds };
    shader.uniforms.uWpSunDir = sunDirUniform;
    shader.uniforms.uWpSkyTop = skyTopUniform;
    shader.uniforms.uWpSkyHorizon = skyHorizonUniform;
    shader.uniforms.uWpTime = timeUniform;
    shader.uniforms.uWpNight = nightUniform;
    shader.uniforms.uWpShadowTint = shadowTintUniform;
    shader.uniforms.uWpWarmLift = warmLiftUniform;
    shader.uniforms.uWpEvening = eveningUniform;
    shader.uniforms.uWpGlow = glowUniform;
    shader.uniforms.uWpLanterns = lanternsUniform;

    if (hasWind) {
      injectGlobalWind(shader, {
        ...(opts.windOpts || {}),
        controller: opts.wind,
      });
    }

    const vertAttrDecl = (uvRectAttr ? `attribute vec4 ${uvRectAttr};\n` : '') + (cloudNormalAttr ? `attribute vec4 ${cloudNormalAttr};\n` : '');
    shader.vertexShader =
      vertAttrDecl +
      'varying vec3 wpWorldPos;\nvarying vec3 wpWorldNormal;\n' +
      shader.vertexShader;

    if (uvRectAttr) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        #ifdef USE_MAP
          vMapUv = ${uvRectAttr}.xy + uv * (${uvRectAttr}.zw - ${uvRectAttr}.xy);
        #endif`
      );
    }

    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      {
        vec4 wpLocalPos = vec4(transformed, 1.0);
        vec3 wpLocalNorm = objectNormal;
        #ifdef USE_INSTANCING
          wpLocalPos = instanceMatrix * wpLocalPos;
          wpLocalNorm = mat3(instanceMatrix) * wpLocalNorm;
        #endif
        wpWorldPos = (modelMatrix * wpLocalPos).xyz;
        vec3 wpWN = (modelMatrix * vec4(wpLocalNorm, 0.0)).xyz;
        wpWorldNormal = wpWN / max(length(wpWN), 0.0001);
        ${cloudNormalAttr ? `
        {
          vec3 wpCloudC = (modelMatrix * vec4(${cloudNormalAttr}.xyz, 1.0)).xyz;
          vec3 wpCloudN = wpWorldPos - wpCloudC;
          wpCloudN.z += ${cloudNormalAttr}.w * 0.30;
          wpCloudN = wpCloudN / max(length(wpCloudN), 0.0001);
          wpWorldNormal = normalize(mix(wpWorldNormal, wpCloudN, 0.88));
          vNormal = normalize((viewMatrix * vec4(wpWorldNormal, 0.0)).xyz);
        }` : ''}
      }`
    );
    if (cloudNormalAttr) {
      shader.fragmentShader = '#define WP_CLOUD_NORMAL\n' + shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
        normal = normalize(vNormal);`
      );
    }

    const fragUniforms = `
      varying vec3 wpWorldPos;
      varying vec3 wpWorldNormal;
      uniform sampler2D uWpPaperMap;
      uniform sampler2D uWpWashMap;
      uniform sampler2D uWpSecondWashMap;
      uniform sampler2D uWpEdgeMap;
      uniform vec4 uWpEdgeBounds;
      uniform vec3 uWpSunDir;
      uniform vec3 uWpSkyTop;
      uniform vec3 uWpSkyHorizon;
      uniform vec3 uWpShadowTint;
      uniform float uWpTime;
      uniform float uWpNight;
      uniform vec3 uWpWarmLift;
      uniform float uWpEvening;
      uniform float uWpGlow;
      uniform vec3 uWpLanterns[6];

      vec3 wpSampleWash(sampler2D tex, vec3 pos, vec3 nrm, float sc) {
        ${isFlatRole
          ? 'return texture2D(tex, pos.xy * sc).rgb;'
          : `vec3 an = abs(nrm);
             vec3 w = an * an;
             w /= max(dot(w, vec3(1.0)), 0.0001);
             return texture2D(tex, pos.yz * sc).rgb * w.x +
                    texture2D(tex, pos.xz * sc).rgb * w.y +
                    texture2D(tex, pos.xy * sc).rgb * w.z;`}
      }
    `;

    shader.fragmentShader = fragUniforms + '\n' + shader.fragmentShader;

    // World-space watercolor pigment washes (+ wet-on-wet road/ground/puddle wash)
    if (useWorldWash) {
      let mapSnippet = '';
      if (role === 'road' || role === 'ground') {
        mapSnippet = `
          #include <map_fragment>
          {
            vec3 wpPaperMod = texture2D(uWpPaperMap, wpWorldPos.xy * 0.088).rgb;
            float wpMacroWave = 0.93 + 0.14 * sin(wpWorldPos.x * 0.17 + wpWorldPos.y * 0.11) * cos(wpWorldPos.y * 0.19 - wpWorldPos.x * 0.09);
            vec3 wpPrimary = wpSampleWash(uWpWashMap, wpWorldPos, wpWorldNormal, ${worldScale.toFixed(4)}) * wpMacroWave;
            ${hasSecondWash
              ? `vec3 wpAlt = wpSampleWash(uWpSecondWashMap, wpWorldPos, wpWorldNormal, ${(worldScale * 1.08).toFixed(4)}) * (1.88 - wpMacroWave);`
              : role === 'road'
                ? 'vec3 wpAlt = wpPrimary * vec3(0.56, 0.88, 0.42);'
                : 'vec3 wpAlt = wpPrimary * vec3(1.18, 0.82, 0.64);'}
            ${hasEdgeMap ? `
              vec2 wpEdgeUv = (wpWorldPos.xy - uWpEdgeBounds.xy) / max(uWpEdgeBounds.zw, vec2(0.0001));
              float wpSeam = smoothstep(0.0, 0.03, min(min(wpEdgeUv.x, wpEdgeUv.y), min(1.0 - wpEdgeUv.x, 1.0 - wpEdgeUv.y)));
              vec4 wpEdge = texture2D(uWpEdgeMap, clamp(wpEdgeUv, vec2(0.001), vec2(0.999)));
              float wpRoadDist = (wpEdge.r - 0.5) * 4.0 + (wpPaperMod.g - 0.5) * 1.45 + (wpPaperMod.r - 0.5) * 0.45;
              float wpEarthMask = smoothstep(-0.85, 0.55, wpRoadDist);
              float wpBleedEdge = exp(-abs(wpRoadDist) * 2.2) * wpSeam;
              ${role === 'road'
                ? 'vec3 wpMixed = mix(wpAlt, wpPrimary, max(wpEarthMask, 1.0 - wpSeam));'
                : 'vec3 wpMixed = mix(wpPrimary, wpAlt, wpEarthMask * wpSeam);'}
              // Subtle watercolor backrun along wet-on-wet meadow-earth margin
              wpMixed *= 1.0 - wpBleedEdge * 0.14;

              // Shared pigment layer + evening meadow glade contrast vs cool indigo-slate root contact shadows
              float wpContact = max(1.0 - wpEdge.a, (1.0 - wpEdge.b) * 0.58) * wpSeam;
              float wpGroundPatch = smoothstep(0.24, 0.76, wpPaperMod.r * 0.54 + wpPaperMod.b * 0.46);
              vec3 wpLitMeadow = mix(vec3(1.06, 1.08, 0.86), vec3(1.52, 1.48, 0.92), wpGroundPatch);
              float wpDayMeadow = clamp(max((1.0 - wpContact) * 0.58 * (1.0 - uWpNight), uWpEvening), 0.0, 1.0);
              wpMixed *= mix(vec3(1.0), wpLitMeadow, wpDayMeadow * (1.0 - wpEarthMask) * wpSeam);
              if (uWpEvening > 0.01) {
                // Multi-lobe organic dappled evening sunlight pools (zero ALU cost in Morning/Golden/Night)
                float wpLobeNoise = (wpPaperMod.g - 0.5) * 0.56 + (wpPaperMod.r - 0.5) * 0.24;
                vec2 clearingA = (wpWorldPos.xy - vec2(75.0, 159.6)) * vec2(0.095, 0.16);
                clearingA.y -= clearingA.x * 0.34;
                float sunA = 1.0 - smoothstep(0.22, 1.24, dot(clearingA, clearingA) + wpLobeNoise);
                vec2 clearingB = (wpWorldPos.xy - vec2(67.5, 162.2)) * vec2(0.082, 0.135);
                float sunB = 1.0 - smoothstep(0.25, 1.28, dot(clearingB, clearingB) - wpLobeNoise * 0.75);
                vec2 clearingC = (wpWorldPos.xy - vec2(59.0, 160.2)) * vec2(0.105, 0.125);
                float sunC = 1.0 - smoothstep(0.24, 1.18, dot(clearingC, clearingC) + wpLobeNoise * 0.65);
                float sunPatch = max(sunA, max(sunB * 0.90, sunC * 0.80)) * wpSeam * (1.0 - wpEarthMask) * (1.0 - wpContact) * uWpEvening;
                float wpSoilFleck = smoothstep(0.60, 0.84, wpPaperMod.b * 0.62 + wpPaperMod.r * 0.38) * sunPatch;
                wpMixed = mix(wpMixed, wpMixed * vec3(1.18, 1.03, 0.78), wpSoilFleck * 0.42);
                wpMixed *= mix(vec3(1.0), vec3(1.86, 1.78, 1.02), sunPatch * 0.84);
              }
              wpMixed *= mix(vec3(1.0), vec3(0.44, 0.52, 0.74), wpContact * mix(0.62, 0.84, uWpEvening));
              float wpGravel = texture2D(uWpPaperMap, wpWorldPos.xy * vec2(0.97, 1.36)).b;
              float wpGrit = smoothstep(0.53, 0.79, wpGravel);
              float wpFarGrit = 1.0 - smoothstep(7.0, 26.0, distance(wpWorldPos, cameraPosition));
              wpMixed *= 1.0 + (wpGrit * 0.43 - 0.09) * wpFarGrit * wpSeam * wpEarthMask;

              // Dry-brush parallel wheel tracks revealing warm cream cotton paper flecks
              float wpRA = (wpRoadDist - 1.32) * 2.4;
              float wpRB = (wpRoadDist - 2.38) * 2.4;
              float wpRutA = exp(-(wpRA * wpRA));
              float wpRutB = exp(-(wpRB * wpRB));
              float wpRut = clamp(wpRutA + wpRutB, 0.0, 1.0) * wpSeam * wpEarthMask;
              float wpBrushStreak = texture2D(uWpPaperMap, vec2(wpWorldPos.x * 0.45, wpWorldPos.y * 0.12)).r;
              float wpDryFleck = smoothstep(0.46, 0.80, wpPaperMod.r * 0.45 + wpPaperMod.b * 0.25 + wpBrushStreak * 0.30);
              wpMixed = mix(wpMixed, wpMixed * vec3(0.74, 0.66, 0.60), wpRut * 0.52);
              wpMixed = mix(wpMixed, vec3(0.98, 0.94, 0.85), wpRut * wpDryFleck * 0.48);

              // Organic FBM-warped multi-lobe watercolor puddle washes + crisp sepia drying-ring rim
              vec3 wpPuddleNoise = texture2D(uWpPaperMap, wpWorldPos.xy * 0.34).rgb;
              vec2 wpPA = (wpWorldPos.xy - vec2(55.05, 166.35)) / vec2(1.42, 2.05);
              vec2 wpPB = (wpWorldPos.xy - vec2(56.02, 161.55)) / vec2(1.12, 1.58);
              float wpAngA = atan(wpPA.y, wpPA.x);
              float wpAngB = atan(wpPB.y, wpPB.x);
              float wpLobeA = 0.22 * sin(wpAngA * 2.0 + 0.7) + 0.14 * cos(wpAngA * 3.0 - 1.1) + (wpPaperMod.g - 0.5) * 0.36 + (wpPuddleNoise.r - 0.5) * 0.24;
              float wpLobeB = 0.20 * sin(wpAngB * 2.0 - 0.9) + 0.15 * cos(wpAngB * 3.0 + 0.5) + (wpPaperMod.r - 0.5) * 0.36 + (wpPuddleNoise.g - 0.5) * 0.24;
              float wpDistA = length(wpPA) + wpLobeA;
              float wpDistB = length(wpPB) + wpLobeB;
              float wpPDist = min(wpDistA, wpDistB);
              float wpPuddle = (1.0 - smoothstep(0.62, 0.92, wpPDist)) * wpSeam * wpEarthMask * step(0.88, abs(wpWorldNormal.z));
              float wpRimDist = (wpPDist - 0.84) * 12.0;
              float wpPuddleRim = exp(-(wpRimDist * wpRimDist)) * wpSeam * wpEarthMask * step(0.88, abs(wpWorldNormal.z));
              float wpRipple = 0.5 + 0.5 * sin(wpWorldPos.x * 5.2 + wpWorldPos.y * 3.8 + uWpTime * 1.15 + wpPaperMod.g * 4.0);
              vec3 wpSkyWash = mix(uWpSkyTop * (1.12 - 0.25 * uWpNight), uWpSkyHorizon * (1.02 - 0.18 * uWpNight), 0.34 + 0.28 * wpRipple);
              vec3 wpPuddleCol = mix(wpMixed, wpSkyWash, mix(0.62, 0.72, uWpNight));
              wpMixed = mix(wpMixed, wpPuddleCol, wpPuddle * 0.80);
              wpMixed = mix(wpMixed, wpMixed * vec3(0.56, 0.42, 0.34), wpPuddleRim * 0.52);

              diffuseColor.rgb = max(diffuseColor.rgb, vec3(0.12, 0.10, 0.09)) * wpMixed * 1.54;
            ` : `
              diffuseColor.rgb = max(diffuseColor.rgb, vec3(0.12, 0.10, 0.09)) * mix(wpPrimary, wpAlt, 0.18 * wpPaperMod.g) * 1.48;
            `}
          }
        `;
      } else {
        const boost = role === 'plaster' ? 1.62 : role === 'roof' ? 1.44 : role === 'bark' ? 1.68 : 1.48;
        mapSnippet = `
          #include <map_fragment>
          {
            vec3 wpWash = wpSampleWash(uWpWashMap, wpWorldPos, wpWorldNormal, ${worldScale.toFixed(4)});
            ${role === 'plaster' ? `
              // Keep rose-pink and cerulean plaster luminous and hand-brushed
              float wpLuma = dot(wpWash, vec3(0.299, 0.587, 0.114));
              wpWash = mix(vec3(wpLuma), wpWash, 0.55);
            ` : ''}
            ${role === 'plaster' && hasEdgeMap ? `
              vec2 baseUv = (wpWorldPos.xy - uWpEdgeBounds.xy) / uWpEdgeBounds.zw;
              float edgeDist = min(min(baseUv.x, baseUv.y), min(1.0 - baseUv.x, 1.0 - baseUv.y));
              float terrainHeight = texture2D(uWpEdgeMap, clamp(baseUv, 0.001, 0.999)).g * 14.0;
              float wallHeight = wpWorldPos.z - terrainHeight;
              float moss = (1.0 - smoothstep(0.12, 0.94, wallHeight + (wpLuma - 0.5) * 0.89));
              moss *= smoothstep(-0.65, -0.07, wallHeight) * smoothstep(0.0, 0.015, edgeDist);
              wpWash *= mix(vec3(1.0), vec3(0.40, 0.64, 0.45), moss * 0.67);
            ` : ''}
            ${role === 'bark' ? `
              // Lift bark toward warm cinnamon-sepia watercolor wood instead of dark charcoal
              vec2 barkGrainUv = vec2((wpWorldPos.x + wpWorldPos.y * 0.64) * 1.03, wpWorldPos.z * 0.19);
              float barkGrain = texture2D(uWpWashMap, barkGrainUv).r;
              float barkCrevice = smoothstep(0.19, 0.52, barkGrain);
              float barkRim = smoothstep(0.51, 0.79, barkGrain);
              diffuseColor.rgb = mix(diffuseColor.rgb, max(diffuseColor.rgb, vec3(0.28, 0.19, 0.13)), 0.38)
                * wpWash * mix(vec3(0.57, 0.59, 0.70), vec3(1.15, 1.06, 0.88), barkCrevice)
                * (1.0 + barkRim * 0.36) * ${boost.toFixed(2)};
            ` : `
              diffuseColor.rgb = mix(diffuseColor.rgb, max(diffuseColor.rgb, vec3(0.14, 0.12, 0.11)), 0.22) * wpWash * ${boost.toFixed(2)};
            `}
          }
        `;
      }
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', mapSnippet);
    } else if (isCanopyRole) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          // Strong world-space watercolor pigment mottling on foliage lobes & rosette clusters
          vec3 wpM1 = texture2D(uWpPaperMap, wpWorldPos.xy * 0.21 + wpWorldPos.z * 0.15).rgb;
          vec3 wpM2 = texture2D(uWpPaperMap, wpWorldPos.xy * 0.54 - wpWorldPos.z * 0.22).rgb;
          float wpBlotch = smoothstep(0.22, 0.78, wpM1.r * 0.56 + wpM2.g * 0.44);
          float wpRing = smoothstep(0.16, 0.48, abs(wpM1.g - 0.5));
          vec3 wpPigmentShift = mix(vec3(0.68, 0.84, 0.90), vec3(1.24, 1.16, 0.76), wpBlotch);
          diffuseColor.rgb *= wpPigmentShift * (0.92 + 0.16 * wpRing);
        }`
      );
    } else if (isWaterRole) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          // Luminous hand-painted turquoise-jade watercolor river wash + animated cream brush ripples & bank edges
          vec2 wpWUvA = wpWorldPos.xy * 0.072 + vec2(uWpTime * 0.018, -uWpTime * 0.025);
          vec2 wpWUvB = wpWorldPos.xy * 0.155 - vec2(uWpTime * 0.013, uWpTime * 0.031);
          vec3 wpW1 = texture2D(uWpPaperMap, wpWUvA).rgb;
          vec3 wpW2 = texture2D(uWpPaperMap, wpWUvB).rgb;
          vec3 wpWashW = texture2D(uWpWashMap, wpWorldPos.xy * 0.042 + vec2(0.0, -uWpTime * 0.012)).rgb;
          float wpFlow = sin(wpWorldPos.x * 0.38 + wpWorldPos.y * 0.22 - uWpTime * 1.40 + wpW1.r * 5.0) * 0.5 + 0.5;
          float wpBrush = smoothstep(0.24, 0.80, wpW1.g * 0.52 + wpW2.r * 0.48);
          float wpRipple = smoothstep(0.68, 0.94, sin(wpWorldPos.x * 1.45 - wpWorldPos.y * 0.95 + uWpTime * 1.85 + wpW2.g * 4.4) * 0.5 + 0.5) * smoothstep(0.38, 0.72, wpW1.b);
          float wpBankVert = smoothstep(0.36, 0.68, dot(diffuseColor.rgb, vec3(0.3333)));
          vec3 wpDeepJade = vec3(0.08, 0.44, 0.50);
          vec3 wpMidTurq = vec3(0.14, 0.60, 0.62);
          vec3 wpShallowAqua = vec3(0.26, 0.76, 0.72);
          vec3 wpWaterCol = mix(wpDeepJade, wpMidTurq, clamp(wpBrush * 0.72 + wpFlow * 0.28, 0.0, 1.0));
          wpWaterCol = mix(wpWaterCol, wpShallowAqua, clamp(wpBankVert * 0.58 + wpWashW.g * 0.24, 0.0, 0.80));
          wpWaterCol = mix(wpWaterCol, vec3(0.84, 0.97, 0.94), wpRipple * 0.38);
          wpWaterCol = mix(wpWaterCol, wpWaterCol * vec3(0.32, 0.46, 0.64), uWpNight * 0.68);
          diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.58, 1.08, 1.12), wpWaterCol, 0.90);
        }`
      );
    } else if (isCharacterRole) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          // Crisp hand-painted cloth & skin vibrancy (zero muddy grey desaturation)
          vec3 wpChM = texture2D(uWpPaperMap, wpWorldPos.xy * 0.85 + wpWorldPos.z * 0.65).rgb;
          vec3 wpChCol = mix(diffuseColor.rgb, max(diffuseColor.rgb, vec3(0.11, 0.08, 0.08)), 0.10);
          float wpChL = dot(wpChCol, vec3(0.299, 0.587, 0.114));
          wpChCol = mix(vec3(wpChL), wpChCol, 1.18);
          diffuseColor.rgb = wpChCol * (0.96 + 0.08 * wpChM.r);
        }`
      );
    }

    // True Watercolor Lighting: warm cream cotton lift, terminator pigment bloom, cool ultramarine shadow wash & deckle rim
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      {
        vec3 wpN = wpWorldNormal / max(length(wpWorldNormal), 0.0001);
        #ifndef WP_CLOUD_NORMAL
        if (!gl_FrontFacing) wpN = -wpN;
        #endif
        vec3 wpV = (cameraPosition - wpWorldPos);
        float wpCamDist = length(wpV);
        wpV = wpV / max(wpCamDist, 0.0001);
        vec3 wpS = uWpSunDir / max(length(uWpSunDir), 0.0001);
        float wpNdotL = dot(wpN, wpS);
        float wpNdotV = clamp(dot(wpN, wpV), 0.0, 1.0);

        // Single 300gsm cold-press paper tap (cotton dimples + felt fibers + emboss)
        vec3 wpPaper = texture2D(uWpPaperMap, wpWorldPos.xy * 0.36 + wpWorldPos.z * 0.24).rgb;
        float wpTooth = (wpPaper.r - 0.5) * 0.18 + (wpPaper.g - 0.5) * 0.10 + (wpPaper.b - 0.5) * 0.12;

        float wpDayScale = 1.0 - uWpNight * 0.84;
        float wpDirLum = dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114));
        float wpLitSignal = smoothstep(0.02, 0.36, wpDirLum);
        float wpSunLit = smoothstep(0.10, 0.84, wpNdotL) * wpLitSignal * wpDayScale;

        // Sunlit warm cream 300gsm paper lift (scales down cleanly at Night so lanterns & moon rule)
        reflectedLight.directDiffuse = mix(
          reflectedLight.directDiffuse,
          reflectedLight.directDiffuse * mix(vec3(1.0), uWpWarmLift, 0.17) * vec3(1.14, 1.08, 0.95) + diffuseColor.rgb * vec3(0.24, 0.20, 0.12),
          clamp(wpSunLit * 0.52, 0.0, 0.72)
        );

        // Light-to-shadow terminator pigment bloom (watercolor drying ring warmth)
        float wpTermDist = (wpNdotL - 0.12) * 5.0;
        float wpTermBand = exp(-(wpTermDist * wpTermDist)) * smoothstep(0.02, 0.28, wpDirLum) * wpDayScale;
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.24, 0.14, 0.06) * wpTermBand;

        // TOD-driven shadow-map & facing wash (ultramarine-periwinkle -> violet-indigo -> Prussian-blue at Night)
        float wpInShadow = 1.0 - smoothstep(-0.14, 0.46, wpNdotL) * wpLitSignal;
        float wpShMask = wpInShadow;
        vec3 wpAutoNightTint = mix(uWpShadowTint, vec3(0.16, 0.26, 0.48), uWpNight * 0.85);
        vec3 wpPaperFloor = diffuseColor.rgb * wpAutoNightTint * mix(0.46, 0.26, uWpNight);
        reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, wpPaperFloor);
        reflectedLight.indirectDiffuse = mix(
          reflectedLight.indirectDiffuse,
          reflectedLight.indirectDiffuse * mix(vec3(0.92, 1.00, 1.22), vec3(0.76, 0.88, 1.24), uWpNight) + diffuseColor.rgb * wpAutoNightTint * mix(0.24, 0.16, uWpNight),
          wpInShadow * 0.58
        );

        ${isCanopyRole ? `
          // Canopy watercolor wash: radiant golden-chartreuse upper crown vs dusty teal-indigo underside, distance-gated mist
          float wpCrownSun = smoothstep(-0.08, 0.66, wpNdotL * 0.62 + wpN.z * 0.48);
          float wpBacklit = pow(max(dot(-wpV, wpS), 0.0001), 2.1) * (0.44 + 0.56 * smoothstep(-0.20, 0.65, wpN.z));
          float wpEvenCanopy = 1.0 + 0.46 * uWpEvening;
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.72, 0.74, 0.22) * (wpCrownSun * 0.76 + wpBacklit * 0.92) * wpEvenCanopy * wpDayScale;
          reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, diffuseColor.rgb * mix(vec3(0.26, 0.42, 0.48), vec3(0.10, 0.18, 0.30), uWpNight));
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.58, 0.54, 0.18) * wpBacklit * (0.62 + 0.60 * uWpEvening) * wpDayScale;
          reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, reflectedLight.indirectDiffuse * vec3(0.74, 0.88, 1.18), (1.0 - wpCrownSun) * 0.50);
          float wpWetEdge = pow(max(1.0 - wpNdotV, 0.0001), 2.0);
          vec3 wpEdgePool = mix(vec3(0.84, 0.90, 0.88), vec3(1.03, 0.99, 0.82), wpCrownSun);
          reflectedLight.directDiffuse *= mix(vec3(1.0), wpEdgePool, wpWetEdge * 0.22);
          reflectedLight.indirectDiffuse *= mix(vec3(1.0), wpEdgePool, wpWetEdge * 0.22);
          if (wpCamDist > 24.0 && wpDayScale > 0.15) {
            float wpCanopyMist = smoothstep(24.0, 68.0, wpCamDist) * (0.35 + 0.45 * uWpEvening) * wpDayScale;
            vec3 wpMistCol = mix(uWpSkyHorizon, vec3(1.00, 0.88, 0.72), 0.45);
            reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, wpMistCol * 0.62, wpCanopyMist * 0.42);
            reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, wpMistCol * 0.56, wpCanopyMist * 0.48);
          }
        ` : ''}

        ${isBarkRole ? `
          // Warm golden-sienna sunlit bark edge rim + readable cool violet-brown shadow side
          float wpBarkLit = smoothstep(-0.12, 0.72, wpNdotL) * wpDayScale;
          float wpBarkSunRim = pow(max(1.0 - wpNdotV, 0.0001), 2.1) * smoothstep(-0.10, 0.72, wpNdotL) * wpDayScale;
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.36, 0.24, 0.12) * wpBarkLit + vec3(0.46, 0.30, 0.14) * wpBarkSunRim;
          reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, diffuseColor.rgb * mix(vec3(0.44, 0.36, 0.48), vec3(0.16, 0.19, 0.30), uWpNight));
          reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, reflectedLight.indirectDiffuse * vec3(0.90, 0.88, 1.12), (1.0 - smoothstep(-0.20, 0.40, wpNdotL)) * 0.36 * wpDayScale);
        ` : ''}

        ${isWaterRole ? `
          // Live Morning/Golden/Night sky reflection, gentle painted wave normal & sunlit cream shimmer
          vec3 wpWGrad = texture2D(uWpPaperMap, wpWorldPos.xy * 0.19 + vec2(uWpTime * 0.022, -uWpTime * 0.032)).rgb - 0.5;
          vec3 wpWaterN = wpN + vec3(
            sin(wpWorldPos.x * 1.90 + uWpTime * 1.80 + wpWGrad.r * 5.0) * 0.14,
            cos(wpWorldPos.y * 1.60 - uWpTime * 1.50 + wpWGrad.g * 5.0) * 0.14,
            0.0
          );
          wpWaterN = wpWaterN / max(length(wpWaterN), 0.0001);
          float wpWaterNdotV = clamp(dot(wpWaterN, wpV), 0.0, 1.0);
          float wpFresnel = 0.14 + 0.86 * pow(max(1.0 - wpWaterNdotV, 0.0001), 2.5);
          vec3 wpSkyRefl = mix(uWpSkyHorizon * mix(0.95, 0.58, uWpNight), uWpSkyTop * mix(1.05, 0.72, uWpNight), clamp(0.28 + 0.55 * wpWaterNdotV, 0.0, 1.0));
          wpSkyRefl = mix(wpSkyRefl, diffuseColor.rgb * vec3(0.96, 1.18, 1.15), 0.34);
          reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, diffuseColor.rgb * mix(vec3(0.68, 0.86, 0.88), vec3(0.24, 0.36, 0.56), uWpNight));
          reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, wpSkyRefl, clamp(wpFresnel * 0.36, 0.10, 0.36));
          vec3 wpReflDir = reflect(-wpV, wpWaterN);
          float wpGlint = pow(max(dot(wpReflDir, wpS), 0.0001), 22.0);
          vec3 wpGlintCol = mix(vec3(1.05, 0.90, 0.64), vec3(0.72, 0.84, 1.06), uWpNight);
          reflectedLight.directDiffuse += wpGlintCol * wpGlint * mix(0.68, 0.28, uWpNight);
        ` : ''}

        ${isCharacterRole ? `
          // Warm sunlit watercolor figurine wash: vibrant skin/handloom, golden shoulder/cheek rim, soft lavender-rose shadow wash
          float wpCharWrap = clamp(wpNdotL * 0.5 + 0.5, 0.0, 1.0);
          vec3 wpCharShadow = diffuseColor.rgb * mix(vec3(0.56, 0.44, 0.64), vec3(0.18, 0.26, 0.48), uWpNight);
          reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, wpCharShadow);
          reflectedLight.indirectDiffuse = mix(
            reflectedLight.indirectDiffuse,
            reflectedLight.indirectDiffuse * mix(vec3(1.06, 0.88, 1.16), vec3(0.84, 0.92, 1.24), uWpNight),
            (1.0 - wpCharWrap) * 0.46
          );
          reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, diffuseColor.rgb * vec3(1.12, 1.03, 0.90) * wpCharWrap, 0.48 * wpDayScale);
          float wpCharTop = smoothstep(0.16, 0.78, wpN.z) * smoothstep(0.18, 0.76, wpCharWrap) * wpDayScale;
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.24, 0.19, 0.12) * wpCharTop;
          float wpCharEdge = pow(max(1.0 - wpNdotV, 0.0001), 2.2);
          float wpSunSide = smoothstep(-0.12, 0.65, wpNdotL * 0.5 + 0.5) * smoothstep(-0.20, 0.55, wpN.z);
          vec3 wpRimTint = mix(vec3(0.92, 0.74, 0.96) * 0.18, vec3(1.10, 0.86, 0.52) * 0.42, wpSunSide);
          reflectedLight.indirectDiffuse += wpRimTint * wpCharEdge * wpDayScale;
          reflectedLight.indirectDiffuse += vec3(0.42, 0.56, 0.88) * wpCharEdge * (0.26 * uWpNight);
        ` : ''}

        float wpGlowDrive = max(uWpGlow, max(uWpNight, uWpEvening * 0.90));
        if (wpGlowDrive > 0.04) {
          // Fast zero-PointLight analytical 6-lantern warm honey-gold firelight with soft compression (zero neon clipping)
          float wpLanternSpill = 0.0;
          for (int li = 0; li < 6; li++) {
            vec3 wpLd = uWpLanterns[li] - wpWorldPos;
            float wpD2 = dot(wpLd, wpLd);
            if (wpD2 < 225.0) {
              vec3 wpLDir = wpLd / max(sqrt(wpD2), 0.0001);
              float wpWrap = clamp(dot(wpN, wpLDir) * 0.55 + 0.45, 0.16, 1.0);
              wpLanternSpill += wpWrap * (1.0 / (1.55 + wpD2 * 0.14)) * (1.0 - smoothstep(81.0, 225.0, wpD2));
            }
          }
          float wpGlowAcc = wpLanternSpill / (1.0 + wpLanternSpill * 0.90);
          float wpFireScale = mix(0.76, 1.48, uWpNight) * wpGlowDrive;
          vec3 wpFireAdd = diffuseColor.rgb * vec3(1.22, 0.70, 0.24) * (wpGlowAcc * wpFireScale);
          wpFireAdd = wpFireAdd / (vec3(1.0) + wpFireAdd * mix(0.85, 0.28, uWpNight));
          reflectedLight.directDiffuse += wpFireAdd;
        }

        float wpPaperMod = 1.0 + wpTooth * (${isCharacterRole ? '0.45' : '0.68'} + 0.32 * wpShMask);
        reflectedLight.directDiffuse *= wpPaperMod;
        reflectedLight.indirectDiffuse *= wpPaperMod;

        ${isBotanicalRole ? `
          // Gentle warm evening backlit golden-olive tip lift on grass, ferns & wildflowers
          if (uWpEvening > 0.05) {
            float wpBotBack = pow(max(dot(-wpV, wpS), 0.0001), 1.8) * smoothstep(-0.2, 0.85, wpN.z * 0.5 + 0.5);
            reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.46, 0.44, 0.14) * (0.35 + 0.65 * wpBotBack) * uWpEvening * wpDayScale;
          }
        ` : ''}

        ${isInkRole ? `
          if (wpCamDist < 48.0) {
            // Delicate variable-weight warm sepia fountain-pen ink contour (14..48m fade; attenuated on sunlit highlights)
            float wpInkFade = 1.0 - smoothstep(14.0, 48.0, wpCamDist);
            float wpInkTooth = (wpPaper.r - 0.5) * 0.14 + (wpPaper.g - 0.5) * 0.08;
            float wpInkEdge = smoothstep(0.56, 0.78, pow(max(1.0 - wpNdotV, 0.0001), 1.48) + wpInkTooth);
            float wpInkSunAtten = 1.0 - wpSunLit * 0.40;
            float wpInkAmt = wpInkEdge * wpInkFade * wpInkSunAtten * ${isBarkRole ? '0.62' : isCharacterRole ? '0.42' : '0.50'};
            vec3 wpInkSepia = vec3(0.24, 0.16, 0.12) * mix(vec3(1.0), vec3(0.58, 0.65, 0.88), uWpNight * 0.55);
            vec3 wpInkTarget = min(diffuseColor.rgb * wpInkSepia * 1.45, wpInkSepia);
            reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, wpInkTarget, wpInkAmt);
            reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, wpInkTarget * 0.90, wpInkAmt);
          }
        ` : ''}

        ${hasDeckleRim ? `
          float wpRim = pow(max(1.0 - wpNdotV, 0.0001), 3.2) * smoothstep(-0.15, 0.65, wpNdotL * 0.5 + 0.5) * wpDayScale;
          reflectedLight.indirectDiffuse += vec3(0.98, 0.94, 0.84) * wpRim * 0.14;
        ` : ''}
      }`
    );
  };

  return mat;
}

function createWatercolorSky(sunDirUniform = null, timeUniform = null, paperMap = null) {
  const sDirU = sunDirUniform || { value: new THREE.Vector3(0.42, -0.87, 0.26).normalize() };
  const tU = timeUniform || { value: 0.0 };
  const pTex = paperMap || getPaperFallbackTex();

  const skyGeo = new THREE.SphereGeometry(480, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: sDirU,
      uTime: tU,
      uPaper: { value: pTex },
      uTopColor: { value: new THREE.Color(0x7daee0) },
      uMidColor: { value: new THREE.Color(0xd8b4cc) },
      uHorizonColor: { value: new THREE.Color(0xf7b888) },
      uSunGlowColor: { value: new THREE.Color(0xffe09c) },
      uNight: { value: 0.0 },
      uSunset: { value: 0.82 },
      uCloudTopColor: { value: new THREE.Color(0xfff5e4) },
      uCloudShadowColor: { value: new THREE.Color(0x9ea8cc) },
      uMoonDir: { value: new THREE.Vector3(-0.40, -0.76, 0.46).normalize() },
    },
    vertexShader: `
      varying vec3 vSkyDir;
      void main() {
        vSkyDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vSkyDir;
      uniform vec3 uSunDir, uTopColor, uMidColor, uHorizonColor, uSunGlowColor;
      uniform vec3 uCloudTopColor, uCloudShadowColor, uMoonDir;
      uniform sampler2D uPaper;
      uniform float uTime, uNight, uSunset;

      float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise2(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
          mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec3 d = vSkyDir / max(length(vSkyDir), 0.0001);
        vec3 s = uSunDir / max(length(uSunDir), 0.0001);
        vec3 mDir = uMoonDir / max(length(uMoonDir), 0.0001);

        // Wet-on-wet Z-up sky gradient blended cleanly with Prussian-indigo night sky
        float washNoise = noise2(vec2(atan(d.y, d.x) * 2.2, d.z * 9.0));
        float bandWave = 0.5 + 0.5 * sin(d.z * 24.0 + washNoise * 4.2);
        float zUp = smoothstep(-0.04, 0.74, d.z);
        vec3 dayBase = mix(uHorizonColor, uMidColor, pow(max(smoothstep(-0.02, 0.36, d.z), 0.0001), 0.85));
        dayBase = mix(dayBase, uTopColor, pow(max(zUp, 0.0001), 1.15));
        vec3 nightBase = mix(vec3(0.07, 0.11, 0.22), vec3(0.025, 0.045, 0.12), pow(max(zUp, 0.0001), 0.88));
        vec3 base = mix(dayBase, nightBase, smoothstep(0.15, 0.88, uNight));
        base *= mix(vec3(0.985, 0.98, 1.01), vec3(1.02, 1.00, 0.96), bandWave);

        // Luminous apricot-cream / pale blush horizon mist behind trees at sunset/evening, grading smoothly to periwinkle zenith
        float daySunVis = (1.0 - smoothstep(0.32, 0.86, uNight)) * smoothstep(-0.08, 0.14, d.z);
        float sDot = max(dot(d, s), 0.0);
        float sunsetMistBand = (1.0 - smoothstep(0.02, 0.38, d.z)) * smoothstep(0.22, 0.95, uSunset) * daySunVis;
        vec3 creamyPeachMist = mix(uHorizonColor, vec3(1.04, 0.93, 0.79), 0.68);
        base = mix(base, creamyPeachMist, sunsetMistBand * (0.42 + 0.38 * pow(max(sDot, 0.0001), 1.5)));
        float sunBloom = pow(max(sDot, 0.0001), 3.0) * (0.58 + 0.28 * uSunset) + pow(max(sDot, 0.0001), 20.0) * 0.44;
        float sunDisc = smoothstep(0.9960, 0.9985, sDot);
        base = mix(base, uSunGlowColor, clamp(sunBloom * daySunVis, 0.0, 0.90));
        base = mix(base, vec3(1.04, 0.98, 0.88), sunDisc * 0.84 * daySunVis);

        // Ghibli / Dordogne sculpted billowing cumulus cloudbanks (lower-mid horizon band; zero repetitive diagonal stripes)
        vec2 dome = d.xy / max(0.18, d.z + 0.22) + vec2(uTime * 0.0038, uTime * 0.0018);
        vec2 warp = vec2(noise2(dome * 0.85 + vec2(3.1, 1.4)), noise2(dome * 0.85 - vec2(2.2, 4.1))) - 0.5;
        vec2 wDome = dome + warp * 0.42;
        float c0 = noise2(wDome * 1.05 + vec2(1.7, -0.9));
        float c1 = noise2(wDome * 2.35 + vec2(-2.4, 1.6));
        float c2 = noise2(wDome * 4.60 + vec2(0.8, 3.1));
        float cumulusVal = c0 * 0.56 + c1 * 0.30 + c2 * 0.14;
        float cumulusBand = smoothstep(0.025, 0.13, d.z) * (1.0 - smoothstep(0.28, 0.46, d.z));
        float cumulusMask = smoothstep(0.46, 0.72, cumulusVal) * cumulusBand;
        float cumulusRim = smoothstep(0.43, 0.51, cumulusVal) * (1.0 - smoothstep(0.51, 0.62, cumulusVal)) * cumulusBand;

        // Night Sky: Delicate 2-tier twinkling pinpoint stars & luminous crescent moon with watery indigo-pearl halo
        float starMask = smoothstep(0.22, 0.82, uNight) * smoothstep(0.05, 0.26, d.z) * (1.0 - cumulusMask * 0.92);
        if (starMask > 0.002) {
          vec2 skyUv = d.xy / max(0.22, d.z + 0.28);
          // Tier 1: Fine scattered starfield pinpoints
          vec2 sg1 = skyUv * 96.0;
          vec2 sid1 = floor(sg1);
          vec2 sf1 = fract(sg1) - 0.5;
          float rnd1 = hash2(sid1);
          if (rnd1 > 0.968) {
            vec2 j1 = (vec2(hash2(sid1 + vec2(11.3, 4.7)), hash2(sid1 + vec2(3.9, 17.1))) - 0.5) * 0.54;
            float tw1 = 0.72 + 0.28 * sin(uTime * 1.9 + rnd1 * 43.1);
            float pt1 = smoothstep(0.14, 0.02, length(sf1 - j1));
            vec3 starCol1 = mix(vec3(0.96, 0.94, 0.86), vec3(0.82, 0.91, 1.06), fract(rnd1 * 19.7));
            base += starCol1 * pt1 * starMask * tw1 * 0.68;
          }
          // Tier 2: Rare crisp hero stars with delicate 4-point sparkle
          vec2 sg2 = skyUv * 38.0;
          vec2 sid2 = floor(sg2);
          vec2 sf2 = fract(sg2) - 0.5;
          float rnd2 = hash2(sid2 + vec2(29.4, 13.7));
          if (rnd2 > 0.982) {
            vec2 j2 = (vec2(hash2(sid2 + vec2(5.1, 21.3)), hash2(sid2 + vec2(19.7, 7.2))) - 0.5) * 0.50;
            vec2 p2 = sf2 - j2;
            float tw2 = 0.76 + 0.24 * sin(uTime * 2.6 + rnd2 * 61.3);
            float core2 = smoothstep(0.09, 0.014, length(p2));
            float rays2 = (exp(-abs(p2.x) * 44.0) * exp(-abs(p2.y) * 15.0) +
                           exp(-abs(p2.y) * 44.0) * exp(-abs(p2.x) * 15.0)) * 0.36;
            vec3 starCol2 = mix(vec3(1.02, 0.98, 0.88), vec3(0.86, 0.94, 1.12), fract(rnd2 * 23.1));
            base += starCol2 * clamp(core2 + rays2, 0.0, 1.15) * starMask * tw2 * 1.12;
          }
        }
        float mDot = dot(d, mDir);
        float moonVis = smoothstep(0.20, 0.80, uNight) * smoothstep(-0.04, 0.14, d.z) * (1.0 - cumulusMask * 0.65);
        if (moonVis > 0.002 && mDot > 0.40) {
          vec3 mRight = cross(mDir, vec3(0.0, 0.0, 1.0));
          mRight = mRight / max(length(mRight), 0.0001);
          vec3 mUp = cross(mRight, mDir);
          vec2 mProj = vec2(dot(d, mRight), dot(d, mUp));
          float outerDisc = 1.0 - smoothstep(0.039, 0.044, length(mProj));
          float innerCut = 1.0 - smoothstep(0.030, 0.035, length(mProj - vec2(0.016, 0.010)));
          float crescent = clamp(outerDisc - innerCut, 0.0, 1.0);
          float wateryHalo = pow(max(mDot, 0.0001), 34.0) * 0.56 + pow(max(mDot, 0.0001), 9.5) * 0.20;
          base += vec3(0.50, 0.66, 0.96) * wateryHalo * moonVis;
          base = mix(base, vec3(1.06, 1.01, 0.90), crescent * 0.96 * moonVis);
        }

        // Sunlit warm cream/apricot cumulus tops, peach-rose midtones, soft airy transparency during evening
        float puffTop = smoothstep(0.24, 0.80, c0 - c1 * 0.20 + d.z * 0.38 + sDot * 0.24);
        float evenSoft = smoothstep(0.68, 0.96, uSunset) * (1.0 - uNight);
        vec3 warmCloudShadow = mix(uCloudShadowColor, vec3(0.95, 0.84, 0.82), evenSoft * 0.62);
        vec3 cloudMid = mix(warmCloudShadow, vec3(0.99, 0.84, 0.78), 0.42 * uSunset * (1.0 - uNight));
        vec3 dayCloud = mix(warmCloudShadow, cloudMid, smoothstep(0.18, 0.55, puffTop));
        dayCloud = mix(dayCloud, mix(uCloudTopColor, vec3(1.02, 0.95, 0.86), evenSoft * 0.45), smoothstep(0.46, 0.88, puffTop));
        vec3 nightCloud = mix(vec3(0.08, 0.13, 0.26), vec3(0.26, 0.36, 0.56), puffTop);
        vec3 cloudCol = mix(dayCloud, nightCloud, smoothstep(0.20, 0.85, uNight));
        float cloudAlpha = mix(mix(0.84, 0.44, evenSoft), 0.50, uNight);
        base = mix(base, cloudCol, cumulusMask * cloudAlpha);
        base = mix(base, mix(cloudCol * 1.06, vec3(1.00, 0.95, 0.88), 0.40 * (1.0 - uNight)), cumulusRim * (0.34 - 0.12 * evenSoft));

        // Soft airy cold-press sky-paper grain
        vec2 skyUv = d.xy / max(0.35, d.z + 0.45);
        vec3 skyPaper = texture2D(uPaper, skyUv * 1.4).rgb;
        float skyTooth = (skyPaper.r - 0.5) * 0.050 + (skyPaper.b - 0.5) * 0.036 + (noise2(skyUv * 26.0) - 0.5) * 0.022;
        base *= 1.0 + skyTooth;

        gl_FragColor = vec4(base, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.name = 'Kesarganj_Watercolor_Sky';
  skyMesh.renderOrder = -100;
  skyMesh.userData.noNormalInk = true;
  return skyMesh;
}

function createPaperPostPipeline(renderer, paperMap = null) {
  const pTex = paperMap || getPaperFallbackTex();
  const hasWebGL2 = Boolean(renderer && renderer.capabilities && renderer.capabilities.isWebGL2);

  const sceneRT = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  if (hasWebGL2) {
    sceneRT.depthTexture = new THREE.DepthTexture(1, 1);
    sceneRT.depthTexture.format = THREE.DepthFormat;
    sceneRT.depthTexture.type = THREE.UnsignedIntType;
  }

  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const compMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tDiffuse: { value: sceneRT.texture },
      tDepth: { value: sceneRT.depthTexture || null },
      tPaper: { value: pTex },
      hasDepth: { value: hasWebGL2 ? 1 : 0 },
      texel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
      resolution: { value: new THREE.Vector2(1280, 720) },
      camNear: { value: 0.065 },
      camFar: { value: 560 },
      uCamForward: { value: new THREE.Vector3(0, -1, 0) },
      uCamRight: { value: new THREE.Vector3(-1, 0, 0) },
      uCamUp: { value: new THREE.Vector3(0, 0, 1) },
      uTanHalfFov: { value: Math.tan(THREE.MathUtils.degToRad(61.9) * 0.5) },
      uAspect: { value: 16 / 9 },
      uSunDir: { value: new THREE.Vector3(0.42, -0.87, 0.26).normalize() },
      uNight: { value: 0.0 },
      uWarmHaze: { value: new THREE.Color(0xffd798) },
      uCoolHaze: { value: new THREE.Color(0xb6cae6) },
      uGradeShadow: { value: new THREE.Color(0x555686) },
      uGradeHighlight: { value: new THREE.Color(0xffdfa8) },
      uSunBeam: { value: 0.34 },
      uVignette: { value: 0.20 },
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse, tDepth, tPaper;
      uniform float hasDepth, camNear, camFar, uTanHalfFov, uAspect, uNight, uSunBeam, uVignette;
      uniform vec2 texel, resolution;
      uniform vec3 uCamForward, uCamRight, uCamUp, uSunDir, uWarmHaze, uCoolHaze, uGradeShadow, uGradeHighlight;
      varying vec2 vUv;

      float linDepth(vec2 uv) {
        float z = texture2D(tDepth, clamp(uv, vec2(0.001), vec2(0.999))).r * 2.0 - 1.0;
        return (2.0 * camNear * camFar) / max(camFar + camNear - z * (camFar - camNear), 0.0001);
      }

      void main() {
        vec3 col = texture2D(tDiffuse, vUv).rgb;
        float dC = hasDepth > 0.5 ? linDepth(vUv) : 80.0;
        float isSky = smoothstep(camFar * 0.80, camFar * 0.94, dC);

        // 1. Balanced warm sepia/indigo watercolor edge-pooling across roofs, windows, trunks, grass & characters
        vec3 cN = texture2D(tDiffuse, clamp(vUv + vec2(0.0, texel.y), vec2(0.0), vec2(1.0))).rgb;
        vec3 cS = texture2D(tDiffuse, clamp(vUv - vec2(0.0, texel.y), vec2(0.0), vec2(1.0))).rgb;
        vec3 cE = texture2D(tDiffuse, clamp(vUv + vec2(texel.x, 0.0), vec2(0.0), vec2(1.0))).rgb;
        vec3 cW = texture2D(tDiffuse, clamp(vUv - vec2(texel.x, 0.0), vec2(0.0), vec2(1.0))).rgb;
        float lumaGrad = length(cN - cS) + length(cE - cW);
        float backrun = smoothstep(0.11, 0.46, lumaGrad) * (1.0 - isSky * 0.72);
        col = mix(col, col * vec3(0.68, 0.56, 0.68), backrun * 0.25 * (1.0 - uNight * 0.35));

        if (hasDepth > 0.5 && isSky < 0.95 && dC < 84.0) {
          float dR = linDepth(vUv + vec2(texel.x, 0.0));
          float dL = linDepth(vUv - vec2(texel.x, 0.0));
          float dU = linDepth(vUv + vec2(0.0, texel.y));
          float dD = linDepth(vUv - vec2(0.0, texel.y));
          float dGrad = abs(dR - dL) + abs(dU - dD);
          float distFade = 1.0 - smoothstep(20.0, 82.0, dC);
          float sepiaEdge = smoothstep(0.75, 2.40, dGrad / max(dC * 0.068, 0.068)) * 0.24 * distFade * (1.0 - isSky);
          col = mix(col, col * vec3(0.35, 0.24, 0.29), sepiaEdge * (1.0 - uNight * 0.40));
        }

        // 2. Analytical atmospheric haze + soft sunlit atmospheric scattering (suppressed cleanly at Night)
        vec2 ndc = vUv * 2.0 - 1.0;
        vec3 rayUnnorm = uCamForward + uCamRight * (ndc.x * uTanHalfFov * uAspect) + uCamUp * (ndc.y * uTanHalfFov);
        vec3 worldDir = rayUnnorm / max(length(rayUnnorm), 0.0001);
        vec3 sDir = uSunDir / max(length(uSunDir), 0.0001);
        float mie = pow(max(dot(worldDir, sDir), 0.0001), 3.2);

        if (hasDepth > 0.5 && isSky < 0.99) {
          float distHaze = (1.0 - exp(-max(0.0, dC - 22.0) * 0.0044)) * mix(0.58, 0.44, uNight) * (1.0 - isSky);
          vec3 hazeCol = mix(uCoolHaze, uWarmHaze, clamp(mie * (0.88 - 0.55 * uNight) + 0.16 * (1.0 - uNight), 0.0, 1.0));
          col = mix(col, hazeCol, clamp(distHaze, 0.0, 0.65));
        }

        float sunBeam = pow(max(dot(worldDir, sDir), 0.0001), 6.0) * uSunBeam * (1.0 - uNight * 0.92);
        col += uWarmHaze * sunBeam * mix(0.28, 0.14, isSky);

        // Airy watercolor-on-white-paper midtone lift (disabled at Night so Prussian shadows stay deep)
        col += (1.0 - col) * col * (0.15 * (1.0 - isSky * 0.68) * (1.0 - uNight * 0.88));

        // 3. Filmic highlight roll-off + TOD Split-Tone Shadow/Highlight Grading
        vec3 rolled = (col * (1.0 + col * 0.14)) / (1.0 + col * 0.88);
        col = mix(col, rolled, 0.45);

        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float shWeight = smoothstep(0.52, 0.04, luma);
        float hiWeight = smoothstep(0.40, 0.92, luma);
        vec3 shNorm = uGradeShadow / max(dot(uGradeShadow, vec3(0.3333)), 0.001);
        vec3 hiNorm = uGradeHighlight / max(dot(uGradeHighlight, vec3(0.3333)), 0.001);
        // Preserve and enrich warm lantern glow at night in highlights
        float warmGlow = clamp((col.r - col.b) * 1.45, 0.0, 1.0) * uNight;
        col *= mix(vec3(1.0), shNorm, shWeight * mix(0.32, 0.40, uNight) * (1.0 - warmGlow));
        col *= mix(vec3(1.0), hiNorm, hiWeight * mix(0.28, 0.14, uNight) * (1.0 - warmGlow * 0.88));
        col += vec3(0.055, 0.024, 0.002) * warmGlow * (0.35 + 0.65 * hiWeight);

        // 4. Visibly woven 300gsm Arches cold-press tooth + TOD-faithful paper tint & delicate vignette
        vec3 paper = texture2D(tPaper, (vUv * resolution) / 340.0).rgb;
        float surfaceMask = (1.0 - isSky * 0.40) * (0.52 + 0.48 * smoothstep(0.04, 0.30, luma));
        float tooth = (paper.r - 0.5) * 0.17 + (paper.g - 0.5) * 0.10 + (paper.b - 0.5) * 0.21;
        col *= 1.0 + tooth * surfaceMask;
        vec3 dayPaperTint = mix(vec3(0.99, 1.00, 1.01), clamp(hiNorm, vec3(0.88), vec3(1.12)), 0.45);
        col *= mix(vec3(1.0), mix(dayPaperTint, vec3(0.94, 0.97, 1.05), uNight), 0.46);

        vec2 vc = vUv - 0.5;
        float vig = smoothstep(0.22, 0.72, dot(vc, vc) * 1.9) * uVignette;
        col *= mix(vec3(1.0), mix(vec3(0.78, 0.72, 0.76), vec3(0.58, 0.64, 0.82), uNight), vig);

        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        #include <colorspace_fragment>
      }
    `,
  });

  const compScene = new THREE.Scene();
  compScene.add(new THREE.Mesh(quadGeo, compMat));

  const sizeVec = new THREE.Vector2(1280, 720);
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();

  function setColorUniform(u, val) {
    if (!u || val == null) return;
    if (typeof val === 'number') u.setHex(val);
    else if (val.isColor) u.copy(val);
    else if (Array.isArray(val) && val.length >= 3) u.setRGB(val[0], val[1], val[2]);
  }

  function render(scene, camera, time = 0, sunDir = null, gradeOpts = null) {
    if (renderer && typeof renderer.getDrawingBufferSize === 'function') {
      renderer.getDrawingBufferSize(sizeVec);
    } else if (renderer && renderer.domElement) {
      sizeVec.set(renderer.domElement.width || 1280, renderer.domElement.height || 720);
    }
    const w = Math.max(1, Math.round(sizeVec.x));
    const h = Math.max(1, Math.round(sizeVec.y));
    if (sceneRT.width !== w || sceneRT.height !== h) {
      sceneRT.setSize(w, h);
    }

    const cu = compMat.uniforms;
    cu.texel.value.set(1 / w, 1 / h);
    cu.resolution.value.set(w, h);
    cu.camNear.value = camera.near || 0.065;
    cu.camFar.value = camera.far || 560;
    cu.uTanHalfFov.value = Math.tan(THREE.MathUtils.degToRad(camera.fov || 61.9) * 0.5);
    cu.uAspect.value = camera.aspect || w / h;

    camera.updateMatrixWorld();
    fwd.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
    right.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
    up.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();
    cu.uCamForward.value.copy(fwd);
    cu.uCamRight.value.copy(right);
    cu.uCamUp.value.copy(up);

    if (sunDir) {
      if (Array.isArray(sunDir)) cu.uSunDir.value.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
      else cu.uSunDir.value.copy(sunDir).normalize();
    }

    if (gradeOpts && typeof gradeOpts === 'object') {
      if (Number.isFinite(gradeOpts.night)) cu.uNight.value = Math.max(0, Math.min(1, gradeOpts.night));
      if (Number.isFinite(gradeOpts.sunBeam)) cu.uSunBeam.value = gradeOpts.sunBeam;
      if (Number.isFinite(gradeOpts.vignette)) cu.uVignette.value = gradeOpts.vignette;
      setColorUniform(cu.uWarmHaze.value, gradeOpts.warmHaze);
      setColorUniform(cu.uCoolHaze.value, gradeOpts.coolHaze);
      setColorUniform(cu.uGradeShadow.value, gradeOpts.gradeShadow);
      setColorUniform(cu.uGradeHighlight.value, gradeOpts.gradeHighlight);
    }

    renderer.setRenderTarget(sceneRT);
    renderer.clear();
    renderer.render(scene, camera);

    cu.tDiffuse.value = sceneRT.texture;
    cu.tDepth.value = sceneRT.depthTexture || null;
    renderer.setRenderTarget(null);
    renderer.render(compScene, postCam);
  }

  function dispose() {
    sceneRT.dispose();
    quadGeo.dispose();
    compMat.dispose();
  }

  return {
    sceneRT,
    compMat,
    render,
    dispose,
  };
}
