import test from 'node:test';
import assert from 'node:assert/strict';

import { parseExport } from '../js/parser.js';
import { computeStats } from '../js/stats.js';
import { buildSlides } from '../js/slides.js';
import { buildDemoFiles } from '../js/demo.js';
import { TRACK_PRESETS, hasTrack, scaleNote } from '../js/music.js';
import { tikwmMediaUrl } from '../js/tiktok.js';

const demoStats = () => computeStats(parseExport(buildDemoFiles()), 2026);

test('music: у каждого слайда есть свой трек', () => {
  const slides = buildSlides(demoStats(), { demo: false, username: 'demo' });
  for (const slide of slides) {
    assert.ok(hasTrack(slide.id), `нет пресета музыки для слайда ${slide.id}`);
    const p = TRACK_PRESETS[slide.id];
    assert.ok(p.bpm >= 60 && p.bpm <= 140, `bpm слайда ${slide.id}`);
    assert.ok(Array.isArray(p.prog) && p.prog.length >= 2);
    assert.ok(Array.isArray(p.arp) && p.arp.length === 8);
  }
  const ids = new Set(slides.map((s) => s.id));
  assert.ok(ids.size >= 10, 'в демо должно быть много слайдов');
  // пресеты есть и для всех возможных id, даже если слайд пропущен в конкретных данных
  assert.ok(hasTrack('searches') && hasTrack('comments'));
  assert.equal(hasTrack('shares'), false, 'слайд пересылок убран');
  assert.equal(hasTrack('nope'), false);
});

test('music: scaleNote раскладывает ступени по ладу и октавам', () => {
  const major = [0, 2, 4, 5, 7, 9, 11];
  assert.equal(scaleNote(60, major, 0), 60);
  assert.equal(scaleNote(60, major, 2), 64);
  assert.equal(scaleNote(60, major, 7), 72);
  assert.equal(scaleNote(60, major, -1), 59);
  const minor = [0, 2, 3, 5, 7, 8, 10];
  assert.equal(scaleNote(57, minor, 0, 1), 69);
});

test('slides: первое/последнее видео — плеер на сайте, авторы — аватарки', () => {
  const stats = demoStats();
  const slides = buildSlides(stats, { demo: false, username: 'demo' });
  const byId = Object.fromEntries(slides.map((s) => [s.id, s]));

  const firstlast = byId.firstlast.html;
  assert.ok(firstlast.includes('data-action="play-video"'));
  assert.ok(firstlast.includes('data-watch-url="https://www.tiktok.com/'));
  assert.ok(firstlast.includes('class="tl-cover"'));
  assert.ok(firstlast.includes('tl-ava-img'));
  assert.ok(firstlast.includes('Открыть в TikTok'));
  // у первого и последнего видео разные метки
  assert.ok(firstlast.includes('data-media-label="Первое видео"'));
  assert.ok(firstlast.includes('data-media-label="Последнее видео"'));

  const creators = byId.creators.html;
  assert.ok(creators.includes('c-ava-img'));
  assert.ok(creators.includes('data-avatar-name="'));
  assert.ok(creators.includes('data-avatar-link="https://www.tiktok.com/'));
  // запасной вариант с буквой остаётся рядом с картинкой
  assert.ok(creators.includes('c-ava-fb'));

  // честная сноска про сторонний сервис
  assert.ok(byId.final.html.includes('tikwm.com'));
});

test('slides: без ссылки на видео карточка остаётся без кнопки просмотра', () => {
  const ds = parseExport([
    {
      name: 'video_browsing_history.json',
      text: JSON.stringify([
        { Date: '2026-02-01 10:00:00', Link: '', Title: 'Без ссылки' },
        { Date: '2026-02-02 10:00:00', Link: 'https://evil.example/@x/video/123456789', Title: 'Плохая ссылка' },
      ]),
    },
  ]);
  const stats = computeStats(ds, 2026);
  const slides = buildSlides(stats, { demo: false, username: '' });
  const firstlast = slides.find((s) => s.id === 'firstlast');
  assert.ok(firstlast);
  assert.equal(firstlast.html.includes('data-action="play-video"'), false);
  assert.ok(firstlast.html.includes('tl-media--empty'));
  for (const slide of slides) assert.ok(hasTrack(slide.id));
});

