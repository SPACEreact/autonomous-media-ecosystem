// Whole-map tree overhaul for Kesarganj (Z-up): layered painterly canopy cards + mossy root-flare collars.
// Plain script module (no import/export or closing script tags) bundled by pack.py and lookdev_server.py.

function kt_makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function kt_clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function kt_resolvePreset(presetOrName, envConfig) {
  if (presetOrName && typeof presetOrName === 'object') return presetOrName;
  if (typeof presetOrName === 'string' && envConfig && typeof envConfig.getPreset === 'function') {
    return envConfig.getPreset(presetOrName);
  }
  if (typeof presetOrName === 'string' && typeof KESARGANJ_QUALITY_PRESETS === 'object') {
    return KESARGANJ_QUALITY_PRESETS[presetOrName] || KESARGANJ_QUALITY_PRESETS.high;
  }
  return (envConfig && envConfig.preset) || { foliageDensity: 1.0, grassDistance: 68, treeCardLod: 1.0 };
}

function kt_extractComponents(buffer, obj, minVerts = 6) {
  const pos = new Float32Array(buffer, obj.p, obj.vc * 3);
  const idx = new Uint32Array(buffer, obj.i, obj.ic);
  const par = new Int32Array(obj.vc);
  for (let k = 0; k < obj.vc; k++) par[k] = k;

  function find(x) {
    while (par[x] !== x) {
      par[x] = par[par[x]];
      x = par[x];
    }
    return x;
  }
  function unite(a, b) {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) par[rb] = ra;
  }

  for (let t = 0; t < idx.length; t += 3) {
    unite(idx[t], idx[t + 1]);
    unite(idx[t + 1], idx[t + 2]);
  }

  const map = new Map();
  for (let v = 0; v < obj.vc; v++) {
    const r = find(v);
    let c = map.get(r);
    if (!c) {
      c = {
        minx: 1e9, miny: 1e9, minz: 1e9,
        maxx: -1e9, maxy: -1e9, maxz: -1e9,
        sx: 0, sy: 0, sz: 0, count: 0,
        verts: [],
      };
      map.set(r, c);
    }
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    if (x < c.minx) c.minx = x;
    if (y < c.miny) c.miny = y;
    if (z < c.minz) c.minz = z;
    if (x > c.maxx) c.maxx = x;
    if (y > c.maxy) c.maxy = y;
    if (z > c.maxz) c.maxz = z;
    c.sx += x;
    c.sy += y;
    c.sz += z;
    c.count++;
    c.verts.push(x, y, z);
  }

  const out = [];
  for (const c of map.values()) {
    if (c.count >= minVerts) out.push(c);
  }
  return out;
}

function kt_buildGroundLookup(index, buffer, turnoff) {
  const groundSet = new Set(['ground', 'bank']);
  const minX = -28, maxX = 174, minY = -26, maxY = 236, cell = 3.5;
  const cols = Math.ceil((maxX - minX) / cell);
  const rows = Math.ceil((maxY - minY) / cell);
  const buckets = new Array(cols * rows);
  const tris = [];

  if (index && Array.isArray(index.objects) && buffer) {
    for (const m of index.objects) {
      if (!groundSet.has(m.name)) continue;
      const pos = new Float32Array(buffer, m.p, m.vc * 3);
      const idx = new Uint32Array(buffer, m.i, m.ic);
      for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
        const ax = pos[a], ay = pos[a + 1], az = pos[a + 2];
        const bx = pos[b], by = pos[b + 1], bz = pos[b + 2];
        const cx = pos[c], cy = pos[c + 1], cz = pos[c + 2];
        const ti = tris.length;
        tris.push(ax, ay, az, bx, by, bz, cx, cy, cz);
        const x0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - minX) / cell));
        const x1 = Math.min(cols - 1, Math.floor((Math.max(ax, bx, cx) - minX) / cell));
        const y0 = Math.max(0, Math.floor((Math.min(ay, by, cy) - minY) / cell));
        const y1 = Math.min(rows - 1, Math.floor((Math.max(ay, by, cy) - minY) / cell));
        for (let gy = y0; gy <= y1; gy++) {
          for (let gx = x0; gx <= x1; gx++) {
            const bi = gy * cols + gx;
            if (!buckets[bi]) buckets[bi] = [];
            buckets[bi].push(ti);
          }
        }
      }
    }
  }

  const hasTurnoff = Boolean(
    turnoff && turnoff.texture && turnoff.texture.image && turnoff.texture.image.data && turnoff.bounds
  );
  const tData = hasTurnoff ? turnoff.texture.image.data : null;
  const tW = hasTurnoff ? (turnoff.texture.image.width || 300) : 0;
  const tH = hasTurnoff ? (turnoff.texture.image.height || 420) : 0;

  return function groundZ(x, y) {
    const gx = Math.floor((x - minX) / cell);
    const gy = Math.floor((y - minY) / cell);
    if (gx >= 0 && gx < cols && gy >= 0 && gy < rows) {
      const list = buckets[gy * cols + gx];
      if (list) {
        let bestZ = -1e9;
        let hit = false;
        for (let k = 0; k < list.length; k++) {
          const i = list[k];
          const ax = tris[i], ay = tris[i + 1], az = tris[i + 2];
          const bx = tris[i + 3], by = tris[i + 4], bz = tris[i + 5];
          const cx = tris[i + 6], cy = tris[i + 7], cz = tris[i + 8];
          const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
          if (Math.abs(den) < 1e-6) continue;
          const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / den;
          const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / den;
          const w = 1 - u - v;
          if (u >= -0.002 && v >= -0.002 && w >= -0.002) {
            const z = u * az + v * bz + w * cz;
            if (!hit || z > bestZ) {
              bestZ = z;
              hit = true;
            }
          }
        }
        if (hit) return bestZ;
      }
    }
    if (hasTurnoff) {
      const u = (x - turnoff.bounds.x) / turnoff.bounds.z;
      const v = (y - turnoff.bounds.y) / turnoff.bounds.w;
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
        const ix = Math.min(tW - 1, Math.max(0, Math.round(u * (tW - 1))));
        const iy = Math.min(tH - 1, Math.max(0, Math.round(v * (tH - 1))));
        return (tData[(iy * tW + ix) * 4 + 1] / 255) * 14.0;
      }
    }
    return null;
  };
}

