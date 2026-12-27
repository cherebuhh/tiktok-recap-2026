// Генератор звука взрыва для пасхалки: синтез локального WAV без внешних сэмплов.
// Запуск: node scripts/make-boom.mjs

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets', 'easter', 'boom.wav');
const SR = 44100;
const DUR = 1.35;
const N = Math.round(SR * DUR);

let seed = 0x5f3759df;
function rand() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const noise = () => rand() * 2 - 1;

const samples = new Float64Array(N);
let lp1 = 0;
let lp2 = 0;
let hpLp = 0;
let rlp1 = 0;
let rlp2 = 0;
let subPhase = 0;
let crackleEnv = 0;

for (let i = 0; i < N; i++) {
  const t = i / SR;
  const w = noise();

  // Основное тело взрыва: шум, у которого срез фильтра быстро падает от 5 кГц к 260 Гц.
  const cut = 260 + 5200 * Math.exp(-t / 0.085);
  const a = 1 - Math.exp((-2 * Math.PI * cut) / SR);
  lp1 += a * (w - lp1);
  lp2 += a * (lp1 - lp2);
  const body = lp2 * Math.exp(-t / 0.24) * 1.35;

  // Низкий «бум»: синус, скользящий от 130 к 38 Гц.
  const fSub = 38 + 92 * Math.exp(-t / 0.11);
  subPhase += (2 * Math.PI * fSub) / SR;
  const sub = Math.sin(subPhase) * Math.exp(-t / 0.2) * (1 - Math.exp(-t / 0.004)) * 0.95;

  // Щелчок в первые миллисекунды.
  const ah = 1 - Math.exp((-2 * Math.PI * 3200) / SR);
  hpLp += ah * (w - hpLp);
  const snap = (w - hpLp) * Math.exp(-t / 0.028) * 0.85;

  // Низкий гулкий хвост.
  const ar = 1 - Math.exp((-2 * Math.PI * 140) / SR);
  rlp1 += ar * (w - rlp1);
  rlp2 += ar * (rlp1 - rlp2);
  const rumble = rlp2 * Math.exp(-t / 0.5) * (1 - Math.exp(-t / 0.06)) * 2.2;

  // Треск разлетающихся обломков: редкие короткие всплески.
  if (t > 0.04 && t < 1.05) {
    const rate = 240 * Math.exp(-t / 0.32);
    if (rand() < rate / SR) crackleEnv += 0.25 + rand() * 0.9;
  }
  crackleEnv *= Math.exp(-1 / (0.0035 * SR));
  const crackle = ((w - hpLp) * 0.9 + w * 0.14) * crackleEnv * 0.9;

  let s = body + sub + snap + rumble + crackle;
  s = Math.tanh(s * 1.25) * 0.9;

  // Мягкие края, чтобы не было щелчков старта/обрыва.
  const fadeIn = Math.min(1, t / 0.003);
  const fadeOut = Math.min(1, (DUR - t) / 0.15);
  samples[i] = s * fadeIn * Math.max(0, fadeOut);
}

let peak = 0;
for (const s of samples) peak = Math.max(peak, Math.abs(s));
const gain = 0.92 / (peak || 1);

const dataBytes = N * 2;
const buf = Buffer.alloc(44 + dataBytes);
buf.write('RIFF', 0);
buf.writeUInt32LE(36 + dataBytes, 4);
buf.write('WAVE', 8);
buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20); // PCM
buf.writeUInt16LE(1, 22); // mono
buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 2, 28);
buf.writeUInt16LE(2, 32);
buf.writeUInt16LE(16, 34);
buf.write('data', 36);
buf.writeUInt32LE(dataBytes, 40);

for (let i = 0; i < N; i++) {
  const v = Math.max(-1, Math.min(1, samples[i] * gain));
  buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, buf);

const rms = (from, to) => {
  const a = Math.floor(from * SR);
  const b = Math.min(N, Math.floor(to * SR));
  let sum = 0;
  for (let i = a; i < b; i++) sum += samples[i] * gain * (samples[i] * gain);
  return Math.sqrt(sum / Math.max(1, b - a));
};
console.log(`boom.wav: ${buf.length} байт, ${DUR} с, 16-bit mono ${SR} Гц`);
console.log(
  'RMS по окнам:',
  [0, 0.05, 0.2, 0.5, 0.9, 1.2].map((t, i, arr) => (i < arr.length - 1 ? `${t.toFixed(2)}–${arr[i + 1].toFixed(2)}с=${rms(t, arr[i + 1]).toFixed(3)}` : '')).filter(Boolean).join(', '),
);
