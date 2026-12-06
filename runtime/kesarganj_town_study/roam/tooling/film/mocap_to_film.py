"""Convert an SMPL / SMPL-H / SMPL-X motion into a Kesarganj film mocap clip (film-mocap.mjs).

Inputs (any of):
  * a vset canonical .npz (poses, trans, J, parents, fps; z-up, grounded), e.g. from
    dark/vset `python -m vset.perform canon`, which already merges HY-Motion (text) and ExMR (video);
  * a raw SMPL-family .npz with `poses` (T, >=22*3) axis-angle and `trans` (T, 3), such as
    HY-Motion or AMASS output. Give `--up y|z` and, for exact proportions, `--model SMPLX_NEUTRAL.npz`
    (rest joints = J_regressor @ v_template); without it a generic adult rest skeleton is used.

Output: JSON with 22 body joints per frame (int16 mm) in the clip frame (z-up, frame 0 pelvis at
the origin, frame 0 facing +x) plus pelvis and head forward vectors (int8). With --module, several
clips are written as a packable script (FILM_MOCAP_BUILTIN) for film-mocap-clips.mjs.

  python mocap_to_film.py take.npz --name ramdin_bow --out ../../films/mocap/ramdin_bow.json
  python mocap_to_film.py a.npz b.npz --module ../../film-mocap-clips.mjs
"""
import argparse
import base64
import json
from pathlib import Path

import numpy as np

# SMPL body tree (first 22 joints are shared by SMPL, SMPL-H and SMPL-X)
PARENTS22 = np.array([-1, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 9, 12, 13, 14, 16, 17, 18, 19])
# generic adult rest skeleton, SMPL convention (y-up, facing +z), metres
_OFF = {1: [0.08, -0.08, 0], 2: [-0.08, -0.08, 0], 3: [0, 0.1, 0], 4: [0, -0.4, 0], 5: [0, -0.4, 0], 6: [0, 0.13, 0],
        7: [0, -0.42, 0], 8: [0, -0.42, 0], 9: [0, 0.13, 0], 10: [0, -0.06, 0.12], 11: [0, -0.06, 0.12], 12: [0, 0.2, 0],
        13: [0.08, 0.1, 0], 14: [-0.08, 0.1, 0], 15: [0, 0.1, 0], 16: [0.1, 0, 0], 17: [-0.1, 0, 0], 18: [0.27, 0, 0],
        19: [-0.27, 0, 0], 20: [0.25, 0, 0], 21: [-0.25, 0, 0]}
RX90 = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)   # y-up -> z-up


def default_rest():
    J = np.zeros((22, 3))
    J[0] = [0, 0.95, 0]
    for i in range(1, 22):
        J[i] = J[PARENTS22[i]] + _OFF[i]
    return J


def rodrigues(aa):
    aa = np.asarray(aa, np.float64)
    th = np.linalg.norm(aa, axis=-1, keepdims=True)
    k = aa / np.maximum(th, 1e-12)
    kx, ky, kz = k[..., 0], k[..., 1], k[..., 2]
    z = np.zeros_like(kx)
    K = np.stack([z, -kz, ky, kz, z, -kx, -ky, kx, z], -1).reshape(aa.shape[:-1] + (3, 3))
    s, c = np.sin(th)[..., None], np.cos(th)[..., None]
    return np.broadcast_to(np.eye(3), K.shape) + s * K + (1 - c) * (K @ K)


def fk(poses, J, parents):
    """poses (T,22,3) -> global rotations (T,22,3,3), joint positions (T,22,3) without trans."""
    R = rodrigues(poses)
    T = poses.shape[0]
    G = np.zeros((T, 22, 3, 3))
    P = np.zeros((T, 22, 3))
    for i in range(22):
        p = parents[i]
        if p < 0:
            G[:, i], P[:, i] = R[:, i], J[i]
        else:
            G[:, i] = G[:, p] @ R[:, i]
            P[:, i] = P[:, p] + np.einsum("tab,b->ta", G[:, p], J[i] - J[p])
    return G, P


def load(path, up, model, fps_in):
    d = np.load(path, allow_pickle=True)
    poses = np.asarray(d["poses"], float)
    poses = poses.reshape(len(poses), -1, 3)[:, :22]
    trans = np.asarray(d["trans"], float).reshape(len(poses), 3)
    fps = float(d["fps"]) if "fps" in d.files else float(d["mocap_framerate"]) if "mocap_framerate" in d.files else fps_in
    if "J" in d.files:                                    # vset canonical: z-up, grounded, J already in clip space
        J = np.asarray(d["J"], float)[:22]
        parents = np.asarray(d["parents"])[:22] if "parents" in d.files else PARENTS22
        return poses, trans, J, parents, fps, "z", "vset-canonical"
    if model:
        m = np.load(model, allow_pickle=True)
        J = (np.asarray(m["J_regressor"]) @ np.asarray(m["v_template"]))[:22]
        src = "smpl+" + Path(model).name
    else:
        J = default_rest()
        src = "smpl+generic-rest"
    return poses, trans, J, PARENTS22, fps, up, src


