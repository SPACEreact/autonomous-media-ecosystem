"""Metric Blender coordinates: east X, uphill/north Y, elevation Z. No dependencies."""
from pathlib import Path
from bisect import bisect_right
from math import hypot, cos, sin, exp
import json

D = json.loads(Path(__file__).with_name("layout.json").read_text())
PLACES = D["places"]
KNOTS = D["river"]
YS = [k[0] for k in KNOTS]
WATER = 0.18

def xy(key):
    return tuple(PLACES[key]["xy"])

def river(y):
    i = max(0, min(len(YS)-2, bisect_right(YS, y)-1))
    a, b = KNOTS[i:i+2]
    t = max(0., min(1., (y-a[0])/(b[0]-a[0])))
    out=[]
    for j in (1,2):
        prev, nxt = KNOTS[max(0,i-1)], KNOTS[min(len(YS)-1,i+2)]
        m0=(b[j]-prev[j])/(b[0]-prev[0])*(b[0]-a[0])
        m1=(nxt[j]-a[j])/(nxt[0]-a[0])*(b[0]-a[0])
        out.append((2*t**3-3*t*t+1)*a[j]+(t**3-2*t*t+t)*m0+(-2*t**3+3*t*t)*b[j]+(t**3-t*t)*m1)
    return out

def bank_distance(x,y):
    c,w=river(y)
    return abs(x-c)-w

def height(x,y):
    d=bank_distance(x,y)
    if d<=0:
        return -min(5.8,-d*.36)
    x0=river(y)[0]
    # Flood bench below the old town; steeper enclosing ridges beyond the settlement.
    swell=(0.16+max(0,y-48)*.030)*(1 if x<x0 else .62)
    hills=(7.5*exp(-((x-6)/21)**2-((y-147)/51)**2)
           +11*exp(-((x-151)/21)**2-((y-162)/49)**2)
           +6*exp(-((x-136)/28)**2-((y-79)/32)**2)
           +4*exp(-((x-18)/22)**2-((y-36)/22)**2))
    z=(1.55+swell+hills+.50*sin(x*.17)+.34*cos(y*.22+x*.10))*min(1,d/12)
    # Flatten the rail underpass approach without flattening the rest of the bank.
    w=exp(-((x-38)/7)**2-((y-27)/8)**2)
    return (1-w)*z+w*1.35

def points(r):
    a,b = r["nodes"]
    return [xy(a), *map(tuple,r["via"]), xy(b)]

def sample(pts, step=0.4):
    yield pts[0]
    for (a,b),(c,d) in zip(pts,pts[1:]):
        n=max(1, int(hypot(c-a,d-b)/step)+1)
        for i in range(1,n+1):
            f=i/n
            yield (a+(c-a)*f,b+(d-b)*f)

def distance(p,a,b):
    dx,dy=b[0]-a[0],b[1]-a[1]
    t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)))
    return hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)

def stair_nodes(a,b):
    """Reach the first dry slope from a timber jetty, then rise in short stone treads."""
    x,y=xy(a); tx,ty=xy(b)
    if a=='ghat':
        return [(x+(tx-x)*i/24,y+(ty-y)*i/24,max(.51,height(x+(tx-x)*i/24,y+(ty-y)*i/24)+.075)) for i in range(25)]
    route=next(r for r in D['routes'] if r['nodes']==[a,b])
    # The shared path follows the contour and every tread has <= 19 cm rise.
    return [(xx,yy,max(.51,height(xx,yy)+.075)) for xx,yy in sample(points(route),.29)]
