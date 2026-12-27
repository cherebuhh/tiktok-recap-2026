// Вторая пасхалка: шуточная капча при попытке загрузить файл.
// Чтобы пройти проверку, нужно потянуть персонажа за нос вниз.

export const CAPTCHA_FRAMES = 8;
// Насколько сильно нужно тянуть нос: доля высоты персонажа, но не меньше/больше лимитов.
export const CAPTCHA_PULL_RATIO = 0.28;
export const CAPTCHA_PULL_MIN = 70;
export const CAPTCHA_PULL_MAX = 130;

export const CAPTCHA_NOSE_FRAME_URLS = Object.freeze(
  Array.from({ length: CAPTCHA_FRAMES }, (_, i) => `assets/easter/captcha/nose-${i}.webp`),
);

/** Дистанция перетаскивания в пикселях, после которой проверка засчитывается. */
export function captchaPullThreshold(charHeight) {
  const h = Number.isFinite(charHeight) && charHeight > 0 ? charHeight : 320;
  return Math.min(CAPTCHA_PULL_MAX, Math.max(CAPTCHA_PULL_MIN, h * CAPTCHA_PULL_RATIO));
}

/** Прогресс натяжения носа от 0 до 1. */
export function captchaPullProgress(pull, threshold = CAPTCHA_PULL_MIN) {
  if (!Number.isFinite(pull) || pull <= 0) return 0;
  const limit = Number.isFinite(threshold) && threshold > 0 ? threshold : CAPTCHA_PULL_MIN;
  return Math.min(1, pull / limit);
}

/** Номер кадра с носом (0 — обычный, 7 — самый длинный) для прогресса 0..1. */
export function captchaFrameFor(progress) {
  const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  return Math.round(p * (CAPTCHA_FRAMES - 1));
}

