"""Render a Kesarganj hero shot in Blender (Cycles) from a GLB made by tools/export_blend.mjs.

The town, cast, statue and practical lights come from the live roam scene. This script rebuilds
the look the browser can only fake:
  - materials become PBR: roughness by surface, bump from the photo/painted textures, foliage
    that glows when backlit, the steel Adiyogi, unlit bulbs/windows/fire turned into emitters,
  - wet streets: one shader layer on every material darkens and polishes up-facing ground near
    street level and pools water in the low spots, so lamps and sky mirror in the lane,
  - a river with a real IOR, layered wave normals and depth colour, mirroring the sky and statue,
  - a physical sky and sun from the shot's hour, moonlight and stars at night,
  - a height-falloff volume: haze pools low over the river and plain, sun shafts and lamp halos
    scatter in it,
  - rain as instanced streaks around the camera when the shot rains,
  - camera depth of field, AgX, then bloom, split toning, vignette and grain in a numpy post pass.

Usage (bpy as a module, or blender -b -P with args after --):
  python kesarganj_render.py --glb out/world/blender/NAME.glb --shot NAME --out out/world/blender/NAME.png
      [--shots blender/shots.json] [--res 1920x1080] [--samples 128] [--threads 0]
"""
import argparse
import json
import math
import os
import sys
import time

import bpy
import mathutils
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
ap = argparse.ArgumentParser()
ap.add_argument('--glb', required=True)
ap.add_argument('--shot', required=True)
ap.add_argument('--shots', default=os.path.join(HERE, 'shots.json'))
ap.add_argument('--out', required=True)
ap.add_argument('--res', default='1920x1080')
ap.add_argument('--samples', type=int, default=128)
ap.add_argument('--threads', type=int, default=0)
ap.add_argument('--blend', default=None, help='also save the built .blend here')
ap.add_argument('--pixel', type=float, default=None, help='also write NAME_pixel.png: pixel size, palette snap, dither')
A = ap.parse_args(argv)
SHOT = next(s for s in json.load(open(A.shots))['shots'] if s['name'] == A.shot)
T0 = time.time()
log = lambda *a: print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)


def V(p):
    """roam metres (Y up, -Z north) to Blender (Z up)."""
    return mathutils.Vector((p[0], -p[2], p[1]))


def ss(a, b, x):
    k = min(1.0, max(0.0, (x - a) / (b - a)))
    return k * k * (3 - 2 * k)


H = SHOT['t']
NIGHT = max(ss(18.7, 19.9, H), 1 - ss(4.6, 5.7, H))
WET, RAIN, FOG = SHOT.get('wet', 0.0), SHOT.get('rain', 0.0), SHOT.get('fog', 0.4)

# ---------------------------------------------------------------- scene
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=A.glb)
scene = bpy.context.scene
log('imported', len(bpy.data.objects), 'objects')


# ---------------------------------------------------------------- node helpers
def N(nt, kind, loc=(0, 0), **inputs):
    n = nt.nodes.new(kind)
    n.location = loc
    for k, v in inputs.items():
        if k in n.inputs:
            n.inputs[k].default_value = v
        else:
            setattr(n, k, v)
    return n


def link(nt, a, b):
    nt.links.new(a, b)


def math_node(nt, op, a, b=None, loc=(0, 0), clamp=False):
    m = nt.nodes.new('ShaderNodeMath')
    m.operation = op
    m.use_clamp = clamp
    m.location = loc
    for i, v in enumerate((a, b)):
        if v is None:
            continue
        if isinstance(v, (int, float)):
            m.inputs[i].default_value = v
        else:
            link(nt, v, m.inputs[i])
    return m.outputs[0]


def kg(mat):
    try:
        return mat['kg'].to_dict()
    except Exception:
        return {}


def find(nt, type_):
    return next((n for n in nt.nodes if n.type == type_), None)


