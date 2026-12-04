"""Bake ambient occlusion (and an optional skin tone) into a cast GLB's COLOR_0, in place.

The GLB is otherwise kept byte-for-byte: no re-export, so rigs, clips, materials and textures are
untouched. Occlusion is ray-cast in the bind pose against the character's own triangles (Blender's
BVH), so armpits, collars, folds, under the chin and between the legs darken like a real render.

Skin: the source rigs share one pale peach skin. With a target sRGB hex, the dominant skin colour
cluster of the flat-colour primitive is moved to that tone, keeping each vertex's variation (lips,
cheeks, knuckles stay relatively darker or redder).

Run with Blender's Python:  python bake_cast_ao.py -- in.glb out.glb [rays] [strength] [skin_hex]
"""
import json, struct, sys, math
import numpy as np
import bpy  # noqa: F401  (loads mathutils in the bpy wheel)
from mathutils import Vector
from mathutils.bvhtree import BVHTree

A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
src, dst = A[0], A[1]
RAYS = int(A[2]) if len(A) > 2 else 64
STRENGTH = float(A[3]) if len(A) > 3 else 0.85
SKIN = A[4] if len(A) > 4 else None
MAXD = 0.30   # metres: local occlusion (cloth folds, limbs), not whole-body darkening

raw = open(src, 'rb').read()
jlen = struct.unpack('<I', raw[12:16])[0]
gj = json.loads(raw[20:20 + jlen])
bstart = 20 + jlen + 8
binchunk = bytearray(raw[bstart:bstart + struct.unpack('<I', raw[20 + jlen:24 + jlen])[0]])
CT = {5126: (np.float32, 4), 5123: (np.uint16, 2), 5121: (np.uint8, 1), 5125: (np.uint32, 4)}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

def view(ai):
    a = gj['accessors'][ai]; bv = gj['bufferViews'][a['bufferView']]
    dt, sz = CT[a['componentType']]; nc = NC[a['type']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = bv.get('byteStride', 0)
    assert stride in (0, sz * nc), 'interleaved accessors not supported'
    return a, off, dt, nc

def read(ai):
    a, off, dt, nc = view(ai)
    return np.frombuffer(bytes(binchunk[off:off + a['count'] * nc * np.dtype(dt).itemsize]), dt).reshape(a['count'], nc)

prims = [p for m in gj['meshes'] for p in m['primitives']]
P, I, base = [], [], 0
for p in prims:
    pos = read(p['attributes']['POSITION']).astype(np.float64)
    idx = read(p['indices']).ravel().astype(np.int64) if 'indices' in p else np.arange(len(pos))
    P.append(pos); I.append(idx.reshape(-1, 3) + base); base += len(pos)
P = np.concatenate(P); I = np.concatenate(I)
bvh = BVHTree.FromPolygons([Vector(v) for v in P], I.tolist(), epsilon=0.0)

# per-vertex normals from the GLB
N = np.concatenate([read(p['attributes']['NORMAL']).astype(np.float64) for p in prims])
N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
rng = np.random.default_rng(7)
# cosine-weighted hemisphere directions (Fibonacci, fixed) rotated per vertex
k = np.arange(RAYS) + 0.5
r = np.sqrt(k / RAYS); th = k * math.pi * (3 - math.sqrt(5))
H = np.stack([r * np.cos(th), r * np.sin(th), np.sqrt(1 - r * r)], 1)
ao = np.ones(len(P))
flipped = 0
for v in range(len(P)):
    n = N[v]
    # garments exported with inward normals: if the normal side is enclosed and the back side
    # escapes to open air, the surface faces the other way
    o0 = Vector(P[v])
    fwd = bvh.ray_cast(o0 + Vector(n) * 0.003, Vector(n), 0.5)[0]
    if fwd is not None and bvh.ray_cast(o0 - Vector(n) * 0.003, Vector(-n), 0.5)[0] is None:
        n = -n; flipped += 1
    t = np.cross(n, [0, 0, 1] if abs(n[2]) < 0.9 else [1, 0, 0]); t /= np.linalg.norm(t); b = np.cross(n, t)
    rot = rng.uniform(0, 2 * math.pi); c, s = math.cos(rot), math.sin(rot)
    t, b = t * c + b * s, b * c - t * s
    o = Vector(P[v] + n * 0.003)
    hit = 0.0
    for d in H:
        w = t * d[0] + b * d[1] + n * d[2]
        wv = Vector(w); loc, nrm, fi, dist = bvh.ray_cast(o, wv, MAXD)
        # only front-facing occluders count: rays that leave through a garment's inner shell, or
        # graze a coincident layer, hit back faces or zero distance and are not real occlusion
        if loc is not None and dist > 0.03 and nrm.dot(wv) < 0: hit += 1.0 - (dist / MAXD) ** 2
    ao[v] = 1.0 - hit / RAYS
# soften: blend with neighbours along triangle edges (one pass of averaging)
acc = ao.copy(); cnt = np.ones(len(P))
for a_, b_ in ((0, 1), (1, 2), (2, 0)):
    np.add.at(acc, I[:, a_], ao[I[:, b_]]); np.add.at(cnt, I[:, a_], 1)
ao = acc / cnt
mult = 1.0 - STRENGTH * (1.0 - ao)
mult = np.clip(mult, 0.18, 1.0)

def to_lin(c):
    c = np.asarray(c, np.float64); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
skin_ratio = None
if SKIN:
    flat = next((p for p in prims if 'COLOR_0' in p['attributes'] and 'material' in p and gj['materials'][p['material']]['name'].endswith('_flat')), None)
    if flat is not None:
        c = read(flat['attributes']['COLOR_0']).astype(np.float64)[:, :3]
        a_ = gj['accessors'][flat['attributes']['COLOR_0']]
        if a_['componentType'] == 5123: c /= 65535.0
        elif a_['componentType'] == 5121: c /= 255.0
        srgb = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 0), 1 / 2.4) - 0.055)
        mx, mn = srgb.max(1), srgb.min(1); sat = (mx - mn) / np.maximum(mx, 1e-6)
        hue = np.degrees(np.arctan2(np.sqrt(3) * (srgb[:, 1] - srgb[:, 2]), 2 * srgb[:, 0] - srgb[:, 1] - srgb[:, 2])) % 360
        cand = (sat > 0.14) & (sat < 0.5) & (hue > 8) & (hue < 42) & (mx > 0.5) & (mx < 0.95)
        q = np.round(srgb[cand] * 40) / 40
        keys, cnt = np.unique(q, axis=0, return_counts=True)
        ref = keys[np.argmax(cnt)]
        refl = to_lin(ref); tgt = to_lin([int(SKIN[i:i + 2], 16) / 255 for i in (0, 2, 4)])
        skin_ratio = (refl, tgt, ref)
        print('skin ref', '#%02x%02x%02x' % tuple(int(v * 255) for v in ref), '->', '#' + SKIN)

