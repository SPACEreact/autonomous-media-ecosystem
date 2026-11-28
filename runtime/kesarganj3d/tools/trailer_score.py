"""Synthesise the Kesarganj trailer score locally (no samples, no paid APIs).

Raga Bhupali on D (Sa Re Ga Pa Dha): tanpura drone, a bansuri-like flute with
meend glides, santoor plucks (Karplus-Strong), a soft frame-drum pulse, a
string swell and a temple bell at the close, over river and bird ambience.

Usage: python trailer_score.py OUT.wav [--length 54]
"""
import argparse
import wave

import numpy as np

SR = 44100
SA = 146.83                                   # D3
SWARA = {"S": 0, "R": 2, "G": 4, "P": 7, "D": 9}
rng = np.random.default_rng(7)


def hz(note):
    """'S', 'G', "P'" (upper), 'D.' (lower) -> Hz."""
    base = SWARA[note[0]] + 12 * (note.count("'") - note.count("."))
    return SA * 2 ** (base / 12)


def env(n, a, r):
    e = np.ones(n)
    a, r = min(a, n), min(r, n)
    e[:a] = np.linspace(0, 1, a)
    e[n - r:] *= np.linspace(1, 0, r)
    return e


def lowpass(x, k):
    """One-pole low-pass, k in (0, 1): smaller = darker."""
    y = np.empty_like(x); acc = 0.0
    for i, v in enumerate(x):
        acc += k * (v - acc); y[i] = acc
    return y


def tanpura(L):
    """Pa Sa Sa Sa. plucks every 1.1 s, buzzy harmonics, long decay."""
    out = np.zeros(L); t = np.arange(int(SR * 4.5)) / SR
    cycle = [SA * 2 ** (-5 / 12), SA, SA, SA / 2]
    pos, k = 0, 0
    while pos < L:
        f = cycle[k % 4]
        tone = sum((0.9 / h ** 0.9) * np.sin(2 * np.pi * f * h * t * (1 + 0.0004 * h)) * np.exp(-t * (0.5 + 0.18 * h)) for h in range(1, 14))
        tone[:int(0.008 * SR)] *= np.linspace(0, 1, int(0.008 * SR))     # soft pluck, no click
        n = min(len(tone), L - pos); out[pos:pos + n] += tone[:n] * 0.07
        pos += int(SR * 1.1); k += 1
    return out


def flute(phrase, L, start, beat):
    """phrase: [(note, beats), ...] with '-' for rests; glides between notes."""
    n_total = int(sum(b for _, b in phrase) * beat * SR)
    f = np.zeros(n_total); amp = np.zeros(n_total); pos = 0; prev = None
    for note, b in phrase:
        n = int(b * beat * SR)
        if note == "-":
            prev = None; pos += n; continue
        tgt = hz(note)
        g = min(n // 3, int(0.12 * SR)) if prev else 0
        f[pos:pos + n] = tgt
        if g: f[pos:pos + g] = np.linspace(prev, tgt, g)       # meend
        amp[pos:pos + n] = env(n, int(0.08 * SR), int(0.18 * SR))
        prev = tgt; pos += n
    t = np.arange(n_total) / SR
    vib = 1 + 0.006 * np.sin(2 * np.pi * 5.2 * t) * np.clip(t * 0.8, 0, 1)
    ph = 2 * np.pi * np.cumsum(f * vib) / SR
    tone = np.sin(ph) + 0.18 * np.sin(2 * ph) + 0.07 * np.sin(3 * ph)
    breath = lowpass(rng.standard_normal(n_total), 0.25) * 0.12
    y = (tone + breath) * lowpass(amp, 0.002) * 0.5
    out = np.zeros(L); s = int(start * SR); n = min(n_total, L - s)
    out[s:s + n] = y[:n]
    return out


def pluck(f, dur=2.5, bright=0.5):
    """Karplus-Strong string with a little metallic shimmer (santoor)."""
    n = int(dur * SR); p = max(2, int(SR / f))
    buf = rng.uniform(-1, 1, p); out = np.empty(n)
    for i in range(n):
        out[i] = buf[i % p]
        buf[i % p] = 0.996 * (bright * buf[i % p] + (1 - bright) * buf[(i + 1) % p])
    t = np.arange(n) / SR
    return (out + 0.25 * np.sin(2 * np.pi * f * 2.01 * t) * np.exp(-t * 3)) * 0.35


def drum(n=int(0.6 * SR), low=True):
    t = np.arange(n) / SR
    f = (78 if low else 180) * (1 + 0.6 * np.exp(-t * 30))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * (7 if low else 16)) * (0.5 if low else 0.18)


def bell(dur=7.0):
    t = np.arange(int(dur * SR)) / SR
    parts = [(1, 1.0, 0.6), (2.76, 0.5, 0.9), (5.40, 0.35, 1.4), (8.93, 0.2, 2.2), (0.5, 0.4, 0.4)]
    return sum(a * np.sin(2 * np.pi * SA * 2 * r * t) * np.exp(-t * d) for r, a, d in parts) * 0.25


