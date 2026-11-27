import {
  computeHitStopTime,
  computeImpactShake,
  drawPunchyLightning2D,
} from '/knowledge_reusable/punchy_vfx_and_lightning_kit.js';
import {
  clamp,
  computeShotState,
  drawBirds,
  drawFeathers,
  drawJatayuPaths,
  drawPushpakVimanPaths,
  hash01,
} from './shapes.js';

function drawCloudBank(ctx, w, h, t, fill, stroke, lineWidth = 2) {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  const shift = (t * 28) % 140;
  ctx.beginPath();
  ctx.moveTo(-40, h);
  for (let x = -40; x <= w + 120; x += 72) {
    const bump = 28 + hash01(x * 0.37) * 26;
    ctx.quadraticCurveTo(x - shift * 0.35 + 36, h * 0.77 - bump, x - shift * 0.35 + 72, h * 0.78);
  }
  ctx.lineTo(w + 80, h);
  ctx.closePath();
  ctx.fill();
  if (stroke !== 'transparent') ctx.stroke();
  ctx.restore();
}

function withPunchCamera(ctx, w, h, rawClipT, fn) {
  // Deterministic 3-frame hit-stop freeze + damped camera shake from Punchy Combat Feel Kit
  const frozenT = computeHitStopTime(rawClipT, 2.0, 0.085);
  const shake = computeImpactShake(rawClipT, 2.0, 11 * (w / 652), 0.24);
  const pose = computeShotState(frozenT, w, h);

  ctx.save();
  ctx.translate(shake.dx, shake.dy);
  fn(pose, frozenT, shake);
  ctx.restore();
}

