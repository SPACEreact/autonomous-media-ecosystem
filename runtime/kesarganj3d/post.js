// Pixel-art post pass shared by the shot stage and roam mode: low-res render
// target, depth AO, depth-of-field, 1px ink outlines, Kesarganj palette snap with
// Bayer dither, bloom, god rays and vignette. Defaults reproduce the shot look;
// grade / sat / flash let weather shift it (overcast, monsoon, lightning).
import * as THREE from 'three';

const FRAG = `uniform sampler2D tDiffuse, tDepth, tPal; uniform vec2 res, sunUV; uniform float near, far, palMix, outline, sunVis, bloom, rays, aoK, sat, flash, vig, rs, dith, shoulder, sharp;
  uniform vec3 sunCol, dof, grade; varying vec2 vUv;
  float bayer(vec2 p){ int x=int(mod(p.x,4.)), y=int(mod(p.y,4.)); int i=x+y*4;
    int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return float(m[i])/16.-.5; }
  float lin(vec2 px){ float z=texture2D(tDepth,(px+.5)/res).x; return near*far/(far-z*(far-near)); }
  vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-.055, step(.0031308,c)); }
  float raw(vec2 px){ return texture2D(tDepth,(px+.5)/res).x; }
  // highlight shoulder: mids untouched, bright values roll off instead of clipping
  vec3 roll(vec3 c){ if(shoulder<=0.) return c; float k=1.-shoulder; return mix(c, k+(1.-k)*(1.-exp(-(c-k)/(1.-k))), step(k,c)); }
  vec3 src(vec2 px){ return roll(srgb(texture2D(tDiffuse,(px+.5)/res).rgb)); }
  void main(){
    vec2 px=floor(vUv*res);
    vec3 c=src(px);
    // clarity: unsharp mask so detail survives at finer pixel sizes
    if(sharp>0.){ vec3 nb=(src(px+vec2(1,0))+src(px-vec2(1,0))+src(px+vec2(0,1))+src(px-vec2(0,1)))*.25; c=max(c+(c-nb)*sharp,0.); }
    float d0=lin(px); bool sky=raw(px)>0.99999;
    // tilt-shift / depth of field (dof = focus distance, range, max radius px)
    if(dof.z>0.){ float r=clamp(abs(d0-dof.x)/dof.y,0.,1.)*dof.z; if(r>0.4){ vec3 a=c; for(int i=0;i<8;i++){ float an=float(i)*0.785; a+=src(px+floor(vec2(cos(an),sin(an))*r*rs+.5)); } c=a/9.; } }
    // depth AO: darken creases where nearby pixels sit a little closer than this one
    if(!sky && aoK>0.){ float occ=0.; for(int i=0;i<8;i++){ float an=float(i)*0.785+0.39; vec2 o=floor(vec2(cos(an),sin(an))*(2.+float(i/4)*2.)*rs+.5);
      float df=d0-lin(px+o); float s=0.12+0.04*d0; occ+=clamp(df/s,0.,1.)*(1.-smoothstep(s*3.,s*7.,df)); }
      c*=1.-aoK*0.45*occ/8.; }
    float L=dot(c,vec3(.299,.587,.114)); c=mix(vec3(L),c,sat); c*=grade;
    // 1px ink outline where depth jumps relative to distance
    float d=d0; float dm=max(max(lin(px+vec2(1,0)),lin(px-vec2(1,0))),max(lin(px+vec2(0,1)),lin(px-vec2(0,1))));
    float edge=step(0.035*d+0.04, dm-d);
    c=mix(c, c*vec3(.32,.22,.2), edge*outline);
    // snap to the Kesarganj palette (from the painted sets) with ordered dither
    vec3 cd=c+bayer(px)*dith; float best=1e9; vec3 pc=c;
    for(int i=0;i<48;i++){ vec3 q=texture2D(tPal,vec2((float(i)+.5)/48.,.5)).rgb; vec3 e=(cd-q)*vec3(.9,1.2,.8); float k=dot(e,e); if(k<best){best=k;pc=q;} }
    c=mix(c,pc,palMix);
    // bloom: soft glow from bright pixels (lamps, diyas, sunlit sky), kept off the palette
    if(bloom>0.){ vec3 gl=vec3(0.); for(int i=0;i<12;i++){ float an=float(i)*0.5236; float rr=(i<6?3.:7.)*rs; vec3 q=src(px+floor(vec2(cos(an),sin(an))*rr+.5)); gl+=max(q-0.78,0.)*(i<6?1.:0.6); }
      c+=gl/12.*bloom*2.2*vec3(1.,.86,.66); }
    // god rays: march toward the sun through open sky
    if(sunVis>0.){ vec2 dv=(sunUV*res-px)/24.; float acc=0.; vec2 p=px; for(int i=0;i<24;i++){ p+=dv; if(p.x<0.||p.y<0.||p.x>=res.x||p.y>=res.y) break; acc+=step(0.99999,raw(p))*(1.-float(i)/24.); }
      float fall=1.-smoothstep(0.,0.9,length((sunUV-vUv)*vec2(res.x/res.y,1.)));
      c+=sunCol*acc/24.*rays*sunVis*(0.35+0.65*fall)*0.9; }
    c+=flash*vec3(.75,.8,1.);
    // vignette
    vec2 vq=vUv-.5; c*=1.-vig*pow(length(vq*vec2(1.,.8))*1.45,2.6);
    gl_FragColor=vec4(c,1.); }`;

