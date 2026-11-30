"""Generate self-contained route and GPU mesh buffers from the real Storybook scene."""
from pathlib import Path
import math,json,sys,struct,random
from array import array
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
argv=sys.argv[sys.argv.index('--')+1:]
src,out,manifest=map(Path,argv)
sys.path.insert(0,str(src.resolve()))
from world import D,points,sample,river,height,WATER,bank_distance
out.mkdir(parents=True,exist_ok=True)
manifest=json.loads(manifest.read_text())
sc=bpy.context.scene
ll=bpy.data.objects
def bvh(keys):
    vs=[];fs=[]
    for name in keys:
        if name not in ll:continue
        o=ll[name];j=len(vs);vs.extend(o.matrix_world@v.co for v in o.data.vertices)
        fs.extend(tuple(k+j for k in p.vertices) for p in o.data.polygons)
    return BVHTree.FromPolygons(vs,fs)
road=bvh(['ground','gravel','road','bank'])
steps=bvh(['Storybook curved ghat, physical tread mesh','Stone switchback to the other bank temple','stone','wood'])
Z=Vector((0,0,-1))
def top(tree,x,y,p):
    return tree.ray_cast(Vector((x,y,p)),Z,3)[0]
def smooth(pts):
    for _ in range(2):
        pts=[pts[0],*((a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1])) for a,b in zip(pts,pts[1:]) for f in (.25,.75)),pts[-1]]
    return pts
def support(x,y,expected=.0,step=False):
    r=top(steps if step else road,x,y,expected+.23)
    if r is None or abs(r.z-expected)>.43:return expected,False
    return r.z,True
roads=[];probes=0;miss=0
for r in D['routes']:
    a,b=r['nodes'];mode=r['mode']
    if mode=='boat':
        pts=[(x,y,.53) for x,y in sample(points(r),.44)]
        assert all(bank_distance(x,y)<=.03 for x,y,_ in pts)
    elif (a,b)==('ghat','dock'):
        from world import stair_nodes
        ref=stair_nodes(a,b)
        pts=[]
        for n,(x,y,z) in enumerate(ref[:-1]):
            x1,y1,z1=ref[n+1];xc=(x+x1)*.5;yc=(y+y1)*.5;h=max(z,z1)
            p,ok=support(xc,yc,h,True);probes+=1;miss+=not ok
            pts.append((xc,yc,p))
        pts=[tuple(ref[0]),*pts,tuple(ref[-1])]
    elif (a,b)==('landing','temple'):
        from world import stair_nodes
        old=stair_nodes(a,b)[:26]
        route=[tuple(x) for x in manifest['new_route_path']]
        pts=list(old[:-1])
        for A,B in zip(route,route[1:]):
            n=max(1,math.ceil(math.hypot(B[0]-A[0],B[1]-A[1])/.32),math.ceil(abs(B[2]-A[2])/.17))
            for i in range(n):
                u=(i+.50)/n;v=(i+1)/n
                x=A[0]+(B[0]-A[0])*u;y=A[1]+(B[1]-A[1])*u;z=A[2]+(B[2]-A[2])*v
                p,ok=support(x,y,z,True);probes+=1;miss+=not ok
                pts.append((x,y,p))
        pts.append(route[-1])
    else:
        pts=[]
        for x,y in sample(smooth(points(r)),.43):
            z=height(x,y)
            if mode=='highway':z=z+max(0,min(1,(y-176)/22))*(10.25-z)
            p,ok=support(x,y,z+.12);probes+=1;miss+=not ok
            pts.append((x,y,p))
        if mode=='highway':pts[0]=(pts[0][0],pts[0][1],10.26)
    roads.append({'a':a,'b':b,'kind':'ferry' if mode=='boat' else 'walk','points':[[round(v,4) for v in p] for p in pts]})
assert all(rows['points'] for rows in roads)
graph={'routes':roads,'places':D['places'],'waterline':WATER,'bounds':D['bounds'],
       'river':[[y,*river(y)] for y in range(-23,234,2)],'support_probes':probes,'support_fallbacks':miss}
