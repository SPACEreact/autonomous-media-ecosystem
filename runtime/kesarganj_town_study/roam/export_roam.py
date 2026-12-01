"""Generate self-contained route and GPU mesh buffers from the real Storybook scene."""
from pathlib import Path
import math,json,sys,struct,random,os,base64
from array import array
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
argv=sys.argv[sys.argv.index('--')+1:]
src,out,manifest=map(Path,argv)
sys.path.insert(0,str(src.resolve()))
sys.path.insert(0,str(Path(__file__).resolve().parent))
from world import D,points,sample,river,stair_nodes,WATER,bank_distance,height
from house_plan import HOUSE_PLAN
from route_surfaces import apply,station_overlook,surface
from walk_grid import bake
D['places']['vikram']={'xy':[75,104], 'label':'Below Vikram’s balcony'}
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
look=os.environ.get('KESARGANJ_LOOK','baseline')
if look not in ('baseline','gouache','gouache-finish','gouache-turnoff','gouache-verge'):
    raise ValueError(f'Unknown Roam look: {look}')
recipe=json.loads(Path(__file__).with_name(look+'.json').read_text()) if look!='baseline' else None
light=Vector(recipe['direct_light'] if recipe else (-.47,.28,.83))
ramp,aarav,shore=apply(ll,sc)
D['places']['rail']={'xy':[67,23.45],'label':'Railway bridge overlook'}
rail_route={'mode':'walk','nodes':['station','rail'],'via':[[52,11.2],[61.2,14],[63.4,18],[63.5,23.45]],'width':2.9}
D['routes'].append(rail_route)
D['places']['east_pond']={'xy':[151,109],'label':'East jungle pool'}
east_path=[(116,66),(117.5,68),(120,72),(122,74),(125,75),(128,77),
           (131,79),(134,80),(137,83),(141,87),(144.8,91),(147,97),
           (148.7,102),(150,106),(151,109)]
east_route={'mode':'walk','nodes':['landing','east_pond'],'width':2.4}
D['routes'].append(east_route)
ghat='Storybook curved ghat, physical tread mesh'
switch='Stone switchback to the other bank temple'
road=bvh(['ground','gravel','road','bank',ramp,aarav,shore,ghat])
near=bvh([ghat,'wood',aarav,shore])
far=bvh([switch,'stone','wood'])
Z=Vector((0,0,-1))
def smooth(pts):
    for _ in range(2):
        pts=[pts[0],*((a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1])) for a,b in zip(pts,pts[1:]) for f in (.25,.75)),pts[-1]]
    return pts
rail_path=list(sample(smooth(points(rail_route)),.35))
floor,n,index,dist=road.ray_cast(Vector((*rail_path[0],15)),Z,30)
if floor is None:raise RuntimeError('Station ramp has no approach support')
rail,rail_wall=station_overlook(ll,sc,floor.z,rail_path+[(67.9,23.45)])
terrain=bvh(['ground','bank'])
center=list(sample(smooth(east_path),.28))
levels=[]
for x,y in center:
    p,*_=terrain.ray_cast(Vector((x,y,15)),Z,30)
    if p is None:raise RuntimeError(f'Missing east forest terrain at {x:.3f},{y:.3f}')
    levels.append(max(.51,p.z+.17))
for i in range(len(center)-2,-1,-1):
    levels[i]=max(levels[i],levels[i+1]-math.dist(center[i],center[i+1])*.39)
for i in range(1,len(center)):
    levels[i]=max(levels[i],levels[i-1]-math.dist(center[i],center[i-1])*.39)
if abs(levels[0]-.51)>.001:raise RuntimeError('East forest grade must start at the level of its dock')
east_profile=[(*p,z) for p,z in zip(center,levels)]
forest=surface('East bank jungle path',east_profile+[(151.22,109.6,levels[-1])],1.35,ll['gravel'].data.materials[0],sc)
road=bvh(['ground','gravel','road','bank',ramp,aarav,shore,ghat,rail])
forest_floor=bvh([forest])
roads=[];probes=0
def support(tree,x,y,z=15,depth=30):
    global probes
    probes+=1
    p,no,_,_=tree.ray_cast(Vector((x,y,z)),Z,depth)
    if p is None or abs(no.z)<.3:
        raise RuntimeError(f'No usable floor ({a}, {b}) at {x:.4f}, {y:.4f}, ray {z:.4f}/{depth:.4f}')
    return (x,y,p.z)
