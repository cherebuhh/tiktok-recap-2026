// Фоновая музыка recap. Синтезируется прямо в браузере через Web Audio API:
// никаких аудиофайлов и внешних запросов. У каждого слайда свой трек (лад, темп,
// аккорды, рисунок арпеджио и тембр), а громкость и выключение сохраняются.

const LS_KEY = 'ttr:sound:v1';
const DEFAULT_VOLUME = 0.45;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
};

// prog — ступени лада для аккордов по тактам; arp — смещения ступеней для мелодии
// (null — пауза), 8 шагов на такт. root — MIDI-нота тоники.
export const TRACK_PRESETS = {
  intro: { bpm: 88, root: 57, scale: 'minor', prog: [0, 5, 3, 4], wave: 'sine', arp: [0, 2, 4, 2, 5, 4, 2, 4], lead: 0.14, pad: 0.075, bass: 0.1, cutoff: 2100, perc: 0.06, delay: 0.38 },
  total: { bpm: 106, root: 60, scale: 'major', prog: [0, 4, 5, 3], wave: 'triangle', arp: [0, 2, 4, 5, 4, 2, 4, 2], lead: 0.16, pad: 0.06, bass: 0.12, cutoff: 2400, perc: 0.18, delay: 0.2 },
  firstlast: { bpm: 76, root: 62, scale: 'dorian', prog: [0, 3, 5, 4], wave: 'sine', arp: [0, null, 4, 2, 5, null, 4, 6], lead: 0.14, pad: 0.085, bass: 0.1, cutoff: 1650, perc: 0.03, delay: 0.42 },
  months: { bpm: 98, root: 65, scale: 'mixolydian', prog: [0, 6, 3, 4], wave: 'triangle', arp: [0, 2, 4, 2, 6, 4, 5, 2], lead: 0.14, pad: 0.06, bass: 0.11, cutoff: 2200, perc: 0.13, delay: 0.26 },
  rhythm: { bpm: 102, root: 52, scale: 'phrygian', prog: [0, 1, 5, 4], wave: 'sawtooth', arp: [0, null, 2, 4, null, 2, 5, 4], lead: 0.1, pad: 0.065, bass: 0.14, cutoff: 1500, perc: 0.2, delay: 0.28 },
  creators: { bpm: 94, root: 67, scale: 'major', prog: [0, 5, 3, 4], wave: 'sine', arp: [0, 4, 2, 5, 7, 5, 4, 2], lead: 0.13, pad: 0.055, bass: 0.09, cutoff: 2600, perc: 0.08, delay: 0.34 },
  rewatched: { bpm: 82, root: 59, scale: 'minor', prog: [0, 3, 5, 2], wave: 'triangle', arp: [0, 2, 5, 4, 2, 6, 5, 2], lead: 0.13, pad: 0.09, bass: 0.1, cutoff: 1750, perc: 0.04, delay: 0.44 },
  themes: { bpm: 90, root: 62, scale: 'dorian', prog: [0, 4, 2, 6], wave: 'triangle', arp: [0, 2, 4, 6, 5, 4, 2, 4], lead: 0.14, pad: 0.065, bass: 0.1, cutoff: 2000, perc: 0.1, delay: 0.3 },
  likes: { bpm: 110, root: 64, scale: 'major', prog: [0, 5, 3, 4], wave: 'square', arp: [0, 4, 2, 4, 5, 4, 2, 6], lead: 0.075, pad: 0.06, bass: 0.11, cutoff: 2000, perc: 0.16, delay: 0.22 },
  searches: { bpm: 86, root: 55, scale: 'minor', prog: [0, 2, 5, 4], wave: 'sine', arp: [0, null, 2, 4, null, 5, 4, null], lead: 0.15, pad: 0.08, bass: 0.11, cutoff: 1900, perc: 0.05, delay: 0.46 },
  comments: { bpm: 100, root: 65, scale: 'lydian', prog: [0, 4, 5, 2], wave: 'triangle', arp: [0, 2, 4, 6, 4, 2, 5, 4], lead: 0.13, pad: 0.055, bass: 0.1, cutoff: 2400, perc: 0.12, delay: 0.26 },
  shares: { bpm: 112, root: 67, scale: 'major', prog: [0, 3, 5, 4], wave: 'triangle', arp: [0, 4, 5, 4, 2, 4, 6, 5], lead: 0.15, pad: 0.055, bass: 0.12, cutoff: 2500, perc: 0.2, delay: 0.2 },
  records: { bpm: 104, root: 62, scale: 'major', prog: [0, 4, 5, 3], wave: 'triangle', arp: [0, 4, 2, 5, 4, 6, 5, 4], lead: 0.15, pad: 0.065, bass: 0.12, cutoff: 2400, perc: 0.17, delay: 0.24 },
  archetype: { bpm: 80, root: 57, scale: 'minor', prog: [0, 5, 2, 6], wave: 'sine', arp: [0, 4, 2, 5, null, 4, 6, 2], lead: 0.14, pad: 0.09, bass: 0.1, cutoff: 1600, perc: 0.04, delay: 0.48 },
  final: { bpm: 100, root: 60, scale: 'major', prog: [0, 5, 3, 4], wave: 'triangle', arp: [0, 2, 4, 5, 7, 5, 4, 2], lead: 0.15, pad: 0.07, bass: 0.12, cutoff: 2500, perc: 0.15, delay: 0.3 },
};

