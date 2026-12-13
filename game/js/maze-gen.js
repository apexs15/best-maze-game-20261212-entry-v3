// Seeded maze generation, braided loops and BFS routing for Torchchart.
export function seededRng(seed) {
  let s = (seed >>> 0) || 1;
  return function nextRandom() {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export const keyOf = (x, y) => x + ',' + y;
export const DIRS = [
  { x: 1, y: 0, name: 'right' }, { x: -1, y: 0, name: 'left' },
  { x: 0, y: 1, name: 'down' }, { x: 0, y: -1, name: 'up' },
];

// Recursive-backtracker labyrinth on an odd lattice, then braid extra loops
// so the player always faces real route choices, never one forced snake.
export function generateMaze(size, seed, braidChance) {
  const rng = seededRng(seed);
  const grid = Array.from({ length: size }, () => new Array(size).fill(1));
  const stack = [{ x: 1, y: 1 }];
  grid[1][1] = 0;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ x: cur.x + d.x * 2, y: cur.y + d.y * 2, wx: cur.x + d.x, wy: cur.y + d.y }))
      .filter((n) => n.x > 0 && n.y > 0 && n.x < size - 1 && n.y < size - 1 && grid[n.y][n.x] === 1);
    if (!options.length) { stack.pop(); continue; }
    const pick = options[Math.floor(rng() * options.length)];
    grid[pick.wy][pick.wx] = 0;
    grid[pick.y][pick.x] = 0;
    stack.push({ x: pick.x, y: pick.y });
  }
  let loops = 0;
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      if (grid[y][x] !== 1) continue;
      const horiz = grid[y][x - 1] === 0 && grid[y][x + 1] === 0;
      const vert = grid[y - 1][x] === 0 && grid[y + 1][x] === 0;
      if ((horiz || vert) && rng() < braidChance) { grid[y][x] = 0; loops++; }
    }
  }
  return { grid, size, loops, rng };
}

export function floorNeighbours(grid, x, y, passable) {
  const out = [];
  for (const d of DIRS) {
    const nx = x + d.x, ny = y + d.y;
    if (ny < 0 || nx < 0 || ny >= grid.length || nx >= grid.length) continue;
    if (passable ? passable(nx, ny, d) : grid[ny][nx] === 0) out.push({ x: nx, y: ny, dir: d });
  }
  return out;
}

// Breadth-first route; passable(x, y, dir) may veto doors / one-way tiles.
export function bfsPath(grid, from, to, passable) {
  const prev = new Map([[keyOf(from.x, from.y), null]]);
  const queue = [{ x: from.x, y: from.y }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur.x === to.x && cur.y === to.y) break;
    for (const n of floorNeighbours(grid, cur.x, cur.y, passable)) {
      const k = keyOf(n.x, n.y);
      if (!prev.has(k)) { prev.set(k, cur); queue.push({ x: n.x, y: n.y }); }
    }
  }
  if (!prev.has(keyOf(to.x, to.y))) return null;
  const path = [];
  let cur = { x: to.x, y: to.y };
  while (cur) { path.push(cur); cur = prev.get(keyOf(cur.x, cur.y)); }
  return path.reverse();
}

export function bfsDistances(grid, from, passable) {
  const dist = new Map([[keyOf(from.x, from.y), 0]]);
  const queue = [{ x: from.x, y: from.y }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const n of floorNeighbours(grid, cur.x, cur.y, passable)) {
      const k = keyOf(n.x, n.y);
      if (!dist.has(k)) { dist.set(k, dist.get(keyOf(cur.x, cur.y)) + 1); queue.push({ x: n.x, y: n.y }); }
    }
  }
  return dist;
}

export function deadEndTiles(grid) {
  const out = [];
  for (let y = 1; y < grid.length - 1; y++) {
    for (let x = 1; x < grid.length - 1; x++) {
      if (grid[y][x] === 0 && floorNeighbours(grid, x, y).length === 1) out.push({ x, y });
    }
  }
  return out;
}

export function countFloor(grid) {
  let n = 0;
  for (const row of grid) for (const cell of row) if (cell === 0) n++;
  return n;
}

// Interior wall tiles with floor on both sides: breach-charge targets.
export function crackedWallCandidates(grid) {
  const out = [];
  for (let y = 1; y < grid.length - 1; y++) {
    for (let x = 1; x < grid.length - 1; x++) {
      if (grid[y][x] !== 1) continue;
      const horiz = grid[y][x - 1] === 0 && grid[y][x + 1] === 0;
      const vert = grid[y - 1][x] === 0 && grid[y + 1][x] === 0;
      if (horiz !== vert) out.push({ x, y });
    }
  }
  return out;
}
