"""Trompe-style overcast-albedo architectural texture generator for Kesarganj.

Inspired by patch-gg/trompe: paints pure overcast-lit diffuse architectural
albedos (no cast shadows, no people, no props) and conditioned hero masonry
maps using Gemini image generation, makes tiling maps mathematically seamless,
and writes an atlas sheet for mandatory visual inspection before wiring.
"""
import argparse
import base64
import concurrent.futures
import io
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

REPO_ROOT = Path(__file__).resolve().parents[3]
OUT_DIR = REPO_ROOT / "out" / "world" / "trompe"
CHROME_PATH = r"C:\Users\lenovo\AppData\Local\ms-playwright\chromium-1255\chrome-win64\chrome.exe"

MODELS = ["gemini-3.1-flash-image-preview", "gemini-2.5-flash-image"]

OVERCAST_RULE = (
    "Flat overcast sky diffuse lighting, ZERO cast shadows, ZERO directional sunlight, "
    "ZERO hard highlights, pure flat architectural albedo map, orthographic straight-on 90-degree flat surface view, "
    "no people, no furniture, no sky, no frames, fill edge to edge."
)

TILE_TEXTURES = {
    "plaster_ochre": (
        "Seamless tileable weathered warm golden-ochre Indian lime plaster wall, "
        "subtle chalky mineral brush variations, hairline plaster crazing, tiny faint red-brick flecks near lower edge, "
        "organic patina of a North Indian bazaar facade. " + OVERCAST_RULE
    ),
    "plaster_terracotta": (
        "Seamless tileable weathered faded terracotta-rose Indian limewash wall, "
        "gentle sun-bleached mineral mottling, soft damp patina near bottom, tiny mortar hairline cracks. " + OVERCAST_RULE
    ),
    "plaster_limecream": (
        "Seamless tileable aged warm cream-white Chuna lime plaster wall from Rajasthan/Uttar Pradesh haveli, "
        "delicate warm sand undertones, faint rain wash streaks, fine trowel texture. " + OVERCAST_RULE
    ),
    "plaster_sandstone_wash": (
        "Seamless tileable pale sandstone-buff mineral plaster wall with subtle horizontal masonry block courses faintly showing through, "
        "soft mineral grain, light dusty weathering. " + OVERCAST_RULE
    ),
    "plaster_indigo_fade": (
        "Seamless tileable faded heritage powder-blue / washed slate-indigo Indian limewash wall, "
        "peeling mineral chalky warmth revealing buff base coat slightly underneath. " + OVERCAST_RULE
    ),
    "brick_kesarganj": (
        "Seamless tileable hand-molded North Indian kiln red clay brickwork wall with irregular antique buff lime mortar joints, "
        "subtle soot and pale efflorescence patina, running bond course pattern. " + OVERCAST_RULE
    ),
    "stone_ghat_sandstone": (
        "Seamless tileable Varanasi/Agra carved buff-ochre sandstone ashlar masonry courses, "
        "chiseled stone grain, tight weathered mortar joints, faint sage-moss tint in fine crevices. " + OVERCAST_RULE
    ),
    "wood_bazaar_teak": (
        "Seamless tileable sun-weathered oiled Indian teak wood vertical planks, "
        "rich honey-chestnut wood grain, subtle brass nail head patina and tight plank seams. " + OVERCAST_RULE
    ),
    "dirt_bazaar_cobble": (
        "Seamless tileable packed golden-ochre Indian bazaar lane earth and worn flat sandstone cobble pavers, "
        "fine sand and swept dust settled softly between smooth uneven river stones, top-down flat ground albedo. " + OVERCAST_RULE
    ),
    "shutter_bazaar_teal": (
        "Seamless tileable weathered teal-blue painted corrugated metal Indian shop roll-up shutter slats, "
        "horizontal steel ribs, mild worn paint edges and subtle warm rust flecks along slat grooves. " + OVERCAST_RULE
    ),
}


