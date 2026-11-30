"""Bake a GTA 6 / KANA-style 8x8 Hemi-Octahedral Impostor Atlas + 8-strip DP cutout
from the Poly Haven CC0 95 MB 3D tree (`tree_small_02_1k.gltf`) using Blender 5.3.

Outputs under `out/world/impostors/` (written after stitching via Pillow):
  - tree_small_02_albedo.webp  (2048x2048 RGBA, overcast albedo + height AO)
  - tree_small_02_normal.webp  (2048x2048 RGBA, Three.js object-space normal)
  - tree_small_02_impostor.json (grid metadata + 8-strip DP cutout quads)
"""
import json
import math
import os
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[3]
GLTF_PATH = ROOT / "out" / "assets" / "polyhaven" / "models" / "tree_small_02" / "tree_small_02_1k.gltf"
TMP_DIR = ROOT / "out" / "world" / "impostors" / "_cells_tmp"

GRID = 8
CELL_PX = 256


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_eevee(scene):
    engines = {e.identifier for e in scene.render.bl_rna.properties["engine"].enum_items}
    if "BLENDER_EEVEE_NEXT" in engines:
        scene.render.engine = "BLENDER_EEVEE_NEXT"
    elif "BLENDER_EEVEE" in engines:
        scene.render.engine = "BLENDER_EEVEE"
    else:
        raise RuntimeError(f"Unsupported EEVEE engine list: {sorted(engines)}")

    if hasattr(scene, "eevee"):
        for attr in ("taa_render_samples", "samples"):
            if hasattr(scene.eevee, attr):
                setattr(scene.eevee, attr, 1)
        for attr in ("use_gtao", "use_bloom", "use_ssr", "use_raytracing", "use_shadows"):
            if hasattr(scene.eevee, attr):
                setattr(scene.eevee, attr, False)

    scene.render.resolution_x = CELL_PX
    scene.render.resolution_y = CELL_PX
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0


def hemi_oct_dir_three(ix: int, iy: int) -> Vector:
    """Map cell (ix, iy) on [0..GRID-1]^2 to Three.js Y-up unit direction."""
    u = ix / float(GRID - 1)
    v = iy / float(GRID - 1)
    ox = u * 2.0 - 1.0
    oz = v * 2.0 - 1.0
    px = (ox + oz) * 0.5
    pz = (ox - oz) * 0.5
    py = max(1.0 - abs(px) - abs(pz), 0.0)
    d = Vector((px, py, pz))
    d.normalize()
    return d


def three_to_blender(v: Vector) -> Vector:
    # Three.js (X right, Y up, Z front) -> Blender (X right, Y back, Z up)
    return Vector((v.x, -v.z, v.y))


def setup_albedo_materials(objs, min_z: float, max_z: float):
    """Convert each mesh material to flat emission carrying unlit albedo + subtle height AO."""
    height_span = max(max_z - min_z, 1e-4)
    for obj in objs:
        for slot in obj.material_slots:
            mat = slot.material
            if not mat:
                continue
            mat.use_nodes = True
            nt = mat.node_tree
            nodes = nt.nodes
            links = nt.links

            out = next((n for n in nodes if n.type == "OUTPUT_MATERIAL" and n.is_active_output), None)
            if not out:
                out = next((n for n in nodes if n.type == "OUTPUT_MATERIAL"), None)
            bsdf = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)

            base_socket = None
            base_default = (0.32, 0.45, 0.22, 1.0)
            alpha_socket = None
            if bsdf:
                bc = bsdf.inputs.get("Base Color")
                if bc:
                    base_default = tuple(bc.default_value)
                    if bc.is_linked:
                        base_socket = bc.links[0].from_socket
                al = bsdf.inputs.get("Alpha")
                if al and al.is_linked:
                    alpha_socket = al.links[0].from_socket

            # Check if material is bark/trunk vs foliage to gently lift dark crevices cleanly
            is_leaf = "leaf" in mat.name.lower() or "leaves" in mat.name.lower()

            # Build height-based canopy AO factor: 0.66 base -> 1.04 crown
            geom = nodes.new("ShaderNodeNewGeometry")
            sep = nodes.new("ShaderNodeSeparateXYZ")
            links.new(geom.outputs["Position"], sep.inputs["Vector"])

            ao_map = nodes.new("ShaderNodeMapRange")
            ao_map.clamp = True
            ao_map.inputs["From Min"].default_value = min_z
            ao_map.inputs["From Max"].default_value = min_z + height_span
            ao_map.inputs["To Min"].default_value = 0.72 if is_leaf else 0.78
            ao_map.inputs["To Max"].default_value = 1.02
            links.new(sep.outputs["Z"], ao_map.inputs["Value"])

            mix_ao = nodes.new("ShaderNodeVectorMath")
            mix_ao.operation = "SCALE"
            if base_socket is not None:
                links.new(base_socket, mix_ao.inputs[0])
            else:
                mix_ao.inputs[0].default_value = base_default[:3]
            links.new(ao_map.outputs["Result"], mix_ao.inputs["Scale"])

            emit = nodes.new("ShaderNodeEmission")
            emit.inputs["Strength"].default_value = 1.0
            links.new(mix_ao.outputs["Vector"], emit.inputs["Color"])

            # Clear existing surface links on active output
            for l in list(out.inputs["Surface"].links):
                links.remove(l)

            if alpha_socket is not None:
                transp = nodes.new("ShaderNodeBsdfTransparent")
                mix_s = nodes.new("ShaderNodeMixShader")
                links.new(alpha_socket, mix_s.inputs["Fac"])
                links.new(transp.outputs["BSDF"], mix_s.inputs[1])
                links.new(emit.outputs["Emission"], mix_s.inputs[2])
                links.new(mix_s.outputs["Shader"], out.inputs["Surface"])
            else:
                links.new(emit.outputs["Emission"], out.inputs["Surface"])


