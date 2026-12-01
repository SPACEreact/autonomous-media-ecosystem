import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Roam} from './route.mjs';
const data=JSON.parse(readFileSync(process.argv[2],'utf8'));
const sync=(r)=>{let n=0;while(r.leg){assert(++n<20000);r.update(.17);assert(r.pose.every(Number.isFinite));}};
let r=new Roam(data);
assert.equal(r.ferry(),false);assert.equal(r.plan('temple'),false);
assert.equal(r.plan('dock'),true);sync(r);assert.equal(r.node,'dock');
assert(r.visited.has('rhea')&&r.visited.has('tea')&&r.visited.has('ghat'));
const parked=r.ferryPose();
assert.equal(r.plan('landing'),false);assert.equal(r.ferry(),'boarded');
assert.equal(r.ferryPhase(),'boarding');
r.update(1);
assert.deepEqual(r.ferryPose(),parked);
assert.equal(r.leg.mode,'ferry');r.update(22);
assert.equal(r.ferryPhase(),'sailing');
assert(r.pose[0]>87&&r.pose[0]<104);assert.equal(r.plan('temple'),false);assert.equal(r.ferry(),false);
r.update(r.leg.length-r.leg.distance-.6);
assert.equal(r.ferryPhase(),'landing');
const landingPose=r.ferryPose();
sync(r);assert.equal(r.node,'landing');
assert.deepEqual(r.ferryPose(),landingPose);assert.equal(r.ferryDock,'landing');assert.equal(r.plan('tea'),false);
const z=r.pose[2];assert(r.plan('temple'));sync(r);assert.equal(r.node,'temple');assert(r.pose[2]-z>7);
assert(r.plan('landing'));sync(r);assert.equal(r.ferry(),'boarded');sync(r);assert.equal(r.node,'dock');
assert(r.plan('station'));sync(r);assert.equal(r.node,'station');
assert(r.plan('highway'));sync(r);assert.equal(r.node,'highway');
assert.equal(r.plan('temple'),false);
const landids=[...new Set(data.routes.filter(e=>e.kind==='walk').flatMap(e=>[e.a,e.b]))];
for(const id of landids.filter(i=>i!=='landing'&&i!=='temple'&&i!=='east_pond'&&i!=='entry')){
 const p=new Roam(data);assert(p.plan(id),id);sync(p);assert.equal(p.node,id);
}
const east=new Roam(data,'landing');
assert(east.plan('east_pond'));sync(east);assert.equal(east.node,'east_pond');
assert.equal(east.plan('entry'),false);
assert.equal(data.routes.filter(r=>r.kind==='ferry').length,1);
const positions=new Map();
for(const edge of data.routes){
 for(const [id,pos] of [[edge.a,edge.points[0]],[edge.b,edge.points.at(-1)]]){
  if(positions.has(id)) assert(Math.hypot(...pos.map((x,i)=>x-positions.get(id)[i]))<=.004,id);
  else positions.set(id,pos);
 }
}
assert.equal(data.support_fallbacks,0);
assert(data.support_probes>1000&&data.targeted_clearance_probes>=400);
const maxSlope=Math.max(...data.routes.filter(r=>r.kind==='walk').flatMap(e=>e.points.slice(1).map((p,i)=>Math.abs(p[2]-e.points[i][2]))));
assert(maxSlope<=.18,maxSlope);
console.log(JSON.stringify({namedLandEndpoints:landids.length,edges:data.routes.length,maxSampleRiseM:maxSlope,supportProbes:data.support_probes,clearanceProbes:data.targeted_clearance_probes,junctions:'pass',fullOutAndBack:'pass',blockedLandCrossing:'pass'}));