# ---------------------------------------------------------------- wetness layer
def wet_group():
    """Factor 0..1: how wet this point is (up-facing, near the street, puddles in low spots)."""
    g = bpy.data.node_groups.new('KG_Wet', 'ShaderNodeTree')
    g.interface.new_socket('Wet', in_out='INPUT', socket_type='NodeSocketFloat')
    g.interface.new_socket('Factor', in_out='OUTPUT', socket_type='NodeSocketFloat')
    gi, go = N(g, 'NodeGroupInput', (-900, 0)), N(g, 'NodeGroupOutput', (600, 0))
    geo = N(g, 'ShaderNodeNewGeometry', (-900, -200))
    sep_n = N(g, 'ShaderNodeSeparateXYZ', (-700, -150)); link(g, geo.outputs['Normal'], sep_n.inputs[0])
    sep_p = N(g, 'ShaderNodeSeparateXYZ', (-700, -350)); link(g, geo.outputs['Position'], sep_p.inputs[0])
    up = math_node(g, 'MULTIPLY', math_node(g, 'SUBTRACT', sep_n.outputs['Z'], 0.72, (-500, -100)), 6.0, (-350, -100), clamp=True)
    low = math_node(g, 'LESS_THAN', sep_p.outputs['Z'], 1.4, (-500, -350))
    noise = N(g, 'ShaderNodeTexNoise', (-700, -550), Scale=0.35, Detail=4.0, Roughness=0.55)
    link(g, geo.outputs['Position'], noise.inputs['Vector'])
    pud = N(g, 'ShaderNodeMapRange', (-450, -550))
    pud.inputs['From Min'].default_value, pud.inputs['From Max'].default_value = 0.47, 0.56
    link(g, noise.outputs['Fac'], pud.inputs['Value'])
    damp = math_node(g, 'ADD', math_node(g, 'MULTIPLY', pud.outputs[0], 0.7, (-250, -550)), 0.3, (-100, -550))
    f = math_node(g, 'MULTIPLY', math_node(g, 'MULTIPLY', up, low, (0, -200)), damp, (150, -300))
    f = math_node(g, 'MULTIPLY', f, gi.outputs['Wet'], (350, -200), clamp=True)
    link(g, f, go.inputs['Factor'])
    return g


WETG = wet_group() if WET > 0 else None


def apply_wet(nt, bsdf, base_color_socket):
    """Darken the base colour, polish roughness and flatten bump where the ground is wet."""
    w = nt.nodes.new('ShaderNodeGroup'); w.node_tree = WETG; w.location = (bsdf.location.x - 600, bsdf.location.y + 400)
    w.inputs['Wet'].default_value = WET
    dark = N(nt, 'ShaderNodeMix', (bsdf.location.x - 300, bsdf.location.y + 300), data_type='RGBA', blend_type='MULTIPLY')
    link(nt, w.outputs[0], dark.inputs['Factor'])
    if base_color_socket is not None:
        link(nt, base_color_socket, dark.inputs[6])
    else:
        dark.inputs[6].default_value = bsdf.inputs['Base Color'].default_value
    dark.inputs[7].default_value = (0.55, 0.56, 0.6, 1)
    link(nt, dark.outputs[2], bsdf.inputs['Base Color'])
    r = bsdf.inputs['Roughness']
    rough_src = r.links[0].from_socket if r.is_linked else None
    mixr = N(nt, 'ShaderNodeMix', (bsdf.location.x - 300, bsdf.location.y + 100), data_type='FLOAT')
    link(nt, w.outputs[0], mixr.inputs['Factor'])
    if rough_src:
        link(nt, rough_src, mixr.inputs[2])
    else:
        mixr.inputs[2].default_value = r.default_value
    mixr.inputs[3].default_value = 0.04
    link(nt, mixr.outputs[0], r)


# ---------------------------------------------------------------- materials
def base_color_source(nt, bsdf):
    s = bsdf.inputs['Base Color']
    return s.links[0].from_socket if s.is_linked else None


def color_of(bsdf):
    c = bsdf.inputs['Base Color'].default_value
    return c[0], c[1], c[2]


def add_vertex_color(nt, bsdf, mat_name):
    src = base_color_source(nt, bsdf)
    if src is not None and src.node.type in ('VERTEX_COLOR', 'ATTRIBUTE'):
        return
    has = any(n.type in ('VERTEX_COLOR', 'ATTRIBUTE') for n in nt.nodes)
    if has:
        return
    a = N(nt, 'ShaderNodeVertexColor', (bsdf.location.x - 700, bsdf.location.y - 100))
    a.layer_name = 'Color'
    if src is None:
        c = bsdf.inputs['Base Color'].default_value
        mul = N(nt, 'ShaderNodeMix', (bsdf.location.x - 400, bsdf.location.y), data_type='RGBA', blend_type='MULTIPLY')
        mul.inputs['Factor'].default_value = 1.0
        link(nt, a.outputs['Color'], mul.inputs[6]); mul.inputs[7].default_value = c
        link(nt, mul.outputs[2], bsdf.inputs['Base Color'])
    else:
        mul = N(nt, 'ShaderNodeMix', (bsdf.location.x - 400, bsdf.location.y), data_type='RGBA', blend_type='MULTIPLY')
        mul.inputs['Factor'].default_value = 1.0
        link(nt, src, mul.inputs[6]); link(nt, a.outputs['Color'], mul.inputs[7])
        link(nt, mul.outputs[2], bsdf.inputs['Base Color'])


