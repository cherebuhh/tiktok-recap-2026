// Разбор экспорта данных TikTok (JSON).
// Понимает как единый user_data(_tiktok).json, так и отдельные файлы из архива:
// video_browsing_history.json, liked_videos.json, favorites.json, searches.json,
// comments.json, shares.json и т.п. Структура определяется по пути к массиву и по полям элементов.

import { safeTikTokUrl } from './format.js';

const normKey = (k) => String(k).toLowerCase().replace(/[\s_\-]+/g, '');
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function str(v) {
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return '';
}

function cleanText(v) {
  const s = str(v);
  if (!s) return '';
  if (/^n\/?a$/i.test(s) || s === '-' || s === '—') return '';
  return s;
}

function normalizeAuthor(v) {
  const s = cleanText(v).replace(/^@+/, '').replace(/\s+/g, '');
  if (!s || /^(n\/?a|tiktok|user\d*)$/i.test(s)) return '';
  return s.toLowerCase();
}

/**
 * Разбирает дату TikTok. Строки без часового пояса ("2026-05-01 21:30:00") считаются UTC.
 */
export function parseTikTokDate(raw) {
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const ms = raw < 1e12 ? raw * 1000 : raw;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof raw !== 'string') return null;
  let s = raw.trim();
  if (!s || /^n\/?a$/i.test(s)) return null;
  s = s.replace(/\s*UTC$/i, 'Z');
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.(\d{1,3})\d*)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i.exec(s);
  if (m) {
    const year = +m[1];
    const month = +m[2];
    const day = +m[3];
    const hour = +(m[4] ?? 0);
    const min = +(m[5] ?? 0);
    const sec = +(m[6] ?? 0);
    const ms = m[7] ? +m[7].padEnd(3, '0') : 0;
    if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 24 || min > 59 || sec > 60) return null;
    let t = Date.UTC(year, month - 1, day, hour, min, sec, ms);
    if (m[8] && m[8].toUpperCase() !== 'Z') {
      const tz = m[8];
      const sign = tz[0] === '-' ? -1 : 1;
      const digits = tz.slice(1).replace(':', '');
      const offMin = (+digits.slice(0, 2)) * 60 + (+digits.slice(2, 4) || 0);
      t -= sign * offMin * 60000;
    }
    const d = new Date(t);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : new Date(t);
}

