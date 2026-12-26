// The rider on foot: WASD/arrows, Shift to sprint on stamina.
// Causeway planks are the fast road on foot; mudflat sucks boots down
// to 0.55x and channels to a 0.45x wade that soaks the letter.

import { footSpeed, STAMINA_MAX, SPRINT_DRAIN, STAMINA_REGEN,
  WORLD_W, WORLD_H } from './config.js';
import { terrainAt, isFlooded } from './terrain.js';
import { clamp } from './random.js';

export function createPlayer(x, y) {
  return {
    x, y, vx: 0, vy: 0, face: -0.4, speedNow: 0,
    stamina: STAMINA_MAX, fedUntil: -1, t: 0,
    aboard: false, stepPhase: 0, stepTimer: 0, moving: false,
  };
}

export function stepPlayer(player, input, tideLevel, dt, storm = 1) {
  player.t += dt;
  let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const len = Math.hypot(dx, dy);
  player.moving = len > 0;
  const terrain = terrainAt(player.x, player.y);
  const flooded = isFlooded(player.x, player.y, tideLevel);
  const wantsSprint = input.sprint && player.stamina > 1 && player.moving;
  const speed = player.moving ? footSpeed(terrain, flooded, wantsSprint) * storm : 0;
  if (player.moving) {
    dx /= len; dy /= len;
    player.face = Math.atan2(dy, dx);
    player.stepPhase += dt * (wantsSprint ? 13 : 9);
    player.stepTimer -= dt;
  }
  // Weighted movement: velocity eases toward the target, mud included.
  const ease = 1 - Math.exp(-9 * dt);
  player.vx += (dx * speed - player.vx) * ease;
  player.vy += (dy * speed - player.vy) * ease;
  player.x = clamp(player.x + player.vx * dt, 50, WORLD_W - 50);
  player.y = clamp(player.y + player.vy * dt, 50, WORLD_H - 50);
  player.speedNow = Math.hypot(player.vx, player.vy);

  if (wantsSprint && player.speedNow > 40) {
    player.stamina = clamp(player.stamina - SPRINT_DRAIN * dt, 0, STAMINA_MAX);
  } else {
    const fed = player.t < player.fedUntil;
    player.stamina = clamp(
      player.stamina + STAMINA_REGEN * (fed ? 2 : 1) * dt, 0, STAMINA_MAX);
  }
  return { terrain, flooded, sprinting: wantsSprint };
}

// Footstep cadence for audio/particles: true on each stride beat.
export function strideBeat(player, sprinting) {
  if (!player.moving || player.stepTimer > 0) return false;
  player.stepTimer = sprinting ? 0.27 : 0.38;
  return true;
}

// Aboard the cart the rider still recovers: fed timer and stamina
// regen run at the same rates as on foot.
export function regenAboard(player, dt) {
  player.t += dt;
  player.stamina = clamp(player.stamina +
    STAMINA_REGEN * (player.t < player.fedUntil ? 2 : 1) * dt,
    0, STAMINA_MAX);
}
