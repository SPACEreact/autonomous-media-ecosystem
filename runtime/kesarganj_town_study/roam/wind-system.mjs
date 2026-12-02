// Global Z-up wind system: travelling gust controller, GPU vertex shader injection, and CPU wind sampler.
// Plain script module (no import/export or closing script tags) bundled by pack.py and lookdev_server.py.

function makeWindVec2(x, y) {
  if (typeof THREE !== 'undefined' && typeof THREE.Vector2 === 'function') {
    return new THREE.Vector2(x, y);
  }
  return {
    x,
    y,
    set(nx, ny) {
      this.x = nx;
      this.y = ny;
      return this;
    },
  };
}

function resolveWindParams(envConfig) {
  const w = envConfig && envConfig.wind ? envConfig.wind : null;
  const dirAngle = w && Number.isFinite(w.dirAngle) ? w.dirAngle : 0.42;
  const baseStrength = w && Number.isFinite(w.baseStrength) ? w.baseStrength : 0.36;
  const gustStrength = w && Number.isFinite(w.gustStrength) ? w.gustStrength : 0.48;
  const gustFreq = w && Number.isFinite(w.gustFreq) ? w.gustFreq : 0.62;
  const gustSpeed = w && Number.isFinite(w.gustSpeed) ? w.gustSpeed : 3.4;
  const turbulence = w && Number.isFinite(w.turbulence) ? w.turbulence : 0.28;
  const flutterFreq = w && Number.isFinite(w.flutterFreq) ? w.flutterFreq : 4.8;
  const verticalLift = w && Number.isFinite(w.verticalLift) ? w.verticalLift : 0.14;
  const vegMult =
    envConfig && envConfig.vegetation && Number.isFinite(envConfig.vegetation.swayMultiplier)
      ? envConfig.vegetation.swayMultiplier
      : 1.0;

  return {
    dirAngle,
    dirX: Math.cos(dirAngle),
    dirY: Math.sin(dirAngle),
    baseStrength: Math.max(0, baseStrength * vegMult),
    gustStrength: Math.max(0, gustStrength * vegMult),
    gustFreq: Math.max(0.05, gustFreq),
    gustSpeed,
    turbulence: Math.max(0, turbulence),
    flutterFreq: Math.max(0.1, flutterFreq),
    verticalLift,
  };
}

function createWindController(envConfig = null) {
  const init = resolveWindParams(envConfig);

  const uniforms = {
    uWindTime: { value: 0.0 },
    uWindDir: { value: makeWindVec2(init.dirX, init.dirY) },
    uWindStrength: { value: init.baseStrength },
    uWindGust: { value: init.gustStrength },
    uWindFreq: { value: init.gustFreq },
    uWindTurbulence: { value: init.turbulence },
  };

  let simTime = 0.0;
  let lastWallTime = null;
  let smoothStrength = init.baseStrength;
  let smoothGust = init.gustStrength;
  let smoothFreq = init.gustFreq;
  let smoothTurb = init.turbulence;
  let smoothDirX = init.dirX;
  let smoothDirY = init.dirY;
  let manualAngleOffset = 0.0;

  function update(time = null, dt = null) {
    const p = resolveWindParams(envConfig);
    let stepDt = 1 / 60;
    if (Number.isFinite(dt) && dt >= 0) {
      stepDt = Math.min(0.15, dt);
    } else if (Number.isFinite(time) && lastWallTime !== null) {
      stepDt = Math.min(0.15, Math.max(0, time - lastWallTime));
    }
    if (Number.isFinite(time)) {
      lastWallTime = time;
      simTime = time;
    } else {
      simTime += stepDt;
    }

    const alpha = 1.0 - Math.exp(-4.5 * Math.max(stepDt, 1e-4));
    const targetAngle = p.dirAngle + manualAngleOffset;
    const tDirX = Math.cos(targetAngle);
    const tDirY = Math.sin(targetAngle);

    smoothDirX += (tDirX - smoothDirX) * alpha;
    smoothDirY += (tDirY - smoothDirY) * alpha;
    const dLen = Math.hypot(smoothDirX, smoothDirY) || 1.0;
    uniforms.uWindDir.value.set(smoothDirX / dLen, smoothDirY / dLen);

    // Travelling macro gust envelope modulates instantaneous gust energy smoothly
    const gustPulse =
      0.55 +
      0.30 * Math.sin(simTime * p.gustFreq * 0.78) +
      0.15 * Math.cos(simTime * p.gustFreq * 1.43 + 0.9);
    const targetStrength = p.baseStrength;
    const targetGust = p.gustStrength * Math.max(0.15, gustPulse);

    smoothStrength += (targetStrength - smoothStrength) * alpha;
    smoothGust += (targetGust - smoothGust) * alpha;
    smoothFreq += (p.gustFreq - smoothFreq) * alpha;
    smoothTurb += (p.turbulence - smoothTurb) * alpha;

    uniforms.uWindTime.value = simTime * Math.max(0.25, p.gustSpeed * 0.35);
    uniforms.uWindStrength.value = smoothStrength;
    uniforms.uWindGust.value = smoothGust;
    uniforms.uWindFreq.value = smoothFreq;
    uniforms.uWindTurbulence.value = smoothTurb;

    return uniforms;
  }

  function setDirection(angleRad) {
    if (!Number.isFinite(angleRad)) return;
    if (envConfig && envConfig.wind) {
      envConfig.wind.dirAngle = angleRad;
      manualAngleOffset = 0.0;
    } else {
      manualAngleOffset = angleRad - init.dirAngle;
    }
  }

  function sample(x, y, z, time = simTime) {
    return sampleWind(x, y, z, time, envConfig);
  }

  return {
    uniforms,
    update,
    setDirection,
    sampleWind: sample,
    getUniforms() {
      return uniforms;
    },
    get time() {
      return simTime;
    },
  };
}

