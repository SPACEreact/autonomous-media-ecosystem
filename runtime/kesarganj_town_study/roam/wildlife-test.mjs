import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {riverCrossSection} from './route.mjs';
import {wildlifeAt,wildlifeMeshes} from './wildlife.mjs';
const world=JSON.parse(readFileSync(process.argv[2],'utf8'));
const meshes=wildlifeMeshes((p,c,indices)=>{
  assert.equal(c.length,p.length/3*4);
  assert(indices.every(i=>i<p.length/3));
  assert(indices.length>20);
  return indices.length/3;
});
assert(meshes.dolphin>meshes.fish);
const kinds=new Set();
for(let t=0;t<78;t+=.13){
  for(const item of wildlifeAt(world,t,0,[96,80,2])){
    const [x,y,z]=item.pose;
    const [center,width]=riverCrossSection(world.river,y);
    assert(Math.abs(center-x)<width-1);
    assert(z<world.waterline+.38);
    assert.notEqual(item.kind,'glow');
    kinds.add(item.kind);
  }
}
assert(kinds.has('fish')&&kinds.has('dolphin'));
assert(wildlifeAt(world,23,1,[30,115,3]).some(o=>o.kind==='glow'));
console.log('River wildlife stayed inside the channel during two cycles. Fireflies appear after dusk.');
