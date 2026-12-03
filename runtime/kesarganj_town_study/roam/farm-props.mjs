// Farm props modelled with Forma and cleaned in Blender (see tooling/props/): bullock cart, well,
// wooden plough and sickle around the farmhouse, plus sculpted soil clods for film macro shots.
// Models load from models/props/ next to the cast; a missing file is reported, never faked.
const FARM_PROPS = [
  { file: 'cart.glb', at: [59.4, 157.2], yaw: 0.45, name: 'farm-prop-cart' },
  { file: 'kuan.glb', at: [57.6, 163.8], yaw: 0.2, name: 'farm-prop-well' },
  { file: 'hal.glb', at: [67.4, 176.2], yaw: -1.45, name: 'farm-prop-plough' },
  { file: 'hansiya.glb', at: [69.55, 174.25], yaw: 0.6, tilt: Math.PI / 2, lift: 0.015, name: 'farm-prop-sickle' },
];

function createFarmProps(ctx) {
  const { scene } = ctx;
  const state = { loaded: [], errors: [], clodGeo: null };
  const ray = new THREE.Raycaster();
  const GROUND_RE = /^paper-static-(ground|road|ridge)|wheat-field-furrows/;
  function groundAt(x, y) {
    const hits = [];
    scene.traverse((o) => { if (o.isMesh && GROUND_RE.test(o.name || '')) hits.push(o); });
    ray.set(new THREE.Vector3(x, y, 200), new THREE.Vector3(0, 0, -1)); ray.far = 400;
    const h = ray.intersectObjects(hits, false)[0];
    return h ? h.point.z : 0;
  }
  // glTF is Y-up; the town is Z-up
  function upright(root, tilt = 0) { const g = new THREE.Group(); root.rotation.x = Math.PI / 2 + tilt; g.add(root); return g; }

  async function load() {
    for (let i = 0; i < 300 && !window.KesarganjGLTFLoader; i++) await new Promise((r) => setTimeout(r, 100));
    if (!window.KesarganjGLTFLoader) { state.errors.push('GLTF loader unavailable'); return; }
    const loader = new window.KesarganjGLTFLoader();
    const base = 'models/props/';
    const get = (f) => new Promise((res, rej) => loader.load(base + f, res, undefined, rej));
    await Promise.all(FARM_PROPS.map(async (p) => {
      try {
        const gltf = await get(p.file);
        const holder = upright(gltf.scene, p.tilt || 0);
        holder.name = p.name;
        holder.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.name = `${p.name}-${o.name}`; } });
        holder.position.set(p.at[0], p.at[1], groundAt(p.at[0], p.at[1]) + (p.lift || 0));
        holder.rotation.z = p.yaw || 0;
        scene.add(holder); holder.updateMatrixWorld(true);
        state.loaded.push(p.name);
      } catch (e) { state.errors.push(`${p.file}: ${e?.message || e}`); }
    }));
    try {
      const gltf = await get('clods.glb');
      const mesh = []; gltf.scene.traverse((o) => { if (o.isMesh) mesh.push(o); });
      state.clodGeos = mesh.map((m) => {
        const g = m.geometry.clone(); g.rotateX(Math.PI / 2);   // Y-up -> Z-up
        g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z);
        g.computeBoundingSphere(); g.scale(1 / g.boundingSphere.radius, 1 / g.boundingSphere.radius, 1 / g.boundingSphere.radius);
        g.computeVertexNormals(); return g;
      });
      state.clodGeo = state.clodGeos[0] || null;
      state.clodColor = mesh[0]?.geometry.attributes.color ? true : false;
    } catch (e) { state.errors.push(`clods.glb: ${e?.message || e}`); }
  }
  state.ready = load();
  if (typeof window !== 'undefined') window.__kesarganjFarmProps = state;
  return state;
}
