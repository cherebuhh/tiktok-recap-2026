// Лёгкое конфетти на canvas: без зависимостей, с уважением к prefers-reduced-motion.

const COLORS = ['#25f4ee', '#fe2c55', '#ffffff', '#ffd166', '#8b5cf6', '#a3ff3c', '#ff9a3d'];

export function createConfetti(canvas) {
  const ctx = canvas.getContext('2d');
  let particles = [];
  let raf = 0;
  let last = 0;
  let w = 0;
  let h = 0;

  const reduced = () =>
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, rect.width);
    h = Math.max(1, rect.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 0.45));
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 0) {
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      } else if (p.shape === 1) {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.32, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // ленточка-«змейка»
        ctx.beginPath();
        ctx.moveTo(-p.size / 2, 0);
        ctx.quadraticCurveTo(0, p.size * 0.5, p.size / 2, 0);
        ctx.lineWidth = Math.max(2, p.size / 4);
        ctx.strokeStyle = p.color;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function tick(now) {
    if (!last) last = now;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const drag = Math.pow(0.985, dt * 60);
    let alive = 0;
    for (const p of particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.vy += 1250 * dt;
      p.vx *= drag;
      p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.wobble += p.wobbleSpeed * dt;
      p.x += Math.sin(p.wobble) * 30 * dt;
      if (p.life > 0 && p.y < h + 40) alive++;
    }
    if (alive === 0) {
      particles = [];
      ctx.clearRect(0, 0, w, h);
      raf = 0;
      last = 0;
      return;
    }
    draw();
    raf = requestAnimationFrame(tick);
  }

  function burst(opts = {}) {
    if (reduced()) return;
    const count = opts.count || 90;
    resize();
    const originX = w / 2;
    const originY = h * 0.58;
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const angle = (-Math.PI / 2) + side * (0.25 + Math.random() * 0.85);
      const speed = 420 + Math.random() * 780;
      particles.push({
        x: originX + (Math.random() - 0.5) * w * 0.3,
        y: originY + (Math.random() - 0.5) * 60,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 120,
        size: 9 + Math.random() * 11,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 12,
        shape: Math.floor(Math.random() * 3),
        life: 1.7 + Math.random() * 1.1,
        wobble: Math.random() * 6,
        wobbleSpeed: 4 + Math.random() * 6,
      });
    }
    if (particles.length > 420) particles = particles.slice(-420);
    if (!raf) {
      last = 0;
      raf = requestAnimationFrame(tick);
    }
  }

  function clear() {
    particles = [];
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
    ctx.clearRect(0, 0, w, h);
  }

  return { burst, clear };
}
