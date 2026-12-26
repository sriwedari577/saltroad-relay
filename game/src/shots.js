// Screenshot staging (?shot=cover|map|sail|village&seed=7).
// Each shot sets real game state — position, quest progress, tide time,
// wallet, beacons, fog — then main.js simulates it forward with simple
// steering through the same held-key input a player uses, so speed,
// particles, wake and HUD numbers are the game's own, never painted on.

import { VILLAGES, LANDMARKS, ROUTE } from './world-data.js';
import { recipientOf, speak } from './npcs.js';

const DELIVERED = [
  { village: 'Saltmere', grade: 'S', condition: 96, score: 1960 },
  { village: 'Gullpost', grade: 'A', condition: 84, score: 1840 },
  { village: 'Tidemill', grade: 'S', condition: 93, score: 1930 },
  { village: 'Kettlewick', grade: 'B', condition: 71, score: 1710 },
  { village: 'Heronfall', grade: 'A', condition: 88, score: 1880 },
  { village: 'Wickshore', grade: 'S', condition: 94, score: 1940 },
];

function presetQuest(S, deliveredCount, condition) {
  S.quest.idx = deliveredCount;
  S.quest.delivered = DELIVERED.slice(0, deliveredCount).map((d) => ({ ...d }));
  S.quest.score = S.quest.delivered.reduce((sum, d) => sum + d.score, 0);
  S.quest.condition = condition;
}

// Beacon score and taken pickups must match the staged counters.
function finishStaging(S) {
  S.quest.score += S.beaconsLit.size * 150;
  S.pickups.forEach((p, i) => { p.taken = i < S.pickupsFound; });
}

function revealRoute(S, api, uptoVillage) {
  const stops = [0, ...ROUTE.slice(0, uptoVillage)];
  for (let i = 1; i < stops.length; i++) {
    const a = VILLAGES[stops[i - 1]], b = VILLAGES[stops[i]];
    for (let t = 0; t <= 1; t += 0.08) {
      api.revealAt(S.fog, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 820);
    }
  }
}

function steerCartTo(S, input, tx, ty) {
  let diff = Math.atan2(ty - S.cart.y, tx - S.cart.x) - S.cart.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  input.setHeld({
    left: diff < -0.04, right: diff > 0.04,
    up: true, down: false, sprint: false,
  });
}

function placeAboard(S, x, y, angle, speed, trim = 1) {
  S.cart.x = x; S.cart.y = y; S.cart.angle = angle;
  S.cart.speed = speed; S.cart.trim = trim;
  S.player.aboard = true;
  S.player.x = x; S.player.y = y;
  S.cam.x = x; S.cam.y = y;
}

