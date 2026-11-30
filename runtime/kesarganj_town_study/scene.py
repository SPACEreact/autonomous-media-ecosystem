"""Build an original 3D scout from layout.json. Run in Blender, no downloads."""
import bpy, sys, random, math
from pathlib import Path
from mathutils import Vector
from math import cos,sin,pi,hypot
sys.path.insert(0,str(Path(__file__).resolve().parent))
from world import D,xy,river,height,bank_distance,points,sample,distance,WATER,stair_nodes

out=Path(sys.argv[sys.argv.index("--")+1]).resolve()
out.mkdir(parents=True,exist_ok=True)
material_study="--stone-study" in sys.argv
bpy.ops.wm.read_factory_settings(use_empty=True)
rng=random.Random(D['trees_seed'])
batches={}
def mat(name,hexcol,rough=.84,noise=None,emit=0):
    def lin(v):
        v=int(v,16)/255
        return v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4
    col=tuple(lin(hexcol[i:i+2]) for i in (0,2,4))+(1,)
    m=bpy.data.materials.new(name);m.diffuse_color=col;m.use_nodes=True
    t=m.node_tree; b=t.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value=col;b.inputs['Roughness'].default_value=rough
    if emit: b.inputs['Emission Color'].default_value=col;b.inputs['Emission Strength'].default_value=emit
    if noise:
        coords=t.nodes.new('ShaderNodeTexCoord'); n=t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=noise
        t.links.new(coords.outputs['Object'],n.inputs['Vector'])
        ramp=t.nodes.new('ShaderNodeValToRGB')
        for i,(pos,mult) in enumerate(((.19,.48),(.83,1.38))):
            ramp.color_ramp.elements[i].position=pos;ramp.color_ramp.elements[i].color=tuple(min(1,v*mult) for v in col[:3])+(1,)
        t.links.new(n.outputs['Fac'],ramp.inputs['Fac']);t.links.new(ramp.outputs['Color'],b.inputs['Base Color'])
    return m

M={}
for name,col in dict(ground='738747',bank='a48764',gravel='c4a677',road='857b71',stone='a59375',shadow='62605b',wood='674c3b',water='437d77',pond='548275',cream='dbbd91',ivory='decaa8',brick='b9745a',ochre='be945a',pink='b98681',indigo='547174',dark='344441',red='985b46',roof='766251',rust='976346',gold='e3ad67',reed='89975b',grass='64824a').items():
    M[name]=mat(name,col,.43 if name in ('water','pond') else .88,3.1 if name in ('ground','bank','gravel','water','stone') else None)
for i,col in enumerate(('465b3a','53663c','627648','72824b','7b8851','506650','57765c','445c4d')):
    M[f'leaf{i}']=mat(f'leaf{i}',col,.93,2.0)
for i,col in enumerate(('e7c487','dec2d2','b49cce','c2516e','eadaca')):
    M[f'flower{i}']=mat(f'flower{i}',col)
M['lamp']=mat('warm windows','ffc279',emit=1.6)
M['foam']=mat('water highlights','9fb5a0',.65)
if material_study:
    from stone_look import apply_stone
    M['ghat_treads']=M['stone']
    wet_stone=apply_stone(bpy,xy('ghat'),xy('dock'),M['stone'])

def geom(key,verts,faces):
    vs,fs=batches.setdefault(key,([],[]))
    o=len(vs);vs.extend(verts);fs.extend(tuple(i+o for i in f) for f in faces)

def box(key,p,s,angle=0):
    c,d=cos(angle),sin(angle)
    x,y,z=p;a,b,h=[v/2 for v in s]
    vs=[(x+u*c-v*d,y+u*d+v*c,z+w) for w in (-h,h) for u,v in ((-a,-b),(a,-b),(a,b),(-a,b))]
    geom(key,vs,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])

