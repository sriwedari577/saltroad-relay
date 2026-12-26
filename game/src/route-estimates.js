// Route planner maths: sail vs planks ETA for the current letter.
// Line integral along the direct route: terrain, flood, wind veer and
// storm drag sampled per segment at the time the rider would reach it,
// time accumulated as segment length / segment speed (reciprocal, not
// 0.92 steering/acceleration calibration on segment speed;
// arithmetic-mean drag). Actual trim/hull/gust, no floors; boarding
// and stepping-off time included. Calibrated leg-start gate in
// selftest.mjs against the stop-330 physical sim.

import { FOOT_SPEED, cartSpeed, footSpeed } from './config.js';
import { plankDistance } from './world-data.js';
import { currentTarget } from './quests.js';
import { stormFactor, windAt, tideLevelAt } from './tide-weather.js';
import { terrainAt, isFlooded } from './terrain.js';

const SEGMENTS = 24;

export function routeEstimates(S) {
  const target = currentTarget(S.quest);
  if (!target) return null;
  const v = target.village;
  const direct = Math.hypot(v.x - S.player.x, v.y - S.player.y);
  const bearing = Math.atan2(v.y - S.player.y, v.x - S.player.x);
  const align = Math.cos(bearing - S.wind.dir);
  const travel = Math.max(0, direct - 330);
  const segLen = travel / SEGMENTS;
  let sailSecs = 0, t = S.t;
  for (let i = 0; i < SEGMENTS && travel > 0; i++) {
    const f = (i + 0.5) / SEGMENTS;
    const sx = S.player.x + (v.x - S.player.x) * (travel / direct) * f;
    const sy = S.player.y + (v.y - S.player.y) * (travel / direct) * f;
    const wind = windAt(t);
    const segAlign = Math.cos(bearing - wind.dir);
    const speed = cartSpeed(terrainAt(sx, sy),
      isFlooded(sx, sy, tideLevelAt(t)), segAlign,
      S.cart.trim, S.cart.hull, wind.gust) *
      stormFactor(sx, t, 'cart', S.cart.trim) * 0.91;
    const dt = segLen / speed;
    sailSecs += dt; t += dt;
  }
  const cartDist = Math.hypot(S.cart.x - S.player.x, S.cart.y - S.player.y);
  const boardSecs = S.player.aboard ? 0
    : Math.max(0, cartDist - 135) / FOOT_SPEED + 0.8;
  const plankDist = plankDistance(S.player.x, S.player.y, target.villageIndex); // already credits deliver radius
  // Plank pace calibrated to the causeway sim (stamina, switches,
  // corners): effective ~0.85 of causeway foot speed, not sprint pace.
  const plankSpeed = footSpeed('causeway', false, false) * 1.12;
  const rawPlank = plankDist / plankSpeed;
  let plankSecs = 0; t = S.t;
  const pSeg = plankDist / SEGMENTS;
  for (let i = 0; i < SEGMENTS && plankDist > 0; i++) {
    const f = (i + 0.5) / SEGMENTS;
    const sx = S.player.x + (v.x - S.player.x) * f;
    const dt = pSeg / (plankSpeed * stormFactor(sx, t, 'foot'));
    plankSecs += dt; t += dt;
  }
  if (direct <= 330) plankSecs = 0;
  else plankSecs += S.player.aboard ? 0.8 : 0;
  const sailStorm = sailSecs > 0
    ? Math.min(1, (travel / (cartSpeed('salt', false, align,
      S.cart.trim, S.cart.hull, S.wind.gust))) / sailSecs) : 1;
  const plankStorm = rawPlank > 0 && direct > 330
    ? Math.min(1, rawPlank / Math.max(0.001, plankSecs - (S.player.aboard ? 0.8 : 0))) : 1;
  return { direct, bearing, align, sailStorm, plankStorm,
    sailSecs: direct <= 330 ? 0 : sailSecs + boardSecs, plankSecs };
}
