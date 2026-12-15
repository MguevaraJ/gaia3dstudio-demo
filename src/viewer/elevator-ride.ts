import type { SceneId } from '../tour/manifest';
import type { createPanorama } from './panorama';
import { projectSphericalQuad, type SphericalQuad } from './surface-quad';
import './elevator-ride.css';

export type ElevatorPhase = 'idle' | 'loading' | 'descending' | 'aquarium' | 'ascending';

export interface ElevatorRideConfig {
  sceneId: SceneId;
  hotspotPosition: { yaw: string; pitch: string };
  exteriorPanelQuad: SphericalQuad;
  interiorPanelQuad: SphericalQuad;
  focusZoom: number;
  videoSrc: string;
  descentEndSec: number;
  aquariumLoopStartSec: number;
  aquariumLoopEndSec: number;
  ascentStartSec: number;
  totalDurationSec: number;
  maxDepthMeters: number;
}

export interface ElevatorRideOptions {
  viewerContainer: HTMLElement;
  tourRoot: HTMLElement;
  panorama: ReturnType<typeof createPanorama>;
  config: ElevatorRideConfig;
  onBeforeEnter?: () => void;
  onPhaseChange?: (phase: ElevatorPhase) => void;
}

const EXTERIOR_PANEL_W = 100;
const EXTERIOR_PANEL_H = 164;
const INTERIOR_PANEL_W = 120;
const INTERIOR_PANEL_H = 346;

export const GAIA_AQUARIUM_ELEVATOR: ElevatorRideConfig = {
  sceneId: 'gaia-10',
  hotspotPosition: { yaw: '91deg', pitch: '-3deg' },
  exteriorPanelQuad: {
    yawMinDeg: 101.55,
    yawMaxDeg: 104.6,
    pitchMinDeg: -4.65,
    pitchMaxDeg: 0.35,
  },
  interiorPanelQuad: {
    yawMinDeg: 20.02,
    yawMaxDeg: 25.0,
    pitchMinDeg: -21.85,
    pitchMaxDeg: -7.95,
  },
  focusZoom: 54,
  videoSrc: 'elevator.mp4',
  descentEndSec: 4.8,
  aquariumLoopStartSec: 5.0,
  aquariumLoopEndSec: 15.0,
  ascentStartSec: 15.5,
  totalDurationSec: 20.0,
  maxDepthMeters: 12,
};

