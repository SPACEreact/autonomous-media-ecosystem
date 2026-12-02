"""Visual & uncapped 100 FPS performance QA for Kesarganj Paper + Watercolor Vertical Slice (?mode=paper)."""
from __future__ import annotations

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import math
import socket
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageStat
from playwright.sync_api import sync_playwright

ROAM_DIR = Path(__file__).resolve().parent
REPO_ROOT = ROAM_DIR.parents[2]
DEFAULT_BUILD_DIR = REPO_ROOT / "out" / "playable-town" / "roam"
DEFAULT_PAGES_DIR = REPO_ROOT / "out" / "gh-pages-dist"
DEFAULT_OUT_ROOT = REPO_ROOT / "out" / "paper_slice_qa"
LOOKDEV_SERVER = ROAM_DIR / "lookdev_server.py"

SLICE_POSES: list[dict] = [
    {
        "id": "01_hero_turnoff",
        "label": "01 Hero Turnoff",
        "pose": [52.0, 174.0, 7.78],
        "yaw": -1.7508,
        "tilt": 0.04,
        "fov": 61.9,
    },
    {
        "id": "02_cottage_garden_closeup",
        "label": "02 Cottage Garden Closeup",
        "pose": [53.8, 166.2, 6.80],
        "yaw": -2.65,
        "tilt": -0.10,
        "fov": 61.9,
    },
    {
        "id": "03_blue_courtyard",
        "label": "03 Blue Courtyard",
        "pose": [55.6, 155.8, 6.62],
        "yaw": 2.92,
        "tilt": 0.03,
        "fov": 61.9,
    },
    {
        "id": "04_lane_looking_back",
        "label": "04 Lane Looking Back",
        "pose": [53.5, 149.0, 7.20],
        "yaw": 1.42,
        "tilt": -0.02,
        "fov": 61.9,
    },
]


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


def make_grid_sheet(shots: list[tuple[str, Path]], out_path: Path, cols: int = 2, tile_w: int = 640, tile_h: int = 360) -> Path | None:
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


def crop_mean_diff(
    path_a: Path,
    path_b: Path,
    box_norm: tuple[float, float, float, float] = (0.28, 0.16, 0.72, 0.84),
) -> float:
    im_a = Image.open(path_a).convert("RGB")
    im_b = Image.open(path_b).convert("RGB")
    w, h = im_a.size
    box = (
        int(w * box_norm[0]),
        int(h * box_norm[1]),
        int(w * box_norm[2]),
        int(h * box_norm[3]),
    )
    diff = ImageChops.difference(im_a.crop(box), im_b.crop(box))
    stat = ImageStat.Stat(diff)
    return round(sum(stat.mean) / 3.0, 3)


def image_channel_min_stddev(path: Path) -> float:
    im = Image.open(path).convert("RGB").resize((320, 180), Image.Resampling.BILINEAR)
    stat = ImageStat.Stat(im)
    return round(min(stat.stddev), 3)


def resolve_face_closeup_pose(page) -> dict:
    info = page.evaluate(
        """() => {
            const rigApi = window.__kesarganjFaceRig;
            const state = rigApi && typeof rigApi.getState === 'function' ? rigApi.getState() : null;
            const lists = [
                state?.rigs,
                state?.faces,
                state?.actors,
                state?.targets,
                state?.entries,
                state?.villagers,
            ].filter(Array.isArray);
            const candidates = [];
            for (const arr of lists) {
                for (const item of arr) {
                    if (!item || typeof item !== 'object') continue;
                    const hp = item.headWorldPos || item.headPos || item.facePos || item.worldPos || item.pos || item.position || item.pose;
                    if (!Array.isArray(hp) || hp.length < 3) continue;
                    const hx = Number(hp[0]), hy = Number(hp[1]), hz = Number(hp[2]);
                    if (!Number.isFinite(hx) || !Number.isFinite(hy) || !Number.isFinite(hz)) continue;
                    if (hx < 45 || hx > 60 || hy < 156 || hy > 178) continue;
                    const dEntry = Math.hypot(hx - 52.0, hy - 174.0);
                    candidates.push({ item, hp: [hx, hy, hz], dEntry });
                }
            }
            if (candidates.length > 0) {
                // Prefer the stationary Turnoff cottage-lane villager near [51.3, 165.4] (unobstructed by cows)
                candidates.sort((a, b) => {
                    const da = Math.hypot(a.hp[0] - 51.3, a.hp[1] - 165.4);
                    const db = Math.hypot(b.hp[0] - 51.3, b.hp[1] - 165.4);
                    return da - db;
                });
                const best = candidates[0];
                const it = best.item;
                const hp = best.hp;
                let fwd = it.faceNormal || it.forward || it.lookDir || it.dir || null;
                if (!Array.isArray(fwd) || fwd.length < 2) {
                    const yaw = Number.isFinite(Number(it.yaw))
                        ? Number(it.yaw)
                        : (Number.isFinite(Number(it.facingYaw)) ? Number(it.facingYaw) : -0.5517);
                    fwd = [Math.cos(yaw), Math.sin(yaw), 0];
                }
                const flen = Math.hypot(fwd[0], fwd[1]) || 1;
                const fx = fwd[0] / flen;
                const fy = fwd[1] / flen;
                const cosA = Math.cos(0.14), sinA = Math.sin(0.14);
                const ox = fx * cosA - fy * sinA;
                const oy = fx * sinA + fy * cosA;
                const dist = 0.72;
                const camPose = [hp[0] + ox * dist, hp[1] + oy * dist, hp[2] + 0.02];
                const lookYaw = Math.atan2(hp[1] - camPose[1], hp[0] - camPose[0]);
                const lookTilt = Math.atan2(hp[2] - camPose[2], dist);
                return {
                    source: 'face_rig_state',
                    rigState: state,
                    targetHead: hp,
                    poseSpec: {
                        id: '03_face_closeup',
                        label: '03 Face Closeup',
                        pose: camPose.map(v => Number(v.toFixed(4))),
                        yaw: Number(lookYaw.toFixed(4)),
                        tilt: Number(lookTilt.toFixed(4)),
                        fov: 34.0,
                    },
                };
            }
            return {
                source: 'turnoff_fallback',
                rigState: state,
                targetHead: [51.3, 165.4, 6.52],
                poseSpec: {
                    id: '03_face_closeup',
                    label: '03 Face Closeup',
                    pose: [52.16, 165.07, 6.56],
                    yaw: 2.778,
                    tilt: -0.043,
                    fov: 32.0,
                },
            };
        }"""
    )
    return info


def verify_free_walk_south(
    page,
    tag_dir: Path,
    tod: float = 17.0,
    settle_frames: int = 8,
    filename: str = "04_walk_south.png",
) -> dict:
    page.evaluate(
        """(targetTod) => new Promise(resolve => {
            if (window.__kesarganjCycle) {
                window.__kesarganjCycle.setTime(targetTod, false);
                window.__kesarganjCycle.setFog(1.0);
                window.__kesarganjCycle.setCameraOverride(null);
            }
            let left = 6;
            const tick = () => (--left <= 0 ? resolve() : requestAnimationFrame(tick));
            requestAnimationFrame(tick);
        })""",
        tod,
    )
    start_status = page.evaluate("() => window.kesarganjStatus ? window.kesarganjStatus() : null")
    start_pose = list(start_status.get("pose", [52.0, 174.0, 6.17])) if start_status else [52.0, 174.0, 6.17]

    page.evaluate("() => { document.getElementById('view')?.focus?.(); window.focus(); }")

    t0 = time.monotonic()
    samples: list[dict] = []
    reached_south = False
    try:
        page.keyboard.down("ShiftLeft")
        page.keyboard.down("KeyW")
        # Step briefly left (east off the lane onto grass verge) then continue south
        page.keyboard.down("KeyA")
        page.wait_for_timeout(450)
        page.keyboard.up("KeyA")
        page.keyboard.down("KeyD")
        page.wait_for_timeout(150)
        page.keyboard.up("KeyD")

        deadline = t0 + 24.0
        while time.monotonic() < deadline:
            st = page.evaluate("() => window.kesarganjStatus ? window.kesarganjStatus() : null")
            if st and st.get("pose"):
                pose = st["pose"]
                samples.append({"t": round(time.monotonic() - t0, 2), "pose": pose, "manual": st.get("manual")})
                if pose[1] < 98.5:
                    reached_south = True
                    break
            page.wait_for_timeout(350)
    finally:
        for k in ("KeyA", "KeyD", "KeyW", "ShiftLeft"):
            try:
                page.keyboard.up(k)
            except Exception:
                pass

    page.evaluate(
        """(nFrames) => new Promise(resolve => {
            let left = nFrames;
            const tick = () => (--left <= 0 ? resolve() : requestAnimationFrame(tick));
            requestAnimationFrame(tick);
        })""",
        settle_frames,
    )

    end_status = page.evaluate("() => window.kesarganjStatus ? window.kesarganjStatus() : null")
    end_pose = list(end_status.get("pose", start_pose)) if end_status else list(start_pose)
    walk_shot = tag_dir / filename
    page.screenshot(path=str(walk_shot), timeout=120000)

    dist_moved = round(math.hypot(end_pose[0] - start_pose[0], end_pose[1] - start_pose[1]), 2)
    min_stddev = image_channel_min_stddev(walk_shot)
    verified = bool(
        end_pose[1] < 100.0
        and dist_moved > 15.0
        and min_stddev > 5.0
        and bool(end_status and end_status.get("manual"))
    )
    return {
        "verified": verified,
        "reached_south_threshold": reached_south,
        "start_pose": start_pose,
        "end_pose": end_pose,
        "distance_moved_m": dist_moved,
        "elapsed_s": round(time.monotonic() - t0, 2),
        "manual_mode": bool(end_status and end_status.get("manual")),
        "min_channel_stddev": min_stddev,
        "file": walk_shot.name,
        "sample_count": len(samples),
    }


