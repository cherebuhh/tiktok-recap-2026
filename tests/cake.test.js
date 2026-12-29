import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  CAKE_COLS,
  CAKE_ROWS,
  CAKE_CELL,
  CAKE_MAZE,
  CAKE_MAZE_INFO,
  CAKE_DIRECTIONS,
  CAKE_POINTS,
  CAKE_POWER_MS,
  CAKE_LIVES,
  CAKE_GHOST_RELEASE,
  createCakeState,
  stepCakeGame,
  setCakeDirection,
  cakePosition,
  cakeCanMove,
  cakeNextTile,
  cakeTileKind,
} from '../js/cake-core.js';
import {
  CAKE_FRAME_URLS,
  CAKE_EXTRA_URLS,
  CAKE_GHOST_URLS,
  CAKE_ASSET_URLS,
  CAKE_MUSIC_URL,
  CAKE_SOUND_LS_KEY,
  CAKE_DEFAULT_VOLUME,
} from '../js/cake.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel));
const readText = (rel) => readFileSync(join(ROOT, rel), 'utf8');

/** Разбирает заголовок WebP (VP8X) и возвращает размеры, флаг прозрачности и список чанков. */
function readWebp(rel) {
  const buf = read(rel);
  assert.equal(buf.toString('latin1', 0, 4), 'RIFF', `${rel}: RIFF`);
  assert.equal(buf.toString('latin1', 8, 12), 'WEBP', `${rel}: WEBP`);
  assert.equal(buf.toString('latin1', 12, 16), 'VP8X', `${rel}: расширенный контейнер с альфой`);
  const alpha = (buf[20] & 0x10) !== 0;
  const width = 1 + buf.readUIntLE(24, 3);
  const height = 1 + buf.readUIntLE(27, 3);
  const chunks = [];
  let off = 12;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32LE(off + 4);
    chunks.push(buf.toString('latin1', off, off + 4));
    off += 8 + len + (len & 1);
  }
  assert.ok(chunks.includes('ALPH'), `${rel}: данные прозрачности`);
  return { bytes: buf.length, width, height, alpha, chunks };
}

function advance(state, ms, step = 16) {
  const events = [];
  let left = ms;
  while (left > 0) {
    const dt = Math.min(step, left);
    events.push(...stepCakeGame(state, dt));
    left -= dt;
    if (state.phase === 'won' || state.phase === 'lost') break;
  }
  return events;
}

const key = (r, c) => `${r},${c}`;

test('торт: лабиринт 15×15, симметричный, связный и без тупиков', () => {
  assert.equal(CAKE_MAZE.length, CAKE_ROWS);
  assert.equal(CAKE_ROWS, 15);
  assert.equal(CAKE_COLS, 15);
  assert.equal(CAKE_CELL, 28);
  for (const row of CAKE_MAZE) assert.equal(row.length, CAKE_COLS, `строка «${row}» должна быть шириной ${CAKE_COLS}`);
  const allowed = /^[#.oP Gcs*]+$/;
  assert.ok(CAKE_MAZE.every((row) => allowed.test(row)), 'в лабиринте только стены, точки и метки');

  // Стены и коридоры симметричны слева направо (вкусняшки c/s в одной строке могут меняться местами).
  const norm = (row) => row.replace(/[cs*]/g, '.');
  for (const row of CAKE_MAZE) assert.equal(norm(row), [...norm(row)].reverse().join(''), `строка «${row}» не симметрична`);

  const open = [];
  for (let r = 0; r < CAKE_ROWS; r++) {
    for (let c = 0; c < CAKE_COLS; c++) {
      if (CAKE_MAZE[r][c] !== '#') open.push([r, c]);
    }
  }
  // Все коридоры достижимы от старта персонажа.
  const start = CAKE_MAZE_INFO.playerStart;
  assert.equal(cakeTileKind(start.r, start.c), 'start');
  const seen = new Set([key(start.r, start.c)]);
  const stack = [[start.r, start.c]];
  while (stack.length) {
    const [r, c] = stack.pop();
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= CAKE_ROWS || nc >= CAKE_COLS) continue;
      if (CAKE_MAZE[nr][nc] === '#') continue;
      const k = key(nr, nc);
      if (seen.has(k)) continue;
      seen.add(k);
      stack.push([nr, nc]);
    }
  }
  assert.equal(seen.size, open.length, 'все открытые клетки связаны в один лабиринт');
  assert.equal(open.length, 114);
  for (const [r, c] of open) {
    if (CAKE_MAZE[r][c] === '#') continue;
    const deg = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dr, dc]) => {
      const nr = r + dr;
      const nc = c + dc;
      return nr >= 0 && nc >= 0 && nr < CAKE_ROWS && nc < CAKE_COLS && CAKE_MAZE[nr][nc] !== '#';
    }).length;
    assert.ok(deg >= 2, `клетка ${key(r, c)} — тупик (соседей ${deg})`);
  }

  // Точки, большие зёрнышки и вкусняшки.
  const counts = {};
  for (const ch of CAKE_MAZE.join('')) counts[ch] = (counts[ch] || 0) + 1;
  assert.equal(counts.o, 4, 'четыре больших зёрнышка по углам');
  assert.equal(counts['.'], 103);
  assert.equal(CAKE_MAZE_INFO.requiredTotal, 107, '107 обязательных точек = 103 обычных + 4 больших');
  assert.equal(CAKE_MAZE_INFO.treatsTotal, 3);
  assert.equal(counts.c, 1);
  assert.equal(counts.s, 1);
  assert.equal(counts['*'], 1);
  assert.equal(CAKE_MAZE_INFO.ghostStarts.length, 3);
  for (const g of CAKE_MAZE_INFO.ghostStarts) {
    assert.equal(CAKE_MAZE[g.r][g.c], 'G');
    assert.ok(seen.has(key(g.r, g.c)), 'старт тени достижим');
  }
  // Все клетки с точками и вкусняшками достижимы.
  for (let r = 0; r < CAKE_ROWS; r++) {
    for (let c = 0; c < CAKE_COLS; c++) {
      const ch = CAKE_MAZE[r][c];
      if (/^[.oPGcs*]$/.test(ch)) assert.ok(seen.has(key(r, c)), `клетка ${key(r, c)} достижима`);
      if ('.o'.includes(ch)) assert.equal(cakeTileKind(r, c), 'pellet');
      if ('cs*'.includes(ch)) assert.equal(cakeTileKind(r, c), 'treat');
    }
  }
  assert.equal(cakeTileKind(0, 0), 'wall');
  assert.equal(cakeTileKind(20, 20), 'wall');
  assert.equal(cakeTileKind(11, 6), 'pellet');
  assert.equal(cakeTileKind(3, 3), 'treat');
  assert.equal(cakeTileKind(7, 4), 'ghost');

  // Шаги и запреты.
  assert.equal(cakeCanMove(11, 7, 'left'), true);
  assert.equal(cakeCanMove(11, 7, 'up'), false);
  assert.deepEqual(cakeNextTile(11, 7, 'left'), { r: 11, c: 6 });
  assert.equal(cakeCanMove(11, 7, 'nope'), false);
  assert.equal(cakeNextTile(11, 7, 'nope'), null);
  assert.deepEqual(CAKE_DIRECTIONS.up, { dr: -1, dc: 0 });
});

