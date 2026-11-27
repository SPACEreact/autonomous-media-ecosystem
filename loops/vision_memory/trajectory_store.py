"""Visual Parameter & Iteration Trajectory Memory Store & Recommender CLI."""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from loops.common.config_loader import load_json, save_json, validate_against_schema
from loops.common.metrics_logger import log_metric, utc_now_iso

VALID_VERDICTS = {"rejected", "needs_refinement", "approved"}


def _norm_rel(repo_root: Path, path_str: str) -> str:
    """Normalize a path string to forward slashes, repo-relative when inside repo_root."""
    clean = (path_str or "").strip()
    if not clean:
        return ""
    p = Path(clean)
    if p.is_absolute():
        try:
            return str(p.resolve().relative_to(repo_root.resolve())).replace("\\", "/")
        except ValueError:
            return clean.replace("\\", "/")
    return clean.replace("\\", "/")


def _memory_root(repo_root: Path) -> Path:
    return repo_root / "knowledge" / "vision_memory"


def _flatten_dict(obj: Any, prefix: str = "") -> dict[str, Any]:
    """Flatten nested dicts into dot-notation key/value pairs for diffing."""
    flat: dict[str, Any] = {}
    if isinstance(obj, dict):
        for k in sorted(obj.keys()):
            key = f"{prefix}.{k}" if prefix else str(k)
            val = obj[k]
            if isinstance(val, dict) and val:
                flat.update(_flatten_dict(val, key))
            else:
                flat[key] = val
    elif prefix:
        flat[prefix] = obj
    return flat


def compute_parameter_diff(prev_params: dict[str, Any], curr_params: dict[str, Any]) -> list[dict[str, Any]]:
    """Return sorted dot-notation parameter deltas between two parameter snapshots."""
    prev_flat = _flatten_dict(prev_params)
    curr_flat = _flatten_dict(curr_params)
    all_keys = sorted(set(prev_flat.keys()) | set(curr_flat.keys()))
    deltas: list[dict[str, Any]] = []
    for key in all_keys:
        in_prev = key in prev_flat
        in_curr = key in curr_flat
        old_val = prev_flat.get(key)
        new_val = curr_flat.get(key)
        if not in_prev or not in_curr or old_val != new_val:
            deltas.append(
                {
                    "param": key,
                    "from": old_val if in_prev else None,
                    "to": new_val if in_curr else None,
                    "reason": "",
                }
            )
    return deltas


def _merge_deltas(
    auto_deltas: list[dict[str, Any]],
    explicit_deltas: list[dict[str, Any]] | None,
) -> list[dict[str, Any]]:
    """Merge auto-computed diffs with explicit reason-annotated deltas."""
    explicit_by_param: dict[str, dict[str, Any]] = {}
    for item in explicit_deltas or []:
        if isinstance(item, dict) and item.get("param"):
            explicit_by_param[str(item["param"])] = item

    merged: list[dict[str, Any]] = []
    seen: set[str] = set()
    for d in auto_deltas:
        p = str(d["param"])
        seen.add(p)
        exp = explicit_by_param.get(p)
        if exp:
            merged.append(
                {
                    "param": p,
                    "from": exp.get("from", d.get("from")),
                    "to": exp.get("to", d.get("to")),
                    "reason": str(exp.get("reason", "")),
                }
            )
        else:
            merged.append(d)

    for item in explicit_deltas or []:
        if not isinstance(item, dict) or not item.get("param"):
            continue
        p = str(item["param"])
        if p not in seen:
            seen.add(p)
            merged.append(
                {
                    "param": p,
                    "from": item.get("from"),
                    "to": item.get("to"),
                    "reason": str(item.get("reason", "")),
                }
            )
    return merged


def _validate_trajectory(trajectory: dict[str, Any], repo_root: Path) -> None:
    schema_path = repo_root / "config" / "schemas" / "vision_trajectory.schema.json"
    errors = validate_against_schema(trajectory, schema_path)
    for idx, it in enumerate(trajectory.get("iterations", []), start=1):
        if not isinstance(it, dict):
            errors.append(f"iterations[{idx}] must be object")
            continue
        for req in ("step", "parameters", "vision_critique", "verdict", "timestamp"):
            if req not in it:
                errors.append(f"iterations[{idx}] missing '{req}'")
        if not isinstance(it.get("step"), int) or it.get("step", 0) < 1:
            errors.append(f"iterations[{idx}].step must be int >= 1")
        if not isinstance(it.get("parameters"), dict):
            errors.append(f"iterations[{idx}].parameters must be object")
        if it.get("verdict") not in VALID_VERDICTS:
            errors.append(f"iterations[{idx}].verdict {it.get('verdict')!r} not in {sorted(VALID_VERDICTS)}")
    if errors:
        raise ValueError(f"Invalid VisionTrajectory {trajectory.get('trajectory_id')}: {'; '.join(errors)}")


