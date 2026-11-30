"""An opt-in cinematic ghat shot, staged on the validated town and Rhea action."""
import bpy, math, random, sys
from pathlib import Path
from mathutils import Vector
from math import pi, sin, cos
from random import Random

out=Path(sys.argv[sys.argv.index('--')+1]).resolve()
out.mkdir(parents=True,exist_ok=True)
opts=sys.argv[sys.argv.index('--')+2:]
sc=bpy.context.scene
update=bpy.context.view_layer.update
arm=bpy.data.objects.get('rhea_3d')
if arm is None or not arm.animation_data:raise RuntimeError('Generate the original Rhea stair animation first.')
rng=Random(717)
sc.frame_set(26);update()
m=arm.matrix_world.translation.copy()
forward=Vector((8,-7,0)).normalized()
left=Vector((-forward.y,forward.x,0))
up=Vector((0,0,1))

def rgb(hexcol):
    def lin(x):
        a=int(x,16)/255
        return a/12.92 if a<.04045 else ((a+.055)/1.055)**2.4
    return tuple(lin(hexcol[i:i+2]) for i in (0,2,4))+(1,)

def solid(name,col,rough=.82):
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    s=mat.node_tree.nodes.get('Principled BSDF')
    s.inputs['Base Color'].default_value=rgb(col);s.inputs['Roughness'].default_value=rough
    mat.diffuse_color=rgb(col)
    return mat

def textured(obj,name,tones,scale=(1,1,1),rough=.65,bump=.04):
    mat=solid(name,tones[1],rough);t=mat.node_tree
    p=t.nodes.new('ShaderNodeNewGeometry');v=t.nodes.new('ShaderNodeVectorMath')
    v.operation='MULTIPLY';v.inputs[1].default_value=scale;t.links.new(p.outputs['Position'],v.inputs[0])
    n=t.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=1
    n.inputs['Detail'].default_value=2.4;n.inputs['Roughness'].default_value=.61
    t.links.new(v.outputs[0],n.inputs['Vector'])
    r=t.nodes.new('ShaderNodeValToRGB')
    for j,(at,c) in enumerate(zip((.19,.55,.86),tones)):
        e=r.color_ramp.elements[j] if j<2 else r.color_ramp.elements.new(at)
        e.position=at;e.color=rgb(c)
    t.links.new(n.outputs['Fac'],r.inputs['Fac'])
    bs=t.nodes.get('Principled BSDF');t.links.new(r.outputs['Color'],bs.inputs['Base Color'])
    if bump:
        bn=t.nodes.new('ShaderNodeBump');bn.inputs['Strength'].default_value=.38
        bn.inputs['Distance'].default_value=bump;t.links.new(n.outputs['Fac'],bn.inputs['Height'])
        t.links.new(bn.outputs['Normal'],bs.inputs['Normal'])
    if obj is not None:obj.data.materials[0]=mat
    return mat

# Cut the decorative bank renderer mesh away from the side of the stair run.
# This is opt-in shot staging only; the solid tread geometry and poses are untouched.
stair_start=Vector((67,59,0))
for key in ('ground','bank'):
    ob=bpy.data.objects[key]
    if ob.matrix_world.is_identity:
        for v in ob.data.vertices:
            rel=v.co-stair_start
            station=rel.dot(forward); lateral=abs(rel.dot(left))
            if -.5<=station<=10.75 and lateral<3.8:
                blend=min(1,max(0,(3.8-lateral)/.78))
                target=max(.40,1.43-.107*max(0,station))-.13
                v.co.z-=max(0,v.co.z-target)*blend
        ob.data.update()

# A restrained cool group for the banks. No shift in geometry or actor skin.
textured(bpy.data.objects['ground'],'Moss, warm soil under shadow',('344039','4c5c43','788361'),(1.9,2.6,2.3),.93,.055)
textured(bpy.data.objects['bank'],'Ink-dark river margin',('323d38','535c49','727258'),(3,4.1,1.6),.94,.075)
textured(bpy.data.objects['wood'],'Brushed dark bark and wood',('242f2a','404137','5f5543'),(3.45,3.45,.38),.91,.065)
for i in range(8):
    tone=(('263a34','425b49','69765b'),('2b3f3b','466052','75836b'),('2d3e30','4d644b','7a8765'))[i%3]
    textured(bpy.data.objects[f'leaf{i}'],f'Painted jungle leaf mass {i}',tone,(1.95,2.4,3.3),.91,.043)
for i,shade in enumerate(('c08966','b28578','a28f9e','9b5e55','c0a789')):
    bpy.data.objects[f'flower{i}'].data.materials[0]=solid(f'Muted wildflower {i}',shade)

