// Пасхалка №3: кусочек торта в нижней части главной, появление персонажа,
// поедание торта и мини-игра в духе пакмана «Вкусный лабиринт».
//
// Вся логика лабиринта живёт в cake-core.js (её гоняют node-тесты), здесь —
// DOM, canvas, ввод, звук и анимация поедания торта.

import {
  CAKE_CELL,
  CAKE_COLS,
  CAKE_ROWS,
  CAKE_POWER_MS,
  CAKE_MAZE,
  CAKE_DIRECTIONS,
  CAKE_DIR_ORDER,
  CAKE_POINTS,
  CAKE_MAZE_INFO,
  createCakeState,
  stepCakeGame,
  setCakeDirection,
  cakePosition,
  cakeCanMove,
  cakeNextTile,
} from './cake-core.js';

const BASE = 'assets/easter/cake-game/';
const FRAME_COUNT = 6;
// Отдельные кадры есть только для взгляда вправо и влево. Для движения вверх и вниз
// берётся кадр «вправо» и поворачивается на 90° (см. drawPlayer).
const DIR_NAMES = ['right', 'left'];

export const CAKE_FRAME_URLS = Object.freeze(
  Object.fromEntries(
    DIR_NAMES.map((dir) => [
      dir,
      Object.freeze(Array.from({ length: FRAME_COUNT }, (_, i) => `${BASE}hero-${dir}-${i}.webp`)),
    ]),
  ),
);

export const CAKE_EXTRA_URLS = Object.freeze({
  cake: `${BASE}cake.webp`,
  dead: `${BASE}hero-dead.webp`,
  pellet: `${BASE}pellet.webp`,
  cherry: `${BASE}cherry.webp`,
  strawberry: `${BASE}strawberry.webp`,
  star: `${BASE}star.webp`,
});

// Три тени-персонажа (id 0, 1, 2). Для каждой — четыре выражения из листа:
// neutral — обычная погоня, sleep — ждёт в домике, scared — испугалась зёрнышка,
// dizzy — «голова кругом», когда сила скоро закончится.
export const CAKE_GHOST_IDS = Object.freeze(['ghost-1', 'ghost-2', 'ghost-3']);
export const CAKE_GHOST_STATES = Object.freeze(['neutral', 'sleep', 'scared', 'dizzy']);
export const CAKE_GHOST_URLS = Object.freeze(
  CAKE_GHOST_IDS.map((id) =>
    Object.freeze(Object.fromEntries(CAKE_GHOST_STATES.map((state) => [state, `${BASE}${id}-${state}.webp`]))),
  ),
);

export const CAKE_ASSET_URLS = Object.freeze([
  ...DIR_NAMES.flatMap((dir) => [...CAKE_FRAME_URLS[dir]]),
  ...Object.values(CAKE_EXTRA_URLS),
  ...CAKE_GHOST_URLS.flatMap((frames) => Object.values(frames)),
]);

// Фоновая музыка мини-игры: локальный файл, грузится только при открытии пасхалки.
export const CAKE_MUSIC_URL = `${BASE}music.m4a`;
export const CAKE_SOUND_LS_KEY = 'ttr:cake-sound:v2';
export const CAKE_DEFAULT_VOLUME = 0.2;

const KEY_DIRS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  W: 'up',
  ц: 'up',
  Ц: 'up',
  s: 'down',
  S: 'down',
  ы: 'down',
  Ы: 'down',
  a: 'left',
  A: 'left',
  ф: 'left',
  Ф: 'left',
  d: 'right',
  D: 'right',
  в: 'right',
  В: 'right',
};

const DIR_VECTORS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const CRUMB_COLORS = ['#ffd166', '#ff8fab', '#fff1d0', '#f7b267', '#fe2c55', '#ffffff'];
const TREAT_COLORS = {
  cherry: '#ff5d7a',
  strawberry: '#ff6b81',
  star: '#ffd166',
};

const INTRO_COPY = {
  kicker: 'Пасхалка №3',
  title: 'Ой, тортик!',
  text: 'Кажется, кто-то очень хочет перекусить…',
};
const PLAY_COPY = {
  kicker: 'Пасхалка №3 · мини-игра',
  title: 'Вкусный лабиринт',
  text: 'Собирай точки и вкусняшки, убегай от теней. Большое зёрнышко на время делает тени безобидными.',
};

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function readCakeSoundSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(CAKE_SOUND_LS_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      const v = Number(raw.volume);
      return {
        volume: Number.isFinite(v) ? clamp01(v) : CAKE_DEFAULT_VOLUME,
        muted: !!raw.muted,
      };
    }
  } catch {
    /* localStorage может быть недоступен */
  }
  return { volume: CAKE_DEFAULT_VOLUME, muted: false };
}

function writeCakeSoundSettings(volume, muted) {
  try {
    localStorage.setItem(
      CAKE_SOUND_LS_KEY,
      JSON.stringify({ volume: Math.round(clamp01(volume) * 100) / 100, muted: !!muted }),
    );
  } catch {
    /* ignore */
  }
}

