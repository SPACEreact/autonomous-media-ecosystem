# Build the exported Kesarganj scene in Blender and render the diorama camera with Cycles.
import bpy, json, sys, os, math
import numpy as np
from mathutils import Quaternion, Vector
A = sys.argv[sys.argv.index('--') + 1:]; D, OUT, SAMPLES = A[:3]; PCT = int(A[3]) if len(A) > 3 else 100
meta = json.load(open(os.path.join(D, 'scene.json')))
raw = np.fromfile(os.path.join(D, 'scene.bin'), dtype=np.float32)
blob = lambda i: raw[meta['blobs'][i][0] // 4: meta['blobs'][i][0] // 4 + meta['blobs'][i][1]]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
cam_p = Vector(meta['cam']['p']); fp = Vector(meta['focusPoint'])
images = {}
def image(i):
    if i not in images:
        im = bpy.data.images.load(os.path.join(D, f'tex{i}.png')); im.alpha_mode = 'STRAIGHT'; images[i] = im
    return images[i]
mats = {}
def material(r):
    key = (tuple(round(c, 3) for c in r['color']), r.get('tex', -1), r['alpha'], r['emissive'], 'col' in r or 'icol' in r)
    if key in mats: return mats[key]
    m = bpy.data.materials.new(f"m{len(mats)}"); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = min(1, max(0.35, r['rough'])); b.inputs['Metallic'].default_value = r['metal']
    col = nt.nodes.new('ShaderNodeRGB'); col.outputs[0].default_value = (*r['color'], 1)
    cur = col.outputs[0]
    if key[4]:
        va = nt.nodes.new('ShaderNodeVertexColor'); va.layer_name = 'Col'
        mx = nt.nodes.new('ShaderNodeVectorMath'); mx.operation = 'MULTIPLY'
        nt.links.new(cur, mx.inputs[0]); nt.links.new(va.outputs['Color'], mx.inputs[1]); cur = mx.outputs[0]
    if r.get('tex', -1) >= 0:
        tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = image(r['tex']); tx.interpolation = 'Linear'
        uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'UV'; nt.links.new(uvn.outputs['UV'], tx.inputs['Vector'])
        mx = nt.nodes.new('ShaderNodeVectorMath'); mx.operation = 'MULTIPLY'
        nt.links.new(cur, mx.inputs[0]); nt.links.new(tx.outputs['Color'], mx.inputs[1]); cur = mx.outputs[0]
        if r['alpha']: nt.links.new(tx.outputs['Alpha'], b.inputs['Alpha'])
    nt.links.new(cur, b.inputs['Base Color'])
    if r['emissive']:
        nt.links.new(cur, b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1.5
    if 'col' in r or 'icol' in r or r.get('tex', -1) >= 0:
        b.inputs['Subsurface Weight'].default_value = 0.0
    mats[key] = m; return m
tex_flip = [t['flipY'] for t in meta['textures']]
GC = json.load(open(os.path.join(D, 'ground_cam.json')))
GPV = np.array(GC['proj']).reshape(4, 4).T @ np.array(GC['view']).reshape(4, 4).T
gmat = bpy.data.materials.new('painted-ground'); gmat.use_nodes = True
_nt = gmat.node_tree; _b = _nt.nodes['Principled BSDF']; _b.inputs['Roughness'].default_value = 0.95
_tx = _nt.nodes.new('ShaderNodeTexImage'); _tx.image = bpy.data.images.load(os.path.join(D, 'ground_albedo.png')); _tx.extension = 'EXTEND'
_uv = _nt.nodes.new('ShaderNodeUVMap'); _uv.uv_map = 'GUV'; _nt.links.new(_uv.outputs['UV'], _tx.inputs['Vector'])
_hs = _nt.nodes.new('ShaderNodeHueSaturation'); _hs.inputs['Saturation'].default_value = 1.25; _hs.inputs['Value'].default_value = 0.85
_nt.links.new(_tx.outputs['Color'], _hs.inputs['Color']); _nt.links.new(_hs.outputs['Color'], _b.inputs['Base Color'])
GROUND = ('paper-static-ground', 'paper-static-road', 'paper-static-ridge', 'paper-static-river', 'wheat-field-furrows')
def ground_uv(P):
    h = np.c_[P, np.ones(len(P))] @ GPV.T; ndc = h[:, :2] / h[:, 3:4]
    return (ndc + 1) / 2
seg = (fp - cam_p); segL = seg.length; segD = seg / segL
def occludes(c):  # canopy in front of the focus near the sight line (the game dithers these out)
    v = Vector(c) - cam_p; t = v.dot(segD)
    return 0 < t < segL - 6 and (v - segD * t).length < 9.5
total = 0
for r in meta['meshes']:
    pos = blob(r['pos']).reshape(-1, 3).astype(np.float64); n = r['n']
    idx = blob(r['idx']).astype(np.int64).reshape(-1, 3) if r['idx'] >= 0 else np.arange(n).reshape(-1, 3)
    col = blob(r['col']).reshape(-1, 3) if 'col' in r else None
    uv = blob(r['uv']).reshape(-1, 2).astype(np.float64) if 'uv' in r else None
    if uv is not None and not tex_flip[r['tex']]: uv[:, 1] = 1 - uv[:, 1]
    if 'inst' in r:
        M = blob(r['inst']).reshape(-1, 4, 4).transpose(0, 2, 1)   # three stores column-major
        keep = np.ones(len(M), bool)
        if False:
            keep = np.array([not occludes(m[:3, 3]) for m in M])
        M = M[keep]; k = len(M)
        if k == 0: continue
        P = np.einsum('kij,nj->kni', M[:, :3, :3], pos) + M[:, None, :3, 3]
        P = P.reshape(-1, 3); I = (idx[None] + (np.arange(k) * n)[:, None, None]).reshape(-1, 3)
        C = None
        if 'icol' in r: ic = blob(r['icol']).reshape(-1, 3)[keep]; C = np.repeat(ic, n, axis=0) * (np.tile(col, (k, 1)) if col is not None else 1)
        elif col is not None: C = np.tile(col, (k, 1))
        UV = None
        if uv is not None:
            if 'rect' in r:
                R = blob(r['rect']).reshape(-1, 4)[keep]; base = blob(r['uv']).reshape(-1, 2).astype(np.float64)
                u = R[:, None, 0] + base[None, :, 0] * (R[:, None, 2] - R[:, None, 0]); vv = R[:, None, 1] + base[None, :, 1] * (R[:, None, 3] - R[:, None, 1])
                if not tex_flip[r['tex']]: vv = 1 - vv
                UV = np.stack([u, vv], -1).reshape(-1, 2)
            else: UV = np.tile(uv, (k, 1))
    else:
        P, I, C, UV = pos, idx, col, uv
    me = bpy.data.meshes.new(r['name'])
    me.vertices.add(len(P)); me.vertices.foreach_set('co', P.astype(np.float32).ravel())
    me.loops.add(I.size); me.loops.foreach_set('vertex_index', I.astype(np.int32).ravel())
    me.polygons.add(len(I)); me.polygons.foreach_set('loop_start', np.arange(0, I.size, 3, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(len(I), 3, np.int32))
    me.update(calc_edges=True); me.validate(clean_customdata=False)
    if C is not None:
        a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); c4 = np.ones((len(P), 4), np.float32); c4[:, :3] = C; a.data.foreach_set('color', c4.ravel())
    if UV is not None:
        l = me.uv_layers.new(name='UV'); l.data.foreach_set('uv', UV[I.ravel()].astype(np.float32).ravel())
    if r['name'].startswith(GROUND):
        l = me.uv_layers.new(name='GUV'); l.data.foreach_set('uv', ground_uv(P)[I.ravel()].astype(np.float32).ravel())
        me.materials.append(gmat)
    else: me.materials.append(material(r))
    me.polygons.foreach_set('use_smooth', np.ones(len(I), bool))
    ob = bpy.data.objects.new(r['name'], me); sc.collection.objects.link(ob); total += len(I)
print('triangles', total)
# camera (three and Blender cameras both look down -Z with +Y up; the town is Z-up in both)
q = meta['cam']['q']; cam = bpy.data.cameras.new('diorama'); cob = bpy.data.objects.new('diorama', cam); sc.collection.objects.link(cob)
cob.location = cam_p; cob.rotation_mode = 'QUATERNION'; cob.rotation_quaternion = Quaternion((q[3], q[0], q[1], q[2]))
cam.sensor_fit = 'VERTICAL'; cam.angle_y = math.radians(meta['cam']['fov']); cam.clip_end = 900
# miniature look: shallow depth of field focused on the walker's spot
cam.dof.use_dof = True; cam.dof.focus_distance = meta['focus']; cam.dof.aperture_fstop = 1.0; cam.dof.aperture_blades = 7
sc.camera = cob
# late-afternoon sun (the game's 17:00 golden palette) and physical sky
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 5.0; sun.angle = math.radians(1.2); sun.color = (1.0, 0.84, 0.66)
so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(float(os.environ.get('SX', 50))), 0, math.radians(float(os.environ.get('SZ', -125))))
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree
sky = nt.nodes.new('ShaderNodeTexSky')
try: sky.sky_type = 'NISHITA'
except Exception: pass
for attr, val in (('sun_elevation', math.radians(28)), ('sun_rotation', math.radians(215)), ('air_density', 1.4), ('dust_density', 2.5), ('sun_disc', False)):
    if hasattr(sky, attr): setattr(sky, attr, val)
nt.links.new(sky.outputs['Color'], nt.nodes['Background'].inputs['Color']); nt.nodes['Background'].inputs['Strength'].default_value = 0.28
# soft haze for depth
# (a world volume would also swallow the sun's shadow rays, so haze is done in compositing via mist)
sc.view_layers[0].use_pass_mist = True; w.mist_settings.start = 30; w.mist_settings.depth = 260; w.mist_settings.falloff = 'QUADRATIC'
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = int(SAMPLES); sc.cycles.use_denoising = True
sc.cycles.max_bounces = 4; sc.cycles.volume_bounces = 0; sc.cycles.volume_step_rate = 8
sc.render.resolution_x, sc.render.resolution_y = meta['render']; sc.render.resolution_percentage = PCT
sc.view_settings.view_transform = 'Standard'; sc.view_settings.exposure = -0.1
try: sc.view_settings.look = 'None'
except Exception: pass
sc.render.filepath = OUT
bpy.ops.render.render(write_still=True); print('wrote', OUT)
