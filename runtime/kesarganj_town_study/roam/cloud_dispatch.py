"""Dispatch Kesarganj GPU build, Cycles OptiX, and WebGL2 jobs to Google Colab via gdrive."""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
import time
import zipfile
from pathlib import Path

ROAM_DIR = Path(__file__).resolve().parent
STUDY_DIR = ROAM_DIR.parent
REPO_ROOT = STUDY_DIR.parents[1]

COLAB_NOTEBOOK_ID = "1QQblAklhk3dNhlQq0wZ9M5qMVFgh9QlN"
COLAB_URL = f"https://colab.research.google.com/drive/{COLAB_NOTEBOOK_ID}"
DRIVE_ROOT_NAME = "Kesarganj_Cloud"
FOLDER_MIME = "application/vnd.google-apps.folder"


def run_gdrive(*args: str, parse_json: bool = False):
    """Run the gdrive CLI and optionally decode its JSON stdout, retrying transient 403/429 rate limits."""
    exe = shutil.which("gdrive") or "gdrive"
    cmd = [exe, *args]
    if parse_json:
        cmd.append("--json")
    for attempt in range(4):
        res = subprocess.run(cmd, text=True, encoding="utf-8", capture_output=True)
        if res.returncode == 0:
            if parse_json:
                text = res.stdout.strip()
                return json.loads(text) if text else []
            return res.stdout.strip()
        err = res.stderr.strip() or res.stdout.strip()
        if ("rateLimitExceeded" in err or "Quota exceeded" in err or "429" in err) and attempt < 3:
            wait = 15 * (attempt + 1)
            print(f"Drive API rate limit hit; retrying in {wait}s...", file=sys.stderr)
            time.sleep(wait)
            continue
        raise RuntimeError(f"gdrive {' '.join(args)} failed: {err}")
    raise RuntimeError(f"gdrive {' '.join(args)} failed after retries")


def find_in_folder(parent_id: str | None, name: str, mime: str | None = None) -> dict | None:
    """Find an exact file/folder inside parent_id (or Drive root when parent_id is None)."""
    if parent_id:
        items = run_gdrive("readonly", "ls", parent_id, "--max", "200", parse_json=True)
    else:
        items = run_gdrive("readonly", "search", "--name-exact", name, parse_json=True)
    for item in items:
        if item.get("name") != name:
            continue
        if mime and item.get("mimeType") != mime:
            continue
        return item
    return None


def ensure_folder(name: str, parent_id: str | None = None) -> str:
    """Return existing Drive folder ID or create it."""
    existing = find_in_folder(parent_id, name, FOLDER_MIME)
    if existing:
        return existing["id"]
    args = ["mutate", "mkdir", name]
    if parent_id:
        args.extend(["--parent", parent_id])
    out = run_gdrive(*args, parse_json=False)
    m = re.search(r"ID:\s*([A-Za-z0-9_-]+)", out)
    if m:
        return m.group(1)
    created = find_in_folder(parent_id, name, FOLDER_MIME)
    if not created:
        raise RuntimeError(f"Created folder {name!r} but could not resolve its ID: {out}")
    return created["id"]


def ensure_workspace() -> dict[str, str]:
    """Ensure MyDrive/Kesarganj_Cloud/{inbox,outbox,tools} exist and return their IDs."""
    root_id = ensure_folder(DRIVE_ROOT_NAME)
    children = run_gdrive("readonly", "ls", root_id, "--max", "200", parse_json=True)
    by_name = {
        item["name"]: item["id"]
        for item in children
        if item.get("mimeType") == FOLDER_MIME and item.get("name")
    }
    ids = {"root": root_id}
    for sub in ("inbox", "outbox", "tools"):
        if sub in by_name:
            ids[sub] = by_name[sub]
        else:
            out = run_gdrive("mutate", "mkdir", sub, "--parent", root_id, parse_json=False)
            m = re.search(r"ID:\s*([A-Za-z0-9_-]+)", out)
            ids[sub] = m.group(1) if m else ensure_folder(sub, root_id)
    return ids