# Broad horizontal brush-like ripples, not an overlay. A roughness highlight follows the sun.
water=bpy.data.objects['water']
w=solid('River / teal shadow and broad luminous ripple','3e6a64',.28)
water.data.materials[0]=w
t=w.node_tree; bs=t.nodes.get('Principled BSDF');bs.inputs['IOR'].default_value=1.333
p=t.nodes.new('ShaderNodeNewGeometry')
v=t.nodes.new('ShaderNodeVectorMath');v.operation='MULTIPLY';v.inputs[1].default_value=(.80,6.7,1)
t.links.new(p.outputs['Position'],v.inputs[0])
n=t.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=1.2;n.inputs['Detail'].default_value=2.2
t.links.new(v.outputs[0],n.inputs['Vector'])
r=t.nodes.new('ShaderNodeValToRGB')
for j,(x,c) in enumerate(((.2,'2a514f'),(.46,'507c73'),(.75,'82a192'))):
    e=r.color_ramp.elements[j] if j<2 else r.color_ramp.elements.new(x)
    e.position=x;e.color=rgb(c)
t.links.new(n.outputs['Fac'],r.inputs['Fac'])
def mm(op,a,b):
    q=t.nodes.new('ShaderNodeMath');q.operation=op
    for j,v in enumerate((a,b)):
        if hasattr(v,'node'):t.links.new(v,q.inputs[j])
        else:q.inputs[j].default_value=v
    return q.outputs[0]
sep=t.nodes.new('ShaderNodeSeparateXYZ');t.links.new(p.outputs['Position'],sep.inputs[0])
axis=mm('ADD',mm('MULTIPLY',sep.outputs['X'],.28),35.7)
dy=mm('SUBTRACT',sep.outputs['Y'],axis)
ripple=mm('MULTIPLY',mm('SUBTRACT',n.outputs['Fac'],.5),3.7)
dist=mm('ABSOLUTE',mm('ADD',dy,ripple),0)
pool=mm('MAXIMUM',0,mm('SUBTRACT',1,mm('DIVIDE',dist,10.5)))
pool=mm('MULTIPLY',pool,pool)
wash=t.nodes.new('ShaderNodeMixRGB')
wash.inputs[2].default_value=rgb('d5ad79')
t.links.new(pool,wash.inputs[0]);t.links.new(r.outputs['Color'],wash.inputs[1]);t.links.new(wash.outputs[0],bs.inputs['Base Color'])
t.links.new(wash.outputs[0],bs.inputs['Emission Color'])
t.links.new(mm('MULTIPLY',pool,.46),bs.inputs['Emission Strength'])
b=t.nodes.new('ShaderNodeBump');b.inputs['Strength'].default_value=.16;b.inputs['Distance'].default_value=.032
t.links.new(n.outputs['Fac'],b.inputs['Height']);t.links.new(b.outputs['Normal'],bs.inputs['Normal'])
bpy.data.objects['foam'].hide_render=True

# A low warm key arrives from the far bank. Keep the face fill quiet.
sun=bpy.data.objects.get('Warm morning')
sun.data.energy=2.7;sun.data.angle=.105;sun.data.color=(1,.66,.34)
d=Vector((-.91,.11,-.205))
sun.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
fill=bpy.data.objects.get('Soft river bounce on face')
if fill:
    fill.data.energy=115
    fill.data.color=(.68,.85,1)
world=sc.world.node_tree
for n in world.nodes:
    if n.type=='BACKGROUND':
        if n==world.nodes.get('Background'):
            n.inputs['Color'].default_value=(.42,.66,.70,1);n.inputs['Strength'].default_value=.40
        else:
            n.inputs['Color'].default_value=(.79,.78,.66,1);n.inputs['Strength'].default_value=.59

# Low river haze is positioned in-world and never occupies the actor's near foreground.
mist=bpy.data.objects.get('River mist • cinema scout')
mist.hide_render=False
mist.location=(115,70,2.2);mist.scale=(70,94,5.8)
mt=mist.data.materials[0].node_tree
vol=next(n for n in mt.nodes if n.type=='PRINCIPLED_VOLUME')
vol.inputs['Density'].default_value=.008
vol.inputs['Color'].default_value=(.91,.82,.66,1)
vol.inputs['Anisotropy'].default_value=.26

# Original leaf clusters: tapered branches and folded leaf blades, deliberately only close to camera.
verts={}; faces={}
def add(key,ps,fs):
    vs=verts.setdefault(key,[]);ff=faces.setdefault(key,[])
    a=len(vs);vs.extend(ps);ff.extend(tuple(a+j for j in f) for f in fs)