def lum(c):
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def rebuild_unlit(mat, info):
    """Unlit Three.js materials: bulbs, lit windows, fire and screens become emitters; the rest diffuse."""
    nt = mat.node_tree
    tex = next((n for n in nt.nodes if n.type == 'TEX_IMAGE'), None)
    c = None
    for n in nt.nodes:                       # importer stores the colour on an RGB / mix / emission input
        if n.type == 'RGB':
            c = tuple(n.outputs[0].default_value)[:3]
    if c is None:
        for n in nt.nodes:
            for i in n.inputs:
                if i.type == 'RGBA' and not i.is_linked and i.name in ('Color', 'Base Color', 'B', 'Color2'):
                    c = tuple(i.default_value)[:3]
    c = c or (1, 1, 1)
    for n in list(nt.nodes):
        if n.type != 'TEX_IMAGE':
            nt.nodes.remove(n)
    out = N(nt, 'ShaderNodeOutputMaterial', (600, 0))
    bsdf = N(nt, 'ShaderNodeBsdfPrincipled', (200, 0))
    link(nt, bsdf.outputs[0], out.inputs[0])
    bsdf.inputs['Base Color'].default_value = (*c, 1)
    bright = max(c) > 0.55 and (c[0] >= c[2] or lum(c) > 0.75)
    if info.get('additive'):                 # fire: pure emission, partly see-through
        bsdf.inputs['Emission Color'].default_value = (*c, 1)
        bsdf.inputs['Emission Strength'].default_value = 18.0
        bsdf.inputs['Alpha'].default_value = 0.55
        bsdf.inputs['Base Color'].default_value = (0, 0, 0, 1)
        return
    if tex is not None:                      # painted screens: TV, laptop, phone
        link(nt, tex.outputs['Color'], bsdf.inputs['Emission Color'])
        link(nt, tex.outputs['Color'], bsdf.inputs['Base Color'])
        bsdf.inputs['Emission Strength'].default_value = 1.2 + 1.5 * NIGHT
        bsdf.inputs['Roughness'].default_value = 0.25
        return
    if bright:                               # bulbs, lanterns, lit windows, fairy lights, signal lamps
        bsdf.inputs['Emission Color'].default_value = (*c, 1)
        big = MAT_SIZE.get(mat.name, 0) > 0.45
        bsdf.inputs['Emission Strength'].default_value = (0.6 + 2.2 * NIGHT) if big else (2.0 + 14.0 * NIGHT)
        bsdf.inputs['Roughness'].default_value = 0.4
    else:                                    # dark unlit bits: clock hands, window voids, insides
        bsdf.inputs['Roughness'].default_value = 0.85


def is_foliage(c):
    return c[1] > c[0] * 1.08 and c[1] > c[2] * 1.15 and lum(c) < 0.6


