// Central environment, quality presets, 4-TOD curves, painterly tuning, and performance telemetry.
// Plain script module (no import/export or closing script tags) bundled by pack.py and lookdev_server.py.

const KESARGANJ_QUALITY_PRESETS = Object.freeze({
  low: Object.freeze({
    name: 'low',
    shadowMapSize: 512,
    shadowUpdateInterval: 8,
    pixelRatioCap: 0.75,
    maxRenderWidth: 800,
    foliageDensity: 0.30,
    grassDistance: 26,
    treeCardLod: 0.40,
    ambientParticles: 80,
    bloomEnabled: false,
    aoQuality: 'off',
    postAA: 'none',
    anisotropyCap: 1,
    waterDetail: 'low',
  }),
  medium: Object.freeze({
    name: 'medium',
    shadowMapSize: 1024,
    shadowUpdateInterval: 4,
    pixelRatioCap: 1.0,
    maxRenderWidth: 1024,
    foliageDensity: 0.65,
    grassDistance: 44,
    treeCardLod: 0.70,
    ambientParticles: 160,
    bloomEnabled: true,
    aoQuality: 'low',
    postAA: 'fxaa',
    anisotropyCap: 2,
    waterDetail: 'medium',
  }),
  high: Object.freeze({
    name: 'high',
    shadowMapSize: 1536,
    shadowUpdateInterval: 2,
    pixelRatioCap: 1.25,
    maxRenderWidth: 1280,
    foliageDensity: 1.0,
    grassDistance: 68,
    treeCardLod: 1.0,
    ambientParticles: 260,
    bloomEnabled: true,
    aoQuality: 'medium',
    postAA: 'fxaa',
    anisotropyCap: 4,
    waterDetail: 'high',
  }),
  cinematic: Object.freeze({
    name: 'cinematic',
    shadowMapSize: 2048,
    shadowUpdateInterval: 1,
    pixelRatioCap: 1.5,
    maxRenderWidth: 1600,
    foliageDensity: 1.35,
    grassDistance: 95,
    treeCardLod: 1.35,
    ambientParticles: 420,
    bloomEnabled: true,
    aoQuality: 'high',
    postAA: 'smaa',
    anisotropyCap: 8,
    waterDetail: 'cinematic',
  }),
});

