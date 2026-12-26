// Minimap, full map (M) and discovered-fog. The map is the real
// terrain grid, so what the map shows is what the pan does: causeways,
// channels, mudflat, villages, landmarks, route and storm front.

import { WORLD_W, WORLD_H } from './config.js';
import { VILLAGES, LANDMARKS, CAUSEWAYS } from './world-data.js';
import { buildTerrain, GRID_W, GRID_H, CELL } from './terrain.js';
import { stormFrontX } from './tide-weather.js';
import { clamp } from './random.js';

export const FOG_W = 90, FOG_H = 60; // 100-unit fog cells
export function createFog() { return new Uint8Array(FOG_W * FOG_H); }

export function revealAt(fog, x, y, radius) {
  const cell = WORLD_W / FOG_W;
  const gx0 = Math.max(0, Math.floor((x - radius) / cell));
  const gx1 = Math.min(FOG_W - 1, Math.floor((x + radius) / cell));
  const gy0 = Math.max(0, Math.floor((y - radius) / cell));
  const gy1 = Math.min(FOG_H - 1, Math.floor((y + radius) / cell));
  for (let gy = gy0; gy <= gy1; gy++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      const cx = gx * cell + cell / 2, cy = gy * cell + cell / 2;
      if (Math.hypot(cx - x, cy - y) < radius) fog[gy * FOG_W + gx] = 1;
    }
  }
}
export function discoveredPct(fog) {
  let n = 0;
  for (const v of fog) n += v;
  return Math.round((n / fog.length) * 100);
}

const MAP_COLORS = {
  salt: '#e9dfc9', causeway: '#b08954', mud: '#8a6f55',
  channel: '#3e7d8c', village: '#c9a06c',
};
let mapCanvas = null;
function bakeMap() {
  if (mapCanvas) return mapCanvas;
  const { grid } = buildTerrain();
  mapCanvas = document.createElement('canvas');
  mapCanvas.width = GRID_W; mapCanvas.height = GRID_H;
  const c = mapCanvas.getContext('2d');
  for (let gy = 0; gy < GRID_H; gy++) {
    for (let gx = 0; gx < GRID_W; gx++) {
      c.fillStyle = MAP_COLORS[grid[gy * GRID_W + gx]];
      c.fillRect(gx, gy, 1, 1);
    }
  }
  return mapCanvas;
}

