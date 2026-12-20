// This entry point is bundled without dependencies into an offline HTML file.
const elm=(id)=>document.getElementById(id);
const data=JSON.parse(elm('route-data').textContent);
const audio=typeof createProximityAudio==='function'?createProximityAudio(data):null;
const index=JSON.parse(elm('mesh-index').textContent);
const roam=new Roam(data);
const story=new GroveStory(data);
const pilot=new RiverPilot(data,roam);
const feet=new FootField(JSON.parse(elm('foot-data').textContent));
const stops=Object.keys(data.places).filter(id=>data.routes.some(e=>e.kind==='walk'&&(e.a===id||e.b===id)))
  .map(id=>[id,roam.positionAtNode(id)]);
const eastStops=new Set(['landing']);
const eastQueue=['landing'];
for(const id of eastQueue)for(const {to} of roam.edges(id))if(!eastStops.has(to)){
  eastStops.add(to);eastQueue.push(to);
}
const motion=elm('movement'),help=elm('help');
const held=new Set(),pointerHeld=new Map();
const keys=['KeyW','KeyS','KeyA','KeyD'];
let joystickX=0,joystickY=0,joystickId=null;
function clearMotion(){held.clear();pointerHeld.clear();joystickX=joystickY=0;joystickId=null;motion?.classList.remove('active');}
let manual=false,walkPose=null,near=null,transfer=null,lastNear=null,lastManual=false;
const menu=elm('menu'),status=elm('status'),locationLabel=elm('location'),mode=elm('mode');
const view=elm('view');
let activeView=view,draw=null,viewMode,px=null,look=0,tilt=-.035,heading=-Math.PI/2;
let cachedMeshBuf=null,cachedMatBytes=null,gpuLost=false;

function initMap(reason=''){
  if(viewMode==='3D'){
    const c=document.createElement('canvas');c.id='view';activeView.replaceWith(c);activeView=c;bindLook();
  }
  draw=mapView(activeView,data);viewMode='Map fallback';
  mode && (mode.textContent='Map fallback • 3D not available'+(reason?` (${reason})`:''));
}

function getMeshBuffer(){
  if(cachedMeshBuf)return cachedMeshBuf;
  if(typeof window!=='undefined'&&window.__DEV_MESH_BUFFER){
    cachedMeshBuf=window.__DEV_MESH_BUFFER;
    return cachedMeshBuf;
  }
  const node=elm('mesh-data');
  const raw=atob(node.textContent.trim());
  const buf=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)buf[i]=raw.charCodeAt(i);
  cachedMeshBuf=node.getAttribute&&node.getAttribute('data-enc')==='kz1'?decodeMeshKz1(buf,index.objects,+node.getAttribute('data-bytes')):buf.buffer;
  return cachedMeshBuf;
}

// Inverse of mesh_codec.py: byte-plane, zigzag, delta streams back to the mesh.bin layout.
function decodeMeshKz1(enc,objects,nbytes){
  const out=new ArrayBuffer(nbytes);let at=0;
  const stream=(n,emit)=>{
    const b0=at,b1=at+n,b2=at+2*n,b3=at+3*n;let acc=0;
    for(let k=0;k<n;k++){
      const u=(enc[b0+k]|enc[b1+k]<<8|enc[b2+k]<<16|enc[b3+k]<<24)>>>0;
      acc+=(u>>>1)^-(u&1);emit(k,acc);
    }
    at+=n*4;
  };
  for(const o of objects){
    const n=o.vc,P=new Float32Array(out,o.p,n*3),C=new Uint8Array(out,o.c,n*4),I=new Uint32Array(out,o.i,o.ic);
    for(let a=0;a<3;a++)stream(n,(k,v)=>{P[k*3+a]=v/1000;});
    for(let ch=0;ch<4;ch++){let acc=0;const base=at+ch*n;for(let k=0;k<n;k++){acc=(acc+enc[base+k])&255;C[k*4+ch]=acc;}}
    at+=n*4;
    stream(o.ic,(k,v)=>{I[k]=v;});
  }
  if(at!==enc.length)throw new Error('mesh-data decode size mismatch');
  return out;
}

