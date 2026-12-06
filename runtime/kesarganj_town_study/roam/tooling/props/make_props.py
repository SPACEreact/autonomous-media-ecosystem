"""Story props for "आईना", modelled procedurally in Blender and exported as GLB.

    uv run --with bpy==5.3.0 --with pillow python make_props.py -- <out_dir>

Writes tractor.glb, hospital.glb, lota.glb, kulhad.glb, envelope.glb, ledger.glb,
sabzi_stall.glb and bench.glb. Extra names after <out_dir> build only those (e.g. `-- models bench`). Axes match the town's car props: forward +X, up +Z in Blender (glTF Y-up on
export). Wheels are separate nodes named wheel_<id>_r<radius cm>; their axle is the node's
glTF Z axis, which is what the film director spins (wheelAxis: 'z').
The hospital sign is drawn with a shaping text engine (Pillow + raqm, Noto Sans Devanagari),
because Blender's text objects do not form Devanagari conjuncts.
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix

OUT = sys.argv[sys.argv.index('--') + 1]
os.makedirs(OUT, exist_ok=True)
FONT = '/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf'


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def lin(h):
    h = h.strip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c) + (1.0,)


MATS = {}


def mat(name, hexc, rough=0.7, metal=0.0, image=None):
    key = (name, hexc, image)
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(hexc); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if image:
        tx = m.node_tree.nodes.new('ShaderNodeTexImage'); tx.image = image
        m.node_tree.links.new(tx.outputs['Color'], b.inputs['Base Color'])
    MATS[key] = m
    return m


def obj(name, bm, material, parent=None, smooth=False):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if smooth:
        for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    me.materials.append(material)
    if parent: o.parent = parent
    return o


def box(name, size, loc, material, parent=None, bevel=0.0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts); bmesh.ops.translate(bm, vec=Vector(loc), verts=bm.verts)
    if bevel > 0: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect='EDGES')
    return obj(name, bm, material, parent)


def cyl(name, r, depth, loc, material, axis='Z', seg=24, parent=None, r2=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=depth)
    if axis == 'X': bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'Y'))
    if axis == 'Y': bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'))
    bmesh.ops.translate(bm, vec=Vector(loc), verts=bm.verts)
    return obj(name, bm, material, parent, smooth=True)


def lathe(name, profile, material, seg=40, parent=None, loc=(0, 0, 0)):
    """profile: [(r, z), ...] bottom to top, revolved about Z"""
    bm = bmesh.new(); rings = []
    for (r, z) in profile:
        ring = [bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for a in [k / seg * 2 * math.pi for k in range(seg)]]
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(seg):
            bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    if profile[0][0] > 1e-4: bm.faces.new(list(reversed(rings[0])))
    bmesh.ops.translate(bm, vec=Vector(loc), verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj(name, bm, material, parent, smooth=True)


def export(name):
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True)
    print('wrote', path, os.path.getsize(path))


def tyre(name, r, w, loc, parent, lugs=18):
    """a wheel node with its own origin at the hub (axle = Blender Y): tyre, rim, hub, tread lugs"""
    e = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(e)
    e.location = loc; e.parent = parent
    rub = mat('rubber', '1b1a19', 0.95); rim = mat('rim_orange', 'd9862b', 0.5, 0.2)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=36, radius1=r * 0.93, radius2=r * 0.93, depth=w)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'))
    obj(name + '_tyre', bm, rub, e, smooth=True)
    for k in range(lugs):                                  # chevron lugs make rolling read on screen
        a = k / lugs * 2 * math.pi
        for sgn in (-1, 1):
            bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
            bmesh.ops.scale(bm, vec=Vector((r * 0.16, w * 0.46, r * 0.09)), verts=bm.verts)
            bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(sgn * 0.45, 3, 'Z'))
            bmesh.ops.translate(bm, vec=Vector((0, sgn * w * 0.24, r * 0.96)), verts=bm.verts)
            bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(a + (0.5 / lugs * 2 * math.pi if sgn > 0 else 0), 3, 'Y'))
            obj(f'{name}_lug{k}{sgn}', bm, rub, e)
    cyl(name + '_rim', r * 0.6, w * 1.02, (0, 0, 0), rim, axis='Y', seg=24, parent=e)
    cyl(name + '_hub', r * 0.18, w * 1.1, (0, 0, 0), mat('hub', '5a5650', 0.4, 0.6), axis='Y', seg=12, parent=e)
    return e


# ------------------------------------------------------------------------------------------- tractor
def tractor():
    reset()
    root = bpy.data.objects.new('tractor', None); bpy.context.scene.collection.objects.link(root)
    red = mat('tractor_red', 'b3261e', 0.45, 0.1); dark = mat('tractor_dark', '2b2a28', 0.6, 0.3)
    steel = mat('steel', '8d8a84', 0.35, 0.8); seat = mat('seat', '1d1d1d', 0.8)
    # hood and engine: front sits ahead of the rear axle (x=0); long nose toward +X
    box('hood', (1.55, 0.62, 0.55), (1.05, 0, 1.02), red, root, bevel=0.04)
    box('grille', (0.06, 0.58, 0.5), (1.84, 0, 1.0), mat('grille', '1a1a1a', 0.5, 0.5), root)
    for k in range(6): box(f'grille_bar{k}', (0.07, 0.54, 0.02), (1.86, 0, 0.8 + k * 0.075), steel, root)
    box('engine', (1.3, 0.5, 0.42), (1.0, 0, 0.6), dark, root)
    box('axle_beam', (0.12, 1.2, 0.12), (1.55, 0, 0.42), dark, root)
    box('chassis', (1.2, 0.55, 0.35), (0.15, 0, 0.75), red, root, bevel=0.03)
    for s in (-1, 1):                                       # rear fenders arch over the big wheels
        bm = bmesh.new()
        segs = 14
        for i in range(segs):
            a0, a1 = math.pi * i / segs, math.pi * (i + 1) / segs
            for (aa, bb) in [(a0, a1)]:
                pass
        # fender as a curved strip
        vs = []
        for i in range(segs + 1):
            a = math.pi * 0.05 + math.pi * 0.9 * i / segs
            x, z = 0.86 * math.cos(a), 0.86 * math.sin(a) + 0.72
            vs.append(((x, s * 0.5, z), (x, s * 0.92, z)))
        bmv = [(bm.verts.new(a), bm.verts.new(b)) for a, b in vs]
        for (a, b), (c, d) in zip(bmv, bmv[1:]): bm.faces.new((a, b, d, c))
        o = obj(f'fender{s}', bm, red, root)
        sol = o.modifiers.new('s', 'SOLIDIFY'); sol.thickness = 0.03
    box('seat_post', (0.08, 0.08, 0.35), (-0.2, 0, 1.05), dark, root)
    box('seat', (0.42, 0.46, 0.1), (-0.25, 0, 1.25), seat, root, bevel=0.04)
    box('seat_back', (0.08, 0.42, 0.32), (-0.46, 0, 1.42), seat, root, bevel=0.03)
    cyl('steer_col', 0.03, 0.65, (0.32, 0, 1.38), dark, parent=root)
    bpy.data.objects['steer_col'].rotation_euler = (0, -0.55, 0)
    stw = cyl('steering', 0.2, 0.03, (0.2, 0, 1.66), dark, parent=root, seg=24)
    stw.rotation_euler = (0, -0.55, 0)
    cyl('exhaust', 0.045, 0.85, (1.45, 0.22, 1.68), dark, parent=root)
    cyl('exhaust_cap', 0.06, 0.06, (1.45, 0.22, 2.12), dark, parent=root)
    cyl('lamp_l', 0.08, 0.08, (1.82, 0.36, 1.18), steel, axis='X', parent=root)
    cyl('lamp_r', 0.08, 0.08, (1.82, -0.36, 1.18), steel, axis='X', parent=root)
    box('drawbar', (0.5, 0.12, 0.08), (-0.75, 0, 0.55), dark, root)
    # wheels: rear 72 cm radius, front 40 cm
    tyre('wheel_RL_r72', 0.72, 0.38, (0, 0.72, 0.72), root)
    tyre('wheel_RR_r72', 0.72, 0.38, (0, -0.72, 0.72), root)
    tyre('wheel_FL_r40', 0.40, 0.18, (1.55, 0.6, 0.4), root)
    tyre('wheel_FR_r40', 0.40, 0.18, (1.55, -0.6, 0.4), root)
    export('tractor')


# ------------------------------------------------------------------------------------------- hospital
def sign_image(text_hi, text_en, w=1024, h=256):
    from PIL import Image, ImageDraw, ImageFont
    im = Image.new('RGB', (w, h), (22, 92, 64)); d = ImageDraw.Draw(im)
    d.rectangle([8, 8, w - 9, h - 9], outline=(240, 236, 220), width=6)
    # red cross
    cx, cy, s = 120, h // 2, 70
    d.rectangle([cx - s, cy - s, cx + s, cy + s], fill=(245, 242, 235))
    d.rectangle([cx - 20, cy - 56, cx + 20, cy + 56], fill=(200, 30, 36)); d.rectangle([cx - 56, cy - 20, cx + 56, cy + 20], fill=(200, 30, 36))
    f1 = ImageFont.truetype(FONT, 104, layout_engine=ImageFont.Layout.RAQM)
    f2 = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 34) if os.path.exists('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf') else f1
    d.text((240, 18), text_hi, font=f1, fill=(250, 246, 232))
    d.text((246, 182), text_en, font=f2, fill=(230, 222, 190))
    path = os.path.join(OUT, '_sign.png'); im.save(path)
    img = bpy.data.images.load(path); img.pack(); os.remove(path)
    return img


def uv_box_front(o):
    """planar UVs over the sign's front face (-Y side): x,z -> u,v"""
    me = o.data; uv = me.uv_layers.new(name='UVMap')
    xs = [v.co.x for v in me.vertices]; zs = [v.co.z for v in me.vertices]
    x0, x1, z0, z1 = min(xs), max(xs), min(zs), max(zs)
    for p in me.polygons:
        for li in p.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = ((v.x - x0) / (x1 - x0), (v.z - z0) / (z1 - z0))


