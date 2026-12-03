// Proximity-based 3D Web Audio soundscape for Kesarganj Roam.
// Bundled directly without module syntax for both live lookdev and offline HTML.
function createProximityAudio(world,opts={}){
  const CLIPS={
    river:'river_water.mp3',
    forest:'forest_birds_wind.mp3',
    temple:'temple_bell.mp3',
    village:'village_ambience.mp3',
    footstep_dirt:'footstep_dirt.mp3',
    footstep_wood:'footstep_wood.mp3',
  };
  const FALLBACK_INTERIORS=[
    {id:'blue-balcony',min:[45.6,154.6,2.5],max:[50.4,159.4,9.5]},
    {id:'tile-cottage',min:[44.0,162.8,2.5],max:[48.0,167.2,9.5]},
  ];
  const FOREST_ZONES=[
    [52,168,36,0.95],
    [28,108,36,1.0],
    [142,95,38,0.95],
  ];
  const TEMPLE_POS=[126,68];
  const TOWN_POS=[60,115];

  const baseUrl=(opts.baseUrl??'audio/').replace(/\/?$/,'/');
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  const damp=(cur,target,rate,dt)=>cur+(target-cur)*(1-Math.exp(-Math.max(0,rate)*Math.max(0,dt)));

  const hasBrowser=typeof window!=='undefined'&&typeof document!=='undefined';
  const AudioCtx=hasBrowser?(window.AudioContext||window.webkitAudioContext||null):null;
  const canFetch=hasBrowser&&typeof fetch==='function'&&(typeof location==='undefined'||location.protocol!=='file:'||Boolean(opts.baseUrl));

  let ctx=null,masterGain=null,outdoorFilter=null,stepBus=null,cricketGain=null;
  let unlocked=false,muted=Boolean(opts.muted),volume=Number.isFinite(opts.volume)?clamp(opts.volume,0,1):0.72;
  let started=false,loadingStarted=false;
  let stepDist=0,bellTimer=2.5,stepsTriggered=0,bellsTriggered=0;
  let prevPose=null;

  const rawData=new Map();
  const buffers=new Map();
  const stepWindows=new Map();
  const channels={
    river:{gain:0,pan:0,nodeGain:null,nodePan:null,src:null},
    forest:{gain:0,pan:0,nodeGain:null,nodePan:null,src:null},
    temple:{gain:0,pan:0,nodeGain:null,nodePan:null,src:null},
    village:{gain:0,pan:0,nodeGain:null,nodePan:null,src:null},
  };
  let filterHz=18000,insideInterior=false,onChangeCb=typeof opts.onChange==='function'?opts.onChange:null;

  function notifyChange(){
    if(onChangeCb){
      try{onChangeCb(api.getState());}catch{}
    }
  }

  function extractStepWindows(buf){
    const ch=buf.getChannelData(0);
    const sr=buf.sampleRate||44100;
    const win=Math.max(1,Math.floor(sr*0.02));
    const maxScan=Math.min(ch.length,Math.floor(sr*4.5));
    const energies=[];
    for(let i=0;i+win<=maxScan;i+=win){
      let sum=0;
      for(let j=i;j<i+win;j++)sum+=ch[j]*ch[j];
      energies.push({t:i/sr,rms:Math.sqrt(sum/win)});
    }
    energies.sort((a,b)=>b.rms-a.rms);
    const picked=[];
    for(const e of energies){
      if(e.rms<0.015)break;
      if(picked.every(t=>Math.abs(t-e.t)>0.42)){
        picked.push(Math.max(0,e.t-0.015));
        if(picked.length>=4)break;
      }
    }
    return picked.length?picked:[0];
  }

  function ensureGraph(){
    if(ctx||!AudioCtx)return Boolean(ctx);
    try{
      ctx=new AudioCtx();
      masterGain=ctx.createGain();
      masterGain.gain.value=muted?0:volume;
      masterGain.connect(ctx.destination);

      outdoorFilter=ctx.createBiquadFilter();
      outdoorFilter.type='lowpass';
      outdoorFilter.frequency.value=filterHz;
      outdoorFilter.Q.value=0.7;
      outdoorFilter.connect(masterGain);

      stepBus=ctx.createGain();
      stepBus.gain.value=0.45;
      stepBus.connect(masterGain);

      // Quiet twin-tone cricket pulse; generated locally so night has its own sound bed.
      cricketGain=ctx.createGain();cricketGain.gain.value=0;cricketGain.connect(outdoorFilter);
      for(const frequency of [3750,3824]){
        const osc=ctx.createOscillator();osc.type='sine';osc.frequency.value=frequency;
        osc.connect(cricketGain);osc.start();
      }

      for(const key of Object.keys(channels)){
        const g=ctx.createGain();
        g.gain.value=channels[key].gain;
        const p=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():null;
        if(p){
          p.pan.value=channels[key].pan;
          p.connect(g);
        }
        g.connect(outdoorFilter);
        channels[key].nodeGain=g;
        channels[key].nodePan=p;
      }
      if(ctx.state==='running')unlocked=true;
      return true;
    }catch{
      ctx=null;
      return false;
    }
  }

  async function decodeClip(key,arr){
    if(!ctx||buffers.has(key))return;
    try{
      const copy=arr.slice(0);
      const buf=await ctx.decodeAudioData(copy);
      buffers.set(key,buf);
      if(key==='footstep_dirt'||key==='footstep_wood'){
        stepWindows.set(key,buf.duration>0.7?extractStepWindows(buf):[0]);
      }
      if(unlocked)startLoops();
    }catch{}
  }

  function startLoading(){
    if(loadingStarted||!canFetch)return;
    loadingStarted=true;
    for(const [key,file] of Object.entries(CLIPS)){
      fetch(baseUrl+file).then(res=>{
        if(!res.ok)return null;
        return res.arrayBuffer();
      }).then(arr=>{
        if(!arr||!arr.byteLength)return;
        rawData.set(key,arr);
        if(ctx)decodeClip(key,arr);
      }).catch(()=>{});
    }
  }

  function startLoops(){
    if(!ctx||!unlocked)return;
    for(const key of ['river','forest','village']){
      const ch=channels[key];
      const buf=buffers.get(key);
      if(!buf||ch.src)continue;
      try{
        const src=ctx.createBufferSource();
        src.buffer=buf;
        src.loop=true;
        src.connect(ch.nodePan||ch.nodeGain);
        src.start(0,Math.random()*Math.min(4,buf.duration*0.25));
        ch.src=src;
      }catch{}
    }
    started=true;
  }

  function unlock(){
    if(!ensureGraph())return;
    for(const [key,arr] of rawData.entries()){
      if(!buffers.has(key))decodeClip(key,arr);
    }
    if(ctx.state==='suspended'){
      try{
        const p=ctx.resume();
        if(p&&typeof p.then==='function'){
          p.then(()=>{
            unlocked=ctx.state==='running';
            if(unlocked)startLoops();
            notifyChange();
          }).catch(()=>{});
        }
      }catch{}
    }else if(ctx.state==='running'){
      unlocked=true;
      startLoops();
      notifyChange();
    }
  }

  if(hasBrowser){
    ensureGraph();
    startLoading();
    const onGesture=()=>{
      unlock();
      if(unlocked){
        window.removeEventListener?.('pointerdown',onGesture);
        window.removeEventListener?.('keydown',onGesture);
      }
    };
    window.addEventListener?.('pointerdown',onGesture,{passive:true});
    window.addEventListener?.('keydown',onGesture,{passive:true});
  }

  function stereoPan(px,py,sx,sy,yaw){
    const dx=sx-px,dy=sy-py;
    const dist=Math.hypot(dx,dy);
    if(dist<0.25)return 0;
    const rightDot=dx*Math.sin(yaw)-dy*Math.cos(yaw);
    const atten=Math.min(1,dist/4.0);
    return clamp((rightDot/dist)*atten,-0.92,0.92);
  }

  function riverProximity(px,py){
    const pts=world?.river;
    if(!Array.isArray(pts)||!pts.length)return {dist:999,x:px,y:py};
    let bestD=Infinity,bestX=px,bestY=py;
    for(let i=0;i<pts.length;i++){
      const [ry,rcx,rw]=pts[i];
      const dCenter=Math.hypot(px-rcx,py-ry);
      const dBank=Math.max(0,dCenter-rw);
      if(dBank<bestD){bestD=dBank;bestX=rcx;bestY=ry;}
    }
    return {dist:bestD,x:bestX,y:bestY};
  }

  function isInsideBox(pose,box){
    if(!box||!pose)return false;
    let min,max;
    if(Array.isArray(box.min)&&Array.isArray(box.max)){
      min=box.min;max=box.max;
    }else if(Array.isArray(box.bounds)&&box.bounds.length===2){
      [min,max]=box.bounds;
    }else if(Number.isFinite(box.minX)&&Number.isFinite(box.maxX)){
      min=[box.minX,box.minY,box.minZ??-99];
      max=[box.maxX,box.maxY,box.maxZ??99];
    }else if(Array.isArray(box.center)&&Array.isArray(box.halfExtents)){
      min=box.center.map((v,i)=>v-box.halfExtents[i]);
      max=box.center.map((v,i)=>v+box.halfExtents[i]);
    }else{
      return false;
    }
    const zMin=min.length>2?min[2]:-99,zMax=max.length>2?max[2]:99;
    return pose[0]>=min[0]&&pose[0]<=max[0]&&pose[1]>=min[1]&&pose[1]<=max[1]&&pose[2]>=zMin-0.3&&pose[2]<=zMax+0.3;
  }

  function playOneShot(key,gainVal,panVal,pitch,sliceDur){
    if(!ctx||!unlocked||muted||!buffers.has(key))return false;
    const buf=buffers.get(key);
    try{
      const now=ctx.currentTime;
      const src=ctx.createBufferSource();
      src.buffer=buf;
      src.playbackRate.value=pitch;

      const g=ctx.createGain();
      const targetBus=key==='temple'?channels.temple.nodeGain:stepBus;
      if(!targetBus)return false;

      let outNode=g;
      if(key!=='temple'&&typeof ctx.createStereoPanner==='function'){
        const p=ctx.createStereoPanner();
        p.pan.value=clamp(panVal,-0.8,0.8);
        g.connect(p);
        p.connect(targetBus);
      }else{
        g.connect(targetBus);
      }

      if(sliceDur&&buf.duration>0.7){
        const wins=stepWindows.get(key)||[0];
        const offset=wins[stepsTriggered%wins.length];
        g.gain.setValueAtTime(0.0001,now);
        g.gain.linearRampToValueAtTime(gainVal,now+0.012);
        g.gain.exponentialRampToValueAtTime(0.0001,now+sliceDur);
        src.start(now,offset,sliceDur+0.02);
      }else{
        g.gain.setValueAtTime(0.0001,now);
        g.gain.linearRampToValueAtTime(gainVal,now+0.015);
        g.gain.setValueAtTime(gainVal,now+Math.max(0.02,buf.duration-0.12));
        g.gain.exponentialRampToValueAtTime(0.0001,now+buf.duration);
        src.start(now);
      }
      return true;
    }catch{
      return false;
    }
  }

  function applyNodeParams(dt){
    if(!ctx)return;
    const now=ctx.currentTime;
    const tau=Math.max(0.04,Math.min(0.25,dt||0.06));
    if(masterGain){
      masterGain.gain.setTargetAtTime(muted?0:volume,now,0.04);
    }
    if(outdoorFilter){
      outdoorFilter.frequency.setTargetAtTime(filterHz,now,tau);
    }
    for(const key of Object.keys(channels)){
      const ch=channels[key];
      if(ch.nodeGain)ch.nodeGain.gain.setTargetAtTime(ch.gain,now,tau);
      if(ch.nodePan)ch.nodePan.pan.setTargetAtTime(ch.pan,now,tau);
    }
  }

  function update(pose,yaw=0,speed=0,dt=1/60,night=0,interiors=null,onFerry=false){
    if(!Array.isArray(pose)||pose.length<3||!pose.every(Number.isFinite))return;
    const stepDt=Number.isFinite(dt)?clamp(dt,0,0.25):1/60;
    const nightAmt=clamp(Number(night)||0,0,1);
    if(cricketGain&&ctx){
      const pulse=Math.pow(Math.max(0,Math.sin(ctx.currentTime*17)),8);
      cricketGain.gain.setTargetAtTime((muted?0:1)*nightAmt*pulse*(insideInterior?0.007:0.018),ctx.currentTime,0.025);
    }

    let moveSpeed=Number.isFinite(speed)?speed:0;
    if(!Number.isFinite(speed)&&prevPose&&stepDt>0.001){
      moveSpeed=Math.hypot(pose[0]-prevPose[0],pose[1]-prevPose[1])/stepDt;
    }
    const boxes=Array.isArray(interiors)&&interiors.length?interiors:
      (Array.isArray(world?.interiors)&&world.interiors.length?world.interiors:FALLBACK_INTERIORS);
    insideInterior=boxes.some(b=>isInsideBox(pose,b));
    if(prevPose===null){
      filterHz=insideInterior?850:18000;
    }else{
      filterHz=damp(filterHz,insideInterior?850:18000,8.5,stepDt);
    }
    prevPose=[pose[0],pose[1],pose[2]];

    // 1. River proximity + directional stereo pan
    const rv=riverProximity(pose[0],pose[1]);
    const riverProx=Math.pow(clamp(1-rv.dist/48,0,1),1.6);
    channels.river.gain=clamp(riverProx*0.62*(insideInterior?0.65:1.0),0,1);
    channels.river.pan=stereoPan(pose[0],pose[1],rv.x,rv.y,yaw);

    // 2. Forest birds & wind (turnoff canopy, forest grove, east bank; quieter at night)
    let bestForest=0,bestFx=pose[0],bestFy=pose[1];
    for(const [fx,fy,rad,wt] of FOREST_ZONES){
      const d=Math.hypot(pose[0]-fx,pose[1]-fy);
      const p=Math.pow(clamp(1-d/rad,0,1),1.3)*wt;
      if(p>bestForest){bestForest=p;bestFx=fx;bestFy=fy;}
    }
    const dayBirds=1-0.68*nightAmt;
    channels.forest.gain=clamp((0.04+bestForest*0.52)*dayBirds*(insideInterior?0.55:1.0),0,1);
    channels.forest.pan=stereoPan(pose[0],pose[1],bestFx,bestFy,yaw);

    // 3. Temple bell & high ridge breeze near [126, 68]
    const dTemple=Math.hypot(pose[0]-TEMPLE_POS[0],pose[1]-TEMPLE_POS[1]);
    const templeProx=Math.pow(clamp(1-dTemple/58,0,1),1.35);
    channels.temple.gain=clamp(templeProx*0.72,0,1);
    channels.temple.pan=stereoPan(pose[0],pose[1],TEMPLE_POS[0],TEMPLE_POS[1],yaw);

    if(templeProx>0.08&&!muted){
      bellTimer-=stepDt;
      if(bellTimer<=0){
        bellTimer=8.0+Math.random()*5.0;
        if(playOneShot('temple',0.42+templeProx*0.25,channels.temple.pan,0.97+Math.random()*0.06,0)){
          bellsTriggered++;
        }
      }
    }else{
      bellTimer=Math.min(bellTimer,2.5);
    }

    // 4. Village countryside ambience
    const dTown=Math.hypot(pose[0]-TOWN_POS[0],pose[1]-TOWN_POS[1]);
    const townWeight=clamp(1-dTown/90,0,1);
    channels.village.gain=clamp((0.14+0.14*townWeight)*(1-0.35*nightAmt)*(1-riverProx*0.35)*(insideInterior?0.50:1.0),0,1);
    channels.village.pan=0;

    // 5. Footstep cadence synced to walking distance
    if(!onFerry&&moveSpeed>0.25){
      stepDist+=moveSpeed*stepDt;
      if(stepDist>=0.72){
        stepDist%=0.72;
        const clip=insideInterior?'footstep_wood':'footstep_dirt';
        const pitch=0.92+Math.random()*0.16;
        const stepPan=(stepsTriggered%2===0?-0.08:0.08);
        if(playOneShot(clip,insideInterior?0.48:0.42,stepPan,pitch,0.24)){
          stepsTriggered++;
        }
      }
    }else{
      stepDist=Math.min(stepDist,0.25);
    }

    applyNodeParams(stepDt);
  }

  const api={
    update,
    unlock,
    toggle(){
      muted=!muted;
      if(!muted)unlock();
      applyNodeParams(0.05);
      notifyChange();
      return !muted;
    },
    setMuted(next){
      muted=Boolean(next);
      if(!muted)unlock();
      applyNodeParams(0.05);
      notifyChange();
      return muted;
    },
    setVolume(v){
      if(!Number.isFinite(Number(v)))return volume;
      volume=clamp(Number(v),0,1);
      applyNodeParams(0.05);
      notifyChange();
      return volume;
    },
    getState(){
      return {
        supported:Boolean(AudioCtx),
        unlocked,
        started,
        muted,
        volume,
        interior:insideInterior,
        filterHz:Math.round(filterHz),
        footstepSurface:insideInterior?'wood':'dirt',
        loadedClips:[...buffers.keys()],
        fetchedClips:[...rawData.keys()],
        gains:{
          river:Number(channels.river.gain.toFixed(4)),
          forest:Number(channels.forest.gain.toFixed(4)),
          temple:Number(channels.temple.gain.toFixed(4)),
          village:Number(channels.village.gain.toFixed(4)),
        },
        pans:{
          river:Number(channels.river.pan.toFixed(4)),
          forest:Number(channels.forest.pan.toFixed(4)),
          temple:Number(channels.temple.pan.toFixed(4)),
        },
        stepsTriggered,
        bellsTriggered,
      };
    },
  };

  if(hasBrowser){
    try{window.__kesarganjAudio=api;}catch{}
  }
  return api;
}
