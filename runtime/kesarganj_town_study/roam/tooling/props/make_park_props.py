#!/usr/bin/env python3
"""Original procedural set pieces for the film "Under the Tree" (films/under-the-tree.json).

    python3 make_park_props.py <out_dir>          # writes <out_dir>/*.glb

Pure Python (numpy + Pillow), no Blender. Every prop is built here from boxes, cylinders and
low-poly spheres; the three paper images (the father's drawing, the framed bird sketch and the
bench painting) are drawn here too. glTF is Y-up; the film loader turns Y into the town's Z.
A prop's front faces glTF +X, which is the town's +X at yaw 0 (the way an actor faces at yaw 0).

  gulmohar.glb        flowering gulmohar: wide umbrella crown of flame-red blossom and fine green
                      leaves, petals fallen round the trunk
  park_bench.glb      wooden slat bench on iron legs (seat 0.45 m), seat along Z
  paper_bag.glb       brown paper bag of crumbs
  toffee.glb          twist-wrapped toffee
  gift_paper.glb      brown-paper parcel tied with string
  red_notebook.glb    red cloth notebook
  drawing.glb         the father's drawing on a sheet of paper
  therapy_room.glb    an open-front room set: window wall, shelf with the red notebook, framed bird
                      sketch, painting of the bench, two chairs and a side table
"""
import io, json, math, os, struct, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

RNG = np.random.default_rng(7)


# ---------------------------------------------------------------- geometry builders
class Mesh:
    def __init__(self):
        self.parts = {}                       # material name -> [pos list, nrm list, uv list]

    def add(self, mat, P, N, UV=None):
        b = self.parts.setdefault(mat, [[], [], []])
        b[0].append(np.asarray(P, np.float32)); b[1].append(np.asarray(N, np.float32))
        b[2].append(np.asarray(UV if UV is not None else np.zeros((len(P), 2)), np.float32))

    def tris(self, mat, tri_pts, uvs=None):
        """flat-shaded triangles: tri_pts (n,3,3)"""
        T = np.asarray(tri_pts, np.float32)
        n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
        self.add(mat, T.reshape(-1, 3), np.repeat(n, 3, axis=0), None if uvs is None else np.asarray(uvs, np.float32).reshape(-1, 2))


def xform(pts, R=None, t=(0, 0, 0)):
    p = np.asarray(pts, np.float32)
    if R is not None: p = p @ np.asarray(R, np.float32).T
    return p + np.asarray(t, np.float32)


def rot(axis, a):
    c, s = math.cos(a), math.sin(a)
    if axis == 'x': return [[1, 0, 0], [0, c, -s], [0, s, c]]
    if axis == 'y': return [[c, 0, s], [0, 1, 0], [-s, 0, c]]
    return [[c, -s, 0], [s, c, 0], [0, 0, 1]]


def box(m, mat, c, size, R=None, uv_face=None):
    """axis box centred at c with size (sx,sy,sz), optional rotation R about its centre.
    uv_face: index of face that gets full 0..1 UVs (0:+x 1:-x 2:+y 3:-y 4:+z 5:-z)."""
    sx, sy, sz = [s / 2 for s in size]
    faces = [
        ([sx, -sy, -sz], [sx, sy, -sz], [sx, sy, sz], [sx, -sy, sz]),
        ([-sx, -sy, sz], [-sx, sy, sz], [-sx, sy, -sz], [-sx, -sy, -sz]),
        ([-sx, sy, -sz], [-sx, sy, sz], [sx, sy, sz], [sx, sy, -sz]),
        ([-sx, -sy, sz], [-sx, -sy, -sz], [sx, -sy, -sz], [sx, -sy, sz]),
        ([-sx, -sy, sz], [sx, -sy, sz], [sx, sy, sz], [-sx, sy, sz]),
        ([sx, -sy, -sz], [-sx, -sy, -sz], [-sx, sy, -sz], [sx, sy, -sz]),
    ]
    for i, f in enumerate(faces):
        q = xform(f, R, c)
        uv = [[0, 1], [1, 1], [1, 0], [0, 0]]
        name = mat if not (uv_face is not None and i == uv_face and isinstance(mat, tuple)) else mat[1]
        base = mat[0] if isinstance(mat, tuple) else mat
        mname = name if (isinstance(mat, tuple) and i == uv_face) else base
        m.tris(mname, [[q[0], q[1], q[2]], [q[0], q[2], q[3]]], [[uv[0], uv[1], uv[2]], [uv[0], uv[2], uv[3]]])


