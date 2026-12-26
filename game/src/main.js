
import { VIEW_W, VIEW_H, DEADLINE, BEACON_SHELLS, PICKUP_SHELLS,
  WET_RATE_FOOT, WET_RATE_CART } from './config.js';
import { VILLAGES, LANDMARKS, PICKUPS, ROUTE } from './world-data.js';
import { terrainAt, isFlooded, nearestVillage } from './terrain.js';
import { windAt, tideLevelAt, tideStageAt, stormFrontX, stormFactor } from './tide-weather.js';
import { createPlayer, stepPlayer, strideBeat, regenAboard } from './player.js';
import { createCart, stepCart, alignmentOf, BOARD_RANGE } from './vehicle.js';
import { createQuest, currentTarget, soakLetter, deliverLetter,
  checkEnd, winBonus } from './quests.js';
import { createWallet, earnShells, buyFood, repairCart, eatFood } from './inventory-market.js';
import { createNpcs, stepNpcs, speak, recipientOf } from './npcs.js';
import { createInput } from './input.js';
import { createFog, revealAt } from './minimap.js';
import { makeCamera, s2wx, s2wy } from './camera.js';
import { drawWorld } from './render-world.js';
import { drawActors, spawnParticle, stepParticles } from './render-actors.js';
import { drawHud, drawTitle, drawHelp, drawEnd } from './hud.js';
import { drawFullMap } from './minimap.js';
import * as audio from './audio.js';
import { mulberry32, clamp, dist } from './random.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W; canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shotName = params.get('shot');

const BEST_KEY = 'saltroad-relay-best';
let best = 0;
try { best = Math.max(0, Math.floor(Number(localStorage.getItem(BEST_KEY)) || 0)); } catch { best = 0; }

function freshState() {
  const home = VILLAGES[0];
  const S = {
    mode: 'title', t: 0, seed,
    cam: makeCamera(),
    player: createPlayer(home.x + 60, home.y + 90),
    cart: createCart(home.x + 150, home.y + 40),
    quest: createQuest(),
    wallet: createWallet(),
    fog: createFog(),
    beaconsLit: new Set(),
    pickups: PICKUPS.map((p) => ({ ...p })),
    pickupsFound: 0,
    npcs: createNpcs(seed),
    particles: [],
    marker: null,
    toast: { text: '', until: -1 },
    best, winBonus: 0,
    stats: { distance: 0 },
    wind: windAt(0), tideLevel: 0, windAlign: 0,
    groundTerrain: 'village', groundFlooded: false,
    targetVillage: null, stormNear: false,
    stageIdx: 0, rng: mulberry32(seed * 31 + 5),
    mapOpen: false, helpOpen: false, paused: false,
  };
  S.cam.x = S.player.x; S.cam.y = S.player.y;
  revealAt(S.fog, S.player.x, S.player.y, 850);
  syncDerived(S);
  return S;
}

let S = freshState();
const input = createInput(canvas, () => {
  audio.startAudio();
  if (S.mode === 'title') startRun();
});

function toast(text, secs = 3.6) {
  S.toast = { text, until: S.t + secs };
  if (statusEl) statusEl.textContent = text;
}
function startRun() {
  S.t = 0;
  S.mode = 'play';
  toast('✉ Letter 1 of 7 — ride east to Saltmere. Beat the tide bell!', 4.5);
}
function restart() {
  const keepBest = S.best;
  S = freshState();
  S.best = keepBest;
  S.mode = 'play';
  toast('✉ Letter 1 of 7 — ride east to Saltmere. Beat the tide bell!', 4.5);
}

function syncDerived(S) {
  S.wind = windAt(S.t);
  S.tideLevel = tideLevelAt(S.t);
  const target = currentTarget(S.quest);
  S.targetVillage = target ? target.villageIndex : null;
  const px = S.player.aboard ? S.cart.x : S.player.x;
  const py = S.player.aboard ? S.cart.y : S.player.y;
  S.groundTerrain = terrainAt(px, py);
  S.groundFlooded = isFlooded(px, py, S.tideLevel);
  S.windAlign = alignmentOf(S.cart.angle, S.wind.dir);
  S.stormNear = S.player.x < stormFrontX(S.t);
}

