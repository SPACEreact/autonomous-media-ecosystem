#!/usr/bin/env python3
"""Assemble a multi-part Kesarganj film: title cards + rendered parts + burned Hindi subtitles.

    python3 assemble_film.py films/aaina.json <parts_dir> <out.mp4> [--w 1280 --h 720] [--fps 60] [--voice <dir>] [--sfx <dir>]

<parts_dir> holds <film>.mp4 for every part (rendered by film-shoot.cjs). Subtitles and cards
are rendered with libass (HarfBuzz shaping, Noto Sans/Serif Devanagari). Cards carry a silent
audio track only because they are title cards; parts keep the audio film-shoot.cjs mixed.
With --voice, each part's "voice" cues ([start_s, id]) place <dir>/<id>.wav over the part audio,
which is ducked under speech. A missing line file is an error, never silence.
With --sfx, each part's "sfx" cues ([start_s, id, gain, loop_s?]) place <dir>/<id>.wav (from
tooling/film/synth_sfx.py) under the voices; a cue with loop_s repeats the file for that long.
"""
import json, os, subprocess, sys, tempfile

args = sys.argv[1:]
spec, parts_dir, out = args[0], args[1], args[2]
W = int(args[args.index('--w') + 1]) if '--w' in args else 1280
H = int(args[args.index('--h') + 1]) if '--h' in args else 720
VOICE = args[args.index('--voice') + 1] if '--voice' in args else None
SFX = args[args.index('--sfx') + 1] if '--sfx' in args else None
FPS = int(args[args.index('--fps') + 1]) if '--fps' in args else 60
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
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-i', src]
    cues = p.get('voice', []) if VOICE else []
    fx = p.get('sfx', []) if SFX else []
    for _, vid in cues:
        w = os.path.join(VOICE, vid + '.wav')
        if not os.path.isfile(w):
            sys.exit(f'missing voice line {w}')
        cmd += ['-i', w]
    for c in fx:
        w = os.path.join(SFX, c[1] + '.wav')
        if not os.path.isfile(w):
            sys.exit(f'missing sound effect {w}')
        cmd += (['-stream_loop', '-1'] if len(c) > 3 else []) + ['-i', w]
    vf = f'scale={W}:{H}:flags=lanczos,ass={a}'
    if cues or fx:
        fc = [f'[0:v]{vf}[v]', '[0:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.8[amb0]']
        bed = '[amb0]'
        if fx:
            for k, c in enumerate(fx):
                ms = int(round(c[0] * 1000)); g = c[2] if len(c) > 2 else 1.0
                trim = f'atrim=0:{c[3]},afade=t=out:st={max(0, c[3] - 1.5)}:d=1.5,' if len(c) > 3 else ''
                fc.append(f'[{len(cues) + 1 + k}:a]aresample=48000,aformat=channel_layouts=stereo,{trim}adelay={ms}|{ms},volume={g}[x{k}]')
            fc.append('[amb0]' + ''.join(f'[x{k}]' for k in range(len(fx))) + f'amix=inputs={len(fx) + 1}:normalize=0:duration=first[amb]')
            bed = '[amb]'
        if cues:
            for k, (t, _) in enumerate(cues):
                ms = int(round(t * 1000))
                fc.append(f'[{k + 1}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={ms}|{ms},volume=1.0[v{k}]')
            fc.append(''.join(f'[v{k}]' for k in range(len(cues))) + f'amix=inputs={len(cues)}:normalize=0:duration=longest,asplit[vo][key]')
            fc.append(f'{bed}[key]sidechaincompress=threshold=0.03:ratio=4:attack=40:release=450[duck]')
            fc.append('[duck][vo]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.95[a]')
        else:
            fc.append(f'{bed}alimiter=limit=0.95[a]')
        cmd += ['-filter_complex', ';'.join(fc), '-map', '[v]', '-map', '[a]']
    else:
        cmd += ['-vf', vf]
    run(cmd + ['-r', str(FPS), '-c:v', 'libx264', '-crf', '16', '-preset', 'slow', '-pix_fmt', 'yuv420p',
               '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', o])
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