def _extract_fallback_anti_patterns(trajectory: dict[str, Any]) -> list[dict[str, str]]:
    """Derive basic anti-pattern hints from rejected/needs_refinement steps when none provided explicitly."""
    derived: list[dict[str, str]] = []
    iterations = trajectory.get("iterations", [])
    final_deltas = iterations[-1].get("parameter_deltas", []) if iterations else []
    delta_fix = "; ".join(
        f"{d['param']}: {d.get('from')} -> {d.get('to')}"
        for d in final_deltas[:3]
        if isinstance(d, dict) and d.get("param")
    )
    for it in iterations[:-1]:
        if it.get("verdict") in {"rejected", "needs_refinement"} and str(it.get("vision_critique", "")).strip():
            derived.append(
                {
                    "anti_pattern": f"{trajectory['engine']}_step_{it['step']}_pitfall",
                    "symptom": str(it["vision_critique"]).strip(),
                    "fix": delta_fix or "Use approved golden_preset parameters.",
                }
            )
    return derived


def _save_trajectory_and_rebuild(repo_root: Path, trajectory: dict[str, Any]) -> Path:
    _validate_trajectory(trajectory, repo_root)
    mem_root = _memory_root(repo_root)
    traj_dir = mem_root / "trajectories"
    traj_dir.mkdir(parents=True, exist_ok=True)
    traj_path = traj_dir / f"{trajectory['trajectory_id']}.json"
    save_json(traj_path, trajectory)
    _rebuild_index_and_markdown(repo_root)
    return traj_path


