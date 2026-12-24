// The letter run: 7 storm letters delivered in sequence, each graded
// on how dry its seal stayed. Pure state machine — the selftest drives
// it to both the win and the lose transition without a browser.

import { LETTER_COUNT, DEADLINE, DELIVERY_SHELLS, gradeFor, deliveryScore } from './config.js';
import { VILLAGES, ROUTE, NPC_NAMES } from './world-data.js';
import { clamp } from './random.js';

export function createQuest() {
  return {
    idx: 0,               // next letter to deliver, 0..7
    condition: 100,       // dryness of the letter in hand
    score: 0,
    delivered: [],        // { village, grade, condition, score }
    done: false,
    failed: false,
  };
}

export function currentTarget(quest) {
  if (quest.idx >= LETTER_COUNT) return null;
  const villageIndex = ROUTE[quest.idx];
  return {
    villageIndex,
    village: VILLAGES[villageIndex],
    recipient: NPC_NAMES[villageIndex][0],
    letterNo: quest.idx + 1,
  };
}

// Wading (or floating) with cargo soaks the seal. Called per frame.
export function soakLetter(quest, rate, dt) {
  if (quest.done || quest.failed) return;
  quest.condition = clamp(quest.condition - rate * dt, 0, 100);
}

// Hand the letter over. Returns the receipt the HUD toasts.
export function deliverLetter(quest) {
  const target = currentTarget(quest);
  if (!target) return null;
  const grade = gradeFor(quest.condition);
  const score = deliveryScore(quest.condition);
  quest.delivered.push({
    village: target.village.name, grade,
    condition: Math.round(quest.condition), score,
  });
  quest.score += score;
  quest.idx += 1;
  quest.condition = 100;
  if (quest.idx >= LETTER_COUNT) quest.done = true;
  return {
    village: target.village.name, recipient: target.recipient,
    grade, score, shells: DELIVERY_SHELLS, finished: quest.done,
  };
}

// Win bonus: seconds left on the tide clock, paid once at the bell.
export function winBonus(t) {
  return Math.max(0, Math.round((DEADLINE - t) * 25));
}

// The tide bell decides. Returns 'win' | 'lose' | null.
export function checkEnd(quest, t) {
  if (quest.done) return 'win';
  if (t >= DEADLINE) { quest.failed = true; return 'lose'; }
  return null;
}

export function lettersRemaining(quest) {
  return LETTER_COUNT - quest.idx;
}
