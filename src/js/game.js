// game.js
// Estado y reglas. Depende de globals de maze.js: MAZE, TUNNEL_ROW,
// PACMAN_START, GHOST_STARTS.

const DIRS = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};
const OPPOSITE = { left: 'right', right: 'left', up: 'down', down: 'up' };

const PACMAN_SPEED = 0.125; // 1/8 celda/frame -> alinea cada 8 frames
const GHOST_SPEED = 0.1;    // 1/10 celda/frame

const PINKY_LOOKAHEAD = 4;      // celdas adelante de Pac-Man
const INKY_LOOKAHEAD = 2;       // celdas adelante para el vector de Inky
const CLYDE_CHASE_DISTANCE = 8; // celdas, distancia euclidiana
const CLYDE_SCATTER_CELL = { x: 1, y: 29 }; // esquina inferior izquierda transitable

// Crea una partida nueva. Copia MAZE (pristino) a game.grid para poder comer
// dots sin destruir el original, y reiniciar.
function createGame() {
  const grid = MAZE.map( ( row ) => row.slice() );
  // La celda de inicio de Pacman arranca sin dot.
  grid[ PACMAN_START.y ][ PACMAN_START.x ] = 0;

  let dots = 0;
  for ( const row of grid ) for ( const v of row ) if ( v === 2 ) dots++;

  return {
    state: 'start',
    score: 0,
    lives: 3,
    dotsRemaining: dots,
    grid,
    pacman: {
      x: PACMAN_START.x,
      y: PACMAN_START.y,
      dir: 'left',
      nextDir: null,
      speed: PACMAN_SPEED,
    },
    ghosts: GHOST_STARTS.map( ( g ) => ( {
      x: g.x,
      y: g.y,
      dir: g.dir,
      speed: GHOST_SPEED,
      kind: g.kind,
    } ) ),
  };
}

function aligned( v ) {
  return Math.abs( v - Math.round( v ) ) < 1e-3;
}

// Una celda es muro para el actor dado?
//   pacman: bloqueado por pared (1) y puerta (3)
//   ghost:  bloqueado solo por pared (1)
function isWall( grid, x, y, actor ) {
  if ( y < 0 || y >= grid.length ) return true;
  if ( x < 0 || x >= grid[ 0 ].length ) return true;
  const v = grid[ y ][ x ];
  if ( v === 1 ) return true;
  if ( v === 3 && actor === 'pacman' ) return true;
  return false;
}

// Puede el actor avanzar desde (x,y) en la direccion dir?
function canMove( grid, x, y, dir, actor ) {
  const d = DIRS[ dir ];
  if ( !d ) return false;
  const tx = x + d.x;
  const ty = y + d.y;
  // Tunel: salir por un borde en la fila del tunel siempre es valido.
  if ( ty === TUNNEL_ROW && ( tx < 0 || tx >= grid[ 0 ].length ) ) return true;
  return !isWall( grid, tx, ty, actor );
}

function wrapTunnel( a, width ) {
  if ( Math.round( a.y ) === TUNNEL_ROW ) {
    if ( a.x < 0 ) a.x += width;
    else if ( a.x >= width ) a.x -= width;
  }
}

function movePacman( game ) {
  const p = game.pacman;
  const grid = game.grid;
  const width = grid[ 0 ].length;

  if ( aligned( p.x ) && aligned( p.y ) ) {
    p.x = Math.round( p.x );
    p.y = Math.round( p.y );

    // Aplicar giro pendiente si es posible.
    if ( p.nextDir && canMove( grid, p.x, p.y, p.nextDir, 'pacman' ) ) {
      p.dir = p.nextDir;
      p.nextDir = null;
    }
    // Comer dot.
    if ( grid[ p.y ][ p.x ] === 2 ) {
      grid[ p.y ][ p.x ] = 0;
      game.score += 10;
      game.dotsRemaining--;
    }
    // Si no puede seguir, se detiene en la celda.
    if ( !canMove( grid, p.x, p.y, p.dir, 'pacman' ) ) return;
  }

  const d = DIRS[ p.dir ];
  p.x += d.x * p.speed;
  p.y += d.y * p.speed;
  wrapTunnel( p, width );
}

