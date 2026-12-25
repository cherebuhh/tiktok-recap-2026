import test from 'node:test';
import assert from 'node:assert/strict';

import { parseExport, parseTikTokDate, extractVideoInfo, classifyList, datasetSummary } from '../js/parser.js';
import { buildDemoFiles } from '../js/demo.js';

const LINK_A = 'https://www.tiktok.com/@kotik_barsik/video/7300000000000000001';
const LINK_B = 'https://www.tiktok.com/@meme.koroleva/video/7300000000000000002';
const LINK_C = 'https://www.tiktok.com/@shef_ivan/video/7300000000000000003';

test('parseTikTokDate: основные форматы и мусор', () => {
  assert.equal(parseTikTokDate('2026-05-01 21:30:00').toISOString(), '2026-05-01T21:30:00.000Z');
  assert.equal(parseTikTokDate('2026-05-01T21:30:00Z').toISOString(), '2026-05-01T21:30:00.000Z');
  assert.equal(parseTikTokDate('2026-05-01 21:30:00 UTC').toISOString(), '2026-05-01T21:30:00.000Z');
  assert.equal(parseTikTokDate('2026-05-01T21:30:00+03:00').toISOString(), '2026-05-01T18:30:00.000Z');
  assert.equal(parseTikTokDate('2026-05-01').toISOString(), '2026-05-01T00:00:00.000Z');
  assert.equal(parseTikTokDate('N/A'), null);
  assert.equal(parseTikTokDate(''), null);
  assert.equal(parseTikTokDate(null), null);
  assert.equal(parseTikTokDate('2026-13-45 99:99:99'), null);
  assert.equal(parseTikTokDate(1767225600).toISOString(), '2026-01-01T00:00:00.000Z');
});

test('extractVideoInfo: ссылка, id и автор', () => {
  const info = extractVideoInfo(LINK_A);
  assert.equal(info.id, '7300000000000000001');
  assert.equal(info.author, 'kotik_barsik');
  assert.equal(info.url, LINK_A);
  // не-tiktok ссылки отбрасываются, автор из них не извлекается
  assert.equal(extractVideoInfo('javascript:alert(1)').url, null);
  assert.equal(extractVideoInfo('https://evil.example/@x/video/123456789').url, null);
  assert.equal(extractVideoInfo('https://evil.example/@x/video/123456789').author, null);
});

test('универсальный экспорт user_data: все разделы', () => {
  const unified = {
    'Profile And Settings': {
      'Profile Info': { ProfileMap: { userName: 'my_user', displayName: 'My Name' } },
    },
    'Your Activity': {
      'Watch History': {
        VideoList: [
          { Date: '2026-01-10 10:00:00', Link: LINK_A, Title: 'Кот украл еду #коты' },
          { Date: '2026-01-10 10:01:00', Link: LINK_B },
          { Date: '2025-12-31 23:59:59', Link: LINK_C, Title: 'Старое видео' },
        ],
      },
      Searches: {
        SearchList: [
          { Date: '2026-02-01 12:00:00', SearchTerm: 'рецепт пасты' },
          { Date: '2026-02-02 12:00:00', SearchTerm: '  ' },
        ],
      },
      'Share History': {
        ShareHistoryList: [
          { Date: '2026-03-01 12:00:00', SharedContent: LINK_A, Link: LINK_A, Method: 'telegram' },
        ],
      },
      'Login History': { LoginHistoryList: [{ Date: '2026-01-01 00:00:00', IP: '1.1.1.1' }] },
      Reposts: { RepostList: [{ Date: '2026-01-01 00:00:00', Link: LINK_A }] },
    },
    'Likes and Favorites': {
      'Like List': { ItemFavoriteList: [{ Date: '2026-01-11 10:00:00', Link: LINK_A }] },
      'Favorite Videos': { FavoriteVideoList: [{ Date: '2026-01-12 10:00:00', Link: LINK_B }] },
      'Favorite Sounds': { FavoriteSoundList: [{ Date: '2026-01-12 10:00:00', Link: LINK_C }] },
      'Favorite Comments': { FavoriteCommentList: [{ Date: '2026-01-12 10:00:00', Comment: 'Ахах' }] },
    },
    Comment: {
      Comments: {
        CommentsList: [
          { Date: '2026-04-01 09:00:00', comment: 'Огонь 🔥🔥' },
          { Date: '2026-04-02 09:00:00', comment: 'N/A' },
        ],
      },
    },
    Post: { Posts: { VideoList: [{ Date: '2026-01-01 00:00:00', Link: LINK_C }] } },
  };

  const ds = parseExport([{ name: 'user_data.json', text: JSON.stringify(unified) }]);
  const s = datasetSummary(ds);
  assert.equal(ds.username, 'my_user');
  assert.equal(ds.displayName, 'My Name');
  assert.equal(s.watches, 3);
  assert.equal(s.likes, 1);
  assert.equal(s.favorites, 1);
  assert.equal(s.searches, 1);
  assert.equal(s.comments, 2);
  assert.equal(s.shares, 1);
  // просмотры отсортированы по времени: сначала декабрь 2025, потом январь 2026
  assert.equal(ds.watches[0].author, 'shef_ivan');
  assert.equal(ds.watches[1].author, 'kotik_barsik');
  assert.equal(ds.watches[1].videoId, '7300000000000000001');
  assert.equal(ds.comments[1].text, '', 'N/A превращается в пустой текст');
  assert.deepEqual(ds.problems, []);
});

