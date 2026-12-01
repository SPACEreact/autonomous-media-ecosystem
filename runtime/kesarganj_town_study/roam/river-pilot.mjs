import {BERTH_INSET,pathSample} from './route.mjs';

// Pilot the river reach between the railway and highway bridges.
export class RiverPilot {
  constructor(data,roam){
    this.river=data.river;
    const length=roam.ferryArc.at(-1);
    this.docks=['dock','landing'].map((id,i)=>({
      id,shore:roam.positionAtNode(id),
      boat:pathSample(roam.ferryPath,roam.ferryArc,i?length-BERTH_INSET:BERTH_INSET)
    }));
    this.state=null;
  }
  start(id){
    const berth=this.docks.find(b=>b.id===id);
    if(!berth||this.state)return false;
    this.berth=berth;
    this.boat={pose:[...berth.boat.pose],yaw:berth.boat.yaw+(id==='landing'?Math.PI:0)};
    this.camera=[...berth.shore];
    this.speed=0;
    this.clock=0;
    this.state='board';
    return true;
  }
  nearby(){
    if(this.state!=='sail')return null;
    return this.docks.find(b=>Math.hypot(b.boat.pose[0]-this.boat.pose[0],b.boat.pose[1]-this.boat.pose[1])<3.25)??null;
  }
  dock(){
    const berth=this.nearby();
    if(!berth)return false;
    this.berth=berth;
    this.from={pose:[...this.boat.pose],yaw:this.boat.yaw};
    this.clock=0;this.state='align';
    return true;
  }
  inChannel(x,y){
    if(y<34||y>190)return false;
    let i=1;
    while(this.river[i][0]<y)i++;
    const [a,b]=[this.river[i-1],this.river[i]];
    const t=(y-a[0])/(b[0]-a[0]);
    const center=a[1]+(b[1]-a[1])*t,width=a[2]+(b[2]-a[2])*t;
    return Math.abs(x-center)<width-1.15;
  }
  update(dt,throttle,steer){
    if(!this.state)return null;
    const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
    this.clock+=dt;
    if(this.state==='sail'){
      const {pose,yaw}=this.boat;
      const target=throttle>0?3.45:throttle<0?-1.25:0;
      this.speed+=(target-this.speed)*Math.min(1,dt*2.35);
      this.boat.yaw=yaw+steer*dt*(.44+Math.min(1.2,Math.abs(this.speed)*.36));
      const x=pose[0]+Math.cos(this.boat.yaw)*this.speed*dt;
      const y=pose[1]+Math.sin(this.boat.yaw)*this.speed*dt;
      if(this.inChannel(x,y))this.boat.pose=[x,y,pose[2]];
      else this.speed=0;
      this.camera=[...this.boat.pose];
    }else if(this.state==='align'){
      const f=Math.min(1,this.clock/1.1), eased=f*f*(3-2*f);
      this.boat.pose=blend(this.from.pose,this.berth.boat.pose,eased);
      const target=this.berth.boat.yaw-this.from.yaw;
      this.boat.yaw=this.from.yaw+Math.atan2(Math.sin(target),Math.cos(target))*eased;
      this.camera=[...this.boat.pose];
      if(f===1){this.state='leave';this.clock=0;}
    }else{
      const f=Math.min(1,this.clock/1.38);
      const entering=this.state==='board';
      this.camera=blend(this.berth.shore,this.berth.boat.pose,entering?f:1-f);
      if(f===1){
        this.state=entering?'sail':null;this.clock=0;
        if(!entering)return this.berth.id;
      }
    }
    return null;
  }
}
