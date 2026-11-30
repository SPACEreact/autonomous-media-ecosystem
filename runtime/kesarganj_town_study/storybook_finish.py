"""Opt-in finish study for approved Monsoon Gouache A. Same camera + far-bank witness."""
import bpy, sys, runpy, json
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from math import sin,cos,pi
args=sys.argv[sys.argv.index('--')+1:]
out=Path(args[0]).resolve();out.mkdir(parents=True,exist_ok=True)
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root))
from world import D,points,sample,height,stair_nodes,bank_distance,WATER
stash=sys.argv
sys.argv=[str(root/'storybook_options.py'),'--','A',str(out),'--setup-only']
base=runpy.run_path(sys.argv[0])
sys.argv=stash
col=base['colour']
sc=bpy.context.scene

def graph(m):
    t=m.node_tree
    return t,t.nodes,t.links
def ops(t):
    def setv(s,value):
        if hasattr(value,'node'):t.links.new(value,s)
        else:s.default_value=value
    def n(kind,name):
        o=t.nodes.new(kind);o.label=name;return o
    def vf(op,v1,v2):
        o=n('ShaderNodeVectorMath',op);o.operation=op;setv(o.inputs[0],v1);setv(o.inputs[1],v2)
        return o.outputs['Value' if op=='DOT_PRODUCT' else 'Vector']
    def f(op,v1,v2=0.):
        o=n('ShaderNodeMath',op);o.operation=op;setv(o.inputs[0],v1);setv(o.inputs[1],v2);return o.outputs[0]
    def noise(v,scale,detail,roughness=.57):
        o=n('ShaderNodeTexNoise','Layered mineral or bark grain')
        setv(o.inputs['Vector'],v);o.inputs['Scale'].default_value=scale
        o.inputs['Detail'].default_value=detail;o.inputs['Roughness'].default_value=roughness
        return o.outputs['Fac']
    def mix(f,a,b,nm):
        o=n('ShaderNodeMixRGB',nm);setv(o.inputs[0],f);setv(o.inputs[1],a);setv(o.inputs[2],b)
        return o.outputs[0]
    return setv,n,vf,f,noise,mix

treads=bpy.data.objects['Storybook curved ghat, physical tread mesh']
def original(m):
    t,nd,l=graph(m)
    g=next(n for n in nd if n.type=='NEW_GEOMETRY')
    bs=next(n for n in nd if n.type=='BSDF_PRINCIPLED')
    em=next(n for n in nd if n.type=='EMISSION')
    mix=next(n for n in nd if n.type=='MIX_SHADER')
    ramp=next(n for n in nd if n.type=='VALTORGB')
    return t,g,bs,em,mix,ramp
