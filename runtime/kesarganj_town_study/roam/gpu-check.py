"""Headless Mesa test for the browser preview's actual shaders and world mesh."""
from ctypes import *
import ctypes.util,os,sys,json,re
from pathlib import Path
from math import cos,sin,tan,sqrt,atan2
from PIL import Image
os.environ.setdefault('EGL_PLATFORM','surfaceless')
p=Path(sys.argv[1]);out=Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
E=CDLL(ctypes.util.find_library('EGL'));E.eglGetProcAddress.argtypes=[c_char_p];E.eglGetProcAddress.restype=c_void_p
ip=POINTER(c_int);vp=c_void_p
def egl(name,ret,*args):
    f=getattr(E,name);f.restype=ret;f.argtypes=list(args);return f
get=egl('eglGetDisplay',vp,vp)
init=egl('eglInitialize',c_uint,vp,ip,ip)
api=egl('eglBindAPI',c_uint,c_uint)
cfg=egl('eglChooseConfig',c_uint,vp,ip,POINTER(vp),c_int,ip)
pbuf=egl('eglCreatePbufferSurface',vp,vp,vp,ip)
ctx=egl('eglCreateContext',vp,vp,vp,vp,ip)
make=egl('eglMakeCurrent',c_uint,vp,vp,vp,vp)
d=get(None);A=c_int();B=c_int()
assert d and init(d,byref(A),byref(B)) and api(0x30A0)
params=(c_int*13)(0x3033,1,0x3040,0x40,0x3024,8,0x3023,8,0x3022,8,0x3025,24,0x3038)
config=vp();num=c_int()
assert cfg(d,params,byref(config),1,byref(num)) and num.value
W,H=620,408
surf=pbuf(d,config,(c_int*5)(0x3057,W,0x3056,H,0x3038))
device=ctx(d,config,None,(c_int*3)(0x3098,3,0x3038))
assert surf and device and make(d,surf,surf,device)
def GL(name,kind=None,*args):
    pointer=E.eglGetProcAddress(('gl'+name).encode())
    assert pointer,name
    return CFUNCTYPE(kind,*args)(pointer)
u=c_uint;i=c_int;f=c_float;ptr=c_void_p
getstr=GL('GetString',c_char_p,u)
print(getstr(0x1f01),getstr(0x1f02))
source=Path(__file__).with_name('view.mjs').read_text()
create=GL('CreateShader',u,u);ss=GL('ShaderSource',None,u,i,POINTER(c_char_p),ip)
compile=GL('CompileShader',None,u);probe=GL('GetShaderiv',None,u,u,ip)
log=GL('GetShaderInfoLog',None,u,i,ip,c_char_p)
cp=GL('CreateProgram',u);program=cp();att=GL('AttachShader',None,u,u)
for key,t in [('VERT',0x8b31),('FRAG',0x8b30)]:
    s=create(t);b=re.search(r'const '+key+r'=`(.*?)`;',source,re.S).group(1).encode()
    txt=c_char_p(b);ss(s,1,byref(txt),None);compile(s);ok=c_int();probe(s,0x8b81,byref(ok))
    if not ok.value:
        buf=create_string_buffer(8192);log(s,len(buf),None,buf);raise RuntimeError(buf.value)
    att(program,s)
GL('LinkProgram',None,u)(program)
GL('GetProgramiv',None,u,u,ip)(program,0x8b82,byref(ok))
assert ok.value, 'Program linkage failed'
GL('UseProgram',None,u)(program)
uniform=GL('GetUniformLocation',i,u,c_char_p)
attr=GL('GetAttribLocation',i,u,c_char_p)
M=uniform(program,b'uVP');eye=uniform(program,b'uEye');surfslot=uniform(program,b'uSurface');time=uniform(program,b'uTime')
vslot=attr(program,b'aPosition');cslot=attr(program,b'aColor')
gen=GL('GenBuffers',None,i,POINTER(u));bind=GL('BindBuffer',None,u,u)
store=GL('BufferData',None,u,c_ssize_t,ptr,u)
va=GL('VertexAttribPointer',None,u,i,u,c_ubyte,i,ptr)
enable=GL('EnableVertexAttribArray',None,u)
gena=GL('GenVertexArrays',None,i,POINTER(u));binda=GL('BindVertexArray',None,u)
def buffer(target,s):
    q=u();gen(1,byref(q));bind(target,q);v=create_string_buffer(s)
    store(target,len(s),v,0x88e4)
