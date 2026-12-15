export interface PanelMorphOptions {
  panel: HTMLElement;
  floatEl: HTMLElement;
  orbitTrigger: HTMLElement;
  dockElement: HTMLElement;
  isMotionReduced: () => boolean;
  onMoveFloat?: (centerX: number, centerY: number) => void;
  maxPanelWidth?: number;
  idealPanelHeight?: number;
}

export interface PanelOpenRequest {
  trigger: HTMLElement;
  prepareDom: (floatTranslate: string) => void;
  onReady?: () => void;
}

export interface PanelMorphController {
  syncOrigin: (trigger?: HTMLElement) => void;
  open: (request: PanelOpenRequest) => void;
  close: (onFinish: () => void) => void;
  cancel: () => void;
}

const IDEAL_PANEL_H = 740;
const MAX_PANEL_W = 480;
const MIN_STACKED_FULL_H = 560;

interface PanelLayout {
  placeAbove: boolean;
  originX: number;
  originY: number;
  moveFloat: boolean;
  targetFloatX: number;
  targetFloatY: number;
  deltaX: number;
  deltaY: number;
  anchorX: number;
  anchorY: number;
}

export function createPanelMorphController({
  panel,
  floatEl,
  orbitTrigger,
  dockElement,
  isMotionReduced,
  onMoveFloat,
  maxPanelWidth = MAX_PANEL_W,
  idealPanelHeight = IDEAL_PANEL_H,
}: PanelMorphOptions): PanelMorphController {
  let activeAnim: Animation | undefined;
  let lastTrigger: HTMLElement = orbitTrigger;

  function computeLayout(
    floatRect: DOMRect,
    orbitRect: DOMRect,
    dockRect: DOMRect,
    useDockAnchor: boolean,
  ): PanelLayout {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const hudX = Math.min(40, Math.max(12, vw * 0.03));
    const topPad = 14;
    const bottomPad = 16;
    const gap = 8;

    const curFloatX = floatRect.left + floatRect.width * 0.5;
    const curFloatY = floatRect.top + floatRect.height * 0.5;
    const orbitW = orbitRect.width || 120;
    const orbitH = orbitRect.height || 84;
    const orbitTopOff = orbitRect.top - curFloatY;
    const orbitLeftOff = orbitRect.left - curFloatX;
    const dockLeftOff = dockRect.left - curFloatX;
    const dockW = dockRect.width || orbitW;

    const panelW = Math.min(maxPanelWidth, vw - hudX * 2);
    const maxStackedH = vh - topPad - bottomPad - orbitH - gap;
    const canSideBySide = vw >= panelW + orbitW + gap + hudX * 2;

    if (maxStackedH < MIN_STACKED_FULL_H && canSideBySide) {
      const availH = Math.max(220, Math.min(idealPanelHeight, vh - topPad - bottomPad));
      const originY = Math.max(topPad, Math.round((vh - availH) * 0.5));
      const floatOnRight = curFloatX >= vw * 0.5;
      const targetOrbitLeft = floatOnRight
        ? Math.min(vw - hudX - orbitW, Math.max(hudX + panelW + gap, orbitRect.left))
        : Math.max(hudX, Math.min(vw - hudX - panelW - gap - orbitW, orbitRect.left));
      const originX = floatOnRight
        ? Math.max(hudX, targetOrbitLeft - gap - panelW)
        : Math.min(vw - hudX - panelW, targetOrbitLeft + orbitW + gap);
      const targetOrbitTop = Math.min(vh - bottomPad - orbitH, Math.max(topPad, orbitRect.top));
      const targetFloatX = targetOrbitLeft - orbitLeftOff;
      const targetFloatY = targetOrbitTop - orbitTopOff;
      const deltaX = targetFloatX - curFloatX;
      const deltaY = targetFloatY - curFloatY;
      return {
        placeAbove: false,
        originX,
        originY,
        moveFloat: Math.hypot(deltaX, deltaY) > 1.5,
        targetFloatX,
        targetFloatY,
        deltaX,
        deltaY,
        anchorX: targetOrbitLeft + orbitW * 0.5,
        anchorY: targetOrbitTop + orbitH * 0.5,
      };
    }

    const fullH = Math.max(220, Math.min(idealPanelHeight, maxStackedH));
    const minBelow = topPad;
    const maxBelow = Math.max(minBelow, vh - bottomPad - fullH - gap - orbitH);
    const candBelow = Math.min(maxBelow, Math.max(minBelow, orbitRect.top));
    const distBelow = Math.abs(candBelow - orbitRect.top);

    const maxAbove = Math.max(topPad, vh - bottomPad - orbitH);
    const minAbove = Math.min(maxAbove, topPad + fullH + gap);
    const candAbove = Math.min(maxAbove, Math.max(minAbove, orbitRect.top));
    const distAbove = Math.abs(candAbove - orbitRect.top);

    const placeAbove = distAbove < distBelow;
    const targetOrbitTop = placeAbove ? candAbove : candBelow;
    const targetOrbitLeft = Math.min(vw - hudX - orbitW, Math.max(hudX, orbitRect.left));
    const targetFloatX = targetOrbitLeft - orbitLeftOff;
    const targetFloatY = targetOrbitTop - orbitTopOff;
    const targetDockLeft = targetFloatX + dockLeftOff;

    const originX = Math.max(hudX, Math.min(targetDockLeft, vw - hudX - panelW));
    const originY = placeAbove ? targetOrbitTop - gap : targetOrbitTop + orbitH + gap;
    const deltaX = targetFloatX - curFloatX;
    const deltaY = targetFloatY - curFloatY;

    return {
      placeAbove,
      originX,
      originY,
      moveFloat: Math.hypot(deltaX, deltaY) > 1.5,
      targetFloatX,
      targetFloatY,
      deltaX,
      deltaY,
      anchorX: useDockAnchor ? targetDockLeft + dockW * 0.5 : targetOrbitLeft + orbitW * 0.5,
      anchorY: placeAbove ? targetOrbitTop : targetOrbitTop + orbitH,
    };
  }

  function applyPlacement({ placeAbove, originX, originY }: PanelLayout) {
    panel.dataset.placement = placeAbove ? 'above' : 'below';
    panel.style.setProperty('--gaia-origin-x', `${Math.round(originX)}px`);
    panel.style.setProperty('--gaia-origin-y', `${Math.round(originY)}px`);
  }

  function applyTransformOrigin(panelRect: DOMRect, anchorX: number, anchorY: number) {
    const relX = anchorX - panelRect.left;
    const relY = anchorY - panelRect.top;
    const ox = Math.round(Math.max(18, Math.min(panelRect.width - 18, relX)));
    const oy = Math.round(Math.max(-24, Math.min(panelRect.height + 24, relY)));
    panel.style.transformOrigin = `${ox}px ${oy}px`;
  }

  function cancel() {
    activeAnim?.cancel();
    activeAnim = undefined;
    panel.style.willChange = '';
  }

  function syncOrigin(trigger = lastTrigger) {
    lastTrigger = trigger;
    const floatRect = floatEl.getBoundingClientRect();
    const orbitRect = orbitTrigger.getBoundingClientRect();
    const dockRect = dockElement.getBoundingClientRect();
    const layout = computeLayout(floatRect, orbitRect, dockRect, dockElement.contains(trigger));
    if (layout.moveFloat) {
      onMoveFloat?.(layout.targetFloatX, layout.targetFloatY);
    }
    applyPlacement(layout);
    if (panel.matches(':popover-open')) {
      const panelRect = panel.getBoundingClientRect();
      applyTransformOrigin(panelRect, layout.anchorX, layout.anchorY);
    }
  }

  function open({ trigger, prepareDom, onReady }: PanelOpenRequest) {
    lastTrigger = trigger;
    const wasOpen = panel.matches(':popover-open');
    const wasClosing = wasOpen && panel.inert;

    if (wasOpen && !wasClosing) {
      prepareDom('');
      onReady?.();
      return;
    }

    // Fase 1: lecturas agrupadas antes de mutar el DOM para evitar layout thrashing.
    const floatRect = floatEl.getBoundingClientRect();
    const orbitRect = orbitTrigger.getBoundingClientRect();
    const dockRect = dockElement.getBoundingClientRect();
    const layout = computeLayout(floatRect, orbitRect, dockRect, dockElement.contains(trigger));
    const floatTranslate = !wasOpen && !layout.moveFloat ? getComputedStyle(floatEl).translate : '';
    let interruptedFrame: Keyframe | null = null;
    if (wasClosing && activeAnim) {
      const computed = getComputedStyle(panel);
      interruptedFrame = { opacity: computed.opacity, transform: computed.transform };
    }

    // Fase 2: mutaciones de DOM, reubicación suave de Uni si no cabía la ventana y apertura del popover.
    activeAnim?.cancel();
    activeAnim = undefined;
    prepareDom(floatTranslate);
    if (layout.moveFloat) {
      onMoveFloat?.(layout.targetFloatX, layout.targetFloatY);
    }
    applyPlacement(layout);
    if (!wasOpen) {
      panel.showPopover();
    }

    if (isMotionReduced()) {
      panel.style.willChange = '';
      onReady?.();
      return;
    }

    // Fase 3: única medición del panel y animación 100% en compositor acompañando a Uni.
    const panelRect = panel.getBoundingClientRect();
    applyTransformOrigin(panelRect, layout.anchorX, layout.anchorY);

    const shiftY = layout.placeAbove ? 10 : -10;
    const startX = layout.moveFloat ? Math.round(-layout.deltaX) : 0;
    const startY = layout.moveFloat ? Math.round(-layout.deltaY + shiftY) : shiftY;
    const startFrame: Keyframe = interruptedFrame ?? {
      opacity: 0,
      transform: `translate3d(${startX}px, ${startY}px, 0) scale(0.84)`,
    };
    const endFrame: Keyframe = {
      opacity: 1,
      transform: 'translate3d(0, 0, 0) scale(1)',
    };

    panel.style.willChange = 'transform, opacity';
    const anim = panel.animate([startFrame, endFrame], {
      duration: layout.moveFloat ? 340 : 220,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    });
    activeAnim = anim;
    anim.onfinish = () => {
      if (activeAnim !== anim) return;
      activeAnim = undefined;
      panel.style.willChange = '';
      onReady?.();
    };
    anim.oncancel = () => {
      if (activeAnim !== anim) return;
      activeAnim = undefined;
      panel.style.willChange = '';
    };
  }

  function close(onFinish: () => void) {
    if (isMotionReduced()) {
      cancel();
      onFinish();
      return;
    }

    let startFrame: Keyframe = {
      opacity: 1,
      transform: 'translate3d(0, 0, 0) scale(1)',
    };
    if (activeAnim?.playState === 'running') {
      const computed = getComputedStyle(panel);
      startFrame = { opacity: computed.opacity, transform: computed.transform };
    }
    activeAnim?.cancel();

    const placeAbove = panel.dataset.placement === 'above';
    const shiftY = placeAbove ? 8 : -8;
    const endFrame: Keyframe = {
      opacity: 0,
      transform: `translate3d(0, ${shiftY}px, 0) scale(0.88)`,
    };

    panel.style.willChange = 'transform, opacity';
    const anim = panel.animate([startFrame, endFrame], {
      duration: 170,
      easing: 'cubic-bezier(0.32, 0, 0.67, 0)',
      fill: 'forwards',
    });
    activeAnim = anim;
    anim.onfinish = () => {
      if (activeAnim !== anim) return;
      activeAnim = undefined;
      anim.cancel();
      panel.style.willChange = '';
      onFinish();
    };
    anim.oncancel = () => {
      if (activeAnim !== anim) return;
      activeAnim = undefined;
      panel.style.willChange = '';
    };
  }

  return { syncOrigin, open, close, cancel };
}
