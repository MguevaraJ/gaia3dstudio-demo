import {
  DirectionalLight, HemisphereLight, Matrix4, PerspectiveCamera,
  Raycaster, Scene, Vector2, Vector3, WebGLRenderer,
} from 'three';
import type { KioskPanoramaPort } from '../checkout/kiosk-stage';
import { createTabletModel } from './tablet-model';

export interface TabletStageOptions {
  viewerContainer: HTMLElement;
  tourRoot: HTMLElement;
  panorama: KioskPanoramaPort;
  panelElement: HTMLElement;
  variant?: 'gaia' | 'universal';
  agentName?: string;
  tabletTitle?: string;
  tabletSubtitle?: string;
  onRequestOpen: () => void;
  onRequestClose: () => void;
}

const SCREEN_LOGICAL_WIDTH = 560;
const RAISE_IN_MS = 420;
const LOWER_OUT_MS = 340;
const DRAG_ACTIVATION_PX = 6;

function findScrollableTarget(start: Element | null, root: HTMLElement): { el: HTMLElement; canX: boolean; canY: boolean } | null {
  let node: HTMLElement | null = start instanceof HTMLElement ? start : null;
  while (node && node !== root && root.contains(node)) {
    const style = window.getComputedStyle(node);
    const canY = (style.overflowY === 'auto' || style.overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 1;
    const canX = (style.overflowX === 'auto' || style.overflowX === 'scroll') && node.scrollWidth > node.clientWidth + 1;
    if (canY || canX) {
      return { el: node, canX, canY };
    }
    node = node.parentElement;
  }
  return null;
}

export function createTabletStage(options: TabletStageOptions) {
  const {
    viewerContainer,
    tourRoot,
    panorama,
    panelElement,
    variant = 'gaia',
    agentName = 'Gaia',
    tabletTitle = 'GAIA PAD',
    tabletSubtitle = 'ASISTENTE DE CAMPO',
    onRequestOpen,
    onRequestClose,
  } = options;

  const stage = document.createElement('div');
  stage.className = 'kiosk-stage tablet-stage';
  stage.hidden = true;

  const glRenderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  glRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  glRenderer.domElement.className = 'kiosk-webgl-layer';

  const cssLayer = document.createElement('div');
  cssLayer.className = 'kiosk-css3d-layer tablet-css3d-layer';

  const screenFrame = document.createElement('div');
  screenFrame.className = 'kiosk-screen tablet-screen';
  screenFrame.setAttribute('aria-label', `Tablet táctica de ${agentName}`);

  const topbar = document.createElement('header');
  topbar.className = 'kiosk-topbar tablet-topbar';

  const lowerBtn = document.createElement('button');
  lowerBtn.type = 'button';
  lowerBtn.className = 'kiosk-exit-btn tablet-lower-btn';
  lowerBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg><span>Guardar</span>';
  lowerBtn.title = 'Bajar tablet';
  lowerBtn.setAttribute('aria-label', 'Bajar tablet');
  lowerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onRequestClose();
  });

  const dragPill = document.createElement('span');
  dragPill.className = 'tablet-drag-pill';
  dragPill.title = 'Arrastra hacia abajo para guardar la tablet';
  dragPill.setAttribute('aria-hidden', 'true');

  const brandBadge = document.createElement('span');
  brandBadge.className = 'kiosk-topbar-brand';
  brandBadge.innerHTML = `<i aria-hidden="true"></i> ${tabletTitle} · ${variant === 'universal' ? 'OS 360' : 'OS 5D'}`;
  topbar.append(lowerBtn, dragPill, brandBadge);

  const peekBar = document.createElement('button');
  peekBar.type = 'button';
  peekBar.className = 'tablet-peek-bar';
  peekBar.setAttribute('aria-label', `Levantar tablet de ${agentName}`);
  peekBar.innerHTML = `
    <span class="tablet-peek-handle" aria-hidden="true"></span>
    <span class="tablet-peek-text">
      <strong>${tabletTitle}</strong>
      <small>Toca o desliza hacia arriba</small>
    </span>
  `;

  const contentSlot = document.createElement('div');
  contentSlot.className = 'tablet-content-slot';

  const glassSheen = document.createElement('div');
  glassSheen.className = 'kiosk-glass-sheen';
  glassSheen.setAttribute('aria-hidden', 'true');

  screenFrame.append(peekBar, topbar, contentSlot, glassSheen);
  cssLayer.append(screenFrame);
  stage.append(glRenderer.domElement, cssLayer);
  viewerContainer.append(stage);

  const originalParent = panelElement.parentElement!;
  const originalNextSibling = panelElement.nextSibling;

  const scene = new Scene();
  const camera = new PerspectiveCamera(50, 1, 0.05, 10);
  camera.rotation.order = 'YXZ';

  const hemiLight = new HemisphereLight(
    variant === 'universal' ? 0xeef7ff : 0xfff7e6,
    variant === 'universal' ? 0x162a58 : 0x263830,
    1.7,
  );
  const keyLight = new DirectionalLight(variant === 'universal' ? 0xd8eeff : 0xffe8c2, 1.9);
  keyLight.position.set(0.9, 1.6, 1.4);
  scene.add(hemiLight, keyLight);

  const model = createTabletModel({
    variant,
    decalText: `${tabletTitle} · ${tabletSubtitle}`,
  });
  scene.add(model.group);

  const logicalHeight = Math.round(SCREEN_LOGICAL_WIDTH * (model.screenWorldHeight / model.screenWorldWidth));
  screenFrame.style.width = `${SCREEN_LOGICAL_WIDTH}px`;
  screenFrame.style.height = `${logicalHeight}px`;
  const pixelToMeter = model.screenWorldWidth / SCREEN_LOGICAL_WIDTH;

  const localScreenCenter = new Vector3(0, model.screenCenterY, model.screenFrontZ);
  const screenWorldPos = new Vector3();
  const rightCam = new Vector3();
  const upCam = new Vector3();
  const normCam = new Vector3();
  const viewMat = new Matrix4();

  let enabled = false;
  let raised = false;
  let raiseProgress = 0;
  let animFrame = 0;
  let swayX = 0;
  let swayY = 0;
  let swayTimer: number | undefined;
  let lastW = 0;
  let lastH = 0;

  function spawnRipple(clientX: number, clientY: number) {
    const rect = screenFrame.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ripple = document.createElement('span');
    ripple.className = 'kiosk-touch-ripple';
    ripple.style.left = `${((clientX - rect.left) / rect.width) * 100}%`;
    ripple.style.top = `${((clientY - rect.top) / rect.height) * 100}%`;
    screenFrame.append(ripple);
    window.setTimeout(() => ripple.remove(), 440);
  }

  for (const evt of ['mousedown', 'touchstart', 'pointerdown', 'wheel'] as const) {
    screenFrame.addEventListener(evt, (event) => {
      event.stopPropagation();
      if (evt === 'pointerdown' && event instanceof PointerEvent) {
        spawnRipple(event.clientX, event.clientY);
      }
    }, { passive: evt === 'touchstart' || evt === 'wheel' });
  }

  let suppressNextClick = false;
  let inertiaFrame = 0;

  // Touch-screen style drag scrolling (vertical & horizontal with momentum) + pull-up/pull-down tablet gesture
  let activeDrag: {
    pointerId: number;
    mode: 'lift' | 'scroll';
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    vx: number;
    vy: number;
    moved: boolean;
    startProgress: number;
    scrollEl?: HTMLElement;
    canX?: boolean;
    canY?: boolean;
    startScrollLeft?: number;
    startScrollTop?: number;
  } | null = null;

  function stopInertia() {
    if (inertiaFrame) {
      window.cancelAnimationFrame(inertiaFrame);
      inertiaFrame = 0;
    }
  }

  function startLiftDrag(pointerId: number, clientX: number, clientY: number) {
    stopInertia();
    window.cancelAnimationFrame(animFrame);
    activeDrag = {
      pointerId,
      mode: 'lift',
      startX: clientX,
      startY: clientY,
      lastX: clientX,
      lastY: clientY,
      lastTime: performance.now(),
      vx: 0,
      vy: 0,
      moved: false,
      startProgress: raiseProgress,
    };
  }

  screenFrame.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    const target = event.target as HTMLElement | null;
    if (!target) return;

    // If stowed, or dragging topbar / peekbar, drag lifts or lowers the tablet itself
    if (!raised || target.closest('.tablet-peek-bar') || (target.closest('.tablet-topbar') && !target.closest('.tablet-lower-btn'))) {
      startLiftDrag(event.pointerId, event.clientX, event.clientY);
      return;
    }

    // Do not hijack native drag on form inputs, sliders, selects, or 3D product orbit canvas
    if (target.closest('input, textarea, select, .product-viewer-canvas')) {
      return;
    }

    const scrollable = findScrollableTarget(target, contentSlot);
    if (!scrollable) return;

    stopInertia();
    activeDrag = {
      pointerId: event.pointerId,
      mode: 'scroll',
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      lastTime: performance.now(),
      vx: 0,
      vy: 0,
      moved: false,
      startProgress: raiseProgress,
      scrollEl: scrollable.el,
      canX: scrollable.canX,
      canY: scrollable.canY,
      startScrollLeft: scrollable.el.scrollLeft,
      startScrollTop: scrollable.el.scrollTop,
    };
  });

  window.addEventListener('pointermove', (event) => {
    if (!activeDrag || event.pointerId !== activeDrag.pointerId) return;
    const dx = event.clientX - activeDrag.startX;
    const dy = event.clientY - activeDrag.startY;
    const now = performance.now();
    const dt = Math.max(1, now - activeDrag.lastTime);

    if (!activeDrag.moved && Math.hypot(dx, dy) > DRAG_ACTIVATION_PX) {
      activeDrag.moved = true;
      screenFrame.dataset.dragging = 'true';
    }
    if (!activeDrag.moved) return;

    activeDrag.vx = (event.clientX - activeDrag.lastX) / dt;
    activeDrag.vy = (event.clientY - activeDrag.lastY) / dt;
    activeDrag.lastX = event.clientX;
    activeDrag.lastY = event.clientY;
    activeDrag.lastTime = now;

    if (activeDrag.mode === 'lift') {
      const pullSpanPx = Math.max(180, window.innerHeight * 0.34);
      const deltaProgress = -dy / pullSpanPx;
      raiseProgress = Math.max(0, Math.min(1, activeDrag.startProgress + deltaProgress));
      renderFrame();
    } else if (activeDrag.mode === 'scroll' && activeDrag.scrollEl) {
      if (activeDrag.canY && activeDrag.startScrollTop !== undefined) {
        activeDrag.scrollEl.scrollTop = activeDrag.startScrollTop - dy;
      }
      if (activeDrag.canX && activeDrag.startScrollLeft !== undefined) {
        activeDrag.scrollEl.scrollLeft = activeDrag.startScrollLeft - dx;
      }
    }
  }, { passive: true });

  function finishActiveDrag(event: PointerEvent) {
    if (!activeDrag || event.pointerId !== activeDrag.pointerId) return;
    const drag = activeDrag;
    activeDrag = null;
    delete screenFrame.dataset.dragging;

    if (drag.moved) {
      suppressNextClick = true;
      window.setTimeout(() => { suppressNextClick = false; }, 80);
    }

    if (drag.mode === 'lift') {
      if (!drag.moved) {
        if (!raised) onRequestOpen();
        return;
      }
      const shouldOpen = drag.vy < -0.25 ? true : drag.vy > 0.25 ? false : raiseProgress >= 0.45;
      if (shouldOpen) {
        if (!raised) onRequestOpen();
        else animateRaise(1);
      } else {
        if (raised) onRequestClose();
        else animateRaise(0);
      }
      return;
    }

    if (drag.mode === 'scroll' && drag.moved && drag.scrollEl) {
      const el = drag.scrollEl;
      let vx = drag.canX ? drag.vx * 16 : 0;
      let vy = drag.canY ? drag.vy * 16 : 0;
      const stepInertia = () => {
        vx *= 0.92;
        vy *= 0.92;
        if (Math.abs(vx) < 0.35 && Math.abs(vy) < 0.35) {
          inertiaFrame = 0;
          return;
        }
        if (drag.canY) el.scrollTop -= vy;
        if (drag.canX) el.scrollLeft -= vx;
        inertiaFrame = window.requestAnimationFrame(stepInertia);
      };
      if (Math.hypot(vx, vy) > 1.2) {
        inertiaFrame = window.requestAnimationFrame(stepInertia);
      }
    }
  }

  window.addEventListener('pointerup', finishActiveDrag);
  window.addEventListener('pointercancel', finishActiveDrag);

  // Suppress synthetic click right after a drag gesture without blocking normal clicks in capture phase
  screenFrame.addEventListener('click', (event) => {
    if (suppressNextClick) {
      event.stopPropagation();
      event.preventDefault();
      suppressNextClick = false;
    }
  }, { capture: true });

  screenFrame.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!raised) {
      onRequestOpen();
    }
  });

  function animateRaise(target: number) {
    window.cancelAnimationFrame(animFrame);
    const start = raiseProgress;
    const startTime = performance.now();
    const duration = target > start ? RAISE_IN_MS : LOWER_OUT_MS;

    if (tourRoot.dataset.reducedMotion === 'true') {
      raiseProgress = target;
      renderFrame();
      return;
    }

    function tick(now: number) {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = target > start
        ? 1 - Math.pow(1 - t, 3)
        : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      raiseProgress = start + (target - start) * eased;
      renderFrame();
      if (t < 1) {
        animFrame = window.requestAnimationFrame(tick);
      }
    }
    animFrame = window.requestAnimationFrame(tick);
  }

  function renderFrame() {
    if (!enabled) return;
    const { vFovDeg, width, height } = panorama.getCameraState();
    if (!width || !height) return;

    if (width !== lastW || height !== lastH) {
      lastW = width;
      lastH = height;
      glRenderer.setSize(width, height, false);
    }

    const aspect = width / height;
    const tanHalfV = Math.tan((vFovDeg * Math.PI) / 360);
    const fovPx = (height * 0.5) / tanHalfV;

    // Focused (clicked) state: balanced distance (closer than stowed, but leaves 360° surroundings visible and keeps 1:1 crisp text)
    const activeDistByHeight = (model.screenWorldHeight * 0.5) / (0.56 * tanHalfV);
    const activeDistByWidth = (model.screenWorldWidth * 0.5) / (0.64 * tanHalfV * aspect);
    const activeZ = -Math.max(0.46, activeDistByHeight, activeDistByWidth);
    const activeBottomEdgeY = activeZ * tanHalfV;
    const activeX = 0;
    const activeY = activeBottomEdgeY + (model.screenWorldHeight * 0.5) + 0.056;
    const activeTiltX = -0.04;

    // Rest state (in hand): independent further distance so it keeps its compact handheld size at bottom-right
    const stowedDistByHeight = (model.screenWorldHeight * 0.5) / (0.38 * tanHalfV);
    const stowedDistByWidth = (model.screenWorldWidth * 0.5) / (0.42 * tanHalfV * aspect);
    const stowedZ = -Math.max(0.62, stowedDistByHeight, stowedDistByWidth) * 1.15;
    const halfRightEdgeX = -stowedZ * tanHalfV * aspect;
    const stowedX = Math.max(0.08, Math.min(0.36, halfRightEdgeX - model.screenWorldWidth * 0.54));
    const bottomEdgeY = stowedZ * tanHalfV;
    const visiblePeekMeters = 0.056;
    const stowedY = bottomEdgeY - (model.screenWorldHeight * 0.5) + visiblePeekMeters;
    const stowedTiltX = -0.38;
    const stowedRotY = -0.14;
    const stowedRotZ = -0.045;

    const p = raiseProgress;
    const liftArc = Math.sin(p * Math.PI) * 0.032;
    const swayScale = 1 - p * 0.75;

    const curX = stowedX + (activeX - stowedX) * p + swayX * swayScale;
    const curY = stowedY + (activeY - stowedY) * p + liftArc + swayY * swayScale;
    const curZ = stowedZ + (activeZ - stowedZ) * p;
    const curRotX = stowedTiltX + (activeTiltX - stowedTiltX) * p + swayY * 0.35 * swayScale;
    const curRotY = stowedRotY * (1 - p) - swayX * 0.45 * swayScale;
    const curRotZ = stowedRotZ * (1 - p) - swayX * 0.25 * swayScale;

    camera.fov = vFovDeg;
    camera.aspect = aspect;
    camera.position.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    viewMat.copy(camera.matrixWorldInverse);

    model.group.position.set(curX, curY, curZ);
    model.group.rotation.set(curRotX, curRotY, curRotZ);
    model.group.updateMatrixWorld(true);

    glRenderer.render(scene, camera);

    screenWorldPos.copy(localScreenCenter).applyMatrix4(model.group.matrixWorld).applyMatrix4(viewMat);
    const inFront = -screenWorldPos.z > 0.12;
    cssLayer.style.display = inFront ? 'block' : 'none';

    if (inFront) {
      cssLayer.style.perspective = `${fovPx}px`;
      const lambda = fovPx / -screenWorldPos.z;
      const s = lambda * pixelToMeter;

      rightCam.set(1, 0, 0).applyMatrix4(model.group.matrixWorld).sub(model.group.position).normalize();
      upCam.set(0, 1, 0).applyMatrix4(model.group.matrixWorld).sub(model.group.position).normalize();
      normCam.set(0, 0, 1).applyMatrix4(model.group.matrixWorld).sub(model.group.position).normalize();

      const tx = lambda * screenWorldPos.x;
      const ty = -lambda * screenWorldPos.y;
      const m = [
        s * rightCam.x, -s * rightCam.y, s * rightCam.z, 0,
        -s * upCam.x, s * upCam.y, -s * upCam.z, 0,
        s * normCam.x, -s * normCam.y, s * normCam.z, 0,
        tx, ty, 0, 1,
      ];
      screenFrame.style.transform = `translate(-50%, -50%) matrix3d(${m.join(',')})`;
    }
  }

  const raycaster = new Raycaster();
  const pointer = new Vector2();

  function hitsTabletMesh(clientX: number, clientY: number): boolean {
    const rect = viewerContainer.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObjects(model.hitMeshes, false).length > 0;
  }

  viewerContainer.addEventListener('pointerdown', (event) => {
    if (!enabled) return;
    const target = event.target as Element;
    if (target.closest('.tablet-screen')) return;
    if (hitsTabletMesh(event.clientX, event.clientY)) {
      event.stopPropagation();
      event.preventDefault();
      startLiftDrag(event.pointerId, event.clientX, event.clientY);
    } else if (raised && !target.closest('.product-hotspot, .point-hotspot, .gaia-tour-card')) {
      event.stopPropagation();
      event.preventDefault();
      onRequestClose();
    }
  }, { capture: true });

  const offRender = panorama.onRender(renderFrame);
  glRenderer.compile(scene, camera);

  return {
    setEnabled(nextEnabled: boolean) {
      if (enabled === nextEnabled) return;
      enabled = nextEnabled;
      stage.hidden = !enabled;
      if (enabled) {
        tourRoot.dataset.interfaceMode = 'tablet';
        if (panelElement.matches(':popover-open')) {
          panelElement.hidePopover();
        }
        panelElement.removeAttribute('popover');
        contentSlot.append(panelElement);
        screenFrame.dataset.focused = String(raised);
        renderFrame();
      } else {
        delete tourRoot.dataset.interfaceMode;
        delete tourRoot.dataset.tabletFocused;
        raised = false;
        raiseProgress = 0;
        model.setActive(false);
        panelElement.setAttribute('popover', 'manual');
        if (originalNextSibling) {
          originalParent.insertBefore(panelElement, originalNextSibling);
        } else {
          originalParent.append(panelElement);
        }
      }
    },
    isEnabled: () => enabled,
    isRaised: () => raised,
    setRaised(nextRaised: boolean) {
      if (!enabled) return;
      raised = nextRaised;
      screenFrame.dataset.focused = String(raised);
      model.setActive(raised);
      if (raised) {
        tourRoot.dataset.tabletFocused = 'true';
      } else {
        delete tourRoot.dataset.tabletFocused;
      }
      animateRaise(raised ? 1 : 0);
    },
    onViewMove(yawDelta: number, pitchDelta: number) {
      if (!enabled || tourRoot.dataset.reducedMotion === 'true') return;
      swayX = Math.max(-0.028, Math.min(0.028, -yawDelta * 0.42));
      swayY = Math.max(-0.018, Math.min(0.018, pitchDelta * 0.32));
      renderFrame();
      window.clearTimeout(swayTimer);
      swayTimer = window.setTimeout(() => {
        swayX = 0;
        swayY = 0;
        renderFrame();
      }, 180);
    },
    dispose() {
      window.cancelAnimationFrame(animFrame);
      offRender();
      model.dispose();
      glRenderer.dispose();
      stage.remove();
    },
  };
}
