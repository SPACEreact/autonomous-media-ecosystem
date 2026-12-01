"""Keyframe a contact-driven Rhea stair-descent study on the real ghat mesh."""
import argparse, json, sys
from math import atan2, cos, sin, pi, sqrt
from pathlib import Path
import bpy
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0,str(Path(__file__).resolve().parent))
from world import stair_nodes
ap=argparse.ArgumentParser(description=__doc__)
ap.add_argument('rhea',type=Path)
ap.add_argument('output',type=Path)
ap.add_argument('--preview',action='store_true')
ap.add_argument('--render',action='store_true')
ap.add_argument('--side',action='store_true')
args=ap.parse_args(sys.argv[sys.argv.index('--')+1:])
args.output.mkdir(parents=True,exist_ok=True)
bpy.context.preferences.filepaths.save_version=0

old=set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=str(args.rhea.resolve()))
added=[o for o in bpy.data.objects if o not in old]
arm,=[o for o in added if o.type=='ARMATURE']
arm.name='rhea_3d'
body,=[o for o in added if o.type=='MESH' and any(m.type=='ARMATURE' and m.object==arm for m in o.modifiers)]
for o in added:
    if o.type=='MESH' and o!=body:o.hide_render=True
if arm.parent: raise RuntimeError('Expected the source rig at scene root')
arm.rotation_mode="XYZ"
pb=arm.pose.bones
sc=bpy.context.scene
update=bpy.context.view_layer.update
rig_pos={b.name:b.head_local.copy() for b in arm.data.bones}
sg=bpy.data.objects.get('ghat_treads')
if sg is None:raise RuntimeError("Build the opt-in ghat blend first with --stone-study --no-render --save-blend.")
bvh=BVHTree.FromPolygons([sg.matrix_world@v.co for v in sg.data.vertices],[list(p.vertices) for p in sg.data.polygons])
nodes=stair_nodes('ghat','dock')
p0,p1=(Vector(x[:2]) for x in (nodes[0],nodes[-1]))
direct=(p1-p0).normalized()
lateral=Vector((-direct.y,direct.x))
delta=(p1-p0).length/(len(nodes)-1)
heading=atan2(direct.y,direct.x)+pi/2

def tread(q, across=0):
    v=p0+direct*q+lateral*across
    hit,n,_,_=bvh.ray_cast(Vector((v.x,v.y,3)),Vector((0,0,-1)),3)
    if hit is None or n.z<.9:raise RuntimeError(f'No stair support: {tuple(v)}')
    return hit

# Calibrate the outsole from the original rigged mesh in rest pose near either ankle.
rest=[body.matrix_world@v.co for v in body.data.vertices]
sole={}
outsole={}
for side in ('L','R'):
    x=rig_pos['foot.'+side].x
    candidates=[(i,p.z) for i,p in enumerate(rest) if abs(p.x-x)<.073 and -.25<p.y<.015 and p.z<.075]
    if not candidates:raise RuntimeError(f'Missing outsole sample {side}')
    z=min(v for i,v in candidates)
    outsole[side]=[i for i,v in candidates if v<z+.009]
    sole[side]=rig_pos['foot.'+side].z-z+.001

def sm(t):return t*t*(3-2*t)
def aim(a,b,point):
    bone=pb[a]
    q=(pb[b].head-bone.head).rotation_difference(point-bone.head)
    rot=q.to_matrix()@bone.matrix.to_3x3()
    m=rot.to_4x4();m.translation=bone.head
    bone.matrix=m
    update()

def tilt(name, axis, angle):
    p=pb[name]; basis=p.bone.matrix_local.to_3x3().inverted()@Vector(axis)
    p.rotation_quaternion=Quaternion(basis,angle)

def leg(side,target,pitch):
    t='upperleg01.'+side;k='lowerleg01.'+side;f='foot.'+side
    hip=pb[t].head.copy(); off=target-hip
    top=(rig_pos[k]-rig_pos[t]).length
    low=(rig_pos[f]-rig_pos[k]).length
    if not abs(top-low)<off.length < top+low-.0005:
        raise RuntimeError(f'Frame {sc.frame_current} leg {side} cannot reach: {off.length:.4f} >= {top+low:.4f}')
    along=off.normalized()
    fore=Vector((0,-1,0))
    bend=(fore-along*fore.dot(along)).normalized()
    x=(off.length**2+top**2-low**2)/(2*off.length)
    knee=hip+along*x+bend*sqrt(max(0,top**2-x*x))
    aim(t,k,knee)
    aim(k,f,target)
    bone=pb[f]
    m=(Quaternion((1,0,0),pitch).to_matrix()@bone.bone.matrix_local.to_3x3()).to_4x4()
    m.translation=bone.head
    bone.matrix=m
    update()
    return pb[f].head.copy()

