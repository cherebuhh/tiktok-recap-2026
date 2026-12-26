// Публичные данные TikTok для recap: обложки, видео и аватарки авторов.
//
// Файлы пользователя никуда не отправляются. Наружу уходят только публичные ссылки
// на видео из экспорта (tiktok.com/... и tiktokv.com/share/video/...), через публичный API tikwm.com: он отдаёт
// обложку, автора и ссылку на mp4, которые нельзя получить из самого экспорта.
// Для показа видео используем медиа-зеркало tikwm.com (/video/media/play/<id>.mp4):
// ролик отдаёт сам сервис, а не CDN TikTok. Прямая ссылка из API остаётся запасным вариантом.
// Если сервис недоступен, сайт просто показывает заглушки и ссылки на TikTok.

const API = 'https://www.tikwm.com/api/';
const API_ORIGIN = 'https://www.tikwm.com';
const MEDIA = API_ORIGIN + '/video/media/play/';
const VIDEO_TTL = 25 * 60 * 1000;
const AVATAR_TTL = 12 * 60 * 60 * 1000;
const QUEUE_GAP = 650;
const TIMEOUT = 15000;

// v2: в кэше появилось зеркало видео, старые записи без него не используем
const LS_VIDEO = 'ttr:media:v2:video:';
const LS_AVATAR = 'ttr:media:v2:avatar:';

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

function videoIdFromUrl(url) {
  const m = /\/(?:video|v|photo)\/(\d{6,25})/.exec(url) || /[?&](?:item_id|video_id)=(\d{6,25})/.exec(url);
  return m ? m[1] : '';
}

function videoCacheKey(url) {
  const id = videoIdFromUrl(url);
  return id ? 'id:' + id : 'url:' + url;
}

/**
 * Зеркало видео на стороне сервиса tikwm.com: сервис сам скачивает ролик у TikTok
 * и отдаёт mp4 с поддержкой Range и CORS. Принимает ссылку TikTok или числовой id.
 * @param {string} urlOrId
 * @returns {string} URL зеркала или пустая строка
 */
export function tikwmMediaUrl(urlOrId) {
  const s = typeof urlOrId === 'string' ? urlOrId.trim() : '';
  if (!s) return '';
  if (/^\d{6,25}$/.test(s)) return MEDIA + s + '.mp4';
  if (!isTikTokUrl(s)) return '';
  const id = videoIdFromUrl(s);
  return id ? MEDIA + id + '.mp4' : '';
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

function normalizeVideo(d, sourceUrl = '') {
  const play = absolute(d.play) || absolute(d.hdplay) || absolute(d.wmplay);
  const cover = absolute(d.cover) || absolute(d.origin_cover) || absolute(d.ai_dynamic_cover);
  const author = typeof d.author === 'object' && d.author ? d.author : {};
  const rawId = typeof d.id === 'string' || typeof d.id === 'number' ? String(d.id) : '';
  const id = /^\d{6,25}$/.test(rawId) ? rawId : videoIdFromUrl(sourceUrl);
  return {
    id,
    play,
    // Видео через зеркало сервиса: не зависит от доступности CDN TikTok из браузера
    mirror: tikwmMediaUrl(id || sourceUrl),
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
 * @returns {Promise<{id:string, play:string, mirror:string, cover:string, avatar:string, author:string, title:string, duration:number, width:number, height:number}>}
 */
export async function getVideoInfo(url, opts = {}) {
  if (!isTikTokUrl(url)) throw new Error('Некорректная ссылка TikTok');
  const key = LS_VIDEO + videoCacheKey(url);
  if (!opts.fresh) {
    const cached = readCache(key);
    if (cached && cached.expires > Date.now() && cached.data && (cached.data.play || cached.data.mirror)) {
      if (!cached.data.mirror) cached.data.mirror = tikwmMediaUrl(url);
      return cached.data;
    }
  }

  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const raw = await enqueue(() => fetchApi(url));
      const info = normalizeVideo(raw, url);
      if (!info.play && !info.mirror) {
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
