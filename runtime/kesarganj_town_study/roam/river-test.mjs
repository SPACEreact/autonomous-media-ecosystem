import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Roam} from './route.mjs';
import {RiverPilot} from './river-pilot.mjs';
const data=JSON.parse(readFileSync(process.argv[2],'utf8'));
const roam=new Roam(data);
const river=new RiverPilot(data,roam);
const dt=.05;
const arrive=()=>{let id;for(let i=0;i<55;i++)id=river.update(dt,0,0)??id;return id;};
function cross(start,finish,path){
  assert(river.start(start));
  assert.equal(river.state,'board');
  assert.equal(arrive(),undefined);
  assert.equal(river.state,'sail');
  for(const [x,y] of path){
    for(let i=0;;i++){
      const [px,py]=river.boat.pose;
      if(Math.hypot(x-px,y-py)<1.2)break;
      assert(i<190,`continuous approach to ${x}, ${y}`);
      const angle=Math.atan2(y-py,x-px)-river.boat.yaw;
      const error=Math.atan2(Math.sin(angle),Math.cos(angle));
      river.update(dt,Math.abs(error)<.6?1:0,Math.max(-1,Math.min(1,error*4)));
      assert(river.inChannel(...river.boat.pose));
    }
  }
  assert.equal(river.nearby().id,finish);
  assert(river.dock());
  assert.equal(arrive(),finish);
  assert.equal(river.state,null);
  assert.deepEqual(river.camera,roam.positionAtNode(finish));
}
const path=[[85,49],[96,52],[106,61]];
cross('dock','landing',[...path,[114,65]]);
cross('landing','dock',[...path.reverse(),[77,51]]);
assert(river.start('dock'));
arrive();
for(let i=0;i<90;i++)river.update(dt,0,1);
for(let i=0;i<550;i++){
  river.update(dt,1,0);
  assert(river.inChannel(...river.boat.pose));
}
assert.equal(river.speed,0);
assert.equal(river.dock(),false);
console.log('Pilot reached both docks, disembarked and stopped at the river boundary.');
