"""HSV #00FF00 Chroma-Keyer with green-spill suppression for modular 2D anchor sprites."""

from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np
from PIL import Image


def key_green_screen_rgba(
    src_path: Path,
    dst_rgba_path: Path,
    hue_low: int = 38,
    hue_high: int = 86,
    sat_min: int = 55,
    val_min: int = 55,
) -> Path:
    """Key out flat #00FF00 chroma green while preserving white outfits/eyes and suppressing green fringe."""
    bgr = cv2.imread(str(src_path), cv2.IMREAD_COLOR)
    if bgr is None:
        raise FileNotFoundError(f"Could not read image: {src_path}")

    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    h_ch, s_ch, v_ch = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]

    # Identify chroma green background pixels
    green_mask = (h_ch >= hue_low) & (h_ch <= hue_high) & (s_ch >= sat_min) & (v_ch >= val_min)
    alpha = np.where(green_mask, 0, 255).astype(np.uint8)

    # Slight morphological cleanup + soft edge feathering
    kernel = np.ones((3, 3), np.uint8)
    alpha = cv2.erode(alpha, kernel, iterations=1)
    alpha = cv2.GaussianBlur(alpha, (3, 3), 0.7)

    # Green-spill suppression on foreground pixels: clamp G <= max(R, B) on greenish fringe
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB).astype(np.int16)
    r_ch, g_ch, b_ch = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    max_rb = np.maximum(r_ch, b_ch)
    spill = (g_ch > max_rb) & (alpha > 0) & (alpha < 250)
    rgb[:, :, 1] = np.where(spill, max_rb, g_ch)

    rgba = np.dstack([np.clip(rgb, 0, 255).astype(np.uint8), alpha])
    dst_rgba_path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(rgba, mode="RGBA").save(dst_rgba_path, format="PNG")
    return dst_rgba_path