function saveBest() {
  if (S.quest.score > S.best) {
    S.best = S.quest.score;
    try { localStorage.setItem(BEST_KEY, String(S.best)); } catch { /* offline */ }
  }
}

function doDeliver() {
  const receipt = deliverLetter(S.quest);
  if (!receipt) return;
  earnShells(S.wallet, receipt.shells);
  const npc = recipientOf(S.npcs, VILLAGES.findIndex((v) => v.name === receipt.village));
  if (npc) speak(npc, S.t, `Seal grade ${receipt.grade}! We shutter tonight.`);
  for (let i = 0; i < 16; i++) {
    spawnParticle(S, 'spark', S.player.x, S.player.y - 30,
      (S.rng() - 0.5) * 130, -40 - S.rng() * 90);
  }
  audio.chime(); audio.coin();
  toast(receipt.finished
    ? `✉ ${receipt.village} — last letter! Grade ${receipt.grade}, +${receipt.shells} shells`
    : `✉ Delivered to ${receipt.recipient}, ${receipt.village} — grade ${receipt.grade}, +${receipt.shells} shells`);
}

function doBeacon(index) {
  const lm = LANDMARKS[index];
  S.beaconsLit.add(index);
  revealAt(S.fog, lm.x, lm.y, 1550);
  earnShells(S.wallet, BEACON_SHELLS); S.quest.score += 150;
  audio.beaconLight(); audio.coin();
  toast(`◆ ${lm.name} beacon lit — map charted, +${BEACON_SHELLS} shells +150 score`);
}

function interact() {
  const p = S.player;
  const target = currentTarget(S.quest);
  if (target && dist(p.x, p.y, target.village.x, target.village.y) < 330) {
    doDeliver(); return;
  }
  const beaconIdx = LANDMARKS.findIndex((lm, i) =>
    lm.beacon && !S.beaconsLit.has(i) && dist(p.x, p.y, lm.x, lm.y) < 240);
  if (beaconIdx >= 0) { doBeacon(beaconIdx); return; }
  if (p.aboard) {
    p.aboard = false;
    p.x = S.cart.x - Math.sin(S.cart.angle) * 70;
    p.y = S.cart.y + Math.cos(S.cart.angle) * 70;
    p.vx = 0; p.vy = 0;
    audio.sailFlap();
    toast('Stepped off the sail-cart');
    return;
  }
  if (dist(p.x, p.y, S.cart.x, S.cart.y) < BOARD_RANGE) {
    p.aboard = true;
    audio.sailFlap();
    toast('⛵ Aboard — A/D steer, W/S trim sail, E step off');
    return;
  }
  const npc = S.npcs.find((n) => dist(p.x, p.y, n.x, n.y) < 120);
  if (npc) {
    const cur = target && npc.recipient && npc.village === target.villageIndex;
    speak(npc, S.t, cur ? (S.stormNear ? 'Storm is on us — reef that sail, rider!'
      : 'You carry my letter? Mind the wind on the pan.')
      : npc.recipient ? (ROUTE.indexOf(npc.village) < S.quest.idx ? 'Seal held dry — thank you, rider.' : 'No letter for me yet — keep riding.') : undefined);
    return; }
  toast('Nothing here — E boards, delivers, lights beacons');
}

