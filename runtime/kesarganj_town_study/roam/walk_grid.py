"""Bake a bounded pedestrian field from the same Blender geometry as the visible playtest."""
import base64
from array import array
from math import floor,ceil,sqrt
from mathutils import Vector

CELL=.25
OX,OY=19.,5.
W,H=568,800
VOID=-32768
DIRS=((1,0),(-1,0),(0,1),(0,-1))
def bake(routes,land,stairs,obstacles,bank_distance,river,water):
    hits={}
    bounds=lambda a,b,o,n,r: range(max(0,floor((min(a,b)-r-o)/CELL)),min(n,ceil((max(a,b)+r-o)/CELL)+1))
    for e in routes:
        if e['kind']!='walk':continue
        east=e['a']=='landing'
        narrow=(e['a'],e['b']) in (('ghat','dock'),('landing','temple'),('landing','east_pond'))
        r=1.14 if narrow else 3.75 if e['a'] in ('entry','tower','houses','tea') else 2.35
        if e["a"]=="rhea":r=5.6
        if e["a"]=="underpass":r=10.0
        for A,B in zip(e['points'],e['points'][1:]):
            dx,dy=B[0]-A[0],B[1]-A[1]
            ss=dx*dx+dy*dy
            if ss<1e-10:continue
            for j in bounds(A[1],B[1],OY,H,r):
                y=OY+j*CELL
                for i in bounds(A[0],B[0],OX,W,r):
                    x=OX+i*CELL
                    f=max(0,min(1,((x-A[0])*dx+(y-A[1])*dy)/ss))
                    d=(x-A[0]-dx*f)**2+(y-A[1]-dy*f)**2
                    k=j*W+i
                    if d>r*r or (k in hits and hits[k][0]<=d):continue
                    hits[k]=(d,A[2]+(B[2]-A[2])*f,east,narrow)
    cells={}
    Z=Vector((0,0,-1))
    for k,(_,guide,east,narrow) in hits.items():
        x,y=OX+(k%W)*CELL,OY+(k//W)*CELL
        if (x>river(y)[0])!=east or (not narrow and bank_distance(x,y)<.30):continue
        # Limit horizontal approaches to actual above-water walk surfaces.
        tree=stairs if narrow else land
        p,no,_,_=tree.ray_cast(Vector((x,y,guide+.50)),Z,1.55)
        if p is None or abs(no.z)<.63 or p.z<water+.18:continue
        # Reject surfaces above the player that intrude into headroom (overhangs,
        # building and bridge structure). Bodies cannot pass through side walls:
        # the edge test below sweeps three heights and two shoulders.
        p1,*_=obstacles.ray_cast(Vector((x,y,p.z+1.83)),Z,1.58)
        if p1 is not None:continue
        cells[k]=round(p.z*100),east
    result=array('h',[VOID])*(W*H)
    moves=bytearray(W*H)
    for k,(z,east) in cells.items():
        result[k]=z
        x,y=OX+(k%W)*CELL,OY+(k//W)*CELL
        for n,(dx,dy) in enumerate(DIRS):
            other=k+dx+W*dy
            if other not in cells or cells[other][1]!=east:continue
            z1=cells[other][0]
            if abs(z1-z)>22:continue
            clear=True
            for side in (-.16,0,.16):
                for h in (.23,.82,1.42):
                    p,*_=obstacles.ray_cast(Vector((x-dy*side,y+dx*side,max(z,z1)/100+h)),Vector((dx,dy,0)),CELL)
                    if p is not None:
                        clear=False
                        break
                if not clear:break
            if clear:moves[k]|=1<<n
    # Only retain symmetric edges. A wall or drop must block both directions.
    for k in cells:
        for n,(dx,dy) in enumerate(DIRS):
            if moves[k]&(1<<n) and not moves[k+dx+dy*W]&(1<<(n^1)):
                moves[k]&=~(1<<n)
    if __import__('sys').byteorder!='little':result.byteswap()
    enc=lambda b:base64.b64encode(bytes(b)).decode()
    return dict(x=OX,y=OY,w=W,h=H,cell=CELL,heights=enc(result),edges=enc(moves),walkable=len(cells))
