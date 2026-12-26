// World rendering: pre-rendered salt pan (terrain grid baked to an
// offscreen canvas), live flood water, plank causeways, channel flow,
// route line, route mark and the approaching storm front. Villages and
// landmarks live in render-places.js; actors in render-actors.js.

import { WORLD_W, WORLD_H } from './config.js';
import { VILLAGES, CAUSEWAYS, CHANNELS, ZONE_LABELS } from './world-data.js';
import { buildTerrain, GRID_W, GRID_H, CELL, isFlooded } from './terrain.js';
import { w2sx, w2sy } from './camera.js';
import { drawVillages, drawLandmarks } from './render-places.js';
import { mulberry32, clamp } from './random.js';
import { stormFrontX, daylightAt } from './tide-weather.js';

const CELL_COLORS = {
  salt: [243, 234, 216], causeway: [176, 137, 84], mud: [138, 111, 85],
  channel: [62, 125, 140], village: [201, 160, 108],
};
let panCanvas = null;

function bakePan() {
  if (panCanvas) return panCanvas;
  const { grid, shade } = buildTerrain();
  const px = 6; // pixels per cell in the baked image
  panCanvas = document.createElement('canvas');
  panCanvas.width = GRID_W * px; panCanvas.height = GRID_H * px;
  const c = panCanvas.getContext('2d');
  const rng = mulberry32(99);
  for (let gy = 0; gy < GRID_H; gy++) {
    for (let gx = 0; gx < GRID_W; gx++) {
      const i = gy * GRID_W + gx;
      const key = grid[i];
      const [r, g, b] = CELL_COLORS[key];
      const v = 0.88 + shade[i] * 0.24;
      c.fillStyle = `rgb(${r * v | 0},${g * v | 0},${b * v | 0})`;
      c.fillRect(gx * px, gy * px, px, px);
      // Grain speckles break the flat cell colour at screen scale.
      for (let k = 0; k < 3; k++) {
        const gv = 0.82 + rng() * 0.36;
        c.fillStyle = `rgba(${r * gv | 0},${g * gv | 0},${b * gv | 0},0.55)`;
        c.fillRect(gx * px + rng() * (px - 2), gy * px + rng() * (px - 2), 2, 2);
      }
      if (key === 'salt' && rng() < 0.58) {
        // Cracked salt polygons: branching dark seams so the white pan
        // reads as ground with structure, not empty paper.
        c.strokeStyle = 'rgba(166,142,108,0.75)';
        c.lineWidth = 1;
        c.beginPath();
        let x = gx * px + rng() * px, y = gy * px + rng() * px;
        c.moveTo(x, y);
        for (let seg = 0; seg < 3; seg++) {
          x += (rng() - 0.5) * 11; y += (rng() - 0.5) * 11;
          c.lineTo(x, y);
        }
        c.stroke();
        if (rng() < 0.10) { // brine pool glinting in a salt hollow
          c.fillStyle = 'rgba(96,164,168,0.55)';
          c.beginPath();
          c.ellipse(gx * px + 3, gy * px + 3, 4.4, 2.2, rng() * 3, 0, 7);
          c.fill();
          c.fillStyle = 'rgba(230,250,250,0.7)';
          c.fillRect(gx * px + 1, gy * px + 2, 3, 1);
        } else if (rng() < 0.08) { // raked salt mound, shadow side
          c.fillStyle = 'rgba(255,252,242,0.9)';
          c.beginPath();
          c.moveTo(gx * px, gy * px + 5); c.lineTo(gx * px + 3, gy * px);
          c.lineTo(gx * px + 6, gy * px + 5); c.closePath(); c.fill();
          c.fillStyle = 'rgba(180,158,124,0.6)';
          c.beginPath();
          c.moveTo(gx * px + 3, gy * px); c.lineTo(gx * px + 6, gy * px + 5);
          c.lineTo(gx * px + 3, gy * px + 5); c.closePath(); c.fill();
        }
      } else if (key === 'mud' && rng() < 0.34) {
        c.fillStyle = 'rgba(150,190,196,0.5)';
        c.beginPath();
        c.ellipse(gx * px + 2, gy * px + 2, 3.4, 1.8, rng() * 3, 0, 7);
        c.fill();
      } else if (key === 'channel' && rng() < 0.4) {
        c.fillStyle = 'rgba(220,245,245,0.30)';
        c.fillRect(gx * px + rng() * 3, gy * px + rng() * 3, 2, 1);
      }
    }
  }
  return panCanvas;
}