def rebuild_lit(mat, info, obj_names):
    nt = mat.node_tree
    bsdf = find(nt, 'BSDF_PRINCIPLED')
    if bsdf is None:
        return
    c = color_of(bsdf)
    tex = next((n for n in nt.nodes if n.type == 'TEX_IMAGE'), None)
    if info.get('leaf') or info.get('face'):
        # pixel-art surfaces: leaf cards and cast faces stay crisp, never smeared by filtering
        for n in nt.nodes:
            if n.type == 'TEX_IMAGE':
                n.interpolation = 'Closest'
    if info.get('vc'):
        add_vertex_color(nt, bsdf, mat.name)
    bsdf.inputs['Metallic'].default_value = 0.0
    if info.get('leaf'):
        if tex is not None and not bsdf.inputs['Alpha'].is_linked:
            link(nt, tex.outputs['Alpha'], bsdf.inputs['Alpha'])
        bsdf.inputs['Roughness'].default_value = 0.5
        out = find(nt, 'OUTPUT_MATERIAL')
        tr = N(nt, 'ShaderNodeBsdfTranslucent', (bsdf.location.x, bsdf.location.y - 700))
        link(nt, bsdf.inputs['Base Color'].links[0].from_socket if bsdf.inputs['Base Color'].is_linked else tr.inputs['Color'], tr.inputs['Color']) if bsdf.inputs['Base Color'].is_linked else None
        mix = N(nt, 'ShaderNodeMixShader', (bsdf.location.x + 300, bsdf.location.y - 200)); mix.inputs['Fac'].default_value = 0.35
        tp = N(nt, 'ShaderNodeBsdfTransparent', (bsdf.location.x, bsdf.location.y - 900))
        mx2 = N(nt, 'ShaderNodeMixShader', (bsdf.location.x + 500, bsdf.location.y - 200))
        link(nt, bsdf.outputs[0], mix.inputs[1]); link(nt, tr.outputs[0], mix.inputs[2])
        if tex is not None:
            link(nt, tex.outputs['Alpha'], mx2.inputs['Fac'])
        link(nt, tp.outputs[0], mx2.inputs[1]); link(nt, mix.outputs[0], mx2.inputs[2])
        link(nt, mx2.outputs[0], out.inputs['Surface'])
        return
    if info.get('face'):
        bsdf.inputs['Roughness'].default_value = 0.5
        return
    rough = 0.78
    if info.get('kind') == 'standard':       # the steel Adiyogi
        bsdf.inputs['Base Color'].default_value = (0.045, 0.043, 0.05, 1)
        bsdf.inputs['Metallic'].default_value = 0.6
        rough = 0.5
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Specular IOR Level'].default_value = 0.4
    if tex is not None:                      # tactile surfaces: bump from the texture's own detail
        bump = N(nt, 'ShaderNodeBump', (bsdf.location.x - 250, bsdf.location.y - 500), Strength=0.22, Distance=0.02)
        link(nt, tex.outputs['Color'], bump.inputs['Height'])
        link(nt, bump.outputs['Normal'], bsdf.inputs['Normal'])
        # roughness breathes with the texture: dark grooves rougher, worn highlights smoother
        rr = N(nt, 'ShaderNodeMapRange', (bsdf.location.x - 250, bsdf.location.y - 250))
        rr.inputs['To Min'].default_value, rr.inputs['To Max'].default_value = 0.9, 0.6
        link(nt, tex.outputs['Color'], rr.inputs['Value'])
        link(nt, rr.outputs[0], bsdf.inputs['Roughness'])
    if is_foliage(c) and tex is None and not info.get('vc'):
        # leaves: let low sun shine through them
        out = find(nt, 'OUTPUT_MATERIAL')
        tr = N(nt, 'ShaderNodeBsdfTranslucent', (bsdf.location.x, bsdf.location.y - 700))
        tr.inputs['Color'].default_value = (min(1, c[0] * 1.3), min(1, c[1] * 1.5), c[2] * 0.6, 1)
        mix = N(nt, 'ShaderNodeMixShader', (bsdf.location.x + 300, bsdf.location.y - 200))
        mix.inputs['Fac'].default_value = 0.32
        link(nt, bsdf.outputs[0], mix.inputs[1]); link(nt, tr.outputs[0], mix.inputs[2])
        link(nt, mix.outputs[0], out.inputs['Surface'])
        bsdf.inputs['Roughness'].default_value = 0.55
        # leaf clusters: cellular bump and a light/dark speckle so canopies stop reading as balls
        vo = N(nt, 'ShaderNodeTexVoronoi', (bsdf.location.x - 700, bsdf.location.y - 900), Scale=3.2)
        gp = N(nt, 'ShaderNodeNewGeometry', (bsdf.location.x - 900, bsdf.location.y - 900))
        link(nt, gp.outputs['Position'], vo.inputs['Vector'])           # world metres: leaf clumps ~30 cm
        vo.feature = 'SMOOTH_F1' if 'SMOOTH_F1' in [i.identifier for i in vo.bl_rna.properties['feature'].enum_items] else 'F1'
        lb = N(nt, 'ShaderNodeBump', (bsdf.location.x - 300, bsdf.location.y - 900), Strength=0.9, Distance=0.12)
        link(nt, vo.outputs['Distance'], lb.inputs['Height']); link(nt, lb.outputs['Normal'], bsdf.inputs['Normal'])
        sp = N(nt, 'ShaderNodeMix', (bsdf.location.x - 300, bsdf.location.y + 250), data_type='RGBA')
        link(nt, vo.outputs['Distance'], sp.inputs['Factor'])
        sp.inputs[6].default_value = (c[0] * 1.25, c[1] * 1.3, c[2] * 0.9, 1); sp.inputs[7].default_value = (c[0] * 0.55, c[1] * 0.6, c[2] * 0.55, 1)
        link(nt, sp.outputs[2], bsdf.inputs['Base Color'])
    if WETG is not None and info.get('kind') != 'standard':
        apply_wet(nt, bsdf, base_color_source(nt, bsdf))


def rebuild_water(mat):
    nt = mat.node_tree
    nt.nodes.clear()
    out = N(nt, 'ShaderNodeOutputMaterial', (900, 0))
    bsdf = N(nt, 'ShaderNodeBsdfPrincipled', (500, 0))
    bsdf.inputs['Base Color'].default_value = (0.035, 0.07, 0.058, 1)
    bsdf.inputs['Roughness'].default_value = 0.025 + 0.05 * RAIN
    bsdf.inputs['IOR'].default_value = 1.333
    bsdf.inputs['Specular IOR Level'].default_value = 0.5
    bsdf.inputs['Coat Weight'].default_value = 0.0
    # two scales of swell plus fine wind ripple, flowing east
    tc = N(nt, 'ShaderNodeTexCoord', (-900, 0))
    mp = N(nt, 'ShaderNodeMapping', (-700, 0))
    mp.inputs['Scale'].default_value = (1.0, 2.4, 1.0)
    link(nt, tc.outputs['Object'], mp.inputs['Vector'])
    w1 = N(nt, 'ShaderNodeTexNoise', (-450, 120), Scale=0.6, Detail=3.0, Roughness=0.5)
    w2 = N(nt, 'ShaderNodeTexNoise', (-450, -120), Scale=7.0, Detail=6.0, Roughness=0.6)
    link(nt, mp.outputs[0], w1.inputs['Vector']); link(nt, mp.outputs[0], w2.inputs['Vector'])
    h = math_node(nt, 'ADD', math_node(nt, 'MULTIPLY', w1.outputs['Fac'], 1.0, (-200, 120)),
                  math_node(nt, 'MULTIPLY', w2.outputs['Fac'], 0.35 + 0.4 * RAIN, (-200, -120)), (0, 0))
    bump = N(nt, 'ShaderNodeBump', (250, -250), Strength=0.35, Distance=0.05)
    link(nt, h, bump.inputs['Height'])
    link(nt, bump.outputs['Normal'], bsdf.inputs['Normal'])
    link(nt, bsdf.outputs[0], out.inputs['Surface'])
    # silty depth inside the river body
    vol = N(nt, 'ShaderNodeVolumeAbsorption', (500, -350))
    vol.inputs['Color'].default_value = (0.25, 0.42, 0.33, 1)
    vol.inputs['Density'].default_value = 0.6
    link(nt, vol.outputs[0], out.inputs['Volume'])


