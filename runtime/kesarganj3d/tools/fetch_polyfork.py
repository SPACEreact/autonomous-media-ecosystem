"""Download Polyfork low-poly GLBs (CC BY 4.0) for the Kesarganj stage.

Uses the public catalog (github.com/lucas-martinic/polyfork-catalog) and the
polyfork.dev CDN; no account. Writes OUT_DIR/models/<id>.glb plus a
manifest.json with title, page and the attribution line CC BY 4.0 requires.

Usage: python fetch_polyfork.py OUT_DIR
"""
import json
import sys
import urllib.request
from pathlib import Path

UA = {"User-Agent": "kesarganj-stage/1.0"}
CATALOG = "https://raw.githubusercontent.com/lucas-martinic/polyfork-catalog/main/catalog.json"
IDS = """rooftop-water-tank-5c6c16 bougainvillea-cb4728 roller-shutter-c58b4f delivery-moped-1aa2ce
clothes-line-ee47e4 cow-base dog-base clay-storage-pot-626452 broad-canopy-shade-tree-e7c4a2
country-station-building-2d8f5e tank-steam-locomotive-314bb1 banana-plant-978d7f plastic-drum-da992f
motorcycle-and-sidecar-7d39b8 rental-scooter-031ee2 city-bicycle-5b67d1 station-bench-5f56b4
station-clock-post-eaaf63 station-lamp-post-7d14dd rooftop-ac-unit-6ccb3c ceramic-pot-stall-7e9181
flower-seller-s-hand-d617f9 corrugated-awning-e758eb harbour-lamp-post-3d8032 clay-wine-jar-8eea26
feed-sack-c84641 cargo-crate-696892 fabric-awning-4d6acc cat-base crow-base pigeon-base goat-base
bookshelf-5e881a chest-of-drawers-cbe3e7 laptop-e775ba red-post-box-f12045 flat-river-boat-6bac37
painted-rowing-boat-ca5c1a hanging-plant-basket-66a002 iron-banded-chest-64731f ox-cart-9c857f
hand-water-pump-448037 country-well-8feec8 palm-tree-a307da mooring-bollard-2d4bc9 cushion-121479
laundry-basket-16ed8e teacher-s-desk-381eeb""".split()


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read()


def main():
    out = Path(sys.argv[1]); (out / "models").mkdir(parents=True, exist_ok=True)
    cat = {a["id"]: a for a in json.loads(get(CATALOG))["assets"]}
    manifest, total = {}, 0
    for aid in IDS:
        a = cat[aid]
        p = out / "models" / f"{aid}.glb"
        if not p.exists():
            p.write_bytes(get(a["glb"]))
        total += p.stat().st_size
        manifest[aid] = {"title": a["title"], "page": a["page"], "glb": a["glb"], "license": "CC BY 4.0",
                         "attribution": f'"{a["title"]}" by Polyfork (polyfork.dev), CC BY 4.0, {a["page"]}'}
        print(aid, flush=True)
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print(f"done: {len(manifest)} models, {total / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