def rod(a,b,r,s):
    w=(b-a).normalized();u=w.cross(up).normalized()
    if u.length<.5:u=w.cross(left).normalized()
    k=w.cross(u);sides=9
    ps=[p+t*(u*cos(i*2*pi/sides)+k*sin(i*2*pi/sides)) for p,t in ((a,r),(b,s)) for i in range(sides)]
    add('bark',ps,[(i,(i+1)%sides,(i+1)%sides+sides,i+sides) for i in range(sides)])
def leaf(p,d,l,w,c):
    d=d.normalized();v=d.cross(up).normalized();v=v if v.length>.5 else left
    tip=p+d*l;middle=p+d*l*.46
    add(c,[p,middle+v*w,middle+up*w*.46,tip,middle-v*w],[(0,1,2),(1,3,2),(0,2,4),(2,3,4)])
# Camera behind Rhea and below foliage, gliding out of the tree's shadow.
origin=m+Vector((-4.8,-2.15,1.85))
aim=m+Vector((3.8,1.1,.82))
f=(aim-origin).normalized();scr=f.cross(up).normalized()
root=origin+f*1.45-scr*.95-up*1.80
a=root+up*1.45+scr*.08;b=a+up*.80+scr*.26;c=b+up*.64+scr*.28
for q,rr in zip(zip((root,a,b),(a,b,c)),((.38,.30),(.31,.19),(.19,.07))):rod(*q,*rr)
for j in range(11):
    p=a.lerp(c,(j+1)/13); ang=rng.uniform(-1.2,1.2)
    d=(scr*(.39+(.33 if j>5 else .0))+f*.35+up*(.35+ang*.20))
    tip=p+d*rng.uniform(.45,1.6);rod(p,tip,.03+rng.random()*.034,.006)
    for k in range(24):
        pos=p.lerp(tip,rng.uniform(.36,1))+Vector((rng.uniform(-.17,.17),rng.uniform(-.19,.19),rng.uniform(-.13,.13)))
        d=Vector((rng.uniform(-1,1),rng.uniform(-1,1),rng.uniform(-.49,.41)))
        leaf(pos,d,rng.uniform(.075,.235),rng.uniform(.018,.063),rng.choice(('fern1','fern2','fern3')))
mats={'bark':textured(None,'Near bark, crosswise brush',('182822','273b2c','464a35'),(6.2,6.2,1.1),.91,.075),
      'fern1':solid('Near leaf forest','22382c'),'fern2':solid('Near leaf deep green','314c37'),'fern3':solid('Near leaf verdigris','45604a')}
for key,vs in verts.items():
    mesh=bpy.data.meshes.new(f'Reveal {key}');mesh.from_pydata(vs,[],faces[key]);mesh.update()
    ob=bpy.data.objects.new(mesh.name,mesh);sc.collection.objects.link(ob);mesh.materials.append(mats[key])

camera=bpy.data.cameras.new('River reveal portrait')
cam=bpy.data.objects.new(camera.name,camera);sc.collection.objects.link(cam);sc.camera=cam
camera.lens=31;camera.clip_end=150
camera.dof.use_dof=True;camera.dof.focus_distance=7.2;camera.dof.aperture_fstop=4.0;camera.shift_y=.024
# Only camera varies; every original baked foot plant is unchanged.
for frame,offset in ((1,-.20),(31,.11),(56,.39)):
    cam.location=origin+scr*offset+f*(offset*.26)
    look=aim+scr*(.14*offset)+up*(.09*offset)
    cam.rotation_euler=(look-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.keyframe_insert('location',frame=frame);cam.keyframe_insert('rotation_euler',frame=frame)

sc.render.engine='CYCLES';sc.cycles.samples=8
sc.cycles.volume_bounces=0;sc.cycles.use_denoising=False;sc.cycles.max_bounces=4
sc.cycles.seed=37
sc.render.resolution_x=396;sc.render.resolution_y=704;sc.render.resolution_percentage=100
sc.render.threads_mode='FIXED';sc.render.threads=10
sc.frame_start=1;sc.frame_end=56
sc.render.fps=24
sc.render.image_settings.file_format='PNG'
sc.render.filepath=str(out/'frame-')
bpy.context.preferences.filepaths.save_version=0
sc.frame_set(27)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'river-reveal.blend'),compress=True)
if '--preview' in opts:
    for fr in (5,27,50):
        sc.frame_set(fr);sc.render.filepath=str(out/f'pose-{fr:02d}.png')
        bpy.ops.render.render(write_still=True)
