// River water that reads as water at pixel scale, with no extra render pass:
// downstream directional flow ribbons, boat/causeway wake foam, gentle swell in
// the vertices, two scrolling ripple layers for the normal, fresnel blend,
// quantised sun/moon glint path, ghat step foam, and drifting evening diyas.
import * as THREE from 'three';

const VERT = `uniform float time, flow; varying vec3 vW; varying float vSwell;
  void main(){ vec4 w=modelMatrix*vec4(position,1.);
    float ph=w.x*0.26-time*0.42*flow;
    float s=sin(ph)*0.018+sin(w.z*0.42-time*0.54+w.x*0.14)*0.012;
    w.y+=s; vSwell=s; vW=w.xyz;
    gl_Position=projectionMatrix*viewMatrix*w; }`;

const FRAG = `uniform float time, flow, rain, night, shoreZ; uniform vec3 deep, shallow, skyCol, sunDir, sunCol, fogColor; uniform float fogNear, fogFar;
  varying vec3 vW; varying float vSwell;
  float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
  float rip(vec2 p){ return n(p)*0.55+n(p*2.3+7.)*0.3+n(p*5.1+19.)*0.15; }
  // cell edges of a drifting Voronoi: the bright net sunlight makes in shallow water
  float net(vec2 p){ vec2 i=floor(p), f=fract(p); float d1=8., d2=8.;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), o=vec2(h(i+g),h(i+g+5.3));
      o=0.5+0.4*sin(time*0.45+6.28*o); float d=length(g+o-f); if(d<d1){d2=d1;d1=d;} else if(d<d2) d2=d; }
    return d2-d1; }
  float obstacleFoam(vec2 p, vec2 c, vec2 rad){
    vec2 q=p-c;
    float d=length(q/rad);
    float dr=(d-1.08)*4.2;
    float ring=exp(-(dr*dr))*0.24;
    float trail=smoothstep(-0.2,3.8,q.x)*smoothstep(rad.y*1.75,0.,abs(q.y))*(0.45+0.35*sin(p.x*1.8-time*0.85*flow))*0.20;
    return clamp(ring+trail, 0., 0.28);
  }
  void main(){
    vec2 p=vW.xz;
    // calm peaceful downstream flow (+x); monsoon increases speed gently
    float fl=time*flow*0.32;
    vec2 a=p*vec2(0.9,3.0)-vec2(fl*0.75, sin(p.x*0.08)*0.10);
    vec2 b=p*vec2(2.1,5.4)-vec2(fl*1.45, fl*0.06);
    float e=0.055;
    float gx=(rip(a+vec2(e,0))-rip(a-vec2(e,0)))*0.65+(rip(b+vec2(e,0))-rip(b-vec2(e,0)))*0.35;
    float gz=(rip(a+vec2(0,e))-rip(a-vec2(0,e)))*0.65+(rip(b+vec2(0,e))-rip(b-vec2(0,e)))*0.35;
    // rain: gentle small concentric rings
    float ring=0.;
    if(rain>0.){ vec2 q=p*2.1-vec2(fl*0.25,0.); vec2 id=floor(q); vec2 f=fract(q)-.5; float ph=fract(time*0.7+h(id)*7.);
      vec2 c=vec2(h(id+3.),h(id+9.))-.5; float d=length(f-c*0.45); ring=smoothstep(0.035,0.0,abs(d-ph*0.42))*(1.-ph)*step(h(id+1.),rain)*0.65; }
    vec3 N=normalize(vec3(-gx*1.25-ring*0.4, 1., -gz*1.25));
    vec3 V=normalize(cameraPosition-vW);
    float fres=pow(1.-max(dot(N,V),0.),4.5)*0.52+0.04;
    vec3 base=mix(shallow,deep,smoothstep(0.,14.,shoreZ-vW.z));
    vec3 col=mix(base,skyCol,fres);
    // the far bank's trees darken the water band beneath them
    col*=1.-0.36*smoothstep(-66.,-86.,vW.z)*(1.-night);
    // dual-lobe glint: warm sun shimmer path leading across fine ripples + crisp sparkle
    vec3 Hh=normalize(sunDir+V);
    float ndh=max(dot(N,Hh),0.);
    float broadGlint=pow(ndh,38.)*0.20;
    float tightGlint=smoothstep(0.08,0.85,pow(ndh,260.))*1.45;
    col+=sunCol*(broadGlint+tightGlint);
    // delicate current sheen tinted uniformly from river & sky palette
    vec3 foamTint=mix(mix(shallow,skyCol,0.52),vec3(0.88,0.87,0.83),0.22*(1.-night));
    float streak=n(p*vec2(0.28,2.6)-vec2(fl*0.85,0.))*n(p*vec2(0.75,4.2)-vec2(fl*1.35,0.08));
    float flowLine=smoothstep(0.40,0.68,streak)*(0.14+0.08*rain);
    col=mix(col,foamTint,flowLine*(1.-night*0.65));
    // subtle wet-bank darkening + soft feathered shoreline lap & eddies around boats and causeway
    float sh=shoreZ-vW.z;
    col*=1.-0.16*smoothstep(0.9,0.,sh);
    float shore=smoothstep(0.75,0.,sh)*smoothstep(0.42,0.78,n(p*vec2(2.6,5.8)-vec2(fl*0.9,0.)))*0.45;
    float obs=obstacleFoam(p,vec2(-13.,-49.),vec2(1.45,0.9))+obstacleFoam(p,vec2(-5.,-48.),vec2(1.45,0.9))+obstacleFoam(p,vec2(3.,-52.),vec2(1.45,0.9));
    float causeway=smoothstep(1.3,0.35,abs(p.x-14.-sin(-p.y*0.35)*0.9))*step(-85.,p.y)*step(p.y,-43.)*smoothstep(0.44,0.76,n(p*vec2(1.8,3.8)-vec2(fl*0.95,0.)))*0.28;
    float allFoam=clamp(shore+obs+causeway, 0., 0.52);
    col=mix(col,foamTint,allFoam);
    // light net, only in the shallows by the ghat and only while the sun is up
    if(sh<9. && night<0.9){ float l=(1.-smoothstep(0.02,0.09,net(p*vec2(1.7,2.3)-vec2(fl*0.20,0.)+vec2(gx,gz)*1.5)))*smoothstep(0.35,0.65,n(p*0.35-vec2(fl*0.08,0.)));
      col+=smoothstep(0.15,0.75,l)*sunCol*0.18*smoothstep(9.,1.,sh)*(1.-night)*(1.-rain*0.7); }
    col+=ring*0.18;
    col+=vSwell*0.8;
    float fg=smoothstep(fogNear,fogFar,length(cameraPosition-vW));
    gl_FragColor=vec4(mix(col,fogColor,fg),1.);
    #include <colorspace_fragment>
  }`;