def _rebuild_index_and_markdown(repo_root: Path) -> dict[str, Any]:
    mem_root = _memory_root(repo_root)
    traj_dir = mem_root / "trajectories"
    traj_dir.mkdir(parents=True, exist_ok=True)
    by_engine_dir = mem_root / "by_engine"
    by_engine_dir.mkdir(parents=True, exist_ok=True)

    all_trajs: list[dict[str, Any]] = []
    for p in sorted(traj_dir.glob("*.json")):
        all_trajs.append(load_json(p))
    all_trajs.sort(key=lambda t: t["trajectory_id"])

    approved = [t for t in all_trajs if t.get("status") == "approved"]
    index_payload = {
        "schema_version": "1.0.0",
        "updated_at": utc_now_iso(),
        "total_trajectories": len(all_trajs),
        "approved_trajectories": len(approved),
        "trajectories": [
            {
                "trajectory_id": t["trajectory_id"],
                "title": t["title"],
                "channel_id": t["channel_id"],
                "engine": t["engine"],
                "visual_type": t["visual_type"],
                "aspect_ratio": t["aspect_ratio"],
                "status": t["status"],
                "iterations_count": len(t.get("iterations", [])),
                "anti_patterns_count": len(t.get("anti_patterns", [])),
                "final_image_path": t.get("final_image_path", ""),
                "reference_origin": t.get("reference_origin", "vision_loop"),
                "tags": t.get("tags", []),
                "updated_at": t["updated_at"],
            }
            for t in all_trajs
        ],
    }
    save_json(mem_root / "INDEX.json", index_payload)

    # Master GOLDEN_PRESETS.md
    master_lines = [
        "# Visual Iteration & Golden Preset Ledger",
        "",
        f"Auto-maintained by `vision-trajectory-memory`. Total trajectories: **{len(all_trajs)}** | Approved golden presets: **{len(approved)}**.",
        "",
        "> Always query `python loops/vision_memory/trajectory_store.py recommend ...` before starting any visual generation or render loop so you begin from a proven trajectory instead of wasting quota from zero.",
        "",
    ]
    if not approved:
        master_lines.append("_No approved golden presets recorded yet._\n")
    for t in approved:
        master_lines.append(f"## {t['title']} (`{t['trajectory_id']}`)")
        master_lines.append(
            f"- **Channel:** `{t['channel_id']}` | **Engine:** `{t['engine']}` | **Type:** `{t['visual_type']}` | **Aspect:** `{t['aspect_ratio']}`"
        )
        master_lines.append(f"- **Origin:** `{t.get('reference_origin', 'vision_loop')}` | **Iterations:** {len(t['iterations'])}")
        if t.get("final_image_path"):
            master_lines.append(f"- **Final Verified Visual:** `{t['final_image_path']}`")
        master_lines.append(f"- **Goal:** {t['goal_summary']}")
        master_lines.append("- **How We Reached Final Quality (Iteration Deltas):**")
        for it in t.get("iterations", []):
            critique = str(it.get("vision_critique", "")).strip()
            master_lines.append(f"  - Step {it['step']} (`{it['verdict']}`): {critique or 'Initial baseline'}")
            for d in it.get("parameter_deltas", [])[:8]:
                reason = f" — _{d['reason']}_" if d.get("reason") else ""
                master_lines.append(f"    - `{d['param']}`: `{d.get('from')}` -> `{d.get('to')}`{reason}")
        if t.get("anti_patterns"):
            master_lines.append("- **NEVER DO (Anti-Patterns & Fixes):**")
            for ap in t["anti_patterns"]:
                master_lines.append(f"  - **`{ap.get('anti_pattern', 'pitfall')}`**: {ap.get('symptom', '')} **Fix:** {ap.get('fix', '')}")
        master_lines.append("- **Golden Preset Snapshot:**")
        master_lines.append("```json")
        master_lines.append(json.dumps(t["golden_preset"], indent=2, ensure_ascii=False))
        master_lines.append("```")
        master_lines.append("")
    (mem_root / "GOLDEN_PRESETS.md").write_text("\n".join(master_lines), encoding="utf-8")

    # Per-engine guides
    engines = sorted({t["engine"] for t in all_trajs})
    for eng in engines:
        eng_trajs = [t for t in all_trajs if t["engine"] == eng]
        eng_lines = [
            f"# Vision Trajectory Guide — `{eng}`",
            "",
            f"Recorded trajectories for `{eng}`: **{len(eng_trajs)}**.",
            "",
        ]
        for t in eng_trajs:
            eng_lines.append(f"## {t['title']} (`{t['trajectory_id']}`, status=`{t['status']}`)")
            eng_lines.append(f"- **Channel:** `{t['channel_id']}` | **Aspect:** `{t['aspect_ratio']}` | **Visual Type:** `{t['visual_type']}`")
            if t.get("final_image_path"):
                eng_lines.append(f"- **Final Image:** `{t['final_image_path']}`")
            if t.get("anti_patterns"):
                eng_lines.append("- **Pitfall Guards:**")
                for ap in t["anti_patterns"]:
                    eng_lines.append(f"  - `{ap.get('anti_pattern')}`: {ap.get('symptom')} -> Fix: {ap.get('fix')}")
            last_deltas = t["iterations"][-1].get("parameter_deltas", []) if t.get("iterations") else []
            if last_deltas:
                eng_lines.append("- **Key Winning Deltas:**")
                for d in last_deltas:
                    eng_lines.append(f"  - `{d['param']}`: `{d.get('from')}` -> `{d.get('to')}` ({d.get('reason', '')})")
            eng_lines.append("")
        (by_engine_dir / f"{eng}.md").write_text("\n".join(eng_lines), encoding="utf-8")

    return index_payload


