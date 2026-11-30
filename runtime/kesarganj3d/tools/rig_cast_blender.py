"""Rig and optimize 3D character scan GLBs in headless Blender 5.3+.

Imports raw unposed A-pose character GLBs, normalizes height/grounding/facing,
decimates while protecting face and hand detail, fits a per-character anatomical
skeleton (including jaw, clavicles, hands, fingers, legs, toes), binds weights via
a welded proxy so UV islands never tear, cleans/purifies weights, sculpts aligned
facial expression morph targets, and exports clean Y-up skinned GLBs.

Usage:
  blender --background --python rig_cast_blender.py -- \
    --scans-dir <dir> --map-json <map.json> --out-dir <out_dir> \
    [--only kabir] [--target-tris 38000] [--debug-dir <qa_dir>]
"""
import argparse
import json
import math
import struct
import sys
import zlib
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

TARGET_HEIGHTS = {
    'kabir': 1.72,
    'rhea': 1.61,
    'vikram': 1.76,
    'aarav': 1.74,
}

# Per-character fine landmark calibration (metres in normalized height space)
FACE_TUNING = {
    'kabir':  dict(mouth_z_off=-0.007, eye_z_off=0.000, brow_z_off=0.002, mouth_w=0.024, blink_drop=0.0168),
    'rhea':   dict(mouth_z_off=+0.013, eye_z_off=0.000, brow_z_off=0.001, mouth_w=0.023, blink_drop=0.0092),
    'vikram': dict(mouth_z_off=-0.002, eye_z_off=-0.002, brow_z_off=0.000, mouth_w=0.024, blink_drop=0.0168),
    'aarav':  dict(mouth_z_off=-0.002, eye_z_off=-0.003, brow_z_off=0.000, mouth_w=0.024, blink_drop=0.0165),
}


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--scans-dir', required=True)
    ap.add_argument('--map-json', required=True)
    ap.add_argument('--out-dir', required=True)
    ap.add_argument('--only', default=None)
    ap.add_argument('--target-tris', type=int, default=38000)
    ap.add_argument('--cache-dir', default=None)
    ap.add_argument('--debug-dir', default=None)
    ap.add_argument('--no-weight-clean', action='store_true')
    ap.add_argument('--no-morphs', action='store_true')
    return ap.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def bake_uv_mapping_and_simplify_material(obj):
    """Bake any glTF KHR_texture_transform Mapping node into UV coordinates and keep only Base Color."""
    mat = obj.data.materials[0] if obj.data.materials else None
    if not mat or not mat.use_nodes:
        return
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not bsdf:
        return

    # Find Base Color image texture and its upstream Mapping node
    base_img = None
    loc = Vector((0.0, 0.0, 0.0))
    scl = Vector((1.0, 1.0, 1.0))
    bc_inp = bsdf.inputs.get('Base Color')
    if bc_inp and bc_inp.is_linked:
        n = bc_inp.links[0].from_node
        if n.type == 'TEX_IMAGE' and n.image:
            base_img = n.image
            vec_inp = n.inputs.get('Vector')
            if vec_inp and vec_inp.is_linked and vec_inp.links[0].from_node.type == 'MAPPING':
                mp = vec_inp.links[0].from_node
                loc = Vector(mp.inputs['Location'].default_value[:3])
                scl = Vector(mp.inputs['Scale'].default_value[:3])

    if base_img is not None:
        uv_layer = obj.data.uv_layers.active
        if uv_layer and (abs(scl.x - 1.0) > 1e-4 or abs(scl.y - 1.0) > 1e-4 or abs(loc.x) > 1e-4 or abs(loc.y) > 1e-4):
            uvs = np.empty(len(uv_layer.data) * 2, dtype=np.float64)
            uv_layer.data.foreach_get('uv', uvs)
            uvs = uvs.reshape(-1, 2)
            uvs[:, 0] = uvs[:, 0] * scl.x + loc.x
            uvs[:, 1] = uvs[:, 1] * scl.y + loc.y
            uv_layer.data.foreach_set('uv', uvs.ravel())
            print(f'  baked UV mapping scale=({scl.x:.3f},{scl.y:.3f}) loc=({loc.x:.3f},{loc.y:.3f})', flush=True)

        # Rebuild clean minimal material (only Base Color -> BSDF) so glTF has 1 image and no extra textures
        out_node = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None)
        for n in list(nt.nodes):
            if n not in (bsdf, out_node):
                nt.nodes.remove(n)
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = base_img
        nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
        if 'Roughness' in bsdf.inputs:
            bsdf.inputs['Roughness'].default_value = 0.72
        if 'Specular IOR Level' in bsdf.inputs:
            bsdf.inputs['Specular IOR Level'].default_value = 0.2
        if 'Metallic' in bsdf.inputs:
            bsdf.inputs['Metallic'].default_value = 0.0


def import_and_normalize(glb_path, target_h):
    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if not meshes:
        raise RuntimeError(f'No meshes found in {glb_path}')
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.active_object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Remove non-mesh empties/cameras/lights
    for o in list(bpy.context.scene.objects):
        if o != obj:
            bpy.data.objects.remove(o, do_unlink=True)

    co = np.array([v.co[:] for v in obj.data.vertices], dtype=np.float64)
    zmin, zmax = co[:, 2].min(), co[:, 2].max()
    h = zmax - zmin
    scale = target_h / max(h, 1e-6)
    co *= scale

    # Ensure character faces -Y in Blender (+Z in glTF Y-up)
    # Foot toes protrude toward front (-Y)
    foot_m = co[:, 2] < (co[:, 2].min() + 0.06 * target_h)
    foot_y = co[foot_m, 1]
    if abs(foot_y.max()) > abs(foot_y.min()):
        co[:, 0] = -co[:, 0]
        co[:, 1] = -co[:, 1]

    # Ground soles at z=0, center X on torso, center Y on ankle/pelvis centerline
    co[:, 2] -= co[:, 2].min()
    torso_m = (co[:, 2] > 0.45 * target_h) & (co[:, 2] < 0.72 * target_h)
    cx = (co[torso_m, 0].min() + co[torso_m, 0].max()) * 0.5
    co[:, 0] -= cx

    ankle_m = (co[:, 2] > 0.06 * target_h) & (co[:, 2] < 0.14 * target_h)
    pelvis_m = (co[:, 2] > 0.48 * target_h) & (co[:, 2] < 0.56 * target_h)
    cy = 0.5 * (np.median(co[ankle_m, 1]) + np.median(co[pelvis_m, 1]))
    co[:, 1] -= cy

    for i, v in enumerate(obj.data.vertices):
        v.co = co[i]
    obj.data.update()

    # Weld UV-split duplicate positions (Blender keeps per-loop UVs intact!) so decimation & Bone Heat never tear holes
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=0.0005)
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    bake_uv_mapping_and_simplify_material(obj)
    return obj


