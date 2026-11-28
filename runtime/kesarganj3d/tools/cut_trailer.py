"""Cut the Kesarganj trailer: crossfade the rendered shot clips in order, fade in
from and out to black, lay the synthesised score under it. No text.

Usage: python cut_trailer.py CLIPS_DIR SCORE.wav OUT.mp4 [--xfade 0.5]
CLIPS_DIR holds one folder per shot (t01_..., t02_...), each with its NAME.mp4.
"""
import argparse
import subprocess
from pathlib import Path


def duration(p):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)],
                         capture_output=True, text=True, check=True).stdout
    return float(out.strip())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("clips"); ap.add_argument("score"); ap.add_argument("out")
    ap.add_argument("--xfade", type=float, default=0.5)
    a = ap.parse_args()
    clips = sorted(p for d in sorted(Path(a.clips).iterdir()) if d.is_dir() for p in d.glob("t*.mp4"))
    durs = [duration(c) for c in clips]
    x = a.xfade
    inputs, chain, prev, off = [], [], "[0:v]", 0.0
    for c in clips:
        inputs += ["-i", str(c)]
    for i in range(1, len(clips)):
        off += durs[i - 1] - x
        lab = f"[v{i}]"
        chain.append(f"{prev}[{i}:v]xfade=transition=fade:duration={x}:offset={off:.3f}{lab}")
        prev = lab
    total = sum(durs) - x * (len(clips) - 1)
    chain.append(f"{prev}fade=t=in:st=0:d=1.2,fade=t=out:st={total - 2.5:.3f}:d=2.5,format=yuv420p[v]")
    n = len(clips)
    chain.append(f"[{n}:a]atrim=0:{total:.3f},afade=t=out:st={total - 3:.3f}:d=3[a]")
    cmd = ["ffmpeg", "-y", "-loglevel", "error", *inputs, "-i", a.score, "-filter_complex", ";".join(chain),
           "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-crf", "16", "-preset", "slow", "-r", "24",
           "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", a.out]
    subprocess.run(cmd, check=True)
    print(f"{a.out}: {len(clips)} shots, {total:.2f}s")


if __name__ == "__main__":
    main()
