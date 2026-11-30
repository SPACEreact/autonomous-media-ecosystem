// Weather and night for roam mode, all cheap: one GPU-animated rain mesh, one
// splash point cloud, a few puddle decals, an overcast shell, a star dome and a
// moon. Presets blend smoothly (about 6 s); time of day is layered on top of
// town.js setTimeOfDay so the painted dusk palette stays the same.
import * as THREE from 'three';
import { detailUniforms } from './detail.js?v=mx379oew';

export const PRESETS = {
  clear:   { cloud: 0.05, rain: 0, fog: 0, haze: 0, wind: 1.0, storm: 0 },
  haze:    { cloud: 0.15, rain: 0, fog: 0.25, haze: 1, wind: 1.5, storm: 0 },      // loo: hot dusty summer afternoon
  cloudy:  { cloud: 0.8, rain: 0, fog: 0.1, haze: 0, wind: 1.4, storm: 0 },
  drizzle: { cloud: 0.85, rain: 0.35, fog: 0.15, haze: 0, wind: 1.2, storm: 0 },
  monsoon: { cloud: 1, rain: 1, fog: 0.3, haze: 0, wind: 2.4, storm: 1 },
  fog:     { cloud: 0.45, rain: 0, fog: 1, haze: 0, wind: 0.3, storm: 0 },         // winter morning
};
export const ORDER = ['clear', 'haze', 'cloudy', 'drizzle', 'monsoon', 'fog'];

const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const C = (h) => new THREE.Color(h);

