"""Build the approved 2D direction as opt-in real 3D geometry on the Kesarganj ghat."""
import bpy, math, random, sys, json
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from math import sin, cos, sqrt, pi, exp
sys.path.insert(0,str(Path(__file__).resolve().parent))
from world import stair_nodes, height, river, WATER

args=sys.argv[sys.argv.index('--')+1:]
out=Path(args[0]).resolve()
out.mkdir(parents=True,exist_ok=True)
sc=bpy.context.scene
rng=random.Random(516)
u=Vector((8,-7,0)).normalized()
v=Vector((-u.y,u.x,0))
z=Vector((0,0,1))
start=Vector((67,59,0))
bounds=stair_nodes('ghat','dock')
sc.frame_set(25)
bpy.context.view_layer.update()
rig=bpy.data.objects.get('rhea_3d')
if not rig or not rig.animation_data:raise RuntimeError('Use the original baked Rhea scene.')
for ob in sc.objects:
    if ob.name.startswith(('Reveal ', 'River mist', 'Soft river bounce')):
        ob.hide_render=True
sc.view_settings.view_transform='Standard'
sc.view_settings.look='None'
sc.view_settings.exposure=0
sc.view_settings.gamma=1

def color(h):
    def lc(c):
        n=int(c,16)/255
        return n/12.92 if n<=.04045 else ((n+.055)/1.055)**2.4
    return tuple(lc(h[i:i+2]) for i in (0,2,4))+(1,)

def sh(name,tones,scale=(1,1,1),matte=.84):
    m=bpy.data.materials.new(name);m.use_nodes=True
    if hasattr(m.cycles,'emission_sampling'):m.cycles.emission_sampling='NONE'
    m.diffuse_color=color(tones[1]);t=m.node_tree;n=t.nodes;l=t.links
    bs=n.get('Principled BSDF');bs.inputs['Roughness'].default_value=.82
    p=n.new('ShaderNodeNewGeometry')
    mul=n.new('ShaderNodeVectorMath');mul.operation='MULTIPLY'
    mul.inputs[1].default_value=scale;l.new(p.outputs['Position'],mul.inputs[0])
    tex=n.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=1
    tex.inputs['Detail'].default_value=2.2;tex.inputs['Roughness'].default_value=.64
    l.new(mul.outputs[0],tex.inputs['Vector'])
    r=n.new('ShaderNodeValToRGB')
    for i,(at,h) in enumerate(zip((.18,.50,.82),tones)):
        e=r.color_ramp.elements[i] if i<2 else r.color_ramp.elements.new(at);e.position=at;e.color=color(h)
    l.new(tex.outputs['Fac'],r.inputs['Fac'])
    l.new(r.outputs['Color'],bs.inputs['Base Color'])
    em=n.new('ShaderNodeEmission');l.new(r.outputs['Color'],em.inputs[0])
    blend=n.new('ShaderNodeMixShader');blend.inputs[0].default_value=matte
    l.new(bs.outputs[0],blend.inputs[1]);l.new(em.outputs[0],blend.inputs[2])
    l.new(blend.outputs[0],n.get('Material Output').inputs[0])
    return m,p,r.outputs['Color'],em,bs

M={}
def mat(key,tones,scale=(1,1,1),matte=.82):
    M[key]=sh(key,tones,scale,matte)[0];return M[key]
def setmat(k,tones,scale,matte=.82):
    m=mat(k,tones,scale,matte)
    ob=bpy.data.objects.get(k)
    if ob:ob.data.materials[0]=m
for key,pal,scale in (
    ('ground',('263c39','415a4b','60735a'),(1.7,2.7,4)),
    ('bank',('304945','536b58','849075'),(4.1,2.7,4)),
    ('wood',('182c2d','2d4338','536047'),(2.2,1.8,.48)),
    ('gravel',('2d4139','546151','7a8060'),(3.3,3.8,5)),
    ('stone',('5f644d','797759','a69362'),(2.6,3.8,6)),
    ('cream',('79704f','a39063','c3ae74'),(2,2,5.2)),
    ('ochre',('655f49','938968','b6a06e'),(1.9,3,4.1)),
    ('grass',('233e35','48604b','668260'),(3,4,6)),
):
    setmat(key,pal,scale)
for i in range(8):
    palettes=(('304b46','4b695e','6f8472'),('38514a','567267','778b75'),('324d43','4a6958','6c825f'))
    setmat(f'leaf{i}',palettes[i%3],(1.1,1.8,2.8))