meta=json.loads((p/'mesh.json').read_text());b=(p/'mesh.bin').read_bytes();items=[]
for m in meta['objects']:
    g=u();gena(1,byref(g));binda(g)
    a,z,k=m['p'],m['c'],m['i']
    buffer(0x8892,b[a:a+12*m['vc']]);enable(vslot);va(vslot,3,0x1406,0,0,None)
    buffer(0x8892,b[z:z+4*m['vc']]);enable(cslot);va(cslot,4,0x1401,1,0,None)
    buffer(0x8893,b[k:k+4*m['ic']]);items.append((g,m['ic'],m['flag']))
GL('Viewport',None,i,i,i,i)(0,0,W,H);GL('Enable',None,u)(0xb71)
GL('ClearColor',None,f,f,f,f)(.51,.63,.556,1.)
clear=GL('Clear',None,u);um=GL('UniformMatrix4fv',None,i,i,c_ubyte,POINTER(f))
u3=GL('Uniform3f',None,i,f,f,f);u1=GL('Uniform1i',None,i,i);ut=GL('Uniform1f',None,i,f)
draw=GL('DrawElements',None,u,i,u,ptr)
def cross(a,b):return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def unit(a):
    d=sqrt(sum(x*x for x in a));return tuple(x/d for x in a)
def dot(a,b):return sum(x*y for x,y in zip(a,b))
def vp(e,yaw,tilt):
    z=(-cos(yaw)*cos(tilt),-sin(yaw)*cos(tilt),-sin(tilt))
    x=unit(cross((0,0,1),z));y=cross(z,x)
    a=[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1]
    t=1/tan(.54);n=.065;end=490
    P=[t/(W/H),0,0,0,0,t,0,0,0,0,(end+n)/(n-end),-1,0,0,2*end*n/(n-end),0]
    return [sum(P[j+k*4]*a[q*4+k] for k in range(4)) for q in range(4) for j in range(4)]
graph=json.loads((p/'route.json').read_text())
def standing(a,b,y):
    pts=next(e['points'] for e in graph['routes'] if (e['a'],e['b'])==(a,b))
    x,y,z=min(pts,key=lambda p:abs(p[1]-y))
    return (x,y,z+1.61)
for name,P,yaw,tilt in [
    ('town-gully',(59,103,4.3),-.53,-.03),('ghat',(66.9,57.0,3.07),.32,-.09),
    ('river',(93.9,51,2.18),.56,-.05),('temple-landing',(118.1,66.5,2.3),.22,.42),
    ('turnoff-ramp',standing('highway','entry',191.4),1.46,-.19),
    ('ghat-approach',standing('aarav','ghat',61.1),-.58,-.12),
    ('temple-switchback',standing('landing','temple',67.0),1.53,.13),
]:
    clear(0x4000|0x100);um(M,1,0,(f*16)(*vp(P,yaw,tilt)));u3(eye,*P);ut(time,2.)
    for g,n,flag in items:
        binda(g);u1(surfslot,flag);draw(4,n,0x1405,None)
    err=GL('GetError',u)();assert not err,hex(err)
    data=(c_ubyte*(W*H*4))()
    GL('ReadPixels',None,i,i,i,i,u,u,ptr)(0,0,W,H,0x1908,0x1401,data)
    img=Image.frombytes('RGBA',(W,H),bytes(data)).transpose(Image.Transpose.FLIP_TOP_BOTTOM).convert('RGB')
    assert len(img.getcolors(W*H))>500, name
    img.save(out/(name+'.jpg'), quality=94)
print('Seven OpenGL ES 3 screenshots using exported geometry and runtime shaders; no GL errors')
