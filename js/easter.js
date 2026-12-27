// Пасхалка на главной: кликабельный персонаж со звуком, взрыв после серии
// нажатий и короткое поздравление с Новым годом.

export const EGG_CLICKS_TO_BOOM = 8;
// Голоса для наложенных звуков: клики не обрывают друг друга, на взрыв есть отдельный голос.
export const EGG_POP_VOICES = 10;
export const EGG_BOOM_VOICES = 2;

const PHRASES = ['Ня!', 'Ещё!', 'Хи-хи', 'Ня-ня!', 'Ой-ой…', 'Щас рванёт…', 'Ещё чуть-чуть!'];
const BURST_COLORS = ['#25f4ee', '#fe2c55', '#ffd166', '#ffffff', '#7c5cff', '#a3ff3c'];

/** Подпись в облачке после очередного клика ('' — до первого клика, «Бум!» — на взрыве). */
export function eggPhraseFor(clicks, threshold = EGG_CLICKS_TO_BOOM) {
  if (!Number.isFinite(clicks) || clicks <= 0) return '';
  if (clicks >= threshold) return 'Бум!';
  return PHRASES[(clicks - 1) % PHRASES.length];
}

/** Тон звука растёт с каждым кликом, чтобы персонаж «закипал». */
export function eggPitch(clicks) {
  const n = Number.isFinite(clicks) ? Math.max(1, clicks) : 1;
  return Math.round((1 + Math.min(0.5, (n - 1) * 0.055)) * 100) / 100;
}

