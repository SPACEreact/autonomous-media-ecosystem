import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FootField} from './foot.mjs';
import {Roam} from './route.mjs';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const field=new FootField(read(process.argv[2]));const data=read(process.argv[3]);
const r=new Roam(data);
const index=p=>field.cell(p[0],p[1]);
const anchor=id=>{const p=field.near(r.positionAtNode(id),.59);assert(p,id);return index(p);};
const step=[1,-1,field.w,-field.w];
function flood(first){
  const q=[first], prev=new Map([[first,-1]]);
  for(const k of q)for(const [i,d] of step.entries())if(field.edges[k]&(1<<i)){
    const next=k+d;
    assert(field.edges[next]&(1<<(i^1)));
    assert(Math.abs(field.z(k)-field.z(next))<=.221);
    if(!prev.has(next)){prev.set(next,k);q.push(next);}
  }
  return prev;
}
const home=flood(anchor('entry')),island=flood(anchor('landing'));
assert(home.size>=35000&&island.size>=600);
assert(![...island.keys()].some(k=>home.has(k)));
const east=['landing','temple','east_pond'];
for(const id of Object.keys(data.places)){
 if(!data.routes.some(e=>e.kind==='walk'&&[e.a,e.b].includes(id)))continue;
 assert((east.includes(id)?island:home).has(anchor(id)),id);
}
function realWalk(grid,to){
  const trail=[];for(let k=anchor(to);k>=0;k=grid.get(k))trail.push(k);trail.reverse();
  let p=field.point(trail[0]);
  for(const k of trail.slice(1)){
    const q=field.point(k);
    const dx=q[0]-p[0],dy=q[1]-p[1];
    p=field.move(p,dx,dy);
    assert.equal(index(p),k);
    assert(Math.abs(p[2]-q[2])<.01);
  }
  return p;
}
const jetty=realWalk(home,'dock'),temple=realWalk(island,'temple');
realWalk(home,'grove');
realWalk(home,'pond');
realWalk(home,'rail');
realWalk(island,'east_pond');
assert(temple[2]-jetty[2]>7);
let p=jetty;
for(let i=0;i<25;i++)p=field.move(p,2,0);
assert(home.has(index(p)),'held east on jetty must not enter river');
const testWall=(p,dx,dy)=>{
 const s=field.move(p,dx,dy);
 assert.equal(index(s),index(p),'closed edge blocks player movement');
};
const k=[...home.keys()].find(k=>(field.edges[k]&1)===0&&field.z(k+1)>-300);
assert.notEqual(k,undefined,'collision witness');
testWall(field.point(k),.55,0);
assert.equal(field.move(p,NaN,0),p);
console.log(JSON.stringify({walkable:field.g.walkable,west:home.size,east:island.size,allStops:'reachable',closedEdge:'blocked',riverWithoutFerry:'blocked'}));
