import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  CAPTCHA_FRAMES,
  CAPTCHA_PULL_RATIO,
  CAPTCHA_PULL_MIN,
  CAPTCHA_PULL_MAX,
  CAPTCHA_NOSE_FRAME_URLS,
  captchaPullThreshold,
  captchaPullProgress,
  captchaFrameFor,
} from '../js/captcha.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel));
const readText = (rel) => readFileSync(join(ROOT, rel), 'utf8');

/** Разбирает заголовок WebP (VP8X) и возвращает размеры, флаг прозрачности и список чанков. */
function readWebp(rel) {
  const buf = read(rel);
  assert.equal(buf.toString('latin1', 0, 4), 'RIFF', `${rel}: RIFF`);
  assert.equal(buf.toString('latin1', 8, 12), 'WEBP', `${rel}: WEBP`);
  assert.equal(buf.toString('latin1', 12, 16), 'VP8X', `${rel}: расширенный контейнер с альфой`);
  const alpha = (buf[20] & 0x10) !== 0;
  const width = 1 + buf.readUIntLE(24, 3);
  const height = 1 + buf.readUIntLE(27, 3);
  const chunks = [];
  let off = 12;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32LE(off + 4);
    chunks.push(buf.toString('latin1', off, off + 4));
    off += 8 + len + (len & 1);
  }
  assert.ok(chunks.includes('ALPH'), `${rel}: данные прозрачности`);
  return { bytes: buf.length, width, height, alpha, chunks };
}

test('капча: порог натяжения носа растёт с размером персонажа и ограничен пределами', () => {
  assert.ok(CAPTCHA_PULL_RATIO > 0 && CAPTCHA_PULL_RATIO < 0.5);
  assert.ok(CAPTCHA_PULL_MIN > 0 && CAPTCHA_PULL_MIN < CAPTCHA_PULL_MAX);
  const fallback = captchaPullThreshold(320);
  assert.equal(captchaPullThreshold(0), fallback);
  assert.equal(captchaPullThreshold(-100), fallback);
  assert.equal(captchaPullThreshold(Number.NaN), fallback);
  assert.equal(captchaPullThreshold(100), CAPTCHA_PULL_MIN, 'совсем маленький персонаж — минимальный порог');
  assert.equal(captchaPullThreshold(10_000), CAPTCHA_PULL_MAX, 'огромный персонаж — максимальный порог');

  let prev = 0;
  for (let h = 1; h <= 1200; h += 25) {
    const t = captchaPullThreshold(h);
    assert.ok(t >= CAPTCHA_PULL_MIN && t <= CAPTCHA_PULL_MAX, `высота ${h}: порог ${t} в пределах`);
    assert.ok(t >= prev, `высота ${h}: порог не убывает`);
    prev = t;
  }
  // Порог примерно равен видимому вытягиванию носа (кадр 0 → кадр 7: +262 px при высоте персонажа 968 px).
  assert.ok(Math.abs(CAPTCHA_PULL_RATIO - 262 / 968) < 0.02);
});

test('капча: прогресс натяжения и кадр носа считаются корректно', () => {
  assert.equal(captchaPullProgress(0, 90), 0);
  assert.equal(captchaPullProgress(-50, 90), 0);
  assert.equal(captchaPullProgress(Number.NaN, 90), 0);
  assert.equal(captchaPullProgress(45, 90), 0.5);
  assert.equal(captchaPullProgress(90, 90), 1);
  assert.equal(captchaPullProgress(500, 90), 1);
  assert.equal(captchaPullProgress(45, 0), 45 / CAPTCHA_PULL_MIN, 'некорректный порог заменяется минимальным');
  assert.equal(captchaPullProgress(1), 1 / CAPTCHA_PULL_MIN);

  assert.equal(CAPTCHA_FRAMES, 8);
  assert.equal(captchaFrameFor(0), 0, 'без натяжения — обычный нос');
  assert.equal(captchaFrameFor(1), CAPTCHA_FRAMES - 1, 'полное натяжение — самый длинный нос');
  assert.equal(captchaFrameFor(0.5), 4);
  assert.equal(captchaFrameFor(-1), 0);
  assert.equal(captchaFrameFor(5), CAPTCHA_FRAMES - 1);
  assert.equal(captchaFrameFor(Number.NaN), 0);
  let prev = -1;
  for (let i = 0; i <= 100; i++) {
    const f = captchaFrameFor(i / 100);
    assert.ok(f >= 0 && f < CAPTCHA_FRAMES);
    assert.ok(f >= prev, 'кадр не уменьшается при росте натяжения');
    prev = f;
  }
  assert.equal(captchaFrameFor(1), CAPTCHA_FRAMES - 1);
});

