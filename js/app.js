// Точка входа: лендинг, загрузка файлов, просмотр recap.

import { parseExport, datasetSummary } from './parser.js';
import { readZip } from './zip.js';
import { computeStats, availableYears } from './stats.js';
import { buildSlides } from './slides.js';
import { buildDemoFiles } from './demo.js';
import { createConfetti } from './confetti.js';
import { downloadShareCard, shareRecap } from './share.js';
import { fmtNum, safeTikTokUrl, initialOf, truncate } from './format.js';
import { getVideoInfo, getCreatorAvatar, forgetAvatar } from './tiktok.js';
import { createMusicPlayer } from './music.js';
import { createEasterEgg } from './easter.js';
import { createCaptcha } from './captcha.js';
import { createCakeGame } from './cake.js';

const SITE_URL = 'https://cherebuhh.github.io/tiktok-recap-2026/';
const $ = (id) => document.getElementById(id);
const MAX_JSON_BYTES = 150 * 1024 * 1024;

class UserError extends Error {}

const state = {
  slides: [],
  index: 0,
  stats: null,
  meta: { demo: false, username: '' },
  busy: false,
  videoOpen: false,
  videoTrigger: null,
  videoMeta: null,
  videoToken: 0,
  videoRetry: 0,
  videoSources: [],
  videoSourceIndex: 0,
  videoPoster: '',
};

let toastTimer = 0;
let confettiTimer = 0;
let confetti = null;
let easterEgg = null;
let captcha = null;
let cakeGame = null;
let soundPanelOpen = false;

// Кэш обещаний по публичным ссылкам, чтобы не дёргать сервис повторно при перелистывании
const videoInfoPromises = new Map();

function loadVideoInfo(url, opts = {}) {
  const key = url;
  if (!opts.fresh && videoInfoPromises.has(key)) return videoInfoPromises.get(key);
  const p = getVideoInfo(url, opts).catch((err) => {
    if (videoInfoPromises.get(key) === p) videoInfoPromises.delete(key);
    throw err;
  });
  videoInfoPromises.set(key, p);
  return p;
}

const music = createMusicPlayer({ onChange: () => syncSoundUi() });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nextPaint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

