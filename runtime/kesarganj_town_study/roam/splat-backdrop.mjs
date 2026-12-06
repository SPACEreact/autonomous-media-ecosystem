// Gaussian splat backdrops: drop a captured or generated 3D Gaussian Splatting scene (.splat or .ply)
// into the town as a distant backdrop or a new location, painted to sit with the watercolor look.
//
//  * Formats: .splat (32 bytes per splat: position f32x3, scale f32x3, RGBA u8x4, rotation u8x4 wxyz)
//    and 3DGS .ply (x y z, f_dc_0..2, opacity, scale_0..2, rot_0..3; higher SH bands are ignored).
//  * Rendering: each splat is a camera-facing quad sized by its projected 2D covariance (EWA splatting,
//    Zwicker et al. 2001; Kerbl et al., "3D Gaussian Splatting", SIGGRAPH 2023). Splat data lives in
//    float textures; one instanced attribute holds the back-to-front order, re-sorted with a 16-bit
//    counting sort when the camera moves. Depth-tested against the town, no depth writes.
//  * Paint: colours are posterized, pulled toward the current palette's fog and sun tints and given
//    paper grain (uPaint 0 = photographic, 1 = full paint), so a photographic capture reads as painted.
//  * Placement: { at: [x, y, z], yaw, scale, up: 'y' | '-y' | 'z' }. Many splat files are y-down
//    (COLMAP/Inria) or y-up; the town is z-up.
//   ?splat=<url>&splatAt=x,y,z&splatYaw=deg&splatScale=s&splatUp=-y     or the Studio "🗺 Splat" button.
// Plain script module (no import/export).