for n in ('foam','ghat_treads'):
    bpy.data.objects[n].hide_render=True
for i,pal in enumerate((('6e6157','9e8073','ca9c84'),('68514b','936e68','b68e7e'),('665b58','8e797a','b09890'),('644741','895d54','b9816e'),('77715c','a09271','c2ae81'))):
    setmat(f'flower{i}',pal,(8,8,9))

def mesh(name,vs,fs,material):
    me=bpy.data.meshes.new(name);me.from_pydata(vs,[],fs);me.update()
    ob=bpy.data.objects.new(name,me);sc.collection.objects.link(ob)
    if material:me.materials.append(material)
    return ob
B={}
def add(k,vs,fs):
    vv,ff=B.setdefault(k,([],[]))
    off=len(vv);vv.extend(vs);ff.extend(tuple(i+off for i in f) for f in fs)

# Physical worn ramps/treads. Leave the entire actor lane planar; sculpt the sides.
run=(Vector(bounds[-1][:2])-Vector(bounds[0][:2])).length/24
def curve(x,q):
    mask=min(1,max(0,(abs(x)-.55)/3.9))
    return mask*(.67*sin(x*.80+.31*q)+.076*x+.029*x*x)
def stairp(q,x,h):
    return start+u*(q+curve(x,q))+v*x+z*h
vs=[];fs=[];kinds=[]
for i in range(-4,24):
    n=max(0,i)
    h=max(bounds[n][2],bounds[n+1][2])+max(0,-i)*.089
    prev=max(bounds[max(0,i+1)][2],bounds[min(24,max(0,i+2))][2])+max(0,-i-1)*.089
    w=3.48+max(0,7-i)*.095
    nseg=36
    for j in range(nseg):
        a=-w+2*w*j/nseg;b=-w+2*w*(j+1)/nseg
        aa=i*run-.0175; bb=(i+1)*run+.0175
        # Purposefully uneven side courses, while center retains original contact heights.
        si=.016*sin(j*.7+i*.8) if abs((a+b)/2)>.65 else 0.
        x=[stairp(aa,a,h+si),stairp(bb,a,h+si),stairp(bb,b,h+si),stairp(aa,b,h+si)]
        o=len(vs);vs.extend(x);fs.append((o,o+1,o+2,o+3));kinds.append(i%4)
        p=stairp(bb,a,prev+si-.09);q=stairp(bb,b,prev+si-.09)
        o=len(vs);vs.extend((x[1],p,q,x[2]));fs.append((o,o+1,o+2,o+3));kinds.append(4)
    # Broken wet noses help the treads read as large curved strokes in perspective.
    if i<16:
        for j in range(25):
            a=-w+2*w*j/25;b=-w+2*w*(j+1)/25
            if rng.random()<.07:continue
            q=(i+1)*run+.0175
            hs=.009*sin(j*.7+i*.8) if abs((a+b)/2)>.65 else 0
            p0=stairp(q-.033,a,h+.011+hs);p1=stairp(q+.007,a,h+.005+hs)
            p2=stairp(q+.007,b,h+.005+hs);p3=stairp(q-.033,b,h+.011+hs)
            add('fleck'+str(rng.choice((1,1,2,2,3))),(p0,p1,p2,p3),[(0,1,2,3)])
    # Small negative brush marks within the tread instead of blanket noisy detail.
    for _ in range(12):
        x=rng.uniform(-w,w)
        a=i*run+rng.uniform(.025,max(.03,run-.029))
        pt=stairp(a,x,h+.021)
        t=(rng.random()*.17+.026)
        add(rng.choice(('fleck1','fleck2','fleck3')),(pt-u*.014-v*t,pt+u*.014-v*t*.32,pt+v*t,pt-u*.019+v*t*.39),[(0,1,2,3)])
new=mesh('Storybook curved ghat, physical tread mesh',vs,fs,None)
for k,pal in enumerate((('304641','41574d','566955'),('344943','475e52','5d6f5b'),('2e433f','3e554d','526551'),('324943','40584d','586a55'),('253937','374d42','4b5947'))):
    new.data.materials.append(mat('tread'+str(k),pal,(3.3,1.3,12),.84))