const KESARGANJ_TOD_KEYFRAMES = [
  {
    id: 'midnight',
    h: 0.0,
    horizon: 0x111a2c,
    zenith: 0x060b16,
    fog: 0x162238,
    fogDensity: 0.0052,
    sunColor: 0x7e9cd6,
    sunIntensity: 0.34,
    ambientColor: 0x2e456e,
    ambientGround: 0x1c2536,
    ambientIntensity: 0.58,
    bounceIntensity: 0.22,
    bloomStrength: 0.34,
    sunset: 0.0,
    night: 1.0,
    mist: 0.72,
    sunElev: 0.36,
    sunAz: 0.82,
    lanternGlow: 1.0,
  },
  {
    id: 'dawn',
    h: 5.9,
    horizon: 0xf2c9b0,
    zenith: 0x6c90c4,
    fog: 0xead4c4,
    fogDensity: 0.0072,
    sunColor: 0xffb474,
    sunIntensity: 2.25,
    ambientColor: 0xb8c4e4,
    ambientGround: 0x8c6d52,
    ambientIntensity: 1.36,
    bounceIntensity: 0.48,
    bloomStrength: 0.32,
    sunset: 0.92,
    night: 0.18,
    mist: 1.0,
    sunElev: 0.20,
    sunAz: -0.92,
    lanternGlow: 0.52,
  },
  {
    id: 'morning',
    h: 7.0,
    horizon: 0xebd7c4,
    zenith: 0x729fd0,
    fog: 0xe4dacb,
    fogDensity: 0.0056,
    sunColor: 0xffd7a4,
    sunIntensity: 2.65,
    ambientColor: 0xadc8eb,
    ambientGround: 0x9b7757,
    ambientIntensity: 1.42,
    bounceIntensity: 0.52,
    bloomStrength: 0.26,
    sunset: 0.48,
    night: 0.0,
    mist: 0.78,
    sunElev: 0.36,
    sunAz: -0.68,
    lanternGlow: 0.14,
  },
  {
    id: 'midmorning',
    h: 9.2,
    horizon: 0xe2eaf0,
    zenith: 0x76a8d6,
    fog: 0xdce8f0,
    fogDensity: 0.0044,
    sunColor: 0xffe6bd,
    sunIntensity: 2.90,
    ambientColor: 0xa4ccf2,
    ambientGround: 0xa87c54,
    ambientIntensity: 1.46,
    bounceIntensity: 0.54,
    bloomStrength: 0.23,
    sunset: 0.16,
    night: 0.0,
    mist: 0.48,
    sunElev: 0.58,
    sunAz: -0.35,
    lanternGlow: 0.0,
  },
  {
    id: 'afternoon',
    h: 14.5,
    horizon: 0xdbe6ec,
    zenith: 0x6ea0cf,
    fog: 0xdbe6ec,
    fogDensity: 0.0036,
    sunColor: 0xfff0d4,
    sunIntensity: 3.05,
    ambientColor: 0x9bc8f2,
    ambientGround: 0xb07c54,
    ambientIntensity: 1.48,
    bounceIntensity: 0.56,
    bloomStrength: 0.26,
    sunset: 0.0,
    night: 0.0,
    mist: 0.26,
    sunElev: 0.76,
    sunAz: 0.42,
    lanternGlow: 0.0,
  },
  {
    id: 'golden_hero',
    h: 17.0,
    horizon: 0xf6c595,
    zenith: 0x7390c2,
    fog: 0xf0c69c,
    fogDensity: 0.0050,
    sunColor: 0xffc97a,
    sunIntensity: 2.95,
    ambientColor: 0x8ea6d8,
    ambientGround: 0x6b5a52,
    ambientIntensity: 1.38,
    bounceIntensity: 0.54,
    bloomStrength: 0.36,
    sunset: 0.82,
    night: 0.06,
    mist: 0.88,
    sunElev: 0.24,
    sunAz: -0.98,
    lanternGlow: 0.48,
  },
  {
    id: 'evening',
    h: 17.75,
    horizon: 0xf4a878,
    zenith: 0x4c6ca6,
    fog: 0xe8ad88,
    fogDensity: 0.0056,
    sunColor: 0xff9b54,
    sunIntensity: 2.58,
    ambientColor: 0xc29ec4,
    ambientGround: 0x8e5d46,
    ambientIntensity: 1.34,
    bounceIntensity: 0.48,
    bloomStrength: 0.36,
    sunset: 1.0,
    night: 0.18,
    mist: 0.70,
    sunElev: 0.18,
    sunAz: 1.32,
    lanternGlow: 0.64,
  },
  {
    id: 'dusk',
    h: 19.4,
    horizon: 0x3a406b,
    zenith: 0x141b36,
    fog: 0x2e385c,
    fogDensity: 0.0060,
    sunColor: 0x9890d2,
    sunIntensity: 0.62,
    ambientColor: 0x4d5e94,
    ambientGround: 0x2a314a,
    ambientIntensity: 0.76,
    bounceIntensity: 0.28,
    bloomStrength: 0.36,
    sunset: 0.42,
    night: 0.80,
    mist: 0.86,
    sunElev: 0.16,
    sunAz: 1.68,
    lanternGlow: 0.94,
  },
  {
    id: 'night',
    h: 21.5,
    horizon: 0x131d2e,
    zenith: 0x070d1a,
    fog: 0x172338,
    fogDensity: 0.0052,
    sunColor: 0x84a2dc,
    sunIntensity: 0.38,
    ambientColor: 0x314975,
    ambientGround: 0x1c2536,
    ambientIntensity: 0.60,
    bounceIntensity: 0.22,
    bloomStrength: 0.34,
    sunset: 0.04,
    night: 0.98,
    mist: 0.74,
    sunElev: 0.34,
    sunAz: 0.95,
    lanternGlow: 1.0,
  },
  {
    id: 'midnight_wrap',
    h: 24.0,
    horizon: 0x111a2c,
    zenith: 0x060b16,
    fog: 0x162238,
    fogDensity: 0.0052,
    sunColor: 0x7e9cd6,
    sunIntensity: 0.34,
    ambientColor: 0x2e456e,
    ambientGround: 0x1c2536,
    ambientIntensity: 0.58,
    bounceIntensity: 0.22,
    bloomStrength: 0.34,
    sunset: 0.0,
    night: 1.0,
    mist: 0.72,
    sunElev: 0.36,
    sunAz: 0.82,
    lanternGlow: 1.0,
  },
];

