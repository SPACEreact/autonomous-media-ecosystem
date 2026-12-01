// Z is elevation in the authored world and the collision grid.
function threeScene(canvas,index,buffer,world){
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.NoToneMapping;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;

  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(61.9,1,.065,560);
  camera.up.set(0,0,1);
  scene.fog=new THREE.FogExp2(0x9ec2e6,.0036);

  const daylight=new THREE.Color(0x9ec2e6),nightSky=new THREE.Color(0x131d2e);
  const templeAir=new THREE.Color(0xc2d2ea),templeZenith=new THREE.Color(0x5288d4),skyFill=new THREE.Color(0x84c2ff),templeFill=new THREE.Color(0xb6cff8);
  const sunColor=new THREE.Color(0xffe1ab),templeSun=new THREE.Color(0xffd79e);
  const laneAir=new THREE.Color(0xb2cee8),lanternSky=new THREE.Color(0x4787d8);
  const laneFill=new THREE.Color(0x8ec6ff),laneSun=new THREE.Color(0xffdfa8);

  const ambient=new THREE.HemisphereLight(0x84c2ff,0xb07c54,1.05);
  ambient.position.set(0,0,1);
  scene.add(ambient);

  const bounce=new THREE.DirectionalLight(0x9bc4f7,.36);
  bounce.position.set(40,-35,28);
  scene.add(bounce);

  const sun=new THREE.DirectionalLight(0xffe1ab,2.65);
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-34,right:34,top:34,bottom:-34,near:.5,far:160});
  sun.shadow.camera.up.set(0,0,1);
  sun.shadow.normalBias=.12;
  sun.shadow.bias=-.00055;
  sun.shadow.autoUpdate=false;
  scene.add(sun,sun.target);
  const target=new THREE.Vector3(1e5,0,0);
  const ray=new THREE.Vector3(...index.look.direct_light).normalize().multiplyScalar(72);

  const sky=new THREE.Mesh(new THREE.SphereGeometry(490,32,20),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,fog:false,
    uniforms:{horizon:{value:daylight.clone()},zenith:{value:new THREE.Color(0x367ad2)},night:{value:0},dream:{value:0},sunDir:{value:ray.clone().normalize()}},
    vertexShader:'varying vec3 skyDirection; void main(){skyDirection=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
      varying vec3 skyDirection;
      uniform vec3 horizon,zenith,sunDir;
      uniform float night,dream;
      float hash(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 v){
        vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      float fbm(vec2 p){
        float a=0.,w=.52;
        for(int i=0;i<4;i++){a+=noise(p)*w;p=p*2.07+vec2(13.1,7.7);w*=.5;}
        return a;
      }
      void main(){
        vec3 d=normalize(skyDirection);
        vec3 baseSky=mix(horizon,zenith,pow(smoothstep(-.04,.74,d.z),.85));
        float horizonGlow=exp(-pow((d.z-.04)*6.5,2.))*(1.-night);
        baseSky=mix(baseSky,vec3(1.02,.88,.75),horizonGlow*.34);
        // Monumental painterly cumulus cloud banks
        vec2 dome=d.xy/max(.14,d.z+.18);
        float c1=fbm(dome*1.15+vec2(1.4,-.8));
        float c2=fbm(dome*2.45+vec2(-3.2,2.1));
        float bank=smoothstep(.47,.72,c1*.72+c2*.28)*smoothstep(.01,.16,d.z)*(1.-smoothstep(.48,.92,d.z));
        float ridgeLight=smoothstep(.35,.82,c1-c2*.24+max(0.,d.z)*.25);
        vec3 cloudShadow=mix(vec3(.70,.79,.93),vec3(.82,.82,.94),dream);
        vec3 cloudLit=mix(vec3(1.16,1.10,1.01),vec3(1.25,1.12,.99),dream);
        vec3 cloudCol=mix(cloudShadow,cloudLit,ridgeLight);
        vec3 skyCol=mix(baseSky,cloudCol,bank*(1.-night*.82)*.88);
        float halo=pow(max(0.,dot(d,sunDir)),9.);
        skyCol+=vec3(1.15,.88,.56)*halo*(.28+.32*dream)*(1.-night);
        gl_FragColor=vec4(skyCol,1.);
      }`
  }));
  sky.renderOrder=-100;
  scene.add(sky);

  const packed=index.look.generated_materials;
  const source=Uint8Array.from(atob(packed.pixels),c=>c.charCodeAt(0));
  const area=packed.size*packed.size;
  const materials=new Map();
  const plaster=new Set(['cream','ivory','ochre','pink','brick','turquoise','teal','terracotta','plaster_peel']);
  const roofs=new Set(['roof','red','terracotta_roof','moss_roof','slate_roof']);
  const grassNames=new Set(['grass','Turnoff verge grass','reed']);
  const flowerNames=new Set(['Turnoff wildflowers','flower0','flower1','flower2','flower3','flower4']);
  const waterTime={value:0};
  const tiles=[3.1,2.9,4.0,.56,1.35,1.55,2.1,2.6];
  const saturation=[1.02,1.12,.92,1.08,.85,1.12,.95,1.08];
  const scales=[.042,.024,.038,.025,.065,.022,.058,.045];
  const baseTint=new THREE.Color(.96,.94,.89);
  const turnoff=turnoffPaintMask(index,buffer);
  const paintMaps={};
  let lampMat=null;

  function material(tile,flag){
    const key=tile+':'+flag;
    if(materials.has(key))return materials.get(key);
    let m;
    if(flag===8)m=new THREE.MeshBasicMaterial({color:0xffd86e,toneMapped:false});
    else if(flag===9){
      lampMat=new THREE.MeshStandardMaterial({color:0xffdf99,emissive:0xffa93a,emissiveIntensity:.52,roughness:.35,side:THREE.DoubleSide});
      m=lampMat;
    }else if(flag===16){
      // Grounded matte meadow grass: dark emerald root -> warm sunlit tip, never spiky white
      m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.97,metalness:0,side:THREE.DoubleSide});
      m.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 grassPos;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>','#include <begin_vertex>\ngrassPos=(modelMatrix*vec4(position,1.)).xyz;');
        shader.fragmentShader='varying vec3 grassPos;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
          float gw=fract(sin(dot(floor(grassPos.xy*1.6),vec2(127.1,311.7)))*43758.5453);
          diffuseColor.rgb*=mix(vec3(.78,.88,.72),vec3(1.12,1.08,.76),gw);
        `);
      };
    }else if(flag===17){
      m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.88,emissive:0x302618,emissiveIntensity:.16,side:THREE.DoubleSide});
    }else if(flag===18){
      m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.98,side:THREE.DoubleSide});
    }else if(flag===1){
      m=new THREE.MeshStandardMaterial({color:0x2b8f94,roughness:.28,metalness:.06,side:THREE.DoubleSide});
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
          float falloff=pow(max(0.,1.-abs(y-center)/width),1.8);
          float w1=sin(x*.55+y*1.3+sin(y*.37+x*.21)-riverTime*.52);
          float w2=cos(x*1.1-y*.85+cos(x*.41-y*.29)+riverTime*.38);
          float ripple=smoothstep(-.2,.85,w1*.55+w2*.45);
          float shimmer=smoothstep(.68,.96,sin(x*1.9+w2*2.2-riverTime*.8)*cos(y*2.3+w1*1.7+riverTime*.45));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.24,.64,.74),falloff*.32);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.12,.92,.58),falloff*(.12+.18*ripple+shimmer*.32));
        `);
      };
    }else{
      m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:tile===7?.82:.89,side:THREE.DoubleSide});
      if(flag===6){m.emissive.setHex(0x1f363c);m.emissiveIntensity=.48;}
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
        m.customProgramCacheKey=()=>`roam-wc-${tile}-${flag}`;
        m.onBeforeCompile=shader=>{
          shader.uniforms.roamScale={value:tiles[tile]};
          const usesPaint=tile===0||tile===1||tile===2||tile===6;
          if(usesPaint){
            shader.uniforms.roamEdge={value:turnoff.texture};
            shader.uniforms.roamEdgeBounds={value:turnoff.bounds};
            shader.uniforms.roamMeadow={value:paintMaps[1]};
            shader.uniforms.roamRoad={value:paintMaps[2]};
          }
          shader.vertexShader='varying vec3 roamPosition;\nvarying vec3 roamWorldNormal;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>','#include <begin_vertex>\nroamPosition=(modelMatrix*vec4(position,1.)).xyz;\nroamWorldNormal=normalize((modelMatrix*vec4(normal,0.)).xyz);');
          shader.fragmentShader=`
            varying vec3 roamPosition;
            varying vec3 roamWorldNormal;
            uniform float roamScale;
            uniform sampler2D roamEdge,roamMeadow,roamRoad;
            uniform vec4 roamEdgeBounds;
            float paintHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
            float paintWash(vec2 p){
              vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
              return mix(mix(paintHash(i),paintHash(i+vec2(1,0)),f.x),
                mix(paintHash(i+vec2(0,1)),paintHash(i+1.),f.x),f.y);
            }
            float fbmWash(vec2 p){
              return paintWash(p)*.56+paintWash(p*2.13+vec2(5.2,1.3))*.29+paintWash(p*4.71+vec2(2.1,8.7))*.15;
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
            ${tile===0?`
              // Neutralize warm bias in plaster tile so turquoise/cream/terracotta stay true and saturated
              float pVal=dot(paint.rgb,vec3(.299,.587,.114));
              paint.rgb=mix(vec3(pVal),paint.rgb,.16)*1.58;
            `:`
              float lum=dot(paint.rgb,vec3(.27,.59,.14));
              paint.rgb=mix(vec3(lum),paint.rgb,${saturation[tile].toFixed(2)});
              ${tile===1?'paint.rgb*=vec3(1.48,1.62,1.28);':''}
              ${tile===2?`
                float rVal=dot(paint.rgb,vec3(.299,.587,.114));
                paint.rgb=mix(vec3(rVal),paint.rgb,.32)*vec3(1.56,1.46,1.34);
              `:''}
            `}
            // Watercolor brush wash mottling across every surface so nothing looks flat-shaded
            float brushWash=fbmWash(roamPosition.xy*.42+roamPosition.z*.31);
            paint.rgb*=mix(.90,1.12,brushWash);
            ${flag===15?'paint.rgb=mix(vec3(dot(paint.rgb,vec3(.27,.59,.14))),paint.rgb,.44)*vec3(.88,.93,1.06);':''}
            ${tile===5?'paint.rgb*=mix(vec3(.88,1.05,1.08),vec3(1.34,1.28,.90),clamp(roamWorldNormal.z*.6+.4,0.,1.));':''}
            ${tile===7?'paint.rgb*=mix(vec3(.92,.94,1.02),vec3(1.18,1.08,.94),clamp(roamWorldNormal.z*.7+.3,0.,1.));':''}
            ${usesPaint?`
              vec2 worldXY=roamPosition.xy;
              vec2 edgeUv=(worldXY-roamEdgeBounds.xy)/roamEdgeBounds.zw;
              float seamFade=smoothstep(0.,.025,min(min(edgeUv.x,edgeUv.y),min(1.-edgeUv.x,1.-edgeUv.y)));
              if(seamFade>.001){
                vec4 edge=texture2D(roamEdge,edgeUv);
                float pigment=fbmWash(worldXY*2.3);
                float detailWash=paintWash(worldXY*7.8);
                ${tile===1||tile===2?`
                  // Noise-warped road-to-meadow feathering across the entire town (no sharp seam!)
                  float roadDist=(edge.r-.5)*4.0+(pigment-.5)*1.55+(detailWash-.5)*.45;
                  float earth=smoothstep(-.95,.55,roadDist);
                  vec3 grass=texture2D(roamMeadow,worldXY/2.8).rgb*vec3(1.52,1.66,1.18);
                  vec3 dirtRaw=texture2D(roamRoad,worldXY/3.9).rgb;
                  float dVal=dot(dirtRaw,vec3(.299,.587,.114));
                  vec3 dirt=mix(vec3(dVal),dirtRaw,.32)*vec3(1.56,1.46,1.34);
                  vec3 verge=mix(grass,dirt,earth);
                  float transitionZone=1.-smoothstep(.35,1.65,abs(roadDist));
                  paint.rgb=mix(paint.rgb,verge,max(transitionZone,.65)*seamFade);
                  // Soft mossy earth & grounding AO decal around every building base (edge.b)
                  float nearWall=1.-smoothstep(.04,.62,edge.b+(pigment-.5)*.18);
                  paint.rgb=mix(paint.rgb,grass*vec3(.68,.76,.58),nearWall*.44*seamFade);
                  // World-space dappled canopy shadows on ground & roads
                  float dapple=smoothstep(.42,.74,fbmWash(worldXY*.36+vec2(3.1,1.7)));
                  paint.rgb*=mix(1.,mix(.86,1.08,dapple),.48*seamFade);
                `:`
                  // Wall-base capillary dampness, mossy rise, and weathered peeling plaster decals
                  float above=roamPosition.z-edge.g*14.0;
                  float creep=.28+fbmWash(worldXY*.75)*.54+pigment*.42;
                  float mossDecal=(1.-smoothstep(creep*.32,creep,above))*smoothstep(.26,.66,pigment)*seamFade;
                  vec3 moss=texture2D(roamMeadow,worldXY/1.3).rgb*vec3(1.12,1.26,.88);
                  paint.rgb=mix(paint.rgb,paint.rgb*.56+moss*.52,mossDecal*.72);
                  // Subtle weathered plaster patches & warm rainwater patina on upper plaster
                  float peelNoise=fbmWash(roamPosition.xy*1.45+vec2(roamPosition.z*1.7,2.4));
                  float peel=smoothstep(.68,.84,peelNoise)*smoothstep(.15,.9,above)*(1.-smoothstep(3.2,5.5,above));
                  vec3 sandstoneUnder=vec3(.88,.82,.70)*(0.85+0.3*detailWash);
                  paint.rgb=mix(paint.rgb,sandstoneUnder,peel*.38*seamFade);
                `}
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
      // Keep rich authored watercolor hues; apply only light normalization for triplanar maps.
      if(tile>=0)c.lerp(baseTint,.16);
      colors.set([c.r,c.g,c.b],i);
    }
    if(tile>=0)geometry.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(xyz.length/3*2),2));
    geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
    return new THREE.Mesh(geometry,material(tile,flag));
  }
  function tileFor(m){
    if(plaster.has(m.name))return 0;
    if(m.name==='ground'||m.name==='bank')return 1;
    if(m.name==='road'||m.name==='gravel'||m.name==='Town turnoff ramp'||m.name==='Aarav ghat approach'||m.name==='Station bridge walkway')return 2;
    if(m.name==='Turnoff wall vines')return 3;
    if(m.flag===4)return 4;
    if(m.flag===5)return 5;
    if(m.flag===3||m.name==='Turnoff boulders'||m.name==='Ghat shore path')return 6;
    if(roofs.has(m.name))return 7;
    return -1;
  }
  function flagFor(m,templeStone){
    if(templeStone)return 15;
    if(m.name==='warm windows')return 9;
    if(grassNames.has(m.name))return 16;
    if(flowerNames.has(m.name))return 17;
    if(m.name.startsWith('Distant ridge')||m.name.startsWith('South ridge'))return 18;
    return m.flag;
  }

  material(1,0);
  material(2,0);
  const leafPatches=[],templeGround=[];
  for(const m of index.objects){
    const templeStone=['Stone switchback to the other bank temple','Chamfered temple embankment','Grounded temple retaining wall'].includes(m.name);
    const o=mesh(new Float32Array(buffer,m.p,m.vc*3),new Uint8Array(buffer,m.c,m.vc*4),
      new Uint32Array(buffer,m.i,m.ic),flagFor(m,templeStone),templeStone?6:tileFor(m));
    o.receiveShadow=m.flag!==1&&!m.name.startsWith('Distant ridge');
    o.castShadow=m.flag===4||m.flag===5||plaster.has(m.name)||roofs.has(m.name);
    scene.add(o);
    if(m.bounds[0][0]<132&&m.bounds[1][0]>115&&m.bounds[0][1]<73&&m.bounds[1][1]>63&&
        ['ground','bank','gravel','road','Stone switchback to the other bank temple','Chamfered temple embankment'].includes(m.name))
      templeGround.push(o);
    if(m.flag===5&&leafPatches.length<2400&&m.bounds[1][1]>=147&&m.bounds[0][1]<=182){
      const xyz=o.geometry.attributes.position.array, faces=o.geometry.index.array;
      for(let i=0;i<faces.length;i+=12){
        const a=faces[i]*3,b=faces[i+1]*3,c=faces[i+2]*3;
        const x=(xyz[a]+xyz[b]+xyz[c])/3,y=(xyz[a+1]+xyz[b+1]+xyz[c+1])/3;
        if(x<32||x>77||y<147||y>184)continue;
        const z=(xyz[a+2]+xyz[b+2]+xyz[c+2])/3;
        leafPatches.push([x,y,z]);
        if(leafPatches.length>=2400)break;
      }
    }
  }
  const flecks=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),
    new THREE.MeshStandardMaterial({roughness:.92,color:0xffffff}),leafPatches.length);
  const tuft=new THREE.Object3D(), tint=new THREE.Color();
  for(let i=0;i<leafPatches.length;i++){
    const phase=i*2.39996, spread=.18+.18*Math.sin(i*4.13);
    tuft.position.fromArray(leafPatches[i]);
    tuft.position.x+=Math.cos(phase)*spread;
    tuft.position.y+=Math.sin(phase)*spread;
    tuft.position.z+=.36*Math.sin(i*3.73);
    tuft.rotation.set(phase*.19,phase*.31,phase);
    tuft.scale.set(.24+.22*Math.abs(Math.sin(i*4.77)),.21,.15);
    tuft.updateMatrix();
    flecks.setMatrixAt(i,tuft.matrix);
    tint.setHSL(.25+.04*Math.sin(i*2.1),.48,.34+.10*Math.cos(i*1.27),THREE.SRGBColorSpace);
    flecks.setColorAt(i,tint);
  }
  flecks.receiveShadow=true;
  flecks.castShadow=true;
  scene.add(flecks);

  const animateTemple=dressTemple(scene,world,templeGround);
  const lightHouses=buildLaneHouses(scene,index.houses);
  const laneHaze=new THREE.Group();
  scene.add(laneHaze);
  const laneMist=painterMist(laneHaze,0xdce8f4,.06,[
    [45,136,8.2,46,11,.09,.18],[54,126,9.5,52,10,.10,.22]
  ]);
  const {deck,witness}=roamPropMeshes(mesh);
  scene.add(deck,witness);
  const prototypes=wildlifeMeshes(mesh), pools={};

  // HDR Bloom + Watercolor Cold-Press Post-Processing Pipeline
  const rtType=renderer.capabilities.isWebGL2?THREE.HalfFloatType:THREE.UnsignedByteType;
  let sceneRT=new THREE.WebGLRenderTarget(1,1,{type:rtType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
  if(renderer.capabilities.isWebGL2){
    sceneRT.depthTexture=new THREE.DepthTexture(1,1);
    sceneRT.depthTexture.format=THREE.DepthFormat;
    sceneRT.depthTexture.type=THREE.UnsignedIntType;
  }
  const bloomOpts={type:rtType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false};
  let bloomA=new THREE.WebGLRenderTarget(1,1,bloomOpts);
  let bloomB=new THREE.WebGLRenderTarget(1,1,bloomOpts);
  const postCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const quadGeo=new THREE.PlaneGeometry(2,2);
  const makeQuad=(mat)=>{const s=new THREE.Scene();s.add(new THREE.Mesh(quadGeo,mat));return s;};

  const extractMat=new THREE.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{tDiffuse:{value:null},threshold:{value:.48},knee:{value:.46}},
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      uniform sampler2D tDiffuse;uniform float threshold,knee;varying vec2 vUv;
      void main(){
        vec3 c=texture2D(tDiffuse,vUv).rgb;
        float br=max(c.r,max(c.g,c.b));
        float soft=clamp(br-threshold+knee,0.,2.*knee);
        soft=(soft*soft)/(4.*knee+.0001);
        float w=max(soft,br-threshold)/max(br,.0001);
        gl_FragColor=vec4(c*clamp(w,0.,1.),1.);
      }`
  });
  const blurMat=new THREE.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{tDiffuse:{value:null},dir:{value:new THREE.Vector2(1,0)},texel:{value:new THREE.Vector2(.003,.003)}},
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      uniform sampler2D tDiffuse;uniform vec2 dir,texel;varying vec2 vUv;
      void main(){
        vec2 o=dir*texel;
        vec3 s=texture2D(tDiffuse,vUv).rgb*.227027;
        s+=texture2D(tDiffuse,vUv+o*1.3846).rgb*.316216;
        s+=texture2D(tDiffuse,vUv-o*1.3846).rgb*.316216;
        s+=texture2D(tDiffuse,vUv+o*3.2308).rgb*.070270;
        s+=texture2D(tDiffuse,vUv-o*3.2308).rgb*.070270;
        gl_FragColor=vec4(s,1.);
      }`
  });
  const compMat=new THREE.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{
      tDiffuse:{value:null},tBloom:{value:null},tDepth:{value:null},
      hasDepth:{value:renderer.capabilities.isWebGL2?1:0},
      texel:{value:new THREE.Vector2(.001,.001)},
      resolution:{value:new THREE.Vector2(1280,720)},
      camNear:{value:.065},camFar:{value:560}
    },
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      uniform sampler2D tDiffuse,tBloom,tDepth;
      uniform float hasDepth,camNear,camFar;
      uniform vec2 texel,resolution;
      varying vec2 vUv;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float paperNoise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      float linDepth(vec2 uv){
        float z=texture2D(tDepth,uv).r*2.-1.;
        return (2.*camNear*camFar)/(camFar+camNear-z*(camFar-camNear));
      }
      // Luminance-preserving AgX-inspired curve to keep saturated watercolor highlights luminous
      vec3 toneMapLum(vec3 c){
        c*=1.06;
        float l=dot(c,vec3(.2126,.7152,.0722));
        float nl=(l*(1.+l*.14))/(1.+l*.92);
        vec3 mapped=c*(nl/max(l,.0001));
        vec3 shoulder=mapped/(mapped+vec3(.88)) * 1.48;
        return mix(mapped,shoulder,.35);
      }
      void main(){
        vec3 hdr=texture2D(tDiffuse,vUv).rgb;
        vec3 bloom=texture2D(tBloom,vUv).rgb;
        vec3 col=hdr+bloom*.56;

        // Delicate watercolor wet-edge / pigment contour on near-to-midground silhouettes
        float edge=0.;
        vec3 cN=texture2D(tDiffuse,vUv+vec2(0.,texel.y)).rgb;
        vec3 cS=texture2D(tDiffuse,vUv-vec2(0.,texel.y)).rgb;
        vec3 cE=texture2D(tDiffuse,vUv+vec2(texel.x,0.)).rgb;
        vec3 cW=texture2D(tDiffuse,vUv-vec2(texel.x,0.)).rgb;
        float lumaEdge=length(cN-cS)+length(cE-cW);
        edge=smoothstep(.26,.78,lumaEdge)*.042;
        if(hasDepth>.5){
          float dC=linDepth(vUv);
          float dGrad=abs(linDepth(vUv+vec2(texel.x,0.))-dC)+abs(linDepth(vUv+vec2(0.,texel.y))-dC);
          float distFade=1.-smoothstep(14.,40.,dC);
          edge=max(edge,smoothstep(.65,2.6,dGrad/max(dC*.07,.06))*.068*distFade);
        }
        col=mix(col,col*vec3(.38,.34,.46),edge);

        col=toneMapLum(col);

        // Gentle vibrance boost preserving skin/plaster/sky luminance
        float l=dot(col,vec3(.2126,.7152,.0722));
        float sat=max(col.r,max(col.g,col.b))-min(col.r,min(col.g,col.b));
        col=mix(vec3(l),col,1.18-.18*sat);

        // Cold-press watercolor paper tooth (warm cream fiber in midtones & bright sky)
        vec2 px=vUv*resolution;
        float grain=paperNoise(px*.36)*.62+paperNoise(px*.84+vec2(4.2,9.1))*.38;
        float midMask=smoothstep(.06,.32,l)*(1.-smoothstep(.88,1.0,l)*.35);
        col*=1.+(grain-.5)*.052*midMask;

        gl_FragColor=vec4(clamp(col,0.,1.),1.);
        #include <colorspace_fragment>
      }`
  });
  const extractScene=makeQuad(extractMat);
  const blurScene=makeQuad(blurMat);
  const compScene=makeQuad(compMat);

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
      if(avg>.045)limit=Math.max(.68,limit-.08);
      else if(avg<.026)limit=Math.min(1,limit+.07);
      nextSample=time+1;
    }
    const scale=Math.min(devicePixelRatio||1,1.35,1280/innerWidth)*limit;
    const w=Math.max(1,Math.floor(innerWidth*scale)),h=Math.max(1,Math.floor(innerHeight*scale));
    if(canvas.width!==w||canvas.height!==h){
      renderer.setSize(w,h,false);
      camera.aspect=w/h;
      camera.updateProjectionMatrix();
      sceneRT.setSize(w,h);
      const bw=Math.max(1,w>>2),bh=Math.max(1,h>>2);
      bloomA.setSize(bw,bh);
      bloomB.setSize(bw,bh);
      compMat.uniforms.texel.value.set(1/w,1/h);
      compMat.uniforms.resolution.value.set(w,h);
      blurMat.uniforms.texel.value.set(1.25/bw,1.25/bh);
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
    const nearLane=(1-THREE.MathUtils.smoothstep(Math.hypot(eye[0]-52,eye[1]-168),13,38))*(1-night);
    scene.fog.color.copy(daylight).lerp(templeAir,nearTemple).lerp(laneAir,nearLane).lerp(nightSky,night);
    scene.fog.density=.0036+.008*nearTemple+.0048*nearLane;
    ambient.color.copy(skyFill).lerp(templeFill,nearTemple).lerp(laneFill,nearLane);
    sun.color.copy(sunColor).lerp(templeSun,nearTemple).lerp(laneSun,nearLane);
    sky.material.uniforms.horizon.value.copy(scene.fog.color);
    sky.material.uniforms.zenith.value.setHex(0x367ad2).lerp(templeZenith,nearTemple).lerp(lanternSky,nearLane).lerp(nightSky,night);
    sky.material.uniforms.dream.value=Math.max(nearTemple,nearLane);
    sky.material.uniforms.night.value=night;
    waterTime.value=time;
    sun.intensity=(3.10-.20*nearTemple-.10*nearLane)*(1-night*.96);
    ambient.intensity=(1.48+.15*nearTemple+.20*nearLane)*(1-night*.76);
    bounce.intensity=.56*(1-night*.75);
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
    lightHouses(night,lampMat);

    // 1. Render linear HDR scene + depth into sceneRT
    renderer.setRenderTarget(sceneRT);
    renderer.clear();
    renderer.render(scene,camera);

    // 2. Extract bright luminance into 1/4-res bloomA, then run 2 separable Gaussian blur passes
    extractMat.uniforms.tDiffuse.value=sceneRT.texture;
    renderer.setRenderTarget(bloomA);
    renderer.render(extractScene,postCam);
    for(let pass=0;pass<2;pass++){
      blurMat.uniforms.tDiffuse.value=bloomA.texture;
      blurMat.uniforms.dir.value.set(1+pass*.7,0);
      renderer.setRenderTarget(bloomB);
      renderer.render(blurScene,postCam);
      blurMat.uniforms.tDiffuse.value=bloomB.texture;
      blurMat.uniforms.dir.value.set(0,1+pass*.7);
      renderer.setRenderTarget(bloomA);
      renderer.render(blurScene,postCam);
    }

    // 3. Composite bloom + delicate wet-edge watercolor contour + paper grain + luminance tonemap
    compMat.uniforms.tDiffuse.value=sceneRT.texture;
    compMat.uniforms.tBloom.value=bloomA.texture;
    compMat.uniforms.tDepth.value=sceneRT.depthTexture;
    renderer.setRenderTarget(null);
    renderer.render(compScene,postCam);
  };
}
