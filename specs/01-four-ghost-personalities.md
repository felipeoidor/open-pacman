# SPEC 01 — Cuatro fantasmas con personalidades clásicas

> **Estado:** Approved
> **Depende de:** Ninguna
> **Fecha:** 2026-12-23
> **Objetivo:** Incorporar un cuarto fantasma al juego y dotar a los cuatro de comportamientos clásicos distintos, con Blinky persiguiendo agresivamente a Pac-Man por la ruta más corta del laberinto.

## Alcance

**In:**

- Cuatro entradas en `GHOST_STARTS` (`src/js/maze.js`) con `kind` y `dir` iniciales en posiciones clásicas.
- Motor común de BFS en `src/js/game.js` que devuelve la primera dirección de la ruta más corta hacia una celda objetivo.
- Cuatro cálculos de objetivo en `decideGhost`, uno por `kind`: `blinky`, `pinky`, `inky`, `clyde`.
- Mapa fijo de color por `kind` en `src/js/render.js`.
- Reinicio de los cuatro fantasmas en `resetPositions`.

**Out of scope (para futuras specs):**

- Power pellets, modo asustado y comer fantasmas.
- Salida escalonada o temporizada desde la pen.
- Velocidades distintas por fantasma y cambios de vidas, puntaje o colisiones.
- Cambios en el HUD, la interfaz o la geometría de `MAZE_STR`.

## Modelo de datos

```js
// src/js/maze.js
const GHOST_STARTS = [
  { x: 13, y: 11, kind: 'blinky', dir: 'left' }, // afuera de la pen
  { x: 13, y: 14, kind: 'pinky',  dir: 'up' },   // dentro de la pen
  { x: 12, y: 14, kind: 'inky',   dir: 'up' },
  { x: 15, y: 14, kind: 'clyde',  dir: 'up' },
];
```

`game.ghosts` mantiene la forma actual: `{ x, y, dir, speed, kind }`, con `GHOST_SPEED = 0.1` para los cuatro. `createGame()` y `resetPositions()` toman `dir` desde `GHOST_STARTS` en lugar de fijarlo a `'up'`.

Constantes nuevas en `src/js/game.js`:

```js
const PINKY_LOOKAHEAD = 4;      // celdas adelante de Pac-Man
const INKY_LOOKAHEAD = 2;       // celdas adelante para el vector de Inky
const CLYDE_CHASE_DISTANCE = 8; // celdas, distancia euclidiana
const CLYDE_SCATTER_CELL = { x: 1, y: 29 }; // esquina inferior izquierda transitable
```

Mapa en `src/js/render.js`:

```js
const GHOST_COLORS = {
  blinky: '#ff0000', // rojo
  pinky: '#ffb8ff',  // rosa
  inky: '#00ffff',   // cian
  clyde: '#ffb852',  // naranja
};
```

Contrato del pathfinding:

```js
// Primera direccion de la ruta mas corta desde (x,y) hacia la celda
// transitable alcanzable mas cercana a target. null si no hay ruta.
function shortestPathDir( grid, from, target, forbiddenDir )
```

Reglas de `shortestPathDir`: usa `canMove(..., 'ghost')` (muros bloquean, puerta no, túnel envuelve en `TUNNEL_ROW`); excluye `OPPOSITE[g.dir]` salvo que no exista otra dirección válida, igual que la regla actual de callejón; resuelve objetivos fuera del tablero o dentro de un muro buscando la celda transitable más cercana; desempata con el orden fijo de `DIRS` para ser determinista.

## Plan de implementación