def build_job_zip(zip_path: Path, tasks: list[str], samples: int, look: str, shutdown_after: bool) -> None:
    """Package local town_study sources, Three.js vendor, and cast GLBs into a self-contained job zip."""
    job_id = zip_path.stem.removeprefix("job_")
    job_cfg = {
        "job_id": job_id,
        "tasks": tasks,
        "samples": samples,
        "look": look,
        "shutdown_after": shutdown_after,
        "created_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("job.json", json.dumps(job_cfg, indent=2))
        for path in STUDY_DIR.rglob("*"):
            if path.is_dir():
                continue
            rel = path.relative_to(REPO_ROOT)
            if "__pycache__" in rel.parts or path.suffix == ".ipynb":
                continue
            zf.write(path, rel.as_posix())
        vendor = REPO_ROOT / "loops" / "production_pipeline" / "vendor" / "three.module.min.js"
        if vendor.is_file():
            zf.write(vendor, vendor.relative_to(REPO_ROOT).as_posix())
        cast_dir = REPO_ROOT / "assets" / "cast3d"
        if cast_dir.is_dir():
            for glb in cast_dir.glob("*.glb"):
                zf.write(glb, glb.relative_to(REPO_ROOT).as_posix())


def cmd_init(_args: argparse.Namespace) -> None:
    folders = ensure_workspace()
    print(json.dumps({"drive_folders": folders, "colab_url": COLAB_URL}, indent=2))


def cmd_status(_args: argparse.Namespace) -> None:
    folders = ensure_workspace()
    status_item = find_in_folder(folders["root"], "worker_status.json")
    worker_status = None
    if status_item:
        with tempfile.TemporaryDirectory() as tmp:
            dst = Path(tmp) / "worker_status.json"
            run_gdrive("readonly", "download", status_item["id"], "--out", str(dst))
            worker_status = json.loads(dst.read_text(encoding="utf-8"))
    inbox = run_gdrive("readonly", "ls", folders["inbox"], "--max", "50", parse_json=True)
    outbox = run_gdrive("readonly", "ls", folders["outbox"], "--max", "50", parse_json=True)
    print(json.dumps({
        "colab_url": COLAB_URL,
        "worker_status": worker_status,
        "inbox_queued": [x["name"] for x in inbox if x.get("name", "").endswith(".zip")],
        "outbox_results": [x["name"] for x in outbox if x.get("name", "").endswith(".zip")],
    }, indent=2))


def extract_result(file_id: str, job_id: str, out_root: Path) -> Path:
    dest = (out_root / job_id).resolve()
    dest.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        zpath = Path(tmp) / f"result_{job_id}.zip"
        run_gdrive("readonly", "download", file_id, "--out", str(zpath))
        with zipfile.ZipFile(zpath, "r") as zf:
            zf.extractall(dest)
    meta_file = dest / "job_result.json"
    if meta_file.is_file():
        print(meta_file.read_text(encoding="utf-8"))
    print(f"Extracted cloud result to: {dest}")
    return dest


def cmd_submit(args: argparse.Namespace) -> None:
    folders = ensure_workspace()
    job_id = time.strftime("%Y%m%d_%H%M%S", time.gmtime())
    tasks = [t.strip() for t in args.tasks.split(",") if t.strip()]
    with tempfile.TemporaryDirectory() as tmp:
        zpath = Path(tmp) / f"job_{job_id}.zip"
        build_job_zip(zpath, tasks, args.samples, args.look, args.shutdown_after)
        size_mb = zpath.stat().st_size / (1024 * 1024)
        print(f"Uploading {zpath.name} ({size_mb:.2f} MiB) to Drive inbox...")
        out = run_gdrive("mutate", "upload", str(zpath), "--parent", folders["inbox"], parse_json=False)
        m = re.search(r"ID:\s*([A-Za-z0-9_-]+)", out)
        up_id = m.group(1) if m else (find_in_folder(folders["inbox"], zpath.name) or {}).get("id", "?")
        print(f"Queued job {job_id} (Drive ID: {up_id})")

    if not args.wait:
        print(f"Open Colab worker if not running: {COLAB_URL}")
        print(f"Pull later with: python runtime/kesarganj_town_study/roam/cloud_dispatch.py pull --job {job_id}")
        return

    target_name = f"result_{job_id}.zip"
    deadline = time.time() + args.timeout
    print(f"Waiting up to {args.timeout}s for {target_name} in Drive outbox...")
    while time.time() < deadline:
        found = find_in_folder(folders["outbox"], target_name)
        if found:
            extract_result(found["id"], job_id, args.out)
            return
        time.sleep(20)
    raise TimeoutError(f"Timed out waiting for {target_name}. Start/check Colab at: {COLAB_URL}")


def cmd_pull(args: argparse.Namespace) -> None:
    folders = ensure_workspace()
    outbox = run_gdrive("readonly", "ls", folders["outbox"], "--max", "100", parse_json=True)
    results = sorted(
        (x for x in outbox if x.get("name", "").startswith("result_") and x["name"].endswith(".zip")),
        key=lambda x: x.get("modifiedTime", ""),
        reverse=True,
    )
    if not results:
        raise FileNotFoundError("No result_*.zip files found in Drive outbox.")
    if args.job:
        target = f"result_{args.job}.zip"
        match = next((x for x in results if x["name"] == target), None)
        if not match:
            raise FileNotFoundError(f"{target} not found in Drive outbox.")
    else:
        match = results[0]
    job_id = match["name"][len("result_"):-len(".zip")]
    extract_result(match["id"], job_id, args.out)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)

    p_init = sub.add_parser("init", help="Create Drive folders and show Colab worker URL")
    p_init.set_defaults(func=cmd_init)

    p_stat = sub.add_parser("status", help="Inspect Colab worker heartbeat, inbox, and outbox")
    p_stat.set_defaults(func=cmd_status)

    p_sub = sub.add_parser("submit", help="Package local changes and submit a GPU job to Drive inbox")
    p_sub.add_argument("--tasks", default="build,cycles,webgl,ue5", help="Comma-separated: build,cycles,webgl,ue5")
    p_sub.add_argument("--samples", type=int, default=64, help="Cycles GPU samples")
    p_sub.add_argument("--look", default="gouache-verge")
    p_sub.add_argument("--shutdown-after", action="store_true", help="Disconnect Colab runtime after this job")
    p_sub.add_argument("--wait", action="store_true", help="Poll outbox and download results when done")
    p_sub.add_argument("--timeout", type=int, default=1800, help="Wait timeout in seconds")
    p_sub.add_argument("--out", type=Path, default=REPO_ROOT / "out" / "cloud_results")
    p_sub.set_defaults(func=cmd_submit)

    p_pull = sub.add_parser("pull", help="Download and extract latest (or --job) result zip from outbox")
    p_pull.add_argument("--job", default=None, help="Job ID (e.g. 20261201_054500)")
    p_pull.add_argument("--out", type=Path, default=REPO_ROOT / "out" / "cloud_results")
    p_pull.set_defaults(func=cmd_pull)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
