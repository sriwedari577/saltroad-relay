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
import { createQuest, deliverLetter, checkEnd, soakLetter, winBonus } from './game/src/quests.js';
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
// Physical agents: player + cart positions, board/tow, 8-direction
// steering, stamina sprint model, deliver radius 330 (same as interact),
// seal soak and hull grind. Policies are fixed rules a player could
// follow from the HUD. Run twice; identical totals prove determinism.
function simulate(policy, skill = 1) {
  const dt = 0.1;
  let t = 0, hull = 100, wearTotal = 0, stamina = 100, aboard = true, score = 0, shells = 6, repairs = 0, repairLeg = 0;
  let player = { x: VILLAGES[HOME].x, y: VILLAGES[HOME].y };
  let cart = { x: player.x, y: player.y };
  const legs = [], grades = [];
  let from = HOME;
  const q8 = (a) => Math.round(a / (Math.PI / 4)) * (Math.PI / 4);
  for (const to of ROUTE) {
    const target = VILLAGES[to];
    let condition = 100;
    let waypoints;
    if (policy.startsWith('cart')) waypoints = [[target.x, target.y]];
    else {
      // Follow the plank polyline closely: sample every ~200 units so
      // the walker stays on the causeway instead of cutting corners.
      const pts = causewayPath(from, to);
      waypoints = [];
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
        const seg = Math.hypot(bx - ax, by - ay);
        const n = Math.max(1, Math.round(seg / 200));
        for (let k = 1; k <= n; k++) {
          waypoints.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]);
        }
      }
    }
    const legStart = t;
    for (const [wx, wy] of waypoints) {
      let guard = 0;
      while (Math.hypot(wx - player.x, wy - player.y) > 90 && guard++ < 30000) {
        const heading = q8(Math.atan2(wy - player.y, wx - player.x));
        const wind = windAt(t), tide = tideLevelAt(t);
        const terrain = terrainAt(player.x, player.y);
        const flooded = isFlooded(player.x, player.y, tide);
        const align = Math.cos(heading - wind.dir);
        // Mode choice: cart-direct always sails; causeway-mixed walks
        // planks (towing cart) and sails only on a fair wind off-plank;
        // dawdle walks everywhere at half pace.
        let want = aboard;
        if (policy.startsWith('cart')) want = true;
        else if (policy === 'causeway-mixed') {
          want = terrain !== 'causeway' && !flooded && windFactor(align) > 0.85;
        } else want = false;
        if (want !== aboard) {
          // Boarding requires the cart beside you (tow keeps it there);
          // stepping off leaves it at your side.
          if (Math.hypot(cart.x - player.x, cart.y - player.y) < 170) {
            aboard = want; t += 0.8;
          } else {
            // Walk back to the stranded cart.
            const back = q8(Math.atan2(cart.y - player.y, cart.x - player.x));
            const sp = footSpeed(terrain, flooded, false);
            player = { x: player.x + Math.cos(back) * sp * dt,
                       y: player.y + Math.sin(back) * sp * dt };
            t += dt; continue;
          }
        }
        let speed;
        if (aboard) {
          speed = cartSpeed(terrain, flooded, align, 0.95, hull, wind.gust);
          if ((terrain === 'channel' || flooded)) {
            condition = Math.max(0, condition - 3.5 * dt);
          }
          // Hull wear mirrors vehicle.js exactly.
          let wear = 0;
          if (terrain === 'channel' && speed > 60) wear += 5.0;
          if (flooded && terrain === 'mud' && speed > 200) wear += 1.5;
          if (wind.gust > 0.55) wear += 2.5; // sim trim 0.95 > 0.85
          hull = Math.max(0, hull - wear * dt); wearTotal += wear * dt;
          stamina = Math.min(100, stamina + 11 * dt);
        } else {
          const sprinting = policy !== 'dawdle' && stamina > 5;
          speed = footSpeed(terrain, flooded, sprinting) *
            (policy === 'dawdle' ? 0.5 : 1);
          stamina = sprinting ? Math.max(0, stamina - 15 * dt)
                              : Math.min(100, stamina + 11 * dt);
          if (terrain === 'channel') condition = Math.max(0, condition - 6 * dt);
          else if (flooded) condition = Math.max(0, condition - 3 * dt);
        }
        const stepLen = Math.min(speed * skill * dt,
          Math.hypot(wx - player.x, wy - player.y));
        player = { x: player.x + Math.cos(heading) * stepLen,
                   y: player.y + Math.sin(heading) * stepLen };
        if (aboard) cart = { ...player };
        else if (Math.hypot(cart.x - player.x, cart.y - player.y) < 170) {
          cart = { x: player.x - Math.cos(heading) * 78,
                   y: player.y - Math.sin(heading) * 78 }; // towed
        }
        t += dt;
        if (t > DEADLINE + 400) break;
      }
    }
    // Deliver inside interact radius 330.
    if (Math.hypot(target.x - player.x, target.y - player.y) > 330) {
      t += 999; // policy failed to reach delivery radius
    }
    t += policy === 'dawdle' ? 12 : 1.5;
    grades.push(gradeFor(condition));
    score += 1000 + Math.round(condition) * 10; shells += 8;
    if (policy === 'cart-repair' && hull < 60 && legs.length < 6 && shells >= 6) { // repair before final leg
      hull = 100; shells -= 6; repairs++; repairLeg = legs.length + 1; t += 3; // paid repair stop, 3s same as game
    }
    legs.push({ to: target.name, secs: +(t - legStart).toFixed(1) });
    from = to;
  }
  return { total: t, legs, hull, grades: grades.join(''), repairs,
    score: score + winBonus(t, hull, wearTotal), repairLeg, wearTotal };
}

