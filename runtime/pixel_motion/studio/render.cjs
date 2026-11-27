'use strict';
/* Local portrait look renderer. Draws RGB pixels directly; no network or assets. */
const fs = require('node:fs'), path = require('node:path');
const {spawnSync} = require('node:child_process');
const W = 180, H = 320, FPS = 24, FRAMES = 96;
const BAYER = [0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const SWATCH = {
  tech:['#e9c09e','#f5e0b4','#dcb892','#9d7b65','#344f59','#7ca29a','#e77f66','#f7e2ae'],
  story:['#59426e','#e5a67b','#766481','#574a65','#3d364f','#8b9d79','#e07965','#ffe0a0'],
  bhakti:['#695370','#e4af80','#c5947a','#936867','#543d52','#739493','#e5a954','#ffe4ac'],
  finance:['#ebcfa5','#fae6bb','#d3ad84','#a67f6f','#39545b','#81ad90','#c37455','#ffe6a0'],
};
const DIRECTIONS = {'01_tech_lifestyle_news':'tech','02_ai_storytelling':'story','03_bhakti_spiritual':'bhakti','04_finance_wealth':'finance'};
const COLORS = new Map();
const rgb = (s) => {
  if (!COLORS.has(s)) {
    const n=Number.parseInt(s.slice(1),16); COLORS.set(s,[n>>16,(n>>8)&255,n&255]);
  }
  return COLORS.get(s);
};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rng=(s)=>()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
const lerp=(a,b,k)=>a+(b-a)*k;
function makeFrame(buffer) {
  function rect(x,y,w,h,c) {
    x=Math.round(x);y=Math.round(y);w=Math.round(w);h=Math.round(h);
    const [r,g,b]=rgb(c);
    for(let j=Math.max(0,y);j<Math.min(H,y+h);j++)
      for(let i=Math.max(0,x);i<Math.min(W,x+w);i++){
        const z=3*(j*W+i);buffer[z]=r;buffer[z+1]=g;buffer[z+2]=b;
      }
  }
  function poly(p,c) {
    const ys=p.map(a=>a[1]);
    for(let y=Math.max(0,Math.floor(Math.min(...ys)));y<Math.min(H,Math.max(...ys));y++){
      const xs=[];
      p.forEach(([a,b],i)=>{
        const [u,v]=p[(i+1)%p.length];
        if((b<=y+.5&&v>y+.5)||(v<=y+.5&&b>y+.5))xs.push(a+(y+.5-b)*(u-a)/(v-b));
      });
      xs.sort((a,b)=>a-b);
      for(let i=0;i+1<xs.length;i+=2){
        const l=Math.ceil(xs[i]-.5), r=Math.ceil(xs[i+1]-.5); rect(l,y,r-l,1,c);
      }
    }
  }
  function disc(x,y,rx,ry,c,opacity=1) {
    x=Math.round(x);y=Math.round(y);rx=Math.max(1,Math.round(rx));ry=Math.max(1,Math.round(ry));
    for(let i=-rx;i<=rx;i++)for(let j=-ry;j<=ry;j++)
      if((i/rx)**2+(j/ry)**2<=1&&BAYER[((j+y)&3)*4+((i+x)&3)]/16<opacity)rect(x+i,y+j,1,1,c);
  }
  function shade(x,y,w,h,a,b,amount) {
    rect(x,y,w,h,a);
    for(let i=x;i<x+w;i++)for(let j=y;j<y+h;j++)if(BAYER[(j&3)*4+(i&3)]<16*amount)rect(i,j,1,1,b);
  }
  const glyphs={'+':['010','111','010'],'.':['000','000','010'],':':['010','000','010'],'*':['101','010','101']};
  function ascii(phase,c){
    for(let y=10;y<95;y+=8)for(let x=10;x<170;x+=8) {
      const g=Object.values(glyphs)[(Math.floor(x/8)*11+Math.floor(y/8)*7+phase)%4];
      g.forEach((row,j)=>[...row].forEach((a,i)=>{if(a==='1')rect(x+i,y+j,1,1,c)}));
    }
  }
  return {rect,poly,disc,shade,ascii};
}
function mix(a,b,t){
  const A=rgb(a),B=rgb(b);
  return '#'+A.map((n,i)=>Math.round(lerp(n,B[i],t)).toString(16).padStart(2,'0')).join('');
}
function renderFrame(preset,frame,effects={},palette=null) {
  if(!Object.hasOwn(SWATCH,preset))throw new Error('Unknown preset: '+preset);
  if(!Number.isInteger(frame)||frame<0)throw new Error('Frame must be a nonnegative integer');
  if(palette!==null&&(!Array.isArray(palette)||palette.length!==8||palette.some(x=>!/^#[0-9a-f]{6}$/i.test(x))))throw new Error('Palette must contain 8 hex colors');
  const [sky,light,land,shadeColor,dark,tint,accent,shine]=palette||SWATCH[preset];
  const buffer=Buffer.alloc(W*H*3);
  const {rect:r,poly:p,disc:d,shade:s,ascii}=makeFrame(buffer);
  const held=Math.floor(frame/2)*2,t=held/FPS,cam=Math.sin(frame/FPS*.92);
  const move=(factor)=>Math.round(cam*factor);
  const ground=235;
  const levels=Array.from({length:6},(_,i)=>mix(sky,light,i/5));
  for(let y=0;y<ground;y++){
    const z=clamp((y-6)/ground,0,.999)*5,i=Math.floor(z);
    s(0,y,W,1,levels[i],levels[i+1],z-i);
  }
  const sunX=preset==='bhakti'?117:126;
  d(sunX+move(1),81,24,24,shine,.60);d(sunX+move(1),81,17,17,light);
  p([[-25,203],[18+move(4),158],[47,172],[81+move(4),143],[127,175],[170+move(3),151],[205,194],[205,241],[-25,241]],land);
  p([[-25,211],[8,186],[44+move(8),204],[86,173],[115+move(8),189],[146,181],[204,199],[204,241],[-25,241]],shadeColor);
  r(0,ground,W,H-ground,dark);
  const random=rng(4769),noise=Array.from({length:72},()=>[random(),random(),random()]);
  function block(x,y,w,h,c1,c2,c3) {
    const dx=Math.max(4,Math.round(w*.31)), dy=Math.max(3,Math.round(dx*.50));
    p([[x,y],[x+w,y],[x+w+dx,y-dy],[x+dx,y-dy]],c3);
    r(x,y,w,h,c1);
    p([[x+w,y],[x+w+dx,y-dy],[x+w+dx,y+h-dy],[x+w,y+h]],c2);
  }
  function stack(x,y,n,roof) {
    for(let i=0;i<n;i++)block(x,y-i*5,28,6,land,shadeColor,shine);
    const k=y-n*5;
    if(roof)p([[x-3,k+1],[x+12,k-13],[x+30,k],[x+37,k-4],[x+21,k-17],[x+12,k-13],[x+30,k]],accent);
    r(x+6,k+7,5,6,shine);r(x+18,k+7,5,6,light);
  }
  function rays(){
    if(effects.rays===false)return;
    for(let y=62;y<235;y++)for(let x=10;x<170;x++) {
      const u=(x-(118-(y-62)*.41));
      if(u>=0&&u<7+(y-62)*.18&&BAYER[(y&3)*4+(x&3)]<4)r(x,y,1,1,shine);
    }
  }
  function rain() {
    if(!effects.rain)return;
    for(const [u,v,w] of noise){
      const x=Math.floor(u*W),y=Math.floor((v*H+held*(1.5+w))%H);
      for(let i=0;i<3;i++)r(x-i,y+i,1,1,w>.8?light:tint);
    }
  }
  function sparks(x,y,count){
    if(effects.particles===false)return;
    noise.slice(0,count).forEach(([u,v,w])=>{
      let a=(v+t*.38)%1;
      r(x+Math.round((u-.5)*a*57),y-Math.round(a*52),w>.84?2:1,1,a<.4?shine:accent);
    });
  }
  function hero(x,y){
    r(x+1,y+1,7,6,dark);r(x+2,y,5,5,shine);r(x,y+5,8,9,tint);
    r(x+1,y+13,2,5,dark);r(x+5,y+13,2,5,dark);
  }
  if(preset==='tech'){
    r(0,199,W,121,shadeColor);r(0,205,W,65,land);r(0,269,W,4,shine);
    r(0,204,W,1,light);r(0,257,W,1,shadeColor);
    r(133,202,28,4,dark);r(145,156,2,49,dark);
    p([[132,155],[137,136],[154,136],[165,155]],tint);r(133,155,31,3,shine);
    p([[17,238],[42,229],[57,236],[32,246]],light);r(29,240,15,1,shadeColor);
    const x=64+move(3);
    block(x,132,51,102,dark,tint,shine);r(x+4,138,43,87,light);
    r(x+7,142,37,12,tint);r(x+10,147,18,2,shine);
    for(let i=0;i<4;i++){r(x+9,159+i*13,32,9,shadeColor);r(x+11,162+i*13,Math.min(26,10+i*4+Math.round(t*3)),3,i===0?accent:tint);}
    block(25,211,16,17,tint,dark,shine);r(32,218,8,3,dark);
    d(83,236,32,6,dark,.45);sparks(112,210,12);
  }else if(preset==='story'){
    r(0,225,W,95,tint);p([[0,308],[96,232],[109,231],[70,320],[0,320]],land);
    for(let i=0;i<7;i++){
      const x=5+i*24+move(7),h=9+(i*13)%19;
      r(x,224-h,13,h,land);p([[x-2,225-h],[x+6,216-h],[x+15,225-h]],shadeColor);
      r(x+4,227-h,2,3,shine);
    }
    stack(20+move(6),225,5,true);stack(116+move(9),198,5,true);stack(81+move(13),248,7,true);
    for(let i=0;i<3;i++)block(21+i*9+move(14),274-i*2,12,7,shadeColor,dark,land);
    for(const [x,y,z] of [[13,247,6],[156,243,10],[161,273,12],[15,284,10],[126,290,8]]){
      r(x,y,2,z,dark);d(x+1,y-3,z*.7,z*.75,dark);d(x-1,y-5,z*.55,z*.52,tint,.72);
    }
    const x=58+Math.round(t*10),y=276-Math.round(t*9);
    if(effects.smears!==false&&held%24===12){r(x-10,y+6,14,2,accent);r(x-7,y+9,7,1,shine);}
    hero(x,y);sparks(x,y+10,15);
  }else if(preset==='bhakti'){
    r(0,224,W,96,dark);p([[38,320],[68,220],[113,220],[154,320]],shadeColor);
    for(const [x,y,h] of [[24,231,119],[50,224,89],[128,224,89],[152,231,119]]){
      r(x,y-h,7,h,shadeColor);r(x+1,y-h,2,h,shine);r(x-3,y-h-4,13,5,land);r(x-4,y-3,16,4,tint);
      for(let k=0;k<3;k++)r(x-1,y-h+5+k*4,9,1,land);
    }
    const x=89+move(3);
    p([[37,135],[90,99],[145,134],[145,144],[36,144]],accent);r(36,136,109,5,shine);
    rays();block(x-23,244,46,13,land,shadeColor,accent);d(x,239,14,4,accent);
    d(x,229,5,10+(held%6),accent,.84);d(x,230,3,6,shine);
    for(let i=0;i<10;i++)r(x-9+i*2+move(2),265+i*3,5+(i%3)*3,1,i%2===0?tint:accent);
    sparks(x,221,29);
  }else{
    r(0,211,W,109,shadeColor);
    r(0,216,W,1,light);r(0,306,W,1,land);
    d(26,256,16,5,dark,.6);r(15,236,21,15,light);d(25,236,11,4,shine);d(25,236,8,2,accent);
    r(35,239,4,7,light);r(37,241,2,3,shadeColor);
    p([[21,230],[147,209],[177,277],[47,298]],land);
    for(let i=0;i<10;i++)p([[31+i*2,237+i*5],[148+i*2,217+i*5],[149+i*2,218+i*5],[32+i*2,238+i*5]],shine);
    for(let i=0;i<4;i++){
      const a=12+Math.round(clamp(t*.57,0,1)*(16+i*16));
      block(45+i*23+move(2),249-a,16,a,i===2?accent:tint,dark,shine);
    }
    for(let i=0;i<6;i++){d(136,265-i*3,14,4,accent);d(135,264-i*3,12,3,shine,.65);}
    sparks(133,264,8);
  }
  if(effects.ascii)ascii(Math.floor(held/12),tint);
  rain();
  return buffer;
}
function encode(args){
  const {preset,out,effects={},palette=null}=args;
  fs.mkdirSync(out,{recursive:true});
  const frame=(n)=>renderFrame(preset,n,effects,palette);
  const ff=(input,extra)=> {
    const res=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','rawvideo','-pixel_format','rgb24','-video_size',W+'x'+H,'-framerate',String(FPS),'-i','-','-vf','scale=720:1280:flags=neighbor',...extra],{input});
    if(res.status!==0)throw new Error(String(res.stderr||res.error));
  };
  const stem=path.join(out,preset);
  ff(frame(52),['-frames:v','1','-threads','1',stem+'.png']);
  const frames=[];for(let i=0;i<FRAMES;i++)frames.push(frame(i));
  ff(Buffer.concat(frames),['-an','-c:v','libx264','-pix_fmt','yuv420p','-crf','16','-movflags','+faststart',stem+'.mp4']);
  return {preset,frames:FRAMES,fps:FPS,width:720,height:1280,still:stem+'.png',video:stem+'.mp4'};
}
module.exports={renderFrame,encode,DIRECTIONS};
if(require.main===module){
  const args=JSON.parse(process.argv[2]||'{}');
  if(!args.preset||!args.out)throw new Error('Provide JSON with preset and out');
  process.stdout.write(JSON.stringify(encode(args))+'\n');
}
