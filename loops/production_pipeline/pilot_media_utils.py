"""Shared media generation, sprite cutout, Mixkit audio resolution, and FFmpeg mastering utilities."""

from __future__ import annotations

import asyncio
import json
import re
import subprocess
import wave
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from PIL import Image

from loops.common.config_loader import find_repo_root, load_json, save_json
from loops.production_pipeline.engines.godmode_bridge import resolve_mixkit_audio
from loops.production_pipeline.qa_gate import audit_production_package


def run_cmd(cmd: list[str], cwd: Path | None = None, timeout: int = 900) -> subprocess.CompletedProcess[str]:
    """Run a subprocess with UTF-8 output capture and clear error reporting."""
    proc = subprocess.run(
        cmd,
        cwd=str(cwd) if cwd else None,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
    )
    if proc.returncode != 0:
        raise RuntimeError(
            f"Command failed ({proc.returncode}): {' '.join(cmd)}\nSTDOUT:\n{proc.stdout}\nSTDERR:\n{proc.stderr}"
        )
    return proc


def probe_media(path: Path) -> dict[str, Any]:
    """Return ffprobe JSON metadata (format + streams) for a media file."""
    proc = run_cmd(
        ["ffprobe", "-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", str(path)],
        timeout=30,
    )
    return json.loads(proc.stdout)


def probe_duration(path: Path) -> float:
    """Measure exact media duration in seconds using ffprobe."""
    return float(probe_media(path)["format"]["duration"])


def generate_image_cached(
    prompt: str,
    out_path: Path,
    aspect_ratio: str,
    ref_images: list[Path] | None = None,
    image_size: str = "2K",
) -> Path:
    """Generate an image via gemini-nano-banana-2.1 unless already cached on disk."""
    if out_path.is_file() and out_path.stat().st_size > 1024:
        return out_path
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "gemini-api", "image", prompt,
        "-m", "gemini-nano-banana-2.1",
        "--aspect-ratio", aspect_ratio,
        "--image-size", image_size,
        "--out", str(out_path),
    ]
    for ref in ref_images or []:
        cmd.extend(["-i", str(ref)])
    run_cmd(cmd, timeout=180)
    return out_path


def _parse_srt_to_words(srt_text: str) -> list[dict[str, Any]]:
    """Convert SRT blocks into evenly distributed per-word timings (fallback when word JSON unavailable)."""
    blocks = re.split(r"\r?\n\r?\n", srt_text.strip())
    words_out: list[dict[str, Any]] = []

    def _ts_to_sec(ts: str) -> float:
        hh, mm, rest = ts.strip().split(":")
        ss, ms = rest.replace(",", ".").split(".")
        return int(hh) * 3600 + int(mm) * 60 + int(ss) + int(ms) / 1000.0

    for blk in blocks:
        lines = [ln.strip() for ln in blk.splitlines() if ln.strip()]
        if len(lines) < 3 or "-->" not in lines[1]:
            continue
        t_start, t_end = [ _ts_to_sec(part) for part in lines[1].split("-->") ]
        text = re.sub(r"^Speaker \d+:\s*", "", " ".join(lines[2:]))
        tokens = [w for w in text.split() if w]
        if not tokens:
            continue
        dt = max(0.05, (t_end - t_start) / len(tokens))
        for i, tok in enumerate(tokens):
            words_out.append({
                "word": tok,
                "start": round(t_start + i * dt, 3),
                "end": round(t_start + (i + 1) * dt, 3),
            })
    return words_out


def _fmt_srt_ts(sec: float) -> str:
    ms_total = max(0, int(round(sec * 1000)))
    hh = ms_total // 3_600_000
    mm = (ms_total % 3_600_000) // 60_000
    ss = (ms_total % 60_000) // 1000
    ms = ms_total % 1000
    return f"{hh:02d}:{mm:02d}:{ss:02d},{ms:03d}"


