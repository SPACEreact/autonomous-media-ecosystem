"""Compare three optional lighting palettes on the same baked Storybook Ghat."""
import bpy, sys
from pathlib import Path
from mathutils import Vector
import json
a=sys.argv[sys.argv.index('--')+1:]
label,out=a[0],Path(a[1]).resolve()
out.mkdir(parents=True,exist_ok=True)
def colour(h):
    h=h.lstrip('#')
    def l(c):
        c=int(c,16)/255
        return c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4
    return tuple(l(h[i:i+2]) for i in (0,2,4))+(1,)
profiles={
    'A':{
      'sky':['e8cb89','c5c79a','889e84','527575'],
      'water':['2e5854','588574','8e9c76'],'glow':'e1bd72',
      'peepal':['1a332e','36513c','696e47'],'bark':['102622','293e31','526044'],
      'forest':['436054','567461','6f8670'],'ground':['334f42','546d51','768360'],
      'ridges':[['577571','6c8a76','829480'],['6a8780','8ba190','9eaa90'],['829c95','9aaa91','afb093']],
      'stones':['38504a','4c6252','64735b'],'edges':['6e7e62','60755e','75846a'],
      'shrine':['7d7851','a19464','c7ac73'],'ripple':['d2bb78','ac9b68','799781','50776d','a6a576','e5c486'],
      'sun':1.5,'fill':1.0,'fog':0,'length':1.00,
    },
    'B':{
      'sky':['efdcad','d1d3b7','a1b7b1','799a9c'],
      'water':['446d6d','73a19b','9eb9a5'],'glow':'dbca9a',
      'peepal':['1f3b39','3c5c54','657f67'],'bark':['1b3433','335251','566f5f'],
      'forest':['587c76','71948a','93aa97'],'ground':['3f645c','628777','86a28c'],
      'ridges':[['779b94','8faaa0','a2b3a5'],['91afa7','a5bcb1','b7c5b7'],['a3bbb7','b7c7be','c6cfc0']],
      'stones':['405f5b','597770','748d7e'],'edges':['87998b','738f83','8aa092'],
      'shrine':['8f997d','b8b995','d9ceb0'],'ripple':['d0c396','b8b791','92b0a3','688e88','adbbab','dccdaa'],
      'sun':1.05,'fill':1.12,'fog':.008,'length':1.12,
    },
    'C':{
      'sky':['d6ad73','bd9f81','65778b','354f6b'],
      'water':['183e4a','2d5b61','577974'],'glow':'d89a53',
      'peepal':['101f29','203a41','37544f'],'bark':['0d1c26','1b3137','38524c'],
      'forest':['2f4b55','43626a','617780'],'ground':['263c44','375356','516c67'],
      'ridges':[['46636d','5d7580','74838a'],['637d88','82939d','96999c'],['778b98','97a0a5','aeaaa4']],
      'stones':['253c46','3c525b','576b6c'],'edges':['626d75','526a70','64777b'],
      'shrine':['656750','867553','ae8a5d'],'ripple':['cca160','9e835f','5e807c','355f67','818776','e4ae65'],
      'sun':.75,'fill':.72,'fog':.0037,'length':.79,
    },
}
p=profiles[label]
materials=bpy.data.materials
sc=bpy.context.scene
sc.frame_set(25)
cam=bpy.data.objects['01-under-the-peepal']
sc.camera=cam

# Resolve shared-material names even when the baseline scene keeps an unused older material.
def mat_obj(name):
    o=bpy.data.objects.get(name)
    if not o or not len(o.data.materials):raise RuntimeError(f'Missing object material {name}')
    return o.data.materials[0]
def ramp(mat):
    return next(n for n in mat.node_tree.nodes if n.type=='VALTORGB').color_ramp
def palette(mat,colours):
    for e,c in zip(ramp(mat).elements,colours):e.color=colour(c)
def varied(colours,i,delta=4):
    bump=((i*7)%9-4)*delta/4
    return [''.join(f'{round(max(0,min(255,int(c[j:j+2],16)+bump))):02x}' for j in (0,2,4)) for c in colours]
palette(mat_obj('hero bark'),p['bark'])
for i in range(5):
    palette(mat_obj(f'peepal{i}'),varied(p['peepal'],i,14))
for i in range(8):
    mat=mat_obj(f'leaf{i}')
    palette(mat,varied(p['forest'],i,7))
    # Smoother far leaves, with softer textural contrast rather than simply a new tint.
    for node in mat.node_tree.nodes:
        if node.type=='TEX_NOISE':node.inputs['Detail'].default_value=1.25;node.inputs['Roughness'].default_value=.50