def rod(key,a,b,r1,r2,n=7):
    a,b=Vector(a),Vector(b)
    v=(b-a).normalized();u=v.cross(Vector((0,1,0))).normalized()
    if u.length<.5:u=v.cross(Vector((1,0,0))).normalized()
    w=v.cross(u)
    verts=[tuple(p+r*(u*cos(i*2*pi/n)+w*sin(i*2*pi/n))) for p,r in ((a,r1),(b,r2)) for i in range(n)]
    geom(key,verts,[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)])

def ball(key,p,s,n=7):
    x,y,z=p;a,b,c=s
    rings=[(-.62,.78),(0,1),(.63,.77)]
    turn=rng.random()*pi
    vs=[(x+a*r*cos(turn+i*2*pi/n),y+b*r*sin(turn+i*2*pi/n),z+c*k) for k,r in rings for i in range(n)]
    vs.extend([(x,y,z-c),(x,y,z+c)])
    fs=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(2) for i in range(n)]
    fs.extend((((i+1)%n,i,3*n),(2*n+i,2*n+(i+1)%n,3*n+1)) for i in range(n))
    geom(key,vs,[*fs[:2*n],*(f for pair in fs[2*n:] for f in pair)])

def strip(key,pts,width,z_fn):
    vs=[]
    for i,(x,y) in enumerate(pts):
        a,b=pts[max(0,i-1)],pts[min(len(pts)-1,i+1)]
        g=hypot(b[0]-a[0],b[1]-a[1])
        ox,oy=-(b[1]-a[1])/g*width/2,(b[0]-a[0])/g*width/2
        vs.extend((xx,yy,z_fn(xx,yy)) for xx,yy in ((x+ox,y+oy),(x-ox,y-oy)))
    geom(key,vs,[(i,i+1,i+3,i+2) for i in range(0,len(vs)-2,2)])

def pond_level(p):
    # Shallow basins below the surrounding terrain; separate from river navigation.
    x,y,a,b=p
    return height(x,y)-.75

def elev(x,y):
    z=height(x,y)
    for p in D['ponds']:
        a,b,r,s=p;t=hypot((x-a)/r,(y-b)/s)
        if t<1.12:
            mix=max(0,min(1,(1.12-t)/.36))
            z=z*(1-mix)+(pond_level(p)-.39)*mix
    return z

# River banks are sampled explicitly: no sawtooth shore or elevated blue plane.
left,right,bottom,top=D['bounds']
for y in range(bottom,top):
    for j in range(97):
        def pt(k,t):
            c,w=river(t)
            # Two banks align with columns, so the bed cannot bridge a meander.
            anchors=(left,c-w,c+w,right)
            cut=(0,42,64,97)
            i=0 if k<42 else 1 if k<64 else 2
            f=(k-cut[i])/(cut[i+1]-cut[i])
            x=anchors[i]+f*(anchors[i+1]-anchors[i])
            return (x,t,elev(x,t))
        vs=[pt(j,y),pt(j+1,y),pt(j+1,y+1),pt(j,y+1)]
        d=bank_distance((vs[0][0]+vs[2][0])/2,y+.5)
        geom('bank' if d<2.35 else 'ground',vs,[(0,1,2,3)])
vv=[]
for y in range(bottom,top+1):
    c,w=river(y);vv.extend([(c-w-1.75,y,WATER),(c+w+1.75,y,WATER)])
geom('water',vv,[(i,i+1,i+3,i+2) for i in range(0,len(vv)-2,2)])
for p in D['ponds']:
    x,y,a,b=p;z=pond_level(p)
    geom('pond',[(x+cos(i*pi/24)*a,y+sin(i*pi/24)*b,z) for i in range(48)],[tuple(range(48))])
for i in range(125):
    y=rng.uniform(0,210);c,w=river(y);x=c+rng.uniform(-.84,.84)*w
    l=rng.uniform(.27,1.4)
    geom('foam',[(x-l,y,WATER+.006),(x+l,y,WATER+.006),(x+l*.55,y+.04,WATER+.006),(x-l*.77,y+.07,WATER+.006)],[(0,1,2,3)])
