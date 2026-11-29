# Bake each cast GLB's texture into per-vertex colours (COLOR_0): the average of the texels around
# each vertex's UV. Far away the roam draws these instead of the texture, so the fragmented atlas of a
# scanned model never shimmers at phone resolution. Usage: python bake_cast_colors.py out/world/cast3d/NAME.glb ...
import sys, json, struct, io, numpy as np
from PIL import Image, ImageFilter
def rd(p):
    b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); o = 20 + n
    bl = struct.unpack('<I', b[o:o + 4])[0]; return j, bytearray(b[o + 8:o + 8 + bl])
def acc(j, bin, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]
    dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}[a['componentType']]
    k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; off = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return np.frombuffer(bytes(bin[off:off + a['count'] * k * np.dtype(dt).itemsize]), dt).reshape(a['count'], k)
for p in sys.argv[1:]:
    j, bin = rd(p); pr = j['meshes'][0]['primitives'][0]
    uv = acc(j, bin, pr['attributes']['TEXCOORD_0'])
    ii = j['images'][0]; v = j['bufferViews'][ii['bufferView']]; o = v.get('byteOffset', 0)
    im = Image.open(io.BytesIO(bytes(bin[o:o + v['byteLength']]))).convert('RGB').filter(ImageFilter.BoxBlur(2))
    a = np.asarray(im).astype(np.float32) / 255; H, W = a.shape[:2]
    x = np.clip((uv[:, 0] % 1) * W, 0, W - 1).astype(int); y = np.clip((uv[:, 1] % 1) * H, 0, H - 1).astype(int)
    col = (a[y, x] ** 2.2).astype(np.float32)                                   # glTF vertex colours are linear
    bin += b'\0' * ((-len(bin)) % 4); off = len(bin); bin += col.tobytes()
    j['bufferViews'].append({'buffer': 0, 'byteOffset': off, 'byteLength': col.nbytes, 'target': 34962})
    j['accessors'].append({'bufferView': len(j['bufferViews']) - 1, 'componentType': 5126, 'count': len(col), 'type': 'VEC3'})
    pr['attributes']['COLOR_0'] = len(j['accessors']) - 1
    j['buffers'][0]['byteLength'] = len(bin)
    js = json.dumps(j).encode(); js += b' ' * ((-len(js)) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(bin)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bin), 0x004E4942) + bytes(bin)
    open(p, 'wb').write(out); print(p, len(col), 'verts', len(out), 'bytes')