function detectHardwareQualityPreset() {
  if (typeof navigator === 'undefined') return 'high';
  const ua = String(navigator.userAgent || '');
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const cores = Number(navigator.hardwareConcurrency) || 4;
  const mem = Number(navigator.deviceMemory) || 8;

  if (typeof document !== 'undefined') {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
        if (/SwiftShader|llvmpipe|Software|Microsoft Basic/i.test(rendererStr)) {
          return 'low';
        }
        if (/Intel.*(UHD|HD|Iris)|Mali|Adreno\s*[345]/i.test(rendererStr)) {
          return 'medium';
        }
      }
    } catch {}
  }

  if (isMobile || cores <= 2 || mem <= 2) return 'low';
  if (cores <= 4 || mem <= 4) return 'medium';
  return 'high';
}

const KESARGANJ_TOD_PRESETS = Object.freeze({
  morning: 7.0,
  afternoon: 14.5,
  golden_hero: 17.0,
  evening: 17.75,
  night: 21.5,
});

function resolveTodValue(nameOrHours, fallback = 14.5) {
  if (typeof nameOrHours === 'string') {
    const k = nameOrHours.trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(KESARGANJ_TOD_PRESETS, k)) {
      return KESARGANJ_TOD_PRESETS[k];
    }
    const parsed = Number(k);
    if (Number.isFinite(parsed)) return ((parsed % 24) + 24) % 24;
  }
  if (Number.isFinite(nameOrHours)) return ((nameOrHours % 24) + 24) % 24;
  return fallback;
}

function readTodQueryParam() {
  if (typeof location === 'undefined' || !location.search) return null;
  try {
    const params = new URLSearchParams(location.search);
    const raw = params.get('tod');
    if (!raw) return null;
    const resolved = resolveTodValue(raw, NaN);
    return Number.isFinite(resolved) ? resolved : null;
  } catch {
    return null;
  }
}

function readQualityQueryParam() {
  if (typeof location === 'undefined' || !location.search) return null;
  try {
    const params = new URLSearchParams(location.search);
    const q = (params.get('quality') || '').trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(KESARGANJ_QUALITY_PRESETS, q) ? q : null;
  } catch {
    return null;
  }
}

function lerpHexColor(hexA, hexB, t, outColor) {
  const ar = (hexA >> 16) & 255;
  const ag = (hexA >> 8) & 255;
  const ab = hexA & 255;
  const br = (hexB >> 16) & 255;
  const bg = (hexB >> 8) & 255;
  const bb = hexB & 255;
  const r = (ar + (br - ar) * t) / 255;
  const g = (ag + (bg - ag) * t) / 255;
  const b = (ab + (bb - ab) * t) / 255;
  if (outColor && typeof outColor.setRGB === 'function') {
    if (typeof THREE !== 'undefined' && THREE.SRGBColorSpace) {
      outColor.setRGB(r, g, b, THREE.SRGBColorSpace);
    } else {
      outColor.setRGB(r, g, b);
    }
    return outColor;
  }
  return [r, g, b];
}

function sampleKesarganjTod(todHours, out = null) {
  const h = ((Number.isFinite(todHours) ? todHours : 14.5) % 24 + 24) % 24;
  let idx = 0;
  while (idx < KESARGANJ_TOD_KEYFRAMES.length - 2 && KESARGANJ_TOD_KEYFRAMES[idx + 1].h < h) {
    idx++;
  }
  const a = KESARGANJ_TOD_KEYFRAMES[idx];
  const b = KESARGANJ_TOD_KEYFRAMES[idx + 1];
  const span = Math.max(1e-4, b.h - a.h);
  const rawT = Math.min(1, Math.max(0, (h - a.h) / span));
  const f = rawT * rawT * (3 - 2 * rawT);

  const res = out || {
    horizon: new THREE.Color(),
    zenith: new THREE.Color(),
    fog: new THREE.Color(),
    sunColor: new THREE.Color(),
    ambientColor: new THREE.Color(),
    ambientGround: new THREE.Color(),
  };

  lerpHexColor(a.horizon, b.horizon, f, res.horizon);
  lerpHexColor(a.zenith, b.zenith, f, res.zenith);
  lerpHexColor(a.fog, b.fog, f, res.fog);
  lerpHexColor(a.sunColor, b.sunColor, f, res.sunColor);
  lerpHexColor(a.ambientColor, b.ambientColor, f, res.ambientColor);
  lerpHexColor(a.ambientGround, b.ambientGround, f, res.ambientGround);

  res.tod = h;
  res.fogDensity = a.fogDensity + (b.fogDensity - a.fogDensity) * f;
  res.sunIntensity = a.sunIntensity + (b.sunIntensity - a.sunIntensity) * f;
  res.ambientIntensity = a.ambientIntensity + (b.ambientIntensity - a.ambientIntensity) * f;
  res.bounceIntensity = a.bounceIntensity + (b.bounceIntensity - a.bounceIntensity) * f;
  res.bloomStrength = a.bloomStrength + (b.bloomStrength - a.bloomStrength) * f;
  res.sunset = a.sunset + (b.sunset - a.sunset) * f;
  res.night = a.night + (b.night - a.night) * f;
  res.mist = a.mist + (b.mist - a.mist) * f;
  res.sunElev = a.sunElev + (b.sunElev - a.sunElev) * f;
  res.sunAz = a.sunAz + (b.sunAz - a.sunAz) * f;
  res.lanternGlow = a.lanternGlow + (b.lanternGlow - a.lanternGlow) * f;
  return res;
}

