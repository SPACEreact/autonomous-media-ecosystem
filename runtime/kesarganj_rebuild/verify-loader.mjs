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

// Pick support and wall locations from real exported surfaces, not the JS constants.
const {Vector3,Raycaster}=await import('three');
const {floorAt,move}=await import('./movement.mjs');
const cfg=JSON.parse(await readFile(new URL('assets/grove.json',import.meta.url)));
scene.updateMatrixWorld(true);
for(const y of [10.48,10.65,10.83,10.94,11.02,11.17,11.41]){
 const ray=new Raycaster(new Vector3(.12,.85,-y),new Vector3(0,-1,0));
 const actual=ray.intersectObject(scene,true)[0].point.y;
 assert(Math.abs(actual-floorAt(.12,-y,cfg))<.004,'walk height must match the rendered stair');
}
const ray=new Raycaster(new Vector3(0,.43,-7.57),new Vector3(1,0,0));
const wall=ray.intersectObject(scene,true)[0].point.x;
const [stopped]=move(0,-7.57,2.83,0,cfg,cfg.gate.angle);
assert(wall-stopped>=.20 && wall-stopped<.35,'player must stop before the modeled garden wall');
console.log('PASS: stairs and garden-wall stops match the exported 3D scene.');