test('реальный экспорт: ссылки tiktokv.com не теряются, пересмотры с превью, слайда пересылок нет', () => {
  const link = (id) => `https://www.tiktokv.com/share/video/${id}/`;
  const ds = parseExport([
    {
      name: 'user_data_tiktok.json',
      text: JSON.stringify({
        'Your Activity': {
          'Watch History': {
            VideoList: [
              { Date: '2026-01-01 10:00:00', Link: link('7000000000000000001') },
              { Date: '2026-01-02 10:00:00', Link: link('7000000000000000001') },
              { Date: '2026-01-03 10:00:00', Link: link('7000000000000000001') },
              { Date: '2026-01-04 10:00:00', Link: link('7000000000000000002') },
            ],
          },
          'Share History': {
            ShareHistoryList: [
              { Date: '2026-01-02 12:00:00', SharedContent: 'share_video', Link: link('7000000000000000001'), Method: 'chat_head' },
            ],
          },
        },
      }),
    },
  ]);
  const stats = computeStats(ds, 2026);
  assert.equal(stats.total, 4);
  assert.equal(stats.firstWatch.link, link('7000000000000000001'));
  assert.equal(stats.lastWatch.link, link('7000000000000000002'));
  assert.equal(stats.rewatched.length, 1);
  assert.equal(stats.rewatched[0].count, 3);

  const slides = buildSlides(stats, { demo: false, username: '' });
  const byId = Object.fromEntries(slides.map((s) => [s.id, s]));
  assert.ok(byId.firstlast.html.includes('data-action="play-video"'));
  assert.ok(byId.firstlast.html.includes('tiktokv.com/share/video/'));
  assert.ok(byId.firstlast.html.includes('data-tl-author'), 'слот автора есть даже без данных из экспорта');
  assert.ok(byId.rewatched, 'слайд пересмотров на месте');
  assert.ok(byId.rewatched.html.includes('data-action="play-video"'));
  assert.ok(byId.rewatched.html.includes('tiktokv.com/share/video/'));
  assert.ok(byId.rewatched.html.includes('×3'));
  assert.equal(byId.shares, undefined, 'слайд пересылок не строится');
  assert.equal(slides[slides.length - 1].id, 'thanks', 'последний слайд — благодарность');
});

test('slides: ранние месяцы помечаются как оценка, в интро есть предупреждение', () => {
  const p2 = (n) => String(n).padStart(2, '0');
  const tt = (d) => `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`;
  const watches = [];
  const add = (mo, d, n, idBase) => {
    for (let i = 0; i < n; i++) {
      const at = new Date(2026, mo - 1, d, 12, i, 0);
      watches.push({ Date: tt(at), Link: `https://www.tiktok.com/@anna/video/${idBase}${i}` });
    }
  };
  add(7, 16, 4, '740000000000000000');
  add(8, 10, 5, '740000000000000010');
  add(9, 10, 10, '740000000000000020');
  add(10, 10, 3, '740000000000000040');
  add(11, 10, 6, '740000000000000050');
  add(12, 20, 2, '740000000000000060');
  const stats = computeStats(parseExport([{ name: 'video_browsing_history.json', text: JSON.stringify(watches) }]), 2026);
  const slides = buildSlides(stats, { demo: false, username: 'tester' });
  const byId = Object.fromEntries(slides.map((s) => [s.id, s]));

  const intro = byId.intro.html;
  assert.ok(intro.includes('class="intro-note'), 'в начале recap есть предупреждение');
  assert.ok(intro.includes('январь–июль') && intro.includes('приблизительная оценка'), 'предупреждение называет оценённые месяцы');

  const months = byId.months.html;
  assert.equal((months.match(/class="mbar est"/g) || []).length, 7, 'январь–июль — оценка');
  assert.ok(months.includes('≈ ') && months.includes('(оценка)'), 'подсказка у оценённых столбиков помечена как оценка');
  assert.ok(months.includes('<b>Январь–июль</b> — оценка'), 'под графиком есть пояснение про оценку');
  assert.ok(months.includes('без неполных месяцев'), 'самый тихий месяц считается без оценённых и неполных');

  // В демо данные с 1 января — оценок нет, и демо-интро без предупреждения.
  const demoSlides = Object.fromEntries(buildSlides(demoStats(), { demo: true, username: 'demo' }).map((s) => [s.id, s]));
  assert.equal(demoSlides.intro.html.includes('intro-note'), false);
  assert.equal(demoSlides.months.html.includes('mbar est'), false);
  assert.equal(demoSlides.months.html.includes('months-note'), false);
});

test('слайд благодарности ведёт на Telegram-канал автора', () => {
  const slides = buildSlides(demoStats(), { demo: false, username: 'demo' });
  const last = slides[slides.length - 1];
  assert.equal(last.id, 'thanks');
  assert.ok(hasTrack('thanks'), 'для слайда благодарности есть свой трек');
  assert.ok(last.html.includes('href="https://t.me/cherebuhh_tv"'));
  assert.ok(last.html.includes('target="_blank"'));
  assert.ok(last.html.includes('rel="noopener noreferrer"'));
  assert.ok(last.html.includes('@cherebuhh_tv'));
  assert.ok(last.html.includes('@cherebuhh'));
  assert.ok(last.html.includes('Спасибо'));
  assert.ok(last.html.includes('data-action="restart"'));
});

test('видео воспроизводится через медиа-зеркало tikwm.com, а не напрямую с CDN TikTok', () => {
  const expected = 'https://www.tikwm.com/video/media/play/7696121783833054485.mp4';
  assert.equal(tikwmMediaUrl('https://www.tiktokv.com/share/video/7696121783833054485/'), expected);
  assert.equal(tikwmMediaUrl('https://www.tiktok.com/@author/video/7696121783833054485'), expected);
  assert.equal(tikwmMediaUrl('7696121783833054485'), expected);
  assert.equal(tikwmMediaUrl('https://evil.example/video/7696121783833054485'), '');
  assert.equal(tikwmMediaUrl('https://www.tiktok.com/@author'), '');
  assert.equal(tikwmMediaUrl(''), '');
});