# largest object each material sits on: small unlit = bulb, large unlit = lit window or sign
MAT_SIZE = {}
for o in bpy.data.objects:
    if o.type == 'MESH':
        d = max(o.dimensions)
        for slot in o.material_slots:
            if slot.material:
                MAT_SIZE[slot.material.name] = max(MAT_SIZE.get(slot.material.name, 0), d)
n_lit = n_unlit = 0
for mat in bpy.data.materials:
    if not mat.use_nodes:
        continue
    info = kg(mat)
    kind = info.get('kind')
    if mat.name.startswith('kg_water') or kind == 'water':
        rebuild_water(mat)
    elif kind == 'basic':
        rebuild_unlit(mat, info); n_unlit += 1
    else:
        rebuild_lit(mat, info, None); n_lit += 1
log('materials lit', n_lit, 'unlit', n_unlit)

# the river: give it a body so absorption and refraction read
river = bpy.data.objects.get('kg_river')
if river:
    sol = river.modifiers.new('depth', 'SOLIDIFY'); sol.thickness = 2.5; sol.offset = -1.0
    log('river', tuple(round(d, 1) for d in river.dimensions))

# smooth the low-poly statue and props a little where the importer kept hard normals
for o in bpy.data.objects:
    if o.type == 'MESH':
        o.visible_shadow = True

# ---------------------------------------------------------------- practical lights
for o in bpy.data.objects:
    if o.type == 'LIGHT' and o.data.type == 'POINT':
        o.data.energy *= 900.0           # roam candela tuned for toon falloff; physical bulbs need watts
        o.data.shadow_soft_size = 0.08
    elif o.type == 'LIGHT':
        bpy.data.objects.remove(o)


# ---------------------------------------------------------------- sun, sky, moon, stars
def sun_dir(hours):
    """Azimuth as town.js setTimeOfDay (east to west across the south), but a real elevation
    arc: about 62 degrees at noon and a few degrees above the horizon at golden hour."""
    k = (hours - 6) / 12
    elev = math.sin(math.pi * min(max(k, 0), 1))
    az = math.pi * (1 - k)
    flat = V((math.cos(az) * 60, 0, 14 + math.sin(az) * 10)).normalized()
    el = math.radians(SHOT['sun_elev'] if 'sun_elev' in SHOT else 62 * elev - 2.5)
    return (flat * math.cos(el) + mathutils.Vector((0, 0, math.sin(el)))).normalized(), elev


sd, elev = sun_dir(min(max(H, 5.6), 18.9))
warm = 1 - elev
world = bpy.data.worlds.new('KG_World'); scene.world = world
world.use_nodes = True
wt = world.node_tree; wt.nodes.clear()
wout = N(wt, 'ShaderNodeOutputWorld', (800, 0))
bg = N(wt, 'ShaderNodeBackground', (500, 0))
link(wt, bg.outputs[0], wout.inputs['Surface'])
sky = N(wt, 'ShaderNodeTexSky', (0, 0))
for st in ('MULTIPLE_SCATTERING', 'SINGLE_SCATTERING', 'NISHITA', 'HOSEK_WILKIE'):
    try:
        sky.sky_type = st
        break
    except TypeError:
        continue
el = math.asin(max(-1.0, min(1.0, sd.z)))
rot = math.atan2(sd.x, sd.y)              # Blender sky: rotation 0 puts the sun on +Y, 90 deg on +X
for k, v in dict(sun_elevation=max(el, -0.1), sun_rotation=rot, altitude=200.0,
                 air_density=1.0, aerosol_density=SHOT.get('sky_haze', 2.0), dust_density=SHOT.get('sky_haze', 2.0),
                 ozone_density=1.0, sun_size=math.radians(1.2), sun_intensity=0.6, sun_disc=True).items():  # noqa
    try:
        setattr(sky, k, v)
    except Exception:
        pass
