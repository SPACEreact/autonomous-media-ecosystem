import bpy,hashlib,struct
sc=bpy.context.scene
ob=bpy.data.objects['ghat_treads']
digest=hashlib.sha256()
for v in ob.data.vertices:digest.update(struct.pack('<fff',*(ob.matrix_world@v.co)))
arm=bpy.data.objects['rhea_3d']
for f in range(1,57):
 sc.frame_set(f)
 bpy.context.view_layer.update()
 for b in arm.pose.bones:
  for row in arm.matrix_world@b.matrix:
   digest.update(struct.pack('<ffff',*row))
print('QA',digest.hexdigest(),len(arm.pose.bones))
