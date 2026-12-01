"""Upgrade cast GLB rigs with 30 individual 3-phalanx finger bones (59 total joints) for UE5 & Three.js."""
from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Vector

FINGERS = ("index", "middle", "ring", "pinky")


def point_seg_dist(p: Vector, a: Vector, b: Vector, y_weight: float = 1.8) -> float:
    ab = b - a
    denom = ab.length_squared
    t = max(0.0, min(1.0, (p - a).dot(ab) / denom)) if denom > 1e-10 else 0.0
    proj = a + ab * t
    d = p - proj
    return math.sqrt(d.x * d.x + (d.y * y_weight) ** 2 + d.z * d.z)


def snap_finger_axis(pts: list[Vector], target_y: float, band_y: float, fallback_x: float, z_top: float, z_bot: float) -> tuple[Vector, Vector]:
    near = [p for p in pts if abs(p.y - target_y) <= band_y]
    if len(near) < 3:
        near = sorted(pts, key=lambda p: abs(p.y - target_y))[: max(3, len(pts) // 5)]
    xs = sorted(p.x for p in near)
    zs = sorted(p.z for p in near)
    cx = xs[len(xs) // 2] if xs else fallback_x
    top_pts = [p for p in near if p.z >= zs[max(0, int(len(zs) * 0.75))]]
    bot_pts = [p for p in near if p.z <= zs[min(len(zs) - 1, int(len(zs) * 0.15))]]
    x0 = sum(p.x for p in top_pts) / len(top_pts) if top_pts else cx
    x1 = sum(p.x for p in bot_pts) / len(bot_pts) if bot_pts else cx
    z0 = max(z_top, zs[-1] if zs else z_top)
    z1 = min(z_bot, zs[0] if zs else z_bot)
    return Vector((x0, target_y, z0)), Vector((x1, target_y, z1))


def upgrade_rig(in_glb: Path, out_glb: Path | None, out_fbx: Path | None, qa_png: Path | None) -> dict:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(in_glb))

    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    mesh = max((o for o in bpy.data.objects if o.type == "MESH"), key=lambda o: len(o.data.vertices))
    mw_arm_inv = arm.matrix_world.inverted()
    mw_mesh = mesh.matrix_world

    # Collect vertex positions in armature local space
    verts_arm = [mw_arm_inv @ (mw_mesh @ v.co) for v in mesh.data.vertices]
    bone_defs: dict[str, tuple[Vector, Vector, str, bool]] = {}

    for side in ("L", "R"):
        hand_name = f"hand.{side}"
        fing_name = f"fingers.{side}"
        thumb_name = f"thumb.{side}"
        hand_bone = arm.data.bones[hand_name]
        fing_bone = arm.data.bones[fing_name]
        thumb_bone = arm.data.bones[thumb_name]

        vg_hand = mesh.vertex_groups[hand_name].index
        vg_fing = mesh.vertex_groups[fing_name].index
        vg_thumb = mesh.vertex_groups[thumb_name].index

        fing_pts = []
        thumb_pts = []
        all_hand_pts = []
        for idx, v in enumerate(mesh.data.vertices):
            w_h = w_f = w_t = 0.0
            for g in v.groups:
                if g.group == vg_hand:
                    w_h = g.weight
                elif g.group == vg_fing:
                    w_f = g.weight
                elif g.group == vg_thumb:
                    w_t = g.weight
            if w_f > 0.15:
                fing_pts.append(verts_arm[idx])
            if w_t > 0.15:
                thumb_pts.append(verts_arm[idx])
            if w_h + w_f + w_t > 0.20:
                all_hand_pts.append(verts_arm[idx])

        # Compute palm/finger bounds from real vertices
        y_vals = sorted(p.y for p in fing_pts)
        z_vals = sorted(p.z for p in fing_pts)
        y_min = y_vals[0]
        y_max = y_vals[-1]
        y_span = max(0.032, y_max - y_min)
        knuckle_z = min(hand_bone.tail_local.z + 0.015, z_vals[int(len(z_vals) * 0.85)])
        tip_z = z_vals[0]
        fallback_x = sum(p.x for p in fing_pts) / len(fing_pts)

        # Thumb root & tip
        t_head = Vector(thumb_bone.head_local)
        front_thumb = sorted(thumb_pts, key=lambda p: (p.y, p.z))[: max(3, len(thumb_pts) // 8)]
        t_tip = sum(front_thumb, Vector((0.0, 0.0, 0.0))) / len(front_thumb) if front_thumb else Vector(thumb_bone.tail_local)
        if (t_tip - t_head).length < 0.025:
            t_tip = t_head + (Vector(thumb_bone.tail_local) - t_head).normalized() * 0.045

        t_dir = t_tip - t_head
        t01_a, t01_b = t_head, t_head + t_dir * 0.36
        t02_a, t02_b = t01_b, t_head + t_dir * 0.70
        t03_a, t03_b = t02_b, t_tip
        bone_defs[f"thumb_01.{side}"] = (t01_a, t01_b, hand_name, False)
        bone_defs[f"thumb_02.{side}"] = (t02_a, t02_b, f"thumb_01.{side}", True)
        bone_defs[f"thumb_03.{side}"] = (t03_a, t03_b, f"thumb_02.{side}", True)

        # Four 3-phalanx fingers ordered front (-Y, index) to back (+Y, pinky)
        y_fracs = (0.14, 0.38, 0.63, 0.87)
        len_scales = (0.94, 1.00, 0.94, 0.80)
        for fname, yf, lscale in zip(FINGERS, y_fracs, len_scales):
            fy = y_min + yf * y_span
            root_pt, tip_pt = snap_finger_axis(
                fing_pts, fy, y_span * 0.15, fallback_x, knuckle_z,
                knuckle_z - (knuckle_z - tip_z) * lscale,
            )
            f_vec = tip_pt - root_pt
            if f_vec.length < 0.025:
                f_vec = Vector((0.0, 0.0, -0.055 * lscale))
            p0 = root_pt
            p1 = root_pt + f_vec * 0.42
            p2 = root_pt + f_vec * 0.75
            p3 = root_pt + f_vec
            bone_defs[f"{fname}_01.{side}"] = (p0, p1, hand_name, False)
            bone_defs[f"{fname}_02.{side}"] = (p1, p2, f"{fname}_01.{side}", True)
            bone_defs[f"{fname}_03.{side}"] = (p2, p3, f"{fname}_02.{side}", True)

    # 1. Edit Armature: add 30 new digit bones & remove old fingers/thumb placeholders
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm.data.edit_bones
    for bname, (head, tail, parent_name, connected) in bone_defs.items():
        nb = eb.new(bname)
        nb.head = head
        nb.tail = tail
        nb.parent = eb[parent_name]
        nb.use_connect = connected
    for side in ("L", "R"):
        for old_b in (f"fingers.{side}", f"thumb.{side}"):
            if old_b in eb:
                eb.remove(eb[old_b])
    bpy.ops.object.mode_set(mode="OBJECT")

    # 2. Transfer skin weights smoothly from old fingers/thumb groups onto the 30 digit bones
    for bname in bone_defs:
        if bname not in mesh.vertex_groups:
            mesh.vertex_groups.new(name=bname)

    for side in ("L", "R"):
        vg_f = mesh.vertex_groups.get(f"fingers.{side}")
        vg_t = mesh.vertex_groups.get(f"thumb.{side}")
        vg_h = mesh.vertex_groups.get(f"hand.{side}")
        if not vg_f or not vg_t:
            continue
        idx_f, idx_t = vg_f.index, vg_t.index
        idx_h = vg_h.index if vg_h else -1

        side_digits = [k for k in bone_defs if k.endswith(f".{side}")]
        finger_digits = [k for k in side_digits if not k.startswith("thumb_")]
        thumb_digits = [k for k in side_digits if k.startswith("thumb_")]
        # Lowest knuckle Z of fingers for smooth hand-to-knuckle transition
        knuckle_ref_z = max(bone_defs[f"index_01.{side}"][0].z, bone_defs[f"middle_01.{side}"][0].z)
        sigma = 0.011

        for v_idx, v in enumerate(mesh.data.vertices):
            wf = wt = wh = 0.0
            for g in v.groups:
                if g.group == idx_f:
                    wf = g.weight
                elif g.group == idx_t:
                    wt = g.weight
                elif g.group == idx_h:
                    wh = g.weight
            if wf <= 1e-5 and wt <= 1e-5:
                continue

            p = verts_arm[v_idx]
            if wf > 1e-5:
                dists = [(k, point_seg_dist(p, bone_defs[k][0], bone_defs[k][1], y_weight=2.1)) for k in finger_digits]
                dists.sort(key=lambda item: item[1])
                top = dists[:3]
                raw = [(k, math.exp(-(d * d) / (2.0 * sigma * sigma))) for k, d in top]
                tot = sum(w for _, w in raw) or 1.0
                for k, w in raw:
                    mesh.vertex_groups[k].add([v_idx], wf * (w / tot), "ADD")
                vg_f.remove([v_idx])

            if wt > 1e-5:
                dists = [(k, point_seg_dist(p, bone_defs[k][0], bone_defs[k][1], y_weight=1.3)) for k in thumb_digits]
                dists.sort(key=lambda item: item[1])
                top = dists[:2]
                raw = [(k, math.exp(-(d * d) / (2.0 * (sigma * 1.2) ** 2))) for k, d in top]
                tot = sum(w for _, w in raw) or 1.0
                for k, w in raw:
                    mesh.vertex_groups[k].add([v_idx], wt * (w / tot), "ADD")
                vg_t.remove([v_idx])

            # Blend lower palm edge smoothly if vertex sits below knuckle line
            if wh > 0.25 and p.z < knuckle_ref_z - 0.006:
                transfer = wh * min(0.45, (knuckle_ref_z - p.z) * 18.0)
                nearest = min(
                    (f"{fn}_01.{side}" for fn in FINGERS),
                    key=lambda k: point_seg_dist(p, bone_defs[k][0], bone_defs[k][1], y_weight=2.0),
                )
                mesh.vertex_groups[nearest].add([v_idx], transfer, "ADD")
                mesh.vertex_groups[f"hand.{side}"].add([v_idx], wh - transfer, "REPLACE")

        mesh.vertex_groups.remove(vg_f)
        mesh.vertex_groups.remove(vg_t)

    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)

    # 3. Export GLB (Three.js / glTF) & FBX (Unreal Engine 5) in neutral rest pose
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = arm
    if out_glb:
        out_glb.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.export_scene.gltf(
            filepath=str(out_glb),
            export_format="GLB",
            use_selection=True,
            export_skins=True,
            export_yup=True,
            export_materials="EXPORT",
        )
    if out_fbx:
        out_fbx.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.export_scene.fbx(
            filepath=str(out_fbx),
            use_selection=True,
            object_types={"ARMATURE", "MESH"},
            apply_scale_options="FBX_SCALE_ALL",
            axis_forward="-Y",
            axis_up="Z",
            add_leaf_bones=False,
            armature_nodetype="NULL",
            mesh_smooth_type="FACE",
            path_mode="COPY",
            embed_textures=True,
        )

    # 4. Optional hand articulation QA render (curling ring/pinky/thumb, slight index/middle flex)
    if qa_png:
        qa_png.parent.mkdir(parents=True, exist_ok=True)
        bpy.context.view_layer.objects.active = arm
        bpy.ops.object.mode_set(mode="POSE")
        for pb in arm.pose.bones:
            pb.rotation_mode = "XYZ"
        # Curl fingers inward toward palm (-X/+X depending on bone roll: test world-aligned curl via local X/Z)
        for fname, angle in (("index", 0.35), ("middle", 0.55), ("ring", 0.95), ("pinky", 1.15)):
            for seg in ("01", "02", "03"):
                pb = arm.pose.bones[f"{fname}_{seg}.L"]
                pb.rotation_euler = Euler((0.0, angle * (0.7 if seg == "01" else 0.9), 0.0), "XYZ")
        for seg, ang in (("01", (0.25, -0.35, 0.30)), ("02", (0.15, -0.45, 0.15)), ("03", (0.1, -0.4, 0.0))):
            arm.pose.bones[f"thumb_{seg}.L"].rotation_euler = Euler(ang, "XYZ")
        bpy.ops.object.mode_set(mode="OBJECT")

        hand_center = arm.matrix_world @ bone_defs["middle_01.L"][0]
        cam_data = bpy.data.cameras.new("HandQA")
        cam_data.lens = 55
        cam_obj = bpy.data.objects.new("HandQA", cam_data)
        bpy.context.collection.objects.link(cam_obj)
        cam_pos = hand_center + Vector((0.18, -0.24, 0.02))
        cam_obj.location = cam_pos
        cam_obj.rotation_euler = (hand_center - cam_pos).to_track_quat("-Z", "Y").to_euler()
        sc = bpy.context.scene
        sc.camera = cam_obj
        sc.render.engine = "BLENDER_WORKBENCH"
        sc.display.shading.light = "STUDIO"
        sc.display.shading.color_type = "MATERIAL"
        sc.render.resolution_x, sc.render.resolution_y = (640, 640)
        sc.render.filepath = str(qa_png)
        bpy.ops.render.render(write_still=True)

    return {"character": in_glb.stem, "bones": len(arm.data.bones), "verts": len(mesh.data.vertices)}


def main() -> None:
    argv = sys.argv[sys.argv.index("--") + 1 :]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--in", dest="in_glb", type=Path, required=True)
    parser.add_argument("--out-glb", type=Path, default=None)
    parser.add_argument("--out-fbx", type=Path, default=None)
    parser.add_argument("--qa-png", type=Path, default=None)
    args = parser.parse_args(argv)
    info = upgrade_rig(args.in_glb.resolve(), args.out_glb.resolve() if args.out_glb else None, args.out_fbx.resolve() if args.out_fbx else None, args.qa_png.resolve() if args.qa_png else None)
    print("RIG_UPGRADE_OK:", info)


if __name__ == "__main__":
    main()