// 3-plane crossed & pitched painterly leaf-cluster rosette (6 triangles, volumetric from every angle)
function kt_buildCanopyRosetteGeometry() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const sways = [];
  const indices = [];

  const planes = [
    { yaw: 0.0, pitch: 0.34, scale: 1.0, zOff: 0.0 },
    { yaw: Math.PI / 3, pitch: -0.46, scale: 0.96, zOff: 0.06 },
    { yaw: (2 * Math.PI) / 3, pitch: 0.62, scale: 0.92, zOff: -0.04 },
  ];

  for (let p = 0; p < planes.length; p++) {
    const cfg = planes[p];
    const cy = Math.cos(cfg.yaw);
    const sy = Math.sin(cfg.yaw);
    const cp = Math.cos(cfg.pitch);
    const sp = Math.sin(cfg.pitch);
    const r = 0.55 * cfg.scale;

    // Local quad corners in [-r..r] x [-r..r] rotated by pitch around local X then yaw around Z
    const localPts = [
      [-r, -r, 0.08],
      [r, -r, 0.08],
      [r, r, 1.0],
      [-r, r, 1.0],
    ];
    const uvPts = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];

    const b0 = positions.length / 3;
    // Outward domed normal for soft painterly canopy lighting
    const nLocalY = -sp;
    const nLocalZ = cp;
    const wnx = -sy * nLocalY;
    const wny = cy * nLocalY;
    const wnz = nLocalZ * 0.8 + 0.25;
    const nLen = Math.hypot(wnx, wny, wnz) || 1;

    for (let k = 0; k < 4; k++) {
      const lx = localPts[k][0];
      const ly = localPts[k][1];
      const py = ly * cp;
      const pz = ly * sp + cfg.zOff;
      const wx = lx * cy - py * sy;
      const wy = lx * sy + py * cy;
      positions.push(wx, wy, pz);
      normals.push(wnx / nLen, wny / nLen, wnz / nLen);
      uvs.push(uvPts[k][0], uvPts[k][1]);
      sways.push(localPts[k][2]);
    }
    indices.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aSway', new THREE.Float32BufferAttribute(sways, 1));
  geo.setIndex(indices);
  return geo;
}