for r in D['routes']:
    a,b=r['nodes'];mode=r['mode']
    if mode=='boat':
        # Level with both timber landings. The separate visual hull can bob.
        pts=[(x,y,.51) for x,y in sample(points(r),.44)]
        assert all(bank_distance(x,y)<=.03 for x,y,_ in pts)
    elif (a,b)==('ghat','dock'):
        ref=stair_nodes(a,b)
        candidates=[ref[0],*((.5*(x+t),.5*(y+u),max(h,v)) for (x,y,h),(t,u,v) in zip(ref,ref[1:])),ref[-1]]
        pts=[support(near,x,y,h+.58,1.2) for x,y,h in candidates]
    elif (a,b)==('landing','temple'):
        old=stair_nodes(a,b)[:26]
        route=[tuple(x) for x in manifest['new_route_path']]
        pts=[support(far,x,y,z+.41,1.15) for x,y,z in old[:-1]]
        for A,B in zip(route,route[1:]):
            n=max(1,math.ceil(math.hypot(B[0]-A[0],B[1]-A[1])/.32),math.ceil(abs(B[2]-A[2])/.17))
            for i in range(n):
                # An inside corner exposes only a short part of the final tread.
                # Witness it before the wider turning tread overlaps its nose.
                for phase in ((.20,.50) if i==n-1 else (.50,)):
                    u=(i+phase)/n;v=(i+1)/n
                    x=A[0]+(B[0]-A[0])*u;y=A[1]+(B[1]-A[1])*u;z=A[2]+(B[2]-A[2])*v
                    pts.append(support(far,x,y,z+.29,.95))
        x,y,z=route[-1]
        pts.append(support(far,x,y,z+.29,.95))
    elif r is east_route:
        pts=[support(forest_floor,x,y,z+.18,.40) for x,y,z in east_profile]
    else:
        pts=[support(road,x,y) for x,y in sample(smooth(points(r)),.38)]
    roads.append({'a':a,'b':b,'kind':'ferry' if mode=='boat' else 'walk','points':[[round(v,4) for v in p] for p in pts]})
# Disallow instant stance changes at branch points and ferry endpoints.
ends={}
for edge in roads:
    for node,p in ((edge['a'],edge['points'][0]),(edge['b'],edge['points'][-1])):
        q=ends.setdefault(node,p)
        if math.dist(p,q)>.004:raise RuntimeError(f'Junction offset {node}: {p} vs {q}')
assert all(0<len(edge['points']) for edge in roads)
# Check passage through the highway curb and alongside the old temple slab.
# This is a targeted clearance audit, not universal walking collision.
obstacles=bvh(['stone',ramp,switch])
clearance_probes=0
for a,b,step,span in [('highway','entry',.05,((47,185),(48.5,194))),
                        ('landing','temple',.10,((125.95,66.2),(126.50,69.55)))]:
    edge=next(r for r in roads if r['a']==a and r['b']==b)
    for L,R in zip(edge['points'],edge['points'][1:]):
        dx,dy,dz=(v-u for u,v in zip(L,R))
        t=math.hypot(dx,dy)
        if t==0:continue
        n=max(1,math.ceil(t/step))
        for i in range(n):
            x,y,z=(L[0]+dx*i/n,L[1]+dy*i/n,L[2]+dz*i/n)
            if not (span[0][0]<x<span[1][0] and span[0][1]<y<span[1][1]):continue
            for side in (-.19,0,.19):
                ox,oy=x-dy/t*side,y+dx/t*side
                p,*_=obstacles.ray_cast(Vector((ox,oy,z+1.80)),Z,1.54)
                if p is not None:
                    raise RuntimeError(f'Blocked walking clearance {a}→{b} at {ox:.3f},{oy:.3f},{z:.3f}; obstacle z={p.z:.3f}')
                clearance_probes+=1
graph={'routes':roads,'places':D['places'],'waterline':WATER,'bounds':D['bounds'],
       'river':[[y,*river(y)] for y in range(-23,234,2)],'support_probes':probes,'support_fallbacks':0,'targeted_clearance_probes':clearance_probes}
(out/'route.json').write_text(json.dumps(graph,separators=(',',':'))+'\n')
walls=['stone','wood','hero bark','shadow','brick','roof','cream','ivory','dark',
       'indigo','red','ochre','pink','turquoise','teal','terracotta','vermilion',
       'moss_roof','slate_roof','terracotta_roof','plaster_peel',
       'Grounded temple retaining wall','Chamfered temple embankment',rail_wall,
       *[o.name for o in sc.objects if o.name.startswith(('Shrine ','Broken rocks'))]]