def hospital():
    reset()
    root = bpy.data.objects.new('hospital', None); bpy.context.scene.collection.objects.link(root)
    wall = mat('hosp_wall', 'efe9dc', 0.85); band = mat('hosp_band', '3f8a5c', 0.7); trim = mat('hosp_trim', 'b8ad96', 0.8)
    glass = mat('hosp_glass', '2e3c44', 0.15, 0.3); door = mat('hosp_door', '6b4a2e', 0.6); stepm = mat('hosp_step', '9b9488', 0.9)
    # front faces -Y. 11 m wide, 7 m deep, two storeys
    box('block', (11.0, 7.0, 6.6), (0, 3.5, 3.3), wall, root)
    box('plinth', (11.4, 7.4, 0.45), (0, 3.5, 0.22), trim, root)
    box('band1', (11.08, 7.08, 0.28), (0, 3.5, 3.25), band, root)
    box('parapet', (11.2, 7.2, 0.5), (0, 3.5, 6.85), band, root)
    box('porch_roof', (4.2, 2.2, 0.18), (0, -1.0, 3.0), trim, root)
    for x in (-1.9, 1.9): box(f'porch_col{x}', (0.22, 0.22, 2.9), (x, -1.9, 1.5), wall, root)
    for k in range(3): box(f'step{k}', (3.6 - k * 0.3, 0.9 - k * 0.25, 0.15), (0, -1.55 + k * 0.12, 0.08 + k * 0.15), stepm, root)
    box('door', (1.6, 0.08, 2.3), (0, -0.03, 1.6), door, root)
    for x in (-4.0, -2.4, 2.4, 4.0):
        for z, hgt in ((1.75, 1.4), (4.75, 1.4)):
            box(f'win{x}{z}', (1.0, 0.08, hgt), (x, -0.03, z), glass, root)
            box(f'sill{x}{z}', (1.2, 0.2, 0.08), (x, -0.08, z - hgt / 2 - 0.04), trim, root)
    for z in (4.75,):
        box(f'win0{z}', (1.0, 0.08, 1.4), (0, -0.03, z), glass, root)
    img = sign_image('सरकारी अस्पताल', 'GOVERNMENT HOSPITAL')
    s = box('sign', (5.2, 0.1, 1.3), (0, -1.0 - 1.1, 3.75), mat('hosp_sign', 'ffffff', 0.6, image=img), root)
    uv_box_front(s)
    for x in (-2.3, 2.3): box(f'sign_post{x}', (0.08, 0.08, 0.7), (x, -2.1, 3.35), trim, root)
    # ambulance-red cross lamp over the door
    box('cross_v', (0.12, 0.06, 0.45), (0, -0.08, 2.95), mat('red', 'c11d24', 0.5), root)
    box('cross_h', (0.45, 0.06, 0.12), (0, -0.08, 2.95), mat('red', 'c11d24', 0.5), root)
    export('hospital')


