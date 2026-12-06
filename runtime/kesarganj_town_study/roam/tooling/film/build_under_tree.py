#!/usr/bin/env python3
"""Build the shot scripts and the film sheet for "Under the Tree" from one scene description.

    python3 tooling/film/build_under_tree.py      # writes film-under-tree.mjs and films/under-the-tree.json

Line timing comes from films/under-the-tree.lines.json (speaker, text and measured duration of
every Gemini TTS line). Each scene lays its lines out on the part clock; the same cue times drive
the lip tracks in the shot script, the voice mix and the subtitles, so they cannot drift apart.
Every actor step carries `atT`, so actions land on the dialogue no matter how long a walk takes.
"""
import json, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
ROAM = os.path.normpath(os.path.join(HERE, '..', '..'))
LINES = json.load(open(os.path.join(ROAM, 'films', 'under-the-tree.lines.json'), encoding='utf-8'))
NAMES = {'meera': 'Meera', 'dina': 'Dinanath', 'papa': 'Papa', 'adult': 'Meera'}

# ---------------------------------------------------------------- the park set
TREE = [69.0, 146.0]
BENCH = [71.4, 146.0]                 # front of the bench faces +x
DS = [71.3, 145.55]                   # Dinanath's seat
MS = [71.25, 146.45]                  # Meera's seat
BENCH2 = [76.2, 150.6]; B2YAW = -2.38 # the father's bench, facing the gulmohar bench
DINA_HEAD = [DS[0], DS[1], 1.18]      # seated head heights above the ground
MEERA_HEAD = [MS[0], MS[1], 0.86]
P, AN = 'models/props/', 'models/animals/'
SET = [{'id': 'tree', 'glb': P + 'gulmohar.glb', 'at': TREE, 'yaw': 0.4},
       {'id': 'bench', 'glb': P + 'park_bench.glb', 'at': BENCH, 'yaw': 0}]
BENCH2_PROP = {'id': 'bench2', 'glb': P + 'park_bench.glb', 'at': BENCH2, 'yaw': B2YAW}


def birds(spec):
    """perched birds: (x, y, yaw) or hopping (path of [t, x, y])"""
    out = []
    for i, b in enumerate(spec):
        if isinstance(b, dict):
            out.append({'id': f'bird{i}', 'glb': AN + 'bird_perch.glb', **b})
        else:
            out.append({'id': f'bird{i}', 'glb': AN + 'bird_perch.glb', 'at': [b[0], b[1]], 'yaw': b[2]})
    return out


FLOCK = [(72.75, 145.0, 2.2), (73.3, 146.35, 3.4), (72.55, 147.05, 4.1), (73.9, 145.6, 2.9), (74.3, 146.9, 3.7)]


def flyover(t0, y0=138.0, x=73.5, z=5.5, n=3):
    return [{'id': f'fly{k}', 'glb': AN + 'bird_fly.glb', 'z': z + k * 0.4, 'half': 0.1, 'show': [t0, t0 + 7],
             'path': [[t0 + k * 0.35, x + k * 0.7, y0 - k * 0.5], [t0 + 3 + k * 0.35, x - 1.5 + k * 0.7, y0 + 10], [t0 + 6 + k * 0.35, x - 3 + k * 0.7, y0 + 20]]} for k in range(n)]


# ---------------------------------------------------------------- timing helpers
def lay(scene, t0, gap=0.5, gaps=None):
    """lines of a scene laid end to end from t0: [(id, who, text, t, dur)]"""
    ids = sorted([k for k, v in LINES.items() if v['scene'] == scene], key=lambda k: int(k.rsplit('_', 1)[1]))
    out, t = [], t0
    for i, k in enumerate(ids):
        t += (gaps or {}).get(i, 0)
        v = LINES[k]; out.append((k, v['who'], v['text'], round(t, 2), v['dur'])); t += v['dur'] + gap
    return out


def timeline(events):
    """[(t, step)] -> steps with atT and durations up to the next step"""
    events = sorted(events, key=lambda e: e[0]); out = []
    for i, (t, step) in enumerate(events):
        s = dict(step)
        if 'dur' not in s and s.get('do') not in ('walk', 'step', 'place'):
            s['dur'] = round((events[i + 1][0] - t) if i + 1 < len(events) else 99, 3)
        if t > 0: s['atT'] = round(t, 3)
        out.append(s)
    return out


def shots(cuts, end):
    """[(t, shot)] -> shots with durations"""
    out = []; cuts = sorted(cuts, key=lambda c: c[0])
    for i, (t, s) in enumerate(cuts):
        t1 = cuts[i + 1][0] if i + 1 < len(cuts) else end
        out.append({'dur': round(t1 - t, 3), **s})
    return out


def cu(actor, off, mm=65, fstop=2.4, **kw):
    s = {'name': f'{actor} close', 'lens': 'cooke', 'mm': mm, 'fstop': fstop, 'focusSnap': True,
         'from': {'actor': actor, 'offset': off}, 'look': {'actor': actor, 'bone': 'face'}, 'focus': {'actor': actor, 'bone': 'face'}}
    s.update(kw); return s


def at(p, z=None):
    return {'at': [p[0], p[1], p[2] if z is None else z] if len(p) > 2 or z is not None else list(p)}


def fixed(name, frm, look, mm=35, fstop=4, lens='cooke', focus=None, **kw):
    s = {'name': name, 'lens': lens, 'mm': mm, 'fstop': fstop, 'from': {'at': frm}, 'look': {'at': look}, 'focus': {'at': focus or look}}
    s.update(kw); return s


# seated coverage on the gulmohar bench
DINA_CU = lambda **kw: cu('dina', [1.6, 0.65, 1.12], **{'mm': 50, **kw})
MEERA_CU = lambda **kw: cu('meera', [1.35, -0.65, 0.8], **{'mm': 50, **kw})
TWO = lambda **kw: fixed('two-shot', [74.4, 146.05, 1.08], [71.35, 146.0, 0.86], mm=35, fstop=3.2, **kw)
WIDE = lambda **kw: fixed('wide', [79.0, 142.2, 1.7], [70.6, 146.2, 2.0], mm=24, fstop=5.6, lens='anamorphic', focus=[71.4, 146.0, 0.9], **kw)


def coverage(lines, start, end, plan=None):
    """one setup per line on the speaker, cut a quarter second before the line; plan overrides by index"""
    cuts = [(start, plan.get('open') if plan and 'open' in plan else WIDE())]
    for i, (k, who, text, t, d) in enumerate(lines):
        s = (plan or {}).get(i)
        if s is None:
            s = DINA_CU(drift=0.06) if who == 'dina' else MEERA_CU(drift=0.06) if who == 'meera' else None
        if s is not None: cuts.append((max(start + 0.5, t - 0.25), s))
    return cuts


def subs_voice(lines, vo=()):
    """subtitles ([t0, t1, style, text]; narration style for voice-over) and voice cues ([t, id])"""
    subs = [[t, round(t + d + 0.25, 2), 'N' if who in vo else 'D', text if who in vo else f'{NAMES[who]}: {text}'] for k, who, text, t, d in lines]
    return subs, [[t, k] for k, who, text, t, d in lines]


