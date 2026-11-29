"""Narrate the Kesarganj trailer with Gemini TTS, one WAV per beat.

Reads trailer/script.txt (BEAT | text with <direction> tags), sends each beat with the voice
direction to a Gemini TTS model (generateContent, responseModalities AUDIO) and writes
OUT_DIR/bNN.wav plus OUT_DIR/narration.json (beat -> seconds). Uses the newest TTS model the key
can list unless --model is given. Needs GEMINI_API_KEY in the environment, or a proxy that injects
x-goog-api-key for generativelanguage.googleapis.com. Never substitutes another voice or silence:
a failed beat stops the run.

Usage: python narrate_gemini.py SCRIPT.txt OUT_DIR [--voice Algenib] [--model MODEL] [--only b03]
"""
import argparse
import base64
import json
import os
import sys
import time
import urllib.error
import urllib.request
import wave

API = 'https://generativelanguage.googleapis.com/v1beta'
DIRECTION = ("You are the narrator of a warm village trailer. Speak as a 35-year-old Indian man with a warm, "
             "slightly textured voice and a natural UP/Awadhi conversational cadence, like the narration in "
             "Panchayat or Gullak. Unhurried and grounded, like an old friend talking over evening chai. Never "
             "sound like a dramatic movie-trailer announcer. Hindi words in Roman script are spoken in Hindi; "
             "English words like 'metro city', 'live', 'no-BS', 'finance tip' keep their everyday Indian "
             "pronunciation. Follow the delivery cues in angle brackets but do not read them aloud.\n\nSay:\n")


def call(path, body=None):
    key = os.environ.get('GEMINI_API_KEY', '')
    req = urllib.request.Request(f'{API}/{path}', data=json.dumps(body).encode() if body is not None else None,
                                 headers={'content-type': 'application/json', **({'x-goog-api-key': key} if key else {})})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            msg = e.read().decode(errors='replace')[:400]
            if e.code in (429, 500, 503) and attempt < 3:
                time.sleep(4 * (attempt + 1)); continue
            sys.exit(f'Gemini API {e.code}: {msg}')


def pick_model():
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
    pro = [n for n in names if 'pro' in n]
    return sorted(pro or names)[-1]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('script'); ap.add_argument('out')
    ap.add_argument('--voice', default='Algenib', help='prebuilt Gemini voice (Algenib: gravelly, warm)')
    ap.add_argument('--model'); ap.add_argument('--only')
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
    for b, text in beats:
        if a.only and b != a.only:
            continue
        r = call(f'models/{model}:generateContent', {
            'contents': [{'parts': [{'text': DIRECTION + text}]}],
            'generationConfig': {'responseModalities': ['AUDIO'],
                                 'speechConfig': {'voiceConfig': {'prebuiltVoiceConfig': {'voiceName': a.voice}}}}})
        part = r['candidates'][0]['content']['parts'][0]['inlineData']
        pcm = base64.b64decode(part['data'])
        rate = int(next((x.split('=')[1] for x in part.get('mimeType', '').split(';') if x.strip().startswith('rate=')), 24000))
        p = os.path.join(a.out, f'{b}.wav')
        with wave.open(p, 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(pcm)
        meta[b] = {'file': f'{b}.wav', 'seconds': round(len(pcm) / 2 / rate, 3), 'model': model, 'voice': a.voice}
        print(b, meta[b]['seconds'], 's', flush=True)
        json.dump(meta, open(meta_p, 'w'), indent=1)


if __name__ == '__main__':
    main()
