// Painterly character shader, 8 Kesarganj Indian village vibes, bone-bound attire, and dynamic contact shadows (Z-up).
// Plain script module (no ES module syntax, no external URLs/fetches, no closing script tags).

const CHAR_HANDLOOM_PALETTE = [
  0xd9822b, // warm saffron
  0x2f536e, // deep indigo
  0xc8583e, // terracotta rust
  0xeba230, // marigold gold
  0xeadbc0, // raw khadi cream
  0xb63b36, // kumkum crimson
  0x5f7e52, // leaf sage
  0x2b7578, // peacock teal
  0x9c5a44, // burnt sienna
];

const CHAR_SKIN_PALETTE = [
  0xc9926b, // warm wheatish
  0xb67c56, // honey bronze
  0x9a6240, // warm sienna
  0x7e4d32, // deep umber
  0xd6a682, // light sandalwood
];

const KESARGANJ_CHARACTER_VIBES = [
  {
    id: 'raghav_kaka',
    name: 'Raghav Kaka — Village Elder',
    gender: 'male',
    upperCloth: 'khadi',
    upperTint: 0xf0e1c2,
    lowerCloth: 'khadi',
    lowerTint: 0x334f6e,
    sashTint: 0xd97424,
    scarfStyle: 'gamcha',
    scarfCloth: 'zari',
    scarfTint: 0xfff2e6,
    scarfColor: 0xd96828,
    scarfBorder: 0xf4cf76,
    headwear: 'pagdi',
    headwearTint: 0xc8522e,
    headwearAccent: 0xf0a630,
    hideCowboyHat: true,
    earrings: 'none',
    handProp: 'walking_staff',
    bangles: false,
    necklace: false,
    bandiVest: false,
    jholaBag: false,
    faceAccent: 'tilak',
    mustache: 'elder',
    spectacles: false,
    silverHair: true,
  },
  {
    id: 'meera_tai',
    name: 'Meera Tai — Sari Matriarch',
    gender: 'female',
    upperCloth: 'khadi',
    upperTint: 0xb83032,
    lowerCloth: 'khadi',
    lowerTint: 0x8f222a,
    sashTint: 0xe6b446,
    scarfStyle: 'sari_pallu',
    scarfCloth: 'zari',
    scarfTint: 0xfff2ea,
    scarfColor: 0xc43230,
    scarfBorder: 0xf0c254,
    headwear: 'gajra',
    headwearTint: 0xfbf4e4,
    headwearAccent: 0xeba228,
    hideCowboyHat: false,
    earrings: 'gold_jhumka',
    handProp: 'brass_kalash',
    bangles: true,
    necklace: false,
    bandiVest: false,
    jholaBag: false,
    faceAccent: 'bindi_kumkum',
    mustache: 'none',
    spectacles: false,
    silverHair: false,
  },
  {
    id: 'devika',
    name: 'Devika — Peacock-Teal Artisan',
    gender: 'female',
    upperCloth: 'khadi',
    upperTint: 0x267478,
    lowerCloth: 'khadi',
    lowerTint: 0x3b4e63,
    sashTint: 0x267478,
    scarfStyle: 'dupatta',
    scarfCloth: 'block',
    scarfTint: 0xf4f6f0,
    scarfColor: 0x256d72,
    scarfBorder: 0xeba834,
    headwear: 'none',
    headwearTint: 0xeba834,
    headwearAccent: 0x256d72,
    hideCowboyHat: false,
    earrings: 'silver_jhumka',
    handProp: 'flower_basket',
    bangles: true,
    necklace: false,
    bandiVest: false,
    jholaBag: false,
    faceAccent: 'bindi_teal',
    mustache: 'none',
    spectacles: false,
    silverHair: false,
  },
  {
    id: 'kabir',
    name: 'Kabir — Cottage Host',
    gender: 'male',
    upperCloth: 'khadi',
    upperTint: 0xf0e4ce,
    lowerCloth: 'khadi',
    lowerTint: 0x3d5166,
    sashTint: 0xe48626,
    scarfStyle: 'neck_gamcha',
    scarfCloth: 'bandhani',
    scarfTint: 0xfff0e4,
    scarfColor: 0xe48626,
    scarfBorder: 0xf4e4c4,
    headwear: 'none',
    headwearTint: 0xe48626,
    headwearAccent: 0xf4e4c4,
    hideCowboyHat: false,
    earrings: 'none',
    handProp: 'tea_tray',
    bangles: false,
    necklace: false,
    bandiVest: false,
    jholaBag: false,
    faceAccent: 'none',
    mustache: 'none',
    spectacles: false,
    silverHair: false,
  },
  {
    id: 'masterji',
    name: 'Masterji — Village Storyteller',
    gender: 'male',
    upperCloth: 'khadi',
    upperTint: 0xf4e8cf,
    lowerCloth: 'khadi',
    lowerTint: 0x424c5c,
    sashTint: 0xd48e28,
    scarfStyle: 'none',
    scarfCloth: 'khadi',
    scarfTint: 0xf4e8cf,
    scarfColor: 0xd48e28,
    scarfBorder: 0x8d422a,
    headwear: 'none',
    headwearTint: 0xd48e28,
    headwearAccent: 0xf4e8cf,
    hideCowboyHat: false,
    earrings: 'none',
    handProp: 'none',
    bangles: false,
    necklace: false,
    bandiVest: true,
    bandiColor: 0xd48e28,
    jholaBag: true,
    faceAccent: 'tilak',
    mustache: 'salt_pepper',
    spectacles: true,
    silverHair: false,
  },
  {
    id: 'raju',
    name: 'Raju — Lane Courier',
    gender: 'male',
    upperCloth: 'khadi',
    upperTint: 0xc4543a,
    lowerCloth: 'khadi',
    lowerTint: 0x314d6b,
    sashTint: 0xd99638,
    scarfStyle: 'gamcha',
    scarfCloth: 'khadi',
    scarfTint: 0xf6e6c8,
    scarfColor: 0xd99638,
    scarfBorder: 0x9c3d28,
    headwear: 'none',
    headwearTint: 0xd99638,
    headwearAccent: 0xc4543a,
    hideCowboyHat: false,
    earrings: 'none',
    handProp: 'none',
    bangles: false,
    necklace: false,
    bandiVest: false,
    jholaBag: true,
    faceAccent: 'none',
    mustache: 'none',
    spectacles: false,
    silverHair: false,
  },
  {
    id: 'savitri',
    name: 'Savitri — Flower Seller',
    gender: 'female',
    upperCloth: 'bandhani',
    upperTint: 0xfff0ea,
    lowerCloth: 'khadi',
    lowerTint: 0x6f2948,
    sashTint: 0xb62b5c,
    scarfStyle: 'odhani',
    scarfCloth: 'bandhani',
    scarfTint: 0xfff0ee,
    scarfColor: 0xb8285c,
    scarfBorder: 0xf2c65a,
    headwear: 'floral_wreath',
    headwearTint: 0xf2a826,
    headwearAccent: 0xfbf4e4,
    hideCowboyHat: false,
    earrings: 'gold_jhumka',
    handProp: 'flower_basket',
    bangles: true,
    necklace: false,
    bandiVest: false,
    jholaBag: false,
    faceAccent: 'bindi_kumkum',
    mustache: 'none',
    spectacles: false,
    silverHair: false,
  },
  {
    id: 'daadi',
    name: 'Daadi — Temple Devotee',
    gender: 'female',
    upperCloth: 'khadi',
    upperTint: 0xf3e8d2,
    lowerCloth: 'khadi',
    lowerTint: 0xa6462e,
    sashTint: 0xc86438,
    scarfStyle: 'sari_pallu',
    scarfCloth: 'khadi',
    scarfTint: 0xf8eedb,
    scarfColor: 0xf2e4cc,
    scarfBorder: 0xa8422b,
    headwear: 'none',
    headwearTint: 0xf2e4cc,
    headwearAccent: 0xa8422b,
    hideCowboyHat: false,
    earrings: 'gold_jhumka',
    handProp: 'brass_kalash',
    bangles: false,
    necklace: true,
    bandiVest: false,
    jholaBag: false,
    faceAccent: 'bindi_kumkum',
    mustache: 'none',
    spectacles: false,
    silverHair: true,
  },
];

function clClamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function clMakeRng(seed) {
  let s = ((seed | 0) ^ 0x9e3779b9) >>> 0;
  if (!s) s = 135792468;
  return function next() {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clHashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function clDetectArchetype(root) {
  if (!root || typeof root.traverse !== 'function') return 'generic';
  let hasFarmer = false;
  let hasBeach = false;
  let hasCasual2 = false;
  let hasFemale = false;
  let hasDress = false;
  let hasTank = false;
  let hasShirt2 = false;
  let hasHairBase = false;

  root.traverse((o) => {
    if (!o) return;
    const on = o.name || '';
    if (/Farmer_/i.test(on)) hasFarmer = true;
    if (/Beach_/i.test(on)) hasBeach = true;
    if (/Casual2_/i.test(on)) hasCasual2 = true;
    if (/Female_/i.test(on)) hasFemale = true;
    if (/BaseHuman000_/i.test(on)) hasTank = true;
    if (o.isMesh && o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (let i = 0; i < ms.length; i++) {
        const mn = (ms[i] && ms[i].name) || '';
        if (/^Dress$/i.test(mn)) hasDress = true;
        if (/^Shirt2$/i.test(mn)) hasShirt2 = true;
        if (/^HairBase$/i.test(mn)) hasHairBase = true;
      }
    }
  });

  if (hasFarmer) return 'farmer';
  if (hasBeach) return 'river_man';
  if (hasCasual2) return 'villager';
  if (hasTank) return 'woman_tank';
  if (hasFemale && hasDress) return 'woman_dress';
  if (hasFemale || hasHairBase) return 'woman_casual';
  if (hasShirt2) return 'man_casual';
  return 'man';
}

function clResolveVibe(root, roleSeed = 0, opts = {}) {
  if (opts.vibe && opts.vibe.id) return opts.vibe;
  if (opts.vibeId) {
    const found = KESARGANJ_CHARACTER_VIBES.find((v) => v.id === opts.vibeId);
    if (found) return found;
  }
  if (root && root.userData && root.userData.charVibe) {
    return root.userData.charVibe;
  }

  const arch = clDetectArchetype(root);
  const seedNum = typeof roleSeed === 'string' ? clHashString(roleSeed) : Math.abs(roleSeed | 0);
  const pick = (ids) => {
    const id = ids[seedNum % ids.length];
    return KESARGANJ_CHARACTER_VIBES.find((v) => v.id === id) || KESARGANJ_CHARACTER_VIBES[0];
  };

  if (arch === 'farmer') return pick(['raghav_kaka']);
  if (arch === 'river_man') return pick(['raju']);
  if (arch === 'villager') return pick(['raju', 'raghav_kaka']);
  if (arch === 'woman_dress') return pick(['meera_tai', 'daadi']);
  if (arch === 'woman_casual') return pick(['devika', 'meera_tai', 'daadi']);
  if (arch === 'woman_tank') return pick(['savitri', 'devika']);
  if (arch === 'man_casual') return pick(['masterji', 'kabir', 'raju']);
  if (arch === 'man') return pick(['masterji', 'raju', 'kabir']);
  return KESARGANJ_CHARACTER_VIBES[seedNum % KESARGANJ_CHARACTER_VIBES.length];
}

function clEnsureCharacterUVs(geom) {
  if (!geom || !geom.attributes || !geom.attributes.position) return;
  if (geom.userData && geom.userData.__charUvBuilt) return;
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  let needBuild = !uv || uv.count !== pos.count;
  if (!needBuild) {
    let uMin = Infinity;
    let uMax = -Infinity;
    const lim = Math.min(uv.count, 300);
    for (let i = 0; i < lim; i++) {
      const ux = typeof uv.getX === 'function' ? uv.getX(i) : uv.array[i * 2];
      if (ux < uMin) uMin = ux;
      if (ux > uMax) uMax = ux;
    }
    if (!Number.isFinite(uMin) || (uMax - uMin) < 0.04) {
      needBuild = true;
    }
  }
  if (!needBuild) {
    if (!geom.userData) geom.userData = {};
    geom.userData.__charUvBuilt = true;
    return;
  }

  const out = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const vx = typeof pos.getX === 'function' ? pos.getX(i) : pos.array[i * 3];
    const vy = typeof pos.getY === 'function' ? pos.getY(i) : pos.array[i * 3 + 1];
    const vz = typeof pos.getZ === 'function' ? pos.getZ(i) : pos.array[i * 3 + 2];
    const ang = Math.atan2(vx, vz) / (Math.PI * 2) + 0.5;
    out[i * 2] = ang * 2.0;
    out[i * 2 + 1] = vy * 2.2;
  }
  if (typeof THREE.BufferAttribute === 'function') {
    geom.setAttribute('uv', new THREE.BufferAttribute(out, 2));
  } else if (typeof THREE.Float32BufferAttribute === 'function') {
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(out, 2));
  }
  if (!geom.userData) geom.userData = {};
  geom.userData.__charUvBuilt = true;
}

function clFindBone(root, regex, excludeRegex = /(end|top|tip)/i) {
  if (!root || typeof root.traverse !== 'function') return null;
  let found = null;
  root.traverse((o) => {
    if (found || !o || !o.isBone) return;
    const nm = o.name || '';
    if (regex.test(nm) && (!excludeRegex || !excludeRegex.test(nm))) {
      found = o;
    }
  });
  return found;
}

function clGetBoneMetricScale(bone) {
  const ws = new THREE.Vector3(1, 1, 1);
  if (bone && typeof bone.getWorldScale === 'function') {
    bone.getWorldScale(ws);
  }
  return [
    Math.abs(ws.x) > 1e-4 ? Math.abs(ws.x) : 1.0,
    Math.abs(ws.y) > 1e-4 ? Math.abs(ws.y) : 1.0,
    Math.abs(ws.z) > 1e-4 ? Math.abs(ws.z) : 1.0,
  ];
}