def make_seamless(im: Image.Image, size: int = 1024, blend_frac: float = 0.14) -> Image.Image:
    """Wrap-blend opposite edges across a toroidal half-shift so tiling has zero hard seams."""
    im = im.convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    arr = np.asarray(im, dtype=np.float32)
    h, w, _ = arr.shape
    half_y, half_x = h // 2, w // 2
    rolled = np.roll(np.roll(arr, half_y, axis=0), half_x, axis=1)

    yy = np.linspace(-1.0, 1.0, h)[:, None]
    xx = np.linspace(-1.0, 1.0, w)[None, :]
    # 1 at center where rolled seams meet? Wait: rolled moves old borders to the center cross!
    # Keep original away from borders; fade to rolled right near x=+-1 or y=+-1 -> swap roles:
    # Actually at borders of `arr`, we want `rolled` (whose interior is seamless at edges!).
    dx = np.clip((np.abs(xx) - (1.0 - blend_frac)) / blend_frac, 0.0, 1.0)
    dy = np.clip((np.abs(yy) - (1.0 - blend_frac)) / blend_frac, 0.0, 1.0)
    mask = np.maximum(dx, dy)
    mask = 0.5 - 0.5 * np.cos(mask * np.pi)
    mask = mask[:, :, None]

    # Where mask -> 1 (outer border of arr), sample from continuous center of rolled!
    out = arr * (1.0 - mask) + rolled * mask
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def gemini_image(prompt: str, ref_img_path: Path | None = None) -> Image.Image:
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key:
        raise RuntimeError("GEMINI_API_KEY not set")
    parts = [{"text": prompt}]
    if ref_img_path and ref_img_path.exists():
        b64 = base64.b64encode(ref_img_path.read_bytes()).decode("ascii")
        parts.append({"inlineData": {"mimeType": "image/png", "data": b64}})

    body = json.dumps({
        "contents": [{"parts": parts}],
        "generationConfig": {"responseModalities": ["IMAGE"]},
    }).encode("utf-8")

    last_err = None
    for model in MODELS:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
        for attempt in range(3):
            try:
                req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"})
                resp = json.loads(urllib.request.urlopen(req, timeout=90).read().decode("utf-8"))
                for cand in resp.get("candidates", []):
                    for p in cand.get("content", {}).get("parts", []):
                        inline = p.get("inlineData") or p.get("inline_data")
                        if inline and inline.get("data"):
                            raw = base64.b64decode(inline["data"])
                            return Image.open(io.BytesIO(raw)).convert("RGB")
                last_err = f"No image in response from {model}: {str(resp)[:240]}"
            except urllib.error.HTTPError as e:
                err_txt = e.read().decode("utf-8", errors="replace")[:260]
                last_err = f"HTTP {e.code} ({model}): {err_txt}"
                if e.code in (429, 500, 503):
                    time.sleep(2 + attempt * 2)
                    continue
                break
            except Exception as e:
                last_err = f"{type(e).__name__}: {e}"
                time.sleep(1.5)
    raise RuntimeError(f"Gemini image generation failed: {last_err}")


