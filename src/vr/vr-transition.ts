import './vr-transition.css';

export interface VrSimulatorEnterOptions {
  smooth: boolean;
  sceneName: string;
  preload: Promise<unknown>;
  onActivateVr: () => void;
}

export interface VrSimulatorExitOptions {
  smooth: boolean;
  sceneName: string;
  onBeginPullback?: () => void;
  onDeactivateVr: () => void;
}

const BINOCULAR_LENS_PATH =
  'M 470 165 C 635 165 745 255 775 375 C 787 420 813 420 825 375 ' +
  'C 855 255 965 165 1130 165 C 1345 165 1475 295 1475 455 ' +
  'C 1475 635 1335 745 1140 745 C 985 745 875 660 830 565 ' +
  'C 812 528 788 528 770 565 C 725 660 615 745 460 745 ' +
  'C 265 745 125 635 125 455 C 125 295 255 165 470 165 Z';

function nextAnimationFrame(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

export function createVrTransition(tourRoot: HTMLElement) {
  const overlay = document.createElement('div');
  overlay.className = 'vr-portal-transition';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.hidden = true;

  overlay.innerHTML = `
    <div class="vr-portal-backdrop"></div>
    <svg class="vr-portal-visor" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" focusable="false">
      <path class="vr-portal-visor-mask" fill-rule="evenodd" d="M 0 0 H 1600 V 900 H 0 Z ${BINOCULAR_LENS_PATH}"/>
      <path class="vr-portal-visor-rim" d="${BINOCULAR_LENS_PATH}"/>
      <path class="vr-portal-visor-accent" d="${BINOCULAR_LENS_PATH}"/>
    </svg>
    <div class="vr-portal-core">
      <div class="vr-portal-emblem">
        <span class="vr-portal-halo"></span>
        <span class="vr-portal-ring vr-portal-ring--outer"></span>
        <span class="vr-portal-ring vr-portal-ring--inner"></span>
        <svg class="vr-portal-goggles" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" focusable="false">
          <rect x="2" y="7" width="20" height="10" rx="3.5"/>
          <path d="M9.5 17c.7-1.6 1.5-2.4 2.5-2.4s1.8.8 2.5 2.4"/>
          <circle cx="7.5" cy="12" r="1.8"/>
          <circle cx="16.5" cy="12" r="1.8"/>
        </svg>
      </div>
      <div class="vr-portal-copy">
        <span class="vr-portal-eyebrow"></span>
        <strong class="vr-portal-title"></strong>
      </div>
    </div>
  `;

  const eyebrowEl = overlay.querySelector('.vr-portal-eyebrow') as HTMLElement;
  const titleEl = overlay.querySelector('.vr-portal-title') as HTMLElement;
  tourRoot.append(overlay);

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pendingTimers = new Set<number>();
  let activeToken = 0;
  let busy = false;

  function clearPendingTimers() {
    for (const id of pendingTimers) {
      window.clearTimeout(id);
    }
    pendingTimers.clear();
  }

  function waitMs(ms: number, token: number): Promise<boolean> {
    return new Promise((resolve) => {
      const id = window.setTimeout(() => {
        pendingTimers.delete(id);
        resolve(token === activeToken);
      }, ms);
      pendingTimers.add(id);
    });
  }

  function isSmoothEnabled(smoothSetting: boolean): boolean {
    return smoothSetting && !reducedMotionQuery.matches;
  }

  function setCopy(eyebrow: string, title: string) {
    eyebrowEl.textContent = eyebrow;
    titleEl.textContent = title;
  }

  function resetDom() {
    clearPendingTimers();
    busy = false;
    overlay.hidden = true;
    delete overlay.dataset.phase;
    delete tourRoot.dataset.vrTransition;
  }

  async function playSimulatorEnter(opts: VrSimulatorEnterOptions): Promise<void> {
    const token = ++activeToken;
    clearPendingTimers();
    busy = true;
    const smooth = isSmoothEnabled(opts.smooth);
    const inMs = smooth ? 580 : 170;
    const holdMs = smooth ? 520 : 90;
    const outMs = smooth ? 720 : 220;

    setCopy('Modo VR · Inmersión 360°', opts.sceneName);
    tourRoot.dataset.vrTransition = 'entering';
    overlay.dataset.phase = 'enter-in';
    overlay.hidden = false;

    const safePreload = opts.preload.catch(() => undefined);
    const okIn = await waitMs(inMs, token);
    if (!okIn || token !== activeToken) return;

    overlay.dataset.phase = 'enter-hold';
    const [, okHold] = await Promise.all([
      Promise.race([safePreload, waitMs(holdMs + 420, token)]),
      waitMs(holdMs, token),
    ]);
    if (!okHold || token !== activeToken) return;

    opts.onActivateVr();
    await nextAnimationFrame();
    await nextAnimationFrame();
    if (token !== activeToken) return;

    delete tourRoot.dataset.vrTransition;
    overlay.dataset.phase = 'enter-out';

    const finished = await waitMs(outMs, token);
    if (finished && token === activeToken) {
      resetDom();
    }
  }

  function beginWebXrEnter(opts: { smooth: boolean; sceneName: string }) {
    const token = ++activeToken;
    clearPendingTimers();
    busy = true;
    const smooth = isSmoothEnabled(opts.smooth);
    const minVisibleMs = smooth ? 920 : 220;
    const startedAt = performance.now();

    setCopy('Modo VR · Conectando Visor', opts.sceneName);
    tourRoot.dataset.vrTransition = 'entering';
    overlay.dataset.phase = 'enter-in';
    overlay.hidden = false;

    if (smooth) {
      void waitMs(580, token).then((ok) => {
        if (ok && token === activeToken && overlay.dataset.phase === 'enter-in') {
          overlay.dataset.phase = 'enter-hold';
        }
      });
    }

    return (activated: boolean) => {
      if (token !== activeToken) return;
      if (!activated) {
        resetDom();
        return;
      }
      const elapsed = performance.now() - startedAt;
      const remainHold = Math.max(0, minVisibleMs - elapsed);
      void waitMs(remainHold, token).then((stillOk) => {
        if (!stillOk || token !== activeToken) return;
        delete tourRoot.dataset.vrTransition;
        overlay.dataset.phase = 'enter-out';
        void waitMs(smooth ? 700 : 210, token).then((ok) => {
          if (ok && token === activeToken) resetDom();
        });
      });
    };
  }

  async function playSimulatorExit(opts: VrSimulatorExitOptions): Promise<void> {
    const token = ++activeToken;
    clearPendingTimers();
    busy = true;
    const smooth = isSmoothEnabled(opts.smooth);
    const inMs = smooth ? 500 : 160;
    const holdMs = smooth ? 320 : 70;
    const outMs = smooth ? 660 : 200;

    setCopy('Vista Panorámica', opts.sceneName);
    opts.onBeginPullback?.();
    tourRoot.dataset.vrTransition = 'exiting';
    overlay.dataset.phase = 'exit-in';
    overlay.hidden = false;

    const okIn = await waitMs(inMs, token);
    if (!okIn || token !== activeToken) return;

    overlay.dataset.phase = 'exit-hold';
    const okHold = await waitMs(holdMs, token);
    if (!okHold || token !== activeToken) return;

    opts.onDeactivateVr();
    await nextAnimationFrame();
    await nextAnimationFrame();
    if (token !== activeToken) return;

    tourRoot.dataset.vrTransition = 'exiting-settle';
    overlay.dataset.phase = 'exit-out';

    const okOut = await waitMs(outMs, token);
    if (okOut && token === activeToken) {
      resetDom();
    }
  }

  function playWebXrExitSettle(opts: { smooth: boolean; sceneName: string }) {
    const token = ++activeToken;
    clearPendingTimers();
    busy = true;
    const smooth = isSmoothEnabled(opts.smooth);

    setCopy('Vista Panorámica', opts.sceneName);
    tourRoot.dataset.vrTransition = 'exiting-settle';
    overlay.dataset.phase = 'exit-out';
    overlay.hidden = false;

    void waitMs(smooth ? 660 : 200, token).then((ok) => {
      if (ok && token === activeToken) resetDom();
    });
  }

  return {
    isTransitioning: () => busy,
    playSimulatorEnter,
    beginWebXrEnter,
    playSimulatorExit,
    playWebXrExitSettle,
    dispose() {
      activeToken++;
      resetDom();
      overlay.remove();
    },
  };
}
