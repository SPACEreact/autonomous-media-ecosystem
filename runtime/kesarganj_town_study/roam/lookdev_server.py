"""Zero-Blender lightweight lookdev HTTP server for Kesarganj Roam (Yoru Watercolor)."""
from __future__ import annotations

import argparse
import functools
import json
import math
import mimetypes
import re
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROAM_DIR = Path(__file__).resolve().parent
STUDY_DIR = ROAM_DIR.parent
REPO_ROOT = STUDY_DIR.parents[1]
VENDOR_THREE = REPO_ROOT / "loops" / "production_pipeline" / "vendor" / "three.module.min.js"

MATERIAL_NAMES = (
    "lime-plaster",
    "meadow",
    "packed-earth",
    "vine-leaves",
    "bark",
    "canopy",
    "sandstone",
    "roof",
)

MJS_CORE_ORDER = (
    "route.mjs",
    "river-pilot.mjs",
    "foot.mjs",
    "grove-story.mjs",
    "wildlife.mjs",
    "audio-mix.mjs",
    "view.mjs",
    "app.mjs",
)

LOOKDEV_HTML = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Kesarganj — Yoru Watercolor (Lookdev)</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="/live/page.css">
<style>
  header h1,
  header .kicker,
  header #mode {
    width: fit-content;
  }
  #view-bar {
    position: fixed;
    top: max(12px, env(safe-area-inset-top));
    right: calc(clamp(12px, 3vw, 29px) + 124px);
    z-index: 40;
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 3px;
    max-width: min(660px, calc(100vw - 490px));
    padding: 3px 6px;
    border-radius: 999px;
    background: rgba(18, 28, 25, 0.84);
    backdrop-filter: blur(8px);
    border: 1px solid rgba(244, 235, 212, 0.22);
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.32);
    user-select: none;
  }
  body.filming #view-bar,
  body.phone-shot #view-bar,
  #view-bar.hud-hidden,
  body.filming #cycle-bar,
  body.phone-shot #cycle-bar,
  #cycle-bar.hud-hidden {
    display: none !important;
  }
  #cycle-bar {
    position: fixed;
    top: calc(max(12px, env(safe-area-inset-top)) + 38px);
    right: calc(clamp(12px, 3vw, 29px) + 124px);
    z-index: 40;
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 3px;
    max-width: min(660px, calc(100vw - 490px));
    padding: 3px 6px;
    border-radius: 999px;
    background: rgba(18, 28, 25, 0.84);
    backdrop-filter: blur(8px);
    border: 1px solid rgba(244, 235, 212, 0.22);
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.32);
    user-select: none;
  }
  .view-pill {
    background: rgba(255, 255, 255, 0.08);
    color: #f4ebd4;
    border: 1px solid rgba(244, 235, 212, 0.16);
    border-radius: 999px;
    padding: 3px 8px;
    min-height: 24px;
    font: 600 11px/1.2 system-ui, -apple-system, sans-serif;
    cursor: pointer;
    transition: background 0.12s, border-color 0.12s;
  }
  @media (max-width: 900px) {
    #view-bar,
    #cycle-bar {
      max-width: calc(100vw - 160px);
    }
  }
  .view-pill:hover {
    background: rgba(255, 217, 138, 0.18);
  }
  .view-pill.active {
    background: #d98236;
    color: #151c19;
    border-color: #ffd98a;
  }
  #audio-toggle {
    position: fixed;
    z-index: 38;
    right: clamp(12px, 3vw, 29px);
    top: calc(max(12px, env(safe-area-inset-top)) + 134px);
    min-height: 34px;
    padding: 6px 10px;
    font-size: 12px;
    border-radius: 7px;
    background: rgba(18, 28, 25, 0.85);
    backdrop-filter: blur(8px);
    color: #f4ebd4;
    border: 1px solid rgba(244, 235, 212, 0.24);
  }
  body.filming #audio-toggle,
  body.phone-shot #audio-toggle {
    visibility: hidden;
  }
</style>
</head>
<body>
<canvas id="view" aria-label="Kesarganj town"></canvas>
<canvas id="compass" width="224" height="160" aria-label="Nearby routes and compass" hidden></canvas>
<header>
  <div class="kicker" id="kicker">Paper + Watercolor · Turnoff Slice</div>
  <h1>Kesarganj</h1>
  <p id="mode">Loading lightweight geometry…</p>
