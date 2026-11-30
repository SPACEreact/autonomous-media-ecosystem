"""A loose, graphic peepal canopy: real forks and cut-paper leaf silhouettes."""
from collections import defaultdict
import math
import random
import re
import bpy
from mathutils import Vector

UP=Vector((0,0,1))
SIDES=7
RGBA=[
 ('Peepal leaf · jade shadow',(.030,.094,.063)),
 ('Peepal leaf · grey olive',(.067,.127,.072)),
 ('Peepal leaf · muted lime',(.112,.165,.077)),
 ('Peepal leaf · bronze bud',(.147,.101,.047)),
 ('Peepal leaf · cool rim',(.068,.145,.119)),
]

def replace_peepals():
    stems=sorted((o for o in bpy.context.scene.objects if re.fullmatch(r'Peepal bark(?:\.\d+)?',o.name)),key=lambda o:int(o.name.split('.')[-1]) if '.' in o.name else 0)
    if len(stems)!=124:raise ValueError(f'Expected 31 four-section base trees; got {len(stems)} trunk segments')
    trunks=[]
    for o in stems[::4]:
        bottom=min(v.co.z for v in o.data.vertices)
        r=max(math.hypot(v.co.x,v.co.y) for v in o.data.vertices if abs(v.co.z-bottom)<.0001)/1.35
        trunks.append((o.location.x-.08,o.location.y-.01,o.location.z/.12,r))
    discard=('Peepal bark','Peepal branch','Peepal canopy','Crown silhouette','Root flare','Carved bark rib','Sacred red thread')
    for o in tuple(bpy.context.scene.objects):
        if o.name.startswith(discard):
            bpy.data.objects.remove(o,do_unlink=True)
    bark=[bpy.data.materials[f'Bark {i}'] for i in range(5)]
    leaves=[]
    for n,c in RGBA:
        m=bpy.data.materials.new(n)
        m.use_nodes=True
        m.diffuse_color=(*c,1)
        p=m.node_tree.nodes.get('Principled BSDF')
        p.inputs['Base Color'].default_value=(*c,1)
        p.inputs['Roughness'].default_value=.96
        p.inputs['Specular IOR Level'].default_value=.09
        leaves.append(m)
    thread=bpy.data.materials['Sindoor thread']
    # Center each mesh at its own tree so the exporter keeps spatial batching.
    def make_mesh(name,origin,verts,faces,mat,smooth=False):
        if not faces:return
        m=bpy.data.meshes.new(name);m.from_pydata([v-origin for v in verts],[],faces);m.update()
        ob=bpy.data.objects.new(name,m);bpy.context.scene.collection.objects.link(ob);ob.location=origin;m.materials.append(mat)
        if smooth:
            for face in m.polygons:face.use_smooth=True
    def tube(buffer,pts,radii,rng,sides=SIDES,angle=0):
        vs,fs=buffer; start=len(vs)
        for i,(p,rad) in enumerate(zip(pts,radii)):
            t=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
            v=t.cross(UP)
            if v.length<.08:v=t.cross(Vector((0,1,0)))
            v.normalize();u=t.cross(v).normalized()
            for j in range(sides):
                a=angle+j*math.tau/sides
                k=1+.055*math.sin(j*7+i*.4)
                vs.append(p+rad*k*(math.cos(a)*v+math.sin(a)*u))
            if i:
                low=start+(i-1)*sides; high=low+sides
                fs.extend((low+j,low+(j+1)%sides,high+(j+1)%sides,high+j) for j in range(sides))
        fs.append(tuple(reversed(range(start,start+sides))))
        fs.append(tuple(range(len(vs)-sides,len(vs))))
    def leaf(buffer,c,u,v,size,bend):
        vs,fs=buffer; start=len(vs)
        w=u.cross(v).normalized()
        # Broad hearts taper to a single long point. A slight curl catches the rim light.
        outline=[(0,.08),(-.34,.27),(-.29,.58),(0,1.03),(.29,.58),(.34,.27)]
        vs.extend(c+u*(x*size)+v*(y*size)+w*(bend*size*y*y) for x,y in outline)
        fs.append(tuple(range(start,start+6)))
    def clear(pos):
        x,y,z=pos
        shrine=abs(x-.12)<2.38 and 10.97<y<13.91 and .48<z<5.66
        skyline=abs(x-.12)<.69 and 9.65<y<14.1 and 3.7<z<5.62
        return not(shrine or skyline)
    def clear_chain(points):
        for a,b in zip(points,points[1:]):
            steps=max(1,math.ceil((b-a).length/.12))
            if not all(clear(a.lerp(b,j/steps)) for j in range(steps+1)):
                return False
        return True
    for i,(x,y,h,r) in enumerate(trunks):
        rng=random.Random(2062+i*313)
        origin=Vector((x,y,0))
        hero=i<7
        r=max(.21,r)
        buffers=defaultdict(lambda:([],[]))
        shade=defaultdict(lambda:([],[]))
        twist=rng.uniform(0,math.tau)
        lean=Vector((.55*math.cos(twist),.50*math.sin(twist),0))
        pts=[]
        for j,z in enumerate((0,.09,.23,.43,.64,.81,1.00)):
            wob=.10*math.sin(j*1.9+i)
            pts.append(origin+lean*(z*1.05)+Vector((wob*z,0,h*z)))
        tube(buffers[bark[i%3]],pts,[r*k for k in (1.22,.90,.77,.56,.40,.22,.025)],rng,9 if hero else 7,twist)
        root_count=5 if hero else 3
        for j in range(root_count):
            a=twist+j*math.tau/root_count
            d=Vector((math.cos(a),math.sin(a),0))
            spread=1.25 if abs(x)<3 and abs(d.x)>.6 and x*d.x<0 else 2.15
            tube(buffers[bark[(i+j)%3]], [origin+d*r*.58+UP*.48,origin+d*r*1.04+UP*.16,origin+d*r*spread+UP*.025],[r*.27,r*.15,.015],rng,6,twist)
        if hero:
            for j in range(4):
                zz=1.02+j*.038;rad=r*.91
                ring=[origin+Vector((rad*math.cos(a*math.tau/18),rad*math.sin(a*math.tau/18),zz+.018*math.sin(a*.6+j))) for a in range(19)]
                tube(buffers[thread],ring,[.012]*len(ring),rng,4)
        total_limbs=6 if hero else 4
        for j in range(total_limbs):
            a=twist+j*2.399+rng.uniform(-.12,.13)
            if hero and j==0:a=(math.pi if x>0 else 0)+.23*(i%2*2-1)
            d=Vector((math.cos(a),math.sin(a),0))
            side=Vector((-d.y,d.x,0))
            t0=2+(j%3)
            if t0==2 and 7.3<y<14.7 and abs(x)<4 and d.x*x<-.35:continue
            anchor=pts[t0]
            # Bend above the gate; open holes between the broad crowns.
            reach=h*rng.uniform(.22,.32)*(1 if hero else .87)
            up=h*rng.uniform(.11,.22)
            tip=anchor+d*reach+UP*up
            elbow=anchor+d*(reach*.51)+UP*(up*.39)
            if not clear_chain([anchor,elbow,tip]):continue
            tube(buffers[bark[(i+j+1)%4]], [anchor,elbow,tip],[r*.31,r*.18,.017 if hero else .012],rng)
            for k in range(2 if hero else 1):
                hand=(elbow.lerp(tip,.38+k*.40))
                wing=(-1 if k==0 else 1)*rng.uniform(.43,.78)
                terminal=tip+side*wing+UP*rng.uniform(.14,.55)
                if not clear_chain([hand,hand.lerp(terminal,.63)+UP*.12,terminal]):continue
                tube(buffers[bark[(i+j+1)%4]], [hand,hand.lerp(terminal,.63)+UP*.12,terminal],[r*.105,.035,.006],rng,5)
                for s in range(2):
                    spread=h*(.122 if hero else .133)
                    lobe=terminal+d*(.30+s*.36)+side*(s-.5)*.42
                    shoots=5 if hero else 3
                    for q in range(shoots):
                        az=q*math.tau/shoots + rng.uniform(-.30,.30)
                        broad=(d*math.cos(az)+side*math.sin(az)).normalized()
                        twig_start=terminal.lerp(lobe,.31)
                        twig_end=lobe+broad*rng.uniform(spread*.58,spread*1.08)+UP*rng.uniform(-.20,.42)
                        if not clear_chain([twig_start,twig_end]):continue
                        tangent=(twig_end-twig_start).normalized()
                        normal=tangent.cross(UP)
                        if normal.length<.08:normal=side.copy()
                        normal.normalize()
                        if hero or s==0:
                            tube(buffers[bark[3]], [twig_start,twig_end],[.012 if hero else .009,.003],rng,3)
                        for f in ((.31,.49,.67,.87) if hero else (.48,.76,.93)):
                            c=twig_start.lerp(twig_end,f)
                            for lr in (-1,1):
                                v=(tangent*.52+normal*(lr*.76)+UP*rng.uniform(-.66,.1)).normalized()
                                u=v.cross(UP)
                                if u.length<.08:u=normal
                                else:u.normalize()
                                size=rng.uniform(.22,.38) if hero else rng.uniform(.31,.47)
                                weights=(28,39,12,4,17) if f<.65 else (17,37,19,5,22)
                                mt=rng.choices(leaves,weights)[0]
                                bend=rng.uniform(-.30,.17)
                                if all(clear(c+v*(size*f)+u*size*t) for f,t in ((0,0),(.4,-.35),(.4,.35),(1.04,0))):
                                    leaf(shade[mt],c,u,v,size,bend)
        for j,(mt,(v,f)) in enumerate(buffers.items()):
            make_mesh(f'Peepal wood {i:02d}.{j}',origin,v,f,mt,True)
        for j,(mt,(v,f)) in enumerate(shade.items()):
            make_mesh(f'Peepal foliage {i:02d}.{j}',origin,v,f,mt)
    print('Rebuilt',len(trunks),'peepals; original trunk positions preserved',flush=True)
