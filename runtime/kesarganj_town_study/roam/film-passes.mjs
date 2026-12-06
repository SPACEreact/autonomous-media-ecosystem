// Control passes for AI restyle and compositing: after a film frame is rendered, the same camera and
// pose can be drawn again as
//   depth  - linear depth, near = white, far = black (fixed near/far per film, so it is stable)
//   normal - view-space normals as RGB (x right, y up, z toward the camera)
//   mask   - each film actor in its own flat colour, props grey, everything else black
// Skinned cast and instanced vegetation are drawn with their real skeletons and instances; shader
// effects that move vertices (wind sway) are not applied in the passes. Weather, glow sprites and sky
// are left out. film-shoot.cjs --passes depth,normal,mask writes one video per pass, frame-aligned
// with the beauty pass, for tooling/film/vace_restyle.py (Wan VACE depth-conditioned restyle).
// Plain script module (no import/export), packed after film-director.mjs.

const kgPasses = (() => {
  let mats = null;
  const SKIP = /weather|glow|firefl|fog|mist|sky|cloud|dust|sparkle|rain|snow|smoke|godray|halo|film-detail/i;
  const ACTOR_COLS = [0xff3b30, 0x34c759, 0x0a84ff, 0xffd60a, 0xbf5af2, 0x64d2ff, 0xff9f0a, 0xff2d55];
  function make() {
    const vs = `
      #include <common>
      #include <morphtarget_pars_vertex>
      #include <skinning_pars_vertex>
      varying float vViewZ; varying vec3 vNrm;
      void main() {
        #include <beginnormal_vertex>
        #include <morphnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <morphtarget_vertex>
        #include <skinning_vertex>
        #include <project_vertex>
        vViewZ = -mvPosition.z; vNrm = normalize(transformedNormal);
      }`;
    const depth = new THREE.ShaderMaterial({ vertexShader: vs, uniforms: { uNear: { value: 0.3 }, uFar: { value: 60 } }, side: THREE.DoubleSide,
      fragmentShader: `uniform float uNear, uFar; varying float vViewZ; varying vec3 vNrm;
        void main() { float d = clamp((vViewZ - uNear) / (uFar - uNear), 0.0, 1.0); float v = 1.0 - sqrt(d); gl_FragColor = vec4(v, v, v, 1.0); }` });
    const normal = new THREE.ShaderMaterial({ vertexShader: vs, side: THREE.DoubleSide,
      fragmentShader: `varying float vViewZ; varying vec3 vNrm;
        void main() { vec3 n = normalize(vNrm); if (!gl_FrontFacing) n = -n; gl_FragColor = vec4(n * 0.5 + 0.5, 1.0); }` });
    const mask = new THREE.ShaderMaterial({ vertexShader: vs, uniforms: { uCol: { value: new THREE.Color(0, 0, 0) } }, side: THREE.DoubleSide,
      fragmentShader: `uniform vec3 uCol; varying float vViewZ; varying vec3 vNrm; void main() { gl_FragColor = vec4(uCol, 1.0); }` });
    mats = { depth, normal, mask };
  }
  // object -> mask colour: film actors by order, film props grey, else black
  function maskColours(F) {
    const map = new Map();
    (F.actors || []).forEach((A, i) => A.holder.traverse((o) => { if (o.isMesh) map.set(o, new THREE.Color(ACTOR_COLS[i % ACTOR_COLS.length])); }));
    for (const o of F.scene.children) if (/^film-prop-/.test(o.name || '')) o.traverse((m) => { if (m.isMesh) map.set(m, new THREE.Color(0x808080)); });
    return map;
  }
  function capture(kind = 'depth', opt = {}) {
    const F = window.__kesarganjFilm; if (!F || !F.renderer) throw new Error('film not ready');
    if (!mats) make();
    const renderer = F.renderer, scene = F.scene, camera = F.camera;
    const mat = mats[kind]; if (!mat) throw new Error('unknown pass ' + kind);
    if (kind === 'depth') { mat.uniforms.uNear.value = opt.near ?? 0.3; mat.uniforms.uFar.value = opt.far ?? (F.script?.depthFar || 60); }
    const hidden = [], hooks = [];
    const cols = kind === 'mask' ? maskColours(F) : null;
    scene.traverse((o) => {
      if (!o.visible) return;
      if (o.isPoints || o.isSprite || o.isLine || (o.isMesh && (SKIP.test(o.name || '') || (o.material && o.material.transparent && o.material.depthWrite === false)))) { o.visible = false; hidden.push(o); return; }
      if (cols && o.isMesh) { const c = cols.get(o) || new THREE.Color(0, 0, 0); hooks.push([o, o.onBeforeRender]); o.onBeforeRender = () => { mat.uniforms.uCol.value.copy(c); mat.uniformsNeedUpdate = true; }; }
    });
    const prev = { o: scene.overrideMaterial, bg: scene.background, fog: scene.fog, tm: renderer.toneMapping, rt: renderer.getRenderTarget(), cc: renderer.getClearColor(new THREE.Color()), ca: renderer.getClearAlpha(), cs: renderer.outputColorSpace };
    scene.overrideMaterial = mat; scene.background = null; scene.fog = null;
    renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setRenderTarget(null); renderer.setClearColor(kind === 'normal' ? 0x8080ff : 0x000000, 1); renderer.clear();
    renderer.render(scene, camera);
    const url = renderer.domElement.toDataURL('image/png');
    scene.overrideMaterial = prev.o; scene.background = prev.bg; scene.fog = prev.fog; renderer.toneMapping = prev.tm; renderer.outputColorSpace = prev.cs;
    renderer.setClearColor(prev.cc, prev.ca); renderer.setRenderTarget(prev.rt);
    for (const o of hidden) o.visible = true;
    for (const [o, h] of hooks) o.onBeforeRender = h;
    return url;
  }
  if (typeof window !== 'undefined') window.__kesarganjPasses = { capture, kinds: ['depth', 'normal', 'mask'] };
  return { capture };
})();
