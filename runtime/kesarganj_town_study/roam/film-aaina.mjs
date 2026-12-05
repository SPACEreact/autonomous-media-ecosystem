// "आईना" (The Mirror), shot as six in-engine cutscenes on real town sets.
// Ramdin resents the rich, saves a rich man after a crash in the rain, is rewarded, grows rich and
// arrogant, and years later shouts at an old man over a parking spot: the same man he once saved.
//
// Every script carries `voice: [[t, lineId, actorId]]`. A cue with an actor drives that actor's
// mouth from the analysed voice track (film-aaina-lips.mjs); narration cues have no actor. Cue
// times match films/aaina.json, which the assembler uses to mix the recorded lines. Shots put the
// camera on the speaker when a line starts; camera grammar is in docs/aaina-camera.md.
//
// Cast: Ramdin (ghat_mallah dressed by tooling/cast/dress_cast.py with pagdi and gamcha; later in
// white kurta and vest), the Seth (vikram) and the Seth years later (vikram aged: grey hair, vest).
// Sets: the wheat strip below the highway ramp, Kabir's tapri, the ramp bend with the big tree,
// a government hospital façade on the south road, Ramdin's farmhouse, the two-storey pakka house
// at 76-84 x 102-110 (his house later) and the bazaar lane at 57,119.
const RAMDIN = { id: 'ramdin', arch: 'aaina_ramdin' };
const RAMDIN_RICH = { id: 'ramdin', arch: 'aaina_ramdin_rich' };
// the ramp from the highway bridge down to the turnoff, as driven (t is filled per scene)
const RAMP = [[47.5, 196.0], [47.2, 191.6], [46.8, 187.2], [46.6, 182.9], [47.6, 179.0], [49.9, 176.0], [52.6, 173.4], [54.4, 169.4], [55.7, 165.2], [56.3, 160.6], [55.6, 156.2]];
const keyed = (pts, t0, dt) => pts.map((p, i) => [t0 + i * dt, p[0], p[1]]);
const P = 'models/props/';

