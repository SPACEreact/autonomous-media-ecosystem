"""Narrate the Kesarganj trailer with Gemini TTS, one WAV per beat.

Reads trailer/script.txt (BEAT | text with <direction> tags), sends each beat with the voice
direction to a Gemini TTS model (Interactions API for gemini-3.8-* with speech_metadata.style, or
generateContent fallback for earlier preview models) and writes OUT_DIR/bNN.wav plus
OUT_DIR/narration.json (beat -> seconds). Needs GEMINI_API_KEY in the environment, or a proxy
that injects x-goog-api-key for generativelanguage.googleapis.com. Never substitutes another voice
or silence: a failed beat stops the run.

Usage: python narrate_gemini.py SCRIPT.txt OUT_DIR [--voice hi-in-training-7] [--model MODEL] [--only b03]
"""
import argparse
import base64
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
import wave

API = 'https://generativelanguage.googleapis.com/v1beta'
BASE_STYLE = (
    "35-year-old Indian man, warm, slightly textured, unhurried UP/Awadhi conversational cadence "
    "(like Panchayat or Gullak narration), an old friend talking over evening chai, never a movie-trailer announcer."
)
DIRECTION = (
    f"You are the narrator of a warm village trailer. Speak as a {BASE_STYLE} "
    "Hindi words in Roman script are spoken in Hindi; English words like 'metro city', 'live', "
    "'no-BS', 'finance tip' keep their everyday Indian pronunciation. Follow the delivery cues in "
    "angle brackets but do not read them aloud.\n\nSay:\n"
)
VOCAL_TAG_MAP = {
    'slight chuckle': '<chuckle>',
    'soft chuckle': '<chuckle>',
    'chuckle': '<chuckle>',
    'laugh': '<laugh>',
    'sigh': '<sigh>',
    'breath': '<breath>',
    'cough': '<cough>',
    'short pause': '<short pause>',
    'long pause': '<long pause>',
}


def call(path, body=None):
    """Call Gemini REST endpoint with retry on transient 429/5xx."""
    key = os.environ.get('GEMINI_API_KEY', '')
    req = urllib.request.Request(
        f'{API}/{path}',
        data=json.dumps(body).encode() if body is not None else None,
        headers={'content-type': 'application/json', **({'x-goog-api-key': key} if key else {})},
    )
    for attempt in range(6):
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            msg = e.read().decode(errors='replace')[:400]
            if e.code in (429, 500, 503) and attempt < 5:
                m = re.search(r'retry in (\d+(?:\.\d+)?)s', msg, re.I)
                wait = float(m.group(1)) + 2.0 if m else (22.0 if e.code == 429 else 4.0 * (attempt + 1))
                print(f'  rate/server {e.code}, waiting {wait:.1f}s...', flush=True)
                time.sleep(wait)
                continue
            sys.exit(f'Gemini API {e.code}: {msg}')


def pick_model():
    """Pick the best available non-zero-quota TTS model listed by the key."""
    names = []
    page = ''
    while True:
        r = call('models?pageSize=200' + (f'&pageToken={page}' if page else ''))
        names += [m['name'].split('/')[-1] for m in r.get('models', []) if 'tts' in m['name']]
        page = r.get('nextPageToken')
        if not page:
            break
    if not names:
        sys.exit('this key lists no TTS model')
    for preferred in ('gemini-3.8-flash-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts'):
        if preferred in names:
            return preferred
    non_pro = [n for n in names if 'pro' not in n]
    return sorted(non_pro or names)[-1]


def split_tags_for_38(text):
    """Separate turn-level style cues into speech_metadata.style and keep inline vocal tags."""
    styles = []

    def _repl(match):
        raw = match.group(1).strip()
        key = raw.lower()
        if key in VOCAL_TAG_MAP:
            return VOCAL_TAG_MAP[key]
        styles.append(raw)
        return ''

    clean = re.sub(r'<([^>]+)>', _repl, text)
    clean = re.sub(r'\s{2,}', ' ', clean).strip()
    style = f"{BASE_STYLE} Delivery: {'; '.join(styles)}." if styles else BASE_STYLE
    return clean, style


