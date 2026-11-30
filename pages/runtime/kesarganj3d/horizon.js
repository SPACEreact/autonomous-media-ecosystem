// The world past the town edge: patchwork fields and tree clumps that run to the
// horizon and melt into the haze, the river carried on out of sight both ways,
// and three ridges of hills and mountains, each paler than the one before (snow on
// the farthest). One terrain mesh, three ridge strips, no textures.
import * as THREE from 'three';

function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, z) => vnoise(x, z) * 0.55 + vnoise(x * 2.1 + 5, z * 2.1) * 0.3 + vnoise(x * 4.3, z * 4.3 + 9) * 0.15;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// the town's own ground covers x -120..120, z -42..50 (river -102..-42, far bank to -110)
export const RIVER = { z0: -102, z1: -42.3 };
const SHRINE_AT = [14, -126];                                                  // clearing kept flat for the grove
export function terrainHeight(x, z) {
  const dRiver = z < RIVER.z0 ? RIVER.z0 - z : z > RIVER.z1 ? z - RIVER.z1 : 0;
  if (dRiver === 0) return -3.2;                                               // the river runs on east and west
  const e = Math.hypot(Math.max(0, Math.abs(x) - 120), Math.max(0, z - 50, -110 - z));   // metres outside the town
  const clear = Math.hypot((x - SHRINE_AT[0]) / 42, (z - SHRINE_AT[1]) / 34);
  const rail = ss(5, 28, Math.abs(z + 20));                                    // flat corridor for the line east and west
  const lift = ss(0, 40, e) * ss(0, 18, dRiver) * ss(1, 1.7, clear) * rail;
  const d = Math.hypot(x, z + 30);
  return -0.4 + lift * (fbm(x * 0.012, z * 0.012) * 7 + ss(160, 520, d) * 26 * fbm(x * 0.004 + 3, z * 0.004));
}