link(wt, sky.outputs['Color'], bg.inputs['Color'])
bg.inputs['Strength'].default_value = SHOT.get('sky', 0.22) if NIGHT < 0.5 else 0.0
log('sky', sky.sky_type, 'sun elev deg', round(math.degrees(el), 1))

if NIGHT >= 0.5:
    # a deep blue night with stars, lit by a low moon
    stars = N(wt, 'ShaderNodeTexVoronoi', (-300, -300), Scale=900.0)
    gc = N(wt, 'ShaderNodeTexCoord', (-500, -300))
    link(wt, gc.outputs['Generated'], stars.inputs['Vector'])
    st = N(wt, 'ShaderNodeMapRange', (-80, -300))
    st.inputs['From Min'].default_value, st.inputs['From Max'].default_value = 0.035, 0.0
    st.inputs['To Max'].default_value = 0.9
    link(wt, stars.outputs['Distance'], st.inputs['Value'])
    sep = N(wt, 'ShaderNodeSeparateXYZ', (-300, -550)); link(wt, gc.outputs['Normal'], sep.inputs[0])
    above = math_node(wt, 'GREATER_THAN', sep.outputs['Z'], 0.05, (-80, -550))
    starv = math_node(wt, 'MULTIPLY', st.outputs[0], above, (100, -400))
    add = N(wt, 'ShaderNodeMix', (300, -150), data_type='RGBA', blend_type='ADD')
    add.inputs['Factor'].default_value = 1.0
    hor = N(wt, 'ShaderNodeMix', (100, -150), data_type='RGBA')
    link(wt, sep.outputs['Z'], hor.inputs['Factor'])
    hor.inputs[6].default_value = (0.03, 0.035, 0.07, 1); hor.inputs[7].default_value = (0.004, 0.007, 0.02, 1)
    link(wt, hor.outputs[2], add.inputs[6]); link(wt, starv, add.inputs[7])
    link(wt, add.outputs[2], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 1.0
    moon = bpy.data.lights.new('moon', 'SUN'); moon.energy = SHOT.get('moon', 0.5); moon.color = (0.62, 0.72, 1.0); moon.angle = math.radians(0.6)
    mo = bpy.data.objects.new('moon', moon); scene.collection.objects.link(mo)
    md = mathutils.Vector(SHOT.get('moon_dir', (-0.45, -0.55, 0.7))).normalized()
    mo.rotation_euler = (-md).to_track_quat('-Z', 'Y').to_euler()
else:
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = SHOT.get('sun', 3.0 + 2.0 * elev)
    sun.color = (1.0, 0.92 - warm * 0.2, 0.82 - warm * 0.38)
    sun.angle = math.radians(1.2)
    so = bpy.data.objects.new('sun', sun); scene.collection.objects.link(so)
    so.rotation_euler = (-sd).to_track_quat('-Z', 'Y').to_euler()

# ---------------------------------------------------------------- camera
cam_d = bpy.data.cameras.new('cam')
cam_d.sensor_fit = 'VERTICAL'
cam_d.angle_y = math.radians(SHOT.get('fov', 40))
cam_d.clip_start, cam_d.clip_end = 0.05, 3000
cam_d.dof.use_dof = True
cam_d.dof.focus_distance = SHOT.get('focus', 10)
cam_d.dof.aperture_fstop = SHOT.get('fstop', 4.0)
cam_d.dof.aperture_blades = 7
cam = bpy.data.objects.new('cam', cam_d); scene.collection.objects.link(cam); scene.camera = cam
cp, lp = V(SHOT['cam']), V(SHOT['look'])
cam.location = cp
cam.rotation_euler = (lp - cp).to_track_quat('-Z', 'Y').to_euler()

# ---------------------------------------------------------------- height fog volume
fog_col = (0.92, 0.86, 0.78) if NIGHT < 0.5 else (0.55, 0.6, 0.72)
if NIGHT < 0.5:
    fog_col = (1.0, 0.9 - 0.15 * warm, 0.8 - 0.25 * warm)
if FOG > 0:
    bpy.ops.mesh.primitive_cube_add(size=1, location=(cp.x, cp.y, 38))
    fb = bpy.context.active_object; fb.name = 'kg_fog'; fb.scale = (900, 900, 80)
    fm = bpy.data.materials.new('kg_fog'); fm.use_nodes = True; nt = fm.node_tree; nt.nodes.clear()
    o = N(nt, 'ShaderNodeOutputMaterial', (600, 0))
    pv = N(nt, 'ShaderNodeVolumePrincipled', (300, 0))
    pv.inputs['Color'].default_value = (*fog_col, 1)
    pv.inputs['Anisotropy'].default_value = 0.55
    geo = N(nt, 'ShaderNodeNewGeometry', (-500, 0))
    sp = N(nt, 'ShaderNodeSeparateXYZ', (-300, 0)); link(nt, geo.outputs['Position'], sp.inputs[0])
    # density = base * exp(-(z - 1.5) / 18), clamped at street level
    zz = math_node(nt, 'MAXIMUM', math_node(nt, 'SUBTRACT', sp.outputs['Z'], 1.5, (-150, 0)), 0.0, (0, 0))
    e = math_node(nt, 'EXPONENT', math_node(nt, 'DIVIDE', zz, -18.0, (100, 0)), None, (200, -50))
    d = math_node(nt, 'MULTIPLY', e, 0.0042 * FOG * (1.6 if NIGHT >= 0.5 else 1.0), (250, -150))
    link(nt, d, pv.inputs['Density'])
    link(nt, pv.outputs[0], o.inputs['Volume'])
    fb.data.materials.append(fm)
    fb.visible_shadow = False

# ---------------------------------------------------------------- rain
if RAIN > 0:
    rng = np.random.default_rng(7)
    n = int(15000 * RAIN)
    pts = rng.uniform((-9, -9, -1.4), (9, 9, 7.0), size=(n, 3))
    pts = pts[np.linalg.norm(pts, axis=1) > 1.8] + np.array(cp)          # nothing streaks across the lens
    me = bpy.data.meshes.new('kg_rain_pts'); me.from_pydata(pts.tolist(), [], []); me.update()
    ro = bpy.data.objects.new('kg_rain', me); scene.collection.objects.link(ro)
    gn = bpy.data.node_groups.new('KG_Rain', 'GeometryNodeTree')
    gn.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    gn.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    gi, go = N(gn, 'NodeGroupInput', (-400, 0)), N(gn, 'NodeGroupOutput', (500, 0))
    cyl = N(gn, 'GeometryNodeMeshCylinder', (-400, -200), Vertices=5, Radius=0.0024, Depth=0.45)
    inst = N(gn, 'GeometryNodeInstanceOnPoints', (0, 0))
    inst.inputs['Rotation'].default_value = (0.12, 0.05, 0)
    setm = N(gn, 'GeometryNodeSetMaterial', (250, 0))
    rm = bpy.data.materials.new('kg_rain'); rm.use_nodes = True
    rb = rm.node_tree.nodes['Principled BSDF']
    rb.inputs['Base Color'].default_value = (0.8, 0.85, 0.9, 1)
    rb.inputs['Transmission Weight'].default_value = 1.0
    rb.inputs['Roughness'].default_value = 0.05
    rb.inputs['Alpha'].default_value = 0.3
    rb.inputs['Emission Color'].default_value = (0.7, 0.78, 0.9, 1)
    rb.inputs['Emission Strength'].default_value = 0.07
    setm.inputs['Material'].default_value = rm
    link(gn, gi.outputs[0], inst.inputs['Points'])
    link(gn, cyl.outputs['Mesh'], inst.inputs['Instance'])
    link(gn, inst.outputs[0], setm.inputs['Geometry'])
    link(gn, setm.outputs[0], go.inputs[0])
    ro.modifiers.new('rain', 'NODES').node_group = gn
    ro.visible_shadow = False
    log('rain drops', len(pts))

# ---------------------------------------------------------------- render settings
W, Hh = (int(x) for x in A.res.lower().split('x'))
r = scene.render
r.engine = 'CYCLES'
r.resolution_x, r.resolution_y, r.resolution_percentage = W, Hh, 100
r.film_transparent = False
cy = scene.cycles
cy.device = 'CPU'
cy.samples = A.samples
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.02
cy.use_denoising = True
for k, v in dict(denoiser='OPENIMAGEDENOISE', max_bounces=6, diffuse_bounces=3, glossy_bounces=4, transmission_bounces=6,
                 volume_bounces=1, transparent_max_bounces=16, caustics_reflective=False, caustics_refractive=False,
                 blur_glossy=1.0, use_light_tree=True, volume_step_rate=6.0, volume_max_steps=96,
                 sample_clamp_indirect=6.0).items():
    try:
        setattr(cy, k, v)
    except Exception:
        pass
if A.threads:
    r.threads_mode = 'FIXED'; r.threads = A.threads
vs = scene.view_settings
vs.view_transform = 'AgX'
for look in ('AgX - Punchy', 'Punchy', 'AgX - Medium High Contrast', 'None'):
    try:
        vs.look = look
        break
    except TypeError:
        continue
vs.exposure = SHOT.get('exposure', 0.6 if NIGHT >= 0.5 else 0.0)
r.image_settings.file_format = 'PNG'
r.image_settings.color_depth = '8'
raw = os.path.splitext(A.out)[0] + '_raw.png'
r.filepath = raw
if A.blend:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(A.blend))
log('render', W, Hh, A.samples, 'spp', 'night', round(NIGHT, 2), 'look', vs.look)
bpy.ops.render.render(write_still=True)
log('rendered')


