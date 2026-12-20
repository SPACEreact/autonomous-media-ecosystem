// Phone as the camera: the phone's gyroscope steers the shot, like an operator holding the camera.
//
//  * In a film, the scripted camera stays the base and the phone adds its turn on top (recentred when
//    switched on, limited to +-60 deg yaw and +-40 deg pitch), so you re-frame and add real handheld
//    life while the actors play. Pinch zooms the lens (in a film: on top of the shot's focal length).
//  * In roam mode, the camera stands where you are and looks where the phone points; walk with the
//    joystick as usual. ⏺ Record live captures it.
// On with the Studio "📱 Phone camera" toggle (iOS asks for motion permission on that tap).
// Plain script module (no import/export).

const kgPhoneCam = (() => {
  if (typeof window === 'undefined') return {};
  const S = { on: false, q: null, q0: null, base: null, zoom: 1, pinch: null, has: false };
  let orientDeg = 0, sensorTimer = null;
  function devQuat(a, b, g) {
    const D = Math.PI / 180;
    const e = new THREE.Euler(b * D, a * D, -g * D, 'YXZ');
    const q = new THREE.Quaternion().setFromEuler(e);
    q.multiply(new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)));                // camera looks out of the back of the screen
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -orientDeg * D));
    return q;
  }
  function onOrient(e) {
    if (!S.on || ![e.alpha, e.beta, e.gamma].every(Number.isFinite)) return;
    S.has = true;
    orientDeg = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    S.q = devQuat(e.alpha, e.beta, e.gamma);
    if (!S.q0) S.q0 = S.q.clone();
  }
  // delta in the camera's own frame, clamped
  function delta() {
    if (!S.q || !S.q0) return null;
    const d = S.q0.clone().invert().multiply(S.q);
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(d);
    const yaw = Math.max(-1.05, Math.min(1.05, Math.atan2(-f.x, -f.z))), pitch = Math.max(-0.7, Math.min(0.7, Math.asin(Math.max(-1, Math.min(1, f.y)))));
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(d); const roll = Math.max(-0.35, Math.min(0.35, Math.atan2(-up.x, up.y)));
    return { yaw, pitch, roll };
  }
  function onTouch(e) {
    if (!S.on || e.touches.length !== 2) { S.pinch = null; return; }
    const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    if (S.pinch) S.zoom = Math.max(0.5, Math.min(4, S.zoom * (d / S.pinch)));
    S.pinch = d;
  }
  async function enable() {
    try { if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') throw new Error('Motion access was not allowed.'); } }
    catch (e) { kgStudio?.toast?.(String(e.message || e)); return false; }
    window.addEventListener('deviceorientation', onOrient);
    window.addEventListener('touchmove', onTouch, { passive: true }); window.addEventListener('touchend', onTouch, { passive: true });
    S.on = true; S.q = S.q0 = S.pinch = null; S.zoom = 1; S.has = false;
    const st = window.kesarganjStatus?.(); S.base = { yaw: st?.yaw ?? 0, tilt: st?.tilt ?? 0 };
    clearTimeout(sensorTimer);
    sensorTimer = setTimeout(() => { if (S.on && !S.has) kgStudio?.toast?.('No gyroscope here: the phone camera needs a phone or tablet.', 5); }, 1500);
    kgStudio?.toast?.('Phone camera on: hold the phone where you want to look, it is centred now');
    return true;
  }
  function disable() {
    S.on = false; clearTimeout(sensorTimer); window.removeEventListener('deviceorientation', onOrient);
    window.removeEventListener('touchmove', onTouch); window.removeEventListener('touchend', onTouch);
    if (!window.__kesarganjFilm?.active) window.__kesarganjCycle?.setCameraOverride?.(null);
    return false;
  }
  // film: on top of the scripted camera
  (window.__kesarganjCamHooks = window.__kesarganjCamHooks || []).push((camera) => {
    if (!S.on) return; const d = delta(); if (!d) return;
    camera.rotateY(d.yaw); camera.rotateX(d.pitch); camera.rotateZ(d.roll);
    if (S.zoom !== 1) { camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / S.zoom)); camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld(true);
  });
  // roam: where you stand, looking where the phone points
  (window.__kesarganjFrameHooks = window.__kesarganjFrameHooks || []).push({ name: 'kesarganj-phonecam', update() {
    if (!S.on || window.__kesarganjFilm?.active || window.__kesarganjOperator?.on) return;
    const d = delta(); const st = window.kesarganjStatus?.(); if (!d || !st) return;
    const p = st.pose;
    window.__kesarganjCycle?.setCameraOverride?.({ pose: [p[0], p[1], p[2] + 1.6], yaw: S.base.yaw + d.yaw, tilt: S.base.tilt + d.pitch, fov: 50 / S.zoom });
  } });
  if (typeof kgStudio === 'object') kgStudio.add({ id: 'phone', label: '📱 Phone camera', title: 'Steer the camera with the phone (gyroscope)', toggle: true, state: false,
    onClick: () => (S.on ? disable() : enable()) });
  window.__kesarganjPhoneCam = S;
  return S;
})();
