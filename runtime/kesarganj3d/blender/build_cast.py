"""Build the four cast as rigged 3D characters from their voxel carves (out/world/rig/NAME.vox.json).

Each rig part (head, torso, arms, legs) is voxel-remeshed and smoothed into a sculpted shell,
so the silhouette, clothes and hair stay exactly the carved design but read as solid forms.
Vertex colours come from the nearest carved voxel. A deform skeleton matches the voxel
puppet's joints, with extra bones (chest, neck, hands, feet) for animators:

  body > spine > chest > neck > head
                 chest > upper_arm_[rl] > forearm_[rl] > hand_[rl]
  body > leg_[rl] (thigh) > shin_[rl] > foot_[rl]

Weights follow the carve's parts and are blended across joints inside each part. The face is
a pixel-art atlas taken from the front of the carved head (3 mouth states x eyes open/shut),
drawn with nearest filtering on the 3D head, so it stays crisp pixel art at any distance.

Writes per character:
  NAME.glb        skinned mesh, face atlas, one animation per pose (stand, talk, explain, story,
                  wave, sip, think, walk, sit), for Three.js and for the Blender renderer
  NAME.blend      the same rig with IK leg/arm controls (influence 0 until an animator turns them on)
  NAME.cast.json  {"glb_base64": ...} for hosts that only serve JSON (roam falls back to it)

Usage: python build_cast.py RIG_DIR OUT_DIR [--only NAME]
"""
import base64
import json
import math
import os
import sys

import bpy
import bmesh
import mathutils
import numpy as np
from mathutils.kdtree import KDTree

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
RIG_DIR, OUT_DIR = argv[0], argv[1]
ONLY = argv[argv.index('--only') + 1] if '--only' in argv else None
os.makedirs(OUT_DIR, exist_ok=True)
CAST = [n for n in ('kabir', 'rhea', 'vikram', 'aarav') if not ONLY or n == ONLY]
FPS = 24

# same table as voxel.js POSES3D (radians, Three.js joint frames, Euler XYZ)
POSES = {
    'stand':   {'upper_arm_r': [0.02, 0, -0.06], 'upper_arm_l': [0.02, 0, 0.06], 'forearm_r': [-0.12, 0, 0], 'forearm_l': [-0.12, 0, 0]},
    'talk':    {'upper_arm_r': [-0.25, 0, -0.12], 'forearm_r': [-1.05, 0.3, 0], 'upper_arm_l': [0.02, 0, 0.07], 'forearm_l': [-0.15, 0, 0], 'head': [0.04, 0, 0.04]},
    'explain': {'upper_arm_r': [-0.35, 0, -0.28], 'upper_arm_l': [-0.35, 0, 0.28], 'forearm_r': [-1.0, 0.5, 0], 'forearm_l': [-1.0, -0.5, 0], 'head': [0.03, 0, 0]},
    'story':   {'upper_arm_r': [-0.45, 0, -0.75], 'upper_arm_l': [-0.45, 0, 0.75], 'forearm_r': [-0.55, 0, -0.15], 'forearm_l': [-0.55, 0, 0.15], 'head': [-0.06, 0, -0.05], 'spine': [-0.03, 0, 0]},
    'wave':    {'upper_arm_l': [-0.1, 0, 2.5], 'forearm_l': [0, 0, 0.35], 'upper_arm_r': [0.02, 0, -0.06], 'forearm_r': [-0.12, 0, 0], 'head': [0, 0, 0.06]},
    'sip':     {'upper_arm_r': [-0.45, 0, -0.12], 'forearm_r': [-2.15, 0.35, 0], 'upper_arm_l': [0.02, 0, 0.06], 'forearm_l': [-0.12, 0, 0], 'head': [-0.08, 0, 0]},
    'think':   {'upper_arm_r': [-0.3, 0, -0.1], 'forearm_r': [-2.0, 0.6, 0], 'upper_arm_l': [-0.2, 0, 0.25], 'forearm_l': [-1.3, -0.6, 0], 'head': [0.08, 0, -0.08]},
}
C3 = mathutils.Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))     # Three.js (Y up) to Blender (Z up)


