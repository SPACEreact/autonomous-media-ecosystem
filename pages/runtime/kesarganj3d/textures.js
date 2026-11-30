// Procedural pixel-art textures for Kesarganj. Seeded, so every render matches.
// Each texture is a small canvas sampled with NearestFilter; materials clone
// it with a repeat based on the surface size so texel density stays ~16 px/m.
import * as THREE from 'three';

function rng(seed) { return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296); }
const hex = (c) => new THREE.Color(c);
const css = (c) => '#' + c.getHexString();
const shade = (c, k) => { const o = hex(c); o.offsetHSL(0, 0, k); return css(o); };

function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false; draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Indian plaster wall: mottled base, damp stains, peeled patches showing brick,
// and a darker painted dado band at the bottom (repeats every 2 m wide x 3.1 m tall floor).
export function plaster(base, seed = 1) {
  const R = rng(seed);
  return canvas(32, 50, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) { g.fillStyle = shade(base, (R() - 0.5) * 0.16); g.fillRect(R() * w | 0, R() * h | 0, 1 + R() * 3 | 0, 1 + R() * 2 | 0); }
    for (let i = 0; i < 5; i++) { // damp streaks from the slab
      const x = R() * w | 0; g.fillStyle = shade(base, -0.13);
      for (let y = 0; y < 6 + R() * 14; y++) g.fillRect(x + (R() < 0.3 ? 1 : 0), y, 1 + (R() < 0.5), 1);
    }
    if (R() < 0.8) { // peeled patch with brick
      const px = 2 + R() * (w - 12) | 0, py = 10 + R() * 22 | 0, pw = 5 + R() * 6 | 0, ph = 3 + R() * 4 | 0;
      g.fillStyle = '#a5533c'; g.fillRect(px, py, pw, ph);
      g.fillStyle = '#7d3a2a'; for (let y = py; y < py + ph; y += 2) g.fillRect(px, y, pw, 1);
      g.fillStyle = shade(base, 0.06); g.fillRect(px - 1, py - 1, pw + 2, 1);
    }
    g.fillStyle = shade(base, -0.16); g.fillRect(0, h - 5, w, 5);           // dado band
    g.fillStyle = shade(base, -0.22); g.fillRect(0, h - 6, w, 1);
  });
}

export function brick(seed = 2) {
  const R = rng(seed);
  return canvas(32, 32, (g) => {
    g.fillStyle = '#7d3a2a'; g.fillRect(0, 0, 32, 32);
    for (let y = 0; y < 32; y += 4) for (let x = (y / 4) % 2 ? -4 : 0; x < 32; x += 8) {
      g.fillStyle = shade('#a8573e', (R() - 0.5) * 0.1); g.fillRect(x, y, 7, 3);
    }
  });
}

export function wood(base = '#8a5a34', seed = 3) {
  const R = rng(seed);
  return canvas(24, 48, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 6) {
      g.fillStyle = shade(base, -0.16); g.fillRect(x, 0, 1, h);
      g.fillStyle = shade(base, 0.08); g.fillRect(x + 1, 0, 1, h);
    }
    for (let i = 0; i < 85; i++) {
      g.fillStyle = shade(base, (R() - 0.48) * 0.16);
      g.fillRect(R() * w | 0, R() * h | 0, 1, 2 + (R() * 6 | 0));
    }
    for (let k = 0; k < 3; k++) {
      const kx = 2 + (R() * (w - 4) | 0), ky = 4 + (R() * (h - 8) | 0);
      g.fillStyle = shade(base, -0.24); g.fillRect(kx, ky, 2, 3);
    }
  });
}

// Packed dirt lane with pebbles, leaves and tyre ruts.
export function dirt(seed = 4) {
  const R = rng(seed);
  return canvas(64, 64, (g) => {
    g.fillStyle = '#b07a4c'; g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 500; i++) { g.fillStyle = shade('#b07a4c', (R() - 0.5) * 0.09); g.fillRect(R() * 64 | 0, R() * 64 | 0, 1 + R() * 2 | 0, 1); }
    for (let i = 0; i < 14; i++) { g.fillStyle = R() < 0.5 ? '#d9b38a' : '#8a5f3e'; g.fillRect(R() * 64 | 0, R() * 64 | 0, 1, 1); }
    for (let i = 0; i < 5; i++) { g.fillStyle = R() < 0.5 ? '#d39a3a' : '#9a6a2a'; g.fillRect(R() * 64 | 0, R() * 64 | 0, 2, 1); }
  });
}

