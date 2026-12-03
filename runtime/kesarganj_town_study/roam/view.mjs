export function mapView(el,map){
  const c=el.getContext('2d');if(!c)throw new Error('2D canvas unavailable');
  return (roam,unused,tilt,time)=>{
    const w=innerWidth,h=innerHeight;
    if(el.width!==w||el.height!==h){el.width=w;el.height=h;}
    c.fillStyle='#233b31';c.fillRect(0,0,w,h);
    const xa=28,xb=152,ya=0,yb=205,r=Math.min(w/(xb-xa+18),(h*.65)/(yb-ya));
    const sx=x=>w*.50+(x-(xa+xb)*.5)*r,sy=y=>h*.19+(yb-y)*r;
    c.strokeStyle='#375443';c.lineWidth=1;
    for(let i=0;i<19;i++){c.beginPath();c.ellipse(w*.5,h*.52,30+i*w/12,35+i*h/20,.18,0,Math.PI*2);c.stroke();}
    c.beginPath();map.river.forEach(([y,x,d],i)=>i?c.lineTo(sx(x-d),sy(y)):c.moveTo(sx(x-d),sy(y)));
    [...map.river].reverse().forEach(([y,x,d])=>c.lineTo(sx(x+d),sy(y)));c.closePath();c.fillStyle='#557e71';c.fill();
    for(const g of map.routes){
      c.beginPath();g.points.forEach(([x,y],i)=>i?c.lineTo(sx(x),sy(y)):c.moveTo(sx(x),sy(y)));
      c.lineWidth=g.kind==='ferry'?2:2.5;c.strokeStyle=g.kind==='ferry'?'#d6b87d':'#a5ac8a';c.setLineDash(g.kind==='ferry'?[5,4]:[]);c.stroke();
    }
    c.setLineDash([]);
    const ids=['entry','rhea','tower','houses','tea','aarav','ghat','dock','station','temple'];
    c.font='11px system-ui';c.textBaseline='middle';
    for(const id of ids){
      const loc=map.places[id],x=sx(loc.xy[0]),y=sy(loc.xy[1]);c.beginPath();c.arc(x,y,3.1,0,2*Math.PI);
      c.fillStyle=roam.visited.has(id)?'#ffdc98':'#bac7a4';c.fill();
      if(id!=='dock'){c.fillStyle='#f1e8ce';c.fillText(id==='temple'?'River temple':loc.label,x+7,y+1);}
    }
    c.beginPath();c.arc(sx(roam.pose[0]),sy(roam.pose[1]),6+Math.sin(time*2),0,Math.PI*2);c.fillStyle='#ffcc74';c.fill();
  };
}
export function compassView(el,map){
  const c=el.getContext('2d');
  if(!c)return ()=>{};
  const w=el.width,h=el.height;
  function trail(g,sx,sy){
    c.beginPath();
    for(let i=0;i<g.points.length;i++){
      const [x,y]=g.points[i];
      if(i)c.lineTo(sx(x),sy(y));else c.moveTo(sx(x),sy(y));
    }
  }
  return ([x,y],angle)=>{
    const sx=u=>w*.5+(u-x)*2.75,sy=v=>h*.5-(v-y)*2.75;
    c.fillStyle='#142b23';c.fillRect(0,0,w,h);
    c.beginPath();map.river.forEach(([y0,x0,d],i)=>i?c.lineTo(sx(x0-d),sy(y0)):c.moveTo(sx(x0-d),sy(y0)));
    [...map.river].reverse().forEach(([y0,x0,d])=>c.lineTo(sx(x0+d),sy(y0)));
    c.closePath();c.fillStyle='#48776c';c.fill();
    for(const g of map.routes){
      trail(g,sx,sy);c.lineWidth=3.1;c.strokeStyle=g.kind==='ferry'?'#dfbb79':'#829a7b';
      c.setLineDash(g.kind==='ferry'?[5,5]:[]);c.stroke();
    }
    c.setLineDash([]);
    for(const id of ['rhea','tower','tea','ghat','dock','landing','temple','station']){
      const [u,v]=map.places[id].xy;
      c.beginPath();c.arc(sx(u),sy(v),3,0,2*Math.PI);c.fillStyle='#eee5b8';c.fill();
    }
    c.beginPath();c.moveTo(w*.5+Math.cos(angle)*12,h*.5-Math.sin(angle)*12);
    for(const f of [-2.45,2.45])c.lineTo(w*.5+Math.cos(angle+f)*8,h*.5-Math.sin(angle+f)*8);
    c.closePath();c.fillStyle='#ffe3a3';c.fill();
    c.font='bold 17px system-ui';c.fillText('N',w-25,24);
  };
}
