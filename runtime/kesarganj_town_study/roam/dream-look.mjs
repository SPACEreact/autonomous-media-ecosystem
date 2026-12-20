// Kesarganj "Dream Diorama" look: one colour sheet for every light, fog, sky, water and material,
// painterly half-Lambert + rim shading, world-space height mist, palette water with foam and glints,
// light spill (glow points + 2 travelling PointLights), a GPU weather box, diorama/explore cameras and
// ONE post pass (tilt-shift + halation + ACES + paper grain + vignette). Mobile budget: no extra
// geometry passes, every effect is either a shader chunk or a single draw call.

// ---------------------------------------------------------------------------------------------
// 1. Palette sheet (the only place colours are authored). Rules enforced from these values:
//    60-30-10 saturation per role, hue-shifted shadows (never black), 15-20% horizon "glue" in the
//    ambient and shadow tints, value order sky/fog > ground/walls > foreground accents.
const PALETTES = {
  golden: {
    label: 'Silk Cotton Spring',
    glue: '#E8D9C4',            // warm peach-apricot horizon + fog
    skyTop: '#4D83B3', skyMid: '#A5C6D1', sunGlow: '#FFE4B7', cloudTop: '#FFF1DB', cloudShadow: '#A5AEC8',
    shadow: '#51566B',          // cool slate-violet shadow / hemisphere ground tint (Style Pillar 2)
    foliageLit: '#9DB47A', foliageShadow: '#355A56',
    plaster: '#F0DECC',
    waterShallow: '#73B5A9', waterDeep: '#305E6D',
    accents: ['#C45F49', '#FFD88B'],   // roofs, glow
    sun: '#FFE0AE', sunIntensity: 2.55, hemiIntensity: 0.95, bounce: '#9AB2DF', bounceIntensity: 0.42,
    litTint: '#FFF0D2', rim: '#FFD9A0', fogDensity: 0.0046, night: 0.0, glow: 0.35, gradeMul: 1.0,
    exposure: 1.02,
  },
  twilight: {
    label: 'Lantern Hour',
    glue: '#727798',
    skyTop: '#3E4670', skyMid: '#8C86AC', sunGlow: '#F2A877', cloudTop: '#A69EC4', cloudShadow: '#454A74',
    shadow: '#35385A',
    foliageLit: '#5B7A5E', foliageShadow: '#2F4554',
    plaster: '#9BA8B4',
    waterShallow: '#5A798B', waterDeep: '#2E4261',
    accents: ['#FFAE42', '#FF6F3C'],   // windows, lamps
    sun: '#FFB27E', sunIntensity: 1.1, hemiIntensity: 0.95, bounce: '#7C86B8', bounceIntensity: 0.55,
    litTint: '#FFD2B0', rim: '#FFB27A', fogDensity: 0.0082, night: 0.42, glow: 1.0, gradeMul: 3.2,
    exposure: 1.08,
  },
};
const GLUE = 0.18;   // share of the horizon colour mixed into ambient and shadow tints

// role -> [saturation, palette tint key, tint amount]. 60% dominant (low sat), 30% secondary, 10% accents.
const ROLE_GRADE = {
  // (tint amounts stay small: the hue is nudged toward the sheet, value and earth colour are kept)
  ground: [0.84, 'foliageLit', 0.12], ridge: [0.72, 'glue', 0.28], road: [0.86, 'plaster', 0.04],
  plaster: [0.78, 'plaster', 0.20], stone: [0.76, 'plaster', 0.12],
  canopy: [0.95, 'foliageLit', 0.12], botanical: [1.0, 'foliageLit', 0.06], bark: [0.88, 'shadow', 0.06],
  water: [1.0, 'waterShallow', 0.0], roof: [1.0, 'accent0', 0.18],
  prop: [0.92, 'plaster', 0.0], character: [1.0, 'plaster', 0.0], other: [0.92, 'plaster', 0.0],
};

const DREAM_DEFAULTS = {
  on: true, palette: 'golden', camera: 'diorama', weather: 'clear', cutaway: 'off',
  blur: 0.34, focus: 0.50, mist: 2.6, rim: 0.36, grain: 0.014,
};