feet=bvh(['ground','gravel','road','bank',ramp,aarav,shore,ghat,switch,'stone','wood',rail,forest])
walk=bake(roads,road,feet,bvh(walls),bank_distance,river,WATER)
(out/'walk.json').write_text(json.dumps(walk,separators=(',',':'))+'\n')
print('WALK GRID',walk['walkable'],'candidate cells')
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
if recipe:
    cast=[o.name for o in sc.objects if o.type=='MESH' and not o.hide_render and (
        o.name.startswith(('leaf','peepal','hero bark','Shrine ')) or
        o.name in ('wood','stone','roof','brick','cream','ochre','pink','indigo',
                   'turquoise','teal','terracotta','vermilion','moss_roof','slate_roof','terracotta_roof',
                   'Grounded temple retaining wall'))]
    occluders=bvh(cast)
    shadow_rays=[(light+Vector(offset)).normalized() for offset in recipe['shadow_ray_offsets']]
    def shade(p,normal):
        origin=p+normal*.045
        clear=sum(occluders.ray_cast(origin,ray,recipe['shadow_distance_m'])[0] is None for ray in shadow_rays)
        return [mix+(1-mix)*clear/len(shadow_rays) for mix in recipe['shadow_floor_rgb']]
    if recipe.get('surface_dressing'):
        from turnoff_details import dress
        verge_route=next(r['points'] for r in roads if r['a']=='entry' and r['b']=='rhea')
        pavement=bvh(['road'])
        dress(sc,terrain,pavement,bvh(['cream','ochre','pink','brick','ivory','turquoise','terracotta','teal','stone']),verge_route,recipe['surface_dressing'])
        # A small world-space occlusion texture resolves shadows between road vertices.
        x0,y0,x1,y1=44.,148.,64.,178.
        cols,rows=128,192
        values=bytearray()
        for j in range(rows):
            for i in range(cols):
                x=x0+(i+.5)*(x1-x0)/cols
                y=y0+(j+.5)*(y1-y0)/rows
                hit,*_=pavement.ray_cast((x,y,17),Z,22)
                clear=1. if hit is None else sum(occluders.ray_cast(hit+Vector((0,0,.045)),ray,47)[0] is None for ray in shadow_rays)/len(shadow_rays)
                values.append(round(clear*255))
        recipe['verge_occlusion']={'bounds':[x0,y0,x1,y1],'size':[cols,rows],'pixels':base64.b64encode(values).decode()}
    receive={'stone','ground','bank','gravel','road','cream','ochre','pink','brick',
             'turquoise','teal','terracotta','plaster_peel',
             'hero bark',ramp,aarav,shore,ghat,switch}
else:
    receive=set()
if recipe and recipe.get('south_ridges'):
    # 360-degree layered distant mountain horizon rings outside playable bounds.
    cx, cy = 72.0, 102.0
    for layer, (rad, base, peak, pigment) in enumerate([
        (178.0, 6.0, 20.0, (.26, .43, .46)),
        (258.0, 12.0, 34.0, (.34, .48, .62)),
        (348.0, 18.0, 52.0, (.46, .57, .74)),
    ]):
        mat = bpy.data.materials.new(f'Distant ridge pigment {layer}')
        mat.diffuse_color = (*pigment, 1)
        if mat.use_nodes and mat.node_tree:
            ps = mat.node_tree.nodes.get('Principled BSDF')
            if ps:
                ps.inputs['Base Color'].default_value = (*pigment, 1)
        verts = []
        segs = 96
        for i in range(segs):
            ang = i * math.tau / segs
            ca, sa = math.cos(ang), math.sin(ang)
            r = rad + 11.0 * math.sin(ang * 3.0 + layer * 1.1)
            crest = base + peak * (.58 + .22 * math.sin(ang * 5.0 + layer * 1.47) + .12 * math.sin(ang * 11.0) + .08 * math.sin(ang * 23.0 + layer))
            verts.extend((
                (cx + (r - 22.0) * ca, cy + (r - 22.0) * sa, -10.0),
                (cx + r * ca, cy + r * sa, crest),
                (cx + (r + 22.0) * ca, cy + (r + 22.0) * sa, -10.0),
            ))
        faces = []
        for i in range(segs):
            n = (i + 1) % segs
            a, b = i * 3, n * 3
            faces.extend(((a, a + 1, b + 1, b), (a + 1, a + 2, b + 2, b + 1)))
        mesh = bpy.data.meshes.new(mat.name)
        mesh.from_pydata(verts, [], faces)
        mesh.materials.append(mat)
        sc.collection.objects.link(bpy.data.objects.new(mat.name, mesh))
