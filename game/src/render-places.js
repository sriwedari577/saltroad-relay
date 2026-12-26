// Places: the 9 stilt villages (deck, houses, market stall, name sign,
// target ring) and the 12 landmark silhouettes with beacon braziers.
// Each landmark kind has its own drawn shape so the horizon reads.

import { VILLAGES, LANDMARKS } from './world-data.js';
import { w2sx, w2sy } from './camera.js';
import { mulberry32, clamp } from './random.js';

function drawHouse(ctx, x, y, s, hue, rng) {
  ctx.fillStyle = 'rgba(60,45,30,0.28)';
  ctx.beginPath(); ctx.ellipse(x + 8 * s, y + 16 * s, 30 * s, 10 * s, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#6e4f2e'; ctx.lineWidth = 3.4 * s;
  ctx.beginPath();
  for (const ox of [-20, -7, 7, 20]) {
    ctx.moveTo(x + ox * s, y + 4 * s); ctx.lineTo(x + ox * s, y + 20 * s);
  }
  ctx.stroke();
  ctx.fillStyle = '#a97c50';
  ctx.fillRect(x - 28 * s, y - 2 * s, 56 * s, 8 * s);
  ctx.fillStyle = hue;
  ctx.fillRect(x - 22 * s, y - 30 * s, 44 * s, 29 * s);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(x - 22 * s, y - 30 * s, 12 * s, 29 * s);
  ctx.fillStyle = '#7a3b2e';
  ctx.beginPath();
  ctx.moveTo(x - 28 * s, y - 29 * s); ctx.lineTo(x, y - 50 * s);
  ctx.lineTo(x + 28 * s, y - 29 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(x - 5 * s, y - 22 * s, 10 * s, 13 * s);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(x + 26 * s, y - 16 * s, 3.4 * s, 0, 7); ctx.fill();
  if (rng() < 0.6) { // drying sail cloth on a line
    ctx.fillStyle = 'rgba(250,246,235,0.9)';
    ctx.beginPath();
    ctx.moveTo(x + 30 * s, y - 26 * s); ctx.lineTo(x + 48 * s, y - 22 * s);
    ctx.lineTo(x + 44 * s, y - 8 * s); ctx.lineTo(x + 31 * s, y - 11 * s);
    ctx.closePath(); ctx.fill();
  }
}

export function drawVillages(ctx, S) {
  const { cam, t, targetVillage } = S;
  VILLAGES.forEach((v, vi) => {
    const sx = w2sx(cam, v.x), sy = w2sy(cam, v.y);
    if (sx < -340 || sx > 1620 || sy < -300 || sy > 1020) return;
    const s = cam.scale;
    ctx.fillStyle = 'rgba(160,118,72,0.85)';
    ctx.beginPath(); ctx.ellipse(sx, sy + 26 * s, 205 * s, 118 * s, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(110,79,46,0.8)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(sx, sy + 26 * s, 205 * s, 118 * s, 0, 0, 7); ctx.stroke();
    const rng = mulberry32(1000 + vi * 37);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + rng() * 0.5;
      const r = 62 + rng() * 105;
      drawHouse(ctx, sx + Math.cos(a) * r * s, sy + Math.sin(a) * r * 0.58 * s,
        s * (0.85 + rng() * 0.4), v.hue, rng);
    }
    // Market stall: striped awning + crates of salt-cake and shells.
    const mx = sx + 120 * s, my = sy + 66 * s;
    ctx.fillStyle = '#8a5a33'; ctx.fillRect(mx - 34 * s, my, 68 * s, 22 * s);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#f4f1de' : '#c75146';
      ctx.beginPath();
      ctx.moveTo(mx - 40 * s + i * 16 * s, my - 26 * s);
      ctx.lineTo(mx - 24 * s + i * 16 * s, my - 26 * s);
      ctx.lineTo(mx - 20 * s + i * 16 * s, my - 2 * s);
      ctx.lineTo(mx - 36 * s + i * 16 * s, my - 2 * s);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#e9c46a';
    ctx.beginPath(); ctx.arc(mx - 16 * s, my + 8 * s, 7 * s, 0, 7); ctx.fill();
    ctx.fillStyle = '#2a9d8f';
    ctx.beginPath(); ctx.arc(mx + 14 * s, my + 8 * s, 7 * s, 0, 7); ctx.fill();
    ctx.font = `700 ${Math.max(17, 19 * s)}px Georgia, serif`;
    const label = v.name.toUpperCase();
    const w = ctx.measureText(label).width + 22;
    // Signs clamp inside the clear centre so a village at the panel
    // edge never has its name or letter banner clipped by the HUD.
    const lx = clamp(sx, 290 + w / 2, 990 - w / 2);
    ctx.fillStyle = 'rgba(38,30,22,0.88)';
    ctx.fillRect(lx - w / 2, sy - 168 * s, w, 27);
    ctx.strokeStyle = v.hue; ctx.lineWidth = 2;
    ctx.strokeRect(lx - w / 2, sy - 168 * s, w, 27);
    ctx.fillStyle = '#fff7e0'; ctx.textAlign = 'center';
    ctx.fillText(label, lx, sy - 168 * s + 19);
    if (vi === targetVillage) {
      const pulse = 1 + Math.sin(t * 4) * 0.08;
      ctx.strokeStyle = 'rgba(255,209,102,0.95)'; ctx.lineWidth = 4;
      ctx.setLineDash([14, 10]); ctx.lineDashOffset = -t * 40;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 26 * s, 330 * s * pulse, 191 * s * pulse, 0, 0, 7); // deliver radius 330
      ctx.stroke(); ctx.setLineDash([]);
      ctx.font = '700 17px system-ui, sans-serif';
      const near = Math.hypot(S.player.x - v.x, S.player.y - v.y) < 330;
      const banner = near ? '✉ STORM LETTER HERE — press E' : '✉ STORM LETTER HERE';
      const bw = ctx.measureText(banner).width + 20;
      const bx = clamp(sx, 290 + bw / 2, 990 - bw / 2);
      ctx.fillStyle = 'rgba(38,30,22,0.88)';
      ctx.beginPath(); ctx.roundRect(bx - bw / 2, sy - 202 * s, bw, 24, 7); ctx.fill();
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.fillText(banner, bx, sy - 202 * s + 17);
    }
  });
}

function drawLandmark(ctx, lm, sx, sy, s, lit, t) {
  ctx.save();
  ctx.translate(sx, sy); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(60,45,30,0.30)';
  ctx.beginPath(); ctx.ellipse(10, 14, 46, 13, 0, 0, 7); ctx.fill();
  const stone = '#8d8577', dark = '#5d564a', wood = '#7a5a38';
  switch (lm.kind) {
    case 'tower': case 'stair': {
      ctx.fillStyle = stone;
      ctx.beginPath();
      ctx.moveTo(-20, 12); ctx.lineTo(-13, -118); ctx.lineTo(13, -118);
      ctx.lineTo(20, 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = dark; ctx.fillRect(-19, -132, 38, 16);
      ctx.fillStyle = '#ffe9a8'; ctx.fillRect(-6, -96, 12, 16);
      ctx.fillRect(-6, -62, 12, 16);
      break;
    }
    case 'pyramid': {
      ctx.fillStyle = '#e6d7b8';
      ctx.beginPath(); ctx.moveTo(-78, 14); ctx.lineTo(0, -104);
      ctx.lineTo(78, 14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(160,130,90,0.55)';
      ctx.beginPath(); ctx.moveTo(0, -104); ctx.lineTo(78, 14);
      ctx.lineTo(0, 14); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(150,120,80,0.6)'; ctx.lineWidth = 2;
      for (let i = 1; i < 5; i++) {
        const y = 14 - i * 24, w = 78 * (1 - i / 5);
        ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(w, y); ctx.stroke();
      }
      break;
    }
    case 'wreck': {
      ctx.fillStyle = wood;
      ctx.beginPath();
      ctx.moveTo(-86, 6); ctx.quadraticCurveTo(0, 34, 88, -16);
      ctx.lineTo(70, 8); ctx.quadraticCurveTo(0, 26, -64, 20);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(-8, 8); ctx.lineTo(-26, -108); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(38, 2); ctx.lineTo(52, -74); ctx.stroke();
      ctx.fillStyle = 'rgba(244,241,222,0.85)';
      ctx.beginPath(); ctx.moveTo(-26, -108); ctx.lineTo(24, -88);
      ctx.lineTo(-14, -52); ctx.closePath(); ctx.fill();
      break;
    }
    case 'arch': {
      ctx.strokeStyle = stone; ctx.lineWidth = 17; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 16, 62, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.arc(0, -58, 10, 0, 7); ctx.fill();
      break;
    }
    case 'crane': {
      ctx.strokeStyle = wood; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-34, 14); ctx.lineTo(0, -122); ctx.lineTo(34, 14);
      ctx.moveTo(0, -122); ctx.lineTo(96, -92); ctx.stroke();
      ctx.lineWidth = 2.5; ctx.strokeStyle = dark;
      for (let i = 0; i < 4; i++) {
        const x = 30 + i * 20;
        const sway = Math.sin(t * 1.4 + i) * 5;
        ctx.beginPath(); ctx.moveTo(x, -112 + i * 6);
        ctx.lineTo(x, -58 + sway); ctx.stroke();
        ctx.fillStyle = '#c75146';
        ctx.beginPath(); ctx.arc(x, -52 + sway, 6, 0, 7); ctx.fill();
      }
      break;
    }
    case 'obelisk': {
      ctx.fillStyle = 'rgba(168,218,220,0.85)';
      ctx.beginPath(); ctx.moveTo(-15, 14); ctx.lineTo(-8, -126);
      ctx.lineTo(0, -146); ctx.lineTo(8, -126); ctx.lineTo(15, 14);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath(); ctx.moveTo(-8, -126); ctx.lineTo(0, -146);
      ctx.lineTo(0, 14); ctx.lineTo(-15, 14); ctx.closePath(); ctx.fill();
      break;
    }
    case 'windmill': {
      ctx.fillStyle = stone;
      ctx.beginPath(); ctx.moveTo(-26, 14); ctx.lineTo(-15, -84);
      ctx.lineTo(15, -84); ctx.lineTo(26, 14); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.translate(0, -84); ctx.rotate(t * 0.7);
      ctx.fillStyle = '#f4f1de';
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(13, -58);
        ctx.lineTo(-4, -64); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      break;
    }
    case 'ribs': {
      ctx.strokeStyle = '#e8e0cc'; ctx.lineWidth = 9; ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const x = -64 + i * 32, h = 74 - Math.abs(i - 2) * 13;
        ctx.beginPath(); ctx.arc(x, 18, h, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      }
      break;
    }
    case 'chapel': {
      ctx.fillStyle = '#9b9186';
      ctx.fillRect(-44, -58, 88, 72);
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.moveTo(-52, -58); ctx.lineTo(0, -96);
      ctx.lineTo(52, -58); ctx.closePath(); ctx.fill();
      ctx.fillRect(-10, -128, 20, 40);
      ctx.strokeStyle = '#e8e0cc'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, -146); ctx.lineTo(0, -122);
      ctx.moveTo(-9, -138); ctx.lineTo(9, -138); ctx.stroke();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(0, -34, 13, Math.PI, 0); ctx.fill();
      ctx.fillRect(-13, -34, 26, 30);
      break;
    }
    case 'stone': {
      ctx.fillStyle = '#6d7f8c';
      ctx.beginPath(); ctx.moveTo(-24, 14); ctx.lineTo(-13, -92);
      ctx.quadraticCurveTo(0, -112, 15, -88); ctx.lineTo(24, 14);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(220,240,245,0.75)';
      ctx.beginPath(); ctx.ellipse(-3, -58, 8, 30, 0.15, 0, 7); ctx.fill();
      break;
    }
    case 'bell': {
      ctx.strokeStyle = wood; ctx.lineWidth = 10; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-42, 14); ctx.lineTo(-30, -104); ctx.lineTo(30, -104);
      ctx.lineTo(42, 14); ctx.moveTo(-38, -62); ctx.lineTo(38, -62);
      ctx.stroke();
      ctx.save(); ctx.translate(0, -104); ctx.rotate(Math.sin(t * 1.8) * 0.12);
      ctx.fillStyle = '#c9973f';
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.quadraticCurveTo(-26, 30, -30, 52);
      ctx.lineTo(30, 52); ctx.quadraticCurveTo(26, 30, 8, 0);
      ctx.closePath(); ctx.fill();
      ctx.restore();
      break;
    }
    default: break;
  }
  if (lm.beacon) {
    ctx.fillStyle = '#4a3b2a'; ctx.fillRect(34, -16, 20, 30);
    if (lit) {
      const flick = 1 + Math.sin(t * 11 + sx) * 0.18;
      const grad = ctx.createRadialGradient(44, -30, 2, 44, -30, 58);
      grad.addColorStop(0, 'rgba(255,190,80,0.85)');
      grad.addColorStop(1, 'rgba(255,140,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(44, -30, 58, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffb703';
      ctx.beginPath();
      ctx.moveTo(34, -16); ctx.quadraticCurveTo(44, -52 * flick, 54, -16);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
  ctx.font = '700 17px system-ui, sans-serif';
  const w = ctx.measureText(lm.beacon ? `◆ ${lm.name}` : lm.name).width + 16;
  const lx = clamp(sx, 290 + w / 2, 990 - w / 2);
  const ly = Math.min(sy + 22 * s, 600);
  ctx.fillStyle = 'rgba(38,30,22,0.82)';
  ctx.fillRect(lx - w / 2, ly, w, 21);
  ctx.fillStyle = lm.beacon ? '#ffd166' : '#f4ead2';
  ctx.textAlign = 'center';
  ctx.fillText(lm.beacon ? `◆ ${lm.name}` : lm.name, lx, ly + 15);
}

export function drawLandmarks(ctx, S) {
  LANDMARKS.forEach((lm, i) => {
    const sx = w2sx(S.cam, lm.x), sy = w2sy(S.cam, lm.y);
    if (sx < -220 || sx > 1500 || sy < -240 || sy > 640) return;
    drawLandmark(ctx, lm, sx, sy, S.cam.scale, S.beaconsLit.has(i), S.t);
  });
}