function createDreamLook(renderer, scene, camera, refs) {
  const C = (h) => new THREE.Color(h);
  const qs = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
  const isAbyss = qs.get('look') !== 'classic' && typeof createAbyssLook === 'function';
  let abyss = null;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('kg-dream-v3') || '{}') || {}; } catch { saved = {}; }
  const S = Object.assign({}, DREAM_DEFAULTS, saved);
  if (qs.get('dream') === '0') S.on = false;
  for (const k of ['palette', 'camera', 'weather']) if (qs.get(k)) S[k] = qs.get(k);
  if (!PALETTES[S.palette]) S.palette = 'golden';
  const save = () => { try { localStorage.setItem('kg-dream-v3', JSON.stringify(S)); } catch { /* private mode */ } };

  // Shared uniforms: every patched material points at these objects, so a palette switch is one write.
  const fallbackRiverTex = new THREE.DataTexture(new Uint8Array([160, 160, 160, 255]), 1, 1, THREE.RGBAFormat);
  fallbackRiverTex.needsUpdate = true;
  const U = {
    uDrSun: { value: new THREE.Vector3(0, -0.8, 0.5).normalize() },
    uDrShadowCol: { value: C('#555686') }, uDrLitCol: { value: C('#FFF0D2') },
    uDrPaint: { value: 0.32 }, uDrFloor: { value: 0.24 }, uDrLightGain: { value: 1.0 },
    uDrRim: { value: S.rim }, uDrRimCol: { value: C('#FFD9A0') },
    uDrFolLit: { value: C('#D4B656') }, uDrFolShadow: { value: C('#495A7A') },
    uDrMistBase: { value: 0.18 }, uDrMistH: { value: S.mist }, uDrMistAmt: { value: 0.55 }, uDrMistK: { value: 1 }, uDrMistCol: { value: C('#F6C89F') },
    uDrWaterShallow: { value: C('#58A2AD') }, uDrWaterDeep: { value: C('#244D69') }, uDrGlue: { value: C('#F6C89F') },
    uDrSkyTop: { value: C('#437CC4') },
    uDrRiverDepth: { value: fallbackRiverTex },
    uDrTime: refs.timeUniform || { value: 0 }, uDrOn: { value: S.on ? 1 : 0 },
    uDrFocusP: { value: new THREE.Vector3() }, uDrCut: { value: 0 }, uDrNearClear: { value: 0 },
  };
  const roleU = {};
  for (const r in ROLE_GRADE) roleU[r] = { sat: { value: 1 }, tint: { value: C('#ffffff') }, amt: { value: 0 } };

  // -------------------------------------------------------------------------------------------
  // 3. Material patch: half-Lambert ramp shadow->lit, cool hue-shifted floor (no crushed blacks),
  //    Fresnel rim, canopy crown/underside blend, role saturation + palette hue, height mist.
  const patched = new WeakSet();
  function roleOf(mat) {
    const key = typeof mat.customProgramCacheKey === 'function' ? String(mat.customProgramCacheKey.call(mat)) : '';
    const m = key.match(/^kp-wc-([a-z_]+)/);
    if (m) return m[1] === 'river' ? 'water' : m[1];
    if (mat.userData?.kgRole) return mat.userData.kgRole;
    return mat.isMeshStandardMaterial || mat.skinning ? 'character' : 'other';
  }
  function patch(mat) {
    if (!mat || patched.has(mat) || mat.isShaderMaterial || mat.isRawShaderMaterial || mat.isPointsMaterial || mat.isSpriteMaterial || mat.isLineBasicMaterial) return;
    const lit = mat.isMeshLambertMaterial || mat.isMeshStandardMaterial || mat.isMeshPhongMaterial || mat.isMeshToonMaterial;
    const basic = mat.isMeshBasicMaterial && !mat.transparent && mat.blending === THREE.NormalBlending;
    if (!lit && !basic) return;
    patched.add(mat);
    const role = lit ? roleOf(mat) : 'accent';
    const ru = roleU[role] || roleU.other;
    const foliage = role === 'canopy' || role === 'botanical';
    const water = role === 'water';
    const isTerrainRole = role === 'ground' || role === 'road' || role === 'stone';
    if (water) {
      mat.transparent = true;
      mat.depthWrite = false;
      mat.side = THREE.DoubleSide;
      // ground mesh floors at Z~0.1817 vs waterline 0.18: bias the river toward the camera so
      // coplanar ground slivers stop z-fighting through it as white specks (no MSAA needed)
      mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -8;
    }
    const prevCompile = mat.onBeforeCompile;
    const prevKey = mat.customProgramCacheKey;
    mat.onBeforeCompile = (shader, r) => {
      if (prevCompile) prevCompile.call(mat, shader, r);
      Object.assign(shader.uniforms, U, { uDrSat: ru.sat, uDrTint: ru.tint, uDrTintAmt: ru.amt });
      shader.vertexShader = 'varying vec3 drW;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 drP = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            drP = instanceMatrix * drP;
          #endif
          drW = (modelMatrix * drP).xyz; }`);
      let fs = (lit ? '#define DR_LIT\n' : '') + (foliage ? '#define DR_FOLIAGE\n' : '') + (water ? '#define DR_WATER\n' : '') + (isTerrainRole ? '#define DR_TERRAIN\n' : '') + `varying vec3 drW;
        uniform sampler2D uDrRiverDepth;
        uniform vec3 uDrSun, uDrShadowCol, uDrLitCol, uDrRimCol, uDrFolLit, uDrFolShadow, uDrMistCol, uDrTint, uDrGlue, uDrWaterShallow, uDrWaterDeep, uDrSkyTop;
        uniform float uDrPaint, uDrFloor, uDrLightGain, uDrRim, uDrMistBase, uDrMistH, uDrMistAmt, uDrMistK, uDrSat, uDrTintAmt, uDrTime, uDrOn, uDrCut, uDrNearClear;
        uniform vec3 uDrFocusP;
        float drWaterAlpha = 0.88;
        float drFresnel = 0.0;
        float drGlint = 0.0;
        vec3 drSkyRefl = vec3(0.0);
        float drHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float drNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(drHash(i), drHash(i + vec2(1, 0)), f.x), mix(drHash(i + vec2(0, 1)), drHash(i + vec2(1, 1)), f.x), f.y); }
      ` + shader.fragmentShader;
      if (lit) fs = fs.replace('#include <aomap_fragment>', `#include <aomap_fragment>
        if (uDrOn > 0.5) {
          vec3 drN = normalize(normal);
          vec3 drL = normalize((viewMatrix * vec4(uDrSun, 0.0)).xyz);
          vec3 drV = normalize(vViewPosition);
          float drDirLum = dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114));
          float drLitVis = smoothstep(0.015, 0.22, drDirLum);               // gate painted sun lift by real shadowMap
          float drT = smoothstep(0.0, 1.0, dot(drN, drL) * 0.5 + 0.5);          // half-Lambert, smoothed
          vec3 drBase = diffuseColor.rgb;
          vec3 drRamp = mix(uDrShadowCol, uDrLitCol, drT);                      // cool shadow -> warm light
          reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, drBase * uDrLitCol * drT * uDrLightGain, uDrPaint * drLitVis);
          reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, drBase * drRamp * (0.50 + 0.25 * drT) * uDrLightGain, uDrPaint * 0.72);
          reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, mix(drBase, max(drBase, vec3(0.26)), 0.35) * uDrShadowCol * uDrFloor + uDrShadowCol * 0.045);
          #ifdef DR_TERRAIN
            // Wet shoreline darkening along river edge (Z = 0.18) with organic wave breakup
            float drWetNoise = (drNoise(drW.xy * 1.35) - 0.5) * 0.16;
            float drWet = (1.0 - smoothstep(0.14, 0.72, drW.z + drWetNoise)) * smoothstep(63.0, 68.5, drW.x) * smoothstep(-1.5, 0.05, drW.z);
            reflectedLight.directDiffuse *= mix(1.0, 0.56, drWet);
            reflectedLight.indirectDiffuse *= mix(1.0, 0.64, drWet);
            // Submerged riverbed: cap bright paper grit/seam specks so they cannot alias through the water
            float drSub = smoothstep(0.24, -0.04, drW.z) * smoothstep(65.5, 68.5, drW.x);
            vec3 drBedCap = uDrWaterShallow * 0.30 + uDrShadowCol * 0.08;
            reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, min(reflectedLight.directDiffuse * 0.55, drBedCap), drSub);
            reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, min(reflectedLight.indirectDiffuse, drBedCap * 0.8), drSub);
            // Caustics: the wavy surface focuses sunlight into a drifting net of bright lines on the ghat
            // steps and the shallow bed. Two scrolling ridged-noise layers, min-combined, sampled where the
            // sun ray through this point crossed the waterline; strongest in shallows, gone in the deep.
            {
              float drUw = 0.18 - drW.z;
              if (drUw > 0.0 && drSub > 0.0) {
                vec3 drS = normalize(uDrSun);
                vec2 drCp = drW.xy + drS.xy / max(drS.z, 0.2) * drUw;
                vec2 drQ1 = drCp * 1.45 + vec2(uDrTime * 0.21, uDrTime * 0.12);
                vec2 drQ2 = drCp * 1.85 - vec2(uDrTime * 0.16, -uDrTime * 0.18) + 11.3;
                float drN1 = (drNoise(drQ1) + 0.5 * drNoise(drQ1 * 2.07 + 3.1)) / 1.5;
                float drN2 = (drNoise(drQ2) + 0.5 * drNoise(drQ2 * 2.11 + 7.7)) / 1.5;
                float drC = min(pow(1.0 - abs(drN1 * 2.0 - 1.0), 6.0), pow(1.0 - abs(drN2 * 2.0 - 1.0), 6.0));
                float drCm = smoothstep(0.0, 0.04, drUw) * exp(-drUw * 1.7) * drSub * (1.0 - smoothstep(14.0, 38.0, length(cameraPosition - drW)));
                reflectedLight.directDiffuse += mix(uDrLitCol, uDrWaterShallow * 1.6, 0.25) * drC * drCm * 1.35 * uDrLightGain * (0.2 + 0.8 * drLitVis);
              }
            }
          #endif
          #ifdef DR_FOLIAGE
            vec3 drWN = normalize((vec4(drN, 0.0) * viewMatrix).xyz);           // world normal (z up)
            float drCrown = smoothstep(-0.35, 0.85, drWN.z * 0.7 + (drT - 0.5) * 0.6);
            vec3 drCan = mix(uDrFolShadow, uDrFolLit, drCrown);
            vec3 drCanN = drCan / max(dot(drCan, vec3(0.333)), 0.05);
            reflectedLight.directDiffuse *= mix(vec3(1.0), drCanN, 0.45);
            reflectedLight.indirectDiffuse *= mix(vec3(1.0), drCanN, 0.55);
          #endif
          #ifdef DR_WATER
            reflectedLight.directDiffuse *= (1.0 - drFresnel * 0.34);
            reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * (1.0 - drFresnel * 0.34) + drSkyRefl * drFresnel * 0.44;
            reflectedLight.directDiffuse += uDrLitCol * drGlint * uDrLightGain * (0.15 + 0.85 * drLitVis);
          #endif
          float drF = pow(1.0 - clamp(dot(drN, drV), 0.0, 1.0), 3.0);
          reflectedLight.indirectDiffuse += uDrRimCol * drF * uDrRim * (0.30 + 0.70 * drT) * 0.55;
        }`);
      if (lit && role !== 'ground' && role !== 'road' && role !== 'water' && role !== 'ridge') fs = fs.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        #ifdef DR_FOLIAGE
        if (length(drW - cameraPosition) < uDrNearClear) discard;   // film: crop cleared around the lens
        #endif
        if (uDrCut > 0.5) {                                  // diorama see-through: dither out what hides the walker
          vec3 drSeg = uDrFocusP - cameraPosition; float drLen = length(drSeg); vec3 drDir = drSeg / max(drLen, 0.001);
          float drAlong = dot(drW - cameraPosition, drDir);
          float drOff = length(drW - cameraPosition - drDir * drAlong);
          float drR = mix(1.0, 4.2, clamp(drAlong / max(drLen, 0.001), 0.0, 1.0));
          float drIn = (1.0 - smoothstep(drR * 0.6, drR, drOff)) * step(2.0, drAlong) * step(drAlong, drLen - 1.6);
          float drB = fract(dot(floor(gl_FragCoord.xy), vec2(0.5, 0.25)) + 0.125 * mod(floor(gl_FragCoord.y), 2.0));
          if (drIn * 0.85 > drB) discard;
        }`);
      fs = fs.replace('#include <fog_fragment>', `
        if (uDrOn > 0.5) {
          float drL0 = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          gl_FragColor.rgb = mix(vec3(drL0), gl_FragColor.rgb, uDrSat);               // 60-30-10 saturation
          float drLt = max(dot(uDrTint, vec3(0.2126, 0.7152, 0.0722)), 0.02);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uDrTint * (drL0 / drLt), uDrTintAmt); // palette hue, same value
          gl_FragColor.rgb = max(gl_FragColor.rgb, uDrShadowCol * 0.06);             // never pure black
        }
        #include <fog_fragment>
        if (uDrOn > 0.5) {
          // Analytical exponential-height atmospheric fog + sun-phase scatter (adapted from Abyssal Garden fogIn, Z-up)
          vec3 drRay = drW - cameraPosition;
          float drDist = length(drRay);
          vec3 drRd = drRay / max(drDist, 0.0001);
          float drK = 0.075 / max(uDrMistH, 0.5);
          float drSg = 0.0085 * uDrMistAmt / max(uDrMistK, 0.4);
          float drA = drSg + drK * drRd.z;
          float drI = abs(drA) < 0.0002 ? drDist : (1.0 - exp(clamp(-drA * drDist, -32.0, 6.0))) / drA;
          float drFogExp = clamp(drI * drSg * exp(-drK * max(cameraPosition.z - uDrMistBase, 0.0)) * 1.35, 0.0, 0.76);
          float drDistGate = smoothstep(9.0 * uDrMistK, 42.0 * uDrMistK, drDist);
          float drMu = max(dot(drRd, normalize(uDrSun)), 0.0);
          vec3 drFogTint = mix(mix(uDrMistCol, uDrShadowCol * 1.38, 0.26), mix(uDrMistCol, uDrLitCol, 0.42), pow(drMu, 2.5));
          float drWisp = 0.94 + 0.12 * drNoise(drW.xy * 0.029 + vec2(uDrTime * 0.025, uDrTime * 0.015));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, drFogTint, clamp(drFogExp * drDistGate * drWisp, 0.0, 0.74));
          #ifdef DR_WATER
            gl_FragColor.a = mix(drWaterAlpha, 0.96, clamp(drFogExp * drDistGate * 0.8, 0.0, 0.8));
          #endif
        }`);
      if (water) {
        // 4. River overhaul: multi-wave Fresnel sky reflection, soft golden sun glints (suppressing
        //    paper-shader confetti wpGlint), and physical bed-depth transparency + Beer-Lambert tint.
        fs = fs.replace('vec3 wpDeepJade = vec3(0.08, 0.44, 0.50);', 'vec3 wpDeepJade = uDrOn > 0.5 ? uDrWaterDeep : vec3(0.08, 0.44, 0.50);')
          .replace('vec3 wpMidTurq = vec3(0.14, 0.60, 0.62);', 'vec3 wpMidTurq = uDrOn > 0.5 ? mix(uDrWaterDeep, uDrWaterShallow, 0.5) : vec3(0.14, 0.60, 0.62);')
          .replace('vec3 wpShallowAqua = vec3(0.26, 0.76, 0.72);', 'vec3 wpShallowAqua = uDrOn > 0.5 ? uDrWaterShallow : vec3(0.26, 0.76, 0.72);')
          .replace('pow(max(1.0 - wpWaterNdotV, 0.0001), 2.5)', 'pow(max(1.0 - wpWaterNdotV, 0.0001), uDrOn > 0.5 ? 4.0 : 2.5)')
          .replace('reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, diffuseColor.rgb * mix(vec3(0.68, 0.86, 0.88), vec3(0.24, 0.36, 0.56), uWpNight));', 'if (uDrOn < 0.5) reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, diffuseColor.rgb * mix(vec3(0.68, 0.86, 0.88), vec3(0.24, 0.36, 0.56), uWpNight));')
          .replace('reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, wpSkyRefl, clamp(wpFresnel * 0.36, 0.10, 0.36));', 'if (uDrOn < 0.5) reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, wpSkyRefl, clamp(wpFresnel * 0.36, 0.10, 0.36));')
          .replace('reflectedLight.directDiffuse += wpGlintCol * wpGlint * mix(0.68, 0.28, uWpNight);', 'if (uDrOn < 0.5) reflectedLight.directDiffuse += wpGlintCol * wpGlint * mix(0.68, 0.28, uWpNight);')
          .replace('#include <color_fragment>', `#include <color_fragment>
            if (uDrOn > 0.5) {
              vec2 drRuv = clamp(vec2((drW.x - 66.0) / 93.0, (drW.y + 24.0) / 258.0), 0.002, 0.998);
              float drDepth = texture2D(uDrRiverDepth, drRuv).r * 4.0;
              vec2 wpP = drW.xy;
              vec3 drWaterVec = cameraPosition - drW;
              float drWDist = length(drWaterVec);
              vec3 drWaterV = drWaterVec / max(drWDist, 0.0001);
              float drDetailW = 1.0 - smoothstep(4.0, 22.0, drWDist);
              float drMidW = 1.0 - smoothstep(8.0, 42.0, drWDist);
              float drW1 = sin(wpP.x * 0.42 + wpP.y * 0.68 - uDrTime * 1.15);
              float drW2 = cos(wpP.x * 0.95 - wpP.y * 0.58 + uDrTime * 1.45);
              float drW3 = sin(wpP.x * 1.85 + wpP.y * 1.50 - uDrTime * 1.85);
              float drWaveAtten = 0.35 + 0.65 * drMidW;
              float drWx = drWaveAtten * (0.022 * cos(wpP.x * 0.42 + wpP.y * 0.68 - uDrTime * 1.15) - 0.016 * drMidW * sin(wpP.x * 0.95 - wpP.y * 0.58 + uDrTime * 1.45) + 0.008 * drDetailW * cos(wpP.x * 1.85 + wpP.y * 1.50 - uDrTime * 1.85));
              float drWy = drWaveAtten * (0.026 * cos(wpP.x * 0.42 + wpP.y * 0.68 - uDrTime * 1.15) + 0.012 * drMidW * sin(wpP.x * 0.95 - wpP.y * 0.58 + uDrTime * 1.45) + 0.006 * drDetailW * cos(wpP.x * 1.85 + wpP.y * 1.50 - uDrTime * 1.85));
              vec3 drWNrm = normalize(vec3(-drWx, -drWy, 1.0));
              float drWaterNdotV = clamp(dot(drWNrm, drWaterV), 0.0, 1.0);
              drFresnel = 0.04 + 0.96 * pow(1.0 - drWaterNdotV, 5.2);
              vec3 drReflDir = reflect(-drWaterV, drWNrm);
              drSkyRefl = mix(mix(uDrGlue, uDrSkyTop, 0.45), uDrSkyTop, clamp(drReflDir.z * 2.0 + 0.30, 0.0, 1.0));
              vec3 drWaterCol = mix(uDrWaterShallow, uDrWaterDeep, smoothstep(0.08, 1.45, drDepth));
              drWaterCol *= 0.95 + 0.05 * (drW1 * 0.45 + drW2 * 0.35 * drMidW + drW3 * 0.20 * drDetailW);
              vec3 drHalf = normalize(drWaterV + normalize(uDrSun));
              float drSunAligned = pow(max(dot(drWNrm, drHalf), 0.0), mix(4.0, 8.0, drDetailW));
              float drSunBroad = pow(max(dot(drWNrm, drHalf), 0.0), 2.5);
              drGlint = (drSunAligned * 0.10 + drSunBroad * 0.08) * (0.4 + 0.6 * drMidW);
              float drFoamN = drNoise(wpP * 0.55 + vec2(sin(uDrTime * 0.3), uDrTime * 0.08));
              float drShoreBand = (1.0 - smoothstep(0.05, 0.32, drDepth)) * smoothstep(0.005, 0.04, drDepth);
              float drFoam = smoothstep(0.42, 0.85, drShoreBand + (drFoamN - 0.5) * 0.35 + 0.06 * sin(uDrTime * 1.2 + wpP.y * 0.8)) * drShoreBand;
              drWaterCol = mix(drWaterCol, mix(uDrGlue, vec3(0.98, 0.96, 0.91), 0.65), drFoam * 0.22 * drMidW);
              diffuseColor.rgb = drWaterCol;
              float drShoreFeather = smoothstep(0.0, 0.05, drDepth);
              drWaterAlpha = mix(0.32, 0.54, smoothstep(0.04, 0.78, drDepth));
              drWaterAlpha = mix(drWaterAlpha, 0.93, smoothstep(0.75, 1.45, drDepth));
              drWaterAlpha = clamp((drWaterAlpha + drFresnel * 0.24) * drShoreFeather, 0.10, 0.96);
            }`);
      }
      shader.fragmentShader = fs;
      if (abyss) abyss.injectShader(shader, role, lit);
    };
    mat.customProgramCacheKey = () => (prevKey ? prevKey.call(mat) : '') + '|dr-' + role + (lit ? 'L' : 'B') + (abyss ? '-ab' : '');
    mat.needsUpdate = true;
  }
  const patchScene = () => scene.traverse((o) => {
    if (!o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of ms) patch(m);
    if (ms[0] && roleOf(ms[0]) === 'water' && o.renderOrder < 2) o.renderOrder = 2;
  });

  // -------------------------------------------------------------------------------------------
  // 2. Light spill: soft additive glow points over windows/lanterns (1 draw) + 2 short PointLights that
  //    follow the nearest lanterns so warm light lands on the lane and trunks.
  const glowPts = [];
  function collectGlows() {
    const v = new THREE.Vector3(), cells = new Map();
    scene.traverse((o) => {
      if (!o.isMesh || !(o.material === refs.windowMat || o.material === refs.lampMat)) return;
      const pos = o.geometry.attributes.position; if (!pos) return;
      o.updateMatrixWorld(true);
      for (let i = 0; i < pos.count; i += 3) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        const k = `${Math.round(v.x / 1.6)},${Math.round(v.y / 1.6)},${Math.round(v.z / 1.6)}`;
        const c = cells.get(k) || { x: 0, y: 0, z: 0, n: 0, lamp: o.material === refs.lampMat };
        c.x += v.x; c.y += v.y; c.z += v.z; c.n++; cells.set(k, c);
      }
    });
    for (const c of cells.values()) glowPts.push([c.x / c.n, c.y / c.n, c.z / c.n, c.lamp ? 1 : 0]);
    for (const l of refs.lanterns || []) glowPts.push([l.x, l.y, l.z, 1]);
    if (glowPts.length > 900) glowPts.length = 900;
  }
  const glowGeo = new THREE.BufferGeometry();
  const glowMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uCol: { value: C('#FFE28A') }, uCol2: { value: C('#D96B43') }, uAmt: { value: 0 }, uScale: { value: 300 }, uTime: U.uDrTime },
    vertexShader: `attribute float aLamp; uniform float uScale, uTime; varying float vLamp; varying float vFlick;
      void main(){ vLamp = aLamp; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vFlick = 1.0 - aLamp * (0.07 + 0.05 * sin(uTime * 2.3 + position.x * 3.7 + position.y));   // windows steady, lantern flames breathe gently
        gl_PointSize = clamp(uScale * (aLamp > 0.5 ? 1.5 : 1.0) / max(-mv.z, 0.5), 2.0, 220.0);
        mv.xyz += normalize(-mv.xyz) * min(0.3, -mv.z * 0.5);   // lift off the wall plane: no depth-fight shimmer round the frame
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uCol, uCol2; uniform float uAmt; varying float vLamp; varying float vFlick;
      void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard;
        float g = exp(-r * 3.6) * (1.0 - r);
        gl_FragColor = vec4(mix(uCol, uCol2, vLamp * 0.35) * g * uAmt * vFlick, 1.0); }`,
  });
  const glowPoints = new THREE.Points(glowGeo, glowMat);
  glowPoints.frustumCulled = false; glowPoints.renderOrder = 5;
  const spill = [new THREE.PointLight(0xffb46a, 0, 9, 2), new THREE.PointLight(0xffb46a, 0, 9, 2)];
  for (const l of spill) scene.add(l);

  // -------------------------------------------------------------------------------------------
  // 6b. Weather: one THREE.Points box anchored to the camera; particles wrap in the vertex shader.
  const WN = 2200, wpos = new Float32Array(WN * 3), wseed = new Float32Array(WN);
  for (let i = 0; i < WN; i++) { wpos[i * 3] = Math.random(); wpos[i * 3 + 1] = Math.random(); wpos[i * 3 + 2] = Math.random(); wseed[i] = Math.random(); }
  const wGeo = new THREE.BufferGeometry();
  wGeo.setAttribute('position', new THREE.BufferAttribute(wpos, 3)); wGeo.setAttribute('aSeed', new THREE.BufferAttribute(wseed, 1));
  const wMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uTime: U.uDrTime, uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(30, 30, 16) }, uMode: { value: 0 },
      uCol: { value: C('#ffffff') }, uPx: { value: 1 }, uFar: { value: 1 } },
    vertexShader: `attribute float aSeed; uniform float uTime, uMode, uPx, uFar; uniform vec3 uCam, uBox; varying float vSeed; varying float vA;
      void main(){ vSeed = aSeed;
        vec3 vel = uMode < 1.5 ? vec3(0.25 * sin(aSeed * 40.0 + uTime * 0.4), 0.25 * cos(aSeed * 31.0 + uTime * 0.5), 0.12 * sin(uTime + aSeed * 9.0))
                 : uMode < 2.5 ? vec3(1.2, 0.6, -15.0 - aSeed * 6.0) : vec3(0.6 * sin(uTime * 0.6 + aSeed * 20.0), 0.4, -1.1 - aSeed * 0.7);
        vec3 p = position * uBox + vel * uTime;
        p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;                   // seamless wrap round the camera
        if (uMode < 1.5) p.z = uCam.z - uBox.z * 0.5 + mod(position.z * 5.0 + 0.6 * sin(uTime * 0.3 + aSeed * 7.0), 4.5);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        vA = (uMode < 1.5 ? (0.5 + 0.5 * sin(uTime * (1.5 + aSeed * 2.0) + aSeed * 50.0)) : 1.0) * smoothstep(0.5, 2.0, d) * (1.0 - smoothstep(uMode > 0.5 && uMode < 1.5 ? 30.0 : 13.0 * uFar, uMode > 0.5 && uMode < 1.5 ? 50.0 : 17.0 * uFar, d));
        gl_PointSize = uPx * (uMode < 1.5 ? 70.0 : uMode < 2.5 ? 110.0 : 55.0) * uFar / max(d, 0.5);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uMode; uniform vec3 uCol; varying float vSeed; varying float vA;
      void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float a;
        if (uMode < 1.5) { float r = dot(p, p); a = exp(-r * 4.5); gl_FragColor = vec4(vec3(1.0, 0.86, 0.42) * a * vA * 1.6, a * vA); }
        else if (uMode < 2.5) { a = (1.0 - smoothstep(0.0, 0.16, abs(p.x))) * (1.0 - p.y * p.y); gl_FragColor = vec4(uCol, a * 0.6 * vA); }
        else { float r = dot(p, p); a = (1.0 - smoothstep(0.35, 1.0, r)); gl_FragColor = vec4(uCol, a * 0.85 * vA); }
        if (gl_FragColor.a < 0.01) discard; }`,
  });
  const weather = new THREE.Points(wGeo, wMat);
  weather.frustumCulled = false; weather.renderOrder = 6; weather.visible = false;
  scene.add(weather);

  // -------------------------------------------------------------------------------------------
  // 7. One post pass: tilt-shift (8-tap disc driven by |uv.y - focus|), halation from the same
  //    loop, ACES (renderer.toneMapping) + exposure, watercolour paper grain, warm vignette.
  const hdr = renderer.capabilities.isWebGL2;
  const rt = new THREE.WebGLRenderTarget(2, 2, { type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: true });
  const postMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      tDiffuse: { value: rt.texture }, uRes: { value: new THREE.Vector2(2, 2) }, uBlur: { value: S.blur }, uFocus: { value: S.focus },
      uBand: { value: 0.34 }, uHal: { value: 0.22 }, uHalTh: { value: 0.96 }, uHalCol: { value: C('#FFD9A0') },
      uGrain: { value: S.grain }, uVig: { value: 0.18 }, uVigCol: { value: C('#555686') }, uTime: U.uDrTime, uTilt: { value: 0.45 }, uDawn: { value: 0 },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uBlur, uFocus, uBand, uHal, uHalTh, uGrain, uVig, uTime, uTilt, uDawn;
      uniform vec3 uHalCol, uVigCol; varying vec2 vUv;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec3 c0 = texture2D(tDiffuse, vUv).rgb;
        float off = max(abs(vUv.y - uFocus) - uBand * 0.5, 0.0) / max(0.5 - uBand * 0.5, 0.01);
        float rad = smoothstep(0.0, 1.0, off) * uBlur * 7.0 * uTilt;
        vec2 px = 1.0 / uRes;
        vec3 acc = c0, hal = max(c0 - uHalTh, 0.0);
        float rot = h21(gl_FragCoord.xy) * 6.2832;
        for (int i = 0; i < 8; i++) {
          float a = float(i) * 0.785398 + rot;
          vec2 d = vec2(cos(a), sin(a));
          vec3 s = rad > 0.08 ? texture2D(tDiffuse, vUv + d * px * rad * (0.55 + 0.45 * float(i & 1))).rgb : c0;
          acc += s;
          hal += max(texture2D(tDiffuse, vUv + d * px * (5.0 + 4.0 * float(i & 1)) * (uRes.y / 540.0)).rgb - uHalTh, 0.0);
        }
        vec3 c = acc / 9.0;
        c += uHalCol * dot(hal / 9.0, vec3(0.3333)) * uHal * 1.45;                         // soft highlight bloom
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // Clean Abyssal-inspired film curve: gentle S-contrast + highlight desaturation (no chalky clipping)
        float l0 = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        float l1 = mix(l0, l0 * l0 * (3.0 - 2.0 * l0), 0.32);
        gl_FragColor.rgb *= l1 / max(l0, 0.0001);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(l1), smoothstep(0.68, 1.0, l1) * 0.12);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, clamp(gl_FragColor.rgb * vec3(1.10, 0.88, 0.78) + vec3(0.04, 0.01, 0.002), 0.0, 1.0), uDawn);
        vec2 g = vUv * uRes / 3.0;
        float paper = vn(g * 0.35) * 0.55 + vn(g * 1.7 + 11.0) * 0.30 + h21(floor(g * 2.0)) * 0.15;
        gl_FragColor.rgb *= 1.0 + (paper - 0.5) * 2.0 * uGrain;
        vec2 q = vUv - 0.5;
        float vg = smoothstep(0.24, 0.82, dot(q, q) * 2.0) * uVig;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * mix(vec3(1.0), uVigCol * 2.1, 0.32), vg);
        float dither = ign(gl_FragCoord.xy) + ign(gl_FragCoord.xy + 37.0) - 1.0;
        gl_FragColor.rgb = clamp(gl_FragColor.rgb + dither / 255.0, 0.0, 1.0);
      }`,
  });
  const postScene = new THREE.Scene();
  const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
  postQuad.frustumCulled = false; postScene.add(postQuad);
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // -------------------------------------------------------------------------------------------
  // 6a. Cameras: diorama (40 deg down, 26 deg telephoto, pulled back) and explore (ground, 48 deg),
  //     both with damped (Steadicam) motion.
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmp = new THREE.Vector3();
  let camInit = false, fovNow = camera.fov, lastFree = true;
  let zoom = S.camera === 'diorama' ? 1 : 0;
  let zoomTarget = zoom;
  const setZoom = value => { zoomTarget = THREE.MathUtils.clamp(value, 0, 1); S.camera = zoomTarget > 0.5 ? 'diorama' : 'explore'; save(); };
  function placeCamera(eye, heading, pitch, dt, free) {
    lastFree = Boolean(S.on && free);
    if (!lastFree) { camInit = false; U.uDrMistK.value = 1; return false; }
    const k = (rate) => 1 - Math.exp(-rate * dt);
    zoom += (zoomTarget - zoom) * k(2.5);
    const blend = zoom * zoom * (3 - 2 * zoom);
    const el = THREE.MathUtils.degToRad(34), distK = Math.min(1.9, Math.max(1, 1.25 / Math.max(camera.aspect, 0.3))), dist = 46 * distK;
    U.uDrMistK.value = THREE.MathUtils.lerp(1, distK, blend);
    const fx = Math.cos(heading), fy = Math.sin(heading);
    const explore = tmp.fromArray(eye).clone();
    const overhead = new THREE.Vector3(eye[0] - fx * Math.cos(el) * dist, eye[1] - fy * Math.cos(el) * dist, eye[2] - 1.0 + Math.sin(el) * dist);
    const targetPos = explore.lerp(overhead, blend);
    const lookAhead = new THREE.Vector3(eye[0] + fx * Math.cos(pitch), eye[1] + fy * Math.cos(pitch), eye[2] + Math.sin(pitch));
    lookAhead.lerp(tmp.set(eye[0], eye[1], eye[2] - 1.0), blend);
    const fov = THREE.MathUtils.lerp(48, 26, blend);
    if (!camInit) { camPos.copy(targetPos); camLook.copy(lookAhead); }
    camPos.lerp(targetPos, k(5));
    camLook.lerp(lookAhead, k(5));
    camInit = true;
    fovNow += (fov - fovNow) * k(4);
    if (Math.abs(camera.fov - fovNow) > 0.01) { camera.fov = fovNow; camera.updateProjectionMatrix(); }
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    return true;
  }

  // Diorama marker: the walker's spot, so the miniature view always shows where you are (1 draw).
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.5, 32), new THREE.MeshBasicMaterial({ color: 0xffe28a, transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
  marker.renderOrder = 4; marker.visible = false; scene.add(marker);

  // -------------------------------------------------------------------------------------------
  // Palette application (runs after the time-of-day block, so the sheet wins on every colour).
  const P = {}; const mixC = new THREE.Color();
  function resolvePalette() {
    const p = PALETTES[S.palette];
    for (const k of ['glue', 'skyTop', 'skyMid', 'sunGlow', 'cloudTop', 'cloudShadow', 'shadow', 'foliageLit', 'foliageShadow', 'plaster', 'waterShallow', 'waterDeep', 'sun', 'bounce', 'litTint', 'rim']) P[k] = C(p[k]);
    P.accent0 = C(p.accents[0]); P.accent1 = C(p.accents[1]);
    P.shadowGlued = P.shadow.clone().lerp(P.glue, 0.08);
    for (const r in ROLE_GRADE) {
      const [sat, key, amt] = ROLE_GRADE[r];
      const gm = PALETTES[S.palette].gradeMul || 1;
      roleU[r].sat.value = 1 - (1 - sat) * Math.min(gm, 1.6); roleU[r].tint.value.copy(P[key] || P.plaster); roleU[r].amt.value = Math.min(0.6, amt * gm + (gm > 1 && r === 'road' ? 0.22 : 0));
    }
    U.uDrShadowCol.value.copy(P.shadowGlued); U.uDrLitCol.value.copy(P.litTint);
    U.uDrRimCol.value.copy(P.rim); U.uDrFolLit.value.copy(P.foliageLit); U.uDrFolShadow.value.copy(P.foliageShadow);
    U.uDrMistCol.value.copy(P.glue); U.uDrGlue.value.copy(P.glue); U.uDrSkyTop.value.copy(P.skyTop);
    U.uDrWaterShallow.value.copy(P.waterShallow); U.uDrWaterDeep.value.copy(P.waterDeep);
    glowMat.uniforms.uCol.value.copy(P.accent1).lerp(C('#FFE28A'), S.palette === 'golden' ? 0 : 0.2);
    glowMat.uniforms.uCol2.value.copy(P.accent0);
    for (const l of spill) l.color.copy(S.palette === 'golden' ? P.accent1 : P.accent0);
    postMat.uniforms.uHalCol.value.copy(P.rim);
    postMat.uniforms.uVigCol.value.copy(P.shadow).lerp(C('#6b4a3a'), 0.5);
  }
  resolvePalette();
  const dawnSky=C('#819fbe'),dawnHorizon=C('#f5a16b'),dawnMid=C('#d69c9a');
  const dawnCloud=C('#ffd7b4'),dawnCloudShade=C('#9c849a');
  const nightSky=C('#101c36'),nightHorizon=C('#263550'),nightMid=C('#1d2b49');
  const moonFill=C('#879abd'),nightShadow=C('#192a42'),nightLit=C('#8c9db7');
  const morningSun=C('#ffc78b'),nightFog=C('#202d43');

  function applyPalette(st) {
    if (!S.on) return st;
    const p = PALETTES[S.palette];
    const L = refs;
    const hour=((st.tod??12)%24+24)%24;
    const night=THREE.MathUtils.clamp(st.night||0,0,1);
    const dawn=Math.max(0,1-Math.abs(hour-6.55)/2.0)*(1-night);
    const dusk=Math.max(0,1-Math.abs(hour-17.55)/1.8)*(1-night);
    if (scene.fog) {
      scene.fog.color.lerp(dawnHorizon,dawn*.68).lerp(nightFog,night*.88);
      scene.fog.density=(scene.fog.density*(1+dawn*.34)) / U.uDrMistK.value;
    }
    L.ambient.color.lerp(P.skyTop, .36).lerp(dawnHorizon, dawn * .27).lerp(moonFill, night * .85);
    L.ambient.groundColor.lerp(P.shadowGlued, .45).lerp(nightShadow, night * .9);
    L.ambient.intensity = THREE.MathUtils.lerp(L.ambient.intensity * (.78 + dawn * .12), .24, night);
    L.sun.color.lerp(morningSun, dawn * .8).lerp(moonFill, night * .95);
    L.sun.intensity = THREE.MathUtils.lerp(L.sun.intensity * (.88 + dawn * .03), .12, night);
    L.bounce.color.lerp(P.bounce, .36).lerp(moonFill, night * .9);
    L.bounce.intensity = THREE.MathUtils.lerp(L.bounce.intensity * .85, .11, night);
    if (L.cloudTop) L.cloudTop.value.lerp(P.cloudTop, .82).lerp(dawnCloud, dawn * .75).lerp(nightMid, night * .9);
    if (L.cloudShadow) L.cloudShadow.value.lerp(P.cloudShadow, .82).lerp(dawnCloudShade, dawn * .70).lerp(nightSky, night * .85);
    L.skyTop.value.lerp(P.skyTop, .86).lerp(dawnSky, dawn * .70).lerp(nightSky, night);
    L.skyHor.value.lerp(P.glue, .86).lerp(dawnHorizon, dawn * .80).lerp(nightHorizon, night);
    L.skyMid.value.lerp(P.skyMid, .86).lerp(dawnMid, dawn * .68).lerp(nightMid, night);
    L.skyGlow.value.lerp(P.sunGlow, .80).lerp(morningSun, dawn * .60).lerp(moonFill, night * .9);
    if (L.skySunset) L.skySunset.value = Math.max(L.skySunset.value, dawn * .98);
    L.shadowTint.value.lerp(P.shadowGlued, .85).lerp(nightShadow, night * .8);
    L.warmLift.value.lerp(morningSun, dawn * .35).lerp(moonFill, night * .85);
    L.night.value = night; if (L.skyNight) L.skyNight.value = night;
    L.glow.value = Math.max(st.glow, night * .95);
    if (L.windowMat) L.windowMat.color.copy(P.accent1).multiplyScalar(.48 + night * .52);
    if (L.lampMat) L.lampMat.color.copy(P.accent1).multiplyScalar(.55 + night * .45);
    U.uDrShadowCol.value.copy(P.shadowGlued).lerp(nightShadow, night * .9);
    if (abyss) abyss.uniforms.uAbyssShadowCol.value.copy(U.uDrShadowCol.value);
    U.uDrSkyTop.value.copy(L.skyTop.value);
    U.uDrLitCol.value.copy(P.litTint).lerp(morningSun, dawn * .75).lerp(nightLit, night);
    U.uDrRimCol.value.copy(P.rim).lerp(moonFill, night * .86);
    U.uDrLightGain.value = THREE.MathUtils.lerp(1, .24, night);
    U.uDrFloor.value = THREE.MathUtils.lerp(.24, .04, night);
    U.uDrMistCol.value.copy(P.glue).lerp(dawnCloud, dawn * .75).lerp(nightFog, night);
    U.uDrMistAmt.value = .25 + dawn * .40 + dusk * .10 - night * .10;
    U.uDrSun.value.copy(L.sunDir.value);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(p.exposure * (.98 + dawn * .02), .52, night);
    postMat.uniforms.uVig.value = .16 + night * .21;
    postMat.uniforms.uDawn.value = dawn * .72 + dusk * .14;
    return { night, glow: L.glow.value };
  }

  // -------------------------------------------------------------------------------------------
  // Render: dynamic resolution (60 fps target, pixel ratio capped at 1.75), scene -> one post pass.
  let scale = 1, slowT = 0, fastT = 0, lastRepatch = -10, frameMs = 16.7, pr = 1;
  const size = new THREE.Vector2();
  // Shared per-frame prep (material patching, light spill, weather, marker). film=true: a film
  // camera is driving, so no adaptive resolution, no diorama marker or see-through cut.
  function prepare(cam, dt, time, glow, eye, film) {
    if (time - lastRepatch > 2 || film && lastRepatch < 0) { patchScene(); lastRepatch = time; }
    if (film) {
      renderer.getSize(size);
      const w = Math.floor(innerWidth), h = Math.floor(innerHeight);
      if (size.x !== w || size.y !== h) renderer.setSize(w, h, false);
      if (Math.abs(cam.aspect - w / h) > 1e-4) { cam.aspect = w / h; cam.updateProjectionMatrix(); }
      prepLights(cam, glow, eye, true);
      return;
    }
    const ms = dt * 1000; frameMs += (ms - frameMs) * 0.08;
    if (frameMs > 18.2) { slowT += dt; fastT = 0; } else if (frameMs < 15.2) { fastT += dt; slowT = 0; }
    if (qs.get('drs') === '0') { slowT = 0; fastT = 0; scale = 1; }
    if (slowT > 0.4 && scale > 0.5) { scale = Math.max(0.5, scale - 0.08); slowT = 0; }   // hold 60 fps: drop resolution sooner and further
    if (fastT > 2.5 && scale < 1) { scale = Math.min(1, scale + 0.05); fastT = 0; }
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    pr = Math.min(dpr, 1600 / Math.max(1, innerWidth)) * scale;
    if (Math.abs(renderer.getPixelRatio() - pr) > 0.01) renderer.setPixelRatio(pr);
    const w = Math.floor(innerWidth), h = Math.floor(innerHeight);
    renderer.getSize(size);
    if (size.x !== w || size.y !== h) { renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }

    prepLights(cam, glow, eye, false);
  }
  function prepLights(cam, glow, eye, film) {
    // light spill + glow points + weather + marker
    const gAmt = THREE.MathUtils.clamp(glow, 0, 1.2);
    glowMat.uniforms.uAmt.value = gAmt * (S.palette === 'twilight' ? 1.0 : 0.55);
    glowMat.uniforms.uScale.value = 1.6 * renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2));
    const lan = refs.lanterns || [];
    const sorted = lan.map((l) => [l, (l.x - eye[0]) ** 2 + (l.y - eye[1]) ** 2]).sort((a, b) => a[1] - b[1]);
    spill.forEach((l, i) => { const s = sorted[i]; if (s) l.position.copy(s[0]); l.intensity = s ? gAmt * 3.2 : 0; });
    if (S.camera === 'diorama' && !film) wMat.uniforms.uCam.value.copy(cam.position).lerp(tmp.set(eye[0], eye[1], eye[2]), S.weather === 'fireflies' ? 0.97 : 0.55);
    else wMat.uniforms.uCam.value.copy(cam.position);
    wMat.uniforms.uPx.value = renderer.domElement.height / 720;
    wMat.uniforms.uFar.value = S.camera === 'diorama' && !film ? 2.6 : 1.0;   // telephoto: particles sit ~25 m out
    weather.visible = S.weather !== 'clear';
    wMat.uniforms.uMode.value = { fireflies: 1, rain: 2, snow: 3 }[S.weather] || 0;
    wMat.blending = S.weather === 'fireflies' ? THREE.AdditiveBlending : THREE.NormalBlending;
    wMat.uniforms.uCol.value.set(S.weather === 'rain' ? '#cdd8e6' : '#ffffff');
    wGeo.setDrawRange(0, S.weather === 'fireflies' ? 320 : S.weather === 'snow' ? 1800 : WN);
    marker.visible = S.camera === 'diorama' && !film;
    U.uDrCut.value = marker.visible && S.cutaway === 'on' ? 1 : 0; U.uDrFocusP.value.set(eye[0], eye[1], eye[2] - 0.8);
    if (marker.visible) { marker.position.set(eye[0], eye[1], eye[2] - 1.58); }

  }
  function render(scenePass, cam, dt, time, glow, eye) {
    prepare(cam, dt, time, glow, eye, false);
    renderer.getDrawingBufferSize(size);
    if (rt.width !== size.x || rt.height !== size.y) rt.setSize(size.x, size.y);
    postMat.uniforms.uRes.value.copy(size);
    postMat.uniforms.uTilt.value = lastFree ? THREE.MathUtils.smoothstep(zoom, 0.18, 0.85) : 0.0;
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scenePass, cam);
    stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
    renderer.setRenderTarget(null);
    renderer.render(postScene, postCam);
    stats.scale = scale; stats.pr = pr; stats.frameMs = frameMs;
  }
  const stats = { calls: 0, tris: 0, scale: 1, pr: 1, frameMs: 16.7 };

  function setOn(on) {
    S.on = on; U.uDrOn.value = on ? 1 : 0;
    renderer.toneMapping = on ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    glowPoints.visible = on; for (const l of spill) l.visible = on; weather.visible = on && S.weather !== 'clear'; marker.visible = false;
    save();
  }

  function buildRiverDepthTex() {
    const rw = 128, rh = 256;
    const rx0 = 66, rx1 = 159, ry0 = -24, ry1 = 234;
    const maxZ = new Float32Array(rw * rh);
    maxZ.fill(-99.0);
    const dx = (rx1 - rx0) / rw, dy = (ry1 - ry0) / rh;
    const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
    const rasterTri = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
      if (Math.min(az, bz, cz) > 0.65) return;
      const minX = Math.min(ax, bx, cx), maxX = Math.max(ax, bx, cx);
      const minY = Math.min(ay, by, cy), maxY = Math.max(ay, by, cy);
      if (maxX < rx0 || minX > rx1 || maxY < ry0 || minY > ry1) return;
      const ix0 = Math.max(0, Math.floor((minX - rx0) / dx)), ix1 = Math.min(rw - 1, Math.ceil((maxX - rx0) / dx));
      const iy0 = Math.max(0, Math.floor((minY - ry0) / dy)), iy1 = Math.min(rh - 1, Math.ceil((maxY - ry0) / dy));
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-6) return;
      const invA = 1 / area;
      for (let j = iy0; j <= iy1; j++) {
        const py = ry0 + (j + 0.5) * dy;
        for (let i = ix0; i <= ix1; i++) {
          const px = rx0 + (i + 0.5) * dx;
          const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) * invA;
          const w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) * invA;
          const w2 = 1 - w0 - w1;
          if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;
          const z = w0 * az + w1 * bz + w2 * cz;
          const idx = j * rw + i;
          if (z <= 0.85 && z > maxZ[idx]) maxZ[idx] = z;
        }
      }
    };
    scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      const r = ms[0] ? roleOf(ms[0]) : '';
      if (r !== 'ground' && r !== 'stone') return;
      const pos = o.geometry?.attributes?.position;
      if (!pos) return;
      o.updateMatrixWorld(true);
      const idx = o.geometry.index;
      const n = idx ? idx.count : pos.count;
      for (let t = 0; t + 2 < n; t += 3) {
        const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
        v0.fromBufferAttribute(pos, i0).applyMatrix4(o.matrixWorld);
        v1.fromBufferAttribute(pos, i1).applyMatrix4(o.matrixWorld);
        v2.fromBufferAttribute(pos, i2).applyMatrix4(o.matrixWorld);
        rasterTri(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z);
      }
    });
    const data = new Uint8Array(rw * rh * 4);
    for (let k = 0; k < rw * rh; k++) {
      const bedZ = maxZ[k] > -50 ? maxZ[k] : -3.5;
      const depth = Math.max(0.0, 0.18 - bedZ);
      const byte = Math.round(THREE.MathUtils.clamp(depth / 4.0, 0, 1) * 255);
      data[k * 4] = byte; data[k * 4 + 1] = byte; data[k * 4 + 2] = byte; data[k * 4 + 3] = 255;
    }
    const tex = new THREE.DataTexture(data, rw, rh, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  function init() {
    if (isAbyss && !abyss) abyss = createAbyssLook(renderer, scene, refs.sunDir?.value);
    U.uDrRiverDepth.value = buildRiverDepthTex();
    collectGlows();
    const a = new Float32Array(glowPts.length * 3), b = new Float32Array(glowPts.length);
    glowPts.forEach((g, i) => { a[i * 3] = g[0]; a[i * 3 + 1] = g[1]; a[i * 3 + 2] = g[2] + 0.05; b[i] = g[3]; });
    glowGeo.setAttribute('position', new THREE.BufferAttribute(a, 3)); glowGeo.setAttribute('aLamp', new THREE.BufferAttribute(b, 1));
    scene.add(glowPoints);
    patchScene();
    setOn(S.on);
    buildDrawer();
  }

  // -------------------------------------------------------------------------------------------
  // 8. Unified collapsible Settings drawer + real-time FPS badge.
  function buildDrawer() {
    if (typeof document === 'undefined' || document.getElementById('dream-drawer')) return;
    const css = document.createElement('style');
    css.textContent = `
      #fps-badge{position:fixed;z-index:6;left:clamp(12px,3vw,24px);top:max(12px,env(safe-area-inset-top));min-height:32px;display:inline-flex;align-items:center;
        padding:4px 10px;border-radius:8px;background:#15201c99;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid #f1e4c938;
        font:600 12px/1 system-ui,-apple-system,sans-serif;font-variant-numeric:tabular-nums;color:#f1e4c9;pointer-events:none;letter-spacing:.02em}
      #dream-toggle{position:fixed;z-index:7;right:clamp(12px,3vw,24px);top:max(12px,env(safe-area-inset-top));min-height:34px;padding:6px 12px;font-size:12px;
        border-radius:8px;background:#1b2a2499;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid #f1e4c955;color:#f1e4c9}
      #dream-drawer{position:fixed;z-index:7;right:clamp(12px,3vw,24px);top:calc(max(12px,env(safe-area-inset-top)) + 44px);width:min(300px,calc(100vw - 24px));
        max-height:calc(100dvh - 70px);overflow:auto;padding:12px;border-radius:12px;background:#15201ce0;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
        border:1px solid #f1e4c93d;font:500 12px system-ui;color:#f1e4c9;display:none;box-shadow:0 12px 32px #090e0c66}
      #dream-drawer.open{display:block}
      #settings-actions{display:flex;flex-direction:column;gap:8px;padding-bottom:10px;margin-bottom:10px;border-bottom:1px solid #f1e4c929}
      #settings-util{display:flex;gap:6px;flex-wrap:wrap}
      #settings-util button,#settings-actions #menu button{min-height:32px;padding:5px 9px;font-size:12px;background:#20382fd9;border-color:#f1e4c944}
      #settings-actions #menu{display:flex;flex-wrap:wrap;gap:6px;margin:0}
      #settings-actions #menu select{max-width:100%;min-height:32px;padding:4px 8px;font-size:12px}
      #dream-drawer label{display:grid;grid-template-columns:88px 1fr 34px;align-items:center;gap:6px;margin:6px 0}
      #dream-drawer select,#dream-drawer input{width:100%;accent-color:#d9a05b}
      #dream-drawer select{background:#20382fcc;color:#f1e4c9;border:1px solid #a6a28a88;border-radius:6px;padding:4px;grid-column:2/4}
      #dream-drawer .day-control{display:flex;align-items:center;gap:6px;margin:0;padding:4px 6px;border-radius:8px;background:#20382f88;border:1px solid #f1e4c929;min-width:0}
      #dream-drawer .day-clock{font:600 12px system-ui;font-variant-numeric:tabular-nums;min-width:38px;color:#ffe2a5}
      #dream-drawer .day-play{min-width:28px;min-height:26px;padding:2px 5px;font-size:12px}
      #dream-drawer .stat{opacity:.75;font-size:11px;margin-top:8px;font-variant-numeric:tabular-nums}
      body.dream button.primary{background:#d6ad6cd9;color:#182920}
      body.dream #movement button{min-width:42px;min-height:40px;opacity:.82}
      @media(max-width:740px){body.dream button{min-height:32px;padding:5px 9px;font-size:12px}}`;
    document.head.append(css);
    document.body.classList.toggle('dream', S.on);

    const fpsBadge = document.createElement('div');
    fpsBadge.id = 'fps-badge';
    fpsBadge.textContent = '-- FPS';
    let fpsFrames = 0, fpsLast = performance.now();
    const tickFps = (now) => {
      fpsFrames++;
      const elapsed = now - fpsLast;
      if (elapsed >= 300) {
        fpsBadge.textContent = `${Math.round((fpsFrames * 1000) / elapsed)} FPS`;
        fpsFrames = 0;
        fpsLast = now;
      }
      requestAnimationFrame(tickFps);
    };
    requestAnimationFrame(tickFps);

    const tog = document.createElement('button');
    tog.id = 'dream-toggle'; tog.type = 'button'; tog.textContent = '⚙ Settings'; tog.setAttribute('aria-expanded', 'false');
    const dr = document.createElement('div'); dr.id = 'dream-drawer'; dr.setAttribute('role', 'dialog'); dr.setAttribute('aria-label', 'Settings');
    const setOpen = (open) => { dr.classList.toggle('open', open); tog.setAttribute('aria-expanded', String(open)); };
    tog.onclick = () => setOpen(!dr.classList.contains('open'));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && dr.classList.contains('open')) { setOpen(false); tog.focus(); } });
    document.addEventListener('pointerdown', (e) => {
      if (!dr.classList.contains('open')) return;
      if (e.target.closest && (e.target.closest('#dream-drawer') || e.target.closest('#dream-toggle'))) return;
      setOpen(false);
    });

    const actionsBox = document.createElement('div');
    actionsBox.id = 'settings-actions';
    const utilRow = document.createElement('div');
    utilRow.id = 'settings-util';
    const audioEl = document.getElementById('audio-toggle');
    const camEl = document.getElementById('camera');
    if (audioEl) utilRow.append(audioEl);
    if (camEl) { camEl.textContent = 'Hide UI'; utilRow.append(camEl); }

    window.__kesarganjCompassEnabled = Boolean(window.__kesarganjCompassEnabled);
    const compassBtn = document.createElement('button');
    compassBtn.id = 'compass-toggle';
    compassBtn.type = 'button';
    const syncCompassBtn = () => {
      const on = Boolean(window.__kesarganjCompassEnabled);
      compassBtn.setAttribute('aria-pressed', String(on));
      compassBtn.textContent = on ? '🧭 Compass On' : '🧭 Compass';
    };
    compassBtn.onclick = () => { window.__kesarganjCompassEnabled = !window.__kesarganjCompassEnabled; syncCompassBtn(); };
    syncCompassBtn();
    utilRow.append(compassBtn);

    const menuEl = document.getElementById('menu');
    const timeSlot = document.createElement('div');
    timeSlot.id = 'settings-time-slot';
    actionsBox.append(utilRow);
    if (menuEl) actionsBox.append(menuEl);
    actionsBox.append(timeSlot);
    dr.append(actionsBox);

    const sel = (lab, key, opts, fn) => {
      const l = document.createElement('label'); l.textContent = lab;
      const s = document.createElement('select');
      for (const [v, t] of opts) { const o = document.createElement('option'); o.value = v; o.textContent = t; s.append(o); }
      s.value = String(S[key]); s.onchange = () => { S[key] = s.value; fn?.(); save(); };
      l.append(s); dr.append(l);
      return s;
    };
    const rng = (lab, key, min, max, step, fn) => {
      const l = document.createElement('label'); l.textContent = lab;
      const i = document.createElement('input'); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = S[key];
      const o = document.createElement('span'); o.textContent = Number(S[key]).toFixed(2);
      i.oninput = () => { S[key] = Number(i.value); o.textContent = S[key].toFixed(2); fn(S[key]); save(); };
      l.append(i, o); dr.append(l);
    };
    sel('Look', 'on', [['true', 'Dream diorama'], ['false', 'Original']], () => { setOn(S.on === true || S.on === 'true'); document.body.classList.toggle('dream', S.on); });
    sel('Palette', 'palette', Object.entries(PALETTES).map(([k, p]) => [k, p.label]), resolvePalette);
    sel('Camera', 'camera', [['diorama', 'Diorama'], ['explore', 'Explore']], () => setZoom(S.camera === 'diorama' ? 1 : 0));
    sel('See-through', 'cutaway', [['off', 'Solid scenery'], ['on', 'Reveal walker']]);
    sel('Weather', 'weather', [['clear', 'Clear'], ['fireflies', 'Fireflies'], ['rain', 'Rain'], ['snow', 'Snow']]);
    rng('Blur', 'blur', 0, 2, 0.05, (v) => { postMat.uniforms.uBlur.value = v; });
    rng('Focus band', 'focus', 0.3, 0.7, 0.01, (v) => { postMat.uniforms.uFocus.value = v; });
    rng('Mist height', 'mist', 0, 8, 0.1, (v) => { U.uDrMistH.value = v; });
    rng('Rim glow', 'rim', 0, 1.5, 0.05, (v) => { U.uDrRim.value = v; });
    rng('Paper grain', 'grain', 0, 0.12, 0.005, (v) => { postMat.uniforms.uGrain.value = v; });
    // Film: play a shot script in-game (scripted actors, cinema camera, film grade). Tap the frame to stop.
    const fl = document.createElement('label'); fl.innerHTML = '<span>Film</span>';
    const fs = document.createElement('select');
    const fb = document.createElement('button'); fb.type = 'button'; fb.textContent = '🎬 Shoot'; fb.style.cssText = 'grid-column:1/4;min-height:32px;margin-top:2px';
    const fillFilms = () => { const f = window.__kesarganjFilm; if (!f || fs.options.length) return; for (const [k, v] of Object.entries(f.scripts)) fs.append(new Option(v.title || k, k)); };
    fb.onclick = () => {
      const f = window.__kesarganjFilm; if (!f) return; fillFilms();
      if (!f.ready) { fb.textContent = 'Cast still loading…'; setTimeout(() => { fb.textContent = '🎬 Shoot'; }, 1500); return; }
      f.play(fs.value || Object.keys(f.scripts)[0]); setOpen(false);
      const stopper = (e) => { if (e.target.closest && e.target.closest('#dream-toggle')) return; f.stop(); removeEventListener('pointerdown', stopper, true); };
      setTimeout(() => addEventListener('pointerdown', stopper, true), 400);
    };
    fs.onfocus = fillFilms; setTimeout(fillFilms, 1500);
    fl.append(fs); dr.append(fl, fb);
    const st = document.createElement('div'); st.className = 'stat'; dr.append(st);
    setInterval(() => { st.textContent = `${stats.calls} draws · ${(stats.tris / 1000).toFixed(0)}k tris · ${(stats.scale * 100).toFixed(0)}% res`; }, 500);
    if (qs.get('hud') === '0') { tog.hidden = true; fpsBadge.hidden = true; }
    document.body.append(fpsBadge, tog, dr);
  }

  if (typeof window !== 'undefined') window.__kesarganjDream = { S, stats, patchScene, PALETTES, ROLE_GRADE, setOn, resolvePalette, setZoom, get zoom() { return zoomTarget; }, U, roleU, postMat, renderer, refs, glowMat, get abyss() { return abyss; } };
  const castBudget = { count: 4, dist: 45 };
  // Film mode: same lighting prep, scene rendered into the caller's (depth-textured) target.
  function renderFilm(scenePass, cam, dt, time, glow, eye, target) {
    prepare(cam, dt, time, glow, eye, true);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scenePass, cam);
    stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
    renderer.setRenderTarget(null);
  }
  return { init, applyPalette, placeCamera, render, renderFilm, setOn, get S() { return S; }, get U() { return U; }, get on() { return S.on; }, get weather() { return S.weather; }, get isDiorama() { return S.on && zoom > 0.5; }, stats, castBudget };
}