export function makeHorizon(scene, { sky, impostorTrees = false } = {}) {
  const g = new THREE.Group(); g.name = 'horizon'; g.userData.keep = true; scene.add(g);
  // ---- terrain: patchwork fields, darker tree clumps, paths ----
  const N = 56, SIZE = 1500;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, N, N); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  const FIELDS = ['#c9b24a', '#7f9a3a', '#9aa84a', '#b58a4a', '#6f8a36', '#d2b866', '#8a9c56'];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = terrainHeight(x, z); pos.setY(i, h);
    const fx = Math.floor((x + 1000) / 38 + vnoise(z * 0.02, 1) * 0.6), fz = Math.floor((z + 1000) / 26);
    c.set(FIELDS[Math.floor(hash(fx, fz) * FIELDS.length)]);
    const trees = fbm(x * 0.03 + 11, z * 0.03);                                // groves and village clumps
    if (trees > 0.62) c.lerp(new THREE.Color('#3f5a2a'), Math.min(1, (trees - 0.62) * 6));
    if (h < -1.5) c.set('#6a7a6a');                                             // wet riverbank
    const hill = ss(6, 26, h); c.lerp(new THREE.Color('#7a7050'), hill * 0.6);  // dry hillsides
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  terrain.receiveShadow = true; terrain.userData.noCollide = true; g.add(terrain);
  // ---- groves, lone trees, village clusters on the plain ----
  {
    let seed = 5; const R = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const canG = new THREE.IcosahedronGeometry(1, 0), trunkG = new THREE.CylinderGeometry(0.12, 0.18, 1, 4, 1, true);
    const hutG = new THREE.BoxGeometry(1, 1, 1), roofG = new THREE.ConeGeometry(0.8, 0.6, 4); roofG.rotateY(Math.PI / 4);
    const N_T = impostorTrees ? 0 : 550, N_H = 220;
    const can = N_T ? new THREE.InstancedMesh(canG, new THREE.MeshLambertMaterial({ color: '#ffffff' }), N_T) : null;
    const trk = N_T ? new THREE.InstancedMesh(trunkG, new THREE.MeshLambertMaterial({ color: '#5b4330' }), N_T) : null;
    const hut = new THREE.InstancedMesh(hutG, new THREE.MeshLambertMaterial({ color: '#ffffff' }), N_H);
    const roof = new THREE.InstancedMesh(roofG, new THREE.MeshLambertMaterial({ color: '#ffffff' }), N_H);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), cc = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    const LEAF = ['#3f5a2a', '#4f6a32', '#5a7a3a', '#465f2c'], WALL = ['#e8c9a0', '#d9a77c', '#e3b9a4', '#cfc4b0', '#b8c4c0'], TILE = ['#9a4a32', '#7a5a42', '#8a8a86'];
    let nt = 0, nh = 0, tries = 0;
    const okSpot = (x, z) => terrainHeight(x, z) > -0.35 && Math.hypot(x, z + 30) < 680;
    while (nt < N_T && tries++ < 40000) {
      const a = R() * Math.PI * 2, r = 135 + Math.pow(R(), 0.7) * 520, x = Math.cos(a) * r, z = Math.sin(a) * r - 30;
      const clump = fbm(x * 0.03 + 11, z * 0.03);
      if (clump < 0.5 && R() > 0.06) continue;                                 // mostly in groves, a few lone trees on the bunds
      if (!okSpot(x, z)) continue;
      const y = terrainHeight(x, z), s = 2.2 + R() * 2.6;
      m.compose(v.set(x, y + s * 0.9, z), q.setFromAxisAngle(up, R() * 6), sc.set(s * 1.25, s, s * 1.25)); can.setMatrixAt(nt, m);
      can.setColorAt(nt, cc.set(LEAF[nt % 4]).offsetHSL(0, 0, (R() - 0.5) * 0.06));
      m.compose(v.set(x, y + s * 0.3, z), q.identity(), sc.set(s * 0.8, s * 0.6, s * 0.8)); trk.setMatrixAt(nt, m); nt++;
    }
    tries = 0;
    while (nh < N_H && tries++ < 4000) {                                       // villages: a dozen houses round a centre
      const a = R() * Math.PI * 2, r = 150 + R() * 460, cx = Math.cos(a) * r, cz = Math.sin(a) * r - 30;
      if (!okSpot(cx, cz)) continue;
      const k = 6 + Math.floor(R() * 10);
      for (let i = 0; i < k && nh < N_H; i++) {
        const x = cx + (R() - 0.5) * 34, z = cz + (R() - 0.5) * 26; if (!okSpot(x, z)) continue;
        const y = terrainHeight(x, z), w = 3 + R() * 4, d = 3 + R() * 3, h = 2.6 + R() * 3.4, ry = Math.floor(R() * 4) * Math.PI / 2 + (R() - 0.5) * 0.3;
        q.setFromAxisAngle(up, ry);
        m.compose(v.set(x, y + h / 2, z), q, sc.set(w, h, d)); hut.setMatrixAt(nh, m); hut.setColorAt(nh, cc.set(WALL[nh % 5]));
        m.compose(v.set(x, y + h + 0.25, z), q, sc.set(w * 0.95, R() < 0.5 ? 1.2 : 0.25, d * 0.95)); roof.setMatrixAt(nh, m); roof.setColorAt(nh, cc.set(TILE[nh % 3]));
        nh++;
      }
    }
    for (const [im, n] of [[can, nt], [trk, nt], [hut, nh], [roof, nh]]) { if (!im || n === 0) continue; im.count = n; im.frustumCulled = false; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; g.add(im); }
  }
  // ---- ridges: haze-blended silhouettes, each farther and paler ----
  const ridgeMat = (base, top, haze, snow) => new THREE.ShaderMaterial({
    fog: false, uniforms: { horizon: { value: new THREE.Color('#e7b9a4') }, base: { value: new THREE.Color(base) }, top: { value: new THREE.Color(top) }, haze: { value: haze }, snow: { value: snow } },
    vertexShader: 'varying float vH; varying vec3 vW; void main(){ vH=uv.y; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform vec3 horizon, base, top; uniform float haze, snow; varying float vH; varying vec3 vW;
      void main(){ vec3 c=mix(base, top, smoothstep(0.,1.,vH));
        if(snow>0.){ float n=fract(sin(dot(floor(vW.xz*0.08),vec2(12.9,78.2)))*43758.5); c=mix(c, vec3(0.96,0.95,0.98), step(1.-snow*(0.75+0.25*n), vH)); }
        float skyBri=clamp(dot(horizon,vec3(0.299,0.587,0.114))*2.3, 0.06, 1.0);
        c*=skyBri;
        float h=haze*(1.-0.35*vH); gl_FragColor=vec4(mix(c, horizon, h),1.);
        #include <colorspace_fragment>
      }`,
  });
  const ridges = [];
  const ridge = (R, H, seed, base, top, haze, snow, south = 0) => {
    const M = 360, verts = [], uvs = [], idx = [];
    for (let i = 0; i <= M; i++) {
      const a = i / M * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R - 30;
      const s = 0.35 + 0.65 * Math.max(0, -Math.sin(a)) * south + (1 - south) * 0.65;  // taller toward the south (behind the statue)
      const peak = H * s * (0.35 + 0.65 * fbm(i * 0.045 + seed, seed)) * (0.7 + 0.3 * vnoise(i * 0.22, seed + 3));
      verts.push(x, -12, z, x, peak, z); uvs.push(i / M, 0, i / M, 1);
      if (i < M) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); rg.setIndex(idx);
    const m = new THREE.Mesh(rg, ridgeMat(base, top, haze, snow)); m.material.side = THREE.DoubleSide; m.frustumCulled = false; m.renderOrder = -1;
    g.add(m); ridges.push(m);
  };
  ridge(980, 330, 7, '#55657a', '#7c8aa0', 0.55, 0.16, 1);     // far snow range
  ridge(760, 150, 3, '#4a5a4a', '#6a7a62', 0.48, 0, 0.8);      // blue-green mountains
  ridge(560, 55, 11, '#4f5a3a', '#6a7048', 0.32, 0, 0.3);      // near hills
  let sunDisc = null;
  return {
    group: g, terrain,
    update(scene) {
      const hc = scene.fog ? scene.fog.color : null;
      if (hc) for (const r of ridges) r.material.uniforms.horizon.value.copy(hc);
      // the low sun sets behind the far range: push the disc out past it whenever town.js re-places it
      sunDisc ??= scene.children.find((o) => o.isMesh && o.geometry?.type === 'CircleGeometry' && o.geometry.parameters.radius === 9) || null;
      if (sunDisc && sunDisc.position.length() < 400) { sunDisc.position.multiplyScalar(4.1); sunDisc.scale.setScalar(4.1); }
    },
  };
}

// Let the sky reach past the mountains: scale the dome and push the far plane.
export function widenSky(scene, camera, k = 4) {
  scene.traverse((o) => {
    if (o.isMesh && o.geometry?.type === 'SphereGeometry' && o.geometry.parameters.radius === 300 && o.material.side === THREE.BackSide) { o.scale.setScalar(k); }
    if (o.isPoints && o.material.fog === false && o.geometry.attributes.position.count === 700) o.scale.setScalar(k * 1.05);   // stars behind the ridges
  });
  camera.far = Math.max(camera.far, 300 * k + 400); camera.updateProjectionMatrix();
}