for i in range(3):palette(mat_obj(f'Misted depth ridge {i}'),p['ridges'][i])
for name in ('ground','bank','grass','wood'):
    palette(mat_obj(name),p['ground'] if name!='wood' else p['bark'])
st=bpy.data.objects['Storybook curved ghat, physical tread mesh']
for i,m in enumerate(st.data.materials):palette(m,varied(p['stones'],i,9))
for i in range(1,4):palette(mat_obj(f'fleck{i}'),[p['edges'][i-1]]*3)
for i,c in enumerate(p['ripple']):palette(mat_obj(f'ripple{i}'),[c]*3)
for name,mult in [('Shrine plinth course 2',0),('Shrine plinth course 3',5)]:
    palette(mat_obj(name),varied(p['shrine'],mult,7))
water=mat_obj('water')
palette(water,p['water'])
node=next(n for n in water.node_tree.nodes if n.type=='MIX_RGB')
node.inputs[2].default_value=colour(p['glow'])
# The scalar in DIVIDE is linked. Multiply the existing width by the requested variant scale.
div=next(n for n in water.node_tree.nodes if n.type=='MATH' and n.operation=='DIVIDE')
link=div.inputs[1].links[0]
old=link.from_socket
water.node_tree.links.remove(link)
mul=water.node_tree.nodes.new('ShaderNodeMath');mul.operation='MULTIPLY';mul.inputs[1].default_value=p['length']
water.node_tree.links.new(old,mul.inputs[0]);water.node_tree.links.new(mul.outputs[0],div.inputs[1])
sky=next(n for n in sc.world.node_tree.nodes if n.type=='VALTORGB')
for e,c in zip(sky.color_ramp.elements,p['sky']):e.color=colour(c)
bpy.data.objects['Warm morning'].data.energy=p['sun']
for name in ('Water bounce','Warm edge on coat'):
    bpy.data.objects[name].data.energy*=p['fill']
if label=='C':
    door=bpy.data.objects['Quiet amber doorway']
    lamp=bpy.data.materials.new('Dusk • amber threshold');lamp.use_nodes=True
    n=lamp.node_tree.nodes.new('ShaderNodeEmission');n.inputs[0].default_value=colour('f4b96d');n.inputs[1].default_value=1.12
    lamp.node_tree.links.new(n.outputs[0],lamp.node_tree.nodes.get('Material Output').inputs[0])
    door.data.materials[0]=lamp
if p['fog']:
    bpy.ops.mesh.primitive_cube_add(size=1,location=(114,67,2.55))
    fog=bpy.context.object;fog.name=f'{label} • low river air'
    fog.scale=(67,102,5.15)
    m=bpy.data.materials.new(f'{label} • aerial perspective');m.use_nodes=True
    t=m.node_tree; t.nodes.clear()
    vol=t.nodes.new('ShaderNodeVolumePrincipled')
    vol.inputs['Color'].default_value=colour('d6e0d5' if label=='B' else 'bca99a')
    vol.inputs['Anisotropy'].default_value=.13
    geo=t.nodes.new('ShaderNodeNewGeometry')
    sep=t.nodes.new('ShaderNodeSeparateXYZ');t.links.new(geo.outputs['Position'],sep.inputs[0])
    rampz=t.nodes.new('ShaderNodeMapRange');rampz.clamp=True
    for i,x in [(1,.25),(2,6.5),(3,p['fog']),(4,p['fog']*.10)]:rampz.inputs[i].default_value=x
    t.links.new(sep.outputs['Z'],rampz.inputs[0]);t.links.new(rampz.outputs[0],vol.inputs['Density'])
    v=t.nodes.new('ShaderNodeOutputMaterial');t.links.new(vol.outputs['Volume'],v.inputs['Volume']);fog.data.materials.append(m)

outp={'variant':label,'camera_world':list(cam.matrix_world.translation),'camera_angle':list(cam.rotation_euler),'lens':cam.data.lens,'frame':sc.frame_current,'camera_shift':cam.data.shift_y,'look_profile':p}
(out/f'{label}.json').write_text(json.dumps(outp,indent=2)+'\n')
sc.cycles.seed=618
sc.cycles.samples=24
sc.cycles.max_bounces=3
sc.cycles.volume_bounces=0
sc.render.threads_mode='AUTO'
sc.render.resolution_x=600;sc.render.resolution_y=848;sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'
sc.render.filepath=str(out/f'{label}.png')
if '--setup-only' not in a: bpy.ops.render.render(write_still=True)