paths=[(points(r),r['width']) for r in D['routes'] if r['mode']!='boat']
for r in D['routes']:
    if r['mode']=='boat' or r['nodes'] in (['ghat','dock'],['landing','temple']):continue
    pts=points(r)
    for _ in range(2):
        pts=[pts[0],*((a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1])) for a,b in zip(pts,pts[1:]) for f in (.25,.75)),pts[-1]]
    pp=list(sample(pts,.46))
    def path_z(x,y):
        if r['mode']=='highway':
            k=max(0,min(1,(y-176)/22))
            return (elev(x,y)+.12)*(1-k)+10.25*k
        return elev(x,y)+.12
    strip('road' if r['width']>=6 else 'gravel',pp,r["width"],path_z)

# The bridges carry traffic/trains only over the river, not pedestrian routes to the temple.
for y,z,w,key in ((D['highway_y'],10.25,10,'road'),(D['riverside_rail_y'],5.15,4,'shadow')):
    c,wr=river(y);a,b=15,164
    box(key,((a+b)/2,y,z-.27),(b-a,w,.54))
    for sy in (-1,1):
        box('stone',((a+b)/2,y+sy*w*.485,z+.34),(b-a,.22,.80))
    for x in range(15,165,10):
        zz=elev(x,y)-.25
        if z>zz+.73:box('stone',(x,y,(zz+z-.49)/2),(1.2,w*.63,z-.49-zz))
    if key=='shadow':
        for sy in (-.78,.78):box('wood',((a+b)/2,y+sy,z+.17),(b-a,.11,.15))
        for x in range(a,b):box('wood',(x,y,z+.05),(.22,2.24,.13))
# Railway canopy and platform on town bank, south of bridge.
x,y=xy('station');z=height(x,y)
box('shadow',(45,19.8,5.02),(32,2.4,.25),0)
box('stone',(x,y+3,z+.30),(20,5,.65))
box('indigo',(x,y+3,z+3.65),(20.7,5.5,.22),.045)
for xx in range(37,57,4):
    for yy in (y+1,y+5):rod('wood',(xx,yy,z),(xx,yy,z+3.62),.15,.12)

blocks=[]
def house(x,y,w,d,f,angle,body,face=-1,base=None):
    z=height(x,y) if base is None else base
    blocks.append((x,y,w*.73+d*.21))
    def offset(u,v,h):
        return (x+u*cos(angle)-v*sin(angle),y+u*sin(angle)+v*cos(angle),z+h)
    h=2.65*f
    box('stone',offset(0,0,.03),(w+.32,d+.32,.58),angle)
    box(body,offset(0,0,h/2),(w,d,h+.18),angle)
    box('red' if body!='brick' else 'roof',offset(0,0,h+.09),(w+.55,d+.55,.25),angle)
    for j in range(f):
        for u in (-w*.29,w*.26):
            box('wood',offset(u,face*(d/2+.04),1.64+2.65*j),(.82,.12,1.13),angle)
            box('dark',offset(u,face*(d/2+.109),1.66+2.65*j),(.51,.045,.82),angle)
            box('stone',offset(u,face*(d/2+.20),1.08+2.65*j),(.88,.4,.11),angle)
        if j:
            box('stone',offset(0,0,2.65*j),(w+.17,d+.18,.14),angle)
    box('indigo',offset(.05,face*(d/2+.069),.92),(.86,.15,1.82),angle)
    if f>1 and rng.random()<.68:
        box('roof',offset(w*.23,d*.16,h+.63),(w*.33,d*.36,1.03),angle)
    return offset