function clCalibrateTorsoMetrics(root, torsoBone) {
  const s = clGetBoneMetricScale(torsoBone);
  const invTorso = new THREE.Matrix4();
  if (torsoBone && torsoBone.matrixWorld) {
    invTorso.copy(torsoBone.matrixWorld).invert();
  }
  const v = new THREE.Vector3();
  let frontZ = 0.135;
  let backZ = -0.105;
  let maxChestFront = -Infinity;
  let minChestBack = Infinity;
  let shoulderY = 0.34;
  let maxShoulderX = 0.0;

  if (root && torsoBone && typeof root.traverse === 'function') {
    root.traverse((o) => {
      if (!o || !o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      const pos = o.geometry.attributes.position;
      const step = pos.count > 1600 ? 2 : 1;
      for (let i = 0; i < pos.count; i += step) {
        if (o.isSkinnedMesh && typeof o.getVertexPosition === 'function' && o.skeleton && o.skeleton.boneMatrices) {
          o.getVertexPosition(i, v);
        } else if (typeof pos.getX === 'function') {
          v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
        } else {
          v.set(pos.array[i * 3], pos.array[i * 3 + 1], pos.array[i * 3 + 2]);
        }
        if (o.matrixWorld) v.applyMatrix4(o.matrixWorld);
        v.applyMatrix4(invTorso);
        const mx = v.x * s[0];
        const my = v.y * s[1];
        const mz = v.z * s[2];
        if (!Number.isFinite(mx) || !Number.isFinite(my) || !Number.isFinite(mz)) continue;
        if (my > 0.04 && my < 0.34 && Math.abs(mx) < 0.13) {
          if (mz > maxChestFront && mz < 0.20) maxChestFront = mz;
          if (mz < minChestBack && mz > -0.18) minChestBack = mz;
        }
        if (my > 0.24 && my < 0.38 && Math.abs(mx) < 0.20 && Math.abs(mz) < 0.12) {
          if (Math.abs(mx) > maxShoulderX) maxShoulderX = Math.abs(mx);
        }
      }
    });
  }

  if (maxChestFront > -Infinity) frontZ = clClamp(maxChestFront, 0.105, 0.165);
  if (minChestBack < Infinity) backZ = clClamp(minChestBack, -0.145, -0.085);
  const shoulderHalfW = clClamp(maxShoulderX > 0.10 ? maxShoulderX * 0.72 : 0.125, 0.11, 0.155);

  return {
    scale: s,
    frontZ,
    backZ,
    shoulderY,
    shoulderHalfW,
  };
}

function clCalibrateHeadBounds(root, headBone) {
  const s = clGetBoneMetricScale(headBone);
  const invHead = new THREE.Matrix4();
  if (headBone && headBone.matrixWorld) {
    invHead.copy(headBone.matrixWorld).invert();
  }
  const v = new THREE.Vector3();
  let maxY = 0.205;
  let minHairZ = -0.105;
  let maxEarX = 0.102;
  let found = false;

  if (root && headBone && typeof root.traverse === 'function') {
    root.traverse((o) => {
      if (!o || !o.isMesh || !o.visible || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      const pos = o.geometry.attributes.position;
      const step = pos.count > 1600 ? 2 : 1;
      for (let i = 0; i < pos.count; i += step) {
        if (o.isSkinnedMesh && typeof o.getVertexPosition === 'function' && o.skeleton && o.skeleton.boneMatrices) {
          o.getVertexPosition(i, v);
        } else if (typeof pos.getX === 'function') {
          v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
        } else {
          v.set(pos.array[i * 3], pos.array[i * 3 + 1], pos.array[i * 3 + 2]);
        }
        if (o.matrixWorld) v.applyMatrix4(o.matrixWorld);
        v.applyMatrix4(invHead);
        const mx = v.x * s[0];
        const my = v.y * s[1];
        const mz = v.z * s[2];
        if (my > 0.0 && my < 0.27 && Math.abs(mx) < 0.14 && Math.abs(mz) < 0.21) {
          found = true;
          if (my > maxY) maxY = my;
          if (mz < minHairZ && my > 0.02 && my < 0.16) minHairZ = mz;
          if (my > 0.03 && my < 0.11 && Math.abs(mx) > maxEarX && Math.abs(mx) < 0.125) maxEarX = Math.abs(mx);
        }
      }
    });
  }

  return {
    scale: s,
    crownY: found ? clClamp(maxY, 0.185, 0.245) : 0.205,
    backHairZ: found ? clClamp(minHairZ, -0.185, -0.095) : -0.105,
    earX: found ? clClamp(maxEarX, 0.096, 0.114) : 0.102,
  };
}

function clInjectPainterlyShader(mat, cfg) {
  if (!mat || typeof THREE === 'undefined') return mat;
  if (!mat.userData) mat.userData = {};
  if (mat.userData.__charLookShaderPatched) {
    if (mat.userData.__charUniforms) {
      const u = mat.userData.__charUniforms;
      if (cfg.sunDirUniform) u.uSunDir = cfg.sunDirUniform;
      if (cfg.sunLightScaleUniform) u.uSunLightScale = cfg.sunLightScaleUniform;
      if (cfg.sssStrengthUniform) u.uSssStrength = cfg.sssStrengthUniform;
      if (cfg.nightUniform) u.uCharNight = cfg.nightUniform;
    }
    return mat;
  }

  const sunDirU = cfg.sunDirUniform || { value: new THREE.Vector3(0.44, -0.58, 0.68).normalize() };
  const sunScaleU = cfg.sunLightScaleUniform || { value: 1.1 };
  const sssStrengthU = cfg.sssStrengthUniform || { value: 0.68 };
  const nightU = cfg.nightUniform || { value: 0.0 };
  const sssTintU = {
    value: new THREE.Vector3(
      cfg.sssTint ? cfg.sssTint[0] : 1.08,
      cfg.sssTint ? cfg.sssTint[1] : 0.92,
      cfg.sssTint ? cfg.sssTint[2] : 0.70
    ),
  };
  const rimAmtU = { value: Number.isFinite(cfg.rimAmt) ? cfg.rimAmt : 0.68 };
  const wrapAmtU = { value: Number.isFinite(cfg.wrapAmt) ? cfg.wrapAmt : 0.28 };
  const brushAmpU = { value: Number.isFinite(cfg.brushAmp) ? cfg.brushAmp : 0.10 };

  mat.userData.__charLookShaderPatched = true;
  mat.userData.__charUniforms = {
    uSunDir: sunDirU,
    uSunLightScale: sunScaleU,
    uSssStrength: sssStrengthU,
    uCharNight: nightU,
    uCharSssTint: sssTintU,
    uCharRimAmt: rimAmtU,
    uCharWrapAmt: wrapAmtU,
    uCharBrushAmp: brushAmpU,
  };

  const prevCompile = mat.onBeforeCompile;
  const prevKey = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey() : '';
  mat.customProgramCacheKey = () => (prevKey ? prevKey + ':kesarganj-char-painterly-v1' : 'kesarganj-char-painterly-v1');

  mat.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') {
      prevCompile.call(mat, shader, renderer);
    }
    const u = mat.userData.__charUniforms;
    shader.uniforms.uSunDir = u.uSunDir;
    shader.uniforms.uSunLightScale = u.uSunLightScale;
    shader.uniforms.uSssStrength = u.uSssStrength;
    shader.uniforms.uCharNight = u.uCharNight;
    shader.uniforms.uCharSssTint = u.uCharSssTint;
    shader.uniforms.uCharRimAmt = u.uCharRimAmt;
    shader.uniforms.uCharWrapAmt = u.uCharWrapAmt;
    shader.uniforms.uCharBrushAmp = u.uCharBrushAmp;

    if (typeof shader.vertexShader === 'string' && shader.vertexShader.includes('#include <project_vertex>')) {
      shader.vertexShader =
        'varying vec3 vCharWorldPos;\nvarying vec3 vCharLocalPos;\nvarying vec3 vCharWorldNormal;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vCharLocalPos = transformed;
          vCharWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vCharWorldNormal = (modelMatrix * vec4(objectNormal, 0.0)).xyz;`
        );
    }

    if (typeof shader.fragmentShader === 'string') {
      const fragHeader = `
varying vec3 vCharWorldPos;
varying vec3 vCharLocalPos;
varying vec3 vCharWorldNormal;
uniform vec3 uSunDir;
uniform float uSunLightScale;
uniform float uSssStrength;
uniform float uCharNight;
uniform vec3 uCharSssTint;
uniform float uCharRimAmt;
uniform float uCharWrapAmt;
uniform float uCharBrushAmp;

float cl_hash3(vec3 p) {
  return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}
float cl_brushNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = cl_hash3(i);
  float n100 = cl_hash3(i + vec3(1.0, 0.0, 0.0));
  float n010 = cl_hash3(i + vec3(0.0, 1.0, 0.0));
  float n110 = cl_hash3(i + vec3(1.0, 1.0, 0.0));
  float n001 = cl_hash3(i + vec3(0.0, 0.0, 1.0));
  float n101 = cl_hash3(i + vec3(1.0, 0.0, 1.0));
  float n011 = cl_hash3(i + vec3(0.0, 1.0, 1.0));
  float n111 = cl_hash3(i + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
}
`;
      let fs = fragHeader + shader.fragmentShader;

      if (fs.includes('#include <color_fragment>')) {
        fs = fs.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float clBrushPigment = cl_brushNoise(vCharLocalPos * vec3(14.0, 14.0, 9.5));
          float clBrushFine = cl_brushNoise(vCharLocalPos * 28.0);
          float clBrushMix = clBrushPigment * 0.65 + clBrushFine * 0.35;
          vec3 clPigmentTint = mix(vec3(0.95, 0.94, 0.98), vec3(1.06, 1.03, 0.96), clBrushMix);
          diffuseColor.rgb *= mix(vec3(1.0), clPigmentTint, clamp(uCharBrushAmp * 5.0, 0.0, 0.65));`
        );
      }

      if (fs.includes('#include <roughnessmap_fragment>')) {
        fs = fs.replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          float clRoughBrush = cl_brushNoise(vCharLocalPos * vec3(19.0, 19.0, 13.0));
          roughnessFactor = clamp(roughnessFactor + (clRoughBrush - 0.5) * 0.16 * clamp(uCharBrushAmp * 10.0, 0.0, 1.0), 0.64, 0.97);`
        );
      }

      if (fs.includes('#include <lights_fragment_end>')) {
        fs = fs.replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          {
            vec3 clViewVec = cameraPosition - vCharWorldPos;
            float clViewLen2 = dot(clViewVec, clViewVec);
            vec3 clV = clViewLen2 > 0.000001 ? clViewVec * inversesqrt(clViewLen2) : vec3(0.0, 0.0, 1.0);
            float clNormLen2 = dot(vCharWorldNormal, vCharWorldNormal);
            vec3 clN = (clNormLen2 > 0.000001 ? vCharWorldNormal * inversesqrt(clNormLen2) : vec3(0.0, 0.0, 1.0)) * (gl_FrontFacing ? 1.0 : -1.0);
            float clSunLen2 = dot(uSunDir, uSunDir);
            vec3 clL = clSunLen2 > 0.000001 ? uSunDir * inversesqrt(clSunLen2) : vec3(0.44, -0.58, 0.68);

            float clNdotL = dot(clN, clL);
            float clNdotV = clamp(dot(clN, clV), 0.0, 1.0);
            float clDayMask = clamp(1.0 - uCharNight * 0.78, 0.18, 1.0);

            float clWrap = clamp((clNdotL + 0.42) / 1.42, 0.0, 1.0);
            float clBackTrans = pow(max(dot(clV, -clL), 0.0001), 2.8);
            float clThinMask = smoothstep(-0.35, 0.65, clNdotL) * 0.55 + 0.45 * (1.0 - abs(clNdotL) * 0.45);
            reflectedLight.directDiffuse += diffuseColor.rgb * uCharSssTint * (clBackTrans * 0.34 * clThinMask + clWrap * uCharWrapAmt) * uSssStrength * uSunLightScale * clDayMask;

            float clRimFresnel = pow(max(1.0 - clNdotV, 0.0001), 2.5);
            float clBackBias = 0.28 + 0.72 * pow(max(dot(clV, -clL), 0.0001), 1.8);
            float clUpBias = 0.55 + 0.45 * clamp(clN.z * 0.5 + 0.5, 0.0, 1.0);
            vec3 clRimColor = mix(vec3(1.18, 0.86, 0.46), vec3(0.64, 0.78, 1.04), clamp(uCharNight, 0.0, 1.0));
            reflectedLight.directDiffuse += (diffuseColor.rgb * 0.52 + vec3(0.28, 0.21, 0.12)) * clRimColor * (clRimFresnel * clBackBias * clUpBias * uCharRimAmt * uSssStrength * max(0.35, uSunLightScale));

            float clShadowSide = clamp(1.0 - smoothstep(-0.38, 0.32, clNdotL), 0.0, 1.0);
            reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.16, 0.19, 0.27) * clShadowSide * 0.30;
          }`
        );
      }

      shader.fragmentShader = fs;
    }
  };

  mat.needsUpdate = true;
  return mat;
}

function clResolveClothTex(paperTex, key) {
  if (!paperTex) return null;
  if (key === 'khadi') return paperTex.clothKhadi || null;
  if (key === 'block') return paperTex.clothBlockPrint || paperTex.clothKhadi || null;
  if (key === 'zari') return paperTex.clothZariBorder || paperTex.clothKhadi || null;
  if (key === 'bandhani') return paperTex.clothBandhani || paperTex.clothKhadi || null;
  return null;
}

