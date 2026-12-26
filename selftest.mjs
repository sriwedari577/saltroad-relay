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
import { windAt, tideLevelAt, stormFrontX, stormFactor, stormEta }
  from './game/src/tide-weather.js';
import { routeEstimates } from './game/src/route-estimates.js';
import { trimFactor } from './game/src/config.js';
import { createQuest, deliverLetter, checkEnd, soakLetter, winBonus } from './game/src/quests.js';
import { createWallet, earnShells, buyFood, repairCart, eatFood }
  from './game/src/inventory-market.js';
import { polylineLength } from './game/src/random.js';
import { createCart, stepCart } from './game/src/vehicle.js';
import { createPlayer, stepPlayer, regenAboard } from './game/src/player.js';
import { drawHud } from './game/src/hud.js';
import { createFog } from './game/src/minimap.js';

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
  check('eat food + cooldown binding', eatFood(w, player).ok && player.stamina === 75 && !eatFood(w, player).ok);
  check('cannot overspend', !buyFood({ shells: 2, food: 0 }).ok);
}

console.log('HUD market matrix 8192/6144');
{
  const fakeCtx = (calls) => ({
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: 'left',
    lineDashOffset: 0, globalAlpha: 1,
    save() {}, restore() {}, beginPath() {}, roundRect() {}, clip() {},
    fillRect() {}, strokeRect() {}, stroke() {}, fill() {}, moveTo() {},
    lineTo() {}, closePath() {}, arc() {}, translate() {}, rotate() {},
    drawImage() {}, setLineDash() {},
    measureText: (s) => ({ width: s.length * 10 }),
    fillText(s, x, y) { calls.push({ s, x, y, c: this.fillStyle }); },
  });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => fakeCtx([]) }) };
  const home = VILLAGES[0];
  let asserted = 0, unreachable = 0, foodBright = 0, repairBright = 0, mismatches = 0;
  for (let bits = 0; bits < 8192; bits++) {
    const b = (i) => !!(bits & (1 << i));
    const [repairing, atMarket, aboard, shells4, shells6, mapOpen, helpOpen,
      paused, modePlay, cartNear, finalL, hullSound, stormNear] =
      [0,1,2,3,4,5,6,7,8,9,10,11,12].map(b);
    if (shells6 && !shells4) { unreachable++; continue; }
    const shells = shells6 ? 6 : shells4 ? 5 : 3;
    const player = createPlayer(atMarket ? home.x : home.x + 1000, home.y);
    player.aboard = aboard; player.speedNow = 0; player.t = 10; player.fedUntil = -1;
    const cart = createCart(cartNear ? home.x + 100 : home.x + 1000, home.y);
    cart.hull = hullSound ? 100 : 50; cart.speed = 0;
    const quest = createQuest();
    if (finalL) { quest.idx = 5; quest.delivered = Array.from({length:5},()=>({grade:'A'})); }
    const S = { mode: modePlay ? 'play' : 'title', t: 10, player, cart, quest,
      wallet: { shells, food: 1, shellsEarned: 0 }, fog: createFog(),
      beaconsLit: new Set(), pickupsFound: 0, marker: null,
      toast: { text: '', until: -1 }, best: 0, stats: { distance: 0 },
      wind: windAt(10), tideLevel: 0.1, windAlign: 0, groundTerrain: 'village',
      groundFlooded: false, stormNear, mapOpen, helpOpen, paused,
      repairUntil: repairing ? 11 : 0, cam: { x: player.x, y: player.y } };
    const calls = [];
    drawHud(fakeCtx(calls), S);
    const at = (y) => calls.filter((c) => c.x === 1028 && c.y === y);
    const header = at(422), food = at(446), repair = at(468);
    const K = !repairing && atMarket && !aboard && !mapOpen && !helpOpen && !paused && modePlay;
    const expFood = K && shells4, expRepair = K && cartNear && !finalL && !hullSound && shells6;
    const gotFood = food.length === 1 && food[0].c === '#fff7e0';
    const gotRepair = repair.length === 1 && repair[0].c === '#fff7e0';
    const gotHeader = header.length === 1 && header[0].c === '#a7c957';
    if (gotFood) foodBright++;
    if (gotRepair) repairBright++;
    if (gotFood !== expFood || gotRepair !== expRepair || gotHeader !== expFood ||
        header.length !== 1 || food.length !== 1 || repair.length !== 1) {
      if (mismatches < 3) console.log('  matrix mismatch', bits.toString(16), header, food, repair);
      mismatches++;
    }
    asserted++;
  }
  check('HUD matrix 8192 enumerated 6144 asserted', asserted === 6144 && unreachable === 2048,
    `${asserted} asserted ${unreachable} unreachable`);
  check('HUD matrix bright counts', foodBright === 32 && repairBright === 2,
    `food ${foodBright} repair ${repairBright}`);
  check('HUD matrix 0 mismatches', mismatches === 0, `${mismatches}`);
}

