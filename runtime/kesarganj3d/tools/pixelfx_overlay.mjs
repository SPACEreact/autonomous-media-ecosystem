// Render a pixelfx effect (runtime/motion_kit/vendor/pixelfx) to an alpha video for compositing over
// Kesarganj shots: transparent background, the effect's own glow kept as light, nearest-neighbour upscale.
// Usage: node pixelfx_overlay.mjs CATEGORY/EFFECT SECONDS OUT.mov [--size 320x180] [--at X,Y] [--scale 6]
//        [--opts JSON] [--fps 24]
// The weather effects are 320x180 (1/6 of 1080p), so --scale 6 fills a 1920x1080 frame pixel-true.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const PFX = path.resolve(HERE, '../../motion_kit/vendor/pixelfx/src');
const [id, secs, out, ...rest] = process.argv.slice(2);
const opt = (k, d) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : d; };
const fps = Number(opt('--fps', 24)), scale = Number(opt('--scale', 6));
const { createFrame, clearFrame, createFx, composite } = await import(pathToFileURL(path.join(PFX, 'core/index.js')).href);
const mod = await import(pathToFileURL(path.join(PFX, 'fx', `${id}.js`)).href);
const [W, H] = (opt('--size', (mod.meta.size || [320, 180]).join('x'))).split('x').map(Number);
const org = mod.meta.origin || [W / 2, H / 2];
const [ax, ay] = (opt('--at', `${org[0]},${org[1]}`)).split(',').map(Number);
const fx = createFx(mod, { x: 0, y: 0, ...JSON.parse(opt('--opts', '{}')) });
const frame = createFrame(W, H, -ax, -ay);
const rgba = new Uint8ClampedArray(W * H * 4);
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(fps), '-i', '-',
  '-vf', `scale=${W * scale}:${H * scale}:flags=neighbor`, '-c:v', 'qtrle', '-pix_fmt', 'argb', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const n = Math.round(Number(secs) * fps);
for (let i = 0; i < n; i++) {
  fx.update(1 / fps);
  clearFrame(frame); fx.draw(frame);
  composite(frame, rgba, null, 1);
  if (!ff.stdin.write(Buffer.from(rgba.buffer))) await new Promise((r) => ff.stdin.once('drain', r));
}
ff.stdin.end();
await new Promise((r) => ff.on('close', r));
console.log(JSON.stringify({ id, frames: n, size: [W * scale, H * scale], out }));