function createEnvConfig(initialQuality = null) {
  const urlQuality = readQualityQueryParam();
  const normalizedInit = typeof initialQuality === 'string' ? initialQuality.trim().toLowerCase() : null;
  const resolvedQuality =
    urlQuality ||
    (normalizedInit && Object.prototype.hasOwnProperty.call(KESARGANJ_QUALITY_PRESETS, normalizedInit)
      ? normalizedInit
      : null) ||
    detectHardwareQualityPreset();

  const listeners = new Set();

  function buildDefaults(presetName) {
    const preset = { ...KESARGANJ_QUALITY_PRESETS[presetName] };
    return {
      quality: presetName,
      preset,
      tod: 14.5,
      todCurves: {
        morning: KESARGANJ_TOD_PRESETS.morning,
        afternoon: KESARGANJ_TOD_PRESETS.afternoon,
        golden_hero: KESARGANJ_TOD_PRESETS.golden_hero,
        evening: KESARGANJ_TOD_PRESETS.evening,
        night: KESARGANJ_TOD_PRESETS.night,
        presets: KESARGANJ_TOD_PRESETS,
        keyframes: KESARGANJ_TOD_KEYFRAMES,
      },
      wind: {
        dirAngle: 0.42, // radians in XY ground plane (Z-up)
        baseStrength: 0.36,
        gustStrength: 0.48,
        gustFreq: 0.62,
        gustSpeed: 3.4,
        turbulence: 0.28,
        flutterFreq: 4.8,
        verticalLift: 0.14,
      },
      atmosphere: {
        fogScale: 0.78,
        fogDensityMult: 1.0,
        aerialPerspective: 0.85,
        sunScatter: 1.0,
        horizonHaze: 0.82,
        mistOpacity: 1.0,
        cloudDriftSpeed: 0.008,
        skySaturation: 1.04,
      },
      painterly: {
        // Eliminates heavy cartoon ink outlines & cel posterization; soft volumetric painterly lighting
        normalInk: 0.0,
        inkStrength: 0.0,
        lumaEdgeStrength: 0.03,
        inkJitter: 0.35,
        inkDist: 56.0,
        inkColor: [0.22, 0.20, 0.27],
        pigmentPool: 0.12,
        gouacheSteps: 0.0,
        paperGrain: 0.03,
        paperRelief: 0.05,
        feltGrain: 0.08,
        sssStrength: 0.68,
        shadowCool: 0.42,
        paperTint: [1.01, 0.99, 0.96],
        bloomStrength: preset.bloomEnabled ? 0.34 : 0.0,
        vibrance: 1.12,
        sunWarmth: 1.10,
        texColorPreserve: 0.58,
        bumpMult: 0.85,
        weatheringStrength: 0.72,
        mossBlend: 0.74,
      },
      vegetation: {
        foliageDensity: preset.foliageDensity,
        grassDistance: preset.grassDistance,
        treeCardLod: preset.treeCardLod,
        ambientParticles: preset.ambientParticles,
        grassBladeScale: 1.0,
        flowerDensity: preset.foliageDensity,
        canopyCardScale: 1.0,
        swayMultiplier: 1.0,
        alphaTest: 0.42,
      },
    };
  }

  const state = buildDefaults(resolvedQuality);
  const urlTod = readTodQueryParam();
  if (urlTod !== null) state.tod = urlTod;

  function notify(reason = 'update') {
    for (const fn of listeners) {
      try {
        fn(api, reason);
      } catch {}
    }
  }

  function applyQuality(name) {
    const key = String(name || '').trim().toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(KESARGANJ_QUALITY_PRESETS, key)) {
      return false;
    }
    const preset = { ...KESARGANJ_QUALITY_PRESETS[key] };
    state.quality = key;
    state.preset = preset;
    state.vegetation.foliageDensity = preset.foliageDensity;
    state.vegetation.grassDistance = preset.grassDistance;
    state.vegetation.treeCardLod = preset.treeCardLod;
    state.vegetation.ambientParticles = preset.ambientParticles;
    state.vegetation.flowerDensity = preset.foliageDensity;
    state.painterly.bloomStrength = preset.bloomEnabled ? 0.34 : 0.0;
    notify('quality');
    return true;
  }

  function setParam(path, value) {
    const parts = String(path || '').split('.').filter(Boolean);
    if (!parts.length) return false;
    let cur = state;
    for (let i = 0; i < parts.length - 1; i++) {
      if (cur[parts[i]] === null || typeof cur[parts[i]] !== 'object') return false;
      cur = cur[parts[i]];
    }
    const leaf = parts[parts.length - 1];
    if (!(leaf in cur)) return false;
    cur[leaf] = value;
    notify('param:' + path);
    return true;
  }

  function inspect() {
    return {
      quality: state.quality,
      preset: { ...state.preset },
      tod: state.tod,
      wind: { ...state.wind },
      atmosphere: { ...state.atmosphere },
      painterly: {
        ...state.painterly,
        inkColor: [...state.painterly.inkColor],
        paperTint: [...state.painterly.paperTint],
      },
      vegetation: { ...state.vegetation },
    };
  }

  const api = {
    get quality() { return state.quality; },
    get preset() { return state.preset; },
    get tod() { return state.tod; },
    set tod(v) { state.tod = Number.isFinite(v) ? v : state.tod; },
    get todCurves() { return state.todCurves; },
    get wind() { return state.wind; },
    get atmosphere() { return state.atmosphere; },
    get painterly() { return state.painterly; },
    get vegetation() { return state.vegetation; },
    getPreset(name = state.quality) {
      return KESARGANJ_QUALITY_PRESETS[name] || state.preset;
    },
    setQuality: applyQuality,
    setTod(nameOrHours) {
      const next = resolveTodValue(nameOrHours, NaN);
      if (!Number.isFinite(next)) return false;
      state.tod = next;
      notify('tod');
      return true;
    },
    setParam,
    sampleTod(todHours = state.tod, out = null) {
      return sampleKesarganjTod(resolveTodValue(todHours, state.tod), out);
    },
    applyOverrides(patch) {
      if (!patch || typeof patch !== 'object') return;
      for (const group of ['wind', 'atmosphere', 'painterly', 'vegetation']) {
        if (patch[group] && typeof patch[group] === 'object') {
          Object.assign(state[group], patch[group]);
        }
      }
      if (typeof patch.quality === 'string') applyQuality(patch.quality);
      if (Number.isFinite(patch.tod)) state.tod = patch.tod;
      notify('overrides');
    },
    onChange(fn) {
      if (typeof fn === 'function') listeners.add(fn);
      return () => listeners.delete(fn);
    },
    inspect,
    reset() {
      const fresh = buildDefaults(state.quality);
      Object.assign(state.wind, fresh.wind);
      Object.assign(state.atmosphere, fresh.atmosphere);
      Object.assign(state.painterly, fresh.painterly);
      Object.assign(state.vegetation, fresh.vegetation);
      notify('reset');
    },
  };

  if (typeof window !== 'undefined') {
    window.__kesarganjEnv = {
      get quality() { return api.quality; },
      get tod() { return api.tod; },
      presets: Object.keys(KESARGANJ_QUALITY_PRESETS),
      todPresets: { ...KESARGANJ_TOD_PRESETS },
      setQuality: (name) => api.setQuality(name),
      setTod: (nameOrHours) => api.setTod(nameOrHours),
      getPreset: (name) => api.getPreset(name),
      setParam: (path, value) => api.setParam(path, value),
      inspect: () => api.inspect(),
      reset: () => api.reset(),
      config: api,
    };
  }

  return api;
}

