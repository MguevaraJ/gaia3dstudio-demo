export interface EntranceIntroOptions {
  entrance: HTMLElement;
  image: HTMLImageElement;
  form: HTMLFormElement;
  input: HTMLInputElement;
  tour: HTMLElement;
  reducedMotion: MediaQueryList;
}

interface SanctuaryMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  phase: number;
  hue: 'gold' | 'aqua';
}

export function createEntranceIntro(options: EntranceIntroOptions) {
  const { entrance, image, input, tour, reducedMotion } = options;

  entrance.dataset.introState = 'entering';

  const atmosphere = document.createElement('div');
  atmosphere.className = 'entrance-atmosphere';
  atmosphere.setAttribute('aria-hidden', 'true');
  atmosphere.innerHTML = `
    <div class="entrance-sunbeams"></div>
    <div class="entrance-vignette"></div>
  `;

  const canvas = document.createElement('canvas');
  canvas.className = 'entrance-canvas';
  canvas.setAttribute('aria-hidden', 'true');

  const crest = document.createElement('div');
  crest.className = 'entrance-crest';
  crest.setAttribute('aria-hidden', 'true');
  crest.innerHTML = `
    <div class="entrance-crest-badge">
      <svg class="entrance-crest-svg" viewBox="0 0 32 32" fill="none">
        <circle class="entrance-crest-ring" cx="16" cy="16" r="13.5" stroke="#ffe2b6" stroke-width="1.35" stroke-opacity="0.85"/>
        <circle class="entrance-crest-ring" cx="16" cy="16" r="9.5" stroke="#c2f2ef" stroke-width="1.1" stroke-opacity="0.7"/>
        <path class="entrance-crest-core" d="M16 22.8C14.3 21.2 8.2 17.1 8.2 12.9C8.2 9.1 12.9 7.6 16 11.4C19.1 7.6 23.8 9.1 23.8 12.9C23.8 17.1 17.7 21.2 16 22.8Z" fill="url(#entrance-crest-grad)"/>
        <defs>
          <linearGradient id="entrance-crest-grad" x1="8" y1="8" x2="24" y2="23" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#fffdfa"/>
            <stop offset="0.5" stop-color="#96f2e8"/>
            <stop offset="1" stop-color="#ffe2b6"/>
          </linearGradient>
        </defs>
      </svg>
      <span class="entrance-crest-title">GAIA<small>WORLD</small></span>
    </div>
    <span class="entrance-crest-subtitle">Santuario Inmersivo 360°</span>
  `;

  const portalFlash = document.createElement('div');
  portalFlash.className = 'entrance-portal-flash';
  portalFlash.setAttribute('aria-hidden', 'true');

  entrance.prepend(atmosphere, canvas, crest, portalFlash);

  const ctx = canvas.getContext('2d');
  const motes: SanctuaryMote[] = [];
  let width = 0;
  let height = 0;
  let rafId = 0;
  let destroyed = false;
  let warping = false;
  let warpSpeed = 1;
  let targetPx = 0;
  let targetPy = 0;
  let currentPx = 0;
  let currentPy = 0;
  let pointerX = -9999;
  let pointerY = -9999;

  function resize() {
    const rect = entrance.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function seedMotes() {
    motes.length = 0;
    const count = width < 640 ? 28 : 46;
    for (let i = 0; i < count; i++) {
      motes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.35,
        vy: -0.22 - Math.random() * 0.45,
        radius: 1.3 + Math.random() * 2.6,
        alpha: 0.25 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        hue: i % 3 === 0 ? 'aqua' : 'gold',
      });
    }
  }

  function pulseFromInput() {
    if (reducedMotion.matches || warping) return;
    const cx = width * 0.5;
    const cy = height * 0.82;
    for (let i = 0; i < 4; i++) {
      const angle = -Math.PI * (0.15 + Math.random() * 0.7);
      const speed = 0.9 + Math.random() * 1.4;
      motes.push({
        x: cx + (Math.random() - 0.5) * 140,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 1.8 + Math.random() * 2.2,
        alpha: 0.9,
        phase: Math.random() * Math.PI * 2,
        hue: Math.random() > 0.45 ? 'aqua' : 'gold',
      });
    }
    if (motes.length > 72) motes.splice(0, motes.length - 72);
  }

  function renderFrame(now: number) {
    if (destroyed) return;
    const t = now * 0.001;

    // Suavizado de paralaje + oscilación orgánica autónoma
    const idleX = Math.sin(t * 0.55) * 0.18;
    const idleY = Math.cos(t * 0.42) * 0.14;
    currentPx += (targetPx + idleX - currentPx) * 0.07;
    currentPy += (targetPy + idleY - currentPy) * 0.07;
    entrance.style.setProperty('--px', currentPx.toFixed(4));
    entrance.style.setProperty('--py', currentPy.toFixed(4));

    if (ctx) {
      ctx.clearRect(0, 0, width, height);
      const cx = width * 0.5;
      const cy = height * 0.48;
      if (warping) warpSpeed = Math.min(22, warpSpeed * 1.12);

      for (const m of motes) {
        m.phase += 0.025;
        if (warping) {
          const dx = m.x - cx;
          const dy = m.y - cy;
          const dist = Math.hypot(dx, dy) || 1;
          m.x += (dx / dist) * warpSpeed * (1.2 + m.radius * 0.35);
          m.y += (dy / dist) * warpSpeed * (1.2 + m.radius * 0.35);
        } else {
          m.x += m.vx + Math.sin(m.phase) * 0.25;
          m.y += m.vy;
          const pdx = m.x - pointerX;
          const pdy = m.y - pointerY;
          const pDist = Math.hypot(pdx, pdy);
          if (pDist > 0 && pDist < 110) {
            const push = (1 - pDist / 110) * 0.9;
            m.x += (pdx / pDist) * push;
            m.y += (pdy / pDist) * push;
          }
          if (m.y < -12) m.y = height + 10;
          if (m.x < -12) m.x = width + 10;
          if (m.x > width + 12) m.x = -10;
        }

        const twinkle = 0.55 + 0.45 * Math.sin(m.phase * 1.4);
        const alpha = Math.min(1, m.alpha * twinkle);
        const r = m.radius * (warping ? 1.45 : 1);
        const grad = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, r * 3.4);
        if (m.hue === 'aqua') {
          grad.addColorStop(0, `rgba(230, 255, 252, ${alpha})`);
          grad.addColorStop(0.45, `rgba(150, 242, 232, ${alpha * 0.55})`);
          grad.addColorStop(1, 'rgba(150, 242, 232, 0)');
        } else {
          grad.addColorStop(0, `rgba(255, 250, 235, ${alpha})`);
          grad.addColorStop(0.45, `rgba(255, 226, 182, ${alpha * 0.55})`);
          grad.addColorStop(1, 'rgba(255, 226, 182, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(m.x, m.y, r * 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    rafId = window.requestAnimationFrame(renderFrame);
  }

  function onPointerMove(e: PointerEvent) {
    if (warping || reducedMotion.matches) return;
    const rect = entrance.getBoundingClientRect();
    pointerX = e.clientX - rect.left;
    pointerY = e.clientY - rect.top;
    targetPx = ((pointerX / Math.max(1, rect.width)) - 0.5) * 2;
    targetPy = ((pointerY / Math.max(1, rect.height)) - 0.5) * 2;
  }

  function onPointerLeave() {
    pointerX = -9999;
    pointerY = -9999;
    targetPx = 0;
    targetPy = 0;
  }

  resize();
  seedMotes();

  if (!reducedMotion.matches) {
    if (typeof entrance.animate === 'function') {
      entrance.animate(
        [
          { opacity: 0, filter: 'brightness(0.3) blur(10px)' },
          { opacity: 1, filter: 'brightness(1) blur(0px)' },
        ],
        { duration: 950, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' },
      );
    }
    window.addEventListener('resize', resize, { passive: true });
    entrance.addEventListener('pointermove', onPointerMove, { passive: true });
    entrance.addEventListener('pointerleave', onPointerLeave, { passive: true });
    input.addEventListener('input', pulseFromInput);
    rafId = window.requestAnimationFrame(renderFrame);
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    window.cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resize);
    entrance.removeEventListener('pointermove', onPointerMove);
    entrance.removeEventListener('pointerleave', onPointerLeave);
    input.removeEventListener('input', pulseFromInput);
  }

  async function playPortalWarp() {
    if (reducedMotion.matches || typeof entrance.animate !== 'function') {
      destroy();
      return;
    }
    warping = true;
    entrance.dataset.warping = 'true';
    delete entrance.dataset.introState;

    const warpTiming: KeyframeAnimationOptions = {
      duration: 980,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'forwards',
    };

    const tourReveal = tour.animate(
      [
        { transform: 'scale(1.14)', filter: 'brightness(1.35) blur(8px)' },
        { transform: 'scale(1)', filter: 'brightness(1) blur(0px)' },
      ],
      { duration: 1050, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    );

    await Promise.all([
      image.animate(
        [
          { transform: 'scale(1.08) translate3d(0, 0, 0)', filter: 'brightness(1) blur(0px)' },
          { transform: 'scale(1.52) translate3d(0, -6%, 0)', filter: 'brightness(1.45) blur(10px)' },
        ],
        warpTiming,
      ).finished,
      portalFlash.animate(
        [
          { opacity: 0, transform: 'scale(0.75)' },
          { opacity: 0.92, transform: 'scale(1.18)', offset: 0.48 },
          { opacity: 0, transform: 'scale(1.65)' },
        ],
        warpTiming,
      ).finished,
      entrance.animate(
        [
          { opacity: 1 },
          { opacity: 1, offset: 0.42 },
          { opacity: 0 },
        ],
        warpTiming,
      ).finished,
      tourReveal.finished,
    ]);

    destroy();
  }

  return {
    playPortalWarp,
    destroy,
  };
}
