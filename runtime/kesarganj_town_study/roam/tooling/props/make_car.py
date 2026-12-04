"""Procedural compact sedan for Kesarganj films (original model, no external assets).

Builds a smooth, bevelled car body (sculpted side profile, tapered greenhouse, wheel arches),
glass, chrome trim, lamps and four separate wheel nodes (wheel_FL/FR/RL/RR, spun at runtime),
then exports GLB. With --crashed the front is crumpled, the bonnet buckled, the windscreen
crazed and the front-left wheel splayed.

    python make_car.py -- out.glb [--crashed] [--color c9ccd1]
Run with Blender's Python (bpy). Z-up metres, car faces +X, ground at z=0.
"""
import sys, math
import bpy, bmesh
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0]
CRASHED = '--crashed' in argv
COLOR = argv[argv.index('--color') + 1] if '--color' in argv else 'c9ccd1'

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


def mat(name, hexc, rough=0.5, metal=0.0, emit=None, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(hexc), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*srgb(emit), 1)
        b.inputs['Emission Strength'].default_value = 2.0
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        m.blend_method = 'BLEND'
    return m


PAINT = mat('car_paint', COLOR, 0.28, 0.35)
GLASS = mat('car_glass', '1d2a33' if not CRASHED else '3a4650', 0.08, 0.0)
CHROME = mat('car_chrome', 'd8dde2', 0.18, 1.0)
BLACK = mat('car_trim', '17191c', 0.6)
TYRE = mat('car_tyre', '1a1a1a', 0.85)
RIM = mat('car_rim', 'b9bec4', 0.25, 0.9)
HEAD = mat('car_headlamp', 'fff4d6', 0.1, 0.0, emit='fff1cc')
TAIL = mat('car_taillamp', 'b3121b', 0.2, 0.0, emit='ff2a1a')
PLATE = mat('car_plate', 'f2f0e8', 0.6)
INTERIOR = mat('car_interior', '3b3631', 0.9)

L, W = 4.15, 1.72          # length, width
WB, TR = 2.50, 0.30        # wheelbase, tyre radius
AX_F, AX_R = WB / 2, -WB / 2


def link(obj):
    scene.collection.objects.link(obj)
    return obj