function clInjectPreservePbrClamp(mat) {
  if (!mat || typeof THREE === 'undefined') return mat;
  if (!mat.userData) mat.userData = {};
  if (mat.userData.__pbrClampPatched) return mat;
  mat.userData.__pbrClampPatched = true;

  const prevCompile = mat.onBeforeCompile;
  const prevKey = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;
  mat.customProgramCacheKey = () => (prevKey ? prevKey() + '|pbr-albedo-clamp-v2' : 'pbr-albedo-clamp-v2');

  mat.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') {
      prevCompile.call(mat, shader, renderer);
    }
    if (typeof shader.fragmentShader !== 'string') return;
    let fs = shader.fragmentShader;
    if (fs.includes('#include <color_fragment>')) {
      fs = fs.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          // Clamp high-value pale khadi / skin / socks albedo before Dream Look lighting to prevent chalk blowout
          // Soft knee from 0.42 to a 0.70 ceiling: pale khadi stays cloth-white without chalking,
          // while skin and dyed cloth keep their full value range (the old hard 0.48 cap flattened
          // every costume into the same beige).
          float pbrLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          if (pbrLuma > 0.42) {
            float pbrTargetL = 0.42 + (pbrLuma - 0.42) / (1.0 + (pbrLuma - 0.42) * 3.2);
            pbrTargetL = min(pbrTargetL, 0.70);
            vec3 pbrChroma = diffuseColor.rgb - vec3(pbrLuma);
            diffuseColor.rgb = vec3(pbrTargetL) + pbrChroma * (pbrTargetL / max(pbrLuma, 0.0001)) * 1.08;
          }
          diffuseColor.rgb = clamp(diffuseColor.rgb, vec3(0.0), vec3(0.78));
        }`
      );
    }
    if (fs.includes('#include <opaque_fragment>')) {
      fs = fs.replace(
        '#include <opaque_fragment>',
        `{
          // Soft exposure highlight rolloff after Dream Look + painterly rim passes
          float pbrOutL = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
          if (pbrOutL > 0.62) {
            float pbrNewL = 0.62 + (pbrOutL - 0.62) / (1.0 + (pbrOutL - 0.62) * 2.0);
            pbrNewL = min(pbrNewL, 0.92);
            outgoingLight *= (pbrNewL / max(pbrOutL, 0.0001));
          }
        }
        #include <opaque_fragment>`
      );
    }
    shader.fragmentShader = fs;
  };
  mat.needsUpdate = true;
  return mat;
}

function enhanceCharacterMaterial(root, opts = {}) {
  if (!root || typeof THREE === 'undefined') return root;
  const options = typeof opts === 'number' ? { tintHex: opts } : (opts || {});
  const hasTint = options.tintHex !== undefined && options.tintHex !== null;
  const tintCol = hasTint ? new THREE.Color(options.tintHex) : null;
  const khadiWarm = new THREE.Color(0xe8cfa4);
  const skinWarm = new THREE.Color(0xf6d8ba);
  const hsl = { h: 0, s: 0, l: 0 };

  const preservePBR = Boolean(options.preservePBR);
  if (!root.userData) root.userData = {};
  if (preservePBR) root.userData.isStylizedCast = true;
  let isAnimal = Boolean(options.isAnimal) || (!preservePBR && clDetectAnimalRoot(root));
  root.userData.isAnimal = isAnimal;

  const vibe = !isAnimal && !preservePBR ? clResolveVibe(root, options.roleSeed ?? 0, options) : null;
  if (!isAnimal && vibe) {
    root.userData.charVibe = vibe;
    root.userData.vibeId = vibe.id;
    root.userData.vibeName = vibe.name;
  }

  const useWatercolor = typeof createWatercolorMaterial === 'function' && options.useWatercolor !== false && Boolean(options.paperMap || options.paperTex || options.watercolorOpts);
  const paperTex = options.paperTex || null;
  const paperMap = options.paperMap || (paperTex ? paperTex.coldPressPaper : null);
  const cloneMaterials = options.cloneMaterials !== false;
  const materialCache = options.materialCache || null;

  if (typeof root.traverse === 'function') {
    root.traverse((obj) => {
      if (!obj || !obj.isMesh) return;
      if (options.castShadow !== undefined) obj.castShadow = Boolean(options.castShadow);
      else if (obj.castShadow === undefined) obj.castShadow = true;
      obj.receiveShadow = true;
      if (!obj.userData) obj.userData = {};
      obj.userData.noNormalInk = true;

      // Hide Western cowboy hat on Raghav Kaka so sculpted pagdi turban fits cleanly
      if (vibe && vibe.hideCowboyHat && /^Farmer_Head_(2|4)$/i.test(obj.name || '')) {
        obj.visible = false;
        return;
      }

      if (!obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      let usedClothTex = false;

      const nextMats = mats.map((mat) => {
        if (!mat) return mat;
        if (mat.userData && mat.userData.__charLookEnhanced) return mat;

        const origName = mat.name || '';
        const objName = obj.name || '';
        const matLow = origName.toLowerCase();
        const objLow = objName.toLowerCase();

        const isEyeOrTeeth = /\b(eye|eyes|cornea|iris|pupil|sclera|teeth|tooth|mouth|tongue)\b/i.test(matLow);
        const isHairOrHorn = /\b(eyebrows?|hair|hair2|hairbase|beard|mustache|whisker|lash|beak|horn|hoof|claw|nail|antler|feather|plume|earrings?)\b/i.test(matLow);
        const isSkinOrFur = (/\b(skin|skin_darker|face|flesh|fur|hide|paw|snout|nose)\b/i.test(matLow) || /skin/i.test(matLow)) && !/farmer_head_(2|3|4|5)/i.test(objLow);
        const isPreserve = isEyeOrTeeth || isHairOrHorn || isSkinOrFur || (isAnimal && Boolean(mat.map));

        // Exact mesh + material garment slot classification across all 8 human GLBs
        const isFootwear = !isPreserve && !isAnimal && (/feet|shoes|socks/i.test(objLow) || /^(shoes|socks|brown2)$/i.test(origName));
        const isLowerGarment = !isPreserve && !isAnimal && !isFootwear && (/pants|legs/i.test(objLow) || /^pants$/i.test(origName));
        const isSash = !isPreserve && !isAnimal && !isFootwear && !isLowerGarment && (/farmer_body_4/i.test(objLow) || /^(beige|red)$/i.test(origName));
        const isUpperGarment = !isPreserve && !isAnimal && !isFootwear && !isLowerGarment && !isSash && (/body|shirt|dress/i.test(objLow) || /^(shirt|shirt2|dress|lightbrown|brown|lightblue|white)$/i.test(origName));

        let targetColor = mat.color && typeof mat.color.clone === 'function' ? mat.color.clone() : new THREE.Color(0xffffff);
        let washMap = mat.map || null;
        let slotKey = 'other';
        const hasVCols = Boolean(mat.vertexColors || (obj.geometry && obj.geometry.attributes && obj.geometry.attributes.color));

        if (preservePBR) {
          slotKey = `pbr_${origName || 'mat'}`;
          if (washMap && !washMap.colorSpace && THREE.SRGBColorSpace) {
            washMap.colorSpace = THREE.SRGBColorSpace;
          }
          if (tintCol && !isEyeOrTeeth && typeof targetColor.lerp === 'function') {
            targetColor.lerp(tintCol, (washMap || hasVCols) ? 0.38 : 0.56);
          }
          if (!washMap && !hasVCols && typeof targetColor.getHSL === 'function' && typeof targetColor.setHSL === 'function') {
            targetColor.getHSL(hsl);
            if (hsl.l > 0.66) {
              targetColor.setHSL(hsl.h, hsl.s, 0.66);
            }
          }
        } else if (isEyeOrTeeth) {
          slotKey = 'eye';
        } else if (isHairOrHorn) {
          if (!isAnimal && /^hair(2|base)?$/i.test(origName)) {
            if (vibe && vibe.silverHair) {
              slotKey = 'hair_silver';
              targetColor.setHex(0x9b958d);
            } else {
              const darkIdx = vibe ? (clHashString(vibe.id) % 2) : 0;
              slotKey = darkIdx === 0 ? 'hair_dark_0' : 'hair_dark_1';
              targetColor.setHex(darkIdx === 0 ? 0x261a13 : 0x352419);
            }
          } else if (!isAnimal && /^eyebrows?$/i.test(origName)) {
            slotKey = vibe && vibe.silverHair ? 'brow_silver' : 'brow_dark';
            targetColor.setHex(vibe && vibe.silverHair ? 0x6f6860 : 0x2c1e16);
          } else {
            slotKey = 'hair';
          }
        } else if (isSkinOrFur || isAnimal) {
          slotKey = isAnimal ? 'animal' : 'skin';
          if (!isAnimal && typeof targetColor.lerp === 'function') {
            targetColor.lerp(skinWarm, 0.06);
          } else if (isAnimal && typeof targetColor.getHSL === 'function' && typeof targetColor.setHSL === 'function') {
            targetColor.getHSL(hsl);
            targetColor.setHSL(hsl.h, clClamp(hsl.s * 1.15 + 0.04, 0, 0.85), clClamp(hsl.l, 0.16, 0.80));
          }
        } else if (vibe) {
          if (isUpperGarment) {
            slotKey = 'upper';
            const safeUpperCloth = (vibe.upperCloth === 'zari' || vibe.upperCloth === 'block') ? 'khadi' : vibe.upperCloth;
            const cTex = clResolveClothTex(paperTex, safeUpperCloth);
            if (cTex) {
              washMap = cTex;
              usedClothTex = true;
            }
            targetColor.setHex(vibe.upperTint);
          } else if (isLowerGarment) {
            slotKey = 'lower';
            const cTex = clResolveClothTex(paperTex, 'khadi');
            if (cTex) {
              washMap = cTex;
              usedClothTex = true;
            }
            targetColor.setHex(vibe.lowerTint);
          } else if (isFootwear) {
            slotKey = 'footwear';
            targetColor.setHex(/socks/i.test(origName) ? 0x6c4c36 : 0x4c3222);
          } else {
            slotKey = 'sash';
            const cTex = clResolveClothTex(paperTex, 'khadi');
            if (cTex) {
              washMap = cTex;
              usedClothTex = true;
            }
            targetColor.setHex(vibe.sashTint || vibe.upperTint);
          }
        } else {
          if (tintCol && typeof targetColor.lerp === 'function') {
            targetColor.lerp(tintCol, mat.map ? 0.38 : 0.56);
          } else if (typeof targetColor.getHSL === 'function' && hsl.s < 0.09) {
            targetColor.lerp(khadiWarm, 0.24);
          }
          if (typeof targetColor.getHSL === 'function' && typeof targetColor.setHSL === 'function') {
            targetColor.getHSL(hsl);
            targetColor.setHSL(hsl.h, clClamp(hsl.s * 1.24 + 0.08, 0, 0.86), clClamp(hsl.l, 0.18, 0.72));
          }
        }

        const cacheKey = materialCache
          ? [
              preservePBR ? 'pbr' : (vibe ? vibe.id : 'plain'),
              slotKey,
              origName,
              targetColor.getHex(),
              washMap ? (washMap.uuid || washMap.id || 'tex') : 'notex',
              hasVCols ? 'vc1' : 'vc0',
              mat.side === THREE.DoubleSide ? 'ds1' : 'ds0',
              mat.transparent ? 'tr1' : 'tr0',
              Number(mat.opacity ?? 1).toFixed(2),
              useWatercolor ? 'wc' : 'std',
            ].join('|')
          : null;

        if (cacheKey && materialCache.has(cacheKey)) {
          return materialCache.get(cacheKey);
        }

        let m;
        if (useWatercolor) {
          m = createWatercolorMaterial({
            role: 'character',
            washMap,
            paperMap,
            tint: targetColor.getHex(),
            vertexColors: hasVCols,
            doubleSide: mat.side === THREE.DoubleSide,
            transparent: Boolean(mat.transparent),
            opacity: mat.opacity !== undefined ? mat.opacity : 1,
            depthWrite: mat.depthWrite,
            alphaTest: mat.alphaTest || 0,
            ...(options.watercolorOpts || {}),
            sunDirUniform: options.sunDirUniform || options.watercolorOpts?.sunDirUniform,
            skyTopUniform: options.skyTopUniform || options.watercolorOpts?.skyTopUniform,
            skyHorizonUniform: options.skyHorizonUniform || options.watercolorOpts?.skyHorizonUniform,
            timeUniform: options.timeUniform || options.watercolorOpts?.timeUniform,
            nightUniform: options.nightUniform || options.watercolorOpts?.nightUniform,
            shadowTintUniform: options.shadowTintUniform || options.watercolorOpts?.shadowTintUniform,
            warmLiftUniform: options.warmLiftUniform || options.watercolorOpts?.warmLiftUniform,
          });
          m.name = origName;
          if (!m.userData) m.userData = {};
          m.userData.kpStyled = true;
          m.userData.__charLookEnhanced = true;
          if (preservePBR) clInjectPreservePbrClamp(m);
          if (cacheKey) materialCache.set(cacheKey, m);
          return m;
        }

        if (mat.isMeshStandardMaterial) {
          m = cloneMaterials && typeof mat.clone === 'function' ? mat.clone() : mat;
        } else {
          m = new THREE.MeshStandardMaterial({
            name: origName,
            color: targetColor.clone(),
            map: washMap || null,
            alphaMap: mat.alphaMap || null,
            transparent: Boolean(mat.transparent),
            opacity: mat.opacity !== undefined ? mat.opacity : 1,
            alphaTest: mat.alphaTest !== undefined ? mat.alphaTest : 0,
            side: mat.side !== undefined ? mat.side : THREE.FrontSide,
            vertexColors: hasVCols,
          });
        }
        m.name = origName;
        if (m.color && typeof m.color.copy === 'function') m.color.copy(targetColor);
        if (washMap && !m.map) m.map = washMap;
        m.vertexColors = hasVCols;
        if (m.map && !m.map.colorSpace && THREE.SRGBColorSpace) m.map.colorSpace = THREE.SRGBColorSpace;
        m.roughness = preservePBR && Number.isFinite(mat.roughness)
          ? mat.roughness
          : (isEyeOrTeeth ? 0.58 : (isSkinOrFur ? 0.80 : 0.86));
        m.metalness = preservePBR && Number.isFinite(mat.metalness) ? mat.metalness : 0.0;
        if ('envMapIntensity' in m) m.envMapIntensity = isEyeOrTeeth ? 0.25 : 0.35;

        if (!m.userData) m.userData = {};
        m.userData.__charLookEnhanced = true;

        const sssTint = isSkinOrFur
          ? [1.14, 0.84, 0.58]
          : (isAnimal ? [1.10, 0.90, 0.66] : [1.08, 0.94, 0.72]);
        clInjectPainterlyShader(m, {
          sunDirUniform: options.sunDirUniform,
          sunLightScaleUniform: options.sunLightScaleUniform,
          sssStrengthUniform: options.sssStrengthUniform,
          nightUniform: options.nightUniform,
          sssTint,
          rimAmt: isEyeOrTeeth ? 0.10 : (isPreserve ? 0.58 : 0.72),
          wrapAmt: isEyeOrTeeth ? 0.08 : (isSkinOrFur ? 0.34 : 0.26),
          brushAmp: isEyeOrTeeth ? 0.0 : 0.10,
        });
        if (preservePBR) clInjectPreservePbrClamp(m);
        if (cacheKey) materialCache.set(cacheKey, m);
        return m;
      });

      if (usedClothTex) {
        clEnsureCharacterUVs(obj.geometry);
      }
      obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
    });
  }

  if (!root.userData) root.userData = {};
  root.userData.__charMaterialsEnhanced = true;
  return root;
}

function clBuildContactShadowTexture() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r = Math.hypot(dx, dy);
      const t = clClamp(1.0 - r, 0.0, 1.0);
      const soft = t * t * (3.0 - 2.0 * t);
      const core = Math.pow(t, 2.2);
      const alpha = clClamp(soft * 0.62 + core * 0.38, 0.0, 1.0);
      const off = (y * size + x) * 4;
      data[off] = 52;
      data[off + 1] = 56;
      data[off + 2] = 84;
      data[off + 3] = Math.round(alpha * 255);
    }
  }
  if (typeof THREE.DataTexture === 'function') {
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    if (THREE.LinearFilter) tex.minFilter = tex.magFilter = THREE.LinearFilter;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }
  return null;
}

