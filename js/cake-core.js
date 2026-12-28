// Чистая логика мини-игры «Вкусный лабиринт» (пасхалка №3): лабиринт, движение
// персонажа и теней, сбор угощений, жизни и очки. Без DOM — её можно гонять в node:test.

export const CAKE_COLS = 15;
export const CAKE_ROWS = 15;
export const CAKE_CELL = 28;

// Лабиринт 15×15: # — стена, . — точка, o — большое зёрнышко, c/s/* — вкусняшки,
// P — старт персонажа, G — старт теней.
export const CAKE_MAZE = Object.freeze([
  '###############',
  '#o.....#.....o#',
  '#.##.#.#.#.##.#',
  '#..c.......s..#',
  '#.##.#.#.#.##.#',
  '#....#.G.#....#',
  '##.###.#.###.##',
  '##..G..#..G..##',
  '##.###.#.###.##',
  '#....#.*.#....#',
  '#.##.#.#.#.##.#',
  '#......P......#',
  '#.##.#.#.#.##.#',
  '#o.....#.....o#',
  '###############',
]);

export const CAKE_PLAYER_SPEED = 6.2; // клеток в секунду
export const CAKE_GHOST_SPEED = 3.6;
export const CAKE_FRIGHT_SPEED = 2.5;
export const CAKE_POWER_MS = 7000;
export const CAKE_LIVES = 3;
export const CAKE_DYING_MS = 1400;
export const CAKE_GHOST_RESPAWN_MS = 2200;
export const CAKE_GHOST_RELEASE = Object.freeze([700, 2100, 3600]);

export const CAKE_POINTS = Object.freeze({
  dot: 10,
  pellet: 50,
  cherry: 100,
  strawberry: 150,
  star: 200,
  ghost: 200,
});

export const CAKE_TREATS = Object.freeze({
  c: 'cherry',
  s: 'strawberry',
  '*': 'star',
});

export const CAKE_GHOST_COLORS = Object.freeze(['#ff4d6d', '#ff8ad8', '#4be3ff']);

export const CAKE_DIRECTIONS = Object.freeze({
  up: Object.freeze({ dr: -1, dc: 0 }),
  down: Object.freeze({ dr: 1, dc: 0 }),
  left: Object.freeze({ dr: 0, dc: -1 }),
  right: Object.freeze({ dr: 0, dc: 1 }),
});

// Порядок перебора направлений (по часовой стрелке) — для предсказуемых развилок.
export const CAKE_DIR_ORDER = Object.freeze(['up', 'right', 'down', 'left']);
const OPPOSITE = Object.freeze({ up: 'down', down: 'up', left: 'right', right: 'left' });

const key = (r, c) => `${r},${c}`;

function parseMaze(rows) {
  if (rows.length !== CAKE_ROWS) throw new Error(`Лабиринт должен быть высотой ${CAKE_ROWS}`);
  const walls = Array.from({ length: CAKE_ROWS }, () => Array(CAKE_COLS).fill(false));
  const pellets = new Map();
  const treats = new Map();
  let playerStart = null;
  const ghostStarts = [];
  rows.forEach((row, r) => {
    if (row.length !== CAKE_COLS) throw new Error(`Строка ${r} лабиринта должна быть шириной ${CAKE_COLS}`);
    [...row].forEach((ch, c) => {
      if (ch === '#') {
        walls[r][c] = true;
      } else if (ch === '.') {
        pellets.set(key(r, c), 'dot');
      } else if (ch === 'o') {
        pellets.set(key(r, c), 'pellet');
      } else if (CAKE_TREATS[ch]) {
        treats.set(key(r, c), CAKE_TREATS[ch]);
      } else if (ch === 'P') {
        playerStart = { r, c };
      } else if (ch === 'G') {
        ghostStarts.push({ r, c });
      } else if (ch !== ' ') {
        throw new Error(`Неизвестный символ лабиринта «${ch}» в строке ${r}`);
      }
    });
  });
  if (!playerStart) throw new Error('В лабиринте нет старта персонажа P');
  if (ghostStarts.length !== 3) throw new Error('В лабиринте должно быть три старта теней G');
  return {
    walls,
    pellets,
    treats,
    playerStart,
    ghostStarts,
    requiredTotal: pellets.size,
    treatsTotal: treats.size,
  };
}

const MAZE = parseMaze(CAKE_MAZE);

export const CAKE_MAZE_INFO = Object.freeze({
  requiredTotal: MAZE.requiredTotal,
  treatsTotal: MAZE.treatsTotal,
  playerStart: Object.freeze({ ...MAZE.playerStart }),
  ghostStarts: Object.freeze(MAZE.ghostStarts.map((s) => Object.freeze({ ...s }))),
});

