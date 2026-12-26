// The sail-cart: a runner sled with a lug sail, boarded or left
// anywhere with E. Downwind it flies at 3.2x walking speed; into the
// wind it crawls at 0.8x and the causeway wins. Hull wears in channels
// and gusty full-sail runs; a broken hull crawls at third speed until repaired.

import { cartSpeed, WORLD_W, WORLD_H } from './config.js';
import { terrainAt, isFlooded } from './terrain.js';
import { clamp, dist } from './random.js';

export function createCart(x, y) {
  return {
    x, y, angle: -0.4, speed: 0, trim: 0.85, hull: 100,
    sailPhase: 0, wakeTimer: 0,
  };
}

// Heading alignment with the wind: 1 running before it, -1 into it.
export function alignmentOf(angle, windDir) {
  return Math.cos(angle - windDir);
}

export function cartGroundSpeed(cart, wind, tideLevel) {
  const terrain = terrainAt(cart.x, cart.y);
  const flooded = isFlooded(cart.x, cart.y, tideLevel);
  return {
    terrain, flooded,
    speed: cartSpeed(terrain, flooded, alignmentOf(cart.angle, wind.dir),
      cart.trim, cart.hull, wind.gust),
  };
}

// Steer with A/D or arrows while aboard; W/S trim the sail.
// Speed eases toward the wind/terrain target so gusts feel physical.
export function stepCart(cart, input, wind, tideLevel, dt, storm = 1) {
  const turn = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  cart.angle += turn * 1.9 * dt * (0.55 + 0.45 * Math.min(1, cart.speed / 300));
  if (input.up) cart.trim = clamp(cart.trim + 0.55 * dt, 0.15, 1);
  if (input.down) cart.trim = clamp(cart.trim - 0.55 * dt, 0.15, 1);

  const { terrain, flooded, speed: calmTarget } = cartGroundSpeed(cart, wind, tideLevel);
  const target = calmTarget * storm; // pure ground-speed drag; timers stay real
  const accel = target > cart.speed ? 150 : 260;
  cart.speed += clamp(target - cart.speed, -accel * dt, accel * dt);
  cart.x = clamp(cart.x + Math.cos(cart.angle) * cart.speed * dt, 60, WORLD_W - 60);
  cart.y = clamp(cart.y + Math.sin(cart.angle) * cart.speed * dt, 60, WORLD_H - 60);
  cart.sailPhase += dt * (2 + wind.strength * 4 + wind.gust * 9);

  // Hull wear: channels grind the runners, full sail in gusts strains.
  let wear = 0;
  if (terrain === 'channel' && cart.speed > 60) wear += 7.0;
  if (flooded && terrain === 'mud' && cart.speed > 200) wear += 2.5;
  if (wind.gust > 0.55 && cart.trim > 0.85) wear += 3.5;
  cart.hull = clamp(cart.hull - wear * dt, 0, 100);
  cart.wearTotal = (cart.wearTotal || 0) + wear * dt; // cumulative, repair cannot erase
  return { terrain, flooded };
}

export function boardDistance(player, cart) {
  return dist(player.x, player.y, cart.x, cart.y);
}
export const BOARD_RANGE = 135;
