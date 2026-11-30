import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const from=path.resolve(process.argv[2]??path.join(root,'../motion_kit/node_modules/three'));
const core=await fs.readFile(path.join(from,'build/three.core.js'),'utf8');
if(!/const REVISION = '187';/.test(core))throw Error('Point this script to Three.js r187 (three@0.187.0).');
for (const src of ['build/three.core.js','build/three.module.js','examples/jsm/loaders/GLTFLoader.js','examples/jsm/utils/BufferGeometryUtils.js','examples/jsm/utils/SkeletonUtils.js']){
  const sub=src.replace('build/','').replace('examples/jsm/','addons/');
  const dest=path.join(root,'vendor',sub);
  await fs.mkdir(path.dirname(dest),{recursive:true});
  await fs.copyFile(path.join(from,src),dest);
}