function inBounds(r, c) {
  return r >= 0 && c >= 0 && r < CAKE_ROWS && c < CAKE_COLS;
}

function isWall(r, c) {
  return !inBounds(r, c) || MAZE.walls[r][c];
}

/** Можно ли из клетки (r, c) шагнуть в направлении dir. */
export function cakeCanMove(r, c, dir) {
  const d = CAKE_DIRECTIONS[dir];
  if (!d) return false;
  return !isWall(r + d.dr, c + d.dc);
}

/** Клетка назначения для шага из (r, c) в направлении dir. */
export function cakeNextTile(r, c, dir) {
  const d = CAKE_DIRECTIONS[dir];
  if (!d) return null;
  return { r: r + d.dr, c: c + d.dc };
}

/** Тип клетки лабиринта: 'wall' | 'pellet' | 'treat' | 'start' | 'ghost' | 'empty'. */
export function cakeTileKind(r, c) {
  if (isWall(r, c)) return 'wall';
  if (MAZE.pellets.has(key(r, c))) return 'pellet';
  if (MAZE.treats.has(key(r, c))) return 'treat';
  if (MAZE.playerStart.r === r && MAZE.playerStart.c === c) return 'start';
  if (MAZE.ghostStarts.some((g) => g.r === r && g.c === c)) return 'ghost';
  return 'empty';
}

function makeMover(r, c) {
  return { r, c, nr: null, nc: null, t: 0 };
}

function makePlayer() {
  // На старте персонаж сам идёт влево по коридору — как в классическом пакмане.
  return { ...makeMover(MAZE.playerStart.r, MAZE.playerStart.c), dir: 'left', want: 'left' };
}

function makeGhost(id, start, releaseAt) {
  return {
    id,
    ...makeMover(start.r, start.c),
    dir: null,
    mode: 'waiting', // waiting | roam | frightened | eaten
    releaseAt,
    respawnAt: 0,
    color: CAKE_GHOST_COLORS[id],
  };
}

/** Новая игра: свежий лабиринт, три жизни, три тени и 107 обязательных точек. */
export function createCakeState() {
  return {
    time: 0,
    phase: 'playing', // playing | dying | won | lost
    score: 0,
    lives: CAKE_LIVES,
    combo: 0,
    ghostsEaten: 0,
    poweredUntil: 0,
    dyingUntil: 0,
    requiredTotal: MAZE.requiredTotal,
    requiredLeft: MAZE.requiredTotal,
    treatsTotal: MAZE.treatsTotal,
    treatsLeft: MAZE.treatsTotal,
    pellets: new Map(MAZE.pellets),
    treats: new Map(MAZE.treats),
    player: makePlayer(),
    ghosts: MAZE.ghostStarts.map((start, i) => makeGhost(i, start, CAKE_GHOST_RELEASE[i])),
  };
}

/** Экранные (игровые) координаты в клетках: x — столбец, y — строка. */
export function cakePosition(mover) {
  if (mover.nr === null || mover.nc === null) return { x: mover.c, y: mover.r };
  return { x: mover.c + (mover.nc - mover.c) * mover.t, y: mover.r + (mover.nr - mover.r) * mover.t };
}

function startPlayerSegment(player, dir) {
  if (!dir || !CAKE_DIRECTIONS[dir]) return false;
  if (!cakeCanMove(player.r, player.c, dir)) return false;
  const next = cakeNextTile(player.r, player.c, dir);
  player.nr = next.r;
  player.nc = next.c;
  player.t = 0;
  return true;
}

/** Задать желаемое направление. Разворот в обратную сторону срабатывает сразу. */
export function setCakeDirection(state, dir) {
  if (!state || !CAKE_DIRECTIONS[dir]) return false;
  const player = state.player;
  if (!player) return false;
  player.want = dir;
  if (state.phase !== 'playing') return true;
  if (player.nr !== null && dir === OPPOSITE[player.dir]) {
    // Разворот посреди коридора: меняем местами начало и конец текущего отрезка.
    const oldR = player.r;
    const oldC = player.c;
    player.r = player.nr;
    player.c = player.nc;
    player.nr = oldR;
    player.nc = oldC;
    player.t = 1 - player.t;
    player.dir = dir;
  } else if (player.nr === null && cakeCanMove(player.r, player.c, dir)) {
    player.dir = dir;
  }
  return true;
}

function expirePower(state, events) {
  if (!state.poweredUntil) return;
  if (state.time < state.poweredUntil) return;
  state.poweredUntil = 0;
  state.combo = 0;
  for (const ghost of state.ghosts) {
    if (ghost.mode === 'frightened') ghost.mode = 'roam';
  }
  events.push({ type: 'powerEnd' });
}

