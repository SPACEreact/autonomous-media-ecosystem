import {riverCrossSection} from './route.mjs';

// Drawn as real geometry and scheduled in world space along the river.
function swimmer(rings,palette,fluke){
  const xyz=[], colors=[], indices=[], sides=10;
  for(const [x,width,height,offset] of rings){
    for(let i=0;i<sides;i++){
      const u=i*2*Math.PI/sides,z=Math.sin(u),f=.5+.5*z;
      xyz.push(x,Math.cos(u)*width,offset+z*height);
      colors.push(...palette[0].map((c,j)=>Math.round(c+(palette[1][j]-c)*f)),255);
    }
  }
  for(let k=1;k<rings.length;k++)for(let j=0;j<sides;j++){
    const a=(k-1)*sides+j,b=(k-1)*sides+(j+1)%sides;
    indices.push(a,b,b+sides,a,b+sides,a+sides);
  }
  const fin=(vertices)=>{
    const start=xyz.length/3;
    for(const v of vertices){xyz.push(...v);colors.push(...palette[1],255);}
    indices.push(start,start+1,start+2);
  };
  for(const side of [-1,1]){
    const root=rings[Math.floor(rings.length/2)],tail=rings[0][0];
    const size=rings.at(-1)[0]-tail;
    fin([[root[0],side*root[1],-.02],[root[0]-.14*size,side*root[1]*1.95,-.064*size],
      [root[0]-.16*size,side*root[1],-.02]]);
    fin(fluke?[[tail+.14,0,0],[tail-.09,side*.29,.015],[tail+.09,side*.13,0]]:
      [[tail+.03,0,0],[tail-.080,0,side*.053],[tail-.05,.02,0]]);
  }
  return [new Float32Array(xyz),new Uint8Array(colors),new Uint32Array(indices),7];
}
export function wildlifeMeshes(mesh){
  const dolphin=mesh(...swimmer([
    [-.89,.022,.027,-.008],[-.56,.064,.075,.008],[-.19,.14,.15,.012],
    [.08,.179,.185,0],[.31,.151,.156,.004],[.49,.091,.111,-.005],
    [.56,.060,.074,-.031],[.73,.040,.033,-.065],[.81,.01,.009,-.075]
  ],[[170,153,128],[105,112,107]],true));
  const fish=mesh(...swimmer([
    [-.15,.009,.010,0],[-.08,.028,.048,0],[.02,.041,.064,0],
    [.10,.027,.041,0],[.16,.003,.012,0]
  ],[[211,200,148],[84,121,111]],false));
  const glow=mesh(new Float32Array([-.023,0,0,0,-.023,0,.023,0,0,0,.023,0,0,0,-.025,0,0,.025]),
    new Uint8Array(Array.from({length:6},()=>[255,214,108,255]).flat()),
    new Uint32Array([0,1,4,1,2,4,2,3,4,3,0,4,0,1,5,1,2,5,2,3,5,3,0,5]),8);
  return {dolphin,fish,glow};
}
export function wildlifeAt(data,time,night,eye){
  if(!data?.river)return [];
  const close=(x,y,r)=>(x-eye[0])**2+(y-eye[1])**2<r*r;
  const output=[];
  for(const [reach,phase,length] of [[52,2,38],[103,13,47]]){
    const cycle=((time+phase)%39)/39, y=reach+cycle*length;
    const [center,width]=riverCrossSection(data.river,y);
    const x=center+Math.sin(cycle*2*Math.PI)*width*.31;
    if(!close(x,y,54))continue;
    const [cNext]=riverCrossSection(data.river,y+.35);
    const yaw=Math.atan2(.35,cNext-center+Math.cos(cycle*2*Math.PI)*width*.31*.35/length);
    for(let j=0;j<2;j++){
      const breach=Math.max(0,Math.sin(time*.57+phase-j*.68));
      if(breach<.38||cycle<.07||cycle>.92)continue;
      output.push({kind:'dolphin',pose:[x-j*1.5,y-j*2.2,data.waterline-.40+.57*breach],yaw,
        pitch:Math.cos(time*.57+phase-j*.68)*.34});
    }
  }
  for(let j=0;j<14;j++){
    const y=49+(j%5)*4.9+Math.sin(time*.53+j*2.2)*1.2;
    const [center,width]=riverCrossSection(data.river,y);
    const offset=Math.sin(time*.40+j*1.8),x=center+offset*width*.78;
    const jump=Math.sin(time*2.85+j*10.66);
    if(jump>.93&&close(x,y,29))output.push({kind:'fish',pose:[x,y,data.waterline-.25+jump*.40],yaw:j*2.1+time*.45,pitch:jump*.21});
  }
  if(night>.36){
    const endpoint=(id)=>data.routes.find(r=>r.kind==='walk'&&r.b===id)?.points?.at(-1);
    for(const [group,place] of ['grove','pond','east_pond','dock'].entries()){
      const anchor=endpoint(place);
      if(!anchor||!close(anchor[0],anchor[1],19))continue;
      for(let i=0;i<10;i++){
        const phase=group*3.04+i*2.37;
        const pulse=Math.sin(time*(1.18+.03*i)+phase);
        if(pulse<.21)continue;
        const angle=phase+time*.17;
        output.push({kind:'glow',pose:[anchor[0]+Math.cos(angle)*(1+i*.29),
          anchor[1]+Math.sin(angle)*(1+i*.24),anchor[2]+.75+.31*Math.sin(time*.9+phase)],yaw:angle});
      }
    }
  }
  return output;
}