base = 0
for p in prims:
    n = gj['accessors'][p['attributes']['POSITION']]['count']
    m = mult[base:base + n]; base += n
    ci = p['attributes'].get('COLOR_0')
    if ci is None: continue
    a, off, dt, nc = view(ci)
    c = read(ci).astype(np.float64)
    if dt is np.uint16: c /= 65535.0
    elif dt is np.uint8: c /= 255.0
    if skin_ratio is not None and gj['materials'][p.get('material', 0)]['name'].endswith('_flat'):
        refl, tgt, ref = skin_ratio
        srgb = np.where(c[:, :3] <= 0.0031308, c[:, :3] * 12.92, 1.055 * np.power(np.maximum(c[:, :3], 0), 1 / 2.4) - 0.055)
        d = np.linalg.norm(srgb - ref, axis=1)
        w = np.clip(1.0 - (d - 0.06) / 0.10, 0.0, 1.0)[:, None]          # full within 0.06, fades to 0.16
        c[:, :3] = c[:, :3] * (1 - w) + (c[:, :3] * (tgt / np.maximum(refl, 1e-4))) * w
    c[:, :3] *= m[:, None]
    if dt is np.uint16: out = np.round(c * 65535).astype(np.uint16)
    elif dt is np.uint8: out = np.round(c * 255).astype(np.uint8)
    else: out = c.astype(np.float32)
    b = out.tobytes(); binchunk[off:off + len(b)] = b

out = bytearray(raw); out[bstart:bstart + len(binchunk)] = binchunk
gj.setdefault('extras', {})['kesarganjAO'] = {'rays': RAYS, 'strength': STRENGTH, 'maxDist': MAXD, 'skin': SKIN}
js = json.dumps(gj, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
rest = bytes(out[20 + jlen:])
total = 12 + 8 + len(js) + len(rest)
open(dst, 'wb').write(raw[:8] + struct.pack('<I', total) + struct.pack('<I', len(js)) + b'JSON' + js + rest)
print(dst, 'verts', len(P), 'flipped', flipped, 'ao mean', round(float(ao.mean()), 3), 'min', round(float(ao.min()), 3))