# ---------------------------------------------------------------- post: bloom, split tone, vignette, grain
def blur(img, r):
    """Separable box blur x3 (close to a gaussian), radius r px."""
    out = img
    for _ in range(3):
        for ax in (0, 1):
            c = np.cumsum(np.pad(out, [(r + 1, r) if a == ax else (0, 0) for a in range(3)], mode='edge'), axis=ax)
            hi = np.take(c, range(2 * r + 1, c.shape[ax]), axis=ax)
            lo = np.take(c, range(0, c.shape[ax] - 2 * r - 1), axis=ax)
            out = (hi - lo) / (2 * r + 1)
    return out


im = bpy.data.images.load(raw)
w, h = im.size
px = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)[..., :3]
im.colorspace_settings.name = 'Non-Color'
px = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)[..., :3]
L = px @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
th = 0.72 if NIGHT >= 0.5 else 0.82
hot = np.clip(px - th, 0, None) * (1 / (1 - th))
sc = max(w, h) / 1920
bloom = 0.55 * blur(hot, max(2, int(6 * sc))) + 0.35 * blur(hot, max(4, int(22 * sc))) + 0.25 * blur(hot, max(8, int(60 * sc)))
px = px + bloom * (0.55 + 0.35 * NIGHT) * np.array([1.0, 0.9, 0.78], dtype=np.float32)
# split tone: cool teal-violet shadows, warm amber highlights
L = px @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
sh = (1 - np.clip(L / 0.45, 0, 1))[..., None]
hl = np.clip((L - 0.55) / 0.4, 0, 1)[..., None]
px = px + sh * np.array([-0.018, 0.006, 0.035], dtype=np.float32) + hl * np.array([0.03, 0.01, -0.025], dtype=np.float32)
# vignette and fine grain
yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
q = np.sqrt(((xx / w - 0.5) * 1.0) ** 2 + ((yy / h - 0.5) * 0.85) ** 2) * 1.45
px = px * (1 - 0.32 * np.clip(q, 0, 1.2) ** 2.4)[..., None]
px = px + (np.random.default_rng(3).normal(0, 0.012, size=(h, w, 1))).astype(np.float32)
px = np.clip(px, 0, 1)
outim = bpy.data.images.new('kg_out', w, h, alpha=False, float_buffer=False)
outim.colorspace_settings.name = 'Non-Color'
outim.pixels[:] = np.concatenate([px, np.ones((h, w, 1), np.float32)], axis=2).ravel()
outim.filepath_raw = A.out
outim.file_format = 'PNG'
outim.save()
log('wrote', A.out)