</header>
<div id="phone-glitch" aria-hidden="true" hidden></div>
<button id="camera" type="button" aria-pressed="false">Camera</button>
<button id="audio-toggle" type="button" aria-pressed="true" title="Toggle ambient audio">🔊 Sound</button>
<nav id="view-bar" aria-label="Views"></nav>
<nav id="cycle-bar" aria-label="Time of day and fog"></nav>
<footer>
  <div id="location">Town turnoff</div>
  <div id="status" role="status">Loading…</div>
  <div id="menu"></div>
  <div id="movement" aria-label="Walking controls"></div>
  <div id="help">Choose a route or walk with WASD. Drag the scene to look.</div>
</footer>

<script type="application/json" id="route-data"></script>
<script type="application/json" id="mesh-index"></script>
<script type="application/json" id="foot-data"></script>

<script type="module">
const VIEWS = [
  { id: 'entry', label: '1 Turnoff', node: 'entry', heading: -Math.PI / 2 - 0.18, tilt: 0.04 },
  { id: 'houses', label: '2 Houses', node: 'houses', heading: -Math.PI / 2 - 0.45, tilt: 0.05 },
  { id: 'ghat', label: '3 Ghat', node: 'ghat', heading: 0.25, tilt: -0.04 },
  { id: 'landing', label: '4 Temple', node: 'landing', heading: 0.24, tilt: 0.16 },
  { id: 'highway', label: '5 Overlook', node: 'highway', heading: -Math.PI / 2 + 0.12, tilt: -0.05 },
  { id: 'interior', label: '6 Interior', node: 'rhea', heading: 0.35, tilt: -0.05, interior: true },
];

const params = new URLSearchParams(location.search);
const activeMode = (params.get('mode') || '').trim().toLowerCase() === 'full' ? 'full' : 'paper';
const kickerEl = document.getElementById('kicker');
if (kickerEl) {
  kickerEl.textContent = activeMode === 'paper'
    ? 'Paper + Watercolor · Turnoff Slice'
    : 'Yoru Watercolor · Felt · SSS';
}
const viewBar = document.getElementById('view-bar');
const cycleBar = document.getElementById('cycle-bar');
if (params.get('hud') === '0') {
  viewBar.classList.add('hud-hidden');
  cycleBar.classList.add('hud-hidden');
}
const requestedView = params.get('view');

const [routeText, meshText, walkText, meshBuf, matsBuf] = await Promise.all([
  fetch('/data/route.json').then(r => { if (!r.ok) throw new Error('route.json ' + r.status); return r.text(); }),
  fetch('/data/mesh.json').then(r => { if (!r.ok) throw new Error('mesh.json ' + r.status); return r.text(); }),
  fetch('/data/walk.json').then(r => { if (!r.ok) throw new Error('walk.json ' + r.status); return r.text(); }),
  fetch('/data/mesh.bin').then(r => { if (!r.ok) throw new Error('mesh.bin ' + r.status); return r.arrayBuffer(); }),
  fetch('/data/materials.bin').then(r => { if (!r.ok) throw new Error('materials.bin ' + r.status); return r.arrayBuffer(); }),
]);

const matBytes = new Uint8Array(matsBuf);
const tileSize = Math.round(Math.sqrt(matBytes.byteLength / (8 * 3))) || 512;

document.getElementById('route-data').textContent = routeText;
document.getElementById('mesh-index').textContent = meshText;
document.getElementById('foot-data').textContent = walkText;
window.__DEV_MESH_BUFFER = meshBuf;
window.__DEV_MATERIALS_BYTES = matBytes;
window.__DEV_MATERIAL_SIZE = tileSize;

const effectiveView = activeMode === 'paper'
  ? ((requestedView === 'entry' || requestedView === 'houses') ? requestedView : 'entry')
  : requestedView;

