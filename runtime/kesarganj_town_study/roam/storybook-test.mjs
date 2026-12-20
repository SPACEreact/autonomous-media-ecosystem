import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {riverCrossSection} from './route.mjs';
const code=(f)=>readFileSync(new URL(f,import.meta.url),'utf8');
const app=code('app.mjs');
const source=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)+1));

// The manual runtime must not bypass a closed edge or skip the boat using coarse land heights.
let inside=true, terrain=2, supported=true;
const basin={river:[[0,20,4],[100,20,4]],waterline:0};
const ctx={riverCrossSection,data:basin,window:{__paperTerrainHeight:()=>terrain},feet:{
  cell:(x)=>inside?Math.round(x):-1,
  z:(k)=>supported&&k>=0?2:-327.68,
  move:(p)=>p
}};
const reset=()=>[0,10,2];
vm.createContext(ctx);
vm.runInContext(source('function freeWalkStep(', 'function walkFrame('),ctx);
assert.deepEqual(ctx.freeWalkStep(reset(),1,0,.05),reset(),'baked wall remains closed');
inside=false;
assert.deepEqual(Array.from(ctx.freeWalkStep(reset(),1,0,.05)),[1,10,2],'ground outside baked paths remains walkable');
assert.deepEqual(ctx.freeWalkStep([15,10,2],2,0,.05),[15,10,2],'manual movement cannot enter the channel');
terrain=NaN;
assert.deepEqual(ctx.freeWalkStep(reset(),1,0,.05),reset(),'missing terrain is not a floor');
terrain=.02;
assert.deepEqual(ctx.freeWalkStep(reset(),1,0,.05),reset(),'underwater surfaces are not a floor');

// Left thumb drives movement and right thumb drives view even when both are down.
const activeView=new EventTarget(), win=new EventTarget(), doc=new EventTarget();
const motion={style:{setProperty(){}},classList:{add(){},remove(){}}};
Object.assign(win,{__kesarganjDream:{zoom:0,setZoom(){throw Error('unexpected pinch while walking');}}});
const input=vm.createContext({
  AbortController, innerWidth:390, activeView, window:win, document:doc, motion,
  manual:true,pilot:{state:null},look:0,tilt:0,px:null,joystickId:null,joystickX:0,joystickY:0,
  clearMotion(){input.joystickId=null;input.joystickX=input.joystickY=0;}
});
vm.runInContext(source('let unbindLook;', '\nbindLook();')+'\nbindLook();',input);
function finger(type,id,x,y){
  const e = Object.assign(new Event(type),{pointerType:'touch',pointerId:id,clientX:x,clientY:y});
  activeView.dispatchEvent(e);
}
finger('pointerdown',1,65,350); finger('pointerdown',2,270,290);
finger('pointermove',1,65,312); finger('pointermove',2,300,300);
assert(input.joystickY>.5); assert.equal(input.look,-.18);
finger('lostpointercapture',1,65,312); assert.equal(input.joystickY,0);
finger('pointercancel',2,300,300); finger('pointermove',2,360,320); assert.equal(input.look,-.18);
console.log('Manual walk guards and simultaneous movement/look regression checks passed.');
