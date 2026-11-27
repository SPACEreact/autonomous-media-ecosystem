"""Bridge to C:\\godmode-25d-anime-studio (Three.js, Theatre.js, Rhubarb, Mixkit, Swarm-Reel)."""

from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path
from typing import Any

from loops.common.config_loader import load_json, save_json

PACING_PROFILES: dict[str, dict[str, Any]] = {
    "suspense_noir": {
        "shot_duration_range_sec": [2.2, 4.5],
        "camera_velocity": "slow_creeping_dolly_and_dutch",
        "silence_beats_sec": 0.9,
        "timing_mode": "smooth_acting",
        "bloom_cap": 0.35,
        "grain_cap": 0.035,
    },
    "action_epic": {
        "shot_duration_range_sec": [1.2, 2.6],
        "camera_velocity": "whip_pan_and_fast_push",
        "silence_beats_sec": 0.3,
        "timing_mode": "action_on_2s",
        "bloom_cap": 0.35,
        "grain_cap": 0.035,
    },
    "emotional_karuna": {
        "shot_duration_range_sec": [3.2, 6.0],
        "camera_velocity": "gentle_rise_and_long_hold",
        "silence_beats_sec": 1.4,
        "timing_mode": "smooth_acting",
        "bloom_cap": 0.35,
        "grain_cap": 0.035,
    },
}


def load_bridge_config(repo_root: Path) -> dict[str, Any]:
    """Load config/studio_bridges.json."""
    return load_json(repo_root / "config" / "studio_bridges.json")


