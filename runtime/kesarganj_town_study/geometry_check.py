"""Check rendered tread and road support by casting against the actual Blender mesh."""
import bpy, sys
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from world import stair_nodes, xy, height, bank_distance, D, points, sample

def bvh(*names):
    vs,fs=[],[]
    for name in names:
        obj=bpy.data.objects[name]
        off=len(vs)
        vs.extend(obj.matrix_world@v.co for v in obj.data.vertices)
        fs.extend([off+i for i in p.vertices] for p in obj.data.polygons)
    return BVHTree.FromPolygons(vs,fs)

stone=bvh('stone','ghat_treads') if bpy.data.objects.get('ghat_treads') else bvh('stone')
for a,b in [('ghat','dock'),('landing','temple')]:
    count=0
    nodes=stair_nodes(a,b)
    for (x,y,z),(u,v,w) in zip(nodes,nodes[1:]):
        expected=max(z,w)
        xx=(x+u)/2;yy=(y+v)/2
        p,_,_,_=stone.ray_cast(Vector((xx,yy,expected+.27)),Vector((0,0,-1)),.52)
        # The temple plinth covers the final treads: it is audited separately.
        if b=='temple' and xx>125.5:continue
        assert p is not None and abs(p.z-expected)<.012,(a,b,xx,yy,p,expected)
        count+=1
    print(f'{a} → {b}: {count} centreline treads matched at <12 mm')

walk=bvh('ground','gravel','road','bank')
for key in ('entry','rhea','tower','houses','lane','tea','aarav','ghat','edge','underpass','station'):
    x,y=xy(key);z=height(x,y)
    p,_,_,_=walk.ray_cast(Vector((x,y,z+.32)),Vector((0,0,-1)),.58)
    assert p is not None and abs(p.z-z)<.27,(key,p,z)
print('11 ground support probes matched scene')