def _write_srt_from_words(words: list[dict[str, Any]], srt_path: Path, chunk_size: int = 5) -> None:
    blocks: list[str] = []
    for idx in range(0, len(words), chunk_size):
        chunk = words[idx : idx + chunk_size]
        if not chunk:
            continue
        start_s = _fmt_srt_ts(float(chunk[0]["start"]))
        end_s = _fmt_srt_ts(float(chunk[-1]["end"]))
        text = " ".join(str(item["word"]) for item in chunk)
        blocks.append(f"{len(blocks) + 1}\n{start_s} --> {end_s}\n{text}")
    srt_path.write_text("\n\n".join(blocks) + "\n", encoding="utf-8")


def _synthesize_edge_tts(vo_text: str, edge_voice: str, vo_wav: Path) -> list[dict[str, Any]]:
    import edge_tts  # type: ignore

    mp3_tmp = vo_wav.with_suffix(".tmp.mp3")
    words: list[dict[str, Any]] = []

    async def _run() -> None:
        comm = edge_tts.Communicate(vo_text, edge_voice)
        with mp3_tmp.open("wb") as f:
            async for chunk in comm.stream():
                ctype = chunk.get("type")
                if ctype == "audio":
                    f.write(chunk["data"])
                elif ctype == "WordBoundary":
                    start = round(float(chunk.get("offset", 0)) / 10_000_000.0, 3)
                    dur = max(0.08, float(chunk.get("duration", 1_500_000)) / 10_000_000.0)
                    word = str(chunk.get("text", "")).strip()
                    if word:
                        words.append({"word": word, "start": start, "end": round(start + dur, 3)})

    asyncio.run(_run())
    run_cmd(["ffmpeg", "-y", "-i", str(mp3_tmp), "-ar", "24000", "-ac", "1", str(vo_wav)], timeout=60)
    mp3_tmp.unlink(missing_ok=True)
    if not words:
        dur = probe_duration(vo_wav)
        tokens = [w for w in vo_text.split() if w]
        dt = max(0.05, dur / max(1, len(tokens)))
        words = [{"word": tok, "start": round(i * dt, 3), "end": round((i + 1) * dt, 3)} for i, tok in enumerate(tokens)]
    return words


def generate_audio_bundle(
    vo_text: str,
    voice: str,
    music_prompt: str,
    renders_dir: Path,
    music_mood: str = "tech",
    repo_root: Path | None = None,
) -> dict[str, Any]:
    """Generate TTS VO, real Mixkit (or Lyria) BGM (zero synth), SRT captions, and word timings."""
    root = repo_root or find_repo_root(renders_dir)
    renders_dir.mkdir(parents=True, exist_ok=True)
    vo_txt = renders_dir / "vo_narration.txt"
    vo_txt.write_text(vo_text.strip(), encoding="utf-8")

    vo_wav = renders_dir / "vo.wav"
    edge_words: list[dict[str, Any]] | None = None
    if not (vo_wav.is_file() and vo_wav.stat().st_size > 1024):
        try:
            proc = run_cmd(
                ["gemini-api", "tts", "-f", str(vo_txt), "-m", "gemini-3.8-flash-tts", "--voice", voice, "--out", str(vo_wav)],
                timeout=180,
            )
            printed = [ln.strip() for ln in proc.stdout.splitlines() if ln.strip()]
            if printed and Path(printed[-1]).is_file():
                vo_wav = Path(printed[-1])
        except RuntimeError as exc:
            err_lower = str(exc).lower()
            if any(k in err_lower for k in ("429", "rate_limit_error", "too_many_requests", "quota")):
                edge_voice = "en-IN-PrabhatNeural" if music_mood in {"bhakti", "storytelling"} else "en-US-AndrewNeural"
                edge_words = _synthesize_edge_tts(vo_text.strip(), edge_voice, vo_wav)
            else:
                raise

    # Real Mixkit library first (zero oscillator synth fallbacks per Hima's Rule 5)
    mood_queries = {
        "tech": "soft piano upbeat",
        "storytelling": "cinematic dramatic",
        "bhakti": "soft piano reflective",
        "finance": "cinematic dramatic thriller",
    }
    bgm_path = resolve_mixkit_audio(root, mood_queries.get(music_mood, music_prompt), audio_type="music")

    srt_path = renders_dir / "captions.srt"
    words_path = renders_dir / "words.json"
    if edge_words is not None:
        _write_srt_from_words(edge_words, srt_path)
        save_json(words_path, {"words": edge_words})
        words = edge_words
    else:
        if not (srt_path.is_file() and srt_path.stat().st_size > 10):
            try:
                run_cmd(
                    ["gemini-api", "transcribe", "-i", str(vo_wav), "-m", "gemini-3.5-transcribe", "--no-speakers", "--format", "srt", "--out", str(srt_path)],
                    timeout=180,
                )
            except RuntimeError as exc:
                err_lower = str(exc).lower()
                if any(k in err_lower for k in ("429", "rate_limit_error", "too_many_requests", "quota")):
                    dur = probe_duration(vo_wav)
                    tokens = [w for w in vo_text.split() if w]
                    dt = max(0.05, dur / max(1, len(tokens)))
                    est_words = [{"word": tok, "start": round(i * dt, 3), "end": round((i + 1) * dt, 3)} for i, tok in enumerate(tokens)]
                    _write_srt_from_words(est_words, srt_path)
                else:
                    raise
        cleaned_srt = re.sub(r"(?m)^Speaker \d+:\s*", "", srt_path.read_text(encoding="utf-8"))
        srt_path.write_text(cleaned_srt, encoding="utf-8")
        if not words_path.is_file():
            words = _parse_srt_to_words(cleaned_srt)
            save_json(words_path, {"words": words})
        else:
            words = load_json(words_path).get("words", [])

    return {
        "vo_wav": vo_wav,
        "bgm_path": bgm_path,
        "srt_path": srt_path,
        "words_path": words_path,
        "words": words,
        "vo_duration": probe_duration(vo_wav),
    }


