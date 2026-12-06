// Roam-mode story life: the assets made for "आईना" live in the town when no film is playing.
// Cars and the tractor drive the roads (left-hand traffic, wheels turning, following the ground,
// slowing behind each other, turning round at the ends); Ramdin and the film cast keep to their
// story places; the hospital, wreck, stalls, lota and kulhad stand where the film put them.
// Hooks into paper-view.mjs via window.__kesarganjFrameHooks. Off with ?life=0.
(function installRoamLife() {
  if (typeof window === 'undefined') return;
  const qs = new URLSearchParams(location.search);
  if (qs.get('life') === '0') return;
  const P = 'models/props/';
  let V3 = null;
  const GROUND_RE = /^paper-static-(ground|road|ridge)|wheat-field-furrows/;

  // road through the field and down to the farmhouse (the film's ramp), and the lane to the pakka house
  const RAMP = [[47.5, 196.0], [47.2, 191.6], [46.8, 187.2], [46.6, 182.9], [47.6, 179.0], [49.9, 176.0], [52.6, 173.4], [54.4, 169.4], [55.7, 165.2], [56.3, 160.6], [55.6, 156.2]];
  const LANE = [[60.0, 102.4], [62.4, 101.6], [65.4, 100.5], [68.6, 100.3], [72.0, 99.3], [75.6, 98.9]];
  const VEHICLES = [
    { id: 'car_dark', glb: P + 'car_dark.glb', route: 'ramp', speed: 7.5, s0: 0.15, pause: 4, half: 1.25 },
    { id: 'tractor', glb: P + 'tractor.glb', route: 'ramp', speed: 3.2, s0: 0.5, pause: 6, half: 0.9, wheelAxis: 'z', range: [0.08, 0.72] },
    { id: 'car', glb: P + 'car.glb', route: 'lane', speed: 4.5, s0: 0.0, pause: 12, half: 1.25, range: [0, 0.8] },   // turns before the haveli gate where the Seths stand
  ];
  const STATIC = [
    { glb: P + 'hospital.glb', at: [52.0, 137.2], yaw: Math.PI },
    { glb: P + 'car_crashed.glb', at: [56.9, 178.96], yaw: 0.61, z: -0.04 },
    { glb: P + 'sabzi_stall.glb', at: [55.4, 118.2], yaw: -Math.PI / 2 },
    { glb: P + 'sabzi_stall.glb', at: [60.0, 115.8], yaw: Math.PI / 2 },
    { glb: P + 'lota.glb', at: [64.6, 156.4], yaw: 0.4 },
    { glb: P + 'kulhad.glb', at: [71.4, 95.6], yaw: 0 },
    { glb: P + 'kulhad.glb', at: [71.55, 95.5], yaw: 1 },
  ];
  // people: walk between points (pausing), or stand at a spot facing a direction
  const PEOPLE = [
    { arch: 'aaina_ramdin', walk: [[70.3, 173.5], [74.8, 172.2], [72.6, 175.6]], speed: 0.9, pause: 5 },
    { arch: 'aaina_ramdin_rich', at: [79.4, 100.6], yaw: -1.65 },
    { arch: 'aaina_seth_old', at: [76.6, 100.0], yaw: -0.46 },
    { arch: 'aaina_seth', walk: [[62.4, 157.0], [57.9, 161.6]], speed: 1.0, pause: 9 },
    { arch: 'aaina_munna_tapri', at: [71.7, 94.6], yaw: 1.7 },
    { arch: 'aaina_bhola_milkman', at: [72.7, 96.5], yaw: -2.6 },
    { arch: 'aaina_sabziwali_aunty', at: [56.4, 118.4], yaw: 0 },
    { arch: 'aaina_kiran_flowers', at: [59.0, 115.6], yaw: Math.PI },
    { arch: 'aaina_sharmaji_postman', walk: [[57.6, 112.2], [57.7, 125.0]], speed: 1.1, pause: 6 },
  ];

  let scene = null, ready = false, ground = [];
  const vehicles = [], people = [], statics = [], cache = {};
  let ray = null, down = null;
  const load = (url) => (cache[url] = cache[url] || new Promise((res, rej) => new window.KesarganjGLTFLoader().load(url, res, undefined, rej)));
  function groundAt(x, y) {
    ray.set(new V3(x, y, 60), down); ray.far = 120;
    const h = ray.intersectObjects(ground, false); return h.length ? h[0].point.z : 0;
  }
  // a polyline sampled every 0.5 m, with ground heights baked once
  function bake(pts) {
    const out = []; let s = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / 0.5));
      for (let k = (i ? 1 : 0); k <= n; k++) { const u = k / n, x = ax + (bx - ax) * u, y = ay + (by - ay) * u; if (out.length) s += Math.hypot(x - out[out.length - 1].x, y - out[out.length - 1].y); out.push({ x, y, s }); }
    }
    for (const p of out) p.z = groundAt(p.x, p.y);
    return { pts: out, len: s };
  }
  function sample(R, s) {
    const P_ = R.pts; s = Math.max(0, Math.min(R.len, s));
    let lo = 0, hi = P_.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P_[m].s <= s) lo = m; else hi = m; }
    const a = P_[lo], b = P_[hi], u = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u, yaw: Math.atan2(b.y - a.y, b.x - a.x) };
  }
  function place(gltf) {
    const holder = new THREE.Group(); const inner = gltf.scene.clone(true); inner.rotation.x = Math.PI / 2; holder.add(inner);
    const wheels = [];
    inner.traverse((o) => { if (/^wheel_/i.test(o.name)) wheels.push([o, o.quaternion.clone()]); if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    holder.userData.roamLife = true; scene.add(holder); return { holder, wheels };
  }

  async function build() {
    scene.traverse((o) => { if (o.isMesh && GROUND_RE.test(o.name || '')) ground.push(o); });
    const routes = { ramp: bake(RAMP), lane: bake(LANE) };
    for (const v of VEHICLES) {
      try {
        const g = await load(v.glb); const { holder, wheels } = place(g);
        const R = routes[v.route];
        const [a, b] = v.range || [0, 1];
        vehicles.push({ ...v, holder, wheels, R, lo: a * R.len, hi: b * R.len, s: v.s0 * R.len, dir: 1, wait: 0, turn: 0, dist: 0, v: 0 });
      } catch (e) { console.warn('[roam-life] vehicle', v.id, e); }
    }
    for (const st of STATIC) {
      try {
        const { holder } = place(await load(st.glb));
        holder.position.set(st.at[0], st.at[1], groundAt(st.at[0], st.at[1]) + (st.z || 0)); holder.rotation.set(0, 0, st.yaw || 0);
        statics.push(holder);
      } catch (e) { console.warn('[roam-life] prop', st.glb, e); }
    }
    window.__kesarganjDream?.patchScene?.();
    ready = true;
  }

  function buildPeople() {
    const kit = window.__kesarganjActorKit; if (!kit || !kit.humanPool?.length) return false;
    for (const spec of PEOPLE) {
      const arch = kit.humanPool.find((a) => (a.meta?.id ?? a.id) === spec.arch); if (!arch) continue;
      const entry = kit.createRiggedActor(arch, { targetHeightM: arch.meta?.heightM || 1.7, clipPrefs: [arch.meta?.idleClip], clipFallbacks: ['idle'], castShadow: true, groundZ: 0 });
      entry.holder.userData.isFilmActor = false; entry.holder.userData.roamLife = true;
      if (entry.mixer) entry.mixer.stopAllAction(); entry.mixer = null;
      const root = entry.yawPivot.children[0]?.children[0] || entry.yawPivot;
      const mixer = new THREE.AnimationMixer(root), clips = arch.gltf.animations || [];
      const act = (re) => { const c = clips.find((k) => re.test(k.name)); if (!c) return null; const a = mixer.clipAction(c); a.play(); a.setEffectiveWeight(0); return a; };
      const idle = act(/idle/i), walk = act(/walk/i); idle?.setEffectiveWeight(1);
      mixer.update(Math.random() * 3);
      const p = { spec, holder: entry.holder, mixer, idle, walk, w: 0, leg: 0, wait: Math.random() * 3, yaw: spec.yaw || 0 };
      if (spec.walk) { p.R = bake(spec.walk); p.s = 0; p.dir = 1; } else { const [x, y] = spec.at; p.pos = [x, y, groundAt(x, y)]; }
      people.push(p);
    }
    window.__kesarganjDream?.patchScene?.();
    return true;
  }

  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // ---- traffic awareness: everything a vehicle must not drive through ----
  // obstacles: [x, y, radius, kind, ref]. Vehicles are circles along their length (front, middle, back);
  // roam-life walkers, the town's cast, and the player. The cast list is refreshed once a second.
  let castList = [], castAt = -1, playerEye = null;
  const obstacles = [];
  function gatherObstacles(time) {
    obstacles.length = 0;
    for (const V of vehicles) {
      const p = V.holder.position, c = Math.cos(V.yawNow || 0), sn = Math.sin(V.yawNow || 0);
      for (const k of [-1, 0, 1]) obstacles.push([p.x + c * V.half * k, p.y + sn * V.half * k, 1.0, 'vehicle', V]);
    }
    for (const q of people) if (q.holder.visible !== false) obstacles.push([q.holder.position.x, q.holder.position.y, 0.4, 'person', q]);
    if (time - castAt > 1) {
      castAt = time; castList = [];
      scene.traverse((o) => { if (o.userData && o.userData.isCastActor && !o.userData.roamLife) castList.push(o); });
    }
    const wp = new V3();
    for (const o of castList) { if (!o.visible || !o.parent) continue; o.getWorldPosition(wp); obstacles.push([wp.x, wp.y, 0.4, 'person', o]); }
    if (playerEye) obstacles.push([playerEye[0], playerEye[1], 0.5, 'person', 'player']);
  }
  // the speed a vehicle may drive at given what is in its lane ahead (0 = stop)
  function clearSpeed(V) {
    const p = V.holder.position, fx = Math.cos(V.yawNow || 0), fy = Math.sin(V.yawNow || 0);
    let vmax = Infinity, byVehicle = null;
    for (const [ox, oy, r, kind, ref] of obstacles) {
      if (ref === V) continue;
      const dx = ox - p.x, dy = oy - p.y, along = dx * fx + dy * fy, lat = Math.abs(-dx * fy + dy * fx);
      if (along <= 0 || along > V.half + r + 16 || lat > 0.95 + r) continue;
      const free = along - V.half - r - (kind === 'person' ? 1.6 : 1.2);
      const v = Math.sqrt(2 * 3.0 * Math.max(0, free));          // speed from which it can still stop in the free gap
      if (v < vmax) { vmax = v; byVehicle = kind === 'vehicle' ? ref : null; }
    }
    return [vmax, byVehicle];
  }
  // circles a vehicle would occupy at route position s (same lane offset as placeVehicle)
  function circlesAt(V, s) {
    const a = sample(V.R, s), yaw = V.dir > 0 ? a.yaw : a.yaw + Math.PI, off = -1.0 * V.dir;
    const x = a.x - Math.sin(a.yaw) * off, y = a.y + Math.cos(a.yaw) * off, c = Math.cos(yaw), sn = Math.sin(yaw);
    return [-1, 0, 1].map((k) => [x + c * V.half * k, y + sn * V.half * k]);
  }
  function wouldHit(V, ns) {
    const now = circlesAt(V, V.s), next = circlesAt(V, ns);
    for (const [ox, oy, r, kind, ref] of obstacles) {
      if (ref === V) continue;
      const lim = kind === 'vehicle' ? 1.6 : r + 1.1;
      for (let i = 0; i < 3; i++) {
        const d1 = Math.hypot(next[i][0] - ox, next[i][1] - oy);
        if (d1 < lim && d1 < Math.hypot(now[i][0] - ox, now[i][1] - oy)) return true;   // closer than allowed and closing in
      }
    }
    return false;
  }
  function updateVehicle(V, dt) {
    const R = V.R, laneOff = -1.0 * V.dir;                                 // keep left
    if (V.wait > 0) { V.wait -= dt; V.v = 0; }
    else if (V.turn > 0) {                                                 // turning round at the end of the road
      // the nose and tail sweep a circle while turning: wait until nobody is inside it
      const hp = V.holder.position;
      for (const [ox, oy, r, kind, ref] of obstacles) if (kind === 'person' && Math.hypot(ox - hp.x, oy - hp.y) < V.half + r + 0.5) { V.v = 0; return placeVehicle(V, dt); }
      // never swing round with another vehicle close by (both turning, or one parked alongside)
      for (const W of vehicles) if (W !== V && W.holder.position.distanceTo(hp) < V.half + W.half + 2.6) { V.v = 0; return placeVehicle(V, dt); }
      V.turn -= dt; V.yawAdd = (V.yawAdd || 0) + (Math.PI / 2.6) * dt; V.v = 0;
      if (V.turn <= 0) { V.dir *= -1; V.yawAdd = 0; }
    } else {
      // slow behind a vehicle ahead going the same way on the same road
      let vmax = V.speed;
      for (const o of vehicles) {
        if (o === V || o.R !== R || o.dir !== V.dir || o.turn > 0) continue;
        const gap = (o.s - V.s) * V.dir; if (gap > 0 && gap < 12) vmax = Math.min(vmax, Math.max(0, (gap - 5) * 0.8));
      }
      // anything physically in the lane ahead (oncoming or turning vehicles, people, the player)
      const [vc, blocker] = clearSpeed(V); vmax = Math.min(vmax, vc);
      // two vehicles nose to nose on a narrow road: after a few seconds the later one turns back
      if (blocker && vc < 0.05) {
        V.blocked = (V.blocked || 0) + dt;
        if ((V.blocked > 4 && vehicles.indexOf(V) > vehicles.indexOf(blocker)) || V.blocked > 9) { V.turn = 2.6; V.blocked = 0; }   // the later one backs off first; anyone stuck 9 s turns back
      } else V.blocked = 0;
      // someone standing in the road: wait, then turn back (sooner near the end of the road)
      if (!blocker && vc < 0.05) {
        V.personBlocked = (V.personBlocked || 0) + dt;
        const toEnd = V.dir > 0 ? V.hi - V.s : V.s - V.lo;
        if (V.personBlocked > (toEnd < 8 ? 2.5 : 8)) { V.turn = 2.6; V.wait = toEnd < 8 ? V.pause : 0; V.personBlocked = 0; }
      } else V.personBlocked = 0;
      const end = V.dir > 0 ? V.hi - V.s : V.s - V.lo, brake = Math.sqrt(2 * 2.5 * Math.max(0, end - 0.3));
      const want = Math.min(vmax, brake + 0.3);
      V.v += Math.max((vc < V.v ? -7 : -4) * dt, Math.min(2.2 * dt, want - V.v));   // hard braking for obstacles
      const ns = V.s + V.v * V.dir * dt;
      if (wouldHit(V, ns)) {                                 // hard guard: never move into another body
        V.v = 0; V.hitT = (V.hitT || 0) + dt;
        if (V.hitT > 5) { V.turn = 2.6; V.hitT = 0; }        // still boxed in: turn back
      } else { V.s = ns; V.hitT = 0; }
      if (end < 0.35) { V.s = V.dir > 0 ? V.hi : V.lo; V.wait = V.pause; V.turn = 2.6; V.v = 0; }
    }
    placeVehicle(V, dt);
  }
  function placeVehicle(V, dt) {
    const R = V.R, laneOff = -1.0 * V.dir;
    const a = sample(R, V.s), f = sample(R, V.s + V.half * V.dir), b = sample(R, V.s - V.half * V.dir);
    let yaw = V.dir > 0 ? a.yaw : a.yaw + Math.PI; yaw += V.yawAdd || 0;
    const nx = -Math.sin(a.yaw), ny = Math.cos(a.yaw);
    const x = a.x + nx * laneOff, y = a.y + ny * laneOff;
    const pitch = Math.atan2(f.z - b.z, 2 * V.half);
    V.yawNow = yaw;
    V.holder.position.set(x, y, (f.z + b.z) / 2);
    V.holder.rotation.order = 'ZYX'; V.holder.rotation.set(0, -pitch, yaw);
    V.dist += Math.abs(V.v * dt);
    for (const [w, q0] of V.wheels) {
      w.quaternion.copy(q0); const rm = /_r(\d+)/.exec(w.name); const rr = rm ? +rm[1] / 100 : 0.3;
      if (V.wheelAxis === 'z') w.rotateZ(-V.dist / rr); else w.rotateY(-V.dist / rr);
    }
  }
  function vehicleAhead(p) {
    const hx = p.holder.position.x, hy = p.holder.position.y, fx = Math.cos(p.yaw), fy = Math.sin(p.yaw);
    for (const V of vehicles) {
      const vp = V.holder.position, c = Math.cos(V.yawNow || 0), sn = Math.sin(V.yawNow || 0);
      for (const k of [-1, 0, 1]) {
        const dx = vp.x + c * V.half * k - hx, dy = vp.y + sn * V.half * k - hy;
        const along = dx * fx + dy * fy, lat = Math.abs(-dx * fy + dy * fx), d = Math.hypot(dx, dy);
        if (d < 1.4 || (along > 0 && along < 3.2 && lat < 1.5)) return true;
        // a moving vehicle approaching this walker's path: hold back
        if (V.v > 0.5 && d < 7) { if ((hx - vp.x) * Math.cos(V.yawNow) + (hy - vp.y) * Math.sin(V.yawNow) > 0 && along > -0.5) return true; }
      }
    }
    return false;
  }
  function updatePerson(p, dt) {
    let moving = false;
    if (p.R) {
      if (p.wait > 0) p.wait -= dt;
      else if ((p.yieldT || 0) < 15 && vehicleAhead(p)) { p.yieldT = (p.yieldT || 0) + dt; }   // wait for the vehicle (cars turn back after 8 s; walkers give up after 15 s)
      else {
        if (p.yieldT && !vehicleAhead(p)) p.yieldT = 0;
        p.s += p.spec.speed * p.dir * dt; moving = true;
        if (p.s >= p.R.len || p.s <= 0) { p.s = Math.max(0, Math.min(p.R.len, p.s)); p.dir *= -1; p.wait = p.spec.pause * (0.6 + Math.random() * 0.8); }
      }
      const a = sample(p.R, p.s); const want = p.dir > 0 ? a.yaw : a.yaw + Math.PI;
      p.yaw += wrap(want - p.yaw) * Math.min(1, dt * 3);
      p.holder.position.set(a.x, a.y, a.z);
    } else p.holder.position.set(p.pos[0], p.pos[1], p.pos[2]);
    p.holder.rotation.set(0, 0, p.yaw);
    p.w += ((moving ? 1 : 0) - p.w) * Math.min(1, dt * 4);
    if (p.walk) { p.walk.setEffectiveWeight(p.w); p.walk.timeScale = p.spec.speed / 1.15; }
    p.idle?.setEffectiveWeight(1 - p.w);
    p.mixer.update(dt);
  }

  (window.__kesarganjFrameHooks = window.__kesarganjFrameHooks || []).push({
    name: 'kesarganj-roam-life',
    init(sc) { scene = sc; if (qs.get('film')) return; V3 = THREE.Vector3; ray = new THREE.Raycaster(); down = new V3(0, 0, -1); build().catch((e) => console.warn('[roam-life]', e)); },
    update(time, dt, eye) {
      if (!ready) return;
      const filmOn = Boolean(window.__kesarganjFilm?.active);
      for (const o of [...vehicles.map((v) => v.holder), ...statics, ...people.map((p) => p.holder)]) o.visible = !filmOn;
      if (filmOn) return;
      if (!people.length && !this.peopleTried) { this.peopleTried = buildPeople(); }
      const d = Math.min(0.1, dt || 0.016);
      playerEye = eye || null;
      gatherObstacles(time);
      for (const V of vehicles) updateVehicle(V, d);
      for (const p of people) updatePerson(p, d);
    },
  });
  window.__kesarganjRoamLife = { vehicles, people, statics };
})();
