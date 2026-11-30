"""Build an original, deterministic Kesarganj grove. Blender 4.3+, no downloads."""
import bpy, math, random, sys, json
from mathutils import Vector
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from grove_layout import TREADS, PLINTH, SIDE_WALLS, WALL_WIDTH, WALL_DEPTH, fresh_contacts
OUT = Path(sys.argv[sys.argv.index('--') + 1]).resolve() if '--' in sys.argv else HERE / 'assets'
OUT.mkdir(parents=True, exist_ok=True)
R = random.Random(71)
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene

def mat(name, color, rough=.87, glow=0, metal=0):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    if glow:
        p.inputs['Emission Color'].default_value=(*color,1);p.inputs['Emission Strength'].default_value=glow
    return m

rock=[mat('Slate '+str(i),c) for i,c in enumerate([(.069,.10,.106),(.095,.12,.119),(.139,.155,.138),(.055,.079,.087),(.103,.13,.12)])]
wall=[mat('Lime '+str(i),c) for i,c in enumerate([(.42,.36,.24),(.35,.29,.18),(.27,.23,.15),(.19,.19,.14)])]
brick=[mat('Terracotta '+str(i),c) for i,c in enumerate([(.26,.082,.042),(.19,.056,.035),(.11,.042,.035),(.35,.118,.06)])]
lichen=[mat('Lichen '+str(i),c) for i,c in enumerate([(.107,.15,.102),(.09,.116,.077),(.135,.175,.09)])]
wood=[mat('Bark '+str(i),c) for i,c in enumerate([(.078,.049,.039),(.108,.065,.043),(.051,.045,.043),(.13,.078,.055),(.07,.07,.06)])]
leaf=[mat('Canopy '+str(i),c) for i,c in enumerate([(.026,.075,.063),(.037,.10,.077),(.054,.114,.074),(.016,.045,.045)])]
mud=mat('Wet clay',(.053,.063,.060),.57)
pathmat=[mat('Rain worn flagstone '+str(i),c,.64) for i,c in enumerate([(.15,.16,.142),(.111,.13,.125),(.085,.112,.119),(.159,.177,.16),(.11,.126,.09)])]
wet=mat('Rainwater',(.025,.049,.062),.23,.02,.25)
ink=mat('Lamp iron',(.037,.044,.045),.59,0,.30)
paper=mat('Lantern honey',(.96,.40,.104),.5,2.65)
flame=mat('Diya wick',(.97,.241,.039),.38,6.0)
thread=mat('Sindoor thread',(.43,.066,.038),.77)
warm=mat('Amber seams',(.41,.182,.075),.8)
shadow=mat('The Grove Witness',(.017,.035,.038))
silver=mat('Witness lining',(.16,.26,.24),.78)
screen=mat('Recorder standby',(.13,.50,.39),.47,1.5)

def assign(o,n,m):
    o.name=n;o.data.materials.append(m);return o
def box(n,c,size,m,bevel=.02):
    bpy.ops.mesh.primitive_cube_add(size=1,location=c);o=bpy.context.object;o.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        b=o.modifiers.new('Soft carved edges','BEVEL');b.width=bevel;b.segments=1
        no=o.modifiers.new('Weighted planes','WEIGHTED_NORMAL')
    return assign(o,n,m)
def ico(n,c,s,m,sub=1):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub,radius=1,location=c);o=bpy.context.object;o.scale=s
    o.rotation_euler.z=R.random()*math.tau;return assign(o,n,m)
def cyl(n,a,b,r1,r2,m,sides=7):
    a=Vector(a);b=Vector(b);d=b-a
    bpy.ops.mesh.primitive_cone_add(vertices=sides,radius1=r1,radius2=r2,depth=d.length,location=(a+b)/2)
    o=bpy.context.object;o.rotation_euler=d.to_track_quat('Z','Y').to_euler();return assign(o,n,m)
def ring(n,c,rad,t,m):
    bpy.ops.mesh.primitive_torus_add(major_segments=16,minor_segments=5,location=c,major_radius=rad,minor_radius=t)
    return assign(bpy.context.object,n,m)
def empty(n,c):
    o=bpy.data.objects.new(n,None);S.collection.objects.link(o);o.location=c;return o
def hang(obj,parent):
    bpy.context.view_layer.update()
    w=obj.matrix_world.copy();obj.parent=parent;obj.matrix_world=w
def path_x(y):
    return -.32+math.sin((y+4)*.32)*.60
