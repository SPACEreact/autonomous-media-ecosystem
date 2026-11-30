import * as THREE from 'three';

// Locations stay in world space, so these effects work in roam and filmed coverage.
const RUNOFF = [[-1.72,2.56,-1.93],[1.73,2.55,-1.93],[-16.95,12.48,-6.60],[1.14,9.48,-5.77]];
const KITCHENS = [[5.02,1.04,-12.5],[-14.3,1.04,-10.5],[-5.15,1.04,-22.35],[-35.0,1.04,-29.9]];
const LAMPS = [[.40,1.85,-3.75],[-22.2,1.14,-38.8],[-16.25,10.88,-6.90]];
const WATER = [[-9.6,.055,-40.5],[-7.8,.055,-41.1],[-4.4,.055,-43.5],[-12,.055,-42.2]];
const Motes = [-16.3,11.13,-7.17];
const hash = n => THREE.MathUtils.euclideanModulo(Math.sin(n*127.1+31.71)*43758.5453,1);

export function buildSetFx(scene) {
  const vertex = `attribute float alpha; varying float vAlpha;
  uniform float size; void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*p;
    gl_PointSize=clamp(size/max(.20,-p.z),1.,13.);
    vAlpha=alpha;
  }`;
  const fragment = `uniform vec3 tint; varying float vAlpha;
  void main(){float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(tint,vAlpha*(1.-smoothstep(.18,1.,r)));}`;
  function cloud(count,color,size) {
    const xy=new Float32Array(count*3), alpha=new Float32Array(count);
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(xy,3));
    g.setAttribute('alpha',new THREE.BufferAttribute(alpha,1));
    const m=new THREE.ShaderMaterial({
      uniforms:{tint:{value:new THREE.Color(color)},size:{value:size}},vertexShader:vertex,fragmentShader:fragment,
      transparent:true,depthWrite:false
    });
    const points=new THREE.Points(g,m);
    points.frustumCulled=false;
    points.userData.keep=true;
    scene.add(points);
    return {
      set(i,x,y,z,a){xy.set([x,y,z],3*i);alpha[i]=a;},
      flush(){g.attributes.position.needsUpdate=true;g.attributes.alpha.needsUpdate=true;}
    };
  }
  const tapWorld=new THREE.Vector3();
  const taps=[];
  scene.traverse(node=>{if(node.userData.tap) taps.push(node);});
  const running=new Map();
  const tapDrops=cloud(Math.max(1,taps.length)*12,'#abd3e9',18);
  function toggleTap(name) {
    running.set(name,!running.get(name));
  }
  function tapRunning(name) { return !!running.get(name); }
  function nearestTap(pos) {
    let selected=null,dist=1.28**2;
    for(const tap of taps) {
      tap.getWorldPosition(tapWorld);
      tapWorld.y-=.8;
      const square=tapWorld.distanceToSquared(pos);
      if(square<dist) {selected=tap.name;dist=square;}
    }
    return selected;
  }
  const drips=cloud(RUNOFF.length*10,'#a5c4da',24);
  const steam=cloud(KITCHENS.length*9,'#d6c3ad',25);
  const flies=cloud(LAMPS.length*7,'#e0ac62',6);
  const motes=cloud(15,'#f8d8a0',5);
  const dust=cloud(24,'#cfad7d',19);
  const spray=cloud(28,'#a5cbe0',18);
  const sprays=[];
  const circles=WATER.map(([x,y,z],i)=>{
    const m=new THREE.Mesh(new THREE.RingGeometry(.87,1,28),new THREE.MeshBasicMaterial({
      color:'#bd9e80',transparent:true,opacity:0,depthWrite:false
    }));
    m.position.set(x,y,z);
    m.rotation.x=-Math.PI/2;
    m.userData.keep=true;
    m.userData.phase=i*.37;
    scene.add(m);
    return m;
  });
  const localLamp=new THREE.PointLight('#ffb66d',0,1.7,2);
  localLamp.position.set(-22.05,1.05,-38.82);
  scene.add(localLamp);
  const bursts=[];
  function dustAt(x,y,z,t,colorStrength=.45) {
    bursts.push({x,y,z,t,colorStrength});
    if(bursts.length>4) bursts.shift();
  }
  function sprayAt(x,y,z,dx,dz,t) {
    sprays.push({x,y,z,dx,dz,t});
    if(sprays.length>4) sprays.shift();
  }
  function update(t,camera,{rain=0,night=0,hour=8}={}) {
    const near=(x,y,z,r)=> (camera.position.x-x)**2+(camera.position.y-y)**2+(camera.position.z-z)**2<r*r;
    for(const [i,[x,y,z]] of RUNOFF.entries()) for(let p=0;p<10;p++) {
      const a=(t*.78+hash(i*10+p))%1;
      drips.set(i*10+p,x+.055*(hash(i+p)-.5),y-a*a*(y-.24),z+.055*a,near(x,y,z,29)?rain*.56*(1-a*.45):0);
    }
    const cooking=hour>=6&&hour<=10||hour>=17&&hour<=21;
    for(const [i,[x,y,z]] of KITCHENS.entries()) for(let p=0;p<9;p++) {
      const a=(t*.48+hash(i*10+p+77))%1;
      steam.set(i*9+p,x+.085*a*Math.sin(2*t+p),y+.55*a,z+.11*a,
        cooking&&near(x,y,z,12)?a*(1-a)*.51:0);
    }
    for(const [i,[x,y,z]] of LAMPS.entries()) for(let p=0;p<7;p++) {
      flies.set(i*7+p,x+.26*Math.sin(3*t+p),y+.20*Math.sin(4.1*t+p*1.7),z+.29*Math.cos(3.45*t+p),
        near(x,y,z,18)?night*.48:0);
    }
    for(let p=0;p<15;p++) {
      motes.set(p,Motes[0]+.74*(hash(p+20)-.5)+.15*Math.sin(t*.7+p),Motes[1]+.58*(hash(p+40)-.5),
        Motes[2]+.42*(hash(p+60)-.5)+.06*Math.cos(t*.4+p),near(...Motes,7)? .25*(1-night):0);
    }
    for(let i=0;i<4;i++) for(let p=0;p<6;p++) {
      const hit=bursts[i];
      const a=hit ? (t-hit.t)/.55 : -1;
      const active=hit&&a>=0&&a<1;
      dust.set(i*6+p,
        active?hit.x+(hash(p+1)-.5)*a*.35:0,
        active?hit.y+.03+.22*a:0,
        active?hit.z+(hash(p+8)-.5)*a*.38:0,
        active?hit.colorStrength*(1-a):0);
    }
    for(let i=0;i<4;i++) for(let p=0;p<7;p++){
      const hit=sprays[i], age=hit?t-hit.t:-1;
      const active=hit&&age>=0&&age<.48;
      const side=(hash(p+81)-.5)*1.6;
      spray.set(i*7+p,
        active?hit.x-(hit.dx*.73+hit.dz*side)*age:0,
        active?hit.y+.02+Math.max(0,age*(.5+hash(p+76)*1.4)-2.5*age*age):0,
        active?hit.z-(hit.dz*.73-hit.dx*side)*age:0,
        active?.65*(1-age/.48):0);
    }
    for(const [i,tap] of taps.entries()) {
      const {x,y,z}=tap.getWorldPosition(tapWorld);
      const enabled=running.get(tap.name)&&near(x,y,z,14);
      for(let p=0;p<12;p++) {
        const a=(t*3.8+hash(i*14+p))%1;
        const lip=p<7;
        tapDrops.set(i*12+p,x+(hash(p+10)-.5)*(lip?.017:.16*a),
          lip?y-.225*a*a:y-.191+Math.sin(a*Math.PI)*.063,
          z+(hash(p+85)-.5)*(lip?.012:.131*a),
          enabled?(lip?.65:.56*(1-a)):0);
      }
    }
    for(const cloud of [drips,steam,flies,motes,dust,spray,tapDrops]) cloud.flush();
    for(const r of circles) {
      const a=(t*.61+r.userData.phase)%1;
      r.scale.setScalar(.06+.67*a);
      r.material.opacity=near(r.position.x,r.position.y,r.position.z,25)?a*(1-a)*.20:0;
    }
    localLamp.intensity=night*(1.85+.23*Math.sin(11.3*t)+.12*Math.sin(17.7*t));
  }
  return {update,dustAt,sprayAt,nearestTap,toggleTap,tapRunning};
}