function clSetGeometryVertexColor(geo, hex, shadeFn = null) {
  if (!geo || !geo.attributes || !geo.attributes.position) return geo;
  const pos = geo.attributes.position;
  const base = new THREE.Color(hex);
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const vx = typeof pos.getX === 'function' ? pos.getX(i) : pos.array[i * 3];
    const vy = typeof pos.getY === 'function' ? pos.getY(i) : pos.array[i * 3 + 1];
    const vz = typeof pos.getZ === 'function' ? pos.getZ(i) : pos.array[i * 3 + 2];
    const shade = shadeFn ? shadeFn(vx, vy, vz, i) : 1.0;
    cols[i * 3] = base.r * shade;
    cols[i * 3 + 1] = base.g * shade;
    cols[i * 3 + 2] = base.b * shade;
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return geo;
}

function clMergeGeometriesSimple(geos) {
  const valid = geos.filter((g) => g && g.attributes && g.attributes.position);
  if (!valid.length) return new THREE.BufferGeometry();
  const posArr = [];
  const normArr = [];
  const colArr = [];
  const uvArr = [];
  const swayArr = [];

  for (const g of valid) {
    const src = typeof g.toNonIndexed === 'function' && g.index ? g.toNonIndexed() : g;
    const p = src.attributes.position;
    const n = src.attributes.normal;
    const c = src.attributes.color;
    const u = src.attributes.uv;
    const sw = src.attributes.aSway;
    for (let i = 0; i < p.count; i++) {
      posArr.push(p.array[i * 3], p.array[i * 3 + 1], p.array[i * 3 + 2]);
      if (n) normArr.push(n.array[i * 3], n.array[i * 3 + 1], n.array[i * 3 + 2]);
      else normArr.push(0, 0, 1);
      if (c) colArr.push(c.array[i * 3], c.array[i * 3 + 1], c.array[i * 3 + 2]);
      else colArr.push(1, 1, 1);
      if (u) uvArr.push(u.array[i * 2], u.array[i * 2 + 1]);
      else uvArr.push(0, 0);
      swayArr.push(sw ? sw.array[i] : 0.0);
    }
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normArr, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  out.setAttribute('aSway', new THREE.Float32BufferAttribute(swayArr, 1));
  return out;
}

// Build twist-free draped cloth ribbon in Torso-bone Y-up local space (+X=left, +Y=up, +Z=front).
// Supports either [x, y, z, sway01] or explicit lateral width axis [x, y, z, lx, ly, lz, sway01].
function clBuildTorsoRibbon(pts, halfWidths, mainHex, borderHex, useTexWhite = false) {
  const geo = new THREE.BufferGeometry();
  const baseCol = useTexWhite ? new THREE.Color(0xffffff) : new THREE.Color(mainHex);
  const borderCol = useTexWhite ? new THREE.Color(0xfff0d4) : new THREE.Color(borderHex);
  const cols = 4;
  const rows = pts.length - 1;
  const verts = [];
  const colors = [];
  const uvs = [];
  const sways = [];
  const indices = [];

  for (let r = 0; r <= rows; r++) {
    const p = pts[r];
    const hasExplicitAxis = p.length >= 7;
    const prev = pts[Math.max(0, r - 1)];
    const next = pts[Math.min(rows, r + 1)];
    let tx = next[0] - prev[0];
    let ty = next[1] - prev[1];
    let tz = next[2] - prev[2];
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;

    let sx, sy, sz;
    if (hasExplicitAxis) {
      sx = p[3]; sy = p[4]; sz = p[5];
    } else {
      sx = 1; sy = 0; sz = 0;
    }
    const sl = Math.hypot(sx, sy, sz) || 1;
    sx /= sl; sy /= sl; sz /= sl;

    let nx = sy * tz - sz * ty;
    let ny = sz * tx - sx * tz;
    let nz = sx * ty - sy * tx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    if (nx * p[0] + nz * p[2] < 0) {
      nx = -nx; ny = -ny; nz = -nz;
    }

    const hw = halfWidths[r];
    const swayVal = hasExplicitAxis ? p[6] : p[3];
    const vUv = (r / rows) * 1.4;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const side = (u - 0.5) * 2.0;
      const fold = Math.sin(u * Math.PI * 2.0 + r * 0.6) * 0.004 * (0.3 + 0.7 * swayVal);
      verts.push(
        p[0] + sx * side * hw + nx * fold,
        p[1] + sy * side * hw + ny * fold,
        p[2] + sz * side * hw + nz * fold
      );
      uvs.push(u, vUv);
      sways.push(swayVal);

      const isEdge = u < 0.16 || u > 0.84 || r >= rows - 1;
      const shade = 0.93 + 0.07 * Math.cos(u * Math.PI * 2.0);
      const col = isEdge ? borderCol : baseCol;
      colors.push(col.r * shade, col.g * shade, col.b * shade);
    }
  }

  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const d = a + stride;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aSway', new THREE.Float32BufferAttribute(sways, 1));
  geo.setIndex(indices);
  if (typeof geo.computeVertexNormals === 'function') geo.computeVertexNormals();
  return geo;
}

// Tailored, twist-free torso cloth drapes with generous chest & collarbone clearance
function clBuildTorsoScarfGeo(style, metrics, mainHex, borderHex, useTexWhite) {
  const fz = metrics.frontZ + 0.028;
  const bz = metrics.backZ - 0.018;
  const sy = metrics.shoulderY + 0.018;
  const sw = metrics.shoulderHalfW * 0.88;

  if (style === 'sari_pallu') {
    const pts = [
      [-sw * 0.95, -0.04, fz + 0.004, -0.55, 0.82, 0.0, 0.06],
      [-sw * 0.35, 0.10, fz + 0.006, -0.45, 0.88, 0.0, 0.03],
      [sw * 0.25, 0.24, fz + 0.004, -0.25, 0.95, 0.0, 0.01],
      [sw * 0.62, 0.31, fz * 0.72, 0.65, 0.58, -0.40, 0.0],
      [sw * 0.78, sy, 0.032, 0.88, 0.0, -0.42, 0.0],
      [sw * 0.82, sy + 0.004, bz * 0.45, 0.92, 0.0, 0.35, 0.0],
      [sw * 0.76, 0.21, bz - 0.004, 1.0, 0.0, 0.0, 0.22],
      [sw * 0.68, 0.06, bz - 0.008, 1.0, 0.0, 0.0, 0.55],
      [sw * 0.62, -0.09, bz - 0.012, 1.0, 0.0, 0.0, 0.90],
    ];
    const hw = [0.052, 0.062, 0.066, 0.058, 0.052, 0.052, 0.060, 0.064, 0.062];
    return clBuildTorsoRibbon(pts, hw, mainHex, borderHex, useTexWhite);
  }

  if (style === 'dupatta' || style === 'odhani') {
    const pts = [
      [-sw * 0.82, 0.08, bz - 0.008, 1.0, 0.0, 0.0, 0.85],
      [-sw * 0.86, 0.23, bz - 0.004, 1.0, 0.0, 0.0, 0.35],
      [-sw * 0.84, sy, 0.025, 0.96, 0.12, 0.0, 0.0],
      [-sw * 0.52, 0.29, fz + 0.002, 0.48, 0.86, 0.0, 0.03],
      [0.0, 0.22, fz + 0.008, 0.0, 1.0, 0.0, 0.05],
      [sw * 0.52, 0.29, fz + 0.002, -0.48, 0.86, 0.0, 0.03],
      [sw * 0.84, sy, 0.025, -0.96, 0.12, 0.0, 0.0],
      [sw * 0.86, 0.23, bz - 0.004, -1.0, 0.0, 0.0, 0.35],
      [sw * 0.82, 0.08, bz - 0.008, -1.0, 0.0, 0.0, 0.85],
    ];
    const hw = [0.046, 0.046, 0.042, 0.044, 0.048, 0.044, 0.042, 0.046, 0.046];
    return clBuildTorsoRibbon(pts, hw, mainHex, borderHex, useTexWhite);
  }

  if (style === 'neck_gamcha') {
    const pts = [
      [0.056, 0.14, fz + 0.008, 1.0, 0.0, 0.0, 0.75],
      [0.064, 0.24, fz + 0.006, 1.0, 0.0, 0.0, 0.30],
      [0.068, 0.31, fz * 0.68, 0.92, 0.25, 0.0, 0.05],
      [0.068, sy + 0.004, 0.032, 0.75, 0.65, 0.0, 0.0],
      [0.0, sy + 0.012, bz * 0.55, 0.0, 1.0, 0.0, 0.0],
      [-0.068, sy + 0.004, 0.032, -0.75, 0.65, 0.0, 0.0],
      [-0.068, 0.31, fz * 0.68, -0.92, 0.25, 0.0, 0.05],
      [-0.064, 0.24, fz + 0.006, -1.0, 0.0, 0.0, 0.30],
      [-0.056, 0.14, fz + 0.008, -1.0, 0.0, 0.0, 0.75],
    ];
    const hw = [0.034, 0.036, 0.034, 0.030, 0.028, 0.030, 0.034, 0.036, 0.034];
    return clBuildTorsoRibbon(pts, hw, mainHex, borderHex, useTexWhite);
  }

  // 'gamcha' over left shoulder: collarbone bridge prevents upper-chest mesh intersection
  const pts = [
    [sw * 0.80, 0.06, fz + 0.008, 1.0, 0.0, 0.0, 0.85],
    [sw * 0.84, 0.19, fz + 0.006, 1.0, 0.0, 0.0, 0.40],
    [sw * 0.85, 0.295, fz - 0.002, 1.0, 0.0, 0.0, 0.08],
    [sw * 0.84, sy + 0.004, 0.038, 1.0, 0.0, 0.0, 0.0],
    [sw * 0.82, sy + 0.004, bz * 0.42, 1.0, 0.0, 0.0, 0.0],
    [sw * 0.79, 0.21, bz - 0.006, 1.0, 0.0, 0.0, 0.45],
    [sw * 0.76, 0.04, bz - 0.009, 1.0, 0.0, 0.0, 0.85],
  ];
  const hw = [0.046, 0.048, 0.046, 0.044, 0.044, 0.048, 0.048];
  return clBuildTorsoRibbon(pts, hw, mainHex, borderHex, useTexWhite);
}

// Nehru Bandi Vest shell in Torso Y-up bone space
function clBuildBandiVestGeo(metrics, vestHex) {
  const fz = metrics.frontZ + 0.008;
  const bz = metrics.backZ - 0.008;
  const rx = metrics.shoulderHalfW * 1.04;
  const parts = [];

  if (typeof THREE.CylinderGeometry === 'function') {
    const shell = new THREE.CylinderGeometry(rx * 0.92, rx * 0.98, 0.40, 14, 1, true, 0.22, Math.PI * 2 - 0.44);
    if (typeof shell.scale === 'function') shell.scale(1.0, 1.0, ((fz - bz) * 0.5) / rx);
    if (typeof shell.translate === 'function') shell.translate(0, 0.14, (fz + bz) * 0.5);
    clSetGeometryVertexColor(shell, vestHex, (vx, vy, vz) => (vy > 0.31 ? 0.86 : 0.94 + 0.06 * Math.sin(vx * 18)));
    parts.push(shell);

    // 4 brass buttons along front placket
    if (typeof THREE.SphereGeometry === 'function') {
      for (let i = 0; i < 4; i++) {
        const b = new THREE.SphereGeometry(0.010, 6, 5);
        if (typeof b.translate === 'function') b.translate(-0.024, 0.04 + i * 0.075, fz + 0.004);
        clSetGeometryVertexColor(b, 0xe8bc52);
        parts.push(b);
      }
    }
  }
  return clMergeGeometriesSimple(parts);
}

// Crossbody Jhola bag in Torso Y-up bone space
function clBuildJholaBagGeo(metrics, strapHex, bagHex) {
  const parts = [];
  const fz = metrics.frontZ + 0.009;
  const bz = metrics.backZ - 0.009;
  const sw = metrics.shoulderHalfW;
  const strapPts = [
    [-sw * 1.10, -0.08, 0.01, 0.0, 0.0, 1.0, 0.0],
    [-sw * 0.30, 0.12, fz, 0.75, 0.65, 0.0, 0.0],
    [sw * 0.72, metrics.shoulderY + 0.01, 0.02, 1.0, 0.0, 0.0, 0.0],
    [-sw * 0.25, 0.12, bz, 0.75, -0.65, 0.0, 0.0],
    [-sw * 1.10, -0.08, 0.01, 0.0, 0.0, 1.0, 0.0],
  ];
  const strap = clBuildTorsoRibbon(strapPts, [0.020, 0.022, 0.020, 0.022, 0.020], strapHex, 0x3b2a22, false);
  parts.push(strap);

  if (typeof THREE.BoxGeometry === 'function') {
    const pouch = new THREE.BoxGeometry(0.055, 0.21, 0.18);
    if (typeof pouch.translate === 'function') pouch.translate(-sw * 1.24, -0.16, 0.01);
    clSetGeometryVertexColor(pouch, bagHex, (vx, vy, vz) => (vy > -0.10 ? 0.86 : 1.0));
    parts.push(pouch);
  }
  return clMergeGeometriesSimple(parts);
}