def capture_hero_refs():
    """Capture flat overcast close-up views of Clock Tower and Shiv Mandir for camera-conditioned painting."""
    ref_ct = OUT_DIR / "ref_clock_tower.png"
    ref_md = OUT_DIR / "ref_mandir.png"
    if ref_ct.exists() and ref_md.exists():
        return ref_ct, ref_md

    srv = subprocess.Popen(
        ["node", "runtime/kesarganj3d/tools/serve.mjs", "8794"],
        cwd=str(REPO_ROOT),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    time.sleep(0.8)
    try:
        with sync_playwright() as pw:
            exe = CHROME_PATH if os.path.exists(CHROME_PATH) else None
            browser = pw.chromium.launch(
                executable_path=exe,
                headless=True,
                args=["--use-gl=angle", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-webgl", "--no-sandbox"],
            )
            page = browser.new_page(viewport={"width": 1024, "height": 1024})
            page.goto(
                "http://127.0.0.1:8794/runtime/kesarganj3d/roam.html?hud=0&q=hd&t=12.5&w=cloudy&drs=0",
                wait_until="domcontentloaded",
                timeout=60000,
            )
            page.wait_for_function("() => Boolean(window.__worldTaste)", timeout=30000)
            page.wait_for_timeout(1500)

            # Frame Clock Tower squarely under overcast sky
            page.evaluate("""() => {
                window.__worldTaste.setCamera('chowk');
                const c = window.roam.camera;
                c.position.set(-10.5, 6.8, 4.8);
                c.lookAt(-15.0, 7.6, 12.0);
            }""")
            page.wait_for_timeout(300)
            page.screenshot(path=str(ref_ct))

            # Frame Shiv Mandir squarely under overcast sky
            page.evaluate("""() => {
                const c = window.roam.camera;
                c.position.set(-15.2, 4.0, -32.2);
                c.lookAt(-22.0, 4.2, -40.0);
            }""")
            page.wait_for_timeout(300)
            page.screenshot(path=str(ref_md))
            browser.close()
    finally:
        srv.terminate()
        try:
            srv.wait(timeout=3)
        except subprocess.TimeoutExpired:
            srv.kill()
    return ref_ct, ref_md


def build_atlas_sheet(paths: list[tuple[str, Path]]):
    cols = 4
    rows = (len(paths) + cols - 1) // cols
    tw, th = 320, 320
    sheet = Image.new("RGB", (cols * tw, rows * th + 36), (18, 16, 15))
    draw = ImageDraw.Draw(sheet)
    draw.text((12, 10), f"Kesarganj Trompe Overcast Architectural Albedo Atlas ({len(paths)} maps)", fill=(255, 212, 132))
    for i, (name, p) in enumerate(paths):
        im = Image.open(p).convert("RGB").resize((tw, th), Image.Resampling.LANCZOS)
        x = (i % cols) * tw
        y = 36 + (i // cols) * th
        sheet.paste(im, (x, y))
        draw.rectangle([x + 6, y + 6, x + 260, y + 26], fill=(15, 13, 12))
        draw.text((x + 10, y + 10), name, fill=(248, 224, 175))
    out = OUT_DIR / "trompe_atlas_sheet.png"
    sheet.save(out)
    print(f"Saved atlas sheet: {out}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--only", default="", help="Comma-separated texture keys to regenerate")
    ap.add_argument("--import-map", default="", help="JSON mapping texture key -> source image path (for subagent fallback)")
    args = ap.parse_args()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    only = {s.strip() for s in args.only.split(",") if s.strip()}

    if args.import_map:
        src_map = json.loads(Path(args.import_map).read_text(encoding="utf-8"))
        for key, raw_path in src_map.items():
            im = Image.open(raw_path).convert("RGB")
            im = make_seamless(im, size=1024, blend_frac=0.14)
            dst = OUT_DIR / f"{key}.jpg"
            im.save(dst, "JPEG", quality=90)
            print(f"OK imported+seamless {dst.name}")

        # Derive harmonious companion mineral plaster & ghat sandstone variants
        cream_p = OUT_DIR / "plaster_limecream.jpg"
        mand_p = OUT_DIR / "mandir_carved_sandstone.jpg"
        if cream_p.exists() and mand_p.exists():
            c_arr = np.asarray(Image.open(cream_p).convert("RGB"), dtype=np.float32)
            m_arr = np.asarray(Image.open(mand_p).convert("RGB"), dtype=np.float32)
            sw_arr = np.clip(c_arr * 0.72 + m_arr * 0.28, 0, 255).astype(np.uint8)
            Image.fromarray(sw_arr).save(OUT_DIR / "plaster_sandstone_wash.jpg", "JPEG", quality=90)
            # Faded heritage slate-indigo limewash (preserves subtle mineral variation)
            luma = (0.299 * c_arr[:, :, 0] + 0.587 * c_arr[:, :, 1] + 0.114 * c_arr[:, :, 2])[:, :, None]
            ind_arr = np.clip(luma * np.array([0.74, 0.80, 0.90]), 0, 255).astype(np.uint8)
            Image.fromarray(ind_arr).save(OUT_DIR / "plaster_indigo_fade.jpg", "JPEG", quality=90)
            # Ghat sandstone stepped stone variant
            gh_arr = np.clip(m_arr * np.array([0.96, 0.94, 0.90]), 0, 255).astype(np.uint8)
            Image.fromarray(gh_arr).save(OUT_DIR / "stone_ghat_sandstone.jpg", "JPEG", quality=90)
            print("OK derived companion maps: plaster_sandstone_wash.jpg, plaster_indigo_fade.jpg, stone_ghat_sandstone.jpg")

        all_jpgs = sorted(OUT_DIR.glob("*.jpg"))
        build_atlas_sheet([(p.stem, p) for p in all_jpgs])
        return

    ref_ct, ref_md = capture_hero_refs()
    print(f"Captured overcast refs: {ref_ct.name}, {ref_md.name}")

    jobs = []
    for name, prompt in TILE_TEXTURES.items():
        if not only or name in only:
            jobs.append((name, prompt, None, True))

    hero_specs = {
        "clock_tower_sandstone": (
            "Inspired by the flat-lit red-terracotta and cream-sandstone clock tower masonry geometry in the reference image: "
            "generate a seamless tileable surface albedo texture of aged red terracotta heritage brick masonry trimmed with carved pale Agra sandstone decorative moldings and cornice bands. "
            + OVERCAST_RULE,
            ref_ct,
        ),
        "mandir_carved_sandstone": (
            "Inspired by the traditional North Indian Shiv mandir sandstone geometry in the reference image: "
            "generate a seamless tileable surface albedo texture of carved weathered Varanasi buff-ochre temple sandstone blocks with subtle floral relief bands and fine moss near crevices. "
            + OVERCAST_RULE,
            ref_md,
        ),
    }
    for name, (prompt, ref_p) in hero_specs.items():
        if not only or name in only:
            jobs.append((name, prompt, ref_p, True))

    def run_one(job):
        name, prompt, ref_p, seamless = job
        dst = OUT_DIR / f"{name}.jpg"
        if dst.exists() and not args.force and not only:
            print(f"SKIP cached {name}.jpg")
            return name, dst
        im = gemini_image(prompt, ref_p)
        if seamless:
            im = make_seamless(im, size=1024, blend_frac=0.14)
        else:
            im = im.resize((1024, 1024), Image.Resampling.LANCZOS)
        im.save(dst, "JPEG", quality=90)
        print(f"OK generated {dst.name}")
        return name, dst

    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        for res in ex.map(run_one, jobs):
            results.append(res)

    all_names = list(TILE_TEXTURES.keys()) + list(hero_specs.keys())
    atlas_list = [(n, OUT_DIR / f"{n}.jpg") for n in all_names if (OUT_DIR / f"{n}.jpg").exists()]
    build_atlas_sheet(atlas_list)


if __name__ == "__main__":
    main()