def apply_mods(o):
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def lofted_body():
    """Body as a loft of rounded cross-sections along X: sill/shoulder/bonnet/boot heights vary."""
    # stations: x, bottom z, shoulder z, half-width
    st = [(-2.07, 0.30, 0.66, 0.70), (-2.02, 0.24, 0.84, 0.80), (-1.80, 0.20, 0.90, 0.85), (-1.20, 0.19, 0.92, 0.86),
          (-0.40, 0.19, 0.92, 0.86), (0.60, 0.19, 0.90, 0.86), (1.30, 0.20, 0.84, 0.85), (1.80, 0.22, 0.76, 0.83),
          (2.02, 0.26, 0.68, 0.78), (2.08, 0.34, 0.60, 0.70)]
    ring = 20
    bm = bmesh.new()
    rings = []
    for x, zb, zs, hw in st:
        r = []
        for k in range(ring):
            a = 2 * math.pi * k / ring
            # superellipse cross-section (flat sides, rounded corners)
            c, s = math.cos(a), math.sin(a)
            n = 0.22
            y = hw * math.copysign(abs(c) ** n, c)
            zc, hz = (zb + zs) / 2, (zs - zb) / 2
            z = zc + hz * math.copysign(abs(s) ** n, s)
            r.append(bm.verts.new((x, y, z)))
        rings.append(r)
    for i in range(len(rings) - 1):
        for k in range(ring):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % ring], rings[i + 1][(k + 1) % ring], rings[i + 1][k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    me = bpy.data.meshes.new('body')
    bm.to_mesh(me)
    o = link(bpy.data.objects.new('car_body', me))
    o.data.materials.append(PAINT)
    sub = o.modifiers.new('sub', 'SUBSURF'); sub.levels = 2; sub.render_levels = 2
    apply_mods(o)
    # wheel arches: push verts near each wheel inward/up to carve arches
    for v in o.data.vertices:
        for ax in (AX_F, AX_R):
            d = math.hypot(v.co.x - ax, v.co.z - TR)
            if abs(v.co.y) > 0.6 and d < TR + 0.10:
                k = (TR + 0.10 - d) / (TR + 0.10)
                v.co.y *= 1 - 0.10 * k
                if v.co.z < TR + 0.05:
                    v.co.z = max(v.co.z, TR + 0.11 - 0.02 * k) if d < TR + 0.06 else v.co.z
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def greenhouse():
    """Cabin: tapered rounded block, glass all round, black pillars implied by a slightly larger frame."""
    bm = bmesh.new()
    zb, zt = 0.90, 1.42
    bot = [(-1.45, -0.80), (1.05, -0.80), (1.05, 0.80), (-1.45, 0.80)]
    top = [(-0.95, -0.66), (0.35, -0.66), (0.35, 0.66), (-0.95, 0.66)]
    vb = [bm.verts.new((x, y, zb)) for x, y in bot]
    vt = [bm.verts.new((x, y, zt)) for x, y in top]
    for i in range(4):
        bm.faces.new((vb[i], vb[(i + 1) % 4], vt[(i + 1) % 4], vt[i]))
    bm.faces.new(vt); bm.faces.new(list(reversed(vb)))
    me = bpy.data.meshes.new('cabin'); bm.to_mesh(me)
    o = link(bpy.data.objects.new('car_cabin', me))
    bv = o.modifiers.new('bev', 'BEVEL'); bv.width = 0.09; bv.segments = 5; bv.limit_method = 'ANGLE'
    sub = o.modifiers.new('sub', 'SUBSURF'); sub.levels = 1
    apply_mods(o)
    o.data.materials.append(GLASS)
    o.data.materials.append(PAINT)
    # roof panel (top faces) gets paint; glass on sides
    for p in o.data.polygons:
        p.use_smooth = True
        if p.normal.z > 0.82:
            p.material_index = 1
    return o


def pillars():
    objs = []
    for (x0, x1, y) in [(1.00, 0.30, 1), (1.00, 0.30, -1), (-0.28, -0.30, 1), (-0.28, -0.30, -1), (-1.40, -0.90, 1), (-1.40, -0.90, -1)]:
        a, b = Vector((x0, 0.78 * y, 0.93)), Vector((x1, 0.625 * y, 1.355))
        d = b - a
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.035, depth=d.length, location=(a + b) / 2)
        o = bpy.context.active_object
        o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
        o.data.materials.append(PAINT); objs.append(o)
    return objs


def box(name, loc, size, material, bevel=0.02, seg=3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object; o.name = name; o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        bv = o.modifiers.new('bev', 'BEVEL'); bv.width = bevel; bv.segments = seg
        apply_mods(o)
    for p in o.data.polygons:
        p.use_smooth = True
    o.data.materials.append(material)
    return o


def wheel(name, x, y):
    side = 1 if y > 0 else -1
    bpy.ops.mesh.primitive_torus_add(major_radius=TR - 0.085, minor_radius=0.085, major_segments=40, minor_segments=14, location=(0, 0, 0))
    t = bpy.context.active_object
    t.scale = (1, 1, 1.55); bpy.ops.object.transform_apply(scale=True)
    t.data.materials.append(TYRE)
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=TR - 0.10, depth=0.16, location=(0, 0, 0))
    r = bpy.context.active_object
    bv = r.modifiers.new('bev', 'BEVEL'); bv.width = 0.02; bv.segments = 3; apply_mods(r)
    r.data.materials.append(RIM)
    spokes = []
    for k in range(5):
        a = k * 2 * math.pi / 5
        bpy.ops.mesh.primitive_cube_add(size=1, location=(math.cos(a) * 0.09, math.sin(a) * 0.09, 0.085))
        s = bpy.context.active_object; s.scale = (0.13, 0.035, 0.02); s.rotation_euler = (0, 0, a)
        bpy.ops.object.transform_apply(scale=True, rotation=True)
        s.data.materials.append(CHROME); spokes.append(s)
    for o in spokes + [r]:
        o.select_set(True)
    t.select_set(True); bpy.context.view_layer.objects.active = t
    bpy.ops.object.join()
    for p in t.data.polygons:
        p.use_smooth = True
    # axle along Y: torus/cylinder are built around Z, rotate so the wheel axis is Y (spokes face out)
    t.rotation_euler = (-side * math.pi / 2, 0, 0)
    bpy.ops.object.transform_apply(rotation=True)
    t.location = (x, y, TR)
    t.name = name
    return t


