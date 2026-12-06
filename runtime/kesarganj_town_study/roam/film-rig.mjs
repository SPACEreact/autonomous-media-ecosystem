// Film rig layer for the stylized cast (Snow-style DEF-* rigs exported flat: most deform bones are
// roots in armature space, so the clips key every face bone's absolute pose).
//
//  * rigidFaceClip(): rebuilds a clip so every face bone rides rigidly on DEF-Head. The source clips
//    carry a generic talk flap and idle blinks; the film drives the face itself.
//  * createSnowRig(): pose operators that rotate or move a set of bones about a live pivot in world
//    space (spine bend, neck and head, shoulders, arms, elbows, wrists, thighs and knees, jaw), and
//    a face layer (jaw from the voice, lip width and rounding, sibilants, smile and frown, brows,
//    squint, blinks, eye gaze).
// Requires THREE (global).

const FILM_RIG_FACE_RE = /cheek|eyebrow|forehead|nose|nostril|chin|jaw|teeth|tongue|lip|eye|ear|temple|ponytail/;
// Rain-style rigs (the female and child cast) keep more face bones flat at the armature root
const FILM_RIG_FACE_RE_RAIN = /cheek|eyebrow|forehead|nose|nostril|chin|jaw|teeth|tongue|lip|eye|(?<!for)ear|temple|ponytail|crease|laugh|facering/;   // not forearm
const FILM_RIG_IS_RAIN = (bonesByKey) => Boolean(bonesByKey.defjaw && !bonesByKey.defjaw1l);
const FILM_RIG_KEY = (n) => (n || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function filmRigRigidFaceClip(clip, bonesByKey) {
  const head = bonesByKey.defhead; if (!head) return clip;
  const FRE = FILM_RIG_IS_RAIN(bonesByKey) ? FILM_RIG_FACE_RE_RAIN : FILM_RIG_FACE_RE;
  const isFace = (b) => b && FRE.test(FILM_RIG_KEY(b.name)) && !(b.parent && b.parent.isBone && FRE.test(FILM_RIG_KEY(b.parent.name)));
  const trackOf = (name, prop) => clip.tracks.find((t) => t.name === name + '.' + prop);
  const hp = trackOf(head.name, 'position'), hq = trackOf(head.name, 'quaternion');
  if (!hp && !hq) return clip;
  const times = Array.from(new Set([...(hp ? hp.times : []), ...(hq ? hq.times : [])])).sort((a, b) => a - b);
  const sample = (track, t, n, out) => {
    if (!track) return out;
    const tt = track.times, v = track.values;
    let i = 0; while (i < tt.length - 1 && tt[i + 1] <= t) i++;
    const j = Math.min(i + 1, tt.length - 1), u = tt[j] > tt[i] ? Math.min(1, Math.max(0, (t - tt[i]) / (tt[j] - tt[i]))) : 0;
    if (n === 4) { const a = new THREE.Quaternion().fromArray(v, i * 4), b = new THREE.Quaternion().fromArray(v, j * 4); return out.copy(a.slerp(b, u)); }
    return out.set(v[i * 3] + (v[j * 3] - v[i * 3]) * u, v[i * 3 + 1] + (v[j * 3 + 1] - v[i * 3 + 1]) * u, v[i * 3 + 2] + (v[j * 3 + 2] - v[i * 3 + 2]) * u);
  };
  const Hrest = new THREE.Matrix4().compose(head.userData.__restP || head.position, head.userData.__restQ || head.quaternion, new THREE.Vector3(1, 1, 1));
  const HrestInv = Hrest.clone().invert();
  const faces = Object.values(bonesByKey).filter((b) => b !== head && isFace(b) && b.parent === head.parent);
  const drop = new Set(faces.flatMap((b) => [b.name + '.position', b.name + '.quaternion', b.name + '.scale']));
  const tracks = clip.tracks.filter((t) => !drop.has(t.name));
  const P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), M = new THREE.Matrix4();
  const per = faces.map((b) => ({ b, rest: new THREE.Matrix4().compose(b.userData.__restP || b.position, b.userData.__restQ || b.quaternion, S), pos: [], quat: [] }));
  for (const t of times) {
    sample(hp, t, 3, P.copy(head.userData.__restP || head.position)); sample(hq, t, 4, Q.copy(head.userData.__restQ || head.quaternion));
    const H = new THREE.Matrix4().compose(P, Q, S).multiply(HrestInv);
    for (const f of per) {
      M.multiplyMatrices(H, f.rest);
      const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); M.decompose(p, q, s);
      f.pos.push(p.x, p.y, p.z); f.quat.push(q.x, q.y, q.z, q.w);
    }
  }
  for (const f of per) {
    tracks.push(new THREE.VectorKeyframeTrack(f.b.name + '.position', times, f.pos));
    tracks.push(new THREE.QuaternionKeyframeTrack(f.b.name + '.quaternion', times, f.quat));
  }
  return new THREE.AnimationClip(clip.name + '-film', clip.duration, tracks);
}

