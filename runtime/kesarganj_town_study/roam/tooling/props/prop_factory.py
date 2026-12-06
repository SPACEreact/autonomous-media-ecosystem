#!/usr/bin/env python3
"""Prop factory: a line of text -> a game-ready GLB for Kesarganj.

Stages (each can run alone; files in --work carry state between them):
  image  FLUX.1-schnell (Apache-2.0) paints one isolated, front-3/4 view of the prop   [GPU]
  mesh   TRELLIS.2-4B (MIT, microsoft/TRELLIS.2) lifts the image to a textured GLB      [GPU]
  clean  headless Blender (bpy 5.3): join, decimate to --tris, scale to --height metres,
         origin at the bottom centre, forward +X / up +Z (glTF Y-up), WebP textures <= --tex
  -> <out>/<name>.glb and an entry in <out>/manifest.json the game's prop loader reads.

    # Colab (A100/L4), once:
    git clone --recursive https://github.com/microsoft/TRELLIS.2 && cd TRELLIS.2 && . ./setup.sh --basic --flash-attn --nvdiffrast --cumesh --o-voxel --flexgemm
    pip install -U diffusers transformers accelerate sentencepiece bpy==5.3.0
    python prop_factory.py --name khaat --prompt "a rope-woven charpai cot, wooden legs" --height 0.55 --stages image,mesh,clean
    # local, from any GLB (e.g. a model you made by hand):
    python prop_factory.py --name khaat --glb khaat_raw.glb --height 0.55 --stages clean

Any stage that cannot run (no GPU, model not installed, empty result) stops with the reason.
"""
import argparse, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
STYLE = ('single object, centred, three-quarter front view, full object visible, plain light grey studio background, '
         'soft even light, no shadow on the background, handmade rural north Indian village object, worn natural materials')


def stage_image(a, work):
    import torch
    from diffusers import FluxPipeline
    if not torch.cuda.is_available(): raise SystemExit('prop_factory image: needs a CUDA GPU')
    pipe = FluxPipeline.from_pretrained('black-forest-labs/FLUX.1-schnell', torch_dtype=torch.bfloat16)
    pipe.enable_model_cpu_offload()
    img = pipe(f'{a.prompt}. {STYLE}', guidance_scale=0.0, num_inference_steps=4, max_sequence_length=256,
               height=1024, width=1024, generator=torch.Generator('cpu').manual_seed(a.seed)).images[0]
    p = os.path.join(work, a.name + '.png'); img.save(p); print('image', p); return p


def stage_mesh(a, work, image):
    os.environ.setdefault('PYTORCH_CUDA_ALLOC_CONF', 'expandable_segments:True')
    import torch
    from PIL import Image
    try:
        from trellis2.pipelines import Trellis2ImageTo3DPipeline
        import o_voxel
    except ImportError as e:
        raise SystemExit(f'prop_factory mesh: TRELLIS.2 is not installed ({e}); see the setup line in this file')
    if not torch.cuda.is_available(): raise SystemExit('prop_factory mesh: needs a CUDA GPU')
    pipe = Trellis2ImageTo3DPipeline.from_pretrained('microsoft/TRELLIS.2-4B'); pipe.cuda()
    mesh = pipe.run(Image.open(image))[0]
    mesh.simplify(16777216)
    glb = o_voxel.postprocess.to_glb(vertices=mesh.vertices, faces=mesh.faces, attr_volume=mesh.attrs, coords=mesh.coords,
                                     attr_layout=mesh.layout, voxel_size=mesh.voxel_size,
                                     aabb=[[-0.5, -0.5, -0.5], [0.5, 0.5, 0.5]], decimation_target=max(a.tris * 4, 200000),
                                     texture_size=2048, remesh=True, remesh_band=1, remesh_project=0, verbose=False)
    p = os.path.join(work, a.name + '_raw.glb'); glb.export(p, extension_webp=True); print('mesh', p); return p