body = lofted_body()
cab = greenhouse()
parts = [body, cab] + pillars()
# bumpers, grille, lamps, plates, mirrors, handles, sills
parts.append(box('bumper_f', (2.08, 0, 0.36), (0.12, 1.62, 0.16), BLACK, 0.05, 4))
parts.append(box('bumper_r', (-2.10, 0, 0.38), (0.12, 1.60, 0.16), BLACK, 0.05, 4))
parts.append(box('grille', (2.075, 0, 0.55), (0.04, 0.78, 0.12), CHROME, 0.015))
for y in (0.58, -0.58):
    parts.append(box('headlamp', (2.03, y, 0.60), (0.08, 0.30, 0.10), HEAD, 0.03, 4))
    parts.append(box('taillamp', (-2.07, y * 1.08, 0.72), (0.06, 0.26, 0.11), TAIL, 0.025, 3))
    parts.append(box('mirror', (0.95, y * 1.50, 1.02), (0.12, 0.10, 0.08), PAINT, 0.03, 3))
    for x in (0.45, -0.65):
        parts.append(box('handle', (x, y * 1.49, 0.86), (0.16, 0.025, 0.03), CHROME, 0.01, 2))
    parts.append(box('sill', (-0.02, y * 1.46, 0.25), (1.75, 0.045, 0.06), BLACK, 0.02, 3))
parts.append(box('plate_f', (2.15, 0, 0.36), (0.01, 0.44, 0.11), PLATE, 0.0))
parts.append(box('plate_r', (-2.17, 0, 0.50), (0.01, 0.44, 0.11), PLATE, 0.0))
parts.append(box('interior', (-0.2, 0, 0.95), (2.1, 1.5, 0.20), INTERIOR, 0.05))
# window belt-line chrome
for y in (0.80, -0.80):
    parts.append(box('belt', (-0.2, y, 0.915), (2.45, 0.02, 0.02), CHROME, 0.008, 2))

bpy.ops.object.select_all(action='DESELECT')
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
car = bpy.context.active_object
car.name = 'car_shell'

wheels = [wheel('wheel_FL', AX_F, 0.74), wheel('wheel_FR', AX_F, -0.74), wheel('wheel_RL', AX_R, 0.74), wheel('wheel_RR', AX_R, -0.74)]

if CRASHED:
    import random
    rnd = random.Random(7)
    for v in car.data.vertices:
        x, y, z = v.co
        if x > 1.25:                                   # crumple zone, worse on the left (hit the tree off-centre)
            k = (x - 1.25) / 0.85
            hit = k * (0.75 + 0.35 * (y / 0.86))
            v.co.x -= 0.42 * hit ** 1.3
            v.co.z += 0.10 * math.sin(hit * 4.0) * hit + (0.06 * hit if z > 0.6 else 0)
            v.co.y += 0.05 * math.sin(x * 23 + z * 17) * hit
            v.co.z += 0.025 * math.sin(y * 19 + x * 13) * hit
        if 0.30 < x < 1.10 and z > 0.9 and abs(y) < 0.8:   # windscreen pushed in
            v.co.x -= 0.05 * (1 - abs(y) / 0.8)
    # crazed windscreen: lighter glass on the front faces of the cabin
    CRACK = mat('car_glass_cracked', '8796a3', 0.35)
    car.data.materials.append(CRACK)
    ci = len(car.data.materials) - 1
    gi = car.data.materials.find('car_glass')
    for p in car.data.polygons:
        if p.material_index == gi and p.center.x > 0.3 and p.normal.x > 0.3:
            p.material_index = ci
    fl = wheels[0]
    fl.rotation_euler = (0.0, 0.0, 0.42); fl.location.x -= 0.25; fl.location.z -= 0.04
    for w in wheels[1:]:
        pass
    # the whole car sits nose-down, slewed
    root_tilt = (0.0, 0.05, 0.0)
else:
    root_tilt = (0.0, 0.0, 0.0)

root = bpy.data.objects.new('car', None)
scene.collection.objects.link(root)
for o in [car] + wheels:
    o.parent = root
root.rotation_euler = root_tilt

bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=False, export_apply=True, export_yup=True)
tris = sum(len(o.data.polygons) for o in [car] + wheels)
print('wrote', OUT, 'faces', tris)