// Sculpted 5-buttress organic root-flare collar (Z-up: buried at z=-0.28, flares onto soil, tucks smoothly inside trunk at z=1.25)
function kt_buildRootFlareGeometry() {
  const segs = 20;
  const rings = [
    { z: -0.28, r: 1.72, lobe: 0.36, moss: 1.0 },
    { z: 0.04, r: 1.52, lobe: 0.28, moss: 0.80 },
    { z: 0.32, r: 1.18, lobe: 0.18, moss: 0.38 },
    { z: 0.72, r: 0.92, lobe: 0.06, moss: 0.04 },
    { z: 1.25, r: 0.72, lobe: 0.01, moss: 0.0 },
  ];

  const positions = [];
  const uvs = [];
  const colors = [];
  const localZs = [];
  const indices = [];

  for (let rIdx = 0; rIdx < rings.length; rIdx++) {
    const ring = rings[rIdx];
    const v = rIdx / (rings.length - 1);
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const ang = u * Math.PI * 2;
      // 5 primary radiating root buttresses + organic secondary gnarls
      const buttress = Math.max(0, Math.cos(ang * 5.0 + 0.35));
      const secondary = 0.07 * Math.sin(ang * 8.0 - 0.9) + 0.04 * Math.cos(ang * 13.0);
      const rad = ring.r * (1.0 + ring.lobe * buttress * buttress + secondary * (1.0 - v * 0.85));
      const zWarp = ring.z + (rIdx <= 1 ? 0.05 * buttress : rIdx === rings.length - 1 ? 0.12 * Math.sin(ang * 5.0) : 0.0);

      positions.push(Math.cos(ang) * rad, Math.sin(ang) * rad, zWarp);
      uvs.push(u * 2.0, v);
      localZs.push(ring.z);

      // Linear RGB matching dark warm flag===4 trunk bark, smoothly blending mossy dark olive at soil line
      const m = ring.moss * (0.62 + 0.38 * buttress);
      const cr = 0.052 * (1 - m) + 0.036 * m;
      const cg = 0.035 * (1 - m) + 0.066 * m;
      const cb = 0.024 * (1 - m) + 0.020 * m;
      colors.push(cr, cg, cb);
    }
  }

  const stride = segs + 1;
  for (let rIdx = 0; rIdx < rings.length - 1; rIdx++) {
    for (let s = 0; s < segs; s++) {
      const a = rIdx * stride + s;
      const b = a + 1;
      const c = (rIdx + 1) * stride + s;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('aRootLocalZ', new THREE.Float32BufferAttribute(localZs, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function kt_makeCanopyMaterial(atlases, wind, envConfig, opts = {}) {
  const canopyTex = atlases && atlases.canopyAtlas ? atlases.canopyAtlas.map : null;
  const canopyNormal = atlases && atlases.canopyAtlas ? atlases.canopyAtlas.normalMap : null;
  const alphaCutoff = opts.alphaTest || 0.38;

  const camPosU = { value: new THREE.Vector3(52, 174, 7.8) };
  const maxDistU = { value: opts.maxDist || 220.0 };
  const sunDirU = { value: new THREE.Vector3(-0.62, -0.46, 0.63).normalize() };
  const sunLightU = { value: 1.05 };
  const sssU = { value: envConfig && envConfig.painterly ? envConfig.painterly.sssStrength : 0.62 };

  const mat = new THREE.MeshStandardMaterial({
    map: canopyTex,
    normalMap: canopyNormal || null,
    normalScale: canopyNormal ? new THREE.Vector2(0.55, 0.55) : new THREE.Vector2(1, 1),
    alphaTest: alphaCutoff,
    roughness: 0.90,
    metalness: 0.0,
    side: THREE.DoubleSide,
    vertexColors: false,
  });

  const tag = opts.cacheKey || 'kt-canopy-v1';
  mat.customProgramCacheKey = () => tag;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCamPos = camPosU;
    shader.uniforms.uMaxDist = maxDistU;
    shader.uniforms.uSunDir = sunDirU;
    shader.uniforms.uSunLightScale = sunLightU;
    shader.uniforms.uSssStrength = sssU;

    // IMPORTANT: Call injectGlobalWind FIRST so its #include <begin_vertex> block is inserted
    // below our begin_vertex declaration block (ensuring kt_fade is declared before wind uses it).
    if (typeof injectGlobalWind === 'function') {
      injectGlobalWind(shader, {
        controller: wind,
        instanced: true,
        heightAttr: 'aSway',
        phaseAttr: 'aPhase',
        strength: opts.windStrength ?? 0.24,
        stiffness: opts.windStiffness ?? 0.45,
        flutter: opts.windFlutter ?? 0.44,
        gustScale: 0.12,
        bendZFactor: 0.14,
      });

      shader.vertexShader = shader.vertexShader.replace(
        'transformed += kw_computeWindOffset(transformed, kw_worldPt, kw_objOrigin, kw_hRaw, kw_phase);',
        `vec3 kw_wOff = kw_computeWindOffset(transformed, kw_worldPt, kw_objOrigin, kw_hRaw, kw_phase);
        vec3 kw_c0 = instanceMatrix[0].xyz;
        vec3 kw_c1 = instanceMatrix[1].xyz;
        vec3 kw_c2 = instanceMatrix[2].xyz;
        transformed += vec3(
          dot(kw_wOff, kw_c0) / max(dot(kw_c0, kw_c0), 0.0001),
          dot(kw_wOff, kw_c1) / max(dot(kw_c1, kw_c1), 0.0001),
          dot(kw_wOff, kw_c2) / max(dot(kw_c2, kw_c2), 0.0001)
        ) * step(0.005, kt_fade);`
      );
    }

    shader.vertexShader = `
      attribute vec4 aUvRect;
      attribute float aEdgeMask;
      varying vec2 vCanopyUv;
      varying float vEdgeMask;
      varying float vCanopySeed;
      varying vec3 vCanopyWorldPos;
      varying vec3 vCanopyWorldNormal;
      uniform vec3 uCamPos;
      uniform float uMaxDist;
    ` + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vCanopyUv = aUvRect.xy + uv * aUvRect.zw;
      vEdgeMask = aEdgeMask;
      vec3 kt_origin = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      float kt_distXY = length(kt_origin.xy - uCamPos.xy);
      float kt_fade = 1.0 - smoothstep(uMaxDist * 0.78, max(uMaxDist, 10.0), kt_distXY);
      vCanopySeed = fract(sin(dot(kt_origin.xy, vec2(127.1, 311.7)) + kt_origin.z * 0.73) * 43758.5453);
      transformed *= kt_fade;`
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vCanopyWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
      vec3 kt_nRaw = mat3(instanceMatrix) * objectNormal;
      float kt_nLen = dot(kt_nRaw, kt_nRaw);
      vCanopyWorldNormal = kt_nLen > 0.00001 ? (mat3(modelMatrix) * (kt_nRaw * inversesqrt(kt_nLen))) : vec3(0.0, 0.0, 1.0);`
    );

    shader.fragmentShader = `
      varying vec2 vCanopyUv;
      varying float vEdgeMask;
      varying float vCanopySeed;
      varying vec3 vCanopyWorldPos;
      varying vec3 vCanopyWorldNormal;
      uniform vec3 uSunDir;
      uniform float uSunLightScale;
      uniform float uSssStrength;
    ` + shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D(map, vCanopyUv);
        diffuseColor *= sampledDiffuseColor;
      #endif
      // Multi-tone painterly foliage variation: cool interior depth vs warm golden-olive outer leaf tips
      vec3 kt_coolInner = vec3(0.76, 0.88, 0.86);
      vec3 kt_warmOuter = vec3(1.14, 1.12, 0.78);
      float kt_toneMix = clamp(vEdgeMask * 0.72 + vCanopySeed * 0.28, 0.0, 1.0);
      diffuseColor.rgb *= mix(kt_coolInner, kt_warmOuter, kt_toneMix);`
    ).replace(
      '#include <normal_fragment_maps>',
      `#ifdef USE_NORMALMAP_OBJECTSPACE
        normal = texture2D(normalMap, vCanopyUv).xyz * 2.0 - 1.0;
        #ifdef FLIP_SIDED
          normal = -normal;
        #endif
        #ifdef DOUBLE_SIDED
          normal = normal * faceDirection;
        #endif
        normal = normalize(normalMatrix * normal);
      #elif defined(USE_NORMALMAP_TANGENTSPACE)
        vec3 mapN = texture2D(normalMap, vCanopyUv).xyz * 2.0 - 1.0;
        mapN.xy *= normalScale;
        normal = normalize(tbn * mapN);
      #endif`
    ).replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      {
        vec3 kt_vVec = cameraPosition - vCanopyWorldPos;
        float kt_vLen2 = dot(kt_vVec, kt_vVec);
        vec3 kt_viewDir = kt_vLen2 > 0.00001 ? kt_vVec * inversesqrt(kt_vLen2) : vec3(0.0, 0.0, 1.0);
        float kt_sLen2 = dot(uSunDir, uSunDir);
        vec3 kt_sunD = kt_sLen2 > 0.00001 ? uSunDir * inversesqrt(kt_sLen2) : vec3(0.0, 0.0, 1.0);
        float kt_backDot = clamp(dot(kt_viewDir, -kt_sunD), 0.0, 1.0);
        float kt_back = pow(max(kt_backDot, 0.0001), 2.6) * step(0.005, kt_backDot);
        float kt_nLen2 = dot(vCanopyWorldNormal, vCanopyWorldNormal);
        vec3 kt_n = (kt_nLen2 > 0.00001 ? vCanopyWorldNormal * inversesqrt(kt_nLen2) : vec3(0.0, 0.0, 1.0)) * (gl_FrontFacing ? 1.0 : -1.0);
        float kt_ndl = dot(kt_n, kt_sunD);
        float kt_wrap = clamp((kt_ndl + 0.60) / 1.60, 0.0, 1.0);
        float kt_rim = 0.42 + 0.58 * vEdgeMask;
        vec3 kt_sssTint = mix(vec3(0.74, 1.02, 0.34), vec3(1.16, 1.18, 0.40), vEdgeMask);
        reflectedLight.directDiffuse += diffuseColor.rgb * kt_sssTint * (kt_back * 1.15 * kt_rim + kt_wrap * 0.30) * uSssStrength * uSunLightScale;
      }`
    );
  };

  // Alpha-cutout depth material so hero canopies cast dappled painterly leaf shadows instead of opaque squares
  let depthMat = null;
  if (opts.castShadow && canopyTex) {
    depthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: canopyTex,
      alphaTest: alphaCutoff,
      side: THREE.DoubleSide,
    });
    depthMat.customProgramCacheKey = () => tag + '-depth';
    depthMat.onBeforeCompile = (shader) => {
      shader.uniforms.uCamPos = camPosU;
      shader.uniforms.uMaxDist = maxDistU;
      if (typeof injectGlobalWind === 'function') {
        injectGlobalWind(shader, {
          controller: wind,
          instanced: true,
          heightAttr: 'aSway',
          phaseAttr: 'aPhase',
          strength: opts.windStrength ?? 0.24,
          stiffness: opts.windStiffness ?? 0.45,
          flutter: opts.windFlutter ?? 0.44,
          gustScale: 0.12,
          bendZFactor: 0.14,
        });
      }
      shader.vertexShader = `
        attribute vec4 aUvRect;
        varying vec2 vCanopyDepthUv;
        uniform vec3 uCamPos;
        uniform float uMaxDist;
      ` + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vCanopyDepthUv = aUvRect.xy + uv * aUvRect.zw;
        vec3 kt_dOrigin = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float kt_dFade = 1.0 - smoothstep(uMaxDist * 0.78, max(uMaxDist, 10.0), length(kt_dOrigin.xy - uCamPos.xy));
        transformed *= kt_dFade;`
      );
      shader.fragmentShader = 'varying vec2 vCanopyDepthUv;\n' + shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          diffuseColor *= texture2D(map, vCanopyDepthUv);
        #endif`
      );
    };
  }

  return {
    material: mat,
    depthMaterial: depthMat,
    uniforms: { camPosU, maxDistU, sunDirU, sunLightU, sssU },
  };
}