function start3D(){
  if(location.hash==='#map')throw new Error('map');
  if(typeof WebGL2RenderingContext==='undefined'||typeof document==='undefined'||typeof Image==='undefined'){
    throw new Error('WebGL2 unavailable');
  }
  if(typeof paperScene!=='function')throw new Error('Paper scene unavailable');
  const meshBuf=getMeshBuffer();
  if(!cachedMatBytes&&typeof window!=='undefined'&&window.__DEV_MATERIALS_BYTES){
    cachedMatBytes=window.__DEV_MATERIALS_BYTES;
  }
  viewMode='3D';
  draw=paperScene(activeView,index,meshBuf,data,cachedMatBytes);
  mode && (mode.textContent='Paper + Watercolor · keyboard or touch');
}

activeView.addEventListener('webglcontextlost',e=>{
  e.preventDefault();
  if(viewMode!=='3D')return;
  gpuLost=true;
  mode && (mode.textContent='Restoring 3D GPU context…');
});
activeView.addEventListener('webglcontextrestored',()=>{
  if(viewMode!=='3D')return;
  gpuLost=false;
  try{start3D();}catch(e){console.error('3D restore failed:',e);}
});

try{
  start3D();
}catch(e){console.error('3D init failed:',e);initMap(e?.message||'setup');}