for i,mat in enumerate(treads.data.materials):
    t,g,bs,em,mix,pal=original(mat)
    p=g.outputs['Position']
    setv,n,vf,f,noise,blend=ops(t)
    drift=noise(vf('MULTIPLY',p,(.73,2.2,9.2)),1.2,3.6)
    fine=noise(vf('MULTIPLY',p,(3.6,3.4,8.5)),10.2,2.7)
    direction=Vector((8,-7,0)).normalized()
    side=Vector((-direction.y,direction.x,0))
    xy=n('ShaderNodeCombineXYZ','Courses aligned with true stairs')
    setv(xy.inputs[0],vf('DOT_PRODUCT',p,tuple(side)))
    setv(xy.inputs[1],vf('DOT_PRODUCT',p,tuple(direction)))
    grit=n('ShaderNodeTexBrick','Staggered, quietly weathered flags')
    grit.inputs['Scale'].default_value=1
    grit.inputs['Brick Width'].default_value=.90
    grit.inputs['Row Height'].default_value=.60
    grit.inputs['Mortar Size'].default_value=.009
    grit.inputs['Mortar Smooth'].default_value=.018
    grit.inputs['Color1'].default_value=col('697b66')
    grit.inputs['Color2'].default_value=col('455c55')
    grit.inputs['Mortar'].default_value=col('263f39')
    setv(grit.inputs['Vector'],xy.outputs[0])
    flags=blend(.27,pal.outputs[0],grit.outputs['Color'],'Broken olive and warm green sandstone')
    moss=f('MAXIMUM',0,f('MULTIPLY',f('SUBTRACT',drift,.57),2.4))
    tint=blend(moss,flags,col('798966'),'Sparse lichen where the stone holds water')
    damp=f('MAXIMUM',0,f('MINIMUM',.74,f('SUBTRACT',1.18,vf('DOT_PRODUCT',p,(0,0,.68)))))
    basecol=blend(f('MULTIPLY',damp,.21),tint,col('223b37'),'Water darkens lower steps')
    setv(bs.inputs['Base Color'],basecol);setv(em.inputs['Color'],basecol)
    setv(bs.inputs['Roughness'],f('SUBTRACT',.75,f('MULTIPLY',damp,.38)))
    mix.inputs[0].default_value=.37
    bump=n('ShaderNodeBump','Subtle real-smoothed micro relief; not displacement')
    bump.inputs['Strength'].default_value=.37;bump.inputs['Distance'].default_value=.032
    relief=f('ADD',f('MULTIPLY',fine,.48),f('MULTIPLY',drift,.52))
    setv(bump.inputs['Height'],relief)
    seam=n('ShaderNodeBump','Light on eroded joint edges')
    seam.inputs['Strength'].default_value=.27;seam.inputs['Distance'].default_value=.042
    setv(seam.inputs['Height'],f('SUBTRACT',1,grit.outputs['Fac']))
    setv(seam.inputs['Normal'],bump.outputs['Normal'])
    setv(bs.inputs['Normal'],seam.outputs[0])

# Darker, varied relief in real bark and roots; texture direction runs along the trunk.
m=bpy.data.objects['hero bark'].data.materials[0]
t,g,bs,em,mix,pal=original(m)
setv,n,vf,f,noise,blend=ops(t)
p=g.outputs['Position']
v=vf('MULTIPLY',p,(12.2,12.2,.75))
streak=noise(v,1.2,3.7,.68)
coarse=noise(vf('MULTIPLY',p,(3.7,3.7,.54)),1.1,3)
stria=f('POWER',streak,2.5)
basecol=blend(f('MULTIPLY',stria,.66),pal.outputs[0],col('77634c'),'Warm bark lit between dark grooves')
basecol=blend(f('MULTIPLY',f('MAXIMUM',0,f('SUBTRACT',coarse,.57)),.64),basecol,col('3d5540'),'Traces of moss')
setv(bs.inputs['Base Color'],basecol);setv(em.inputs['Color'],basecol)
setv(bs.inputs['Roughness'],f('ADD',.54,f('MULTIPLY',streak,.28)))
mix.inputs[0].default_value=.40
b=n('ShaderNodeBump','Vertical bark grooves')
b.inputs['Strength'].default_value=.53;b.inputs['Distance'].default_value=.085
setv(b.inputs['Height'],stria);setv(bs.inputs['Normal'],b.outputs['Normal'])
# Forest gets depth-aware, desaturated haze in real world-space; never screen-space alpha.
def depth_tint(m,near,far,hue,strength):
    t,g,bs,em,mix,pal=original(m)
    setv,n,vf,f,noise,blend=ops(t)
    X=vf('DOT_PRODUCT',g.outputs['Position'],(1,0,0))
    k=f('MULTIPLY',strength,f('MINIMUM',1,f('MAXIMUM',0,f('DIVIDE',f('SUBTRACT',X,near),far-near))))
    tint=blend(k,pal.outputs[0],col(hue),'Layered air over the actual bank')
    setv(bs.inputs['Base Color'],tint);setv(em.inputs['Color'],tint)
