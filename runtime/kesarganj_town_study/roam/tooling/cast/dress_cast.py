"""Dress a stylized cast GLB for the film: modelled pagdi, cloth-simulated gamcha, Nehru vest,
garment recolours and skin repairs. Rig, clips and every other primitive are kept.

    uv run --with bpy==5.3.0 python dress_cast.py -- in.glb out.glb [options]

Options
  --drop-mat REGEX        delete faces whose material name matches (old add-on pagri/stole/gamcha)
  --skin-fix              repaint pale bake leftovers on the forehead/hairline to the face skin tone
  --shirt HEX --pants HEX tint the garment textures (luminance kept, hue/sat from HEX)
  --pagdi HEX[:BORDER]    wrapped turban fitted to the skull, crossing wraps, crown, tail end
  --gamcha SIDE:HEX:HEX   checked cotton towel draped over the L or R shoulder by cloth simulation
  --vest HEX              sleeveless Nehru vest shell over the shirt, open placket, stand collar
  --hair HEX              tint the hair texture (age)
  --brows HEX             recolour dark eyebrows (age)
  --beard HEX             short trimmed beard shell over the jaw (moves with the jaw bones)

The new garments are skinned: pagdi to DEF-Head, beard by copying the face weights, gamcha and
vest by nearest-surface weight transfer from the body, so they follow the clips and the film rig.
"""
import bpy, bmesh, sys, math, re, random
import numpy as np
from mathutils import Vector, kdtree

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, DST = argv[0], argv[1]
opt = {}
i = 2
while i < len(argv):
    k = argv[i]
    if k in ('--skin-fix',): opt[k] = True; i += 1
    else: opt[k] = argv[i + 1]; i += 2

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
body = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('GEO')][0]
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o.name.startswith('Icosphere'): bpy.data.objects.remove(o)
arm.data.pose_position = 'REST'
bpy.context.view_layer.update()
rng = random.Random(7)


def hexrgb(h):
    h = h.strip('#'); return tuple(int(h[j:j + 2], 16) / 255 for j in (0, 2, 4))


def srgb2lin(c): return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


def bone_head(name): return arm.matrix_world @ arm.data.bones[name].head_local


# ---------------------------------------------------------------- body vertex data (rest pose)
me = body.data
V = np.array([body.matrix_world @ v.co for v in me.vertices])
vg_names = {g.index: g.name for g in body.vertex_groups}


def dominant_group(v):
    best = max(v.groups, key=lambda g: g.weight, default=None)
    return vg_names.get(best.group, '') if best else ''


DOM = [dominant_group(v) for v in me.vertices]
FACE_RE = re.compile(r'Cheek|Eyebrow|Forehead|Nose|Nostril|Chin|Jaw|Teeth|Tongue|Lip|Eye|Ear|Temple|Ponytail|Head')
head_idx = np.array([i for i, g in enumerate(DOM) if FACE_RE.search(g)])

# ---------------------------------------------------------------- drop old add-ons
if '--drop-mat' in opt:
    rx = re.compile(opt['--drop-mat'])
    bm = bmesh.new(); bm.from_mesh(me)
    kill = [f for f in bm.faces if me.materials[f.material_index] and rx.search(me.materials[f.material_index].name)]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
    bm.to_mesh(me); bm.free(); me.update()
    print('dropped faces', len(kill))
    V = np.array([body.matrix_world @ v.co for v in me.vertices])
    DOM = [dominant_group(v) for v in me.vertices]
    head_idx = np.array([i for i, g in enumerate(DOM) if FACE_RE.search(g)])

# ---------------------------------------------------------------- mouth interior bound to the static neutral bone:
# rebind to the head (upper teeth, gums) and lower teeth (moves with the jaw) so it follows head and jaw
if 'neutral_bone' in body.vertex_groups:
    nbg = body.vertex_groups['neutral_bone']
    hg = body.vertex_groups.get('DEF-Head') or body.vertex_groups.new(name='DEF-Head')
    lg = body.vertex_groups.get('DEF-Teeth_Lower_Center') or body.vertex_groups.new(name='DEF-Teeth_Lower_Center')
    zc = bone_head('DEF-OuterLip_Corner.L').z if 'DEF-OuterLip_Corner.L' in arm.data.bones else None
    nre = 0
    for v in me.vertices:
        w = [g for g in v.groups if g.group == nbg.index and g.weight > 0.01]
        if not w: continue
        ww = w[0].weight; nbg.remove([v.index])
        (lg if zc is not None and V[v.index][2] < zc - 0.002 else hg).add([v.index], ww, 'ADD'); nre += 1
    print('rebound mouth verts', nre)

