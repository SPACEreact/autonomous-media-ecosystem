// Life layer: everything that moves on its own. Wind in leaves and plants,
// cloth that ripples (laundry, curtains, gamchas, the tapri tarp, flags),
// kites on strings, crow and pigeon flocks, chulha smoke and incense, diya and
// lantern flicker, river drift and bobbing boats, slow clouds, and the voxel
// townsfolk walking the lanes. All motion is a pure function of t, so frames
// render deterministically.
import * as THREE from 'three';
import { voxelPuppetFromDoc } from './voxel.js?v=mx379oew';
import { makeTownsfolk, KINDS } from './townsfolk.js?v=mx379oew';
import * as TX from './textures.js?v=mx379oew';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function rng(seed) { return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296); }
const FOLIAGE = new Set(['3f6428', '557a30', '6a8a38', '2f5022', '4f7d3a', '5f8a3a', 'd44a8a']);

function puffTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'); const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,0.85)'); r.addColorStop(0.6, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c);
}

export function buildLife(scene, shot) {
  const R = rng(4242);
  const wind = shot.wind ?? 1, dur = shot.duration ?? 6;
  const L = { leaves: [], swayers: [], cloths: [], flutters: [], bobs: [], lights: [], kites: [], birds: [], puffs: [], folks: [], water: null, sky: null };

  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const u = o.userData;
    if (u.sway) L.swayers.push({ o, x: o.rotation.x, z: o.rotation.z, amp: u.sway, ph: o.position.x * 0.31 + o.position.z * 0.17 });
    if (u.bob) L.bobs.push({ o, y: o.position.y, ph: o.position.x * 0.7 });
    if (u.flutter) L.flutters.push({ o, y: o.rotation.y, s: o.scale.x });
    if (u.water) L.water = o;
    if (o.isMesh && o.geometry?.type === 'SphereGeometry' && o.geometry.parameters.radius === 300) L.sky = o;
    if (o.isPointLight && o.intensity > 0 && o.color.r > o.color.g * 1.12) L.lights.push({ o, base: o.intensity, ph: o.position.x * 3.1 + o.position.z });
    if (o.isMesh && o.geometry?.type === 'IcosahedronGeometry' && !o.isInstancedMesh && FOLIAGE.has(o.material?.color?.getHexString?.())) {
      const r = o.geometry.parameters.radius;
      L.leaves.push({ o, p: o.position.clone(), amp: Math.min(0.06, r * 0.07), ph: o.position.x * 0.9 + o.position.z * 0.5 + o.position.y });
    }
    if (u.cloth && o.isMesh) {
      let geo = o.geometry;
      const prm = geo.parameters || {};
      if (geo.type === 'PlaneGeometry' && (prm.widthSegments ?? 1) < 4) { geo = new THREE.PlaneGeometry(prm.width, prm.height, 5, 8); o.geometry = geo; }
      geo.computeBoundingBox();
      const bb = geo.boundingBox, pos = geo.attributes.position, wp = new THREE.Vector3(); o.getWorldPosition(wp);
      L.cloths.push({ o, base: Float32Array.from(pos.array), mode: u.cloth, bb, wp, ph: o.position.x * 1.3 + o.position.z * 0.7 + o.position.y });
    }
  });

  // kites over the rooftops, each tied to a terrace (Rhea's included)
  const kiteCols = [['#d44a8a', '#f2c01a'], ['#2f8a7a', '#f1e4c8'], ['#e8701a', '#7a4fa0'], ['#c9302a', '#f1e4c8'], ['#f2c01a', '#3f6fb0'], ['#5f8a3a', '#e8701a']];
  const anchors = [[-13.5, 10.4, -5.5], [9, 7.2, 7], [-30, 7, 9], [21, 8, 11], [-6, 9.5, -16], [30, 7, -6]];
  anchors.forEach((a, i) => {
    const g = new THREE.Group(); g.scale.setScalar(1.8); scene.add(g);
    const [c1, c2] = kiteCols[i % kiteCols.length];
    const half = (sx, c) => { const s = new THREE.Shape(); s.moveTo(0, 0.5); s.lineTo(sx * 0.4, 0); s.lineTo(0, -0.5); s.lineTo(0, 0.5);
      return new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshToonMaterial({ color: c, side: THREE.DoubleSide })); };
    g.add(half(1, c1), half(-1, c2));
    const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.5), new THREE.MeshToonMaterial({ color: c2, side: THREE.DoubleSide })); tail.position.y = -0.72; g.add(tail);
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#efe6d6' })); scene.add(line);
    L.kites.push({ g, line, a: new THREE.Vector3(...a), up: 15 + R() * 10, out: 8 + R() * 6, ph: R() * 6.28 });
  });

  // flocks: batched into one InstancedMesh with vertex-shader wing flap (was 66 draw calls)
  const birdData = [];
  const flock = (c, r, h, n, speed, color, size) => {
    for (let i = 0; i < n; i++) birdData.push({ c: new THREE.Vector3(...c), r: r * (0.75 + R() * 0.5), h: h + (R() - 0.5) * 4, w: speed / r * (R() < 0.15 ? -1 : 1), ph: R() * 6.28, fl: 10 + R() * 5, col: new THREE.Color(color), sc: size / 0.30 });
  };
  flock([0, 0, -2], 20, 17, 7, 6, '#2a2626', 0.32);
  flock([-15, 0, 12], 7, 15, 9, 5, '#8f9496', 0.26);
  flock([-10, 0, -62], 26, 9, 6, 7, '#efe8da', 0.34);
  const bs = 0.30;
  const bBody = new THREE.BoxGeometry(bs * 0.35, bs * 0.25, bs).toNonIndexed();
  const wL = new THREE.PlaneGeometry(bs * 1.1, bs * 0.45).rotateX(-Math.PI / 2).translate(-bs * 0.55, 0, 0).toNonIndexed();
  const wR = new THREE.PlaneGeometry(bs * 1.1, bs * 0.45).rotateX(-Math.PI / 2).translate(bs * 0.55, 0, 0).toNonIndexed();
  const birdGeo = mergeGeometries([bBody, wL, wR], false);
  birdGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(birdData.map((b) => b.ph)), 1));
  birdGeo.setAttribute('aFlap', new THREE.InstancedBufferAttribute(new Float32Array(birdData.map((b) => b.fl)), 1));
  const birdUni = { kgT: { value: 0 } };
  const birdMat = new THREE.MeshToonMaterial({ color: '#ffffff', side: THREE.DoubleSide, gradientMap: TX.toonRamp() });
  birdMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, birdUni);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aPhase, aFlap; uniform float kgT;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (abs(transformed.x) > 0.055) {
          float ws = sign(transformed.x), fl = sin(kgT * aFlap + aPhase);
          float ang = ws * (fl > -0.2 ? fl * 0.7 : -0.15);
          float c = cos(ang), s = sin(ang);
          transformed.xy = vec2(transformed.x * c - transformed.y * s, transformed.x * s + transformed.y * c);
        }`);
  };
  birdMat.customProgramCacheKey = () => 'kgBirdFlap';
  const birdInst = new THREE.InstancedMesh(birdGeo, birdMat, birdData.length);
  birdData.forEach((b, i) => birdInst.setColorAt(i, b.col));
  birdInst.instanceColor.needsUpdate = true; birdInst.frustumCulled = false; birdInst.userData.keep = true;
  scene.add(birdInst); L.birds.push({ b: birdInst });

  // smoke and incense: batched into one THREE.Points (was 92 sprites)
  const tex = puffTexture();
  const smokeList = [];
  const emit = (p, n, size, rise, color, opacity) => {
    const col = new THREE.Color(color);
    for (let i = 0; i < n; i++) smokeList.push({ e: new THREE.Vector3(...p), k0: i / n, size, rise, col, opacity });
  };
  emit([-33.5, 3.7, -24.5], 16, 1.2, 6, '#d9d2c8', 0.45);       // chulha behind Aarav's lane
  emit([-18.5, 6.8, -26], 14, 1.0, 5, '#cfc8be', 0.4);
  emit([-22, 1.9, -38.8], 10, 0.25, 1.6, '#efe6d6', 0.5);        // incense at the mandir door
  emit([-9, 0.5, -40.5], 12, 0.6, 2.5, '#e8ddd0', 0.45);         // aarti fire on the ghat
  emit([-40, 1.5, -91], 20, 3, 16, '#c9c2b8', 0.35);             // far bank fields
  emit([28, 1.5, -94], 20, 3, 16, '#c9c2b8', 0.3);
  const sn = smokeList.length;
  const sPos = new Float32Array(sn * 3), sSize = new Float32Array(sn), sAlpha = new Float32Array(sn), sCol = new Float32Array(sn * 3);
  smokeList.forEach((p, i) => { sCol[i * 3] = p.col.r; sCol[i * 3 + 1] = p.col.g; sCol[i * 3 + 2] = p.col.b; });
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  smokeGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
  smokeGeo.setAttribute('aAlpha', new THREE.BufferAttribute(sAlpha, 1));
  smokeGeo.setAttribute('aCol', new THREE.BufferAttribute(sCol, 3));
  const smokeUni = { uMap: { value: tex }, uHalfH: { value: 360 } };
  const smokeMat = new THREE.ShaderMaterial({
    uniforms: smokeUni, transparent: true, depthWrite: false,
    vertexShader: `attribute float aSize, aAlpha; attribute vec3 aCol; uniform float uHalfH; varying float vA; varying vec3 vC;
      void main(){ vA = aAlpha; vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv; gl_PointSize = clamp(aSize * projectionMatrix[1][1] * uHalfH / max(-mv.z, 0.2), 1.0, 256.0); }`,
    fragmentShader: `uniform sampler2D uMap; varying float vA; varying vec3 vC;
      void main(){ vec4 t = texture2D(uMap, gl_PointCoord); float a = t.a * vA; if (a < 0.01) discard; gl_FragColor = vec4(vC * t.rgb, a); }`,
  });
  const smokePts = new THREE.Points(smokeGeo, smokeMat); smokePts.frustumCulled = false; smokePts.userData.keep = true;
  scene.add(smokePts); L.puffs.push({ o: smokePts });

  // townsfolk: walkers on lanes, a few standing and chatting
  if (shot.townsfolk !== false) {
    const cam = shot.camera[0];
    const near = (x, z) => {                  // keep people out of the presenter's sightline
      const [ax, , az] = cam.pos, [bx, , bz] = cam.look;
      const vx = bx - ax, vz = bz - az, len2 = vx * vx + vz * vz;
      const k = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / len2));
      return Math.hypot(x - (ax + vx * k), z - (az + vz * k)) < 1.6;
    };
    const routes = [
      { y: 0, a: [-34, 2.4], b: [34, 2.4], n: 7 }, { y: 0, a: [34, 0.9], b: [-34, 0.9], n: 6 },
      { y: 0, a: [-26, 6], b: [-4, 6], n: 2 }, { y: 0, a: [-18, -39.6], b: [2, -39.6], n: 3 },
      { y: 1, a: [12, -23.2], b: [36, -23.2], n: 3 }, { y: 0.3, a: [-21, 7.4], b: [-9, 7.4], n: 2 },
    ];
    let seed = 1;
    for (const r of routes) for (let i = 0; i < r.n; i++) {
      seed++;
      const kind = KINDS[Math.floor(R() * KINDS.length)];
      const speed = (kind === 'kid' ? 1.45 : kind === 'elder' ? 0.85 : 1.15) * (0.9 + R() * 0.2);
      const len = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]);
      const s0 = (i / r.n + R() * 0.1) * len, s1 = s0 + speed * dur;
      if (s1 > len) continue;
      const at = (s) => [r.a[0] + (r.b[0] - r.a[0]) * s / len, r.a[1] + (r.b[1] - r.a[1]) * s / len + (R() - 0.5) * 0.3];
      const p0 = at(s0), p1 = at(s1);
      if (near(...p0) || near(...p1) || near((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)) continue;
      const f = voxelPuppetFromDoc(makeTownsfolk(seed, kind));
      f.path = [{ t: 0, pos: p0 }, { t: dur, pos: p1 }]; f.linear = true; f.root.position.y = r.y;
      if (kind === 'kid') f.gait.stride = 0.8;
      if (kind === 'elder') { f.gait.stride = 0.8; f.gait.arm = 0.15; }
      f.update(0, null); scene.add(f.root); L.folks.push(f);
    }
    const idle = [[[-11.4, 0, 8.6], 2.6], [[-10.4, 0, 9.4], -0.6], [[-4, 0.1, -38.2], 3.0], [[-3.2, 0.1, -38.6], -2.2], [[20, 1, -22.6], 0.2], [[27.5, 1, -22.4], -0.4], [[-14, 0, -2.2], 0.4]];
    idle.forEach(([p, face], i) => {
      if (near(p[0], p[2])) return;
      const f = voxelPuppetFromDoc(makeTownsfolk(100 + i, KINDS[i % 4]));
      f.root.position.set(...p); f.face = face; f.heading = face;
      f.track = [{ t: 0, pose: i % 2 ? 'talk' : 'stand' }, { t: 2 + i * 0.7, pose: i % 2 ? 'explain' : 'think' }, { t: 4.5 + i * 0.3, pose: 'stand' }];
      f.update(0, null); scene.add(f.root); L.folks.push(f);
    });
  }

  const bm = new THREE.Matrix4(), bPos = new THREE.Vector3(), bQuat = new THREE.Quaternion(), bEul = new THREE.Euler(), bScl = new THREE.Vector3();
  let clothTick = false;

  L.update = (t, camera) => {
    const W = (L.wind ?? wind) * (0.8 + 0.2 * Math.sin(t * 0.37) + 0.15 * Math.max(0, Math.sin(t * 0.9 + 1.3)) ** 6);   // gusts
    for (const l of L.leaves) {
      l.o.position.set(l.p.x + Math.sin(t * 1.7 + l.ph) * l.amp * W, l.p.y + Math.sin(t * 2.3 + l.ph * 1.3) * l.amp * 0.4 * W, l.p.z + Math.cos(t * 1.3 + l.ph) * l.amp * 0.6 * W);
    }
    for (const s of L.swayers) { s.o.rotation.x = s.x + Math.sin(t * 1.1 + s.ph) * s.amp * W; s.o.rotation.z = s.z + Math.sin(t * 1.4 + s.ph * 1.7) * s.amp * 0.7 * W; }
    clothTick = !clothTick;
    if (clothTick) for (const c of L.cloths) {
      if (camera && c.wp.distanceToSquared(camera.position) > 1024) continue;
      const pos = c.o.geometry.attributes.position, b = c.base, { min, max } = c.bb;
      const h = Math.max(1e-3, max.y - min.y), w = Math.max(1e-3, max.x - min.x);
      const amp = c.mode === 'indoor' ? 0.012 : c.mode === 'edges' ? 0.05 : 0.07;
      for (let i = 0; i < pos.count; i++) {
        const x = b[i * 3], y = b[i * 3 + 1], z = b[i * 3 + 2];
        let wgt;
        if (c.mode === 'edges') { const u = (x - min.x) / w * 2 - 1, v = (y - min.y) / h * 2 - 1; wgt = (1 - u * u) * (1 - v * v); }
        else wgt = Math.pow((max.y - y) / h, 1.4);
        const wave = Math.sin(t * 3.1 + x * 4 + y * 2 + c.ph) * 0.7 + Math.sin(t * 5.3 + x * 7 + c.ph * 2) * 0.3;
        pos.setXYZ(i, x + (c.mode === 'top' ? Math.sin(t * 1.7 + c.ph) * 0.03 * wgt * W : 0), y, z + wave * amp * wgt * W);
      }
      pos.needsUpdate = true; c.o.geometry.computeVertexNormals();
    }
    for (const f of L.flutters) { f.o.rotation.y = f.y + Math.sin(t * 7 + 1) * 0.28 * W; f.o.scale.x = f.s * (0.92 + 0.08 * Math.sin(t * 11)); }
    for (const b of L.bobs) { b.o.position.y = b.y + Math.sin(t * 1.2 + b.ph) * 0.03; b.o.rotation.z = Math.sin(t * 0.9 + b.ph) * 0.03; }
    for (const l of L.lights) l.o.intensity = l.base * (0.9 + 0.07 * Math.sin(t * 13 + l.ph) + 0.05 * Math.sin(t * 29.7 + l.ph * 2.3));
    if (L.water?.material.map) { L.water.material.map.offset.set(t * 0.012, t * 0.005); }
    if (L.sky) L.sky.rotation.y = t * 0.004;
    for (const k of L.kites) {
      const p = new THREE.Vector3(k.a.x + k.out * 0.6 + Math.sin(t * 0.55 + k.ph) * 1.6, k.a.y + k.up + Math.sin(t * 1.05 + k.ph) * 0.9, k.a.z - k.out + Math.cos(t * 0.45 + k.ph) * 1.2);
      k.g.position.copy(p); k.g.lookAt(k.a); k.g.rotateZ(Math.sin(t * 1.9 + k.ph) * 0.35);
      const lp = k.line.geometry.attributes.position; lp.setXYZ(0, k.a.x, k.a.y, k.a.z); lp.setXYZ(1, p.x, p.y - 0.4, p.z); lp.needsUpdate = true;
    }
    birdUni.kgT.value = t;
    if (birdInst.visible) {
      for (let i = 0; i < birdData.length; i++) {
        const b = birdData[i], a = t * b.w + b.ph, x = b.c.x + Math.cos(a) * b.r, z = b.c.z + Math.sin(a) * b.r;
        bPos.set(x, b.h + Math.sin(t * 0.7 + b.ph) * 1.2, z);
        bEul.set(0, Math.atan2(-Math.sin(a) * Math.sign(b.w), Math.cos(a) * Math.sign(b.w)), 0);
        bQuat.setFromEuler(bEul); bScl.setScalar(b.sc); bm.compose(bPos, bQuat, bScl);
        birdInst.setMatrixAt(i, bm);
      }
      birdInst.instanceMatrix.needsUpdate = true;
    }
    smokeUni.uHalfH.value = camera?.userData?.halfH || (typeof innerHeight === 'number' ? innerHeight * 0.5 : 360);
    for (let i = 0; i < sn; i++) {
      const p = smokeList[i], k = (t * 0.12 * (6 / p.rise) + p.k0) % 1;
      sPos[i * 3] = p.e.x + k * p.rise * 0.45 * W + Math.sin(k * 7 + p.k0 * 20) * 0.15 * p.size;
      sPos[i * 3 + 1] = p.e.y + k * p.rise;
      sPos[i * 3 + 2] = p.e.z + Math.sin(k * 5 + p.k0 * 9) * 0.1 * p.size;
      sSize[i] = p.size * (0.4 + k * 1.8);
      sAlpha[i] = p.opacity * (1 - k) * Math.min(1, k * 8);
    }
    smokeGeo.attributes.position.needsUpdate = true;
    smokeGeo.attributes.aSize.needsUpdate = true;
    smokeGeo.attributes.aAlpha.needsUpdate = true;
    for (const f of L.folks) f.update(t, camera);
  };
  return L;
}
