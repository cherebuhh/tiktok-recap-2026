import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';

import { readZip } from '../js/zip.js';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Собирает ZIP из [{name, text, deflate?}] (без сжатия или deflate) */
function makeZip(entries) {
  const enc = new TextEncoder();
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const e of entries) {
    const name = enc.encode(e.name);
    const raw = enc.encode(e.text ?? '');
    const data = e.deflate ? new Uint8Array(deflateRawSync(raw)) : raw;
    const method = e.deflate ? 8 : 0;
    const crc = crc32(raw);

    const local = new Uint8Array(30 + name.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x800, true);
    lv.setUint16(8, method, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, raw.length, true);
    lv.setUint16(26, name.length, true);
    local.set(name, 30);
    local.set(data, 30 + name.length);
    locals.push(local);

    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x800, true);
    cv.setUint16(10, method, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, raw.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    central.set(name, 46);
    centrals.push(central);

    offset += local.length;
  }
  const cdSize = centrals.reduce((a, c) => a + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  const total = new Uint8Array(offset + cdSize + 22);
  let p = 0;
  for (const part of [...locals, ...centrals, eocd]) {
    total.set(part, p);
    p += part.length;
  }
  return total.buffer;
}

test('readZip: читает JSON из вложенных папок, store и deflate, игнорирует остальное', async () => {
  const json = JSON.stringify([{ Date: '2026-01-01 10:00:00', Link: 'https://www.tiktok.com/@a/video/7000000000000000001' }]);
  const buf = makeZip([
    { name: 'TikTok Data/user_data.json', text: '{"a":1}', deflate: true },
    { name: 'TikTok Data/Activity/video_browsing_history.json', text: json },
    { name: 'TikTok Data/README.txt', text: 'not json' },
    { name: 'TikTok Data/видео.json', text: '[]', deflate: true },
  ]);
  const files = await readZip(buf);
  const names = files.map((f) => f.name).sort();
  assert.deepEqual(names, ['TikTok Data/Activity/video_browsing_history.json', 'TikTok Data/user_data.json', 'TikTok Data/видео.json']);
  const watch = files.find((f) => f.name.endsWith('video_browsing_history.json'));
  assert.equal(watch.text, json);
  const uni = files.find((f) => f.name.endsWith('user_data.json'));
  assert.equal(uni.text, '{"a":1}');
});

test('readZip: понятные ошибки для мусора и архива без JSON', async () => {
  await assert.rejects(() => readZip(new Uint8Array(10).buffer), /слишком маленький|ZIP/i);
  const garbage = new Uint8Array(64).fill(7);
  await assert.rejects(() => readZip(garbage.buffer), /ZIP/i);
  const noJson = makeZip([{ name: 'readme.txt', text: 'hello' }]);
  await assert.rejects(() => readZip(noJson), /JSON/i);
});
