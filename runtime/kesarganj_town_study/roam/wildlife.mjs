import {riverCrossSection} from './route.mjs';

// Drawn as real geometry and scheduled in world space along the river (fallback/test API).
function swimmer(rings,palette,fluke){
  const xyz=[], colors=[], indices=[], sides=10;
  for(const [x,width,height,offset] of rings){
    for(let i=0;i<sides;i++){
      const u=i*2*Math.PI/sides,z=Math.sin(u),f=.5+.5*z;
      xyz.push(x,Math.cos(u)*width,offset+z*height);
      colors.push(...palette[0].map((c,j)=>Math.round(c+(palette[1][j]-c)*f)),255);
    }
  }
  for(let k=1;k<rings.length;k++)for(let j=0;j<sides;j++){
    const a=(k-1)*sides+j,b=(k-1)*sides+(j+1)%sides;
    indices.push(a,b,b+sides,a,b+sides,a+sides);
  }
  const fin=(vertices)=>{
    const start=xyz.length/3;
    for(const v of vertices){xyz.push(...v);colors.push(...palette[1],255);}
    indices.push(start,start+1,start+2);
  };
  for(const side of [-1,1]){
    const root=rings[Math.floor(rings.length/2)],tail=rings[0][0];
    const size=rings.at(-1)[0]-tail;
    fin([[root[0],side*root[1],-.02],[root[0]-.14*size,side*root[1]*1.95,-.064*size],
      [root[0]-.16*size,side*root[1],-.02]]);
    fin(fluke?[[tail+.14,0,0],[tail-.09,side*.29,.015],[tail+.09,side*.13,0]]:
      [[tail+.03,0,0],[tail-.080,0,side*.053],[tail-.05,.02,0]]);
  }
  return [new Float32Array(xyz),new Uint8Array(colors),new Uint32Array(indices),7];
}
export function wildlifeMeshes(mesh){
  const dolphin=mesh(...swimmer([
    [-.89,.022,.027,-.008],[-.56,.064,.075,.008],[-.19,.14,.15,.012],
    [.08,.179,.185,0],[.31,.151,.156,.004],[.49,.091,.111,-.005],
    [.56,.060,.074,-.031],[.73,.040,.033,-.065],[.81,.01,.009,-.075]
  ],[[170,153,128],[105,112,107]],true));
  const fish=mesh(...swimmer([
    [-.15,.009,.010,0],[-.08,.028,.048,0],[.02,.041,.064,0],
    [.10,.027,.041,0],[.16,.003,.012,0]
  ],[[211,200,148],[84,121,111]],false));
  const glow=mesh(new Float32Array([-.023,0,0,0,-.023,0,.023,0,0,0,.023,0,0,0,-.025,0,0,.025]),
    new Uint8Array(Array.from({length:6},()=>[255,214,108,255]).flat()),
    new Uint32Array([0,1,4,1,2,4,2,3,4,3,0,4,0,1,5,1,2,5,2,3,5,3,0,5]),8);
  return {dolphin,fish,glow};
}
export function wildlifeAt(data,time,night,eye){
  if(!data?.river)return [];
  const close=(x,y,r)=>(x-eye[0])**2+(y-eye[1])**2<r*r;
  const output=[];
  for(const [reach,phase,length] of [[52,2,38],[103,13,47]]){
    const cycle=((time+phase)%39)/39, y=reach+cycle*length;
    const [center,width]=riverCrossSection(data.river,y);
    const x=center+Math.sin(cycle*2*Math.PI)*width*.31;
    if(!close(x,y,54))continue;
    const [cNext]=riverCrossSection(data.river,y+.35);
    const yaw=Math.atan2(.35,cNext-center+Math.cos(cycle*2*Math.PI)*width*.31*.35/length);
    for(let j=0;j<2;j++){
      const breach=Math.max(0,Math.sin(time*.57+phase-j*.68));
      if(breach<.38||cycle<.07||cycle>.92)continue;
      output.push({kind:'dolphin',pose:[x-j*1.5,y-j*2.2,data.waterline-.40+.57*breach],yaw,
        pitch:Math.cos(time*.57+phase-j*.68)*.34});
    }
  }
  for(let j=0;j<14;j++){
    const y=49+(j%5)*4.9+Math.sin(time*.53+j*2.2)*1.2;
    const [center,width]=riverCrossSection(data.river,y);
    const offset=Math.sin(time*.40+j*1.8),x=center+offset*width*.78;
    const jump=Math.sin(time*2.85+j*10.66);
    if(jump>.93&&close(x,y,29))output.push({kind:'fish',pose:[x,y,data.waterline-.25+jump*.40],yaw:j*2.1+time*.45,pitch:jump*.21});
  }
  if(night>.36){
    const endpoint=(id)=>data.routes.find(r=>r.kind==='walk'&&r.b===id)?.points?.at(-1);
    for(const [group,place] of ['grove','pond','east_pond','dock'].entries()){
      const anchor=endpoint(place);
      if(!anchor||!close(anchor[0],anchor[1],19))continue;
      for(let i=0;i<10;i++){
        const phase=group*3.04+i*2.37;
        const pulse=Math.sin(time*(1.18+.03*i)+phase);
        if(pulse<.21)continue;
        const angle=phase+time*.17;
        output.push({kind:'glow',pose:[anchor[0]+Math.cos(angle)*(1+i*.29),
          anchor[1]+Math.sin(angle)*(1+i*.24),anchor[2]+.75+.31*Math.sin(time*.9+phase)],yaw:angle});
      }
    }
  }
  return output;
}

