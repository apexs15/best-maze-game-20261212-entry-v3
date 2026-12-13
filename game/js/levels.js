// The eight Torchchart levels: each adds one visible system, never just size.
export const LEVEL_RECIPES = [
  { name: 'First Torch', size: 13, seed: 1201, braid: 0.16, sentinels: 0, keyGate: false,
    cracked: 0, oneWay: 0, crumble: 0, gems: 3, breaches: 0, flares: 1, parFactor: 1.35,
    lesson: 'Chart the dark — your torch inks the map as you walk.' },
  { name: 'Amber Gate', size: 15, seed: 2407, braid: 0.18, sentinels: 1, keyGate: true,
    cracked: 0, oneWay: 0, crumble: 0, gems: 4, breaches: 0, flares: 1, parFactor: 1.3,
    lesson: 'Fetch the amber KEY. Mind the sentinel vision cone.' },
  { name: 'Cracked Shortcut', size: 17, seed: 3613, braid: 0.2, sentinels: 1, keyGate: true,
    cracked: 5, oneWay: 0, crumble: 0, gems: 5, breaches: 2, flares: 1, parFactor: 1.28,
    lesson: 'SPACE breaches a cracked wall — spend it or walk the long way.' },
  { name: 'Twin Watch', size: 19, seed: 4829, braid: 0.22, sentinels: 2, keyGate: true,
    cracked: 6, oneWay: 0, crumble: 0, gems: 6, breaches: 2, flares: 2, parFactor: 1.26,
    lesson: 'Two sentinels cross the halls. Flare (F) freezes them solid.' },
  { name: 'One-Way Falls', size: 21, seed: 6041, braid: 0.24, sentinels: 2, keyGate: true,
    cracked: 7, oneWay: 6, crumble: 0, gems: 7, breaches: 2, flares: 2, parFactor: 1.24,
    lesson: 'Chevron tiles only flow one way — a wrong turn costs the loop.' },
  { name: 'Crumbling Chart', size: 21, seed: 7253, braid: 0.26, sentinels: 3, keyGate: true,
    cracked: 8, oneWay: 6, crumble: 10, gems: 8, breaches: 3, flares: 2, parFactor: 1.22,
    lesson: 'Cracked floors crumble behind you. Keep moving, chart clean.' },
  { name: 'Sentinel Court', size: 23, seed: 8467, braid: 0.28, sentinels: 3, keyGate: true,
    cracked: 9, oneWay: 8, crumble: 12, gems: 9, breaches: 3, flares: 3, parFactor: 1.2,
    lesson: 'The court is watched. Breach, flare, or time the cones.' },
  { name: 'The Dark Atlas', size: 25, seed: 9679, braid: 0.3, sentinels: 4, keyGate: true,
    cracked: 10, oneWay: 10, crumble: 14, gems: 10, breaches: 3, flares: 3, parFactor: 1.18,
    lesson: 'Every system at once. Chart it all and take the Atlas Star.' },
];

export function medalFor(moves, parMoves, seconds, parSeconds, caught) {
  if (caught === 0 && moves <= parMoves && seconds <= parSeconds) return '★ Atlas Star';
  if (moves <= parMoves * 1.15 && seconds <= parSeconds * 1.25) return '🥇 Gold Medal';
  if (moves <= parMoves * 1.45) return '🥈 Silver Medal';
  return '🥉 Bronze Medal';
}

export function scoreClear(parMoves, moves, parSeconds, seconds, gems, caught) {
  const moveBonus = Math.max(0, (parMoves - moves) * 12);
  const timeBonus = Math.max(0, Math.round((parSeconds - seconds) * 10));
  return 500 + moveBonus + timeBonus + gems * 150 - caught * 120;
}

export function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return String(m).padStart(2, '0') + ':' + s.toFixed(1).padStart(4, '0');
}
