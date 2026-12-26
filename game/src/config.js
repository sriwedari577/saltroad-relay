// SALTROAD RELAY — shared constants and pure speed/wind maths.
// Every number printed on the cover or HUD comes from this file, so the
// caption can be checked against the code: full sail downwind on dry salt
// is CART_BASE * WIND_DOWN = 264 * 1.45 = 383 u/s = 3.2x FOOT_SPEED;
// dead upwind it is 264 * 0.36 = 95 u/s = 0.8x FOOT_SPEED. Walk then.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 9000;
export const WORLD_H = 6000;

export const FOOT_SPEED = 120;          // units per second, walking
export const SPRINT_MULT = 1.5;         // Shift, drains stamina
export const CART_BASE = 264;           // sail-cart hull speed before wind
export const WIND_DOWN = 1.45;          // wind factor, heading with the wind
export const WIND_UP = 0.36;            // wind factor, heading into the wind
export const DEADLINE = 185;            // seconds until the tide bell (lose)
export const LETTER_COUNT = 7;
export const VILLAGE_COUNT = 9;
export const LANDMARK_COUNT = 12;
export const BEACON_COUNT = 6;

export const CAPTION =
  'CALM AIR, FULL TRIM, DRY SALT, SOUND HULL: DOWNWIND 3.2x WALKING · UPWIND 0.8x — WALK THE CAUSEWAY';
export const SPEC_STRIP =
  '9 villages · 7 storm letters · 12 landmarks · 1 rising tide';

// Terrain speed multipliers. The cart's runners glide on mudflat where
// boots sink; planks rattle it slow on causeways where boots are fastest;
// channels are wading for boots and a drag for the hull.
export const TERRAIN = {
  salt:     { label: 'DRY SALT',        foot: 1.00, cart: 1.00, elev: 0.55 },
  causeway: { label: 'CAUSEWAY PLANKS', foot: 1.15, cart: 0.52, elev: 0.92 },
  mud:      { label: 'MUDFLAT',         foot: 0.55, cart: 1.38, elev: 0.34 },
  channel:  { label: 'SHALLOW CHANNEL', foot: 0.45, cart: 0.70, elev: 0.12 },
  village:  { label: 'VILLAGE DECK',    foot: 1.10, cart: 0.60, elev: 0.95 },
};
export const FLOOD_FOOT = 0.40;   // flooded ground, on foot
export const FLOOD_CART = 0.78;   // flooded ground, cart floats its runners

export const STAMINA_MAX = 100;
export const SPRINT_DRAIN = 15;   // per second
export const STAMINA_REGEN = 11;  // per second, doubled while fed
export const FOOD_PRICE = 4;      // shells
export const REPAIR_PRICE = 6;    // shells
export const DELIVERY_SHELLS = 8;
export const BEACON_SHELLS = 5;
export const PICKUP_SHELLS = 2;
export const WET_RATE_FOOT = 6;   // letter condition lost per second wading
export const WET_RATE_CART = 3.5;
export const HULL_PENALTY = 25; // score points per hull point lost at finish // letter condition lost per second afloat

// Wind factor for a heading: alignment 1 = running with the wind,
// -1 = beating straight into it. Smooth curve, exact at both ends.
export function windFactor(alignment) {
  const a = Math.max(-1, Math.min(1, alignment));
  if (a >= 1) return WIND_DOWN;
  if (a <= -1) return WIND_UP;
  const t = (a + 1) / 2;
  return WIND_UP + (WIND_DOWN - WIND_UP) * Math.pow(t, 1.3);
}

// Sail trim: W raises sail, S lowers it. Full trim is the caption number;
// a lowered sail is slower but spares the hull in gusts and channels.
export function trimFactor(trim) {
  return 0.72 + 0.28 * Math.max(0, Math.min(1, trim));
}

export function footSpeed(terrainKey, flooded, sprinting) {
  const base = FOOT_SPEED * (sprinting ? SPRINT_MULT : 1);
  if (flooded) return base * FLOOD_FOOT;
  return base * TERRAIN[terrainKey].foot;
}

export function cartSpeed(terrainKey, flooded, alignment, trim, hull, gust) {
  const ground = flooded ? FLOOD_CART : TERRAIN[terrainKey].cart;
  const hullFactor = hull <= 0 ? 0.35 : 0.5 + 0.5 * (hull / 100); // damage slows you
  const gustFactor = 1 + 0.18 * Math.max(0, gust || 0);
  return CART_BASE * windFactor(alignment) * trimFactor(trim) *
    ground * hullFactor * gustFactor;
}

export function gradeFor(condition) {
  condition = Math.round(condition); // display/score/grade agree
  if (condition >= 92) return 'S';
  if (condition >= 78) return 'A';
  if (condition >= 58) return 'B';
  if (condition >= 35) return 'C';
  return 'D';
}

export function deliveryScore(condition) {
  return 1000 + Math.round(condition) * 10;
}

export const fmtTime = (s) => {
  s = Math.max(0, Math.ceil(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
export const fmtDist = (d) => (d >= 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d)} m`);