def cyl(m, mat, a, b, r0, r1, seg=8, cap=True):
    a, b = np.asarray(a, np.float32), np.asarray(b, np.float32)
    d = b - a; L = np.linalg.norm(d); d /= L
    u = np.cross(d, [0, 1, 0] if abs(d[1]) < 0.9 else [1, 0, 0]); u /= np.linalg.norm(u); v = np.cross(d, u)
    ring = lambda c, r, k: c + r * (math.cos(2 * math.pi * k / seg) * u + math.sin(2 * math.pi * k / seg) * v)
    P, N = [], []
    for k in range(seg):
        p0, p1, p2, p3 = ring(a, r0, k), ring(a, r0, k + 1), ring(b, r1, k + 1), ring(b, r1, k)
        for tri in ([p0, p1, p2], [p0, p2, p3]):
            for p in tri:
                c = a if p is p0 or p is p1 else b
                n = p - c; n -= d * np.dot(n, d); n /= np.linalg.norm(n) + 1e-9
                P.append(p); N.append(n)
    m.add(mat, P, N)
    if cap:
        m.tris(mat, [[b, ring(b, r1, k), ring(b, r1, k + 1)] for k in range(seg)])


ICO = None


def ico():
    global ICO
    if ICO is None:
        t = (1 + 5 ** 0.5) / 2
        V = np.array([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]], float)
        F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
             [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
        V = list(V / np.linalg.norm(V, axis=1, keepdims=True)); F2 = []; cache = {}
        def mid(i, j):
            k = (min(i, j), max(i, j))
            if k not in cache:
                p = (V[i] + V[j]) / 2; V.append(p / np.linalg.norm(p)); cache[k] = len(V) - 1
            return cache[k]
        for a, b, c in F:
            ab, bc, ca = mid(a, b), mid(b, c), mid(c, a); F2 += [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]
        ICO = (np.array(V), np.array(F2))
    return ICO


def blob(m, mat, c, r, squash=(1, 1, 1), jitter=0.18, smooth=True):
    V, F = ico()
    Vp = V * (1 + jitter * (RNG.random((len(V), 1)) - 0.5) * 2)
    P = Vp * np.asarray(squash) * r + np.asarray(c)
    if smooth:
        Nv = V / np.asarray(squash); Nv /= np.linalg.norm(Nv, axis=1, keepdims=True)
        m.add(mat, P[F].reshape(-1, 3), Nv[F].reshape(-1, 3))
    else:
        m.tris(mat, P[F])


# ---------------------------------------------------------------- glTF writer
def write_glb(path, mesh, mats, images=None):
    """mats: name -> dict(color=(r,g,b), rough=0.8, image=key, emissive=(r,g,b), double=bool)"""
    bin_ = bytearray(); views = []; accessors = []; prims = []; images = images or {}

    def push(arr, target=None):
        while len(bin_) % 4: bin_.append(0)
        off = len(bin_); bin_.extend(arr.tobytes())
        views.append({'buffer': 0, 'byteOffset': off, 'byteLength': arr.nbytes, **({'target': target} if target else {})})
        return len(views) - 1

    mat_list = list(mats.keys()); tex_list = []; img_list = []
    gl_mats = []
    for name in mat_list:
        d = mats[name]; pbr = {'baseColorFactor': [*d.get('color', (0.8, 0.8, 0.8)), 1.0], 'metallicFactor': d.get('metal', 0.0), 'roughnessFactor': d.get('rough', 0.85)}
        if d.get('image'):
            if d['image'] not in img_list: img_list.append(d['image'])
            tex_list.append({'source': img_list.index(d['image']), 'sampler': 0})
            pbr['baseColorTexture'] = {'index': len(tex_list) - 1}
        g = {'name': name, 'pbrMetallicRoughness': pbr}
        if d.get('emissive'): g['emissiveFactor'] = list(d['emissive'])
        if d.get('double'): g['doubleSided'] = True
        gl_mats.append(g)
    for name, (P, N, UV) in mesh.parts.items():
        P = np.concatenate(P).astype(np.float32); N = np.concatenate(N).astype(np.float32); UV = np.concatenate(UV).astype(np.float32)
        a = {}
        for key, arr, typ in (('POSITION', P, 'VEC3'), ('NORMAL', N, 'VEC3'), ('TEXCOORD_0', UV, 'VEC2')):
            v = push(arr, 34962)
            acc = {'bufferView': v, 'componentType': 5126, 'count': len(arr), 'type': typ}
            if key == 'POSITION': acc['min'] = P.min(0).tolist(); acc['max'] = P.max(0).tolist()
            accessors.append(acc); a[key] = len(accessors) - 1
        prims.append({'attributes': a, 'material': mat_list.index(name)})
    gl_images = []
    for k in img_list:
        buf = io.BytesIO(); images[k].save(buf, 'PNG'); v = push(np.frombuffer(buf.getvalue(), np.uint8))
        gl_images.append({'bufferView': v, 'mimeType': 'image/png'})
    while len(bin_) % 4: bin_.append(0)
    gltf = {'asset': {'version': '2.0', 'generator': 'kesarganj make_park_props.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}],
            'nodes': [{'mesh': 0, 'name': os.path.basename(path)[:-4]}], 'meshes': [{'primitives': prims}],
            'materials': gl_mats, 'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(bin_)}]}
    if gl_images:
        gltf.update(images=gl_images, textures=tex_list, samplers=[{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}])
    js = json.dumps(gltf, separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bin_)
    return sum(len(np.concatenate(p[0])) for p in mesh.parts.values()) // 3


# ---------------------------------------------------------------- images
PAPER = (238, 228, 205)


def paper(w, h, tint=PAPER):
    a = np.array(Image.new('RGB', (w, h), tint), np.float32)
    a += RNG.normal(0, 4, (h, w, 1)); return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def bird(d, x, y, s, col, fly=False):
    if fly:
        d.arc([x - s, y - s * 0.6, x, y + s * 0.4], 200, 340, fill=col, width=max(2, s // 6))
        d.arc([x, y - s * 0.6, x + s, y + s * 0.4], 200, 340, fill=col, width=max(2, s // 6))
    else:
        d.ellipse([x - s, y - s * 0.55, x + s * 0.6, y + s * 0.45], outline=col, width=max(2, s // 7))
        d.ellipse([x + s * 0.3, y - s * 0.95, x + s * 0.95, y - s * 0.3], outline=col, width=max(2, s // 7))
        d.polygon([(x + s * 0.95, y - s * 0.7), (x + s * 1.25, y - s * 0.6), (x + s * 0.95, y - s * 0.5)], fill=col)
        d.line([(x - s * 0.1, y + s * 0.45), (x - s * 0.2, y + s * 0.85)], fill=col, width=max(2, s // 9))
        d.line([(x + s * 0.2, y + s * 0.45), (x + s * 0.25, y + s * 0.85)], fill=col, width=max(2, s // 9))
        d.line([(x - s, y), (x - s * 1.5, y - s * 0.25)], fill=col, width=max(2, s // 7))


def scene_drawing(w, h, crayon):
    """a bench under a flowering tree, a father and a small girl on it, birds round their feet"""
    im = paper(w, h); d = ImageDraw.Draw(im)
    pen = (70, 60, 52); red = (205, 48, 32) if crayon else pen; green = (86, 128, 64) if crayon else pen
    gy = int(h * 0.82)
    d.line([(int(w * 0.04), gy), (int(w * 0.96), gy)], fill=pen, width=3)
    tx = int(w * 0.24)                                                    # tree
    d.polygon([(tx - 14, gy), (tx + 14, gy), (tx + 8, int(h * 0.42)), (tx - 8, int(h * 0.42))], outline=pen, fill=(120, 92, 70) if crayon else None)
    for k in range(70):
        cx = tx + RNG.normal(0, w * 0.15); cy = h * 0.3 + RNG.normal(0, h * 0.07); r = RNG.uniform(10, 26)
        d.ellipse([cx - r, cy - r * 0.7, cx + r, cy + r * 0.7], outline=pen, fill=(red if k % 3 else green) if crayon else None, width=2)
    bx0, bx1, by = int(w * 0.42), int(w * 0.9), int(h * 0.64)              # bench
    d.rectangle([bx0, by, bx1, by + 12], outline=pen, fill=(150, 110, 70) if crayon else None, width=3)
    d.rectangle([bx0, by - 70, bx1, by - 56], outline=pen, fill=(150, 110, 70) if crayon else None, width=3)
    for x in (bx0 + 14, bx1 - 14): d.line([(x, by + 12), (x, gy)], fill=pen, width=4); d.line([(x, by), (x, by - 70)], fill=pen, width=4)
    def person(x, scale, dress):
        hh = 26 * scale; body_top = by - 70 * scale
        d.ellipse([x - hh / 2, body_top - hh, x + hh / 2, body_top], outline=pen, width=3, fill=(226, 180, 140) if crayon else None)
        d.polygon([(x - 18 * scale, body_top + 4), (x + 18 * scale, body_top + 4), (x + 22 * scale, by), (x - 22 * scale, by)], outline=pen, fill=dress if crayon else None)
        d.line([(x - 10 * scale, by), (x - 14 * scale, gy)], fill=pen, width=4); d.line([(x + 10 * scale, by), (x + 14 * scale, gy)], fill=pen, width=4)
        return body_top
    person(int(w * 0.58), 1.15, (70, 98, 150))
    top = person(int(w * 0.72), 0.72, (220, 90, 120))
    d.line([(int(w * 0.62), by - 40), (int(w * 0.69), by - 30)], fill=pen, width=4)        # holding hands
    for i, (x, y) in enumerate([(0.5, 0.9), (0.62, 0.92), (0.8, 0.9), (0.9, 0.93)]): bird(d, int(w * x), int(h * y), 14, pen)
    for x, y in [(0.55, 0.15), (0.66, 0.1), (0.76, 0.18)]: bird(d, int(w * x), int(h * y), 16, pen, fly=True)
    return im.filter(ImageFilter.SMOOTH)


def bird_sketch(w, h):
    im = paper(w, h, (232, 226, 212)); d = ImageDraw.Draw(im); pen = (58, 54, 50)
    d.line([(int(w * 0.08), int(h * 0.7)), (int(w * 0.92), int(h * 0.62))], fill=pen, width=5)
    for x, s in [(0.25, 30), (0.5, 34), (0.73, 28)]: bird(d, int(w * x), int(h * 0.58), s, pen)
    return im.filter(ImageFilter.SMOOTH)


# ---------------------------------------------------------------- props
def gulmohar():
    m = Mesh()
    bark, bark2 = 'bark', 'bark_dark'
    cyl(m, bark, [0, 0, 0], [0.1, 2.6, 0.05], 0.42, 0.3, 12)
    for k in range(4):                                                     # root flare
        a = k * math.pi / 2 + 0.4
        cyl(m, bark2, [0, 0.35, 0], [math.cos(a) * 0.75, -0.02, math.sin(a) * 0.75], 0.16, 0.05, 6)
    tips = []
    for k in range(6):                                                     # main limbs spreading wide and low
        a = k * math.pi / 3 + RNG.uniform(-0.25, 0.25); L = RNG.uniform(3.2, 4.3)
        b0 = np.array([0.1, 2.5, 0.05]); b1 = b0 + [math.cos(a) * L * 0.55, RNG.uniform(1.2, 1.7), math.sin(a) * L * 0.55]
        b2 = b1 + [math.cos(a) * L * 0.5, RNG.uniform(0.3, 0.8), math.sin(a) * L * 0.5]
        cyl(m, bark, b0, b1, 0.18, 0.12, 7); cyl(m, bark, b1, b2, 0.12, 0.05, 6)
        for j in range(2):
            a2 = a + RNG.uniform(-0.8, 0.8); b3 = b1 + [math.cos(a2) * 1.6, RNG.uniform(0.6, 1.1), math.sin(a2) * 1.6]
            cyl(m, bark2, b1, b3, 0.08, 0.035, 5); tips.append(b3)
        tips.append(b2)
    # umbrella crown: flat broad clumps; blossom on top and outer rim, fine green beneath
    for k in range(150):
        a = RNG.uniform(0, 2 * math.pi); r = 5.6 * math.sqrt(RNG.uniform(0.05, 1))
        y = 4.7 + 1.3 * (1 - (r / 5.6) ** 2) + RNG.normal(0, 0.25)
        c = [math.cos(a) * r, y, math.sin(a) * r]; s = RNG.uniform(0.7, 1.25)
        outer = r > 3.2 or y > 5.4
        mat = ('blossom' if RNG.random() < 0.55 else 'blossom_orange') if (outer and RNG.random() < 0.82) else ('leaf' if RNG.random() < 0.6 else 'leaf_dark')
        blob(m, mat, c, s, (1.0, 0.5, 1.0), 0.25)
    for k in range(220):                                                   # little blossom clusters dotting the crown
        a = RNG.uniform(0, 2 * math.pi); r = 5.9 * math.sqrt(RNG.uniform(0.1, 1))
        y = 5.0 + 1.3 * (1 - (r / 5.9) ** 2) + RNG.uniform(0.1, 0.6)
        blob(m, 'blossom' if k % 4 else 'blossom_yellow', [math.cos(a) * r, y, math.sin(a) * r], RNG.uniform(0.18, 0.34), (1, 0.7, 1), 0.3)
    for k in range(260):                                                   # fallen petals
        a = RNG.uniform(0, 2 * math.pi); r = 6.0 * math.sqrt(RNG.uniform(0, 1)); x, z = math.cos(a) * r, math.sin(a) * r
        s = RNG.uniform(0.05, 0.09); t = RNG.uniform(0, math.pi)
        p = [[x + s * math.cos(t), 0.015, z + s * math.sin(t)], [x + s * math.cos(t + 2.2), 0.015, z + s * math.sin(t + 2.2)], [x + s * math.cos(t + 4.1), 0.015, z + s * math.sin(t + 4.1)]]
        m.tris('petal' if k % 3 else 'blossom_orange', [p, [p[0], p[2], p[1]]])
    mats = {'bark': {'color': (0.2, 0.14, 0.1)}, 'bark_dark': {'color': (0.13, 0.09, 0.07)},
            'blossom': {'color': (0.86, 0.13, 0.06), 'rough': 0.9}, 'blossom_orange': {'color': (0.95, 0.33, 0.07), 'rough': 0.9},
            'blossom_yellow': {'color': (0.98, 0.66, 0.18)}, 'leaf': {'color': (0.27, 0.42, 0.13)}, 'leaf_dark': {'color': (0.17, 0.3, 0.1)},
            'petal': {'color': (0.82, 0.15, 0.07), 'double': True}}
    return m, mats


def bench():
    m = Mesh(); L = 1.9
    for k in range(4):                                                     # seat slats along Z (town Y)
        box(m, 'wood', [0.18 - k * 0.12, 0.45, 0], [0.1, 0.035, L])
    for k in range(3):                                                     # back slats, leaning back
        R = rot('z', 0.2); box(m, 'wood', xform([[-0.25 - k * 0.0, 0.62 + k * 0.13, 0]], None)[0] + [-0.03 * k, 0, 0], [0.035, 0.09, L], R)
    for z in (-L / 2 + 0.12, L / 2 - 0.12):                                 # cast-iron ends
        box(m, 'iron', [0.18, 0.21, z], [0.06, 0.42, 0.05]); box(m, 'iron', [-0.2, 0.21, z], [0.06, 0.42, 0.05])
        box(m, 'iron', [0.0, 0.42, z], [0.48, 0.05, 0.05]); box(m, 'iron', [-0.3, 0.68, z], [0.05, 0.55, 0.05], rot('z', 0.2))
        box(m, 'iron', [0.02, 0.62, z], [0.4, 0.04, 0.045])
    mats = {'wood': {'color': (0.45, 0.29, 0.16)}, 'iron': {'color': (0.12, 0.12, 0.12), 'rough': 0.6, 'metal': 0.3}}
    return m, mats


def small(kind):
    m = Mesh()
    if kind == 'paper_bag':
        box(m, 'kraft', [0, 0.08, 0], [0.1, 0.16, 0.07]); box(m, 'kraft_dark', [0, 0.17, 0], [0.1, 0.03, 0.068])
        mats = {'kraft': {'color': (0.62, 0.47, 0.3)}, 'kraft_dark': {'color': (0.52, 0.39, 0.24)}}
    elif kind == 'toffee':
        cyl(m, 'wrap', [-0.012, 0, 0], [0.012, 0, 0], 0.008, 0.008, 8)
        cyl(m, 'wrap', [-0.012, 0, 0], [-0.028, 0, 0], 0.003, 0.009, 6); cyl(m, 'wrap', [0.012, 0, 0], [0.028, 0, 0], 0.003, 0.009, 6)
        mats = {'wrap': {'color': (0.9, 0.62, 0.1), 'rough': 0.35, 'metal': 0.4}}
    elif kind == 'gift_paper':
        box(m, 'kraft', [0, 0.025, 0], [0.24, 0.05, 0.17]); box(m, 'string', [0, 0.026, 0], [0.245, 0.053, 0.008]); box(m, 'string', [0, 0.026, 0], [0.008, 0.053, 0.175])
        blob(m, 'string', [0, 0.055, 0], 0.012, (1.6, 0.6, 1))
        mats = {'kraft': {'color': (0.6, 0.44, 0.27)}, 'string': {'color': (0.85, 0.8, 0.68)}}
    elif kind == 'red_notebook':
        box(m, 'cover', [0, 0.012, 0], [0.16, 0.024, 0.22]); box(m, 'pages', [0.004, 0.012, 0], [0.155, 0.018, 0.212]); box(m, 'band', [0.05, 0.0125, 0], [0.008, 0.026, 0.222])
        mats = {'cover': {'color': (0.62, 0.06, 0.06)}, 'pages': {'color': (0.93, 0.9, 0.82)}, 'band': {'color': (0.15, 0.08, 0.05)}}
    elif kind == 'drawing':
        box(m, ('paper', 'drawing_img'), [0, 0.002, 0], [0.21, 0.003, 0.3], rot('y', math.pi / 2), uv_face=4)
        mats = {'paper': {'color': (0.93, 0.9, 0.82)}, 'drawing_img': {'color': (1, 1, 1), 'image': 'drawing', 'rough': 0.95}}
    return m, mats


def room():
    """open-front set, 4.4 m wide (Z), 3.6 m deep (X), 2.9 m high; the open side faces +X"""
    m = Mesh(); W, D, H = 4.4, 3.6, 2.9
    box(m, 'floor', [0, -0.45, 0], [D, 0.9, W]); box(m, 'rug', [0.3, 0.005, 0.1], [1.9, 0.01, 2.4])   # floor on a plinth: the set stands 0.3 m up, clear of the grass
    box(m, 'ceiling', [0, H + 0.03, 0], [D, 0.06, W])
    wx = -D / 2                                                            # back wall with a window (z -0.2..1.4, y 0.95..2.25)
    z0, z1, y0, y1 = 0.0, 1.5, 0.95, 2.3
    box(m, 'wall', [wx, H / 2, (-W / 2 + z0) / 2], [0.12, H, z0 + W / 2])
    box(m, 'wall', [wx, H / 2, (z1 + W / 2) / 2], [0.12, H, W / 2 - z1])
    box(m, 'wall', [wx, y0 / 2, (z0 + z1) / 2], [0.12, y0, z1 - z0]); box(m, 'wall', [wx, (y1 + H) / 2, (z0 + z1) / 2], [0.12, H - y1, z1 - z0])
    for zz in (z0, (z0 + z1) / 2, z1): box(m, 'frame', [wx + 0.07, (y0 + y1) / 2, zz], [0.05, y1 - y0, 0.06])
    for yy in (y0, y1): box(m, 'frame', [wx + 0.07, yy, (z0 + z1) / 2], [0.05, 0.06, z1 - z0 + 0.06])
    box(m, 'sill', [wx + 0.14, y0 - 0.02, (z0 + z1) / 2], [0.2, 0.04, z1 - z0 + 0.2])
    box(m, 'wall', [0, H / 2, -W / 2], [D, H, 0.12]); box(m, 'wall', [0, H / 2, W / 2], [D, H, 0.12])
    box(m, 'skirting', [wx + 0.07, 0.05, 0], [0.02, 0.1, W])
    # shelf on the left wall: books and the red notebook, upright
    sx, sz = -0.6, -W / 2 + 0.2
    for yy in (0.0, 0.45, 0.9, 1.35, 1.8): box(m, 'shelf', [sx, 0.04 + yy, sz], [1.0, 0.03, 0.3])
    for xx in (sx - 0.5, sx + 0.5): box(m, 'shelf', [xx, 0.92, sz], [0.03, 1.84, 0.3])
    cols = ['book1', 'book2', 'book3', 'book4']
    for row, yy in enumerate((0.47, 0.92, 1.37)):
        x = sx - 0.45
        while x < sx + 0.42:
            t = RNG.uniform(0.03, 0.06); hgt = RNG.uniform(0.24, 0.33)
            if row == 1 and abs(x - sx) < 0.05:
                box(m, 'redbook', [x + 0.02, yy + 0.11, sz], [0.024, 0.22, 0.16]); x += 0.03; continue
            box(m, cols[int(RNG.integers(4))], [x + t / 2, yy + hgt / 2, sz], [t, hgt, 0.2]); x += t + 0.004
    # framed bird sketch above the shelf, painting of the bench on the right wall
    box(m, 'frame_dark', [sx, 2.25, -W / 2 + 0.075], [0.62, 0.48, 0.03])
    box(m, ('paper', 'sketch_img'), [sx, 2.25, -W / 2 + 0.095], [0.54, 0.4, 0.01], uv_face=4)
    box(m, 'frame_gold', [-0.4, 1.65, W / 2 - 0.075], [1.14, 0.84, 0.03])
    box(m, ('paper', 'painting_img'), [-0.4, 1.65, W / 2 - 0.095], [1.04, 0.74, 0.01], rot('y', math.pi), uv_face=4)
    # chairs: hers by the window facing the client's (the client is off-frame toward +X)
    def chair(cx, cz, yaw):
        R = rot('y', yaw)
        P = lambda p: xform([p], R, [cx, 0, cz])[0]
        box(m, 'chair', P([0, 0.42, 0]), [0.55, 0.12, 0.55], R)
        box(m, 'chair', P([-0.25, 0.75, 0]), [0.12, 0.62, 0.55], R)
        for dz in (-0.25, 0.25): box(m, 'chair_arm', P([0, 0.6, dz]), [0.55, 0.06, 0.08], R)
        for dx in (-0.22, 0.22):
            for dz in (-0.22, 0.22): box(m, 'leg', P([dx, 0.18, dz]), [0.04, 0.36, 0.04], R)
    chair(-0.9, 0.75, 0.0)
    chair(1.15, 0.6, math.pi)
    box(m, 'table', [0.15, 0.5, 1.45], [0.5, 0.04, 0.5])
    for dx in (-0.2, 0.2):
        for dz in (-0.2, 0.2): box(m, 'leg', [0.15 + dx, 0.25, 1.45 + dz], [0.03, 0.5, 0.03])
    cyl(m, 'cup', [0.1, 0.52, 1.4], [0.1, 0.62, 1.4], 0.04, 0.045, 10)
    box(m, 'notepad', [0.25, 0.53, 1.5], [0.2, 0.02, 0.28])
    cyl(m, 'pot', [wx + 0.3, 0, 1.9], [wx + 0.3, 0.35, 1.9], 0.14, 0.18, 10)
    for k in range(9): blob(m, 'plant', [wx + 0.3 + RNG.normal(0, 0.12), 0.55 + RNG.uniform(0, 0.45), 1.9 + RNG.normal(0, 0.12)], RNG.uniform(0.12, 0.2), (1, 1.3, 1), 0.3)
    cyl(m, 'lamp', [0.9, 0, -1.6], [0.9, 1.45, -1.6], 0.02, 0.02, 6); cyl(m, 'shade', [0.9, 1.4, -1.6], [0.9, 1.68, -1.6], 0.22, 0.14, 12)
    mats = {'floor': {'color': (0.48, 0.34, 0.22)}, 'rug': {'color': (0.55, 0.22, 0.17)}, 'ceiling': {'color': (0.9, 0.86, 0.78)},
            'wall': {'color': (0.82, 0.76, 0.64)}, 'frame': {'color': (0.9, 0.88, 0.82)}, 'sill': {'color': (0.88, 0.86, 0.8)},
            'skirting': {'color': (0.42, 0.3, 0.2)}, 'shelf': {'color': (0.42, 0.28, 0.17)}, 'book1': {'color': (0.2, 0.3, 0.45)},
            'book2': {'color': (0.55, 0.5, 0.35)}, 'book3': {'color': (0.25, 0.4, 0.3)}, 'book4': {'color': (0.75, 0.7, 0.6)},
            'redbook': {'color': (0.62, 0.06, 0.06)}, 'frame_dark': {'color': (0.15, 0.1, 0.07)}, 'frame_gold': {'color': (0.62, 0.48, 0.24), 'metal': 0.3},
            'paper': {'color': (0.9, 0.88, 0.8)}, 'sketch_img': {'color': (1, 1, 1), 'image': 'sketch'}, 'painting_img': {'color': (1, 1, 1), 'image': 'painting'},
            'chair': {'color': (0.36, 0.42, 0.38)}, 'chair_arm': {'color': (0.38, 0.26, 0.16)}, 'leg': {'color': (0.3, 0.2, 0.12)},
            'table': {'color': (0.4, 0.27, 0.16)}, 'cup': {'color': (0.92, 0.9, 0.85)}, 'notepad': {'color': (0.95, 0.94, 0.9)},
            'pot': {'color': (0.6, 0.34, 0.22)}, 'plant': {'color': (0.22, 0.42, 0.18)}, 'lamp': {'color': (0.15, 0.15, 0.15)},
            'shade': {'color': (0.95, 0.88, 0.7), 'emissive': (0.5, 0.42, 0.28)}}
    return m, mats


def main(out):
    os.makedirs(out, exist_ok=True)
    imgs = {'drawing': scene_drawing(512, 720, True).rotate(0), 'sketch': bird_sketch(640, 480), 'painting': scene_drawing(900, 640, True)}
    jobs = {'gulmohar': gulmohar(), 'park_bench': bench(), 'therapy_room': room()}
    for k in ('paper_bag', 'toffee', 'gift_paper', 'red_notebook', 'drawing'): jobs[k] = small(k)
    for name, (m, mats) in jobs.items():
        n = write_glb(os.path.join(out, name + '.glb'), m, mats, imgs)
        print(f'{name}.glb  {n} triangles')
    for k, im in imgs.items(): im.save(os.path.join(out, f'utt_{k}.png'))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'models/props')
