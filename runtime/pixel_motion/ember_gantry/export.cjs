/* Headless export using the exact drawing code from the HTML. Node.js + FFmpeg. */
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=require('node:path'), {spawnSync}=require('node:child_process');
function canvas(){
 const el={width:304,height:192};
 el.getContext=()=>{
   const width=el.width,height=el.height,data=Buffer.alloc(width*height*3);
   el.pixels=data;
   return {fillStyle:'#000000',drawImage(src,x,y){assert.equal(x+y,0);src.pixels.copy(data);},
    fillRect(x,y,w,h){const s=this.fillStyle;assert.match(s,/^#[0-9a-f]{6}$/i);const q=parseInt(s.slice(1),16);
      for(let j=Math.max(0,y);j<Math.min(height,y+h);j++)for(let i=Math.max(0,x);i<Math.min(width,x+w);i++){
         const a=3*(j*width+i);data[a]=q>>16;data[a+1]=q>>8;data[a+2]=q;
      }
    }};
 };return el;
}
const art=canvas(),elements={art,play:{},seek:{},rate:{},readout:{}},window={};
const document={querySelector:s=>elements[s.slice(1)],createElement:canvas};
const html=fs.readFileSync(path.join(__dirname,'pixel-launch.html'),'utf8');
vm.runInNewContext(html.match(/<script>([\s\S]+)<\/script>/)[1],{
 document,window,URLSearchParams,location:{search:'?capture'},performance,matchMedia:()=>({matches:true})
});
const {frame,config:{width,height,fps,frames,hold}}=window.pixelLaunch;
const pixels=(i,h)=>{frame(i,h);return Buffer.from(art.pixels);};
assert(pixels(50).equals(pixels(51)));
assert(!pixels(50,1).equals(pixels(51,1)));
assert(!pixels(44).equals(pixels(92)));
assert(pixels(44).equals(pixels(44)));
elements.rate.onclick();assert.match(elements.rate.textContent,/On ones/);
elements.seek.value='92';elements.seek.oninput();assert.match(elements.readout.textContent,/^92/);
const output=process.argv[2]||path.resolve(__dirname,'..');
const arg=['-hide_banner','-loglevel','error','-y','-f','rawvideo','-pixel_format','rgb24','-video_size',width+'x'+height,'-framerate',String(fps),'-i','-','-vf','scale=912:576:flags=neighbor'];
function ff(input,extra,file){
 const r=spawnSync('ffmpeg',[...arg,...extra,path.join(output,file)],{input,encoding:'utf8'});
 if(r.status!==0)throw new Error(r.stderr||String(r.error));
}
ff(pixels(52),['-frames:v','1','-threads','1'],'Ember Gantry.png');
const all=[];for(let f=0;f<frames;f+=hold){const p=pixels(f);for(let h=0;h<hold;h++)all.push(p);}
ff(Buffer.concat(all),['-an','-c:v','libx264','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart'],'Ember Gantry.mp4');
console.log('Verified: deterministic poses, 2-frame holds, different launch poses, and seek/timing handlers.');
