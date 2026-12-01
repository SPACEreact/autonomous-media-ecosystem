"""Export Kesarganj Blender scene into modular Unreal Engine 5 (FBX + GLB) packs & UE5 Editor import script."""
from __future__ import annotations

import json
import sys
from pathlib import Path
import bpy

argv = sys.argv[sys.argv.index("--") + 1 :]
if not argv:
    raise SystemExit("Usage: blender -b monsoon-air.blend --python export_ue5.py -- OUT_DIR")
out_dir = Path(argv[0]).resolve()
out_dir.mkdir(parents=True, exist_ok=True)

TERRAIN_EXACT = {
    "ground", "bank", "road", "gravel", "Storybook curved ghat, physical tread mesh",
    "Stone switchback to the other bank temple", "Chamfered temple embankment",
    "Broken rocks along the far bank grade", "Town turnoff ramp", "Aarav ghat approach",
    "Ghat shore path", "Station bridge walkway", "Station walkway masonry",
    "East bank jungle path", "Turnoff boulders",
}
TERRAIN_PREFIXES = ("Misted depth ridge", "Distant walkable terrain study ridge", "Distant ridge pigment")

HOUSES_EXACT = {
    "stone", "shadow", "indigo", "turquoise", "plaster_peel", "dark", "vermilion",
    "ochre", "lamp", "warm windows", "terracotta_roof", "cream", "terracotta",
    "teal", "moss_roof", "ivory", "slate_roof", "brick", "pink", "roof", "red",
    "Shadow at shrine threshold", "Quiet amber doorway", "Ribbed sandstone shikhara",
    "Temple finial",
}
HOUSES_PREFIXES = ("Shrine ",)

VEG_EXACT = {
    "water", "pond", "wood", "hero bark", "grass", "reed", "Turnoff verge grass",
    "Turnoff wildflowers", "Turnoff wall vines",
}
VEG_PREFIXES = ("leaf", "peepal", "flower", "fleck", "ripple", "Ferns ", "Overhanging leaves")


def is_exportable(obj) -> bool:
    if obj.type != "MESH" or obj.hide_render or not obj.visible_camera:
        return False
    if obj.name in ("rhea_body", "Icosphere") or len(obj.data.polygons) == 0:
        return False
    for mat in obj.data.materials:
        if mat and mat.use_nodes and mat.node_tree:
            if any(n.type == "OUTPUT_MATERIAL" and n.inputs["Volume"].is_linked for n in mat.node_tree.nodes):
                return False
    return True


def classify(name: str) -> str:
    if name in TERRAIN_EXACT or name.startswith(TERRAIN_PREFIXES):
        return "Kesarganj_Terrain_Roads"
    if name in HOUSES_EXACT or name.startswith(HOUSES_PREFIXES):
        return "Kesarganj_Custom_Houses"
    if name in VEG_EXACT or name.startswith(VEG_PREFIXES):
        return "Kesarganj_Vegetation_Water"
    return "Kesarganj_Custom_Houses"


def export_selection(objs: list, stem: str) -> dict:
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    if objs:
        bpy.context.view_layer.objects.active = objs[0]

    glb_path = out_dir / f"{stem}.glb"
    fbx_path = out_dir / f"{stem}.fbx"

    bpy.ops.export_scene.gltf(
        filepath=str(glb_path),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
    )
    bpy.ops.export_scene.fbx(
        filepath=str(fbx_path),
        use_selection=True,
        apply_scale_options="FBX_SCALE_ALL",
        axis_forward="-Y",
        axis_up="Z",
        mesh_smooth_type="FACE",
        bake_space_transform=False,
        path_mode="COPY",
        embed_textures=True,
    )

    tris = sum(sum(max(0, len(p.vertices) - 2) for p in o.data.polygons) for o in objs)
    return {
        "pack": stem,
        "objects": len(objs),
        "triangles": tris,
        "glb": glb_path.name,
        "glb_bytes": glb_path.stat().st_size,
        "fbx": fbx_path.name,
        "fbx_bytes": fbx_path.stat().st_size,
    }


