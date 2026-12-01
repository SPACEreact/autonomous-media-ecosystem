export function riverCrossSection(river,y){
  let i=1;
  while(i<river.length-1&&river[i][0]<y)i++;
  const [a,b]=[river[i-1],river[i]];
  const t=Math.max(0,Math.min(1,(y-a[0])/(b[0]-a[0])));
  return [a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
}
export const BERTH_INSET=1.72;
export function pathSample(points,arc,distance){
  let i=1;
  while(i<arc.length-1&&arc[i]<distance)i++;
  const a=points[i-1],b=points[i];
  const f=(distance-arc[i-1])/Math.max(1e-9,arc[i]-arc[i-1]);
  return {
    pose:a.map((x,j)=>x+(b[j]-x)*f),
    yaw:Math.atan2(b[1]-a[1],b[0]-a[0]),
  };
}
function pathArc(points){
  const arc=[0];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i];
    arc.push(arc[i-1]+Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]));
  }
  return arc;
}
// Deterministic guided roam, shared by both GPU view and map fallback.
export class Roam {
  constructor(map, start='entry') {
    this.map=map;this.node=start;
    const ferry=map.routes.find(r=>r.kind==='ferry');
    this.ferryPath=ferry?.points;
    this.ferryArc=this.ferryPath?pathArc(this.ferryPath):null;this.leg=null;this.ferryDock='dock';this.legs=[];
    this.visited=new Set([start]); this.events=[];
    this.pose=this.positionAtNode(start);this.yaw=-Math.PI/2;
  }
  positionAtNode(id) {
    let e=this.map.routes.find(r=>r.kind==='walk'&&r.a===id);
    if(e)return [...e.points[0]];
    e=this.map.routes.find(r=>r.kind==='walk'&&r.b===id);
    if(!e)throw new Error('No land endpoint: '+id);
    return [...e.points.at(-1)];
  }
  edges(node,kinds=['walk']) {
    return this.map.routes.filter(r=>kinds.includes(r.kind)&&(r.a===node||r.b===node))
      .map(r=>({route:r,to:r.a===node?r.b:r.a}));
  }
  plan(to) {
    if(this.leg||to===this.node)return false;
    // A walk plan never includes a ferry; it needs an explicit boarding action.
    const prev=new Map([[this.node,null]]), q=[this.node];
    for(let i=0;i<q.length;i++){
      const from=q[i];
      for(const edge of this.edges(from)) {
        if(prev.has(edge.to))continue;
        q.push(edge.to);prev.set(edge.to,{...edge,from});
      }
    }
    if(!prev.has(to))return false;
    const d=[];for(let n=to;n!==this.node;n=prev.get(n).from)d.unshift(prev.get(n));
    this.legs=d;return this.next();
  }
  next() {
    if(!this.legs.length)return false;
    const e=this.legs.shift();
    return this.activate(e.route,e.to);
  }
  activate(route,to) {
    const points=(route.a===this.node?route.points:[...route.points].reverse()).map(x=>[...x]);
    // Export acceptance requires the same stance at every land/boat junction.
    const arc=pathArc(points);
    this.leg={route,points,to,arc,length:arc.at(-1),distance:0,mode:route.kind};
    this.node=null;this.update(0);return true;
  }
  ferry() {
    if(this.leg||!(this.node==='dock'||this.node==='landing'))return false;
    const same=this.node,to=same==='dock'?'landing':'dock';
    const route=this.map.routes.find(r=>r.kind==='ferry');
    if(!route)return false;
    if(this.ferryDock!==same){
      this.ferryDock=same;this.events.push({kind:'called',at:same});return 'called';
    }
    this.events.push({kind:'boarded',at:same});
    this.activate(route,to);return 'boarded';
  }
  ferryPhase(){
    const g=this.leg;
    if(g?.mode!=='ferry')return null;
    return g.distance<BERTH_INSET?'boarding':g.distance>g.length-BERTH_INSET?'landing':'sailing';
  }
  ferryPose(){
    if(!this.ferryPath)return null;
    const g=this.leg;
    const length=this.ferryArc.at(-1);
    // The deck remains stationary for the walk from jetty to boat and back.
    const distance=g?.mode==='ferry'?(g.to==='landing'?g.distance:length-g.distance):
      this.ferryDock==='dock'?0:length;
    return pathSample(this.ferryPath,this.ferryArc,Math.max(BERTH_INSET,Math.min(length-BERTH_INSET,distance)));
  }
  update(distance) {
    const g=this.leg;if(!g||!Number.isFinite(distance)||distance<0)return;
    g.distance=Math.min(g.length,g.distance+distance);
    let i=1;while(i<g.arc.length-1&&g.arc[i]<g.distance)i++;
    const a=g.points[i-1],b=g.points[i],f=(g.distance-g.arc[i-1])/Math.max(1e-9,g.arc[i]-g.arc[i-1]);
    this.pose=a.map((x,j)=>x+(b[j]-x)*f);
    const p=g.points[Math.max(0,i-2)],q=g.points[Math.min(g.points.length-1,i+2)];
    this.yaw=Math.atan2(q[1]-p[1],q[0]-p[0]);
    if(g.distance<g.length)return;
    this.node=g.to;this.leg=null;this.visited.add(this.node);
    if(g.mode==='ferry')this.ferryDock=this.node;
    this.events.push({kind:'arrived',at:this.node,via:g.mode});
    this.next();
  }
}
