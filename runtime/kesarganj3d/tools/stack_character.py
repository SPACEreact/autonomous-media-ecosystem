"""Carve a rigged sprite-stack character from a turnaround sheet.

Input: a green-screen sheet with four figures in a row: FRONT, 3/4, SIDE (facing
right), BACK, all the same height (out/world/codex/*_sheet.png).
The front, side and back silhouettes are intersected into a voxel visual hull,
coloured from whichever view faces each surface, quantised to a small palette,
and split into rig parts (head, torso, arms, forearms, legs) using fractions in
a spec. Outputs:
  NAME.stack.png   classic sprite-stack strip: horizontal top-down slices, feet left
  NAME.vox.json    palette + per-part surface voxels + joints, for voxel.js

Usage: python stack_character.py SHEET.png OUT_DIR NAME [--height 96] [--spec spec.json]
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

# Fractions of the FRONT figure box (x from its left, y from its top).
DEFAULT_SPEC = {
    "neck": 0.174, "shoulder": 0.205, "elbow": 0.37, "hand": 0.61, "hem": 0.682,
    "hip": 0.50, "arm_l": 0.196, "arm_r": 0.826, "leg_split": 0.473,
    "arm_depth": 1.0, "height_m": 1.72, "colors": 40,
    # crisp pixel-art face stamped over the front view (fractions of the front box);
    # set "face": null to keep the sheet's own painted face
    "face": {"brow_y": 0.074, "eye_y": 0.087, "eye_x": [0.448, 0.579], "mouth_y": 0.123,
             "mouth_x": 0.5135, "mouth_w": 3, "eye": [26, 16, 14], "brow": [70, 58, 54],
             "lip": [92, 48, 40]},
    # rows below this fraction (sandals, feet) keep their dark straps
    "despeckle_until": 0.93,
}


def key(img):
    a = np.asarray(img.convert("RGB")).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return a, ~((g > 110) & (g > r + 35) & (g > b + 35))


def figures(mask):
    cols = mask.sum(0) > 0
    runs, s = [], None
    for x, c in enumerate(cols):
        if c and s is None:
            s = x
        if not c and s is not None:
            runs.append((s, x)); s = None
    if s is not None:
        runs.append((s, len(cols)))
    runs = [r for r in runs if r[1] - r[0] > 40]
    if len(runs) != 4:
        raise SystemExit(f"expected 4 figures, found {len(runs)}")
    boxes = []
    for a, b in runs:
        ys = np.where(mask[:, a:b].any(1))[0]
        boxes.append((a, ys.min(), b, ys.max() + 1))
    return boxes


def view(rgb, mask, box, H, erode=11):
    """Crop a figure, peel off its dark outline, resample to 2H tall (for a 2x2
    mode downsample later). Returns rgb2, mask2 at 2x and the H-tall mask."""
    x0, y0, x1, y1 = box
    s = H / (y1 - y0)
    w = max(1, round((x1 - x0) * s))
    m_full = Image.fromarray((mask[y0:y1, x0:x1] * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(erode))
    crop = Image.fromarray(np.dstack([rgb[y0:y1, x0:x1], np.asarray(m_full)]).astype(np.uint8))
    small = crop.resize((w * 2, H * 2), Image.BOX)
    a = np.asarray(small).astype(float)
    m2 = a[..., 3] > 110
    rgb2 = np.clip(np.where(m2[..., None], a[..., :3] * 255 / np.maximum(a[..., 3:4], 1), 0), 0, 255)
    m = m2.reshape(H, 2, w, 2).sum((1, 3)) >= 2
    return rgb2, m2, m


def block_mode(idx2):
    """2x2 majority of palette indices, ignoring -1 (empty)."""
    H, W = idx2.shape[0] // 2, idx2.shape[1] // 2
    v = idx2.reshape(H, 2, W, 2).transpose(0, 2, 1, 3).reshape(H, W, 4)
    cnt = np.stack([((v == v[..., k:k + 1]) & (v >= 0)).sum(-1) * (v[..., k] >= 0) for k in range(4)], -1)
    return np.take_along_axis(v, cnt.argmax(-1)[..., None], -1)[..., 0]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("sheet"); ap.add_argument("out"); ap.add_argument("name")
    ap.add_argument("--height", type=int, default=96)
    ap.add_argument("--spec")
    a = ap.parse_args()
    spec = dict(DEFAULT_SPEC)
    if a.spec:
        spec.update(json.loads(Path(a.spec).read_text()))
    H = a.height
    rgb, mask = key(Image.open(a.sheet))
    fb, _, sb, bb = figures(mask)
    F2, F2m, Fm = view(rgb, mask, fb, H)
    S2, S2m, Sm = view(rgb, mask, sb, H)
    B2, B2m, Bm = view(rgb, mask, bb, H)
    Wx, Dz = Fm.shape[1], Sm.shape[1]
    # back view is seen from behind: mirror it onto the front's x axis, matched in width
    Bimg = Image.fromarray(np.dstack([B2, B2m * 255]).astype(np.uint8)).transpose(Image.FLIP_LEFT_RIGHT).resize((Wx * 2, H * 2), Image.NEAREST)
    Ba = np.asarray(Bimg).astype(float); B2, B2m = Ba[..., :3], Ba[..., 3] > 0
    Bm = B2m.reshape(H, 2, Wx, 2).sum((1, 3)) >= 2

    # grid index: [y from top, x, z]; z = side image column (front of body is +z, image right)
    hull = Fm[:, :, None] & Sm[:, None, :] & (Fm | Bm)[:, :, None]
    yy = np.arange(H)[:, None]
    xx = np.arange(Wx)[None, :]
    f = lambda k: int(round(spec[k] * H))
    armzone = (yy >= f("shoulder")) & (yy < f("hand"))
    arm_l = armzone & (xx < spec["arm_l"] * Wx)
    arm_r = armzone & (xx >= spec["arm_r"] * Wx)
    # arms: round cross-section around the body's mid depth instead of a full-depth slab
    zc = np.array([np.where(Sm[y])[0].mean() if Sm[y].any() else Dz / 2 for y in range(H)])
    for arm in (arm_l, arm_r):
        for y in range(H):
            xs = np.where(arm[y] & Fm[y])[0]
            if len(xs) == 0:
                continue
            half = max(1.5, (xs.max() - xs.min() + 1) / 2 * spec["arm_depth"])
            z = np.arange(Dz)
            keep = np.abs(z - zc[y]) <= half
            hull[y, xs, :] &= keep[None, :]

    # part labels in front projection
    labels = np.full((H, Wx), "torso", dtype=object)
    labels[yy[:, 0] < f("neck"), :] = "head"
    upper = (yy < f("elbow"))
    labels[arm_l & upper] = "upper_arm_r"     # image left is the character's right
    labels[arm_l & ~upper] = "forearm_r"
    labels[arm_r & upper] = "upper_arm_l"
    labels[arm_r & ~upper] = "forearm_l"
    below = (yy >= f("hem")) & ~(arm_l | arm_r)       # a tucked shirt puts the legs beside the hands
    legs = np.broadcast_to(np.where(xx < spec["leg_split"] * Wx, "leg_r", "leg_l"), (H, Wx))
    labels[below] = legs[below]

    # one shared palette for all views, then a 3x3 mode filter per view so colour
    # comes in clean pixel-art clusters instead of cloth-weave noise
    allpx = np.concatenate([F2[F2m], S2[S2m], B2[B2m]]).astype(np.uint8)
    pal_img = Image.fromarray(allpx.reshape(-1, 1, 3)).quantize(colors=spec["colors"], method=Image.Quantize.MEDIANCUT)
    palette = np.array(pal_img.getpalette()[: spec["colors"] * 3]).reshape(-1, 3)

    plum = palette @ np.array([0.3, 0.59, 0.11])
    near_pal = lambda rgb: int(np.argmin(((palette - np.array(rgb)) ** 2).sum(1)))

    def fill(idx, bad):
        """Replace bad cells with the nearest good cell's colour."""
        if (~bad).any():
            near = ndimage.distance_transform_edt(bad, return_distances=False, return_indices=True)
            idx = idx[near[0], near[1]]
        return idx

    def index(view_rgb2, view_m2, view_m):
        im = Image.fromarray(view_rgb2.astype(np.uint8)).quantize(palette=pal_img, dither=Image.Dither.NONE)
        im = im.filter(ImageFilter.ModeFilter(3))
        idx = block_mode(np.where(view_m2, np.asarray(im).astype(int), -1))
        # holes inside the silhouette take the nearest real colour, never a default index
        idx = fill(idx, idx < 0)
        # ink: the sheet's line art (arm hair strokes, fold and contour lines) reads as
        # dark specks once wrapped on voxels. Drop anything much darker than its 5x5
        # neighbourhood, or near black, and let the surrounding colour flow in.
        L = plum[idx]
        ink = (L < 0.62 * ndimage.median_filter(L, 5)) | (L < 38)
        ink[int(spec["despeckle_until"] * H):] = False
        if spec.get("face"):
            ink[:int(round(spec["face"]["brow_y"] * H)) - 1] = False   # hair keeps its dark strands
        idx = fill(idx, ink & view_m)
        return np.where(view_m, idx, -1)
    Fi, Si, Bi = index(F2, F2m, Fm), index(S2, S2m, Sm), index(B2, B2m, Bm)

    # pixel-art face: at character scale the painted eyes are ~2 voxels and blur
    # into the skin, so stamp hard features (brows, eyes, lip line) on the front view
    face = spec.get("face")
    if face:
        ey, by, my = (int(round(face[k] * H)) for k in ("eye_y", "brow_y", "mouth_y"))
        by = min(by, ey - 2)
        eyes = [int(round(fx * Wx - 0.5)) for fx in face["eye_x"]]
        skin = int(np.bincount(Fi[ey + 1:ey + 3, eyes[0]:eyes[1] + 1].ravel()[Fi[ey + 1:ey + 3, eyes[0]:eyes[1] + 1].ravel() >= 0]).argmax())
        band = Fi[by - 1:ey + 2, eyes[0] - 2:eyes[1] + 4]       # brow-to-cheek band, wiped to skin
        band[band >= 0] = skin
        ce, cb, cl = near_pal(face["eye"]), near_pal(face["brow"]), near_pal(face["lip"])
        for k, ex in enumerate(eyes):
            out_ = -1 if k == 0 else 1                       # brows reach toward the temples
            Fi[ey, ex:ex + 2] = ce
            Fi[by, min(ex, ex + out_):min(ex, ex + out_) + 3] = cb
        mx = int(round(face["mouth_x"] * Wx - 0.5)); mw = face["mouth_w"]
        Fi[my, mx - mw // 2:mx - mw // 2 + mw] = cl          # nose, moustache and beard stay from the sheet
        if face.get("glasses"):
            # thin round rims: a 4x3 ring with open corners round each eye, bridge between
            cg = near_pal(face["glasses"])
            for ex in eyes:
                Fi[ey - 1, ex:ex + 2] = Fi[ey + 1, ex:ex + 2] = cg
                Fi[ey, ex - 1] = Fi[ey, ex + 2] = cg
            Fi[ey, eyes[0] + 3:eyes[1] - 1] = cg

    # colour: front for +z faces, back for -z, side view for +-x, front for tops
    filled = hull
    pad = np.pad(filled, 1)
    ex = lambda dy, dx, dz: ~pad[1 + dy:1 + dy + H, 1 + dx:1 + dx + Wx, 1 + dz:1 + dz + Dz]
    front, back = ex(0, 0, 1) & filled, ex(0, 0, -1) & filled
    side = (ex(0, 1, 0) | ex(0, -1, 0)) & filled
    top = (ex(-1, 0, 0) | ex(1, 0, 0)) & filled
    surface = front | back | side | top
    # pick the source view per voxel from a smoothed surface normal, not from which
    # cube faces happen to be exposed (stair-steps would grab the side view's outline)
    sm = ndimage.gaussian_filter(filled.astype(float), 1.6)
    gy, gx, gz = np.gradient(sm)                       # pointing inward; outward = minus
    nx, nz = -gx, -gz
    sidei = np.broadcast_to(Si[:, None, :], (H, Wx, Dz))
    backi = np.broadcast_to(Bi[:, :, None], (H, Wx, Dz))
    fronti = np.broadcast_to(Fi[:, :, None], (H, Wx, Dz))
    ci = np.where(nz >= 0, fronti, backi)
    ci = np.where((np.abs(nx) > np.abs(nz) * 1.3) & (sidei >= 0), sidei, ci)
    ci = np.where(ci < 0, fronti, ci)
    ci = np.maximum(ci, 0)
    idx = ci[surface]

    vox = 1.0 / H * spec["height_m"]
    coords = np.argwhere(surface)            # (y_top, x, z)
    parts = {}
    for (y, x, z), c in zip(coords, idx):
        p = labels[y, x]
        parts.setdefault(p, []).append([int(x), int(H - 1 - y), int(z), int(c)])

    # joints in voxel coords (x, y up from soles, z)
    def colmid(lo, hi):
        xs = np.where(Fm[lo:hi].any(0))[0]; return float((xs.min() + xs.max() + 1) / 2)
    cx = Wx / 2
    zmid = float(zc[f("shoulder"):f("hem")].mean())
    up = lambda k: float(H - spec[k] * H)
    xl, xr = spec["arm_l"] * Wx, spec["arm_r"] * Wx
    ar = colmid(f("elbow"), f("hand"))
    joints = {
        "torso": {"parent": None, "at": [cx, up("hip"), zmid]},
        "head": {"parent": "torso", "at": [cx, up("neck"), zmid]},
        "upper_arm_r": {"parent": "torso", "at": [xl - 1.5, up("shoulder") - 1.5, zmid]},
        "upper_arm_l": {"parent": "torso", "at": [xr + 1.5, up("shoulder") - 1.5, zmid]},
        "forearm_r": {"parent": "upper_arm_r", "at": [xl * 0.5, up("elbow"), zmid]},
        "forearm_l": {"parent": "upper_arm_l", "at": [xr + (Wx - xr) * 0.5, up("elbow"), zmid]},
        "leg_r": {"parent": "torso", "at": [spec["leg_split"] * Wx * 0.62, up("hip"), zmid]},
        "leg_l": {"parent": "torso", "at": [Wx - (Wx - spec["leg_split"] * Wx) * 0.62, up("hip"), zmid]},
    }
    if spec.get("knee"):                         # visible thighs (trousers, jeans): explicit knee height
        for leg in ("leg_r", "leg_l"):
            joints[leg]["knee"] = round(up("knee"))
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    doc = {"name": a.name, "voxel_m": vox, "size": [Wx, H, Dz], "palette": palette.tolist(),
           "joints": joints, "parts": parts}
    if face:
        # anchors for blinks and visemes in voxel.js: [x, y up, z of the front surface + 1]
        zf = lambda y, x: int(np.where(surface[y, x])[0].max()) + 1
        x0m = mx - mw // 2
        doc["face"] = {"eyes": [[ex, H - 1 - ey, max(zf(ey, ex), zf(ey, ex + 1))] for ex in eyes], "eye_w": 2,
                       "mouth": [x0m, H - 1 - my, max(zf(my, x) for x in range(x0m, x0m + mw))], "mouth_w": mw,
                       "skin": skin, "lip": cl, "eye": ce}
    (out / f"{a.name}.vox.json").write_text(json.dumps(doc, separators=(",", ":")))

    # sprite-stack strip: slice i = horizontal cross-section at height i (feet first), x across, z down
    strip = np.zeros((Dz, Wx * H, 4), np.uint8)
    pal_full = np.zeros((H, Wx, Dz), int) - 1
    for (y, x, z), c in zip(coords, idx):
        pal_full[y, x, z] = c
    for i in range(H):
        y = H - 1 - i
        sl = pal_full[y].T[::-1]                       # rows: z (front at bottom), cols: x
        m = sl >= 0
        strip[:, i * Wx:(i + 1) * Wx, :3][m] = palette[sl[m]]
        strip[:, i * Wx:(i + 1) * Wx, 3][m] = 255
    Image.fromarray(strip, "RGBA").save(out / f"{a.name}.stack.png")
    print(json.dumps({"voxels": int(len(coords)), "size": [Wx, H, Dz], "parts": {k: len(v) for k, v in parts.items()}}))


if __name__ == "__main__":
    main()
