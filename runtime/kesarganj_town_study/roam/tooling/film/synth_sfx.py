#!/usr/bin/env python3
"""Synthesise the Aaina sound effects (48 kHz stereo WAV) from physical recipes, no samples.

    python3 synth_sfx.py <out_dir>

rain        filtered noise bed + random droplet transients (loopable, 60 s)
car_pass    petrol engine harmonics + tyre roar, Doppler sweep and distance envelope (4.5 s)
crash       low body thump, crunch noise burst, ringing panel partials, glass tinkle (3.5 s)
tractor     single-cylinder diesel: firing pulses at ~11 Hz through a body resonance (12 s)
car_arrive  engine approach, brake squeal and tyre scrub, idle settle (3.5 s)
"""
import os, sys, wave
import numpy as np

SR = 48000
rng = np.random.default_rng(7)
out = sys.argv[1]
os.makedirs(out, exist_ok=True)


def onepole(x, fc, hp=False):
    a = np.exp(-2 * np.pi * fc / SR); y = np.empty_like(x); s = 0.0
    for i, v in enumerate(x):
        s = (1 - a) * v + a * s; y[i] = s
    return x - y if hp else y


def bp(x, f0, q):
    # biquad band-pass (RBJ)
    w = 2 * np.pi * f0 / SR; al = np.sin(w) / (2 * q)
    b0, b2, a0, a1, a2 = al, -al, 1 + al, -2 * np.cos(w), 1 - al
    y = np.zeros_like(x); x1 = x2 = y1 = y2 = 0.0
    for i, v in enumerate(x):
        o = (b0 * v + b2 * x2 - a1 * y1 - a2 * y2) / a0
        x2, x1, y2, y1 = x1, v, y1, o; y[i] = o
    return y


def env(n, a, r):
    t = np.arange(n) / SR; e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / r); return e


def save(name, L, R=None):
    R = L if R is None else R
    m = max(np.abs(L).max(), np.abs(R).max(), 1e-9); L, R = L / m * 0.89, R / m * 0.89
    d = (np.stack([L, R], 1) * 32767).astype('<i2')
    with wave.open(os.path.join(out, name + '.wav'), 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(d.tobytes())
    print(name, round(len(L) / SR, 2), 's')


def rain(dur=60.0):
    n = int(dur * SR)
    bed = [onepole(onepole(rng.normal(0, 1, n), 5200), 260, hp=True) for _ in range(2)]
    for ch in bed:
        k = rng.integers(0, n, int(dur * 380))                  # droplets on leaves and roofs
        for i in k:
            m = min(n - i, 400); ch[i:i + m] += rng.normal(0, 1.0, m) * np.exp(-np.arange(m) / 45) * rng.uniform(0.3, 2.4)
    sw = 1 + 0.12 * np.sin(2 * np.pi * np.arange(n) / SR / 7.3)
    L, R = bed[0] * sw, bed[1] * sw[::-1]
    x = int(1.5 * SR); f = np.linspace(0, 1, x)                     # crossfade the tail into the head: seamless loop
    L[:x] = L[:x] * f + L[-x:] * (1 - f); R[:x] = R[:x] * f + R[-x:] * (1 - f)
    save('rain', L[:-x], R[:-x])


def engine(n, f, load=1.0):
    ph = 2 * np.pi * np.cumsum(f) / SR; s = np.zeros(n)
    for h, a in [(1, 1.0), (2, 0.7), (3, 0.45), (4, 0.3), (6, 0.18), (8, 0.1)]:
        s += a * np.sin(h * ph + rng.uniform(0, 6))
    return s * (0.7 + 0.3 * load) + 0.25 * onepole(rng.normal(0, 1, n), 900) * load


def car_pass(dur=4.5):
    n = int(dur * SR); t = np.arange(n) / SR; tc = 2.0
    v, d0, c = 22.0, 6.0, 343.0                                     # 80 km/h, 6 m closest pass
    x = v * (t - tc); r = np.hypot(x, d0); vr = v * x / r
    dop = c / (c + vr)
    f = 48 * dop * (1 + 0.04 * t)                                   # ~2900 rpm firing order
    s = engine(n, f) + 0.9 * onepole(onepole(rng.normal(0, 1, n), 2400), 120, hp=True)   # tyre roar
    g = 1 / (1 + (r / 6) ** 2) ** 0.7
    pan = 0.5 + 0.45 * np.tanh(x / 8)
    save('car_pass', s * g * np.sqrt(1 - pan), s * g * np.sqrt(pan))


def crash(dur=3.5):
    n = int(dur * SR); t = np.arange(n) / SR
    thump = np.sin(2 * np.pi * (55 * t - 18 * t * t)) * env(n, 0.004, 0.18) * 2.2
    crunch = onepole(rng.normal(0, 1, n), 3500) * env(n, 0.002, 0.35) * 1.6
    for k in range(9):                                              # secondary crumples
        i = int(rng.uniform(0.02, 0.5) * SR); m = int(0.08 * SR)
        crunch[i:i + m] += onepole(rng.normal(0, 1, m), 2500) * np.exp(-np.arange(m) / 900) * rng.uniform(0.4, 1.0)
    ring = sum(np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) * np.exp(-t / rng.uniform(0.4, 1.1)) * a
               for f, a in [(310, 0.3), (587, 0.25), (911, 0.2), (1460, 0.14), (2230, 0.1)])
    glass = np.zeros(n)
    for _ in range(46):
        i = int((0.05 + rng.exponential(0.25)) * SR)
        if i >= n - 3000: continue
        f0 = rng.uniform(2800, 7500); m = 3000; tt = np.arange(m) / SR
        glass[i:i + m] += np.sin(2 * np.pi * f0 * tt) * np.exp(-tt / rng.uniform(0.01, 0.05)) * rng.uniform(0.1, 0.4)
    hiss = onepole(rng.normal(0, 1, n), 1500) * 0.06 * np.clip((t - 0.6) / 0.5, 0, 1) * np.exp(-np.maximum(0, t - 1.2) / 1.5)   # radiator steam
    s = thump + crunch + ring * 0.7 + glass + hiss
    save('crash', s, s * 0.94 + 0.3 * glass)