# ---------------------------------------------------------------- skin repair
eye_z = bone_head('DEF-Eye.L').z
if '--skin-fix' in opt:
    col = me.attributes['Color']
    flat = [j for j, m in enumerate(me.materials) if m and m.name.endswith('_flat')]
    skin = []
    for p in me.polygons:
        if p.material_index not in flat: continue
        for li in p.loop_indices:
            vi = me.loops[li].vertex_index; z = V[vi][2]
            if eye_z - 0.09 < z < eye_z - 0.03 and V[vi][1] < bone_head('DEF-Head').y - 0.08:
                c = col.data[li].color[:3]
                if c[0] > c[1] * 1.08 and c[1] > c[2] * 1.05 and c[0] > 0.05: skin.append(c)
    skin = np.median(np.array(skin), axis=0)
    sb = skin.mean(); n = 0
    for p in me.polygons:
        if p.material_index not in flat: continue
        for li in p.loop_indices:
            vi = me.loops[li].vertex_index
            if V[vi][2] < eye_z + 0.012: continue
            c = np.array(col.data[li].color[:3])
            if c.mean() > sb * 1.25 and c[0] > c[2] * 1.15 and c[0] > c[1] * 1.05:          # pale peach leftover, not hair, not white
                k = min(1.0, c.mean() / max(1e-4, c.mean())) ; col.data[li].color = (*(skin * 0.96), 1.0); n += 1
    print('skin-fixed loops', n, 'skin', skin)

def recolor_flat(pred, hexcol):
    col = me.attributes['Color']; tgt = np.array(srgb2lin(hexrgb(hexcol))); n = 0
    flat = [j for j, m in enumerate(me.materials) if m and m.name.endswith('_flat')]
    for p in me.polygons:
        if p.material_index not in flat: continue
        for li in p.loop_indices:
            c = np.array(col.data[li].color[:3])
            if pred(c): col.data[li].color = (*(tgt * min(1.2, c.max() / 0.5)), 1.0); n += 1
    print('recoloured flat loops', n)


if '--brows' in opt:
    # grey the eyebrows: eyebrow faces of the hair material get their own flat grey material
    bm_ = bpy.data.materials.new('Town_film.brows'); bm_.use_nodes = True
    bm_.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*srgb2lin(hexrgb(opt['--brows'])), 1.0)
    bm_.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9
    me.materials.append(bm_); bi = len(me.materials) - 1
    hair = [j for j, m in enumerate(me.materials) if m and 'hair' in m.name]; nb = 0
    for p in me.polygons:
        if p.material_index in hair and all('Eyebrow' in DOM[v] for v in p.vertices):
            p.material_index = bi; nb += 1
    print('brows', nb)
if '--placket' in opt: recolor_flat(lambda c: c[2] > c[0] * 1.25 and c[2] > 0.12, opt['--placket'])

# ---------------------------------------------------------------- garment texture tints
def tint_material(name_re, hexcol):
    target = np.array(srgb2lin(hexrgb(hexcol)))
    for m in me.materials:
        if not m or not re.search(name_re, m.name): continue
        for n in m.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image:
                img = n.image; px = np.array(img.pixels[:]).reshape(-1, 4)
                lum = (px[:, :3] @ np.array([0.2126, 0.7152, 0.0722]))
                ref = np.percentile(lum, 70) + 1e-4
                px[:, :3] = np.clip((lum / ref)[:, None] * target[None, :], 0, 1)
                img.pixels[:] = px.ravel(); img.pack()
                print('tinted', m.name, img.name)


if '--shirt' in opt: tint_material(r'shirt', opt['--shirt'])
if '--pants' in opt: tint_material(r'pants', opt['--pants'])
if '--hair' in opt:
    tint_material(r'hair', opt['--hair'])
    # hair base colour = texture x vertex colour: lift the (dark) vertex colour so the tint reads
    col_ = me.attributes['Color']; hm = [j for j, m in enumerate(me.materials) if m and re.search('hair', m.name)]
    fl = [j for j, m in enumerate(me.materials) if m and m.name.endswith('_flat')]
    tgt = np.array(srgb2lin(hexrgb(opt['--hair']))); nh = 0
    ez = bone_head('DEF-Eye.L').z; ey = bone_head('DEF-Eye.L').y
    for p in me.polygons:
        if p.material_index in hm:
            for li in p.loop_indices: col_.data[li].color = (1.0, 1.0, 1.0, 1.0)
        elif p.material_index in fl:
            # painted hair on the flat (vertex-colour) material: dark loops above the eyes
            for li in p.loop_indices:
                vi = me.loops[li].vertex_index; c = np.array(col_.data[li].color[:3])
                if c.mean() < 0.06 and (V[vi][2] > ez + 0.015 or (V[vi][1] > ey + 0.03 and V[vi][2] > ez - 0.09)):
                    col_.data[li].color = (*(tgt * (0.75 + 4.0 * c.mean())), 1.0); nh += 1
    print('hair loops', nh)


