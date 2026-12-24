// SALTROAD RELAY selftest: counts, caption truth, terrain/wind maths,
// quest win/lose transitions, market logic, and a balance simulation
// that rides two route policies over the real terrain and wind schedule.
// Run: node selftest.mjs   (exit 1 on any failure)

import {
  FOOT_SPEED, CART_BASE, WIND_DOWN, WIND_UP, DEADLINE, TERRAIN,
  windFactor, cartSpeed, footSpeed, gradeFor, LETTER_COUNT,
} from './game/src/config.js';
import { VILLAGES, LANDMARKS, ROUTE, HOME, causewayPath, routeLegs }
  from './game/src/world-data.js';
import { terrainAt, isFlooded, terrainCounts } from './game/src/terrain.js';
import { windAt, tideLevelAt } from './game/src/tide-weather.js';
import { createQuest, deliverLetter, checkEnd, soakLetter } from './game/src/quests.js';
import { createWallet, earnShells, buyFood, repairCart, eatFood }
  from './game/src/inventory-market.js';
import { polylineLength } from './game/src/random.js';

let passed = 0, failed = 0;
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log(`  ok   ${name}${detail ? ` — ${detail}` : ''}`); }
  else { failed++; console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`); }
}

console.log('counts & caption truth');
check('9 villages', VILLAGES.length === 9, `${VILLAGES.length}`);
check('7 letters in route', ROUTE.length === 7 && LETTER_COUNT === 7);
check('12 landmarks', LANDMARKS.length === 12, `${LANDMARKS.length}`);
check('6 beacons', LANDMARKS.filter((l) => l.beacon).length === 6);
const downRatio = (CART_BASE * WIND_DOWN) / FOOT_SPEED;
const upRatio = (CART_BASE * WIND_UP) / FOOT_SPEED;
check('caption downwind 3.2x', Math.abs(downRatio - 3.2) < 0.05,
  `${CART_BASE * WIND_DOWN} u/s vs foot ${FOOT_SPEED} = ${downRatio.toFixed(2)}x`);
check('caption upwind 0.8x', Math.abs(upRatio - 0.8) < 0.05,
  `${(CART_BASE * WIND_UP).toFixed(0)} u/s = ${upRatio.toFixed(2)}x`);
check('windFactor ends exact',
  windFactor(1) === WIND_DOWN && windFactor(-1) === WIND_UP);
check('mudflat: cart glides, boots sink',
  TERRAIN.mud.cart > 1 && TERRAIN.mud.foot < 0.6);
check('causeway: boots fastest, cart rattles',
  TERRAIN.causeway.foot > 1 && TERRAIN.causeway.cart < 1);
check('channel wade is slowest foot', TERRAIN.channel.foot === 0.45);
const counts = terrainCounts();
console.log('  terrain cells:', counts);
check('all terrain kinds present',
  ['salt', 'causeway', 'mud', 'channel', 'village'].every((k) => counts[k] > 100));

console.log('tide flood order');
check('channel floods before causeway',
  isFlooded(2400, 3550, 0.3) && !isFlooded(2300, 4050, 0.95));
check('tide reaches 1 at deadline', tideLevelAt(DEADLINE) === 1);
check('wind veers during run',
  Math.abs(windAt(0).dir - windAt(120).dir) > 0.5,
  `${windAt(0).dir.toFixed(2)} -> ${windAt(120).dir.toFixed(2)} rad`);

console.log('quest state machine');
{
  const q = createQuest();
  soakLetter(q, 6, 2);
  check('wading soaks seal', q.condition === 88, `${q.condition}%`);
  let receipt = null;
  for (let i = 0; i < 7; i++) receipt = deliverLetter(q);
  check('7 deliveries finish quest', q.done && receipt.finished);
  check('win transition', checkEnd(q, 100) === 'win');
  check('grades recorded', q.delivered.length === 7 &&
    q.delivered.every((d) => 'SABCD'.includes(d.grade)));
}
{
  const q = createQuest();
  deliverLetter(q);
  check('lose at tide bell', checkEnd(q, DEADLINE) === 'lose' && q.failed);
  check('grade thresholds', gradeFor(95) === 'S' && gradeFor(80) === 'A' &&
    gradeFor(60) === 'B' && gradeFor(40) === 'C' && gradeFor(10) === 'D');
}

console.log('market logic');
{
  const w = createWallet();
  earnShells(w, 8);
  check('buy food', buyFood(w).ok && w.food === 2 && w.shells === 10);
  const cart = { hull: 40 };
  check('repair cart', repairCart(w, cart).ok && cart.hull === 100 && w.shells === 4);
  const player = { stamina: 20, fedUntil: -1, t: 5 };
  check('eat food', eatFood(w, player).ok && player.stamina === 75);
  check('cannot overspend', !buyFood({ shells: 2, food: 0 }).ok);
}

// ---- balance simulation -------------------------------------------------
// Agents step at dt=0.1 over the real terrain grid, flood schedule and
// wind schedule. No oracle: each policy is a fixed rule a player could
// follow from the HUD (sail the direct line; or take planks and choose
// sail vs boots by the wind compass).
function simulate(policy) {
  const dt = 0.1;
  let t = 0, hull = 100, mode = 'cart';
  let pos = { x: VILLAGES[HOME].x, y: VILLAGES[HOME].y };
  const legs = [];
  let from = HOME;
  for (const to of ROUTE) {
    const target = VILLAGES[to];
    const waypoints = policy === 'mudflat'
      ? [[target.x, target.y]]
      : causewayPath(from, to).slice(1);
    const legStart = t;
    for (const [wx, wy] of waypoints) {
      let guard = 0;
      while (Math.hypot(wx - pos.x, wy - pos.y) > 26 && guard++ < 20000) {
        const heading = Math.atan2(wy - pos.y, wx - pos.x);
        const wind = windAt(t);
        const tide = tideLevelAt(t);
        const terrain = terrainAt(pos.x, pos.y);
        const flooded = isFlooded(pos.x, pos.y, tide);
        const align = Math.cos(heading - wind.dir);
        let speed;
        if (policy === 'mudflat') {
          speed = cartSpeed(terrain, flooded, align, 1, hull, wind.gust);
          if (terrain === 'channel' && speed > 60) hull = Math.max(0, hull - 1.6 * dt);
        } else if (policy === 'causeway') {
          const wantCart = windFactor(align) > 0.62;
          const want = wantCart ? 'cart' : 'foot';
          if (want !== mode) { mode = want; t += 0.8; } // board / step off
          speed = mode === 'cart'
            ? cartSpeed(terrain, flooded, align, 0.95, hull, wind.gust)
            : footSpeed(terrain, flooded, false) * 1.28; // sprint bursts, fed
          if (mode === 'cart' && terrain === 'channel' && speed > 60) {
            hull = Math.max(0, hull - 1.6 * dt);
          }
        } else { // dawdle: boots only, half pace, long market stops
          speed = footSpeed(terrain, flooded, false) * 0.5;
        }
        const step = Math.min(speed * dt, Math.hypot(wx - pos.x, wy - pos.y));
        pos = {
          x: pos.x + Math.cos(heading) * step,
          y: pos.y + Math.sin(heading) * step,
        };
        t += dt;
        if (t > DEADLINE + 400) break;
      }
    }
    t += policy === 'dawdle' ? 12 : 1.5; // hand over letter (+ market chat)
    if (hull < 30 && policy !== 'dawdle') { hull = 100; t += 2; } // repair stop
    legs.push({ to: target.name, secs: +(t - legStart).toFixed(1) });
    from = to;
  }
  return { total: t, legs, hull };
}

console.log(`balance sim (deadline ${DEADLINE}s, route direct ${
  Math.round(routeLegs().reduce((s, l) => s + l.direct, 0))} units, plank ${
  Math.round(ROUTE.reduce((s, to, i) =>
    s + polylineLength(causewayPath(i === 0 ? HOME : ROUTE[i - 1], to)), 0))} units)`);
for (const policy of ['mudflat', 'causeway', 'dawdle']) {
  const r = simulate(policy);
  const margin = DEADLINE - r.total;
  console.log(`  ${policy.padEnd(9)} total ${r.total.toFixed(1)}s  margin ${
    margin >= 0 ? '+' : ''}${margin.toFixed(1)}s  hull ${Math.round(r.hull)}%  legs: ${
    r.legs.map((l) => `${l.to} ${l.secs}s`).join(', ')}`);
  if (policy === 'dawdle') {
    check('dawdling loses to the bell', r.total > DEADLINE,
      `${r.total.toFixed(1)}s > ${DEADLINE}s`);
  } else {
    check(`${policy} policy wins with margin`, r.total < DEADLINE - 8,
      `${r.total.toFixed(1)}s < ${DEADLINE}s`);
  }
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