sun_rgb=recipe.get('sun_rgb',(1.,1.,1.)) if recipe else (1.,1.,1.)
for o in list(sc.objects):
    if o.type!='MESH' or o.hide_render or not o.visible_camera or o.name in ('rhea_body','Icosphere'):continue
    if any(m and m.use_nodes and any(n.type=='OUTPUT_MATERIAL' and n.inputs['Volume'].is_linked for n in m.node_tree.nodes) for m in o.data.materials):continue
    # Runtime budget: preserve soft rounded canopy silhouettes while staying light.
    ratio=.38 if o.name in [f'leaf{i}' for i in range(8)] else .62 if o.name=='wood' else 1
    if ratio<1:
        md=o.modifiers.new('Roam distant detail reduction','DECIMATE')
        md.ratio=ratio
    deps=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(deps);me=e.to_mesh()
    me.calc_loop_triangles()
    if not me.loop_triangles:e.to_mesh_clear();continue
    slots=[colour(m) for m in me.materials]
    tr=o.matrix_world
    positions=[tr@v.co for v in me.vertices]
    chunked=o.name=='wood' or o.name.startswith('leaf')
    by={}
    for f in me.loop_triangles:
        ids=f.vertices
        tile=tuple(math.floor(sum(positions[j][axis] for j in ids)/84) for axis in (0,1)) if chunked else ()
        by.setdefault((f.material_index,tile),[]).append(ids)
    for (ix,tile),tris in by.items():
        used={};xyz=array('f');indices=array('I');color=bytearray()
        c=slots[ix] if ix<len(slots) else (.34,.43,.36)
        nm=tr.to_3x3()
        for js in tris:
            for j in js:
                if j not in used:
                    v=me.vertices[j];p=positions[j];no=(nm@v.normal).normalized()
                    sun=.83+.22*max(0,no.dot(light))
                    g=math.sin(p.x*12.2+p.y*19.5+p.z*32.6)*.037
                    used[j]=len(xyz)//3
                    xyz.extend((p.x,p.y,p.z))
                    tint=shade(p,no) if o.name in receive and not (o.name=='road' and recipe.get('verge_occlusion') and 44<p.x<64 and 148<p.y<178) else (1.,1.,1.)
                    color.extend([round(max(0,min(1,f*sun*k*w+g))*255) for f,k,w in zip(c,tint,sun_rgb)]+[255])
                indices.append(used[j])
        def feed(src):
            i=len(B);B.extend(src);return i
        pn=feed(xyz.tobytes());cn=feed(color);ti=feed(indices.tobytes())
        flag=(1 if o.name=='water' else 2 if o.name.startswith('ripple') else
              3 if o.name in ('stone','gravel','Storybook curved ghat, physical tread mesh',
                             'Stone switchback to the other bank temple','Chamfered temple embankment',aarav,shore,rail,rail_wall,forest) else
              4 if o.name in ('wood','hero bark') else
              5 if o.name.startswith(('leaf','peepal')) else 0)
        lo=[min(xyz[k::3]) for k in range(3)]
        hi=[max(xyz[k::3]) for k in range(3)]
        objects.append(dict(name=o.name,p=pn,c=cn,i=ti,vc=len(used),ic=len(indices),flag=flag,bounds=[lo,hi]))
    e.to_mesh_clear()
if not objects:raise RuntimeError('Empty geometry')
(out/'mesh.bin').write_bytes(B)
summary={'objects':objects,'bytes':len(B),'look':recipe,'triangles':sum(o['ic']//3 for o in objects)}
summary['houses']=[
    dict(pose=[x,y,round(height(x,y),6)],width=w,depth=d,floors=f,angle=angle,wall=wall,front=front,profile=profile)
    for x,y,w,d,f,angle,wall,front,profile in HOUSE_PLAN
]
(out/'mesh.json').write_text(json.dumps(summary,separators=(',',':'))+'\n')
print('ROAM EXPORT',len(B),summary['triangles'],len(objects),'tread/path probes',probes,0)
