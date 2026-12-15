export interface VolumeState {
  volume: number;
  muted: boolean;
}

export interface VolumeControlOptions {
  root: HTMLElement;
  toggleButton: HTMLButtonElement;
  popover: HTMLElement;
  slider: HTMLInputElement;
  valueLabel: HTMLElement;
  defaultVolume?: number;
  storageKey?: string;
  onChange?: (state: VolumeState) => void;
  onStop?: () => void;
}

export interface VolumeControl {
  getState(): VolumeState;
  setVisible(visible: boolean): void;
  setInert(inert: boolean): void;
  setStopMode(active: boolean): void;
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  dispose(): void;
}

const DEFAULT_STORAGE_KEY = 'gaia-tour-volume-v1';
const HOVER_CLOSE_DELAY_MS = 650;
const INTERACT_CLOSE_DELAY_MS = 1100;

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 0.75;
  return Math.max(0, Math.min(1, value));
}

function readStoredState(storageKey: string, fallbackVolume: number): VolumeState {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return { volume: fallbackVolume, muted: false };
    const parsed = JSON.parse(raw) as Partial<VolumeState>;
    return {
      volume: typeof parsed.volume === 'number' ? clampVolume(parsed.volume) : fallbackVolume,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { volume: fallbackVolume, muted: false };
  }
}

function writeStoredState(storageKey: string, state: VolumeState) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
}