def place(out, x, at, gain=1.0):
    s = int(at * SR)
    if s >= len(out): return
    n = min(len(x), len(out) - s); out[s:s + n] += x[:n] * gain


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("out"); ap.add_argument("--length", type=float, default=51.5)
    a = ap.parse_args()
    L = int(a.length * SR); T = np.arange(L) / SR
    mix = np.zeros(L)

    # dawn: tanpura fades in under river hiss and birds; a distant bell
    mix += tanpura(L) * np.clip(T / 4, 0, 1)
    river = lowpass(rng.standard_normal(L), 0.04) * 0.15 * (0.6 + 0.4 * np.sin(2 * np.pi * T / 7))
    mix += river * np.clip(1 - (T - 14) / 6, 0.25, 1)
    for k in range(14):                                             # bird chirps: quick rising sweeps
        at = rng.uniform(0.5, 16) if k < 10 else rng.uniform(30, 40); n = int(0.09 * SR); tt = np.arange(n) / SR
        f = np.linspace(2600, 4200, n) * rng.uniform(0.8, 1.2)
        ch = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * tt / tt[-1]) * 0.05
        for r in range(rng.integers(2, 4)): place(mix, ch, at + r * 0.13)
    place(mix, bell(), 1.2, 0.35)

    beat = 60 / 76
    # alaap: free flute phrases over the morning
    mix += flute([("S", 3), ("R", 1), ("G", 4), ("-", 1), ("R", 1), ("G", 1), ("P", 3), ("G", 2), ("R", 1), ("S", 3)], L, 3.0, beat)
    # (the cut: river 0, rooftops 4.5, lane 8.5, chowk 13, Rhea 16, platform 20, Kabir 23, kettle 28, Aarav 32, sunset 35, diyas 39.5, finale 44)

    # pulse and santoor from the town waking up to the evening
    santoor_pat = ["S", "G", "P", "D", "S'", "D", "P", "G"]
    t0, t1 = 19.5, 45.5
    k = 0; t = t0
    while t < t1:
        place(mix, drum(), t, 0.35 * min(1, (t - t0) / 4))
        if k % 4 == 2: place(mix, drum(low=False), t, 0.6)
        if k % 2 == 0: place(mix, drum(low=False), t + beat / 2, 0.25)
        for j in range(2):
            n = santoor_pat[(k * 2 + j) % 8]
            place(mix, pluck(hz(n) * 2, 1.8), t + j * beat / 2, 0.55)
        k += 1; t += beat

    # theme: the flute sings the town's tune, then climbs for the sunset
    theme = [("G", 1), ("P", 1), ("D", 2), ("P", 1), ("G", 1), ("R", 2), ("S", 1), ("R", 1), ("G", 2), ("P", 2), ("G", 2), ("-", 2)]
    mix += flute(theme, L, 21.5, beat)
    mix += flute([("P", 1), ("D", 1), ("S'", 2), ("R'", 1), ("G'", 2), ("R'", 1), ("S'", 2), ("D", 1), ("P", 1), ("G", 2), ("R", 1), ("S", 2)], L, 35.5, beat)

    # string swell under the sunset and finale: Sa-Pa-Sa' chord, slow attack
    pad = sum(np.sin(2 * np.pi * f * T * (1 + d)) for f in (SA, SA * 1.5, SA * 2, SA * 3) for d in (-0.002, 0.002))
    swell = np.clip((T - 34) / 8, 0, 1) * np.clip((a.length - T) / 5, 0, 1)
    mix += lowpass(pad, 0.08) * swell * 0.06

    # close: resolve on Sa, temple bell, tail
    place(mix, pluck(SA * 2, 4.0, 0.6), 46.0, 0.8); place(mix, pluck(SA * 3, 4.0, 0.6), 46.0, 0.5)
    place(mix, bell(), 46.0, 0.8)

    # arc: hushed dawn, fuller by the sunset
    mix *= np.interp(T, [0, 16, 35, 44, a.length], [0.6, 0.75, 0.95, 1.0, 1.0])

    # simple stereo: reverb-ish smear via a few delayed taps, slight width
    rev = np.zeros(L)
    for d, g in ((0.031, 0.35), (0.053, 0.3), (0.089, 0.25), (0.143, 0.2), (0.211, 0.15), (0.317, 0.1)):
        s = int(d * SR); rev[s:] += mix[:-s] * g
    left = mix + lowpass(rev, 0.3) * 0.9
    right = np.roll(mix, int(0.011 * SR)) + lowpass(np.roll(rev, int(0.017 * SR)), 0.3) * 0.9
    st = np.stack([left, right], 1)
    st *= np.clip(T / 1.5, 0, 1)[:, None] * np.clip((a.length - T) / 2.5, 0, 1)[:, None]
    st = np.tanh(st / np.abs(st).max() * 1.4) * 0.8
    with wave.open(a.out, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((st * 32767).astype("<i2").tobytes())
    print(f"wrote {a.out} {a.length:.1f}s")


if __name__ == "__main__":
    main()