function kt_makeRootBarkMaterial(atlases, envConfig) {
  const mossTex = atlases && atlases.weatheringMaps ? atlases.weatheringMaps.mossMask : null;
  const barkBump = atlases && atlases.terrainDetail ? atlases.terrainDetail.normalMap : null;

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    normalMap: barkBump || null,
    normalScale: barkBump ? new THREE.Vector2(0.75, 0.75) : new THREE.Vector2(1, 1),
  });

  if (mossTex) {
    mat.customProgramCacheKey = () => 'kt-root-bark-v2';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uMossMask = { value: mossTex };
      shader.uniforms.uMossBlend = {
        value: envConfig && envConfig.painterly && Number.isFinite(envConfig.painterly.mossBlend)
          ? envConfig.painterly.mossBlend
          : 0.68,
      };
      shader.vertexShader = `
        attribute float aRootLocalZ;
        varying vec3 vRootWorldPos;
        varying vec3 vRootWorldNormal;
        varying float vRootLocalZ;
      ` + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRootLocalZ = aRootLocalZ;
        vRootWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        vec3 kt_rn = mat3(instanceMatrix) * objectNormal;
        float kt_rl = dot(kt_rn, kt_rn);
        vRootWorldNormal = kt_rl > 0.00001 ? (mat3(modelMatrix) * (kt_rn * inversesqrt(kt_rl))) : vec3(0.0, 0.0, 1.0);`
      );
      shader.fragmentShader = `
        varying vec3 vRootWorldPos;
        varying vec3 vRootWorldNormal;
        varying float vRootLocalZ;
        uniform sampler2D uMossMask;
        uniform float uMossBlend;
      ` + shader.fragmentShader.replace(
        '#include <map_fragment>',
        `vec4 kt_mossSample = texture2D(uMossMask, vRootWorldPos.xy * 0.42 + vec2(vRootWorldPos.z * 0.18));
        float kt_furrow = sin(vRootWorldPos.x * 11.0 + vRootWorldPos.y * 11.0 + vRootWorldPos.z * 2.2) * 0.09 + 0.94;
        float kt_up = clamp(vRootWorldNormal.z * 0.60 + 0.40, 0.0, 1.0);
        // Smoothly taper moss to 0.0 before the upper seam at z=1.25 so upper collar blends invisibly into dark bark
        float kt_heightFade = 1.0 - smoothstep(0.08, 0.84, vRootLocalZ);
        float kt_mossAmt = clamp(kt_mossSample.r * kt_up * kt_heightFade * uMossBlend, 0.0, 0.65);
        vec3 kt_mossTint = vec3(0.045, 0.088, 0.024) * (0.85 + 0.30 * kt_mossSample.g);
        diffuseColor.rgb = mix(diffuseColor.rgb * kt_furrow, kt_mossTint, kt_mossAmt);`
      );
    };
  }

  return mat;
}

function kt_enhanceExistingTrunks(scene, atlases, envConfig) {
  if (!scene || typeof scene.traverse !== 'function') return 0;
  const mossTex = atlases && atlases.weatheringMaps ? atlases.weatheringMaps.mossMask : null;
  const detailNormal = atlases && atlases.terrainDetail ? atlases.terrainDetail.normalMap : null;
  let enhanced = 0;

  scene.traverse((obj) => {
    if (!obj || !obj.isMesh || obj.isInstancedMesh) return;
    const flagMatch = obj.userData && obj.userData.objectFlag === 4;
    const nameMatch = obj.name === 'wood' || obj.name === 'hero bark';
    if (!flagMatch && !nameMatch) return;
    const mat = obj.material;
    if (!mat || mat.userData?.ktTrunkEnhanced) return;

    if (detailNormal && !mat.normalMap) {
      mat.normalMap = detailNormal;
      mat.normalScale = new THREE.Vector2(0.55, 0.55);
    }
    const prevCompile = mat.onBeforeCompile;
    const prevKey = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey() : '';
    mat.customProgramCacheKey = () => (prevKey ? prevKey + ':kt-trunk-moss' : 'kt-trunk-moss');
    mat.onBeforeCompile = (shader, renderer) => {
      if (typeof prevCompile === 'function') prevCompile.call(mat, shader, renderer);
      if (mossTex) {
        shader.uniforms.uTrunkMoss = { value: mossTex };
        shader.uniforms.uTrunkMossStr = {
          value: envConfig && envConfig.painterly && Number.isFinite(envConfig.painterly.mossBlend)
            ? envConfig.painterly.mossBlend
            : 0.70,
        };
        if (!/varying vec3 ktTrunkWorldPos/.test(shader.vertexShader)) {
          shader.vertexShader = 'varying vec3 ktTrunkWorldPos;\nvarying vec3 ktTrunkNormal;\n' +
            shader.vertexShader.replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
              ktTrunkWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
              vec3 kt_tn = (modelMatrix * vec4(objectNormal, 0.0)).xyz;
              float kt_tl = dot(kt_tn, kt_tn);
              ktTrunkNormal = kt_tl > 0.00001 ? kt_tn * inversesqrt(kt_tl) : vec3(0.0, 0.0, 1.0);`
            );
          shader.fragmentShader = `
            varying vec3 ktTrunkWorldPos;
            varying vec3 ktTrunkNormal;
            uniform sampler2D uTrunkMoss;
            uniform float uTrunkMossStr;
          ` + shader.fragmentShader.replace(
            '#include <map_fragment>',
            `#include <map_fragment>
            vec4 kt_tm = texture2D(uTrunkMoss, ktTrunkWorldPos.xy * 0.35 + vec2(0.0, ktTrunkWorldPos.z * 0.22));
            float kt_barkRib = 0.90 + 0.14 * sin((ktTrunkWorldPos.x + ktTrunkWorldPos.y) * 14.0 + ktTrunkWorldPos.z * 1.8);
            float kt_mossMask = clamp(kt_tm.r * (0.45 + 0.55 * clamp(ktTrunkNormal.z + 0.3, 0.0, 1.0)) * uTrunkMossStr, 0.0, 0.72);
            diffuseColor.rgb *= vec3(1.06, 0.96, 0.86) * kt_barkRib;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.40, 0.16) * (0.85 + 0.3 * kt_tm.g), kt_mossMask * 0.46);`
          );
        }
      }
    };
    mat.userData = mat.userData || {};
    mat.userData.ktTrunkEnhanced = true;
    mat.needsUpdate = true;
    enhanced++;
  });

  return enhanced;
}