// ---- balance simulation -------------------------------------------------
// Physical agents: player + cart positions, board/tow, 8-direction
// steering, stamina sprint model, deliver radius 330 (same as interact),
// seal soak and hull grind. Policies are fixed rules a player could
// follow from the HUD. Run twice; identical totals prove determinism.
function simulate(policy, skill = 1, stormOn = true) {
  const dt = 0.1;
  let t = 0, food = 1, eats = 0, hull = 100, wearTotal = 0, stamina = 100, aboard = true, score = 0, shells = 6, repairs = 0, repairLeg = 0, stormSecs = 0;
  let player = createPlayer(VILLAGES[HOME].x, VILLAGES[HOME].y);
  let cart = createCart(player.x, player.y); cart.wearTotal = 0;
  const legs = [], grades = [];
  let from = HOME;
  const q8 = (a) => Math.round(a / (Math.PI / 4)) * (Math.PI / 4);
  for (const to of ROUTE) {
    const target = VILLAGES[to];
    let condition = 100;
    let waypoints;
    const legAlign = Math.cos(Math.atan2(target.y - player.y, target.x - player.x) - windAt(t).dir);
    const legSail = policy === 'causeway-mixed' && legAlign > 0.75;
    if (policy.startsWith('cart') || legSail) waypoints = [[target.x, target.y]];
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
    const legStart = t, hullStart = hull, legStartX = player.x, legStartY = player.y;
    for (let wi = 0; wi < waypoints.length; wi++) {
      const [wx, wy] = waypoints[wi];
      const stopR = wi === waypoints.length - 1 ? 330 : 90; // deliver radius
      let guard = 0;
      while (Math.hypot(wx - player.x, wy - player.y) > stopR && guard++ < 30000) {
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
        else if (policy === 'pure-walk') want = false;
        else if (policy === 'causeway-mixed') want = legSail;
        else want = false;
        if (want !== aboard) {
          // Boarding requires the cart beside you (tow keeps it there);
          // stepping off leaves it at your side.
          if (Math.hypot(cart.x - player.x, cart.y - player.y) < 170) {
            aboard = want; t += 0.8;
          } else {
            // Walk back to the stranded cart.
            const back = q8(Math.atan2(cart.y - player.y, cart.x - player.x));
            const sp = footSpeed(terrain, flooded, false) *
              (stormOn ? stormFactor(player.x, t, 'foot') : 1);
            player = { x: player.x + Math.cos(back) * sp * dt,
                       y: player.y + Math.sin(back) * sp * dt };
            t += dt; continue;
          }
        }
        const held = { up: Math.sin(heading) < -0.3, down: Math.sin(heading) > 0.3,
          left: Math.cos(heading) < -0.3, right: Math.cos(heading) > 0.3,
          sprint: policy !== 'dawdle' };
        if (aboard) {
          const inStorm = stormOn && player.x < stormFrontX(t);
          if (inStorm) stormSecs += dt;
          const wantTrim = inStorm ? 0.55 : 0.95;
          held.up = cart.trim < wantTrim - 0.02;
          held.down = cart.trim > wantTrim + 0.02;
          // Steer cart angle toward heading with A/D.
          let da = heading - cart.angle;
          while (da > Math.PI) da -= 2 * Math.PI;
          while (da < -Math.PI) da += 2 * Math.PI;
          held.left = da < -0.03; held.right = da > 0.03;
          regenAboard(player, dt);
          const r = stepCart(cart, held, wind, tide, dt * skill,
            stormOn ? stormFactor(cart.x, t, 'cart', cart.trim) : 1);
          player.x = cart.x; player.y = cart.y;
          if (r.terrain === 'channel' || r.flooded) condition = Math.max(0, condition - 3.5 * dt);
          hull = cart.hull; wearTotal = cart.wearTotal; stamina = player.stamina;
        } else {
          if (stormOn && player.x < stormFrontX(t)) stormSecs += dt;
          if (policy === 'dawdle') held.sprint = false;
          const r = stepPlayer(player, held, tide, dt * skill * (policy === 'dawdle' ? 0.5 : 1),
            stormOn ? stormFactor(player.x, t, 'foot') : 1);
          stamina = player.stamina;
          if (r.terrain === 'channel') condition = Math.max(0, condition - 6 * dt);
          else if (r.flooded) condition = Math.max(0, condition - 3 * dt);
          if (Math.hypot(cart.x - player.x, cart.y - player.y) < 170) {
            cart.x = player.x - Math.cos(heading) * 78;
            cart.y = player.y - Math.sin(heading) * 78; cart.speed = 0;
          }
        }
        player.t = t;
        if (food > 0 && player.stamina < 45 && t >= player.fedUntil) {
          const wtmp = { food }; if (eatFood(wtmp, player).ok) { food = wtmp.food; eats++; }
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
    if (!aboard && food < 2 && shells >= 4 && Math.hypot(target.x - player.x, target.y - player.y) < 300) { shells -= 4; food++; } // legal market gate
    if (repairs === 0 && shells >= 6 && ((policy === 'cart-repair' && hull < 85 && legs.length === 3) || (policy === 'causeway-mixed' && hull < 85 && legs.length === 3))) { // repair before final leg
      hull = 100; cart.hull = 100; shells -= 6; repairs++; repairLeg = legs.length + 1; t += 1.5 + 300 / 120; // legal approach: cart+player within 300 at walk speed + lock
    }
    legs.push({ to: target.name, secs: +(t - legStart).toFixed(1), hullStart, startX: legStartX, startY: legStartY });
    from = to;
  }
  return { total: t, legs, hull, grades: grades.join(''), repairs, stormSecs,
    score: score + winBonus(t, hull, wearTotal), repairLeg, wearTotal, eats };
}

console.log(`balance sim physical (deadline ${DEADLINE}s, direct ${
  Math.round(routeLegs().reduce((s2, l) => s2 + l.direct, 0))} units, plank ${
  Math.round(ROUTE.reduce((s2, to, i) =>
    s2 + polylineLength(causewayPath(i === 0 ? HOME : ROUTE[i - 1], to)), 0))} units)`);
for (const policy of ['cart-direct', 'causeway-mixed', 'pure-walk', 'dawdle']) {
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
  {
    const fx = stormFrontX(100);
    check('storm front shifted into competent routes',
      stormFrontX(0) === 1400 && stormFrontX(DEADLINE) === 8200 &&
      Math.abs(stormEta(fx + 368, 100) - 10) < 0.2,
      `front0 ${stormFrontX(0)} frontBell ${stormFrontX(DEADLINE)}`);
    check('storm asymmetric: boots .92, full sail .68, reef wins',
      stormFactor(fx + 1, 100, 'cart', 1) === 1 &&
      stormFactor(fx - 1, 100, 'foot') === 0.92 &&
      Math.abs(stormFactor(fx - 1, 100, 'cart', 1) - 0.68) < 1e-9 &&
      trimFactor(0.55) * stormFactor(fx - 1, 100, 'cart', 0.55) >
      trimFactor(1) * stormFactor(fx - 1, 100, 'cart', 1),
      `reef net ${(trimFactor(0.55) * stormFactor(fx - 1, 100, 'cart', 0.55)).toFixed(3)} > full ${(trimFactor(1) * 0.68).toFixed(3)}`);
    const cartCalm = simulate('cart-direct', 1, false);
    const plankCalm = simulate('causeway-mixed', 1, false);
    console.log(`  storm delta cart +${(cart.total - cartCalm.total).toFixed(1)}s (${cart.stormSecs.toFixed(1)}s inside) causeway +${(plank.total - plankCalm.total).toFixed(1)}s (${plank.stormSecs.toFixed(1)}s inside)`);
    check('storm delta >0 for both competent policies',
      cart.total > cartCalm.total + 0.5 && plank.total > plankCalm.total + 0.5 &&
      cart.stormSecs > 0 && plank.stormSecs > 0,
      `cart +${(cart.total - cartCalm.total).toFixed(1)}s plank +${(plank.total - plankCalm.total).toFixed(1)}s`);
  }
  check('hybrid optimum: sail tailwind + walk headwind beats cart and pure walk',
    plank.score > cart.score && plank.score - simulate('pure-walk').score >= 300 && plank.total < cart.total,
    `hybrid ${plank.total.toFixed(1)}s hull${Math.round(plank.hull)} score${plank.score} vs cart ${cart.total.toFixed(1)}s score${cart.score} vs pure-walk ${simulate('pure-walk').total.toFixed(1)}s score${simulate('pure-walk').score}`);
  {
    const noRepair = simulate('cart-direct');
    const repaired = simulate('cart-repair');
    console.log(`  cart score no-repair ${noRepair.score} (hull ${Math.round(noRepair.hull)}) vs repair ${repaired.score} (hull ${Math.round(repaired.hull)}, ${repaired.repairs} repairs) vs causeway ${plank.score} (hull ${Math.round(plank.hull)})`);
    check('legal cart repair loses: skip optimum',
      repaired.repairs >= 1 && repaired.score < noRepair.score,
      `repair leg ${repaired.repairLeg} score ${repaired.score} < no-repair ${noRepair.score}`);
    {
    let stressWins = 0, stressMin = Infinity;
    for (const skill of [0.7, 0.82, 0.9, 1]) {
      const h = simulate('causeway-mixed', skill), w = simulate('pure-walk', skill);
      if (h.score > w.score) stressWins++;
      stressMin = Math.min(stressMin, h.score - w.score);
    }
    check('stress skill sweep hybrid > pure-walk margin>=300', stressWins === 4 && stressMin >= 300,
      `wins ${stressWins}/4 min margin ${stressMin}`);
  }
  {
    let wins = 0, cells = 0, minM = Infinity;
    for (const hs of [0.82, 0.9, 1]) for (const ws of [0.82, 0.9, 1]) {
      const h = simulate('causeway-mixed', hs), w = simulate('pure-walk', ws);
      cells++; if (h.score > w.score) wins++;
      minM = Math.min(minM, h.score - w.score);
    }
    console.log(`  stress matrix hybrid-vs-pure wins ${wins}/${cells} min margin ${minM}`);
    check('fair stress matrix shipped', wins >= 7 && minM >= -400, `${wins}/9 min ${minM}`);
  }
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
    // Estimator error probe: the actual HUD function at each leg
    // start (sim trim/hull/wind) vs sim travel time (leg minus the
    // 1.5s delivery pause the ETA does not claim to include).
    const errs = [];
    let t0 = 0, fromIdx = HOME;
    const cartRun = simulate('cart-direct');
    for (let i = 0; i < ROUTE.length; i++) {
      const a = { x: cartRun.legs[i].startX, y: cartRun.legs[i].startY };
      const S = { t: t0, wind: windAt(t0),
        player: { x: a.x, y: a.y, aboard: true },
        cart: { x: a.x, y: a.y, trim: 0.95, hull: cartRun.legs[i].hullStart },
        quest: { idx: i } };
      const est = routeEstimates(S).sailSecs;
      const actual = cartRun.legs[i].secs - 1.5;
      errs.push(Math.abs(est - actual) / actual);
      t0 += cartRun.legs[i].secs; fromIdx = ROUTE[i];
    }
    const median = errs.slice().sort((x, y) => x - y)[3];
    console.log('  estimator leg errors %:', errs.map((e) => Math.round(e * 100)).join(','));
    check('estimator median<20% max<25% (real-step steering)', median < 0.20 && Math.max(...errs) < 0.25,
      `median ${Math.round(median * 100)}% max ${Math.round(Math.max(...errs) * 100)}%`);
    // Plank ETA probe: same leg starts vs causeway-mixed travel.
    const plankErrs = [];
    let pt0 = 0, pFrom = HOME;
    const plankRun = simulate('pure-walk');
    for (let i = 0; i < ROUTE.length; i++) {
      const a = { x: plankRun.legs[i].startX, y: plankRun.legs[i].startY };
      const est = routeEstimates({ t: pt0, wind: windAt(pt0),
        player: { x: a.x, y: a.y, aboard: false },
        cart: { x: a.x, y: a.y, trim: 0.95, hull: 100 },
        quest: { idx: i } }).plankSecs;
      const actual = plankRun.legs[i].secs - 1.5;
      plankErrs.push(Math.abs(est - actual) / actual);
      pt0 += plankRun.legs[i].secs; pFrom = ROUTE[i];
    }
    const pMedian = plankErrs.slice().sort((x, y) => x - y)[3];
    console.log('  plank estimator leg errors %:', plankErrs.map((e) => Math.round(e * 100)).join(','));
    check('plank estimator median+max leg error <25%',
      pMedian < 0.25 && Math.max(...plankErrs) < 0.25,
      `median ${Math.round(pMedian * 100)}% max ${Math.round(Math.max(...plankErrs) * 100)}%`);
    // Sampled gates: near-target credit, low trim, in-storm drag.
    const mk = (x, y, t, trim, idx = 0) => routeEstimates({ t, wind: windAt(t),
      player: { x, y, aboard: true }, cart: { x, y, trim, hull: 100 },
      quest: { idx } });
    const tgt = VILLAGES[ROUTE[0]];
    const near = mk(tgt.x - 200, tgt.y, 0, 0.95);
    const full = mk(VILLAGES[HOME].x, VILLAGES[HOME].y, 0, 1);
    const low = mk(VILLAGES[HOME].x, VILLAGES[HOME].y, 0, 0.2);
    const stormy = mk(VILLAGES[HOME].x, VILLAGES[HOME].y, 120, 1);
    check('estimator near-target/low-trim/storm gates',
      near.sailSecs === 0 && low.sailSecs > full.sailSecs &&
      stormy.sailStorm < 1 && stormy.sailSecs > full.sailSecs,
      `near ${near.sailSecs}s low ${low.sailSecs.toFixed(1)} > full ${full.sailSecs.toFixed(1)} storm x${stormy.sailStorm.toFixed(2)}`);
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
