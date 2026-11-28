// Tiny static server for roam mode: serves the repo root so /runtime and /out
// paths resolve. Usage: node runtime/kesarganj3d/tools/serve.mjs [port]
// then open http://127.0.0.1:PORT/runtime/kesarganj3d/roam.html
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

// optional second argument: another root, e.g. out/pages to test the GitHub Pages bundle
const ROOT = process.argv[3] ? path.resolve(process.argv[3]) : path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '../../..');
const port = Number(process.argv[2] || 8791);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.wav': 'audio/wav' };
http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p).toLowerCase()] || 'application/octet-stream', 'cache-control': /[\\/]out[\\/]assets[\\/]/.test(p) ? 'max-age=3600' : 'no-cache' });
  fs.createReadStream(p).pipe(res);
}).listen(port, '127.0.0.1', 511, () => console.log(`Kesarganj roam: http://127.0.0.1:${port}/runtime/kesarganj3d/roam.html`));
