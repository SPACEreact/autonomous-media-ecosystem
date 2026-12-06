// Autonomous camera operator for roam mode: watches the town's life, picks the moment worth filming
// and covers it like a documentary crew, through the roam camera override (no film script needed).
//
//  * Moments, scored every half second: meetings and arguments posted by village-mind.mjs, two people
//    close together (a conversation), someone arriving, a vehicle passing, and the light at golden
//    hour or dawn when nothing else is happening. Recently filmed subjects score less (novelty).
//  * Coverage per moment, cut on a rhythm of 2.5-6 s: conversation = establishing wide, two-shot,
//    over-the-shoulder singles kept on one side of the line, a reaction close-up; walker = side track
//    then long lens; vehicle = roadside pan; landscape = slow high pan.
//  * Each setup is checked for a clear line of sight to the subject against the town's solid meshes
//    and swings or lifts until clear. Focal length becomes the field of view (Super 35, 16:9).
//  * window.__kesarganjOperator: { on, start(), stop(), log }. The recorder can film it live.
// On with the Studio "🎥 Auto-film" toggle or ?operator=1. Plain script module.

(function installOperator() {
  if (typeof window === 'undefined') return;
  const qs = new URLSearchParams(location.search);
  const O = { on: false, log: [], moment: null, setup: null, setupIdx: 0, cutAt: 0, seen: {}, subjects: [], scanAt: 0, scoreAt: 0, cam: null };
  let THREE_ = null, scene = null, ray = null, solids = [];
  const SOLID = /^paper-static-(plaster|stone|roof|bark|prop|warm_window)|house|wall|shop|hut|trunk|windmill|farmhouse|temple|hospital/i;
  const D2R = Math.PI / 180;
  const vfovFor = (mm) => (2 * Math.atan(24.89 * 9 / 16 / (2 * mm))) / D2R;

  function scanSubjects() {
    const list = [];
    scene.traverse((o) => {
      if (!o.userData || !o.userData.isCastActor || o.userData.isFilmActor) return;
      if (!o.visible && !o.userData.roamLife) return;
      list.push({ o, kind: 'person', id: o.uuid });
    });
    for (const v of window.__kesarganjRoamLife?.vehicles || []) list.push({ o: v.holder, kind: 'vehicle', id: 'veh-' + v.id, v });
    const old = new Map(O.subjects.map((x) => [x.id, x]));
    O.subjects = list.map((x) => { const o = old.get(x.id); return o ? Object.assign(o, { o: x.o }) : x; });
    if (!solids.length) scene.traverse((o) => { if (o.isMesh && SOLID.test(o.name || '')) solids.push(o); });
  }
  const P = (s) => s.o.position;
  function speedOf(s, now) {
    const p = P(s); if (!s.last) { s.last = [p.x, p.y, now]; s.v = 0; return 0; }
    const el = now - s.last[2]; if (el < 0.2) return s.v;
    const v = Math.hypot(p.x - s.last[0], p.y - s.last[1]) / el; s.last = [p.x, p.y, now]; s.v = s.v * 0.5 + v * 0.5; return s.v;
  }
  function eye() { const c = window.__kesarganjFilm?.camera; return c ? [c.position.x, c.position.y, c.position.z] : (window.kesarganjStatus?.().pose || [60, 110, 2]); }
  function novelty(id, now) { const t = O.seen[id]; return t ? Math.min(1, (now - t) / 75) : 1; }
  function findMoment(now, dt) {
    const e = eye(), cands = [];
    for (const s of O.subjects) speedOf(s, now);
    const near = O.subjects.filter((s) => Math.hypot(P(s).x - e[0], P(s).y - e[1]) < 70);
    // village-mind meetings
    for (const ev of (window.__kesarganjMind?.events || []).slice(-12)) {
      if (!ev.pos || now - ev.t > (ev.dur || 6) - 1) continue;
      if (ev.type !== 'chat' && ev.type !== 'gossip' && ev.type !== 'argue') continue;
      const a = O.subjects.find((s) => s.o === window.__kesarganjMind.minds.find((m) => m.id === ev.a)?.p.holder);
      const b = O.subjects.find((s) => s.o === window.__kesarganjMind.minds.find((m) => m.id === ev.b)?.p.holder);
      if (a && b) cands.push({ kind: 'conversation', a, b, score: (ev.type === 'argue' ? 12 : 10) * novelty(a.id, now), label: `${ev.type}: ${ev.a} & ${ev.b}` });
    }
    // pairs
    const people = near.filter((s) => s.kind === 'person');
    for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) {
      const a = people[i], b = people[j], d = Math.hypot(P(a).x - P(b).x, P(a).y - P(b).y);
      if (d < 2.6 && Math.abs(P(a).z - P(b).z) < 1) cands.push({ kind: 'conversation', a, b, score: (5 + (a.v + b.v > 0.4 ? 2 : 0)) * Math.min(novelty(a.id, now), novelty(b.id, now)), label: 'two people' });
    }
    for (const s of people) if (s.v > 0.5) cands.push({ kind: 'walker', a: s, score: 2.5 * novelty(s.id, now), label: 'walker' });
    for (const s of near) if (s.kind === 'vehicle' && s.v > 1.5) cands.push({ kind: 'vehicle', a: s, score: 4 * novelty(s.id, now), label: 'vehicle' });
    const tod = window.__kesarganjCycle?.getState?.().tod ?? 12;
    if ((tod > 16.8 && tod < 19) || (tod > 5.5 && tod < 7.2)) cands.push({ kind: 'landscape', score: 3 * novelty('land', now), label: 'the light' });
    if (!cands.length && people.length) { const s = people[Math.floor((now * 7) % people.length)]; cands.push({ kind: 'portrait', a: s, score: 1, label: 'portrait' }); }
    cands.push({ kind: 'landscape', score: 0.5 * novelty('land', now), label: 'the town' });
    cands.sort((x, y) => y.score - x.score);
    return cands[0];
  }
  // setups: { name, dur, mm, pos(), look() } evaluated every frame (subjects move)
  function coverage(m) {
    const V = (x, y, z) => new THREE_.Vector3(x, y, z);
    const chest = (s) => V(P(s).x, P(s).y, P(s).z + 1.3), face = (s) => V(P(s).x, P(s).y, P(s).z + 1.55);
    const fwd = (s) => { const y = s.o.rotation.z; return [Math.cos(y), Math.sin(y)]; };
    if (m.kind === 'conversation') {
      const A = m.a, B = m.b;
      const mid = () => chest(A).lerp(chest(B), 0.5);
      const line = () => { const d = [P(B).x - P(A).x, P(B).y - P(A).y]; const L = Math.hypot(...d) || 1; return [d[0] / L, d[1] / L]; };
      const side = (Math.floor(performance.now() / 1000 / 47) % 2) ? 1 : -1;          // one side of the line per moment
      const n = () => { const l = line(); return [-l[1] * side, l[0] * side]; };
      return [
        { name: 'establishing', dur: 4.0, mm: 24, pos: () => { const c = mid(), k = n(); return V(c.x + k[0] * 11 - line()[0] * 3, c.y + k[1] * 11 - line()[1] * 3, c.z + 2.6); }, look: mid },
        { name: 'two-shot', dur: 4.5, mm: 35, pos: () => { const c = mid(), k = n(); return V(c.x + k[0] * 4.2, c.y + k[1] * 4.2, c.z + 0.2); }, look: mid },
        { name: 'over B on A', dur: 3.4, mm: 50, pos: () => { const l = line(), k = n(), b = face(B); return V(b.x + l[0] * 0.7 + k[0] * 0.4, b.y + l[1] * 0.7 + k[1] * 0.4, b.z - 0.02); }, look: () => face(A) },
        { name: 'over A on B', dur: 3.4, mm: 50, pos: () => { const l = line(), k = n(), a = face(A); return V(a.x - l[0] * 0.7 + k[0] * 0.4, a.y - l[1] * 0.7 + k[1] * 0.4, a.z - 0.02); }, look: () => face(B) },
        { name: 'reaction', dur: 2.6, mm: 85, pos: () => { const l = line(), k = n(), b = face(B); return V(b.x - l[0] * 2.4 + k[0] * 1.2, b.y - l[1] * 2.4 + k[1] * 1.2, b.z); }, look: () => face(B) },
      ];
    }
    if (m.kind === 'walker' || m.kind === 'portrait') {
      const A = m.a;
      return [
        { name: 'side track', dur: 5.5, mm: 35, follow: 0.9, pos: () => { const f = fwd(A), c = chest(A); return V(c.x - f[1] * 3.6 + f[0] * 0.8, c.y + f[0] * 3.6 + f[1] * 0.8, c.z + 0.1); }, look: () => chest(A) },
        { name: 'long lens', dur: 4.5, mm: 85, pos: () => { const f = fwd(A), c = chest(A); return V(c.x + f[0] * 13 + f[1] * 2, c.y + f[1] * 13 - f[0] * 2, c.z + 0.3); }, look: () => chest(A) },
        { name: 'close', dur: 3.0, mm: 65, pos: () => { const f = fwd(A), c = face(A); return V(c.x + f[0] * 2.3 - f[1] * 0.6, c.y + f[1] * 2.3 + f[0] * 0.6, c.z); }, look: () => face(A) },
      ];
    }
    if (m.kind === 'vehicle') {
      const A = m.a; let anchor = null;
      return [{ name: 'roadside pan', dur: 6.0, mm: 45, pos: () => { if (!anchor) { const f = fwd(A); anchor = V(P(A).x + f[0] * 12 - f[1] * 5, P(A).y + f[1] * 12 + f[0] * 5, P(A).z + 1.5); } return anchor; }, look: () => V(P(A).x, P(A).y, P(A).z + 1.0) }];
    }
    const e = eye(); const t0 = performance.now() / 1000;
    return [{ name: 'high pan', dur: 8.0, mm: 20, pos: () => V(e[0] + 18, e[1] - 18, e[2] + 12), look: () => { const a = (performance.now() / 1000 - t0) * 0.05; return V(e[0] + Math.cos(a) * 30, e[1] + Math.sin(a) * 30, e[2]); } }];
  }
  function clear(pos, look) {
    if (!solids.length) return true;
    const d = look.clone().sub(pos), L = d.length(); ray.set(pos, d.normalize()); ray.far = Math.max(0.1, L - 0.6);
    return ray.intersectObjects(solids, false).length === 0;
  }
  function solve(setup) {
    const look = setup.look(), base = setup.pos();
    if (clear(base, look)) return { dAng: 0, dz: 0 };
    for (const dz of [0, 1.2, 2.5]) for (const ang of [25, -25, 50, -50, 80, -80]) {
      const p = rot(base, look, ang * D2R); p.z += dz; if (clear(p, look)) return { dAng: ang * D2R, dz };
    }
    return { dAng: 0, dz: 3.5 };
  }
  function rot(p, c, a) { const x = p.x - c.x, y = p.y - c.y; return new THREE_.Vector3(c.x + x * Math.cos(a) - y * Math.sin(a), c.y + x * Math.sin(a) + y * Math.cos(a), p.z); }
  function cut(now, setup) {
    O.setup = setup; O.cutAt = now; O.adj = solve(setup); O.cam = null;
    O.log.push({ t: +now.toFixed(1), moment: O.moment.label, setup: setup.name, mm: setup.mm });
    if (O.log.length > 300) O.log.splice(0, O.log.length - 300);
  }
  function update(time, dt) {
    if (!O.on || window.__kesarganjFilm?.active) return;
    const now = performance.now() / 1000;
    if (now > O.scanAt) { O.scanAt = now + 3; scanSubjects(); }
    if (!O.moment || now > O.scoreAt) {
      O.scoreAt = now + 0.5;
      const m = findMoment(now, Math.max(dt, 0.016));
      const holding = O.moment && O.setup && now - O.cutAt < 2.5;
      if (m && (!O.moment || (!holding && m.score > O.moment.score * 1.6 && m.label !== O.moment.label))) {
        O.moment = m; O.plan = coverage(m); O.setupIdx = 0; cut(now, O.plan[0]);
        for (const s of [m.a, m.b]) if (s) O.seen[s.id] = now; if (m.kind === 'landscape') O.seen.land = now;
      }
    }
    if (!O.setup) return;
    if (now - O.cutAt > O.setup.dur) {
      O.setupIdx++;
      if (O.setupIdx >= O.plan.length) { O.moment.score *= 0.3; O.moment = null; O.scoreAt = 0; return; }
      cut(now, O.plan[O.setupIdx]);
    }
    const look = O.setup.look();
    let pos = O.setup.pos(); if (O.adj.dAng) pos = rot(pos, look, O.adj.dAng); pos.z += O.adj.dz;
    if (!O.cam) O.cam = { pos: pos.clone(), look: look.clone() };
    const k = 1 - Math.exp(-(O.setup.follow ? 4 : 2.2) * Math.max(dt, 0.001));
    O.cam.pos.lerp(pos, k); O.cam.look.lerp(look, 1 - Math.exp(-6 * Math.max(dt, 0.001)));
    const d = O.cam.look.clone().sub(O.cam.pos);
    const yaw = Math.atan2(d.y, d.x), tilt = Math.atan2(d.z, Math.hypot(d.x, d.y));
    window.__kesarganjCycle?.setCameraOverride?.({ pose: [O.cam.pos.x, O.cam.pos.y, O.cam.pos.z], yaw, tilt, fov: vfovFor(O.setup.mm) });
  }
  function start() { O.on = true; O.moment = null; O.setup = null; O.scoreAt = 0; kgStudio?.setState?.('operator', true); kgStudio?.toast?.('Auto-film on: the operator is looking for moments'); }
  function stop() { O.on = false; O.setup = null; window.__kesarganjCycle?.setCameraOverride?.(null); kgStudio?.setState?.('operator', false); }
  (window.__kesarganjFrameHooks = window.__kesarganjFrameHooks || []).push({
    name: 'kesarganj-operator',
    init(sc) { scene = sc; THREE_ = THREE; ray = new THREE.Raycaster(); if (qs.get('operator') === '1') setTimeout(start, 1500); },
    update(time, dt) { try { update(time, dt); } catch (e) { console.error('[operator]', e); stop(); } },
  });
  Object.assign(O, { start, stop });
  window.__kesarganjOperator = O;
  if (typeof kgStudio === 'object') kgStudio.add({ id: 'operator', label: '🎥 Auto-film', title: 'An operator finds moments in the town and films them', toggle: true, state: false, onClick() { if (O.on) stop(); else start(); return O.on; } });
})();
