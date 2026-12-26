// Утилиты форматирования. Используются и в браузере, и в Node-тестах.

export const NBSP = '\u00A0';

export const MONTHS_NOM = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
];
export const MONTHS_GEN = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];
export const MONTHS_SHORT = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
// Понедельник = 0
export const WEEKDAYS = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];

/** 12345 -> "12 345" (неразрывные пробелы) */
export function fmtNum(n) {
  const v = Math.round(Number(n) || 0);
  const s = String(Math.abs(v));
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 === 0) out += NBSP;
    out += s[i];
  }
  return (v < 0 ? '−' : '') + out;
}

/** Русские склонения: plural(3, ['видео','видео','видео']) */
export function plural(n, forms) {
  const a = Math.abs(Math.trunc(n)) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}

/** "12 видео", "1 день", "3 дня" */
export function pluralize(n, forms) {
  return `${fmtNum(n)}${NBSP}${plural(n, forms)}`;
}

export function pad2(n) {
  return String(n).padStart(2, '0');
}

/** Локальный ключ даты YYYY-MM-DD */
export function dateKey(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** "14 августа" */
export function formatDayMonth(d) {
  return `${d.getDate()}${NBSP}${MONTHS_GEN[d.getMonth()]}`;
}

/** "14 августа 2026" */
export function formatFullDate(d) {
  return `${formatDayMonth(d)}${NBSP}${d.getFullYear()}`;
}

/** "1 января — 25 декабря" (или с годами, если года разные) */
export function formatDateRange(a, b) {
  if (a.getFullYear() === b.getFullYear()) {
    if (a.getMonth() === b.getMonth() && a.getDate() === b.getDate()) {
      return formatDayMonth(a);
    }
    if (a.getMonth() === b.getMonth()) {
      return `${a.getDate()} — ${b.getDate()}${NBSP}${MONTHS_GEN[b.getMonth()]}`;
    }
    return `${formatDayMonth(a)} — ${formatDayMonth(b)}`;
  }
  return `${formatFullDate(a)} — ${formatFullDate(b)}`;
}

/** "2026-05-14" -> Date (локальная полночь) */
export function dateFromKey(key) {
  const [y, m, d] = String(key).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** "HH:MM" из локального времени */
export function hhmm(d) {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** Экранирование для вставки в HTML */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// TikTok в экспорте использует и tiktok.com, и tiktokv.com (share-ссылки вида /share/video/ID/)
const TIKTOK_HOSTS = ['tiktok.com', 'tiktokv.com'];

function isTikTokHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  return TIKTOK_HOSTS.some((h) => host === h || host.endsWith('.' + h));
}

/** Возвращает безопасный http(s)-URL только для tiktok.com / tiktokv.com, иначе null */
export function safeTikTokUrl(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (!isTikTokHost(u.hostname)) return null;
    return u.href;
  } catch {
    return null;
  }
}

/** Обрезает строку по границе слова */
export function truncate(text, max = 100) {
  const s = String(text ?? '').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.55 ? cut.slice(0, sp) : cut).replace(/[\s,.;:!?—–-]+$/u, '') + '…';
}

/** Оценка времени у экрана: секунды -> "≈ 45 мин" / "≈ 3,5 ч" / "≈ 61 ч" */
export function formatEstTime(seconds) {
  const totalMin = Math.max(1, Math.round((Number(seconds) || 0) / 60));
  if (totalMin < 60) return `≈${NBSP}${totalMin}${NBSP}мин`;
  const hours = totalMin / 60;
  if (hours < 10) {
    const rounded = Math.round(hours * 10) / 10;
    return `≈${NBSP}${String(rounded).replace('.', ',')}${NBSP}ч`;
  }
  return `≈${NBSP}${fmtNum(Math.round(hours))}${NBSP}ч`;
}

export function initialOf(name) {
  const s = String(name ?? '').replace(/^@/, '').trim();
  const m = s.match(/[\p{L}\p{N}]/u);
  return (m ? m[0] : '?').toUpperCase();
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}