function rainMesh(N = 2600, box = [36, 22, 36]) {
  const g = new THREE.BufferGeometry();
  const seed = new Float32Array(N * 2 * 4);
  for (let i = 0; i < N; i++) {
    const x = Math.random(), y = Math.random(), z = Math.random();
    seed.set([x, y, z, 0, x, y, z, 1], i * 8);                      // head and tail of one streak
  }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { time: { value: 0 }, center: { value: new THREE.Vector3() }, box: { value: new THREE.Vector3(...box) }, wind: { value: 1 }, amount: { value: 0 }, col: { value: C('#c9d6e2') }, roofMap: { value: null }, roofVP: { value: new THREE.Matrix4() }, roofOn: { value: 0 } },
    vertexShader: `attribute vec4 seed; uniform float time, wind, amount; uniform vec3 center, box; varying float vA;
      uniform sampler2D roofMap; uniform mat4 roofVP; uniform float roofOn;
      float roofAt(vec2 xz){ if(roofOn<.5) return -50.; vec2 uv=(roofVP*vec4(xz.x,0.,xz.y,1.)).xy*.5+.5;
        if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) return -50.; vec4 r=texture2D(roofMap, uv); return r.g>.5 ? r.r : -50.; }
      void main(){ float sp=11.; vec3 vel=vec3(wind*1.6, -sp, wind*0.5);
        vec3 p=seed.xyz*box + vel*time;
        p=mod(p - (center - box*.5), box) + (center - box*.5);
        p -= vel*0.045*seed.w;                                    // tail of the streak
        vA = step(fract(seed.x*91.7+seed.z*13.3), amount);
        if(p.y < roofAt(p.xz) + 0.03) vA = 0.;                       // under a roof, awning or canopy: no rain
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: 'uniform vec3 col; uniform float amount; varying float vA; void main(){ if(vA<0.5) discard; gl_FragColor=vec4(col,0.55); }',
  });
  const m = new THREE.LineSegments(g, mat); m.frustumCulled = false; m.renderOrder = 5;
  return m;
}

function splashes(N = 260) {
  const g = new THREE.BufferGeometry();
  const s = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) s[i] = Math.random();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  g.setAttribute('seed', new THREE.BufferAttribute(s, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, center: { value: new THREE.Vector3() }, amount: { value: 0 }, roofMap: { value: null }, roofVP: { value: new THREE.Matrix4() }, roofOn: { value: 0 } },
    vertexShader: `attribute vec3 seed; uniform float time, amount; uniform vec3 center; varying float vA;
      uniform sampler2D roofMap; uniform mat4 roofVP; uniform float roofOn;
      float roofAt(vec2 xz){ if(roofOn<.5) return -50.; vec2 uv=(roofVP*vec4(xz.x,0.,xz.y,1.)).xy*.5+.5;
        if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) return -50.; vec4 r=texture2D(roofMap, uv); return r.g>.5 ? r.r : -50.; }
      void main(){ float ph=fract(time*1.7+seed.z*9.); vec2 cell=floor(time*1.7+seed.z*9.)*vec2(0.37,0.71);
        vec2 xz=(fract(seed.xy+cell)-.5)*18.;
        vec2 wxz=center.xz+xz; float top=roofOn>.5 ? roofAt(wxz) : center.y;   // land on whatever the rain hits first
        vec3 p=vec3(wxz.x, top+0.02+ph*0.06, wxz.y);
        vA=(1.-ph)*step(seed.x, amount)*step(-40., top);
        vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(mix(1.,3.,ph)*36./max(-mv.z,1.),1.,5.); }`,   // a few pixels at most: we render at pixel-art size
    fragmentShader: 'varying float vA; void main(){ float d=length(gl_PointCoord-.5); if(vA<0.05||d>.5||d<.22) discard; gl_FragColor=vec4(0.86,0.9,0.95,vA*0.7); }',
  });
  const p = new THREE.Points(g, mat); p.frustumCulled = false; return p;
}

function starDome() {
  const N = 700, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const u = Math.random(), v = Math.random() * 0.9 + 0.1, th = u * Math.PI * 2, ph = Math.acos(v);
    pos.set([Math.cos(th) * Math.sin(ph) * 270, Math.cos(ph) * 270, Math.sin(th) * Math.sin(ph) * 270], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: '#f4efe0', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  p.frustumCulled = false; return p;
}

function puddleTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 4, 32, 32, 31);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.75, 'rgba(255,255,255,0.9)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.beginPath(); g.ellipse(32, 32, 31, 22, 0.3, 0, 7); g.fill();
  return new THREE.CanvasTexture(c);
}

// Roof map: the top surface around the camera seen from straight above (world height in a float
// target), so rain stops at roofs, awnings and canopies and splashes land on whatever is on top.
function makeRoofMap(renderer, scene, hide, S = 40, R = 256) {
  const rt = new THREE.WebGLRenderTarget(R, R, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
  const cam = new THREE.OrthographicCamera(-S / 2, S / 2, S / 2, -S / 2, 0.1, 150); cam.up.set(0, 0, -1);
  const mat = new THREE.ShaderMaterial({
    vertexShader: `varying float vY; void main(){ vec4 w=vec4(position,1.);
      #ifdef USE_INSTANCING
        w=instanceMatrix*w;
      #endif
      w=modelMatrix*w; vY=w.y; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: 'varying float vY; void main(){ gl_FragColor=vec4(vY,1.,0.,1.); }',   // r: height, g: covered
    side: THREE.DoubleSide,
  });
  const vp = new THREE.Matrix4(), last = new THREE.Vector3(1e9, 0, 0), prevClear = new THREE.Color();
  let lastT = -1;
  return {
    tex: rt.texture, vp,
    update(t, camera) {
      if (t - lastT < 0.5 && last.distanceToSquared(camera.position) < 4) return;
      lastT = t; last.copy(camera.position);
      const x = Math.round(camera.position.x), z = Math.round(camera.position.z);
      cam.position.set(x, camera.position.y + 60, z); cam.lookAt(x, camera.position.y - 100, z); cam.updateMatrixWorld();
      vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      const vis = hide.map((o) => o.visible); hide.forEach((o) => { o.visible = false; });
      const ov = scene.overrideMaterial, bg = scene.background, a = renderer.getClearAlpha(), prevRT = renderer.getRenderTarget(), shadow = renderer.shadowMap.autoUpdate;
      renderer.getClearColor(prevClear);
      scene.overrideMaterial = mat; scene.background = null; renderer.setClearColor(0x000000, 0); renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(prevRT);
      renderer.shadowMap.autoUpdate = shadow; scene.overrideMaterial = ov; scene.background = bg; renderer.setClearColor(prevClear, a);
      hide.forEach((o, i) => { o.visible = vis[i]; });
    },
  };
}

