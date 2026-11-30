// A day in Kesarganj. Everyone keeps a timetable read off the town clock: they
// walk (A* over the nav grid) between home, work, the tapri, the ghat, the mandir
// and the platform, go indoors at night, and pick idle poses where they stand.
// On top of that: Kabir tells stories when two or more sit at his tapri, the
// three vloggers go live at their hours (phone up, a red light on), kids play
// gully cricket in the lane, and commuters ride the local in and out.
import * as THREE from 'three';
import { voxelPuppetFromDoc } from './voxel.js?v=mx323qnm';
import { makeTownsfolk } from './townsfolk.js?v=mx323qnm';

const inH = (h, a, b) => (a <= b ? h >= a && h < b : h >= a || h < b);
const dirTo = ([dx, dz]) => Math.atan2(dx, dz);

// places (x, z, facing as a direction to look along)
const P = {
  tapriA: [-1.3, -0.4, [0.4, -1]], tapriB: [0.2, 0.2, [0, -1]], tapriC: [1.6, -0.3, [-0.4, -1]], tapriD: [2.6, 0.7, [-0.7, -1]], tapriE: [-2.4, 0.6, [0.7, -1]],
  kabir: [0.15, -2.35, [0, 1]],
  shop1: [12, -3.7, [0, 1]], shop2: [17.4, -3.7, [0, 1]],
  pump: [-19.6, 7.2, [-0.5, 1]], ghatW: [-12.5, -39.4, [0, -1]], ghatE: [-4.5, -39.5, [0, -1]], ghatS: [-8.2, -38.8, [0, -1]],
  mandir: [-21.5, -36.8, [0, -1]], mandir2: [-19.8, -37.2, [-0.3, -1]],
  bench1: [-18.2, 12, [1, 0]], bench2: [-11.8, 12, [-1, 0]], chowk: [-13.5, 7.2, [-0.3, 1]],
  plat1: [16, -23.4, [0, 1]], plat2: [24, -23.6, [0, 1]], plat3: [31, -23.3, [0, 1]],
  aaravHome: [-25.74, -27.19, [0.3, -1]], ghatAarti: [-8, -39.6, [0, -1]],
};
// house doors along the bazaar (the lane runs z -4.6..4.6 between facades)
const DOORS = [[-40, 4.2], [-33, 4.2], [-27, 4.2], [-5, 4.2], [1, 4.2], [7, 4.2], [13, 4.2], [19, 4.2], [26, 4.2], [33, 4.2], [-40, -4.2], [-33, -4.2], [-26, -4.2], [12.5, -4.2], [19.5, -4.2], [27, -4.2], [34, -4.2]];

// each townsperson: kind, home door index, and [hour, place, poses]; 'home' goes indoors
const FOLK = [
  ['man', 4, [[5.8, 'shop1', ['stand', 'think']], [13, 'home'], [14.2, 'shop1', ['stand', 'think', 'talk']], [20.5, 'home']]],
  ['man', 7, [[6.5, 'tapriA', ['sip', 'stand']], [8.0, 'shop2', ['stand', 'think']], [13, 'tapriB', ['sip', 'talk']], [14, 'shop2', ['stand', 'talk']], [19.5, 'tapriB', ['sip', 'talk', 'stand']], [21.2, 'home']]],
  ['elder', 1, [[6.2, 'tapriC', ['sip', 'think']], [9.5, 'bench1', ['think', 'stand', 'talk']], [12.5, 'home'], [16, 'tapriC', ['sip', 'talk']], [20.6, 'home']]],
  ['elder', 2, [[6.8, 'mandir', ['think', 'stand']], [8, 'bench2', ['talk', 'think']], [12, 'home'], [16.5, 'bench2', ['talk', 'think']], [18.4, 'tapriE', ['sip', 'stand']], [20.8, 'home']]],
  ['man', 9, [[7.0, 'tapriD', ['sip', 'stand']], [7.8, 'plat1', ['stand', 'think']], [8.62, 'away'], [18.5, 'plat1', ['stand']], [18.62, 'tapriD', ['sip', 'talk']], [20.3, 'home']]],
  ['woman', 10, [[7.2, 'plat2', ['stand', 'think']], [8.62, 'away'], [18.5, 'plat2', ['stand']], [18.6, 'home']]],
  ['woman', 3, [[5.9, 'pump', ['stand', 'think']], [6.8, 'ghatE', ['think', 'stand']], [9, 'home'], [17, 'mandir2', ['think', 'stand']], [18.6, 'home']]],
  ['woman', 12, [[6.3, 'ghatW', ['think', 'stand']], [8.6, 'home'], [11.2, 'shop1', ['talk', 'stand']], [12.2, 'home'], [17.3, 'mandir', ['think']], [18.8, 'tapriE', ['talk']], [19.6, 'home']]],
  ['sadhu', -1, [[5.0, 'ghatS', ['think']], [12, 'mandir2', ['think', 'stand']], [15, 'ghatS', ['think']], [20, 'away']]],
  ['man', 14, [[9.2, 'plat3', ['stand', 'think']], [11.05, 'away'], [13.45, 'plat3', ['stand']], [13.55, 'tapriA', ['sip', 'talk']], [15, 'home']]],
];
const KIDS = 5, KID_HOMES = [5, 6, 8, 11, 13];
const CRICKET = [[7.0, 8.7], [16.0, 18.6]];
const PITCH = { bowl: [11.8, 1.3], bat: [19.6, 1.3], stumps: [20.6, 1.3], keep: [21.6, 1.4], field: [[14.5, 3.4], [16.5, -2.6], [9.5, -0.8]] };