export function tarp(seed = 5) {
  const R = rng(seed);
  return canvas(48, 48, (g, w, h) => {
    g.fillStyle = '#294d96'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) { g.fillStyle = '#244587'; g.fillRect(0, y, w, 1); }
    for (let x = 0; x < w; x += 2) { g.fillStyle = 'rgba(72, 118, 204, 0.35)'; g.fillRect(x, 0, 1, h); }
    for (let i = 0; i < 120; i++) {
      g.fillStyle = R() < 0.65 ? '#3c68bd' : '#d79a4a';
      g.fillRect(R() * w | 0, R() * h | 0, 1 + (R() * 3 | 0), 1 + (R() * 2 | 0));
    }
    g.fillStyle = '#1b356e';
    for (let x = 0; x < w; x += 12) g.fillRect(x, 0, 1, h);
    g.fillRect(0, 0, w, 2); g.fillRect(0, h - 2, w, 2);
  });
}

export function stone(base = '#cdb89a', seed = 6) {
  const R = rng(seed);
  return canvas(32, 16, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, 32, 16);
    for (let y = 0; y < 16; y += 8) for (let x = (y / 8) % 2 ? -6 : 0; x < 32; x += 12) {
      g.fillStyle = shade(base, (R() - 0.5) * 0.08); g.fillRect(x + 1, y + 1, 10, 6);
    }
  });
}

export function checks(a, b) {
  return canvas(12, 12, (g) => {
    g.fillStyle = b; g.fillRect(0, 0, 12, 12);
    g.fillStyle = a; for (let i = 0; i < 12; i += 4) { g.fillRect(i, 0, 2, 12); g.fillRect(0, i, 12, 2); }
    g.fillStyle = '#8a2a24'; for (let i = 0; i < 12; i += 4) for (let j = 0; j < 12; j += 4) g.fillRect(i, j, 2, 2);
  });
}

