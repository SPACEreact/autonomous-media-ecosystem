const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('http://localhost:8833/tree.html'); await p.waitForFunction(() => window.ready, null, { timeout: 60000 });
  for (const [preset, seed, name] of [['Oak Medium', 11, 'oak_m'], ['Ash Medium', 23, 'ash_m'], ['Bush 1', 5, 'bush_1'], ['Oak Small', 4, 'oak_s']]) {
    try { const r = await p.evaluate(([a, s]) => window.make(a, s), [preset, seed]); fs.writeFileSync(`${process.argv[2]}/${name}.glb`, Buffer.from(r.b64, 'base64')); console.log(name, r.tris, r.size.map((v) => v.toFixed(1)), (r.b64.length * 0.75 / 1024).toFixed(0) + 'KB'); }
    catch (e) { console.log(name, 'fail', e.message.slice(0, 200)); }
  }
  await b.close();
})();