// -----------------------------------------------------------------------------
// Live 3D Procedural Instanced Wildlife System (<=8 draws, <30k tris)
// Hooks into paper-view.mjs via window.__kesarganjFrameHooks.
// -----------------------------------------------------------------------------
(function registerKesarganjWildlifeHook() {
  if (typeof window === 'undefined') return;

  function sampleRiverCross(river, y) {
    if (typeof riverCrossSection === 'function') return riverCrossSection(river, y);
    if (!Array.isArray(river) || river.length < 2) return [93.0, 18.8];
    let i = 1;
    while (i < river.length - 1 && river[i][0] < y) i++;
    const a = river[i - 1], b = river[i];
    const t = Math.max(0, Math.min(1, (y - a[0]) / Math.max(1e-6, b[0] - a[0])));
    return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }

  function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  /** Build a BufferGeometry from a triangle soup + sRGB vertex colors, welding normals smoothly. */
  function buildMeshBuffer() {
    const pos = [];
    const col = [];
    const idx = [];
    const cTmp = new THREE.Color();

    function pushVert(x, y, z, hex) {
      const i = pos.length / 3;
      pos.push(x, y, z);
      cTmp.setHex(hex, THREE.SRGBColorSpace);
      col.push(cTmp.r, cTmp.g, cTmp.b);
      return i;
    }

    function addTri(a, b, c) {
      idx.push(a, b, c);
    }

    function addQuad(a, b, c, d) {
      idx.push(a, b, c, a, c, d);
    }

    /** Loft elliptical cross-sections along +X: rings = [{ x, yR, zR, zOff, topHex, botHex }] */
    function addLoftedBody(rings, sides = 8, capEnds = true) {
      const baseV = pos.length / 3;
      for (let r = 0; r < rings.length; r++) {
        const rg = rings[r];
        for (let s = 0; s < sides; s++) {
          const ang = (s / sides) * Math.PI * 2;
          const cy = Math.cos(ang), sz = Math.sin(ang);
          const blend = 0.5 + 0.5 * sz;
          cTmp.setHex(rg.botHex, THREE.SRGBColorSpace).lerp(
            new THREE.Color().setHex(rg.topHex, THREE.SRGBColorSpace),
            blend
          );
          pos.push(rg.x, cy * rg.yR, rg.zOff + sz * rg.zR);
          col.push(cTmp.r, cTmp.g, cTmp.b);
        }
      }
      for (let r = 1; r < rings.length; r++) {
        const p0 = baseV + (r - 1) * sides;
        const c0 = baseV + r * sides;
        for (let s = 0; s < sides; s++) {
          const sn = (s + 1) % sides;
          addQuad(p0 + s, p0 + sn, c0 + sn, c0 + s);
        }
      }
      if (capEnds && rings.length >= 2) {
        const back = rings[0];
        const bC = pushVert(back.x - 0.01, 0, back.zOff, back.topHex);
        for (let s = 0; s < sides; s++) addTri(bC, baseV + ((s + 1) % sides), baseV + s);
        const front = rings[rings.length - 1];
        const fBase = baseV + (rings.length - 1) * sides;
        const fC = pushVert(front.x + 0.01, 0, front.zOff, front.topHex);
        for (let s = 0; s < sides; s++) addTri(fC, fBase + s, fBase + ((s + 1) % sides));
      }
    }

    function addBox(cx, cy, cz, sx, sy, sz, hex, rotY = 0) {
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const cr = Math.cos(rotY), sr = Math.sin(rotY);
      const pts = [
        [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
        [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz],
      ];
      const v = pts.map(([px, py, pz]) => {
        const rx = px * cr + pz * sr;
        const rz = -px * sr + pz * cr;
        return pushVert(cx + rx, cy + py, cz + rz, hex);
      });
      addQuad(v[0], v[3], v[2], v[1]);
      addQuad(v[4], v[5], v[6], v[7]);
      addQuad(v[0], v[1], v[5], v[4]);
      addQuad(v[2], v[3], v[7], v[6]);
      addQuad(v[1], v[2], v[6], v[5]);
      addQuad(v[3], v[0], v[4], v[7]);
    }

    function addFinTri(p0, p1, p2, hex) {
      const a = pushVert(p0[0], p0[1], p0[2], hex);
      const b = pushVert(p1[0], p1[1], p1[2], hex);
      const c = pushVert(p2[0], p2[1], p2[2], hex);
      addTri(a, b, c);
    }

    function toGeometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      g.computeBoundingSphere();
      return g;
    }

    return { pushVert, addTri, addQuad, addLoftedBody, addBox, addFinTri, toGeometry };
  }

  /** Build a streamlined river fish (rohu/carp silhouette, +X forward, ~108 tris). */
  function createFishGeometry() {
    const b = buildMeshBuffer();
    b.addLoftedBody([
      { x: -0.21, yR: 0.005, zR: 0.011, zOff: 0.0, topHex: 0x2c423a, botHex: 0xb88658 },
      { x: -0.14, yR: 0.014, zR: 0.025, zOff: 0.002, topHex: 0x334d42, botHex: 0xce9662 },
      { x: -0.05, yR: 0.032, zR: 0.054, zOff: 0.004, topHex: 0x3c5846, botHex: 0xdea66e },
      { x: 0.05, yR: 0.038, zR: 0.062, zOff: 0.003, topHex: 0x425e48, botHex: 0xe6b27a },
      { x: 0.13, yR: 0.028, zR: 0.044, zOff: 0.0, topHex: 0x475c43, botHex: 0xd6a06c },
      { x: 0.19, yR: 0.008, zR: 0.015, zOff: -0.004, topHex: 0x374839, botHex: 0xb68658 },
    ], 8, true);
    // Dorsal crest
    b.addFinTri([0.05, 0, 0.058], [-0.07, 0, 0.095], [-0.11, 0, 0.038], 0x566444);
    // Pectoral fins
    for (const s of [-1, 1]) {
      b.addFinTri([0.09, s * 0.026, -0.020], [0.01, s * 0.078, -0.042], [0.02, s * 0.022, -0.026], 0xc98c54);
    }
    // Forked caudal tail fin
    b.addFinTri([-0.19, 0, 0.0], [-0.285, 0, 0.068], [-0.255, 0, 0.0], 0xb8763e);
    b.addFinTri([-0.19, 0, 0.0], [-0.255, 0, 0.0], [-0.285, 0, -0.064], 0xb8763e);
    return b.toGeometry();
  }

  /** Build a river turtle (domed scute carapace + head + 4 flippers, ~140 tris). */
  function createTurtleGeometry() {
    const b = buildMeshBuffer();
    b.addLoftedBody([
      { x: -0.21, yR: 0.04, zR: 0.02, zOff: 0.01, topHex: 0x4b6132, botHex: 0x9b8e58 },
      { x: -0.14, yR: 0.13, zR: 0.065, zOff: 0.02, topHex: 0x566e39, botHex: 0xab9c62 },
      { x: 0.0, yR: 0.17, zR: 0.092, zOff: 0.028, topHex: 0x627a40, botHex: 0xb6a66a },
      { x: 0.13, yR: 0.13, zR: 0.065, zOff: 0.02, topHex: 0x556c38, botHex: 0xa6985e },
      { x: 0.19, yR: 0.05, zR: 0.025, zOff: 0.01, topHex: 0x4b6132, botHex: 0x8e8050 },
    ], 8, true);
    // Outstretched neck & head
    b.addBox(0.24, 0, 0.036, 0.10, 0.046, 0.044, 0x5c6945, -0.15);
    b.addBox(0.295, 0, 0.050, 0.065, 0.052, 0.046, 0x67754d, 0.05);
    // Tail
    b.addFinTri([-0.20, 0, 0.012], [-0.27, 0, 0.005], [-0.20, 0.015, 0.004], 0x565c3e);
    // Four paddle limbs (abs(y) > 0.14 triggers flipper shader stroke)
    for (const s of [-1, 1]) {
      b.addBox(0.10, s * 0.19, -0.01, 0.075, 0.13, 0.022, 0x5d6b46, 0.25);
      b.addBox(-0.11, s * 0.17, -0.015, 0.068, 0.11, 0.020, 0x53603e, -0.2);
    }
    return b.toGeometry();
  }

  /** Build a riverbank frog (+X forward, squatting/hopping silhouette, ~120 tris). */
  function createFrogGeometry() {
    const b = buildMeshBuffer();
    b.addLoftedBody([
      { x: -0.09, yR: 0.036, zR: 0.028, zOff: 0.040, topHex: 0x4d7d34, botHex: 0xcfd69d },
      { x: -0.01, yR: 0.062, zR: 0.046, zOff: 0.062, topHex: 0x5e923c, botHex: 0xdce2ab },
      { x: 0.07, yR: 0.050, zR: 0.038, zOff: 0.074, topHex: 0x6aa144, botHex: 0xd6de9f },
      { x: 0.115, yR: 0.024, zR: 0.020, zOff: 0.074, topHex: 0x629640, botHex: 0xc9d292 },
    ], 6, true);
    // Raised eye bumps + dark pupils
    for (const s of [-1, 1]) {
      b.addBox(0.072, s * 0.028, 0.112, 0.024, 0.022, 0.022, 0x99b94c);
      b.addBox(0.078, s * 0.031, 0.116, 0.012, 0.012, 0.012, 0x1e221b);
      // Folded hind thighs + feet
      b.addBox(-0.045, s * 0.072, 0.045, 0.088, 0.034, 0.036, 0x507d33, -0.45);
      b.addBox(-0.060, s * 0.082, 0.010, 0.080, 0.028, 0.018, 0x729848, 0.05);
      // Front legs
      b.addBox(0.068, s * 0.052, 0.032, 0.026, 0.022, 0.062, 0x679842, 0.25);
    }
    return b.toGeometry();
  }

  /** Build a dragonfly (+X forward, slender abdomen + 4 wings, ~52 tris). */
  function createDragonflyGeometry() {
    const b = buildMeshBuffer();
    // Slender segmented tail/abdomen + thorax + head
    b.addLoftedBody([
      { x: -0.13, yR: 0.005, zR: 0.005, zOff: 0.0, topHex: 0x2c8e9e, botHex: 0x206878 },
      { x: -0.04, yR: 0.007, zR: 0.007, zOff: 0.002, topHex: 0x35a2b2, botHex: 0x267482 },
      { x: 0.03, yR: 0.016, zR: 0.015, zOff: 0.004, topHex: 0x4ca88e, botHex: 0x37725d },
      { x: 0.07, yR: 0.017, zR: 0.014, zOff: 0.005, topHex: 0x5f8655, botHex: 0x3d5b3e },
      { x: 0.095, yR: 0.014, zR: 0.012, zOff: 0.004, topHex: 0x8a5f32, botHex: 0x4e3520 },
    ], 5, true);
    // 4 elongated translucent-looking pale wings (abs(y) > 0.02 triggers wing buzz)
    for (const s of [-1, 1]) {
      b.addFinTri([0.045, s * 0.015, 0.010], [0.065, s * 0.145, 0.018], [0.015, s * 0.135, 0.014], 0xe8f3f0);
      b.addFinTri([0.025, s * 0.015, 0.008], [0.010, s * 0.125, 0.012], [-0.035, s * 0.105, 0.008], 0xddebe8);
    }
    return b.toGeometry();
  }

  /** Build a swallowtail-inspired garden butterfly (+X forward, ~60 tris). */
  function createButterflyGeometry() {
    const b = buildMeshBuffer();
    b.addBox(0, 0, 0, 0.088, 0.012, 0.012, 0x26201c);
    for (const s of [-1, 1]) {
      // Forewing (rounded 3-triangle fan with dark margin tip)
      b.addFinTri([0.020, s * 0.005, 0.002], [0.072, s * 0.082, 0.006], [0.030, s * 0.108, 0.006], 0xffffff);
      b.addFinTri([0.020, s * 0.005, 0.002], [0.030, s * 0.108, 0.006], [-0.018, s * 0.095, 0.004], 0xfaf2e4);
      b.addFinTri([0.020, s * 0.005, 0.002], [-0.018, s * 0.095, 0.004], [-0.022, s * 0.022, 0.002], 0xf2e4ce);
      // Hindwing with swallowtail lobe
      b.addFinTri([-0.008, s * 0.005, 0.0], [-0.018, s * 0.080, 0.002], [-0.064, s * 0.062, -0.002], 0xedd8ba);
      b.addFinTri([-0.008, s * 0.005, 0.0], [-0.064, s * 0.062, -0.002], [-0.046, s * 0.010, 0.0], 0xe2cba8);
      b.addFinTri([-0.048, s * 0.025, 0.0], [-0.064, s * 0.056, -0.002], [-0.086, s * 0.036, -0.003], 0x5c4738);
    }
    return b.toGeometry();
  }

  /** Build a village courtyard hen (+X forward, ~180 tris). */
  function createHenGeometry() {
    const b = buildMeshBuffer();
    // Plump rounded body
    b.addLoftedBody([
      { x: -0.14, yR: 0.04, zR: 0.045, zOff: 0.21, topHex: 0xa65332, botHex: 0xd99658 },
      { x: -0.04, yR: 0.095, zR: 0.095, zOff: 0.20, topHex: 0xb9643a, botHex: 0xe6ab6c },
      { x: 0.08, yR: 0.090, zR: 0.092, zOff: 0.21, topHex: 0xc26e41, botHex: 0xe8b478 },
      { x: 0.15, yR: 0.055, zR: 0.065, zOff: 0.24, topHex: 0xcb7a4a, botHex: 0xecc18c },
    ], 8, true);
    // Upright neck & head
    b.addBox(0.155, 0, 0.305, 0.07, 0.065, 0.10, 0xcf804d, -0.18);
    b.addBox(0.175, 0, 0.368, 0.072, 0.062, 0.066, 0xd88d58, 0.0);
    // Comb + wattle + beak
    b.addBox(0.175, 0, 0.415, 0.058, 0.016, 0.034, 0xc82b24, 0.0);
    b.addBox(0.202, 0, 0.340, 0.022, 0.018, 0.028, 0xb8241e, 0.0);
    b.addFinTri([0.210, -0.014, 0.366], [0.258, 0, 0.358], [0.210, 0.014, 0.366], 0xe8a830);
    b.addFinTri([0.210, -0.014, 0.366], [0.210, 0.014, 0.366], [0.210, 0, 0.348], 0xd99426);
    // Tail fan
    b.addFinTri([-0.12, -0.02, 0.23], [-0.23, 0, 0.35], [-0.14, 0.02, 0.23], 0x5c3424);
    b.addFinTri([-0.12, -0.02, 0.21], [-0.21, 0, 0.30], [-0.13, 0.02, 0.21], 0x7b422a);
    // Slender legs + feet
    for (const s of [-1, 1]) {
      b.addBox(0.01, s * 0.042, 0.068, 0.018, 0.018, 0.136, 0xd69632);
      b.addBox(0.026, s * 0.042, 0.008, 0.055, 0.032, 0.014, 0xd69632);
    }
    return b.toGeometry();
  }

  /** Build a fluffy yellow courtyard chick (+X forward, ~96 tris). */
  function createChickGeometry() {
    const b = buildMeshBuffer();
    b.addLoftedBody([
      { x: -0.055, yR: 0.024, zR: 0.024, zOff: 0.072, topHex: 0xf4c43c, botHex: 0xfbe288 },
      { x: 0.0, yR: 0.042, zR: 0.040, zOff: 0.070, topHex: 0xf7cc46, botHex: 0xfde998 },
      { x: 0.045, yR: 0.034, zR: 0.035, zOff: 0.082, topHex: 0xf7cf4c, botHex: 0xfdea9e },
    ], 6, true);
    // Round head + tiny orange beak + legs
    b.addBox(0.054, 0, 0.118, 0.044, 0.042, 0.042, 0xf8d452);
    b.addFinTri([0.076, -0.008, 0.118], [0.102, 0, 0.112], [0.076, 0.008, 0.118], 0xe68826);
    for (const s of [-1, 1]) {
      b.addBox(0.0, s * 0.018, 0.022, 0.010, 0.010, 0.044, 0xe08628);
      b.addBox(0.008, s * 0.018, 0.005, 0.028, 0.018, 0.008, 0xe08628);
    }
    return b.toGeometry();
  }

  /** Build a soft glowing firefly orb (48 tris). */
  function createFireflyGeometry() {
    const g = new THREE.SphereGeometry(0.022, 6, 4);
    const count = g.attributes.position.count;
    const cols = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      cols[i * 3] = 1.0;
      cols[i * 3 + 1] = 0.90;
      cols[i * 3 + 2] = 0.42;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return g;
  }

  /** Build MeshLambertMaterial with optional begin_vertex GPU wiggle that chains cleanly with Dream/Abyss Look. */
  function createAnimatedLambert(tag, wiggleSnippet = null, uniformsOut = null) {
    const mat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    mat.userData.kgRole = 'character';
    if (wiggleSnippet && uniformsOut) {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uWlTime = uniformsOut.uWlTime;
        shader.uniforms.uWlNight = uniformsOut.uWlNight;
        shader.vertexShader = 'attribute float aPhase;\nuniform float uWlTime;\nuniform float uWlNight;\n' +
          shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${wiggleSnippet}`);
      };
      mat.customProgramCacheKey = () => `kg-wl-${tag}`;
    } else {
      mat.customProgramCacheKey = () => `kg-wl-${tag}`;
    }
    return mat;
  }

  function countMeshTris(geo) {
    return geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
  }

  // Runtime state bound during init()
  let state = null;
  let updateFn = null;

  function initWildlife(scene, ctx) {
    if (!scene || typeof THREE === 'undefined') return;
    const world = ctx?.world || {};
    const river = world.river || null;
    const waterline = Number.isFinite(world.waterline) ? world.waterline : 0.18;
    const rng = makeRng(20261204);

    const sharedU = {
      uWlTime: ctx?.timeUniform || { value: 0.0 },
      uWlNight: { value: 0.0 },
    };

    // Collect static ground/road/stone meshes for exact Z raycasting
    const groundMeshes = [];
    for (const child of scene.children) {
      if (child && child.isMesh && /^paper-static-(ground|road|stone):/.test(child.name || '')) {
        groundMeshes.push(child);
      }
    }
    const raycaster = new THREE.Raycaster();
    const rayOrigin = new THREE.Vector3();
    const rayDown = new THREE.Vector3(0, 0, -1);

    // Ground is static: heights are cached on a 0.2 m grid, so creatures moving every frame cost
    // a Map lookup instead of a raycast through the whole terrain (was ~half the roam frame time).
    const zCache = new Map(), bankCache = new Map();
    const cellKey = (x, y, a) => (Math.round(x * 5) * 73856093) ^ (Math.round(y * 5) * 19349663) ^ a;
    function sampleExactGroundZ(x, y, fallbackZ = 5.0, minZ = -2.0) {
      const k = cellKey(x, y, Math.round(minZ * 100));
      const c = zCache.get(k); if (c !== undefined) return c === null ? fallbackZ : c;
      const z = rawExactGroundZ(x, y, NaN, minZ);
      if (zCache.size > 200000) zCache.clear();
      zCache.set(k, Number.isNaN(z) ? null : z);
      return Number.isNaN(z) ? fallbackZ : z;
    }
    function sampleBankGroundZ(x, y) {
      const k = cellKey(x, y, 0);
      if (bankCache.has(k)) return bankCache.get(k);
      const z = rawBankGroundZ(x, y);
      if (bankCache.size > 200000) bankCache.clear();
      bankCache.set(k, z); return z;
    }
    function rawExactGroundZ(x, y, fallbackZ = 5.0, minZ = -2.0) {
      if (groundMeshes.length) {
        rayOrigin.set(x, y, 24.0);
        raycaster.set(rayOrigin, rayDown);
        raycaster.far = 32.0;
        const hits = raycaster.intersectObjects(groundMeshes, false);
        for (const hit of hits) {
          if (hit.point.z >= minZ && (!hit.face || hit.face.normal.z > 0.35)) {
            return hit.point.z;
          }
        }
      }
      if (typeof window.__paperTerrainHeight === 'function') {
        return window.__paperTerrainHeight(x, y, fallbackZ);
      }
      return fallbackZ;
    }

    /** Sample raw surface Z (returning null if underwater) so frogs stay on dry/wet bank. */
    function rawBankGroundZ(x, y) {
      if (groundMeshes.length) {
        rayOrigin.set(x, y, 24.0);
        raycaster.set(rayOrigin, rayDown);
        raycaster.far = 32.0;
        const hits = raycaster.intersectObjects(groundMeshes, false);
        for (const hit of hits) {
          if (!hit.face || hit.face.normal.z > 0.35) {
            return hit.point.z >= waterline - 0.02 ? hit.point.z : null;
          }
        }
      }
      return null;
    }

    const group = new THREE.Group();
    group.name = 'kesarganj-wildlife-root';
    scene.add(group);

    // Helper: make InstancedMesh with per-instance aPhase attribute
    function makeSpeciesMesh(name, geo, mat, count, phases, renderOrder = 0) {
      geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
      const im = new THREE.InstancedMesh(geo, mat, count);
      im.name = name;
      im.frustumCulled = false;
      im.castShadow = false;
      im.receiveShadow = true;
      im.renderOrder = renderOrder;
      group.add(im);
      return im;
    }

    // -------------------------------------------------------------------------
    // 1. FISH SCHOOLS (42 fish across 3 schools: Ghat Shallows, Mid Reach, Temple Bank)
    // -------------------------------------------------------------------------
    const FISH_COUNT = 42;
    const fishPhases = new Float32Array(FISH_COUNT);
    for (let i = 0; i < FISH_COUNT; i++) fishPhases[i] = rng() * Math.PI * 2;
    const fishGeo = createFishGeometry();
    const fishMat = createAnimatedLambert(
      'fish',
      `{
        float tailW = clamp((0.14 - position.x) / 0.40, 0.0, 1.0);
        float swimFreq = 6.6 - 3.2 * uWlNight;
        transformed.y += sin(uWlTime * swimFreq + aPhase - position.x * 15.0) * 0.052 * tailW * tailW;
      }`,
      sharedU
    );
    const fishMesh = makeSpeciesMesh('wl-fish', fishGeo, fishMat, FISH_COUNT, fishPhases, -1);
    const fishPalette = [0xf26e38, 0xd84624, 0x3b665c, 0xe89432, 0x4c5c7e];
    const fishStates = [];
    const schoolCenters = [
      { cx: 74.6, cy: 46.5, rx: 1.5, ry: 2.4, zBase: 0.03, count: 16, speed: 0.58 }, // 04_ghat clear right shallows
      { cx: 78.6, cy: 57.5, rx: 2.4, ry: 4.5, zBase: -0.03, count: 16, speed: 0.78 }, // ghat left & mid reach
      { cx: 109.5, cy: 61.5, rx: 2.2, ry: 5.0, zBase: -0.06, count: 10, speed: 0.74 }, // temple east bank
    ];
    let fIdx = 0;
    const tmpCol = new THREE.Color();
    for (let si = 0; si < schoolCenters.length; si++) {
      const sc = schoolCenters[si];
      for (let k = 0; k < sc.count && fIdx < FISH_COUNT; k++, fIdx++) {
        const ang = (k / sc.count) * Math.PI * 2 + rng() * 0.4;
        const x = sc.cx + Math.cos(ang) * sc.rx * (0.3 + 0.6 * rng());
        const y = sc.cy + Math.sin(ang) * sc.ry * (0.3 + 0.6 * rng());
        const z = sc.zBase - rng() * 0.08;
        const yaw = ang + Math.PI * 0.5;
        fishStates.push({
          school: si,
          x, y, z,
          vx: Math.cos(yaw) * sc.speed,
          vy: Math.sin(yaw) * sc.speed,
          vz: 0,
          yaw,
          pitch: 0,
          scale: (si === 0 ? 1.15 : 0.92) + rng() * 0.34,
          phase: fishPhases[fIdx],
          jumping: false,
          jumpT: 0,
          jumpDur: 0.85,
          jumpPeak: 0.34,
          nextJump: 2.0 + rng() * 7.5 + (si === 0 ? 0.0 : 2.0),
        });
        tmpCol.setHex(fishPalette[fIdx % fishPalette.length], THREE.SRGBColorSpace);
        fishMesh.setColorAt(fIdx, tmpCol);
      }
    }
    if (fishMesh.instanceColor) fishMesh.instanceColor.needsUpdate = true;

    // -------------------------------------------------------------------------
    // 2. WATER SURFACE RIPPLE RINGS (20 rings at waterline + 0.018)
    // -------------------------------------------------------------------------
    const RIPPLE_COUNT = 20;
    const ripplePhases = new Float32Array(RIPPLE_COUNT);
    const rippleGeo = new THREE.RingGeometry(0.87, 1.0, 20, 1);
    const rippleMat = new THREE.MeshBasicMaterial({
      color: 0xf4fbf9,
      transparent: true,
      opacity: 0.30,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const rippleMesh = makeSpeciesMesh('wl-ripples', rippleGeo, rippleMat, RIPPLE_COUNT, ripplePhases, 3);
    rippleMesh.receiveShadow = false;
    const ripples = [];
    for (let i = 0; i < RIPPLE_COUNT; i++) {
      ripples.push({ active: false, x: 76, y: 53, age: 0, dur: 1.6, maxR: 0.65 });
    }
    let rippleCursor = 0;
    function spawnRipple(x, y, maxR = 0.65, dur = 1.6) {
      const r = ripples[rippleCursor];
      rippleCursor = (rippleCursor + 1) % RIPPLE_COUNT;
      r.active = true;
      r.x = x;
      r.y = y;
      r.age = 0;
      r.dur = dur;
      r.maxR = maxR;
    }
    // Seed gentle initial ripples at ghat shallows so frame 0 has life
    spawnRipple(74.2, 47.0, 0.72, 1.9);
    spawnRipple(76.2, 53.6, 0.65, 1.7);
    ripples[0].age = 0.45;
    ripples[1].age = 0.85;
    let ambientRippleTimer = 0.9;

    // -------------------------------------------------------------------------
    // 3. RIVER TURTLES (4 drifting near ghat & temple bank)
    // -------------------------------------------------------------------------
    const TURTLE_COUNT = 4;
    const turtlePhases = new Float32Array(TURTLE_COUNT);
    for (let i = 0; i < TURTLE_COUNT; i++) turtlePhases[i] = rng() * Math.PI * 2;
    const turtleGeo = createTurtleGeometry();
    const turtleMat = createAnimatedLambert(
      'turtle',
      `{
        if (abs(position.y) > 0.13) {
          float sgn = sign(position.y);
          float stroke = sin(uWlTime * 2.2 + aPhase + (position.x < 0.0 ? 1.5 : 0.0));
          transformed.x += stroke * 0.025;
          transformed.z += cos(uWlTime * 2.2 + aPhase) * 0.018 * sgn * sgn;
        }
      }`,
      sharedU
    );
    const turtleMesh = makeSpeciesMesh('wl-turtles', turtleGeo, turtleMat, TURTLE_COUNT, turtlePhases, -1);
    const turtleSpecs = [
      { cx: 74.0, cy: 45.8, rx: 0.65, ry: 0.85, speed: 0.24, zBase: 0.02, scale: 1.05 },
      { cx: 75.0, cy: 48.6, rx: 0.60, ry: 0.85, speed: 0.20, zBase: 0.00, scale: 1.02 },
      { cx: 76.2, cy: 53.0, rx: 1.0, ry: 1.3, speed: 0.22, zBase: 0.01, scale: 1.05 },
      { cx: 111.2, cy: 64.6, rx: 1.0, ry: 1.8, speed: 0.19, zBase: 0.01, scale: 1.05 },
    ];
    const turtleStates = turtleSpecs.map((sp, i) => ({
      ...sp,
      phase: turtlePhases[i],
      wasSurfaced: false,
    }));

    // -------------------------------------------------------------------------
    // 4. RIVERBANK FROGS (12 frogs along ghat & banks; hop away when eye approaches)
    // -------------------------------------------------------------------------
    const FROG_COUNT = 12;
    const frogPhases = new Float32Array(FROG_COUNT);
    for (let i = 0; i < FROG_COUNT; i++) frogPhases[i] = rng() * Math.PI * 2;
    const frogGeo = createFrogGeometry();
    const frogMat = createAnimatedLambert('frog', null, null);
    const frogMesh = makeSpeciesMesh('wl-frogs', frogGeo, frogMat, FROG_COUNT, frogPhases, 0);
    const frogAnchors = [
      // Ghat wet shore & approach bank (visible in 04_ghat along water's edge)
      [73.8, 55.4], [74.3, 53.0], [74.5, 50.6], [73.0, 57.2],
      // South & north west riverbank
      [72.6, 46.5], [71.8, 42.0], [74.6, 61.5], [76.2, 68.0],
      // East temple bank
      [113.8, 65.2], [113.6, 62.5], [114.2, 68.4], [112.9, 58.0],
    ];
    const frogStates = frogAnchors.map(([ax, ay], i) => {
      const gz = Math.max(waterline + 0.015, Math.min(waterline + 0.38, sampleExactGroundZ(ax, ay, waterline + 0.12, waterline - 0.05)));
      return {
        homeX: ax, homeY: ay,
        x: ax, y: ay, z: gz,
        yaw: (i < 8 ? 0.1 : Math.PI) + (rng() - 0.5) * 0.9,
        scale: 0.66 + rng() * 0.18,
        phase: frogPhases[i],
        hopping: false,
        hopT: 0,
        hopDur: 0.45,
        startX: ax, startY: ay, startZ: gz,
        endX: ax, endY: ay, endZ: gz,
        idleTimer: 2.5 + rng() * 6.0,
      };
    });

    // -------------------------------------------------------------------------
    // 5. DRAGONFLIES (16 skimming above river & ghat shallows)
    // -------------------------------------------------------------------------
    const DRAGON_COUNT = 16;
    const dragonPhases = new Float32Array(DRAGON_COUNT);
    for (let i = 0; i < DRAGON_COUNT; i++) dragonPhases[i] = rng() * Math.PI * 2;
    const dragonGeo = createDragonflyGeometry();
    const dragonMat = createAnimatedLambert(
      'dragonfly',
      `{
        if (abs(position.y) > 0.022) {
          float wingDir = sign(position.y);
          float flap = sin(uWlTime * 44.0 + aPhase) * 0.42;
          transformed.z += abs(position.y) * flap;
          transformed.y -= wingDir * abs(position.y) * (1.0 - cos(flap)) * 0.25;
        }
      }`,
      sharedU
    );
    const dragonMesh = makeSpeciesMesh('wl-dragonflies', dragonGeo, dragonMat, DRAGON_COUNT, dragonPhases, 0);
    const dragonPalette = [0xd8f8ff, 0xa8f2e8, 0xffe4b8, 0xc2ecff];
    const dragonStates = [];
    for (let i = 0; i < DRAGON_COUNT; i++) {
      const nearGhat = i < 7;
      const cx = nearGhat ? 77.2 + (rng() - 0.5) * 6.5 : 86.0 + (rng() - 0.5) * 14.0;
      const cy = nearGhat ? 53.0 + (rng() - 0.5) * 9.0 : 66.0 + rng() * 32.0;
      const zBase = waterline + 0.34 + rng() * 0.68;
      dragonStates.push({
        cx, cy, zBase,
        x: cx, y: cy, z: zBase,
        tx: cx, ty: cy, tz: zBase,
        yaw: rng() * Math.PI * 2,
        wait: rng() * 1.4,
        scale: 0.90 + rng() * 0.30,
        phase: dragonPhases[i],
      });
      tmpCol.setHex(dragonPalette[i % dragonPalette.length], THREE.SRGBColorSpace);
      dragonMesh.setColorAt(i, tmpCol);
    }
    if (dragonMesh.instanceColor) dragonMesh.instanceColor.needsUpdate = true;

    // -------------------------------------------------------------------------
    // 6. BUTTERFLIES (DAY, 28) & FIREFLIES (NIGHT, 36) — never visible together
    // -------------------------------------------------------------------------
    const BFLY_COUNT = 28;
    const bflyPhases = new Float32Array(BFLY_COUNT);
    for (let i = 0; i < BFLY_COUNT; i++) bflyPhases[i] = rng() * Math.PI * 2;
    const bflyGeo = createButterflyGeometry();
    const bflyMat = createAnimatedLambert(
      'butterfly',
      `{
        float sideY = abs(position.y);
        if (sideY > 0.015) {
          float ang = sin(uWlTime * 11.5 + aPhase) * 0.92 + 0.15;
          transformed.z += sin(ang) * sideY;
          transformed.y *= (0.28 + 0.72 * cos(ang));
        }
      }`,
      sharedU
    );
    const bflyMesh = makeSpeciesMesh('wl-butterflies', bflyGeo, bflyMat, BFLY_COUNT, bflyPhases, 0);
    const bflyPalette = [0xff9f38, 0xf6d854, 0xffb380, 0x8ad6f5, 0xfff3d8, 0xf284a8];
    const flowerAnchors = [
      // Turnoff Pink Cottage & Blue Balcony flowerbeds (14 butterflies, visible in 01_turnoff)
      { x0: 48.6, x1: 51.4, y0: 162.4, y1: 166.8, n: 8 },
      { x0: 50.2, x1: 52.4, y0: 154.6, y1: 160.2, n: 4 },
      { x0: 57.0, x1: 62.0, y0: 158.0, y1: 165.0, n: 4 },
      // Watchtower garden & Chowk flowers
      { x0: 41.5, x1: 46.5, y0: 127.0, y1: 132.5, n: 4 },
      { x0: 56.5, x1: 62.5, y0: 113.5, y1: 119.5, n: 4 },
      // Ghat marigolds (kept clear of 04_ghat camera) & Temple terrace
      { x0: 63.5, x1: 66.2, y0: 54.0, y1: 57.5, n: 2 },
      { x0: 124.5, x1: 130.5, y0: 66.5, y1: 71.5, n: 2 },
    ];
    const bflyStates = [];
    let bi = 0;
    for (const fa of flowerAnchors) {
      for (let k = 0; k < fa.n && bi < BFLY_COUNT; k++, bi++) {
        const cx = fa.x0 + rng() * (fa.x1 - fa.x0);
        const cy = fa.y0 + rng() * (fa.y1 - fa.y0);
        const gz = sampleExactGroundZ(cx, cy, 5.2);
        bflyStates.push({
          cx, cy,
          zBase: gz + 0.28 + rng() * 0.45,
          rx: 0.45 + rng() * 0.65,
          ry: 0.45 + rng() * 0.65,
          speed: 0.95 + rng() * 0.75,
          phase: bflyPhases[bi],
          scale: 0.48 + rng() * 0.20,
        });
        tmpCol.setHex(bflyPalette[bi % bflyPalette.length], THREE.SRGBColorSpace);
        bflyMesh.setColorAt(bi, tmpCol);
      }
    }
    if (bflyMesh.instanceColor) bflyMesh.instanceColor.needsUpdate = true;

    const FFLY_COUNT = 36;
    const fflyPhases = new Float32Array(FFLY_COUNT);
    for (let i = 0; i < FFLY_COUNT; i++) fflyPhases[i] = rng() * Math.PI * 2;
    const fflyGeo = createFireflyGeometry();
    const fflyMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const fflyMesh = makeSpeciesMesh('wl-fireflies', fflyGeo, fflyMat, FFLY_COUNT, fflyPhases, 4);
    fflyMesh.receiveShadow = false;
    fflyMesh.visible = false;
    const fflyStates = [];
    for (let i = 0; i < FFLY_COUNT; i++) {
      const base = bflyStates[i % bflyStates.length];
      const cx = base.cx + (rng() - 0.5) * 2.5;
      const cy = base.cy + (rng() - 0.5) * 2.5;
      const gz = sampleExactGroundZ(cx, cy, base.zBase - 0.5);
      fflyStates.push({
        cx, cy,
        zBase: gz + 0.55 + rng() * 1.15,
        rx: 0.9 + rng() * 1.4,
        ry: 0.9 + rng() * 1.4,
        speed: 0.48 + rng() * 0.42,
        phase: fflyPhases[i],
        pulseFreq: 1.8 + rng() * 1.6,
      });
    }

    // -------------------------------------------------------------------------
    // 7 & 8. COURTYARD HENS (2) & CHICKS (6) — pecking & foraging near houses
    // -------------------------------------------------------------------------
    const HEN_COUNT = 2;
    const henPhases = new Float32Array(HEN_COUNT);
    for (let i = 0; i < HEN_COUNT; i++) henPhases[i] = rng() * Math.PI * 2;
    const henGeo = createHenGeometry();
    const henMat = createAnimatedLambert('hen', null, null);
    const henMesh = makeSpeciesMesh('wl-hens', henGeo, henMat, HEN_COUNT, henPhases, 0);
    const henColors = [0xffffff, 0xe8d0b8];
    const henCenters = [
      { cx: 52.3, cy: 161.2, r: 1.25 }, // Turnoff courtyard (visible in 01_turnoff)
      { cx: 59.6, cy: 117.4, r: 1.15 }, // Old Houses courtyard (visible near 03_chowk)
    ];
    const henStates = henCenters.map((hc, i) => {
      const gz = sampleExactGroundZ(hc.cx, hc.cy, 5.0);
      tmpCol.setHex(henColors[i % henColors.length], THREE.SRGBColorSpace);
      henMesh.setColorAt(i, tmpCol);
      return {
        ...hc,
        x: hc.cx, y: hc.cy, z: gz,
        tx: hc.cx + 0.6, ty: hc.cy - 0.4,
        yaw: rng() * Math.PI * 2,
        peckTimer: i * 1.2,
        pecking: false,
        phase: henPhases[i],
      };
    });
    if (henMesh.instanceColor) henMesh.instanceColor.needsUpdate = true;

    const CHICK_COUNT = 6;
    const chickPhases = new Float32Array(CHICK_COUNT);
    for (let i = 0; i < CHICK_COUNT; i++) chickPhases[i] = rng() * Math.PI * 2;
    const chickGeo = createChickGeometry();
    const chickMat = createAnimatedLambert('chick', null, null);
    const chickMesh = makeSpeciesMesh('wl-chicks', chickGeo, chickMat, CHICK_COUNT, chickPhases, 0);
    const chickStates = [];
    for (let i = 0; i < CHICK_COUNT; i++) {
      const momIdx = Math.floor(i / 3);
      const mom = henStates[momIdx];
      const ang = (i % 3) * (Math.PI * 2 / 3) + 0.4;
      const x = mom.x + Math.cos(ang) * 0.45;
      const y = mom.y + Math.sin(ang) * 0.45;
      const z = sampleExactGroundZ(x, y, mom.z);
      chickStates.push({
        momIdx,
        offAng: ang,
        offDist: 0.36 + (i % 3) * 0.14,
        x, y, z,
        yaw: mom.yaw,
        phase: chickPhases[i],
        scale: 0.90 + (i % 3) * 0.10,
      });
    }

    // Triangle & draw accounting for QA verification
    const speciesList = [
      { key: 'fish', mesh: fishMesh, geo: fishGeo, count: FISH_COUNT },
      { key: 'ripples', mesh: rippleMesh, geo: rippleGeo, count: RIPPLE_COUNT },
      { key: 'turtles', mesh: turtleMesh, geo: turtleGeo, count: TURTLE_COUNT },
      { key: 'frogs', mesh: frogMesh, geo: frogGeo, count: FROG_COUNT },
      { key: 'dragonflies', mesh: dragonMesh, geo: dragonGeo, count: DRAGON_COUNT },
      { key: 'butterflies', mesh: bflyMesh, geo: bflyGeo, count: BFLY_COUNT },
      { key: 'fireflies', mesh: fflyMesh, geo: fflyGeo, count: FFLY_COUNT },
      { key: 'hens', mesh: henMesh, geo: henGeo, count: HEN_COUNT },
      { key: 'chicks', mesh: chickMesh, geo: chickGeo, count: CHICK_COUNT },
    ];
    for (const sp of speciesList) {
      sp.trisEach = Math.round(countMeshTris(sp.geo));
    }

    const dummy = new THREE.Object3D();
    const euler = new THREE.Euler(0, 0, 0, 'ZYX');

    function setMatrix(im, idx, x, y, z, yaw, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) {
      dummy.position.set(x, y, z);
      euler.set(roll, -pitch, yaw, 'ZYX');
      dummy.quaternion.setFromEuler(euler);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      im.setMatrixAt(idx, dummy.matrix);
    }

    function updateWildlife(time, dt, eye, effNight = 0) {
      const stepDt = Number.isFinite(dt) && dt > 0 ? Math.min(0.1, dt) : 1 / 60;
      const night = Math.max(0, Math.min(1, effNight || 0));
      sharedU.uWlNight.value = night;
      const eyeX = eye ? eye[0] : 66.6;
      const eyeY = eye ? eye[1] : 58.6;

      // 1. Update Fish (boids-lite steering + surface jumps + night slowdown)
      const fishSpeedMul = 1.0 - 0.55 * night;
      for (let i = 0; i < fishStates.length; i++) {
        const f = fishStates[i];
        const sc = schoolCenters[f.school];
        if (f.jumping) {
          f.jumpT += stepDt;
          const u = f.jumpT / f.jumpDur;
          if (u >= 1.0) {
            f.jumping = false;
            f.z = sc.zBase - 0.08;
            f.pitch = 0;
            spawnRipple(f.x, f.y, 0.92, 1.7);
          } else {
            f.x += f.vx * stepDt * 1.35;
            f.y += f.vy * stepDt * 1.35;
            const arc = 4.0 * u * (1.0 - u);
            f.z = waterline - 0.08 + arc * f.jumpPeak;
            f.pitch = (1.0 - 2.0 * u) * 0.72;
          }
        } else {
          // Cohesion toward meandering school target + separation from neighbors
          const leadX = sc.cx + Math.cos(time * 0.28 + f.school * 2.1) * (sc.rx * 0.45);
          const leadY = sc.cy + Math.sin(time * 0.23 + f.school * 2.1) * (sc.ry * 0.45);
          let ax = (leadX - f.x) * 0.55;
          let ay = (leadY - f.y) * 0.55;
          for (let j = 0; j < fishStates.length; j++) {
            if (i === j || fishStates[j].school !== f.school) continue;
            const o = fishStates[j];
            const dx = f.x - o.x, dy = f.y - o.y;
            const d2 = dx * dx + dy * dy;
            if (d2 > 1e-4 && d2 < 0.85) {
              const push = (0.85 - d2) * 1.8;
              ax += (dx / Math.sqrt(d2)) * push;
              ay += (dy / Math.sqrt(d2)) * push;
            }
          }
          // Gentle flee from player camera/eye if wading close
          const edx = f.x - eyeX, edy = f.y - eyeY;
          const ed2 = edx * edx + edy * edy;
          if (ed2 < 16.0 && ed2 > 1e-4) {
            const ed = Math.sqrt(ed2);
            ax += (edx / ed) * 1.4;
            ay += (edy / ed) * 1.4;
          }
          // Slight tangential swirl
          ax += -f.vy * 0.35;
          ay += f.vx * 0.35;

          f.vx += ax * stepDt;
          f.vy += ay * stepDt;
          const spd = Math.hypot(f.vx, f.vy) || 0.01;
          const targetSpd = sc.speed * fishSpeedMul * (0.9 + 0.2 * Math.sin(time * 1.4 + f.phase));
          f.vx = (f.vx / spd) * targetSpd;
          f.vy = (f.vy / spd) * targetSpd;
          f.x += f.vx * stepDt;
          f.y += f.vy * stepDt;

          // Keep strictly inside river channel bounds & above shallow bank floor
          const [center, halfW] = sampleRiverCross(river, f.y);
          const maxOff = Math.max(2.0, halfW - 0.60);
          const off = f.x - center;
          if (off < -maxOff) { f.x = center - maxOff; f.vx = Math.abs(f.vx); }
          if (off > maxOff) { f.x = center + maxOff; f.vx = -Math.abs(f.vx); }
          const shoreFrac = Math.min(1.0, Math.abs(f.x - center) / Math.max(1.0, halfW));
          const estBedZ = -5.6 * (1.0 - shoreFrac * shoreFrac);
          const targetZ = Math.max(estBedZ + 0.12, sc.zBase + Math.sin(time * 0.8 + f.phase) * 0.05);
          f.z += (targetZ - f.z) * Math.min(1, stepDt * 3.0);
          f.z = Math.min(waterline - 0.04, f.z);
          f.yaw = Math.atan2(f.vy, f.vx);
          f.pitch = 0.04 * Math.sin(time * 2.2 + f.phase);

          f.nextJump -= stepDt * (1.0 - 0.7 * night);
          if (f.nextJump <= 0 && night < 0.7) {
            f.jumping = true;
            f.jumpT = 0;
            f.nextJump = 4.5 + rng() * 8.0;
            spawnRipple(f.x, f.y, 0.72, 1.4);
          }
        }
        setMatrix(fishMesh, i, f.x, f.y, f.z, f.yaw, f.pitch, 0, f.scale);
      }
      fishMesh.instanceMatrix.needsUpdate = true;

      // 2. Update Turtles (drifting near ghat & temple bank)
      for (let i = 0; i < turtleStates.length; i++) {
        const t = turtleStates[i];
        const ang = time * t.speed * (1.0 - 0.4 * night) + t.phase;
        const x = t.cx + Math.cos(ang) * t.rx;
        const y = t.cy + Math.sin(ang * 0.88) * t.ry;
        const vx = -Math.sin(ang) * t.rx * t.speed;
        const vy = Math.cos(ang * 0.88) * t.ry * 0.88 * t.speed;
        const bob = Math.sin(time * 0.65 + t.phase) * 0.06;
        const z = t.zBase + bob;
        const surfaced = z > waterline - 0.11;
        if (surfaced && !t.wasSurfaced) {
          spawnRipple(x, y, 0.85, 1.8);
        }
        t.wasSurfaced = surfaced;
        const yaw = Math.atan2(vy, vx);
        setMatrix(turtleMesh, i, x, y, z, yaw, Math.cos(time * 0.65 + t.phase) * 0.08, 0, t.scale);
      }
      turtleMesh.instanceMatrix.needsUpdate = true;

      // 3. Update Frogs (bank sitters that hop away when eye approaches)
      for (let i = 0; i < frogStates.length; i++) {
        const fr = frogStates[i];
        if (fr.hopping) {
          fr.hopT += stepDt;
          const u = Math.min(1.0, fr.hopT / fr.hopDur);
          fr.x = fr.startX + (fr.endX - fr.startX) * u;
          fr.y = fr.startY + (fr.endY - fr.startY) * u;
          fr.z = fr.startZ + (fr.endZ - fr.startZ) * u + 4.0 * u * (1.0 - u) * 0.34;
          const pitch = (1.0 - 2.0 * u) * 0.45;
          setMatrix(frogMesh, i, fr.x, fr.y, fr.z, fr.yaw, pitch, 0, fr.scale * (1.0 + 0.12 * Math.sin(u * Math.PI)), fr.scale, fr.scale);
          if (u >= 1.0) {
            fr.hopping = false;
            if (fr.endZ <= waterline + 0.06) spawnRipple(fr.x, fr.y, 0.55, 1.2);
          }
        } else {
          const dx = fr.x - eyeX, dy = fr.y - eyeY;
          const distSq = dx * dx + dy * dy;
          fr.idleTimer -= stepDt;
          const scared = distSq < 36.0; // within 6.0m of player/camera
          if (scared || fr.idleTimer <= 0) {
            let hopYaw = fr.yaw + (rng() - 0.5) * 1.4;
            if (scared && distSq > 1e-4) {
              hopYaw = Math.atan2(dy, dx) + (rng() - 0.5) * 0.5;
            } else if (Math.hypot(fr.x - fr.homeX, fr.y - fr.homeY) > 1.6) {
              hopYaw = Math.atan2(fr.homeY - fr.y, fr.homeX - fr.x);
            }
            const dist = scared ? 0.60 : 0.42;
            let nx = fr.x + Math.cos(hopYaw) * dist;
            let ny = fr.y + Math.sin(hopYaw) * dist;
            let rawZ = sampleBankGroundZ(nx, ny);
            // If hop would land in deep water or stray >2.2m from bank anchor, hop tangentially or back toward bank
            if (rawZ === null || rawZ > waterline + 0.50 || Math.hypot(nx - fr.homeX, ny - fr.homeY) > 2.2) {
              hopYaw = Math.atan2(fr.homeY - fr.y, fr.homeX - fr.x) + (rng() - 0.5) * 1.0;
              nx = fr.x + Math.cos(hopYaw) * 0.42;
              ny = fr.y + Math.sin(hopYaw) * 0.42;
              rawZ = sampleBankGroundZ(nx, ny);
            }
            const nz = rawZ !== null ? Math.max(waterline + 0.015, Math.min(waterline + 0.45, rawZ)) : fr.z;
            if (rawZ === null) { nx = fr.homeX; ny = fr.homeY; }
            fr.hopping = true;
            fr.hopT = 0;
            fr.startX = fr.x; fr.startY = fr.y; fr.startZ = fr.z;
            fr.endX = nx; fr.endY = ny; fr.endZ = nz;
            fr.yaw = hopYaw;
            fr.idleTimer = 3.5 + rng() * 6.5;
          }
          const breath = 1.0 + 0.05 * Math.sin(time * 5.2 + fr.phase);
          setMatrix(frogMesh, i, fr.x, fr.y, fr.z, fr.yaw, 0, 0, fr.scale, fr.scale * breath, fr.scale);
        }
      }
      frogMesh.instanceMatrix.needsUpdate = true;

      // 4. Update Surface Ripples
      ambientRippleTimer -= stepDt;
      if (ambientRippleTimer <= 0) {
        ambientRippleTimer = 1.15 + rng() * 1.2;
        spawnRipple(75.5 + rng() * 3.5, 50.0 + rng() * 8.0, 0.75 + rng() * 0.35, 1.8);
      }
      for (let i = 0; i < RIPPLE_COUNT; i++) {
        const rp = ripples[i];
        if (!rp.active) {
          setMatrix(rippleMesh, i, 0, 0, -20, 0, 0, 0, 0.0001);
          continue;
        }
        rp.age += stepDt;
        const u = rp.age / rp.dur;
        if (u >= 1.0) {
          rp.active = false;
          setMatrix(rippleMesh, i, 0, 0, -20, 0, 0, 0, 0.0001);
        } else {
          const rad = 0.08 + rp.maxR * Math.pow(u, 0.72);
          const fade = Math.sin(u * Math.PI);
          setMatrix(rippleMesh, i, rp.x, rp.y, waterline + 0.018, 0, 0, 0, rad, rad, Math.max(0.05, fade));
        }
      }
      rippleMesh.instanceMatrix.needsUpdate = true;

      // 5. Update Dragonflies (skimming & dart-hovering over river; off at deep night)
      dragonMesh.visible = night < 0.65;
      if (dragonMesh.visible) {
        for (let i = 0; i < dragonStates.length; i++) {
          const d = dragonStates[i];
          const dx = d.tx - d.x, dy = d.ty - d.y, dz = d.tz - d.z;
          const dist = Math.hypot(dx, dy, dz);
          if (dist < 0.14) {
            d.wait -= stepDt;
            if (d.wait <= 0) {
              d.tx = d.cx + (rng() - 0.5) * 3.8;
              d.ty = d.cy + (rng() - 0.5) * 4.4;
              d.tz = d.zBase + (rng() - 0.5) * 0.45;
              d.wait = 0.35 + rng() * 1.1;
            }
          } else {
            const move = Math.min(dist, stepDt * 3.6);
            d.x += (dx / dist) * move;
            d.y += (dy / dist) * move;
            d.z += (dz / dist) * move;
            d.yaw = Math.atan2(dy, dx);
          }
          const hoverZ = Math.sin(time * 4.2 + d.phase) * 0.04;
          setMatrix(dragonMesh, i, d.x, d.y, d.z + hoverZ, d.yaw, 0.06, 0, d.scale);
        }
        dragonMesh.instanceMatrix.needsUpdate = true;
      }

      // 6. Butterflies (day, effNight < 0.38) / Fireflies (night, effNight >= 0.38)
      const isNightGlow = night >= 0.38;
      bflyMesh.visible = !isNightGlow;
      fflyMesh.visible = isNightGlow;
      if (bflyMesh.visible) {
        const duskFade = 1.0 - Math.max(0, (night - 0.22) / 0.16);
        for (let i = 0; i < bflyStates.length; i++) {
          const bf = bflyStates[i];
          const t = time * bf.speed + bf.phase;
          const x = bf.cx + Math.cos(t) * bf.rx + Math.sin(t * 2.1) * 0.22;
          const y = bf.cy + Math.sin(t * 0.85) * bf.ry + Math.cos(t * 1.7) * 0.22;
          const z = bf.zBase + Math.sin(t * 2.4 + bf.phase) * 0.22;
          const vx = -Math.sin(t) * bf.rx * bf.speed;
          const vy = Math.cos(t * 0.85) * bf.ry * 0.85 * bf.speed;
          const yaw = Math.atan2(vy, vx);
          setMatrix(bflyMesh, i, x, y, z, yaw, 0.14, 0, bf.scale * duskFade);
        }
        bflyMesh.instanceMatrix.needsUpdate = true;
      }
      if (fflyMesh.visible) {
        const glowGain = Math.min(1.0, (night - 0.35) / 0.25);
        fflyMat.opacity = 0.92 * glowGain;
        for (let i = 0; i < fflyStates.length; i++) {
          const ff = fflyStates[i];
          const t = time * ff.speed + ff.phase;
          const x = ff.cx + Math.cos(t) * ff.rx;
          const y = ff.cy + Math.sin(t * 0.9) * ff.ry;
          const z = ff.zBase + Math.sin(t * 1.6 + ff.phase) * 0.28;
          const pulse = Math.max(0.05, 0.5 + 0.5 * Math.sin(time * ff.pulseFreq + ff.phase));
          setMatrix(fflyMesh, i, x, y, z, t, 0, 0, 0.55 + 0.75 * pulse);
        }
        fflyMesh.instanceMatrix.needsUpdate = true;
      }

      // 7 & 8. Courtyard Hens & Chicks (pecking & following)
      for (let i = 0; i < henStates.length; i++) {
        const h = henStates[i];
        const dx = h.tx - h.x, dy = h.ty - h.y;
        const dist = Math.hypot(dx, dy);
        let pitch = 0;
        if (dist < 0.08) {
          h.peckTimer += stepDt;
          const peckWave = Math.sin(h.peckTimer * 10.5);
          pitch = Math.max(0, peckWave) * 0.52;
          if (h.peckTimer > 1.8) {
            const ang = rng() * Math.PI * 2;
            const rad = rng() * h.r;
            h.tx = h.cx + Math.cos(ang) * rad;
            h.ty = h.cy + Math.sin(ang) * rad;
            h.peckTimer = 0;
          }
        } else {
          const move = Math.min(dist, stepDt * 0.58 * (1.0 - 0.4 * night));
          h.x += (dx / dist) * move;
          h.y += (dy / dist) * move;
          h.z = sampleExactGroundZ(h.x, h.y, h.z);
          h.yaw = Math.atan2(dy, dx);
          pitch = Math.abs(Math.sin(time * 9.0 + h.phase)) * 0.08;
        }
        setMatrix(henMesh, i, h.x, h.y, h.z, h.yaw, pitch, 0, 1.0);
      }
      henMesh.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < chickStates.length; i++) {
        const c = chickStates[i];
        const mom = henStates[c.momIdx];
        const followX = mom.x - Math.cos(mom.yaw + c.offAng * 0.45) * c.offDist + Math.sin(time * 1.1 + c.phase) * 0.16;
        const followY = mom.y - Math.sin(mom.yaw + c.offAng * 0.45) * c.offDist + Math.cos(time * 1.2 + c.phase) * 0.16;
        const dx = followX - c.x, dy = followY - c.y;
        const dist = Math.hypot(dx, dy);
        let pitch = 0;
        if (dist > 0.04) {
          const move = Math.min(dist, stepDt * 0.72);
          c.x += (dx / dist) * move;
          c.y += (dy / dist) * move;
          c.z = sampleExactGroundZ(c.x, c.y, mom.z);
          c.yaw = Math.atan2(dy, dx);
        } else {
          pitch = Math.max(0, Math.sin(time * 12.0 + c.phase)) * 0.48;
        }
        setMatrix(chickMesh, i, c.x, c.y, c.z, c.yaw, pitch, 0, c.scale);
      }
      chickMesh.instanceMatrix.needsUpdate = true;
    }

    // Run once at init so frame 0 has valid matrices immediately
    updateFn = updateWildlife;
    updateWildlife(0, 1 / 60, [66.6, 58.6, 3.0], 0);

    const totalTris = speciesList.reduce((acc, sp) => acc + sp.trisEach * sp.count, 0);
    state = {
      ready: true,
      totalTris,
      species: speciesList.map((s) => ({ key: s.key, count: s.count, trisEach: s.trisEach, tris: s.trisEach * s.count })),
      getStats() {
        let activeDraws = 0;
        let activeTris = 0;
        for (const sp of speciesList) {
          if (sp.mesh.visible) {
            activeDraws++;
            activeTris += sp.trisEach * sp.count;
          }
        }
        return {
          ready: true,
          activeDraws,
          maxPossibleDraws: speciesList.length - 1, // butterflies & fireflies are mutually exclusive
          activeTris,
          totalTris,
          species: state.species,
          frog0: frogStates[0] ? [Number(frogStates[0].x.toFixed(3)), Number(frogStates[0].y.toFixed(3)), frogStates[0].hopping] : null,
        };
      },
    };
    window.__kesarganjWildlife = state;
  }

  const hooks = (window.__kesarganjFrameHooks = window.__kesarganjFrameHooks || []);
  hooks.push({
    name: 'kesarganj-wildlife',
    init(scene, ctx) {
      try {
        initWildlife(scene, ctx);
      } catch (err) {
        console.error('[wildlife] init error:', err);
      }
    },
    update(time, dt, eye, effNight) {
      try {
        if (typeof updateFn === 'function') {
          updateFn(time, dt, eye, effNight);
        }
      } catch (err) {
        console.error('[wildlife] update error:', err);
      }
    },
  });
})();
