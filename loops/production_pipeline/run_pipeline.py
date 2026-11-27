"""Automated Video Production Pipeline (Section 4.2): Script -> Engine Render -> Audio -> QA Gate."""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from loops.common.config_loader import load_channel_manifest, load_json, save_json, validate_against_schema
from loops.common.metrics_logger import log_metric, utc_now_iso
from loops.knowledge_loop.ingest_dump import apply_to_pipeline
from loops.vision_memory.trajectory_store import recommend_starting_preset
from loops.production_pipeline.engines.arsenal_hyperframes_engine import build_arsenal_hyperframes_plan
from loops.production_pipeline.engines.bhakti_threejs_engine import build_bhakti_scene
from loops.production_pipeline.engines.finance_3d_animator_engine import build_3d_finance_plan
from loops.production_pipeline.engines.finance_python_engine import render_finance_video
from loops.production_pipeline.engines.finance_viral_engine import build_viral_finance_plan
from loops.production_pipeline.engines.godmode_bridge import build_godmode_bhakti_plan, build_godmode_story_plan
from loops.production_pipeline.engines.sprite_anchor_engine import build_anchor_plan
from loops.production_pipeline.engines.stickman_cinematic_engine import build_stickman_package
from loops.production_pipeline.qa_gate import audit_production_package, require_editorial_scenes
from loops.production_pipeline.studio_visual_style import load_studio_visual_style, visual_style_prompt

STYLE_PRESETS: dict[str, dict[str, str]] = {
    "default": {
        "style_anchor": "Channel default visual direction",
        "negative_constraints": "no blurry text, no watermark, no random neon slop, no inconsistent character faces",
    },
    "stickman_line_art": {
        "style_anchor": "Minimalist hand-drawn ink stickman figure on warm off-white paper, uniform 3px stroke weight, expressive gesture silhouette",
        "negative_constraints": "no 3D photorealism, no cluttered background, no stroke thickness drift, no watermark",
    },
    "rough_whiteboard": {
        "style_anchor": "Excalidraw and Rough.js clean hand-drawn whiteboard diagram, crisp vector arrows, high-contrast emerald and navy callouts",
        "negative_constraints": "no dense text walls, no messy overlapping labels, no generic purple-cyan AI glow",
    },
    "saas_launch_film": {
        "style_anchor": "Anti-slop SaaS commercial launch aesthetic, crisp Magic UI kinetic cards, sharp geometric sans typography, >4.5:1 contrast",
        "negative_constraints": "no generic purple gradients, no floating glowing orbs, no cluttered multi-card grids",
    },
    "cinematic_storybook": {
        "style_anchor": "Stickman Cinematic chiaroscuro amber rim lighting anchored to 3-view character reference sheets",
        "negative_constraints": "no modern anachronisms, no face drift across cuts, no watermark",
    },
    "sacred_luminous": {
        "style_anchor": "Serene traditional 2D devotional sprite artwork inside layered Three.js 2.5D temple atmosphere",
        "negative_constraints": "no sensationalism, no harsh strobing, no disrespectful caricature",
    },
}


def _resolve_style_preset(channel_id: str, requested: str) -> str:
    if requested != "default":
        return requested
    defaults = {
        "01_tech_lifestyle_news": "saas_launch_film",
        "02_ai_storytelling": "cinematic_storybook",
        "03_bhakti_spiritual": "sacred_luminous",
        "04_finance_wealth": "rough_whiteboard",
    }
    return defaults.get(channel_id, "default")