if (effectiveView) {
  const matchedView = VIEWS.find(v => v.id === effectiveView || v.node === effectiveView);
  if (matchedView) {
    try {
      const routeObj = JSON.parse(routeText);
      if (matchedView.interior) {
        const intr = Array.isArray(routeObj.interiors) && routeObj.interiors[0] ? routeObj.interiors[0] : null;
        let camPose = [47.2, 156.6, 5.2];
        let camHeading = matchedView.heading;
        let camTilt = matchedView.tilt;
        const cp = intr?.camera_pose || intr?.camera || intr?.camPose;
        if (Array.isArray(cp) && cp.length >= 3) {
          camPose = [Number(cp[0]), Number(cp[1]), Number(cp[2])];
          if (Number.isFinite(Number(cp[3]))) camHeading = Number(cp[3]);
          if (Number.isFinite(Number(cp[4]))) camTilt = Number(cp[4]);
        } else if (cp && Array.isArray(cp.pose)) {
          camPose = cp.pose.slice(0, 3).map(Number);
          if (Number.isFinite(Number(cp.yaw))) camHeading = Number(cp.yaw);
          if (Number.isFinite(Number(cp.tilt))) camTilt = Number(cp.tilt);
        } else if (Array.isArray(intr?.center) && intr.center.length >= 3) {
          camPose = [Number(intr.center[0]), Number(intr.center[1]), Number(intr.center[2])];
        }
        localStorage.setItem('kesarganj-roam-v1', JSON.stringify({
          manual: true,
          interior: true,
          pose: camPose,
          node: matchedView.node,
          heading: camHeading,
          look: 0,
          tilt: camTilt,
          story: null,
          ferryDock: 'dock',
          visited: ['entry', matchedView.node],
        }));
      } else {
        localStorage.setItem('kesarganj-roam-v1', JSON.stringify({
          manual: false,
          pose: [0, 0, 0],
          node: matchedView.node,
          heading: matchedView.heading,
          look: 0,
          tilt: matchedView.tilt,
          story: null,
          ferryDock: 'dock',
          visited: ['entry', matchedView.node],
        }));
      }
    } catch {}
  }
}

window.__DEFAULT_KESARGANJ_MODE = 'paper';
await import('/live/bundle.mjs?t=' + Date.now());
window.__lookdevReady = true;

const modeToggleBtn = document.createElement('button');
modeToggleBtn.type = 'button';
modeToggleBtn.className = 'view-pill active';
modeToggleBtn.textContent = activeMode === 'paper' ? 'Paper Craft' : 'Full Town';
modeToggleBtn.title = 'Switch between Paper + Watercolor Slice and Full Town';
modeToggleBtn.addEventListener('click', () => {
  const url = new URL(location.href);
  const nextMode = activeMode === 'paper' ? 'full' : 'paper';
  url.searchParams.set('mode', nextMode);
  if (nextMode === 'paper') {
    const curView = url.searchParams.get('view');
    if (curView !== 'entry' && curView !== 'houses') {
      url.searchParams.set('view', 'entry');
    }
  }
  location.href = url.toString();
});
viewBar.appendChild(modeToggleBtn);

for (const v of VIEWS) {
  const inSlice = v.id === 'entry' || v.id === 'houses';
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'view-pill' + ((effectiveView ? (effectiveView === v.id || effectiveView === v.node) : v.id === 'entry') ? ' active' : '');
  b.textContent = v.label;
  if (activeMode === 'paper' && !inSlice) {
    b.title = 'Switch to Full Town at ' + v.label;
  }
  b.addEventListener('click', () => {
    const url = new URL(location.href);
    url.searchParams.set('view', v.id);
    if (activeMode === 'paper' && !inSlice) {
      url.searchParams.set('mode', 'full');
    }
    location.href = url.toString();
  });
  viewBar.appendChild(b);
}

const TIMES = [
  { id: 'morning', label: 'Morning', tod: 7.0, fog: 1.20 },
  { id: 'afternoon', label: 'Afternoon', tod: 14.5, fog: 1.0 },
  { id: 'golden', label: 'Golden', tod: 17.0, fog: 1.15 },
  { id: 'evening', label: 'Evening', tod: 17.75, fog: 1.25 },
  { id: 'night', label: 'Night', tod: 21.5, fog: 1.15 },
];
const FOG_STEPS = [
  { label: 'Fog: Clear', fog: 0.60 },
  { label: 'Fog: Mist', fog: 1.10 },
  { label: 'Fog: Dense', fog: 1.75 },
];
const QUALITIES = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
  { id: 'cinematic', label: 'Cine' },
];
let fogIdx = 1;
let cycleActive = false;
const timeBtns = [];
const initTodRaw = (params.get('tod') || '').trim().toLowerCase();
const TOD_NAME_MAP = {
  dawn: 5.5, morning: 7.0, noon: 12.2, afternoon: 14.5,
  golden: 17.0, golden_hero: 17.0, sunset: 17.45, evening: 17.75, dusk: 18.85, night: 21.5,
};
const initTod = initTodRaw
  ? (Object.prototype.hasOwnProperty.call(TOD_NAME_MAP, initTodRaw) ? TOD_NAME_MAP[initTodRaw] : Number(initTodRaw))
  : (activeMode === 'paper' ? 17.0 : 14.5);