# ---------------------------------------------------------------- scenes
FILMS, PARTS = {}, []


SEAT_REST = {'armL.fwd': 0.1, 'armL.elbow': 0.3, 'armR.fwd': 0.1, 'armR.elbow': 0.3}


def part(fid, title, card, script, lines, vo=()):
    for a in script.get('actors', []):          # the old man's seated arms rest instead of reaching out
        if a.get('arch') == 'aaina_seth_old':
            for st in a.get('timeline', []):
                if st.get('do') == 'sit': st['pose'] = {**SEAT_REST, **(st.get('pose') or {})}
    script['voice'] = [[t, k] + ([] if who in vo else [who]) for k, who, text, t, d in lines]
    FILMS[fid] = {'title': title, 'town': 'hide', **script}
    subs, cues = subs_voice(lines, vo)
    PARTS.append({'film': fid, 'card': card, 'subs': subs, 'voice': cues})


def sprinkle(t0, t1, face='tired', at=None, hand='R', period=1.7):
    """seated, scattering crumbs: the hand swings out and back"""
    ev, t, k = [], t0, 0
    out = {f'arm{hand}.fwd': 0.8, f'arm{hand}.out': 0.3, f'arm{hand}.elbow': 0.45, f'arm{hand}.wrist': 0.35}
    while t < t1 - 0.2:
        ev.append((t, {'do': 'sit', 'face': face, 'pose': out if k % 2 == 0 else {}, **({'at': at} if at else {})}))
        t += period * (0.55 if k % 2 == 0 else 0.45); k += 1
    return ev


GIVE_R = {'armR.fwd': 0.8, 'armR.elbow': 0.6, 'armR.wrist': -0.2, 'armR.out': -0.15, 'spineFwd': 0.12}
TAKE_L = {'armL.fwd': 0.95, 'armL.elbow': 0.6, 'armL.out': -0.2, 'spineFwd': 0.1}
HOLD_BOTH = {'armL.fwd': 0.7, 'armL.elbow': 1.0, 'armR.fwd': 0.7, 'armR.elbow': 1.0, 'armL.out': -0.1, 'armR.out': -0.1, 'headFwd': 0.25}
MEERA = {'id': 'meera', 'arch': 'pinky_schoolgirl', 'heightM': 1.15}
DINA = {'id': 'dina', 'arch': 'aaina_seth_old'}
PAPA = {'id': 'papa', 'arch': 'aarav'}
KID_SIT = 0.2

# 1 ── The Bench and the Birds ------------------------------------------------------------------
L1 = lay('S1', 12.6, gaps={2: 0.9, 3: 0.4})
end1 = 30.0
part('utt-1', 'Under the Tree 1: The Bench and the Birds', 'Scene 1 · The Bench and the Birds', {
    'tod': [16.95, 17.15], 'todSpan': 32, 'weather': 'clear', 'palette': 'golden', 'grade': 'golden', 'rays': 1, 'bloom': 0.1,
    'marks': {'dina': DS, 'meera0': [80.6, 139.2], 'papa0': [81.4, 139.9], 'meeraStop': [75.0, 147.4], 'papaStop': [75.8, 148.0],
              'meeraOut': [73.2, 157.5], 'papaOut': [74.0, 158.0], 'feed': [73.3, 146.2, 0.15]},
    'props': SET + birds(FLOCK) + flyover(1.0),
    'actors': [
        {**DINA, 'start': 'dina', 'yaw': 0, 'holds': [{'glb': P + 'paper_bag.glb', 'hand': 'L', 't': [0, 99], 'upright': True, 'offset': [0, 0, -0.05]}],
         'timeline': timeline(sprinkle(0, 15.5, 'tired', 'feed') + [(15.5, {'do': 'sit', 'face': 'tired', 'at': 'meera'}), (18.3, {'do': 'sit', 'face': 'kind', 'at': 'meera'}),
                                                                   (22.5, {'do': 'sit', 'face': 'content', 'at': 'papa'}), (24.8, {'do': 'sit', 'face': 'kind', 'at': 'meeraOut'})])},
        {**MEERA, 'start': 'meera0', 'yaw': 2.2, 'timeline': timeline([(0, {'do': 'idle', 'face': 'smile'}), (4.6, {'do': 'walk', 'to': 'meeraStop', 'speed': 0.82, 'face': 'smile'}),
                                                                       (16.8, {'do': 'look', 'at': DINA_HEAD, 'face': 'calm'}), (19.6, {'do': 'look', 'at': 'papa', 'face': 'calm'}),
                                                                       (23.6, {'do': 'walk', 'to': 'meeraOut', 'speed': 0.8, 'face': 'calm'})])},
        {**PAPA, 'start': 'papa0', 'yaw': 2.2, 'timeline': timeline([(0, {'do': 'idle'}), (4.6, {'do': 'walk', 'to': 'papaStop', 'speed': 0.82, 'face': 'content'}),
                                                                     (17.0, {'do': 'look', 'at': DINA_HEAD, 'face': 'kind'}), (19.0, {'do': 'look', 'at': 'meera', 'face': 'kind'}),
                                                                     (23.8, {'do': 'walk', 'to': 'papaOut', 'speed': 0.8, 'face': 'calm'})])},
    ],
    'shots': shots([
        (0, {'name': 'from the crown to the bench', 'lens': 'anamorphic', 'mm': 28, 'fstop': 5.6, 'ease': 'inout',
             'from': {'at': [80.5, 140.8, 3.4]}, 'to': {'at': [76.4, 146.4, 1.45]}, 'look': {'at': [69.4, 146.0, 3.0]}, 'lookTo': {'at': [71.4, 145.9, 0.85]}, 'focus': {'at': [71.4, 145.9, 0.9]}}),
        (7.0, {'name': 'feeding the birds', 'lens': 'cooke', 'mm': 50, 'fstop': 2.8, 'drift': 0.12,
               'from': {'actor': 'dina', 'offset': [3.4, -1.7, 1.0]}, 'look': {'actor': 'dina', 'bone': 'chest'}, 'focus': {'actor': 'dina', 'bone': 'face'}}),
        (11.6, fixed('they pass, he stays', [75.4, 141.6, 1.25], [71.4, 145.8, 0.95], mm=35, fstop=2.8, focus=[71.4, 145.7, 1.1])),
        (L1[1][3] - 0.25, {'name': 'father and daughter', 'lens': 'cooke', 'mm': 50, 'fstop': 2.8, 'follow': 0.5,
                'from': {'at': [79.6, 150.6, 1.25]}, 'look': {'actor': 'meera', 'bone': 'chest'}, 'focus': {'actor': 'meera', 'bone': 'face'}}),
        (17.6, {'name': 'eyes meet', 'lens': 'cooke', 'mm': 65, 'fstop': 2.2, 'focusSnap': True, 'ease': 'in',
                'from': {'actor': 'dina', 'offset': [2.3, 0.45, 1.0]}, 'to': {'actor': 'dina', 'offset': [1.35, 0.4, 1.05]}, 'look': {'actor': 'dina', 'bone': 'face'}, 'focus': {'actor': 'dina', 'bone': 'face'}}),
        (L1[2][3] - 0.25, cu('meera', [1.5, -0.3, 1.0], mm=50)),
        (L1[3][3] - 0.25, cu('papa', [1.7, 0.6, 1.62], mm=50, drift=0.08)),
        (24.0, {'name': 'grief softens', 'lens': 'cooke', 'mm': 75, 'fstop': 2.0, 'focusSnap': True, 'drift': 0.18, 'ease': 'in',
                'from': {'actor': 'dina', 'offset': [1.5, 0.2, 1.08]}, 'look': {'actor': 'dina', 'bone': 'face'}, 'focus': {'actor': 'dina', 'bone': 'face'}, 'fadeOut': 1.6}),
    ], end1),
}, L1)