def make_normal_material(canopy_center_bl: Vector, is_leaf: bool):
    """Object-space blended normal encoded to Three.js Y-up RGB=(Nx, Ny, Nz)*0.5+0.5."""
    mat = bpy.data.materials.new(name="ImpostorNormalMat_" + ("Leaf" if is_leaf else "Bark"))
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    emit = nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 1.0

    geom = nodes.new("ShaderNodeNewGeometry")

    # Radial vector from canopy center: (Position - center)
    sub = nodes.new("ShaderNodeVectorMath")
    sub.operation = "SUBTRACT"
    links.new(geom.outputs["Position"], sub.inputs[0])
    sub.inputs[1].default_value = (canopy_center_bl.x, canopy_center_bl.y, canopy_center_bl.z)

    rad_norm = nodes.new("ShaderNodeVectorMath")
    rad_norm.operation = "NORMALIZE"
    links.new(sub.outputs["Vector"], rad_norm.inputs[0])

    # Convert both radial normal and surface normal from Blender (X, Y, Z) -> Three.js (X, Z, -Y)
    def bl_to_three_node(vec_socket):
        sep = nodes.new("ShaderNodeSeparateXYZ")
        links.new(vec_socket, sep.inputs["Vector"])
        inv_y = nodes.new("ShaderNodeMath")
        inv_y.operation = "MULTIPLY"
        inv_y.inputs[1].default_value = -1.0
        links.new(sep.outputs["Y"], inv_y.inputs[0])
        comb = nodes.new("ShaderNodeCombineXYZ")
        links.new(sep.outputs["X"], comb.inputs["X"])
        links.new(sep.outputs["Z"], comb.inputs["Y"])
        links.new(inv_y.outputs["Value"], comb.inputs["Z"])
        return comb.outputs["Vector"]

    rad_t = bl_to_three_node(rad_norm.outputs["Vector"])
    surf_t = bl_to_three_node(geom.outputs["Normal"])

    # Blend mostly radial sphere normal on foliage so leaf cards light as a unified volumetric crown
    mix_n = nodes.new("ShaderNodeMix")
    mix_n.data_type = "VECTOR"
    mix_n.inputs["Factor"].default_value = 0.28 if is_leaf else 0.72  # 0=radial, 1=surface
    links.new(rad_t, mix_n.inputs["A"])
    links.new(surf_t, mix_n.inputs["B"])

    n_unit = nodes.new("ShaderNodeVectorMath")
    n_unit.operation = "NORMALIZE"
    links.new(mix_n.outputs["Result"], n_unit.inputs[0])

    scale_n = nodes.new("ShaderNodeVectorMath")
    scale_n.operation = "SCALE"
    scale_n.inputs["Scale"].default_value = 0.5
    links.new(n_unit.outputs["Vector"], scale_n.inputs[0])

    add_n = nodes.new("ShaderNodeVectorMath")
    add_n.operation = "ADD"
    add_n.inputs[1].default_value = (0.5, 0.5, 0.5)
    links.new(scale_n.outputs["Vector"], add_n.inputs[0])

    links.new(add_n.outputs["Vector"], emit.inputs["Color"])
    links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return mat


