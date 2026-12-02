// Z is elevation in the authored world and the collision grid.
function roamPropMeshes(mesh){
  // Five cross-sections form a double-ended, open wooden ferry.
  const boatPositions=[],boatColors=[],boatIndices=[];
  function boatFace(vertices,color){
    const first=boatPositions.length/3;
    for(const v of vertices){boatPositions.push(...v);boatColors.push(...color,255);}
    for(let i=1;i+1<vertices.length;i++)boatIndices.push(first,first+i,first+i+1);
  }
  const sections=[[-1.88,.12],[-1.24,.63],[0,.75],[1.24,.63],[1.88,.12]];
  for(let k=1;k<sections.length;k++){
    const [x,w]=sections[k-1], [u,v]=sections[k];
    boatFace([[x,-w,0],[x,w,0],[u,v,0],[u,-v,0]],k%2?[133,101,62]:[120,89,54]);
    for(const side of [-1,1]){
      boatFace([[x,side*w,.24],[u,side*v,.24],[u,side*v*.73,-.46],[x,side*w*.73,-.46]],[83,54,36]);
      boatFace([[x,side*(w-.08),.24],[x,side*w,.24],[u,side*v,.24],[u,side*(v-.08),.24]],[161,117,71]);
    }
  }
  for(const end of [-1,1]){
    const x=end*1.88;
    boatFace([[x,-.12,-.46],[x,.12,-.46],[x,.12,0],[x,-.12,0]],[83,54,36]);
  }
  const deck=mesh(new Float32Array(boatPositions),new Uint8Array(boatColors),new Uint32Array(boatIndices),4);
  // The Witness is an original hooded silhouette.
  const cloth=[],clothColors=[],clothIndices=[],panels=14;
  const rings=[[0,.29,.22],[.38,.28,.2],[1.14,.21,.17],[1.36,.29,.20],
               [1.48,.20,.17],[1.67,.184,.15],[1.82,.118,.11],[1.87,.03,.037]];
  for(const [height,width,depth] of rings){
    for(let j=0;j<panels;j++){
      const theta=2*Math.PI*j/panels,fold=.91+.12*Math.cos(j*2.65+height*.8);
      const face=height>=1.48&&height<=1.82&&Math.cos(theta)>.68;
      cloth.push(Math.cos(theta)*depth*(face?.67:fold),Math.sin(theta)*width*fold,height);
      const shade=Math.max(0,Math.sin(theta+.62))*.4+.60;
      clothColors.push(...(face?[16,22,23]:[56,83,83].map(c=>Math.round(c*shade))),255);
    }
  }
  for(let k=1;k<rings.length;k++)for(let j=0;j<panels;j++){
    const a=(k-1)*panels+j,b=(k-1)*panels+(j+1)%panels;
    clothIndices.push(a,b,b+panels,a,b+panels,a+panels);
  }
  const witness=mesh(new Float32Array(cloth),new Uint8Array(clothColors),new Uint32Array(clothIndices),6);
  return {deck,witness};
}