# 2 ── A Question and a Tale ----------------------------------------------------------------------
L2 = lay('S2', 7.6, gap=0.55)
t_give = L2[1][3] - 1.6; t_swap = L2[1][3] + 0.2
t_sitdown = L2[4][3] - 0.6               # she sits during the toffee insert
end2 = L2[-1][3] + L2[-1][4] + 4.5
part('utt-2', 'Under the Tree 2: A Question and a Tale', 'Scene 2 · A Question and a Tale', {
    'tod': [16.75, 16.95], 'todSpan': end2, 'weather': 'clear', 'palette': 'golden', 'grade': 'golden', 'rays': 1, 'bloom': 0.09,
    'marks': {'dina': DS, 'meera0': [75.3, 149.3], 'ask': [72.25, 146.55], 'seat': MS, 'papa': BENCH2},
    'props': SET + [BENCH2_PROP] + birds(FLOCK[:3]),
    'actors': [
        {**DINA, 'start': 'dina', 'yaw': 0, 'holds': [{'glb': P + 'toffee.glb', 'hand': 'R', 't': [t_give - 0.8, t_swap], 'offset': [0, 0, 0]}],
         'timeline': timeline([(0, {'do': 'sit', 'face': 'calm', 'at': [74, 146, 0.1]}), (5.5, {'do': 'sit', 'face': 'calm', 'at': 'meera'}),
                               (t_give, {'do': 'sit', 'face': 'kind', 'at': 'meera', 'pose': GIVE_R}), (t_swap + 0.5, {'do': 'sit', 'face': 'calm', 'at': 'meera'}),
                               (L2[3][3], {'do': 'sit', 'face': 'tired', 'at': [76, 141, 2.5]}), (t_sitdown + 0.8, {'do': 'sit', 'face': 'calm', 'at': MEERA_HEAD}),
                               (L2[5][3], {'do': 'sit', 'face': 'content', 'at': [74.5, 146.5, 0.2]}), (L2[7][3], {'do': 'sit', 'face': 'kind', 'at': MEERA_HEAD}),
                               (L2[9][3], {'do': 'sit', 'face': 'smile', 'at': MEERA_HEAD}), (L2[11][3], {'do': 'sit', 'face': 'content', 'at': MEERA_HEAD})])},
        {**MEERA, 'start': 'meera0', 'yaw': -2.4, 'holds': [{'glb': P + 'toffee.glb', 'hand': 'L', 't': [t_swap, 99], 'offset': [0, 0, 0]}],
         'timeline': timeline([(0, {'do': 'idle', 'face': 'calm'}), (0.8, {'do': 'walk', 'to': 'ask', 'speed': 0.62, 'face': 'calm'}),
                               (7.0, {'do': 'look', 'at': DINA_HEAD, 'face': 'calm'}), (t_give + 0.5, {'do': 'receive', 'at': DINA_HEAD, 'face': 'smile'}),
                               (t_swap + 0.6, {'do': 'look', 'at': DINA_HEAD, 'face': 'calm'}),
                               (t_sitdown, {'do': 'place', 'to': 'seat', 'yaw': 0}), (t_sitdown + 0.05, {'do': 'sit', 'crouch': KID_SIT, 'face': 'calm', 'at': DINA_HEAD}),
                               (L2[6][3], {'do': 'sit', 'crouch': KID_SIT, 'face': 'smile', 'at': [74.5, 146.5, 0.2]}),
                               (L2[8][3], {'do': 'sit', 'crouch': KID_SIT, 'face': 'hesitant', 'at': DINA_HEAD}), (L2[10][3], {'do': 'sit', 'crouch': KID_SIT, 'face': 'smile', 'at': DINA_HEAD})])},
        {**PAPA, 'start': 'papa', 'yaw': B2YAW, 'timeline': timeline([(0, {'do': 'sit', 'face': 'content', 'at': 'meera'}), (L2[9][3], {'do': 'sit', 'face': 'smile', 'at': 'meera'})])},
    ],
    'shots': shots([
        (0, {'name': 'over the father: focus pulls to them', 'lens': 'cooke', 'mm': 40, 'fstop': 2.0,
             'from': {'actor': 'papa', 'offset': [-0.75, -0.42, 1.25]}, 'look': {'at': [72.0, 146.2, 0.95]}, 'focus': {'actor': 'papa', 'bone': 'head'},
             'rack': {'to': {'at': [71.8, 146.2, 1.0]}, 'after': 2.8, 'dur': 1.4}}),
        (L2[0][3] - 0.25, cu('meera', [1.2, 0.45, 0.95], mm=50)),
        (L2[1][3] - 2.0, {'name': 'the toffee', 'lens': 'cooke', 'mm': 40, 'fstop': 3.2, 'focusSnap': True,
                           'from': {'actor': 'dina', 'offset': [2.0, 1.2, 1.0]}, 'look': {'actor': 'dina', 'bone': 'handR'}, 'focus': {'actor': 'dina', 'bone': 'handR'}}),
        (L2[2][3] - 0.25, cu('meera', [1.2, 0.45, 0.95], mm=50)),
        (L2[3][3] - 0.25, DINA_CU(drift=0.06)),
        (t_sitdown - 0.3, WIDE()),
    ] + [c for c in coverage(L2[5:], L2[5][3], end2, {1: TWO(drift=0.05), 5: TWO(drift=0.05)})[1:]] + [
        (end2 - 4.2, {'name': 'side by side', 'lens': 'anamorphic', 'mm': 28, 'fstop': 4, 'ease': 'in',
                      'from': {'at': [75.6, 144.0, 1.3]}, 'to': {'at': [77.0, 143.2, 1.9]}, 'look': {'at': [71.3, 146.0, 1.0]}, 'focus': {'at': [71.3, 146.0, 0.9]}, 'fadeOut': 1.5}),
    ], end2),
}, L2)

