import vm from 'node:vm';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(process.argv[2],'utf8');
let screen, cb, msec=0, commands=0;
const ctx=new Proxy({},{
  get(o,k){return k in o?o[k]:(...args)=>{commands++;};},
  set(o,k,v){o[k]=v;return true;},
});
class Fake {
  constructor(tag,id){this.tag=tag;this.id=id;this.children=[];this.events={};this.value='';this.textContent='';}
  addEventListener(type,fn){this.events[type]=fn;}
  append(e){this.children.push(e);}
  replaceChildren(){this.children=[];}
  replaceWith(obj){screen=obj;}
  setAttribute(){}
  getContext(type){if(type==='2d')return ctx;return null;}
}
class HTMLSelectElement extends Fake {}
class HTMLButtonElement extends Fake {}
const doc={
  getElementById(id){return elements[id];},
  createElement(k){return k==='button'?new HTMLButtonElement(k):k==='select'?new HTMLSelectElement(k):new Fake(k);},
  addEventListener(){},
};
const elements=Object.fromEntries(['menu','status','location','mode','view'].map(x=>[x,new Fake(x,x)]));
for(const x of ['route-data','mesh-index','mesh-data']){
 const raw=html.match(new RegExp('id="'+x+'">([\\s\\S]*?)</script>'))?.[1];
 assert(raw,x);elements[x]=new Fake(x,x);elements[x].textContent=raw;
}
const sandbox={document:doc,location:{hash:''},window:{},performance:{now:()=>msec},innerWidth:390,innerHeight:844,
 requestAnimationFrame:(n)=>cb=n,HTMLSelectElement,HTMLButtonElement,Math,atob,Uint8Array,Float32Array,Uint32Array};
const src=html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1];
assert(src);vm.runInNewContext(src,sandbox);
assert.match(elements.mode.textContent,/Map fallback/);
const status=()=>sandbox.window.kesarganjStatus();
const hit=(label)=>{const b=elements.menu.children.find(x=>x.textContent===label);assert(b,label);b.events.click();};
const select=(id)=>{const e=elements.menu.children.find(x=>x.tag==='select');assert(e);e.value=id;e.events.change();};
function until(node){let limit=0;while(status().node!==node){assert(++limit<2600,node);msec+=70;cb(msec);}}
assert.equal(status().node,'entry');
hit('Walk to the ghat'); hit('Walking pace');until('dock');
hit('Board ferry');until('landing');hit('Climb to the temple');until('temple');
hit('Back to the landing');until('landing');hit('Board ferry');until('dock');
select('station');until('station');assert(commands>100);
assert(status().visited.includes('tea'));assert(status().visited.includes('temple'));
console.log('packaged UI logic drove all ferry and walk states; 390x844 map fallback issued '+commands+' canvas draw commands');
