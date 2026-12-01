// This entry point is bundled without dependencies into an offline HTML file.
const elm=(id)=>document.getElementById(id);
const data=JSON.parse(elm('route-data').textContent);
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
function clearMotion(){held.clear();pointerHeld.clear();}
let manual=false,walkPose=null,near=null,transfer=null,lastNear=null,lastManual=false;
const menu=elm('menu'),status=elm('status'),locationLabel=elm('location'),mode=elm('mode');
const view=elm('view');
let activeView=view,draw,viewMode,px=null,look=0,tilt=-.035,heading=-Math.PI/2;
function initMap(reason=''){
  if(viewMode==='3D'){
    const c=document.createElement('canvas');c.id='view';activeView.replaceWith(c);activeView=c;bindLook();
  }
  draw=mapView(activeView,data);viewMode='Map fallback';
  mode.textContent='Map fallback • 3D not available'+(reason?' on this browser':'');
}
try{
  if(location.hash==='#map')throw new Error('map');
  const raw=atob(elm('mesh-data').textContent.trim());
  const buf=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)buf[i]=raw.charCodeAt(i);
  // Mark the context as acquired before shader work so a failure can switch to a fresh canvas.
  viewMode='3D';
  draw=(index.renderer==='three'?threeScene:sceneView)(view,index,buf.buffer,data);
  mode.textContent=index.renderer==='three'?'Three.js · keyboard or touch':'3D preview · keyboard or touch';
  view.addEventListener('webglcontextlost',e=>{e.preventDefault();initMap('GPU reset');});
}catch(e){initMap(e.message||'setup');}
const compass=elm('compass'),paintCompass=compassView(compass,data);
let compassTick=-1, filming=false;
let paused=false,fast=false,notice='',lastNode=null,lastLeg=null,lastSpeed=false,lastPaused=false;
const SAVE_KEY='kesarganj-roam-v1';
function saveWalk(){
  if(roam.leg||transfer||pilot.state)return; // During a crossing, keep the last safe dock.
  try{
    window.localStorage.setItem(SAVE_KEY,JSON.stringify({
      manual,pose:manual?walkPose:roam.pose,node:manual?near:roam.node,
      heading,look,tilt,story:story.checkpoint,ferryDock:roam.ferryDock,visited:[...roam.visited],
    }));
  }catch{} // Offline file storage can be disabled by the browser.
}
function resumeWalk(){
  try{
    const save=JSON.parse(window.localStorage.getItem(SAVE_KEY));
    if(!save||!Array.isArray(save.pose)||save.pose.length!==3||!save.pose.every(Number.isFinite))return;
    if(![save.heading,save.look,save.tilt].every(Number.isFinite))return;
    const stop=stops.find(([id])=>id===save.node);
    if(save.manual){
      const cell=feet.cell(...save.pose);
      if(!feet.edges[cell]||Math.abs(feet.z(cell)-save.pose[2])>.04)return;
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
  elm('camera').setAttribute('aria-pressed',String(filming));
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
    menu.replaceChildren();
    if(!manual||roam.leg||transfer){
      if(motion.children.length)motion.replaceChildren();
    }else if(!motion.children.length){
      for(const [key,arrow,title] of [['KeyA','←','Walk left'],['KeyW','↑','Walk forward'],['KeyS','↓','Walk back'],['KeyD','→','Walk right']]){
        const b=document.createElement('button');b.type='button';b.textContent=arrow;b.setAttribute('aria-label',title);
        b.addEventListener('pointerdown',e=>{e.preventDefault();pointerHeld.set(e.pointerId,key);b.setPointerCapture?.(e.pointerId);});
        const up=e=>pointerHeld.delete(e.pointerId);
        for(const name of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(name,up);
        b.addEventListener('click',e=>{if(!e.detail&&!pointerHeld.size)walkFrame(.10,new Set([key]));});
        motion.append(b);
      }
    }
    help.textContent=pilot.state?'W or ↑ to row · S or ↓ to reverse · A/D or side buttons to steer':manual?'Hold the controls or use WASD. Drag to look around.':'Drag to look around · E to board · Space to pause';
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
      select.addEventListener('change',()=>{if(select.value)choose(select.value);});menu.append(select);
    }
  }
  const g=roam.leg;
  if(pilot.state){
    locationLabel.textContent=pilot.state==='board'?'Boarding the ferry':pilot.state==='sail'?'On the river':'At the jetty';
    status.textContent=berth?'Dock here to step ashore.':'Steer between the bridges. Step ashore at either marked jetty.';
  }else if(g){
    const phase=roam.ferryPhase();
    locationLabel.textContent=phase==='boarding'?'Boarding the ferry':phase==='landing'?'Stepping onto the jetty':phase?'Across the river':'Along the path';
    const pct=Math.floor(g.distance/g.length*100);
    status.textContent=(paused?'Paused · ':'')+lbl(g.to)+' · '+pct+'%';
  }else if(manual){
    locationLabel.textContent=near?lbl(near):'Exploring Kesarganj';
    status.textContent=(viewMode==='3D'&&story.hint())||(transfer?(transfer.board?'Boarding…':'Joining the guided route…'):
      ['dock','landing'].includes(near)?'The river crossing is by ferry.':
      near?'Follow the streets at your own pace.':'Find a landmark or follow the road to the ferry.');
  }else{
    locationLabel.textContent=lbl(roam.node);
    status.textContent=notice||(roam.node==='dock'?'Temple access is by boat.':roam.node==='landing'?'East bank. The stone path goes up to the temple.':
      roam.node==='temple'?'Temple reached. The ferry is your way back.':'Choose a stop, or head for the ghat.');
  }
}
function bindLook(){
  activeView.addEventListener('pointerdown',e=>{px=[e.clientX,e.clientY];activeView.setPointerCapture?.(e.pointerId);});
  activeView.addEventListener('pointermove',e=>{if(!px)return;look-=(e.clientX-px[0])*.006;tilt=Math.min(1.25,Math.max(-1.25,tilt+(e.clientY-px[1])*.004));px=[e.clientX,e.clientY];});
  const stop=()=>{px=null;};
  activeView.addEventListener('pointerup',stop);activeView.addEventListener('pointercancel',stop);
}
bindLook();
function walkFrame(dt,k){
  if(!manual||transfer||roam.leg||pilot.state||story.stage==='ending')return;
  const a=Number(k.has('KeyW'))-Number(k.has('KeyS')), b=Number(k.has('KeyD'))-Number(k.has('KeyA'));
  if(!a&&!b)return;
  const ang=viewMode==='3D'?heading+look:Math.PI/2;
  const speed=(story.stage==='escape'?3.35:2.30)*dt/Math.hypot(a,b);
  walkPose=feet.move(walkPose,speed*(Math.cos(ang)*a+Math.sin(ang)*b),
                        speed*(Math.sin(ang)*a-Math.cos(ang)*b));
  const id=currentStop(walkPose);if(id)roam.visited.add(id);
}
document.addEventListener('keydown',e=>{
  if(e.code==='KeyC'&&!e.repeat&&document.body){toggleCamera();return;}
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
let time=performance.now(),lastSave=time;
function loop(now){
  const dt=Math.max(0,Math.min(.24,(now-time)/1000));time=now;
  if(pilot.state){
    const k=new Set([...held,...pointerHeld.values()]);
    const id=pilot.update(dt,Number(k.has('KeyW'))-Number(k.has('KeyS')),
                             Number(k.has('KeyA'))-Number(k.has('KeyD')));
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
  const showCompass=manual&&!roam.leg&&viewMode==='3D';
  compass.hidden=!showCompass;
  if(showCompass&&Math.floor(now/100)!==compassTick){
    compassTick=Math.floor(now/100);paintCompass(pilot.state?pilot.camera:walkPose,heading+look);
  }
  const pose=pilot.state?pilot.camera:walkPose;
  draw(manual&&!roam.leg?{pose,visited:roam.visited,leg:null}:roam,heading+look,tilt,now/1000,
    pilot.state?pilot.boat:roam.ferryPose(),story.shot(),
    Math.max(story.night,.85*Math.max(0,(1-Math.cos(now*Math.PI/385000))*.5-.12)));
  sync();
  if(now-lastSave>=1000){saveWalk();lastSave=now;}
  requestAnimationFrame(loop);
}
elm('camera')?.addEventListener('click',toggleCamera);
window.addEventListener?.('pagehide',saveWalk);
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveWalk();});
walkPose=feet.near(roam.pose,.85);
manual=Boolean(walkPose);
resumeWalk();
sync(true);requestAnimationFrame(loop);
// Read-only state for acceptance tests: no controls or hidden navigation shortcuts.
Object.defineProperty(window,'kesarganjStatus',{value:()=>({viewMode,node:manual&&!roam.leg?near:roam.node,mode:pilot.state?'pilot':roam.leg?.mode??null,visited:[...roam.visited],manual,near,story:story.stage,yaw:heading+look,pose:[...(pilot.state?pilot.camera:manual&&!roam.leg?walkPose:roam.pose)]})});
