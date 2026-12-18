/**
 * 轻盈飘雪背景特效（自动尊重 prefers-reduced-motion）
 */

export function initSnowBackground(canvas) {
  if (!canvas) return () => {};
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) return () => {};

  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  let width = 0;
  let height = 0;
  let flakes = [];
  let rafId = 0;
  let running = true;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const targetCount = Math.min(72, Math.max(28, Math.round((width * height) / 26000)));
    if (flakes.length === 0) {
      for (let i = 0; i < targetCount; i++) {
        flakes.push(createFlake(true));
      }
    } else if (flakes.length < targetCount) {
      while (flakes.length < targetCount) flakes.push(createFlake(true));
    } else if (flakes.length > targetCount) {
      flakes.length = targetCount;
    }
  }

  function createFlake(randomY) {
    const isGold = Math.random() < 0.14;
    return {
      x: Math.random() * width,
      y: randomY ? Math.random() * height : -10 - Math.random() * 40,
      r: 1.1 + Math.random() * 2.4,
      vy: 0.35 + Math.random() * 0.78,
      vx: (Math.random() - 0.5) * 0.35,
      swayAmp: 0.25 + Math.random() * 0.55,
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: 0.008 + Math.random() * 0.015,
      alpha: 0.22 + Math.random() * 0.55,
      isGold,
    };
  }

  function tick() {
    if (!running) return;
    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      f.swayPhase += f.swaySpeed;
      f.x += f.vx + Math.sin(f.swayPhase) * f.swayAmp;
      f.y += f.vy;

      if (f.y > height + 12) {
        flakes[i] = createFlake(false);
        continue;
      }
      if (f.x < -12) f.x = width + 12;
      if (f.x > width + 12) f.x = -12;

      ctx.fillStyle = f.isGold
        ? `rgba(248, 214, 134, ${f.alpha * 0.85})`
        : `rgba(244, 250, 255, ${f.alpha})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    rafId = requestAnimationFrame(tick);
  }

  const onVisibilityChange = () => {
    if (document.hidden) {
      running = false;
      cancelAnimationFrame(rafId);
    } else if (!running) {
      running = true;
      rafId = requestAnimationFrame(tick);
    }
  };

  resize();
  tick();
  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);

  return () => {
    running = false;
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
