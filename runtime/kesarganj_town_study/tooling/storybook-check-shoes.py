"""Compare support under the same evaluated Rhea shoe vertices, all 56 frames."""
import bpy,json
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from math import isfinite
sc=bpy.context.scene
def tree(name):
 o=bpy.data.objects[name]
 return BVHTree.FromPolygons([o.matrix_world@v.co for v in o.data.vertices],[tuple(p.vertices) for p in o.data.polygons])
base=tree('ghat_treads')
new=tree('Storybook curved ghat, physical tread mesh')
char=bpy.data.objects['rhea_body']
rig=bpy.data.objects['rhea_3d']
ll=[char.matrix_local@v.co for v in char.data.vertices]
shoe=[]
for key in ('foot.L','foot.R'):
 x=rig.data.bones[key].head_local.x
 c=[(i,k.z) for i,k in enumerate(ll) if abs(k.x-x)<.073 and -.25<k.y<.015 and k.z<.075]
 assert c, key
 low=min(z for i,z in c)
 shoe+= [i for i,h in c if h<low+.009]
errors=[]; misses=0
for fr in range(1,57):
 sc.frame_set(fr);bpy.context.view_layer.update()
 b=char.evaluated_get(bpy.context.evaluated_depsgraph_get())
 for i in shoe:
  p=b.matrix_world@b.data.vertices[i].co+Vector((0,0,.6))
  a=base.ray_cast(p,(0,0,-1),3)[0]
  z=new.ray_cast(p,(0,0,-1),3)[0]
  if a is None or z is None:misses+=1;continue
  errors.append(abs(a.z-z.z))
assert misses==0,misses
assert max(errors)<.002, max(errors)
print('QATREAD',json.dumps({'samples':len(errors),'max_delta_m':max(errors),'over_2mm':sum(d>.002 for d in errors)},sort_keys=True))
