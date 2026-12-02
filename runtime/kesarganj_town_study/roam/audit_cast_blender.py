"""Read-only cast & animal GLB structural audit for Kesarganj using Blender 5.3 + glTF 2.0 inspection.

Usage:
    python runtime/kesarganj_town_study/roam/audit_cast_blender.py
    python runtime/kesarganj_town_study/roam/audit_cast_blender.py --no-blender
"""
from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import struct
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROAM_DIR = Path(__file__).resolve().parent
REPO_ROOT = ROAM_DIR.parents[2]
DEFAULT_ROAM_MODELS_DIR = REPO_ROOT / "out" / "playable-town" / "roam" / "models"
DEFAULT_CAST3D_DIR = REPO_ROOT / "assets" / "cast3d"
DEFAULT_UE5_CAST_DIR = REPO_ROOT / "out" / "ue5_pack" / "cast"
DEFAULT_OUT_JSON = (
    REPO_ROOT / "knowledge" / "vision_memory" / "kesarganj_overhaul" / "character_cast_audit.json"
)
DEFAULT_BLENDER_EXE = Path(r"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe")
HERO_CAST_IDS = ("aarav", "kabir", "rhea", "vikram")


def resolve_blender_exe(explicit: str | None = None) -> Path | None:
    """Locate Blender 5.3 executable from explicit arg, env, default path, or PATH."""
    candidates: list[Path] = []
    if explicit:
        candidates.append(Path(explicit))
    env_exe = os.environ.get("BLENDER_EXE")
    if env_exe:
        candidates.append(Path(env_exe))
    candidates.append(DEFAULT_BLENDER_EXE)
    which_exe = shutil.which("blender")
    if which_exe:
        candidates.append(Path(which_exe))
    for cand in candidates:
        if cand.is_file():
            return cand
    return None


def _read_png_dimensions(blob: bytes) -> tuple[int, int] | None:
    if len(blob) >= 24 and blob[:8] == b"\x89PNG\r\n\x1a\n" and blob[12:16] == b"IHDR":
        w, h = struct.unpack(">II", blob[16:24])
        return int(w), int(h)
    return None


def _read_jpeg_dimensions(blob: bytes) -> tuple[int, int] | None:
    if len(blob) < 4 or blob[:2] != b"\xff\xd8":
        return None
    i = 2
    while i + 9 < len(blob):
        if blob[i] != 0xFF:
            i += 1
            continue
        marker = blob[i + 1]
        if marker in (0xD8, 0xD9, 0x00) or (0xD0 <= marker <= 0xD7):
            i += 2
            continue
        if i + 4 > len(blob):
            break
        seg_len = struct.unpack(">H", blob[i + 2 : i + 4])[0]
        if marker in (0xC0, 0xC1, 0xC2, 0xC3) and i + 9 <= len(blob):
            h, w = struct.unpack(">HH", blob[i + 5 : i + 9])
            return int(w), int(h)
        if seg_len < 2:
            break
        i += 2 + seg_len
    return None


def _mat4_identity() -> list[float]:
    return [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0]


def _mat4_mul(a: list[float], b: list[float]) -> list[float]:
    """Column-major 4x4 matrix multiply (glTF convention)."""
    out = [0.0] * 16
    for col in range(4):
        for row in range(4):
            out[col * 4 + row] = sum(a[k * 4 + row] * b[col * 4 + k] for k in range(4))
    return out


def _mat4_from_trs(t: list[float], r: list[float], s: list[float]) -> list[float]:
    x, y, z, w = r
    x2, y2, z2 = x + x, y + y, z + z
    xx, xy, xz = x * x2, x * y2, x * z2
    yy, yz, zz = y * y2, y * z2, z * z2
    wx, wy, wz = w * x2, w * y2, w * z2
    sx, sy, sz = s
    return [
        (1.0 - (yy + zz)) * sx,
        (xy + wz) * sx,
        (xz - wy) * sx,
        0.0,
        (xy - wz) * sy,
        (1.0 - (xx + zz)) * sy,
        (yz + wx) * sy,
        0.0,
        (xz + wy) * sz,
        (yz - wx) * sz,
        (1.0 - (xx + yy)) * sz,
        0.0,
        t[0],
        t[1],
        t[2],
        1.0,
    ]