function inBounds( grid, x, y ) {
  return y >= 0 && y < grid.length && x >= 0 && x < grid[ 0 ].length;
}

function isWalkable( grid, x, y, actor ) {
  if ( y < 0 || y >= grid.length ) return false;
  // Tunnel exits are walkable on tunnel row.
  if ( y === TUNNEL_ROW && ( x < 0 || x >= grid[ 0 ].length ) ) return true;
  if ( x < 0 || x >= grid[ 0 ].length ) return false;
  return !isWall( grid, x, y, actor );
}

function wrapX( x, width ) {
  if ( x < 0 ) return x + width;
  if ( x >= width ) return x - width;
  return x;
}

function clamp( v, min, max ) {
  return Math.max( min, Math.min( max, v ) );
}

// Find the walkable, reachable cell closest to target (Manhattan distance),
// used when the target itself is a wall or out of bounds.
function resolveTarget( grid, target ) {
  const width = grid[ 0 ].length;
  const height = grid.length;
  const tx = clamp( Math.round( target.x ), 0, width - 1 );
  const ty = clamp( Math.round( target.y ), 0, height - 1 );
  if ( isWalkable( grid, tx, ty, 'ghost' ) ) return { x: tx, y: ty };

  let best = null;
  let bestDist = Infinity;
  for ( let y = 0; y < height; y++ ) {
    for ( let x = 0; x < width; x++ ) {
      if ( !isWalkable( grid, x, y, 'ghost' ) ) continue;
      const dist = Math.abs( x - tx ) + Math.abs( y - ty );
      if ( dist < bestDist ) {
        bestDist = dist;
        best = { x, y };
      }
    }
  }
  return best || { x: tx, y: ty };
}

// Primera direccion de la ruta mas corta desde (x,y) hacia la celda
// transitable alcanzable mas cercana a target. null si no hay ruta.
function shortestPathDir( grid, from, target, forbiddenDir ) {
  const width = grid[ 0 ].length;
  const startX = Math.round( from.x );
  const startY = Math.round( from.y );
  const goal = resolveTarget( grid, target );

  const options = Object.keys( DIRS ).filter(
    ( dir ) => dir !== forbiddenDir && canMove( grid, startX, startY, dir, 'ghost' )
  );
  const choices = options.length ? options : ( forbiddenDir && canMove( grid, startX, startY, forbiddenDir, 'ghost' ) ? [ forbiddenDir ] : [] );
  if ( !choices.length ) return null;
  if ( choices.length === 1 ) return choices[ 0 ];

  // BFS over cells to get shortest distance from each candidate's next cell to goal.
  const key = ( x, y ) => y + ':' + x;
  const dist = new Map();
  const queue = [ { x: goal.x, y: goal.y } ];
  dist.set( key( goal.x, goal.y ), 0 );

  for ( let i = 0; i < queue.length; i++ ) {
    const cur = queue[ i ];
    const curDist = dist.get( key( cur.x, cur.y ) );
    for ( const dir of Object.keys( DIRS ) ) {
      const d = DIRS[ dir ];
      let nx = cur.x + d.x;
      const ny = cur.y + d.y;
      if ( ny === TUNNEL_ROW && ( nx < 0 || nx >= width ) ) {
        nx = wrapX( nx, width );
      } else if ( !inBounds( grid, nx, ny ) ) {
        continue;
      }
      if ( !isWalkable( grid, nx, ny, 'ghost' ) ) continue;
      const k = key( nx, ny );
      if ( dist.has( k ) ) continue;
      dist.set( k, curDist + 1 );
      queue.push( { x: nx, y: ny } );
    }
  }

  let best = choices[ 0 ];
  let bestDist = Infinity;
  for ( const dir of choices ) {
    const d = DIRS[ dir ];
    let nx = startX + d.x;
    const ny = startY + d.y;
    if ( ny === TUNNEL_ROW && ( nx < 0 || nx >= width ) ) nx = wrapX( nx, width );
    const k = key( nx, ny );
    // If goal is unreachable, prefer direction that minimizes Manhattan distance.
    const cellDist = dist.has( k ) ? dist.get( k ) : ( Math.abs( nx - goal.x ) + Math.abs( ny - goal.y ) + 10000 );
    if ( cellDist < bestDist ) {
      bestDist = cellDist;
      best = dir;
    }
  }
  return best;
}

