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
const handlers={},storage=new Map(),bodyClasses=new Set();
const doc={
  body:{classList:{toggle(k,on){if(on)bodyClasses.add(k);else bodyClasses.delete(k);}}},
  getElementById(id){return elements[id];},
  createElement(k){return k==='button'?new HTMLButtonElement(k):k==='select'?new HTMLSelectElement(k):new Fake(k);},
  addEventListener(type,fn){handlers[type]=fn;},
};
const elements=Object.fromEntries(['menu','status','location','mode','view','movement','help','compass','camera'].map(x=>[x,new Fake(x,x)]));
for(const x of ['route-data','mesh-index','mesh-data','foot-data']){
 const raw=html.match(new RegExp('id="'+x+'">([\\s\\S]*?)</script>'))?.[1];
 assert(raw,x);elements[x]=new Fake(x,x);elements[x].textContent=raw;
}
const sandbox={document:doc,location:{hash:''},window:{localStorage:{setItem:(k,v)=>storage.set(k,v),getItem:(k)=>storage.get(k)}},performance:{now:()=>msec},innerWidth:390,innerHeight:844,
 requestAnimationFrame:(n)=>cb=n,HTMLSelectElement,HTMLButtonElement,Math,atob,Uint8Array,Float32Array,Uint32Array};
const rawSrc=html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1];
assert(rawSrc);
const src=rawSrc.replace(/^import\s+\*\s+as\s+THREE\s+from\s+"data:[^"]+";\n?/,'');
vm.runInNewContext(src,{...sandbox});
assert.match(elements.mode.textContent,/Map fallback/);
const status=()=>sandbox.window.kesarganjStatus();
const hit=(label)=>{const b=elements.menu.children.find(x=>x.textContent===label);assert(b,label);b.events.click();};
const select=(id)=>{const e=elements.menu.children.find(x=>x.tag==='select');assert(e);e.value=id;e.events.change();};
function until(node){let limit=0;while(status().node!==node){assert(++limit<2600,node);msec+=70;cb(msec);}}
assert.equal(status().node,'entry');
assert.equal(status().manual,true);
hit('Guided route');for(let i=0;i<10;i++){msec+=70;cb(msec);}
hit('Walk to the ghat'); hit('Walking pace');until('dock');
hit('Board ferry');until('landing');select('east_pond');until('east_pond');hit('Back to the landing');until('landing');
hit('Climb to the temple');until('temple');
hit('Back to the landing');until('landing');hit('Board ferry');until('dock');
select('station');until('station');assert(commands>100);
assert(status().visited.includes('tea'));assert(status().visited.includes('temple'));
select('entry');until('entry');
hit('Walk yourself');assert.equal(status().manual,true);
let init=status().pose;
const push=(k,n)=>{
 handlers.keydown({code:k,preventDefault(){}});
 for(let i=0;i<n;i++){msec+=70;cb(msec);}
 handlers.keyup({code:k});
};
push('KeyW',3);
assert(status().pose[1]>init[1]);
const back=elements.movement.children.find(x=>x.textContent==='↓');assert(back);
back.events.pointerdown({pointerId:1,preventDefault(){}});
for(let i=0;i<3;i++){msec+=70;cb(msec);}
back.events.pointerup({pointerId:1});assert(Math.abs(status().pose[1]-init[1])<.15);
hit('Guided route');for(let i=0;i<10;i++){msec+=70;cb(msec);}
assert.equal(status().manual,false);
select('dock');until('dock');hit('Walk yourself');assert.equal(status().near,'dock');
hit('Board ferry');until('landing');assert.equal(status().manual,true);
hit('Board ferry');until('dock');assert.equal(status().manual,true);
console.log('packaged UI logic drove all ferry and walk states; 390x844 map fallback issued '+commands+' canvas draw commands');
elements.camera.events.click();
assert(bodyClasses.has('filming'));
handlers.keydown({code:'KeyC'});
assert(!bodyClasses.has('filming'));
hit('Board ferry');until('landing');
for(let i=0;i<20;i++){msec+=70;cb(msec);}
const landed=status();
sandbox.window={localStorage:sandbox.window.localStorage};
vm.runInNewContext(src,{...sandbox});
assert.equal(status().manual,true);
assert.deepEqual([...status().pose],[...landed.pose]);
hit('Board ferry');until('dock');
console.log('Camera mode toggled and a far-bank checkpoint survived reload and returned by ferry.');
hit('Steer the ferry');
for(let i=0;i<34;i++){msec+=70;cb(msec);}
assert.equal(status().mode,'pilot');
const pilotStart=status().pose;
push('KeyW',8);
assert(Math.hypot(status().pose[0]-pilotStart[0],status().pose[1]-pilotStart[1])>.05);
hit('Dock and step ashore');until('dock');
assert.equal(status().manual,true);
console.log('Manual ferry controls advanced the boat and docked it back on land.');
