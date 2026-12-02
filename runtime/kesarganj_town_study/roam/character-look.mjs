// Painterly character shader, grounded contact shadows, and procedural Indian village attire (Z-up).
// Plain script module (no import/export, no external URLs/fetches, no closing script tags).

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

function clSafeNormalizeVec3(v, fallbackX = 0.44, fallbackY = -0.58, fallbackZ = 0.68) {
  if (!v) return new THREE.Vector3(fallbackX, fallbackY, fallbackZ).normalize();
  const len = Math.hypot(v.x || 0, v.y || 0, v.z || 0);
  if (len > 1e-5) {
    v.x /= len;
    v.y /= len;
    v.z /= len;
  } else {
    v.x = fallbackX;
    v.y = fallbackY;
    v.z = fallbackZ;
    const fl = Math.hypot(v.x, v.y, v.z) || 1;
    v.x /= fl;
    v.y /= fl;
    v.z /= fl;
  }
  return v;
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

function enhanceCharacterMaterial(root, opts = {}) {
  if (!root || typeof THREE === 'undefined') return root;
  const options = typeof opts === 'number' ? { tintHex: opts } : (opts || {});
  const hasTint = options.tintHex !== undefined && options.tintHex !== null;
  const tintCol = hasTint ? new THREE.Color(options.tintHex) : null;
  const khadiWarm = new THREE.Color(0xe8cfa4);
  const skinWarm = new THREE.Color(0xf6d8ba);
  const hsl = { h: 0, s: 0, l: 0 };

  let isAnimal = Boolean(options.isAnimal);
  if (!isAnimal && typeof root.traverse === 'function') {
    root.traverse((o) => {
      if (isAnimal) return;
      const nm = ((o && o.name) || '').toLowerCase();
      if (/(cow|bull|calf|dog|puppy|cat|kitten|goat|squirrel|peacock|peafowl|parrot|stork|bird)/i.test(nm)) {
        isAnimal = true;
      }
    });
  }

  const cloneMaterials = options.cloneMaterials !== false;

  if (typeof root.traverse === 'function') {
    root.traverse((obj) => {
      if (!obj || !obj.isMesh) return;
      if (options.castShadow !== undefined) obj.castShadow = Boolean(options.castShadow);
      else if (obj.castShadow === undefined) obj.castShadow = true;
      obj.receiveShadow = true;
      if (!obj.userData) obj.userData = {};
      obj.userData.noNormalInk = true;

      if (!obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const nextMats = mats.map((mat) => {
        if (!mat) return mat;
        let m = mat;
        if (!m.userData || !m.userData.__charLookEnhanced) {
          if (m.isMeshStandardMaterial) {
            m = cloneMaterials && typeof m.clone === 'function' ? m.clone() : m;
          } else {
            m = new THREE.MeshStandardMaterial({
              name: m.name || '',
              color: m.color && typeof m.color.clone === 'function' ? m.color.clone() : new THREE.Color(0xffffff),
              map: m.map || null,
              alphaMap: m.alphaMap || null,
              transparent: Boolean(m.transparent),
              opacity: m.opacity !== undefined ? m.opacity : 1,
              alphaTest: m.alphaTest !== undefined ? m.alphaTest : 0,
              side: m.side !== undefined ? m.side : THREE.FrontSide,
              vertexColors: Boolean(m.vertexColors || (obj.geometry && obj.geometry.attributes && obj.geometry.attributes.color)),
            });
          }
        }

        const matName = ((m.name || '') + ' ' + (obj.name || '')).toLowerCase();
        const isEyeOrTeeth = /(eye|cornea|iris|pupil|sclera|teeth|tooth|mouth|tongue)/i.test(matName);
        const isHairOrHorn = /(hair|brow|beard|mustache|whisker|lash|beak|horn|hoof|claw|nail|antler|feather|plume)/i.test(matName);
        const isSkinOrFur = /(skin|face|head|flesh|fur|hide|paw|snout|nose|ear)/i.test(matName);
        const isPreserve = isEyeOrTeeth || isHairOrHorn || isSkinOrFur || (isAnimal && Boolean(m.map));

        if (obj.geometry && obj.geometry.attributes && obj.geometry.attributes.color) {
          m.vertexColors = true;
        }
        if (m.map && !m.map.colorSpace && THREE.SRGBColorSpace) {
          m.map.colorSpace = THREE.SRGBColorSpace;
        }

        if (isEyeOrTeeth) {
          m.roughness = 0.58;
          m.metalness = 0.0;
          if ('envMapIntensity' in m) m.envMapIntensity = 0.25;
        } else if (isHairOrHorn) {
          m.roughness = 0.84;
          m.metalness = Math.min(m.metalness || 0, 0.04);
          if ('envMapIntensity' in m) m.envMapIntensity = 0.34;
        } else if (isSkinOrFur || isAnimal) {
          m.roughness = 0.80;
          m.metalness = 0.0;
          if ('envMapIntensity' in m) m.envMapIntensity = 0.36;
          if (m.color && !m.userData?.__charLookEnhanced && !isAnimal && typeof m.color.lerp === 'function') {
            m.color.lerp(skinWarm, 0.04);
          }
          if (m.color && isAnimal && typeof m.color.getHSL === 'function' && typeof m.color.setHSL === 'function') {
            m.color.getHSL(hsl);
            m.color.setHSL(hsl.h, clClamp(hsl.s * 1.12 + 0.03, 0, 0.85), clClamp(hsl.l, 0.14, 0.78));
          }
        } else {
          // Garments: enrich Indian handloom hues, eliminate chalky grey washout
          m.roughness = 0.86;
          m.metalness = Math.min(m.metalness || 0, 0.03);
          if ('envMapIntensity' in m) m.envMapIntensity = 0.35;

          if (m.color && !m.userData?.__charLookEnhanced) {
            if (tintCol && typeof m.color.lerp === 'function') {
              m.color.lerp(tintCol, m.map ? 0.38 : 0.56);
            } else if (typeof m.color.getHSL === 'function') {
              m.color.getHSL(hsl);
              if (hsl.s < 0.09 && typeof m.color.lerp === 'function') {
                m.color.lerp(khadiWarm, 0.24);
              }
            }
            if (typeof m.color.getHSL === 'function' && typeof m.color.setHSL === 'function') {
              m.color.getHSL(hsl);
              const nextS = clClamp(hsl.s * 1.24 + (tintCol ? 0.08 : 0.09), 0, 0.86);
              const nextL = clClamp(hsl.l, 0.16, 0.70);
              m.color.setHSL(hsl.h, nextS, nextL);
            }
          }
        }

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

        return m;
      });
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
      // Cool slate-umber shadow tint (never pure black)
      data[off] = 44;
      data[off + 1] = 39;
      data[off + 2] = 52;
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

function clBuildNonIndexedRibbon(pts, halfWidths, baseHex, borderHex, uFlip = false) {
  const geo = new THREE.BufferGeometry();
  const baseCol = new THREE.Color(baseHex);
  const borderCol = new THREE.Color(borderHex);
  const cols = 4; // cross-section columns for gentle drape fold + colored border
  const rows = pts.length - 1;
  const verts = [];
  const colors = [];
  const uvs = [];
  const indices = [];

  for (let r = 0; r <= rows; r++) {
    const p = pts[r];
    const prev = pts[Math.max(0, r - 1)];
    const next = pts[Math.min(rows, r + 1)];
    let tx = next[0] - prev[0];
    let ty = next[1] - prev[1];
    let tz = next[2] - prev[2];
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;

    // Ribbon side axis orthogonal to tangent and world +Z/+X
    let sx = ty * 0.25 - tz * 0.0;
    let sy = tz * 0.9 - tx * 0.25;
    let sz = tx * 0.0 - ty * 0.9;
    // Prefer lateral Y-ish / perpendicular vector so cloth wraps over shoulder cleanly
    sx = -ty;
    sy = tx;
    sz = 0.08;
    let sl = Math.hypot(sx, sy, sz);
    if (sl < 1e-4) {
      sx = 0; sy = 1; sz = 0; sl = 1;
    }
    sx /= sl; sy /= sl; sz /= sl;

    // Normal outward
    let nx = sy * tz - sz * ty;
    let ny = sz * tx - sx * tz;
    let nz = sx * ty - sy * tx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;

    const hw = halfWidths[r];
    const vCoord = p[3]; // 0 at pinned shoulder, 1 at free hanging tail
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const side = (u - 0.5) * 2.0;
      const fold = Math.sin(u * Math.PI * 2.0 + r * 0.7) * 0.012 * (0.35 + 0.65 * vCoord);
      const vx = p[0] + sx * side * hw + nx * fold;
      const vy = p[1] + sy * side * hw + ny * fold;
      const vz = p[2] + sz * side * hw + nz * fold;
      verts.push(vx, vy, vz);
      uvs.push(uFlip ? 1.0 - u : u, vCoord);

      const isEdge = u < 0.18 || u > 0.82 || vCoord > 0.86;
      const shade = 0.92 + 0.08 * Math.cos(u * Math.PI * 2.0);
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
  geo.setIndex(indices);
  if (typeof geo.computeVertexNormals === 'function') geo.computeVertexNormals();
  return geo;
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

  for (const g of valid) {
    const src = typeof g.toNonIndexed === 'function' && g.index ? g.toNonIndexed() : g;
    const p = src.attributes.position;
    const n = src.attributes.normal;
    const c = src.attributes.color;
    const u = src.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      posArr.push(p.array[i * 3], p.array[i * 3 + 1], p.array[i * 3 + 2]);
      if (n) normArr.push(n.array[i * 3], n.array[i * 3 + 1], n.array[i * 3 + 2]);
      else normArr.push(0, 0, 1);
      if (c) colArr.push(c.array[i * 3], c.array[i * 3 + 1], c.array[i * 3 + 2]);
      else colArr.push(1, 1, 1);
      if (u) uvArr.push(u.array[i * 2], u.array[i * 2 + 1]);
      else uvArr.push(0, 0);
    }
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normArr, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  return out;
}

function clBuildGamchaGeometry(style, mainHex, borderHex, sideSign = 1) {
  const s = sideSign >= 0 ? 1 : -1;
  if (style === 1) {
    // Diagonal dupatta: right hip across chest, over left shoulder, down back
    const pts = [
      [0.09, -0.15 * s, 0.94, 0.92],
      [0.14, -0.07 * s, 1.08, 0.56],
      [0.14, 0.03 * s, 1.24, 0.28],
      [0.08, 0.11 * s, 1.38, 0.06],
      [0.00, 0.13 * s, 1.44, 0.0],
      [-0.08, 0.13 * s, 1.38, 0.10],
      [-0.14, 0.11 * s, 1.22, 0.42],
      [-0.15, 0.10 * s, 1.02, 0.78],
      [-0.14, 0.09 * s, 0.84, 1.0],
    ];
    const hw = [0.065, 0.085, 0.095, 0.082, 0.065, 0.078, 0.092, 0.088, 0.075];
    return clBuildNonIndexedRibbon(pts, hw, mainHex, borderHex);
  }
  if (style === 2) {
    // Uttariya / shawl around neck & shoulders with two front tails
    const pts = [
      [0.14, -0.11 * s, 1.02, 1.0],
      [0.15, -0.13 * s, 1.18, 0.62],
      [0.10, -0.14 * s, 1.35, 0.22],
      [0.01, -0.12 * s, 1.43, 0.0],
      [-0.08, -0.04 * s, 1.44, 0.0],
      [-0.08, 0.04 * s, 1.44, 0.0],
      [0.01, 0.12 * s, 1.43, 0.0],
      [0.10, 0.14 * s, 1.35, 0.22],
      [0.15, 0.13 * s, 1.18, 0.62],
      [0.14, 0.11 * s, 1.00, 1.0],
    ];
    const hw = [0.056, 0.064, 0.068, 0.058, 0.055, 0.055, 0.058, 0.068, 0.064, 0.056];
    return clBuildNonIndexedRibbon(pts, hw, mainHex, borderHex);
  }
  // Style 0: classic shoulder gamcha hanging front & back
  const pts = [
    [0.14, 0.12 * s, 0.98, 1.0],
    [0.15, 0.12 * s, 1.16, 0.60],
    [0.12, 0.13 * s, 1.32, 0.25],
    [0.02, 0.13 * s, 1.44, 0.0],
    [-0.09, 0.12 * s, 1.38, 0.15],
    [-0.14, 0.11 * s, 1.18, 0.55],
    [-0.15, 0.10 * s, 0.94, 1.0],
  ];
  const hw = [0.068, 0.072, 0.066, 0.056, 0.064, 0.072, 0.074];
  return clBuildNonIndexedRibbon(pts, hw, mainHex, borderHex);
}

function clBuildPagdiGeometry(mainHex, accentHex) {
  if (typeof THREE.TorusGeometry !== 'function') return new THREE.BufferGeometry();
  const coils = [];
  const specs = [
    { r: 0.118, tube: 0.036, z: 0.0, rx: 0.12, ry: -0.06, col: mainHex },
    { r: 0.112, tube: 0.034, z: 0.032, rx: -0.10, ry: 0.08, col: accentHex },
    { r: 0.102, tube: 0.032, z: 0.062, rx: 0.08, ry: 0.11, col: mainHex },
    { r: 0.076, tube: 0.030, z: 0.086, rx: -0.06, ry: -0.08, col: mainHex },
  ];
  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const g = new THREE.TorusGeometry(sp.r, sp.tube, 7, 14);
    if (typeof g.rotateX === 'function') g.rotateX(sp.rx);
    if (typeof g.rotateY === 'function') g.rotateY(sp.ry);
    if (typeof g.translate === 'function') g.translate(0, 0, sp.z);
    clSetGeometryVertexColor(g, sp.col, (vx, vy, vz) => 0.88 + 0.12 * Math.sin(vx * 24 + vy * 18 + vz * 12));
    coils.push(g);
  }
  return clMergeGeometriesSimple(coils);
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
    if (typeof g.rotateX === 'function') g.rotateX(Math.PI / 2); // Y-up Lathe -> Z-up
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

function clBuildPotGeometry(kind = 'terracotta') {
  if (typeof THREE.LatheGeometry === 'function' && typeof THREE.Vector2 === 'function') {
    const profile = kind === 'brass'
      ? [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.062, 0.005),
          new THREE.Vector2(0.115, 0.075),
          new THREE.Vector2(0.120, 0.135),
          new THREE.Vector2(0.068, 0.195),
          new THREE.Vector2(0.056, 0.225),
          new THREE.Vector2(0.080, 0.252),
          new THREE.Vector2(0.066, 0.252),
          new THREE.Vector2(0.044, 0.215),
        ]
      : [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.072, 0.010),
          new THREE.Vector2(0.145, 0.095),
          new THREE.Vector2(0.148, 0.165),
          new THREE.Vector2(0.076, 0.230),
          new THREE.Vector2(0.068, 0.255),
          new THREE.Vector2(0.092, 0.278),
          new THREE.Vector2(0.076, 0.278),
          new THREE.Vector2(0.054, 0.235),
        ];
    const g = new THREE.LatheGeometry(profile, 14);
    if (typeof g.rotateX === 'function') g.rotateX(Math.PI / 2);
    if (kind === 'terracotta') {
      clSetGeometryVertexColor(g, 0xc36040, (vx, vy, vz) => (vz > 0.21 ? 0.85 : 0.94 + 0.06 * Math.sin(vz * 42)));
    } else {
      clSetGeometryVertexColor(g, 0xd8a84c, (vx, vy, vz) => 0.92 + 0.08 * Math.sin(vz * 50));
    }
    return g;
  }
  return new THREE.BufferGeometry();
}

function clResolveActorTarget(actorRoot) {
  if (!actorRoot) return { target: actorRoot, scale: 1.0, zBase: 0.0, isHolder: false };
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
  let animal = false;
  if (typeof root.traverse === 'function') {
    root.traverse((o) => {
      if (animal || !o) return;
      const nm = ((o.name || '') + ' ' + ((o.material && o.material.name) || '')).toLowerCase();
      if (/(cow|bull|calf|dog|puppy|cat|kitten|goat|squirrel|peacock|peafowl|parrot|stork|bird|animal|hoof|beak|horn|snout)/i.test(nm)) {
        animal = true;
      }
    });
  }
  if (!animal && typeof THREE.Box3 === 'function') {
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

  const sharedUniformOpts = {
    sunDirUniform: opts.sunDirUniform,
    sunLightScaleUniform: opts.sunLightScaleUniform,
    sssStrengthUniform: opts.sssStrengthUniform,
    nightUniform: opts.nightUniform,
  };

  const skinMat = new THREE.MeshStandardMaterial({
    name: 'villager_skin',
    color: skinHex,
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.36,
  });
  const garmentMat = new THREE.MeshStandardMaterial({
    name: 'villager_garment',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.35,
    side: THREE.DoubleSide,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    name: 'villager_hair',
    color: hairHex,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.30,
  });

  const windClothMat = new THREE.MeshStandardMaterial({
    name: 'villager_gamcha',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.35,
    side: THREE.DoubleSide,
  });

  const cyl = (rt, rb, h, seg = 10) => {
    const g = typeof THREE.CylinderGeometry === 'function'
      ? new THREE.CylinderGeometry(rt, rb, h, seg, 1)
      : new THREE.BufferGeometry();
    if (typeof g.rotateX === 'function') g.rotateX(Math.PI / 2); // Z-up
    return g;
  };
  const sph = (r, w = 10, h = 8) => (
    typeof THREE.SphereGeometry === 'function'
      ? new THREE.SphereGeometry(r, w, h)
      : new THREE.BufferGeometry()
  );

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0, 0.90);
  root.add(pelvis);

  // Legs (dhoti / salwar)
  const leftLeg = new THREE.Group();
  leftLeg.position.set(0, 0.095, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0, -0.095, 0);
  pelvis.add(leftLeg, rightLeg);

  for (const [legGroup, side] of [[leftLeg, 1], [rightLeg, -1]]) {
    const thighG = cyl(isFemale ? 0.088 : 0.082, isFemale ? 0.072 : 0.064, 0.44, 9);
    if (typeof thighG.translate === 'function') thighG.translate(0, 0, -0.22);
    clSetGeometryVertexColor(thighG, dhotiHex);

    const shinG = cyl(isFemale ? 0.068 : 0.060, 0.044, 0.40, 8);
    if (typeof shinG.translate === 'function') shinG.translate(0, 0, -0.64);
    clSetGeometryVertexColor(shinG, isFemale ? dhotiHex : skinHex);

    const footG = typeof THREE.BoxGeometry === 'function'
      ? new THREE.BoxGeometry(0.21, 0.085, 0.055)
      : new THREE.BufferGeometry();
    if (typeof footG.translate === 'function') footG.translate(0.045, 0, -0.87);

    const legCloth = new THREE.Mesh(thighG, garmentMat);
    const legLower = new THREE.Mesh(shinG, isFemale ? garmentMat : skinMat);
    const foot = new THREE.Mesh(footG, hairMat);
    legCloth.castShadow = legLower.castShadow = foot.castShadow = true;
    legGroup.add(legCloth, legLower, foot);
  }

  // Torso (Kurta / Sari blouse + waist pleats)
  const torso = new THREE.Group();
  torso.position.set(0, 0, 0.02);
  pelvis.add(torso);

  const skirtG = cyl(0.138, isFemale ? 0.195 : 0.165, 0.34, 12);
  if (typeof skirtG.translate === 'function') skirtG.translate(0, 0, 0.02);
  clSetGeometryVertexColor(skirtG, isFemale ? dhotiHex : kurtaHex, (vx, vy, vz) => 0.90 + 0.10 * Math.cos(Math.atan2(vy, vx) * 5.0));

  const chestG = cyl(isFemale ? 0.132 : 0.156, 0.128, 0.42, 12);
  if (typeof chestG.translate === 'function') chestG.translate(0, 0, 0.34);
  if (typeof chestG.scale === 'function') chestG.scale(0.84, 1.12, 1.0);
  clSetGeometryVertexColor(chestG, kurtaHex);

  const torsoMesh = new THREE.Mesh(clMergeGeometriesSimple([skirtG, chestG]), garmentMat);
  torsoMesh.castShadow = torsoMesh.receiveShadow = true;
  torso.add(torsoMesh);

  // Arms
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

    const sleeveM = new THREE.Mesh(sleeveG, garmentMat);
    const foreM = new THREE.Mesh(forearmG, skinMat);
    const handM = new THREE.Mesh(handG, skinMat);
    sleeveM.castShadow = foreM.castShadow = handM.castShadow = true;
    armGroup.add(sleeveM, foreM, handM);
  }

  // Head & Neck
  const headGroup = new THREE.Group();
  headGroup.position.set(0.01, 0, 0.58);
  torso.add(headGroup);

  const neckG = cyl(0.048, 0.056, 0.11, 8);
  if (typeof neckG.translate === 'function') neckG.translate(0, 0, 0.04);
  const headG = sph(0.108, 12, 10);
  if (typeof headG.scale === 'function') headG.scale(0.95, 0.88, 1.12);
  if (typeof headG.translate === 'function') headG.translate(0, 0, 0.16);
  const noseG = typeof THREE.ConeGeometry === 'function'
    ? new THREE.ConeGeometry(0.020, 0.042, 6)
    : new THREE.BufferGeometry();
  if (typeof noseG.rotateZ === 'function') noseG.rotateZ(-Math.PI / 2);
  if (typeof noseG.translate === 'function') noseG.translate(0.108, 0, 0.155);

  const headMesh = new THREE.Mesh(headG, skinMat);
  const neckMesh = new THREE.Mesh(neckG, skinMat);
  const noseMesh = new THREE.Mesh(noseG, skinMat);
  headMesh.castShadow = neckMesh.castShadow = true;
  headGroup.add(neckMesh, headMesh, noseMesh);

  // Hair cap / bun
  const hairG = sph(0.112, 10, 8);
  if (typeof hairG.scale === 'function') hairG.scale(0.96, 0.90, 0.98);
  if (typeof hairG.translate === 'function') hairG.translate(-0.014, 0, 0.185);
  const hairMesh = new THREE.Mesh(hairG, hairMat);
  headGroup.add(hairMesh);
  if (isFemale) {
    const bunG = sph(0.052, 8, 7);
    if (typeof bunG.translate === 'function') bunG.translate(-0.11, 0, 0.145);
    headGroup.add(new THREE.Mesh(bunG, hairMat));
  }

  // Draped wind-reactive gamcha / dupatta (in root Z-up space)
  const gamchaStyle = isFemale ? 1 : (rng() < 0.65 ? 0 : 2);
  const gamchaGeo = clBuildGamchaGeometry(gamchaStyle, gamchaHex, borderHex, rng() < 0.5 ? 1 : -1);
  const gamchaMesh = new THREE.Mesh(gamchaGeo, windClothMat);
  gamchaMesh.castShadow = true;
  gamchaMesh.receiveShadow = true;
  gamchaMesh.userData.noNormalInk = true;
  root.add(gamchaMesh);

  // Optional pagdi or straw hat
  if (!isFemale && rng() < 0.52) {
    const useHat = rng() < 0.35;
    const hatGeo = useHat ? clBuildStrawHatGeometry(0xd9b97a, gamchaHex) : clBuildPagdiGeometry(gamchaHex, borderHex);
    const hatMesh = new THREE.Mesh(hatGeo, garmentMat);
    hatMesh.position.set(-0.005, 0, useHat ? 0.24 : 0.21);
    hatMesh.castShadow = true;
    headGroup.add(hatMesh);
  }

  root.scale.setScalar(heightScale);

  enhanceCharacterMaterial(root, {
    ...sharedUniformOpts,
    cloneMaterials: false,
  });

  if (wind && typeof applyGlobalWind === 'function') {
    applyGlobalWind(windClothMat, wind, {
      cacheKey: 'char-proc-gamcha-wind',
      heightAttr: 'uv.y',
      heightExponent: 1.65,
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
      torso.rotation.x = Math.cos(stride) * 0.025;
      headGroup.rotation.y = Math.sin(stride * 2.0) * 0.022;
    } else {
      leftLeg.rotation.y = 0;
      rightLeg.rotation.y = 0;
      leftArm.rotation.y = Math.sin(t * 1.4) * 0.025;
      rightArm.rotation.y = -Math.sin(t * 1.4) * 0.025;
      pelvis.position.z = 0.90 + Math.sin(t * 2.0) * 0.005;
      torso.rotation.x = Math.sin(t * 1.1) * 0.012;
      headGroup.rotation.z = Math.sin(t * 0.75) * 0.08;
      headGroup.rotation.y = Math.sin(t * 1.6) * 0.02;
    }
  };

  return root;
}

function createCharacterLookSystem(scene, wind, envConfig, atmo) {
  const group = new THREE.Group();
  group.name = 'character-look-group';
  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  const sunDirUniform = (atmo && atmo.uniforms && atmo.uniforms.sunDir) || {
    value: new THREE.Vector3(0.44, -0.58, 0.68).normalize(),
  };
  const sunLightScaleUniform = (atmo && atmo.uniforms && atmo.uniforms.sunLightScale) || {
    value: envConfig?.painterly?.sunWarmth ?? 1.10,
  };
  const sssStrengthUniform = {
    value: envConfig?.painterly?.sssStrength ?? 0.68,
  };
  const nightUniform = { value: 0.0 };

  // Quality budget
  const qualityState = {
    name: envConfig?.quality || 'medium',
    maxShadowDist: 48,
    maxAccentDist: 48,
    enableMicroMotion: true,
    enableShadows: true,
  };

  function setQuality(preset) {
    const qName = (typeof preset === 'string' ? preset : preset?.name) || 'medium';
    qualityState.name = qName;
    if (qName === 'low') {
      qualityState.maxShadowDist = 28;
      qualityState.maxAccentDist = 28;
      qualityState.enableMicroMotion = false;
      qualityState.enableShadows = true;
    } else if (qName === 'high') {
      qualityState.maxShadowDist = 72;
      qualityState.maxAccentDist = 72;
      qualityState.enableMicroMotion = true;
      qualityState.enableShadows = true;
    } else if (qName === 'cinematic') {
      qualityState.maxShadowDist = 105;
      qualityState.maxAccentDist = 105;
      qualityState.enableMicroMotion = true;
      qualityState.enableShadows = true;
    } else {
      qualityState.maxShadowDist = 48;
      qualityState.maxAccentDist = 48;
      qualityState.enableMicroMotion = true;
      qualityState.enableShadows = true;
    }
    stats.quality = qName;
  }

  // ---------------------------------------------------------------------------
  // 1. Grounded Contact Shadows (1 InstancedMesh draw call)
  // ---------------------------------------------------------------------------
  const MAX_SHADOW_ACTORS = 96;
  const shadowTex = clBuildContactShadowTexture();
  const shadowGeo = typeof THREE.PlaneGeometry === 'function'
    ? new THREE.PlaneGeometry(2.0, 2.0) // radius = 1.0 unit disc in XY (Z-up)
    : new THREE.BufferGeometry();
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: shadowTex,
    transparent: true,
    opacity: 0.48,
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
  // 2. Shared Procedural Indian Attire & Accessory Materials (low draw calls)
  // ---------------------------------------------------------------------------
  const sharedClothMat = new THREE.MeshStandardMaterial({
    name: 'indian_gamcha_dupatta_shared',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.35,
    side: THREE.DoubleSide,
  });
  clInjectPainterlyShader(sharedClothMat, {
    sunDirUniform,
    sunLightScaleUniform,
    sssStrengthUniform,
    nightUniform,
    sssTint: [1.10, 0.92, 0.68],
    rimAmt: 0.74,
    wrapAmt: 0.30,
    brushAmp: 0.11,
  });
  if (wind && typeof applyGlobalWind === 'function') {
    applyGlobalWind(sharedClothMat, wind, {
      cacheKey: 'kesarganj-char-gamcha-wind',
      heightAttr: 'uv.y',
      heightExponent: 1.6,
      strength: 0.46,
      stiffness: 0.42,
      flutter: 0.36,
      bendZFactor: 0.14,
      instanced: false,
    });
  }

  const sharedHeadwearMat = new THREE.MeshStandardMaterial({
    name: 'indian_headwear_shared',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.34,
  });
  clInjectPainterlyShader(sharedHeadwearMat, {
    sunDirUniform,
    sunLightScaleUniform,
    sssStrengthUniform,
    nightUniform,
    sssTint: [1.08, 0.92, 0.70],
    rimAmt: 0.64,
    wrapAmt: 0.26,
    brushAmp: 0.10,
  });

  const sharedTerracottaMat = new THREE.MeshStandardMaterial({
    name: 'indian_matka_shared',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.36,
  });
  clInjectPainterlyShader(sharedTerracottaMat, {
    sunDirUniform,
    sunLightScaleUniform,
    sssStrengthUniform,
    nightUniform,
    sssTint: [1.14, 0.84, 0.60],
    rimAmt: 0.56,
    wrapAmt: 0.22,
    brushAmp: 0.08,
  });

  const sharedBrassMat = new THREE.MeshStandardMaterial({
    name: 'indian_kalash_brass_shared',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.36,
    metalness: 0.56,
    envMapIntensity: 0.62,
  });
  clInjectPainterlyShader(sharedBrassMat, {
    sunDirUniform,
    sunLightScaleUniform,
    sssStrengthUniform,
    nightUniform,
    sssTint: [1.18, 0.96, 0.62],
    rimAmt: 0.68,
    wrapAmt: 0.18,
    brushAmp: 0.04,
  });

  const stats = {
    enhancedRoots: 0,
    shadowActors: 0,
    activeShadows: 0,
    shadowDrawCalls: shadowMesh ? 1 : 0,
    accentCount: 0,
    accentDrawCalls: 0,
    proceduralVillagers: 0,
    quality: qualityState.name,
  };

  setQuality(envConfig?.preset || envConfig?.quality || 'medium');

  function registerShadowActor(obj, radius = 0.36, opts = {}) {
    if (!obj) return null;
    if (opts.flying || radius <= 0) return null;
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

    if (!castShadowAny || isFlying) {
      return { skip: true, isAnimal, species };
    }

    // Fallback dimensional check when GLB mesh names are generic
    let radius = 0.36;
    let aspectX = 1.0;
    let aspectY = 1.0;
    if (species === 'cow') { radius = 0.62; aspectX = 1.45; aspectY = 0.85; }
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

    const seedNum = typeof roleSeed === 'string' ? clHashString(roleSeed) : ((roleSeed | 0) + stats.accentCount * 73);
    const rng = clMakeRng(seedNum + 9173);
    const resolved = clResolveActorTarget(actorRoot);
    const target = resolved.target || actorRoot;
    const scale = Number.isFinite(opts.scale) ? opts.scale : resolved.scale;

    const accentGroup = new THREE.Group();
    accentGroup.name = 'indian-village-accents';
    accentGroup.userData.noNormalInk = true;
    accentGroup.scale.setScalar(scale);

    const clothHex = opts.clothHex ?? CHAR_HANDLOOM_PALETTE[Math.floor(rng() * CHAR_HANDLOOM_PALETTE.length)];
    const borderHex = opts.borderHex ?? (rng() < 0.5 ? 0xf3e5c6 : 0x3b2a22);
    const turbanHex = opts.turbanHex ?? CHAR_HANDLOOM_PALETTE[(Math.floor(rng() * CHAR_HANDLOOM_PALETTE.length) + 1) % CHAR_HANDLOOM_PALETTE.length];

    let attachedMeshes = 0;

    // 1. Draped cotton gamcha / dupatta (85% chance unless disabled)
    const addGamcha = opts.gamcha !== false && (opts.gamcha === true || rng() < 0.85);
    if (addGamcha) {
      const style = Number.isFinite(opts.gamchaStyle) ? opts.gamchaStyle : Math.floor(rng() * 3);
      const sideSign = rng() < 0.5 ? 1 : -1;
      const gGeo = clBuildGamchaGeometry(style, clothHex, borderHex, sideSign);
      const gMesh = new THREE.Mesh(gGeo, sharedClothMat);
      gMesh.name = 'accent-gamcha';
      gMesh.castShadow = true;
      gMesh.receiveShadow = true;
      gMesh.userData.noNormalInk = true;
      accentGroup.add(gMesh);
      attachedMeshes++;
    }

    // 2. Village pagdi turban OR rustic woven straw hat (50% chance unless explicitly set)
    let headPivot = null;
    const headwearMode = opts.headwear || (rng() < 0.50 ? (rng() < 0.68 ? 'pagdi' : 'straw_hat') : 'none');
    if (headwearMode === 'pagdi' || headwearMode === 'straw_hat') {
      headPivot = new THREE.Group();
      headPivot.name = 'accent-headwear-pivot';
      headPivot.position.set(0.0, 0.0, 1.59);
      const hGeo = headwearMode === 'straw_hat'
        ? clBuildStrawHatGeometry(0xdab878, turbanHex)
        : clBuildPagdiGeometry(turbanHex, borderHex);
      const hMesh = new THREE.Mesh(hGeo, sharedHeadwearMat);
      hMesh.name = `accent-${headwearMode}`;
      hMesh.position.set(-0.006, 0, headwearMode === 'straw_hat' ? 0.085 : 0.045);
      hMesh.castShadow = true;
      hMesh.receiveShadow = true;
      hMesh.userData.noNormalInk = true;
      headPivot.add(hMesh);
      accentGroup.add(headPivot);
      attachedMeshes++;
    }

    // 3. Carried brass kalash or terracotta matka pot (24% chance when not wearing straw hat)
    let potMesh = null;
    const potKind = opts.pot || (rng() < 0.24 ? (rng() < 0.45 ? 'brass' : 'terracotta') : 'none');
    if (potKind === 'brass' || potKind === 'terracotta') {
      const pGeo = clBuildPotGeometry(potKind);
      potMesh = new THREE.Mesh(pGeo, potKind === 'brass' ? sharedBrassMat : sharedTerracottaMat);
      potMesh.name = `accent-${potKind}-pot`;
      const onHead = headwearMode === 'none' && rng() < 0.42;
      if (onHead) {
        potMesh.position.set(0.0, 0.0, 1.66);
      } else {
        const hipSide = rng() < 0.5 ? 1 : -1;
        potMesh.position.set(0.07, hipSide * 0.21, 0.96);
        potMesh.rotation.x = hipSide * 0.14;
      }
      potMesh.castShadow = true;
      potMesh.receiveShadow = true;
      potMesh.userData.noNormalInk = true;
      accentGroup.add(potMesh);
      attachedMeshes++;
    }

    if (attachedMeshes > 0 && typeof target.add === 'function') {
      target.add(accentGroup);
      actorRoot.userData.__indianAccentsAttached = true;
      actorRoot.userData.__indianAccentsGroup = accentGroup;
      if (target !== actorRoot) {
        if (!target.userData) target.userData = {};
        target.userData.__indianAccentsAttached = true;
        target.userData.__indianAccentsGroup = accentGroup;
      }
      stats.accentCount++;
      stats.accentDrawCalls += attachedMeshes;

      if (!microActorSet.has(target)) {
        microActorSet.add(target);
        microMotionActors.push({
          target,
          accentGroup,
          headPivot,
          potMesh,
          baseZ: accentGroup.position.z,
          phase: rng() * Math.PI * 2,
          freq: 1.55 + rng() * 0.55,
        });
      }
    }

    return accentGroup;
  }

  function enhanceCastRoot(root, opts = {}) {
    if (!root) return root;
    const options = typeof opts === 'number' ? { tintHex: opts } : (opts || {});
    if (!root.userData) root.userData = {};

    enhanceCharacterMaterial(root, {
      ...options,
      sunDirUniform,
      sunLightScaleUniform,
      sssStrengthUniform,
      nightUniform,
    });

    // If root is unmounted (e.g. cast-population.mjs calling applyCastWatercolor(cloned) before
    // building Z-up holder/yawPivot/upPivot), defer Z-up shadow & accent attachment until mounted.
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

    if (options.accents !== false && !spec.isAnimal && !spec.skip) {
      let pendingTint = options.clothHex ?? options.tintHex;
      let pendingSeed = options.roleSeed;
      if ((pendingTint === undefined || pendingSeed === undefined) && typeof shadowTarget.traverse === 'function') {
        shadowTarget.traverse((sub) => {
          if (!sub || !sub.userData) return;
          if (pendingTint === undefined && sub.userData.__pendingTintHex !== undefined) {
            pendingTint = sub.userData.__pendingTintHex;
          }
          if (pendingSeed === undefined && sub.userData.__pendingRoleSeed !== undefined) {
            pendingSeed = sub.userData.__pendingRoleSeed;
          }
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

  // Lightweight scan of scene movers added outside explicit enhanceCastRoot calls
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

    // 1. Update grounded contact shadow InstancedMesh (1 draw call)
    if (shadowMesh) {
      if (!qualityState.enableShadows) {
        shadowMesh.count = 0;
        stats.activeShadows = 0;
      } else {
        const maxDistSq = qualityState.maxShadowDist * qualityState.maxShadowDist;
        const sunXYLen = Math.hypot(sunDirUniform.value.x || 0, sunDirUniform.value.y || 0) || 1;
        const leanX = -(sunDirUniform.value.x || 0) / sunXYLen;
        const leanY = -(sunDirUniform.value.y || 0) / sunXYLen;
        const shadowOpacity = 0.48 * (1.0 - effNight * 0.42);
        shadowMat.opacity = shadowOpacity;

        let count = 0;
        for (let i = 0; i < shadowActors.length && count < MAX_SHADOW_ACTORS; i++) {
          const entry = shadowActors[i];
          const obj = entry.obj;
          if (!obj || !obj.visible || !obj.parent) continue;

          if (obj.parent && obj.parent.isScene && obj.position) {
            tmpWorldPos.set(obj.position.x || 0, obj.position.y || 0, obj.position.z || 0);
          } else {
            if (typeof obj.updateWorldMatrix === 'function') {
              obj.updateWorldMatrix(true, false);
            }
            if (typeof obj.getWorldPosition === 'function') {
              obj.getWorldPosition(tmpWorldPos);
            } else if (obj.position) {
              tmpWorldPos.set(obj.position.x || 0, obj.position.y || 0, obj.position.z || 0);
            } else {
              continue;
            }
          }

          if (eye) {
            const dx = tmpWorldPos.x - (eye[0] || 0);
            const dy = tmpWorldPos.y - (eye[1] || 0);
            if (dx * dx + dy * dy > maxDistSq) continue;
          }

          const gz = entry.groundFn
            ? entry.groundFn(tmpWorldPos.x, tmpWorldPos.y, tmpWorldPos.z)
            : tmpWorldPos.z;
          const shift = entry.radius * 0.075;
          dummyObj.position.set(
            tmpWorldPos.x + leanX * shift,
            tmpWorldPos.y + leanY * shift,
            gz + entry.zOffset + 0.015
          );
          const yaw = obj.rotation ? (obj.rotation.z || 0) : 0;
          dummyObj.rotation.set(0, 0, yaw);
          dummyObj.scale.set(
            entry.radius * entry.aspectX,
            entry.radius * entry.aspectY,
            1.0
          );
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

    // 2. Subtle breathing / head-bob micro-motion on Indian attire & headwear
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
        m.accentGroup.position.z = m.baseZ + breath * 0.0045;
        if (m.headPivot) {
          m.headPivot.rotation.y = Math.sin(t * (m.freq * 0.85) + m.phase) * 0.014;
          m.headPivot.rotation.z = Math.cos(t * (m.freq * 0.55) + m.phase) * 0.018;
        }
        if (m.potMesh) {
          m.potMesh.rotation.y = breath * 0.012;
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