/** Достаёт URL, id ролика и автора из ссылки TikTok */
export function extractVideoInfo(link) {
  const out = { url: null, id: null, author: null };
  if (typeof link !== 'string') return out;
  const s = link.trim();
  if (!s) return out;
  const idm = /\/(?:video|v|photo)\/(\d{6,25})/.exec(s) || /[?&](?:item_id|video_id)=(\d{6,25})/.exec(s);
  if (idm) out.id = idm[1];
  const am = /tiktok\.com\/@([^/?#]+)/i.exec(s) || /^@([^/?#]+)/.exec(s);
  if (am) out.author = normalizeAuthor(am[1].replace(/%40/gi, ''));
  out.url = safeTikTokUrl(s);
  return out;
}

function fieldsOf(obj) {
  const m = new Map();
  for (const k of Object.keys(obj)) {
    const nk = normKey(k);
    if (!m.has(nk)) m.set(nk, obj[k]);
  }
  return m;
}

function pick(f, ...names) {
  for (const n of names) {
    const v = f.get(normKey(n));
    if (v !== undefined && v !== null) return v;
  }
  return undefined;
}

function collectLists(root, startPath) {
  const out = [];
  const walk = (node, path, depth) => {
    if (Array.isArray(node)) {
      out.push({ path, list: node });
      return;
    }
    if (isObj(node) && depth < 10) {
      for (const [k, v] of Object.entries(node)) walk(v, path ? `${path} / ${k}` : k, depth + 1);
    }
  };
  walk(root, startPath || '', 0);
  return out;
}

export function normPath(p) {
  return String(p || '')
    .toLowerCase()
    .replace(/[_\-\\/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const SKIP_RE = /mini drama|direct message|chat history|login history|off tiktok|purchase|gift|sticker|status list|repost|block list|mute list|profile view|ad target|watch live|live history|watch later/;
const DATE_KEYS = ['date', 'timestamp', 'time', 'datetime', 'createdat', 'watchedat'];

/** Определяет тип списка: watches | likes | favorites | searches | comments | shares | null */
export function classifyList(path, list) {
  const p = normPath(path);
  if (SKIP_RE.test(p)) return null;
  const keys = new Set();
  let n = 0;
  for (const item of list) {
    if (!isObj(item)) continue;
    for (const k of Object.keys(item)) keys.add(normKey(k));
    if (++n >= 8) break;
  }
  if (n === 0) return null;
  const has = (k) => keys.has(k);
  const hasDate = DATE_KEYS.some(has);

  if (has('searchterm') || (/search/.test(p) && (has('query') || has('keyword') || has('term') || has('text')))) return 'searches';
  if (/favorite/.test(p) && /sound|comment|hashtag|effect/.test(p)) return null;
  if (/favorite video|favoritevideo/.test(p)) return 'favorites';
  if (has('comment') || /comment/.test(p)) return 'comments';
  if (/share/.test(p) || has('sharedcontent') || has('method')) return 'shares';
  if (/like list|liked video|like history|likes list|liked videos/.test(p)) return 'likes';
  if (/favorite/.test(p)) return 'favorites';
  if (/watch history|browsing history|video browsing|watched video|view history/.test(p)) return 'watches';
  if (/search/.test(p)) return 'searches';
  if (/posts?\b|repost/.test(p)) return null;
  // Резервный вариант: незнакомый список с датой, ссылкой и заголовком считаем историей просмотров
  if (hasDate && (has('link') || has('videolink') || has('videourl') || has('url')) && (has('title') || has('videotitle'))) return 'watches';
  return null;
}

function getAt(f) {
  return parseTikTokDate(pick(f, 'date', 'timestamp', 'time', 'datetime', 'watchedAt', 'createdAt'));
}

function getLink(f) {
  return str(pick(f, 'link', 'videolink', 'videourl', 'video link', 'url'));
}

function readWatches(list) {
  const out = [];
  for (const raw of list) {
    if (!isObj(raw)) continue;
    const f = fieldsOf(raw);
    const at = getAt(f);
    if (!at) continue;
    const info = extractVideoInfo(getLink(f));
    out.push({
      at,
      link: info.url || getLink(f),
      videoId: info.id,
      author: normalizeAuthor(pick(f, 'author', 'authorname', 'username', 'creator')) || info.author,
      title: cleanText(pick(f, 'title', 'videotitle', 'video title', 'description', 'caption')),
    });
  }
  return out;
}

function readVideos(list) {
  const out = [];
  for (const raw of list) {
    if (!isObj(raw)) continue;
    const f = fieldsOf(raw);
    const at = getAt(f);
    if (!at) continue;
    const info = extractVideoInfo(getLink(f));
    out.push({
      at,
      link: info.url || getLink(f),
      videoId: info.id,
      author: normalizeAuthor(pick(f, 'author', 'authorname', 'username', 'creator')) || info.author,
      title: cleanText(pick(f, 'title', 'videotitle', 'video title', 'description', 'caption')),
    });
  }
  return out;
}

function readSearches(list) {
  const out = [];
  for (const raw of list) {
    if (!isObj(raw)) continue;
    const f = fieldsOf(raw);
    const at = getAt(f);
    const term = cleanText(pick(f, 'searchterm', 'search term', 'query', 'keyword', 'term'));
    if (!at || !term) continue;
    out.push({ at, term: term.replace(/\s+/g, ' ').slice(0, 200) });
  }
  return out;
}

function readComments(list) {
  const out = [];
  for (const raw of list) {
    if (!isObj(raw)) continue;
    const f = fieldsOf(raw);
    const at = getAt(f);
    if (!at) continue;
    out.push({
      at,
      text: cleanText(pick(f, 'comment', 'commenttext', 'text', 'content')),
      videoId: (() => {
        const info = extractVideoInfo(getLink(f));
        return info.id || null;
      })(),
    });
  }
  return out;
}

function readShares(list) {
  const out = [];
  for (const raw of list) {
    if (!isObj(raw)) continue;
    const f = fieldsOf(raw);
    const at = getAt(f);
    if (!at) continue;
    let link = getLink(f);
    const content = cleanText(pick(f, 'sharedcontent', 'title', 'description', 'caption'));
    if (!link && content && /^https?:\/\//i.test(content)) link = content;
    const isUrlText = /^https?:\/\//i.test(content);
    const method = cleanText(pick(f, 'method', 'sharemethod', 'share method'));
    const info = extractVideoInfo(link);
    out.push({
      at,
      link: info.url || link,
      videoId: info.id,
      author: normalizeAuthor(pick(f, 'author', 'authorname', 'username', 'creator')) || info.author,
      title: isUrlText ? '' : content,
      method,
    });
  }
  return out;
}

function addItems(ds, kind, items, keyOf) {
  const arr = ds[kind];
  const seen = ds._seen[kind];
  for (const it of items) {
    const k = keyOf(it);
    if (seen.has(k)) {
      // Дополняем уже известную запись недостающими полями (например, заголовком)
      const cur = arr[seen.get(k)];
      for (const prop of Object.keys(it)) {
        if ((cur[prop] === '' || cur[prop] === null || cur[prop] === undefined) && it[prop]) cur[prop] = it[prop];
      }
      continue;
    }
    seen.set(k, arr.length);
    arr.push(it);
  }
}

export function emptyDataset() {
  return {
    username: '',
    displayName: '',
    watches: [],
    likes: [],
    favorites: [],
    searches: [],
    comments: [],
    shares: [],
    files: [],
    problems: [],
    notJson: [],
  };
}

const BANNED_PROFILE_RE = /chat|message|follower|following|block|mute|share|comment|search|favorite/;

function findProfileField(node, wanted, depth = 0) {
  if (depth > 9 || node === null || typeof node !== 'object') return '';
  if (Array.isArray(node)) {
    for (let i = 0; i < Math.min(node.length, 5); i++) {
      const r = findProfileField(node[i], wanted, depth + 1);
      if (r) return r;
    }
    return '';
  }
  for (const [k, v] of Object.entries(node)) {
    if (typeof v === 'string' && wanted.includes(normKey(k))) {
      const c = cleanText(v);
      if (c && c.toLowerCase() !== 'tiktok') return c;
    }
  }
  for (const [k, v] of Object.entries(node)) {
    if (v && typeof v === 'object' && !BANNED_PROFILE_RE.test(normKey(k))) {
      const r = findProfileField(v, wanted, depth + 1);
      if (r) return r;
    }
  }
  return '';
}

const KEY_FNS = {
  watches: (it) => `${+it.at}|${it.videoId || it.link || 't:' + it.title}`,
  likes: (it) => `${+it.at}|${it.videoId || it.link || 't:' + it.title}`,
  favorites: (it) => `${+it.at}|${it.videoId || it.link || 't:' + it.title}`,
  searches: (it) => `${+it.at}|${it.term.toLowerCase()}`,
  comments: (it) => `${+it.at}|${it.text}|${it.videoId || ''}`,
  shares: (it) => `${+it.at}|${it.videoId || it.link || ''}|${it.method}|${it.title}`,
};

/**
 * Главная функция разбора.
 * @param {{name: string, text: string}[]} inputs — JSON-файлы (имя + содержимое)
 * @returns датасет с массивами watches / likes / favorites / searches / comments / shares
 */
export function parseExport(inputs) {
  const ds = emptyDataset();
  ds._seen = Object.fromEntries(Object.keys(KEY_FNS).map((k) => [k, new Map()]));

  for (const input of inputs || []) {
    const name = input?.name || 'file.json';
    const text = typeof input?.text === 'string' ? input.text : '';
    if (!text.trim()) {
      ds.problems.push(`${name}: пустой файл`);
      continue;
    }
    let root;
    try {
      root = JSON.parse(text.replace(/^\uFEFF/, ''));
    } catch {
      ds.problems.push(`${name}: не удалось прочитать JSON`);
      continue;
    }
    ds.files.push(name);

    if (!ds.username) {
      const u = findProfileField(root, ['username', 'uniquename', 'uniqueid']);
      if (u) ds.username = u.replace(/^@+/, '');
    }
    if (!ds.displayName) {
      ds.displayName = cleanText(findProfileField(root, ['displayname', 'nickname']));
    }

    const base = name.split(/[\\/]/).pop().replace(/\.[a-z0-9]+$/i, '');
    for (const { path, list } of collectLists(root, base)) {
      if (!list.length) continue;
      const kind = classifyList(path, list);
      if (!kind) continue;
      let items;
      if (kind === 'watches') items = readWatches(list);
      else if (kind === 'searches') items = readSearches(list);
      else if (kind === 'comments') items = readComments(list);
      else if (kind === 'shares') items = readShares(list);
      else items = readVideos(list); // likes / favorites
      addItems(ds, kind, items, KEY_FNS[kind]);
    }
  }

  for (const k of ['watches', 'likes', 'favorites', 'searches', 'comments', 'shares']) {
    ds[k].sort((a, b) => a.at - b.at);
  }
  delete ds._seen;
  return ds;
}

/** Сводка по датасету для отладки и сообщений об ошибках */
export function datasetSummary(ds) {
  return {
    files: ds.files.length,
    watches: ds.watches.length,
    likes: ds.likes.length,
    favorites: ds.favorites.length,
    searches: ds.searches.length,
    comments: ds.comments.length,
    shares: ds.shares.length,
  };
}