def _transform_point(m: list[float], p: list[float]) -> list[float]:
    x, y, z = p
    return [
        m[0] * x + m[4] * y + m[8] * z + m[12],
        m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14],
    ]


def _node_local_matrix(node: dict[str, Any]) -> list[float]:
    if "matrix" in node and len(node["matrix"]) == 16:
        return [float(v) for v in node["matrix"]]
    t = [float(v) for v in node.get("translation", [0.0, 0.0, 0.0])]
    r = [float(v) for v in node.get("rotation", [0.0, 0.0, 0.0, 1.0])]
    s = [float(v) for v in node.get("scale", [1.0, 1.0, 1.0])]
    return _mat4_from_trs(t, r, s)


def parse_glb_gltf(path: Path) -> dict[str, Any]:
    """Parse glTF 2.0 binary chunks and extract structural metrics without modifying the file."""
    data = path.read_bytes()
    if len(data) < 12:
        raise ValueError(f"{path} is too small to be a GLB ({len(data)} bytes)")
    magic, version, total_len = struct.unpack("<4sII", data[:12])
    if magic != b"glTF" or version != 2:
        raise ValueError(f"{path} is not glTF 2.0 binary (magic={magic!r}, version={version})")

    offset = 12
    gltf_json: dict[str, Any] | None = None
    bin_chunk = b""
    while offset + 8 <= len(data):
        chunk_len, chunk_type = struct.unpack("<II", data[offset : offset + 8])
        chunk_data = data[offset + 8 : offset + 8 + chunk_len]
        offset += 8 + chunk_len
        if chunk_type == 0x4E4F534A:  # JSON
            gltf_json = json.loads(chunk_data.decode("utf-8"))
        elif chunk_type == 0x004E4942:  # BIN
            bin_chunk = chunk_data

    if gltf_json is None:
        raise ValueError(f"{path} missing JSON chunk")

    accessors = gltf_json.get("accessors", [])
    buffer_views = gltf_json.get("bufferViews", [])
    meshes = gltf_json.get("meshes", [])
    nodes = gltf_json.get("nodes", [])
    skins = gltf_json.get("skins", [])
    animations = gltf_json.get("animations", [])
    materials = gltf_json.get("materials", [])
    textures = gltf_json.get("textures", [])
    images = gltf_json.get("images", [])

    # Compute triangle count from primitives (default mode 4 = TRIANGLES).
    tri_count = 0
    vert_count = 0
    for mesh in meshes:
        for prim in mesh.get("primitives", []):
            mode = prim.get("mode", 4)
            pos_idx = prim.get("attributes", {}).get("POSITION")
            if pos_idx is not None and pos_idx < len(accessors):
                vert_count += int(accessors[pos_idx].get("count", 0))
            if "indices" in prim and prim["indices"] < len(accessors):
                idx_count = int(accessors[prim["indices"]].get("count", 0))
            elif pos_idx is not None and pos_idx < len(accessors):
                idx_count = int(accessors[pos_idx].get("count", 0))
            else:
                idx_count = 0
            if mode == 4:
                tri_count += idx_count // 3
            elif mode in (5, 6) and idx_count >= 3:
                tri_count += idx_count - 2

    # Traverse scene graph to compute world-space Y-up bounding box from POSITION accessors.
    world_mats: dict[int, list[float]] = {}

    def walk_node(idx: int, parent_mat: list[float]) -> None:
        if idx < 0 or idx >= len(nodes):
            return
        m = _mat4_mul(parent_mat, _node_local_matrix(nodes[idx]))
        world_mats[idx] = m
        for child in nodes[idx].get("children", []):
            walk_node(child, m)

    scenes = gltf_json.get("scenes", [])
    scene_idx = gltf_json.get("scene", 0)
    if scenes and 0 <= scene_idx < len(scenes):
        for root_idx in scenes[scene_idx].get("nodes", []):
            walk_node(root_idx, _mat4_identity())
    else:
        for i in range(len(nodes)):
            if i not in world_mats:
                walk_node(i, _mat4_identity())

    bb_min = [math.inf, math.inf, math.inf]
    bb_max = [-math.inf, -math.inf, -math.inf]
    for node_idx, node in enumerate(nodes):
        if "mesh" not in node:
            continue
        mesh = meshes[node["mesh"]]
        mat = world_mats.get(node_idx, _mat4_identity())
        for prim in mesh.get("primitives", []):
            pos_idx = prim.get("attributes", {}).get("POSITION")
            if pos_idx is None or pos_idx >= len(accessors):
                continue
            acc = accessors[pos_idx]
            pmin = acc.get("min")
            pmax = acc.get("max")
            if not pmin or not pmax or len(pmin) < 3 or len(pmax) < 3:
                continue
            for cx in (pmin[0], pmax[0]):
                for cy in (pmin[1], pmax[1]):
                    for cz in (pmin[2], pmax[2]):
                        wx, wy, wz = _transform_point(mat, [cx, cy, cz])
                        bb_min[0] = min(bb_min[0], wx)
                        bb_min[1] = min(bb_min[1], wy)
                        bb_min[2] = min(bb_min[2], wz)
                        bb_max[0] = max(bb_max[0], wx)
                        bb_max[1] = max(bb_max[1], wy)
                        bb_max[2] = max(bb_max[2], wz)

    has_bbox = all(math.isfinite(v) for v in bb_min + bb_max)
    bbox_y_up = (
        {
            "min": [round(v, 4) for v in bb_min],
            "max": [round(v, 4) for v in bb_max],
            "dimensions_xyz": [round(bb_max[i] - bb_min[i], 4) for i in range(3)],
            "height_m": round(bb_max[1] - bb_min[1], 4),
            "min_y": round(bb_min[1], 4),
        }
        if has_bbox
        else None
    )

    # Extract skin & joint info.
    skin_details = [
        {
            "name": s.get("name", f"skin_{i}"),
            "joint_count": len(s.get("joints", [])),
        }
        for i, s in enumerate(skins)
    ]
    total_skin_joints = sum(len(s.get("joints", [])) for s in skins)
    unique_skin_joints = len({j for s in skins for j in s.get("joints", [])})

    # Extract animation clips.
    anim_details = [
        {
            "name": a.get("name", f"anim_{i}"),
            "channel_count": len(a.get("channels", [])),
            "sampler_count": len(a.get("samplers", [])),
        }
        for i, a in enumerate(animations)
    ]

    # Extract materials.
    mat_details = []
    for i, m in enumerate(materials):
        pbr = m.get("pbrMetallicRoughness", {})
        mat_details.append(
            {
                "name": m.get("name", f"material_{i}"),
                "alphaMode": m.get("alphaMode", "OPAQUE"),
                "doubleSided": bool(m.get("doubleSided", False)),
                "hasBaseColorTexture": "baseColorTexture" in pbr,
                "hasNormalTexture": "normalTexture" in m,
                "hasMetallicRoughnessTexture": "metallicRoughnessTexture" in pbr,
                "metallicFactor": pbr.get("metallicFactor", 1.0),
                "roughnessFactor": pbr.get("roughnessFactor", 1.0),
            }
        )

    # Extract images & dimensions from embedded BIN chunk.
    image_details = []
    for i, img in enumerate(images):
        mime = img.get("mimeType", "unknown")
        dims: tuple[int, int] | None = None
        byte_len = 0
        if "bufferView" in img and img["bufferView"] < len(buffer_views):
            bv = buffer_views[img["bufferView"]]
            bv_off = int(bv.get("byteOffset", 0))
            bv_len = int(bv.get("byteLength", 0))
            byte_len = bv_len
            blob = bin_chunk[bv_off : bv_off + bv_len]
            if mime == "image/png" or blob[:8] == b"\x89PNG\r\n\x1a\n":
                dims = _read_png_dimensions(blob)
            elif mime == "image/jpeg" or blob[:2] == b"\xff\xd8":
                dims = _read_jpeg_dimensions(blob)
        image_details.append(
            {
                "name": img.get("name", f"image_{i}"),
                "mimeType": mime,
                "uri": img.get("uri"),
                "bytes": byte_len,
                "width": dims[0] if dims else None,
                "height": dims[1] if dims else None,
            }
        )

    asset_meta = gltf_json.get("asset", {})
    return {
        "file_bytes": len(data),
        "asset_version": asset_meta.get("version"),
        "asset_generator": asset_meta.get("generator"),
        "extensions_used": gltf_json.get("extensionsUsed", []),
        "extensions_required": gltf_json.get("extensionsRequired", []),
        "up_axis": "+Y (glTF 2.0 spec)",
        "mesh_count": len(meshes),
        "vertex_count": vert_count,
        "triangle_count": tri_count,
        "skin_count": len(skins),
        "bone_count_unique": unique_skin_joints,
        "bone_count_total_across_skins": total_skin_joints,
        "skins": skin_details,
        "animation_clip_count": len(animations),
        "animation_clips": [a["name"] for a in anim_details],
        "animations_detail": anim_details,
        "material_count": len(materials),
        "materials": mat_details,
        "texture_count": len(textures),
        "image_count": len(images),
        "images": image_details,
        "bounding_box_y_up": bbox_y_up,
    }


