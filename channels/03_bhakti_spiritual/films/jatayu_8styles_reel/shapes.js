/**
 * Shared deterministic geometry & beat kinematics for Jatayu x Pushpak Viman (5.0s loop basis).
 * Strict pure function of time `tClip` so every style aligns seamlessly on the 2.00s strike.
 */

export function hash01(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function clamp(v, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function computeShotState(tClip, w, h) {
  const t = clamp(tClip, 0, 5.0);
  const strikeT = 2.0;

  // Viman sails calmly right, then lurches downward & tilts on 2.0s strike, recovering by 3.0s
  const vimanBaseX = lerp(w * 0.40, w * 0.50, t / 5.0);
  const hitDt = t - strikeT;
  const hitRecoil = hitDt >= 0 && hitDt < 1.1 ? Math.exp(-3.6 * hitDt) * Math.sin(hitDt * 9.5) : 0;
  const vimanX = vimanBaseX - (hitDt >= 0 && hitDt < 1.0 ? Math.exp(-4.0 * hitDt) * 14 : 0);
  const vimanY = h * 0.63 + (hitDt >= 0 && hitDt < 1.0 ? Math.exp(-3.8 * hitDt) * 24 : 0) + Math.sin(t * 2.2) * 5;
  const vimanTilt = hitRecoil * 0.14;
  const vimanScale = w / 652;

  // Kalash target anchor (rotated smoothly with viman)
  const kalashLocalX = 6 * vimanScale;
  const kalashLocalY = -126 * vimanScale;
  const kalashX = vimanX + kalashLocalX * Math.cos(vimanTilt) - kalashLocalY * Math.sin(vimanTilt);
  const kalashY = vimanY + kalashLocalX * Math.sin(vimanTilt) + kalashLocalY * Math.cos(vimanTilt);

  // Jatayu flight path: dives from top-right (0..2.0s), flares at 1.7s, strikes kalash at 2.0s, climbs upper-left/right (2.0..5.0s)
  let jax, jay, jTilt, wingFlap, flare = 0;
  if (t < strikeT) {
    const p = t / strikeT;
    const ease = p * p * (0.4 + 0.6 * p);
    jax = lerp(w * 0.88, kalashX + 26 * vimanScale, ease);
    jay = lerp(h * 0.12, kalashY - 22 * vimanScale, ease);
    jTilt = lerp(-0.62, -0.34, p);
    flare = clamp((t - 1.55) / 0.45);
    wingFlap = t < 1.65 ? Math.sin(t * 9.0) * 0.24 : lerp(0.2, 0.92, flare);
  } else {
    const p = (t - strikeT) / 3.0;
    const easeOut = 1 - Math.pow(1 - p, 2);
    jax = lerp(kalashX + 26 * vimanScale, w * 0.14, easeOut);
    jay = lerp(kalashY - 22 * vimanScale, h * 0.18, easeOut);
    jTilt = lerp(-0.22, 0.36, clamp(p * 1.4));
    flare = Math.max(0, 1 - p * 3.0);
    wingFlap = Math.sin((t - strikeT) * 16.5) * 0.85;
  }

  // White hit flash intensity right at 2.00s (stays punchy for ~0.16s)
  const flash = hitDt >= 0 && hitDt < 0.22 ? Math.pow(1 - hitDt / 0.22, 1.5) : 0;

  // Burst feathers (12 deterministic feathers triggered after 2.00s)
  const feathers = [];
  if (hitDt > 0) {
    for (let i = 0; i < 12; i++) {
      const ang = -Math.PI * 0.85 + (i / 11) * Math.PI * 1.35 + (hash01(i * 5.1) - 0.5) * 0.25;
      const spd = (95 + hash01(i * 9.7) * 130) * vimanScale;
      const age = Math.min(2.0, hitDt);
      feathers.push({
        x: kalashX + Math.cos(ang) * spd * age,
        y: kalashY + Math.sin(ang) * spd * age + 42 * age * age * vimanScale,
        rot: ang + age * (2.5 + (i % 3)),
        alpha: clamp(1 - age / 1.8),
        scale: (0.7 + (i % 3) * 0.25) * vimanScale,
      });
    }
  }

  // Scattering small birds after 2.00s
  const birds = [];
  for (let i = 0; i < 6; i++) {
    const startX = lerp(w * 0.78, w * 0.12, (t * 0.28 + i * 0.14) % 1.0);
    const startY = h * (0.20 + (i % 3) * 0.09);
    const scatterPush = hitDt > 0 ? clamp(hitDt / 1.4) * (50 + i * 18) * vimanScale : 0;
    birds.push({
      x: startX + (i % 2 === 0 ? -scatterPush : scatterPush * 0.65),
      y: startY - scatterPush * (0.4 + (i % 3) * 0.25),
      flap: Math.sin(t * (12 + i * 2) + i) * 0.85,
      scale: (0.7 + (i % 2) * 0.25) * vimanScale,
    });
  }

  return {
    t,
    hitDt,
    flash,
    viman: { x: vimanX, y: vimanY, tilt: vimanTilt, scale: vimanScale },
    kalash: { x: kalashX, y: kalashY },
    jatayu: { x: jax, y: jay, tilt: jTilt, wingFlap, flare, scale: vimanScale },
    feathers,
    birds,
  };
}

export function drawPushpakVimanPaths(ctx, v, opts = {}) {
  const {
    hullFill = '#e2a832',
    roofFill = '#c97e1c',
    goldLight = '#fde07d',
    stroke = '#2b1b0e',
    lineWidth = 3,
    doubleOutline = false,
  } = opts;

  ctx.save();
  ctx.translate(v.x, v.y);
  ctx.rotate(v.tilt);
  ctx.scale(v.scale, v.scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const drawHull = () => {
    ctx.beginPath();
    // Boat hull + swan-neck prow (right) + peacock-curl stern (left)
    ctx.moveTo(-128, -28);
    ctx.quadraticCurveTo(-152, -72, -112, -88);
    ctx.quadraticCurveTo(-124, -64, -104, -46);
    ctx.quadraticCurveTo(-84, 10, 0, 12);
    ctx.quadraticCurveTo(92, 10, 124, -36);
    // Swan-neck prow curves up-right and curls inward
    ctx.quadraticCurveTo(156, -74, 144, -108);
    ctx.quadraticCurveTo(132, -122, 118, -104);
    ctx.quadraticCurveTo(128, -82, 104, -36);
    ctx.lineTo(-96, -32);
    ctx.closePath();
  };

  drawHull();
  if (hullFill) {
    ctx.fillStyle = hullFill;
    ctx.fill();
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();

  // Pillared Mandapa Pavilion
  ctx.fillStyle = hullFill || 'transparent';
  ctx.fillRect(-58, -74, 120, 42);
  ctx.strokeRect(-58, -74, 120, 42);
  for (let px = -42; px <= 46; px += 22) {
    ctx.fillStyle = goldLight || hullFill || 'transparent';
    ctx.fillRect(px - 3, -72, 6, 38);
    ctx.strokeRect(px - 3, -72, 6, 38);
  }

  // Three-tier Shikhara Spire
  const tiers = [
    [-66, -74, 132, -20],
    [-46, -94, 92, -18],
    [-26, -112, 52, -16],
  ];
  for (const [rx, ry, rw, rh] of tiers) {
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + rw, ry);
    ctx.lineTo(rx + rw * 0.86, ry + rh);
    ctx.lineTo(rx + rw * 0.14, ry + rh);
    ctx.closePath();
    if (roofFill) {
      ctx.fillStyle = roofFill;
      ctx.fill();
    }
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }

  // Sacred Kalash Finial + Saffron Fluttering Flag
  ctx.fillStyle = goldLight || '#fff';
  ctx.beginPath();
  ctx.arc(6, -132, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(6, -141);
  ctx.lineTo(6, -164);
  ctx.stroke();
  ctx.fillStyle = '#ea580c';
  ctx.beginPath();
  ctx.moveTo(6, -162);
  ctx.lineTo(-26, -153);
  ctx.lineTo(6, -144);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (doubleOutline) {
    ctx.lineWidth = Math.max(1.2, lineWidth * 0.45);
    ctx.strokeStyle = '#faf3e3';
    drawHull();
    ctx.stroke();
  }

  ctx.restore();
}

export function drawJatayuPaths(ctx, j, opts = {}) {
  const {
    bodyFill = '#4a3222',
    wingFill = '#6b4730',
    ruffFill = '#f8f1e4',
    headFill = '#e28f8b',
    stroke = '#1f1611',
    lineWidth = 3,
  } = opts;

  ctx.save();
  ctx.translate(j.x, j.y);
  ctx.rotate(j.tilt);
  ctx.scale(j.scale, j.scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const flapY = j.wingFlap * 56;

  // Back wing
  ctx.beginPath();
  ctx.moveTo(-6, -8);
  ctx.quadraticCurveTo(38, -74 - flapY * 0.7, 94, -52 - flapY);
  ctx.quadraticCurveTo(54, -22 - flapY * 0.3, 18, 6);
  ctx.closePath();
  if (wingFill) {
    ctx.fillStyle = wingFill;
    ctx.fill();
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();

  // Swept body torso
  ctx.beginPath();
  ctx.ellipse(0, 4, 42, 20, 0.2, 0, Math.PI * 2);
  if (bodyFill) {
    ctx.fillStyle = bodyFill;
    ctx.fill();
  }
  ctx.stroke();

  // White collar ruff
  ctx.beginPath();
  ctx.ellipse(-34, 8, 13, 17, -0.25, 0, Math.PI * 2);
  if (ruffFill) {
    ctx.fillStyle = ruffFill;
    ctx.fill();
  }
  ctx.stroke();

  // Bald pink vulture head & hooked beak pointing down-left toward kalash
  ctx.beginPath();
  ctx.arc(-52, 12, 12, 0, Math.PI * 2);
  if (headFill) {
    ctx.fillStyle = headFill;
    ctx.fill();
  }
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-62, 10);
  ctx.quadraticCurveTo(-78, 12, -74, 24);
  ctx.lineTo(-59, 17);
  ctx.closePath();
  ctx.fillStyle = '#eab308';
  ctx.fill();
  ctx.stroke();

  // Sharp eye
  ctx.fillStyle = stroke;
  ctx.beginPath();
  ctx.arc(-54, 9, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Front giant flaring wing
  ctx.beginPath();
  ctx.moveTo(2, -4);
  ctx.quadraticCurveTo(-24, -84 + flapY * 0.5, 68, -76 + flapY * 0.8);
  ctx.quadraticCurveTo(36, -24 + flapY * 0.25, 14, 10);
  ctx.closePath();
  if (wingFill) {
    ctx.fillStyle = wingFill;
    ctx.fill();
  }
  ctx.stroke();

  // Talons reaching forward (pronounced on 1.7s flare -> 2.0s strike)
  const talonReach = 12 + j.flare * 18;
  ctx.lineWidth = Math.max(2, lineWidth * 0.9);
  ctx.beginPath();
  ctx.moveTo(-14, 18);
  ctx.lineTo(-28 - talonReach, 32 + talonReach * 0.45);
  ctx.moveTo(-22 - talonReach, 26 + talonReach * 0.35);
  ctx.lineTo(-34 - talonReach, 40 + talonReach * 0.45);
  ctx.stroke();

  ctx.restore();
}

export function drawBirds(ctx, birds, color, lineWidth = 2.4) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  for (const b of birds) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(b.scale, b.scale);
    const wy = b.flap * 8;
    ctx.beginPath();
    ctx.moveTo(-12, wy);
    ctx.quadraticCurveTo(-6, -7, 0, 0);
    ctx.quadraticCurveTo(6, -7, 12, wy);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

export function drawFeathers(ctx, feathers, fill, stroke) {
  for (const f of feathers) {
    if (f.alpha <= 0.02) continue;
    ctx.save();
    ctx.globalAlpha = f.alpha;
    ctx.translate(f.x, f.y);
    ctx.rotate(f.rot);
    ctx.scale(f.scale, f.scale);
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
