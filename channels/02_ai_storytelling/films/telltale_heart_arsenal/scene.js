(() => {
  'use strict';

  const W = 720;
  const H = 1280;
  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  const rc = window.rough.canvas(canvas);

  const P = {
    bgDark: '#0b0a09',
    bgWarm: '#18130f',
    wall: '#14110f',
    moonCool: '#9bb1c9',
    moonSoft: 'rgba(155, 177, 201, 0.16)',
    parchment: '#f3e7cf',
    parchmentDim: '#b9aa90',
    amber: '#e79b38',
    amberBright: '#ffca6b',
    irisBlue: '#9ac6d8',
    crimson: '#cf2637',
    crimsonGlow: 'rgba(207, 38, 55, 0.34)',
    inkBlack: '#060505',
  };

  let CAP_DATA = { total: 22.0, words: [] };

  // GSAP-driven deterministic scene state
  const S = {
    camZoom: 1.0,
    camX: 0,
    camY: 0,
    moonAlpha: 0.7,
    shutterOpen: 0.0,
    beamIntensity: 0.0,
    narratorLean: 0.0,
    armRaise: 0.0,
    trembleAmp: 0.25,
    eyeReveal: 0.0,
    eyeScale: 0.7,
    boardLift: 0.0,
    crimsonWash: 0.0,
    titleFade: 1.0,
    endCardAlpha: 0.0,
  };

  function hash01(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  function buildTimeline(total) {
    const tl = window.gsap.timeline({ paused: true });
    // Act 1 (0 -> 34%): Creeping shadow, slight push-in, lantern poised
    tl.to(S, { camZoom: 1.06, camY: -14, moonAlpha: 0.92, narratorLean: 0.55, armRaise: 0.35, duration: total * 0.32, ease: 'power1.inOut' }, 0);
    tl.to(S, { titleFade: 0.0, duration: total * 0.10, ease: 'power2.out' }, total * 0.20);

    // Act 2 (34% -> 67%): Shutter snaps open, amber beam hits pale vulture eye
    tl.to(S, {
      shutterOpen: 1.0,
      beamIntensity: 1.0,
      armRaise: 0.85,
      narratorLean: 0.95,
      camZoom: 1.14,
      camX: -18,
      camY: -28,
      duration: total * 0.12,
      ease: 'power3.out',
    }, total * 0.33);
    tl.to(S, { eyeReveal: 1.0, eyeScale: 1.0, trembleAmp: 0.55, duration: total * 0.22, ease: 'power2.out' }, total * 0.38);

    // Act 3 (67% -> 100%): Floorboard pulse + Sakuga bursts + Crimson terror + End card
    tl.to(S, {
      eyeReveal: 0.18,
      beamIntensity: 0.42,
      boardLift: 1.0,
      crimsonWash: 1.0,
      trembleAmp: 1.0,
      camZoom: 1.24,
      camX: 0,
      camY: 22,
      duration: total * 0.22,
      ease: 'power2.inOut',
    }, total * 0.66);
    tl.to(S, { endCardAlpha: 1.0, duration: total * 0.11, ease: 'power2.out' }, total * 0.87);

    // Keep timeline exact length
    tl.to({}, { duration: 0.01 }, total);
    return tl;
  }

  let timeline = null;

  function drawBackground(t, beat) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#090809');
    grad.addColorStop(0.55, '#15110e');
    grad.addColorStop(1, '#0c0908');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle heartbeat crimson wall vignette in Act 3
    const crim = S.crimsonWash * (0.28 + 0.52 * beat);
    if (crim > 0.01) {
      const rg = ctx.createRadialGradient(W * 0.5, H * 0.64, 40, W * 0.5, H * 0.64, 580);
      rg.addColorStop(0, `rgba(207, 38, 55, ${(crim * 0.50).toFixed(3)})`);
      rg.addColorStop(1, 'rgba(11, 10, 9, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, H);
    }

    // Moonlit Gothic Window (Rough.js with fixed seeds)
    ctx.save();
    ctx.globalAlpha = S.moonAlpha;
    const winX = 448;
    const winY = 205;
    const winW = 190;
    const winH = 295;

    // Moonlight pane glow
    const mg = ctx.createLinearGradient(winX, winY, winX, winY + winH);
    mg.addColorStop(0, 'rgba(165, 192, 220, 0.28)');
    mg.addColorStop(1, 'rgba(110, 138, 168, 0.08)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.moveTo(winX, winY + winH);
    ctx.lineTo(winX, winY + 95);
    ctx.quadraticCurveTo(winX + winW * 0.5, winY - 25, winX + winW, winY + 95);
    ctx.lineTo(winX + winW, winY + winH);
    ctx.closePath();
    ctx.fill();

    // Diagonal moonlight beam on floor
    ctx.fillStyle = 'rgba(155, 177, 201, 0.08)';
    ctx.beginPath();
    ctx.moveTo(winX, winY + winH);
    ctx.lineTo(winX + winW, winY + winH);
    ctx.lineTo(290, 975);
    ctx.lineTo(65, 975);
    ctx.closePath();
    ctx.fill();

    // Rough.js window frame & mullions
    rc.rectangle(winX, winY + 90, winW, winH - 90, {
      seed: 101,
      roughness: 1.5,
      stroke: '#6c7987',
      strokeWidth: 2.6,
    });
    rc.arc(winX + winW * 0.5, winY + 92, winW, 180, Math.PI, Math.PI * 2, false, {
      seed: 102,
      roughness: 1.4,
      stroke: '#6c7987',
      strokeWidth: 2.6,
    });
    rc.line(winX + winW * 0.5, winY + 6, winX + winW * 0.5, winY + winH, {
      seed: 103,
      roughness: 1.2,
      stroke: '#4f5a66',
      strokeWidth: 2.2,
    });
    rc.line(winX, winY + 195, winX + winW, winY + 195, {
      seed: 104,
      roughness: 1.2,
      stroke: '#4f5a66',
      strokeWidth: 2.2,
    });
    ctx.restore();

    // Victorian Bedhead Silhouette on Right (Act 1-2 anchor)
    ctx.save();
    ctx.globalAlpha = 0.85;
    rc.rectangle(480, 620, 210, 265, {
      seed: 109,
      roughness: 1.8,
      stroke: '#3a3029',
      strokeWidth: 2.8,
      fill: '#110d0b',
      fillStyle: 'hachure',
      hachureAngle: -35,
      hachureGap: 10,
    });
    rc.circle(492, 608, 26, {
      seed: 110,
      roughness: 1.2,
      stroke: '#4a3d33',
      strokeWidth: 2.4,
      fill: '#1b1511',
      fillStyle: 'solid',
    });
    ctx.restore();

    // Floorboards horizon & receding planks
    const floorY = 825;
    ctx.fillStyle = '#0e0b09';
    ctx.fillRect(0, floorY, W, H - floorY);
    rc.line(0, floorY, W, floorY, {
      seed: 111,
      roughness: 1.5,
      stroke: '#4a3b2f',
      strokeWidth: 2.5,
    });

    for (let i = -3; i <= 3; i++) {
      const topX = W * 0.5 + i * 75;
      const botX = W * 0.5 + i * 215;
      rc.line(topX, floorY, botX, H, {
        seed: 120 + i + 5,
        roughness: 1.2,
        stroke: '#2c221b',
        strokeWidth: 2.0,
      });
    }

    // Center Loose Floorboard (lifts + glows crimson in Act 3, safely above caption band)
    const lift = S.boardLift * (10 + 18 * beat);
    const bxTop = W * 0.5 - 42;
    const bxBot = W * 0.5 - 102;
    const bwTop = 84;
    const bwBot = 204;
    if (S.crimsonWash > 0.02) {
      ctx.save();
      ctx.fillStyle = `rgba(207, 38, 55, ${(S.crimsonWash * (0.42 + 0.55 * beat)).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(bxTop, floorY + 24);
      ctx.lineTo(bxTop + bwTop, floorY + 24);
      ctx.lineTo(bxBot + bwBot, 1020);
      ctx.lineTo(bxBot, 1020);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    rc.polygon(
      [
        [bxTop, floorY + 28 - lift],
        [bxTop + bwTop, floorY + 28 - lift],
        [bxBot + bwBot, 1012 - lift * 1.3],
        [bxBot, 1012 - lift * 1.3],
      ],
      {
        seed: 135,
        roughness: 1.7,
        stroke: S.crimsonWash > 0.3 ? '#eb6872' : '#65503f',
        strokeWidth: 2.8,
        fill: '#1b1410',
        fillStyle: 'hachure',
        hachureAngle: 42,
        hachureGap: 11,
      }
    );
  }

  function drawLineArtNarrator(t, beat) {
    // Articulated line-art-animation style ink silhouette on left
    const wobbleX = Math.sin(t * 17.0) * 3.0 * S.trembleAmp;
    const wobbleY = Math.cos(t * 21.0) * 2.5 * S.trembleAmp + beat * -6;
    const hipX = 165 + S.narratorLean * 38 + wobbleX;
    const hipY = 875 + wobbleY;

    const shoulderX = hipX + 26 + S.narratorLean * 34;
    const shoulderY = hipY - 145;
    const headX = shoulderX + 18 + S.narratorLean * 12;
    const headY = shoulderY - 52;

    const lanternX = shoulderX + 95 + S.armRaise * 48;
    const lanternY = shoulderY + 35 - S.armRaise * 55;
    const elbowX = (shoulderX + lanternX) * 0.5 - 12;
    const elbowY = (shoulderY + lanternY) * 0.5 + 26;

    // Lantern Beam Cone (Act 2+)
    if (S.beamIntensity > 0.02) {
      ctx.save();
      const beamAlpha = S.beamIntensity * 0.34;
      const cone = ctx.createRadialGradient(lanternX + 18, lanternY, 8, lanternX + 360, lanternY - 30, 440);
      cone.addColorStop(0, `rgba(255, 202, 107, ${(beamAlpha * 1.35).toFixed(3)})`);
      cone.addColorStop(0.55, `rgba(231, 155, 56, ${(beamAlpha * 0.65).toFixed(3)})`);
      cone.addColorStop(1, 'rgba(231, 155, 56, 0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(lanternX + 16, lanternY - 8);
      ctx.lineTo(665, lanternY - 185 * (0.25 + 0.75 * S.shutterOpen));
      ctx.lineTo(665, lanternY + 175 * (0.25 + 0.75 * S.shutterOpen));
      ctx.lineTo(lanternX + 16, lanternY + 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Ink coat & crouched silhouette with grounded legs/boots
    ctx.save();
    ctx.fillStyle = '#090808';
    ctx.strokeStyle = P.parchment;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Planted ink legs beneath hem reaching floorboards
    ctx.beginPath();
    ctx.moveTo(hipX - 18, hipY + 22);
    ctx.lineTo(hipX - 30, hipY + 72);
    ctx.lineTo(hipX - 10, hipY + 72);
    ctx.moveTo(hipX + 18, hipY + 24);
    ctx.lineTo(hipX + 34, hipY + 72);
    ctx.lineTo(hipX + 54, hipY + 72);
    ctx.stroke();

    // Coat cloak body with curved hem
    ctx.beginPath();
    ctx.moveTo(hipX - 42, hipY + 26);
    ctx.quadraticCurveTo(hipX - 54, shoulderY + 38, shoulderX - 18, shoulderY - 12);
    ctx.lineTo(shoulderX + 24, shoulderY - 4);
    ctx.quadraticCurveTo(hipX + 54, shoulderY + 52, hipX + 36, hipY + 26);
    ctx.quadraticCurveTo(hipX, hipY + 36, hipX - 42, hipY + 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Extended coat arm reaching lantern
    ctx.beginPath();
    ctx.moveTo(shoulderX + 8, shoulderY + 10);
    ctx.quadraticCurveTo(elbowX, elbowY, lanternX - 4, lanternY - 18);
    ctx.strokeStyle = P.parchment;
    ctx.lineWidth = 4.2;
    ctx.stroke();

    // Head + integrated ink hair silhouette
    ctx.fillStyle = '#0c0a09';
    ctx.beginPath();
    ctx.ellipse(headX, headY, 32, 40, 0.12 * S.narratorLean, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Swept dark ink hair tufts anchored into crown
    ctx.fillStyle = '#0c0a09';
    ctx.beginPath();
    ctx.moveTo(headX - 28, headY - 14);
    ctx.quadraticCurveTo(headX - 44, headY - 44, headX - 8, headY - 48);
    ctx.quadraticCurveTo(headX + 18, headY - 52, headX + 24, headY - 28);
    ctx.fill();
    ctx.stroke();

    // Expressive staring eye in profile
    const eyeOpen = 4.5 + S.trembleAmp * 4.5;
    ctx.fillStyle = P.parchment;
    ctx.beginPath();
    ctx.ellipse(headX + 16, headY - 4, 8, eyeOpen, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#090808';
    ctx.beginPath();
    ctx.arc(headX + 18, headY - 4, 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Rough.js Brass Shuttered Lantern
    rc.rectangle(lanternX - 14, lanternY - 20, 28, 42, {
      seed: 201,
      roughness: 1.3,
      stroke: P.amberBright,
      strokeWidth: 2.2,
      fill: S.shutterOpen > 0.15 ? 'rgba(255, 202, 107, 0.85)' : '#1c1610',
      fillStyle: 'solid',
    });
    // Shutter lid angle
    const lidAng = -0.3 - S.shutterOpen * 1.1;
    ctx.save();
    ctx.translate(lanternX + 14, lanternY - 20);
    ctx.rotate(lidAng);
    ctx.fillStyle = '#5c4631';
    ctx.fillRect(0, 0, 6, 36);
    ctx.restore();
    ctx.restore();
  }

  function drawVultureEye() {
    if (S.eyeReveal <= 0.02) return;
    ctx.save();
    const cx = 530;
    const cy = 540;
    ctx.globalAlpha = Math.min(1, S.eyeReveal);
    ctx.translate(cx, cy);
    ctx.scale(S.eyeScale, S.eyeScale);

    // Halo under moonlight + beam
    const halo = ctx.createRadialGradient(0, 0, 12, 0, 0, 130);
    halo.addColorStop(0, 'rgba(154, 198, 216, 0.42)');
    halo.addColorStop(1, 'rgba(154, 198, 216, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 130, 0, Math.PI * 2);
    ctx.fill();

    // Wrinkled eye socket almond
    ctx.fillStyle = '#e7dfd2';
    ctx.strokeStyle = '#1b1614';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-105, 0);
    ctx.quadraticCurveTo(0, -64, 105, 0);
    ctx.quadraticCurveTo(0, 64, -105, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pale film-covered vulture blue iris (Rough.js)
    rc.circle(0, 0, 86, {
      seed: 301,
      roughness: 1.5,
      stroke: '#365666',
      strokeWidth: 3.0,
      fill: P.irisBlue,
      fillStyle: 'solid',
    });

    // Radial iris veins
    ctx.strokeStyle = 'rgba(32, 62, 77, 0.55)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
      ctx.lineTo(Math.cos(a) * 40, Math.sin(a) * 40);
      ctx.stroke();
    }

    // Pinpoint pupil + specular glint
    ctx.fillStyle = '#090a0c';
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();

    // Pale veil cataract sheen
    ctx.fillStyle = 'rgba(235, 245, 250, 0.35)';
    ctx.beginPath();
    ctx.ellipse(-12, -12, 16, 8, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPixelFxParticles(t) {
    // PixelFX-style deterministic pixel dust in beam + crimson sparks in Act 3
    if (S.beamIntensity > 0.05) {
      ctx.save();
      for (let i = 0; i < 36; i++) {
        const px = 270 + ((hash01(i * 3.1) * 390 + t * (16 + (i % 4) * 7)) % 390);
        const py = 460 + (hash01(i * 7.7) - 0.5) * 260 + Math.sin(t * 2.2 + i) * 14;
        const size = i % 3 === 0 ? 4 : 3;
        const flicker = 0.35 + 0.65 * Math.abs(Math.sin(t * 4.5 + i));
        ctx.fillStyle = `rgba(255, 212, 125, ${(S.beamIntensity * flicker * 0.85).toFixed(3)})`;
        ctx.fillRect(Math.round(px), Math.round(py), size, size);
      }
      ctx.restore();
    }
    if (S.crimsonWash > 0.08) {
      ctx.save();
      for (let i = 0; i < 28; i++) {
        const seedX = (hash01(i * 11.3) - 0.5) * 260;
        const rise = ((t * (75 + (i % 5) * 18) + hash01(i * 5.9) * 300) % 320);
        const px = W * 0.5 + seedX + Math.sin(t * 3 + i) * 10;
        const py = 1040 - rise;
        const alpha = (1 - rise / 320) * S.crimsonWash;
        ctx.fillStyle = `rgba(255, 78, 92, ${alpha.toFixed(3)})`;
        ctx.fillRect(Math.round(px), Math.round(py), 4, 4);
      }
      ctx.restore();
    }
  }

  function drawSakugaImpact(t, total, beat) {
    // Sakuga VFX radiating shockwave rings + manga SFX lettering during Act 3 heartbeats
    if (S.crimsonWash <= 0.15) return;

    const ringOriginX = W * 0.5;
    const ringOriginY = 935;

    ctx.save();
    // Radiating expanding ink rings timed to beat wave
    for (let k = 0; k < 2; k++) {
      const p = ((t * 1.85 + k * 0.5) % 1.0);
      const radius = 36 + p * 340;
      const alpha = (1 - p) * S.crimsonWash * 0.85;
      ctx.strokeStyle = k === 0 ? `rgba(255, 92, 104, ${alpha.toFixed(3)})` : `rgba(243, 231, 207, ${(alpha * 0.7).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.5, 6 * (1 - p));
      ctx.beginPath();
      ctx.ellipse(ringOriginX, ringOriginY, radius, radius * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Edge speed-lines during pulse
    if (beat > 0.18) {
      ctx.strokeStyle = `rgba(243, 231, 207, ${(beat * 0.45).toFixed(3)})`;
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2 + 0.15;
        const r1 = 300 + (i % 3) * 35;
        const r2 = 690;
        ctx.beginPath();
        ctx.moveTo(W * 0.5 + Math.cos(a) * r1, H * 0.52 + Math.sin(a) * r1 * 1.45);
        ctx.lineTo(W * 0.5 + Math.cos(a) * r2, H * 0.52 + Math.sin(a) * r2 * 1.45);
        ctx.stroke();
      }
    }

    // Manga SFX impact callout
    if (beat > 0.16 && S.endCardAlpha < 0.6) {
      const scale = 0.92 + beat * 0.20;
      ctx.translate(495, 735);
      ctx.rotate(-0.14);
      ctx.scale(scale, scale);
      ctx.font = '900 44px "Arial Black", Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = P.inkBlack;
      ctx.fillText('THUMP!', 5, 5);
      ctx.strokeStyle = P.parchment;
      ctx.lineWidth = 6;
      ctx.strokeText('THUMP!', 0, 0);
      ctx.fillStyle = P.crimson;
      ctx.fillText('THUMP!', 0, 0);
    }
    ctx.restore();
  }

  function drawEditorialHUD(f, t) {
    // 1. Top safe badge + Act label (Hyperframes / Taste-Skill discipline)
    ctx.save();
    let actLabel = 'ACT I · THE CREEPING SHADOW';
    let actAccent = P.parchmentDim;
    if (f >= 0.34 && f < 0.67) {
      actLabel = 'ACT II · THE VULTURE EYE';
      actAccent = P.amberBright;
    } else if (f >= 0.67) {
      actLabel = 'ACT III · THE HIDEOUS HEART';
      actAccent = '#ff6b78';
    }

    ctx.fillStyle = 'rgba(11, 10, 9, 0.72)';
    ctx.strokeStyle = 'rgba(243, 231, 207, 0.24)';
    ctx.lineWidth = 1.5;
    roundRectPath(44, 52, 632, 54, 27);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 18px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = P.parchment;
    ctx.fillText('EDGAR ALLAN POE · 1843', 68, 85);

    ctx.textAlign = 'right';
    ctx.fillStyle = actAccent;
    ctx.fillText(actLabel, W - 68, 85);

    // 2. Act 1 Opening Title Card (left-aligned cleanly beside moonlight window)
    if (S.titleFade > 0.02) {
      ctx.globalAlpha = S.titleFade;
      ctx.textAlign = 'left';
      ctx.font = '700 18px "Segoe UI", Arial, sans-serif';
      ctx.fillStyle = P.amberBright;
      ctx.fillText('PUBLIC DOMAIN CLASSIC', 58, 188);

      ctx.font = '900 46px Georgia, serif';
      ctx.fillStyle = P.parchment;
      ctx.fillText('THE TELL-TALE', 58, 244);
      ctx.fillStyle = P.crimson;
      ctx.fillText('HEART', 58, 298);
    }

    // 3. Closing Slate (upper band so narrator + glowing floorboards stay completely clear)
    if (S.endCardAlpha > 0.04) {
      ctx.globalAlpha = S.endCardAlpha;
      ctx.fillStyle = 'rgba(11, 10, 9, 0.92)';
      ctx.strokeStyle = 'rgba(231, 155, 56, 0.65)';
      ctx.lineWidth = 2;
      roundRectPath(64, 155, 592, 205, 20);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '700 19px "Segoe UI", Arial, sans-serif';
      ctx.fillStyle = P.amberBright;
      ctx.fillText('CLASSIC STORY · ADAPTED IN 9:16', W * 0.5, 206);

      ctx.font = '900 42px Georgia, serif';
      ctx.fillStyle = P.parchment;
      ctx.fillText('THE TELL-TALE HEART', W * 0.5, 260);

      ctx.font = '600 19px "Segoe UI", Arial, sans-serif';
      ctx.fillStyle = P.parchmentDim;
      ctx.fillText('FOLLOW FOR NEXT CHAPTER', W * 0.5, 316);
    }
    ctx.restore();
  }

  function drawKineticCaptions(t) {
    const words = CAP_DATA.words || [];
    if (!words.length) return;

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
    if (activeIdx === -1) return;

    const chunkSize = 4;
    const chunkStart = Math.floor(activeIdx / chunkSize) * chunkSize;
    const chunk = words.slice(chunkStart, chunkStart + chunkSize);

    ctx.save();
    ctx.font = '900 32px "Segoe UI", Arial, sans-serif';
    const cleanTokens = chunk.map((w) => w.word.toUpperCase());
    const widths = cleanTokens.map((tok) => ctx.measureText(tok).width);
    const spaceW = 14;
    const totalW = widths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, widths.length - 1);

    const pillW = Math.min(W - 64, totalW + 52);
    const pillH = 68;
    const pillX = (W - pillW) * 0.5;
    const pillY = 1098;

    ctx.fillStyle = 'rgba(11, 10, 9, 0.86)';
    ctx.strokeStyle = 'rgba(231, 155, 56, 0.48)';
    ctx.lineWidth = 2;
    roundRectPath(pillX, pillY, pillW, pillH, 16);
    ctx.fill();
    ctx.stroke();

    let curX = (W - totalW) * 0.5;
    const textY = pillY + 45;
    ctx.textAlign = 'left';
    for (let i = 0; i < chunk.length; i++) {
      const isCurrent = chunkStart + i === activeIdx;
      ctx.fillStyle = isCurrent ? (S.crimsonWash > 0.4 ? '#ff5c68' : P.amberBright) : P.parchment;
      ctx.fillText(cleanTokens[i], curX, textY);
      curX += widths[i] + spaceW;
    }
    ctx.restore();
  }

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

  window.renderAt = function renderAt(tSec) {
    const total = Math.max(1.0, CAP_DATA.total || 22.0);
    const t = Math.max(0, Math.min(total, tSec));
    const f = t / total;

    if (timeline) {
      timeline.time(t);
    }

    // Heartbeat double-lub-dub envelope in Act 3
    const beatCycle = (t * 1.9) % 1.0;
    const pulse1 = Math.exp(-Math.pow((beatCycle - 0.14) / 0.06, 2));
    const pulse2 = 0.72 * Math.exp(-Math.pow((beatCycle - 0.30) / 0.07, 2));
    const beat = Math.min(1, pulse1 + pulse2) * S.crimsonWash;

    ctx.clearRect(0, 0, W, H);

    ctx.save();
    const shakeX = Math.sin(t * 48) * 6 * beat;
    const shakeY = Math.cos(t * 53) * 5 * beat;
    ctx.translate(W * 0.5 + S.camX + shakeX, H * 0.5 + S.camY + shakeY);
    ctx.scale(S.camZoom + beat * 0.035, S.camZoom + beat * 0.035);
    ctx.translate(-W * 0.5, -H * 0.5);

    drawBackground(t, beat);
    drawVultureEye();
    drawLineArtNarrator(t, beat);
    drawPixelFxParticles(t);
    drawSakugaImpact(t, total, beat);
    ctx.restore();

    drawEditorialHUD(f, t);
    drawKineticCaptions(t);
  };

  async function init() {
    try {
      const resp = await fetch('captions_data.json');
      if (resp.ok) {
        CAP_DATA = await resp.json();
      }
    } catch (_e) {
      // Fallback empty captions
    }
    timeline = buildTimeline(CAP_DATA.total || 22.0);
    window.renderAt(0);
    window.__ready = true;
  }

  init();
})();
