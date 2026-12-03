# Blender pass over Forma props: clean normals, light bevels, merge per prop, plus procedural soil clods.
import bpy, sys, os, math, random
props_dir, out_dir = sys.argv[sys.argv.index('--') + 1:]
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def finish(name, path):
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in objs:
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.shade_auto_smooth(angle=math.radians(35))
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=False, export_apply=True, export_yup=True)
    tris = sum(len(o.data.polygons) for o in objs)
    print('wrote', name, os.path.getsize(path), 'bytes', tris, 'faces')
for name in ['kudal', 'hansiya', 'hal', 'cart', 'kuan']:
    reset()
    bpy.ops.import_scene.gltf(filepath=os.path.join(props_dir, name + '.glb'))
    for o in list(bpy.context.scene.objects):
        if o.type == 'MESH':
            o.name = f'farm-{name}-{o.name}'
            if name in ('cart', 'kuan', 'hal'):
                m = o.modifiers.new('bevel', 'BEVEL'); m.width = 0.006; m.segments = 1; m.limit_method = 'ANGLE'
    finish(name, os.path.join(out_dir, f'{name}.glb'))
# soil clods + field stones: displaced icospheres with baked vertex colour variation
reset()
random.seed(7)
mat = bpy.data.materials.new('soil'); mat.use_nodes = True
bsdf = mat.node_tree.nodes['Principled BSDF']; bsdf.inputs['Roughness'].default_value = 0.95
attr = mat.node_tree.nodes.new('ShaderNodeVertexColor'); attr.layer_name = 'Col'
mat.node_tree.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
tex = bpy.data.textures.new('lump', 'VORONOI'); tex.noise_scale = 0.35
for i in range(8):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1.0, location=(i * 3.0, 0, 0))
    o = bpy.context.active_object; o.name = f'farm-clod-{i}'
    o.scale = (1.0, 0.75 + random.random() * 0.4, 0.55 + random.random() * 0.3)
    d = o.modifiers.new('disp', 'DISPLACE'); d.texture = tex; d.strength = 0.35 + random.random() * 0.2; d.texture_coords = 'GLOBAL'
    dec = o.modifiers.new('dec', 'DECIMATE'); dec.ratio = 0.35
    bpy.ops.object.modifier_apply(modifier='disp'); bpy.ops.object.modifier_apply(modifier='dec')
    me = o.data; col = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
    base = (0.36 + random.random() * 0.08, 0.24 + random.random() * 0.05, 0.15)
    for li, loop in enumerate(me.loops):
        v = me.vertices[loop.vertex_index].co
        k = 0.8 + 0.25 * math.sin(v.x * 7 + v.y * 5) * math.cos(v.z * 6) + (0.12 if v.z > 0.35 else 0.0)
        col.data[li].color = (base[0] * k, base[1] * k, base[2] * k, 1)
    me.materials.append(mat)
    o.scale = [s * 0.05 for s in o.scale]
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.transform_apply(scale=True)
finish('clods', os.path.join(out_dir, 'clods.glb'))
