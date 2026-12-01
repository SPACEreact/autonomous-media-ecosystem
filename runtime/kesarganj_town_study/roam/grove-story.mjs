// Rhea's investigation takes place on the collision-checked town trails.
export class GroveStory {
  constructor(data){
    this.trail=data.routes.find(r=>r.a==='tower'&&r.b==='grove')?.points;
    this.stage='idle';
    this.clock=0;
    this.phone=null;
    this.night=0;
  }
  restore(stage){
    if(['search','escape','complete'].includes(stage)){
      this.stage=stage;
      this.night=stage==='complete'?0:1;
    }
  }
  get checkpoint(){return this.stage==='ending'?'escape':this.stage;}
  get witness(){return this.trail?.at(-1);}
  action(near,pose,yaw){
    if(!this.trail)return null;
    if(this.stage==='idle'&&near==='rhea')return 'Investigate the grove';
    if(this.stage!=='search'||!pose)return null;
    const [x,y,z]=this.witness;
    const dx=x-pose[0],dy=y-pose[1],bearing=Math.atan2(dy,dx);
    const distance=Math.hypot(dx,dy);
    const aligned=Math.cos(yaw-bearing)>.86;
    if(distance>2.2&&distance<6.5&&Math.abs(z-pose[2])<1&&aligned)return 'Record the figure';
    return null;
  }
  interact(near,pose,yaw){
    const action=this.action(near,pose,yaw);
    if(!action)return false;
    this.stage=this.stage==='idle'?'search':'escape';
    this.clock=0;
    return true;
  }
  update(dt,pose){
    const afterDark=this.stage==='search'||this.stage==='escape'||this.stage==='ending';
    this.night+=(Number(afterDark)-this.night)*Math.min(1,dt*.7);
    if(this.stage==='escape'&&pose){
      this.clock+=dt;
      const trail=this.trail;
      const drop=trail.slice(Math.floor(trail.length*.50),Math.floor(trail.length*.63));
      if(drop.some(p=>Math.hypot(p[0]-pose[0],p[1]-pose[1])<.6&&Math.abs(p[2]-pose[2])<.24)){
        this.phone=[...pose];
        this.stage='ending';
        this.clock=0;
      }
    }else if(this.stage==='ending'){
      this.clock+=dt;
      if(this.clock>=6.4)this.stage='complete';
    }
  }
  shot(){
    if(this.stage==='search'||this.stage==='escape'){
      const pose=this.witness;
      const trailYaw=Math.atan2(this.trail.at(-4)[1]-pose[1],this.trail.at(-4)[0]-pose[0]);
      const turn=this.stage==='escape'?Math.min(1,this.clock/.48):0;
      return {actor:pose,yaw:trailYaw+2*(1-turn*turn*(3-2*turn))};
    }
    if(this.stage!=='ending')return null;
    const goal=this.trail.findIndex(p=>Math.hypot(p[0]-this.phone[0],p[1]-this.phone[1])<.60);
    const toward=this.trail.slice(goal+3).reverse();
    // Interpolate on the same measured centerline used for pedestrian movement.
    const f=Math.min(toward.length-1,Math.max(0,(this.clock-.65)*(toward.length-1)/4.55));
    const i=Math.floor(f),j=Math.min(i+1,toward.length-1);
    const actor=toward[i].map((v,k)=>v+(toward[j][k]-v)*(f-i));
    const [x,y,z]=this.phone;
    const yaw=Math.atan2(actor[1]-y,actor[0]-x);
    const eyeHeight=.13+1.48*Math.pow(Math.max(0,1-this.clock/.52),2);
    const tilt=-.48*Math.max(0,1-this.clock/.52)+.58*Math.min(1,this.clock/4.4);
    return {actor,yaw:yaw+Math.PI,camera:{pose:[x,y,z],yaw,tilt,eyeHeight}};
  }
  hint(){
    if(this.stage==='search')return 'Rhea’s report · Head past the watchtower to the grove. Point your camera at the figure.';
    if(this.stage==='escape')return 'It saw you. Run back toward the watchtower.';
    if(this.stage==='complete')return 'Investigation complete · Rhea made it back. The phone stayed behind.';
    return '';
  }
}
