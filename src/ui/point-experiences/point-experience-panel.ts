import type { ScenePoint } from '../../tour/manifest';
import type { PointExperience } from '../../tour/point-experiences';
import { createPanelMorphController, type PanelMorphController } from '../panel-morph';
import { getExperienceIconSvg } from './coffee-illustrations';
import {
  renderMacroHotspotsExperience,
  renderStepActionExperience,
  type ExperienceInstance,
  type ExperienceRendererCallbacks,
} from './renderers-basic';
import { renderHarvestGameExperience, renderProcessFlowExperience } from './renderers-sim';
import './point-experience.css';

export interface PointExperienceMorphAnchor {
  floatEl: HTMLElement;
  orbitTrigger: HTMLElement;
  dockElement: HTMLElement;
  isMotionReduced: () => boolean;
  onMoveFloat?: (centerX: number, centerY: number) => void;
  onOpenStart?: (floatTranslate: string) => void;
  onCloseFinish?: () => void;
}

export interface PointExperiencePanelOptions {
  tourRoot: HTMLElement;
  morphAnchor: PointExperienceMorphAnchor;
  onSelectPoint: (point: ScenePoint) => void;
  onClose?: () => void;
  onSpeakAudio?: (src: string, userInitiated?: boolean) => void;
  onStopAudio?: () => void;
}

export interface PointExperiencePanelController {
  open(point: ScenePoint, scenePoints: ScenePoint[], preserveAudio?: boolean): void;
  close(): void;
  syncOrigin(): void;
  setAudioState(state: 'idle' | 'loading' | 'playing'): void;
  isOpen(): boolean;
  isDialogOpen(): boolean;
  contains(node: Node | null): boolean;
  getActivePoint(): ScenePoint | undefined;
}

function mountRenderer(
  host: HTMLElement,
  exp: PointExperience,
  callbacks: ExperienceRendererCallbacks,
): ExperienceInstance {
  switch (exp.type) {
    case 'step-action':
      return renderStepActionExperience(host, exp, callbacks);
    case 'macro-hotspots':
      return renderMacroHotspotsExperience(host, exp, callbacks);
    case 'harvest-game':
      return renderHarvestGameExperience(host, exp, callbacks);
    case 'process-flow':
      return renderProcessFlowExperience(host, exp, callbacks);
  }
}

const EXPAND_ICON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>`;
const AUDIO_ICON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
const AUDIO_LOADING_SVG = `<svg class="point-exp-audio-spinner" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" opacity=".25"/><path d="M21 12a9 9 0 0 0-9-9"/></svg>`;