def start_trajectory(
    repo_root: Path,
    trajectory_id: str,
    title: str,
    channel_id: str,
    engine: str,
    visual_type: str,
    aspect_ratio: str,
    goal_summary: str,
    tags: list[str],
    initial_parameters: dict[str, Any],
    vision_critique: str = "",
    image_path: str = "",
    source_artifact_path: str = "",
    verdict: str = "needs_refinement",
    quota_cost_units: float = 1,
    reference_origin: str = "vision_loop",
    anti_patterns: list[dict[str, Any]] | None = None,
    notes: str = "",
) -> dict[str, Any]:
    """Create a new VisionTrajectory with Step 1 recorded."""
    if verdict not in VALID_VERDICTS:
        raise ValueError(f"Invalid verdict {verdict!r}; expected one of {sorted(VALID_VERDICTS)}")
    now = utc_now_iso()
    is_approved = verdict == "approved"
    step1: dict[str, Any] = {
        "step": 1,
        "timestamp": now,
        "parameters": initial_parameters,
        "parameter_deltas": [],
        "vision_critique": vision_critique,
        "verdict": verdict,
        "image_path": _norm_rel(repo_root, image_path),
        "quota_cost_units": quota_cost_units,
    }
    trajectory: dict[str, Any] = {
        "trajectory_id": trajectory_id,
        "title": title,
        "channel_id": channel_id,
        "engine": engine,
        "visual_type": visual_type,
        "aspect_ratio": aspect_ratio,
        "goal_summary": goal_summary,
        "status": "approved" if is_approved else "in_progress",
        "reference_origin": reference_origin,
        "tags": [str(t).strip() for t in tags if str(t).strip()] or [engine, channel_id],
        "iterations": [step1],
        "golden_preset": initial_parameters if is_approved else {},
        "anti_patterns": list(anti_patterns or []),
        "final_image_path": _norm_rel(repo_root, image_path) if is_approved else "",
        "source_artifact_path": _norm_rel(repo_root, source_artifact_path),
        "quota_cost_total": float(quota_cost_units),
        "notes": notes,
        "created_at": now,
        "updated_at": now,
    }
    traj_path = _save_trajectory_and_rebuild(repo_root, trajectory)
    log_metric(
        repo_root,
        "vision_memory",
        "start",
        "ok",
        {"trajectory_id": trajectory_id, "engine": engine, "channel_id": channel_id, "status": trajectory["status"]},
    )
    return {"trajectory": trajectory, "trajectory_path": str(traj_path)}


def log_iteration(
    repo_root: Path,
    trajectory_id: str,
    parameters: dict[str, Any],
    vision_critique: str,
    verdict: str = "needs_refinement",
    parameter_deltas: list[dict[str, Any]] | None = None,
    image_path: str = "",
    quota_cost_units: float = 1,
    anti_patterns: list[dict[str, Any]] | None = None,
    notes: str = "",
) -> dict[str, Any]:
    """Append a vision-loop iteration, auto-diffing against the previous step and promoting on approval."""
    if verdict not in VALID_VERDICTS:
        raise ValueError(f"Invalid verdict {verdict!r}; expected one of {sorted(VALID_VERDICTS)}")
    traj_path = _memory_root(repo_root) / "trajectories" / f"{trajectory_id}.json"
    if not traj_path.is_file():
        raise FileNotFoundError(f"Trajectory not found: {traj_path}")
    trajectory = load_json(traj_path)

    prev_params = trajectory["iterations"][-1].get("parameters", {})
    auto_deltas = compute_parameter_diff(prev_params, parameters)
    merged_deltas = _merge_deltas(auto_deltas, parameter_deltas)

    now = utc_now_iso()
    step_num = len(trajectory["iterations"]) + 1
    norm_img = _norm_rel(repo_root, image_path)
    entry: dict[str, Any] = {
        "step": step_num,
        "timestamp": now,
        "parameters": parameters,
        "parameter_deltas": merged_deltas,
        "vision_critique": vision_critique,
        "verdict": verdict,
        "image_path": norm_img,
        "quota_cost_units": quota_cost_units,
    }
    trajectory["iterations"].append(entry)
    trajectory["quota_cost_total"] = round(float(trajectory.get("quota_cost_total", 0)) + float(quota_cost_units), 3)
    trajectory["updated_at"] = now
    if notes:
        trajectory["notes"] = notes

    if anti_patterns:
        existing_names = {ap.get("anti_pattern") for ap in trajectory.get("anti_patterns", [])}
        for ap in anti_patterns:
            if isinstance(ap, dict) and ap.get("anti_pattern") not in existing_names:
                trajectory.setdefault("anti_patterns", []).append(ap)
                existing_names.add(ap.get("anti_pattern"))

    if verdict == "approved":
        trajectory["status"] = "approved"
        trajectory["golden_preset"] = parameters
        if norm_img:
            trajectory["final_image_path"] = norm_img
        if not trajectory.get("anti_patterns"):
            trajectory["anti_patterns"] = _extract_fallback_anti_patterns(trajectory)

    saved_path = _save_trajectory_and_rebuild(repo_root, trajectory)
    log_metric(
        repo_root,
        "vision_memory",
        "log_iteration",
        "ok",
        {
            "trajectory_id": trajectory_id,
            "step": step_num,
            "verdict": verdict,
            "deltas_recorded": len(merged_deltas),
        },
    )
    return {"trajectory": trajectory, "trajectory_path": str(saved_path)}