def stone(n,x,y,z,rx,ry,rz,m):
    sides=R.choice([5,6,7]); phase=R.random()
    top=[(math.cos(a*math.tau/sides+phase)*rx*R.uniform(.88,1.05),math.sin(a*math.tau/sides+phase)*ry*R.uniform(.88,1.05)) for a in range(sides)]
    v=[(px*scale,py*scale,zz) for zz,scale in [(0,.92),(rz*.72,1),(rz,.90)] for px,py in top]
    faces=[tuple(reversed(range(sides))),tuple(range(2*sides,3*sides))]
    faces += [(j*sides+i,j*sides+(i+1)%sides,(j+1)*sides+(i+1)%sides,(j+1)*sides+i) for j in (0,1) for i in range(sides)]
    mesh=bpy.data.meshes.new(n);mesh.from_pydata(v,[],faces);mesh.update();o=bpy.data.objects.new(n,mesh);S.collection.objects.link(o);o.location=(x,y,z);return assign(o,n,m)

# Flat playable footpath through a shallow valley, with different silhouettes in each plane.
box('Collision ground', (0,5,-.24), (35,48,.48), mud,0)
for j in range(39):
    y=-7+j*.52;x=path_x(y)
    for k,u in enumerate([-.68,0,.63]):
        stone('Chiselled path',x+u+R.uniform(-.08,.08),y+R.uniform(-.12,.12),-.009,R.uniform(.29,.46),R.uniform(.21,.37),R.uniform(.031,.062),R.choice(pathmat))
for j in range(125):
    y=R.uniform(-8,24);side=R.choice([-1,1]);x=path_x(y)+side*R.uniform(1.90,12)
    z=-.09;rx=R.uniform(.22,1.55);ry=rx*R.uniform(.66,1.45)
    stone('Boulder',x,y,z,rx,ry,rx*R.uniform(.18,.65),R.choice(rock))
    if j%2==0: stone('Moss cap',x-.05,y+.08,z+rx*.37,rx*.61,ry*.54,rx*.13,R.choice(lichen))
for j in range(72):
    y=R.uniform(-7,22);x=path_x(y)+R.choice([-1,1])*R.uniform(1.0,4)
    for i in range(3):
        xi=x+R.uniform(-.15,.15);yi=y+R.uniform(-.13,.13)
        cyl('Monsoon grass',(xi,yi,.02),(xi+R.uniform(-.12,.12),yi+R.uniform(-.11,.11),R.uniform(.10,.44)),.018,.002,R.choice(leaf),3)
for j in range(33):
    y=R.uniform(-6,16);x=path_x(y)+R.uniform(-1,1)
    stone('Fallen leaf',x,y,.058,.064,.035,.008,R.choice([warm,thread,lichen[1]]))
for x,y,rx,ry in [(-.7,-2.9,.43,.78),(.28,3.8,.30,.52),(-.51,8.2,.36,.72)]:
    stone('Still rain pocket',x,y,.069,rx,ry,.006,wet)

COLLIDERS=[]
def collider(name,x,y,half_x,half_y):
    COLLIDERS.append(dict(name=name,x=x,z=-y,hx=half_x,hz=half_y))
def tree(x,y,h,r,featured=False):
    n=9 if featured else 6
    pts=[(x,y,0),(x+.16,y+.02,h*.24),(x-.09,y+.18,h*.54),(x+.29,y+.25,h*.79),(x+.56,y+.30,h)]
    for i in range(4):
        cyl('Peepal bark',pts[i],pts[i+1],r*(1-i*.20)*(1.35 if i==0 else 1),r*(1-(i+1)*.20),wood[(i+int(x*11))%len(wood)],n)
    for i in range(5 if featured else 3):
        a=i*math.tau/(5 if featured else 3)+x
        vx=math.sin(a);vy=math.cos(a)
        cyl('Root flare',(x+.82*r*vx,y+.82*r*vy,.44),(x+3.05*r*vx,y+3.05*r*vy,.035),r*.31,.028,wood[i%len(wood)],5)
    for i in range(3 if featured else 2):
        q=(x+.12,y+.22,h*(.57+i*.1)); a=x+y+i*2.08
        tip=(x+math.sin(a)*h*.28,y+math.cos(a)*h*.30,h*(.79+i*.07))
        cyl('Peepal branch',q,tip,r*.40,r*.07,wood[(i+2)%len(wood)],6)
        ico('Peepal canopy',tip,(h*.26,h*.23,h*.13),leaf[i%len(leaf)],2)
    for i in range(2):
        ico('Crown silhouette',(x+R.uniform(-1,1),y+R.uniform(-.8,.8),h+.4),(h*.23,h*.22,h*.12),R.choice(leaf),2)
    if abs(x)<5.5: collider('Peepal trunk',x,y,r*.91,r*.91)
    if featured:
        for j in range(11):
            a=j*math.tau/11
            z=R.uniform(.28,1.45)
            rr=r*1.18
            cyl('Carved bark rib',(x+math.cos(a)*rr,y+math.sin(a)*rr,.1),(x+.13+math.cos(a)*rr*.77,y+math.sin(a)*rr*.77,z+2),r*.07,r*.018,wood[j%len(wood)],4)
        for j in range(4):
            ring('Sacred red thread',(x+.12,y+.015,1.05+j*.047),r*.99,.011,thread)