# 3 ── The Gift of Memory --------------------------------------------------------------------------
L3a = lay('S3a', 4.6, gap=0.6)
L3b = lay('S3b', L3a[-1][3] + L3a[-1][4] + 0.8, gap=0.5)
L3 = L3a + L3b
t_g = 1.0; t_h = 4.1
end3 = L3[-1][3] + L3[-1][4] + 4.0
PAPA_STAND = [74.3, 149.2]
part('utt-3', 'Under the Tree 3: The Gift of Memory', 'Scene 3 · The Gift of Memory', {
    'tod': [17.35, 17.5], 'todSpan': end3, 'weather': 'clear', 'palette': 'golden', 'grade': 'golden', 'rays': 1, 'bloom': 0.12,
    'marks': {'dina': DS, 'seat': MS, 'papa': PAPA_STAND},
    'props': SET + [BENCH2_PROP] + birds(FLOCK[1:4]),
    'actors': [
        {**DINA, 'start': 'dina', 'yaw': 0, 'holds': [{'glb': P + 'gift_paper.glb', 'hand': 'R', 't': [0, t_h], 'rot': [0, 0, 0]}],
         'timeline': timeline([(0, {'do': 'sit', 'face': 'calm', 'at': MEERA_HEAD}), (t_g, {'do': 'sit', 'face': 'kind', 'at': MEERA_HEAD, 'pose': GIVE_R}),
                               (t_h + 0.4, {'do': 'sit', 'face': 'kind', 'at': MEERA_HEAD}), (L3[2][3], {'do': 'sit', 'face': 'grateful', 'at': MEERA_HEAD}),
                               (L3[4][3], {'do': 'sit', 'face': 'content', 'at': MEERA_HEAD}), (L3b[0][3], {'do': 'sit', 'face': 'smile', 'at': 'papa'}),
                               (L3b[1][3], {'do': 'sit', 'face': 'smile', 'at': MEERA_HEAD})])},
        {**MEERA, 'start': 'seat', 'yaw': 0, 'holds': [{'glb': P + 'gift_paper.glb', 'hand': 'L', 't': [t_h, 99], 'rot': [0, 0, 0]}],
         'timeline': timeline([(0, {'do': 'sit', 'crouch': KID_SIT, 'face': 'calm', 'at': DINA_HEAD}), (t_g + 1.6, {'do': 'sit', 'crouch': KID_SIT, 'face': 'calm', 'at': DINA_HEAD, 'pose': TAKE_L}),
                               (t_h + 0.5, {'do': 'sit', 'crouch': KID_SIT, 'face': 'calm', 'at': DINA_HEAD, 'pose': HOLD_BOTH}),
                               (L3[1][3], {'do': 'sit', 'crouch': KID_SIT, 'face': 'hesitant', 'at': DINA_HEAD}),
                               (L3[3][3], {'do': 'sit', 'crouch': KID_SIT, 'face': 'calm', 'at': DINA_HEAD}),
                               (L3b[0][3] + 0.3, {'do': 'sit', 'crouch': KID_SIT, 'face': 'calm', 'at': 'papa'}),
                               (L3b[1][3], {'do': 'sit', 'crouch': KID_SIT, 'face': 'smile', 'at': DINA_HEAD})])},
        {**PAPA, 'start': 'papa', 'yaw': -2.35, 'timeline': timeline([(0, {'do': 'look', 'at': MEERA_HEAD, 'face': 'content'}), (L3b[0][3] + L3b[0][4] + 0.3, {'do': 'look', 'at': MEERA_HEAD, 'face': 'smile'})])},
    ],
    'shots': shots([
        (0, {'name': 'his hands, the parcel', 'lens': 'cooke', 'mm': 50, 'fstop': 2.8, 'focusSnap': True, 'ease': 'in',
             'from': {'actor': 'dina', 'offset': [2.2, 1.3, 1.0]}, 'to': {'actor': 'dina', 'offset': [1.6, 1.0, 0.9]}, 'look': {'actor': 'dina', 'bone': 'handR'}, 'focus': {'actor': 'dina', 'bone': 'handR'}}),
        (L3[0][3] - 0.25, DINA_CU(drift=0.08)),
        (L3[1][3] - 0.25, MEERA_CU()),
        (L3[2][3] - 0.25, {'name': 'over the father', 'lens': 'cooke', 'mm': 50, 'fstop': 2.4,
                           'from': {'actor': 'papa', 'offset': [-0.6, 0.38, 1.55]}, 'look': {'at': [71.3, 146.0, 0.95]}, 'focus': {'at': [71.3, 146.0, 1.0]}}),
        (L3[3][3] - 0.25, MEERA_CU()),
        (L3[4][3] - 0.25, DINA_CU(drift=0.08)),
        (L3b[0][3] - 0.25, cu('papa', [1.6, 0.4, 1.62], mm=50, drift=0.06)),
        (L3b[1][3] - 0.25, MEERA_CU()),
        (L3b[1][3] + L3b[1][4] + 0.2, {'name': 'flare', 'lens': 'anamorphic', 'mm': 32, 'fstop': 2.8, 'ease': 'in', 'bloom': 0.2,
                                        'from': {'at': [75.2, 144.8, 1.15]}, 'to': {'at': [74.4, 145.2, 1.05]}, 'look': {'at': [71.3, 146.0, 0.95]}, 'focus': {'at': [71.3, 146.0, 0.95]}, 'fadeOut': 1.8}),
    ], end3),
}, L3)

# 4 ── Empty Hand ---------------------------------------------------------------------------------
L4 = lay('S4', 5.2)
end4 = 17.0
NB = {'glb': P + 'red_notebook.glb', 'hand': 'R', 'rot': [0, 0, 1.5708]}
part('utt-4', 'Under the Tree 4: Empty Hand', 'Scene 4 · Empty Hand', {
    'tod': [15.6, 15.6], 'todSpan': 30, 'weather': 'clear', 'palette': 'golden', 'grade': 'bleach', 'rays': 0, 'bloom': 0.02,
    'marks': {'seat': [71.25, 146.05]},
    'props': SET + [BENCH2_PROP] + birds(FLOCK[3:]),
    'actors': [
        {**MEERA, 'start': 'seat', 'yaw': 0, 'holds': [{**NB, 't': [0, 99]}],
         'timeline': timeline([(0, {'do': 'sit', 'crouch': KID_SIT, 'face': 'ashamed', 'pose': HOLD_BOTH}), (9.0, {'do': 'sit', 'crouch': KID_SIT, 'face': 'worried', 'at': BENCH2 + [1.0]}),
                               (13.0, {'do': 'sit', 'crouch': KID_SIT, 'face': 'ashamed', 'pose': HOLD_BOTH})])},
    ],
    'shots': shots([
        (0, {'name': 'the notebook, no hand beside it', 'lens': 'macro', 'mm': 50, 'fstop': 2.8, 'focusSnap': True, 'handheld': 0.35,
             'from': {'actor': 'meera', 'offset': [1.1, -0.45, 0.75]}, 'look': {'actor': 'meera', 'bone': 'hands'}, 'focus': {'actor': 'meera', 'bone': 'hands'}}),
        (4.4, cu('meera', [1.4, 0.35, 0.8], mm=50, fstop=2.0, handheld=0.3)),
        (9.0, fixed('the empty bench', [77.4, 141.6, 1.3], [71.3, 146.0, 0.75], mm=50, fstop=2.0, handheld=0.22,
                    rack={'to': {'at': BENCH2 + [0.6]}, 'after': 1.4, 'dur': 1.6})),
        (13.0, fixed('alone under the tree', [76.8, 147.8, 1.6], [70.0, 146.0, 1.6], mm=28, fstop=5.6, lens='anamorphic', focus=[71.3, 146.0, 0.8], handheld=0.15, fadeOut=1.8)),
    ], end4),
}, L4, vo=('meera',))

