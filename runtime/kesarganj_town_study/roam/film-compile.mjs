// Shot compiler: a scene written in plain words, a scene spec, or a dark/vset shot file becomes a
// film-director script (marks, actor timelines on one clock, covered by grammar-chosen shots).
//
//   Plain words (one line each; "&" at the start runs a line together with the previous one):
//     title: Chai before the bus
//     place: tapri            time: morning          weather: clear        mood: warmth 0.7
//     cast: munna = munna_tapri @ tapri.keeper, sharma = sharmaji_postman
//     sharma walks to tapri
//     munna says "Chai, Sharma ji?" to sharma
//     & sharma smiles
//     sharma says "Haan, ek cutting." (2.5s)
//     munna gives to sharma
//     sharma does wave                      (any motion-transplant clip: do <clip>)
//   Spec: { title, place, tod, weather, beat, intensity, cast: [{ id, arch, at }], action: [{ who, do, ... }] }
//   vset: a dark/vset shot JSON ({ beat, intensity, time_of_day, perform: [...], camera: {...} }).
//
// Places are named spots of the real town (KG_PLACES); "tapri.keeper" is a named spot, "tapri" puts
// each actor on a free spot of the place. Camera grammar follows dark/vset grammar.py: the beat and
// its intensity choose lens, height, move, dutch and grade; dialogue is covered with over-the-shoulder
// singles that keep to one side of the line (180-degree rule).
// Plain script module (no import/export), packed after film-director.mjs.

const KG_PLACES = {
  tapri:     { c: [71.2, 96.4], spots: { keeper: [71.7, 94.6], a: [71.0, 96.6], b: [72.7, 96.5], c: [69.6, 96.1], road: [66.0, 99.0] }, look: [71.7, 94.6] },
  bazaar:    { c: [57.6, 118.8], spots: { aunty: [56.4, 118.4], tailor: [58.1, 118.8], north: [57.7, 125.0], south: [57.6, 112.2], v1: [56.0, 117.0], v2: [59.3, 119.5] } },
  ghat:      { c: [67.0, 59.0], spots: { lane: [60.55, 65.4], top: [67.0, 59.0], edge: [70.4, 56.25], jetty: [74.6, 52.4], steps: [72.6, 54.5] }, look: [80.0, 60.0] },
  farmhouse: { c: [63.0, 157.5], spots: { inside: [64.15, 161.55], porch: [64.0, 156.9], yard: [62.4, 157.0], car: [57.4, 162.2] } },
  field:     { c: [72.0, 173.6], spots: { strip: [70.3, 173.5], east: [75.4, 174.06], west: [67.0, 175.8], mill: [74.6, 166.0] } },
  ramp:      { c: [51.0, 175.5], spots: { bend: [56.0, 180.0], north: [47.0, 188.0], south: [55.5, 165.5] } },
  hospital:  { c: [52.5, 138.0], spots: { door: [52.0, 139.6], wait: [53.0, 141.6], front: [52.0, 134.2] } },
  haveli:    { c: [77.8, 99.6], spots: { porch: [79.3, 100.6], door: [79.4, 101.0], yard: [77.8, 99.6], lane: [70.0, 99.2], old: [76.6, 100.0] } },
  cottage:   { c: [51.9, 165.0], spots: { a: [51.3, 165.4], b: [52.6, 164.6], stoop: [52.4, 157.1] } },
  garden:    { c: [42.9, 129.4], spots: { a: [41.6, 128.2], b: [44.2, 130.6], c: [43.0, 129.0] } },
  temple:    { c: [127.6, 68.7], spots: { top: [127.55, 69.35], portico: [128.6, 66.0], steps: [125.0, 68.0] } },
  pond:      { c: [149.2, 107.6], spots: { bank: [149.2, 107.6], water: [155.0, 108.8] } },
};
const KG_PLACE_ALIAS = { 'tea stall': 'tapri', chai: 'tapri', 'tea': 'tapri', market: 'bazaar', bazar: 'bazaar', river: 'ghat', 'river ghat': 'ghat',
  farm: 'farmhouse', house: 'farmhouse', khet: 'field', wheat: 'field', road: 'ramp', highway: 'ramp', hospital: 'hospital', mandir: 'temple',
  'pakka house': 'haveli', mansion: 'haveli', lane: 'cottage', park: 'garden', bagicha: 'garden', 'watchtower': 'garden', talab: 'pond' };