for a in [(-2.28,-1.3,8.2,.48),(2.95,1.6,8.8,.62),(-2.65,4.9,9.1,.59),(-2.52,8.25,10.8,.67),(2.25,10.35,8.5,.49),(-4,12.25,11.7,.68),(3.8,14.3,10.8,.56)]:
    tree(*a,featured=True)
for j in range(24):
    y=R.uniform(1.5,31);x=R.choice([-1,1])*R.uniform(4.55,14.5)
    tree(x,y,R.uniform(6,12),R.uniform(.21,.56))

# A shrine with deliberate material/scale budget: hand laid stone, large carved planes,
# and color on the threshold only. Side walls extend the walkable layout, not just a facade.
for center,size in TREADS:
    box('Shrine approach tread',center,size,rock[2],.033)
box('Shrine plinth',*PLINTH,rock[1],.045)
for i in range(5):
    box('Shrine rear stone course',(.12,13.53,.72+i*.49),(4.09,.28,.49),wall[i%4],.024)
for sx in [-1,1]:
    for k in range(4):
        box('Shrine flanks',(.12+sx*1.9,12.51,.89+k*.51),(.34,1.82,.49),wall[(k+1)%4],.027)
    for x in [sx*1.51]:
        box('Column base',(.12+x,11.55,.65),(.55,.51,.25),rock[1],.041)
        cyl('Pillared porch',(.12+x,11.55,.72),(.12+x,11.55,2.96),.21,.155,wall[0],8)
        for z in [1.02,2.58,2.89]:
            box('Carved collar',(.12+x,11.55,z),(.42,.42,.11),wall[1],.025)
    collider('Shrine side wall',.12+sx*1.9,12.51,.20,.94)
    collider('Porch column',.12+sx*1.51,11.55,.25,.29)
collider('Back of temple',.12,13.53,2.09,.16)
box('Carved lintel',(.12,11.61,3.02),(4.0,.47,.40),wall[1],.035)
for j in range(15):
    ico('Lintel inset',(-1.63+j*.25,11.34,3.05),(.071,.032,.063),warm if j%2 else wall[2])
for j in range(9):
    z=3.19+j*.205;w=4.48-j*.42
    box('Temple stepped roof',(.12,12.41,z),(w,2.56-j*.215,.228),brick[j%4],.028)
    if j%2==0: box('Coping seam',(.12,12.4,z+.10),(w+.10,2.61-j*.215,.057),wall[2],.01)
cyl('Shikhara finial',(.12,12.41,4.92),(.12,12.41,5.43),.31,.035,warm,9)
ico('Finial brass knop',(.12,12.41,5.39),(.105,.105,.129),warm,2)

for i,(x,y) in enumerate(SIDE_WALLS):
    for k in range(2):
        box('Stone boundary',(x,y,.16+k*.27),(WALL_WIDTH,WALL_DEPTH,.28),rock[(i%7+k)%5],.035)
# The arch is the user-operated gate, physically represented in both runtimes.
for side in [-1,1]:
    x=side*1.40-.04
    for j in range(5):
        box('Gate pier',(x,5.90,.24+j*.40),(.39,.48,.42),rock[j%5],.040)
    box('Pier cap',(x,5.90,2.17),(.57,.61,.13),wall[1],.036)
    collider('Gate pier',x,5.9,.22,.25)
box('Gate beam',(-.04,5.92,2.28),(3.42,.44,.19),wood[2],.03)
gate=empty('GroveGate',(-1.22,5.90,0))
for z in [.36,1.36]:
    hang(box('Gate horizontal',(-.09,5.91,z),(2.25,.065,.084),ink,.013),gate)
