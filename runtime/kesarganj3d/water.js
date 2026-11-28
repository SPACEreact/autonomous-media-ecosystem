// River water that reads as water at pixel scale, with no extra render pass:
// gentle swell in the vertices, two scrolling ripple layers for the normal, a
// fresnel blend from deep silty green to the sky colour, a quantised sun (or moon)
// glint path, foam where it laps the ghat steps, and rain rings when it rains.
import * as THREE from 'three';

const VERT = `uniform float time; varying vec3 vW; varying float vSwell;
  void main(){ vec4 w=modelMatrix*vec4(position,1.);
    float s=sin(w.x*0.35+time*0.9)*0.035+sin(w.z*0.5-time*1.3+w.x*0.2)*0.025; w.y+=s; vSwell=s; vW=w.xyz;
    gl_Position=projectionMatrix*viewMatrix*w; }`;

const FRAG = `uniform float time, rain, night, shoreZ; uniform vec3 deep, shallow, skyCol, sunDir, sunCol, fogColor; uniform float fogNear, fogFar;
  varying vec3 vW; varying float vSwell;
  float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
  float rip(vec2 p){ return n(p)*0.6+n(p*2.3+7.)*0.4; }
  // cell edges of a drifting Voronoi: the bright net sunlight makes in shallow water
  float net(vec2 p){ vec2 i=floor(p), f=fract(p); float d1=8., d2=8.;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), o=vec2(h(i+g),h(i+g+5.3));
      o=0.5+0.4*sin(time*0.7+6.28*o); float d=length(g+o-f); if(d<d1){d2=d1;d1=d;} else if(d<d2) d2=d; }
    return d2-d1; }
  void main(){
    vec2 p=vW.xz;
    // current flows +x; two layers at different scales and speeds
    vec2 a=p*vec2(0.9,2.2)+vec2(time*0.35,0.), b=p*vec2(2.1,4.0)+vec2(time*0.8,time*0.12);
    float e=0.08;
    float gx=(rip(a+vec2(e,0))-rip(a-vec2(e,0)))*0.6+(rip(b+vec2(e,0))-rip(b-vec2(e,0)))*0.35;
    float gz=(rip(a+vec2(0,e))-rip(a-vec2(0,e)))*0.6+(rip(b+vec2(0,e))-rip(b-vec2(0,e)))*0.35;
    // rain: expanding rings on a jittered grid
    float ring=0.;
    if(rain>0.){ vec2 q=p*1.6; vec2 id=floor(q); vec2 f=fract(q)-.5; float ph=fract(time*0.9+h(id)*7.);
      vec2 c=vec2(h(id+3.),h(id+9.))-.5; float d=length(f-c*0.5); ring=smoothstep(0.05,0.0,abs(d-ph*0.45))*(1.-ph)*step(h(id+1.),rain); }
    vec3 N=normalize(vec3(-gx*1.6-ring*0.6, 1., -gz*1.6));
    vec3 V=normalize(cameraPosition-vW);
    float fres=pow(1.-max(dot(N,V),0.),4.)*0.7+0.04;
    float dist=length(cameraPosition.xz-vW.xz);
    vec3 base=mix(shallow,deep,smoothstep(0.,14.,shoreZ-vW.z));
    vec3 col=mix(base,skyCol,fres);
    // the far bank's trees darken the water band beneath them
    col*=1.-0.35*smoothstep(-70.,-84.,vW.z)*(1.-night);
    // glint: sun/moon path on the ripples, stepped so it sparkles in pixel art
    vec3 Hh=normalize(sunDir+V); float sp=pow(max(dot(N,Hh),0.),180.);
    col+=sunCol*floor(sp*3.)/3.*1.4;
    // foam: a broken line where the river laps the ghat
    float sh=shoreZ-vW.z; float foam=smoothstep(0.9,0.,sh)*step(0.55,n(p*vec2(3.,6.)+vec2(time*0.6,0.)));
    col=mix(col,vec3(0.93,0.9,0.84),foam*0.7);
    // light net, only in the shallows by the ghat and only while the sun is up
    if(sh<9. && night<0.9){ float l=(1.-smoothstep(0.02,0.09,net(p*vec2(1.7,2.3)+vec2(time*0.12,0.)+vec2(gx,gz)*2.)))*smoothstep(0.35,0.65,n(p*0.35+vec2(time*0.05,0.)));
      col+=floor(l*2.)/2.*sunCol*0.22*smoothstep(9.,1.,sh)*(1.-night)*(1.-rain*0.7); }
    col+=ring*0.25;
    col+=vSwell*1.2;
    float fg=smoothstep(fogNear,fogFar,length(cameraPosition-vW));
    gl_FragColor=vec4(mix(col,fogColor,fg),1.);
    #include <colorspace_fragment>
  }`;

export function makeWater(old) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 }, rain: { value: 0 }, night: { value: 0 }, shoreZ: { value: -42.2 },
      deep: { value: new THREE.Color('#2f5a5a') }, shallow: { value: new THREE.Color('#6e8a6a') },
      skyCol: { value: new THREE.Color('#e9b9a0') }, sunDir: { value: new THREE.Vector3(1, 0.3, 0).normalize() },
      sunCol: { value: new THREE.Color('#ffd9a0') }, fogColor: { value: new THREE.Color('#e7b9a4') },
      fogNear: { value: 60 }, fogFar: { value: 260 },
    },
    vertexShader: VERT, fragmentShader: FRAG,
  });
  if (old) {
    const prm = old.geometry.parameters || { width: 240, height: 60 };
    old.geometry = new THREE.PlaneGeometry(prm.width, prm.height, 120, 30);
    old.material = mat;
  }
  return {
    mat,
    update(t, { scene, sun, rain = 0, night = 0, sky }) {
      const u = mat.uniforms;
      u.time.value = t; u.rain.value = rain; u.night.value = night;
      u.sunDir.value.copy(sun.position).sub(sun.target.position).normalize();
      u.sunCol.value.copy(sun.color).multiplyScalar(Math.min(1.2, sun.intensity / 2.5));
      if (scene.fog) { u.fogColor.value.copy(scene.fog.color); u.fogNear.value = scene.fog.near; u.fogFar.value = scene.fog.far; }
      if (sky) u.skyCol.value.copy(sky);
      u.deep.value.set(night > 0.5 ? '#0f1a26' : '#24525a').lerp(new THREE.Color('#4a5a56'), rain * 0.5);
      u.shallow.value.set(night > 0.5 ? '#1c2a30' : '#4f8a7e');
    },
  };
}