# ------------------------------------------------------------------------------------------- hand props
def lota():
    reset()
    brass = mat('brass', 'c8963a', 0.28, 1.0)
    prof = [(0.0, 0.0), (0.035, 0.0), (0.045, 0.006), (0.06, 0.03), (0.072, 0.06), (0.068, 0.09), (0.05, 0.115), (0.034, 0.13), (0.03, 0.145), (0.042, 0.158), (0.046, 0.162), (0.04, 0.164), (0.028, 0.15), (0.026, 0.13)]
    lathe('lota', prof, brass)
    export('lota')


def kulhad():
    reset()
    clay = mat('clay', 'a3573a', 0.9)
    prof = [(0.0, 0.0), (0.022, 0.0), (0.026, 0.004), (0.034, 0.05), (0.036, 0.075), (0.033, 0.075), (0.031, 0.05), (0.02, 0.008), (0.0, 0.008)]
    lathe('kulhad', prof, clay)
    lathe('chai', [(0.0, 0.06), (0.032, 0.06)], mat('chai', 'b88250', 0.3))
    export('kulhad')


def envelope():
    reset()
    root = bpy.data.objects.new('envelope', None); bpy.context.scene.collection.objects.link(root)
    box('env', (0.2, 0.012, 0.11), (0, 0, 0), mat('paper', 'eee4cf', 0.8), root, bevel=0.002)
    box('flap', (0.2, 0.004, 0.035), (0, -0.007, 0.035), mat('paper2', 'e2d6bc', 0.8), root)
    box('notes', (0.15, 0.008, 0.03), (0.01, 0.0, 0.065), mat('notes', '7e8f6a', 0.7), root)
    box('seal', (0.025, 0.004, 0.012), (0, -0.0095, 0.02), mat('tilak_red', 'b0201c', 0.5), root)
    export('envelope')


