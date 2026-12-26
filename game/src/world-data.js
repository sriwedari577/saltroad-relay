// The pan itself: 9 stilt villages, 12 named landmarks (6 carry beacons),
// the plank causeway network, the tidal channels, and the letter route.
// Pure data + geometry helpers; no DOM, so the balance sim imports it too.

import { mulberry32, dist } from './random.js';

// x,y in world units (9000 x 6000). North is up (small y). The rider
// starts at Brinewatch and carries storm letters east, then home north-west.
export const VILLAGES = [
  { name: 'Brinewatch',  x: 950,  y: 5100, role: 'home',   hue: '#e8b04b' },
  { name: 'Saltmere',    x: 2300, y: 4050, role: 'letter', hue: '#7fd1c0' },
  { name: 'Gullpost',    x: 3900, y: 4600, role: 'letter', hue: '#f2f0e6' },
  { name: 'Tidemill',    x: 5100, y: 3150, role: 'letter', hue: '#e07a5f' },
  { name: 'Kettlewick',  x: 6750, y: 4050, role: 'letter', hue: '#c9a7eb' },
  { name: 'Heronfall',   x: 7950, y: 2550, role: 'letter', hue: '#8ecae6' },
  { name: 'Wickshore',   x: 6350, y: 1200, role: 'letter', hue: '#ffb703' },
  { name: 'Bellhaven',   x: 4050, y: 950,  role: 'letter', hue: '#ef476f' },
  { name: 'Mudlark Row', x: 1500, y: 1650, role: 'market', hue: '#a7c957' },
];
export const HOME = 0;
export const ROUTE = [1, 2, 3, 4, 5, 6, 7]; // 7 letters, in order

export const LANDMARKS = [
  { name: 'The Listening Tower',    x: 3050, y: 5050, kind: 'tower',    beacon: true },
  { name: 'Salt Pyramid of Vey',    x: 4650, y: 5250, kind: 'pyramid',  beacon: false },
  { name: 'Wreck of the Amaranth',  x: 5850, y: 4750, kind: 'wreck',    beacon: false },
  { name: 'Heron Arch',             x: 7450, y: 4900, kind: 'arch',     beacon: false },
  { name: 'Lantern Stair',          x: 8550, y: 3600, kind: 'stair',    beacon: true },
  { name: 'Crane of Nine Ropes',    x: 7050, y: 3150, kind: 'crane',    beacon: true },
  { name: 'Glass Obelisk',          x: 5650, y: 1950, kind: 'obelisk',  beacon: true },
  { name: 'Windmill of Teeth',      x: 4450, y: 2150, kind: 'windmill', beacon: false },
  { name: 'Ribgate',                x: 2750, y: 2450, kind: 'ribs',     beacon: false },
  { name: 'The Drowned Chapel',     x: 950,  y: 2950, kind: 'chapel',   beacon: false },
  { name: 'Mirror Stone',           x: 2150, y: 750,  kind: 'stone',    beacon: true },
  { name: 'The Bell Frame',         x: 5450, y: 650,  kind: 'bell',     beacon: true },
];

// Causeway edges between villages. bend = perpendicular offset of the two
// mid points, as a fraction of the leg; planks never run ruler-straight.
const EDGES = [
  [0, 1, 0.10, -0.06], [1, 2, -0.08, 0.09], [2, 3, 0.07, -0.10],
  [3, 4, -0.09, 0.05], [4, 5, 0.08, -0.07], [5, 6, -0.06, 0.10],
  [6, 7, 0.05, -0.08], [8, 1, 0.09, -0.05], [8, 7, -0.07, 0.06],
  [3, 6, 0.10, 0.04], [4, 6, -0.08, -0.04], [0, 8, 0.06, 0.09],
];

function edgePoints(a, b, bend1, bend2) {
  const A = VILLAGES[a], B = VILLAGES[b];
  const dx = B.x - A.x, dy = B.y - A.y;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len, py = dx / len;
  const at = (t, bend) => [
    A.x + dx * t + px * bend * 2.2 * len,
    A.y + dy * t + py * bend * 2.2 * len,
  ];
  return [[A.x, A.y], at(0.34, bend1), at(0.68, bend2), [B.x, B.y]];
}

export const CAUSEWAYS = EDGES.map(([a, b, b1, b2]) => ({
  a, b, points: edgePoints(a, b, b1, b2),
}));

// Plank path between two villages if a causeway joins them directly.
export function causewayPath(a, b) {
  for (const c of CAUSEWAYS) {
    if (c.a === a && c.b === b) return c.points;
    if (c.a === b && c.b === a) return [...c.points].reverse();
  }
  return null;
}

