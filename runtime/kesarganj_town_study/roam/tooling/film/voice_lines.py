#!/usr/bin/env python3
"""Speak a Kesarganj scene's lines with a Hindi TTS model, then measure their mouth tracks.

Input is either the Script JSON the game's "Write scene" panel exports (it carries
`lines: {id: {who, arch, text}}`), or a plain text file with one `id|arch|text` per line.

    # Colab (GPU): AI4Bharat Indic Parler-TTS, Apache-2.0, 21 Indian languages
    pip install git+https://github.com/huggingface/parler-tts.git soundfile
    python voice_lines.py scene.json --backend parler --out voices/my-scene --film my-scene

    # anywhere with internet: Microsoft Edge neural voices (hi-IN-MadhurNeural / hi-IN-SwaraNeural)
    pip install edge-tts
    python voice_lines.py scene.json --backend edge --out voices/my-scene --film my-scene

Writes <out>/<line id>.wav, then runs lip_tracks.py so films/voices/<film>.json maps each line id to
its measured mouth track and audio URL. Load it in the game with ?voices=films/voices/<film>.json.

A line that fails to synthesise stops the run with its id. Nothing is replaced by silence.
"""
import argparse, asyncio, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
FEMALE = re.compile(r'kiran|savitri|pinky|dadi|nani|meera|radha|sita|girl|woman|wife|mother|maa|bahu|didi|kamla|sunita|geeta|female', re.I)

# Indic Parler-TTS: named Hindi speakers (model card lists Rohit, Divya, Aman, Rani as recommended)
PARLER = {'male': 'Rohit', 'female': 'Divya', 'old_male': 'Aman', 'girl': 'Rani'}
EDGE = {'male': 'hi-IN-MadhurNeural', 'female': 'hi-IN-SwaraNeural', 'old_male': 'hi-IN-MadhurNeural', 'girl': 'hi-IN-SwaraNeural'}
MOOD = {
    'calm': 'speaks calmly at a moderate pace',
    'warm': 'speaks warmly and gently with a slightly slow pace',
    'angry': 'speaks loudly and angrily with a fast pace',
    'sad': 'speaks slowly in a low, sad voice',
    'happy': 'speaks cheerfully with an expressive, slightly fast delivery',
}


def read_lines(path):
    if path.endswith('.json'):
        js = json.load(open(path, encoding='utf-8'))
        lines = js.get('lines') or {}
        if not lines:
            raise SystemExit(f'voice_lines: {path} has no "lines"; export it from the Write scene panel (Script JSON)')
        return [(lid, v.get('arch') or v.get('who') or '', v['text'], v.get('mood')) for lid, v in lines.items()]
    out = []
    for n, row in enumerate(open(path, encoding='utf-8'), 1):
        row = row.strip()
        if not row or row.startswith('#'): continue
        parts = row.split('|')
        if len(parts) < 3: raise SystemExit(f'voice_lines: {path}:{n} needs id|arch|text')
        out.append((parts[0].strip(), parts[1].strip(), '|'.join(parts[2:]).strip(), None))
    return out


def kind(arch):
    if re.search(r'pinky|girl|child|beti', arch, re.I): return 'girl'
    if FEMALE.search(arch): return 'female'
    if re.search(r'kaka|old|dada|nana|elder|seth_old', arch, re.I): return 'old_male'
    return 'male'


def run_parler(items, out, overrides, mood):
    import torch, soundfile as sf
    from parler_tts import ParlerTTSForConditionalGeneration
    from transformers import AutoTokenizer
    dev = 'cuda' if torch.cuda.is_available() else 'cpu'
    name = 'ai4bharat/indic-parler-tts'
    model = ParlerTTSForConditionalGeneration.from_pretrained(name).to(dev)
    tok = AutoTokenizer.from_pretrained(name)
    dtok = AutoTokenizer.from_pretrained(model.config.text_encoder._name_or_path)
    for lid, arch, text, m in items:
        spk = overrides.get(arch) or PARLER[kind(arch)]
        desc = (f"{spk}'s voice {MOOD.get(m or mood, MOOD['calm'])}. The recording is very high quality, "
                f"close-sounding, with no background noise.")
        d = dtok(desc, return_tensors='pt').to(dev)
        p = tok(text, return_tensors='pt').to(dev)
        with torch.no_grad():
            gen = model.generate(input_ids=d.input_ids, attention_mask=d.attention_mask,
                                 prompt_input_ids=p.input_ids, prompt_attention_mask=p.attention_mask)
        audio = gen.cpu().numpy().squeeze()
        if audio.size < model.config.sampling_rate * 0.2:
            raise SystemExit(f'voice_lines: {lid} came back empty from Parler-TTS')
        sf.write(os.path.join(out, lid + '.wav'), audio, model.config.sampling_rate)
        print(f'{lid} [{spk}] {audio.size / model.config.sampling_rate:.2f} s  {text}')


def run_edge(items, out, overrides, mood):
    import edge_tts
    rate = {'angry': '+12%', 'sad': '-12%', 'warm': '-6%', 'happy': '+6%'}

    async def one(lid, arch, text, m):
        voice = overrides.get(arch) or EDGE[kind(arch)]
        mp3 = os.path.join(out, lid + '.mp3')
        await edge_tts.Communicate(text, voice, rate=rate.get(m or mood, '+0%')).save(mp3)
        wav = os.path.join(out, lid + '.wav')
        r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', mp3, '-ac', '1', '-ar', '24000', wav])
        if r.returncode != 0 or not os.path.getsize(wav):
            raise SystemExit(f'voice_lines: could not convert {lid}')
        os.remove(mp3)
        print(f'{lid} [{voice}] {text}')

    async def go():
        for it in items: await one(*it)
    asyncio.run(go())


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('src', help='Script JSON from the Write scene panel, or id|arch|text lines')
    ap.add_argument('--backend', choices=['parler', 'edge'], required=True)
    ap.add_argument('--out', required=True, help='folder for <line id>.wav')
    ap.add_argument('--film', required=True, help='name for films/voices/<film>.json')
    ap.add_argument('--voice', action='append', default=[], help='arch=speaker override, e.g. vikram=Aman or vikram=hi-IN-MadhurNeural')
    ap.add_argument('--mood', default='calm', choices=sorted(MOOD))
    ap.add_argument('--url-prefix', default=None)
    ap.add_argument('--no-lips', action='store_true')
    a = ap.parse_args()
    items = read_lines(a.src)
    if not items: raise SystemExit('voice_lines: no lines')
    os.makedirs(a.out, exist_ok=True)
    overrides = dict(v.split('=', 1) for v in a.voice)
    (run_parler if a.backend == 'parler' else run_edge)(items, a.out, overrides, a.mood)
    if not a.no_lips:
        cmd = [sys.executable, os.path.join(HERE, 'lip_tracks.py'), '--audio', a.out, '--film', a.film,
               '--ids', ','.join(i[0] for i in items)]
        if a.url_prefix is not None: cmd += ['--url-prefix', a.url_prefix]
        subprocess.run(cmd, check=True)


if __name__ == '__main__':
    main()
