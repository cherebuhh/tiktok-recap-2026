// Сборка слайдов recap. Каждый слайд — { id, accent: [c1, c2], html, onEnter? }.

import {
  fmtNum, plural, pluralize, MONTHS_NOM, MONTHS_GEN, MONTHS_SHORT, WEEKDAYS,
  formatDayMonth, formatDateRange, formatEstTime, hhmm, escapeHtml as esc,
  truncate, dateFromKey, safeTikTokUrl, pad2, initialOf,
} from './format.js';

const ACC = {
  cyanPink: ['#25f4ee', '#fe2c55'],
  violetCyan: ['#8b5cf6', '#22d3ee'],
  pinkOrange: ['#fe2c55', '#ff9a3d'],
  limeCyan: ['#a3ff3c', '#25f4ee'],
  blueViolet: ['#3b82f6', '#a855f7'],
  goldPink: ['#ffd166', '#fe2c55'],
  pinkViolet: ['#ff4d8d', '#7c5cff'],
  tealLime: ['#2dd4bf', '#b6f36b'],
  indigoCyan: ['#6366f1', '#22d3ee'],
  skyBlue: ['#38bdf8', '#6366f1'],
  orangePink: ['#fb923c', '#ec4899'],
  mintBlue: ['#34d399', '#38bdf8'],
};

export const ARCH_ACCENTS = {
  'night-owl': ['#6366f1', '#22d3ee'],
  marathoner: ['#fe2c55', '#ff9a3d'],
  researcher: ['#25f4ee', '#6366f1'],
  commentator: ['#f59e0b', '#fe2c55'],
  dealer: ['#ec4899', '#8b5cf6'],
  collector: ['#22c55e', '#25f4ee'],
  fan: ['#fe2c55', '#ec4899'],
  'early-bird': ['#fbbf24', '#fb7185'],
  foodie: ['#fb923c', '#f43f5e'],
  gamer: ['#8b5cf6', '#22d3ee'],
  legend: ['#facc15', '#fe2c55'],
  explorer: ['#38bdf8', '#a855f7'],
};

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg,#25f4ee,#3b82f6)',
  'linear-gradient(135deg,#fe2c55,#ff9a3d)',
  'linear-gradient(135deg,#8b5cf6,#25f4ee)',
  'linear-gradient(135deg,#f59e0b,#fe2c55)',
  'linear-gradient(135deg,#22c55e,#25f4ee)',
  'linear-gradient(135deg,#ec4899,#8b5cf6)',
];

const rv = (i, html) => `<div class="reveal" style="--i:${i}">${html}</div>`;

/** Компактная запись больших чисел для подписи над столбиком: 5712 -> "5,7к" */
function compact(n) {
  if (n < 10000) return fmtNum(n);
  if (n < 1000000) {
    const k = n / 1000;
    return `${(Math.round(k * 10) / 10).toString().replace('.', ',').replace(',0', '')}к`;
  }
  return `${(Math.round(n / 100000) / 10).toString().replace('.', ',')}М`;
}

function linkTag(url, cls, label, icon = '↗') {
  const safe = safeTikTokUrl(url);
  if (!safe) return '';
  return `<a class="${cls}" href="${esc(safe)}" target="_blank" rel="noopener noreferrer">${label} <span aria-hidden="true">${icon}</span></a>`;
}

function avatarMarkup(name, cls) {
  // без loading="lazy": скрытая картинка иначе не грузится, пока не появится на экране
  return `<span class="${cls}" aria-hidden="true"><span class="${cls}-fb">${esc(initialOf(name))}</span><img class="${cls}-img" alt="" decoding="async" hidden></span>`;
}