for i in range(8):
    m=bpy.data.objects[f'leaf{i}'].data.materials[0]
    depth_tint(m,112,176,'94aa99',.52)
    next(n for n in m.node_tree.nodes if n.type=='MIX_SHADER').inputs[0].default_value=.73
for k,lim in [('ground',(116,178,'7c9481',.52)),('bank',(116,169,'9cad96',.49)),('wood',(104,184,'6e8680',.47))]:
    depth_tint(bpy.data.objects[k].data.materials[0],*lim)
for k in range(3):
    depth_tint(bpy.data.objects[f'Misted depth ridge {k}'].data.materials[0],145,238,'b4c1aa',.73)
# Gold rests in the river, with only one warm highlight family. Keep the original mask.
m=bpy.data.objects['water'].data.materials[0]
base['palette'](m,('285758','4b7b73','86a08a'))
next(n for n in m.node_tree.nodes if n.type=='MIX_RGB').inputs[2].default_value=col('e4c680')
# Cut the boxy foreground overlap from cosmetic ground only; the 3D walk/stair meshes stay as authored.
for name in ('ground','bank','gravel'):
    ob=bpy.data.objects[name]
    u=Vector((8,-7,0)).normalized(); v=Vector((-u.y,u.x,0)); pivot=Vector((67,59,0))
    for p in ob.data.vertices:
        d=p.co-pivot; q=d.dot(u); w=d.dot(v)
        if -4.1<q<0 and -6.3<w<4.3:
            p.co.z=min(p.co.z,1.52+(-q)*.08-.17)
    ob.data.update()

# Remove the redundant gravel cap where projected over the actual stone. In an
# earlier camera render it showed up as a large triangle with no material story.
gravel=bpy.data.objects['gravel']
p0=Vector((67,59,0)); du=Vector((8,-7,0)).normalized(); dv=Vector((-du.y,du.x,0))
def remove_overlap(face):
    d=face.center-p0
    return -2.4<d.dot(du)<4.2 and abs(d.dot(dv))<3.7
src=gravel.data
keep=[tuple(f.vertices) for f in src.polygons if not remove_overlap(f)]
gmesh=bpy.data.meshes.new('Gravel approach with stone transition');gmesh.from_pydata([tuple(v.co) for v in src.vertices],[],keep);gmesh.update()
for m in src.materials:gmesh.materials.append(m)
gravel.data=gmesh

# Directional modelling plus a cool wet-stone bounce, without washing out the scene.
sun=bpy.data.objects['Warm morning']
sun.data.energy=2.05;sun.data.angle=.17;sun.data.color=(1,.79,.56)
sun.rotation_euler=Vector((-.68,.47,-.47)).to_track_quat('-Z','Y').to_euler()
def area(name,at,target,power,size,rgb):
    l=bpy.data.lights.new(name,'AREA');l.energy=power;l.size=size;l.color=rgb
    o=bpy.data.objects.new(name,l);sc.collection.objects.link(o);o.location=at
    o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
    return o
area('Soft cool bounce off river',(73.8,54.4,3.75),(68.1,56.6,1.35),81,5,(.60,.82,1))
area('Near bark warm raking shape',(67,51.5,4.35),(64.9,54.5,2.4),115,3.8,(1,.71,.50))
area('Far bank sunlit stone',(125.5,61.7,14.6),(130.8,70,8.5),2050,8,(1,.82,.53))