# Named points are street-side anchors, not house centres: keep doors and gullies open.
for row in [(48,157,5,5,2,.06,'pink',-1),(75,88,5.0,4.4,1,-.21,'ochre',-1),(79,106,5.1,4.6,2,.09,'cream',-1),(67,75,4.4,4.7,1,-.27,'ivory',-1),(45,8,12,4.5,1,0,'ochre',1),
            (36,150,3.7,5.2,2,.45,'ochre',1),(34,142,4.2,4.4,1,.38,'brick',1),(49,118,4.4,5,1,.14,'cream',1),
            (62,121,4.8,5.4,2,-.12,'ochre',-1),(61,112,4.7,4.2,1,.26,'brick',1),(52,104,3.7,5.1,2,.04,'cream',-1),
            (66,105,3.5,2.8,1,.24,'pink',-1),(46,106,3.0,4,2,.12,'ochre',1),(40,113,4.2,5.0,1,.33,'brick',1),(58,123,3,4,1,-.24,'pink',-1),(54,116,2.6,3.1,1,.12,'ochre',-1),(73,116,3.6,4,2,.1,'cream',-1),(67,120,3.2,4,1,.3,'ivory',-1),(65,96,3.0,3,1,.12,'ivory',-1),(55,78,4.0,4.4,1,-.24,'cream',1),
            (51,66,4.5,4,1,-.14,'ochre',-1),(44,63,4.5,3.4,1,-.1,'brick',-1),(46,165,4.2,4.6,1,.2,'brick',-1)]:
    off=house(*row)
    if row[0]==79:
        box('stone',off(0,-3.22,2.68),(4.7,1.8,.22),row[5])
        box('wood',off(0,-4.03,3.18),(4.7,.11,.13),row[5])
        for u in (-2.1,-1.05,0,1.05,2.1):box('wood',off(u,-4,2.97),(.08,.08,.51),row[5])
x,y=xy('tea');z=height(x,y);y-=1.35
box('wood',(x,y,z+.59),(3.45,1.55,1.13),.14)
box('cream',(x,y,z+2.25),(4.25,2.75,.14),.14)
for xx in (-1.75,1.75):
    for yy in (-.95,.95):rod('wood',(x+xx,y+yy,z),(x+xx,y+yy,z+2.22),.073,.06)
blocks.append((x,y,2.2))

x,y=xy('tower');x-=3;y-=.5;z=height(x,y)
blocks.append((x,y,3))
for dz,sz,k in ((.28,(4.5,4.5,.63),'stone'),(4.25,(2.9,2.9,8.2),'ochre'),(8.4,(4.05,4.05,.44),'stone'),(9.38,(3.1,3.1,1.65),'cream')):
    box(k,(x,y,z+dz),sz)
for dx in (-1.98,1.98):
    for dy in (-1.98,1.98):box('stone',(x+dx,y+dy,z+8.84),(.44,.44,.84))
rod('roof',(x,y,z+10.2),(x,y,z+12.2),2.6,.10,8)
for s in (-1,1):
    rod('wood',(x,y+s*1.54,z+9.43),(x,y+s*1.61,z+9.43),.65,.65,20)
    rod('cream',(x,y+s*1.615,z+9.43),(x,y+s*1.65,z+9.43),.51,.51,20)
    rod('wood',(x,y+s*1.666,z+9.43),(x+.19,y+s*1.666,z+9.7),.031,.031)
    rod('wood',(x,y+s*1.666,z+9.43),(x-.21,y+s*1.666,z+9.46),.031,.031)
# Garden edges have breaks rather than a continuous barrier.
for a,b in (((36,121),(43,121)),((32,125),(32,133)),((35,136),(42,136))):
    zz=height((a[0]+b[0])/2,(a[1]+b[1])/2)+.33;rod('stone',(*a,zz),(*b,zz),.38,.38,4)

x,y=xy('tank');x+=2;y+=2;z=height(x,y)
blocks.append((x,y,2.8))
for dx in (-1.25,1.25):
    for dy in (-1.25,1.25):rod('shadow',(x+dx,y+dy,z-.2),(x+dx*.9,y+dy*.9,z+6),.16,.14)
rod('indigo',(x,y,z+5.95),(x,y,z+8.42),2.08,2.08,12)
rod('stone',(x,y,z+8.42),(x,y,z+8.94),2.21,1.18,12)

# Stepped bank facing downstream bend; pier is not a bridge and does not reach east.
for start,stop,width in (('ghat','dock',5.9),('landing','temple',2.7)):
    pts=stair_nodes(start,stop)
    for (x,y,z),(xx,yy,zz) in zip(pts,pts[1:]):
        a=math.atan2(yy-y,xx-x); step=hypot(xx-x,yy-y)
        h=max(z,zz)
        key='ghat_treads' if material_study and start=='ghat' else 'stone'
        box(key,((x+xx)/2,(y+yy)/2,h-.32),(step+.035,width,.64),a)