def plant(i,side):
    # Ankles sit back a little so a complete boot remains on the 44 cm tread.
    sign=1 if side=='L' else -1
    return tread((i+.5)*delta-.047, sign*.089)+Vector((0,0,sole[side]))

def foot_at(tick,side):
    parity=0 if side=='L' else 1
    last=(int(tick//14)-parity)//2*2+parity
    elapsed=tick-14*last
    p=plant(last+7,side)
    if elapsed<=14:return p,0.,True,last
    q=plant(last+9,side)
    u=(elapsed-14)/14; w=sm(u)
    v=p.lerp(q,w)
    lift=.104*sin(pi*u)
    v.z=max(p.z*(1-w)+q.z*w, max(p.z,q.z)-.028*sin(pi*u))+lift
    return v,.22*sin(2*pi*u),False,last

rig_names=['root','spine03','spine01','head']
for side in ('L','R'):
    rig_names.extend(f'{b}.{side}' for b in ('upperleg01','lowerleg01','foot','upperarm01','lowerarm01'))
for n in rig_names:pb[n].rotation_mode='QUATERNION'

fps=24
sc.render.fps=fps
sc.frame_start,sc.frame_end=1,56
min_swing=1
def body_at(t):
    f=t/14
    xy=p0+direct*((7.55+f)*delta-.27)+lateral*(.023*cos(pi*(t-4)/14))
    l,r=(foot_at(t,k) for k in ('L','R'))
    k=int(f//1)
    u=f-k
    a=tread((7.45+k)*delta).z
    c=tread((8.45+k)*delta).z
    z=a+(c-a)*u-.029+.011*sin(pi*u)**2
    rot=Matrix.Rotation(heading,3,'Z')
    for side,(p,_,_,_) in zip(('L','R'),(l,r)):
        h=rot@rig_pos['upperleg01.'+side]
        dx=p.x-xy.x-h.x;dy=p.y-xy.y-h.y
        max_z=p.z-h.z+sqrt(max(.05,.746**2-dx*dx-dy*dy))
        z=min(z,max_z)
    return Vector((xy.x,xy.y,z)),l,r

for frame in range(1,57):
    t=frame-1
    sc.frame_set(frame)
    for n in rig_names:pb[n].matrix_basis=Matrix.Identity(4)
    arm.rotation_euler=(0,0,heading)
    body_pos,left,right=body_at(t)
    # Anticipate the reach limit so the pelvis doesn't snap on the plant frame.
    body_pos.z=min(body_pos.z, *(body_at(max(0,min(55,t+k)))[0].z+abs(k)*.010 for k in (-3,-2,-1,1,2,3)))
    arm.location=body_pos
    arm.keyframe_insert('location',frame=frame);arm.keyframe_insert('rotation_euler',frame=frame)
    cyc=cos(pi*(t-2)/14)
    tilt('spine03',(1,0,0),.048+.016*cyc)
    tilt('spine01',(0,0,1),.115*cyc)
    tilt('head',(1,0,0),.055+.035*sin(pi*t/14))
    for sign,side in ((1,'L'),(-1,'R')):
        name='upperarm01.'+side
        basis=pb[name].bone.matrix_local.to_3x3().inverted()
        pb[name].rotation_quaternion=Quaternion(basis@Vector((0,1,0)),-.15*sign)@Quaternion(basis@Vector((1,0,0)),-.23*cyc*sign+.085)
        tilt('lowerarm01.'+side,(1,0,0),.21+.07*cyc*sign)
    update()
    inv=arm.matrix_world.inverted()
    for side,(target,pitch,stance,i) in zip(('L','R'),(left,right)):
        actual=arm.matrix_world@leg(side,inv@target,pitch)
        err=(actual-target).length
        if err>.0035:raise RuntimeError(f'Frame {frame} {side} ankle error {err:.6f}')
        if not stance:
            q=(Vector((actual.x,actual.y))-p0).dot(direct)
            across=(Vector((actual.x,actual.y))-p0).dot(lateral)
            min_swing=min(min_swing,actual.z-sole[side]-tread(q,across).z)
    for n in rig_names:pb[n].keyframe_insert('rotation_quaternion',frame=frame,group=n)

# Check what Blender actually plays back from the baked channels, not just solver output.
baked=0.
reuse={}
mesh_stance=[]; mesh_swing=[]
for frame in range(1,57):
    sc.frame_set(frame);update()
    mod=body.evaluated_get(bpy.context.evaluated_depsgraph_get())
    for side in ('L','R'):
        target,_,stance,i=foot_at(frame-1,side)
        clear=[]
        for j in outsole[side]:
            px=mod.matrix_world@mod.data.vertices[j].co
            q=(Vector((px.x,px.y))-p0).dot(direct)
            across=(Vector((px.x,px.y))-p0).dot(lateral)
            clear.append(px.z-tread(q,across).z)
        (mesh_stance if stance else mesh_swing).append(min(clear))
        a=arm.matrix_world@pb['foot.'+side].head
        if stance:
            baked=max(baked,(a-target).length)
            reuse.setdefault((side,i),[]).append(a)
if not (-.002<=min(mesh_stance)<=max(mesh_stance)<=.004 and min(mesh_swing)>=-.002):
    raise RuntimeError("Sampled outsoles failed the real mesh contact gate")
if baked>.004:raise RuntimeError(f'Baked plant exceeded 4mm: {baked:.6f}m')
def slip(groups):return max((p-vs[0]).length for vs in groups.values() for p in vs)
report={'frames':56,'fps':fps,'tread_depth_m':delta,'plants':len(reuse),
        'max_baked_ankle_error_m':baked,'max_baked_stance_drift_m':slip(reuse),
        'min_swing_ankle_proxy_clearance_m':min_swing,'rest_sole_offsets_m':sole,
        'min_max_actual_stance_outsole_clearance_m':[min(mesh_stance),max(mesh_stance)],
        'min_actual_swing_outsole_clearance_m':min(mesh_swing)}
(args.output/'contacts.json').write_text(json.dumps(report,indent=2)+'\n')
print(report,flush=True)

# Render a single fixed 3/4 camera so the frame preserves actual distance travelled.
mid=tread(9.0*delta)
dm=Vector((*direct,0));lm=Vector((*lateral,0))
p=(mid+dm*2.1+lm*3.4+Vector((0,0,1.55))) if args.side else (mid-dm*4.0-lm*2.9+Vector((0,0,1.75)))
look=mid+dm*.19+Vector((0,0,.82))
data=bpy.data.cameras.new('Rhea stair scout');cam=bpy.data.objects.new(data.name,data)
sc.collection.objects.link(cam);cam.location=p;cam.rotation_euler=(look-p).to_track_quat('-Z','Y').to_euler()
data.lens=43
sc.camera=cam
fill=bpy.data.lights.new('Soft river bounce on face','AREA')
fill.energy=420;fill.shape='DISK';fill.size=4.5;fill.color=(1,.88,.70)
fob=bpy.data.objects.new(fill.name,fill);sc.collection.objects.link(fob)
fob.location=mid-dm*1.1-lm*2.25+Vector((0,0,2.9))
fob.rotation_euler=(look-fob.location).to_track_quat('-Z','Y').to_euler()
sc.render.resolution_x=480;sc.render.resolution_y=624;sc.render.resolution_percentage=100
sc.render.engine='CYCLES';sc.cycles.samples=5;sc.cycles.use_denoising=False
sc.cycles.max_bounces=3
sc.render.threads_mode='FIXED';sc.render.threads=10
sc.render.image_settings.file_format='PNG'
mist=bpy.data.objects.get('River mist • cinema scout')
if mist:mist.hide_render=True
sc.render.filepath=str(args.output/'frame-')
sc.frame_set(20)
bpy.ops.wm.save_as_mainfile(filepath=str(args.output/'rhea-stair.blend'),compress=True)
if args.preview:
    for fr in (5,20,34,49):
        sc.frame_set(fr);sc.render.filepath=str(args.output/f'pose-{fr:02d}.png')
        bpy.ops.render.render(write_still=True)
if args.render:
    sc.render.filepath=str(args.output/'frame-');bpy.ops.render.render(animation=True)