function createPerfTracker(renderer = null, envConfig = null) {
  const windowSize = 120;
  const samples = new Float32Array(windowSize);
  const sortedScratch = new Float32Array(windowSize);
  let writeIdx = 0;
  let sampleCount = 0;
  let lastTimestampMs = null;
  let frameCount = 0;

  const perfSnapshot = {
    rollingFps: 60,
    avgFrameMs: 16.67,
    p95FrameMs: 16.67,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    qualityPreset: envConfig ? envConfig.quality : 'high',
    frameCount: 0,
  };

  function recordFrame(frameMs, nowMs = null) {
    if (!Number.isFinite(frameMs) || frameMs <= 0) return perfSnapshot;
    const clampedMs = Math.min(250, Math.max(0.25, frameMs));
    samples[writeIdx] = clampedMs;
    writeIdx = (writeIdx + 1) % windowSize;
    if (sampleCount < windowSize) sampleCount++;
    frameCount++;

    let sum = 0;
    for (let i = 0; i < sampleCount; i++) {
      const v = samples[i];
      sum += v;
      sortedScratch[i] = v;
    }
    const view = sortedScratch.subarray(0, sampleCount);
    view.sort();
    const avgMs = sum / sampleCount;
    const p95Idx = Math.min(sampleCount - 1, Math.max(0, Math.ceil(sampleCount * 0.95) - 1));
    const p95Ms = view[p95Idx];

    perfSnapshot.avgFrameMs = Math.round(avgMs * 100) / 100;
    perfSnapshot.p95FrameMs = Math.round(p95Ms * 100) / 100;
    perfSnapshot.rollingFps = Math.round((1000 / Math.max(avgMs, 0.001)) * 10) / 10;
    perfSnapshot.frameCount = frameCount;
    perfSnapshot.qualityPreset = envConfig ? envConfig.quality : perfSnapshot.qualityPreset;

    if (renderer && renderer.info) {
      const rInfo = renderer.info.render || {};
      const mInfo = renderer.info.memory || {};
      perfSnapshot.drawCalls = rInfo.calls || 0;
      perfSnapshot.triangles = rInfo.triangles || 0;
      perfSnapshot.geometries = mInfo.geometries || 0;
      perfSnapshot.textures = mInfo.textures || 0;
    }
    if (nowMs !== null) lastTimestampMs = nowMs;
    return perfSnapshot;
  }

  function tick(nowMs = (typeof performance !== 'undefined' ? performance.now() : Date.now())) {
    if (lastTimestampMs === null) {
      lastTimestampMs = nowMs;
      return perfSnapshot;
    }
    const delta = nowMs - lastTimestampMs;
    lastTimestampMs = nowMs;
    return recordFrame(delta, nowMs);
  }

  function endFrame(frameStartMs = null) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (frameStartMs !== null) {
      return recordFrame(now - frameStartMs, now);
    }
    return tick(now);
  }

  function reset() {
    writeIdx = 0;
    sampleCount = 0;
    lastTimestampMs = null;
    frameCount = 0;
    perfSnapshot.rollingFps = 60;
    perfSnapshot.avgFrameMs = 16.67;
    perfSnapshot.p95FrameMs = 16.67;
    perfSnapshot.frameCount = 0;
  }

  if (typeof window !== 'undefined') {
    window.__kesarganjPerf = perfSnapshot;
    if (!window.__kesarganjEnv && envConfig) {
      window.__kesarganjEnv = {
        get quality() { return envConfig.quality; },
        presets: Object.keys(KESARGANJ_QUALITY_PRESETS),
        setQuality: (name) => envConfig.setQuality(name),
        getPreset: (name) => envConfig.getPreset(name),
        setParam: (path, value) => envConfig.setParam(path, value),
        inspect: () => envConfig.inspect(),
        reset: () => envConfig.reset(),
        config: envConfig,
      };
    }
  }

  return {
    snapshot: perfSnapshot,
    tick,
    beginFrame() {
      return typeof performance !== 'undefined' ? performance.now() : Date.now();
    },
    endFrame,
    recordFrame,
    reset,
    getSnapshot() {
      return { ...perfSnapshot };
    },
  };
}
