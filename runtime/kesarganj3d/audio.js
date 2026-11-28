// Procedural ambience for roam mode (WebAudio, no files): rain hiss, wind,
// birdsong by day, crickets at night, thunder after lightning, and a far
// temple bell at dawn and dusk. Starts on the first user gesture.
export function makeAmbience() {
  let ctx = null, nodes = null, nextBird = 0, nextBell = 0, master = null;
  const start = () => {
    if (ctx) return;
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = 0.7; master.connect(ctx.destination);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (filterType, freq, q) => {
      const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(master); s.start();
      return { f, g };
    };
    const rain = loop('bandpass', 2600, 0.5), rainLow = loop('lowpass', 500, 0.7), wind = loop('lowpass', 380, 1.2);
    // crickets: a 4.6 kHz tone chopped by a fast LFO
    const cr = ctx.createOscillator(); cr.frequency.value = 4600;
    const am = ctx.createGain(); am.gain.value = 0;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 28; const lg = ctx.createGain(); lg.gain.value = 0.5;
    lfo.connect(lg).connect(am.gain); cr.connect(am);
    const crg = ctx.createGain(); crg.gain.value = 0; am.connect(crg).connect(master); cr.start(); lfo.start();
    nodes = { rain, rainLow, wind, crg };
  };
  const env = (g, peak, a, r, at) => { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + a); g.gain.exponentialRampToValueAtTime(1e-4, at + a + r); };
  const chirp = (at) => {
    const n = 2 + Math.floor(Math.random() * 3), f0 = 2400 + Math.random() * 1800;
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(); const t = at + i * 0.12;
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 1.5, t + 0.07);
      o.connect(g).connect(master); env(g, 0.03, 0.01, 0.08, t); o.start(t); o.stop(t + 0.12);
    }
  };
  const bell = (at) => {
    for (const [r, a, dcy] of [[1, 0.06, 3.5], [2.76, 0.03, 2], [5.4, 0.018, 1.2]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 293.7 * r;
      o.connect(g).connect(master); env(g, a, 0.005, dcy, at); o.start(at); o.stop(at + dcy + 0.1);
    }
  };
  return {
    start,
    get ctx() { return ctx; }, get master() { return master; },
    get on() { return !!ctx && ctx.state === 'running'; },
    toggle() { if (!ctx) return start(); ctx.state === 'running' ? ctx.suspend() : ctx.resume(); },
    thunder(delay = 1.5) {
      if (!ctx) return;
      const at = ctx.currentTime + delay, len = 3.5;
      const b = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = b.getChannelData(0);
      let v = 0; for (let i = 0; i < d.length; i++) { v += (Math.random() * 2 - 1) * 0.08; v *= 0.995; d[i] = v; }
      const s = ctx.createBufferSource(); s.buffer = b;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180;
      const g = ctx.createGain(); s.connect(f).connect(g).connect(master); env(g, 0.9, 0.08, len - 0.2, at); s.start(at);
    },
    update(t, { rain = 0, wind = 1, night = 0, hours = 12, indoor = false }) {
      if (!ctx || !nodes) return;
      const now = ctx.currentTime, set = (p, v) => p.setTargetAtTime(v, now, 0.4);
      const muf = indoor ? 0.45 : 1;
      set(nodes.rain.g.gain, rain * 0.16 * muf); set(nodes.rainLow.g.gain, rain * 0.22);
      set(nodes.wind.g.gain, Math.min(0.12, (wind - 0.3) * 0.045) * muf);
      nodes.wind.f.frequency.setTargetAtTime(300 + wind * 120 + Math.sin(t * 0.3) * 80, now, 0.8);
      set(nodes.crg.gain, night * (1 - rain) * 0.012);
      if (now > nextBird) { nextBird = now + 1.5 + Math.random() * 5; if (night < 0.3 && rain < 0.3) chirp(now + 0.05); }
      const dawnDusk = Math.abs(hours - 6.5) < 1 || Math.abs(hours - 18.3) < 0.8;
      if (now > nextBell) { nextBell = now + 9 + Math.random() * 14; if (dawnDusk) bell(now + 0.05); }
    },
  };
}