def decimate_preserving_detail(obj, target_h, target_tris):
    tris = len(obj.data.polygons)
    if tris <= target_tris:
        print(f'  decimate skipped ({tris} <= {target_tris} tris)', flush=True)
        return

    bpy.context.view_layer.objects.active = obj
    # Stage 1: uniform decimation down to 2.5x target so head doesn't hoard the entire triangle budget
    stage1_tris = int(target_tris * 2.5)
    if tris > stage1_tris:
        mod1 = obj.modifiers.new(name='Decimate1', type='DECIMATE')
        mod1.decimate_type = 'COLLAPSE'
        mod1.ratio = max(0.02, stage1_tris / float(tris))
        bpy.ops.object.modifier_apply(modifier=mod1.name)

    tris1 = len(obj.data.polygons)
    co = np.array([v.co[:] for v in obj.data.vertices], dtype=np.float64)
    # Stage 2: gentle protection (factor=0.25) on face & hands so body stays smooth & solid
    vg = obj.vertex_groups.new(name='_decimate_mask')
    head_m = co[:, 2] > 0.82 * target_h
    arm_tip_m = (co[:, 2] > 0.40 * target_h) & (co[:, 2] < 0.72 * target_h) & (np.abs(co[:, 0]) > 0.27 * target_h)
    prot_idx = np.nonzero(head_m | arm_tip_m)[0].tolist()
    if prot_idx:
        vg.add(prot_idx, 1.0, 'REPLACE')

    mod = obj.modifiers.new(name='Decimate', type='DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = max(0.15, min(1.0, target_tris / float(max(1, tris1))))
    if prot_idx:
        mod.vertex_group = vg.name
        mod.invert_vertex_group = True
        mod.vertex_group_factor = 0.25
    bpy.ops.object.modifier_apply(modifier=mod.name)
    if '_decimate_mask' in obj.vertex_groups:
        obj.vertex_groups.remove(obj.vertex_groups['_decimate_mask'])

    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.delete_loose(use_verts=True, use_edges=True, use_faces=False)
    bpy.ops.mesh.dissolve_degenerate(threshold=1e-5)
    bpy.ops.object.mode_set(mode='OBJECT')
    print(f'  decimated {tris} -> {tris1} -> {len(obj.data.polygons)} clean faces', flush=True)


def detect_skeleton_landmarks(co, H):
    """Extract per-character anatomical joint positions in Blender Z-up space."""
    def slice_stats(z0, z1, x_filter=None):
        m = (co[:, 2] >= z0) & (co[:, 2] <= z1)
        if x_filter is not None:
            m &= x_filter(co[:, 0])
        pts = co[m]
        if len(pts) < 5:
            return None
        return {
            'mean': pts.mean(0),
            'med': np.median(pts, axis=0),
            'min': pts.min(0),
            'max': pts.max(0),
            'pts': pts,
        }

    # 1. Feet & legs (L = +X, R = -X)
    legs = {}
    for side, sgn in (('L', 1.0), ('R', -1.0)):
        xf = (lambda x, s=sgn: x * s > 0.015)
        ank = slice_stats(0.045 * H, 0.085 * H, xf)
        foot_all = slice_stats(0.0, 0.045 * H, xf)
        knee = slice_stats(0.270 * H, 0.310 * H, xf)
        thigh_hi = slice_stats(0.470 * H, 0.515 * H, xf)

        ank_x = float(ank['med'][0]) if ank else sgn * 0.095
        ank_y = float(ank['med'][1]) if ank else 0.0
        toe_y = float(np.percentile(foot_all['pts'][:, 1], 4)) if foot_all else ank_y - 0.14
        knee_x = float(knee['med'][0]) if knee else ank_x * 1.05
        knee_y = float(knee['med'][1]) if knee else ank_y - 0.015

        # Hip socket: anatomical femur head sits ~0.095m * (H/1.72) from midline at ~0.520*H
        hip_x = sgn * min(0.115 * (H / 1.72), max(0.082 * (H / 1.72), ank_x * 0.98))
        hip_y = float(thigh_hi['med'][1]) if thigh_hi else 0.0
        legs[side] = {
            'hip': np.array([hip_x, hip_y, 0.520 * H]),
            'knee': np.array([knee_x, knee_y, 0.290 * H]),
            'ankle': np.array([ank_x, ank_y, 0.044 * H]),
            'toe_base': np.array([ank_x, ank_y - 0.065 * (H / 1.72), 0.015 * H]),
            'toe_tip': np.array([ank_x, min(ank_y - 0.11 * (H / 1.72), toe_y + 0.015), 0.010 * H]),
        }

    # 2. Spine & neck & head
    pelvis_y = 0.5 * (legs['L']['hip'][1] + legs['R']['hip'][1])
    root_pos = np.array([0.0, pelvis_y, 0.535 * H])

    # Find narrowest neck Z between 0.78*H and 0.88*H
    best_w, neck_z, neck_y = 1e9, 0.835 * H, 0.0
    for zc in np.linspace(0.79 * H, 0.875 * H, 30):
        sl = co[(np.abs(co[:, 2] - zc) < 0.008) & (np.abs(co[:, 0]) < 0.12)]
        if len(sl) > 15:
            w = float(np.percentile(sl[:, 0], 96) - np.percentile(sl[:, 0], 4))
            if w < best_w:
                best_w = w
                neck_z = float(zc)
                neck_y = float(np.median(sl[:, 1]))

    head_base_z = neck_z + 0.042 * (H / 1.72)
    head_sl = slice_stats(head_base_z, 0.96 * H, lambda x: np.abs(x) < 0.12)
    head_y = float(head_sl['med'][1]) if head_sl else neck_y - 0.01

    # Chin & front mouth estimate for jaw pivot
    chin_sl = slice_stats(head_base_z - 0.01, head_base_z + 0.045, lambda x: np.abs(x) < 0.04)
    chin_y = float(np.percentile(chin_sl['pts'][:, 1], 5)) if chin_sl else head_y - 0.08
    jaw_pivot = np.array([0.0, head_y - 0.02, head_base_z + 0.032])
    jaw_tip = np.array([0.0, chin_y, head_base_z + 0.002])

    spine_zs = np.linspace(root_pos[2], neck_z - 0.015, 6)
    spine_pts = []
    for k, z in enumerate(spine_zs):
        frac = k / 5.0
        # Smooth anatomical spine line behind torso center (avoids belly/gamcha jumps)
        yy = pelvis_y * (1.0 - frac) + neck_y * frac + 0.025 * math.sin(math.pi * frac)
        spine_pts.append(np.array([0.0, yy, float(z)]))

    # 3. Shoulders, arms, wrists, hands, fingers
    arms = {}
    for side, sgn in (('L', 1.0), ('R', -1.0)):
        # Find armpit notch: scan |x| from 0.11 to 0.24 looking at min_z of upper body (z > 0.60*H)
        armpit_x = 0.165 * (H / 1.72)
        armpit_z = 0.745 * H
        prev_z = 0.60 * H
        for ax in np.linspace(0.115 * (H / 1.72), 0.245 * (H / 1.72), 26):
            sl = co[(np.abs(co[:, 0] - sgn * ax) < 0.012) & (co[:, 2] > 0.58 * H) & (co[:, 2] < 0.84 * H)]
            if len(sl) > 8:
                z_low = float(np.percentile(sl[:, 2], 4))
                if z_low - prev_z > 0.045 and z_low > 0.70 * H:
                    armpit_x = float(ax)
                    armpit_z = z_low
                    break
                prev_z = min(prev_z, z_low) if ax < 0.14 else z_low

        sh_x = sgn * (armpit_x + 0.012)
        sh_z = min(0.82 * H, armpit_z + 0.052 * (H / 1.72))
        sh_sl = co[(np.abs(co[:, 0] - sh_x) < 0.025) & (co[:, 2] > armpit_z) & (co[:, 2] < 0.85 * H)]
        sh_y = float(np.median(sh_sl[:, 1])) if len(sh_sl) else spine_pts[-1][1]
        sh_pos = np.array([sh_x, sh_y, sh_z])

        # Trace arm outward to fingertip
        arm_band = co[(co[:, 0] * sgn > armpit_x + 0.005) & (co[:, 2] > 0.35 * H) & (co[:, 2] < 0.85 * H)]
        tip_x = float(np.max(arm_band[:, 0] * sgn)) if len(arm_band) else armpit_x + 0.35
        tip_sl = arm_band[arm_band[:, 0] * sgn > tip_x - 0.02]
        tip_pos = np.array([sgn * tip_x, float(np.median(tip_sl[:, 1])), float(np.median(tip_sl[:, 2]))]) if len(tip_sl) else sh_pos + np.array([sgn * 0.25, 0, -0.52])

        # Sample cross-sections along arm span to locate elbow (~42% from shoulder to tip) & wrist (~79%)
        def arm_pt_at(frac, half_w=0.018):
            target_ax = armpit_x + frac * (tip_x - armpit_x)
            sl = arm_band[np.abs(arm_band[:, 0] * sgn - target_ax) < half_w]
            if len(sl) >= 6:
                return np.array([sgn * target_ax, float(np.median(sl[:, 1])), float(np.median(sl[:, 2]))])
            return sh_pos + frac * (tip_pos - sh_pos)

        elbow_pos = arm_pt_at(0.41)
        # Find wrist narrowest girth between frac 0.72 and 0.86
        best_wr, wr_frac = 1e9, 0.79
        for f in np.linspace(0.73, 0.85, 13):
            target_ax = armpit_x + f * (tip_x - armpit_x)
            sl = arm_band[np.abs(arm_band[:, 0] * sgn - target_ax) < 0.012]
            if len(sl) > 8:
                span = float(np.ptp(sl[:, 1]) + np.ptp(sl[:, 2]))
                if span < best_wr:
                    best_wr = span
                    wr_frac = float(f)
        wrist_pos = arm_pt_at(wr_frac, 0.012)
        palm_pos = arm_pt_at(min(0.95, wr_frac + 0.07), 0.012)
        finger_mid = arm_pt_at(min(0.98, wr_frac + 0.13), 0.012)
        clav_pos = np.array([sgn * 0.032, spine_pts[-1][1], spine_pts[-1][2] - 0.02])

        arms[side] = {
            'clavicle': clav_pos,
            'shoulder': sh_pos,
            'elbow': elbow_pos,
            'wrist': wrist_pos,
            'palm': palm_pos,
            'fingers': finger_mid,
            'tip': tip_pos,
            'armpit_x': armpit_x,
            'armpit_z': armpit_z,
        }

    return {
        'H': H,
        'root': root_pos,
        'spine': spine_pts,
        'neck': np.array([0.0, neck_y, neck_z]),
        'head_base': np.array([0.0, head_y, head_base_z]),
        'head_top': np.array([0.0, head_y, float(co[:, 2].max()) - 0.02]),
        'jaw_pivot': jaw_pivot,
        'jaw_tip': jaw_tip,
        'legs': legs,
        'arms': arms,
    }


def create_armature(name, lm):
    arm_data = bpy.data.armatures.new(f'{name}_armature')
    arm_obj = bpy.data.objects.new(f'{name}_rig', arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm_data.edit_bones

    def add_bone(bname, head, tail, parent=None, connect=False):
        b = eb.new(bname)
        b.head = Vector(head)
        tvec = Vector(tail)
        if (tvec - b.head).length < 1e-4:
            tvec = b.head + Vector((0, 0, 0.02))
        b.tail = tvec
        if parent is not None:
            b.parent = parent
            b.use_connect = connect
        return b

    root = add_bone('root', lm['root'], lm['spine'][1])
    sp_prev = root
    sp_names = ['spine01', 'spine02', 'spine03', 'spine04', 'spine05']
    for i, bn in enumerate(sp_names):
        h = lm['spine'][i]
        t = lm['spine'][i + 1]
        sp_prev = add_bone(bn, h, t, parent=sp_prev, connect=(i > 0))
    chest = sp_prev

    neck = add_bone('neck01', lm['neck'], lm['head_base'], parent=chest, connect=False)
    head = add_bone('head', lm['head_base'], lm['head_top'], parent=neck, connect=True)
    add_bone('jaw', lm['jaw_pivot'], lm['jaw_tip'], parent=head, connect=False)

    for side in ('L', 'R'):
        sgn = 1.0 if side == 'L' else -1.0
        a = lm['arms'][side]
        clav = add_bone(f'clavicle.{side}', a['clavicle'], a['shoulder'], parent=chest, connect=False)
        ua = add_bone(f'upperarm01.{side}', a['shoulder'], a['elbow'], parent=clav, connect=True)
        la = add_bone(f'lowerarm01.{side}', a['elbow'], a['wrist'], parent=ua, connect=True)
        wr = add_bone(f'wrist.{side}', a['wrist'], a['palm'], parent=la, connect=True)
        hd = add_bone(f'hand.{side}', a['palm'], a['fingers'], parent=wr, connect=True)
        add_bone(f'fingers.{side}', a['fingers'], a['tip'], parent=hd, connect=True)
        th_base = a['wrist'] + (a['palm'] - a['wrist']) * 0.4 + np.array([0.0, -0.022, 0.0])
        th_tip = th_base + np.array([sgn * 0.025, -0.032, -0.022])
        add_bone(f'thumb.{side}', th_base, th_tip, parent=wr, connect=False)

        lg = lm['legs'][side]
        pel = add_bone(f'pelvis.{side}', lm['root'], lg['hip'], parent=root, connect=False)
        ul = add_bone(f'upperleg01.{side}', lg['hip'], lg['knee'], parent=pel, connect=False)
        ll = add_bone(f'lowerleg01.{side}', lg['knee'], lg['ankle'], parent=ul, connect=True)
        ft = add_bone(f'foot.{side}', lg['ankle'], lg['toe_base'], parent=ll, connect=True)
        add_bone(f'toe.{side}', lg['toe_base'], lg['toe_tip'], parent=ft, connect=True)

    bpy.ops.object.mode_set(mode='OBJECT')
    return arm_obj


def point_segment_dist2(P, A, B):
    AB = B - A
    denom = float(np.dot(AB, AB))
    if denom < 1e-10:
        d = P - A
        return np.sum(d * d, axis=1)
    t = np.clip(((P - A) @ AB) / denom, 0.0, 1.0)
    proj = A + t[:, None] * AB
    d = P - proj
    return np.sum(d * d, axis=1)


def assign_anatomical_capsule_weights(obj, arm_obj, lm):
    """Deterministic region-aware bone-segment weighting fallback when Bone Heat fails."""
    co = np.array([v.co[:] for v in obj.data.vertices], dtype=np.float64)
    nv = len(co)
    H = lm['H']
    bones = list(arm_obj.data.bones)
    bnames = [b.name for b in bones]
    segs = [(np.array(b.head_local[:]), np.array(b.tail_local[:])) for b in bones]

    for bname in bnames:
        if bname not in obj.vertex_groups:
            obj.vertex_groups.new(name=bname)

    # Region masks
    ax_l = lm['arms']['L']['armpit_x']
    ax_r = lm['arms']['R']['armpit_x']
    in_arm_l = (co[:, 0] > ax_l + 0.005) & (co[:, 2] > 0.35 * H) & (co[:, 2] < 0.86 * H)
    in_arm_r = (co[:, 0] < -ax_r - 0.005) & (co[:, 2] > 0.35 * H) & (co[:, 2] < 0.86 * H)
    in_head = (co[:, 2] > lm['neck'][2] - 0.015) & ~in_arm_l & ~in_arm_r
    in_leg_l = (co[:, 2] < 0.50 * H) & (co[:, 0] >= 0.0) & ~in_arm_l & ~in_arm_r
    in_leg_r = (co[:, 2] < 0.50 * H) & (co[:, 0] < 0.0) & ~in_arm_l & ~in_arm_r
    in_torso = ~(in_arm_l | in_arm_r | in_head | in_leg_l | in_leg_r)

    W = np.zeros((nv, len(bnames)), dtype=np.float64)
    for bi_idx, (bn, (bh, bt)) in enumerate(zip(bnames, segs)):
        if bn == 'jaw':
            continue  # jaw weights are sculpted explicitly in face pass
        d2 = point_segment_dist2(co, bh, bt)
        sigma = 0.045 if any(k in bn for k in ('finger', 'thumb', 'hand', 'wrist', 'toe')) else 0.075
        w = np.exp(-d2 / (2.0 * sigma * sigma))

        # Gate by anatomical region
        mask = np.ones(nv, dtype=bool)
        if '.L' in bn and any(k in bn for k in ('arm', 'wrist', 'hand', 'fingers', 'thumb')):
            mask = in_arm_l | (in_torso & (co[:, 0] > ax_l * 0.65) & (co[:, 2] > lm['arms']['L']['armpit_z'] - 0.03))
        elif '.R' in bn and any(k in bn for k in ('arm', 'wrist', 'hand', 'fingers', 'thumb')):
            mask = in_arm_r | (in_torso & (co[:, 0] < -ax_r * 0.65) & (co[:, 2] > lm['arms']['R']['armpit_z'] - 0.03))
        elif '.L' in bn and any(k in bn for k in ('leg', 'foot', 'toe')):
            mask = in_leg_l | (in_torso & (co[:, 2] < 0.54 * H) & (co[:, 0] > -0.02))
        elif '.R' in bn and any(k in bn for k in ('leg', 'foot', 'toe')):
            mask = in_leg_r | (in_torso & (co[:, 2] < 0.54 * H) & (co[:, 0] < 0.02))
        elif bn in ('head', 'neck01'):
            mask = in_head | (in_torso & (co[:, 2] > lm['neck'][2] - 0.05))
        elif any(k in bn for k in ('spine', 'root', 'pelvis', 'clavicle')):
            mask = in_torso | (in_head & (co[:, 2] < lm['neck'][2] + 0.02)) | ((in_leg_l | in_leg_r) & (co[:, 2] > 0.44 * H))

        W[:, bi_idx] = w * mask

    # Normalize & top-4
    for vi in range(nv):
        row = W[vi]
        nz = np.nonzero(row > 1e-6)[0]
        if len(nz) == 0:
            # Fallback to closest non-jaw bone
            d_all = [float(point_segment_dist2(co[vi:vi+1], segs[k][0], segs[k][1])[0]) if bnames[k] != 'jaw' else 1e9 for k in range(len(bnames))]
            kmin = int(np.argmin(d_all))
            row[kmin] = 1.0
            nz = np.array([kmin])
        if len(nz) > 4:
            top4 = nz[np.argsort(-row[nz])[:4]]
            m = np.ones(len(bnames), dtype=bool)
            m[top4] = False
            row[m] = 0.0
            nz = top4
        row[nz] /= row[nz].sum()

    for bi_idx, bn in enumerate(bnames):
        vg = obj.vertex_groups[bn]
        nz = np.nonzero(W[:, bi_idx] > 1e-4)[0]
        for vi in nz:
            vg.add([int(vi)], float(W[vi, bi_idx]), 'REPLACE')
    print('  assigned anatomical capsule weights (Bone Heat fallback)', flush=True)


def bind_via_welded_proxy(obj, arm_obj, lm):
    """Run Blender Bone Heat on a welded proxy copy, then transfer weights onto the UV-intact mesh."""
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.duplicate()
    proxy = bpy.context.active_object
    proxy.name = '_weight_proxy'

    # Weld UV seams on proxy so bone heat flows cleanly across surface
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=0.0012)
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')

    # Parent proxy to armature with automatic bone heat
    bpy.ops.object.select_all(action='DESELECT')
    proxy.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')

    weighted_verts = sum(1 for v in proxy.data.vertices if any(g.weight > 1e-4 for g in v.groups))
    heat_ok = weighted_verts > len(proxy.data.vertices) * 0.5

    if heat_ok:
        # Transfer vertex groups from proxy -> obj via Data Transfer modifier
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        dt = obj.modifiers.new(name='WeightTransfer', type='DATA_TRANSFER')
        dt.object = proxy
        dt.use_vert_data = True
        dt.data_types_verts = {'VGROUP_WEIGHTS'}
        dt.vert_mapping = 'POLYINTERP_NEAREST'
        bpy.ops.object.datalayout_transfer(modifier=dt.name)
        bpy.ops.object.modifier_apply(modifier=dt.name)
        print(f'  bone heat succeeded ({weighted_verts}/{len(proxy.data.vertices)} proxy verts)', flush=True)

    bpy.data.objects.remove(proxy, do_unlink=True)

    if not heat_ok:
        assign_anatomical_capsule_weights(obj, arm_obj, lm)

    # Parent real mesh to armature with existing groups
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.parent_set(type='ARMATURE')


def clean_weights(obj, lm, name):
    """Purify skin weights to eliminate arm-torso bleed, cross-leg bleed, and stiff kurta hems."""
    co = np.array([v.co[:] for v in obj.data.vertices], dtype=np.float64)
    nv = len(co)
    H = lm['H']

    # First smooth raw Bone Heat weights gently across surface before strict limb isolation
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
    bpy.ops.object.vertex_group_smooth(group_select_mode='ALL', factor=0.35, repeat=2, expand=0.0)
    bpy.ops.object.mode_set(mode='OBJECT')

    vgroups = {vg.name: vg for vg in obj.vertex_groups}
    bnames = list(vgroups.keys())
    bi = {b: i for i, b in enumerate(bnames)}
    nb = len(bnames)
    W = np.zeros((nv, nb), dtype=np.float64)
    for vi, v in enumerate(obj.data.vertices):
        for g in v.groups:
            if g.group < nb:
                W[vi, g.group] = g.weight

    torso_cols = [bi[b] for b in bnames if any(k in b for k in ('root', 'spine', 'pelvis', 'clavicle', 'neck', 'head', 'jaw'))]
    leg_l_cols = [bi[b] for b in bnames if '.L' in b and any(k in b for k in ('leg', 'foot', 'toe'))]
    leg_r_cols = [bi[b] for b in bnames if '.R' in b and any(k in b for k in ('leg', 'foot', 'toe'))]

    # Measure max torso/skirt half-width in mid-body (z in 0.42..0.72H) so flaps never grab arm weights
    for side, sgn in (('L', 1.0), ('R', -1.0)):
        a = lm['arms'][side]
        arm_cols = [bi[b] for b in bnames if f'.{side}' in b and any(k in b for k in ('arm', 'wrist', 'hand', 'fingers', 'thumb'))]
        forearm_cols = [bi[b] for b in bnames if f'.{side}' in b and any(k in b for k in ('lowerarm', 'wrist', 'hand', 'fingers', 'thumb'))]
        other_arm_cols = [bi[b] for b in bnames if f'.{"R" if side == "L" else "L"}' in b and any(k in b for k in ('arm', 'wrist', 'hand', 'fingers', 'thumb', 'clavicle'))]

        sh, el, wr, tip = a['shoulder'], a['elbow'], a['wrist'], a['tip']
        ax_x = a['armpit_x']

        # Distance from each vertex to the arm chain (shoulder->elbow, elbow->wrist, wrist->tip)
        d_ua = np.sqrt(point_segment_dist2(co, sh, el))
        d_la = np.sqrt(point_segment_dist2(co, el, wr))
        d_hd = np.sqrt(point_segment_dist2(co, wr, tip))
        d_arm = np.minimum(d_ua, np.minimum(d_la, d_hd))
        d_distal = np.minimum(d_la, d_hd)

        # Find per-height X-gap separating torso/kurta/bag from forearm/hand (z in 0.40..0.64H)
        gap_bins = np.linspace(0.40 * H, 0.64 * H, 7)
        gap_mids = []
        for gi in range(len(gap_bins) - 1):
            gz0, gz1 = gap_bins[gi], gap_bins[gi + 1]
            slx = np.sort(co[(co[:, 2] >= gz0) & (co[:, 2] <= gz1) & (co[:, 0] * sgn > 0.11), 0] * sgn)
            gmid = ax_x + 0.025
            if len(slx) > 10:
                diffs = np.diff(slx)
                best_k = int(np.argmax(diffs))
                if diffs[best_k] > 0.020:
                    gmid = 0.5 * (slx[best_k] + slx[best_k + 1])
            gap_mids.append((0.5 * (gz0 + gz1), gmid))

        def interp_gap(zs):
            zg = np.array([p[0] for p in gap_mids])
            xg = np.array([p[1] for p in gap_mids])
            return np.interp(zs, zg, xg)

        g_lim = interp_gap(co[:, 2])
        # Once past the torso/bag X-gap, allow generous arm/hand radius (0.16m) so NO fingertips or rolled cuffs are ever clipped!
        in_gap_arm = np.where(co[:, 2] < 0.64 * H, co[:, 0] * sgn > g_lim, co[:, 0] * sgn > ax_x - 0.008)

        is_arm_tube = (d_arm < 0.16) & in_gap_arm & (co[:, 2] > 0.35 * H) & (co[:, 2] < 0.87 * H)
        is_distal_arm = (d_distal < 0.14) & in_gap_arm & (co[:, 0] * sgn > ax_x + 0.015) & (co[:, 2] > 0.35 * H) & (co[:, 2] < 0.78 * H)

        # Strip torso/leg/other-arm weights off distal arm
        if torso_cols:
            W[np.ix_(is_distal_arm, torso_cols + leg_l_cols + leg_r_cols + other_arm_cols)] = 0.0

        # Strip ALL arm weights off anything NOT in the arm tube (protects wide kurta hems, overshirt flaps, shoulder bags!)
        not_arm = ~is_arm_tube
        if arm_cols:
            W[np.ix_(not_arm, arm_cols)] = 0.0
        # Also below shoulder armpit, anything inside gap/torso x-width gets zero distal arm weight
        inside_torso = (~in_gap_arm) & (co[:, 2] < a['armpit_z'] + 0.01)
        if forearm_cols:
            W[np.ix_(inside_torso, forearm_cols)] = 0.0

        # Ensure any vertex inside arm tube that lost all weights gets weighted to nearest arm segment
        zero_arm = is_arm_tube & (W[:, arm_cols].sum(1) < 1e-4)
        if zero_arm.any():
            for vi in np.nonzero(zero_arm)[0]:
                if d_hd[vi] <= d_la[vi] and d_hd[vi] <= d_ua[vi]:
                    W[vi, bi[f'hand.{side}']] = 1.0
                elif d_la[vi] <= d_ua[vi]:
                    W[vi, bi[f'lowerarm01.{side}']] = 1.0
                else:
                    W[vi, bi[f'upperarm01.{side}']] = 1.0

    # Leg L/R separation below crotch (~0.48*H) with smooth center blend for skirts/kurtas
    has_skirt = name in ('kabir', 'aarav', 'rhea')
    skirt_z_lo = 0.33 * H if name in ('kabir', 'aarav') else 0.41 * H

    # Below skirt bottom (or below crotch for pants), hard-separate L/R legs
    hard_leg_z = skirt_z_lo if has_skirt else 0.48 * H
    is_left_leg = (co[:, 2] < hard_leg_z) & (co[:, 0] > 0.012)
    is_right_leg = (co[:, 2] < hard_leg_z) & (co[:, 0] < -0.012)
    if leg_r_cols:
        W[np.ix_(is_left_leg, leg_r_cols)] = 0.0
    if leg_l_cols:
        W[np.ix_(is_right_leg, leg_l_cols)] = 0.0

    if has_skirt:
        # In the kurta/overshirt hem band, outer cloth vertices smoothly blend pelvis/root + L/R thigh
        # so striding legs never tear slits or poke white trouser triangles through outer kurta
        in_skirt = (co[:, 2] >= skirt_z_lo) & (co[:, 2] <= 0.53 * H)
        if in_skirt.any() and 'upperleg01.L' in bi and 'upperleg01.R' in bi and 'root' in bi:
            # Smooth L/R ratio across x in [-0.08, +0.08]
            t_lr = np.clip((co[in_skirt, 0] + 0.08) / 0.16, 0.0, 1.0)
            t_lr = t_lr * t_lr * (3.0 - 2.0 * t_lr)
            # Vertical blend: 100% root/pelvis at 0.53H -> 75% thigh + 25% root at skirt_z_lo
            v_frac = np.clip((0.53 * H - co[in_skirt, 2]) / (0.53 * H - skirt_z_lo), 0.0, 1.0)
            leg_tot = W[in_skirt][:, leg_l_cols + leg_r_cols].sum(1)
            root_tot = W[in_skirt, bi['root']] + W[in_skirt, bi['spine01']]
            tot = np.maximum(leg_tot + root_tot, 1e-6)
            # Only apply smooth fabric blend to vertices that already belong mostly to hips/legs/root (not arms)
            is_cloth_leg = tot > 0.5
            idx_s = np.nonzero(in_skirt)[0][is_cloth_leg]
            t_lr = t_lr[is_cloth_leg]
            v_frac = v_frac[is_cloth_leg]
            tot = tot[is_cloth_leg]
            for c in leg_l_cols + leg_r_cols:
                W[idx_s, c] = 0.0
            root_w = (1.0 - 0.72 * v_frac) * tot
            leg_w = (0.72 * v_frac) * tot
            W[idx_s, bi['root']] = root_w
            W[idx_s, bi['spine01']] = 0.0
            W[idx_s, bi['upperleg01.L']] = leg_w * t_lr
            W[idx_s, bi['upperleg01.R']] = leg_w * (1.0 - t_lr)

    # Zero head/jaw/neck below neck base so chin/collar stay crisp
    head_cols = [bi[b] for b in bnames if b in ('head', 'jaw')]
    below_neck = co[:, 2] < lm['neck'][2] - 0.02
    if head_cols:
        W[np.ix_(below_neck, head_cols)] = 0.0

    # Renormalize & keep top 4 weights per vertex
    for vi in range(nv):
        row = W[vi]
        nz = np.nonzero(row > 1e-4)[0]
        if len(nz) == 0:
            # Assign stranded torso/bag/flaps to nearest spine/root bone
            if co[vi, 2] > lm['spine'][1][2]:
                sp_dists = [np.linalg.norm(co[vi] - sp) for sp in lm['spine'][:-1]]
                bn = f'spine0{int(np.argmin(sp_dists)) + 1}'
                row[bi.get(bn, bi['root'])] = 1.0
            else:
                row[bi['root']] = 1.0
            nz = np.nonzero(row > 1e-4)[0]
        if len(nz) > 4:
            top4 = nz[np.argsort(-row[nz])[:4]]
            mask = np.ones(nb, dtype=bool)
            mask[top4] = False
            row[mask] = 0.0
            nz = top4
        row[nz] /= row[nz].sum()

    # Write back to Blender vertex groups
    for vg in obj.vertex_groups:
        vg.remove(list(range(nv)))
    for b_idx, bn in enumerate(bnames):
        vg = vgroups[bn]
        nz = np.nonzero(W[:, b_idx] > 1e-4)[0]
        for vi in nz:
            vg.add([int(vi)], float(W[vi, b_idx]), 'REPLACE')

    # Audit bleed after cleaning
    arm_l_all = [bi[b] for b in bnames if '.L' in b and any(k in b for k in ('lowerarm', 'wrist', 'hand', 'fingers', 'thumb'))]
    arm_r_all = [bi[b] for b in bnames if '.R' in b and any(k in b for k in ('lowerarm', 'wrist', 'hand', 'fingers', 'thumb'))]
    bleed_l = int(((W[:, arm_l_all].sum(1) > 0.1) & (W[:, torso_cols].sum(1) > 0.1)).sum())
    bleed_r = int(((W[:, arm_r_all].sum(1) > 0.1) & (W[:, torso_cols].sum(1) > 0.1)).sum())
    bleed_leg = int(((W[:, leg_l_cols].sum(1) > 0.1) & (W[:, leg_r_cols].sum(1) > 0.1) & (co[:, 2] < hard_leg_z)).sum())
    print(f'  weight audit: forearmL+torso={bleed_l}, forearmR+torso={bleed_r}, legL+legR(<{hard_leg_z:.2f})={bleed_leg}', flush=True)


def write_png_rgba(path, img_u8):
    """Write an HxWx3 uint8 RGB array as a PNG using only stdlib zlib/struct."""
    h, w, _ = img_u8.shape
    raw = b''.join(b'\x00' + img_u8[y].tobytes() for y in range(h))
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b'')
    Path(path).write_bytes(png)