for key,ang in (('dock',-.42),('landing',.59)):
    x,y=xy(key)
    box('wood',(x,y,.42),(5.35,2.25,.18),ang)
    for du in (-1.70,1.7):
        for dv in (-.88,.88):
            xx=x+du*cos(ang)-dv*sin(ang); yy=y+du*sin(ang)+dv*cos(ang)
            rod('wood',(xx,yy,min(-1.7,height(xx,yy)-.4)),(xx,yy,.80),.105,.092,6)
x,y=83.5,49.3
rod('wood',(x-2.4,y,.32),(x,y,.33),.07,.72,9)
rod('wood',(x,y,.33),(x+2.64,y+.73,.33),.72,.06,9)
box('cream',(x,y,.79),(1.95,.96,.10),.15)

x,y=xy('temple');z=height(x,y)
blocks.append((x,y,5.6))
for dz,s,k in ((.28,(11,9,.65),'stone'),(.72,(8.7,6.9,.41),'cream'),(2.58,(5.75,5.4,3.55),'ochre'),(4.52,(6.25,5.9,.39),'stone')):
    box(k,(x,y,z+dz),s)
box('stone',(x,y,z-.43),(11,9,1.1))
for i in range(10):
    h=5.6-i*.5
    box('cream' if i%3!=1 else 'ochre',(x,y+.46,z+4.77+i*.43),(h,h*.87,.49),.02)
rod('gold',(x,y+.46,z+8.8),(x,y+.46,z+9.85),.28,.04,8)
for dx in (-2.15,2.15):rod('cream',(x+dx,y-3.4,z+.95),(x+dx,y-3.4,z+4.23),.32,.25,8)
box('wood',(x,y-2.72,z+2.4),(1.18,.10,2.32))
box('stone',(x,y-3.38,z+4.25),(5.96,2.35,.32))

# Plant in clusters around ponds, ledges and gaps in the built fabric.
def tree(x,y,h,kind):
    z=elev(x,y); phase=rng.uniform(0,2*pi); r=h*.086; lean=h*rng.uniform(.05,.15)
    bend=(x+cos(phase)*lean,y+sin(phase)*lean,z+h*.49)
    top=(x+cos(phase)*lean*.71,y+sin(phase)*lean*.71,z+h*.86)
    rod('wood',(x,y,z-.20),bend,r,r*.58)
    rod('wood',bend,top,r*.60,r*.20)
    for i in range(3 if h<7 else 5):
        an=phase+i*2.39
        dist=h*rng.uniform(.14,.29)
        tip=(top[0]+cos(an)*dist,top[1]+sin(an)*dist,z+h*rng.uniform(.66,.94))
        rod('wood',(bend[0],bend[1],bend[2]+i*h*.045),tip,r*.39,r*.045,5)
        for j in range(2):
            sx=h*rng.uniform(.125,.23)
            ball(f'leaf{(kind+j+i%2)%8}',(tip[0]+rng.uniform(-.66,.66),tip[1]+rng.uniform(-.66,.66),tip[2]+j*h*.10),(sx,sx*rng.uniform(.8,1.2),sx*.68))
    if h>10:
        for i in range(4):
            an=phase+i*pi/2
            xx,yy=x+cos(an)*r*3.4,y+sin(an)*r*3.4
            rod('wood',(x,y,z+r),(xx,yy,elev(xx,yy)+.04),r*.30,r*.036,5)

def clear(x,y,r):
    if bank_distance(x,y)<r*.55+1.8:return False
    if any(abs(y-D[key])<8 for key in ('highway_y','riverside_rail_y')):return False
    if any(hypot((x-a)/(u+r),(y-b)/(v+r))<1 for a,b,u,v in D['ponds']):return False
    if any(hypot(x-a,y-b)<rr+r for a,b,rr in blocks):return False
    return not any(distance((x,y),a,b)<w/2+r for pp,w in paths for a,b in zip(pp,pp[1:]))