# ---------------------------------------------------------------- optional pixel-art pass
PIX = A.pixel or SHOT.get('pixel')
if PIX:
    k = max(1, int(round(PIX)))
    hh, ww = h // k, w // k
    small = px[:hh * k, :ww * k].reshape(hh, k, ww, k, 3).mean((1, 3))
    pim = bpy.data.images.load(os.path.join(HERE, '..', 'palette', 'kesarganj48.png'))
    pim.colorspace_settings.name = 'Non-Color'
    pal = np.array(pim.pixels[:], dtype=np.float32).reshape(pim.size[1], pim.size[0], 4)[0, :, :3]
    bay = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], dtype=np.float32) / 16 - 0.5
    yy, xx = np.mgrid[0:hh, 0:ww]
    cd = small + bay[yy % 4, xx % 4][..., None] * 0.04
    wv = np.array([0.9, 1.2, 0.8], dtype=np.float32)
    best = np.argmin((((cd[:, :, None, :] - pal[None, None]) * wv) ** 2).sum(-1), axis=2)
    snapped = pal[best]
    mixk = SHOT.get('palette_mix', 0.45)
    pix = small * (1 - mixk) + snapped * mixk
    # 1 px ink where luminance steps hard (silhouettes, window frames, faces)
    Lp = pix @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    dmax = np.maximum.reduce([np.abs(Lp - np.roll(Lp, s_, a_)) for a_ in (0, 1) for s_ in (1, -1)])
    pix = pix * (1 - 0.35 * (dmax > 0.16))[..., None]
    big = np.clip(pix.repeat(k, 0).repeat(k, 1), 0, 1)
    full = np.zeros((h, w, 3), np.float32); full[:big.shape[0], :big.shape[1]] = big
    pout = bpy.data.images.new('kg_pix', w, h, alpha=False)
    pout.colorspace_settings.name = 'Non-Color'
    pout.pixels[:] = np.concatenate([full, np.ones((h, w, 1), np.float32)], axis=2).ravel()
    pout.filepath_raw = os.path.splitext(A.out)[0] + '_pixel.png'; pout.file_format = 'PNG'; pout.save()
    log('wrote pixel pass', pout.filepath_raw, 'pixel', k)
