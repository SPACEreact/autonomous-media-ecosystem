const VERT=`#version 300 es
precision highp float;
in vec3 aPosition; in vec4 aColor;
uniform mat4 uVP; out vec3 vPosition; out vec3 vColor;
void main(){vPosition=aPosition;vColor=aColor.rgb;gl_Position=uVP*vec4(aPosition,1.);}
`;
const FRAG=`#version 300 es
precision highp float;
in vec3 vPosition; in vec3 vColor; uniform vec3 uEye; uniform int uSurface;
uniform float uTime; uniform float uNight; out vec4 oColor;
uniform sampler2D uVergeOcclusion;
#ifdef GENERATED_MATERIALS
uniform highp sampler2DArray uMaterials;

vec3 materialAt(vec2 uv,float layer){
  return texture(uMaterials,vec3(uv,layer)).rgb;
}
vec3 groundMaterial(vec2 p,float repeatMeters,float layer){
  vec2 uv=p/repeatMeters;
  vec2 rotated=mat2(.8,-.6,.6,.8)*uv*.51+vec2(.43,.17);
  return mix(materialAt(uv,layer),materialAt(rotated,layer),.32);
}
vec3 wallMaterial(vec3 p,float repeatMeters,float layer){
  vec3 weights=abs(cross(dFdx(p),dFdy(p)));
  weights*=weights;
  weights/=max(dot(weights,vec3(1.)),1.e-18);
  vec3 q=p/repeatMeters;
  return materialAt(q.yz,layer)*weights.x+
         materialAt(q.xz,layer)*weights.y+
         materialAt(q.xy,layer)*weights.z;
}
#endif
uniform vec4 uVergeBounds;
float salt(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453);}
float noise2(vec2 v){vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);
 return mix(mix(salt(i),salt(i+vec2(1,0)),f.x),mix(salt(i+vec2(0,1)),salt(i+vec2(1,1)),f.x),f.y);}
void main(){
 vec3 p=vPosition; vec3 col=vColor;
 float distanceToEye=length(p-uEye);
 if(uSurface==1){
   float y=38.8+.26*p.x+1.7*sin(p.x*.19);
   float width=max(2.6,2.6+.14*(137.-p.x));
   float gleam=pow(max(0.,1.-abs(p.y-y)/width),1.55);
   float ripple=sin(p.x*4.7+sin(p.y*.43+uTime*.7)*1.1-uTime*1.2)*.016;
#ifdef GOUACHE
   // Broken bands of reflected light. Keep the temple as the brightest point inland.
   vec2 flow=vec2(p.x*.42+sin(p.y*.28)*.63,p.y*3.2-uTime*.5);
   float wave=noise2(flow)*.78+noise2(flow*1.92)*.22;
   float strokes=smoothstep(.34,.74,wave);
   col=mix(vec3(.27,.45,.40),vec3(.88,.73,.45),gleam*(.67+.31*strokes));
   col+=(strokes-.43)*.055;
#ifdef FINISH
   vec2 sweep=vec2(p.x*.63+p.y*.17,p.y*1.41-p.x*.19-uTime*.24);
   float pigment=noise2(sweep);
   float breakup=smoothstep(.28,.72,pigment*.72+strokes*.28);
   float reflection=gleam*(.48+.39*breakup);
   float grazing=pow(1.-abs(normalize(uEye-p).z),3.);
   vec3 river=mix(vec3(.20,.38,.34),vec3(.43,.56,.48),grazing*.66);
   col=mix(river,vec3(.90,.72,.42),reflection);
   col+=(pigment-.5)*.045;
#endif
#else
   col=mix(vec3(.30,.50,.46),vec3(.85,.71,.43),gleam)+ripple;
#endif
 }else if(uSurface==3){
   vec3 n=normalize(cross(dFdx(p),dFdy(p)));
   float top=abs(n.z);
   vec2 uv=mix(vec2(p.x*.63+p.y*.76,p.z),vec2(p.x*.75-p.y*.66,p.x*.66+p.y*.75),top);
   vec2 g=uv*vec2(1.13,1.54);
   g.x+=.4*mod(floor(g.y),2.);
   vec2 l=fract(g);
   float joint=1.-smoothstep(.016,.041,min(min(l.x,1.-l.x),min(l.y,1.-l.y)));
   float rough=noise2(uv*9.)*.064+noise2(uv*24.)*.025-.046;
   float wet=.10*exp(-max(p.z,0.)*.35);
   col=col*(1.-joint*.24-wet)+rough;
#ifdef GOUACHE
   float closeDetail=1.-smoothstep(9.,30.,distanceToEye);
   float grain=noise2(uv*47.)-.5;
   float lichen=smoothstep(.59,.80,noise2(uv*3.2)*.72+noise2(uv*18.)*.28);
   col=mix(col,col*vec3(.79,.90,.63),lichen*.60*closeDetail);
   col+=(grain*.045+(top-.45)*.05)*closeDetail;
#ifdef GENERATED_MATERIALS
   vec3 stone=wallMaterial(p,2.0,6.);
   col*=mix(vec3(1.),stone/vec3(.58,.56,.47),.65);
#endif
#endif
 }else if(uSurface==4){
   float n=noise2(vec2((p.x*.83+p.y*.54)*14.,p.z*1.55));
   col+=pow(n,2.7)*.096-.04;
#ifdef GOUACHE
   vec2 bark=vec2((p.x*.83+p.y*.54)+sin(p.z*1.7)*.046,p.z);
   float ridges=noise2(bark*vec2(33.,2.2));
   col=mix(col,col*vec3(1.25,1.08,.88),n*.63);
   col+=(ridges-.5)*.105*(1.-smoothstep(12.,41.,distanceToEye));
#ifdef GENERATED_MATERIALS
   vec3 barkPaint=wallMaterial(p*vec3(1.6,1.6,.65),1.38,4.);
   col*=mix(vec3(1.),barkPaint/vec3(.42,.32,.25),.68);
#endif
#endif
 }else if(uSurface==5){
   float n=noise2(p.xy*2.75+p.z*.41);
   col+=mix(-.037,.046,n);
#ifdef GOUACHE
   vec3 face=normalize(cross(dFdx(p),dFdy(p)));
   float sunlit=max(0.,dot(face,normalize(vec3(-.47,.28,.83))));
   col*=mix(vec3(.82,.93,.91),vec3(1.19,1.14,.94),sunlit);
   float pigment=noise2(p.xy*12.+p.z*.74)-.5;
   col+=pigment*.083*(1.-smoothstep(16.,53.,distanceToEye));
#ifdef GENERATED_MATERIALS
   vec3 leaves=wallMaterial(p,1.70,5.);
   col*=mix(vec3(1.),leaves/vec3(.40,.46,.24),.65);
#endif
#endif
 }else if(uSurface==10){
   float wash=noise2(p.xy*.23);
   float flecks=noise2(p.xy*5.6)-.5;
   col*=mix(vec3(.83,.93,.89),vec3(1.09,1.03,.83),wash);
#ifdef GENERATED_MATERIALS
   vec3 grass=groundMaterial(p.xy,2.9,1.);
   col*=mix(vec3(1.),grass/vec3(.39,.46,.23),.80);
#endif
   col+=flecks*.067*(1.-smoothstep(7.,28.,distanceToEye));
 }else if(uSurface==12){
   vec2 uv=(p.xy-uVergeBounds.xy)/(uVergeBounds.zw-uVergeBounds.xy);
   float feather=smoothstep(0.,.04,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
   float light=texture(uVergeOcclusion,clamp(uv,0.,1.)).r;
#ifdef GENERATED_MATERIALS
   vec3 earth=groundMaterial(p.xy,4.1,2.);
   // Keep the lit earth warm and return reflected sky colour to the shade.
   float neutral=dot(earth,vec3(.28,.55,.17));
   earth=mix(vec3(neutral),earth,mix(.14,.56,light));
   col*=mix(vec3(1.),earth/vec3(.61,.53,.46),.66);
#endif
   col*=mix(vec3(1.),mix(vec3(.60,.72,.84),vec3(1.07,1.025,.96),light),feather);
   col+=(noise2(p.xy*9.)-.5)*.03*(1.-smoothstep(8.,26.,distanceToEye));
 }else if(uSurface==11){
   vec2 wall=vec2(p.x*.59+p.y*.81,p.z);
   float pigmentPatch=noise2(wall*1.34);
   float streak=noise2(wall*vec2(4.9,.36));
   float closeDetail=1.-smoothstep(12.,36.,distanceToEye);
   col*=mix(vec3(.84,.91,.88),vec3(1.10,1.04,.95),pigmentPatch*.70+streak*.30);
   col+=(noise2(wall*14.)-.5)*.035*closeDetail;
#ifdef GENERATED_MATERIALS
   vec3 plaster=wallMaterial(p,3.6,0.);
   float pigment=dot(plaster,vec3(.3,.5,.2));
   col*=mix(.62,1.30,smoothstep(.24,.76,pigment));
#endif
 }else if(uSurface==13){
#ifdef GENERATED_MATERIALS
   vec3 leaf=wallMaterial(p,.57,3.);
   col*=mix(vec3(1.),leaf/vec3(.34,.40,.19),.70);
#endif
 }else if(uSurface==14){
#ifdef GENERATED_MATERIALS
   vec3 roof=wallMaterial(p,2.6,7.);
   col*=mix(vec3(1.),roof/vec3(.62,.40,.34),.66);
#endif
 }else if(uSurface!=2){
   col+=noise2(p.xy*4.5+p.z*.9)*.039-.019;
 }
 float d=max(0.,distanceToEye-10.);
 float heightFade=.61+.39*exp(-max(p.z,0.)*.066);
 float fog=1.-exp(-d*.0086*heightFade);
 vec3 lit=mix(col,vec3(.643,.702,.628),fog);
 vec3 night=lit*vec3(.24,.40,.45)+vec3(.016,.023,.031);
 if(uSurface==6)night=col*.66+vec3(.036,.068,.076);
 if(uSurface==8){oColor=vec4(1.,.84,.45,1.);return;}
 oColor=vec4(mix(lit,night,uNight),1.);
}`;
const sub=(a,b)=>a.map((x,i)=>x-b[i]), dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const unit=(a)=>{let d=Math.hypot(...a)||1;return a.map(x=>x/d);};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function vp(e,yaw,tilt,aspect) {
  const d=[Math.cos(yaw)*Math.cos(tilt),Math.sin(yaw)*Math.cos(tilt),Math.sin(tilt)];
  const z=unit(d.map(q=>-q)),x=unit(cross([0,0,1],z)),y=cross(z,x);
  const a=[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1];
  const t=1/Math.tan(.54),n=.065,f=490;
  const p=[t/aspect,0,0,0,0,t,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0];
  const m=[];
  for(let i=0;i<4;i++)for(let j=0;j<4;j++)m.push(p[j]*a[i*4]+p[j+4]*a[i*4+1]+p[j+8]*a[i*4+2]+p[j+12]*a[i*4+3]);
  return m;
}
// A batch is rejected only if its entire box lies outside a clip plane.
function clipPlanes(matrix){
  return [0,1,2].flatMap(row=>[-1,1].map(sign=>
    [0,4,8,12].map(col=>matrix[col+3]+sign*matrix[col+row])));
}
function visible(bounds,planes){
  if(!bounds)return true;
  const [lo,hi]=bounds;
  return planes.every(([x,y,z,d])=>
    x*(x>=0?hi[0]:lo[0])+y*(y>=0?hi[1]:lo[1])+z*(z>=0?hi[2]:lo[2])+d>=-.003);
}
function roamPropMeshes(mesh){
  // Five cross-sections form a double-ended, open wooden ferry. End
  // planks meet the jetty at deck height in either direction.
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
  // The Witness is an original hooded silhouette. The cut of the cloth
  // comes from tapered cross-sections, including folds and the face recess.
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
export function sceneView(el,index,data,world=null) {
  const gl=el.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'low-power'});
  if(!gl)throw new Error('WebGL2 unavailable');
  function shader(type,src){const h=gl.createShader(type);gl.shaderSource(h,src);gl.compileShader(h);
    if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(h));return h;}
  const recipe=index.look;
  const finish=recipe?.finish;
  const generated=recipe?.generated_materials;
  const fs=recipe ? FRAG.replace('precision highp float;', (generated?'#define GENERATED_MATERIALS\n':'')+(finish?'#define FINISH\n':'')+'#define GOUACHE\nprecision highp float;')
    .replace('distanceToEye-10.',`distanceToEye-${Number(recipe.fog_start_m).toFixed(3)}`)
    .replace('d*.0086',`d*${recipe.fog_density_per_m}`)
    .replace('vec3(.643,.702,.628)',`vec3(${recipe.fog_color.join(',')})`) : FRAG;
  const pg=gl.createProgram();gl.attachShader(pg,shader(gl.VERTEX_SHADER,VERT));gl.attachShader(pg,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(pg);
  if(!gl.getProgramParameter(pg,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(pg));
  const sky=finish?gl.createProgram():null;
  if(sky){
    gl.attachShader(sky,shader(gl.VERTEX_SHADER,`#version 300 es
      out vec2 vSky;
      void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
      vSky=p;gl_Position=vec4(p,.999,1.);}`));
    gl.attachShader(sky,shader(gl.FRAGMENT_SHADER,`#version 300 es
      precision mediump float;
      in vec2 vSky;uniform vec4 uAir;out vec4 color;
      float hash(vec2 p){return fract(sin(dot(p,vec2(117.7,279.1)))*43758.5453);}
      float cloudNoise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        float h=sin(uAir.x+atan(vSky.y*.60));
        vec3 horizon=vec3(${recipe.fog_color.join(',')});
        vec3 zenith=vec3(${finish.zenith.join(',')});
        vec3 day=mix(horizon,zenith,smoothstep(-.04,.76,h));
        ${recipe.south_ridges?`vec2 q=vec2(uAir.z+atan(vSky.x*.60*uAir.w),h)*vec2(4.6,10.);
        float bank=cloudNoise(q)+cloudNoise(q*2.27)*.29;
        float cloud=smoothstep(.64,.92,bank)*smoothstep(.01,.12,h)*(1.-smoothstep(.43,.75,h));
        day=mix(day,vec3(.91,.88,.86),cloud*.83);`:''}
        vec3 dark=day*vec3(.24,.40,.45)+vec3(.016,.023,.031);
        color=vec4(mix(day,dark,uAir.y),1.);
      }`));
    gl.linkProgram(sky);
    if(!gl.getProgramParameter(sky,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(sky));
  }
  const air=sky?gl.getUniformLocation(sky,'uAir'):null;
  const loc=(s)=>gl.getUniformLocation(pg,s);
  const uVP=loc('uVP'),uEye=loc('uEye'),uSurface=loc('uSurface'),uTime=loc('uTime'),uNight=loc('uNight');
  const p=gl.getAttribLocation(pg,'aPosition'),c=gl.getAttribLocation(pg,'aColor');
  const mesh=(xyz,rgba,idx,flag=0)=>{
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    function add(t,bytes){const b=gl.createBuffer();gl.bindBuffer(t,b);gl.bufferData(t,bytes,gl.STATIC_DRAW);}
    add(gl.ARRAY_BUFFER,xyz);gl.enableVertexAttribArray(p);gl.vertexAttribPointer(p,3,gl.FLOAT,false,0,0);
    add(gl.ARRAY_BUFFER,rgba);gl.enableVertexAttribArray(c);gl.vertexAttribPointer(c,4,gl.UNSIGNED_BYTE,true,0,0);
    add(gl.ELEMENT_ARRAY_BUFFER,idx);return {vao,n:idx.length,flag};
  };
  const verge=recipe?.verge_occlusion;
  if(verge){
    const texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,...verge.size,0,gl.RED,gl.UNSIGNED_BYTE,
      Uint8Array.from(atob(verge.pixels),c=>c.charCodeAt(0)));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.useProgram(pg);
    gl.uniform4fv(loc('uVergeBounds'),verge.bounds);
  }
  if(generated){
    // Keep the road shadow map on texture unit zero.
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,gl.createTexture());
    const size=generated.size;
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1+Math.log2(size),gl.RGB8,size,size,generated.layers);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,0,size,size,generated.layers,gl.RGB,
      gl.UNSIGNED_BYTE,Uint8Array.from(atob(generated.pixels),c=>c.charCodeAt(0)));
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.useProgram(pg);
    gl.uniform1i(loc('uMaterials'),1);
    gl.activeTexture(gl.TEXTURE0);
  }
  const plaster=new Set(['cream','ivory','ochre','pink','brick']);
  const surfaceFor=m=>{
    if(!finish)return m.flag;
    if(verge&&m.name==='road')return 12;
    if(m.name==='ground')return 10;
    if(plaster.has(m.name))return 11;
    if(generated&&m.name==='Turnoff wall vines')return 13;
    if(generated&&(m.name==='roof'||m.name==='red'))return 14;
    return m.flag;
  };
  const draw=index.objects.map(m=>({
    ...mesh(new Float32Array(data,m.p,m.vc*3),new Uint8Array(data,m.c,m.vc*4),new Uint32Array(data,m.i,m.ic),surfaceFor(m)),
    bounds:m.bounds
  }));
  const {deck,witness}=roamPropMeshes(mesh);
  const animal=world?wildlifeMeshes(mesh):null;
  function drawMesh(m){gl.bindVertexArray(m.vao);gl.uniform1i(uSurface,m.flag);gl.drawElements(gl.TRIANGLES,m.n,gl.UNSIGNED_INT,0);}
  gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
  let eyeZ=null,t0=null,renderScale=1,averageFrame=1/60,nextScaleCheck=0;
  return (roam,yaw,tilt,time,ferry,shot,night=0)=>{
    const elapsed=t0===null?1/60:time-t0;
    t0=time;
    if(elapsed>0&&elapsed<.6)averageFrame+=(elapsed-averageFrame)*.10;
    if(time>=nextScaleCheck){
      // Change resolution in steps with hysteresis so the canvas does not
      // reallocate every frame. Keep controls and filming overlays at CSS size.
      if(averageFrame>.035)renderScale=Math.max(.62,renderScale-.12);
      else if(averageFrame<.023)renderScale=Math.min(1,renderScale+.1);
      nextScaleCheck=time+1;
    }
    const rs=Math.min(devicePixelRatio||1,1.35,1160/innerWidth)*renderScale;
    const w=Math.max(1,Math.floor(innerWidth*rs)),h=Math.max(1,Math.floor(innerHeight*rs));
    if(el.width!==w||el.height!==h){el.width=w;el.height=h;}
    gl.viewport(0,0,w,h);gl.clearColor(.51-.418*night,.63-.48*night,.556-.396*night,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    if(sky){
      gl.useProgram(sky);gl.bindVertexArray(null);gl.disable(gl.DEPTH_TEST);
      gl.uniform4f(air,shot?.camera?.tilt??tilt,night,shot?.camera?.yaw??yaw,w/h);
      gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);
    }
    gl.useProgram(pg);
    const p=roam.pose;const dt=Math.max(.001,Math.min(.15,elapsed));
    eyeZ=eyeZ===null?p[2]:eyeZ+(p[2]-eyeZ)*(1-Math.exp(-dt*19));
    const camera=shot?.camera;
    const eye=camera?[camera.pose[0],camera.pose[1],camera.pose[2]+camera.eyeHeight]:
      [p[0],p[1],eyeZ+1.61+(roam.leg?.mode==='ferry'?.018*Math.sin(time*2):0)];
    const project=vp(eye,camera?.yaw??yaw,camera?.tilt??tilt,w/h);
    gl.uniformMatrix4fv(uVP,false,project);gl.uniform3fv(uEye,eye);gl.uniform1f(uTime,time);gl.uniform1f(uNight,night);
    const planes=clipPlanes(project);
    for(const m of draw)if(visible(m.bounds,planes))drawMesh(m);
    function drawProp(prop,{pose:[x,y,z],yaw,pitch=0}){
      const cs=Math.cos(yaw),sn=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
      const transform=[cs*cp,sn*cp,sp,0,-sn,cs,0,0,-cs*sp,-sn*sp,cp,0,x,y,z,1],combined=[];
      for(let i=0;i<4;i++)for(let j=0;j<4;j++)combined.push(project[j]*transform[4*i]+project[j+4]*transform[4*i+1]+project[j+8]*transform[4*i+2]+project[j+12]*transform[4*i+3]);
      const relative=[eye[0]-x,eye[1]-y,eye[2]-z];
      gl.uniform3fv(uEye,[dot(relative,transform.slice(0,3)),dot(relative,transform.slice(4,7)),dot(relative,transform.slice(8,11))]);
      gl.uniformMatrix4fv(uVP,false,combined);drawMesh(prop);
    }
    if(ferry)drawProp(deck,ferry);
    if(shot)drawProp(witness,{pose:shot.actor,yaw:shot.yaw});
    for(const item of wildlifeAt(world,time,night,eye)){
      const bounds=[item.pose.map(v=>v-1.1),item.pose.map(v=>v+1.1)];
      if(visible(bounds,planes))drawProp(animal[item.kind],item);
    }
  };
}
export function mapView(el,map) {
  const c=el.getContext('2d');if(!c)throw new Error('2D canvas unavailable');
  return (roam,unused,tilt,time)=>{
    const w=innerWidth,h=innerHeight;
    if(el.width!==w||el.height!==h){el.width=w;el.height=h;}
    c.fillStyle='#233b31';c.fillRect(0,0,w,h);
    const xa=28,xb=152,ya=0,yb=205,r=Math.min(w/(xb-xa+18),(h*.65)/(yb-ya));
    const sx=x=>w*.50+(x-(xa+xb)*.5)*r,sy=y=>h*.19+(yb-y)*r;
    c.strokeStyle='#375443';c.lineWidth=1;
    for(let i=0;i<19;i++){c.beginPath();c.ellipse(w*.5,h*.52,30+i*w/12,35+i*h/20,.18,0,Math.PI*2);c.stroke();}
    c.beginPath();map.river.forEach(([y,x,d],i)=>i?c.lineTo(sx(x-d),sy(y)):c.moveTo(sx(x-d),sy(y)));
    [...map.river].reverse().forEach(([y,x,d])=>c.lineTo(sx(x+d),sy(y)));c.closePath();c.fillStyle='#557e71';c.fill();
    for(const g of map.routes){
      c.beginPath();g.points.forEach(([x,y],i)=>i?c.lineTo(sx(x),sy(y)):c.moveTo(sx(x),sy(y)));
      c.lineWidth=g.kind==='ferry'?2:2.5;c.strokeStyle=g.kind==='ferry'?'#d6b87d':'#a5ac8a';c.setLineDash(g.kind==='ferry'?[5,4]:[]);c.stroke();
    }
    c.setLineDash([]);
    const ids=['entry','rhea','tower','houses','tea','aarav','ghat','dock','station','temple'];
    c.font='11px system-ui';c.textBaseline='middle';
    for(const id of ids){
      const loc=map.places[id],x=sx(loc.xy[0]),y=sy(loc.xy[1]);c.beginPath();c.arc(x,y,3.1,0,2*Math.PI);
      c.fillStyle=roam.visited.has(id)?'#ffdc98':'#bac7a4';c.fill();
      if(id!=='dock'){c.fillStyle='#f1e8ce';c.fillText(id==='temple'?'River temple':loc.label,x+7,y+1);}
    }
    c.beginPath();c.arc(sx(roam.pose[0]),sy(roam.pose[1]),6+Math.sin(time*2),0,Math.PI*2);c.fillStyle='#ffcc74';c.fill();
  };
}
export function compassView(el,map){
  const c=el.getContext('2d');
  if(!c)return ()=>{};
  const w=el.width,h=el.height;
  function trail(g,sx,sy){
    c.beginPath();
    for(let i=0;i<g.points.length;i++){
      const [x,y]=g.points[i];
      if(i)c.lineTo(sx(x),sy(y));else c.moveTo(sx(x),sy(y));
    }
  }
  return ([x,y],angle)=>{
    const sx=u=>w*.5+(u-x)*2.75,sy=v=>h*.5-(v-y)*2.75;
    c.fillStyle='#142b23';c.fillRect(0,0,w,h);
    c.beginPath();map.river.forEach(([y0,x0,d],i)=>i?c.lineTo(sx(x0-d),sy(y0)):c.moveTo(sx(x0-d),sy(y0)));
    [...map.river].reverse().forEach(([y0,x0,d])=>c.lineTo(sx(x0+d),sy(y0)));
    c.closePath();c.fillStyle='#48776c';c.fill();
    for(const g of map.routes){
      trail(g,sx,sy);c.lineWidth=3.1;c.strokeStyle=g.kind==='ferry'?'#dfbb79':'#829a7b';
      c.setLineDash(g.kind==='ferry'?[5,5]:[]);c.stroke();
    }
    c.setLineDash([]);
    for(const id of ['rhea','tower','tea','ghat','dock','landing','temple','station']){
      const [u,v]=map.places[id].xy;
      c.beginPath();c.arc(sx(u),sy(v),3,0,2*Math.PI);c.fillStyle='#eee5b8';c.fill();
    }
    c.beginPath();c.moveTo(w*.5+Math.cos(angle)*12,h*.5-Math.sin(angle)*12);
    for(const f of [-2.45,2.45])c.lineTo(w*.5+Math.cos(angle+f)*8,h*.5-Math.sin(angle+f)*8);
    c.closePath();c.fillStyle='#ffe3a3';c.fill();
    c.font='bold 17px system-ui';c.fillText('N',w-25,24);
  };
}