function watchCard(w, cls, label, shortLabel, opts = {}) {
  const wd = w.at ? WEEKDAYS[(w.at.getDay() + 6) % 7] : '';
  const safeLink = safeTikTokUrl(w.link);
  // Слоты автора и названия остаются в разметке даже без данных из экспорта:
  // app.js заполнит их, когда tikwm вернёт информацию о видео.
  const author = w.author
    ? `<p class="tl-author" data-tl-author>${avatarMarkup(w.author, 'tl-ava')}@${esc(w.author)}</p>`
    : `<p class="tl-author" data-tl-author hidden></p>`;
  const titleClass = w.title ? 'tl-title' : 'tl-title tl-title--muted';
  const fallbackTitle = safeLink ? 'Загружаем видео…' : 'Видео из твоей ленты';
  const title = `<p class="${titleClass}" data-tl-title>${esc(w.title ? truncate(w.title, 96) : opts.titleFallback || fallbackTitle)}</p>`;
  const repeats = opts.repeats > 0
    ? `<p class="rw-head"><span class="rw-x">×${fmtNum(opts.repeats)}</span><span class="rw-lbl">${pluralize(opts.repeats, ['раз', 'раза', 'раз'])} в ленте</span></p>`
    : '';
  const date = w.at ? `<p class="tl-date">${formatDayMonth(w.at)} · ${wd}</p>` : '';
  const ariaLabel = `Смотреть: ${(opts.ariaLabel || label).toLowerCase()}${w.author ? ` — @${w.author}` : ''}`;
  // Превью настоящего видео: обложку и mp4 подставит app.js, когда слайд откроется.
  // Пока данных нет (или сервис недоступен), видна красивая заглушка с кнопкой.
  const media = safeLink
    ? `<button type="button" class="tl-media" data-action="play-video" data-media-url="${esc(safeLink)}" data-media-label="${esc(label)}" data-media-author="${esc(w.author || '')}" data-media-title="${esc(w.title || '')}" aria-label="${esc(ariaLabel)}">
        <span class="tl-media-ph" aria-hidden="true"><span class="tl-play">▶</span></span>
        <img class="tl-cover" alt="" decoding="async" hidden>
        <span class="tl-tag" aria-hidden="true">${esc(shortLabel)}</span>
      </button>`
    : `<div class="tl-media tl-media--empty" aria-hidden="true">
        <span class="tl-media-ph"><span class="tl-ph-ico">🎬</span></span>
        <span class="tl-tag">${esc(shortLabel)}</span>
      </div>`;
  return `<div class="tl-card ${cls}"${safeLink ? ` data-watch-url="${esc(safeLink)}"` : ''}>
    ${media}
    <div class="tl-body">
      ${repeats}
      ${date}
      ${author}
      ${title}
      ${linkTag(safeLink, 'tl-link', 'Открыть в TikTok')}
    </div>
  </div>`;
}

function slideTotal(s) {
  const digits = fmtNum(s.total).length;
  const fs = Math.min(132, Math.floor(400 / (digits * 0.64)));
  // На узких экранах ограничиваем размер по ширине сцены, иначе длинное число вылезает за край
  const fsCss = `min(${fs}px, calc((100vw - 40px) / ${(digits * 0.64).toFixed(2)}))`;
  const hours = formatEstTime(s.estSeconds);
  const unique = s.uniqueVideos && s.uniqueVideos < s.total ? ` · ${fmtNum(s.uniqueVideos)} уникальных роликов` : '';
  return {
    id: 'total',
    accent: ACC.cyanPink,
    html: `<div class="slide-inner">
      <p class="eyebrow reveal" style="--i:0">Главная цифра</p>
      <h2 class="slide-title reveal" style="--i:1">Твоя лента <span class="grad">за год</span></h2>
      <div class="hero-number reveal" style="--i:2">
        <span class="count" data-count="${s.total}" style="font-size:${fsCss}">${fmtNum(s.total)}</span>
      </div>
      <p class="hero-sub reveal" style="--i:3">${plural(s.total, ['видео', 'видео', 'видео'])} в ленте TikTok</p>
      <div class="stat-grid reveal" style="--i:4">
        <div class="stat-card">
          <div class="stat-ico">📅</div>
          <div class="stat-val">${fmtNum(s.activeDays)}<small> / ${s.daysInYear}</small></div>
          <div class="stat-lbl">дней с лентой</div>
        </div>
        <div class="stat-card">
          <div class="stat-ico">⏱️</div>
          <div class="stat-val stat-val--sm">${hours}</div>
          <div class="stat-lbl">у экрана (оценка)</div>
        </div>
      </div>
      <p class="footnote reveal" style="--i:5">≈${'\u00A0'}${Math.max(1, Math.round(s.avgPerDay))} ${plural(Math.round(s.avgPerDay), ['видео', 'видео', 'видео'])} в день${unique}</p>
    </div>`,
  };
}

function slideFirstLast(s) {
  const same = s.total === 1;
  const firstCard = watchCard(s.firstWatch, 'tl-card--first', same ? 'Твоё видео' : 'Первое видео', same ? 'Видео' : 'Первое');
  const lastCard = watchCard(s.lastWatch, 'tl-card--last', 'Последнее видео', 'Последнее');
  const cards = same
    ? `<div class="timeline timeline--single"><div class="tl-item"><div class="tl-dot"></div>${firstCard}</div></div>`
    : `<div class="timeline">
        <div class="tl-item reveal" style="--i:1"><div class="tl-dot"></div>${firstCard}</div>
        <div class="tl-line reveal" style="--i:2" aria-hidden="true"></div>
        <div class="tl-item reveal" style="--i:3"><div class="tl-dot tl-dot--last"></div>${lastCard}</div>
      </div>`;
  return {
    id: 'firstlast',
    accent: ACC.violetCyan,
    html: `<div class="slide-inner">
      <p class="eyebrow reveal" style="--i:0">Хронология</p>
      <h2 class="slide-title reveal" style="--i:0">От первого <span class="grad">до последнего</span></h2>
      ${cards}
      <p class="footnote reveal" style="--i:4">${same
        ? 'С этого видео начался твой год в TikTok'
        : `${pluralize(s.spanDays, ['день', 'дня', 'дней'])} между этими видео — и ${pluralize(s.total, ['видео', 'видео', 'видео'])} внутри`}</p>
    </div>`,
  };
}