function handleAction(action) {
  if (action === 'mute') { toast(audio.setMuted(!audio.isMuted()) ? '♪ Sound muted' : '♪ Sound on'); return; }
  if (S.mode === 'title') { startRun(); return; }
  if (S.mode === 'win' || S.mode === 'lose') {
    if (action === 'restart' || action === 'confirm') restart();
    return;
  }
  switch (action) {
    case 'interact': if (!S.mapOpen && !S.helpOpen && !S.paused && S.t >= (S.repairUntil || 0)) interact(); break;
    case 'map': S.mapOpen = !S.mapOpen; break;
    case 'help': S.helpOpen = !S.helpOpen; break;
    case 'pause': S.paused = !S.paused; toast(S.paused ? 'Paused — P to ride on' : 'Riding on'); break;
    case 'close': S.mapOpen = false; S.helpOpen = false; S.paused = false; break;
    case 'restart': restart(); break;
    case 'eat': {
      if (S.mapOpen || S.helpOpen || S.paused || S.t < (S.repairUntil || 0)) break;
      const r = eatFood(S.wallet, S.player);
      toast(r.why); if (r.ok) audio.coin(); break;
    }
    case 'buy-food': case 'repair': {
      if (S.mapOpen || S.helpOpen || S.paused || S.t < (S.repairUntil || 0)) break;
      const near = nearestVillage(S.player.x, S.player.y);
      if (S.player.aboard) { toast('Step off at the stall to trade'); break; }
      if (near.distance >= 300) { toast(`Market is at ${near.name} — ride there first`); break; }
      if (action === 'repair' && dist(S.cart.x, S.cart.y,
        VILLAGES[near.index].x, VILLAGES[near.index].y) >= 300) {
        toast('Bring the cart to the stall to repair it'); break; }
      const r = action === 'repair' && (S.quest.done || S.quest.idx >= 5) ? { ok: false, why: 'Last 2 letters — no more repairs' } : action === 'buy-food' ? buyFood(S.wallet) : repairCart(S.wallet, S.cart);
      toast(r.why); if (r.ok) { audio.coin(); if (action === 'repair') { S.repairUntil = S.t + 1.5; S.cart.speed = 0; } }
      break;
    }
    default: break;
  }
}

function handleClick(rawClick) {
  const click = { x: (rawClick.x - 64) / 0.9, y: (rawClick.y - 36) / 0.9 };
  if (S.mode === 'title') { startRun(); return; }
  if (S.mode !== 'play' || S.mapOpen || S.helpOpen || S.paused || S.t < (S.repairUntil || 0)) return;
  if (click.x < 272 || click.x > 1008 || click.y < 68 || click.y > 640) return;
  const wx = s2wx(S.cam, click.x), wy = s2wy(S.cam, click.y);
  const target = currentTarget(S.quest);
  const nearTarget = target &&
    dist(wx, wy, target.village.x, target.village.y) < 260 &&
    dist(S.player.x, S.player.y, target.village.x, target.village.y) < 330;
  const nearNpc = S.npcs.some((n) =>
    dist(wx, wy, n.x, n.y) < 90 && dist(S.player.x, S.player.y, n.x, n.y) < 120);
  if (nearTarget || nearNpc) { interact(); return; }
  S.marker = { x: clamp(wx, 60, 8940), y: clamp(wy, 60, 5940) };
  toast('⚑ Route mark set — shown on minimap');
}