def wait_for_paper_ready(page, enter_filming: bool = True, require_lookdev: bool = True) -> None:
    ready_expr = (
        "() => window.__lookdevReady === true && window.kesarganjStatus && window.kesarganjStatus().viewMode === '3D' && window.__kesarganjLook"
        if require_lookdev
        else "() => window.kesarganjStatus && window.kesarganjStatus().viewMode === '3D' && window.__kesarganjLook && window.__kesarganjCycle"
    )
    page.wait_for_function(ready_expr, timeout=60000)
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
    if enter_filming:
        is_filming = page.evaluate("() => document.body.classList.contains('filming')")
        if not is_filming:
            page.keyboard.press("KeyC")
    page.evaluate(
        """() => new Promise(resolve => {
            let left = 6;
            const tick = () => (--left <= 0 ? resolve() : requestAnimationFrame(tick));
            requestAnimationFrame(tick);
        })"""
    )


def apply_pose_and_settle(
    page,
    pose_spec: dict,
    tod: float,
    settle_frames: int = 15,
    fog: float = 1.0,
) -> None:
    payload = {
        "pose": pose_spec["pose"],
        "yaw": pose_spec["yaw"],
        "tilt": pose_spec["tilt"],
        "fov": pose_spec.get("fov", 61.9),
        "tod": tod,
        "fog": fog,
        "settleFrames": settle_frames,
    }
    page.evaluate(
        """(cfg) => new Promise(resolve => {
            if (window.__kesarganjCycle) {
                window.__kesarganjCycle.setTime(cfg.tod, false);
                window.__kesarganjCycle.setFog(cfg.fog);
                window.__kesarganjCycle.setCameraOverride({
                    pose: cfg.pose,
                    yaw: cfg.yaw,
                    tilt: cfg.tilt,
                    fov: cfg.fov,
                });
            }
            if (window.__kesarganjPerf && typeof window.__kesarganjPerf.reset === 'function') {
                window.__kesarganjPerf.reset();
            }
            let left = cfg.settleFrames;
            const tick = () => (--left <= 0 ? resolve() : requestAnimationFrame(tick));
            requestAnimationFrame(tick);
        })""",
        payload,
    )