function estimatedMonthIdxs(s) {
  return Array.isArray(s.monthlyEstimated) ? s.monthlyEstimated.map((e, i) => (e ? i : -1)).filter((i) => i >= 0) : [];
}

/** [0,1,2] -> "Январь–март" */
function monthRangeLabel(indices, lower = false) {
  const first = MONTHS_NOM[indices[0]];
  const head = lower ? first.toLowerCase() : first;
  if (indices.length === 1) return head;
  return `${head}–${MONTHS_NOM[indices[indices.length - 1]].toLowerCase()}`;
}

function slideMonths(s) {
  const values = Array.isArray(s.monthlyChart) ? s.monthlyChart : s.monthly;
  const estimated = Array.isArray(s.monthlyEstimated) ? s.monthlyEstimated : [];
  const estIdx = estimatedMonthIdxs(s);
  const max = Math.max(...values, 1);
  const bars = values
    .map((v, i) => {
      const h = Math.max(4, Math.round((v / max) * 100));
      const peak = i === s.peakMonth;
      const est = !!estimated[i];
      const cls = ['mbar', peak ? 'peak' : '', est ? 'est' : ''].filter(Boolean).join(' ');
      const title = `${MONTHS_NOM[i]} — ${est ? '≈ ' : ''}${pluralize(v, ['видео', 'видео', 'видео'])}${est ? ' (оценка)' : ''}`;
      return `<div class="${cls}" title="${title}">
        <span class="mbar-val">${peak ? `${est ? '≈' : ''}${compact(v)}` : ''}</span>
        <i style="--h:${h}%;--d:${i * 45}ms"></i>
        <span class="mbar-lbl">${MONTHS_SHORT[i]}</span>
      </div>`;
    })
    .join('');
  const quietV = s.monthly[s.quietMonth];
  const quietNote = estIdx.length ? ' · без неполных месяцев' : '';
  return {
    id: 'months',
    accent: ACC.pinkOrange,
    html: `<div class="slide-inner">
      <p class="eyebrow reveal" style="--i:0">Динамика</p>
      <h2 class="slide-title reveal" style="--i:1">Твой год <span class="grad">по месяцам</span></h2>
      <div class="months-chart reveal" style="--i:2" role="img" aria-label="График просмотров по месяцам: пик в ${MONTHS_GEN[s.peakMonth]}${estIdx.length ? '; заштрихованные столбики — оценка' : ''}">${bars}</div>
      <div class="callout-row reveal" style="--i:3">
        <div class="callout callout--hot">
          <span class="callout-lbl">🔥 Пик года</span>
          <b>${MONTHS_NOM[s.peakMonth]}</b>
          <span>${pluralize(s.monthly[s.peakMonth], ['видео', 'видео', 'видео'])} · ${s.monthPeakPct}% года</span>
        </div>
        <div class="callout">
          <span class="callout-lbl">😴 Самый тихий</span>
          <b>${MONTHS_NOM[s.quietMonth]}</b>
          <span>${pluralize(quietV, ['видео', 'видео', 'видео'])}${quietNote}</span>
        </div>
      </div>
      ${estIdx.length ? `<p class="months-note reveal" style="--i:4"><b>${monthRangeLabel(estIdx)}</b> — оценка по среднему темпу просмотров: полных данных в выгрузке TikTok за эти месяцы нет (история хранится около 180 дней).</p>` : ''}
    </div>`,
  };
}

