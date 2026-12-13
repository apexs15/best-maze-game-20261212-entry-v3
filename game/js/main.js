// Torchchart game state, level building, input, loop and screenshot staging.
import { generateMaze, bfsPath, bfsDistances, deadEndTiles, crackedWallCandidates, countFloor, keyOf, seededRng, DIRS } from './maze-gen.js';
import { LEVEL_RECIPES, medalFor, scoreClear, formatClock } from './levels.js';
import { makeSentinel, stepSentinel, heroSpotted, coneKeySet } from './sentinels.js';
import { breachWall, fireFlare, oneWayAllows, crumbleStep, isPit, backtrackTax } from './tools.js';
import { drawBoard, tileCenter, VIEW } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const el = (id) => document.getElementById(id);
const shotMode = new URLSearchParams(location.search).get('shot');

let state = null;
let totalScore = 0;
let held = new Set();
let bufferedDir = null;
let clickPath = [];
let autoResolve = null;
let lastTs = performance.now();
let toastTimer = 0;

function passableFor(st, allowGate, avoidCones) {
  const cones = avoidCones ? coneKeySet(st.grid, st.sentinels) : null;
  return (x, y, dir) => {
    if (st.grid[y][x] !== 0) return false;
    if (isPit(st, x, y)) return false;
    if (cones && cones.has(keyOf(x, y)) && !(x === st.hero.x && y === st.hero.y)) return false;
    if (st.gate && !st.gate.open && x === st.gate.x && y === st.gate.y && !allowGate) return false;
    const arrow = st.oneWay.get(keyOf(x, y));
    if (arrow && dir && (arrow.x !== dir.x || arrow.y !== dir.y)) return false;
    return true;
  };
}

