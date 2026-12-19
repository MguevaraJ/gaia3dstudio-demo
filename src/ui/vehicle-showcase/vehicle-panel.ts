import type { SceneId } from '../../tour/manifest';
import type { createPanorama } from '../../viewer/panorama';
import { createPanelMorphController, type PanelMorphController } from '../panel-morph';
import type { RobotDogMorphAnchor } from '../robot-dog/robot-dog-panel';
import {
  VEHICLE_FOCUS_POSITION,
  VEHICLE_NARRATION,
  VEHICLE_PART_BY_ID,
  VEHICLE_PARTS_SPEC,
  VEHICLE_SCENE_ID,
  type VehiclePartId,
} from './vehicle-data';
import {
  createVehicleStage,
  type VehicleStageController,
  type VehicleStageState,
} from './vehicle-scene';
import './vehicle-showcase.css';

export interface VehicleShowcaseOptions {
  tourRoot: HTMLElement;
  viewerContainer: HTMLElement;
  panorama: ReturnType<typeof createPanorama>;
  morphAnchor: RobotDogMorphAnchor;
  onBeforeOpen?: () => void;
  onOpenChange?: (open: boolean) => void;
  onPlayVoice?: (audioSrc: string) => void;
  onStopVoice?: () => void;
}

export interface VehicleShowcaseController {
  setScene: (sceneId: SceneId) => void;
  setTransitioning: (value: boolean) => void;
  open: () => void;
  close: (immediate?: boolean) => void;
  syncOrigin: () => void;
  isOpen: () => boolean;
  dispose: () => void;
}