for i in range(1820):
    x=rng.uniform(left+2,right-2);y=rng.uniform(bottom+2,top-2)
    town=31<x<94 and 37<y<176
    river_margin=bank_distance(x,y)<14
    if town and rng.random()<.85:continue
    if river_margin and rng.random()<.48:continue
    if clear(x,y,1.85):tree(x,y,rng.uniform(5,13.8) if not town else rng.uniform(4.5,8),rng.choice((0,2,4,5,6,7)))
for x,y,h in [(35.5,130,9),(37,120,6.7),(48,138,7.8),(58,62,7.9),(54,58,9.8),(113,74,9.7),(120,61,8.8),(43,148,6),(54,146,7.2),(48,112,7.6),(23,92,12)]:
    if clear(x,y,1.20):tree(x,y,h,5)
# Low ground plants, grouped rather than evenly distributed; no giant mesh per flower.
for cx,cy,spread in [(36,125,3),(42,134,2.5),(44,121,3),(45,143,2.5),(62,101,2.2),(62,66,3),(72,61,3),(22,96,5),(124,72,3),(52,71,5),(152,106,5)]:
    for _ in range(135):
        x=rng.gauss(cx,spread/2);y=rng.gauss(cy,spread/2)
        if not clear(x,y,.23):continue
        z=elev(x,y);k=rng.uniform(.13,.64);w=k*.23
        geom('grass',[(x-w,y,z),(x+w,y,z),(x+w*.65,y+.08,z+k),(x,y-w,z),(x,y+w,z),(x+.09,y+.10,z+k)],[(0,1,2),(3,4,5)])
        if rng.random()<.46:
            rod('reed',(x,y,z),(x+.04,y-.04,z+k*.77),.02,.013,4)
            ball(f'flower{rng.choice((0,1,1,2,2,3,4))}',(x+.04,y-.04,z+k*.8),(k*.23,k*.19,k*.10),5)

# Dense foreground is intentionally confined to the left edge in the ghat scout.
tree(69.4,61.65,8.1,7)
rod('wood',(69.4,61.65,elev(69.4,61.65)+2.7),(71.8,62.85,5.46),.27,.059,8)
for i in range(14):
    x=69.6+rng.random()*5.0;y=62.1+rng.random()*3.6
    ball(f'leaf{rng.choice((0,2,7))}',(x,y,4.90+rng.random()*1.29),(.52+rng.random()*.64,.54+rng.random()*.53,.38),9)
for _ in range(70):
    x=rng.uniform(65.4,69.6);y=rng.uniform(59.65,61.7)
    z=elev(x,y);a=rng.uniform(.19,.75)
    geom('grass',[(x-.08,y,z),(x+.07,y,z),(x+.18,y+.20,z+a),(x,y-.09,z),(x,y+.09,z),(x+.15,y+.11,z+a)],[(0,1,2),(3,4,5)])
    if rng.random()<.21:ball(f'flower{rng.choice((0,1,2))}',(x+.13,y+.11,z+a),(.12,.10,.06))
for key,(vs,fs) in batches.items():
    mesh=bpy.data.meshes.new(key);mesh.from_pydata(vs,[],fs);mesh.update()
    ob=bpy.data.objects.new(key,mesh);bpy.context.collection.objects.link(ob);mesh.materials.append(M[key])
    if key in ('grass','reed'):
        for f in mesh.polygons:f.use_smooth=True