def sample_vertex_rgb(obj):
    """Sample Base Color image pixels at each vertex's average UV."""
    nv = len(obj.data.vertices)
    rgb = np.full((nv, 3), 0.5, dtype=np.float64)
    mat = obj.data.materials[0] if obj.data.materials else None
    uv_layer = obj.data.uv_layers.active
    if not mat or not mat.use_nodes or not uv_layer:
        return rgb
    tex = next((n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image), None)
    if not tex:
        return rgb
    img = tex.image
    W, H = img.size
    if W == 0 or H == 0:
        return rgb
    px = np.array(img.pixels[:], dtype=np.float32).reshape(H, W, 4)[..., :3]
    uvs = np.empty(len(uv_layer.data) * 2, dtype=np.float64)
    uv_layer.data.foreach_get('uv', uvs)
    uvs = uvs.reshape(-1, 2)

    # Map each vertex to first loop UV (fast and accurate for face region)
    v_uv = np.zeros((nv, 2), dtype=np.float64)
    v_cnt = np.zeros(nv, dtype=np.int32)
    loop_vi = np.empty(len(obj.data.loops), dtype=np.int32)
    obj.data.loops.foreach_get('vertex_index', loop_vi)
    np.add.at(v_uv, loop_vi, uvs)
    np.add.at(v_cnt, loop_vi, 1)
    ok = v_cnt > 0
    v_uv[ok] /= v_cnt[ok, None]
    ux = np.clip((v_uv[:, 0] % 1.0) * (W - 1), 0, W - 1).astype(np.int32)
    vy = np.clip((v_uv[:, 1] % 1.0) * (H - 1), 0, H - 1).astype(np.int32)
    rgb = px[vy, ux].astype(np.float64)
    return rgb


