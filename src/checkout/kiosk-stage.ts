import {
  DirectionalLight, HemisphereLight, Matrix4, PerspectiveCamera,
  Raycaster, Scene, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { SELF_CHECKOUT_KIOSK, type SceneId } from '../tour/manifest';
import type { PanoramaCameraState } from '../viewer/panorama';
import { applyWalkClearance, type PanoramaWalkState } from '../viewer/spatial-overlays';
import { createKioskModel, type KioskLedState } from './kiosk-model';

export interface KioskPanoramaPort {
  parsePosition(pos: { yaw: string; pitch: string }): { yaw: number; pitch: number };
  getCameraState(): PanoramaCameraState;
  getWalkState?: () => PanoramaWalkState;
  onRender(listener: () => void): () => void;
  focusAt(pos: { yaw: string; pitch: string }, zoom: number): Promise<boolean>;
  stepBack(zoom?: number): Promise<void>;
}

export interface KioskStageOptions {
  viewerContainer: HTMLElement;
  tourRoot: HTMLElement;
  panorama: KioskPanoramaPort;
  screenElement: HTMLElement;
  onFocusChange: (focused: boolean) => void;
}

const WALK_DISTANCE = 2.25;
const SCREEN_LOGICAL_WIDTH = 420;
const APPROACH_IN_MS = 820;
const APPROACH_OUT_MS = 560;
const STEP_STRIDES = 2.5;
const STEP_BOB_AMPLITUDE = 0.022;
const STEP_SWAY_AMPLITUDE = 0.011;
const STEP_ROLL_AMPLITUDE = 0.0055;

export function createKioskStage(options: KioskStageOptions) {
  const { viewerContainer, tourRoot, panorama, screenElement, onFocusChange } = options;
  const psvContainer = viewerContainer.querySelector<HTMLElement>('.psv-container');

  const stage = document.createElement('div');
  stage.className = 'kiosk-stage';
  stage.hidden = true;

  const glRenderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  glRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  glRenderer.domElement.className = 'kiosk-webgl-layer';

  const cssLayer = document.createElement('div');
  cssLayer.className = 'kiosk-css3d-layer';
  cssLayer.append(screenElement);

  stage.append(glRenderer.domElement, cssLayer);
  viewerContainer.append(stage);

  const scene = new Scene();
  const camera = new PerspectiveCamera(50, 1, 0.08, 20);
  camera.rotation.order = 'YXZ';

  const hemiLight = new HemisphereLight(0xfff7e6, 0x3f4d3b, 1.55);
  const sunLight = new DirectionalLight(0xffe8c2, 1.85);
  sunLight.position.set(2.2, 3.6, 1.6);
  scene.add(hemiLight, sunLight);

  const model = createKioskModel();
  const pixelToMeter = model.screenWorldWidth / SCREEN_LOGICAL_WIDTH;
  const { yaw: kioskYaw } = panorama.parsePosition(SELF_CHECKOUT_KIOSK.position);
  const { pitch: focusPitch } = panorama.parsePosition(SELF_CHECKOUT_KIOSK.focusPosition);

  const walkOrigin = new Vector3(
    Math.sin(kioskYaw) * WALK_DISTANCE,
    0,
    -Math.cos(kioskYaw) * WALK_DISTANCE,
  );
  const localScreenOffset = new Vector3(0, model.screenCenterY, model.screenFrontZ)
    .applyAxisAngle(new Vector3(0, 1, 0), -kioskYaw);

  model.group.position.copy(walkOrigin);
  model.group.rotation.set(0, -kioskYaw, 0);
  scene.add(model.group);

  const logicalHeight = Math.round(SCREEN_LOGICAL_WIDTH * (model.screenWorldHeight / model.screenWorldWidth));
  screenElement.style.width = `${SCREEN_LOGICAL_WIDTH}px`;
  screenElement.style.height = `${logicalHeight}px`;

  const currentOrigin = walkOrigin.clone();
  const focusedOrigin = new Vector3();
  const camPosition = new Vector3();
  const forwardDir = new Vector3(Math.sin(kioskYaw), 0, -Math.cos(kioskYaw));
  const rightDir = new Vector3(Math.cos(kioskYaw), 0, Math.sin(kioskYaw));
  const viewMat = new Matrix4();
  const screenWorldPos = new Vector3();
  const screenCamPos = new Vector3();
  const rightCam = new Vector3();
  const upCam = new Vector3();
  const normCam = new Vector3();

  let activeScene: SceneId = 'portico';
  let focused = false;
  let approachProgress = 0;
  let approachRaw = 0;
  let approachFrame = 0;
  let lastW = 0;
  let lastH = 0;

  function applyBackgroundParallax(progress: number, stepBob: number, stepSway: number) {
    if (!psvContainer) return;
    if (progress <= 0.001) {
      psvContainer.style.transform = '';
      psvContainer.style.filter = '';
      return;
    }
    const scale = 1 + progress * 0.14;
    const tx = -stepSway * 260;
    const ty = stepBob * 280 + progress * 10;
    psvContainer.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    psvContainer.style.filter = `blur(${(progress * 1.35).toFixed(2)}px) brightness(${(1 - progress * 0.12).toFixed(3)})`;
  }

  function animateApproach(target: number) {
    window.cancelAnimationFrame(approachFrame);
    const start = approachProgress;
    const startTime = performance.now();
    const duration = target > start ? APPROACH_IN_MS : APPROACH_OUT_MS;
    function tick(now: number) {
      const t = Math.min(1, (now - startTime) / duration);
      // Smooth S-curve acceleration and deceleration (natural human stride)
      const eased = t < 0.5
        ? 4 * t * t * t
        : 1 - Math.pow(-2 * t + 2, 3) / 2;
      approachRaw = target > start ? t : 1 - t;
      approachProgress = start + (target - start) * eased;
      renderFrame();
      if (t < 1) {
        approachFrame = window.requestAnimationFrame(tick);
      } else {
        approachRaw = target;
      }
    }
    approachFrame = window.requestAnimationFrame(tick);
  }

  function renderFrame() {
    if (activeScene !== SELF_CHECKOUT_KIOSK.sceneId || tourRoot.dataset.hideKiosk === 'true') return;
    const { yaw, pitch, vFovDeg, width, height } = panorama.getCameraState();
    if (!width || !height) return;

    if (width !== lastW || height !== lastH) {
      lastW = width;
      lastH = height;
      glRenderer.setSize(width, height, false);
    }

    const aspect = width / height;
    const tanHalfV = Math.tan((vFovDeg * Math.PI) / 360);
    const fovPx = (height * 0.5) / tanHalfV;
    const distByHeight = (model.screenWorldHeight * 0.5) / (0.84 * tanHalfV);
    const distByWidth = (model.screenWorldWidth * 0.5) / (0.86 * tanHalfV * aspect);
    const targetScreenDist = Math.max(0.72, distByHeight, distByWidth);

    const focusRayScreenCenter = new Vector3(
      Math.cos(focusPitch) * Math.sin(kioskYaw) * targetScreenDist,
      Math.sin(focusPitch) * targetScreenDist - 0.04,
      -Math.cos(focusPitch) * Math.cos(kioskYaw) * targetScreenDist,
    );
    focusedOrigin.copy(focusRayScreenCenter).sub(localScreenOffset);

    // Keep the kiosk anchored in world space and walk the camera forward
    model.group.position.copy(walkOrigin);
    camPosition.subVectors(walkOrigin, focusedOrigin).multiplyScalar(approachProgress);

    // Natural walking cadence (vertical bob, lateral sway & subtle roll) while in motion
    const strideEnvelope = Math.sin(approachProgress * Math.PI);
    const stridePhase = approachRaw * Math.PI * 2 * STEP_STRIDES;
    const stepBob = Math.sin(stridePhase * 2) * STEP_BOB_AMPLITUDE * strideEnvelope;
    const stepSway = Math.sin(stridePhase) * STEP_SWAY_AMPLITUDE * strideEnvelope;
    const stepRoll = Math.sin(stridePhase) * STEP_ROLL_AMPLITUDE * strideEnvelope;
    const stepPitchDip = -0.022 * strideEnvelope;

    camPosition.addScaledVector(rightDir, stepSway);
    camPosition.y += stepBob;
    // Slight forward lean boost at mid-walk so spatial perspective opens up before settling
    camPosition.addScaledVector(forwardDir, strideEnvelope * 0.08);

    const sceneWalk = panorama.getWalkState?.();
    if (sceneWalk?.active && sceneWalk.progress > 0) {
      const wPos = applyWalkClearance(sceneWalk, walkOrigin.x, walkOrigin.z, 0.82);
      camPosition.x += wPos.x;
      camPosition.y += wPos.y;
      camPosition.z += wPos.z;
    }

    applyBackgroundParallax(approachProgress, stepBob, stepSway);

    camera.fov = vFovDeg;
    camera.aspect = aspect;
    camera.position.copy(camPosition);
    camera.rotation.set(pitch + stepPitchDip, -yaw, stepRoll);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    viewMat.copy(camera.matrixWorldInverse);

    screenWorldPos.copy(walkOrigin).add(localScreenOffset);
    screenCamPos.copy(screenWorldPos).applyMatrix4(viewMat);

    const inFront = -screenCamPos.z > 0.25;
    cssLayer.style.display = inFront ? 'block' : 'none';
    glRenderer.render(scene, camera);

    if (inFront) {
      cssLayer.style.perspective = `${fovPx}px`;
      const lambda = fovPx / -screenCamPos.z;
      const s = lambda * pixelToMeter;

      rightCam.set(Math.cos(kioskYaw), 0, Math.sin(kioskYaw)).transformDirection(viewMat);
      upCam.set(0, 1, 0).transformDirection(viewMat);
      normCam.set(-Math.sin(kioskYaw), 0, Math.cos(kioskYaw)).transformDirection(viewMat);

      const tx = lambda * screenCamPos.x;
      const ty = -lambda * screenCamPos.y;
      const m = [
        s * rightCam.x, -s * rightCam.y, s * rightCam.z, 0,
        -s * upCam.x, s * upCam.y, -s * upCam.z, 0,
        s * normCam.x, -s * normCam.y, s * normCam.z, 0,
        tx, ty, 0, 1,
      ];
      screenElement.style.transform = `translate(-50%, -50%) matrix3d(${m.join(',')})`;
    }
  }

  async function enterFocus() {
    if (activeScene !== SELF_CHECKOUT_KIOSK.sceneId) return;
    focused = true;
    tourRoot.dataset.kioskFocused = 'true';
    onFocusChange(true);
    animateApproach(1);
    const zoom = viewerContainer.clientWidth < 520
      ? SELF_CHECKOUT_KIOSK.mobileFocusZoom
      : SELF_CHECKOUT_KIOSK.focusZoom;
    await panorama.focusAt(SELF_CHECKOUT_KIOSK.focusPosition, zoom);
    renderFrame();
  }

  async function exitFocus(stepBackCamera = true) {
    if (!focused) return;
    focused = false;
    delete tourRoot.dataset.kioskFocused;
    onFocusChange(false);
    animateApproach(0);
    if (stepBackCamera && activeScene === SELF_CHECKOUT_KIOSK.sceneId) {
      await panorama.stepBack();
    }
    renderFrame();
  }

  const raycaster = new Raycaster();
  const pointer = new Vector2();

  function hitsKioskMesh(clientX: number, clientY: number): boolean {
    const rect = viewerContainer.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObjects(model.hitMeshes, false).length > 0;
  }

  viewerContainer.addEventListener('pointerdown', (event) => {
    if (activeScene !== SELF_CHECKOUT_KIOSK.sceneId || tourRoot.dataset.hideKiosk === 'true') return;
    const target = event.target as Element;
    if (target.closest('.kiosk-screen, aside, .gaia-float')) return;
    if (hitsKioskMesh(event.clientX, event.clientY)) {
      event.stopPropagation();
      event.preventDefault();
      if (!focused) void enterFocus();
    } else if (focused) {
      event.stopPropagation();
      event.preventDefault();
      void exitFocus(true);
    }
  }, { capture: true });

  for (const evt of ['mousedown', 'touchstart', 'wheel'] as const) {
    viewerContainer.addEventListener(evt, (event) => {
      if (activeScene !== SELF_CHECKOUT_KIOSK.sceneId || !focused) return;
      const target = event.target as Element;
      if (!target.closest('.kiosk-screen, aside, .gaia-float')) {
        event.stopPropagation();
      }
    }, { capture: true, passive: true });
  }

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && focused) {
      event.preventDefault();
      void exitFocus(true);
    }
  });

  const offRender = panorama.onRender(renderFrame);
  // Pre-compile WebGL shaders & upload kiosk geometry on initialization
  glRenderer.compile(scene, camera);

  return {
    setScene(id: SceneId) {
      activeScene = id;
      const visible = id === SELF_CHECKOUT_KIOSK.sceneId && tourRoot.dataset.hideKiosk !== 'true';
      stage.hidden = !visible;
      if (!visible) {
        delete screenElement.dataset.power;
        approachProgress = 0;
        approachRaw = 0;
        if (id !== 'punto-3') applyBackgroundParallax(0, 0, 0);
        if (focused) void exitFocus(false);
      } else {
        delete screenElement.dataset.power;
        renderFrame();
      }
    },
    setTransitioning(transitioning: boolean) {
      if (transitioning) {
        if (focused) {
          focused = false;
          delete tourRoot.dataset.kioskFocused;
          onFocusChange(false);
          animateApproach(0);
        }
        renderFrame();
      } else {
        delete screenElement.dataset.power;
        renderFrame();
      }
    },
    enterFocus,
    exitFocus,
    isFocused: () => focused,
    setLedState: (state: KioskLedState) => { model.setLedState(state); renderFrame(); },
    setCardReaderActive: (active: boolean) => { model.setCardReaderActive(active); renderFrame(); },
    setReceiptVisible: (visible: boolean) => { model.setReceiptVisible(visible); renderFrame(); },
    dispose() {
      window.cancelAnimationFrame(approachFrame);
      offRender();
      model.dispose();
      glRenderer.dispose();
      stage.remove();
    },
  };
}