function drawFlood(ctx, S) {
  const { cam, tideLevel, t } = S;
  if (tideLevel < 0.03) return;
  const { elev } = buildTerrain();
  const level = tideLevel * 0.8;
  const x0 = Math.max(0, Math.floor((cam.x - 800 / cam.scale) / CELL));
  const x1 = Math.min(GRID_W - 1, Math.ceil((cam.x + 800 / cam.scale) / CELL));
  const y0 = Math.max(0, Math.floor((cam.y - 480 / cam.scale) / CELL));
  const y1 = Math.min(GRID_H - 1, Math.ceil((cam.y + 480 / cam.scale) / CELL));
  ctx.fillStyle = 'rgba(46,110,140,0.55)';
  for (let gy = y0; gy <= y1; gy++) {
    for (let gx = x0; gx <= x1; gx++) {
      const e = elev[gy * GRID_W + gx];
      if (e >= level) continue;
      const depth = clamp((level - e) * 2.2, 0.25, 1);
      ctx.globalAlpha = 0.35 + depth * 0.45;
      // Overlapping ellipses so the flood edge reads as water, not tiles.
      ctx.beginPath();
      ctx.ellipse(w2sx(cam, gx * CELL + CELL / 2), w2sy(cam, gy * CELL + CELL / 2),
        CELL * cam.scale * 0.74, CELL * cam.scale * 0.58, 0, 0, 7);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(230,250,250,0.5)';
  ctx.lineWidth = 1.6;
  const rng = mulberry32(Math.floor(t * 2));
  ctx.beginPath();
  for (let i = 0; i < 46; i++) {
    const x = cam.x + (rng() - 0.5) * 1600, y = cam.y + (rng() - 0.5) * 950;
    if (!isFlooded(x, y, tideLevel)) continue;
    const sx = w2sx(cam, x), sy = w2sy(cam, y);
    ctx.moveTo(sx, sy); ctx.lineTo(sx + 16 + rng() * 22, sy + 2);
  }
  ctx.stroke();
}

function drawCauseways(ctx, S) {
  const { cam } = S;
  ctx.lineCap = 'round';
  for (const c of CAUSEWAYS) {
    ctx.strokeStyle = 'rgba(120,86,48,0.9)';
    ctx.lineWidth = 30 * cam.scale;
    ctx.beginPath();
    c.points.forEach(([x, y], i) => {
      const sx = w2sx(cam, x), sy = w2sy(cam, y);
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    });
    ctx.stroke();
    ctx.strokeStyle = 'rgba(90,62,34,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let s = 0; s < c.points.length - 1; s++) {
      const [ax, ay] = c.points[s], [bx, by] = c.points[s + 1];
      const len = Math.hypot(bx - ax, by - ay);
      const steps = Math.floor(len / 55);
      for (let i = 0; i <= steps; i++) {
        const t = i / Math.max(1, steps);
        const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
        const px = -(by - ay) / len, py = (bx - ax) / len;
        ctx.moveTo(w2sx(cam, x - px * 17), w2sy(cam, y - py * 17));
        ctx.lineTo(w2sx(cam, x + px * 17), w2sy(cam, y + py * 17));
      }
    }
    ctx.stroke();
    // Marker posts with lanterns along the planks: the safe route is
    // legible across the pan and pulls the eye village to village.
    for (let s = 0; s < c.points.length - 1; s++) {
      const [ax, ay] = c.points[s], [bx, by] = c.points[s + 1];
      const len = Math.hypot(bx - ax, by - ay);
      const steps = Math.floor(len / 230);
      for (let i = 1; i <= steps; i++) {
        const t = i / (steps + 1);
        const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
        const px = -(by - ay) / len, py = (bx - ax) / len;
        const side = i % 2 ? 1 : -1;
        const sx = w2sx(cam, x + px * 30 * side);
        const sy = w2sy(cam, y + py * 30 * side);
        if (sx < 270 || sx > 1010 || sy < 70 || sy > 645) continue;
        const ps = Math.max(0.55, cam.scale);
        ctx.strokeStyle = '#5d4326'; ctx.lineWidth = 3.4 * ps;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 30 * ps); ctx.stroke();
        ctx.fillStyle = 'rgba(255,183,3,0.35)';
        ctx.beginPath(); ctx.arc(sx, sy - 34 * ps, 11 * ps, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffb703';
        ctx.beginPath(); ctx.arc(sx, sy - 34 * ps, 4.6 * ps, 0, 7); ctx.fill();
        ctx.fillStyle = '#c75146';
        ctx.beginPath();
        ctx.moveTo(sx, sy - 30 * ps); ctx.lineTo(sx + 15 * ps, sy - 25 * ps);
        ctx.lineTo(sx, sy - 20 * ps); ctx.closePath(); ctx.fill();
      }
    }
  }
}

function drawRouteAndMarker(ctx, S) {
  const { cam, t, player, targetVillage, marker } = S;
  if (targetVillage != null) {
    const v = VILLAGES[targetVillage];
    ctx.strokeStyle = 'rgba(255,209,102,0.85)';
    ctx.lineWidth = 3.4;
    ctx.setLineDash([16, 13]); ctx.lineDashOffset = -t * 55;
    ctx.beginPath();
    ctx.moveTo(w2sx(cam, player.x), w2sy(cam, player.y));
    ctx.lineTo(w2sx(cam, v.x), w2sy(cam, v.y));
    ctx.stroke(); ctx.setLineDash([]);
  }
  if (marker) {
    const sx = w2sx(cam, marker.x), sy = w2sy(cam, marker.y);
    ctx.strokeStyle = '#ef476f'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 44); ctx.stroke();
    ctx.fillStyle = '#ef476f';
    ctx.beginPath(); ctx.moveTo(sx, sy - 44); ctx.lineTo(sx + 26, sy - 36);
    ctx.lineTo(sx, sy - 28); ctx.closePath(); ctx.fill();
    ctx.font = '700 17px system-ui, sans-serif'; ctx.textAlign = 'center';
    const mw = ctx.measureText('ROUTE MARK').width + 14;
    const mx = clamp(sx + 4, 290 + mw / 2, 990 - mw / 2);
    ctx.fillStyle = 'rgba(38,30,22,0.82)';
    ctx.beginPath(); ctx.roundRect(mx - mw / 2, sy + 3, mw, 19, 6); ctx.fill();
    ctx.fillStyle = '#ffb3c6';
    ctx.fillText('ROUTE MARK', mx, sy + 17);
  }
}

