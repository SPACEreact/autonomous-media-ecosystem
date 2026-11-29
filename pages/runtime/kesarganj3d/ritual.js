// After eleven at night, across the river: a ring of ash-smeared aghori sadhus
// keeps the dhuni at the foot of the statue, arms rising together with the damru,
// and the town's old dead come over the water as pale glowing figures to walk
// slow circles round the fire and bow to the statue, then drift back before four.
// Everything is placed from the game hour, so scrubbing the clock is safe.
import * as THREE from 'three';
import { voxelPuppetFromDoc } from './voxel.js?v=mx1vl188';
import { makeTownsfolk, KINDS } from './townsfolk.js?v=mx1vl188';

const inH = (h, a, b) => (a <= b ? h >= a && h < b : h >= a || h < b);
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// hours since 23:00 (wraps past midnight), so the night reads as one stretch 0..5
const sinceEleven = (h) => (h - 23 + 24) % 24;

function ghostify(p) {
  const swap = new Map();
  p.root.traverse((o) => {
    if (!o.isMesh) return;
    if (!swap.has(o.material)) {
      const c = o.material.clone();
      Object.assign(c, { transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending });
      swap.set(o.material, c);
    }
    o.material = swap.get(o.material); o.castShadow = false;
  });
  if (swap.has(p.mat)) p.mat = swap.get(p.mat);
  if (swap.has(p.bodyMat)) p.bodyMat = swap.get(p.bodyMat);
  p.tint.set('#8fd8ff');
  return [...swap.values()];
}

