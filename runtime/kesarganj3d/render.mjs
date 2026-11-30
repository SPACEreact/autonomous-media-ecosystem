// Headless shot renderer: serves the repo, opens the stage in local Chromium
// over the DevTools protocol (no npm deps), pulls each frame, encodes with FFmpeg.
// Usage: node runtime/kesarganj3d/render.mjs SHOT.json OUT_DIR [--frames N] [--still i | --samples a,b | --from a --until b]
// Set CHROME to a Chrome/Chromium binary, otherwise the Playwright cache is searched.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '../..');
const [shotArg, outArg, ...rest] = process.argv.slice(2);
if (!shotArg || !outArg) { console.error('usage: render.mjs SHOT.json OUT_DIR [--frames N] [--still i | --samples a,b | --from a --until b]'); process.exit(2); }
const opt = (k) => { const i = rest.indexOf(k); return i >= 0 ? Number(rest[i + 1]) : undefined; };
const outDir = path.resolve(outArg); fs.mkdirSync(outDir, { recursive: true });
const shotUrl = '/' + path.relative(ROOT, path.resolve(shotArg)).split(path.sep).join('/');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const port = server.address().port;

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const base = path.join(os.homedir(), 'AppData/Local/ms-playwright');
  for (const d of fs.existsSync(base) ? fs.readdirSync(base).sort().reverse() : []) {
    for (const sub of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome']) {
      const c = path.join(base, d, sub); if (d.startsWith('chromium-') && fs.existsSync(c)) return c;
    }
  }
  throw new Error('No Chromium found; set CHROME');
}
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'kesarganj-'));
const dbg = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(findChrome(), ['--headless=new', `--remote-debugging-port=${dbg}`, `--user-data-dir=${profile}`,
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-first-run', '--window-size=1080,1920',
  ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore' });   // root in containers needs no-sandbox

let targets;
for (let i = 0; i < 80 && !targets; i++) {
  try { targets = await (await fetch(`http://127.0.0.1:${dbg}/json/list`)).json(); } catch { await new Promise((r) => setTimeout(r, 250)); }
}
const page = targets.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map();
ws.addEventListener('message', (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  if (msg.method === 'Runtime.exceptionThrown') console.error('page error:', msg.params.exceptionDetails.exception?.description);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') console.error('console:', msg.params.args.map((a) => a.value ?? a.description).join(' '));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval failed');
  return r.result?.result?.value;
};

let code = 0;
try {
  await send('Runtime.enable');
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/runtime/kesarganj3d/index.html?shot=${encodeURIComponent(shotUrl)}` });
  for (let i = 0; i < 240 && !(await evaluate('window.stageReady === true')); i++) await new Promise((r) => setTimeout(r, 250));
  if (!(await evaluate('window.stageReady === true'))) throw new Error('stage did not load');
  if(rest.includes('--check-blocking')) {
    const findings=await evaluate('window.checkShotBlocking()');
    console.log(JSON.stringify({ blocking:findings }));
    if(findings.length) throw new Error('Actor paths intersect set geometry');
  }
  const info = await evaluate('window.shotInfo');
  const still = opt('--still');
  const rangeStart = opt('--from');
  const rangeEnd = opt('--until');
  const samples = rest.includes('--samples')
    ? rest[rest.indexOf('--samples') + 1].split(',').map(Number)
    : rangeStart !== undefined && rangeEnd !== undefined
      ? Array.from({ length: rangeEnd - rangeStart }, (_, i) => rangeStart + i)
      : null;
  const frames = samples || (still !== undefined ? [still] : [...Array(opt('--frames') ?? info.frames).keys()]);
  for (const f of frames) {
    const url = await evaluate(`window.renderFrame(${f})`);
    fs.writeFileSync(path.join(outDir, `f${String(f).padStart(4, '0')}.png`), Buffer.from(url.split(',')[1], 'base64'));
    if (f % 24 === 0) process.stdout.write(`frame ${f}/${frames.length}\n`);
  }
  if (still === undefined && !samples) {
    const mp4 = path.join(outDir, `${info.name}.mp4`);
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(info.fps), '-i', path.join(outDir, 'f%04d.png'),
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', mp4], { stdio: 'inherit' });
    if (r.status !== 0) throw new Error('ffmpeg failed');
    console.log(JSON.stringify({ shot: info.name, frames: frames.length, mp4 }));
  } else if (!samples) console.log(JSON.stringify({ shot: info.name, still: path.join(outDir, `f${String(still).padStart(4, '0')}.png`) }));
} catch (e) { console.error(e.message); code = 1; }
ws.close(); chrome.kill(); server.close();
try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
process.exit(code);