def detect_face_landmarks(obj, lm, name, debug_dir=None):
    """Detect per-character nose, chin, eyes, brows, and mouth crease in Blender Z-up coords."""
    co = np.array([v.co[:] for v in obj.data.vertices], dtype=np.float64)
    rgb = sample_vertex_rgb(obj)
    lum = rgb @ np.array([0.299, 0.587, 0.114])
    H = lm['H']
    neck_z = lm['neck'][2]
    head_y = lm['head_base'][1]

    # Front-face mask
    ff = (co[:, 2] > neck_z + 0.020) & (co[:, 2] < float(co[:, 2].max()) - 0.015) & (co[:, 1] < head_y - 0.015) & (np.abs(co[:, 0]) < 0.080)

    # 1. Nose tip: most forward (-Y) point on midline above neck+5cm
    nose_m = ff & (np.abs(co[:, 0]) < 0.014) & (co[:, 2] > neck_z + 0.055) & (co[:, 2] < float(co[:, 2].max()) - 0.065)
    nose_pts = co[nose_m]
    ni = int(np.argmin(nose_pts[:, 1]))
    nose = nose_pts[ni].copy()

    # 2. Chin bottom: lowest Z front-face cluster on midline
    chin_m = ff & (np.abs(co[:, 0]) < 0.025) & (co[:, 1] < nose[1] + 0.042) & (co[:, 2] < nose[2] - 0.035)
    chin_pts = co[chin_m]
    chin_z = float(np.percentile(chin_pts[:, 2], 4)) if len(chin_pts) else float(nose[2] - 0.075)
    chin_y = float(np.median(chin_pts[chin_pts[:, 2] < chin_z + 0.012, 1])) if len(chin_pts) else float(nose[1] + 0.015)
    chin = np.array([0.0, chin_y, chin_z])

    # 3. Eyes (L = +X, R = -X): pupil/iris sits in socket [nose_z+0.015 .. nose_z+0.044], below brow
    eye_pairs = []
    for sgn in (1.0, -1.0):
        em = ff & (co[:, 0] * sgn > 0.017) & (co[:, 0] * sgn < 0.044) & (co[:, 2] > nose[2] + 0.015) & (co[:, 2] < nose[2] + 0.044) & (co[:, 1] < nose[1] + 0.040)
        if em.sum() > 8:
            ep, el = co[em], lum[em]
            # Combine darkness and socket depth (+Y) to avoid grabbing upper brow shadows
            score = el - 8.0 * (ep[:, 1] - ep[:, 1].min())
            dark = ep[score <= np.percentile(score, 18)]
            eye_pairs.append(np.median(dark, axis=0))
    if len(eye_pairs) == 2:
        ex = 0.5 * (abs(eye_pairs[0][0]) + abs(eye_pairs[1][0]))
        ey = 0.5 * (eye_pairs[0][1] + eye_pairs[1][1])
        ez = 0.5 * (eye_pairs[0][2] + eye_pairs[1][2])
    else:
        ex, ey, ez = 0.029, float(nose[1] + 0.018), float(nose[2] + 0.029)
    eye_l = np.array([ex, ey, ez])
    eye_r = np.array([-ex, ey, ez])

    # 4. Brows: luminance dip band 8..19 mm directly above eye pupil center
    brow_zs = []
    for sgn in (1.0, -1.0):
        bm = ff & (co[:, 0] * sgn > 0.015) & (co[:, 0] * sgn < 0.046) & (co[:, 2] > ez + 0.008) & (co[:, 2] < ez + 0.019) & (co[:, 1] < ey + 0.012)
        if bm.sum() > 6:
            bp, bl = co[bm], lum[bm]
            dark = bp[bl <= np.percentile(bl, 25)]
            brow_zs.append(float(np.median(dark[:, 2])))
    brow_z = float(np.mean(brow_zs)) if brow_zs else ez + 0.014

    # 5. Mouth crease: darkest horizontal lip-split band strictly in [0.30..0.46] from chin->nose (excludes moustache)
    span = max(0.04, nose[2] - chin_z)
    mz_lo = chin_z + 0.30 * span
    mz_hi = chin_z + 0.46 * span
    zs = np.linspace(mz_lo, mz_hi, 24)
    best_score, mouth_z = -1e9, chin_z + 0.39 * span
    for zc in zs:
        mm = ff & (np.abs(co[:, 0]) < 0.018) & (np.abs(co[:, 2] - zc) < 0.0022) & (co[:, 1] < nose[1] + 0.035)
        if mm.sum() >= 3:
            # Prefer dark lip crease + warm lip hue (R - G)
            sc = float(-np.median(lum[mm]) + 0.45 * np.median(rgb[mm, 0] - rgb[mm, 1]))
            if sc > best_score:
                best_score = sc
                mouth_z = float(zc)
    msl = ff & (np.abs(co[:, 0]) < 0.022) & (np.abs(co[:, 2] - mouth_z) < 0.004)
    mouth_y = float(np.median(co[msl, 1])) if msl.any() else float(nose[1] + 0.014)

    # Apply per-character calibrated offsets
    ft = FACE_TUNING.get(name, {})
    ez += ft.get('eye_z_off', 0.0)
    eye_l[2] = ez
    eye_r[2] = ez
    brow_z += ft.get('brow_z_off', 0.0)
    mouth_z += ft.get('mouth_z_off', 0.0)
    mouth_w = ft.get('mouth_w', 0.024 * (H / 1.72))
    msl2 = ff & (np.abs(co[:, 0]) < 0.022) & (np.abs(co[:, 2] - mouth_z) < 0.004)
    if msl2.any():
        mouth_y = float(np.median(co[msl2, 1]))

    flm = {
        'nose': nose,
        'chin': chin,
        'eye_l': eye_l,
        'eye_r': eye_r,
        'brow_z': brow_z,
        'mouth_z': mouth_z,
        'mouth_y': mouth_y,
        'mouth_w': mouth_w,
        'head_y': head_y,
        'blink_drop': ft.get('blink_drop', 0.012),
    }
    print(f'  face lm {name}: eye_z={ez:.3f} brow_z={brow_z:.3f} nose_z={nose[2]:.3f} mouth_z={mouth_z:.3f} chin_z={chin_z:.3f}', flush=True)

    # Render orthographic front face landmark debug PNG
    if debug_dir is not None:
        debug_dir.mkdir(parents=True, exist_ok=True)
        W_out, H_out = 256, 256
        canvas = np.full((H_out, W_out, 3), 30, dtype=np.uint8)
        z0, z1 = chin_z - 0.025, ez + 0.065
        x0, x1 = -0.085, 0.085
        pts_m = ff & (co[:, 2] >= z0) & (co[:, 2] <= z1) & (co[:, 0] >= x0) & (co[:, 0] <= x1)
        # Sort back-to-front (+Y to -Y) so frontmost vertices overwrite
        order = np.argsort(-co[pts_m, 1])
        p_sub = co[pts_m][order]
        c_sub = np.clip((rgb[pts_m][order] ** (1.0 / 2.2)) * 255.0, 0, 255).astype(np.uint8)
        px_x = np.clip(((p_sub[:, 0] - x0) / (x1 - x0) * (W_out - 1)).astype(int), 0, W_out - 1)
        px_y = np.clip(((z1 - p_sub[:, 2]) / (z1 - z0) * (H_out - 1)).astype(int), 0, H_out - 1)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                canvas[np.clip(px_y + dy, 0, H_out - 1), np.clip(px_x + dx, 0, W_out - 1)] = c_sub
        def draw_dot(wx, wz, col_rgb, r=3):
            cx = int(np.clip((wx - x0) / (x1 - x0) * (W_out - 1), 0, W_out - 1))
            cy = int(np.clip((z1 - wz) / (z1 - z0) * (H_out - 1), 0, H_out - 1))
            yy, xx = np.ogrid[:H_out, :W_out]
            canvas[(xx - cx) ** 2 + (yy - cy) ** 2 <= r * r] = col_rgb
        draw_dot(eye_l[0], eye_l[2], [0, 255, 80], 4)
        draw_dot(eye_r[0], eye_r[2], [0, 255, 80], 4)
        draw_dot(eye_l[0], brow_z, [80, 200, 255], 3)
        draw_dot(eye_r[0], brow_z, [80, 200, 255], 3)
        draw_dot(nose[0], nose[2], [255, 220, 40], 4)
        draw_dot(0.0, mouth_z, [255, 60, 60], 4)
        draw_dot(mouth_w, mouth_z, [255, 140, 60], 3)
        draw_dot(-mouth_w, mouth_z, [255, 140, 60], 3)
        draw_dot(0.0, chin_z, [220, 80, 255], 4)
        write_png_rgba(debug_dir / f'iter_04_landmarks_{name}.png', canvas)

    return flm


