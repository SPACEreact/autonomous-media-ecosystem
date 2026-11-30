"""Make original seamless gouache swatches; no references copied into game assets."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

P = {
 'stone': ([55,71,69],[97,116,110],[143,151,125]),
 'path': ([52,67,59],[92,108,88],[139,145,110]),
 'bark': ([39,34,31],[91,68,51],[129,96,69]),
 'plaster': ([117,89,61],[177,143,94],[227,188,127]),
 'clay': ([81,44,37],[140,66,49],[184,97,65]),
 'lichen': ([47,59,35],[86,104,57],[134,139,80]),
 'leaf': ([22,44,37],[43,78,60],[80,115,73]),
 'earth': ([44,52,42],[65,75,58],[107,107,78]),
}
N=256
y,x=np.mgrid[:N,:N]
def octave(r,kx,ky):
    grid=r.random((ky,kx))
    fx=x*kx/N;fy=y*ky/N
    i=fx.astype(int);j=fy.astype(int)
    a=fx-i;b=fy-j;a=a*a*(3-2*a);b=b*b*(3-2*b)
    return (grid[j,i]*(1-a)+grid[j,(i+1)%kx]*a)*(1-b)+(grid[(j+1)%ky,i]*(1-a)+grid[(j+1)%ky,(i+1)%kx]*a)*b

def tile(name,stops,seed):
    r=np.random.default_rng(seed)
    warp=octave(r,7,8)
    if name=='bark':
        stripe=np.sin((x/N*14+warp*.57)*np.pi*2)
        coarse=octave(r,15,3)*.67+octave(r,32,7)*.22+stripe*.08
    elif name in ('clay','plaster','stone','path'):
        coarse=octave(r,5,8)*.74+octave(r,13,19)*.23
        if name in ('clay','stone','path'):
            seam=np.maximum(0,np.sin((y/N*6+warp*.27)*np.pi*2)-.80)
            coarse-=seam*.30
    else:
        coarse=octave(r,8,9)*.68+octave(r,19,16)*.30
    ink=Image.new('L',(N*3,N*3),127);d=ImageDraw.Draw(ink)
    for _ in range(1050):
        a,b=r.integers(0,N,2)
        ln=r.uniform(4,20);wide=r.uniform(1,5)
        turn=(np.pi/2 if name=='bark' else -.20)+r.normal(0,.23)
        tip=(np.cos(turn)*ln,np.sin(turn)*ln)
        value=int(r.integers(70,192))
        for i in range(3):
            for j in range(3):
                px=a+i*N;py=b+j*N
                d.line([(px,py),(px+int(tip[0]),py+int(tip[1]))],fill=value,width=int(wide))
    ink=ink.filter(ImageFilter.GaussianBlur(.48)).crop((N,N,2*N,2*N))
    brush=(np.asarray(ink)/255-.5)
    f=np.clip((coarse-.50)*1.49+.51+brush*.3+(octave(r,43,47)-.5)*.06,0,1)
    result=np.stack([np.interp(f,[0,.55,1],channel) for channel in np.array(stops).T],axis=2)
    return Image.fromarray(np.uint8(result),'RGB')

out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
for i,(name,stops) in enumerate(P.items()):tile(name,stops,713+i*41).save(out/(name+'.png'),optimize=True)
