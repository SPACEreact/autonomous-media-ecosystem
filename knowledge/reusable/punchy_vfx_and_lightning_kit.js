/**
 * Deterministic Punchy Combat Feel & 7-Step 2D Lightning Kit (Canvas 2D)
 * Strictly driven as a pure function of tSec (frame-exact Playwright/HyperFrames compatible).
 */

function _hash01(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Deterministic hit-stop time remapper: holds frozen scene state for `freezeSec` at `hitSec`.
 */
export function computeHitStopTime(tSec, hitSec, freezeSec = 0.08) {
  if (tSec < hitSec) return tSec;
  if (tSec <= hitSec + freezeSec) return hitSec;
  return tSec - freezeSec;
}

/**
 * Deterministic damped camera shake / recoil offset in pixels after `hitSec`.
 */
export function computeImpactShake(tSec, hitSec, ampPx = 10, decaySec = 0.22) {
  const dt = tSec - hitSec;
  if (dt < 0 || dt > decaySec) return { dx: 0, dy: 0, intensity: 0 };
  const decay = Math.exp((-4.5 * dt) / decaySec);
  return {
    dx: Math.sin(dt * 115) * ampPx * decay,
    dy: Math.cos(dt * 97) * ampPx * 0.75 * decay,
    intensity: decay,
  };
}

/**
 * 7-Step 2D Lightning renderer:
 * - Swaps across 4 deterministic bolt variants every 2 frames (`fps = 24` default)
 * - Stages: Broad outer glow -> Bright inner glow -> Tapered bend stroke -> Tapered arcs -> Crisp white core zap
 */
export function drawPunchyLightning2D(ctx, x1, y1, x2, y2, tSec, opts = {}) {
  const startSec = opts.startSec ?? 0;
  const durationSec = opts.durationSec ?? 0.25;
  const localT = tSec - startSec;
  if (localT < 0 || localT > durationSec) return;

  const progress = localT / durationSec;
  const fps = opts.fps ?? 24;
  const variant = Math.floor((localT * fps) / 2) % 4;
  const glowColor = opts.glowColor ?? '#38bdf8';
  const innerColor = opts.innerColor ?? '#93e2ff';
  const fade = progress < 0.72 ? 1.0 : Math.max(0, (1.0 - progress) / 0.28);
  const thinScale = Math.max(0.35, 1.15 - progress * 0.8);

  const segments = opts.segments ?? 9;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const pts = [{ x: x1, y: y1 }];
  for (let i = 1; i < segments; i++) {
    const f = i / segments;
    const seed = variant * 100 + i * 7.3 + (opts.seedOffset ?? 0);
    const dir = i % 2 === 0 ? 1 : -1;
    const jitter = dir * (0.55 + _hash01(seed) * 0.75) * (opts.jaggedAmp ?? 34) * Math.sin(f * Math.PI);
    pts.push({
      x: x1 + dx * f + nx * jitter,
      y: y1 + dy * f + ny * jitter,
    });
  }
  pts.push({ x: x2, y: y2 });

  const tracePath = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  };

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Step 4: Broad atmospheric glow underneath
  ctx.globalAlpha = 0.28 * fade;
  ctx.strokeStyle = glowColor;
  ctx.lineWidth = 26 * thinScale;
  tracePath();
  ctx.stroke();

  // Step 5: Narrower brighter inner glow
  ctx.globalAlpha = 0.62 * fade;
  ctx.strokeStyle = innerColor;
  ctx.lineWidth = 11 * thinScale;
  tracePath();
  ctx.stroke();

  // Step 3: Tapered bend weight (thick at bends, thin in between)
  ctx.globalAlpha = 0.92 * fade;
  ctx.strokeStyle = innerColor;
  for (let i = 0; i < pts.length - 1; i++) {
    const isBend = i === 1 || i === Math.floor(pts.length / 2) || i === pts.length - 2;
    ctx.lineWidth = (isBend ? 5.6 : 2.8) * thinScale;
    ctx.beginPath();
    ctx.moveTo(pts[i].x, pts[i].y);
    ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
    ctx.stroke();
  }

  // Step 6: Tapered branching arcs/sparks
  ctx.strokeStyle = glowColor;
  ctx.globalAlpha = 0.8 * fade;
  for (let i = 2; i < pts.length - 2; i += 2) {
    const p = pts[i];
    const ang = Math.atan2(dy, dx) + ((i % 4 === 0 ? 1 : -1) * (0.55 + _hash01(variant * 17 + i) * 0.45));
    const blen = (24 + _hash01(variant * 31 + i) * 26) * thinScale;
    ctx.lineWidth = 2.6 * thinScale;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(ang) * blen * 0.55, p.y + Math.sin(ang) * blen * 0.55);
    ctx.stroke();
    ctx.lineWidth = 1.0 * thinScale;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(ang) * blen * 0.55, p.y + Math.sin(ang) * blen * 0.55);
    ctx.lineTo(p.x + Math.cos(ang + 0.2) * blen, p.y + Math.sin(ang + 0.2) * blen);
    ctx.stroke();
  }

  // Step 7: Crisp bright pure-white core zap
  ctx.globalAlpha = fade;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.4, 2.8 * thinScale);
  tracePath();
  ctx.stroke();
  ctx.restore();
}

/**
 * Punchy critical/damage stat pop-up numbers (Magic Step 8 — Finance / Storytelling HUD).
 */
export function drawPopupNumber(ctx, text, x, y, progress, isCritical = false) {
  if (progress <= 0 || progress >= 1) return;
  const pop = progress < 0.2 ? 1.0 + 0.45 * Math.sin((progress / 0.2) * Math.PI) : 1.0;
  const rise = progress * (isCritical ? 54 : 38);
  const alpha = progress < 0.7 ? 1.0 : Math.max(0, (1 - progress) / 0.3);
  const fontPx = Math.round((isCritical ? 46 : 32) * pop);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `900 ${fontPx}px "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineWidth = isCritical ? 6 : 4;
  ctx.strokeStyle = '#09090b';
  ctx.strokeText(text, x, y - rise);
  ctx.fillStyle = isCritical ? '#fbbf24' : '#f8fafc';
  ctx.fillText(text, x, y - rise);
  ctx.restore();
}