def approve_trajectory(
    repo_root: Path,
    trajectory_id: str,
    final_image_path: str = "",
    golden_preset_override: dict[str, Any] | None = None,
    anti_patterns: list[dict[str, Any]] | None = None,
    notes: str = "",
) -> dict[str, Any]:
    """Mark a trajectory approved and promote its winning parameters to golden_preset."""
    traj_path = _memory_root(repo_root) / "trajectories" / f"{trajectory_id}.json"
    if not traj_path.is_file():
        raise FileNotFoundError(f"Trajectory not found: {traj_path}")
    trajectory = load_json(traj_path)
    now = utc_now_iso()
    last_step = trajectory["iterations"][-1]
    last_step["verdict"] = "approved"
    if final_image_path:
        norm_img = _norm_rel(repo_root, final_image_path)
        trajectory["final_image_path"] = norm_img
        if not last_step.get("image_path"):
            last_step["image_path"] = norm_img

    trajectory["status"] = "approved"
    trajectory["golden_preset"] = golden_preset_override or last_step["parameters"]
    if anti_patterns is not None:
        trajectory["anti_patterns"] = list(anti_patterns)
    elif not trajectory.get("anti_patterns"):
        trajectory["anti_patterns"] = _extract_fallback_anti_patterns(trajectory)
    if notes:
        trajectory["notes"] = notes
    trajectory["updated_at"] = now

    saved_path = _save_trajectory_and_rebuild(repo_root, trajectory)
    log_metric(
        repo_root,
        "vision_memory",
        "approve",
        "ok",
        {"trajectory_id": trajectory_id, "iterations": len(trajectory["iterations"])},
    )
    return {"trajectory": trajectory, "trajectory_path": str(saved_path)}


def import_reference_trajectory(
    repo_root: Path,
    trajectory_id: str,
    title: str,
    channel_id: str,
    engine: str,
    visual_type: str,
    aspect_ratio: str,
    goal_summary: str,
    final_image_path: str,
    baseline_parameters: dict[str, Any],
    baseline_flaw_critique: str,
    target_golden_parameters: dict[str, Any],
    parameter_deltas: list[dict[str, Any]] | None = None,
    anti_patterns: list[dict[str, Any]] | None = None,
    tags: list[str] | None = None,
    source_artifact_path: str = "",
    notes: str = "",
) -> dict[str, Any]:
    """Ingest a final reference image alongside the baseline->target parameter trajectory explaining how to reach it."""
    start_trajectory(
        repo_root=repo_root,
        trajectory_id=trajectory_id,
        title=title,
        channel_id=channel_id,
        engine=engine,
        visual_type=visual_type,
        aspect_ratio=aspect_ratio,
        goal_summary=goal_summary,
        tags=tags or [engine, channel_id, visual_type],
        initial_parameters=baseline_parameters,
        vision_critique=baseline_flaw_critique,
        source_artifact_path=source_artifact_path,
        verdict="needs_refinement",
        quota_cost_units=1,
        reference_origin="ceo_reference_image",
        notes=notes,
    )
    return log_iteration(
        repo_root=repo_root,
        trajectory_id=trajectory_id,
        parameters=target_golden_parameters,
        vision_critique=f"Matches CEO reference visual ({_norm_rel(repo_root, final_image_path)}): all key deltas applied cleanly.",
        verdict="approved",
        parameter_deltas=parameter_deltas,
        image_path=final_image_path,
        quota_cost_units=1,
        anti_patterns=anti_patterns,
        notes=notes,
    )


