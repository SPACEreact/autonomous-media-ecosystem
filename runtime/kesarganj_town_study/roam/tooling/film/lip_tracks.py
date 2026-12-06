#!/usr/bin/env python3
"""Measure mouth tracks from voice-line audio, in the AAINA_LIPS format the film director reads.

Each track is 30 fps, three base36 characters per frame:
  jaw   0 closed .. z open         (RMS loudness of the voiced band)
  wide  0 round  .. z wide, h rest (spectral centroid of 250-3500 Hz: low = o/u, high = i/e)
  sib   0 none   .. z hiss         (share of energy above 4 kHz while the jaw is nearly shut)

    python lip_tracks.py --audio voices/bench --film bench-s3 --url-prefix films/voices/bench-s3/
        -> films/voices/bench-s3.json  { "lips": {id: track}, "audio": {id: url} }

Every <id>.wav (or .mp3/.ogg/.flac, decoded with ffmpeg) in --audio becomes one line. A missing,
silent or unreadable file stops the run: no line is ever given a placeholder track.
The JSON is loaded in the game with window.__kesarganjVoices.register(json) or ?voices=<url>.
"""
import argparse, json, os, subprocess, sys, tempfile
import numpy as np

FPS = 30
SR = 16000
B36 = '0123456789abcdefghijklmnopqrstuvwxyz'


def load(path):
    """mono float32 at 16 kHz via ffmpeg (handles any container)."""
    out = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True)
    if out.returncode != 0:
        raise SystemExit(f'lip_tracks: cannot decode {path}: {out.stderr.decode(errors="ignore").strip()}')
    x = np.frombuffer(out.stdout, dtype=np.float32)
    if x.size < SR // 10:
        raise SystemExit(f'lip_tracks: {path} is shorter than 0.1 s')
    if float(np.max(np.abs(x))) < 1e-4:
        raise SystemExit(f'lip_tracks: {path} is silent')
    return x


def track(x):
    hop = SR // FPS
    win = hop * 2
    n = int(np.ceil(x.size / hop))
    pad = np.pad(x, (win // 2, win + hop))
    w = np.hanning(win).astype(np.float32)
    freqs = np.fft.rfftfreq(win, 1 / SR)
    voiced = (freqs >= 80) & (freqs <= 3500)
    mid = (freqs >= 250) & (freqs <= 3500)
    hi = freqs >= 4000
    rms = np.zeros(n); cen = np.zeros(n); sib = np.zeros(n)
    for i in range(n):
        seg = pad[i * hop: i * hop + win]
        if seg.size < win: seg = np.pad(seg, (0, win - seg.size))
        S = np.abs(np.fft.rfft(seg * w)) ** 2
        ev, eh, em = S[voiced].sum(), S[hi].sum(), S[mid].sum()
        rms[i] = np.sqrt(ev / win)
        cen[i] = (S[mid] * freqs[mid]).sum() / em if em > 0 else 0
        sib[i] = eh / (ev + eh + 1e-12)
    # loudness -> jaw, normalised per line (95th percentile opens to ~32)
    db = 20 * np.log10(rms + 1e-9)
    top = np.percentile(db, 95); floor = top - 32
    jaw = np.clip((db - floor) / (top - floor), 0, 1)
    jaw = np.where(jaw < 0.12, 0, jaw) * 32
    # centroid -> width, relative to this speaker's own range
    act = jaw > 4
    if act.sum() >= 3:
        lo, hi_ = np.percentile(cen[act], 10), np.percentile(cen[act], 90)
    else:
        lo, hi_ = 600.0, 1800.0
    wide = np.where(act, 2 + 32 * np.clip((cen - lo) / max(1.0, hi_ - lo), 0, 1), 17)
    # sibilance: high-band share where the jaw is fairly closed
    s = np.clip((sib - 0.25) / 0.45, 0, 1) * 35 * (jaw < 24) * (rms > np.percentile(rms, 30))
    # light smoothing (mouth can't move faster than ~2 frames)
    k = np.array([0.25, 0.5, 0.25])
    jaw = np.convolve(jaw, k, 'same'); wide = np.convolve(wide, k, 'same')
    enc = lambda v: B36[int(max(0, min(35, round(v))))]
    return ''.join(enc(a) + enc(b) + enc(c) for a, b, c in zip(jaw, wide, s))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--audio', required=True, help='folder of <line id>.wav files')
    ap.add_argument('--film', required=True, help='film name; writes films/voices/<film>.json')
    ap.add_argument('--out', default=None, help='output JSON (default films/voices/<film>.json next to this repo folder)')
    ap.add_argument('--url-prefix', default=None, help='URL the game loads the audio from (default films/voices/<film>/)')
    ap.add_argument('--ids', default=None, help='comma list of line ids that must all be present')
    a = ap.parse_args()
    exts = ('.wav', '.mp3', '.ogg', '.flac', '.m4a', '.opus')
    files = sorted(f for f in os.listdir(a.audio) if f.lower().endswith(exts))
    if not files:
        raise SystemExit(f'lip_tracks: no audio files in {a.audio}')
    have = {os.path.splitext(f)[0]: f for f in files}
    if a.ids:
        missing = [i for i in a.ids.split(',') if i and i not in have]
        if missing:
            raise SystemExit('lip_tracks: missing audio for ' + ', '.join(missing))
    prefix = a.url_prefix if a.url_prefix is not None else f'films/voices/{a.film}/'
    lips, audio = {}, {}
    for lid, f in have.items():
        x = load(os.path.join(a.audio, f))
        lips[lid] = track(x)
        audio[lid] = prefix + f
        print(f'{lid}: {x.size / SR:.2f} s, {len(lips[lid]) // 3} frames')
    here = os.path.dirname(os.path.abspath(__file__))
    out = a.out or os.path.join(here, '..', '..', 'films', 'voices', a.film + '.json')
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    with open(out, 'w', encoding='utf-8') as fh:
        json.dump({'film': a.film, 'lips': lips, 'audio': audio}, fh, ensure_ascii=False)
    print('wrote', os.path.relpath(out))


if __name__ == '__main__':
    main()
