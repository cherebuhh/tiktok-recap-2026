// Минимальный читатель ZIP без внешних зависимостей.
// Достаёт только .json-файлы; поддерживает методы store (0) и deflate (8),
// а также Zip64-поля для больших архивов. Распаковка — через DecompressionStream('deflate-raw').

const SIG_EOCD = 0x06054b50;
const SIG_EOCD64_LOCATOR = 0x07064b50;
const SIG_EOCD64 = 0x06064b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_LOCAL = 0x04034b50;

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Этот браузер не умеет распаковывать ZIP. Распакуй архив вручную и загрузи JSON-файлы.');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * @param {ArrayBuffer} buffer
 * @returns {Promise<{name: string, text: string, size: number}[]>}
 */
export async function readZip(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  if (bytes.length < 22) throw new Error('Файл слишком маленький для ZIP-архива');

  // Ищем End Of Central Directory с конца (комментарий архива может занимать до 64 КБ)
  let eocd = -1;
  const minPos = Math.max(0, bytes.length - 22 - 0xffff);
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === SIG_EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Не похоже на ZIP-архив: не найден конец оглавления');

  let count = view.getUint16(eocd + 10, true);
  let cdOffset = view.getUint32(eocd + 16, true);

  // Zip64
  if (count === 0xffff || cdOffset === 0xffffffff) {
    const loc = eocd - 20;
    if (loc >= 0 && view.getUint32(loc, true) === SIG_EOCD64_LOCATOR) {
      const eocd64 = Number(view.getBigUint64(loc + 8, true));
      if (eocd64 >= 0 && eocd64 + 56 <= bytes.length && view.getUint32(eocd64, true) === SIG_EOCD64) {
        count = Number(view.getBigUint64(eocd64 + 32, true));
        cdOffset = Number(view.getBigUint64(eocd64 + 48, true));
      }
    }
  }

  const dec = new TextDecoder('utf-8');
  const files = [];
  let p = cdOffset;
  for (let i = 0; i < count; i++) {
    if (p + 46 > bytes.length || view.getUint32(p, true) !== SIG_CENTRAL) break;
    const flags = view.getUint16(p + 8, true);
    const method = view.getUint16(p + 10, true);
    let compSize = view.getUint32(p + 20, true);
    let uncompSize = view.getUint32(p + 24, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    let localOffset = view.getUint32(p + 42, true);
    const nameBytes = bytes.subarray(p + 46, p + 46 + nameLen);
    const extraStart = p + 46 + nameLen;
    const extraEnd = extraStart + extraLen;
    const name = dec.decode(nameBytes);
    p = extraEnd + commentLen;

    // Zip64 extra field (0x0001)
    if (compSize === 0xffffffff || uncompSize === 0xffffffff || localOffset === 0xffffffff) {
      let e = extraStart;
      while (e + 4 <= extraEnd) {
        const id = view.getUint16(e, true);
        const sz = view.getUint16(e + 2, true);
        if (id === 0x0001) {
          let q = e + 4;
          const qEnd = Math.min(extraEnd, q + sz);
          if (uncompSize === 0xffffffff && q + 8 <= qEnd) { uncompSize = Number(view.getBigUint64(q, true)); q += 8; }
          if (compSize === 0xffffffff && q + 8 <= qEnd) { compSize = Number(view.getBigUint64(q, true)); q += 8; }
          if (localOffset === 0xffffffff && q + 8 <= qEnd) { localOffset = Number(view.getBigUint64(q, true)); q += 8; }
          break;
        }
        e += 4 + sz;
      }
    }

    if (!/\.json$/i.test(name) || name.endsWith('/')) continue;
    if (flags & 1) continue; // зашифрованные файлы пропускаем
    if (flags & 0x800) {
      // имена в UTF-8 — уже декодированы
    }
    if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== SIG_LOCAL) continue;
    const lNameLen = view.getUint16(localOffset + 26, true);
    const lExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const comp = bytes.subarray(dataStart, dataStart + compSize);
    let data;
    try {
      if (method === 0) data = comp;
      else if (method === 8) data = await inflateRaw(comp);
      else continue;
    } catch {
      continue;
    }
    if (data.length > 80 * 1024 * 1024) continue; // защита от гигантских файлов
    files.push({ name, text: dec.decode(data), size: uncompSize || data.length });
  }
  if (!files.length) {
    throw new Error('В ZIP-архиве не нашлось JSON-файлов. Нужен экспорт TikTok в формате JSON.');
  }
  return files;
}
