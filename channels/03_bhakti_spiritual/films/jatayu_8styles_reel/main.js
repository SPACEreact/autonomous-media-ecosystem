import { drawPunchyLightning2D } from '/knowledge_reusable/punchy_vfx_and_lightning_kit.js';
import { clamp, computeShotState, drawJatayuPaths, drawPushpakVimanPaths } from './shapes.js';
import { STYLES } from './styles.js';

const W = 720;
const H = 1280;
const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');

let CAP_DATA = {
  total: 32.42,
  words: [],
  card_windows: STYLES.map((_, i) => [10.25 + i * 2.0, 10.25 + (i + 1) * 2.0]),
  end_grid_start: 27.55,
};

function roundRectPath(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCreamBackdrop(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#17110d');
  g.addColorStop(0.5, '#1f1712');
  g.addColorStop(1, '#120d0a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient warm sparks
  ctx.save();
  for (let i = 0; i < 18; i++) {
    const px = ((i * 89 + t * 22) % W);
    const py = ((i * 137 - t * 34 + H) % H);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
    ctx.fillRect(px, py, 3, 3);
  }
  ctx.restore();
}

function drawTitleSlide(t) {
  const titleEnd = CAP_DATA.card_windows?.[0]?.[0] || 10.25;
  const p = clamp(t / 0.45);
  const heroT = clamp(t / titleEnd) * 4.2;
  ctx.save();
  ctx.globalAlpha = p;

  ctx.textAlign = 'center';
  ctx.font = '700 20px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('RAMAYANA · ARANYA KANDA', W * 0.5, 230);

  ctx.font = '900 58px Georgia, serif';
  ctx.fillStyle = '#faf3e3';
  ctx.fillText('8 ART STYLES', W * 0.5, 304);

  ctx.font = '800 34px Georgia, serif';
  ctx.fillStyle = '#f59e0b';
  ctx.fillText('JATAYU × PUSHPAK VIMAN', W * 0.5, 362);

  // Full animated hero beat preview inside gold frame while VO introduces the premise
  ctx.save();
  const boxX = 64;
  const boxY = 415;
  const boxW = 592;
  const boxH = 510;
  roundRectPath(boxX, boxY, boxW, boxH, 24);
  ctx.fillStyle = '#241913';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#d99b38';
  ctx.stroke();

  ctx.clip();
  ctx.translate(boxX, boxY);
  const previewPose = computeShotState(heroT, boxW, boxH);
  drawPushpakVimanPaths(ctx, previewPose.viman, {
    hullFill: '#eab308',
    roofFill: '#b45309',
    goldLight: '#fef08a',
    stroke: '#faf3e3',
    lineWidth: 3.2,
  });
  drawJatayuPaths(ctx, previewPose.jatayu, {
    bodyFill: '#5c3d28',
    wingFill: '#8c5a37',
    ruffFill: '#fef3c7',
    headFill: '#fb7185',
    stroke: '#faf3e3',
    lineWidth: 3.0,
  });
  drawPunchyLightning2D(ctx, boxW * 0.22, 40, previewPose.kalash.x, previewPose.kalash.y, heroT, {
    startSec: 1.98,
    durationSec: 0.45,
    glowColor: '#f59e0b',
    innerColor: '#fef08a',
  });
  ctx.restore();

  ctx.font = '600 22px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#d6c8b2';
  ctx.fillText('ONE HERO SHOT · EIGHT INSPIRED ART FORMS', W * 0.5, 982);
  ctx.restore();
}

function drawStyleCardStage(t, idx, win) {
  const [startT, endT] = win;
  const winDur = Math.max(0.5, endT - startT);
  const localT = clamp(t - startT, 0, winDur);
  const localFrac = localT / winDur;
  const style = STYLES[idx];

  // Stretch [1.05s .. 2.95s] cleanly across card duration so 2.00s strike hits dead center of spoken card!
  const tClip = 1.05 + localFrac * 1.9;

  // Header strip inside safe zone (y = 58..154)
  ctx.save();
  ctx.textAlign = 'left';
  ctx.font = '800 18px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#d6c8b2';
  ctx.fillText('8 INSPIRED ART STYLES', 42, 82);

  ctx.textAlign = 'right';
  ctx.fillStyle = style.accent;
  ctx.fillText(`${style.num} / 0${STYLES.length}`, W - 42, 82);

  ctx.textAlign = 'left';
  ctx.font = '900 38px Georgia, serif';
  ctx.fillStyle = '#faf3e3';
  ctx.fillText(style.name, 42, 134);

  ctx.textAlign = 'right';
  ctx.font = '700 20px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(style.region.toUpperCase(), W - 42, 132);

  const barX = 42;
  const barY = 154;
  const barW = W - 84;
  ctx.fillStyle = 'rgba(250, 243, 227, 0.14)';
  roundRectPath(barX, barY, barW, 8, 4);
  ctx.fill();
  ctx.fillStyle = style.accent;
  roundRectPath(barX, barY, barW * ((idx + localFrac) / STYLES.length), 8, 4);
  ctx.fill();
  ctx.restore();

  const cardX = 36;
  const cardY = 184;
  const cardW = 648;
  const cardH = 836;

  const wipe = clamp(localT / 0.14);
  ctx.save();
  roundRectPath(cardX, cardY, cardW, cardH, 24);
  ctx.clip();

  if (idx > 0 && wipe < 1) {
    ctx.save();
    ctx.translate(cardX, cardY);
    STYLES[idx - 1].draw(ctx, cardW, cardH, 2.95);
    ctx.restore();
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(cardX, cardY, cardW * wipe, cardH);
  ctx.clip();
  ctx.translate(cardX, cardY);
  style.draw(ctx, cardW, cardH, tClip);
  ctx.restore();
  ctx.restore();

  ctx.save();
  roundRectPath(cardX, cardY, cardW, cardH, 24);
  ctx.lineWidth = 4;
  ctx.strokeStyle = style.accent;
  ctx.stroke();
  ctx.restore();
}

function drawEndGrid(t) {
  const endStart = CAP_DATA.end_grid_start || 27.55;
  const localT = Math.max(0, t - endStart);
  const tClip = 2.02 + Math.min(0.6, localT * 0.25);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '800 18px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('ALL 8 INSPIRED ART STYLES · SAVE & COMPARE', W * 0.5, 84);

  ctx.font = '900 34px Georgia, serif';
  ctx.fillStyle = '#faf3e3';
  ctx.fillText('WHICH STYLE FITS BEST?', W * 0.5, 130);
  ctx.restore();

  // 2x4 Grid inside safe area (y = 158..1048)
  const cols = 2;
  const rows = 4;
  const padX = 40;
  const gapX = 16;
  const gapY = 16;
  const cellW = (W - padX * 2 - gapX) / cols;
  const cellH = 206;
  const startY = 162;

  for (let i = 0; i < STYLES.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = padX + col * (cellW + gapX);
    const cy = startY + row * (cellH + gapY);
    const st = STYLES[i];

    ctx.save();
    roundRectPath(cx, cy, cellW, cellH, 16);
    ctx.clip();
    ctx.translate(cx, cy);
    st.draw(ctx, cellW, cellH, tClip);

    // Corner label badge inside cell
    ctx.fillStyle = 'rgba(11, 10, 9, 0.84)';
    ctx.fillRect(0, cellH - 36, cellW, 36);
    ctx.textAlign = 'left';
    ctx.font = '800 15px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#faf3e3';
    ctx.fillText(`${st.num} · ${st.name}`, 12, cellH - 13);
    ctx.textAlign = 'right';
    ctx.font = '600 13px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = st.accent;
    ctx.fillText(st.region.split(',')[0], cellW - 12, cellH - 13);
    ctx.restore();

    ctx.save();
    roundRectPath(cx, cy, cellW, cellH, 16);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = st.accent;
    ctx.stroke();
    ctx.restore();
  }
}

function drawCaptionsAndAttribution(t) {
  const words = CAP_DATA.words || [];
  let activeIdx = -1;
  for (let i = 0; i < words.length; i++) {
    if (t >= words[i].start && t <= words[i].end + 0.14) {
      activeIdx = i;
      break;
    }
  }
  if (activeIdx === -1) {
    for (let i = words.length - 1; i >= 0; i--) {
      if (t >= words[i].start && t - words[i].end < 0.75) {
        activeIdx = i;
        break;
      }
    }
  }

  if (activeIdx !== -1) {
    const chunkSize = 4;
    const chunkStart = Math.floor(activeIdx / chunkSize) * chunkSize;
    const chunk = words.slice(chunkStart, chunkStart + chunkSize);

    ctx.save();
    ctx.font = '900 30px "Segoe UI", Arial, sans-serif';
    const cleanTokens = chunk.map((w) => w.word.toUpperCase());
    const widths = cleanTokens.map((tok) => ctx.measureText(tok).width);
    const spaceW = 13;
    const totalW = widths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, widths.length - 1);

    const pillW = Math.min(W - 64, totalW + 48);
    const pillH = 64;
    const pillX = (W - pillW) * 0.5;
    const pillY = 1096;

    ctx.fillStyle = 'rgba(11, 10, 9, 0.88)';
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 2;
    roundRectPath(pillX, pillY, pillW, pillH, 16);
    ctx.fill();
    ctx.stroke();

    let curX = (W - totalW) * 0.5;
    const textY = pillY + 43;
    ctx.textAlign = 'left';
    for (let i = 0; i < chunk.length; i++) {
      ctx.fillStyle = chunkStart + i === activeIdx ? '#fbbf24' : '#faf3e3';
      ctx.fillText(cleanTokens[i], curX, textY);
      curX += widths[i] + spaceW;
    }
    ctx.restore();
  }

  // Respectful artisan attribution footer (per 10 Indian Art Styles Part 2 guardrail)
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '600 14px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = 'rgba(214, 200, 178, 0.65)';
  ctx.fillText('Digital animation inspired by traditional Indian folk & anime art forms', W * 0.5, 1218);
  ctx.restore();
}

window.renderAt = function renderAt(tSec) {
  const total = Math.max(20.5, CAP_DATA.total || 32.42);
  const t = clamp(tSec, 0, total);
  const windows = CAP_DATA.card_windows || [];
  const cardsStart = windows[0]?.[0] ?? 10.25;
  const endStart = CAP_DATA.end_grid_start ?? 27.55;

  ctx.clearRect(0, 0, W, H);
  drawCreamBackdrop(t);

  if (t < cardsStart) {
    drawTitleSlide(t);
  } else if (t < endStart) {
    let idx = windows.findIndex(([s, e]) => t >= s && t < e);
    if (idx === -1) idx = STYLES.length - 1;
    drawStyleCardStage(t, idx, windows[idx] || [cardsStart, endStart]);
  } else {
    drawEndGrid(t);
  }

  drawCaptionsAndAttribution(t);
};

async function init() {
  try {
    const resp = await fetch('captions_data.json');
    if (resp.ok) {
      CAP_DATA = await resp.json();
    }
  } catch (_e) {
    // Fallback cleanly
  }
  window.renderAt(0);
  window.__ready = true;
}

init();