export function createElevatorRideController(options: ElevatorRideOptions) {
  const { viewerContainer, tourRoot, panorama, config, onBeforeEnter, onPhaseChange } = options;

  let currentSceneId: SceneId | null = null;
  let phase: ElevatorPhase = 'idle';
  let transitioning = false;
  let rideToken = 0;

  // Panel exterior integrado sobre la placa de bronce y el botón físico del pilar derecho
  const exteriorPanel = document.createElement('button');
  exteriorPanel.type = 'button';
  exteriorPanel.className = 'elevator-ext-panel';
  exteriorPanel.hidden = true;
  exteriorPanel.setAttribute('aria-label', 'Llamar ascensor y bajar al Acuario Submarino (-1)');
  exteriorPanel.innerHTML = `
    <span class="elevator-ext-plaque" aria-hidden="true">
      <span class="elevator-ext-plaque-label">ACUARIO</span>
      <span class="elevator-ext-plaque-level">▼ -1</span>
    </span>
    <span class="elevator-ext-btn" aria-hidden="true">
      <span class="elevator-ext-btn-ring"></span>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 6v12"/>
        <path d="m17 13-5 5-5-5"/>
      </svg>
    </span>
  `;

  // Panel interior integrado sobre la botonera física de la cabina (pantalla LED + botones 0, -1 y puerta)
  const interiorPanel = document.createElement('div');
  interiorPanel.className = 'elevator-int-panel';
  interiorPanel.hidden = true;
  interiorPanel.setAttribute('role', 'region');
  interiorPanel.setAttribute('aria-label', 'Panel de control del ascensor');
  interiorPanel.innerHTML = `
    <div class="elevator-int-screen" aria-live="polite">
      <div class="elevator-int-floor-row">
        <span class="elevator-int-dir" aria-hidden="true"></span>
        <span class="elevator-int-floor">0</span>
      </div>
      <span class="elevator-int-depth">0 m</span>
    </div>
    <button
      type="button"
      class="elevator-int-btn elevator-int-btn--up"
      data-action="ascend"
      aria-label="Subir al Muelle (Nivel 0)"
      title="Subir al Muelle (0)"
    >
      <span class="elevator-int-btn-ring" aria-hidden="true"></span>
      <span class="elevator-int-btn-glyph" aria-hidden="true">0</span>
    </button>
    <button
      type="button"
      class="elevator-int-btn elevator-int-btn--down"
      data-action="aquarium"
      aria-label="Nivel -1: Acuario Submarino"
      title="Acuario Submarino (-1)"
    >
      <span class="elevator-int-btn-ring" aria-hidden="true"></span>
      <span class="elevator-int-btn-glyph" aria-hidden="true">-1</span>
    </button>
    <button
      type="button"
      class="elevator-int-door"
      data-action="exit"
      aria-label="Abrir puertas y salir al Muelle"
      title="Salir al Muelle"
    >
      <svg viewBox="0 0 36 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 4 7 8l5 4"/>
        <path d="M18 3v10"/>
        <path d="m24 4 5 4-5 4"/>
      </svg>
    </button>
  `;

  const screenDir = interiorPanel.querySelector<HTMLElement>('.elevator-int-dir')!;
  const screenFloor = interiorPanel.querySelector<HTMLElement>('.elevator-int-floor')!;
  const screenDepth = interiorPanel.querySelector<HTMLElement>('.elevator-int-depth')!;
  const ascendBtn = interiorPanel.querySelector<HTMLButtonElement>('[data-action="ascend"]')!;
  const aquariumBtn = interiorPanel.querySelector<HTMLButtonElement>('[data-action="aquarium"]')!;
  const exitBtn = interiorPanel.querySelector<HTMLButtonElement>('[data-action="exit"]')!;

  viewerContainer.append(exteriorPanel, interiorPanel);

  function setPhase(next: ElevatorPhase) {
    if (phase === next) return;
    phase = next;
    interiorPanel.dataset.phase = next;
    exteriorPanel.dataset.phase = next;

    if (next === 'idle') {
      delete tourRoot.dataset.elevatorActive;
      ascendBtn.disabled = true;
      aquariumBtn.disabled = true;
      exitBtn.disabled = true;
    } else {
      tourRoot.dataset.elevatorActive = 'true';
      ascendBtn.disabled = next !== 'aquarium';
      aquariumBtn.disabled = true;
      exitBtn.disabled = next === 'ascending';
    }

    if (next === 'loading') {
      screenDir.textContent = '▼';
      screenFloor.textContent = '0';
      screenDepth.textContent = '0 m';
    } else if (next === 'descending') {
      screenDir.textContent = '▼';
      screenFloor.textContent = '0';
    } else if (next === 'aquarium') {
      screenDir.textContent = '';
      screenFloor.textContent = '-1';
      screenDepth.textContent = `-${config.maxDepthMeters} m`;
    } else if (next === 'ascending') {
      screenDir.textContent = '▲';
      screenFloor.textContent = '-1';
    }

    updatePanelProjections();
    onPhaseChange?.(next);
  }

  function updateDepthDisplay(currentTime: number) {
    if (phase === 'descending') {
      const progress = Math.max(0, Math.min(1, currentTime / Math.max(0.5, config.descentEndSec)));
      const meters = Math.round(progress * config.maxDepthMeters);
      screenDepth.textContent = meters > 0 ? `-${meters} m` : '0 m';
      screenFloor.textContent = progress >= 0.65 ? '-1' : '0';
    } else if (phase === 'ascending') {
      const span = Math.max(0.5, config.totalDurationSec - config.ascentStartSec);
      const progress = Math.max(0, Math.min(1, (currentTime - config.ascentStartSec) / span));
      const meters = Math.round((1 - progress) * config.maxDepthMeters);
      screenDepth.textContent = meters > 0 ? `-${meters} m` : '0 m';
      screenFloor.textContent = progress >= 0.65 ? '0' : '-1';
    }
  }

  function isExteriorEligible(): boolean {
    if (currentSceneId !== config.sceneId) return false;
    if (phase !== 'idle' || transitioning) return false;
    if (tourRoot.dataset.hideKiosk === 'true') return false;
    if (tourRoot.dataset.editMode === 'true') return false;
    if (viewerContainer.dataset.vrActive === 'true') return false;
    if (viewerContainer.dataset.sceneTransitioning === 'true') return false;
    return true;
  }

  function isInteriorEligible(): boolean {
    if (currentSceneId !== config.sceneId) return false;
    if (phase === 'idle' || phase === 'loading' || transitioning) return false;
    if (viewerContainer.dataset.vrActive === 'true') return false;
    return true;
  }

  function updatePanelProjections() {
    const cam = panorama.getCameraState();

    if (isExteriorEligible()) {
      const proj = projectSphericalQuad(config.exteriorPanelQuad, EXTERIOR_PANEL_W, EXTERIOR_PANEL_H, cam);
      if (proj.visible) {
        exteriorPanel.hidden = false;
        exteriorPanel.style.transform = proj.matrix3d;
      } else {
        exteriorPanel.hidden = true;
      }
    } else {
      exteriorPanel.hidden = true;
    }

    if (isInteriorEligible()) {
      const proj = projectSphericalQuad(config.interiorPanelQuad, INTERIOR_PANEL_W, INTERIOR_PANEL_H, cam);
      if (proj.visible) {
        interiorPanel.hidden = false;
        interiorPanel.style.transform = proj.matrix3d;
      } else {
        interiorPanel.hidden = true;
      }
    } else {
      interiorPanel.hidden = true;
    }
  }

  async function finishRide(fadeOutMs = 480) {
    const token = ++rideToken;
    await panorama.stopVideoOverride(fadeOutMs);
    if (token !== rideToken) return;
    setPhase('idle');
    await panorama.stepBack();
    panorama.requestRender();
  }

  async function enterElevator() {
    if (phase !== 'idle' || currentSceneId !== config.sceneId || transitioning) return;
    const token = ++rideToken;
    onBeforeEnter?.();
    setPhase('loading');

    const focusPromise = panorama.focusAt(config.hotspotPosition, config.focusZoom).catch(() => {});

    panorama.startVideoOverride(config.videoSrc, {
      fadeInMs: 440,
      loopRange: {
        start: config.aquariumLoopStartSec,
        end: config.aquariumLoopEndSec,
        crossfadeSec: 1.6,
      },
      onReady() {
        if (token !== rideToken) return;
        setPhase('descending');
        void focusPromise.then(() => {
          if (token !== rideToken || phase === 'idle') return;
          panorama.setView(0, 0);
          panorama.requestRender();
        });
      },
      onTimeUpdate(currentTime) {
        if (token !== rideToken) return;
        if (phase === 'descending' && currentTime >= config.descentEndSec) {
          setPhase('aquarium');
        }
        updateDepthDisplay(currentTime);
        if (phase === 'ascending' && currentTime >= config.totalDurationSec - 0.16) {
          void finishRide(480);
        }
      },
      onEnded() {
        if (token !== rideToken) return;
        void finishRide(480);
      },
      onError() {
        if (token !== rideToken) return;
        setPhase('idle');
        void panorama.stepBack();
      },
    });
  }

  function triggerAscent() {
    if (phase !== 'aquarium') return;
    setPhase('ascending');
    panorama.setVideoOverrideLoop(null);
    panorama.seekVideoOverride(config.ascentStartSec);
  }

  function exitImmediate() {
    if (phase === 'idle') return;
    if (phase === 'aquarium') {
      triggerAscent();
      return;
    }
    void finishRide(260);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || phase === 'idle') return;
    event.preventDefault();
    exitImmediate();
  }

  exteriorPanel.addEventListener('click', () => {
    void enterElevator();
  });
  ascendBtn.addEventListener('click', triggerAscent);
  exitBtn.addEventListener('click', () => {
    void finishRide(320);
  });
  window.addEventListener('keydown', onKeyDown);

  const offRender = panorama.onRender(updatePanelProjections);

  return {
    setScene(sceneId: SceneId) {
      if (currentSceneId !== sceneId && phase !== 'idle') {
        rideToken++;
        void panorama.stopVideoOverride(0);
        setPhase('idle');
      }
      currentSceneId = sceneId;
      updatePanelProjections();
    },
    setTransitioning(active: boolean) {
      transitioning = active;
      if (active && phase !== 'idle') {
        rideToken++;
        void panorama.stopVideoOverride(0);
        setPhase('idle');
      }
      updatePanelProjections();
    },
    isActive: () => phase !== 'idle',
    enterElevator,
    exitImmediate,
    dispose() {
      rideToken++;
      offRender();
      window.removeEventListener('keydown', onKeyDown);
      void panorama.stopVideoOverride(0);
      delete tourRoot.dataset.elevatorActive;
      exteriorPanel.remove();
      interiorPanel.remove();
    },
  };
}