(out/'route.json').write_text(json.dumps(graph,separators=(',',':'))+'\n')
# Use the centre swatches of the Blender material ramps; no screenshot projection.
def rgb1(f):
    f=max(0,min(1,f))
    return 12.92*f if f<.0031308 else 1.055*f**(1/2.4)-.055
def colour(m):
    if not m:return (.31,.39,.35)
    if m.use_nodes:
        nodes=m.node_tree.nodes
        ramp=next((n for n in nodes if n.type=='VALTORGB'),None)
        if ramp is not None:return tuple(rgb1(f) for f in ramp.color_ramp.elements[len(ramp.color_ramp.elements)//2].color[:3])
        ps=next((n for n in nodes if n.type=='BSDF_PRINCIPLED'),None)
        if ps:return tuple(rgb1(f) for f in ps.inputs['Base Color'].default_value[:3])
    return tuple(rgb1(f) for f in m.diffuse_color[:3])
B=bytearray();objects=[]
for o in list(sc.objects):
    if o.type!='MESH' or o.hide_render or not o.visible_camera or o.name in ('rhea_body','Icosphere'):continue
    if any(m and m.use_nodes and any(n.type=='OUTPUT_MATERIAL' and n.inputs['Volume'].is_linked for n in m.node_tree.nodes) for m in o.data.materials):continue
    # Runtime budget: far canopy geometry only; no decimation of treads, landing, or hero tree.
    ratio=.26 if o.name in [f'leaf{i}' for i in range(8)] else .54 if o.name=='wood' else 1
    if ratio<1:
        md=o.modifiers.new('Roam distant detail reduction','DECIMATE')
        md.ratio=ratio
    deps=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(deps);me=e.to_mesh()
    me.calc_loop_triangles()
    if not me.loop_triangles:e.to_mesh_clear();continue
    slots=[colour(m) for m in me.materials]
    by={}
    for f in me.loop_triangles:
        by.setdefault(f.material_index,[]).append(f.vertices)
    tr=o.matrix_world
    for ix,tris in by.items():
        used={};xyz=array('f');indices=array('I');color=bytearray()
        c=slots[ix] if ix<len(slots) else (.34,.43,.36)
        nm=tr.to_3x3()
        for js in tris:
            for j in js:
                if j not in used:
                    v=me.vertices[j];p=tr@v.co;no=(nm@v.normal).normalized()
                    sun=.83+.22*max(0,no.dot(Vector((-.47,.28,.83))))
                    g=math.sin(p.x*12.2+p.y*19.5+p.z*32.6)*.037
                    used[j]=len(xyz)//3
                    xyz.extend((p.x,p.y,p.z))
                    color.extend([round(max(0,min(1,f*sun+g))*255) for f in c]+[255])
                indices.append(used[j])
        def feed(src):
            i=len(B);B.extend(src);return i
        pn=feed(xyz.tobytes());cn=feed(color);ti=feed(indices.tobytes())
        flag=(1 if o.name=='water' else 2 if o.name.startswith('ripple') else
              3 if o.name in ('stone','gravel','Storybook curved ghat, physical tread mesh',
                             'Stone switchback to the other bank temple','Chamfered temple embankment') else
              4 if o.name in ('wood','hero bark') else
              5 if o.name.startswith(('leaf','peepal')) else 0)
        objects.append(dict(name=o.name,p=pn,c=cn,i=ti,vc=len(used),ic=len(indices),flag=flag))
    e.to_mesh_clear()
if not objects:raise RuntimeError('Empty geometry')
(out/'mesh.bin').write_bytes(B)
summary={'objects':objects,'bytes':len(B),'triangles':sum(o['ic']//3 for o in objects)}
(out/'mesh.json').write_text(json.dumps(summary,separators=(',',':'))+'\n')
print('ROAM EXPORT',len(B),summary['triangles'],len(objects),'tread/path probes',probes,miss)
