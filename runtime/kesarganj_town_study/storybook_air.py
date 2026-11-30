"""Opt-in A+ revision: no fog boxes, sculpted far bank, colour and light refinement."""
import bpy,sys,json,math,random
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from math import sin,cos,pi,sqrt
args=sys.argv[sys.argv.index('--')+1:]
out=Path(args[0]).resolve();out.mkdir(parents=True,exist_ok=True)
mode=args[1] if len(args)>1 else 'preview'
sc=bpy.context.scene
sys.path.insert(0,str(Path(__file__).resolve().parent))
from world import height
rng=random.Random(2190)
def rgb(h):
    def f(v):
        a=int(v,16)/255
        return a/12.92 if a<=.04045 else ((a+.055)/1.055)**2.4
    return (*[f(h[i:i+2]) for i in (0,2,4)],1.)
def source(name):return bpy.data.objects[name].data.materials[0]
def ngraph(t):
    def n(ty,name):
        o=t.nodes.new(ty);o.label=name;return o
    def setv(sock,v):
        if hasattr(v,'node'):t.links.new(v,sock)
        else:sock.default_value=v
    def m(op,a,b=0.):
        f=n('ShaderNodeMath',op);f.operation=op;setv(f.inputs[0],a);setv(f.inputs[1],b)
        return f.outputs[0]
    def v(op,a,b):
        f=n('ShaderNodeVectorMath',op);f.operation=op;setv(f.inputs[0],a);setv(f.inputs[1],b)
        return f.outputs['Value' if op=='DOT_PRODUCT' else 'Vector']
    def c(f,a,b,name):
        o=n('ShaderNodeMixRGB',name)
        for i,j in enumerate((f,a,b)):setv(o.inputs[i],j)
        return o.outputs[0]
    return n,setv,m,v,c

def ramp(m):
    return next(n for n in m.node_tree.nodes if n.type=='VALTORGB').color_ramp
def tint(m,colours):
    for e,h in zip(ramp(m).elements,colours):e.color=rgb(h)
def matmix(m,ratio):
    next(n for n in m.node_tree.nodes if n.type=='MIX_SHADER').inputs[0].default_value=ratio
def mesh(name,verts,faces,mat):
    d=bpy.data.meshes.new(name);d.from_pydata(verts,[],faces);d.update()
    ob=bpy.data.objects.new(name,d);sc.collection.objects.link(ob)
    ob.data.materials.append(mat);return ob

# These shapes, not local fog volumes, caused the sharp stone blocks in the last A+ render.
# Preserve threshold and stair tops. Replace the visible retaining block with a shaped,
# partly buried stone embankment: softened corners, anchored foot, planted sides.
old=bpy.data.objects['Grounded temple retaining wall']
old.hide_render=True
plinth=old.data.materials[0].copy();plinth.name='Weathered curved sandstone embankment'
tint(plinth,('575b47','756e52','a08a62'))
matmix(plinth,.44)
cx,cy=131.4,70.0
top=height(131,70)+.14
outline=[
    (127.12,66.60),(127.77,66.10),(135.17,66.10),(135.80,66.81),
    (135.80,73.28),(135.18,73.94),(128.03,73.94),(127.12,73.24)]
vertices=[];faces=[];N=len(outline)
for j in range(9):
    a=j/8
    for i,(x,y) in enumerate(outline):
        dx,dy=x-cx,y-cy
        # At ground the stone reads as a buried rock slope, not a hovering straight-sided cube.
        dx*=1+.20*(1-a)**2
        dy*=1+.24*(1-a)**2
        xx=cx+dx+.12*sin(i*2.22+j*.68)*(1-a);yy=cy+dy+.17*sin(i*1.63-j*.65)*(1-a)
        bottom=min(top-.26,height(xx,yy)-.58)
        vertices.append((xx,yy,bottom+(top-bottom)*a))
    if j:
        o=(j-1)*N
        for i in range(N):faces.append((o+i,o+(i+1)%N,o+N+(i+1)%N,o+N+i))
faces.append(tuple(range(8*N,9*N)))
retaining=mesh('Chamfered temple embankment',vertices,faces,plinth)

# Narrower hue range on the exposed hillside; airy, not bleached. Small ground plants
# soften the visible junctions without removing or hiding the stairs.
stair=bpy.data.objects['Stone switchback to the other bank temple']
bv=BVHTree.FromPolygons([stair.matrix_world@p.co for p in stair.data.vertices],[tuple(f.vertices) for f in stair.data.polygons])
accent=source('leaf1').copy();accent.name='Olive undergrowth by the retaining courses'
tint(accent,('52664f','6f7756','889067'));matmix(accent,.60)
vs=[];fs=[]
def frond(p,size,ang):
    F=Vector((cos(ang),sin(ang),.11))
    R=Vector((-F.y,F.x,0))
    for j in range(1,8):
        a=j/8
        u=p+F*size*a+Vector((0,0,size*sin(a*1.19)))
        l=size*(1-a)*.61
        for d in (-1,1):
            tip=u+F*l*.35+R*d*l+Vector((0,0,l*.13))
            mid=u.lerp(tip,.42)
            o=len(vs);vs.extend((u,mid-F*l*.19,tip,mid+F*l*.23))
            fs.append((o,o+1,o+2,o+3))
