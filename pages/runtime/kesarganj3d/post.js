// Pixel-art post pass shared by the shot stage and roam mode: low-res render
// target, depth AO, depth-of-field, 1px ink outlines, Kesarganj palette snap with
// Bayer dither, bloom, god rays and vignette. Defaults reproduce the shot look;
// grade / sat / flash let weather shift it (overcast, monsoon, lightning).
// Cinema options (off by default so shots keep their look): tone=1 maps a
// half-float HDR target through AgX, bloom then only picks pixels past bloomTh
// (bulbs, windows, fire), split pushes shadows teal/violet and highlights amber,
// dofAuto focuses the depth of field on what sits at the centre of the frame.
import * as THREE from 'three';

const FRAG = `uniform sampler2D tDiffuse, tDepth, tPal; uniform vec2 res, sunUV; uniform float near, far, palMix, outline, sunVis, bloom, rays, aoK, sat, flash, vig, rs, dith, shoulder, sharp, tone, expo, bloomTh, split, dofAuto, punch, accent, lift, rainK, time;
  uniform vec3 liftCol;
  uniform vec3 sunCol, dof, grade; varying vec2 vUv;
  float bayer(vec2 p){ int x=int(mod(p.x,4.)), y=int(mod(p.y,4.)); int i=x+y*4;
    int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return float(m[i])/16.-.5; }
  float lin(vec2 px){ float z=texture2D(tDepth,(px+.5)/res).x; return near*far/(far-z*(far-near)); }
  vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-.055, step(.0031308,c)); }
  float raw(vec2 px){ return texture2D(tDepth,(px+.5)/res).x; }
  // highlight shoulder: mids untouched, bright values roll off instead of clipping
  vec3 roll(vec3 c){ if(shoulder<=0.) return c; float k=1.-shoulder; return mix(c, k+(1.-k)*(1.-exp(-(c-k)/(1.-k))), step(k,c)); }
  // AgX (Sobotka), as in Three's AgXToneMapping: Rec.2020 working space, log2 encode, sigmoid fit
  vec3 agx(vec3 c){
    const mat3 toW=mat3(0.6274,0.0691,0.0164,0.3293,0.9195,0.0880,0.0433,0.0113,0.8956);
    const mat3 fromW=mat3(1.6605,-0.1246,-0.0182,-0.5876,1.1329,-0.1006,-0.0728,-0.0083,1.1187);
    const mat3 ins=mat3(0.856627153315983,0.137318972929847,0.11189821299995,0.0951212405381588,0.761241990602591,0.0767994186031903,0.0482516061458583,0.101439036467562,0.811302368396859);
    const mat3 outs=mat3(1.1271005818144368,-0.1413297634984383,-0.14132976349843826,-0.11060664309660323,1.157823702216272,-0.11060664309660294,-0.016493938717834573,-0.016493938717834257,1.2519364065950405);
    c=ins*(toW*(c*expo)); c=clamp(log2(max(c,1e-10)),-12.47393,4.026069); c=(c+12.47393)/16.49999;
    vec3 x2=c*c, x4=x2*x2; c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+0.4298*x2+0.1191*c-0.00232;
    c=pow(max(outs*c,0.),vec3(2.2)); c=clamp(fromW*c,0.,1.);
    // punchy look: AgX alone reads flat on toon colours
    c=pow(c,vec3(punch)); float l=dot(c,vec3(.2126,.7152,.0722)); return clamp(mix(vec3(l),c,1.+0.35*(punch-1.)/0.3),0.,1.); }
  vec3 hdr(vec2 px){ return texture2D(tDiffuse,(px+.5)/res).rgb; }
  vec3 toneMap(vec3 h){ return tone>0.5 ? srgb(agx(h)) : roll(srgb(h)); }
  vec3 src(vec2 px){ return toneMap(hdr(px)); }
  void main(){
    vec2 px=floor(vUv*res);
    // sharpen and depth of field work on the HDR source; the tone curve then runs once per pixel
    vec3 h0=hdr(px);
    float d0=lin(px); bool sky=raw(px)>0.99999 || d0>1050.; float j=bayer(px)*6.2832;
    // clarity: unsharp mask kept inside foreground/midground so distant sky silhouettes never ring
    if(sharp>0. && !sky && d0<120.){ vec3 nb=(hdr(px+vec2(1,0))+hdr(px-vec2(1,0))+hdr(px+vec2(0,1))+hdr(px-vec2(0,1)))*.25; h0=max(h0+(h0-nb)*sharp,0.); }
    // tilt-shift / depth of field (dof = focus distance, range, max radius px)
    vec3 dv3=dof;
    if(dofAuto>0.&&dof.z>0.){ vec2 cc=floor(res*.5); float fd=min(min(lin(cc),lin(cc+vec2(6,4)*rs)),min(lin(cc-vec2(6,4)*rs),lin(cc+vec2(-6,4)*rs)));
      fd=min(fd,60.); dv3=vec3(fd, max(dof.y, fd*1.4), dof.z); }
    if(dv3.z>0.){
      float r=clamp(abs(d0-dv3.x)/max(.01,dv3.y)*dv3.x/max(.1,d0),0.,1.)*dv3.z;
      if(r>.4){
        vec3 sum=h0;
        float weights=1.;
        for(int i=0;i<12;i++){
          float f=float(i);
          float a=f*2.399963;
          vec2 samplePx=px+vec2(cos(a),sin(a))*sqrt((f+.5)/12.)*r*rs;
          float sampleDepth=lin(samplePx);
          float tolerance=max(.025,d0*.034);
          float weight=1.-smoothstep(tolerance,tolerance*3.,abs(sampleDepth-d0));
          sum+=hdr(samplePx)*weight;
          weights+=weight;
        }
        h0=sum/weights;
      }
    }
    vec3 c=toneMap(h0);
    // depth AO: darken creases where nearby pixels sit a little closer than this one (fade out past 28..70m so sky/ridges never halo)
    float aoFade=1.-smoothstep(28., 70., d0);
    if(!sky && aoK>0. && aoFade>0.01){ float occ=0.; for(int i=0;i<6;i++){ float an=float(i)*1.0472+j; vec2 o=floor(vec2(cos(an),sin(an))*(2.+float(i/3)*2.)*rs+.5);
      float df=d0-lin(px+o); float s=0.12+0.04*d0; occ+=clamp(df/s,0.,1.)*(1.-smoothstep(s*3.,s*7.,df)); }
      c*=1.-aoK*aoFade*0.45*occ/6.; }
    float L=dot(c,vec3(.299,.587,.114)); c=mix(vec3(L),c,sat); c*=grade;
    // split toning: complementary cool shadows and warm highlights
    // painterly grade: muted ground, saturated red/saffron accents, shadows tinted by the air, not crushed
    if(accent>0.){ float mx=max(c.r,max(c.g,c.b)), mn=min(c.r,min(c.g,c.b)), ch=mx-mn;
      float hue = ch<1e-4 ? 0. : (mx==c.r ? mod((c.g-c.b)/ch,6.) : mx==c.g ? (c.b-c.r)/ch+2. : (c.r-c.g)/ch+4.)/6.;
      float red = max(1.-smoothstep(0.02,0.11,hue), smoothstep(0.93,0.99,hue)) * smoothstep(0.5,0.75,ch/(mx+1e-4)) * smoothstep(0.25,0.5,mx);   // only vivid reds: flowers, flags, sindoor
      float lm=dot(c,vec3(.299,.587,.114)); c=max(mix(vec3(lm),c,1.+accent*red),0.); }
    if(lift>0.){ float lm=dot(c,vec3(.299,.587,.114)); c=mix(c, max(c,liftCol), lift*(1.-smoothstep(0.,0.35,lm))); }
    if(split>0.){ float l2=dot(c,vec3(.299,.587,.114)); c+=split*(vec3(-.035,.012,.06)*(1.-smoothstep(.05,.5,l2))+vec3(.06,.022,-.045)*smoothstep(.45,.95,l2)); c=max(c,0.); }
    // 1px ink outline where depth jumps relative to distance
    float d=d0; float dm=max(max(lin(px+vec2(1,0)),lin(px-vec2(1,0))),max(lin(px+vec2(0,1)),lin(px-vec2(0,1))));
    float edge=step(0.035*d+0.04, dm-d);
    c=mix(c, c*vec3(.32,.22,.2), edge*outline);
    // snap to the Kesarganj palette (from the painted sets) with ordered dither
    if(palMix>0.){ vec3 cd=c+bayer(px)*dith; float best=1e9; vec3 pc=c;      // 48 palette reads: only when the palette is on
      for(int i=0;i<48;i++){ vec3 q=texture2D(tPal,vec2((float(i)+.5)/48.,.5)).rgb; vec3 e=(cd-q)*vec3(.9,1.2,.8); float k=dot(e,e); if(k<best){best=k;pc=q;} }
      c=mix(c,pc,palMix*texture2D(tDiffuse,(px+.5)/res).a); }   // alpha 0 = scanned cast: keep its photo texture off the palette
    // bloom: soft glow from bright pixels (lamps, diyas, sunlit sky), kept off the palette
    if(bloom>0.&&tone<0.5){ vec3 gl=vec3(0.); for(int i=0;i<12;i++){ float an=float(i)*0.5236; float rr=(i<6?3.:7.)*rs; vec3 q=src(px+floor(vec2(cos(an),sin(an))*rr+.5)); gl+=max(q-0.78,0.)*(i<6?1.:0.6); }
      c+=gl/12.*bloom*2.2*vec3(1.,.86,.66); }
    // HDR selective bloom: only light past the threshold (emissives), three rings, soft-clipped
    // (taps rotate per pixel with the Bayer cell so the rings never print as streaks)
    if(bloom>0.&&tone>0.5){ vec3 gl=vec3(0.);
      for(int i=0;i<10;i++){ float fi=float(i); float an=fi*2.39996+j; float rr=(1.+fi*0.85)*rs*(0.75+0.5*fract(fi*0.618+bayer(px+3.)));
        gl+=max(hdr(px+floor(vec2(cos(an),sin(an))*rr+.5))-bloomTh,0.)*exp(-fi*0.18); }
      gl=gl/5.5; c+=srgb(gl/(1.+gl))*bloom*0.9*vec3(1.,.9,.78); }
    // god rays: march toward the sun orb, weighting sky taps by angular proximity to sunUV
    if(sunVis>0.){
      vec2 ar=vec2(res.x/res.y, 1.);
      vec2 dv=(sunUV*res-px)/12.;
      float acc=0.; vec2 p=px+dv*(bayer(px)+0.5);
      for(int i=0;i<12;i++){
        p+=dv;
        if(p.x<0.||p.y<0.||p.x>=res.x||p.y>=res.y) break;
        float pDist=length((p/res-sunUV)*ar);
        float sunMask=exp(-pDist*4.2);
        acc+=(raw(p)>0.99999 || lin(p)>1050. ? sunMask : 0.)*(1.-float(i)/12.);
      }
      float fall=pow(1.-smoothstep(0.,0.85,length((sunUV-vUv)*ar)), 1.8);
      c+=sunCol*(acc/12.)*rays*sunVis*fall*1.35;
    }
    // Sparse lens droplets. World rain is drawn in the weather scene.
    if(rainK>0.){
      float slot=floor(time/7.4);
      float seed=fract(sin(slot*91.7+17.1)*43758.5);
      float age=mod(time,7.4)-1.7-seed*1.8;
      if(seed<clamp(rainK*.42,0.,.65)&&age>=0.&&age<1.4){
        vec2 origin=vec2(.12+.76*fract(seed*19.7),.45+.44*fract(seed*34.5));
        vec2 d=(vUv-origin+vec2(age*.008,age*age*.065))*vec2(res.x/res.y,1.);
        vec2 shape=d/vec2(.012,.015+age*.013);
        float edge=length(shape);
        float cover=(1.-smoothstep(.71,1.05,edge))*smoothstep(0.,.09,age)*(1.-smoothstep(.9,1.4,age));
        vec3 refracted=toneMap(hdr(px-shape*vec2(3.,5.)*rs));
        c=mix(c,refracted,cover*.72);
        c+=cover*smoothstep(.68,.92,edge)*smoothstep(-.4,.8,shape.y)*.075;
      }
    }
    c+=flash*vec3(.75,.8,1.);
    // vignette
    vec2 vq=vUv-.5; c*=1.-vig*pow(length(vq*vec2(1.,.8))*1.45,2.6);
    gl_FragColor=vec4(c,1.); }`;