export function createVolumeControl({
  root,
  toggleButton,
  popover,
  slider,
  valueLabel,
  defaultVolume = 0.75,
  storageKey = DEFAULT_STORAGE_KEY,
  onChange,
  onStop,
}: VolumeControlOptions): VolumeControl {
  const initial = readStoredState(storageKey, clampVolume(defaultVolume));
  let volume = initial.volume;
  let muted = initial.muted;
  let stopMode = false;
  let lastNonZeroVolume = volume > 0.02 ? volume : clampVolume(defaultVolume);
  let closeTimer = 0;
  let pointerInside = false;
  let draggingSlider = false;
  const abortController = new AbortController();
  const { signal } = abortController;

  function clearCloseTimer() {
    if (closeTimer) {
      window.clearTimeout(closeTimer);
      closeTimer = 0;
    }
  }

  function setOpen(nextOpen: boolean) {
    if (nextOpen) {
      root.dataset.open = 'true';
    } else {
      delete root.dataset.open;
    }
  }

  function scheduleClose(delayMs: number) {
    clearCloseTimer();
    if (draggingSlider) return;
    closeTimer = window.setTimeout(() => {
      closeTimer = 0;
      if (!pointerInside && !draggingSlider) {
        setOpen(false);
      }
    }, delayMs);
  }

  function syncDom() {
    const effectiveMuted = muted || volume <= 0;
    const pct = effectiveMuted ? 0 : Math.round(volume * 100);
    const level = effectiveMuted ? 'muted' : pct <= 50 ? 'low' : 'high';

    root.dataset.muted = String(effectiveMuted);
    root.dataset.level = level;
    if (stopMode) {
      root.dataset.stop = 'true';
      toggleButton.dataset.stop = 'true';
    } else {
      delete root.dataset.stop;
      delete toggleButton.dataset.stop;
    }
    toggleButton.dataset.muted = String(effectiveMuted);
    toggleButton.dataset.level = level;
    toggleButton.setAttribute('aria-pressed', stopMode ? 'false' : String(effectiveMuted));

    const label = stopMode
      ? 'Detener audio'
      : effectiveMuted
        ? 'Activar sonido'
        : 'Silenciar sonido';
    toggleButton.setAttribute('aria-label', label);
    toggleButton.title = stopMode
      ? 'Detener audio'
      : effectiveMuted
        ? 'Activar sonido'
        : `Silenciar sonido (${pct}%)`;

    slider.value = String(pct);
    slider.style.setProperty('--volume-pct', `${pct}%`);
    slider.setAttribute('aria-valuetext', effectiveMuted ? 'Silenciado' : `${pct}%`);
    valueLabel.textContent = `${pct}%`;
  }

  function emitChange() {
    writeStoredState(storageKey, { volume, muted });
    syncDom();
    onChange?.({ volume, muted });
  }

  function setVolume(nextVolume: number) {
    const clamped = clampVolume(nextVolume);
    if (clamped > 0.02) {
      lastNonZeroVolume = clamped;
    }
    volume = clamped;
    muted = clamped <= 0;
    emitChange();
  }

  function setMuted(nextMuted: boolean) {
    muted = nextMuted;
    if (!muted && volume <= 0) {
      volume = lastNonZeroVolume;
    }
    emitChange();
  }

  root.addEventListener(
    'pointerenter',
    (event) => {
      if (event.pointerType === 'touch' || stopMode) return;
      pointerInside = true;
      clearCloseTimer();
      setOpen(true);
    },
    { signal },
  );

  root.addEventListener(
    'pointerleave',
    (event) => {
      if (event.pointerType === 'touch') return;
      pointerInside = false;
      scheduleClose(HOVER_CLOSE_DELAY_MS);
    },
    { signal },
  );

  root.addEventListener(
    'focusin',
    (event) => {
      if (stopMode) return;
      const target = event.target;
      if (target instanceof HTMLElement && target.matches(':focus-visible')) {
        clearCloseTimer();
        setOpen(true);
      }
    },
    { signal },
  );

  root.addEventListener(
    'focusout',
    (event) => {
      const next = event.relatedTarget;
      if (next instanceof Node && root.contains(next)) return;
      if (!pointerInside && !draggingSlider) {
        scheduleClose(200);
      }
    },
    { signal },
  );

  toggleButton.addEventListener(
    'click',
    (event) => {
      event.stopPropagation();
      if (stopMode) {
        onStop?.();
        return;
      }
      setMuted(!(muted || volume <= 0));
      if (!pointerInside) {
        scheduleClose(INTERACT_CLOSE_DELAY_MS);
      }
    },
    { signal },
  );

  slider.addEventListener(
    'pointerdown',
    (event) => {
      event.stopPropagation();
      draggingSlider = true;
      clearCloseTimer();
      setOpen(true);
    },
    { signal },
  );

  slider.addEventListener(
    'input',
    (event) => {
      event.stopPropagation();
      clearCloseTimer();
      setOpen(true);
      const raw = Number(slider.value);
      setVolume(Number.isFinite(raw) ? raw / 100 : volume);
      if (!draggingSlider && !pointerInside) {
        scheduleClose(INTERACT_CLOSE_DELAY_MS);
      }
    },
    { signal },
  );

  const endSliderDrag = () => {
    if (!draggingSlider) return;
    draggingSlider = false;
    if (!pointerInside) {
      scheduleClose(INTERACT_CLOSE_DELAY_MS);
    }
  };
  window.addEventListener('pointerup', endSliderDrag, { signal });
  window.addEventListener('pointercancel', endSliderDrag, { signal });

  popover.addEventListener(
    'pointerdown',
    (event) => {
      event.stopPropagation();
      clearCloseTimer();
    },
    { signal },
  );

  window.addEventListener(
    'pointerdown',
    (event) => {
      const target = event.target;
      if (target instanceof Node && root.contains(target)) return;
      pointerInside = false;
      clearCloseTimer();
      setOpen(false);
    },
    { capture: true, signal },
  );

  syncDom();

  return {
    getState: () => ({ volume, muted }),
    setVisible(visible: boolean) {
      root.hidden = !visible;
      if (!visible) {
        pointerInside = false;
        draggingSlider = false;
        clearCloseTimer();
        setOpen(false);
      }
    },
    setInert(inert: boolean) {
      root.inert = inert;
      toggleButton.inert = inert;
      if (inert) {
        pointerInside = false;
        draggingSlider = false;
        clearCloseTimer();
        setOpen(false);
      }
    },
    setStopMode(active: boolean) {
      if (stopMode === active) return;
      stopMode = active;
      if (stopMode) {
        pointerInside = false;
        draggingSlider = false;
        clearCloseTimer();
        setOpen(false);
      }
      syncDom();
    },
    setVolume,
    setMuted,
    dispose() {
      clearCloseTimer();
      abortController.abort();
    },
  };
}
