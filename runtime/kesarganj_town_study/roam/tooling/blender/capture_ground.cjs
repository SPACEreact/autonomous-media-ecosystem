// Top-down capture of the painted ground (everything else hidden) + the exact camera matrices.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const OUT = process.argv[2], CX = +process.argv[3], CY = +process.argv[4], SPAN = +process.argv[5], RES = +(process.argv[6] || 2048);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: RES, height: RES } });
  await p.goto('http://localhost:8822/index.html?deterministic=1&drs=0&camera=explore&dream=0', { timeout: 180000 });
  await p.waitForFunction(() => window.__kesarganjFilm?.scene && window.__kesarganjPaths, null, { timeout: 240000 });
  for (let i = 0; i < 30; i++) await p.evaluate(() => window.__kesarganjCycle.step(1 / 24));
  const H = 400, fov = 2 * Math.atan(SPAN / 2 / H) * 180 / Math.PI;
  const mats = await p.evaluate(([cx, cy, H, fov]) => {
    document.body.classList.add('filming');
    for (const el of document.querySelectorAll('body > *:not(canvas)')) if (!el.querySelector('canvas')) el.style.visibility = 'hidden';
    window.__kesarganjCycle.setTime?.(12.5);
    const sc = window.__kesarganjFilm.scene;
    sc.traverse((o) => { if ((o.isMesh || o.isPoints || o.isSprite || o.isLine) && !/^paper-static-(ground|road|ridge|river)|wheat-field-furrows/.test(o.name || '')) { o.userData.__hid = o.visible; o.visible = false; } });
    let best = null;
    for (const yaw of [Math.PI / 2]) window.__kesarganjCycle.setCameraOverride({ pose: [cx, cy, H], yaw, tilt: -Math.PI / 2 + 1e-4, fov });
    for (let i = 0; i < 4; i++) window.__kesarganjCycle.step(1 / 24);
    const cam = window.__kesarganjFilm.camera; cam.updateMatrixWorld(true);
    return { proj: cam.projectionMatrix.elements.slice(), view: cam.matrixWorldInverse.elements.slice(), pos: cam.position.toArray(), fov: cam.fov };
  }, [CX, CY, H, fov]);
  await p.screenshot({ path: path.join(OUT, 'ground_albedo.png') });
  fs.writeFileSync(path.join(OUT, 'ground_cam.json'), JSON.stringify(mats));
  console.log('captured', mats.pos.map((v) => v.toFixed(1)), 'fov', mats.fov.toFixed(2));
  await b.close();
})();