# 5 ── Feeding Light ------------------------------------------------------------------------------
L5 = lay('S5', 10.2, gap=0.6)
t_bag = L5[4][3] + 2.0
t_hop = L5[5][3] - 1.6
end5 = L5[-1][3] + L5[-1][4] + 4.0
hop = {'path': [[0, 74.6, 146.9], [t_hop, 74.6, 146.9], [t_hop + 0.25, 74.1, 146.8], [t_hop + 0.55, 73.6, 146.7], [t_hop + 0.8, 73.15, 146.6], [t_hop + 1.1, 72.6, 146.55]], 'brake': True, 'half': 0.05}
part('utt-5', 'Under the Tree 5: Feeding Light', 'Scene 5 · Feeding Light', {
    'tod': [17.2, 17.4], 'todSpan': end5, 'weather': 'clear', 'palette': 'golden', 'grade': 'golden', 'rays': 1, 'bloom': 0.11,
    'marks': {'seat': MS, 'dina0': [76.8, 140.6], 'near': [72.3, 145.3], 'dina': DS, 'feed': [73.0, 146.6, 0.1]},
    'props': SET + birds(FLOCK[:4] + [hop]),
    'actors': [
        {**MEERA, 'start': 'seat', 'yaw': 0, 'holds': [{**NB, 'hand': 'L', 't': [0, 99]}, {'glb': P + 'paper_bag.glb', 'hand': 'R', 't': [t_bag, 99], 'upright': True, 'offset': [0, 0, -0.05]}],
         'timeline': timeline([(0, {'do': 'sit', 'crouch': KID_SIT, 'face': 'ashamed'}), (5.0, {'do': 'sit', 'crouch': KID_SIT, 'face': 'hesitant', 'at': 'dina'}),
                               (9.0, {'do': 'sit', 'crouch': KID_SIT, 'face': 'ashamed', 'at': DINA_HEAD}), (L5[3][3], {'do': 'sit', 'crouch': KID_SIT, 'face': 'worried', 'at': [73, 146.5, 0.1]}),
                               (t_bag - 0.9, {'do': 'sit', 'crouch': KID_SIT, 'face': 'hesitant', 'at': DINA_HEAD, 'pose': {'armR.fwd': 0.9, 'armR.elbow': 0.6, 'armR.out': 0.2}}),
                               (t_bag + 0.6, {'do': 'sit', 'crouch': KID_SIT, 'face': 'hesitant', 'at': 'feed'})]
                              + [(t + 0.0, {**s, 'crouch': KID_SIT}) for t, s in sprinkle(t_bag + 1.6, t_hop + 1.2, 'calm', 'feed')]
                              + [(t_hop + 1.2, {'do': 'sit', 'crouch': KID_SIT, 'face': 'smile', 'at': [72.6, 146.55, 0.1]}), (L5[6][3], {'do': 'sit', 'crouch': KID_SIT, 'face': 'smile', 'at': DINA_HEAD})])},
        {**DINA, 'start': 'dina0', 'yaw': 2.0, 'holds': [{'glb': P + 'paper_bag.glb', 'hand': 'L', 't': [0, t_bag], 'upright': True, 'offset': [0, 0, -0.05]}],
         'timeline': timeline([(0, {'do': 'walk', 'to': 'near', 'speed': 0.62, 'face': 'worried'}), (8.4, {'do': 'place', 'to': 'dina', 'yaw': 0}),
                               (8.45, {'do': 'sit', 'face': 'worried', 'at': MEERA_HEAD}), (L5[2][3], {'do': 'sit', 'face': 'kind', 'at': MEERA_HEAD}),
                               (t_bag - 1.4, {'do': 'sit', 'face': 'kind', 'at': MEERA_HEAD, 'pose': {'armL.fwd': 1.0, 'armL.elbow': 0.45, 'armL.out': -0.2, 'spineFwd': 0.1}}),
                               (t_bag + 0.5, {'do': 'sit', 'face': 'content', 'at': MEERA_HEAD}), (t_hop + 1.0, {'do': 'sit', 'face': 'smile', 'at': [72.6, 146.55, 0.1]}),
                               (L5[6][3], {'do': 'sit', 'face': 'smile', 'at': MEERA_HEAD})])},
    ],
    'shots': shots([
        (0, {'name': 'birds in the foreground', 'lens': 'anamorphic', 'mm': 35, 'fstop': 2.8,
             'from': {'at': [74.9, 145.4, 0.32]}, 'look': {'at': [71.4, 146.2, 0.8]}, 'focus': {'at': [73.3, 146.35, 0.12]}, 'rack': {'to': {'at': [71.3, 146.3, 0.85]}, 'after': 2.2, 'dur': 1.5}}),
        (5.0, {'name': 'he sees her', 'lens': 'cooke', 'mm': 50, 'fstop': 2.8, 'follow': 0.45,
               'from': {'at': [74.4, 149.2, 1.45]}, 'look': {'actor': 'dina', 'bone': 'chest'}, 'focus': {'actor': 'dina', 'bone': 'face'}}),
        (8.3, TWO()),
        (L5[0][3] - 0.25, DINA_CU()),
        (L5[1][3] - 0.25, MEERA_CU()),
        (L5[2][3] - 0.25, {'name': 'rack between them', 'lens': 'cooke', 'mm': 65, 'fstop': 2.0, 'from': {'at': [71.85, 143.35, 1.0]},
                           'look': {'at': [71.3, 146.0, 0.98]}, 'focus': {'actor': 'dina', 'bone': 'face'}, 'rack': {'to': {'actor': 'meera', 'bone': 'face'}, 'after': 4.6, 'dur': 1.2}}),
        (L5[3][3] + 1.0, MEERA_CU()),
        (L5[4][3] - 0.25, DINA_CU()),
        (t_bag - 1.0, {'name': 'the bag passes', 'lens': 'macro', 'mm': 50, 'fstop': 4, 'from': {'at': [72.6, 145.0, 0.95]}, 'look': {'at': [71.4, 146.0, 0.7]}, 'focus': {'at': [71.4, 146.0, 0.7]}}),
        (t_bag + 1.4, fixed('crumbs and birds', [74.3, 147.6, 0.4], [72.5, 146.4, 0.35], mm=40, fstop=2.8, lens='anamorphic', focus=[72.9, 146.6, 0.12])),
        (L5[5][3] - 0.25, MEERA_CU(drift=0.06)),
        (L5[6][3] - 0.25, DINA_CU(drift=0.06)),
        (L5[6][3] + L5[6][4] + 0.2, {'name': 'silhouettes', 'lens': 'anamorphic', 'mm': 28, 'fstop': 4, 'ease': 'in',
                                      'from': {'at': [74.8, 147.4, 0.55]}, 'to': {'at': [75.6, 147.9, 0.9]}, 'look': {'at': [71.3, 146.0, 0.95]}, 'focus': {'at': [72.6, 146.55, 0.2]}, 'fadeOut': 1.8}),
    ], end5),
}, L5)