CLEAN = r'''
import bpy, bmesh, sys, json, math
from mathutils import Vector
src, dst, tris, height, tex, yaw, front = sys.argv[sys.argv.index('--') + 1:]
tris, height, tex, yaw = int(tris), float(height), int(tex), float(yaw)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ms = [o for o in bpy.context.scene.objects if o.type == 'MESH']
if not ms: raise SystemExit('clean: no mesh in ' + src)
for o in bpy.context.scene.objects: o.select_set(o.type == 'MESH')
bpy.context.view_layer.objects.active = ms[0]
if len(ms) > 1: bpy.ops.object.join()
o = bpy.context.view_layer.objects.active
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for e in [x for x in bpy.context.scene.objects if x.type != 'MESH']: bpy.data.objects.remove(e)
# glTF import is already Z-up in Blender; generators face -Y (front) -> turn to +X like the town's props
turn = {'-y': math.pi / 2, '+y': -math.pi / 2, '+x': 0.0, '-x': math.pi}[front] + math.radians(yaw)
o.rotation_euler = (0, 0, turn); bpy.ops.object.transform_apply(rotation=True)
n0 = sum(len(p.vertices) - 2 for p in o.data.polygons)
if n0 > tris:
    m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = tris / n0
    bpy.ops.object.modifier_apply(modifier=m.name)
bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
lo = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb)))
hi = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
s = height / max(1e-6, hi.z - lo.z)
o.location = (-(lo.x + hi.x) / 2 * s, -(lo.y + hi.y) / 2 * s, -lo.z * s); o.scale = (s, s, s)
bpy.ops.object.transform_apply(location=True, scale=True)
for img in bpy.data.images:
    if img.size[0] > tex: img.scale(tex, max(1, int(img.size[1] * tex / img.size[0])))
o.name = o.data.name = __import__('os').path.splitext(__import__('os').path.basename(dst))[0]
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_yup=True, export_image_format='WEBP', export_apply=True)
size = (hi - lo) * s
n1 = sum(len(p.vertices) - 2 for p in o.data.polygons)
print('CLEAN ' + json.dumps({'tris': n1, 'size_m': [round(size.x, 3), round(size.y, 3), round(size.z, 3)]}))
'''


def stage_clean(a, raw):
    out = os.path.join(a.out, a.name + '.glb')
    os.makedirs(a.out, exist_ok=True)
    script = os.path.join(a.work, '_clean.py'); open(script, 'w').write(CLEAN)
    r = subprocess.run([sys.executable, script, '--', os.path.abspath(raw), os.path.abspath(out), str(a.tris), str(a.height),
                        str(a.tex), str(a.yaw), a.front], capture_output=True, text=True)
    line = [l for l in r.stdout.splitlines() if l.startswith('CLEAN ')]
    if r.returncode != 0 or not line:
        raise SystemExit('prop_factory clean failed:\n' + (r.stderr or r.stdout)[-2000:])
    info = json.loads(line[-1][6:])
    man_p = os.path.join(a.out, 'manifest.json')
    man = json.load(open(man_p)) if os.path.exists(man_p) else {'props': {}}
    man['props'][a.name] = {'file': a.name + '.glb', 'height_m': a.height, **info,
                            'source': 'prompt: ' + a.prompt if a.prompt else 'glb: ' + os.path.basename(raw),
                            'pipeline': a.stages}
    json.dump(man, open(man_p, 'w'), indent=1, ensure_ascii=False)
    print(f'{out}: {info["tris"]} tris, {info["size_m"]} m')
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--name', required=True)
    ap.add_argument('--prompt', default='')
    ap.add_argument('--glb', default=None, help='start from this GLB (skips image/mesh)')
    ap.add_argument('--image', default=None, help='start from this image (skips image)')
    ap.add_argument('--stages', default='image,mesh,clean')
    ap.add_argument('--height', type=float, required=True, help='real height in metres')
    ap.add_argument('--tris', type=int, default=12000)
    ap.add_argument('--tex', type=int, default=1024)
    ap.add_argument('--front', default='-y', choices=['-y', '+y', '+x', '-x'], help='which way the source model faces')
    ap.add_argument('--yaw', type=float, default=0.0, help='extra turn in degrees')
    ap.add_argument('--seed', type=int, default=3)
    ap.add_argument('--work', default=os.path.join(HERE, 'build'))
    ap.add_argument('--out', default=os.path.join(HERE, 'models'))
    a = ap.parse_args()
    os.makedirs(a.work, exist_ok=True)
    st = a.stages.split(',')
    image, raw = a.image, a.glb
    if 'image' in st and not image and not raw:
        if not a.prompt: raise SystemExit('prop_factory: --prompt is needed for the image stage')
        image = stage_image(a, a.work)
    if 'mesh' in st and not raw:
        if not image: raise SystemExit('prop_factory: no image for the mesh stage')
        raw = stage_mesh(a, a.work, image)
    if 'clean' in st:
        if not raw: raise SystemExit('prop_factory: no GLB for the clean stage')
        stage_clean(a, raw)


if __name__ == '__main__':
    main()