const compass=elm('compass'),paintCompass=compassView(compass,data);
let compassTick=-1,filming=false;
let paused=false,fast=false,notice='',lastNode=null,lastLeg=null,lastSpeed=false,lastPaused=false;
const SAVE_KEY='kesarganj-roam-v1';
function saveWalk(){
  if(roam.leg||transfer||pilot.state)return;
  try{
    window.localStorage.setItem(SAVE_KEY,JSON.stringify({
      manual,pose:manual?walkPose:roam.pose,node:manual?near:roam.node,
      heading,look,tilt,story:story.checkpoint,ferryDock:roam.ferryDock,visited:[...roam.visited],
    }));
  }catch{}
}
function resumeWalk(){
  try{
    const save=JSON.parse(window.localStorage.getItem(SAVE_KEY));
    if(!save||!Array.isArray(save.pose)||save.pose.length!==3||!save.pose.every(Number.isFinite))return;
    if(![save.heading,save.look,save.tilt].every(Number.isFinite))return;
    const stop=stops.find(([id])=>id===save.node);
    if(save.manual){
      const cell=feet.cell(...save.pose);
      if(!save.interior&&(!feet.edges[cell]||Math.abs(feet.z(cell)-save.pose[2])>.04))return;
      manual=true;walkPose=[...save.pose];
    }else{
      if(!stop)return;
      manual=false;
    }
    if(stop){roam.node=stop[0];roam.pose=[...stop[1]];}
    if(['dock','landing'].includes(save.ferryDock))roam.ferryDock=save.ferryDock;
    if(Array.isArray(save.visited))roam.visited=new Set(save.visited.filter(id=>Object.hasOwn(data.places,id)));
    ({heading,look,tilt}=save);
    story.restore(save.story);
  }catch{}
}
function toggleCamera(){
  filming=!filming;
  elm('camera')?.setAttribute('aria-pressed',String(filming));
  if(filming){
    elm('dream-drawer')?.classList.remove('open');
    elm('dream-toggle')?.setAttribute('aria-expanded','false');
  }
  document.body.classList.toggle('filming',filming);
  clearMotion();
}
function action(){
  if(pilot.state){if(pilot.dock()){clearMotion();sync(true);}return;}
  if(viewMode==='3D'&&story.interact(near,walkPose,heading+look)){saveWalk();sync(true);return;}
  ferry();
}
function lbl(id){return data.places[id]?.label||id;}
function button(text,fn,primary=false){
  const b=document.createElement('button');b.textContent=text;b.type='button';
  if(primary)b.className='primary';b.addEventListener('click',fn);menu.append(b);return b;
}
function choose(id){
  saveWalk();
  if(!roam.plan(id)){notice='Reach the opposite bank using the ferry first.';sync(true);return;}
  paused=false;look=0;notice='';sync(true);
}
function ferry(steer=false){
  if(manual&&!roam.leg){
    if(transfer||!['dock','landing'].includes(near))return;
    saveWalk();
    transfer={id:near,from:[...walkPose],to:roam.positionAtNode(near),clock:0,board:true,steer};
    clearMotion();sync(true);return;
  }
  if(steer)takeHelm();else applyFerry();
}
function takeHelm(){
  saveWalk();
  if(roam.ferryDock!==roam.node){applyFerry();return;}
  if(pilot.start(roam.node)){manual=true;look=0;clearMotion();sync(true);}
}
function applyFerry(){
  saveWalk();
  const result=roam.ferry();
  if(!result)return;
  if(result==='called')notice='The ferry has been called to this dock. Board when ready.';
  else {notice='';paused=false;look=0;}
  sync(true);
}
function canJoin(p,q){
  const r=feet.move(p,q[0]-p[0],q[1]-p[1]);
  return Math.hypot(r[0]-q[0],r[1]-q[1])<.045;
}
function currentStop(p){
  let best=.63,id=null;
  for(const [tag,q] of stops){
    const d=Math.hypot(q[0]-p[0],q[1]-p[1]);
    if(d<=best&&Math.abs(q[2]-p[2])<.25&&canJoin(p,q)){best=d;id=tag;}
  }
  return id;
}
function enterWalk(){
  const start=feet.near(roam.pose,.85);
  if(!start){notice='No walking space at this stop.';sync(true);return;}
  manual=true;walkPose=start;notice='';clearMotion();sync(true);
}
function leaveWalk(){
  if(!near||transfer)return;
  transfer={id:near,from:[...walkPose],to:roam.positionAtNode(near),clock:0,board:false};
  clearMotion();sync(true);
}
let lastStoryAction=null,lastStoryStage=null,lastPilot=null,lastBerth=null;
function sync(force=false){
  near=manual&&!roam.leg&&!pilot.state?currentStop(walkPose):null;
  const berth=pilot.nearby();
  const storyAction=viewMode==='3D'&&manual&&!roam.leg&&!transfer?story.action(near,walkPose,heading+look):null;
  if(force||lastPilot!==pilot.state||lastBerth!==berth||lastStoryAction!==storyAction||lastStoryStage!==story.stage||lastNear!==near||lastManual!==manual||lastNode!==roam.node||lastLeg!==roam.leg||lastSpeed!==fast||lastPaused!==paused){
    lastNear=near;lastManual=manual;
    lastStoryAction=storyAction;lastStoryStage=story.stage;lastPilot=pilot.state;lastBerth=berth;
    lastNode=roam.node;lastLeg=roam.leg;lastSpeed=fast;lastPaused=paused;
    menu?.replaceChildren();
    if(help)help.textContent=pilot.state?'W/S to row · A/D to steer · touch left to steer':manual?'Touch left to walk · touch right to look · pinch or scroll to zoom · WASD on keyboard':'Drag to look around · E to board · Space to pause';
    if(pilot.state){
      if(berth)button('Dock and step ashore',action,true);
    }else if(roam.leg){
      button(paused?'Resume':roam.leg.mode==='ferry'?'Pause crossing':'Pause walk',()=>{paused=!paused;sync(true);},true);
      button(fast?'Scouting pace':'Walking pace',()=>{fast=!fast;sync(true);});
    }else if(manual){
      if(!transfer&&['dock','landing'].includes(near)){
        button('Board ferry',()=>ferry(),true);
        button('Steer the ferry',()=>ferry(true));
      }
      if(storyAction)button(storyAction,action,true);
      if(!transfer&&near&&(viewMode!=='3D'||['idle','complete'].includes(story.stage)))button('Guided route',leaveWalk);
    }else{
      button('Walk yourself',enterWalk);
      if(roam.node==='dock'||roam.node==='landing'){
        button('Board ferry',()=>ferry(),true);
        button('Steer the ferry',()=>ferry(true));
      }
      if(roam.node!=='dock'&&!eastStops.has(roam.node))button('Walk to the ghat',()=>choose('dock'),true);
      if(roam.node==='landing')button('Climb to the temple',()=>choose('temple'));
      if(eastStops.has(roam.node)&&roam.node!=='landing')button('Back to the landing',()=>choose('landing'),true);
      const select=document.createElement('select');select.id='visit';select.setAttribute('aria-label','Choose a local destination');
      const opts=[['','Choose a stop'],...Object.keys(data.places)
        .filter(id=>id!==roam.node&&data.routes.some(e=>e.kind==='walk'&&(e.a===id||e.b===id))
          && (eastStops.has(roam.node)===eastStops.has(id)))
        .map(id=>[id,lbl(id)])];
      for(const [id,label] of opts){const op=document.createElement('option');op.value=id;op.textContent=label;select.append(op);}
      select.addEventListener('change',()=>{if(select.value)choose(select.value);});menu?.append(select);
    }
  }
  const g=roam.leg;
  if(pilot.state){
    locationLabel && (locationLabel.textContent=pilot.state==='board'?'Boarding the ferry':pilot.state==='sail'?'On the river':'At the jetty');
    status && (status.textContent=berth?'Dock here to step ashore.':'Steer between the bridges. Step ashore at either marked jetty.');
  }else if(g){
    const phase=roam.ferryPhase();
    locationLabel && (locationLabel.textContent=phase==='boarding'?'Boarding the ferry':phase==='landing'?'Stepping onto the jetty':phase?'Across the river':'Along the path');
    const pct=Math.floor(g.distance/g.length*100);
    status && (status.textContent=(paused?'Paused · ':'')+lbl(g.to)+' · '+pct+'%');
  }else if(manual){
    locationLabel && (locationLabel.textContent=near?lbl(near):'Exploring Kesarganj');
    status && (status.textContent=(viewMode==='3D'&&story.hint())||(transfer?(transfer.board?'Boarding…':'Joining the guided route…'):
      ['dock','landing'].includes(near)?'The river crossing is by ferry.':
      near?'Follow the streets at your own pace.':'Find a landmark or follow the road to the ferry.'));
  }else{
    locationLabel && (locationLabel.textContent=lbl(roam.node));
    status && (status.textContent=notice||(roam.node==='dock'?'Temple access is by boat.':roam.node==='landing'?'East bank. The stone path goes up to the temple.':
      roam.node==='temple'?'Temple reached. The ferry is your way back.':'Choose a stop, or head for the ghat.'));
  }
}
let unbindLook;
function bindLook(){
  unbindLook?.();
  const view=activeView, listeners=new AbortController(), signal=listeners.signal;
  const touches=new Map();let lookId=null,pinchDistance=0;
  const baseLook=()=>{px=touches.get(lookId)||null;};
  const reset=()=>{touches.clear();lookId=null;pinchDistance=0;px=null;clearMotion();};
  unbindLook=()=>{listeners.abort();reset();};
  view.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='touch'&&e.button!==0)return;
    // Pointer capture is opportunistic (synthetic input and context loss may reject it).
    try{view.setPointerCapture?.(e.pointerId);}catch{}
    if(e.pointerType==='touch'){
      touches.set(e.pointerId,[e.clientX,e.clientY]);
      if(e.clientX<innerWidth*.48&&joystickId===null&&(manual||pilot.state)){
        joystickId=e.pointerId;motion.style.left=e.clientX+'px';motion.style.top=e.clientY+'px';motion.classList.add('active');
      }else if(lookId===null){lookId=e.pointerId;baseLook();}
      return;
    }
    if(lookId===null){lookId=e.pointerId;px=[e.clientX,e.clientY];}
  },{signal});
  view.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch'){
      if(!touches.has(e.pointerId))return;
      touches.set(e.pointerId,[e.clientX,e.clientY]);
      // A left joystick and right look finger must work together, not start a pinch.
      if(joystickId===null&&touches.size===2){
        const [a,b]=touches.values();const d=Math.hypot(a[0]-b[0],a[1]-b[1]);
        const dream=window.__kesarganjDream;
        if(dream&&pinchDistance>0)dream.setZoom(dream.zoom-(d-pinchDistance)*.004);
        pinchDistance=d;baseLook();return;
      }
      pinchDistance=0;
      if(e.pointerId===joystickId){
        const radius=53;joystickX=Math.max(-1,Math.min(1,(e.clientX-parseFloat(motion.style.left))/radius));
        joystickY=Math.max(-1,Math.min(1,(parseFloat(motion.style.top)-e.clientY)/radius));
        const length=Math.max(1,Math.hypot(joystickX,joystickY));joystickX/=length;joystickY/=length;
        motion.style.setProperty('--stick-x',joystickX*34+'px');motion.style.setProperty('--stick-y',-joystickY*34+'px');return;
      }
    }
    if(e.pointerId!==lookId||!px)return;
    look-=(e.clientX-px[0])*.006;tilt=Math.min(1.25,Math.max(-1.25,tilt+(e.clientY-px[1])*.004));px=[e.clientX,e.clientY];
  },{signal});
  const stop=e=>{
    touches.delete(e.pointerId);pinchDistance=0;
    if(e.pointerId===joystickId){joystickId=null;joystickX=joystickY=0;motion.classList.remove('active');}
    if(e.pointerId===lookId){lookId=null;px=null;}
    else if(e.pointerType==='touch'&&touches.has(lookId))baseLook();
  };
  for(const type of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(type,stop,{signal});
  window.addEventListener('blur',reset,{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)reset();},{signal});
  view.addEventListener('wheel',e=>{e.preventDefault();const dream=window.__kesarganjDream;dream?.setZoom(dream.zoom+e.deltaY*.001);},{passive:false,signal});
}
bindLook();
function freeWalkStep(p,dx,dy,dt){
  const stepLen=Math.hypot(dx,dy);
  const stepped=feet.move(p,dx,dy);
  const moved=Math.hypot(stepped[0]-p[0],stepped[1]-p[1]);
  if(moved>=stepLen*0.55)return stepped;
  const nx=Math.max(-120,Math.min(220,p[0]+dx));
  const ny=Math.max(-120,Math.min(240,p[1]+dy));
  const cell=feet.cell(nx,ny), from=feet.cell(p[0],p[1]);
  const cellZ=feet.z(cell);
  // A terrain-height fallback must never override a baked wall/edge or bridge the ferry channel.
  if(from>=0&&feet.z(from)>-300&&cellZ>-300)return stepped;
  const [center,width]=riverCrossSection(data.river,ny);
  const [startCenter]=riverCrossSection(data.river,p[1]);
  if(Math.abs(nx-center)<width-.7 || (p[0]-startCenter)*(nx-center)<0)return stepped;
  let targetZ=p[2];
  if(cellZ>-10&&Math.abs(cellZ-p[2])<2.8){
    targetZ=cellZ;
  }else if(typeof window!=='undefined'&&typeof window.__paperTerrainHeight==='function'){
    const h=window.__paperTerrainHeight(nx,ny,NaN);
    if(!Number.isFinite(h)||h<data.waterline+.16||Math.abs(h-p[2])>1.25)return stepped;
    targetZ=h;
  }
  const blend=Math.min(1,Math.max(0.15,dt*10));
  return [nx,ny,p[2]+(targetZ-p[2])*blend];
}
function walkFrame(dt,k){
  if(!manual||transfer||roam.leg||pilot.state||story.stage==='ending')return;
  const a=Number(k.has('KeyW'))-Number(k.has('KeyS'))+joystickY, b=Number(k.has('KeyD'))-Number(k.has('KeyA'))+joystickX;
  if(!a&&!b)return;
  const is3D=viewMode==='3D';
  const ang=is3D?heading+look:Math.PI/2;
  const sprint=k.has('ShiftLeft')||k.has('ShiftRight')||fast;
  const baseSpeed=story.stage==='escape'?3.35:(is3D?(sprint?6.2:2.55):2.30);
  const speed=baseSpeed*dt/Math.hypot(a,b);
  const dx=speed*(Math.cos(ang)*a+Math.sin(ang)*b);
  const dy=speed*(Math.sin(ang)*a-Math.cos(ang)*b);
  walkPose=is3D?freeWalkStep(walkPose,dx,dy,dt):feet.move(walkPose,dx,dy);
  const id=currentStop(walkPose);if(id)roam.visited.add(id);
}
document.addEventListener('keydown',e=>{
  if(e.code==='KeyC'&&!e.repeat&&document.body){toggleCamera();return;}
  if(viewMode==='3D'){
    if(e.code==='ShiftLeft'||e.code==='ShiftRight'){held.add(e.code);return;}
    if(keys.includes(e.code)&&!pilot.state&&!transfer){
      if(roam.leg){roam.leg=null;paused=false;}
      if(!manual){walkPose=walkPose||feet.near(roam.pose,.85)||[...roam.pose];manual=true;notice='';sync(true);}
      e.preventDefault();held.add(e.code);return;
    }
  }
  if(manual&&!roam.leg&&keys.includes(e.code)){e.preventDefault();held.add(e.code);return;}
  if(manual&&e.code==='KeyE'&&!e.repeat){action();return;}
  if(e.target instanceof HTMLSelectElement||e.target instanceof HTMLButtonElement)return;
  if(e.code==='Space'&&roam.leg){e.preventDefault();paused=!paused;sync(true);}
  if(e.code==='KeyE')ferry();
  if(e.code==='ArrowLeft')look+=.16;if(e.code==='ArrowRight')look-=.16;
  if(e.code==='KeyW'&&!roam.leg){if(roam.node==='landing')choose('temple');else if(roam.node!=='dock'&&!eastStops.has(roam.node))choose('dock');}
});
document.addEventListener('keyup',e=>held.delete(e.code));
window.addEventListener?.('blur',clearMotion);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearMotion();});
const angle=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const audioBtn=elm('audio-toggle');
function syncAudioBtn(){
  if(!audioBtn||!audio)return;
  const st=audio.getState();
  audioBtn.textContent=st.muted?'🔇 Muted':'🔊 Sound';
  audioBtn.setAttribute('aria-pressed',String(!st.muted));
}
if(audioBtn&&audio){
  audioBtn.addEventListener('click',()=>{audio.toggle();syncAudioBtn();});
  syncAudioBtn();
}
const envParams=(typeof URLSearchParams==='function'&&typeof location!=='undefined')?new URLSearchParams(location.search||''):null;
const parseEnvNum=(key,fallback)=>{
  const raw=envParams?.get(key);
  if(raw===null||raw===undefined||raw==='')return fallback;
  const v=Number(raw);
  return Number.isFinite(v)?v:fallback;
};
const parseEnvTod=(fallback)=>{
  const raw=envParams?.get('tod');
  if(raw){
    const key=raw.trim().toLowerCase();
    if(typeof KESARGANJ_TOD_PRESETS==='object'&&Object.prototype.hasOwnProperty.call(KESARGANJ_TOD_PRESETS,key)){
      return KESARGANJ_TOD_PRESETS[key];
    }
    const v=Number(raw);
    if(Number.isFinite(v))return ((v%24)+24)%24;
  }
  return fallback;
};
const isDeterministic=envParams?.get('deterministic')==='1';
let cycleTod=parseEnvTod(17.0);
let cycleSpeed=isDeterministic?0:parseEnvNum('cycleSpeed',0.06);
let cycleFog=Math.max(0.2,Math.min(2.2,parseEnvNum('fog',1.0)));
let cycleCamOverride=null;
let simSec=0;
if(viewMode==='3D'&&typeof document!=='undefined'&&envParams?.get('hud')!=='0'){
  const timeHost=elm('settings-time-slot')||elm('settings-staging');
  if(timeHost&&!elm('day-control-slot')){
    const dayControl=document.createElement('label');dayControl.id='day-control-slot';dayControl.className='day-control';
    const clock=document.createElement('span');clock.className='day-clock';
    const slider=document.createElement('input');slider.type='range';slider.min='0';slider.max='24';slider.step='0.05';
    slider.value=String(cycleTod);slider.setAttribute('aria-label','Hour of day');
    const updateClock=()=>{const hour=((cycleTod%24)+24)%24;clock.textContent=`${String(Math.floor(hour)).padStart(2,'0')}:${String(Math.floor((hour%1)*60)).padStart(2,'0')}`;slider.value=String(hour);};
    slider.addEventListener('input',()=>{cycleTod=Number(slider.value)%24;cycleSpeed=0;window.__kesarganjEnv?.setTod?.(cycleTod);updateClock();});
    const playDay=document.createElement('button');playDay.type='button';playDay.className='day-play';
    playDay.setAttribute('aria-label','Play or pause day cycle');
    const syncDayPlay=()=>{playDay.textContent=cycleSpeed===0?'▶':'Ⅱ';playDay.title=cycleSpeed===0?'Play day cycle':'Pause day cycle';};
    playDay.addEventListener('click',()=>{cycleSpeed=cycleSpeed===0?.06:0;syncDayPlay();});
    dayControl.append(clock,slider,playDay);timeHost.append(dayControl);
    window.__kesarganjClock=updateClock;
    window.__kesarganjDayPlay=syncDayPlay;
    syncDayPlay();updateClock();
  }
}
let envSyncBound=false;
function bindEnvSync(){
  if(typeof window==='undefined'||envSyncBound)return;
  const cfg=window.__kesarganjEnv?.config;
  if(!cfg)return;
  envSyncBound=true;
  if(Number.isFinite(cfg.tod)&&envParams?.get('tod')){
    cycleTod=((cfg.tod%24)+24)%24;
  }
  cfg.onChange?.((_,reason)=>{
    if(reason==='tod'){
      const t=window.__kesarganjEnv?.tod;
      if(Number.isFinite(t)&&Math.abs(cycleTod-t)>1e-4){
        cycleTod=((t%24)+24)%24;
        cycleSpeed=0;
      }
    }
  });
}
bindEnvSync();
function cyclePhaseName(tod){
  const h=((tod%24)+24)%24;
  if(h>=4.8&&h<7.4)return 'Dawn Mist';
  if(h>=7.4&&h<11.0)return 'Morning';
  if(h>=11.0&&h<16.8)return 'Day';
  if(h>=16.8&&h<18.9)return 'Sunset';
  if(h>=18.9&&h<20.4)return 'Dusk';
  return 'Night';
}
function cycleNightFactor(tod){
  const h=((tod%24)+24)%24;
  if(h>=20.0||h<4.8)return 1.0;
  if(h>=17.8&&h<20.0)return Math.max(0,Math.min(1,(h-17.8)/2.2));
  if(h>=4.8&&h<6.8)return Math.max(0,Math.min(1,1-(h-4.8)/2.0));
  return 0.0;
}