# 6 ── Becoming ----------------------------------------------------------------------------------
L6 = lay('S6', 2.6, gap=0.6)
end6 = L6[-1][3] + L6[-1][4] + 4.0
WALK_X_M, WALK_X_D = 74.55, 73.8
stopT = 21.6
part('utt-6', 'Under the Tree 6: Becoming', 'Scene 6 · Becoming', {
    'tod': [17.7, 17.95], 'todSpan': end6, 'weather': 'clear', 'palette': 'golden', 'grade': 'golden', 'rays': 1, 'bloom': 0.13,
    'marks': {'m0': [WALK_X_M, 140.6], 'd0': [WALK_X_D, 140.4], 'm1': [WALK_X_M, 151.4], 'd1': [WALK_X_D, 151.2]},
    'props': SET + [BENCH2_PROP] + birds(FLOCK[:2]) + flyover(stopT + 2.0, y0=141.0, x=72.0),
    'actors': [
        {**MEERA, 'start': 'm0', 'yaw': 1.5708, 'holds': [{**NB, 't': [0, 99]}],
         'timeline': timeline([(0, {'do': 'walk', 'to': 'm1', 'speed': 0.52, 'face': 'content'}), (stopT, {'do': 'look', 'at': 'dina', 'face': 'content'}),
                               (L6[8][3], {'do': 'look', 'at': 'dina', 'face': 'smile'})])},
        {**DINA, 'start': 'd0', 'yaw': 1.5708, 'timeline': timeline([(0, {'do': 'walk', 'to': 'd1', 'speed': 0.52, 'face': 'content'}),
                                                                     (stopT, {'do': 'look', 'at': 'meera', 'face': 'kind'}), (L6[8][3] + 1.0, {'do': 'look', 'at': 'meera', 'face': 'smile'})])},
    ],
    'shots': shots([
        (0, {'name': 'side by side, the bench behind', 'lens': 'anamorphic', 'mm': 32, 'fstop': 2.8, 'follow': 0.25,
             'from': {'actor': 'meera', 'offset': [0.3, -3.4, 1.1]}, 'look': {'actor': 'meera', 'at': [0.2, 0.4, 0.95]}, 'focus': {'actor': 'meera', 'bone': 'face'}}),
        (L6[1][3] - 0.25, {'name': 'leading him', 'lens': 'cooke', 'mm': 50, 'fstop': 2.4, 'follow': 0.2, 'focusSnap': True,
                           'from': {'actor': 'dina', 'offset': [2.4, -0.35, 1.5]}, 'look': {'actor': 'dina', 'bone': 'face'}, 'focus': {'actor': 'dina', 'bone': 'face'}}),
        (L6[2][3] - 0.25, {'name': 'leading her', 'lens': 'cooke', 'mm': 50, 'fstop': 2.4, 'follow': 0.2, 'focusSnap': True,
                           'from': {'actor': 'meera', 'offset': [2.0, 0.3, 0.95]}, 'look': {'actor': 'meera', 'bone': 'face'}, 'focus': {'actor': 'meera', 'bone': 'face'}}),
        (L6[3][3] - 0.25, {'name': 'side dolly', 'lens': 'anamorphic', 'mm': 35, 'fstop': 2.8, 'follow': 0.25,
                           'from': {'actor': 'dina', 'offset': [0.0, -4.0, 1.25]}, 'look': {'actor': 'dina', 'at': [0.0, -0.4, 1.1]}, 'focus': {'actor': 'meera', 'bone': 'face'}}),
        (stopT - 0.3, {'name': 'they stop, golden hour', 'lens': 'anamorphic', 'mm': 40, 'fstop': 2.4,
                       'from': {'at': [77.6, 150.0, 1.15]}, 'look': {'at': [74.2, 151.3, 1.05]}, 'focus': {'at': [74.4, 151.3, 1.0]}}),
        (L6[4][3] - 0.25, cu('meera', [1.4, 0.6, 1.0], mm=50)),
        (L6[5][3] - 0.25, cu('dina', [1.6, -0.6, 1.5], mm=50)),
        (L6[6][3] - 0.25, cu('meera', [1.4, 0.6, 1.0], mm=50)),
        (L6[7][3] - 0.25, cu('dina', [1.6, -0.6, 1.5], mm=50)),
        (L6[8][3] - 0.25, cu('meera', [1.4, 0.6, 1.0], mm=50)),
        (L6[8][3] + L6[8][4] + 0.4, {'name': 'golden wide', 'lens': 'anamorphic', 'mm': 24, 'fstop': 5.6, 'ease': 'in',
                                      'from': {'at': [79.5, 154.5, 1.4]}, 'to': {'at': [80.8, 155.6, 2.6]}, 'look': {'at': [72.0, 149.0, 1.6]}, 'focus': {'at': [74.2, 151.3, 1.0]}, 'fadeOut': 2.0}),
    ], end6),
}, L6)

