"""Update the art/runtime modules in a known Pages build, retaining its authored world.

Given the saved Pages gzip chunks and their matching source revision, check each
old module byte-for-byte before swapping it. Never re-export collision, meshes,
cast, recordings or story data as a side effect of migrating a live look.
"""
import argparse
import gzip
import hashlib
import json
import re
import subprocess
from pathlib import Path

ROAM = Path(__file__).resolve().parent
REPO = ROAM.parents[2]
MODULES = ('paper-textures.mjs', 'paper-turnoff-slice.mjs', 'dream-look.mjs',
           'film-phonecam.mjs', 'app.mjs')
CHUNK = 256 * 1024

def read(name, rev=None):
    if rev:
        rel = (ROAM / name).relative_to(REPO).as_posix()
        value = subprocess.check_output(('git','show',f'{rev}:{rel}'),cwd=REPO).decode()
    else:
        value = (ROAM/name).read_text()
    return re.sub(r'^import .*?;\n|^export ', '', value, flags=re.M) if name == 'app.mjs' else value

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('pages', type=Path)
    ap.add_argument('source')
    ap.add_argument('out', type=Path)
    args = ap.parse_args()
    paths = sorted(args.pages.glob('game-fd4a95a-[0-9][0-9]'))
    if len(paths) != 23:
        ap.error('Expected 23 chunks from the pinned 93b5b308 Pages deployment')
    original = [p.read_bytes() for p in paths]
    html = gzip.decompress(b''.join(original)).decode()
    for name in MODULES:
        old, new = read(name,args.source), read(name)
        if html.count(old) != 1 or '</script' in new.lower():
            ap.error(f'{name}: baseline mismatch or unsafe module delimiter')
        html = html.replace(old,new,1)
    args.out.mkdir(parents=True,exist_ok=True)
    gz = gzip.compress(html.encode(),compresslevel=9,mtime=0)
    stamp = hashlib.sha256(gz).hexdigest()[:12]
    names=[]
    for i, start in enumerate(range(0,len(gz),CHUNK)):
        chunk=gz[start:start+CHUNK]
        name=paths[i].name if i<len(original) and chunk == original[i] else f'game-storybook-{stamp}-{i:02d}'
        if name.startswith('game-storybook-'):
            (args.out/name).write_bytes(chunk)
        names.append(name)
    loader=(args.pages/'index.html').read_text()
    loader=loader.replace("Array.from({length:23},async (_,i)=>{",json.dumps(names)+".map(async (name,i)=>{").replace("fetch('game-fd4a95a-'+String(i).padStart(2,'0'))","fetch(name)")
    if 'fetch(name)' not in loader or loader.count(stamp)==0:
        ap.error('Unknown loader or empty patch')
    loader=loader.replace('Loading the town…','Opening the storybook…')
    (args.out/'index.html').write_text(loader)
    (args.out/'storybook-release.json').write_text(json.dumps({
        'base_pages':'93b5b308ee0b64d134efdcc7bc95b248a2af0b45','base_source':args.source,
        'payload_sha256':hashlib.sha256(gz).hexdigest(),'chunks':names,
        'look':'Silk Cotton Spring / Lantern Hour'
    },indent=2)+'\n')
    print(f'{len(names)} chunks, {sum(n.startswith("game-storybook-") for n in names)} new, {len(gz)} bytes')

if __name__ == '__main__':
    main()
