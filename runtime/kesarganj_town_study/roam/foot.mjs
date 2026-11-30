// Runtime field exported from actual supports and swept obstacle edges.
export class FootField {
  constructor(g){
    this.g=g;this.w=g.w;
    const unpack=s=>Uint8Array.from(atob(s),v=>v.charCodeAt(0));
    const h=unpack(g.heights);this.edges=unpack(g.edges);this.h=new DataView(h.buffer);
    if(this.edges.length!==g.w*g.h||h.length!==2*this.edges.length)throw new Error('Walk field length');
  }
  cell(x,y){
    const g=this.g,i=Math.round((x-g.x)/g.cell),j=Math.round((y-g.y)/g.cell);
    return i<0||j<0||i>=g.w||j>=g.h?-1:j*g.w+i;
  }
  point(k){
    return [this.g.x+(k%this.w)*this.g.cell,this.g.y+Math.floor(k/this.w)*this.g.cell,this.z(k)];
  }
  z(k){return k<0?-327.68:this.h.getInt16(k*2,true)/100;}
  near(p,r=.60){
    let best=null,d=r;
    const s=this.g.cell,n=Math.ceil(r/s)+1;
    const k0=this.cell(p[0],p[1]);if(k0<0)return null;
    for(let iy=-n;iy<=n;iy++)for(let ix=-n;ix<=n;ix++){
      const k=k0+iy*this.w+ix;
      if(!this.edges[k])continue;
      const q=this.point(k),xy=Math.hypot(q[0]-p[0],q[1]-p[1]);
      if(xy>d||Math.abs(q[2]-p[2])>.25)continue;
      best=q;d=xy;
    }
    return best;
  }
  move(p,dx,dy){
    if(!Number.isFinite(dx)||!Number.isFinite(dy)||!p.every(Number.isFinite))return p;
    const len=Math.hypot(dx,dy);
    const scale=len>2?2/len:1;
    dx*=scale;dy*=scale;
    const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/(this.g.cell*.36)));
    let [x,y,z]=p, k=this.cell(x,y);
    if(k<0||this.z(k)<-300)return p;
    for(let i=0;i<steps;i++){
      const xx=x+dx/steps,yy=y+dy/steps;
      const nx=this.cell(xx,y);
      if(nx===k||(nx>=0&&(this.edges[k]&(dx>0?1:2)))){x=xx;k=nx;z=this.z(k);}
      const ny=this.cell(x,yy);
      if(ny===k||(ny>=0&&(this.edges[k]&(dy>0?4:8)))){y=yy;k=ny;z=this.z(k);}
    }
    return [x,y,z];
  }
}