def run_rhubarb_lipsync(repo_root: Path, wav_path: Path, out_json: Path) -> Path:
    """Execute Rhubarb Lip Sync (A-H, X) on a WAV file and return output JSON path."""
    cfg = load_bridge_config(repo_root)
    rhubarb = Path(cfg["rhubarb_exe"])
    if not rhubarb.is_file():
        raise FileNotFoundError(f"Rhubarb binary not found: {rhubarb}")
    out_json.parent.mkdir(parents=True, exist_ok=True)
    proc = subprocess.run(
        [str(rhubarb), "-f", "json", "-o", str(out_json), str(wav_path)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=120,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"Rhubarb failed ({proc.returncode}): {proc.stderr}")
    return out_json


def resolve_mixkit_audio(
    repo_root: Path,
    query: str,
    audio_type: str = "music",
) -> Path:
    """Resolve a real downloaded Mixkit MP3/WAV from C:\\godmode-25d-anime-studio (zero synth fallback)."""
    cfg = load_bridge_config(repo_root)
    studio_root = Path(cfg["godmode_studio_root"])
    lib_path = Path(cfg["audio_library_json"])
    if not lib_path.is_file():
        raise FileNotFoundError(f"Mixkit audio_library.json missing: {lib_path}")

    library = load_json(lib_path)
    q_tokens = set(re.findall(r"[a-z0-9]+", query.lower()))
    best_path: Path | None = None
    best_score = -1.0

    for item in library.get("items", []):
        if item.get("type") != audio_type:
            continue
        rel = item.get("local_path", "")
        candidate = studio_root / rel
        if not (candidate.is_file() and candidate.stat().st_size > 1024):
            continue
        blob = f"{item.get('title', '')} {item.get('query', '')} {' '.join(item.get('tags', []))}"
        item_tokens = set(re.findall(r"[a-z0-9]+", blob.lower()))
        score = len(q_tokens & item_tokens) / max(1, len(q_tokens))
        if score > best_score:
            best_score = score
            best_path = candidate

    if best_path is not None:
        return best_path

    # Fallback to first valid real Mixkit file of matching type on disk
    fallback_dir = Path(cfg["music_dir"] if audio_type == "music" else cfg["sfx_dir"])
    for f in sorted(fallback_dir.iterdir()):
        if f.is_file() and f.suffix.lower() in {".mp3", ".wav"} and f.stat().st_size > 1024:
            return f
    raise FileNotFoundError(f"No real Mixkit {audio_type} files found under {fallback_dir}")


def _infer_pacing_profile(topic: str, requested: str = "auto") -> str:
    if requested in PACING_PROFILES:
        return requested
    low = topic.lower()
    if any(k in low for k in ("war", "battle", "chakra", "sword", "chase", "clash")):
        return "action_epic"
    if any(k in low for k in ("bohemia", "mystery", "fog", "secret", "scandal", "shadow", "dark")):
        return "suspense_noir"
    return "emotional_karuna"


def build_godmode_story_plan(
    repo_root: Path,
    manifest: dict[str, Any],
    brief: dict[str, Any],
    scenes: list[dict[str, Any]],
    work_dir: Path,
    pacing_profile: str = "auto",
) -> dict[str, Any]:
    """Route 02_ai_storytelling to C:\\godmode-25d-anime-studio with story-driven pacing."""
    cfg = load_bridge_config(repo_root)
    profile_key = _infer_pacing_profile(brief["topic"], pacing_profile)
    profile = PACING_PROFILES[profile_key]
    bgm_file = resolve_mixkit_audio(repo_root, "cinematic dramatic mystery" if profile_key == "suspense_noir" else "soft piano", "music")

    blueprint = {
        "schema_version": "2.0",
        "studio_root": cfg["godmode_studio_root"],
        "channel_id": manifest["channel_id"],
        "project_title": brief["topic"],
        "aspect_ratio": manifest.get("aspect_ratio", "9:16"),
        "pacing_profile": profile_key,
        "pacing_rules": profile,
        "public_domain_verified": brief.get("compliance_flags", {}).get("public_domain_verified", False),
        "audio": {
            "source": "mixkit_library",
            "bgm_path": str(bgm_file),
            "target_lufs": -14.0,
        },
        "studio_commands": {
            "validate_blueprint": f"npm --prefix {cfg['godmode_studio_root']} run validate:blueprint",
            "qa_gate": f"npm --prefix {cfg['godmode_studio_root']} run qa:gate",
            "render_movie": f"npm --prefix {cfg['godmode_studio_root']} run render:movie",
        },
        "shots": [
            {
                "shot_number": s["scene_id"],
                "pacing_window_sec": profile["shot_duration_range_sec"],
                "timing_mode": profile["timing_mode"],
                "camera_choreography": profile["camera_velocity"],
                "narration": s["narration"],
            }
            for s in scenes
        ],
    }
    bp_path = work_dir / "godmode_story_blueprint.json"
    save_json(bp_path, blueprint)
    return {
        "engine": "godmode_25d_anime",
        "artifacts": {"godmode_story_blueprint": str(bp_path)},
        "commands": [],
    }


def build_godmode_bhakti_plan(
    repo_root: Path,
    manifest: dict[str, Any],
    brief: dict[str, Any],
    scenes: list[dict[str, Any]],
    work_dir: Path,
) -> dict[str, Any]:
    """Route 03_bhakti_spiritual to C:\\godmode-25d-anime-studio swarm-reel & Untold Katha profile."""
    cfg = load_bridge_config(repo_root)
    profile = PACING_PROFILES["emotional_karuna"]
    bgm_file = resolve_mixkit_audio(repo_root, "soft piano reflective", "music")
    studio_root = Path(cfg["godmode_studio_root"])
    existing_outputs = [
        str(studio_root / "output" / f"{slug}_9x16_shorts.mp4")
        for slug in cfg.get("existing_bhakti_projects", [])
        if (studio_root / "output" / f"{slug}_9x16_shorts.mp4").is_file()
    ]

    swarm_handoff = {
        "engine": "godmode_swarm_bhakti",
        "studio_root": cfg["godmode_studio_root"],
        "swarm_reel_skill": cfg["swarm_reel_skill"],
        "untold_katha_profile": cfg["untold_katha_profile"],
        "existing_bhakti_projects": cfg.get("existing_bhakti_projects", []),
        "existing_rendered_reels": existing_outputs,
        "hima_rulings": {
            "bloom_max": profile["bloom_cap"],
            "grain_max": profile["grain_cap"],
            "timing_mode": "smooth_acting",
            "captions_max_y": 0.78,
            "audio_lufs": -14.0,
            "mixkit_only": True,
        },
        "bgm_path": str(bgm_file),
        "brief_id": brief["brief_id"],
        "topic": brief["topic"],
        "shots": len(scenes),
    }
    handoff_path = work_dir / "swarm_bhakti_handoff.json"
    save_json(handoff_path, swarm_handoff)
    return {
        "engine": "godmode_swarm_bhakti",
        "artifacts": {"swarm_bhakti_handoff": str(handoff_path)},
        "commands": [],
    }
