import test from 'node:test';
import assert from 'node:assert/strict';

import { parseExport } from '../js/parser.js';
import { computeStats } from '../js/stats.js';
import { buildSlides } from '../js/slides.js';
import { buildDemoFiles } from '../js/demo.js';
import { TRACK_PRESETS, hasTrack, scaleNote } from '../js/music.js';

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
  assert.ok(hasTrack('searches') && hasTrack('comments') && hasTrack('shares'));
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
