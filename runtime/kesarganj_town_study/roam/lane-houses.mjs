// Dynamic glowing porch lanterns & dreamlike meadow dusk orbs paired with Blender-modeled houses.
function buildLaneHouses(scene,plan=[]){
  const orbMat=new THREE.MeshBasicMaterial({color:0xffb24a,transparent:true,opacity:0.0,toneMapped:false});
  const warmLamp=new THREE.MeshBasicMaterial({color:0xffd888,toneMapped:false});
  const orbGeo=new THREE.SphereGeometry(1,12,10);
  const orbs=[];
  // Dreamlike glowing meadow/grove orbs (warm twilight field spheres)
  const meadowSpots=[
    [56.5,167,5.4,.28],[58.2,163,5.2,.36],[55.4,158,5.1,.24],[59.6,154,5.0,.42],
    [54.2,147,4.9,.26],[61.0,145,4.8,.34],[42.0,152,5.6,.30],[40.5,134,5.2,.36],
    [37.2,126,5.1,.28],[64.0,98,3.6,.24],[73.5,93,3.5,.28],[122.0,70,5.2,.30],
    [148.0,105,3.2,.38],[152.5,108,3.1,.30],[23.5,94,4.2,.36]
  ];
  for(const [x,y,z,r] of meadowSpots){
    const m=new THREE.Mesh(orbGeo,orbMat);
    m.position.set(x,y,z+r*.45);
    m.scale.setScalar(r);
    scene.add(m);
    orbs.push(m);
  }
  const porchLanterns=[[50.65,156.6,7.65],[48.2,165.7,7.55],[72.0,94.0,5.55],[78.6,102.5,7.95]];
  for(const [x,y,z] of porchLanterns){
    const m=new THREE.Mesh(orbGeo,warmLamp);
    m.position.set(x,y,z);
    m.scale.setScalar(.13);
    scene.add(m);
  }
  return (night,lampMat)=>{
    const dusk=THREE.MathUtils.smoothstep(night,.12,.68);
    orbMat.opacity=dusk*.94;
    for(const m of orbs)m.visible=dusk>.01;
    if(lampMat){
      lampMat.emissiveIntensity=.45+night*2.1;
    }
  };
}
