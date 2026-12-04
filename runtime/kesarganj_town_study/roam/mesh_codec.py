"""Compact town-mesh encoding (idea from Abyssal Garden: ship structure, not raw floats).

Positions are rounded to 1 mm and delta-coded, colours and indices delta-coded; every stream is
zigzagged and split into byte planes so the page's transport gzip finds long runs. The browser
decodes it back into the exact mesh.bin layout (app.mjs, decodeMeshKz1), so nothing else changes.
"""
import numpy as np

SCALE = 1000  # 1 mm grid


def _zz(a):
    return ((a << 1) ^ (a >> 31)).astype(np.uint32)


def _planes(u32):
    return np.ascontiguousarray(u32).view(np.uint8).reshape(-1, 4).T.tobytes()


def encode(blob, objects):
    out = []
    for o in objects:
        n, ic = o['vc'], o['ic']
        p = np.frombuffer(blob, np.float32, n * 3, o['p']).reshape(-1, 3)
        c = np.frombuffer(blob, np.uint8, n * 4, o['c']).reshape(-1, 4)
        i = np.frombuffer(blob, np.uint32, ic, o['i']).astype(np.int64)
        d = np.diff(np.round(p.astype(np.float64) * SCALE).astype(np.int64), axis=0, prepend=0).astype(np.int32)
        out += [_planes(_zz(d[:, k])) for k in range(3)]
        out.append(np.diff(c.astype(np.int16), axis=0, prepend=0).astype(np.uint8).T.tobytes())
        out.append(_planes(_zz(np.diff(i, prepend=0).astype(np.int32))))
    return b''.join(out)


def decode(enc, objects, nbytes):
    """Reference decoder (mirrors app.mjs) used to verify a pack."""
    out = bytearray(nbytes)
    at = 0
    def stream(n):
        nonlocal at
        b = np.frombuffer(enc, np.uint8, n * 4, at).reshape(4, n).astype(np.uint32); at += n * 4
        u = b[0] | (b[1] << 8) | (b[2] << 16) | (b[3] << 24)
        return np.cumsum(((u >> 1).astype(np.int64)) ^ -(u & 1).astype(np.int64))
    for o in objects:
        n, ic = o['vc'], o['ic']
        p = np.stack([stream(n) for _ in range(3)], 1).astype(np.float64) / SCALE
        out[o['p']:o['p'] + n * 12] = p.astype(np.float32).tobytes()
        cd = np.frombuffer(enc, np.uint8, n * 4, at).reshape(4, n).astype(np.int64); at += n * 4
        out[o['c']:o['c'] + n * 4] = (np.cumsum(cd, axis=1) & 255).astype(np.uint8).T.tobytes()
        out[o['i']:o['i'] + ic * 4] = stream(ic).astype(np.uint32).tobytes()
    assert at == len(enc)
    return bytes(out)