function sampleWind(x, y, z, time = 0, envConfig = null) {
  const px = Number.isFinite(x) ? x : 0;
  const py = Number.isFinite(y) ? y : 0;
  const pz = Number.isFinite(z) ? z : 0;
  const t = Number.isFinite(time) ? time : 0;
  const p = resolveWindParams(envConfig);

  // Z-up: primary flow lies in XY ground plane
  const along = px * p.dirX + py * p.dirY;
  const cross = -px * p.dirY + py * p.dirX;

  const wavePhase = along * 0.14 - t * p.gustSpeed * 0.55;
  const crossPhase = cross * 0.19 + t * p.gustFreq * 0.85;

  const macroGust =
    0.5 +
    0.5 * Math.sin(wavePhase + 0.65 * Math.sin(crossPhase * 0.5));
  const secondaryGust =
    0.5 +
    0.5 * Math.cos(along * 0.31 - t * p.gustSpeed * 0.92 + cross * 0.23);

  const heightGain = 0.72 + 0.35 * Math.min(2.0, Math.max(0.0, pz * 0.08));
  const speedMag =
    (p.baseStrength + p.gustStrength * (0.65 * macroGust + 0.35 * secondaryGust)) *
    heightGain;

  const turbX =
    Math.sin(px * 0.73 + pz * 0.91 + t * 2.1) *
    Math.cos(py * 0.67 - t * 1.7);
  const turbY =
    Math.cos(py * 0.79 + pz * 0.83 - t * 1.9) *
    Math.sin(px * 0.61 + t * 1.4);
  const turbZ =
    Math.sin(along * 0.48 + cross * 0.52 + t * 2.45) * 0.65 +
    Math.cos(pz * 1.15 - t * 1.65) * 0.35;

  const wx = p.dirX * speedMag + turbX * p.turbulence * 0.55;
  const wy = p.dirY * speedMag + turbY * p.turbulence * 0.55;
  const wz = (p.verticalLift * (macroGust - 0.35) + turbZ * p.turbulence * 0.42) * heightGain;

  return [
    Number.isFinite(wx) ? wx : 0,
    Number.isFinite(wy) ? wy : 0,
    Number.isFinite(wz) ? wz : 0,
  ];
}

const KW_FALLBACK_UNIFORMS = {
  uWindTime: { value: 0.0 },
  uWindDir: { value: makeWindVec2(Math.cos(0.42), Math.sin(0.42)) },
  uWindStrength: { value: 0.36 },
  uWindGust: { value: 0.48 },
  uWindFreq: { value: 0.62 },
  uWindTurbulence: { value: 0.28 },
};