def _blender_worker_main(manifest_path: Path, out_path: Path) -> None:
    """Run inside Blender 5.3 headless to inspect each GLB via bpy (read-only)."""
    import bpy  # type: ignore
    from mathutils import Vector  # type: ignore

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    results: dict[str, Any] = {
        "blender_version": bpy.app.version_string,
        "blender_version_tuple": list(bpy.app.version),
        "files": {},
    }

    for entry in manifest["targets"]:
        key = entry["key"]
        glb_path = Path(entry["abs_path"])
        if not glb_path.is_file():
            results["files"][key] = {"exists": False, "error": "file not found"}
            continue

        bpy.ops.wm.read_factory_settings(use_empty=True)
        try:
            res = bpy.ops.import_scene.gltf(filepath=str(glb_path))
            if "FINISHED" not in res:
                results["files"][key] = {"exists": True, "error": f"import returned {res}"}
                continue

            depsgraph = bpy.context.evaluated_depsgraph_get()
            bpy.context.view_layer.update()

            bone_shape_objs = set()
            for arm_obj in bpy.data.objects:
                if arm_obj.type == "ARMATURE" and arm_obj.pose:
                    for pb in arm_obj.pose.bones:
                        if pb.custom_shape is not None:
                            bone_shape_objs.add(pb.custom_shape.name)

            mesh_objects = [
                o
                for o in bpy.data.objects
                if o.type == "MESH"
                and o.name not in bone_shape_objs
                and not any(c.name == "glTF_not_exported" for c in o.users_collection)
            ]
            armature_objects = [o for o in bpy.data.objects if o.type == "ARMATURE"]

            tri_count = 0
            vert_count = 0
            bb_min = [math.inf, math.inf, math.inf]
            bb_max = [-math.inf, -math.inf, -math.inf]

            for obj in mesh_objects:
                eval_obj = obj.evaluated_get(depsgraph)
                me = eval_obj.to_mesh()
                try:
                    me.calc_loop_triangles()
                    tri_count += len(me.loop_triangles)
                    vert_count += len(me.vertices)
                    for corner in eval_obj.bound_box:
                        wc = eval_obj.matrix_world @ Vector(corner)
                        bb_min[0] = min(bb_min[0], wc.x)
                        bb_min[1] = min(bb_min[1], wc.y)
                        bb_min[2] = min(bb_min[2], wc.z)
                        bb_max[0] = max(bb_max[0], wc.x)
                        bb_max[1] = max(bb_max[1], wc.y)
                        bb_max[2] = max(bb_max[2], wc.z)
                finally:
                    eval_obj.to_mesh_clear()

            has_bbox = all(math.isfinite(v) for v in bb_min + bb_max)
            bbox_z_up = (
                {
                    "min": [round(v, 4) for v in bb_min],
                    "max": [round(v, 4) for v in bb_max],
                    "dimensions_xyz": [round(bb_max[i] - bb_min[i], 4) for i in range(3)],
                    "height_m": round(bb_max[2] - bb_min[2], 4),
                    "min_z": round(bb_min[2], 4),
                }
                if has_bbox
                else None
            )

            total_bones = sum(len(a.data.bones) for a in armature_objects)
            deform_bones = sum(
                sum(1 for b in a.data.bones if b.use_deform) for a in armature_objects
            )
            armature_summaries = [
                {
                    "name": a.name,
                    "bone_count": len(a.data.bones),
                    "deform_bone_count": sum(1 for b in a.data.bones if b.use_deform),
                }
                for a in armature_objects
            ]

            actions_info = []
            for act in bpy.data.actions:
                slot_count = len(act.slots) if hasattr(act, "slots") else 0
                actions_info.append(
                    {
                        "name": act.name,
                        "frame_start": round(float(act.frame_range[0]), 3),
                        "frame_end": round(float(act.frame_range[1]), 3),
                        "slot_count": slot_count,
                    }
                )

            materials_info = []
            for mat in bpy.data.materials:
                node_types = []
                if mat.node_tree:
                    node_types = sorted({n.type for n in mat.node_tree.nodes})
                materials_info.append(
                    {
                        "name": mat.name,
                        "node_types": node_types,
                    }
                )

            images_info = []
            for img in bpy.data.images:
                if img.name in ("Render Result", "Viewer Node"):
                    continue
                images_info.append(
                    {
                        "name": img.name,
                        "size": [int(img.size[0]), int(img.size[1])],
                        "channels": int(img.channels),
                        "packed": img.packed_file is not None,
                    }
                )

            results["files"][key] = {
                "exists": True,
                "blender_up_axis": "+Z (Blender world after glTF import)",
                "mesh_object_count": len(mesh_objects),
                "armature_count": len(armature_objects),
                "armatures": armature_summaries,
                "bone_count": total_bones,
                "deform_bone_count": deform_bones,
                "vertex_count": vert_count,
                "triangle_count": tri_count,
                "animation_clip_count": len(actions_info),
                "animation_clips": [a["name"] for a in actions_info],
                "actions": actions_info,
                "material_count": len(materials_info),
                "materials": materials_info,
                "image_count": len(images_info),
                "images": images_info,
                "bounding_box_z_up": bbox_z_up,
            }
        except Exception as exc:  # noqa: BLE001
            results["files"][key] = {"exists": True, "error": f"{type(exc).__name__}: {exc}"}

    out_path.write_text(json.dumps(results, indent=2), encoding="utf-8")