def _make_simple_mat(name, rgba, roughness=0.8):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = rgba
    if 'Roughness' in bsdf.inputs:
        bsdf.inputs['Roughness'].default_value = roughness
    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = 0.1
    return mat


def cut_mouth_cavity(obj, flm, name):
    """Slice the horizontal lip seam, extrude a dark inner mouth pocket, and add recessed teeth."""
    mz = flm['mouth_z']
    my = flm['mouth_y']
    mw = flm['mouth_w']

    # Keep material_index=0 as the textured body mesh so pad_cast_atlas & bake_cast_colors read primitives[0]
    mat_cav = _make_simple_mat(f'{name}_mouth_cavity', (0.040, 0.010, 0.012, 1.0), 0.95)
    mat_teeth = _make_simple_mat(f'{name}_mouth_teeth', (0.58, 0.54, 0.48, 1.0), 0.55)
    obj.data.materials.append(mat_cav)
    obj.data.materials.append(mat_teeth)

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    # Tag layer: 0=skin, 1=upper_lip_rim, 2=lower_lip_rim, 3=cavity_upper, 4=cavity_lower, 5=teeth_upper, 6=teeth_lower
    tag_layer = bm.verts.layers.int.new('lip_tag')

    # Record pre-existing boundary edges so we NEVER extrude unrelated mesh boundaries
    pre_boundary = {e for e in bm.edges if len(e.link_faces) <= 1}

    # 1. Bisect faces inside the front mouth box along z = mz and use EXACT geom_cut edges!
    mouth_faces = [
        f for f in bm.faces
        if any(abs(v.co.x) < mw * 1.15 and abs(v.co.z - mz) < 0.016 and v.co.y < my + 0.022 for v in f.verts)
    ]
    mouth_edges = list({e for f in mouth_faces for e in f.edges})
    mouth_verts = list({v for f in mouth_faces for v in f.verts})
    bis_res = bmesh.ops.bisect_plane(
        bm,
        geom=mouth_faces + mouth_edges + mouth_verts,
        dist=5e-5,
        plane_co=(0.0, my, mz),
        plane_no=(0.0, 0.0, 1.0),
    )
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    # 2. Take ONLY the exact bisected plane-cut edges within |x| < mw * 0.86 on the front face
    cut_edges = [
        g for g in bis_res['geom_cut']
        if isinstance(g, bmesh.types.BMEdge)
        and g not in pre_boundary
        and abs(0.5 * (g.verts[0].co.x + g.verts[1].co.x)) < mw * 0.86
        and g.verts[0].co.y < my + 0.020
        and g.verts[1].co.y < my + 0.020
        and len(g.link_faces) == 2
    ]
    cut_face_set = {f for e in cut_edges for f in e.link_faces}
    if cut_edges:
        bmesh.ops.split_edges(bm, edges=cut_edges)
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    # 3. Identify ONLY the upper vs lower boundary edges belonging to cut_face_set on z == mz
    upper_edges, lower_edges = [], []
    seen_e = set()
    for f in cut_face_set:
        if not f.is_valid:
            continue
        other_zs = [v.co.z for v in f.verts if abs(v.co.z - mz) > 5e-5]
        is_up = (max(other_zs, key=lambda z: abs(z - mz)) > mz) if other_zs else (f.calc_center_median().z > mz)
        for e in f.edges:
            if e in seen_e or e in pre_boundary or len(e.link_faces) != 1:
                continue
            if abs(e.verts[0].co.z - mz) < 4e-4 and abs(e.verts[1].co.z - mz) < 4e-4:
                seen_e.add(e)
                if is_up:
                    upper_edges.append(e)
                    for v in e.verts:
                        v[tag_layer] = 1
                else:
                    lower_edges.append(e)
                    for v in e.verts:
                        v[tag_layer] = 2

    # Ensure corner hinge vertices (shared by both upper and lower faces) stay tag=0
    for v in bm.verts:
        if v[tag_layer] in (1, 2):
            has_up = any(f.calc_center_median().z > mz + 1e-4 for f in v.link_faces)
            has_lo = any(f.calc_center_median().z < mz - 1e-4 for f in v.link_faces)
            if has_up and has_lo:
                v[tag_layer] = 0
            elif v[tag_layer] == 1:
                v.co.z += 0.00015
            elif v[tag_layer] == 2:
                v.co.z -= 0.00015

    # 4. Extrude upper & lower lip rims inward (+Y) into a closed dark pocket
    def extrude_rim(edges, dy, dz, tag_val):
        if not edges:
            return [], []
        res = bmesh.ops.extrude_edge_only(bm, edges=edges)
        new_verts = [g for g in res['geom'] if isinstance(g, bmesh.types.BMVert)]
        new_edges = [g for g in res['geom'] if isinstance(g, bmesh.types.BMEdge) and len(g.link_faces) == 1]
        new_faces = [g for g in res['geom'] if isinstance(g, bmesh.types.BMFace)]
        for v in new_verts:
            cf = max(0.25, 1.0 - (abs(v.co.x) / (mw * 0.95)) ** 2)
            v.co.y += dy * cf
            v.co.z += dz * cf
            v[tag_layer] = tag_val
        for f in new_faces:
            f.material_index = 1
        return new_verts, new_edges

    up_back, up_back_edges = extrude_rim(upper_edges, 0.022, +0.005, 3)
    lo_back, lo_back_edges = extrude_rim(lower_edges, 0.022, -0.005, 4)

    # Cap back wall cleanly via bridge_loops
    if up_back_edges and lo_back_edges:
        br = bmesh.ops.bridge_loops(bm, edges=up_back_edges + lo_back_edges)
        for f in br.get('faces', []):
            f.material_index = 1

    # 5. Add subtle curved upper and lower teeth ribbons recessed 5mm behind the lip seam
    def add_teeth_ribbon(z_lo, z_hi, y_off, tag_val):
        nx = 9
        xs = np.linspace(-mw * 0.70, mw * 0.70, nx)
        top_vs, bot_vs = [], []
        for x in xs:
            # Subtle dental arch curve receding toward corners (+Y)
            yy = my + y_off + 2.2 * (x * x)
            vt = bm.verts.new((float(x), float(yy), float(z_hi)))
            vb = bm.verts.new((float(x), float(yy), float(z_lo)))
            vt[tag_layer] = tag_val
            vb[tag_layer] = tag_val
            top_vs.append(vt)
            bot_vs.append(vb)
        for i in range(nx - 1):
            # Face normal pointing toward -Y (front)
            f = bm.faces.new((top_vs[i], bot_vs[i], bot_vs[i + 1], top_vs[i + 1]))
            f.material_index = 2

    add_teeth_ribbon(mz + 0.0008, mz + 0.0058, 0.0110, 5)
    add_teeth_ribbon(mz - 0.0062, mz - 0.0012, 0.0122, 6)

    bm.verts.ensure_lookup_table()
    # Fix cavity normals to face inward toward pocket center, teeth toward -Y
    pocket_c = Vector((0.0, my + 0.012, mz))
    for f in bm.faces:
        if f.material_index == 1:
            fc = f.calc_center_median()
            if f.normal.dot(pocket_c - fc) < 0:
                f.normal_flip()
        elif f.material_index == 2:
            if f.normal.y > 0:
                f.normal_flip()

    bm.to_mesh(obj.data)
    lip_tags = np.array([v[tag_layer] for v in bm.verts], dtype=np.int32)
    bm.free()
    obj.data.update()

    # Ensure new cavity/teeth verts have clean weights (upper -> head, lower -> jaw/head)
    if 'head' in obj.vertex_groups:
        vg_head = obj.vertex_groups['head']
        for vi in np.nonzero(np.isin(lip_tags, [3, 5]))[0]:
            vg_head.add([int(vi)], 1.0, 'REPLACE')
        for vi in np.nonzero(np.isin(lip_tags, [4, 6]))[0]:
            vg_head.add([int(vi)], 1.0, 'REPLACE')

    print(f'  cut mouth cavity + teeth for {name}: cut_edges={len(cut_edges)}, rim_up={(lip_tags==1).sum()}, rim_lo={(lip_tags==2).sum()}', flush=True)
    return lip_tags


