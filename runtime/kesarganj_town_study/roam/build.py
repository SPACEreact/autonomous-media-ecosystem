"""Cross-platform Windows/POSIX build, verification, and Pages packager for Kesarganj."""
from __future__ import annotations

import argparse
import gzip
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROAM_DIR = Path(__file__).resolve().parent
STUDY_DIR = ROAM_DIR.parent
REPO_ROOT = STUDY_DIR.parents[1]
CHUNK_BYTES = 256 * 1024

PAGES_LOADER_HTML = """<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Kesarganj — Playable Town</title>
<link rel="icon" href="data:,">
<style>
body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#203931;color:#f1e4c9;font:500 16px system-ui}
main{padding:24px;text-align:center}
h1{font:44px Georgia,serif;margin:.2em 0}button{padding:.6em 1.2em;font:inherit}
</style>
<main><h1>Kesarganj</h1><p id="status" role="status">Loading the town…</p><button hidden>Retry</button></main>
<script type="module">
const status=document.querySelector('#status');
const retry=document.querySelector('button');
retry.onclick=()=>location.reload();
try {
  const parts=await Promise.all(Array.from({length:__CHUNK_COUNT__},async (_,i)=>{
    const response=await fetch('game-'+String(i).padStart(2,'0'));
    if(!response.ok)throw new Error('Town asset '+i+' returned '+response.status);
    return response.arrayBuffer();
  }));
  const html=await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  document.open();
  document.write(html);
  document.close();
} catch(error) {
  console.error(error);
  status.textContent='The town could not load. Check your connection and retry.';
  retry.hidden=false;
}
</script>
</html>
"""

REDIRECT_HTML = """<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta http-equiv="refresh" content="0; url=../">
<title>Kesarganj — Redirecting</title>
<p>Redirecting to <a href="../">Kesarganj Playable Town</a>…</p>
</html>
"""


def find_blender() -> str:
    """Locate Blender binary from env, PATH, or standard Windows install paths."""
    env_bin = os.environ.get("BLENDER_BIN")
    if env_bin and Path(env_bin).exists():
        return env_bin
    on_path = shutil.which("blender")
    if on_path:
        return on_path
    win_root = Path("C:/Program Files/Blender Foundation")
    if win_root.is_dir():
        candidates = sorted(
            win_root.glob("Blender */blender.exe"),
            key=lambda p: [int(x) for x in re.findall(r"\d+", p.parent.name)] or [0],
            reverse=True,
        )
        if candidates:
            return str(candidates[0])
    raise FileNotFoundError("Blender not found. Set BLENDER_BIN or add blender to PATH.")


def run_step(cmd: list[str], cwd: Path, env: dict[str, str], label: str) -> None:
    """Run a build or test step with clear progress logging."""
    print(f"\n==> {label}")
    subprocess.run(cmd, cwd=str(cwd), env=env, check=True)