export function makeRoutines({ scene, nav, cast, train, sounds, col }) {
  const agents = [];
  const spot = (name, poses) => { const p = P[name]; return { name, x: p[0], z: p[1], face: dirTo(p[2]), poses: poses || ['stand'] }; };
  const doorSpot = (d) => (d < 0 ? { name: 'away', x: -40, z: 4.2, inside: true } : { name: 'home', x: DOORS[d][0], z: DOORS[d][1], inside: true });

  function addAgent(pup, plan, opts = {}) {
    const a = { pup, plan, target: null, arriveT: 0, arrived: false, nextIdle: 0, home: opts.home, cast: opts.cast, speed: opts.speed || 1.15, live: false, lastH: null };
    pup.root.userData.keep = true; pup.linear = true; pup.speech = null;
    if (!pup.root.parent) scene.add(pup.root);
    agents.push(a); return a;
  }
  function planAt(a, h) {
    let cur = a.plan[a.plan.length - 1];
    for (const e of a.plan) if (e[0] <= h) cur = e;
    return cur;
  }
  const resolve = (a, e) => (e[1] === 'home' ? doorSpot(a.home) : e[1] === 'away' ? { name: 'away', away: true } : e[1].x !== undefined ? e[1] : spot(e[1], e[2]));

  // ---- townsfolk with jobs ----
  FOLK.forEach(([kind, home, plan], i) => {
    const pup = voxelPuppetFromDoc(makeTownsfolk(300 + i * 7, kind));
    if (kind === 'elder') pup.gait.stride = 0.8;
    addAgent(pup, plan, { home, speed: kind === 'elder' ? 0.8 : 1.15 });
  });
  // ---- kids: cricket in the lane before school and after ----
  const kids = [];
  for (let i = 0; i < KIDS; i++) {
    const pup = voxelPuppetFromDoc(makeTownsfolk(500 + i * 11, 'kid')); pup.gait.stride = 0.8;
    const role = ['bowl', 'bat', 'keep', 'f0', 'f1'][i];
    const at = role === 'bowl' ? PITCH.bowl : role === 'bat' ? PITCH.bat : role === 'keep' ? PITCH.keep : PITCH.field[i - 3];
    const face = role === 'bowl' || role[0] === 'f' ? dirTo([1, 0]) : dirTo([-1, 0]);
    const pl = { name: 'cricket', x: at[0], z: at[1], face, poses: ['stand'], role };
    const plan = [[CRICKET[0][0], pl], [CRICKET[0][1], 'home'], [CRICKET[1][0], pl], [CRICKET[1][1], 'home']];
    kids.push(addAgent(pup, plan, { home: KID_HOMES[i], speed: 1.4 }));
  }
  // bat for the batter, ball, a brick-stack wicket
  const bat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.12), new THREE.MeshToonMaterial({ color: '#c9a46a' })); bat.position.set(0, -0.42, 0.05);
  kids[1].pup.parts.forearm_r?.add(bat);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshToonMaterial({ color: '#d8d44a' })); ball.userData.keep = true; scene.add(ball); ball.visible = false;
  const stumps = new THREE.Group(); stumps.userData.keep = true; stumps.position.set(PITCH.stumps[0], 0, PITCH.stumps[1]); scene.add(stumps);
  for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.42), new THREE.MeshToonMaterial({ color: k % 2 ? '#a8543a' : '#b8644a' })); b.position.y = 0.05 + k * 0.1; b.rotation.y = k * 0.2; stumps.add(b); }

  // ---- the cast ----
  const CAST = {
    kabir: { up: null, plan: [[5.4, { name: 'tapri', x: P.kabir[0], z: P.kabir[1], face: dirTo(P.kabir[2]), poses: ['stand', 'sip', 'stand', 'think'], fixed: true, y: 0 }], [21.6, { name: 'home', inside: true, x: 0.15, z: -2.35, fixed: true }]] },
    rhea: { door: [-12.89, -2.47], plan: [
      [6.4, { name: 'room', fixed: true, x: -16.4, z: -7.6, y: 9.8, face: dirTo([0, -1]), poses: ['explain', 'talk', 'explain', 'think'], live: true }],
      [8.4, { name: 'room', fixed: true, x: -16.4, z: -7.6, y: 9.8, face: dirTo([0, -1]), poses: ['stand', 'think'] }],
      [9.6, { name: 'shoot', x: -13.2, z: 6.6, face: dirTo([0.3, -1]), poses: ['talk', 'explain', 'wave', 'talk'], phone: true }],
      [11.4, { name: 'shoot2', x: 9.5, z: 2.6, face: dirTo([1, -0.2]), poses: ['talk', 'explain', 'talk'], phone: true }],
      [12.6, spotOf('tapriE', ['sip', 'talk'])],
      [13.6, { name: 'room', fixed: true, x: -16.4, z: -7.6, y: 9.8, face: dirTo([0, -1]), poses: ['think', 'stand'] }],
      [19.0, { name: 'room', fixed: true, x: -16.4, z: -7.6, y: 9.8, face: dirTo([0, -1]), poses: ['explain', 'talk', 'explain'], live: true }],
      [20.6, { name: 'room', fixed: true, x: -16.4, z: -7.6, y: 9.8, face: dirTo([0, -1]), poses: ['stand', 'think'] }]] },
    vikram: { door: [6.11, -4.47], plan: [
      [6.0, { name: 'verandah', fixed: true, x: 5.2, z: -6.4, y: 6.3, face: dirTo([0, 1]), poses: ['think', 'stand', 'sip'] }],
      [11.2, { name: 'chowk', x: -12.8, z: 11.2, face: dirTo([-1, 0.2]), poses: ['talk', 'explain', 'think'] }],
      [13.4, { name: 'verandah', fixed: true, x: 5.2, z: -6.4, y: 6.3, face: dirTo([0, 1]), poses: ['think', 'stand'] }],
      [17.6, { name: 'verandah', fixed: true, x: 5.2, z: -6.4, y: 6.3, face: dirTo([0, 1]), poses: ['explain', 'talk', 'think', 'explain'], live: true }],
      [19.2, spotOf('tapriD', ['sip', 'talk'])],
      [21.0, { name: 'verandah', fixed: true, x: 5.2, z: -6.4, y: 6.3, face: dirTo([0, 1]), poses: ['stand', 'think'] }]] },
    aarav: { plan: [
      [4.9, { name: 'aarti', x: P.ghatAarti[0], z: P.ghatAarti[1], face: dirTo([0, -1]), poses: ['story', 'explain', 'story'], live: true }],
      [6.6, spotOf('mandir2', ['think', 'stand'])],
      [8.6, { name: 'home', x: P.aaravHome[0], z: P.aaravHome[1], face: dirTo(P.aaravHome[2]), poses: ['stand', 'story', 'think'] }],
      [17.4, { name: 'aarti', x: P.ghatAarti[0], z: P.ghatAarti[1], face: dirTo([0, -1]), poses: ['story', 'explain', 'story'], live: true }],
      [19.0, spotOf('tapriA', ['sip', 'stand'])],
      [20.8, { name: 'home', x: P.aaravHome[0], z: P.aaravHome[1], face: dirTo(P.aaravHome[2]), poses: ['stand', 'think'] }]] },
  };
  function spotOf(n, poses) { return spot(n, poses); }
  // phones with a red live light, for whoever is streaming
  const phoneMat = new THREE.MeshToonMaterial({ color: '#1a1a1e' }), screenMat = new THREE.MeshBasicMaterial({ color: '#bcd8ff' }), liveMat = new THREE.MeshBasicMaterial({ color: '#ff2a2a' });
  for (const [n, c] of Object.entries(CAST)) {
    const pup = cast[n]; if (!pup) continue;
    const a = addAgent(pup, c.plan, { cast: n, speed: 1.05 }); a.door = c.door;
    const ph = new THREE.Group(); ph.visible = false;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.15, 0.012), phoneMat); ph.add(body);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.065, 0.13), screenMat); scr.position.z = 0.007; scr.rotation.y = Math.PI; scr.position.z = -0.007; ph.add(scr);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), liveMat); led.position.set(0.025, 0.06, 0.008); ph.add(led);
    const glow = new THREE.PointLight('#bcd8ff', 0, 2.2, 2);
    if (pup.mh && pup.attachPhone) {
      pup.attachPhone(ph, glow);
    } else {
      // the hand is the far end of the forearm: find it from the forearm's own bounds, in its local space
      const fa = pup.parts.forearm_r || pup.root; fa.updateWorldMatrix(true, true);
      const fb = new THREE.Box3().setFromObject(fa), hand = fa.worldToLocal(new THREE.Vector3((fb.min.x + fb.max.x) / 2, fb.min.y + 0.04, (fb.min.z + fb.max.z) / 2));
      const s0 = new THREE.Vector3(); fa.getWorldScale(s0); ph.scale.setScalar(1 / (s0.x || 1));
      ph.position.copy(hand); ph.rotation.x = -0.3;
      fa.add(ph);
      glow.position.copy(hand); fa.add(glow);
    }
    a.phone = ph; a.led = led; a.glow = glow;
  }

  const houseRoutes=new Map();
  scene.traverse(group=>{
    const {house,stairRoute}=group.userData;
    if(!stairRoute||!['rhea','vikram'].includes(house)) return;
    const route=stairRoute.map(pt=>group.localToWorld(new THREE.Vector3(...pt)).toArray());
    if(house==='rhea') route.push([-12.72,9.7,-4.14],[-12.97,9.7,-10.67],[-14.79,9.7,-10.67],[-14.79,9.8,-9.97],[-16.35,9.8,-9.91]);
    else route.push([5.09,6.3,-5.82],[5.2,6.3,-6.4]);
    houseRoutes.set(house,route);
  });
  function stairWalk(a,stops,t,done) {
    const p=a.pup,r=p.root;
    const points=[r.position.toArray(),...stops];
    let end=t;
    a.stairs=points.map((pt,i)=>{
      if(i) end+=Math.max(.015,Math.hypot(...pt.map((n,j)=>n-points[i-1][j]))/.96);
      return {t:end,y:pt[1],pos:[pt[0],pt[2]]};
    });
    p.path=a.stairs;
    p.path._d=false;
    a.arriveT=end;
    a.yFixed=points[0][1];
    a.onArrive=done||null;
    r.visible=true;
  }
  function updateStairs(a,t) {
    if(!a.stairs) return;
    const path=a.stairs;
    let i=0;
    while(i+1<path.length&&path[i+1].t<=t) i++;
    const a0=path[i], a1=path[i+1]??a0;
    const u=a1.t===a0.t?0:THREE.MathUtils.clamp((t-a0.t)/(a1.t-a0.t),0,1);
    a.pup.root.position.y=THREE.MathUtils.lerp(a0.y,a1.y,u);
    for(const name of [a.cast+'-entrance',...(a.cast==='rhea'?['rhea-studio-door']:[])]) {
      const hinge=scene.getObjectByName(name);
      if(hinge && hinge.getWorldPosition(tmpV).distanceToSquared(a.pup.root.position)<3.4)
        hinge.userData.door.target=hinge.userData.door.swing;
    }
    if(t>=a.arriveT) a.stairs=null;
  }

  // ---- movement ----
  function goTo(a, s, t, jump) {
    const p = a.pup, r = p.root;
    a.target = s; a.arrived = false; a.after = null; a.popOut = null; a.stairs = null; a.skipSettle=false; p.track = [{ t, pose: 'stand' }];
    if (s.away) { r.visible = false; a.arriveT = t; a.at = s; return; }
    if (jump) { place(a, s, t); return; }
    const fromUp = !!(a.at?.fixed && a.at.y > 2), toUp = !!(s.fixed && s.y > 2);
    if (fromUp && toUp) { place(a, s, t); return; }
    const stairs=houseRoutes.get(a.cast);
    if(stairs && toUp && r.visible) {
      const first=stairs[0];
      walk(a,[first[0],first[2]],t,()=>{
        const start=a.arriveT;
        a.arrived=false;
        stairWalk(a,[...stairs,[s.x,s.y,s.z]],start);
      });
      return;
    }
    if(stairs && fromUp) {
      stairWalk(a,[...stairs].reverse(),t,()=>{
        const start=a.arriveT;
        a.arrived=false;
        walk(a,[s.x,s.z],start);
      });
      return;
    }
    if (toUp) {                                                         // walk to the front door, go in, come out upstairs
      if (a.door && r.visible) { walk(a, a.door, t, () => { r.visible = false; a.after = { s, at: t + 6 + Math.hypot(r.position.x - a.door[0], r.position.z - a.door[1]) / a.speed }; }); return; }
      place(a, s, t); return;
    }
    if (fromUp) {                                                       // come down and out of the front door
      if (a.door) { r.visible = false; a.popOut = { s, at: t + 5 }; return; }
      place(a, s, t); return;
    }
    if (!r.visible) {
      if (a.at?.inside || a.at?.away) { r.visible = true; if (a.at?.away) { place(a, s, t); return; } }
      else { place(a, s, t); return; }
    }
    walk(a, [s.x, s.z], t);
  }
  function place(a, s, t) {
    const p = a.pup; p.path = [{ t, pos: [s.x, s.z] }]; p.path._d = false;
    p.root.position.set(s.x, s.y ?? (nav.height(s.x, s.z) ?? 0), s.z); p.root.visible = !s.inside && !s.away;
    a.arriveT = t; a.arrived = false; a.yFixed = s.y; a.target = s;
  }
  function walk(a, to, t, done) {
    const p = a.pup, r = p.root;
    const pts=nav.find(r.position.x,r.position.z,to[0],to[1]);
    if(!pts) {
      p.path=[{t,pos:[r.position.x,r.position.z]}];
      a.arriveT=t;
      a.onArrive=null;
      a.arrived=true;
      return;
    }
    const clear=(a0,b0)=>{
      const n=Math.max(1,Math.ceil(Math.hypot(b0[0]-a0[0],b0[1]-a0[1])/.135));
      let y=nav.height(a0[0],a0[1])??r.position.y;
      for(let i=1;i<=n;i++){
        const x=THREE.MathUtils.lerp(a0[0],b0[0],i/n);
        const z=THREE.MathUtils.lerp(a0[1],b0[1],i/n);
        const g=col.ground(x,z,y+.40);
        if(g.water||!Number.isFinite(g.y)||Math.abs(g.y-y)>.40||col.blocked(x,z,g.y,.165)) return false;
        y=g.y;
      }
      return true;
    };
    const full=[[r.position.x,r.position.z]];
    for(const pt of pts) {
      if(!clear(full.at(-1),pt)) break;
      full.push(pt);
    }
    const reached=clear(full.at(-1),to);
    if(reached) full.push(to);
    if(!reached && full.length===1) {
      p.path=[{t,pos:full[0]}];
      a.arriveT=t;
      a.onArrive=null;
      a.arrived=true;
      return;
    }
    const path = []; let tt = t;
    for (let i = 0; i < full.length; i++) { if (i) tt += Math.hypot(full[i][0] - full[i - 1][0], full[i][1] - full[i - 1][1]) / a.speed; path.push({ t: tt, pos: full[i] }); }
    p.path = path; p.path._d = false; a.arriveT = tt; a.yFixed = undefined; a.onArrive = reached ? done || null : () => { a.at = null; a.skipSettle=true; };
  }

  let storyOn = false, kabirA = agents.find((x) => x.cast === 'kabir');
  const tmpV = new THREE.Vector3();
  // cricket state
  let cyc = -1, plan = null;

  return {
    agents, kids, ball,
    get storytelling() { return storyOn; },
    update(t, dt, hours, camera) {
      const jump = this._lastH !== undefined && Math.abs(((hours - this._lastH + 36) % 24) - 12) > 0.3;    // the clock jumped (scrub, [ ], train ride)
      this._lastH = hours;
      let listeners = 0;
      for (const a of agents) {
        const p = a.pup, r = p.root;
        if (a.culled) { r.visible = true; a.culled = false; }
        // timetable
        const e = planAt(a, hours), s = resolve(a, e);
        if (!a.target || a.target.name !== s.name || a.target.x !== s.x || a.target.z !== s.z || a.target.live !== s.live || a.target.poses !== s.poses) {
          if (!a.target) place(a, s.away ? { ...s, x: r.position.x, z: r.position.z } : s, t);
          else goTo(a, s, t, jump);
        }
        // pop back out of a building
        if (a.popOut && t > a.popOut.at) { const d = a.door, to = a.popOut.s; a.popOut = null; r.position.set(d[0], 0, d[1]); r.visible = true; a.at = null; a.yFixed = undefined; walk(a, [to.x, to.z], t); }
        if (a.after && t > a.after.at) { const to = a.after.s; a.after = null; place(a, to, t); }
        updateStairs(a,t);
        // arrival: go in, or settle into the place's poses
        if (!a.arrived && t >= a.arriveT && !a.after && !a.popOut) {
          a.arrived = true; const onArrive=a.onArrive; a.onArrive=null; onArrive?.();
          if (!a.after && a.arrived && !a.skipSettle) {
            a.at = a.target; if (a.target.fixed) a.pup.root.position.y = a.target.y ?? a.pup.root.position.y;
            if (a.target.inside || a.target.away) r.visible = false;
            else { p.face = a.target.face ?? p.face; p.track = [{ t, pose: a.target.poses?.[0] || 'stand' }]; a.nextIdle = t + 5 + Math.random() * 5; }
          }
        }
        // idle pose cycling
        if (a.arrived && r.visible && t > a.nextIdle && a.target.poses) {
          const ps = a.target.poses, pose = ps[Math.floor(Math.random() * ps.length)];
          p.track = [p.track[p.track.length - 1], { t, pose }]; a.nextIdle = t + 5 + Math.random() * 6;
        }
        if (a.arrived && r.visible && a.target.name?.startsWith('tapri') && a !== kabirA) listeners++;
        // live streams: phone up and lit, the light on, mouth going
        const live = !!(a.target?.live || a.target?.phone) && a.arrived && r.visible;
        if (a.pup) a.pup.livePhone = live;
        if (a.phone && live !== a.live) { a.phone.visible = live; a.live = live; }
        if (a.glow) a.glow.intensity = live ? 0.6 : 0;
        if (a.led) a.led.visible = live && (t * 1.2) % 1 < 0.6;
        // height from the nav grid while walking on the street
        if (r.visible && a.yFixed === undefined && a.target && !a.target.fixed) { const h = nav.height(r.position.x, r.position.z); if (h !== null) r.position.y += (h - r.position.y) * Math.min(1, dt * 10); }
      }
      // Kabir: tells a story when two or more are sitting at the tapri
      storyOn = !!kabirA && kabirA.arrived && kabirA.pup.root.visible && listeners >= 2;
      if (kabirA && storyOn && t > (kabirA.storyNext || 0)) {
        const pose = ['story', 'explain', 'talk', 'story'][Math.floor(t / 4) % 4]; kabirA.pup.track = [kabirA.pup.track[kabirA.pup.track.length - 1], { t, pose }]; kabirA.storyNext = t + 3.5; kabirA.nextIdle = t + 4;
        kabirA.pup.face = dirTo([0.1, 1]);
      }
      // player close: the cast turn and talk to you, folks look up
      for (const a of agents) {
        const r = a.pup.root; if (!r.visible || !a.arrived) continue;
        const d = tmpV.copy(r.position).sub(camera.position).setY(0).length();
        const near = d < (a.cast ? 3.6 : 2.2);
        if (near && !a.talkingToYou) { a.talkingToYou = true; a.saveFace = a.pup.face; a.pup.face = 'camera'; if (a.cast) a.pup.track = [a.pup.track[a.pup.track.length - 1], { t, pose: 'talk' }]; a.nextIdle = t + 6; }
        else if (!near && a.talkingToYou) { a.talkingToYou = false; a.pup.face = a.saveFace ?? a.target?.face ?? a.pup.face; a.nextIdle = t; }
      }
      // gully cricket: a 7 s ball, run up, bowl, swing; sometimes a hit to a fielder
      const playing = kids.every((k) => k.arrived && k.target?.name === 'cricket' && k.pup.root.visible);
      ball.visible = playing;
      if (playing) {
        const c = Math.floor(t / 7), u = t - c * 7;
        if (c !== cyc) {
          cyc = c; const hit = Math.random() < 0.6, f = Math.floor(Math.random() * 3);
          const land = hit ? [PITCH.field[f][0] + (Math.random() - 0.5) * 2, PITCH.field[f][1] + (Math.random() - 0.5) * 1.5] : PITCH.keep;
          plan = { hit, f, land };
          const bw = kids[0].pup; bw.path = [{ t, pos: [PITCH.bowl[0] - 3, PITCH.bowl[1]] }, { t: t + 2.1, pos: [PITCH.bowl[0], PITCH.bowl[1]] }, { t: t + 4.5, pos: [PITCH.bowl[0], PITCH.bowl[1]] }, { t: t + 6.8, pos: [PITCH.bowl[0] - 3, PITCH.bowl[1]] }]; bw.path._d = false;
          bw.face = dirTo([1, 0]);
        }
        const bt = kids[1].pup;
        if (u > 2.75 && u < 2.8) { bt.track = [bt.track[bt.track.length - 1], { t, pose: 'explain' }]; }
        if (u > 3.4 && u < 3.45) { bt.track = [bt.track[bt.track.length - 1], { t, pose: 'stand' }]; }
        const B = PITCH.bowl, T = PITCH.bat;
        if (u < 2.1) ball.position.set(kids[0].pup.root.position.x + 0.2, 1.2, kids[0].pup.root.position.z - 0.2);
        else if (u < 2.9) { const k = (u - 2.1) / 0.8, bx = B[0] + (T[0] - 0.4 - B[0]) * k, bz = B[1] + (T[1] - B[1]) * k, y = k < 0.7 ? 1.9 * (1 - k / 0.7) + 0.05 : 0.05 + Math.sin((k - 0.7) / 0.3 * Math.PI) * 0.5; ball.position.set(bx, y, bz); }
        else if (u < 4.3) {
          const k = (u - 2.9) / 1.4, L = plan.land;
          if (u - dt <= 2.9) sounds?.oneShot?.('bat', [T[0], 1, T[1]], plan.hit ? 0.8 : 0.3, 6);
          ball.position.set(T[0] + (L[0] - T[0]) * k, 0.9 + Math.sin(k * Math.PI) * (plan.hit ? 3.2 : 0.3) - k * 0.85, T[1] + (L[1] - T[1]) * k);
          if (plan.hit) { const fd = kids[3 + Math.min(1, plan.f)].pup; if (u - dt <= 2.9) { fd.path = [{ t, pos: [fd.root.position.x, fd.root.position.z] }, { t: t + 1.4, pos: L }]; fd.path._d = false; } }
        } else if (u < 5.2) ball.position.set(plan.land[0], 0.05, plan.land[1]);
        else if (u < 6.1) { const k = (u - 5.2) / 0.9, L = plan.land, K = PITCH.keep; ball.position.set(L[0] + (K[0] - L[0]) * k, 1 + Math.sin(k * Math.PI) * 1.4, L[1] + (K[1] - L[1]) * k); }
        else { ball.position.set(PITCH.keep[0], 1.0, PITCH.keep[1]); if (plan.hit && u - dt <= 6.1) { const i = 3 + Math.min(1, plan.f), fd = kids[i].pup, home = PITCH.field[i - 3]; fd.path = [{ t, pos: [fd.root.position.x, fd.root.position.z] }, { t: t + 1.8, pos: home }]; fd.path._d = false; } }
      }
      // updates + distance culling (skip far non-cast agents and distant shadows)
      for (const a of agents) {
        const r = a.pup.root; if (!r.visible) continue;
        const d = r.position.distanceTo(camera.position);
        if (!a.cast && d > 48) { r.visible = false; a.culled = true; continue; }
        a.pup.setShadow?.(d < 16);
        if (a.cast || d < 45) a.pup.update(t, camera);
      }
    },
    // for the soundscape and HUD: who is live right now
    liveNow() { return agents.filter((a) => a.live && a.target?.live).map((a) => a.cast); },
  };
}