function clBuildMalaNecklaceGeo(metrics) {
  if (typeof THREE.SphereGeometry !== 'function') return new THREE.BufferGeometry();
  const beads = [];
  const count = 14;
  const fz = metrics.frontZ * 0.74;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const ang = (t - 0.5) * Math.PI * 1.15;
    const bx = Math.sin(ang) * 0.082;
    const by = 0.265 + (1.0 - Math.cos(ang)) * 0.075;
    const bz = Math.cos(ang) * fz + 0.014;
    const g = new THREE.SphereGeometry(i === 6 || i === 7 ? 0.014 : 0.011, 6, 5);
    if (typeof g.translate === 'function') g.translate(bx, by, bz);
    clSetGeometryVertexColor(g, i % 2 === 0 ? 0xc24830 : 0x7c4628);
    beads.push(g);
  }
  return clMergeGeometriesSimple(beads);
}

// Sculpted Pagdi turban in Head-bone Y-up space (+Y=up, +Z=front)
// Lifted cleanly above eyebrows & tilak so full forehead remains visible.
function clBuildHeadPagdiGeo(mainHex, accentHex, crownY) {
  if (typeof THREE.TorusGeometry !== 'function') return new THREE.BufferGeometry();
  const coils = [];
  const baseY = Math.max(0.156, crownY - 0.032);
  const specs = [
    { r: 0.114, tube: 0.032, y: baseY, rx: Math.PI / 2 - 0.08, rz: -0.06, col: mainHex },
    { r: 0.108, tube: 0.030, y: baseY + 0.026, rx: Math.PI / 2 - 0.14, rz: 0.08, col: accentHex },
    { r: 0.098, tube: 0.028, y: baseY + 0.050, rx: Math.PI / 2 - 0.04, rz: 0.06, col: mainHex },
    { r: 0.076, tube: 0.026, y: baseY + 0.072, rx: Math.PI / 2 - 0.10, rz: -0.05, col: accentHex },
  ];
  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const g = new THREE.TorusGeometry(sp.r, sp.tube, 8, 16);
    if (typeof g.rotateX === 'function') g.rotateX(sp.rx);
    if (typeof g.rotateZ === 'function') g.rotateZ(sp.rz);
    if (typeof g.translate === 'function') g.translate(0, sp.y, -0.010);
    clSetGeometryVertexColor(g, sp.col, (vx, vy, vz) => 0.88 + 0.12 * Math.sin(vx * 24 + vz * 18));
    coils.push(g);
  }
  if (typeof THREE.SphereGeometry === 'function') {
    const cap = new THREE.SphereGeometry(0.100, 10, 8);
    if (typeof cap.scale === 'function') cap.scale(1.0, 0.60, 1.04);
    if (typeof cap.translate === 'function') cap.translate(0, baseY + 0.045, -0.012);
    clSetGeometryVertexColor(cap, mainHex);
    coils.push(cap);
  }
  return clMergeGeometriesSimple(coils);
}

// Jasmine Gajra / Floral Wreath in Head-bone Y-up space
function clBuildFloralHeadGeo(kind, headBounds, flowerHex, accentHex) {
  if (typeof THREE.SphereGeometry !== 'function') return new THREE.BufferGeometry();
  const blooms = [];
  if (kind === 'gajra') {
    const bz = headBounds.backHairZ - 0.006;
    const count = 9;
    for (let i = 0; i < count; i++) {
      const a = ((i / (count - 1)) - 0.5) * Math.PI * 1.1;
      const g = new THREE.SphereGeometry(i % 2 === 0 ? 0.017 : 0.014, 6, 5);
      if (typeof g.translate === 'function') {
        g.translate(Math.sin(a) * 0.052, 0.095 + Math.cos(a) * 0.032, bz + Math.abs(Math.sin(a)) * 0.018);
      }
      clSetGeometryVertexColor(g, i % 3 === 1 ? accentHex : flowerHex);
      blooms.push(g);
    }
  } else if (kind === 'headband') {
    if (typeof THREE.TorusGeometry === 'function') {
      const band = new THREE.TorusGeometry(0.106, 0.016, 6, 16);
      if (typeof band.rotateX === 'function') band.rotateX(Math.PI / 2 + 0.18);
      if (typeof band.translate === 'function') band.translate(0, headBounds.crownY - 0.078, -0.005);
      clSetGeometryVertexColor(band, flowerHex);
      blooms.push(band);
    }
  } else {
    // floral_wreath around crown
    const count = 12;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const g = new THREE.SphereGeometry(0.018, 6, 5);
      if (typeof g.translate === 'function') {
        g.translate(Math.sin(a) * 0.102, headBounds.crownY - 0.068, Math.cos(a) * 0.112 - 0.006);
      }
      clSetGeometryVertexColor(g, i % 2 === 0 ? flowerHex : accentHex);
      blooms.push(g);
    }
  }
  return clMergeGeometriesSimple(blooms);
}

// Jhumka bell earrings in Head-bone Y-up space
function clBuildJhumkaEarringsGeo(earX, isGold) {
  const parts = [];
  const colHex = isGold ? 0xe6b446 : 0xd2d8de;
  const pearlHex = 0xfaf2e2;
  for (const side of [-1, 1]) {
    const x = side * (earX + 0.004);
    if (typeof THREE.ConeGeometry === 'function') {
      const bell = new THREE.ConeGeometry(0.012, 0.022, 8);
      if (typeof bell.translate === 'function') bell.translate(x, 0.036, 0.006);
      clSetGeometryVertexColor(bell, colHex);
      parts.push(bell);
    }
    if (typeof THREE.SphereGeometry === 'function') {
      const drop = new THREE.SphereGeometry(0.007, 6, 5);
      if (typeof drop.translate === 'function') drop.translate(x, 0.021, 0.006);
      clSetGeometryVertexColor(drop, pearlHex);
      parts.push(drop);
    }
  }
  return clMergeGeometriesSimple(parts);
}

// Hand-held props built in world-up Y-up orientation, then aligned to hand bone via invHandQuat
function clBuildHandPropGeo(kind) {
  const parts = [];
  if (kind === 'walking_staff') {
    if (typeof THREE.CylinderGeometry === 'function') {
      const shaft = new THREE.CylinderGeometry(0.015, 0.012, 1.24, 7);
      if (typeof shaft.translate === 'function') shaft.translate(0, -0.34, 0.02);
      clSetGeometryVertexColor(shaft, 0x5c3c22);
      parts.push(shaft);
      const knob = new THREE.CylinderGeometry(0.021, 0.017, 0.045, 7);
      if (typeof knob.translate === 'function') knob.translate(0, 0.29, 0.02);
      clSetGeometryVertexColor(knob, 0xd8a846);
      parts.push(knob);
    }
  } else if (kind === 'brass_kalash') {
    if (typeof THREE.LatheGeometry === 'function' && typeof THREE.Vector2 === 'function') {
      const profile = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.060, 0.006),
        new THREE.Vector2(0.112, 0.072),
        new THREE.Vector2(0.115, 0.130),
        new THREE.Vector2(0.065, 0.188),
        new THREE.Vector2(0.055, 0.215),
        new THREE.Vector2(0.078, 0.240),
        new THREE.Vector2(0.064, 0.240),
      ];
      const pot = new THREE.LatheGeometry(profile, 12);
      if (typeof pot.translate === 'function') pot.translate(-0.04, -0.10, 0.03);
      clSetGeometryVertexColor(pot, 0xd9a646, (vx, vy) => 0.92 + 0.08 * Math.sin(vy * 40));
      parts.push(pot);
    }
  } else if (kind === 'flower_basket') {
    if (typeof THREE.CylinderGeometry === 'function') {
      const basket = new THREE.CylinderGeometry(0.14, 0.095, 0.10, 10);
      if (typeof basket.translate === 'function') basket.translate(-0.04, -0.08, 0.04);
      clSetGeometryVertexColor(basket, 0xb8864b);
      parts.push(basket);
    }
    if (typeof THREE.SphereGeometry === 'function') {
      const flowerCols = [0xef8a22, 0xf2ba2e, 0xfaf2de, 0xc83254];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = i === 0 ? 0.0 : 0.072;
        const b = new THREE.SphereGeometry(0.034, 6, 5);
        if (typeof b.translate === 'function') {
          b.translate(-0.04 + Math.cos(a) * r, -0.02 + (i % 2) * 0.015, 0.04 + Math.sin(a) * r);
        }
        clSetGeometryVertexColor(b, flowerCols[i % flowerCols.length]);
        parts.push(b);
      }
    }
  } else if (kind === 'tea_tray') {
    if (typeof THREE.CylinderGeometry === 'function') {
      const tray = new THREE.CylinderGeometry(0.15, 0.13, 0.016, 12);
      if (typeof tray.translate === 'function') tray.translate(-0.04, -0.04, 0.06);
      clSetGeometryVertexColor(tray, 0xc89a44);
      parts.push(tray);
      const kettle = new THREE.CylinderGeometry(0.045, 0.065, 0.11, 9);
      if (typeof kettle.translate === 'function') kettle.translate(-0.05, 0.02, 0.06);
      clSetGeometryVertexColor(kettle, 0xdca84a);
      parts.push(kettle);
      for (const kx of [-0.11, 0.02]) {
        const cup = new THREE.CylinderGeometry(0.024, 0.018, 0.045, 7);
        if (typeof cup.translate === 'function') cup.translate(kx, -0.01, 0.11);
        clSetGeometryVertexColor(cup, 0xb85838);
        parts.push(cup);
      }
    }
  }
  return clMergeGeometriesSimple(parts);
}

function clBuildBanglesGeo() {
  if (typeof THREE.TorusGeometry !== 'function') return new THREE.BufferGeometry();
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.TorusGeometry(0.038, 0.006, 5, 10);
    if (typeof g.rotateX === 'function') g.rotateX(Math.PI / 2);
    if (typeof g.translate === 'function') g.translate(0, 0.05 + i * 0.015, 0);
    clSetGeometryVertexColor(g, i === 1 ? 0xc83230 : 0xebc04e);
    rings.push(g);
  }
  return clMergeGeometriesSimple(rings);
}

function clBuildStrawHatGeometry(strawHex = 0xd9b97a, bandHex = 0x8f3e2d) {
  if (typeof THREE.LatheGeometry === 'function' && typeof THREE.Vector2 === 'function') {
    const profile = [
      new THREE.Vector2(0.0, 0.11),
      new THREE.Vector2(0.06, 0.102),
      new THREE.Vector2(0.105, 0.068),
      new THREE.Vector2(0.112, 0.022),
      new THREE.Vector2(0.145, 0.012),
      new THREE.Vector2(0.245, -0.018),
      new THREE.Vector2(0.270, -0.026),
      new THREE.Vector2(0.245, -0.030),
      new THREE.Vector2(0.115, 0.010),
    ];
    const g = new THREE.LatheGeometry(profile, 16);
    if (typeof g.rotateX === 'function') g.rotateX(Math.PI / 2);
    const bandCol = new THREE.Color(bandHex);
    const strawCol = new THREE.Color(strawHex);
    const pos = g.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.array[i * 3];
      const vy = pos.array[i * 3 + 1];
      const vz = pos.array[i * 3 + 2];
      const r = Math.hypot(vx, vy);
      const isBand = vz > 0.015 && vz < 0.044 && r < 0.125;
      const weave = 0.90 + 0.10 * Math.sin(r * 65.0) * Math.cos(Math.atan2(vy, vx) * 12.0);
      const c = isBand ? bandCol : strawCol;
      cols[i * 3] = c.r * weave;
      cols[i * 3 + 1] = c.g * weave;
      cols[i * 3 + 2] = c.b * weave;
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    return g;
  }
  return new THREE.BufferGeometry();
}

function clResolveActorTarget(actorRoot) {
  if (!actorRoot) return { target: actorRoot, scale: 1.0, zBase: 0.0 };
  let cur = actorRoot;
  let depth = 0;
  while (cur && cur.parent && !cur.parent.isScene && depth < 4) {
    if (cur.userData && (cur.userData.isActorHolder || cur.userData.isProceduralVillager)) break;
    cur = cur.parent;
    depth++;
  }
  const target = (cur && cur.parent && cur.parent.isScene) ? cur : actorRoot;
  let height = 1.68;
  let zBase = 0.0;
  if (typeof THREE.Box3 === 'function') {
    try {
      const box = new THREE.Box3().setFromObject(target);
      if (box && typeof box.isEmpty === 'function' && !box.isEmpty()) {
        const spanZ = box.max.z - box.min.z;
        if (Number.isFinite(spanZ) && spanZ > 0.5 && spanZ < 3.0) {
          height = spanZ;
          zBase = box.min.z - (target.position ? target.position.z : 0);
        }
      }
    } catch (_) {}
  }
  return { target, scale: clClamp(height / 1.68, 0.72, 1.25), zBase, height };
}

function clDetectAnimalRoot(root) {
  if (!root) return false;
  if (root.userData && root.userData.isAnimal !== undefined) return Boolean(root.userData.isAnimal);
  if (root.userData && root.userData.isStylizedCast) return false;
  let animal = false;
  let hasHumanSig = false;
  const animalRe = /(cow|bull|calf|dog|puppy|cat|kitten|goat|squirrel|peacock|peafowl|parrot|stork|bird|animalarmature|muzzle|hoof|hooves|horn|horns|beak|snout|wing_l|wing_r|fan_l|fan_r|goat_mat|cat_albedo|lambert2sg|tail_)/i;
  const humanRe = /(humanarmature|characterarmature|rig-snow|rig-rain|geo-snow|geo-rain|mat-rain|snow\.|_flat|shirt|pants|dress|farmer_|casual2_|beach_)/i;
  if (typeof root.traverse === 'function') {
    root.traverse((o) => {
      if (animal || !o) return;
      const parts = [o.name || ''];
      if (o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (let i = 0; i < ms.length; i++) {
          if (ms[i] && ms[i].name) parts.push(ms[i].name);
        }
      }
      const nm = parts.join(' ').toLowerCase();
      if (animalRe.test(nm)) {
        animal = true;
      } else if (humanRe.test(nm)) {
        hasHumanSig = true;
      }
    });
  }
  if (!animal && !hasHumanSig && typeof THREE.Box3 === 'function') {
    try {
      const box = new THREE.Box3().setFromObject(root);
      if (box && typeof box.isEmpty === 'function' && !box.isEmpty()) {
        const dx = box.max.x - box.min.x;
        const dy = box.max.y - box.min.y;
        const dz = box.max.z - box.min.z;
        if (dz < 1.12 || Math.max(dx, dy) > dz * 1.18) {
          animal = true;
        }
      }
    } catch (_) {}
  }
  return animal;
}

