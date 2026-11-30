"""Apply authored, world-anchored tiles to the Grove, not a screen filter."""
from pathlib import Path
from collections import defaultdict
import bpy, sys, math
from mathutils import Vector
base=Path(__file__).resolve().parent
tiles=base/'assets'/'swatches'
out=Path(sys.argv[sys.argv.index('--')+1]).resolve()
out.mkdir(parents=True,exist_ok=True)
S=bpy.context.scene; S.frame_set(1)
tree_study='--peepals' in sys.argv
if tree_study:
    sys.path.insert(0,str(base))
    from peepal_trees import replace_peepals
    replace_peepals()
stem='grove-peepal' if tree_study else 'grove-painted'
profiles={
 'Slate':('stone',.88,.95),'Rain worn flagstone':('path',.72,.88),
 'Bark':('bark',.96,.95),'Lime':('plaster',.91,1.16),
 'Terracotta':('clay',.91,.82),'Lichen':('lichen',.99,.68),
 'Canopy':('leaf',.95,1.18),'Wet clay':('earth',.89,1.04),
}
kept={'GroveGate','Witness'}
painted={}
rain=bpy.data.materials.get('Rainwater')
if rain:
    p=rain.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(.021,.044,.047,1)
    p.inputs['Roughness'].default_value=.86
    p.inputs['Metallic'].default_value=.03
    p.inputs['Specular IOR Level'].default_value=.025
for m in bpy.data.materials:
    k=next((k for k in profiles if m.name.startswith(k)),None)
    if not k or not m.use_nodes:continue
    name,rough,t=profiles[k]
    nd=m.node_tree.nodes; p=nd.get('Principled BSDF')
    tex=nd.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(tiles/(name+'.png')),check_existing=True);tex.image.pack();tex.label='Original gouache swatch';tex.extension='REPEAT';tex.interpolation='Linear'
    m.node_tree.links.new(tex.outputs['Color'],p.inputs['Base Color']);p.inputs['Roughness'].default_value=rough
    p.inputs['Specular IOR Level'].default_value=.22
    painted[m.name]=(name,t)
# Material UVs on actual mesh surfaces before rendering. No camera-dependent coordinates.
def coords(w,n,t,bark=False):
    x,y,z=w; a,b,c=map(abs,n)
    if c>=max(a,b) and not bark:return (x/t,y/t)
    v=y if a>b else x
    return (v/t,z/(t*1.90 if bark else t))
bpy.context.view_layer.update()
for o in tuple(S.objects):
    if o.type!='MESH' or not o.data.materials:continue
    info=painted.get(o.data.materials[0].name)
    if not info:continue
    if o.data.users>1:o.data=o.data.copy()
    uv=o.data.uv_layers.new(name='GouacheUV') if not o.data.uv_layers else o.data.uv_layers.active
    w=o.matrix_world; nt=w.to_3x3().inverted_safe().transposed()
    for f in o.data.polygons:
        normal=nt@f.normal
        for li in f.loop_indices:uv.data[li].uv=coords(w@o.data.vertices[o.data.loops[li].vertex_index].co,normal,info[1],info[0]=='bark')
# Render and WebGL both use these material colors/maps. Geometry is identical to the base.
bpy.ops.object.select_all(action='DESELECT')
deps=bpy.context.evaluated_depsgraph_get(); parts=defaultdict(lambda:([],[],[],None))
for o in tuple(S.objects):
    if o.name in kept or (o.parent and o.parent.name in kept):
        o.select_set(True);continue
    if o.type!='MESH' or o.name.startswith('Distant mist'):continue
    eo=o.evaluated_get(deps);mesh=eo.to_mesh(); m=o.data.materials[0]
    w=o.matrix_world;pos=w.translation;nt=w.to_3x3().inverted_safe().transposed()
    key=(math.floor(pos.x/6),math.floor(pos.y/7),m.name)
    if parts[key][3] is None:parts[key]=([],[],[],m)
    points,faces,uvs,_=parts[key];off=len(points)
    points.extend(w@v.co for v in mesh.vertices)
    info=painted.get(m.name)
    for f in mesh.polygons:
        faces.append(tuple(off+i for i in f.vertices))
        if info:
            n=nt@f.normal
            uvs.extend(coords(points[off+i],n,info[1],info[0]=='bark') for i in f.vertices)
    eo.to_mesh_clear()