def write_pages_bundle(html_path: Path, pages_dir: Path) -> None:
    """Compress packed Kesarganj.html into 256 KiB gzip chunks + loader for GitHub Pages."""
    if pages_dir.exists():
        shutil.rmtree(pages_dir)
    pages_dir.mkdir(parents=True, exist_ok=True)
    compressed = gzip.compress(html_path.read_bytes(), compresslevel=9)
    chunks = [compressed[i : i + CHUNK_BYTES] for i in range(0, len(compressed), CHUNK_BYTES)]
    for idx, chunk in enumerate(chunks):
        (pages_dir / f"game-{idx:02d}").write_bytes(chunk)
    (pages_dir / "index.html").write_text(
        PAGES_LOADER_HTML.replace("__CHUNK_COUNT__", str(len(chunks))),
        encoding="utf-8",
    )
    (pages_dir / ".nojekyll").write_text("", encoding="utf-8")
    for asset_dir_name in ("models", "audio"):
        src_assets = html_path.parent / asset_dir_name
        if src_assets.is_dir():
            shutil.copytree(src_assets, pages_dir / asset_dir_name, dirs_exist_ok=True)
    compat_dir = pages_dir / "playable-town"
    compat_dir.mkdir(parents=True, exist_ok=True)
    (compat_dir / "index.html").write_text(REDIRECT_HTML, encoding="utf-8")
    print(
        f"\n==> Wrote GitHub Pages bundle to {pages_dir}: "
        f"{len(chunks)} chunks ({len(compressed) / (1024 * 1024):.2f} MiB gzipped)"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=REPO_ROOT / "out" / "playable-town")
    parser.add_argument(
        "--look",
        default="gouache-verge",
        choices=("gouache-verge",),
    )
    parser.add_argument("--three", action="store_true", default=True)
    parser.add_argument("--generated-materials", action="store_true", default=True)
    parser.add_argument("--threads", type=int, default=int(os.environ.get("BLENDER_THREADS", "8")))
    parser.add_argument("--skip-blender", action="store_true")
    parser.add_argument("--pages-dir", type=Path, default=None)
    parser.add_argument("--ue5-dir", type=Path, default=None)
    args = parser.parse_args()

    out_dir = args.out.resolve()
    cast_dir = (REPO_ROOT / "assets" / "cast3d").resolve()
    actor = cast_dir / "rhea.glb"
    if not actor.exists():
        raise FileNotFoundError(f"Canonical actor GLB missing: {actor}")

    env = os.environ.copy()
    env["KESARGANJ_LOOK"] = args.look
    env["PYTHONUTF8"] = "1"

    run_step([sys.executable, str(STUDY_DIR / "verify.py"), str(cast_dir)], STUDY_DIR, env, "Verify layout & cast GLBs")

    build_dir = out_dir / "roam"
    html_path = build_dir / "Kesarganj.html"

    if not args.skip_blender:
        blender = find_blender()
        b_args = [blender, "-b", "-t", str(args.threads), "--python-exit-code", "1"]
        out_dir.mkdir(parents=True, exist_ok=True)
        run_step([*b_args, "--python", str(STUDY_DIR / "scene.py"), "--", str(out_dir / "stone"), "--stone-study", "--no-render", "--save-blend"], STUDY_DIR, env, "Stage 1: scene.py")
        run_step([blender, "-b", str(out_dir / "stone" / "Kesarganj - Town Blockout.blend"), "-t", str(args.threads), "--python-exit-code", "1", "--python", str(STUDY_DIR / "rhea_ghat.py"), "--", str(actor), str(out_dir / "rhea")], STUDY_DIR, env, "Stage 2: rhea_ghat.py")
        run_step([blender, "-b", str(out_dir / "rhea" / "rhea-stair.blend"), "-t", str(args.threads), "--python-exit-code", "1", "--python", str(STUDY_DIR / "storybook_ghat.py"), "--", str(out_dir / "story"), "--skip-render"], STUDY_DIR, env, "Stage 3: storybook_ghat.py")
        run_step([blender, "-b", str(out_dir / "story" / "storybook-ghat.blend"), "-t", str(args.threads), "--python-exit-code", "1", "--python", str(STUDY_DIR / "storybook_finish.py"), "--", str(out_dir / "finish"), "--skip"], STUDY_DIR, env, "Stage 4: storybook_finish.py")
        run_step([blender, "-b", str(out_dir / "finish" / "monsoon-finish.blend"), "-t", str(args.threads), "--python-exit-code", "1", "--python", str(STUDY_DIR / "storybook_air.py"), "--", str(out_dir / "air"), "skip", "moderate"], STUDY_DIR, env, "Stage 5: storybook_air.py")
        run_step([blender, "-b", str(out_dir / "air" / "monsoon-air.blend"), "-t", str(args.threads), "--python-exit-code", "1", "--python", str(STUDY_DIR / "roam/export_roam.py"), "--", str(STUDY_DIR), str(build_dir), str(out_dir / "finish" / "finish-checks.json")], STUDY_DIR, env, f"Stage 6: export_roam.py ({args.look})")

    pack_cmd = [sys.executable, str(ROAM_DIR / "pack.py"), str(build_dir), str(html_path)]
    if args.three:
        if args.look != "gouache-verge":
            raise ValueError("--three requires --look gouache-verge")
        pack_cmd.extend(["--generated-materials", "--three"])
    run_step(pack_cmd, STUDY_DIR, env, "Pack Kesarganj.html")

    node = shutil.which("node")
    if not node:
        raise FileNotFoundError("Node.js not found on PATH.")
    run_step([node, "roam/test.mjs", str(build_dir / "route.json")], STUDY_DIR, env, "Node check: route.json")
    run_step([node, "roam/foot-test.mjs", str(build_dir / "walk.json"), str(build_dir / "route.json")], STUDY_DIR, env, "Node check: foot-test.mjs")
    run_step([node, "roam/ui-test.mjs", str(html_path)], STUDY_DIR, env, "Node check: ui-test.mjs")
    run_step([node, "roam/grove-test.mjs", str(build_dir / "route.json")], STUDY_DIR, env, "Node check: grove-test.mjs")
    run_step([node, "roam/river-test.mjs", str(build_dir / "route.json")], STUDY_DIR, env, "Node check: river-test.mjs")
    run_step([node, "roam/wildlife-test.mjs", str(build_dir / "route.json")], STUDY_DIR, env, "Node check: wildlife-test.mjs")

    if args.pages_dir:
        write_pages_bundle(html_path, args.pages_dir.resolve())

    if args.ue5_dir:
        blender = find_blender()
        run_step(
            [
                blender, "-b", str(out_dir / "air" / "monsoon-air.blend"),
                "-t", str(args.threads), "--python-exit-code", "1",
                "--python", str(STUDY_DIR / "roam/export_ue5.py"), "--", str(args.ue5_dir.resolve()),
            ],
            STUDY_DIR, env, "Export Unreal Engine 5 pack (GLB + FBX)",
        )

    print(f"\nDONE: {html_path}")


if __name__ == "__main__":
    main()
