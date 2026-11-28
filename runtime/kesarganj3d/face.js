// Painted face layer for voxel puppets: the carve gives a 2x1 voxel eye and a lip
// line, which read as a mask up close. This lays a finely painted, transparent
// feature decal just proud of the carved face (eye whites, lash lines, brows,
// nose shade, lips, a little blush) plus irises that follow whoever is looking,
// with small saccades. It sits under the blink lids and the viseme mouth, so both
// keep working. Everything is drawn once on a small canvas per character.
import * as THREE from 'three';

const PX = 16;                                       // canvas pixels per voxel

function rgb(c, k = 1) { return `rgb(${Math.round(c[0] * k)},${Math.round(c[1] * k)},${Math.round(c[2] * k)})`; }

export function attachFace(pup) {
  const doc = pup.doc, F = doc?.face, head = pup.parts?.head;
  if (!F || !head) return null;
  const s = doc.voxel_m, H0 = doc.joints.head.at;
  const pal = doc.palette, skin = pal[F.skin], lip = pal[F.lip], ink = pal[F.eye];
  const [e0, e1] = F.eyes, ew = F.eye_w, ey = e0[1], [mx, my, mz] = F.mouth, mw = F.mouth_w;
  // voxel-space box the decal covers
  const x0 = Math.min(e0[0], mx) - 1.6, x1 = Math.max(e1[0] + ew, mx + mw) + 1.6;
  const bands = [
    { y0: ey - 1.4, y1: ey + 3.0, z: Math.max(e0[2], e1[2]) },          // brows and eyes
    { y0: my - 1.3, y1: ey - 1.4, z: mz },                              // nose, lips, chin top
  ];
  const mat = new THREE.MeshToonMaterial({ transparent: true, depthWrite: false, gradientMap: pup.mat.gradientMap, polygonOffset: true, polygonOffsetFactor: -2 });
  const group = new THREE.Group(); head.add(group);
  const toLocal = (x, y, z) => new THREE.Vector3((x - H0[0]) * s, (y - H0[1]) * s, (z - H0[2]) * s);

  for (const b of bands) {
    const W = Math.round((x1 - x0) * PX), Hh = Math.round((b.y1 - b.y0) * PX);
    if (Hh <= 2) continue;
    const c = document.createElement('canvas'); c.width = W; c.height = Hh;
    const g = c.getContext('2d');
    // voxel coords to canvas (y up in voxels, down on canvas)
    const X = (x) => (x - x0) * PX, Y = (y) => (b.y1 - y) * PX;
    if (b === bands[0]) {
      for (const [ex, eyy] of [e0, e1]) {
        const cx = X(ex + ew / 2), cy = Y(eyy + 0.5), rx = ew / 2 * PX * 1.02, ry = 0.5 * PX;
        // white of the eye, warm and a touch shaded under the lid
        const wg = g.createLinearGradient(0, cy - ry, 0, cy + ry); wg.addColorStop(0, '#cbbcaa'); wg.addColorStop(0.45, '#efe6d8'); wg.addColorStop(1, '#e2d6c4');
        g.fillStyle = wg; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill();
        // upper lash line, thicker at the outer corner
        const outer = ex === e0[0] ? -1 : 1;
        g.strokeStyle = rgb(ink, 0.55); g.lineCap = 'round';
        g.lineWidth = PX * 0.2; g.beginPath(); g.ellipse(cx, cy + ry * 0.15, rx * 1.02, ry * 1.1, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
        g.lineWidth = PX * 0.14; g.beginPath(); g.moveTo(cx + outer * rx * 0.85, cy - ry * 0.55); g.lineTo(cx + outer * rx * 1.25, cy - ry * 0.85); g.stroke();
        // lid crease and soft lower lid
        g.strokeStyle = rgb(skin, 0.72); g.lineWidth = PX * 0.08;
        g.beginPath(); g.ellipse(cx, cy - ry * 0.2, rx * 1.05, ry * 1.6, 0, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
        g.strokeStyle = rgb(skin, 0.8); g.lineWidth = PX * 0.07;
        g.beginPath(); g.ellipse(cx, cy - ry * 0.1, rx * 0.95, ry * 1.05, 0, Math.PI * 0.15, Math.PI * 0.85); g.stroke();
        // brow: tapered stroke following the eye
        g.strokeStyle = rgb(ink, 0.45); g.lineWidth = PX * 0.34;
        g.beginPath(); g.moveTo(cx - outer * rx * 1.05, Y(eyy + 1.75)); g.quadraticCurveTo(cx, Y(eyy + 2.15), cx + outer * rx * 1.25, Y(eyy + 1.6)); g.stroke();
        g.lineWidth = PX * 0.18; g.beginPath(); g.moveTo(cx + outer * rx * 0.6, Y(eyy + 1.95)); g.lineTo(cx + outer * rx * 1.35, Y(eyy + 1.45)); g.stroke();
      }
      // a faint shade either side of the nose bridge
      const nx = X((e0[0] + ew + e1[0]) / 2);
      const sh = g.createLinearGradient(nx - PX, 0, nx + PX, 0); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(0.5, rgb(skin, 0.0).replace('rgb', 'rgba').replace(')', ',0)')); sh.addColorStop(1, 'rgba(60,30,20,0.12)');
      g.fillStyle = sh; g.fillRect(nx - PX, Y(ey + 0.6), PX * 2, PX * 1.6);
    } else {
      const nx = X((e0[0] + ew + e1[0]) / 2), ny = Y(my + 1.5);
      // nose: side shadow, tip highlight, nostrils
      const ng = g.createRadialGradient(nx + PX * 0.35, ny, 1, nx + PX * 0.35, ny, PX * 1.1); ng.addColorStop(0, 'rgba(70,35,22,0.22)'); ng.addColorStop(1, 'rgba(70,35,22,0)');
      g.fillStyle = ng; g.fillRect(nx - PX * 1.5, ny - PX * 1.6, PX * 3, PX * 2.4);
      g.fillStyle = 'rgba(255,235,215,0.18)'; g.beginPath(); g.ellipse(nx - PX * 0.1, ny - PX * 0.25, PX * 0.35, PX * 0.22, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = rgb(skin, 0.45); for (const o of [-0.38, 0.38]) { g.beginPath(); g.ellipse(nx + o * PX, ny + PX * 0.25, PX * 0.16, PX * 0.09, 0, 0, Math.PI * 2); g.fill(); }
      // lips: darker upper lip with a cupid's bow, fuller lower lip with a sheen
      const lx0 = X(mx) - PX * 0.15, lx1 = X(mx + mw) + PX * 0.15, lm = (lx0 + lx1) / 2, ly = Y(my + 0.55);
      g.fillStyle = rgb(lip, 0.82);
      g.beginPath(); g.moveTo(lx0, ly); g.quadraticCurveTo(lm - PX * 0.5, ly - PX * 0.45, lm, ly - PX * 0.28); g.quadraticCurveTo(lm + PX * 0.5, ly - PX * 0.45, lx1, ly); g.closePath(); g.fill();
      g.fillStyle = rgb(lip, 1.0);
      g.beginPath(); g.moveTo(lx0 + PX * 0.1, ly); g.quadraticCurveTo(lm, ly + PX * 0.7, lx1 - PX * 0.1, ly); g.closePath(); g.fill();
      g.strokeStyle = rgb(lip, 0.5); g.lineWidth = PX * 0.1; g.beginPath(); g.moveTo(lx0, ly); g.quadraticCurveTo(lm, ly + PX * 0.08, lx1, ly); g.stroke();
      g.fillStyle = 'rgba(255,240,230,0.22)'; g.beginPath(); g.ellipse(lm, ly + PX * 0.3, PX * 0.45, PX * 0.1, 0, 0, Math.PI * 2); g.fill();
      // blush on the cheeks
      for (const ex of [e0[0] - 0.2, e1[0] + ew + 0.2]) {
        const bg = g.createRadialGradient(X(ex), Y(my + 2.4), 1, X(ex), Y(my + 2.4), PX * 1.3); bg.addColorStop(0, 'rgba(200,80,70,0.12)'); bg.addColorStop(1, 'rgba(200,80,70,0)');
        g.fillStyle = bg; g.fillRect(X(ex) - PX * 1.4, Y(my + 2.4) - PX * 1.4, PX * 2.8, PX * 2.8);
      }
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry((x1 - x0) * s, (b.y1 - b.y0) * s), mat.clone()); m.material.map = tex;
    m.position.copy(toLocal((x0 + x1) / 2, (b.y0 + b.y1) / 2, b.z + 0.06)); m.renderOrder = 2;
    group.add(m);
  }
  // irises: brown discs with a pupil and a catch light
  const ic = document.createElement('canvas'); ic.width = ic.height = 32; const ig = ic.getContext('2d');
  const rg = ig.createRadialGradient(16, 16, 2, 16, 16, 15); rg.addColorStop(0, '#120a06'); rg.addColorStop(0.35, '#2a160c'); rg.addColorStop(0.8, '#5a3420'); rg.addColorStop(1, '#2a160c');
  ig.fillStyle = rg; ig.beginPath(); ig.arc(16, 16, 15, 0, Math.PI * 2); ig.fill();
  ig.fillStyle = 'rgba(255,250,240,0.95)'; ig.beginPath(); ig.arc(11, 11, 3.2, 0, Math.PI * 2); ig.fill();
  const itex = new THREE.CanvasTexture(ic); itex.colorSpace = THREE.SRGBColorSpace;
  const imat = new THREE.MeshToonMaterial({ map: itex, transparent: true, depthWrite: false, gradientMap: pup.mat.gradientMap, polygonOffset: true, polygonOffsetFactor: -3 });
  const irises = [e0, e1].map(([ex, eyy, ez]) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.43 * s, 14), imat); m.renderOrder = 3;
    m.userData.c = toLocal(ex + ew / 2, eyy + 0.5, Math.max(e0[2], e1[2]) + 0.08); m.position.copy(m.userData.c); group.add(m); return m;
  });
  const mats = group.children.map((m) => m.material);
  const L = new THREE.Vector3();
  let sacc = 0, sx = 0, sy = 0;
  return {
    group,
    update(t, camera) {
      const far = camera.position.distanceTo(pup.root.position) > 14;
      group.visible = !far; if (far) return;
      for (const m of mats) m.color.copy(pup.tint);
      // where is the viewer, in the head's frame?
      head.updateWorldMatrix(true, false);
      L.copy(camera.position); head.worldToLocal(L);
      const d = L.length() || 1;
      let gx = L.z > 0 ? THREE.MathUtils.clamp(L.x / d * 2.2, -1, 1) : 0, gy = L.z > 0 ? THREE.MathUtils.clamp((L.y - 0.05) / d * 2.2, -1, 1) : 0;
      if (t > sacc) { sacc = t + 0.6 + Math.random() * 1.8; sx = (Math.random() - 0.5) * 0.5; sy = (Math.random() - 0.5) * 0.3; }
      for (const m of irises) m.position.set(m.userData.c.x + (gx * 0.34 + sx * 0.25) * s, m.userData.c.y + (gy * 0.1 + sy * 0.06) * s, m.userData.c.z);
    },
  };
}
