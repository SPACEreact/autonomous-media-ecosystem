// GTA 6 / KANA-style Hemi-Octahedral Impostor Forest (8-strip DP cutout + 3-view barycentric blend).
// Renders thousands of realistic 3D Poly Haven trees around Kesarganj in 1 draw call,
// with object-space normal relighting locked to Kesarganj's 24h sun/hemi/fog cycle.
import * as THREE from 'three';

const VERT = `
attribute vec3 aOffset;
attribute float aScale;
attribute float aYaw;
attribute float aSeed;
attribute vec3 aTint;

uniform float uTime, uWind;

varying vec2 vUv0, vUv1, vUv2;
varying vec3 vWeights;
varying vec3 vTint;
varying vec3 vViewDirW;
varying float vYaw;
varying float vViewDist;

void main() {
  // Vector from tree center to camera, rotated into tree-local space by -aYaw
  vec3 toCamW = cameraPosition - aOffset;
  vViewDist = length(toCamW);
  vec3 viewW = normalize(toCamW);
  vViewDirW = viewW;

  float cy = cos(aYaw), sy = sin(aYaw);
  vec3 viewL = normalize(vec3(
    viewW.x * cy - viewW.z * sy,
    max(viewW.y, 0.002),
    viewW.x * sy + viewW.z * cy
  ));

  // Hemi-octahedral encode matching bake_octahedral_trees.py
  float l1 = abs(viewL.x) + viewL.y + abs(viewL.z);
  vec2 p = viewL.xz / max(l1, 1e-4);
  vec2 oct = vec2(p.x + p.y, p.x - p.y) * 0.5 + 0.5;
  vec2 g = clamp(oct, 0.0, 1.0) * 7.0;

  vec2 fl = min(floor(g), vec2(6.0));
  vec2 fr = g - fl;

  vec2 c0 = fl;
  vec2 c1, c2;
  if (fr.x >= fr.y) {
    c1 = fl + vec2(1.0, 0.0);
    c2 = fl + vec2(1.0, 1.0);
    vWeights = vec3(1.0 - fr.x, fr.x - fr.y, fr.y);
  } else {
    c1 = fl + vec2(0.0, 1.0);
    c2 = fl + vec2(1.0, 1.0);
    vWeights = vec3(1.0 - fr.y, fr.y - fr.x, fr.x);
  }

  // Clamp inside each 256px cell so bilinear taps never bleed across neighboring views
  vec2 cellUv = clamp(uv, vec2(0.5 / 256.0), vec2(255.5 / 256.0));
  vUv0 = (c0 + cellUv) / 8.0;
  vUv1 = (c1 + cellUv) / 8.0;
  vUv2 = (c2 + cellUv) / 8.0;

  // Camera-facing billboard axes matching camera matrix in bake_octahedral_trees.py
  vec3 upRef = abs(viewW.y) > 0.995 ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0);
  vec3 rightW = normalize(cross(upRef, viewW));
  vec3 upW = normalize(cross(viewW, rightW));

  // Gentle wind sway across canopy crown
  float swayPhase = aSeed * 19.7 + uTime * (1.25 + 0.45 * uWind);
  float sway = (sin(swayPhase) + 0.35 * cos(swayPhase * 2.1)) * 0.018 * uWind * smoothstep(-0.30, 0.42, position.y);

  vec3 worldPos = aOffset + rightW * ((position.x + sway) * aScale) + upW * (position.y * aScale);
  vTint = aTint;
  vYaw = aYaw;
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const FRAG = `
uniform sampler2D uAlbedo, uNormal;
uniform vec3 uSunDir, uSunCol, uHemiSky, uHemiGnd, uFogCol;
uniform float uSunInt, uHemiInt, uFogNear, uFogFar;

varying vec2 vUv0, vUv1, vUv2;
varying vec3 vWeights;
varying vec3 vTint;
varying vec3 vViewDirW;
varying float vYaw;
varying float vViewDist;

