// Village life: the town's residents get a day plan, a memory stream and relationships, so their
// meetings and stories happen on their own (after Park et al., "Generative Agents: Interactive
// Simulacra of Human Behavior", UIST 2023, arXiv:2304.03442: memory stream, retrieval by recency,
// importance and relevance, daily reflection, plans; here deterministic, with an optional LLM hook).
//
//  * Each resident of roam-life.mjs gets a persona: home, work, hours, temper, sociability, and
//    starting memories from the आईना story. The day plan is driven by the town clock.
//  * Walking uses the town's walk field (foot-data: real supports and wall edges) with A*, so people
//    go round houses and through lanes. Arrival hands the person back to roam-life as standing.
//  * Meetings: two residents close together greet, chat, gossip (a memory moves from speaker to
//    listener, as rumours do) or argue (low affinity, hot temper). Each meeting is remembered by both,
//    shifts their affinity and is posted on window.__kesarganjMind.events for the camera operator.
//  * Once per town day each resident reflects: the most important memories become beliefs, and
//    affinities drift back toward neutral. State persists in localStorage, so the town keeps growing.
//  * window.__kesarganjMind.llm = async (prompt) => text  replaces the line templates when set.
// On with the Studio "🧠 Village life" toggle or ?mind=1. Plain script module, packed after roam-life.