# Distant landforms are actual meshes, deeper than those behind the shrine in the baseline.
def ridge(name,start,colours,k):
    m=bpy.data.materials.new(name);m.use_nodes=True
    if hasattr(m.cycles,'emission_sampling'):m.cycles.emission_sampling='NONE'
    t=m.node_tree; e=t.nodes.new('ShaderNodeEmission')
    t.links.new(e.outputs[0],t.nodes.get('Material Output').inputs[0])
    geo=t.nodes.new('ShaderNodeNewGeometry');setv,n,vf,f,noise,blend=ops(t)
    palette=blend(noise(vf('MULTIPLY',geo.outputs['Position'],(.12,.14,.14)),1.05,1),col(colours[0]),col(colours[1]),'Soft distant variation')
    setv(e.inputs[0],palette)
    vs=[];fs=[]
    for i in range(120):
        y=-138+i*6
        h=34+k*8+(7+k)*sin(y*.025+k)+5.5*cos(y*.057+.68*k)+2.4*sin(y*.103)
        vs.extend([(start-6,y,-5),(start+9,y,h*.46),(start+28,y,h),(start+57,y,-6)])
        if i:
            j=(i-1)*4;fs.extend((j+h,j+h+1,j+h+5,j+h+4) for h in range(3))
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(vs,[],fs);mesh.update()
    o=bpy.data.objects.new(name,mesh);sc.collection.objects.link(o);mesh.materials.append(m)
for i,(start,tones) in enumerate(((221,('8ea99d','a4b4a1')),(285,('9fb5ae','b3c3b2')),(350,('b7c8bf','ccd0b9')))):
    ridge('Distant walkable terrain study ridge '+str(i),start,tones,i)

# The arrival camera exposed a floating plinth. Ground it and build a stair turn
# that reaches the raised doorway without walking through the foundation.
from math import ceil, hypot, atan2
from world import distance
walk=stair_nodes('landing','temple')
base_z=height(131,70)
stone=bpy.data.objects['stone']
verts=[tuple(v.co) for v in stone.data.vertices]
old_run=[(x,y) for x,y,_ in walk[25:]]
oldm=stone.data
faces=[]
for poly in oldm.polygons:
    c=poly.center
    abandoned_path=(122.31<c.x<130.92 and 66.7<c.y<71.8 and
                    min(distance(tuple(c)[:2],a,b) for a,b in zip(old_run,old_run[1:]))<1.65)
    leftover_plinth=(125.3<c.x<136.7 and abs(c.y-70)<=4.8 and base_z-.98<c.z<base_z+1.2)
    if not (abandoned_path or leftover_plinth):faces.append(tuple(poly.vertices))
m=bpy.data.meshes.new('Kept stone outside the replaced upper stairs');m.from_pydata(verts,[],faces);m.update()
for mat0 in oldm.materials:m.materials.append(mat0)
stone.data=m

def poly_mesh(name,verts,faces,m):
    me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update()
    ob=bpy.data.objects.new(name,me);sc.collection.objects.link(ob);me.materials.append(m)
    return ob

dais=[bpy.data.objects.get(f'Shrine plinth course {i}') for i in (0,1)]
for ob in dais:
    for vt in ob.data.vertices:vt.co.x=max(vt.co.x,127.12)
    ob.data.update()
grade=6.61+1.07 # height of access landing; central original paving is higher only behind it
outline=[(127.12,66.05),(135.8,66.05),(135.8,73.95),(127.12,73.95)]
foundation=[(x,y,min(height(x,y)-.65,grade-.34)) for x,y in outline]+[(x,y,base_z+.14) for x,y in outline]
wallmat=stone.data.materials[0].copy();wallmat.name='Temple retaining sandstone'
t,g,bs,em,mix,pal=original(wallmat)
mix.inputs[0].default_value=.55
for e,c in zip(pal.color_ramp.elements,('525642','6b644d','93835e')):e.color=col(c)
# Weathering and horizontal coursing continue around the visible retaining wall.
setv,n,vf,f,noise,blend=ops(t)
p=g.outputs['Position']
c=vf('DOT_PRODUCT',p,(0,0,1))
joint=f('LESS_THAN',f('FRACT',f('MULTIPLY',f('ADD',c,f('MULTIPLY',noise(p,.65,2),.035)),2.5)),.063)
wear=blend(f('MULTIPLY',joint,.40),pal.outputs[0],col('4f5140'),'Weathered retaining courses')
setv(bs.inputs['Base Color'],wear);setv(em.inputs['Color'],wear)
b=n('ShaderNodeBump','Shallow retaining masonry')
b.inputs['Strength'].default_value=.27;b.inputs['Distance'].default_value=.04
setv(b.inputs['Height'],f('SUBTRACT',1,joint));setv(bs.inputs['Normal'],b.outputs[0])
poly_mesh('Grounded temple retaining wall',foundation,[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)],wallmat)