def build_face_morphs_and_jaw(obj, lm, flm, lip_tags, name):
    """Sculpt 13 aligned facial expression shape keys and clean jaw bone weights."""
    co = np.array([v.co[:] for v in obj.data.vertices], dtype=np.float64)
    nv = len(co)
    H = lm['H']
    nose = flm['nose']
    chin = flm['chin']
    eye_l, eye_r = flm['eye_l'], flm['eye_r']
    brow_z = flm['brow_z']
    mz = flm['mouth_z']
    my = flm['mouth_y']
    mw = flm['mouth_w']
    blink_drop = flm.get('blink_drop', 0.012)

    front = (co[:, 2] > lm['neck'][2] + 0.010) & (co[:, 1] < flm['head_y'] - 0.010)
    is_upper_only = np.isin(lip_tags, [1, 3, 5])
    is_lower_only = np.isin(lip_tags, [2, 4, 6])

    # Clear existing shape keys if any, add Basis
    if obj.data.shape_keys:
        obj.shape_key_clear()
    obj.shape_key_add(name='Basis', from_mix=False)

    def add_key(kname, deltas):
        sk = obj.shape_key_add(name=kname, from_mix=False)
        pts = (co + deltas).astype(np.float32)
        sk.data.foreach_set('co', pts.ravel())

    # Helper masks
    dx_m = np.abs(co[:, 0])
    mx_falloff = np.clip(1.0 - (dx_m / (mw * 1.45)) ** 2, 0.0, 1.0)
    corner_x = np.exp(-((dx_m - mw * 0.92) / (mw * 0.48)) ** 2)

    # 1. mouth-open: upper lip/teeth/cavity_upper stay LOCKED; lower lip/lower teeth/chin drop in a smooth oval!
    d_open = np.zeros_like(co)
    hinge = np.array([0.0, flm['head_y'] - 0.005, eye_l[2] - 0.022])
    arch = np.clip(1.0 - (dx_m / (mw * 0.88)) ** 2, 0.0, 1.0) ** 1.1
    # Inside the slit width, lower side gets full 1.0 jaw weight all the way up to z=mz (no step gap!)
    in_slit_w = np.clip(1.0 - np.clip((dx_m - mw * 0.78) / (mw * 0.16), 0.0, 1.0), 0.0, 1.0)
    jaw_z_out = np.clip((mz - 0.002 - co[:, 2]) / 0.006, 0.0, 1.0)
    jaw_z_slit = np.where(is_lower_only | (co[:, 2] < mz), 1.0, 0.0)
    jaw_z_w = np.where(is_upper_only, 0.0, jaw_z_slit * in_slit_w + jaw_z_out * (1.0 - in_slit_w))
    jaw_bot_w = np.clip((co[:, 2] - (chin[2] - 0.018)) / 0.022, 0.0, 1.0)
    jaw_x_w = np.clip(1.0 - (dx_m / 0.058) ** 2, 0.0, 1.0)
    jaw_y_w = np.clip((flm['head_y'] - 0.012 - co[:, 1]) / 0.030, 0.0, 1.0)
    jaw_w = front * jaw_z_w * jaw_bot_w * jaw_x_w * jaw_y_w

    ang = math.radians(4.8)
    ca, sa = math.cos(ang), math.sin(ang)
    rel = co - hinge
    rot_y = rel[:, 1] * ca - rel[:, 2] * sa
    rot_z = rel[:, 1] * sa + rel[:, 2] * ca
    d_open += jaw_w[:, None] * (np.c_[rel[:, 0], rot_y, rot_z] - rel)

    # Smooth arch-shaped lower-lip drop (-Z) & tiny upper-lip lift (+Z), zero corner tearing
    lo_lip = front & (~is_upper_only) & (dx_m < mw * 0.90) & ((co[:, 2] < mz) | (lip_tags == 2)) & (co[:, 2] > mz - 0.012)
    lo_fac = np.where(lip_tags == 2, 1.0, np.clip(1.0 - (mz - co[:, 2]) / 0.012, 0.0, 1.0))
    d_open[:, 2] -= lo_lip * arch * lo_fac * 0.0036
    d_open[:, 1] += (lip_tags == 2) * arch * 0.0015

    up_lip = front & (~is_lower_only) & (dx_m < mw * 0.90) & ((co[:, 2] > mz) | (lip_tags == 1)) & (co[:, 2] < mz + 0.0045)
    up_fac = np.where(lip_tags == 1, 1.0, np.clip(1.0 - (co[:, 2] - mz) / 0.0045, 0.0, 1.0))
    d_open[:, 2] += up_lip * arch * up_fac * 0.0022
    add_key('mouth-open', d_open)

    # 2. mouth-pursing (OO)
    d_purse = np.zeros_like(co)
    m_zone = front & (~np.isin(lip_tags, [5, 6])) & (dx_m < mw * 1.45) & (np.abs(co[:, 2] - mz) < 0.012)
    mz_fall = np.exp(-((co[:, 2] - mz) / 0.0075) ** 2)
    pw = m_zone * mz_fall
    d_purse[:, 0] -= pw * np.sign(co[:, 0]) * np.clip(dx_m / mw, 0.0, 1.0) * 0.0080
    d_purse[:, 1] -= pw * mx_falloff * 0.0060
    add_key('mouth-pursing', d_purse)

    # 3. mouth-retraction (EE)
    d_ret = np.zeros_like(co)
    rw = front * (~np.isin(lip_tags, [3, 4, 5, 6])) * np.exp(-((co[:, 2] - mz) / 0.010) ** 2) * corner_x
    d_ret[:, 0] += rw * np.sign(co[:, 0]) * 0.0080
    d_ret[:, 1] += rw * 0.0040
    add_key('mouth-retraction', d_ret)

    # 4. mouth-corner-puller (smile)
    d_smile = np.zeros_like(co)
    sw = front * (~np.isin(lip_tags, [3, 4, 5, 6])) * np.exp(-((co[:, 2] - mz) / 0.012) ** 2) * corner_x
    d_smile[:, 2] += sw * 0.0060
    d_smile[:, 0] += sw * np.sign(co[:, 0]) * 0.0042
    d_smile[:, 1] += sw * 0.0042
    cheek_w = front * (~np.isin(lip_tags, [3, 4, 5, 6])) * np.exp(-((co[:, 2] - (mz + 0.016)) / 0.012) ** 2) * np.exp(-((dx_m - mw * 1.3) / 0.016) ** 2)
    d_smile[:, 2] += cheek_w * 0.0025
    d_smile[:, 1] -= cheek_w * 0.0016
    add_key('mouth-corner-puller', d_smile)

    # 5. mouth-depression (frown)
    d_dep = np.zeros_like(co)
    d_dep[:, 2] -= sw * 0.0055
    add_key('mouth-depression', d_dep)

    # 6-9. Eyelid closures and slits (100% smooth Gaussian curtain with ZERO hard step cutoff)
    for side, sgn, ept in (('left', 1.0, eye_l), ('right', -1.0, eye_r)):
        dx_e = np.abs(co[:, 0] - ept[0])
        ex_w = np.exp(-((dx_e / 0.0190) ** 2))
        # Upper lid curtain centered around ept[2]+0.0035, smoothly fading to 0 at brow_z-0.002 and below ept[2]-0.006
        brow_gate = np.clip((brow_z - 0.0015 - co[:, 2]) / 0.006, 0.0, 1.0)
        lo_gate = np.clip((co[:, 2] - (ept[2] - 0.0080)) / 0.0055, 0.0, 1.0)
        up_w = front * ex_w * brow_gate * lo_gate * np.exp(-((co[:, 2] - (ept[2] + 0.0020)) / 0.0085) ** 2)
        lo_w = front * ex_w * np.clip((ept[2] - 0.001 - co[:, 2]) / 0.004, 0.0, 1.0) * np.exp(-((co[:, 2] - (ept[2] - 0.0055)) / 0.0050) ** 2)
        d_close = np.zeros_like(co)
        d_close[:, 2] -= up_w * blink_drop
        d_close[:, 1] -= up_w * 0.0022
        d_close[:, 2] += lo_w * 0.0045
        add_key(f'eye-{side}-closure', d_close)

        d_slit = np.zeros_like(co)
        d_slit[:, 2] += lo_w * 0.0034
        d_slit[:, 2] -= up_w * 0.0028
        add_key(f'eye-{side}-slit', d_slit)

    # 10-13. Eyebrows up / down
    for side, sgn, ept in (('left', 1.0, eye_l), ('right', -1.0, eye_r)):
        dx_b = np.abs(co[:, 0] - ept[0])
        dz_b = np.abs(co[:, 2] - brow_z)
        bw = front * np.exp(-(dx_b / 0.017) ** 2) * np.exp(-(dz_b / 0.0065) ** 2) * (co[:, 2] > ept[2] + 0.005)
        d_up = np.zeros_like(co)
        d_up[:, 2] += bw * 0.0060
        add_key(f'eyebrows-{side}-up', d_up)
        d_dn = np.zeros_like(co)
        d_dn[:, 2] -= bw * 0.0050
        add_key(f'eyebrows-{side}-down', d_dn)

    # Paint clean jaw bone weights (strictly below mz / lower lip, transferring from head)
    if 'jaw' in obj.vertex_groups and 'head' in obj.vertex_groups:
        vg_jaw = obj.vertex_groups['jaw']
        vg_head = obj.vertex_groups['head']
        jaw_bone_z = np.where(is_lower_only, 1.0, np.where(is_upper_only, 0.0, np.clip((mz - 0.001 - co[:, 2]) / 0.005, 0.0, 1.0)))
        jw_all = front * jaw_bone_z * jaw_bot_w * jaw_x_w * jaw_y_w * 0.85
        for vi in np.nonzero(jw_all > 0.01)[0]:
            hw = 0.0
            for g in obj.data.vertices[vi].groups:
                if g.group == vg_head.index:
                    hw = g.weight
                    break
            take = min(hw, float(jw_all[vi]))
            if take > 0.01:
                vg_jaw.add([int(vi)], take, 'REPLACE')
                if hw - take > 1e-4:
                    vg_head.add([int(vi)], hw - take, 'REPLACE')
                else:
                    vg_head.remove([int(vi)])

    print(f'  sculpted 13 facial morphs + jaw weights for {name}', flush=True)