function drawMapBase(ctx, S, x, y, w, h, labels) {
  const sx = (wx) => x + (wx / WORLD_W) * w;
  const sy = (wy) => y + (wy / WORLD_H) * h;
  // Fog honesty: names only where the pan has actually been charted.
  const charted = (wx, wy) => {
    const gx = clamp(Math.floor(wx / (WORLD_W / FOG_W)), 0, FOG_W - 1);
    const gy = clamp(Math.floor(wy / (WORLD_H / FOG_H)), 0, FOG_H - 1);
    return S.fog[gy * FOG_W + gx] === 1;
  };
  ctx.drawImage(bakeMap(), x, y, w, h);
  // Flood tint: low ground under water right now.
  const { elev } = buildTerrain();
  const level = S.tideLevel * 0.8;
  ctx.fillStyle = 'rgba(46,110,140,0.55)';
  const cw = w / GRID_W, ch = h / GRID_H;
  for (let gy = 0; gy < GRID_H; gy += 2) {
    for (let gx = 0; gx < GRID_W; gx += 2) {
      if (elev[gy * GRID_W + gx] < level) {
        ctx.fillRect(x + gx * cw, y + gy * ch, cw * 2, ch * 2);
      }
    }
  }
  // Storm front wall.
  const fx = sx(clamp(stormFrontX(S.t), 0, WORLD_W));
  ctx.fillStyle = 'rgba(38,44,64,0.45)';
  ctx.fillRect(x, y, Math.max(0, fx - x), h);
  ctx.strokeStyle = 'rgba(230,238,250,0.8)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(fx, y); ctx.lineTo(fx, y + h); ctx.stroke();
  // Causeways.
  ctx.strokeStyle = 'rgba(110,79,46,0.9)'; ctx.lineWidth = labels ? 2.4 : 1.4;
  for (const c of CAUSEWAYS) {
    ctx.beginPath();
    c.points.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(sx(px), sy(py)); else ctx.lineTo(sx(px), sy(py));
    });
    ctx.stroke();
  }
  // Fog of undiscovered pan.
  const fw = w / FOG_W, fh = h / FOG_H;
  ctx.fillStyle = 'rgba(30,34,48,0.93)';
  for (let gy = 0; gy < FOG_H; gy++) {
    for (let gx = 0; gx < FOG_W; gx++) {
      if (!S.fog[gy * FOG_W + gx]) ctx.fillRect(x + gx * fw, y + gy * fh, fw + 0.5, fh + 0.5);
    }
  }
  // Route line to the letter village.
  if (S.targetVillage != null) {
    const v = VILLAGES[S.targetVillage];
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = labels ? 3 : 2;
    ctx.setLineDash([7, 6]); ctx.lineDashOffset = -S.t * 22;
    ctx.beginPath();
    ctx.moveTo(sx(S.player.x), sy(S.player.y));
    ctx.lineTo(sx(v.x), sy(v.y));
    ctx.stroke(); ctx.setLineDash([]);
  }
  if (S.marker) {
    ctx.fillStyle = '#ef476f';
    ctx.beginPath(); ctx.arc(sx(S.marker.x), sy(S.marker.y), labels ? 6 : 4, 0, 7); ctx.fill();
  }
  // Landmarks: diamonds, gold when beacon lit.
  LANDMARKS.forEach((lm, i) => {
    if (!charted(lm.x, lm.y) && !S.beaconsLit.has(i)) return; // fog hides icons too
    const lx = sx(lm.x), ly = sy(lm.y), r = labels ? 6 : 3.6;
    ctx.fillStyle = S.beaconsLit.has(i) ? '#ffb703' : 'rgba(70,60,45,0.9)';
    ctx.beginPath();
    ctx.moveTo(lx, ly - r); ctx.lineTo(lx + r, ly);
    ctx.lineTo(lx, ly + r); ctx.lineTo(lx - r, ly);
    ctx.closePath(); ctx.fill();
    if (labels && charted(lm.x, lm.y)) {
      ctx.font = '600 17px system-ui, sans-serif';
      const tw = ctx.measureText(lm.name).width;
      const flip = lx + 9 + tw > x + w - 4;
      const tx = flip ? lx - 9 - tw : lx + 9;
      ctx.fillStyle = 'rgba(24,20,16,0.82)';
      ctx.beginPath(); ctx.roundRect(tx - 4, ly - 11, tw + 8, 21, 5); ctx.fill();
      ctx.textAlign = 'left'; ctx.fillStyle = '#f4ead2';
      ctx.fillText(lm.name, tx, ly + 4);
    }
  });
  // Villages: discs, target ringed gold.
  VILLAGES.forEach((v, vi) => {
    if (!charted(v.x, v.y) && vi !== S.targetVillage) return; // fog hides icons, target ringed
    const vx = sx(v.x), vy = sy(v.y);
    ctx.fillStyle = v.hue;
    ctx.beginPath(); ctx.arc(vx, vy, labels ? 8 : 5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#3a2e20'; ctx.lineWidth = 1.6; ctx.stroke();
    if (vi === S.targetVillage) {
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(vx, vy, (labels ? 14 : 9) + Math.sin(S.t * 4) * 2, 0, 7);
      ctx.stroke();
    }
    if (labels && charted(v.x, v.y)) {
      ctx.font = '700 17px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#2e2418';
      ctx.fillText(v.name, vx, vy - 14);
    }
  });
  // Cart (sail triangle) and rider (red dot with white rim).
  ctx.fillStyle = '#f7f0dc';
  ctx.strokeStyle = '#3a2e20'; ctx.lineWidth = 1.2;
  const cxp = sx(S.cart.x), cyp = sy(S.cart.y);
  ctx.beginPath();
  ctx.moveTo(cxp, cyp - 7); ctx.lineTo(cxp + 6, cyp + 5); ctx.lineTo(cxp - 6, cyp + 5);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c75146';
  ctx.beginPath(); ctx.arc(sx(S.player.x), sy(S.player.y), labels ? 6 : 4.4, 0, 7); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
  // Storm front line above fog so the wall is plannable on the map.
  ctx.strokeStyle = 'rgba(230,238,250,0.9)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(fx, y); ctx.lineTo(fx, y + h); ctx.stroke();
  if (labels && fx > x + 46 && fx < x + w - 8) {
    ctx.font = '700 17px system-ui, sans-serif'; ctx.textAlign = 'right';
    ctx.fillStyle = '#e6eefa'; ctx.fillText('STORM', fx - 6, y + 22);
  }
  // Target ring + player above fog: guidance pierces fog, disclosed in help.
  const tv = VILLAGES[S.targetVillage];
  if (tv) { ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(sx(tv.x), sy(tv.y), 12, 0, 7); ctx.stroke(); }
  ctx.fillStyle = '#c75146'; ctx.beginPath();
  ctx.arc(sx(S.player.x), sy(S.player.y), 5, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(58,46,32,0.9)'; ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  // North arrow.
  ctx.fillStyle='rgba(34,27,20,0.92)';ctx.fillRect(x+w-42,y+2,40,20);ctx.fillStyle='#ffd166';
  ctx.font = '700 17px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('N ↑', x + w - 20, y + 17);
}

export function drawMinimap(ctx, S, x, y, w, h) {
  drawMapBase(ctx, S, x, y, w, h, false);
}

export function drawFullMap(ctx, S) {
  // Parchment chart table: warm ground, graticule dots, legend chips.
  const tones = ['#3a2e20', '#443625', '#2f2519'];
  for (let sx = 0, i = 0; sx < 1280; sx += 46, i++) {
    ctx.fillStyle = tones[i % 3];
    ctx.fillRect(sx, 0, 46, 720);
  }
  ctx.fillStyle = 'rgba(217,164,65,0.20)';
  for (let gx = 24; gx < 1280; gx += 44) {
    for (let gy = 24; gy < 720; gy += 44) {
      ctx.beginPath(); ctx.arc(gx, gy, 1.8, 0, 7); ctx.fill();
    }
  }
  ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 2.4;
  ctx.strokeRect(14, 14, 1252, 692);
  ctx.font = '700 30px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('THE SALT PAN — ROUTE MAP', 640, 52);
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = '#f4ead2';
  ctx.fillText('Gold: route · ◆ 12 landmarks · dark: undiscovered · blue: flooded',
    640, 78);
  drawMapBase(ctx, S, 170, 92, 940, 548, true);
  // Legend chips along the bottom edge.
  const chips = [
    ['#e9dfc9', 'DRY SALT'], ['#b08954', 'CAUSEWAY'], ['#8a6f55', 'MUDFLAT'],
    ['#3e7d8c', 'CHANNEL'], ['#ffd166', 'LETTER ROUTE'],
    ['#ffb703', '◆ LIT BEACON'], ['#ef476f', 'ROUTE MARK'], ['#e6eefa', 'STORM'],
  ];
  ctx.font = '700 17px system-ui, sans-serif';
  let cx = 640 - chips.reduce((sum, [, label]) =>
    sum + ctx.measureText(label).width + 52, 0) / 2;
  for (const [color, label] of chips) {
    const w = ctx.measureText(label).width + 40;
    ctx.fillStyle = 'rgba(24,20,16,0.88)';
    ctx.beginPath(); ctx.roundRect(cx, 652, w, 30, 8); ctx.fill();
    ctx.fillStyle = color;
    ctx.fillRect(cx + 9, 661, 14, 12);
    ctx.fillStyle = '#fff7e0'; ctx.textAlign = 'left';
    ctx.fillText(label, cx + 29, 672);
    cx += w + 12;
  }
  ctx.font = '700 17px system-ui, sans-serif'; ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('M / Esc — back', 1252, 52);
}
