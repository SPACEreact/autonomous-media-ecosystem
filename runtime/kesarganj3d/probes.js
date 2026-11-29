// Baked bounce light: irradiance probe grids (three r0.187 LightProbeGridWebGL, read natively by every
// lit material, toon included). Each grid captures the lit town around it (sun, sky, lamps, coloured
// walls) into L2 spherical harmonics, so sunlit lanes glow into the tapri, red brick tints the floor and
// rooms take colour from their windows. Bakes progressively, a few probes per frame, and a grid only
// switches on once it is complete; the hour moving on triggers a fresh pass.
import { LightProbeGridWebGL } from 'three/addons/lighting/LightProbeGridWebGL.js';

export const PROBE_AREAS = [
  { name: 'lane', c: [0, 6, -1], size: [72, 12, 24], n: [24, 4, 8] },          // tapri lane, Vikram's verandah, Rhea's terrace room
  { name: 'ghat', c: [-10, 4, -38], size: [40, 8, 16], n: [14, 3, 6] },        // ghat steps, mandir, chhatris
  { name: 'aarav', c: [-25, 3, -26], size: [14, 6, 12], n: [7, 3, 6] },        // Aarav's house facing the mandir
];

export function makeProbes(renderer, scene, { areas = PROBE_AREAS, perFrame = 1, cubemapSize = 8, far = 60 } = {}) {
  // characters, leaf cards and other small movers stay out of the capture: cheaper, and nobody lights themselves
  const hide = () => { const h = []; scene.traverse((o) => { if (o.userData.noBake && o.visible) { o.visible = false; h.push(o); } }); return h; };
  const show = (h) => { for (const o of h) o.visible = true; };
  const grids = areas.map((a) => {
    const g = new LightProbeGridWebGL(...a.size, ...a.n);
    g.position.set(...a.c); g.name = `probes_${a.name}`; g.visible = false; g.intensity = 1;
    scene.add(g);
    return { g, a, total: a.n[0] * a.n[1] * a.n[2], next: 0, ready: false };
  });
  let gi = 0, stamp = null, activeIdx = 0;
  const boxD2 = (a, pos) => {
    const dx = Math.max(0, Math.abs(pos.x - a.c[0]) - a.size[0] * 0.5);
    const dy = Math.max(0, Math.abs(pos.y - a.c[1]) - a.size[1] * 0.5);
    const dz = Math.max(0, Math.abs(pos.z - a.c[2]) - a.size[2] * 0.5);
    return dx * dx + dy * dy + dz * dz;
  };
  return {
    grids,
    get done() { return grids.every((x) => x.ready); },
    get progress() { return grids.reduce((s, x) => s + (x.ready ? x.total : x.next), 0) / grids.reduce((s, x) => s + x.total, 0); },
    // keep only the nearest ready probe grid active so shaders sample 1 3D atlas per pixel (~73 fps vs 49 fps with all 3)
    activate(pos) {
      let best = grids[activeIdx]?.ready ? activeIdx : -1;
      let bestD2 = best >= 0 ? boxD2(grids[best].a, pos) : Infinity;
      for (let i = 0; i < grids.length; i++) {
        if (!grids[i].ready || i === best) continue;
        const d2 = boxD2(grids[i].a, pos);
        if (best < 0 || d2 + 4.0 < bestD2) { best = i; bestD2 = d2; }
      }
      if (best >= 0) activeIdx = best;
      for (let i = 0; i < grids.length; i++) grids[i].g.visible = (i === activeIdx && grids[i].ready);
    },
    // start a new pass (after the hour or weather changed enough)
    rebake(key) { if (key === stamp) return; const first = stamp === null; stamp = key; if (first) return; for (const x of grids) x.next = 0; gi = 0; },
    // the whole bake at once, behind the loading screen
    bakeAll(key) { const h = hide(); grids.forEach((x, i) => { x.g.bake(renderer, scene, { cubemapSize, near: 0.1, far }); x.next = x.total; x.ready = true; x.g.visible = i === activeIdx; }); show(h); gi = grids.length; stamp = key; },
    step(intensity = 1) {
      for (const x of grids) x.g.intensity = intensity;
      const x = grids[gi]; if (!x || x.next >= x.total) return;
      const count = Math.min(perFrame, x.total - x.next);
      const h = hide(); x.g.bake(renderer, scene, { cubemapSize, near: 0.1, far, start: x.next, count }); show(h);
      x.next += count;
      if (x.next >= x.total) { x.ready = true; x.g.visible = (gi === activeIdx); gi = (gi + 1) % grids.length; if (grids.every((y) => y.next >= y.total)) gi = grids.length; }
    },
  };
}
