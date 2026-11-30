"""Reproducible GLB export size/structure baseline; does not execute the asset."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import struct

def measure(path):
    source = path.read_bytes()
    magic, version, declared, n, tag = struct.unpack_from("<4sIIII", source)
    if (magic, version, tag) != (b"glTF", 2, 0x4E4F534A) or declared != len(source):
        raise ValueError(f"{path} is not a valid glTF 2 binary header")
    d = json.loads(source[20:20+n])
    counts = [a["count"] for a in d.get("accessors", [])]
    batches = []
    for mesh in d.get("meshes", []):
        for prim in mesh["primitives"]:
            vertices = counts[prim["attributes"]["POSITION"]]
            elements = counts[prim["indices"]] if "indices" in prim else vertices
            mode = prim.get("mode", 4)
            triangles = elements // 3 if mode == 4 else max(0, elements-2) if mode in (5, 6) else 0
            batches.append({"mesh": mesh.get("name", "<unnamed>"), "vertices": vertices, "triangles": triangles})
    return {
        "file": path.name, "sha256": hashlib.sha256(source).hexdigest(),
        "raw_bytes": len(source), "gzip6_bytes": len(gzip.compress(source, compresslevel=6, mtime=0)),
        "mesh_primitives": len(batches), "authored_triangles": sum(b["triangles"] for b in batches),
        "exported_vertices": sum(b["vertices"] for b in batches),
        "textures": len(d.get("textures", [])), "skins": len(d.get("skins", [])),
        "clips": [a.get("name", "<unnamed>") for a in d.get("animations", [])],
        "extensions_required": d.get("extensionsRequired", []),
        "largest_12_primitives": sorted(batches, key=lambda b: b["triangles"], reverse=True)[:12],
    }

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("glb", nargs="+", type=Path)
    args = parser.parse_args()
    print(json.dumps([measure(path) for path in args.glb], indent=2))