def B(p):
    return mathutils.Vector((p[0], -p[2], p[1]))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def build(name):
    reset()
    doc = json.load(open(os.path.join(RIG_DIR, f'{name}.vox.json')))
    s, J, F = doc['voxel_m'], doc['joints'], doc['face']
    cx, cz = doc['size'][0] / 2, J['torso']['at'][2]
    pal = np.array(doc['palette'], dtype=np.float32) / 255.0
    lin = np.where(pal <= 0.04045, pal / 12.92, ((pal + 0.055) / 1.055) ** 2.4)   # sRGB to linear for vertex colours

    def T(p):                     # voxel units (joint convention) to Three.js metres
        return ((p[0] - cx) * s, p[1] * s, (p[2] - cz) * s)

    def Tc(x, y, z):              # voxel centre
        return T((x + 0.5, y + 0.5, z + 0.5))

    # ---------------- joint layout (matches VoxelPuppet, plus helper bones)
    at = {k: mathutils.Vector(T(v['at'])) for k, v in J.items()}
    parts = {k: np.array(v, dtype=np.int32) for k, v in doc['parts'].items() if len(v)}
    head_top = (parts['head'][:, 1].max() + 1) * s
    legs = {}
    for side in 'rl':
        vx = parts[f'leg_{side}']
        top = vx[:, 1].max()
        ky = J[f'leg_{side}'].get('knee', top + 1)
        knee = mathutils.Vector(T((vx[:, 0].mean() + 0.5, ky, vx[:, 2].mean() + 0.5)))
        ankle_y = max(2, int(round(ky * 0.16)))
        ankle = mathutils.Vector(T((vx[:, 0].mean() + 0.5, ankle_y, vx[:, 2].mean() + 0.5)))
        toe = ankle + mathutils.Vector((0, -ankle.y + 0.02, 0.12))
        legs[side] = dict(ky=ky, knee=knee, ankle=ankle, ankle_y=ankle_y, toe=toe)
    arms = {}
    for side in 'rl':
        fv = parts.get(f'forearm_{side}')
        fa = at[f'forearm_{side}']
        bottom = (fv[:, 1].min() * s) if fv is not None else fa.y - 0.2
        hand_y = fa.y + 0.72 * (bottom - fa.y)
        arms[side] = dict(hand=mathutils.Vector((fa.x, hand_y, fa.z)), tip=mathutils.Vector((fa.x, bottom, fa.z)),
                          hand_vy=hand_y / s)
    chest = at['torso'].lerp(at['head'], 0.5)
    neck = at['torso'].lerp(at['head'], 0.86)
    bones = {   # name: (head, tail, parent, deform)
        'body': (mathutils.Vector((0, 0, 0)), mathutils.Vector((0, 0.25, 0)), None, False),
        'spine': (at['torso'], chest, 'body', True),
        'chest': (chest, neck, 'spine', True),
        'neck': (neck, at['head'], 'chest', True),
        'head': (at['head'], mathutils.Vector((at['head'].x, head_top, at['head'].z)), 'neck', True),
    }
    for side in 'rl':
        bones[f'upper_arm_{side}'] = (at[f'upper_arm_{side}'], at[f'forearm_{side}'], 'chest', True)
        bones[f'forearm_{side}'] = (at[f'forearm_{side}'], arms[side]['hand'], f'upper_arm_{side}', True)
        bones[f'hand_{side}'] = (arms[side]['hand'], arms[side]['tip'], f'forearm_{side}', True)
        L = legs[side]
        bones[f'leg_{side}'] = (at[f'leg_{side}'], L['knee'], 'body', True)
        bones[f'shin_{side}'] = (L['knee'], L['ankle'], f'leg_{side}', True)
        bones[f'foot_{side}'] = (L['ankle'], L['toe'], f'shin_{side}', True)

    # ---------------- armature
    arm_d = bpy.data.armatures.new(f'{name}_rig')
    arm = bpy.data.objects.new(f'{name}_rig', arm_d)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for bn, (h, t, par, deform) in bones.items():
        b = arm_d.edit_bones.new(bn)
        b.head, b.tail = B(h), B(t)
        if (b.tail - b.head).length < 1e-3:
            b.tail = b.head + mathutils.Vector((0, 0, 0.05))
        b.roll = 0
        b.use_deform = deform
        if par:
            b.parent = eb[par]
        eb[bn] = b
    # IK controls for animators (do not deform; constraints start at influence 0)
    for side in 'rl':
        f = arm_d.edit_bones.new(f'ik_foot_{side}')
        f.head = B(legs[side]['ankle']); f.tail = f.head + mathutils.Vector((0, -0.12, 0)); f.use_deform = False; f.parent = eb['body']
        p = arm_d.edit_bones.new(f'pole_knee_{side}')
        p.head = B(legs[side]['knee']) + mathutils.Vector((0, -0.5, 0)); p.tail = p.head + mathutils.Vector((0, -0.05, 0)); p.use_deform = False; p.parent = eb['body']
        h = arm_d.edit_bones.new(f'ik_hand_{side}')
        h.head = B(arms[side]['hand']); h.tail = h.head + mathutils.Vector((0, 0, -0.1)); h.use_deform = False; h.parent = eb['body']
    bpy.ops.object.mode_set(mode='OBJECT')
    for side in 'rl':
        c = arm.pose.bones[f'shin_{side}'].constraints.new('IK')
        c.target, c.subtarget, c.pole_target, c.pole_subtarget = arm, f'ik_foot_{side}', arm, f'pole_knee_{side}'
        c.chain_count, c.influence, c.pole_angle = 2, 0.0, -math.pi / 2
        c = arm.pose.bones[f'forearm_{side}'].constraints.new('IK')
        c.target, c.subtarget, c.chain_count, c.influence = arm, f'ik_hand_{side}', 2, 0.0
    deform = [bn for bn, v in bones.items() if v[3]]

    # ---------------- per-voxel bone, by part and height
    def bone_of(part, y):
        if part == 'torso':
            return 'spine' if (y + 0.5) * s < chest.y else 'chest'
        if part == 'head':
            return 'neck' if (y + 0.5) * s < at['head'].y else 'head'
        if part.startswith('upper_arm_'):
            return part
        if part.startswith('forearm_'):
            sd = part[-1]
            return f'hand_{sd}' if y + 0.5 < arms[sd]['hand_vy'] else part
        if part.startswith('leg_'):
            sd = part[-1]; L = legs[sd]
            return part if y >= L['ky'] else (f'foot_{sd}' if y < L['ankle_y'] else f'shin_{sd}')
        return 'spine'

    # ---------------- face atlas from the front of the carved head
    hv = parts['head']
    x0, x1 = hv[:, 0].min(), hv[:, 0].max() + 1
    y0, y1 = hv[:, 1].min(), hv[:, 1].max() + 1
    fw, fh = x1 - x0, y1 - y0
    front = np.full((fh, fw), -1, dtype=np.int32); depth = np.full((fh, fw), -1e9)
    for x, y, z, c in hv:
        if z > depth[y - y0, x - x0]:
            depth[y - y0, x - x0] = z; front[y - y0, x - x0] = c
    skin = F['skin']
    want = pal[F['lip']] * 0.5
    inner = int(np.argmin(((pal - want) ** 2).sum(1)))
    cells = []
    for row in range(2):                    # 0 eyes open, 1 shut
        for col in range(3):                # mouth 0 shut, 1 ajar, 2 open
            g = front.copy()
            if row == 1:
                for ex, ey, ez in F['eyes']:
                    for k in range(F['eye_w']):
                        if 0 <= ex + k - x0 < fw and 0 <= ey - y0 < fh:
                            g[ey - y0, ex + k - x0] = skin
            mx, my, mz = F['mouth']
            for o in range(col):
                for k in range(F['mouth_w']):
                    yy = my - o
                    if 0 <= mx + k - x0 < fw and 0 <= yy - y0 < fh:
                        g[yy - y0, mx + k - x0] = inner
            cells.append(g)
    SC = 8                                   # each voxel pixel becomes an 8x8 block: crisp under any filter
    atlas = np.zeros((2 * fh * SC, 3 * fw * SC, 4), dtype=np.float32)
    for i, g in enumerate(cells):
        row, col = divmod(i, 3)
        rgba = np.zeros((fh, fw, 4), dtype=np.float32)
        ok = g >= 0
        rgba[ok, :3] = pal[g[ok]]; rgba[ok, 3] = 1
        rgba[~ok, :3] = pal[skin]; rgba[~ok, 3] = 1
        rgba = rgba[::-1]                     # voxel y up -> image rows top-down
        rgba = rgba.repeat(SC, 0).repeat(SC, 1)
        r0 = row * fh * SC
        atlas[r0:r0 + fh * SC, col * fw * SC:(col + 1) * fw * SC] = rgba
    img = bpy.data.images.new(f'{name}_face', atlas.shape[1], atlas.shape[0], alpha=True)
    img.pixels[:] = atlas[::-1].ravel()       # Blender pixels are bottom-up
    img.filepath_raw = os.path.join(OUT_DIR, f'{name}_face.png'); img.file_format = 'PNG'; img.save(); img.pack()

    # ---------------- materials
    body_m = bpy.data.materials.new(f'{name}_body'); body_m.use_nodes = True
    nt = body_m.node_tree; bs = nt.nodes['Principled BSDF']
    vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Color'
    nt.links.new(vc.outputs['Color'], bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value = 0.62
    face_m = bpy.data.materials.new(f'{name}_face'); face_m.use_nodes = True
    nt = face_m.node_tree; fb = nt.nodes['Principled BSDF']
    tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = img; tx.interpolation = 'Closest'
    nt.links.new(tx.outputs['Color'], fb.inputs['Base Color'])
    fb.inputs['Roughness'].default_value = 0.5

    # ---------------- sculpted shells, one per carved part
    meshes = []
    for part, vox in parts.items():
        # close the carve before sculpting: fills the notches where arms were cut from the torso
        # and pinholes in thin parts (dilate then erode on a padded grid)
        r = 5 if part == 'torso' else 1
        lo = vox[:, :3].min(0) - r - 1
        dims = vox[:, :3].max(0) - lo + r + 2
        g = np.zeros(dims, dtype=bool); g[tuple((vox[:, :3] - lo).T)] = True
        def morph(a, grow):
            out = a.copy()
            for ax in range(3):
                for sh in (1, -1):
                    out = (out | np.roll(a, sh, ax)) if grow else (out & np.roll(a, sh, ax))
            return out
        c = g
        for _ in range(r):
            c = morph(c, True)
        for _ in range(r):
            c = morph(c, False)
        c |= g
        occ = {tuple(int(v) for v in p + lo) for p in np.argwhere(c)}
        verts, faces = [], []
        nb = ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))
        quad = {
            (1, 0, 0): ((1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)), (-1, 0, 0): ((0, 0, 0), (0, 0, 1), (0, 1, 1), (0, 1, 0)),
            (0, 1, 0): ((0, 1, 0), (0, 1, 1), (1, 1, 1), (1, 1, 0)), (0, -1, 0): ((0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)),
            (0, 0, 1): ((0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)), (0, 0, -1): ((0, 0, 0), (0, 1, 0), (1, 1, 0), (1, 0, 0)),
        }
        for (x, y, z) in occ:
            for d in nb:
                if (x + d[0], y + d[1], z + d[2]) in occ:
                    continue
                i = len(verts)
                for c in quad[d]:
                    verts.append(tuple(B(T((x + c[0], y + c[1], z + c[2])))))
                faces.append((i, i + 1, i + 2, i + 3))
        me = bpy.data.meshes.new(f'{name}_{part}_raw'); me.from_pydata(verts, [], faces); me.update()
        ob = bpy.data.objects.new(f'{name}_{part}', me); bpy.context.scene.collection.objects.link(ob)
        rm = ob.modifiers.new('remesh', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = s * 0.8; rm.adaptivity = 0
        sm = ob.modifiers.new('smooth', 'SMOOTH'); sm.factor = 0.7; sm.iterations = 6
        dc = ob.modifiers.new('decimate', 'DECIMATE'); dc.ratio = 0.35
        dg = bpy.context.evaluated_depsgraph_get()
        new = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        ob.modifiers.clear(); old = ob.data; ob.data = new; bpy.data.meshes.remove(old)
        # nearest voxel: colour and bone
        kd = KDTree(len(vox))
        for i, (x, y, z, c) in enumerate(vox):
            kd.insert(B(Tc(x, y, z)), i)
        kd.balance()
        me = ob.data
        nv = len(me.vertices)
        cols = np.zeros((nv, 4), dtype=np.float32)
        bone_idx = np.zeros(nv, dtype=np.int32)
        for v in me.vertices:
            _, i, _ = kd.find(v.co)
            x, y, z, c = vox[i]
            cols[v.index, :3] = lin[c]; cols[v.index, 3] = 1
            bone_idx[v.index] = deform.index(bone_of(part, y))
        # clean colour regions: majority palette index among neighbours, so the carve's shading
        # bands (lighting baked into the turnaround sheets) give way to flat cloth, skin and hair
        ed = np.array([e.vertices[:] for e in me.edges], dtype=np.int32)
        pid = np.array([vox[kd.find(v.co)[1]][3] for v in me.vertices], dtype=np.int32)
        # merge near-identical palette entries inside this part (most used wins), so shading bands
        # baked into the turnaround sheets collapse into one cloth colour
        freq = np.bincount(vox[:, 3], minlength=len(pal))
        remap = np.arange(len(pal)); reps = []
        for ci in np.argsort(-freq):
            if freq[ci] == 0:
                continue
            near = [r for r in reps if np.linalg.norm(pal[r] - pal[ci]) < (0.1 if part == 'head' else 0.2)]
            if near:
                remap[ci] = near[0]
            else:
                reps.append(ci)
        pid = remap[pid]
        for _ in range(5 if part != 'head' else 2):
            votes = np.zeros((nv, len(pal)), dtype=np.int32)
            np.add.at(votes, (ed[:, 0], pid[ed[:, 1]]), 1); np.add.at(votes, (ed[:, 1], pid[ed[:, 0]]), 1)
            np.add.at(votes, (np.arange(nv), pid), 2)
            pid = votes.argmax(1)
        cols[:, :3] = lin[pid]
        ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        ca.data.foreach_set('color', cols.ravel())
        # weights: one-hot per vertex, then blended over the mesh within this part
        W = np.zeros((nv, len(deform)), dtype=np.float32); W[np.arange(nv), bone_idx] = 1
        for _ in range(4):
            acc = np.zeros_like(W); cnt = np.zeros(nv, dtype=np.float32)
            np.add.at(acc, ed[:, 0], W[ed[:, 1]]); np.add.at(acc, ed[:, 1], W[ed[:, 0]])
            np.add.at(cnt, ed[:, 0], 1); np.add.at(cnt, ed[:, 1], 1)
            W = 0.5 * W + 0.5 * acc / np.maximum(cnt, 1)[:, None]
        for bi, bn in enumerate(deform):
            idx = np.nonzero(W[:, bi] > 0.01)[0]
            if not len(idx):
                continue
            vg = ob.vertex_groups.new(name=bn)
            for vi in idx:
                vg.add([int(vi)], float(W[vi, bi]), 'REPLACE')
        # materials: front of the head gets the pixel face atlas
        me.materials.append(body_m)
        if part == 'head':
            me.materials.append(face_m)
            uv = me.uv_layers.new(name='UVMap')
            zfront = depth.max()
            for poly in me.polygons:
                n3 = C3.transposed() @ poly.normal            # back to Three.js axes: +z is the face
                ctr = C3.transposed() @ poly.center
                vz = ctr.z / s + cz
                if n3.z > 0.55 and vz > zfront - 4.5:
                    poly.material_index = 1
            for poly in me.polygons:
                for li in poly.loop_indices:
                    p3 = C3.transposed() @ me.vertices[me.loops[li].vertex_index].co
                    u = (p3.x / s + cx - x0) / fw
                    v = (p3.y / s - y0) / fh
                    # cell (row 0, col 0) of a 3x2 atlas; rows run top-down in the image
                    uv.data[li].uv = (u / 3.0, 0.5 + v / 2.0)
        for poly in me.polygons:
            poly.use_smooth = True
        mod = ob.modifiers.new('rig', 'ARMATURE'); mod.object = arm
        ob.parent = arm
        meshes.append(ob)
    # one skinned mesh
    bpy.ops.object.select_all(action='DESELECT')
    for ob in meshes:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    char = bpy.context.view_layer.objects.active; char.name = f'{name}_mesh'
    if not char.data.uv_layers:
        char.data.uv_layers.new(name='UVMap')

    # ---------------- actions
    arm.animation_data_create()

    def pose_q(bn, e):
        pb = arm.pose.bones[bn]
        R = C3 @ mathutils.Euler(e, 'ZYX').to_matrix() @ C3.transposed()     # Three XYZ = Rx Ry Rz
        Mr = pb.bone.matrix_local.to_3x3()
        return (Mr.transposed() @ R @ Mr).to_quaternion()

    def clear():
        for pb in arm.pose.bones:
            pb.rotation_mode = 'QUATERNION'
            pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)

    def key(frame, rots, loc=None):
        for bn in deform + ['body']:
            pb = arm.pose.bones[bn]
            pb.rotation_quaternion = pose_q(bn, rots.get(bn, (0, 0, 0)))
            pb.keyframe_insert('rotation_quaternion', frame=frame)
        b = arm.pose.bones['body']; b.location = loc or (0, 0, 0); b.keyframe_insert('location', frame=frame)

    def make(an, frames):
        act = bpy.data.actions.new(an); arm.animation_data.action = act
        clear()
        for f, rots, loc in frames:
            key(f, rots, loc)
        tr = arm.animation_data.nla_tracks.new(); tr.name = an
        tr.strips.new(an, 1, act)
        arm.animation_data.action = None

    for pn, P in POSES.items():
        frames = []
        for k in range(0, 49, 6):        # two seconds of breathing and drift on top of the pose
            t = k / FPS
            r = {j: list(v) for j, v in P.items()}
            r.setdefault('spine', [0, 0, 0]); r.setdefault('head', [0, 0, 0])
            r['spine'] = [r['spine'][0] + 0.01 * math.sin(t * math.pi), r['spine'][1], r['spine'][2] + 0.012 * math.sin(t * math.pi)]
            r['head'] = [r['head'][0] + 0.015 * math.sin(t * math.pi * 2), r['head'][1] + 0.08 * math.sin(t * math.pi), r['head'][2]]
            if pn == 'wave':
                r['forearm_l'] = [0, 0, 0.35 + 0.35 * math.sin(t * 9)]
            if pn in ('talk', 'explain', 'story'):
                r['forearm_r'] = [r.get('forearm_r', [0, 0, 0])[0] + 0.12 * math.sin(t * 5.2), r.get('forearm_r', [0, 0, 0])[1], 0]
            frames.append((1 + k, r, None))
        make(pn, frames)
    # walk: one stride a second, planted-ish legs, counter-swinging arms, two bobs per stride
    frames = []
    for k in range(0, 25, 2):
        ph = k / 24 * 2 * math.pi
        r = {'upper_arm_r': [0.32 * math.cos(ph), 0, -0.06], 'upper_arm_l': [-0.32 * math.cos(ph), 0, 0.06],
             'forearm_r': [-0.37, 0, 0], 'forearm_l': [-0.37, 0, 0],
             'leg_r': [-0.42 * math.cos(ph), 0, 0], 'leg_l': [0.42 * math.cos(ph), 0, 0],
             'shin_r': [max(0, 0.75 * math.sin(ph)), 0, 0], 'shin_l': [max(0, -0.75 * math.sin(ph)), 0, 0],
             'spine': [0.04, -0.07 * math.cos(ph), 0], 'head': [0.03 * abs(math.sin(ph)), 0.05 * math.cos(ph), 0]}
        frames.append((1 + k, r, (0, -0.03 * abs(math.cos(ph)), 0)))
    make('walk', frames)
    knee_drop = (bones['leg_r'][0].y - legs['r']['knee'].y)
    sit = {'leg_r': [-1.5, 0, -0.06], 'leg_l': [-1.5, 0, 0.06], 'shin_r': [1.5, 0, 0], 'shin_l': [1.5, 0, 0],
           'upper_arm_r': [-0.25, 0, -0.08], 'upper_arm_l': [-0.25, 0, 0.08], 'forearm_r': [-0.9, 0.2, 0], 'forearm_l': [-0.9, -0.2, 0]}
    make('sit', [(1, sit, (0, -knee_drop * 0.95, 0)), (49, sit, (0, -knee_drop * 0.95, 0))])
    clear()

    # ---------------- write
    blend = os.path.join(OUT_DIR, f'{name}.blend')
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(blend))
    glb = os.path.join(OUT_DIR, f'{name}.glb')
    props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    want_opts = dict(filepath=os.path.abspath(glb), export_format='GLB', export_skins=True, export_animations=True,
                     export_animation_mode='NLA_TRACKS', export_yup=True, export_apply=False, export_vertex_color='MATERIAL',
                     export_def_bones=False, export_image_format='AUTO', export_extras=True)
    bpy.ops.export_scene.gltf(**{k: v for k, v in want_opts.items() if k == 'filepath' or k in props})
    with open(glb, 'rb') as f:
        json.dump({'name': name, 'glb_base64': base64.b64encode(f.read()).decode()}, open(os.path.join(OUT_DIR, f'{name}.cast.json'), 'w'))
    tris = sum(len(p.vertices) - 2 for p in char.data.polygons)
    print(f'{name}: {len(char.data.vertices)} verts, {tris} tris, {len(deform)} deform bones, '
          f'face atlas {atlas.shape[1]}x{atlas.shape[0]}, {os.path.getsize(glb) / 1e6:.1f} MB', flush=True)


for n in CAST:
    build(n)