export async function makePost(renderer, w, h, opts = {}) {
  const rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  rt.depthTexture = new THREE.DepthTexture(w, h);
  const palTex = await new THREE.TextureLoader().loadAsync(new URL('./palette/kesarganj48.png', import.meta.url).href);
  palTex.minFilter = palTex.magFilter = THREE.NearestFilter;
  const u = {
    tDiffuse: { value: rt.texture }, tDepth: { value: rt.depthTexture }, tPal: { value: palTex },
    res: { value: new THREE.Vector2(w, h) }, near: { value: 0.1 }, far: { value: 400 },
    palMix: { value: opts.palette_mix ?? 0.65 }, outline: { value: opts.outline ?? 0.55 },
    sunUV: { value: new THREE.Vector2(0.5, 1.5) }, sunVis: { value: 0 }, sunCol: { value: new THREE.Color('#ffc27a') },
    bloom: { value: opts.bloom ?? 0.55 }, rays: { value: opts.rays ?? 0.5 }, aoK: { value: opts.ao ?? 0.55 },
    dof: { value: new THREE.Vector3(...(opts.dof ?? [0, 0, 0])) },
    sat: { value: 1.3 }, grade: { value: new THREE.Vector3(1.05, 1.0, 0.9) }, flash: { value: 0 }, vig: { value: 0.28 },
    // roam quality knobs; the defaults reproduce the shot look exactly
    rs: { value: opts.rs ?? 1 }, dith: { value: opts.dither ?? 0.05 }, shoulder: { value: opts.shoulder ?? 0 }, sharp: { value: opts.sharp ?? 0 },
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: u, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: FRAG,
  }));
  const scene = new THREE.Scene(); scene.add(mesh);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const tmp = new THREE.Vector3(), fwd = new THREE.Vector3();
  return {
    rt, uniforms: u,
    resize(nw, nh) { rt.setSize(nw, nh); rt.depthTexture.image.width = nw; rt.depthTexture.image.height = nh; u.res.value.set(nw, nh); },
    // sun position on screen for god rays
    aimSun(sun, camera) {
      const sd = tmp.copy(sun.position).sub(sun.target.position).normalize();
      const sp = camera.position.clone().addScaledVector(sd, 250).project(camera);
      camera.getWorldDirection(fwd);
      u.sunUV.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
      // behind the lens the projection flips and rays smear up from the bottom edge;
      // keep them while the sun is just off frame (sunset shots), drop them once it is behind
      const off = Math.max(Math.abs(sp.x), Math.abs(sp.y));
      const inView = sp.z < 1 && fwd.dot(sd) > 0.05 ? 1 - THREE.MathUtils.smoothstep(off, 2.5, 4.0) : 0;
      u.sunVis.value = Math.max(0, fwd.dot(sd)) * (sd.y < 0.45 ? 1 : 0.4) * inView;
    },
    render(world, camera) {
      renderer.setRenderTarget(rt); renderer.render(world, camera);
      renderer.setRenderTarget(null); renderer.render(scene, cam);
    },
  };
}
