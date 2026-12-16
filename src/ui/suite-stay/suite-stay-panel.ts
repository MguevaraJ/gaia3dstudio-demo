import type { SceneId } from '../../tour/manifest';
import type { createPanorama } from '../../viewer/panorama';
import {
  SUITE_CELEBRATIONS,
  SUITE_STAY_SCENE_ID,
  type SuiteCelebration,
  type SuiteCelebrationId,
} from './suite-stay-data';
import './suite-stay.css';

export interface SuiteStayOptions {
  tourRoot: HTMLElement;
  panorama: ReturnType<typeof createPanorama>;
  onSelectCelebration: (celebration: SuiteCelebration | null) => void;
}

export function createSuiteStayController(options: SuiteStayOptions) {
  const { tourRoot, panorama, onSelectCelebration } = options;

  let currentSceneId: SceneId | null = null;
  let transitioning = false;
  let activeId: SuiteCelebrationId | null = null;
  let loadingId: SuiteCelebrationId | null = null;
  let preloaded = false;

  const dock = document.createElement('section');
  dock.className = 'suite-stay-dock';
  dock.setAttribute('aria-label', 'Ambientación de la Suite del Lago');
  dock.hidden = true;

  const header = document.createElement('div');
  header.className = 'suite-stay-header';

  const kicker = document.createElement('p');
  kicker.className = 'suite-stay-kicker';
  kicker.innerHTML = '<span class="suite-stay-kicker-dot" aria-hidden="true"></span>Ambientación de la suite';

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'suite-stay-reset';
  resetBtn.hidden = true;
  resetBtn.textContent = 'Vista original';
  resetBtn.setAttribute('aria-label', 'Volver a la vista original de la Suite del Lago');
  resetBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    clearSelection(true);
  });

  header.append(kicker, resetBtn);

  const rail = document.createElement('div');
  rail.className = 'suite-stay-rail';
  rail.setAttribute('role', 'group');
  rail.setAttribute('aria-label', 'Celebraciones disponibles');

  const buttons = new Map<SuiteCelebrationId, HTMLButtonElement>();

  for (const item of SUITE_CELEBRATIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'suite-stay-card';
    btn.style.setProperty('--suite-accent', item.accent);
    btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = `
      <span class="suite-stay-thumb-wrap" aria-hidden="true">
        <img class="suite-stay-thumb" src="${item.thumbSrc}" alt="" width="96" height="96" loading="lazy" decoding="async">
      </span>
      <span class="suite-stay-copy">
        <span class="suite-stay-name">${item.name}</span>
        <span class="suite-stay-tag">${item.tagline}</span>
      </span>
    `;
    btn.addEventListener('pointerenter', () => {
      panorama.preloadImageOverride(item.panoramaSrc);
    }, { passive: true });
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      if (activeId === item.id) {
        clearSelection(true);
      } else {
        selectCelebration(item);
      }
    });
    buttons.set(item.id, btn);
    rail.append(btn);
  }

  dock.append(header, rail);
  tourRoot.append(dock);

  function syncButtons() {
    for (const item of SUITE_CELEBRATIONS) {
      const btn = buttons.get(item.id);
      if (!btn) continue;
      const isActive = activeId === item.id;
      const isLoading = loadingId === item.id;
      btn.classList.toggle('is-active', isActive);
      btn.classList.toggle('is-loading', isLoading);
      btn.setAttribute('aria-pressed', String(isActive));
    }
    resetBtn.hidden = activeId === null;
  }

  function selectCelebration(item: SuiteCelebration) {
    activeId = item.id;
    loadingId = item.id;
    syncButtons();
    onSelectCelebration(item);

    panorama.setImageOverride(item.panoramaSrc, {
      fadeMs: 420,
      onReady() {
        if (loadingId === item.id) {
          loadingId = null;
          syncButtons();
        }
      },
      onError() {
        if (activeId === item.id) {
          activeId = null;
          loadingId = null;
          syncButtons();
          onSelectCelebration(null);
        }
      },
    });
  }

  function clearSelection(animateFade: boolean) {
    const hadSelection = activeId !== null;
    activeId = null;
    loadingId = null;
    syncButtons();
    if (hadSelection) {
      panorama.clearImageOverride(animateFade ? 360 : 0);
      onSelectCelebration(null);
    }
  }

  function syncVisibility() {
    const visible = currentSceneId === SUITE_STAY_SCENE_ID && !transitioning;
    dock.hidden = !visible;
    if (visible && !preloaded) {
      preloaded = true;
      for (const item of SUITE_CELEBRATIONS) {
        panorama.preloadImageOverride(item.panoramaSrc);
      }
    }
  }

  function setScene(sceneId: SceneId) {
    const leavingSuite = currentSceneId === SUITE_STAY_SCENE_ID && sceneId !== SUITE_STAY_SCENE_ID;
    currentSceneId = sceneId;
    transitioning = false;
    if (leavingSuite) {
      clearSelection(false);
    }
    syncVisibility();
  }

  function setTransitioning(isTransitioning: boolean) {
    transitioning = isTransitioning;
    if (isTransitioning && currentSceneId === SUITE_STAY_SCENE_ID) {
      clearSelection(false);
    }
    syncVisibility();
  }

  function getActiveCelebration(): SuiteCelebration | null {
    if (!activeId) return null;
    return SUITE_CELEBRATIONS.find((item) => item.id === activeId) ?? null;
  }

  function dispose() {
    clearSelection(false);
    dock.remove();
  }

  return {
    setScene,
    setTransitioning,
    clearSelection: () => clearSelection(true),
    getActiveCelebration,
    dispose,
  };
}
