import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { EGG_CLICKS_TO_BOOM, eggPhraseFor, eggPitch } from '../js/easter.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel));

test('пасхалка: подписи доходят до «Бум!» ровно на пороге взрыва', () => {
  assert.ok(EGG_CLICKS_TO_BOOM >= 5 && EGG_CLICKS_TO_BOOM <= 12);
  assert.equal(eggPhraseFor(0), '');
  assert.equal(eggPhraseFor(-3), '');
  assert.equal(eggPhraseFor(Number.NaN), '');
  for (let i = 1; i < EGG_CLICKS_TO_BOOM; i++) {
    const phrase = eggPhraseFor(i);
    assert.ok(phrase.length > 0, `подпись на ${i}-м клике не пустая`);
    assert.notEqual(phrase, 'Бум!');
  }
  assert.equal(eggPhraseFor(EGG_CLICKS_TO_BOOM), 'Бум!');
  assert.equal(eggPhraseFor(EGG_CLICKS_TO_BOOM + 5), 'Бум!');
});

test('пасхалка: тон звука растёт с нажатиями и остаётся в разумных пределах', () => {
  assert.equal(eggPitch(1), 1);
  assert.equal(eggPitch(0), 1);
  let prev = 0;
  for (let i = 1; i <= 20; i++) {
    const p = eggPitch(i);
    assert.ok(p >= prev, 'тон не уменьшается');
    assert.ok(p >= 0.5 && p <= 1.5, 'playbackRate в пределах 0.5–2');
    prev = p;
  }
  assert.ok(eggPitch(5) > eggPitch(2));
  assert.equal(eggPitch(100), 1.5);
});

test('пасхалка: картинка и звук лежат локально и подключены на главной', () => {
  const img = read('assets/easter/konata.png');
  assert.equal(img.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'PNG-сигнатура');
  assert.equal(img.readUInt32BE(16), 240);
  assert.equal(img.readUInt32BE(20), 240);
  assert.ok(img.length > 10_000);

  const mp3 = read('assets/easter/popue.mp3');
  assert.ok(mp3.length > 5_000);
  assert.equal(mp3[0], 0xff, 'MP3 frame sync');
  assert.ok((mp3[1] & 0xe0) === 0xe0, 'MP3 frame sync');

  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('css/easter.css'));
  assert.ok(html.includes('assets/easter/konata.png'));
  assert.ok(html.includes('assets/easter/popue.mp3'));
  assert.ok(html.includes('id="eggBtn"'));
  assert.ok(html.includes('id="nyModal"'));
  assert.ok(html.includes('С Новым годом!'));
  assert.ok(/<script[^>]+src="js\/app\.js"[^>]*type="module"|<script[^>]+type="module"[^>]+src="js\/app\.js"/.test(html));

  const app = readFileSync(join(ROOT, 'js/app.js'), 'utf8');
  assert.ok(app.includes("from './easter.js'"));
  assert.ok(app.includes('createEasterEgg()'));
  assert.ok(existsSync(join(ROOT, 'css/easter.css')));
});