function injectGlobalWind(shader, opts = {}) {
  if (!shader || typeof shader.vertexShader !== 'string') return shader;

  const uniformsSource =
    (opts.controller && opts.controller.uniforms) ||
    opts.uniforms ||
    KW_FALLBACK_UNIFORMS;

  shader.uniforms = shader.uniforms || {};
  shader.uniforms.uWindTime = uniformsSource.uWindTime;
  shader.uniforms.uWindDir = uniformsSource.uWindDir;
  shader.uniforms.uWindStrength = uniformsSource.uWindStrength;
  shader.uniforms.uWindGust = uniformsSource.uWindGust;
  shader.uniforms.uWindFreq = uniformsSource.uWindFreq;
  shader.uniforms.uWindTurbulence = uniformsSource.uWindTurbulence;

  const strength = Number.isFinite(opts.strength) ? opts.strength : 1.0;
  const stiffness = Math.max(0.0, Number.isFinite(opts.stiffness) ? opts.stiffness : 0.35);
  const flex = 1.0 / (1.0 + stiffness);
  const flutter = Number.isFinite(opts.flutter) ? opts.flutter : 0.25;
  const rootZ = Number.isFinite(opts.rootZ) ? opts.rootZ : 0.0;
  const heightScale = Math.max(0.001, Number.isFinite(opts.heightScale) ? opts.heightScale : 1.0);
  const heightExponent = Math.max(0.5, Number.isFinite(opts.heightExponent) ? opts.heightExponent : 2.0);
  const gustScale = Number.isFinite(opts.gustScale) ? opts.gustScale : 0.16;
  const turbulenceScale = Number.isFinite(opts.turbulenceScale) ? opts.turbulenceScale : 1.0;
  const bendZFactor = Number.isFinite(opts.bendZFactor) ? opts.bendZFactor : 0.18;
  const heightAttr = opts.heightAttr || null;
  const phaseAttr = opts.phaseAttr || null;
  const instanced = Boolean(opts.instanced);

  const attrDecls = [];
  if (heightAttr === 'aSway' && !/\battribute\s+float\s+aSway\b/.test(shader.vertexShader)) {
    attrDecls.push('attribute float aSway;');
  } else if (
    heightAttr &&
    heightAttr !== 'uv.y' &&
    heightAttr !== 'aSway' &&
    !/[^a-zA-Z0-9_]/.test(heightAttr) &&
    !new RegExp('\\battribute\\s+float\\s+' + heightAttr + '\\b').test(shader.vertexShader)
  ) {
    attrDecls.push(`attribute float ${heightAttr};`);
  }
  if (
    phaseAttr &&
    !/[^a-zA-Z0-9_]/.test(phaseAttr) &&
    !new RegExp('\\battribute\\s+\\w+\\s+' + phaseAttr + '\\b').test(shader.vertexShader)
  ) {
    attrDecls.push(`attribute float ${phaseAttr};`);
  }

  const uniformDecls = [];
  if (!/\buniform\s+float\s+uWindTime\b/.test(shader.vertexShader)) uniformDecls.push('uniform float uWindTime;');
  if (!/\buniform\s+vec2\s+uWindDir\b/.test(shader.vertexShader)) uniformDecls.push('uniform vec2 uWindDir;');
  if (!/\buniform\s+float\s+uWindStrength\b/.test(shader.vertexShader)) uniformDecls.push('uniform float uWindStrength;');
  if (!/\buniform\s+float\s+uWindGust\b/.test(shader.vertexShader)) uniformDecls.push('uniform float uWindGust;');
  if (!/\buniform\s+float\s+uWindFreq\b/.test(shader.vertexShader)) uniformDecls.push('uniform float uWindFreq;');
  if (!/\buniform\s+float\s+uWindTurbulence\b/.test(shader.vertexShader)) uniformDecls.push('uniform float uWindTurbulence;');

  const heightExpr =
    heightAttr === 'uv.y'
      ? 'clamp(uv.y, 0.0, 1.0)'
      : heightAttr
        ? `clamp(${heightAttr}, 0.0, 1.0)`
        : `clamp((position.z - ${rootZ.toFixed(4)}) / ${heightScale.toFixed(4)}, 0.0, 1.0)`;

  const phaseExpr = phaseAttr
    ? `${phaseAttr} * 6.2831853`
    : 'fract(sin(dot(kw_objOrigin.xy, vec2(12.9898, 78.233)) + kw_objOrigin.z * 0.37) * 43758.5453) * 6.2831853';

  const originExpr = instanced
    ? '(modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz'
    : '(modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz';

  const worldPtExpr = instanced
    ? '(modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz'
    : '(modelMatrix * vec4(transformed, 1.0)).xyz';

  // Angle-safe power expression: avoid pow(0.0, p) in ANGLE/D3D11
  const weightExpr =
    Math.abs(heightExponent - 2.0) < 1e-4
      ? 'kw_h * kw_h'
      : `pow(max(kw_h, 0.0001), ${heightExponent.toFixed(3)}) * step(0.001, kw_h)`;

  const headerGLSL = `
${attrDecls.join('\n')}
${uniformDecls.join('\n')}
vec3 kw_computeWindOffset(vec3 kw_localPos, vec3 kw_worldPt, vec3 kw_objOrigin, float kw_hRaw, float kw_phase) {
  float kw_h = clamp(kw_hRaw, 0.0, 1.0);
  float kw_weight = ${weightExpr};
  float kw_dirLen = dot(uWindDir, uWindDir);
  vec2 kw_dir = kw_dirLen > 0.0001 ? (uWindDir * inversesqrt(kw_dirLen)) : vec2(0.91, 0.41);
  vec2 kw_perp = vec2(-kw_dir.y, kw_dir.x);

  float kw_along = dot(kw_worldPt.xy, kw_dir);
  float kw_cross = dot(kw_worldPt.xy, kw_perp);
  float kw_gustWave = sin(kw_along * ${gustScale.toFixed(4)} - uWindTime * (1.35 + uWindFreq * 0.85) + 0.55 * sin(kw_cross * ${(gustScale * 1.25).toFixed(4)} + uWindTime * 0.45));
  float kw_gustEnv = 0.55 + 0.45 * kw_gustWave;
  float kw_swayOsc = sin(uWindTime * (1.65 + uWindFreq * 0.9) + kw_phase + kw_along * ${(gustScale * 1.6).toFixed(4)});
  float kw_crossOsc = cos(uWindTime * (1.28 + uWindFreq * 0.7) + kw_phase * 1.37 + kw_cross * ${(gustScale * 1.4).toFixed(4)});

  float kw_turb = (sin(kw_worldPt.x * 1.9 + kw_worldPt.z * 2.3 + uWindTime * 3.1 + kw_phase) *
                   cos(kw_worldPt.y * 1.7 - uWindTime * 2.4)) * uWindTurbulence * ${turbulenceScale.toFixed(3)};

  float kw_flutter = (sin(uWindTime * 6.8 + kw_localPos.x * 5.2 + kw_localPos.y * 4.7 + kw_phase * 2.1) * 0.6 +
                      cos(uWindTime * 9.3 + kw_localPos.z * 6.4 - kw_phase) * 0.4) *
                      ${flutter.toFixed(4)} * (0.35 + 0.65 * kw_gustEnv) * kw_h;

  float kw_amp = ${(strength * flex).toFixed(4)} * (uWindStrength * 0.42 + uWindGust * 0.58 * kw_gustEnv);
  vec2 kw_xyDisp = kw_dir * (kw_amp * (0.65 + 0.35 * kw_swayOsc) + kw_turb * 0.14) * kw_weight
                 + kw_perp * (kw_amp * 0.26 * kw_crossOsc + kw_flutter * 0.08) * kw_weight;
  float kw_dispLen = length(kw_xyDisp);
  float kw_zDisp = -kw_dispLen * ${bendZFactor.toFixed(4)} + kw_flutter * 0.035 * kw_weight;
  return vec3(kw_xyDisp.x, kw_xyDisp.y, kw_zDisp);
}
`;

  const beginHook = `
#include <begin_vertex>
{
  vec3 kw_objOrigin = ${originExpr};
  vec3 kw_worldPt = ${worldPtExpr};
  float kw_hRaw = ${heightExpr};
  float kw_phase = ${phaseExpr};
  transformed += kw_computeWindOffset(transformed, kw_worldPt, kw_objOrigin, kw_hRaw, kw_phase);
}
`;

  if (shader.vertexShader.includes('#include <begin_vertex>')) {
    shader.vertexShader = headerGLSL + '\n' + shader.vertexShader.replace('#include <begin_vertex>', beginHook);
  } else {
    // Fallback for custom ShaderMaterial without Three.js #include <begin_vertex>
    const mainMatch = /void\s+main\s*\([^)]*\)\s*\{/.exec(shader.vertexShader);
    if (mainMatch) {
      const safeBody = shader.vertexShader.replace(
        /void\s+main\s*\([^)]*\)\s*\{/,
        (m) =>
          `${m}
  vec3 kw_objOrigin = ${originExpr};
  vec3 kw_worldPt = ${instanced ? '(modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz' : '(modelMatrix * vec4(position, 1.0)).xyz'};
  vec3 kw_windOffset = kw_computeWindOffset(position, kw_worldPt, kw_objOrigin, ${heightExpr}, ${phaseExpr});
  vec3 kw_windPos = position + kw_windOffset;`
      );
      shader.vertexShader =
        headerGLSL +
        '\n' +
        safeBody.replace(/\bvec4\s*\(\s*position\s*,/g, 'vec4(kw_windPos,');
    } else {
      shader.vertexShader = headerGLSL + '\n' + shader.vertexShader;
    }
  }

  return shader;
}

function applyGlobalWind(material, controller = null, opts = {}) {
  if (!material) return material;
  const prevCompile = material.onBeforeCompile;
  const prevKey = typeof material.customProgramCacheKey === 'function' ? material.customProgramCacheKey() : '';
  const tag = opts.cacheKey || `kw-${opts.strength ?? 1}-${opts.stiffness ?? 0.35}-${opts.instanced ? 1 : 0}`;
  material.customProgramCacheKey = () => (prevKey ? `${prevKey}:${tag}` : tag);
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') {
      prevCompile.call(material, shader, renderer);
    }
    injectGlobalWind(shader, { ...opts, controller });
  };
  material.needsUpdate = true;
  return material;
}