UE5_EDITOR_SCRIPT = '''"""Run inside Unreal Engine 5 Editor (Tools -> Execute Python Script) to assemble Kesarganj."""
import os
import unreal

HERE = os.path.dirname(os.path.abspath(__file__))
DEST_MESHES = "/Game/Kesarganj/Meshes"
PACKS = [
    ("Kesarganj_Terrain_Roads.fbx", True),
    ("Kesarganj_Custom_Houses.fbx", True),
    ("Kesarganj_Vegetation_Water.fbx", False),
]

asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
editor_asset = unreal.EditorAssetLibrary
editor_level = unreal.EditorLevelLibrary
static_mesh_sub = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)

tasks = []
for filename, _nanite in PACKS:
    fbx_path = os.path.join(HERE, filename)
    if not os.path.isfile(fbx_path):
        continue
    task = unreal.AssetImportTask()
    task.filename = fbx_path
    task.destination_path = DEST_MESHES
    task.automated = True
    task.save = True
    task.replace_existing = True
    opts = unreal.FbxImportUI()
    opts.import_mesh = True
    opts.import_as_skeletal = False
    opts.import_materials = True
    opts.import_textures = True
    opts.static_mesh_import_data.combine_meshes = False
    opts.static_mesh_import_data.import_uniform_scale = 1.0
    task.options = opts
    tasks.append(task)

if tasks:
    asset_tools.import_asset_tasks(tasks)

# Spawn imported meshes into the active UE5 level & enable Nanite on terrain/architecture
nanite_prefixes = ("Kesarganj_Terrain", "ground", "road", "stone", "turquoise", "terracotta", "cream", "ochre")
for asset_path in editor_asset.list_assets(DEST_MESHES, recursive=True):
    obj = editor_asset.load_asset(asset_path)
    if isinstance(obj, unreal.StaticMesh):
        name = obj.get_name()
        if any(name.startswith(p) for p in nanite_prefixes) and static_mesh_sub:
            settings = obj.get_editor_property("nanite_settings")
            settings.enabled = True
            obj.set_editor_property("nanite_settings", settings)
            editor_asset.save_loaded_asset(obj)
        editor_level.spawn_actor_from_object(obj, unreal.Vector(0.0, 0.0, 0.0), unreal.Rotator(0.0, 0.0, 0.0))

# Configure Lumen Golden Sun, SkyLight, Aerial Fog, and Monsoon Watercolor Bloom PostProcess
sun = editor_level.spawn_actor_from_class(unreal.DirectionalLight, unreal.Vector(0, 0, 5000))
sun.set_actor_label("Kesarganj_GoldenSun")
sun.set_actor_rotation(unreal.Rotator(-42.0, -52.0, 0.0), False)
sun_comp = sun.light_component
sun_comp.set_intensity(8.5)
sun_comp.set_light_color(unreal.LinearColor(1.0, 0.88, 0.67, 1.0))

sky = editor_level.spawn_actor_from_class(unreal.SkyLight, unreal.Vector(0, 0, 4000))
sky.set_actor_label("Kesarganj_CeruleanSkyLight")
sky.light_component.set_intensity(1.35)
sky.light_component.set_light_color(unreal.LinearColor(0.52, 0.76, 1.0, 1.0))

fog = editor_level.spawn_actor_from_class(unreal.ExponentialHeightFog, unreal.Vector(0, 0, 600))
fog.set_actor_label("Kesarganj_DreamFog")
fog_comp = fog.component
fog_comp.set_fog_density(0.008)
fog_comp.set_fog_inscattering_color(unreal.LinearColor(0.62, 0.76, 0.90, 1.0))

pp = editor_level.spawn_actor_from_class(unreal.PostProcessVolume, unreal.Vector(0, 0, 0))
pp.set_actor_label("Kesarganj_WatercolorBloom")
pp.unbound = True
pp.settings.override_bloom_intensity = True
pp.settings.bloom_intensity = 0.85
pp.settings.override_bloom_threshold = True
pp.settings.bloom_threshold = 0.65
pp.settings.override_color_saturation = True
pp.settings.color_saturation = unreal.Vector4(1.16, 1.16, 1.16, 1.0)
print("Kesarganj UE5 scene assembled with Nanite, Lumen Sun, Dream Fog, and Bloom!")
'''

all_meshes = [o for o in bpy.context.scene.objects if is_exportable(o)]
packs = {
    "Kesarganj_Terrain_Roads": [],
    "Kesarganj_Custom_Houses": [],
    "Kesarganj_Vegetation_Water": [],
}
for obj in all_meshes:
    packs[classify(obj.name)].append(obj)

summary = []
for stem, objs in packs.items():
    if objs:
        summary.append(export_selection(objs, stem))
if all_meshes:
    summary.append(export_selection(all_meshes, "Kesarganj_Full_Scene"))

manifest = {"packs": summary, "total_objects": len(all_meshes)}
(out_dir / "ue5_manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
(out_dir / "import_kesarganj_ue5.py").write_text(UE5_EDITOR_SCRIPT, encoding="utf-8")
print("UE5 EXPORT COMPLETE:", json.dumps(manifest))