let time=performance.now(),lastSave=time,lastAudioPose=null;
function stepSimulation(dt,elapsedSec){
  if(pilot.state){
    const k=new Set([...held,...pointerHeld.values()]);
    const id=pilot.update(dt,Number(k.has('KeyW'))-Number(k.has('KeyS'))+joystickY,
                             Number(k.has('KeyA'))-Number(k.has('KeyD'))-joystickX);
    heading+=angle(heading,pilot.boat.yaw)*Math.min(1,dt*7);
    if(id){
      roam.node=id;roam.ferryDock=id;roam.pose=roam.positionAtNode(id);
      roam.visited.add(id);walkPose=feet.near(roam.pose,.85)??[...roam.pose];
      clearMotion();saveWalk();
    }
  }else if(transfer){
    transfer.clock=Math.min(.46,transfer.clock+dt);
    const f=transfer.clock/.46;
    walkPose=transfer.from.map((v,i)=>v+(transfer.to[i]-v)*f);
    if(f>=1){
      const t=transfer;transfer=null;roam.node=t.id;roam.pose=[...t.to];
      if(t.board){if(t.steer)takeHelm();else applyFerry();}else {manual=false;sync(true);}
    }
  }else if(roam.leg&&!paused){
    const phase=roam.ferryPhase();
    const speed=phase&&phase!=='sailing'?1.28:fast?5:phase?2.65:2.14;
    roam.update(speed*dt);
    if(!roam.leg){
      if(manual){walkPose=feet.near(roam.pose,.85)??[...roam.pose];clearMotion();sync(true);}
      saveWalk();
    }
  }else if(manual){
    walkFrame(dt,new Set([...held,...pointerHeld.values()]));
  }
  if(roam.leg)heading+=angle(heading,roam.yaw)*Math.min(1,dt*7);
  const previousStage=story.stage;
  story.update(dt,manual&&!roam.leg&&!pilot.state?walkPose:null);
  if(story.stage!==previousStage){clearMotion();saveWalk();}
  const glitch=elm('phone-glitch');
  if(glitch){
    glitch.hidden=story.stage!=='ending';
    glitch.className=story.clock>=5.75?'signal-lost':'';
    document.body.classList.toggle('phone-shot',story.stage==='ending');
  }
  const showCompass=Boolean(window.__kesarganjCompassEnabled)&&manual&&!roam.leg&&viewMode==='3D'&&!cycleCamOverride;
  compass.hidden=!showCompass;
  if(showCompass&&Math.floor(elapsedSec*10)!==compassTick){
    compassTick=Math.floor(elapsedSec*10);paintCompass(pilot.state?pilot.camera:walkPose,heading+look);
  }
  if(cycleSpeed!==0)cycleTod=((cycleTod+dt*cycleSpeed)%24+24)%24;
  if(Math.floor(elapsedSec*4)!==Math.floor((elapsedSec-dt)*4))window.__kesarganjClock?.();
  if(Math.floor(elapsedSec)!==Math.floor(elapsedSec-dt))window.__kesarganjDayPlay?.();
  const pose=pilot.state?pilot.camera:walkPose;
  const nightVal=Math.max(story.night,cycleNightFactor(cycleTod));
  if(!gpuLost&&draw){
    const movingView=manual&&!roam.leg?{pose,visited:roam.visited,leg:null}:roam;
    const onLand=!pilot.state&&!transfer&&roam.leg?.mode!=='ferry'&&story.stage!=='ending';
    draw(movingView,heading+look,tilt,elapsedSec,
      pilot.state?pilot.boat:roam.ferryPose(),story.shot(),nightVal,
      {tod:cycleTod,fog:cycleFog,camOverride:cycleCamOverride,walkerPose:onLand?movingView.pose:null});
  }
  if(audio){
    const listenerPose=cycleCamOverride?.pose??(pilot.state?pilot.camera:(manual&&!roam.leg?walkPose:roam.pose));
    const moveSpeed=(dt>0.0005&&lastAudioPose&&listenerPose)?Math.hypot(listenerPose[0]-lastAudioPose[0],listenerPose[1]-lastAudioPose[1])/dt:0;
    lastAudioPose=listenerPose?[...listenerPose]:null;
    const onFerry=Boolean(pilot.state||roam.leg?.mode==='ferry');
    audio.update(listenerPose,cycleCamOverride?.yaw??(heading+look),moveSpeed,dt,nightVal,data.interiors,onFerry);
  }
  sync();
}
function loop(now){
  const dt=Math.max(0,Math.min(.24,(now-time)/1000));time=now;
  if(!isDeterministic){
    simSec+=dt;
    stepSimulation(dt,simSec);
    if(now-lastSave>=1000){saveWalk();lastSave=now;}
  }
  requestAnimationFrame(loop);
}
if(typeof window!=='undefined'){
  window.__kesarganjCycle={
    getState:()=>({tod:Number(cycleTod.toFixed(3)),phase:cyclePhaseName(cycleTod),nightVal:Number(cycleNightFactor(cycleTod).toFixed(3)),cycleSpeed,fog:cycleFog}),
    setTime:(hour,keepRunning=false)=>{
      if(typeof hour==='string'&&typeof KESARGANJ_TOD_PRESETS==='object'&&Object.prototype.hasOwnProperty.call(KESARGANJ_TOD_PRESETS,hour.trim().toLowerCase())){
        cycleTod=KESARGANJ_TOD_PRESETS[hour.trim().toLowerCase()];
      }else if(Number.isFinite(Number(hour))){
        cycleTod=((Number(hour)%24)+24)%24;
      }
      if(!keepRunning)cycleSpeed=0;
      if(window.__kesarganjEnv?.setTod&&Math.abs((window.__kesarganjEnv.tod??cycleTod)-cycleTod)>1e-4){
        window.__kesarganjEnv.setTod(cycleTod);
      }
      window.__kesarganjClock?.();window.__kesarganjDayPlay?.();
      return window.__kesarganjCycle.getState();
    },
    setSpeed:(hrsPerSec)=>{if(Number.isFinite(Number(hrsPerSec)))cycleSpeed=Number(hrsPerSec);return window.__kesarganjCycle.getState();},
    setFog:(amt)=>{if(Number.isFinite(Number(amt)))cycleFog=Math.max(0.2,Math.min(2.2,Number(amt)));return window.__kesarganjCycle.getState();},
    setCameraOverride:(cam)=>{cycleCamOverride=cam?{pose:[...cam.pose],yaw:Number(cam.yaw),tilt:Number(cam.tilt),fov:cam.fov!=null?Number(cam.fov):61.9}:null;},
    step:(dtSec=1/24)=>{const stepDt=Math.max(0,Math.min(.24,Number(dtSec)||1/24));simSec+=stepDt;stepSimulation(stepDt,simSec);return window.__kesarganjCycle.getState();},
  };
}
elm('camera')?.addEventListener('click',toggleCamera);
elm('ui-restore')?.addEventListener('click',toggleCamera);
window.addEventListener?.('pagehide',saveWalk);
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveWalk();});
walkPose=feet.near(roam.pose,.85);
manual=Boolean(walkPose);
resumeWalk();
sync(true);requestAnimationFrame(loop);
// Read-only state for acceptance tests: no controls or hidden navigation shortcuts.
Object.defineProperty(window,'kesarganjStatus',{value:()=>({viewMode,node:manual&&!roam.leg?near:roam.node,mode:pilot.state?'pilot':roam.leg?.mode??null,visited:[...roam.visited],manual,near,story:story.stage,yaw:heading+look,tilt,pose:[...(pilot.state?pilot.camera:manual&&!roam.leg?walkPose:roam.pose)]})});