for p,i in zip(new.data.polygons,kinds):p.material_index=i
for k,c in enumerate(('73806a','596956','728064'),1):mat('fleck'+str(k),(c,c,c))
# Cosmetic terrain sculpt keeps the whole surface and surrounding world, but backs away from the worn treads.
for name in ('ground','bank'):
    ob=bpy.data.objects[name]
    for a in ob.data.vertices:
        p=a.co-start
        q=p.dot(u); d=abs(p.dot(v))
        if -2.6<q<11.4 and d<5.6:
            m=min(1,max(0,(5.6-d)/1.0))
            aim=max(.35,1.56-.10*max(0,q))-.30
            a.co.z-=max(0,a.co.z-aim)*m
    ob.data.update()

# Golden river: a wide coherent value field, interrupted by strokes in world space.
m,p,c,em,bs=sh('River • alternating cool and brass brushwork',('355653','577a69','8a9471'),(3.2,.39,1),.96)
t=m.node_tree
def calc(op,a,b=0):
    n=t.nodes.new('ShaderNodeMath');n.operation=op
    for i,x in enumerate((a,b)):
        if hasattr(x,'node'):t.links.new(x,n.inputs[i])
        else:n.inputs[i].default_value=x
    return n.outputs[0]
sep=t.nodes.new('ShaderNodeSeparateXYZ');t.links.new(p.outputs['Position'],sep.inputs[0])
X,Y=sep.outputs[0],sep.outputs[1]
center=calc('ADD',calc('MULTIPLY',X,.26),38.8)
n=calc('MULTIPLY',calc('SINE',calc('MULTIPLY',X,.19)),1.7)
d=calc('ABSOLUTE',calc('SUBTRACT',Y,calc('ADD',center,n)),0)
width=calc('ADD',2.6,calc('MULTIPLY',calc('MAXIMUM',0,calc('SUBTRACT',137,X)),.14))
strength=calc('POWER',calc('MAXIMUM',0,calc('SUBTRACT',1,calc('DIVIDE',d,width))),1.7)
mix=t.nodes.new('ShaderNodeMixRGB');t.links.new(strength,mix.inputs[0]);t.links.new(c,mix.inputs[1]);mix.inputs[2].default_value=color('d4b774')
t.links.new(mix.outputs[0],em.inputs[0]);t.links.new(mix.outputs[0],bs.inputs['Base Color'])
bpy.data.objects['water'].data.materials[0]=m
for i,col in enumerate(('d6bd80','ab9e6d','758e77','587b6e','a6a178','e5c68b')):
    mat(f'ripple{i}',(col,col,col),matte=.96)
for i in range(1640):
    x=rng.uniform(74,129);y0=38.8+x*.26+1.7*sin(x*.19)
    y=rng.gauss(y0,2.7+(122-x)*.081) if i<1120 else rng.uniform(21,94)
    mid,half=river(y)
    if abs(x-mid)>=half-.7:continue
    a=rng.uniform(.065,1.45); b=rng.uniform(.008,.062)
    key=f'ripple{rng.choice((0,1,2,4,5)) if abs(y-y0)<4.2 else rng.choice((2,3,3,4))}'
    # Lines run across the reflection, not along it.
    p=Vector((x,y,WATER+.014+i*.0000007))
    d=Vector((.16,-.987,0))*a;e=Vector((.987,.16,0))*b
    add(key,(p-d,p-d*.32+e,p+d,p+d*.36-e*.58),[(0,1,2,3)])

# A deep tree silhouette with real irregular taper, off-axis forks and folded leaf geometry.
def tube(k,ps,rs,n=11):
    vs=[]
    for i,(p,r) in enumerate(zip(ps,rs)):
        direction=(ps[min(len(ps)-1,i+1)]-ps[max(0,i-1)]).normalized()
        a=direction.cross(z).normalized()
        if a.length<.5:a=direction.cross(u).normalized()
        b=direction.cross(a)
        for j in range(n):
            t=j*2*pi/n
            rad=r*(1+.065*sin(3*t+i)+.07*cos(5*t-i*.7))
            vs.append(p+rad*(a*cos(t)+b*sin(t)))
    add(k,vs,[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(len(ps)-1) for j in range(n)])
def leaf(key,p,d,l,w,n=None):
    direction=d.normalized();edge=direction.cross(z).normalized()
    if edge.length<.5:edge=v
    bump=edge.cross(direction)*w*.20
    # Heart-like blade / drawn-out drip tip rather than a four-corner card.
    outline=((- .49,0),(-.40,.57),(-.22,.89),(.04,.91),(.31,.51),(.64,0),(.27,-.54),(.01,-.88),(-.24,-.83),(-.44,-.43))
    verts=[p+direction*(u*l)+edge*(v*w) for u,v in outline]+[p+bump]
    add(key,verts,[(i,(i+1)%10,10) for i in range(10)])
