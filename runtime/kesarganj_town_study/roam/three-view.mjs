// Z is elevation in the authored world and the collision grid.
function threeScene(canvas,index,buffer,world){
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.18;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;

  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(61.9,1,.065,490);
  camera.up.set(0,0,1);
  scene.fog=new THREE.FogExp2(0xa8bdc8,.0065);
  const daylight=new THREE.Color(0xa6bcce),nightSky=new THREE.Color(0x172230);
  const templeAir=new THREE.Color(0xc6cfdf),templeZenith=new THREE.Color(0x819bcd),skyFill=new THREE.Color(0xdbe8ff),templeFill=new THREE.Color(0xc5d5f6);
  const sunColor=new THREE.Color(0xffe4c3),templeSun=new THREE.Color(0xffdfc0);
  const laneAir=new THREE.Color(0xc4d1d7),lanternSky=new THREE.Color(0x94accb);
  const laneFill=new THREE.Color(0xc7d9ee),laneSun=new THREE.Color(0xffdeb3);
  const ambient=new THREE.HemisphereLight(0xdbe8ff,0x8d795d,1.85);
  ambient.position.set(0,0,1);
  scene.add(ambient);

  const sun=new THREE.DirectionalLight(0xffe4c3,1.9);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1536,1536);
  Object.assign(sun.shadow.camera,{left:-24,right:24,top:24,bottom:-24,near:.5,far:135});
  sun.shadow.camera.up.set(0,0,1);
  sun.shadow.normalBias=.14;
  sun.shadow.bias=-.00065;
  sun.shadow.autoUpdate=false;
  scene.add(sun,sun.target);
  const target=new THREE.Vector3(1e5,0,0);
  const ray=new THREE.Vector3(...index.look.direct_light).normalize().multiplyScalar(65);

  const sky=new THREE.Mesh(new THREE.SphereGeometry(420,24,16),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,fog:false,
    uniforms:{horizon:{value:daylight.clone()},zenith:{value:new THREE.Color(0x688bb6)},night:{value:0},dream:{value:0}},
    vertexShader:'varying vec3 skyDirection; void main(){skyDirection=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
      varying vec3 skyDirection;
      uniform vec3 horizon,zenith;
      uniform float night,dream;
      float hash(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 v){
        vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(skyDirection);
        vec3 sky=mix(horizon,zenith,smoothstep(-.03,.64,d.z));
        vec2 q=vec2(atan(d.y,d.x),d.z)*vec2(10.,13.);
        float billow=noise(q)*.60+noise(q*2.19)*.28+noise(q*5.17)*.12;
        float wisps=smoothstep(.55,.73,billow)*smoothstep(.025,.16,d.z)*(1.-smoothstep(.31,.72,d.z));
        vec3 cloud=mix(vec3(.89,.85,.78),vec3(.99,.91,.87),dream);
        sky=mix(sky,cloud,wisps*mix(.44,.61,dream)*(1.-night));
        float nacre=exp(-pow((d.z-.09)*7.,2.))*dream*(1.-night);
        sky=mix(sky,vec3(.89,.70,.65),nacre*.28);
        float halo=pow(max(0.,dot(d,normalize(vec3(-.61,-.78,.13)))),10.);
        sky=mix(sky,vec3(1.,.79,.58),halo*.44*dream*(1.-night));
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder=-100;
  scene.add(sky);

  const packed=index.look.generated_materials;
  const source=Uint8Array.from(atob(packed.pixels),c=>c.charCodeAt(0));
  const area=packed.size*packed.size;
  const materials=new Map();
  const plaster=new Set(['cream','ivory','ochre','pink','brick']);
  const waterTime={value:0};
  const tiles=[3,2.7,4.1,.56,1.3,1.45,2,2.6];
  const saturation=[.74,.90,.60,.88,.61,.82,.90,.68];
  const scales=[.044,.025,.04,.025,.07,.021,.06,.045];
  const baseTint=new THREE.Color(.93,.91,.85);
  const turnoff=turnoffPaintMask(index,buffer);
  const paintMaps={};
  function material(tile,flag){
    const key=tile+':'+flag;
    if(materials.has(key))return materials.get(key);
    let m;
    if(flag===8)m=new THREE.MeshBasicMaterial({color:0xffd66c,toneMapped:false});
    else if(flag===1){
      m=new THREE.MeshStandardMaterial({color:0x447e76,roughness:.37,metalness:.08,side:THREE.DoubleSide});
      m.onBeforeCompile=shader=>{
        shader.uniforms.riverTime=waterTime;
        shader.vertexShader='varying vec2 riverXY;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>','#include <begin_vertex>\nriverXY=position.xy;');
        shader.fragmentShader='varying vec2 riverXY; uniform float riverTime;\n'+
          shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float x=riverXY.x,y=riverXY.y;
          float center=38.8+.26*x+1.7*sin(x*.19);
          float width=max(2.6,2.6+.14*(137.-x));
          float falloff=pow(max(0.,1.-abs(y-center)/width),2.1);
          float ripple=sin(x*.9+y*2.4+sin(y*.49)-riverTime*.62);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.65,.43,.18),falloff*(.46+.23*ripple));
        `);
      };
    }
    else{
      m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.87,side:THREE.DoubleSide});
      if(flag===6){m.emissive.setHex(0x1c3036);m.emissiveIntensity=.65;}
      if(tile>=0){
        const rgba=new Uint8Array(area*4), height=new Uint8Array(area);
        for(let i=0;i<area;i++){
          const offset=(tile*area+i)*3;
          rgba.set(source.subarray(offset,offset+3),i*4);
          rgba[i*4+3]=255;
          height[i]=Math.round(.28*source[offset]+.55*source[offset+1]+.17*source[offset+2]);
        }
        function texture(bytes,format){
          const t=new THREE.DataTexture(bytes,packed.size,packed.size,format);
          t.wrapS=t.wrapT=THREE.RepeatWrapping;
          t.magFilter=THREE.LinearFilter;
          t.minFilter=THREE.LinearMipmapLinearFilter;
          t.generateMipmaps=true;
          t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
          t.needsUpdate=true;
          return t;
        }
        m.map=texture(rgba,THREE.RGBAFormat);
        m.map.colorSpace=THREE.SRGBColorSpace;
        paintMaps[tile]??=m.map;
        m.bumpMap=texture(height,THREE.RedFormat);
        m.bumpScale=scales[tile]*(flag===15?.28:1);
        m.customProgramCacheKey=()=>`roam-project-${tile}-${flag}`;
        m.onBeforeCompile=shader=>{
          shader.uniforms.roamScale={value:tiles[tile]};
          const usesPaint=tile===0||tile===1||tile===2||tile===6;
          if(usesPaint){
            shader.uniforms.roamEdge={value:turnoff.texture};
            shader.uniforms.roamEdgeBounds={value:turnoff.bounds};
            shader.uniforms.roamMeadow={value:paintMaps[1]};
            shader.uniforms.roamRoad={value:paintMaps[2]};
          }
          shader.vertexShader='varying vec3 roamPosition;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>','#include <begin_vertex>\nroamPosition=(modelMatrix*vec4(position,1.)).xyz;');
          shader.fragmentShader=`
            varying vec3 roamPosition;
            uniform float roamScale;
            uniform sampler2D roamEdge,roamMeadow,roamRoad;
            uniform vec4 roamEdgeBounds;
            float paintHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
            float paintWash(vec2 p){
              vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
              return mix(mix(paintHash(i),paintHash(i+vec2(1,0)),f.x),
                mix(paintHash(i+vec2(0,1)),paintHash(i+1.),f.x),f.y);
            }
            vec4 roamSample(sampler2D layer){
              vec3 q=roamPosition/roamScale;
              vec3 n=abs(normalize(cross(dFdx(roamPosition),dFdy(roamPosition))));
              vec3 w=n*n*n*n;
              w/=max(dot(w,vec3(1.)),.0001);
              return texture2D(layer,q.yz,${flag===15?"1.6":"0."})*w.x+texture2D(layer,q.xz,${flag===15?"1.6":"0."})*w.y+texture2D(layer,q.xy,${flag===15?"1.6":"0."})*w.z;
            }
          `+shader.fragmentShader.replace('#include <map_fragment>',`
            vec4 paint=roamSample(map);
            paint.rgb=mix(vec3(dot(paint.rgb,vec3(.27,.59,.14))),paint.rgb,${saturation[tile].toFixed(2)});
            ${flag===15?'paint.rgb=mix(vec3(dot(paint.rgb,vec3(.27,.59,.14))),paint.rgb,.34)*vec3(.83,.89,1.05);':''}
            ${usesPaint?`
              vec2 worldXY=roamPosition.xy;
              vec2 edgeUv=(worldXY-roamEdgeBounds.xy)/roamEdgeBounds.zw;
              float seamFade=smoothstep(0.,.044,min(min(edgeUv.x,edgeUv.y),min(1.-edgeUv.x,1.-edgeUv.y)));
              if(seamFade>.001){
                vec2 edge=texture2D(roamEdge,edgeUv).rg;
                float pigment=paintWash(worldXY*3.1)*.67+paintWash(worldXY*9.4)*.33;
                ${tile===1||tile===2?`
                  float laneDepth=(edge.r-.5)*3.+(pigment-.5)*.53;
                  float earth=smoothstep(-.72,.40,laneDepth);
                  vec3 grass=texture2D(roamMeadow,worldXY/2.7).rgb;
                  vec3 dirt=texture2D(roamRoad,worldXY/4.1).rgb;
                  dirt=mix(vec3(dot(dirt,vec3(.27,.59,.14))),dirt,.60);
                  grass*=vec3(1.09,1.01,.92);
                  vec3 verge=mix(grass,dirt,earth);
                  float strip=1.-smoothstep(.48,1.35,abs(laneDepth));
                  paint.rgb=mix(paint.rgb,verge,strip*seamFade);
                  float wash=paintWash(worldXY*vec2(.76,1.40));
                  vec3 stroke=mix(vec3(.74,.82,.89),vec3(1.16,1.06,.91),wash);
                  paint.rgb*=mix(vec3(1.),stroke,.58*seamFade);
                `:`
                  float above=roamPosition.z-edge.g*12.;
                  float creep=.30+paintWash(worldXY*.8)*.46+pigment*.48;
                  float decal=(1.-smoothstep(creep*.39,creep,above))*smoothstep(.26,.61,pigment)*seamFade;
                  vec3 moss=texture2D(roamMeadow,worldXY/1.35).rgb;
                  paint.rgb=mix(paint.rgb,paint.rgb*.52+moss*.59,decal*.79);
                `}
              }
            `:''}
            ${tile===0?`
              vec2 fromHouse=roamPosition.xy-vec2(48.,157.);
              vec2 local=mat2(.9982,-.0600,.0600,.9982)*fromHouse;
              if(max(abs(local.x),abs(local.y))<2.56&&roamPosition.z>5.48&&roamPosition.z<11.02){
                float wear=dot(paint.rgb,vec3(.3,.55,.15));
                paint.rgb=mix(vec3(.075,.26,.28),vec3(.29,.53,.50),smoothstep(.10,.53,wear));
                float fleck=smoothstep(.56,.78,paintWash(roamPosition.xz*2.5+roamPosition.y*.14));
                paint.rgb=mix(paint.rgb,vec3(.53,.49,.34),fleck*.48);
              }
            `:''}
            diffuseColor*=paint;
          `).replace('#include <normal_fragment_maps>',`
            float relief=roamSample(bumpMap).r*bumpScale;
            normal=perturbNormalArb(-vViewPosition,normal,vec2(dFdx(relief),dFdy(relief)),faceDirection);
          `);
        };

      }
    }
    materials.set(key,m);
    return m;
  }

  function mesh(xyz,rgba,indices,flag,tile=-1){
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.BufferAttribute(xyz,3));
    geometry.setIndex(new THREE.BufferAttribute(indices,1));
    geometry.computeVertexNormals();
    const colors=new Float32Array(xyz.length);
    const c=new THREE.Color();
    for(let i=0,j=0;i<xyz.length;i+=3,j++){
      c.setRGB(rgba[j*4]/255,rgba[j*4+1]/255,rgba[j*4+2]/255,THREE.SRGBColorSpace);
      // Coloured material maps carry most of the hue. Keep the authored
      // vertex colour as a restrained tint and let the light supply contrast.
      if(tile>=0)c.lerp(baseTint,.76);
      colors.set([c.r,c.g,c.b],i);
    }
    if(tile>=0)geometry.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(xyz.length/3*2),2));
    geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
    return new THREE.Mesh(geometry,material(tile,flag));
  }
  function tileFor(m){
    if(plaster.has(m.name))return 0;
    if(m.name==='ground')return 1;
    if(m.name==='road'||m.name==='gravel')return 2;
    if(m.name==='Turnoff wall vines')return 3;
    if(m.flag===4)return 4;
    if(m.flag===5)return 5;
    if(m.flag===3)return 6;
    if(m.name==='roof'||m.name==='red')return 7;
    return -1;
  }

  material(1,0);
  material(2,0);
  const leafPatches=[],templeGround=[];
  for(const m of index.objects){
    const templeStone=['Stone switchback to the other bank temple','Chamfered temple embankment','Grounded temple retaining wall'].includes(m.name);
    const o=mesh(new Float32Array(buffer,m.p,m.vc*3),new Uint8Array(buffer,m.c,m.vc*4),
      new Uint32Array(buffer,m.i,m.ic),templeStone?15:m.flag,templeStone?6:tileFor(m));
    o.receiveShadow=m.flag!==1;
    o.castShadow=m.flag===4||m.flag===5||plaster.has(m.name)||m.name==='roof'||m.name==='red';
    scene.add(o);
    if(m.bounds[0][0]<132&&m.bounds[1][0]>115&&m.bounds[0][1]<73&&m.bounds[1][1]>63&&
        ['ground','bank','gravel','road','Stone switchback to the other bank temple','Chamfered temple embankment'].includes(m.name))
      templeGround.push(o);
    if(m.flag===5&&leafPatches.length<3000&&m.bounds[1][1]>=147&&m.bounds[0][1]<=182){
      const xyz=o.geometry.attributes.position.array, faces=o.geometry.index.array;
      for(let i=0;i<faces.length;i+=9){
        const a=faces[i]*3,b=faces[i+1]*3,c=faces[i+2]*3;
        const x=(xyz[a]+xyz[b]+xyz[c])/3,y=(xyz[a+1]+xyz[b+1]+xyz[c+1])/3;
        if(x<32||x>77||y<147||y>184)continue;
        const z=(xyz[a+2]+xyz[b+2]+xyz[c+2])/3;
        leafPatches.push([x,y,z]);
        if(leafPatches.length>=3000)break;
      }
    }
  }
  // Light-catching small crowns along the hero lane. Shared instanced
  // geometry keeps this detail to a single additional draw per pass.
  const flecks=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),
    new THREE.MeshStandardMaterial({roughness:.93,color:0xffffff}),leafPatches.length);
  const tuft=new THREE.Object3D(), tint=new THREE.Color();
  for(let i=0;i<leafPatches.length;i++){
    const phase=i*2.39996, spread=.17+.17*Math.sin(i*4.13);
    tuft.position.fromArray(leafPatches[i]);
    tuft.position.x+=Math.cos(phase)*spread;
    tuft.position.y+=Math.sin(phase)*spread;
    tuft.position.z+=.38*Math.sin(i*3.73);
    tuft.rotation.set(phase*.19,phase*.31,phase);
    tuft.scale.set(.23+.23*Math.abs(Math.sin(i*4.77)),.19,.14);
    tuft.updateMatrix();
    flecks.setMatrixAt(i,tuft.matrix);
    tint.setHSL(.24+.04*Math.sin(i*2.1),.31,.25+.08*Math.cos(i*1.27),THREE.SRGBColorSpace);
    flecks.setColorAt(i,tint);
  }
  flecks.receiveShadow=true;
  flecks.castShadow=true;
  scene.add(flecks);
  const animateTemple=dressTemple(scene,world,templeGround);
  const lightHouses=buildLaneHouses(scene,index.houses);
  const laneHaze=new THREE.Group();
  scene.add(laneHaze);
  const laneMist=painterMist(laneHaze,0xe5e4e1,.38,[
    [45,145,6.7,37,9,.09,.27],[54,138,7.5,38,8,.10,.39],
    [38,132,8.6,35,9,.12,.34],[54,152,5.85,29,7,.27,.22]
  ]);
  const {deck,witness}=roamPropMeshes(mesh);
  scene.add(deck,witness);
  const prototypes=wildlifeMeshes(mesh), pools={};
  const direction=new THREE.Vector3();
  let previous=null, eyeHeight=null, avg=1/60, limit=1, nextSample=0;
  function place(object,pose,yaw=0,pitch=0){
    object.visible=Boolean(pose);
    if(!pose)return;
    object.position.fromArray(pose);
    object.rotation.set(0,-pitch,yaw,'ZYX');
  }

  return (roam,yaw,tilt,time,ferry,shot,night=0)=>{
    const dt=previous===null?1/60:Math.max(0,Math.min(.15,time-previous));
    previous=time;
    avg+=(dt-avg)*.1;
    if(time>=nextSample){
      if(avg>.04)limit=Math.max(.62,limit-.1);
      else if(avg<.025)limit=Math.min(1,limit+.07);
      nextSample=time+1;
    }
    const scale=Math.min(devicePixelRatio||1,1.3,1160/innerWidth)*limit;
    const w=Math.max(1,Math.floor(innerWidth*scale)),h=Math.max(1,Math.floor(innerHeight*scale));
    if(canvas.width!==w||canvas.height!==h){
      renderer.setSize(w,h,false);
      camera.aspect=w/h;
      camera.updateProjectionMatrix();
    }
    const p=roam.pose, shotCamera=shot?.camera;
    eyeHeight=eyeHeight===null?p[2]:THREE.MathUtils.damp(eyeHeight,p[2],19,dt);
    const eye=shotCamera?[shotCamera.pose[0],shotCamera.pose[1],shotCamera.pose[2]+shotCamera.eyeHeight]:
      [p[0],p[1],eyeHeight+1.61+(roam.leg?.mode==='ferry'?.018*Math.sin(time*2):0)];
    const heading=shotCamera?.yaw??yaw, pitch=shotCamera?.tilt??tilt;
    camera.position.fromArray(eye);
    direction.set(Math.cos(heading)*Math.cos(pitch),Math.sin(heading)*Math.cos(pitch),Math.sin(pitch));
    camera.lookAt(direction.add(camera.position));
    sky.position.copy(camera.position);
    const nearTemple=1-THREE.MathUtils.smoothstep(Math.hypot(eye[0]-126,eye[1]-68),10,38);
    const nearLane=(1-THREE.MathUtils.smoothstep(Math.hypot(eye[0]-52,eye[1]-168),13,36))*(1-night);
    scene.fog.color.copy(daylight).lerp(templeAir,nearTemple).lerp(laneAir,nearLane).lerp(nightSky,night);
    scene.fog.density=.0065+.014*nearTemple+.020*nearLane;
    ambient.color.copy(skyFill).lerp(templeFill,nearTemple).lerp(laneFill,nearLane);
    sun.color.copy(sunColor).lerp(templeSun,nearTemple).lerp(laneSun,nearLane);
    sky.material.uniforms.horizon.value.copy(scene.fog.color);
    sky.material.uniforms.zenith.value.setHex(0x688bb6).lerp(templeZenith,nearTemple).lerp(lanternSky,nearLane).lerp(nightSky,night);
    sky.material.uniforms.dream.value=Math.max(nearTemple,nearLane);
    sky.material.uniforms.night.value=night;
    waterTime.value=time;
    sun.intensity=(1.9-.30*nearTemple-.19*nearLane)*(1-night*.97);
    ambient.intensity=(1.85+.24*nearTemple+.34*nearLane)*(1-night*.78);
    if(target.distanceToSquared(camera.position)>144){
      target.copy(camera.position);
      sun.target.position.copy(target);
      sun.position.copy(target).add(ray);
      sun.shadow.needsUpdate=true;
    }
    place(deck,ferry?.pose,ferry?.yaw);
    place(witness,shot?.actor,shot?.yaw);
    for(const pool of Object.values(pools))for(const object of pool)object.visible=false;
    const used={};
    for(const actor of wildlifeAt(world,time,night,eye)){
      const pool=pools[actor.kind]??=[];
      const i=used[actor.kind]??0;
      if(!pool[i]){
        pool[i]=prototypes[actor.kind].clone();
        scene.add(pool[i]);
      }
      used[actor.kind]=i+1;
      place(pool[i],actor.pose,actor.yaw,actor.pitch);
    }
    if(p[0]>108&&p[0]<147&&p[1]>49&&p[1]<85)animateTemple(time,night);
    laneHaze.visible=nearLane>.01;
    if(laneHaze.visible)laneMist(time,nearLane);
    lightHouses(night);
    renderer.render(scene,camera);
  };
}