route=[Vector(walk[25]),Vector((123.20,68.42,2.85)),Vector((123.68,65.10,3.94)),
       Vector((125.92,64.95,4.81)),Vector((126.40,69.90,7.38)),
       Vector((127.55,70.0,7.76))]
pavers=stone.data.materials[0].copy();pavers.name='Temple approach sandstone'
t,g,bs,em,mix,pal=original(pavers)
mix.inputs[0].default_value=.47
for e,c in zip(pal.color_ramp.elements,('666952','8b8062','9e916e')):e.color=col(c)
setv,n,vf,f,noise,blend=ops(t)
p=g.outputs['Position']
h=vf('DOT_PRODUCT',p,(0,0,1))
arg=f('ADD',h,f('MULTIPLY',noise(p,.55,2),.016))
joint=f('LESS_THAN',f('FRACT',f('MULTIPLY',arg,4.3)),.10)
edge=blend(f('MULTIPLY',joint,.52),pal.outputs[0],col('4c594a'),'Wet joints at stair and retaining edges')
edge=blend(f('MAXIMUM',0,f('MULTIPLY',f('SUBTRACT',noise(p,1.7,3),.56),.87)),edge,col('94916a'),'Soft moss on the approach')
setv(bs.inputs['Base Color'],edge);setv(em.inputs['Color'],edge)
b=n('ShaderNodeBump','Grooves read under raking light')
b.inputs['Strength'].default_value=.39;b.inputs['Distance'].default_value=.045
setv(b.inputs['Height'],f('ADD',f('MULTIPLY',noise(vf('MULTIPLY',p,(5,6,8)),2.8,2),.31),f('SUBTRACT',1,joint)))
setv(bs.inputs['Normal'],b.outputs[0])
# Real tread centers and riser heights, kept separately for ray QA.
stair_faces=[];stair_verts=[];probes=[]
sides=[Vector((-(q.y-p.y),q.x-p.x,0)).normalized() for p,q in zip(route,route[1:])]
def miter(i):
    if i==0:return sides[0]*.72
    if i==len(sides):return sides[-1]*.72
    n=(sides[i-1]+sides[i]).normalized()
    return n*.72/max(.56,n.dot(sides[i]))
for ii,(p,q) in enumerate(zip(route,route[1:])):
    dh=q.z-p.z; length=hypot(q.x-p.x,q.y-p.y)
    n=max(1,ceil(length/.32),ceil(abs(dh)/.17))
    tangent=Vector((q.x-p.x,q.y-p.y,0)).normalized()
    side=sides[ii]*.72
    for i in range(n):
        a=p.lerp(q,i/n);b=p.lerp(q,(i+1)/n)
        h=max(a.z,b.z);a.z=b.z=h
        # Beam width at hard turns is shared with the next section. A narrow nose overhang is intentional.
        if i>0:a-=tangent*.008
        if i<n-1:b+=tangent*.008
        a_side=miter(ii) if i==0 else side
        b_side=miter(ii+1) if i==n-1 else side
        pts=[a-a_side,b-b_side,b+b_side,a+a_side]
        floor=min(min(height(v.x,v.y)-.25 for v in pts),h-.27)
        bottom=[Vector((p.x,p.y,floor)) for p in pts]
        j=len(stair_verts);stair_verts+=bottom+pts
        stair_faces+=[tuple(j+k for k in f) for f in ((4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7))]
        probes.append(((a+b)*.5,h))