def recommend_starting_preset(
    repo_root: Path,
    channel_id: str = "",
    engine: str = "",
    visual_type: str = "",
    aspect_ratio: str = "",
    topic: str = "",
    tags: list[str] | None = None,
    limit: int = 3,
) -> dict[str, Any]:
    """Reuse approved settings only for the same channel, engine, and aspect ratio.

    Partial queries can discover references, but never supply a starting preset,
    reusable deltas, or pitfall instructions.
    """
    selectors = {"channel_id": channel_id, "engine": engine, "aspect_ratio": aspect_ratio}
    can_reuse = all(selectors.values())
    result: dict[str, Any] = {
        "matched_count": 0,
        "recommended_preset": {},
        "primary_trajectory_id": "",
        "primary_final_image": "",
        "known_pitfalls_and_fixes": [],
        "key_parameter_deltas": [],
        "reference_trajectories": [],
        "quota_savings_note": (
            "No compatible approved trajectory matched; keep the channel defaults."
            if can_reuse
            else "Inspiration only. Supply channel, engine, and aspect ratio to look up reusable settings."
        ),
    }
    index_path = _memory_root(repo_root) / "INDEX.json"
    if not index_path.is_file():
        return result

    index_data = load_json(index_path)
    query_tokens = {
        tok
        for tok in re.findall(r"[a-z0-9_]+", f"{topic} {' '.join(tags or [])}".lower())
        if len(tok) > 2
    }

    scored: list[tuple[int, int, str, dict[str, Any]]] = []
    for item in index_data.get("trajectories", []):
        if item.get("status") != "approved":
            continue
        tpath = _memory_root(repo_root) / "trajectories" / f"{item['trajectory_id']}.json"
        if not tpath.is_file():
            continue
        full = load_json(tpath)
        if full.get("status") != "approved":
            continue
        if can_reuse and any(full.get(key) != value for key, value in selectors.items()):
            continue
        score = 0
        if engine and full.get("engine") == engine:
            score += 10
        if aspect_ratio and full.get("aspect_ratio") == aspect_ratio:
            score += 5
        if channel_id and full.get("channel_id") == channel_id:
            score += 4
        if visual_type and full.get("visual_type") == visual_type:
            score += 6

        if query_tokens:
            blob = " ".join(
                [
                    full.get("title", ""),
                    full.get("goal_summary", ""),
                    full.get("visual_type", ""),
                    " ".join(full.get("tags", [])),
                ]
            ).lower()
            overlap = sum(1 for tok in query_tokens if tok in blob)
            score += overlap * 2

        if score <= 0:
            continue
        scored.append((score, len(full.get("iterations", [])), full["trajectory_id"], full))

    if not scored:
        return result

    scored.sort(key=lambda row: (row[0], row[1], row[2]), reverse=True)
    top = scored[: max(1, limit)]
    primary_score, _, _, primary = top[0]

    pitfalls: list[dict[str, Any]] = []
    seen_ap: set[str] = set()
    key_deltas: list[dict[str, Any]] = []
    refs: list[dict[str, Any]] = []
    prior_trials = 0

    for sc, it_count, tid, full in top:
        prior_trials += max(0, it_count - 1)
        refs.append(
            {
                "trajectory_id": tid,
                "title": full["title"],
                "channel_id": full["channel_id"],
                "engine": full["engine"],
                "aspect_ratio": full["aspect_ratio"],
                "iterations_taken": it_count,
                "final_image_path": full.get("final_image_path", ""),
                "score": sc,
            }
        )
        if not can_reuse:
            continue
        for ap in full.get("anti_patterns", []):
            ap_key = str(ap.get("anti_pattern", ""))
            if ap_key and ap_key not in seen_ap:
                seen_ap.add(ap_key)
                pitfalls.append(
                    {
                        "anti_pattern": ap_key,
                        "symptom": ap.get("symptom", ""),
                        "fix": ap.get("fix", ""),
                        "source_trajectory": tid,
                    }
                )
        for it in full.get("iterations", []):
            for d in it.get("parameter_deltas", []):
                if isinstance(d, dict) and d.get("param"):
                    key_deltas.append(
                        {
                            "param": d["param"],
                            "from": d.get("from"),
                            "to": d.get("to"),
                            "reason": d.get("reason", ""),
                            "source_trajectory": tid,
                        }
                    )

    if not can_reuse:
        return {**result, "matched_count": len(refs), "reference_trajectories": refs}

    return {
        "matched_count": len(top),
        "recommended_preset": primary.get("golden_preset", {}),
        "primary_trajectory_id": primary["trajectory_id"],
        "primary_final_image": primary.get("final_image_path", ""),
        "known_pitfalls_and_fixes": pitfalls,
        "key_parameter_deltas": key_deltas[:20],
        "reference_trajectories": refs,
        "quota_savings_note": (
            f"Start directly from golden_preset of '{primary['trajectory_id']}' (score={primary_score}; "
            f"skips {prior_trials} prior trial iterations and guards against {len(pitfalls)} known defects)."
        ),
    }


