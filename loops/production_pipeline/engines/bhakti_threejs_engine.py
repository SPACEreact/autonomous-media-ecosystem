"""Engine 3 (`bhakti_threejs_25d`): 2D Devotional Sprites + Deterministic Three.js 2.5D Animation."""

from __future__ import annotations

import html
from pathlib import Path
from typing import Any

from loops.common.config_loader import load_json, save_json


def _build_threejs_html(topic: str, aspect_ratio: str, tiers: list[dict[str, Any]]) -> str:
    """Generate a self-contained deterministic Three.js 2.5D scene honoring threejs-25d-playbook defaults."""
    safe_title = html.escape(topic)
    width, height = (1080, 1920) if aspect_ratio == "9:16" else (1920, 1080)
    tier_comments = "\n".join(
        f"    // Tier {t['tier']}: {t['layer']} (z={t['z']}, depthWrite={str(t['depth_write']).lower()})"
        for t in tiers
    )
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>{safe_title} — Bhakti 2.5D Three.js Scene</title>
  <style>
    html, body {{ margin: 0; padding: 0; background: #0c0a14; overflow: hidden; }}
    canvas {{ display: block; width: 100vw; height: 100vh; object-fit: contain; }}
  </style>
  <script type="importmap">
    {{
      "imports": {{
        "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js"
      }}
    }}
  </script>
</head>
<body>
  <script type="module">
    import * as THREE from 'three';

    // Deterministic seeded PRNG (Mulberry32)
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

    const WIDTH = {width};
    const HEIGHT = {height};
    const renderer = new THREE.WebGLRenderer({{ antialias: true, preserveDrawingBuffer: true }});
    renderer.setSize(WIDTH, HEIGHT, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    document.body.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#130d1d');
    scene.fog = new THREE.FogExp2('#1b1126', 0.032);

    const camera = new THREE.PerspectiveCamera(42, WIDTH / HEIGHT, 0.1, 100);
    camera.position.set(0, 2.4, 9.0);

    // Non-Negotiable Default #1: Bottom-Center Pivot Helper
    function createGroundedPlane(w, h, material, tierOrder, zPos, depthWrite = true) {{
      const geo = new THREE.PlaneGeometry(w, h);
      geo.translate(0, h / 2, 0);
      material.depthWrite = depthWrite;
      const mesh = new THREE.Mesh(geo, material);
      mesh.renderOrder = tierOrder;
      mesh.position.set(0, 0, zPos);
      scene.add(mesh);
      return mesh;
    }}

{tier_comments}
    const sky = createGroundedPlane(24, 18, new THREE.MeshBasicMaterial({{ color: '#241432' }}), 0, -18.0, true);
    const farHills = createGroundedPlane(20, 9, new THREE.MeshBasicMaterial({{ color: '#331d42', transparent: true, opacity: 0.9 }}), 10, -12.0, true);
    const courtyard = createGroundedPlane(14, 6.5, new THREE.MeshBasicMaterial({{ color: '#452852', transparent: true, opacity: 0.92 }}), 20, -6.0, true);

    // Tier 25: Contact shadow (depthWrite: false)
    const shadowGeo = new THREE.PlaneGeometry(2.6, 0.55);
    const shadowMat = new THREE.MeshBasicMaterial({{ color: '#08050d', transparent: true, opacity: 0.48, depthWrite: false }});
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.02, 0);
    contactShadow.renderOrder = 25;
    scene.add(contactShadow);

    // Tier 30: Reverent 2D devotional sprite placeholder (replace map with transparent PNG from Nano Banana 2.1)
    const spriteMat = new THREE.MeshBasicMaterial({{ color: '#f6d38b', transparent: true, alphaTest: 0.05 }});
    const devotionalSprite = createGroundedPlane(2.8, 4.4, spriteMat, 30, 0.0, true);

    // Tier 40: Foreground diya lamp / lotus silhouette
    const diyaMat = new THREE.MeshBasicMaterial({{ color: '#ffae42', transparent: true, opacity: 0.85 }});
    const diya = createGroundedPlane(0.6, 0.6, diyaMat, 40, 3.5, false);
    diya.position.x = -1.3;

    // Tier 50: Warm god-rays & incense particles (depthWrite: false)
    const particleCount = 60;
    const pPositions = new Float32Array(particleCount * 3);
    const pSeeds = [];
    for (let i = 0; i < particleCount; i++) {{
      pPositions[i * 3] = (rng() - 0.5) * 6.0;
      pPositions[i * 3 + 1] = rng() * 5.0;
      pPositions[i * 3 + 2] = 1.5 + rng() * 3.5;
      pSeeds.push({{ x: pPositions[i * 3], y: pPositions[i * 3 + 1], speed: 0.12 + rng() * 0.18 }});
    }}
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({{ color: '#ffd98e', size: 0.07, transparent: true, opacity: 0.55, depthWrite: false }});
    const incenseParticles = new THREE.Points(pGeo, pMat);
    incenseParticles.renderOrder = 50;
    scene.add(incenseParticles);

    // Non-Negotiable Default #3 & #5: Stepped 12fps sprite motion + smooth camera driven deterministically
    window.renderAtTime = function(elapsedTime) {{
      const steppedTime = Math.floor(elapsedTime * 12.0) / 12.0;
      const breathe = 1.0 + Math.sin(steppedTime * 2.2) * 0.014;
      devotionalSprite.scale.set(1.0, breathe, 1.0);
      diya.scale.setScalar(0.95 + Math.sin(steppedTime * 6.0) * 0.06);

      // Smooth serene camera drift
      camera.position.x = Math.sin(elapsedTime * 0.25) * 0.35;
      camera.position.y = 2.35 + Math.cos(elapsedTime * 0.2) * 0.08;
      camera.lookAt(0, 2.0, 0);

      const posAttr = pGeo.getAttribute('position');
      for (let i = 0; i < particleCount; i++) {{
        const s = pSeeds[i];
        posAttr.setY(i, (s.y + elapsedTime * s.speed) % 5.2);
        posAttr.setX(i, s.x + Math.sin(elapsedTime * 0.8 + i) * 0.08);
      }}
      posAttr.needsUpdate = true;
      renderer.render(scene, camera);
    }};

    window.renderAtTime(0);
    if (!navigator.webdriver) {{
      let start = performance.now();
      function loop(now) {{
        window.renderAtTime((now - start) / 1000.0);
        requestAnimationFrame(loop);
      }}
      requestAnimationFrame(loop);
    }}
  </script>
</body>
</html>
"""


def build_bhakti_scene(
    repo_root: Path,
    manifest: dict[str, Any],
    brief: dict[str, Any],
    scenes: list[dict[str, Any]],
    work_dir: Path,
) -> dict[str, Any]:
    """Generate deterministic Three.js 2.5D HTML scene, sprite prompts, and Playwright/FFmpeg capture plan."""
    layers_path = repo_root / "channels" / "03_bhakti_spiritual" / "sprites" / "sprite_layers.json"
    layers_cfg = load_json(layers_path) if layers_path.is_file() else {}
    tiers = layers_cfg.get("render_order_tiers", [])

    aspect = manifest.get("aspect_ratio", "9:16")
    scene_html = _build_threejs_html(brief["topic"], aspect, tiers)
    html_path = work_dir / "scene_25d.html"
    html_path.write_text(scene_html, encoding="utf-8")

    renders_dir = work_dir / "renders"
    sprite_out = renders_dir / "deity_saint_sprite.png"
    bg_out = renders_dir / "temple_backdrop.png"
    capture_plan = {
        "engine": "bhakti_threejs_25d",
        "scene_html": str(html_path),
        "fps": 30,
        "duration_sec": sum(int(s.get("duration_sec", 6)) for s in scenes),
        "render_entrypoint": "window.renderAtTime(t)",
        "playwright_export_note": "Drive scene_25d.html deterministically in headless Chromium via Playwright and pipe PNG frames to ffmpeg.",
        "ffmpeg_encode_example": [
            "ffmpeg",
            "-y",
            "-framerate",
            "30",
            "-i",
            str(renders_dir / "threejs_frames" / "frame_%04d.png"),
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            str(renders_dir / "bhakti_25d.mp4"),
        ],
    }
    plan_path = work_dir / "playwright_capture_plan.json"
    save_json(plan_path, capture_plan)

    commands = [
        {
            "shot_id": "bhakti_character_sprite",
            "output_path": str(sprite_out),
            "cmd": [
                "gemini-api",
                "image",
                f"Reverent traditional 2D devotional illustration for '{brief['topic']}', serene expression, clean isolated silhouette on pure white backdrop for transparent sprite cutout",
                "-m",
                "gemini-nano-banana-2.1",
                "--aspect-ratio",
                aspect,
                "--image-size",
                "2K",
                "--out",
                str(sprite_out),
            ],
        },
        {
            "shot_id": "bhakti_temple_backdrop",
            "output_path": str(bg_out),
            "cmd": [
                "gemini-api",
                "image",
                f"Luminous sacred temple courtyard and warm golden diya atmosphere for '{brief['topic']}', no foreground characters",
                "-m",
                "gemini-nano-banana-2.1",
                "--aspect-ratio",
                aspect,
                "--image-size",
                "2K",
                "--out",
                str(bg_out),
            ],
        },
    ]

    return {
        "engine": "bhakti_threejs_25d",
        "artifacts": {
            "scene_25d_html": str(html_path),
            "playwright_capture_plan": str(plan_path),
        },
        "commands": commands,
    }