export function hasTrack(id) {
  return Object.prototype.hasOwnProperty.call(TRACK_PRESETS, id);
}

/** MIDI-номер ноты по ступени лада (степени могут выходить за октаву) */
export function scaleNote(root, scale, degree, octave = 0) {
  const n = scale.length;
  const oct = Math.floor(degree / n);
  const idx = ((degree % n) + n) % n;
  return root + scale[idx] + 12 * (oct + octave);
}

function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function readSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      const v = Number(raw.volume);
      return {
        volume: Number.isFinite(v) ? clamp(v, 0, 1) : DEFAULT_VOLUME,
        muted: !!raw.muted,
      };
    }
  } catch {
    /* localStorage может быть недоступен */
  }
  return { volume: DEFAULT_VOLUME, muted: false };
}

function writeSettings(volume, muted) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify({ volume: Math.round(volume * 100) / 100, muted: !!muted }));
  } catch {
    /* ignore */
  }
}

/**
 * Создаёт плеер фоновой музыки.
 * @param {{ onChange?: () => void }} [options]
 */
export function createMusicPlayer(options = {}) {
  let onChange = typeof options.onChange === 'function' ? options.onChange : null;
  const saved = readSettings();
  let volume = saved.volume;
  let muted = saved.muted;
  let ducked = false;
  let active = false;
  let desiredId = 'intro';

  let ctx = null;
  let master = null;
  let delayIn = null;
  let noiseBuf = null;
  let current = null;

  function emit() {
    if (onChange) {
      try {
        onChange();
      } catch {
        /* ignore */
      }
    }
  }

  function targetGain() {
    if (muted || ducked) return 0;
    return Math.pow(clamp(volume, 0, 1), 1.4) * 0.9;
  }

  function applyMaster(immediate = false) {
    if (!ctx || !master) return;
    const t = ctx.currentTime;
    const g = targetGain();
    try {
      master.gain.cancelScheduledValues(t);
      if (immediate) master.gain.setValueAtTime(g, t);
      else master.gain.setTargetAtTime(g, t, 0.07);
    } catch {
      master.gain.value = g;
    }
  }

  function ensureContext() {
    if (ctx) return ctx;
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch {
      ctx = null;
      return null;
    }

    master = ctx.createGain();
    master.gain.value = targetGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 22;
    comp.ratio.value = 4;
    comp.attack.value = 0.006;
    comp.release.value = 0.24;
    master.connect(comp);
    comp.connect(ctx.destination);

    // Эхо-линия для «объёма»: delay -> фильтр -> master, с обратной связью
    delayIn = ctx.createGain();
    const delay = ctx.createDelay(1.5);
    delay.delayTime.value = 0.32;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.3;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 2600;
    const wet = ctx.createGain();
    wet.gain.value = 0.9;
    delayIn.connect(delay);
    delay.connect(tone);
    tone.connect(wet);
    wet.connect(master);
    delay.connect(feedback);
    feedback.connect(delay);

    // Белый шум для хэтов (один буфер на всё)
    try {
      const len = Math.floor(ctx.sampleRate * 0.2);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch {
      noiseBuf = null;
    }
    return ctx;
  }

  function playPluck(t, freq, dur, wave, vel, dest, send) {
    const o = ctx.createOscillator();
    o.type = wave;
    o.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vel, t + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(dest);
    if (send) g.connect(send);
    o.start(t);
    o.stop(t + dur + 0.06);
  }

  function playPad(t, freqs, dur, preset, dest) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(preset.cutoff, t);
    filter.Q.value = 0.5;
    filter.connect(dest);
    const lvl = preset.pad * 0.42;
    for (let i = 0; i < freqs.length; i++) {
      const f = freqs[i];
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(lvl, t + 0.4);
      g.gain.setValueAtTime(lvl, t + Math.max(0.45, dur - 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.9);
      g.connect(filter);
      const o1 = ctx.createOscillator();
      o1.type = 'triangle';
      o1.frequency.setValueAtTime(f, t);
      const o2 = ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.setValueAtTime(f, t);
      o2.detune.setValueAtTime(i % 2 ? 6 : -6, t);
      o1.connect(g);
      o2.connect(g);
      o1.start(t);
      o2.start(t);
      o1.stop(t + dur + 1);
      o2.stop(t + dur + 1);
    }
  }

  function playBass(t, freq, dur, vel, dest) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vel, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(dest);
    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.setValueAtTime(freq, t);
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(freq, t);
    o1.connect(g);
    o2.connect(g);
    o1.start(t);
    o2.start(t);
    o1.stop(t + dur + 0.05);
    o2.stop(t + dur + 0.05);
  }

  function playKick(t, vel, dest) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(135, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vel, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + 0.25);
  }

  function playHat(t, vel, dest) {
    if (!noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6500, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vel, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(hp);
    hp.connect(g);
    g.connect(dest);
    src.start(t);
    src.stop(t + 0.07);
  }

  function scheduleStep(tr) {
    const p = tr.preset;
    const scale = SCALES[p.scale] || SCALES.minor;
    const t = tr.nextTime;
    const step = tr.step;
    const bar = tr.bar;
    const deg = p.prog[bar % p.prog.length];

    if (step === 0) {
      const chord = [0, 2, 4].map((o) => midiToFreq(scaleNote(p.root, scale, deg + o, 0)));
      playPad(t, chord, tr.stepDur * 8, p, tr.gain);
    }

    if (step === 0 || step === 4) {
      const bassNote = midiToFreq(scaleNote(p.root, scale, deg, -1));
      playBass(t, bassNote, tr.stepDur * (step === 0 ? 3.4 : 2.6), p.bass, tr.gain);
    }

    const off = p.arp[step % p.arp.length];
    if (off !== null && off !== undefined) {
      const note = midiToFreq(scaleNote(p.root, scale, deg + off, 1));
      playPluck(t, note, tr.stepDur * 2.2, p.wave, p.lead, tr.gain, tr.send);
    }

    if (p.perc > 0) {
      if (step === 0 || step === 4) playKick(t, p.perc, tr.gain);
      if (step % 2 === 1) playHat(t, p.perc * 0.14, tr.gain);
    }
  }

  function stopTrack(tr, fade = 0.35) {
    if (!tr) return;
    tr.stopped = true;
    clearInterval(tr.timer);
    if (ctx) {
      const t = ctx.currentTime;
      try {
        tr.gain.gain.cancelScheduledValues(t);
        tr.gain.gain.setValueAtTime(Math.max(tr.gain.gain.value, 0.0001), t);
        tr.gain.gain.exponentialRampToValueAtTime(0.0001, t + fade);
      } catch {
        /* ignore */
      }
    }
    setTimeout(() => {
      try {
        tr.gain.disconnect();
        tr.send.disconnect();
      } catch {
        /* ignore */
      }
    }, (fade + 0.15) * 1000);
  }

  function startTrack(id) {
    if (!ctx) return;
    if (current && current.id === id) return;
    if (current) {
      stopTrack(current);
      current = null;
    }
    const preset = TRACK_PRESETS[id] || TRACK_PRESETS.intro;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 0.5);
    gain.connect(master);
    const send = ctx.createGain();
    send.gain.value = preset.delay;
    send.connect(delayIn);

    const tr = {
      id,
      preset,
      gain,
      send,
      step: 0,
      bar: 0,
      nextTime: ctx.currentTime + 0.14,
      stepDur: 60 / preset.bpm / 2,
      timer: 0,
      stopped: false,
    };
    const tick = () => {
      if (tr.stopped || !ctx) return;
      try {
        while (tr.nextTime < ctx.currentTime + 0.22) {
          scheduleStep(tr);
          tr.step++;
          if (tr.step >= 8) {
            tr.step = 0;
            tr.bar++;
          }
          tr.nextTime += tr.stepDur;
        }
      } catch {
        /* если синтез почему-то сорвался — музыка просто не играет, recap работает */
      }
    };
    tick();
    tr.timer = setInterval(tick, 45);
    current = tr;
  }

  function unlock() {
    const c = ensureContext();
    if (!c) return;
    if (c.state === 'suspended') {
      try {
        const p = c.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch {
        /* ignore */
      }
    }
    if (active && !current) startTrack(desiredId);
  }

  return {
    /** Запустить музыку для текущего слайда (вызывать при открытии recap) */
    start() {
      active = true;
      const c = ensureContext();
      if (!c) return;
      if (c.state === 'suspended') {
        try {
          const p = c.resume();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {
          /* ignore */
        }
      }
      applyMaster(true);
      startTrack(desiredId);
    },
    /** Остановить музыку (выход из recap) */
    stop() {
      active = false;
      if (current) {
        stopTrack(current, 0.25);
        current = null;
      }
    },
    /** Разблокировать звук после жеста пользователя */
    unlock,
    /** Сменить трек под слайд */
    setSlide(id) {
      desiredId = id;
      if (active && ctx && !current) startTrack(id);
      else if (current && current.id !== id) startTrack(id);
      emit();
    },
    /** Приглушить музыку на время просмотра видео */
    duck(on) {
      const next = !!on;
      if (ducked === next) return;
      ducked = next;
      applyMaster(false);
    },
    setVolume(v) {
      const n = Number(v);
      if (!Number.isFinite(n)) return;
      volume = clamp(n, 0, 1);
      writeSettings(volume, muted);
      applyMaster(false);
      emit();
    },
    getVolume() {
      return volume;
    },
    setMuted(v) {
      muted = !!v;
      writeSettings(volume, muted);
      applyMaster(false);
      emit();
    },
    toggleMuted() {
      this.setMuted(!muted);
      return muted;
    },
    isMuted() {
      return muted;
    },
    getState() {
      return {
        volume,
        muted,
        ducked,
        active,
        desiredId,
        trackId: current ? current.id : null,
        ctxState: ctx ? ctx.state : 'none',
      };
    },
    onChange(fn) {
      onChange = typeof fn === 'function' ? fn : null;
    },
  };
}
