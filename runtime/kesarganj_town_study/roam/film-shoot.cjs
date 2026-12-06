#!/usr/bin/env node
// Offline film renderer for Kesarganj shot scripts (film-director.mjs).
//
// Renders every frame deterministically (fixed timestep, no dropped frames), with sub-frame
// motion blur, at any resolution, then encodes H.264 and mixes the score/ambience with
// footsteps and tool impacts placed from the film's own event log.
//
//   node film-shoot.cjs --url http://localhost:8822/index.html --film farmer-returns \
//        --out farmer.mp4 --w 1920 --h 1080 --fps 60 --samples 3
//
// --url      page that serves the packed Kesarganj build (local server or the live Pages site)
// --audio    base URL or folder for audio/*.mp3 (default: <url dir>/audio)
// --from/--to  seconds (default: whole film)    --gpu  use the machine's GPU instead of SwiftShader
// --scene    a scene file (Write-scene text or Script JSON) to compile and shoot instead of --film
// --passes   depth,normal,mask: also writes <out>.<pass>.mp4, frame-aligned (for vace_restyle.py)
// --voices   folder of <line id>.wav (voice_lines.py); every voice cue in the film must have one
// Needs: playwright (Chromium) and ffmpeg on PATH.
const { chromium } = require('playwright');
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const flag = (k) => process.argv.includes('--' + k);
const URL_ = arg('url', 'http://localhost:8822/index.html');
const FILM = arg('film', 'farmer-returns');
const OUT = path.resolve(arg('out', `${FILM}.mp4`));
const W = +arg('w', 1920), H = +arg('h', 1080), FPS = +arg('fps', 60), SAMPLES = +arg('samples', 3);
const AUDIO = arg('audio', new URL('audio/', URL_).href);
const CRF = arg('crf', '16');
const SCENE = arg('scene');
const PASSES = (arg('passes', '') || '').split(',').map((x) => x.trim()).filter(Boolean);
const VOICES = arg('voices');
for (const p of PASSES) if (!['depth', 'normal', 'mask'].includes(p)) { console.error('unknown pass ' + p); process.exit(2); }