// dark/vset grammar.py BEATS (lens mm, camera height m, framing, move, dutch deg, key side)
const KG_BEATS = {
  neutral: [35, 1.5, 0.55, 'static', 0, 1], tension: [50, 1.4, 0.7, 'push_in', 0, -1], confrontation: [40, 1.35, 0.8, 'handheld', 4, 1],
  intimacy: [85, 1.5, 0.95, 'push_in', 0, -1], isolation: [24, 2.6, 0.25, 'pull_out', 0, 1], release: [35, 1.6, 0.5, 'crane_up', 0, 1],
  dread: [28, 0.6, 0.6, 'push_in', 8, -1], awe: [18, 0.4, 0.35, 'orbit', 0, 1], comedy: [28, 1.5, 0.55, 'static', 0, 1],
  nostalgia: [35, 1.4, 0.45, 'push_in', 0, 1], grief_to_hope: [65, 1.3, 0.85, 'push_in', 0, -1], lostness: [50, 1.1, 0.6, 'handheld', 2, 1],
  warmth: [35, 1.2, 0.5, 'static', 0, -1], becoming: [40, 1.3, 0.55, 'track', 0, 1], reveal: [85, 1.2, 0.95, 'push_in', 0, -1],
  role_reversal: [50, 1.2, 0.65, 'orbit', 0, 1], peace: [50, 1.3, 0.6, 'slow_zoom', 0, -1],
};
const KG_MOOD_ALIAS = { happy: 'comedy', funny: 'comedy', warm: 'warmth', sad: 'grief_to_hope', tense: 'tension', angry: 'confrontation', fight: 'confrontation',
  love: 'intimacy', romantic: 'intimacy', lonely: 'isolation', alone: 'isolation', fear: 'dread', scary: 'dread', wonder: 'awe', calm: 'peace', memory: 'nostalgia' };
const KG_TOD = { dawn: 6.0, morning: 7.5, noon: 12.5, afternoon: 15.0, golden: 17.6, 'golden hour': 17.6, evening: 18.2, dusk: 18.6, twilight: 18.9, night: 21.0 };

function kgResolveBeat(beat, intensity = 0.6) {
  const n = KG_BEATS.neutral, b = KG_BEATS[beat] || n, t = Math.max(0, Math.min(1, intensity));
  const mix = (i) => n[i] + (b[i] - n[i]) * t;
  return { lens: mix(0), height: mix(1), framing: mix(2), move: t >= 0.25 ? b[3] : n[3], dutch: mix(4), side: b[5], amount: 0.15 + 0.35 * t };
}
// distance so a subject of height h spans `framing` of the frame height (Super 35, 16:9)
function kgDistanceFor(framing, mm, h = 1.7) {
  const sensorH = 24.89 * 9 / 16;                                 // Super 35 gate, 16:9
  const vfov = 2 * Math.atan(sensorH / (2 * mm));
  return (h / Math.max(framing, 0.05)) / (2 * Math.tan(vfov / 2));
}

// ---------------------------------------------------------------------------------------------
// Plain-words scene -> spec
const KG_VERBS = [
  [/^(?:walks?|goes|go|comes?|runs?|moves?|heads?)\s+(?:back\s+)?(?:to|towards|toward|into|up to)\s+(.+)$/, (m) => ({ do: 'walk', to: m[1] })],
  [/^(?:says?|tells?|asks?|replies|bolta|bolti|kehta|kehti)\s+["“](.+?)["”](?:\s+to\s+(\S+))?$/, (m) => ({ do: 'say', say: m[1], at: m[2] })],
  [/^(?:says?|tells?|asks?)\s+to\s+(\S+)\s+["“](.+?)["”]$/, (m) => ({ do: 'say', say: m[2], at: m[1] })],
  [/^(?:talks?|chats?|speaks?|gossips?|baat karta|baat karti)\s+(?:to|with)\s+(\S+)$/, (m) => ({ do: 'talk', at: m[1] })],
  [/^(?:looks?|stares?|glances?|watches?|dekhta|dekhti)\s+(?:at|towards)?\s*(.+)$/, (m) => ({ do: 'look', at: m[1] })],
  [/^(?:waves?)(?:\s+(?:at|to)\s+(\S+))?$/, (m) => ({ do: 'wave', at: m[1] })],
  [/^(?:does\s+)?namaste(?:\s+to\s+(\S+))?$/, (m) => ({ do: 'namaste', at: m[1] })],
  [/^(?:gives?|hands?|offers?)\s+(?:.*?\s+)?to\s+(\S+)$/, (m) => ({ do: 'give', at: m[1] })],
  [/^(?:takes?|receives?|accepts?)(?:\s+.*?)?\s+from\s+(\S+)$/, (m) => ({ do: 'receive', at: m[1] })],
  [/^(?:points?)\s+(?:at|to|towards)\s+(\S+)$/, (m) => ({ do: 'point', at: m[1] })],
  [/^(?:shouts?|yells?|scolds?|chillata|chillati)(?:\s+at\s+(\S+))?$/, (m) => ({ do: 'shout', at: m[1], face: 'angry' })],
  [/^(?:sits?|sits down|baithta|baithti)(?:\s+.*)?$/, () => ({ do: 'mocap', clip: 'sit_down', hold: true })],
  [/^(?:picks up|picks something up|bends down)(?:\s+.*)?$/, () => ({ do: 'mocap', clip: 'pick_up' })],
  [/^(?:stretches)(?:\s+.*)?$/, () => ({ do: 'mocap', clip: 'stretch' })],
  [/^(?:feeds?)(?:\s+.*)?$/, () => ({ do: 'mocap', clip: 'sit_feed' })],
  [/^(?:folds? (?:his |her |their )?arms)$/, () => ({ do: 'fold' })],
  [/^(?:drinks?|sips?)(?:\s+.*)?$/, () => ({ do: 'drink' })],
  [/^(?:salutes?)(?:\s+.*)?$/, () => ({ do: 'salute' })],
  [/^(?:waits?|stands?|pauses?|ruk(?:ta|ti))(?:\s+.*)?$/, () => ({ do: 'idle' })],
  [/^does\s+(\S+)$/, (m) => ({ do: 'mocap', clip: m[1] })],
  [/^(smiles?|laughs?|frowns?|cries|is sad|is angry|is proud|is tired|is worried|is ashamed)$/, (m) => ({ do: 'idle', face: m[1] })],
];
const KG_FACE = { smile: 'smile', smiles: 'smile', laugh: 'smile', laughs: 'smile', frown: 'worried', frowns: 'worried', cries: 'worried', 'is sad': 'worried',
  'is angry': 'angry', 'is proud': 'proud', 'is tired': 'tired', 'is worried': 'worried', 'is ashamed': 'ashamed',
  angrily: 'angry', sadly: 'worried', happily: 'smile', proudly: 'proud', softly: 'calm', tiredly: 'tired', nervously: 'worried', coldly: 'scorn', warmly: 'smile' };

