"""Build the four cast as detailed 3D humans on the MakeHuman CC0 base (no Blender).

MakeHuman's base mesh, 163-bone rig and weights, macro targets (gender, age, muscle, weight,
African/Asian/Caucasian mix) and expression units are CC0 (makehumancommunity/makehuman). For each
character this script:
  - shapes the base: gender, age, build and a South Asian mix, scaled to the voxel rig's height,
  - poses arms and legs down to the voxel rig's rest pose (linear blend skinning), so the existing
    puppet brain in cast3d.js drives it unchanged,
  - colours it from the character's voxel carve: skin tone, lips, brows, moustache or beard, and
    dresses it with MakeHuman's fitted helper layers (tights -> clothes, skirt -> kurta hem, cap ->
    hair), keeping only the parts the design actually covers,
  - fits MakeHuman's high-poly eyes with their eye texture (crisp iris and pupil),
  - stores 16 expression units as sparse morph targets (blink per eye, squint, brows up/down/inner,
    mouth open, smile, pursing, retraction, frown), then writes a skinned GLB.

Usage: python build_cast.py MH_DIR RIG_DIR OUT_DIR [--only NAME]
  MH_DIR holds base.obj, default.mhskel, default_weights.mhw, high-poly.obj/.mhclo, brown_eye.png
  and targets/ (macrodetails + expr_{african,asian,caucasian}/), all from makehuman/data.
"""
import base64
import json
import math
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

MH, RIG, OUT = (Path(a) for a in sys.argv[1:4])
EYE_UV_RAW = '--eye-raw' in sys.argv
ONLY = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
OUT.mkdir(parents=True, exist_ok=True)

# what they wear: sleeves short | elbow | long, skirt = a hem below the hips (kurta), colours come from the carve
OUTFIT = {
    'kabir':  dict(sleeves='elbow', skirt=True),
    'rhea':   dict(sleeves='short', skirt=False),
    'vikram': dict(sleeves='short', skirt=False),
    'aarav':  dict(sleeves='long', skirt=True),
}
# who they are: MakeHuman macro values (age in years) and ethnicity mix
CAST = {
    'kabir':  dict(hair='short', facial='moustache', gender=1.0, age=46, muscle=0.45, weight=0.70, race=dict(caucasian=0.50, african=0.38, asian=0.12)),
    'rhea':   dict(hair='long', facial=None, gender=0.0, age=25, muscle=0.48, weight=0.44, race=dict(caucasian=0.58, african=0.27, asian=0.15)),
    'vikram': dict(hair='short', facial='stubble', gender=1.0, age=33, muscle=0.62, weight=0.52, race=dict(caucasian=0.55, african=0.33, asian=0.12)),
    'aarav':  dict(hair='short', facial=None, gender=1.0, age=23, muscle=0.46, weight=0.40, race=dict(caucasian=0.52, african=0.34, asian=0.14)),
}
EXPR = ['eye-left-closure', 'eye-right-closure', 'eye-left-slit', 'eye-right-slit', 'eyebrows-left-up', 'eyebrows-right-up',
        'eyebrows-left-down', 'eyebrows-right-down', 'eyebrows-left-inner-up', 'eyebrows-right-inner-up', 'mouth-open',
        'mouth-corner-puller', 'mouth-pursing', 'mouth-retraction', 'mouth-depression', 'mouth-upward-retraction']
KEEP = ('body', 'helper-tights', 'helper-skirt', 'helper-hair', 'helper-upper-teeth', 'helper-lower-teeth', 'helper-tongue',
        'helper-l-eyelashes-1', 'helper-l-eyelashes-2', 'helper-r-eyelashes-1', 'helper-r-eyelashes-2')