export function createPointExperiencePanel(
  options: PointExperiencePanelOptions,
): PointExperiencePanelController {
  const { tourRoot, morphAnchor, onSelectPoint, onClose, onSpeakAudio, onStopAudio } = options;

  const panel = document.createElement('aside');
  panel.className = 'point-exp-panel';
  panel.setAttribute('popover', 'manual');
  panel.setAttribute('aria-label', 'Estación interactiva');
  panel.innerHTML = `
    <div class="point-exp-window-actions">
      <button type="button" class="point-exp-icon-btn point-exp-audio-btn" data-panel-audio aria-label="Escuchar narración" title="Escuchar narración" hidden>${AUDIO_ICON_SVG}</button>
      <button type="button" class="point-exp-icon-btn point-exp-expand-btn" data-panel-expand aria-label="Ampliar estación" title="Ampliar estación">${EXPAND_ICON_SVG}</button>
      <button type="button" class="point-exp-icon-btn point-exp-close" aria-label="Cerrar estación">×</button>
    </div>
    <div class="point-exp-scroll">
      <div class="point-exp-eyebrow-row">
        <span class="point-exp-icon"></span>
        <span class="point-exp-eyebrow"></span>
        <span class="point-exp-visited"></span>
      </div>
      <h2 class="point-exp-title"></h2>
      <div class="point-exp-audio-status" data-panel-audio-status aria-live="polite" hidden>
        <span class="point-exp-audio-indicator" aria-hidden="true"></span>
        <span class="point-exp-audio-label" data-audio-label></span>
      </div>
      <div class="point-exp-slot">
        <div class="point-exp-lab"></div>
      </div>
    </div>
  `;

  const dialog = document.createElement('dialog');
  dialog.className = 'point-exp-dialog';
  dialog.setAttribute('aria-label', 'Vista ampliada de estación');
  dialog.innerHTML = `
    <div class="point-exp-dialog-shell">
      <header class="point-exp-dialog-header">
        <span class="point-exp-icon" data-dialog-icon></span>
        <h2 class="point-exp-dialog-title"></h2>
        <button type="button" class="point-exp-icon-btn point-exp-audio-btn" data-dialog-audio aria-label="Escuchar narración" title="Escuchar narración" hidden>${AUDIO_ICON_SVG}</button>
        <div class="point-exp-audio-status" data-dialog-audio-status aria-live="polite" hidden>
          <span class="point-exp-audio-indicator" aria-hidden="true"></span>
          <span class="point-exp-audio-label" data-audio-label></span>
        </div>
        <button type="button" class="point-exp-dialog-close" data-dialog-close aria-label="Volver al recorrido">×</button>
      </header>
      <div class="point-exp-dialog-slot"></div>
    </div>
  `;

  tourRoot.append(panel, dialog);

  const morph: PanelMorphController = createPanelMorphController({
    panel,
    floatEl: morphAnchor.floatEl,
    orbitTrigger: morphAnchor.orbitTrigger,
    dockElement: morphAnchor.dockElement,
    isMotionReduced: morphAnchor.isMotionReduced,
    onMoveFloat: morphAnchor.onMoveFloat,
    maxPanelWidth: 520,
    idealPanelHeight: 720,
  });

  const iconEl = panel.querySelector<HTMLElement>('.point-exp-icon')!;
  const eyebrowEl = panel.querySelector<HTMLElement>('.point-exp-eyebrow')!;
  const visitedEl = panel.querySelector<HTMLElement>('.point-exp-visited')!;
  const titleEl = panel.querySelector<HTMLElement>('.point-exp-title')!;
  const scrollEl = panel.querySelector<HTMLElement>('.point-exp-scroll')!;
  const panelSlot = panel.querySelector<HTMLElement>('.point-exp-slot')!;
  const labEl = panel.querySelector<HTMLElement>('.point-exp-lab')!;
  const panelAudioBtn = panel.querySelector<HTMLButtonElement>('[data-panel-audio]')!;
  const panelAudioStatus = panel.querySelector<HTMLElement>('[data-panel-audio-status]')!;
  const expandBtn = panel.querySelector<HTMLButtonElement>('[data-panel-expand]')!;

  const dialogIconEl = dialog.querySelector<HTMLElement>('[data-dialog-icon]')!;
  const dialogTitleEl = dialog.querySelector<HTMLElement>('.point-exp-dialog-title')!;
  const dialogAudioBtn = dialog.querySelector<HTMLButtonElement>('[data-dialog-audio]')!;
  const dialogAudioStatus = dialog.querySelector<HTMLElement>('[data-dialog-audio-status]')!;
  const dialogSlot = dialog.querySelector<HTMLElement>('.point-exp-dialog-slot')!;
  const audioBtns = [panelAudioBtn, dialogAudioBtn];
  const audioStatuses = [panelAudioStatus, dialogAudioStatus];

  const visitedIds = new Set<string>();
  let activePoint: ScenePoint | undefined;
  let stagePoints: ScenePoint[] = [];
  let activeIndex = -1;
  let instance: ExperienceInstance | undefined;
  let dialogAnim: Animation | undefined;
  let currentAudioSrc: string | undefined;
  let audioState: 'idle' | 'loading' | 'playing' = 'idle';

  function syncAudioButtons() {
    const hasAudio = Boolean(currentAudioSrc);
    const active = audioState !== 'idle';
    const isLoading = audioState === 'loading';
    const label = isLoading
      ? 'Descargando audio…'
      : active
        ? 'Detener narración'
        : 'Repetir narración';
    const iconSvg = isLoading ? AUDIO_LOADING_SVG : AUDIO_ICON_SVG;
    for (const btn of audioBtns) {
      btn.hidden = !hasAudio;
      if (btn.dataset.state !== audioState) {
        btn.innerHTML = iconSvg;
      }
      btn.dataset.state = audioState;
      btn.setAttribute('aria-pressed', String(active));
      btn.setAttribute('aria-busy', String(isLoading));
      btn.setAttribute('aria-label', label);
      btn.title = label;
    }
    const statusText = isLoading ? 'Descargando audio…' : 'Reproduciendo audio';
    for (const statusEl of audioStatuses) {
      if (!hasAudio || !active) {
        statusEl.hidden = true;
        delete statusEl.dataset.state;
        continue;
      }
      statusEl.hidden = false;
      statusEl.dataset.state = audioState;
      const labelEl = statusEl.querySelector<HTMLElement>('[data-audio-label]');
      if (labelEl) labelEl.textContent = statusText;
    }
  }

  function setAudioState(state: 'idle' | 'loading' | 'playing') {
    audioState = state;
    syncAudioButtons();
  }

  function toggleAudio() {
    if (audioState !== 'idle') {
      onStopAudio?.();
    } else if (currentAudioSrc) {
      onSpeakAudio?.(currentAudioSrc, true);
    }
  }

  const isPopoverOpen = () => panel.matches(':popover-open') && !panel.inert;

  function returnLabToPanel() {
    if (labEl.parentElement !== panelSlot) {
      panelSlot.append(labEl);
    }
    delete labEl.dataset.expanded;
    instance?.onExpandChange?.(false);
  }

  function animateDialogFromGaia() {
    if (morphAnchor.isMotionReduced()) return;
    dialogAnim?.cancel();
    const orbitRect = morphAnchor.orbitTrigger.getBoundingClientRect();
    const dlgRect = dialog.getBoundingClientRect();
    const ox = Math.round(orbitRect.left + orbitRect.width * 0.5 - dlgRect.left);
    const oy = Math.round(orbitRect.top + orbitRect.height * 0.5 - dlgRect.top);
    dialog.style.transformOrigin = `${ox}px ${oy}px`;
    dialogAnim = dialog.animate(
      [
        { opacity: 0, transform: 'scale(0.86)' },
        { opacity: 1, transform: 'scale(1)' },
      ],
      { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
  }

  function openDialog() {
    if (!activePoint?.experience || dialog.open) return;
    dialog.classList.add('is-studio');
    labEl.dataset.expanded = 'true';
    dialogSlot.append(labEl);
    instance?.onExpandChange?.(true);
    dialog.showModal();
    animateDialogFromGaia();
  }

  function closeDialog() {
    dialogAnim?.cancel();
    dialogAnim = undefined;
    returnLabToPanel();
    if (dialog.open) dialog.close();
  }

  function finishClose(notify: boolean, wasOpen: boolean) {
    if (panel.matches(':popover-open')) {
      panel.hidePopover();
    }
    panel.inert = false;
    instance?.destroy();
    instance = undefined;
    labEl.replaceChildren();
    activePoint = undefined;
    activeIndex = -1;
    delete tourRoot.dataset.pointExperienceOpen;
    morphAnchor.onCloseFinish?.();
    if (notify && wasOpen) onClose?.();
  }

  function closeInternal(notify: boolean, immediate = false) {
    currentAudioSrc = undefined;
    syncAudioButtons();
    closeDialog();
    const wasOpen = panel.matches(':popover-open');
    if (!wasOpen) {
      finishClose(notify, false);
      return;
    }
    if (immediate || panel.inert) {
      morph.cancel();
      finishClose(notify, wasOpen);
      return;
    }
    panel.inert = true;
    morph.close(() => {
      finishClose(notify, wasOpen);
    });
  }

  function goToIndex(index: number) {
    const target = stagePoints[index];
    if (!target) return;
    closeDialog();
    onSelectPoint(target);
  }

  function open(point: ScenePoint, scenePoints: ScenePoint[], preserveAudio = false) {
    const exp = point.experience;
    if (!exp) return;

    closeDialog();
    instance?.destroy();
    labEl.replaceChildren();

    stagePoints = scenePoints.filter((p) => Boolean(p.experience));
    activeIndex = stagePoints.indexOf(point);
    activePoint = point;
    visitedIds.add(exp.id);

    const iconMarkup = getExperienceIconSvg(exp.icon);
    iconEl.innerHTML = iconMarkup;
    eyebrowEl.textContent = exp.eyebrow;
    visitedEl.textContent = `${visitedIds.size} / ${stagePoints.length || exp.stageTotal} exploradas`;
    titleEl.textContent = point.label;

    dialogIconEl.innerHTML = iconMarkup;
    dialogTitleEl.textContent = point.label;

    panel.dataset.expType = exp.type;
    expandBtn.setAttribute('aria-label', exp.exploreLabel);
    expandBtn.title = exp.exploreLabel;

    let suppressInitialSpeak = preserveAudio && audioState !== 'idle';

    const callbacks: ExperienceRendererCallbacks = {
      onNextStage: () => {
        if (stagePoints.length <= 1) return;
        const nextIdx = (activeIndex + 1) % stagePoints.length;
        goToIndex(nextIdx);
      },
      onSelectStage: (idx) => {
        if (idx >= 0 && idx < stagePoints.length) goToIndex(idx);
      },
      onClose: () => closeInternal(true),
      onSpeak: (src) => {
        currentAudioSrc = src;
        syncAudioButtons();
        if (suppressInitialSpeak) {
          suppressInitialSpeak = false;
          return;
        }
        if (src) onSpeakAudio?.(src);
        else onStopAudio?.();
      },
    };

    instance = mountRenderer(labEl, exp, callbacks);
    suppressInitialSpeak = false;
    tourRoot.dataset.pointExperienceOpen = 'true';

    morph.open({
      trigger: morphAnchor.orbitTrigger,
      prepareDom(floatTranslate) {
        panel.inert = false;
        morphAnchor.onOpenStart?.(floatTranslate);
      },
      onReady() {
        scrollEl.scrollTo({ top: 0 });
      },
    });
  }

  panelAudioBtn.addEventListener('click', toggleAudio);
  dialogAudioBtn.addEventListener('click', toggleAudio);
  expandBtn.addEventListener('click', openDialog);
  panel.querySelector('.point-exp-close')?.addEventListener('click', () => closeInternal(true));
  dialog.querySelector('[data-dialog-close]')?.addEventListener('click', closeDialog);
  dialog.addEventListener('close', returnLabToPanel);
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) closeDialog();
  });

  document.addEventListener('keydown', (event) => {
    if (!isPopoverOpen() || event.defaultPrevented) return;
    if (event.key === 'Escape') {
      if (dialog.open) {
        event.preventDefault();
        closeDialog();
      } else {
        event.preventDefault();
        closeInternal(true);
      }
    }
  });

  return {
    open,
    close: () => closeInternal(false),
    syncOrigin: () => {
      if (panel.matches(':popover-open')) {
        morph.syncOrigin(morphAnchor.orbitTrigger);
      }
    },
    setAudioState,
    isOpen: isPopoverOpen,
    isDialogOpen: () => dialog.open,
    contains: (node) => Boolean(node && (panel.contains(node) || dialog.contains(node))),
    getActivePoint: () => activePoint,
  };
}
