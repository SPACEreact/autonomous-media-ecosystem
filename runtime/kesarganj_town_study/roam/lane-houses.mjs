// Exterior details are set against the authored house footprints.
// Dimensions use scene.py's Z-up world and local house axes.
function buildLaneHouses(scene,plan=[]){
  const finish=(color,roughness=.86)=>new THREE.MeshStandardMaterial({color,roughness});
  const timber=finish(0x645043), deep=finish(0x26373c), trim=finish(0xe3cfaa);
  const coral=finish(0xb85437), teal=finish(0x3d7375), stone=finish(0x8a8173);
  const burnt=finish(0x9b5039), moss=finish(0x57705c);
  const clay=[0xc26e49,0xa75c43,0xbb6f54,0xcc7952].map(c=>finish(c));
  const amber=new THREE.MeshStandardMaterial({color:0x8f765e,emissive:0xe09a43,emissiveIntensity:.10,roughness:.46});
  const leaf=finish(0x436b4f);
  const unitBox=new THREE.BoxGeometry(1,1,1), detailBoxes=[];
  function home(x,y,z,angle){
    const root=new THREE.Group();
    root.position.set(x,y,z);
    root.rotation.z=angle;
    scene.add(root);
    function add(geometry,material,x,y,z){
      const part=new THREE.Mesh(geometry,material);
      part.position.set(x,y,z);
      part.castShadow=true;
      part.receiveShadow=true;
      root.add(part);
      return part;
    }
    function box(x,y,z,w,d,h,material){
      const part=add(unitBox,material,x,y,z);
      part.scale.set(w,d,h);
      detailBoxes.push(part);
      return part;
    }
    return {root,add,box};
  }

  const cottage=home(46,165,5.556219,.2);
  const taller=home(48,157,5.565146,.06);

  function roof(h,w,d,z,rise,material,asymmetric){
    // Four slope strips with a high ridge and slightly uneven shoulders.
    const sections=[[-w*.5,z],[-w*.25,z+rise*.64],[w*asymmetric,z+rise],[w*.31,z+rise*.46],[w*.5,z+.02]];
    const roofBottom=-.105;
    for(let i=1;i<sections.length;i++){
      const [a,az]=sections[i-1],[b,bz]=sections[i];
      const run=b-a,span=Math.hypot(run,bz-az);
      const roof=h.box((a+b)*.5,0,(az+bz)*.5,span+.04,d,.12,material);
      roof.rotation.y=-Math.atan2(bz-az,run);
      const rows=Math.ceil(span/.28), courses=Math.ceil(d/.48);
      for(let row=0;row<rows;row++)for(let col=0;col<courses;col++){
        const t=(row+.5)/rows;
        const y=-d*.5+(col+.5)*d/courses+.022*Math.sin(row*1.9+col*2.8);
        const tile=h.box(a+t*run,y,az+t*(bz-az)+.068,span/rows+.023,d/courses-.012,.034,clay[(row*3+col*7+i)%4]);
        tile.rotation.y=roof.rotation.y;
      }
      for(const side of [-1,1]){
        const end=h.box((a+b)*.5,side*(d*.5-.032),(az+bz)*.5+roofBottom,span+.03,.105,.16,timber);
        end.rotation.y=roof.rotation.y;
      }
    }
    const shape=new THREE.Shape();
    sections.forEach(([u,height],i)=>i?shape.lineTo(u,height):shape.moveTo(u,height));
    shape.lineTo(w*.5,z-.09);shape.lineTo(-w*.5,z-.09);
    shape.closePath();
    for(const y of [-d*.5+.26,d*.5-.26]){
      const end=h.add(new THREE.ShapeGeometry(shape),trim,0,y,0);
      end.rotation.x=Math.PI/2;
      end.material=trim.clone();
      end.material.side=THREE.DoubleSide;
    }
  }

  function wall(h,heading,offset){
    const side=new THREE.Group();
    side.rotation.z=heading;
    side.position.set(Math.sin(heading)*offset,-Math.cos(heading)*offset,0);
    h.root.add(side);
    const draw=(x,z,w,depth,height,mat,projection=.04)=>{
      const m=h.box(x,-projection,z,w,depth,height,mat);
      side.add(m);
      return m;
    };
    draw.arch=(x,z,width,height,mat,projection)=>{
      const radius=width*.5;
      const profile=new THREE.Shape().moveTo(-radius,0).lineTo(radius,0).lineTo(radius,height-radius);
      profile.absarc(0,height-radius,radius,0,Math.PI,false);
      profile.lineTo(-radius,0);
      const m=h.add(new THREE.ShapeGeometry(profile,16),mat,x,-projection,z);
      m.rotation.x=Math.PI/2;
      side.add(m);
    };
    return draw;
  }
  function shutter(draw,x,z,w,paint){
    draw(x,z,w+.25,.09,1.19,deep,.061);
    draw(x,z,w,.065,1.01,amber,.112);
    draw(x,z,.047,.045,1.03,timber,.155);
    draw(x,z,w,.045,.045,timber,.158);
    draw(x,z-.59,w+.43,.26,.12,stone,.139);
    draw(x,z+.57,w+.44,.3,.13,trim,.136);
    for(const s of [-1,1]){
      draw(x+s*(w*.5+.123),z,.239,.092,1.03,paint,.174);
      for(let i=0;i<6;i++)draw(x+s*(w*.5+.123),z-.38+i*.149,.183,.026,.022,timber,.228);
    }
  }
  function doorway(draw,x,z,paint){
    draw(x,z,.96,.075,1.75,deep,.071);
    draw(x,z-.035,.80,.084,1.65,paint,.13);
    for(const y of [-.53,.30])draw(x,z+y,.63,.039,.061,timber,.183);
    draw(x+.28,z-.15,.076,.039,.051,trim,.184);
    draw(x,z+.92,1.17,.14,.11,trim,.107);
  }

  roof(cottage,4.64,5.05,2.86,1.24,burnt,-.10);
  cottage.box(-1.28,-.66,4.0,.42,.51,1.35,stone);
  cottage.box(-1.28,-.66,4.69,.55,.62,.13,trim);
  const cottageLane=wall(cottage,Math.PI/2,2.12);
  shutter(cottageLane,-.91,1.48,.61,teal);
  doorway(cottageLane,.84,1.10,teal);
  const cottageNorth=wall(cottage,Math.PI,2.32);
  shutter(cottageNorth,-.68,1.51,.51,teal);
  cottageNorth(.76,1.46,.58,.043,.57,deep,.07);
  cottageNorth(.76,1.46,.44,.044,.42,amber,.10);
  cottageNorth(.76,1.46,.043,.034,.45,timber,.13);

  // Tall limewashed house. A shallow jharokha sits over a shaded doorway,
  // with its supports above head height and within the facade apron.
  roof(taller,5.55,5.60,5.54,.64,moss,.10);
  const tallerLane=wall(taller,Math.PI/2,2.52);
  tallerLane.arch(.82,.22,1.17,2.03,trim,.073);
  tallerLane.arch(.82,.27,1.02,1.87,deep,.090);
  tallerLane.arch(.82,.29,.85,1.77,coral,.105);
  tallerLane(.82,1.03,.052,.042,1.45,timber,.121);
  tallerLane(.82,1.67,.63,.039,.048,timber,.124);
  tallerLane(.98,1.05,.084,.040,.050,trim,.138);
  shutter(tallerLane,-.97,1.58,.64,coral);
  shutter(tallerLane,-.53,3.88,.81,coral);
  tallerLane(-.53,3.16,2.03,.70,.17,timber,.33);
  tallerLane(-.53,3.93,2.03,.074,.076,timber,.661);
  for(let i=0;i<10;i++){
    tallerLane(-1.43+i*.20,3.55,.038,.052,.73,timber,.65);
  }
  for(const x of [-1.34,-.58,.26]){
    tallerLane(x,2.94,.095,.51,.21,timber,.28);
  }
  const tallerNorth=wall(taller,Math.PI,2.52);
  shutter(tallerNorth,-1.19,3.85,.63,coral);
  shutter(tallerNorth,1.01,3.74,.61,coral);
  shutter(tallerNorth,-.90,1.57,.67,coral);
  tallerNorth(.88,1.64,.80,.083,.85,deep,.096);
  tallerNorth(.88,1.64,.60,.091,.65,amber,.146);
  tallerNorth(.88,1.64,.043,.039,.66,timber,.199);

  for(const [x,y,z] of [[2.86,-.97,3.31],[2.80,-.20,3.31]]){
    const pot=taller.add(new THREE.CylinderGeometry(.17,.113,.24,10),burnt,x,y,z+.12);
    pot.rotation.x=Math.PI/2;
    for(let i=0;i<7;i++){
      const angle=i*2.39996;
      const spray=taller.add(new THREE.IcosahedronGeometry(.13,0),leaf,x+.10*Math.cos(angle),y+.10*Math.sin(angle),z+.24+i*.031);
      spray.scale.set(.67,.84,1.19);
      spray.rotation.set(angle*.8,angle*.36,angle);
    }
  }
  const roofColors={
    brick:finish(0x6e5149),ochre:finish(0x8b543b),cream:finish(0x66716a),pink:finish(0x8a6557),ivory:finish(0x9b694c)
  };
  for(const material of Object.values(roofColors))material.side=THREE.DoubleSide;
  const lime=finish(0xb1a28a);
  lime.side=THREE.DoubleSide;
  function roofPanel(h,vertices,faces,material){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(vertices.flat(),3));
    g.setIndex(faces.flat());
    g.computeVertexNormals();
    h.add(g,material,0,0,0);
  }
  function pitched(h,width,depth,z,rise,material,profile){
    const x=width*.5,y=depth*.5;
    const clipped=profile==='jerkinhead',hipped=profile==='hipped';
    const ridge=hipped?y*.48:clipped?y*.71:y;
    const peakX=clipped?-x*.15:0;
    const points=[[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z],[peakX,-ridge,z+rise],[peakX,ridge,z+rise]];
    if(clipped){
      // Half hips leave a vertical gable below a short sloping cap.
      points.push([peakX,-y,z+rise*.62],[peakX,y,z+rise*.62]);
      roofPanel(h,points,[[0,6,4],[0,4,5],[0,5,3],[3,5,7],[1,4,6],[1,5,4],[1,2,5],[2,7,5]],material);
      roofPanel(h,points,[[0,1,6],[3,7,2]],lime);
    }else{
      roofPanel(h,points,[[0,4,5],[0,5,3],[1,2,5],[1,5,4]],material);
      roofPanel(h,points,[[0,1,4],[3,5,2]],hipped?material:lime);
    }
    h.box(peakX,0,z+rise,.096,ridge*2+.04,.104,timber);
    for(const side of [-1,1])h.box(side*x,0,z-.016,.095,depth,.14,timber);
  }
  function parapet(h,width,depth,z,kind){
    const x=width*.5,y=depth*.5;
    for(const side of [-1,1])h.box(side*(x-.08),0,z+.18,.15,depth,.36,lime);
    if(kind==='arch'){
      const points=[[-x,z],[x,z],[x,z+.22]];
      for(let i=0;i<=20;i++){
        const ratio=1-i/10;
        points.push([ratio*x,z+.23+.55*Math.pow(Math.max(0,1-ratio*ratio),1.5)]);
      }
      const shape=new THREE.Shape();
      points.forEach(([u,height],i)=>i?shape.lineTo(u,height):shape.moveTo(u,height));
      shape.closePath();
      for(const side of [-1,1]){
        const wall=h.add(new THREE.ShapeGeometry(shape),lime,0,side*y,0);
        wall.rotation.x=Math.PI/2;
      }
    }else{
      for(const side of [-1,1]){
        h.box(0,side*(y-.06),z+.12,width,.16,.25,lime);
        h.box(0,side*(y-.06),z+.28,width+.08,.20,.064,timber);
        for(let i=-1;i<=1;i++)h.box(i*width*.36,side*(y-.06),z+.32,.22,.21,.46,lime);
      }
    }
  }
  function lean(h,width,depth,z,rise,material){
    const x=width*.5,y=depth*.5;
    const vertices=[[-x,-y,z],[x,-y,z+rise],[x,y,z+rise],[-x,y,z],[x,-y,z],[x,y,z]];
    roofPanel(h,vertices,[[0,1,2],[0,2,3]],material);
    roofPanel(h,vertices,[[0,4,1],[3,2,5],[4,5,2],[4,2,1]],lime);
    h.box(x,0,z+rise,.11,depth,.15,timber);
    h.box(-x,0,z,.11,depth,.15,timber);
  }
  for(const spec of plan){
    const {pose,width:w,depth:d,floors,angle,profile,wall:wallColor,front}=spec;
    if(profile==='blue-balcony'||profile==='tile-cottage')continue;
    const house=home(...pose,angle);
    const z=floors*2.65+.214,paint=roofColors[wallColor]??burnt;
    const crest=Math.min(1.24,w*.27);
    if(profile==='terrace'||profile==='balcony-terrace'||profile==='arched-parapet'){
      parapet(house,w+.29,d+.33,z,profile==='arched-parapet'?'arch':'step');
      if(profile==='terrace')house.box(-w*.18,d*.18,z+.38,w*.39,d*.32,.78,lime);
    }else if(profile==='lean-to'){
      lean(house,w+.54,d+.47,z,.82,paint);
    }else if(profile==='split-roof'){
      pitched(house,w+.45,d+.46,z,crest*.61,paint,'hipped');
      const upper=home(pose[0],pose[1],pose[2],angle);
      upper.root.position.x-=w*.15*Math.cos(angle);
      upper.root.position.y-=w*.15*Math.sin(angle);
      upper.box(0,0,z+.51,w*.49,d*.55,1.02,lime);
      pitched(upper,w*.53,d*.62,z+1.02,crest*.61,paint,'gable');
    }else if(profile==='station'){
      pitched(house,w+.58,d+.57,z,.93,paint,'hipped');
      house.box(0,0,z+.72,w*.22,1.39,.77,lime);
      pitched(house,w*.27,1.62,z+1.13,.52,paint,'gable');
    }else{
      pitched(house,w+.54,d+.52,z,crest,paint,profile);
    }
    if(floors>1&&(profile==='split-roof'||profile==='arched-parapet')){
      // The upper bay changes the wall silhouette without adding ground-
      // level collision. The existing house remains the structural mass.
      const fac=wall(house,front>0?Math.PI:0,d*.5+.017);
      const center=profile==='split-roof'?-w*.18:w*.13;
      const span=profile==='split-roof'?w*.44:w*.55;
      const projection=profile==='split-roof'?.31:.23;
      fac(center,3.91,span,projection+.12,1.56,lime,projection*.5);
      fac(center,3.13,span+.19,projection+.19,.13,stone,projection*.5);
      fac(center,4.72,span+.24,projection+.24,.14,paint,projection*.55);
      for(const s of [-1,1]){
        const offset=center+s*span*.233;
        fac(offset,4.0,span*.357,.034,1.02,deep,projection+.059);
        fac(offset,4.0,span*.29,.039,.88,amber,projection+.078);
        fac(offset,4.0,.042,.032,.87,timber,projection+.101);
        fac(offset,3.88,span*.31,.033,.045,timber,projection+.101);
      }
    }
    if(profile==='gable'||profile==='jerkinhead'){
      house.box(w*.23,d*.19,z+crest*.65,.26,.32,.85,stone);
      house.box(w*.23,d*.19,z+crest*.65+.45,.36,.41,.11,lime);
    }
  }
  // Submit repetitive roof tiles, slats and rails in material batches.
  scene.updateMatrixWorld(true);
  const batches=new Map();
  for(const part of detailBoxes){
    if(!batches.has(part.material))batches.set(part.material,[]);
    batches.get(part.material).push(part);
  }
  for(const [material,parts] of batches){
    const batch=new THREE.InstancedMesh(unitBox,material,parts.length);
    for(const [i,part] of parts.entries()){
      batch.setMatrixAt(i,part.matrixWorld);
      part.removeFromParent();
    }
    batch.castShadow=true;
    batch.receiveShadow=true;
    batch.computeBoundingSphere();
    scene.add(batch);
  }
  return night=>{amber.emissiveIntensity=.10+night*.66;};
}
