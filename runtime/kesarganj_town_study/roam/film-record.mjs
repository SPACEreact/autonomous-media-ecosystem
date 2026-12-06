// Record films to MP4 inside the browser, on a phone or a desktop, with no server and no ffmpeg.
//
//  * Offline (every frame, exact): the page reloads with ?film=<name> or ?scene=<text> plus
//    &record=1&deterministic=1. Each frame is stepped with the director's renderFrame (fixed time step,
//    sub-frame motion blur), copied from the canvas into a WebCodecs VideoEncoder (H.264) and muxed
//    by mp4-muxer (vendor/, MIT). The MP4 downloads when the film ends. Video only: the offline
//    film-shoot.cjs adds the ambience, footsteps and voices.
//  * Live (real time, what you see): ⏺ Record live captures the canvas stream with MediaRecorder,
//    for the auto-film operator and the phone camera. Stop it with the same button.
// Plain script module (no import/export); needs vendor/mp4-muxer.js packed before it.

const kgRecorder = (() => {
  const qs = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
  const S = { busy: false, live: null };
  function reloadFor(param, value, extra = {}) {
    const u = new URL(location.href);
    for (const k of ['film', 'scene', 'record', 'deterministic', 'drs', 'fps', 'samples']) u.searchParams.delete(k);
    u.searchParams.set(param, value); u.searchParams.set('record', '1'); u.searchParams.set('deterministic', '1'); u.searchParams.set('drs', '0');
    for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v);
    location.href = u.toString();
  }
  function recordFilm(name, opt = {}) { reloadFor('film', name, opt); }
  function recordScene(text, opt = {}) {
    const b64 = btoa(unescape(encodeURIComponent(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    reloadFor('scene', b64, opt);
  }
  async function pickCodec(w, h, fps) {
    for (const codec of ['avc1.640033', 'avc1.640028', 'avc1.4d0028', 'avc1.42e01f']) {
      const cfg = { codec, width: w, height: h, bitrate: Math.round(w * h * fps * 0.25), framerate: fps, latencyMode: 'quality' };
      try { const r = await VideoEncoder.isConfigSupported(cfg); if (r.supported) return cfg; } catch (e) { /* try the next */ }
    }
    return null;
  }
  async function runOffline() {
    if (S.busy) return; S.busy = true;
    const toast = (m, s) => (typeof kgStudio === 'object' ? kgStudio.toast(m, s || 4) : console.log(m));
    if (typeof VideoEncoder === 'undefined' || typeof Mp4Muxer === 'undefined') { toast('This browser has no WebCodecs video encoder. Use film-shoot.cjs on a computer.', 8); S.busy = false; return; }
    const F = window.__kesarganjFilm;
    for (let i = 0; i < 900 && !(F && F.active); i++) { window.__kesarganjCycle?.step?.(1 / 24); await new Promise((r) => setTimeout(r, 100)); }
    if (!F.active) { toast('The film did not start.'); S.busy = false; return; }
    const fps = +(qs.get('fps') || 24), samples = +(qs.get('samples') || 2);
    const cv = F.renderer.domElement;
    const w = cv.width & ~1, h = cv.height & ~1;
    const cfg = await pickCodec(w, h, fps);
    if (!cfg) { toast('No H.264 encoder for ' + w + 'x' + h + ' here.'); S.busy = false; return; }
    const muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: 'avc', width: w, height: h, frameRate: fps }, fastStart: 'in-memory' });
    let encErr = null;
    const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { encErr = e; } });
    enc.configure(cfg);
    const t0 = performance.now();
    let f = 0;
    for (; f < 60 * 60 * fps; f++) {
      F.renderFrame(f, fps, samples, 0.5, true);
      const frame = new VideoFrame(cv, { timestamp: Math.round((f * 1e6) / fps), duration: Math.round(1e6 / fps), visibleRect: { x: 0, y: 0, width: w, height: h } });
      enc.encode(frame, { keyFrame: f % (fps * 2) === 0 }); frame.close();
      if (encErr) break;
      if (enc.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 0));
      if (f % fps === 0) { toast(`Recording ${(f / fps).toFixed(0)} s … ${((performance.now() - t0) / 1000 / Math.max(1, f)).toFixed(2)} s/frame`, 2); await new Promise((r) => setTimeout(r, 0)); }
      if (F.done) break;
    }
    await enc.flush(); muxer.finalize();
    if (encErr) { toast('Encoder error: ' + encErr.message, 8); S.busy = false; return; }
    const blob = new Blob([muxer.target.buffer], { type: 'video/mp4' });
    const name = ((F.script && F.script.title) || qs.get('film') || 'kesarganj').replace(/[^\wऀ-ॿ -]+/g, '').trim().replace(/\s+/g, '_') + '.mp4';
    S.last = { blob, name, frames: f + 1, w, h, fps };
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    toast(`Saved ${name}: ${(f + 1)} frames, ${(blob.size / 1e6).toFixed(1)} MB`, 8);
    S.busy = false;
  }
  function toggleLive() {
    if (S.live) { S.live.stop(); return false; }
    const cv = window.__kesarganjFilm?.renderer?.domElement || document.getElementById('view');
    const stream = cv.captureStream(30);
    const type = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm'].find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
    if (!type) { kgStudio?.toast?.('This browser cannot record the canvas.'); return false; }
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12e6 }); const parts = [];
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    rec.onstop = () => {
      const blob = new Blob(parts, { type: type.split(';')[0] }); S.live = null;
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'kesarganj_live.' + (type.includes('mp4') ? 'mp4' : 'webm'); document.body.appendChild(a); a.click();
      kgStudio?.setState?.('live', false); kgStudio?.toast?.('Saved the live recording');
    };
    rec.start(1000); S.live = rec; kgStudio?.toast?.('Recording live… press ⏺ Record live again to stop');
    return true;
  }
  if (typeof window !== 'undefined') {
    window.__kesarganjRecorder = { recordFilm, recordScene, runOffline, toggleLive, state: S };
    if (qs.get('record') === '1') setTimeout(runOffline, 500);
    if (typeof kgStudio === 'object') {
      kgStudio.add({ id: 'rec', label: '⏺ Record film', title: 'Render the selected film frame by frame to an MP4 (reloads the page)', onClick() {
        const sel = [...document.querySelectorAll('#dream-drawer select')].find((s) => [...s.options].some((o) => window.__kesarganjFilm?.scripts?.[o.value]));
        recordFilm(sel ? sel.value : Object.keys(window.__kesarganjFilm?.scripts || { 'farmer-returns': 1 })[0]);
      } });
      kgStudio.add({ id: 'live', label: '⏺ Record live', title: 'Record what is on screen in real time', toggle: true, state: false, onClick: toggleLive });
    }
  }
  return { recordFilm, recordScene, runOffline, toggleLive };
})();