const AAINA_FILMS = {
  // भाग 1a: the field. Ramdin hoes; a big car tears down the ramp throwing dust; he glares.
  'aaina-1': {
    title: 'आईना 1: खेत', town: 'hide',
    tod: [15.4, 15.7], todSpan: 35, weather: 'clear', palette: 'golden', grade: 'golden', rays: 1, bloom: 0.09,
    marks: { strip: [70.3, 173.5], start: [73.6, 173.9], road: [51.0, 175.5, 1.4], roadN: [47.0, 188.0, 1.4], roadS: [55.5, 165.5, 1.2] },
    voice: [[0.5, 'N0'], [9.0, 'N1'], [15.8, 'N2'], [21.6, 'N3'], [27.6, 'N4']],
    props: [{ id: 'car', glb: P + 'car_dark.glb', path: keyed(RAMP, 16.0, 0.44), dust: 0.9 }],
    actors: [{ ...RAMDIN, start: 'start', yaw: 3.25, prop: 'hoe', propMode: 'hands', timeline: [
      { do: 'ready', dur: 1.0, face: 'focused' },
      { do: 'hoe', strokes: 8, face: 'focused' },
      { do: 'look', at: 'road', dur: 12.4, face: 'scorn' },
      { do: 'wipeBrow', dur: 3.2, face: 'tired' },
      { do: 'look', at: 'road', dur: 10, face: 'scorn' },
    ] }],
    shots: [
      // the land, then the man on it: crane down out of the sky into the wheat
      { dur: 6.5, name: 'crane into the field', lens: 'anamorphic', mm: 28, fstop: 5.6, ease: 'out',
        from: { at: [80.5, 167.5, 8.5] }, to: { at: [77.2, 171.4, 1.9] }, look: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'head' }, follow: 0.5 },
      // the hoe is the camera for one stroke: the work, felt from the blade
      { dur: 2.5, name: 'on the blade', lens: 'cooke', mm: 21, fstop: 4, handheld: 0.15,
        from: { actor: 'ramdin', bone: 'blade', offset: [0.12, -0.35, 0.18] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.08 },
      { dur: 6.8, name: 'the work, handheld', lens: 'cooke', mm: 40, fstop: 2.8, handheld: 0.3,
        from: { actor: 'ramdin', offset: [2.9, -1.6, 1.25] }, to: { actor: 'ramdin', offset: [2.2, -1.2, 1.35] }, look: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.35 },
      // their world: ride the car down the ramp, then whip to him
      { dur: 2.7, name: 'riding the car', lens: 'cooke', mm: 24, fstop: 4, mountRoll: 1, handheld: 0.25,
        from: { prop: 'car', offset: [0.9, 1.0, 1.4] }, look: { prop: 'car', offset: [12, -0.6, 1.3] }, focus: { prop: 'car', offset: [12, -0.6, 1.3] } },
      { dur: 3.1, name: 'dust over him', lens: 'cooke', mm: 32, fstop: 4, whip: 0.35,
        from: { actor: 'ramdin', offset: [-1.6, -1.3, 1.6] }, look: { actor: 'ramdin', offset: [1.2, 0, 1.5] }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.2, overshoot: 0.75 },
      // resentment: a slow push into the glare
      { dur: 6.0, name: 'his glare', lens: 'cooke', mm: 65, fstop: 2.0, focusSnap: true, drift: 0.22, ease: 'in',
        from: { actor: 'ramdin', offset: [2.3, 0.55, 1.55] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' } },
      // isolation: rise away from him, small in the field, the road above
      { dur: 6.0, name: 'small in the field', lens: 'anamorphic', mm: 32, fstop: 4, ease: 'in',
        from: { actor: 'ramdin', offset: [2.0, 0.8, 1.5] }, to: { actor: 'ramdin', offset: [6.5, 3.5, 6.0] }, look: { actor: 'ramdin', bone: 'face' }, lookTo: { at: [64.5, 175.5, 1.0] }, focus: { actor: 'ramdin', bone: 'head' }, fadeOut: 1.6 },
    ],
  },

  // भाग 1b: the tea stall. Ramdin holds forth on the rich, kulhad in hand; the others listen.
  'aaina-1b': {
    title: 'आईना 1: चाय की दुकान', town: 'hide',
    tod: [16.3, 16.4], todSpan: 25, weather: 'clear', palette: 'golden', grade: 'golden', bloom: 0.1,
    marks: { work: [71.2, 96.4], keeper: [71.7, 94.6], ram: [71.0, 96.6], bhola: [72.7, 96.5], sharma: [69.6, 96.1], road: [66.0, 99.0, 1.3] },
    voice: [[4.2, 'R0', 'ramdin'], [10.0, 'R1', 'ramdin'], [13.1, 'N5'], [17.0, 'N6']],
    actors: [
      { ...RAMDIN, start: 'ram', yaw: -0.6, holds: [{ glb: P + 'kulhad.glb', hand: 'R', t: [0, 99], upright: true, offset: [0, 0, -0.03] }], timeline: [
        { do: 'look', at: 'keeper', dur: 4.2, face: 'calm' },
        { do: 'shout', at: 'bhola', dur: 5.8, face: 'scorn' },
        { do: 'look', at: 'bhola', dur: 3.1, face: 'proud' },
        { do: 'look', at: 'keeper', dur: 20.0, face: 'content' },
      ] },
      { id: 'keeper', arch: 'munna_tapri', start: 'keeper', yaw: 1.7, timeline: [{ do: 'look', at: 'ramdin', dur: 13, face: 'calm' }, { do: 'look', at: 'ramdin', dur: 30, face: 'content' }] },
      { id: 'bhola', arch: 'bhola_milkman', start: 'bhola', yaw: -2.6, timeline: [{ do: 'look', at: 'ramdin', dur: 13, face: 'worried' }, { do: 'look', at: 'ramdin', dur: 30, face: 'hesitant' }] },
      { id: 'sharma', arch: 'sharmaji_postman', start: 'sharma', yaw: -0.3, timeline: [{ do: 'look', at: 'ramdin', dur: 14, face: 'calm' }, { do: 'look', at: 'ramdin', dur: 30, face: 'smile' }] },
    ],
    shots: [
      { dur: 4.2, name: 'tapri track', lens: 'anamorphic', mm: 32, fstop: 4, ease: 'linear',
        from: { at: [65.6, 100.4, 1.9] }, to: { at: [67.6, 98.8, 1.7] }, look: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'head' }, follow: 0.4 },
      { dur: 5.8, name: 'over the milkman', lens: 'cooke', mm: 50, fstop: 2.0, focusSnap: true, handheld: 0.2, drift: 0.1,
        from: { actor: 'bhola', offset: [-0.55, 0.4, 1.68] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' } },
      // pride: a lower angle that makes him a little bigger than he is
      { dur: 3.1, name: 'pride', lens: 'cooke', mm: 35, fstop: 2.0, focusSnap: true, drift: 0.12,
        from: { actor: 'ramdin', offset: [1.35, -0.45, 1.15] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' } },
      { dur: 3.9, name: 'they listen', lens: 'cooke', mm: 85, fstop: 2.0, focusSnap: true,
        from: { actor: 'bhola', offset: [1.9, 0.5, 1.6] }, look: { actor: 'bhola', bone: 'face' }, focus: { actor: 'bhola', bone: 'face' },
        rack: { to: { actor: 'sharma', bone: 'head' }, after: 1.8, dur: 0.9 } },
      { dur: 6.5, name: 'arc away', lens: 'anamorphic', mm: 32, fstop: 4,
        orbit: { actor: 'ramdin', radius: 2.0, radiusTo: 4.4, height: 1.6, heightTo: 3.0, fromDeg: 35, degPerSec: 7 }, look: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'head' }, fadeOut: 1.8 },
    ],
  },

  // भाग 2a: rain at dusk. A car skids off the bend into the tree; Ramdin hesitates, runs, gets the
  // man out, gives him water from his lota, stops a tractor and takes him to the hospital.
  'aaina-2': {
    title: 'आईना 2: हादसा', town: 'hide',
    tod: [18.45, 18.7], todSpan: 52, weather: 'rain', palette: 'twilight', grade: 'monsoon', rays: 0, bloom: 0.14,
    marks: {
      work: [56.0, 180.0], walk: [67.0, 175.8], stop: [62.6, 176.9], near: [59.6, 178.6], crash: [57.3, 179.3, 0.9],
      door: [56.35, 180.35], kneel: [54.75, 179.85], man: [55.3, 181.05], road: [50.4, 177.4], roadN: [47.2, 186.0, 1.5],
      hosp: [52.0, 134.2], wait: [52.4, 130.4], hospDoor: [52.0, 135.6, 1.5],
    },
    voice: [[0.3, 'N7'], [6.2, 'R2', 'ramdin'], [8.7, 'N8'], [13.3, 'N9'], [18.9, 'R3', 'ramdin'], [25.0, 'S0', 'seth'], [27.3, 'R4', 'ramdin'],
      [33.0, 'N10'], [38.4, 'R5', 'ramdin'], [41.7, 'N11'], [45.3, 'N12']],
    sfx: [[0.0, 'rain', 0.75, 50], [3.0, 'car_pass', 0.9], [5.86, 'crash', 1.0], [36.0, 'tractor', 0.8, 10]],
    props: [
      { id: 'car', glb: P + 'car.glb', path: [[3.0, 47.5, 194.5], [3.45, 47.1, 190.2], [3.9, 46.7, 185.8], [4.3, 46.8, 181.6], [4.7, 48.6, 178.1], [5.1, 51.4, 176.5], [5.5, 54.5, 177.6], [5.85, 56.9, 178.96]],
        show: [0, 5.85], dust: 0.25, slew: 0.12, slewAt: 5.3 },
      { id: 'wreck', glb: P + 'car_crashed.glb', at: [56.9, 178.96], yaw: 0.61, z: -0.04, pitch: 0.05, show: [5.85, 999], impactAt: 5.86 },
      { id: 'tractor', glb: P + 'tractor.glb', wheelAxis: 'z', half: 0.9, show: [35.0, 46.0],
        path: [[35.0, 46.9, 192.0], [36.4, 46.7, 186.0], [37.8, 46.8, 181.0], [39.4, 48.9, 177.8], [40.6, 49.9, 176.7], [41.7, 50.0, 176.4], [42.6, 51.6, 174.9], [43.8, 53.4, 171.6], [45.0, 54.6, 168.6], [46.0, 55.3, 166.0]], brake: false },
      { id: 'hospital', glb: P + 'hospital.glb', at: [52.0, 137.2], yaw: Math.PI },
    ],
    actors: [
      { ...RAMDIN, start: 'walk', yaw: 3.05, prop: 'hoe', propMode: 'shoulder',
        holds: [{ glb: P + 'lota.glb', hand: 'R', t: [26.6, 33.0], upright: true, offset: [0, 0, -0.06] }],
        rides: [{ prop: 'tractor', t: [41.7, 45.3], offset: [-0.05, 0.78, 0.92], yaw: 0 }],
        timeline: [
          { do: 'walk', to: 'stop', speed: 0.95, face: 'tired' },
          { do: 'look', at: 'crash', dur: 4.6, face: 'shock', dropProp: true },
          { do: 'walk', to: 'near', speed: 2.6, face: 'worried' },
          { do: 'look', at: 'crash', dur: 3.0, face: 'scorn' },
          { do: 'look', at: 'crash', dur: 2.4, face: 'worried' },
          { do: 'walk', to: 'door', speed: 2.2, faceYaw: -0.96, face: 'worried' },
          { do: 'tend', dur: 5.4, face: 'pain' },
          { do: 'walk', to: 'kneel', speed: 1.2, faceYaw: 1.89, face: 'worried' },
          { do: 'tend', dur: 1.0, face: 'worried' },
          { do: 'drink', dur: 6.2, face: 'kind' },
          { do: 'tend', dur: 3.6, face: 'worried' },
          { do: 'walk', to: 'road', speed: 2.8, faceYaw: 1.75, face: 'worried' },
          { do: 'wave', dur: 3.2, face: 'shock' },
          { do: 'sit', dur: 3.6, face: 'worried' },
          { do: 'place', to: 'wait', yaw: -1.5708, dur: 0.01 },
          { do: 'look', at: 'hospDoor', dur: 30, face: 'tired' },
        ] },
      { id: 'seth', arch: 'vikram', start: 'man', yaw: 0.61, rides: [{ prop: 'tractor', t: [41.7, 45.3], offset: [-0.05, -0.78, 0.92], yaw: 0 }],
        timeline: [{ do: 'hide', dur: 24.6 }, { do: 'lie', dur: 17.1, face: 'pain' }, { do: 'sit', dur: 3.6, face: 'pain' }, { do: 'hide', dur: 30 }] },
      { id: 'driver', arch: 'bhola_milkman', start: [46.9, 192.0], yaw: -1.6, rides: [{ prop: 'tractor', t: [35.0, 46.0], offset: [-0.28, 0, 0.82], yaw: 0, pose: 'drive' }],
        timeline: [{ do: 'hide', dur: 35.0 }, { do: 'drive', dur: 3.4, face: 'focused' }, { do: 'look', at: 'ramdin', dur: 2.8, face: 'worried' }, { do: 'drive', dur: 20, face: 'focused' }] },
      { id: 'nurse', arch: 'sabziwali_aunty', start: [51.2, 133.9], yaw: -1.7, timeline: [{ do: 'hide', dur: 45.2 }, { do: 'look', at: 'ramdin', dur: 20, face: 'worried' }] },
    ],
    shots: [
      { dur: 3.0, name: 'walking home in the rain', lens: 'cooke', mm: 28, fstop: 2.8, handheld: { energy: 0.35, walk: 0.8 },
        from: { actor: 'ramdin', offset: [-1.9, -0.9, 1.55] }, look: { actor: 'ramdin', offset: [3, 0, 1.3] }, focus: { actor: 'ramdin', bone: 'head' }, follow: 0.3 },
      // tied to the car as it comes down the ramp too fast, banks, and starts to slide
      { dur: 2.6, name: 'on the bonnet', lens: 'cooke', mm: 21, fstop: 4, mountRoll: 1, handheld: 0.3,
        from: { prop: 'car', offset: [1.9, 0.0, 1.05] }, look: { prop: 'car', offset: [12, -0.6, 0.4] }, focus: { prop: 'car', offset: [12, 0, 0.4] } },
      { dur: 0.6, name: 'skid into the tree', lens: 'cooke', mm: 32, fstop: 4, handheld: 0.6, jolts: [[0.26, 2.0]],
        from: { at: [61.6, 176.0, 1.5] }, look: { at: [57.0, 179.1, 0.9] }, focus: { at: [57.0, 179.1, 0.9] } },
      // realisation: the world slides behind him
      { dur: 2.5, name: 'arre baap re', lens: 'cooke', mm: 50, mmTo: 30, dollyZoom: true, fstop: 2.0, focusSnap: true, handheld: 0.4,
        from: { actor: 'ramdin', offset: [1.5, 0.5, 1.6] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' } },
      { dur: 4.6, name: 'he runs', lens: 'cooke', mm: 24, fstop: 2.8, handheld: { energy: 1.2, walk: 1 },
        from: { actor: 'ramdin', offset: [-2.4, 0.6, 1.5] }, look: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'head' }, follow: 0.28, overshoot: 0.7 },
      // the old bitterness: he stops short; slow push while he decides
      { dur: 5.6, name: 'the bitterness', lens: 'cooke', mm: 65, fstop: 2.0, focusSnap: true, ease: 'in', handheld: 0.25,
        from: { actor: 'ramdin', offset: [1.9, -0.7, 1.6] }, to: { actor: 'ramdin', offset: [1.2, -0.45, 1.62] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' },
        rack: { to: { at: [57.0, 179.2, 1.0] }, after: 4.2, dur: 0.8 } },
      { dur: 6.1, name: 'from inside the wreck', lens: 'cooke', mm: 28, fstop: 2.0, focusSnap: true, handheld: 0.7,
        from: { prop: 'wreck', offset: [-0.2, 0.2, 1.0] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.25 },
      { dur: 2.3, name: 'aah... paani', lens: 'cooke', mm: 50, fstop: 2.0, focusSnap: true, handheld: 0.3,
        from: { actor: 'seth', offset: [0.2, 0.9, 1.25] }, look: { actor: 'seth', bone: 'head' }, focus: { actor: 'seth', bone: 'head' } },
      { dur: 5.7, name: 'the lota, from below', lens: 'cooke', mm: 32, fstop: 2.0, focusSnap: true, handheld: 0.25, drift: 0.08,
        from: { actor: 'seth', bone: 'head', offset: [0.1, -0.35, 0.15] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' } },
      { dur: 3.7, name: 'tending', lens: 'cooke', mm: 85, fstop: 2.0, handheld: 0.2,
        from: { actor: 'ramdin', offset: [1.4, 1.2, 0.8] }, look: { actor: 'ramdin', bone: 'hands' }, focus: { actor: 'ramdin', bone: 'hands' },
        rack: { to: { actor: 'ramdin', bone: 'face' }, after: 1.8, dur: 0.9 } },
      { dur: 1.7, name: 'headlights in the rain', lens: 'anamorphic', mm: 40, fstop: 2.8,
        from: { at: [51.6, 172.6, 1.2] }, look: { prop: 'tractor', offset: [0, 0, 1.2] }, focus: { prop: 'tractor', offset: [0, 0, 1.2] }, follow: 0.3 },
      // tied to the tractor: he fills the windscreen-less frame, waving it down
      { dur: 3.3, name: 'stop! from the tractor', lens: 'cooke', mm: 35, fstop: 2.8, mountRoll: 0.6, handheld: 0.45,
        from: { prop: 'tractor', offset: [2.0, 0.35, 1.7] }, look: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'face' } },
      { dur: 3.6, name: 'to the hospital', lens: 'anamorphic', mm: 28, fstop: 4, ease: 'linear',
        from: { at: [57.8, 167.0, 2.6] }, to: { at: [58.6, 164.5, 3.6] }, look: { prop: 'tractor', offset: [0, 0, 1.0] }, focus: { prop: 'tractor', offset: [0, 0, 1.0] }, follow: 0.4 },
      { dur: 5.0, name: 'outside the hospital', lens: 'anamorphic', mm: 32, fstop: 4, drift: -0.12,
        from: { at: [55.6, 126.0, 1.6] }, look: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'head' }, fadeOut: 2.5 },
    ],
  },

  // भाग 2b: days later. The man drives up to the farmhouse and thanks Ramdin with a reward.
  'aaina-2b': {
    title: 'आईना 2: इनाम', town: 'hide',
    tod: [9.2, 9.35], todSpan: 30, weather: 'clear', palette: 'golden', grade: 'morning', rays: 1, bloom: 0.1,
    marks: { work: [63.0, 157.5], inside: [64.15, 161.55], porch: [64.0, 156.9], meet: [62.4, 157.0], carDoor: [57.4, 162.2], back: [57.9, 161.6] },
    voice: [[0.3, 'N13'], [12.0, 'S1', 'seth'], [15.2, 'S2', 'seth'], [20.9, 'R6', 'ramdin'], [24.4, 'N14']],
    sfx: [[0.0, 'car_arrive', 0.7]],
    props: [{ id: 'car', glb: P + 'car.glb', path: [[0, 53.9, 170.6], [1.4, 55.4, 166.3], [2.9, 56.3, 162.2]], brake: true, dust: 0.3 }],
    actors: [
      { ...RAMDIN, start: 'inside', yaw: -Math.PI / 2, holds: [{ glb: P + 'envelope.glb', hand: 'R', t: [23.0, 99], rot: [0, 0, 1.57], offset: [0, 0.02, 0] }], timeline: [
        { do: 'idle', dur: 3.6, face: 'calm' },
        { do: 'walk', to: 'porch', speed: 0.9, faceYaw: 3.0, face: 'calm' },
        { do: 'look', at: 'seth', dur: 1.4, face: 'recognition' },
        { do: 'namaste', dur: 2.0, face: 'hesitant' },
        { do: 'look', at: 'seth', dur: 8.7, face: 'grateful' },
        { do: 'receive', at: 'seth', dur: 2.6, face: 'hesitant' },
        { do: 'look', at: 'seth', dur: 1.4, face: 'hesitant' },
        { do: 'look', at: [60.0, 158.0, 0.8], dur: 20, face: 'worried' },
      ] },
      { id: 'seth', arch: 'vikram', start: 'carDoor', yaw: 0.2, holds: [{ glb: P + 'envelope.glb', hand: 'R', t: [0, 23.0], rot: [0, 0, 1.57], offset: [0, 0.02, 0] }], timeline: [
        { do: 'hide', dur: 3.6 },
        { do: 'walk', to: 'meet', speed: 1.1, face: 'grateful' },
        { do: 'namaste', dur: 1.9, face: 'grateful' },
        { do: 'talk', at: 'ramdin', dur: 3.2, face: 'grateful' },
        { do: 'offer', at: 'ramdin', dur: 5.7, face: 'kind' },
        { do: 'look', at: 'ramdin', dur: 2.1, face: 'smile' },
        { do: 'walk', to: 'back', speed: 0.9, face: 'content' },
        { do: 'look', at: 'ramdin', dur: 20, face: 'content' },
      ] },
    ],
    shots: [
      { dur: 4.0, name: 'a car at the farm', lens: 'anamorphic', mm: 28, fstop: 4, ease: 'out',
        from: { at: [59.8, 166.4, 0.45] }, to: { at: [60.4, 166.0, 2.4] }, look: { prop: 'car', offset: [0, 0, 0.9] }, focus: { prop: 'car', offset: [0, 0, 0.9] }, follow: 0.35 },
      { dur: 4.0, name: 'out the door', lens: 'cooke', mm: 35, fstop: 2.8, handheld: { energy: 0.25, walk: 0.5 },
        from: { at: [62.4, 153.9, 1.7] }, to: { at: [62.7, 154.4, 1.7] }, look: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'head' }, follow: 0.35 },
      { dur: 4.0, name: 'the man he saved', lens: 'cooke', mm: 50, fstop: 2.8, focusSnap: true,
        from: { actor: 'ramdin', offset: [-0.6, 0.45, 1.68] }, look: { actor: 'seth', bone: 'chest' }, focus: { actor: 'seth', bone: 'head' }, follow: 0.45 },
      { dur: 3.2, name: 'you saved my life', lens: 'cooke', mm: 65, fstop: 2.0, focusSnap: true, drift: 0.1,
        from: { actor: 'ramdin', offset: [-0.55, 0.42, 1.66] }, look: { actor: 'seth', bone: 'face' }, focus: { actor: 'seth', bone: 'face' } },
      { dur: 2.6, name: 'this is for your family', lens: 'cooke', mm: 50, fstop: 2.0, handheld: 0.15,
        from: { actor: 'seth', offset: [0.9, -1.1, 1.45] }, look: { actor: 'seth', bone: 'face' }, focus: { actor: 'seth', bone: 'face' } },
      { dur: 3.1, name: 'the envelope', lens: 'cooke', mm: 85, fstop: 1.8, drift: 0.12,
        from: { actor: 'seth', offset: [1.0, 0.9, 1.15] }, look: { actor: 'seth', bone: 'handR' }, focus: { actor: 'seth', bone: 'handR' },
        rack: { to: { actor: 'ramdin', bone: 'face' }, after: 1.4, dur: 0.9 } },
      { dur: 3.5, name: 'ji... par...', lens: 'cooke', mm: 65, fstop: 2.0, focusSnap: true, ease: 'in',
        from: { actor: 'ramdin', offset: [1.7, -0.5, 1.6] }, to: { actor: 'ramdin', offset: [1.25, -0.35, 1.6] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' } },
      { dur: 3.6, name: 'he took it', lens: 'cooke', mm: 40, fstop: 2.8, drift: -0.14,
        from: { actor: 'ramdin', offset: [1.6, 1.0, 1.4] }, look: { actor: 'ramdin', bone: 'hands' }, focus: { actor: 'ramdin', bone: 'hands' }, fadeOut: 1.8 },
    ],
  },

  // भाग 3: years of money. The pakka house, the ledger, a worker scolded; in the bazaar people
  // salute and step out of his way.
  'aaina-3': {
    title: 'आईना 3: दौलत', town: 'hide',
    tod: [12.2, 12.3], todSpan: 35, weather: 'clear', palette: 'golden', grade: 'kodak2383', rays: 1, bloom: 0.09,
    marks: { work: [77.5, 99.5], door: [79.4, 101.0], yard: [77.8, 99.6], worker: [76.2, 98.7], laneE: [78.6, 96.8],
      bz0: [57.6, 111.0], bz1: [57.7, 125.0], v1: [56.0, 117.0], v2: [59.3, 119.5], v3: [55.9, 121.5], v4: [59.4, 114.6] },
    voice: [[0.3, 'N15'], [6.8, 'N16'], [12.4, 'R7', 'ramdin'], [16.3, 'N17'], [20.3, 'R8', 'ramdin2'], [22.8, 'N18'], [27.6, 'N19']],
    props: [
      { id: 'car', glb: P + 'car_dark.glb', at: [81.6, 98.9], yaw: 0.05 },
      { id: 'stall1', glb: P + 'sabzi_stall.glb', at: [55.4, 118.2], yaw: -Math.PI / 2 },
      { id: 'stall2', glb: P + 'sabzi_stall.glb', at: [60.0, 115.8], yaw: Math.PI / 2 },
    ],
    actors: [
      { ...RAMDIN_RICH, start: 'door', yaw: -1.7, holds: [{ glb: P + 'ledger.glb', hand: 'L', t: [0, 12.2], rot: [0, 0, 1.57], offset: [0, 0, -0.02] }], timeline: [
        { do: 'idle', dur: 1.5, face: 'proud' },
        { do: 'walk', to: 'yard', speed: 0.8, faceYaw: -2.63, face: 'proud' },
        { do: 'ledger', dur: 8.2, face: 'proud' },
        { do: 'shout', at: 'worker', dur: 3.9, face: 'angry' },
        { do: 'shoo', dur: 2.2, face: 'scorn' },
        { do: 'look', at: 'worker', dur: 20, face: 'scorn' },
      ] },
      { id: 'worker', arch: 'tailor_masterji', start: 'worker', yaw: 0.6, timeline: [{ do: 'look', at: 'ramdin', dur: 12.4, face: 'hesitant' }, { do: 'look', at: 'ramdin', dur: 40, face: 'ashamed' }] },
      { id: 'postman', arch: 'sharmaji_postman', start: 'laneE', yaw: 2.6, timeline: [{ do: 'look', at: 'ramdin', dur: 40, face: 'worried' }] },
      // the bazaar (a later day): Ramdin walks the lane, vendors step back and salute
      { ...RAMDIN_RICH, id: 'ramdin2', start: 'bz0', yaw: Math.PI / 2, timeline: [
        { do: 'hide', dur: 20.0 },
        { do: 'shoo', dur: 2.4, face: 'angry' },
        { do: 'walk', to: 'bz1', speed: 1.0, face: 'proud' },
        { do: 'look', at: 'v3', dur: 20, face: 'proud' },
      ] },
      { id: 'v1', arch: 'munna_tapri', start: 'v1', yaw: 0, timeline: [{ do: 'hide', dur: 20.0 }, { do: 'look', at: 'ramdin2', dur: 3.2, face: 'worried' }, { do: 'salute', dur: 2.6, face: 'hesitant' }, { do: 'look', at: 'ramdin2', dur: 20, face: 'worried' }] },
      { id: 'v2', arch: 'sabziwali_aunty', start: 'v2', yaw: Math.PI, timeline: [{ do: 'hide', dur: 20.0 }, { do: 'look', at: 'ramdin2', dur: 4.0, face: 'worried' }, { do: 'namaste', dur: 2.6, face: 'hesitant' }, { do: 'look', at: 'ramdin2', dur: 20, face: 'worried' }] },
      { id: 'v3', arch: 'bhola_milkman', start: 'v3', yaw: 0, timeline: [{ do: 'hide', dur: 20.0 }, { do: 'look', at: 'ramdin2', dur: 5.6, face: 'hesitant' }, { do: 'salute', dur: 2.6, face: 'hesitant' }, { do: 'look', at: 'ramdin2', dur: 20, face: 'worried' }] },
      { id: 'v4', arch: 'kiran_flowers', start: 'v4', yaw: Math.PI, timeline: [{ do: 'hide', dur: 20.0 }, { do: 'look', at: 'ramdin2', dur: 30, face: 'worried' }] },
    ],
    shots: [
      { dur: 6.8, name: 'the pakka house', lens: 'anamorphic', mm: 24, fstop: 5.6, ease: 'out',
        from: { at: [73.0, 93.6, 0.5] }, to: { at: [73.6, 94.2, 3.8] }, look: { at: [79.0, 103.0, 3.0] }, lookTo: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'head' } },
      // years pass around him: a slow arc while he reads the ledger
      { dur: 5.6, name: 'the ledger', lens: 'cooke', mm: 50, fstop: 2.8,
        orbit: { actor: 'ramdin', radius: 2.2, height: 1.55, fromDeg: -40, degPerSec: 9 }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' } },
      { dur: 3.9, name: 'shouting, low', lens: 'cooke', mm: 24, fstop: 2.8, handheld: 0.6, drift: 0.1,
        from: { actor: 'ramdin', offset: [1.5, -0.6, 0.55] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.25 },
      { dur: 4.0, name: 'the worker, from above', lens: 'cooke', mm: 65, fstop: 2.0, focusSnap: true,
        from: { actor: 'ramdin', offset: [0.2, 0.45, 1.95] }, look: { actor: 'worker', bone: 'face' }, focus: { actor: 'worker', bone: 'face' } },
      // the bazaar: lead him down the lane, walking backwards in front of him
      { dur: 2.5, name: 'hato!', lens: 'cooke', mm: 28, fstop: 2.8, handheld: 0.45, whip: 0.3,
        from: { actor: 'ramdin2', offset: [2.4, 0.3, 1.45] }, look: { actor: 'ramdin2', bone: 'face' }, focus: { actor: 'ramdin2', bone: 'face' }, follow: 0.3 },
      { dur: 4.8, name: 'they salute', lens: 'cooke', mm: 40, fstop: 2.8, handheld: 0.2,
        from: { actor: 'v3', offset: [-0.6, -0.45, 1.6] }, look: { actor: 'ramdin2', bone: 'chest' }, focus: { actor: 'ramdin2', bone: 'head' }, follow: 0.4 },
      { dur: 6.1, name: 'he has forgotten', lens: 'cooke', mm: 50, fstop: 2.8, handheld: { energy: 0.25, walk: 0.6 },
        from: { actor: 'ramdin2', offset: [2.6, 0.2, 1.55] }, to: { actor: 'ramdin2', offset: [5.0, 0.4, 3.6] }, look: { actor: 'ramdin2', bone: 'face' }, focus: { actor: 'ramdin2', bone: 'face' }, follow: 0.35, fadeOut: 2.0 },
    ],
  },

  // भाग 4-5: years later. An old man parks in Ramdin's spot. Ramdin storms out and shouts; the old
  // man looks at him, recognises him, and asks if he is the man who saved him. Silence.
  'aaina-4': {
    title: 'आईना 4-5: आईना', town: 'hide',
    tod: [13.6, 13.75], todSpan: 67, weather: 'clear', palette: 'golden', grade: 'kodak2383', rays: 1, bloom: 0.1,
    marks: { work: [77.0, 99.6], door: [79.4, 101.0], porch: [79.3, 100.6], face: [78.0, 99.3], oldDoor: [76.6, 100.0], lane: [70.0, 99.2], aside: [72.6, 97.4], laneE: [79.8, 96.6], ground: [77.6, 99.2, 0.0], carSpot: [75.6, 98.9, 0.9] },
    voice: [[0.3, 'N20'], [5.9, 'N21'], [10.8, 'N22'], [13.6, 'R9', 'ramdin'], [18.7, 'R10', 'ramdin'], [22.2, 'R11', 'ramdin'], [29.9, 'N23'], [32.3, 'B0', 'oldman'],
      [35.6, 'B1', 'oldman'], [41.9, 'R12', 'ramdin'], [43.3, 'N24'], [51.3, 'N25'], [59.5, 'N26']],
    sfx: [[5.6, 'car_arrive', 0.7]],
    props: [{ id: 'car', glb: P + 'car.glb', path: [[5.6, 62.4, 101.6], [6.8, 65.4, 100.5], [8.0, 68.6, 100.3], [9.2, 72.0, 99.3], [10.6, 75.6, 98.9]], brake: true, dust: 0.25 }],
    actors: [
      { ...RAMDIN_RICH, start: 'porch', yaw: -1.65, holds: [{ glb: P + 'ledger.glb', hand: 'L', t: [0, 12.6], rot: [0, 0, 1.57], offset: [0, 0, -0.02] }], timeline: [
        { do: 'ledger', dur: 6.0, face: 'proud' },
        { do: 'look', at: 'carSpot', dur: 6.6, face: 'scorn' },
        { do: 'walk', to: 'face', speed: 1.4, faceYaw: 2.57, face: 'angry' },
        { do: 'shout', at: 'oldman', dur: 4.6, face: 'angry' },
        { do: 'point', at: 'car', dur: 3.5, face: 'angry' },
        { do: 'shoo', dur: 3.0, face: 'scorn' },
        { do: 'shout', at: 'oldman', dur: 4.4, face: 'angry' },
        { do: 'look', at: 'oldman', dur: 6.0, face: 'scorn' },
        { do: 'look', at: 'oldman', dur: 6.0, face: 'recognition' },
        { do: 'look', at: 'oldman', dur: 1.7, face: 'shock' },
        { do: 'look', at: 'ground', dur: 40, face: 'ashamed' },
      ] },
      { id: 'oldman', arch: 'aaina_seth_old', start: 'oldDoor', yaw: 0.9, timeline: [
        { do: 'hide', dur: 10.8 },
        { do: 'look', at: 'ramdin', dur: 19.1, face: 'calm' },
        { do: 'look', at: 'ramdin', dur: 2.4, face: 'kind' },
        { do: 'talk', at: 'ramdin', dur: 9.4, face: 'recognition' },
        { do: 'look', at: 'ramdin', dur: 40, face: 'kind' },
      ] },
      { id: 'aunty', arch: 'sabziwali_aunty', start: 'lane', yaw: 0, timeline: [
        { do: 'idle', dur: 14.0 },
        { do: 'walk', to: 'aside', speed: 0.9 },
        { do: 'look', at: 'ramdin', dur: 60, face: 'worried' },
      ] },
      { id: 'girl', arch: 'kiran_flowers', start: 'laneE', yaw: 2.4, timeline: [
        { do: 'idle', dur: 16.0 },
        { do: 'look', at: 'ramdin', dur: 60, face: 'worried' },
      ] },
    ],
    shots: [
      { dur: 5.6, name: 'noon, the ledger', lens: 'cooke', mm: 50, fstop: 2.8, drift: 0.1,
        from: { actor: 'ramdin', offset: [2.3, 0.9, 1.5] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' } },
      // tied to the car as it rolls into "his" spot; the camera keeps him in frame as it brakes
      { dur: 5.2, name: 'a car into his spot', lens: 'cooke', mm: 28, fstop: 4, mountRoll: 0.5,
        from: { prop: 'car', offset: [0.4, -1.25, 0.85] }, look: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'head' } },
      { dur: 2.8, name: 'an old man', lens: 'cooke', mm: 65, fstop: 2.0, focusSnap: true,
        from: { actor: 'ramdin', offset: [-0.6, 0.45, 1.7] }, look: { actor: 'oldman', bone: 'face' }, focus: { actor: 'oldman', bone: 'face' } },
      { dur: 5.1, name: 'he storms out', lens: 'cooke', mm: 28, fstop: 2.8, handheld: { energy: 0.8, walk: 1 },
        from: { actor: 'ramdin', offset: [2.0, -0.6, 1.4] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.25, overshoot: 0.7 },
      { dur: 3.5, name: 'over the old man', lens: 'cooke', mm: 50, fstop: 2.0, focusSnap: true, handheld: 0.4,
        from: { actor: 'oldman', offset: [-0.55, 0.42, 1.62] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.3 },
      { dur: 7.7, name: 'the shouting, low and close', lens: 'cooke', mm: 24, fstop: 2.8, handheld: 0.7, drift: 0.12,
        from: { actor: 'ramdin', offset: [1.2, -0.45, 1.2] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.25 },
      { dur: 2.4, name: 'no anger', lens: 'cooke', mm: 85, fstop: 2.0, focusSnap: true,
        from: { actor: 'ramdin', offset: [-0.45, 0.38, 1.62] }, look: { actor: 'oldman', bone: 'face' }, focus: { actor: 'oldman', bone: 'face' } },
      { dur: 6.6, name: 'tum to wahi', lens: 'cooke', mm: 85, fstop: 2.0, focusSnap: true, drift: 0.14, ease: 'in',
        from: { actor: 'oldman', offset: [1.6, -0.55, 1.55] }, look: { actor: 'oldman', bone: 'face' }, focus: { actor: 'oldman', bone: 'face' } },
      { dur: 2.8, name: 'he understands', lens: 'cooke', mm: 85, fstop: 2.0, focusSnap: true,
        from: { actor: 'ramdin', offset: [1.5, 0.45, 1.6] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' } },
      // "...aap?" the floor drops away: dolly zoom on his face
      { dur: 4.0, name: 'aap?', lens: 'cooke', mm: 32, mmTo: 85, dollyZoom: true, fstop: 2.0, focusSnap: true,
        from: { actor: 'ramdin', offset: [1.1, -0.3, 1.6] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' } },
      { dur: 7.5, name: 'the mirror', lens: 'cooke', mm: 85, fstop: 2.0, focusSnap: true, ease: 'in',
        from: { actor: 'ramdin', offset: [1.0, -1.1, 1.62] }, to: { actor: 'ramdin', offset: [0.72, -0.8, 1.6] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' } },
      { dur: 8.2, name: 'two men', lens: 'anamorphic', mm: 40, fstop: 2.8,
        orbit: { actor: 'ramdin', radius: 2.6, height: 1.5, fromDeg: 95, degPerSec: -5 }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' } },
      { dur: 6.0, name: 'head bowed, rising away', lens: 'anamorphic', mm: 32, fstop: 4, ease: 'in',
        from: { actor: 'ramdin', offset: [2.4, 1.4, 1.8] }, to: { actor: 'ramdin', offset: [6.5, 3.5, 7.5] }, look: { actor: 'ramdin', bone: 'head' }, focus: { actor: 'ramdin', bone: 'head' }, fadeOut: 3.5 },
    ],
  },
};
