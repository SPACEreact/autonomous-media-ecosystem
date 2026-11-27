"""Phase 4 Pilot Builder: Produces 4 mastered pilot MP4s (zero Blender; Three.js for 3D/2.5D)."""

from __future__ import annotations

import argparse
import functools
import http.server
import json
import math
import shutil
import socketserver
import subprocess
import sys
import threading
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from loops.common.config_loader import load_channel_manifest, load_json, save_json
from loops.common.metrics_logger import log_metric
from loops.production_pipeline.engines.finance_python_engine import (
    AMBER,
    CARD_BG,
    EMERALD,
    GRID_COLOR,
    NAVY_BG,
    TEXT_MUTED,
    TEXT_PRIMARY,
    render_finance_frame,
)
from loops.production_pipeline.pilot_media_utils import (
    compute_audio_envelope,
    extract_contact_sheet,
    generate_audio_bundle,
    generate_image_cached,
    master_video_with_audio_and_captions,
    probe_duration,
    probe_media,
    remove_white_bg_floodfill,
    run_cmd,
    run_qa_for_pilot,
)
from loops.research_loop.run_research import run_research

CHROME_EXE = r"C:\Program Files\Google\Chrome\Application\chrome.exe"


def _load_font(size: int, bold: bool = False) -> ImageFont.ImageFont:
    candidates = (
        ["C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arialbd.ttf"]
        if bold
        else ["C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf"]
    )
    for c in candidates:
        if Path(c).is_file():
            return ImageFont.truetype(c, size=size)
    return ImageFont.load_default()


