# EMBER ATLAS III — War of the Cartographers

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/banken07/ember-atlas-war/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/banken07/ember-atlas-war/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

Entry for [Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200) on make.fun.

A fog-of-war maze **race against two rival AI cartographers** — Sable and Vex chart the
same maze in real time, steal embers, drop ink traps at your feet, and can beat you to
the Dawn Gate. You step cell by cell (no auto-pathfinding), ink the atlas chart as your
lantern reveals the ash, swear to a faction, craft consumables, and out-chart them both.

## Content (all real, all playable)

- **12 named districts**, 15×10 up to **33×22**, × **3 difficulties** (Calm / Standard / Tempest)
- **3 maze algorithms** you pick per run: Backtracker, Prim's, Wilson's — genuinely different mazes
- **2 rival AI racers** (Sable + Vex) with 3-way race panel, trails on board + chart, sabotage traps, ember theft
- **3 factions** (Ash / Ink / Dawn) with real perks + reputation earned from quests
- **Crafting + inventory hotbar 1–4**: Flare (fog reveal), Ward Shield, Key Shard, Oil Bomb
- **48 quests** (4 per district), **30 feats**, **10 upgrades**, **180 embers**, **36 par stars**
- 4 warden types (patrol / chaser / sentry / stalker) + **boss Gatekeeper** in District XII (3 HP, Space to strike)
- Weather events (ash storm, ember rain, warden frenzy), ghost replay of your best run,
  level editor with solver validation + shareable seed strings, daily seasonal seed,
  endless mode, and **NG+** after the campaign (faster wardens, thicker fog, 1.5× score)
- Fog-of-war lantern radius + parchment memory, atlas chart minimap that inks in as you walk,
  EXIT beacon through the fog, sealed gates that cannot be bypassed, hint thread, checkpoints,
  portals, lava traps, oil flasks, hearts, clear game-over and cleared screens
- Keyboard (WASD/arrows, 1–4 items, H/F/U/E/Space/P/R/N) + mouse (click a neighbouring cell),
  fully offline, progress in localStorage, synth audio

## Scoring

Keys +150 · Gates +200 · Embers +100 (Ash faction +25) · Checkpoints +50 ·
Oil left +0.8/pt · Clear +500 · Par bonus · Race bonus +400 (beat both rivals) / +200 (beat one) ·
Quests +25 per bank reward — all scaled by difficulty, faction, crown upgrade and NG+.

Par per district = solver-optimal moves × 1.3 (par time = par moves × 0.8s).
Stars: clear, inside par moves, untouched or inside par time.

## Fairness audit

Gates are sealed **on the unique solution path** of a perfect maze and every key sits in
the region reachable before its gate, so the exit is unreachable with zero keys.
Verified by state-space BFS (position + keys + gates) over the shipped maze module,
200 seeds × 12 tiers × 3 algorithms: **exit without keys 0/7,200 (0.00%),
solvable with keys 7,200/7,200 (100%)**. See `sim-audit-v7.log` in the build folder.

## Run

Open `game/index.html` in a browser (static, offline), or serve the folder.
`node main.ts` writes the grader dossier to `$MAKEFUN_OUTPUT_DIR/dossier.bin`.

## Screenshots

![Rival race](screenshots/1-rival-race.jpg)
![Outfitter, crafting and feats](screenshots/2-outfitter-crafting.jpg)
![Gatekeeper in an ash storm](screenshots/3-gatekeeper-storm.jpg)
![Dawn Gate cleared](screenshots/4-dawn-gate.jpg)