void main() {
  vec4 a0 = texture2D(uAlbedo, vUv0);
  vec4 a1 = texture2D(uAlbedo, vUv1);
  vec4 a2 = texture2D(uAlbedo, vUv2);

  float alpha = dot(vec3(a0.a, a1.a, a2.a), vWeights);
  if (alpha < 0.34) discard;

  // Premultiplied weight blend prevents background contamination from zero-alpha cells
  vec3 alb = (a0.rgb * a0.a * vWeights.x + a1.rgb * a1.a * vWeights.y + a2.rgb * a2.a * vWeights.z) / max(alpha, 1e-4);

  // Subtle regional species tint on foliage pixels (preserve neutral brown bark)
  float leafness = smoothstep(0.0, 0.06, alb.g - alb.r * 0.85);
  alb *= mix(vec3(1.0), vTint, leafness);

  // Sample & rotate object-space normal back to world space
  vec3 n0 = texture2D(uNormal, vUv0).xyz * 2.0 - 1.0;
  vec3 n1 = texture2D(uNormal, vUv1).xyz * 2.0 - 1.0;
  vec3 n2 = texture2D(uNormal, vUv2).xyz * 2.0 - 1.0;
  vec3 nL = normalize(
    (n0 * a0.a * vWeights.x + n1 * a1.a * vWeights.y + n2 * a2.a * vWeights.z) / max(alpha, 1e-4)
  );
  float cy = cos(vYaw), sy = sin(vYaw);
  vec3 N = normalize(vec3(nL.x * cy + nL.z * sy, nL.y, -nL.x * sy + nL.z * cy));

  // Real-time 24h Kesarganj sun + wrap diffuse + golden-hour backlit foliage translucency
  float ndotl = dot(N, uSunDir);
  float wrapSun = max(ndotl * 0.62 + 0.38, 0.0);
  float rimTrans = pow(max(dot(-vViewDirW, uSunDir), 0.0), 3.0) * (0.28 + 0.45 * leafness) * clamp(uSunDir.y * 3.0 + 0.35, 0.0, 1.0);
  vec3 sunLight = uSunCol * uSunInt * (wrapSun * 0.42 + rimTrans * 0.36);

  vec3 hemiLight = mix(uHemiGnd, uHemiSky, clamp(N.y * 0.5 + 0.5, 0.0, 1.0)) * uHemiInt * 0.72;
  vec3 lit = alb * (sunLight + hemiLight);

  // Match Three.js linear Fog so distant trees melt cleanly into horizon & hills
  float fogF = smoothstep(uFogNear, uFogFar, vViewDist);
  lit = mix(lit, uFogCol, fogF);

  // Alpha 0.0 keeps crisp foliage detail free of coarse dithering while retaining depth
  gl_FragColor = vec4(max(lit, vec3(0.0)), 0.0);
  #include <colorspace_fragment>
}
`;

function buildStripGeometry(strips) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i < strips.length; i++) {
    const { u0, u1, v0, v1 } = strips[i];
    const x0 = u0 - 0.5, x1 = u1 - 0.5;
    const y0 = v0 - 0.5, y1 = v1 - 0.5;
    const base = i * 4;
    pos.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0);
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

export async function makeImpostorForest(scene, { terrainHeight, river, shrineAt = [14, -126], count = 2600 } = {}) {
  const metaUrl = new URL('../../out/world/impostors/tree_small_02_impostor.json', import.meta.url).href;
  const albUrl = new URL('../../out/world/impostors/tree_small_02_albedo.webp', import.meta.url).href;
  const nrmUrl = new URL('../../out/world/impostors/tree_small_02_normal.webp', import.meta.url).href;

  const meta = await (await fetch(metaUrl)).json();
  const texLoader = new THREE.TextureLoader();
  const [albTex, nrmTex] = await Promise.all([
    texLoader.loadAsync(albUrl),
    texLoader.loadAsync(nrmUrl),
  ]);

  albTex.colorSpace = THREE.SRGBColorSpace;
  nrmTex.colorSpace = THREE.NoColorSpace;
  for (const t of [albTex, nrmTex]) {
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;
  }

  const geo = buildStripGeometry(meta.strips);

  // Deterministic Indian countryside scattering: groves on plain + riverbanks + foothills
  let seed = 20261201;
  const R = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

  const offsets = new Float32Array(count * 3);
  const scales = new Float32Array(count);
  const yaws = new Float32Array(count);
  const seeds = new Float32Array(count);
  const tints = new Float32Array(count * 3);

  const TINTS = [
    [0.95, 1.02, 0.88], // fresh neem green
    [0.82, 0.94, 0.78], // deep peepal green
    [1.06, 1.00, 0.76], // sunlit mango green
    [0.74, 0.88, 0.74], // shaded jamun olive
    [1.16, 0.88, 0.54], // warm golden amaltas foliage accent
    [1.24, 0.62, 0.44], // flame-of-the-forest / gulmohar accent
  ];

  const baseOff = meta.baseOffsetNormalized ?? 0.4135;
  const okSpot = (x, z) => {
    if (Math.hypot(x, z + 30) > 660) return false;
    // Keep inside Kesarganj town clear
    if (Math.abs(x) < 124 && z > -43 && z < 54) return false;
    // Keep railway track corridor clear
    if (Math.abs(z + 20) < 11) return false;
    // Keep river channel clear
    if (river && z >= river.z0 - 2.0 && z <= river.z1 + 1.5) return false;
    // Keep Adiyogi clearing + causeway clear
    if (Math.hypot((x - shrineAt[0]) / 36, (z - shrineAt[1]) / 30) < 1.0) return false;
    if (Math.abs(x - 14) < 8 && z < -40 && z > -130) return false;
    return terrainHeight(x, z) > -0.45;
  };

  let n = 0, tries = 0;
  // Hero grove belt right across the north riverbank (-106..-155) & east/west flanks so vista is visible from ghat
  while (n < count && tries++ < count * 40) {
    let x, z;
    if (n < 360) {
      x = (R() - 0.5) * 280;
      z = -107 - Math.pow(R(), 1.15) * 65;
    } else {
      const a = R() * Math.PI * 2;
      const r = 128 + Math.pow(R(), 0.72) * 515;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r - 30;
    }
    if (!okSpot(x, z)) continue;

    // Clump naturally along organic patches
    const groveNoise = Math.sin(x * 0.032) * Math.cos(z * 0.032) + 0.5 * Math.sin((x + z) * 0.071);
    if (n >= 360 && groveNoise < -0.25 && R() > 0.14) continue;

    const gy = terrainHeight(x, z);
    const quadSpan = 7.4 + R() * 5.8; // real world height ~6.1..10.9m
    offsets[n * 3 + 0] = x;
    offsets[n * 3 + 1] = gy + quadSpan * baseOff - 0.14;
    offsets[n * 3 + 2] = z;
    scales[n] = quadSpan;
    yaws[n] = R() * Math.PI * 2;
    seeds[n] = R();

    // 7% blooming gulmohar / amaltas, rest rich Indian greens
    const tPick = R() < 0.07 ? (R() < 0.5 ? TINTS[4] : TINTS[5]) : TINTS[n % 4];
    const jitter = 0.92 + R() * 0.16;
    tints[n * 3 + 0] = tPick[0] * jitter;
    tints[n * 3 + 1] = tPick[1] * jitter;
    tints[n * 3 + 2] = tPick[2] * jitter;
    n++;
  }

  geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
  geo.setAttribute('aScale', new THREE.InstancedBufferAttribute(scales, 1));
  geo.setAttribute('aYaw', new THREE.InstancedBufferAttribute(yaws, 1));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
  geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tints, 3));
  geo.instanceCount = n;

  const uniforms = {
    uAlbedo: { value: albTex },
    uNormal: { value: nrmTex },
    uSunDir: { value: new THREE.Vector3(1, 0.3, 0.2).normalize() },
    uSunCol: { value: new THREE.Color('#fff1d8') },
    uSunInt: { value: 1.8 },
    uHemiSky: { value: new THREE.Color('#c9dcf2') },
    uHemiGnd: { value: new THREE.Color('#8a5a3a') },
    uHemiInt: { value: 0.7 },
    uFogCol: { value: new THREE.Color('#dfe6e6') },
    uFogNear: { value: 70 },
    uFogFar: { value: 460 },
    uTime: { value: 0 },
    uWind: { value: 1 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.DoubleSide,
    depthWrite: true,
    depthTest: true,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'impostor-forest';
  mesh.frustumCulled = false;
  mesh.userData.keep = true;
  mesh.userData.noCollide = true;
  mesh.userData.noBake = true;
  scene.add(mesh);

  return {
    mesh,
    count: n,
    overdrawSavedPct: meta.overdrawSavedPct,
    update(t, { sun, sunDir, hemi, fog, wind = 1 } = {}) {
      uniforms.uTime.value = t;
      uniforms.uWind.value = wind;
      if (sunDir) uniforms.uSunDir.value.copy(sunDir).normalize();
      if (sun) {
        uniforms.uSunCol.value.copy(sun.color);
        uniforms.uSunInt.value = sun.intensity;
      }
      if (hemi) {
        uniforms.uHemiSky.value.copy(hemi.color);
        uniforms.uHemiGnd.value.copy(hemi.groundColor);
        uniforms.uHemiInt.value = hemi.intensity;
      }
      if (fog) {
        uniforms.uFogCol.value.copy(fog.color);
        uniforms.uFogNear.value = fog.near;
        uniforms.uFogFar.value = fog.far;
      }
    },
  };
}