/** Небольшой синтезатор звуков на Web Audio — без внешних файлов. */
function createSfx(initial = {}) {
  let ctx = null;
  let muted = !!initial.muted;
  let volume = Number.isFinite(Number(initial.volume)) ? clamp01(Number(initial.volume)) : CAKE_DEFAULT_VOLUME;
  let chompFlip = false;
  let noiseBuf = null;
  const plays = Object.create(null);
  let lastPlay = '';
  let totalPlays = 0;

  function ensure() {
    if (muted || volume <= 0) return null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) ctx = new AC();
      if (ctx.state === 'suspended') {
        const p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
      return ctx;
    } catch {
      return null;
    }
  }

  // Эффекты не должны тонуть под музыкой: при 20% громкости они звучат примерно
  // вполовину от максимума, а на нуле замолкают совсем.
  function gainFor(vol) {
    return clamp01(vol * Math.min(1, volume * 2.5));
  }

  function tone(freq, start, dur, type = 'square', vol = 0.035, endFreq = null) {
    const audio = ensure();
    if (!audio) return;
    const level = gainFor(vol);
    if (level <= 0.0001) return;
    try {
      const t = audio.currentTime + start;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), t);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(level, t + Math.min(0.012, dur * 0.3));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    } catch {
      /* звук не критичен для игры */
    }
  }

  function noise(start, dur, vol = 0.05, freq = 1200, q = 0.9, type = 'bandpass') {
    const audio = ensure();
    if (!audio) return;
    const level = gainFor(vol);
    if (level <= 0.0001) return;
    try {
      if (!noiseBuf) {
        const len = Math.max(1, Math.floor(audio.sampleRate * 0.5));
        noiseBuf = audio.createBuffer(1, len, audio.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      const t = audio.currentTime + start;
      const src = audio.createBufferSource();
      src.buffer = noiseBuf;
      const filter = audio.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(freq, t);
      filter.Q.value = q;
      const gain = audio.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(level, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter).connect(gain).connect(audio.destination);
      src.start(t);
      src.stop(t + dur + 0.02);
    } catch {
      /* звук не критичен для игры */
    }
  }

  function arp(notes, step, dur, type, vol) {
    notes.forEach((freq, i) => tone(freq, i * step, dur, type, vol));
  }

  function chord(notes, start, dur, type, vol) {
    notes.forEach((freq) => tone(freq, start, dur, type, vol));
  }

  function play(name, opts = {}) {
    if (muted || volume <= 0) return;
    totalPlays++;
    lastPlay = name;
    plays[name] = (plays[name] || 0) + 1;
    if (name === 'chomp') {
      chompFlip = !chompFlip;
      noise(0, 0.035, 0.08, 2200, 1.1);
      tone(chompFlip ? 430 : 330, 0, 0.055, 'square', 0.045, chompFlip ? 540 : 410);
      tone(chompFlip ? 215 : 165, 0, 0.045, 'triangle', 0.04);
    } else if (name === 'crunch') {
      noise(0, 0.12, 0.24, 850, 0.7);
      noise(0.03, 0.08, 0.16, 1900, 1.1);
      tone(150, 0, 0.1, 'sine', 0.13, 70);
      tone(520, 0.035, 0.055, 'square', 0.05, 300);
    } else if (name === 'power') {
      arp([392, 523, 659, 784], 0.065, 0.14, 'triangle', 0.08);
      noise(0.05, 0.22, 0.07, 4200, 2.2, 'highpass');
      tone(196, 0, 0.26, 'sine', 0.07, 392);
    } else if (name === 'treat') {
      arp([523, 659, 784, 1046], 0.06, 0.13, 'triangle', 0.09);
      noise(0.1, 0.16, 0.06, 5200, 2.5, 'highpass');
    } else if (name === 'ghost') {
      const pitch = Math.max(0.7, Math.min(1.8, Number(opts.pitch) || 1));
      noise(0, 0.12, 0.11, 1400 * pitch, 0.8, 'bandpass');
      tone(660 * pitch, 0, 0.12, 'triangle', 0.09, 1320 * pitch);
      tone(990 * pitch, 0.045, 0.1, 'square', 0.045, 1480 * pitch);
      tone(1320 * pitch, 0.09, 0.18, 'triangle', 0.085, 1980 * pitch);
      tone(440 * pitch, 0.11, 0.14, 'sine', 0.06, 880 * pitch);
    } else if (name === 'hit') {
      tone(320, 0, 0.34, 'sawtooth', 0.11, 65);
      tone(90, 0, 0.3, 'sine', 0.12, 42);
      noise(0, 0.22, 0.26, 320, 0.6, 'lowpass');
    } else if (name === 'dying') {
      tone(330, 0, 0.65, 'triangle', 0.06, 110);
      tone(247, 0.18, 0.6, 'sine', 0.05, 82);
    } else if (name === 'respawn') {
      arp([440, 587, 740], 0.07, 0.1, 'triangle', 0.075);
      tone(880, 0.2, 0.14, 'sine', 0.05, 1100);
    } else if (name === 'powerEnd') {
      tone(360, 0, 0.12, 'sine', 0.065, 210);
      tone(270, 0.09, 0.16, 'triangle', 0.06, 130);
    } else if (name === 'powerWarn') {
      tone(880, 0, 0.055, 'square', 0.045);
      tone(880, 0.1, 0.055, 'square', 0.045);
      tone(740, 0.2, 0.075, 'square', 0.05, 620);
    } else if (name === 'start') {
      arp([392, 523, 659, 784], 0.075, 0.14, 'triangle', 0.08);
      tone(1046, 0.3, 0.2, 'triangle', 0.07);
      noise(0.3, 0.14, 0.05, 5000, 2.2, 'highpass');
    } else if (name === 'win') {
      arp([523, 659, 784, 1046, 1318], 0.09, 0.17, 'triangle', 0.1);
      chord([659, 784, 1046], 0.46, 0.5, 'triangle', 0.07);
      noise(0.45, 0.35, 0.06, 5200, 2.4, 'highpass');
    } else if (name === 'lost') {
      arp([392, 330, 262, 196, 131], 0.14, 0.24, 'sawtooth', 0.075);
      tone(98, 0.56, 0.45, 'triangle', 0.08, 55);
    } else if (name === 'pause') {
      tone(440, 0, 0.07, 'sine', 0.06, 330);
    } else if (name === 'resume') {
      tone(330, 0, 0.07, 'sine', 0.06, 440);
    } else if (name === 'ghostBack') {
      tone(220, 0, 0.09, 'sine', 0.05, 110);
      noise(0.02, 0.06, 0.05, 700, 1.2);
    }
  }

  return {
    unlock() {
      ensure();
    },
    play,
    get muted() {
      return muted;
    },
    get volume() {
      return volume;
    },
    get stats() {
      return { total: totalPlays, last: lastPlay, counts: { ...plays } };
    },
    setMuted(value) {
      muted = !!value;
      if (!muted) ensure();
    },
    setVolume(value) {
      const next = Number(value);
      volume = Number.isFinite(next) ? clamp01(next) : 0;
    },
  };
}

/**
 * Создаёт третью пасхалку. Возвращает { open, close, isOpen, isPlaying }.
 * Все ошибки DOM/аудио глушатся: пасхалка не должна ломать основную загрузку файлов.
 */
export function createCakeGame() {
  const $ = (id) => document.getElementById(id);
  const eggRoot = $('cakeEgg');
  const cakeBtn = $('cakeBtn');
  const modal = $('cakeModal');
  const card = modal ? modal.querySelector('.cake-card') : null;
  const closeBtn = $('cakeClose');
  const kicker = $('cakeKicker');
  const title = $('cakeTitle');
  const text = $('cakeText');
  const intro = $('cakeIntro');
  const stage = $('cakeStage');
  const heroImg = $('cakeHero');
  const nomEl = $('cakeNom');
  const crumbsHost = $('cakeCrumbs');
  const play = $('cakePlay');
  const scoreEl = $('cakeScore');
  const progressEl = $('cakeProgress');
  const livesEl = $('cakeLives');
  const powerEl = $('cakePower');
  const powerFill = $('cakePowerFill');
  const pauseBtn = $('cakePauseBtn');
  const muteBtn = $('cakeMuteBtn');
  const volumeRange = $('cakeVolume');
  const volumeValue = $('cakeVolumeValue');
  const musicEl = $('cakeMusic');
  const canvas = $('cakeCanvas');
  const result = $('cakeResult');
  const resultKicker = $('cakeResultKicker');
  const resultTitle = $('cakeResultTitle');
  const resultText = $('cakeResultText');
  const againBtn = $('cakeAgain');
  const doneBtn = $('cakeDone');
  const pauseVeil = $('cakePauseVeil');
  const resumeBtn = $('cakeResumeBtn');
  const dpad = modal ? modal.querySelector('.cake-dpad') : null;

  if (!eggRoot || !cakeBtn || !modal || !canvas || !intro || !play) {
    return { open() {}, close() {}, isOpen: () => false, isPlaying: () => false };
  }

  const ctx = canvas.getContext('2d');
  const sound = readCakeSoundSettings();
  const sfx = createSfx(sound);
  const images = new Map();
  const reducedMotion = () =>
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  let preloaded = false;
  function preload() {
    // Спрайты грузим только при первом открытии пасхалки, чтобы не утяжелять главную.
    if (preloaded) return;
    preloaded = true;
    for (const url of CAKE_ASSET_URLS) {
      try {
        const img = new Image();
        img.decoding = 'async';
        img.src = url;
        images.set(url, img);
      } catch {
        /* пропускаем — отрисуем запасной вариант */
      }
    }
  }

  let isOpen = false;
  let phase = 'closed'; // closed | intro | playing | dying | paused | won | lost
  let state = null;
  let paused = false;
  let raf = 0;
  let lastTs = 0;
  let introFrameTimer = 0;
  let introFrameIndex = 0;
  let introTimers = [];
  let effects = [];
  let lastFocus = null;
  let swipe = null;
  let powerWarnedFor = 0;
  let canvasDpr = 1;

  const BOARD = CAKE_COLS * CAKE_CELL;
  const playTime = () => (state ? state.time : 0);

  function setPhase(next) {
    phase = next;
    modal.dataset.phase = next;
  }

  function after(ms, fn) {
    const id = setTimeout(() => {
      introTimers = introTimers.filter((t) => t !== id);
      if (isOpen) fn();
    }, ms);
    introTimers.push(id);
    return id;
  }

  function clearIntroTimers() {
    for (const id of introTimers) clearTimeout(id);
    introTimers = [];
    if (introFrameTimer) {
      clearInterval(introFrameTimer);
      introFrameTimer = 0;
    }
  }

  function stopLoop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    lastTs = 0;
  }

  function imageReady(url) {
    const img = images.get(url);
    return !!(img && img.complete && img.naturalWidth > 0);
  }

  function setupCanvas() {
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    canvasDpr = dpr;
    canvas.width = Math.round(BOARD * dpr);
    canvas.height = Math.round(BOARD * dpr);
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ---------- Вступление: персонаж приходит и съедает торт ----------

  function spawnCrumbs(count, strong = false) {
    if (!crumbsHost) return;
    const stageRect = stage ? stage.getBoundingClientRect() : null;
    const hostRect = crumbsHost.getBoundingClientRect();
    if (!stageRect || !hostRect.width || !hostRect.height) return;
    const originX = hostRect.width * (0.56 + (Math.random() - 0.5) * 0.08);
    const originY = hostRect.height * (0.46 + (Math.random() - 0.5) * 0.16);
    for (let i = 0; i < count; i++) {
      const crumb = document.createElement('i');
      crumb.className = 'cake-crumb';
      const angle = -Math.PI * (0.12 + Math.random() * 0.76);
      const dist = (strong ? 55 : 36) + Math.random() * (strong ? 75 : 52);
      const size = Math.round(5 + Math.random() * 8);
      crumb.style.cssText = [
        `left:${originX.toFixed(1)}px`,
        `top:${originY.toFixed(1)}px`,
        `--dx:${(Math.cos(angle) * dist).toFixed(1)}px`,
        `--dy:${(Math.sin(angle) * dist - 10).toFixed(1)}px`,
        `--rot:${Math.round(Math.random() * 540 - 270)}deg`,
        `--size:${size}px`,
        `background:${CRUMB_COLORS[i % CRUMB_COLORS.length]}`,
      ].join(';');
      crumbsHost.appendChild(crumb);
      setTimeout(() => crumb.remove(), 850);
    }
  }

  function setNom(text, show = true) {
    if (!nomEl) return;
    nomEl.textContent = text;
    nomEl.classList.toggle('show', show);
  }

  function resetIntroVisuals() {
    if (stage) stage.classList.remove('is-entering', 'is-chomping', 'is-eaten', 'is-second-bite');
    if (crumbsHost) crumbsHost.replaceChildren();
    if (heroImg) {
      heroImg.src = CAKE_FRAME_URLS.right[0];
      heroImg.classList.remove('is-gone');
    }
    if (intro) intro.hidden = false;
    if (play) play.hidden = true;
    if (result) result.hidden = true;
    if (pauseVeil) pauseVeil.hidden = true;
    if (kicker) kicker.textContent = INTRO_COPY.kicker;
    if (title) title.textContent = INTRO_COPY.title;
    if (text) text.textContent = INTRO_COPY.text;
    setNom('', false);
  }

  function startIntro() {
    clearIntroTimers();
    resetIntroVisuals();
    setPhase('intro');
    syncPauseUi();
    modal.dataset.score = '0';
    modal.dataset.lives = '3';
    modal.dataset.collected = '0';
    modal.dataset.total = String(CAKE_MAZE_INFO.requiredTotal);
    modal.dataset.powered = '0';
    const reduced = reducedMotion();

    if (!reduced && heroImg) {
      introFrameIndex = 0;
      const tick = () => {
        // Переключаем кадр только когда он уже загружен, иначе на медленной сети
        // персонаж мог бы мигнуть пустым местом.
        const next = (introFrameIndex + 1) % FRAME_COUNT;
        const nextUrl = CAKE_FRAME_URLS.right[next];
        if (!imageReady(nextUrl)) return;
        introFrameIndex = next;
        heroImg.src = nextUrl;
      };
      introFrameTimer = setInterval(tick, 78);
    }

    after(reduced ? 20 : 90, () => {
      stage?.classList.add('is-entering');
    });
    after(reduced ? 180 : 900, () => {
      stage?.classList.add('is-chomping');
      stage?.classList.add('is-second-bite');
      spawnCrumbs(reduced ? 6 : 11, false);
      setNom('Ням!', true);
      sfx.play('crunch');
      if (heroImg && reduced && imageReady(CAKE_FRAME_URLS.right[2])) heroImg.src = CAKE_FRAME_URLS.right[2];
    });
    after(reduced ? 300 : 1130, () => {
      stage?.classList.remove('is-second-bite');
      void stage?.offsetWidth;
      stage?.classList.add('is-second-bite');
      spawnCrumbs(reduced ? 5 : 9, false);
      setNom('Ням-ням!', true);
      sfx.play('crunch');
    });
    after(reduced ? 390 : 1320, () => {
      stage?.classList.add('is-eaten');
      spawnCrumbs(reduced ? 6 : 14, true);
      setNom('Всё съедено!', true);
      sfx.play('chomp');
    });
    after(reduced ? 620 : 1780, () => {
      startPlay();
    });
  }

  // ---------- Игровой процесс ----------

  function syncSoundUi() {
    const pct = Math.round(clamp01(sound.volume) * 100);
    if (volumeRange) {
      if (String(volumeRange.value) !== String(pct)) volumeRange.value = String(pct);
      volumeRange.setAttribute('aria-valuetext', `${pct}%`);
    }
    if (volumeValue) volumeValue.textContent = `${pct}%`;
    if (musicEl) {
      musicEl.volume = clamp01(sound.volume);
      musicEl.muted = !!sound.muted;
    }
    if (muteBtn) {
      const muted = !!sound.muted;
      muteBtn.textContent = muted ? '🔇' : '🔊';
      muteBtn.setAttribute('aria-label', muted ? 'Включить звук' : 'Выключить звук');
      muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
      muteBtn.title = muted ? 'Включить звук' : 'Выключить звук';
    }
  }

  function applySound({ persist = true, unlock = false } = {}) {
    sfx.setVolume(sound.volume);
    sfx.setMuted(sound.muted);
    if (unlock && !sound.muted) sfx.unlock();
    if (persist) writeCakeSoundSettings(sound.volume, sound.muted);
    syncSoundUi();
  }

  function ensureMusicSource() {
    if (!musicEl) return false;
    // Не зовём load() вручную: установка src уже запускает загрузку, а play() сразу
    // просит воспроизведение. Лишний load() мог перезапускать запрос и срывать старт
    // на медленном соединении.
    if (!musicEl.getAttribute('src')) musicEl.src = CAKE_MUSIC_URL;
    return true;
  }

  function playMusic() {
    if (!isOpen || !ensureMusicSource()) return;
    syncSoundUi();
    try {
      const p = musicEl.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      /* музыка не критична для игры */
    }
  }

  function pauseMusic() {
    try {
      musicEl?.pause();
    } catch {
      /* ignore */
    }
  }

  function resetMusic() {
    pauseMusic();
    if (musicEl) {
      try {
        musicEl.currentTime = 0;
      } catch {
        /* метаданные ещё не загружены */
      }
    }
  }

  function syncPauseUi() {
    const isPaused = phase === 'paused';
    if (pauseBtn) {
      pauseBtn.textContent = isPaused ? '▶' : '⏸';
      pauseBtn.setAttribute('aria-label', isPaused ? 'Продолжить игру' : 'Пауза');
      pauseBtn.setAttribute('aria-pressed', isPaused ? 'true' : 'false');
      pauseBtn.title = isPaused ? 'Продолжить (P)' : 'Пауза (P)';
      pauseBtn.disabled = phase === 'won' || phase === 'lost' || phase === 'intro';
    }
    if (pauseVeil) pauseVeil.hidden = !isPaused;
    syncSoundUi();
  }

  function setDirection(dir) {
    if (!state || !DIR_VECTORS[dir] || phase === 'won' || phase === 'lost' || phase === 'intro') return;
    if (phase === 'paused') return;
    setCakeDirection(state, dir);
  }

  function spawnBurst(x, y, colors, count = 8, power = 1) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.8;
      const speed = (0.045 + Math.random() * 0.12) * power;
      effects.push({
        kind: 'spark',
        x: x * CAKE_CELL + CAKE_CELL / 2,
        y: y * CAKE_CELL + CAKE_CELL / 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 0.00012,
        life: 420 + Math.random() * 260,
        max: 680,
        color: colors[i % colors.length],
        size: 2.5 + Math.random() * 3,
      });
    }
  }

  function spawnPopup(text, x, y, color = '#ffd166') {
    effects.push({
      kind: 'popup',
      text,
      x: x * CAKE_CELL + CAKE_CELL / 2,
      y: y * CAKE_CELL + CAKE_CELL / 2 - 4,
      vy: -0.028,
      life: 900,
      max: 900,
      color,
    });
  }

  function handleEvents(events) {
    for (const ev of events) {
      if (!ev) continue;
      if (ev.type === 'dot') {
        sfx.play('chomp');
        const x = ev.c * CAKE_CELL + CAKE_CELL / 2;
        const y = ev.r * CAKE_CELL + CAKE_CELL / 2;
        effects.push({
          kind: 'spark',
          x,
          y,
          vx: 0,
          vy: -0.01,
          gravity: 0,
          life: 240,
          max: 240,
          color: '#ffe6a3',
          size: 2,
        });
      } else if (ev.type === 'pellet') {
        sfx.play('power');
        spawnBurst(ev.c, ev.r, ['#fff3bf', '#25f4ee', '#ffd166', '#ffffff'], 12, 1.2);
        spawnPopup(`+${ev.points}`, ev.c, ev.r, '#fff3bf');
      } else if (ev.type === 'treat') {
        sfx.play('treat');
        spawnBurst(ev.c, ev.r, [TREAT_COLORS[ev.treat] || '#ffd166', '#ffffff', '#25f4ee'], 10, 1.1);
        spawnPopup(`+${ev.points}`, ev.c, ev.r, TREAT_COLORS[ev.treat] || '#ffd166');
      } else if (ev.type === 'ghost') {
        const combo = state ? Math.max(1, state.combo) : 1;
        sfx.play('ghost', { pitch: 1 + (combo - 1) * 0.14 });
        spawnBurst(ev.x, ev.y, ['#bfefff', '#4be3ff', '#ffffff', '#7c5cff'], 14, 1.25);
        spawnPopup(`+${ev.points}`, ev.x, ev.y, '#bfefff');
      } else if (ev.type === 'hit') {
        sfx.play('hit');
        spawnBurst(ev.x, ev.y, ['#fe2c55', '#ffd166', '#ffffff'], 12, 1.15);
        if (canvas) {
          canvas.classList.remove('is-hit');
          void canvas.offsetWidth;
          canvas.classList.add('is-hit');
        }
      } else if (ev.type === 'dying') {
        sfx.play('dying');
      } else if (ev.type === 'respawn') {
        sfx.play('respawn');
      } else if (ev.type === 'ghostBack') {
        sfx.play('ghostBack');
      } else if (ev.type === 'powerEnd') {
        sfx.play('powerEnd');
      }
    }
  }

  function updateEffects(dt) {
    if (!effects.length) return;
    const ms = Math.min(80, dt);
    for (const fx of effects) {
      fx.life -= ms;
      if (fx.kind === 'spark') {
        fx.x += fx.vx * ms;
        fx.y += fx.vy * ms;
        fx.vy += (fx.gravity || 0) * ms;
      } else {
        fx.x += (fx.vx || 0) * ms;
        fx.y += (fx.vy || 0) * ms;
      }
    }
    effects = effects.filter((fx) => fx.life > 0);
  }

  function formatScore(n) {
    return String(Math.max(0, Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }

  function syncHud() {
    if (!state) return;
    const collected = state.requiredTotal - state.requiredLeft;
    const powered = state.phase === 'playing' && state.time < state.poweredUntil;
    if (scoreEl) scoreEl.textContent = formatScore(state.score);
    if (progressEl) progressEl.textContent = `${collected} / ${state.requiredTotal}`;
    if (livesEl) {
      livesEl.textContent = '♥'.repeat(state.lives) + '♡'.repeat(Math.max(0, 3 - state.lives));
      livesEl.setAttribute('aria-label', `Жизни: ${state.lives}`);
    }
    if (powerEl) powerEl.hidden = !powered;
    if (powered && powerFill) {
      const left = Math.max(0, state.poweredUntil - state.time);
      powerFill.style.width = `${Math.round(clamp01(left / CAKE_POWER_MS) * 100)}%`;
    }
    modal.dataset.score = String(state.score);
    modal.dataset.lives = String(state.lives);
    modal.dataset.collected = String(collected);
    modal.dataset.total = String(state.requiredTotal);
    modal.dataset.powered = powered ? '1' : '0';
  }

  function startPlay() {
    clearIntroTimers();
    resetIntroVisuals();
    if (intro) intro.hidden = true;
    if (play) play.hidden = false;
    if (kicker) kicker.textContent = PLAY_COPY.kicker;
    if (title) title.textContent = PLAY_COPY.title;
    if (text) text.textContent = PLAY_COPY.text;
    if (result) result.hidden = true;
    if (pauseVeil) pauseVeil.hidden = true;
    state = createCakeState();
    effects = [];
    paused = false;
    swipe = null;
    setPhase('playing');
    powerWarnedFor = 0;
    syncPauseUi();
    setupCanvas();
    syncHud();
    sfx.play('start');
    draw(0);
    try {
      canvas.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
    lastTs = 0;
    if (isOpen && !raf) raf = requestAnimationFrame(loop);
  }

  function restartGame() {
    if (!isOpen) return;
    if (result) result.hidden = true;
    if (pauseVeil) pauseVeil.hidden = true;
    state = createCakeState();
    effects = [];
    paused = false;
    swipe = null;
    setPhase('playing');
    powerWarnedFor = 0;
    syncPauseUi();
    setupCanvas();
    syncHud();
    sfx.play('start');
    playMusic();
    draw(0);
    try {
      canvas.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
    lastTs = 0;
    if (!raf) raf = requestAnimationFrame(loop);
  }

  function finishGame(kind) {
    if (!state) return;
    setPhase(kind);
    paused = false;
    if (pauseVeil) pauseVeil.hidden = true;
    syncPauseUi();
    const collected = state.requiredTotal - state.requiredLeft;
    if (resultKicker) resultKicker.textContent = kind === 'won' ? 'Победа!' : 'В этот раз не вышло';
    if (resultTitle) resultTitle.textContent = kind === 'won' ? 'Все вкусняшки собраны!' : 'Тени догнали!';
    if (resultText) {
      resultText.textContent =
        kind === 'won'
          ? `Очки: ${formatScore(state.score)}. Тортик был вкусным!`
          : `Собрано ${collected} из ${state.requiredTotal}. Очки: ${formatScore(state.score)}. Можно попробовать ещё раз.`;
    }
    if (result) result.hidden = false;
    sfx.play(kind === 'won' ? 'win' : 'lost');
    try {
      againBtn?.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
  }

  function pauseGame() {
    if (phase !== 'playing' || paused) return;
    paused = true;
    pauseMusic();
    sfx.play('pause');
    setPhase('paused');
    syncPauseUi();
    try {
      resumeBtn?.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
  }

  function resumeGame() {
    if (phase !== 'paused' || !paused) return;
    paused = false;
    setPhase(state && state.phase === 'dying' ? 'dying' : 'playing');
    playMusic();
    sfx.play('resume');
    syncPauseUi();
    lastTs = 0;
    try {
      canvas.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
  }

  function togglePause() {
    if (phase === 'paused') resumeGame();
    else pauseGame();
  }

  function toggleMute() {
    sound.muted = !sound.muted;
    applySound({ unlock: !sound.muted });
  }

  function setSoundVolume(value) {
    const next = Number(value);
    sound.volume = Number.isFinite(next) ? clamp01(next / 100) : 0;
    if (sound.volume > 0 && sound.muted) sound.muted = false;
    applySound({ unlock: !sound.muted });
  }

  // ---------- Отрисовка на canvas ----------

  function drawSprite(url, cx, cy, targetW, targetH = null, alpha = 1) {
    const img = images.get(url);
    if (!img || !img.complete || !img.naturalWidth) return false;
    const h = targetH == null ? (targetW * img.naturalHeight) / img.naturalWidth : targetH;
    if (ctx.globalAlpha !== alpha) ctx.globalAlpha = alpha;
    ctx.drawImage(img, cx - targetW / 2, cy - h / 2, targetW, h);
    if (alpha !== 1) ctx.globalAlpha = 1;
    return true;
  }

  function drawWalls() {
    const c = ctx;
    // Тёмная заливка стен
    c.fillStyle = '#141433';
    for (let r = 0; r < CAKE_ROWS; r++) {
      for (let col = 0; col < CAKE_COLS; col++) {
        if (CAKE_MAZE[r][col] === '#') c.fillRect(col * CAKE_CELL, r * CAKE_CELL, CAKE_CELL + 0.5, CAKE_CELL + 0.5);
      }
    }
    // Неоновый контур только по границам стен с коридорами
    c.save();
    c.strokeStyle = '#8b76ff';
    c.lineWidth = 2;
    c.lineCap = 'round';
    c.shadowColor = 'rgba(124, 92, 255, 0.9)';
    c.shadowBlur = 7;
    c.beginPath();
    const inset = 1.5;
    for (let r = 0; r < CAKE_ROWS; r++) {
      for (let col = 0; col < CAKE_COLS; col++) {
        if (CAKE_MAZE[r][col] !== '#') continue;
        const x = col * CAKE_CELL;
        const y = r * CAKE_CELL;
        const openUp = r === 0 || CAKE_MAZE[r - 1]?.[col] !== '#';
        const openDown = r === CAKE_ROWS - 1 || CAKE_MAZE[r + 1]?.[col] !== '#';
        const openLeft = col === 0 || CAKE_MAZE[r][col - 1] !== '#';
        const openRight = col === CAKE_COLS - 1 || CAKE_MAZE[r][col + 1] !== '#';
        if (openUp) {
          c.moveTo(x + inset, y + inset);
          c.lineTo(x + CAKE_CELL - inset, y + inset);
        }
        if (openDown) {
          c.moveTo(x + inset, y + CAKE_CELL - inset);
          c.lineTo(x + CAKE_CELL - inset, y + CAKE_CELL - inset);
        }
        if (openLeft) {
          c.moveTo(x + inset, y + inset);
          c.lineTo(x + inset, y + CAKE_CELL - inset);
        }
        if (openRight) {
          c.moveTo(x + CAKE_CELL - inset, y + inset);
          c.lineTo(x + CAKE_CELL - inset, y + CAKE_CELL - inset);
        }
      }
    }
    c.stroke();
    c.restore();
  }

  function drawItems(t) {
    if (!state) return;
    for (const [cell, kind] of state.pellets) {
      const [r, c] = cell.split(',').map(Number);
      const x = c * CAKE_CELL + CAKE_CELL / 2;
      const y = r * CAKE_CELL + CAKE_CELL / 2;
      if (kind === 'pellet') {
        const pulse = 1 + Math.sin(t / 170 + r + c) * 0.12;
        const radius = 15 * pulse;
        const grad = ctx.createRadialGradient(x, y, 1, x, y, radius);
        grad.addColorStop(0, 'rgba(255, 230, 150, 0.55)');
        grad.addColorStop(1, 'rgba(255, 230, 150, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
        drawSprite(CAKE_EXTRA_URLS.pellet, x, y, 21 * pulse);
      } else {
        // Обычные точки — маленькие тортики (тот же спрайт торта, что и в пасхалке).
        drawSprite(CAKE_EXTRA_URLS.cake, x, y + 0.5, 13.5);
      }
    }
    for (const [cell, treat] of state.treats) {
      const [r, c] = cell.split(',').map(Number);
      const x = c * CAKE_CELL + CAKE_CELL / 2;
      const y = r * CAKE_CELL + CAKE_CELL / 2 + Math.sin(t / 260 + c * 0.7) * 1.4;
      const url = CAKE_EXTRA_URLS[treat];
      if (url) drawSprite(url, x, y, 23);
    }
  }

  function drawGhost(ghost, poweredLeft, t) {
    if (!ghost || ghost.mode === 'eaten') return;
    const pos = cakePosition(ghost);
    const x = pos.x * CAKE_CELL + CAKE_CELL / 2;
    const y = pos.y * CAKE_CELL + CAKE_CELL / 2 + Math.sin(t / 190 + ghost.id * 1.7) * 1.1;
    const waiting = ghost.mode === 'waiting';
    const frightened = ghost.mode === 'frightened';
    const blink = frightened && poweredLeft < 1700 && Math.floor(poweredLeft / 170) % 2 === 0;
    const frame = waiting ? 'sleep' : frightened ? (blink ? 'dizzy' : 'scared') : 'neutral';
    const urls = CAKE_GHOST_URLS[ghost.id] || CAKE_GHOST_URLS[0];
    const url = urls[frame] || urls.neutral;
    ctx.save();
    // Мягкое свечение по контуру: тёмные волосы не теряются на тёмном лабиринте.
    ctx.shadowColor = waiting
      ? 'rgba(190, 200, 255, 0.25)'
      : frightened
        ? 'rgba(120, 225, 255, 0.85)'
        : 'rgba(190, 205, 255, 0.72)';
    ctx.shadowBlur = waiting ? 3 : 6;
    drawSprite(url, x, y - 2, 31, null, waiting ? 0.42 : 1);
    ctx.restore();
  }

  function drawPlayer(t) {
    if (!state) return;
    const p = state.player;
    const pos = cakePosition(p);
    const x = pos.x * CAKE_CELL + CAKE_CELL / 2;
    const y = pos.y * CAKE_CELL + CAKE_CELL / 2;
    const hurt = state.phase === 'dying' || state.phase === 'lost';
    const poweredNow = state.poweredUntil > state.time;

    if (!hurt) {
      const poweredLeft = state.poweredUntil - state.time;
      if (poweredLeft > 0) {
        const pulse = 1 + Math.sin(t / 120) * 0.1;
        const radius = (25 + Math.sin(t / 90) * 2) * pulse;
        const grad = ctx.createRadialGradient(x, y, 4, x, y, radius);
        grad.addColorStop(0, 'rgba(120, 225, 255, 0.65)');
        grad.addColorStop(0.55, 'rgba(80, 155, 255, 0.3)');
        grad.addColorStop(1, 'rgba(80, 155, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    if (hurt) {
      drawSprite(CAKE_EXTRA_URLS.dead, x, y, CAKE_CELL * 1.5);
    } else {
      const vertical = p.dir === 'up' || p.dir === 'down';
      const facing = p.dir === 'left' ? 'left' : 'right';
      const moving = p.nr !== null;
      const frame =
        state.phase === 'won' ? 0 : moving || poweredNow ? Math.floor(t / (poweredNow ? 58 : 72)) % FRAME_COUNT : 0;
      if (vertical) {
        // Вверх/вниз — повёрнутый кадр «вправо»: собственные кадры up/down из листа
        // выглядят перекошенными, а поворот бокового кадра смотрится аккуратно.
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.dir === 'up' ? -Math.PI / 2 : Math.PI / 2);
        drawSprite(CAKE_FRAME_URLS.right[frame], 0, 0, CAKE_CELL * 1.5);
        ctx.restore();
      } else {
        drawSprite(CAKE_FRAME_URLS[facing][frame], x, y, CAKE_CELL * 1.5);
      }
    }
    ctx.restore();
  }

  function drawEffects() {
    for (const fx of effects) {
      const k = clamp01(fx.life / fx.max);
      if (fx.kind === 'spark') {
        ctx.globalAlpha = k;
        ctx.fillStyle = fx.color;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.size * (0.55 + k * 0.6), 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.kind === 'popup') {
        ctx.globalAlpha = Math.min(1, k * 1.8);
        ctx.font = '800 12px Manrope, "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(8, 8, 18, 0.85)';
        ctx.fillStyle = fx.color;
        ctx.strokeText(fx.text, fx.x, fx.y);
        ctx.fillText(fx.text, fx.x, fx.y);
      }
    }
    ctx.globalAlpha = 1;
  }

  function draw(t = 0) {
    if (!ctx) return;
    ctx.clearRect(0, 0, BOARD, BOARD);
    const bg = ctx.createRadialGradient(BOARD / 2, BOARD / 2, 30, BOARD / 2, BOARD / 2, BOARD * 0.74);
    bg.addColorStop(0, '#161632');
    bg.addColorStop(1, '#090914');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, BOARD, BOARD);
    drawWalls();
    if (!state) return;
    drawItems(t);
    const poweredLeft = Math.max(0, state.poweredUntil - state.time);
    for (const ghost of state.ghosts) drawGhost(ghost, poweredLeft, t);
    drawPlayer(t);
    drawEffects();
    if (phase === 'paused') {
      ctx.fillStyle = 'rgba(7, 7, 16, 0.38)';
      ctx.fillRect(0, 0, BOARD, BOARD);
    }
  }

  function loop(ts) {
    raf = 0;
    if (!isOpen) return;
    const dt = lastTs ? Math.min(80, Math.max(0, ts - lastTs)) : 16;
    lastTs = ts;

    if (state && !paused && (phase === 'playing' || phase === 'dying')) {
      const wasDying = state.phase === 'dying';
      const events = stepCakeGame(state, dt);
      handleEvents(events);
      if (state.poweredUntil && state.poweredUntil !== powerWarnedFor) {
        const poweredLeft = state.poweredUntil - state.time;
        if (poweredLeft > 0 && poweredLeft <= 1800) {
          powerWarnedFor = state.poweredUntil;
          sfx.play('powerWarn');
        }
      }
      if (state.phase === 'won') finishGame('won');
      else if (state.phase === 'lost') finishGame('lost');
      else if (state.phase === 'dying') setPhase('dying');
      else if (wasDying && state.phase === 'playing') setPhase('playing');
    }

    if (state) {
      if (!paused) updateEffects(dt);
      draw(phase === 'paused' ? playTime() : state.time);
      syncHud();
    }

    if (isOpen && (phase === 'playing' || phase === 'dying' || phase === 'paused' || phase === 'won' || phase === 'lost')) {
      raf = requestAnimationFrame(loop);
    }
  }

  // ---------- Открытие и закрытие ----------

  function open() {
    if (isOpen || document.body.dataset.screen !== 'landing') return;
    isOpen = true;
    lastFocus = document.activeElement;
    lastTs = 0;
    state = null;
    paused = false;
    effects = [];
    swipe = null;
    modal.hidden = false;
    document.body.classList.add('cake-open');
    sfx.unlock();
    preload();
    playMusic();
    syncPauseUi();
    startIntro();
    try {
      closeBtn?.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
  }

  function close(focusBack = true) {
    if (!isOpen) return;
    isOpen = false;
    resetMusic();
    clearIntroTimers();
    stopLoop();
    state = null;
    paused = false;
    effects = [];
    swipe = null;
    modal.hidden = true;
    document.body.classList.remove('cake-open');
    if (intro) intro.hidden = false;
    if (play) play.hidden = true;
    if (result) result.hidden = true;
    if (pauseVeil) pauseVeil.hidden = true;
    if (stage) stage.classList.remove('is-entering', 'is-chomping', 'is-eaten', 'is-second-bite');
    if (crumbsHost) crumbsHost.replaceChildren();
    if (heroImg) heroImg.src = CAKE_FRAME_URLS.right[0];
    setPhase('closed');
    if (focusBack && document.body.dataset.screen === 'landing') {
      const target = lastFocus && lastFocus.isConnected && typeof lastFocus.focus === 'function' ? lastFocus : cakeBtn;
      try {
        target.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    }
  }

  // ---------- События ----------

  syncSoundUi();
  cakeBtn.addEventListener('click', open);
  if (eggRoot) {
    eggRoot.addEventListener('animationend', (e) => {
      if (e.animationName === 'cakeEggPop') eggRoot.classList.remove('is-pop');
    });
  }
  closeBtn?.addEventListener('click', () => close());
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
  againBtn?.addEventListener('click', restartGame);
  doneBtn?.addEventListener('click', () => close());
  pauseBtn?.addEventListener('click', togglePause);
  resumeBtn?.addEventListener('click', resumeGame);
  muteBtn?.addEventListener('click', toggleMute);
  volumeRange?.addEventListener('input', () => setSoundVolume(volumeRange.value));
  volumeRange?.addEventListener('pointerup', () => {
    // После перетаскивания мышью/пальцем возвращаем управление стрелками игре.
    if (document.activeElement === volumeRange) volumeRange.blur();
  });
  dpad?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cake-dir]');
    if (!btn) return;
    e.preventDefault();
    setDirection(btn.dataset.cakeDir);
  });
  for (const btn of dpad ? dpad.querySelectorAll('[data-cake-dir]') : []) {
    btn.addEventListener('pointerdown', (e) => {
      // На тач-устройствах реагируем сразу, не дожидаясь click.
      if (e.pointerType === 'mouse') return;
      e.preventDefault();
      setDirection(btn.dataset.cakeDir);
    });
  }

  // Свайпы по полю
  canvas.addEventListener('pointerdown', (e) => {
    if (!isOpen || (e.pointerType === 'mouse' && e.button !== 0)) return;
    swipe = { x: e.clientX, y: e.clientY, id: e.pointerId };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* без захвата свайп тоже работает */
    }
    try {
      canvas.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!swipe || swipe.id !== e.pointerId) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    swipe = null;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* захват уже снят */
    }
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
    if (Math.abs(dx) >= Math.abs(dy)) setDirection(dx > 0 ? 'right' : 'left');
    else setDirection(dy > 0 ? 'down' : 'up');
  });
  canvas.addEventListener('pointercancel', () => {
    swipe = null;
  });

  function focusableItems() {
    return [...modal.querySelectorAll('button, canvas[tabindex], [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(
      (el) => !el.disabled && !el.hidden && el.offsetParent !== null && !el.closest('[hidden]'),
    );
  }

  function onKeyDown(e) {
    if (!isOpen) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key;
    if (key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (key === 'Tab') {
      const items = focusableItems();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !modal.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !modal.contains(active))) {
        e.preventDefault();
        first.focus();
      }
      return;
    }
    const targetTag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
    if (
      (targetTag === 'input' || targetTag === 'textarea' || targetTag === 'select') &&
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', ' '].includes(key)
    ) {
      return;
    }
    if (phase === 'intro') return;
    if (phase === 'won' || phase === 'lost') {
      // На экране результата работают кнопки; P или Enter пусть не мешают.
      return;
    }
    if ((key === ' ' || key === 'Spacebar') && targetTag === 'button') return;
    const dir = KEY_DIRS[key] || KEY_DIRS[String(key).toLowerCase()];
    if (dir) {
      e.preventDefault();
      e.stopPropagation();
      if (phase === 'paused') return;
      setDirection(dir);
      return;
    }
    if (key === 'p' || key === 'P' || key === 'з' || key === 'З') {
      e.preventDefault();
      togglePause();
      return;
    }
    if (key === ' ' || key === 'Spacebar') {
      e.preventDefault();
      togglePause();
    }
  }
  window.addEventListener('keydown', onKeyDown, true);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && isOpen && phase === 'playing') pauseGame();
  });

  // ---------- Отладочные хуки для автотестов (в UI не светятся) ----------

  function debugSnapshot() {
    if (!state) return null;
    const p = state.player;
    const pp = cakePosition(p);
    const poweredLeft = Math.max(0, state.poweredUntil - state.time);
    return {
      open: isOpen,
      phase,
      gamePhase: state.phase,
      time: state.time,
      score: state.score,
      lives: state.lives,
      requiredLeft: state.requiredLeft,
      requiredTotal: state.requiredTotal,
      collected: state.requiredTotal - state.requiredLeft,
      treatsLeft: state.treatsLeft,
      powered: poweredLeft > 0,
      poweredLeft,
      player: { r: p.r, c: p.c, nr: p.nr, nc: p.nc, t: p.t, x: pp.x, y: pp.y, dir: p.dir, want: p.want },
      ghosts: state.ghosts.map((g) => {
        const gp = cakePosition(g);
        return { id: g.id, r: g.r, c: g.c, x: gp.x, y: gp.y, mode: g.mode, dir: g.dir };
      }),
      effects: effects.length,
    };
  }

  function debugTargetCell() {
    const p = state.player;
    if (p.nr !== null && p.nc !== null) return { r: p.nr, c: p.nc };
    for (const dir of [p.want, p.dir, ...CAKE_DIR_ORDER]) {
      if (dir && cakeCanMove(p.r, p.c, dir)) return cakeNextTile(p.r, p.c, dir);
    }
    return null;
  }

  function debugAlmostWin() {
    if (!state || phase !== 'playing' || state.phase !== 'playing') return false;
    const target = debugTargetCell();
    if (!target) return false;
    state.pellets = new Map([[`${target.r},${target.c}`, 'dot']]);
    state.treats = new Map();
    state.requiredLeft = 1;
    state.treatsLeft = 0;
    return true;
  }

  function debugCatchPlayer() {
    if (!state || phase !== 'playing' || state.phase !== 'playing') return false;
    state.lives = 1;
    state.poweredUntil = 0;
    state.combo = 0;
    const g = state.ghosts[0];
    const p = state.player;
    // Ставим тень точно в текущую точку персонажа, даже если он на середине клетки.
    g.r = p.r;
    g.c = p.c;
    g.nr = p.nr;
    g.nc = p.nc;
    g.t = p.t;
    g.dir = p.dir;
    g.mode = 'roam';
    return true;
  }

  function debugAudio() {
    return {
      src: musicEl ? musicEl.getAttribute('src') || '' : '',
      paused: musicEl ? musicEl.paused : null,
      currentTime: musicEl ? Math.round(musicEl.currentTime * 100) / 100 : null,
      duration: musicEl && Number.isFinite(musicEl.duration) ? Math.round(musicEl.duration * 10) / 10 : 0,
      volume: musicEl ? Math.round(musicEl.volume * 100) / 100 : null,
      muted: musicEl ? musicEl.muted : null,
      loop: musicEl ? musicEl.loop : null,
      readyState: musicEl ? musicEl.readyState : null,
      volumeInput: volumeRange ? Number(volumeRange.value) : null,
      volumeText: volumeValue ? volumeValue.textContent : '',
      mutedState: !!sound.muted,
      storedVolume: sound.volume,
      sfx: sfx.stats,
    };
  }

  function debugCatchGhost() {
    if (!state || phase !== 'playing' || state.phase !== 'playing') return false;
    state.poweredUntil = Math.max(state.poweredUntil, state.time + 3000);
    state.combo = 0;
    for (const gh of state.ghosts) {
      if (gh.mode === 'roam') gh.mode = 'frightened';
    }
    let ghost = state.ghosts.find((gh) => gh.mode === 'frightened');
    if (!ghost) {
      ghost = state.ghosts[0];
      ghost.mode = 'frightened';
    }
    const p = state.player;
    // Копируем и отрезок пути персонажа, иначе на ходу тень окажется не в той же точке.
    ghost.r = p.r;
    ghost.c = p.c;
    ghost.nr = p.nr;
    ghost.nc = p.nc;
    ghost.t = p.t;
    ghost.dir = p.dir;
    return true;
  }

  return {
    open,
    close,
    isOpen: () => isOpen,
    isPlaying: () => phase === 'playing' || phase === 'dying' || phase === 'paused',
    _debug: {
      state: debugSnapshot,
      audio: debugAudio,
      almostWin: debugAlmostWin,
      catchPlayer: debugCatchPlayer,
      catchGhost: debugCatchGhost,
    },
  };
}