function threeScene(canvas,index,buffer,world,materialBytesOverride=null){
  const envConfig=typeof createEnvConfig==='function'?createEnvConfig():null;
  const YORU={
    normalInk:envConfig?.painterly?.normalInk??0.0,
    inkStrength:envConfig?.painterly?.inkStrength??0.0,
    lumaEdgeStrength:envConfig?.painterly?.lumaEdgeStrength??0.03,
    inkJitter:envConfig?.painterly?.inkJitter??0.35,
    inkDist:envConfig?.painterly?.inkDist??56.0,
    inkColor:envConfig?.painterly?.inkColor??[0.22,0.20,0.27],
    pigmentPool:envConfig?.painterly?.pigmentPool??0.12,
    gouacheSteps:envConfig?.painterly?.gouacheSteps??0.0,
    paperGrain:envConfig?.painterly?.paperGrain??0.03,
    paperRelief:envConfig?.painterly?.paperRelief??0.05,
    feltGrain:envConfig?.painterly?.feltGrain??0.08,
    sssStrength:envConfig?.painterly?.sssStrength??0.68,
    shadowCool:envConfig?.painterly?.shadowCool??0.42,
    paperTint:envConfig?.painterly?.paperTint??[1.01,0.99,0.96],
    bloomStrength:envConfig?.painterly?.bloomStrength??0.34,
    vibrance:envConfig?.painterly?.vibrance??1.12,
    sunWarmth:envConfig?.painterly?.sunWarmth??1.10,
    fogScale:envConfig?.atmosphere?.fogScale??0.78,
    texColorPreserve:envConfig?.painterly?.texColorPreserve??0.58,
    bumpMult:envConfig?.painterly?.bumpMult??0.85,
  };

  const isCaptureMode=typeof location!=='undefined'&&/(?:^|[?&])capture=1(?:&|$)/.test(location.search||'');
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:isCaptureMode,powerPreference:'high-performance'});
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.NoToneMapping;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.info.autoReset=false;

  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(61.9,1,.065,560);
  camera.up.set(0,0,1);

  const perf=typeof createPerfTracker==='function'?createPerfTracker(renderer,envConfig):null;
  const wind=typeof createWindController==='function'?createWindController(envConfig):null;
  const atlases=typeof createPainterlyAtlases==='function'?createPainterlyAtlases(renderer,envConfig):null;
  const atmo=typeof createAtmosphereAndLighting==='function'
    ?createAtmosphereAndLighting(scene,renderer,camera,envConfig,index)
    :null;

  const daylight=new THREE.Color(0xdbe6ec);
  const sky=atmo?atmo.sky:null;
  const ambient=atmo?atmo.ambient:new THREE.HemisphereLight(0x9bc8f2,0xb07c54,1.05);
  const bounce=atmo?atmo.bounce:new THREE.DirectionalLight(0x9bc4f7,.36);
  const sun=atmo?atmo.sun:new THREE.DirectionalLight(0xfff0d4,2.65);
  if(!atmo){
    scene.fog=new THREE.FogExp2(0xdbe6ec,.0036*YORU.fogScale);
    scene.add(ambient,bounce,sun,sun.target);
  }
  const baseRayDir=new THREE.Vector3(...index.look.direct_light).normalize();
  const ray=baseRayDir.clone().multiplyScalar(72);

  const packed=index.look.generated_materials||{};
  const initBytes=materialBytesOverride
    ||(typeof window!=='undefined'&&window.__DEV_MATERIALS_BYTES)
    ||(packed.pixels?Uint8Array.from(atob(packed.pixels),c=>c.charCodeAt(0)):null);
  if(!initBytes||!initBytes.length)throw new Error('Missing Yoru watercolor material tiles');
  const initTileSize=packed.size||Math.round(Math.sqrt(initBytes.length/24))||512;

  const materials=new Map();
  const plaster=new Set(['cream','ivory','ochre','pink','brick','turquoise','teal','terracotta','plaster_peel']);
  const roofs=new Set(['roof','red','terracotta_roof','moss_roof','slate_roof']);
  const grassNames=new Set(['grass','Turnoff verge grass','reed']);
  const flowerNames=new Set(['Turnoff wildflowers','flower0','flower1','flower2','flower3','flower4']);
  const waterTime={value:0};
  const sssStrengthUniform={value:YORU.sssStrength};
  const sunDirUniform=atmo?atmo.uniforms.sunDir:{value:ray.clone().normalize()};
  const sunLightScaleUniform=atmo?atmo.uniforms.sunLightScale:{value:YORU.sunWarmth};
  const tiles=[3.1,2.9,4.0,.56,1.35,1.55,2.1,2.6];
  const saturation=[1.02,1.12,.92,1.08,.85,1.12,.95,1.08];
  const scales=[.042,.024,.038,.025,.065,.022,.058,.045];
  const baseTint=new THREE.Color(.96,.94,.89);
  const turnoff=turnoffPaintMask(index,buffer);
  let lampMat=null;

  function buildTileTextures(sourceBytes,tileSize){
    const area=tileSize*tileSize;
    const maps=new Array(8),bumps=new Array(8);
    const maxAniso=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    const makeTex=(bytes,format)=>{
      const t=new THREE.DataTexture(bytes,tileSize,tileSize,format);
      t.wrapS=t.wrapT=THREE.RepeatWrapping;
      t.magFilter=THREE.LinearFilter;
      t.minFilter=THREE.LinearMipmapLinearFilter;
      t.generateMipmaps=true;
      t.anisotropy=maxAniso;
      t.needsUpdate=true;
      return t;
    };
    for(let tile=0;tile<8;tile++){
      const rgba=new Uint8Array(area*4),height=new Uint8Array(area);
      for(let i=0;i<area;i++){
        const offset=(tile*area+i)*3;
        rgba.set(sourceBytes.subarray(offset,offset+3),i*4);
        rgba[i*4+3]=255;
        height[i]=Math.round(.28*sourceBytes[offset]+.55*sourceBytes[offset+1]+.17*sourceBytes[offset+2]);
      }
      const mapTex=makeTex(rgba,THREE.RGBAFormat);
      mapTex.colorSpace=THREE.SRGBColorSpace;
      maps[tile]=mapTex;
      bumps[tile]=makeTex(height,THREE.RedFormat);
    }
    return {maps,bumps};
  }
  const tileTextures=buildTileTextures(initBytes,initTileSize);

  function sssConfigFor(tile,flag){
    if(tile===5)return {tint:[.86,1.06,.34],wrap:.55,wrapPow:.28,back:.95,thin:1};
    if(tile===3)return {tint:[.84,1.02,.38],wrap:.48,wrapPow:.24,back:.80,thin:1};
    if(flag===16)return {tint:[.95,1.12,.38],wrap:.52,wrapPow:.26,back:.92,thin:1};
    if(flag===17)return {tint:[1.18,.92,.64],wrap:.50,wrapPow:.28,back:.95,thin:1};
    if(tile===0)return {tint:[1.08,.94,.72],wrap:.38,wrapPow:.16,back:.12,thin:0};
    return null;
  }
  function injectSSS(shader,cfg,posExpr,normExpr){
    if(!cfg)return;
    shader.uniforms.uSssStrength=sssStrengthUniform;
    shader.uniforms.uSunDir=sunDirUniform;
    shader.uniforms.uSunLightScale=sunLightScaleUniform;
    if(posExpr&&normExpr){
      shader.vertexShader='varying vec3 sssWorldPos;\nvarying vec3 sssWorldNormal;\n'+shader.vertexShader.replace(
        '#include <project_vertex>',`#include <project_vertex>\nsssWorldPos=${posExpr};\nsssWorldNormal=${normExpr};`
      );
      shader.fragmentShader='varying vec3 sssWorldPos;\nvarying vec3 sssWorldNormal;\n'+shader.fragmentShader;
    }
    const wp=posExpr?'sssWorldPos':'roamPosition';
    const wn=normExpr?'sssWorldNormal':'roamWorldNormal';
    shader.fragmentShader=`
      uniform float uSssStrength,uSunLightScale;
      uniform vec3 uSunDir;
    `+shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      {
        vec3 sssViewDir=normalize(cameraPosition-${wp});
        float sssBack=pow(clamp(dot(sssViewDir,-uSunDir),0.0,1.0),3.0);
        vec3 sssN=normalize(${wn})*(gl_FrontFacing?1.0:-1.0);
        float sssNdotL=dot(sssN,uSunDir);
        float sssWrap=clamp((sssNdotL+${cfg.wrap.toFixed(2)})/${(1+cfg.wrap).toFixed(2)},0.0,1.0);
        ${cfg.thin
          ?'float sssMask=0.38+0.62*(1.0-abs(sssNdotL)*0.55);'
          :'float sssMask=smoothstep(-0.25,0.75,sssNdotL);'}
        reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(${cfg.tint.join(',')})*(sssBack*${cfg.back.toFixed(2)}*sssMask+sssWrap*${cfg.wrapPow.toFixed(2)})*uSssStrength*uSunLightScale;
      }
    `);
  }

  function applyCastWatercolor(root,tintHex){
    if(!root)return root;
    const hasTint=tintHex!==undefined&&tintHex!==null;
    const tintCol=hasTint?new THREE.Color(tintHex):null;
    const warmPaper=new THREE.Color(0xfff5e4);
    root.traverse(obj=>{
      if(!obj.isMesh)return;
      obj.castShadow=true;
      obj.receiveShadow=true;
      const mats=Array.isArray(obj.material)?obj.material:[obj.material];
      const nextMats=mats.map(mat=>{
        if(!mat)return mat;
        let m;
        if(mat.isMeshStandardMaterial){
          m=mat.clone();
        }else{
          m=new THREE.MeshStandardMaterial({
            name:mat.name||'',
            color:mat.color?mat.color.clone():new THREE.Color(0xffffff),
            map:mat.map||null,
            alphaMap:mat.alphaMap||null,
            transparent:Boolean(mat.transparent),
            opacity:mat.opacity??1,
            alphaTest:mat.alphaTest??0,
            side:mat.side??THREE.FrontSide,
            vertexColors:Boolean(mat.vertexColors||obj.geometry?.attributes?.color),
          });
        }
        m.roughness=.92;
        m.metalness=Math.min(m.metalness??0,.06);
        if('envMapIntensity' in m)m.envMapIntensity=.85;
        if(obj.geometry?.attributes?.color)m.vertexColors=true;
        if(m.map&&!m.map.colorSpace)m.map.colorSpace=THREE.SRGBColorSpace;
        const isPreserve=/(skin|face|head|eye|mouth|teeth|hair|beak|horn|hoof)/i.test(m.name||'');
        m.color.lerp(warmPaper,.18);
        if(tintCol)m.color.lerp(tintCol,isPreserve?.08:.38);
        m.customProgramCacheKey=()=>'yoru-cast-wc';
        m.onBeforeCompile=shader=>{
          injectSSS(shader,{tint:[1.08,.96,.78],wrap:.36,wrapPow:.14,back:.28,thin:0},
            '(modelMatrix*vec4(transformed,1.)).xyz',
            'normalize((modelMatrix*vec4(objectNormal,0.)).xyz)');
        };
        m.needsUpdate=true;
        return m;
      });
      obj.material=Array.isArray(obj.material)?nextMats:nextMats[0];
    });
    return root;
  }

  function material(tile,flag){
    const key=tile+':'+flag;
    if(materials.has(key))return materials.get(key);
    let m;
    if(flag===8)m=new THREE.MeshBasicMaterial({color:0xffd86e,toneMapped:false});
    else if(flag===9){
      lampMat=new THREE.MeshStandardMaterial({color:0xffdf99,emissive:0xffa93a,emissiveIntensity:.52,roughness:.35,side:THREE.DoubleSide});
      m=lampMat;
    }else if(flag===16){
      m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.97,metalness:0,side:THREE.DoubleSide});
      m.customProgramCacheKey=()=>'roam-grass-sss';
      m.onBeforeCompile=shader=>{
        shader.uniforms.uWaterTime=waterTime;
        shader.vertexShader='attribute float aSway;\nuniform float uWaterTime;\nvarying vec3 grassPos;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>',`#include <begin_vertex>
          float gGust=sin(uWaterTime*1.85+transformed.x*.78+transformed.y*.61)+.4*cos(uWaterTime*3.1+transformed.x*1.45-transformed.y*.92);
          transformed.x+=gGust*.026*aSway;
          transformed.y+=cos(uWaterTime*1.55+transformed.y*.73)*.016*aSway;
          grassPos=(modelMatrix*vec4(transformed,1.)).xyz;`);
        shader.fragmentShader='varying vec3 grassPos;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
          float gw=fract(sin(dot(floor(grassPos.xy*1.6),vec2(127.1,311.7)))*43758.5453);
          diffuseColor.rgb*=mix(vec3(.78,.88,.72),vec3(1.12,1.08,.76),gw);
        `);
        injectSSS(shader,sssConfigFor(tile,flag),'(modelMatrix*vec4(transformed,1.)).xyz','normalize((modelMatrix*vec4(objectNormal,0.)).xyz)');
      };
    }else if(flag===17){
      m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.88,emissive:0x302618,emissiveIntensity:.16,side:THREE.DoubleSide});
      m.customProgramCacheKey=()=>'roam-flower-sss';
      m.onBeforeCompile=shader=>{
        shader.uniforms.uWaterTime=waterTime;
        shader.vertexShader='attribute float aSway;\nuniform float uWaterTime;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>',`#include <begin_vertex>
          float fGust=sin(uWaterTime*2.05+transformed.x*.95+transformed.y*.82);
          transformed.x+=fGust*.022*aSway;
          transformed.y+=cos(uWaterTime*1.75+transformed.y*.88)*.015*aSway;`);
        injectSSS(shader,sssConfigFor(tile,flag),'(modelMatrix*vec4(transformed,1.)).xyz','normalize((modelMatrix*vec4(objectNormal,0.)).xyz)');
      };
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
        m.map=tileTextures.maps[tile];
        m.bumpMap=tileTextures.bumps[tile];
        m.bumpScale=scales[tile]*(flag===15?.28:1)*YORU.bumpMult;
        m.customProgramCacheKey=()=>`roam-wc-${tile}-${flag}`;
        m.onBeforeCompile=shader=>{
          shader.uniforms.roamScale={value:tiles[tile]};
          const usesPaint=tile===0||tile===1||tile===2||tile===6;
          if(usesPaint){
            shader.uniforms.roamEdge={value:turnoff.texture};
            shader.uniforms.roamEdgeBounds={value:turnoff.bounds};
            shader.uniforms.roamMeadow={value:tileTextures.maps[1]};
            shader.uniforms.roamRoad={value:tileTextures.maps[2]};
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
              float flatBias=${flag===15?'1.6':(tile===6?'smoothstep(0.75,0.95,abs(roamWorldNormal.z))*0.95':'0.')};
              return texture2D(layer,q.yz,flatBias)*w.x+texture2D(layer,q.xz,flatBias)*w.y+texture2D(layer,q.xy,flatBias)*w.z;
            }
          `+shader.fragmentShader.replace('#include <map_fragment>',`
            vec4 paint=roamSample(map);
            ${tile===0?`
              float pVal=dot(paint.rgb,vec3(.299,.587,.114));
              paint.rgb=mix(vec3(pVal),paint.rgb,${YORU.texColorPreserve.toFixed(2)})*1.58;
            `:`
              float lum=dot(paint.rgb,vec3(.27,.59,.14));
              paint.rgb=mix(vec3(lum),paint.rgb,${saturation[tile].toFixed(2)});
              ${tile===1?'paint.rgb*=vec3(1.48,1.62,1.28);':''}
              ${tile===2?`
                float rVal=dot(paint.rgb,vec3(.299,.587,.114));
                paint.rgb=mix(vec3(rVal),paint.rgb,${YORU.texColorPreserve.toFixed(2)})*vec3(1.56,1.46,1.34);
              `:''}
            `}
            float brushWash=fbmWash(roamPosition.xy*.42+roamPosition.z*.31);
            paint.rgb*=mix(.90,1.12,brushWash);
            ${flag===15?'paint.rgb=mix(vec3(dot(paint.rgb,vec3(.27,.59,.14))),paint.rgb,.44)*vec3(.88,.93,1.06);':''}
            ${tile===5?'paint.rgb*=mix(vec3(.84,1.02,1.04),vec3(1.34,1.28,.90),clamp(roamWorldNormal.z*.6+.4,0.,1.));':''}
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
                  float roadDist=(edge.r-.5)*4.0+(pigment-.5)*1.55+(detailWash-.5)*.45;
                  float earth=smoothstep(-.95,.55,roadDist);
                  vec3 grass=texture2D(roamMeadow,worldXY/2.8).rgb*vec3(1.52,1.66,1.18);
                  vec3 dirtRaw=texture2D(roamRoad,worldXY/3.9).rgb;
                  float dVal=dot(dirtRaw,vec3(.299,.587,.114));
                  vec3 dirt=mix(vec3(dVal),dirtRaw,${YORU.texColorPreserve.toFixed(2)})*vec3(1.56,1.46,1.34);
                  vec3 verge=mix(grass,dirt,earth);
                  float transitionZone=1.-smoothstep(.35,1.65,abs(roadDist));
                  paint.rgb=mix(paint.rgb,verge,max(transitionZone,.65)*seamFade);
                  float nearWall=1.-smoothstep(.04,.62,edge.b+(pigment-.5)*.18);
                  paint.rgb=mix(paint.rgb,grass*vec3(.68,.76,.58),nearWall*.44*seamFade);
                  float dapple=smoothstep(.42,.74,fbmWash(worldXY*.36+vec2(3.1,1.7)));
                  paint.rgb*=mix(1.,mix(.86,1.08,dapple),.48*seamFade);
                `:`
                  float above=roamPosition.z-edge.g*14.0;
                  float creep=.28+fbmWash(worldXY*.75)*.54+pigment*.42;
                  float mossDecal=(1.-smoothstep(creep*.32,creep,above))*smoothstep(.26,.66,pigment)*seamFade;
                  vec3 moss=texture2D(roamMeadow,worldXY/1.3).rgb*vec3(1.12,1.26,.88);
                  paint.rgb=mix(paint.rgb,paint.rgb*.56+moss*.52,mossDecal*.72);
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
          injectSSS(shader,sssConfigFor(tile,flag));
        };
        if(tile===1||tile===2||tile===6){
          if(typeof enhanceTerrainMaterial==='function'){
            enhanceTerrainMaterial(m,{
              tile,
              flag,
              turnoff,
              atlases,
              envConfig,
              sunDirUniform,
              sunLightScaleUniform,
              uSkyTopColor:sky?sky.material.uniforms.zenith:{value:daylight},
              uSkyHorizonColor:sky?sky.material.uniforms.horizon:{value:daylight},
              uNightFactor:sky?sky.material.uniforms.night:{value:0},
              uSunsetFactor:sky?sky.material.uniforms.uSunset:{value:0},
              waterTime,
            });
          }
        }
        if(tile===0||tile===6||tile===7){
          if(typeof enhanceBuildingMaterial==='function'){
            enhanceBuildingMaterial(m,tile,flag,turnoff,atlases,envConfig);
          }
        }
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
      if(tile>=0)c.lerp(baseTint,.16);
      colors.set([c.r,c.g,c.b],i);
    }
    if(tile>=0)geometry.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(xyz.length/3*2),2));
    geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
    if(flag===16||flag===17){
      const sway=new Float32Array(xyz.length/3);
      if(flag===17)sway.fill(.72);
      else{
        for(let t=0;t<indices.length;t+=3){
          const a=indices[t],b=indices[t+1],d=indices[t+2];
          const za=xyz[a*3+2],zb=xyz[b*3+2],zc=xyz[d*3+2];
          const zMin=Math.min(za,zb,zc),span=Math.max(.04,Math.max(za,zb,zc)-zMin);
          sway[a]=Math.max(sway[a],(za-zMin)/span);
          sway[b]=Math.max(sway[b],(zb-zMin)/span);
          sway[d]=Math.max(sway[d],(zc-zMin)/span);
        }
      }
      geometry.setAttribute('aSway',new THREE.BufferAttribute(sway,1));
    }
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
  const templeGround=[],noNormalInkObjects=[],canopyObjects=[];
  for(const m of index.objects){
    const templeStone=['Stone switchback to the other bank temple','Chamfered temple embankment','Grounded temple retaining wall'].includes(m.name);
    const objFlag=flagFor(m,templeStone);
    const o=mesh(new Float32Array(buffer,m.p,m.vc*3),new Uint8Array(buffer,m.c,m.vc*4),
      new Uint32Array(buffer,m.i,m.ic),objFlag,templeStone?6:tileFor(m));
    o.name=m.name;
    o.userData.objectFlag=m.flag;
    o.receiveShadow=m.flag!==1&&!m.name.startsWith('Distant ridge');
    o.castShadow=m.flag===4||m.flag===5||plaster.has(m.name)||roofs.has(m.name);
    scene.add(o);
    if(objFlag===16||objFlag===17||objFlag===18||m.flag===5)noNormalInkObjects.push(o);
    if(m.flag===5)canopyObjects.push(o);
    if(m.bounds[0][0]<132&&m.bounds[1][0]>115&&m.bounds[0][1]<73&&m.bounds[1][1]>63&&
        ['ground','bank','gravel','road','Stone switchback to the other bank temple','Chamfered temple embankment'].includes(m.name))
      templeGround.push(o);
  }

  const animateTemple=dressTemple(scene,world,templeGround,{sssStrength:sssStrengthUniform,sunDir:sunDirUniform,sunLightScale:sunLightScaleUniform});
  const lightHouses=buildLaneHouses(scene,index.houses);
  const laneHaze=new THREE.Group();
  scene.add(laneHaze);
  const laneMist=painterMist(laneHaze,0xdce8f4,.06,[
    [45,136,8.2,46,11,.09,.18],[54,126,9.5,52,10,.10,.22]
  ]);
  const {deck,witness}=roamPropMeshes(mesh);
  scene.add(deck,witness);
  const prototypes=wildlifeMeshes(mesh),pools={};
  const charLook=typeof createCharacterLookSystem==='function'
    ?createCharacterLookSystem(scene,wind,envConfig,atmo)
    :null;
  const castSystem=typeof createCastPopulation==='function'
    ?createCastPopulation(scene,index,world,{
      waterTime,
      sssStrengthUniform,
      sunDirUniform,
      applyCastWatercolor:(root,tintHex)=>(charLook?charLook.enhanceCastRoot(root,{tintHex}):applyCastWatercolor(root,tintHex)),
      enhanceCastRoot:(root,opts)=>charLook?.enhanceCastRoot(root,opts),
    })
    :null;

  const roadScatter=typeof buildRoadDetailScatter==='function'
    ?buildRoadDetailScatter(scene,index,buffer,turnoff,atlases,envConfig)
    :null;
  const veg=typeof buildVegetationSystem==='function'
    ?buildVegetationSystem(scene,index,buffer,turnoff,atlases,wind,envConfig)
    :null;
  const trees=typeof buildTreeOverhaul==='function'
    ?buildTreeOverhaul(scene,index,buffer,turnoff,atlases,wind,envConfig)
    :null;
  if(trees&&typeof trees.suppressLegacyCanopies==='function'){
    trees.suppressLegacyCanopies(canopyObjects);
  }
  const props=typeof buildVillageProps==='function'
    ?buildVillageProps(scene,index,buffer,turnoff,atlases,wind,envConfig)
    :null;
  const life=typeof buildAmbientLife==='function'
    ?buildAmbientLife(scene,index,world,wind,atlases,envConfig)
    :null;
  for(const mod of [roadScatter,veg,trees,props,life,charLook]){
    if(mod&&mod.group){
      mod.group.traverse(ch=>{
        if(ch.userData&&ch.userData.noNormalInk)noNormalInkObjects.push(ch);
      });
    }
  }

  // HDR Bloom + Atmospheric Post-Processing Pipeline (safe float RT check for WebGL2 / iGPUs)
  const hasFloatRT=renderer.capabilities.isWebGL2&&(renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float'));
  const rtType=hasFloatRT?THREE.HalfFloatType:THREE.UnsignedByteType;
  const sceneRT=new THREE.WebGLRenderTarget(1,1,{type:rtType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
  if(renderer.capabilities.isWebGL2){
    sceneRT.depthTexture=new THREE.DepthTexture(1,1);
    sceneRT.depthTexture.format=THREE.DepthFormat;
    sceneRT.depthTexture.type=THREE.UnsignedIntType;
  }
  const bloomOpts={type:rtType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false};
  const bloomA=new THREE.WebGLRenderTarget(1,1,bloomOpts);
  const bloomB=new THREE.WebGLRenderTarget(1,1,bloomOpts);
  const quadGeo=new THREE.PlaneGeometry(2,2);

  const normalRT=new THREE.WebGLRenderTarget(1,1,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
  // World-space normal override so nC.z > 0.75 identifies flat upward treads consistently across camera angles & skinned GLBs
  const normalOverrideMat=new THREE.MeshNormalMaterial({side:THREE.DoubleSide});
  normalOverrideMat.customProgramCacheKey=()=>'yoru-world-normal-ink';
  normalOverrideMat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vInkWorldNormal;\n'+shader.vertexShader.replace(
      '#include <defaultnormal_vertex>',
      `#include <defaultnormal_vertex>
      vec3 inkWN=objectNormal;
      #ifdef USE_INSTANCING
        inkWN=mat3(instanceMatrix)*inkWN;
      #endif
      vInkWorldNormal=normalize((modelMatrix*vec4(inkWN,0.0)).xyz);`
    );
    shader.fragmentShader='varying vec3 vInkWorldNormal;\n'+shader.fragmentShader.replace(
      'gl_FragColor = vec4( packNormalToRGB( normal ), diffuseColor.a );',
      'gl_FragColor = vec4( normalize(vInkWorldNormal)*(gl_FrontFacing?0.5:-0.5)+0.5, diffuseColor.a );'
    );
  };
  const canopyMaskMat=new THREE.MeshBasicMaterial({color:0x000000,side:THREE.DoubleSide});
  if(atmo){
    atmo.buildPost(sceneRT,normalRT,bloomA,bloomB,quadGeo);
  }

  if(typeof window!=='undefined'){
    Object.defineProperty(window,'__kesarganjLook',{
      configurable:true,
      value:Object.freeze({
        style:'yoru-watercolor',
        tileSize:initTileSize,
        sssStrength:YORU.sssStrength,
        feltGrain:YORU.feltGrain,
      }),
    });
  }

  const direction=new THREE.Vector3();
  let previous=null,eyeHeight=null,avg=1/60,limit=1,nextSample=0;
  if(envConfig&&typeof envConfig.onChange==='function'){
    envConfig.onChange((api,reason)=>{
      if(reason==='quality'||reason==='reset'){
        limit=1;
        const p=api.preset;
        atmo?.setQuality?.(p);
        roadScatter?.setQuality?.(p);
        veg?.setQuality?.(p);
        trees?.setQuality?.(p);
        props?.setQuality?.(p);
        life?.setQuality?.(p);
        charLook?.setQuality?.(p);
      }
    });
  }
  function place(object,pose,yaw=0,pitch=0){
    object.visible=Boolean(pose);
    if(!pose)return;
    object.position.fromArray(pose);
    object.rotation.set(0,-pitch,yaw,'ZYX');
  }

  return (roam,yaw,tilt,time,ferry,shot,night=0,env=null)=>{
    const frameStartMs=perf?perf.beginFrame():0;
    renderer.info.reset();
    const dt=previous===null?1/60:Math.max(0,Math.min(.15,time-previous));
    previous=time;
    avg+=(dt-avg)*.1;
    if(time>=nextSample){
      if(avg>.045)limit=Math.max(.68,limit-.08);
      else if(avg<.026)limit=Math.min(1,limit+.07);
      nextSample=time+1;
    }
    const preset=envConfig?.preset||{pixelRatioCap:1.35,maxRenderWidth:1280};
    const scale=Math.min(devicePixelRatio||1,preset.pixelRatioCap||1.35,(preset.maxRenderWidth||1280)/Math.max(1,innerWidth))*limit;
    const w=Math.max(1,Math.floor(innerWidth*scale)),h=Math.max(1,Math.floor(innerHeight*scale));
    if(canvas.width!==w||canvas.height!==h){
      renderer.setSize(w,h,false);
      camera.aspect=w/h;
      camera.updateProjectionMatrix();
      sceneRT.setSize(w,h);
      normalRT.setSize(w,h);
      const bw=Math.max(1,w>>2),bh=Math.max(1,h>>2);
      bloomA.setSize(bw,bh);
      bloomB.setSize(bw,bh);
    }
    const camOverride=env?.camOverride||null;
    const p=roam.pose,shotCamera=shot?.camera;
    eyeHeight=eyeHeight===null?p[2]:THREE.MathUtils.damp(eyeHeight,p[2],19,dt);
    const eye=camOverride?camOverride.pose
      :(shotCamera?[shotCamera.pose[0],shotCamera.pose[1],shotCamera.pose[2]+shotCamera.eyeHeight]:
        [p[0],p[1],eyeHeight+1.61+(roam.leg?.mode==='ferry'?.018*Math.sin(time*2):0)]);
    const heading=camOverride?.yaw??shotCamera?.yaw??yaw;
    const pitch=camOverride?.tilt??shotCamera?.tilt??tilt;
    const targetFov=camOverride?.fov??61.9;
    if(Math.abs(camera.fov-targetFov)>.01){
      camera.fov=targetFov;
      camera.updateProjectionMatrix();
    }
    camera.position.fromArray(eye);
    direction.set(Math.cos(heading)*Math.cos(pitch),Math.sin(heading)*Math.cos(pitch),Math.sin(pitch));
    camera.lookAt(direction.add(camera.position));
    if(sky)sky.position.copy(camera.position);

    const hasExplicitTod=env&&Number.isFinite(env.tod);
    const tod=hasExplicitTod?env.tod:(envConfig?envConfig.tod:(14.5+night*8.0));
    if(envConfig&&hasExplicitTod)envConfig.tod=tod;
    if(envConfig&&env&&Number.isFinite(env.fog)){
      const fogVal=Math.max(0.2,env.fog);
      envConfig.atmosphere.fogDensityMult=fogVal;
      envConfig.atmosphere.mistOpacity=fogVal;
    }
    const nearTemple=(1-THREE.MathUtils.smoothstep(Math.hypot(eye[0]-126,eye[1]-68),10,38));
    const nearLane=(1-THREE.MathUtils.smoothstep(Math.hypot(eye[0]-52,eye[1]-168),13,38));

    wind?.update(time,dt);
    const atmoState=atmo
      ?atmo.update(time,tod,eye,nearTemple,nearLane,night,dt)
      :{tod,night,sunset:0,mist:0.4,lanternGlow:night};
    const effNight=atmoState.night;

    waterTime.value=time;
    sssStrengthUniform.value=envConfig?.painterly?.sssStrength??YORU.sssStrength;

    place(deck,ferry?.pose,ferry?.yaw);
    place(witness,shot?.actor,shot?.yaw);
    for(const pool of Object.values(pools))for(const object of pool)object.visible=false;
    const used={};
    for(const actor of wildlifeAt(world,time,effNight,eye)){
      const pool=pools[actor.kind]??=[];
      const i=used[actor.kind]??0;
      if(!pool[i]){
        pool[i]=prototypes[actor.kind].clone();
        scene.add(pool[i]);
      }
      used[actor.kind]=i+1;
      place(pool[i],actor.pose,actor.yaw,actor.pitch);
    }
    animateTemple(time,effNight);
    laneHaze.visible=nearLane>.01;
    if(laneHaze.visible)laneMist(time,nearLane);
    lightHouses(Math.max(effNight,atmoState.lanternGlow*0.72),lampMat);
    castSystem?.update(time,dt,eye,effNight);
    charLook?.update(time,dt,eye,effNight);
    veg?.update(time,eye);
    trees?.update(time,eye);
    props?.update(time,effNight);
    life?.update(time,dt,eye,effNight);

    if(atmo){
      atmo.renderPost(
        sceneRT,normalRT,bloomA,bloomB,
        renderer.capabilities.isWebGL2,
        sky,laneHaze,noNormalInkObjects,canopyObjects,
        normalOverrideMat,canopyMaskMat
      );
    }else{
      renderer.setRenderTarget(null);
      renderer.render(scene,camera);
    }
    perf?.endFrame(frameStartMs);
  };
}