test('торт: персонаж ест точки, разворачивается без рывков и собирает большое зёрнышко', () => {
  const state = createCakeState();
  assert.equal(state.phase, 'playing');
  assert.equal(state.score, 0);
  assert.equal(state.lives, CAKE_LIVES);
  assert.equal(state.requiredLeft, 107);
  assert.equal(state.treatsLeft, 3);
  assert.equal(CAKE_POINTS.dot, 10);
  assert.equal(CAKE_POINTS.pellet, 50);
  assert.equal(CAKE_LIVES, 3);
  assert.equal(CAKE_GHOST_RELEASE.length, 3);

  // На старте персонаж сам идёт влево и собирает точки.
  let events = advance(state, 1000, 10);
  assert.ok(events.filter((e) => e.type === 'dot').length >= 5, 'по пути собираются точки');
  assert.ok(state.score >= 50);
  assert.ok(state.requiredLeft <= 102);
  assert.deepEqual([state.player.r, state.player.c], [11, 1], 'слева коридор упирается в стену');
  assert.equal(state.player.nr, null);

  // Из (11,1) вниз ведёт коридор к большому зёрнышку в (13,1).
  assert.equal(setCakeDirection(state, 'down'), true);
  setCakeDirection(state, 'diagonal');
  assert.equal(state.player.want, 'down', 'неизвестное направление игнорируется');
  let powerEvents = [];
  for (let i = 0; i < 40 && state.poweredUntil === 0; i++) powerEvents.push(...stepCakeGame(state, 10));
  const types = powerEvents.map((e) => e.type);
  assert.ok(types.includes('pellet'), 'большое зёрнышко собрано');
  assert.ok(types.includes('power'), 'включился режим силы');
  assert.ok(state.poweredUntil > state.time, 'таймер силы идёт');
  assert.ok(state.poweredUntil - state.time <= CAKE_POWER_MS + 1);
  assert.equal(state.score, 60 + 10 + 50, 'точки + точка под зёрнышком + зёрнышко');
  assert.deepEqual([state.player.r, state.player.c], [13, 1]);
  assert.equal(state.ghosts[0].mode, 'frightened', 'выпущенная тень пугается большого зёрнышка');
  assert.equal(state.ghosts[1].mode, 'waiting', 'вторая тень ещё не вышла');

  // Испуганные тени съедобны: очки растут по комбо 200 → 400.
  const before = state.score;
  const g0 = state.ghosts[0];
  g0.r = 13;
  g0.c = 1;
  g0.nr = null;
  g0.nc = null;
  g0.t = 0;
  g0.dir = null;
  const g1 = state.ghosts[1];
  g1.mode = 'frightened';
  g1.r = 13;
  g1.c = 1;
  g1.nr = null;
  g1.nc = null;
  g1.t = 0;
  g1.dir = null;
  const eatEvents = stepCakeGame(state, 10).filter((e) => e.type === 'ghost');
  assert.equal(eatEvents.length, 2, 'обе тени на клетке персонажа съедены');
  assert.deepEqual(eatEvents.map((e) => e.points), [200, 400]);
  assert.equal(state.score, before + 600);
  assert.equal(state.ghostsEaten, 2);
  assert.equal(state.ghosts[0].mode, 'eaten');
  assert.equal(state.ghosts[1].mode, 'eaten');

  // Разворот посреди коридора не телепортирует персонажа.
  const s2 = createCakeState();
  advance(s2, 55, 5);
  const p1 = cakePosition(s2.player);
  assert.equal(setCakeDirection(s2, 'right'), true);
  const p2 = cakePosition(s2.player);
  assert.ok(Math.abs(p1.x - p2.x) < 1e-9 && Math.abs(p1.y - p2.y) < 1e-9, 'позиция при развороте непрерывна');
  assert.equal(s2.player.dir, 'right');
  advance(s2, 120, 10);
  assert.ok(cakePosition(s2.player).x > p1.x, 'после разворота персонаж едет вправо');
  assert.equal(setCakeDirection(null, 'up'), false);
  assert.equal(setCakeDirection(s2, 'sideways'), false);

  // Клетка с угощением даёт очки, но не входит в обязательные 107 точек.
  const s3 = createCakeState();
  s3.player.r = 3;
  s3.player.c = 2;
  s3.player.nr = null;
  s3.player.nc = null;
  s3.player.dir = 'right';
  s3.player.want = 'right';
  setCakeDirection(s3, 'right');
  const treatEvents = advance(s3, 200, 10).filter((e) => e.type === 'treat' || e.type === 'dot');
  assert.ok(treatEvents.some((e) => e.type === 'treat' && e.treat === 'cherry'), 'вишенка собрана');
  assert.ok(s3.score >= CAKE_POINTS.cherry);
  assert.equal(s3.treatsLeft, 2);
  assert.equal(s3.requiredLeft, 107, 'угощения не уменьшают счётчик обязательных точек');
});