(function installVillageMind() {
  if (typeof window === 'undefined') return;
  const qs = new URLSearchParams(location.search);
  const STORE = 'kg-village-mind-v1';
  const M = {
    on: qs.get('mind') === '1' || localStorage.getItem('kg-mind-on') === '1', minds: [], events: [], day: 0, field: null, llm: null, saveAt: 0, ready: false,
  };
  // --------------------------------------------------------------------------------------------
  // personas for the roam-life residents (arch id -> persona)
  const PERSONA = {
    aaina_ramdin: { name: 'Ramdin', role: 'farmer', home: 'farmhouse.porch', work: 'field.strip', temper: 0.7, social: 0.35, speed: 0.95,
      plan: [[5.5, 'farmhouse.porch', 'wakes'], [6.5, 'field.strip', 'works the field'], [11.5, 'tapri.c', 'chai break'], [12.5, 'field.east', 'works the field'], [17.5, 'tapri.c', 'evening chai'], [19.0, 'farmhouse.porch', 'home']],
      memories: [['I pulled a man out of a crashed car on the ramp in the rain.', 9], ['The rich never look at people like me.', 7]] },
    aaina_ramdin_rich: { name: 'Ramdin Seth', role: 'landlord', home: 'haveli.porch', work: 'haveli.yard', temper: 0.85, social: 0.3, speed: 0.85,
      plan: [[7.0, 'haveli.porch', 'counts the ledger'], [10.0, 'bazaar.north', 'checks his shops'], [13.0, 'haveli.porch', 'rests'], [17.0, 'haveli.yard', 'watches the lane'], [20.0, 'haveli.porch', 'home']],
      memories: [['My car needs the spot in front of the house.', 6], ['Money earns respect in Kesarganj.', 7]] },
    aaina_seth_old: { name: 'Seth ji', role: 'old merchant', home: 'haveli.old', work: 'haveli.lane', temper: 0.25, social: 0.6, speed: 0.6,
      plan: [[6.5, 'haveli.old', 'morning prayer'], [8.0, 'tapri.c', 'reads the paper'], [11.0, 'haveli.lane', 'slow walk'], [16.0, 'temple.portico', 'evening aarti'], [19.0, 'haveli.old', 'home']],
      memories: [['A farmer saved my life after the crash, years ago.', 10], ['I never learned his name properly.', 6]] },
    aaina_seth: { name: 'Vikram Seth', role: 'merchant', home: 'farmhouse.car', work: 'hospital.front', temper: 0.5, social: 0.5, speed: 1.0,
      plan: [[8.0, 'farmhouse.yard', 'visits the farm'], [10.5, 'hospital.front', 'business in town'], [13.5, 'bazaar.c', 'buys supplies'], [18.0, 'farmhouse.car', 'leaves']],
      memories: [['The hospital owes its new wing to my donation.', 6]] },
    aaina_munna_tapri: { name: 'Munna', role: 'tea stall boy', home: 'tapri.keeper', work: 'tapri.keeper', temper: 0.3, social: 0.95, speed: 1.15,
      plan: [[5.0, 'tapri.keeper', 'lights the stove'], [14.0, 'bazaar.v2', 'buys milk and sugar'], [15.0, 'tapri.keeper', 'serves chai'], [21.0, 'tapri.keeper', 'closes up']],
      memories: [['Everyone tells me their news over chai.', 5], ['Sharma ji owes me for eleven cups.', 4]] },
    aaina_bhola_milkman: { name: 'Bhola', role: 'milkman', home: 'tapri.b', work: 'bazaar.south', temper: 0.45, social: 0.7, speed: 1.05,
      plan: [[5.0, 'tapri.b', 'delivers milk to the tapri'], [7.0, 'bazaar.south', 'delivers milk'], [9.0, 'haveli.lane', 'delivers milk'], [12.0, 'tapri.b', 'rests'], [17.0, 'ghat.top', 'washes the cans']],
      memories: [['Milk price will go up after Diwali.', 5], ['The new merchant pays late.', 4]] },
    aaina_sabziwali_aunty: { name: 'Sabziwali Aunty', role: 'vegetable seller', home: 'bazaar.aunty', work: 'bazaar.aunty', temper: 0.55, social: 0.85, speed: 0.8,
      plan: [[6.0, 'bazaar.aunty', 'sets up the stall'], [12.5, 'tapri.c', 'lunch chai'], [13.5, 'bazaar.aunty', 'sells vegetables'], [19.0, 'bazaar.aunty', 'packs up']],
      memories: [['Tomatoes came late from the mandi today.', 3], ['Kiran is saving for her daughter’s school fees.', 6]] },
    aaina_kiran_flowers: { name: 'Kiran', role: 'flower seller', home: 'bazaar.tailor', work: 'bazaar.tailor', temper: 0.2, social: 0.75, speed: 0.95,
      plan: [[5.5, 'temple.steps', 'brings marigolds to the temple'], [8.0, 'bazaar.tailor', 'sells garlands'], [16.5, 'temple.steps', 'evening garlands'], [19.0, 'bazaar.tailor', 'home']],
      memories: [['The pujari wants two hundred garlands for the festival.', 5]] },
    aaina_sharmaji_postman: { name: 'Sharma ji', role: 'postman', home: 'bazaar.north', work: 'bazaar.south', temper: 0.4, social: 0.8, speed: 1.1,
      plan: [[7.5, 'tapri.road', 'morning chai'], [8.5, 'bazaar.north', 'delivers letters'], [10.5, 'haveli.lane', 'delivers letters'], [12.0, 'farmhouse.yard', 'delivers a letter'], [14.0, 'hospital.door', 'delivers letters'], [17.0, 'tapri.road', 'evening chai']],
      memories: [['A letter came for Ramdin from the city.', 7], ['The hospital is hiring a ward boy.', 4]] },
  };
  const LINES = {
    greet: ['Namaste, {b}!', 'Ram Ram, {b}.', 'Arre {b}, kaise ho?', '{b}! Sab theek?'],
    reply: ['Sab badhiya, {a}.', 'Haan {a}, theek hai.', 'Bas chal raha hai, {a}.'],
    gossip: ['Suna, {b}? {m}', '{b}, ek baat batau? {m}', 'Kisi ko mat batana, {b}… {m}'],
    react: ['Sach mein?', 'Arre baap re!', 'Mujhe pata tha.', 'Kya baat hai!'],
    argue: ['{b}, tumne phir se wahi kiya!', 'Mujhse baat mat karo, {b}.', 'Sab jaante hain tum kya ho, {b}.'],
    back: ['Chillao mat, {a}!', 'Apna kaam dekho, {a}.', 'Tumse behtar hoon, {a}.'],
    smalltalk: { morning: 'Chai piyo, {b}, thand hai.', noon: 'Dhoop tez hai aaj, {b}.', evening: 'Din kaise gaya, {b}?', night: 'Ghar jaane ka waqt ho gaya, {b}.' },
  };
  // deterministic pseudo-random per key (stable across sessions; varied by day)
  function rnd(key) { let h = 2166136261; for (const ch of String(key) + ':' + M.day) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 100003) / 100003; }
  const pick = (arr, key) => arr[Math.floor(rnd(key) * arr.length) % arr.length];

  // --------------------------------------------------------------------------------------------
  // walk field + A*
  function loadField() {
    const el = document.getElementById('foot-data'); if (!el) return null;
    const g = JSON.parse(el.textContent);
    const unpack = (s) => Uint8Array.from(atob(s), (v) => v.charCodeAt(0));
    const h = unpack(g.heights), edges = unpack(g.edges);
    const dv = new DataView(h.buffer);
    return { g, w: g.w, hgt: g.h, edges, z: (k) => dv.getInt16(k * 2, true) / 100,
      cell(x, y) { const i = Math.round((x - g.x) / g.cell), j = Math.round((y - g.y) / g.cell); return i < 0 || j < 0 || i >= g.w || j >= g.h ? -1 : j * g.w + i; },
      xy(k) { return [g.x + (k % g.w) * g.cell, g.y + Math.floor(k / g.w) * g.cell]; } };
  }
  function nearestWalkable(F, x, y, r = 3) {
    const k0 = F.cell(x, y); if (k0 >= 0 && F.edges[k0]) return k0;
    const n = Math.ceil(r / F.g.cell); let best = -1, bd = Infinity;
    for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) {
      const k = k0 + dj * F.w + di; if (k < 0 || k >= F.edges.length || !F.edges[k]) continue;
      const d = di * di + dj * dj; if (d < bd) { bd = d; best = k; }
    }
    return best;
  }
  function astar(F, from, to, maxExpand = 160000) {
    const a = nearestWalkable(F, from[0], from[1]), b = nearestWalkable(F, to[0], to[1]);
    if (a < 0 || b < 0) return null;
    const W = F.w, N = F.edges.length;
    const gS = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const heap = [], push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const bx = b % W, by = Math.floor(b / W), hfn = (k) => Math.hypot(k % W - bx, Math.floor(k / W) - by);
    gS[a] = 0; push(a, hfn(a));
    // edges bits: 1 = +x open, 2 = -x, 4 = +y, 8 = -y (foot.mjs)
    const steps = [[1, 1, 1], [-1, 2, 1], [W, 4, 1], [-W, 8, 1]];
    let n = 0;
    while (heap.length && n++ < maxExpand) {
      const [, k] = pop(); if (closed[k]) continue; closed[k] = 1;
      if (k === b) break;
      const e = F.edges[k];
      for (const [d, bit] of steps) {
        if (!(e & bit)) continue;
        const nk = k + d; if (nk < 0 || nk >= N || closed[nk] || !F.edges[nk]) continue;
        if (Math.abs(F.z(nk) - F.z(k)) > 0.35) continue;
        const g2 = gS[k] + 1; if (g2 < gS[nk]) { gS[nk] = g2; came[nk] = k; push(nk, g2 + hfn(nk)); }
      }
    }
    if (came[b] < 0 && a !== b) return null;
    const cells = []; for (let k = b; k >= 0 && k !== a; k = came[k]) cells.push(k); cells.push(a); cells.reverse();
    // string-pull: keep a point only when the straight segment would leave walkable cells
    const ok = (p, q) => { const [x0, y0] = F.xy(p), [x1, y1] = F.xy(q); const L = Math.hypot(x1 - x0, y1 - y0), n2 = Math.ceil(L / (F.g.cell * 0.5)); let last = p;
      for (let i = 1; i <= n2; i++) { const u = i / n2, k = F.cell(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u); if (k < 0 || !F.edges[k] || Math.abs(F.z(k) - F.z(last)) > 0.35) return false; last = k; } return true; };
    const keep = [cells[0]]; let i = 0;
    while (i < cells.length - 1) { let j = Math.min(cells.length - 1, i + 48); while (j > i + 1 && !ok(cells[i], cells[j])) j--; keep.push(cells[j]); i = j; }
    return keep.map((k) => { const [x, y] = F.xy(k); return [x, y, F.z(k)]; });
  }
  function bakeRoute(pts) {          // roam-life route format: { pts: [{x, y, z, s}], len }
    const out = []; let s = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay, az] = pts[i], [bx, by, bz] = pts[i + 1], L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / 0.5));
      for (let k = i ? 1 : 0; k <= n; k++) { const u = k / n, x = ax + (bx - ax) * u, y = ay + (by - ay) * u; if (out.length) s += Math.hypot(x - out[out.length - 1].x, y - out[out.length - 1].y);
        const kk = M.field.cell(x, y); out.push({ x, y, z: kk >= 0 ? M.field.z(kk) : az + (bz - az) * u, s }); }
    }
    return { pts: out, len: s };
  }
  function placeXY(name) {
    const [pl, sp] = String(name).split('.');
    const P = typeof KG_PLACES === 'object' ? KG_PLACES[pl] : null; if (!P) return null;
    if (sp && P.spots[sp]) return P.spots[sp];
    if (sp === 'c' || !sp) return P.c;
    return P.c;
  }

  // --------------------------------------------------------------------------------------------
  // minds
  function load() { try { return JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { return null; } }
  function save() {
    const data = { day: M.day, minds: M.minds.map((m) => ({ id: m.id, memory: m.memory.slice(-40), beliefs: m.beliefs, rel: m.rel })) };
    try { localStorage.setItem(STORE, JSON.stringify(data)); } catch (e) { /* quota */ }
  }
  function remember(m, text, importance, kind = 'obs', who = null) {
    m.memory.push({ t: clockHours(), day: M.day, text, importance, kind, who });
    if (m.memory.length > 60) m.memory.splice(0, m.memory.length - 60);
  }
  function build() {
    const RL = window.__kesarganjRoamLife; if (!RL || !RL.people.length) return false;
    M.field = M.field || loadField(); if (!M.field) return false;
    const saved = load();
    M.day = saved?.day || 0;
    for (const p of RL.people) {
      const arch = p.spec.arch, per = PERSONA[arch]; if (!per) continue;
      const prev = saved?.minds?.find((x) => x.id === arch);
      const m = { id: arch, p, per, name: per.name, memory: prev?.memory || [], beliefs: prev?.beliefs || [], rel: prev?.rel || {}, goal: null, state: 'idle', busyUntil: 0, lastTalk: {}, line: '' };
      if (!prev) for (const [text, imp] of per.memories) remember(m, text, imp, 'seed');
      M.minds.push(m);
    }
    // first acquaintance: everyone knows everyone a little; the आईना story sets a few edges
    for (const a of M.minds) for (const b of M.minds) if (a !== b && a.rel[b.id] === undefined) a.rel[b.id] = 0.1 + 0.2 * rnd(a.id + b.id);
    const set = (x, y, v) => { const a = M.minds.find((m) => m.id === x); if (a && a.rel[y] !== undefined && !load()) a.rel[y] = v; };
    set('aaina_ramdin', 'aaina_seth', -0.3); set('aaina_ramdin_rich', 'aaina_seth_old', -0.4); set('aaina_seth_old', 'aaina_ramdin_rich', 0.2);
    set('aaina_munna_tapri', 'aaina_sharmaji_postman', 0.6); set('aaina_sabziwali_aunty', 'aaina_kiran_flowers', 0.7);
    M.ready = true;
    return true;
  }
  function clockHours() { const s = window.__kesarganjCycle?.getState?.(); return s ? s.tod : 12; }
  function planNow(m, tod) {
    let cur = m.per.plan[m.per.plan.length - 1];
    for (const step of m.per.plan) if (tod >= step[0]) cur = step;
    return cur;
  }
  function goTo(m, target, why) {
    const p = m.p; const here = p.holder.position;
    const to = placeXY(target); if (!to) return false;
    // a free spot: spread people who share a place
    const others = M.minds.filter((o) => o !== m && o.goal && o.goal.target === target).length;
    const off = others ? [Math.cos(others * 2.1) * 0.9, Math.sin(others * 2.1) * 0.9] : [0, 0];
    const dest = [to[0] + off[0], to[1] + off[1]];
    if (Math.hypot(dest[0] - here.x, dest[1] - here.y) < 0.8) { m.goal = { target, why, arrived: true, face: to }; return true; }
    const path = astar(M.field, [here.x, here.y], dest);
    if (!path || path.length < 2) { m.goal = { target, why, failed: true }; return false; }
    const R = bakeRoute(path);
    delete p.pos; p.R = R; p.s = 0; p.dir = 1; p.wait = 0;
    p.spec = { ...p.spec, speed: m.per.speed, pause: 1e9 };
    m.goal = { target, why, arrived: false, face: placeXY(target.split('.')[0]) || to, len: R.len };
    m.state = 'walking';
    M.events.push({ t: performance.now() / 1000, type: 'depart', a: m.id, to: target, why });
    return true;
  }
  function arrive(m) {
    const p = m.p, h = p.holder.position;
    p.R = null; p.pos = [h.x, h.y, h.z];
    const f = m.goal.face; if (f) p.yaw = Math.atan2(f[1] - h.y, f[0] - h.x);
    m.goal.arrived = true; m.state = 'idle';
    remember(m, `Went to ${m.goal.target.split('.')[0]} (${m.goal.why}).`, 2, 'act');
    M.events.push({ t: performance.now() / 1000, type: 'arrive', a: m.id, at: m.goal.target, pos: [h.x, h.y, h.z] });
  }
  function talkClip(m) {
    if (m.talk !== undefined) return m.talk;
    const kit = window.__kesarganjActorKit; const arch = kit?.humanPool?.find((a) => (a.meta?.id ?? a.id) === m.id);
    const clip = arch?.gltf?.animations?.find((c) => /talk/i.test(c.name));
    m.talk = clip ? m.p.mixer.clipAction(clip) : null;
    if (m.talk) { m.talk.play(); m.talk.setEffectiveWeight(0); }
    return m.talk;
  }
  function topMemory(m, notAbout) {
    const now = M.day * 24 + clockHours();
    const score = (x) => x.importance * 0.6 + 4 / (1 + Math.max(0, now - (x.day * 24 + x.t)) / 6);
    const c = m.memory.filter((x) => x.kind !== 'act' && x.who !== notAbout).sort((x, y) => score(y) - score(x));
    return c[0] || null;
  }
  async function say(m, text) {
    if (M.llm) { try { text = String(await M.llm(`You are ${m.name}, ${m.per.role} in the Indian village Kesarganj. In one short Hinglish line, say: ${text}`)).slice(0, 140); } catch (e) { /* keep template */ } }
    m.line = text; m.lineAt = performance.now() / 1000;
    const eye = window.kesarganjStatus?.().pose; const h = m.p.holder.position;
    if (!eye || Math.hypot(eye[0] - h.x, eye[1] - h.y) < 26 || window.__kesarganjOperator?.on) kgStudio?.toast?.(`${m.name}: ${text}`, 3.2, true);
  }
  function meet(a, b, now) {
    const key = [a.id, b.id].sort().join('|');
    if ((M.lastMeet?.[key] || 0) > now - 140) return;
    (M.lastMeet = M.lastMeet || {})[key] = now;
    const aff = (a.rel[b.id] + b.rel[a.id]) / 2;
    const tod = clockHours(), part = tod < 11 ? 'morning' : tod < 16 ? 'noon' : tod < 20 ? 'evening' : 'night';
    let type = 'chat';
    if (aff < -0.15 && rnd(key + now.toFixed(0)) < 0.5 + (a.per.temper + b.per.temper) / 4) type = 'argue';
    else if (rnd(key + 'g' + Math.floor(now)) < 0.55) type = 'gossip';
    const dur = type === 'argue' ? 7 : type === 'gossip' ? 9 : 6;
    for (const [x, y] of [[a, b], [b, a]]) {
      x.state = 'talking'; x.busyUntil = now + dur; x.with = y.id;
      const h = x.p.holder.position, o = y.p.holder.position; x.p.yaw = Math.atan2(o.y - h.y, o.x - h.x);
      if (x.p.R) { x.p.R = null; x.p.pos = [h.x, h.y, h.z]; if (x.goal) x.goal.paused = true; }
    }
    const fill = (s, A, B, mem) => s.replace('{a}', A.name).replace('{b}', B.name).replace('{m}', mem || '');
    const script = [];
    if (type === 'argue') { script.push([a, fill(pick(LINES.argue, key + 'x'), a, b)]); script.push([b, fill(pick(LINES.back, key + 'y'), a, b)]); }
    else {
      script.push([a, fill(pick(LINES.greet, key), a, b)]); script.push([b, fill(pick(LINES.reply, key + 'r'), a, b)]);
      if (type === 'gossip') {
        const mem = topMemory(a, b.id);
        if (mem) {
          const told = mem.text.replace(/^I /, a.name + ' ').replace(/\bmy\b/gi, a.name + "'s");
          script.push([a, fill(pick(LINES.gossip, key + 'm'), a, b, told)]); script.push([b, pick(LINES.react, key + 'q')]);
          remember(b, `${a.name} told me: ${told}`, Math.max(2, mem.importance - 1), 'heard', a.id);
        }
      } else script.push([a, fill(LINES.smalltalk[part], a, b)]);
    }
    script.forEach(([who, line], i) => setTimeout(() => say(who, line), 400 + i * 1900));
    const d = type === 'argue' ? -0.15 : type === 'gossip' ? 0.06 : 0.04;
    a.rel[b.id] = Math.max(-1, Math.min(1, a.rel[b.id] + d)); b.rel[a.id] = Math.max(-1, Math.min(1, b.rel[a.id] + d));
    remember(a, `${type === 'argue' ? 'Argued with' : 'Talked with'} ${b.name} at the ${nearPlace(a.p.holder.position)}.`, type === 'argue' ? 6 : 3, 'meet', b.id);
    remember(b, `${type === 'argue' ? 'Argued with' : 'Talked with'} ${a.name} at the ${nearPlace(b.p.holder.position)}.`, type === 'argue' ? 6 : 3, 'meet', a.id);
    const h = a.p.holder.position, o = b.p.holder.position;
    M.events.push({ t: now, type, a: a.id, b: b.id, pos: [(h.x + o.x) / 2, (h.y + o.y) / 2, (h.z + o.z) / 2], dur });
    if (M.events.length > 200) M.events.splice(0, M.events.length - 200);
  }
  function nearPlace(p) {
    let best = 'lane', bd = Infinity;
    for (const [k, P] of Object.entries(typeof KG_PLACES === 'object' ? KG_PLACES : {})) { const d = Math.hypot(P.c[0] - p.x, P.c[1] - p.y); if (d < bd) { bd = d; best = k; } }
    return bd < 20 ? best : 'lanes';
  }
  function reflect() {
    for (const m of M.minds) {
      const top = m.memory.filter((x) => x.day === M.day).sort((x, y) => y.importance - x.importance).slice(0, 3);
      if (top.length) m.beliefs.push({ day: M.day, text: top.map((x) => x.text).join(' ') });
      if (m.beliefs.length > 12) m.beliefs.splice(0, m.beliefs.length - 12);
      for (const k in m.rel) m.rel[k] *= 0.95;
    }
    M.day++; save();
  }
  let lastTod = null, socialAt = 0;
  function update(dt) {
    if (!M.on || window.__kesarganjFilm?.active) return;
    if (!M.ready && !build()) return;
    const now = performance.now() / 1000, tod = clockHours();
    if (lastTod !== null && tod < lastTod - 12) reflect();
    lastTod = tod;
    let budget = 1;                                   // at most one new route per frame (A* cost)
    for (const m of M.minds) {
      const p = m.p;
      if (m.state === 'talking') {
        const tk = talkClip(m); if (tk) { tk.setEffectiveWeight(0.85); p.idle?.setEffectiveWeight(0.15); }
        if (now >= m.busyUntil) { m.state = 'idle'; if (tk) tk.setEffectiveWeight(0); if (m.goal && m.goal.paused) { m.goal.paused = false; m.goal.target = null; } }
        continue;
      }
      if (m.state === 'walking' && p.R && p.s >= p.R.len - 0.05) arrive(m);
      // the day plan (or a social visit while the clock is paused)
      const step = planNow(m, tod);
      if (budget > 0 && (!m.goal || (m.goal.target !== step[1] && !m.visit && m.state !== 'walking'))) { budget--; goTo(m, step[1], step[2]); }
      if (budget > 0 && m.visit && now > m.visit.until) { budget--; m.visit = null; goTo(m, step[1], step[2]); }
    }
    // social visits keep the town moving when the clock is paused
    if (now > socialAt && M.minds.length) {
      socialAt = now + 35 + 40 * rnd('s' + Math.floor(now));
      const idle = M.minds.filter((m) => m.state === 'idle');
      const m = idle[Math.floor(rnd('v' + Math.floor(now)) * idle.length)];
      if (m && rnd(m.id + Math.floor(now)) < m.per.social) {
        const friend = Object.entries(m.rel).sort((x, y) => y[1] - x[1])[Math.floor(rnd('f' + now) * 3)];
        const f = friend && M.minds.find((o) => o.id === friend[0]);
        if (f) { const h = f.p.holder.position; const pl = nearPlace(h); m.visit = { until: now + 90, who: f.id }; goTo(m, pl === 'lanes' ? m.per.home : pl, 'visits ' + f.name); }
      }
    }
    // meetings
    for (let i = 0; i < M.minds.length; i++) for (let j = i + 1; j < M.minds.length; j++) {
      const a = M.minds[i], b = M.minds[j]; if (a.state === 'talking' || b.state === 'talking') continue;
      const h = a.p.holder.position, o = b.p.holder.position;
      if (Math.hypot(h.x - o.x, h.y - o.y) < 2.4 && Math.abs(h.z - o.z) < 1) meet(a, b, now);
    }
    if (now > M.saveAt) { M.saveAt = now + 30; save(); }
  }

  (window.__kesarganjFrameHooks = window.__kesarganjFrameHooks || []).push({ name: 'kesarganj-village-mind', update(time, dt) { try { update(dt); } catch (e) { console.error('[village-mind]', e); M.on = false; } } });
  function diaries() {
    kgStudio.openPanel('Village diaries', (el) => {
      const pre = document.createElement('pre'); pre.style.maxHeight = '70dvh';
      const draw = () => {
        pre.textContent = M.minds.map((m) => {
          const rel = Object.entries(m.rel).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${(M.minds.find((x) => x.id === k) || {}).name}:${v.toFixed(2)}`).join('  ');
          return `${m.name} (${m.per.role}) - ${m.state}${m.goal ? ' → ' + m.goal.target + ' (' + m.goal.why + ')' : ''}\n  ${m.line ? '“' + m.line + '”\n  ' : ''}remembers: ${m.memory.slice(-3).map((x) => x.text).join(' | ')}\n  ${m.beliefs.length ? 'believes: ' + m.beliefs[m.beliefs.length - 1].text + '\n  ' : ''}feels: ${rel}`;
        }).join('\n\n') || 'Village life is off, or the residents have not loaded yet.';
      };
      draw(); const iv = setInterval(() => { if (!document.body.contains(pre) || el.hidden) clearInterval(iv); else draw(); }, 1000);
      el.appendChild(pre);
    });
  }
  if (typeof kgStudio === 'object') {
    kgStudio.add({ id: 'mind', label: '🧠 Village life', title: 'Residents follow day plans, meet, gossip and remember', toggle: true, state: M.on,
      onClick() { M.on = !M.on; localStorage.setItem('kg-mind-on', M.on ? '1' : '0'); kgStudio.toast(M.on ? 'Village life on: residents follow their day plans' : 'Village life off'); return M.on; } });
    kgStudio.add({ id: 'diaries', label: '📓 Diaries', title: 'What each resident is doing, remembers and feels', onClick: diaries });
  }
  window.__kesarganjMind = M;
  Object.assign(M, { astar: (a, b) => (M.field = M.field || loadField()) && astar(M.field, a, b), reflect, save, personas: PERSONA });
})();