let defaultTimeId = activeMode === 'paper' ? 'golden' : 'afternoon';
if (Number.isFinite(initTod)) {
  let bestDist = 1e9;
  for (const t of TIMES) {
    const d = Math.abs(t.tod - initTod);
    if (d < bestDist) { bestDist = d; defaultTimeId = t.id; }
  }
}
for (const t of TIMES) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'view-pill' + (t.id === defaultTimeId ? ' active' : '');
  b.textContent = t.label;
  b.addEventListener('click', () => {
    cycleActive = false;
    cycleBtn.classList.remove('active');
    window.__kesarganjCycle?.setTime(t.tod, false);
    window.__kesarganjCycle?.setFog(t.fog);
    for (const btn of timeBtns) btn.classList.toggle('active', btn === b);
  });
  timeBtns.push(b);
  cycleBar.appendChild(b);
}
const cycleBtn = document.createElement('button');
cycleBtn.type = 'button';
cycleBtn.className = 'view-pill';
cycleBtn.textContent = '24h Cycle';
cycleBtn.addEventListener('click', () => {
  cycleActive = !cycleActive;
  cycleBtn.classList.toggle('active', cycleActive);
  for (const btn of timeBtns) if (cycleActive) btn.classList.remove('active');
  window.__kesarganjCycle?.setSpeed(cycleActive ? 0.45 : 0.0);
});
cycleBar.appendChild(cycleBtn);

const fogBtn = document.createElement('button');
fogBtn.type = 'button';
fogBtn.className = 'view-pill';
fogBtn.textContent = FOG_STEPS[fogIdx].label;
fogBtn.addEventListener('click', () => {
  fogIdx = (fogIdx + 1) % FOG_STEPS.length;
  fogBtn.textContent = FOG_STEPS[fogIdx].label;
  window.__kesarganjCycle?.setFog(FOG_STEPS[fogIdx].fog);
});
cycleBar.appendChild(fogBtn);

const qualityBtns = [];
function syncQualityPills() {
  const activeQ = window.__kesarganjEnv?.quality || 'high';
  for (const entry of qualityBtns) {
    entry.btn.classList.toggle('active', entry.id === activeQ);
  }
}
if (activeMode !== 'paper') {
  for (const q of QUALITIES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'view-pill';
    b.textContent = q.label;
    b.title = 'Quality preset: ' + q.id;
    b.addEventListener('click', () => {
      window.__kesarganjEnv?.setQuality(q.id);
      syncQualityPills();
    });
    qualityBtns.push({ id: q.id, btn: b });
    cycleBar.appendChild(b);
  }
  syncQualityPills();
  window.__kesarganjEnv?.config?.onChange?.((_, reason) => {
    if (reason === 'quality') syncQualityPills();
  });
}