def collect_targets(
    roam_models_dir: Path,
    cast3d_dir: Path,
    ue5_cast_dir: Path,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Discover all roam cast/animal GLBs and hero cast GLBs across known directories."""
    targets: list[dict[str, Any]] = []

    roam_hero_presence: dict[str, bool] = {}
    for hero_id in HERO_CAST_IDS:
        p = roam_models_dir / f"{hero_id}.glb"
        roam_hero_presence[f"{hero_id}.glb"] = p.is_file()
        if p.is_file():
            targets.append(
                {
                    "key": f"roam/models/{hero_id}.glb",
                    "id": hero_id,
                    "category": "hero_cast_roam",
                    "rel_path": p.relative_to(REPO_ROOT).as_posix(),
                    "abs_path": str(p.resolve()),
                }
            )

    for subdir, category in (("humans", "roam_human"), ("animals", "roam_animal")):
        folder = roam_models_dir / subdir
        if folder.is_dir():
            for glb in sorted(folder.glob("*.glb")):
                targets.append(
                    {
                        "key": f"roam/models/{subdir}/{glb.name}",
                        "id": glb.stem,
                        "category": category,
                        "rel_path": glb.relative_to(REPO_ROOT).as_posix(),
                        "abs_path": str(glb.resolve()),
                    }
                )

    for hero_id in HERO_CAST_IDS:
        p_base = cast3d_dir / f"{hero_id}.glb"
        if p_base.is_file():
            targets.append(
                {
                    "key": f"assets/cast3d/{hero_id}.glb",
                    "id": hero_id,
                    "category": "hero_cast_base",
                    "rel_path": p_base.relative_to(REPO_ROOT).as_posix(),
                    "abs_path": str(p_base.resolve()),
                }
            )
        p_ue5 = ue5_cast_dir / f"{hero_id}.glb"
        if p_ue5.is_file():
            targets.append(
                {
                    "key": f"ue5_pack/cast/{hero_id}.glb",
                    "id": hero_id,
                    "category": "hero_cast_ue5_finger_rig",
                    "rel_path": p_ue5.relative_to(REPO_ROOT).as_posix(),
                    "abs_path": str(p_ue5.resolve()),
                }
            )

    location_check = {
        "roam_models_dir": roam_models_dir.relative_to(REPO_ROOT).as_posix(),
        "hero_cast_in_roam_models": roam_hero_presence,
        "missing_from_roam_models": [k for k, present in roam_hero_presence.items() if not present],
        "hero_cast_fallback_dirs": [
            d.relative_to(REPO_ROOT).as_posix()
            for d in (cast3d_dir, ue5_cast_dir)
            if d.is_dir()
        ],
    }
    return targets, location_check


def run_blender_audit(blender_exe: Path, targets: list[dict[str, Any]]) -> dict[str, Any]:
    """Invoke Blender 5.3 headless once to inspect all target GLBs cleanly."""
    with tempfile.TemporaryDirectory(prefix="kesarganj_cast_audit_") as tmp_dir:
        tmp = Path(tmp_dir)
        manifest_path = tmp / "manifest.json"
        out_path = tmp / "blender_results.json"
        manifest_path.write_text(json.dumps({"targets": targets}, indent=2), encoding="utf-8")

        cmd = [
            str(blender_exe),
            "-b",
            "--factory-startup",
            "--python-exit-code",
            "1",
            "-P",
            str(Path(__file__).resolve()),
            "--",
            "--blender-worker",
            "--manifest",
            str(manifest_path),
            "--worker-out",
            str(out_path),
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if proc.returncode != 0 or not out_path.is_file():
            raise RuntimeError(
                f"Blender audit worker failed (rc={proc.returncode}):\n"
                f"STDOUT:\n{proc.stdout[-1500:]}\nSTDERR:\n{proc.stderr[-1500:]}"
            )
        return json.loads(out_path.read_text(encoding="utf-8"))


def build_audit_report(
    roam_models_dir: Path,
    cast3d_dir: Path,
    ue5_cast_dir: Path,
    blender_exe: Path | None,
    use_blender: bool,
) -> dict[str, Any]:
    """Run glTF + optional Blender 5.3 read-only audit across all discovered cast GLBs."""
    targets, location_check = collect_targets(roam_models_dir, cast3d_dir, ue5_cast_dir)

    blender_data: dict[str, Any] | None = None
    blender_error: str | None = None
    if use_blender and blender_exe is not None:
        try:
            blender_data = run_blender_audit(blender_exe, targets)
        except Exception as exc:  # noqa: BLE001
            blender_error = str(exc)

    assets_report: list[dict[str, Any]] = []
    category_counts: dict[str, int] = {}
    total_tris = 0
    total_bytes = 0

    for entry in targets:
        glb_path = Path(entry["abs_path"])
        gltf_metrics = parse_glb_gltf(glb_path)
        bpy_metrics = (
            blender_data["files"].get(entry["key"]) if blender_data is not None else None
        )

        # Prefer Blender 5.3 bpy bounding/rig metrics when present, cross-checked against glTF.
        tri_count = (
            bpy_metrics["triangle_count"]
            if bpy_metrics and "triangle_count" in bpy_metrics
            else gltf_metrics["triangle_count"]
        )
        bone_count = (
            bpy_metrics["bone_count"]
            if bpy_metrics and "bone_count" in bpy_metrics
            else gltf_metrics["bone_count_unique"]
        )
        height_m = (
            bpy_metrics["bounding_box_z_up"]["height_m"]
            if bpy_metrics and bpy_metrics.get("bounding_box_z_up")
            else (
                gltf_metrics["bounding_box_y_up"]["height_m"]
                if gltf_metrics.get("bounding_box_y_up")
                else None
            )
        )
        anim_clips = (
            bpy_metrics["animation_clips"]
            if bpy_metrics and "animation_clips" in bpy_metrics
            else gltf_metrics["animation_clips"]
        )

        category = entry["category"]
        category_counts[category] = category_counts.get(category, 0) + 1
        total_tris += tri_count
        total_bytes += gltf_metrics["file_bytes"]

        assets_report.append(
            {
                "key": entry["key"],
                "id": entry["id"],
                "category": category,
                "path": entry["rel_path"],
                "file_bytes": gltf_metrics["file_bytes"],
                "triangle_count": tri_count,
                "bone_count": bone_count,
                "animation_clip_count": len(anim_clips),
                "animation_clips": anim_clips,
                "material_count": gltf_metrics["material_count"],
                "materials": [m["name"] for m in gltf_metrics["materials"]],
                "texture_count": gltf_metrics["texture_count"],
                "image_count": gltf_metrics["image_count"],
                "images": gltf_metrics["images"],
                "bounding_box_height_m": height_m,
                "up_axis": gltf_metrics["up_axis"],
                "gltf_metrics": gltf_metrics,
                "blender_bpy_metrics": bpy_metrics,
            }
        )

    return {
        "schema_version": "1.0.0",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "audit_mode": "blender_5.3_bpy+gltf2" if blender_data else "gltf2_python_only",
        "blender_executable": str(blender_exe) if blender_exe else None,
        "blender_version": blender_data["blender_version"] if blender_data else None,
        "blender_error": blender_error,
        "location_check": location_check,
        "summary": {
            "total_glb_audited": len(assets_report),
            "category_counts": category_counts,
            "total_triangles": total_tris,
            "total_bytes": total_bytes,
            "roam_humans_count": category_counts.get("roam_human", 0),
            "roam_animals_count": category_counts.get("roam_animal", 0),
            "hero_cast_base_count": category_counts.get("hero_cast_base", 0),
            "hero_cast_ue5_count": category_counts.get("hero_cast_ue5_finger_rig", 0),
        },
        "assets": assets_report,
    }


def main(argv: list[str] | None = None) -> int:
    raw_argv = sys.argv[1:] if argv is None else argv
    if "--" in raw_argv and "--blender-worker" in raw_argv:
        raw_argv = raw_argv[raw_argv.index("--") + 1 :]

    parser = argparse.ArgumentParser(description="Read-only Kesarganj cast GLB audit.")
    parser.add_argument("--roam-models", type=Path, default=DEFAULT_ROAM_MODELS_DIR)
    parser.add_argument("--cast3d-dir", type=Path, default=DEFAULT_CAST3D_DIR)
    parser.add_argument("--ue5-cast-dir", type=Path, default=DEFAULT_UE5_CAST_DIR)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT_JSON)
    parser.add_argument("--blender-exe", type=str, default=None)
    parser.add_argument("--no-blender", action="store_true")
    parser.add_argument("--blender-worker", action="store_true")
    parser.add_argument("--manifest", type=Path, default=None)
    parser.add_argument("--worker-out", type=Path, default=None)
    args = parser.parse_args(raw_argv)

    if args.blender_worker:
        if not args.manifest or not args.worker_out:
            raise SystemExit("--blender-worker requires --manifest and --worker-out")
        _blender_worker_main(args.manifest, args.worker_out)
        return 0

    blender_exe = None if args.no_blender else resolve_blender_exe(args.blender_exe)
    report = build_audit_report(
        roam_models_dir=args.roam_models.resolve(),
        cast3d_dir=args.cast3d_dir.resolve(),
        ue5_cast_dir=args.ue5_cast_dir.resolve(),
        blender_exe=blender_exe,
        use_blender=not args.no_blender,
    )
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, indent=2), encoding="utf-8")

    summary = report["summary"]
    print(
        f"Audited {summary['total_glb_audited']} GLBs ({report['audit_mode']}): "
        f"{summary['roam_humans_count']} roam humans, {summary['roam_animals_count']} roam animals, "
        f"{summary['hero_cast_base_count']} hero base, {summary['hero_cast_ue5_count']} hero ue5. "
        f"Wrote {args.out}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