def ledger():
    reset()
    root = bpy.data.objects.new('ledger', None); bpy.context.scene.collection.objects.link(root)
    box('cover', (0.32, 0.13, 0.045), (0, 0, 0), mat('bahi_red', '9e1b1b', 0.75), root, bevel=0.004)
    box('pages', (0.315, 0.12, 0.036), (0.004, 0, 0), mat('pages', 'efe6cf', 0.9), root)
    box('string', (0.006, 0.135, 0.05), (0.06, 0, 0), mat('string', 'e8c66a', 0.8), root)
    box('swastik_patch', (0.05, 0.002, 0.03), (-0.06, 0, 0.0235), mat('gold', 'd6a83c', 0.4, 0.8), root)
    bpy.data.objects['swastik_patch'].rotation_euler = (math.pi / 2, 0, 0)
    export('ledger')


def sabzi_stall():
    reset()
    root = bpy.data.objects.new('stall', None); bpy.context.scene.collection.objects.link(root)
    wood = mat('stall_wood', '7a5534', 0.85); cloth = mat('awning', 'c9542c', 0.8)
    box('table', (2.0, 1.0, 0.08), (0, 0, 0.82), wood, root)
    for x in (-0.9, 0.9):
        for y in (-0.42, 0.42): box(f'leg{x}{y}', (0.07, 0.07, 0.8), (x, y, 0.4), wood, root)
        box(f'pole{x}', (0.06, 0.06, 2.3), (x, 0.45, 1.15), wood, root)
    a = box('awning', (2.3, 1.3, 0.03), (0, -0.1, 2.15), cloth, root)
    a.rotation_euler = (0.22, 0, 0)
    cols = ['c23a2b', '3d7a2e', 'e08a1e', '6b2a4a', 'd8c23a', '8a4b2a']
    for i in range(6):                                     # baskets of produce
        x = -0.75 + i * 0.3
        lathe(f'basket{i}', [(0.0, 0.0), (0.1, 0.0), (0.13, 0.09), (0.12, 0.09), (0.0, 0.01)], mat('basket', 'a88152', 0.9), parent=root, loc=(x, 0.1, 0.86))
        for k in range(7):
            ang = k / 7 * 2 * math.pi
            bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.04)
            bmesh.ops.translate(bm, vec=Vector((x + 0.06 * math.cos(ang), 0.1 + 0.06 * math.sin(ang), 0.96 + (k % 2) * 0.02)), verts=bm.verts)
            obj(f'veg{i}{k}', bm, mat('veg' + cols[i], cols[i], 0.6), root, smooth=True)
    export('sabzi_stall')


