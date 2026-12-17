import type { SceneId } from '../../tour/manifest';
import type { createPanorama } from '../../viewer/panorama';
import { projectSphericalQuad } from '../../viewer/surface-quad';
import { createPanelMorphController, type PanelMorphController } from '../panel-morph';
import {
  createKiroStage,
  type KiroBehaviorMode,
  type KiroStageController,
  type KiroStageState,
} from './kiro-scene';
import {
  KIRO_PARTS_SPEC,
  ROBOT_DOG_FOCUS_POSITION,
  ROBOT_DOG_FRAME_QUAD,
  ROBOT_DOG_SCENE_ID,
} from './robot-dog-data';
import './robot-dog.css';

export interface RobotDogMorphAnchor {
  floatEl: HTMLElement;
  orbitTrigger: HTMLElement;
  dockElement: HTMLElement;
  isMotionReduced: () => boolean;
  onMoveFloat?: (centerX: number, centerY: number) => void;
  onOpenStart?: (floatTranslate: string) => void;
  onCloseFinish?: () => void;
}

export interface RobotDogOptions {
  tourRoot: HTMLElement;
  panorama: ReturnType<typeof createPanorama>;
  morphAnchor: RobotDogMorphAnchor;
  onBeforeOpen?: () => void;
  onOpenChange?: (open: boolean) => void;
  onPlayVoice?: (audioSrc: string) => void;
  onStopVoice?: () => void;
}

export interface RobotDogController {
  setScene: (sceneId: SceneId) => void;
  setTransitioning: (value: boolean) => void;
  open: () => void;
  close: (immediate?: boolean) => void;
  syncOrigin: () => void;
  isOpen: () => boolean;
  dispose: () => void;
}

const BEHAVIOR_BUTTONS: ReadonlyArray<{ mode: KiroBehaviorMode; label: string }> = [
  { mode: 'greet', label: 'Saludar' },
  { mode: 'walk', label: 'Caminar' },
  { mode: 'sit', label: 'Sentarse' },
  { mode: 'exploded', label: 'Explosivo 3D' },
];