sc=bpy.context.scene;sc.world=bpy.data.worlds.new('Pale morning');sc.world.use_nodes=True
bg=sc.world.node_tree.nodes.get('Background');bg.inputs['Color'].default_value=(.53,.64,.68,1);bg.inputs['Strength'].default_value=.50
nodes=sc.world.node_tree.nodes; links=sc.world.node_tree.links
sky=nodes.new('ShaderNodeBackground');sky.inputs['Color'].default_value=(.86,.87,.78,1);sky.inputs['Strength'].default_value=.69
mix=nodes.new('ShaderNodeMixShader');light_path=nodes.new('ShaderNodeLightPath')
links.new(light_path.outputs['Is Camera Ray'],mix.inputs[0])
links.new(bg.outputs[0],mix.inputs[1]);links.new(sky.outputs[0],mix.inputs[2])
links.new(mix.outputs[0],nodes.get('World Output').inputs['Surface'])
sc.render.engine='CYCLES';sc.cycles.samples=36;sc.cycles.use_denoising=False
sc.render.image_settings.file_format='PNG';sc.view_settings.view_transform='AgX'
sc.render.threads_mode='FIXED';sc.render.threads=8
data=bpy.data.lights.new('Warm morning from the river','SUN');data.energy=3.0;data.angle=.18;data.color=(1,.81,.57)
sun=bpy.data.objects.new('Warm morning',data);bpy.context.collection.objects.link(sun)
sun.rotation_euler=Vector((-.57,-.31,-.48)).to_track_quat('-Z','Y').to_euler()
def camera(name,p,target,lens,wh,ortho=None):
    data=bpy.data.cameras.new(name);cam=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(cam)
    cam.location=p;cam.rotation_euler=(Vector(target)-Vector(p)).to_track_quat('-Z','Y').to_euler()
    data.clip_end=700;data.lens=lens
    if ortho:data.type='ORTHO';data.ortho_scale=ortho
    sc.camera=cam;sc.render.resolution_x,sc.render.resolution_y=wh;sc.render.resolution_percentage=100
    sc.render.filepath=str(out/f'{name}.png')
    return cam

cameras=[
    ('01-town',(-23,13,273),(72,106,0),44,(900,1125),328),
    ('02-gully',(57.7,109.0,height(57.7,109)+1.70),(66,102,3.5),31,(660,825),None),
    ('03-ghat',(66.5,58.1,height(66.5,58.1)+1.67),(112,81,3.75),39,(990,720),None),
]
# Local mist and foreground occlusion are a camera treatment, not fake scale changes.
fog=bpy.data.materials.new('River air');fog.use_nodes=True
nd=fog.node_tree.nodes;nd.clear()
v=nd.new('ShaderNodeVolumePrincipled');v.inputs['Density'].default_value=.0115
v.inputs['Color'].default_value=(.84,.75,.56,1);v.inputs['Anisotropy'].default_value=.43
o=nd.new('ShaderNodeOutputMaterial');fog.node_tree.links.new(v.outputs['Volume'],o.inputs['Volume'])
bpy.ops.mesh.primitive_cube_add(size=1,location=(111,73,5.0))
mist=bpy.context.object;mist.name='River mist • cinema scout';mist.scale=(92,73,8.0);mist.data.materials.append(fog)
mist.hide_viewport=True
for row in cameras:
    camera(*row)
    mist.hide_render=row[0]!='03-ghat'
    if '--no-render' not in sys.argv and ('--only' not in sys.argv or row[0]==sys.argv[sys.argv.index('--only')+1]):
        if row[0]=='03-ghat':sc.cycles.samples=80
        bpy.ops.render.render(write_still=True)
mist.hide_render=True
if material_study:
    eye=(65.72,55.85,height(65.72,55.85)+1.48)
    camera('04-ghat-material',eye,(109,71,1.95),34,(1024,680))
    mist.hide_render=False
    sc.cycles.samples=52
    sc.cycles.seed=23
    original=M['stone']
    mesh=bpy.data.objects['ghat_treads'].data
    for name,material in [('A-original',original),('B-wet-sandstone',wet_stone)]:
        mesh.materials[0]=material
        sc.render.filepath=str(out/f'{name}.png')
        if '--no-render' not in sys.argv:bpy.ops.render.render(write_still=True)
    mist.hide_render=True
# Restore town overview as the default saved view.
sc.camera=bpy.data.objects['01-town']
sc.render.resolution_x,sc.render.resolution_y=900,1125
if '--save-blend' in sys.argv:bpy.ops.wm.save_as_mainfile(filepath=str(out/'Kesarganj - Town Blockout.blend'),compress=True)