function collectAt(state, r, c, events) {
  const cell = key(r, c);
  const pellet = state.pellets.get(cell);
  if (pellet) {
    state.pellets.delete(cell);
    state.requiredLeft = Math.max(0, state.requiredLeft - 1);
    const points = pellet === 'pellet' ? CAKE_POINTS.pellet : CAKE_POINTS.dot;
    state.score += points;
    events.push({ type: pellet, points, r, c });
    if (pellet === 'pellet') {
      state.poweredUntil = state.time + CAKE_POWER_MS;
      state.combo = 0;
      for (const ghost of state.ghosts) {
        if (ghost.mode === 'roam') ghost.mode = 'frightened';
      }
      events.push({ type: 'power', points, r, c, duration: CAKE_POWER_MS });
    }
    if (state.requiredLeft <= 0) {
      state.phase = 'won';
      events.push({ type: 'win', score: state.score });
    }
    return;
  }
  const treat = state.treats.get(cell);
  if (treat) {
    state.treats.delete(cell);
    state.treatsLeft = Math.max(0, state.treatsLeft - 1);
    const points = CAKE_POINTS[treat] || 0;
    state.score += points;
    events.push({ type: 'treat', treat, points, r, c });
  }
}

function advancePlayer(state, dt, events) {
  const player = state.player;
  let remaining = dt * CAKE_PLAYER_SPEED;
  let guard = 0;

  while (remaining > 1e-9 && guard++ < 12) {
    if (player.nr === null) {
      if (startPlayerSegment(player, player.want)) {
        player.dir = player.want;
      } else if (startPlayerSegment(player, player.dir)) {
        // продолжаем движение в прежнем направлении
      } else {
        break;
      }
    }

    const step = Math.min(remaining, 1 - player.t);
    player.t += step;
    remaining -= step;

    if (player.t >= 1 - 1e-9) {
      player.r = player.nr;
      player.c = player.nc;
      player.nr = null;
      player.nc = null;
      player.t = 0;
      collectAt(state, player.r, player.c, events);
      if (state.phase !== 'playing') return;

      if (startPlayerSegment(player, player.want)) {
        player.dir = player.want;
      } else if (!startPlayerSegment(player, player.dir)) {
        break;
      }
    }
  }
}

function ghostTarget(state, ghost) {
  const p = state.player;
  if (ghost.mode === 'frightened') return { r: p.r, c: p.c };
  if (ghost.id === 0) return { r: p.r, c: p.c };
  const dir = CAKE_DIRECTIONS[p.dir];
  if (ghost.id === 1) {
    // Розовая тень целится на пару клеток впереди персонажа.
    return { r: p.r + (dir ? dir.dr * 3 : 0), c: p.c + (dir ? dir.dc * 3 : 0) };
  }
  // Голубая тень обходит с фланга: цель строится через положение красной тени.
  const red = state.ghosts[0];
  const pivot = { r: p.r + (dir ? dir.dr * 2 : 0), c: p.c + (dir ? dir.dc * 2 : 0) };
  return { r: pivot.r * 2 - red.r, c: pivot.c * 2 - red.c };
}

function chooseGhostDirection(state, ghost) {
  const reverse = ghost.dir ? OPPOSITE[ghost.dir] : null;
  const options = CAKE_DIR_ORDER.filter((dir) => cakeCanMove(ghost.r, ghost.c, dir));
  if (!options.length) {
    ghost.dir = null;
    return;
  }
  let usable = options.filter((dir) => dir !== reverse);
  if (!usable.length) usable = options;

  const target = ghostTarget(state, ghost);
  let best = usable[0];
  let bestScore = ghost.mode === 'frightened' ? -Infinity : Infinity;
  for (const dir of usable) {
    const next = cakeNextTile(ghost.r, ghost.c, dir);
    const dist = Math.abs(next.r - target.r) + Math.abs(next.c - target.c);
    // На всякий случай добавляем крошечную детерминированную «перчинку»,
    // чтобы тени не ходили вечно по одному и тому же маршруту.
    const jitter = (((ghost.id + 1) * 7 + next.r * 3 + next.c * 5) % 5) * 0.01;
    const score = dist + jitter;
    if (ghost.mode === 'frightened' ? score > bestScore : score < bestScore) {
      bestScore = score;
      best = dir;
    }
  }
  ghost.dir = best;
}

function startGhostSegment(ghost) {
  if (!ghost.dir || !cakeCanMove(ghost.r, ghost.c, ghost.dir)) return false;
  const next = cakeNextTile(ghost.r, ghost.c, ghost.dir);
  ghost.nr = next.r;
  ghost.nc = next.c;
  ghost.t = 0;
  return true;
}

