// "आईना" (The Mirror): a five-part story shot as six film-director scripts on real town sets.
// Ramdin (the farmer rig) resents the rich, saves a rich man after a crash in the rain, is rewarded,
// grows rich and arrogant, and years later shouts at an old man over a parking spot: the same
// man he once saved. Timings follow the recorded voice track; cue times and subtitles live in
// films/aaina.json and tooling/film/assemble_film.py mixes the voice after the shoot.
//
// Sets: Ramdin's field and farmhouse (north), the ramp bend below the highway bridge where a big
// tree stands off the road (trunk at 59,180), Kabir's tapri (canopy 69.6-74 x 91.5-95.2), and the
// two-storey house at 76-84 x 102-110 (front faces south) as Ramdin's later pakka house.
const RAMDIN = { id: 'ramdin', arch: 'farmer', tint: 0xb88d51 };
const RAMDIN_RICH = { id: 'ramdin', arch: 'farmer', tint: 0xf1ebdf };
// the ramp from the highway bridge down to the turnoff, as driven (t is filled per scene)
const RAMP = [[47.5, 196.0], [47.2, 191.6], [46.8, 187.2], [46.6, 182.9], [47.6, 179.0], [49.9, 176.0], [52.6, 173.4], [54.4, 169.4], [55.7, 165.2], [56.3, 160.6], [55.6, 156.2]];
const keyed = (pts, t0, dt) => pts.map((p, i) => [t0 + i * dt, p[0], p[1]]);