const kgSplat = (() => {
  if (typeof window === 'undefined') return {};
  const S = { items: [], scene: null, paint: 0.75 };
  function parseSplat(buf) {
    const n = Math.floor(buf.byteLength / 32), f = new Float32Array(buf), u = new Uint8Array(buf);
    const out = { n, pos: new Float32Array(n * 3), scale: new Float32Array(n * 3), col: new Float32Array(n * 4), rot: new Float32Array(n * 4) };
    for (let i = 0; i < n; i++) {
      out.pos.set([f[i * 8], f[i * 8 + 1], f[i * 8 + 2]], i * 3);
      out.scale.set([f[i * 8 + 3], f[i * 8 + 4], f[i * 8 + 5]], i * 3);
      const b = i * 32 + 24; out.col.set([u[b] / 255, u[b + 1] / 255, u[b + 2] / 255, u[b + 3] / 255], i * 4);
      const r = i * 32 + 28; out.rot.set([(u[r] - 128) / 128, (u[r + 1] - 128) / 128, (u[r + 2] - 128) / 128, (u[r + 3] - 128) / 128], i * 4);
    }
    return out;
  }
  function parsePly(buf) {
    const head = new TextDecoder().decode(new Uint8Array(buf, 0, Math.min(buf.byteLength, 65536)));
    const end = head.indexOf('end_header\n'); if (end < 0) throw new Error('not a PLY file');
    if (!/format binary_little_endian/.test(head)) throw new Error('only binary little-endian PLY is supported');
    const n = +/element vertex (\d+)/.exec(head)[1];
    const props = [...head.slice(0, end).matchAll(/property (\w+) (\w+)/g)].map((m) => [m[2], m[1]]);
    const size = { float: 4, float32: 4, double: 8, uchar: 1, uint8: 1, int: 4, uint: 4, short: 2, ushort: 2 };
    let off = 0; const at = {}; for (const [name, ty] of props) { at[name] = [off, ty]; off += size[ty]; }
    const dv = new DataView(buf, end + 'end_header\n'.length);
    const rd = (i, name) => { const a = at[name]; if (!a) return 0; const o = i * off + a[0]; return a[1] === 'uchar' || a[1] === 'uint8' ? dv.getUint8(o) / 255 : a[1] === 'double' ? dv.getFloat64(o, true) : dv.getFloat32(o, true); };
    const SH0 = 0.28209479177387814, sig = (x) => 1 / (1 + Math.exp(-x));
    const out = { n, pos: new Float32Array(n * 3), scale: new Float32Array(n * 3), col: new Float32Array(n * 4), rot: new Float32Array(n * 4) };
    const hasDC = Boolean(at.f_dc_0);
    for (let i = 0; i < n; i++) {
      out.pos.set([rd(i, 'x'), rd(i, 'y'), rd(i, 'z')], i * 3);
      out.scale.set([Math.exp(rd(i, 'scale_0')), Math.exp(rd(i, 'scale_1')), Math.exp(rd(i, 'scale_2'))], i * 3);
      const c = hasDC ? [0.5 + SH0 * rd(i, 'f_dc_0'), 0.5 + SH0 * rd(i, 'f_dc_1'), 0.5 + SH0 * rd(i, 'f_dc_2')] : [rd(i, 'red'), rd(i, 'green'), rd(i, 'blue')];
      out.col.set([...c.map((x) => Math.max(0, Math.min(1, x))), at.opacity ? sig(rd(i, 'opacity')) : 1], i * 4);
      const q = [rd(i, 'rot_0'), rd(i, 'rot_1'), rd(i, 'rot_2'), rd(i, 'rot_3')]; const L = Math.hypot(...q) || 1;
      out.rot.set(q.map((x) => x / L), i * 4);
    }
    return out;
  }
  // world-space centre and covariance per splat, after the placement transform, packed in 4 float
  // textures: A = [x, y, z, xx], B = [xy, xz, yy, yz], C = colour RGBA, D = [zz]
  function makeMesh(d, opt) {
    const n = d.n, W = 2048, H = Math.max(1, Math.ceil(n / W));
    const tex = (data) => { const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
    const A = new Float32Array(W * H * 4), B = new Float32Array(W * H * 4), C = new Float32Array(W * H * 4), D = new Float32Array(W * H * 4);
    const up = opt.up || '-y';
    const Rup = new THREE.Matrix4();
    if (up === 'y') Rup.makeRotationX(Math.PI / 2); else if (up === '-y') Rup.makeRotationX(-Math.PI / 2); else Rup.identity();
    const M = new THREE.Matrix4().makeRotationZ(((opt.yaw || 0) * Math.PI) / 180).multiply(Rup);
    const R3 = new THREE.Matrix3().setFromMatrix4(M), s = opt.scale || 1, at = new THREE.Vector3(...(opt.at || [0, 0, 0]));
    const q = new THREE.Quaternion(), Rm = new THREE.Matrix3(), m4 = new THREE.Matrix4(), v = new THREE.Vector3();
    const centers = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      v.set(d.pos[i * 3], d.pos[i * 3 + 1], d.pos[i * 3 + 2]).applyMatrix3(R3).multiplyScalar(s).add(at);
      centers[i * 3] = v.x; centers[i * 3 + 1] = v.y; centers[i * 3 + 2] = v.z;
      q.set(d.rot[i * 4 + 1], d.rot[i * 4 + 2], d.rot[i * 4 + 3], d.rot[i * 4]).normalize();
      Rm.setFromMatrix4(m4.makeRotationFromQuaternion(q)).premultiply(R3);
      const e = Rm.elements, sx = d.scale[i * 3] * s, sy = d.scale[i * 3 + 1] * s, sz = d.scale[i * 3 + 2] * s;
      // Sigma = (R S)(R S)^T; e is column-major
      const RS = [[e[0] * sx, e[3] * sy, e[6] * sz], [e[1] * sx, e[4] * sy, e[7] * sz], [e[2] * sx, e[5] * sy, e[8] * sz]];
      const cv = (a, b) => RS[a][0] * RS[b][0] + RS[a][1] * RS[b][1] + RS[a][2] * RS[b][2];
      A[i * 4] = v.x; A[i * 4 + 1] = v.y; A[i * 4 + 2] = v.z; A[i * 4 + 3] = cv(0, 0);
      B[i * 4] = cv(0, 1); B[i * 4 + 1] = cv(0, 2); B[i * 4 + 2] = cv(1, 1); B[i * 4 + 3] = cv(1, 2);
      C[i * 4] = d.col[i * 4]; C[i * 4 + 1] = d.col[i * 4 + 1]; C[i * 4 + 2] = d.col[i * 4 + 2]; C[i * 4 + 3] = d.col[i * 4 + 3];
      D[i * 4] = cv(2, 2);
    }
    const b = { W, tex, A, B, C, centers };
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-2, -2, 0, 2, -2, 0, 2, 2, 0, -2, 2, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const order = new Float32Array(n); for (let i = 0; i < n; i++) order[i] = i;
    const ord = new THREE.InstancedBufferAttribute(order, 1); ord.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aIdx', ord);
    geo.instanceCount = n;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      uniforms: { tA: { value: b.tex(b.A) }, tB: { value: b.tex(b.B) }, tC: { value: b.tex(b.C) }, tD: { value: b.tex(D) }, uW: { value: b.W },
        uFocal: { value: new THREE.Vector2(1000, 1000) }, uVp: { value: new THREE.Vector2(1920, 1080) }, uPaint: { value: S.paint },
        uFog: { value: new THREE.Color(0.85, 0.8, 0.7) }, uSun: { value: new THREE.Color(1, 0.9, 0.75) }, uFade: { value: 1 } },
      vertexShader: `
        uniform sampler2D tA, tB, tC, tD; uniform float uW; uniform vec2 uFocal, uVp;
        attribute float aIdx; varying vec4 vCol; varying vec2 vPos; varying vec2 vScr;
        void main() {
          ivec2 uv = ivec2(int(mod(aIdx, uW)), int(floor(aIdx / uW)));
          vec4 a = texelFetch(tA, uv, 0), b = texelFetch(tB, uv, 0), c = texelFetch(tC, uv, 0); float zz = texelFetch(tD, uv, 0).r;
          vec4 cam = modelViewMatrix * vec4(a.xyz, 1.0);
          vec4 clip = projectionMatrix * cam;
          float lim = 1.3 * clip.w;
          if (clip.z < -clip.w || clip.x < -lim || clip.x > lim || clip.y < -lim || clip.y > lim || c.a < 0.02) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
          mat3 Vrk = mat3(a.w, b.x, b.y, b.x, b.z, b.w, b.y, b.w, zz);
          mat3 J = mat3(uFocal.x / cam.z, 0.0, -(uFocal.x * cam.x) / (cam.z * cam.z), 0.0, uFocal.y / cam.z, -(uFocal.y * cam.y) / (cam.z * cam.z), 0.0, 0.0, 0.0);
          mat3 Wm = transpose(mat3(modelViewMatrix));
          mat3 T = Wm * J;
          mat3 cov2 = transpose(T) * Vrk * T;
          float d1 = cov2[0][0] + 0.3, od = cov2[0][1], d2 = cov2[1][1] + 0.3;
          float mid = 0.5 * (d1 + d2), rad = length(vec2(0.5 * (d1 - d2), od));
          float l1 = mid + rad, l2 = max(mid - rad, 0.1);
          if (l2 < 0.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
          vec2 dv = normalize(vec2(od, l1 - d1)); if (abs(od) < 1e-6) dv = vec2(1.0, 0.0);
          vec2 major = min(sqrt(2.0 * l1), 1024.0) * dv, minor = min(sqrt(2.0 * l2), 1024.0) * vec2(-dv.y, dv.x);   // keep the quad counter-clockwise (front-facing)
          vCol = c; vPos = position.xy;
          vec2 centre = clip.xy / clip.w;
          gl_Position = vec4(centre + position.x * major / uVp + position.y * minor / uVp, clip.z / clip.w, 1.0);
          vScr = gl_Position.xy;
        }`,
      fragmentShader: `
        uniform float uPaint; uniform vec3 uFog, uSun; uniform float uFade; varying vec4 vCol; varying vec2 vPos; varying vec2 vScr;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          float A = -dot(vPos, vPos); if (A < -4.0) discard;
          float al = exp(A) * vCol.a * uFade; if (al < 1.0 / 255.0) discard;
          vec3 col = vCol.rgb;
          // paint: posterize, pull toward the palette, paper tooth
          vec3 post = floor(col * 7.0 + 0.5) / 7.0;
          float lum = dot(col, vec3(0.299, 0.587, 0.114));
          vec3 tint = mix(uFog, uSun, smoothstep(0.35, 0.85, lum));
          vec3 painted = mix(post, post * 0.55 + tint * 0.45 * (0.6 + lum), 0.55);
          painted *= 0.94 + 0.12 * h(floor(vScr * 420.0));
          col = mix(col, painted, uPaint);
          gl_FragColor = vec4(col * al, al);
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 10; mesh.name = 'splat-backdrop';
    return { mesh, centers: b.centers, n, ord, last: null };
  }
  function sort(it, camera) {
    const m = camera.matrixWorldInverse.elements; const n = it.n, c = it.centers;
    const depth = new Float32Array(n); let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) { const z = m[2] * c[i * 3] + m[6] * c[i * 3 + 1] + m[10] * c[i * 3 + 2] + m[14]; depth[i] = z; if (z < lo) lo = z; if (z > hi) hi = z; }
    const B = 65536, k = (B - 1) / Math.max(1e-6, hi - lo), cnt = new Uint32Array(B), key = new Uint16Array(n);
    for (let i = 0; i < n; i++) { key[i] = ((depth[i] - lo) * k) | 0; cnt[key[i]]++; }      // view z is negative in front: most negative = farthest first
    for (let i = 1; i < B; i++) cnt[i] += cnt[i - 1];
    const out = it.ord.array; for (let i = n - 1; i >= 0; i--) out[--cnt[key[i]]] = i;
    it.ord.needsUpdate = true;
  }
  async function load(url, opt = {}) {
    const r = await fetch(url); if (!r.ok) throw new Error(url + ': ' + r.status);
    const buf = await r.arrayBuffer();
    const d = /\.ply(\?|$)/i.test(url) || new TextDecoder().decode(new Uint8Array(buf, 0, 3)) === 'ply' ? parsePly(buf) : parseSplat(buf);
    const it = makeMesh(d, opt);
    S.scene.add(it.mesh); S.items.push(it);
    kgStudio?.toast?.(`Splat backdrop: ${d.n.toLocaleString()} splats`);
    return it;
  }
  function remove() { for (const it of S.items) { S.scene.remove(it.mesh); it.mesh.geometry.dispose(); } S.items.length = 0; }
  (window.__kesarganjFrameHooks = window.__kesarganjFrameHooks || []).push({
    name: 'kesarganj-splat',
    init(sc) {
      S.scene = sc;
      const qs = new URLSearchParams(location.search), u = qs.get('splat');
      if (u) load(u, { at: (qs.get('splatAt') || '0,0,0').split(',').map(Number), yaw: +(qs.get('splatYaw') || 0), scale: +(qs.get('splatScale') || 1), up: qs.get('splatUp') || '-y' }).catch((e) => console.warn('[splat]', e));
    },
    update() {
      if (!S.items.length) return;
      const F = window.__kesarganjFilm, camera = F?.camera, renderer = F?.renderer; if (!camera || !renderer) return;
      camera.updateMatrixWorld();
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      const fy = size.y / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      const dl = window.__kesarganjDream?.refs;
      for (const it of S.items) {
        const U = it.mesh.material.uniforms;
        U.uFocal.value.set(fy, fy); U.uVp.value.set(size.x / 2, size.y / 2); U.uPaint.value = S.paint;
        if (dl?.sun?.color) U.uSun.value.copy(dl.sun.color);
        const fog = S.scene.fog?.color; if (fog) U.uFog.value.copy(fog);
        const key = camera.matrixWorld.elements.map((x) => x.toFixed(2)).join();
        if (key !== it.last) { it.last = key; sort(it, camera); }
      }
    },
  });
  if (typeof kgStudio === 'object') kgStudio.add({ id: 'splat', label: '🗺 Splat', title: 'Load a Gaussian splat (.splat / .ply) as a backdrop where you stand', onClick() {
    kgStudio.openPanel('Splat backdrop', (el) => {
      const st = window.kesarganjStatus?.(); const p = st ? st.pose : [60, 110, 0];
      const f = document.createElement('input'); f.type = 'file'; f.accept = '.splat,.ply';
      const url = document.createElement('input'); url.placeholder = 'or a URL to a .splat / .ply'; url.style.width = '100%';
      const row = document.createElement('div'); row.className = 'row';
      const mk = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = fn; row.appendChild(b); };
      const opts = () => ({ at: [p[0] + Math.cos(st?.yaw || 0) * 25, p[1] + Math.sin(st?.yaw || 0) * 25, p[2]], yaw: 0, scale: 1, up: '-y' });
      mk('Load URL', () => load(url.value, opts()).catch((e) => kgStudio.toast(e.message)));
      mk('Paint more', () => { S.paint = Math.min(1, S.paint + 0.25); }); mk('Paint less', () => { S.paint = Math.max(0, S.paint - 0.25); }); mk('Remove', remove);
      f.onchange = () => { const file = f.files[0]; if (file) load(URL.createObjectURL(file) + (file.name.endsWith('.ply') ? '#.ply' : ''), opts()).catch((e) => kgStudio.toast(e.message)); };
      const note = document.createElement('pre'); note.textContent = 'Placed 25 m ahead of you. Splats from phone captures (Polycam, Scaniverse, Luma), Gaussian-splat trainers or world generators.';
      el.append(f, url, row, note);
    });
  } });
  window.__kesarganjSplat = { load, remove, state: S, parseSplat, parsePly };
  return S;
})();