def remove_white_bg_floodfill(src_path: Path, dst_rgba_path: Path, threshold: int = 232) -> Path:
    """Remove exterior white/near-white studio backdrop via border flood-fill while preserving interior whites."""
    bgr = cv2.imread(str(src_path), cv2.IMREAD_COLOR)
    if bgr is None:
        raise FileNotFoundError(f"Could not read image: {src_path}")
    h, w = bgr.shape[:2]
    near_white = ((bgr[:, :, 0] >= threshold) & (bgr[:, :, 1] >= threshold) & (bgr[:, :, 2] >= threshold)).astype(np.uint8) * 255
    ff_mask = np.zeros((h + 2, w + 2), np.uint8)
    bg_mask = np.zeros((h, w), np.uint8)
    seeds = (
        [(x, 0) for x in range(0, w, 4)]
        + [(x, h - 1) for x in range(0, w, 4)]
        + [(0, y) for y in range(0, h, 4)]
        + [(w - 1, y) for y in range(0, h, 4)]
    )
    work = near_white.copy()
    for sx, sy in seeds:
        if work[sy, sx] == 255:
            cv2.floodFill(work, ff_mask, (sx, sy), 128)
    bg_mask[work == 128] = 255
    alpha = cv2.GaussianBlur(255 - bg_mask, (3, 3), 0.7)
    rgba = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGBA)
    rgba[:, :, 3] = alpha
    ys, xs = np.where(alpha > 16)
    if len(xs) > 0 and len(ys) > 0:
        rgba = rgba[max(0, int(ys.min()) - 8) : min(h, int(ys.max()) + 9), max(0, int(xs.min()) - 8) : min(w, int(xs.max()) + 9)]
    dst_rgba_path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(rgba, mode="RGBA").save(dst_rgba_path, format="PNG")
    return dst_rgba_path


