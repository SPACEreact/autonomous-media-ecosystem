import bpy, sys, os, math
out_dir = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
place = {'cart': (0, 0, 0), 'kuan': (4.2, 1.5, 0), 'hal': (-1.5, 2.6, 0), 'kudal': (1.6, 2.3, 0), 'hansiya': (2.3, 2.6, 0.05), 'clods': (0.5, 3.2, 0.03)}
for n, p in place.items():
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(out_dir, n + '.glb'))
    for o in set(bpy.context.scene.objects) - before:
        if o.parent is None: o.location = (o.location[0] + p[0], o.location[1] + p[1], o.location[2] + p[2])
        if n == 'kudal' and o.parent is None: o.rotation_euler = (0, math.radians(-78), 0); o.location.z += 0.05
        if n == 'hansiya' and o.parent is None: o.rotation_euler = (math.radians(90), 0, 0)
bpy.ops.mesh.primitive_plane_add(size=40)
g = bpy.context.active_object; m = bpy.data.materials.new('ground'); m.use_nodes = True
m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.42, 0.32, 0.2, 1); g.data.materials.append(m)
bpy.ops.object.light_add(type='SUN', rotation=(math.radians(50), math.radians(10), math.radians(140))); bpy.context.active_object.data.energy = 4.5; bpy.context.active_object.data.angle = math.radians(3)
w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.55, 0.7, 0.9, 1); w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.8
bpy.ops.object.camera_add(location=(-5.2, -6.0, 3.4)); cam = bpy.context.active_object; bpy.context.scene.camera = cam
cam.data.lens = 35
tgt = bpy.data.objects.new('t', None); tgt.location = (1.0, 1.4, 0.6); bpy.context.scene.collection.objects.link(tgt)
c = cam.constraints.new('TRACK_TO'); c.target = tgt
s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 48; s.cycles.device = 'CPU'
s.render.resolution_x, s.render.resolution_y = 1280, 720; s.view_settings.view_transform = 'AgX'
s.render.filepath = os.path.join(out_dir, 'props_cycles.png'); bpy.ops.render.render(write_still=True)
print('rendered')