function run(cmd, args) { const r = spawnSync(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'] }); if (r.status !== 0) throw new Error(`${cmd} failed (${r.status})`); }
async function fetchTo(src, dst) {
  if (/^https?:/.test(src)) { const r = await fetch(src); if (!r.ok) throw new Error(`${src}: ${r.status}`); fs.writeFileSync(dst, Buffer.from(await r.arrayBuffer())); }
  else fs.copyFileSync(src, dst);
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kg-film-'));
  const gpuArgs = flag('gpu') ? ['--use-gl=angle', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await chromium.launch({ args: gpuArgs });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const sep = URL_.includes('?') ? '&' : '?';
  const b64url = (t) => Buffer.from(t, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const q = SCENE ? `scene=${b64url(fs.readFileSync(SCENE, 'utf8'))}` : `film=${encodeURIComponent(FILM)}`;
  await page.goto(`${URL_}${sep}${q}&deterministic=1&drs=0`, { timeout: 180000 });
  await page.waitForFunction(() => window.__kesarganjFilm && window.__kesarganjCycle, null, { timeout: 180000 });
  for (let i = 0; i < 600; i++) {
    if (await page.evaluate(() => { window.__kesarganjCycle.step(1 / 24); return window.__kesarganjFilm.active; })) break;
    await page.waitForTimeout(100);
  }
  if (!(await page.evaluate(() => window.__kesarganjFilm.active))) throw new Error('film did not start: ' + errors.join(' | '));
  // shots cut on action, so the length is known only when the film reports done
  const from = +arg('from', 0), to = arg('to') !== undefined ? +arg('to') : Infinity;
  const f0 = Math.round(from * FPS), fMax = Number.isFinite(to) ? Math.round(to * FPS) : 60 * 60 * FPS;
  console.log(`${FILM}: from ${from}s at ${W}x${H}, ${SAMPLES} sub-frames`);

  const video = path.join(tmp, 'video.mp4');
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', CRF, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', video], { stdio: ['pipe', 'inherit', 'inherit'] });
  const passFF = {};
  for (const p of PASSES) passFF[p] = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', p === 'mask' ? '0' : CRF, '-pix_fmt', p === 'mask' ? 'yuv444p' : 'yuv420p', OUT.replace(/\.mp4$/, '') + `.${p}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
  // pre-roll to the start frame without writing
  if (f0 > 0) await page.evaluate(([a, fps]) => { for (let i = 0; i < a; i++) window.__kesarganjFilm.renderFrame(i, fps, 1); }, [f0, FPS]);
  const t0 = Date.now();
  let f1 = f0;
  for (let f = f0; f < fMax; f++) {
    const [url, done, t] = await page.evaluate(([f, fps, s]) => { const u = window.__kesarganjFilm.renderFrame(f, fps, s); return [u, window.__kesarganjFilm.done, window.__kesarganjFilm.t]; }, [f, FPS, SAMPLES]);
    const buf = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    for (const p of PASSES) {
      const pu = await page.evaluate((k) => window.__kesarganjPasses.capture(k), p);
      const pb = Buffer.from(pu.slice(pu.indexOf(',') + 1), 'base64');
      if (!passFF[p].stdin.write(pb)) await new Promise((r) => passFF[p].stdin.once('drain', r));
    }
    f1 = f + 1;
    if ((f - f0) % FPS === 0) { const el = (Date.now() - t0) / 1000, per = el / (f - f0 + 1); console.log(`frame ${f}  t=${t.toFixed(1)}s  ${per.toFixed(2)} s/frame`); }
    if (done) break;
  }
  const to_ = f1 / FPS;
  ff.stdin.end(); await new Promise((r) => ff.on('close', r));
  for (const p of PASSES) { passFF[p].stdin.end(); await new Promise((r) => passFF[p].on('close', r)); }
  const events = await page.evaluate(() => window.__kesarganjFilm.events);
  const title = await page.evaluate((n) => window.__kesarganjFilm.script?.title || window.__kesarganjFilm.scripts[n]?.title || n, FILM);
  const cues = await page.evaluate(() => (window.__kesarganjFilm.script && window.__kesarganjFilm.script.voice) || []);
  if (SCENE) fs.writeFileSync(OUT.replace(/\.mp4$/, '') + '.script.json', JSON.stringify(await page.evaluate(() => window.__kesarganjFilm.script), null, 1));
  await browser.close();
  fs.writeFileSync(OUT.replace(/\.mp4$/, '') + '.events.json', JSON.stringify(events, null, 1));

  // ---- sound: ambience bed + footsteps + impacts at their real times ----
  const need = { amb: 'village_ambience.mp3', birds: 'forest_birds_wind.mp3', step: 'footstep_dirt.mp3' };
  const files = {};
  for (const [k, f] of Object.entries(need)) { const dst = path.join(tmp, f); await fetchTo(/^https?:/.test(AUDIO) ? AUDIO + f : path.join(AUDIO, f), dst); files[k] = dst; }
  const len = (f1 - f0) / FPS;
  const steps = events.filter((e) => e.type === 'step' && e.t >= from && e.t < to_).map((e) => e.t - from);
  const hits = events.filter((e) => e.type === 'impact' && e.t >= from && e.t < to_).map((e) => e.t - from);
  const inputs = ['-i', video, '-stream_loop', '-1', '-i', files.amb, '-stream_loop', '-1', '-i', files.birds, '-i', files.step];
  // voice lines at their cues; a cue without its recording stops the shoot (no silent stand-ins)
  const voiceIn = [];
  if (VOICES) {
    const missing = [];
    for (const [t, id] of cues) {
      if (t < from || t >= to_) continue;
      const f = ['wav', 'mp3', 'ogg', 'flac'].map((e) => path.join(VOICES, `${id}.${e}`)).find((x) => fs.existsSync(x));
      if (!f) missing.push(id); else voiceIn.push([t - from, f]);
    }
    if (missing.length) throw new Error('no recording for voice lines: ' + missing.join(', '));
  } else if (cues.length) console.log(`note: ${cues.length} voice cues and no --voices folder; video has ambience only`);
  for (const [, f] of voiceIn) inputs.push('-i', f);
  let fc = `[1:a]atrim=0:${len},volume=0.55,afade=t=in:d=1.5,afade=t=out:st=${Math.max(0, len - 2)}:d=2[a1];` +
           `[2:a]atrim=0:${len},volume=0.45[a2];`;
  const sfx = [...steps.map((t) => [t, 0.55, 1.0]), ...hits.map((t) => [t, 1.0, 0.82])];
  const mixIn = ['[a1]', '[a2]'];
  if (sfx.length) {
    fc += `[3:a]asplit=${sfx.length}${sfx.map((_, i) => `[s${i}]`).join('')};`;
    sfx.forEach(([t, vol, pitch], i) => {
      fc += `[s${i}]asetrate=44100*${pitch},aresample=44100,volume=${vol},adelay=${Math.round(t * 1000)}|${Math.round(t * 1000)}[d${i}];`;
      mixIn.push(`[d${i}]`);
    });
  }
  voiceIn.forEach(([t], i) => { const ms = Math.round(t * 1000); fc += `[${4 + i}:a]aresample=44100,volume=1.0,adelay=${ms}|${ms}[v${i}];`; mixIn.push(`[v${i}]`); });
  fc += `${mixIn.join('')}amix=inputs=${mixIn.length}:normalize=0,alimiter=limit=0.9[aout]`;
  run('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', fc, '-map', '0:v', '-map', '[aout]',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-metadata', `title=Kesarganj | ${title}`, OUT]);
  console.log(`wrote ${OUT}  (${steps.length} footsteps, ${hits.length} impacts, ${voiceIn.length} voice lines${PASSES.length ? ', passes ' + PASSES.join('/') : ''})` + (errors.length ? `\npage errors: ${errors.join(' | ')}` : ''));
  fs.rmSync(tmp, { recursive: true, force: true });
})().catch((e) => { console.error(e); process.exit(1); });
