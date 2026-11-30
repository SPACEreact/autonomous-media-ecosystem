import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
function metadata(buf) {
  assert.equal(buf.toString('ascii',0,4),'glTF');
  return JSON.parse(buf.toString('utf8',20,20+buf.readUInt32LE(12)));
}
const [base,paint]=await Promise.all(['assets/grove.glb','assets/grove-painted.glb'].map(async f=>metadata(await readFile(f))));
const counts=g=>g.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+g.accessors[p.indices].count/3,0);
assert.equal(counts(base),counts(paint));
assert.equal(base.meshes.length,paint.meshes.length);
for(const name of ['GroveGate','Witness']){
  const b=base.nodes.find(n=>n.name===name),p=paint.nodes.find(n=>n.name===name);
  assert.deepEqual(b.translation,p.translation);
  assert.deepEqual(b.children.map(i=>base.nodes[i].name),p.children.map(i=>paint.nodes[i].name));
}
assert.equal(paint.images.length,8);
assert(paint.images.every(f=>Number.isInteger(f.bufferView)),'source-only swatches must be embedded in GLB');
const mapped=paint.meshes.flatMap(m=>m.primitives).filter(p=>paint.materials[p.material]?.pbrMetallicRoughness?.baseColorTexture);
assert(mapped.length>250 && mapped.every(p=>p.attributes.TEXCOORD_0!==undefined));
console.log(`PASS: ${counts(paint)} triangles and same pivots, 8 embedded swatches, ${mapped.length} textured draw batches with surface UVs.`);