function buildDiyas(parent) {
  const N = 18;
  const g = new THREE.Group();
  g.name = 'river_diyas';
  g.userData.keep = true;
  g.userData.noBake = true;
  const leaf = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.14, 0.015, 7), new THREE.MeshToonMaterial({ color: '#3b6428' }), N);
  const bowl = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.075, 0.045, 0.04, 7), new THREE.MeshToonMaterial({ color: '#9c5230' }), N);
  const flame = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.032, 0.09, 5),
    new THREE.MeshBasicMaterial({ color: '#ffcc55', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }),
    N,
  );
  for (const m of [leaf, bowl, flame]) {
    m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false;
    m.userData.keep = true; m.userData.noBake = true;
    g.add(m);
  }
  const seeds = Array.from({ length: N }, (_, i) => ({
    x0: -34 + (i / N) * 68 + ((i * 7) % 5) * 0.4,
    z0: -43.6 - ((i * 13) % 10) * 0.55,
    ph: i * 1.73,
    spd: 0.26 + (i % 4) * 0.05,
  }));
  if (parent) parent.add(g);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), sf = new THREE.Vector3(), pos = new THREE.Vector3();
  const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  return {
    group: g,
    update(t, flow, hours, night) {
      const visK = Math.max(ss(16.2, 17.2, hours), 1 - ss(5.6, 6.6, hours), night);
      g.visible = visK > 0.01;
      if (!g.visible) return;
      flame.material.opacity = 0.95 * visK;
      sc.setScalar(visK);
      for (let i = 0; i < N; i++) {
        const d = seeds[i];
        const x = ((d.x0 + t * d.spd * flow + 36) % 72) - 36;
        const z = d.z0 + Math.sin(t * 0.35 + d.ph) * 0.35;
        const y = -1.09 + Math.sin(x * 0.26 - t * 0.42 * flow) * 0.018 + Math.sin(z * 0.42 - t * 0.54 + x * 0.14) * 0.012;
        q.setFromEuler(new THREE.Euler(Math.sin(t * 1.3 + d.ph) * 0.05, t * 0.2 + d.ph, Math.cos(t * 1.1 + d.ph) * 0.05));
        pos.set(x, y, z);
        m4.compose(pos, q, sc); leaf.setMatrixAt(i, m4);
        pos.set(x, y + 0.025 * visK, z); m4.compose(pos, q, sc); bowl.setMatrixAt(i, m4);
        const fH = (0.85 + 0.3 * Math.sin(t * 14 + d.ph * 2)) * visK;
        pos.set(x, y + 0.075 * visK, z); sf.set(visK, fH, visK); m4.compose(pos, q, sf); flame.setMatrixAt(i, m4);
      }
      leaf.instanceMatrix.needsUpdate = true;
      bowl.instanceMatrix.needsUpdate = true;
      flame.instanceMatrix.needsUpdate = true;
    },
  };
}

