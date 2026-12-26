// Villagers: three per village, wandering the stilt decks with name
// labels. The letter recipient waits near the market stall and speaks
// when the storm letter lands.

import { VILLAGES, NPC_NAMES, NPC_LINES, VILLAGE_RADIUS } from './world-data.js';
import { mulberry32, clamp } from './random.js';

const COATS = ['#b5523c', '#3c6e91', '#6a994e', '#bc6c25', '#5e548e',
  '#9d4edd', '#277da1', '#f28482', '#577590'];

export function createNpcs(seed = 7) {
  const rng = mulberry32(seed);
  const npcs = [];
  VILLAGES.forEach((v, vi) => {
    NPC_NAMES[vi].forEach((name, ni) => {
      const a = rng() * Math.PI * 2, r = 40 + rng() * 120;
      const recipient = ni === 0 && vi >= 1 && vi <= 7;
      npcs.push({
        name, village: vi, recipient,
        // Recipients wait at the market stall; others wander decks.
        x: recipient ? v.x + 55 : v.x + Math.cos(a) * r,
        y: recipient ? v.y + 30 : v.y + Math.sin(a) * r,
        tx: v.x, ty: v.y, wait: rng() * 3, face: rng() * Math.PI * 2,
        coat: COATS[(vi * 3 + ni) % COATS.length],
        phase: rng() * 10, bubble: '', bubbleUntil: -1,
      });
    });
  });
  return npcs;
}

export function stepNpcs(npcs, t, dt, rng) {
  for (const n of npcs) {
    const v = VILLAGES[n.village];
    n.phase += dt * 6;
    if (n.recipient) continue; // waits at the stall for the letter
    if (n.wait > 0) { n.wait -= dt; continue; }
    const dx = n.tx - n.x, dy = n.ty - n.y;
    const d = Math.hypot(dx, dy);
    if (d < 12) {
      const a = rng() * Math.PI * 2, r = 30 + rng() * (VILLAGE_RADIUS - 70);
      n.tx = v.x + Math.cos(a) * r;
      n.ty = v.y + Math.sin(a) * r;
      n.wait = 1 + rng() * 3.5;
    } else {
      const sp = 34;
      n.x += (dx / d) * sp * dt;
      n.y += (dy / d) * sp * dt;
      n.face = Math.atan2(dy, dx);
    }
    n.x = clamp(n.x, v.x - VILLAGE_RADIUS, v.x + VILLAGE_RADIUS);
    n.y = clamp(n.y, v.y - VILLAGE_RADIUS, v.y + VILLAGE_RADIUS);
  }
}

export function speak(npc, t, line) {
  npc.bubble = line || NPC_LINES[Math.floor(t * 7) % NPC_LINES.length];
  npc.bubbleUntil = t + 4.5;
}

export function recipientOf(npcs, villageIndex) {
  return npcs.find((n) => n.village === villageIndex && n.recipient);
}
