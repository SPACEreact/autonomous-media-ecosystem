function painterMist(parent,color,opacity,sheets){
  const vaporTime={value:0}, vaporLight={value:1};
  const vapor=new THREE.ShaderMaterial({
    side:THREE.DoubleSide,transparent:true,depthWrite:false,
    uniforms:{time:vaporTime,light:vaporLight,color:{value:new THREE.Color(color)},opacity:{value:opacity}},
    vertexShader:`
      varying vec2 sheet;
      varying vec3 site;
      void main(){
        sheet=uv;
        site=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      uniform float time,light,opacity;
      uniform vec3 color;
      varying vec2 sheet;
      varying vec3 site;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float wash(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
          mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec2 edge=(sheet-.5)*2.;
        float feather=1.-smoothstep(.15,1.,dot(edge,edge));
        vec2 q=site.xy*vec2(.30,.71)+vec2(time*.038,site.z*.31);
        float drift=wash(q)*.75+wash(q*2.14)*.25;
        float fade=smoothstep(1.4,6.,distance(cameraPosition,site));
        gl_FragColor=vec4(color,feather*fade*smoothstep(.24,.87,drift)*opacity*light);
        #include <colorspace_fragment>
      }
    `
  });
  for(const [x,y,z,w,h,angle,pitch=0] of sheets){
    const haze=new THREE.Mesh(new THREE.PlaneGeometry(w,h),vapor);
    haze.position.set(x,y,z);
    haze.rotation.set(pitch,0,angle);
    parent.add(haze);
  }
  return (time,light)=>{
    vaporTime.value=time;
    vaporLight.value=light;
  };
}