function filmRigCreateSnowRig(root) {
  const V3 = THREE.Vector3, Q4 = THREE.Quaternion, M4 = THREE.Matrix4;
  const bones = {}; let skinned = null;
  root.traverse((o) => { if (o.isBone) bones[FILM_RIG_KEY(o.name)] = o; if (o.isSkinnedMesh && !skinned) skinned = o; });
  if (!bones.defhead || !(bones.defjaw1l || bones.defjaw) || !skinned) return null;
  const skel = skinned.skeleton;
  const bindIdx = new Map(skel.bones.map((b, i) => [b, i]));
  const all = Object.values(bones);
  // Rain-style rig: Thigh1/Shin1/Upperarm1/Forearm1/Hand are separate roots, the spine is a chain
  // (Spine1-3, Neck) and the head a root. Alias the Snow names the director and pose use.
  const rain = FILM_RIG_IS_RAIN(bones);
  if (rain) {
    for (const s of ['l', 'r']) {
      bones['defwrist' + s] = bones['defwrist' + s] || bones['defhand' + s];
      bones['deffingermiddle1' + s] = bones['deffingermiddle1' + s] || bones['defmiddle1' + s];
      bones['defknee1' + s] = bones['defknee1' + s] || bones['defshin1' + s];
      bones['defshoulder' + s] = bones['defshoulder' + s] || bones['defclavicle' + s];
    }
    bones.defspine = bones.defspine || bones.defspine1;
    bones.defchest = bones.defchest || bones.defspine3;
  }
  const k = FILM_RIG_KEY;
  const pick = (re) => all.filter((b) => re.test(k(b.name)));
  // only bones with no ancestor also moved by the same operator (else they move twice)
  const roots = (list) => { const s = new Set(list); return list.filter((b) => { for (let p = b.parent; p; p = p.parent) if (s.has(p)) return false; return true; }); };
  const side = (s) => (b) => k(b.name).endsWith(s);
  const face = pick(rain ? FILM_RIG_FACE_RE_RAIN : FILM_RIG_FACE_RE);
  const headG = roots([bones.defhead, ...face]);
  const neckG = roots([bones.defneck, bones.defhead, ...face].filter(Boolean));
  // fingers ride the hand on the Rain rig, so they are not posed separately there
  const fingers = (s) => (rain ? [] : pick(/^deffinger/).filter(side(s)));
  const rainArm = (s) => (rain ? [bones['defforearm1' + s], bones['defhand' + s], ...pick(/^defcorupperarm/).filter(side(s))] : []);
  const armG = (s) => roots([bones['defupperarm1' + s], ...fingers(s), ...rainArm(s)].filter(Boolean));
  const foreG = (s) => roots([bones['defforearm1' + s], ...fingers(s), ...(rain ? [bones['defhand' + s]] : [])].filter(Boolean));
  const handG = (s) => roots([bones['defwrist' + s], ...fingers(s)].filter(Boolean));
  const shoulderG = (s) => roots([bones['defshoulder' + s], bones['defupperarm1' + s], ...fingers(s), ...rainArm(s), ...(rain ? pick(/^defcorclavicle/).filter(side(s)) : [])].filter(Boolean));
  const upperG = roots([bones.defspine, bones.defneck, bones.defhead, ...face, ...(rain ? pick(/^defscarf/) : []), ...['l', 'r'].flatMap((s) => shoulderG(s))].filter(Boolean));
  const rainLeg = (s, thigh) => (rain ? [bones['defshin1' + s], bones['deffoot' + s], bones['deftoe' + s], ...pick(/^defcorshin(bot|cap)/).filter(side(s)),
    ...(thigh ? [bones['defthigh1' + s], ...pick(/^defcor(thighback|shintop)/).filter(side(s))] : [])] : []);
  const thighG = (s) => roots([bones['defthigh1' + s], ...rainLeg(s, true)].filter(Boolean));
  const kneeG = (s) => roots([bones['defknee1' + s], ...rainLeg(s, false)].filter(Boolean));
  const jawG = roots(pick(rain ? /^def(jaw$|lipbot|teethbot|tongue|chin)/ : /^def(jaw\d|chin|teethlower|outerlipbot|lipbot|tongue1$|jawbridge)/));
  const cornerG = pick(rain ? /^def(lipbotacross|liptopacross)(l|r)$/ : /^defouterlipcorner/);
  const upperLipG = pick(rain ? /^def(liptop|noselip)/ : /^def(outerliptop|liptop|lipnose)/);
  const lowerCheekG = pick(/^defcheek1/);
  const browG = (s) => pick(rain ? /^defeyebrow(lower|upper|across)\d/ : /^def(eyebrow|eyebrowskin)\d/).filter(side(s));
  const browInnerG = pick(rain ? /^defeyebrow(lower|upper)1/ : /^def(eyebrow0|eyebrow01|eyebrow1|eyebrowscenter|eyebrowskin1)/);
  const foreheadG = pick(/^defforehead/);
  const lidTopG = (s) => roots(pick(/^defeyelid(top|topouter)/).filter(side(s)));
  const lidBotG = (s) => roots(pick(/^defeyelid(bot|botouter)/).filter(side(s)));
  const cheekUpG = (s) => pick(/^defcheek(2|3)/).filter(side(s));
  const eyeG = (s) => roots(pick(/^defeye(l|r)$|^defeyehighlight|^defeyering/).filter(side(s)));

  const tmpM = new M4(), tmpM2 = new M4(), invP = new M4();
  const pos = (b) => b.getWorldPosition(new V3());
  const restWorldQuat = (b) => {
    const i = bindIdx.get(b); if (i === undefined) return new Q4();
    tmpM.copy(skel.boneInverses[i]).invert().premultiply(skinned.bindMatrixInverse).premultiply(skinned.matrixWorld);
    const p = new V3(), q = new Q4(), s = new V3(); tmpM.decompose(p, q, s); return q;
  };
  // the character's frame (forward, left, up) carried by a bone's rotation away from bind
  function frame(b, base) {
    if (rain) return rainFrame(b, base);
    const d = b.getWorldQuaternion(new Q4()).multiply(restWorldQuat(b).invert());
    return { f: base.f.clone().applyQuaternion(d), l: base.l.clone().applyQuaternion(d), u: base.u.clone().applyQuaternion(d) };
  }
  // Rain bind orientations do not match their rest pose, so its frames come from bone positions:
  // head (up to the crown, forward to the upper lip), chest (up the spine, left across the
  // shoulders); anything else uses the character frame.
  function rainFrame(b, base) {
    const ortho = (u, fHint) => {
      u.normalize(); const f = fHint.addScaledVector(u, -fHint.dot(u)).normalize();
      return { f, l: new V3().crossVectors(u, f).normalize(), u };
    };
    if (b === bones.defhead && bones.defheadtop && bones.defliptopacrossm) {
      return ortho(pos(bones.defheadtop).sub(pos(bones.defhead)), pos(bones.defliptopacrossm).sub(pos(bones.defhead)));
    }
    if (b === bones.defchest && bones.defneck && bones.defspine1 && bones.defupperarm1l && bones.defupperarm1r) {
      const u = pos(bones.defneck).sub(pos(bones.defspine1)).normalize();
      const l = pos(bones.defupperarm1l).sub(pos(bones.defupperarm1r)); l.addScaledVector(u, -l.dot(u)).normalize();
      return { f: new V3().crossVectors(l, u).normalize(), l, u };
    }
    return { f: base.f.clone(), l: base.l.clone(), u: base.u.clone() };
  }
  function apply(list, m) {
    for (const b of list) {
      b.updateWorldMatrix(true, false);
      tmpM2.multiplyMatrices(m, b.matrixWorld);
      invP.copy(b.parent.matrixWorld).invert();
      tmpM2.premultiply(invP).decompose(b.position, b.quaternion, b.scale);
      b.updateMatrixWorld(true);
    }
  }
  function rotate(list, pivot, axis, ang) {
    if (!list.length || Math.abs(ang) < 1e-5) return;
    const m = new M4().makeTranslation(pivot.x, pivot.y, pivot.z)
      .multiply(new M4().makeRotationAxis(axis.clone().normalize(), ang))
      .multiply(new M4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
    apply(list, m);
  }
  function move(list, v) { if (!list.length || v.lengthSq() < 1e-12) return; apply(list, new M4().makeTranslation(v.x, v.y, v.z)); }
  const mid = (a, b) => pos(a).add(pos(b)).multiplyScalar(0.5);

  // P: pose values (radians unless noted); base: character frame { f, l, u } in world
  function pose(P, base) {
    root.updateMatrixWorld(true);
    const D = THREE.MathUtils.degToRad;
    const SK = (typeof location !== 'undefined' && new URLSearchParams(location.search).get('rigSkip')) || '';
    // body: spine bend forward / sideways / twist about the spine root
    if (bones.defspine && !SK.includes('spine')) {
      const pv = pos(bones.defspine);
      rotate(upperG, pv, base.l, P.spineFwd || 0);           // + about the left axis tips the chain forward
      rotate(upperG, pv, base.f, P.spineSide || 0);
      rotate(upperG, pv, base.u, P.spineTwist || 0);
    }
    const chestB = bones.defchest || bones.defspine;
    const chest = chestB ? frame(chestB, base) : base;
    for (const s of ['l', 'r']) {
      const A = P['arm' + s.toUpperCase()]; if (!A || SK.includes('arm')) continue;
      const sgn = s === 'l' ? 1 : -1;
      const sh = bones['defshoulder' + s], ua = bones['defupperarm1' + s], fa = bones['defforearm1' + s], wr = bones['defwrist' + s];
      if (sh && A.shrug) rotate(shoulderG(s), pos(sh), chest.f, -sgn * A.shrug);
      if (ua) {
        const pv = pos(ua);
        rotate(armG(s), pv, chest.l, -(A.fwd || 0));                 // swing forward (+) / back (-)
        rotate(armG(s), pv, chest.f, sgn * (A.out || 0));            // abduct away from the body (+)
        rotate(armG(s), pv, pos(ua).sub(pos(bones['defforearm1' + s] || ua)).normalize(), sgn * (A.twist || 0));
      }
      if (fa && A.elbow) {
        const upperDir = pos(fa).sub(pos(ua)).normalize();
        const hinge = new V3().crossVectors(upperDir, chest.f).normalize();
        if (hinge.lengthSq() < 0.1) hinge.copy(chest.l);
        rotate(foreG(s), pos(fa), hinge, sgn * A.elbow * (s === 'l' ? -1 : 1) * -1);
      }
      // aimed segments: direction targets in the character frame [fwd, left, up], blended by aimW
      const aim = (list, pivot, from, dirFLU, w) => {
        if (!dirFLU || !(w > 0)) return;
        const tgt = new V3().addScaledVector(base.f, dirFLU[0]).addScaledVector(base.l, dirFLU[1]).addScaledVector(base.u, dirFLU[2]).normalize();
        const cur = from.clone().normalize();
        const q = new Q4().setFromUnitVectors(cur, tgt); const id = new Q4(); id.slerp(q, Math.min(1, w));
        const axis = new V3(id.x, id.y, id.z); const sinH = axis.length(); if (sinH < 1e-6) return;
        rotate(list, pivot, axis.divideScalar(sinH), 2 * Math.atan2(sinH, id.w));
      };
      if (ua && fa && A.aimUpper) aim(armG(s), pos(ua), pos(fa).sub(pos(ua)), A.aimUpper, A.aimW ?? 1);
      if (fa && wr && A.aimFore) aim(foreG(s), pos(fa), pos(wr).sub(pos(fa)), A.aimFore, A.aimW ?? 1);
      if (wr && (A.wrist || A.wristSide)) {
        const fr = frame(wr, base);
        rotate(handG(s), pos(wr), fr.l, A.wrist || 0); rotate(handG(s), pos(wr), fr.f, A.wristSide || 0);
      }
      if (A.grip) {
        for (const f of fingers(s)) if (!/thumb/.test(k(f.name)) && /1|2|3/.test(k(f.name)) && !/carpal/.test(k(f.name))) {
          const fr = frame(f, base); f.updateWorldMatrix(true, false);
          rotate([f].filter((b) => !(b.parent && b.parent.isBone && /deffinger/.test(k(b.parent.name)))), pos(f), fr.l, -A.grip * D(55));
        }
      }
    }
    for (const s of ['l', 'r']) {
      const L = P['leg' + s.toUpperCase()]; if (!L) continue;
      const th = bones['defthigh1' + s], kn = bones['defknee1' + s];
      if (th) { rotate(thighG(s), pos(th), base.l, -(L.fwd || 0)); rotate(thighG(s), pos(th), base.f, (s === 'l' ? 1 : -1) * (L.out || 0)); }
      if (kn && L.knee) rotate(kneeG(s), pos(kn), base.l, L.knee);
    }
    // neck and head
    if (bones.defneck && !SK.includes('neck')) {
      const pv = pos(bones.defneck);
      rotate(neckG, pv, chest.l, P.neckFwd || 0);
    }
    const hb = bones.defhead;
    if (!SK.includes('head')) {
      const pv = pos(hb);
      const fr = frame(hb, base);
      rotate(headG, pv, fr.u, P.headYaw || 0);
      rotate(headG, pv, fr.l, P.headFwd || 0);
      rotate(headG, pv, fr.f, P.headRoll || 0);
    }
    // face, in the head's frame
    const H = frame(hb, base);
    const s01 = (x) => Math.max(0, Math.min(1, x || 0));
    const jaw = s01(P.jaw), wide = Math.max(-1, Math.min(1, P.wide || 0)), sib = s01(P.sibil);
    const hinge = rain ? pos(bones.defjaw) : mid(bones.defjaw5l, bones.defjaw5r).addScaledVector(H.u, 0.004);
    const ang = D(10) * jaw * (1 - 0.55 * sib);
    rotate(jawG, hinge, H.l, ang);
    rotate(cornerG, hinge, H.l, ang * 0.45);
    rotate(lowerCheekG, hinge, H.l, ang * 0.3);
    // corners: wide pulls out and back, round pushes in and forward; smile lifts, frown drops
    const smile = (P.smile || 0), sneer = s01(P.sneer);
    for (const c of cornerG) {
      const sg = k(c.name).endsWith('l') ? 1 : -1;
      const v = new V3().addScaledVector(H.l, sg * (0.0035 * wide + 0.0025 * Math.max(0, smile) + 0.002 * sib))
        .addScaledVector(H.u, 0.0035 * smile - 0.001 * Math.max(0, -wide))
        .addScaledVector(H.f, -0.0015 * Math.max(0, wide) + 0.0028 * Math.max(0, -wide));
      move([c], v);
    }
    move(upperLipG, new V3().addScaledVector(H.f, 0.0022 * Math.max(0, -wide)).addScaledVector(H.u, 0.0012 * sneer + 0.0008 * jaw));
    for (const s of ['l', 'r']) move(cheekUpG(s), new V3().addScaledVector(H.u, 0.0028 * Math.max(0, smile) + 0.0015 * s01(P.squint)));
    // brows: raise (+) / lower (-), inner pull for anger and grief, asymmetric bias
    const bu = P.brow || 0, bin = P.browIn || 0;
    for (const s of ['l', 'r']) {
      const bias = s === 'l' ? (P.browAsym || 0) : -(P.browAsym || 0);
      move(browG(s), new V3().addScaledVector(H.u, 0.0045 * (bu + bias)));
    }
    move(browInnerG, new V3().addScaledVector(H.u, 0.0035 * Math.max(0, bin) - 0.004 * Math.max(0, -bin)).addScaledVector(H.f, 0.0012 * Math.max(0, -bin)));
    move(foreheadG, new V3().addScaledVector(H.u, 0.0018 * Math.max(0, bu)));
    // eyes: gaze, then lids (blink, squint, upper lid follows the gaze pitch)
    for (const s of ['l', 'r']) {
      const e = bones['defeye' + s]; if (!e) continue;
      const pv = pos(e);
      rotate(eyeG(s), pv, H.u, P.gazeYaw || 0);
      rotate(eyeG(s), pv, H.l, -(P.gazePitch || 0));
      const bl = s01(s === 'l' ? P.blinkL ?? P.blink : P.blinkR ?? P.blink);
      const close = Math.max(bl, s01(P.squint) * 0.35 + s01(P.lid) * 0.5);
      rotate(lidTopG(s), pv, H.l, D(34) * close - D(9) * (P.gazePitch || 0) - D(6) * s01(P.wideEyes));
      rotate(lidBotG(s), pv, H.l, -D(10) * Math.max(bl * 0.6, s01(P.squint) * 0.5));
    }
  }
  return { pose, bones, headG, jawG };
}