for i in range(94):
    x=rng.uniform(122.,133.5);y=rng.uniform(63.8,76.6)
    if abs(y-70)<4.7 and x>126.5:continue
    if bv.ray_cast(Vector((x,y,13)),(0,0,-1),14)[0] is not None:continue
    z=height(x,y)-.015
    if z<1.0:continue
    for a in range(rng.randrange(2,5)):frond(Vector((x,y,z)),rng.uniform(.18,.48),rng.random()*2*pi)
mesh('Ferns at the temple bank masonry edge',vs,fs,accent)

# Rounded landforms interrupt the remaining straight toe silhouettes on the
# retaining slope. Keep them out of the stone switchback and its threshold.
rock=plinth.copy();rock.name='Mossy broken stone around temple foundation'
tint(rock,('465946','596752','788068'))
rv=[];rf=[]
for b in range(34):
    x=rng.uniform(125.2,128.8)
    y=rng.uniform(63.5,75.6)
    if bv.ray_cast(Vector((x,y,12)),(0,0,-1),13)[0] is not None:continue
    h=height(x,y)
    if h<2.9 or abs(y-70)<2.0:continue
    ra=rng.uniform(.24,.54)
    xyz=Vector((x,y,h+.13))
    o=len(rv)
    for z1,r in ((-.46,.70),(.0,1),(.44,.66)):
        for j in range(7):
            a=j*2*pi/7+b*.50
            rr=ra*r*(.89+.17*sin(a*3+b))
            rv.append(xyz+Vector((cos(a)*rr,sin(a)*rr*.84,z1*ra)))
    rf.extend(tuple(o+c for c in f) for f in [(j,(j+1)%7,(j+1)%7+7,j+7) for j in range(7)]+[(j+7,(j+1)%7+7,(j+1)%7+14,j+14) for j in range(7)]+[tuple(range(14,21))])
mesh('Broken rocks along the far bank grade',rv,rf,rock)

# Shadow and colour separate the tactile near set from the distant forms.
for i,mat in enumerate(bpy.data.objects['Storybook curved ghat, physical tread mesh'].data.materials):
    tones=(
      ('344a3e','4b5d4e','677356'),('364c40','4e604f','6e795b'),
      ('30463d','465b4f','647157'),('394c3e','4c5f4e','6d7658'),
      ('253b34','374d40','536047'))[i]
    tint(mat,tones);matmix(mat,.28)
    for node in mat.node_tree.nodes:
        if node.type=='BUMP' and node.label.startswith('Subtle'):node.inputs['Strength'].default_value=.31
        if node.type=='BSDF_PRINCIPLED':
            node.inputs['Specular IOR Level'].default_value=.29
for name,colours in [('hero bark',('132b28','293e33','5b654a')),
                     ('bank',('2c4a41','547059','829575')),
                     ('ground',('304b41','506854','748465'))]:
    tint(source(name),colours)
for i in range(8):
    m=source('leaf'+str(i))
    for q in m.node_tree.nodes:
        if q.type=='TEX_NOISE':q.inputs['Scale'].default_value=.70;q.inputs['Detail'].default_value=1.10
for i,pal in enumerate((('234133','3b5841','5e6d4a'),('273e34','456047','657650'),
                        ('1e3c33','3a5543','5c714b'),('344c3c','4e6447','778053'),
                        ('26443a','3d5a47','6b7950'))):
    m=source(f'peepal{i}');tint(m,pal);matmix(m,.63)
water=source('water')
tint(water,('2b5655','548477','8ca085'))
next(n for n in water.node_tree.nodes if n.type=='MIX_RGB').inputs[2].default_value=rgb('dfbd79')

sun=bpy.data.objects['Warm morning']
sun.data.energy=2.13;sun.data.angle=.125;sun.data.color=(1,.78,.52)
sun.rotation_euler=Vector((-.76,-.25,-.59)).to_track_quat('-Z','Y').to_euler()
for name,power in [('Soft cool bounce off river',40),('Near bark warm raking shape',83),
                   ('Water bounce',112),('Warm edge on coat',190),('Far bank sunlit stone',1460)]:
    bpy.data.objects[name].data.energy=power
