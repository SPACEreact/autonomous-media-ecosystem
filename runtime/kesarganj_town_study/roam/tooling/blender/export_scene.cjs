// Dump the live Kesarganj scene (as rendered, diorama camera) to JSON + binary for Blender.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const OUT = process.argv[2], W = +(process.argv[3] || 1920), H = +(process.argv[4] || 1080);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: W / 2, height: H / 2 } });
  await p.goto('http://localhost:8822/index.html?deterministic=1&drs=0&camera=diorama&palette=golden', { timeout: 180000 });
  await p.waitForFunction(() => window.__kesarganjFilm?.scene && window.__kesarganjFarmProps?.loaded.length >= 4, null, { timeout: 240000 });
  for (let i = 0; i < 72; i++) await p.evaluate(() => window.__kesarganjCycle.step(1 / 24));
  await p.screenshot({ path: path.join(OUT, 'game_view.png') });
  const meta = await p.evaluate(() => {
    const sc = window.__kesarganjFilm.scene, cam = window.__kesarganjFilm.camera;
    sc.updateMatrixWorld(true);
    const vis = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
    const texIds = new Map(), textures = [];
    function texId(t) {
      if (!t || !t.image) return -1;
      if (texIds.has(t)) return texIds.get(t);
      const im = t.image; const c = document.createElement('canvas'); let ok = true;
      try {
        if (im.data && im.width) { c.width = im.width; c.height = im.height; const d = new Uint8ClampedArray(im.width * im.height * 4); const src = im.data; const ch = src.length / (im.width * im.height); for (let i = 0; i < im.width * im.height; i++) { d[i * 4] = src[i * ch]; d[i * 4 + 1] = src[i * ch + (ch > 1 ? 1 : 0)]; d[i * 4 + 2] = src[i * ch + (ch > 2 ? 2 : 0)]; d[i * 4 + 3] = ch > 3 ? src[i * ch + 3] : 255; } c.getContext('2d').putImageData(new ImageData(d, im.width, im.height), 0, 0); }
        else { c.width = im.width || im.videoWidth; c.height = im.height || im.videoHeight; c.getContext('2d').drawImage(im, 0, 0); }
      } catch (e) { ok = false; }
      const id = ok ? textures.length : -1; if (ok) textures.push({ png: c.toDataURL('image/png'), flipY: t.flipY });
      texIds.set(t, id); return id;
    }
    const meshes = [], blobs = [];
    const f32 = (arr) => { blobs.push(arr); return blobs.length - 1; };
    const V3 = cam.position.constructor, M4 = cam.matrixWorld.constructor, M3 = cam.normalMatrix.constructor;
    const v = new V3(), m4 = new M4(), uvm = new M3();
    sc.traverse((o) => {
      if (!o.isMesh || !vis(o)) return;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!mat || mat.isShaderMaterial || mat.isRawShaderMaterial || /sky|marker|halo|weather/i.test(o.name || '')) return;
      const g = o.geometry, P = g.attributes.position; if (!P || P.count < 3) return;
      const n = P.count, pos = new Float32Array(n * 3);
      const skin = o.isSkinnedMesh;
      for (let i = 0; i < n; i++) {
        if (skin || o.morphTargetInfluences) o.getVertexPosition(i, v); else v.fromBufferAttribute(P, i);
        if (!o.isInstancedMesh) v.applyMatrix4(o.matrixWorld);
        pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
      }
      const idx = g.index ? new Float32Array(g.index.array) : null;
      const rec = { name: o.name || 'mesh', n, pos: f32(pos), idx: idx ? f32(idx) : -1 };
      if (g.attributes.color) { const C = g.attributes.color, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = C.getX(i); c[i * 3 + 1] = C.getY(i); c[i * 3 + 2] = C.getZ(i); } rec.col = f32(c); }
      const map = mat.map;
      if (map && g.attributes.uv) {
        map.updateMatrix(); uvm.copy(map.matrix); const U = g.attributes.uv, uv = new Float32Array(n * 2);
        for (let i = 0; i < n; i++) { v.set(U.getX(i), U.getY(i), 1).applyMatrix3(uvm); uv[i * 2] = v.x; uv[i * 2 + 1] = v.y; }
        rec.uv = f32(uv); rec.tex = texId(map);
      }
      if (o.isInstancedMesh) {
        const k = o.count, mats = new Float32Array(k * 16);
        for (let i = 0; i < k; i++) { o.getMatrixAt(i, m4); m4.premultiply(o.matrixWorld); mats.set(m4.elements, i * 16); }
        rec.inst = f32(mats); rec.count = k;
        if (o.instanceColor) rec.icol = f32(new Float32Array(o.instanceColor.array.slice(0, k * 3)));
        for (const [an, A] of Object.entries(g.attributes)) if (A.isInstancedBufferAttribute && A.itemSize === 4 && an !== 'color') { rec.rect = f32(new Float32Array(A.array.slice(0, k * 4))); break; }
      }
      rec.color = mat.color ? mat.color.toArray() : [1, 1, 1];
      rec.alpha = !!(mat.alphaTest > 0 || mat.transparent); rec.opacity = mat.opacity ?? 1;
      rec.emissive = mat.isMeshBasicMaterial || (mat.emissive && mat.emissive.getHex() > 0) ? true : false;
      rec.metal = mat.metalness || 0; rec.rough = mat.roughness ?? 0.9;
      meshes.push(rec);
    });
    // focus: what the screen centre sees
    const dir = new V3(0, 0, -1).applyQuaternion(cam.quaternion); const tz = 5.0; const dist = (cam.position.z - tz) / Math.max(0.05, -dir.z);
    const hit = { distance: dist, point: cam.position.clone().addScaledVector(dir, dist) };
    window.__exp = blobs;
    return { meshes, textures, nblobs: blobs.length, cam: { p: cam.position.toArray(), q: cam.quaternion.toArray(), fov: cam.fov, aspect: cam.aspect }, focus: hit ? hit.distance : 30, focusPoint: hit ? hit.point.toArray() : null };
  });
  // pull blobs in chunks
  const fd = fs.openSync(path.join(OUT, 'scene.bin'), 'w'); const offs = []; let off = 0;
  for (let i = 0; i < meta.nblobs; i++) {
    const b64 = await p.evaluate((i) => { const a = window.__exp[i]; const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let k = 0; k < u.length; k += 0x8000) s += String.fromCharCode.apply(null, u.subarray(k, k + 0x8000)); return btoa(s); }, i);
    const buf = Buffer.from(b64, 'base64'); fs.writeSync(fd, buf); offs.push([off, buf.length / 4]); off += buf.length;
  }
  fs.closeSync(fd);
  meta.textures.forEach((t, i) => { fs.writeFileSync(path.join(OUT, `tex${i}.png`), Buffer.from(t.png.split(',')[1], 'base64')); delete t.png; });
  meta.blobs = offs; meta.render = [W, H];
  fs.writeFileSync(path.join(OUT, 'scene.json'), JSON.stringify(meta));
  console.log('meshes', meta.meshes.length, 'textures', meta.textures.length, 'MB', (off / 1e6).toFixed(1), 'cam', meta.cam.p.map((x) => x.toFixed(1)), 'focus', meta.focus.toFixed(1));
  await b.close();
})();