def _paste_rgba_centered(canvas: Image.Image, sprite: Image.Image, cx: int, bottom_y: int, scale: float = 1.0) -> None:
    sw = max(1, int(sprite.width * scale))
    sh = max(1, int(sprite.height * scale))
    resized = sprite.resize((sw, sh), Image.Resampling.LANCZOS)
    canvas.paste(resized, (cx - sw // 2, bottom_y - sh), resized)


def build_pilot_01_tech(repo_root: Path, brief_path: Path, pilots_dir: Path) -> dict[str, Any]:
    """Channel 01: Rhea mid-20s 2D Sprite Anchor + Hybrid Real/AI/Code B-Roll (9:16 1080x1920)."""
    cid = "01_tech_lifestyle_news"
    cdir, manifest = load_channel_manifest(repo_root, cid)
    brief = load_json(brief_path)
    work_dir = cdir / "productions" / f"PILOT_{brief['brief_id']}"
    renders_dir = work_dir / "renders"
    renders_dir.mkdir(parents=True, exist_ok=True)

    vo_text = (
        "Three hidden phone settings quietly drain twenty percent of your battery overnight. "
        "Wait—hold on, wrong sticky note. Is the mic still hot? Oh, whatever. "
        "Here is the reality they bury in the launch keynote: every single update turns background A I indexing back on "
        "right before upgrade season, and calls it magic! "
        "Okay, breathe. First, disable background app refresh. Second, toggle off constant Wi-Fi scanning. "
        "And if you want automated video ads like this for your SaaS brand, check the pinned link."
    )
    script_md = (
        f"# {brief['topic']}\n\n**Anchor:** Rhea (Mid-20s, Ex-QA Analyst)\n\n"
        f"{vo_text}\n\n## B2B CTA\n{manifest['inbound_cta']}\n"
    )
    script_path = work_dir / "script.md"
    script_path.write_text(script_md, encoding="utf-8")

    audio = generate_audio_bundle(
        vo_text=vo_text,
        voice="Kore",
        music_prompt="Upbeat modern lo-fi tech newsroom groove with crisp marimba pulse, clean instrumental",
        renders_dir=renders_dir,
        music_mood="tech",
    )
    target_dur = audio["vo_duration"] + 0.8

    # Generate consistent 2D sprites for Rhea + editorial phone B-roll
    calm_raw = generate_image_cached(
        "Stylized 2D editorial anime-cel illustration of a charismatic woman in her mid-twenties, shoulder-length dark layered hair, dark teal blazer over crisp white tee, sitting behind a sleek studio desk holding and fidgeting a blue pen with a composed news anchor smile, chest-up medium shot, isolated on solid pure #FFFFFF white background, crisp line art, no text.",
        renders_dir / "rhea_calm_raw.png",
        aspect_ratio="1:1",
    )
    blunder_raw = generate_image_cached(
        "Same exact mid-20s female anchor character in dark teal blazer and white tee at desk, wide shocked eyes, raised eyebrows, surprised gasp, accidentally dropping yellow sticky notes from her hand, isolated on solid pure #FFFFFF white background, crisp 2D editorial cel art, no text.",
        renders_dir / "rhea_blunder_raw.png",
        aspect_ratio="1:1",
        ref_images=[calm_raw],
    )
    expose_raw = generate_image_cached(
        "Same exact mid-20s female anchor character in dark teal blazer and white tee at desk, deadpan skeptical side-eye, furrowed eyebrows, one arm mid-throw tossing a crumpled white press-release paper ball away in frustration, isolated on solid pure #FFFFFF white background, crisp 2D editorial cel art, no text.",
        renders_dir / "rhea_expose_raw.png",
        aspect_ratio="1:1",
        ref_images=[calm_raw],
    )
    broll_phone_path = generate_image_cached(
        "Clean editorial close-up of a sleek modern smartphone resting on a minimalist daylight desk showing a glowing battery health settings card, high-contrast teal and navy accents, no garbled text.",
        renders_dir / "broll_phone.png",
        aspect_ratio="16:9",
    )

    spr_calm = Image.open(remove_white_bg_floodfill(calm_raw, renders_dir / "rhea_calm_rgba.png")).convert("RGBA")
    spr_blunder = Image.open(remove_white_bg_floodfill(blunder_raw, renders_dir / "rhea_blunder_rgba.png")).convert("RGBA")
    spr_expose = Image.open(remove_white_bg_floodfill(expose_raw, renders_dir / "rhea_expose_rgba.png")).convert("RGBA")
    broll_img = Image.open(broll_phone_path).convert("RGB")

    # Normalize sprite display height to ~740px on 1080x1920 canvas
    def fit_sprite(im: Image.Image, target_h: int = 760) -> Image.Image:
        ratio = target_h / im.height
        return im.resize((max(1, int(im.width * ratio)), target_h), Image.Resampling.LANCZOS)

    spr_calm = fit_sprite(spr_calm)
    spr_blunder = fit_sprite(spr_blunder)
    spr_expose = fit_sprite(spr_expose)

    w, h, fps = 1080, 1920, 24
    total_frames = int(math.ceil(target_dur * fps))
    env = compute_audio_envelope(audio["vo_wav"], fps, total_frames)

    f_badge = _load_font(26, bold=True)
    f_head = _load_font(40, bold=True)
    f_card_t = _load_font(34, bold=True)
    f_card_b = _load_font(28, bold=False)

    raw_mp4 = renders_dir / "raw_pilot_01.mp4"
    ff = subprocess.Popen(
        [
            "ffmpeg", "-y", "-f", "rawvideo", "-vcodec", "rawvideo", "-pix_fmt", "rgb24",
            "-s", f"{w}x{h}", "-r", str(fps), "-i", "-",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "fast", str(raw_mp4),
        ],
        stdin=subprocess.PIPE,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )
    assert ff.stdin is not None
    try:
        for idx in range(total_frames):
            t = idx / fps
            frac = t / max(1.0, target_dur)
            frame = Image.new("RGBA", (w, h), (13, 20, 34, 255))
            draw = ImageDraw.Draw(frame)

            # Upper hybrid B-roll stage (56..960 y)
            stage_box = (54, 150, w - 54, 930)
            sw_box = stage_box[2] - stage_box[0]
            sh_box = stage_box[3] - stage_box[1]
            if frac < 0.25 or frac >= 0.72:
                # AI-generated B-roll with smooth slow push-in
                zoom = 1.0 + 0.08 * (frac if frac < 0.25 else (frac - 0.72))
                crop_w = int(broll_img.width / zoom)
                crop_h = int(broll_img.height / zoom)
                cx0 = (broll_img.width - crop_w) // 2
                cy0 = (broll_img.height - crop_h) // 2
                b_crop = broll_img.crop((cx0, cy0, cx0 + crop_w, cy0 + crop_h)).resize((sw_box, sh_box), Image.Resampling.LANCZOS)
                frame.paste(b_crop, (stage_box[0], stage_box[1]))
                draw.rounded_rectangle(stage_box, radius=24, outline=(56, 189, 248, 255), width=4)
            else:
                # Code-generated Python UI card (Battery Drain Meter + Reality Check)
                draw.rounded_rectangle(stage_box, radius=24, fill=(20, 30, 48, 255), outline=(245, 158, 11, 255) if frac > 0.38 else (56, 189, 248, 255), width=4)
                draw.text((96, 195), "LIVE QA TELEMETRY // CODE OVERLAY", fill=(56, 189, 248, 255), font=f_badge)
                if frac < 0.38:
                    draw.text((96, 265), "WAIT... WRONG STICKY NOTE?!", fill=(250, 204, 21, 255), font=f_head)
                    draw.text((96, 340), "[HOT MIC DETECTED]", fill=(244, 63, 94, 255), font=f_card_t)
                else:
                    draw.text((96, 255), "OVERNIGHT BATTERY DRAIN", fill=(248, 250, 252, 255), font=f_head)
                    pct = max(78, int(100 - 22 * min(1.0, (frac - 0.38) / 0.28)))
                    draw.rounded_rectangle([96, 350, w - 96, 420], radius=18, fill=(30, 41, 59, 255))
                    bar_w = int((w - 192) * (pct / 100.0))
                    draw.rounded_rectangle([96, 350, 96 + bar_w, 420], radius=18, fill=(244, 63, 94, 255))
                    draw.text((96, 450), f"Charge Remaining: {pct}% (Idle AI Indexing ON)", fill=(245, 158, 11, 255), font=f_card_t)
                    draw.text((96, 535), "1. Turn OFF Background App Refresh", fill=(16, 185, 129, 255), font=f_card_b)
                    draw.text((96, 595), "2. Disable Constant Wi-Fi Scanning", fill=(16, 185, 129, 255), font=f_card_b)

            # Top broadcast header bar
            draw.rounded_rectangle([54, 48, 270, 108], radius=14, fill=(220, 38, 38, 255) if (idx // 12) % 2 == 0 else (153, 27, 27, 255))
            draw.text((84, 63), "● ON AIR", fill=(255, 255, 255, 255), font=f_badge)
            draw.text((300, 56), "RHEA // TECH REALITY DESK", fill=(226, 232, 240, 255), font=f_badge)

            # Lower studio backdrop + sprite swap + stepped 12fps audio-reactive bounce
            draw.rectangle([0, 960, w, h], fill=(18, 28, 46, 255))
            if frac < 0.16:
                cur_spr, mode_tag = spr_calm, "ANCHOR MODE: PEN FIDGET"
            elif frac < 0.34:
                cur_spr, mode_tag = spr_blunder, "BLUNDER: HOT MIC / STICKY NOTES"
            elif frac < 0.68:
                cur_spr, mode_tag = spr_expose, "UNHINGED REALITY EXPOSE"
            else:
                cur_spr, mode_tag = spr_calm, "SNAP-BACK: ACTIONABLE FIX"

            # Rock-steady anchor torso (ZERO artificial body vibration; life comes from lip-sync & expressions)
            _paste_rgba_centered(frame, cur_spr, w // 2, h - 220, scale=1.0)

            # Crumpled paper arc particle during expose beat
            if 0.42 <= frac <= 0.65:
                p_t = (frac - 0.42) / 0.23
                px = int(680 + 320 * p_t)
                py = int(1310 - 260 * math.sin(p_t * math.pi))
                draw.polygon([(px - 18, py), (px - 6, py - 18), (px + 16, py - 10), (px + 19, py + 12), (px - 4, py + 17)], fill=(241, 245, 249, 255), outline=(30, 41, 59, 255))

            # Studio desk foreground bar (tall enough to hold clean unobstructed captions)
            draw.rectangle([0, h - 225, w, h], fill=(10, 15, 28, 255))
            draw.line([(0, h - 225), (w, h - 225)], fill=(56, 189, 248, 255), width=4)
            draw.text((54, h - 205), mode_tag, fill=(56, 189, 248, 255), font=f_badge)

            ff.stdin.write(frame.convert("RGB").tobytes())
    finally:
        ff.stdin.close()
        stderr_out = ff.stderr.read().decode("utf-8", errors="replace") if ff.stderr else ""
        ret = ff.wait()
        if ret != 0:
            raise RuntimeError(f"FFmpeg rawvideo pipe failed for Pilot 01: {stderr_out}")

    final_mp4 = pilots_dir / f"{cid}_pilot.mp4"
    master_video_with_audio_and_captions(
        raw_video=raw_mp4,
        vo_wav=audio["vo_wav"],
        bgm_path=audio["bgm_path"],
        srt_path=audio["srt_path"],
        final_mp4=final_mp4,
        target_duration=target_dur,
        caption_margin_v=14,
        font_size=13,
    )
    audit = run_qa_for_pilot(repo_root, cid, brief_path, script_path, work_dir / "qa_audit.json")
    return {"channel_id": cid, "mp4": str(final_mp4), "duration": probe_duration(final_mp4), "qa_passed": audit["passed"]}


def build_pilot_02_storytelling(repo_root: Path, brief_path: Path, pilots_dir: Path) -> dict[str, Any]:
    """Channel 02: Stickman Cinematic (kaomei/stickman-video-director + Gemini Omni 1.2 Flash, 16:9 1280x720)."""
    cid = "02_ai_storytelling"
    cdir, manifest = load_channel_manifest(repo_root, cid)
    brief = load_json(brief_path)
    work_dir = cdir / "productions" / f"PILOT_{brief['brief_id']}"
    renders_dir = work_dir / "renders"
    renders_dir.mkdir(parents=True, exist_ok=True)

    vo_text = (
        "London, eighteen eighty-eight. Through thick Baker Street fog, a carriage stops before dusk. "
        "At two twenty-one B, a towering stranger in a velvet mask whispers of a photograph that could topple a kingdom. "
        "Sherlock Holmes studies the trembling crest on his cloak—and knows only one woman could outwit a king. "
        "Chapter one continues next. Publishers: automate serialized trailers like this via the pinned link."
    )
    script_md = (
        f"# {brief['topic']}\n\n**Source:** The Adventures of Sherlock Holmes by Arthur Conan Doyle (Public Domain, 1892)\n\n"
        f"{vo_text}\n\n## B2B CTA\n{manifest['inbound_cta']}\n"
    )
    script_path = work_dir / "script.md"
    script_path.write_text(script_md, encoding="utf-8")

    audio = generate_audio_bundle(
        vo_text=vo_text,
        voice="Charon",
        music_prompt="Moody Victorian mystery solo cello and subtle piano tension underscore, cinematic slow tempo",
        renders_dir=renders_dir,
        music_mood="storytelling",
    )
    target_dur = audio["vo_duration"] + 0.8

    char_sheet = generate_image_cached(
        "Stickman Cinematic character turnaround sheet (front, side, back) in amber-noir style: expressive stylized black-ink stickman Sherlock Holmes wearing a deerstalker cap silhouette, Inverness cape, and pipe, paired with a tall masked noble stickman in an opera cloak, uniform 3px crisp ink strokes, warm amber gaslamp rim light on textured dark charcoal paper, zero text.",
        renders_dir / "stickman_char_sheet.png",
        aspect_ratio="16:9",
    )
    kf1 = generate_image_cached(
        "Stickman Cinematic scene 1 (amber noir): foggy Victorian Baker Street at night, glowing amber streetlamp illuminating a dark horse-drawn carriage and the tall cloaked stickman visitor stepping toward door 221B, consistent 3px ink silhouette style from reference, zero text.",
        renders_dir / "scene_01_kf.png",
        aspect_ratio="16:9",
        ref_images=[char_sheet],
    )
    kf2 = generate_image_cached(
        "Stickman Cinematic scene 2 (amber noir): inside warm fireplace-lit 221B Baker Street study, Sherlock stickman with deerstalker silhouette leaning forward intently across the desk opposite the masked noble visitor stickman, dramatic chiaroscuro amber rim light, zero text.",
        renders_dir / "scene_02_kf.png",
        aspect_ratio="16:9",
        ref_images=[char_sheet],
    )
    kf3 = generate_image_cached(
        "Stickman Cinematic scene 3 (amber noir): dramatic close-up over the wooden study desk as the Sherlock stickman examines a glowing sepia envelope and magnifier silhouette in deep shadow, tense cliffhanger mood, zero text.",
        renders_dir / "scene_03_kf.png",
        aspect_ratio="16:9",
        ref_images=[char_sheet],
    )

    clip_prompts = [
        (kf1, renders_dir / "clip_01.mp4", "3-beat stickman cinematic motion: fog drifts past the amber streetlamp as the cloaked stickman steps forward toward the door and raises a hand to knock; smooth slow push-in camera."),
        (kf2, renders_dir / "clip_02.mp4", "3-beat stickman cinematic motion: fireplace embers flicker across the dark study as the Sherlock stickman leans in thoughtfully and gestures calmly toward the masked visitor; subtle camera pan."),
        (kf3, renders_dir / "clip_03.mp4", "3-beat stickman cinematic motion: warm amber lamplight sweeps across the sepia photograph silhouette on the desk while shadows lengthen dramatically; slow dramatic zoom-in."),
    ]
    clips: list[Path] = [c for _, c, _ in clip_prompts]

    def _render_omni_or_kenburns(item: tuple[Path, Path, str]) -> Path:
        kf, clip_out, c_prompt = item
        if clip_out.is_file() and clip_out.stat().st_size > 10000:
            return clip_out
        try:
            run_cmd(
                [
                    "gemini-api", "video", c_prompt,
                    "-m", "gemini-omni-1.2-flash",
                    "--aspect-ratio", "16:9",
                    "--resolution", "720p",
                    "-i", str(kf),
                    "--out", str(clip_out),
                ],
                timeout=600,
            )
            return clip_out
        except RuntimeError:
            try:
                run_cmd(
                    [
                        "gemini-api", "video", f"Amber-noir Stickman Cinematic Sherlock Holmes: {c_prompt}",
                        "-m", "gemini-omni-1.2-flash",
                        "--aspect-ratio", "16:9",
                        "--resolution", "720p",
                        "--out", str(clip_out),
                    ],
                    timeout=600,
                )
                return clip_out
            except RuntimeError:
                # Deterministic FFmpeg Ken-Burns pan/zoom fallback over the Stickman Cinematic keyframe
                run_cmd(
                    [
                        "ffmpeg", "-y", "-loop", "1", "-i", str(kf),
                        "-vf", "scale=1600:900,zoompan=z='min(zoom+0.0012,1.15)':d=216:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1280x720:fps=24",
                        "-t", "9", "-c:v", "libx264", "-pix_fmt", "yuv420p", str(clip_out),
                    ],
                    timeout=180,
                )
                return clip_out

    import concurrent.futures
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(_render_omni_or_kenburns, clip_prompts))

    # Concatenate & normalize clips cleanly to 1280x720 24fps (mute native clip audio)
    raw_mp4 = renders_dir / "raw_pilot_02.mp4"
    run_cmd(
        [
            "ffmpeg", "-y",
            "-i", str(clips[0]), "-i", str(clips[1]), "-i", str(clips[2]),
            "-filter_complex",
            "[0:v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,fps=24,setsar=1[v0];"
            "[1:v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,fps=24,setsar=1[v1];"
            "[2:v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,fps=24,setsar=1[v2];"
            "[v0][v1][v2]concat=n=3:v=1:a=0[vcat]",
            "-map", "[vcat]", "-an",
            "-t", f"{target_dur:.2f}",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "fast",
            str(raw_mp4),
        ],
        timeout=180,
    )

    final_mp4 = pilots_dir / f"{cid}_pilot.mp4"
    master_video_with_audio_and_captions(
        raw_video=raw_mp4,
        vo_wav=audio["vo_wav"],
        bgm_path=audio["bgm_path"],
        srt_path=audio["srt_path"],
        final_mp4=final_mp4,
        target_duration=target_dur,
        caption_margin_v=36,
        font_size=15,
    )
    audit = run_qa_for_pilot(repo_root, cid, brief_path, script_path, work_dir / "qa_audit.json")
    return {"channel_id": cid, "mp4": str(final_mp4), "duration": probe_duration(final_mp4), "qa_passed": audit["passed"]}


def _write_bhakti_threejs_html(html_path: Path, sky_uri: str, sprite_uri: str) -> None:
    """Write deterministic Three.js 2.5D/3D scene loading local vendor/three.module.min.js."""
    html_text = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Sudama & Krishna — Bhakti Three.js 2.5D/3D</title>
  <style>
    html, body {{ margin: 0; padding: 0; background: #140b1c; overflow: hidden; }}
    canvas {{ display: block; width: 720px; height: 1280px; }}
  </style>
</head>
<body>
  <script type="module">
    import * as THREE from './three.module.min.js';

    function createRng(seed) {{
      let a = seed >>> 0;
      return function() {{
        let t = a += 0x6D2B79F5;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      }};
    }}
    const rng = createRng(108108);

    const WIDTH = 720, HEIGHT = 1280;
    const renderer = new THREE.WebGLRenderer({{ antialias: true, preserveDrawingBuffer: true }});
    renderer.setSize(WIDTH, HEIGHT, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    document.body.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#190e24');
    scene.fog = new THREE.FogExp2('#23122f', 0.025);

    const camera = new THREE.PerspectiveCamera(42, WIDTH / HEIGHT, 0.1, 100);
    camera.position.set(0, 2.5, 9.5);

    const ambient = new THREE.AmbientLight('#ffe5b4', 1.1);
    scene.add(ambient);
    const warmLight = new THREE.PointLight('#ffb84d', 3.5, 25);
    warmLight.position.set(0, 3.2, 2.5);
    scene.add(warmLight);

    function loadTex(uri) {{
      return new Promise((resolve, reject) => {{
        new THREE.TextureLoader().load(uri, (tex) => {{
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.anisotropy = 4;
          resolve(tex);
        }}, undefined, reject);
      }});
    }}

    function createGroundedPlane(w, h, material, order, zPos, depthWrite = true) {{
      const geo = new THREE.PlaneGeometry(w, h);
      geo.translate(0, h / 2, 0);
      material.depthWrite = depthWrite;
      const mesh = new THREE.Mesh(geo, material);
      mesh.renderOrder = order;
      mesh.position.set(0, 0, zPos);
      scene.add(mesh);
      return mesh;
    }}

    const [skyTex, spriteTex] = await Promise.all([loadTex('{sky_uri}'), loadTex('{sprite_uri}')]);

    // Tier 0: Sacred Dwarka Twilight Sky Backdrop
    createGroundedPlane(18, 24, new THREE.MeshBasicMaterial({{ map: skyTex }}), 0, -14.0, true);

    // Tier 10 & 20: Real Three.js 3D Carved Temple Pillars & Sacred Courtyard Floor
    const floorMat = new THREE.MeshStandardMaterial({{ color: '#3b213e', roughness: 0.75 }});
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 22), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.renderOrder = 10;
    scene.add(floor);

    const pillarMat = new THREE.MeshStandardMaterial({{ color: '#7a4f38', roughness: 0.6 }});
    for (const [px, pz] of [[-3.3, -4.5], [3.3, -4.5], [-4.2, 1.5], [4.2, 1.5]]) {{
      const pGeo = new THREE.CylinderGeometry(0.32, 0.42, 7.5, 16);
      pGeo.translate(0, 3.75, 0);
      const pillar = new THREE.Mesh(pGeo, pillarMat);
      pillar.position.set(px, 0, pz);
      pillar.renderOrder = 20;
      scene.add(pillar);
    }}

    // Tier 25: Contact shadow (depthWrite: false)
    const shGeo = new THREE.PlaneGeometry(3.6, 0.9);
    const shMat = new THREE.MeshBasicMaterial({{ color: '#09040e', transparent: true, opacity: 0.55, depthWrite: false }});
    const shadow = new THREE.Mesh(shGeo, shMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, 0.02, 0);
    shadow.renderOrder = 25;
    scene.add(shadow);

    // Tier 30: 2D Devotional Sprite (Krishna & Sudama)
    const ratio = spriteTex.image ? (spriteTex.image.width / spriteTex.image.height) : 0.75;
    const sprH = 4.6;
    const sprW = sprH * ratio;
    const sprMat = new THREE.MeshBasicMaterial({{ map: spriteTex, transparent: true, alphaTest: 0.04 }});
    const devotionalSprite = createGroundedPlane(sprW, sprH, sprMat, 30, 0.0, true);

    // Tier 40: Foreground 3D Glowing Diya Bowls + Flames
    const diyas = [];
    for (const [dx, dz] of [[-1.7, 3.2], [1.7, 3.2]]) {{
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.14, 0.14, 16),
        new THREE.MeshStandardMaterial({{ color: '#c48a3a', metalness: 0.4, roughness: 0.4 }})
      );
      bowl.position.set(dx, 0.07, dz);
      bowl.renderOrder = 40;
      scene.add(bowl);

      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.08, 0.24, 12),
        new THREE.MeshBasicMaterial({{ color: '#ffd166', transparent: true, opacity: 0.92, depthWrite: false }})
      );
      flame.position.set(dx, 0.25, dz);
      flame.renderOrder = 41;
      scene.add(flame);
      diyas.push(flame);
    }}

    // Tier 50: Golden Devotional Light Motes (depthWrite: false)
    const pCount = 85;
    const pPos = new Float32Array(pCount * 3);
    const pSeeds = [];
    for (let i = 0; i < pCount; i++) {{
      pPos[i * 3] = (rng() - 0.5) * 7.5;
      pPos[i * 3 + 1] = rng() * 6.5;
      pPos[i * 3 + 2] = -2.0 + rng() * 6.0;
      pSeeds.push({{ x: pPos[i * 3], y: pPos[i * 3 + 1], speed: 0.16 + rng() * 0.22 }});
    }}
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const particles = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({{ color: '#ffe08a', size: 0.09, transparent: true, opacity: 0.65, depthWrite: false }})
    );
    particles.renderOrder = 50;
    scene.add(particles);

    window.renderAtTime = function(elapsedTime) {{
      const stepped = Math.floor(elapsedTime * 12.0) / 12.0;
      devotionalSprite.scale.set(1.0, 1.0 + Math.sin(stepped * 2.0) * 0.015, 1.0);
      diyas.forEach((fl, idx) => {{
        const s = 0.92 + Math.sin(stepped * 7.5 + idx * 1.7) * 0.10;
        fl.scale.set(s, 1.0 + Math.cos(stepped * 6.0 + idx) * 0.14, s);
      }});
      warmLight.intensity = 3.3 + Math.sin(elapsedTime * 3.0) * 0.35;

      // Smooth serene 3D camera push-in & arc
      const tNorm = Math.min(1.0, elapsedTime / 24.0);
      camera.position.x = Math.sin(elapsedTime * 0.28) * 0.55;
      camera.position.y = 2.45 + Math.cos(elapsedTime * 0.22) * 0.12;
      camera.position.z = 9.4 - tNorm * 1.3;
      camera.lookAt(0, 2.2, 0);

      const posAttr = pGeo.getAttribute('position');
      for (let i = 0; i < pCount; i++) {{
        const s = pSeeds[i];
        posAttr.setY(i, (s.y + elapsedTime * s.speed) % 6.8);
        posAttr.setX(i, s.x + Math.sin(elapsedTime * 0.9 + i) * 0.10);
      }}
      posAttr.needsUpdate = true;
      renderer.render(scene, camera);
    }};

    window.renderAtTime(0);
    window.__SCENE_READY__ = true;
  </script>
</body>
</html>
"""
    html_path.write_text(html_text, encoding="utf-8")


def build_pilot_03_bhakti(repo_root: Path, brief_path: Path, pilots_dir: Path) -> dict[str, Any]:
    """Channel 03: 2D Devotional Sprites + Deterministic Three.js 2.5D/3D (9:16 720x1280, NO Blender)."""
    import base64

    cid = "03_bhakti_spiritual"
    cdir, manifest = load_channel_manifest(repo_root, cid)
    brief = load_json(brief_path)
    work_dir = cdir / "productions" / f"PILOT_{brief['brief_id']}"
    renders_dir = work_dir / "renders"
    renders_dir.mkdir(parents=True, exist_ok=True)

    vo_text = (
        "Sudama stood before Dwarka's golden gates, ashamed of the humble handful of puffed rice tied in torn cloth. "
        "Yet Lord Krishna ran barefoot to embrace His childhood friend, treasuring that single handful above every royal jewel. "
        "True bhakti is never measured by wealth—only by the purity of a loving heart. "
        "Faith-tech creators: partner with our devotional studio via the pinned link."
    )
    script_md = (
        f"# {brief['topic']}\n\n**Source:** Shrimad Bhagavatam Tenth Canto tradition\n\n"
        f"{vo_text}\n\n## B2B CTA\n{manifest['inbound_cta']}\n"
    )
    script_path = work_dir / "script.md"
    script_path.write_text(script_md, encoding="utf-8")

    audio = generate_audio_bundle(
        vo_text=vo_text,
        voice="Aoede",
        music_prompt="Serene devotional Indian bansuri flute and gentle tanpura drone, warm temple dusk peace, instrumental",
        renders_dir=renders_dir,
        music_mood="bhakti",
    )
    target_dur = audio["vo_duration"] + 0.8

    sky_png = generate_image_cached(
        "Luminous traditional Indian devotional painting of a serene golden twilight sky over distant Dwarka sandstone temple spires, warm sunset clouds, tranquil sacred mood, no foreground people or text.",
        renders_dir / "dwarka_sky.png",
        aspect_ratio="9:16",
    )
    sprite_raw = generate_image_cached(
        "Reverent traditional Indian devotional 2D cel illustration of Lord Krishna with serene warm smile and peacock feather crown gently embracing humble barefoot friend Sudama who holds a small cloth bundle of poha, full-body couple standing together, isolated cleanly on solid pure #FFFFFF white background, crisp contour, no background scenery, no text.",
        renders_dir / "sudama_krishna_raw.png",
        aspect_ratio="9:16",
    )
    sprite_rgba = remove_white_bg_floodfill(sprite_raw, renders_dir / "sudama_krishna_rgba.png", threshold=236)

    vendor_three = repo_root / "loops" / "production_pipeline" / "vendor" / "three.module.min.js"
    if not vendor_three.is_file():
        raise FileNotFoundError(f"Missing cached Three.js module: {vendor_three}")
    shutil.copy2(vendor_three, renders_dir / "three.module.min.js")

    sky_uri = "data:image/png;base64," + base64.b64encode(sky_png.read_bytes()).decode("ascii")
    spr_uri = "data:image/png;base64," + base64.b64encode(sprite_rgba.read_bytes()).decode("ascii")
    html_path = renders_dir / "bhakti_pilot_25d.html"
    _write_bhakti_threejs_html(html_path, sky_uri, spr_uri)

    raw_mp4 = renders_dir / "raw_pilot_03.mp4"
    fps = 24
    total_frames = int(math.ceil(target_dur * fps))

    if not (raw_mp4.is_file() and raw_mp4.stat().st_size > 50000):
        # Serve renders_dir over an ephemeral localhost port for deterministic Playwright capture
        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(renders_dir))

        class QuietTCPServer(socketserver.TCPServer):
            allow_reuse_address = True

        with QuietTCPServer(("127.0.0.1", 0), handler) as httpd:
            port = httpd.server_address[1]
            srv_thread = threading.Thread(target=httpd.serve_forever, daemon=True)
            srv_thread.start()
            try:
                ff = subprocess.Popen(
                    [
                        "ffmpeg", "-y", "-f", "image2pipe", "-vcodec", "png", "-r", str(fps), "-i", "-",
                        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "fast", str(raw_mp4),
                    ],
                    stdin=subprocess.PIPE,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.PIPE,
                )
                assert ff.stdin is not None
                try:
                    with sync_playwright() as p:
                        browser = p.chromium.launch(
                            executable_path=CHROME_EXE,
                            headless=True,
                            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
                        )
                        page = browser.new_page(viewport={"width": 720, "height": 1280})
                        page.goto(f"http://127.0.0.1:{port}/bhakti_pilot_25d.html", wait_until="load")
                        page.wait_for_function("() => window.__SCENE_READY__ === true", timeout=30000)
                        for idx in range(total_frames):
                            t = idx / fps
                            page.evaluate(f"window.renderAtTime({t:.6f})")
                            ff.stdin.write(page.screenshot(type="png"))
                        browser.close()
                finally:
                    ff.stdin.close()
                    stderr_out = ff.stderr.read().decode("utf-8", errors="replace") if ff.stderr else ""
                    ret = ff.wait()
                    if ret != 0:
                        raise RuntimeError(f"FFmpeg PNG pipe failed for Pilot 03: {stderr_out}")
            finally:
                httpd.shutdown()

    final_mp4 = pilots_dir / f"{cid}_pilot.mp4"
    master_video_with_audio_and_captions(
        raw_video=raw_mp4,
        vo_wav=audio["vo_wav"],
        bgm_path=audio["bgm_path"],
        srt_path=audio["srt_path"],
        final_mp4=final_mp4,
        target_duration=target_dur,
        caption_margin_v=75,
        font_size=14,
    )
    audit = run_qa_for_pilot(repo_root, cid, brief_path, script_path, work_dir / "qa_audit.json")
    return {"channel_id": cid, "mp4": str(final_mp4), "duration": probe_duration(final_mp4), "qa_passed": audit["passed"]}


def build_pilot_04_finance(repo_root: Path, brief_path: Path, pilots_dir: Path) -> dict[str, Any]:
    """Channel 04: 100% Python Code-Generated Finance Visuals (16:9 1280x720, zero AI video credits)."""
    cid = "04_finance_wealth"
    cdir, manifest = load_channel_manifest(repo_root, cid)
    brief = load_json(brief_path)
    work_dir = cdir / "productions" / f"PILOT_{brief['brief_id']}"
    renders_dir = work_dir / "renders"
    renders_dir.mkdir(parents=True, exist_ok=True)

    disclaimer = manifest["compliance_rules"]["mandatory_disclaimer_text"]
    vo_text = (
        "A one percent annual fund fee sounds tiny—until you watch it compound for twenty years. "
        "Start with ten thousand dollars and add five hundred a month at an eight percent return. "
        "At a zero point zero five percent index fee, your portfolio grows to over three hundred fifteen thousand dollars. "
        "At one point zero five percent, fees quietly erase over forty-one thousand dollars. "
        f"{disclaimer} Fintech teams: automate clear visual explainers via the pinned link."
    )
    script_md = (
        f"# {brief['topic']}\n\n**Source:** SEC Investor.gov Fee Impact Example\n\n"
        f"{vo_text}\n\n## Mandatory Disclosure\n{disclaimer}\n\n## B2B CTA\n{manifest['inbound_cta']}\n"
    )
    script_path = work_dir / "script.md"
    script_path.write_text(script_md, encoding="utf-8")

    audio = generate_audio_bundle(
        vo_text=vo_text,
        voice="Puck",
        music_prompt="Clean minimalist corporate ambient synth pulse, calm confident financial documentary mood, instrumental",
        renders_dir=renders_dir,
        music_mood="finance",
    )
    target_dur = audio["vo_duration"] + 0.8

    chart_spec = {
        "chart_type": "compounding_comparison",
        "title": "The Hidden Fee Math: 0.05% vs 1.05% Over 20 Years",
        "subtitle": "$10,000 Initial + $500/mo @ 8% Gross Annual Return",
        "series": [
            {"label": "0.05% Index Fee", "annual_net": 0.0795, "color": list(EMERALD)},
            {"label": "1.05% High Fee", "annual_net": 0.0695, "color": list(AMBER)},
        ],
        "years": 20,
        "disclaimer": disclaimer,
    }
    save_json(work_dir / "chart_spec.json", chart_spec)

    w, h, fps = 1280, 720, 24
    total_frames = int(math.ceil(target_dur * fps))
    f_big = _load_font(60, bold=True)
    f_med = _load_font(34, bold=True)
    f_sub = _load_font(22, bold=False)
    f_disc = _load_font(16, bold=False)

    raw_mp4 = renders_dir / "raw_pilot_04.mp4"
    ff = subprocess.Popen(
        [
            "ffmpeg", "-y", "-f", "rawvideo", "-vcodec", "rawvideo", "-pix_fmt", "rgb24",
            "-s", f"{w}x{h}", "-r", str(fps), "-i", "-",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "fast", str(raw_mp4),
        ],
        stdin=subprocess.PIPE,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )
    assert ff.stdin is not None
    try:
        for idx in range(total_frames):
            frac = idx / max(1, total_frames - 1)
            if frac < 0.22:
                # Scene 1: Kinetic split-card hook
                img = Image.new("RGB", (w, h), NAVY_BG)
                draw = ImageDraw.Draw(img)
                draw.text((80, 70), "THE HIDDEN 1% FEE TRAP", fill=TEXT_PRIMARY, font=f_big)
                draw.text((80, 152), "Two identical portfolios. One silent leak.", fill=TEXT_MUTED, font=f_med)
                draw.rounded_rectangle([80, 250, 600, 560], radius=24, fill=CARD_BG, outline=EMERALD, width=4)
                draw.text((130, 310), "LOW-COST INDEX", fill=EMERALD, font=f_med)
                draw.text((130, 385), "0.05% / yr", fill=TEXT_PRIMARY, font=f_big)
                draw.rounded_rectangle([680, 250, 1200, 560], radius=24, fill=CARD_BG, outline=AMBER, width=4)
                draw.text((730, 310), "ACTIVE / HIGH FEE", fill=AMBER, font=f_med)
                draw.text((730, 385), "1.05% / yr", fill=TEXT_PRIMARY, font=f_big)
                draw.rectangle([0, int(h * 0.90), w, h], fill=(7, 12, 22))
                draw.line([(0, int(h * 0.90)), (w, int(h * 0.90))], fill=EMERALD, width=2)
                draw.text((80, int(h * 0.90) + 18), disclaimer, fill=TEXT_MUTED, font=f_disc)
            elif frac < 0.78:
                # Scene 2: Smooth animated 20-year compounding chart
                chart_prog = (frac - 0.22) / 0.56
                img = render_finance_frame(chart_spec, progress=chart_prog, size=(w, h))
                if chart_prog > 0.75:
                    draw = ImageDraw.Draw(img)
                    draw.rounded_rectangle([760, 165, 1180, 235], radius=14, fill=(127, 29, 29), outline=AMBER, width=2)
                    draw.text((785, 182), "-$41,060 LOST TO FEES", fill=(254, 226, 226), font=f_sub)
            else:
                # Scene 3: Actionable summary + disclaimer
                img = Image.new("RGB", (w, h), NAVY_BG)
                draw = ImageDraw.Draw(img)
                draw.text((80, 75), "3-SECOND FEE CHECKLIST", fill=EMERALD, font=f_big)
                draw.rounded_rectangle([80, 195, w - 80, 575], radius=24, fill=CARD_BG, outline=GRID_COLOR, width=2)
                draw.text((130, 245), "1. Check your fund's Net Expense Ratio today", fill=TEXT_PRIMARY, font=f_med)
                draw.text((130, 330), "2. Compare against broad 0.03% - 0.10% benchmarks", fill=TEXT_PRIMARY, font=f_med)
                draw.text((130, 415), "3. Keep that $41,000+ compounding for your future", fill=AMBER, font=f_med)
                draw.rectangle([0, int(h * 0.90), w, h], fill=(7, 12, 22))
                draw.line([(0, int(h * 0.90)), (w, int(h * 0.90))], fill=EMERALD, width=2)
                draw.text((80, int(h * 0.90) + 18), disclaimer, fill=TEXT_MUTED, font=f_disc)

            ff.stdin.write(img.tobytes())
    finally:
        ff.stdin.close()
        stderr_out = ff.stderr.read().decode("utf-8", errors="replace") if ff.stderr else ""
        ret = ff.wait()
        if ret != 0:
            raise RuntimeError(f"FFmpeg rawvideo pipe failed for Pilot 04: {stderr_out}")

    final_mp4 = pilots_dir / f"{cid}_pilot.mp4"
    master_video_with_audio_and_captions(
        raw_video=raw_mp4,
        vo_wav=audio["vo_wav"],
        bgm_path=audio["bgm_path"],
        srt_path=audio["srt_path"],
        final_mp4=final_mp4,
        target_duration=target_dur,
        caption_margin_v=76,
        font_size=14,
    )
    audit = run_qa_for_pilot(repo_root, cid, brief_path, script_path, work_dir / "qa_audit.json")
    return {"channel_id": cid, "mp4": str(final_mp4), "duration": probe_duration(final_mp4), "qa_passed": audit["passed"]}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build Phase 4 pilot videos for all 4 channels")
    parser.add_argument("--channel", default="all", choices=["all", "01", "02", "03", "04"])
    args = parser.parse_args(argv)

    # Ensure fresh briefs exist for all 4 channels
    run_research(REPO_ROOT, "all", live=False)
    pilots_dir = REPO_ROOT / "pilots"
    sheets_dir = pilots_dir / "contact_sheets"
    pilots_dir.mkdir(parents=True, exist_ok=True)
    sheets_dir.mkdir(parents=True, exist_ok=True)

    builders = {
        "01": (
            "01_tech_lifestyle_news",
            REPO_ROOT / "channels" / "01_tech_lifestyle_news" / "briefs" / "BRIEF-01_T-tech-001.json",
            build_pilot_01_tech,
        ),
        "02": (
            "02_ai_storytelling",
            REPO_ROOT / "channels" / "02_ai_storytelling" / "briefs" / "BRIEF-02_A-story-001.json",
            build_pilot_02_storytelling,
        ),
        "03": (
            "03_bhakti_spiritual",
            REPO_ROOT / "channels" / "03_bhakti_spiritual" / "briefs" / "BRIEF-03_B-bhakti-001.json",
            build_pilot_03_bhakti,
        ),
        "04": (
            "04_finance_wealth",
            REPO_ROOT / "channels" / "04_finance_wealth" / "briefs" / "BRIEF-04_F-fin-002.json",
            build_pilot_04_finance,
        ),
    }

    keys = ["01", "02", "03", "04"] if args.channel == "all" else [args.channel]
    results: list[dict[str, Any]] = []
    for k in keys:
        cid, brief_p, fn = builders[k]
        print(f"[PHASE 4] Building pilot for {cid}...", flush=True)
        res = fn(REPO_ROOT, brief_p, pilots_dir)
        mp4_path = Path(res["mp4"])
        sheet_path = extract_contact_sheet(mp4_path, sheets_dir / f"{cid}_sheet.png")
        meta = probe_media(mp4_path)
        res["contact_sheet"] = str(sheet_path)
        res["streams"] = [f"{s['codec_type']}:{s['codec_name']}" for s in meta.get("streams", [])]
        log_metric(REPO_ROOT, "production_pipeline", "pilot_built", "passed", res)
        results.append(res)
        print(f"[PHASE 4] Completed {cid}: {res['mp4']} ({res['duration']:.2f}s)", flush=True)

    print(json.dumps({"pilots": results}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
