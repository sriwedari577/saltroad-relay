// Tide clock and weather: pure functions of run time, shared by the
// game, the HUD and the balance sim. The wind starts as a fair easterly
// (tailwind out) and veers southerly, so the homeward legs beat into it;
// the storm front walks in from the west behind the rider.

import { DEADLINE } from './config.js';
import { clamp } from './random.js';

// Wind direction is where the wind blows TOWARD, radians, 0 = east,
// positive = toward the south (screen y grows downward).
export function windAt(t) {
  const dir = -0.25 + 0.85 * Math.sin(t * 0.016);
  const strength = 0.72 + 0.28 * Math.sin(t * 0.043 + 1.3);
  const gustPulse = Math.max(0, Math.sin(t * 0.85) * Math.sin(t * 0.23 + 2));
  const gust = Math.pow(gustPulse, 3) * strength;
  return { dir, strength, gust };
}

export const COMPASS = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
export function compassOf(dir) {
  const idx = ((Math.round(dir / (Math.PI / 4)) % 8) + 8) % 8;
  return COMPASS[idx];
}

// 0 at the start, 1 at the tide bell. Slightly back-loaded: the pan
// stays rideable early, then the last third floods in earnest.
export function tideLevelAt(t) {
  return Math.pow(clamp(t / DEADLINE, 0, 1), 1.15);
}

export const TIDE_STAGES = [
  { at: 0.00, label: 'LOW WATER' },
  { at: 0.25, label: 'CHAN. FULL' },
  { at: 0.50, label: 'MUD DROWNS' },
  { at: 0.75, label: 'SALT UNDER' },
  { at: 0.92, label: 'BELL NEAR' },
];
export function tideStageAt(t) {
  const level = tideLevelAt(t);
  let stage = TIDE_STAGES[0];
  for (const s of TIDE_STAGES) if (level >= s.at) stage = s;
  return stage;
}

// Storm front x position: already biting the western pan at the start
// and across most of it by the bell, so competent routes meet it.
// Asymmetric counterplay behind the front: boots keep x0.92, while a
// sail-cart is dragged by its sail — x0.68 at full trim, easing toward
// x0.92 as the rider reefs (S) toward the storm optimum near 55% trim.
export const STORM_FRONT_START = 1400;
export const STORM_FRONT_SPAN = 6800;
export const STORM_FRONT_SPEED = STORM_FRONT_SPAN / DEADLINE;
export function stormFrontX(t) {
  return STORM_FRONT_START + clamp(t / DEADLINE, 0, 1) * STORM_FRONT_SPAN;
}
export function stormGap(x, t) { return x - stormFrontX(t); }
export function stormEta(x, t) {
  const gap = stormGap(x, t);
  return gap <= 0 ? 0 : gap / STORM_FRONT_SPEED;
}

// Daylight cools as the tide rises: warm noon to bruised storm dusk.
export function daylightAt(t) {
  return 1 - 0.45 * clamp(t / DEADLINE, 0, 1);
}

export function stormFactor(x, t, mode = 'foot', trim = 1) {
  if (x >= stormFrontX(t)) return 1;
  if (mode !== 'cart') return 0.92;
  const reef = clamp(trim, 0, 1);
  return 0.92 - 0.24 * reef * reef;
}