# Large overhead leaf cluster casts a broken, physically traced shade on the near steps.
# Individual leaf shapes sit high enough to remain out of the current photo.
v=[];f=[]
for i in range(116):
    x,y,z=72.4+rng.gauss(0,1.22),56.7+rng.gauss(0,1.10),4.45+rng.uniform(-.19,1.28)
    p=Vector((x,y,z))
    ang=rng.random()*2*pi
    a=Vector((cos(ang),sin(ang),rng.uniform(-.18,.18)))*rng.uniform(.11,.24)
    b=Vector((-sin(ang),cos(ang),rng.uniform(-.12,.25)))*rng.uniform(.06,.14)
    o=len(v);v.extend((p-a,p-a*.1+b,p+a,p+a*.1-b));f.append((o,o+1,o+2,o+3))
shade=mesh('Overhanging leaves for true dappled shade',v,f,source('peepal0'))
shade.visible_camera=False
shade.visible_glossy=False
shade.visible_diffuse=False
shade.visible_shadow=True

# One continuous distance-fog function for real surfaces. There is no bounding
# mesh, fog plane, matte card or flat post-process rectangle. Only camera rays
# see the scattering proxy; actual light/shadow transport retains all surfaces.
def apply_air(m,start,falloff,colour):
    t=m.node_tree;n,setv,f,v,c=ngraph(t)
    out=next(node for node in t.nodes if node.type=='OUTPUT_MATERIAL' and node.is_active_output)
    if not out.inputs['Surface'].is_linked or out.inputs['Volume'].is_linked:return False
    link=out.inputs['Surface'].links[0];existing=link.from_socket;t.links.remove(link)
    cam=n('ShaderNodeCameraData','True camera range')
    d=f('MAXIMUM',0,f('SUBTRACT',cam.outputs['View Distance'],start))
    d=f('MULTIPLY',d,falloff)
    pos=n('ShaderNodeNewGeometry','Possible fog thicker near the water')
    h=v('DOT_PRODUCT',pos.outputs['Position'],(0,0,1))
    altitude=f('ADD',.61,f('MULTIPLY',f('EXPONENT',f('MULTIPLY',f('MAXIMUM',0,h),-.066)),.39))
    thin=f('SUBTRACT',1,f('EXPONENT',f('MULTIPLY',f('MULTIPLY',d,altitude),-1)))
    path=n('ShaderNodeLightPath','Leave non-camera paths unchanged')
    fac=f('MULTIPLY',path.outputs['Is Camera Ray'],thin)
    em=n('ShaderNodeEmission','Distance fog colour');em.inputs[0].default_value=rgb(colour)
    merge=n('ShaderNodeMixShader','Analytic distance fog, no box')
    setv(merge.inputs[0],fac);setv(merge.inputs[1],existing);setv(merge.inputs[2],em.outputs[0])
    t.links.new(merge.outputs[0],out.inputs['Surface'])
    return True
# Independent saved alternatives. Moderate is intentionally named, not auto-approved.
profile={'light':(13.,.0058,'a6b4a0'),'moderate':(10.,.0086,'a4b2a0'),'deep':(9.,.0148,'a4b4a8')}
which=(args[2] if len(args)>2 else 'moderate')
start,k,hue=profile[which]
done=set();surfaces=[]
for o in sc.objects:
    if o.type!='MESH' or o.hide_render:continue
    for m in o.data.materials:
        if not m or not m.use_nodes or m in done:continue
        done.add(m)
        if apply_air(m,start,k,hue):surfaces.append(m.name)

sc.frame_set(25);bpy.context.view_layer.update()
cam=bpy.data.objects['01-under-the-peepal']
sc.camera=cam
sc.cycles.use_denoising=False
sc.cycles.samples=52 if mode=='final' else 9
sc.cycles.seed=618
sc.render.resolution_x=600 if mode=='final' else 400
sc.render.resolution_y=848 if mode=='final' else 566
sc.render.resolution_percentage=100
sc.render.threads_mode='FIXED';sc.render.threads=9
def render(name):
    sc.render.filepath=str(out/(name+'.png'))
    if mode!='skip':bpy.ops.render.render(write_still=True)
render('01-same-camera')
if mode in ('final','skip'):
    sc.camera=bpy.data.objects['Other bank • temple approach']
    sc.render.resolution_x=780;sc.render.resolution_y=528
    render('02-far-bank')
    sc.camera=cam;sc.render.resolution_x=600;sc.render.resolution_y=848
report={'profile':which,'fog_start_m':start,'extinction':k,'fog_tint':hue,'fog_surfaces':len(surfaces),
        'camera_world':list(cam.matrix_world.translation),'camera_angle':list(cam.rotation_euler),'lens':cam.data.lens,
        'camera_shift':cam.data.shift_y,'frame':sc.frame_current,'no_fog_volume':all(not o.visible_camera or o.hide_render or all(not m or not m.use_nodes or not any(n.type=='OUTPUT_MATERIAL' and n.inputs['Volume'].is_linked for n in m.node_tree.nodes) for m in o.data.materials) for o in sc.objects if o.type=='MESH')}
assert report['no_fog_volume']
(out/'air-checks.json').write_text(json.dumps(report,indent=2)+'\n')
if mode in ('final','skip'):
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'monsoon-air.blend'),compress=True)