def build_character(name, scan_path, out_dir, target_tris, clean_w=True, do_morphs=True, cache_dir=None, debug_dir=None):
    print(f'=== Building {name} from {scan_path.name} ===', flush=True)
    clear_scene()
    target_h = TARGET_HEIGHTS[name]
    cache_blend = (cache_dir / f'{name}_base.blend') if cache_dir else None
    if cache_blend and cache_blend.exists():
        bpy.ops.wm.open_mainfile(filepath=str(cache_blend))
        obj = bpy.data.objects[f'{name}_body']
        print(f'  loaded cached base {cache_blend.name}', flush=True)
    else:
        obj = import_and_normalize(scan_path, target_h)
        obj.name = f'{name}_body'
        decimate_preserving_detail(obj, target_h, target_tris)
        if cache_blend:
            cache_dir.mkdir(parents=True, exist_ok=True)
            bpy.ops.file.pack_all()
            bpy.ops.wm.save_as_mainfile(filepath=str(cache_blend))
            print(f'  saved cache {cache_blend.name}', flush=True)

    co = np.array([v.co[:] for v in obj.data.vertices], dtype=np.float64)
    lm = detect_skeleton_landmarks(co, target_h)
    arm_obj = create_armature(name, lm)
    bind_via_welded_proxy(obj, arm_obj, lm)
    if clean_w:
        clean_weights(obj, lm, name)
    if do_morphs:
        flm = detect_face_landmarks(obj, lm, name, debug_dir=debug_dir)
        lip_tags = cut_mouth_cavity(obj, flm, name)
        build_face_morphs_and_jaw(obj, lm, flm, lip_tags, name)

    out_glb = out_dir / f'{name}.glb'
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.export_scene.gltf(
        filepath=str(out_glb),
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_skins=True,
        export_all_influences=False,
        export_morph=True,
        export_morph_normal=False,
        export_image_format='JPEG',
        export_jpeg_quality=88,
        export_materials='EXPORT',
    )
    print(f'  exported {out_glb} ({out_glb.stat().st_size / 1e6:.2f} MB)', flush=True)


def main():
    args = parse_args()
    scans_dir = Path(args.scans_dir)
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    scan_map = json.loads(Path(args.map_json).read_text(encoding='utf-8'))

    cache_dir = Path(args.cache_dir) if args.cache_dir else None
    debug_dir = Path(args.debug_dir) if args.debug_dir else None

    for name, fname in scan_map.items():
        if args.only and name != args.only:
            continue
        p = scans_dir / fname
        if not p.exists():
            raise FileNotFoundError(f'Missing scan GLB for {name}: {p}')
        build_character(
            name, p, out_dir, args.target_tris,
            clean_w=not args.no_weight_clean,
            do_morphs=not args.no_morphs,
            cache_dir=cache_dir,
            debug_dir=debug_dir,
        )


if __name__ == '__main__':
    main()
