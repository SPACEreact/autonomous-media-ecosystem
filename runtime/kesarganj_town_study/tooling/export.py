"""Blender: export geometry-only town baseline, excluding mist, cameras and lights."""
import bpy
from pathlib import Path
import sys

args=sys.argv[sys.argv.index("--")+1:]
if len(args)!=1:
    raise SystemExit("Pass one output path after --")
out=Path(args[0]).resolve()
out.parent.mkdir(parents=True,exist_ok=True)
for obj in list(bpy.context.scene.objects):
    if obj.type != 'MESH' or obj.name.startswith('River mist'):
        bpy.data.objects.remove(obj,do_unlink=True)
bpy.ops.export_scene.gltf(filepath=str(out),export_format="GLB",export_animations=False,export_materials='EXPORT')