mat('hero bark',('132626','273c33','52604a'),(3.8,3.8,.56),.83)
for i,pal in enumerate((('172d2b','253d35','405c47'),('253b32','42604a','627756'),('334e3e','4c6951','788358'),('3f5743','677b55','9b905f'),('374e3d','5f7551','829367'))):
    mat('peepal'+str(i),pal,(4,3,.9),.87)

origin=Vector((64.28,54.05,3.32))
target=Vector((84.8,63.25,1.25))
d=(target-origin).normalized();right=d.cross(z).normalized()
base=origin+d*2.35-right*1.50-z*2.08
a=base+z*1.8+right*.11
b=base+z*3.05+right*.38
c=base+z*4.20+right*.93+d*.41
top=base+z*5.0+right*2.4+d*.70
tube('hero bark',[base-z*.4,base,a,b,c,top],[.61,.65,.54,.39,.25,.105])
for i in range(11):
    a1=i*2*pi/11
    end=base+Vector((cos(a1),sin(a1),0))*rng.uniform(.50,2.2)
    end.z=min(end.z-.24,height(end.x,end.y)+.02)
    tube('hero bark',[base+z*.32,base.lerp(end,.44)+z*.17,end],[rng.uniform(.12,.27),.07,.016],8)
for j in range(18):
    frac=j/17
    p=a.lerp(c,frac); tend=rng.uniform(.2,.64)
    tip=p+right*(.40+frac*2.7)*tend+d*rng.uniform(.3,1.65)+z*rng.uniform(.28,.89)
    mid=p.lerp(tip,.51)+z*.085
    tube('hero bark',[p,mid,tip],[.057+.043*frac,.039,.008],8)
    for k in range(78):
        l=rng.uniform(.07,.26)
        q=p.lerp(tip,rng.uniform(.43,1))
        q+=Vector((rng.gauss(0,.30),rng.gauss(0,.27),rng.gauss(0,.20)))
        axis=Vector((rng.uniform(-1,1),rng.uniform(-1,1),rng.uniform(-.53,.55)))
        leaf('peepal'+str(rng.choice((0,0,1,1,2,3,4))),q,axis,l,l*rng.uniform(.18,.55))
# Near foliage edges make the mass dissolve into finer shapes.
for j in range(400):
    q=c.lerp(top,rng.random())+Vector((rng.gauss(0,.64),rng.gauss(0,.59),rng.gauss(0,.22)))
    l=rng.uniform(.07,.28);leaf('peepal'+str(rng.choice((0,0,1,2,2,4))),q,Vector((rng.uniform(-1,1),rng.uniform(-1,1),rng.uniform(-.4,.4))),l,l*.40)

# Fern fronds sit at actual bank edges; keep actor lane clear.
for j in range(35):
    q=rng.uniform(-1.5,8.5); h=rng.choice((-1,1))*rng.uniform(3.0,4.5)
    p=stairp(q,h,0)
    p.z=min(height(p.x,p.y),max(.30,1.42-.109*max(0,q))-.048)
    for k in range(rng.randrange(3,6)):
        length=rng.uniform(.19,.65); angle=rng.uniform(0,2*pi)
        axis=Vector((cos(angle),sin(angle),0))
        for h1 in range(1,10):
            t=h1/10; P=p+axis*length*(t**1.11)+z*length*(.92*sin(t*pi*.56))
            L=length*(1-t)*.46
            for side in (-1,1):
                a=axis*.34+axis.cross(z)*side
                leaf('peepal'+str(rng.choice((2,2,3,4))),P,a,L,L*.26)
for key,(vs,faces) in B.items():mesh(key,vs,faces,M[key])