# ---------------------------------------------------------------- helpers for new garments
def new_material(name, rough=0.85):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Color'
    nt.links.new(a.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = rough
    return m


def finish_mesh(name, verts, faces, colors, mat, weights):
    """verts world, faces quads/tris, colors per vertex (linear rgb), weights: dict group->array or callable"""
    mesh = bpy.data.meshes.new(name); mesh.from_pydata([tuple(v) for v in verts], [], faces); mesh.update()
    ob = bpy.data.objects.new(name, mesh); bpy.context.scene.collection.objects.link(ob)
    attr = mesh.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
    for p in mesh.polygons:
        for li in p.loop_indices:
            c = colors[mesh.loops[li].vertex_index]; attr.data[li].color = (c[0], c[1], c[2], 1.0)
    mesh.materials.append(mat)
    for p in mesh.polygons: p.use_smooth = True
    for g, w in weights.items():
        vg = ob.vertex_groups.new(name=g)
        for vi, wv in enumerate(w):
            if wv > 1e-3: vg.add([vi], float(wv), 'REPLACE')
    ob.parent = arm; ob.matrix_parent_inverse = arm.matrix_world.inverted()
    mod = ob.modifiers.new('Armature', 'ARMATURE'); mod.object = arm
    return ob


def head_profile(zs, cx, cy, bins=72):
    """max horizontal radius of the head surface per angle (0 = facing front, -Y) at heights zs"""
    P = V[head_idx]
    out = np.zeros((len(zs), bins))
    for k, z in enumerate(zs):
        sel = P[np.abs(P[:, 2] - z) < 0.012]
        if len(sel) < 8: out[k] = out[k - 1] * 0.97 if k else 0.08; continue
        dx, dy = sel[:, 0] - cx, sel[:, 1] - cy
        ang = (np.arctan2(dx, -dy) % (2 * math.pi)); r = np.hypot(dx, dy)
        b = (ang / (2 * math.pi) * bins).astype(int) % bins
        row = np.zeros(bins)
        for bi in range(bins):
            rr = r[b == bi]
            row[bi] = rr.max() if len(rr) else 0
        # fill gaps and smooth around the ring
        good = row > 0
        if good.sum() < 6: row[:] = r.max()
        else:
            idx = np.arange(bins); row = np.interp(idx, idx[good], row[good], period=bins)
        row = np.convolve(np.r_[row[-3:], row, row[:3]], np.ones(7) / 7, 'valid')
        out[k] = row
    return out


# ---------------------------------------------------------------- pagdi
def build_pagdi(spec, lift=0.0):
    parts = spec.split(':'); base = np.array(srgb2lin(hexrgb(parts[0])))
    border = np.array(srgb2lin(hexrgb(parts[1]))) if len(parts) > 1 else base * 0.55
    H = bone_head('DEF-Head'); brow = bone_head('DEF-Eyebrows_Center') if 'DEF-Eyebrows_Center' in arm.data.bones else bone_head('DEF-Eye.L') + Vector((0, 0, 0.035))
    P = V[head_idx]
    top = P[:, 2].max()
    cx, cy = float(np.median(P[P[:, 2] > brow.z, 0])), float(H.y)
    zs = np.linspace(brow.z - 0.06, top + 0.01, 60)
    prof = head_profile(zs, cx, cy)

    def R(theta, z):
        b = (theta % (2 * math.pi)) / (2 * math.pi) * prof.shape[1]
        z_i = np.clip((z - zs[0]) / (zs[1] - zs[0]), 0, len(zs) - 1.001)
        i0 = int(z_i); fz = z_i - i0; j0 = int(b) % prof.shape[1]; j1 = (j0 + 1) % prof.shape[1]; fb = b - int(b)
        r0 = prof[i0, j0] * (1 - fb) + prof[i0, j1] * fb; r1 = prof[i0 + 1, j0] * (1 - fb) + prof[i0 + 1, j1] * fb
        return r0 * (1 - fz) + r1 * fz

    verts, faces, cols, Wh = [], [], [], []
    NW, NL, NP = 5, 120, 10                     # wraps, samples along a wrap, profile points
    width, thick = 0.036, 0.0075
    bz = max(brow.z, eye_z + 0.03)
    print('pagdi brow', round(brow.z, 3), 'eye', round(eye_z, 3), 'top', round(top, 3))
    z_front = bz + 0.024 + lift; z_back = bz - 0.012 + lift
    folds = [(rng.uniform(5, 9), rng.uniform(0, 6.28), rng.uniform(0.6, 1.0)) for _ in range(NW)]
    for w in range(NW):
        tilt = (0.019 if w % 2 == 0 else -0.019) * (1 - w / NW * 0.4)
        start = len(verts)
        fr, fp, fa = folds[w]
        for s in range(NL + 1):
            th = s / NL * 2 * math.pi + w * 0.35
            front = 0.5 + 0.5 * math.cos(th)                       # 1 at the forehead, 0 at the back
            zc = z_back + (z_front - z_back) * front + w * 0.0175 + tilt * math.sin(th) + 0.003 * math.sin(th * 3 + w)
            r = R(th, zc) + 0.007 + w * 0.0042
            # surface slope: the band leans inward as the skull narrows toward the crown
            slope = (R(th, zc + 0.01) - R(th, zc - 0.01)) / 0.02
            lean = math.atan(max(-2.0, min(0.5, slope)))
            n_out = Vector((math.sin(th), -math.cos(th), 0.0))
            up = Vector((0, 0, 1)) * math.cos(lean) + n_out * math.sin(lean)
            out = n_out * math.cos(lean) - Vector((0, 0, 1)) * math.sin(lean)
            ctr = Vector((cx, cy, 0)) + n_out * r + Vector((0, 0, zc))
            fold = 0.0022 * math.sin(th * fr * 2 + fp) * fa + 0.0012 * math.sin(th * 23 + w * 1.7)
            for k in range(NP):
                a = k / NP * 2 * math.pi
                # rounded flat profile: wide along `up`, thin along `out`, soft pillowed edges
                u = math.cos(a); v = math.sin(a)
                uu = math.copysign(abs(u) ** 0.6, u) * width / 2
                vv = math.copysign(abs(v) ** 0.9, v) * thick / 2
                bulge = (1 - u * u) * 0.0015
                p = ctr + up * uu + out * (vv + (bulge if v > 0 else -bulge * 0.3) + fold * (1 - u * u))
                verts.append(p)
                edge = abs(u) > 0.82
                shade = 0.72 + 0.28 * (0.5 + 0.5 * u) if v > -0.2 else 0.55   # lower edge sits in the shadow of the wrap below
                c = (border if (edge and v > -0.3) else base) * shade
                cols.append(c); Wh.append(1.0)
        for s in range(NL):
            for k in range(NP):
                a0 = start + s * NP + k; a1 = start + s * NP + (k + 1) % NP
                b0 = a0 + NP; b1 = a1 + NP
                faces.append((a0, a1, b1, b0))
    # crown: gathered cloth dome inside the top wrap
    zc0 = z_back + (z_front - z_back) * 0.5 + (NW - 1) * 0.0175 + 0.01
    start = len(verts); RINGS, SEG = 10, 72
    for ri in range(RINGS + 1):
        f = ri / RINGS
        for sg in range(SEG):
            th = sg / SEG * 2 * math.pi
            front = 0.5 + 0.5 * math.cos(th)
            zb = z_back + (z_front - z_back) * front + (NW - 1) * 0.0175 + 0.004
            rb = R(th, zb) + 0.006 + (NW - 1) * 0.0042
            rr = rb * math.cos(f * math.pi / 2) * (1 + 0.035 * math.sin(th * 7 + 0.5) * (1 - f) * f * 4)
            zz = zb + (top + 0.012 - zb) * math.sin(f * math.pi / 2) ** 0.8
            verts.append(Vector((cx + math.sin(th) * rr, cy - math.cos(th) * rr, zz)))
            cols.append(base * (0.82 + 0.18 * f)); Wh.append(1.0)
    for ri in range(RINGS):
        for sg in range(SEG):
            a0 = start + ri * SEG + sg; a1 = start + ri * SEG + (sg + 1) % SEG
            faces.append((a0, a1, a1 + SEG, a0 + SEG))
    # tail end: tucked under the top wrap at the back, falling to the nape
    start = len(verts); TL, TP = 26, 8
    th0 = math.pi + 0.45
    for s in range(TL + 1):
        f = s / TL
        z = zc0 - 0.02 - f * 0.21
        th = th0 + 0.15 * f
        r = R(th, max(z, zs[0] + 0.001)) + 0.03 + 0.025 * f
        n_out = Vector((math.sin(th), -math.cos(th), 0.0)); side = Vector((math.cos(th), math.sin(th), 0.0))
        ctr = Vector((cx, cy, 0)) + n_out * r + Vector((0, 0, z))
        wid = 0.05 * (1 - 0.25 * f); twist = 0.5 * f
        for k in range(TP):
            a = k / TP * 2 * math.pi; u = math.cos(a); v = math.sin(a)
            p = ctr + (side * math.cos(twist) + n_out * math.sin(twist)) * (math.copysign(abs(u) ** 0.6, u) * wid / 2) + n_out * (v * 0.003 + 0.004 * math.sin(f * 9) * (1 - u * u))
            verts.append(p)
            cols.append((border if abs(u) > 0.8 else base) * (0.85 - 0.25 * f if v > 0 else 0.6)); Wh.append(1.0)
    for s in range(TL):
        for k in range(TP):
            a0 = start + s * TP + k; a1 = start + s * TP + (k + 1) % TP
            faces.append((a0, a1, a1 + TP, a0 + TP))
    PV = np.array([tuple(v) for v in verts]); frontm = PV[:, 1] < cy - 0.06
    low = PV[frontm, 2].min() if frontm.any() else 9
    if low < brow.z - 0.004 and lift < 0.06:
        print('pagdi lift', round(lift, 4), 'front low', round(low, 3))
        return build_pagdi(spec, lift + (brow.z - 0.004 - low) + 0.002)
    ob = finish_mesh('pagdi', verts, faces, cols, new_material('Town_film.pagdi', 0.9), {'DEF-Head': Wh})
    # hide the hair under the cloth: shrink hair verts that would poke through
    print('pagdi', len(verts), 'verts')
    return ob


# ---------------------------------------------------------------- gamcha (cloth simulation over a shoulder)
def build_gamcha(spec):
    side, c1, c2 = spec.split(':'); c1 = np.array(srgb2lin(hexrgb(c1))); c2 = np.array(srgb2lin(hexrgb(c2)))
    s = 1 if side.upper() == 'L' else -1
    sh = bone_head('DEF-Shoulder.L' if s > 0 else 'DEF-Shoulder.R'); ua = bone_head('DEF-UpperArm_1.L' if s > 0 else 'DEF-UpperArm_1.R')
    neck = bone_head('DEF-Neck')
    # top of the shoulder surface between neck and arm
    mid = sh * 0.45 + ua * 0.55
    P = V[(np.abs(V[:, 0] - mid.x) < 0.03) & (np.abs(V[:, 1] - mid.y) < 0.05) & (V[:, 2] < neck.z + 0.04)]
    ztop = P[:, 2].max() if len(P) else mid.z + 0.08
    L, Wd, NX, NY = 0.95, 0.3, 72, 18
    body_pts = V[V[:, 2] < neck.z + 0.03]

    from mathutils.bvhtree import BVHTree
    bvh = BVHTree.FromPolygons([tuple(p) for p in V], [tuple(p.vertices) for p in me.polygons])

    def surf(x, z, front):
        o = Vector((x, -1.0 if front else 1.0, z)); dvec = Vector((0, 1.0 if front else -1.0, 0))
        hit = bvh.ray_cast(o, dvec, 2.0)
        return None if hit[0] is None else hit[0].y

    def column_path(x):
        # sagittal outline of the torso at x via ray casts: front surface, over the shoulder, back surface (2 cm off)
        hit = bvh.ray_cast(Vector((x, mid.y, neck.z + 0.03)), Vector((0, 0, -1)), 0.5)
        zt = hit[0].z if hit[0] is not None else ztop
        zsamp = np.linspace(zt - 0.5, zt - 0.03, 24)
        def prof(front):
            ys = np.array([surf(x, z, front) for z in zsamp], dtype=float)
            ok = ~np.isnan(ys)
            ys = np.interp(zsamp, zsamp[ok], ys[ok]) if ok.any() else np.full_like(zsamp, mid.y)
            # a hanging cloth bridges hollows: front takes the running min toward the shoulder, back the running max
            if front: ys = np.minimum.accumulate(ys[::-1])[::-1]
            else: ys = np.maximum.accumulate(ys[::-1])[::-1]
            return ys - 0.02 if front else ys + 0.02
        yf = prof(True); yb = prof(False)
        fr = list(zip(yf, zsamp)); bk = list(zip(yb[::-1], zsamp[::-1]))
        yc = 0.5 * (yf[-1] + yb[-1]); rad = 0.5 * (yb[-1] - yf[-1])
        arc = [(yc + rad * math.sin(a), zt - 0.03 + (zt + 0.016 - (zt - 0.03)) * math.cos(a)) for a in np.linspace(-math.pi / 2, math.pi / 2, 11)[1:-1]]
        path = fr + arc + bk
        P = np.array(path); d = np.r_[0, np.cumsum(np.hypot(np.diff(P[:, 0]), np.diff(P[:, 1])))]
        ctr = 0.5 * (d[len(fr)] + d[len(fr) + len(arc) - 1])
        return P, d, ctr

    verts, faces = [], []
    for iy in range(NY + 1):
        xc = ua.x * 0.62 + neck.x * 0.38
        x = xc + (iy / NY - 0.5) * 0.13
        P, d, ctr = column_path(x)
        for ix in range(NX + 1):
            t = (ix / NX - 0.5) * L + ctr
            if t <= d[-1] and t >= 0:
                y = np.interp(t, d, P[:, 0]); z = np.interp(t, d, P[:, 1])
            elif t < 0:
                y, z = P[0, 0], P[0, 1] + t
            else:
                y, z = P[-1, 0], P[-1, 1] - (t - d[-1])
            verts.append(Vector((x, y, z)))
    # smooth the conformed sheet: across width heavily (towel is stiff across), lightly along length
    G = np.array([tuple(v) for v in verts]).reshape(NY + 1, NX + 1, 3)
    for _ in range(40):
        H = G.copy()
        H[1:-1, :, 1:] = 0.25 * G[:-2, :, 1:] + 0.5 * G[1:-1, :, 1:] + 0.25 * G[2:, :, 1:]
        H[0, :, 1:] = 0.5 * G[0, :, 1:] + 0.5 * G[1, :, 1:]; H[-1, :, 1:] = 0.5 * G[-1, :, 1:] + 0.5 * G[-2, :, 1:]
        G = H
    # along the length: smooth, then push back out wherever smoothing pulled the sheet toward the body
    G0 = G.copy(); half = NX // 2
    for _ in range(12):
        H = G.copy(); H[:, 1:-1, 1:] = 0.25 * G[:, :-2, 1:] + 0.5 * G[:, 1:-1, 1:] + 0.25 * G[:, 2:, 1:]
        H[:, :half, 1] = np.minimum(H[:, :half, 1], G0[:, :half, 1])
        H[:, half:, 1] = np.maximum(H[:, half:, 1], G0[:, half:, 1])
        H[:, :, 2] = np.maximum(H[:, :, 2], G0[:, :, 2] - 0.002)
        G = H
    verts = [Vector(tuple(p)) for p in G.reshape(-1, 3)]
    for iy in range(NY):
        for ix in range(NX):
            a = iy * (NX + 1) + ix; faces.append((a, a + 1, a + NX + 2, a + NX + 1))
    mesh = bpy.data.meshes.new('gamcha'); mesh.from_pydata([tuple(v) for v in verts], [], faces); mesh.update()
    uvl = mesh.uv_layers.new(name='UVMap')
    for p in mesh.polygons:
        for li in p.loop_indices:
            vi = mesh.loops[li].vertex_index; uvl.data[li].uv = ((vi % (NX + 1)) / NX, (vi // (NX + 1)) / NY)
    ob = bpy.data.objects.new('gamcha', mesh); bpy.context.scene.collection.objects.link(ob)
    # folds: soft lengthwise pleats that deepen toward the hanging ends; ends flare a little
    me_ = ob.data
    for iy in range(NY + 1):
        for ix in range(NX + 1):
            vi = iy * (NX + 1) + ix; t = ix / NX - 0.5; w = iy / NY - 0.5
            hang = min(1.0, max(0.0, (abs(t) * L - 0.12) / 0.3))
            amp = 0.004 + 0.009 * hang
            off = amp * math.sin(w * 2 * math.pi * 2.2 + 0.7 * math.sin(t * 9)) + 0.003 * math.sin(t * 40 + w * 9) * hang
            v = me_.vertices[vi].co
            # outward from the body: front faces -Y, back faces +Y
            v.y += -off if t < 0 else off
            v.x += (w * 0.015 * hang ** 2)
    me_.update()
    newm = me_
    # thickness + smoothing
    sol = ob.modifiers.new('Solid', 'SOLIDIFY'); sol.thickness = 0.0025; sol.offset = 1
    sub = ob.modifiers.new('Sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 1
    bpy.context.view_layer.objects.active = ob
    for m in list(ob.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    # woven plaid texture: 95 x 30 cm towel, 2.4 cm checks, thin dark warp lines, plain ends with fringe band
    me2 = ob.data
    TW, TH = 1024, 320
    u = (np.arange(TW) + 0.5) / TW * 95.0; v = (np.arange(TH) + 0.5) / TH * 30.0
    U, Vv = np.meshgrid(u, v)
    a = ((U // 2.4) % 2).astype(bool); b = ((Vv // 2.4) % 2).astype(bool)
    warp = (np.abs((U % 7.2) - 3.6) < 0.18) | (np.abs((Vv % 7.2) - 3.6) < 0.18)
    img = np.zeros((TH, TW, 3))
    img[:] = c2; img[a & b] = c1; img[a ^ b] = c1 * 0.55 + c2 * 0.45
    img[warp] *= 0.6
    ends = (U < 4) | (U > 91); img[ends] = c2 * 0.92
    band = ((U > 4) & (U < 5.2)) | ((U > 89.8) & (U < 91)); img[band] = c1 * 0.8
    weave = 0.93 + 0.07 * np.sin(U * 2 * np.pi / 0.18)[..., None] * np.sin(Vv * 2 * np.pi / 0.18)[..., None]
    img = np.clip(img * weave, 0, 1)
    im = bpy.data.images.new('gamcha_plaid', TW, TH)
    px = np.ones((TH, TW, 4)); px[..., :3] = img; im.pixels[:] = px.ravel(); im.pack()
    gm = bpy.data.materials.new('Town_film.gamcha'); gm.use_nodes = True
    tx = gm.node_tree.nodes.new('ShaderNodeTexImage'); tx.image = im
    gm.node_tree.links.new(tx.outputs['Color'], gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.95
    me2.materials.clear(); me2.materials.append(gm)
    for p in me2.polygons: p.use_smooth = True
    # skin weights from the body
    ob.parent = arm; ob.matrix_parent_inverse = arm.matrix_world.inverted()
    dt = ob.modifiers.new('DT', 'DATA_TRANSFER'); dt.object = body; dt.use_vert_data = True
    dt.data_types_verts = {'VGROUP_WEIGHTS'}; dt.vert_mapping = 'POLYINTERP_NEAREST'
    dt.layers_vgroup_select_src = 'ALL'; dt.layers_vgroup_select_dst = 'NAME'
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.datalayout_transfer(modifier=dt.name)
    bpy.ops.object.modifier_apply(modifier=dt.name)
    mod = ob.modifiers.new('Armature', 'ARMATURE'); mod.object = arm
    print("gamcha", len(me2.vertices), "verts", "neck", tuple(neck), "ua", tuple(ua), "sh", tuple(sh))
    return ob


def transfer_weights(ob):
    dt = ob.modifiers.new('DT', 'DATA_TRANSFER'); dt.object = body; dt.use_vert_data = True
    dt.data_types_verts = {'VGROUP_WEIGHTS'}; dt.vert_mapping = 'POLYINTERP_NEAREST'
    dt.layers_vgroup_select_src = 'ALL'; dt.layers_vgroup_select_dst = 'NAME'
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.datalayout_transfer(modifier=dt.name)
    bpy.ops.object.modifier_apply(modifier=dt.name)


# ---------------------------------------------------------------- Nehru vest: offset shell of the shirt torso
def build_vest(hexcol):
    base = np.array(srgb2lin(hexrgb(hexcol)))
    shirt = [j for j, m in enumerate(me.materials) if m and 'shirt' in m.name]
    arm_re = re.compile(r'Arm|Forearm|Wrist|Finger|Shoulder')
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
    neck_z = bone_head('DEF-Neck').z; hip_z = bone_head('DEF-Hips').z
    keep = []
    for f in bm.faces:
        if f.material_index not in shirt: continue
        c = body.matrix_world @ f.calc_center_median()
        if any(arm_re.search(DOM[v.index]) for v in f.verts): continue
        if c.z > neck_z - 0.015 or c.z < hip_z - 0.12: continue
        if c.y < bone_head('DEF-Neck').y - 0.02 and abs(c.x) < 0.018: continue          # open placket at the front
        keep.append(f)
    vm = {}
    verts, faces = [], []
    for f in keep:
        ids = []
        for v in f.verts:
            if v.index not in vm:
                vm[v.index] = len(verts); verts.append(body.matrix_world @ (v.co + v.normal * 0.0085))
            ids.append(vm[v.index])
        faces.append(tuple(ids))
    cols = []
    for p in verts:
        k = 0.9 + 0.1 * math.sin(p.z * 260) * 0.3          # fine wool rib
        cols.append(base * k)
    bm.free()
    ob = finish_mesh('vest', verts, faces, cols, new_material('Town_film.vest', 0.8), {})
    sol = ob.modifiers.new('Solid', 'SOLIDIFY'); sol.thickness = 0.004; sol.offset = 1
    bev = ob.modifiers.new('Sub', 'SUBSURF'); bev.levels = 1
    bpy.context.view_layer.objects.active = ob
    for m in [sol.name, bev.name]: bpy.ops.object.modifier_apply(modifier=m)
    ob.modifiers.clear()
    transfer_weights(ob)
    mod = ob.modifiers.new('Armature', 'ARMATURE'); mod.object = arm
    print('vest', len(ob.data.vertices))
    return ob


# ---------------------------------------------------------------- beard shell over the jaw
def build_beard(hexcol):
    base = np.array(srgb2lin(hexrgb(hexcol)))
    flat = [j for j, m in enumerate(me.materials) if m and (m.name.endswith('_flat') or re.search(r'skin', m.name))]
    mouth_z = bone_head('DEF-OuterLip_Corner.L').z; chin_z = bone_head('DEF-Chin_Base').z
    jaw_re = re.compile(r'Jaw|Chin|Cheek1|Cheek2|OuterLip_Bot|Lip_Bot|OuterLip_Corner|Ear')
    bm = bmesh.new(); bm.from_mesh(me)
    keep = []
    for f in bm.faces:
        if f.material_index not in flat: continue
        c = body.matrix_world @ f.calc_center_median()
        if c.z > mouth_z - 0.008 or c.z < chin_z - 0.035: continue
        if not all(jaw_re.search(DOM[v.index]) for v in f.verts): continue
        keep.append(f)
    vm = {}; verts, faces = [], []; src = []
    for f in keep:
        ids = []
        for v in f.verts:
            if v.index not in vm:
                vm[v.index] = len(verts); src.append(v.index)
                verts.append(body.matrix_world @ (v.co + v.normal * 0.0035))
            ids.append(vm[v.index])
        faces.append(tuple(ids))
    bm.free()
    cols = [base * (0.86 + 0.14 * rng.random()) for _ in verts]
    ob = finish_mesh('beard', verts, faces, cols, new_material('Town_film.beard', 0.95), {})
    for vi, si in enumerate(src):
        for g in me.vertices[si].groups:
            name = vg_names[g.group]
            vg = ob.vertex_groups.get(name) or ob.vertex_groups.new(name=name)
            vg.add([vi], g.weight, 'REPLACE')
    sm = ob.modifiers.new('Smooth', 'SMOOTH'); sm.factor = 0.6; sm.iterations = 6
    sol = ob.modifiers.new('Solid', 'SOLIDIFY'); sol.thickness = 0.003; sol.offset = 1; sol.use_rim = True
    sub = ob.modifiers.new('Sub', 'SUBSURF'); sub.levels = 1
    bpy.context.view_layer.objects.active = ob
    for m in [sm.name, sol.name, sub.name]: bpy.ops.object.modifier_apply(modifier=m)
    print('beard', len(verts))
    return ob


new = []
if '--pagdi' in opt: new.append(build_pagdi(opt['--pagdi']))
if '--gamcha' in opt: new.append(build_gamcha(opt['--gamcha']))
if '--vest' in opt: new.append(build_vest(opt['--vest']))
if '--beard' in opt: new.append(build_beard(opt['--beard']))

arm.data.pose_position = 'POSE'
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.export_scene.gltf(filepath=DST, export_format='GLB', export_vertex_color='ACTIVE', export_all_vertex_colors=True,
                          export_animations=True, export_skins=True, export_yup=True, export_apply=False)
print('wrote', DST)