def convert(path, name=None, up="auto", model=None, fps_in=30.0, fps_out=30.0, trim=(0.0, None)):
    poses, trans, J, parents, fps, up, src = load(path, up, model, fps_in)
    # resample to fps_out (slerp-free: nearest-frame axis-angle is fine at >= 24 fps sources)
    t_src = np.arange(len(poses)) / fps
    t0, t1 = trim[0], trim[1] if trim[1] is not None else t_src[-1]
    t_out = np.arange(t0, t1 + 1e-9, 1.0 / fps_out)
    idx = np.clip(np.round(t_out * fps).astype(int), 0, len(poses) - 1)
    poses, trans = poses[idx], trans[idx]
    G, P = fk(poses, J, parents)
    P = P + trans[:, None, :]
    if up == "auto":
        hv = (P[:, 15] - P[:, 0]).mean(0)
        up = "z" if abs(hv[2]) > abs(hv[1]) else "y"
    if up == "y":
        P = P @ RX90.T
        G = np.einsum("ab,tjbc->tjac", RX90, G)
    fwd_p = G[:, 0, :, 2]                                  # body forward = local +z
    fwd_h = G[:, 15, :, 2]
    # ground: a vset canonical clip is already grounded on its skin; otherwise the lower ankle of
    # frame 0 sits 8 cm above the sole (clips are expected to start in contact with the ground)
    if src != "vset-canonical":
        P[..., 2] -= P[0, [7, 8], 2].min() - 0.08
    # clip frame: frame-0 pelvis at the xy origin, frame-0 heading along +x
    yaw0 = np.arctan2(fwd_p[0, 1], fwd_p[0, 0])
    c, s = np.cos(-yaw0), np.sin(-yaw0)
    Rz = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
    P = (P - np.array([P[0, 0, 0], P[0, 0, 1], 0])) @ Rz.T
    fwd_p, fwd_h = fwd_p @ Rz.T, fwd_h @ Rz.T
    # SMPL rest joints are always y-up, whatever the world frame of the motion
    height = float(abs((J[15] - J[7])[1]) + 0.2)
    pelvis_rest = float(abs((J[0] - J[7])[1]) + 0.08)
    q = np.clip(np.round(P * 1000), -32767, 32767).astype("<i2")
    def dirs(v):
        v = v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
        return base64.b64encode(np.clip(np.round(v * 127), -127, 127).astype("i1").tobytes()).decode()
    return {
        "name": name or Path(path).stem, "fps": fps_out, "frames": int(len(P)), "height": round(height, 3),
        "pelvisRest": round(pelvis_rest, 3), "source": src,
        "joints": base64.b64encode(q.tobytes()).decode(), "pelvisFwd": dirs(fwd_p), "headFwd": dirs(fwd_h),
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("inputs", nargs="+", type=Path)
    ap.add_argument("--name", help="clip name (single input)")
    ap.add_argument("--out", type=Path, help="output JSON (single input)")
    ap.add_argument("--module", type=Path, help="write all inputs as a packable FILM_MOCAP_BUILTIN script")
    ap.add_argument("--up", default="auto", choices=["auto", "y", "z"])
    ap.add_argument("--model", type=Path, help="SMPL/SMPL-X model .npz for exact rest joints")
    ap.add_argument("--fps", type=float, default=30.0, help="output frame rate")
    ap.add_argument("--src-fps", type=float, default=30.0, help="source frame rate when the file does not say")
    ap.add_argument("--trim", nargs=2, type=float, metavar=("START", "END"))
    a = ap.parse_args()
    trim = (a.trim[0], a.trim[1]) if a.trim else (0.0, None)
    clips = [convert(p, a.name if len(a.inputs) == 1 else None, a.up, a.model, a.src_fps, a.fps, trim) for p in a.inputs]
    if a.module:
        body = {c["name"]: c for c in clips}
        a.module.write_text(
            "// Built-in motion-transplant clips (derived joint data, no source motion files).\n"
            "// Written by tooling/film/mocap_to_film.py --module. Plain script module, packed before film-mocap.mjs.\n"
            "const FILM_MOCAP_BUILTIN = " + json.dumps(body, separators=(",", ":")) + ";\n", encoding="utf-8")
        print(f"wrote {a.module} ({len(clips)} clips)")
    else:
        out = a.out or Path(clips[0]["name"] + ".json")
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(clips[0], separators=(",", ":")), encoding="utf-8")
        print(f"wrote {out}: {clips[0]['frames']} frames at {clips[0]['fps']} fps, height {clips[0]['height']} m ({clips[0]['source']})")


if __name__ == "__main__":
    main()
