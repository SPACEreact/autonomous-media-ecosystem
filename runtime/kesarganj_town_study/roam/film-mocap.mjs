// Motion transplant: body motion captured or generated elsewhere (HY-Motion text-to-motion,
// ExMR phone-video capture, any SMPL / SMPL-X clip) drives the stylized cast rigs in film mode.
//
// A clip is 22 SMPL body joints per frame in a z-up clip frame (metres, frame 0 pelvis at the
// origin, frame 0 facing +x), plus the pelvis and head forward vectors. tooling/film/mocap_to_film.py
// writes it from a vset canonical .npz. Each frame is turned into the pose operators of
// filmRigCreateSnowRig (spine bend/side/twist, neck and head, aimed upper and fore arms, thigh
// swing/spread and knee) plus root travel, heading and crouch, so the clip plays on any cast rig
// whatever its proportions.
//
//   timeline: [{ do: 'mocap', clip: 'sit_give', speed: 1, dur: 4.0, loop: false, mirror: false }]
//
// `clip` is a key of FILM_MOCAP (built-in clips, film-mocap-clips.mjs) or a URL of a clip JSON
// (fetched before the film starts). Plain script module (no import/export), packed before
// film-director.mjs. Requires THREE (global) only when a film plays.

const FILM_MOCAP = (typeof FILM_MOCAP_BUILTIN === 'object' && FILM_MOCAP_BUILTIN) ? { ...FILM_MOCAP_BUILTIN } : {};
const FILM_MOCAP_CACHE = {};
// SMPL body joint indices
const MJ = { pelvis: 0, hipL: 1, hipR: 2, spine1: 3, kneeL: 4, kneeR: 5, spine2: 6, ankleL: 7, ankleR: 8, spine3: 9, footL: 10, footR: 11,
  neck: 12, collarL: 13, collarR: 14, head: 15, shL: 16, shR: 17, elL: 18, elR: 19, wrL: 20, wrR: 21 };
// mirror swaps left/right joints and flips the lateral axis
const MJ_MIRROR = [0, 2, 1, 3, 5, 4, 6, 8, 7, 9, 11, 10, 12, 14, 13, 15, 17, 16, 19, 18, 21, 20];