for i in range(11):
    x=-1.15+i*.207
    hang(cyl('Gate picket',(x,5.90,.14),(x,5.9,1.67+.1*math.sin(i*math.pi/10)),.023,.013,ink,5),gate)
    if i%2==0:
        hang(ico('Spear tip',(x,5.9,1.68+.10*math.sin(i*math.pi/10)),(.038,.028,.062),ink),gate)
hang(ico('Gate grip',(.88,5.86,1.04),(.064,.028,.054),warm),gate)
for x,y,z in [(-1.45,5.63,1.85),(1.37,5.63,1.85),(-1.17,11.47,1.22),(1.36,11.47,1.22),(.13,12.50,.80)]:
    box('Lantern roof',(x,y,z+.27),(.25,.25,.09),ink,.042)
    box('Lantern base',(x,y,z-.04),(.21,.21,.08),ink,.018)
    box('Lantern paper',(x,y,z+.10),(.154,.145,.245),paper,.026)
    for i in [-1,1]:
        for j in [-1,1]:
            box('Lantern cage',(x+i*.081,y+j*.076,z+.10),(.014,.014,.254),ink,.003)
for x,y,z in [(-1.09,10.83,.30),(1.21,10.84,.3),(0.10,12.06,.64)]:
    ico('Terracotta diya',(x,y,z),(.13,.095,.041),brick[0],2)
    ico('Wick glow',(x,y-.027,z+.075),(.023,.019,.06),flame,2)
phone=box('Fallen recorder',(.24,8.01,.091),(.092,.165,.028),ink,.010);phone.rotation_euler.z=-.43
record=box('Recorder screen',(.24,8.01,.109),(.072,.141,.006),screen,.006);record.rotation_euler.z=-.43

# A stylized silhouette for timing. This is not Rhea or a new canon character.
W=empty('Witness',(.17,12.23,.62))
def marker(o):hang(o,W)
marker(ico('Witness hood',(.17,12.23,2.22),(.244,.209,.28),shadow,2))
marker(cyl('Witness garment',(.17,12.23,.74),(.17,12.23,2.03),.36,.215,shadow,8))
marker(cyl('Witness shoulder',(.17,12.23,1.89),(.17,12.23,2.08),.31,.12,shadow,8))
marker(box('Sliver of lining',(.23,11.99,1.72),(.038,.031,.46),silver,.006))

spec={'start':[.0,-2.9], 'bounds':[-3.1,3.1,-14.5,6.75], 'colliders':COLLIDERS,
      'gate':{'x':-1.22,'z':-5.90,'length':2.30,'angle':1.49},
      'shot':{'eye':[.04,-3.55,.68], 'end':[.02,-.20,1.02], 'target':[.04,11.72,1.61]}}
(OUT/'grove.json').write_text(json.dumps(fresh_contacts(spec),indent=2))
# Batch static geometry by 6m cells and material. Retain individual authored objects in Blender.
from collections import defaultdict
bpy.context.view_layer.update()
bpy.ops.object.select_all(action='DESELECT')
deps=bpy.context.evaluated_depsgraph_get()
parts=defaultdict(lambda:([],[],None))
for o in tuple(S.objects):
    if o.parent in (gate,W) or o in (gate,W):
        o.select_set(True)
        continue
    if o.type!='MESH': continue
    eo=o.evaluated_get(deps); mesh=eo.to_mesh()
    m=o.data.materials[0]; pos=o.matrix_world.translation
    key=(math.floor(pos.x/6),math.floor(pos.y/7),m.name)
    if parts[key][2] is None: parts[key]=([],[],m)
    verts,faces,_=parts[key]; off=len(verts)
    verts.extend(o.matrix_world@v.co for v in mesh.vertices)
    faces.extend(tuple(off+i for i in f.vertices) for f in mesh.polygons)
    eo.to_mesh_clear()
batches=[]
for (x,y,n),(verts,faces,m) in parts.items():
    mesh=bpy.data.meshes.new(n);mesh.from_pydata(verts,[],faces);mesh.update()
    obj=bpy.data.objects.new(f'Batch {x} {y} {n}',mesh);S.collection.objects.link(obj);mesh.materials.append(m);obj.select_set(True);batches.append(obj)
bpy.ops.export_scene.gltf(filepath=str(OUT/'grove.glb'),export_format='GLB',export_animations=False,
                         use_selection=True, export_apply=True,export_lights=False)
