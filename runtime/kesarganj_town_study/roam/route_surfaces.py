"""Small physical fixes to the offline playtest mesh; leave the film set untouched."""
import bpy
from mathutils import Vector
from math import hypot,atan2

def adjust_stone(objects):
    # An actual gap in the south bridge parapet, aligned to the rising town spur.
    stone=objects['stone']; old=stone.data
    vs=[tuple(v.co) for v in old.vertices]
    # Pull the original shrine foundation behind the new detached stair; the
    # decorative old slab used to cut across the lower three treads.
    for i,(x,y,z) in enumerate(vs):
        if (abs(x-125.5)<1e-4 and (abs(y-65.5)<1e-4 or abs(y-74.5)<1e-4)
            and 5.22<z<6.12):
            vs[i]=(127.44,y,z)
    faces=[]; materials=[]
    def add(face,m):
        faces.append(tuple(face));materials.append(m)
    for face in old.polygons:
        row=[vs[i] for i in face.vertices]
        if all(14.99<x<164.01 and 193<y<194 and 10.18<z<11.01 for x,y,z in row):
            # South rail comprises one long box; replace all six of its faces below.
            continue
        add(face.vertices,face.material_index)
    for lo,hi in ((15,44.25),(50.75,164)):
        j=len(vs)
        vs.extend((x,y,z) for z in (10.19,10.99)
                  for x,y in ((lo,193.04),(hi,193.04),(hi,193.26),(lo,193.26)))
        for f in ((3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)):
            add((i+j for i in f),0)
    mesh=bpy.data.meshes.new('Stone with an open highway turnout')
    mesh.from_pydata(vs,[],faces);mesh.update()
    for m in old.materials:mesh.materials.append(m)
    for p,i in zip(mesh.polygons,materials):p.material_index=i
    stone.data=mesh

def surface(name,pts,width,material,scene):
    """A cross-section with walkable centre and sloped side shoulders (no coplanar skins)."""
    vs=[]
    for i,(x,y,z) in enumerate(pts):
        a,b=pts[max(0,i-1)],pts[min(len(pts)-1,i+1)]
        t=hypot(b[0]-a[0],b[1]-a[1])
        ox,oy=-(b[1]-a[1])/t,(b[0]-a[0])/t
        vs.extend((x+ox*f*width,y+oy*f*width,z+dz)
                  for f,dz in ((1,-.41),(.43,-.008),(0,0),(-.43,-.008),(-1,-.41)))
    mesh=bpy.data.meshes.new(name)
    faces=[(i+j,i+j+1,i+j+6,i+j+5) for i in range(0,len(vs)-5,5) for j in range(4)]
    mesh.from_pydata(vs,[],faces);mesh.update()
    ob=bpy.data.objects.new(name,mesh);scene.collection.objects.link(ob);mesh.materials.append(material)
    return ob.name

def apply(objects,scene):
    adjust_stone(objects)
    # Real ramps, not camera keys: gravel follows the cut above the ghat.
    # Both shoulders converge on the same upper sandstone tread at 1.563 m.
    G=(67,59,1.5634)
    gravel=objects['gravel'].data.materials[0]
    sand=objects['Storybook curved ghat, physical tread mesh'].data.materials[0]
    return (surface('Town turnoff ramp',[(46.73,186.0,8.17),(46.91,188.25,8.66),(47.22,191.0,9.57),
                    (47.4444,193.0,10.251),(47.57,194.15,10.25)],2.5,objects['road'].data.materials[0],scene),
            surface('Aarav ghat approach',[(63.125,61.9167,1.936),(64.02,61.125,1.96),
                    (65.375,60.0833,1.94),(65.875,59.75,1.879),(66.625,59.25,1.682),G],1.10,gravel,scene),
            surface('Ghat shore path',[(63.25,57.5,1.847),(64,57.8,1.91),
                    (64.75,58.1,1.85),(65.75,58.5,1.72),G],1.03,sand,scene))

def station_overlook(objects,scene,station_z,path):
    """Raised side walk along the south face of the railway bridge."""
    # Follow a shallow ramp from the station level to the bridge observation deck.
    end_z=5.15
    length=[0.]
    for a,b in zip(path,path[1:]):
        length.append(length[-1]+hypot(b[0]-a[0],b[1]-a[1]))
    points=[(x,y,station_z+(end_z-station_z)*min(1,d/(length[-1]-3.2)))
            for (x,y),d in zip(path,length)]
    gravel=objects['gravel'].data.materials[0]
    stone=objects['stone'].data.materials[0]
    deck=surface('Station bridge walkway',points,1.45,gravel,scene)
    barriers=[]
    def block(name,center,scale,angle):
        bpy.ops.mesh.primitive_cube_add(size=1,location=center,rotation=(0,0,angle))
        ob=bpy.context.object
        ob.name=name
        ob.scale=scale
        ob.data.materials.append(stone)
        barriers.append(ob.name)
    for i,(a,b) in enumerate(zip(points,points[1:])):
        dx,dy=b[0]-a[0],b[1]-a[1]
        d=hypot(dx,dy)
        side=Vector((-dy/d,dx/d))
        x,y,z=((a[j]+b[j])*.5 for j in range(3))
        if i%4==0 and i>12:
            for sign in (-1,1):
                block('Station walkway pier',(x+side.x*.47*sign,y+side.y*.47*sign,(z+.22)*.5),
                      (.46,.46,z-.22),0)
        if i>12:
            for sign in (-1,1):
                block('Station walkway parapet',(x+side.x*.96*sign,y+side.y*.96*sign,z+.23),
                      (d+.055,.15,.64),atan2(dy,dx))
    x,y,z=points[-1]
    dx,dy=x-points[-2][0],y-points[-2][1]
    d=hypot(dx,dy)
    block('Station overlook end rail',(x-dx/d*.025,y-dy/d*.025,z+.26),(.19,2.0,.69),atan2(dy,dx))
    bpy.ops.object.select_all(action='DESELECT')
    for name in barriers:objects[name].select_set(True)
    bpy.context.view_layer.objects.active=objects[barriers[0]]
    bpy.ops.object.join()
    guard=bpy.context.object
    guard.name='Station walkway masonry'
    bpy.context.view_layer.update()
    return deck,guard.name