def audit_vision_memory(repo_root: Path) -> dict[str, Any]:
    """Summarize stored vision trajectories, iteration deltas, and anti-pattern coverage."""
    mem_root = _memory_root(repo_root)
    traj_dir = mem_root / "trajectories"
    all_trajs = [load_json(p) for p in sorted(traj_dir.glob("*.json"))] if traj_dir.is_dir() else []

    approved = [t for t in all_trajs if t.get("status") == "approved"]
    in_progress = [t for t in all_trajs if t.get("status") == "in_progress"]
    total_iters = sum(len(t.get("iterations", [])) for t in all_trajs)
    total_deltas = sum(len(it.get("parameter_deltas", [])) for t in all_trajs for it in t.get("iterations", []))
    total_ap = sum(len(t.get("anti_patterns", [])) for t in all_trajs)
    avg_iters = round(sum(len(t.get("iterations", [])) for t in approved) / len(approved), 2) if approved else 0.0

    summary = {
        "audited_at": utc_now_iso(),
        "total_trajectories": len(all_trajs),
        "approved_trajectories": len(approved),
        "in_progress_trajectories": len(in_progress),
        "total_iterations_logged": total_iters,
        "total_parameter_deltas_recorded": total_deltas,
        "total_anti_patterns": total_ap,
        "avg_iterations_to_approve": avg_iters,
        "engines_covered": sorted({t["engine"] for t in all_trajs}),
        "channels_covered": sorted({t["channel_id"] for t in all_trajs}),
    }
    log_metric(repo_root, "vision_memory", "audit", "ok", summary)
    return summary