const AAINA_FILMS = {
  // भाग 1a: the field. Ramdin hoes; a big car tears down the ramp throwing dust; he glares.
  'aaina-1': {
    title: 'आईना 1: खेत', town: 'hide',
    tod: [15.4, 15.7], todSpan: 35, weather: 'clear', palette: 'golden', grade: 'golden', rays: 1, bloom: 0.09,
    marks: { strip: [70.3, 173.5], start: [73.6, 173.9], road: [51.0, 175.5, 1.4], roadN: [47.0, 188.0, 1.4], roadS: [55.5, 165.5, 1.2] },
    props: [{ id: 'car', glb: 'models/props/car_dark.glb', path: keyed(RAMP, 16.0, 0.44), dust: 0.7 }],
    actors: [{ ...RAMDIN, start: 'start', yaw: 3.25, prop: 'hoe', propMode: 'shoulder', timeline: [
      { do: 'idle', dur: 0.5, face: 'calm' },
      { do: 'ready', dur: 1.0, face: 'focused' },
      { do: 'hoe', strokes: 6, face: 'focused' },
      { do: 'hoe', strokes: 2, face: 'focused' },
      { do: 'look', at: 'road', dur: 12.0, face: 'scorn' },
      { do: 'hoe', strokes: 2, face: 'focused' },
      { do: 'wipeBrow', dur: 3.5, face: 'tired' },
      { do: 'look', at: 'road', dur: 8, face: 'scorn' },
    ] }],
    shots: [
      { dur: 6.5, name: 'field wide', lens: 'anamorphic', mm: 28, fstop: 5.6,
        from: { at: [79.5, 170.5, 2.8] }, to: { at: [78.8, 171.8, 2.3] }, look: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'head' }, follow: 0.6 },
      { dur: 3.5, name: 'the work', lens: 'cooke', mm: 40, fstop: 2.8, focusSnap: true,
        from: { actor: 'ramdin', offset: [3.0, -1.5, 1.2] }, look: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.35 },
      { dur: 5.5, name: 'low on the soil', lens: 'cooke', mm: 24, fstop: 4,
        from: { actor: 'ramdin', offset: [-1.9, -1.4, 0.45] }, look: { actor: 'ramdin', bone: 'head', offset: [2.5, 0, 0.3] }, focus: { actor: 'ramdin', bone: 'chest' }, follow: 0.45 },
      { dur: 6.0, name: 'the car passes', lens: 'cooke', mm: 50, fstop: 4,
        from: { actor: 'ramdin', offset: [-2.3, 0.8, 1.75] }, look: { at: [47.6, 188.0, 1.4] }, lookTo: { at: [55.0, 167.0, 1.2] }, focus: { at: [50.5, 176.0, 1.2] }, follow: 0.4 },
      { dur: 6.0, name: 'his glare', lens: 'cooke', mm: 65, fstop: 2.8, focusSnap: true,
        from: { actor: 'ramdin', offset: [2.2, 0.6, 1.55] }, to: { actor: 'ramdin', offset: [1.7, 0.45, 1.55] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.3 },
      { dur: 3.5, name: 'back to work', lens: 'anamorphic', mm: 35, fstop: 2.8,
        from: { actor: 'ramdin', offset: [3.2, 1.8, 1.4] }, look: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'head' }, follow: 0.45 },
      { dur: 3.5, name: 'sweat', lens: 'cooke', mm: 65, fstop: 2.8, handheld: 0.3, focusSnap: true,
        from: { actor: 'ramdin', offset: [2.3, 0.5, 1.5] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.3, fadeOut: 1.4 },
    ],
  },

  // भाग 1b: the tea stall. Ramdin holds forth on the rich; the stall-keeper and the milkman listen.
  'aaina-1b': {
    title: 'आईना 1: चाय की दुकान', town: 'hide',
    tod: [16.3, 16.4], todSpan: 25, weather: 'clear', palette: 'golden', grade: 'golden', bloom: 0.1,
    marks: { work: [71.2, 96.4], keeper: [71.7, 94.6], ram: [71.0, 96.6], bhola: [72.7, 96.5], sharma: [69.6, 96.1] },
    actors: [
      { ...RAMDIN, start: 'ram', yaw: -0.6, timeline: [
        { do: 'look', at: 'keeper', dur: 4.0, face: 'calm' },
        { do: 'look', at: 'bhola', dur: 5.7, face: 'speak' },
        { do: 'look', at: 'keeper', dur: 3.0, face: 'speak' },
        { do: 'look', at: 'keeper', dur: 20.0, face: 'content' },
      ] },
      { id: 'keeper', arch: 'munna_tapri', start: 'keeper', yaw: 1.7, timeline: [
        { do: 'look', at: 'ramdin', dur: 40 },
      ] },
      { id: 'bhola', arch: 'bhola_milkman', start: 'bhola', yaw: -2.6, timeline: [{ do: 'look', at: 'ramdin', dur: 40 }] },
      { id: 'sharma', arch: 'sharmaji_postman', start: 'sharma', yaw: -0.3, timeline: [{ do: 'look', at: 'ramdin', dur: 40 }] },
    ],
    shots: [
      { dur: 4.0, name: 'tapri', lens: 'anamorphic', mm: 32, fstop: 4,
        from: { at: [65.5, 100.2, 2.0] }, to: { at: [66.3, 99.8, 1.9] }, look: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'head' } },
      { dur: 5.7, name: 'he talks', lens: 'cooke', mm: 50, fstop: 2.8, focusSnap: true,
        from: { actor: 'ramdin', offset: [2.0, -0.9, 1.6] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.3 },
      { dur: 3.1, name: 'milkman listens', lens: 'cooke', mm: 65, fstop: 2.8, focusSnap: true,
        from: { actor: 'bhola', offset: [1.8, 0.6, 1.6] }, look: { actor: 'bhola', bone: 'face' }, focus: { actor: 'bhola', bone: 'face' } },
      { dur: 6.2, name: 'pride', lens: 'cooke', mm: 85, fstop: 2.0, focusSnap: true, handheld: 0.15,
        from: { actor: 'ramdin', offset: [1.9, 1.4, 1.6] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' },
        rack: { to: { actor: 'keeper', bone: 'head' }, after: 4.0, dur: 0.9 } },
      { dur: 5.5, name: 'stall wide', lens: 'anamorphic', mm: 28, fstop: 5.6,
        from: { at: [76.0, 99.5, 2.2] }, to: { at: [76.6, 100.2, 3.0] }, look: { at: [71.2, 95.6, 1.3] }, focus: { at: [71.2, 95.6, 1.3] }, fadeOut: 1.8 },
    ],
  },

  // भाग 2a: rain at dusk. A car skids off the bend into the tree; Ramdin hesitates, runs, gets the
  // man out, wipes his face with his gamcha, and flags down help on the road.
  'aaina-2': {
    title: 'आईना 2: हादसा', town: 'hide',
    tod: [18.45, 18.6], todSpan: 52, weather: 'rain', palette: 'twilight', grade: 'monsoon', rays: 0, bloom: 0.14,
    marks: {
      work: [56.0, 180.0], walk: [66.0, 176.2], stop: [61.4, 177.2], crash: [57.3, 179.3, 0.9], wp: [58.1, 182.0],
      door: [56.35, 180.35], kneel: [54.75, 179.85], man: [55.3, 181.05], road: [50.6, 177.6], roadN: [47.2, 186.0, 1.5],
    },
    props: [
      { id: 'car', glb: 'models/props/car.glb', path: [[3.0, 47.5, 194.5], [3.45, 47.1, 190.2], [3.9, 46.7, 185.8], [4.3, 46.8, 181.6], [4.7, 48.6, 178.1], [5.1, 51.4, 176.5], [5.5, 54.5, 177.6], [5.85, 56.9, 178.96]],
        show: [0, 5.85], dust: 0.25, slew: 0.12, slewAt: 5.3 },
      { id: 'wreck', glb: 'models/props/car_crashed.glb', at: [56.9, 178.96], yaw: 0.61, z: -0.04, pitch: 0.05, show: [5.85, 999], impactAt: 5.86 },
    ],
    actors: [
      { ...RAMDIN, start: 'walk', yaw: 3.05, prop: 'hoe', propMode: 'shoulder', timeline: [
        { do: 'walk', to: 'stop', speed: 1.0, face: 'tired' },
        { do: 'look', at: 'crash', dur: 4.0, face: 'worried' },
        { do: 'walk', to: 'wp', speed: 2.4, face: 'worried' },
        { do: 'walk', to: 'door', speed: 1.2, faceYaw: -0.96, face: 'worried' },
        { do: 'inspectSoil', dur: 8.0, face: 'focused' },
        { do: 'walk', to: 'kneel', speed: 1.0, faceYaw: 1.89, face: 'worried' },
        { do: 'inspectSoil', dur: 6.0, face: 'worried' },
        { do: 'walk', to: 'road', speed: 2.3, faceYaw: 1.75, face: 'worried' },
        { do: 'wave', dur: 5.0, face: 'worried' },
        { do: 'look', at: 'man', dur: 20, face: 'worried' },
      ] },
      { id: 'seth', arch: 'vikram', start: 'man', yaw: 0.61, timeline: [{ do: 'hide', dur: 24.9 }, { do: 'lie', dur: 60 }] },
    ],
    shots: [
      { dur: 5.85, name: 'rain on the ramp', lens: 'anamorphic', mm: 32, fstop: 4,
        from: { at: [53.0, 171.0, 2.3] }, look: { at: [47.2, 188.0, 1.3] }, lookTo: { at: [55.2, 178.4, 1.0] }, focus: { at: [49.0, 180.0, 1.0] }, ease: 'linear' },
      { dur: 3.45, name: 'impact, and a moment', lens: 'cooke', mm: 40, fstop: 2.8, handheld: 1.0,
        from: { actor: 'ramdin', offset: [-2.4, -0.7, 1.65] }, look: { at: [57.4, 179.4, 0.9] }, focus: { at: [57.4, 179.4, 0.9] }, follow: 0.25 },
      { dur: 4.5, name: 'he runs', lens: 'cooke', mm: 28, fstop: 2.8, handheld: 0.6,
        from: { at: [64.6, 180.6, 1.6] }, look: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'head' }, follow: 0.3 },
      { dur: 5.2, name: 'at the door', lens: 'cooke', mm: 50, fstop: 2.0, focusSnap: true,
        from: { at: [54.3, 182.7, 1.35] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.4 },
      { dur: 5.9, name: 'pulling him out', lens: 'cooke', mm: 35, fstop: 2.0, focusSnap: true, handheld: 0.4,
        from: { at: [53.6, 181.0, 1.75] }, to: { at: [53.9, 181.2, 1.6] }, look: { actor: 'ramdin', bone: 'hands' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.4 },
      { dur: 8.9, name: 'gamcha', lens: 'cooke', mm: 65, fstop: 2.0, focusSnap: true, handheld: 0.25,
        from: { at: [52.9, 181.9, 1.1] }, look: { actor: 'ramdin', bone: 'hands' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.4,
        rack: { to: { actor: 'seth', bone: 'head' }, after: 4.5, dur: 1.0 } },
      { dur: 4.6, name: 'to the road', lens: 'anamorphic', mm: 24, fstop: 4,
        from: { at: [53.6, 172.6, 2.0] }, look: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'head' }, follow: 0.4 },
      { dur: 5.0, name: 'stop! stop!', lens: 'cooke', mm: 85, fstop: 2.8, handheld: 0.4,
        from: { actor: 'ramdin', offset: [4.5, -1.2, 1.7] }, look: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.4 },
      { dur: 8.1, name: 'waiting in the rain', lens: 'anamorphic', mm: 28, fstop: 5.6,
        from: { at: [62.2, 172.2, 2.0] }, to: { at: [63.0, 171.2, 5.8] }, look: { at: [55.8, 179.6, 0.8] }, focus: { at: [55.8, 179.6, 0.8] }, fadeOut: 2.5 },
    ],
  },

  // भाग 2b: days later. The man drives up to the farmhouse and thanks Ramdin with a reward.
  'aaina-2b': {
    title: 'आईना 2: इनाम', town: 'hide',
    tod: [9.2, 9.35], todSpan: 30, weather: 'clear', palette: 'golden', grade: 'morning', rays: 1, bloom: 0.1,
    marks: { work: [63.0, 157.5], inside: [64.15, 161.55], porch: [64.0, 156.9], meet: [62.5, 157.2], carDoor: [57.4, 162.2] },
    props: [{ id: 'car', glb: 'models/props/car.glb', path: [[0, 53.9, 170.6], [1.4, 55.4, 166.3], [2.9, 56.3, 162.2]], brake: true, dust: 0.3 }],
    actors: [
      { ...RAMDIN, start: 'inside', yaw: -Math.PI / 2, timeline: [
        { do: 'idle', dur: 3.6, face: 'calm' },
        { do: 'walk', to: 'porch', speed: 0.9, faceYaw: 3.0, face: 'calm' },
        { do: 'look', at: 'seth', dur: 4.0, face: 'worried' },
        { do: 'look', at: 'seth', dur: 5.2, face: 'content' },
        { do: 'look', at: 'seth', dur: 3.5, face: 'speak' },
        { do: 'look', at: 'seth', dur: 12, face: 'worried' },
      ] },
      { id: 'seth', arch: 'vikram', start: 'carDoor', yaw: 0.2, timeline: [
        { do: 'hide', dur: 3.6 },
        { do: 'walk', to: 'meet', speed: 0.85 },
        { do: 'talk', at: 'ramdin', dur: 8.5 },
        { do: 'look', at: 'ramdin', dur: 20 },
      ] },
    ],
    shots: [
      { dur: 4.0, name: 'a car at the farm', lens: 'anamorphic', mm: 32, fstop: 4,
        from: { at: [60.8, 167.0, 2.1] }, look: { at: [55.4, 166.0, 1.0] }, lookTo: { at: [56.3, 162.4, 1.0] }, focus: { at: [56.3, 163.0, 1.0] } },
      { dur: 4.0, name: 'out the door', lens: 'cooke', mm: 35, fstop: 2.8, handheld: 0.2,
        from: { at: [62.4, 153.9, 1.7] }, to: { at: [62.7, 154.3, 1.7] }, look: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'head' }, follow: 0.35 },
      { dur: 4.0, name: 'he comes on foot', lens: 'cooke', mm: 50, fstop: 2.8,
        from: { actor: 'seth', offset: [3.0, 1.6, 1.5] }, look: { actor: 'seth', bone: 'chest' }, focus: { actor: 'seth', bone: 'head' }, follow: 0.5 },
      { dur: 8.6, name: 'gratitude', lens: 'cooke', mm: 50, fstop: 2.0, focusSnap: true,
        from: { actor: 'ramdin', offset: [-1.2, 0.6, 1.65] }, look: { actor: 'seth', bone: 'face' }, focus: { actor: 'seth', bone: 'face' }, follow: 0.4 },
      { dur: 8.9, name: 'he hesitates', lens: 'cooke', mm: 65, fstop: 2.0, focusSnap: true,
        from: { actor: 'ramdin', offset: [1.7, -0.5, 1.6] }, to: { actor: 'ramdin', offset: [1.35, -0.4, 1.6] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.3, fadeOut: 1.8 },
    ],
  },

  // भाग 3: years of money. Ramdin in a white kurta outside his pakka house, his dark car at the
  // door, shouting at a worker while townsfolk step out of his way.
  'aaina-3': {
    title: 'आईना 3: दौलत', town: 'hide',
    tod: [12.2, 12.3], todSpan: 35, weather: 'clear', palette: 'golden', grade: 'kodak2383', rays: 1, bloom: 0.09,
    marks: { work: [77.5, 99.5], door: [79.4, 101.0], yard: [77.8, 99.6], worker: [76.2, 98.7], lane: [70.0, 99.2], laneE: [78.6, 96.8], aside: [73.4, 97.2] },
    props: [{ id: 'car', glb: 'models/props/car_dark.glb', at: [81.6, 98.9], yaw: 0.05 }],
    actors: [
      { ...RAMDIN_RICH, start: 'door', yaw: -1.7, timeline: [
        { do: 'idle', dur: 1.5, face: 'scorn' },
        { do: 'walk', to: 'yard', speed: 0.8, faceYaw: -2.63, face: 'scorn' },
        { do: 'look', at: 'worker', dur: 7.5, face: 'scorn' },
        { do: 'look', at: 'worker', dur: 4.0, face: 'angry' },
        { do: 'look', at: 'worker', dur: 4.0, face: 'scorn' },
        { do: 'look', at: 'aunty', dur: 2.5, face: 'angry' },
        { do: 'look', at: 'worker', dur: 20, face: 'scorn' },
      ] },
      { id: 'worker', arch: 'tailor_masterji', start: 'worker', yaw: 0.6, timeline: [{ do: 'look', at: 'ramdin', dur: 40 }] },
      { id: 'aunty', arch: 'sabziwali_aunty', start: 'lane', yaw: 0, timeline: [
        { do: 'idle', dur: 18.5 },
        { do: 'walk', to: 'aside', speed: 0.9 },
        { do: 'look', at: 'ramdin', dur: 40 },
      ] },
      { id: 'postman', arch: 'sharmaji_postman', start: 'laneE', yaw: 2.6, timeline: [{ do: 'look', at: 'ramdin', dur: 40 }] },
    ],
    shots: [
      { dur: 6.5, name: 'the pakka house', lens: 'anamorphic', mm: 24, fstop: 5.6,
        from: { at: [73.0, 93.6, 1.6] }, to: { at: [73.6, 94.2, 3.6] }, look: { at: [79.0, 103.0, 3.0] }, lookTo: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'head' } },
      { dur: 5.7, name: 'low angle', lens: 'cooke', mm: 24, fstop: 4,
        from: { actor: 'ramdin', offset: [1.8, -0.6, 0.35] }, look: { actor: 'ramdin', bone: 'head', offset: [0, 0, 0.2] }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.4 },
      { dur: 4.0, name: 'shouting', lens: 'cooke', mm: 40, fstop: 2.8, handheld: 0.35,
        from: { actor: 'ramdin', offset: [2.0, -1.2, 1.55] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.35 },
      { dur: 4.0, name: 'the worker', lens: 'cooke', mm: 65, fstop: 2.0, focusSnap: true,
        from: { actor: 'worker', offset: [1.8, -0.4, 1.5] }, look: { actor: 'worker', bone: 'face' }, focus: { actor: 'worker', bone: 'face' } },
      { dur: 4.8, name: 'make way', lens: 'cooke', mm: 35, fstop: 4,
        from: { actor: 'ramdin', offset: [-1.4, 0.7, 1.7] }, look: { actor: 'aunty', bone: 'chest' }, focus: { actor: 'aunty', bone: 'head' }, follow: 0.4 },
      { dur: 4.0, name: 'the postman', lens: 'cooke', mm: 65, fstop: 2.0, focusSnap: true,
        from: { actor: 'postman', offset: [1.8, 0.6, 1.5] }, look: { actor: 'postman', bone: 'face' }, focus: { actor: 'postman', bone: 'face' } },
      { dur: 6.0, name: 'he has forgotten', lens: 'cooke', mm: 50, fstop: 2.8,
        from: { actor: 'ramdin', offset: [2.6, -1.6, 1.5] }, to: { actor: 'ramdin', offset: [4.6, -2.8, 2.2] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' }, fadeOut: 2.0 },
    ],
  },

  // भाग 4-5: years later. An old man parks in Ramdin's spot. Ramdin storms out and shouts; the old
  // man looks at him, recognises him, smiles, and asks if he is the man who saved him. Silence.
  'aaina-4': {
    title: 'आईना 4-5: आईना', town: 'hide',
    tod: [13.6, 13.75], todSpan: 67, weather: 'clear', palette: 'golden', grade: 'kodak2383', rays: 1, bloom: 0.1,
    marks: { work: [77.0, 99.6], door: [79.4, 101.0], porch: [79.3, 100.6], face: [78.3, 99.4], oldDoor: [76.8, 100.3], lane: [70.0, 99.2], aside: [72.6, 97.4], laneE: [79.8, 96.6], ground: [77.9, 99.3, 0.0] },
    props: [{ id: 'car', glb: 'models/props/car.glb', path: [[4.2, 62.4, 101.6], [5.6, 65.4, 100.5], [7.0, 68.6, 100.3], [8.4, 72.0, 99.3], [10.0, 75.6, 98.9]], brake: true, dust: 0.25 }],
    actors: [
      { ...RAMDIN_RICH, start: 'porch', yaw: -1.65, timeline: [
        { do: 'look', at: [74.0, 97.0, 0.9], dur: 10.5, face: 'calm' },
        { do: 'look', at: 'oldman', dur: 2.6, face: 'scorn' },
        { do: 'walk', to: 'face', speed: 1.3, faceYaw: 2.57, face: 'angry' },
        { do: 'look', at: 'oldman', dur: 14.2, face: 'angry' },
        { do: 'look', at: 'oldman', dur: 4.0, face: 'scorn' },
        { do: 'look', at: 'oldman', dur: 7.8, face: 'worried' },
        { do: 'look', at: 'oldman', dur: 1.0, face: 'speak' },
        { do: 'look', at: 'ground', dur: 40, face: 'ashamed' },
      ] },
      { id: 'oldman', arch: 'raghav_kaka', start: 'oldDoor', yaw: 0.9, timeline: [
        { do: 'hide', dur: 11.0 },
        { do: 'look', at: 'ramdin', dur: 21.3 },
        { do: 'talk', at: 'ramdin', dur: 9.2 },
        { do: 'look', at: 'ramdin', dur: 40 },
      ] },
      { id: 'aunty', arch: 'sabziwali_aunty', start: 'lane', yaw: 0, timeline: [
        { do: 'idle', dur: 14.0 },
        { do: 'walk', to: 'aside', speed: 0.9 },
        { do: 'look', at: 'ramdin', dur: 60 },
      ] },
      { id: 'girl', arch: 'kiran_flowers', start: 'laneE', yaw: 2.4, timeline: [
        { do: 'idle', dur: 16.0 },
        { do: 'look', at: 'ramdin', dur: 60 },
      ] },
    ],
    shots: [
      { dur: 5.8, name: 'noon, the ledger', lens: 'cooke', mm: 50, fstop: 2.8,
        from: { actor: 'ramdin', offset: [2.3, 0.9, 1.5] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.4 },
      { dur: 5.2, name: 'a car stops', lens: 'anamorphic', mm: 28, fstop: 4,
        from: { at: [80.2, 95.4, 1.4] }, look: { at: [68.0, 100.3, 1.0] }, lookTo: { at: [75.6, 99.0, 1.0] }, focus: { at: [74.0, 99.2, 1.0] } },
      { dur: 2.6, name: 'an old man', lens: 'cooke', mm: 65, fstop: 2.8, focusSnap: true,
        from: { actor: 'oldman', offset: [2.4, -1.4, 1.5] }, look: { actor: 'oldman', bone: 'face' }, focus: { actor: 'oldman', bone: 'face' } },
      { dur: 4.9, name: 'he storms out', lens: 'cooke', mm: 35, fstop: 2.8, handheld: 0.5,
        from: { actor: 'ramdin', offset: [-0.9, -1.6, 1.5] }, look: { actor: 'ramdin', bone: 'chest' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.3 },
      { dur: 6.5, name: 'the shouting', lens: 'cooke', mm: 50, fstop: 2.0, focusSnap: true, handheld: 0.35,
        from: { actor: 'oldman', offset: [-1.1, 0.55, 1.55] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' }, follow: 0.35 },
      { dur: 4.8, name: 'onlookers', lens: 'cooke', mm: 85, fstop: 2.8,
        from: { actor: 'aunty', offset: [2.2, 0.9, 1.5] }, look: { actor: 'aunty', bone: 'face' }, focus: { actor: 'aunty', bone: 'face' } },
      { dur: 2.4, name: 'no anger', lens: 'cooke', mm: 85, fstop: 2.0, focusSnap: true,
        from: { actor: 'oldman', offset: [2.4, -1.2, 1.5] }, look: { actor: 'oldman', bone: 'face' }, focus: { actor: 'oldman', bone: 'face' } },
      { dur: 9.6, name: 'recognition', lens: 'cooke', mm: 85, fstop: 2.0, focusSnap: true,
        from: { actor: 'ramdin', offset: [-1.0, -0.5, 1.6] }, look: { actor: 'oldman', bone: 'face' }, focus: { actor: 'oldman', bone: 'face' }, follow: 0.3 },
      { dur: 9.2, name: 'the mirror', lens: 'cooke', mm: 85, fstop: 2.0, focusSnap: true,
        from: { actor: 'ramdin', offset: [0.95, -1.15, 1.62] }, to: { actor: 'ramdin', offset: [0.75, -0.85, 1.6] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' } },
      { dur: 8.0, name: 'head bowed', lens: 'cooke', mm: 65, fstop: 2.0, focusSnap: true,
        from: { actor: 'ramdin', offset: [1.6, 1.6, 1.3] }, look: { actor: 'ramdin', bone: 'face' }, focus: { actor: 'ramdin', bone: 'face' } },
      { dur: 8.0, name: 'silence', lens: 'anamorphic', mm: 32, fstop: 4,
        from: { at: [77.8, 94.6, 1.7] }, to: { at: [77.6, 93.6, 4.0] }, look: { at: [77.3, 99.7, 1.2] }, focus: { at: [77.3, 99.7, 1.2] }, fadeOut: 3.5 },
    ],
  },
};
