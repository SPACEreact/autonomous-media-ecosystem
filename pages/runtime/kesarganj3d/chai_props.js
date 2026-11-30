import * as THREE from 'three';
import { texMat, wood } from './textures.js?v=mx323qnm';

export function makeChaiBucket(scene) {
  const basket = new THREE.Group();
  scene.add(basket);
  basket.position.set(2.49,6.84,-3.07);
  const woodGrain = ['#a96a3d','#89542f'].map((color,i) =>
    texMat('wood','chai-stave-'+i,() => wood(color,17+i),.098,.18));
  const jute = new THREE.MeshLambertMaterial({color:'#c49b66'});
  const metal = new THREE.MeshLambertMaterial({color:'#514030'});
  function mesh(parent,shape,material,x,y,z) {
    const item = new THREE.Mesh(shape,material);
    item.position.set(x,y,z);
    parent.add(item);
    return item;
  }
  mesh(basket,new THREE.CylinderGeometry(.24,.185,.045,18),woodGrain[1],0,0,0);
  for(let i=0;i<14;i++) {
    const angle=i*Math.PI*2/14;
    const stave=mesh(basket,new THREE.BoxGeometry(.098,.18,.026),woodGrain[i%2],
      Math.sin(angle)*.217,.1,Math.cos(angle)*.217);
    stave.rotation.y=angle;
  }
  for(const y of [.045,.17]) {
    const rim=mesh(basket,new THREE.TorusGeometry(.226,.017,5,20),metal,0,y,0);
    rim.rotation.x=Math.PI/2;
  }
  for(const side of [-1,1]) {
    const tie=mesh(basket,new THREE.CylinderGeometry(.011,.011,.30,10),jute,side*.105,.23,0);
    tie.rotation.z=side*.77;
  }
  mesh(basket,new THREE.SphereGeometry(.029,10,7),jute,0,.33,0);
  const rope=mesh(scene,new THREE.CylinderGeometry(.015,.015,1,12),jute,2.49,4,-3.07);
  return {basket,rope};
}

export function makeChaiCup(parent) {
  const cup=new THREE.Group();
  parent.add(cup);
  const canvas=document.createElement('canvas');
  canvas.width=64;
  canvas.height=64;
  const ctx=canvas.getContext('2d');
  const glaze=ctx.createLinearGradient(0,0,0,64);
  glaze.addColorStop(0,'#e1c595');
  glaze.addColorStop(.47,'#b9885d');
  glaze.addColorStop(.91,'#d5b783');
  glaze.addColorStop(1,'#e0cfac');
  ctx.fillStyle=glaze;
  ctx.fillRect(0,0,64,64);
  for(let i=0;i<384;i++){
    ctx.fillStyle=i%2?'#81523d20':'#f5ddb928';
    ctx.fillRect(i*37%64,Math.floor(i*23.93)%64,1,1);
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  const ceramic=new THREE.MeshStandardMaterial({map:texture,roughness:.28});
  function add(shape,material,x,y,z) {
    const m=new THREE.Mesh(shape,material);
    m.position.set(x,y,z);
    m.castShadow=true;
    cup.add(m);
    return m;
  }
  add(new THREE.CylinderGeometry(.068,.046,.115,20),ceramic,0,.063,0);
  add(new THREE.TorusGeometry(.066,.006,6,20),ceramic,0,.124,0).rotation.x=Math.PI/2;
  add(new THREE.TorusGeometry(.029,.009,6,16),ceramic,.067,.07,0);
  add(new THREE.CylinderGeometry(.061,.061,.009,20),new THREE.MeshStandardMaterial({
    color:'#a36238',roughness:.245
  }),0,.117,0);
  const ripple=add(new THREE.RingGeometry(.79,1,26),new THREE.MeshBasicMaterial({
    color:'#e4b579',transparent:true,opacity:0,depthWrite:false
  }),0,.124,0);
  ripple.castShadow=false;
  ripple.rotation.x=-Math.PI/2;
  function stir(age) {
    const phase=Math.max(0,Math.min(1,age/.63));
    ripple.scale.setScalar(.009+phase*.046);
    ripple.material.opacity=age>=0?.45*(1-phase):0;
  }
  return {cup,stir};
}

export function makeTowerShutter(scene) {
  const frame=new THREE.Group();
  frame.position.set(-15.56,11.35,10.66);
  frame.userData.keep=true;
  scene.add(frame);
  const hinge=new THREE.Group();
  hinge.position.set(.19,0,-.026);
  frame.add(hinge);
  const box=(parent,w,h,d,color,x,z)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshLambertMaterial({color}));
    mesh.position.set(x,0,z);
    parent.add(mesh);
  };
  box(frame,.41,.64,.04,'#51332a',0,0);
  box(hinge,.37,.57,.035,'#53352a',-.19,0);
  for(const x of [-.30,-.19,-.08]) box(hinge,.028,.54,.015,'#836249',x,-.018);
  hinge.rotation.y=-1.1;
  return hinge;
}