const WATER_NIGHT_DEEP = new THREE.Color('#0d1924');
const WATER_NIGHT_SHALLOW = new THREE.Color('#182830');
const WATER_RAIN_TINT = new THREE.Color('#3e4e4a');

export function makeWater(old, scene = null) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 }, flow: { value: 1 }, rain: { value: 0 }, night: { value: 0 }, shoreZ: { value: -42.2 },
      deep: { value: new THREE.Color('#2f5a5a') }, shallow: { value: new THREE.Color('#6e8a6a') },
      skyCol: { value: new THREE.Color('#e9b9a0') }, sunDir: { value: new THREE.Vector3(1, 0.3, 0).normalize() },
      sunCol: { value: new THREE.Color('#ffd9a0') }, fogColor: { value: new THREE.Color('#e7b9a4') },
      fogNear: { value: 60 }, fogFar: { value: 260 },
    },
    vertexShader: VERT, fragmentShader: FRAG,
  });
  if (old) {
    const prm = old.geometry.parameters || { width: 240, height: 60 };
    old.geometry = new THREE.PlaneGeometry(prm.width, prm.height, 240, 48);
    old.material = mat;
  }
  const diyas = buildDiyas(scene);
  return {
    mat,
    diyasGroup: diyas.group,
    update(t, { scene: sc, sun, rain = 0, night = 0, sky, hours = 12 }) {
      const u = mat.uniforms;
      const flow = 1.0 + rain * 0.85;
      u.time.value = t; u.flow.value = flow; u.rain.value = rain; u.night.value = night;
      u.sunDir.value.copy(sun.position).sub(sun.target.position).normalize();
      u.sunCol.value.copy(sun.color).multiplyScalar(Math.min(1.2, sun.intensity / 2.5));
      if (sc?.fog) { u.fogColor.value.copy(sc.fog.color); u.fogNear.value = sc.fog.near; u.fogFar.value = sc.fog.far; }
      if (sky) u.skyCol.value.copy(sky);
      u.deep.value.set('#19404d').lerp(WATER_NIGHT_DEEP, night).lerp(WATER_RAIN_TINT, rain * 0.5);
      u.shallow.value.set('#356d6a').lerp(WATER_NIGHT_SHALLOW, night);
      diyas.update(t, flow, hours, night);
    },
  };
}