# 7 ── The Reveal ---------------------------------------------------------------------------------
L7 = lay('S7', 4.4, gap=0.7, gaps={1: 0.3, 3: 0.6, 5: 0.6})
t_d0, t_d1 = 1.2, 4.0
LAP = [MS[0] + 0.32, MS[1] - 0.02, 0.66]
end7 = L7[-1][3] + L7[-1][4] + 9.5
part('utt-7', 'Under the Tree 7: The Reveal', 'Scene 7 · The Reveal', {
    'tod': [17.95, 18.1], 'todSpan': end7, 'weather': 'clear', 'palette': 'golden', 'grade': 'kodak2383', 'rays': 1, 'bloom': 0.12,
    'marks': {'dina': DS, 'seat': MS, 'lap': LAP},
    'props': SET + [BENCH2_PROP] + birds(FLOCK[2:4]),
    'actors': [
        {**DINA, 'start': 'dina', 'yaw': 0, 'holds': [{'glb': P + 'drawing.glb', 'hand': 'R', 't': [0, t_d1], 'rot': [1.5708, 0, 0]}],
         'timeline': timeline([(0, {'do': 'sit', 'face': 'calm', 'at': MEERA_HEAD}), (t_d0, {'do': 'sit', 'face': 'calm', 'at': MEERA_HEAD, 'pose': GIVE_R}),
                               (t_d1 + 0.3, {'do': 'sit', 'face': 'calm', 'at': MEERA_HEAD}), (L7[2][3], {'do': 'sit', 'face': 'kind', 'at': MEERA_HEAD}),
                               (L7[4][3], {'do': 'sit', 'face': 'worried', 'at': MEERA_HEAD}), (L7[5][3] + 1.0, {'do': 'sit', 'face': 'kind', 'at': MEERA_HEAD})])},
        {**MEERA, 'start': 'seat', 'yaw': 0, 'holds': [{'glb': P + 'drawing.glb', 'at': 'lap', 't': [t_d1, 99], 'yaw': 0}],
         'timeline': timeline([(0, {'do': 'sit', 'crouch': KID_SIT, 'face': 'calm', 'at': DINA_HEAD}), (t_d0 + 1.2, {'do': 'sit', 'crouch': KID_SIT, 'face': 'calm', 'at': DINA_HEAD, 'pose': TAKE_L}),
                               (t_d1 + 0.2, {'do': 'sit', 'crouch': KID_SIT, 'face': 'hesitant', 'at': LAP, 'pose': HOLD_BOTH}),
                               (L7[1][3] - 0.3, {'do': 'sit', 'crouch': KID_SIT, 'face': 'shock', 'at': DINA_HEAD}),
                               (L7[2][3] + 6.0, {'do': 'sit', 'crouch': KID_SIT, 'face': 'worried', 'at': LAP, 'pose': HOLD_BOTH}),
                               (L7[3][3] - 0.3, {'do': 'sit', 'crouch': KID_SIT, 'face': 'pain', 'at': DINA_HEAD}),
                               (L7[5][3] - 0.2, {'do': 'sit', 'crouch': KID_SIT, 'face': 'pain', 'at': LAP, 'pose': HOLD_BOTH})])},
    ],
    'shots': shots([
        (0, TWO(drift=0.04)),
        (L7[0][3] - 0.25, DINA_CU(drift=0.05)),
        (L7[1][3] - 0.25, MEERA_CU()),
        (L7[2][3] - 0.25, DINA_CU(drift=0.12)),
        (L7[2][3] + 5.2, {'name': 'the drawing', 'lens': 'macro', 'mm': 50, 'fstop': 4, 'ease': 'in', 'focusSnap': True,
                          'from': {'at': [LAP[0] + 0.42, LAP[1] + 0.05, 1.45]}, 'to': {'at': [LAP[0] + 0.2, LAP[1] + 0.02, 1.25]}, 'look': {'at': [LAP[0], LAP[1], 0.5]}, 'focus': {'at': [LAP[0], LAP[1], 0.52]}}),
        (L7[2][3] + 10.8, MEERA_CU(drift=0.15)),
        (L7[3][3] - 0.25, MEERA_CU(mm=65)),
        (L7[4][3] - 0.25, DINA_CU(drift=0.06)),
        (L7[5][3] - 0.25, {'name': 'push into her eyes', 'lens': 'cooke', 'mm': 85, 'fstop': 1.8, 'focusSnap': True, 'ease': 'in',
                           'from': {'actor': 'meera', 'offset': [1.4, -0.35, 0.74]}, 'to': {'actor': 'meera', 'offset': [0.8, -0.22, 0.73]}, 'look': {'actor': 'meera', 'bone': 'face'}, 'focus': {'actor': 'meera', 'bone': 'face'}}),
        (L7[5][3] + L7[5][4] + 1.4, {'name': 'where her father stood', 'lens': 'helios', 'mm': 50, 'fstop': 1.4, 'bloom': 0.32, 'rays': 1,
                                      'from': {'at': [72.6, 147.0, 1.1]}, 'look': {'at': [BENCH2[0], BENCH2[1], 0.9]}, 'focus': {'at': [73.8, 148.3, 1.0]}, 'drift': 0.08, 'fadeOut': 3.2}),
    ], end7),
}, L7)

# 8 ── Courage Wrapped in Warmth ------------------------------------------------------------------
L8 = lay('S8', 3.2, gap=0.75, gaps={2: 0.4, 4: 0.5, 7: 0.4})
end8 = L8[-1][3] + L8[-1][4] + 6.0
HOLD_HAND = {'armL.fwd': 0.55, 'armL.out': -0.45, 'armL.elbow': 0.5, 'spineSide': 0.04}
part('utt-8', 'Under the Tree 8: Courage Wrapped in Warmth', 'Scene 8 · Courage Wrapped in Warmth', {
    'tod': [18.05, 18.2], 'todSpan': end8, 'weather': 'clear', 'palette': 'golden', 'grade': 'golden', 'rays': 1, 'bloom': 0.15,
    'marks': {'dina': DS, 'seat': MS},
    'props': SET + birds(FLOCK[:3]),
    'actors': [
        {**MEERA, 'start': 'seat', 'yaw': 0, 'holds': [{**NB, 'hand': 'R', 't': [0, 99]}],
         'timeline': timeline([(0, {'do': 'sit', 'crouch': KID_SIT, 'face': 'calm', 'at': DINA_HEAD}), (L8[0][3], {'do': 'sit', 'crouch': KID_SIT, 'face': 'hesitant', 'at': DINA_HEAD}),
                               (L8[2][3], {'do': 'sit', 'crouch': KID_SIT, 'face': 'kind', 'at': DINA_HEAD}),
                               (L8[4][3], {'do': 'sit', 'crouch': KID_SIT, 'face': 'kind', 'at': DINA_HEAD, 'pose': HOLD_HAND}),
                               (L8[6][3], {'do': 'sit', 'crouch': KID_SIT, 'face': 'smile', 'at': DINA_HEAD, 'pose': HOLD_HAND})])},
        {**DINA, 'start': 'dina', 'yaw': 0,
         'timeline': timeline([(0, {'do': 'sit', 'face': 'calm', 'at': MEERA_HEAD}), (L8[1][3], {'do': 'sit', 'face': 'tired', 'at': [69.4, 146.2, 4.0]}),
                               (L8[1][3] + 3.0, {'do': 'sit', 'face': 'hesitant', 'at': [74, 145, 0.1]}), (L8[3][3], {'do': 'sit', 'face': 'ashamed', 'at': [74, 145.5, 0.2]}),
                               (L8[4][3] + 0.5, {'do': 'sit', 'face': 'grateful', 'at': MEERA_HEAD}), (L8[5][3], {'do': 'sit', 'face': 'smile', 'at': MEERA_HEAD}),
                               (L8[7][3], {'do': 'sit', 'face': 'grateful', 'at': MEERA_HEAD})])},
    ],
    'shots': shots([
        (0, {'name': 'circling them', 'lens': 'anamorphic', 'mm': 35, 'fstop': 2.4,
             'orbit': {'actor': 'meera', 'radius': 3.0, 'height': 1.15, 'fromDeg': -40, 'degPerSec': 4}, 'look': {'at': [71.3, 146.0, 0.95]}, 'focus': {'at': [71.3, 146.0, 1.0]}}),
        (L8[0][3] + L8[0][4] + 0.2, DINA_CU(drift=0.08)),
        (L8[1][3] + 3.4, {'name': 'up into the gulmohar', 'lens': 'anamorphic', 'mm': 28, 'fstop': 5.6, 'ease': 'inout',
                          'from': {'at': [73.2, 144.6, 1.0]}, 'to': {'at': [72.8, 144.9, 1.3]}, 'look': {'at': [71.3, 145.8, 1.0]}, 'lookTo': {'at': [69.5, 146.0, 4.8]}, 'focus': {'at': [70.0, 146.0, 4.0]}}),
        (L8[2][3] - 0.25, MEERA_CU()),
        (L8[3][3] - 0.25, DINA_CU(mm=65)),
        (L8[4][3] - 0.25, {'name': 'her hand on his', 'lens': 'cooke', 'mm': 50, 'fstop': 2.4, 'from': {'at': [72.5, 145.2, 0.95]}, 'look': {'at': [71.3, 146.0, 0.72]}, 'focus': {'at': [71.3, 146.0, 0.72]},
                           'rack': {'to': {'actor': 'meera', 'bone': 'face'}, 'after': 1.0, 'dur': 0.8}}),
        (L8[5][3] - 0.25, DINA_CU(drift=0.08)),
        (L8[6][3] - 0.25, MEERA_CU(drift=0.06)),
        (L8[7][3] - 0.25, {'name': 'he is seen', 'lens': 'cooke', 'mm': 75, 'fstop': 2.0, 'focusSnap': True, 'ease': 'in',
                           'from': {'actor': 'dina', 'offset': [1.5, 0.5, 1.06]}, 'to': {'actor': 'dina', 'offset': [1.05, 0.38, 1.06]}, 'look': {'actor': 'dina', 'bone': 'face'}, 'focus': {'actor': 'dina', 'bone': 'face'}}),
        (L8[7][3] + L8[7][4] + 0.6, {'name': 'circling, the light through the leaves', 'lens': 'anamorphic', 'mm': 28, 'fstop': 4,
                                      'orbit': {'actor': 'meera', 'radius': 3.4, 'radiusTo': 5.2, 'height': 1.3, 'heightTo': 2.6, 'fromDeg': 20, 'degPerSec': 6},
                                      'look': {'at': [71.0, 146.0, 1.4]}, 'focus': {'at': [71.3, 146.0, 1.0]}, 'fadeOut': 2.4}),
    ], end8),
}, L8)