function slideRhythm(s) {
  const max = Math.max(...s.hourly, 1);
  const bars = s.hourly
    .map((v, i) => {
      const h = Math.max(5, Math.round((v / max) * 100));
      const peak = i === s.peakHour;
      return `<i class="hbar ${peak ? 'peak' : ''}" style="--h:${h}%;--d:${i * 20}ms" title="${pad2(i)}:00 — ${pluralize(v, ['видео', 'видео', 'видео'])}"></i>`;
    })
    .join('');
  return {
    id: 'rhythm',
    accent: ACC.blueViolet,
    html: `<div class="slide-inner">
      <p class="eyebrow reveal" style="--i:0">Ритм</p>
      <h2 class="slide-title reveal" style="--i:1">Твой <span class="grad">час пик</span></h2>
      <div class="peak-hour reveal" style="--i:2">
        <span class="peak-time">${pad2(s.peakHour)}:00</span>
        <span class="peak-lbl">чаще всего лента открывалась именно в это время</span>
      </div>
      <div class="hours reveal" style="--i:3" role="img" aria-label="Активность по часам суток, пик в ${pad2(s.peakHour)}:00">${bars}</div>
      <div class="hours-axis reveal" style="--i:3" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div>
      <div class="mini-grid reveal" style="--i:4">
        <div class="mini-card"><span class="mini-ico">🌙</span><b>${s.nightPct}%</b><span>ночью, 00–05</span></div>
        <div class="mini-card"><span class="mini-ico">📅</span><b class="mini-word">${WEEKDAYS[s.peakWeekday]}</b><span>любимый день · ${s.wdPeakPct}%</span></div>
        <div class="mini-card"><span class="mini-ico">🌇</span><b>${s.eveningPct}%</b><span>вечером, 18–24</span></div>
      </div>
    </div>`,
  };
}

function slideCreators(s) {
  const list = s.creators.slice(0, 5);
  const max = list[0].count;
  const rows = list
    .map((c, i) => {
      const w = Math.max(8, Math.round((c.count / max) * 100));
      const badge = i === 0 ? '👑' : i === 1 ? '🥈' : i === 2 ? '🥉' : String(i + 1);
      const link = safeTikTokUrl(c.link);
      const avatar = link
        ? `<img class="c-ava-img" alt="" decoding="async" data-avatar-name="${esc(c.name)}" data-avatar-link="${esc(link)}" hidden>`
        : '';
      return `<li class="creator ${i === 0 ? 'top' : ''} reveal" style="--i:${i + 2}">
        <span class="c-rank" aria-hidden="true">${badge}</span>
        <span class="c-ava" style="background:${AVATAR_GRADIENTS[i % AVATAR_GRADIENTS.length]}"><span class="c-ava-fb" aria-hidden="true">${esc(initialOf(c.name))}</span>${avatar}</span>
        <div class="c-main">
          <div class="c-line"><b class="c-name">@${esc(c.name)}</b><span class="c-count">${fmtNum(c.count)}</span></div>
          <div class="c-bar"><i style="--w:${w}%;--d:${160 + i * 90}ms"></i></div>
        </div>
      </li>`;
    })
    .join('');
  const shownShare = Math.round((list.reduce((a, c) => a + c.count, 0) / Math.max(1, s.withAuthor)) * 100);
  return {
    id: 'creators',
    accent: ACC.goldPink,
    html: `<div class="slide-inner">
      <p class="eyebrow reveal" style="--i:0">Любимчики</p>
      <h2 class="slide-title reveal" style="--i:1">Авторы, которым ты <span class="grad">доверяешь ленту</span></h2>
      <ol class="creator-list">${rows}</ol>
      <p class="footnote reveal" style="--i:7">На топ-${list.length} авторов пришлось ${shownShare}% всех просмотров</p>
    </div>`,
  };
}

function slideRewatched(s) {
  const cards = s.rewatched
    .map(
      (v, i) => `<div class="rw-item reveal" style="--i:${i + 2}">${watchCard(
        v,
        'tl-card--rewatch',
        'Пересмотренное видео',
        'Снова',
        { repeats: v.count, ariaLabel: `Видео, просмотренное ${fmtNum(v.count)} раз` },
      )}</div>`,
    )
    .join('');
  return {
    id: 'rewatched',
    accent: ACC.pinkViolet,
    html: `<div class="slide-inner">
      <p class="eyebrow reveal" style="--i:0">Пересмотры</p>
      <h2 class="slide-title reveal" style="--i:1">Пересмотрено <span class="grad">до дыр</span></h2>
      <p class="lead reveal" style="--i:1">Ролики, которые лента открывала чаще всего. Нажми на обложку — включим прямо здесь.</p>
      <div class="rw-list">${cards}</div>
    </div>`,
  };
}