test('капча: спрайты персонажа и восьми кадров носа лежат локально в WebP с прозрачностью', () => {
  assert.equal(CAPTCHA_FRAMES, 8);
  assert.equal(CAPTCHA_NOSE_FRAME_URLS.length, CAPTCHA_FRAMES);
  assert.deepEqual([...CAPTCHA_NOSE_FRAME_URLS], Array.from({ length: 8 }, (_, i) => `assets/easter/captcha/nose-${i}.webp`));

  const sandych = readWebp('assets/easter/captcha/sandych.webp');
  assert.equal(sandych.width, 696);
  assert.equal(sandych.height, 968);
  assert.equal(sandych.alpha, true);
  assert.ok(sandych.bytes > 40_000 && sandych.bytes < 160_000, `размер sandych.webp: ${sandych.bytes}`);
  assert.equal(
    existsSync(join(ROOT, 'assets/easter/captcha/kiwi.webp')),
    false,
    'старый спрайт с нарисованным носом удалён — поверх ставится только вытягиваемый нос',
  );

  const expectedHeights = [219, 252, 272, 285, 326, 329, 422, 481];
  let total = sandych.bytes;
  let prevHeight = 0;
  CAPTCHA_NOSE_FRAME_URLS.forEach((url, i) => {
    assert.ok(existsSync(join(ROOT, url)), `${url} существует`);
    const frame = readWebp(url);
    assert.equal(frame.width, 160, `${url}: общая ширина холста для выравнивания по центру`);
    assert.equal(frame.height, expectedHeights[i], `${url}: высота кадра`);
    assert.ok(frame.height > prevHeight, 'кадры идут по возрастанию длины носа');
    prevHeight = frame.height;
    assert.equal(frame.alpha, true);
    assert.ok(frame.bytes < 40_000, `${url}: не слишком тяжёлый (${frame.bytes})`);
    total += frame.bytes;
  });
  assert.ok(total < 240_000, `все спрайты капчи весят ${total} байт, а не как исходный лист на 1,6 МБ`);
});

test('капча: разметка, тексты и стили подключены на главной', () => {
  const html = readText('index.html');
  assert.match(html, /href="css\/captcha\.css\?v=[\w.-]+"/, 'стили капчи подключены с версией против старого кэша');
  assert.match(html, /<script[^>]+src="js\/app\.js\?v=[\w.-]+"[^>]*><\/script>/, 'app.js подключён с версией');
  assert.ok(!/\?v=20261227c/.test(html), 'старая версия ассетов не осталась в index.html');

  const modal = html.match(/<div id="captchaModal"[^>]*>/);
  assert.ok(modal, 'есть окно капчи');
  assert.match(modal[0], /role="dialog"/);
  assert.match(modal[0], /aria-modal="true"/);
  assert.match(modal[0], /aria-labelledby="captchaTitle"/);
  assert.match(modal[0], /hidden/);
  assert.ok(html.includes('Мы заметили подозрительную активность'), 'заголовок про подозрительную активность');
  assert.ok(/Пройди|пройти капчу|пройди капчу/i.test(html), 'просьба пройти капчу');
  assert.ok(html.includes('Потяни Сандыча за нос вниз'), 'подсказка тянет Сандыча за нос');
  assert.ok(html.includes('Потяни нос вниз'));
  assert.ok(/обезьянк/i.test(html) && html.includes('Сандыч'), 'персонажа зовут Сандыч, это обезьянка');
  assert.ok(html.includes('только в твоём браузере'), 'честное примечание про локальную обработку файлов');
  assert.ok(!/ыыы/i.test(html), 'в текстах сайта нет опечаток из имени исходного файла');
  assert.ok(!/подозрительн[а-я]* активность пройдите/i.test(html), 'текст грамматически исправлен');

  const requiredIds = [
    'captchaModal',
    'captchaClose',
    'captchaTitle',
    'captchaText',
    'captchaStage',
    'captchaChar',
    'captchaNose',
    'captchaNoseImg',
    'captchaGrip',
    'captchaDone',
    'captchaMeter',
    'captchaMeterFill',
    'captchaHint',
    'captchaNote',
  ];
  for (const id of requiredIds) {
    assert.ok(html.includes(`id="${id}"`), `в разметке есть #${id}`);
  }
  assert.ok(html.includes('assets/easter/captcha/sandych.webp'), 'база без носа — sandych.webp');
  assert.ok(!html.includes('kiwi.webp'), 'старый спрайт с носом не используется');
  assert.ok(html.includes('assets/easter/captcha/nose-0.webp'));
  const captchaBlock = html.slice(html.indexOf('id="captchaModal"'), html.indexOf('id="eggSound"'));
  assert.ok(!/птиц/i.test(captchaBlock), 'в текстах капчи нет старой подписи про птицу');
  assert.ok(/aria-label="Потянуть Сандыча за нос вниз и пройти проверку"/.test(captchaBlock), 'у кнопки носа есть имя с Сандычом');
  assert.ok(html.includes('role="progressbar"'), 'есть шкала натяжения для скринридеров');
  assert.match(html, /id="captchaNose"[^>]*aria-label="[^"]*нос[^"]*"/i, 'у кнопки носа есть доступное имя');
  assert.match(html, /id="captchaClose"[^>]*aria-label="[^"]*Закрыть[^"]*"/i, 'у крестика есть доступное имя');
});