function hexToRgba(hex, a) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return `rgba(255,255,255,${a})`;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})`;
}

// ---------- Экраны и оверлеи ----------

function showScreen(name) {
  if (name !== 'recap') {
    closeVideo();
    setSoundPanel(false);
    music.stop();
  }
  if (easterEgg) easterEgg.close();
  if (captcha) captcha.close();
  if (cakeGame) cakeGame.close(false);
  const egg = $('egg');
  if (egg) egg.hidden = name !== 'landing';
  const cakeEgg = $('cakeEgg');
  if (cakeEgg) cakeEgg.hidden = name !== 'landing';
  document.body.dataset.screen = name;
  document.documentElement.classList.toggle('is-recap', name === 'recap');
  $('landing').hidden = name !== 'landing';
  $('recap').hidden = name !== 'recap';
  $('loader').hidden = name !== 'loading';
  $('topbar').hidden = name !== 'landing';
  $('siteFooter').hidden = name !== 'landing';
  if (name !== 'recap') {
    if (confetti) confetti.clear();
    clearTimeout(confettiTimer);
  }
}

function setLoaderText(text) {
  const el = $('loaderText');
  if (el) el.textContent = text;
}

function showError(message) {
  const box = $('errorBox');
  $('errorText').textContent = message;
  box.hidden = false;
  box.classList.remove('shake');
  // перезапуск анимации
  void box.offsetWidth;
  box.classList.add('shake');
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function clearError() {
  $('errorBox').hidden = true;
}

function toast(message, ms = 3400) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

// ---------- Музыка recap ----------

function syncSoundUi() {
  const btn = $('soundBtn');
  if (!btn) return;
  const range = $('soundRange');
  const vol = $('soundVol');
  const muteBtn = $('muteBtn');
  const muteIco = $('muteIco');
  const muteLabel = $('muteLabel');
  const pct = Math.round(music.getVolume() * 100);
  const muted = music.isMuted();
  if (range && document.activeElement !== range) range.value = String(pct);
  if (vol) vol.textContent = `${pct}%`;
  btn.classList.toggle('is-muted', muted);
  btn.classList.toggle('is-open', soundPanelOpen);
  btn.setAttribute('aria-expanded', soundPanelOpen ? 'true' : 'false');
  btn.title = muted ? 'Музыка выключена (M)' : 'Музыка (M)';
  btn.setAttribute('aria-label', muted ? 'Музыка выключена — открыть настройки звука' : 'Музыка и громкость');
  if (muteBtn) {
    muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    muteBtn.title = muted ? 'Включить музыку (M)' : 'Выключить музыку (M)';
  }
  if (muteIco) muteIco.textContent = muted ? '🔇' : '🔊';
  if (muteLabel) muteLabel.textContent = muted ? 'Включить музыку' : 'Выключить музыку';
}

function setSoundPanel(open) {
  soundPanelOpen = !!open;
  const panel = $('soundPanel');
  if (panel) panel.hidden = !soundPanelOpen;
  syncSoundUi();
}

// ---------- Видео из истории: обложки, аватарки, плеер ----------

function setVideoLoading(kind) {
  const loader = $('videoLoader');
  const err = $('videoError');
  const player = $('videoPlayer');
  if (loader) loader.hidden = kind !== 'loading';
  if (err) err.hidden = kind !== 'error';
  if (player) player.hidden = kind !== 'video';
}

function showVideoError(kind) {
  const err = $('videoError');
  const title = $('videoErrorTitle');
  const text = $('videoErrorText');
  const retry = $('videoRetry');
  const unavailable = kind === 'unavailable';
  if (title) title.textContent = unavailable ? 'Видео удалено или недоступно 😔' : 'Не получилось загрузить видео 😔';
  if (text) {
    text.textContent = unavailable
      ? 'Автор удалил этот ролик или скрыл его — поэтому его нельзя показать. Ссылка на TikTok осталась ниже.'
      : 'Сервис-загрузчик не смог отдать ролик. Можно попробовать ещё раз или открыть видео в TikTok по ссылке ниже.';
  }
  if (retry) retry.hidden = unavailable;
  const loader = $('videoLoader');
  const player = $('videoPlayer');
  if (loader) loader.hidden = true;
  if (player) player.hidden = true;
  if (err) err.hidden = false;
}

function tryNextVideoSource(token) {
  if (!state.videoOpen || token !== state.videoToken) return false;
  const video = $('videoPlayer');
  while (state.videoSourceIndex < state.videoSources.length) {
    const src = state.videoSources[state.videoSourceIndex++];
    if (!src) continue;
    try {
      video.pause();
    } catch {
      /* ignore */
    }
    video.removeAttribute('src');
    try {
      video.load();
    } catch {
      /* ignore */
    }
    if (state.videoPoster) video.poster = state.videoPoster;
    else video.removeAttribute('poster');
    video.src = src;
    setVideoLoading('video');
    try {
      video.load();
    } catch {
      /* ignore */
    }
    try {
      const p = video.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      /* если автозапуск не сработал, остаются нативные контролы */
    }
    return true;
  }
  return false;
}

async function startVideoPlayback({ fresh = false } = {}) {
  const meta = state.videoMeta;
  if (!meta) return;
  const token = ++state.videoToken;
  const loaderText = $('videoLoaderText');
  if (loaderText) loaderText.textContent = fresh ? 'Обновляем ссылку на видео…' : 'Загружаем видео через сервис…';
  // Снимаем старый источник, чтобы его ошибки не сработали посреди нового запроса
  const player = $('videoPlayer');
  if (player) {
    try {
      player.pause();
    } catch {
      /* ignore */
    }
    player.removeAttribute('src');
    try {
      player.load();
    } catch {
      /* ignore */
    }
  }
  setVideoLoading('loading');

  let info;
  try {
    info = await loadVideoInfo(meta.url, { fresh });
  } catch (err) {
    if (!state.videoOpen || token !== state.videoToken) return;
    // Сервис не смог разобрать ролик: обычно это значит, что видео удалено или скрыто
    showVideoError(err && err.unavailable ? 'unavailable' : 'failed');
    return;
  }
  if (!state.videoOpen || token !== state.videoToken || !info) return;

  // Если карточка ещё не успела получить автора и название — дозаполняем шапку окна
  if (info.author && !meta.author) {
    meta.author = info.author;
    const authorEl = $('videoAuthor');
    if (authorEl) authorEl.textContent = `@${info.author}`;
  }
  if (info.title && !meta.title) {
    meta.title = info.title;
    const titleEl = $('videoTitle');
    if (titleEl) {
      titleEl.textContent = info.title;
      titleEl.hidden = false;
    }
  }

  // Сначала видео отдаёт зеркало tikwm.com (сервис сам скачивает ролик у TikTok),
  // и только если оно не сработало — прямая ссылка из ответа API.
  const sources = [];
  if (info.mirror) sources.push(info.mirror);
  if (info.play && info.play !== info.mirror) sources.push(info.play);
  if (!sources.length) {
    showVideoError('unavailable');
    return;
  }
  state.videoSources = sources;
  state.videoSourceIndex = 0;
  state.videoPoster = info.cover || '';
  if (!tryNextVideoSource(token)) showVideoError('failed');
}

function openVideo({ url, label, author, title, trigger }) {
  if (!url) return;
  if (state.videoOpen) closeVideo();
  const modal = $('videoModal');
  const video = $('videoPlayer');
  state.videoOpen = true;
  state.videoTrigger = trigger || null;
  state.videoMeta = { url, label: label || 'Видео', author: author || '', title: title || '' };
  state.videoRetry = 0;
  state.videoSources = [];
  state.videoSourceIndex = 0;
  state.videoPoster = '';
  const videoErr = $('videoError');
  if (videoErr) videoErr.hidden = true;

  $('videoLabel').textContent = state.videoMeta.label;
  $('videoAuthor').textContent = author ? `@${author}` : '';
  const titleEl = $('videoTitle');
  titleEl.textContent = title || '';
  titleEl.hidden = !title;
  $('videoOpenLink').href = url;

  try {
    video.pause();
  } catch {
    /* ignore */
  }
  video.removeAttribute('src');
  video.removeAttribute('poster');
  try {
    video.load();
  } catch {
    /* ignore */
  }
  setVideoLoading('loading');
  setSoundPanel(false);
  modal.hidden = false;
  music.duck(true);
  const closeBtn = $('videoClose');
  if (closeBtn) closeBtn.focus({ preventScroll: true });
  startVideoPlayback();
}

function closeVideo() {
  if (!state.videoOpen) return;
  const modal = $('videoModal');
  const video = $('videoPlayer');
  state.videoOpen = false;
  state.videoMeta = null;
  state.videoToken++;
  state.videoSources = [];
  state.videoSourceIndex = 0;
  state.videoPoster = '';
  try {
    video.pause();
  } catch {
    /* ignore */
  }
  video.removeAttribute('src');
  video.removeAttribute('poster');
  try {
    video.load();
  } catch {
    /* ignore */
  }
  setVideoLoading('loading');
  modal.hidden = true;
  music.duck(false);
  const trg = state.videoTrigger;
  state.videoTrigger = null;
  if (trg && trg.isConnected && typeof trg.focus === 'function') trg.focus({ preventScroll: true });
}

function handleVideoError() {
  if (!state.videoOpen || !state.videoMeta) return;
  const video = $('videoPlayer');
  if (!video.getAttribute('src')) return;
  // Сначала пробуем следующий источник (зеркало → прямая ссылка), потом один раз обновляем данные
  if (tryNextVideoSource(state.videoToken)) return;
  if (state.videoRetry < 1) {
    state.videoRetry++;
    startVideoPlayback({ fresh: true });
  } else {
    showVideoError('failed');
  }
}

function setImgReady(img, url, onError) {
  if (!img || !url) return;
  img.hidden = true;
  img.loading = 'eager';
  img.onload = () => {
    img.hidden = false;
  };
  img.onerror = () => {
    img.hidden = true;
    if (onError) onError();
  };
  img.src = url;
}

async function hydrateCreatorAvatar(img, name, link) {
  if (!img.isConnected || img.dataset.loading === '1') return;
  img.dataset.loading = '1';
  try {
    const url = await getCreatorAvatar(name, link);
    if (!img.isConnected) return;
    setImgReady(img, url, () => {
      delete img.dataset.loading;
      forgetAvatar(name);
    });
  } catch {
    // Сервис недоступен — остаётся градиент с буквой; при следующем заходе попробуем снова
    delete img.dataset.loading;
  }
}

function fillWatchAuthor(authorEl, name, avatarUrl) {
  if (!authorEl || !name) return;
  authorEl.textContent = '';
  const ava = document.createElement('span');
  ava.className = 'tl-ava';
  ava.setAttribute('aria-hidden', 'true');
  const fb = document.createElement('span');
  fb.className = 'tl-ava-fb';
  fb.textContent = initialOf(name);
  ava.append(fb);
  if (avatarUrl) {
    const img = document.createElement('img');
    img.className = 'tl-ava-img';
    img.alt = '';
    img.decoding = 'async';
    img.hidden = true;
    ava.append(img);
    setImgReady(img, avatarUrl);
  }
  authorEl.append(ava, document.createTextNode(`@${name}`));
  authorEl.hidden = false;
}

function applyWatchInfo(card, info) {
  const cover = card.querySelector('.tl-cover');
  if (cover && info.cover) setImgReady(cover, info.cover);

  // Автор и название: в реальном экспорте история хранит только дату и ссылку,
  // поэтому подставляем их из ответа tikwm, когда они пришли.
  const authorEl = card.querySelector('[data-tl-author]');
  if (authorEl && authorEl.hidden && info.author) {
    fillWatchAuthor(authorEl, info.author, info.avatar);
  } else {
    const ava = card.querySelector('.tl-ava-img');
    if (ava && info.avatar && ava.hidden && !ava.getAttribute('src')) setImgReady(ava, info.avatar);
  }

  const titleEl = card.querySelector('[data-tl-title]');
  if (titleEl && info.title && titleEl.classList.contains('tl-title--muted')) {
    titleEl.textContent = truncate(info.title, 96);
    titleEl.classList.remove('tl-title--muted');
  }

  const playBtn = card.querySelector('[data-action="play-video"]');
  if (playBtn) {
    if (info.author && !playBtn.dataset.mediaAuthor) playBtn.dataset.mediaAuthor = info.author;
    if (info.title && !playBtn.dataset.mediaTitle) playBtn.dataset.mediaTitle = info.title;
    const label = playBtn.dataset.mediaLabel || 'Видео';
    const author = playBtn.dataset.mediaAuthor || '';
    playBtn.setAttribute('aria-label', `Смотреть: ${label.toLowerCase()}${author ? ` — @${author}` : ''}`);
  }
}

function markWatchFailed(card, unavailable) {
  const titleEl = card.querySelector('[data-tl-title]');
  if (titleEl && titleEl.classList.contains('tl-title--muted')) {
    titleEl.textContent = unavailable ? 'Видео удалено или недоступно' : 'Не удалось загрузить видео';
  }
}

async function hydrateWatchCard(card) {
  if (!card.isConnected || card.dataset.loading === '1') return;
  const url = safeTikTokUrl(card.dataset.watchUrl);
  if (!url) return;
  card.dataset.loading = '1';
  // Сервис иногда отвечает о недоступном ролике ~10 секунд — подсказываем, что загрузка идёт
  const slowHint = setTimeout(() => {
    if (!card.isConnected) return;
    const titleEl = card.querySelector('[data-tl-title]');
    if (titleEl && titleEl.classList.contains('tl-title--muted')) {
      titleEl.textContent = 'Видео загружается дольше обычного…';
    }
  }, 4500);
  try {
    const info = await loadVideoInfo(url);
    if (!card.isConnected) return;
    applyWatchInfo(card, info);
  } catch (err) {
    // Заглушка с кнопкой, понятная подпись и ссылка на TikTok остаются
    if (card.isConnected) markWatchFailed(card, !!(err && err.unavailable));
    delete card.dataset.loading;
  } finally {
    clearTimeout(slowHint);
  }
}

function hydrateSlide(root, slide) {
  if (slide.id === 'creators') {
    root.querySelectorAll('.c-ava-img[data-avatar-link]').forEach((img) => {
      const link = safeTikTokUrl(img.dataset.avatarLink);
      const name = img.dataset.avatarName || '';
      if (link && name) hydrateCreatorAvatar(img, name, link);
    });
  }
  // Первое/последнее видео и пересмотры: обложка, автор, название
  root.querySelectorAll('.tl-card[data-watch-url]').forEach((card) => hydrateWatchCard(card));
}

// ---------- Загрузка и разбор файлов ----------

function friendlyReadError(err) {
  return (err && err.message) || 'не удалось прочитать файл';
}

async function handleFiles(fileList) {
  const files = [...(fileList || [])];
  if (!files.length || state.busy) return;
  state.busy = true;
  clearError();
  showScreen('loading');
  setLoaderText('Читаем файлы…');
  await nextPaint();
  const started = performance.now();

  const inputs = [];
  const notes = [];
  try {
    for (const file of files) {
      const name = file.name || 'file';
      const lower = name.toLowerCase();
      if (lower.endsWith('.zip')) {
        setLoaderText('Распаковываем архив…');
        await nextPaint();
        try {
          const buf = await file.arrayBuffer();
          const zf = await readZip(buf);
          inputs.push(...zf);
        } catch (err) {
          notes.push(`${name}: ${friendlyReadError(err)}`);
        }
      } else if (lower.endsWith('.json')) {
        if (file.size > MAX_JSON_BYTES) {
          notes.push(`${name}: файл больше 150 МБ — пропущен`);
          continue;
        }
        inputs.push({ name, text: await file.text() });
      } else if (lower.endsWith('.txt')) {
        notes.push(`${name}: TXT не поддерживается — нужен экспорт в формате JSON`);
      } else {
        notes.push(`${name}: поддерживаются только .json и .zip`);
      }
    }

    if (!inputs.length) {
      const detail = notes.slice(0, 3).join('\n');
      throw new UserError(
        detail
          ? `Не удалось прочитать файлы.\n${detail}`
          : 'Выбери JSON-файл или ZIP-архив с экспортом данных TikTok.',
      );
    }

    setLoaderText('Считаем просмотры…');
    await nextPaint();
    const ds = parseExport(inputs);
    const summary = datasetSummary(ds);

    if (!ds.watches.length) {
      let msg = 'В этих файлах не нашлось истории просмотров TikTok.';
      if (ds.problems.length) msg += `\nНе удалось прочитать: ${ds.problems.slice(0, 2).join('; ')}.`;
      msg += '\nНужен экспорт в формате JSON: video_browsing_history.json, user_data_tiktok.json или весь архив целиком.';
      if (summary.likes || summary.searches) {
        msg += ' Лайки и поиски нашлись, но для recap нужна именно история просмотров.';
      }
      throw new UserError(msg);
    }

    setLoaderText('Собираем recap…');
    await nextPaint();
    const years = availableYears(ds);
    const year = years.includes(2026) ? 2026 : years[0];
    const stats = computeStats(ds, year);
    if (!stats) throw new UserError('Не получилось посчитать статистику за выбранный год.');

    await sleep(Math.max(0, 550 - (performance.now() - started)));
    openRecap({ stats, demo: false, username: ds.username || '' });
    if (year !== 2026) {
      toast(`В данных нет 2026 года — показываем recap за ${year} год`, 6000);
    } else if (notes.length) {
      toast(notes[0], 5000);
    }
  } catch (err) {
    console.error(err);
    showScreen('landing');
    showError(err instanceof UserError ? err.message : 'Что-то пошло не так при чтении файлов. Попробуй ещё раз или загрузи другой файл.');
  } finally {
    state.busy = false;
  }
}

async function runDemo() {
  if (state.busy) return;
  state.busy = true;
  clearError();
  showScreen('loading');
  setLoaderText('Генерируем демо-данные…');
  await nextPaint();
  const started = performance.now();
  try {
    const files = buildDemoFiles();
    setLoaderText('Считаем просмотры…');
    await nextPaint();
    const ds = parseExport(files);
    const stats = computeStats(ds, 2026);
    if (!stats) throw new Error('demo stats are empty');
    await sleep(Math.max(0, 500 - (performance.now() - started)));
    openRecap({ stats, demo: true, username: ds.username || '' });
  } catch (err) {
    console.error(err);
    showScreen('landing');
    showError('Не получилось запустить демо. Обнови страницу и попробуй ещё раз.');
  } finally {
    state.busy = false;
  }
}

// ---------- Recap ----------

function cardOpts() {
  return { username: state.meta.username, siteUrl: SITE_URL, demo: state.meta.demo };
}

function buildSegments() {
  const host = $('segments');
  host.innerHTML = state.slides
    .map(
      (s, i) =>
        `<button class="seg" type="button" data-index="${i}" aria-label="Слайд ${i + 1} из ${state.slides.length}: ${s.id}"><i></i></button>`,
    )
    .join('');
}

function updateSegments() {
  const segs = $('segments').children;
  for (let i = 0; i < segs.length; i++) {
    segs[i].classList.toggle('done', i < state.index);
    segs[i].classList.toggle('active', i === state.index);
    if (i === state.index) segs[i].setAttribute('aria-current', 'step');
    else segs[i].removeAttribute('aria-current');
  }
}

function animateCounters(root) {
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.querySelectorAll('.count[data-count]').forEach((el) => {
    const target = Number(el.dataset.count) || 0;
    if (reduced || target <= 0) {
      el.textContent = fmtNum(target);
      return;
    }
    const dur = 1200;
    const delay = 260;
    const start = performance.now() + delay;
    const tick = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / dur));
      const eased = 1 - Math.pow(1 - t, 4);
      el.textContent = fmtNum(target * eased);
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

function renderSlide(index, dir = 1) {
  const slide = state.slides[index];
  if (!slide) return;
  const host = $('slides');
  host.innerHTML = '';
  const el = document.createElement('article');
  el.className = `slide slide--${slide.id} ${dir >= 0 ? 'slide--from-right' : 'slide--from-left'}`;
  el.dataset.id = slide.id;
  el.setAttribute('aria-label', `Слайд ${index + 1} из ${state.slides.length}`);
  el.innerHTML = slide.html;
  host.appendChild(el);

  const stage = $('stage');
  stage.style.setProperty('--c1', slide.accent[0]);
  stage.style.setProperty('--c2', slide.accent[1]);
  stage.style.setProperty('--c1-soft', hexToRgba(slide.accent[0], 0.38));
  stage.style.setProperty('--c2-soft', hexToRgba(slide.accent[1], 0.34));

  $('counter').textContent = `${index + 1} / ${state.slides.length}`;
  $('prevBtn').disabled = index === 0;
  $('nextBtn').disabled = index === state.slides.length - 1;
  updateSegments();
  animateCounters(el);
  hydrateSlide(el, slide);
  music.setSlide(slide.id);

  clearTimeout(confettiTimer);
  if (slide.confetti && confetti) {
    confettiTimer = setTimeout(() => confetti.burst({ count: slide.confetti }), slide.id === 'final' ? 650 : 420);
  }
}

function goTo(index) {
  if (index < 0 || index >= state.slides.length || index === state.index) return;
  const dir = index > state.index ? 1 : -1;
  state.index = index;
  renderSlide(index, dir);
}

function openRecap({ stats, demo, username }) {
  state.stats = stats;
  state.meta = { demo: !!demo, username: username || '' };
  state.slides = buildSlides(stats, { demo: !!demo, username: state.meta.username });
  state.index = 0;
  closeVideo();
  buildSegments();
  showScreen('recap');
  renderSlide(0, 1);
  music.start();
  setSoundPanel(false);
  syncSoundUi();
  if (!$('stage').hasAttribute('tabindex')) $('stage').setAttribute('tabindex', '-1');
  $('stage').focus({ preventScroll: true });
}

function closeRecap() {
  if (document.body.dataset.screen !== 'recap') return;
  closeVideo();
  setSoundPanel(false);
  music.stop();
  showScreen('landing');
  window.scrollTo({ top: 0, behavior: 'auto' });
}

// ---------- События ----------

function init() {
  confetti = createConfetti($('confetti'));
  easterEgg = createEasterEgg();
  captcha = createCaptcha();
  cakeGame = createCakeGame();
  // Отладочный доступ к мини-игре только при явном флаге ?cake-test=1 (для автотестов).
  if (new URLSearchParams(window.location.search).has('cake-test')) window.__cakeGame = cakeGame;
  showScreen('landing');

  const fileInput = $('fileInput');
  const openFilePicker = () => fileInput.click();
  // Загрузка файлов — триггер второй пасхалки: сначала шуточная капча, потом выбор файла.
  const pickFile = () => captcha.require(openFilePicker);

  $('pickBtn').addEventListener('click', pickFile);
  $('dropzone').addEventListener('click', pickFile);
  $('dropzone').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pickFile();
    }
  });
  $('demoBtn').addEventListener('click', runDemo);
  $('errorClose').addEventListener('click', clearError);

  fileInput.addEventListener('change', () => {
    const files = [...fileInput.files];
    fileInput.value = '';
    if (files.length) handleFiles(files);
  });

  // Drag & drop в любом месте страницы
  const hasFiles = (e) => !!(e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files'));
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth++;
    document.body.classList.add('is-dragging');
  });
  window.addEventListener('dragover', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });
  window.addEventListener('dragleave', (e) => {
    if (!hasFiles(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) document.body.classList.remove('is-dragging');
  });
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    document.body.classList.remove('is-dragging');
    if (cakeGame && cakeGame.isOpen()) return;
    if (!captcha || captcha.isOpen()) return;
    // Копируем FileList сразу: после события drop объект dataTransfer может опустеть.
    const files = e.dataTransfer.files ? [...e.dataTransfer.files] : [];
    if (files.length) captcha.require(() => handleFiles(files), { successDelay: 650 });
  });

  // Навигация по слайдам
  $('nextBtn').addEventListener('click', () => goTo(state.index + 1));
  $('prevBtn').addEventListener('click', () => goTo(state.index - 1));
  $('closeBtn').addEventListener('click', closeRecap);
  $('restartBtn').addEventListener('click', () => {
    if (state.index === 0) return;
    goTo(0);
  });
  $('segments').addEventListener('click', (e) => {
    const seg = e.target.closest('.seg');
    if (!seg) return;
    goTo(Number(seg.dataset.index));
  });

  // Кнопки на слайдах
  $('slides').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn || !state.stats) return;
    const action = btn.dataset.action;
    if (action === 'play-video') {
      openVideo({
        url: btn.dataset.mediaUrl,
        label: btn.dataset.mediaLabel,
        author: btn.dataset.mediaAuthor,
        title: btn.dataset.mediaTitle,
        trigger: btn,
      });
    } else if (action === 'card') {
      if (btn.disabled) return;
      const original = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = 'Рисуем карточку…';
      try {
        await downloadShareCard(state.stats, cardOpts());
        toast('Карточка сохранена 📸');
      } catch (err) {
        console.error(err);
        toast('Не получилось создать карточку 😔');
      } finally {
        btn.disabled = false;
        btn.innerHTML = original;
      }
    } else if (action === 'share') {
      const res = await shareRecap(state.stats, cardOpts());
      if (res === 'copied') toast('Карточка сохранена, а ссылка — скопирована 🔗');
      else if (res === 'downloaded') toast('Карточка сохранена 📸');
    } else if (action === 'restart') {
      goTo(0);
    } else if (action === 'upload') {
      closeRecap();
      pickFile();
    }
  });

  // ---------- Музыка: кнопка, панель, громкость ----------
  syncSoundUi();
  $('soundBtn').addEventListener('click', () => {
    music.unlock();
    setSoundPanel(!soundPanelOpen);
  });
  $('muteBtn').addEventListener('click', () => {
    music.unlock();
    music.toggleMuted();
  });
  $('soundRange').addEventListener('input', (e) => {
    const value = Number(e.target.value);
    if (!Number.isFinite(value)) return;
    music.unlock();
    if (music.isMuted() && value > 0) music.setMuted(false);
    music.setVolume(value / 100);
  });
  // Звук можно включить только после жеста пользователя — ловим первый клик/тап/клавишу
  const unlockMusic = () => {
    if (document.body.dataset.screen === 'recap') music.unlock();
  };
  window.addEventListener('pointerdown', unlockMusic, { passive: true });
  window.addEventListener('keydown', unlockMusic, { passive: true });

  // Клик вне панели звука закрывает её
  document.addEventListener('click', (e) => {
    if (soundPanelOpen && !e.target.closest('#soundBox')) setSoundPanel(false);
  });

  // ---------- Окно просмотра видео ----------
  $('videoClose').addEventListener('click', closeVideo);
  $('videoModal').addEventListener('click', (e) => {
    if (e.target.closest('[data-video-close]')) closeVideo();
  });
  $('videoPlayer').addEventListener('error', handleVideoError);
  const videoRetryBtn = $('videoRetry');
  if (videoRetryBtn) {
    videoRetryBtn.addEventListener('click', () => {
      if (!state.videoOpen || !state.videoMeta) return;
      state.videoRetry++;
      startVideoPlayback({ fresh: true });
    });
  }

  // Клавиатура
  window.addEventListener('keydown', (e) => {
    if (document.body.dataset.screen !== 'recap') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target && e.target.tagName ? e.target.tagName : '').toLowerCase();
    if (state.videoOpen) {
      // В окне видео не листаем слайды: Escape закрывает окно, остальное — нативное управление плеером
      if (e.key === 'Escape') {
        e.preventDefault();
        closeVideo();
      }
      return;
    }
    if ((tag === 'input' || tag === 'textarea' || tag === 'select') && e.key !== 'Escape') return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') {
      e.preventDefault();
      goTo(state.index + 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
      e.preventDefault();
      goTo(state.index - 1);
    } else if (e.key === ' ' || e.key === 'Spacebar') {
      if (tag === 'button' || tag === 'a') return;
      e.preventDefault();
      goTo(state.index + 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      goTo(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      goTo(state.slides.length - 1);
    } else if (e.key === 'm' || e.key === 'M' || e.key === 'ь' || e.key === 'Ь') {
      // кириллическая раскладка тоже работает
      e.preventDefault();
      music.unlock();
      music.toggleMuted();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (soundPanelOpen) {
        setSoundPanel(false);
        $('soundBtn').focus({ preventScroll: true });
      } else {
        closeRecap();
      }
    }
  });

  // Свайпы
  let touch = null;
  const slidesEl = $('slides');
  slidesEl.addEventListener(
    'touchstart',
    (e) => {
      if (state.videoOpen || e.touches.length !== 1) {
        touch = null;
        return;
      }
      const t = e.touches[0];
      touch = { x: t.clientX, y: t.clientY, time: performance.now() };
    },
    { passive: true },
  );
  slidesEl.addEventListener(
    'touchend',
    (e) => {
      if (!touch || state.videoOpen) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - touch.x;
      const dy = t.clientY - touch.y;
      const elapsed = performance.now() - touch.time;
      touch = null;
      if (elapsed > 900) return;
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        if (dx < 0) goTo(state.index + 1);
        else goTo(state.index - 1);
      }
    },
    { passive: true },
  );

  // Мягкое свечение, следующее за курсором (только мышь)
  const stage = $('stage');
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    stage.style.setProperty('--mx', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
    stage.style.setProperty('--my', `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
  });
}

init();
