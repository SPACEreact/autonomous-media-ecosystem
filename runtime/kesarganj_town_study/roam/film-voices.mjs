// Voice lines for films beyond the recorded आईना set.
//
//  * KG_LIPS: mouth tracks in the AAINA_LIPS format (30 fps, three base36 chars per frame: jaw open,
//    lip width 0 round .. z wide, sibilance). tooling/film/lip_tracks.py measures them from TTS or
//    recorded .wav lines; films/voices/<film>.json carries { lips: {id: track}, audio: {id: url} }.
//  * kgLipsFromText(): a mouth track estimated from the written line when there is no audio yet
//    (vowels open the jaw, i/e widen, o/u round, s/sh/ch/z hiss; Devanagari and Latin script).
//    It only moves the mouth; it never stands in for the missing audio.
//  * Live preview plays a line's audio (when the film's `voiceAudio` maps it) at its cue.
// Plain script module (no import/export), packed before film-director.mjs.

const KG_LIPS = {};
const KG_VOICE_AUDIO = {};

function kgLipsFromText(text, rate = 13) {
  const s = String(text || '').toLowerCase();
  // syllable nuclei: Latin vowel groups, Devanagari independent vowels, consonants (each carries an inherent 'a')
  const units = [];
  const deva = /[ऀ-ॿ]/;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (deva.test(ch)) {
      const code = ch.charCodeAt(0);
      if (code >= 0x0915 && code <= 0x0939) {                    // consonant
        const next = s[i + 1] || '';
        const m = next.charCodeAt(0);
        let v = 'a';
        if (m === 0x093f || m === 0x0940) v = 'i'; else if (m === 0x0941 || m === 0x0942) v = 'u';
        else if (m === 0x0947 || m === 0x0948) v = 'e'; else if (m === 0x094b || m === 0x094c) v = 'o'; else if (m === 0x094d) v = '';
        const sib = /[शषसजझचछ]/.test(ch);
        units.push({ c: sib ? 's' : 'k', v });
      } else if (code >= 0x0905 && code <= 0x0914) {             // independent vowel
        units.push({ c: '', v: 'aaiiuuiieeeeoooo'[Math.min(15, code - 0x0905)] || 'a' });
      } else if (code === 0x0964) units.push({ pause: 0.35 });
    } else if (/[aeiou]/.test(ch)) {
      let j = i; while (j + 1 < s.length && /[aeiou]/.test(s[j + 1])) j++;
      units.push({ c: /[szcj]/.test(s[i - 1] || '') ? 's' : 'k', v: s.slice(i, j + 1)[0] });
      i = j;
    } else if (/[.,!?;:]/.test(ch)) units.push({ pause: ch === ',' ? 0.18 : 0.32 });
  }
  const frames = [];
  const push = (jaw, wide, sib, n) => { for (let k = 0; k < n; k++) frames.push([jaw, wide, sib]); };
  const per = Math.max(2, Math.round(30 / rate));
  push(0, 17, 0, 3);
  for (const u of units) {
    if (u.pause) { push(0, 17, 0, Math.round(u.pause * 30)); continue; }
    if (!u.v) { push(4, 18, u.c === 's' ? 30 : 0, 1); continue; }
    const jaw = { a: 30, e: 20, i: 12, o: 22, u: 14 }[u.v] ?? 18, wide = { a: 22, e: 30, i: 34, o: 6, u: 2 }[u.v] ?? 17;
    if (u.c === 's') push(6, 26, 30, 1); else push(8, 17, 0, 1);
    push(jaw, wide, 0, per - 1);
  }
  push(0, 17, 0, 4);
  const B = (x) => Math.max(0, Math.min(35, Math.round(x))).toString(36);
  return frames.map(([j, w, si]) => B(j) + B(w) + B(si)).join('');
}

function kgVoiceRegister(data) {
  if (!data) return;
  Object.assign(KG_LIPS, data.lips || {});
  if (globalThis.__kgLipsEst) for (const id of Object.keys(data.lips || {})) globalThis.__kgLipsEst.delete(id);
  Object.assign(KG_VOICE_AUDIO, data.audio || {});
}
function kgLipsFor(id) {
  if (typeof AAINA_LIPS === 'object' && AAINA_LIPS[id]) return AAINA_LIPS[id];
  return KG_LIPS[id] || null;
}

// Live preview: play mapped audio at each cue (offline shoots mix audio in assemble_film.py instead)
const kgVoicePlayer = { played: new Set(), ctx: null, buffers: {} };
function kgVoiceTick(F) {
  if (typeof window === 'undefined' || !F || !F.active || !F.script || F.capture) return;
  const map = { ...KG_VOICE_AUDIO, ...(F.script.voiceAudio || {}) };
  for (const [t0, id] of F.script.voice || []) {
    const url = map[id]; if (!url) continue;
    const key = (F.script.title || '') + ':' + id + ':' + t0;
    if (F.t >= t0 && F.t < t0 + 0.25 && !kgVoicePlayer.played.has(key)) {
      kgVoicePlayer.played.add(key);
      try {
        const ctx = kgVoicePlayer.ctx || (kgVoicePlayer.ctx = new (window.AudioContext || window.webkitAudioContext)());
        const go = (buf) => { const src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination); src.start(); };
        if (kgVoicePlayer.buffers[url]) go(kgVoicePlayer.buffers[url]);
        else fetch(url).then((r) => r.arrayBuffer()).then((ab) => ctx.decodeAudioData(ab)).then((buf) => { kgVoicePlayer.buffers[url] = buf; go(buf); }).catch((e) => console.warn('[film-voices]', url, e));
      } catch (e) { console.warn('[film-voices]', e); }
    }
    if (F.t < 0.05) kgVoicePlayer.played.clear();
  }
}

if (typeof window !== 'undefined') window.__kesarganjVoices = { lips: KG_LIPS, audio: KG_VOICE_AUDIO, fromText: kgLipsFromText, register: kgVoiceRegister,
  load: (url) => fetch(url).then((r) => { if (!r.ok) throw new Error('voices ' + url + ' ' + r.status); return r.json(); }).then(kgVoiceRegister) };
// ?voices=<url of films/voices/<film>.json> loads measured mouth tracks + audio before a film plays
if (typeof window !== 'undefined' && typeof location !== 'undefined') {
  const vu = new URLSearchParams(location.search).get('voices');
  if (vu) window.__kesarganjVoices.ready = window.__kesarganjVoices.load(vu).catch((e) => console.error('[voices]', e));
}
if (typeof module !== 'undefined' && module.exports) module.exports = { kgLipsFromText, kgVoiceRegister, KG_LIPS };