function filmMocapDecode(raw) {
  if (raw && raw.__decoded) return raw;
  const b64 = (s) => { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  const j16 = new Int16Array(b64(raw.joints).buffer);
  const n = raw.frames, J = new Float32Array(n * 66);
  for (let i = 0; i < J.length; i++) J[i] = j16[i] / 1000;
  const dir = (s) => { const v = new Int8Array(b64(s).buffer); const out = new Float32Array(n * 3); for (let i = 0; i < out.length; i++) out[i] = v[i] / 127; return out; };
  return { __decoded: true, name: raw.name || '', fps: raw.fps || 30, n, J, pf: dir(raw.pelvisFwd), hf: dir(raw.headFwd),
    height: raw.height || 1.7, pelvisRest: raw.pelvisRest || 0.93, source: raw.source || '', duration: (n - 1) / (raw.fps || 30) };
}

function filmMocapGet(name) {
  if (name && typeof name === 'object') return filmMocapDecode(name);
  if (FILM_MOCAP[name]) return (FILM_MOCAP[name] = filmMocapDecode(FILM_MOCAP[name]));
  const c = FILM_MOCAP_CACHE[name]; return c && c.clip ? c.clip : null;
}

function filmMocapRegister(name, raw) { FILM_MOCAP[name] = raw; return filmMocapGet(name); }

// true when every mocap clip the script names is available; otherwise starts fetching and calls
// onReady once they arrive (the director retries play()).
function filmMocapReady(script, onReady) {
  const need = new Set();
  for (const a of script.actors || []) for (const c of a.timeline || []) if (c.do === 'mocap' && typeof c.clip === 'string' && !filmMocapGet(c.clip)) need.add(c.clip);
  if (!need.size) return true;
  const pending = [...need].map((u) => {
    if (!FILM_MOCAP_CACHE[u]) FILM_MOCAP_CACHE[u] = { p: fetch(u).then((r) => { if (!r.ok) throw new Error(u + ': ' + r.status); return r.json(); }).then((raw) => { FILM_MOCAP_CACHE[u].clip = filmMocapDecode(raw); }) };
    return FILM_MOCAP_CACHE[u].p;
  });
  Promise.all(pending).then(() => onReady && onReady(), (e) => { console.warn('[film-mocap]', e); });
  return false;
}

function filmMocapDuration(c) {
  const clip = filmMocapGet(c.clip); if (!clip) return c.dur || 1;
  return c.dur || clip.duration / (c.speed || 1);
}

// Sample joint j of frame position x (fractional) into out [x, y, z]
function filmMocapJoint(clip, x, j, out, mirror) {
  const n = clip.n, i = Math.max(0, Math.min(n - 1, Math.floor(x))), k = Math.min(n - 1, i + 1), u = Math.max(0, Math.min(1, x - i));
  const jj = mirror ? MJ_MIRROR[j] : j;
  const a = (i * 22 + jj) * 3, b = (k * 22 + jj) * 3, J = clip.J;
  out[0] = J[a] + (J[b] - J[a]) * u; out[1] = (J[a + 1] + (J[b + 1] - J[a + 1]) * u) * (mirror ? -1 : 1); out[2] = J[a + 2] + (J[b + 2] - J[a + 2]) * u;
  return out;
}
function filmMocapDir(arr, n, x, out, mirror) {
  const i = Math.max(0, Math.min(n - 1, Math.floor(x))), k = Math.min(n - 1, i + 1), u = Math.max(0, Math.min(1, x - i));
  for (let c = 0; c < 3; c++) out[c] = arr[i * 3 + c] + (arr[k * 3 + c] - arr[i * 3 + c]) * u;
  if (mirror) out[1] = -out[1];
  return out;
}

// Pose of a clip at time t (seconds into the action). Pure math, no THREE: returns
//  root: { x, y } pelvis travel in the clip's frame-0 heading frame (metres, unscaled), yaw (rad,
//        relative to frame 0), drop (metres the pelvis sits below its standing height, unscaled)
//  P: pose operator values for filmRigCreateSnowRig.pose (radians / unit direction vectors in the
//     body frame [forward, left, up]).
function filmMocapPose(clip, t, opt = {}) {
  const speed = opt.speed || 1, mirror = Boolean(opt.mirror);
  let x = t * speed * clip.fps;
  if (opt.loop) x = x % Math.max(1, clip.n - 1);
  const J = {}; for (const k in MJ) J[k] = filmMocapJoint(clip, x, MJ[k], [0, 0, 0], mirror);
  const p0 = filmMocapJoint(clip, 0, 0, [0, 0, 0], mirror);
  const pf = filmMocapDir(clip.pf, clip.n, x, [0, 0, 0], mirror), pf0 = filmMocapDir(clip.pf, clip.n, 0, [0, 0, 0], mirror);
  const hf = filmMocapDir(clip.hf, clip.n, x, [0, 0, 0], mirror);
  const yaw0 = Math.atan2(pf0[1], pf0[0]);
  const yaw = Math.atan2(pf[1], pf[0]);
  // body frame from the pelvis heading
  const f = [Math.cos(yaw), Math.sin(yaw), 0], l = [-Math.sin(yaw), Math.cos(yaw), 0];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const flu = (v) => [v[0] * f[0] + v[1] * f[1], v[0] * l[0] + v[1] * l[1], v[2]];
  const nrm = (v) => { const L = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / L, v[1] / L, v[2] / L]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // root travel expressed in the frame-0 heading frame
  const c0 = Math.cos(-yaw0), s0 = Math.sin(-yaw0), dx = J.pelvis[0] - p0[0], dy = J.pelvis[1] - p0[1];
  const root = { x: dx * c0 - dy * s0, y: dx * s0 + dy * c0, yaw: Math.atan2(Math.sin(yaw - yaw0), Math.cos(yaw - yaw0)), drop: clip.pelvisRest - J.pelvis[2] };
  // spine
  const sp = nrm(flu(sub(J.spine3, J.pelvis)));
  const spineFwd = Math.atan2(sp[0], sp[2]), spineSide = Math.atan2(-sp[1], sp[2]);
  const sh = flu(sub(J.shL, J.shR)), hp = flu(sub(J.hipL, J.hipR));
  const spineTwist = Math.atan2(-sh[0], sh[1]) - Math.atan2(-hp[0], hp[1]);
  // neck and head
  const hv = nrm(flu(sub(J.head, J.neck)));
  const pitch = Math.atan2(hv[0], hv[2]) - spineFwd;
  const hfl = flu(hf);
  const headYaw = Math.atan2(hfl[1], hfl[0]) - spineTwist;
  const P = { spineFwd, spineSide, spineTwist, neckFwd: pitch * 0.4, headFwd: pitch * 0.6, headYaw: Math.max(-1.4, Math.min(1.4, headYaw)), headRoll: 0 };
  for (const [S, sh_, el, wr] of [['L', J.shL, J.elL, J.wrL], ['R', J.shR, J.elR, J.wrR]]) {
    P['arm' + S] = { aimW: 1, aimUpper: nrm(flu(sub(el, sh_))), aimFore: nrm(flu(sub(wr, el))), fwd: 0, out: 0, elbow: 0, twist: 0, wrist: 0, wristSide: 0, grip: 0.15, shrug: 0 };
  }
  for (const [S, sg, hip, kn, an] of [['L', 1, J.hipL, J.kneeL, J.ankleL], ['R', -1, J.hipR, J.kneeR, J.ankleR]]) {
    const d = nrm(flu(sub(kn, hip))), s = nrm(flu(sub(an, kn)));
    const knee = Math.acos(Math.max(-1, Math.min(1, dot(d, s))));
    P['leg' + S] = { fwd: Math.atan2(d[0], -d[2]), out: Math.asin(Math.max(-1, Math.min(1, sg * d[1]))), knee };
  }
  return { root, P };
}

// Director side: start, root motion and the pose override for one actor.
function filmMocapStart(A, c, now) {
  const clip = filmMocapGet(c.clip);
  if (!clip) { console.warn('[film-mocap] missing clip', c.clip); A.mocap = null; return; }
  const scale = (A.heightM || 1.7) / (clip.height || 1.7);
  A.mocap = { clip, c, t0: now, x0: A.pos.x, y0: A.pos.y, yaw0: A.yaw, scale, last: null };
}
function filmMocapRoot(A, now) {
  const M = A.mocap; if (!M) return null;
  const s = filmMocapPose(M.clip, now - M.t0, M.c);
  const r = s.root, cy = Math.cos(M.yaw0), sy = Math.sin(M.yaw0);
  A.pos.x = M.x0 + (r.x * cy - r.y * sy) * M.scale * (M.c.travel ?? 1);
  A.pos.y = M.y0 + (r.x * sy + r.y * cy) * M.scale * (M.c.travel ?? 1);
  A.yaw = M.yaw0 + r.yaw;
  M.last = s;
  return s;
}
// partial: only the lower body (legs, seat, spine lean) follows the held clip, so a seated actor can
// still turn to look, talk and gesture with the film's own layers.
function filmMocapApply(A, P, partial = false) {
  const M = A.mocap; if (!M || !M.last) return;
  const m = M.last.P, w = M.c.weight ?? 1;
  const mix = (a, b) => a + (b - a) * w;
  for (const k of partial ? ['spineFwd', 'spineSide'] : ['spineFwd', 'spineSide', 'spineTwist', 'neckFwd', 'headFwd', 'headYaw', 'headRoll']) P[k] = mix(P[k] || 0, m[k]);
  for (const S of ['L', 'R']) {
    const a = P['arm' + S] || {}, b = m['arm' + S];
    if (!partial) P['arm' + S] = { ...a, aimW: w, aimUpper: b.aimUpper, aimFore: b.aimFore, fwd: (a.fwd || 0) * (1 - w), out: (a.out || 0) * (1 - w), elbow: (a.elbow || 0) * (1 - w), twist: (a.twist || 0) * (1 - w), grip: b.grip };
    const la = P['leg' + S] || {}, lb = m['leg' + S];
    P['leg' + S] = { fwd: mix(la.fwd || 0, lb.fwd), out: mix(la.out || 0, lb.out), knee: mix(la.knee || 0, lb.knee) };
  }
  // the rig's feet stay at the holder origin, so the pelvis drop lowers the whole body
  A.body.crouch = Math.max(0, M.last.root.drop * M.scale * w);
}

if (typeof window !== 'undefined') window.__kesarganjMocap = { clips: FILM_MOCAP, get: filmMocapGet, register: filmMocapRegister, pose: filmMocapPose, joints: MJ };
if (typeof module !== 'undefined' && module.exports) module.exports = { filmMocapPose, filmMocapDecode, filmMocapGet, filmMocapRegister, filmMocapReady, filmMocapDuration, MJ, FILM_MOCAP };
