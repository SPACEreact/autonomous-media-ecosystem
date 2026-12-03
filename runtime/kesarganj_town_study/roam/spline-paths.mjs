// Spline-driven dirt paths: curves are baked to a small distance texture once, and the ground
// shader paints the path from it (worn centre, cart ruts, broken grassy edge, pebbles). Grass and
// flowers standing on a path are flattened in their vertex shader. Paths cost no extra meshes.
const SPLINE_PATHS = [
  // cart track: from the cart past the farmhouse porch, round the east wall, to the field strip
  { id: 'farm-track', halfWidth: 0.95, ruts: true,
    points: [[59.4, 157.0], [61.6, 156.3], [63.9, 156.2], [66.6, 157.3], [68.4, 160.6], [69.6, 164.8], [70.15, 168.6], [70.35, 172.2], [70.6, 173.5]] },
  // footpath from the porch to the well
  { id: 'well-path', halfWidth: 0.5, ruts: false,
    points: [[63.4, 156.6], [61.6, 157.6], [60.2, 159.6], [58.7, 162.3]] },
];

function createSplinePaths(ctx) {
  const { scene } = ctx;
  const RES = 0.1;                                   // metres per texel
  const PAD = 2.5;

  function catmull(pts, per = 10) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let k = 0; k < per; k++) {
        const t = k / per, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((a) => 0.5 * ((2 * p1[a]) + (-p0[a] + p2[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * t3)));
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  const curves = SPLINE_PATHS.map((p) => ({ ...p, line: catmull(p.points) }));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of curves) for (const [x, y] of c.line) { x0 = Math.min(x0, x - PAD); y0 = Math.min(y0, y - PAD); x1 = Math.max(x1, x + PAD); y1 = Math.max(y1, y + PAD); }
  const W = Math.ceil((x1 - x0) / RES), H = Math.ceil((y1 - y0) / RES);
  const data = new Uint8Array(W * H * 4);
  // R: distance / halfWidth (0..2 -> 0..255), G: 1 where the path carries cart ruts
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const px = x0 + (i + 0.5) * RES, py = y0 + (j + 0.5) * RES;
    let best = 9, ruts = 0;
    for (const c of curves) {
      const L = c.line;
      for (let k = 0; k < L.length - 1; k++) {
        const ax = L[k][0], ay = L[k][1], bx = L[k + 1][0] - ax, by = L[k + 1][1] - ay;
        const u = Math.max(0, Math.min(1, ((px - ax) * bx + (py - ay) * by) / (bx * bx + by * by || 1)));
        const d = Math.hypot(px - ax - bx * u, py - ay - by * u) / c.halfWidth;
        if (d < best) { best = d; ruts = c.ruts ? 1 : 0; }
      }
    }
    const o = (j * W + i) * 4;
    data[o] = Math.min(255, Math.round(best / 2 * 255)); data[o + 1] = ruts * 255; data[o + 2] = 0; data[o + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const U = { uPathTex: { value: tex }, uPathBox: { value: new THREE.Vector4(x0, y0, 1 / (x1 - x0), 1 / (y1 - y0)) } };
  const GLSL_COMMON = `
    uniform sampler2D uPathTex; uniform vec4 uPathBox;
    vec2 spPath(vec2 p) {
      vec2 uv = (p - uPathBox.xy) * uPathBox.zw;
      if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return vec2(9.0, 0.0);
      vec4 s = texture2D(uPathTex, uv); return vec2(s.r * 2.0, s.g);
    }
    float spHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float spNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(spHash(i), spHash(i + vec2(1, 0)), f.x), mix(spHash(i + vec2(0, 1)), spHash(i + vec2(1, 1)), f.x), f.y); }
  `;

  const patched = new WeakSet();
  function wrap(mat, tag, fn) {
    if (!mat || patched.has(mat)) return; patched.add(mat);
    const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
    mat.onBeforeCompile = function (shader, r) { if (prev) prev.call(this, shader, r); Object.assign(shader.uniforms, U); fn(shader); };
    mat.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : '') + ':' + tag; };
    mat.needsUpdate = true;
  }
  function paintGround(shader) {
    shader.fragmentShader = GLSL_COMMON + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      {
        vec2 sp = spPath(wpWorldPos.xy);
        if (sp.x < 1.6) {
          vec2 q = wpWorldPos.xy;
          float n = spNoise(q * 2.7) * 0.6 + spNoise(q * 8.3) * 0.4;
          float edge = 1.0 - smoothstep(0.78, 1.04, sp.x + (n - 0.5) * 0.5);
          float worn = 1.0 - smoothstep(0.0, 0.6, sp.x);
          float rut = sp.y * (1.0 - smoothstep(0.05, 0.15, abs(sp.x - 0.55 + (n - 0.5) * 0.06)));
          vec3 dirt = mix(vec3(0.46, 0.33, 0.21), vec3(0.58, 0.45, 0.31), clamp(worn * 0.55 + n * 0.35, 0.0, 1.0));
          dirt = mix(dirt, vec3(0.30, 0.21, 0.14), rut * 0.8);
          float peb = step(0.965, spHash(floor(q * 26.0))) * edge;
          dirt = mix(dirt, vec3(0.78, 0.74, 0.66), peb * 0.6);
          float fringe = smoothstep(0.86, 1.02, sp.x) * (1.0 - smoothstep(1.02, 1.45, sp.x));
          diffuseColor.rgb *= 1.0 - fringe * 0.16;
          diffuseColor.rgb = mix(diffuseColor.rgb, dirt, edge);
        }
      }
      #include <emissivemap_fragment>`);
  }
  function flattenPlants(shader) {
    shader.vertexShader = GLSL_COMMON + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      { vec2 sp = spPath((modelMatrix * instanceMatrix[3]).xy);
        transformed *= sp.x < 1.08 ? 0.0 : mix(0.55, 1.0, smoothstep(1.08, 1.5, sp.x)); }
      #endif`);
  }
  const counts = { ground: 0, plants: 0 };
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const n = o.name || '';
    if (/^paper-static-(ground|road|ridge)/.test(n)) { wrap(o.material, 'spline-path', paintGround); counts.ground++; }
    else if (/^paper-(grass-and-ferns|flowers-and-vines)/.test(n)) { wrap(o.material, 'spline-path-plants', flattenPlants); counts.plants++; }
  });
  // cost lookup for navigation (film actors prefer walking on paths)
  function at(x, y) {
    const i = Math.floor((x - x0) / RES), j = Math.floor((y - y0) / RES);
    if (i < 0 || j < 0 || i >= W || j >= H) return 9;
    return data[(j * W + i) * 4] / 255 * 2;
  }
  const api = { paths: SPLINE_PATHS, at, counts, size: [W, H] };
  if (typeof window !== 'undefined') window.__kesarganjPaths = api;
  return api;
}