function buildProceduralIndianVillager(variantSeed = 0, wind = null, envConfig = null, opts = {}) {
  if (typeof THREE === 'undefined') return null;
  const seedNum = typeof variantSeed === 'string' ? clHashString(variantSeed) : (variantSeed | 0);
  const rng = clMakeRng(seedNum + 4111);

  const root = new THREE.Group();
  root.name = `procedural-indian-villager-${Math.abs(seedNum)}`;
  root.userData.isProceduralVillager = true;
  root.userData.isCastActor = true;
  root.userData.noNormalInk = true;

  const isFemale = opts.isFemale !== undefined ? Boolean(opts.isFemale) : rng() < 0.46;
  const skinHex = CHAR_SKIN_PALETTE[Math.floor(rng() * CHAR_SKIN_PALETTE.length)];
  const kurtaHex = CHAR_HANDLOOM_PALETTE[Math.floor(rng() * CHAR_HANDLOOM_PALETTE.length)];
  const dhotiHex = rng() < 0.55 ? 0xeadbc0 : CHAR_HANDLOOM_PALETTE[(Math.floor(rng() * CHAR_HANDLOOM_PALETTE.length) + 3) % CHAR_HANDLOOM_PALETTE.length];
  const gamchaHex = CHAR_HANDLOOM_PALETTE[(Math.floor(rng() * CHAR_HANDLOOM_PALETTE.length) + 2) % CHAR_HANDLOOM_PALETTE.length];
  const borderHex = 0xf2e3c2;
  const hairHex = rng() < 0.18 ? 0x726d68 : 0x26201c;
  const heightScale = 0.94 + rng() * 0.11;

  const skinMat = new THREE.MeshStandardMaterial({ name: 'villager_skin', color: skinHex, roughness: 0.78, metalness: 0.0, envMapIntensity: 0.36 });
  const garmentMat = new THREE.MeshStandardMaterial({ name: 'villager_garment', color: 0xffffff, vertexColors: true, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.35, side: THREE.DoubleSide });
  const hairMat = new THREE.MeshStandardMaterial({ name: 'villager_hair', color: hairHex, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.30 });
  const windClothMat = new THREE.MeshStandardMaterial({ name: 'villager_gamcha', color: 0xffffff, vertexColors: true, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.35, side: THREE.DoubleSide });

  const cyl = (rt, rb, h, seg = 10) => {
    const g = typeof THREE.CylinderGeometry === 'function' ? new THREE.CylinderGeometry(rt, rb, h, seg, 1) : new THREE.BufferGeometry();
    if (typeof g.rotateX === 'function') g.rotateX(Math.PI / 2);
    return g;
  };
  const sph = (r, w = 10, h = 8) => (typeof THREE.SphereGeometry === 'function' ? new THREE.SphereGeometry(r, w, h) : new THREE.BufferGeometry());

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0, 0.90);
  root.add(pelvis);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(0, 0.095, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0, -0.095, 0);
  pelvis.add(leftLeg, rightLeg);

  for (const [legGroup] of [[leftLeg, 1], [rightLeg, -1]]) {
    const thighG = cyl(isFemale ? 0.088 : 0.082, isFemale ? 0.072 : 0.064, 0.44, 9);
    if (typeof thighG.translate === 'function') thighG.translate(0, 0, -0.22);
    clSetGeometryVertexColor(thighG, dhotiHex);
    const shinG = cyl(isFemale ? 0.068 : 0.060, 0.044, 0.40, 8);
    if (typeof shinG.translate === 'function') shinG.translate(0, 0, -0.64);
    clSetGeometryVertexColor(shinG, isFemale ? dhotiHex : skinHex);
    const footG = typeof THREE.BoxGeometry === 'function' ? new THREE.BoxGeometry(0.21, 0.085, 0.055) : new THREE.BufferGeometry();
    if (typeof footG.translate === 'function') footG.translate(0.045, 0, -0.87);
    const legCloth = new THREE.Mesh(thighG, garmentMat);
    const legLower = new THREE.Mesh(shinG, isFemale ? garmentMat : skinMat);
    const foot = new THREE.Mesh(footG, hairMat);
    legCloth.castShadow = legLower.castShadow = foot.castShadow = true;
    legGroup.add(legCloth, legLower, foot);
  }

  const torso = new THREE.Group();
  torso.position.set(0, 0, 0.02);
  pelvis.add(torso);

  const skirtG = cyl(0.138, isFemale ? 0.195 : 0.165, 0.34, 12);
  if (typeof skirtG.translate === 'function') skirtG.translate(0, 0, 0.02);
  clSetGeometryVertexColor(skirtG, isFemale ? dhotiHex : kurtaHex);
  const chestG = cyl(isFemale ? 0.132 : 0.156, 0.128, 0.42, 12);
  if (typeof chestG.translate === 'function') chestG.translate(0, 0, 0.34);
  if (typeof chestG.scale === 'function') chestG.scale(0.84, 1.12, 1.0);
  clSetGeometryVertexColor(chestG, kurtaHex);
  const torsoMesh = new THREE.Mesh(clMergeGeometriesSimple([skirtG, chestG]), garmentMat);
  torsoMesh.castShadow = torsoMesh.receiveShadow = true;
  torso.add(torsoMesh);

  const leftArm = new THREE.Group();
  leftArm.position.set(0, isFemale ? 0.165 : 0.190, 0.50);
  const rightArm = new THREE.Group();
  rightArm.position.set(0, -(isFemale ? 0.165 : 0.190), 0.50);
  torso.add(leftArm, rightArm);

  for (const armGroup of [leftArm, rightArm]) {
    const sleeveG = cyl(0.050, 0.044, 0.24, 8);
    if (typeof sleeveG.translate === 'function') sleeveG.translate(0, 0, -0.11);
    clSetGeometryVertexColor(sleeveG, kurtaHex);
    const forearmG = cyl(0.038, 0.030, 0.26, 8);
    if (typeof forearmG.translate === 'function') forearmG.translate(0.015, 0, -0.35);
    const handG = sph(0.036, 7, 6);
    if (typeof handG.translate === 'function') handG.translate(0.02, 0, -0.49);
    armGroup.add(new THREE.Mesh(sleeveG, garmentMat), new THREE.Mesh(forearmG, skinMat), new THREE.Mesh(handG, skinMat));
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0.01, 0, 0.58);
  torso.add(headGroup);
  const neckG = cyl(0.048, 0.056, 0.11, 8);
  if (typeof neckG.translate === 'function') neckG.translate(0, 0, 0.04);
  const headG = sph(0.108, 12, 10);
  if (typeof headG.scale === 'function') headG.scale(0.95, 0.88, 1.12);
  if (typeof headG.translate === 'function') headG.translate(0, 0, 0.16);
  headGroup.add(new THREE.Mesh(neckG, skinMat), new THREE.Mesh(headG, skinMat));

  const hairG = sph(0.112, 10, 8);
  if (typeof hairG.scale === 'function') hairG.scale(0.96, 0.90, 0.98);
  if (typeof hairG.translate === 'function') hairG.translate(-0.014, 0, 0.185);
  headGroup.add(new THREE.Mesh(hairG, hairMat));

  // Z-up gamcha/dupatta drape
  const pts = [
    [0.14, 0.12, 0.98, 1.0],
    [0.15, 0.12, 1.18, 0.55],
    [0.02, 0.13, 1.44, 0.0],
    [-0.14, 0.11, 1.18, 0.55],
    [-0.15, 0.10, 0.94, 1.0],
  ];
  const gamchaGeo = clBuildTorsoRibbon(pts, [0.068, 0.07, 0.056, 0.07, 0.074], gamchaHex, borderHex, false);
  const gamchaMesh = new THREE.Mesh(gamchaGeo, windClothMat);
  gamchaMesh.castShadow = true;
  root.add(gamchaMesh);

  if (!isFemale && rng() < 0.52) {
    const hatGeo = clBuildStrawHatGeometry(0xd9b97a, gamchaHex);
    const hatMesh = new THREE.Mesh(hatGeo, garmentMat);
    hatMesh.position.set(-0.005, 0, 0.24);
    headGroup.add(hatMesh);
  }

  root.scale.setScalar(heightScale);
  enhanceCharacterMaterial(root, {
    sunDirUniform: opts.sunDirUniform,
    sunLightScaleUniform: opts.sunLightScaleUniform,
    sssStrengthUniform: opts.sssStrengthUniform,
    nightUniform: opts.nightUniform,
    cloneMaterials: false,
    useWatercolor: false,
  });

  if (wind && typeof applyGlobalWind === 'function') {
    applyGlobalWind(windClothMat, wind, {
      cacheKey: 'char-proc-gamcha-wind',
      heightAttr: 'aSway',
      heightExponent: 1.5,
      strength: 0.42,
      stiffness: 0.45,
      flutter: 0.36,
      bendZFactor: 0.12,
      instanced: false,
    });
  }

  const phaseOffset = rng() * Math.PI * 2;
  root.userData.animate = function animateProceduralVillager(time, walkSpeed = 0.0) {
    const t = (Number.isFinite(time) ? time : 0) + phaseOffset;
    const spd = Number.isFinite(walkSpeed) ? walkSpeed : 0.0;
    if (spd > 0.05) {
      const stride = t * (3.6 + spd * 1.4);
      const amp = clClamp(spd * 0.38, 0.12, 0.46);
      leftLeg.rotation.y = Math.sin(stride) * amp;
      rightLeg.rotation.y = -Math.sin(stride) * amp;
      leftArm.rotation.y = -Math.sin(stride) * amp * 0.72;
      rightArm.rotation.y = Math.sin(stride) * amp * 0.72;
      pelvis.position.z = 0.90 + Math.abs(Math.sin(stride)) * 0.028;
    } else {
      leftLeg.rotation.y = rightLeg.rotation.y = 0;
      leftArm.rotation.y = Math.sin(t * 1.4) * 0.025;
      rightArm.rotation.y = -Math.sin(t * 1.4) * 0.025;
      pelvis.position.z = 0.90 + Math.sin(t * 2.0) * 0.005;
      headGroup.rotation.z = Math.sin(t * 0.75) * 0.08;
    }
  };
  return root;
}

