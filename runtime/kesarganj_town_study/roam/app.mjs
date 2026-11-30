// This entry point is bundled without dependencies into an offline HTML file.
const elm=(id)=>document.getElementById(id);
const data=JSON.parse(elm('route-data').textContent);
const index=JSON.parse(elm('mesh-index').textContent);
const roam=new Roam(data);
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
  draw=sceneView(view,index,buf.buffer);
  mode.textContent='3D preview · keyboard or touch';
  view.addEventListener('webglcontextlost',e=>{e.preventDefault();initMap('GPU reset');});
}catch(e){initMap(e.message||'setup');}
let paused=false,fast=false,notice='',lastNode=null,lastLeg=null,lastSpeed=false,lastPaused=false;
function lbl(id){return data.places[id]?.label||id;}
function button(text,fn,primary=false){
  const b=document.createElement('button');b.textContent=text;b.type='button';
  if(primary)b.className='primary';b.addEventListener('click',fn);menu.append(b);return b;
}
function choose(id){
  if(!roam.plan(id)){notice='Reach the opposite bank using the ferry first.';sync(true);return;}
  paused=false;look=0;notice='';sync(true);
}
function ferry(){
  const result=roam.ferry();
  if(!result)return;
  if(result==='called')notice='The ferry has been called to this dock. Board when ready.';
  else {notice='';paused=false;look=0;}
  sync(true);
}
function sync(force=false){
  if(force||lastNode!==roam.node||lastLeg!==roam.leg||lastSpeed!==fast||lastPaused!==paused){
    lastNode=roam.node;lastLeg=roam.leg;lastSpeed=fast;lastPaused=paused;
    menu.replaceChildren();
    if(roam.leg){
      button(paused?'Resume':roam.leg.mode==='ferry'?'Pause crossing':'Pause walk',()=>{paused=!paused;sync(true);},true);
      button(fast?'Scouting pace':'Walking pace',()=>{fast=!fast;sync(true);});
    }else{
      if(roam.node==='dock'||roam.node==='landing')button('Board ferry',ferry,true);
      if(roam.node!=='dock'&&roam.node!=='landing'&&roam.node!=='temple')button('Walk to the ghat',()=>choose('dock'),true);
      if(roam.node==='landing')button('Climb to the temple',()=>choose('temple'));
      if(roam.node==='temple')button('Back to the landing',()=>choose('landing'),true);
      const select=document.createElement('select');select.id='visit';select.setAttribute('aria-label','Choose a local destination');
      const opts=[['','Choose a stop'],...Object.keys(data.places)
        .filter(id=>id!==roam.node&&data.routes.some(e=>e.kind==='walk'&&(e.a===id||e.b===id))
          && ((roam.node==='landing'||roam.node==='temple')===(id==='landing'||id==='temple')))
        .map(id=>[id,lbl(id)])];
      for(const [id,label] of opts){const op=document.createElement('option');op.value=id;op.textContent=label;select.append(op);}
      select.addEventListener('change',()=>{if(select.value)choose(select.value);});menu.append(select);
    }
  }
  const g=roam.leg;
  if(g){
    locationLabel.textContent=(g.mode==='ferry'?'Across the river':'Along the path');
    const pct=Math.floor(g.distance/g.length*100);
    status.textContent=(paused?'Paused · ':'')+lbl(g.to)+' · '+pct+'%';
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
document.addEventListener('keydown',e=>{
  if(e.target instanceof HTMLSelectElement||e.target instanceof HTMLButtonElement)return;
  if(e.code==='Space'&&roam.leg){e.preventDefault();paused=!paused;sync(true);}
  if(e.code==='KeyE')ferry();
  if(e.code==='ArrowLeft')look+=.16;if(e.code==='ArrowRight')look-=.16;
  if(e.code==='KeyW'&&!roam.leg){if(roam.node==='landing')choose('temple');else if(roam.node!=='dock'&&roam.node!=='temple')choose('dock');}
});
const angle=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
let time=performance.now();
function loop(now){
  const dt=Math.max(0,Math.min(.07,(now-time)/1000));time=now;
  if(roam.leg&&!paused){
    const speed=fast?(roam.leg.mode==='ferry'?5.0:5.0):(roam.leg.mode==='ferry'?2.65:2.14);
    roam.update(speed*dt);
  }
  if(roam.leg)heading+=angle(heading,roam.yaw)*Math.min(1,dt*7);
  draw(roam,heading+look,tilt,now/1000);
  sync();requestAnimationFrame(loop);
}
sync(true);requestAnimationFrame(loop);
// Read-only state for acceptance tests: no controls or hidden navigation shortcuts.
Object.defineProperty(window,'kesarganjStatus',{value:()=>({viewMode,node:roam.node,mode:roam.leg?.mode??null,visited:[...roam.visited],pose:[...roam.pose]})});