function slideThemes(s) {
  const cats = s.categories;
  const tags = s.hashtags;
  const maxC = cats.length ? cats[0].count : 1;
  const catRows = cats
    .map(
      (c, i) => `<li class="theme-row reveal" style="--i:${i + 2}">
        <span class="t-name"><span class="t-emoji" aria-hidden="true">${c.emoji}</span>${esc(c.name)}</span>
        <span class="t-bar"><i style="--w:${Math.max(8, Math.round((c.count / maxC) * 100))}%;--d:${140 + i * 90}ms"></i></span>
        <span class="t-pct">${c.pct}%</span>
      </li>`,
    )
    .join('');
  const tagCloud = tags.length
    ? `<div class="tag-cloud reveal" style="--i:${cats.length + 3}">${tags
        .slice(0, 8)
        .map((t, i) => `<span class="tag tag-${Math.min(3, Math.floor(i / 2))}">#${esc(t.tag)}</span>`)
        .join('')}</div>`
    : '';
  return {
    id: 'themes',
    accent: ACC.tealLime,
    html: `<div class="slide-inner">
      <p class="eyebrow reveal" style="--i:0">Интересы</p>
      <h2 class="slide-title reveal" style="--i:1">Твои <span class="grad">темы года</span></h2>
      ${cats.length ? `<ul class="theme-list">${catRows}</ul>` : ''}
      ${tags.length ? `<p class="sub-label reveal" style="--i:${cats.length + 3}">Главные хэштеги</p>${tagCloud}` : ''}
      <p class="footnote reveal" style="--i:${cats.length + 5}">Определено по заголовкам видео из истории просмотров</p>
    </div>`,
  };
}

function slideLikes(s) {
  const likes = s.likes;
  const favorites = s.favorites;
  let main;
  if (likes.count > 0) {
    let text;
    if (likes.everyN <= 1) text = 'Каждый ролик в ленте получил ❤️';
    else if (likes.everyN <= 3) text = `Почти каждый ${likes.everyN}-й ролик получил ❤️`;
    else text = `Сердечко улетало примерно каждому ${likes.everyN}-му ролику`;
    main = `<div class="big-row reveal" style="--i:2">
        <span class="big-emoji" aria-hidden="true">❤️</span>
        <span class="count big-num" data-count="${likes.count}">${fmtNum(likes.count)}</span>
        <span class="big-lbl">${plural(likes.count, ['лайк', 'лайка', 'лайков'])} за год</span>
      </div>
      <p class="lead reveal" style="--i:3">${text}</p>`;
  } else {
    main = `<div class="big-row reveal" style="--i:2">
        <span class="big-emoji" aria-hidden="true">💾</span>
        <span class="count big-num" data-count="${favorites.count}">${fmtNum(favorites.count)}</span>
        <span class="big-lbl">${plural(favorites.count, ['видео', 'видео', 'видео'])} в избранном</span>
      </div>`;
  }
  const cards = [];
  if (likes.topCreator) {
    cards.push(`<div class="stat-card stat-card--wide">
      <div class="stat-ico">💘</div>
      <div class="stat-val stat-val--sm">@${esc(likes.topCreator.name)}</div>
      <div class="stat-lbl">${pluralize(likes.topCreator.count, ['лайк', 'лайка', 'лайков'])} — чаще всего</div>
    </div>`);
  }
  if (likes.count > 0 && favorites.count > 0) {
    cards.push(`<div class="stat-card">
      <div class="stat-ico">💾</div>
      <div class="stat-val">${fmtNum(favorites.count)}</div>
      <div class="stat-lbl">${plural(favorites.count, ['видео', 'видео', 'видео'])} в избранном</div>
    </div>`);
  } else if (likes.count === 0 && favorites.count > 0) {
    cards.push(`<div class="stat-card stat-card--wide">
      <div class="stat-ico">💾</div>
      <div class="stat-val">${fmtNum(favorites.count)}</div>
      <div class="stat-lbl">лучших роликов — в избранном</div>
    </div>`);
  }
  return {
    id: 'likes',
    accent: ACC.pinkOrange,
    html: `<div class="slide-inner">
      <p class="eyebrow reveal" style="--i:0">Реакции</p>
      <h2 class="slide-title reveal" style="--i:1">Сердце <span class="grad">не молчит</span></h2>
      ${main}
      ${cards.length ? `<div class="stat-grid stat-grid--likes reveal" style="--i:4">${cards.join('')}</div>` : ''}
    </div>`,
  };
}

function slideSearches(s) {
  const q = s.searches;
  let block;
  if (q.repeated.length) {
    const max = q.repeated[0].count;
    block = `<ol class="query-list reveal" style="--i:3">${q.repeated
      .map(
        (r, i) => `<li class="query ${i === 0 ? 'top' : ''}">
          <span class="q-rank">${i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'}</span>
          <span class="q-term">${esc(truncate(r.term, 46))}</span>
          <span class="q-count">×${fmtNum(r.count)}</span>
          <span class="q-bar"><i style="--w:${Math.max(10, Math.round((r.count / max) * 100))}%;--d:${160 + i * 90}ms"></i></span>
        </li>`,
      )
      .join('')}</ol>`;
  } else if (q.recent.length) {
    block = `<div class="tag-cloud tag-cloud--queries reveal" style="--i:3">${q.recent
      .slice(0, 4)
      .map((t, i) => `<span class="tag tag-${Math.min(3, i)}">${esc(truncate(t, 40))}</span>`)
      .join('')}</div>`;
  } else {
    block = '';
  }
  const longest = q.longest
    ? `<div class="quote-card reveal" style="--i:4">
        <p class="quote-lbl">Самый длинный запрос</p>
        <p class="quote-text">«${esc(truncate(q.longest.term, 88))}»</p>
        <p class="quote-meta">${formatDayMonth(q.longest.at)} · ${q.longest.length} ${plural(q.longest.length, ['символ', 'символа', 'символов'])}</p>
      </div>`
    : '';
  return {
    id: 'searches',
    accent: ACC.indigoCyan,
    html: `<div class="slide-inner">
      <p class="eyebrow reveal" style="--i:0">Поиск</p>
      <h2 class="slide-title reveal" style="--i:1">Твои <span class="grad">запросы</span></h2>
      <p class="lead reveal" style="--i:2">${pluralize(q.count, ['запрос', 'запроса', 'запросов'])} за год · ${fmtNum(q.unique)} ${plural(q.unique, ['уникальный', 'уникальных', 'уникальных'])}</p>
      ${block}
      ${longest}
      ${q.nightCount > 0 ? `<p class="footnote reveal" style="--i:5">🌙 Ночных поисков: ${fmtNum(q.nightCount)} (${q.nightPct}%)</p>` : ''}
    </div>`,
  };
}

function slideComments(s) {
  const c = s.comments;
  const emojis = c.emojis.length
    ? `<div class="emoji-row reveal" style="--i:3" aria-label="Любимые эмодзи в комментариях">${c.emojis
        .map((e) => `<span class="emoji-big" title="${e.count} раз">${e.emoji}</span>`)
        .join('')}</div>`
    : '';
  const quote = c.longest
    ? `<div class="quote-card quote-card--comment reveal" style="--i:4">
        <p class="quote-lbl">Самый длинный комментарий</p>
        <p class="quote-text">«${esc(truncate(c.longest.text, 140))}»</p>
        <p class="quote-meta">${formatDayMonth(c.longest.at)} · ${c.longest.text.length} ${plural(c.longest.text.length, ['символ', 'символа', 'символов'])}</p>
      </div>`
    : '';
  return {
    id: 'comments',
    accent: ACC.orangePink,
    html: `<div class="slide-inner">
      <p class="eyebrow reveal" style="--i:0">Комментарии</p>
      <h2 class="slide-title reveal" style="--i:1">Слово <span class="grad">не воробей</span></h2>
      <div class="big-row reveal" style="--i:2">
        <span class="big-emoji" aria-hidden="true">💬</span>
        <span class="count big-num" data-count="${c.count}">${fmtNum(c.count)}</span>
        <span class="big-lbl">${plural(c.count, ['комментарий', 'комментария', 'комментариев'])} за год</span>
      </div>
      ${emojis}
      ${quote}
      ${c.nightPct > 0 ? `<p class="footnote reveal" style="--i:5">🌙 ${c.nightPct}% комментариев написано между полуночью и пятью утра</p>` : ''}
    </div>`,
  };
}

function slideRecords(s) {
  const streak = s.longestStreak;
  const streakStart = dateFromKey(streak.startKey);
  const streakEnd = dateFromKey(streak.endKey);
  const peakDate = dateFromKey(s.peakDay.key);
  const session = s.longestSession;
  const sessionDate = session ? dateFromKey(session.date) : null;
  const late = s.latestClock;

  const cards = [
    {
      ico: '🔥', lbl: 'Самый активный день',
      big: formatDayMonth(peakDate), small: false,
      sub: pluralize(s.peakDay.count, ['видео', 'видео', 'видео']),
    },
    {
      ico: '📈', lbl: 'Лучшая серия',
      big: fmtNum(streak.days), unit: plural(streak.days, ['день', 'дня', 'дней']) + ' подряд',
      sub: streak.days > 1 ? `${formatDayMonth(streakStart)} — ${formatDayMonth(streakEnd)}` : formatDayMonth(streakStart),
    },
  ];
  if (session) {
    cards.push({
      ico: '🚀', lbl: 'Марафон за один присест',
      big: fmtNum(session.videos), unit: plural(session.videos, ['видео', 'видео', 'видео']),
      sub: `${formatDayMonth(sessionDate)} · ${session.start}–${session.end}`,
    });
  }
  if (late) {
    cards.push({
      ico: '🦉', lbl: 'Самый поздний просмотр',
      big: hhmm(late.at), small: false,
      sub: formatDayMonth(late.at),
    });
  }
  const html = cards
    .slice(0, 4)
    .map(
      (c, i) => `<div class="record-card reveal" style="--i:${i + 2}">
        <span class="record-ico" aria-hidden="true">${c.ico}</span>
        <span class="record-lbl">${c.lbl}</span>
        <div class="record-big ${c.small ? 'record-big--sm' : ''}">${esc(c.big)}${c.unit ? ` <small>${esc(c.unit)}</small>` : ''}</div>
        <span class="record-sub">${esc(c.sub)}</span>
      </div>`,
    )
    .join('');
  return {
    id: 'records',
    accent: ACC.limeCyan,
    html: `<div class="slide-inner">
      <p class="eyebrow reveal" style="--i:0">Рекорды</p>
      <h2 class="slide-title reveal" style="--i:1">Рекорды <span class="grad">года</span></h2>
      <div class="records-grid">${html}</div>
    </div>`,
  };
}

function slideArchetype(s) {
  const a = s.archetype;
  return {
    id: 'archetype',
    accent: ARCH_ACCENTS[a.id] || ACC.violetCyan,
    confetti: 80,
    html: `<div class="slide-inner slide-inner--center arch">
      <p class="eyebrow reveal" style="--i:0">Твой тип зрителя</p>
      <div class="arch-orb reveal" style="--i:1"><span aria-hidden="true">${a.emoji}</span></div>
      <h2 class="arch-title reveal" style="--i:2">${esc(a.title)}</h2>
      <p class="arch-desc reveal" style="--i:3">${esc(a.desc)}</p>
      <div class="chip-row reveal" style="--i:4">${a.chips.map((c) => `<span class="chip">${esc(c)}</span>`).join('')}</div>
      ${a.runnerUp ? `<p class="arch-runner reveal" style="--i:5">Ещё немного ты — ${a.runnerUp.emoji} ${esc(a.runnerUp.title)}</p>` : ''}
    </div>`,
  };
}

function slideFinal(s, opts) {
  const a = s.archetype;
  const cells = [];
  cells.push([fmtNum(s.total), 'видео за год', false]);
  cells.push([fmtNum(s.activeDays), 'дней с лентой', false]);
  cells.push([formatEstTime(s.estSeconds), 'у экрана (оценка)', false]);
  if (s.creators.length) cells.push([`@${truncate(s.creators[0].name, 18)}`, 'любимый автор', true]);
  cells.push([MONTHS_NOM[s.peakMonth], 'пик года', true]);
  cells.push([`${a.emoji} ${a.title}`, 'твой тип', true]);
  const grid = cells
    .map(
      ([val, lbl, small], i) => `<div class="sum-card reveal" style="--i:${i + 2}">
        <b class="${small ? 'sum-val--sm' : ''}">${esc(val)}</b>
        <span>${lbl}</span>
      </div>`,
    )
    .join('');
  return {
    id: 'final',
    accent: ARCH_ACCENTS[a.id] || ACC.cyanPink,
    confetti: 140,
    html: `<div class="slide-inner">
      <p class="eyebrow reveal" style="--i:0">Итоги</p>
      <h2 class="slide-title reveal" style="--i:1">Твой ${s.year} <span class="grad">в цифрах</span></h2>
      <div class="summary-grid">${grid}</div>
      <div class="final-actions reveal" style="--i:8">
        <button type="button" class="btn btn-primary btn-block" data-action="card">
          <span aria-hidden="true">📸</span> Скачать карточку
        </button>
        <button type="button" class="btn btn-ghost btn-block" data-action="share">
          <span aria-hidden="true">🔗</span> Поделиться
        </button>
      </div>
      <div class="final-links reveal" style="--i:9">
        <button type="button" class="linkbtn" data-action="restart">Пройти заново</button>
        <span aria-hidden="true">·</span>
        <button type="button" class="linkbtn" data-action="upload">Загрузить другой файл</button>
      </div>
      <p class="footnote reveal" style="--i:10">${opts.demo
        ? 'Это были демо-данные. Загрузи свой экспорт, чтобы увидеть настоящий recap.'
        : 'Файлы обработаны локально в твоём браузере. Видео и аватарки — по публичным ссылкам через tikwm.com.'}</p>
    </div>`,
  };
}

function slideThanks() {
  return {
    id: 'thanks',
    accent: ['#ffd166', '#ff7aa8'],
    confetti: 70,
    html: `<div class="slide-inner slide-inner--center thanks">
      <p class="eyebrow reveal" style="--i:0">Спасибо за компанию</p>
      <div class="thanks-orb reveal" style="--i:1"><span aria-hidden="true">💌</span></div>
      <h2 class="thanks-title reveal" style="--i:2">Спасибо, что <span class="grad">листаешь Recap</span></h2>
      <p class="thanks-text reveal" style="--i:3">Recap 2026 существует благодаря тебе. Если было полезно — подпишись на Telegram-канал: там новые проекты, обновления и то, что не поместилось в слайды.</p>
      <a class="thanks-btn reveal" style="--i:4" href="https://t.me/cherebuhh_tv" target="_blank" rel="noopener noreferrer" aria-label="Подписаться на Telegram-канал @cherebuhh_tv">
        <svg viewBox="0 0 512 512" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M446.7 98.6 30.3 259.1c-28.4 11.5-28.2 25.9-5.2 32.7l107 33.4 247.6-156.2c11.6-7.1 22.3-3.3 13.5 4.5L196.9 352.2l-4.2 110.1c6.2 0 8.9-2.3 12.3-5.6l29.6-28.7 61.5 45.4c11.3 6.2 19.4 3 22.2-10.5L446.7 98.6Z"/></svg>
        <span class="thanks-btn-text"><b>Подписаться на канал</b><small>@cherebuhh_tv</small></span>
        <span class="thanks-btn-arrow" aria-hidden="true">→</span>
      </a>
      <p class="thanks-sign reveal" style="--i:5">Автор проекта — <b>@cherebuhh</b></p>
      <div class="thanks-links reveal" style="--i:6">
        <button type="button" class="linkbtn" data-action="restart">Пройти заново</button>
        <span aria-hidden="true">·</span>
        <button type="button" class="linkbtn" data-action="upload">Загрузить другой файл</button>
      </div>
    </div>`,
  };
}

/**
 * @param {object} s — результат computeStats
 * @param {{demo?: boolean, username?: string}} opts
 */
export function buildSlides(s, opts = {}) {
  const username = opts.username || '';
  const demo = !!opts.demo;
  const ys = String(s.year);
  const slides = [];

  // 1. Интро
  const estIdx = estimatedMonthIdxs(s);
  const introWarning = !demo
    ? `<p class="intro-note reveal" style="--i:5"><span aria-hidden="true">⚠️</span> ${
        estIdx.length
          ? `TikTok хранит историю просмотров около 180 дней, поэтому ${monthRangeLabel(estIdx, true)} на графике — приблизительная оценка, а итоги года могут быть неполными и неточными.`
          : 'Данные из экспорта TikTok могут быть неполными и неточными: история просмотров хранится ограниченное время, а часть показателей рассчитана приблизительно.'
      }</p>`
    : '';
  slides.push({
    id: 'intro',
    accent: ACC.cyanPink,
    html: `<div class="slide-inner slide-inner--center intro">
      <div class="intro-orb" aria-hidden="true"></div>
      <p class="eyebrow reveal" style="--i:0">${demo ? 'Демо-режим' : 'Персональный recap'} · ${s.year}</p>
      <div class="intro-year reveal" style="--i:1" aria-label="${s.year}"><span>${esc(ys.slice(0, 2))}</span><span class="grad">${esc(ys.slice(2))}</span></div>
      <h1 class="intro-title reveal" style="--i:2">Твой год<br>в&nbsp;TikTok</h1>
      <p class="intro-user reveal" style="--i:3">${username ? `@${esc(username)}` : 'Твои личные итоги'}</p>
      <p class="intro-range reveal" style="--i:4">${formatDateRange(s.firstWatch.at, s.lastWatch.at)}</p>
      ${introWarning}
      <div class="intro-hint reveal" style="--i:${introWarning ? 6 : 5}"><span>Листай вперёд</span><span class="hint-arrow" aria-hidden="true">→</span></div>
    </div>`,
  });

  slides.push(slideTotal(s));
  slides.push(slideFirstLast(s));
  slides.push(slideMonths(s));
  slides.push(slideRhythm(s));
  if (s.creators.length >= 3) slides.push(slideCreators(s));
  if (s.rewatched.length) slides.push(slideRewatched(s));
  if (s.categories.length || s.hashtags.length) slides.push(slideThemes(s));
  if (s.likes.count > 0 || s.favorites.count > 0) slides.push(slideLikes(s));
  if (s.searches.count > 0) slides.push(slideSearches(s));
  if (s.comments.count > 0) slides.push(slideComments(s));
  // Слайд про пересылки убран: пользователям он неинтересен, статистика шаринга остаётся в данных.
  slides.push(slideRecords(s));
  slides.push(slideArchetype(s));
  slides.push(slideFinal(s, { demo }));
  // Последний слайд: благодарность и Telegram-канал автора
  slides.push(slideThanks());

  return slides;
}
