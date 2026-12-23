# AGENTS.md

## Project snapshot
- Small static Pac-Man MVP (vanilla JS + HTML + CSS). No package manager, build, lint, test, or CI config in this repo.
- Run locally by opening `src/index.html` in a browser (or serving the repo with any static file server). There is no compile/bundle step.

## Code layout / runtime wiring
- Entry point is `src/index.html`; it loads scripts in this order: `js/maze.js` -> `js/game.js` -> `js/render.js` -> `js/main.js`. Preserve this order.
- Scripts are plain browser globals (not ES modules). Cross-file API is via globals (`window.createGame/update/draw/DIRS` and shared constants like `MAZE`, `TUNNEL_ROW`, `PACMAN_START`, `GHOST_STARTS`). Do not convert one file to modules/imports without updating the whole wiring.
- Responsibilities: `maze.js` = level data/constants; `game.js` = state + rules/movement/collision; `render.js` = canvas drawing/HUD; `main.js` = input, overlay/start-restart, game loop (`requestAnimationFrame`).

## Game/model conventions (read before changing mechanics)
- `MAZE` in `src/js/maze.js` is the pristine map; `createGame()` copies it to `game.grid`. Runtime dot consumption mutates `game.grid`, never `MAZE`.
- Maze encoding (see `parseTile` / `MAZE_STR` in `maze.js`): `#` wall(1), `.` dot(2), `-` ghost-pen door(3), space empty(0). Coordinates are grid cells `(x,y)` with origin top-left; tile size is `TILE = 20` in `render.js`.
- Movement/collision logic assumes grid alignment (`aligned()`), tunnel wrapping on `TUNNEL_ROW`, and actor-specific wall rules (`pacman` blocked by walls+door, ghosts blocked by walls only). Keep these rules consistent across `game.js`/`render.js` when editing.

## Repo workflow notes
- `README.md` is minimal and Spanish; treat source files as the authoritative behavior reference.
- `.agents/skills/` and `skills-lock.json` are installed skill artifacts (e.g. `spec` / `spec-impl`) for spec-driven development; not game runtime code.