function drawStorm(ctx, S) {
  const { cam, t } = S;
  const fx = w2sx(cam, stormFrontX(t));
  if (fx < -200) return;
  const grad = ctx.createLinearGradient(fx - 560, 0, fx + 60, 0);
  grad.addColorStop(0, 'rgba(38,44,64,0.78)');
  grad.addColorStop(0.75, 'rgba(52,60,84,0.42)');
  grad.addColorStop(1, 'rgba(52,60,84,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, Math.min(1280, fx + 60), 720);
  ctx.strokeStyle = 'rgba(200,220,240,0.5)'; ctx.lineWidth = 1.6;
  const rng = mulberry32(Math.floor(t * 14));
  ctx.beginPath();
  for (let i = 0; i < 90; i++) {
    const x = fx - rng() * 620, y = rng() * 720;
    if (x < 0) continue;
    ctx.moveTo(x, y); ctx.lineTo(x + 13, y + 26);
  }
  ctx.stroke();
  if (fx > 60 && fx < 1220) {
    ctx.save();
    ctx.translate(fx - 26, 360); ctx.rotate(-Math.PI / 2);
    ctx.font = '700 17px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(230,238,250,0.9)';
    ctx.fillText('— STORM FRONT —', 0, 0);
    ctx.restore();
  }
}

export function drawWorld(ctx, S) {
  const { cam, t } = S;
  ctx.fillStyle = '#e9dfc9';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(bakePan(),
    w2sx(cam, 0), w2sy(cam, 0), WORLD_W * cam.scale, WORLD_H * cam.scale);
  drawFlood(ctx, S);
  drawCauseways(ctx, S);
  ctx.strokeStyle = 'rgba(230,250,250,0.4)'; ctx.lineWidth = 2.4;
  ctx.setLineDash([10, 26]); ctx.lineDashOffset = -t * 46;
  for (const line of CHANNELS) {
    ctx.beginPath();
    line.forEach(([x, y], i) => {
      const sx = w2sx(cam, x), sy = w2sy(cam, y);
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    });
    ctx.stroke();
  }
  ctx.setLineDash([]);
  drawRouteAndMarker(ctx, S);
  // Terrain zone labels: the ground names itself, with its speed rule.
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const [zx, zy, label] of ZONE_LABELS) {
    const sx = w2sx(cam, zx), sy = w2sy(cam, zy);
    const w = ctx.measureText(label).width + 16;
    if (sx - w / 2 < 276 || sx + w / 2 > 1004 || sy < 76 || sy > 636) continue;
    ctx.fillStyle = 'rgba(38,30,22,0.62)';
    ctx.beginPath(); ctx.roundRect(sx - w / 2, sy - 11, w, 22, 6); ctx.fill();
    ctx.fillStyle = 'rgba(255,247,224,0.95)';
    ctx.fillText(label, sx, sy + 4);
  }
  drawVillages(ctx, S);
  drawLandmarks(ctx, S);
  drawStorm(ctx, S);
  // Wind streaks: salt dust streaming downwind, denser in gusts.
  {
    const rng = mulberry32(Math.floor(t * 6));
    const dir = S.wind.dir;
    const len = 26 + S.wind.strength * 44 + S.wind.gust * 60;
    ctx.strokeStyle = `rgba(255,250,238,${0.20 + S.wind.gust * 0.35})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    const count = 26 + Math.floor(S.wind.gust * 40);
    for (let i = 0; i < count; i++) {
      const x = 276 + rng() * 728, y = 76 + rng() * 560;
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(dir) * len, y + Math.sin(dir) * len);
    }
    ctx.stroke();
  }
  const dim = 1 - daylightAt(t);
  if (dim > 0.02) {
    ctx.fillStyle = `rgba(30,36,64,${dim * 0.34})`;
    ctx.fillRect(0, 0, 1280, 720);
  }
}