test('отдельные файлы из архива (split-формат)', () => {
  const files = [
    { name: 'liked_videos.json', text: JSON.stringify([{ Date: '2026-02-01 10:00:00', Link: LINK_A }]) },
    { name: 'favorites.json', text: JSON.stringify([{ Date: '2026-02-02 10:00:00', Link: LINK_B }]) },
    { name: 'search_history.json', text: JSON.stringify({ 'Search History': [{ Date: '2026-02-03 10:00:00', SearchTerm: 'коты' }] }) },
    { name: 'comment_history.json', text: JSON.stringify([{ Date: '2026-02-04 10:00:00', Comment: 'Класс 👍' }]) },
    { name: 'share_history.json', text: JSON.stringify([{ Date: '2026-02-05 10:00:00', Link: LINK_C, Method: 'copy' }]) },
    { name: 'video_browsing_history.json', text: JSON.stringify([{ Date: '2026-02-06 10:00:00', Link: LINK_A, Title: 'Видео' }]) },
    { name: 'user_data.json', text: JSON.stringify({ 'Profile & Settings': { 'Profile Info': { Username: 'split_user' } } }) },
  ];
  const ds = parseExport(files);
  const s = datasetSummary(ds);
  assert.equal(ds.username, 'split_user');
  assert.equal(s.watches, 1);
  assert.equal(s.likes, 1);
  assert.equal(s.favorites, 1);
  assert.equal(s.searches, 1);
  assert.equal(s.comments, 1);
  assert.equal(s.shares, 1);
});

test('дедупликация при загрузке пересекающихся файлов и обогащение заголовком', () => {
  const watch = { Date: '2026-05-05 10:00:00', Link: LINK_A };
  const a = { name: 'video_browsing_history.json', text: JSON.stringify([watch]) };
  const b = { name: 'video_browsing_history.json', text: JSON.stringify([{ ...watch, Title: 'Заголовок из второго файла' }]) };
  const ds = parseExport([a, b]);
  assert.equal(ds.watches.length, 1);
  assert.equal(ds.watches[0].title, 'Заголовок из второго файла');
  // два разных видео в одну секунду не склеиваются
  const ds2 = parseExport([{ name: 'video_browsing_history.json', text: JSON.stringify([watch, { Date: '2026-05-05 10:00:00', Link: LINK_B }]) }]);
  assert.equal(ds2.watches.length, 2);
});

test('битые и пустые файлы не роняют разбор', () => {
  const ds = parseExport([
    { name: 'broken.json', text: '{ not json' },
    { name: 'empty.json', text: '' },
    { name: 'watch history.json', text: '\uFEFF' + JSON.stringify([{ Date: '2026-01-01 10:00:00', Link: LINK_A }]) },
  ]);
  assert.equal(ds.watches.length, 1);
  assert.equal(ds.problems.length, 2);
});

test('classifyList: ключевые пути TikTok', () => {
  const items = [{ Date: '2026-01-01 10:00:00', Link: LINK_A, Title: 'x' }];
  assert.equal(classifyList('user data your activity watch history videolist', items), 'watches');
  assert.equal(classifyList('likes and favorites favorite videos favoritevideolist', items), 'favorites');
  assert.equal(classifyList('likes and favorites like list itemfavoritelist', items), 'likes');
  assert.equal(classifyList('likes and favorites favorite sounds favoritesoundlist', items), null);
  assert.equal(classifyList('user data post posts videolist', items), null);
  assert.equal(classifyList('your activity searches searchlist', [{ Date: '2026-01-01 10:00:00', SearchTerm: 'x' }]), 'searches');
  assert.equal(classifyList('comment comments commentslist', [{ Date: '2026-01-01 10:00:00', comment: 'x' }]), 'comments');
  assert.equal(classifyList('your activity share history sharehistorylist', [{ Date: '2026-01-01 10:00:00', Method: 'copy' }]), 'shares');
  assert.equal(classifyList('favorites', items), 'favorites');
  assert.equal(classifyList('liked videos', items), 'likes');
  assert.equal(classifyList('video browsing history', items), 'watches');
});

test('демо-данные проходят полный цикл разбора', () => {
  const ds = parseExport(buildDemoFiles());
  const s = datasetSummary(ds);
  assert.equal(ds.username, 'demo_user');
  assert.equal(ds.files.length, 7);
  assert.ok(s.watches > 3000, `watches=${s.watches}`);
  assert.ok(s.likes > 200);
  assert.ok(s.favorites > 50);
  assert.ok(s.searches > 100);
  assert.ok(s.comments > 40);
  assert.ok(s.shares > 50);
  assert.ok(ds.watches.every((w) => w.title && w.author && w.videoId && w.link));
  assert.deepEqual(ds.problems, []);
});
