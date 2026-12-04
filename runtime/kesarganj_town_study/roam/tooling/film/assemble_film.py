#!/usr/bin/env python3
"""Assemble a multi-part Kesarganj film: title cards + rendered parts + burned Hindi subtitles.

    python3 assemble_film.py films/aaina.json <parts_dir> <out.mp4> [--w 1280 --h 720]

<parts_dir> holds <film>.mp4 for every part (rendered by film-shoot.cjs). Subtitles and cards
are rendered with libass (HarfBuzz shaping, Noto Sans/Serif Devanagari). Cards carry a silent
audio track only because they are title cards; parts keep the audio film-shoot.cjs mixed.
"""
import json, os, subprocess, sys, tempfile

args = sys.argv[1:]
spec, parts_dir, out = args[0], args[1], args[2]
W = int(args[args.index('--w') + 1]) if '--w' in args else 1280
H = int(args[args.index('--h') + 1]) if '--h' in args else 720
FPS = 24
S = json.load(open(spec, encoding='utf-8'))
tmp = tempfile.mkdtemp(prefix='kg-asm-')


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        sys.exit(' '.join(cmd) + '\n' + r.stderr[-2000:])


def ts(t):
    t = max(0.0, t); h = int(t // 3600); m = int(t % 3600 // 60); s = t % 60
    return f'{h}:{m:02d}:{s:05.2f}'


def ass_header():
    fs = round(H * 0.052)
    return f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: D,Noto Sans Devanagari,{fs},&H00FFFFFF,&H00FFFFFF,&H90000000,&H64000000,0,0,0,0,100,100,0,0,1,{max(1, H // 360)},1,2,{W // 12},{W // 12},{round(H * 0.07)},1
Style: N,Noto Serif Devanagari,{round(fs * 0.92)},&H00D8ECF4,&H00D8ECF4,&H90000000,&H64000000,0,0,0,0,100,100,0,0,1,{max(1, H // 360)},1,2,{W // 10},{W // 10},{round(H * 0.07)},1
Style: T,Noto Serif Devanagari,{round(H * 0.13)},&H00E4F1F8,&H00E4F1F8,&H00000000,&H00000000,1,0,0,0,100,100,4,0,1,0,0,5,0,0,0,1
Style: C,Noto Serif Devanagari,{round(H * 0.055)},&H00B9CCD6,&H00B9CCD6,&H00000000,&H00000000,0,0,0,0,100,100,2,0,1,0,0,5,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""


def card(name, text, sub, dur):
    a = os.path.join(tmp, name + '.ass')
    with open(a, 'w', encoding='utf-8') as f:
        f.write(ass_header())
        fade = r'{\fad(700,700)}'
        if sub:
            f.write(f'Dialogue: 0,{ts(0.2)},{ts(dur - 0.2)},T,,0,0,0,,{fade}{{\\pos({W // 2},{round(H * 0.45)})}}{text}\n')
            f.write(f'Dialogue: 0,{ts(0.5)},{ts(dur - 0.2)},C,,0,0,0,,{fade}{{\\pos({W // 2},{round(H * 0.60)})}}{sub}\n')
        else:
            f.write(f'Dialogue: 0,{ts(0.2)},{ts(dur - 0.2)},C,,0,0,0,,{fade}{{\\pos({W // 2},{H // 2})}}{text}\n')
    o = os.path.join(tmp, name + '.mp4')
    run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', f'color=c=0x0b0d10:s={W}x{H}:r={FPS}:d={dur}',
         '-f', 'lavfi', '-i', f'anullsrc=r=48000:cl=stereo', '-t', str(dur), '-vf', f'ass={a}',
         '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-shortest', o])
    return o


def part(p):
    src = os.path.join(parts_dir, p['film'] + '.mp4')
    a = os.path.join(tmp, p['film'] + '.ass')
    with open(a, 'w', encoding='utf-8') as f:
        f.write(ass_header())
        for t0, t1, style, text in p.get('subs', []):
            f.write(f'Dialogue: 0,{ts(t0)},{ts(t1)},{style},,0,0,0,,{{\\fad(180,220)}}{text}\n')
    o = os.path.join(tmp, p['film'] + '_s.mp4')
    run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-vf', f'scale={W}:{H}:flags=lanczos,ass={a}', '-r', str(FPS),
         '-c:v', 'libx264', '-crf', '16', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', o])
    return o


clips = [card('open', S['open']['text'], S['open'].get('sub'), S['open']['dur'])]
for i, p in enumerate(S['parts']):
    if p.get('card'):
        title, _, sub = p['card'].partition(' · ')
        clips.append(card(f'card{i}', title, sub, 3.2))
    clips.append(part(p))
clips.append(card('close', S['close']['text'], S['close'].get('sub'), S['close']['dur']))
lst = os.path.join(tmp, 'list.txt')
with open(lst, 'w') as f:
    for c in clips:
        f.write(f"file '{c}'\n")
run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-c:v', 'libx264', '-crf', '17', '-preset', 'slow',
     '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out])
print('wrote', out)