def main():
    if not GLTF_PATH.exists():
        raise FileNotFoundError(f"Missing tree model: {GLTF_PATH}")

    TMP_DIR.mkdir(parents=True, exist_ok=True)
    clear_scene()
    scene = bpy.context.scene
    set_eevee(scene)

    # Set linear world background with zero ambient so film_transparent stays pure
    world = bpy.data.worlds.new("ImpostorWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0, 0, 0, 1)
        bg.inputs[1].default_value = 0.0

    print(f"Importing {GLTF_PATH} ...", flush=True)
    bpy.ops.import_scene.gltf(filepath=str(GLTF_PATH))

    meshes = [o for o in scene.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError("No mesh objects found after importing tree glTF")

    # Compute exact world-space vertex bounds & recenter horizontally to (0, 0) with base at Z=0
    bpy.context.view_layer.update()
    pts = []
    for o in meshes:
        mw = o.matrix_world
        for v in o.data.vertices:
            pts.append(mw @ v.co)

    min_v = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    max_v = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    cx = 0.5 * (min_v.x + max_v.x)
    cy = 0.5 * (min_v.y + max_v.y)
    cz = 0.5 * (min_v.z + max_v.z)

    # Shift top-level imported objects so bbox center sits at Blender (0, 0, 0)
    roots = [o for o in scene.objects if o.parent is None]
    for r in roots:
        r.location.x -= cx
        r.location.y -= cy
        r.location.z -= cz
    bpy.context.view_layer.update()

    # Recompute exact bounding sphere radius around centered origin (0, 0, 0)
    max_r2 = 0.0
    for o in meshes:
        mw = o.matrix_world
        for v in o.data.vertices:
            p = mw @ v.co
            d2 = p.length_squared
            if d2 > max_r2:
                max_r2 = d2
    radius = math.sqrt(max_r2)
    ortho_scale = 2.0 * radius * 1.05
    tree_height = max_v.z - min_v.z
    min_z_centered = min_v.z - cz
    max_z_centered = max_v.z - cz
    # Canopy center slightly above mid-height for outward leaf normals
    canopy_center_bl = Vector((0.0, 0.0, max_z_centered * 0.28))

    print(
        f"Tree bounds: height={tree_height:.3f}m radius={radius:.3f}m ortho={ortho_scale:.3f}m",
        flush=True,
    )

    # Orthographic camera
    cam_data = bpy.data.cameras.new("ImpostorCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ortho_scale
    cam_data.clip_start = 0.05
    cam_data.clip_end = radius * 8.0
    cam_obj = bpy.data.objects.new("ImpostorCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    def aim_cam(dir_t: Vector):
        fwd_bl = three_to_blender(dir_t).normalized()
        up_t_ref = Vector((0.0, 0.0, -1.0)) if dir_t.y > 0.995 else Vector((0.0, 1.0, 0.0))
        right_t = up_t_ref.cross(dir_t).normalized()
        up_t = dir_t.cross(right_t).normalized()

        right_bl = three_to_blender(right_t).normalized()
        up_bl = three_to_blender(up_t).normalized()

        m = Matrix((
            (right_bl.x, up_bl.x, fwd_bl.x, fwd_bl.x * radius * 3.0),
            (right_bl.y, up_bl.y, fwd_bl.y, fwd_bl.y * radius * 3.0),
            (right_bl.z, up_bl.z, fwd_bl.z, fwd_bl.z * radius * 3.0),
            (0.0, 0.0, 0.0, 1.0),
        ))
        cam_obj.matrix_world = m

    # Pass 1: Albedo
    setup_albedo_materials(meshes, min_z_centered, max_z_centered)
    print("Rendering 64 albedo views...", flush=True)
    for iy in range(GRID):
        for ix in range(GRID):
            idx = iy * GRID + ix
            aim_cam(hemi_oct_dir_three(ix, iy))
            scene.render.filepath = str(TMP_DIR / f"alb_{idx:02d}.png")
            bpy.ops.render.render(write_still=True)

    # Pass 2: Object-Space Normals (keep Raw / Non-Color view transform for linear normal values)
    norm_leaf = make_normal_material(canopy_center_bl, is_leaf=True)
    norm_bark = make_normal_material(canopy_center_bl, is_leaf=False)
    for o in meshes:
        for slot in o.material_slots:
            nm = (slot.material.name if slot.material else "").lower()
            slot.material = norm_leaf if ("leaf" in nm or "leaves" in nm) else norm_bark

    print("Rendering 64 normal views...", flush=True)
    for iy in range(GRID):
        for ix in range(GRID):
            idx = iy * GRID + ix
            aim_cam(hemi_oct_dir_three(ix, iy))
            scene.render.filepath = str(TMP_DIR / f"nrm_{idx:02d}.png")
            bpy.ops.render.render(write_still=True)

    meta = {
        "model": "tree_small_02_1k",
        "grid": GRID,
        "cellPx": CELL_PX,
        "atlasPx": GRID * CELL_PX,
        "orthoScale": ortho_scale,
        "radius": radius,
        "height": tree_height,
        "baseOffsetNormalized": (0.0 - min_z_centered) / ortho_scale,
    }
    (TMP_DIR / "raw_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print("BLENDER_BAKE_DONE", flush=True)


if __name__ == "__main__":
    main()