export function stageShot(S, name, api) {
  if (name === 'cover') {
    // Tailwind run at Gullpost: Listening Tower beacon lit astern,
    // village and market ahead, route line and mark on the pan.
    S.t = 18;
    presetQuest(S, 1, 97);
    S.wallet = { shells: 17, food: 2, shellsEarned: 19 }; // 1*8+1*5+3*2
    S.pickupsFound = 3;
    S.beaconsLit = new Set([0]); // The Listening Tower
    finishStaging(S);
    S.cart.hull = 100;
    S.player.stamina = 84;
    S.stats.distance = 2940;
    S.marker = { x: 3580, y: 4280 };
    revealRoute(S, api, 2);
    api.revealAt(S.fog, LANDMARKS[0].x, LANDMARKS[0].y, 1550);
    placeAboard(S, 2350, 4880, -0.16, 340, 1);
    S.cam.scale = 0.52;
    return {
      seconds: 1.7,
      drive: (s, input) => steerCartTo(s, input, VILLAGES[2].x, VILLAGES[2].y),
      finish: (s, a) => a.toast(
        '✉ Delivered to Ivo Brine, Saltmere — grade S, +8 shells', 30),
    };
  }
  if (name === 'map') {
    S.t = 68;
    presetQuest(S, 4, 88);
    S.wallet = { shells: 31, food: 2, shellsEarned: 63 }; // 4*8+3*5+8*2
    S.pickupsFound = 8;
    S.beaconsLit = new Set([0, 5, 6]);
    finishStaging(S);
    S.cart.hull = 74;
    S.stats.distance = 8940;
    S.marker = { x: 7050, y: 3150 };
    revealRoute(S, api, 5);
    for (const i of S.beaconsLit) {
      api.revealAt(S.fog, LANDMARKS[i].x, LANDMARKS[i].y, 1550);
    }
    placeAboard(S, 7120, 3380, -0.55, 300, 0.95);
    return {
      seconds: 1.2,
      drive: (s, input) => steerCartTo(s, input, VILLAGES[5].x, VILLAGES[5].y),
      finish: (s) => { s.mapOpen = true; s.toast = { text: '', until: -1 }; },
    };
  }
  if (name === 'sail') {
    // Final leg headwind INSIDE the storm front, sail reefed to 55%:
    // the counterplay state the caption and ledger teach.
    S.t = 95;
    presetQuest(S, 6, 91);
    S.wallet = { shells: 26, food: 1, shellsEarned: 70 }; // 6*8+2*5+6*2
    S.pickupsFound = 6;
    S.beaconsLit = new Set([0, 5]);
    finishStaging(S);
    S.cart.hull = 72;
    S.player.stamina = 64;
    S.stats.distance = 11230;
    revealRoute(S, api, 7);
    api.revealAt(S.fog, LANDMARKS[5].x, LANDMARKS[5].y, 1550);
    placeAboard(S, 4750, 1080, Math.PI, 120, 0.55);
    S.cam.scale = 0.74;
    return {
      seconds: 2.2,
      drive: (s, input) => { steerCartTo(s, input, VILLAGES[7].x, VILLAGES[7].y); input.setHeld({ up: false, down: s.cart.trim > 0.55 }); },
      finish: (s, a) => a.toast('🌩 Inside the front — reefed sail, planks may win', 30),
    };
  }
  if (name === 'village') {
    // Just handed the letter over in Gullpost: recipient speaking,
    // market stall open, cart parked by the deck.
    S.t = 34;
    presetQuest(S, 2, 100);
    S.wallet = { shells: 19, food: 1, shellsEarned: 27 }; // 2*8+1*5+3*2
    S.pickupsFound = 3;
    S.beaconsLit = new Set([0]);
    finishStaging(S);
    S.cart.hull = 79;
    S.player.stamina = 58;
    S.stats.distance = 3980;
    revealRoute(S, api, 2);
    api.revealAt(S.fog, LANDMARKS[0].x, LANDMARKS[0].y, 1550);
    const gull = VILLAGES[2];
    S.player.aboard = false;
    S.player.x = gull.x - 40; S.player.y = gull.y + 70;
    S.player.face = -0.5;
    S.cart.x = gull.x - 210; S.cart.y = gull.y + 150;
    S.cart.angle = 0.4; S.cart.speed = 0; S.cart.trim = 0.4;
    S.cam.x = gull.x - 40; S.cam.y = gull.y + 30;
    S.cam.scale = 0.92;
    const recipient = recipientOf(S.npcs, 2);
    if (recipient) { recipient.x = gull.x + 55; recipient.y = gull.y + 30; }
    return {
      seconds: 1.4,
      drive: (s, input) => input.setHeld({
        left: false, right: true, up: false, down: false, sprint: false,
      }),
      finish: (s, a) => {
        const npc = recipientOf(s.npcs, 2);
        if (npc) speak(npc, s.t, 'Seal grade A! We shutter the stilts tonight.');
        a.toast('✉ Delivered to Gullmother, Gullpost — grade A, +8 shells', 30);
      },
    };
  }
  return null;
}