function shuffled(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function buildLevel(index) {
  const recipe = LEVEL_RECIPES[index];
  const { grid, size, rng } = generateMaze(recipe.size, recipe.seed, recipe.braid);
  const start = { x: 1, y: size - 2 };
  const exit = { x: size - 2, y: 1 };
  const solution = bfsPath(grid, start, exit) || [start, exit];
  const solutionSet = new Set(solution.map((p) => keyOf(p.x, p.y)));

  let gate = null;
  let keyItem = null;
  if (recipe.keyGate) {
    // The gate must truly seal the exit: pick a solution tile whose removal
    // disconnects start from exit, so no braided loop sneaks around it.
    const floorTotal = countFloor(grid);
    const cutTiles = solution.slice(2, -1).filter((tile) => {
      if (bfsPath(grid, start, exit, (x, y) => grid[y][x] === 0 && !(x === tile.x && y === tile.y))) return false;
      // The key side must stay big enough to hide a key detour in.
      const reach = bfsDistances(grid, start, (x, y) => grid[y][x] === 0 && !(x === tile.x && y === tile.y));
      return reach.size >= floorTotal * 0.38;
    });
    let gateTile;
    if (cutTiles.length) {
      const target = solution.length * 0.72;
      gateTile = cutTiles.reduce((best, tile) =>
        Math.abs(solution.indexOf(tile) - target) < Math.abs(solution.indexOf(best) - target) ? tile : best);
    } else {
      gateTile = solution[solution.length - 2];
      for (const d of DIRS) {
        const nx = exit.x + d.x, ny = exit.y + d.y;
        if (grid[ny] && grid[ny][nx] === 0 && !(nx === gateTile.x && ny === gateTile.y)) grid[ny][nx] = 1;
      }
    }
    gate = { x: gateTile.x, y: gateTile.y, open: false };
    const reach = bfsDistances(grid, start, (x, y) => grid[y][x] === 0 && !(x === gate.x && y === gate.y));
    const candidates = [];
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const k = keyOf(x, y);
        if (grid[y][x] !== 0 || !reach.has(k) || solutionSet.has(k)) continue;
        if ((x === start.x && y === start.y) || (x === exit.x && y === exit.y)) continue;
        candidates.push({ x, y, score: reach.get(k) + Math.abs(x - gate.x) + Math.abs(y - gate.y) });
      }
    }
    candidates.sort((a, b) => b.score - a.score);
    const pick = candidates[Math.floor(rng() * Math.min(6, candidates.length))] || { x: 1, y: 1 };
    keyItem = { x: pick.x, y: pick.y, taken: false };
  }

  const deadEnds = shuffled(deadEndTiles(grid).filter((p) =>
    !(p.x === start.x && p.y === start.y) && !(p.x === exit.x && p.y === exit.y) &&
    !(keyItem && p.x === keyItem.x && p.y === keyItem.y)), rng);
  const gems = deadEnds.slice(0, recipe.gems).map((p) => ({ x: p.x, y: p.y, taken: false }));

  const cracked = new Set(shuffled(crackedWallCandidates(grid).filter((p) =>
    Math.abs(p.x - start.x) + Math.abs(p.y - start.y) > 4), rng)
    .slice(0, recipe.cracked).map((p) => keyOf(p.x, p.y)));

  const keyPathSet = new Set();
  if (keyItem) {
    for (const p of bfsPath(grid, start, keyItem) || []) keyPathSet.add(keyOf(p.x, p.y));
    for (const p of bfsPath(grid, keyItem, exit) || []) keyPathSet.add(keyOf(p.x, p.y));
  }
  const degree = (x, y) => DIRS.filter((d) => grid[y + d.y] && grid[y + d.y][x + d.x] === 0).length;
  const optionalTiles = shuffled(
    Array.from({ length: size * size }, (_, i) => ({ x: i % size, y: Math.floor(i / size) }))
      .filter((p) => grid[p.y][p.x] === 0 && !solutionSet.has(keyOf(p.x, p.y)) &&
        !keyPathSet.has(keyOf(p.x, p.y)) && degree(p.x, p.y) >= 3), rng);
  const oneWay = new Map();
  for (const p of optionalTiles.slice(0, recipe.oneWay)) {
    const dirs = DIRS.filter((d) => grid[p.y + d.y][p.x + d.x] === 0);
    const d = dirs[Math.floor(rng() * dirs.length)];
    oneWay.set(keyOf(p.x, p.y), { x: d.x, y: d.y });
  }
  const crumble = new Set(optionalTiles.slice(recipe.oneWay, recipe.oneWay + recipe.crumble)
    .map((p) => keyOf(p.x, p.y)));

  const st = {
    recipe, levelIndex: index, grid, size, start, exit, gate, keyItem, gems,
    cracked, oneWay, crumble, pits: new Set(), rubble: new Set(),
    charted: new Set([keyOf(start.x, start.y)]), visited: new Set([keyOf(start.x, start.y)]), scars: new Set(),
    trail: [keyOf(start.x, start.y)], trailPoints: [{ ...start }],
    hero: { x: start.x, y: start.y, px: start.x, py: start.y, facing: { x: 1, y: 0 }, moving: false, tx: start.x, ty: start.y },
    sentinels: [], particles: [], floaters: [],
    moves: 0, backtracks: 0, caught: 0, gemsTaken: 0, breachesUsed: 0,
    breaches: recipe.breaches, flares: recipe.flares, hasKey: false,
    hearts: 3, time: 0, timePenalty: 0, started: false, cleared: false,
    grace: 2.5, shake: 0, flash: 0, flareRing: null, chartedPct: 0,
    floorTotal: countFloor(grid), parMoves: 0, parSeconds: 0,
  };

  const routeLen = keyItem
    ? (bfsPath(grid, start, keyItem) || []).length + (bfsPath(grid, keyItem, exit) || []).length
    : solution.length;
  st.parMoves = Math.round(routeLen * recipe.parFactor);
  st.parSeconds = Math.round(st.parMoves / 3.1 + 9);

  // Sentinels patrol halls that cross the solution, so timing matters.
  const patrolAnchors = shuffled(solution.filter((p, i) =>
    i > solution.length * 0.25 && i < solution.length * 0.9 &&
    !(gate && p.x === gate.x && p.y === gate.y)), rng);
  for (let i = 0; i < recipe.sentinels && patrolAnchors.length; i++) {
    const anchor = patrolAnchors[(i * 3) % patrolAnchors.length];
    const dist = bfsDistances(grid, anchor, (x, y) => grid[y][x] === 0);
    const far = [...dist.entries()]
      .map(([k, d]) => { const [x, y] = k.split(',').map(Number); return { x, y, d }; })
      .filter((p) => p.d >= 5 && p.d <= 9 &&
        !(p.x === start.x && p.y === start.y) && !(p.x === exit.x && p.y === exit.y) &&
        !(gate && p.x === gate.x && p.y === gate.y));
    if (!far.length) continue;
    const other = far[Math.floor(rng() * far.length)];
    const sentinel = makeSentinel(grid, anchor, other, 1.45 + index * 0.14);
    if (sentinel.route.some((p) => Math.abs(p.x - start.x) + Math.abs(p.y - start.y) <= 4)) continue;
    sentinel.index = Math.floor(rng() * Math.max(1, sentinel.route.length - 1));
    st.sentinels.push(sentinel);
  }
  chartAround(st, start.x, start.y);
  updateCharted(st);
  return st;
}