export function createEasterEgg() {
  const root = document.getElementById('egg');
  const btn = document.getElementById('eggBtn');
  const bubble = document.getElementById('eggBubble');
  const fx = document.getElementById('eggFx');
  const modal = document.getElementById('nyModal');
  const closeBtn = document.getElementById('nyClose');
  const sound = document.getElementById('eggSound');
  const boomSound = document.getElementById('eggBoomSound');
  const voiceHost = document.getElementById('eggVoicePool');
  if (!root || !btn || !modal) return { close() {} };

  function makePool(source, kind, size) {
    const voices = [];
    const src = source ? source.getAttribute('src') : '';
    if (source) {
      source.dataset.eggVoice = kind;
      voices.push(source);
    }
    if (src) {
      for (let i = voices.length; i < size; i++) {
        try {
          const v = new Audio();
          v.preload = 'auto';
          v.dataset.eggVoice = kind;
          v.src = src;
          v.load();
          if (voiceHost) voiceHost.appendChild(v);
          voices.push(v);
        } catch {
          break;
        }
      }
    }
    return { voices, next: 0 };
  }

  function playVoice(pool, rate = 1) {
    const voices = pool.voices;
    if (!voices.length) return;
    const voice = voices[pool.next % voices.length];
    pool.next = (pool.next + 1) % voices.length;
    try {
      voice.pause();
      voice.currentTime = 0;
      voice.playbackRate = Math.min(2, Math.max(0.5, rate));
      const p = voice.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      /* звук не критичен для пасхалки */
    }
  }

  const popPool = makePool(sound, 'pop', EGG_POP_VOICES);
  const boomPool = makePool(boomSound, 'boom', EGG_BOOM_VOICES);

  let clicks = 0;
  let boomTimer = 0;
  let bubbleTimer = 0;
  let restoreTimer = 0;
  let modalOpen = false;

  const reduced = () =>
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function setBubble(text) {
    if (!bubble) return;
    clearTimeout(bubbleTimer);
    bubble.textContent = text;
    bubble.classList.remove('show');
    if (!text) return;
    void bubble.offsetWidth;
    bubble.classList.add('show');
    bubbleTimer = setTimeout(() => bubble.classList.remove('show'), 1200);
  }

  function playSound(rate = 1) {
    playVoice(popPool, rate);
  }

  function playBoom() {
    playVoice(boomPool, 1);
  }

  function pop() {
    btn.classList.remove('is-pop');
    void btn.offsetWidth;
    btn.classList.add('is-pop');
  }

  function blast() {
    if (!fx || reduced()) return;
    const r = btn.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;

    const ring = document.createElement('span');
    ring.className = 'egg-ring';
    ring.style.left = `${cx}px`;
    ring.style.top = `${cy}px`;
    fx.appendChild(ring);
    setTimeout(() => ring.remove(), 700);

    const total = 28;
    for (let i = 0; i < total; i++) {
      const shard = document.createElement('i');
      shard.className = 'egg-shard';
      const angle = (Math.PI * 2 * i) / total + (Math.random() - 0.5) * 0.4;
      const dist = 70 + Math.random() * 130;
      const size = Math.round(6 + Math.random() * 8);
      shard.style.cssText = [
        `left:${cx}px`,
        `top:${cy}px`,
        `--dx:${Math.round(Math.cos(angle) * dist)}px`,
        `--dy:${Math.round(Math.sin(angle) * dist - 24)}px`,
        `--rot:${Math.round(Math.random() * 680 - 340)}deg`,
        `--s:${size}px`,
        `background:${BURST_COLORS[i % BURST_COLORS.length]}`,
        `animation-delay:${Math.round(Math.random() * 70)}ms`,
      ].join(';');
      fx.appendChild(shard);
      setTimeout(() => shard.remove(), 1200);
    }
  }

  function reset() {
    clearTimeout(boomTimer);
    clearTimeout(restoreTimer);
    clearTimeout(bubbleTimer);
    clicks = 0;
    modalOpen = false;
    modal.hidden = true;
    document.body.classList.remove('ny-open');
    if (fx) fx.replaceChildren();
    root.classList.remove('is-boom', 'is-warm', 'is-hot');
    btn.disabled = false;
    btn.classList.remove('is-pop');
    if (bubble) {
      bubble.classList.remove('show');
      bubble.textContent = '';
    }
    for (const pool of [popPool, boomPool]) {
      pool.next = 0;
      for (const voice of pool.voices) {
        try {
          voice.pause();
          voice.currentTime = 0;
          voice.playbackRate = 1;
        } catch {
          /* ignore */
        }
      }
    }
  }

  function openModal() {
    if (document.body.dataset.screen !== 'landing') return;
    modalOpen = true;
    modal.hidden = false;
    document.body.classList.add('ny-open');
    if (closeBtn) closeBtn.focus({ preventScroll: true });
  }

  function closeModal({ focus = true } = {}) {
    if (!modalOpen && modal.hidden) return;
    reset();
    if (focus && document.body.dataset.screen === 'landing') {
      root.classList.add('is-back');
      restoreTimer = setTimeout(() => root.classList.remove('is-back'), 600);
      btn.focus({ preventScroll: true });
    }
  }

  function boom() {
    root.classList.remove('is-warm', 'is-hot');
    root.classList.add('is-boom');
    btn.disabled = true;
    setBubble(eggPhraseFor(EGG_CLICKS_TO_BOOM));
    playSound(0.72);
    playBoom();
    blast();
    boomTimer = setTimeout(openModal, 460);
  }

  function onClick(e) {
    e.preventDefault();
    if (modalOpen || root.classList.contains('is-boom')) return;
    clicks++;
    pop();
    if (clicks >= EGG_CLICKS_TO_BOOM) {
      boom();
      return;
    }
    const hot = clicks >= EGG_CLICKS_TO_BOOM - 2;
    root.classList.toggle('is-warm', clicks >= Math.ceil(EGG_CLICKS_TO_BOOM / 2) && !hot);
    root.classList.toggle('is-hot', hot);
    setBubble(eggPhraseFor(clicks));
    playSound(eggPitch(clicks));
  }

  btn.addEventListener('click', onClick);
  if (closeBtn) closeBtn.addEventListener('click', () => closeModal());
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && modalOpen) {
        e.preventDefault();
        e.stopPropagation();
        closeModal();
      }
    },
    true,
  );

  return {
    close() {
      if (modalOpen) closeModal({ focus: false });
      else reset();
    },
  };
}