export function createVehicleShowcaseController({
  tourRoot,
  viewerContainer,
  panorama,
  morphAnchor,
  onBeforeOpen,
  onOpenChange,
  onPlayVoice,
  onStopVoice,
}: VehicleShowcaseOptions): VehicleShowcaseController {
  let currentSceneId: SceneId | null = null;
  let transitioning = false;
  let opened = false;
  let autoOpenPending = false;
  let autoOpenRaf = 0;
  let lastRenderedPartKey = '__init__';
  let latestState: VehicleStageState = {
    loading: false,
    ready: false,
    error: null,
    interactive: false,
    explodeAmount: 0,
    animatingExplode: false,
    selectedPart: null,
    selectedLabel: null,
    autoSpin: false,
    showGuides: true,
  };

  // Subtle vitrine status pill (loading / click prompt while in gaia-16 before opening)
  const vitrineChip = document.createElement('button');
  vitrineChip.type = 'button';
  vitrineChip.className = 'veh-vitrine-chip';
  vitrineChip.hidden = true;
  vitrineChip.innerHTML = `<span class="veh-chip-dot" aria-hidden="true"></span><span class="veh-chip-label">Explorar Gaia GT en 3D</span>`;

  // Gaia-anchored popover window (identical pattern to Kiro)
  const panelEl = document.createElement('aside');
  panelEl.className = 'veh-panel';
  panelEl.setAttribute('popover', 'manual');
  panelEl.setAttribute('role', 'dialog');
  panelEl.setAttribute('aria-label', 'Inspector 3D del Gaia GT');
  panelEl.innerHTML = `
    <div class="veh-panel-head">
      <div class="veh-panel-title-wrap">
        <small class="veh-panel-kicker">GAIA · GAIA GT 3D</small>
        <span class="veh-panel-state">Ensamblado</span>
      </div>
      <button type="button" class="veh-close-btn" data-veh-action="close" aria-label="Cerrar experiencia" title="Cerrar experiencia">✕</button>
    </div>
    <section class="veh-panel-body"></section>
    <div class="veh-panel-foot">
      <button type="button" class="veh-btn veh-btn-primary" data-veh-action="explode">Explosión 3D</button>
      <input class="veh-slider" type="range" min="0" max="100" value="0" step="1" aria-label="Separación de piezas" />
      <div class="veh-tools-row">
        <button type="button" class="veh-btn veh-tool-btn" data-veh-action="spin" aria-pressed="false">Giro 360°</button>
        <button type="button" class="veh-btn veh-tool-btn" data-veh-action="reset">Restablecer</button>
      </div>
    </div>
  `;

  const chipLabel = vitrineChip.querySelector<HTMLElement>('.veh-chip-label')!;
  const panelStateEl = panelEl.querySelector<HTMLElement>('.veh-panel-state')!;
  const panelBody = panelEl.querySelector<HTMLElement>('.veh-panel-body')!;
  const explodeBtn = panelEl.querySelector<HTMLButtonElement>('[data-veh-action="explode"]')!;
  const explodeSlider = panelEl.querySelector<HTMLInputElement>('.veh-slider')!;
  const spinBtn = panelEl.querySelector<HTMLButtonElement>('[data-veh-action="spin"]')!;

  tourRoot.append(vitrineChip, panelEl);

  const morph: PanelMorphController = createPanelMorphController({
    panel: panelEl,
    floatEl: morphAnchor.floatEl,
    orbitTrigger: morphAnchor.orbitTrigger,
    dockElement: morphAnchor.dockElement,
    isMotionReduced: morphAnchor.isMotionReduced,
    onMoveFloat: morphAnchor.onMoveFloat,
    maxPanelWidth: 392,
    idealPanelHeight: 540,
  });

  const stage: VehicleStageController = createVehicleStage({
    viewerContainer,
    panorama,
    onActivate: () => open(),
    onStateChange: handleStateChange,
    onNarrationCue: (cue) => onPlayVoice?.(cue.audioSrc),
  });

  function syncVitrineChip() {
    const show = currentSceneId === VEHICLE_SCENE_ID && !transitioning && !opened;
    vitrineChip.hidden = !show;
    if (!show) return;
    if (latestState.loading) {
      vitrineChip.dataset.loading = 'true';
      chipLabel.textContent = 'Cargando Gaia GT 3D…';
    } else if (latestState.error) {
      delete vitrineChip.dataset.loading;
      chipLabel.textContent = 'Reintentar Gaia GT 3D';
    } else {
      delete vitrineChip.dataset.loading;
      chipLabel.textContent = 'Inspeccionar Gaia GT · 3D';
    }
  }

  function renderBody(partId: VehiclePartId | null) {
    const key = partId ?? 'intro';
    if (key === lastRenderedPartKey) return;
    lastRenderedPartKey = key;

    if (!partId) {
      panelBody.innerHTML = `
        <div class="veh-intro-card">
          <small class="veh-spec-code">VITRINA INTERACTIVA 3D</small>
          <h3>Gaia GT · Arquitectura eléctrica</h3>
          <p>Rota el vehículo directamente en la vitrina, activa la explosión 3D para separar sus nueve conjuntos y toca cualquier pieza para escuchar su descripción.</p>
          <p class="veh-intro-tip">Arrastra para girar · Rueda o pellizco para zoom · Toca una pieza</p>
        </div>
      `;
      return;
    }

    const spec = VEHICLE_PART_BY_ID[partId];
    panelBody.innerHTML = `
      <div class="veh-spec-card">
        <div class="veh-spec-top">
          <small class="veh-spec-code">CONJUNTO ${spec.code} / 09</small>
          <div class="veh-spec-arrows">
            <button type="button" class="veh-arrow-btn" data-veh-action="speak" aria-label="Escuchar descripción" title="Escuchar descripción">🔊</button>
            <button type="button" class="veh-arrow-btn" data-veh-action="prevpart" aria-label="Pieza anterior">‹</button>
            <button type="button" class="veh-arrow-btn" data-veh-action="nextpart" aria-label="Siguiente pieza">›</button>
          </div>
        </div>
        <h3>${spec.title}</h3>
        <p>${spec.description}</p>
        <dl class="veh-spec-grid">
          <div class="veh-spec-cell"><dt>Sistema</dt><dd>${spec.system}</dd></div>
          <div class="veh-spec-cell"><dt>Material</dt><dd>${spec.material}</dd></div>
          <div class="veh-spec-cell"><dt>Función</dt><dd>${spec.functionLabel}</dd></div>
          <div class="veh-spec-cell"><dt>Detalle</dt><dd>${spec.detail}</dd></div>
        </dl>
      </div>
    `;
    panelBody.scrollTop = 0;
  }

  function handleStateChange(state: VehicleStageState) {
    latestState = state;
    syncVitrineChip();

    const pct = Math.round(state.explodeAmount * 100);
    const isExploded = pct >= 15;
    panelEl.dataset.exploded = String(isExploded);

    if (state.selectedPart) {
      panelStateEl.textContent = VEHICLE_PART_BY_ID[state.selectedPart].title;
    } else if (pct <= 1) {
      panelStateEl.textContent = 'Ensamblado en vitrina';
    } else if (pct >= 99) {
      panelStateEl.textContent = 'Vista explotada';
    } else {
      panelStateEl.textContent = 'Vista explotada';
    }

    explodeSlider.value = String(pct);
    explodeSlider.style.setProperty('--pc', `${pct}%`);
    explodeBtn.textContent = state.animatingExplode
      ? 'Pausar'
      : state.explodeAmount >= 0.5
        ? 'Ensamblar'
        : 'Explosión 3D';

    spinBtn.setAttribute('aria-pressed', String(state.autoSpin));

    renderBody(state.selectedPart);
  }

  function stepPart(delta: number) {
    const currentIdx = latestState.selectedPart
      ? VEHICLE_PART_BY_ID[latestState.selectedPart].index
      : delta > 0
        ? -1
        : 0;
    const total = VEHICLE_PARTS_SPEC.length;
    const nextIdx = (currentIdx + delta + total) % total;
    stage.selectPart(VEHICLE_PARTS_SPEC[nextIdx].id, true);
  }

  function resolveFocusPosition() {
    const isPortraitMobile = window.matchMedia('(max-width: 860px) and (orientation: portrait)').matches;
    if (isPortraitMobile) return VEHICLE_FOCUS_POSITION;
    const vw = window.innerWidth;
    const floatRect = morphAnchor.floatEl.getBoundingClientRect();
    const floatCenterX = floatRect.width > 0 ? floatRect.left + floatRect.width * 0.5 : vw * 0.85;
    // Shift camera yaw toward the panel side so the vitrine + car sit centered in the unobstructed area
    const panelOnRight = floatCenterX >= vw * 0.5;
    return {
      yaw: panelOnRight ? '14deg' : '-14deg',
      pitch: VEHICLE_FOCUS_POSITION.pitch,
    };
  }

  function scheduleAutoOpen() {
    if (!autoOpenPending || transitioning || opened || currentSceneId !== VEHICLE_SCENE_ID) return;
    autoOpenPending = false;
    cancelAnimationFrame(autoOpenRaf);
    autoOpenRaf = requestAnimationFrame(() => {
      autoOpenRaf = 0;
      if (!transitioning && !opened && currentSceneId === VEHICLE_SCENE_ID) {
        open();
      }
    });
  }

  function open() {
    if (opened || currentSceneId !== VEHICLE_SCENE_ID) return;
    onBeforeOpen?.();
    opened = true;
    autoOpenPending = false;
    lastRenderedPartKey = '__init__';
    tourRoot.dataset.vehicleOpen = 'true';
    syncVitrineChip();
    void panorama.focusAt(resolveFocusPosition(), 58);

    morph.open({
      trigger: morphAnchor.orbitTrigger,
      prepareDom(floatTranslate) {
        panelEl.inert = false;
        morphAnchor.onOpenStart?.(floatTranslate);
      },
    });

    stage.setInteractive(true);
    onPlayVoice?.(VEHICLE_NARRATION.welcome.audioSrc);
    onOpenChange?.(true);
  }

  function finishClose() {
    if (panelEl.matches(':popover-open')) panelEl.hidePopover();
    panelEl.inert = false;
    delete panelEl.dataset.exploded;
    delete tourRoot.dataset.vehicleOpen;
    stage.setInteractive(false);
    morphAnchor.onCloseFinish?.();
    syncVitrineChip();
  }

  function close(immediate = false) {
    if (!opened) return;
    opened = false;
    onStopVoice?.();
    onOpenChange?.(false);

    if (immediate || !panelEl.matches(':popover-open')) {
      morph.cancel();
      finishClose();
      return;
    }

    panelEl.inert = true;
    morph.close(finishClose);
  }

  vitrineChip.addEventListener('click', (event) => {
    event.stopPropagation();
    open();
  });

  explodeSlider.addEventListener('input', () => {
    stage.setExplodeAmount(Number(explodeSlider.value) / 100);
  });

  panelEl.addEventListener('click', (event) => {
    const target = event.target as Element;

    const actionBtn = target.closest<HTMLButtonElement>('[data-veh-action]');
    if (!actionBtn) return;
    event.stopPropagation();

    switch (actionBtn.dataset.vehAction) {
      case 'close':
        close();
        break;
      case 'explode':
        stage.toggleExplode();
        break;
      case 'spin':
        stage.toggleAutoSpin();
        break;
      case 'reset':
        stage.resetView();
        break;
      case 'prevpart':
        stepPart(-1);
        break;
      case 'nextpart':
        stepPart(1);
        break;
      case 'speak':
        if (latestState.selectedPart) {
          onPlayVoice?.(VEHICLE_PART_BY_ID[latestState.selectedPart].audioSrc);
        }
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

  return {
    setScene(sceneId) {
      const enteringVehicle = sceneId === VEHICLE_SCENE_ID && currentSceneId !== VEHICLE_SCENE_ID;
      if (sceneId !== VEHICLE_SCENE_ID && opened) close(true);
      currentSceneId = sceneId;
      stage.setActiveScene(sceneId === VEHICLE_SCENE_ID);
      syncVitrineChip();
      if (enteringVehicle) {
        autoOpenPending = true;
        scheduleAutoOpen();
      } else if (sceneId !== VEHICLE_SCENE_ID) {
        autoOpenPending = false;
        cancelAnimationFrame(autoOpenRaf);
      }
    },
    setTransitioning(value) {
      transitioning = value;
      if (value && opened) close(true);
      stage.setTransitioning(value);
      syncVitrineChip();
      if (!value) {
        scheduleAutoOpen();
      }
    },
    open,
    close,
    syncOrigin: () => morph.syncOrigin(),
    isOpen: () => opened,
    dispose() {
      cancelAnimationFrame(autoOpenRaf);
      close(true);
      document.removeEventListener('keydown', onKeyDown, true);
      stage.dispose();
      vitrineChip.remove();
      panelEl.remove();
    },
  };
}
