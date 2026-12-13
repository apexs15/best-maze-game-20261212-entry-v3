// Patrolling sentinels with red vision cones: the visible stakes of Torchchart.
import { bfsPath, keyOf } from './maze-gen.js';

// A sentinel walks a fixed patrol route between two far floor tiles,
// ping-ponging forever. Its cone reaches 3 tiles along its facing.
export function makeSentinel(grid, a, b, speed) {
  const route = bfsPath(grid, a, b) || [a];
  return {
    route, index: 0, dirSign: 1, progress: 0, speed,
    x: a.x, y: a.y, px: a.x, py: a.y, facing: { x: 1, y: 0 }, frozen: 0,
  };
}

export function stepSentinel(s, dt) {
  if (s.frozen > 0) { s.frozen -= dt; return; }
  if (s.route.length < 2) return;
  s.progress += dt * s.speed;
  while (s.progress >= 1) {
    s.progress -= 1;
    s.index += s.dirSign;
    if (s.index >= s.route.length - 1) { s.index = s.route.length - 1; s.dirSign = -1; }
    if (s.index <= 0) { s.index = 0; s.dirSign = 1; }
  }
  const cur = s.route[s.index];
  const nxt = s.route[Math.min(s.route.length - 1, Math.max(0, s.index + s.dirSign))];
  s.px = cur.x + (nxt.x - cur.x) * s.progress;
  s.py = cur.y + (nxt.y - cur.y) * s.progress;
  s.x = Math.round(s.px); s.y = Math.round(s.py);
  if (nxt.x !== cur.x || nxt.y !== cur.y) {
    s.facing = { x: Math.sign(nxt.x - cur.x), y: Math.sign(nxt.y - cur.y) };
  }
}

// Tiles the cone covers: straight ahead until a wall, widening one step out.
export function coneTiles(grid, s) {
  const tiles = [];
  const perp = { x: s.facing.y, y: s.facing.x };
  for (let step = 1; step <= 3; step++) {
    const cx = s.x + s.facing.x * step;
    const cy = s.y + s.facing.y * step;
    if (cy < 0 || cx < 0 || cy >= grid.length || cx >= grid.length || grid[cy][cx] === 1) break;
    tiles.push({ x: cx, y: cy, heat: 1 - step * 0.22 });
    if (step >= 2) {
      for (const side of [-1, 1]) {
        const sx = cx + perp.x * side, sy = cy + perp.y * side;
        if (sy >= 0 && sx >= 0 && sy < grid.length && sx < grid.length && grid[sy][sx] === 0) {
          tiles.push({ x: sx, y: sy, heat: 0.42 });
        }
      }
    }
  }
  return tiles;
}

export function heroSpotted(grid, sentinels, hero) {
  for (const s of sentinels) {
    if (s.frozen > 0) continue;
    if (s.x === hero.x && s.y === hero.y) return s;
    for (const t of coneTiles(grid, s)) {
      if (t.x === hero.x && t.y === hero.y) return s;
    }
  }
  return null;
}

export function coneKeySet(grid, sentinels) {
  const set = new Set();
  for (const s of sentinels) {
    if (s.frozen > 0) continue;
    for (const t of coneTiles(grid, s)) set.add(keyOf(t.x, t.y));
  }
  return set;
}
