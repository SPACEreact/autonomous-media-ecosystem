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
  if (!useWorldWash && opts.washMap) {
    matParams.map = opts.washMap;
  } else if (opts.map) {
    matParams.map = opts.map;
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
  const uvRectAttr = opts.uvRectAttr ? (typeof opts.uvRectAttr === 'string' ? opts.uvRectAttr : 'aUvRect') : null;
  const hasEdgeMap = Boolean(opts.edgeMap && (role === 'road' || role === 'ground'));
  const hasSecondWash = Boolean(opts.secondWashMap);
  const worldScale =
    Number.isFinite(opts.worldScale) ? opts.worldScale
      : role === 'road' || role === 'ground' ? 0.22
      : role === 'roof' ? 0.48
      : role === 'bark' ? 0.55
      : role === 'stone' ? 0.42
      : 0.34;
  const isFlatRole = role === 'road' || role === 'ground' || role === 'roof';
  const hasWind = Boolean(opts.wind && typeof injectGlobalWind === 'function');

  const cacheTag = [
    'kp-wc',
    role,
    useWorldWash ? 'w' : 'u',
    hasEdgeMap ? 'e' : '0',
    hasSecondWash ? 'm' : '0',
    hasDeckleRim ? 'r' : '0',
    uvRectAttr ? 'a' : '0',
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

    if (hasWind) {
      injectGlobalWind(shader, {
        ...(opts.windOpts || {}),
        controller: opts.wind,
      });
    }

    const vertAttrDecl = uvRectAttr ? `attribute vec4 ${uvRectAttr};\n` : '';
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
      }`
    );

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
      uniform float uWpTime;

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
              vec3 wpSkyWash = mix(vec3(0.54, 0.72, 0.90), vec3(0.95, 0.87, 0.72), 0.30 + 0.28 * wpRipple);
              vec3 wpPuddleCol = mix(wpMixed, wpSkyWash, 0.58);
              wpMixed = mix(wpMixed, wpPuddleCol, wpPuddle * 0.78);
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
            ${role === 'bark' ? `
              // Lift bark toward warm cinnamon-sepia watercolor wood instead of dark charcoal
              diffuseColor.rgb = mix(diffuseColor.rgb, max(diffuseColor.rgb, vec3(0.28, 0.19, 0.13)), 0.52) * wpWash * vec3(1.12, 0.98, 0.86) * ${boost.toFixed(2)};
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
          vec3 wpPigmentShift = mix(vec3(0.68, 0.88, 0.84), vec3(1.24, 1.20, 0.74), wpBlotch);
          diffuseColor.rgb *= wpPigmentShift * (0.92 + 0.16 * wpRing);
        }`
      );
    } else if (isCharacterRole) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          // Warm sunlit watercolor figurine base & gentle saturation preservation (never grey)
          vec3 wpChM = texture2D(uWpPaperMap, wpWorldPos.xy * 0.85 + wpWorldPos.z * 0.65).rgb;
          vec3 wpChCol = mix(diffuseColor.rgb, max(diffuseColor.rgb, vec3(0.24, 0.19, 0.16)), 0.18);
          float wpChL = dot(wpChCol, vec3(0.299, 0.587, 0.114));
          wpChCol = mix(vec3(wpChL), wpChCol, 1.12);
          diffuseColor.rgb = wpChCol * (0.95 + 0.12 * wpChM.r);
        }`
      );
    }

    // True Watercolor Lighting: warm cream cotton lift, terminator pigment bloom, cool ultramarine shadow wash & deckle rim
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      {
        vec3 wpN = wpWorldNormal / max(length(wpWorldNormal), 0.0001);
        if (!gl_FrontFacing) wpN = -wpN;
        vec3 wpV = (cameraPosition - wpWorldPos);
        wpV = wpV / max(length(wpV), 0.0001);
        vec3 wpS = uWpSunDir / max(length(uWpSunDir), 0.0001);
        float wpNdotL = dot(wpN, wpS);
        float wpNdotV = clamp(dot(wpN, wpV), 0.0, 1.0);

        // Single 300gsm cold-press paper tap (cotton dimples + felt fibers + emboss)
        vec3 wpPaper = texture2D(uWpPaperMap, wpWorldPos.xy * 0.36 + wpWorldPos.z * 0.24).rgb;
        float wpTooth = (wpPaper.r - 0.5) * 0.18 + (wpPaper.g - 0.5) * 0.10 + (wpPaper.b - 0.5) * 0.12;

        float wpDirLum = dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114));
        float wpSunLit = smoothstep(0.10, 0.84, wpNdotL) * smoothstep(0.02, 0.38, wpDirLum);

        // Sunlit warm cream 300gsm paper lift (+28% airy white-paper glow through wash)
        reflectedLight.directDiffuse = mix(
          reflectedLight.directDiffuse,
          reflectedLight.directDiffuse * vec3(1.14, 1.08, 0.95) + diffuseColor.rgb * vec3(0.26, 0.22, 0.14),
          wpSunLit * 0.52
        );

        // Light-to-shadow terminator pigment bloom (watercolor drying ring warmth)
        float wpTermDist = (wpNdotL - 0.12) * 5.0;
        float wpTermBand = exp(-(wpTermDist * wpTermDist)) * smoothstep(0.02, 0.28, wpDirLum);
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.26, 0.15, 0.06) * wpTermBand;

        // Airy translucent cool periwinkle-lavender shadow wash (never dark brown or black)
        float wpShMask = 1.0 - smoothstep(-0.18, 0.48, wpNdotL);
        vec3 wpPaperFloor = diffuseColor.rgb * vec3(0.26, 0.29, 0.40);
        reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, wpPaperFloor);
        reflectedLight.indirectDiffuse = mix(
          reflectedLight.indirectDiffuse,
          reflectedLight.indirectDiffuse * vec3(0.92, 1.00, 1.24) + diffuseColor.rgb * vec3(0.14, 0.17, 0.28),
          wpShMask * 0.56
        );

        ${isCanopyRole ? `
          // Canopy watercolor wash: sunlit translucent chartreuse/cream upper wash + cool teal-indigo shadow wash + soft pooling
          float wpCrownLift = smoothstep(-0.10, 0.72, wpN.z * 0.55 + wpNdotL * 0.45);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.32, 0.36, 0.10) * wpCrownLift;
          reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, diffuseColor.rgb * vec3(0.30, 0.44, 0.48));
          reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, reflectedLight.indirectDiffuse * vec3(0.84, 0.96, 1.22), (1.0 - wpCrownLift) * 0.45);
          float wpWetEdge = pow(max(1.0 - wpNdotV, 0.0001), 2.4);
          vec3 wpEdgePool = mix(vec3(0.82, 0.88, 0.84), vec3(1.00, 0.98, 0.84), wpCrownLift);
          reflectedLight.directDiffuse *= mix(vec3(1.0), wpEdgePool, wpWetEdge * 0.30);
          reflectedLight.indirectDiffuse *= mix(vec3(1.0), wpEdgePool, wpWetEdge * 0.30);
        ` : ''}

        ${isBarkRole ? `
          // Warm sunlit golden-ochre bark highlight + readable sepia-periwinkle shade (never charcoal black)
          float wpBarkLit = smoothstep(-0.12, 0.72, wpNdotL);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.32, 0.22, 0.11) * wpBarkLit;
          reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, diffuseColor.rgb * vec3(0.42, 0.36, 0.44));
        ` : ''}

        ${isCharacterRole ? `
          // Warm sunlit watercolor figurine wash: sunny cream highlights, warm lavender-rose shadow, gentle sepia contour
          float wpCharWrap = clamp(wpNdotL * 0.5 + 0.5, 0.0, 1.0);
          vec3 wpCharShadow = diffuseColor.rgb * vec3(0.46, 0.41, 0.48);
          reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, wpCharShadow);
          reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, diffuseColor.rgb * vec3(1.08, 1.00, 0.88) * wpCharWrap, 0.44);
          float wpCharTop = smoothstep(0.20, 0.78, wpN.z) * smoothstep(0.20, 0.76, wpCharWrap);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.22, 0.18, 0.12) * wpCharTop;
          float wpCharEdge = pow(max(1.0 - wpNdotV, 0.0001), 2.3);
          reflectedLight.directDiffuse *= mix(vec3(1.0), vec3(0.84, 0.74, 0.78), wpCharEdge * 0.28);
          reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(0.84, 0.74, 0.78), wpCharEdge * 0.28);
        ` : ''}

        float wpPaperMod = 1.0 + wpTooth * (0.68 + 0.32 * wpShMask);
        reflectedLight.directDiffuse *= wpPaperMod;
        reflectedLight.indirectDiffuse *= wpPaperMod;

        ${hasDeckleRim ? `
          float wpRim = pow(max(1.0 - wpNdotV, 0.0001), 3.2) * smoothstep(-0.15, 0.65, wpNdotL * 0.5 + 0.5);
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

  const skyGeo = new THREE.SphereGeometry(480, 28, 16);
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
      uniform sampler2D uPaper;
      uniform float uTime;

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

        // Wet-on-wet horizontal watercolor wash bands across Z-up sky
        float washNoise = noise2(vec2(atan(d.y, d.x) * 2.2, d.z * 9.0));
        float bandWave = 0.5 + 0.5 * sin(d.z * 24.0 + washNoise * 4.2);
        float zUp = smoothstep(-0.04, 0.72, d.z);
        vec3 base = mix(uHorizonColor, uMidColor, pow(max(smoothstep(-0.02, 0.34, d.z), 0.0001), 0.85));
        base = mix(base, uTopColor, pow(max(zUp, 0.0001), 1.15));
        base *= mix(vec3(0.97, 0.96, 1.02), vec3(1.04, 1.00, 0.94), bandWave);

        // Glowing Naples-yellow watercolor wash behind upper-left watchtower sun
        float sDot = max(dot(d, s), 0.0);
        float sunBloom = pow(max(sDot, 0.0001), 4.2) * 0.62 + pow(max(sDot, 0.0001), 22.0) * 0.42;
        float sunDisc = smoothstep(0.9960, 0.9985, sDot);
        base = mix(base, uSunGlowColor, clamp(sunBloom * smoothstep(-0.08, 0.14, d.z), 0.0, 0.86));
        base = mix(base, vec3(1.02, 0.96, 0.84), sunDisc * 0.78);

        // Warm cream-paper cloud blooms with delicate lavender wet-edge backruns
        vec2 dome = d.xy / max(0.18, d.z + 0.22) + vec2(uTime * 0.005, uTime * 0.0025);
        float c0 = noise2(dome * 1.05 + vec2(1.7, -0.9));
        float c1 = noise2(dome * 2.25 + vec2(-2.4, 1.6));
        float cloudVal = c0 * 0.66 + c1 * 0.34;
        float cloudMask = smoothstep(0.45, 0.72, cloudVal) * smoothstep(0.02, 0.18, d.z) * (1.0 - smoothstep(0.52, 0.92, d.z));
        float cloudRim = smoothstep(0.42, 0.52, cloudVal) * (1.0 - smoothstep(0.52, 0.64, cloudVal)) * smoothstep(0.02, 0.18, d.z);
        float cloudLight = smoothstep(0.32, 0.80, c0 - c1 * 0.18 + sDot * 0.25);
        vec3 cloudShade = mix(vec3(0.80, 0.74, 0.88), vec3(1.00, 0.94, 0.85), cloudLight);
        base = mix(base, cloudShade, cloudMask * 0.76);
        base = mix(base, base * vec3(0.88, 0.82, 0.92), cloudRim * 0.34);

        // Subtle cold-press sky-paper grain
        vec2 skyUv = d.xy / max(0.35, d.z + 0.45);
        vec3 skyPaper = texture2D(uPaper, skyUv * 1.4).rgb;
        float skyTooth = (skyPaper.r - 0.5) * 0.08 + (skyPaper.b - 0.5) * 0.06 + (noise2(skyUv * 26.0) - 0.5) * 0.035;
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
      uWarmHaze: { value: new THREE.Color(0xffd798) },
      uCoolHaze: { value: new THREE.Color(0xb6cae6) },
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse, tDepth, tPaper;
      uniform float hasDepth, camNear, camFar, uTanHalfFov, uAspect;
      uniform vec2 texel, resolution;
      uniform vec3 uCamForward, uCamRight, uCamUp, uSunDir, uWarmHaze, uCoolHaze;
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
        col = mix(col, col * vec3(0.68, 0.56, 0.68), backrun * 0.27);

        if (hasDepth > 0.5 && isSky < 0.95 && dC < 84.0) {
          float dR = linDepth(vUv + vec2(texel.x, 0.0));
          float dL = linDepth(vUv - vec2(texel.x, 0.0));
          float dU = linDepth(vUv + vec2(0.0, texel.y));
          float dD = linDepth(vUv - vec2(0.0, texel.y));
          float dGrad = abs(dR - dL) + abs(dU - dD);
          float distFade = 1.0 - smoothstep(20.0, 82.0, dC);
          float sepiaEdge = smoothstep(0.75, 2.40, dGrad / max(dC * 0.068, 0.068)) * 0.26 * distFade * (1.0 - isSky);
          col = mix(col, col * vec3(0.35, 0.24, 0.29), sepiaEdge);
        }

        // 2. Fast analytical sunlit golden paper haze (no raymarching)
        if (hasDepth > 0.5 && isSky < 0.99) {
          vec2 ndc = vUv * 2.0 - 1.0;
          vec3 rayUnnorm = uCamForward + uCamRight * (ndc.x * uTanHalfFov * uAspect) + uCamUp * (ndc.y * uTanHalfFov);
          vec3 worldDir = rayUnnorm / max(length(rayUnnorm), 0.0001);
          vec3 sDir = uSunDir / max(length(uSunDir), 0.0001);
          float mie = pow(max(dot(worldDir, sDir), 0.0001), 3.2);
          float distHaze = (1.0 - exp(-max(0.0, dC - 22.0) * 0.0044)) * 0.60 * (1.0 - isSky);
          vec3 hazeCol = mix(uCoolHaze, uWarmHaze, clamp(mie * 0.88 + 0.18, 0.0, 1.0));
          col = mix(col, hazeCol, clamp(distHaze, 0.0, 0.65));
        }

        // Airy watercolor-on-white-paper midtone & shadow lift
        col += (1.0 - col) * col * (0.16 * (1.0 - isSky * 0.68));

        // 3. Visibly woven 300gsm Arches cold-press cotton-rag tooth + micro-emboss across whole painting
        vec3 paper = texture2D(tPaper, (vUv * resolution) / 340.0).rgb;
        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float surfaceMask = (1.0 - isSky * 0.40) * (0.54 + 0.46 * smoothstep(0.04, 0.30, luma));
        float tooth = (paper.r - 0.5) * 0.18 + (paper.g - 0.5) * 0.11 + (paper.b - 0.5) * 0.22;
        col *= 1.0 + tooth * surfaceMask;
        // Warm 300gsm Arches cotton-rag paper tint
        col *= mix(vec3(1.0), vec3(1.02, 0.99, 0.93), 0.52);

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

  function render(scene, camera, time = 0, sunDir = null) {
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
