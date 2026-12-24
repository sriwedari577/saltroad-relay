// Poster-dense HUD: every system the game runs is labelled on screen —
// quest tracker, tide clock, wind compass, stamina/food/hull, minimap,
// discovery, market, caption band and controls footer. Panels overlay
// the world edges; the centre stays clear for riding.

import { CAPTION, SPEC_STRIP, DEADLINE, LETTER_COUNT, BEACON_COUNT,
  FOOD_PRICE, REPAIR_PRICE, TERRAIN, fmtTime, fmtDist, gradeFor,
  windFactor, CART_BASE, FOOT_SPEED, cartSpeed, footSpeed } from './config.js';
import { terrainAt, isFlooded } from './terrain.js';
import { VILLAGES, causewayPath } from './world-data.js';
import { currentTarget } from './quests.js';
import { tideStageAt, compassOf } from './tide-weather.js';
import { drawMinimap, discoveredPct } from './minimap.js';
import { nearestVillage } from './terrain.js';
import { polylineLength, clamp } from './random.js';
import { isMuted } from './audio.js';

const INK = '#fff7e0', GOLD = '#ffd166', DIM = '#d8c9a8';
const PANEL = 'rgba(34,27,20,0.88)', EDGE = 'rgba(217,164,65,0.75)';

function panel(ctx, x, y, w, h, title) {
  // Two-tone harbour planking so no flat colour field dominates.
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.clip();
  const tones = ['rgba(34,27,20,0.92)', 'rgba(52,40,28,0.92)', 'rgba(43,34,24,0.92)'];
  for (let sx = x, i = 0; sx < x + w; sx += 23, i++) {
    ctx.fillStyle = tones[i % 3];
    ctx.fillRect(sx, y, 23, h);
  }
  ctx.fillStyle = 'rgba(217,164,65,0.10)';
  for (let sy = y + 18; sy < y + h; sy += 36) ctx.fillRect(x, sy, w, 2);
  ctx.restore();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10);
  ctx.strokeStyle = EDGE; ctx.lineWidth = 1.6; ctx.stroke();
  if (title) {
    ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillStyle = GOLD;
    ctx.fillText(title, x + 12, y + 20);
    ctx.strokeStyle = 'rgba(217,164,65,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 12, y + 27); ctx.lineTo(x + w - 12, y + 27); ctx.stroke();
  }
}
function bar(ctx, x, y, w, h, frac, color) {
  ctx.fillStyle = 'rgba(255,247,224,0.16)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = color;
  const fw = clamp(frac, 0, 1) * w;
  if (fw > 2) {
    ctx.beginPath(); ctx.roundRect(x, y, fw, h, h / 2); ctx.fill();
  }
}
function text(ctx, str, x, y, font, color = INK, align = 'left') {
  ctx.font = font; ctx.textAlign = align; ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
const F = {
  body: '600 15px system-ui, sans-serif',
  small: '600 15.5px system-ui, sans-serif',
  bold: '700 15.5px system-ui, sans-serif',
  big: '700 21px Georgia, serif',
};

function drawTopBar(ctx, S) {
  panel(ctx, 12, 10, 1256, 50);
  text(ctx, 'SALTROAD RELAY', 26, 43, '700 27px Georgia, serif', GOLD);
  text(ctx, SPEC_STRIP, 292, 42, '600 15px system-ui, sans-serif', DIM);
  // Letters remaining as envelope pips.
  const done = S.quest.idx;
  for (let i = 0; i < LETTER_COUNT; i++) {
    const x = 748 + i * 34, y = 20;
    const gcol = i < done ? ({S:'#6a994e',A:'#6a994e',B:'#e9c46a',C:'#e07a5f',D:'#c75146'}[S.quest.delivered[i].grade] || '#6a994e') : null;
    ctx.fillStyle = i < done ? gcol : (i === done ? GOLD : 'rgba(255,247,224,0.25)');
    ctx.beginPath(); ctx.roundRect(x, y, 27, 19, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(58,46,32,0.9)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x + 13.5, y + 12); ctx.lineTo(x + 27, y);
    ctx.stroke();
    if (i < done) text(ctx, S.quest.delivered[i].grade, x + 13.5, y + 34,
      '700 14px system-ui, sans-serif', gcol, 'center');
  }
  text(ctx, `SCORE ${S.quest.score}`, 1010, 32, F.bold, INK, 'right');
  text(ctx, `BEST ${Math.max(S.best, S.quest.score)}`, 1010, 52, F.small, DIM, 'right');
  // Shell purse.
  ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 2.6;
  ctx.beginPath();
  for (let a = 0; a < Math.PI * 4.4; a += 0.35) {
    const r = 1.4 + a * 1.35;
    const px = 1046 + Math.cos(a) * r, py = 34 + Math.sin(a) * r * 0.82;
    if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  text(ctx, `${S.wallet.shells} shells`, 1066, 40, F.bold);
  text(ctx, isMuted() ? '♪ MUTED (N)' : '♪ SOUND ON (N)', 1254, 40, F.small, DIM, 'right');
}

function routeEstimates(S) {
  const target = currentTarget(S.quest);
  if (!target) return null;
  const v = target.village;
  const direct = Math.hypot(v.x - S.player.x, v.y - S.player.y);
  const bearing = Math.atan2(v.y - S.player.y, v.x - S.player.x);
  const align = Math.cos(bearing - S.wind.dir);
  // Measured-average estimator: direct legs cross mixed ground, so use
  // salt speed scaled by the observed leg-average terrain factor 0.70
  // rather than the single cell under the player.
  const sailSpeed = Math.max(40, cartSpeed('salt', false, align,
    Math.max(S.cart.trim, 0.85), S.cart.hull, 0) * 0.70);
  const near = nearestVillage(S.player.x, S.player.y);
  const path = causewayPath(near.index, target.villageIndex);
  const plankDist = Math.max(0, near.distance + (path ? polylineLength(path) : direct * 1.18) - 330); // player->graph->target minus deliver radius
  return {
    direct, bearing, align,
    sailSecs: direct / sailSpeed,
    plankSecs: plankDist / (footSpeed('causeway', false, false) * 1.21), // stamina-averaged sprint
  };
}

function drawQuest(ctx, S) {
  const x = 12, y = 68, w = 252, h = 158;
  panel(ctx, x, y, w, h, '✉ QUEST — STORM LETTERS');
  const target = currentTarget(S.quest);
  if (!target) {
    text(ctx, 'All 7 letters delivered!', x + 12, y + 56, F.bold, '#a7c957');
    return;
  }
  const est = routeEstimates(S);
  text(ctx, `Letter ${target.letterNo} of 7 → ${target.village.name}`,
    x + 12, y + 50, F.bold);
  text(ctx, `for ${target.recipient} · ${fmtDist(est.direct)}`, x + 12, y + 70, F.body, DIM);
  // Bearing arrow.
  const ax = x + w - 28, ay = y + 46;
  ctx.save(); ctx.translate(ax, ay); ctx.rotate(est.bearing);
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-9, -9); ctx.lineTo(-4, 0);
  ctx.lineTo(-9, 9); ctx.closePath(); ctx.fill();
  ctx.restore();
  text(ctx, 'SEAL DRYNESS', x + 12, y + 92, F.small, DIM);
  bar(ctx, x + 12, y + 98, w - 70, 11, S.quest.condition / 100,
    S.quest.condition > 60 ? '#7fd1c0' : S.quest.condition > 35 ? '#ffb703' : '#ef476f');
  text(ctx, `${Math.round(S.quest.condition)}% ${gradeFor(S.quest.condition)}`,
    x + w - 12, y + 108, F.bold, INK, 'right');
  const verdict = est.align > 0.45 ? 'TAILWIND — SAIL'
    : est.align < -0.45 ? 'HEADWIND — WALK' : 'CROSSWIND';
  text(ctx, verdict, x + 12, y + 128, '700 14px system-ui, sans-serif',
    est.align > 0.45 ? '#7fd1c0' : est.align < -0.45 ? '#ffb703' : DIM);
  text(ctx, `${est.sailSecs <= est.plankSecs ? 'fastest sail' : 'sail'} ~${Math.round(est.sailSecs)}s · ${est.plankSecs < est.sailSecs ? 'fastest+safest planks' : 'safest planks'} ~${Math.round(est.plankSecs)}s`,
    x + 12, y + 148, F.small, DIM);
}

function drawTide(ctx, S) {
  const x = 12, y = 234, w = 252, h = 96;
  panel(ctx, x, y, w, h, '🌊 TIDE CLOCK — DEADLINE');
  const left = DEADLINE - S.t;
  text(ctx, fmtTime(left), x + 12, y + 58, '700 34px Georgia, serif',
    left < 30 ? '#ef476f' : INK);
  text(ctx, 'to the tide bell', x + 96, y + 58, F.body, DIM);
  text(ctx, tideStageAt(S.t).label, x + w - 12, y + 91, F.small, '#8ecae6', 'right');
  bar(ctx, x + 12, y + 68, w - 24, 13, S.tideLevel, '#3e7d8c');
  ctx.fillStyle = GOLD;
  for (const frac of [0.25, 0.5, 0.75, 0.92]) {
    ctx.fillRect(x + 12 + (w - 24) * frac - 1, y + 66, 2, 17);
  }
  text(ctx, `tide ${Math.round(S.tideLevel * 100)}%`,
    x + 12, y + 91, F.small, DIM);
}

function drawWind(ctx, S) {
  const x = 12, y = 338, w = 252, h = 116;
  panel(ctx, x, y, w, h, '🧭 WIND — SAIL OR WALK?');
  const cx = x + 52, cy = y + 76, r = 29;
  ctx.strokeStyle = EDGE; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  text(ctx, 'N', cx, cy - r - 5, F.small, DIM, 'center');
  text(ctx, 'E', cx + r + 9, cy + 4, F.small, DIM, 'center');
  // Wind arrow (direction it blows toward) + gust ring.
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(S.wind.dir);
  ctx.fillStyle = '#8ecae6';
  ctx.beginPath(); ctx.moveTo(r - 4, 0); ctx.lineTo(-8, -9); ctx.lineTo(-2, 0);
  ctx.lineTo(-8, 9); ctx.closePath(); ctx.fill();
  ctx.restore();
  if (S.wind.gust > 0.25) {
    ctx.strokeStyle = `rgba(142,202,230,${0.4 + S.wind.gust * 0.6})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, r + 6, 0, 7); ctx.stroke();
  }
  const tx = x + 104;
  text(ctx, `blowing ${compassOf(S.wind.dir)}`, tx, y + 52, F.bold);
  text(ctx, `strength ${Math.round(S.wind.strength * 100)}%`, tx, y + 72, F.body, DIM);
  bar(ctx, tx, y + 80, w - 118, 10, S.wind.strength, '#8ecae6');
  text(ctx, S.wind.gust > 0.45 ? 'GUSTING — mind the hull!'
    : S.wind.gust > 0.2 ? 'gusts building' : 'steady air',
    tx, y + 106, F.small, S.wind.gust > 0.45 ? '#ffb703' : DIM);
  if (S.player.aboard) {
    text(ctx, `trim ${Math.round(S.cart.trim * 100)}%`, x + 12, y + h - 6, F.small, GOLD);
  }
}

function drawRider(ctx, S) {
  const x = 12, y = 462, w = 252, h = 178;
  panel(ctx, x, y, w, h, S.player.aboard ? '⛵ SAIL-CART — ABOARD' : '🥾 ON FOOT — STORM RIDER');
  const speed = S.player.aboard ? S.cart.speed : S.player.speedNow;
  text(ctx, `${Math.round(speed)}`, x + 12, y + 66, '700 36px Georgia, serif');
  text(ctx, 'u/s', x + 88, y + 66, F.body, DIM);
  text(ctx, TERRAIN[S.groundTerrain].label + (S.groundFlooded ? ' · FLOODED' : ''),
    x + w - 12, y + 46, '700 13px system-ui, sans-serif',
    S.groundFlooded ? '#8ecae6' : GOLD, 'right');
  text(ctx, S.player.aboard
    ? (S.windAlign > 0.45 ? 'TAILWIND RUN' : S.windAlign < -0.45
      ? 'INTO THE WIND — SLOW' : 'CROSSWIND REACH')
    : (S.groundTerrain === 'mud' ? 'BOOTS SINKING'
      : S.groundTerrain === 'channel' ? 'WADING — SEAL SOAKING'
      : S.groundTerrain === 'causeway' ? 'FASTEST ON FOOT'
      : 'DRY UNDERFOOT'),
    x + w - 12, y + 64, '700 12.5px system-ui, sans-serif', DIM, 'right');
  text(ctx, 'STAMINA', x + 12, y + 92, F.small, DIM);
  bar(ctx, x + 84, y + 83, w - 96, 11, S.player.stamina / 100,
    S.player.stamina > 30 ? '#a7c957' : '#ef476f');
  text(ctx, `🍰 food x${S.wallet.food} · F eat`, x + 12, y + 116, F.body);
  text(ctx, S.player.t < S.player.fedUntil ? 'regen x2 (fed)' : 'regen x1',
    x + w - 12, y + 116, F.small, DIM, 'right');
  text(ctx, 'CART HULL', x + 12, y + 140, F.small, DIM);
  bar(ctx, x + 84, y + 131, w - 96, 11, S.cart.hull / 100,
    S.cart.hull > 45 ? '#e9c46a' : '#ef476f');
  text(ctx, S.cart.hull <= 0 ? 'HULL BROKEN — third speed, repair at market (2)'
    : S.player.aboard ? 'W/S trim sail · E — step off anywhere' : 'E near cart — board',
    x + 12, y + 162, F.small, S.cart.hull <= 0 ? '#ef476f' : DIM);
}

function drawRightStack(ctx, S) {
  const x = 1016, w = 252;
  panel(ctx, x, 68, w, 196, '🗺 MINIMAP — ROUTE · M FULL MAP');
  drawMinimap(ctx, S, x + 10, 100, w - 20, 154);
  panel(ctx, x, 272, w, 92, '◆ DISCOVERY & BEACONS');
  text(ctx, `pan charted ${discoveredPct(S.fog)}%`, x + 12, 272 + 50, F.body);
  text(ctx, `beacons lit ${S.beaconsLit.size}/${BEACON_COUNT}`, x + w - 12, 272 + 50, F.body, GOLD, 'right');
  bar(ctx, x + 12, 272 + 58, w - 24, 10, discoveredPct(S.fog) / 100, '#c9a7eb');
  text(ctx, 'light a beacon (E) to chart its reach', x + 12, 272 + 84, F.small, DIM);

  const near = nearestVillage(S.player.x, S.player.y);
  const atMarket = near.distance < 300;
  panel(ctx, x, 372, w, 128, '🐚 MARKET — SHELLS');
  text(ctx, atMarket ? `${near.name} stall — open` : `nearest: ${near.name} ${fmtDist(near.distance)}`,
    x + 12, 372 + 50, F.bold, atMarket ? '#a7c957' : DIM);
  text(ctx, `1 — salt-cake food · ${FOOD_PRICE} shells`, x + 12, 372 + 74, F.body,
    atMarket ? INK : DIM);
  text(ctx, `2 — repair cart hull · ${REPAIR_PRICE} shells`, x + 12, 372 + 96, F.body,
    atMarket ? INK : DIM);
  text(ctx, `earned ${S.wallet.shellsEarned} · pickups ${S.pickupsFound}/42`,
    x + 12, 372 + 118, F.small, DIM);

  panel(ctx, x, 508, w, 132, '🏁 RUN LEDGER');
  const rows = [
    ['distance ridden', fmtDist(S.stats.distance)],
    ['letters graded', S.quest.delivered.map((d) => d.grade).join(' ') || '—'],
    ['best score', `${Math.max(S.best, S.quest.score)}`],
    ['storm front', S.stormNear ? 'AT YOUR BACK — RUN' : 'closing from W'],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, x + 12, 508 + 50 + i * 22, F.small, DIM);
    text(ctx, v, x + w - 12, 508 + 50 + i * 22, F.body, INK, 'right');
  });
}

function drawBottomBand(ctx, S) {
  panel(ctx, 12, 648, 1256, 62);
  text(ctx, CAPTION, 26, 676, '700 17.5px system-ui, sans-serif', GOLD);
  text(ctx, SPEC_STRIP + ' · light 6 beacons · beat the bell',
    26, 698, '600 13.5px system-ui, sans-serif', DIM);
  text(ctx, 'WASD move · Shift sprint · E interact · M map · click mark · 1/2 market · F eat · H help · N mute · R restart',
    1254, 698, '600 12.5px system-ui, sans-serif', DIM, 'right');
}

function drawToast(ctx, S) {
  if (S.t > S.toast.until || !S.toast.text) return;
  ctx.font = '700 17px system-ui, sans-serif';
  const w = ctx.measureText(S.toast.text).width + 44;
  const x = 640 - w / 2, y = 72;
  ctx.fillStyle = 'rgba(38,30,22,0.92)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 40, 10); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, S.toast.text, 640, y + 27, '700 17px system-ui, sans-serif', INK, 'center');
}

export function drawHud(ctx, S) {
  // Poster frame: solid margin in the panel tone so nothing touches
  // the canvas edge and the border reads as one deliberate inset.
  ctx.strokeStyle = '#3a332b'; ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 1266, 706);
  ctx.strokeStyle = EDGE; ctx.lineWidth = 1.6;
  ctx.strokeRect(13, 13, 1254, 694);
  drawTopBar(ctx, S);
  drawQuest(ctx, S);
  drawTide(ctx, S);
  drawWind(ctx, S);
  drawRider(ctx, S);
  drawRightStack(ctx, S);
  drawBottomBand(ctx, S);
  drawToast(ctx, S);
}

function overlayBox(ctx, w, h) {
  ctx.fillStyle = 'rgba(24,20,16,0.78)';
  ctx.fillRect(0, 0, 1280, 720);
  const x = 640 - w / 2, y = 360 - h / 2;
  ctx.fillStyle = 'rgba(40,32,24,0.97)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4; ctx.stroke();
  return { x, y };
}

export function drawTitle(ctx, S) {
  const { x, y } = overlayBox(ctx, 760, 470);
  text(ctx, 'SALTROAD RELAY', 640, y + 78, '700 52px Georgia, serif', GOLD, 'center');
  text(ctx, SPEC_STRIP, 640, y + 112, '600 18px system-ui, sans-serif', DIM, 'center');
  const lines = [
    'A storm is walking in from the west and the tide is rising.',
    'Ride the salt pan, sail the mudflats, walk the causeways —',
    'deliver 7 sealed storm letters before the tide bell rings.',
    '',
    'WASD / arrows — move & steer      Shift — sprint (stamina)',
    'E — board cart / deliver / light beacon      W/S aboard — sail trim',
    'M — full map      click — route mark      1/2 — market buy/repair',
    'F — eat      H — help      P — pause      R — restart      N — mute',
    '',
    CAPTION,
  ];
  lines.forEach((line, i) => {
    text(ctx, line, 640, y + 152 + i * 27,
      i === lines.length - 1 ? '700 14.5px system-ui, sans-serif' : F.body,
      i === lines.length - 1 ? GOLD : INK, 'center');
  });
  const pulse = 0.65 + Math.sin(S.t * 4) * 0.35;
  ctx.globalAlpha = pulse;
  text(ctx, '— press any key or click to ride —', 640, y + 438, F.bold, '#a7c957', 'center');
  ctx.globalAlpha = 1;
}

export function drawHelp(ctx) {
  const { y } = overlayBox(ctx, 820, 520);
  text(ctx, 'RIDER’S HANDBOOK', 640, y + 58, '700 34px Georgia, serif', GOLD, 'center');
  const lines = [
    ['THE JOB', 'Deliver 7 storm letters in order before the tide bell (3:05).'],
    ['TERRAIN', 'Planks fastest on foot · mudflat slows boots, cart glides ·'],
    ['', 'channels wade slow and soak the seal · flood spreads low→high.'],
    ['SAIL-CART', 'E boards/leaves anywhere. Full trim, dry salt: downwind 3.2x;'],
    ['', 'into the wind 0.8x — get off and walk the causeway. W/S trim.'],
    ['LETTERS', 'Dry seals grade S. Wading soaks 6%/s, afloat 3.5%/s.'],
    ['SHELLS', 'Deliveries +8, beacons +5, pickups +2. Market: food 4, repair 6.'],
    ['BEACONS', '6 landmark braziers: E lights one, charts the map around it.'],
    ['MAP', 'M full map with fog. Click sets a route mark. Gold = letter route.'],
    ['KEYS', 'WASD/arrows · Shift sprint · E interact · F eat · N mute · R restart'],
  ];
  lines.forEach(([k, v], i) => {
    text(ctx, k, 640 - 370, y + 104 + i * 34, '700 15px system-ui, sans-serif', GOLD);
    text(ctx, v, 640 - 240, y + 104 + i * 34, F.body);
  });
  text(ctx, 'H / Esc — back to the pan', 640, y + 488, F.bold, '#a7c957', 'center');
}

export function drawEnd(ctx, S, won) {
  const { y } = overlayBox(ctx, 720, 520);
  text(ctx, won ? 'ALL LETTERS DELIVERED' : 'THE TIDE BELL RINGS',
    640, y + 70, '700 40px Georgia, serif', won ? '#a7c957' : '#ef476f', 'center');
  text(ctx, won
    ? `Seven villages shuttered against the storm, ${fmtTime(DEADLINE - S.t)} to spare.`
    : `${S.quest.idx} of 7 letters landed before the pan went under.`,
    640, y + 104, F.body, DIM, 'center');
  S.quest.delivered.forEach((d, i) => {
    const ry = y + 146 + i * 30;
    text(ctx, `${i + 1}. ${d.village}`, 640 - 260, ry, F.body);
    text(ctx, `seal ${d.condition}%`, 640 + 60, ry, F.body, DIM, 'right');
    text(ctx, d.grade, 640 + 130, ry, '700 19px Georgia, serif', GOLD, 'center');
    text(ctx, `${d.score}`, 640 + 260, ry, F.body, INK, 'right');
  });
  const ly = y + 146 + Math.max(1, S.quest.delivered.length) * 30 + 18;
  text(ctx, won ? `tide/hull bonus ${S.winBonus >= 0 ? '+' : ''}${S.winBonus} (hull ${Math.round(S.cart.hull)}%)` : 'no tide bonus', 640 - 260, ly, F.body, DIM);
  text(ctx, `FINAL SCORE ${S.quest.score}`, 640, ly + 44,
    '700 30px Georgia, serif', GOLD, 'center');
  text(ctx, `best ${Math.max(S.best, S.quest.score)} · charted ${discoveredPct(S.fog)}% · ` +
    `beacons ${S.beaconsLit.size}/${BEACON_COUNT} · shells earned ${S.wallet.shellsEarned}`,
    640, ly + 78, F.body, DIM, 'center');
  text(ctx, 'R / Enter — ride again', 640, y + 488, F.bold, '#a7c957', 'center');
}
