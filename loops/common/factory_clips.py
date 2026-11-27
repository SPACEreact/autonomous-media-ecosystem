"""Decode hash-pinned reviewed clips into small, muted local frame streams."""
from __future__ import annotations

from contextlib import ExitStack, contextmanager
from hashlib import sha256
from pathlib import Path
from subprocess import TimeoutExpired
from tempfile import TemporaryDirectory

CLIP_W, CLIP_H = 216, 219
CLIP_FPS = 12
FRAME_BYTES = CLIP_W * CLIP_H * 3
MAX_SOURCE_BYTES = 48 * 1024 * 1024


class AssetUnavailable(RuntimeError):
    """Missing or invalid local input; preserve the job for a prepared worker."""


def copy_reviewed_file(entry,root,copy):
    base=root.resolve()
    raw=entry["path"]
    source=(base/raw).resolve()
    if not source.is_relative_to(base) or not source.is_file():
        raise AssetUnavailable(f"Missing or out-of-root reviewed clip: {raw}")
    total=0
    digest=sha256()
    try:
        with source.open("rb") as src,copy.open("xb") as dst:
            while chunk:=src.read(1024*1024):
                total+=len(chunk)
                if total>MAX_SOURCE_BYTES:
                    raise AssetUnavailable(f"Clip exceeds 48 MiB: {raw}")
                digest.update(chunk)
                dst.write(chunk)
    except OSError as exc:
        raise AssetUnavailable(f"Could not stage reviewed clip: {raw}") from exc
    if digest.hexdigest()!=entry["sha256"]:
        raise AssetUnavailable(f"Clip SHA-256 does not match review: {raw}")


@contextmanager
def prepare_clips(script,root,out):
    from loops.common.factory_media import command

    selected=[(i,s["local_clip"],s["duration_sec"]) for i,s in enumerate(script["scenes"],1) if "local_clip" in s]
    if not selected:
        yield {}
        return
    if root is None:
        raise AssetUnavailable("Reviewed footage requires --asset-dir on this worker")
    with TemporaryDirectory(prefix=".clip-stage-",dir=out) as tmp:
        work=Path(tmp)
        prepared={}
        for i,entry,duration in selected:
            original=work/f"scene-{i}.mp4"
            raw_frames=work/f"scene-{i}.rgb"
            copy_reviewed_file(entry,root,original)
            limit=duration*CLIP_FPS
            try:
                command(["ffmpeg","-nostdin","-v","error","-xerror",
                         "-protocol_whitelist","file","-f","mov","-enable_drefs","0",
                         "-threads","1","-max_pixels","8294400","-i",str(original),"-map","0:v:0","-an","-sn","-dn",
                         "-filter_threads","1","-vf",
                         f"fps={CLIP_FPS},scale={CLIP_W}:{CLIP_H}:force_original_aspect_ratio=decrease,setsar=1,"
                         f"pad={CLIP_W}:{CLIP_H}:(ow-iw)/2:(oh-ih)/2:color=0x141820",
                         "-frames:v",str(limit),"-f","rawvideo","-pix_fmt","rgb24",str(raw_frames)],timeout=45)
            except RuntimeError as exc:
                raise AssetUnavailable(f"Could not decode reviewed MP4 for scene {i}") from exc
            except TimeoutExpired as exc:
                raise AssetUnavailable(f"Reviewed MP4 decode timed out for scene {i}") from exc
            finally:
                original.unlink(missing_ok=True)
            if not raw_frames.is_file() or raw_frames.stat().st_size!=limit*FRAME_BYTES:
                raise AssetUnavailable(f"Reviewed MP4 does not cover all {duration}s of scene {i}")
            prepared[i]=raw_frames
        yield prepared


@contextmanager
def scene_clips(paths):
    with ExitStack() as stack:
        yield {i:stack.enter_context(path.open("rb")) for i,path in paths.items()}
