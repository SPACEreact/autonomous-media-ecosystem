"""Download CC0 Poly Haven assets (1k) for the Kesarganj stage.

Textures: diffuse (and normal when present) JPG. Models: glTF with its
textures. Everything lands in OUT_DIR (keep it under out/, which Git ignores)
with a manifest.json recording source URL, author and license per asset.

Usage: python fetch_polyhaven.py OUT_DIR
"""
import json
import sys
import urllib.request
from pathlib import Path

UA = {"User-Agent": "kesarganj-stage/1.0"}
TEXTURES = [
    "yellow_plaster", "worn_plaster_wall", "red_plaster_weathered", "painted_plaster_wall",
    "white_rough_plaster", "red_brick", "rusty_metal_shutter", "weathered_planks",
    "dry_ground_01", "dirt", "sandstone_blocks_05", "clay_roof_tiles", "brown_planks_05",
]
MODELS = [
    "plastic_monobloc_chair_01", "brass_diya_lantern", "brass_pot_01", "pot_enamel_01",
    "planter_pot_clay", "potted_plant_01", "potted_plant_02", "wooden_stool_02",
    "painted_wooden_bench", "wooden_crate_01", "plastic_crate_01", "metal_jerrycan",
    "wicker_basket_01", "vintage_oil_lamp", "street_lamp_01", "utility_box_01",
    "tree_small_02", "small_oil_can_01", "metal_trash_can", "wooden_bucket_01",
]


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read()


def save(url, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    if not path.exists():
        path.write_bytes(get(url))
    return path.stat().st_size


def main():
    out = Path(sys.argv[1])
    manifest, total = {}, 0
    for kind, ids in (("texture", TEXTURES), ("model", MODELS)):
        for aid in ids:
            info = json.loads(get(f"https://api.polyhaven.com/info/{aid}"))
            files = json.loads(get(f"https://api.polyhaven.com/files/{aid}"))
            entry = {"kind": kind, "source": f"https://polyhaven.com/a/{aid}",
                     "authors": list(info.get("authors", {}).keys()), "license": "CC0", "files": []}
            if kind == "texture":
                for mapname in ("Diffuse", "nor_gl"):
                    f = files.get(mapname, {}).get("1k", {}).get("jpg")
                    if f:
                        p = out / "textures" / aid / Path(f["url"]).name
                        total += save(f["url"], p); entry["files"].append(str(p.relative_to(out)))
            else:
                g = files["gltf"]["1k"]["gltf"]
                p = out / "models" / aid / Path(g["url"]).name
                total += save(g["url"], p); entry["files"].append(str(p.relative_to(out)))
                for rel, inc in g.get("include", {}).items():
                    total += save(inc["url"], out / "models" / aid / rel)
            manifest[aid] = entry
            print(f"{kind:7} {aid}", flush=True)
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print(f"done: {len(manifest)} assets, {total / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