function updateCharted(st) {
  st.chartedPct = Math.min(100, Math.round((st.charted.size / st.floorTotal) * 100));
}

// Torchlight inks the hero's tile and every floor tile beside it.
function chartAround(st, x, y) {
  for (let yy = y - 1; yy <= y + 1; yy++) {
    for (let xx = x - 1; xx <= x + 1; xx++) {
      if (yy < 0 || xx < 0 || yy >= st.size || xx >= st.size) continue;
      if (st.grid[yy][xx] === 0) st.charted.add(keyOf(xx, yy));
    }
  }
}

function loadLevel(index, keepScore) {
  if (!keepScore) totalScore = 0;
  state = buildLevel(Math.max(0, Math.min(LEVEL_RECIPES.length - 1, index)));
  clickPath = []; held.clear(); bufferedDir = null;
  el('banner').classList.add('hidden');
  showToast('Level ' + (index + 1) + ' — ' + state.recipe.name, 1900);
  syncHud();
  if (autoResolve) setTimeout(autoPlayStep, 200);
}

function showToast(text, ms) {
  const toast = el('toast');
  toast.textContent = text;
  toast.classList.remove('hidden');
  toastTimer = (ms || 1600) / 1000;
}

function spawnParticles(x, y, colors, count, speed) {
  const c = tileCenter(state, x, y);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = (0.4 + Math.random()) * (speed || 130);
    state.particles.push({
      x: c.px, y: c.py, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 55,
      r: 2.4 + Math.random() * 4.2, age: 0, life: 0.55 + Math.random() * 0.6,
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }
}

function addFloater(x, y, text, color) {
  const c = tileCenter(state, x, y);
  state.floaters.push({ x: c.px, y: c.py - 18, text, color, age: 0, life: 1.25 });
}

function canEnter(x, y, dir) {
  if (y < 0 || x < 0 || y >= state.size || x >= state.size) return false;
  if (state.grid[y][x] !== 0 || isPit(state, x, y)) return false;
  if (state.gate && !state.gate.open && x === state.gate.x && y === state.gate.y && !state.hasKey) return false;
  return oneWayAllows(state, state.hero.x, state.hero.y, x, y) || !dir;
}

function tryStep(dir) {
  const hero = state.hero;
  if (state.cleared || hero.moving) { bufferedDir = dir; return false; }
  hero.facing = { x: dir.x, y: dir.y };
  const nx = hero.x + dir.x, ny = hero.y + dir.y;
  if (!canEnter(nx, ny, dir)) {
    if (state.gate && !state.gate.open && nx === state.gate.x && ny === state.gate.y) {
      showToast('🔒 Locked — fetch the amber KEY first', 1500);
    } else if (state.cracked.has(keyOf(nx, ny))) {
      showToast('💣 Cracked wall — press SPACE to breach', 1500);
    }
    sfx.bump();
    state.shake = Math.max(state.shake, 0.12);
    return false;
  }
  hero.moving = true; hero.tx = nx; hero.ty = ny;
  hero.fromX = hero.x; hero.fromY = hero.y; hero.moveT = 0;
  state.started = true;
  return true;
}

function arriveAtTile() {
  const hero = state.hero;
  const leftX = hero.fromX, leftY = hero.fromY;
  hero.x = hero.tx; hero.y = hero.ty; hero.px = hero.x; hero.py = hero.y; hero.moving = false;
  state.moves++;
  const k = keyOf(hero.x, hero.y);
  const isNew = !state.visited.has(k);
  if (!isNew) {
    const taxed = backtrackTax(state, hero.x, hero.y);
    if (taxed && state.backtracks % 6 === 0) addFloater(hero.x, hero.y, 'backtrack +0.5s', '#ff8a5c');
  }
  state.visited.add(k);
  state.charted.add(k);
  chartAround(state, hero.x, hero.y);
  state.trail.push(k);
  state.trailPoints.push({ x: hero.x, y: hero.y });
  if (state.trailPoints.length > 260) state.trailPoints.shift();
  if (crumbleStep(state, leftX, leftY)) {
    sfx.crumble();
    spawnParticles(leftX, leftY, ['#c98a3a', '#8a5c2a', '#efe2c6'], 9, 90);
    addFloater(leftX, leftY, 'crumbled!', '#ffb02e');
  }
  updateCharted(state);
  sfx.step(isNew);
  if (isNew && Math.random() < 0.5) spawnParticles(hero.x, hero.y, ['#ffd27a', '#ffb02e'], 2, 55);

  for (const gem of state.gems) {
    if (!gem.taken && gem.x === hero.x && gem.y === hero.y) {
      gem.taken = true; state.gemsTaken++; totalScore += 150;
      sfx.gem(); spawnParticles(hero.x, hero.y, ['#35e0ff', '#e8fbff', '#19d3ff'], 18, 150);
      addFloater(hero.x, hero.y, '+150 💎', '#7ae7ff');
    }
  }
  if (state.keyItem && !state.keyItem.taken && state.keyItem.x === hero.x && state.keyItem.y === hero.y) {
    state.keyItem.taken = true; state.hasKey = true; totalScore += 100;
    sfx.key(); spawnParticles(hero.x, hero.y, ['#ffb02e', '#ffe9b8'], 22, 160);
    addFloater(hero.x, hero.y, 'KEY! → GATE', '#ffd27a');
    showToast('🗝️ Key taken — the amber GATE will open', 1800);
  }
  if (state.gate && !state.gate.open && state.gate.x === hero.x && state.gate.y === hero.y && state.hasKey) {
    state.gate.open = true;
    sfx.gate(); state.shake = 0.35;
    spawnParticles(hero.x, hero.y, ['#ffb02e', '#7c869c'], 20, 140);
    addFloater(hero.x, hero.y, 'GATE OPEN!', '#ffd27a');
  }
  if (hero.x === state.exit.x && hero.y === state.exit.y) { clearLevel(); return; }
  if (bufferedDir) { const d = bufferedDir; bufferedDir = null; tryStep(d); }
  else if (autoResolve) { autoPlayStep(); }
  else if (clickPath.length) { followClickPath(); }
  else {
    for (const name of held) {
      const dir = DIRS.find((d) => d.name === name);
      if (dir && tryStep(dir)) break;
    }
  }
  syncHud();
}

function followClickPath() {
  while (clickPath.length && clickPath[0].x === state.hero.x && clickPath[0].y === state.hero.y) clickPath.shift();
  if (!clickPath.length) return;
  const next = clickPath[0];
  const dir = { x: Math.sign(next.x - state.hero.x), y: Math.sign(next.y - state.hero.y) };
  if (Math.abs(next.x - state.hero.x) + Math.abs(next.y - state.hero.y) !== 1) { clickPath = []; return; }
  if (tryStep(dir)) clickPath.shift();
  else clickPath = [];
}

function pathTo(tx, ty) {
  const allowGate = state.hasKey || (state.gate && tx === state.gate.x && ty === state.gate.y && state.hasKey);
  const path = bfsPath(state.grid, state.hero, { x: tx, y: ty }, passableFor(state, allowGate));
  if (!path || path.length < 2) return false;
  clickPath = path.slice(1);
  if (!state.hero.moving) followClickPath();
  return true;
}

function clearLevel() {
  state.cleared = true;
  const seconds = state.time + state.timePenalty;
  const medal = medalFor(state.moves, state.parMoves, seconds, state.parSeconds, state.caught);
  const gained = scoreClear(state.parMoves, state.moves, state.parSeconds, seconds, state.gemsTaken, state.caught);
  totalScore += gained;
  if (medal.includes('Star')) sfx.star(); else sfx.clear();
  spawnParticles(state.exit.x, state.exit.y, ['#10e88a', '#ffd27a', '#35e0ff', '#ff6a3d'], 70, 230);
  el('banner-kicker').textContent = state.levelIndex === LEVEL_RECIPES.length - 1 ? 'THE DARK ATLAS IS CHARTED' : 'LEVEL CLEAR';
  el('banner-title').textContent = medal;
  el('banner-rows').innerHTML =
    '⏱ ' + formatClock(seconds) + ' / par ' + formatClock(state.parSeconds) +
    ' &nbsp;·&nbsp; 👣 ' + state.moves + ' / par ' + state.parMoves + '<br>' +
    '🗺️ Charted ' + state.chartedPct + '% &nbsp;·&nbsp; 💎 ' + state.gemsTaken +
    ' &nbsp;·&nbsp; 👁️ Caught ' + state.caught + '<br>' +
    '💣 Breaches ' + state.breachesUsed + ' &nbsp;·&nbsp; ↩ Backtracks ' + state.backtracks +
    '<br><b>+' + gained.toLocaleString() + ' pts</b> &nbsp;·&nbsp; Total ' + totalScore.toLocaleString();
  el('banner-button').textContent = state.levelIndex === LEVEL_RECIPES.length - 1 ? 'Play again ↺' : 'Next level →';
  el('banner').classList.remove('hidden');
  syncHud();
  if (autoResolve) { const done = autoResolve; autoResolve = null; done({ level: state.levelIndex, moves: state.moves }); }
}

function caughtBySentinel() {
  state.caught++;
  state.hearts--;
  state.flash = 1; state.shake = 0.8; state.grace = 2.2;
  sfx.caught();
  spawnParticles(state.hero.x, state.hero.y, ['#ff2233', '#ff8a7a'], 26, 180);
  if (state.hearts <= 0) {
    showToast('💀 Out of hearts — level restarts', 2200);
    const index = state.levelIndex;
    totalScore = Math.max(0, totalScore - 300);
    setTimeout(() => loadLevel(index, true), 650);
    state.cleared = true;
    return;
  }
  showToast('👁️ Spotted! Back to START · ' + state.hearts + ' hearts left', 2000);
  state.hero.x = state.start.x; state.hero.y = state.start.y;
  state.hero.px = state.start.x; state.hero.py = state.start.y;
  state.hero.moving = false;
  state.timePenalty += 5;
  clickPath = [];
  if (autoResolve) setTimeout(autoPlayStep, 350);
  syncHud();
}

function doBreach() {
  const result = breachWall(state);
  if (!result.ok) { showToast('💣 ' + result.why, 1400); sfx.bump(); return; }
  sfx.breach(); state.shake = 0.65;
  spawnParticles(result.x, result.y, ['#ffb02e', '#ff6a3d', '#7c869c', '#efe2c6'], 42, 220);
  addFloater(result.x, result.y, 'BREACHED!', '#ffb02e');
  showToast('💣 Wall breached — shortcut open!', 1500);
  syncHud();
}

function doFlare() {
  const result = fireFlare(state);
  if (!result.ok) { showToast('✦ ' + result.why, 1400); return; }
  sfx.flare();
  spawnParticles(state.hero.x, state.hero.y, ['#ffe9b8', '#ffd27a', '#fff'], 30, 190);
  addFloater(state.hero.x, state.hero.y, 'FLARE! sentinels frozen', '#ffe9b8');
  updateCharted(state);
  syncHud();
}

function syncHud() {
  el('stat-level').textContent = (state.levelIndex + 1) + ' / 8';
  el('stat-moves').textContent = state.moves + ' / ' + state.parMoves;
  el('stat-hearts').textContent = '♥'.repeat(Math.max(0, state.hearts)) + '♡'.repeat(Math.max(0, 3 - state.hearts));
  el('stat-score').textContent = totalScore.toLocaleString();
  el('charges-breach').textContent = '×' + state.breaches;
  el('charges-flare').textContent = '×' + state.flares;
  el('charted-label').textContent = 'CHARTED ' + state.chartedPct + '%';
  el('charted-fill').style.width = state.chartedPct + '%';
  const objective = el('objective');
  if (state.cleared) objective.innerHTML = '🏆 Level clear — take the next torch';
  else if (state.keyItem && !state.hasKey) objective.innerHTML = '🗝️ Fetch the amber <b>KEY</b>, dodge red cones, reach <b>EXIT</b>';
  else if (state.gate && !state.gate.open) objective.innerHTML = '🗝️ Key in hand — open the amber <b>GATE</b> to <b>EXIT</b>';
  else objective.innerHTML = '🔥 Chart the dark: reach the emerald <b>EXIT</b>';
}

const KEY_DIRS = {
  ArrowRight: 'right', KeyD: 'right', ArrowLeft: 'left', KeyA: 'left',
  ArrowDown: 'down', KeyS: 'down', ArrowUp: 'up', KeyW: 'up',
};
window.addEventListener('keydown', (event) => {
  if (KEY_DIRS[event.code]) {
    event.preventDefault();
    const name = KEY_DIRS[event.code];
    held.add(name);
    clickPath = [];
    tryStep(DIRS.find((d) => d.name === name));
  } else if (event.code === 'Space') { event.preventDefault(); doBreach(); }
  else if (event.code === 'KeyF') doFlare();
  else if (event.code === 'KeyR') loadLevel(state.levelIndex, true);
  else if (event.code === 'KeyN') loadLevel(Math.min(7, state.levelIndex + 1), true);
  else if (event.code === 'KeyM') { setMuted(!isMuted()); showToast(isMuted() ? '🔇 Muted' : '🔊 Sound on', 1100); }
  else if (event.code === 'Enter' && state.cleared) nextLevel();
});
window.addEventListener('keyup', (event) => {
  if (KEY_DIRS[event.code]) held.delete(KEY_DIRS[event.code]);
});
canvas.addEventListener('pointerdown', (event) => {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (VIEW.w / rect.width);
  const py = (event.clientY - rect.top) * (VIEW.h / rect.height);
  const t = VIEW.mazePx / state.size;
  const tx = Math.floor((px - VIEW.ox) / t), ty = Math.floor((py - VIEW.oy) / t);
  if (tx < 0 || ty < 0 || tx >= state.size || ty >= state.size) return;
  if (state.grid[ty][tx] === 1) {
    state.hero.facing = { x: Math.sign(tx - state.hero.x), y: Math.sign(ty - state.hero.y) };
    if (Math.abs(tx - state.hero.x) + Math.abs(ty - state.hero.y) === 1) doBreach();
    return;
  }
  if (!pathTo(tx, ty)) showToast('No route there yet — key or breach?', 1400);
});
function nextLevel() {
  if (state.levelIndex >= LEVEL_RECIPES.length - 1) loadLevel(0, false);
  else loadLevel(state.levelIndex + 1, true);
}
el('banner-button').addEventListener('click', nextLevel);

// Deterministic staged states so screenshots show real mid-action moments.
function chartAlong(points, fraction) {
  const n = Math.max(2, Math.floor(points.length * fraction));
  for (let i = 0; i < n; i++) {
    state.charted.add(keyOf(points[i].x, points[i].y));
    chartAround(state, points[i].x, points[i].y);
    state.trailPoints.push({ ...points[i] });
  }
  const heroTile = points[n - 1];
  const nextTile = points[Math.min(points.length - 1, n)];
  state.hero.x = heroTile.x; state.hero.y = heroTile.y;
  state.hero.px = heroTile.x; state.hero.py = heroTile.y;
  state.hero.facing = { x: Math.sign(nextTile.x - heroTile.x) || 1, y: Math.sign(nextTile.y - heroTile.y) };
  state.moves = n + 7;
  updateCharted(state);
}

function stageShot(n) {
  state.grace = 9999;
  if (n === 1) {
    loadLevel(5, false);
    const toKey = bfsPath(state.grid, state.start, state.keyItem) || [];
    const toExit = bfsPath(state.grid, state.keyItem, state.exit, passableFor(state, true)) || [];
    chartAlong([...toKey, ...toExit.slice(1)], 0.58);
    state.hasKey = true; if (state.keyItem) state.keyItem.taken = true;
    state.gems.slice(0, 3).forEach((g) => { g.taken = true; });
    state.gemsTaken = 3; totalScore = 1250; state.time = 38.4; state.backtracks = 2;
    // Stage the dilemma centre-frame: hero facing the gate, sentinels closing in.
    let best = null, bestScore = 1e9;
    for (let y = 1; y < state.size - 1; y++) {
      for (let x = 1; x < state.size - 1; x++) {
        if (state.grid[y][x] !== 0) continue;
        const score = Math.abs(x - (state.gate.x - 4)) + Math.abs(y - (state.gate.y + 2));
        if (score < bestScore) { bestScore = score; best = { x, y }; }
      }
    }
    if (best) {
      state.hero.x = best.x; state.hero.y = best.y;
      state.hero.px = best.x; state.hero.py = best.y;
      state.hero.facing = { x: 1, y: 0 };
      state.trailPoints.push({ ...best });
      for (let yy = best.y - 3; yy <= best.y + 3; yy++) {
        for (let xx = best.x - 3; xx <= best.x + 3; xx++) {
          if (yy >= 0 && xx >= 0 && yy < state.size && xx < state.size && state.grid[yy][xx] === 0) {
            state.charted.add(keyOf(xx, yy));
          }
        }
      }
      updateCharted(state);
    }
    state.flares = Math.max(0, state.flares - 1);
    state.flareRing = { x: state.hero.x, y: state.hero.y, t: 0.08 };
    if (state.sentinels[0]) state.sentinels[0].frozen = 3;
    spawnParticles(state.hero.x, state.hero.y, ['#ffd27a', '#35e0ff', '#ff6a3d'], 26, 170);
    addFloater(state.hero.x, state.hero.y, 'FLARE! sentinels frozen', '#ffe9b8');
    state.floaters[state.floaters.length - 1].age = -0.5;
    showToast('👁️ Sentinel cone ahead — flare or detour!', 60000);
  } else if (n === 2) {
    loadLevel(0, false);
    const route = bfsPath(state.grid, state.start, state.exit) || [];
    chartAlong(route, 0.66);
    state.gems.slice(0, 2).forEach((g) => { g.taken = true; });
    state.gemsTaken = 2; totalScore = 640; state.time = 21.7;
    spawnParticles(state.hero.x, state.hero.y, ['#ffd27a', '#ffb02e'], 16, 130);
    showToast('🔥 Your torch inks the chart as you walk', 60000);
  } else if (n === 3) {
    loadLevel(2, false);
    const toKey = bfsPath(state.grid, state.start, state.keyItem) || [];
    const toExit = bfsPath(state.grid, state.keyItem, state.exit, passableFor(state, true)) || [];
    chartAlong([...toKey, ...toExit.slice(1)], 0.46);
    const crackedList = [...state.cracked].map((k) => { const [x, y] = k.split(',').map(Number); return { x, y }; });
    const target = crackedList.find((c) => DIRS.some((d) => state.grid[c.y + d.y] && state.grid[c.y + d.y][c.x + d.x] === 0));
    if (target) {
      const side = DIRS.find((d) => state.grid[target.y + d.y] && state.grid[target.y + d.y][target.x + d.x] === 0);
      state.hero.x = target.x + side.x; state.hero.y = target.y + side.y;
      state.hero.px = state.hero.x; state.hero.py = state.hero.y;
      state.hero.facing = { x: -side.x, y: -side.y };
      state.charted.add(keyOf(state.hero.x, state.hero.y));
      doBreach();
    }
    state.time = 44.2; totalScore = 980; state.gemsTaken = 2;
    showToast('💣 Breach the cracked wall — shortcut!', 60000);
  } else if (n === 4) {
    loadLevel(7, false);
    const toKey = bfsPath(state.grid, state.start, state.keyItem) || [];
    const toExit = bfsPath(state.grid, state.keyItem, state.exit, passableFor(state, true)) || [];
    chartAlong([...toKey, ...toExit.slice(1)], 0.97);
    state.hasKey = true; if (state.keyItem) state.keyItem.taken = true;
    if (state.gate) state.gate.open = true;
    state.hero.x = state.exit.x; state.hero.y = state.exit.y;
    state.hero.px = state.exit.x; state.hero.py = state.exit.y;
    state.gems.slice(0, 7).forEach((g) => { g.taken = true; });
    state.gemsTaken = 7; state.time = Math.max(18, state.parSeconds - 5); state.moves = state.parMoves - 4;
    totalScore = 4200;
    clearLevel();
  }
  state.grace = 9999;
  syncHud();
}

function autoPlayStep() {
  if (!state || state.cleared || state.hero.moving) return;
  const target = state.keyItem && !state.hasKey ? state.keyItem : state.exit;
  // The verification bot replans every tile and routes around vision cones,
  // waiting a beat when a cone seals the only corridor.
  const path = bfsPath(state.grid, state.hero, target, passableFor(state, state.hasKey, true));
  if (!path || path.length < 2) {
    state.autoWaits = (state.autoWaits || 0) + 1;
    if (state.autoWaits >= 6 && state.flares > 0) {
      state.autoWaits = 0;
      doFlare();
      setTimeout(autoPlayStep, 120);
      return;
    }
    if (state.autoWaits >= 14) {
      // No flare left: dash the cone and take the risk, like a player would.
      state.autoWaits = 0;
      if (pathTo(target.x, target.y)) return;
    }
    setTimeout(autoPlayStep, 550);
    return;
  }
  state.autoWaits = 0;
  clickPath = path.slice(1);
  followClickPath();
}
function autoPlay() {
  return new Promise((resolve) => { autoResolve = resolve; autoPlayStep(); });
}

function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  const time = ts / 1000;
  if (state.started && !state.cleared) state.time += dt;
  if (state.grace > 0 && state.grace < 9000) state.grace -= dt;
  state.shake = Math.max(0, state.shake - dt * 2.4);
  state.flash = Math.max(0, state.flash - dt * 2.8);
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) el('toast').classList.add('hidden');
  }
  const hero = state.hero;
  if (hero.moving) {
    hero.moveT += dt * 5.4;
    const k = Math.min(1, hero.moveT);
    const ease = k * k * (3 - 2 * k);
    hero.px = hero.fromX + (hero.tx - hero.fromX) * ease;
    hero.py = hero.fromY + (hero.ty - hero.fromY) * ease;
    if (k >= 1) arriveAtTile();
  }
  for (const s of state.sentinels) stepSentinel(s, dt);
  if (!state.cleared && state.grace <= 0 && heroSpotted(state.grid, state.sentinels, hero)) {
    caughtBySentinel();
  }
  if (state.flareRing) {
    state.flareRing.t += dt;
    if (state.flareRing.t > 1.5) state.flareRing = null;
  }
  for (const p of state.particles) {
    p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt;
  }
  state.particles = state.particles.filter((p) => p.age < p.life);
  for (const f of state.floaters) f.age += dt;
  state.floaters = state.floaters.filter((f) => f.age < f.life);
  el('stat-time').textContent = formatClock(state.time + state.timePenalty);
  drawBoard(ctx, state, time);
  requestAnimationFrame(frame);
}

loadLevel(0, false);
if (shotMode) stageShot(Number(shotMode));
window.__torchchart = {
  getState: () => state,
  loadLevel: (i) => loadLevel(i, true),
  autoPlay,
  pathTo,
  debugRoute: () => ({
    hero: { x: state.hero.x, y: state.hero.y },
    key: state.keyItem, gate: state.gate, exit: state.exit,
    clickPath: clickPath.length, moving: state.hero.moving,
  }),
  version: 'torchchart-v3',
};
requestAnimationFrame(frame);
