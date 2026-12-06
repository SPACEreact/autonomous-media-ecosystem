"""Procedural SMPL stand-in motions for the built-in motion-transplant clips (film-mocap-clips.mjs).

These are keyframed by hand in SMPL axis-angle (y-up, facing +z, T-pose rest), not captured or
generated motion. They exist so film mode can exercise the mocap path with no GPU; real clips
come from HY-Motion (text) or ExMR (phone video) through mocap_to_film.py.

  python make_demo_mocap.py --out /tmp/demo_mocap && \
  python mocap_to_film.py /tmp/demo_mocap/*.npz --module ../../film-mocap-clips.mjs
"""
import argparse
from pathlib import Path

import numpy as np

FPS = 30


def ease(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def base(T):
    p = np.zeros((T, 22, 3))
    t = np.arange(T) / FPS
    p[:, 16, 2], p[:, 17, 2] = -1.25, 1.25            # arms down from the T-pose rest
    p[:, 18, 1], p[:, 19, 1] = -0.2, 0.2
    br = 0.025 * np.sin(2 * np.pi * t / 4.2)
    p[:, 3, 0] = br; p[:, 6, 0] = br; p[:, 9, 0] = br * 0.5
    return p, t, np.zeros((T, 3)) + [0, 0.95, 0]


def sit_amount(p, tr, e):
    p[:, 1, 0] = p[:, 2, 0] = -1.5 * e                # thighs forward
    p[:, 4, 0] = p[:, 5, 0] = 1.5 * e                 # shins down
    p[:, 3, 0] += 0.25 * e * (1 - e) * 4 * 0.4        # lean forward while lowering
    tr[:, 1] = 0.95 - 0.42 * e                        # pelvis to seat height
    tr[:, 2] = -0.12 * e                              # hips move back onto the seat


def sit_down(T=120):
    p, t, tr = base(T)
    e = ease((t - 0.6) / 1.6)
    sit_amount(p, tr, e)
    p[:, 18, 1] = -0.2 - 0.9 * e; p[:, 19, 1] = 0.2 + 0.9 * e     # hands to the lap
    return p, tr


def seated(T):
    p, t, tr = base(T)
    sit_amount(p, tr, np.ones(T))
    p[:, 18, 1], p[:, 19, 1] = -1.1, 1.1
    return p, t, tr


def sit_give(T=150):
    p, t, tr = seated(T)
    e = ease((t - 1.0) / 1.2) * (1 - ease((t - 3.8) / 0.8))
    p[:, 17, 0] = -0.9 * e; p[:, 17, 2] = 1.25 - 0.75 * e; p[:, 19, 1] = 1.1 - 0.95 * e
    p[:, 3, 1] = -0.15 * e; p[:, 15, 1] = -0.3 * e                # turn toward the neighbour
    return p, tr


def sit_feed(T=180):
    p, t, tr = seated(T)
    w = np.maximum(0, np.sin(2 * np.pi * t / 2.2)) ** 2
    p[:, 17, 0] = -0.3 - 0.9 * w; p[:, 19, 1] = 1.1 - 0.8 * w; p[:, 21, 0] = -0.5 * w
    p[:, 12, 0] = 0.15; p[:, 15, 0] = 0.2                          # watching the ground
    return p, tr


def wave(T=120):
    p, t, tr = base(T)
    e = ease((t - 0.3) / 0.5) * (1 - ease((t - 3.3) / 0.5))
    w = np.sin(2 * np.pi * t * 1.6)
    p[:, 17, 2] = 1.25 - 2.2 * e                                   # right arm up
    p[:, 19, 1] = 0.2 + 1.2 * e + 0.35 * w * e                     # forearm waves
    p[:, 3, 2] = 0.06 * w * e
    return p, tr


def namaste(T=100):
    p, t, tr = base(T)
    e = ease((t - 0.2) / 0.6) * (1 - ease((t - 2.6) / 0.6))
    for s, sh, el in ((1, 16, 18), (-1, 17, 19)):
        p[:, sh, 2] = -s * 1.25 + s * 0.55 * e
        p[:, sh, 1] = s * 0.75 * e
        p[:, el, 1] = -s * (0.2 + 2.0 * e)
    bow = ease((t - 0.8) / 0.5) * (1 - ease((t - 2.2) / 0.5))
    p[:, 3, 0] += 0.25 * bow; p[:, 12, 0] = 0.2 * bow; p[:, 15, 0] = 0.15 * bow
    return p, tr


def pick_up(T=150):
    p, t, tr = base(T)
    e = ease((t - 0.4) / 1.0) * (1 - ease((t - 2.8) / 1.0))
    p[:, 1, 0] = p[:, 2, 0] = -1.1 * e; p[:, 4, 0] = p[:, 5, 0] = 1.9 * e
    p[:, 3, 0] += 0.45 * e; p[:, 6, 0] += 0.2 * e
    tr[:, 1] = 0.95 - 0.45 * e
    p[:, 17, 0] = -0.7 * e; p[:, 17, 2] = 1.25 - 0.3 * e; p[:, 19, 1] = 0.2 - 0.1 * e
    return p, tr


def stretch(T=120):
    p, t, tr = base(T)
    e = ease((t - 0.3) / 0.9) * (1 - ease((t - 2.6) / 0.8))
    p[:, 16, 2] = -1.25 + 2.9 * e; p[:, 17, 2] = 1.25 - 2.9 * e     # both arms overhead
    p[:, 18, 1] = -0.2 + 0.2 * e; p[:, 19, 1] = 0.2 - 0.2 * e
    p[:, 3, 0] -= 0.15 * e; p[:, 15, 0] = -0.25 * e
    return p, tr


def walk_on(T=150, speed=1.1):
    p, t, tr = base(T)
    ph = 2 * np.pi * t * speed / 1.3
    m = 1 - ease((t - (T / FPS - 0.8)) / 0.6)
    p[:, 1, 0] = -0.45 * np.sin(ph) * m; p[:, 2, 0] = 0.45 * np.sin(ph) * m
    p[:, 4, 0] = 0.55 * np.maximum(0, np.sin(ph + 1.2)) * m; p[:, 5, 0] = 0.55 * np.maximum(0, -np.sin(ph + 1.2)) * m
    p[:, 16, 0] = 0.3 * np.sin(ph) * m; p[:, 17, 0] = -0.3 * np.sin(ph) * m
    tr[:, 2] = np.cumsum(m) / FPS * speed
    tr[:, 1] += 0.02 * np.abs(np.sin(ph)) * m
    return p, tr


CLIPS = {"sit_down": sit_down, "sit_give": sit_give, "sit_feed": sit_feed, "wave": wave, "namaste": namaste,
         "pick_up": pick_up, "stretch": stretch, "walk_on": walk_on}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, required=True)
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    for name, fn in CLIPS.items():
        poses, trans = fn()
        np.savez(a.out / f"{name}.npz", poses=poses, trans=trans, fps=float(FPS))
        print(name, poses.shape)


if __name__ == "__main__":
    main()