export function makeRitual({ scene, shrine, sounds }) {
  const C = shrine.altarPos.clone();                  // the dhuni, world space
  const g = new THREE.Group(); g.userData.keep = true; scene.add(g);
  // ---- the sadhus ----
  const sadhus = [];
  for (let i = 0; i < 5; i++) {
    // ash on the skin, black cloth: recolour the sadhu palette before building
    const doc = makeTownsfolk(900 + i * 13, 'sadhu');
    doc.palette = doc.palette.map(([r, gg, b]) => {
      if (r > gg + 40 && r > b + 60) return [26, 24, 24];                       // saffron cloth to black
      const l = 0.3 * r + 0.59 * gg + 0.11 * b, v = Math.round(l > 150 ? 214 : l > 70 ? 172 + (l - 70) * 0.3 : 60 + l * 0.6);
      return [v, v - 3, v - 8];
    });
    const p = voxelPuppetFromDoc(doc);
    const a = Math.PI * 0.15 + i / 5 * Math.PI * 2, r = 2.7;
    p.root.position.set(C.x + Math.cos(a) * r, 0, C.z + Math.sin(a) * r);
    p.face = Math.atan2(C.x - p.root.position.x, C.z - p.root.position.z);
    p.track = [{ t: 0, pose: 'think' }]; p.speech = null; p.root.userData.keep = true; p.root.visible = false;
    g.add(p.root); sadhus.push(p);
  }
  // ---- the visitors ----
  const ghosts = [];
  for (let i = 0; i < 8; i++) {
    const kind = KINDS[(i * 3 + 1) % KINDS.length];
    const p = voxelPuppetFromDoc(makeTownsfolk(1200 + i * 17, kind));
    const mats = ghostify(p);
    p.track = [{ t: 0, pose: 'stand' }]; p.speech = []; p.root.userData.keep = true; p.root.visible = false;
    // where each one rises from the river, and when
    const from = new THREE.Vector3(2 + i * 4.2 + Math.sin(i * 2.1) * 3, 0, -58 - (i % 3) * 7);
    g.add(p.root); ghosts.push({ p, mats, from, start: 0.15 + i * 0.12, phase: i / 8 * Math.PI * 2, r: 4.6 + (i % 3) * 0.7 });
  }
  const glow = new THREE.PointLight('#7fd0ff', 0, 16, 1.6); glow.position.set(C.x, 2.2, C.z); g.add(glow);

  let lastBeat = -1, active = false;
  return {
    get active() { return active; },
    update(t, dt, hours, camera, night) {
      const s = sinceEleven(hours);                      // 0 at 23:00, 5 at 04:00
      active = inH(hours, 23, 4) && night > 0.4;
      const near = camera.position.distanceTo(C) < 90;
      // the sadhus arrive a little before, and keep the fire
      const sadhuOn = inH(hours, 22.6, 4.4);
      for (let i = 0; i < sadhus.length; i++) {
        const p = sadhus[i]; p.root.visible = sadhuOn;
        if (!sadhuOn || !near) continue;
        const beat = Math.floor(t / 2.4);
        const pose = active ? (beat % 3 === 0 ? 'story' : beat % 3 === 1 ? 'explain' : 'think') : 'think';
        if (p.track[p.track.length - 1].pose !== pose) p.track = [p.track[p.track.length - 1], { t: t + i * 0.08, pose }];
        p.update(t, null);
      }
      if (sadhuOn) shrine.fireLight.intensity *= active ? 1.9 : 1.3;
      // damru on the beat while the ritual runs and you are close enough to hear
      if (active && near) {
        const beat = Math.floor(t / 1.2);
        if (beat !== lastBeat) { lastBeat = beat; sounds?.oneShot?.('damru', [C.x, 1.5, C.z], 0.7, 8); }
      }
      // the visitors: over the water, round the fire, a bow to the statue, then away
      let lit = 0;
      for (const G of ghosts) {
        const { p } = G, u = s - G.start;                 // hours since this one set out
        const show = active && u > 0 && s < 4.95;
        p.root.visible = show && near; if (!show || !near) continue;
        const arriveH = 0.6, leaveH = 4.6 - G.start * 0.3;
        let x, z, y, face;
        if (u < arriveH) {                                  // crossing the river, hovering
          const k = ss(0, 1, u / arriveH), tx = C.x + Math.cos(G.phase) * G.r, tz = C.z + Math.sin(G.phase) * G.r;
          x = G.from.x + (tx - G.from.x) * k; z = G.from.z + (tz - G.from.z) * k; y = 0.25 + Math.sin(t * 1.3 + G.phase) * 0.12;
          face = Math.atan2(tx - G.from.x, tz - G.from.z);
        } else if (s < leaveH) {                            // slow circles round the dhuni, clockwise
          const a = G.phase - (u - arriveH) * 1.6;
          x = C.x + Math.cos(a) * G.r; z = C.z + Math.sin(a) * G.r; y = 0.1 + Math.sin(t * 1.1 + G.phase) * 0.08;
          face = Math.atan2(Math.sin(a), -Math.cos(a));
          // every so often each one stops to face the statue and bows
          const bow = Math.sin((u - arriveH) * 9 + G.phase) > 0.85;
          const pose = bow ? 'think' : 'stand'; if (p.track[p.track.length - 1].pose !== pose) p.track = [p.track[p.track.length - 1], { t, pose }];
          if (bow) face = Math.PI;                          // the statue is north of the fire's far side (-z)
        } else {                                            // fading back toward the statue
          const k = ss(leaveH, 4.95, s), a = G.phase - (leaveH - G.start - arriveH) * 1.6;
          x = C.x + Math.cos(a) * G.r * (1 - k); z = C.z + Math.sin(a) * G.r * (1 - k) - k * 12; y = 0.1 + k * 3; face = Math.PI;
          for (const m of G.mats) m.opacity = 0.4 * (1 - k);
        }
        if (s < leaveH) for (const m of G.mats) m.opacity = 0.4 * ss(0, 0.15, u) * (0.85 + 0.15 * Math.sin(t * 3 + G.phase));
        p.root.position.set(x, y, z); p.face = face; p.path = null;
        p.update(t, null); lit++;
      }
      glow.intensity = lit ? 2.5 + Math.sin(t * 2) * 0.5 : 0;
    },
  };
}