export function createCaptcha() {
  const modal = document.getElementById('captchaModal');
  const char = document.getElementById('captchaChar');
  const noseBtn = document.getElementById('captchaNose');
  const noseImg = document.getElementById('captchaNoseImg');
  const closeBtn = document.getElementById('captchaClose');
  const meter = document.getElementById('captchaMeter');
  const meterFill = document.getElementById('captchaMeterFill');
  const hint = document.getElementById('captchaHint');
  if (!modal || !char || !noseBtn || !noseImg) {
    return { require: (action) => action && action(), close() {}, isOpen: () => false, isVerified: () => true };
  }

  // Заранее загружаем все кадры носа, чтобы перетаскивание было мгновенным и без мигания.
  const preload = CAPTCHA_NOSE_FRAME_URLS.map((src) => {
    const img = new Image();
    img.src = src;
    return img;
  });

  let verified = false;
  let open = false;
  let passed = false;
  let pendingAction = null;
  let successDelay = 0;
  let finishTimer = 0;
  let lastFocus = null;
  let drag = null;
  let progress = 0;
  let frame = 0;

  function setHint(text, ready = false) {
    if (!hint) return;
    hint.textContent = text;
    hint.classList.toggle('is-ready', ready);
  }

  function setFrame(index) {
    const next = Math.max(0, Math.min(CAPTCHA_FRAMES - 1, index));
    if (next === frame) return;
    frame = next;
    noseImg.src = CAPTCHA_NOSE_FRAME_URLS[frame];
    noseBtn.dataset.frame = String(frame);
  }

  function setProgress(value) {
    progress = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
    const pct = Math.round(progress * 100);
    if (meterFill) meterFill.style.width = `${pct}%`;
    if (meter) meter.setAttribute('aria-valuenow', String(pct));
    char.style.setProperty('--captcha-pull', progress.toFixed(3));
    setFrame(captchaFrameFor(progress));
    if (!passed) {
      if (drag && progress >= 1) setHint('Отпусти нос — готово!', true);
      else if (drag && progress > 0) setHint('Тяни сильнее…');
      else setHint('Потяни нос вниз');
    }
  }

  function resetVisuals() {
    drag = null;
    passed = false;
    frame = -1; // чтобы setFrame гарантированно вернул первый кадр
    noseImg.src = CAPTCHA_NOSE_FRAME_URLS[0];
    noseBtn.dataset.frame = '0';
    setFrame(0);
    char.classList.remove('is-pulling', 'is-success');
    modal.classList.remove('is-done');
    noseBtn.classList.remove('is-grabbing');
    noseBtn.removeAttribute('aria-disabled');
    setProgress(0);
    setHint('Потяни нос вниз');
  }

  function closeModal({ restoreFocus = true } = {}) {
    if (!open) return;
    open = false;
    clearTimeout(finishTimer);
    finishTimer = 0;
    pendingAction = null;
    successDelay = 0;
    modal.hidden = true;
    document.body.classList.remove('captcha-open');
    resetVisuals();
    const target = lastFocus;
    lastFocus = null;
    if (restoreFocus && target && target.isConnected && typeof target.focus === 'function') {
      target.focus({ preventScroll: true });
    }
  }

  function cancel() {
    if (!open) return;
    closeModal({ restoreFocus: true });
  }

  function complete() {
    if (!open || passed) return;
    passed = true;
    drag = null;
    noseBtn.classList.remove('is-grabbing');
    char.classList.remove('is-pulling');
    char.classList.add('is-success');
    modal.classList.add('is-done');
    noseBtn.setAttribute('aria-disabled', 'true');
    setProgress(1);
    setHint('Проверка пройдена!', true);
    verified = true;

    const action = pendingAction;
    pendingAction = null;
    const delay = successDelay;
    successDelay = 0;

    if (delay > 0) {
      finishTimer = setTimeout(() => {
        finishTimer = 0;
        closeModal({ restoreFocus: false });
        if (action) action();
      }, delay);
    } else {
      // Для выбора файла вызываем действие синхронно, пока браузер считает это жестом пользователя.
      closeModal({ restoreFocus: false });
      if (action) action();
    }
  }

  function endDrag(e, canceled = false) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag;
    drag = null;
    char.classList.remove('is-pulling');
    noseBtn.classList.remove('is-grabbing');
    try {
      noseBtn.releasePointerCapture(d.id);
    } catch {
      /* захват уже снят */
    }
    if (!canceled && d.pull >= d.threshold) {
      complete();
    } else {
      setProgress(0);
    }
  }

  noseBtn.addEventListener('pointerdown', (e) => {
    if (!open || passed) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try {
      noseBtn.focus({ preventScroll: true });
    } catch {
      /* фокус не критичен */
    }
    const rect = char.getBoundingClientRect();
    drag = {
      id: e.pointerId,
      startY: e.clientY,
      pull: 0,
      threshold: captchaPullThreshold(rect.height),
    };
    try {
      noseBtn.setPointerCapture(e.pointerId);
    } catch {
      /* без захвата тоже работает */
    }
    noseBtn.classList.add('is-grabbing');
    char.classList.add('is-pulling');
    setProgress(0);
  });

  noseBtn.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    e.preventDefault();
    drag.pull = Math.max(0, e.clientY - drag.startY);
    setProgress(captchaPullProgress(drag.pull, drag.threshold));
  });

  noseBtn.addEventListener('pointerup', (e) => endDrag(e));
  noseBtn.addEventListener('pointercancel', (e) => endDrag(e, true));
  noseBtn.addEventListener('lostpointercapture', (e) => {
    if (drag && drag.id === e.pointerId) endDrag(e, true);
  });

  // Клавиатура и скринридеры: обычный Enter/Space по кнопке (detail === 0) сразу тянет нос до конца.
  // Обычный клик мышью без перетаскивания проверку не проходит.
  noseBtn.addEventListener('click', (e) => {
    if (!open || passed) return;
    if (e.detail !== 0) return;
    e.preventDefault();
    complete();
  });

  closeBtn?.addEventListener('click', cancel);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) cancel();
  });

  document.addEventListener(
    'keydown',
    (e) => {
      if (!open) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cancel();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = [closeBtn, noseBtn].filter((el) => el && !el.disabled && !el.hidden);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !modal.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !modal.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    },
    true,
  );

  function requireVerification(action, { successDelay: delay = 0 } = {}) {
    if (typeof action !== 'function') return;
    if (verified) {
      action();
      return;
    }
    if (open) return;
    open = true;
    passed = false;
    pendingAction = action;
    successDelay = Math.max(0, Number(delay) || 0);
    lastFocus = document.activeElement;
    resetVisuals();
    modal.hidden = false;
    document.body.classList.add('captcha-open');
    noseBtn.focus({ preventScroll: true });
  }

  return {
    require: requireVerification,
    close() {
      if (open) closeModal({ restoreFocus: false });
    },
    isOpen: () => open,
    isVerified: () => verified,
  };
}
