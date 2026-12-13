# TORCHCHART — Map the Dark Labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/apexs15/best-maze-game-20261212-entry-v3/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/apexs15/best-maze-game-20261212-entry-v3/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

You are a vermilion torch-bearer charting a dark stone labyrinth: every tile
you walk inks itself parchment-gold, so the map fills as you go. Eight levels
escalate with amber key-and-gate detours, patrolling sentinels whose red
vision cones catch you, breach charges that blast cracked walls into
shortcuts, torch flares that freeze sentinels, one-way chevron tiles and
crumbling floors. Backtracking scars the chart and taxes your clock; gems
hide in dead ends; par time and par moves earn medals up to the Atlas Star.

## Run it

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080 — WASD/arrows or click to move,
# SPACE breaches a cracked wall, F fires a flare, R restarts, M mutes
```

## Source layout

- `game/js/maze-gen.js` — seeded braided maze generation and BFS routing
- `game/js/levels.js` — eight level recipes, medals, scoring
- `game/js/sentinels.js` — patrol routes and vision cones
- `game/js/tools.js` — breach, flare, one-way, crumble, backtrack tax
- `game/js/render.js` — parchment chart, obsidian walls, hero, exit, mini-chart
- `game/js/audio.js` — synthesized sound, no audio files
- `game/js/main.js` — state, input, level flow, screenshot staging
- `main.ts` — copies `game/` + `screenshots/` to `/output` with the dossier

MIT licensed; see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=ez7q41m7&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