function createCharacterLookSystem(scene, windOrOpts, envConfigArg, atmoArg, extraOpts = {}) {
  const isOptsObj = windOrOpts && typeof windOrOpts === 'object' && typeof windOrOpts.update !== 'function' && !windOrOpts.uniforms;
  const opts = isOptsObj ? windOrOpts : (extraOpts || {});
  const wind = isOptsObj ? (opts.wind || null) : windOrOpts;
  const envConfig = isOptsObj ? (opts.envConfig || null) : envConfigArg;
  const atmo = isOptsObj ? (opts.atmo || null) : atmoArg;

  const group = new THREE.Group();
  group.name = 'character-look-group';
  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  const paperTex = opts.paperTex || (opts.clothKhadi ? opts : null);
  const paperMap = opts.paperMap || (paperTex ? paperTex.coldPressPaper : null);

  const sunDirUniform = opts.sunDirUniform || (atmo && atmo.uniforms && atmo.uniforms.sunDir) || {
    value: new THREE.Vector3(0.44, -0.58, 0.68).normalize(),
  };
  const sunLightScaleUniform = opts.sunLightScaleUniform || (atmo && atmo.uniforms && atmo.uniforms.sunLightScale) || {
    value: envConfig?.painterly?.sunWarmth ?? 1.10,
  };
  const sssStrengthUniform = opts.sssStrengthUniform || {
    value: envConfig?.painterly?.sssStrength ?? 0.68,
  };
  const skyTopUniform = opts.skyTopUniform || { value: new THREE.Color(0x7daee0) };
  const skyHorizonUniform = opts.skyHorizonUniform || { value: new THREE.Color(0xffd49e) };
  const timeUniform = opts.timeUniform || { value: 0.0 };
  const nightUniform = opts.nightUniform || { value: 0.0 };
  const shadowTintUniform = opts.shadowTintUniform || { value: new THREE.Color(0x56548a) };
  const warmLiftUniform = opts.warmLiftUniform || { value: new THREE.Color(0xfff0c8) };

  const useWatercolor = typeof createWatercolorMaterial === 'function' && opts.useWatercolor !== false;

  const qualityState = {
    name: envConfig?.quality || 'medium',
    maxShadowDist: 95,
    maxAccentDist: 95,
    enableMicroMotion: true,
    enableShadows: true,
  };

  function setQuality(preset) {
    const qName = (typeof preset === 'string' ? preset : preset?.name) || 'medium';
    qualityState.name = qName;
    if (qName === 'low') {
      qualityState.maxShadowDist = 52;
      qualityState.maxAccentDist = 52;
      qualityState.enableMicroMotion = false;
      qualityState.enableShadows = true;
    } else if (qName === 'high' || qName === 'cinematic') {
      qualityState.maxShadowDist = 115;
      qualityState.maxAccentDist = 115;
      qualityState.enableMicroMotion = true;
      qualityState.enableShadows = true;
    } else {
      qualityState.maxShadowDist = 95;
      qualityState.maxAccentDist = 95;
      qualityState.enableMicroMotion = true;
      qualityState.enableShadows = true;
    }
    stats.quality = qName;
  }

  // ---------------------------------------------------------------------------
  // 1. Dynamic Grounded Contact Shadows (1 InstancedMesh draw call)
  // ---------------------------------------------------------------------------
  const MAX_SHADOW_ACTORS = 96;
  const shadowTex = clBuildContactShadowTexture();
  const shadowGeo = typeof THREE.PlaneGeometry === 'function' ? new THREE.PlaneGeometry(2.0, 2.0) : new THREE.BufferGeometry();
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: shadowTex,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  shadowMat.userData = { noNormalInk: true };

  let shadowMesh = null;
  if (typeof THREE.InstancedMesh === 'function') {
    shadowMesh = new THREE.InstancedMesh(shadowGeo, shadowMat, MAX_SHADOW_ACTORS);
    shadowMesh.name = 'character-contact-shadows';
    shadowMesh.count = 0;
    shadowMesh.frustumCulled = false;
    shadowMesh.castShadow = false;
    shadowMesh.receiveShadow = false;
    shadowMesh.userData.noNormalInk = true;
    group.add(shadowMesh);
  }

  const shadowActors = [];
  const shadowActorMap = new Map();
  const microMotionActors = [];
  const microActorSet = new Set();

  // ---------------------------------------------------------------------------
  // 2. Shared Watercolor / Painterly Materials for Bone-Bound Attire & Props
  // ---------------------------------------------------------------------------
  function makeSharedAccentMat(name, washMap, tintHex, withWind = false) {
    if (useWatercolor) {
      const m = createWatercolorMaterial({
        role: 'character',
        washMap: washMap || null,
        paperMap,
        tint: tintHex,
        vertexColors: true,
        doubleSide: true,
        sunDirUniform,
        skyTopUniform,
        skyHorizonUniform,
        timeUniform,
        nightUniform,
        shadowTintUniform,
        warmLiftUniform,
        wind: withWind ? wind : null,
        windOpts: withWind
          ? {
              cacheKey: 'char-aSway-cloth',
              heightAttr: 'aSway',
              heightExponent: 1.5,
              strength: 0.36,
              stiffness: 0.48,
              flutter: 0.32,
              bendZFactor: 0.08,
              instanced: false,
            }
          : null,
      });
      m.name = name;
      m.userData = m.userData || {};
      m.userData.kpStyled = true;
      m.userData.noNormalInk = true;
      return m;
    }

    const m = new THREE.MeshStandardMaterial({
      name,
      color: tintHex,
      map: washMap || null,
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.35,
      side: THREE.DoubleSide,
    });
    clInjectPainterlyShader(m, {
      sunDirUniform,
      sunLightScaleUniform,
      sssStrengthUniform,
      nightUniform,
      sssTint: [1.10, 0.92, 0.68],
      rimAmt: 0.72,
      wrapAmt: 0.28,
      brushAmp: 0.10,
    });
    if (withWind && wind && typeof applyGlobalWind === 'function') {
      applyGlobalWind(m, wind, {
        cacheKey: 'kesarganj-char-asway-wind',
        heightAttr: 'aSway',
        heightExponent: 1.5,
        strength: 0.36,
        stiffness: 0.48,
        flutter: 0.32,
        bendZFactor: 0.08,
        instanced: false,
      });
    }
    return m;
  }

  const clothMatsByKey = new Map();
  function getClothMat(clothKey, withWind) {
    const k = `${clothKey || 'solid'}:${withWind ? 1 : 0}`;
    if (clothMatsByKey.has(k)) return clothMatsByKey.get(k);
    const tex = clResolveClothTex(paperTex, clothKey);
    const m = makeSharedAccentMat(`indian_cloth_${k}`, tex, 0xffffff, withWind);
    clothMatsByKey.set(k, m);
    return m;
  }

  const sharedPropMat = makeSharedAccentMat('indian_prop_shared', null, 0xffffff, false);
  const materialCache = new Map();

  const stats = {
    enhancedRoots: 0,
    shadowActors: 0,
    activeShadows: 0,
    shadowDrawCalls: shadowMesh ? 1 : 0,
    accentCount: 0,
    accentDrawCalls: 0,
    proceduralVillagers: 0,
    uniqueVibes: 0,
    quality: qualityState.name,
  };
  const seenVibes = new Set();

  setQuality(envConfig?.preset || envConfig?.quality || 'medium');

  function registerShadowActor(obj, radius = 0.36, opts = {}) {
    if (!obj || opts.flying || radius <= 0) return null;
    if (shadowActorMap.has(obj)) {
      const existing = shadowActorMap.get(obj);
      existing.radius = radius;
      if (opts.aspectX) existing.aspectX = opts.aspectX;
      if (opts.aspectY) existing.aspectY = opts.aspectY;
      if (Number.isFinite(opts.zOffset)) existing.zOffset = opts.zOffset;
      return existing;
    }
    if (shadowActors.length >= MAX_SHADOW_ACTORS) return null;
    const entry = {
      obj,
      radius: Number.isFinite(radius) ? radius : 0.36,
      aspectX: Number.isFinite(opts.aspectX) ? opts.aspectX : 1.0,
      aspectY: Number.isFinite(opts.aspectY) ? opts.aspectY : 1.0,
      zOffset: Number.isFinite(opts.zOffset) ? opts.zOffset : 0.0,
      groundFn: typeof opts.groundFn === 'function' ? opts.groundFn : null,
      phase: (shadowActors.length * 0.73) % (Math.PI * 2),
    };
    shadowActors.push(entry);
    shadowActorMap.set(obj, entry);
    stats.shadowActors = shadowActors.length;
    return entry;
  }

  function inferShadowSpec(root) {
    let isFlying = false;
    let castShadowAny = false;
    let isAnimal = false;
    let species = 'human';

    if (root && typeof root.traverse === 'function') {
      root.traverse((o) => {
        if (!o) return;
        if (o.isMesh && o.castShadow !== false) castShadowAny = true;
        const nm = ((o.name || '') + ' ' + ((o.material && o.material.name) || '')).toLowerCase();
        if (/(parrot|stork|bird_fly|wing_fly)/i.test(nm)) isFlying = true;
        if (/(cow|bull|calf)/i.test(nm)) { isAnimal = true; species = 'cow'; }
        else if (/(dog|puppy)/i.test(nm)) { isAnimal = true; species = 'dog'; }
        else if (/(cat|kitten)/i.test(nm)) { isAnimal = true; species = 'cat'; }
        else if (/(goat)/i.test(nm)) { isAnimal = true; species = 'goat'; }
        else if (/(squirrel)/i.test(nm)) { isAnimal = true; species = 'squirrel'; }
        else if (/(peacock|peafowl)/i.test(nm)) { isAnimal = true; species = 'peacock'; }
        else if (/(bird|sparrow|pigeon)/i.test(nm)) { isAnimal = true; species = 'bird'; }
      });
    }

    if (!castShadowAny || isFlying) return { skip: true, isAnimal, species };

    let radius = 0.36;
    let aspectX = 1.0;
    let aspectY = 1.0;
    if (species === 'cow') { radius = 0.64; aspectX = 1.45; aspectY = 0.85; }
    else if (species === 'goat') { radius = 0.38; aspectX = 1.32; aspectY = 0.85; }
    else if (species === 'dog') { radius = 0.30; aspectX = 1.34; aspectY = 0.82; }
    else if (species === 'peacock') { radius = 0.34; aspectX = 1.25; aspectY = 0.90; }
    else if (species === 'cat') { radius = 0.21; aspectX = 1.22; aspectY = 0.88; }
    else if (species === 'squirrel') { radius = 0.16; aspectX = 1.20; aspectY = 0.90; }
    else if (species === 'bird') { radius = 0.14; aspectX = 1.10; aspectY = 0.95; }
    else if (typeof THREE.Box3 === 'function') {
      try {
        const box = new THREE.Box3().setFromObject(root);
        if (box && typeof box.isEmpty === 'function' && !box.isEmpty()) {
          const dx = box.max.x - box.min.x;
          const dy = box.max.y - box.min.y;
          const dz = box.max.z - box.min.z;
          const horiz = Math.max(dx, dy);
          if (dz < 0.35 && horiz < 0.45) {
            radius = 0.17;
            isAnimal = true;
          } else if (dz < 1.15 && horiz > dz * 1.1) {
            radius = clClamp(horiz * 0.44, 0.20, 0.68);
            aspectX = 1.32;
            aspectY = 0.85;
            isAnimal = true;
          } else {
            radius = clClamp(horiz * 0.42, 0.28, 0.44);
          }
        }
      } catch (_) {}
    }

    return { skip: false, radius, aspectX, aspectY, isAnimal, species };
  }

  function attachIndianAccents(actorRoot, roleSeed = 0, opts = {}) {
    if (!actorRoot) return null;
    if (!actorRoot.userData) actorRoot.userData = {};
    if (actorRoot.userData.__indianAccentsAttached) {
      return actorRoot.userData.__indianAccentsGroup || null;
    }
    if (opts.isAnimal || clDetectAnimalRoot(actorRoot)) {
      actorRoot.userData.__indianAccentsAttached = true;
      return null;
    }

    const resolved = clResolveActorTarget(actorRoot);
    const target = resolved.target || actorRoot;
    const vibe = clResolveVibe(target, roleSeed, opts);
    target.userData = target.userData || {};
    target.userData.charVibe = vibe;
    target.userData.vibeId = vibe.id;
    target.userData.vibeName = vibe.name;
    actorRoot.userData.charVibe = vibe;
    actorRoot.userData.vibeId = vibe.id;
    actorRoot.userData.vibeName = vibe.name;

    seenVibes.add(vibe.id);
    stats.uniqueVibes = seenVibes.size;

    if (typeof target.updateMatrixWorld === 'function') target.updateMatrixWorld(true);
    if (typeof target.traverse === 'function') {
      target.traverse((o) => {
        if (o && o.isSkinnedMesh && o.skeleton && typeof o.skeleton.update === 'function') {
          o.skeleton.update();
        }
      });
    }
    if (typeof target.updateMatrixWorld === 'function') target.updateMatrixWorld(true);

    const headBone = clFindBone(target, /^head$/i);
    const torsoBone = clFindBone(target, /^torso$/i) || clFindBone(target, /(chest|upperchest|spine2)/i);
    const handRBone = clFindBone(target, /^(wristr|palmr)$/i) || clFindBone(target, /(wrist|palm|hand).*r|right.*(wrist|palm|hand)/i);
    const handLBone = clFindBone(target, /^(wristl|palml)$/i) || clFindBone(target, /(wrist|palm|hand).*l|left.*(wrist|palm|hand)/i);

    let attachedMeshes = 0;
    const rootAccentGroup = new THREE.Group();
    rootAccentGroup.name = `indian-vibe-${vibe.id}`;
    rootAccentGroup.userData.noNormalInk = true;

    // A. Torso bone-bound Indian attire (gamcha, sari pallu, dupatta, odhani, bandi vest, jhola bag, mala)
    if (torsoBone) {
      const tMetrics = clCalibrateTorsoMetrics(target, torsoBone);
      const torsoMount = new THREE.Group();
      torsoMount.name = 'vibe-torso-mount';
      torsoMount.scale.set(1.0 / tMetrics.scale[0], 1.0 / tMetrics.scale[1], 1.0 / tMetrics.scale[2]);
      torsoMount.userData.noNormalInk = true;

      if (vibe.scarfStyle && vibe.scarfStyle !== 'none' && opts.gamcha !== false) {
        const hasScarfTex = Boolean(clResolveClothTex(paperTex, vibe.scarfCloth));
        const sGeo = clBuildTorsoScarfGeo(
          vibe.scarfStyle,
          tMetrics,
          opts.clothHex ?? vibe.scarfColor,
          opts.borderHex ?? vibe.scarfBorder,
          hasScarfTex
        );
        const sMat = getClothMat(hasScarfTex ? vibe.scarfCloth : 'solid', Boolean(wind));
        const sMesh = new THREE.Mesh(sGeo, sMat);
        sMesh.name = `vibe-scarf-${vibe.scarfStyle}`;
        sMesh.castShadow = true;
        sMesh.receiveShadow = true;
        sMesh.userData.noNormalInk = true;
        torsoMount.add(sMesh);
        attachedMeshes++;
      }

      if (vibe.bandiVest) {
        const vGeo = clBuildBandiVestGeo(tMetrics, vibe.bandiColor || 0xd48e28);
        const vMesh = new THREE.Mesh(vGeo, sharedPropMat);
        vMesh.name = 'vibe-bandi-vest';
        vMesh.castShadow = true;
        vMesh.receiveShadow = true;
        vMesh.userData.noNormalInk = true;
        torsoMount.add(vMesh);
        attachedMeshes++;
      }

      if (vibe.jholaBag) {
        const jGeo = clBuildJholaBagGeo(tMetrics, 0x3b2a22, 0xc86438);
        const jMesh = new THREE.Mesh(jGeo, sharedPropMat);
        jMesh.name = 'vibe-jhola-bag';
        jMesh.castShadow = true;
        jMesh.receiveShadow = true;
        jMesh.userData.noNormalInk = true;
        torsoMount.add(jMesh);
        attachedMeshes++;
      }

      if (vibe.necklace) {
        const nGeo = clBuildMalaNecklaceGeo(tMetrics);
        const nMesh = new THREE.Mesh(nGeo, sharedPropMat);
        nMesh.name = 'vibe-mala-necklace';
        nMesh.castShadow = false;
        nMesh.userData.noNormalInk = true;
        torsoMount.add(nMesh);
        attachedMeshes++;
      }

      if (torsoMount.children.length) {
        torsoBone.add(torsoMount);
      }
    } else if (opts.gamcha !== false) {
      // Fallback Z-up torso gamcha when called on unrigged mock Group
      const pts = [
        [0.14, 0.12, 0.98, 1.0],
        [0.15, 0.12, 1.18, 0.55],
        [0.02, 0.13, 1.44, 0.0],
        [-0.14, 0.11, 1.18, 0.55],
        [-0.15, 0.10, 0.94, 1.0],
      ];
      const gGeo = clBuildTorsoRibbon(pts, [0.068, 0.070, 0.056, 0.070, 0.074], opts.clothHex ?? vibe.scarfColor, vibe.scarfBorder, false);
      const gMesh = new THREE.Mesh(gGeo, getClothMat('solid', Boolean(wind)));
      gMesh.name = 'accent-gamcha';
      gMesh.castShadow = true;
      gMesh.userData.noNormalInk = true;
      rootAccentGroup.add(gMesh);
      attachedMeshes++;
    }

    // B. Head bone-bound attire (pagdi turban, gajra, floral wreath, headband, jhumka earrings)
    let headPivot = null;
    const headwearMode = opts.headwear || vibe.headwear || 'none';
    if (headBone) {
      const hBounds = clCalibrateHeadBounds(target, headBone);
      const headMount = new THREE.Group();
      headMount.name = 'vibe-head-mount';
      headMount.scale.set(1.0 / hBounds.scale[0], 1.0 / hBounds.scale[1], 1.0 / hBounds.scale[2]);
      headMount.userData.noNormalInk = true;

      if (headwearMode === 'pagdi') {
        const pGeo = clBuildHeadPagdiGeo(vibe.headwearTint, vibe.headwearAccent, hBounds.crownY);
        const pMesh = new THREE.Mesh(pGeo, sharedPropMat);
        pMesh.name = 'vibe-pagdi';
        pMesh.castShadow = true;
        pMesh.receiveShadow = true;
        pMesh.userData.noNormalInk = true;
        headMount.add(pMesh);
        headPivot = headMount;
        attachedMeshes++;
      } else if (headwearMode === 'straw_hat') {
        const sGeo = clBuildStrawHatGeometry(0xdab878, vibe.headwearTint);
        if (typeof sGeo.rotateX === 'function') sGeo.rotateX(-Math.PI / 2);
        const sMesh = new THREE.Mesh(sGeo, sharedPropMat);
        sMesh.position.set(0, hBounds.crownY - 0.04, -0.005);
        sMesh.castShadow = true;
        sMesh.userData.noNormalInk = true;
        headMount.add(sMesh);
        headPivot = headMount;
        attachedMeshes++;
      } else if (headwearMode === 'gajra' || headwearMode === 'floral_wreath') {
        const fGeo = clBuildFloralHeadGeo(headwearMode, hBounds, vibe.headwearTint, vibe.headwearAccent);
        const fMesh = new THREE.Mesh(fGeo, sharedPropMat);
        fMesh.name = `vibe-${headwearMode}`;
        fMesh.castShadow = true;
        fMesh.userData.noNormalInk = true;
        headMount.add(fMesh);
        headPivot = headMount;
        attachedMeshes++;
      }

      if (vibe.earrings === 'gold_jhumka' || vibe.earrings === 'silver_jhumka') {
        const eGeo = clBuildJhumkaEarringsGeo(hBounds.earX, vibe.earrings === 'gold_jhumka');
        const eMesh = new THREE.Mesh(eGeo, sharedPropMat);
        eMesh.name = `vibe-${vibe.earrings}`;
        eMesh.userData.noNormalInk = true;
        headMount.add(eMesh);
        attachedMeshes++;
      }

      if (headMount.children.length) {
        headBone.add(headMount);
      }
    }

    // C. Hand bone-bound props (walking staff, brass kalash, flower basket, tea tray, bangles)
    let potMesh = null;
    const propKind = opts.pot || vibe.handProp || 'none';
    if (handRBone && propKind !== 'none') {
      const hScale = clGetBoneMetricScale(handRBone);
      const handMount = new THREE.Group();
      handMount.name = `vibe-handR-${propKind}`;
      handMount.scale.set(1.0 / hScale[0], 1.0 / hScale[1], 1.0 / hScale[2]);
      handMount.userData.noNormalInk = true;

      // Orient handMount so local +Y aligns with target +Z (world UP) in character rest pose
      if (handRBone.matrixWorld && typeof THREE.Quaternion === 'function') {
        const hQuat = new THREE.Quaternion();
        handRBone.getWorldQuaternion(hQuat);
        const rootQuat = new THREE.Quaternion();
        if (typeof target.getWorldQuaternion === 'function') target.getWorldQuaternion(rootQuat);
        const qYtoZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
        const relQuat = hQuat.clone().invert().multiply(rootQuat).multiply(qYtoZ);
        handMount.quaternion.copy(relQuat);
      }

      const propGeo = clBuildHandPropGeo(propKind);
      potMesh = new THREE.Mesh(propGeo, sharedPropMat);
      potMesh.name = `vibe-prop-${propKind}`;
      potMesh.castShadow = true;
      potMesh.receiveShadow = true;
      potMesh.userData.noNormalInk = true;
      handMount.add(potMesh);
      handRBone.add(handMount);
      attachedMeshes++;
    }

    if (handLBone && vibe.bangles) {
      const hlScale = clGetBoneMetricScale(handLBone);
      const bangleMount = new THREE.Group();
      bangleMount.name = 'vibe-handL-bangles';
      bangleMount.scale.set(1.0 / hlScale[0], 1.0 / hlScale[1], 1.0 / hlScale[2]);
      const bGeo = clBuildBanglesGeo();
      const bMesh = new THREE.Mesh(bGeo, sharedPropMat);
      bMesh.userData.noNormalInk = true;
      bangleMount.add(bMesh);
      handLBone.add(bangleMount);
      attachedMeshes++;
    }

    if (rootAccentGroup.children.length && typeof target.add === 'function') {
      rootAccentGroup.scale.setScalar(resolved.scale);
      target.add(rootAccentGroup);
    }

    actorRoot.userData.__indianAccentsAttached = true;
    actorRoot.userData.__indianAccentsGroup = rootAccentGroup;
    if (target !== actorRoot) {
      target.userData.__indianAccentsAttached = true;
      target.userData.__indianAccentsGroup = rootAccentGroup;
    }

    if (attachedMeshes > 0) {
      stats.accentCount++;
      stats.accentDrawCalls += attachedMeshes;
      if (!microActorSet.has(target)) {
        microActorSet.add(target);
        microMotionActors.push({
          target,
          accentGroup: rootAccentGroup,
          headPivot,
          potMesh,
          baseZ: rootAccentGroup.position.z,
          phase: (stats.accentCount * 1.37) % (Math.PI * 2),
          freq: 1.6 + (stats.accentCount % 5) * 0.12,
        });
      }
    }

    return rootAccentGroup;
  }

  function enhanceCastRoot(root, opts = {}) {
    if (!root) return root;
    const options = typeof opts === 'number' ? { tintHex: opts } : (opts || {});
    if (!root.userData) root.userData = {};
    if (typeof root.updateMatrixWorld === 'function') root.updateMatrixWorld(true);

    enhanceCharacterMaterial(root, {
      ...options,
      materialCache,
      paperTex,
      paperMap,
      useWatercolor,
      sunDirUniform,
      sunLightScaleUniform,
      sssStrengthUniform,
      skyTopUniform,
      skyHorizonUniform,
      timeUniform,
      nightUniform,
      shadowTintUniform,
      warmLiftUniform,
    });

    const isUnmountedClone = !root.parent && !options.actorHolder && !root.userData.isProceduralVillager && !options.forceAttach;
    if (isUnmountedClone) {
      if (options.tintHex !== undefined) root.userData.__pendingTintHex = options.tintHex;
      if (options.roleSeed !== undefined) root.userData.__pendingRoleSeed = options.roleSeed;
      if (options.isAnimal !== undefined) root.userData.__pendingIsAnimal = options.isAnimal;
      return root;
    }

    const resolved = clResolveActorTarget(root);
    const shadowTarget = options.actorHolder || resolved.target || root;
    const spec = inferShadowSpec(shadowTarget);
    if (options.shadow === true || (Number.isFinite(options.shadowRadius) && options.shadowRadius > 0)) {
      spec.skip = false;
    }
    if (!spec.skip && options.shadow !== false) {
      registerShadowActor(shadowTarget, options.shadowRadius ?? spec.radius, {
        aspectX: spec.aspectX,
        aspectY: spec.aspectY,
        zOffset: options.shadowZOffset ?? 0,
        groundFn: options.groundFn,
      });
    }

    if (options.accents !== false && !spec.isAnimal && !clDetectAnimalRoot(shadowTarget)) {
      let pendingTint = options.clothHex ?? options.tintHex;
      let pendingSeed = options.roleSeed;
      if ((pendingTint === undefined || pendingSeed === undefined) && typeof shadowTarget.traverse === 'function') {
        shadowTarget.traverse((sub) => {
          if (!sub || !sub.userData) return;
          if (pendingTint === undefined && sub.userData.__pendingTintHex !== undefined) pendingTint = sub.userData.__pendingTintHex;
          if (pendingSeed === undefined && sub.userData.__pendingRoleSeed !== undefined) pendingSeed = sub.userData.__pendingRoleSeed;
        });
      }
      const seed = pendingSeed ?? (stats.enhancedRoots + 1);
      attachIndianAccents(shadowTarget, seed, {
        ...options,
        isAnimal: spec.isAnimal,
        clothHex: pendingTint,
      });
    }

    root.userData.__castLookEnhanced = true;
    shadowTarget.userData = shadowTarget.userData || {};
    shadowTarget.userData.__castLookEnhanced = true;
    stats.enhancedRoots++;
    return root;
  }

  let lastSceneChildCount = -1;
  let nextScanTime = 0;

  function scanSceneCastMovers() {
    if (!scene || !Array.isArray(scene.children)) return;
    for (let i = 0; i < scene.children.length; i++) {
      const ch = scene.children[i];
      if (!ch || ch === group || !ch.visible) continue;
      if (ch.userData && (ch.userData.__castLookScanned || ch.userData.noContactShadow)) continue;

      let hasSkinnedOrVillager = Boolean(ch.userData && (ch.userData.isProceduralVillager || ch.userData.__charMaterialsEnhanced));
      if (!hasSkinnedOrVillager && typeof ch.traverse === 'function') {
        ch.traverse((sub) => {
          if (sub && (sub.isSkinnedMesh || (sub.userData && (sub.userData.isProceduralVillager || sub.userData.__charMaterialsEnhanced)))) {
            hasSkinnedOrVillager = true;
          }
        });
      }
      if (!ch.userData) ch.userData = {};
      ch.userData.__castLookScanned = true;
      if (!hasSkinnedOrVillager) continue;

      if (!ch.userData.__castLookEnhanced) {
        enhanceCastRoot(ch, { cloneMaterials: false });
      } else {
        const spec = inferShadowSpec(ch);
        if (!spec.skip) {
          registerShadowActor(ch, spec.radius, { aspectX: spec.aspectX, aspectY: spec.aspectY });
        }
      }
    }
  }

  const dummyObj = new THREE.Object3D();
  const tmpWorldPos = new THREE.Vector3();
  const tmpColor = new THREE.Color();
  let lastSimTime = 0;

  function update(time = 0, dt = 1 / 60, eye = null, night = 0) {
    const t = Number.isFinite(time) ? time : (lastSimTime + (Number.isFinite(dt) ? dt : 1 / 60));
    lastSimTime = t;
    const effNight = clClamp(Number.isFinite(night) ? night : 0, 0, 1);

    nightUniform.value = effNight;
    if (envConfig && envConfig.painterly && Number.isFinite(envConfig.painterly.sssStrength)) {
      sssStrengthUniform.value = envConfig.painterly.sssStrength;
    }

    if (scene && Array.isArray(scene.children)) {
      if (scene.children.length !== lastSceneChildCount || t >= nextScanTime) {
        lastSceneChildCount = scene.children.length;
        nextScanTime = t + 0.75;
        scanSceneCastMovers();
      }
    }

    if (shadowMesh) {
      if (!qualityState.enableShadows) {
        shadowMesh.count = 0;
        stats.activeShadows = 0;
      } else {
        const maxDistSq = qualityState.maxShadowDist * qualityState.maxShadowDist;
        const sunXYLen = Math.hypot(sunDirUniform.value.x || 0, sunDirUniform.value.y || 0) || 1;
        const leanX = -(sunDirUniform.value.x || 0) / sunXYLen;
        const leanY = -(sunDirUniform.value.y || 0) / sunXYLen;
        shadowMat.opacity = 0.36 * (1.0 - effNight * 0.45);

        let count = 0;
        for (let i = 0; i < shadowActors.length && count < MAX_SHADOW_ACTORS; i++) {
          const entry = shadowActors[i];
          const obj = entry.obj;
          if (!obj || !obj.visible || !obj.parent) continue;

          if (obj.parent && obj.parent.isScene && obj.position) {
            tmpWorldPos.set(obj.position.x || 0, obj.position.y || 0, obj.position.z || 0);
          } else {
            if (typeof obj.updateWorldMatrix === 'function') obj.updateWorldMatrix(true, false);
            if (typeof obj.getWorldPosition === 'function') obj.getWorldPosition(tmpWorldPos);
            else if (obj.position) tmpWorldPos.set(obj.position.x || 0, obj.position.y || 0, obj.position.z || 0);
            else continue;
          }

          if (eye) {
            const dx = tmpWorldPos.x - (eye[0] || 0);
            const dy = tmpWorldPos.y - (eye[1] || 0);
            if (dx * dx + dy * dy > maxDistSq) continue;
          }

          const gz = entry.groundFn ? entry.groundFn(tmpWorldPos.x, tmpWorldPos.y, tmpWorldPos.z) : tmpWorldPos.z;
          const shift = entry.radius * 0.08;
          dummyObj.position.set(
            tmpWorldPos.x + leanX * shift,
            tmpWorldPos.y + leanY * shift,
            gz + entry.zOffset + 0.016
          );
          const yaw = obj.rotation ? (obj.rotation.z || 0) : 0;
          dummyObj.rotation.set(0, 0, yaw);
          dummyObj.scale.set(entry.radius * entry.aspectX, entry.radius * entry.aspectY, 1.0);
          dummyObj.updateMatrix();
          shadowMesh.setMatrixAt(count, dummyObj.matrix);

          if (typeof shadowMesh.setColorAt === 'function') {
            const warmth = 1.0 - effNight * 0.35;
            tmpColor.setRGB(warmth, warmth * 0.98, 1.0);
            shadowMesh.setColorAt(count, tmpColor);
          }
          count++;
        }

        shadowMesh.count = count;
        if (shadowMesh.instanceMatrix) shadowMesh.instanceMatrix.needsUpdate = true;
        if (shadowMesh.instanceColor) shadowMesh.instanceColor.needsUpdate = true;
        stats.activeShadows = count;
      }
    }

    if (qualityState.enableMicroMotion && microMotionActors.length) {
      const maxAccentSq = qualityState.maxAccentDist * qualityState.maxAccentDist;
      for (let i = 0; i < microMotionActors.length; i++) {
        const m = microMotionActors[i];
        const target = m.target;
        if (!target || !target.visible) continue;
        if (eye && target.position) {
          const dx = target.position.x - (eye[0] || 0);
          const dy = target.position.y - (eye[1] || 0);
          if (dx * dx + dy * dy > maxAccentSq) continue;
        }
        const breath = Math.sin(t * m.freq + m.phase);
        if (m.accentGroup && m.accentGroup.parent === target) {
          m.accentGroup.position.z = m.baseZ + breath * 0.004;
        }
      }
    }
  }

  return {
    group,
    enhanceCastRoot,
    attachIndianAccents,
    registerShadowActor,
    update,
    setQuality,
    stats,
  };
}