def master_video_with_audio_and_captions(
    raw_video: Path,
    vo_wav: Path,
    bgm_path: Path,
    srt_path: Path,
    final_mp4: Path,
    target_duration: float,
    caption_margin_v: int = 44,
    font_size: int = 15,
    burn_captions: bool = True,
    sfx_events: list[tuple[Path, float, float]] | None = None,
) -> Path:
    """Master raw video with VO + ducked Mixkit BGM + optional Mixkit SFX + -14 LUFS loudnorm."""
    renders_dir = srt_path.parent
    final_mp4.parent.mkdir(parents=True, exist_ok=True)
    fade_start = max(0.5, target_duration - 1.0)

    cmd = ["ffmpeg", "-y", "-i", str(raw_video.resolve()), "-i", str(vo_wav.resolve()), "-i", str(bgm_path.resolve())]
    for sfx_path, _, _ in sfx_events or []:
        cmd.extend(["-i", str(sfx_path.resolve())])

    af_parts = [
        f"[1:a]aresample=44100,apad=whole_dur={target_duration:.2f}[vo]",
        f"[2:a]aresample=44100,aloop=loop=-1:size=20000000,atrim=duration={target_duration:.2f},volume=0.14,afade=t=out:st={fade_start:.2f}:d=1.0[bgm]",
    ]
    mix_inputs = ["[vo]", "[bgm]"]
    for idx, (_, delay_sec, vol) in enumerate(sfx_events or [], start=3):
        delay_ms = max(0, int(round(delay_sec * 1000)))
        label = f"sfx{idx}"
        af_parts.append(f"[{idx}:a]aresample=44100,adelay={delay_ms}|{delay_ms},volume={vol:.2f}[{label}]")
        mix_inputs.append(f"[{label}]")

    af_parts.append(f"{''.join(mix_inputs)}amix=inputs={len(mix_inputs)}:duration=first:normalize=0,loudnorm=I=-14:TP=-1.3:LRA=11[aout]")
    af_filter = ";".join(af_parts)

    if burn_captions:
        vf_filter = (
            f"subtitles={srt_path.name}:force_style="
            f"'FontName=Arial,FontSize={font_size},PrimaryColour=&H00FFFFFF,"
            f"OutlineColour=&H00000000,BackColour=&H80000000,BorderStyle=1,Outline=2,Shadow=1,"
            f"Alignment=2,MarginV={caption_margin_v}'"
        )
        cmd.extend(["-vf", vf_filter])

    cmd.extend(
        [
            "-filter_complex", af_filter,
            "-map", "0:v", "-map", "[aout]",
            "-t", f"{target_duration:.2f}",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "medium",
            "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart",
            str(final_mp4.resolve()),
        ]
    )
    run_cmd(cmd, cwd=renders_dir, timeout=240)
    return final_mp4


def extract_contact_sheet(video_path: Path, out_png: Path, fractions: tuple[float, ...] = (0.18, 0.50, 0.82)) -> Path:
    """Extract a multi-frame horizontal contact sheet for visual inspection."""
    dur = probe_duration(video_path)
    out_png.parent.mkdir(parents=True, exist_ok=True)
    tmp_frames: list[Image.Image] = []
    for idx, frac in enumerate(fractions):
        ts = max(0.15, min(dur - 0.15, dur * frac))
        frame_png = out_png.parent / f"_tmp_{video_path.stem}_{idx}.png"
        run_cmd(["ffmpeg", "-y", "-ss", f"{ts:.2f}", "-i", str(video_path), "-frames:v", "1", str(frame_png)], timeout=30)
        with Image.open(frame_png) as im:
            im_rgb = im.convert("RGB")
            im_rgb.thumbnail((480, 480))
            tmp_frames.append(im_rgb.copy())
        frame_png.unlink(missing_ok=True)

    gap = 12
    total_w = sum(f.width for f in tmp_frames) + gap * (len(tmp_frames) - 1)
    max_h = max(f.height for f in tmp_frames)
    sheet = Image.new("RGB", (total_w, max_h), (18, 20, 28))
    x = 0
    for f in tmp_frames:
        sheet.paste(f, (x, (max_h - f.height) // 2))
        x += f.width + gap
    sheet.save(out_png, format="PNG")
    return out_png


def run_qa_for_pilot(
    repo_root: Path,
    channel_id: str,
    brief_path: Path,
    script_path: Path,
    out_audit_path: Path,
) -> dict[str, Any]:
    """Execute mandatory qa_gate.py audit and persist QAAudit JSON."""
    brief = load_json(brief_path)
    script_text = script_path.read_text(encoding="utf-8")
    audit = audit_production_package(repo_root, channel_id, brief, script_text)
    save_json(out_audit_path, audit)
    if not audit["passed"]:
        raise RuntimeError(f"QA Gate blocked {channel_id}: {audit['blocking_issues']}")
    return audit