def bench():
    """Park bench for "Bench under the tree": painted wooden slats on cast-iron side frames.
    Sitter faces +X; seat top 0.45 m; 1.6 m long along Y."""
    reset()
    root = bpy.data.objects.new('bench', None); bpy.context.scene.collection.objects.link(root)
    wood = mat('bench_wood', '6f8a4a', 0.75)              # faded green paint
    iron = mat('bench_iron', '2b2a28', 0.55, 0.6)
    L = 1.6
    for i in range(5):                                       # seat slats, front to back
        x = 0.2 - i * 0.095
        box(f'seat{i}', (0.085, L, 0.028), (x, 0, 0.436), wood, root, bevel=0.006)
    for i in range(4):                                       # back slats, leaning 14 degrees
        z = 0.53 + i * 0.1
        o = box(f'back{i}', (0.026, L, 0.08), (-0.26 - (z - 0.5) * 0.25, 0, z), wood, root, bevel=0.006)
        o.rotation_euler = (0, math.radians(-14), 0)
    for side, y in (('l', -L / 2 + 0.12), ('r', L / 2 - 0.12)):
        box(f'leg_f_{side}', (0.05, 0.045, 0.42), (0.19, y, 0.21), iron, root, bevel=0.008)
        box(f'leg_b_{side}', (0.05, 0.045, 0.42), (-0.22, y, 0.21), iron, root, bevel=0.008)
        box(f'rail_{side}', (0.5, 0.045, 0.04), (-0.015, y, 0.405), iron, root, bevel=0.006)
        o = box(f'post_{side}', (0.04, 0.045, 0.5), (-0.3, y, 0.67), iron, root, bevel=0.006)
        o.rotation_euler = (0, math.radians(-14), 0)
        box(f'arm_{side}', (0.42, 0.06, 0.035), (-0.03, y + (0.02 if side == 'l' else -0.02), 0.64), wood, root, bevel=0.008)
        box(f'armpost_{side}', (0.035, 0.04, 0.2), (0.16, y, 0.54), iron, root, bevel=0.005)
        box(f'foot_{side}', (0.5, 0.06, 0.025), (-0.015, y, 0.0125), iron, root, bevel=0.006)
    export('bench')


ONLY = sys.argv[sys.argv.index('--') + 2:] if len(sys.argv) > sys.argv.index('--') + 2 else []
for fn in (tractor, hospital, lota, kulhad, envelope, ledger, sabzi_stall, bench):
    if not ONLY or fn.__name__ in ONLY:
        fn()
