import test from 'node:test';
import assert from 'node:assert/strict';

import { parseExport } from '../js/parser.js';
import { computeStats, availableYears, CATEGORIES } from '../js/stats.js';
import { buildDemoFiles } from '../js/demo.js';
import {
  fmtNum, plural, pluralize, escapeHtml, safeTikTokUrl, truncate,
  formatEstTime, formatDateRange, dateKey,
} from '../js/format.js';

/** Строит строку даты TikTok (UTC), соответствующую локальным компонентам */
function tt(localDate) {
  const p = (n) => String(n).padStart(2, '0');
  return `${localDate.getUTCFullYear()}-${p(localDate.getUTCMonth() + 1)}-${p(localDate.getUTCDate())} ${p(localDate.getUTCHours())}:${p(localDate.getUTCMinutes())}:${p(localDate.getUTCSeconds())}`;
}

function w(y, mo, d, h, mi, link, title = '') {
  const at = new Date(y, mo - 1, d, h, mi, 0);
  const id = (/(\d{6,})\/?$/.exec(link) || [])[1] || '';
  const author = (/tiktok\.com\/@([^/]+)\//.exec(link) || [])[1] || '';
  return { Date: tt(at), Link: link, Title: title, _id: id, _author: author };
}

const link = (handle, id) => `https://www.tiktok.com/@${handle}/video/${id}`;

test('fmtNum / plural / pluralize', () => {
  assert.equal(fmtNum(1234567), '1\u00A0234\u00A0567');
  assert.equal(fmtNum(12), '12');
  assert.equal(plural(1, ['видео', 'видео', 'видео']), 'видео');
  assert.equal(plural(21, ['лайк', 'лайка', 'лайков']), 'лайк');
  assert.equal(plural(22, ['лайк', 'лайка', 'лайков']), 'лайка');
  assert.equal(plural(11, ['лайк', 'лайка', 'лайков']), 'лайков');
  assert.equal(plural(5, ['лайк', 'лайка', 'лайков']), 'лайков');
  assert.equal(pluralize(2, ['день', 'дня', 'дней']), '2\u00A0дня');
});

test('escapeHtml и safeTikTokUrl защищают от XSS', () => {
  assert.equal(escapeHtml('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  assert.equal(safeTikTokUrl('https://www.tiktok.com/@a/video/123'), 'https://www.tiktok.com/@a/video/123');
  assert.equal(safeTikTokUrl('javascript:alert(1)'), null);
  assert.equal(safeTikTokUrl('https://evil.com/tiktok.com'), null);
  assert.equal(safeTikTokUrl('https://tiktok.com.evil.com/x'), null);
  assert.equal(safeTikTokUrl('https://vm.tiktok.com/ZMabc/'), 'https://vm.tiktok.com/ZMabc/');
  // В реальном экспорте история просмотров хранит ссылки на tiktokv.com/share/video/...
  assert.equal(
    safeTikTokUrl('https://www.tiktokv.com/share/video/7632381653184187656/'),
    'https://www.tiktokv.com/share/video/7632381653184187656/',
  );
  assert.equal(safeTikTokUrl('https://tiktokv.com.evil.com/x'), null);
  assert.equal(safeTikTokUrl('https://eviltiktokv.com/x'), null);
});

test('truncate / formatEstTime / formatDateRange', () => {
  assert.equal(truncate('коротко', 20), 'коротко');
  assert.ok(truncate('очень длинный заголовок видео, который не влезает', 20).endsWith('…'));
  assert.equal(formatEstTime(30), '≈\u00A01\u00A0мин');
  assert.equal(formatEstTime(3.5 * 3600), '≈\u00A03,5\u00A0ч');
  assert.equal(formatEstTime(61 * 3600), '≈\u00A061\u00A0ч');
  const a = new Date(2026, 0, 1);
  const b = new Date(2026, 11, 25);
  assert.equal(formatDateRange(a, b), '1\u00A0января — 25\u00A0декабря');
  const c = new Date(2026, 4, 3);
  const d = new Date(2026, 4, 17);
  assert.equal(formatDateRange(c, d), '3 — 17\u00A0мая');
  assert.equal(dateKey(c), '2026-05-03');
});

test('computeStats: базовые метрики, фильтр по году и паттерны времени', () => {
  const watches = [
    w(2025, 12, 31, 23, 50, link('old', '7000000000000000001'), 'Старое'),
    w(2026, 1, 10, 21, 0, link('anna', '7000000000000000010'), 'Кот украл еду #коты #смешное'),
    w(2026, 1, 10, 21, 1, link('boris', '7000000000000000011'), 'Рецепт пасты #рецепт #паста'),
    w(2026, 1, 10, 21, 2, link('anna', '7000000000000000010'), 'Кот украл еду #коты #смешное'),
    w(2026, 1, 11, 3, 30, link('anna', '7000000000000000012'), 'Ночной мем #мемы'),
    w(2026, 1, 12, 12, 0, link('dina', '7000000000000000013'), 'Тренировка на 15 минут #спорт'),
    w(2026, 1, 13, 22, 0, link('anna', '7000000000000000014'), 'Ещё один кот #коты'),
    w(2026, 2, 1, 12, 0, link('boris', '7000000000000000011'), 'Рецепт пасты #рецепт #паста'),
    w(2027, 1, 1, 12, 0, link('old', '7000000000000000002'), 'Будущее'),
  ];
  const ds = parseExport([{ name: 'video_browsing_history.json', text: JSON.stringify(watches) }]);
  assert.deepEqual(availableYears(ds), [2027, 2026, 2025]);

  const s = computeStats(ds, 2026);
  assert.equal(s.total, 7);
  assert.equal(s.uniqueVideos, 5);
  assert.equal(s.activeDays, 5);
  assert.equal(s.daysInYear, 365);
  assert.equal(s.spanDays, 23); // 10 января — 1 февраля
  assert.equal(s.monthly[0], 6);
  assert.equal(s.monthly[1], 1);
  assert.equal(s.peakMonth, 0);
  assert.equal(s.quietMonth, 1, 'самый тихий — февраль среди месяцев с данными, а не пустой март');
  assert.ok(s.monthlyEstimated.every((e) => e === false), 'на коротком отрывке месяцы не достраиваются');
  assert.deepEqual(s.monthlyChart, s.monthly);
  assert.equal(s.hourly[21], 3);
  assert.equal(s.peakHour, 21);
  assert.equal(s.nightCount, 1);
  assert.equal(s.nightPct, 14);
  assert.equal(s.weekday[5], 3, 'суббота (10 января 2026)');
  assert.equal(s.peakWeekday, 5);
  assert.equal(s.peakDay.key, '2026-01-10');
  assert.equal(s.peakDay.count, 3);
  assert.equal(s.longestStreak.days, 4);
  assert.equal(s.longestStreak.startKey, '2026-01-10');
  assert.equal(s.longestStreak.endKey, '2026-01-13');

  // сессии: 10 янв (3 видео, разрыв 1 мин), 11 янв (ночью), 12 янв, 13 янв, 1 фев
  assert.equal(s.longestSession.videos, 3);
  assert.equal(s.longestSession.date, '2026-01-10');
  assert.equal(s.sessionsCount, 5);

  assert.equal(s.creators[0].name, 'anna');
  assert.equal(s.creators[0].count, 4);
  assert.equal(s.creators[0].pct, Math.round((4 / 7) * 1000) / 10);
  assert.equal(s.creators[0].link, link('anna', '7000000000000000010'));
  assert.equal(s.creators.find((c) => c.name === 'boris').link, link('boris', '7000000000000000011'));
  assert.equal(s.withAuthor, 7);

  assert.equal(s.rewatched.length, 2);
  assert.equal(s.rewatched[0].title, 'Кот украл еду #коты #смешное');
  assert.equal(s.rewatched[0].count, 2);
  assert.equal(s.rewatched[1].count, 2);

  assert.equal(s.hashtags[0].tag, 'коты');
  assert.equal(s.hashtags[0].count, 3);
  assert.equal(s.categories[0].id, 'pets');
  assert.equal(s.categories[0].count, 3);
  assert.equal(s.latestClock.minutes, 22 * 60);
});

test('computeStats: лайки, поиски, комментарии, шаринги', () => {
  const watches = [];
  for (let i = 0; i < 20; i++) {
    watches.push(w(2026, 3, 1 + (i % 10), 15, i, link('anna', '71000000000000000' + String(10 + (i % 8))), 'Видео #тест'));
  }
  const likes = [
    { Date: tt(new Date(2026, 2, 2, 10, 0)), Link: link('anna', '7100000000000000010') },
    { Date: tt(new Date(2026, 2, 3, 10, 0)), Link: link('boris', '7100000000000000011') },
    { Date: tt(new Date(2026, 2, 4, 10, 0)), Link: link('anna', '7100000000000000012') },
    { Date: tt(new Date(2025, 2, 4, 10, 0)), Link: link('old', '7100000000000000013') },
  ];
  const favorites = [{ Date: tt(new Date(2026, 2, 2, 10, 0)), Link: link('anna', '7100000000000000010') }];
  const ld = (y, mo, d, h, mi = 0) => tt(new Date(y, mo - 1, d, h, mi));
  const searches = [
    [ld(2026, 3, 5, 14), 'рецепт пасты'],
    [ld(2026, 3, 6, 2), 'рецепт пасты'],
    [ld(2026, 3, 7, 14), 'смешные коты'],
    [ld(2026, 3, 8, 14), 'рецепт пасты'],
    [ld(2026, 3, 9, 14), 'как перестать откладывать дела на потом'],
    [ld(2026, 2, 1, 14), 'смешные коты'],
    [ld(2025, 3, 9, 14), 'прошлый год'],
  ].map(([Date, SearchTerm]) => ({ Date, SearchTerm }));
  const comments = [
    { Date: ld(2026, 4, 1, 12), comment: 'Огонь 🔥🔥 и ещё раз 🔥' },
    { Date: ld(2026, 4, 2, 2), comment: 'Очень длинный комментарий, который точно должен победить' },
    { Date: ld(2026, 4, 3, 12), comment: 'N/A' },
  ];
  const shares = [
    { Date: '2026-05-01 12:00:00', SharedContent: link('anna', '7100000000000000010'), Link: link('anna', '7100000000000000010'), Method: 'chat' },
    { Date: '2026-05-02 12:00:00', Link: link('anna', '7100000000000000010'), Method: 'chat' },
    { Date: '2026-05-03 12:00:00', Link: link('boris', '7100000000000000011'), Method: 'telegram' },
    { Date: '2026-05-04 12:00:00', Link: link('boris', '7100000000000000011'), Method: 'что-то новое' },
  ];

  const ds = parseExport([
    { name: 'video_browsing_history.json', text: JSON.stringify(watches) },
    { name: 'liked_videos.json', text: JSON.stringify(likes) },
    { name: 'favorites.json', text: JSON.stringify(favorites) },
    { name: 'search_history.json', text: JSON.stringify(searches) },
    { name: 'comment_history.json', text: JSON.stringify(comments) },
    { name: 'share_history.json', text: JSON.stringify(shares) },
  ]);
  const s = computeStats(ds, 2026);

  assert.equal(s.likes.count, 3);
  assert.equal(s.likes.topCreator.name, 'anna');
  assert.equal(s.likes.topCreator.count, 2);
  assert.equal(s.likes.everyN, Math.round(20 / 3));
  assert.equal(s.favorites.count, 1);

  assert.equal(s.searches.count, 6);
  assert.equal(s.searches.unique, 3);
  assert.equal(s.searches.repeated[0].term, 'рецепт пасты');
  assert.equal(s.searches.repeated[0].count, 3);
  assert.equal(s.searches.repeated[1].term, 'смешные коты');
  assert.equal(s.searches.recent[0], 'как перестать откладывать дела на потом');
  assert.equal(s.searches.longest.term, 'как перестать откладывать дела на потом');
  assert.equal(s.searches.nightCount, 1);

  assert.equal(s.comments.count, 3);
  assert.equal(s.comments.withText, 2);
  assert.ok(s.comments.longest.text.startsWith('Очень длинный'));
  assert.equal(s.comments.nightCount, 1);
  assert.equal(s.comments.emojis[0].emoji, '🔥');
  assert.equal(s.comments.emojis[0].count, 3);

  assert.equal(s.shares.count, 4);
  assert.equal(s.shares.methods[0].label, 'В личные сообщения');
  assert.equal(s.shares.methods[0].count, 2);
  assert.equal(s.shares.topAuthor.name, 'anna');
  assert.equal(s.shares.topAuthor.count, 2);
  assert.equal(s.shares.videos, 4);

  assert.ok(s.archetype && typeof s.archetype.title === 'string');
  assert.equal(s.archetype.chips.length, 3);
  assert.ok(s.archetype.chips.every((c) => typeof c === 'string' && c.length > 0));
});

test('computeStats: оценивает ранние месяцы по среднему темпу, не трогая реальные данные', () => {
  const watches = [];
  const add = (y, mo, d, n, idBase) => {
    for (let i = 0; i < n; i++) watches.push(w(y, mo, d, 12, i, link('anna', `${idBase}${i}`)));
  };
  add(2026, 7, 16, 4, '720000000000000000');
  add(2026, 8, 10, 5, '720000000000000010');
  add(2026, 9, 10, 10, '720000000000000020');
  add(2026, 10, 10, 3, '720000000000000040');
  add(2026, 11, 10, 6, '720000000000000050');
  add(2026, 12, 20, 2, '720000000000000060');
  const ds = parseExport([{ name: 'video_browsing_history.json', text: JSON.stringify(watches) }]);
  const s = computeStats(ds, 2026);

  assert.equal(s.total, 30);
  assert.deepEqual(s.monthly.slice(0, 7), [0, 0, 0, 0, 0, 0, 4]);
  assert.deepEqual(s.monthlyEstimated, [true, true, true, true, true, true, true, false, false, false, false, false]);
  assert.equal(s.monthlyChart[0], Math.max(1, Math.round(s.avgPerDay * 31)));
  assert.equal(s.monthlyChart[1], Math.max(1, Math.round(s.avgPerDay * 28)));
  assert.deepEqual(s.monthlyChart.slice(7), s.monthly.slice(7), 'известные месяцы остаются как есть');
  assert.equal(s.monthly.reduce((a, b) => a + b, 0), 30, 'monthly хранит только реальные просмотры');
  assert.equal(s.peakMonth, 8, 'пик — реальный сентябрь');
  assert.equal(s.quietMonth, 9, 'самый тихий — октябрь среди полных месяцев, а не пустой январь');

  // Если история начинается с 1-го числа, первый месяц не оцениваем — только месяцы до него.
  const aug = [
    w(2026, 8, 1, 12, 0, link('anna', '7300000000000000001')),
    w(2026, 9, 15, 12, 0, link('anna', '7300000000000000002')),
  ];
  const s2 = computeStats(parseExport([{ name: 'watch.json', text: JSON.stringify(aug) }]), 2026);
  assert.ok(s2.spanDays >= 30);
  assert.deepEqual(s2.monthlyEstimated, [true, true, true, true, true, true, true, false, false, false, false, false]);
  assert.equal(s2.monthlyChart[7], s2.monthly[7]);
});

test('computeStats возвращает null, если за год нет просмотров', () => {
  const ds = parseExport([{ name: 'video_browsing_history.json', text: JSON.stringify([w(2025, 5, 5, 12, 0, link('a', '7000000000000000001'))]) }]);
  assert.equal(computeStats(ds, 2026), null);
  assert.ok(computeStats(ds, 2025));
});

test('демо-данные: стабильные и правдоподобные показатели', () => {
  const ds = parseExport(buildDemoFiles());
  const s = computeStats(ds, 2026);
  assert.equal(s.year, 2026);
  assert.ok(s.total > 3000 && s.total < 8000, `total=${s.total}`);
  assert.ok(s.activeDays > 200);
  assert.ok(s.estHours > 10);
  assert.equal(s.monthly.length, 12);
  assert.equal(s.hourly.reduce((a, b) => a + b, 0), s.total);
  assert.equal(s.weekday.reduce((a, b) => a + b, 0), s.total);
  assert.equal(s.monthly.reduce((a, b) => a + b, 0), s.total);
  assert.ok(s.creators.length >= 5);
  assert.ok(s.rewatched.length >= 1 && s.rewatched[0].count >= 2);
  assert.ok(s.hashtags.length >= 3);
  assert.ok(s.categories.length >= 3);
  assert.ok(CATEGORIES.some((c) => c.id === s.categories[0].id));
  assert.ok(s.archetype.title.length > 0 && s.archetype.chips.length === 3);
  // детерминированность
  const s2 = computeStats(parseExport(buildDemoFiles()), 2026);
  assert.equal(s2.total, s.total);
  assert.equal(s2.archetype.id, s.archetype.id);
  assert.deepEqual(s2.creators, s.creators);
});