for obj in batches:bpy.data.objects.remove(obj,do_unlink=True)
print('Grove exported:',OUT/'grove.glb',len(COLLIDERS),'static colliders',flush=True)
# Offline look reference. Same GLB geometry and named gate/witness choreography as Roam.
def area(name,loc,target,power,color,size,alt=0):
    l=bpy.data.lights.new(name,'AREA');l.energy=power;l.color=color;l.size=size
    if alt:l.shape='RECTANGLE';l.size_y=alt
    o=bpy.data.objects.new(name,l);S.collection.objects.link(o);o.location=loc
    o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
def point(name,c,power,col,rad):
    l=bpy.data.lights.new(name,'POINT'); l.energy=power;l.color=col;l.shadow_soft_size=rad
    o=bpy.data.objects.new(name,l);S.collection.objects.link(o);o.location=c
S.world=bpy.data.worlds.new('Monsoon twilight');S.world.use_nodes=True
bg=S.world.node_tree.nodes.get('Background');bg.inputs[0].default_value=(.085,.24,.30,1);bg.inputs[1].default_value=.30
area('Moonlight through canopy',(-4.5,6,13),(0,5,0),3300,(.43,.68,1),5.7)
area('Notebook sky fill',(1.6,-5.0,6.3),(0,5,1.0),1700,(.56,.77,1),6.0)
area('Shrine blue rim',(0.2,14.5,6.5),(0,8,2),510,(.39,.76,1),2.6)
area('Shaped warm porch',(.08,11.10,3.02),(.2,9.10,1.0),265,(1,.54,.244),2.7,.8)
for x,y,z in [(-1.45,5.56,2),(1.37,5.56,2),(-1.17,11.38,1.35),(1.36,11.38,1.35),(.13,12.44,.95)]:
    point('Lantern practical',(x,y,z),25 if y<9 else 35,(1,.43,.143),.21)
for j in range(5):
    point('Falling glimmer', (R.uniform(-2.5,2.3),R.uniform(5,19),R.uniform(.4,3)),.46,(.51,1,.59),.035)
# Low layer behind the playable area; deliberately keep faces/edges clear near camera.
fogm=bpy.data.materials.new('Low grove mist');fogm.use_nodes=True
N=fogm.node_tree.nodes;L=fogm.node_tree.links;N.clear()
v=N.new('ShaderNodeVolumePrincipled');v.inputs['Density'].default_value=.010;v.inputs['Color'].default_value=(.34,.66,.72,1);v.inputs['Anisotropy'].default_value=.25
o=N.new('ShaderNodeOutputMaterial');L.new(v.outputs['Volume'],o.inputs['Volume'])
box('Distant mist volume',(0,23.0,4),(29,18.0,8),fogm,0)
camdata=bpy.data.cameras.new('Grove scout');cam=bpy.data.objects.new('Grove scout',camdata);S.collection.objects.link(cam);S.camera=cam;camdata.lens=26
S.render.fps=18; S.frame_start=1;S.frame_end=72
for f,p,t in [(1,(.15,-3.08,.87),(.05,11.55,1.67)),(32,(.07,-.65,.92),(.05,11.55,1.67)),(72,(.03,.86,1.02),(.03,11.35,1.68))]:
    cam.location=p;cam.rotation_euler=(Vector(t)-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.keyframe_insert('location',frame=f);cam.keyframe_insert('rotation_euler',frame=f)
for f,z in [(1,0.0),(20,0.0),(47,1.49),(72,1.49)]:
    gate.rotation_euler.z=z;gate.keyframe_insert('rotation_euler',frame=f)
for f,x,y in [(1,.17,12.23),(25,.17,12.23),(52,.17,11.95),(72,.17,11.18)]:
    W.location.x=x;W.location.y=y;W.keyframe_insert('location',frame=f)
S.render.engine='CYCLES';S.cycles.device='CPU';S.cycles.samples=52;S.cycles.use_denoising=False
S.cycles.max_bounces=5;S.cycles.volume_bounces=1
S.render.threads_mode='FIXED'; S.render.threads=12
S.render.resolution_x=720;S.render.resolution_y=960;S.render.resolution_percentage=100
S.render.image_settings.file_format='PNG';S.view_settings.view_transform='AgX'
S.view_settings.look='AgX - Medium High Contrast';S.view_settings.exposure=.41
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'grove-look.blend'))
if '--no-still' not in sys.argv:
    S.frame_set(55);S.render.filepath=str(OUT/'grove-reference.png');bpy.ops.render.render(write_still=True)
