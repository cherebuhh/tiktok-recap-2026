import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  EGG_CLICKS_TO_BOOM,
  EGG_POP_VOICES,
  EGG_BOOM_VOICES,
  eggPhraseFor,
  eggPitch,
} from '../js/easter.js';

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

test('пасхалка: голосов хватает на все клики и отдельный звук взрыва', () => {
  // Каждый клик до взрыва включительно получает свой голос, звук не обрывается.
  assert.ok(EGG_POP_VOICES >= EGG_CLICKS_TO_BOOM + 1);
  assert.ok(EGG_BOOM_VOICES >= 1);
});

test('пасхалка: звук взрыва — локальный WAV с громким началом и затухающим хвостом', () => {
  const wav = read('assets/easter/boom.wav');
  assert.equal(wav.subarray(0, 4).toString('latin1'), 'RIFF');
  assert.equal(wav.subarray(8, 12).toString('latin1'), 'WAVE');
  assert.equal(wav.subarray(12, 16).toString('latin1'), 'fmt ');
  assert.equal(wav.readUInt16LE(20), 1, 'PCM');
  assert.equal(wav.readUInt16LE(22), 1, 'моно');
  assert.equal(wav.readUInt32LE(24), 44100);
  assert.equal(wav.readUInt16LE(34), 16, '16 бит');
  assert.equal(wav.subarray(36, 40).toString('latin1'), 'data');
  const dataBytes = wav.readUInt32LE(40);
  assert.equal(dataBytes, wav.length - 44);
  const frames = dataBytes / 2;
  const duration = frames / 44100;
  assert.ok(duration >= 1.0 && duration <= 2.0, `длительность ${duration}`);

  const sample = (i) => wav.readInt16LE(44 + i * 2) / 32768;
  let peak = 0;
  for (let i = 0; i < frames; i++) peak = Math.max(peak, Math.abs(sample(i)));
  assert.ok(peak > 0.7 && peak <= 0.96, `пик ${peak}`);

  const rms = (fromSec, toSec) => {
    const a = Math.floor(fromSec * 44100);
    const b = Math.min(frames, Math.floor(toSec * 44100));
    let sum = 0;
    for (let i = a; i < b; i++) sum += sample(i) ** 2;
    return Math.sqrt(sum / Math.max(1, b - a));
  };
  const onset = rms(0, 0.08);
  const body = rms(0.08, 0.35);
  const tail = rms(0.85, 1.2);
  assert.ok(onset > 0.25, `громкое начало: ${onset}`);
  assert.ok(body < onset, 'после пика звук затухает');
  assert.ok(tail < body * 0.5, 'хвост тише основной части');
  assert.ok(Math.abs(sample(0)) < 0.01 && Math.abs(sample(frames - 1)) < 0.01, 'без щелчков на краях');
});

test('пасхалка: картинка и звуки лежат локально и подключены на главной', () => {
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
  assert.match(html, /href="css\/easter\.css\?v=[\w.-]+"/, 'стили пасхалки подключены с версией против старого кэша');
  assert.ok(html.includes('assets/easter/konata.png'));
  assert.ok(html.includes('assets/easter/popue.mp3'));
  assert.ok(html.includes('id="eggBoomSound"'));
  assert.ok(html.includes('assets/easter/boom.wav'));
  assert.ok(html.includes('id="eggVoicePool"'));
  assert.ok(html.includes('id="eggBtn"'));
  assert.ok(html.includes('id="nyModal"'));
  assert.ok(html.includes('С Новым годом!'));
  assert.ok(html.includes('class="ny-more"'));
  assert.ok(html.includes('На сайте есть ещё пасхалки'));
  assert.ok(/<script[^>]+src="js\/app\.js(?:\?[^"]*)?"[^>]*type="module"|<script[^>]+type="module"[^>]+src="js\/app\.js(?:\?[^"]*)?"/.test(html));

  const app = readFileSync(join(ROOT, 'js/app.js'), 'utf8');
  assert.ok(app.includes("from './easter.js'"));
  assert.ok(app.includes('createEasterEgg()'));
  assert.ok(existsSync(join(ROOT, 'css/easter.css')));
});

test('пасхалка: персонаж закреплён при прокрутке и не перекрывает подвал', () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const css = readFileSync(join(ROOT, 'css/easter.css'), 'utf8');
  const egg = html.indexOf('id="egg"');
  const mainEnd = html.indexOf('</main>');
  const footer = html.indexOf('<footer');
  assert.ok(egg > mainEnd && egg < footer, '#egg должен быть между </main> и подвалом, чтобы sticky считался от всей страницы');

  const rule = css.match(/\.egg\s*\{[^}]*\}/);
  assert.ok(rule, 'есть правило .egg');
  assert.match(rule[0], /position:\s*sticky/);
  assert.match(rule[0], /bottom:\s*max\(16px, env\(safe-area-inset-bottom\)\)/);
  assert.match(rule[0], /margin:[^;]*auto/);
});