export const STYLES = [
  {
    id: '01_lippan',
    num: '01',
    name: 'LIPPAN',
    region: 'Kutch, Gujarat',
    accent: '#f59e0b',
    draw(ctx, w, h, rawT) {
      withPunchCamera(ctx, w, h, rawT, (pose, t) => {
        // Terracotta mud-wall ground
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, '#7c3f26');
        bg.addColorStop(1, '#582816');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Raised white clay relief diamond patterns & sparkling mirror rounds
        ctx.strokeStyle = '#f8f2e8';
        ctx.lineWidth = Math.max(1.5, 2.2 * (w / 652));
        const step = 76 * (w / 652);
        for (let y = step * 0.5; y < h * 0.78; y += step) {
          for (let x = step * 0.5; x < w; x += step) {
            ctx.beginPath();
            ctx.moveTo(x, y - step * 0.32);
            ctx.lineTo(x + step * 0.32, y);
            ctx.lineTo(x, y + step * 0.32);
            ctx.lineTo(x - step * 0.32, y);
            ctx.closePath();
            ctx.globalAlpha = 0.22;
            ctx.stroke();

            // Sparkle mirror catch
            const tw = 0.35 + 0.65 * Math.pow(Math.max(0, Math.sin(t * 5.2 + x * 0.05 + y * 0.03)), 4);
            ctx.globalAlpha = tw;
            ctx.fillStyle = tw > 0.8 ? '#ffffff' : '#dbeafe';
            ctx.beginPath();
            ctx.arc(x, y, 4.5 * (w / 652), 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;

        drawCloudBank(ctx, w, h, t, '#934b2e', '#f8f2e8', 2.4 * (w / 652));
        drawPushpakVimanPaths(ctx, pose.viman, {
          hullFill: '#d99b38',
          roofFill: '#b45309',
          goldLight: '#fef3c7',
          stroke: '#fbf6ee',
          lineWidth: 3.4,
        });
        drawJatayuPaths(ctx, pose.jatayu, {
          bodyFill: '#422006',
          wingFill: '#6b3410',
          ruffFill: '#fef3c7',
          headFill: '#fb923c',
          stroke: '#fbf6ee',
          lineWidth: 3.2,
        });
        drawBirds(ctx, pose.birds, '#fbf6ee', 2.2 * (w / 652));
        drawFeathers(ctx, pose.feathers, '#fef3c7', '#7c3f26');

        // Sparkling radial mirror starburst at strike (keeps Jatayu/kalash visible inside glow)
        if (pose.flash > 0.01) {
          ctx.save();
          const rad = 64 * (w / 652);
          const rg = ctx.createRadialGradient(pose.kalash.x, pose.kalash.y, 4, pose.kalash.x, pose.kalash.y, rad);
          rg.addColorStop(0, `rgba(255, 255, 255, ${(pose.flash * 0.92).toFixed(3)})`);
          rg.addColorStop(0.55, `rgba(254, 240, 138, ${(pose.flash * 0.48).toFixed(3)})`);
          rg.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(pose.kalash.x, pose.kalash.y, rad, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = `rgba(255, 255, 255, ${(pose.flash * 0.95).toFixed(3)})`;
          ctx.lineWidth = 2.6 * (w / 652);
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(pose.kalash.x + Math.cos(a) * 10 * (w / 652), pose.kalash.y + Math.sin(a) * 10 * (w / 652));
            ctx.lineTo(pose.kalash.x + Math.cos(a) * rad * 0.85, pose.kalash.y + Math.sin(a) * rad * 0.85);
            ctx.stroke();
          }
          ctx.restore();
        }
      });
    },
  },
  {
    id: '02_madhubani',
    num: '02',
    name: 'MADHUBANI',
    region: 'Mithila, Bihar',
    accent: '#ef4444',
    draw(ctx, w, h, rawT) {
      withPunchCamera(ctx, w, h, rawT, (pose, t) => {
        ctx.fillStyle = '#f3e6cb';
        ctx.fillRect(0, 0, w, h);

        // Rayed Mithila sun top-left
        const sx = w * 0.19;
        const sy = h * 0.16;
        ctx.save();
        ctx.fillStyle = '#e5a01d';
        ctx.strokeStyle = '#1d1612';
        ctx.lineWidth = 2.2 * (w / 652);
        ctx.beginPath();
        ctx.arc(sx, sy, 42 * (w / 652), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + t * 0.2;
          ctx.beginPath();
          ctx.moveTo(sx + Math.cos(a) * 46 * (w / 652), sy + Math.sin(a) * 46 * (w / 652));
          ctx.lineTo(sx + Math.cos(a) * 66 * (w / 652), sy + Math.sin(a) * 66 * (w / 652));
          ctx.stroke();
        }
        ctx.restore();

        drawCloudBank(ctx, w, h, t, '#357233', '#1d1612', 2.6 * (w / 652));
        drawPushpakVimanPaths(ctx, pose.viman, {
          hullFill: '#d93822',
          roofFill: '#e5a01d',
          goldLight: '#fef08a',
          stroke: '#1d1612',
          lineWidth: 3.4,
          doubleOutline: true,
        });
        drawJatayuPaths(ctx, pose.jatayu, {
          bodyFill: '#243d72',
          wingFill: '#357233',
          ruffFill: '#f3e6cb',
          headFill: '#d93822',
          stroke: '#1d1612',
          lineWidth: 3.2,
        });
        drawBirds(ctx, pose.birds, '#1d1612', 2.4 * (w / 652));
        drawFeathers(ctx, pose.feathers, '#e5a01d', '#1d1612');

        // Red border lined with yellow triangles (Kachni signature)
        const bw = 18 * (w / 652);
        ctx.strokeStyle = '#c8281d';
        ctx.lineWidth = bw;
        ctx.strokeRect(bw * 0.5, bw * 0.5, w - bw, h - bw);
        ctx.fillStyle = '#facc15';
        const triStep = 28 * (w / 652);
        for (let x = bw; x < w - bw; x += triStep) {
          ctx.beginPath();
          ctx.moveTo(x, bw);
          ctx.lineTo(x + triStep * 0.5, bw * 1.9);
          ctx.lineTo(x + triStep, bw);
          ctx.fill();
        }

        // Folk vermilion & turmeric starburst on strike
        if (pose.flash > 0.01) {
          ctx.save();
          ctx.globalAlpha = pose.flash;
          ctx.fillStyle = pose.flash > 0.5 ? '#dc2626' : '#facc15';
          ctx.beginPath();
          for (let i = 0; i < 16; i++) {
            const r = (i % 2 === 0 ? 74 : 26) * (w / 652) * pose.flash;
            const a = (i / 16) * Math.PI * 2;
            const px = pose.kalash.x + Math.cos(a) * r;
            const py = pose.kalash.y + Math.sin(a) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      });
    },
  },
  {
    id: '03_shadow_puppet',
    num: '03',
    name: 'SHADOW PUPPET',
    region: 'Andhra Pradesh',
    accent: '#fb923c',
    draw(ctx, w, h, rawT) {
      withPunchCamera(ctx, w, h, rawT, (pose, t) => {
        // Flickering backlit cotton screen (strictly a pure function of t)
        const flicker = 0.88 + 0.12 * Math.sin(t * 23.0) * Math.cos(t * 11.0);
        const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.45, h * 0.72);
        bg.addColorStop(0, `rgba(255, 224, 155, ${flicker})`);
        bg.addColorStop(1, `rgba(176, 94, 34, ${flicker})`);
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        drawCloudBank(ctx, w, h, t, '#4f2113', '#1f0c06', 2 * (w / 652));

        // Vertical bamboo puppet control rods to bottom edge
        ctx.strokeStyle = '#1f0c06';
        ctx.lineWidth = 3.2 * (w / 652);
        ctx.beginPath();
        ctx.moveTo(pose.viman.x - 50 * pose.viman.scale, pose.viman.y);
        ctx.lineTo(pose.viman.x - 50 * pose.viman.scale, h);
        ctx.moveTo(pose.viman.x + 50 * pose.viman.scale, pose.viman.y);
        ctx.lineTo(pose.viman.x + 50 * pose.viman.scale, h);
        ctx.moveTo(pose.jatayu.x, pose.jatayu.y + 20 * pose.jatayu.scale);
        ctx.lineTo(pose.jatayu.x, h);
        ctx.stroke();

        // Translucent dyed leather silhouettes
        ctx.globalAlpha = 0.88;
        drawPushpakVimanPaths(ctx, pose.viman, {
          hullFill: '#9a3412',
          roofFill: '#7f1d1d',
          goldLight: '#f59e0b',
          stroke: '#1c0b06',
          lineWidth: 3.4,
        });
        drawJatayuPaths(ctx, pose.jatayu, {
          bodyFill: '#7c2d12',
          wingFill: '#991b1b',
          ruffFill: '#f59e0b',
          headFill: '#ea580c',
          stroke: '#1c0b06',
          lineWidth: 3.2,
        });
        ctx.globalAlpha = 1;
        drawBirds(ctx, pose.birds, '#1c0b06', 2.4 * (w / 652));

        // Lamp flare flash on strike
        if (pose.flash > 0.01) {
          ctx.save();
          const lg = ctx.createRadialGradient(pose.kalash.x, pose.kalash.y, 6, pose.kalash.x, pose.kalash.y, 180 * (w / 652));
          lg.addColorStop(0, `rgba(255, 252, 230, ${pose.flash})`);
          lg.addColorStop(1, 'rgba(255, 190, 80, 0)');
          ctx.fillStyle = lg;
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        }
      });
    },
  },
  {
    id: '04_warli',
    num: '04',
    name: 'WARLI',
    region: 'Maharashtra',
    accent: '#fef3c7',
    draw(ctx, w, h, rawT) {
      withPunchCamera(ctx, w, h, rawT, (pose, t) => {
        // Stepped 8 fps hand-drawn wobble clock
        const tWob = Math.floor(t * 8) / 8;
        const jx = (hash01(tWob * 13) - 0.5) * 3.0 * (w / 652);
        const jy = (hash01(tWob * 29) - 0.5) * 3.0 * (w / 652);

        ctx.fillStyle = '#6f3620';
        ctx.fillRect(0, 0, w, h);

        ctx.save();
        ctx.translate(jx, jy);

        // White triangle-chain border & scallop mud clouds
        ctx.strokeStyle = '#f7efe3';
        ctx.fillStyle = '#f7efe3';
        ctx.lineWidth = 2.6 * (w / 652);
        drawCloudBank(ctx, w, h, tWob, 'transparent', '#f7efe3', 2.8 * (w / 652));

        drawPushpakVimanPaths(ctx, pose.viman, {
          hullFill: 'transparent',
          roofFill: 'transparent',
          goldLight: '#f7efe3',
          stroke: '#f7efe3',
          lineWidth: 3.4,
        });
        drawJatayuPaths(ctx, pose.jatayu, {
          bodyFill: '#f7efe3',
          wingFill: 'transparent',
          ruffFill: '#f7efe3',
          headFill: '#f7efe3',
          stroke: '#f7efe3',
          lineWidth: 3.0,
        });
        drawBirds(ctx, pose.birds, '#f7efe3', 2.5 * (w / 652));

        // Concentric dotted rings at 2.00s strike
        if (pose.hitDt > 0 && pose.hitDt < 1.2) {
          ctx.save();
          ctx.setLineDash([4 * (w / 652), 8 * (w / 652)]);
          ctx.globalAlpha = clamp(1 - pose.hitDt / 1.1);
          for (let r = 1; r <= 3; r++) {
            ctx.beginPath();
            ctx.arc(pose.kalash.x, pose.kalash.y, (18 + pose.hitDt * 120 * r * 0.45) * (w / 652), 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }
        ctx.restore();
      });
    },
  },
  {
    id: '05_anime_cel',
    num: '05',
    name: 'ANIME CEL',
    region: 'Sakuga + 2D Lightning',
    accent: '#38bdf8',
    draw(ctx, w, h, rawT) {
      withPunchCamera(ctx, w, h, rawT, (pose, t) => {
        const hitDt = rawT - 2.0;
        // 3 B/W impact frames (0..0.125s @ 24fps) -> 1 crimson frame (0.125..0.17s)
        const isBWImpact = hitDt >= 0 && hitDt < 0.11;
        const isRedImpact = hitDt >= 0.11 && hitDt < 0.16;

        if (isBWImpact) {
          ctx.fillStyle = Math.floor(hitDt * 24) % 2 === 0 ? '#09090b' : '#fafafa';
          ctx.fillRect(0, 0, w, h);
        } else if (isRedImpact) {
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(0, 0, w, h);
        } else {
          const sky = ctx.createLinearGradient(0, 0, 0, h);
          sky.addColorStop(0, '#0284c7');
          sky.addColorStop(0.65, '#38bdf8');
          sky.addColorStop(1, '#bae6fd');
          ctx.fillStyle = sky;
          ctx.fillRect(0, 0, w, h);
        }

        // Dive speed lines during approach (1.1..2.0s)
        if (t > 1.0 && t <= 2.15) {
          ctx.save();
          ctx.strokeStyle = isBWImpact ? '#38bdf8' : 'rgba(255,255,255,0.45)';
          ctx.lineWidth = 2.4 * (w / 652);
          for (let i = 0; i < 16; i++) {
            const offset = i * 52 * (w / 652);
            ctx.beginPath();
            ctx.moveTo(w + offset * 0.2, offset);
            ctx.lineTo(offset * 0.3, h * 0.8 + offset * 0.25);
            ctx.stroke();
          }
          ctx.restore();
        }

        drawCloudBank(ctx, w, h, t, isBWImpact ? '#09090b' : '#ffffff', '#0f172a', 2.8 * (w / 652));
        drawPushpakVimanPaths(ctx, pose.viman, {
          hullFill: pose.flash > 0.45 ? '#ffffff' : '#f59e0b',
          roofFill: pose.flash > 0.45 ? '#ffffff' : '#ea580c',
          goldLight: '#fef08a',
          stroke: '#09090b',
          lineWidth: 3.8,
        });
        drawJatayuPaths(ctx, pose.jatayu, {
          bodyFill: '#1e293b',
          wingFill: '#334155',
          ruffFill: '#ffffff',
          headFill: '#fb7185',
          stroke: '#09090b',
          lineWidth: 3.6,
        });
        drawBirds(ctx, pose.birds, '#09090b', 2.5 * (w / 652));
        drawFeathers(ctx, pose.feathers, '#ffffff', '#09090b');

        // Apply ingested 7-Step 2D Lightning Kit + impact shockwave ring!
        drawPunchyLightning2D(ctx, w * 0.16, h * 0.08, pose.kalash.x, pose.kalash.y, rawT, {
          startSec: 1.98,
          durationSec: 0.34,
          glowColor: '#38bdf8',
          innerColor: '#bae6fd',
          jaggedAmp: 38 * (w / 652),
        });
        if (pose.hitDt >= 0 && pose.hitDt < 0.45) {
          ctx.save();
          ctx.strokeStyle = `rgba(255, 255, 255, ${clamp(1 - pose.hitDt / 0.42)})`;
          ctx.lineWidth = 3.5 * (w / 652);
          ctx.beginPath();
          ctx.arc(pose.kalash.x, pose.kalash.y, (18 + pose.hitDt * 240) * (w / 652), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      });
    },
  },
  {
    id: '06_blueprint',
    num: '06',
    name: 'BLUEPRINT',
    region: 'Engineering Cyanotype',
    accent: '#93c5fd',
    draw(ctx, w, h, rawT) {
      withPunchCamera(ctx, w, h, rawT, (pose, t) => {
        ctx.fillStyle = '#0f386e';
        ctx.fillRect(0, 0, w, h);

        // Engineering grid
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
        ctx.lineWidth = 1;
        const gStep = 36 * (w / 652);
        for (let x = 0; x < w; x += gStep) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }
        for (let y = 0; y < h; y += gStep) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }

        // Dashed flight trajectory arc
        ctx.save();
        ctx.setLineDash([7 * (w / 652), 7 * (w / 652)]);
        ctx.strokeStyle = '#93c5fd';
        ctx.lineWidth = 2 * (w / 652);
        ctx.beginPath();
        ctx.moveTo(w * 0.88, h * 0.12);
        ctx.quadraticCurveTo(w * 0.62, h * 0.28, pose.kalash.x, pose.kalash.y);
        ctx.stroke();
        ctx.restore();

        drawCloudBank(ctx, w, h, t, 'transparent', 'rgba(255,255,255,0.55)', 1.8 * (w / 652));
        drawPushpakVimanPaths(ctx, pose.viman, {
          hullFill: 'transparent',
          roofFill: 'transparent',
          goldLight: 'transparent',
          stroke: '#ffffff',
          lineWidth: 2.6,
        });
        drawJatayuPaths(ctx, pose.jatayu, {
          bodyFill: 'transparent',
          wingFill: 'transparent',
          ruffFill: 'transparent',
          headFill: 'transparent',
          stroke: '#ffffff',
          lineWidth: 2.6,
        });
        drawBirds(ctx, pose.birds, '#bae6fd', 2.0 * (w / 652));

        // Technical reticle + T+2.00s status flip
        const struck = rawT >= 2.0;
        ctx.save();
        ctx.strokeStyle = struck ? '#f87171' : '#fde047';
        ctx.lineWidth = 2.4 * (w / 652);
        const rx = pose.kalash.x;
        const ry = pose.kalash.y;
        ctx.beginPath();
        ctx.arc(rx, ry, 28 * (w / 652), 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = `700 ${Math.round(16 * (w / 652))}px Consolas, monospace`;
        ctx.fillStyle = struck ? '#fca5a5' : '#fef08a';
        ctx.fillText(struck ? 'IMPACT T+2.00s' : 'TARGET LOCK', rx + 34 * (w / 652), ry - 6);
        ctx.fillStyle = '#bae6fd';
        ctx.fillText('L = 21.6m · KALASH', 28 * (w / 652), h * 0.16);
        ctx.restore();
      });
    },
  },
  {
    id: '07_pichwai',
    num: '07',
    name: 'PICHWAI',
    region: 'Nathdwara, Rajasthan',
    accent: '#fbbf24',
    draw(ctx, w, h, rawT) {
      withPunchCamera(ctx, w, h, rawT, (pose, t) => {
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, '#0f1742');
        bg.addColorStop(0.7, '#1b2b6b');
        bg.addColorStop(1, '#102447');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Burnished gold scroll cloud arcs
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
        ctx.lineWidth = 2.4 * (w / 652);
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.arc(w * (0.2 + i * 0.22), h * 0.24 + (i % 2) * 30, 48 * (w / 652), Math.PI, 0);
          ctx.stroke();
        }

        drawCloudBank(ctx, w, h, t, '#162d59', '#fbbf24', 2.2 * (w / 652));

        // Blooming pink lotuses in foreground pond (safely above End-Grid footer label)
        const bloom = 0.55 + 0.45 * clamp(rawT / 2.2);
        for (let i = 0; i < 4; i++) {
          const lx = w * (0.16 + i * 0.23);
          const ly = h * 0.76;
          ctx.save();
          ctx.translate(lx, ly);
          ctx.scale(bloom * (w / 652), bloom * (w / 652));
          ctx.fillStyle = '#f472b6';
          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 1.8;
          for (let p = -1; p <= 1; p++) {
            ctx.beginPath();
            ctx.ellipse(p * 12, 0, 12, 22, p * 0.38, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        }

        drawPushpakVimanPaths(ctx, pose.viman, {
          hullFill: '#eab308',
          roofFill: '#ca8a04',
          goldLight: '#fef9c3',
          stroke: '#fef08a',
          lineWidth: 3.2,
        });
        drawJatayuPaths(ctx, pose.jatayu, {
          bodyFill: '#475569',
          wingFill: '#64748b',
          ruffFill: '#fef3c7',
          headFill: '#fda4af',
          stroke: '#fde68a',
          lineWidth: 3.0,
        });
        drawBirds(ctx, pose.birds, '#fde68a', 2.2 * (w / 652));
        drawFeathers(ctx, pose.feathers, '#fef08a', '#b45309');

        if (pose.flash > 0.01) {
          ctx.save();
          ctx.strokeStyle = `rgba(253, 224, 71, ${pose.flash})`;
          ctx.lineWidth = 4 * (w / 652);
          ctx.beginPath();
          ctx.arc(pose.kalash.x, pose.kalash.y, 75 * (w / 652) * (1 - pose.flash * 0.4), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      });
    },
  },
  {
    id: '08_tanjore',
    num: '08',
    name: 'TANJORE',
    region: 'Tamil Nadu',
    accent: '#fde047',
    draw(ctx, w, h, rawT) {
      withPunchCamera(ctx, w, h, rawT, (pose, t) => {
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, '#4c0519');
        bg.addColorStop(0.65, '#881337');
        bg.addColorStop(1, '#064e3b');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Ornate Tanjore raised gold mandapa arch & embedded cabochon ruby/emerald gems
        const s = w / 652;
        ctx.save();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 10 * s;
        ctx.strokeRect(14 * s, 14 * s, w - 28 * s, h - 28 * s);
        for (let i = 0; i < 7; i++) {
          const gx = w * (0.14 + i * 0.12);
          ctx.fillStyle = i % 2 === 0 ? '#ef4444' : '#10b981';
          ctx.beginPath();
          ctx.arc(gx, 28 * s, 7 * s, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2 * s;
          ctx.stroke();
        }
        ctx.restore();

        drawCloudBank(ctx, w, h, t, '#065f46', '#facc15', 2.4 * s);
        drawPushpakVimanPaths(ctx, pose.viman, {
          hullFill: '#fbbf24',
          roofFill: '#d97706',
          goldLight: '#fef9c3',
          stroke: '#78350f',
          lineWidth: 3.4,
        });
        drawJatayuPaths(ctx, pose.jatayu, {
          bodyFill: '#78350f',
          wingFill: '#b45309',
          ruffFill: '#fef9c3',
          headFill: '#fb7185',
          stroke: '#fef08a',
          lineWidth: 3.2,
        });
        drawBirds(ctx, pose.birds, '#fef08a', 2.4 * s);
        drawFeathers(ctx, pose.feathers, '#fde047', '#78350f');

        // Gold rays at strike + diagonal specular gold sweep across entire frame
        if (pose.flash > 0.01) {
          ctx.save();
          ctx.strokeStyle = `rgba(254, 240, 138, ${pose.flash})`;
          ctx.lineWidth = 3 * s;
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(pose.kalash.x, pose.kalash.y);
            ctx.lineTo(pose.kalash.x + Math.cos(a) * 140 * s, pose.kalash.y + Math.sin(a) * 140 * s);
            ctx.stroke();
          }
          ctx.restore();
        }

        const sweepX = ((t * 360) % (w + 300)) - 150;
        const sg = ctx.createLinearGradient(sweepX - 80, 0, sweepX + 80, h);
        sg.addColorStop(0, 'rgba(254, 249, 195, 0)');
        sg.addColorStop(0.5, 'rgba(254, 249, 195, 0.22)');
        sg.addColorStop(1, 'rgba(254, 249, 195, 0)');
        ctx.fillStyle = sg;
        ctx.fillRect(0, 0, w, h);
      });
    },
  },
];
