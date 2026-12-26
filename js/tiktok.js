// Публичные данные TikTok для recap: обложки, видео и аватарки авторов.
//
// Файлы пользователя никуда не отправляются. Наружу уходят только публичные ссылки
// на видео из экспорта (tiktok.com/... и tiktokv.com/share/video/...), через публичный API tikwm.com: он отдаёт
// прямую ссылку на mp4 и обложку, которые нельзя получить из самого экспорта.
// Если сервис недоступен, сайт просто показывает заглушки и ссылки на TikTok.

const API = 'https://www.tikwm.com/api/';
const API_ORIGIN = 'https://www.tikwm.com';
const VIDEO_TTL = 25 * 60 * 1000;
const AVATAR_TTL = 12 * 60 * 60 * 1000;
const QUEUE_GAP = 650;
const TIMEOUT = 15000;

const LS_VIDEO = 'ttr:media:v1:video:';
const LS_AVATAR = 'ttr:media:v1:avatar:';

const mem = new Map();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function isTikTokUrl(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    const ok =
      host === 'tiktok.com' ||
      host.endsWith('.tiktok.com') ||
      host === 'tiktokv.com' ||
      host.endsWith('.tiktokv.com');
    return (u.protocol === 'https:' || u.protocol === 'http:') && ok;
  } catch {
    return false;
  }
}

function readCache(key) {
  if (mem.has(key)) return mem.get(key);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    mem.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(key, entry) {
  mem.set(key, entry);
  try {
    localStorage.setItem(key, JSON.stringify(entry));
  } catch {
    /* приватный режим или переполненное хранилище — обойдёмся памятью */
  }
}

function dropCache(key) {
  mem.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function absolute(url) {
  if (typeof url !== 'string') return '';
  const s = url.trim();
  if (!s) return '';
  if (s.startsWith('/')) return API_ORIGIN + s;
  if (s.startsWith('http://')) return 'https://' + s.slice(7);
  return s.startsWith('https://') ? s : '';
}

function videoCacheKey(url) {
  const m = /\/(?:video|v|photo)\/(\d{6,25})/.exec(url) || /[?&](?:item_id|video_id)=(\d{6,25})/.exec(url);
  return m ? 'id:' + m[1] : 'url:' + url;
}

// Ограничиваем частоту стартов запросов (не чаще раза в QUEUE_GAP мс), но не ждём
// завершения предыдущего: медленный ответ не блокирует загрузку остальных карточек.
let nextApiAt = 0;

function enqueue(task) {
  const now = Date.now();
  const startAt = Math.max(now, nextApiAt);
  nextApiAt = startAt + QUEUE_GAP;
  return (async () => {
    const wait = startAt - now;
    if (wait > 0) await sleep(wait);
    return task();
  })();
}

async function fetchApi(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const res = await fetch(API + '?url=' + encodeURIComponent(url), {
      signal: ctrl.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      const err = new Error('tikwm: HTTP ' + res.status);
      err.status = res.status;
      err.unavailable = res.status >= 400 && res.status < 500 && res.status !== 429;
      throw err;
    }
    const json = await res.json();
    if (!json || json.code !== 0 || !json.data) {
      const msg = (json && json.msg) || 'нет данных';
      const err = new Error('tikwm: ' + msg);
      const rateLimited = /limit|too many|rate/i.test(msg);
      err.status = rateLimited ? 429 : 0;
      // Сервис ответил, но видео не разобрал (удалено, скрыто, регион) — повторять бессмысленно
      err.unavailable = !rateLimited;
      throw err;
    }
    return json.data;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeVideo(d) {
  const play = absolute(d.play) || absolute(d.hdplay) || absolute(d.wmplay);
  const cover = absolute(d.cover) || absolute(d.origin_cover) || absolute(d.ai_dynamic_cover);
  const author = typeof d.author === 'object' && d.author ? d.author : {};
  return {
    play,
    cover,
    avatar: absolute(author.avatar) || absolute(author.avatar_medium) || '',
    author: typeof author.unique_id === 'string' ? author.unique_id.replace(/^@/, '') : '',
    title: typeof d.title === 'string' ? d.title : '',
    duration: Number(d.duration) || 0,
    width: Number(d.width) || 0,
    height: Number(d.height) || 0,
  };
}

/**
 * Информация о публичном видео TikTok: прямая ссылка на mp4, обложка, автор и его аватар.
 * @param {string} url — публичная ссылка на видео из экспорта
 * @param {{fresh?: boolean}} [opts] — fresh: обойти кэш (например, если ссылка на видео устарела)
 * @returns {Promise<{play:string, cover:string, avatar:string, author:string, title:string, duration:number, width:number, height:number}>}
 */
export async function getVideoInfo(url, opts = {}) {
  if (!isTikTokUrl(url)) throw new Error('Некорректная ссылка TikTok');
  const key = LS_VIDEO + videoCacheKey(url);
  if (!opts.fresh) {
    const cached = readCache(key);
    if (cached && cached.expires > Date.now() && cached.data && cached.data.play) {
      return cached.data;
    }
  }

  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const raw = await enqueue(() => fetchApi(url));
      const info = normalizeVideo(raw);
      if (!info.play) {
        const err = new Error('tikwm: нет ссылки на видео');
        err.unavailable = true;
        throw err;
      }
      lastErr = null;
      writeCache(key, { expires: Date.now() + VIDEO_TTL, data: info });
      return info;
    } catch (err) {
      lastErr = err;
      // Недоступное видео не долбим повторами; сетевые ошибки и лимиты — пробуем ещё
      if (err && err.unavailable) break;
      if (attempt < 2) {
        await sleep(err && err.status === 429 ? 1800 * (attempt + 1) : 900);
      }
    }
  }
  throw lastErr;
}

/**
 * Аватар автора. Берём его из информации о любом публичном видео этого автора —
 * например, из видео, которое пользователь смотрел (оно уже есть в его экспорте).
 * @param {string} name — имя автора без @
 * @param {string} sampleVideoUrl — ссылка на видео этого автора
 * @returns {Promise<string>} URL аватарки
 */
export async function getCreatorAvatar(name, sampleVideoUrl) {
  if (!name) throw new Error('Нет имени автора');
  const key = LS_AVATAR + name.toLowerCase();
  const cached = readCache(key);
  if (cached && cached.expires > Date.now() && cached.url) {
    return cached.url;
  }
  if (!sampleVideoUrl) throw new Error('Нет ссылки на видео автора');
  const info = await getVideoInfo(sampleVideoUrl);
  if (!info.avatar) throw new Error('Аватар не найден');
  writeCache(key, { expires: Date.now() + AVATAR_TTL, url: info.avatar });
  return info.avatar;
}

/** Сбросить закэшированную аватарку (например, если картинка не загрузилась) */
export function forgetAvatar(name) {
  if (!name) return;
  dropCache(LS_AVATAR + name.toLowerCase());
}
