import * as THREE from 'three';
import { makeNewspaper } from './newspaper.js?v=mx32jk6m';
import { makeChaiBucket, makeChaiCup, makeTowerShutter } from './chai_props.js?v=mx32jk6m';
import { POSES3D } from './voxel.js?v=mx32jk6m';

const clamp = x => THREE.MathUtils.clamp(x, 0, 1);
const ease = x => THREE.MathUtils.smoothstep(x, 0, 1);
const mix = THREE.MathUtils.lerp;

export function setUpChai(scene, [vikram, kabir, rhea], timeline, setFx) {
  Object.assign(POSES3D, {
    stretch: { upper_arm_l: [0, 0, 2.64], upper_arm_r: [0, 0, -2.64], forearm_l: [-.15, 0, .2], forearm_r: [-.15, 0, -.2], head: [-.24, 0, 0] },
    read: { upper_arm_l: [-.82, 0, .14], upper_arm_r: [-.82, 0, -.14], forearm_l: [-.71, 0, -.25], forearm_r: [-.71, 0, .25], head: [.14, 0, 0] },
    reach: { upper_arm_r: [-1.23, 0, -.10], forearm_r: [-.18, 0, 0], head: [.23, 0, 0] },
    dance: { head: [-.08, 0, .18], torso: [0, .15, -.1] },
    type: { torso: [.27, 0, 0], head: [.28, 0, 0] }
  });
  const material = color => new THREE.MeshLambertMaterial({color});
  const group = (parent, x=0, y=0, z=0) => {
    const object = new THREE.Group();
    object.position.set(x,y,z); parent.add(object); return object;
  };
  const add = (parent, geometry, color, x,y,z) => {
    const mesh = new THREE.Mesh(geometry, typeof color === 'string' ? material(color) : color);
    mesh.position.set(x,y,z); parent.add(mesh); return mesh;
  };
  const box = (p,w,h,d,c,x,y,z) => add(p,new THREE.BoxGeometry(w,h,d),c,x,y,z);
  const cylinder = (p,rt,rb,h,c,x,y,z) => add(p,new THREE.CylinderGeometry(rt,rb,h,18),c,x,y,z);
  const sphere = (p,sx,sy,sz,c,x,y,z) => {
    const mesh=add(p,new THREE.SphereGeometry(1,10,7),c,x,y,z);
    mesh.scale.set(sx,sy,sz); return mesh;
  };
  const newspaper = makeNewspaper(scene);
  const { paper } = newspaper;
  paper.position.set(.24,1.44,-3.26);

  const { basket, rope } = makeChaiBucket(scene);
  const { cup, stir } = makeChaiCup(scene);
  const coins=group(basket);
  for(const [x,z] of [[-.059,.04],[-.025,.067],[-.09,.013]]){
    cylinder(coins,.027,.027,.009,'#e4bc64',x,.033,z);
  }

  const cat = group(scene,-16.36,10.67,-6.76);
  const fur='#bd713d', cream='#eac6a0', stripe='#7e4830';
  sphere(cat,.20,.105,.105,fur,-.02,.09,0);
  sphere(cat,.095,.097,.083,cream,.14,.153,.015);
  const catHead=group(cat,.14,.155,.015);
  sphere(catHead,.088,.073,.075,fur,.013,.02,0);
  for(const z of [-.046,.047]){
    const ear=add(catHead,new THREE.ConeGeometry(.045,.11,3),fur,-.005,.096,z);
    ear.rotation.z=-.25;
    sphere(catHead,.014,.016,.01,'#2b2823',.067,.029,z*1.37);
  }
  const tail=group(cat,-.15,.102,0);
  const tailMesh=add(tail,new THREE.TorusGeometry(.12,.025,8,18,Math.PI*1.31),stripe,-.055,0,.025);
  tailMesh.rotation.z=1.17;
  for(const x of [-.035,.034,.094]){
    const band=add(cat,new THREE.TorusGeometry(.098,.011,5,18,Math.PI),stripe,x,.092,0);
    band.rotation.y=Math.PI/2; band.rotation.x=-.09;
  }

  const shutter = makeTowerShutter(scene);

  const balconyDoor = scene.getObjectByName('vikram-balcony-door');
  if (balconyDoor) balconyDoor.rotation.y = balconyDoor.userData.door.swing;
  const chair = scene.getObjectByName('rhea-desk-chair');
  const localOffset = new THREE.Quaternion();
  const offsetAngles = new THREE.Euler();
  const world = new THREE.Matrix4();
  const parent = new THREE.Matrix4();
  function offset(actor, name, x, y, z) {
    const bone = actor.idleBones[name]?.b;
    if (bone) bone.quaternion.multiply(localOffset.setFromEuler(offsetAngles.set(x, y, z)));
  }
  let lastDust=-1, shutterDust=false;
  const wristGoal = new THREE.Vector3();
  function reach(actor, side, goal, weight) {
    if (weight <= 0) return;
    const upper=actor.idleBones['upperarm01.'+side].b;
    const lower=actor.idleBones['lowerarm01.'+side].b;
    const wrist=lower.getObjectByName('wrist'+side);
    if (!wrist) return;
    actor.root.updateMatrixWorld(true);
    const pivot=new THREE.Vector3(), current=new THREE.Vector3(), desired=new THREE.Vector3();
    wristGoal.copy(wrist.getWorldPosition(current)).lerp(goal,weight);
    const delta=new THREE.Quaternion(), parentQ=new THREE.Quaternion();
    for(let pass=0;pass<5;pass++) {
      for(const joint of [lower,upper]) {
        joint.getWorldPosition(pivot);
        wrist.getWorldPosition(current).sub(pivot).normalize();
        desired.copy(wristGoal).sub(pivot).normalize();
        joint.parent.getWorldQuaternion(parentQ).invert();
        delta.setFromUnitVectors(current.applyQuaternion(parentQ),desired.applyQuaternion(parentQ));
        joint.quaternion.premultiply(delta);
        joint.updateWorldMatrix(false,true);
      }
    }
  }
  function followLegs(actor, weight) {
    actor.root.updateMatrixWorld(true);
    for (const { b, src, off } of actor.bind) {
      if (!src.name?.startsWith('leg_') && !/^\w+leg01[LR]$/.test(b.name)) continue;
      world.multiplyMatrices(src.matrixWorld, off);
      parent.copy(b.parent.matrixWorld).invert();
      world.premultiply(parent);
      const target = new THREE.Quaternion().setFromRotationMatrix(world);
      const home = b.userData.chaiRest ??= b.quaternion.clone();
      b.quaternion.copy(home).slerp(target, weight);
      b.updateWorldMatrix(false, false);
    }
  }
  return (time,camera) => {
    let t = timeline.at(-1)[0];
    for (let i=1; i<timeline.length; i++) {
      const [src, dst] = timeline[i];
      if (time <= dst) {
        const [prevSrc, prevDst] = timeline[i-1];
        t = mix(prevSrc, src, (time-prevDst)/(dst-prevDst));
        break;
      }
    }
    paper.visible=t<8.95;
    paper.rotation.y=-.12;
    paper.rotation.x=-.1-1.40*ease((t-7.58)/.72);
    paper.position.y=mix(1.46,1.095,ease((t-7.57)/.73));
    if (paper.visible) {
      const settle=ease((t-7.57)/.73);
      newspaper.shape(t,settle);
    }
    if (t < 2) vikram.root.rotation.y = 0;
    if (t > 4.5 && t < 7.15) vikram.root.rotation.y = -.75;
    const dancing=envelope(t,16.6,18.7);
    const stretch = ease((t-.26)/.64)*(1-ease((t-1.23)/.59));
    const lean = envelope(t,4.05,7.35);
    const paperDown = ease((t-7.57)/.73);
    const read = 1-paperDown;
    const groove = Math.sin((t-16.6)*6.25)*dancing;
    offset(vikram,'head',-.18*stretch+.24*lean,0,0);
    offset(vikram,'spine05',.18*lean-.09*stretch,0,0);
    for (const [side, direction] of [['L',1],['R',-1]]) {
      offset(vikram,'upperarm01.'+side,-.80*lean-2.19*stretch,0,.52*direction*stretch);
      offset(vikram,'lowerarm01.'+side,-.37*lean-.65*stretch,0,0);
      offset(kabir,'upperarm01.'+side,-.49*read,0,.08*direction*read);
      offset(kabir,'lowerarm01.'+side,-.91*read,0,0);
      offset(rhea,'upperarm01.'+side,.18*groove*direction,0,.16*dancing*direction);
      offset(rhea,'lowerarm01.'+side,-.44*dancing,0,0);
    }
    offset(kabir,'head',.14*read-.17*envelope(t,9.75,11.9),0,0);
    const hold=1-ease((t-8.2)/.56);
    if (hold>0) {
      paper.updateWorldMatrix(true,false);
      reach(kabir,'L',paper.localToWorld(new THREE.Vector3(.285,-.135,.03)),hold);
      reach(kabir,'R',paper.localToWorld(new THREE.Vector3(-.285,-.135,.03)),hold);
    }
    if (vikram.morph && stretch>0) {
      const k=vikram.morph.morphTargetDictionary['mouth-open'];
      vikram.morph.morphTargetInfluences[k]=stretch*.40;
    }
    offset(rhea,'spine03',0,.08*groove,.095*groove);
    offset(rhea,'head',.07*Math.sin((t-16.6)*12)*dancing,0,-.06*groove);

    rhea.parts.torso.rotation.z += Math.sin((t-16.6)*9)*.20*dancing;
    rhea.parts.head.rotation.x += Math.sin((t-16.6)*18)*.09*dancing;
    const seated=ease((t-19.50)/.52);
    rhea.root.position.y = 9.81 - .40*seated;
    if (chair) {
      chair.position.z = .92 - .22*ease((t-18.64)/.65);
      if (t >= 19.35) {
        const sit = ease((t-19.35)/.41);
        rhea.root.position.x = mix(rhea.root.position.x,-15.45,sit);
        rhea.root.position.z = mix(rhea.root.position.z, -8.6+chair.position.z, sit);
        rhea.root.rotation.y *= 1-sit;
      }
    }
    for(const leg of Object.values(rhea.legs)){
      leg.hip.rotation.x -= 1.39*seated;
      leg.shin.rotation.x += 1.48*seated;
    }
    rhea.parts.torso.rotation.x += Math.sin(t*30)*.020*seated;
    offset(rhea,'spine05',.19*seated,0,0);
    offset(rhea,'head',.13*seated,0,0);
    followLegs(vikram,envelope(t,2.06,4.40));
    followLegs(kabir,envelope(t,9.03,10.39));
    followLegs(rhea,Math.max(envelope(t,18.64,19.66),seated));

    if (chair) {
      const drag=envelope(t,18.34,19.44);
      if (t>=18.69 && t<19.26 && time-lastDust>.26) {
        const contact=chair.localToWorld(new THREE.Vector3(-.18,.025,-.18));
        setFx.dustAt(contact.x,contact.y,contact.z,time,.33);
        lastDust=time;
      }
      const contact=chair.localToWorld(new THREE.Vector3(.16,.91,-.19));
      reach(rhea,'R',contact,drag);
    }
    const keys=ease((t-19.74)/.24);
    for(const [side,sign] of [['L',1],['R',-1]]) {
      const key=new THREE.Vector3(-15.40+sign*.07,10.51+.012*Math.sin(t*21+sign),-7.22);
      reach(rhea,side,key,keys);
    }
    const lift=ease((t-14.95)/1.40);
    basket.position.y=mix(mix(6.82,1.25,ease((t-11.9)/1.7)),6.99,lift);
    basket.position.x=2.49+Math.sin(t*5)*.025*Math.sin(Math.PI*ease((t-11.85)/1.9));
    basket.visible=t>=11.85;
    rope.visible=basket.visible;
    const ropeStart=7.44, ropeEnd=basket.position.y+.32;
    rope.position.set(basket.position.x,(ropeStart+ropeEnd)/2,-3.07);
    rope.scale.y=Math.max(.03,ropeStart-ropeEnd);
    cup.visible=t>=13.1;
    stir(t<14.94?t-14.21:t-14.97);
    const place=ease((t-13.48)/.75);
    cup.position.set(mix(2.18,basket.position.x+.032,place),basket.position.y+mix(.31,.026,place),mix(-2.78,-3.045,place));
    const grip=envelope(t,13.00,14.42);
    const collect=envelope(t,14.27,15.04);
    if (grip>0) {
      reach(kabir,'L',new THREE.Vector3(cup.position.x-.04,cup.position.y+.065,cup.position.z+.025),grip);
    }
    if (collect>0) {
      reach(kabir,'R',new THREE.Vector3(basket.position.x-.07,basket.position.y+.16,-3.00),collect);
    }
    if (t>=11.58&&t<13.35) {
      reach(vikram,'R',new THREE.Vector3(2.49,7.43,-3.05),envelope(t,11.58,13.35));
    }
    coins.visible=t<14.62;
    catHead.rotation.y=-.65*ease((t-21.6)/.28);
    tail.rotation.y=.24*Math.sin(t*2.3);
    shutter.rotation.y=-1.1*(1-ease((t-23.18)/.37));
    if (!shutterDust && t>=23.54) {
      setFx.dustAt(-15.55,11.05,10.6,time,.26);
      shutterDust=true;
    }
    camera.updateMatrixWorld();
    const viewDepth=position=>Math.max(.2,-position.clone().applyMatrix4(camera.matrixWorldInverse).z);
    if (t>=11.852&&t<15.50) {
      const target=t<13.101?basket.position:cup.position;
      return viewDepth(target);
    }
    if(t>=20.101) {
      const catZ=viewDepth(cat.position);
      const towerZ=viewDepth(new THREE.Vector3(-15,13.9,12));
      const pull=ease((t-21.75)/1.20);
      return 1/mix(1/catZ,1/towerZ,pull);
    }
    return null;
  };
}
function envelope(t, start, end) {
  return ease((t-start)/.3)*ease((end-t)/.3);
}
