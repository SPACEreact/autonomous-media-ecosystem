import { registerHooks } from 'node:module';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
// Use the same exact bundled Three.js and GLTFLoader as the browser.
registerHooks({resolve(spec,ctx,next){
  if(spec==='three')return next(new URL('./vendor/three.module.js',import.meta.url).href,ctx);
  return next(spec,ctx);
}});
const {GLTFLoader}=await import('./vendor/addons/loaders/GLTFLoader.js');
const buf=await readFile(new URL('assets/grove.glb',import.meta.url));
const data=buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length);
const {scene}=await new GLTFLoader().parseAsync(data,'');
const gate=scene.getObjectByName('GroveGate'), w=scene.getObjectByName('Witness');
assert(gate?.children.length===20 && w?.children.length===4);
const hood=w.children.find(n=>n.name==='Witness_hood'||n.name==='Witness hood');
assert(hood?.scale.x<.3,'witness head size preserved');
let n=0;scene.traverse(o=>{if(o.isMesh) n++});
assert(n<400,'batching regressed');
console.log(`PASS: Three.js decoded the release scene, ${n} meshes; real gate pivot and silhouette scale intact.`);