console.log(`balance sim physical (deadline ${DEADLINE}s, direct ${
  Math.round(routeLegs().reduce((s2, l) => s2 + l.direct, 0))} units, plank ${
  Math.round(ROUTE.reduce((s2, to, i) =>
    s2 + polylineLength(causewayPath(i === 0 ? HOME : ROUTE[i - 1], to)), 0))} units)`);
for (const policy of ['cart-direct', 'causeway-mixed', 'dawdle']) {
  const r = simulate(policy);
  const r2 = simulate(policy);
  check(`${policy} sim deterministic (run twice)`,
    Math.abs(r.total - r2.total) < 0.001, `${r.total.toFixed(1)}s both runs`);
  const margin = DEADLINE - r.total;
  console.log(`  ${policy.padEnd(15)} total ${r.total.toFixed(1)}s  margin ${
    margin >= 0 ? '+' : ''}${margin.toFixed(1)}s  hull ${Math.round(r.hull)}%  grades ${r.grades}  legs: ${
    r.legs.map((l) => `${l.to} ${l.secs}s`).join(', ')}`);
  if (policy === 'dawdle') {
    check('dawdling loses to the bell', r.total > DEADLINE,
      `${r.total.toFixed(1)}s > ${DEADLINE}s`);
  } else {
    check(`${policy} policy wins with margin`, r.total < DEADLINE - 8,
      `${r.total.toFixed(1)}s < ${DEADLINE}s`);
  }
}
{
  const cart = simulate('cart-direct'), plank = simulate('causeway-mixed');
  check('binding tradeoff: cart fast but hull<55 or grade<=A; causeway hull>=90 grades>=B',
    cart.total < plank.total && (cart.hull < 55 || /[ABCD]$/.test(cart.grades)) &&
    plank.hull >= 90 && !/[CD]/.test(plank.grades),
    `cart ${cart.total.toFixed(1)}s hull${Math.round(cart.hull)} ${cart.grades} vs plank ${plank.total.toFixed(1)}s hull${Math.round(plank.hull)} ${plank.grades}`);
  {
    const noRepair = simulate('cart-direct');
    const repaired = simulate('cart-repair');
    console.log(`  cart score no-repair ${noRepair.score} (hull ${Math.round(noRepair.hull)}) vs repair ${repaired.score} (hull ${Math.round(repaired.hull)}, ${repaired.repairs} repairs) vs causeway ${plank.score} (hull ${Math.round(plank.hull)})`);
    check('hull consequence reverses repair decision',
      repaired.repairs >= 1 && repaired.repairLeg >= 1 && repaired.repairLeg <= 6 && repaired.score > noRepair.score,
      `repair leg ${repaired.repairLeg} score ${repaired.score} > no-repair ${noRepair.score}`);
    check('causeway score competitive after hull penalty',
      plank.score > noRepair.score - 400,
      `causeway ${plank.score} vs cart ${noRepair.score}`);
  }
  // Human variance probe: 20 skill levels 0.82..1.00 (reaction/steering
  // inefficiency), both policies should win >=18/20.
  for (const policy of ['cart-direct', 'causeway-mixed']) {
    let wins = 0;
    for (let i = 0; i < 20; i++) {
      const skill = 0.82 + i * (0.18 / 19);
      if (simulate(policy, skill).total < DEADLINE) wins++;
    }
    check(`human20 ${policy} wins >=18/20`, wins >= 18, `${wins}/20`);
  }
  {
    // Estimator error probe: HUD formula at each leg start vs sim leg time.
    const errs = [];
    let t0 = 0, fromIdx = HOME;
    const cartRun = simulate('cart-direct');
    for (let i = 0; i < ROUTE.length; i++) {
      const a = VILLAGES[fromIdx], b = VILLAGES[ROUTE[i]];
      const direct = Math.hypot(b.x - a.x, b.y - a.y);
      const align = Math.cos(Math.atan2(b.y - a.y, b.x - a.x) - windAt(t0).dir);
      const est = direct / Math.max(40,
        cartSpeed('salt', false, align, 0.85, 100, 0) * 0.70);
      const actual = cartRun.legs[i].secs;
      errs.push(Math.abs(est - actual) / actual);
      t0 += actual; fromIdx = ROUTE[i];
    }
    const median = errs.slice().sort((x, y) => x - y)[3];
    console.log('  estimator leg errors %:', errs.map((e) => Math.round(e * 100)).join(','));
    check('estimator median+max leg error <20%', median < 0.20 && Math.max(...errs) < 0.20,
      `median ${Math.round(median * 100)}%`);
  }
  // Zone labels name the ground they sit on.
  const { ZONE_LABELS } = await import('./game/src/world-data.js');
  const want = (label) => label.startsWith('DRY SALT') ? 'salt'
    : label.startsWith('SHALLOW CHANNEL') || label.startsWith('CHANNEL') ? 'channel'
    : label.startsWith('MUDFLAT') ? 'mud' : 'causeway';
  check('zone labels match terrainAt',
    ZONE_LABELS.every(([x, y, label]) => terrainAt(x, y) === want(label)),
    `${ZONE_LABELS.length} labels`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
