"""Before/after visual and performance QA harness for Kesarganj Roam overhaul."""
from __future__ import annotations

import argparse
import json
import math
import os
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageStat
from playwright.sync_api import sync_playwright

ROAM_DIR = Path(__file__).resolve().parent
REPO_ROOT = ROAM_DIR.parents[2]
DEFAULT_BUILD_DIR = REPO_ROOT / "out" / "playable-town" / "roam"
DEFAULT_OUT_ROOT = REPO_ROOT / "out" / "overhaul_qa"
LOOKDEV_SERVER = ROAM_DIR / "lookdev_server.py"

# Locked Z-up camera poses (x, y, z, yaw, tilt, fov) for consistent baseline/iter comparisons.
HERO_POSES: list[dict] = [
    {
        "id": "01_turnoff_lane",
        "label": "01 Turnoff Lane",
        "pose": [52.0, 174.0, 7.78],
        "yaw": -math.pi / 2 - 0.18,
        "tilt": 0.04,
        "fov": 61.9,
    },
    {
        "id": "02_blue_house_courtyard",
        "label": "02 Blue House Courtyard",
        "pose": [55.6, 155.8, 6.62],
        "yaw": 2.92,
        "tilt": 0.03,
        "fov": 61.9,
    },
    {
        "id": "03_village_chowk",
        "label": "03 Village Chowk",
        "pose": [61.0, 103.0, 4.41],
        "yaw": -0.58,
        "tilt": -0.03,
        "fov": 61.9,
    },
    {
        "id": "04_riverbank_ghat",
        "label": "04 Riverbank Ghat",
        "pose": [67.0, 59.0, 3.17],
        "yaw": 0.25,
        "tilt": -0.04,
        "fov": 61.9,
    },
    {
        "id": "05_temple_ascent",
        "label": "05 Temple Ascent",
        "pose": [116.0, 66.0, 2.12],
        "yaw": 0.24,
        "tilt": 0.16,
        "fov": 61.9,
    },
    {
        "id": "06_village_panorama",
        "label": "06 Village Panorama",
        "pose": [48.0, 198.0, 11.86],
        "yaw": -math.pi / 2 + 0.12,
        "tilt": -0.05,
        "fov": 61.9,
    },
]

TIMES_OF_DAY: list[dict] = [
    {"id": "morning", "label": "Morning 07:00", "tod": 7.0, "fog": 1.10},
    {"id": "afternoon", "label": "Afternoon 14:30", "tod": 14.5, "fog": 1.00},
    {"id": "evening", "label": "Evening 17:45", "tod": 17.75, "fog": 1.20},
    {"id": "night", "label": "Night 21:30", "tod": 21.5, "fog": 1.15},
]

TOD_HERO_POSE_IDS = ("01_turnoff_lane", "04_riverbank_ghat")


def find_free_port(host: str = "127.0.0.1") -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind((host, 0))
        return int(sock.getsockname()[1])


def wait_for_server(base_url: str, proc: subprocess.Popen | None = None, timeout_s: float = 20.0) -> None:
    deadline = time.monotonic() + timeout_s
    probe_url = f"{base_url.rstrip('/')}/data/route.json"
    last_err: Exception | None = None
    while time.monotonic() < deadline:
        if proc is not None and proc.poll() is not None:
            raise RuntimeError(f"lookdev_server.py exited early with code {proc.returncode}")
        try:
            with urllib.request.urlopen(probe_url, timeout=2.0) as resp:
                if resp.status == 200:
                    return
        except Exception as exc:
            last_err = exc
        time.sleep(0.2)
    raise TimeoutError(f"Timed out waiting for lookdev_server at {probe_url}: {last_err}")