def _build_continuity_lock(
    manifest: dict[str, Any], preset_key: str, style_contract: dict[str, Any] | None = None
) -> dict[str, Any]:
    preset = STYLE_PRESETS.get(preset_key, STYLE_PRESETS["default"])
    aspect = manifest.get("aspect_ratio", "16:9")
    contract = style_contract or {}
    direction = visual_style_prompt(contract)
    return {
        "style_preset": preset_key,
        "studio_style": contract,
        "visual_style": " | ".join(part for part in (manifest["visual_style"], preset["style_anchor"], direction) if part),
        "aspect_ratio": aspect,
        "safe_zone": "Central 80% safe zone (avoid bottom caption band and right-side UI icons)" if aspect == "9:16" else "16:9 title-safe 90% frame",
        "character_anchor": "Use character_sheets/*.json front/side/back reference images via -i when present",
        "negative_constraints": "; ".join(part for part in (preset["negative_constraints"], contract.get("avoid")) if part),
    }


def _build_scene_beats(scene_id: int, duration_sec: int, narration: str, core_visual: str) -> list[dict[str, Any]]:
    """Structure every clip into 3 timed beats for dense visual pacing."""
    third = max(1, duration_sec // 3)
    return [
        {"beat": 1, "window_sec": f"0-{third}s", "action": f"Hook & visual entrance for scene {scene_id}: {core_visual}"},
        {"beat": 2, "window_sec": f"{third}-{third * 2}s", "action": f"Primary transformation/explanation synchronized to narration: {narration[:90]}"},
        {"beat": 3, "window_sec": f"{third * 2}-{duration_sec}s", "action": "Payoff hold and clean visual transition lead-out."},
    ]


def _build_stage1_script(manifest: dict[str, Any], brief: dict[str, Any], continuity_lock: dict[str, Any]) -> dict[str, Any]:
    """Build deterministic structured script package (used in dry-run and as fallback template)."""
    cid = manifest["channel_id"]
    disclaimer = ""
    if cid == "04_finance_wealth":
        disclaimer = manifest["compliance_rules"].get(
            "mandatory_disclaimer_text",
            "Educational content only — not personalized financial, investment, or tax advice.",
        )

    raw_scenes = [
        (1, 6, brief["hook"], f"opening hook frame for: {brief['topic']}", "Smooth push-in reveal highlighting central subject."),
        (2, 9, brief["core_narrative"], "clear explanatory mid-scene illustrating core insight", "Clean horizontal pan with subtle depth parallax."),
        (
            3,
            6,
            (f"{disclaimer} " if disclaimer else "") + "Subscribe to our B2B Video-Ad System via the pinned link to automate this quality for your brand.",
            "calm closing slate with space for caption overlay",
            "Gentle settle shot.",
        ),
    ]

    if "editorial_scenes" in brief:
        raw_scenes = [
            (i, scene["duration_sec"], scene["narration"], scene["visual"],
             "Match the planned screen action; hold evidence long enough to read.")
            for i, scene in enumerate(brief["editorial_scenes"], start=1)
        ]

    scenes: list[dict[str, Any]] = []
    for sid, dur, narr, visual_core, motion in raw_scenes:
        visual_prompt = (
            f"{continuity_lock['visual_style']}; {visual_core}; "
            f"safe-zone: {continuity_lock['safe_zone']}; avoid: {continuity_lock['negative_constraints']}"
        )
        scenes.append(
            {
                "scene_id": sid,
                "duration_sec": dur,
                "narration": narr,
                "visual_prompt": visual_prompt,
                "motion_prompt": motion,
                "beats": _build_scene_beats(sid, dur, narr, visual_core),
                **({"evidence": brief["editorial_scenes"][sid - 1].get("evidence")}
                   if "editorial_scenes" in brief else {}),
            }
        )

    full_text = "\n\n".join(
        [
            f"# {brief['topic']}",
            f"**Channel:** {cid} ({manifest['display_name']})",
            f"**Render Engine:** {manifest.get('render_engine', 'omni_default')}",
            f"**Style Preset:** {continuity_lock['style_preset']}",
            *[f"## Scene {s['scene_id']} ({s['duration_sec']}s)\nNarration: {s['narration']}\nVisual: {s['visual_prompt']}" for s in scenes],
            f"## Description & Pinned Comment CTA\n{brief['b2b_cta']}",
            f"## Mandatory Disclosure\n{disclaimer}" if disclaimer else "## Sources\n" + ", ".join(brief["compliance_flags"].get("sources", [])),
        ]
    )
    return {"scenes": scenes, "script_markdown": full_text}


def _build_default_visual_commands(manifest: dict[str, Any], scenes: list[dict[str, Any]], work_dir: Path) -> list[dict[str, Any]]:
    aspect = manifest.get("aspect_ratio", "16:9")
    renders_dir = work_dir / "renders"
    steps: list[dict[str, Any]] = []
    for s in scenes:
        sid = f"scene_{s['scene_id']:02d}"
        img_out = renders_dir / f"{sid}.png"
        vid_out = renders_dir / f"{sid}.mp4"
        steps.append(
            {
                "shot_id": f"{sid}_keyframe",
                "output_path": str(img_out),
                "cmd": ["gemini-api", "image", s["visual_prompt"], "-m", "gemini-nano-banana-2.1", "--aspect-ratio", aspect, "--image-size", "2K", "--out", str(img_out)],
            }
        )
        steps.append(
            {
                "shot_id": f"{sid}_video",
                "output_path": str(vid_out),
                "cmd": ["gemini-api", "video", s["motion_prompt"], "-m", "gemini-omni-1.2-flash", "--aspect-ratio", aspect, "--resolution", "1080p", "-i", str(img_out), "--out", str(vid_out)],
            }
        )
    return steps


def _build_audio_commands(manifest: dict[str, Any], work_dir: Path) -> list[dict[str, Any]]:
    renders_dir = work_dir / "renders"
    vo_script = work_dir / "vo_narration.txt"
    vo_wav = renders_dir / "voiceover.wav"
    bgm_wav = renders_dir / "soundscape.wav"
    srt_file = renders_dir / "captions.srt"
    return [
        {"shot_id": "audio_voiceover", "output_path": str(vo_wav), "cmd": ["gemini-api", "tts", "-f", str(vo_script), "-m", "gemini-3.8-flash-tts", "--voice", "Kore", "--out", str(vo_wav)]},
        {"shot_id": "audio_soundscape", "output_path": str(bgm_wav), "cmd": ["gemini-api", "music", f"Subtle background score matching tone: {manifest['tone']}", "-m", "lyria-3.5", "--out", str(bgm_wav)]},
        {"shot_id": "captions_srt", "output_path": str(srt_file), "cmd": ["gemini-api", "transcribe", "-i", str(vo_wav), "-m", "gemini-3.5-transcribe", "--format", "srt", "--out", str(srt_file)]},
    ]


def run_pipeline(
    repo_root: Path,
    channel_id: str,
    brief_path: Path,
    live: bool = False,
    out_dir: Path | None = None,
    style_preset: str = "default",
    force: bool = False,
    engine_override: str | None = None,
    render_local: bool = False,
) -> dict[str, Any]:
    """Execute Stages 1-4 of Loop 2 with modular per-channel engine dispatch and shot caching."""
    cdir, manifest = load_channel_manifest(repo_root, channel_id)
    brief = load_json(brief_path)
    if "editorial_scenes" in brief:
        errors = validate_against_schema(brief, repo_root / "config" / "schemas" / "production_brief.schema.json")
        if errors:
            raise ValueError(f"Invalid editorial brief: {'; '.join(errors)}")
        require_editorial_scenes(brief)
        if (engine_override or manifest.get("render_engine")) != "sprite_anchor_hybrid":
            raise ValueError("Evidence-linked editorial scenes currently require sprite_anchor_hybrid")
    work_dir = (out_dir / channel_id / brief["brief_id"]) if out_dir else (cdir / "productions" / brief["brief_id"])
    work_dir.mkdir(parents=True, exist_ok=True)

    resolved_preset = _resolve_style_preset(channel_id, style_preset)
    style_contract = load_studio_visual_style(repo_root, channel_id)
    continuity_lock = _build_continuity_lock(manifest, resolved_preset, style_contract)
    render_engine = engine_override or manifest.get("render_engine", "omni_default")

    # Stage 1: Scripting & Adaptation (Director Mode Treatment)
    script_pkg = _build_stage1_script(manifest, brief, continuity_lock)
    script_md_path = work_dir / "script.md"
    script_md_path.write_text(script_pkg["script_markdown"], encoding="utf-8")
    vo_txt_path = work_dir / "vo_narration.txt"
    vo_txt_path.write_text(" ".join(s["narration"] for s in script_pkg["scenes"]), encoding="utf-8")

    # Audit the source brief and script before dispatch; some engines encode
    # immediately rather than returning commands for the later execution loop.
    qa_audit = audit_production_package(repo_root, channel_id, brief, script_pkg["script_markdown"])
    qa_path = work_dir / "qa_audit.json"
    save_json(qa_path, qa_audit)
    mode = "live" if live else "local_render" if render_local else "dry_run"
    metric = {"channel_id": channel_id, "brief_id": brief["brief_id"], "render_engine": render_engine, "mode": mode}
    if not qa_audit["passed"] and (live or render_local):
        log_metric(repo_root, "production_pipeline", "run_pipeline", "blocked", metric)
        # Do not present plans or outputs from an older run as current.
        return {
            "work_dir": str(work_dir),
            "render_engine": render_engine,
            "engine_artifacts": {},
            "script_path": str(script_md_path),
            "storyboard_path": None,
            "project_path": None,
            "execution_plan_path": None,
            "qa_audit_path": str(qa_path),
            "learned_knowledge_count": 0,
            "vision_preset_matches": 0,
            "qa_passed": False,
        }

    # Pure dry runs still produce planning artifacts, even when QA rejects.
    (work_dir / "renders").mkdir(parents=True, exist_ok=True)
    # Stage 2: Channel-Specific Visual Render Engine Dispatch
    if render_engine == "sprite_anchor_hybrid":
        engine_out = build_anchor_plan(repo_root, manifest, brief, script_pkg["scenes"], work_dir)
    elif render_engine == "stickman_cinematic":
        engine_out = build_stickman_package(manifest, brief, script_pkg["scenes"], work_dir)
    elif render_engine == "godmode_25d_anime":
        engine_out = build_godmode_story_plan(repo_root, manifest, brief, script_pkg["scenes"], work_dir)
    elif render_engine == "bhakti_threejs_25d":
        engine_out = build_bhakti_scene(repo_root, manifest, brief, script_pkg["scenes"], work_dir)
    elif render_engine == "godmode_swarm_bhakti":
        engine_out = build_godmode_bhakti_plan(repo_root, manifest, brief, script_pkg["scenes"], work_dir)
    elif render_engine == "python_code_finance":
        engine_out = render_finance_video(manifest, brief, work_dir, render_mp4=bool(render_local or live))
    elif render_engine == "python_viral_vertical_finance":
        engine_out = build_viral_finance_plan(manifest, brief, work_dir)
    elif render_engine == "threejs_3d_animator_finance":
        engine_out = build_3d_finance_plan(repo_root, manifest, brief, work_dir)
    elif render_engine == "hyperframes_motion_arsenal":
        engine_out = build_arsenal_hyperframes_plan(repo_root, manifest, brief, script_pkg["scenes"], work_dir)
    else:
        engine_out = {"engine": "omni_default", "artifacts": {}, "commands": _build_default_visual_commands(manifest, script_pkg["scenes"], work_dir)}

    learned_hooks = apply_to_pipeline(repo_root, channel_id, topic=brief.get("topic", ""))
    vision_preset = recommend_starting_preset(
        repo_root,
        channel_id=channel_id,
        engine=render_engine,
        aspect_ratio=manifest.get("aspect_ratio", "16:9"),
        topic=brief.get("topic", ""),
    )

    storyboard = {
        "brief_id": brief["brief_id"],
        "channel_id": channel_id,
        "render_engine": render_engine,
        "aspect_ratio": manifest["aspect_ratio"],
        "continuity_lock": continuity_lock,
        "learned_knowledge_hooks": learned_hooks,
        "vision_starting_preset": vision_preset,
        "scenes": script_pkg["scenes"],
    }
    save_json(work_dir / "storyboard.json", storyboard)

    # Stage 3: Combine visual + audio commands and write resumable project.json shot cache
    steps = [*engine_out["commands"], *_build_audio_commands(manifest, work_dir)]
    save_json(work_dir / "execution_plan.json", {"mode": mode, "render_engine": render_engine, "commands": [s["cmd"] for s in steps]})

    shot_records: list[dict[str, Any]] = []
    for step in steps:
        out_path = Path(step["output_path"])
        already_exists = out_path.is_file() and not force
        if live:
            if already_exists:
                status = "cached"
            else:
                subprocess.run(step["cmd"], check=True, timeout=900)
                status = "rendered"
        else:
            status = "cached" if already_exists else "planned"
        shot_records.append({"shot_id": step["shot_id"], "output_path": step["output_path"], "status": status})

    project_manifest = {
        "brief_id": brief["brief_id"],
        "channel_id": channel_id,
        "render_engine": render_engine,
        "style_preset": resolved_preset,
        "engine_artifacts": engine_out["artifacts"],
        "updated_at": utc_now_iso(),
        "shots": shot_records,
    }
    project_path = work_dir / "project.json"
    save_json(project_path, project_manifest)

    log_metric(
        repo_root,
        "production_pipeline",
        "run_pipeline",
        "passed" if qa_audit["passed"] else "blocked",
        metric,
    )
    return {
        "work_dir": str(work_dir),
        "render_engine": render_engine,
        "engine_artifacts": engine_out["artifacts"],
        "script_path": str(script_md_path),
        "storyboard_path": str(work_dir / "storyboard.json"),
        "project_path": str(project_path),
        "execution_plan_path": str(work_dir / "execution_plan.json"),
        "qa_audit_path": str(qa_path),
        "learned_knowledge_count": len(learned_hooks),
        "vision_preset_matches": vision_preset["matched_count"],
        "qa_passed": qa_audit["passed"],
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Loop 2: Automated Video Production Pipeline")
    parser.add_argument("--repo-root", type=Path, default=REPO_ROOT)
    parser.add_argument("--channel", required=True)
    parser.add_argument("--brief", type=Path, required=True)
    parser.add_argument("--style-preset", default="default", choices=sorted(STYLE_PRESETS.keys()))
    parser.add_argument(
        "--engine",
        default=None,
        choices=[
            "sprite_anchor_hybrid",
            "stickman_cinematic",
            "godmode_25d_anime",
            "bhakti_threejs_25d",
            "godmode_swarm_bhakti",
            "python_code_finance",
            "python_viral_vertical_finance",
            "threejs_3d_animator_finance",
            "hyperframes_motion_arsenal",
            "omni_default",
        ],
    )
    parser.add_argument("--render-local", action="store_true", help="Run zero-API local Python/FFmpeg video encoding where supported")
    parser.add_argument("--force", action="store_true", help="Re-render cached shots in live mode")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true", help="Generate script, storyboard, engine artifacts, project manifest, and QA audit without paid API calls")
    mode.add_argument("--live", action="store_true", help="Execute live Google Ultra media generation commands")
    parser.add_argument("--out-dir", type=Path, default=None)
    args = parser.parse_args(argv)

    result = run_pipeline(
        repo_root=args.repo_root.resolve(),
        channel_id=args.channel,
        brief_path=args.brief.resolve(),
        live=bool(args.live),
        out_dir=args.out_dir.resolve() if args.out_dir else None,
        style_preset=args.style_preset,
        force=bool(args.force),
        engine_override=args.engine,
        render_local=bool(args.render_local),
    )
    print(json.dumps(result, indent=2))
    return 0 if result["qa_passed"] else 2


if __name__ == "__main__":
    raise SystemExit(main())


