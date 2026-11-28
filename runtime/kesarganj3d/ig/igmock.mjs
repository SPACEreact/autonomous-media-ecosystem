// Instagram look mockups for the four Kesarganj channels.
// 1) opens roam in headless Chromium and takes in-world stills (camera, hour) for each channel
// 2) composes, per channel, a 1080x1920 profile grid (3:4 covers) and a 1080x1920 reel frame
// Usage: node runtime/kesarganj3d/ig/igmock.mjs [OUT_DIR] [--skip-stills] [--only R1,K3]
// Output is rendered media: keep it under out/ (gitignored). Copy is sample copy only.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { CHANNELS, SHOTS } from './looks.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '../../..');
const OUT = path.resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : path.join(ROOT, 'out/ig_mockups'));
const SKIP = process.argv.includes('--skip-stills');
const ONLY = (() => { const i = process.argv.indexOf('--only'); return i >= 0 ? process.argv[i + 1].split(',') : null; })();   // e.g. --only R1,K3
fs.mkdirSync(path.join(OUT, 'stills'), { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(p).pipe(res);
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const port = server.address().port, base = `http://127.0.0.1:${port}`;

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const b = path.join(os.homedir(), 'AppData/Local/ms-playwright');
  for (const d of fs.existsSync(b) ? fs.readdirSync(b).sort().reverse() : []) for (const sub of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome']) {
    const c = path.join(b, d, sub); if (d.startsWith('chromium-') && fs.existsSync(c)) return c;
  }
  throw new Error('No Chromium found; set CHROME');
}
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'kg-ig-'));
const dbg = 9800 + Math.floor(Math.random() * 150);
const chrome = spawn(findChrome(), ['--headless=new', `--remote-debugging-port=${dbg}`, `--user-data-dir=${profile}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--window-size=1080,1920', 'about:blank'], { stdio: 'ignore' });
let targets; for (let i = 0; i < 80 && !targets; i++) { try { targets = await (await fetch(`http://127.0.0.1:${dbg}/json/list`)).json(); } catch { await new Promise((r) => setTimeout(r, 250)); } }
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map();
ws.addEventListener('message', (m) => { const msg = JSON.parse(m.data); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } if (msg.method === 'Runtime.exceptionThrown') console.error('page error:', msg.params.exceptionDetails.exception?.description?.slice(0, 300)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval failed'); return r.result?.result?.value; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false });
const shoot = async (file) => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(r.result.data, 'base64')); };

// ---------- 1) stills from the live town ----------
if (!SKIP) {
  await send('Page.navigate', { url: `${base}/runtime/kesarganj3d/roam.html?q=crisp&t=8` });
  for (let i = 0; i < 600; i++) { if (await evaluate('!!(window.roam && window.roam.routines)').catch(() => false)) break; await sleep(500); }
  await evaluate(`document.body.classList.add('photo'); document.getElementById('help')?.classList.remove('show'); true`);
  await sleep(1500);
  for (const s of SHOTS.filter((x) => !ONLY || ONLY.includes(x.id))) {
    await evaluate(`(() => { const r = window.roam, [cx, cy, cz] = ${JSON.stringify(s.cam)}, [lx, ly, lz] = ${JSON.stringify(s.look)};
      r.hours = ${s.h}; r.me.fly = true; r.me.p.set(cx, cy - 1.58, cz);
      const dx = lx - cx, dy = ly - cy, dz = lz - cz; r.me.yaw = Math.atan2(-dx, -dz); r.me.pitch = Math.atan2(dy, Math.hypot(dx, dz));
      ${s.fov ? `r.settings.fov = ${s.fov};` : 'r.settings.fov = 62;'} return true; })()`);
    await sleep(s.wait || 2600);
    await shoot(path.join(OUT, 'stills', `${s.id}.png`));
    console.log('still', s.id);
  }
}

// ---------- 2) compose ----------
for (const ch of CHANNELS) {
  for (const kind of ['profile', 'reel']) {
    const html = path.join(OUT, `_${ch.key}_${kind}.html`);
    fs.writeFileSync(html, ch[kind]());
    await send('Page.navigate', { url: `${base}/${path.relative(ROOT, html).split(path.sep).join('/')}` });
    await sleep(900);
    await evaluate('document.fonts.ready.then(() => true)');
    await shoot(path.join(OUT, `${ch.key}_${kind}.png`));
    fs.unlinkSync(html);
    console.log('mockup', ch.key, kind);
  }
}
ws.close(); chrome.kill(); server.close();
try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* chrome still holds it */ }