# Three real rolling forest walls in depth, softened by palette rather than a flat plate.
for ii,(x,pal) in enumerate(((147,('435e56','536e63','657e6e')),(174,('5e766b','738a78','849582')),(208,('7b9084','8e9d85','a0a58b')))):
    top=[];vv=[];ff=[]
    for j in range(73):
        y=-40+j*4
        amplitude=(2+ii)*sin(y*.073+ii*1.5)+(4+ii)*sin(y*.033+ii*.8)+(1.8+ii*.4)*sin(y*.192+ii)
        hill=13.8+ii*8.8+amplitude
        ramp=.73
        vv+= [(x-2,y,-2),(x+10,y, hill*.57),(x+24,y,hill),(x+41,y,-2)]
        if j:
            a=(j-1)*4
            ff+= [(a+k,a+k+1,a+k+5,a+k+4) for k in range(3)]
    mesh('Misted depth ridge '+str(ii),vv,ff,mat('ridge'+str(ii),pal,(.20,.18,.20),.94))

# Shape the figure with reflected river light; body and face textures remain unedited.
for label,power,pos,c in (('Water bounce',175,(73.5,57.6,3.8),(.75,.86,1)),('Warm edge on coat',220,(71.8,52.9,3.0),(1,.73,.43))):
    l=bpy.data.lights.new(label,'AREA');l.energy=power;l.color=c;l.size=3.8
    o=bpy.data.objects.new(label,l);sc.collection.objects.link(o)
    o.location=pos
    o.rotation_euler=(rig.matrix_world.translation+z*.86-o.location).to_track_quat('-Z','Y').to_euler()

# Refine the blockout shrine without moving its footprint, approach or island.
# Strip just the original above-ground shrine faces out of shared material batches.
from world import xy
tx,ty=xy('temple')
tz=height(tx,ty)
for name in ('stone','cream','ochre','gold','wood'):
    ob=bpy.data.objects.get(name)
    if not ob:continue
    vs=[tuple(q.co) for q in ob.data.vertices]
    fs=[tuple(f.vertices) for f in ob.data.polygons if not (
        abs(f.center.x-tx)<5.85 and abs(f.center.y-ty)<4.9 and f.center.z>tz+.19)]
    if len(fs)==len(ob.data.polygons):continue
    old=ob.data
    me=bpy.data.meshes.new(name+' • retained outside temple')
    me.from_pydata(vs,[],fs);me.update()
    for m in old.materials:me.materials.append(m)
    ob.data=me
def boxgeom(label,pos,size,material):
    a,b,c=(q/2 for q in size)
    vs=[(pos[0]+i*a,pos[1]+j*b,pos[2]+k*c) for k in (-1,1) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))]
    return mesh(label,vs,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],material)
st=mat('shrine body',('656b52','8e8961','b29c66'),(1.25,1.45,3.7),.84)
st2=mat('shrine coping',('7d7955','aa9765','c7aa72'),(1.68,1.92,6.2),.87)
shadow=mat('shrine niche',('455447','676953','8b8059'),(1.8,2.1,5),.91)
for i,(w0,d0,l0,h0,material) in enumerate(((9.6,7.9,.31,.58,st),(8.6,7.1,.66,.20,st2),(6.8,5.95,1.76,2.10,st),(7.05,6.3,2.86,.31,st2),(6.64,5.92,3.10,.18,shadow))):
    boxgeom('Shrine plinth course '+str(i),(tx,ty,tz+l0),(w0,d0,h0),material)
for j in (-2,-1,0,1,2):
    if j==0:
        boxgeom('Shadow at shrine threshold',(tx-3.407,ty,tz+1.71),(.024,1.44,1.80),shadow)
        boxgeom('Quiet amber doorway',(tx-3.423,ty,tz+1.38),(.026,.66,1.06),st2)
    else:
        boxgeom('Shrine shallow pilaster',(tx-3.43,ty+j*1.23,tz+1.71),(.14,.13,1.47),st2)
# Slightly concave, ribbed shikhara with cadence lines that pick up light.
N=24;vs=[];ff=[]
for k in range(21):
    a=k/20
    rh=2.72*(1-a)**1.19+.08
    for j in range(N):
        ang=j*2*pi/N
        r=rh*(1+.084*cos(8*ang))*(1+.022*cos(k*pi))
        vs.append((tx+r*cos(ang),ty+r*.88*sin(ang),tz+3.12+5.29*a))
    if k:
        i=(k-1)*N
        ff += [(i+j,i+(j+1)%N,i+N+(j+1)%N,i+N+j) for j in range(N)]