// A festival dressing for the existing temple ascent. Route coordinates and
// the actual exported tread/terrain meshes determine where the dressing sits.
function dressTemple(scene,world,ground){
  const ascent=world.routes.find(r=>r.a==='landing'&&r.b==='temple');
  if(!ascent)return ()=>{};
  const points=ascent.points;
  const group=new THREE.Group();
  scene.add(group);
  const rng=(()=>{let value=283;return ()=>((value=Math.imul(1664525,value)+1013904223>>>0)/4294967296);})();
  const stone=new THREE.MeshStandardMaterial({color:0x746c68,roughness:.94});
  const brass=new THREE.MeshStandardMaterial({color:0xb88944,roughness:.55,metalness:.37});
  const clothMat=new THREE.MeshStandardMaterial({color:0xf6a54c,emissive:0xb94812,emissiveIntensity:.11,roughness:.94,side:THREE.DoubleSide});
  const timber=new THREE.MeshStandardMaterial({color:0x523a2b,roughness:.94});
  const marigold=new THREE.MeshStandardMaterial({roughness:.93});
  const cordMat=new THREE.LineBasicMaterial({color:0x735b40});
  const unity=new THREE.Vector3(0,1,0);
  const down=new THREE.Vector3(0,0,-1);
  const ray=new THREE.Raycaster();
  scene.updateMatrixWorld(true);
  function groundZ(x,y,z){
    ray.set(new THREE.Vector3(x,y,z+1.2),down);
    ray.far=2.6;
    return ray.intersectObjects(ground,false)[0]?.point.z;
  }
  function add(geometry,material,x,y,z){
    const mesh=new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    group.add(mesh);
    return mesh;
  }
  function pole(from,to){
    const axis=to.clone().sub(from);
    const mid=from.clone().lerp(to,.5);
    const mesh=add(new THREE.CylinderGeometry(.022,.034,axis.length(),7),timber,mid.x,mid.y,mid.z);
    mesh.quaternion.setFromUnitVectors(unity,axis.normalize());
  }

  const ribbons=[];
  const banner=new THREE.MeshStandardMaterial({color:0xe58332,emissive:0xad4619,emissiveIntensity:.12,roughness:.97,side:THREE.DoubleSide});
  function pennant(origin,yaw,length,drop,material=clothMat){
    const positions=new Float32Array(9*3*3), faces=[];
    for(let i=0;i<8;i++)for(let j=0;j<2;j++){
      const a=i*3+j;
      faces.push(a,a+3,a+1,a+1,a+3,a+4);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(positions,3));
    g.setIndex(faces);
    const flag=add(g,material,...origin);
    flag.rotation.z=yaw;
    flag.frustumCulled=false;
    // Cloth colour stays visible on the backlit side.
    flag.castShadow=false;
    ribbons.push({g,length,drop,phase:rng()*6.28});
  }
  function sample(index,offset,spread){
    const q=points[index],a=points[Math.max(0,index-1)],b=points[Math.min(points.length-1,index+1)];
    const dx=b[0]-a[0],dy=b[1]-a[1],norm=Math.hypot(dx,dy)||1;
    return [q[0]-dy/norm*offset+dx/norm*spread,q[1]+dx/norm*offset+dy/norm*spread,q[2]];
  }
  const flowerPositions=[];
  for(let i=4;i<points.length-2;i++){
    for(const side of [-1,1]){
      if(rng()<.22)continue;
      const patch=rng()<.26?12:4;
      for(let n=0;n<patch;n++){
        const p=sample(i,side*(.40+rng()*.26),(rng()-.5)*.22);
        const floor=groundZ(...p);
        if(floor!==undefined&&Math.abs(floor-p[2])<.26)flowerPositions.push([p[0],p[1],floor+.021,.023+rng()*.026]);
      }
    }
  }
  const anchors=[];
  for(const [i,side] of [[9,1],[18,1],[37,-1],[52,1],[63,1]]){
    const p=sample(i,side*1.08,0);
    const floor=groundZ(...p);
    if(floor===undefined||Math.abs(floor-p[2])>.82)continue;
    const [x,y]=p;
    add(new THREE.BoxGeometry(.37,.37,.22),stone,x,y,floor+.1);
    pole(new THREE.Vector3(x,y,floor+.17),new THREE.Vector3(x,y,floor+2.05));
    add(new THREE.SphereGeometry(.045,8,6),brass,x,y,floor+2.05);
    anchors.push([x,y,floor+1.98]);
    pennant([x,y,floor+1.98],1.07,.86,.40);
    for(let k=0;k<17;k++){
      const r=.055+rng()*.13,t=rng()*Math.PI*2;
      flowerPositions.push([x+Math.cos(t)*r,y+Math.sin(t)*r,floor+.22+rng()*.09,.034+rng()*.023]);
    }
  }
  for(let i=1;i<anchors.length;i++){
    const a=new THREE.Vector3(...anchors[i-1]), b=new THREE.Vector3(...anchors[i]);
    const length=a.distanceTo(b);
    if(length>8)continue;
    const curve=[];
    for(let j=0;j<=20;j++){
      const t=j/20,c=a.clone().lerp(b,t);
      c.z-=Math.sin(Math.PI*t)*.40;
      curve.push(c);
      if(j>0&&j<20&&j%3===0)pennant(c.toArray(),Math.atan2(b.y-a.y,b.x-a.x),.28,.20);
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve),cordMat));
  }
  const upperBanner=[127.41,72.07,9.58];
  const lowerBanner=[125.30,66.98,6.65];
  const bannerStart=new THREE.Vector3(...lowerBanner), bannerEnd=new THREE.Vector3(...upperBanner);
  const garland=[];
  for(let i=0;i<=24;i++){
    const t=i/24,q=bannerStart.clone().lerp(bannerEnd,t);
    q.z-=Math.sin(Math.PI*t)*.43;
    garland.push(q);
    if(i>0&&i<24&&i%4===0)pennant(q.toArray(),.72,.43,.39,banner);
  }
  const poleFloor=groundZ(125.30,66.98,5.25);
  if(poleFloor!==undefined)pole(new THREE.Vector3(125.30,66.98,poleFloor),bannerStart);
  group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(garland),cordMat));

  // Small draped marigold garlands sit on the facade beside the doorway.
  for(const [left,right] of [[67.57,68.77],[71.23,72.45]]){
    for(let i=0;i<=18;i++){
      const t=i/18,y=left+(right-left)*t,z=9.42-.26*Math.sin(t*Math.PI);
      flowerPositions.push([127.39,y,z,.048+rng()*.019]);
    }
  }
  const flowers=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),marigold,flowerPositions.length);
  const dummy=new THREE.Object3D(), color=new THREE.Color();
  for(const [i,[x,y,z,r]] of flowerPositions.entries()){
    dummy.position.set(x,y,z);
    dummy.rotation.set(rng()*5,rng()*5,rng()*5);
    dummy.scale.set(r,r,r*.73);
    dummy.updateMatrix();
    flowers.setMatrixAt(i,dummy.matrix);
    color.setHSL(.061+rng()*.055,.82,.42+rng()*.14,THREE.SRGBColorSpace);
    flowers.setColorAt(i,color);
  }
  flowers.receiveShadow=true;
  group.add(flowers);

  // Relief courses on the existing front, and secondary tower forms on
  // the roof. The main shikhara and the walkable threshold stay in place.
  const trim=new THREE.MeshStandardMaterial({color:0xa79888,roughness:.8});
  const trimDark=new THREE.MeshStandardMaterial({color:0x685957,roughness:.91});
  for(const [z,width,thick] of [[8.09,5.92,.075],[9.41,5.9,.100],[9.61,6.04,.084],[9.76,6.12,.064]]){
    add(new THREE.BoxGeometry(.11,width,thick),trim,127.55,70,z);
  }
  for(const y of [67.54,68.77,71.23,72.46]){
    add(new THREE.BoxGeometry(.20,.25,.12),trim,127.53,y,9.37);
    add(new THREE.BoxGeometry(.22,.29,.10),trimDark,127.52,y,8.16);
    for(let k=0;k<3;k++){
      add(new THREE.BoxGeometry(.12,.054,.93),trim,127.46,y-.08+k*.08,8.77);
    }
  }
  for(const [x,y,scale] of [[128.15,67.47,.74],[129.02,72.37,.92]]){
    for(let j=0;j<9;j++){
      const w=(1-j*.088)*scale;
      add(new THREE.BoxGeometry(w,w,.16*scale),j%3===0?trimDark:trim,x,y,10.20+j*.14*scale);
    }
    add(new THREE.SphereGeometry(.10*scale,10,8),brass,x,y,10.3+1.2*scale);
    pole(new THREE.Vector3(x,y,10.3+1.17*scale),new THREE.Vector3(x,y,10.85+1.17*scale));
    pennant([x,y,10.85+1.17*scale],.68,.57,.23);
  }

  const riverMist=painterMist(group,0xd0dff1,.34,[    [109,66,.65,27,9,.29],[111,64.8,1.06,24,8,-.23],
    [115,68,1.55,18,7,.35],[119,73,2.65,19,7,-.43],
    [127,75,4.5,18,8,.28],[119,67,3.25,13,6,.28,.28],[123,70,5.1,13,5,-.17,.32]
  ]);

  return (time,night)=>{
    riverMist(time,1-night*.87);
    for(const {g,length,drop,phase} of ribbons){
      const p=g.attributes.position;
      for(let i=0;i<=8;i++)for(let j=0;j<3;j++){
        const t=i/8, f=j/2;
        const shape=1-.74*t+(j===2?.11*Math.sin(i*2.8):0);
        p.setXYZ(i*3+j,t*length,
          Math.sin(time*3.2-t*6.5+phase+f*.72)*t*.125,
          -drop*f*shape-.11*t+Math.sin(time*2.4-t*4+phase)*t*.07);
      }
      p.needsUpdate=true;
      g.computeVertexNormals();
    }
  };
}
