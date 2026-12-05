// Dynamic cast & wildlife population for Kesarganj Roam.
// Plain script module (no import/export or closing script tags) bundled by pack.py and lookdev_server.py.
function createCastPopulation(scene, index, world, helpers = {}) {
  const HUMAN_PALETTE = [
    0xd4a259, // ochre
    0x466a78, // indigo
    0xeadbc0, // ivory
    0xd66d52, // terracotta
    0xe89b38, // saffron
    0x7c986a, // sage
    0x2f7b80, // teal
    0xb86658, // rose clay
    0x5d7a8c, // slate blue
  ];

  const DEFAULT_HEIGHTS = {
    human: 1.68,
    cow: 1.38,
    dog: 0.56,
    cat: 0.30,
    goat: 0.76,
    squirrel: 0.24,
    peacock: 0.92,
    bird_fly: 0.42,
    bird_perch: 0.22,
  };

  const state = {
    ready: false,
    humanCount: 0,
    animalSpecies: [],
    speciesCounts: {},
    loadedModels: [],
    loadedModelCount: 0,
    mixerCount: 0,
    errors: [],
  };

  if (typeof window !== 'undefined') {
    window.__kesarganjCast = {
      getState() {
        return {
          ready: state.ready,
          humanCount: state.humanCount,
          animalSpecies: [...state.animalSpecies],
          speciesCounts: { ...state.speciesCounts },
          loadedModels: [...state.loadedModels],
          loadedModelCount: state.loadedModelCount,
          mixerCount: state.mixerCount,
          errors: [...state.errors],
        };
      },
    };
  }

  if (typeof THREE === 'undefined' || !scene || typeof window === 'undefined' || typeof fetch !== 'function') {
    return { update() {} };
  }

  const WALK_SURFACE_NAMES = new Set([
    'ground', 'bank', 'road', 'gravel',
    'Town turnoff ramp', 'Aarav ghat approach', 'Ghat shore path',
    'Station bridge walkway', 'Storybook curved ghat, physical tread mesh',
    'Stone switchback to the other bank temple', 'Chamfered temple embankment',
    'Grounded temple retaining wall', 'East bank jungle path',
    'stone', 'wood', 'terracotta', 'ochre', 'ivory',
  ]);
  const TERRAIN_SURFACE_NAMES = new Set([
    'ground', 'bank', 'road', 'gravel',
    'Town turnoff ramp', 'Aarav ghat approach', 'Ghat shore path',
    'Station bridge walkway', 'East bank jungle path',
  ]);
  const GHAT_SURFACE_NAMES = new Set([
    'Storybook curved ghat, physical tread mesh',
    'Stone switchback to the other bank temple',
    'Chamfered temple embankment',
    'Grounded temple retaining wall',
    'Aarav ghat approach',
    'Ghat shore path',
    'ground',
    'stone',
  ]);
  const PERCH_SURFACE_NAMES = new Set([
    'stone', 'terracotta', 'turquoise', 'cream', 'ochre', 'wood',
    'terracotta_roof', 'moss_roof', 'slate_roof', 'roof', 'indigo', 'brick',
    'Grounded temple retaining wall',
  ]);

  const walkMeshes = [];
  const terrainMeshes = [];
  const ghatMeshes = [];
  const perchMeshes = [];

  function classifySceneMeshes() {
    if (!index || !Array.isArray(index.objects)) return;
    const pool = scene.children.filter((c) => c && c.isMesh && c.geometry && c.geometry.attributes && c.geometry.attributes.position);
    const used = new Set();
    for (const m of index.objects) {
      const match = pool.find((o) => {
        if (used.has(o)) return false;
        const vc = o.geometry.attributes.position.count;
        const ic = o.geometry.index ? o.geometry.index.count : 0;
        return vc === m.vc && ic === m.ic;
      });
      if (!match) continue;
      used.add(match);
      if (WALK_SURFACE_NAMES.has(m.name)) walkMeshes.push(match);
      if (TERRAIN_SURFACE_NAMES.has(m.name)) terrainMeshes.push(match);
      if (GHAT_SURFACE_NAMES.has(m.name)) ghatMeshes.push(match);
      if (PERCH_SURFACE_NAMES.has(m.name)) perchMeshes.push(match);
    }
  }
  classifySceneMeshes();

  const raycaster = new THREE.Raycaster();
  const rayOrigin = new THREE.Vector3();
  const rayDown = new THREE.Vector3(0, 0, -1);
  const waterline = Number.isFinite(world?.waterline) ? world.waterline : 0.18;

  function nearestRouteZ(x, y) {
    let bestZ = 1.6;
    let bestD = Infinity;
    for (const r of world?.routes || []) {
      for (const p of r.points || []) {
        const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
        if (d < bestD) {
          bestD = d;
          bestZ = p[2];
        }
      }
    }
    return bestZ;
  }

  function sampleSurfaceZ(meshes, x, y, maxZ = 22, minZ = waterline + 0.08, minNormalZ = 0.42) {
    if (meshes.length) {
      rayOrigin.set(x, y, maxZ);
      raycaster.set(rayOrigin, rayDown);
      raycaster.far = Math.max(2, maxZ - Math.min(-2, minZ - 2));
      const hits = raycaster.intersectObjects(meshes, false);
      for (const hit of hits) {
        if (hit.point.z < minZ) continue;
        if (hit.face && hit.face.normal && hit.face.normal.z < minNormalZ) continue;
        return hit.point.z;
      }
    }
    return nearestRouteZ(x, y);
  }

  function cameraExclusions() {
    const pts = [
      [52, 174],
      [59, 116],
      [67, 59],
      [116, 66],
      [48, 198],
      [46.54, 155.96],
    ];
    for (const room of world?.interiors || index?.interiors || []) {
      if (Array.isArray(room.camera) && room.camera.length >= 2) {
        pts.push([room.camera[0], room.camera[1]]);
      }
    }
    return pts;
  }
  const camPoints = cameraExclusions();

  function isClearOfCamera(x, y, minDist = 2.4) {
    const r2 = minDist * minDist;
    for (const [cx, cy] of camPoints) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy < r2) return false;
    }
    return true;
  }

  function applyDefaultWatercolor(root, tintHex) {
    const tintCol = tintHex != null ? new THREE.Color(tintHex) : null;
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if ('roughness' in m) m.roughness = Math.max(0.90, m.roughness ?? 0.92);
        if ('metalness' in m) m.metalness = 0.0;
        if ('envMapIntensity' in m) m.envMapIntensity = 0.25;
        if (tintCol && m.color) {
          const nm = (m.name || '').toLowerCase();
          const isSkinOrEye = nm.includes('skin') || nm.includes('eye') || nm.includes('hair') || nm.includes('teeth');
          if (!isSkinOrEye) {
            m.color.lerp(tintCol, m.map ? 0.34 : 0.48);
          }
        }
        m.needsUpdate = true;
      }
    });
  }

  function prepareInstanceMaterials(root, tintHex, castShadow, noNormalInk) {
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.frustumCulled = false;
      obj.castShadow = castShadow;
      obj.receiveShadow = true;
      if (noNormalInk) obj.userData.noNormalInk = true;
      if (obj.material) {
        obj.material = Array.isArray(obj.material)
          ? obj.material.map((m) => m.clone())
          : obj.material.clone();
      }
    });
    if (typeof helpers.applyCastWatercolor === 'function') {
      helpers.applyCastWatercolor(root, tintHex);
    } else {
      applyDefaultWatercolor(root, tintHex);
    }
  }

  function findClip(clips, preferred = [], fallbackWords = []) {
    if (!Array.isArray(clips) || !clips.length) return null;
    const lower = clips.map((c) => ({ clip: c, name: (c.name || '').toLowerCase() }));
    for (const pref of preferred) {
      if (!pref) continue;
      const p = String(pref).toLowerCase();
      const exact = lower.find((e) => e.name === p);
      if (exact) return exact.clip;
    }
    for (const pref of preferred) {
      if (!pref) continue;
      const p = String(pref).toLowerCase();
      const sub = lower.find((e) => e.name.includes(p));
      if (sub) return sub.clip;
    }
    for (const kw of fallbackWords) {
      const sub = lower.find((e) => e.name.includes(kw));
      if (sub) return sub.clip;
    }
    return clips[0];
  }

  function buildRouteArc(points) {
    const arc = [0];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      arc.push(arc[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    }
    return arc;
  }

  function sampleRouteArc(points, arc, dist) {
    let i = 1;
    while (i < arc.length - 1 && arc[i] < dist) i++;
    const a = points[i - 1];
    const b = points[i];
    const span = Math.max(1e-6, arc[i] - arc[i - 1]);
    const f = Math.max(0, Math.min(1, (dist - arc[i - 1]) / span));
    return {
      x: a[0] + (b[0] - a[0]) * f,
      y: a[1] + (b[1] - a[1]) * f,
      z: a[2] + (b[2] - a[2]) * f,
      yaw: Math.atan2(b[1] - a[1], b[0] - a[0]),
    };
  }

  function findRoute(a, b) {
    for (const r of world?.routes || []) {
      if (r.kind !== 'walk' || !r.points || r.points.length < 2) continue;
      if (r.a === a && r.b === b) return r.points;
      if (r.a === b && r.b === a) return [...r.points].reverse();
    }
    return null;
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  const LOD_MAX_DIST = 45.0;
  const LOD_MAX_DIST_SQ = LOD_MAX_DIST * LOD_MAX_DIST;
  const LOD_FULL_COUNT = 4;
  const LOD_MID_INTERVAL = 0.09;
  const lodProjMatrix = new THREE.Matrix4();
  const lodFrustum = typeof THREE.Frustum === 'function' ? new THREE.Frustum() : null;
  const lodSphere = new THREE.Sphere(new THREE.Vector3(), 1.15);

  const walkers = [];
  const animActors = [];
  const flyers = [];
  const wanderers = [];
  let loadedReady = false;
  let needsInitialTick = true;

  function createRiggedActor(archetype, options = {}) {
    const {
      targetHeightM,
      instanceScale = 1.0,
      tintHex = null,
      clipPrefs = [],
      clipFallbacks = ['idle'],
      phase = 0,
      timeScale = 1.0,
      castShadow = true,
      noNormalInk = false,
      groundZ = null,
      isFilmActor = false,
      isHuman = false,
    } = options;

    const cloneFn = typeof window.KesarganjCloneSkinned === 'function'
      ? window.KesarganjCloneSkinned
      : (obj) => obj.clone(true);

    const isStylized = Boolean(archetype.meta?.stylizedCast);
    const cloned = cloneFn(archetype.gltf.scene);
    prepareInstanceMaterials(cloned, isStylized ? null : tintHex, castShadow, noNormalInk);

    const holder = new THREE.Group();
    const yawPivot = new THREE.Group();
    const upPivot = new THREE.Group();
    holder.add(yawPivot);
    yawPivot.add(upPivot);
    upPivot.add(cloned);

    const upAxis = (archetype.meta?.upAxis || 'Y').toUpperCase();
    const yawOffset = Number.isFinite(archetype.meta?.yawOffset) ? archetype.meta.yawOffset : 0;
    if (upAxis !== 'Z') {
      upPivot.rotation.x = Math.PI / 2;
      yawPivot.rotation.z = Math.PI / 2 + yawOffset;
    } else {
      yawPivot.rotation.z = yawOffset;
    }

    const clips = archetype.gltf.animations || [];
    const clip = findClip(clips, clipPrefs, clipFallbacks);
    let mixer = null;
    if (clip) {
      mixer = new THREE.AnimationMixer(cloned);
      const action = mixer.clipAction(clip);
      action.play();
      action.timeScale = timeScale;
      if (clip.duration > 0.05) {
        mixer.update((phase % 1) * clip.duration);
      } else {
        mixer.update(0.02);
      }
      state.mixerCount++;
    }

    const entryMeshes = [];
    cloned.traverse((o) => {
      if (o.isMesh) entryMeshes.push(o);
      if (o.isSkinnedMesh && o.skeleton) {
        o.updateMatrixWorld(true);
        o.skeleton.update();
      }
    });
    holder.updateMatrixWorld(true);
    holder.userData.isCastActor = true;
    if (isFilmActor) holder.userData.isFilmActor = true;

    let normScale = 1.0;
    const box = new THREE.Box3().setFromObject(yawPivot);
    if (!box.isEmpty()) {
      const rawH = box.max.z - box.min.z;
      const desiredH = targetHeightM || archetype.meta?.heightM || 1.68;
      if (Number.isFinite(rawH) && rawH > 0.01 && rawH < 500) {
        normScale = (desiredH / rawH) * instanceScale;
      } else {
        normScale = instanceScale;
      }
    }
    yawPivot.scale.setScalar(normScale);
    holder.updateMatrixWorld(true);

    const box2 = new THREE.Box3().setFromObject(yawPivot);
    if (!box2.isEmpty() && Number.isFinite(box2.min.z)) {
      yawPivot.position.z -= box2.min.z;
      const cx = (box2.min.x + box2.max.x) * 0.5;
      const cy = (box2.min.y + box2.max.y) * 0.5;
      if (Math.hypot(cx, cy) > 0.20) {
        yawPivot.position.x -= cx;
        yawPivot.position.y -= cy;
      }
    }

    if (groundZ !== null) {
      holder.position.z = groundZ;
    }

    scene.add(holder);
    helpers.enhanceCastRoot?.(holder, {
      tintHex: isStylized ? null : tintHex,
      roleSeed: animActors.length,
      accents: !isStylized,
      preservePBR: isStylized,
      faceRig: !isStylized,
    });
    const entry = {
      holder,
      yawPivot,
      mixer,
      hasClip: Boolean(clip),
      phase,
      pendingDt: 0,
      baseZ: groundZ ?? 0,
      isFilmActor: Boolean(isFilmActor),
      isHuman: Boolean(isHuman || archetype?.meta?.__human),
      isStylized: Boolean(isStylized),
      baseCastShadow: Boolean(castShadow),
      meshes: entryMeshes,
      lodRank: 0,
    };
    animActors.push(entry);
    return entry;
  }

  function spawnHumans(humanPool) {
    if (!humanPool.length) return;
    // Camera-direction independent actor for reproducible in-world farm story shots.
    const farmerArch=humanPool.find(a=>(a.meta?.id??a.id)==='farmer')||humanPool[0];
    const filmFarmer=createRiggedActor(farmerArch,{
      targetHeightM:farmerArch.meta?.heightM||DEFAULT_HEIGHTS.human,
      instanceScale:1, tintHex:0xb88d51, clipPrefs:[farmerArch.meta?.walkClip],
      clipFallbacks:['walk','idle'],castShadow:true,groundZ:5.5,isFilmActor:true,isHuman:true,
    });
    filmFarmer.holder.visible=false;
    const hoe=new THREE.Group();hoe.visible=false;
    const handle=new THREE.Mesh(new THREE.CylinderGeometry(.035,.043,1.32,7),new THREE.MeshStandardMaterial({color:0x855c35,roughness:1}));
    handle.rotation.x=Math.PI/2;hoe.add(handle);
    const blade=new THREE.Mesh(new THREE.BoxGeometry(.56,.08,.16),new THREE.MeshStandardMaterial({color:0x646d69,roughness:.88}));
    blade.position.z=-.64;hoe.add(blade);
    hoe.position.set(.35,-.20,.84);filmFarmer.holder.add(hoe);
    window.__kesarganjFilmActor={
      move(x,y,z,yaw){filmFarmer.holder.visible=true;filmFarmer.holder.position.set(x,y,z);filmFarmer.holder.rotation.z=yaw;},
      work(t){hoe.visible=true;hoe.rotation.y=.35+Math.sin(t*12)*.48;filmFarmer.yawPivot.rotation.x=.12+Math.sin(t*12)*.12;},
      hide(){filmFarmer.holder.visible=false;hoe.visible=false;filmFarmer.yawPivot.rotation.x=0;},
      walk(){hoe.visible=false;filmFarmer.yawPivot.rotation.x=0;},
    };
    // Film director builds its own scripted actors from the same archetypes and look pipeline.
    if (typeof window !== 'undefined') {
      window.__kesarganjActorKit = {
        humanPool,
        createRiggedActor: (arch, opts = {}) => createRiggedActor(arch, { ...opts, isFilmActor: true, isHuman: true }),
      };
    }
    const stylizedTown = humanPool.filter((a) => {
      const id = a.meta?.id ?? a.id;
      return Boolean(a.meta?.stylizedCast) && !a.meta?.filmOnly && !['kabir', 'rhea', 'vikram', 'aarav'].includes(id);
    });
    const streetPool = stylizedTown.length
      ? stylizedTown
      : humanPool.filter((a) => (a.meta?.id ?? a.id) !== 'river_man');
    const mainPool = streetPool.length ? streetPool : humanPool;
    let hIdx = 0;
    const nextArch = () => mainPool[(hIdx++) % mainPool.length];
    const byId = (id) => humanPool.find((a) => (a.meta?.id ?? a.id) === id) || nextArch();
    const nextTint = (k) => HUMAN_PALETTE[k % HUMAN_PALETTE.length];

    // 1. 11 Walking Villagers patrolling real world.routes segments
    const walkSpecs = [
      { a: 'entry', b: 'rhea', lo: 0.24, hi: 0.92, t0: 0.36, dir: 1, speed: 1.05 },
      { a: 'rhea', b: 'tower', lo: 0.12, hi: 0.90, t0: 0.52, dir: -1, speed: 0.98 },
      { a: 'tower', b: 'houses', lo: 0.12, hi: 0.88, t0: 0.44, dir: 1, speed: 1.12 },
      { a: 'houses', b: 'lane', lo: 0.20, hi: 0.88, t0: 0.35, dir: 1, speed: 1.00 },
      { a: 'lane', b: 'tea', lo: 0.10, hi: 0.90, t0: 0.62, dir: -1, speed: 1.08 },
      { a: 'tea', b: 'aarav', lo: 0.14, hi: 0.88, t0: 0.46, dir: 1, speed: 1.04 },
      { a: 'aarav', b: 'ghat', lo: 0.14, hi: 0.86, t0: 0.58, dir: -1, speed: 0.96 },
      { a: 'houses', b: 'vikram', lo: 0.14, hi: 0.88, t0: 0.48, dir: 1, speed: 1.02 },
      { a: 'ghat', b: 'edge', lo: 0.14, hi: 0.88, t0: 0.40, dir: 1, speed: 1.14 },
      { a: 'landing', b: 'temple', lo: 0.20, hi: 0.88, t0: 0.45, dir: 1, speed: 0.82 },
      { a: 'underpass', b: 'station', lo: 0.15, hi: 0.88, t0: 0.52, dir: -1, speed: 1.10 },
    ];

    walkSpecs.forEach((spec, i) => {
      const pts = findRoute(spec.a, spec.b);
      if (!pts) return;
      const arc = buildRouteArc(pts);
      const total = arc[arc.length - 1];
      if (total < 1.5) return;
      const arch = nextArch();
      const s = 0.92 + ((i * 37) % 15) * 0.01;
      const startDist = total * spec.t0;
      const pose = sampleRouteArc(pts, arc, startDist);
      const actor = createRiggedActor(arch, {
        targetHeightM: arch.meta?.heightM || DEFAULT_HEIGHTS.human,
        instanceScale: s,
        tintHex: nextTint(i),
        clipPrefs: [arch.meta?.walkClip],
        clipFallbacks: ['walk', 'run', 'jog', 'idle'],
        phase: (i * 0.19) % 1,
        timeScale: spec.speed / 1.15,
        castShadow: true,
        noNormalInk: true,
        groundZ: pose.z,
        isHuman: true,
      });
      actor.holder.position.set(pose.x, pose.y, pose.z);
      actor.holder.rotation.z = spec.dir > 0 ? pose.yaw : pose.yaw + Math.PI;
      walkers.push({
        actor,
        points: pts,
        arc,
        minDist: total * spec.lo,
        maxDist: total * spec.hi,
        dist: startDist,
        dir: spec.dir,
        speed: spec.speed,
        yaw: actor.holder.rotation.z,
      });
      state.humanCount++;
    });

    // 2. 15 Idle / Conversing / Porch / Ghat / Temple NPCs (total >= 26 humans)
    const tileInt = (world?.interiors || index?.interiors || []).find((r) => r.id === 'tile-cottage');
    const tileSpot = tileInt
      ? [tileInt.center[0] + 0.35, tileInt.center[1] + 0.53, tileInt.floorZ]
      : [46.35, 165.53, 5.7362];
    const ghatRoute = findRoute('ghat', 'dock');
    const ghatArc = ghatRoute ? buildRouteArc(ghatRoute) : null;
    const ghatSpotA = ghatRoute && ghatArc ? sampleRouteArc(ghatRoute, ghatArc, ghatArc[ghatArc.length - 1] * 0.38) : { x: 69.8, y: 56.55, z: 0.96 };
    const ghatSpotB = ghatRoute && ghatArc ? sampleRouteArc(ghatRoute, ghatArc, ghatArc[ghatArc.length - 1] * 0.48) : { x: 70.7, y: 55.76, z: 0.78 };
    const templeRoute = findRoute('landing', 'temple');
    const templeTop = templeRoute ? templeRoute[templeRoute.length - 1] : [127.55, 70.0, 7.76];

    const stationSpecs = [
      // Turnoff cottage lane conversation pair (Rhea & Kiran)
      { x: 51.3, y: 165.4, face: [52.6, 164.6], emote: 'talk', meshes: terrainMeshes, maxZ: 10, archId: 'kiran_flowers' },
      { x: 52.6, y: 164.6, face: [51.3, 165.4], emote: 'talk', meshes: terrainMeshes, maxZ: 10, archId: 'rhea' },
      // Blue balcony outside stoop (elder Raghav Kaka)
      { x: 52.4, y: 157.1, face: [54.2, 156.5], emote: 'idle', meshes: terrainMeshes, maxZ: 10, archId: 'raghav_kaka' },
      // Inside Terracotta Haveli (Savitri Dadi)
      { x: tileSpot[0], y: tileSpot[1], z: tileSpot[2], face: [47.92, 166.12], emote: 'idle', isInterior: true, archId: 'savitri_dadi' },
      // Kabir's tapri tea stall (Kabir behind counter + Munna & Sharmaji)
      { x: 72.0, y: 92.25, face: [72.0, 95.8], emote: 'talk', meshes: terrainMeshes, maxZ: 4.5, archId: 'kabir' },
      { x: 71.1, y: 95.6, face: [72.6, 95.4], emote: 'idle', meshes: terrainMeshes, maxZ: 6.5, archId: 'munna_tapri' },
      { x: 72.8, y: 95.6, face: [71.1, 95.6], emote: 'talk', meshes: terrainMeshes, maxZ: 6.5, archId: 'sharmaji_postman' },
      // Bazaar shops & chowk open lane (Sabziwali Aunty & Tailor Masterji)
      { x: 57.2, y: 119.2, face: [58.1, 118.8], emote: 'talk', meshes: terrainMeshes, maxZ: 10, archId: 'sabziwali_aunty' },
      { x: 58.1, y: 118.8, face: [57.2, 119.2], emote: 'idle', meshes: terrainMeshes, maxZ: 10, archId: 'tailor_masterji' },
      // Below Vikram's balcony & chowk alley (Vikram)
      { x: 76.8, y: 102.5, face: [74.5, 99.5], emote: 'talk', meshes: terrainMeshes, maxZ: 10, archId: 'vikram' },
      // River ghat steps (Lata with brass kalash & Aarav)
      { x: ghatSpotA.x, y: ghatSpotA.y, z: ghatSpotA.z, face: [74.5, 53.5], emote: 'idle', archId: 'lata_waterbearer' },
      { x: ghatSpotB.x, y: ghatSpotB.y, z: ghatSpotB.z, face: [ghatSpotA.x, ghatSpotA.y], emote: 'talk', archId: 'aarav' },
      // East bank jungle pond (Ghat Mallah)
      { x: 149.2, y: 107.6, face: [155.0, 108.8], emote: 'idle', meshes: terrainMeshes, maxZ: 10, archId: 'ghat_mallah' },
      // Temple terrace top & south open stone portico (Pujari Ji & Bhola)
      { x: templeTop[0], y: templeTop[1] - 0.65, z: templeTop[2], face: [125.0, 68.0], emote: 'talk', archId: 'mandir_pujari' },
      { x: 128.6, y: 66.0, face: [130.5, 67.2], emote: 'idle', meshes: ghatMeshes, maxZ: 10.2, archId: 'bhola_milkman' },
      // Watchtower garden shade & outer road (Pinky & Bhola)
      { x: 41.6, y: 128.2, face: [43.0, 129.0], emote: 'idle', meshes: terrainMeshes, maxZ: 10, archId: 'pinky_schoolgirl' },
      { x: 44.2, y: 130.6, face: [42.0, 128.5], emote: 'talk', meshes: terrainMeshes, maxZ: 10, archId: 'bhola_milkman' },
    ];

    stationSpecs.forEach((sp, idx) => {
      if (!sp.isInterior && !isClearOfCamera(sp.x, sp.y, 2.5)) return;
      const arch = sp.archId ? byId(sp.archId) : nextArch();
      const s = 0.91 + ((idx * 53) % 16) * 0.01;
      const gz = Number.isFinite(sp.z)
        ? sp.z
        : sampleSurfaceZ(sp.meshes || terrainMeshes, sp.x, sp.y, sp.maxZ || 18, waterline + 0.08);
      const clipMap = {
        talk: ['talk', 'wave', 'nod', 'interact', 'idle'],
        clap: ['clap', 'cheer', 'wave', 'talk', 'idle'],
        idle: ['idle', 'stand', 'breath'],
      };
      const actor = createRiggedActor(arch, {
        targetHeightM: arch.meta?.heightM || DEFAULT_HEIGHTS.human,
        instanceScale: s,
        tintHex: nextTint(idx + 3),
        clipPrefs: sp.emote === 'talk' ? ['Talk', arch.meta?.idleClip] : [arch.meta?.idleClip],
        clipFallbacks: clipMap[sp.emote] || ['idle'],
        phase: (idx * 0.27) % 1,
        timeScale: 0.90 + ((idx * 17) % 19) * 0.01,
        castShadow: true,
        noNormalInk: true,
        groundZ: gz,
        isHuman: true,
      });
      actor.holder.position.set(sp.x, sp.y, gz);
      const yaw = Math.atan2(sp.face[1] - sp.y, sp.face[0] - sp.x);
      actor.holder.rotation.z = yaw;
      state.humanCount++;
    });
  }

  function recordSpecies(speciesKey, countKey) {
    if (!state.animalSpecies.includes(speciesKey)) {
      state.animalSpecies.push(speciesKey);
    }
    state.speciesCounts[speciesKey] = (state.speciesCounts[speciesKey] || 0) + 1;
    if (countKey && countKey !== speciesKey) {
      state.speciesCounts[countKey] = (state.speciesCounts[countKey] || 0) + 1;
    }
  }

  function spawnAnimals(animalMap) {
    if (!animalMap || typeof animalMap !== 'object') return;

    // 1. Cows (3): grazing / resting along meadow verge near turnoff & roadside pasture
    if (animalMap.cow) {
      const arch = animalMap.cow;
      const cowSpots = [
        { x: 59.8, y: 168.4, yaw: 2.35, clip: ['eat', 'graze', 'idle'], radius: 0.9, speed: 0.24 },
        { x: 61.5, y: 166.1, yaw: 2.75, clip: ['idle', 'eat'], radius: 0.0, speed: 0.0 },
        { x: 41.4, y: 58.5, yaw: 0.65, clip: ['eat', 'idle'], radius: 1.1, speed: 0.22 },
      ];
      cowSpots.forEach((sp, i) => {
        if (!isClearOfCamera(sp.x, sp.y, 2.6)) return;
        const gz = sampleSurfaceZ(terrainMeshes, sp.x, sp.y, 20, waterline + 0.15);
        const actor = createRiggedActor(arch, {
          targetHeightM: arch.meta?.heightM || DEFAULT_HEIGHTS.cow,
          instanceScale: 0.96 + i * 0.04,
          clipPrefs: [arch.meta?.idleClip, arch.meta?.eatClip, arch.meta?.walkClip],
          clipFallbacks: sp.clip,
          phase: i * 0.31,
          timeScale: 0.88 + i * 0.06,
          castShadow: true,
          groundZ: gz,
        });
        actor.holder.position.set(sp.x, sp.y, gz);
        actor.holder.rotation.z = sp.yaw;
        if (sp.radius > 0.1) {
          wanderers.push({ actor, cx: sp.x, cy: sp.y, radius: sp.radius, speed: sp.speed, phase: i * 1.9, meshes: terrainMeshes, baseYaw: sp.yaw });
        }
        recordSpecies('cow');
      });
    }

    // 2. Dogs (3): village dogs trotting & waiting near cottages / tea stall
    if (animalMap.dog) {
      const arch = animalMap.dog;
      const dogSpots = [
        { x: 53.3, y: 155.8, yaw: 0.95, clip: ['idle', 'eat'], radius: 0.0, speed: 0.0 },
        { x: 70.3, y: 95.3, yaw: 0.25, clip: ['walk', 'trot', 'idle'], radius: 1.4, speed: 0.85 },
        { x: 56.2, y: 113.6, yaw: -1.15, clip: ['idle', 'eat'], radius: 0.0, speed: 0.0 },
      ];
      dogSpots.forEach((sp, i) => {
        if (!isClearOfCamera(sp.x, sp.y, 2.3)) return;
        const gz = sampleSurfaceZ(terrainMeshes, sp.x, sp.y, 12, waterline + 0.12);
        const actor = createRiggedActor(arch, {
          targetHeightM: arch.meta?.heightM || DEFAULT_HEIGHTS.dog,
          instanceScale: 0.95 + i * 0.05,
          clipPrefs: [sp.radius > 0 ? arch.meta?.walkClip : arch.meta?.idleClip, arch.meta?.idleClip],
          clipFallbacks: sp.clip,
          phase: i * 0.37,
          timeScale: sp.radius > 0 ? 1.05 : 0.95,
          castShadow: true,
          groundZ: gz,
        });
        actor.holder.position.set(sp.x, sp.y, gz);
        actor.holder.rotation.z = sp.yaw;
        if (sp.radius > 0.1) {
          wanderers.push({ actor, cx: sp.x, cy: sp.y, radius: sp.radius, speed: sp.speed, phase: i * 2.1, meshes: terrainMeshes, baseYaw: sp.yaw });
        }
        recordSpecies('dog');
      });
    }

    // 3. Cats (3): perched & stretching on cottage stoop / garden wall coping / ghat wall
    if (animalMap.cat) {
      const arch = animalMap.cat;
      const catSpots = [
        { x: 48.97, y: 160.14, yaw: 0.35, meshes: perchMeshes, maxZ: 10.5 },
        { x: 51.30, y: 155.74, yaw: 0.45, meshes: perchMeshes, maxZ: 10.5 },
        { x: 67.40, y: 61.20, yaw: -0.35, meshes: ghatMeshes, maxZ: 7.0 },
      ];
      catSpots.forEach((sp, i) => {
        if (!isClearOfCamera(sp.x, sp.y, 2.0)) return;
        const gz = sampleSurfaceZ(sp.meshes, sp.x, sp.y, sp.maxZ, waterline + 0.25);
        const actor = createRiggedActor(arch, {
          targetHeightM: arch.meta?.heightM || DEFAULT_HEIGHTS.cat,
          instanceScale: 0.96 + i * 0.04,
          clipPrefs: [arch.meta?.idleClip, 'Cat.001|IdleCat'],
          clipFallbacks: ['idle', 'cat', 'sit'],
          phase: i * 0.29,
          timeScale: 0.92 + i * 0.05,
          castShadow: true,
          groundZ: gz,
        });
        actor.holder.position.set(sp.x, sp.y, gz);
        actor.holder.rotation.z = sp.yaw;
        recordSpecies('cat');
      });
    }

    // 4. Goats (3): nibbling grass near hill embankment & lane houses
    if (animalMap.goat) {
      const arch = animalMap.goat;
      const goatSpots = [
        { x: 41.6, y: 170.2, yaw: -0.45, radius: 0.8, speed: 0.28 },
        { x: 38.6, y: 145.6, yaw: 0.20, radius: 0.0, speed: 0.0 },
        { x: 119.5, y: 72.5, yaw: -1.10, radius: 0.7, speed: 0.25 },
      ];
      goatSpots.forEach((sp, i) => {
        if (!isClearOfCamera(sp.x, sp.y, 2.4)) return;
        const gz = sampleSurfaceZ(terrainMeshes, sp.x, sp.y, 20, waterline + 0.15);
        const actor = createRiggedActor(arch, {
          targetHeightM: arch.meta?.heightM || DEFAULT_HEIGHTS.goat,
          instanceScale: 0.94 + i * 0.05,
          clipPrefs: [arch.meta?.idleClip, arch.meta?.eatClip, arch.meta?.walkClip],
          clipFallbacks: ['graze', 'eat', 'idle', 'walk'],
          phase: i * 0.41,
          timeScale: 0.94 + i * 0.05,
          castShadow: true,
          groundZ: gz,
        });
        actor.holder.position.set(sp.x, sp.y, gz);
        actor.holder.rotation.z = sp.yaw;
        if (sp.radius > 0.1) {
          wanderers.push({ actor, cx: sp.x, cy: sp.y, radius: sp.radius, speed: sp.speed, phase: i * 1.4, meshes: terrainMeshes, baseYaw: sp.yaw });
        }
        recordSpecies('goat');
      });
    }

    // 5. Squirrels (4): hopping / tail-flicking around tree bases along turnoff & grove
    if (animalMap.squirrel) {
      const arch = animalMap.squirrel;
      const squirrelSpots = [
        { x: 61.5, y: 172.6, yaw: -2.4, radius: 0.65, speed: 0.85 },
        { x: 41.4, y: 162.3, yaw: 0.4, radius: 0.60, speed: 0.92 },
        { x: 54.6, y: 146.5, yaw: 1.6, radius: 0.55, speed: 0.78 },
        { x: 35.8, y: 129.4, yaw: 0.8, radius: 0.65, speed: 0.88 },
      ];
      squirrelSpots.forEach((sp, i) => {
        if (!isClearOfCamera(sp.x, sp.y, 2.0)) return;
        const gz = sampleSurfaceZ(terrainMeshes, sp.x, sp.y, 20, waterline + 0.15);
        const actor = createRiggedActor(arch, {
          targetHeightM: arch.meta?.heightM || DEFAULT_HEIGHTS.squirrel,
          instanceScale: 0.94 + i * 0.05,
          clipPrefs: [arch.meta?.hopClip, arch.meta?.idleClip, arch.meta?.walkClip],
          clipFallbacks: ['hop', 'idle', 'walk'],
          phase: i * 0.23,
          timeScale: 1.05 + i * 0.08,
          castShadow: true,
          groundZ: gz,
        });
        actor.holder.position.set(sp.x, sp.y, gz);
        actor.holder.rotation.z = sp.yaw;
        wanderers.push({ actor, cx: sp.x, cy: sp.y, radius: sp.radius, speed: sp.speed, phase: i * 1.7, meshes: terrainMeshes, baseYaw: sp.yaw });
        recordSpecies('squirrel');
      });
    }

    // 6. Peacocks (2): proud iridescent peafowl near temple terrace wall & blue-balcony garden
    if (animalMap.peacock) {
      const arch = animalMap.peacock;
      const peacockSpots = [
        { x: 127.6, y: 67.1, yaw: -2.25, meshes: ghatMeshes, maxZ: 12.0 },
        { x: 49.8, y: 153.2, yaw: 0.65, meshes: terrainMeshes, maxZ: 12.0 },
      ];
      peacockSpots.forEach((sp, i) => {
        if (!isClearOfCamera(sp.x, sp.y, 2.2)) return;
        const gz = sampleSurfaceZ(sp.meshes, sp.x, sp.y, sp.maxZ, waterline + 0.2);
        const actor = createRiggedActor(arch, {
          targetHeightM: arch.meta?.heightM || DEFAULT_HEIGHTS.peacock,
          instanceScale: 0.98 + i * 0.04,
          clipPrefs: [arch.meta?.strutClip, arch.meta?.idleClip],
          clipFallbacks: ['strut', 'fan', 'idle'],
          phase: i * 0.45,
          timeScale: 0.95,
          castShadow: true,
          groundZ: gz,
        });
        actor.holder.position.set(sp.x, sp.y, gz);
        actor.holder.rotation.z = sp.yaw;
        recordSpecies('peacock');
      });
    }

    // 7. Birds (8+ mixed flying & perched: Parrot/Stork flying flocks + perched songbirds)
    const flyEntries = [];
    if (animalMap.bird_fly) flyEntries.push(animalMap.bird_fly);
    if (animalMap.bird_fly_alt) flyEntries.push(animalMap.bird_fly_alt);
    if (flyEntries.length) {
      const flightPaths = [
        { cx: 88, cy: 64, rx: 16, ry: 12, z: 8.6, ampZ: 1.1, speed: 0.36, phase: 0.0 },
        { cx: 91, cy: 67, rx: 17, ry: 13, z: 9.2, ampZ: 1.0, speed: 0.36, phase: 0.42 },
        { cx: 95, cy: 58, rx: 14, ry: 15, z: 10.4, ampZ: 1.3, speed: 0.32, phase: 1.85 },
        { cx: 84, cy: 76, rx: 13, ry: 11, z: 9.8, ampZ: 0.9, speed: 0.40, phase: 3.10 },
        { cx: 54, cy: 150, rx: 14, ry: 16, z: 13.8, ampZ: 1.2, speed: 0.34, phase: 1.15 },
        { cx: 61, cy: 112, rx: 15, ry: 12, z: 12.6, ampZ: 1.0, speed: 0.38, phase: 4.20 },
      ];
      flightPaths.forEach((fp, i) => {
        const arch = flyEntries[i % flyEntries.length];
        const actor = createRiggedActor(arch, {
          targetHeightM: arch.meta?.heightM || DEFAULT_HEIGHTS.bird_fly,
          instanceScale: 0.92 + (i % 3) * 0.08,
          clipPrefs: [arch.meta?.flyClip, arch.meta?.walkClip],
          clipFallbacks: ['fly', 'flap', 'parrot', 'stork', 'idle'],
          phase: (i * 0.17) % 1,
          timeScale: 1.15 + (i % 3) * 0.12,
          castShadow: false,
          noNormalInk: true,
          groundZ: fp.z,
        });
        flyers.push({ actor, ...fp });
        recordSpecies('bird', 'bird_fly');
      });
    }

    const perchArch = animalMap.bird_perch || animalMap.bird_fly;
    if (perchArch) {
      const perchSpots = [
        { x: 48.65, y: 161.85, zHint: 9.5, yaw: 0.85 },
        { x: 72.45, y: 93.45, zHint: 8.5, yaw: 2.35 },
        { x: 73.80, y: 51.60, zHint: 4.0, yaw: 1.20 },
        { x: 49.85, y: 154.65, zHint: 11.0, yaw: -0.60 },
      ];
      perchSpots.forEach((sp, i) => {
        if (!isClearOfCamera(sp.x, sp.y, 2.0)) return;
        const gz = sampleSurfaceZ(perchMeshes, sp.x, sp.y, sp.zHint, waterline + 0.15);
        const actor = createRiggedActor(perchArch, {
          targetHeightM: perchArch.meta?.heightM || DEFAULT_HEIGHTS.bird_perch,
          instanceScale: 0.94 + i * 0.05,
          clipPrefs: [perchArch.meta?.idleClip, perchArch.meta?.perchClip],
          clipFallbacks: ['idle', 'perch', 'chirp', 'stand'],
          phase: i * 0.33,
          timeScale: 0.95 + i * 0.06,
          castShadow: true,
          groundZ: gz,
        });
        actor.holder.position.set(sp.x, sp.y, gz);
        actor.holder.rotation.z = sp.yaw;
        recordSpecies('bird', 'bird_perch');
      });
    }
  }

  async function loadGLB(loader, entry, baseDir) {
    if (!entry) return null;
    if (entry.base64) {
      const bin = atob(entry.base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Promise((resolve, reject) => loader.parse(bytes.buffer, '', resolve, reject));
    }
    const rawPath = entry.file || entry.path || entry.url;
    if (!rawPath) return null;
    const url = (rawPath.startsWith('data:') || rawPath.startsWith('http') || rawPath.startsWith('/') || rawPath.startsWith(baseDir))
      ? rawPath
      : baseDir + rawPath;
    return loader.loadAsync(url);
  }

  async function initCast(attempt = 0) {
    try {
      if (typeof window.KesarganjGLTFLoader !== 'function') {
        if (attempt < 15) {
          setTimeout(() => initCast(attempt + 1), 150);
          return;
        }
        state.errors.push('KesarganjGLTFLoader unavailable');
        state.ready = true;
        return;
      }

      const manifestUrl = helpers.manifestUrl || 'models/cast_manifest.json';
      const baseDir = manifestUrl.replace(/[^/]*$/, '');
      let manifest = helpers.manifest || window.__KESARGANJ_CAST_MANIFEST || null;
      if (!manifest) {
        const resp = await fetch(manifestUrl);
        if (!resp.ok) {
          state.errors.push(`Manifest HTTP ${resp.status}`);
          state.ready = true;
          return;
        }
        manifest = await resp.json();
      }

      const loader = new window.KesarganjGLTFLoader();
      const humanPool = [];
      const animalMap = {};

      const humanList = Array.isArray(manifest.humans) ? manifest.humans : [];
      const humanLoads = humanList.map(async (meta, i) => {
        try {
          const gltf = await loadGLB(loader, meta, baseDir);
          if (gltf && gltf.scene) {
            const id = meta.id || `human_${i}`;
            state.loadedModels.push(`human:${id}`);
            state.loadedModelCount = state.loadedModels.length;
            humanPool.push({ meta: { ...meta, __human: true }, gltf });
          }
        } catch (err) {
          state.errors.push(`human:${meta?.id || i}: ${err?.message || err}`);
        }
      });

      const animalEntries = Object.entries(manifest.animals || {});
      const animalLoads = animalEntries.map(async ([speciesKey, meta]) => {
        try {
          const gltf = await loadGLB(loader, meta, baseDir);
          if (gltf && gltf.scene) {
            state.loadedModels.push(`animal:${speciesKey}`);
            state.loadedModelCount = state.loadedModels.length;
            animalMap[speciesKey] = { meta, gltf };
          }
        } catch (err) {
          state.errors.push(`animal:${speciesKey}: ${err?.message || err}`);
        }
      });

      await Promise.all([...humanLoads, ...animalLoads]);
      spawnHumans(humanPool);
      spawnAnimals(animalMap);
      loadedReady = true;
      needsInitialTick = true;
      state.ready = true;
    } catch (err) {
      state.errors.push(err?.message || String(err));
      state.ready = true;
    }
  }

  initCast();

  function update(time, dt, eye, night = 0, camArg = null) {
    if (!loadedReady) return;
    const stepDt = Number.isFinite(dt) && dt > 0 ? Math.min(0.15, dt) : 1 / 60;
    const nightSlow = 1.0 - Math.min(0.35, Math.max(0, night) * 0.35);
    const filmActive = typeof window !== 'undefined' && Boolean(window.__kesarganjFilm?.active);

    // 1. Patrol route walkers
    for (const w of walkers) {
      const pos = w.actor.holder.position;
      let moveScale = nightSlow;
      if (eye) {
        const dCam = Math.hypot(pos.x - eye[0], pos.y - eye[1]);
        if (dCam < 1.35) moveScale = 0.0;
        else if (dCam < 2.2) moveScale *= (dCam - 1.35) / 0.85;
      }
      w.dist += w.dir * w.speed * moveScale * stepDt;
      if (w.dist >= w.maxDist) {
        w.dist = w.maxDist;
        w.dir = -1;
      } else if (w.dist <= w.minDist) {
        w.dist = w.minDist;
        w.dir = 1;
      }
      const p = sampleRouteArc(w.points, w.arc, w.dist);
      w.actor.holder.position.set(p.x, p.y, p.z);
      const targetYaw = w.dir > 0 ? p.yaw : p.yaw + Math.PI;
      w.yaw += wrapAngle(targetYaw - w.yaw) * Math.min(1, stepDt * 8.0);
      w.actor.holder.rotation.z = w.yaw;
    }

    // 2. Gentle wandering ground animals (cows, goats, dogs, squirrels)
    for (const a of wanderers) {
      if (!needsInitialTick && eye) {
        const dx = a.cx - eye[0];
        const dy = a.cy - eye[1];
        if (dx * dx + dy * dy > (LOD_MAX_DIST + 4) * (LOD_MAX_DIST + 4)) continue;
      }
      const t = time * a.speed + a.phase;
      const nx = a.cx + Math.cos(t) * a.radius;
      const ny = a.cy + Math.sin(t * 0.85) * a.radius * 0.8;
      const vx = -Math.sin(t) * a.radius * a.speed;
      const vy = Math.cos(t * 0.85) * a.radius * 0.8 * 0.85 * a.speed;
      const nz = sampleSurfaceZ(a.meshes, nx, ny, a.actor.holder.position.z + 2.5, waterline + 0.12);
      a.actor.holder.position.set(nx, ny, nz);
      if (Math.hypot(vx, vy) > 0.01) {
        a.actor.holder.rotation.z = Math.atan2(vy, vx);
      }
    }

    // 3. Flying birds looping gently over turquoise river & town rooftops
    for (const f of flyers) {
      const ang = time * f.speed + f.phase;
      const nx = f.cx + Math.cos(ang) * f.rx;
      const ny = f.cy + Math.sin(ang * 1.12) * f.ry;
      const nz = f.z + Math.sin(ang * 2.0 + f.phase) * f.ampZ;
      const vx = -Math.sin(ang) * f.rx * f.speed;
      const vy = Math.cos(ang * 1.12) * f.ry * 1.12 * f.speed;
      f.actor.holder.position.set(nx, ny, nz);
      f.actor.holder.rotation.z = Math.atan2(vy, vx);
      f.actor.holder.rotation.x = Math.sin(ang * 2.0) * 0.12;
    }

    // 4. Distance LOD & AnimationMixer budget:
    //    - Film actors (filmFarmer / ?film=farmer-returns) are never culled by ambient LOD.
    //    - Ambient actors beyond 45m are hidden and paused.
    //    - Nearest ~4 visible ambient actors run at full detail (full mixer rate + castShadow);
    //      more distant ambient actors within 45m drop shadows and throttle mixer updates.
    const cam = camArg || helpers.camera || null;
    let hasFrustum = false;
    if (cam && lodFrustum && cam.projectionMatrix && cam.matrixWorldInverse) {
      cam.updateMatrixWorld();
      cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      lodProjMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      lodFrustum.setFromProjectionMatrix(lodProjMatrix);
      hasFrustum = true;
    }

    const nearAmbient = [];
    for (const entry of animActors) {
      if (entry.isFilmActor) {
        if (entry.mixer && (entry.holder.visible || filmActive || needsInitialTick)) {
          entry.mixer.update(stepDt + entry.pendingDt);
          entry.pendingDt = 0;
        }
        continue;
      }
      // a film that casts its own townsfolk clears the ambient residents from the set
      if (entry.isHuman && typeof window !== 'undefined' && window.__kesarganjFilmTown === 'hide') { entry.holder.visible = false; continue; }

      if (!eye || needsInitialTick) {
        nearAmbient.push({ entry, sortKey: 0, d2: 0 });
        continue;
      }

      const p = entry.holder.position;
      const dx = p.x - eye[0];
      const dy = p.y - eye[1];
      const d2 = dx * dx + dy * dy;
      if (d2 > LOD_MAX_DIST_SQ) {
        entry.holder.visible = false;
        entry.lodRank = 999;
        continue;
      }

      const baseKey = (!entry.isHuman && d2 > 9.0) ? (d2 * 1.8 + 25.0) : d2;
      let sortKey = baseKey;
      if (hasFrustum) {
        lodSphere.center.set(p.x, p.y, p.z + 0.9);
        const inFrustum = d2 <= 6.25 || lodFrustum.intersectsSphere(lodSphere);
        sortKey = inFrustum ? baseKey : baseKey + 16000;
      }
      nearAmbient.push({ entry, sortKey, d2 });
    }

    nearAmbient.sort((a, b) => a.sortKey - b.sortKey);

    for (let rank = 0; rank < nearAmbient.length; rank++) {
      const entry = nearAmbient[rank].entry;
      entry.lodRank = rank;
      const isFullDetail = rank < LOD_FULL_COUNT;
      if (hasFrustum && !filmActive && !needsInitialTick) {
        entry.holder.visible = isFullDetail;
      } else if (!needsInitialTick) {
        // When camera frustum isn't passed to castSystem.update, keep within-45m visible for paper-view frustum pass
        entry.holder.visible = true;
      }

      const wantShadow = entry.baseCastShadow && isFullDetail;
      for (let mIdx = 0; mIdx < entry.meshes.length; mIdx++) {
        if (entry.meshes[mIdx].castShadow !== wantShadow) {
          entry.meshes[mIdx].castShadow = wantShadow;
        }
      }

      if (!entry.mixer || !entry.holder.visible) continue;
      entry.pendingDt += stepDt;
      if (!needsInitialTick && !isFullDetail && entry.pendingDt < LOD_MID_INTERVAL) continue;
      entry.mixer.update(entry.pendingDt);
      entry.pendingDt = 0;
    }

    needsInitialTick = false;
  }

  return { update };
}