def srgb2lin(c):
    c = np.asarray(c, dtype=np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


# ------------------------------------------------------------------ MakeHuman data
def load_obj(p):
    V, VT, faces = [], [], []
    g = None
    for line in open(p):
        if line.startswith('v '):
            V.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('vt '):
            VT.append([float(x) for x in line.split()[1:3]])
        elif line.startswith('g '):
            g = line.split()[1]
        elif line.startswith('f '):
            idx = [w.split('/') for w in line.split()[1:]]
            faces.append((g, [int(a[0]) - 1 for a in idx], [int(a[1]) - 1 if len(a) > 1 and a[1] else -1 for a in idx]))
    return np.array(V), np.array(VT) if VT else None, faces


def load_target(p):
    d = {}
    for line in open(p):
        if line[:1].isdigit():
            a = line.split()
            d[int(a[0])] = (float(a[1]), float(a[2]), float(a[3]))
    return d


def add_target(V, t, w):
    if w == 0 or not t:
        return
    idx = np.fromiter(t.keys(), dtype=np.int64)
    V[idx] += w * np.array(list(t.values()))


def split3(v):
    """MakeHuman macro weights: value 0..1 -> (min, average, max)."""
    return (max(0.0, (0.5 - v) * 2), 1 - abs(v - 0.5) * 2, max(0.0, (v - 0.5) * 2))


BASE_V, BASE_VT, FACES = load_obj(MH / 'base.obj')
SKEL = json.load(open(MH / 'default.mhskel'))
WRAW = json.load(open(MH / 'default_weights.mhw'))['weights']
BONES = list(SKEL['bones'])
BI = {b: i for i, b in enumerate(BONES)}
NV, NB = len(BASE_V), len(BONES)
W = np.zeros((NV, NB), dtype=np.float32)
for b, lst in WRAW.items():
    for vi, w in lst:
        W[vi, BI[b]] = w
W /= np.maximum(W.sum(1, keepdims=True), 1e-8)
PARENT = [BI[SKEL['bones'][b]['parent']] if SKEL['bones'][b]['parent'] else -1 for b in BONES]
DEPTH = []
for i in range(NB):
    d, p = 0, PARENT[i]
    while p >= 0:
        d, p = d + 1, PARENT[p]
    DEPTH.append(d)
TCACHE = {}


def T(name):
    if name not in TCACHE:
        p = MH / 'targets' / name
        TCACHE[name] = load_target(p) if p.exists() else {}
    return TCACHE[name]


def shaped(c):
    V = BASE_V.copy()
    gw = {'male': c['gender'], 'female': 1 - c['gender']}
    a = 0.5 + max(0, c['age'] - 25) / 130.0
    aw = {'young': 1 - (a - 0.5) * 2, 'old': (a - 0.5) * 2}
    mn, ma, mx = split3(c['muscle'])
    wn, wa, wx = split3(c['weight'])
    mw = {'minmuscle': mn, 'averagemuscle': ma, 'maxmuscle': mx}
    ww = {'minweight': wn, 'averageweight': wa, 'maxweight': wx}
    for g, gv in gw.items():
        for ag, av in aw.items():
            if gv * av == 0:
                continue
            for r, rv in c['race'].items():
                add_target(V, T(f'{r}-{g}-{ag}.target'), rv * gv * av)
            for m, mv in mw.items():
                for w, wv in ww.items():
                    add_target(V, T(f'universal-{g}-{ag}-{m}-{w}.target'), gv * av * mv * wv)
    return V


def joints(V):
    J = {k: V[v].mean(0) for k, v in SKEL['joints'].items()}
    H = np.array([J[SKEL['bones'][b]['head']] for b in BONES])
    Tl = np.array([J[SKEL['bones'][b]['tail']] for b in BONES])
    return H, Tl


def rot_between(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, cth = np.cross(a, b), float(np.dot(a, b))
    if np.linalg.norm(v) < 1e-8:
        return np.eye(3)
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k * (1 / (1 + cth))


def repose(V, H, deltas):
    """Linear blend skinning: deltas {bone: R} rotate each bone (and its children) about its head."""
    M = [None] * NB
    for i in sorted(range(NB), key=lambda i: DEPTH[i]):
        P = np.eye(4) if PARENT[i] < 0 else M[PARENT[i]]
        L = np.eye(4)
        if BONES[i] in deltas:
            R = deltas[BONES[i]]; h = H[i]
            L[:3, :3] = R; L[:3, 3] = h - R @ h
        M[i] = P @ L
    Ms = np.stack(M)                                   # NB x 4 x 4
    Vh = np.c_[V, np.ones(len(V))]
    out = np.einsum('vb,bij,vj->vi', W, Ms, Vh)[:, :3]
    Hn = np.array([(M[PARENT[i]] if PARENT[i] >= 0 else np.eye(4)) @ np.r_[H[i], 1] for i in range(NB)])[:, :3]
    return out, Hn, Ms


def fit_proxy(V, clo):
    """MakeHuman .mhclo fitting: each proxy vertex = barycentric on 3 base verts + scaled offset."""
    sc = {}
    lines = open(clo).read().split('\n')
    rows = []
    started = False
    for ln in lines:
        a = ln.split()
        if not a:
            continue
        if a[0] in ('x_scale', 'y_scale', 'z_scale'):
            ax = 'xyz'.index(a[0][0])
            sc[ax] = abs(V[int(a[1])][ax] - V[int(a[2])][ax]) / float(a[3])
        elif a[0] == 'verts':
            started = True
        elif started and len(a) == 9:
            rows.append([float(x) for x in a])
    rows = np.array(rows)
    i = rows[:, :3].astype(int)
    w = rows[:, 3:6]
    off = rows[:, 6:9] * np.array([sc.get(0, 1), sc.get(1, 1), sc.get(2, 1)])
    return (V[i] * w[:, :, None]).sum(1) + off, i, w


# ------------------------------------------------------------------ build one character
def build(name):
    c = CAST[name]
    doc = json.load(open(RIG / f'{name}.vox.json'))
    s, J, F = doc['voxel_m'], doc['joints'], doc['face']
    cx, cz = doc['size'][0] / 2, J['torso']['at'][2]
    pal = np.array(doc['palette'], dtype=np.float64) / 255.0
    vox = np.array([v for part in doc['parts'].values() for v in part], dtype=np.float64)
    vpos = np.c_[(vox[:, 0] + 0.5 - cx) * s, (vox[:, 1] + 0.5) * s, (vox[:, 2] + 0.5 - cz) * s]
    vcol = pal[vox[:, 3].astype(int)]
    vtree = cKDTree(vpos)
    height = (vox[:, 1].max() + 1) * s

    # 1. shape, expressions blended by ethnicity
    V0 = shaped(c)
    E = {}
    for e in EXPR:
        d = np.zeros_like(V0)
        for r, rv in c['race'].items():
            add_target(d, T(f'expr_{r}/{e}.target'), rv)
        E[e] = d
    # 2. MakeHuman units (dm) -> metres at the rig's height, feet on the ground, pelvis at x=z=0
    body_idx = sorted({v for g, f, _ in FACES if g == 'body' for v in f})
    ymin, ymax = V0[body_idx, 1].min(), V0[body_idx, 1].max()
    k = height / (ymax - ymin)
    H0, _ = joints(V0)
    root = H0[BI['root']]
    V = (V0 - [root[0], ymin, root[2]]) * k
    E = {e: d * k for e, d in E.items()}
    H, Tl = joints(V)

    # 3. arms and legs down to the voxel rest pose
    def vdir(a, b):
        return (np.array(b) - np.array(a)) * s
    deltas = {}
    for side, S in (('l', 'L'), ('r', 'R')):
        ua, fa = np.array(J[f'upper_arm_{side}']['at']), np.array(J[f'forearm_{side}']['at'])
        fv = np.array([v for v in doc['parts'].get(f'forearm_{side}', [])])
        tip = np.r_[fa[0], fv[:, 1].min() if len(fv) else fa[1] - 20, fa[2]]
        R1 = rot_between(H[BI[f'lowerarm01.{S}']] - H[BI[f'upperarm01.{S}']], vdir(ua, fa))
        deltas[f'upperarm01.{S}'] = R1
        Vt, Ht, _ = repose(V, H, deltas)
        R2 = rot_between(Ht[BI[f'wrist.{S}']] - Ht[BI[f'lowerarm01.{S}']], vdir(fa, tip))
        deltas[f'lowerarm01.{S}'] = R2
        hip = np.array(J[f'leg_{side}']['at']); lv = np.array(doc['parts'][f'leg_{side}'])
        R3 = rot_between(H[BI[f'foot.{S}']] - H[BI[f'upperleg01.{S}']], np.array([lv[:, 0].mean() + 0.5 - hip[0], -hip[1], 0.0]) * s)
        deltas[f'upperleg01.{S}'] = R3
    V, H, Ms = repose(V, H, deltas)
    # expression deltas follow the head (no rotation there), arms untouched by them

    # 4. align to the voxel carve for colour sampling (x/z centre of the torso band)
    band = (V[:, 1] > height * 0.45) & (V[:, 1] < height * 0.7)
    vb = (vpos[:, 1] > height * 0.45) & (vpos[:, 1] < height * 0.7)
    shift = np.r_[vpos[vb, 0].mean() - V[band, 0].mean(), 0, (vpos[vb, 2].max() - V[band, 2].max())]
    def sample(P, r=0.06):
        d, i = vtree.query(P + shift, distance_upper_bound=r)
        ok = np.isfinite(d)
        col = np.zeros((len(P), 3)); col[ok] = vcol[i[ok]]
        return col, ok, d

    skin = pal[F['skin']]
    lip = pal[F['lip']]
    def lum(x):
        return x @ [0.299, 0.587, 0.114]
    hair_col = vcol[vpos[:, 1] > vpos[:, 1].max() - 3 * s].mean(0)
    def is_skin(col):
        return np.linalg.norm(col - skin, axis=-1) < 0.16

    # 5. per-vertex colours on the body: skin, lips, brows, eyelid definition, facial hair
    col = np.tile(skin * 0.98, (NV, 1))
    mag = {e: np.linalg.norm(d, axis=1) for e, d in E.items()}
    head_y = H[BI['head'], 1]
    def norm01(x):
        return x / max(x.max(), 1e-9)
    # landmarks: eyes from the eye bones, lips from the lip ring, nose tip from the face profile
    eL, eR = H[BI['eye.L']], H[BI['eye.R']]
    eye_y, eye_z = (eL[1] + eR[1]) / 2, (eL[2] + eR[2]) / 2
    front = V[:, 2] > eye_z - 0.035
    lipm = norm01(mag['mouth-pursing']) * front
    lips = lipm > 0.7
    col = np.where(lips[:, None], lip * 0.55 + skin * 0.45, col)
    lp = V[lips]
    mouth_w = (lp[:, 0].max() - lp[:, 0].min()) / 2 if len(lp) else 0.025
    lip_top = lp[:, 1].max() if len(lp) else eye_y - 0.07
    lip_bot = lp[:, 1].min() if len(lp) else eye_y - 0.09
    # brows: a band just above each eye
    for e in (eL, eR):
        dx = np.abs(V[:, 0] - e[0])
        band = front & (V[:, 1] > e[1] + 0.015) & (V[:, 1] < e[1] + 0.023 - dx * 0.15) & (dx < 0.024) & (np.abs(V[:, 0]) > 0.011) & (V[:, 2] > e[2] - 0.005)
        col = np.where(band[:, None], hair_col * 0.7, col)
        lid = front & (np.hypot(V[:, 0] - e[0], (V[:, 1] - e[1]) * 1.6) < 0.02) & (V[:, 1] > e[1] + 0.004)
        col = np.where(lid[:, None], col * 0.86, col)       # lid crease, so eyes read at low resolution
    # facial hair from the character sheet
    if c.get('facial') == 'moustache':
        must = front & ~lips & (V[:, 1] > lip_top - 0.002) & (V[:, 1] < lip_top + 0.011) & (np.abs(V[:, 0]) < mouth_w * 1.0) & (V[:, 2] > lp[:, 2].min() - 0.01)
        col = np.where(must[:, None], hair_col * 0.65, col)
    if c.get('facial') == 'stubble':
        jaw = front & ~lips & (V[:, 1] < lip_bot + 0.004) & (V[:, 1] > H[BI['neck03'], 1] + 0.02) & (np.abs(V[:, 0]) < 0.06)
        col = np.where(jaw[:, None], col * 0.8 + hair_col * 0.2, col)
        must = front & ~lips & (V[:, 1] > lip_top - 0.002) & (V[:, 1] < lip_top + 0.011) & (np.abs(V[:, 0]) < mouth_w * 1.05)
        col = np.where(must[:, None], col * 0.75 + hair_col * 0.25, col)

    # 6. geometry by layer
    parts = {}
    for g, f, ft in FACES:
        if g in KEEP:
            parts.setdefault(g, []).append((f, ft))
    def tris(lst):
        out = []
        for f, _ in lst:
            for j in range(1, len(f) - 1):
                out.append((f[0], f[j], f[j + 1]))
        return np.array(out, dtype=np.int64)
    layers = {}
    layers['body'] = tris(parts['body']) if 'body' in parts else None
    face_extra = []
    for g in ('helper-upper-teeth', 'helper-lower-teeth', 'helper-tongue', 'helper-l-eyelashes-1', 'helper-l-eyelashes-2', 'helper-r-eyelashes-1', 'helper-r-eyelashes-2'):
        if g in parts:
            t = tris(parts[g]); face_extra.append(t)
            vs = np.unique(t)
            col[vs] = [0.92, 0.9, 0.84] if 'teeth' in g else ([0.45, 0.16, 0.16] if 'tongue' in g else [0.16, 0.11, 0.08])
    # clothes: tights where the design is not skin, skirt where the carve fills the gap between the legs
    vn = vertex_normals(V, np.vstack([tris(parts[g]) for g in parts]))
    cloth = []
    o = OUTFIT[name]
    def med(m):
        return np.median(vcol[m], axis=0) if m.sum() else skin
    pv = {k: np.array(v, dtype=np.float64) for k, v in doc['parts'].items()}
    hip_vy = J['leg_l']['at'][1]
    torso = pv['torso']; chest = torso[(torso[:, 1] > hip_vy + 8) & (torso[:, 1] < J['head']['at'][1] - 8)]
    top_col = np.median(pal[chest[:, 3].astype(int)], axis=0) if len(chest) else skin
    legs = np.vstack([pv['leg_l'], pv['leg_r']])
    thigh = legs[(legs[:, 1] > hip_vy * 0.35) & (legs[:, 1] < hip_vy * 0.9)]
    low_col = np.median(pal[thigh[:, 3].astype(int)], axis=0) if len(thigh) else top_col
    shoe_col = np.median(pal[legs[legs[:, 1] < 3][:, 3].astype(int)], axis=0)
    # a garment close to skin tone would read as bare skin: lift tops toward off-white, deepen bottoms
    if np.linalg.norm(top_col - skin) < 0.28:
        top_col = top_col * 0.25 + np.array([0.95, 0.93, 0.86]) * 0.75
    if np.linalg.norm(low_col - skin) < 0.28:
        low_col = low_col * 0.62
    top = np.argmax(W, axis=1)
    bname = np.array(BONES)[top]
    is_ = lambda *keys: np.array([any(k in b for k in keys) for b in bname])
    arm_up, arm_lo, hand = is_('upperarm', 'shoulder', 'clavicle'), is_('lowerarm'), is_('wrist', 'finger', 'metacarpal')
    leg, foot = is_('upperleg', 'lowerleg', 'pelvis'), is_('foot', 'toe')
    neck_y = H[BI['neck03'], 1]
    torso_m = ~arm_up & ~arm_lo & ~hand & ~foot & (V[:, 1] < neck_y - 0.035)
    # sleeve length along the arm from the shoulder joint
    def along(S):
        a0, a1, a2 = H[BI[f'upperarm01.{S}']], H[BI[f'lowerarm01.{S}']], H[BI[f'wrist.{S}']]
        d1 = np.linalg.norm(a1 - a0); d2 = np.linalg.norm(a2 - a1)
        t = np.where(np.linalg.norm(V - a0, axis=1) < d1, np.linalg.norm(V - a0, axis=1) / (d1 + d2), (d1 + np.linalg.norm(V - a1, axis=1)) / (d1 + d2))
        return t
    reach = {'short': 0.32, 'elbow': 0.55, 'long': 0.93}[o['sleeves']]
    sideL = V[:, 0] > 0
    t_arm = np.where(sideL, along('L'), along('R'))
    sleeve = (arm_up | arm_lo) & (t_arm < reach)
    if 'helper-tights' in parts:
        t = tris(parts['helper-tights'])
        covered = torso_m | sleeve | (arm_up & (V[:, 1] > neck_y - 0.12)) | leg | foot
        kt = t[covered[t].all(1)]
        vs = np.unique(kt)
        col[vs] = np.where((leg | (V[:, 1] < H[BI['pelvis.L'], 1] - 0.02))[vs, None], low_col, top_col)
        col[vs] = np.where(foot[vs, None], shoe_col, col[vs])
        cloth.append(kt)
    if o['skirt'] and 'helper-skirt' in parts:
        t = tris(parts['helper-skirt'])
        knee = (H[BI['lowerleg01.L'], 1] + H[BI['lowerleg01.R'], 1]) / 2 + 0.06
        t = t[(V[t, 1] > knee).all(1)]                 # kurta hem just above the knee, the pajama shows below
        col[np.unique(t)] = top_col
        cloth.append(t)
    bt = layers['body']
    scalp = (V[:, 1] > eye_y + 0.03) & ~((V[:, 2] > eye_z - 0.03) & (V[:, 1] < eye_y + 0.062))
    scalp |= (V[:, 1] > eye_y - 0.035) & (V[:, 2] < eye_z - 0.07) & (V[:, 1] > H[BI['neck03'], 1] + 0.02)
    st = bt[scalp[bt].all(1)]
    hair_shell = None
    if len(st):                                     # a cap copied from the scalp, pushed out: short hair with volume
        hv = np.unique(st)
        hair_shell = (st, hv)
        col[hv] = col[hv] * 0.35 + hair_col * 0.65  # scalp under the cap reads as hair at the hairline
    if c.get('hair') == 'long' and 'helper-hair' in parts:
        t = tris(parts['helper-hair'])
        hc, hok, _ = sample(V, 0.05)
        keep = (V[:, 1] > H[BI['neck03'], 1] - 0.16) & ~((V[:, 2] > eye_z - 0.01) & (V[:, 1] < eye_y + 0.05))
        kt = t[keep[t].all(1)]
        if len(kt):
            col[np.unique(kt)] = hair_col
            cloth.append(kt)
    # push cloth and hair just outside the skin so they never z-fight
    Vc = V.copy()
    skirt_vs = set(np.unique(cloth[-1]).tolist()) if (o['skirt'] and 'helper-skirt' in parts) else set()
    for t in cloth:
        vs = np.unique(t); Vc[vs] += vn[vs] * 0.006
    if skirt_vs:                                    # the hem layer sits over the trousers, not inside them
        sv = np.array(sorted(skirt_vs)); Vc[sv] += vn[sv] * 0.014
    if hair_shell is not None:                      # the cap: its own copy of the scalp vertices, 9 mm out
        st, hv = hair_shell
        base = len(Vc)
        remap = {v: base + j for j, v in enumerate(hv)}
        Vc = np.vstack([Vc, V[hv] + vn[hv] * 0.009])
        col = np.vstack([col, np.tile(hair_col, (len(hv), 1))])
        Wc = np.vstack([W, W[hv]])
        cloth.append(np.vectorize(remap.get)(st))
    else:
        Wc = W

    # 7. high-poly eyes with their texture
    EV, eidx, ew = fit_proxy(V, MH / 'high-poly.mhclo')
    eo_V, eo_VT, eo_F = load_obj(MH / 'high-poly.obj')
    eyeW = np.einsum('vk,vkb->vb', ew, W[eidx])
    etris, euv = [], []
    for g, f, ft in eo_F:
        for j in range(1, len(f) - 1):
            etris.append((f[0], f[j], f[j + 1])); euv.append((ft[0], ft[j], ft[j + 1]))
    etris, euv = np.array(etris), np.array(euv)
    # unweld by uv: one vertex per (pos, uv) corner pair
    corner_v, corner_t = etris.reshape(-1), euv.reshape(-1)
    key = corner_v * 100000 + corner_t
    uk, inv = np.unique(key, return_inverse=True)
    ev_pos = EV[uk // 100000]; ev_uv = eo_VT[uk % 100000]; ev_w = eyeW[uk // 100000]
    e_tris = inv.reshape(-1, 3)

    # 8. write GLB
    glb = GLB()
    nodes = [{'name': b, 'translation': [float(x) for x in H[i] - (H[PARENT[i]] if PARENT[i] >= 0 else 0)]} for i, b in enumerate(BONES)]
    for i in range(NB):
        if PARENT[i] >= 0:
            nodes[PARENT[i]].setdefault('children', []).append(i)
    ibm = np.zeros((NB, 16), dtype=np.float32)
    for i in range(NB):
        m = np.eye(4); m[:3, 3] = -H[i]; ibm[i] = m.T.reshape(-1)
    skin_acc = glb.accessor(ibm, 'MAT4')
    skin_def = {'joints': list(range(NB)), 'inverseBindMatrices': skin_acc, 'skeleton': BI['root']}

    def prim(Vp, tri, colors=None, uv=None, weights=None, morph=None, material=0):
        used = np.unique(tri)
        remap = -np.ones(int(tri.max()) + 1 if len(tri) else 1, dtype=np.int64); remap[used] = np.arange(len(used))
        P = Vp[used].astype(np.float32)
        N = vertex_normals(Vp, tri)[used].astype(np.float32)
        Wt = (weights if weights is not None else W)[used]
        top = np.argsort(-Wt, axis=1)[:, :4]
        tw = np.take_along_axis(Wt, top, 1); tw /= np.maximum(tw.sum(1, keepdims=True), 1e-8)
        attrs = {'POSITION': glb.accessor(P, 'VEC3', minmax=True), 'NORMAL': glb.accessor(N, 'VEC3'),
                 'JOINTS_0': glb.accessor(top.astype(np.uint16), 'VEC4', ctype=5123), 'WEIGHTS_0': glb.accessor(tw.astype(np.float32), 'VEC4')}
        if colors is not None:
            attrs['COLOR_0'] = glb.accessor(np.c_[srgb2lin(colors[used]) if colors.max() <= 1 else colors[used], np.ones(len(used))].astype(np.float32), 'VEC4')
        if uv is not None:
            attrs['TEXCOORD_0'] = glb.accessor(uv[used].astype(np.float32), 'VEC2')
        pr = {'attributes': attrs, 'indices': glb.accessor(remap[tri].astype(np.uint32).reshape(-1), 'SCALAR', ctype=5125, target=34963), 'material': material}
        if morph:
            pr['targets'] = []
            for e in EXPR:
                d = morph[e][used]
                nz = np.nonzero(np.abs(d).sum(1) > 1e-6)[0]
                pr['targets'].append({'POSITION': glb.sparse(len(used), nz.astype(np.uint32), d[nz].astype(np.float32))})
        return pr

    mats = [{'name': f'{name}_skin', 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': 0.6}},
            {'name': f'{name}_cloth', 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': 0.85}},
            {'name': f'{name}_eyes', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.25}}]
    face_tris = np.vstack([layers['body']] + face_extra)
    meshes = [{'name': f'{name}_body', 'primitives': [prim(V, face_tris, colors=col, morph=E, material=0)], 'extras': {'targetNames': EXPR}}]
    if cloth:
        meshes.append({'name': f'{name}_cloth', 'primitives': [prim(Vc, np.vstack(cloth), colors=col, weights=Wc, material=1)]})
    # UVs: each eyeball projected from the front (the gaze direction is +z)
    euv2 = np.zeros((len(ev_pos), 2))
    for e in (H[BI['eye.L']], H[BI['eye.R']]):
        m = np.linalg.norm(ev_pos[:, [0, 1]] - e[[0, 1]], axis=1) < 0.02
        sel = m & (np.abs(ev_pos[:, 0] - e[0]) < 0.02)
        r = np.percentile(np.linalg.norm(ev_pos[sel][:, [0, 1]] - e[[0, 1]], axis=1), 99) if sel.any() else 0.012
        euv2[sel] = 0.5 + (ev_pos[sel][:, [0, 1]] - e[[0, 1]]) / (2 * r) * [1, -1]
    meshes.append({'name': f'{name}_eyes', 'primitives': [prim(ev_pos, e_tris, uv=euv2, weights=ev_w, material=2)]})
    img = eye_texture(c.get('iris', (0.24, 0.14, 0.07)))
    import io
    buf = io.BytesIO(); img.save(buf, 'PNG')
    img_view = glb.view(buf.getvalue())
    mesh_nodes = []
    for mi, m in enumerate(meshes):
        nodes.append({'name': m['name'], 'mesh': mi, 'skin': 0}); mesh_nodes.append(len(nodes) - 1)
    root_node = {'name': f'{name}_3d', 'children': [BI['root']] + mesh_nodes}
    nodes.append(root_node)
    gltf = {'asset': {'version': '2.0', 'generator': 'kesarganj build_cast.py (MakeHuman CC0)'},
            'scene': 0, 'scenes': [{'nodes': [len(nodes) - 1]}], 'nodes': nodes, 'meshes': meshes, 'materials': mats,
            'skins': [skin_def], 'textures': [{'source': 0, 'sampler': 0}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}],
            'images': [{'bufferView': img_view, 'mimeType': 'image/png'}],
            'extras': {'cast': name, 'source': 'MakeHuman CC0 base, rig, targets and eyes'}}
    data = glb.write(gltf)
    (OUT / f'{name}.glb').write_bytes(data)
    (OUT / f'{name}.cast.json').write_text(json.dumps({'name': name, 'glb_base64': base64.b64encode(data).decode()}))
    nt = len(face_tris) + sum(len(t) for t in cloth) + len(e_tris)
    print(f'{name}: {nt} tris, {NB} bones, {len(EXPR)} expressions, {len(data) / 1e6:.2f} MB', flush=True)


def eye_texture(iris):
    """256x256 eye: off-white sclera with a faint vein tint, iris with radial fibres and a dark limbal ring,
    pupil, and a catch-light, so the eyes read even through the pixel pass."""
    n = 256; y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    r = np.hypot(x, y); a = np.arctan2(y, x)
    sclera = np.array([0.93, 0.9, 0.86]) - 0.06 * np.clip(r - 0.6, 0, 1)[..., None] * [0, 1, 1]
    img = np.broadcast_to(sclera, (n, n, 3)).copy() if sclera.ndim == 1 else sclera
    ir, pr = 0.36, 0.13
    fib = 0.85 + 0.15 * np.sin(a * 37) * np.cos(a * 13)
    irc = np.array(iris)[None, None] * (0.7 + 0.6 * (r / ir))[..., None] * fib[..., None]
    img = np.where((r < ir)[..., None], irc, img)
    img = np.where(((r > ir - 0.05) & (r < ir))[..., None], np.array(iris) * 0.35, img)
    img = np.where((r < pr)[..., None], 0.03, img)
    hl = np.hypot(x + 0.12, y + 0.14) < 0.06
    img = np.where(hl[..., None], 0.97, img)
    return Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))


def vertex_normals(V, tri):
    n = np.zeros_like(V)
    fn = np.cross(V[tri[:, 1]] - V[tri[:, 0]], V[tri[:, 2]] - V[tri[:, 0]])
    for j in range(3):
        np.add.at(n, tri[:, j], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


class GLB:
    def __init__(self):
        self.bin = bytearray(); self.views = []; self.accs = []

    def view(self, data, target=None):
        while len(self.bin) % 4:
            self.bin += b'\0'
        v = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(data)}
        if target:
            v['target'] = target
        self.bin += data; self.views.append(v)
        return len(self.views) - 1

    def accessor(self, arr, typ, ctype=5126, minmax=False, target=None):
        arr = np.ascontiguousarray(arr)
        a = {'bufferView': self.view(arr.tobytes(), target), 'componentType': ctype, 'count': int(arr.shape[0]), 'type': typ}
        if minmax:
            a['min'] = [float(x) for x in arr.min(0)]; a['max'] = [float(x) for x in arr.max(0)]
        self.accs.append(a)
        return len(self.accs) - 1

    def sparse(self, count, idx, vals):
        a = {'componentType': 5126, 'count': int(count), 'type': 'VEC3'}
        if len(idx):
            a['sparse'] = {'count': int(len(idx)), 'indices': {'bufferView': self.view(idx.tobytes()), 'componentType': 5125},
                           'values': {'bufferView': self.view(np.ascontiguousarray(vals).tobytes())}}
        self.accs.append(a)
        return len(self.accs) - 1

    def write(self, gltf):
        while len(self.bin) % 4:
            self.bin += b'\0'
        gltf['buffers'] = [{'byteLength': len(self.bin)}]; gltf['bufferViews'] = self.views; gltf['accessors'] = self.accs
        js = json.dumps(gltf, separators=(',', ':')).encode()
        js += b' ' * ((4 - len(js) % 4) % 4)
        total = 12 + 8 + len(js) + 8 + len(self.bin)
        return struct.pack('<III', 0x46546C67, 2, total) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(self.bin), 0x004E4942) + bytes(self.bin)


for n in CAST:
    if not ONLY or n == ONLY:
        build(n)
