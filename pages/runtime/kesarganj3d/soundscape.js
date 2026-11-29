// Proximity soundscape: sounds that live at places in the town and swell as you
// walk up to them (WebAudio panners, inverse distance). Each slot first looks for
// a file listed in /out/assets/audio/manifest.json and otherwise plays a
// small synthesised stand-in, so the town is never silent and nothing is required.
// Footsteps follow the surface under the player.
import * as THREE from 'three';
const AUDIO_DIR = new URL('../../out/assets/audio/', import.meta.url).href;
const fdir = new THREE.Vector3();

// world position, reference distance (m), base gain, when it plays (hours), loop or one-shot every N s
export const SLOTS = {
  tapri_kettle:  { pos: [0.15, 1.0, -2.6], ref: 1.5, gain: 0.5, loop: true },
  lane_chatter:  { pos: [-8, 1.6, 2.5], ref: 4, gain: 0.35, loop: true, day: true },
  river_lap:     { pos: [-2, -0.6, -43], ref: 5, gain: 0.55, loop: true },
  river_lap2:    { pos: [14, -0.6, -43], ref: 5, gain: 0.45, loop: true, file: 'river_lap' },
  mandir_bell:   { pos: [-22, 2.5, -40], ref: 3, gain: 0.6, every: [7, 16], hours: [[5.5, 8], [17.5, 20]] },
  station_horn:  { pos: [44, 3, -23], ref: 12, gain: 0.55, every: [40, 90] },
  station_bell:  { pos: [34, 3, -24.5], ref: 4, gain: 0.35, every: [25, 60] },
  verandah_radio:{ pos: [5.95, 7.0, -5.6], ref: 1.4, gain: 0.35, loop: true },
  birds_ghat:    { pos: [-12, 5, -37], ref: 6, gain: 0.4, loop: true, day: true },
  rhea_fan:      { pos: [-16.2, 12.3, -8.6], ref: 1.2, gain: 0.3, loop: true },
  clock_chime:   { pos: [-15, 14, 12], ref: 10, gain: 0.5, hourly: true },
  music:         { gain: 0.16, loop: true, global: true },
};
const FOOT = ['foot_stone', 'foot_wood', 'foot_water'];
const SCORES = ['music', 'music_alt', null];                          // N cycles: two scores, then silence

