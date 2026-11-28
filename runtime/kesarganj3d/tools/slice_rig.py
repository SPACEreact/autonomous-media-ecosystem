"""Turn a chroma-green cut-out parts sheet into a keyed atlas plus a rig JSON.

Expected sheet layout (as generated from docs/world/sprite_prompt_pack.md):
row 1 head, row 2 torso (with shoulder stubs), row 3 two upper arms then two
forearms with hands, row 4 two legs. Parts must not touch.

Usage: python slice_rig.py SHEET.png OUT_DIR NAME [--height-m 1.72]
Writes OUT_DIR/NAME_atlas.png and OUT_DIR/NAME.rig.json.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage


def key_green(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    green = np.clip((g - np.maximum(r, b) - 25) / 40, 0, 1)
    out = rgb.copy()
    out[..., 1] = np.minimum(g, np.maximum(r, b) * 1.02)  # despill
    return out, 1 - green


def _alpha_cx(alpha_mask, y0, y1, fallback):
    sub = alpha_mask[max(0, y0):max(1, y1), :] > 0.5
    xs = np.where(sub)[1]
    return float(xs.mean()) if len(xs) else float(fallback)


def clean_joint_seams(col, alpha, head, torso, up_l, up_r, fore_l, fore_r):
    """Remove exposed Pinocchio shoulder stubs, flesh shoulder caps, and inner elbow cut-lines."""
    # 1. Erase protruding skin shoulder stubs on torso top corners & prune detached ring specks
    tx, ty, tw, th = torso
    t_col = col[ty:ty + th, tx:tx + tw]
    t_alp = alpha[ty:ty + th, tx:tx + tw]
    yy, xx = np.mgrid[0:th, 0:tw]
    r, g, b = t_col[..., 0], t_col[..., 1], t_col[..., 2]
    in_stub_zone = (yy < th * 0.30) & ((xx < tw * 0.11) | (xx > tw * 0.89))
    not_garment = ~(((r > g * 1.65) & (g < 95)) | ((xx > tw * 0.65) & (g > 180) & (b > 140)))
    t_alp[in_stub_zone & not_garment] = 0.0
    in_edge = (yy < th * 0.30) & ((xx < tw * 0.14) | (xx > tw * 0.86))
    skin_stub = in_edge & (t_alp > 0.2) & (r > 140) & (g > 90) & (b > 50) & ((r / np.maximum(g, 1.0)) < 1.95)
    dark_ring = in_edge & (t_alp > 0.2) & (np.maximum(np.maximum(r, g), b) < 145)
    t_alp[skin_stub | (ndimage.binary_dilation(skin_stub, iterations=4) & dark_ring)] = 0.0
    t_lbl, _ = ndimage.label(t_alp > 0.5)
    center_lbl = t_lbl[th // 2, tw // 2]
    if center_lbl > 0:
        t_alp[t_lbl != center_lbl] = 0.0

    # 2. Recolor exposed upper-arm top shoulder ball-caps into seamless maroon sleeve fabric
    for bx, by, bw, bh in (up_l, up_r):
        p_col = col[by:by + bh, bx:bx + bw]
        p_alp = alpha[by:by + bh, bx:bx + bw]
        pr, pg, pb = p_col[..., 0], p_col[..., 1], p_col[..., 2]
        sleeve_band = (p_alp[52:min(bh, 90)] > 0.5) & (pr[52:min(bh, 90)] > pg[52:min(bh, 90)] * 1.55)
        sleeve_rgb = np.median(p_col[52:min(bh, 90)][sleeve_band], axis=0) if np.any(sleeve_band) else np.array([162.0, 54.0, 59.0])

        py, _ = np.mgrid[0:bh, 0:bw]
        opaque = p_alp > 0.5
        interior = ndimage.binary_erosion(opaque, iterations=2)
        cap_zone = (py < 48) & opaque
        is_skin_cap = cap_zone & (pg > 72) & ((pr / np.maximum(pg, 1.0)) < 2.0)
        is_inner_seam = cap_zone & interior & (np.maximum(np.maximum(pr, pg), pb) < 140)
        recolor = is_skin_cap | (ndimage.binary_dilation(is_skin_cap, iterations=2) & interior & (py < 50)) | is_inner_seam
        lum = (0.299 * pr + 0.587 * pg + 0.114 * pb) / 145.0
        shade_scale = np.clip(lum, 0.78, 1.12)[..., None]
        p_col[recolor] = np.clip(sleeve_rgb * shade_scale[recolor], 0, 255)

        # Smooth interior elbow cut-line across bottom elbow cap
        eb_y0 = max(0, bh - 38)
        skin_band = (p_alp[max(0, bh - 62):eb_y0] > 0.5) & (pr[max(0, bh - 62):eb_y0] > 160) & (pg[max(0, bh - 62):eb_y0] > 100)
        skin_rgb = np.median(p_col[max(0, bh - 62):eb_y0][skin_band], axis=0) if np.any(skin_band) else np.array([220.0, 134.0, 80.0])
        eb_dark = (py >= eb_y0) & interior & (pg < 138)
        p_col[eb_dark] = skin_rgb

    # 3. Smooth interior elbow cut-line across top elbow cap of forearms
    for bx, by, bw, bh in (fore_l, fore_r):
        p_col = col[by:by + bh, bx:bx + bw]
        p_alp = alpha[by:by + bh, bx:bx + bw]
        pr, pg, pb = p_col[..., 0], p_col[..., 1], p_col[..., 2]
        py, _ = np.mgrid[0:bh, 0:bw]
        opaque = p_alp > 0.5
        interior = ndimage.binary_erosion(opaque, iterations=2)
        skin_band = (p_alp[36:min(bh, 66)] > 0.5) & (pr[36:min(bh, 66)] > 160) & (pg[36:min(bh, 66)] > 100)
        skin_rgb = np.median(p_col[36:min(bh, 66)][skin_band], axis=0) if np.any(skin_band) else np.array([232.0, 152.0, 94.0])
        top_dark = (py < 36) & interior & (pg < 138)
        p_col[top_dark] = skin_rgb


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("sheet"); ap.add_argument("out_dir"); ap.add_argument("name")
    ap.add_argument("--height-m", type=float, default=1.72)
    a = ap.parse_args()
    rgb = np.asarray(Image.open(a.sheet).convert("RGB")).astype(np.float32)
    col, alpha = key_green(rgb)
    labels, n = ndimage.label(alpha > 0.5)
    boxes = []
    for i, sl in enumerate(ndimage.find_objects(labels), 1):
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if h * w > 1500:  # drop specks
            boxes.append([sl[1].start, sl[0].start, w, h])
    if len(boxes) != 8:
        raise SystemExit(f"expected 8 parts, found {len(boxes)}: {boxes}")
    # group into rows by vertical center
    boxes.sort(key=lambda b: b[1] + b[3] / 2)
    rows, cur = [], [boxes[0]]
    for b in boxes[1:]:
        if abs((b[1] + b[3] / 2) - (cur[-1][1] + cur[-1][3] / 2)) < 80: cur.append(b)
        else: rows.append(cur); cur = [b]
    rows.append(cur)
    rows = [sorted(r, key=lambda b: b[0]) for r in rows]
    if [len(r) for r in rows] != [1, 1, 4, 2]:
        raise SystemExit(f"unexpected row layout {[len(r) for r in rows]}")
    head, torso = rows[0][0], rows[1][0]
    up_l, up_r, fore_r, fore_l = rows[2]  # viewer-left/right; watch forearm is viewer-right
    leg_l, leg_r = rows[3]

    clean_joint_seams(col, alpha, head, torso, up_l, up_r, fore_l, fore_r)

    def part(b, pivot, parent, joint, z):
        return {"rect": b, "pivot": pivot, "parent": parent, "joint": joint, "z": z}

    def cx(b, y0, y1):
        bx, by, bw, bh = b
        return round(_alpha_cx(alpha[by:by + bh, bx:bx + bw], y0, y1, bw / 2), 2)

    tx, ty, tw, th = torso
    hip_y = round(th * 0.5)
    sh_y = round(th * 0.14)
    knee_y = round(th * 0.78)
    up_l_top_x = cx(up_l, 8, 36)
    up_r_top_x = cx(up_r, 8, 36)
    up_l_bot_x = cx(up_l, up_l[3] - 32, up_l[3] - 6)
    up_r_bot_x = cx(up_r, up_r[3] - 32, up_r[3] - 6)
    fore_l_top_x = cx(fore_l, 4, 28)
    fore_r_top_x = cx(fore_r, 4, 28)

    parts = {
        "torso": part(torso, [tw / 2, hip_y], None, None, 3),
        "head": part(head, [head[2] / 2, head[3] - 14], "torso", [tw / 2, 16], 4),
        "upper_arm_l": part(up_l, [up_l_top_x, 22], "torso", [round(tw * 0.13, 2), sh_y], 2),
        "upper_arm_r": part(up_r, [up_r_top_x, 22], "torso", [round(tw * 0.87, 2), sh_y], 2),
        "forearm_l": part(fore_l, [fore_l_top_x, 16], "upper_arm_l", [up_l_bot_x, up_l[3] - 18], 1),
        "forearm_r": part(fore_r, [fore_r_top_x, 16], "upper_arm_r", [up_r_bot_x, up_r[3] - 18], 1),
        "leg_l": part(leg_l, [leg_l[2] / 2, 14], "torso", [round(tw * 0.37, 2), knee_y], 0),
        "leg_r": part(leg_r, [leg_r[2] / 2, 14], "torso", [round(tw * 0.63, 2), knee_y], 0),
    }
    stand_px = (head[3] - 14) + (knee_y - 16) + (leg_l[3] - 14)
    out = Path(a.out_dir); out.mkdir(parents=True, exist_ok=True)
    atlas = np.dstack([col, alpha * 255]).clip(0, 255).astype(np.uint8)
    Image.fromarray(atlas).save(out / f"{a.name}_atlas.png")
    rig = {
        "name": a.name, "atlas": f"{a.name}_atlas.png",
        "atlas_size": [rgb.shape[1], rgb.shape[0]],
        "height_m": a.height_m, "px_per_m": stand_px / a.height_m,
        "root": "torso", "root_height_px": (knee_y - hip_y) + leg_l[3] - 14,
        "parts": parts,
    }
    (out / f"{a.name}.rig.json").write_text(json.dumps(rig, indent=2))
    print(json.dumps({"parts": len(parts), "stand_px": stand_px, "px_per_m": rig["px_per_m"]}))


if __name__ == "__main__":
    main()
