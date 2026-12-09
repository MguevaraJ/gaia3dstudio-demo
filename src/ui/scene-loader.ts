export interface SceneTransitionLoader {
  schedule(label?: string, delayMs?: number): number;
  complete(token: number): void;
  cancelAll(): void;
}

const DEFAULT_DELAY_MS = 260;
const MIN_VISIBLE_MS = 180;
const EXIT_DURATION_MS = 180;

export function createSceneLoader(tourRoot: HTMLElement): SceneTransitionLoader {
  const root = document.createElement('div');
  root.className = 'scene-loader';
  root.setAttribute('aria-hidden', 'true');
  root.hidden = true;
  root.innerHTML = `
    <span class="scene-loader-stage">
      <span class="scene-loader-ring scene-loader-ring--outer"></span>
      <span class="scene-loader-ring scene-loader-ring--inner"></span>
      <svg class="scene-loader-emblem scene-loader-emblem--uni" viewBox="0 0 64 64" focusable="false">
        <defs>
          <linearGradient id="scene-loader-uni-blue" x1="14%" y1="4%" x2="84%" y2="96%">
            <stop offset="0" stop-color="#8ec5ff"/>
            <stop offset=".42" stop-color="#2558f0"/>
            <stop offset="1" stop-color="#0f2585"/>
          </linearGradient>
          <linearGradient id="scene-loader-uni-red" x1="18%" y1="4%" x2="86%" y2="96%">
            <stop offset="0" stop-color="#ffb199"/>
            <stop offset=".44" stop-color="#f64136"/>
            <stop offset="1" stop-color="#c41923"/>
          </linearGradient>
        </defs>
        <path d="M7 14C7 8.8 10.5 6 16 6C21.5 6 25 8.8 25 14V34.5C25 43.2 30.8 46.8 39.2 45.8C43.8 45.2 47.8 43.5 51 41.2Q52.8 42.2 52.2 44C47.6 52.8 39.4 58 29 58C15.6 58 7 49.4 7 35.5Z" fill="url(#scene-loader-uni-blue)"/>
        <rect x="39" y="6" width="18" height="31" rx="7.5" fill="url(#scene-loader-uni-red)"/>
      </svg>
      <svg class="scene-loader-emblem scene-loader-emblem--gaia" viewBox="0 0 20 19" focusable="false">
        <path d="M10 18C8 16 0 11 0 6C0 1 6 -1 10 4C14 -1 20 1 20 6C20 11 12 16 10 18Z" fill="currentColor"/>
      </svg>
    </span>
    <span class="scene-loader-copy">
      <span class="scene-loader-text">Cargando…</span>
      <span class="scene-loader-bar"><span></span></span>
    </span>
  `;
  tourRoot.append(root);

  let currentToken = 0;
  let isVisible = false;
  let shownAt = 0;
  let showTimer: number | undefined;
  let hideTimer: number | undefined;
  let unmountTimer: number | undefined;

  function clearTimers() {
    if (showTimer !== undefined) {
      window.clearTimeout(showTimer);
      showTimer = undefined;
    }
    if (hideTimer !== undefined) {
      window.clearTimeout(hideTimer);
      hideTimer = undefined;
    }
  }

  function show() {
    if (unmountTimer !== undefined) {
      window.clearTimeout(unmountTimer);
      unmountTimer = undefined;
    }
    isVisible = true;
    shownAt = performance.now();
    root.hidden = false;
    window.requestAnimationFrame(() => {
      if (isVisible) {
        root.dataset.visible = 'true';
      }
    });
  }

  function hideNow() {
    isVisible = false;
    delete root.dataset.visible;
    if (unmountTimer !== undefined) {
      window.clearTimeout(unmountTimer);
    }
    unmountTimer = window.setTimeout(() => {
      unmountTimer = undefined;
      if (!isVisible) {
        root.hidden = true;
      }
    }, EXIT_DURATION_MS);
  }

  return {
    schedule(_label?: string, delayMs = DEFAULT_DELAY_MS): number {
      const token = ++currentToken;
      clearTimers();
      if (isVisible) {
        return token;
      }
      showTimer = window.setTimeout(() => {
        showTimer = undefined;
        if (token !== currentToken) return;
        show();
      }, delayMs);
      return token;
    },

    complete(token: number): void {
      if (token !== currentToken) return;
      if (showTimer !== undefined) {
        window.clearTimeout(showTimer);
        showTimer = undefined;
      }
      if (!isVisible) return;
      const elapsed = performance.now() - shownAt;
      const remaining = Math.max(0, MIN_VISIBLE_MS - elapsed);
      if (hideTimer !== undefined) {
        window.clearTimeout(hideTimer);
      }
      if (remaining === 0) {
        hideNow();
      } else {
        hideTimer = window.setTimeout(() => {
          hideTimer = undefined;
          if (token === currentToken) {
            hideNow();
          }
        }, remaining);
      }
    },

    cancelAll(): void {
      currentToken++;
      clearTimers();
      if (unmountTimer !== undefined) {
        window.clearTimeout(unmountTimer);
        unmountTimer = undefined;
      }
      isVisible = false;
      delete root.dataset.visible;
      root.hidden = true;
    },
  };
}
