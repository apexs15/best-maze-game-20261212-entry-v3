// Route-changing tools and costly-wrong-turn rules: breach, flare, one-way, crumble.
import { keyOf } from './maze-gen.js';

// Breach charge: blast the cracked wall the hero faces into rubble floor.
export function breachWall(state) {
  const tx = state.hero.x + state.hero.facing.x;
  const ty = state.hero.y + state.hero.facing.y;
  const k = keyOf(tx, ty);
  if (state.breaches <= 0) return { ok: false, why: 'No breach charges left' };
  if (!state.cracked.has(k)) return { ok: false, why: 'Face a cracked wall, then SPACE' };
  state.cracked.delete(k);
  state.grid[ty][tx] = 0;
  state.rubble.add(k);
  state.breaches--;
  state.breachesUsed++;
  return { ok: true, x: tx, y: ty };
}

// Torch flare: freeze every sentinel and light a ring of chart around the hero.
export function fireFlare(state) {
  if (state.flares <= 0) return { ok: false, why: 'No flares left' };
  state.flares--;
  state.flareRing = { x: state.hero.x, y: state.hero.y, t: 0 };
  for (const s of state.sentinels) s.frozen = Math.max(s.frozen, 3.2);
  for (let y = state.hero.y - 4; y <= state.hero.y + 4; y++) {
    for (let x = state.hero.x - 4; x <= state.hero.x + 4; x++) {
      if (y < 0 || x < 0 || y >= state.size || x >= state.size) continue;
      if (state.grid[y][x] === 0 && Math.hypot(x - state.hero.x, y - state.hero.y) <= 4.2) {
        state.charted.add(keyOf(x, y));
      }
    }
  }
  return { ok: true };
}

// One-way chevron tiles: enterable only along their arrow, never against it.
export function oneWayAllows(state, fromX, fromY, toX, toY) {
  const arrow = state.oneWay.get(keyOf(toX, toY));
  if (!arrow) return true;
  return arrow.x === toX - fromX && arrow.y === toY - fromY;
}

// Crumbling chart tiles collapse into pits once the hero steps off them.
export function crumbleStep(state, leftX, leftY) {
  const k = keyOf(leftX, leftY);
  if (!state.crumble.has(k)) return false;
  state.crumble.delete(k);
  state.pits.add(k);
  return true;
}

export function isPit(state, x, y) {
  return state.pits.has(keyOf(x, y));
}

// Backtracking over charted ground scars it and taxes the run: wrong turns cost.
export function backtrackTax(state, x, y) {
  const k = keyOf(x, y);
  if (!state.visited.has(k) || state.trail[state.trail.length - 1] === k) return 0;
  state.scars.add(k);
  state.backtracks++;
  state.timePenalty += 0.5;
  return 1;
}