def tractor(dur=12.0):
    n = int(dur * SR); t = np.arange(n) / SR
    rate = 10.5 + 1.2 * np.clip(t / 3, 0, 1) - 0.8 * np.clip((t - 9) / 3, 0, 1)      # pull away, ease off at the end
    ph = np.cumsum(rate) / SR; s = np.zeros(n)
    fire = np.diff(np.floor(ph), prepend=0) > 0
    for i in np.nonzero(fire)[0]:
        m = min(n - i, 2600); tt = np.arange(m) / SR; a = rng.uniform(0.75, 1.0)
        s[i:i + m] += a * (np.sin(2 * np.pi * 62 * tt) * np.exp(-tt / 0.03) + 0.5 * rng.normal(0, 1, m) * np.exp(-tt / 0.008))
    s = bp(s, 140, 0.9) * 1.6 + onepole(s, 400)
    clank = onepole(rng.normal(0, 1, n), 6000, hp=False) * 0.04 * (0.6 + 0.4 * np.sin(2 * np.pi * 3.1 * t))
    s = s + clank
    s *= np.clip(t / 0.6, 0, 1) * np.clip((dur - t) / 0.8, 0, 1)
    save('tractor', s, s * 0.96)


def car_arrive(dur=3.5):
    n = int(dur * SR); t = np.arange(n) / SR
    f = 40 - 14 * np.clip(t / 2.2, 0, 1)                             # off the throttle
    load = np.clip(1 - t / 2.4, 0.25, 1)
    s = engine(n, f, load) * (0.4 + 0.6 * np.clip(t / 1.0, 0, 1))
    tyre = onepole(rng.normal(0, 1, n), 1800) * np.clip(1 - t / 2.6, 0, 1) * 0.7
    sq = np.sin(2 * np.pi * np.cumsum(2400 + 300 * np.sin(2 * np.pi * 7 * t)) / SR) * 0.12 * np.exp(-((t - 2.1) / 0.35) ** 2)
    gravel = np.zeros(n)
    for _ in range(140):
        i = int(rng.uniform(1.6, 2.7) * SR); m = 300
        gravel[i:i + m] += rng.normal(0, 1, m) * np.exp(-np.arange(m) / 60) * 0.5
    s = s + tyre + sq + gravel
    s *= np.clip((dur - t) / 0.6, 0, 1)
    save('car_arrive', s, s * 0.92)


rain(); car_pass(); crash(); tractor(); car_arrive()