function buildTreeOverhaul(scene, index, buffer, turnoff, atlases, wind, envConfig) {
  const group = new THREE.Group();
  group.name = 'kesarganj-tree-overhaul';

  const groundZ = kt_buildGroundLookup(index, buffer, turnoff);
  const rng = kt_makeRng(88421);

  // Suppress any legacy blocky flag===5 canopy meshes already present in the scene
  let suppressedLegacyCount = 0;
  function suppressLegacyCanopies(explicitList = null) {
    if (Array.isArray(explicitList)) {
      for (const obj of explicitList) {
        if (obj) {
          obj.visible = false;
          suppressedLegacyCount++;
        }
      }
    }
    if (scene && typeof scene.traverse === 'function') {
      scene.traverse((obj) => {
        if (!obj || !obj.isMesh || obj.isInstancedMesh) return;
        const isF5 = (obj.userData && obj.userData.objectFlag === 5) || /^(leaf\d+|peepal\d+)$/.test(obj.name || '');
        if (isF5 && obj.visible) {
          obj.visible = false;
          suppressedLegacyCount++;
        }
      });
    }
  }
  suppressLegacyCanopies();

  // Extract canopy clusters from ALL flag===5 objects across the whole map
  const heroCells = new Map();
  const distantCells = new Map();
  const trunkFlares = [];
  const seenTrunks = new Set();

  function isVillageCorridor(x, y) {
    return x >= 14 && x <= 148 && y >= 2 && y <= 194;
  }

  const objects = (index && Array.isArray(index.objects)) ? index.objects : [];
  if (buffer) {
    for (const m of objects) {
      if (m.flag === 5) {
        const isPeepal = (m.name || '').startsWith('peepal');
        const comps = kt_extractComponents(buffer, m, 3);
        for (let ci = 0; ci < comps.length; ci++) {
          const c = comps[ci];
          const cx = c.sx / c.count;
          const cy = c.sy / c.count;
          const cz = c.sz / c.count;
          const rad = Math.max(0.55, Math.max(c.maxx - c.minx, c.maxy - c.miny, c.maxz - c.minz) * 0.5);
          const inHero = isPeepal || isVillageCorridor(cx, cy);
          const cellSize = isPeepal ? 1.55 : inHero ? 2.25 : 3.65;
          const key = `${Math.round(cx / cellSize)}:${Math.round(cy / cellSize)}:${Math.round(cz / cellSize)}`;
          const map = inHero ? heroCells : distantCells;
          let slot = map.get(key);
          if (!slot) {
            slot = {
              x: cx, y: cy, z: cz,
              rad: rad,
              minz: c.minz,
              maxz: c.maxz,
              n: 1,
              isPeepal,
            };
            map.set(key, slot);
          } else {
            const n = slot.n + 1;
            slot.x = (slot.x * slot.n + cx) / n;
            slot.y = (slot.y * slot.n + cy) / n;
            slot.z = (slot.z * slot.n + cz) / n;
            slot.rad = Math.max(slot.rad, rad);
            slot.minz = Math.min(slot.minz, c.minz);
            slot.maxz = Math.max(slot.maxz, c.maxz);
            slot.n = n;
          }
        }
      } else if (m.flag === 4) {
        for (const c of kt_extractComponents(buffer, m, 8)) {
          const h = c.maxz - c.minz;
          const w = Math.max(c.maxx - c.minx, c.maxy - c.miny);
          if (h < 2.2 || w < 0.42 || w > 8.0) continue;
          let bx = 0, by = 0, bn = 0;
          const zCut = c.minz + 0.65;
          for (let k = 0; k < c.verts.length; k += 3) {
            if (c.verts[k + 2] <= zCut) {
              bx += c.verts[k];
              by += c.verts[k + 1];
              bn++;
            }
          }
          if (!bn) continue;
          bx /= bn;
          by /= bn;
          const gz = groundZ(bx, by);
          if (gz === null || Math.abs(c.minz - gz) > 0.95) continue;
          const tKey = `${Math.round(bx)}:${Math.round(by)}`;
          if (seenTrunks.has(tKey)) continue;
          seenTrunks.add(tKey);

          let rSum = 0;
          for (let k = 0; k < c.verts.length; k += 3) {
            if (c.verts[k + 2] <= zCut) {
              rSum += Math.hypot(c.verts[k] - bx, c.verts[k + 1] - by);
            }
          }
          const baseRadius = kt_clamp(rSum / bn, 0.28, 1.35);
          trunkFlares.push({
            x: bx,
            y: by,
            z: gz,
            r: baseRadius,
            yaw: rng() * Math.PI * 2,
          });
        }
      }
    }
  }

  // Estimate local crown vertical band per XY column (for sunlit upper tufts vs deep emerald undersides)
  function computeCrownHeights(cells) {
    const colBounds = new Map();
    for (const c of cells.values()) {
      const k = `${Math.round(c.x / 6)}:${Math.round(c.y / 6)}`;
      let b = colBounds.get(k);
      if (!b) {
        b = { minZ: c.z, maxZ: c.z };
        colBounds.set(k, b);
      } else {
        if (c.z < b.minZ) b.minZ = c.z;
        if (c.z > b.maxZ) b.maxZ = c.z;
      }
    }
    return colBounds;
  }

  const heroCols = computeCrownHeights(heroCells);
  const distCols = computeCrownHeights(distantCells);

  const heroCards = [];
  const distantCards = [];

  function pushCanopyCards(cells, colBounds, dest, isHero) {
    for (const c of cells.values()) {
      const k = `${Math.round(c.x / 6)}:${Math.round(c.y / 6)}`;
      const cb = colBounds.get(k) || { minZ: c.z - 2, maxZ: c.z + 2 };
      const span = Math.max(1.8, cb.maxZ - cb.minZ);
      const crownT = kt_clamp((c.z - cb.minZ) / span, 0, 1);

      const isUpperCrown = crownT > 0.55;
      const layers = isHero ? (isUpperCrown ? 3 : 2) : (isUpperCrown ? 2 : 1);
      for (let l = 0; l < layers; l++) {
        const isCapLayer = l === 2;
        const isEdgeLayer = l >= 1 || crownT > 0.65;
        const spread = isCapLayer ? 0.85 : isHero ? (0.45 + l * 0.45) : 0.65;
        const ang = rng() * Math.PI * 2;
        const px = c.x + Math.cos(ang) * spread * (rng() * 0.8 + 0.2);
        const py = c.y + Math.sin(ang) * spread * (rng() * 0.8 + 0.2);
        const upperLift = isUpperCrown ? (0.45 + crownT * 0.40 + (isCapLayer ? 0.45 + rng() * 0.35 : 0.0)) : 0.0;
        const pz = c.z + upperLift + (l === 1 ? 0.35 + rng() * 0.50 : (rng() - 0.5) * 0.38);

        const edgeMask = kt_clamp(crownT * 0.72 + (isEdgeLayer ? 0.32 : -0.10), 0.0, 1.0);
        let tileId = 'banyan_cluster';
        let tint = 0x3b642c;
        if (edgeMask > 0.64) {
          tileId = rng() > 0.42 ? 'sunlit_edge_tuft' : 'neem_spray';
          tint = rng() > 0.45 ? 0xb4ca48 : 0x99b63c;
        } else if (edgeMask > 0.34) {
          tileId = rng() > 0.48 ? 'mango_crown' : 'neem_spray';
          tint = rng() > 0.5 ? 0x5c8834 : 0x4b772e;
        } else {
          tileId = 'banyan_cluster';
          tint = rng() > 0.5 ? 0x2c4f2a : 0x385e2e;
        }

        const baseScale = isHero
          ? kt_clamp(c.rad * (c.isPeepal ? 1.48 : 1.24), 1.68, 3.55) * (isCapLayer ? 0.86 : isEdgeLayer ? 0.94 : 1.12)
          : kt_clamp(c.rad * 1.52, 2.45, 4.45) * (isCapLayer ? 0.85 : 1.0);

        dest.push({
          x: px,
          y: py,
          z: pz - baseScale * (isUpperCrown ? 0.06 : 0.16),
          sx: baseScale * (0.9 + rng() * 0.28),
          sy: baseScale * (0.9 + rng() * 0.28),
          sz: baseScale * (0.80 + rng() * 0.26),
          rx: (rng() - 0.5) * 0.36,
          ry: (rng() - 0.5) * 0.36,
          yaw: rng() * Math.PI * 2,
          tileId,
          tint,
          edgeMask,
        });
      }
    }
  }

  pushCanopyCards(heroCells, heroCols, heroCards, true);
  pushCanopyCards(distantCells, distCols, distantCards, false);

  // Interleave shuffle so treeCardLod density scaling reduces evenly without holes
  function shuffleList(arr, seed) {
    const sr = kt_makeRng(seed);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(sr() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
  }
  shuffleList(heroCards, 5519);
  shuffleList(distantCards, 6673);

  const initPreset = kt_resolvePreset(null, envConfig);
  const initLod = kt_clamp(Number.isFinite(initPreset.treeCardLod) ? initPreset.treeCardLod : 1.0, 0.35, 1.35);

  const heroMat = kt_makeCanopyMaterial(atlases, wind, envConfig, {
    cacheKey: 'kt-canopy-hero-v1',
    castShadow: true,
    maxDist: 165.0 * Math.max(0.75, initLod),
    windStrength: 0.24,
    windStiffness: 0.44,
    windFlutter: 0.46,
  });
  const distMat = kt_makeCanopyMaterial(atlases, wind, envConfig, {
    cacheKey: 'kt-canopy-dist-v1',
    castShadow: false,
    maxDist: 280.0,
    windStrength: 0.20,
    windStiffness: 0.50,
    windFlutter: 0.36,
  });

  function makeCanopyBatch(name, cards, matObj, castShadow) {
    const count = cards.length;
    const geo = kt_buildCanopyRosetteGeometry();
    const mesh = new THREE.InstancedMesh(geo, matObj.material, Math.max(1, count));
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.userData.noNormalInk = true;
    if (castShadow && matObj.depthMaterial) {
      mesh.customDepthMaterial = matObj.depthMaterial;
    }

    const uvRects = new Float32Array(Math.max(1, count) * 4);
    const edgeMasks = new Float32Array(Math.max(1, count));
    const phases = new Float32Array(Math.max(1, count));
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const it = cards[i];
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(it.rx, it.ry, it.yaw);
      dummy.scale.set(it.sx, it.sy, it.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      col.setHex(it.tint, THREE.SRGBColorSpace);
      mesh.setColorAt(i, col);

      const tile = atlases && typeof atlases.getCanopyTileUV === 'function'
        ? atlases.getCanopyTileUV(it.tileId)
        : { uMin: 0, vMin: 0, uMax: 0.5, vMax: 0.5 };
      uvRects[i * 4] = tile.uMin;
      uvRects[i * 4 + 1] = tile.vMin;
      uvRects[i * 4 + 2] = tile.uMax - tile.uMin;
      uvRects[i * 4 + 3] = tile.vMax - tile.vMin;
      edgeMasks[i] = it.edgeMask;
      phases[i] = (i * 0.6180339887) % 1;
    }

    geo.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(uvRects, 4));
    geo.setAttribute('aEdgeMask', new THREE.InstancedBufferAttribute(edgeMasks, 1));
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.count = count;

    return { mesh, maxCount: count, matObj };
  }

  const heroBatch = makeCanopyBatch('tree-canopy-hero', heroCards, heroMat, true);
  const distBatch = makeCanopyBatch('tree-canopy-distant', distantCards, distMat, false);
  group.add(heroBatch.mesh, distBatch.mesh);

  // Trunk root-flare buttress InstancedMesh (1 draw call across all ground-level trees)
  const rootGeo = kt_buildRootFlareGeometry();
  const rootMat = kt_makeRootBarkMaterial(atlases, envConfig);
  const rootMesh = new THREE.InstancedMesh(rootGeo, rootMat, Math.max(1, trunkFlares.length));
  rootMesh.name = 'tree-trunk-root-flares';
  rootMesh.castShadow = true;
  rootMesh.receiveShadow = true;
  rootMesh.frustumCulled = false;

  {
    const dummy = new THREE.Object3D();
    for (let i = 0; i < trunkFlares.length; i++) {
      const tf = trunkFlares[i];
      dummy.position.set(tf.x, tf.y, tf.z);
      dummy.rotation.set(0, 0, tf.yaw);
      dummy.scale.set(tf.r, tf.r, kt_clamp(0.85 + tf.r * 0.65, 0.9, 1.75));
      dummy.updateMatrix();
      rootMesh.setMatrixAt(i, dummy.matrix);
    }
    rootMesh.instanceMatrix.needsUpdate = true;
    rootMesh.count = trunkFlares.length;
  }
  group.add(rootMesh);

  const enhancedTrunks = kt_enhanceExistingTrunks(scene, atlases, envConfig);
  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  const stats = {
    drawCalls: 3,
    heroCanopyMax: heroBatch.maxCount,
    distantCanopyMax: distBatch.maxCount,
    activeCanopyInstances: heroBatch.maxCount + distBatch.maxCount,
    rootFlareInstances: trunkFlares.length,
    enhancedTrunkMeshes: enhancedTrunks,
    suppressedLegacyCanopies: suppressedLegacyCount,
    trunkBases: trunkFlares,
  };

  function setQuality(presetOrName) {
    const preset = kt_resolvePreset(presetOrName, envConfig);
    const lod = kt_clamp(Number.isFinite(preset.treeCardLod) ? preset.treeCardLod : 1.0, 0.35, 1.35);
    const heroRatio = kt_clamp(0.28 + lod * 0.62, 0.38, 1.0);
    const distRatio = kt_clamp(lod * 0.85, 0.25, 1.0);

    heroBatch.mesh.count = heroBatch.maxCount === 0 ? 0 : Math.max(1, Math.min(heroBatch.maxCount, Math.round(heroBatch.maxCount * heroRatio)));
    distBatch.mesh.count = distBatch.maxCount === 0 ? 0 : Math.max(1, Math.min(distBatch.maxCount, Math.round(distBatch.maxCount * distRatio)));
    heroBatch.matObj.uniforms.maxDistU.value = 115 + 60 * lod;
    distBatch.matObj.uniforms.maxDistU.value = 195 + 75 * lod;
    stats.activeCanopyInstances = heroBatch.mesh.count + distBatch.mesh.count;
  }

  setQuality(initPreset);

  const todSample = typeof THREE !== 'undefined' ? {
    horizon: new THREE.Color(),
    zenith: new THREE.Color(),
    fog: new THREE.Color(),
    sunColor: new THREE.Color(),
    ambientColor: new THREE.Color(),
    ambientGround: new THREE.Color(),
  } : null;

  function update(time, camPos) {
    if (camPos) {
      const cx = Array.isArray(camPos) ? camPos[0] : camPos.x;
      const cy = Array.isArray(camPos) ? camPos[1] : camPos.y;
      const cz = Array.isArray(camPos) ? camPos[2] : camPos.z;
      heroBatch.matObj.uniforms.camPosU.value.set(cx, cy, cz);
      distBatch.matObj.uniforms.camPosU.value.set(cx, cy, cz);
    }
    if (envConfig && typeof envConfig.sampleTod === 'function' && todSample) {
      const s = envConfig.sampleTod(envConfig.tod, todSample);
      const elev = Number.isFinite(s.sunElev) ? s.sunElev : 0.45;
      const az = Number.isFinite(s.sunAz) ? s.sunAz : 0.42;
      const sx = Math.cos(az) * Math.cos(elev);
      const sy = Math.sin(az) * Math.cos(elev);
      const sz = Math.sin(elev);
      const dayScale = kt_clamp(1.0 - (s.night || 0) * 0.85, 0.12, 1.25) *
        ((envConfig.painterly && Number.isFinite(envConfig.painterly.sunWarmth)) ? envConfig.painterly.sunWarmth : 1.05);
      const sss = (envConfig.painterly && Number.isFinite(envConfig.painterly.sssStrength))
        ? envConfig.painterly.sssStrength
        : 0.62;
      for (const b of [heroBatch, distBatch]) {
        b.matObj.uniforms.sunDirU.value.set(sx, sy, sz).normalize();
        b.matObj.uniforms.sunLightU.value = dayScale;
        b.matObj.uniforms.sssU.value = sss;
      }
    }
  }

  return {
    group,
    update,
    setQuality,
    suppressLegacyCanopies,
    stats,
  };
}