// Tidal channels: wading water even at low tide, first to flood.
export const CHANNELS = [
  [[0, 3600], [1200, 3300], [2400, 3550], [3600, 3200], [4800, 3500],
   [6200, 3200], [7600, 3500], [9000, 3250]],
  [[0, 1900], [1500, 2150], [3000, 1850], [4500, 1600], [6000, 1850],
   [7500, 1500], [9000, 1750]],
  [[1500, 6000], [2300, 4700], [3100, 3600], [4200, 2700], [5300, 1750],
   [6400, 800], [7200, 0]],
];
export const CHANNEL_HALF_WIDTH = 95;
export const CAUSEWAY_HALF_WIDTH = 46;
export const VILLAGE_RADIUS = 210;

// Three villagers per village; the first name receives the storm letter.
export const NPC_NAMES = [
  ['Maren Salt', 'Old Cob', 'Pell'], ['Ivo Brine', 'Sanna', 'Tomas Reed'],
  ['Gullmother', 'Fen', 'Ada Wick'], ['Miller Joss', 'Rune', 'Bette'],
  ['Kettle An', 'Porridge', 'Silas'], ['Heron Widow', 'Cai', 'Moss'],
  ['Wick Keeper', 'Lio', 'Harriet'], ['Bell Ringer', 'Nia', 'Corin'],
  ['Mudlark Jo', 'Silt', 'Prawn'],
];
export const NPC_LINES = [
  'Storm letter? Read it twice, rider.',
  'Tide bell waits for no one. Go!',
  'Dry seals, good rider. Thank you.',
  'We will shutter the stilts tonight.',
  'Shells for your trouble, and hurry.',
  'The pan floods fast past the hour.',
  'You came over the mud? Brave.',
];

// Shell pickups scattered on the pan (fixed seed: same pan every run).
export const PICKUPS = (() => {
  const rng = mulberry32(20261224);
  const out = [];
  while (out.length < 42) {
    const x = 350 + rng() * 8300, y = 350 + rng() * 5300;
    if (VILLAGES.some((v) => dist(x, y, v.x, v.y) < 320)) continue;
    out.push({ x, y, taken: false });
  }
  return out;
})();

// Terrain zone labels painted on the pan. Selftest asserts every label
// point's terrainAt() matches the ground the label names.
export const ZONE_LABELS = [
  [3000, 4400, 'DRY SALT — FULL SPEED'],
  [3600, 3200, 'SHALLOW CHANNEL — WADE SLOW'],
  [6200, 3200, 'SHALLOW CHANNEL'],
  [6150, 3100, 'CHANNEL — HULL GRINDS'],
  [7050, 3600, 'MUDFLAT — CART GLIDES'],
  [4500, 2700, 'MUDFLAT — BOOTS SINK'],
  [8000, 3200, 'MUDFLAT'],
  [1400, 4200, 'CAUSEWAY PLANKS — FAST ON FOOT'],
  [5200, 4200, 'DRY SALT'],
  [1500, 2600, 'MUDFLAT'],
  [8500, 1800, 'MUDFLAT'],
  [2000, 5400, 'MUDFLAT'],
  [7200, 900, 'DRY SALT'],
  [1000, 900, 'DRY SALT'],
  [5800, 5200, 'DRY SALT'],
];

export function routeLegs() {
  const legs = [];
  let from = HOME;
  for (const to of ROUTE) {
    legs.push({
      from, to,
      direct: dist(VILLAGES[from].x, VILLAGES[from].y, VILLAGES[to].x, VILLAGES[to].y),
    });
    from = to;
  }
  return legs;
}
// Dijkstra projection estimator: approach weighted 1.5 (terrain vs plank speed)
const PLEN=c=>{let s=0;for(let i=1;i<c.points.length;i++)s+=Math.hypot(c.points[i][0]-c.points[i-1][0],c.points[i][1]-c.points[i-1][1]);return s};
const DIST9=(()=>{const D=Array.from({length:9},(_,i)=>Array.from({length:9},(_,j)=>i===j?0:1e18));for(const c of CAUSEWAYS){D[c.a][c.b]=D[c.b][c.a]=PLEN(c)}for(let k=0;k<9;k++)for(let i=0;i<9;i++)for(let j=0;j<9;j++)D[i][j]=Math.min(D[i][j],D[i][k]+D[k][j]);return D})();
export function plankDistance(x,y,target){let best=1e18;for(const c of CAUSEWAYS){let along=0;const total=PLEN(c);for(let i=1;i<c.points.length;i++){const [ax,ay]=c.points[i-1],[bx,by]=c.points[i];const dx=bx-ax,dy=by-ay,L2=dx*dx+dy*dy||1;let t=((x-ax)*dx+(y-ay)*dy)/L2;t=Math.max(0,Math.min(1,t));const px=ax+dx*t,py=ay+dy*t,seg=Math.sqrt(L2);const cand=1.5*Math.hypot(x-px,y-py)+Math.min(along+seg*t+DIST9[c.a][target],total-(along+seg*t)+DIST9[c.b][target]);if(cand<best)best=cand;along+=seg}}return Math.max(0,best-330)}