1. Reemplazar `GHOST_STARTS` en `src/js/maze.js` por las cuatro entradas clásicas con `kind` y `dir`. Verificación manual: cargar `src/index.html` sin errores y comprobar `createGame().ghosts.length === 4`.
2. Actualizar `createGame()` y `resetPositions()` en `src/js/game.js` para leer `g.dir` desde `GHOST_STARTS` en vez de usar `'up'` fijo.
3. Agregar `shortestPathDir()` en `src/js/game.js` y conectarlo en `decideGhost` para `kind === 'blinky'`, manteniendo `random` para los demás mientras tanto. Verificación manual: Blinky persigue a Pac-Man sin quedarse atascado en callejones.
4. Agregar los objetivos de `pinky` (4 celdas adelante), `inky` (`2 * objetivoDosAdelante - celdaBlinky`) y `clyde` (persecución si distancia euclidiana > 8, si no esquina `(1,29)`), y despachar los cuatro `kind` en `decideGhost`. Eliminar `hunter` y `random`. Verificación manual: los cuatro fantasmas eligen distinta dirección en una misma intersección.
5. Cambiar `GHOST_COLORS` a mapa por `kind` y `draw()` en `src/js/render.js` para usar `GHOST_COLORS[g.kind]`. Verificación manual: rojo = Blinky, rosa = Pinky, cian = Inky, naranja = Clyde, sin intercambio al reiniciar.

## Criterios de aceptación

- [ ] `createGame().ghosts` contiene exactamente cuatro elementos con `kind` `blinky`, `pinky`, `inky` y `clyde`.
- [ ] Al iniciar y tras perder una vida, posiciones y `dir` coinciden con `GHOST_STARTS`.
- [ ] Blinky toma en cada intersección la primera dirección de la ruta BFS más corta hacia la celda de Pac-Man, sin invertir salvo callejón sin salida.
- [ ] Pinky apunta a 4 celdas adelante de Pac-Man en la dirección actual de Pac-Man.
- [ ] Inky apunta a `2 * objetivoDosAdelante - celdaBlinky`.
- [ ] Clyde persigue a Pac-Man con distancia euclidiana > 8 y apunta a `(1, 29)` con distancia ≤ 8.
- [ ] Si un objetivo cae en pared o fuera del tablero, el fantasma se dirige a la celda transitable alcanzable más cercana sin errores en consola.
- [ ] Los colores son fijos por `kind`: rojo Blinky, rosa Pinky, cian Inky, naranja Clyde.
- [ ] `src/index.html` carga sin errores y el juego termina correctamente en `GANASTE` o `PERDISTE`.

## Decisiones tomadas y descartadas

- **Sí:** un único motor BFS con objetivo parametrizable. Las cuatro personalidades se diferencian solo en cómo calculan el objetivo; evita duplicar pathfinding y conserva una sola regla de muros, túnel y reversa.
- **Sí:** posiciones y colores clásicos por `kind`. `GHOST_COLORS` ya tenía los cuatro colores canónicos, pero en orden distinto al de `GHOST_STARTS` clásico, por eso se pasa de array indexado a mapa por `kind`.
- **Sí:** umbral de Clyde de 8 celdas euclidianas y esquina `(1, 29)`. `(0, 29)` es muro en este laberinto, así que `(1, 29)` es la esquina inferior izquierda transitable más cercana.
- **No:** power pellets, modo asustado, salida escalonada, velocidades distintas ni cambios de HUD. Mantienen el cambio acotado a cantidad de fantasmas e IA.
- **No:** conservar los nombres `hunter` y `random`. Se reemplazan por los nombres clásicos para que `kind` y los colores sean autorexplicativos.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Objetivos de Pinky o Inky caen en muro o fuera del tablero | BFS hacia la celda transitable alcanzable más cercana tras acotar el objetivo al rango del grid. |
| La ruta BFS puede exigir invertir la dirección | Se permite la reversa solo si no hay ninguna otra dirección válida, igual que la regla actual. |
| Blinky empieza afuera y puede volver a entrar por la puerta de la pen | Los fantasmas ya ignoran la puerta (`isWall` solo los bloquea con `1`); no se añaden reglas nuevas. |

## Lo que **no** está en esta spec

- Power pellets, modo asustado ni comer fantasmas.
- Salida escalonada o temporizada de la pen.
- Cambios de velocidad, vidas, puntaje, HUD ni geometría del laberinto.
- Persistencia, niveles adicionales o suite de tests automatizados.