export function makeWeather(scene, { sun, hemi, bounce, post, life, water, puddleSpots = [], renderer = null }) {
  const cur = { ...PRESETS.clear }, tgt = { ...PRESETS.clear };
  let wet = 0, flash = 0, nextBolt = 8, name = 'clear';
  const rain = rainMesh(); scene.add(rain);
  const splash = splashes(); scene.add(splash);
  const stars = starDome(); scene.add(stars);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(5, 20), new THREE.MeshBasicMaterial({ color: '#f3ead2', fog: false, transparent: true, opacity: 0 }));
  scene.add(moon);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(285, 16, 8), new THREE.MeshBasicMaterial({ color: '#9aa0a6', side: THREE.BackSide, fog: false, transparent: true, opacity: 0, depthWrite: false }));
  shell.position.set(0, -20, -10); scene.add(shell);
  // with a renderer the rain knows about roofs (stage shots without one keep open-sky rain)
  const roof = renderer ? makeRoofMap(renderer, scene, [rain, splash, stars, moon, shell]) : null;
  if (roof) for (const m of [rain.material, splash.material]) { m.uniforms.roofMap.value = roof.tex; m.uniforms.roofVP.value = roof.vp; m.uniforms.roofOn.value = 1; }
  // puddles: flat sky-tinted decals that appear as the lane gets wet
  const ptex = puddleTex();
  const rippleTime={value:0}, rippleRain={value:0};
  const puddles = puddleSpots.map(([x, y, z, s]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s * 0.7), new THREE.MeshBasicMaterial({ map: ptex, transparent: true, opacity: 0, depthWrite: false, color: '#b8c2cc' }));
    m.material.onBeforeCompile = shader => {
      shader.uniforms.kgPuddleTime=rippleTime;
      shader.uniforms.kgPuddleRain=rippleRain;
      shader.uniforms.kgPuddleSeed={value:x*.39+z*.62};
      shader.fragmentShader='uniform float kgPuddleTime, kgPuddleRain, kgPuddleSeed;\n'+
        shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          for(int i=0;i<3;i++){
            float off=kgPuddleSeed+float(i)*2.13;
            float phase=fract(kgPuddleTime*1.08+off);
            float stepId=floor(kgPuddleTime*1.08+off);
            vec2 hit=vec2(fract(sin(stepId*17.2+off)*5531.54),fract(sin(stepId*7.4+off)*3951.32))*.47+.265;
            vec2 uv=(vMapUv-hit)*vec2(1.,.7);
            float ring=1.-smoothstep(.004,.013,abs(length(uv)-phase*.21));
            diffuseColor.rgb+=vec3(.16,.19,.22)*ring*(1.-phase)*kgPuddleRain;
          }
        `);
    };
    m.rotation.x = -Math.PI / 2; m.rotation.z = (x * 7.3) % 3; m.position.set(x, y + 0.015, z); m.renderOrder = 2; scene.add(m); return m;
  });
  // ground-level materials darken when wet (lane, ground, steps, platforms)
  const wetMats = new Map();
  scene.updateMatrixWorld(true);
  const bb = new THREE.Box3();
  scene.traverse((m) => {
    if (!m.isMesh || Array.isArray(m.material) || !m.material.color || m.material.fog === false) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    bb.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
    const s = bb.getSize(new THREE.Vector3());
    if (s.y < 0.7 && bb.max.y < 1.3 && s.x * s.z > 1.5 && !m.userData.water && !wetMats.has(m.material)) wetMats.set(m.material, m.material.color.clone());
  });

  // lighting as setTimeOfDay left it; weather rebuilds on top of this every frame
  const base = {};
  const capture = () => Object.assign(base, {
    fogCol: scene.fog.color.clone(), fogNear: scene.fog.near, fogFar: scene.fog.far,
    sunI: sun.intensity, sunC: sun.color.clone(), sunP: sun.position.clone(),
    hemiI: hemi.intensity, hemiC: hemi.color.clone(), hemiG: hemi.groundColor.clone(), bounceI: bounce.intensity,
  });
  capture();
  return {
    capture,
    setWet(v) { wet = Math.min(1, Math.max(0, v)); },          // shots and look rigs that start mid-storm
    get name() { return name; },
    get state() { return { ...cur, wet }; },
    set(n) { if (PRESETS[n]) { name = n; Object.assign(tgt, PRESETS[n]); } },
    triggerBolt(delay = 1.6) { flash = 1; nextBolt = Math.max(nextBolt, 2); this.onBolt?.(delay); },
    // call after setTimeOfDay(); hours may run past dusk into night
    update(t, dt, hours, camera, groundY = 0) {
      const k = Math.min(1, dt / 6);
      for (const key in cur) cur[key] += (tgt[key] - cur[key]) * k;
      wet = Math.min(1, Math.max(0, wet + (cur.rain > 0.1 ? dt * 0.08 * cur.rain : -dt * 0.012)));
      const night = Math.max(ss(18.25, 19.35, hours), 1 - ss(4.75, 5.85, hours));
      const moonOn = Math.max(ss(18.55, 19.6, hours), 1 - ss(4.5, 5.5, hours));

      // restore the time-of-day base, then layer weather and night on it
      const fog = scene.fog;
      fog.color.copy(base.fogCol); fog.near = base.fogNear; fog.far = base.fogFar;
      sun.intensity = base.sunI; sun.color.copy(base.sunC); sun.position.copy(base.sunP).add(sun.target.position);   // sunP is captured with the target at the origin
      hemi.intensity = base.hemiI; hemi.color.copy(base.hemiC); hemi.groundColor.copy(base.hemiG);
      const overcast = C('#8e959c').lerp(C('#585c62'), cur.storm * 0.65);
      fog.color.lerp(overcast, cur.cloud * 0.6).lerp(C('#cfd3d6'), cur.fog * 0.8).lerp(C('#d9b47e'), cur.haze * 0.5).lerp(C('#141a2e'), night * 0.72);
      fog.near = THREE.MathUtils.lerp(fog.near, 3, Math.max(cur.fog, cur.rain * 0.6));
      fog.far = THREE.MathUtils.lerp(fog.far, 38, Math.max(cur.fog, cur.rain * 0.55, cur.haze * 0.4));
      scene.background = fog.color;
      shell.material.color.copy(overcast).lerp(C('#1a2033'), night);
      shell.material.opacity = Math.min(0.88, cur.cloud * 0.80 + cur.fog * 0.30 + cur.haze * 0.24);
      shell.visible = shell.material.opacity > 0.01;
      if (cur.haze > 0.01) shell.material.color.lerp(C('#e2c08a'), cur.haze * (1 - night));
      stars.material.opacity = night * (1 - cur.cloud * 0.95) * (1 - cur.fog * 0.8);
      stars.visible = stars.material.opacity > 0.01;
      stars.position.copy(camera.position);
      // moon: high in the east-south sky at night
      moon.material.opacity = night * (1 - cur.cloud * 0.9);
      moon.visible = moon.material.opacity > 0.01;
      moon.position.set(camera.position.x - 120, camera.position.y + 150, camera.position.z - 140); moon.lookAt(camera.position);

      // light: only shift directional position to moon after daylight sun intensity fades out
      const cloudDim = 1 - 0.78 * cur.cloud - 0.35 * cur.fog;
      sun.intensity *= Math.max(0.12, cloudDim) * (1 - night);
      sun.intensity += moonOn * 0.36 * (1 - cur.cloud * 0.7);
      if (moonOn > 0.01) {
        sun.color.lerp(C('#8fa4e0'), moonOn);
        if (base.sunI < 0.02 || moonOn > 0.35) {
          sun.position.copy(sun.target.position).add(new THREE.Vector3(-40, 70, -30));
        }
      }
      hemi.intensity *= (1 + 0.3 * cur.cloud) * (1 - night * 0.5);           // night keeps a dark-slate floor
      hemi.color.lerp(C('#a9b0b8'), cur.cloud * 0.7).lerp(C('#2e3d6e'), night);
      hemi.groundColor.lerp(C('#1c1410'), night * 0.8);
      bounce.intensity = base.bounceI * (1 - 0.7 * cur.cloud) * (1 - night * 0.85);

      // lightning in a storm: double flicker, then thunder via the audio hook
      if (cur.storm > 0.5 && t > nextBolt) { flash = 1; nextBolt = t + 6 + Math.random() * 9; this.onBolt?.(1.2 + Math.random() * 2.5); }
      flash = Math.max(0, flash - dt * 3.2);
      const fl = flash > 0.5 ? flash : flash * (0.5 + 0.5 * Math.sin(t * 60));
      post.uniforms.flash.value = fl * 0.5;
      hemi.intensity += fl * 3;

      // post grade
      post.uniforms.sat.value = 1.3 - 0.35 * cur.cloud - 0.3 * cur.fog - 0.15 * night;
      post.uniforms.grade.value.set(1.05 + 0.06 * cur.haze - 0.12 * night, 1.0 - 0.04 * cur.cloud - 0.08 * night, 0.9 + 0.1 * cur.cloud + 0.06 * cur.fog + 0.25 * night);
      post.uniforms.bloom.value = 0.55 + 0.45 * night;
      post.uniforms.rays.value = 0.5 * (1 - cur.cloud) * (1 - night) + 0.6 * cur.fog * (1 - night);

      // rain, splashes, wet ground, puddles
      rain.material.uniforms.time.value = t; rain.material.uniforms.amount.value = cur.rain;
      rain.material.uniforms.wind.value = cur.wind; rain.material.uniforms.center.value.copy(camera.position);
      rain.material.uniforms.col.value.set(night > 0.5 ? '#b4c2d6' : '#d8e2ec');   // streaks catch the lamps at night
      rain.visible = cur.rain > 0.01;
      splash.material.uniforms.time.value = t; splash.material.uniforms.amount.value = cur.rain;
      splash.material.uniforms.center.value.set(camera.position.x, groundY, camera.position.z);
      splash.visible = cur.rain > 0.01;
      if (roof && cur.rain > 0.01) roof.update(t, camera);
      for (const [m, c] of wetMats) m.color.copy(c).multiplyScalar(1 - 0.32 * wet);
      detailUniforms.kgWet.value = wet; detailUniforms.kgSky.value.copy(fog.color).lerp(C('#ffffff'), 0.2 * (1 - night));
      rippleTime.value=t; rippleRain.value=cur.rain;
      for (const p of puddles) { const op = ss(0.3, 0.9, wet) * 0.75; p.visible = wet > 0.3 && op > 0.01; p.material.opacity = op; p.material.color.copy(fog.color).lerp(C('#ffffff'), 0.25); }

      // the life layer: wind strength, kites stay in when it rains
      if (life) {
        life.wind = cur.wind;
        for (const kt of life.kites) { const v = cur.rain < 0.2 && cur.fog < 0.6; kt.g.visible = v; kt.line.visible = v; }
        for (const b of life.birds) b.b.visible = cur.rain < 0.5 && night < 0.5;
      }
      if (water) water.update(t, { scene, sun, rain: cur.rain, night, sky: fog.color.clone().lerp(C('#ffffff'), 0.15), hours });
      return { night, wet };
    },
  };
}
