// Terrain field: a 50-unit grid baked once from the world data.
// Causeway planks and village decks stand high; channels lie low and
// flood first; mudflat patches fill the shortcuts between causeways.
// Pure (no DOM) so the balance sim rides the same ground as the player.

import { WORLD_W, WORLD_H, TERRAIN } from './config.js';
import { VILLAGES, CAUSEWAYS, CHANNELS, CHANNEL_HALF_WIDTH,
  CAUSEWAY_HALF_WIDTH, VILLAGE_RADIUS } from './world-data.js';
import { fbm, segDist, dist, clamp } from './random.js';

export const CELL = 50;
export const GRID_W = Math.ceil(WORLD_W / CELL);
export const GRID_H = Math.ceil(WORLD_H / CELL);

let grid = null;      // terrain key per cell
let elev = null;      // elevation 0..1 per cell
let shade = null;     // 0..1 per-cell colour variation for rendering

function distToPolylines(x, y, lines) {
  let best = Infinity;
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const { d } = segDist(x, y, line[i - 1][0], line[i - 1][1], line[i][0], line[i][1]);
      if (d < best) best = d;
    }
  }
  return best;
}

export function buildTerrain() {
  if (grid) return { grid, elev, shade };
  grid = new Array(GRID_W * GRID_H);
  elev = new Float32Array(GRID_W * GRID_H);
  shade = new Float32Array(GRID_W * GRID_H);
  const causewayLines = CAUSEWAYS.map((c) => c.points);
  for (let gy = 0; gy < GRID_H; gy++) {
    for (let gx = 0; gx < GRID_W; gx++) {
      const x = gx * CELL + CELL / 2, y = gy * CELL + CELL / 2;
      const i = gy * GRID_W + gx;
      const patch = fbm(x / 1500, y / 1500, 7);
      const grain = fbm(x / 260, y / 260, 23);
      let key;
      if (VILLAGES.some((v) => dist(x, y, v.x, v.y) < VILLAGE_RADIUS)) {
        key = 'village';
      } else if (distToPolylines(x, y, causewayLines) < CAUSEWAY_HALF_WIDTH) {
        key = 'causeway';
      } else {
        const chanD = distToPolylines(x, y, CHANNELS);
        if (chanD < CHANNEL_HALF_WIDTH) key = 'channel';
        else if (chanD < 300 || patch < 0.44) key = 'mud';
        else key = 'salt';
      }
      grid[i] = key;
      elev[i] = clamp(TERRAIN[key].elev + (grain - 0.5) * 0.16, 0.02, 0.99);
      shade[i] = grain;
    }
  }
  return { grid, elev, shade };
}

const cellIndex = (x, y) => {
  const gx = clamp(Math.floor(x / CELL), 0, GRID_W - 1);
  const gy = clamp(Math.floor(y / CELL), 0, GRID_H - 1);
  return gy * GRID_W + gx;
};

export function terrainAt(x, y) {
  buildTerrain();
  return grid[cellIndex(x, y)];
}
export function elevationAt(x, y) {
  buildTerrain();
  return elev[cellIndex(x, y)];
}

// Tide level runs 0..1 across the run; ground below level*0.8 is under
// water. Channels flood almost at once, mudflat by mid-run, dry salt
// late; causeway planks and village decks stay dry to the bell.
export function isFlooded(x, y, tideLevel) {
  return elevationAt(x, y) < tideLevel * 0.8;
}
export function waterDepth(x, y, tideLevel) {
  return Math.max(0, tideLevel * 0.8 - elevationAt(x, y));
}

export function nearestVillage(x, y) {
  let best = null, bestD = Infinity;
  VILLAGES.forEach((v, i) => {
    const d = dist(x, y, v.x, v.y);
    if (d < bestD) { bestD = d; best = { ...v, index: i, distance: d }; }
  });
  return best;
}

export function terrainCounts() {
  buildTerrain();
  const counts = {};
  for (const key of grid) counts[key] = (counts[key] || 0) + 1;
  return counts;
}
