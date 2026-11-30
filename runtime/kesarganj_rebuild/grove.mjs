import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {canStand,move,floorAt,filmState} from './movement.mjs';
const $=s=>document.querySelector(s);
const canvas=$('canvas');
const query=new URLSearchParams(location.search);
const peepals=query.get('trees')==='peepal';
const painted=peepals||query.get('look')==='painted';
const f=query.get('frame');
const locked=f!==null&&f.trim()!==''&&Number.isFinite(Number(f));
const still=locked?Math.min(3.95,Math.max(0,Number(f))):null;
if(query.get('clean')==='1') document.body.classList.add('clean');
const context=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
if(!context)throw Error('WebGL2 unavailable');
const r=new T.WebGLRenderer({canvas,context});
r.setPixelRatio(Math.min(devicePixelRatio,1.5));
r.outputColorSpace=T.SRGBColorSpace;
r.toneMapping=T.AgXToneMapping;r.toneMappingExposure=painted?1.21:1.15;
r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap;
const scene=new T.Scene();
scene.background=new T.Color('#183331');
if(painted){
  const sky=document.createElement('canvas');sky.width=128;sky.height=64;
  const h=sky.getContext('2d'),ramp=h.createLinearGradient(0,0,0,64);
  ramp.addColorStop(0,'#111d28');ramp.addColorStop(.38,'#203741');
  ramp.addColorStop(.50,'#41615d');ramp.addColorStop(.68,'#223630');ramp.addColorStop(1,'#172321');
  h.fillStyle=ramp;h.fillRect(0,0,128,64);
  const tex=new T.CanvasTexture(sky);tex.colorSpace=T.SRGBColorSpace;
  tex.mapping=T.EquirectangularReflectionMapping;scene.background=tex;
}
scene.fog=new T.FogExp2(painted?'#416864':'#284a4a',painted ? .055 : .045);
const c=new T.PerspectiveCamera(49,1,.07,60);
const spec=await fetch('./assets/grove.json').then(r=>{if(!r.ok)throw Error('Missing grove layout');return r.json()});
if(!Array.isArray(spec.supports))throw Error('Grove layout needs its matched porch and wall dimensions');
const meshUrl=peepals?'./assets/grove-peepal.glb':(painted?'./assets/grove-painted.glb':'./assets/grove.glb');
const asset=await new GLTFLoader().loadAsync(meshUrl);
scene.add(asset.scene);
const gate=scene.getObjectByName('GroveGate'),witness=scene.getObjectByName('Witness');
if(!gate||!witness)throw Error('Missing interactive meshes');
asset.scene.traverse(o=>{if(o.isMesh){o.castShadow=!o.name.startsWith('Monsoon_grass');o.receiveShadow=true}});
const moon=new T.DirectionalLight(painted?'#a0cfc8':'#8fd3ee',painted?1.96:2.48);moon.position.set(-5,12,-5);
moon.castShadow=true;moon.target.position.set(0,0,-6);
Object.assign(moon.shadow.camera,{left:-8,right:8,bottom:-10,top:10,near:.1,far:25});
moon.shadow.mapSize.set(1024,1024);moon.shadow.bias=-.00018;moon.shadow.normalBias=.022;
scene.add(moon,moon.target);
scene.add(new T.HemisphereLight(painted?'#b2d9d0':'#a4d9eb',painted?'#806044':'#6d5140',painted ? .68 : .55));
const fill=new T.DirectionalLight('#759d9a',painted ? .13 : .33);fill.position.set(1,7,8);scene.add(fill);
const rim=new T.DirectionalLight('#9dd6dc',.77);rim.position.set(3,5,-18);scene.add(rim);
const lights=[];
for(const [x,z,y,power] of [[-1.45,-5.56,2,18],[1.37,-5.56,2,18],[-1.17,-11.38,1.35,30],[1.36,-11.38,1.35,30],[.13,-12.44,.95,23]]){
  const gain=painted?power*(z<-9?1.28:1.06):power;
  const l=new T.PointLight(painted?'#ffa65b':'#ff9144',gain,5.5,2);l.position.set(x,y,z);scene.add(l);lights.push({l,power:gain});
}
const bloomTex=document.createElement('canvas');bloomTex.width=bloomTex.height=64;
const g=bloomTex.getContext('2d'),gradient=g.createRadialGradient(32,32,0,32,32,32);
gradient.addColorStop(0,'rgba(255,189,113,.60)');gradient.addColorStop(.23,'rgba(255,148,62,.22)');gradient.addColorStop(1,'rgba(255,115,61,0)');
g.fillStyle=gradient;g.fillRect(0,0,64,64);
const map=new T.CanvasTexture(bloomTex);
for (const {l} of lights) {
   const sp=new T.Sprite(new T.SpriteMaterial({map,depthWrite:false,transparent:true,opacity:.58,blending:T.AdditiveBlending}));sp.position.copy(l.position);sp.scale.set(.65,.65,1);scene.add(sp);
}
const keys=new Set();let yaw=0,pitch=-.028,held=null,ax=0,az=0,useDragging=false;
const player={x:spec.start[0],z:spec.start[1],y:1.54,angle:0,wanted:false};
const btn=$('#gate'),shot=$('#shot'),look=$('#look');
look.textContent=painted?'Switch to flat':'Switch to gouache';
look.addEventListener('click',()=>{query.delete('trees');query.set('look',painted?'flat':'painted');location.search=query.toString();});
const trees=$('#trees');
trees.textContent=peepals?'Original trees':'Peepal study';
trees.addEventListener('click',()=>{
  query.set('look','painted');
  if(peepals)query.delete('trees');else query.set('trees','peepal');
  location.search=query.toString();
});
const film={start:-1,enabled:false};
function startShot(){film.start=performance.now()/1000;film.enabled=true;shot.textContent='Back to walking'}
function stopShot(){film.enabled=false;shot.textContent='Play camera test'}
function nearGate(){return Math.hypot(player.x+.19,player.z+5.9)<2.15}
function interact(){if(nearGate()&&!film.enabled)player.wanted=!player.wanted}
btn.addEventListener('click',interact);
shot.addEventListener('click',()=>film.enabled?stopShot():startShot());
window.addEventListener('keydown',e=>{
 if(/^(Key[WASDE]|Arrow)/.test(e.code)){e.preventDefault();keys.add(e.code);}
 if(e.code==='KeyE'&&!e.repeat)interact();
 if(e.code==='Escape')stopShot();
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>{keys.clear();ax=az=0;held=null;useDragging=false});
canvas.addEventListener('pointerdown',e=>{if(!film.enabled){held=e.pointerId;canvas.setPointerCapture(held)}});
canvas.addEventListener('pointermove',e=>{if(held===e.pointerId){yaw-=e.movementX*.004;pitch=Math.max(-1.25,Math.min(1.25,pitch-e.movementY*.004))}});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>{if(held===e.pointerId)held=null});
const pad=$('#move');
function steer(e){
 const b=pad.getBoundingClientRect();ax=(e.clientX-b.left-b.width/2)/34;az=(e.clientY-b.top-b.height/2)/34;
 const f=Math.max(1,Math.hypot(ax,az));ax/=f;az/=f;
 pad.firstElementChild.style.transform=`translate(${ax*29}px,${az*29}px)`;
}
pad.addEventListener('pointerdown',e=>{useDragging=true;pad.setPointerCapture(e.pointerId);steer(e)});
pad.addEventListener('pointermove',e=>{if(useDragging)steer(e)});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(ev,()=>{useDragging=false;ax=az=0;pad.firstElementChild.style.transform='none'});
function resize(){r.setSize(innerWidth,innerHeight,false);c.aspect=innerWidth/innerHeight;c.updateProjectionMatrix()}
window.addEventListener('resize',resize);resize();$('#load').remove();
if(locked||query.get('shot')==='1')startShot();
let then=performance.now();
function frame(now){
 const dt=Math.min(.05,Math.max(0,(now-then)/1000));then=now;
 const elapsed=film.enabled?(locked?still:Math.min(3.95,now/1000-film.start)):null;
 if(film.enabled){
   const state=filmState(elapsed);
   gate.rotation.y=state.gate*spec.gate.angle;witness.position.z=state.witness;
   c.position.set(.07,state.eye,state.z);c.lookAt(.05,1.67,-11.55);
 }else{
   const z0=az+Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'));
   const x0=ax+Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
   const n=Math.max(1,Math.hypot(x0,z0)),mi=Math.sin(yaw),co=Math.cos(yaw);
   const target=player.wanted?spec.gate.angle:0;
   const next=T.MathUtils.damp(player.angle,target,7,dt);
   // Neither a closing nor an opening gate can sweep through the walker.
   if(canStand(player.x,player.z,spec,next))player.angle=next;
   [player.x,player.z]=move(player.x,player.z,((x0*co+z0*mi)/n)*dt*2.42,((-x0*mi+z0*co)/n)*dt*2.42,spec,player.angle);
   player.y=T.MathUtils.damp(player.y,1.54+floorAt(player.x,player.z,spec),18,dt);
   c.position.set(player.x,player.y,player.z);c.rotation.set(pitch,yaw,0,'YXZ');
   gate.rotation.y=player.angle;witness.position.z=-12.23;
 }
 btn.disabled=!nearGate()||film.enabled;btn.textContent=player.wanted?'Close gate':'Unlatch gate';
 lights.forEach(({l,power},i)=>{l.intensity=power*(1+.035*Math.sin((elapsed===null?now:elapsed*1000)*.005+i))});
 r.render(scene,c);
}
r.setAnimationLoop(frame);