export function makeSoundscape(amb) {
  let ctx = null, out = null, ready = false;
  const buffers = {}, live = {}, timers = {};
  // manifest.json maps slot -> file name, e.g. {"tapri_kettle": "tapri_kettle.mp3"}; absent = all synthesised
  let manifest = {};
  const fetchBuf = async (name) => {
    if (!manifest[name]) return null;
    try { const r = await fetch(AUDIO_DIR + manifest[name]); if (r.ok) return await ctx.decodeAudioData(await r.arrayBuffer()); } catch { /* fall back to synth */ }
    return null;
  };
  // ---- synthesised stand-ins ----
  const noiseBuf = (sec = 2) => { const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
  const env = (g, peak, a, r, at) => { g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(peak, at + a); g.gain.exponentialRampToValueAtTime(1e-4, at + a + r); };
  const SYN = {
    tapri_kettle(dst) {                                          // a low simmer that bubbles
      const s = ctx.createBufferSource(); s.buffer = noiseBuf(); s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 2;
      const g = ctx.createGain(); g.gain.value = 0.25; const l = ctx.createOscillator(); l.frequency.value = 7; const lg = ctx.createGain(); lg.gain.value = 0.18;
      l.connect(lg).connect(g.gain); s.connect(f).connect(g).connect(dst); s.start(); l.start();
    },
    lane_chatter(dst) {                                          // a murmur of voices
      for (const [fq, rate] of [[420, 3.1], [650, 4.3], [900, 2.4]]) {
        const s = ctx.createBufferSource(); s.buffer = noiseBuf(); s.loop = true;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fq; f.Q.value = 6;
        const g = ctx.createGain(); g.gain.value = 0.12; const l = ctx.createOscillator(); l.frequency.value = rate; const lg = ctx.createGain(); lg.gain.value = 0.1;
        l.connect(lg).connect(g.gain); s.connect(f).connect(g).connect(dst); s.start(); l.start();
      }
    },
    river_lap(dst) {
      const s = ctx.createBufferSource(); s.buffer = noiseBuf(3); s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
      const g = ctx.createGain(); g.gain.value = 0.35; const l = ctx.createOscillator(); l.frequency.value = 0.35; const lg = ctx.createGain(); lg.gain.value = 0.2;
      l.connect(lg).connect(g.gain); s.connect(f).connect(g).connect(dst); s.start(); l.start();
    },
    rhea_fan(dst) {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 96; const g = ctx.createGain(); g.gain.value = 0.05;
      const s = ctx.createBufferSource(); s.buffer = noiseBuf(); s.loop = true; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; const g2 = ctx.createGain(); g2.gain.value = 0.18;
      const l = ctx.createOscillator(); l.frequency.value = 4.2; const lg = ctx.createGain(); lg.gain.value = 0.06; l.connect(lg).connect(g2.gain);
      o.connect(g).connect(dst); s.connect(f).connect(g2).connect(dst); o.start(); s.start(); l.start();
    },
    verandah_radio(dst) {                                        // a small radio: a looping raga phrase through a tinny band
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.9; f.connect(dst);
      const notes = [0, 2, 4, 7, 9, 12, 9, 7, 4, 2], SA = 293.66; let at = ctx.currentTime + 0.1;
      const play = () => { for (let k = 0; k < notes.length; k++) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = SA * 2 ** (notes[k] / 12); o.connect(g).connect(f); env(g, 0.06, 0.01, 0.5, at); o.start(at); o.stop(at + 0.6); at += 0.42; } };
      play(); timers.radio = setInterval(() => { if (ctx.currentTime > at - 1) { at = Math.max(at, ctx.currentTime + 0.05) + 0.8; play(); } }, 500);
    },
    mandir_bell(dst, at) { for (const [r, a, d] of [[1, 0.25, 3.5], [2.76, 0.12, 2], [5.4, 0.07, 1.2]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 523 * r; o.connect(g).connect(dst); env(g, a, 0.004, d, at); o.start(at); o.stop(at + d + 0.1); } },
    station_horn(dst, at) { for (const fq of [311, 392]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = fq; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200; o.connect(f).connect(g).connect(dst); env(g, 0.12, 0.15, 2.2, at); o.start(at); o.stop(at + 2.6); } },
    station_bell(dst, at) { for (let k = 0; k < 3; k++) SYN.mandir_bell(dst, at + k * 0.35); },
    clock_chime(dst, at, n = 1) { for (let k = 0; k < n; k++) for (const [r, a, d] of [[1, 0.3, 3], [2.4, 0.1, 1.5]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 196 * r; o.connect(g).connect(dst); env(g, a, 0.005, d, at + k * 1.8); o.start(at + k * 1.8); o.stop(at + k * 1.8 + d + 0.1); } },
    damru(dst, at) {                                                  // a two-headed hand drum: quick double strike, low and woody
      for (const [dt, fq] of [[0, 190], [0.11, 240]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(fq * 1.6, at + dt); o.frequency.exponentialRampToValueAtTime(fq, at + dt + 0.06); o.connect(g).connect(dst); env(g, 0.5, 0.003, 0.14, at + dt); o.start(at + dt); o.stop(at + dt + 0.2); }
    },
    bat(dst, at) {                                                    // a taped tennis ball off a plank bat: a dry tok
      const s = ctx.createBufferSource(); s.buffer = noiseBuf(0.08); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 3;
      const g = ctx.createGain(); s.connect(f).connect(g).connect(dst); env(g, 0.5, 0.002, 0.05, at); s.start(at); s.stop(at + 0.08);
    },
    foot(dst, at, kind) {
      const s = ctx.createBufferSource(); s.buffer = noiseBuf(0.2); const f = ctx.createBiquadFilter();
      f.type = kind === 'foot_wood' ? 'lowpass' : 'bandpass'; f.frequency.value = kind === 'foot_wood' ? 420 : kind === 'foot_water' ? 2200 : 1300; f.Q.value = 0.8;
      const g = ctx.createGain(); s.connect(f).connect(g).connect(dst); env(g, kind === 'foot_water' ? 0.16 : 0.1, 0.004, 0.09, at); s.start(at); s.stop(at + 0.2);
    },
  };
  const panner = (pos, ref) => {
    const p = ctx.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = ref; p.maxDistance = 200; p.rolloffFactor = 1.4;
    p.positionX.value = pos[0]; p.positionY.value = pos[1]; p.positionZ.value = pos[2]; p.connect(out); return p;
  };
  const playBuf = (buf, dst, at, loop = false, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = loop; s.playbackRate.value = rate; s.connect(dst); s.start(at); return s; };

  async function init() {
    ctx = amb.ctx; if (!ctx) return;
    out = ctx.createGain(); out.gain.value = 1; out.connect(amb.master);
    try { const r = await fetch(AUDIO_DIR + 'manifest.json'); if (r.ok) manifest = await r.json(); } catch { /* none */ }
    const names = new Set([...Object.keys(SLOTS).map((k) => SLOTS[k].file || k), ...FOOT, 'music_alt']);
    await Promise.all([...names].map(async (n) => { buffers[n] = await fetchBuf(n); }));
    for (const [k, S] of Object.entries(SLOTS)) {
      const g = ctx.createGain(); g.gain.value = 0;
      if (S.global) g.connect(out); else g.connect(panner(S.pos, S.ref));
      live[k] = { g, next: ctx.currentTime + 2 + Math.random() * 6, lastHour: -1 };
      const buf = buffers[S.file || k];
      let dst = g;
      if (k === 'verandah_radio' && buf) {                                   // a real track still sounds like it comes out of a small radio
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.7; bp.connect(g); dst = bp;
      }
      if (S.loop) { if (buf) live[k].src = playBuf(buf, dst, ctx.currentTime + Math.random() * 0.3, true); else if (SYN[S.file || k]) SYN[S.file || k](g); }
    }
    console.info('soundscape files', Object.entries(buffers).filter(([, b]) => b).map(([n]) => n));
    ready = true;
  }
  let started = false, stepPhase = 0, score = 0;
  return {
    get files() { return Object.keys(buffers).filter((n) => buffers[n]); },
    // one sound at a place, now (a horn as the train comes round, a dhol at the ritual)
    oneShot(name, pos, gain = 0.6, ref = 10) {
      if (!ready) return;
      const g = ctx.createGain(); g.gain.value = gain; g.connect(panner(Array.isArray(pos) ? pos : [pos.x, pos.y, pos.z], ref));
      const buf = buffers[name]; if (buf) playBuf(buf, g, ctx.currentTime + 0.02, false, 0.96 + Math.random() * 0.08); else SYN[name]?.(g, ctx.currentTime + 0.02);
    },
    // a low rumble that rides along with something big (the train): set(pos, gain) each frame
    follower(ref = 14) {
      if (!ready) return null;
      const p = panner([0, 0, 0], ref); p.maxDistance = 600;
      const g = ctx.createGain(); g.gain.value = 0; g.connect(p);
      const s = ctx.createBufferSource(); s.buffer = noiseBuf(2.0); s.loop = true;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
      const clack = ctx.createGain(); clack.gain.value = 0.6; const lfo = ctx.createOscillator(); lfo.frequency.value = 2.2; lfo.connect(clack.gain);
      s.connect(lp).connect(clack).connect(g); s.start(); lfo.start();
      return {
        set(pos, gain, speed = 10) {
          const now = ctx.currentTime;
          p.positionX.setTargetAtTime(pos.x, now, 0.05); p.positionY.setTargetAtTime(pos.y, now, 0.05); p.positionZ.setTargetAtTime(pos.z, now, 0.05);
          g.gain.setTargetAtTime(gain, now, 0.2); lfo.frequency.setTargetAtTime(Math.max(0.3, speed / 4.5), now, 0.3); lp.frequency.setTargetAtTime(120 + speed * 9, now, 0.3);
        },
      };
    },
    start() { if (started || !amb.ctx) return; started = true; init(); },
    // swap the background score: returns the name now playing (or null for silence)
    nextScore() {
      if (!ready) return undefined;
      score = (score + 1) % SCORES.length; const v = live.music, name = SCORES[score];
      try { v.src?.stop(); } catch { /* already stopped */ }
      v.src = name && buffers[name] ? playBuf(buffers[name], v.g, ctx.currentTime + 0.05, true) : null;
      return v.src ? name : null;
    },
    update(t, dt, { camera, hours, night, rain, indoor, walking, speed, surface }) {
      if (!ready) return;
      const now = ctx.currentTime, L = ctx.listener, p = camera.position;
      const f = camera.getWorldDirection(fdir);
      if (L.positionX) { L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z; L.forwardX.value = f.x; L.forwardY.value = f.y; L.forwardZ.value = f.z; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
      else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
      for (const [k, S] of Object.entries(SLOTS)) {
        const v = live[k]; let on = 1;
        if (S.day) on *= 1 - night * 0.8;
        if (S.hours) on *= S.hours.some(([a, b]) => hours >= a && hours <= b) ? 1 : 0;
        if (k === 'lane_chatter' || k === 'station_horn') on *= 1 - rain * 0.5;
        if (k === 'music') on *= indoor ? 0.6 : 1;
        v.g.gain.setTargetAtTime(S.gain * on, now, 0.5);
        if (S.every && on > 0 && now > v.next) {
          v.next = now + S.every[0] + Math.random() * (S.every[1] - S.every[0]);
          const buf = buffers[S.file || k]; if (buf) playBuf(buf, v.g, now + 0.05, false, 0.96 + Math.random() * 0.08); else SYN[k]?.(v.g, now + 0.05);
        }
        if (S.hourly) {
          const h = Math.floor(hours);
          if (v.lastHour >= 0 && h !== v.lastHour) { const buf = buffers[k]; if (buf) playBuf(buf, v.g, now + 0.05); else SYN.clock_chime(v.g, now + 0.05, Math.min(4, (h % 12) || 12)); }
          v.lastHour = h;
        }
      }
      // footsteps: one per half stride, on whatever is underfoot
      if (walking) {
        stepPhase += speed * dt / 0.72;
        if (stepPhase >= 1) {
          stepPhase -= 1; const kind = surface || 'foot_stone', buf = buffers[kind];
          if (buf) { const g = ctx.createGain(); g.gain.value = 0.5; g.connect(out); playBuf(buf, g, now, false, 0.9 + Math.random() * 0.2); } else SYN.foot(out, now, kind);
        }
      } else stepPhase = 0.6;
    },
  };
}