function advanceGhosts(state, dt, events) {
  for (const ghost of state.ghosts) {
    if (ghost.mode === 'eaten') {
      if (state.time >= ghost.respawnAt) {
        const start = MAZE.ghostStarts[ghost.id];
        ghost.r = start.r;
        ghost.c = start.c;
        ghost.nr = null;
        ghost.nc = null;
        ghost.t = 0;
        ghost.dir = null;
        ghost.mode = state.time < state.poweredUntil ? 'frightened' : 'roam';
        chooseGhostDirection(state, ghost);
        startGhostSegment(ghost);
        events.push({ type: 'ghostBack', ghostId: ghost.id });
      }
      continue;
    }
    if (ghost.mode === 'waiting') {
      if (state.time >= ghost.releaseAt) {
        ghost.mode = state.time < state.poweredUntil ? 'frightened' : 'roam';
        chooseGhostDirection(state, ghost);
        startGhostSegment(ghost);
      }
      continue;
    }

    const frightened = state.time < state.poweredUntil;
    if (frightened && ghost.mode === 'roam') ghost.mode = 'frightened';
    if (!frightened && ghost.mode === 'frightened') ghost.mode = 'roam';

    const speed = ghost.mode === 'frightened' ? CAKE_FRIGHT_SPEED : CAKE_GHOST_SPEED;
    let remaining = dt * speed;
    let guard = 0;
    while (remaining > 1e-9 && guard++ < 12) {
      if (ghost.nr === null && !startGhostSegment(ghost)) break;
      const step = Math.min(remaining, 1 - ghost.t);
      ghost.t += step;
      remaining -= step;
      if (ghost.t >= 1 - 1e-9) {
        ghost.r = ghost.nr;
        ghost.c = ghost.nc;
        ghost.nr = null;
        ghost.nc = null;
        ghost.t = 0;
        chooseGhostDirection(state, ghost);
        if (!startGhostSegment(ghost)) break;
      }
    }
  }
}

function checkCollisions(state, events) {
  const pp = cakePosition(state.player);
  for (const ghost of state.ghosts) {
    if (ghost.mode === 'waiting' || ghost.mode === 'eaten') continue;
    const gp = cakePosition(ghost);
    if (Math.hypot(pp.x - gp.x, pp.y - gp.y) > 0.72) continue;
    if (ghost.mode === 'frightened') {
      ghost.mode = 'eaten';
      ghost.nr = null;
      ghost.nc = null;
      ghost.t = 0;
      ghost.respawnAt = state.time + CAKE_GHOST_RESPAWN_MS;
      state.combo = Math.min(3, state.combo + 1);
      const points = CAKE_POINTS.ghost * 2 ** (state.combo - 1);
      state.score += points;
      state.ghostsEaten += 1;
      events.push({ type: 'ghost', points, ghostId: ghost.id, x: gp.x, y: gp.y });
    } else {
      state.lives = Math.max(0, state.lives - 1);
      state.combo = 0;
      events.push({ type: 'hit', lives: state.lives, x: pp.x, y: pp.y });
      if (state.lives <= 0) {
        state.phase = 'lost';
        events.push({ type: 'lost', score: state.score });
      } else {
        state.phase = 'dying';
        state.dyingUntil = state.time + CAKE_DYING_MS;
        events.push({ type: 'dying', lives: state.lives });
      }
      return;
    }
  }
}

function resetPositions(state) {
  state.player = makePlayer();
  state.poweredUntil = 0;
  state.combo = 0;
  state.ghosts = MAZE.ghostStarts.map((start, i) =>
    makeGhost(i, start, state.time + 900 + i * 1300),
  );
}

/**
 * Один шаг симуляции. dt — миллисекунды (обрезаются до 80 мс, чтобы вкладка,
 * вернувшаяся из фона, не телепортировала персонажа сквозь тени).
 * Возвращает список событий для звука и эффектов.
 */
export function stepCakeGame(state, dt) {
  const events = [];
  if (!state || !Number.isFinite(dt) || dt <= 0) return events;
  if (state.phase !== 'playing' && state.phase !== 'dying') return events;

  const ms = Math.min(80, dt);
  state.time += ms;

  if (state.phase === 'dying') {
    if (state.time >= state.dyingUntil) {
      resetPositions(state);
      state.phase = 'playing';
      events.push({ type: 'respawn' });
    }
    return events;
  }

  expirePower(state, events);
  advancePlayer(state, ms / 1000, events);
  if (state.phase !== 'playing') return events;

  advanceGhosts(state, ms / 1000, events);
  expirePower(state, events);
  checkCollisions(state, events);
  return events;
}