test('капча: стили учитывают слои, перетаскивание и уменьшение движения', () => {
  const css = readText('css/captcha.css');
  const modalRule = css.match(/\.captcha-modal\s*\{[^}]*\}/);
  assert.ok(modalRule, 'есть правило .captcha-modal');
  assert.match(modalRule[0], /position:\s*fixed/);
  assert.match(modalRule[0], /inset:\s*0/);
  const z = Number((modalRule[0].match(/z-index:\s*(\d+)/) || [])[1]);
  assert.ok(z > 140, 'капча выше пасхалки-взрыва и персонажа (z-index > 140)');

  const noseRule = css.match(/\.captcha-nose\s*\{[^}]*\}/);
  assert.ok(noseRule, 'есть правило .captcha-nose');
  assert.match(noseRule[0], /touch-action:\s*none/, 'на телефоне перетаскивание носа не скроллит фон');
  assert.match(noseRule[0], /cursor:\s*grab/);
  assert.match(noseRule[0], /position:\s*absolute/);
  const num = (re) => Number((noseRule[0].match(re) || [])[1]);
  const noseLeft = num(/left:\s*([\d.]+)%/);
  const noseTop = num(/top:\s*([\d.]+)%/);
  const noseWidth = num(/width:\s*([\d.]+)%/);
  const noseCenter = noseLeft + noseWidth / 2;
  assert.ok(Math.abs(noseCenter - 52.87) < 0.05, `нос по центру мордочки Сандыча (${noseCenter.toFixed(2)}%)`);
  assert.ok(noseTop > 22.5 && noseTop < 25, `нос крепится между глазами (${noseTop}%)`);
  assert.ok(noseWidth > 22 && noseWidth < 28, `нос соразмерен мордочке (${noseWidth}%)`);
  const gripRule = css.match(/\.captcha-grip\s*\{[^}]*\}/);
  assert.ok(gripRule, 'есть правило .captcha-grip');
  const gripLeft = Number((gripRule[0].match(/left:\s*([\d.]+)%/) || [])[1]);
  assert.ok(Math.abs(gripLeft - noseCenter) < 0.05, 'подсказка-стрелка стоит по центру носа');

  const charRule = css.match(/\.captcha-char\s*\{[^}]*\}/);
  assert.ok(charRule, 'есть правило .captcha-char');
  assert.match(charRule[0], /aspect-ratio:\s*696\s*\/\s*968/, 'персонаж сохраняет пропорции исходника');

  assert.match(css, /body\.captcha-open\s*\{[^}]*overflow:\s*hidden/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/, 'анимации отключаются при уменьшении движения');
  assert.match(css, /@keyframes\s+captchaCardIn/);
});

test('капча: перехватывает загрузку файлов до выбора и продолжает её после проверки', () => {
  const app = readText('js/app.js');
  assert.ok(app.includes("from './captcha.js'"), 'app.js импортирует модуль капчи');
  assert.ok(app.includes('createCaptcha()'), 'капча создаётся при инициализации');
  assert.ok(app.includes('let captcha = null;'));
  assert.match(app, /function showScreen\(name\)\s*\{[\s\S]*?captcha\.close\(\)/, 'смена экрана закрывает окно капчи');
  assert.ok(app.includes('const pickFile = () => captcha.require(openFilePicker);'), 'выбор файла идёт через капчу');
  assert.ok(app.includes('const openFilePicker = () => fileInput.click();'));
  assert.match(
    app,
    /const files = e\.dataTransfer\.files \? \[\.\.\.e\.dataTransfer\.files\] : \[\];\s*if \(files\.length\) captcha\.require\(\(\) => handleFiles\(files\), \{ successDelay: \d+ \}\);/,
    'drop сначала копирует файлы, затем показывает капчу и после проверки продолжает загрузку',
  );
  assert.ok(!/fileInput\.addEventListener\('change'[\s\S]{0,220}captcha\.require/.test(app), 'после выбора файла капча повторно не показывается');
  assert.ok(app.includes("$('demoBtn').addEventListener('click', runDemo);"), 'демо не требует капчи');
  assert.ok(!/runDemo[\s\S]{0,160}captcha\.require/.test(app), 'демо не проходит через капчу');
});

test('капча: README описывает вторую пасхалку и локальные ассеты', () => {
  const readme = readText('README.md');
  assert.ok(readme.includes('assets/easter/captcha'), 'README упоминает папку спрайтов капчи');
  assert.ok(readme.includes('sandych.webp'), 'README упоминает базу без носа');
  assert.ok(readme.includes('Сандыч'), 'README называет персонажа по имени');
  assert.ok(/капч/i.test(readme), 'README описывает капчу');
  assert.ok(/нос/i.test(readme), 'README описывает перетаскивание носа');
});
