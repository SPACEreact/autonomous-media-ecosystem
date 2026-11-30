import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const from=async f=>{
 const b=await readFile(new URL(f,import.meta.url));assert.equal(b.toString('ascii',0,4),'glTF');
 return {bytes:b.length,g:JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)))};
};
const [{g:base},{bytes,g}]=await Promise.all([from('assets/grove-painted.glb'),from('assets/grove-peepal.glb')]);
for(const name of ['GroveGate','Witness']){
 const node=(x)=>x.nodes.find(n=>n.name===name);
 assert.deepEqual(node(g).translation,node(base).translation);
 assert.deepEqual(node(g).children.map(i=>g.nodes[i].name),node(base).children.map(i=>base.nodes[i].name));
}
const primitives=g.meshes.flatMap(m=>m.primitives);
const blades=primitives.filter(p=>g.materials[p.material]?.name?.startsWith('Peepal leaf'));
assert.equal(new Set(blades.map(p=>p.material)).size,5);
assert(blades.every(p=>g.materials[p.material].doubleSided),'leaf geometry must render from below');
assert.equal(g.images.length,8);
const tris=primitives.reduce((n,p)=>n+g.accessors[p.indices].count/3,0);
assert(tris<100000,`near-tree candidate exceeded 100k triangles: ${tris}`);
assert(bytes<8500000,`package asset exceeded 8.5 MB: ${bytes}`);
console.log(JSON.stringify({triangles:tris,assetBytes:bytes,batches:primitives.length,canopyBatches:blades.length,mappedSwatches:g.images.length,pivots:'unchanged'}));