export async function makePost(renderer, w, h, opts = {}) {
  // hdr: half-float target so lamps and sun can go past 1.0 for AgX and selective bloom
  const rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: opts.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType });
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
    tone: { value: opts.tone ?? 0 }, expo: { value: opts.exposure ?? 1.6 }, bloomTh: { value: opts.bloom_threshold ?? 1.15 },
    split: { value: opts.split ?? 0 }, dofAuto: { value: opts.dof_auto ?? 0 }, punch: { value: opts.punch ?? 1.3 },
    accent: { value: opts.accent ?? 0 }, lift: { value: opts.lift ?? 0 }, liftCol: { value: new THREE.Color(0.06, 0.07, 0.09) }, rainK: { value: 0 }, time: { value: 0 },
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: u, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: FRAG,
  }));
  const scene = new THREE.Scene(); scene.add(mesh);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const tmp = new THREE.Vector3(), fwd = new THREE.Vector3(), stats = { calls: 0, tris: 0 };
  return {
    rt, uniforms: u, stats,
    resize(nw, nh) { rt.setSize(nw, nh); rt.depthTexture.image.width = nw; rt.depthTexture.image.height = nh; u.res.value.set(nw, nh); },
    // sun position on screen for god rays
    aimSun(sun, camera, dirOverride = null) {
      const sd = dirOverride ? tmp.copy(dirOverride).normalize() : tmp.copy(sun.position).sub(sun.target.position).normalize();
      u.sunCol.value.copy(sun.color);
      const sp = camera.position.clone().addScaledVector(sd, 250).project(camera);
      camera.getWorldDirection(fwd);
      u.sunUV.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
      // behind the lens the projection flips and rays smear up from the bottom edge;
      // tighten cone so rays never leak from off-axis sky
      const dot = fwd.dot(sd);
      const off = Math.max(Math.abs(sp.x), Math.abs(sp.y));
      const inView = sp.z < 1 && dot > 0.35 ? 1 - THREE.MathUtils.smoothstep(off, 1.1, 1.75) : 0;
      u.sunVis.value = THREE.MathUtils.smoothstep(dot, 0.35, 0.72) * (sd.y < 0.45 ? 1 : 0.45) * inView;
    },
    render(world, camera) {
      u.near.value = camera.near; u.far.value = camera.far;   // depth effects must linearise with the real clip range
      renderer.setRenderTarget(rt); renderer.render(world, camera);
      stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
      renderer.setRenderTarget(null); renderer.render(scene, cam);
    },
  };
}