test('торт: режим силы заканчивается, а тени снова становятся опасными', () => {
  const state = createCakeState();
  state.time = 0;
  state.poweredUntil = 100;
  state.combo = 2;
  state.player.dir = null;
  state.player.want = null;
  state.player.nr = null;
  state.player.nc = null;
  for (const g of state.ghosts) {
    g.mode = 'frightened';
    g.releaseAt = 1e9;
    g.nr = null;
    g.nc = null;
    g.dir = null;
  }
  const events = advance(state, 120, 10);
  assert.ok(events.some((e) => e.type === 'powerEnd'), 'режим силы закончился');
  assert.equal(state.poweredUntil, 0);
  assert.equal(state.combo, 0);
  assert.ok(state.ghosts.every((g) => g.mode === 'roam'), 'тени перестали бояться');
});

test('торт: встреча с тенью отнимает жизнь, затем персонаж возвращается на старт; победа и поражение', () => {
  // Потеря жизни и возврат на старт после паузы.
  const state = createCakeState();
  const g = state.ghosts[0];
  g.mode = 'roam';
  g.r = state.player.r;
  g.c = state.player.c;
  g.nr = null;
  g.nc = null;
  g.t = 0;
  g.dir = null;
  const hitEvents = stepCakeGame(state, 16);
  const hit = hitEvents.find((e) => e.type === 'hit');
  assert.ok(hit, 'столкновение с тенью зафиксировано');
  assert.equal(hit.lives, 2);
  assert.equal(state.lives, 2);
  assert.equal(state.phase, 'dying');
  // Пока персонаж «приходит в себя», очки не меняются и тени не двигаются.
  const frozen = advance(state, 600, 16);
  assert.ok(!frozen.some((e) => e.type === 'dot' || e.type === 'hit'));
  assert.equal(state.phase, 'dying');
  let respawned = false;
  for (let i = 0; i < 120 && !respawned; i++) {
    const ev = stepCakeGame(state, 16);
    if (ev.some((e) => e.type === 'respawn')) respawned = true;
  }
  assert.equal(respawned, true, 'после паузы персонаж возвращается');
  assert.equal(state.phase, 'playing');
  assert.equal(state.lives, 2);
  assert.equal(state.player.r, CAKE_MAZE_INFO.playerStart.r);
  assert.equal(state.player.c, CAKE_MAZE_INFO.playerStart.c);
  assert.equal(state.ghosts.length, 3);
  assert.ok(state.ghosts.every((gh) => gh.mode === 'waiting'), 'тени снова ждут на базах');

  // Последняя жизнь: поражение.
  state.lives = 1;
  const killer = state.ghosts[0];
  killer.mode = 'roam';
  killer.releaseAt = 0;
  killer.r = state.player.r;
  killer.c = state.player.c;
  killer.nr = null;
  killer.nc = null;
  killer.t = 0;
  killer.dir = null;
  const lostEvents = stepCakeGame(state, 16);
  assert.ok(lostEvents.some((e) => e.type === 'lost'));
  assert.equal(state.lives, 0);
  assert.equal(state.phase, 'lost');
  assert.deepEqual(stepCakeGame(state, 16), [], 'после конца игры шаги ничего не меняют');

  // Победа: последняя точка на пути.
  const win = createCakeState();
  win.pellets = new Map([['11,6', 'dot']]);
  win.requiredLeft = 1;
  win.treats = new Map();
  win.treatsLeft = 0;
  const winEvents = advance(win, 400, 8);
  assert.ok(winEvents.some((e) => e.type === 'win'));
  assert.equal(win.phase, 'won');
  assert.equal(win.requiredLeft, 0);
  assert.equal(win.score, CAKE_POINTS.dot);
  assert.deepEqual(stepCakeGame(win, 16), [], 'после победы шаги не продолжают игру');

  // Защита от огромного dt и некорректных значений.
  const safe = createCakeState();
  assert.deepEqual(stepCakeGame(safe, 0), []);
  assert.deepEqual(stepCakeGame(safe, -100), []);
  assert.deepEqual(stepCakeGame(safe, Number.NaN), []);
  assert.deepEqual(stepCakeGame(null, 16), []);
  stepCakeGame(safe, 1000);
  assert.ok(safe.time <= 80, 'шаг ограничен 80 мс, персонаж не проскакивает сквозь стены');
  const pos = cakePosition(safe.player);
  assert.ok(pos.x > 5 && pos.x < 7, 'персонаж сдвинулся не больше чем на полклетки');
});

