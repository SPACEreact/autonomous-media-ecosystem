// Storybook Grove smoke test; use a locally served, manifest-verified game HTML.
// Run: BROWSER_EXECUTABLE=/path/to/chromium node storybook-grove-smoke.cjs http://127.0.0.1:8000/game.html
// Read-only collision BFS supplies waypoints. UI events and the deterministic clock drive gameplay.
// A screenshot timeout and reload timeout were observed on software WebGL on Dec 24, 2026.
// The pre-reload quest states passed. Full coverage requires the reload and visual/device checks.
// See STORYBOOK_GROVE_QA.md for evidence and limitations.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
if(!process.argv[2]) throw new Error('Pass the locally served game URL (fresh browser context)');
(async()=>{
const browser=await chromium.launch({...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{}),headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,ignoreHTTPSErrors:true,deviceScaleFactor:1});
const p=await context.newPage();let bad=[];p.on('pageerror',e=>bad.push(e.message));p.on('console',m=>{if(m.type()==='error'&&/WebGLProgram|3D init failed/.test(m.text()))bad.push(m.text().slice(0,300))});
const url=new URL(process.argv[2]);url.searchParams.set('quality','low');url.searchParams.set('deterministic','1');url.searchParams.set('capture','1');
await p.goto(url.toString(),{waitUntil:'domcontentloaded',timeout:60000});
await p.waitForFunction(()=>typeof window.kesarganjStatus==='function',undefined,{timeout:90000});
const snap=()=>p.evaluate(()=>({s:kesarganjStatus(),menu:document.querySelector('#menu')?.innerText,body:document.body.className,glitch:document.querySelector('#phone-glitch')?.className}));
let info=await snap();console.log('initial',info);
if(info.s.viewMode!=='3D')throw Error('Not 3D');
await p.evaluate(()=>{
 const sel=Array.from(document.querySelectorAll('select')).find(el=>Array.from(el.options).some(op=>op.value==='explore'));
 if(sel){sel.value='explore';sel.dispatchEvent(new Event('change',{bubbles:true}));}else window.__kesarganjDream?.setZoom(0);
 const button=[...document.querySelectorAll('#menu button')].find(b=>b.textContent==='Guided route');if(button)button.click();
 for(let i=0;i<4;i++)__kesarganjCycle.step(.24);
 const route=document.getElementById('visit');if(route){route.value='rhea';route.dispatchEvent(new Event('change',{bubbles:true}));}
});
await p.evaluate(()=>{for(let i=0;i<110;i++){if(!kesarganjStatus().mode)break;__kesarganjCycle.step(.24);}const btn=[...document.querySelectorAll('#menu button')].find(b=>b.textContent==='Walk yourself');if(btn)btn.click();__kesarganjCycle.step(.04);});
info=await snap();console.log('rhea',info);
if(info.s.near!=='rhea')throw Error('Did not reach Rhea using route');
await p.evaluate(()=>{const b=[...document.querySelectorAll('#menu button')].find(b=>b.textContent==='Investigate the grove');if(!b)throw Error('missing investigate');b.click();});
console.log('search',await snap());
await p.evaluate(()=>{
 const data=JSON.parse(document.getElementById('route-data').textContent);
 const edge=(a,b)=>data.routes.find(e=>e.a===a&&e.b===b).points;
 const first=edge('rhea','tower'),trail=edge('tower','grove');
 const canvas=()=>document.getElementById('view');
 const aim=(yaw)=>{
  const now=kesarganjStatus().yaw,delta=Math.atan2(Math.sin(yaw-now),Math.cos(yaw-now));
  const px=200,py=240;const evt=(type,x)=>canvas().dispatchEvent(new PointerEvent(type,{pointerId:99,pointerType:'mouse',button:0,buttons:type==='pointerup'?0:1,clientX:x,clientY:py,bubbles:true}));
  evt('pointerdown',px);evt('pointermove',px-delta/.006);evt('pointerup',px-delta/.006);
 };
 const key=(type,code)=>document.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true}));
 const walk=(points,stop,velocity)=>{let stepCount=0;
  for(let i=0;i<points.length;i++){
   if(stop())return {stopped:true,stepCount};
   let q=points[i],prev=kesarganjStatus().pose;
   for(let j=0;j<160;j++){
    let s=kesarganjStatus(),x=q[0]-s.pose[0],y=q[1]-s.pose[1],d=Math.hypot(x,y);
    if(d<=.035)break;
    aim(Math.atan2(y,x));key('keydown','KeyW');
    __kesarganjCycle.step(Math.min(.24,d/velocity));key('keyup','KeyW');stepCount++;
    if(stop())return {stopped:true,stepCount,i};
    let cur=kesarganjStatus().pose;if(j>2&&Math.hypot(cur[0]-prev[0],cur[1]-prev[1])<.015)return {stuck:true,stepCount,i,cur,q};
    prev=cur;
   }
  }
  return {stepCount};
 };
 const buttonText=(s)=>[...document.querySelectorAll('#menu button')].find(b=>b.textContent===s);
 const grid=JSON.parse(document.getElementById('foot-data').textContent);
 const edges=Uint8Array.from(atob(grid.edges),c=>c.charCodeAt(0));
 const heights=new DataView(Uint8Array.from(atob(grid.heights),c=>c.charCodeAt(0)).buffer);
 const pos=k=>[grid.x+(k%grid.w)*grid.cell,grid.y+Math.floor(k/grid.w)*grid.cell,heights.getInt16(k*2,true)/100];
 const cell=p=>Math.round((p[1]-grid.y)/grid.cell)*grid.w+Math.round((p[0]-grid.x)/grid.cell);
 const plan=(goal)=>{const st=kesarganjStatus(),s=cell(st.pose),seen=new Int32Array(edges.length).fill(-2),queue=[s];seen[s]=-1;let g=-1;
 for(let i=0;i<queue.length;i++){let k=queue[i];if(goal(pos(k))){g=k;break;}for(let [b,d] of [[1,1],[2,-1],[4,grid.w],[8,-grid.w]]){let n=k+d;if((edges[k]&b)&&edges[n]&&seen[n]===-2){seen[n]=k;queue.push(n);}}}
 if(g<0)throw Error('No walk path');
 const cells=[];for(let k=g;k>=0;k=seen[k])cells.push(k);cells.reverse();
 const keep=[];for(let i=0;i<cells.length;i++)if(i===0||i===cells.length-1||cells[i]-cells[i-1]!==cells[i+1]-cells[i])keep.push(pos(cells[i]));
 return keep;
 };
 window.qaWalk={first,trail,walk,aim,buttonText,key,plan};
});
let w=await p.evaluate(()=>{const q=qaWalk;return q.walk(q.plan(p=>Math.hypot(p[0]-43,p[1]-129)<.28&&Math.abs(p[2]-5.0847)<.2),()=>false,2.55);});console.log('watchtower',w,await snap());assert.equal((await snap()).s.near,'tower');
let b=await p.evaluate(()=>{const q=qaWalk, end=q.trail.at(-1);return q.walk(q.plan(p=>Math.hypot(p[0]-end[0],p[1]-end[1])>3.5&&Math.hypot(p[0]-end[0],p[1]-end[1])<4.5&&Math.abs(p[2]-end[2])<.8),()=>{let st=kesarganjStatus(),d=Math.hypot(st.pose[0]-end[0],st.pose[1]-end[1]);if(d>2.4&&d<6.2){q.aim(Math.atan2(end[1]-st.pose[1],end[0]-st.pose[0]));__kesarganjCycle.step(.02);return !!q.buttonText('Record the figure');}return false;},2.55);});console.log('record approach',b,await snap());
await p.evaluate(()=>{qaWalk.buttonText('Record the figure')?.click();});
info=await snap();console.log('escape',info);if(info.s.story!=='escape')throw Error('Record not activated');
let back=await p.evaluate(()=>{const q=qaWalk, st=kesarganjStatus();let drop=q.trail.slice(Math.floor(q.trail.length*.50),Math.floor(q.trail.length*.63));return q.walk(q.plan(p=>drop.some(v=>Math.hypot(p[0]-v[0],p[1]-v[1])<.35&&Math.abs(p[2]-v[2])<.17)),()=>kesarganjStatus().story==='ending',3.35);});console.log('ending approach',back,await snap());
if((await snap()).s.story!=='ending')throw Error('No ending trigger');
await p.evaluate(()=>{for(let i=0;i<5;i++)__kesarganjCycle.step(.24)});
console.log('phone',await snap());
await p.evaluate(()=>{for(let i=0;i<17;i++)__kesarganjCycle.step(.24)});

await p.evaluate(()=>{for(let i=0;i<3;i++)__kesarganjCycle.step(.24)});const glitch=await snap();console.log('glitch',glitch);assert.equal(glitch.s.story,'ending');assert.equal(glitch.glitch,'signal-lost');
await p.evaluate(()=>{for(let i=0;i<3;i++)__kesarganjCycle.step(.24)});const complete=await snap();console.log('complete',complete);assert.equal(complete.s.story,'complete');assert.ok(!complete.body.includes('phone-shot'));const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('kesarganj-roam-v1')));assert.equal(saved?.story,'complete');assert.deepEqual(saved.pose,complete.s.pose);
await p.reload({waitUntil:'domcontentloaded',timeout:90000});await p.waitForFunction(()=>typeof kesarganjStatus==='function',undefined,{timeout:90000});
const loaded=await snap();console.log('reloaded',loaded,'errors',bad);assert.equal(loaded.s.viewMode,'3D');assert.equal(loaded.s.story,'complete');assert.deepEqual(loaded.s.pose,complete.s.pose);assert.equal(bad.length,0);
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
