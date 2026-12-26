// Shells, food and the village market. Shells come from deliveries,
// lit beacons and pickups on the pan; they buy stamina food and cart
// repairs at any village stall. Pure logic, no DOM.

import { FOOD_PRICE, REPAIR_PRICE, STAMINA_MAX } from './config.js';
import { clamp } from './random.js';

export function createWallet() {
  return { shells: 6, food: 1, shellsEarned: 0 };
}

export function earnShells(wallet, amount) {
  if (!Number.isFinite(amount) || amount <= 0) return wallet.shells;
  wallet.shells += amount;
  wallet.shellsEarned += amount;
  return wallet.shells;
}

// Buy a salt-cake meal: +1 food, eaten with F.
export function buyFood(wallet) {
  if (wallet.shells < FOOD_PRICE) return { ok: false, why: 'Not enough shells' };
  wallet.shells -= FOOD_PRICE;
  wallet.food += 1;
  return { ok: true, why: `Salt-cake packed (+1 food, ${wallet.food} carried)` };
}

// Patch the cart hull back to sound.
export function repairCart(wallet, cart) {
  if (cart.hull >= 99) return { ok: false, why: 'Hull already sound' };
  if (wallet.shells < REPAIR_PRICE) return { ok: false, why: 'Not enough shells' };
  wallet.shells -= REPAIR_PRICE;
  cart.hull = 100;
  return { ok: true, why: 'Runners re-shod, hull sound (100%)' };
}

// Eat: restores stamina now and keeps regen doubled while fed.
export function eatFood(wallet, player) {
  if (player.t < player.fedUntil) return { ok: false, why: 'Still fed — wait' };
  if (wallet.food <= 0) return { ok: false, why: 'No food — buy at a market (1)' };
  wallet.food -= 1;
  player.stamina = clamp(player.stamina + 55, 0, STAMINA_MAX);
  player.fedUntil = player.t + 25;
  return { ok: true, why: 'Salt-cake eaten — stamina restored' };
}