batches=[]
for (x,y,n),(pts,faces,uvs,m) in parts.items():
    mesh=bpy.data.meshes.new(n);mesh.from_pydata(pts,[],faces);mesh.update();mesh.materials.append(m)
    if uvs:
        uv=mesh.uv_layers.new(name='GouacheUV')
        for i,v in enumerate(uvs):uv.data[i].uv=v
    ob=bpy.data.objects.new(f'Batch {x} {y} {n}',mesh);S.collection.objects.link(ob);ob.select_set(True);batches.append(ob)
bpy.ops.export_scene.gltf(filepath=str(out/(stem+'.glb')),export_format='GLB',export_animations=False,use_selection=True,export_apply=True,export_lights=False,export_materials='EXPORT')
for ob in batches:bpy.data.objects.remove(ob,do_unlink=True)
# Paint the value hierarchy with illumination: amber porch, cool blue-green distance,
# weaker upper fill. No depth-of-field trick, brush overlay or outlines.
lights={
'Moonlight through canopy':(2700,(.43,.76,.84)),
'Notebook sky fill':(775,(.69,.78,.82)),
'Shrine blue rim':(290,(.43,.62,.65)),
'Shaped warm porch':(300,(1,.59,.28)),
}
for n,(e,c) in lights.items():
    lamp=bpy.data.lights.get(n)
    if lamp:lamp.energy=e;lamp.color=c
# Only camera rays see the painted sky gradient; the vault keeps its own light.
welt=S.world.node_tree
bg=welt.nodes.get('Background');bg.inputs[0].default_value=(.093,.255,.29,1);bg.inputs[1].default_value=.37
coord=welt.nodes.new('ShaderNodeTexCoord'); sz=welt.nodes.new('ShaderNodeSeparateXYZ')
welt.links.new(coord.outputs['Normal'],sz.inputs[0])
ramp=welt.nodes.new('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].position=.0;ramp.color_ramp.elements[0].color=(.079,.205,.207,1)
ramp.color_ramp.elements[1].position=.31;ramp.color_ramp.elements[1].color=(.024,.074,.090,1)
mid=ramp.color_ramp.elements.new(.10);mid.color=(.052,.140,.156,1)
# World 'Normal' points along the inverse ray. Negate Z to grade upward.
neg=welt.nodes.new('ShaderNodeMath');neg.operation='MULTIPLY';neg.inputs[1].default_value=-1
welt.links.new(sz.outputs['Z'],neg.inputs[0]);welt.links.new(neg.outputs[0],ramp.inputs[0])
sky=welt.nodes.new('ShaderNodeBackground');sky.inputs[1].default_value=.90
welt.links.new(ramp.outputs['Color'],sky.inputs[0])
ray=welt.nodes.new('ShaderNodeLightPath');mix=welt.nodes.new('ShaderNodeMixShader')
welt.links.new(ray.outputs['Is Camera Ray'],mix.inputs[0]);welt.links.new(bg.outputs[0],mix.inputs[1]);welt.links.new(sky.outputs[0],mix.inputs[2])
welt.links.new(mix.outputs[0],welt.nodes.get('World Output').inputs['Surface'])
# Clamp isolated glossy fireflies without blurring the surface itself.
S.cycles.sample_clamp_indirect=1.65; S.cycles.sample_clamp_direct=5.5
S.cycles.glossy_bounces=1;S.cycles.samples=52;S.cycles.use_adaptive_sampling=True;S.cycles.adaptive_threshold=.055
S.view_settings.exposure=.51
S.frame_set(54); S.render.resolution_x=720; S.render.resolution_y=960
S.render.filepath=str(out/(stem+'-0054.png'))
bpy.ops.wm.save_as_mainfile(filepath=str(out/(stem+'.blend')))
bpy.ops.render.render(write_still=True)
