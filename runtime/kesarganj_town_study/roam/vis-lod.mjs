// Visibility + LOD for roam: draw only what the camera can see, and draw far trees as pictures.
//  1. Instance compaction: every static vegetation/prop InstancedMesh keeps a copy of its instance
//     data; whenever the camera moves, only instances inside the (padded) view frustum and within
//     that kind's draw distance are packed to the front and mesh.count is cut. One draw call each,
//     far fewer triangles. Instances near the camera stay in so sun shadows don't pop.
//  2. Tree impostors: trees are found from the canopy crowns (aCrown). The merged bark mesh is split
//     per tree cell. Near cells draw real 3D trees (bark chunk + canopy lobes + rosettes + root
//     collars). Far cells hide all of that and draw each tree as one camera-facing card (2 triangles)
//     in a single instanced draw. The cards come from a "photo" atlas rendered at startup from a
//     handful of real trees with the real materials and lights, from the side and from 40 deg up,
//     and re-shot when the light changes (time of day / palette).
//  3. Distance is judged in screen terms (distance x tan(fov/2)), so the telephoto diorama keeps
//     real trees around the walker and the wide explore camera swaps sooner.
// Off with ?lod=0. Not used while a film is running (films render their own frames).
(function installVisLod() {
  if (typeof window === 'undefined') return;
  const qs = new URLSearchParams(location.search);
  if (qs.get('lod') === '0' || qs.get('film')) return;

  const NEAR_IN = 40, NEAR_OUT = 46;           // tree 3D <-> card switch (screen-normalised metres)
  const CELL = 30;                             // tree/bark cell size (m)
  const STATIC_CELL = 64;                      // chunk size for the other merged static meshes (m)
  const STATIC_RE = /^paper-static-(ground|road|prop|stone|plaster|roof)/;
  const KEEP_NEAR = 18;                        // always keep instances this close
  const SHADOW_BOX = 50;                       // 3D tree parts within this of the walker stay in (sun shadow map covers +-42 m)
  const DIST = [                               // per-kind draw distance (screen-normalised metres)
    [/^paper-grass-and-ferns/, 62], [/^turnoff-meadow-ribbons/, 70], [/frost/, 60],
    [/curb/, 95], [/boulder/, 120], [/^paper-root-collars/, 70],
  ];
  const TILE = 256, VARIANTS = 12, VIEWS = 2;  // atlas: VARIANTS columns x VIEWS rows
  const TAN_REF = Math.tan((24 * Math.PI) / 180);

  let scene, camera, renderer, ready = false, failed = false;
  const compactors = [];
  let trees = [], cells = new Map(), canopyC = null, rosetteC = null, rootC = null;
  let imp = null, impAttr = null, atlasRT = null, bakeSig = '', lastBake = -1e9, variants = [];
  const camPrev = new Float32Array(16); let fovPrev = 0, dirty = true;
  const stats = { trees: 0, near: 0, cards: 0, instIn: 0, instOut: 0, cells: 0, bakes: 0 };

  // ---------------------------------------------------------------------------------------------
  function makeCompactor(mesh, maxDist) {
    const n = mesh.count; if (!n) return null;
    const attrs = [];
    const add = (a) => a && attrs.push({ a, s: a.itemSize, src: a.array.slice(0, n * a.itemSize) });
    add(mesh.instanceMatrix); add(mesh.instanceColor);
    for (const a of Object.values(mesh.geometry.attributes)) if (a.isInstancedBufferAttribute) add(a);
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const gs = mesh.geometry.boundingSphere, m = new THREE.Matrix4(), v = new THREE.Vector3();
    mesh.updateMatrixWorld(true);
    const sph = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      m.fromArray(attrs[0].src, i * 16).premultiply(mesh.matrixWorld);
      v.copy(gs.center).applyMatrix4(m);
      sph[i * 4] = v.x; sph[i * 4 + 1] = v.y; sph[i * 4 + 2] = v.z; sph[i * 4 + 3] = gs.radius * m.getMaxScaleOnAxis();
    }
    const list = new Int32Array(n);
    return {
      mesh, n, sph, maxDist, owner: null, list,
      apply(cnt) {
        for (const A of attrs) {
          const s = A.s, d = A.a.array, src = A.src;
          for (let j = 0; j < cnt; j++) { const i = list[j]; for (let k = 0; k < s; k++) d[j * s + k] = src[i * s + k]; }
          A.a.needsUpdate = true;
          if (A.a.clearUpdateRanges) { A.a.clearUpdateRanges(); A.a.addUpdateRange(0, Math.max(1, cnt) * s); }
        }
        mesh.count = cnt; mesh.visible = cnt > 0;
      },
      restore() { for (let j = 0; j < n; j++) list[j] = j; this.apply(n); },
    };
  }

  // Split one merged static mesh into chunk meshes (frustum-cullable); keyFn(cx,cy,cz) -> [chunkKey, group]
  function splitMesh(bm, keyFn, onChunk) {
    bm.updateMatrixWorld(true);
    const g = bm.geometry, idx = g.index.array, pos = g.attributes.position, wm = bm.matrixWorld, v = new THREE.Vector3();
    const triCnt = idx.length / 3, groups = new Map();
    for (let f = 0; f < triCnt; f++) {
      let cx = 0, cy = 0, cz = 0;
      for (let k = 0; k < 3; k++) { v.fromBufferAttribute(pos, idx[f * 3 + k]).applyMatrix4(wm); cx += v.x; cy += v.y; cz += v.z; }
      const [key, grp] = keyFn(cx / 3, cy / 3, cz / 3);
      let G = groups.get(key); if (!G) groups.set(key, (G = new Map()));
      let Lf = G.get(grp); if (!Lf) G.set(grp, (Lf = [])); Lf.push(f);
    }
    if (groups.size < 2 && !onChunk) return;
    const names = Object.keys(g.attributes);
    for (const [key, G] of groups) {
      const remap = new Map(), out = {}, idxOut = [], ranges = [];
      for (const nm of names) out[nm] = [];
      for (const [grp, Lf] of G) {
        const start = idxOut.length;
        for (const f of Lf) for (let k = 0; k < 3; k++) {
          const vi = idx[f * 3 + k]; let r = remap.get(vi);
          if (r === undefined) { r = remap.size; remap.set(vi, r); for (const nm of names) { const a = g.attributes[nm]; for (let c = 0; c < a.itemSize; c++) out[nm].push(a.array[vi * a.itemSize + c]); } }
          idxOut.push(r);
        }
        if (grp >= 0) ranges.push([grp, start, idxOut.length - start]);
      }
      const ng = new THREE.BufferGeometry();
      for (const nm of names) { const a = g.attributes[nm]; ng.setAttribute(nm, new THREE.BufferAttribute(new a.array.constructor(out[nm]), a.itemSize, a.normalized)); }
      ng.setIndex(remap.size > 65535 ? new THREE.BufferAttribute(new Uint32Array(idxOut), 1) : new THREE.BufferAttribute(new Uint16Array(idxOut), 1));
      ng.computeBoundingSphere(); ng.computeBoundingBox();
      const cm = new THREE.Mesh(ng, bm.material);
      cm.name = `${bm.name}:lod${key}`; cm.castShadow = bm.castShadow; cm.receiveShadow = bm.receiveShadow; cm.renderOrder = bm.renderOrder;
      cm.matrixAutoUpdate = bm.matrixAutoUpdate; cm.matrix.copy(bm.matrix); cm.position.copy(bm.position); cm.quaternion.copy(bm.quaternion); cm.scale.copy(bm.scale);
      bm.parent.add(cm);
      onChunk?.(key, cm, ranges);
    }
    bm.parent.remove(bm); g.dispose();
  }

  // ---------------------------------------------------------------------------------------------
  // Trees: crowns from the canopy aCrown attribute; bark triangles assigned to the crown above them.
  function findTrees() {
    const cmesh = scene.getObjectByName('paper-tree-canopies');
    const rmesh = scene.getObjectByName('paper-tree-canopy-rosettes');
    const omesh = scene.getObjectByName('paper-root-collars');
    if (!cmesh) return false;
    canopyC = makeCompactor(cmesh, 1e9); rosetteC = rmesh ? makeCompactor(rmesh, 1e9) : null;
    rootC = omesh ? makeCompactor(omesh, 70) : null;
    const byKey = new Map();
    const crownOf = (mesh, C) => {
      const a = mesh.geometry.getAttribute('aCrown'); const owner = new Int32Array(C.n);
      for (let i = 0; i < C.n; i++) {
        const x = a.getX(i), y = a.getY(i), z = a.getZ(i), key = `${Math.round(x * 4)},${Math.round(y * 4)},${Math.round(z * 4)}`;
        let t = byKey.get(key);
        if (t === undefined) { t = trees.length; byKey.set(key, t); trees.push({ x, y, z, r: 0, top: -1e9, bot: 1e9, minx: 1e9, maxx: -1e9, miny: 1e9, maxy: -1e9, lobes: [], ros: [], roots: [], bark: [] }); }
        const T = trees[t], sx = C.sph[i * 4], sy = C.sph[i * 4 + 1], sz = C.sph[i * 4 + 2], sr = C.sph[i * 4 + 3];
        T.minx = Math.min(T.minx, sx - sr); T.maxx = Math.max(T.maxx, sx + sr); T.miny = Math.min(T.miny, sy - sr); T.maxy = Math.max(T.maxy, sy + sr);
        T.top = Math.max(T.top, sz + sr); T.bot = Math.min(T.bot, sz - sr);
        owner[i] = t; (mesh === cmesh ? T.lobes : T.ros).push(i);
      }
      C.owner = owner;
    };
    crownOf(cmesh, canopyC); if (rosetteC) crownOf(rmesh, rosetteC);
    // spatial hash of crowns (xy)
    const H = new Map(), hk = (x, y) => `${Math.floor(x / 4)},${Math.floor(y / 4)}`;
    trees.forEach((T, t) => { const k = hk(T.x, T.y); (H.get(k) || H.set(k, []).get(k)).push(t); });
    const nearestTree = (x, y, rmax) => {
      let best = -1, bd = rmax * rmax; const gx = Math.floor(x / 4), gy = Math.floor(y / 4);
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const t of H.get(`${gx + i},${gy + j}`) || []) {
        const T = trees[t], d = (T.x - x) ** 2 + (T.y - y) ** 2, lim = Math.min(rmax, Math.max(3.0, (T.maxx - T.minx) * 0.75)) ** 2;
        if (d < bd && d < lim) { bd = d; best = t; }
      }
      return best;
    };
    if (rootC) { rootC.owner = new Int32Array(rootC.n).fill(-1); for (let i = 0; i < rootC.n; i++) { const t = nearestTree(rootC.sph[i * 4], rootC.sph[i * 4 + 1], 4); rootC.owner[i] = t; if (t >= 0) trees[t].roots.push(i); } }

    // split bark meshes into per-cell chunks, triangles grouped per tree inside each chunk;
    // bark not under any crown (bare trunks, posts) goes to always-on chunks
    const barks = []; scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && /^paper-static-bark/.test(o.name || '') && o.geometry?.index) barks.push(o); });
    for (const bm of barks) {
      splitMesh(bm, (cx, cy, cz) => {
        const t = nearestTree(cx, cy, 6.5);
        if (t < 0) return [`x${Math.floor(cx / STATIC_CELL)},${Math.floor(cy / STATIC_CELL)}`, -1];
        const T = trees[t]; T.bot = Math.min(T.bot, cz - 0.6); T.top = Math.max(T.top, cz + 0.3);
        T.minx = Math.min(T.minx, cx - 0.3); T.maxx = Math.max(T.maxx, cx + 0.3); T.miny = Math.min(T.miny, cy - 0.3); T.maxy = Math.max(T.maxy, cy + 0.3);
        return [`${Math.floor(T.x / CELL)},${Math.floor(T.y / CELL)}`, t];
      }, (key, cm, ranges) => {
        if (key[0] !== 'x') cellOf(key).bark.push(cm);
        for (const [t, s, c] of ranges) trees[t].bark.push([cm, s, c]);
      });
    }
    for (let t = 0; t < trees.length; t++) {
      const T = trees[t];
      T.cx = (T.minx + T.maxx) / 2; T.cy = (T.maxy + T.miny) / 2;
      if (T.bot > T.top - 1.5) T.bot = T.top - Math.max(2.5, (T.maxx - T.minx) * 0.9);
      T.cz = (T.top + T.bot) / 2;
      T.R = Math.max(T.maxx - T.minx, T.maxy - T.miny, T.top - T.bot) * 0.5 * 1.04;
      const c = cellOf(`${Math.floor(T.x / CELL)},${Math.floor(T.y / CELL)}`); c.trees.push(t); T.cell = c;
    }
    for (const c of cells.values()) {
      for (const t of c.trees) { const T = trees[t]; c.minx = Math.min(c.minx, T.cx - T.R); c.maxx = Math.max(c.maxx, T.cx + T.R); c.miny = Math.min(c.miny, T.cy - T.R); c.maxy = Math.max(c.maxy, T.cy + T.R); c.minz = Math.min(c.minz, T.bot); c.maxz = Math.max(c.maxz, T.top); }
      for (const m of c.bark) { const b = m.geometry.boundingBox; c.minx = Math.min(c.minx, b.min.x); c.maxx = Math.max(c.maxx, b.max.x); c.miny = Math.min(c.miny, b.min.y); c.maxy = Math.max(c.maxy, b.max.y); c.minz = Math.min(c.minz, b.min.z); c.maxz = Math.max(c.maxz, b.max.z); }
    }
    stats.trees = trees.length; stats.cells = cells.size;
    return true;
  }
  function cellOf(key) {
    let c = cells.get(key);
    if (!c) cells.set(key, (c = { key, trees: [], bark: [], near: true, minx: 1e9, maxx: -1e9, miny: 1e9, maxy: -1e9, minz: 1e9, maxz: -1e9 }));
    return c;
  }

  // ---------------------------------------------------------------------------------------------
  // Impostor atlas: photos of VARIANTS real trees (side + 40 deg up), real materials + lights.
  function pickVariants() {
    const ok = trees.map((T, t) => t).filter((t) => trees[t].lobes.length >= 3 && trees[t].bark.length);
    let pool = ok.length >= VARIANTS ? ok : trees.map((T, t) => t);
    const dens = (t) => (trees[t].lobes.length + trees[t].ros.length * 0.5) / Math.max(1, trees[t].R);   // full crowns photograph best
    pool.sort((a, b) => dens(b) - dens(a)); pool = pool.slice(0, Math.max(VARIANTS, Math.ceil(pool.length * 0.4)));
    pool.sort((a, b) => trees[a].R - trees[b].R);
    variants = [];
    for (let k = 0; k < VARIANTS; k++) variants.push(pool[Math.min(pool.length - 1, Math.floor(((k + 0.5) / VARIANTS) * pool.length))]);
    trees.forEach((T, t) => {   // nearest-size variant, hashed among neighbours
      let best = 0, bd = 1e9;
      variants.forEach((v, k) => { const d = Math.abs(trees[v].R - T.R); if (d < bd) { bd = d; best = k; } });
      const h = ((t * 2654435761) >>> 0) % 3 - 1; T.variant = Math.max(0, Math.min(VARIANTS - 1, best + h));
    });
  }
  function subInstanced(src, C, idxs) {
    const g = new THREE.BufferGeometry();
    for (const [nm, a] of Object.entries(src.geometry.attributes)) {
      if (!a.isInstancedBufferAttribute) { g.setAttribute(nm, a); continue; }
      const s = a.itemSize, arr = new a.array.constructor(idxs.length * s);
      const full = C.srcOf(nm);
      idxs.forEach((i, j) => { for (let k = 0; k < s; k++) arr[j * s + k] = full[i * s + k]; });
      g.setAttribute(nm, new THREE.InstancedBufferAttribute(arr, s));
    }
    if (src.geometry.index) g.setIndex(src.geometry.index);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const m = new THREE.InstancedMesh(g, src.material, idxs.length);
    const mat = C.srcOf('__m'), col = C.srcOf('__c');
    idxs.forEach((i, j) => { m.instanceMatrix.array.set(mat.subarray(i * 16, i * 16 + 16), j * 16); });
    if (col) { m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(idxs.length * 3), 3); idxs.forEach((i, j) => m.instanceColor.array.set(col.subarray(i * 3, i * 3 + 3), j * 3)); }
    m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.count = idxs.length;
    return m;
  }
  // The photo shoot renders inside the real scene on a private layer, lit by the real lights (all
  // lights also join that layer). Same light set and shadow setup as the game frame, so no shader
  // recompiles and no light flicker; the atlas target owns its own viewport, so the game viewport
  // is never touched.
  const BAKE_LAYER = 7;
  function bake() {
    const W = TILE * VARIANTS, H = TILE * VIEWS;
    if (!atlasRT) {
      const ext = renderer.extensions, hdr = renderer.capabilities?.isWebGL2 && (ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'));
      atlasRT = new THREE.WebGLRenderTarget(W, H, { type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    }
    scene.traverse((o) => { if (o.isLight) o.layers.enable(BAKE_LAYER); });
    const D = window.__kesarganjDream?.U || {};
    const saved = {}; for (const k of ['uDrCut', 'uDrMistAmt']) if (D[k]) { saved[k] = D[k].value; D[k].value = 0; }
    const prevT = renderer.getRenderTarget(), prevC = new THREE.Color(), prevA = renderer.getClearAlpha(); renderer.getClearColor(prevC);
    const prevAuto = renderer.autoClear, prevBg = scene.background, prevFog = scene.fog, prevShadowUpd = renderer.shadowMap.needsUpdate;
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 200); cam.up.set(0, 0, 1); cam.layers.set(BAKE_LAYER);
    scene.background = null; scene.fog = null; renderer.shadowMap.needsUpdate = false;
    atlasRT.scissorTest = false; atlasRT.viewport.set(0, 0, W, H); atlasRT.scissor.set(0, 0, W, H);
    renderer.setRenderTarget(atlasRT); renderer.setClearColor(0x000000, 0); renderer.autoClear = false; renderer.clear(true, true, true);
    try {
      for (let k = 0; k < VARIANTS; k++) {
        const T = trees[variants[k]]; const group = new THREE.Group();
        group.add(subInstanced(canopyC.mesh, canopyC, T.lobes));
        if (rosetteC && T.ros.length) group.add(subInstanced(rosetteC.mesh, rosetteC, T.ros));
        if (rootC && T.roots.length) group.add(subInstanced(rootC.mesh, rootC, T.roots));
        for (const [bm, s, c] of T.bark) { const g = bm.geometry.clone(); g.setDrawRange(s, c); const m = new THREE.Mesh(g, bm.material); m.matrix.copy(bm.matrixWorld); m.matrixAutoUpdate = false; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; group.add(m); }
        group.traverse((o) => o.layers.set(BAKE_LAYER));
        scene.add(group);
        for (let v = 0; v < VIEWS; v++) {
          const el = v === 0 ? 0.05 : (40 * Math.PI) / 180, az = -Math.PI / 2 + 0.35;   // photo from the south-ish side
          const d = T.R * 3 + 4;
          cam.position.set(T.cx + Math.cos(az) * Math.cos(el) * d, T.cy + Math.sin(az) * Math.cos(el) * d, T.cz + Math.sin(el) * d);
          cam.left = -T.R; cam.right = T.R; cam.top = T.R; cam.bottom = -T.R; cam.near = Math.max(0.05, d - T.R * 1.6); cam.far = d + T.R * 1.6;
          cam.updateProjectionMatrix(); cam.lookAt(T.cx, T.cy, T.cz); cam.updateMatrixWorld(true);
          atlasRT.viewport.set(k * TILE, v * TILE, TILE, TILE); atlasRT.scissor.set(k * TILE, v * TILE, TILE, TILE); atlasRT.scissorTest = true;
          renderer.setRenderTarget(atlasRT);
          renderer.render(scene, cam);
        }
        scene.remove(group); group.traverse((o) => { if (o.isInstancedMesh) { o.geometry.dispose(); o.dispose?.(); } else if (o.isMesh) o.geometry.dispose(); });
      }
    } finally {
      atlasRT.scissorTest = false; atlasRT.viewport.set(0, 0, W, H); atlasRT.scissor.set(0, 0, W, H);
      renderer.setRenderTarget(prevT); renderer.setClearColor(prevC, prevA); renderer.autoClear = prevAuto;
      scene.background = prevBg; scene.fog = prevFog; renderer.shadowMap.needsUpdate = prevShadowUpd || renderer.shadowMap.needsUpdate;
      for (const k in saved) D[k].value = saved[k];
    }
    stats.bakes++;
  }

  // ---------------------------------------------------------------------------------------------
  function buildImpostors() {
    const n = trees.length;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const aT = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); aT.setUsage(THREE.DynamicDrawUsage);
    const aV = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); aV.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aTree', aT); g.setAttribute('aVar', aV); g.instanceCount = 0;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const D = window.__kesarganjDream?.U || {};
    const uni = THREE.UniformsUtils.merge([THREE.UniformsLib.fog]);
    Object.assign(uni, { uAtlas: { value: atlasRT.texture }, uGrid: { value: new THREE.Vector2(VARIANTS, VIEWS) } });
    for (const k of ['uDrOn', 'uDrMistH', 'uDrMistAmt', 'uDrMistK', 'uDrMistBase', 'uDrMistCol', 'uDrShadowCol', 'uDrLitCol', 'uDrSun']) uni[k] = D[k] || { value: k.endsWith('Col') ? new THREE.Color(1, 1, 1) : k === 'uDrSun' ? new THREE.Vector3(0, 0, 1) : 0 };
    const mat = new THREE.ShaderMaterial({
      uniforms: uni, fog: true, transparent: false, side: THREE.DoubleSide,
      vertexShader: `
        attribute vec4 aTree; attribute float aVar; uniform vec2 uGrid;
        varying vec2 vUv; varying vec3 vW; varying float vEl;
        #include <fog_pars_vertex>
        void main(){
          vec3 c = aTree.xyz; float R = aTree.w;
          vec3 toCam = cameraPosition - c; float dist = length(toCam);
          vec3 fwd = toCam / max(dist, 1e-3);
          vEl = asin(clamp(fwd.z, -1.0, 1.0));
          vec3 right = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
          vec3 up = normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]));
          vec3 w = c + fwd * (R * 0.35) + right * position.x * R + up * position.y * R;
          vW = w;
          float row = vEl > 0.36 ? 1.0 : 0.0;
          vUv = (vec2(aVar, row) + (position.xy * 0.5 + 0.5)) / uGrid;
          vec4 mvPosition = viewMatrix * vec4(w, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform sampler2D uAtlas; uniform float uDrOn, uDrMistH, uDrMistAmt, uDrMistK, uDrMistBase; uniform vec3 uDrMistCol, uDrShadowCol, uDrLitCol, uDrSun;
        varying vec2 vUv; varying vec3 vW; varying float vEl;
        #include <fog_pars_fragment>
        void main(){
          vec4 t = texture2D(uAtlas, vUv);
          if (t.a < 0.5) discard;
          gl_FragColor = vec4(t.rgb / max(t.a, 1e-3), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
          if (uDrOn > 0.5) {
            vec3 drRay = vW - cameraPosition; float drDist = length(drRay); vec3 drRd = drRay / max(drDist, 1e-4);
            float drK = 0.075 / max(uDrMistH, 0.5); float drSg = 0.0085 * uDrMistAmt / max(uDrMistK, 0.4);
            float drA = drSg + drK * drRd.z; float drI = abs(drA) < 0.0002 ? drDist : (1.0 - exp(-drA * drDist)) / drA;
            float drFogExp = clamp(drI * drSg * exp(-drK * max(cameraPosition.z - uDrMistBase, 0.0)) * 1.35, 0.0, 0.76);
            float drGate = smoothstep(4.0 * uDrMistK, 22.0 * uDrMistK, drDist);
            float drMu = max(dot(drRd, normalize(uDrSun)), 0.0);
            vec3 drTint = mix(mix(uDrMistCol, uDrShadowCol * 1.38, 0.26), mix(uDrMistCol, uDrLitCol, 0.42), pow(drMu, 2.5));
            gl_FragColor.rgb = mix(gl_FragColor.rgb, drTint, clamp(drFogExp * drGate, 0.0, 0.74));
          }
        }`,
    });
    imp = new THREE.Mesh(g, mat); imp.name = 'vis-lod-tree-cards'; imp.frustumCulled = false; imp.castShadow = false; imp.receiveShadow = false;
    impAttr = { aT, aV, g };
    scene.add(imp);
  }

  // ---------------------------------------------------------------------------------------------
  function setup() {
    renderer = window.__kesarganjDream?.renderer;
    if (!renderer || !findTrees()) { failed = true; return; }
    const statics = []; scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && STATIC_RE.test(o.name || '') && !/:lod/.test(o.name) && o.geometry?.index && o.parent) statics.push(o); });
    for (const sm of statics) splitMesh(sm, (cx, cy) => [`${Math.floor(cx / STATIC_CELL)},${Math.floor(cy / STATIC_CELL)}`, -1]);
    scene.traverse((o) => {
      if (!o.isInstancedMesh || o === canopyC?.mesh || o === rosetteC?.mesh || o === rootC?.mesh) return;
      const r = DIST.find(([re]) => re.test(o.name || '')); if (!r) return;
      const C = makeCompactor(o, r[1]); if (C) compactors.push(C);
    });
    // original instance arrays, for the impostor photo shoot
    const wire = (C) => {
      if (!C) return; const mesh = C.mesh; const map = {};
      map.__m = C.mesh.instanceMatrix.array.slice(0, C.n * 16); map.__c = C.mesh.instanceColor ? C.mesh.instanceColor.array.slice(0, C.n * 3) : null;
      for (const [nm, a] of Object.entries(mesh.geometry.attributes)) if (a.isInstancedBufferAttribute) map[nm] = a.array.slice(0, C.n * a.itemSize);
      C.srcOf = (nm) => map[nm];
    };
    wire(canopyC); wire(rosetteC); wire(rootC);
    pickVariants(); bake(); buildImpostors();
    ready = true;
  }

  const frustum = { f: null };
  let projM = null, camPos = null;
  const sphereVisible = (x, y, z, r) => {
    const pl = frustum.f.planes;
    for (let i = 0; i < 6; i++) { const p = pl[i]; if (p.normal.x * x + p.normal.y * y + p.normal.z * z + p.constant < -r) return false; }
    return true;
  };

  function update(eye) {
    camera.updateMatrixWorld();
    const e = camera.matrixWorld.elements;
    let moved = dirty || Math.abs(camera.fov - fovPrev) > 0.05;
    for (let i = 0; i < 16 && !moved; i++) if (Math.abs(e[i] - camPrev[i]) > (i >= 12 ? 0.25 : 0.01)) moved = true;
    if (!moved) return;
    camPrev.set(e); fovPrev = camera.fov; dirty = false;
    if (!frustum.f) { frustum.f = new THREE.Frustum(); projM = new THREE.Matrix4(); camPos = new THREE.Vector3(); }
    projM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse.copy(camera.matrixWorld).invert());
    frustum.f.setFromProjectionMatrix(projM);
    camPos.setFromMatrixPosition(camera.matrixWorld);
    const k = Math.tan(((camera.fov || 50) * Math.PI) / 360) / TAN_REF;   // screen-normalised distance factor
    const cx = camPos.x, cy = camPos.y, cz = camPos.z;
    const ex = eye ? eye[0] : cx, ey = eye ? eye[1] : cy;
    let inN = 0, outN = 0, cellsChanged = false;

    // tree cells: near (3D) or far (cards)
    for (const c of cells.values()) {
      const dx = Math.max(c.minx - cx, 0, cx - c.maxx), dy = Math.max(c.miny - cy, 0, cy - c.maxy), dz = Math.max(c.minz - cz, 0, cz - c.maxz);
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) * k;
      const was = c.near; c.near = c.near ? d < NEAR_OUT : d < NEAR_IN;
      if (was !== c.near) cellsChanged = true;
      for (const m of c.bark) m.visible = c.near;
    }
    // canopy / rosette / root instances of near trees, frustum-tested (shadow casters near the camera kept)
    for (const C of [canopyC, rosetteC, rootC]) {
      if (!C) continue;
      let cnt = 0; const s = C.sph, o = C.owner;
      for (let i = 0; i < C.n; i++) {
        const t = o[i];
        if (t >= 0 && !trees[t].cell.near) continue;
        const x = s[i * 4], y = s[i * 4 + 1], z = s[i * 4 + 2], r = s[i * 4 + 3];
        const ddx = x - cx, ddy = y - cy, ddz = z - cz, d = Math.sqrt(ddx * ddx + ddy * ddy + ddz * ddz);
        if (t < 0 && d * k > C.maxDist) continue;
        const nearKeep = d < KEEP_NEAR + r || ((x - ex) ** 2 + (y - ey) ** 2) < SHADOW_BOX * SHADOW_BOX;
        if (!nearKeep && !sphereVisible(x, y, z, r + 1.5)) continue;
        C.list[cnt++] = i;
      }
      C.apply(cnt); inN += cnt; outN += C.n - cnt;
    }
    // other instanced kinds: frustum + draw distance
    for (const C of compactors) {
      let cnt = 0; const s = C.sph;
      for (let i = 0; i < C.n; i++) {
        const x = s[i * 4], y = s[i * 4 + 1], z = s[i * 4 + 2], r = s[i * 4 + 3];
        const ddx = x - cx, ddy = y - cy, ddz = z - cz, d = Math.sqrt(ddx * ddx + ddy * ddy + ddz * ddz);
        if (d * k > C.maxDist + r) continue;
        if (d > KEEP_NEAR + r && !sphereVisible(x, y, z, r + 1.0)) continue;
        C.list[cnt++] = i;
      }
      C.apply(cnt); inN += cnt; outN += C.n - cnt;
    }
    // cards for far trees in view
    let nc = 0, near = 0; const A = impAttr.aT.array, V = impAttr.aV.array;
    for (let t = 0; t < trees.length; t++) {
      const T = trees[t];
      if (T.cell.near) { near++; continue; }
      if (!sphereVisible(T.cx, T.cy, T.cz, T.R)) continue;
      A[nc * 4] = T.cx; A[nc * 4 + 1] = T.cy; A[nc * 4 + 2] = T.cz; A[nc * 4 + 3] = T.R; V[nc] = T.variant; nc++;
    }
    impAttr.g.instanceCount = nc; imp.visible = nc > 0;
    impAttr.aT.needsUpdate = true; impAttr.aV.needsUpdate = true;
    if (impAttr.aT.clearUpdateRanges) { impAttr.aT.clearUpdateRanges(); impAttr.aT.addUpdateRange(0, Math.max(1, nc) * 4); impAttr.aV.clearUpdateRanges(); impAttr.aV.addUpdateRange(0, Math.max(1, nc)); }
    if (cellsChanged) renderer.shadowMap.needsUpdate = true;   // the cached sun shadow map must match which trees are 3D
    stats.near = near; stats.cards = nc; stats.instIn = inN; stats.instOut = outN;
  }

  let filmWas = false, restored = false;
  (window.__kesarganjFrameHooks = window.__kesarganjFrameHooks || []).push({
    name: 'kesarganj-vis-lod',
    init(sc, ctx) { scene = sc; camera = ctx.camera; },
    update(time, dt, eye, effNight) {
      if (failed) return;
      if (!ready) { try { setup(); } catch (e) { failed = true; console.warn('[vis-lod]', e); } if (!ready) return; }
      const filmOn = Boolean(window.__kesarganjFilm?.active);
      if (filmOn) {   // films draw everything at full detail
        if (!restored) { for (const C of [canopyC, rosetteC, rootC, ...compactors]) C?.restore(); for (const c of cells.values()) for (const m of c.bark) m.visible = true; imp.visible = false; restored = true; }
        filmWas = true; return;
      }
      if (filmWas) { filmWas = false; restored = false; dirty = true; }
      // re-shoot the tree photos when the light changes
      const D = window.__kesarganjDream?.U;
      const sig = [effNight, D?.uDrLitCol?.value, D?.uDrShadowCol?.value, window.__kesarganjDream?.refs?.sunDir?.value].map((v) => (v && v.r !== undefined ? `${(v.r * 8) | 0}${(v.g * 8) | 0}${(v.b * 8) | 0}` : v && v.x !== undefined ? `${v.x.toFixed(1)},${v.y.toFixed(1)},${v.z.toFixed(1)}` : typeof v === 'number' ? v.toFixed(1) : '')).join('|');
      if (sig !== bakeSig && time - lastBake > 20) { bakeSig = sig; lastBake = time; try { bake(); } catch (e) { console.warn('[vis-lod] bake', e); } }
      update(eye);
    },
  });
  window.__kesarganjVisLod = { stats, rebake: () => bake(), get trees() { return trees; }, get cells() { return cells; }, setDirty() { dirty = true; }, get atlas() { return atlasRT; } };
})();