test('торт: все спрайты — локальные WebP с прозрачностью, без лишних файлов', () => {
  assert.deepEqual(Object.keys(CAKE_FRAME_URLS), ['right', 'left'], 'кадры только для взгляда вправо и влево');
  const frames = [];
  for (const dir of ['right', 'left']) {
    assert.equal(CAKE_FRAME_URLS[dir].length, 6, `${dir}: шесть кадров`);
    for (let i = 0; i < 6; i++) {
      const url = CAKE_FRAME_URLS[dir][i];
      assert.equal(url, `assets/easter/cake-game/hero-${dir}-${i}.webp`);
      frames.push(url);
    }
  }
  assert.equal(frames.length, 12);
  assert.equal(CAKE_EXTRA_URLS.cake, 'assets/easter/cake-game/cake.webp');
  assert.equal(CAKE_EXTRA_URLS.dead, 'assets/easter/cake-game/hero-dead.webp');
  for (const name of ['pellet', 'cherry', 'strawberry', 'star']) {
    assert.equal(CAKE_EXTRA_URLS[name], `assets/easter/cake-game/${name}.webp`);
  }
  assert.equal(CAKE_EXTRA_URLS.dot, undefined, 'отдельной жёлтой точки больше нет — вместо неё торт');
  assert.equal(CAKE_GHOST_URLS.length, 3, 'три тени — три персонажа');
  const ghostUrls = [];
  for (let i = 0; i < 3; i++) {
    assert.deepEqual(Object.keys(CAKE_GHOST_URLS[i]), ['neutral', 'sleep', 'scared', 'dizzy'], `тень ${i + 1}: четыре выражения`);
    for (const state of ['neutral', 'sleep', 'scared', 'dizzy']) {
      const url = CAKE_GHOST_URLS[i][state];
      assert.equal(url, `assets/easter/cake-game/ghost-${i + 1}-${state}.webp`);
      ghostUrls.push(url);
    }
  }
  assert.equal(ghostUrls.length, 12);
  assert.equal(CAKE_ASSET_URLS.length, 30);
  assert.equal(new Set(CAKE_ASSET_URLS).size, 30, 'все URL уникальны');
  assert.ok(CAKE_ASSET_URLS.every((u) => /^assets\/easter\/cake-game\/[a-z0-9-]+\.webp$/.test(u)), 'только локальные ассеты');

  const expected = new Map([
    ['cake', { w: 280, h: 335 }],
    ['dead', { w: 160, h: 140 }],
    ['pellet', { w: 36, h: 36 }],
    ['cherry', { w: 56, h: 56 }],
    ['strawberry', { w: 56, h: 61 }],
    ['star', { w: 56, h: 56 }],
  ]);
  const frameSizes = { right: [176, 154], left: [176, 154] };
  const seen = new Set();
  let total = 0;
  let framesBytes = 0;
  for (const [dir, urls] of Object.entries(CAKE_FRAME_URLS)) {
    urls.forEach((url, i) => {
      assert.ok(existsSync(join(ROOT, url)), `${url} существует`);
      const info = readWebp(url);
      assert.equal(info.width, frameSizes[dir][0], `${url}: ширина`);
      assert.equal(info.height, frameSizes[dir][1], `${url}: высота`);
      assert.equal(info.alpha, true);
      assert.ok(info.bytes > 6_000 && info.bytes < 20_000, `${url}: разумный вес ${info.bytes}`);
      assert.ok(info.chunks.includes('VP8 '), `${url}: есть сжатые данные кадра`);
      seen.add(url);
      total += info.bytes;
      framesBytes += info.bytes;
    });
  }
  for (const [name, size] of expected) {
    const url = CAKE_EXTRA_URLS[name];
    assert.ok(existsSync(join(ROOT, url)), `${url} существует`);
    const info = readWebp(url);
    assert.equal(info.width, size.w, `${url}: ширина`);
    assert.equal(info.height, size.h, `${url}: высота`);
    assert.equal(info.alpha, true);
    assert.ok(info.bytes > 800 && info.bytes < 20_000, `${url}: разумный вес ${info.bytes}`);
    seen.add(url);
    total += info.bytes;
  }
  let ghostBytes = 0;
  for (const url of ghostUrls) {
    assert.ok(existsSync(join(ROOT, url)), `${url} существует`);
    const info = readWebp(url);
    assert.equal(info.width, 128, `${url}: ширина`);
    assert.equal(info.height, 128, `${url}: высота`);
    assert.equal(info.alpha, true);
    assert.ok(info.bytes > 3_000 && info.bytes < 20_000, `${url}: разумный вес ${info.bytes}`);
    assert.ok(info.chunks.includes('VP8 '), `${url}: есть сжатые данные кадра`);
    seen.add(url);
    total += info.bytes;
    ghostBytes += info.bytes;
  }
  assert.ok(framesBytes < 150_000, `12 кадров персонажа весят ${framesBytes} байт`);
  assert.ok(ghostBytes < 90_000, `12 кадров теней весят ${ghostBytes} байт`);
  assert.ok(total < 280_000, `все спрайты мини-игры весят ${total} байт вместо исходных ~2,5 МБ`);

  assert.equal(CAKE_MUSIC_URL, 'assets/easter/cake-game/music.m4a', 'фоновая музыка — локальный файл');
  assert.ok(existsSync(join(ROOT, CAKE_MUSIC_URL)), 'файл фоновой музыки существует');
  const music = read(CAKE_MUSIC_URL);
  assert.equal(music.toString('latin1', 4, 8), 'ftyp', 'музыка — контейнер MP4/M4A');
  assert.ok(music.length > 1_000_000 && music.length < 4_000_000, `лёгкий трек ${music.length}`);
  assert.ok(
    music.indexOf('moov') > 0 && music.indexOf('moov') < music.indexOf('mdat'),
    'moov-атом в начале файла, чтобы браузер быстрее начинал воспроизведение',
  );
  assert.equal(CAKE_SOUND_LS_KEY, 'ttr:cake-sound:v2');
  assert.equal(CAKE_DEFAULT_VOLUME, 0.2);

  const dirFiles = readdirSync(join(ROOT, 'assets/easter/cake-game')).sort();
  assert.deepEqual(
    dirFiles,
    [...[...seen].map((u) => u.split('/').pop()), 'music.m4a'].sort(),
    'в папке нет неиспользуемых файлов',
  );
  assert.equal(dirFiles.length, 31);

  const js = readText('js/cake.js');
  assert.ok(js.includes('ctx.rotate(') && js.includes('CAKE_FRAME_URLS.right[frame]'), 'вверх и вниз персонаж поворачивается из кадра «вправо»');
  assert.ok(js.includes('drawSprite(CAKE_EXTRA_URLS.cake,') && !js.includes('CAKE_EXTRA_URLS.dot'), 'обычные точки рисуются тортиком');
  assert.ok(
    js.includes("waiting ? 'sleep' : frightened ? (blink ? 'dizzy' : 'scared') : 'neutral'"),
    'выражение тени зависит от режима: спит в домике, боится зёрнышка, кружится голова при мигании',
  );
  assert.ok(js.includes('CAKE_GHOST_URLS[ghost.id]') && js.includes('drawSprite(url, x, y - 2, 31, null, waiting ? 0.42 : 1)'), 'тени рисуются спрайтами');
  assert.ok(!js.includes("'#4055e6'") && !js.includes('pupilColor'), 'старая рисованная тень удалена');
});