def _parse_json_arg(raw: str) -> Any:
    """Parse either an inline JSON literal or @path/to/file.json (PowerShell-friendly)."""
    clean = (raw or "").strip()
    if not clean:
        return None
    if clean.startswith("@"):
        return load_json(Path(clean[1:]).resolve())
    return json.loads(clean)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Visual Iteration & Parameter Trajectory Memory CLI")
    parser.add_argument("--repo-root", type=Path, default=REPO_ROOT)
    sub = parser.add_subparsers(dest="command", required=True)

    p_start = sub.add_parser("start", help="Start a new vision trajectory with Step 1")
    p_start.add_argument("--id", required=True)
    p_start.add_argument("--title", required=True)
    p_start.add_argument("--channel", required=True)
    p_start.add_argument("--engine", required=True)
    p_start.add_argument("--visual-type", required=True)
    p_start.add_argument("--aspect-ratio", default="9:16", choices=["9:16", "16:9", "1:1", "4:5"])
    p_start.add_argument("--goal", required=True)
    p_start.add_argument("--tags", default="")
    p_start.add_argument("--params", required=True, help="JSON object string or @file.json")
    p_start.add_argument("--critique", default="")
    p_start.add_argument("--image", default="")
    p_start.add_argument("--source-artifact", default="")
    p_start.add_argument("--verdict", default="needs_refinement", choices=sorted(VALID_VERDICTS))

    p_log = sub.add_parser("log-step", help="Append a vision-loop iteration with auto-diff & optional approval")
    p_log.add_argument("--id", required=True)
    p_log.add_argument("--params", required=True, help="JSON object string or @file.json")
    p_log.add_argument("--critique", required=True)
    p_log.add_argument("--verdict", default="needs_refinement", choices=sorted(VALID_VERDICTS))
    p_log.add_argument("--deltas", default="", help="Optional JSON list of explicit delta objects or @file.json")
    p_log.add_argument("--image", default="")
    p_log.add_argument("--anti-patterns", default="", help="Optional JSON list of anti-pattern objects or @file.json")
    p_log.add_argument("--quota-cost", type=float, default=1.0)

    p_app = sub.add_parser("approve", help="Approve an existing trajectory and promote its golden preset")
    p_app.add_argument("--id", required=True)
    p_app.add_argument("--final-image", default="")
    p_app.add_argument("--anti-patterns", default="")
    p_app.add_argument("--notes", default="")

    p_ref = sub.add_parser("import-reference", help="Import a final reference image + baseline-to-target trajectory")
    p_ref.add_argument("--id", required=True)
    p_ref.add_argument("--title", required=True)
    p_ref.add_argument("--channel", required=True)
    p_ref.add_argument("--engine", required=True)
    p_ref.add_argument("--visual-type", required=True)
    p_ref.add_argument("--aspect-ratio", default="9:16", choices=["9:16", "16:9", "1:1", "4:5"])
    p_ref.add_argument("--goal", required=True)
    p_ref.add_argument("--final-image", required=True)
    p_ref.add_argument("--baseline-params", required=True)
    p_ref.add_argument("--baseline-critique", required=True)
    p_ref.add_argument("--target-params", required=True)
    p_ref.add_argument("--deltas", default="")
    p_ref.add_argument("--anti-patterns", default="")
    p_ref.add_argument("--tags", default="")

    p_rec = sub.add_parser("recommend", help="Find compatible approved settings, or browse references with partial selectors")
    p_rec.add_argument("--channel", default="")
    p_rec.add_argument("--engine", default="")
    p_rec.add_argument("--visual-type", default="")
    p_rec.add_argument("--aspect-ratio", default="")
    p_rec.add_argument("--topic", default="")
    p_rec.add_argument("--tags", default="")
    p_rec.add_argument("--limit", type=int, default=3)

    sub.add_parser("audit", help="Audit vision trajectory memory coverage")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    repo_root = args.repo_root.resolve()

    if args.command == "start":
        tags = [t.strip() for t in args.tags.split(",") if t.strip()]
        res = start_trajectory(
            repo_root=repo_root,
            trajectory_id=args.id,
            title=args.title,
            channel_id=args.channel,
            engine=args.engine,
            visual_type=args.visual_type,
            aspect_ratio=args.aspect_ratio,
            goal_summary=args.goal,
            tags=tags,
            initial_parameters=_parse_json_arg(args.params),
            vision_critique=args.critique,
            image_path=args.image,
            source_artifact_path=args.source_artifact,
            verdict=args.verdict,
        )
        print(json.dumps(res, indent=2, ensure_ascii=False))
        return 0

    if args.command == "log-step":
        res = log_iteration(
            repo_root=repo_root,
            trajectory_id=args.id,
            parameters=_parse_json_arg(args.params),
            vision_critique=args.critique,
            verdict=args.verdict,
            parameter_deltas=_parse_json_arg(args.deltas) if args.deltas else None,
            image_path=args.image,
            quota_cost_units=args.quota_cost,
            anti_patterns=_parse_json_arg(args.anti_patterns) if args.anti_patterns else None,
        )
        print(json.dumps(res, indent=2, ensure_ascii=False))
        return 0

    if args.command == "approve":
        res = approve_trajectory(
            repo_root=repo_root,
            trajectory_id=args.id,
            final_image_path=args.final_image,
            anti_patterns=_parse_json_arg(args.anti_patterns) if args.anti_patterns else None,
            notes=args.notes,
        )
        print(json.dumps(res, indent=2, ensure_ascii=False))
        return 0

    if args.command == "import-reference":
        tags = [t.strip() for t in args.tags.split(",") if t.strip()] if args.tags else None
        res = import_reference_trajectory(
            repo_root=repo_root,
            trajectory_id=args.id,
            title=args.title,
            channel_id=args.channel,
            engine=args.engine,
            visual_type=args.visual_type,
            aspect_ratio=args.aspect_ratio,
            goal_summary=args.goal,
            final_image_path=args.final_image,
            baseline_parameters=_parse_json_arg(args.baseline_params),
            baseline_flaw_critique=args.baseline_critique,
            target_golden_parameters=_parse_json_arg(args.target_params),
            parameter_deltas=_parse_json_arg(args.deltas) if args.deltas else None,
            anti_patterns=_parse_json_arg(args.anti_patterns) if args.anti_patterns else None,
            tags=tags,
        )
        print(json.dumps(res, indent=2, ensure_ascii=False))
        return 0

    if args.command == "recommend":
        tags = [t.strip() for t in args.tags.split(",") if t.strip()] if args.tags else None
        res = recommend_starting_preset(
            repo_root=repo_root,
            channel_id=args.channel,
            engine=args.engine,
            visual_type=args.visual_type,
            aspect_ratio=args.aspect_ratio,
            topic=args.topic,
            tags=tags,
            limit=args.limit,
        )
        print(json.dumps(res, indent=2, ensure_ascii=False))
        return 0

    if args.command == "audit":
        print(json.dumps(audit_vision_memory(repo_root), indent=2, ensure_ascii=False))
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