// Used chalkboard: dark green-black slate with hand-drawn chalk menu & teacup doodle.
export function slate(seed = 9) {
  const R = rng(seed);
  return canvas(64, 64, (g, w, h) => {
    g.fillStyle = '#232b26'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(225,222,208,${0.04 + R() * 0.08})`;
      g.fillRect(R() * w | 0, R() * h | 0, 3 + (R() * 8 | 0), 1);
    }
    g.strokeStyle = 'rgba(242,232,202,0.55)';
    g.lineWidth = 1;
    g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = 'rgba(244,234,205,0.88)';
    g.font = 'bold 12px serif';
    g.fillText('चाय', 10, 20);
    g.font = 'bold 10px monospace';
    g.fillText('10/-', 34, 20);
    g.fillRect(10, 26, 44, 1);
    g.fillStyle = 'rgba(240,210,140,0.75)';
    g.fillRect(10, 33, 28, 2);
    g.fillRect(10, 41, 34, 2);
    g.fillRect(10, 49, 22, 2);
    g.fillStyle = 'rgba(244,234,205,0.82)';
    g.fillRect(46, 38, 9, 8);
    g.fillRect(49, 32, 1, 4);
    g.fillRect(52, 31, 1, 5);
  });
}

export function stripes(a, b) {
  return canvas(8, 8, (g) => { for (let x = 0; x < 8; x++) { g.fillStyle = x % 4 < 2 ? a : b; g.fillRect(x, 0, 1, 8); } });
}

export function shutter(seed = 7) {
  return canvas(16, 16, (g) => {
    g.fillStyle = '#7d8a90'; g.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y += 2) { g.fillStyle = '#5d6a70'; g.fillRect(0, y, 16, 1); }
    const R = rng(seed); for (let i = 0; i < 10; i++) { g.fillStyle = '#9a6a4a'; g.fillRect(R() * 16 | 0, R() * 16 | 0, 1, 1); }
  });
}

// Lavender-to-peach dusk / blue-to-cream day sky with pixel clouds, for a sky dome.
export function sky(top, mid, bottom, seed = 8) {
  // painted sky dome: smooth three-stop gradient, a warm glow band at the horizon and soft
  // layered cumulus (many overlapping radial puffs, lit from below), linear filtered
  const R = rng(seed);
  const t = canvas(1024, 512, (g, w, h) => {
    g.imageSmoothingEnabled = true;
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, top); gr.addColorStop(0.5, mid); gr.addColorStop(0.92, bottom); gr.addColorStop(1, bottom);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const band = g.createLinearGradient(0, h * 0.62, 0, h);
    band.addColorStop(0, 'rgba(255,214,160,0)'); band.addColorStop(1, 'rgba(255,214,160,0.35)');
    g.fillStyle = band; g.fillRect(0, h * 0.62, w, h * 0.38);
    for (let c = 0; c < 26; c++) {
      const cx = R() * w, cy = h * (0.3 + R() * 0.32), cw = 40 + R() * 120, ch = cw * (0.22 + R() * 0.12);
      for (let i = 0; i < 18; i++) {
        const px = cx + (R() - 0.5) * cw, py = cy + (R() - 0.6) * ch, r = ch * (0.35 + R() * 0.6);
        for (const dx of [0, -w, w]) {
          const rg = g.createRadialGradient(px + dx, py, 0, px + dx, py, r);
          rg.addColorStop(0, 'rgba(255,246,236,0.42)'); rg.addColorStop(0.6, 'rgba(255,236,218,0.16)'); rg.addColorStop(1, 'rgba(255,230,210,0)');
          g.fillStyle = rg; g.fillRect(px + dx - r, py - r, r * 2, r * 2);
        }
      }
      // warm underside
      const ug = g.createLinearGradient(0, cy, 0, cy + ch * 0.6);
      ug.addColorStop(0, 'rgba(255,200,150,0)'); ug.addColorStop(1, 'rgba(255,190,140,0.12)');
      g.fillStyle = ug; g.fillRect(cx - cw / 2, cy, cw, ch * 0.6);
    }
  });
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  return t;
}

const cache = new Map();
// Return a material whose map repeats to keep ~16 texels per meter.
let PHOTOS = null, TILE = {}, USING_TROMPE = false;
export function usePhotos(photos, tile, opts = {}) { PHOTOS = photos; TILE = tile; USING_TROMPE = !!opts.trompe; }
export function hasPhoto(kind) { return Boolean(PHOTOS && PHOTOS[kind] && PHOTOS[kind].length); }
function hashKey(k) { let h = 7; for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }

export function texMat(kind, key, maker, w = 2, h = 3.1, opts = {}) {
  const list = PHOTOS && PHOTOS[kind];
  if (list && list.length) {
    const t = list[hashKey(key) % list.length].clone(); t.needsUpdate = true;
    const m = TILE[kind] || 2.5;
    t.repeat.set(Math.max(0.5, w / m), Math.max(0.5, h / m));
    const mixW = USING_TROMPE ? 0.68 : 0.45;
    const tint = kind === 'plaster' && key.startsWith('#') ? new THREE.Color(key.slice(0, 7)).lerp(new THREE.Color('#ffffff'), mixW) : new THREE.Color('#ffffff');
    return new THREE.MeshToonMaterial({ map: t, color: tint, gradientMap: toonRamp(), ...opts });
  }
  const id = kind + key;
  if (!cache.has(id)) cache.set(id, maker());
  const t = cache.get(id).clone(); t.needsUpdate = true;
  t.repeat.set(Math.max(1, w / 2), Math.max(1, h / 3.1));
  return new THREE.MeshToonMaterial({ map: t, gradientMap: toonRamp(), ...opts });
}

// Contact shadow: soft radial falloff, dark at the feet and gone by the rim, so
// puppets and sprites sit on the ground instead of on a flat disc.
let contact;
export function contactShadow() {
  if (!contact) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.35, 'rgba(0,0,0,0.75)'); r.addColorStop(0.7, 'rgba(0,0,0,0.25)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    contact = new THREE.CanvasTexture(c);
  }
  return contact;
}
export const contactMaterial = (opacity) => new THREE.MeshBasicMaterial({ map: contactShadow(), color: '#1c0e06', transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });

let ramp;
export function toonRamp() {
  if (!ramp) {
    const d = new Uint8Array([90, 160, 215, 255]);
    ramp = new THREE.DataTexture(d, 4, 1, THREE.RedFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
  }
  return ramp;
}

// Floor tiles: 0.5 m squares with grout and per-tile tone wobble.
export function tiles(base = '#bfa58a', seed = 12) {
  const R = rng(seed);
  return canvas(32, 32, (g) => {
    g.fillStyle = shade(base, -0.18); g.fillRect(0, 0, 32, 32);
    for (let y = 0; y < 32; y += 8) for (let x = 0; x < 32; x += 8) {
      g.fillStyle = shade(base, (R() - 0.5) * 0.08); g.fillRect(x + 1, y + 1, 7, 7);
      if (R() < 0.3) { g.fillStyle = shade(base, -0.06); g.fillRect(x + 2 + (R() * 4 | 0), y + 2 + (R() * 4 | 0), 2, 1); }
    }
  });
}

// Printed cotton: small flowers on a cream ground (curtains, door curtains).
export function floral(bg = '#efe2c4', a = '#b8443a', b = '#5f8a3a', seed = 13) {
  const R = rng(seed);
  return canvas(16, 16, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 6; i++) {
      const x = R() * 14 | 0, y = R() * 14 | 0;
      g.fillStyle = a; g.fillRect(x, y + 1, 3, 1); g.fillRect(x + 1, y, 1, 3);
      g.fillStyle = b; g.fillRect(x + 2, y + 2, 1, 1);
    }
  });
}

// River water: soft blue with pale horizontal glints.
export function water(seed = 14) {
  const R = rng(seed);
  return canvas(64, 64, (g) => {
    g.fillStyle = '#5b8199'; g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 60; i++) { g.fillStyle = R() < 0.6 ? '#6389a0' : '#527890'; g.fillRect(R() * 64 | 0, R() * 64 | 0, 8 + R() * 14 | 0, 1); }
    for (let i = 0; i < 6; i++) { g.fillStyle = '#b9d2dc'; g.fillRect(R() * 64 | 0, R() * 64 | 0, 4 + R() * 6 | 0, 1); }
  });
}

// Grandmother's photo: sepia studio portrait, soft and wordless.
export function portrait() {
  return canvas(24, 32, (g) => {
    g.fillStyle = '#b89a72'; g.fillRect(0, 0, 24, 32);
    g.fillStyle = '#a3865f'; g.fillRect(0, 0, 24, 3); g.fillRect(0, 29, 24, 3);
    g.fillStyle = '#efe6d6'; g.beginPath(); g.moveTo(3, 32); g.lineTo(6, 19); g.lineTo(18, 19); g.lineTo(21, 32); g.fill(); // white saree
    g.fillStyle = '#8f9496'; g.fillRect(8, 6, 8, 3);                                // grey hair
    g.fillStyle = '#c99a72'; g.fillRect(8, 8, 8, 9); g.fillRect(10, 17, 4, 2);      // face, neck
    g.fillStyle = '#efe6d6'; g.fillRect(6, 7, 2, 12); g.fillRect(16, 7, 2, 12);     // pallu over head
    g.fillStyle = '#3a2a22'; g.fillRect(9, 11, 2, 1); g.fillRect(13, 11, 2, 1);     // eyes
    g.fillStyle = '#9a3a2a'; g.fillRect(11, 9, 2, 1); g.fillRect(10, 15, 4, 1);     // bindi, smile
  });
}

// Corrugated tin roof sheet.
export function tin(seed = 15) {
  const R = rng(seed);
  return canvas(16, 16, (g) => {
    for (let x = 0; x < 16; x++) { g.fillStyle = x % 3 === 0 ? '#6f7478' : '#9aa0a3'; g.fillRect(x, 0, 1, 16); }
    for (let i = 0; i < 12; i++) { g.fillStyle = '#9a5a3a'; g.fillRect(R() * 16 | 0, R() * 16 | 0, 1, 2); }
  });
}
