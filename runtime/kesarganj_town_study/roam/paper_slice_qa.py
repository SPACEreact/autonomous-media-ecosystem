"""Visual & uncapped 100 FPS performance QA for Kesarganj Paper + Watercolor Vertical Slice (?mode=paper)."""
from __future__ import annotations

import argparse
import json
import math
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageStat
from playwright.sync_api import sync_playwright

ROAM_DIR = Path(__file__).resolve().parent
REPO_ROOT = ROAM_DIR.parents[2]
DEFAULT_BUILD_DIR = REPO_ROOT / "out" / "playable-town" / "roam"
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


def wait_for_paper_ready(page) -> None:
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
        """() => new Promise(resolve => {
            let left = 6;
            const tick = () => (--left <= 0 ? resolve() : requestAnimationFrame(tick));
            requestAnimationFrame(tick);
        })"""
    )


def apply_pose_and_settle(page, pose_spec: dict, tod: float, settle_frames: int = 15) -> None:
    payload = {
        "pose": pose_spec["pose"],
        "yaw": pose_spec["yaw"],
        "tilt": pose_spec["tilt"],
        "fov": pose_spec.get("fov", 61.9),
        "tod": tod,
        "settleFrames": settle_frames,
    }
    page.evaluate(
        """(cfg) => new Promise(resolve => {
            if (window.__kesarganjCycle) {
                window.__kesarganjCycle.setTime(cfg.tod, false);
                window.__kesarganjCycle.setFog(1.0);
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


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag", default="paper_v1", help="Output tag subdirectory under out/paper_slice_qa/")
    parser.add_argument("--url", default=None, help="Optional running lookdev server URL")
    parser.add_argument("--build", type=Path, default=DEFAULT_BUILD_DIR, help="Path to out/playable-town/roam/")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT_ROOT, help="Output root directory")
    parser.add_argument("--tod", type=float, default=17.0, help="Time-of-day hour (default: 17.0)")
    parser.add_argument("--frames", type=int, default=60, help="Settled frames for uncapped FPS benchmark")
    parser.add_argument("--settle", type=int, default=15, help="Warmup frames per camera pose before sampling")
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

        camera_motion_diffs: list[dict] = []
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

        slice_sheet = make_grid_sheet(sheet_items, tag_dir / "slice_sheet.png", cols=2)

        comparison_sheets: list[str] = []
        for ref_tag in ("paper_v1", "paper_v2", "paper_v3", "paper_v4"):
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
            "camera_all_moved": all(d["moved"] for d in camera_motion_diffs),
            "console_error_count": len(console_errors),
            "page_error_count": len(page_errors),
            "failed_request_count": len(failed_requests),
            "bad_response_count": len(bad_responses),
        }

        report = {
            "tag": args.tag,
            "mode": "paper",
            "tod": args.tod,
            "settled_frames_per_pose": args.frames,
            "slice_sheet": str(slice_sheet) if slice_sheet else None,
            "comparison_sheet": comparison_sheet,
            "comparison_sheets": comparison_sheets,
            "summary": summary,
            "camera_motion_diffs": camera_motion_diffs,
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

        if args.strict and (
            summary["console_error_count"]
            or summary["page_error_count"]
            or summary["failed_request_count"]
            or summary["bad_response_count"]
            or not summary["camera_all_moved"]
        ):
            print("STRICT FAILURE: errors or static camera detected.", flush=True)
            sys.exit(1)
    finally:
        stop_lookdev_server(server_proc)


if __name__ == "__main__":
    main()
