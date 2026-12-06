"""Swap changed JavaScript modules into an already-built Kesarganj page, without the Blender stages.

The full build (build.py) bakes the town in Blender and then packs the modules (pack.py). When only
the JavaScript changed, this takes the built page (a packed .html, or a GitHub Pages folder of gzip
chunks), replaces every module whose text differs from the git revision the page was built from,
inserts modules that are new since that revision at their pack.py position, and writes a page or a
Pages folder again (assets are copied unchanged; extra asset folders can be added).

  python repack.py --pages ../../../../../gh-pages-checkout --base 33b4551 --out /tmp/pages-new
  python repack.py --html built.html --base HEAD~3 --html-out /tmp/test.html
"""
import argparse
import gzip
import hashlib
import re
import shutil
import subprocess
from pathlib import Path

ROAM = Path(__file__).resolve().parents[2]
REPO = ROAM.parents[2]


def pack_order():
    """Module order from pack.py: (raw modules, import-stripped modules)."""
    src = (ROAM / "pack.py").read_text(encoding="utf-8")
    loops = re.findall(r"for fname in \(([^)]*)\):\s*\n\s*chunks\.append\((re\.sub|\(s / fname\))", src)
    names = lambda t: re.findall(r"'([^']+\.(?:mjs|js))'", t)
    raw = [n for body, kind in loops if kind != "re.sub" for n in names(body)]
    stripped = [n for body, kind in loops if kind == "re.sub" for n in names(body)]
    if "cast-population.mjs" in src:
        raw.append("cast-population.mjs")       # appended on its own after the first loop
    return raw, stripped


def strip(text):
    return re.sub(r"^import .*?;\n|^export ", "", text, flags=re.M)


def git_show(base, rel):
    r = subprocess.run(["git", "-C", str(REPO), "show", f"{base}:{rel}"], capture_output=True)
    return r.stdout.decode("utf-8").replace("\r\n", "\n") if r.returncode == 0 else None


def read_pages(folder):
    loader = (folder / "index.html").read_text(encoding="utf-8")
    prefix = re.search(r"fetch\('([^']+?)'\+String", loader).group(1)
    n = int(re.search(r"length:(\d+)", loader).group(1))
    blob = b"".join((folder / f"{prefix}{i:02d}").read_bytes() for i in range(n))
    return gzip.decompress(blob).decode("utf-8"), loader, prefix, n


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    src = ap.add_mutually_exclusive_group(required=True)
    src.add_argument("--pages", type=Path, help="GitHub Pages folder with index.html + gzip chunks")
    src.add_argument("--html", type=Path, help="a packed Kesarganj .html")
    ap.add_argument("--base", required=True, help="git revision the built page was packed from")
    ap.add_argument("--out", type=Path, help="write a Pages folder here (copies the assets of --pages)")
    ap.add_argument("--html-out", type=Path, help="write the packed page here")
    ap.add_argument("--assets", nargs="*", default=[], help="extra SRC=DEST copies into the Pages folder, e.g. tooling/props/models/bench.glb=models/props/bench.glb")
    a = ap.parse_args()

    html, loader, prefix, _ = read_pages(a.pages) if a.pages else (a.html.read_text(encoding="utf-8"), None, None, 0)
    raw, stripped = pack_order()
    order = [(f, False) for f in raw] + [(f, True) for f in stripped]
    rel = lambda f: (ROAM / f).relative_to(REPO).as_posix()
    swapped, inserted, pending = [], [], []
    for f, strip_it in order:
        new = (ROAM / f).read_text(encoding="utf-8").replace("\r\n", "\n")
        new = strip(new) if strip_it else new
        old = git_show(a.base, rel(f))
        old = (strip(old) if strip_it else old) if old is not None else None
        if old is not None and old in html:
            if pending:                                   # modules new since base go just before this one
                block = "\n".join(p for _, p in pending) + "\n"
                html = html.replace(old, block + old, 1)
                inserted += [n for n, _ in pending]
                pending = []
            if new != old:
                html = html.replace(old, new, 1)
                swapped.append(f)
        elif old is None:
            pending.append((f, new))
        else:
            raise SystemExit(f"{f}: the built page does not contain the {a.base} text of this module; is --base right?")
    if pending:
        raise SystemExit("new modules after the last known module: " + ", ".join(n for n, _ in pending))
    assert "</script" not in html.split('<script type="module">', 1)[1].rsplit("</script>", 1)[0].lower()
    print("swapped:", ", ".join(swapped) or "-")
    print("inserted:", ", ".join(inserted) or "-")
    if a.html_out:
        a.html_out.write_text(html, encoding="utf-8")
        print(f"wrote {a.html_out} ({len(html.encode()) / 1e6:.1f} MB)")
    if a.out:
        if not a.pages:
            raise SystemExit("--out needs --pages (for the loader and the assets)")
        if a.out.exists():
            shutil.rmtree(a.out)
        shutil.copytree(a.pages, a.out, ignore=shutil.ignore_patterns(prefix + "*", ".git"))
        tag = hashlib.sha1(html.encode()).hexdigest()[:7]
        new_prefix = re.sub(r"[0-9a-f]{7}-$", tag + "-", prefix) if re.search(r"[0-9a-f]{7}-$", prefix) else prefix
        comp = gzip.compress(html.encode("utf-8"), compresslevel=9)
        size = 256 * 1024
        chunks = [comp[i:i + size] for i in range(0, len(comp), size)]
        for i, c in enumerate(chunks):
            (a.out / f"{new_prefix}{i:02d}").write_bytes(c)
        ld = re.sub(r"length:\d+", f"length:{len(chunks)}", loader).replace(f"'{prefix}'", f"'{new_prefix}'")
        (a.out / "index.html").write_text(ld, encoding="utf-8")
        for spec in a.assets:
            s, d = spec.split("=", 1)
            dst = a.out / d
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ROAM / s if not Path(s).is_absolute() else s, dst)
        print(f"wrote {a.out}: {len(chunks)} chunks ({len(comp) / 1e6:.2f} MB gzipped), prefix {new_prefix}")


if __name__ == "__main__":
    main()