test('торт: разметка, тексты, доступность и подключение версий на главной', () => {
  const html = readText('index.html');
  assert.match(html, /href="css\/cake\.css\?v=[\w.-]+"/, 'стили мини-игры подключены с версией против старого кэша');
  assert.match(html, /<script[^>]+src="js\/app\.js\?v=[\w.-]+"[^>]*><\/script>/, 'app.js подключён с версией');
  assert.ok(!/\?v=20261227d/.test(html), 'старая версия ассетов не осталась в index.html');
  assert.ok(html.includes('css/cake.css?v=20261228c'));
  assert.ok(html.includes('js/app.js?v=20261228c'));
  assert.ok(!/\?v=20261227[defg]/.test(html), 'старые версии d/e/f/g не должны оставаться в index.html');
  assert.ok(!/\?v=20261228a/.test(html), 'версия 20261228a заменена на 20261228c');
  assert.ok(!/\?v=20261228b/.test(html), 'версия 20261228b заменена на 20261228c');

  const mainEnd = html.indexOf('</main>');
  const footer = html.indexOf('<footer');
  const egg = html.indexOf('id="egg"');
  const cakeEgg = html.indexOf('id="cakeEgg"');
  assert.ok(cakeEgg > mainEnd && cakeEgg < egg && egg < footer, '#cakeEgg стоит в потоке после main перед #egg и подвалом');
  const eggBlock = html.slice(cakeEgg, egg);
  assert.ok(eggBlock.includes('id="cakeBtn"'), 'кусочек торта — кнопка');
  assert.match(eggBlock, /<button id="cakeBtn"[^>]*type="button"[^>]*aria-label="[^"]*торт[^"]*"/i, 'у кнопки торта есть доступное имя');
  assert.match(eggBlock, /<img[^>]+src="assets\/easter\/cake-game\/cake\.webp"[^>]+alt=""/, 'картинка торта декоративная (alt="")');
  const cakeBtnBlock = eggBlock.match(/<button id="cakeBtn"[\s\S]*?<\/button>/)?.[0] || '';
  assert.ok(cakeBtnBlock && !/Пасхалк|cake-egg-tag|<span/i.test(cakeBtnBlock), 'возле кнопки с тортом нет подписи «Пасхалка №3»');
  assert.ok(!/cake-egg-tag/.test(readText('css/cake.css')), 'стилей удалённой подписи не осталось');

  const modalMatch = html.match(/<div id="cakeModal"[^>]*>/);
  assert.ok(modalMatch, 'есть окно мини-игры');
  assert.match(modalMatch[0], /role="dialog"/);
  assert.match(modalMatch[0], /aria-modal="true"/);
  assert.match(modalMatch[0], /aria-labelledby="cakeTitle"/);
  assert.match(modalMatch[0], /aria-describedby="cakeText"/);
  assert.match(modalMatch[0], /hidden/);

  const requiredIds = [
    'cakeEgg',
    'cakeBtn',
    'cakeModal',
    'cakeClose',
    'cakeKicker',
    'cakeTitle',
    'cakeText',
    'cakeIntro',
    'cakeStage',
    'cakeHero',
    'cakeNom',
    'cakeCrumbs',
    'cakePlay',
    'cakeScore',
    'cakeProgress',
    'cakeLives',
    'cakePower',
    'cakePowerFill',
    'cakePauseBtn',
    'cakeMuteBtn',
    'cakeVolume',
    'cakeVolumeValue',
    'cakeMusic',
    'cakeCanvas',
    'cakeResult',
    'cakeResultKicker',
    'cakeResultTitle',
    'cakeResultText',
    'cakeAgain',
    'cakeDone',
    'cakePauseVeil',
    'cakeResumeBtn',
  ];
  for (const id of requiredIds) {
    const count = html.split(`id="${id}"`).length - 1;
    assert.equal(count, 1, `в разметке ровно один элемент #${id}`);
  }

  assert.ok(html.includes('Ой, тортик!'), 'заголовок вступления');
  assert.ok(html.includes('Кажется, кто-то очень хочет перекусить…'), 'текст вступления');
  assert.ok(html.includes('Сейчас персонаж доест торт — и начнётся мини-игра.'), 'подсказка, что будет дальше');
  assert.ok(html.includes('0 / 107'), 'счётчик точек сразу показывает всего 107');
  assert.match(html, /id="cakeLives"[^>]*role="img"[^>]*aria-label="Жизни: 3"/, 'жизни доступны скринридеру');
  assert.match(html, /<canvas id="cakeCanvas"[^>]*tabindex="0"/, 'поле игры доступно с клавиатуры');
  assert.match(html, /<canvas id="cakeCanvas"[^>]*aria-label="[^"]*Управление[^"]*"/i, 'у поля есть описание управления');
  for (const dir of ['up', 'left', 'down', 'right']) {
    assert.match(html, new RegExp(`data-cake-dir="${dir}"`), `есть кнопка джойстика «${dir}»`);
  }
  assert.equal((html.match(/data-cake-dir="/g) || []).length, 4);
  const modalBlock = html.slice(html.indexOf('id="cakeModal"'), html.indexOf('<audio id="eggSound"'));
  assert.ok(!/Сандыч|Konata|птиц/i.test(modalBlock), 'в мини-игре нет чужих персонажей и старых опечаток');
  assert.ok(modalBlock.includes('Продолжить') && modalBlock.includes('Ещё раз') && modalBlock.includes('Готово'), 'кнопки паузы и результата');
  const audioTag = modalBlock.match(/<audio[^>]*id="cakeMusic"[^>]*>/)?.[0] || '';
  assert.ok(audioTag, 'в окне есть локальный аудиоплеер для фоновой музыки');
  assert.match(audioTag, /\bloop\b/, 'фоновая музыка зациклена');
  assert.match(audioTag, /preload="none"/, 'музыка не грузится до открытия пасхалки');
  assert.equal((modalBlock.match(/<audio/g) || []).length, 1, 'это единственный аудиоэлемент в окне');
  assert.ok(!/<audio[^>]+src=/i.test(modalBlock), 'трек подключается лениво из JS');
  assert.match(modalBlock, /<input id="cakeVolume"[^>]*type="range"[^>]*min="0"[^>]*max="100"/, 'есть ползунок громкости 0–100%');
  assert.match(modalBlock, /<label[^>]*for="cakeVolume"[^>]*>Громкость<\/label>/, 'у ползунка есть видимая подпись');
  assert.ok(modalBlock.includes('id="cakeVolumeValue"') && modalBlock.includes('20%'), 'громкость показывает проценты');
  assert.ok(modalBlock.includes('role="status"'), 'результат игры озвучивается скринридером');
  assert.ok(!/пасхалка\/|пасхалки\//i.test(html), 'исходная папка пасхалка не используется сайтом');
});

test('торт: логика и стили — без внешних запросов, с уменьшением движения и слоями выше капчи', () => {
  const js = readText('js/cake.js');
  const core = readText('js/cake-core.js');
  const css = readText('css/cake.css');
  for (const [name, text] of [['js/cake.js', js], ['js/cake-core.js', core], ['css/cake.css', css]]) {
    assert.ok(!/https?:\/\//i.test(text), `${name}: нет внешних URL`);
  }
  assert.ok(js.includes('AudioContext'), 'звуки синтезируются на Web Audio');
  assert.ok(!/\bfetch\s*\(/.test(js), 'мини-игра не делает сетевых запросов');
  assert.ok(js.includes('assets/easter/cake-game/'), 'ассеты берутся из локальной папки');
  assert.ok(js.includes('export const CAKE_MUSIC_URL = `${BASE}music.m4a`'), 'фоновая музыка берётся из локальной папки');
  assert.ok(js.includes('localStorage.getItem(CAKE_SOUND_LS_KEY)') && js.includes('localStorage.setItem('), 'громкость и выключенность звука запоминаются в localStorage');
  assert.ok(js.includes('musicEl.play()') && js.includes('musicEl?.pause()'), 'фоновая музыка запускается и ставится на паузу');
  assert.ok(js.includes('musicEl.currentTime = 0'), 'при закрытии трек начинается заново');
  assert.match(css, /\.cake-volume-range\s*\{[^}]*accent-color:\s*#ffd166/, 'ползунок громкости оформлен в стиле мини-игры');
  assert.ok(js.includes("targetTag === 'input'") && js.includes("targetTag === 'textarea'"), 'стрелки на ползунке не уводят персонажа');
  assert.ok(js.includes('debugAudio') && js.includes('volumeInput'), 'отладка показывает состояние музыки и громкости');
  const sfxNames = ['chomp', 'crunch', 'power', 'treat', 'ghost', 'hit', 'dying', 'respawn', 'powerEnd', 'powerWarn', 'start', 'win', 'lost', 'pause', 'resume', 'ghostBack'];
  for (const name of sfxNames) {
    assert.ok(js.includes(`name === '${name}'`), `звуковой эффект ${name} есть в синтезаторе`);
  }
  assert.ok(js.includes('createBufferSource') && js.includes('createBiquadFilter'), 'эффекты используют шумовой слой, а не только пищалки');
  assert.ok(js.includes("sfx.play('ghost', { pitch:") && js.includes('combo - 1'), 'звук съеденной тени повышается с комбо');
  assert.ok(js.includes("sfx.play('dying')") && js.includes("sfx.play('ghostBack')") && js.includes("sfx.play('powerWarn')"), 'новые эффекты подключены к событиям игры');
  assert.ok(js.includes('get stats()') && js.includes('sfx: sfx.stats'), 'отладка считает проигранные эффекты');
  assert.ok(js.includes('prefers-reduced-motion: reduce'), 'учитывается уменьшение движения');
  assert.ok(js.includes('KEY_DIRS') && js.includes("ц: 'up'") && js.includes("ф: 'left'"), 'WASD работает и в русской раскладке');
  assert.ok(js.includes('pointerdown') && js.includes('pointerup'), 'свайпы по полю');
  assert.ok(js.includes("from './cake-core.js'"), 'интерфейс использует чистую логику лабиринта');

  const modalRule = css.match(/\.cake-modal\s*\{[^}]*\}/);
  assert.ok(modalRule, 'есть правило .cake-modal');
  assert.match(modalRule[0], /position:\s*fixed/);
  assert.match(modalRule[0], /inset:\s*0/);
  const z = Number((modalRule[0].match(/z-index:\s*(\d+)/) || [])[1]);
  assert.ok(z > 150, `окно мини-игры выше капчи (z-index=${z} > 150)`);

  assert.match(css, /body\.cake-open\s*\{[^}]*overflow:\s*hidden/);
  const canvasRule = css.match(/\.cake-canvas\s*\{[^}]*\}/);
  assert.ok(canvasRule, 'есть правило .cake-canvas');
  assert.match(canvasRule[0], /touch-action:\s*none/, 'свайпы по полю не скроллят страницу');
  const stageRule = css.match(/\.cake-stage\s*\{[^}]*\}/);
  assert.ok(stageRule, 'есть правило .cake-stage');
  assert.match(stageRule[0], /overflow:\s*hidden/, 'персонаж и крошки не вылезают за сцену');
  const heroRule = css.match(/\.cake-hero\s*\{[^}]*\}/);
  assert.ok(heroRule && /opacity:\s*0/.test(heroRule[0]), 'до входа персонаж скрыт');
  assert.match(css, /\.cake-stage\.is-entering \.cake-hero\s*\{[^}]*opacity:\s*1/, 'персонаж появляется по классу is-entering');
  assert.match(css, /\.cake-stage\.is-eaten \.cake-bite\s*\{[^}]*opacity:\s*0/, 'съеденный торт исчезает');
  assert.match(css, /\.cake-stage\.is-eaten \.cake-hero\s*\{/, 'после поедания персонаж радуется');

  const eggRule = css.match(/\.cake-egg\s*\{[^}]*\}/);
  assert.ok(eggRule, 'есть правило .cake-egg');
  assert.match(eggRule[0], /position:\s*relative/, 'торт стоит в потоке внизу лендинга, а не поверх контента');
  assert.match(eggRule[0], /margin:\s*0 auto -104px/, 'торт и персонаж в углу занимают одну полосу над подвалом');
  assert.match(css, /height:\s*108px;\s*margin:\s*0 auto -80px/, 'на мобильных та же полоса с высотой #egg 80px');

  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/, 'анимации отключаются при уменьшении движения');
  assert.match(css, /@keyframes\s+cakeCardIn/);
  assert.match(css, /@keyframes\s+cakeChomp/);
  assert.match(css, /@keyframes\s+cakeCrumbFly/);
  assert.match(css, /@keyframes\s+cakeEggFloat/);
});

test('торт: app.js встраивает пасхалку и не ломает капчу и загрузку', () => {
  const app = readText('js/app.js');
  assert.ok(app.includes("from './cake.js'"), 'app.js импортирует модуль мини-игры');
  assert.ok(app.includes('let cakeGame = null;'));
  assert.ok(app.includes('cakeGame = createCakeGame();'), 'мини-игра создаётся при инициализации');
  assert.match(app, /function showScreen\(name\)\s*\{[\s\S]*?cakeGame\.close\(false\)[\s\S]*?document\.body\.dataset\.screen = name;/, 'смена экрана закрывает мини-игру');
  assert.match(app, /const cakeEgg = \$\('cakeEgg'\);\s*if \(cakeEgg\) cakeEgg\.hidden = name !== 'landing';/, 'торт виден только на лендинге');
  assert.ok(app.includes("new URLSearchParams(window.location.search).has('cake-test')"), 'отладочный доступ только по флагу ?cake-test');
  const dropStart = app.indexOf("window.addEventListener('drop'");
  const dropEnd = app.indexOf('// Навигация по слайдам');
  const dropBlock = app.slice(dropStart, dropEnd);
  assert.ok(dropBlock.includes('if (cakeGame && cakeGame.isOpen()) return;'), 'перетаскивание файлов не открывает капчу под мини-игрой');
  assert.ok(dropBlock.indexOf('cakeGame.isOpen()') < dropBlock.indexOf('captcha.require'), 'проверка мини-игры стоит до капчи');
  assert.ok(app.includes('const pickFile = () => captcha.require(openFilePicker);'), 'выбор файла по-прежнему идёт через капчу');
  assert.ok(app.includes("$('demoBtn').addEventListener('click', runDemo);"), 'демо не затронуто');

  const js = readText('js/cake.js');
  assert.ok(js.includes("phase === 'won' || phase === 'lost'"), 'есть экраны победы и поражения');
  assert.ok(js.includes("key === 'Escape'"), 'Esc закрывает мини-игру');
  assert.ok(js.includes("e.key === 'Tab'") || js.includes("key === 'Tab'"), 'фокус не выходит за окно мини-игры');
  assert.ok(js.includes('syncHud') && js.includes('dataset.powered'), 'состояние игры отражается в data-атрибутах');
});

test('торт: README описывает третью пасхалку, мини-игру и её файлы', () => {
  const readme = readText('README.md');
  assert.ok(readme.includes('Пасхалка №3'), 'README упоминает номер пасхалки');
  assert.ok(readme.includes('Вкусный лабиринт'), 'README называет мини-игру');
  assert.ok(readme.includes('107 точек'), 'README описывает цель игры');
  assert.ok(/кусоч(ек|ка) торта/i.test(readme), 'README описывает торт на главной');
  assert.ok(/тен(и|ей)/i.test(readme) && /зёрнышк/i.test(readme), 'README описывает тени и большие зёрнышки');
  assert.ok(readme.includes('assets/easter/cake-game'), 'README упоминает папку спрайтов');
  assert.ok(readme.includes('js/cake-core.js') && readme.includes('js/cake.js') && readme.includes('css/cake.css'), 'README перечисляет новые файлы');
  assert.ok(/Web Audio/i.test(readme), 'README честно говорит о локальном синтезе звука');
  assert.ok(readme.includes('music.m4a') && /фоновая музыка|фоновый трек/i.test(readme), 'README описывает фоновую музыку');
  assert.ok(/громкост/i.test(readme) && /localStorage/i.test(readme), 'README описывает настройку громкости и её сохранение');
  assert.ok(/предупреждени/i.test(readme) && /комбо|возврат тени/i.test(readme), 'README перечисляет звуковые эффекты');
});
