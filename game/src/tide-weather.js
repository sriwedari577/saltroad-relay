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
  { at: 0.25, label: 'CHANNELS BRIMMING' },
  { at: 0.50, label: 'MUDFLAT DROWNING' },
  { at: 0.75, label: 'SALT GOING UNDER' },
  { at: 0.92, label: 'BELL ABOUT TO RING' },
];
export function tideStageAt(t) {
  const level = tideLevelAt(t);
  let stage = TIDE_STAGES[0];
  for (const s of TIDE_STAGES) if (level >= s.at) stage = s;
  return stage;
}

// Storm front x position: off the west edge at the start, across most
// of the pan by the bell. Purely visual pressure plus gust streaks.
export function stormFrontX(t) {
  return -1600 + (clamp(t / DEADLINE, 0, 1)) * 8600;
}

// Daylight cools as the tide rises: warm noon to bruised storm dusk.
export function daylightAt(t) {
  return 1 - 0.45 * clamp(t / DEADLINE, 0, 1);
}