export function createRobotDogController({
  tourRoot,
  panorama,
  morphAnchor,
  onBeforeOpen,
  onOpenChange,
  onPlayVoice,
  onStopVoice,
}: RobotDogOptions): RobotDogController {
  let currentSceneId: SceneId | null = null;
  let transitioning = false;
  let opened = false;
  let stage: KiroStageController | null = null;
  let lastRenderedPart = -2;

  const FRAME_W = 274;
  const FRAME_H = 200;

  // Holographic reticle frame projected directly around the real robotic dog in gaia-17
  const beaconBtn = document.createElement('button');
  beaconBtn.type = 'button';
  beaconBtn.className = 'kiro-beacon';
  beaconBtn.hidden = true;
  beaconBtn.title = 'Arma a Kiro · Experiencia 3D';
  beaconBtn.setAttribute('aria-label', 'Iniciar experiencia interactiva: Arma a Kiro · Perro robótico en 3D');
  beaconBtn.innerHTML = `
    <span class="kiro-holo-grid" aria-hidden="true"></span>
    <span class="kiro-holo-bracket kiro-holo-bracket--tl" aria-hidden="true"></span>
    <span class="kiro-holo-bracket kiro-holo-bracket--tr" aria-hidden="true"></span>
    <span class="kiro-holo-bracket kiro-holo-bracket--bl" aria-hidden="true"></span>
    <span class="kiro-holo-bracket kiro-holo-bracket--br" aria-hidden="true"></span>
    <span class="kiro-holo-scan" aria-hidden="true"></span>
    <span class="kiro-holo-floor" aria-hidden="true"></span>
  `;

  // Transparent 3D canvas backdrop over the panorama
  const overlay = document.createElement('div');
  overlay.className = 'kiro-overlay';
  overlay.hidden = true;
  overlay.innerHTML = `<canvas class="kiro-canvas"></canvas>`;

  // Gaia-anchored popover window with fixed vertical height
  const panelEl = document.createElement('aside');
  panelEl.className = 'kiro-panel';
  panelEl.setAttribute('popover', 'manual');
  panelEl.setAttribute('role', 'dialog');
  panelEl.setAttribute('aria-label', 'Panel de inspección de Kiro');
  panelEl.innerHTML = `
    <div class="kiro-panel-head">
      <div class="kiro-panel-title-wrap">
        <small class="kiro-panel-kicker">GAIA · KIRO 3D</small>
        <span class="kiro-panel-count">0 / 7 módulos</span>
      </div>
      <button type="button" class="kiro-close-btn" data-kiro-action="close" aria-label="Cerrar experiencia" title="Cerrar experiencia">✕</button>
    </div>
    <div class="kiro-progress-dots" aria-hidden="true">
      ${Array.from({ length: 7 }, (_, i) => `<span class="kiro-progress-dot" data-dot-index="${i}"></span>`).join('')}
    </div>
    <section class="kiro-panel-body"></section>
    <div class="kiro-panel-foot">
      <div class="kiro-foot-assembly">
        <button type="button" class="kiro-btn kiro-btn-auto" data-kiro-action="auto">Ensamblado rápido</button>
      </div>
      <div class="kiro-foot-live" hidden>
        <div class="kiro-mode-grid" role="group" aria-label="Comandos en vivo de Kiro">
          ${BEHAVIOR_BUTTONS.map(
            (b) =>
              `<button type="button" class="kiro-btn kiro-mode-btn" data-kiro-mode="${b.mode}" aria-pressed="false">${b.label}</button>`,
          ).join('')}
        </div>
        <button type="button" class="kiro-btn kiro-btn-reset" data-kiro-action="disassemble">↺ Desarmar</button>
      </div>
    </div>
  `;

  const canvas = overlay.querySelector<HTMLCanvasElement>('.kiro-canvas')!;
  const panelCountEl = panelEl.querySelector<HTMLElement>('.kiro-panel-count')!;
  const progressDots = Array.from(panelEl.querySelectorAll<HTMLElement>('.kiro-progress-dot'));
  const panelBody = panelEl.querySelector<HTMLElement>('.kiro-panel-body')!;
  const footAssembly = panelEl.querySelector<HTMLElement>('.kiro-foot-assembly')!;
  const footLive = panelEl.querySelector<HTMLElement>('.kiro-foot-live')!;
  const autoBtn = panelEl.querySelector<HTMLButtonElement>('[data-kiro-action="auto"]')!;
  const modeBtns = Array.from(panelEl.querySelectorAll<HTMLButtonElement>('[data-kiro-mode]'));

  tourRoot.append(beaconBtn, overlay, panelEl);

  const morph: PanelMorphController = createPanelMorphController({
    panel: panelEl,
    floatEl: morphAnchor.floatEl,
    orbitTrigger: morphAnchor.orbitTrigger,
    dockElement: morphAnchor.dockElement,
    isMotionReduced: morphAnchor.isMotionReduced,
    onMoveFloat: morphAnchor.onMoveFloat,
    maxPanelWidth: 392,
    idealPanelHeight: 468,
  });

  function renderBody(index: number) {
    if (index === lastRenderedPart) return;
    lastRenderedPart = index;

    if (index < 0) {
      panelBody.innerHTML = `
        <div class="kiro-intro-card">
          <small class="kiro-spec-code">ENSAMBLAJE INTERACTIVO</small>
          <h3>Perro robótico modular</h3>
          <p>Arma a Kiro tocando directamente cada pieza iluminada sobre la mesa. Los brazos robóticos la acoplarán en vivo y aquí verás su ficha técnica.</p>
          <p class="kiro-intro-tip">Arrastra para girar · Rueda para zoom</p>
        </div>
      `;
      return;
    }

    const spec = KIRO_PARTS_SPEC[index];
    if (!spec) return;
    panelBody.innerHTML = `
      <div class="kiro-spec-card">
        <div class="kiro-spec-top">
          <small class="kiro-spec-code">MÓDULO DE KIRO</small>
          <div class="kiro-spec-arrows">
            <button type="button" class="kiro-arrow-btn" data-kiro-action="backpart" aria-label="Pieza anterior">‹</button>
            <button type="button" class="kiro-arrow-btn" data-kiro-action="forwardpart" aria-label="Siguiente pieza">›</button>
          </div>
        </div>
        <h3>${spec.title}</h3>
        <p>${spec.description}</p>
        <dl class="kiro-spec-grid">
          <div class="kiro-spec-cell"><dt>Componente</dt><dd>${spec.component}</dd></div>
          <div class="kiro-spec-cell"><dt>Material</dt><dd>${spec.material}</dd></div>
          <div class="kiro-spec-cell"><dt>Peso aprox.</dt><dd>${spec.weight}</dd></div>
          <div class="kiro-spec-cell"><dt>Configuración</dt><dd>${spec.configuration}</dd></div>
        </dl>
      </div>
    `;
    panelBody.scrollTop = 0;
  }

  function handleStateChange(state: KiroStageState) {
    const awakeStr = String(state.awake);
    overlay.dataset.awake = awakeStr;
    panelEl.dataset.awake = awakeStr;
    panelCountEl.textContent = state.awake
      ? 'Activo · 7 / 7'
      : `${state.installedCount} / 7 módulos`;

    // Sequential progress bar regardless of assembly order
    progressDots.forEach((dot, idx) => {
      if (idx < state.installedCount) dot.dataset.state = 'done';
      else if (idx === state.installedCount && state.installingIndex >= 0) dot.dataset.state = 'busy';
      else dot.dataset.state = 'idle';
    });

    footAssembly.hidden = state.awake;
    footLive.hidden = !state.awake;

    autoBtn.disabled = state.autoAssembling || state.awake;
    autoBtn.textContent = state.autoAssembling ? 'Ensamblando…' : 'Ensamblado rápido';

    modeBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(state.behavior === btn.dataset.kiroMode));
    });

    renderBody(state.pickedIndex);
  }

  function syncBeaconPosition() {
    const active = currentSceneId === ROBOT_DOG_SCENE_ID && !transitioning && !opened;
    if (!active) {
      beaconBtn.hidden = true;
      return;
    }
    const cam = panorama.getCameraState();
    const quad = projectSphericalQuad(ROBOT_DOG_FRAME_QUAD, FRAME_W, FRAME_H, cam);
    if (!quad.visible) {
      beaconBtn.hidden = true;
      return;
    }
    beaconBtn.hidden = false;
    beaconBtn.style.transform = quad.matrix3d;
  }

  function getPanelInset() {
    const vw = window.innerWidth;
    const rawLeft = Number.parseFloat(panelEl.style.getPropertyValue('--gaia-origin-x'));
    const panelW = panelEl.offsetWidth || Math.min(392, vw - 32);
    const panelH = panelEl.offsetHeight || 468;
    if (Number.isFinite(rawLeft)) {
      const left = Math.max(16, Math.min(rawLeft, vw - panelW - 16));
      if (left + panelW * 0.5 < vw * 0.5) {
        return { left: left + panelW + 20, right: 0, bottom: panelH + 20 };
      }
      return { left: 0, right: vw - left + 20, bottom: panelH + 20 };
    }
    return { left: 0, right: panelW + 44, bottom: panelH + 20 };
  }

  function open() {
    if (opened || currentSceneId !== ROBOT_DOG_SCENE_ID) return;
    onBeforeOpen?.();
    opened = true;
    lastRenderedPart = -2;
    beaconBtn.hidden = true;
    overlay.hidden = false;
    overlay.style.pointerEvents = '';
    tourRoot.dataset.kiroOpen = 'true';
    void panorama.focusAt(ROBOT_DOG_FOCUS_POSITION, 42);

    morph.open({
      trigger: morphAnchor.orbitTrigger,
      prepareDom(floatTranslate) {
        panelEl.inert = false;
        morphAnchor.onOpenStart?.(floatTranslate);
      },
    });

    stage?.dispose();
    stage = createKiroStage({
      canvas,
      container: overlay,
      getPanelInset,
      onStateChange: handleStateChange,
      onNarrationCue: (cue) => onPlayVoice?.(cue.audioSrc),
    });
    onOpenChange?.(true);
  }

  function finishClose() {
    if (panelEl.matches(':popover-open')) panelEl.hidePopover();
    panelEl.inert = false;
    delete panelEl.dataset.awake;
    stage?.dispose();
    stage = null;
    overlay.hidden = true;
    overlay.style.pointerEvents = '';
    delete overlay.dataset.awake;
    delete tourRoot.dataset.kiroOpen;
    morphAnchor.onCloseFinish?.();
    syncBeaconPosition();
  }

  function close(immediate = false) {
    if (!opened) return;
    opened = false;
    onStopVoice?.();
    overlay.style.pointerEvents = 'none';
    onOpenChange?.(false);

    if (immediate || !panelEl.matches(':popover-open')) {
      morph.cancel();
      finishClose();
      return;
    }

    panelEl.inert = true;
    morph.close(finishClose);
  }

  beaconBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    open();
  });

  panelEl.addEventListener('click', (event) => {
    const target = event.target as Element;

    const modeBtn = target.closest<HTMLButtonElement>('[data-kiro-mode]');
    if (modeBtn && stage) {
      event.stopPropagation();
      stage.setBehavior(modeBtn.dataset.kiroMode as KiroBehaviorMode);
      return;
    }

    const btn = target.closest<HTMLButtonElement>('[data-kiro-action]');
    if (!btn) return;
    event.stopPropagation();
    switch (btn.dataset.kiroAction) {
      case 'close':
        close();
        break;
      case 'backpart':
        if (stage) stage.selectPart((Math.max(0, stage.getPickedIndex()) + 6) % 7);
        break;
      case 'forwardpart':
        if (stage) stage.selectPart((stage.getPickedIndex() + 1) % 7);
        break;
      case 'auto':
        stage?.autoAssembleAll();
        break;
      case 'disassemble':
        stage?.disassembleAll();
        break;
    }
  });

  const onKeyDown = (event: KeyboardEvent) => {
    if (!opened || event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    close();
  };
  document.addEventListener('keydown', onKeyDown, true);

  const unsubscribeRender = panorama.onRender(syncBeaconPosition);

  return {
    setScene(sceneId) {
      if (sceneId !== ROBOT_DOG_SCENE_ID && opened) close(true);
      currentSceneId = sceneId;
      syncBeaconPosition();
    },
    setTransitioning(value) {
      transitioning = value;
      if (value && opened) close(true);
      syncBeaconPosition();
    },
    open,
    close,
    syncOrigin: () => morph.syncOrigin(),
    isOpen: () => opened,
    dispose() {
      close(true);
      unsubscribeRender();
      document.removeEventListener('keydown', onKeyDown, true);
      beaconBtn.remove();
      overlay.remove();
      panelEl.remove();
    },
  };
}