function kgParseScene(text) {
  const spec = { title: 'Untitled scene', place: 'tapri', cast: [], action: [] };
  for (let raw of String(text).split(/\n/)) {
    let line = raw.replace(/#.*$/, '').trim(); if (!line) continue;
    const head = /^(title|place|time|tod|weather|mood|beat|palette|grade|cast|town|props?)\s*:\s*(.+)$/i.exec(line);
    if (head) {
      const k = head[1].toLowerCase(), v = head[2].trim();
      if (k === 'title') spec.title = v;
      else if (k === 'place') spec.place = v.toLowerCase();
      else if (k === 'time' || k === 'tod') spec.tod = isFinite(+v) ? +v : v.toLowerCase();
      else if (k === 'weather') spec.weather = v.toLowerCase();
      else if (k === 'mood' || k === 'beat') { const [b, i] = v.toLowerCase().split(/\s+/); spec.beat = KG_MOOD_ALIAS[b] || b; if (i) spec.intensity = +i; }
      else if (k === 'palette') spec.palette = v; else if (k === 'grade') spec.grade = v; else if (k === 'town') spec.town = v;
      else if (k === 'prop' || k === 'props') for (const part of v.split(',')) {
        // "bench @ garden.c turn 90" or "cart = models/props/cart.glb @ farmhouse"
        const m = /^\s*(\S+)\s*(?:=\s*(\S+))?\s*(?:@\s*(\S+))?\s*(?:turn\s*(-?\d+(?:\.\d+)?))?\s*$/.exec(part); if (!m) continue;
        (spec.propList = spec.propList || []).push({ id: m[1].toLowerCase(), glb: m[2] || `models/props/${m[1].toLowerCase()}.glb`, at: m[3], turn: m[4] ? +m[4] : 0 });
      }
      else if (k === 'cast') for (const part of v.split(',')) {
        const m = /^\s*(\S+)\s*(?:=\s*(\S+))?\s*(?:@\s*(\S+))?\s*$/.exec(part); if (!m) continue;
        spec.cast.push({ id: m[1].toLowerCase(), arch: m[2] || m[1], at: m[3] });
      }
      continue;
    }
    const together = line.startsWith('&'); if (together) line = line.slice(1).trim();
    let dur = null; line = line.replace(/\(\s*(\d+(?:\.\d+)?)\s*s(?:ec(?:onds?)?)?\s*\)/, (_, d) => { dur = +d; return ''; }).trim();
    const sp = line.indexOf(' '); if (sp < 0) continue;
    const who = line.slice(0, sp).toLowerCase(); let rest = line.slice(sp + 1).trim();
    let face = null;
    rest = rest.replace(/\b(angrily|sadly|happily|proudly|softly|tiredly|nervously|coldly|warmly)\b/i, (w) => { face = KG_FACE[w.toLowerCase()]; return ''; }).replace(/\s+/g, ' ').trim();
    let act = null;
    for (const [re, fn] of KG_VERBS) { const m = re.exec(rest.toLowerCase().startsWith('says') || rest.toLowerCase().startsWith('tells') || rest.toLowerCase().startsWith('asks') ? rest : rest.toLowerCase()); if (m) { act = fn(m); break; } }
    if (!act) { act = { do: 'idle', note: rest }; }
    if (act.face && KG_FACE[act.face]) act.face = KG_FACE[act.face];
    if (face) act.face = face;
    if (dur) act.dur = dur;
    if (act.at) act.at = String(act.at).replace(/[.,!?]$/, '').toLowerCase();
    if (act.to) act.to = String(act.to).replace(/[.,!?]$/, '').replace(/^the\s+/, '').toLowerCase();
    spec.action.push({ who, together, ...act });
  }
  return spec;
}

// ---------------------------------------------------------------------------------------------
// dark/vset shot JSON -> spec (marks are metres around the place centre; facing in degrees)
const KG_PREVIZ = { stand: { do: 'idle' }, watch: { do: 'look' }, walk: { do: 'walk' }, sit: { do: 'mocap', clip: 'sit_down', hold: true },
  sit_feed: { do: 'mocap', clip: 'sit_feed' }, sit_give: { do: 'mocap', clip: 'sit_give' }, sit_hold: { do: 'mocap', clip: 'sit_down', hold: true } };
// a stylized cast rig for a vset character (its id, prompt and height decide)
function kgCastFor(id, ch = {}) {
  const pool = (typeof window !== 'undefined' && window.__kesarganjActorKit?.humanPool || []).map((a) => a.meta?.id ?? a.id);
  if (pool.includes(id)) return id;
  const t = (id + ' ' + (ch.prompt || ch.description || '')).toLowerCase(), h = ch.height || ch.height_m || 1.7;
  if (/girl|child|kid|daughter|beti/.test(t) || h < 1.45) return 'pinky_schoolgirl';
  if (/old (wo)?man|grand|dadi|nani|elder/.test(t)) return /woman|dadi|nani|grandmother/.test(t) ? 'savitri_dadi' : 'raghav_kaka';
  if (/woman|mother|wife|lady|aunty|therapist/.test(t)) return 'kiran_flowers';
  return 'vikram';
}
function kgFromVset(shot, opt = {}) {
  const place = opt.place || shot.kesarganj_place || 'garden';
  const P = KG_PLACES[place] || KG_PLACES.garden;
  const ids = Object.keys(shot.characters || {});
  const arch = opt.cast || {};
  const spec = { title: shot.title || shot.id || 'vset shot', place, beat: shot.beat, intensity: shot.intensity, tod: shot.time_of_day,
    marks: {}, cast: [], action: [], vset: true, camera: shot.camera || {} };
  const perf = shot.perform || [];
  for (const id of ids) {
    const p = perf.find((q) => q.character === id) || {};
    const m = p.mark || [0, 0];
    spec.marks[id + '_mark'] = [P.c[0] + m[0], P.c[1] + m[1]];
    spec.cast.push({ id, arch: arch[id] || p.arch || kgCastFor(id, shot.characters[id]), at: id + '_mark', yaw: ((p.facing_deg ?? 0) * Math.PI) / 180 });
  }
  const dur = shot.duration_s || shot.duration || 6;
  let first = true;
  for (const p of perf) {
    const map = p.mocap ? { do: 'mocap', clip: p.mocap } : KG_PREVIZ[p.previz || 'stand'] || { do: 'idle' };
    const a = { who: p.character, together: !first, dur, ...map };
    if (map.do === 'walk' && p.previz_to) { spec.marks[p.character + '_to'] = [P.c[0] + p.previz_to[0], P.c[1] + p.previz_to[1]]; a.to = p.character + '_to'; delete a.dur; }
    if (map.do === 'look') a.at = ids.find((x) => x !== p.character) || null;
    spec.action.push(a);
    first = false;
  }
  return spec;
}

// ---------------------------------------------------------------------------------------------
// spec -> film script
function kgCompile(input, opt = {}) {
  const spec = typeof input === 'string' ? (input.trim().startsWith('{') ? JSON.parse(input) : kgParseScene(input)) : input;
  const src = spec.perform ? kgFromVset(spec, opt) : spec;
  const placeKey = KG_PLACE_ALIAS[src.place] || src.place;
  const [placeName, spotName] = String(placeKey || 'tapri').split('.');
  const P = KG_PLACES[placeName] || KG_PLACES.tapri;
  const beat = kgResolveBeat(src.beat || 'neutral', src.intensity ?? 0.6);
  const marks = { ...(src.marks || {}) };
  for (const [k, v] of Object.entries(P.spots)) marks[k] = v;
  marks.centre = P.c;
  const castIds = src.cast.map((c) => c.id);
  // free spots around the place for actors without one: a ring facing the centre
  const used = new Set();
  const ring = (i, n) => { const a = (i / Math.max(1, n)) * Math.PI * 2 + 0.6; const r = n > 1 ? 1.0 : 0; return [P.c[0] + Math.cos(a) * r, P.c[1] + Math.sin(a) * r]; };
  const resolvePlace = (s) => {
    if (!s) return null; if (Array.isArray(s)) return s;
    const key = String(s).toLowerCase().replace(/^the\s+/, '');
    if (marks[key]) return marks[key];
    const [pl, sp] = key.split('.'); const PP = KG_PLACES[KG_PLACE_ALIAS[pl] || pl];
    if (PP) return sp && PP.spots[sp] ? PP.spots[sp] : PP.c;
    return null;
  };
  const actors = src.cast.map((c, i) => {
    let start = resolvePlace(c.at);
    if (!start) { start = ring(i, src.cast.length); }
    const key = c.id + '_start'; marks[key] = start; used.add(key);
    return { id: c.id, arch: c.arch, start: key, yaw: c.yaw ?? Math.atan2(P.c[1] - start[1], P.c[0] - start[0]) + (src.cast.length === 1 ? Math.PI : 0), timeline: [] };
  });
  const byId = Object.fromEntries(actors.map((a) => [a.id, a]));
  const pos = Object.fromEntries(actors.map((a) => [a.id, marks[a.start].slice()]));
  // timeline on one clock: sequential lines start when the previous line ends; "&" lines share its start
  const voice = []; const lips = {}; const lines = {};
  const beats = [];
  let T = 0.6, lastStart = T, lastEnd = T;
  const est = (a, who) => {
    if (a.dur) return a.dur;
    if (a.do === 'walk') { const to = resolvePlace(a.to) || (byId[a.to] ? pos[a.to] : null); if (!to) return 2; const d = Math.hypot(to[0] - pos[who][0], to[1] - pos[who][1]); return 1.0 + (d * 1.25) / 1.1; }
    if (a.do === 'say') return Math.max(1.6, String(a.say).split(/\s+/).length * 0.42 + 0.6);
    if (a.do === 'mocap') { const c = typeof filmMocapGet === 'function' ? filmMocapGet(a.clip) : null; return c ? c.duration : 3; }
    return { look: 2.2, talk: 3.0, wave: 2.4, namaste: 2.6, give: 2.4, receive: 2.4, point: 2.0, shout: 3.0, fold: 2.5, drink: 3.0, salute: 2.0, idle: 1.8 }[a.do] || 2.0;
  };
  for (const a of src.action || []) {
    const who = (a.who || castIds[0]); const A = byId[who]; if (!A) continue;
    const start = a.together ? lastStart : lastEnd;
    const dur = est(a, who);
    const step = { do: a.do === 'say' ? 'talk' : a.do, atT: +start.toFixed(2), dur: +dur.toFixed(2) };
    if (a.face) step.face = a.face;
    if (a.do === 'walk') {
      let to = resolvePlace(a.to);
      if (!to && byId[a.to]) { const o = pos[a.to]; const d = [pos[who][0] - o[0], pos[who][1] - o[1]]; const L = Math.hypot(...d) || 1; to = [o[0] + d[0] / L * 1.1, o[1] + d[1] / L * 1.1]; }
      if (!to) to = P.c;
      const mk = who + '_to' + beats.length; marks[mk] = to; step.to = mk; step.speed = 1.05; delete step.dur;
      pos[who] = to.slice();
    }
    if (a.at) { if (byId[a.at]) step.at = a.at; else { const p = resolvePlace(a.at); if (p) { const mk = 'at_' + beats.length; marks[mk] = [p[0], p[1], 1.4]; step.at = mk; } } }
    if (a.do === 'say' && !step.at) { const other = castIds.find((x) => x !== who); if (other) step.at = other; }
    if (a.do === 'mocap') { step.clip = a.clip; delete step.dur; if (a.dur) step.dur = a.dur; if (a.speed) step.speed = a.speed; if (a.hold) step.hold = true; }
    if (a.do === 'say') {
      const id = 'L' + beats.length + '_' + who;
      lips[id] = typeof kgLipsFromText === 'function' ? kgLipsFromText(a.say) : '';
      voice.push([+(start + 0.15).toFixed(2), id, who]);
      lines[id] = { who, arch: A.arch, text: String(a.say) };
      step.face = step.face || 'speak';
    }
    A.timeline.push(step);
    // listeners turn to the speaker
    if (a.do === 'say' || a.do === 'talk' || a.do === 'shout') for (const o of actors) if (o.id !== who) {
      o.timeline.push({ do: 'look', at: who, atT: +start.toFixed(2), dur: +dur.toFixed(2) });
    }
    beats.push({ who, a, step, start, dur, end: start + dur });
    lastStart = start; lastEnd = Math.max(lastEnd, start + dur);
  }
  const total = lastEnd + 1.2;
  // the director drops queued steps whose atT has passed, so keep each actor's steps in time order
  // a listener's own "&" line at the same moment wins over the automatic look; a face-only line
  // ("& sharma smiles") becomes the expression of that look
  for (const A of actors) {
    A.timeline.sort((x, y) => x.atT - y.atT);
    const out = [];
    for (const s of A.timeline) {
      const prev = out[out.length - 1];
      if (prev && prev.atT === s.atT) {
        const look = prev.do === 'look' ? prev : s.do === 'look' ? s : null, other = look === prev ? s : prev;
        if (look && other.do === 'idle' && other.face) { out[out.length - 1] = { ...look, face: other.face }; continue; }
        if (look) { out[out.length - 1] = other; continue; }
      }
      out.push(s);
    }
    A.timeline = out;
  }

  // ---- coverage ------------------------------------------------------------------------------
  const shots = [];
  const cam = src.camera || {};
  const mm0 = cam.lens || beat.lens;
  const H = cam.height ?? beat.height;
  const side = beat.side;
  const centroid = () => { const xs = Object.values(pos); return [xs.reduce((s, p) => s + p[0], 0) / xs.length, xs.reduce((s, p) => s + p[1], 0) / xs.length]; };
  // the line of action: first two actors
  const lineA = actors[0], lineB = actors[1];
  const lineDir = lineA && lineB ? (() => { const a = marks[lineA.start], b = marks[lineB.start]; const d = [b[0] - a[0], b[1] - a[1]]; const L = Math.hypot(...d) || 1; return [d[0] / L, d[1] / L]; })() : [1, 0];
  const lineN = [-lineDir[1] * side, lineDir[0] * side];          // the camera's side of the line
  // establishing: wide on the place from the camera's side
  const c0 = centroid();
  const wideMM = Math.min(28, Math.max(18, mm0 * 0.65));
  const dWide = kgDistanceFor(Math.min(0.3, beat.framing * 0.45), wideMM, 1.7);
  const estDur = Math.max(3.2, Math.min(5.5, beats[0] ? beats[0].dur : 4));
  const wFrom = [c0[0] + lineN[0] * dWide - lineDir[0] * dWide * 0.3, c0[1] + lineN[1] * dWide - lineDir[1] * dWide * 0.3, Math.max(1.6, H + 1.6)];
  const est0 = { dur: +estDur.toFixed(2), name: 'establishing', lens: 'cooke', mm: Math.round(wideMM), fstop: 5.6,
    from: { at: wFrom }, look: { at: [c0[0], c0[1], 1.2] }, focus: { at: [c0[0], c0[1], 1.4] } };
  if (beat.move === 'crane_up' || beat.move === 'release') { est0.from = { at: [wFrom[0], wFrom[1], 1.0] }; est0.to = { at: [wFrom[0], wFrom[1], wFrom[2] + 2.5] }; }
  else if (beat.move === 'pull_out') { est0.from = { at: [c0[0] + lineN[0] * dWide * 0.6, c0[1] + lineN[1] * dWide * 0.6, wFrom[2]] }; est0.to = { at: wFrom }; }
  else est0.drift = 0.06;
  if (cam.yaw_deg !== undefined) { const a = (cam.yaw_deg * Math.PI) / 180; est0.from = { at: [c0[0] + Math.cos(a) * dWide, c0[1] + Math.sin(a) * dWide, wFrom[2]] }; }
  shots.push(est0);
  let t = estDur;
  const cover = (b, i) => {
    const A = b.who, partner = b.step.at && byId[b.step.at] ? b.step.at : null;
    const mm = Math.round(b.a.do === 'say' || b.a.do === 'talk' ? Math.max(mm0, 50) : b.a.do === 'walk' ? Math.max(28, mm0 * 0.8) : mm0);
    const dur = Math.max(1.4, b.end - Math.max(t, b.start));
    const shot = { dur: +dur.toFixed(2), name: `${A} ${b.a.do}`, lens: 'cooke', mm, fstop: mm >= 65 ? 2.0 : 2.8, look: { actor: A, bone: mm >= 65 ? 'face' : 'chest' }, focus: { actor: A, bone: 'head' } };
    if ((b.a.do === 'say' || b.a.do === 'talk' || b.a.do === 'shout') && partner) {
      // over the partner's shoulder, on the camera's side of the line
      const s = actors.indexOf(byId[A]) <= actors.indexOf(byId[partner]) ? -1 : 1;
      shot.from = { actor: partner, offset: [-1.05, 0.55 * s * side, 1.42] }; shot.look = { actor: A, bone: 'face' }; shot.mm = Math.min(mm, 45);
      shot.name = `${A} over ${partner}`; shot.follow = 0.35;
    } else if (b.a.do === 'walk') {
      shot.from = { actor: A, offset: [2.2, 2.4 * side, 1.45] }; shot.follow = 0.55; shot.look = { actor: A, bone: 'chest' };
      if (beat.move === 'track') shot.from = { actor: A, offset: [0.4, 3.2 * side, 1.4] };
    } else {
      const d = Math.max(1.2, kgDistanceFor(Math.max(beat.framing, 0.8), mm, 1.7));
      shot.from = { actor: A, offset: [d * 0.94, d * 0.34 * side, H] }; shot.follow = 0.4;
      if (beat.move === 'push_in') shot.to = { actor: A, offset: [d * 0.94 * (1 - beat.amount), d * 0.34 * side * (1 - beat.amount), H] };
      if (beat.move === 'pull_out') { shot.to = shot.from; shot.from = { actor: A, offset: [d * 0.6, d * 0.2 * side, H] }; }
      if (beat.move === 'orbit') { delete shot.from; delete shot.to; shot.orbit = { actor: A, fromDeg: 25 * side, toDeg: 25 * side + 40 * side, radius: d, height: H }; }
      if (beat.move === 'slow_zoom') shot.mmTo = Math.round(mm * 1.3);
    }
    if (beat.move === 'handheld') shot.handheld = 0.35 + beat.amount * 0.3;
    if (beat.dutch) shot.roll = beat.dutch;
    return shot;
  };
  beats.forEach((b, i) => {
    if (b.end <= t + 0.6) return;            // covered by the previous setup (a "&" line)
    const s = cover(b, i); s.dur = +Math.max(1.4, b.end - t).toFixed(2);
    shots.push(s); t += s.dur;
  });
  if (t < total) shots[shots.length - 1].dur = +(shots[shots.length - 1].dur + (total - t)).toFixed(2);
  shots[shots.length - 1].fadeOut = 0.8;
  // grade and light from the time of day
  const tod = typeof src.tod === 'number' ? src.tod : KG_TOD[src.tod] ?? (src.tod === 'overcast' ? 11.0 : 8.0);
  const grade = src.grade || (tod >= 20 || tod < 5.5 ? 'night' : tod >= 16.8 ? 'golden' : tod < 9 ? 'morning' : src.weather === 'rain' ? 'monsoon' : 'kodak2383');
  const script = {
    title: src.title || 'Scene', compiled: true, tod: [tod, tod + 0.05], weather: src.weather || 'clear',
    palette: src.palette || (tod >= 17 ? 'golden' : 'golden'), grade, town: src.town || 'hide', marks,
    actors: actors.map((a) => ({ id: a.id, arch: a.arch, start: a.start, yaw: a.yaw, timeline: a.timeline })),
    shots, voice, props: (src.props || []).concat((src.propList || []).map((p, i) => {
      const at = resolvePlace(p.at) || P.c; const mk = 'prop_' + p.id + '_' + i; marks[mk] = [at[0], at[1]];
      return { id: p.id, glb: p.glb, at: mk, yaw: (p.turn || 0) * Math.PI / 180 };
    })),
  };
  // measured tracks (?voices= / tooling/film/lip_tracks.py) win over the text estimate
  const lipEst = (globalThis.__kgLipsEst = globalThis.__kgLipsEst || new Set());
  for (const id of Object.keys(lips)) {
    if (typeof KG_LIPS === 'object' && KG_LIPS[id] && !lipEst.has(id)) lips[id] = KG_LIPS[id];
    else { lipEst.add(id); if (typeof KG_LIPS === 'object') KG_LIPS[id] = lips[id]; }
  }
  script.lips = lips; script.lines = lines;
  return script;
}

// ---------------------------------------------------------------------------------------------
// A compiled scene with town: 'hide' clears the ambient residents for the whole take (the view's
// cast budget would show them again each frame, so this runs after it, from the director's update).
if (typeof window !== 'undefined') (window.__kesarganjCamHooks = window.__kesarganjCamHooks || []).push((camera, dt, F) => {
  if (!F.script || !F.script.compiled || F.script.town !== 'hide') return;
  if (!F.__ambient || F.__ambientFor !== F.script) {
    F.__ambientFor = F.script; F.__ambient = [];
    F.__kgScene = F.__kgScene || window.__kesarganjFilm.scene;
    F.__kgScene.traverse((o) => { if (o.userData && o.userData.isCastActor && !o.userData.isFilmActor && !/^film-actor-/.test(o.name || '')) F.__ambient.push(o); });
  }
  for (const h of F.__ambient) h.visible = false;
});

// ---------------------------------------------------------------------------------------------
// In-game: ?scene=<base64url text or JSON> plays a compiled scene; the Studio panel has a writer.
if (typeof window !== 'undefined') {
  const qs = new URLSearchParams(location.search);
  window.__kesarganjCompile = { compile: kgCompile, parse: kgParseScene, fromVset: kgFromVset, places: KG_PLACES, beats: KG_BEATS,
    play(text, opt) { const s = kgCompile(text, opt); window.__kesarganjFilm?.play(s); return s; } };
  const sc = qs.get('scene');
  if (sc) {
    let text = sc; try { text = decodeURIComponent(escape(atob(sc.replace(/-/g, '+').replace(/_/g, '/')))); } catch (e) { /* plain text */ }
    const tryPlay = () => { const f = window.__kesarganjFilm; if (f && f.ready) { f.play(kgCompile(text)); } else setTimeout(tryPlay, 400); };
    setTimeout(tryPlay, 200);
  }
}
// Studio: ✍ Write scene panel
const KG_SAMPLE_SCENE = `title: Chai before the bus
place: tapri
time: morning
mood: warmth 0.7
cast: munna = munna_tapri @ tapri.keeper, sharma = sharmaji_postman @ tapri.road
sharma walks to tapri.b
munna says "Chai, Sharma ji?" to sharma
& sharma smiles
sharma says "Haan, ek cutting. Bus aane wali hai." (3s)
munna gives to sharma
sharma does wave`;
if (typeof window !== 'undefined' && typeof kgStudio === 'object') {
  kgStudio.add({ id: 'write', label: '✍ Write scene', title: 'Write a scene in plain words and shoot it', onClick() {
    kgStudio.openPanel('Write a scene', (el) => {
      const ta = document.createElement('textarea'); ta.value = localStorage.getItem('kg-scene') || KG_SAMPLE_SCENE; ta.spellcheck = false; el.appendChild(ta);
      const help = document.createElement('pre');
      const cast = (window.__kesarganjActorKit?.humanPool || []).map((a) => a.meta?.id ?? a.id).join(', ');
      help.textContent = 'places: ' + Object.keys(KG_PLACES).join(', ') + ' (place.spot, e.g. tapri.keeper)\nmoods: ' + Object.keys(KG_BEATS).join(', ') +
        '\nverbs: walks to, says "…" to, talks to, looks at, waves, namaste, gives to, takes from, points at, shouts at, sits, picks up, stretches, feeds, drinks, folds arms, waits, does <clip>, smiles\n' +
        'motion clips: ' + Object.keys(typeof FILM_MOCAP === 'object' ? FILM_MOCAP : {}).join(', ') + (cast ? '\ncast: ' + cast : '');
      const row = document.createElement('div'); row.className = 'row';
      const out = document.createElement('pre');
      const btn = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = () => { try { fn(); } catch (e) { out.textContent = String(e.stack || e); } }; row.appendChild(b); return b; };
      const compile = () => { localStorage.setItem('kg-scene', ta.value); return kgCompile(ta.value); };
      btn('▶ Shoot', () => { const sc = compile(); kgStudio.closePanel(); document.getElementById('dream-drawer')?.classList.remove('open'); window.__kesarganjFilm.play(sc); });
      btn('⏺ Record MP4', () => { compile(); window.__kesarganjRecorder?.recordScene(ta.value); });
      btn('🔗 Copy link', () => { const b64 = btoa(unescape(encodeURIComponent(ta.value))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); const u = location.origin + location.pathname + '?scene=' + b64; navigator.clipboard?.writeText(u); out.textContent = u; });
      btn('{ } Script', () => { out.textContent = JSON.stringify(compile(), (k, v) => (k === 'lips' ? undefined : v), 1); });
      const file = document.createElement('input'); file.type = 'file'; file.accept = '.json'; file.title = 'Load a dark/vset shot file';
      file.onchange = async () => { const f = file.files[0]; if (!f) return; const j = JSON.parse(await f.text()); const sc = kgCompile(j); out.textContent = 'vset shot → ' + sc.shots.length + ' shots, ' + sc.actors.length + ' actors'; window.__kesarganjFilm.play(sc); };
      row.appendChild(file);
      el.appendChild(row); el.appendChild(help); el.appendChild(out);
    });
  } });
}
if (typeof module !== 'undefined' && module.exports) module.exports = { kgCompile, kgParseScene, kgFromVset, KG_PLACES, KG_BEATS, kgResolveBeat };