function stepWorld(dt) {
  S.t += dt;
  syncDerived(S);
  const held = input.held;
  const beforeX = S.player.x, beforeY = S.player.y;
  const repairing = S.t < (S.repairUntil || 0);
  if (repairing) { S.cart.speed = 0; S.player.vx = 0; S.player.vy = 0; }
  else if (S.player.aboard) {
    regenAboard(S.player, dt);
    const { terrain, flooded } = stepCart(S.cart, held, S.wind, S.tideLevel, dt, stormFactor(S.cart.x, S.t, 'cart', S.cart.trim));
    S.player.x = S.cart.x; S.player.y = S.cart.y;
    S.player.face = S.cart.angle;
    if (terrain === 'channel' || flooded) {
      soakLetter(S.quest, WET_RATE_CART, dt);
      if (S.rng() < dt * 3) audio.splash();
      if (terrain === 'channel' && S.cart.speed > 60 && S.rng() < dt * 2) audio.thud();
      if (S.rng() < 0.5) {
        spawnParticle(S, 'wake',
          S.cart.x - Math.cos(S.cart.angle) * 46,
          S.cart.y - Math.sin(S.cart.angle) * 46);
      }
    } else if (S.cart.speed > 170 && S.rng() < 0.85) {
      spawnParticle(S, 'dust',
        S.cart.x - Math.cos(S.cart.angle) * 40,
        S.cart.y - Math.sin(S.cart.angle) * 40,
        -Math.cos(S.cart.angle) * 46, -Math.sin(S.cart.angle) * 46);
    }
    if (S.cart.speed > 60 && S.rng() < 0.9) {
      const px = -Math.sin(S.cart.angle), py = Math.cos(S.cart.angle);
      for (const side of [-1, 1]) {
        spawnParticle(S, 'print',
          S.cart.x + px * 17 * side, S.cart.y + py * 17 * side);
      }
    }
  } else {
    const footStorm = stormFactor(S.player.x, S.t, 'foot');
    const { terrain, flooded, sprinting } = stepPlayer(S.player, held, S.tideLevel, dt, footStorm);
    // walking a causeway never strands the sail-cart at the last village.
    if (dist(S.player.x, S.player.y, S.cart.x, S.cart.y) < 170) {
      const tx = S.player.x - Math.cos(S.player.face) * 78;
      const ty = S.player.y - Math.sin(S.player.face) * 78;
      S.cart.x += (tx - S.cart.x) * Math.min(1, dt * 3.2 * footStorm);
      S.cart.y += (ty - S.cart.y) * Math.min(1, dt * 3.2 * footStorm);
      S.cart.angle = S.player.face; S.cart.speed = 0;
    }
    if (terrain === 'channel') soakLetter(S.quest, WET_RATE_FOOT, dt);
    else if (flooded) soakLetter(S.quest, WET_RATE_FOOT * 0.5, dt);
    if (strideBeat(S.player, sprinting)) {
      const wet = terrain === 'channel' || flooded;
      audio.footstep(wet);
      spawnParticle(S, wet ? 'splash' : 'print', S.player.x, S.player.y + 12,
        (S.rng() - 0.5) * 26, wet ? -34 : 0);
    }
  }
  S.stats.distance += Math.hypot(S.player.x - beforeX, S.player.y - beforeY);

  for (const p of S.pickups) {
    if (!p.taken && dist(S.player.x, S.player.y, p.x, p.y) < 58) {
      p.taken = true; S.pickupsFound += 1;
      earnShells(S.wallet, PICKUP_SHELLS);
      audio.coin();
      for (let i = 0; i < 7; i++) {
        spawnParticle(S, 'spark', p.x, p.y, (S.rng() - 0.5) * 90, -50 - S.rng() * 60);
      }
      toast(`🐚 +${PICKUP_SHELLS} shells (${S.wallet.shells} in purse)`, 1.8);
    }
  }

  stepNpcs(S.npcs, S.t, dt, S.rng);
  stepParticles(S, dt);
  revealAt(S.fog, S.player.x, S.player.y, 760);

  const stage = tideStageAt(S.t);
  const stageIdx = [0, 0.25, 0.5, 0.75, 0.92].filter((a) => S.tideLevel >= a).length - 1;
  if (stageIdx > S.stageIdx) {
    S.stageIdx = stageIdx;
    audio.bell(stageIdx >= 3);
    toast(`🔔 ${stage.label} — ${Math.ceil(DEADLINE - S.t)}s to the bell`);
  }

  const lookX = S.player.aboard ? Math.cos(S.cart.angle) * 130 : S.player.vx * 0.55;
  const lookY = S.player.aboard ? Math.sin(S.cart.angle) * 90 : S.player.vy * 0.55;
  const ease = 1 - Math.exp(-3.4 * dt);
  S.cam.x += (S.player.x + lookX - S.cam.x) * ease;
  S.cam.y += (S.player.y + lookY - S.cam.y) * ease;
  S.cam.x = clamp(S.cam.x, 620, 8380);
  S.cam.y = clamp(S.cam.y, 400, 5600);

  audio.updateWind(S.wind.strength, S.wind.gust,
    S.player.aboard ? S.cart.speed : S.player.speedNow);

  const end = checkEnd(S.quest, S.t);
  if (end === 'win') {
    S.winBonus = winBonus(S.t, S.cart.hull, S.cart.wearTotal || 0);
    S.quest.score += S.winBonus;
    S.mode = 'win'; saveBest(); audio.winFanfare();
  } else if (end === 'lose') {
    S.mode = 'lose'; saveBest(); audio.loseDrone();
  }
  syncDerived(S);
}