def sample_uncapped_telemetry(page, frame_count: int = 60) -> dict:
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
                const mem = performance && performance.memory ? {
                    usedJSHeapSize: performance.memory.usedJSHeapSize,
                    totalJSHeapSize: performance.memory.totalJSHeapSize,
                } : null;

                resolve({
                    sampledFrames: deltas.length,
                    avgFrameMs: Number(avgMs.toFixed(3)),
                    p95FrameMs: Number(p95Ms.toFixed(3)),
                    minFrameMs: sorted.length ? Number(sorted[0].toFixed(3)) : 0,
                    maxFrameMs: sorted.length ? Number(sorted[sorted.length - 1].toFixed(3)) : 0,
                    avgFps: Number(avgFps.toFixed(2)),
                    rollingFps: perfData?.rollingFps ?? null,
                    perfAvgFrameMs: perfData?.avgFrameMs ?? null,
                    perfP95FrameMs: perfData?.p95FrameMs ?? null,
                    drawCalls: perfData?.drawCalls ?? null,
                    triangles: perfData?.triangles ?? null,
                    geometries: perfData?.geometries ?? null,
                    textures: perfData?.textures ?? null,
                    qualityPreset: perfData?.qualityPreset ?? null,
                    look: window.__kesarganjLook || null,
                    status: window.kesarganjStatus ? window.kesarganjStatus() : null,
                    cycle: window.__kesarganjCycle ? window.__kesarganjCycle.getState() : null,
                    webgl: glInfo,
                    memory: mem,
                });
            }
            requestAnimationFrame(step);
        })""",
        frame_count,
    )


def run_hero_suite(page, tag_dir: Path, frames: int, settle_frames: int) -> tuple[list[dict], list[tuple[str, Path]], dict]:
    pose_results: list[dict] = []
    sheet_items: list[tuple[str, Path]] = []

    hero_shots = [
        ("01_hero_morning", "01 Hero Morning (07:00)", SLICE_POSES[0], 7.0, False),
        ("01_hero_golden", "01 Hero Golden (17:00)", SLICE_POSES[0], 17.0, True),
        ("01_hero_night", "01 Hero Night (22:30)", SLICE_POSES[0], 22.5, False),
        ("02_cottage_garden_closeup", "02 Cottage Garden Closeup", SLICE_POSES[1], 17.0, True),
    ]

    for shot_id, label, base_pose, tod_val, sample_perf in hero_shots:
        apply_pose_and_settle(page, base_pose, tod=tod_val, settle_frames=settle_frames)
        telemetry = sample_uncapped_telemetry(page, frame_count=frames if sample_perf else min(16, frames))
        shot_path = tag_dir / f"{shot_id}.png"
        page.screenshot(path=str(shot_path), timeout=120000)
        sheet_items.append((label, shot_path))
        pose_results.append(
            {
                "id": shot_id,
                "label": label,
                "camera": {
                    "pose": base_pose["pose"],
                    "yaw": base_pose["yaw"],
                    "tilt": base_pose["tilt"],
                    "fov": base_pose["fov"],
                    "tod": tod_val,
                },
                "file": shot_path.name,
                "telemetry": telemetry,
            }
        )
        print(
            f"  [{shot_id}] tod={tod_val} uncappedFps={telemetry['avgFps']} "
            f"(perf={telemetry['rollingFps']}) frameMs={telemetry['avgFrameMs']} "
            f"draws={telemetry['drawCalls']} tris={telemetry['triangles']}",
            flush=True,
        )

    face_info = resolve_face_closeup_pose(page)
    face_pose = face_info["poseSpec"]
    apply_pose_and_settle(page, face_pose, tod=17.0, settle_frames=settle_frames)

    rig_present = page.evaluate(
        "() => Boolean(window.__kesarganjFaceRig && typeof window.__kesarganjFaceRig.forceExpression === 'function')"
    )
    if rig_present:
        page.evaluate(
            """() => new Promise(resolve => {
                window.__kesarganjFaceRig.forceExpression(0, 0);
                let left = 10;
                const tick = () => (--left <= 0 ? resolve() : requestAnimationFrame(tick));
                requestAnimationFrame(tick);
            })"""
        )
    face_open_path = tag_dir / "03_face_open.png"
    page.screenshot(path=str(face_open_path), timeout=120000)
    sheet_items.append(("03 Face Open (0, 0)", face_open_path))

    if rig_present:
        page.evaluate(
            """() => new Promise(resolve => {
                window.__kesarganjFaceRig.forceExpression(1, 1);
                let left = 10;
                const tick = () => (--left <= 0 ? resolve() : requestAnimationFrame(tick));
                requestAnimationFrame(tick);
            })"""
        )
    face_blink_path = tag_dir / "03_face_blink_talk.png"
    page.screenshot(path=str(face_blink_path), timeout=120000)
    sheet_items.append(("03 Face Blink+Talk (1, 1)", face_blink_path))

    if rig_present:
        page.evaluate(
            """() => {
                if (typeof window.__kesarganjFaceRig.clearOverride === 'function') {
                    window.__kesarganjFaceRig.clearOverride();
                }
            }"""
        )

    face_crop_diff = crop_mean_diff(face_open_path, face_blink_path)
    face_full_diff = image_mean_diff(face_open_path, face_blink_path)
    face_verified = bool(rig_present and face_crop_diff > 0.5)
    print(
        f"  [03_face_rig] present={rig_present} source={face_info['source']} "
        f"cropDiff={face_crop_diff} fullDiff={face_full_diff} verified={face_verified}",
        flush=True,
    )

    walk_result = verify_free_walk_south(page, tag_dir, tod=17.0, settle_frames=max(6, settle_frames // 2))
    print(
        f"  [04_walk_south] verified={walk_result['verified']} dist={walk_result['distance_moved_m']}m "
        f"endPose={walk_result['end_pose']} stddev={walk_result['min_channel_stddev']}",
        flush=True,
    )

    morning_vs_golden = image_mean_diff(tag_dir / "01_hero_morning.png", tag_dir / "01_hero_golden.png")
    golden_vs_night = image_mean_diff(tag_dir / "01_hero_golden.png", tag_dir / "01_hero_night.png")

    hero_meta = {
        "tod_diffs": {
            "morning_vs_golden": morning_vs_golden,
            "golden_vs_night": golden_vs_night,
            "distinct": bool(morning_vs_golden > 2.0 and golden_vs_night > 2.0),
        },
        "face_rig": {
            "rig_present": rig_present,
            "target_source": face_info["source"],
            "target_head": face_info["targetHead"],
            "camera": face_pose,
            "crop_mean_diff": face_crop_diff,
            "full_mean_diff": face_full_diff,
            "verified": face_verified,
            "open_file": face_open_path.name,
            "blink_talk_file": face_blink_path.name,
        },
        "free_walk": walk_result,
    }
    return pose_results, sheet_items, hero_meta


FINAL_TOWN_POSES: dict[str, dict] = {
    "courtyard_group": {
        "id": "02_courtyard_cast_group",
        "label": "02 Courtyard Cast Group",
        "pose": [54.8, 167.2, 6.84],
        "yaw": -2.66,
        "tilt": -0.10,
        "fov": 60.0,
    },
    "town_chowk": {
        "id": "06_town_chowk",
        "label": "06 Village Chowk",
        "pose": [61.0, 103.0, 4.41],
        "yaw": -0.58,
        "tilt": -0.03,
        "fov": 61.9,
    },
    "river_ghat": {
        "id": "07_river_ghat",
        "label": "07 Riverbank Ghat",
        "pose": [66.5, 59.8, 3.32],
        "yaw": -0.32,
        "tilt": -0.09,
        "fov": 61.9,
    },
}


def read_cast_visibility_metrics(page) -> dict:
    return page.evaluate(
        """() => {
            const rawVis = window.__kesarganjCastVisible;
            const vis = typeof rawVis === 'function'
                ? rawVis()
                : (typeof rawVis === 'number' ? { visibleCount: rawVis } : (rawVis && typeof rawVis === 'object' ? rawVis : null));
            const rigState = window.__kesarganjFaceRig && typeof window.__kesarganjFaceRig.getState === 'function'
                ? window.__kesarganjFaceRig.getState()
                : null;
            const castState = window.__kesarganjCast && typeof window.__kesarganjCast.getState === 'function'
                ? window.__kesarganjCast.getState()
                : null;
            const actors = Array.isArray(rigState?.actors) ? rigState.actors : [];
            const vibeIds = new Set();
            for (const a of actors) {
                const vid = a?.vibeId || a?.vibeName || a?.vibe;
                if (vid) vibeIds.add(String(vid));
            }
            if (Array.isArray(vis?.vibes)) {
                for (const v of vis.vibes) if (v) vibeIds.add(String(v));
            }
            const visibleCastCount = Number(
                vis?.visibleCount ?? vis?.visible ?? vis?.count ?? rigState?.visibleCount ?? actors.length ?? 0
            );
            return {
                visibleCastCount,
                attachedFaceCount: Number(rigState?.attachedCount ?? actors.length ?? 0),
                uniqueVibeCount: vibeIds.size,
                uniqueVibes: Array.from(vibeIds),
                castVisibleRaw: vis,
                castTotalHumans: castState?.humanCount ?? null,
                castTotalAnimals: castState?.animalCount ?? null,
            };
        }"""
    )


def resolve_final_vibe_portraits(page) -> list[dict]:
    return page.evaluate(
        """() => {
            const rigState = window.__kesarganjFaceRig && typeof window.__kesarganjFaceRig.getState === 'function'
                ? window.__kesarganjFaceRig.getState()
                : null;
            const actors = Array.isArray(rigState?.actors) ? rigState.actors : [];
            const primary = [];
            const fallbackPool = [];
            for (let i = 0; i < actors.length; i++) {
                const a = actors[i];
                const hp = a?.headWorldPos || a?.headPos || a?.worldPos || a?.pos;
                if (!Array.isArray(hp) || hp.length < 3) continue;
                const hx = Number(hp[0]), hy = Number(hp[1]), hz = Number(hp[2]);
                if (!Number.isFinite(hx) || !Number.isFinite(hy) || !Number.isFinite(hz)) continue;
                const vibeId = String(a.vibeId || a.vibeName || a.name || ('actor-' + i));
                const vibeName = String(a.vibeName || a.vibeId || a.name || ('Villager ' + i));
                const isGeneric = /^villager_/i.test(vibeId) || vibeName === 'Kesarganj Villager';
                const entry = {
                    idx: i,
                    actor: a,
                    hp: [hx, hy, hz],
                    vibeId,
                    vibeName,
                    isGeneric,
                    dLane: Math.hypot(hx - 51.9, hy - 163.0),
                };
                if (hx >= 44 && hx <= 56 && hy >= 150 && hy <= 174) {
                    primary.push(entry);
                } else if (hx >= 42 && hx <= 58 && hy >= 145 && hy <= 178) {
                    fallbackPool.push(entry);
                }
            }
            const sortFn = (a, b) => {
                if (a.isGeneric !== b.isGeneric) return a.isGeneric ? 1 : -1;
                return a.dLane - b.dLane;
            };
            primary.sort(sortFn);
            fallbackPool.sort(sortFn);
            const valid = [...primary, ...fallbackPool];

            const picked = [];
            const seenVibe = new Set();
            const isNearExisting = (cand) => picked.some(
                (p) => Math.hypot(p.hp[0] - cand.hp[0], p.hp[1] - cand.hp[1]) < 0.9
            );
            for (const cand of valid) {
                if (!seenVibe.has(cand.vibeId) && !isNearExisting(cand)) {
                    seenVibe.add(cand.vibeId);
                    picked.push(cand);
                    if (picked.length === 3) break;
                }
            }
            for (const cand of valid) {
                if (picked.length >= 3) break;
                if (!picked.includes(cand) && !isNearExisting(cand)) picked.push(cand);
            }

            const makeCamera = (entry, tag, baseDist, fov) => {
                const it = entry.actor;
                const hp = entry.hp;
                let fwd = it.faceNormal || it.forward || it.lookDir || it.dir || null;
                if (!Array.isArray(fwd) || fwd.length < 2) {
                    const yaw = Number.isFinite(Number(it.yaw)) ? Number(it.yaw) : -0.5517;
                    fwd = [Math.cos(yaw), Math.sin(yaw), 0];
                }
                const flen = Math.hypot(fwd[0], fwd[1]) || 1;
                const fx = fwd[0] / flen;
                const fy = fwd[1] / flen;
                const cosA = Math.cos(0.16), sinA = Math.sin(0.16);
                const ox = fx * cosA - fy * sinA;
                const oy = fx * sinA + fy * cosA;
                const inLanePair = hp[0] > 50.5 && hp[0] < 53.5 && hp[1] > 163.5 && hp[1] < 166.5;
                const dist = inLanePair ? Math.min(baseDist, 0.84) : baseDist;
                const camPose = [hp[0] + ox * dist, hp[1] + oy * dist, hp[2] + 0.01];
                const lookYaw = Math.atan2(hp[1] - camPose[1], hp[0] - camPose[0]);
                const lookTilt = Math.atan2(hp[2] - camPose[2], dist);
                return {
                    source: 'face_rig_state',
                    vibeId: entry.vibeId,
                    vibeName: entry.vibeName,
                    targetHead: hp,
                    poseSpec: {
                        id: tag,
                        label: entry.vibeName,
                        pose: camPose.map(v => Number(v.toFixed(4))),
                        yaw: Number(lookYaw.toFixed(4)),
                        tilt: Number(lookTilt.toFixed(4)),
                        fov,
                    },
                };
            };

            const fallbacks = [
                {
                    source: 'turnoff_fallback',
                    vibeId: 'raghav_kaka',
                    vibeName: 'Raghav Kaka',
                    targetHead: [52.43, 157.09, 6.44],
                    poseSpec: { id: '03_char_vibe_a', label: '03 Vibe A', pose: [53.15, 156.92, 6.46], yaw: 2.91, tilt: -0.025, fov: 36.0 },
                },
                {
                    source: 'turnoff_fallback',
                    vibeId: 'kabir_host',
                    vibeName: 'Kabir Host',
                    targetHead: [46.38, 165.55, 7.30],
                    poseSpec: { id: '04_char_vibe_b', label: '04 Vibe B', pose: [47.12, 165.94, 7.32], yaw: -2.647, tilt: -0.025, fov: 38.0 },
                },
                {
                    source: 'turnoff_fallback',
                    vibeId: 'savitri_courtyard',
                    vibeName: 'Savitri Courtyard',
                    targetHead: [52.60, 164.60, 6.55],
                    poseSpec: { id: '05_char_vibe_c', label: '05 Vibe C', pose: [51.96, 164.96, 6.57], yaw: -0.51, tilt: -0.025, fov: 38.0 },
                },
                {
                    source: 'turnoff_fallback',
                    vibeId: 'lane_villager',
                    vibeName: 'Lane Villager',
                    targetHead: [51.30, 165.40, 6.55],
                    poseSpec: { id: '05_char_vibe_c', label: '05 Vibe C', pose: [52.02, 164.96, 6.57], yaw: 2.59, tilt: -0.025, fov: 38.0 },
                },
            ];

            const result = [];
            const specs = [
                { tag: '03_char_vibe_a', dist: 0.78, fov: 36.0 },
                { tag: '04_char_vibe_b', dist: 0.84, fov: 38.0 },
                { tag: '05_char_vibe_c', dist: 0.92, fov: 38.0 },
            ];
            for (let slot = 0; slot < 3; slot++) {
                if (picked[slot]) {
                    result.push(makeCamera(picked[slot], specs[slot].tag, specs[slot].dist, specs[slot].fov));
                    continue;
                }
                const fb = fallbacks.find((f) => !result.some(
                    (r) => r.vibeId === f.vibeId || Math.hypot(r.targetHead[0] - f.targetHead[0], r.targetHead[1] - f.targetHead[1]) < 0.9
                )) || fallbacks[slot];
                result.push({
                    ...fb,
                    poseSpec: { ...fb.poseSpec, id: specs[slot].tag },
                });
            }
            return result;
        }"""
    )


def run_final_suite(page, tag_dir: Path, frames: int, settle_frames: int) -> tuple[list[dict], list[tuple[str, Path]], dict]:
    pose_results: list[dict] = []
    sheet_items: list[tuple[str, Path]] = []

    def capture_pose(shot_id: str, label: str, pose_spec: dict, tod_val: float, sample_perf: bool, add_to_sheet: bool = True) -> tuple[Path, dict]:
        apply_pose_and_settle(page, pose_spec, tod=tod_val, settle_frames=settle_frames)
        telemetry = sample_uncapped_telemetry(page, frame_count=frames if sample_perf else min(16, frames))
        shot_path = tag_dir / f"{shot_id}.png"
        page.screenshot(path=str(shot_path), timeout=120000)
        if add_to_sheet:
            sheet_items.append((label, shot_path))
        pose_results.append(
            {
                "id": shot_id,
                "label": label,
                "camera": {
                    "pose": pose_spec["pose"],
                    "yaw": pose_spec["yaw"],
                    "tilt": pose_spec["tilt"],
                    "fov": pose_spec["fov"],
                    "tod": tod_val,
                },
                "file": shot_path.name,
                "telemetry": telemetry,
            }
        )
        print(
            f"  [{shot_id}] tod={tod_val} uncappedFps={telemetry['avgFps']} "
            f"(perf={telemetry['rollingFps']}) frameMs={telemetry['avgFrameMs']} "
            f"draws={telemetry['drawCalls']} tris={telemetry['triangles']}",
            flush=True,
        )
        return shot_path, telemetry

    hero_golden_path, _ = capture_pose(
        "01_hero_golden_cast", "01 Hero Golden + Cast", SLICE_POSES[0], 17.0, True, add_to_sheet=True
    )
    turnoff_cast_metrics = read_cast_visibility_metrics(page)
    print(
        f"  [turnoff_cast] visible={turnoff_cast_metrics['visibleCastCount']} "
        f"attachedFaces={turnoff_cast_metrics['attachedFaceCount']} "
        f"uniqueVibes={turnoff_cast_metrics['uniqueVibeCount']} ({turnoff_cast_metrics['uniqueVibes']})",
        flush=True,
    )

    courtyard_path, _ = capture_pose(
        "02_courtyard_cast_group",
        "02 Courtyard Cast Group",
        FINAL_TOWN_POSES["courtyard_group"],
        17.0,
        False,
        add_to_sheet=True,
    )

    portraits = resolve_final_vibe_portraits(page)
    p_a, p_b, p_c = portraits[0], portraits[1], portraits[2]

    rig_present = page.evaluate(
        "() => Boolean(window.__kesarganjFaceRig && typeof window.__kesarganjFaceRig.forceExpression === 'function')"
    )
    try:
        apply_pose_and_settle(page, p_a["poseSpec"], tod=17.0, settle_frames=settle_frames)
        if rig_present:
            page.evaluate(
                """() => new Promise(resolve => {
                    window.__kesarganjFaceRig.forceExpression(0, 0);
                    let left = 10;
                    const tick = () => (--left <= 0 ? resolve() : requestAnimationFrame(tick));
                    requestAnimationFrame(tick);
                })"""
            )
        vibe_a_open_path = tag_dir / "03_char_vibe_a_open.png"
        page.screenshot(path=str(vibe_a_open_path), timeout=120000)

        if rig_present:
            page.evaluate(
                """() => new Promise(resolve => {
                    window.__kesarganjFaceRig.forceExpression(1, 1);
                    let left = 10;
                    const tick = () => (--left <= 0 ? resolve() : requestAnimationFrame(tick));
                    requestAnimationFrame(tick);
                })"""
            )
        vibe_a_blink_path = tag_dir / "03_char_vibe_a_blink_talk.png"
        page.screenshot(path=str(vibe_a_blink_path), timeout=120000)
        sheet_items.append((f"03 {p_a['vibeName']} (Blink+Talk)", vibe_a_blink_path))

        if rig_present:
            page.evaluate(
                """() => {
                    window.__kesarganjFaceRig.forceExpression(0, 0.22);
                }"""
            )
        apply_pose_and_settle(page, p_b["poseSpec"], tod=17.0, settle_frames=settle_frames)
        vibe_b_path = tag_dir / "04_char_vibe_b_portrait.png"
        page.screenshot(path=str(vibe_b_path), timeout=120000)
        sheet_items.append((f"04 {p_b['vibeName']}", vibe_b_path))

        apply_pose_and_settle(page, p_c["poseSpec"], tod=17.0, settle_frames=settle_frames)
        vibe_c_path = tag_dir / "05_char_vibe_c_portrait.png"
        page.screenshot(path=str(vibe_c_path), timeout=120000)
        sheet_items.append((f"05 {p_c['vibeName']}", vibe_c_path))
    finally:
        if rig_present:
            page.evaluate(
                """() => {
                    if (typeof window.__kesarganjFaceRig.clearOverride === 'function') {
                        window.__kesarganjFaceRig.clearOverride();
                    }
                }"""
            )

    face_crop_diff = crop_mean_diff(vibe_a_open_path, vibe_a_blink_path)
    face_full_diff = image_mean_diff(vibe_a_open_path, vibe_a_blink_path)
    diff_a_b = image_mean_diff(vibe_a_open_path, vibe_b_path)
    diff_b_c = image_mean_diff(vibe_b_path, vibe_c_path)
    face_verified = bool(rig_present and face_crop_diff > 0.5)
    print(
        f"  [03_05_portraits] rig={rig_present} cropDiff={face_crop_diff} "
        f"vibes=[{p_a['vibeName']}, {p_b['vibeName']}, {p_c['vibeName']}] "
        f"diffAB={diff_a_b} diffBC={diff_b_c}",
        flush=True,
    )

    chowk_path, _ = capture_pose(
        "06_town_chowk", "06 Village Chowk", FINAL_TOWN_POSES["town_chowk"], 17.0, True, add_to_sheet=True
    )
    chowk_cast = read_cast_visibility_metrics(page)

    ghat_path, _ = capture_pose(
        "07_river_ghat", "07 Riverbank Ghat", FINAL_TOWN_POSES["river_ghat"], 17.0, True, add_to_sheet=True
    )
    ghat_cast = read_cast_visibility_metrics(page)

    hero_night_path, _ = capture_pose(
        "08_hero_night", "08 Hero Night (22:30)", SLICE_POSES[0], 22.5, False, add_to_sheet=True
    )

    walk_result = verify_free_walk_south(
        page,
        tag_dir,
        tod=17.0,
        settle_frames=max(6, settle_frames // 2),
        filename="09_walk_south.png",
    )
    print(
        f"  [09_walk_south] verified={walk_result['verified']} dist={walk_result['distance_moved_m']}m "
        f"endPose={walk_result['end_pose']} stddev={walk_result['min_channel_stddev']}",
        flush=True,
    )

    golden_vs_night = image_mean_diff(hero_golden_path, hero_night_path)
    chowk_vs_ghat = image_mean_diff(chowk_path, ghat_path)
    town_views_moved = bool(
        chowk_vs_ghat > 2.0
        and image_channel_min_stddev(courtyard_path) > 5.0
        and image_channel_min_stddev(chowk_path) > 5.0
        and image_channel_min_stddev(ghat_path) > 5.0
    )

    visible_distance_verified = bool(turnoff_cast_metrics["visibleCastCount"] >= 12)
    unique_vibes_verified = bool(turnoff_cast_metrics["uniqueVibeCount"] >= 4)

    final_meta = {
        "cast_visibility": {
            "turnoff": turnoff_cast_metrics,
            "chowk_visible_count": chowk_cast["visibleCastCount"],
            "ghat_visible_count": ghat_cast["visibleCastCount"],
            "visible_distance_verified": visible_distance_verified,
            "unique_vibes_verified": unique_vibes_verified,
        },
        "tod_diffs": {
            "golden_vs_night": golden_vs_night,
            "distinct": bool(golden_vs_night > 2.0),
        },
        "face_rig": {
            "rig_present": rig_present,
            "crop_mean_diff": face_crop_diff,
            "full_mean_diff": face_full_diff,
            "verified": face_verified,
            "portraits": [
                {"file": vibe_a_open_path.name, "vibeId": p_a["vibeId"], "vibeName": p_a["vibeName"], "targetHead": p_a["targetHead"], "source": p_a["source"]},
                {"file": vibe_a_blink_path.name, "vibeId": p_a["vibeId"], "vibeName": p_a["vibeName"], "targetHead": p_a["targetHead"], "source": p_a["source"]},
                {"file": vibe_b_path.name, "vibeId": p_b["vibeId"], "vibeName": p_b["vibeName"], "targetHead": p_b["targetHead"], "source": p_b["source"]},
                {"file": vibe_c_path.name, "vibeId": p_c["vibeId"], "vibeName": p_c["vibeName"], "targetHead": p_c["targetHead"], "source": p_c["source"]},
            ],
            "portrait_diff_ab": diff_a_b,
            "portrait_diff_bc": diff_b_c,
        },
        "town_views": {
            "chowk_vs_ghat_diff": chowk_vs_ghat,
            "verified": town_views_moved,
        },
        "free_walk": walk_result,
    }
    return pose_results, sheet_items, final_meta


EVENING_REF_IMAGE = Path(
    r"C:\Users\lenovo\.gemini\antigravity\brain\ffb7d16f-0571-44e2-8fd4-bbbafcc74488\.user_uploaded\media_1796204216637_8fa9a328.jpg"
)

EVENING_MATCH_POSES: list[tuple[str, str, dict, float, float, bool]] = [
    (
        "00_evening_meadow_match",
        "00 Evening Meadow Match (17:45)",
        {"id": "00_evening_meadow_match", "label": "00 Evening Meadow Match", "pose": [81.1, 160.22, 7.07], "yaw": 3.20, "tilt": -0.025, "fov": 61.9},
        17.75,
        1.25,
        True,
    ),
    (
        "01_hero_evening_turnoff",
        "01 Hero Evening Turnoff (17:45)",
        SLICE_POSES[0],
        17.75,
        1.25,
        False,
    ),
    (
        "01_hero_golden_cast",
        "01 Hero Golden (17:00)",
        SLICE_POSES[0],
        17.0,
        1.0,
        False,
    ),
    (
        "01_hero_night",
        "01 Hero Night (22:30)",
        SLICE_POSES[0],
        22.5,
        1.0,
        False,
    ),
    (
        "02_courtyard_cast_group",
        "02 Courtyard Cast Group",
        FINAL_TOWN_POSES["courtyard_group"],
        17.0,
        1.0,
        False,
    ),
    (
        "06_town_chowk",
        "06 Village Chowk",
        FINAL_TOWN_POSES["town_chowk"],
        17.0,
        1.0,
        False,
    ),
    (
        "07_river_ghat",
        "07 Riverbank Ghat",
        FINAL_TOWN_POSES["river_ghat"],
        17.0,
        1.0,
        False,
    ),
]


def build_evening_compare_sheet(
    ref_path: Path,
    meadow_path: Path,
    turnoff_path: Path,
    out_path: Path,
) -> Path:
    panel_h = 720
    ref_w = 360
    right_w = 640
    right_h = 360
    canvas = Image.new("RGB", (ref_w + right_w, panel_h), (14, 18, 17))
    draw = ImageDraw.Draw(canvas)

    if ref_path.is_file():
        ref_im = Image.open(ref_path).convert("RGB")
        scale = min(ref_w / max(1, ref_im.width), (panel_h - 32) / max(1, ref_im.height))
        rw = max(1, int(ref_im.width * scale))
        rh = max(1, int(ref_im.height * scale))
        ref_resized = ref_im.resize((rw, rh), Image.Resampling.LANCZOS)
        canvas.paste(ref_resized, ((ref_w - rw) // 2, 32 + (panel_h - 32 - rh) // 2))
    draw.rectangle([8, 6, 250, 28], fill=(14, 20, 18))
    draw.text((14, 11), "TARGET REFERENCE", fill=(255, 224, 150))

    for row_idx, (lbl, img_path) in enumerate(
        [("00 Evening Meadow Match", meadow_path), ("01 Hero Evening Turnoff", turnoff_path)]
    ):
        y0 = row_idx * right_h
        im = Image.open(img_path).convert("RGB").resize((right_w, right_h), Image.Resampling.LANCZOS)
        canvas.paste(im, (ref_w, y0))
        box_w = min(right_w - 16, 18 + len(lbl) * 7)
        draw.rectangle([ref_w + 8, y0 + 8, ref_w + 8 + box_w, y0 + 30], fill=(14, 20, 18))
        draw.text((ref_w + 14, y0 + 13), lbl, fill=(245, 236, 212))

    canvas.save(out_path)
    return out_path


class _QuietStaticHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".mjs": "application/javascript",
        ".js": "application/javascript",
        ".json": "application/json",
    }

    def log_message(self, format: str, *args) -> None:
        return


def _probe_mobile_hud_once(
    browser,
    target_url: str,
    out_path: Path,
    settle_frames: int,
    label: str,
    console_errors: list[str],
    page_errors: list[str],
    failed_requests: list[str],
    bad_responses: list[str],
) -> dict:
    mobile_ctx = browser.new_context(
        viewport={"width": 390, "height": 844},
        has_touch=True,
        is_mobile=True,
    )
    try:
        m_page = mobile_ctx.new_page()
        m_page.on("pageerror", lambda err: page_errors.append(f"[{label}] {err}"))
        m_page.on("console", lambda msg: console_errors.append(f"[{label}] {msg.text}") if msg.type == "error" else None)
        m_page.on("requestfailed", lambda req: failed_requests.append(f"[{label}] {req.url} ({req.failure})"))

        def on_resp(resp):
            if resp.status >= 400 and not resp.url.endswith("/favicon.ico"):
                bad_responses.append(f"[{label}] {resp.status} {resp.url}")

        m_page.on("response", on_resp)
        m_page.goto(target_url, wait_until="domcontentloaded")
        wait_for_paper_ready(m_page, enter_filming=False, require_lookdev=(label != "mobile_pages"))

        meadow_spec = EVENING_MATCH_POSES[0][2]
        apply_pose_and_settle(m_page, meadow_spec, tod=17.75, settle_frames=settle_frames, fog=1.25)

        hud_info = m_page.evaluate(
            """() => {
                const todBar = document.getElementById('tod-bar');
                const todToggle = document.querySelector('.tod-toggle, #tod-toggle, #hud-mobile-toggle');
                const cycleBar = document.getElementById('cycle-bar');
                const h1 = document.querySelector('#header h1') || document.querySelector('h1');
                const header = document.getElementById('header');
                const compass = document.getElementById('compass');
                const toRect = (el) => {
                    if (!el) return null;
                    const r = el.getBoundingClientRect();
                    return {
                        left: Number(r.left.toFixed(1)),
                        top: Number(r.top.toFixed(1)),
                        right: Number(r.right.toFixed(1)),
                        bottom: Number(r.bottom.toFixed(1)),
                        width: Number(r.width.toFixed(1)),
                        height: Number(r.height.toFixed(1)),
                    };
                };
                const isVis = (el, r) => Boolean(
                    el && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden'
                    && r && r.width > 1 && r.height > 1
                );
                const overlap = (a, b) => {
                    if (!a || !b || a.width <= 0 || a.height <= 0 || b.width <= 0 || b.height <= 0) return false;
                    return !(a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1);
                };
                const rTod = toRect(todBar);
                const rToggle = toRect(todToggle);
                const rCycle = toRect(cycleBar);
                const rH1 = toRect(h1);
                const rHeader = toRect(header);
                const rCompass = toRect(compass);

                const candidates = [
                    { name: 'tod-bar', visible: isVis(todBar, rTod), rect: rTod },
                    { name: 'tod-toggle', visible: isVis(todToggle, rToggle), rect: rToggle },
                    { name: 'cycle-bar', visible: isVis(cycleBar, rCycle), rect: rCycle },
                ].filter((c) => c.visible);

                const activeCtrl = candidates[0] || null;
                const overlapsH1 = candidates.some((c) => overlap(c.rect, rH1));
                const overlapsHeader = candidates.some((c) => overlap(c.rect, rHeader));
                const overlapsCompass = candidates.some((c) => overlap(c.rect, rCompass));
                const overflowsViewport = candidates.some((c) => c.rect.left < 0 || c.rect.right > window.innerWidth + 1);

                return {
                    viewport: { width: window.innerWidth, height: window.innerHeight },
                    todBarFound: Boolean(todBar || todToggle || cycleBar),
                    todVisible: candidates.length > 0,
                    activeControls: candidates,
                    headerH1Found: Boolean(h1),
                    todBarRect: activeCtrl ? activeCtrl.rect : null,
                    headerH1Rect: rH1,
                    headerRect: rHeader,
                    compassRect: rCompass,
                    overlapsHeaderH1: overlapsH1,
                    overlapsHeader,
                    overlapsCompass,
                    overflowsViewport,
                    mobileHudClear: candidates.length > 0 && !overlapsH1 && !overflowsViewport,
                };
            }"""
        )

        m_page.screenshot(path=str(out_path), timeout=120000)
        hud_info["file"] = out_path.name
        hud_info["min_channel_stddev"] = image_channel_min_stddev(out_path)
        print(
            f"  [{label}] clear={hud_info['mobileHudClear']} overlapsH1={hud_info['overlapsHeaderH1']} "
            f"controls={[c['name'] for c in hud_info['activeControls']]} todRect={hud_info['todBarRect']} h1Rect={hud_info['headerH1Rect']}",
            flush=True,
        )
        return hud_info
    finally:
        mobile_ctx.close()


def run_evening_mobile_check(
    browser,
    base_url: str,
    tag_dir: Path,
    settle_frames: int,
    console_errors: list[str],
    page_errors: list[str],
    failed_requests: list[str],
    bad_responses: list[str],
) -> dict:
    live_info = _probe_mobile_hud_once(
        browser,
        f"{base_url.rstrip('/')}/?tod=17.75&cycleSpeed=0",
        tag_dir / "00_evening_mobile.png",
        settle_frames,
        "mobile",
        console_errors,
        page_errors,
        failed_requests,
        bad_responses,
    )

    pages_info: dict | None = None
    if (DEFAULT_PAGES_DIR / "index.html").is_file():
        pages_port = find_free_port("127.0.0.1")
        handler = partial(_QuietStaticHandler, directory=str(DEFAULT_PAGES_DIR))
        httpd = ThreadingHTTPServer(("127.0.0.1", pages_port), handler)
        t = threading.Thread(target=httpd.serve_forever, daemon=True)
        t.start()
        try:
            pages_url = f"http://127.0.0.1:{pages_port}/?tod=17.75&cycleSpeed=0"
            pages_info = _probe_mobile_hud_once(
                browser,
                pages_url,
                tag_dir / "00_evening_mobile_pages.png",
                settle_frames,
                "mobile_pages",
                console_errors,
                page_errors,
                failed_requests,
                bad_responses,
            )
        finally:
            httpd.shutdown()
            httpd.server_close()

    live_info["pages_mobile"] = pages_info
    live_info["mobilePagesHudClear"] = bool(pages_info["mobileHudClear"]) if pages_info is not None else False
    return live_info


def run_evening_match(
    page,
    browser,
    base_url: str,
    tag_dir: Path,
    frames: int,
    settle_frames: int,
    console_errors: list[str],
    page_errors: list[str],
    failed_requests: list[str],
    bad_responses: list[str],
) -> tuple[list[dict], list[tuple[str, Path]], dict]:
    pose_results: list[dict] = []
    sheet_items: list[tuple[str, Path]] = []
    captured_paths: dict[str, Path] = {}

    for shot_id, label, pose_spec, tod_val, fog_val, full_bench in EVENING_MATCH_POSES:
        apply_pose_and_settle(page, pose_spec, tod=tod_val, settle_frames=settle_frames, fog=fog_val)
        telemetry = sample_uncapped_telemetry(page, frame_count=frames if full_bench else min(20, frames))
        shot_path = tag_dir / f"{shot_id}.png"
        page.screenshot(path=str(shot_path), timeout=120000)
        captured_paths[shot_id] = shot_path
        sheet_items.append((label, shot_path))
        pose_results.append(
            {
                "id": shot_id,
                "label": label,
                "camera": {
                    "pose": pose_spec["pose"],
                    "yaw": pose_spec["yaw"],
                    "tilt": pose_spec["tilt"],
                    "fov": pose_spec["fov"],
                    "tod": tod_val,
                    "fog": fog_val,
                },
                "file": shot_path.name,
                "telemetry": telemetry,
            }
        )
        print(
            f"  [{shot_id}] tod={tod_val} fog={fog_val} uncappedFps={telemetry['avgFps']} "
            f"(perf={telemetry['rollingFps']}) frameMs={telemetry['avgFrameMs']} "
            f"draws={telemetry['drawCalls']} tris={telemetry['triangles']}",
            flush=True,
        )

    mobile_info = run_evening_mobile_check(
        browser,
        base_url,
        tag_dir,
        settle_frames=settle_frames,
        console_errors=console_errors,
        page_errors=page_errors,
        failed_requests=failed_requests,
        bad_responses=bad_responses,
    )

    compare_path = build_evening_compare_sheet(
        EVENING_REF_IMAGE,
        captured_paths["00_evening_meadow_match"],
        captured_paths["01_hero_evening_turnoff"],
        tag_dir / "evening_compare_ref.png",
    )

    meadow_vs_turnoff = image_mean_diff(
        captured_paths["00_evening_meadow_match"],
        captured_paths["01_hero_evening_turnoff"],
    )
    golden_vs_night = image_mean_diff(
        captured_paths["01_hero_golden_cast"],
        captured_paths["01_hero_night"],
    )
    chowk_vs_ghat = image_mean_diff(
        captured_paths["06_town_chowk"],
        captured_paths["07_river_ghat"],
    )
    meadow_stddev = image_channel_min_stddev(captured_paths["00_evening_meadow_match"])

    evening_meta = {
        "ref_image": str(EVENING_REF_IMAGE),
        "compare_sheet": str(compare_path),
        "meadow_min_stddev": meadow_stddev,
        "view_diffs": {
            "meadow_vs_turnoff": meadow_vs_turnoff,
            "golden_vs_night": golden_vs_night,
            "chowk_vs_ghat": chowk_vs_ghat,
            "all_distinct": bool(meadow_vs_turnoff > 2.0 and golden_vs_night > 2.0 and chowk_vs_ghat > 2.0),
        },
        "mobile": mobile_info,
    }
    return pose_results, sheet_items, evening_meta


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag", default="paper_v1", help="Output tag subdirectory under out/paper_slice_qa/")
    parser.add_argument("--url", default=None, help="Optional running lookdev server URL")
    parser.add_argument("--build", type=Path, default=DEFAULT_BUILD_DIR, help="Path to out/playable-town/roam/")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT_ROOT, help="Output root directory")
    parser.add_argument("--tod", type=float, default=17.0, help="Time-of-day hour (default: 17.0)")
    parser.add_argument("--frames", type=int, default=60, help="Settled frames for uncapped FPS benchmark")
    parser.add_argument("--settle", type=int, default=15, help="Warmup frames per camera pose before sampling")
    parser.add_argument("--hero-suite", action="store_true", help="Run Kesarganj Turnoff hero_v1 verification suite")
    parser.add_argument("--final-suite", action="store_true", help="Run Kesarganj Whole-Town + 110pct Character final verification suite")
    parser.add_argument("--evening-match", action="store_true", help="Run Evening Pen-and-Ink + Mobile HUD verification suite")
    parser.add_argument("--strict", action="store_true", help="Exit non-zero on console/page/network/camera errors")
    args = parser.parse_args()

    build_dir = args.build.resolve()
    tag_dir = (args.out / args.tag).resolve()
    tag_dir.mkdir(parents=True, exist_ok=True)

    server_proc: subprocess.Popen | None = None
    base_url = args.url
    try:
        if not base_url:
            server_proc, base_url = start_lookdev_server(build_dir)
            print(f"Started lookdev_server.py at {base_url}", flush=True)
        else:
            wait_for_server(base_url)
            print(f"Connected to existing server at {base_url}", flush=True)

        launch_args = [
            "--disable-frame-rate-limit",
            "--disable-gpu-vsync",
            "--enable-webgl",
            "--ignore-gpu-blocklist",
        ]

        console_errors: list[str] = []
        page_errors: list[str] = []
        failed_requests: list[str] = []
        bad_responses: list[str] = []
        pose_results: list[dict] = []
        sheet_items: list[tuple[str, Path]] = []
        hero_meta: dict | None = None
        final_meta: dict | None = None
        evening_meta: dict | None = None

        with sync_playwright() as p:
            browser = p.chromium.launch(
                channel="chrome",
                headless=True,
                args=launch_args,
            )
            try:
                ctx = browser.new_context(viewport={"width": 1280, "height": 720})
                page = ctx.new_page()

                page.on("pageerror", lambda err: page_errors.append(str(err)))
                page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
                page.on("requestfailed", lambda req: failed_requests.append(f"{req.url} ({req.failure})"))

                def on_response(resp):
                    if resp.status >= 400 and not resp.url.endswith("/favicon.ico"):
                        bad_responses.append(f"{resp.status} {resp.url}")

                page.on("response", on_response)

                target_url = f"{base_url.rstrip('/')}/?mode=paper&hud=0&tod={args.tod}&cycleSpeed=0"
                print(f"Opening {target_url} (uncapped GPU vsync off)...", flush=True)
                page.goto(target_url, wait_until="domcontentloaded")
                wait_for_paper_ready(page)

                if args.evening_match:
                    pose_results, sheet_items, evening_meta = run_evening_match(
                        page,
                        browser,
                        base_url,
                        tag_dir,
                        frames=args.frames,
                        settle_frames=args.settle,
                        console_errors=console_errors,
                        page_errors=page_errors,
                        failed_requests=failed_requests,
                        bad_responses=bad_responses,
                    )
                elif args.final_suite:
                    pose_results, sheet_items, final_meta = run_final_suite(
                        page, tag_dir, frames=args.frames, settle_frames=args.settle
                    )
                elif args.hero_suite:
                    pose_results, sheet_items, hero_meta = run_hero_suite(
                        page, tag_dir, frames=args.frames, settle_frames=args.settle
                    )
                else:
                    for pose_spec in SLICE_POSES:
                        apply_pose_and_settle(page, pose_spec, tod=args.tod, settle_frames=args.settle)
                        telemetry = sample_uncapped_telemetry(page, frame_count=args.frames)
                        shot_path = tag_dir / f"{pose_spec['id']}.png"
                        page.screenshot(path=str(shot_path), timeout=120000)
                        sheet_items.append((pose_spec["label"], shot_path))
                        pose_results.append(
                            {
                                "id": pose_spec["id"],
                                "label": pose_spec["label"],
                                "camera": {
                                    "pose": pose_spec["pose"],
                                    "yaw": pose_spec["yaw"],
                                    "tilt": pose_spec["tilt"],
                                    "fov": pose_spec["fov"],
                                    "tod": args.tod,
                                },
                                "file": shot_path.name,
                                "telemetry": telemetry,
                            }
                        )
                        print(
                            f"  [{pose_spec['id']}] uncappedFps={telemetry['avgFps']} (perf={telemetry['rollingFps']}) "
                            f"frameMs={telemetry['avgFrameMs']} p95Ms={telemetry['p95FrameMs']} "
                            f"draws={telemetry['drawCalls']} tris={telemetry['triangles']} "
                            f"mode={telemetry['look'].get('mode') if telemetry.get('look') else None}",
                            flush=True,
                        )

                ctx.close()
            finally:
                browser.close()

        is_special_suite = bool(args.hero_suite or args.final_suite or args.evening_match)
        camera_motion_diffs: list[dict] = []
        if not is_special_suite:
            for idx in range(1, len(pose_results)):
                prev_p = tag_dir / pose_results[idx - 1]["file"]
                curr_p = tag_dir / pose_results[idx]["file"]
                diff_val = image_mean_diff(prev_p, curr_p)
                camera_motion_diffs.append(
                    {
                        "from": pose_results[idx - 1]["id"],
                        "to": pose_results[idx]["id"],
                        "mean_pixel_diff": diff_val,
                        "moved": diff_val > 2.0,
                    }
                )

        if args.evening_match:
            make_grid_sheet(sheet_items, tag_dir / "evening_sheet.png", cols=4, tile_w=640, tile_h=360)
            slice_sheet = Path(evening_meta["compare_sheet"]) if evening_meta else None
        elif args.final_suite:
            slice_sheet = make_grid_sheet(sheet_items, tag_dir / "final_showcase_sheet.png", cols=4, tile_w=640, tile_h=360)
        elif args.hero_suite:
            slice_sheet = make_grid_sheet(sheet_items, tag_dir / "hero_tod_sheet.png", cols=3, tile_w=640, tile_h=360)
        else:
            slice_sheet = make_grid_sheet(sheet_items, tag_dir / "slice_sheet.png", cols=2)

        comparison_sheets: list[str] = []
        if not is_special_suite:
            for ref_tag in ("paper_v1", "paper_v2", "paper_v3", "paper_v4", "paper_v5"):
                ref_dir = (args.out / ref_tag).resolve()
                if args.tag == ref_tag or not ref_dir.is_dir():
                    continue
                pairs = [
                    (p["label"], ref_dir / f"{p['id']}.png", tag_dir / f"{p['id']}.png")
                    for p in SLICE_POSES
                    if (ref_dir / f"{p['id']}.png").is_file() and (tag_dir / f"{p['id']}.png").is_file()
                ]
                if not pairs:
                    continue
                comp_path = (args.out / "comparisons" / f"{ref_tag}_vs_{args.tag}.png").resolve()
                comp_path.parent.mkdir(parents=True, exist_ok=True)
                tile_w, tile_h, header_h = 640, 360, 32
                comp = Image.new("RGB", (tile_w * 2, header_h + tile_h * len(pairs)), (14, 18, 17))
                draw = ImageDraw.Draw(comp)
                for col, title in enumerate((ref_tag.upper(), args.tag.upper())):
                    x0 = col * tile_w
                    draw.rectangle([x0, 0, x0 + tile_w - 1, header_h - 1], fill=(20, 27, 24))
                    draw.text((x0 + 16, 9), title, fill=(255, 224, 150))
                for row, (label, lp, rp) in enumerate(pairs):
                    y0 = header_h + row * tile_h
                    comp.paste(Image.open(lp).convert("RGB").resize((tile_w, tile_h), Image.Resampling.LANCZOS), (0, y0))
                    comp.paste(Image.open(rp).convert("RGB").resize((tile_w, tile_h), Image.Resampling.LANCZOS), (tile_w, y0))
                    for col in (0, 1):
                        x0 = col * tile_w
                        box_w = min(tile_w - 16, 18 + len(label) * 7)
                        draw.rectangle([x0 + 8, y0 + 8, x0 + 8 + box_w, y0 + 30], fill=(14, 20, 18))
                        draw.text((x0 + 14, y0 + 13), label, fill=(245, 236, 212))
                comp.save(comp_path)
                comparison_sheets.append(str(comp_path))
        comparison_sheet = comparison_sheets[-1] if comparison_sheets else None

        tels = [r["telemetry"] for r in pose_results]
        perf_fps_vals = [t["rollingFps"] for t in tels if t.get("rollingFps") is not None]
        perf_ms_vals = [t["perfAvgFrameMs"] for t in tels if t.get("perfAvgFrameMs") is not None]
        draw_vals = [t["drawCalls"] for t in tels if t.get("drawCalls") is not None]
        tri_vals = [t["triangles"] for t in tels if t.get("triangles") is not None]
        geo_vals = [t["geometries"] for t in tels if t.get("geometries") is not None]
        tex_vals = [t["textures"] for t in tels if t.get("textures") is not None]

        summary = {
            "avgUncappedFps": round(sum(t["avgFps"] for t in tels) / max(1, len(tels)), 2),
            "avgFrameMs": round(sum(t["avgFrameMs"] for t in tels) / max(1, len(tels)), 3),
            "maxP95FrameMs": round(max((t["p95FrameMs"] for t in tels), default=0.0), 3),
            "avgRollingFps": round(sum(perf_fps_vals) / len(perf_fps_vals), 2) if perf_fps_vals else None,
            "avgPerfFrameMs": round(sum(perf_ms_vals) / len(perf_ms_vals), 2) if perf_ms_vals else None,
            "avgDrawCalls": round(sum(draw_vals) / len(draw_vals), 1) if draw_vals else None,
            "avgTriangles": round(sum(tri_vals) / len(tri_vals), 1) if tri_vals else None,
            "geometries": max(geo_vals) if geo_vals else None,
            "textures": max(tex_vals) if tex_vals else None,
            "camera_all_moved": all(d["moved"] for d in camera_motion_diffs) if not is_special_suite else True,
            "console_error_count": len(console_errors),
            "page_error_count": len(page_errors),
            "failed_request_count": len(failed_requests),
            "bad_response_count": len(bad_responses),
        }
        if hero_meta is not None:
            summary["tod_distinct"] = hero_meta["tod_diffs"]["distinct"]
            summary["face_rig_verified"] = hero_meta["face_rig"]["verified"]
            summary["face_crop_diff"] = hero_meta["face_rig"]["crop_mean_diff"]
            summary["free_walk_verified"] = hero_meta["free_walk"]["verified"]
            summary["free_walk_distance_m"] = hero_meta["free_walk"]["distance_moved_m"]
            summary["free_walk_end_y"] = hero_meta["free_walk"]["end_pose"][1]
        if final_meta is not None:
            summary["visibleCastCount"] = final_meta["cast_visibility"]["turnoff"]["visibleCastCount"]
            summary["visible_distance_verified"] = final_meta["cast_visibility"]["visible_distance_verified"]
            summary["uniqueVibeCount"] = final_meta["cast_visibility"]["turnoff"]["uniqueVibeCount"]
            summary["unique_vibes_verified"] = final_meta["cast_visibility"]["unique_vibes_verified"]
            summary["tod_distinct"] = final_meta["tod_diffs"]["distinct"]
            summary["face_rig_verified"] = final_meta["face_rig"]["verified"]
            summary["face_crop_diff"] = final_meta["face_rig"]["crop_mean_diff"]
            summary["town_views_verified"] = final_meta["town_views"]["verified"]
            summary["free_walk_verified"] = final_meta["free_walk"]["verified"]
            summary["free_walk_distance_m"] = final_meta["free_walk"]["distance_moved_m"]
            summary["free_walk_end_y"] = final_meta["free_walk"]["end_pose"][1]
        if evening_meta is not None:
            summary["evening_meadow_non_blank"] = evening_meta["meadow_min_stddev"] > 5.0
            summary["evening_views_distinct"] = evening_meta["view_diffs"]["all_distinct"]
            summary["mobile_hud_clear"] = evening_meta["mobile"]["mobileHudClear"]
            summary["mobile_overlaps_h1"] = evening_meta["mobile"]["overlapsHeaderH1"]
            summary["mobile_pages_hud_clear"] = evening_meta["mobile"]["mobilePagesHudClear"]

        report = {
            "tag": args.tag,
            "mode": "paper",
            "suite": "evening_match" if args.evening_match else ("final_suite" if args.final_suite else ("hero_suite" if args.hero_suite else "slice")),
            "tod": args.tod,
            "settled_frames_per_pose": args.frames,
            "slice_sheet": str(slice_sheet) if slice_sheet else None,
            "comparison_sheet": comparison_sheet,
            "comparison_sheets": comparison_sheets,
            "summary": summary,
            "camera_motion_diffs": camera_motion_diffs,
            "hero_suite": hero_meta,
            "final_suite": final_meta,
            "evening_match": evening_meta,
            "poses": pose_results,
            "errors": {
                "console_errors": console_errors,
                "page_errors": page_errors,
                "failed_requests": failed_requests,
                "bad_responses": bad_responses,
            },
        }
        telemetry_path = tag_dir / "telemetry.json"
        telemetry_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(f"\nSummary: {json.dumps(summary)}", flush=True)
        print(f"Wrote paper slice telemetry: {telemetry_path}", flush=True)

        strict_failed = bool(
            summary["console_error_count"]
            or summary["page_error_count"]
            or summary["failed_request_count"]
            or summary["bad_response_count"]
            or not summary["camera_all_moved"]
        )
        if args.hero_suite:
            strict_failed = strict_failed or not (
                summary.get("tod_distinct")
                and summary.get("face_rig_verified")
                and summary.get("free_walk_verified")
            )
        if args.final_suite:
            strict_failed = strict_failed or not (
                summary.get("visible_distance_verified")
                and summary.get("unique_vibes_verified")
                and summary.get("tod_distinct")
                and summary.get("face_rig_verified")
                and summary.get("town_views_verified")
                and summary.get("free_walk_verified")
            )
        if args.evening_match:
            strict_failed = strict_failed or not (
                summary.get("evening_meadow_non_blank")
                and summary.get("evening_views_distinct")
                and summary.get("mobile_hud_clear")
                and summary.get("mobile_pages_hud_clear")
            )
        if args.strict and strict_failed:
            print("STRICT FAILURE: errors, static camera, or suite gate failed.", flush=True)
            sys.exit(1)
    finally:
        stop_lookdev_server(server_proc)


if __name__ == "__main__":
    main()