def start_lookdev_server(build_dir: Path, host: str = "127.0.0.1") -> tuple[subprocess.Popen, str]:
    port = find_free_port(host)
    cmd = [
        sys.executable,
        str(LOOKDEV_SERVER),
        "--host",
        host,
        "--port",
        str(port),
        "--build",
        str(build_dir),
    ]
    proc = subprocess.Popen(
        cmd,
        cwd=str(REPO_ROOT),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    base_url = f"http://{host}:{port}"
    try:
        wait_for_server(base_url, proc=proc)
    except Exception:
        stop_lookdev_server(proc)
        raise
    return proc, base_url


def stop_lookdev_server(proc: subprocess.Popen | None) -> None:
    if proc is None or proc.poll() is not None:
        return
    proc.terminate()
    try:
        proc.wait(timeout=5.0)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait(timeout=5.0)


def dir_size_bytes(path: Path) -> int:
    if not path.exists():
        return 0
    if path.is_file():
        return path.stat().st_size
    return sum(p.stat().st_size for p in path.rglob("*") if p.is_file())


def collect_asset_sizes(build_dir: Path, base_url: str) -> dict:
    files = {
        "mesh.bin": dir_size_bytes(build_dir / "mesh.bin"),
        "mesh.json": dir_size_bytes(build_dir / "mesh.json"),
        "route.json": dir_size_bytes(build_dir / "route.json"),
        "walk.json": dir_size_bytes(build_dir / "walk.json"),
        "packs/yoru-watercolor.bin": dir_size_bytes(build_dir / "packs" / "yoru-watercolor.bin"),
        "Kesarganj.html": dir_size_bytes(build_dir / "Kesarganj.html"),
        "audio_dir": dir_size_bytes(build_dir / "audio"),
        "models_dir": dir_size_bytes(build_dir / "models"),
    }
    try:
        with urllib.request.urlopen(f"{base_url.rstrip('/')}/live/bundle.mjs", timeout=10.0) as resp:
            files["live_bundle.mjs"] = len(resp.read())
    except Exception:
        files["live_bundle.mjs"] = 0

    total_runtime_bytes = (
        files["mesh.bin"]
        + files["mesh.json"]
        + files["route.json"]
        + files["walk.json"]
        + files["packs/yoru-watercolor.bin"]
        + files["audio_dir"]
        + files["models_dir"]
        + files["live_bundle.mjs"]
    )
    return {
        "build_dir": str(build_dir),
        "bytes": files,
        "total_runtime_bytes": total_runtime_bytes,
        "total_runtime_mb": round(total_runtime_bytes / (1024 * 1024), 3),
    }


def make_contact_sheet(
    shots: list[tuple[str, Path]],
    out_path: Path,
    cols: int,
    tile_w: int = 640,
    tile_h: int = 360,
) -> Path | None:
    if not shots:
        return None
    rows = math.ceil(len(shots) / cols)
    sheet = Image.new("RGB", (tile_w * cols, tile_h * rows), (14, 18, 17))
    draw = ImageDraw.Draw(sheet)
    for idx, (label, path) in enumerate(shots):
        im = Image.open(path).convert("RGB").resize((tile_w, tile_h), Image.Resampling.LANCZOS)
        x = (idx % cols) * tile_w
        y = (idx // cols) * tile_h
        sheet.paste(im, (x, y))
        box_w = min(tile_w - 16, 18 + len(label) * 7)
        draw.rectangle([x + 8, y + 8, x + 8 + box_w, y + 32], fill=(14, 20, 18))
        draw.text((x + 15, y + 14), label, fill=(255, 224, 150))
    sheet.save(out_path)
    return out_path


def image_mean_diff(path_a: Path, path_b: Path) -> float:
    im_a = Image.open(path_a).convert("RGB").resize((320, 180), Image.Resampling.BILINEAR)
    im_b = Image.open(path_b).convert("RGB").resize((320, 180), Image.Resampling.BILINEAR)
    diff = ImageChops.difference(im_a, im_b)
    stat = ImageStat.Stat(diff)
    return round(sum(stat.mean) / 3.0, 3)


def wait_for_scene_ready(page) -> None:
    page.wait_for_function(
        "() => window.__lookdevReady === true && window.kesarganjStatus && window.kesarganjStatus().viewMode === '3D' && window.__kesarganjLook",
        timeout=60000,
    )
    has_cast = page.evaluate(
        "() => Boolean(window.__kesarganjCast && typeof window.__kesarganjCast.getState === 'function')"
    )
    if has_cast:
        try:
            page.wait_for_function(
                "() => window.__kesarganjCast && window.__kesarganjCast.getState().ready === true",
                timeout=30000,
            )
        except Exception:
            pass
    is_filming = page.evaluate("() => document.body.classList.contains('filming')")
    if not is_filming:
        page.keyboard.press("KeyC")
    page.evaluate(
        "() => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(res))))"
    )


def apply_pose_and_tod(page, pose_spec: dict, tod: float, fog: float) -> None:
    payload = {
        "pose": pose_spec["pose"],
        "yaw": pose_spec["yaw"],
        "tilt": pose_spec["tilt"],
        "fov": pose_spec.get("fov", 61.9),
        "tod": tod,
        "fog": fog,
    }
    page.evaluate(
        """(cfg) => {
            if (window.__kesarganjCycle) {
                window.__kesarganjCycle.setTime(cfg.tod, false);
                window.__kesarganjCycle.setFog(cfg.fog);
                window.__kesarganjCycle.setCameraOverride({
                    pose: cfg.pose,
                    yaw: cfg.yaw,
                    tilt: cfg.tilt,
                    fov: cfg.fov,
                });
            } else if (window.__kesarganjQa && typeof window.__kesarganjQa.setCamera === 'function') {
                window.__kesarganjQa.setCamera(cfg.pose, cfg.yaw, cfg.tilt, cfg.fov);
            }
        }""",
        payload,
    )
    # Step 4 animation frames so shadows, cast LODs, and post-processing settle.
    page.evaluate(
        """() => new Promise(resolve => {
            let left = 4;
            const tick = () => {
                if (--left <= 0) resolve();
                else requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
        })"""
    )


def sample_runtime_telemetry(page, frame_count: int = 24) -> dict:
    return page.evaluate(
        """(nFrames) => new Promise(resolve => {
            const deltas = [];
            let prev = performance.now();
            let count = 0;
            function step(now) {
                if (count > 0) {
                    deltas.push(now - prev);
                }
                prev = now;
                count++;
                if (count <= nFrames) {
                    requestAnimationFrame(step);
                    return;
                }
                const sorted = [...deltas].sort((a, b) => a - b);
                const sum = deltas.reduce((acc, v) => acc + v, 0);
                const avgMs = deltas.length ? sum / deltas.length : 0;
                const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
                const p95Ms = sorted.length ? sorted[p95Idx] : 0;
                const avgFps = avgMs > 0 ? 1000 / avgMs : 0;

                const perfObj = window.__kesarganjPerf || null;
                const perfData = typeof perfObj === 'function'
                    ? perfObj()
                    : (perfObj && typeof perfObj.getState === 'function' ? perfObj.getState() : perfObj);
                const envObj = window.__kesarganjEnv || null;
                const envData = envObj ? {
                    quality: envObj.quality ?? null,
                    tod: envObj.tod ?? null,
                } : null;
                const mem = performance && performance.memory ? {
                    usedJSHeapSize: performance.memory.usedJSHeapSize,
                    totalJSHeapSize: performance.memory.totalJSHeapSize,
                    jsHeapSizeLimit: performance.memory.jsHeapSizeLimit,
                } : null;
                const status = window.kesarganjStatus ? window.kesarganjStatus() : null;
                const cycle = window.__kesarganjCycle ? window.__kesarganjCycle.getState() : null;
                const look = window.__kesarganjLook || null;
                const cast = window.__kesarganjCast && typeof window.__kesarganjCast.getState === 'function'
                    ? window.__kesarganjCast.getState()
                    : null;

                const glCanvas = document.querySelector('canvas#view');
                let glInfo = null;
                try {
                    const gl = glCanvas && (glCanvas.getContext('webgl2') || glCanvas.getContext('webgl'));
                    const dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
                    if (gl && dbg) {
                        glInfo = {
                            vendor: gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL),
                            renderer: gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL),
                        };
                    }
                } catch {}

                resolve({
                    sampledFrames: deltas.length,
                    avgFrameMs: Number(avgMs.toFixed(2)),
                    p95FrameMs: Number(p95Ms.toFixed(2)),
                    minFrameMs: sorted.length ? Number(sorted[0].toFixed(2)) : 0,
                    maxFrameMs: sorted.length ? Number(sorted[sorted.length - 1].toFixed(2)) : 0,
                    avgFps: Number(avgFps.toFixed(2)),
                    rollingFps: perfData?.rollingFps ?? null,
                    perfAvgFrameMs: perfData?.avgFrameMs ?? null,
                    perfP95FrameMs: perfData?.p95FrameMs ?? null,
                    drawCalls: perfData?.drawCalls ?? null,
                    triangles: perfData?.triangles ?? null,
                    geometries: perfData?.geometries ?? null,
                    textures: perfData?.textures ?? null,
                    qualityPreset: perfData?.qualityPreset ?? envData?.quality ?? null,
                    perfApi: perfData ? { ...perfData } : null,
                    envState: envData,
                    webgl: glInfo,
                    memory: mem,
                    status,
                    cycle,
                    look,
                    castSummary: cast ? {
                        ready: cast.ready,
                        humanCount: cast.humanCount,
                        loadedModelCount: cast.loadedModelCount,
                        mixerCount: cast.mixerCount,
                        speciesCounts: cast.speciesCounts,
                    } : null,
                });
            }
            requestAnimationFrame(step);
        })""",
        frame_count,
    )


def make_comparison_sheet(
    pairs: list[tuple[str, Path, Path]],
    out_path: Path,
    left_title: str,
    right_title: str,
    tile_w: int = 640,
    tile_h: int = 360,
) -> Path | None:
    valid = [(lbl, a, b) for lbl, a, b in pairs if a.is_file() and b.is_file()]
    if not valid:
        return None
    out_path.parent.mkdir(parents=True, exist_ok=True)
    header_h = 34
    canvas = Image.new("RGB", (tile_w * 2, header_h + tile_h * len(valid)), (14, 18, 17))
    draw = ImageDraw.Draw(canvas)
    for col, title in enumerate((left_title, right_title)):
        x0 = col * tile_w
        draw.rectangle([x0, 0, x0 + tile_w - 1, header_h - 1], fill=(20, 27, 24))
        draw.text((x0 + 16, 10), title, fill=(255, 224, 150))
    for row, (label, left_path, right_path) in enumerate(valid):
        y0 = header_h + row * tile_h
        im_l = Image.open(left_path).convert("RGB").resize((tile_w, tile_h), Image.Resampling.LANCZOS)
        im_r = Image.open(right_path).convert("RGB").resize((tile_w, tile_h), Image.Resampling.LANCZOS)
        canvas.paste(im_l, (0, y0))
        canvas.paste(im_r, (tile_w, y0))
        for col in (0, 1):
            x0 = col * tile_w
            box_w = min(tile_w - 16, 18 + len(label) * 7)
            draw.rectangle([x0 + 8, y0 + 8, x0 + 8 + box_w, y0 + 30], fill=(14, 20, 18))
            draw.text((x0 + 14, y0 + 13), label, fill=(245, 236, 212))
    canvas.save(out_path)
    return out_path


def run_qa_pass(
    browser,
    base_url: str,
    out_dir: Path,
    *,
    quality: str | None,
    pose_tod: float,
    frames: int,
    skip_tod: bool,
    poses: list[dict] | None = None,
) -> dict:
    out_dir.mkdir(parents=True, exist_ok=True)
    ctx = browser.new_context(viewport={"width": 1280, "height": 720})
    page = ctx.new_page()

    console_errors: list[str] = []
    page_errors: list[str] = []
    failed_requests: list[str] = []
    bad_responses: list[str] = []

    page.on("pageerror", lambda err: page_errors.append(str(err)))
    page.on(
        "console",
        lambda msg: console_errors.append(msg.text) if msg.type == "error" else None,
    )
    page.on(
        "requestfailed",
        lambda req: failed_requests.append(f"{req.url} ({req.failure})"),
    )

    def on_response(resp):
        if resp.status >= 400 and not resp.url.endswith("/favicon.ico"):
            bad_responses.append(f"{resp.status} {resp.url}")

    page.on("response", on_response)

    target_url = f"{base_url.rstrip('/')}/?hud=0&tod={pose_tod}&cycleSpeed=0"
    if quality:
        target_url += f"&quality={quality}"

    page.goto(target_url, wait_until="domcontentloaded")
    wait_for_scene_ready(page)

    active_poses = poses if poses is not None else HERO_POSES
    pose_results: list[dict] = []
    pose_sheet_items: list[tuple[str, Path]] = []

    for pose_spec in active_poses:
        apply_pose_and_tod(page, pose_spec, tod=pose_tod, fog=1.0)
        telemetry = sample_runtime_telemetry(page, frame_count=frames)
        shot_path = out_dir / f"{pose_spec['id']}.png"
        page.screenshot(path=str(shot_path), timeout=120000)
        pose_sheet_items.append((pose_spec["label"], shot_path))
        pose_results.append(
            {
                "id": pose_spec["id"],
                "label": pose_spec["label"],
                "camera": {
                    "pose": pose_spec["pose"],
                    "yaw": round(pose_spec["yaw"], 4),
                    "tilt": round(pose_spec["tilt"], 4),
                    "fov": pose_spec["fov"],
                    "tod": pose_tod,
                },
                "file": shot_path.name,
                "telemetry": telemetry,
            }
        )
        print(
            f"  [{pose_spec['id']}] fps={telemetry['avgFps']} (perf={telemetry.get('rollingFps')}) "
            f"frameMs={telemetry['avgFrameMs']} p95Ms={telemetry['p95FrameMs']} "
            f"draws={telemetry['drawCalls']} tris={telemetry['triangles']} preset={telemetry['qualityPreset']}",
            flush=True,
        )

    # Verify camera actually moved cleanly between consecutive poses.
    camera_motion_diffs: list[dict] = []
    for idx in range(1, len(pose_results)):
        prev_p = out_dir / pose_results[idx - 1]["file"]
        curr_p = out_dir / pose_results[idx]["file"]
        diff_val = image_mean_diff(prev_p, curr_p)
        camera_motion_diffs.append(
            {
                "from": pose_results[idx - 1]["id"],
                "to": pose_results[idx]["id"],
                "mean_pixel_diff": diff_val,
                "moved": diff_val > 2.0,
            }
        )

    tod_results: list[dict] = []
    tod_sheet_items: list[tuple[str, Path]] = []
    if not skip_tod:
        pose_map = {p["id"]: p for p in HERO_POSES}
        for hero_id in TOD_HERO_POSE_IDS:
            pose_spec = pose_map[hero_id]
            for tod_spec in TIMES_OF_DAY:
                apply_pose_and_tod(page, pose_spec, tod=tod_spec["tod"], fog=tod_spec["fog"])
                telemetry = sample_runtime_telemetry(page, frame_count=max(8, frames // 2))
                fname = f"tod_{hero_id}_{tod_spec['id']}.png"
                shot_path = out_dir / fname
                page.screenshot(path=str(shot_path), timeout=120000)
                tod_sheet_items.append((f"{pose_spec['label']} · {tod_spec['label']}", shot_path))
                tod_results.append(
                    {
                        "hero": hero_id,
                        "tod_id": tod_spec["id"],
                        "tod_hour": tod_spec["tod"],
                        "fog": tod_spec["fog"],
                        "file": fname,
                        "telemetry": telemetry,
                    }
                )
                print(
                    f"  [{fname}] fps={telemetry['avgFps']} frameMs={telemetry['avgFrameMs']} "
                    f"phase={telemetry['cycle'].get('phase') if telemetry.get('cycle') else None}",
                    flush=True,
                )

    ctx.close()

    poses_sheet = make_contact_sheet(pose_sheet_items, out_dir / "poses_sheet.png", cols=3)
    tod_sheet = make_contact_sheet(tod_sheet_items, out_dir / "tod_sheet.png", cols=4) if tod_sheet_items else None

    all_telemetry = [r["telemetry"] for r in pose_results]
    avg_fps = round(sum(t["avgFps"] for t in all_telemetry) / max(1, len(all_telemetry)), 2)
    avg_frame_ms = round(sum(t["avgFrameMs"] for t in all_telemetry) / max(1, len(all_telemetry)), 2)
    p95_frame_ms = round(max((t["p95FrameMs"] for t in all_telemetry), default=0.0), 2)

    perf_fps_vals = [t["rollingFps"] for t in all_telemetry if t.get("rollingFps") is not None]
    perf_ms_vals = [t["perfAvgFrameMs"] for t in all_telemetry if t.get("perfAvgFrameMs") is not None]
    perf_p95_vals = [t["perfP95FrameMs"] for t in all_telemetry if t.get("perfP95FrameMs") is not None]
    draw_vals = [t["drawCalls"] for t in all_telemetry if t["drawCalls"] is not None]
    tri_vals = [t["triangles"] for t in all_telemetry if t["triangles"] is not None]
    geo_vals = [t["geometries"] for t in all_telemetry if t["geometries"] is not None]
    tex_vals = [t["textures"] for t in all_telemetry if t["textures"] is not None]
    detected_presets = [t["qualityPreset"] for t in all_telemetry if t.get("qualityPreset")]

    return {
        "quality": quality or (detected_presets[0] if detected_presets else "default"),
        "requested_quality": quality or "auto",
        "pose_tod": pose_tod,
        "out_dir": str(out_dir),
        "summary": {
            "avgFps": avg_fps,
            "avgFrameMs": avg_frame_ms,
            "maxP95FrameMs": p95_frame_ms,
            "avgRollingFps": round(sum(perf_fps_vals) / len(perf_fps_vals), 2) if perf_fps_vals else None,
            "avgPerfFrameMs": round(sum(perf_ms_vals) / len(perf_ms_vals), 2) if perf_ms_vals else None,
            "maxPerfP95FrameMs": round(max(perf_p95_vals), 2) if perf_p95_vals else None,
            "avgDrawCalls": round(sum(draw_vals) / len(draw_vals), 1) if draw_vals else None,
            "avgTriangles": round(sum(tri_vals) / len(tri_vals), 1) if tri_vals else None,
            "geometries": max(geo_vals) if geo_vals else None,
            "textures": max(tex_vals) if tex_vals else None,
            "qualityPreset": detected_presets[0] if detected_presets else None,
            "camera_all_moved": all(d["moved"] for d in camera_motion_diffs),
            "console_error_count": len(console_errors),
            "page_error_count": len(page_errors),
            "failed_request_count": len(failed_requests),
            "bad_response_count": len(bad_responses),
        },
        "camera_motion_diffs": camera_motion_diffs,
        "poses": pose_results,
        "times_of_day": tod_results,
        "sheets": {
            "poses_sheet": str(poses_sheet) if poses_sheet else None,
            "tod_sheet": str(tod_sheet) if tod_sheet else None,
        },
        "errors": {
            "console_errors": console_errors,
            "page_errors": page_errors,
            "failed_requests": failed_requests,
            "bad_responses": bad_responses,
        },
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag", default="baseline", help="Output tag subdirectory under out/overhaul_qa/")
    parser.add_argument("--url", default=None, help="Optional running lookdev server URL (auto-starts if omitted)")
    parser.add_argument("--build", type=Path, default=DEFAULT_BUILD_DIR, help="Path to out/playable-town/roam/")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT_ROOT, help="Output root directory")
    parser.add_argument(
        "--presets",
        nargs="?",
        const="low,medium,high,cinematic",
        default=None,
        help="Run preset sweep in addition to main tag pass (default: low,medium,high,cinematic)",
    )
    parser.add_argument("--pose-tod", type=float, default=None, help="Time-of-day hour for the 6 hero poses (default: 14.5 for baseline, 17.0 otherwise)")
    parser.add_argument("--frames", type=int, default=12, help="Frames to sample per telemetry window")
    parser.add_argument("--all-preset-poses", action="store_true", help="Capture all 6 poses for every preset instead of hero poses")
    parser.add_argument("--skip-tod", action="store_true", help="Skip 4-time-of-day hero sweeps")
    parser.add_argument("--swiftshader", action="store_true", help="Force software SwiftShader instead of hardware ANGLE GPU")
    parser.add_argument("--strict", action="store_true", help="Exit non-zero on console/page/network/camera errors")
    args = parser.parse_args()

    build_dir = args.build.resolve()
    tag_dir = (args.out / args.tag).resolve()
    tag_dir.mkdir(parents=True, exist_ok=True)
    pose_tod = args.pose_tod if args.pose_tod is not None else (14.5 if args.tag == "baseline" else 17.0)

    server_proc: subprocess.Popen | None = None
    base_url = args.url
    try:
        if not base_url:
            server_proc, base_url = start_lookdev_server(build_dir)
            print(f"Started lookdev_server.py at {base_url}", flush=True)
        else:
            wait_for_server(base_url)
            print(f"Connected to existing server at {base_url}", flush=True)

        assets = collect_asset_sizes(build_dir, base_url)
        print(f"Asset footprint: {assets['total_runtime_mb']} MB ({assets['total_runtime_bytes']} bytes)", flush=True)

        preset_list = [p.strip() for p in args.presets.split(",") if p.strip()] if args.presets else []
        preset_poses = HERO_POSES if args.all_preset_poses else [p for p in HERO_POSES if p["id"] in TOD_HERO_POSE_IDS]

        launch_args = ["--enable-webgl", "--ignore-gpu-blocklist"]
        if args.swiftshader:
            launch_args.extend(["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])

        runs: dict[str, dict] = {}
        with sync_playwright() as p:
            browser = p.chromium.launch(
                channel="chrome",
                headless=True,
                args=launch_args,
            )
            try:
                print(f"\n=== QA RUN tag={args.tag} quality=auto pose_tod={pose_tod} ===", flush=True)
                runs["default"] = run_qa_pass(
                    browser,
                    base_url,
                    tag_dir,
                    quality=None,
                    pose_tod=pose_tod,
                    frames=args.frames,
                    skip_tod=args.skip_tod,
                    poses=HERO_POSES,
                )
                for preset in preset_list:
                    run_out = tag_dir / f"preset_{preset}"
                    print(f"\n=== QA PRESET tag={args.tag} quality={preset} pose_tod={pose_tod} ===", flush=True)
                    runs[preset] = run_qa_pass(
                        browser,
                        base_url,
                        run_out,
                        quality=preset,
                        pose_tod=pose_tod,
                        frames=max(8, args.frames - 2),
                        skip_tod=True,
                        poses=preset_poses,
                    )
            finally:
                browser.close()

        # Generate presets comparison sheet if presets were run
        preset_sheet_path = None
        if preset_list:
            preset_items = []
            for preset in preset_list:
                p_img = tag_dir / f"preset_{preset}" / "01_turnoff_lane.png"
                if p_img.is_file():
                    preset_items.append((f"Preset: {preset.upper()}", p_img))
            if preset_items:
                preset_sheet_path = make_contact_sheet(preset_items, tag_dir / "presets_sheet.png", cols=2)

        # Generate side-by-side comparison sheets against baseline (and iter1 when available)
        comparisons: dict[str, str] = {}
        comp_dir = (args.out / "comparisons").resolve()
        baseline_dir = (args.out / "baseline").resolve()
        if args.tag != "baseline" and baseline_dir.is_dir():
            pose_pairs = [
                (p["label"], baseline_dir / f"{p['id']}.png", tag_dir / f"{p['id']}.png")
                for p in HERO_POSES
            ]
            pose_comp = make_comparison_sheet(
                pose_pairs,
                comp_dir / f"baseline_vs_{args.tag}.png",
                f"BASELINE (TOD 14.5)",
                f"{args.tag.upper()} (TOD {pose_tod})",
            )
            if pose_comp:
                comparisons["poses"] = str(pose_comp)
            tod_pairs = [
                (f"01 Turnoff · {t['label']}", baseline_dir / f"tod_01_turnoff_lane_{t['id']}.png", tag_dir / f"tod_01_turnoff_lane_{t['id']}.png")
                for t in TIMES_OF_DAY
            ]
            tod_comp = make_comparison_sheet(
                tod_pairs,
                comp_dir / f"baseline_vs_{args.tag}_tod.png",
                "BASELINE (TOD Sweep)",
                f"{args.tag.upper()} (TOD Sweep)",
            )
            if tod_comp:
                comparisons["tod"] = str(tod_comp)
        iter1_dir = (args.out / "iter1").resolve()
        if args.tag not in ("baseline", "iter1") and iter1_dir.is_dir():
            iter1_pairs = [
                (p["label"], iter1_dir / f"{p['id']}.png", tag_dir / f"{p['id']}.png")
                for p in HERO_POSES
            ]
            iter1_comp = make_comparison_sheet(
                iter1_pairs,
                comp_dir / f"iter1_vs_{args.tag}.png",
                "ITER1 (TOD 17.0)",
                f"{args.tag.upper()} (TOD {pose_tod})",
            )
            if iter1_comp:
                comparisons["iter1_vs_current"] = str(iter1_comp)

        report = {
            "tag": args.tag,
            "pose_tod": pose_tod,
            "base_url": base_url,
            "assets": assets,
            "locked_poses": HERO_POSES,
            "times_of_day_config": TIMES_OF_DAY,
            "presets_sheet": str(preset_sheet_path) if preset_sheet_path else None,
            "comparisons": comparisons,
            "runs": runs,
        }
        telemetry_path = tag_dir / "telemetry.json"
        telemetry_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(f"\nWrote telemetry report: {telemetry_path}", flush=True)
        for cname, cpath in comparisons.items():
            print(f"Wrote comparison ({cname}): {cpath}", flush=True)

        if args.strict:
            for name, r in runs.items():
                s = r["summary"]
                if (
                    s["console_error_count"]
                    or s["page_error_count"]
                    or s["failed_request_count"]
                    or s["bad_response_count"]
                    or not s["camera_all_moved"]
                ):
                    print(f"STRICT FAILURE in run '{name}': {json.dumps(s)}", flush=True)
                    sys.exit(1)
    finally:
        stop_lookdev_server(server_proc)


if __name__ == "__main__":
    main()