const perfPill = document.createElement('span');
perfPill.className = 'view-pill';
perfPill.style.cursor = 'default';
perfPill.textContent = '-- FPS · -- ms · -- draws';
cycleBar.appendChild(perfPill);
setInterval(() => {
  const p = window.__kesarganjPerf;
  if (!p) return;
  perfPill.textContent = `${Math.round(p.rollingFps || 0)} FPS · ${(p.avgFrameMs || 0).toFixed(1)} ms · ${p.drawCalls || 0} draws`;
}, 250);
</script>
</body>
</html>
"""


def build_materials_blob(materials_dir: Path) -> bytes:
    """Concatenate the 8 fallback 256x256 RGB material tiles into one 1.5 MiB binary blob."""
    size = 256
    chunks: list[bytes] = []
    for name in MATERIAL_NAMES:
        raw = (materials_dir / f"{name}.rgb").read_bytes()
        if len(raw) != size * size * 3:
            raise ValueError(f"{name}.rgb has {len(raw)} bytes, expected {size * size * 3}")
        chunks.append(raw)
    return b"".join(chunks)


def load_materials_blob(build_dir: Path, roam_dir: Path) -> tuple[bytes, int]:
    """Serve 512x512 yoru-watercolor.bin directly when present, else 256x256 fallback."""
    yoru_pack = build_dir / "packs" / "yoru-watercolor.bin"
    if yoru_pack.is_file():
        data = yoru_pack.read_bytes()
        tile_size = round(math.sqrt(len(data) / (len(MATERIAL_NAMES) * 3)))
        if len(data) != len(MATERIAL_NAMES) * tile_size * tile_size * 3:
            raise ValueError(f"{yoru_pack.name} has unexpected byte length {len(data)}")
        return data, tile_size
    return build_materials_blob(roam_dir / "materials"), 256


def build_live_bundle(roam_dir: Path) -> str:
    """Stitch live roam/*.mjs files (plus optional gltfloader-bundle & cast-population)."""
    parts: list[str] = []
    optional_vendor = roam_dir / "vendor" / "gltfloader-bundle.mjs"
    if optional_vendor.is_file():
        parts.append(optional_vendor.read_text(encoding="utf-8").replace("\r\n", "\n"))

    for fname in (
        "env-config.mjs",
        "wind-system.mjs",
        "character-look.mjs",
        "painterly-atlases.mjs",
        "terrain-overhaul.mjs",
        "vegetation-system.mjs",
        "tree-overhaul.mjs",
        "village-props.mjs",
        "ambient-life.mjs",
        "atmosphere-lighting.mjs",
        "painted-edges.mjs",
        "lane-houses.mjs",
        "temple-look.mjs",
    ):
        parts.append((roam_dir / fname).read_text(encoding="utf-8").replace("\r\n", "\n"))

    optional_cast = roam_dir / "cast-population.mjs"
    if optional_cast.is_file():
        parts.append(optional_cast.read_text(encoding="utf-8").replace("\r\n", "\n"))

    parts.append((roam_dir / "three-view.mjs").read_text(encoding="utf-8").replace("\r\n", "\n"))
    for fname in ("paper-textures.mjs", "paper-shader.mjs", "character-face-rig.mjs", "paper-turnoff-slice.mjs", "paper-view.mjs"):
        parts.append((roam_dir / fname).read_text(encoding="utf-8").replace("\r\n", "\n"))

    for fname in MJS_CORE_ORDER:
        src = (roam_dir / fname).read_text(encoding="utf-8").replace("\r\n", "\n")
        stripped = re.sub(r"^import .*?;\n|^export ", "", src, flags=re.M)
        parts.append(stripped)

    return 'import * as THREE from "/vendor/three.module.min.js";\n' + "\n".join(parts)


def prepare_mesh_index(mesh_json_path: Path, tile_size: int) -> bytes:
    """Inject lightweight generated_materials metadata matching pack.py."""
    mesh = json.loads(mesh_json_path.read_text(encoding="utf-8"))
    look = mesh.setdefault("look", {})
    look["generated_materials"] = {"size": tile_size, "layers": len(MATERIAL_NAMES), "pixels": ""}
    mesh["renderer"] = "three"
    return json.dumps(mesh, separators=(",", ":")).encode("utf-8")


class LookdevHandler(BaseHTTPRequestHandler):
    def __init__(self, *args, build_dir: Path, materials_blob: bytes, tile_size: int, **kwargs):
        self.build_dir = build_dir
        self.materials_blob = materials_blob
        self.tile_size = tile_size
        super().__init__(*args, **kwargs)

    def log_message(self, format: str, *args) -> None:
        pass

    def _send(self, code: int, content_type: str, data: bytes, cache_control: str = "no-store") -> None:
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", cache_control)
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:
        path = urlparse(self.path).path
        try:
            if path in ("/", "/lookdev", "/index.html"):
                self._send(HTTPStatus.OK, "text/html; charset=utf-8", LOOKDEV_HTML.encode("utf-8"))
                return
            if path == "/favicon.ico":
                self.send_response(HTTPStatus.NO_CONTENT)
                self.end_headers()
                return
            if path == "/Kesarganj.html":
                html_path = self.build_dir / "Kesarganj.html"
                if not html_path.exists():
                    self._send(HTTPStatus.NOT_FOUND, "text/plain; charset=utf-8", b"Kesarganj.html not built")
                    return
                self._send(HTTPStatus.OK, "text/html; charset=utf-8", html_path.read_bytes())
                return
            if path == "/vendor/three.module.min.js":
                self._send(
                    HTTPStatus.OK,
                    "text/javascript; charset=utf-8",
                    VENDOR_THREE.read_bytes(),
                    "public, max-age=3600",
                )
                return
            if path == "/live/page.css":
                self._send(HTTPStatus.OK, "text/css; charset=utf-8", (ROAM_DIR / "page.css").read_bytes())
                return
            if path == "/live/bundle.mjs":
                bundle = build_live_bundle(ROAM_DIR).encode("utf-8")
                self._send(HTTPStatus.OK, "text/javascript; charset=utf-8", bundle)
                return
            if path.startswith("/audio/"):
                fname = path[len("/audio/") :]
                if not re.fullmatch(r"[A-Za-z0-9_.-]+", fname):
                    self._send(HTTPStatus.BAD_REQUEST, "text/plain; charset=utf-8", b"Invalid audio filename")
                    return
                audio_path = self.build_dir / "audio" / fname
                if not audio_path.is_file():
                    self._send(HTTPStatus.NOT_FOUND, "text/plain; charset=utf-8", b"Audio file not found")
                    return
                ext = audio_path.suffix.lower()
                ctype = (
                    "audio/mpeg" if ext == ".mp3"
                    else "audio/wav" if ext == ".wav"
                    else "audio/ogg" if ext == ".ogg"
                    else (mimetypes.guess_type(fname)[0] or "application/octet-stream")
                )
                self._send(HTTPStatus.OK, ctype, audio_path.read_bytes(), "public, max-age=3600")
                return
            if path.startswith("/models/"):
                subpath = path[len("/models/") :]
                if not subpath or "\\" in subpath or subpath.startswith("/"):
                    self._send(HTTPStatus.BAD_REQUEST, "text/plain; charset=utf-8", b"Invalid model path")
                    return
                models_root = (self.build_dir / "models").resolve()
                target = (models_root / subpath).resolve()
                if not target.is_relative_to(models_root):
                    self._send(HTTPStatus.FORBIDDEN, "text/plain; charset=utf-8", b"Forbidden model path")
                    return
                if not target.is_file():
                    self._send(HTTPStatus.NOT_FOUND, "text/plain; charset=utf-8", b"Model asset not found")
                    return
                ext = target.suffix.lower()
                ctype = (
                    "model/gltf-binary" if ext == ".glb"
                    else "model/gltf+json; charset=utf-8" if ext == ".gltf"
                    else "application/json; charset=utf-8" if ext == ".json"
                    else "text/markdown; charset=utf-8" if ext == ".md"
                    else (mimetypes.guess_type(target.name)[0] or "application/octet-stream")
                )
                self._send(HTTPStatus.OK, ctype, target.read_bytes(), "public, max-age=3600")
                return
            if path == "/data/materials.bin":
                self._send(HTTPStatus.OK, "application/octet-stream", self.materials_blob, "public, max-age=3600")
                return
            if path == "/data/mesh.json":
                payload = prepare_mesh_index(self.build_dir / "mesh.json", self.tile_size)
                self._send(HTTPStatus.OK, "application/json; charset=utf-8", payload)
                return
            if path in ("/data/route.json", "/data/walk.json", "/data/mesh.bin"):
                fname = path.split("/")[-1]
                fpath = self.build_dir / fname
                ctype = mimetypes.guess_type(fname)[0] or "application/octet-stream"
                if fname.endswith(".json"):
                    ctype = "application/json; charset=utf-8"
                self._send(HTTPStatus.OK, ctype, fpath.read_bytes(), "public, max-age=3600")
                return
            self._send(HTTPStatus.NOT_FOUND, "text/plain; charset=utf-8", b"Not found")
        except Exception as exc:
            self._send(HTTPStatus.INTERNAL_SERVER_ERROR, "text/plain; charset=utf-8", f"Lookdev server error: {exc}".encode("utf-8"))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8795)
    parser.add_argument("--build", type=Path, default=REPO_ROOT / "out" / "playable-town" / "roam")
    args = parser.parse_args()

    build_dir = args.build.resolve()
    if not (build_dir / "mesh.bin").exists():
        raise FileNotFoundError(f"Missing build mesh.bin at {build_dir}")
    if not VENDOR_THREE.exists():
        raise FileNotFoundError(f"Missing Three.js module at {VENDOR_THREE}")

    materials_blob, tile_size = load_materials_blob(build_dir, ROAM_DIR)
    handler = functools.partial(LookdevHandler, build_dir=build_dir, materials_blob=materials_blob, tile_size=tile_size)
    server = ThreadingHTTPServer((args.host, args.port), handler)
    print(f"Kesarganj Lookdev Server listening on http://{args.host}:{args.port}/ (build: {build_dir}, tiles: {tile_size}px)", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