function getGhostTarget( game, g ) {
  const p = game.pacman;
  const px = Math.round( p.x );
  const py = Math.round( p.y );
  const pDir = DIRS[ p.dir ] || DIRS.left;

  if ( g.kind === 'blinky' ) {
    return { x: px, y: py };
  }

  if ( g.kind === 'pinky' ) {
    return { x: px + pDir.x * PINKY_LOOKAHEAD, y: py + pDir.y * PINKY_LOOKAHEAD };
  }

  if ( g.kind === 'inky' ) {
    const aheadX = px + pDir.x * INKY_LOOKAHEAD;
    const aheadY = py + pDir.y * INKY_LOOKAHEAD;
    const blinky = game.ghosts.find( ( ghost ) => ghost.kind === 'blinky' ) || g;
    const bx = Math.round( blinky.x );
    const by = Math.round( blinky.y );
    return { x: aheadX * 2 - bx, y: aheadY * 2 - by };
  }

  if ( g.kind === 'clyde' ) {
    const dx = g.x - px;
    const dy = g.y - py;
    const dist = Math.sqrt( dx * dx + dy * dy );
    if ( dist > CLYDE_CHASE_DISTANCE ) return { x: px, y: py };
    return { x: CLYDE_SCATTER_CELL.x, y: CLYDE_SCATTER_CELL.y };
  }

  return { x: px, y: py };
}

function decideGhost( game, g ) {
  const grid = game.grid;
  const target = getGhostTarget( game, g );
  const nextDir = shortestPathDir( grid, g, target, OPPOSITE[ g.dir ] );
  if ( nextDir ) {
    g.dir = nextDir;
    return;
  }
  // Fallback: keep current direction if possible, otherwise any valid direction.
  if ( canMove( grid, Math.round( g.x ), Math.round( g.y ), g.dir, 'ghost' ) ) return;
  const options = Object.keys( DIRS ).filter( ( dir ) => canMove( grid, Math.round( g.x ), Math.round( g.y ), dir, 'ghost' ) );
  if ( options.length ) g.dir = options[ 0 ];
}

function moveGhost( game, g ) {
  const grid = game.grid;
  const width = grid[ 0 ].length;

  if ( aligned( g.x ) && aligned( g.y ) ) {
    g.x = Math.round( g.x );
    g.y = Math.round( g.y );
    decideGhost( game, g );
    if ( !canMove( grid, g.x, g.y, g.dir, 'ghost' ) ) return;
  }

  const d = DIRS[ g.dir ];
  g.x += d.x * g.speed;
  g.y += d.y * g.speed;
  wrapTunnel( g, width );
}

function resetPositions( game ) {
  const p = game.pacman;
  p.x = PACMAN_START.x;
  p.y = PACMAN_START.y;
  p.dir = 'left';
  p.nextDir = null;
  game.ghosts.forEach( ( g, i ) => {
    const start = GHOST_STARTS[ i ];
    g.x = start.x;
    g.y = start.y;
    g.dir = start.dir;
  } );
}

function collides( a, b ) {
  return Math.abs( a.x - b.x ) < 0.5 && Math.abs( a.y - b.y ) < 0.5;
}

function update( game ) {
  movePacman( game );
  game.ghosts.forEach( ( g ) => moveGhost( game, g ) );

  for ( const g of game.ghosts ) {
    if ( collides( game.pacman, g ) ) {
      game.lives--;
      if ( game.lives <= 0 ) {
        game.state = 'lost';
        return;
      }
      resetPositions( game );
      break;
    }
  }

  if ( game.dotsRemaining <= 0 ) game.state = 'won';
}

window.createGame = createGame;
window.update = update;
window.DIRS = DIRS;