newstairs=poly_mesh('Stone switchback to the other bank temple',stair_verts,stair_faces,pavers)
# Adjust the decorative hillside where it used to cut through the newly modelled exposed stair.
for ob in (bpy.data.objects['ground'],bpy.data.objects['bank']):
    for vt in ob.data.vertices:
        x,y=vt.co.x,vt.co.y
        if not (121.6<x<127.75 and 63.6<y<70.9):continue
        cs=[]
        for p,q in zip(route,route[1:]):
            dx=q.x-p.x;dy=q.y-p.y
            f=max(0,min(1,((x-p.x)*dx+(y-p.y)*dy)/(dx*dx+dy*dy)))
            z1=p.z+(q.z-p.z)*f
            dist=hypot(x-(p.x+f*dx),y-(p.y+f*dy))
            if dist<1.35:cs.append((dist,z1))
        if cs:
            dist,h=min(cs)
            blend=min(1,max(0,(1.35-dist)/.44))
            vt.co.z-=max(0,vt.co.z-(h-.28))*blend
    ob.data.update()
test=BVHTree.FromPolygons(stair_verts,stair_faces)
hits=[]
for p,h in probes:
    visible=test.ray_cast(Vector((p.x,p.y,10)),Vector((0,0,-1)),10)[0]
    if visible is None:raise RuntimeError('Missing far staircase support')
    hits.append(abs(visible.z-h))
    if hits[-1]>.002: print('Stair junction',tuple(p),h,visible.z)
assert max(hits)<.175, max(hits)

# Verify the actual water corridor and stone route coordinates before selecting an arrival view.
route1=next(r for r in D['routes'] if r['nodes']==['dock','landing'])
p=list(sample(points(route1),.25))
assert all(bank_distance(x,y)<=0 for x,y in p)
land=stair_nodes('landing','temple')
assert max(abs(a[2]-b[2]) for a,b in zip(land,land[1:]))<.18
report={'boat_route_samples':len(p),'boat_distance_m':sum((Vector(a)-Vector(b)).length for a,b in zip(p,p[1:])),
        'landing_to_original_temple_layout_samples':len(land),
        'new_switchback_mesh_probes':len(probes),'new_switchback_top_delta_m':max(hits),
        'new_route_path':[[float(n) for n in p] for p in route],
        'framing':{k:base['outp'][k] for k in ('camera_world','camera_angle','lens','frame','camera_shift')}}
(out/'finish-checks.json').write_text(json.dumps(report,indent=2)+'\n')
cam=bpy.data.objects['01-under-the-peepal'];cam.data.clip_end=500;sc.camera=cam
sc.cycles.samples=40 if '--final' in args else 9
sc.cycles.seed=618
sc.render.threads_mode='FIXED';sc.render.threads=9
sc.render.resolution_x=600 if '--final' in args else 410
sc.render.resolution_y=848 if '--final' in args else 580
sc.render.resolution_percentage=100
def render(name):
    sc.render.filepath=str(out/f'{name}.png')
    if '--skip' not in args:bpy.ops.render.render(write_still=True)
render('01-finish-same-camera')

# Far-bank witness camera is physically at the stone approach, not a reverse image crop.
cam_data=bpy.data.cameras.new('Other bank • temple approach')
away=bpy.data.objects.new(cam_data.name,cam_data);sc.collection.objects.link(away)
ref=land[6]
away.location=(ref[0]-.19,ref[1]-.36,ref[2]+1.70)
away.rotation_euler=(Vector((128.8,68.9,8.7))-away.location).to_track_quat('-Z','Y').to_euler()
cam_data.lens=21;cam_data.clip_end=500;sc.camera=away
sc.render.resolution_x=770 if '--final' in args else 510
sc.render.resolution_y=520 if '--final' in args else 345
render('02-across-the-river')
sc.camera=cam
sc.render.resolution_x=600;sc.render.resolution_y=848
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'monsoon-finish.blend'),compress=True)
