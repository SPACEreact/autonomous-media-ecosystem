"""Render a small, offline material/lighting reference from the editable grove scene."""
from pathlib import Path
import bpy,sys
S=bpy.context.scene
d=Path(sys.argv[sys.argv.index('--')+1]).resolve();d.mkdir(parents=True,exist_ok=True)
S.render.resolution_x=432;S.render.resolution_y=576
S.cycles.samples=13;S.cycles.use_adaptive_sampling=True;S.cycles.adaptive_threshold=.11
S.cycles.max_bounces=3;S.cycles.diffuse_bounces=2;S.cycles.glossy_bounces=1
S.render.threads=12
for obj in bpy.data.objects:
    if obj.name.startswith('Distant mist volume'): obj.hide_render=True
S.frame_step=2
S.render.filepath=str(d/'f')
bpy.ops.render.render(animation=True)