function render() {
  ctx.fillStyle = '#171208';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(64, 36); ctx.scale(0.9, 0.9);
  ctx.beginPath(); ctx.rect(0, 0, VIEW_W, VIEW_H); ctx.clip();
  drawWorld(ctx, S);
  drawActors(ctx, S);
  drawHud(ctx, S);
  if (S.mapOpen) drawFullMap(ctx, S);
  if (S.helpOpen) drawHelp(ctx);
  if (S.paused && S.mode === 'play') {
    ctx.fillStyle = 'rgba(24,20,16,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.font = '700 44px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.fillText('PAUSED', 640, 352);
    ctx.font = '600 17px system-ui, sans-serif'; ctx.fillStyle = '#fff7e0';
    ctx.fillText('P — ride on · H — handbook · R — restart', 640, 390);
  }
  if (S.mode === 'title') drawTitle(ctx, S);
  if (S.mode === 'win') drawEnd(ctx, S, true);
  if (S.mode === 'lose') drawEnd(ctx, S, false);
  ctx.restore();
  ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 3;
  ctx.strokeRect(62, 34, VIEW_W - 124, VIEW_H - 68);
  ctx.fillStyle = '#d9a441';
  for (const [cx, cy] of [[62, 34], [VIEW_W - 62, 34], [62, VIEW_H - 34], [VIEW_W - 62, VIEW_H - 34]]) {
    ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 7); ctx.fill();
  }
}

window.__saltroad = () => ({
  mode: S.mode, t: +S.t.toFixed(1), letter: S.quest.idx,
  score: S.quest.score, shells: S.wallet.shells,
  x: Math.round(S.player.x), y: Math.round(S.player.y),
  aboard: S.player.aboard, cartSpeed: Math.round(S.cart.speed),
  mapOpen: S.mapOpen, helpOpen: S.helpOpen, paused: S.paused,
  beacons: S.beaconsLit.size,
});

if (shotName) {
  S.mode = 'play';
  const script = stageShot(S, shotName, { toast, revealAt, syncDerived });
  const dt = 1 / 60;
  const steps = Math.round((script?.seconds ?? 2) / dt);
  for (let i = 0; i < steps; i++) {
    if (script?.drive) script.drive(S, input, i * dt);
    stepWorld(dt);
    if (S.mode !== 'play') break;
  }
  if (script?.finish) script.finish(S, { toast, syncDerived });
  syncDerived(S);
  render();
  window.__shotReady = true;
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    for (const action of input.drainActions()) handleAction(action);
    for (const click of input.drainClicks()) handleClick(click);
    if (S.mode === 'play' && !S.mapOpen && !S.helpOpen && !S.paused) {
      stepWorld(dt);
    } else {
      audio.updateWind(S.wind.strength, S.wind.gust, 0, 0.25);
      if (S.mode === 'title') {
      S.t += dt * 0.25; // gentle ambient behind the title
      syncDerived(S);
      stepNpcs(S.npcs, S.t, dt, S.rng);
      stepParticles(S, dt);
      }
    }
    render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
