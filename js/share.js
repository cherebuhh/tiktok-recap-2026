// Карточка для сторис: canvas 1080×1920, скачивание PNG и «Поделиться».

import { fmtNum, MONTHS_NOM, formatEstTime, truncate, plural } from './format.js';
import { ARCH_ACCENTS } from './slides.js';

const W = 1080;
const H = 1920;
const SANS = '"Manrope", "Segoe UI", system-ui, sans-serif';
const DISPLAY = '"Unbounded", "Manrope", "Segoe UI", system-ui, sans-serif';
const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';

export async function loadFontsForCanvas() {
  if (typeof document === 'undefined' || !document.fonts || !document.fonts.load) return;
  try {
    await Promise.all([
      document.fonts.load('500 30px Manrope', 'Привет 2026 Recap'),
      document.fonts.load('800 30px Manrope', 'Привет 2026 Recap'),
      document.fonts.load('700 30px Unbounded', 'Привет 2026 Recap'),
      document.fonts.load('900 100px Unbounded', '2026 Привет'),
    ]);
  } catch {
    // если шрифты не загрузились — нарисуем системными
  }
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function fitFont(ctx, text, { size, maxWidth, min = 22, weight = 700, family = DISPLAY }) {
  let s = size;
  for (; s > min; s -= 2) {
    ctx.font = `${weight} ${s}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
  }
  ctx.font = `${weight} ${s}px ${family}`;
  return s;
}

function spaced(ctx, px, fn) {
  const prev = 'letterSpacing' in ctx ? ctx.letterSpacing : null;
  if (prev !== null) ctx.letterSpacing = `${px}px`;
  fn();
  if (prev !== null) ctx.letterSpacing = prev;
}

function wrapLines(ctx, text, maxWidth, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let i = 0;
  while (i < words.length && lines.length < maxLines) {
    let line = words[i++];
    while (i < words.length && ctx.measureText(`${line} ${words[i]}`).width <= maxWidth) {
      line += ` ${words[i++]}`;
    }
    lines.push(line);
  }
  if (i < words.length) {
    let last = lines[maxLines - 1];
    while (last.length > 4 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1).trimEnd();
    lines[maxLines - 1] = `${last}…`;
  }
  return lines;
}

function gradientText(ctx, text, x, y, c1, c2, width) {
  const g = ctx.createLinearGradient(x - width / 2, 0, x + width / 2, 0);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillText(text, x, y);
}

/**
 * Рисует карточку recap 1080×1920.
 * @param {object} s — stats из computeStats
 * @param {{username?: string, siteUrl?: string, demo?: boolean}} opts
 */
export async function renderShareCanvas(s, opts = {}) {
  const { username = '', siteUrl = '', demo = false } = opts;
  await loadFontsForCanvas();
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const [c1, c2] = (ARCH_ACCENTS[s.archetype.id] || ['#7c5cff', '#25f4ee']);

  // Фон
  ctx.fillStyle = '#06060b';
  ctx.fillRect(0, 0, W, H);
  const glow = (x, y, r, color) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  };
  glow(140, 240, 800, 'rgba(37,244,238,0.34)');
  glow(940, 1380, 880, 'rgba(254,44,85,0.30)');
  glow(540, 860, 720, 'rgba(124,92,255,0.20)');

  // Декоративные окружности за годом
  ctx.lineWidth = 2;
  for (const r of [250, 360, 470]) {
    ctx.strokeStyle = `rgba(255,255,255,${r === 360 ? 0.07 : 0.045})`;
    ctx.beginPath();
    ctx.arc(540, 330, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.textBaseline = 'alphabetic';

  // Шапка
  {
    const label = demo ? 'TIKTOK RECAP · ДЕМО' : 'TIKTOK RECAP';
    ctx.font = `700 28px ${SANS}`;
    let tw = 0;
    spaced(ctx, 5, () => {
      tw = ctx.measureText(label).width + (label.length - 1) * 5;
    });
    const pw = tw + 64;
    roundRect(ctx, 80, 92, pw, 62, 31);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.textAlign = 'left';
    spaced(ctx, 5, () => ctx.fillText(label, 80 + 32, 134));

    if (username) {
      ctx.font = `700 32px ${SANS}`;
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.textAlign = 'right';
      ctx.fillText(`@${truncate(username, 24)}`, 1000, 134);
    }
  }

  // Год
  {
    const ys = String(s.year);
    ctx.textAlign = 'center';
    ctx.font = `900 226px ${DISPLAY}`;
    ctx.fillStyle = 'rgba(37,244,238,0.55)';
    ctx.fillText(ys, 540 - 6, 392);
    ctx.fillStyle = 'rgba(254,44,85,0.58)';
    ctx.fillText(ys, 540 + 6, 392);
    gradientText(ctx, ys, 540, 392, '#25f4ee', '#fe2c55', 860);
    ctx.font = `700 28px ${SANS}`;
    ctx.fillStyle = 'rgba(255,255,255,0.58)';
    spaced(ctx, 9, () => {
      const sub = 'ТВОЙ ГОД В TIKTOK';
      ctx.fillText(sub, 540 + 4.5, 448);
    });
  }

  // Главная цифра
  {
    const total = fmtNum(s.total);
    ctx.textAlign = 'center';
    fitFont(ctx, total, { size: 150, maxWidth: 880, weight: 900, family: DISPLAY });
    ctx.fillStyle = '#ffffff';
    ctx.fillText(total, 540, 640);
    ctx.font = `600 40px ${SANS}`;
    ctx.fillStyle = 'rgba(255,255,255,0.74)';
    ctx.fillText('видео в ленте TikTok', 540, 702);
    const lw = 130;
    const g = ctx.createLinearGradient(540 - lw / 2, 0, 540 + lw / 2, 0);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    ctx.fillStyle = g;
    roundRect(ctx, 540 - lw / 2, 730, lw, 6, 3);
    ctx.fill();
  }

  // Три карточки-показателя
  {
    const items = [
      [fmtNum(s.activeDays), 'дней с лентой'],
      [formatEstTime(s.estSeconds), 'у экрана (оценка)'],
      [MONTHS_NOM[s.peakMonth], 'пик года'],
    ];
    const cw = 290;
    const gap = 25;
    items.forEach(([val, lbl], i) => {
      const x = 80 + i * (cw + gap);
      const y = 776;
      roundRect(ctx, x, y, cw, 180, 34);
      ctx.fillStyle = 'rgba(255,255,255,0.065)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.11)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'center';
      fitFont(ctx, val, { size: 54, maxWidth: cw - 36, weight: 700, family: DISPLAY, min: 26 });
      ctx.fillStyle = '#ffffff';
      ctx.fillText(val, x + cw / 2, y + 96);
      ctx.font = `500 27px ${SANS}`;
      ctx.fillStyle = 'rgba(255,255,255,0.64)';
      ctx.fillText(lbl, x + cw / 2, y + 142);
    });
  }

  let y = 1006;

  // Любимый автор
  const top = s.creators[0];
  if (top) {
    const h = 214;
    roundRect(ctx, 80, y, 920, h, 40);
    ctx.fillStyle = 'rgba(255,255,255,0.055)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.11)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.font = `700 26px ${SANS}`;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    spaced(ctx, 4, () => ctx.fillText('ЛЮБИМЫЙ АВТОР', 124, y + 64));

    const handle = `@${truncate(top.name, 26)}`;
    fitFont(ctx, handle, { size: 58, maxWidth: 680, weight: 700, family: DISPLAY, min: 30 });
    gradientText(ctx, handle, 124, y + 140, c1, '#ffffff', 680);

    ctx.font = `500 30px ${SANS}`;
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.fillText(`${fmtNum(top.count)} видео · ${String(top.pct).replace('.', ',')}% твоей ленты`, 124, y + 184);

    ctx.font = `92px ${EMOJI}`;
    ctx.textAlign = 'center';
    ctx.fillText('👑', 930, y + 136);
    y += h + 28;
  }

  // Архетип
  {
    const a = s.archetype;
    const h = 300;
    roundRect(ctx, 80, y, 920, h, 40);
    ctx.fillStyle = 'rgba(255,255,255,0.055)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.11)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.font = `700 26px ${SANS}`;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    spaced(ctx, 4, () => ctx.fillText('ТВОЙ ТИП ЗРИТЕЛЯ', 124, y + 62));

    ctx.font = `92px ${EMOJI}`;
    ctx.textAlign = 'center';
    ctx.fillText(a.emoji, 186, y + 160);

    ctx.textAlign = 'left';
    fitFont(ctx, a.title, { size: 54, maxWidth: 660, weight: 700, family: DISPLAY, min: 30 });
    gradientText(ctx, a.title, 266, y + 152, c1, c2, 660);

    ctx.font = `500 30px ${SANS}`;
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    const lines = wrapLines(ctx, a.desc, 836, 2);
    lines.forEach((line, i) => ctx.fillText(line, 124, y + 228 + i * 42));
    y += h;
  }

  // Пилюли с деталями
  {
    const pills = [];
    pills.push(`🌙 ${s.nightPct}% ночью`);
    if (s.searches.count > 0) pills.push(`🔍 ${fmtNum(s.searches.count)} ${plural(s.searches.count, ['запрос', 'запроса', 'запросов'])}`);
    if (s.likes.count > 0) pills.push(`❤️ ${fmtNum(s.likes.count)} ${plural(s.likes.count, ['лайк', 'лайка', 'лайков'])}`);
    const py = y + 40;
    const ph = 62;
    ctx.font = `600 30px ${SANS}`;
    const widths = pills.map((p) => ctx.measureText(p).width + 52);
    const gap = 14;
    const totalW = widths.reduce((a, b) => a + b, 0) + gap * (pills.length - 1);
    let px = 540 - totalW / 2;
    if (totalW <= 920) {
      pills.forEach((p, i) => {
        roundRect(ctx, px, py, widths[i], ph, 31);
        ctx.fillStyle = 'rgba(255,255,255,0.075)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.1)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,0.86)';
        ctx.fillText(p, px + widths[i] / 2, py + 41);
        px += widths[i] + gap;
      });
    }
  }

  // Подвал
  {
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(120, 1712);
    ctx.lineTo(960, 1712);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = `700 32px ${SANS}`;
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.fillText(siteUrl.replace(/^https?:\/\//, '').replace(/\/$/, ''), 540, 1770);

    ctx.font = `500 27px ${SANS}`;
    ctx.fillStyle = 'rgba(255,255,255,0.46)';
    ctx.fillText(demo ? 'Демо-карточка · собери свою за пару минут' : 'Собери свой recap — файлы не уходят в сеть', 540, 1822);
  }

  return canvas;
}

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Не удалось создать PNG'))), 'image/png');
  });
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function downloadShareCard(stats, opts = {}) {
  const canvas = await renderShareCanvas(stats, opts);
  const blob = await canvasToBlob(canvas);
  triggerDownload(blob, `tiktok-recap-${stats.year}.png`);
}

/**
 * Пытается открыть системное «Поделиться» (с картинкой, если поддерживается),
 * иначе скачивает карточку и копирует ссылку.
 * @returns {'shared'|'cancelled'|'copied'|'downloaded'}
 */
export async function shareRecap(stats, opts = {}) {
  const url = opts.siteUrl || (typeof location !== 'undefined' ? location.href : '');
  const title = `Мой TikTok Recap ${stats.year}`;
  const text = `Мой TikTok Recap ${stats.year}: ${fmtNum(stats.total)} видео в ленте. Собери свой recap:`;

  try {
    const canvas = await renderShareCanvas(stats, opts);
    const blob = await canvasToBlob(canvas);
    const file = new File([blob], `tiktok-recap-${stats.year}.png`, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title, text });
      return 'shared';
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return 'cancelled';
  }

  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled';
    }
  }

  let downloaded = false;
  try {
    await downloadShareCard(stats, opts);
    downloaded = true;
  } catch {
    // игнорируем — хотя бы скопируем ссылку
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return downloaded ? 'downloaded' : 'copied';
  }
}