def synthesize_38(model, voice, text):
    """Synthesize a beat with Gemini 3.8 TTS via /v1beta/interactions (returns WAV bytes, seconds)."""
    transcript, style = split_tags_for_38(text)
    r = call('interactions', {
        'model': model,
        'store': False,
        'stream': False,
        'input': [{
            'type': 'user_input',
            'content': [{
                'type': 'text',
                'text': transcript,
                'annotations': [{'type': 'speech_metadata', 'style': style}],
            }],
        }],
        'response_format': {'type': 'audio'},
        'generation_config': {'speech_config': [{'voice': voice}]},
    })
    for st in r.get('steps', []):
        for c in st.get('content', []):
            if c.get('type') == 'audio' and 'data' in c:
                raw = base64.b64decode(c['data'])
                if raw[:4] == b'RIFF':
                    with wave.open(io.BytesIO(raw), 'rb') as w:
                        secs = round(w.getnframes() / w.getframerate(), 3)
                    return raw, secs
                buf = io.BytesIO()
                with wave.open(buf, 'wb') as w:
                    w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000); w.writeframes(raw)
                return buf.getvalue(), round(len(raw) / 2 / 24000, 3)
    sys.exit(f'Gemini Interactions returned no audio step: {json.dumps(r)[:300]}')


def synthesize_legacy(model, voice, text):
    """Synthesize a beat with generateContent for 2.5/3.1 preview TTS models."""
    r = call(f'models/{model}:generateContent', {
        'contents': [{'parts': [{'text': DIRECTION + text}]}],
        'generationConfig': {
            'responseModalities': ['AUDIO'],
            'speechConfig': {'voiceConfig': {'prebuiltVoiceConfig': {'voiceName': voice}}},
        },
    })
    part = r['candidates'][0]['content']['parts'][0]['inlineData']
    pcm = base64.b64decode(part['data'])
    rate = int(next((x.split('=')[1] for x in part.get('mimeType', '').split(';') if x.strip().startswith('rate=')), 24000))
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(pcm)
    return buf.getvalue(), round(len(pcm) / 2 / rate, 3)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('script'); ap.add_argument('out')
    ap.add_argument('--voice', default='hi-in-training-7', help='Gemini voice (hi-in-training-7: 34yo UP Awadhi, textured warm)')
    ap.add_argument('--model'); ap.add_argument('--only')
    ap.add_argument('--resume', action='store_true', help='skip beats already recorded in narration.json with existing WAV')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    model = a.model or pick_model()
    print('model', model, 'voice', a.voice, flush=True)
    beats = []
    for line in open(a.script, encoding='utf-8'):
        if line.strip() and not line.startswith('#'):
            b, t = (x.strip() for x in line.split('|', 1))
            beats.append((b, t))
    meta_p = os.path.join(a.out, 'narration.json')
    meta = json.load(open(meta_p)) if os.path.exists(meta_p) else {}
    use_38 = '3.8' in model
    for b, text in beats:
        if a.only and b != a.only:
            continue
        p = os.path.join(a.out, f'{b}.wav')
        if a.resume and b in meta and os.path.exists(p):
            print(b, meta[b]['seconds'], 's (cached)', flush=True)
            continue
        wav_bytes, seconds = synthesize_38(model, a.voice, text) if use_38 else synthesize_legacy(model, a.voice, text)
        with open(p, 'wb') as f:
            f.write(wav_bytes)
        meta[b] = {'file': f'{b}.wav', 'seconds': seconds, 'model': model, 'voice': a.voice}
        print(b, seconds, 's', flush=True)
        json.dump(meta, open(meta_p, 'w'), indent=1)


if __name__ == '__main__':
    main()