tower=mesh('Ribbed sandstone shikhara',vs,ff,st)
tower.data.materials.append(st2)
for poly in tower.data.polygons:
    if (poly.index//N)%4==0:poly.material_index=1
# Spire cap is a small independent geometry accent.
cap=boxgeom('Temple finial',(tx,ty,tz+8.43),(.22,.22,.47),st2)

# Value-based painted sky; muted glow just above the far shore, no flat grey default.
w=sc.world.node_tree;w.nodes.clear()
p=w.nodes.new('ShaderNodeTexCoord')
sep=w.nodes.new('ShaderNodeSeparateXYZ');w.links.new(p.outputs['Normal'],sep.inputs[0])
r=w.nodes.new('ShaderNodeValToRGB')
for i,(at,col) in enumerate(((.04,'d4bc85'),(.115,'b9bb91'),(.27,'8c9f8c'),(.50,'607f80'))):
    e=r.color_ramp.elements[i] if i<2 else r.color_ramp.elements.new(at);e.position=at;e.color=color(col)
az=w.nodes.new('ShaderNodeMath');az.operation='MULTIPLY';az.inputs[1].default_value=-1
w.links.new(sep.outputs['Z'],az.inputs[0]);w.links.new(az.outputs[0],r.inputs[0])
sky=w.nodes.new('ShaderNodeBackground');w.links.new(r.outputs[0],sky.inputs[0]);sky.inputs[1].default_value=.86
ambient=w.nodes.new('ShaderNodeBackground');ambient.inputs[0].default_value=(.33,.48,.44,1);ambient.inputs[1].default_value=.78
mix=w.nodes.new('ShaderNodeMixShader');L=w.nodes.new('ShaderNodeLightPath')
w.links.new(L.outputs['Is Camera Ray'],mix.inputs[0]);w.links.new(ambient.outputs[0],mix.inputs[1]);w.links.new(sky.outputs[0],mix.inputs[2])
outw=w.nodes.new('ShaderNodeOutputWorld');w.links.new(mix.outputs[0],outw.inputs[0])
sun=bpy.data.objects['Warm morning'];sun.data.energy=1.4;sun.data.color=(1,.72,.45);sun.data.angle=.22
sun.rotation_euler=Vector((-.57,.29,-.45)).to_track_quat('-Z','Y').to_euler()

# Numerical check: the old animation still stands on the recreated surface.
old=bpy.data.objects['ghat_treads']
def bvh(o):
    return BVHTree.FromPolygons([o.matrix_world@v.co for v in o.data.vertices],[tuple(p.vertices) for p in o.data.polygons])
orig=bvh(old);updated=bvh(new)
errors=[]
for i in range(0,24):
    for dx in (-.22,-.11,0,.11,.22):
        p=stairp((i+.48)*run,dx,3)
        a=orig.ray_cast(p,-z,4)[0];b=updated.ray_cast(p,-z,4)[0]
        if a is None or b is None:raise RuntimeError('Stair mesh lost support in actor lane')
        errors.append(abs(a.z-b.z))
if max(errors)>.006:raise RuntimeError(f'Actor lane surface changed by {max(errors):.4f}m')
(out/'checks.json').write_text(json.dumps({'lane_samples':len(errors),'max_center_tread_height_change_m':max(errors),'rhea_bones':len(rig.pose.bones)},indent=2)+'\n')

sc.render.engine='CYCLES';sc.cycles.use_denoising=False;sc.cycles.max_bounces=3
sc.cycles.samples=30 if '--final' in args else 9
sc.render.threads_mode='FIXED';sc.render.threads=9
sc.render.resolution_x=680 if '--final' in args else 400
sc.render.resolution_y=960 if '--final' in args else 565
sc.render.resolution_percentage=100
def shot(name,eye,look,lens):
    eye=Vector(eye);look=Vector(look)
    camera=bpy.data.cameras.new(name);obj=bpy.data.objects.new(camera.name,camera);sc.collection.objects.link(obj)
    obj.location=eye;obj.rotation_euler=(look-eye).to_track_quat('-Z','Y').to_euler()
    camera.lens=lens;camera.clip_end=325;camera.shift_y=.025
    sc.camera=obj;sc.render.filepath=str(out/f'{name}.png')
    if '--skip-render' not in args:bpy.ops.render.render(write_still=True)
shot('01-under-the-peepal',origin,target,33)
shot('02-lower-steps',(64.5,52.85,2.48),(90.5,62.0,1.24),28)
bpy.context.preferences.filepaths.save_version=0
sc.camera=bpy.data.objects['01-under-the-peepal']
bpy.ops.wm.save_as_mainfile(filepath=str(out/'storybook-ghat.blend'),compress=True)