# 9 ── The Listener -------------------------------------------------------------------------------
ROOM = [85.0, 136.0]; RZ = 0.3
CHAIR = [ROOM[0] - 0.9 + 0.06, ROOM[1] - 0.75]
SHELF_NB = [ROOM[0] - 0.6 + 0.02, ROOM[1] + 2.2, RZ + 1.03]
SKETCH = [ROOM[0] - 0.6, ROOM[1] + 2.12, RZ + 2.25]
PAINT = [ROOM[0] - 0.4, ROOM[1] - 2.12, RZ + 1.65]
L9 = lay('S9', 4.0, gap=2.2, gaps={2: 1.2, 3: 1.6})
end9 = L9[-1][3] + L9[-1][4] + 6.5
part('utt-9', 'Under the Tree 9: The Listener', 'Scene 9 · The Listener', {
    'tod': [10.2, 10.4], 'todSpan': end9, 'weather': 'clear', 'palette': 'golden', 'grade': 'morning', 'rays': 1, 'bloom': 0.14,
    'marks': {'chair': CHAIR},
    'props': [{'id': 'room', 'glb': P + 'therapy_room.glb', 'at': ROOM, 'yaw': 0, 'z': RZ, 'half': 0.05}],
    'actors': [
        {'id': 'adult', 'arch': 'rhea', 'start': 'chair', 'yaw': 0, 'z': RZ,
         'timeline': timeline([(0, {'do': 'sit', 'face': 'calm', 'at': [87.2, 135.5, 1.15 + RZ]}), (L9[2][3], {'do': 'sit', 'face': 'kind', 'at': [87.2, 135.5, 1.15 + RZ]}),
                               (L9[2][3] + 5.0, {'do': 'sit', 'face': 'content', 'at': [87.2, 135.5, 1.15 + RZ]}), (L9[3][3] + 1.6, {'do': 'sit', 'face': 'smile', 'at': [87.2, 135.5, 1.15 + RZ]})])},
    ],
    'shots': shots([
        (0, fixed('the room, the window', [87.9, 136.2, 1.85], [84.0, 135.6, 1.5], mm=28, fstop=4, lens='anamorphic', focus=[84.2, 135.3, 1.3])),
        (L9[0][3] + 0.8, cu('adult', [1.35, -0.25, 1.22], mm=50, fstop=2.4, ease='in', to={'actor': 'adult', 'offset': [1.15, -0.22, 1.22]})),
        (L9[0][3] + L9[0][4] + 0.4, fixed('the red notebook on the shelf', [SHELF_NB[0] + 0.85, SHELF_NB[1] - 0.6, SHELF_NB[2] + 0.1], SHELF_NB, mm=50, fstop=2.8, lens='macro')),
        (L9[1][3] - 0.25, cu('adult', [1.35, -0.25, 1.22], mm=50, fstop=2.4)),
        (L9[1][3] + L9[1][4] + 0.3, fixed('a sketch of birds', [SKETCH[0] + 1.1, SKETCH[1] - 0.75, SKETCH[2] - 0.1], SKETCH, mm=50, fstop=4)),
        (L9[2][3] - 0.25, cu('adult', [1.5, 0.35, 1.22], mm=65, fstop=2.0, ease='in', to={'actor': 'adult', 'offset': [1.2, 0.28, 1.22]})),
        (L9[2][3] + 6.0, fixed('the bench, painted', [PAINT[0] + 1.3, PAINT[1] + 0.9, PAINT[2] - 0.05], PAINT, mm=40, fstop=4, ease='in', to={'at': [PAINT[0] + 1.05, PAINT[1] + 0.72, PAINT[2] - 0.05]})),
        (L9[3][3] - 0.4, cu('adult', [1.25, -0.2, 1.22], mm=65, fstop=2.0)),
        (L9[3][3] + L9[3][4] + 1.0, fixed('she is the light now', [87.6, 136.4, 1.6], [84.0, 135.4, 1.3], mm=32, fstop=4, lens='anamorphic', ease='in',
                                          to={'at': [88.4, 136.8, 1.7]}, focus=[84.2, 135.3, 1.3], fadeOut=3.0)),
    ], end9),
}, L9)

# ---------------------------------------------------------------- write
js = ['// "Under the Tree": nine in-engine scenes. Generated by tooling/film/build_under_tree.py; edit that, not this.',
      '// An old man feeds birds under a gulmohar; a girl and her father pass; he gives her a notebook; her',
      '// father dies; the old man gives her her father\'s drawing; she listens to his story; she grows up to',
      '// listen to others. Sets: a gulmohar and benches on the lawn at 69,146 (tooling/props/make_park_props.py)',
      '// and an open-front room set at 85,136. Voice cues match films/under-the-tree.json.',
      'const UNDER_TREE_FILMS = ' + json.dumps(FILMS, indent=1, ensure_ascii=False) + ';', '']
open(os.path.join(ROAM, 'film-under-tree.mjs'), 'w', encoding='utf-8').write('\n'.join(js))
sheet = {'title': 'Under the Tree', 'source': 'User-supplied screenplay "Under the Tree" with dialogue written for it; voices by Gemini TTS (lines in films/under-the-tree.lines.json). assemble_film.py --voice <dir> mixes <id>.wav from that directory.',
         'open': {'text': 'Under the Tree', 'sub': 'a short film', 'dur': 4.0}, 'close': {'text': 'Under the Tree', 'sub': 'The End', 'dur': 4.0}, 'parts': PARTS}
json.dump(sheet, open(os.path.join(ROAM, 'films', 'under-the-tree.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
for f in FILMS: print(f, round(sum(s['dur'] for s in FILMS[f]['shots']), 1), 's')
