import {
  CanvasTexture,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene as ThreeScene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { UniQaCategoryId } from '../chat/uni-qa-data';
import { formatUsd, type CartStore } from '../tour/cart-store';
import type {
  ExperienceConfig,
  Scene,
  SceneCategory,
  SceneId,
  ScenePoint,
  SceneProduct,
} from '../tour/manifest';
import { resolveRouteGuideStep } from '../ui/route-guide';
import type { OverlaySettingKey, OverlaySettingsState } from '../ui/settings';
import { resolveUniversalZoneName } from '../ui/universal-brand';
import { parseAngleRad } from '../viewer/hotspot-perspective';
import { createVrAssetCache } from './vr-assets';
import { getVrPointerSlopPx, observeVrCapabilities, type VrSupportMode } from './vr-capabilities';
import { createVrControllers, type VrInteractiveTarget } from './vr-controllers';
import {
  AGENT_BASE_H,
  AGENT_CANVAS_H,
  AGENT_CANVAS_W,
  BRAND_CANVAS_H,
  BRAND_CANVAS_W,
  CARD_CANVAS_H,
  CARD_CANVAS_W,
  LOC_CANVAS_H,
  LOC_CANVAS_W,
  PANEL_CANVAS_H,
  PANEL_CANVAS_W,
  renderVrAgentFloatCanvas,
  renderVrBrandCanvas,
  renderVrLocationHudCanvas,
  renderVrMainPanelCanvas,
  renderVrTourCardCanvas,
} from './vr-panel-renderer';
import {
  GAIA_VR_SLIDES,
  type VrChatMessage,
  type VrHitRegion,
  type VrPanelActions,
  type VrPanelState,
  type VrPanelTab,
  type VrQuizProgress,
  type VrVolumeSliderBounds,
} from './vr-panel-types';
import { createVrPanoramaSphere } from './vr-panorama-sphere';
import { createVrTransition } from './vr-transition';
import { createVrWorldNodes } from './vr-world-nodes';

export interface VrStageOptions {
  tourRoot: HTMLElement;
  viewerContainer: HTMLElement;
  vrButton: HTMLButtonElement;
  vrButtonLabel: HTMLElement;
  cartStore: CartStore;
  panoramaPath: (id: SceneId) => string;
  getExperience: () => ExperienceConfig;
  getScenes: () => readonly Scene[];
  getActiveSceneIndex: () => number;
  getVisitorName: () => string;
  getGuidedTargetId: () => SceneId | null;
  getOverlaySettings: () => OverlaySettingsState;
  getCameraYawPitch: () => { yaw: number; pitch: number; vFovDeg?: number };
  getVolumeState: () => { volume: number; muted: boolean };
  getVoiceStatus: () => 'idle' | 'loading' | 'playing';
  askGaiaQuestion: (question: string) => string;
  onNavigateScene: (id: SceneId) => Promise<boolean>;
  onGuideToScene: (id: SceneId | null) => void;
  onSyncExitView: (yaw: number, pitch: number) => void;
  onPlayPointVoice: (point: ScenePoint) => void;
  onStopVoice: () => void;
  onSetMuted: (muted: boolean) => void;
  onSetVolume: (volume: number) => void;
  onToggleSetting: (key: OverlaySettingKey) => void;
  onToggleCleanView: () => void;
  onResetSettings: () => void;
  onMediaDuckChange: (playing: boolean) => void;
  onBeforeEnterVr?: () => void;
}

// World-space dimensions matching PC desktop HUD proportions at ~1.34m focal distance
const BRAND_W_M = 0.36;
const BRAND_H_M = BRAND_W_M * (BRAND_CANVAS_H / BRAND_CANVAS_W);

const LOC_W_M = 0.68;
const LOC_H_M = LOC_W_M * (LOC_CANVAS_H / LOC_CANVAS_W);

const AGENT_W_M = 0.42;
const AGENT_H_M = AGENT_W_M * (AGENT_CANVAS_H / AGENT_CANVAS_W);
const AGENT_Y_SHIFT_M = ((AGENT_CANVAS_H - AGENT_BASE_H) * 0.5) * (AGENT_W_M / AGENT_CANVAS_W);

const VOLUME_HOVER_CLOSE_MS = 650;
const VOLUME_INTERACT_CLOSE_MS = 1100;

const CARD_W_M = 0.52;
const CARD_H_M = CARD_W_M * (CARD_CANVAS_H / CARD_CANVAS_W);

const PANEL_W_M = 0.69;
const PANEL_H_M = PANEL_W_M * (PANEL_CANVAS_H / PANEL_CANVAS_W);

function normalizeAngleRad(a: number): number {
  let r = ((a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (r < -Math.PI) r += Math.PI * 2;
  return r;
}

const HUD_DPR = 2;

function makeHudCanvasPlane(
  wPx: number,
  hPx: number,
  wM: number,
  hM: number,
  order: number,
  anisotropy = 8,
) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(wPx * HUD_DPR);
  canvas.height = Math.round(hPx * HUD_DPR);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(HUD_DPR, 0, 0, HUD_DPR, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  const mat = new MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new Mesh(new PlaneGeometry(wM, hM), mat);
  mesh.renderOrder = order;
  return { canvas, ctx, tex, mat, mesh };
}

export function createVrStage(options: VrStageOptions) {
  const {
    tourRoot,
    viewerContainer,
    vrButton,
    vrButtonLabel,
    cartStore,
    panoramaPath,
  } = options;

  let supportMode: VrSupportMode = 'checking';
  let activeSession: XRSession | null = null;
  let simulatorActive = false;
  let stereoSplit = false;
  let entering = false;
  let exiting = false;
  let transitioningScene = false;
  let simBaseFov = 72;
  let presenceAnim: 'idle' | 'entering' | 'exiting' = 'idle';
  let presenceElapsedSec = 0;

  const vrTransition = createVrTransition(tourRoot);

  const stageOverlay = document.createElement('div');
  stageOverlay.className = 'vr-stage-overlay';
  stageOverlay.hidden = true;
  tourRoot.append(stageOverlay);

  const renderer = new WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5));
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local');
  if (typeof renderer.xr.setFramebufferScaleFactor === 'function') {
    renderer.xr.setFramebufferScaleFactor(1.25);
  }
  const hudAnisotropy = Math.min(16, Math.max(4, renderer.capabilities.getMaxAnisotropy()));
  renderer.domElement.className = 'vr-webgl-canvas';
  stageOverlay.prepend(renderer.domElement);

  const scene3d = new ThreeScene();
  const playerRig = new Group();
  playerRig.name = 'VrPlayerRig';
  playerRig.rotation.order = 'YXZ';
  const camera = new PerspectiveCamera(74, 1, 0.05, 110);
  camera.rotation.order = 'YXZ';
  playerRig.add(camera);
  scene3d.add(playerRig);

  const panoSphere = createVrPanoramaSphere(renderer, panoramaPath);
  camera.add(panoSphere.comfortFadeMesh);
  scene3d.add(panoSphere.sphereMesh, panoSphere.outgoingSphereMesh);

  // PC-Identical Spatial HUD Rig:
  // Top-left brand, bottom-left location+exit, top-right floating Uni, and Uni's portrait window/card below her
  const hudRig = new Group();
  hudRig.name = 'VrSpatialHudRig';
  scene3d.add(hudRig);

  const brandPlane = makeHudCanvasPlane(BRAND_CANVAS_W, BRAND_CANVAS_H, BRAND_W_M, BRAND_H_M, 495, hudAnisotropy);
  brandPlane.mesh.position.set(-0.56, 0.55, -1.38);
  brandPlane.mesh.rotation.y = 0.16;
  hudRig.add(brandPlane.mesh);

  const locPlane = makeHudCanvasPlane(LOC_CANVAS_W, LOC_CANVAS_H, LOC_W_M, LOC_H_M, 500, hudAnisotropy);
  locPlane.mesh.position.set(-0.42, -0.50, -1.35);
  locPlane.mesh.rotation.y = 0.14;
  hudRig.add(locPlane.mesh);

  const agentPlane = makeHudCanvasPlane(AGENT_CANVAS_W, AGENT_CANVAS_H, AGENT_W_M, AGENT_H_M, 510, hudAnisotropy);
  agentPlane.mesh.position.set(0.47, 0.34 - AGENT_Y_SHIFT_M, -1.33);
  agentPlane.mesh.rotation.y = -0.18;
  hudRig.add(agentPlane.mesh);

  const cardPlane = makeHudCanvasPlane(CARD_CANVAS_W, CARD_CANVAS_H, CARD_W_M, CARD_H_M, 506, hudAnisotropy);
  cardPlane.mesh.position.set(0.46, 0.06, -1.31);
  cardPlane.mesh.rotation.y = -0.18;
  cardPlane.mesh.visible = false;
  hudRig.add(cardPlane.mesh);

  const panelPlane = makeHudCanvasPlane(PANEL_CANVAS_W, PANEL_CANVAS_H, PANEL_W_M, PANEL_H_M, 508, hudAnisotropy);
  panelPlane.mesh.position.set(0.41, -0.02, -1.30);
  panelPlane.mesh.rotation.y = -0.18;
  panelPlane.mesh.visible = false;
  hudRig.add(panelPlane.mesh);

  let panelOpen = false;
  let panelMorph = 0; // 0 = closed inside Uni, 1 = fully morphed open below Uni
  let cardMorph = 0;
  let agentYCurrent = 0.34 - AGENT_Y_SHIFT_M;
  let volumePopoverOpen = false;
  let volumePopoverMorph = 0;
  let volumePointerInside = false;
  let volumeSliderDragging = false;
  let volumeCloseTimer = 0;
  let agentSliderBounds: VrVolumeSliderBounds | null = null;
  let activeTab: VrPanelTab = 'map';
  let selectedCategoryId: string | null = null;
  let pointPickerOpen = false;
  let productSubView: 'catalog' | 'cart' = 'catalog';
  let activeGalleryItemId: string | null = null;
  let qaCategory: UniQaCategoryId = 'all';
  let expandedQaId: string | null = 'ubicacion-actual';
  let gaiaChatHistory: VrChatMessage[] = [
    {
      author: 'Gaia',
      text: 'En este recorrido puedes explorar las piezas en 3D, revisar precios en USD o pagar en el Tótem de Autopago.',
      isBot: true,
    },
  ];
  let scrollY = 0;
  let maxScrollY = 0;
  let cardScrollY = 0;
  let maxCardScrollY = 0;
  let cardUsedHeightPx = CARD_CANVAS_H;
  let activePoint: ScenePoint | null = null;
  let narratingPoint: ScenePoint | null = null;
  let activeProduct: SceneProduct | null = null;
  let activeSlideIndex: number | null = null;
  let checkoutConfirmMessage: string | null = null;
  let lastPaidOrderCode: string | null = null;
  const quizStateByPoint = new Map<ScenePoint, VrQuizProgress>();

  let locHits: VrHitRegion[] = [];
  let agentHits: VrHitRegion[] = [];
  let cardHits: VrHitRegion[] = [];
  let panelHits: VrHitRegion[] = [];

  let hoveredLocId: string | null = null;
  let hoveredAgentId: string | null = null;
  let hoveredCardId: string | null = null;
  let hoveredPanelId: string | null = null;

  let uiDirty = true;
  let agentFloatTimeSec = 0;
  let hudTargetYaw = 0;
  let hudYawInitialized = false;
  let panAnimToken = 0;
  let lastFocusedPrePitch = 0;

  const tempCamPos = new Vector3();
  const tempCamDir = new Vector3();
  const tempRotMat = new Matrix4();

  function markUiDirty() {
    uiDirty = true;
  }

  function clearVolumeCloseTimer() {
    if (volumeCloseTimer) {
      window.clearTimeout(volumeCloseTimer);
      volumeCloseTimer = 0;
    }
  }

  function closeVolumePopover(immediate = false) {
    clearVolumeCloseTimer();
    volumePointerInside = false;
    volumeSliderDragging = false;
    if (volumePopoverOpen || (immediate && volumePopoverMorph > 0)) {
      volumePopoverOpen = false;
      if (immediate) volumePopoverMorph = 0;
      markUiDirty();
    }
  }

  function scheduleVolumeClose(delayMs: number) {
    clearVolumeCloseTimer();
    if (volumeSliderDragging) return;
    volumeCloseTimer = window.setTimeout(() => {
      volumeCloseTimer = 0;
      if (!volumePointerInside && !volumeSliderDragging) {
        volumePopoverOpen = false;
        markUiDirty();
      }
    }, delayMs);
  }

  function isVolumeHoverId(id: string | null): boolean {
    return id === 'agent-audio' || id === 'agent-volume-popover' || id === 'agent-volume-slider';
  }

  function applyVolumeFromUv(uv: Vector2 | null) {
    if (!uv || !agentSliderBounds) return;
    const px = uv.x * AGENT_CANVAS_W;
    const span = Math.max(1, agentSliderBounds.maxX - agentSliderBounds.minX);
    const ratio = Math.max(0, Math.min(1, (px - agentSliderBounds.minX) / span));
    const nextVol = Math.round(ratio * 100) / 100;
    options.onSetVolume(nextVol);
    markUiDirty();
  }

  const assetCache = createVrAssetCache(() => {
    markUiDirty();
  });

  function getActiveViewerCamera() {
    if (renderer.xr.isPresenting) {
      const xrCam = renderer.xr.getCamera();
      playerRig.updateMatrixWorld(true);
      if (xrCam.parent === null) {
        xrCam.matrixWorld.multiplyMatrices(playerRig.matrixWorld, xrCam.matrix);
      }
      return xrCam;
    }
    camera.updateMatrixWorld(true);
    return camera;
  }

  function extractCameraForward(cam: { matrixWorld: Matrix4 }, out: Vector3): Vector3 {
    tempRotMat.identity().extractRotation(cam.matrixWorld);
    return out.set(0, 0, -1).applyMatrix4(tempRotMat).normalize();
  }

  function computeCurrentGazeYaw(): number {
    const cam = getActiveViewerCamera();
    extractCameraForward(cam, tempCamDir);
    return Math.atan2(tempCamDir.x, -tempCamDir.z);
  }

  function recenterHudToGaze(immediate = false) {
    const gazeYaw = computeCurrentGazeYaw();
    hudTargetYaw = -gazeYaw;
    if (immediate || !hudYawInitialized || !options.getOverlaySettings().smoothMotion) {
      hudRig.rotation.y = hudTargetYaw;
      hudYawInitialized = true;
    }
  }

  function alignPlayerToPanoramaYaw(targetPanoYaw: number, targetPanoPitch = 0) {
    if (renderer.xr.isPresenting) {
      const xrCam = renderer.xr.getCamera();
      tempCamDir.set(0, 0, -1).applyQuaternion(xrCam.quaternion);
      const localHeadYaw = Math.atan2(tempCamDir.x, -tempCamDir.z);
      playerRig.rotation.x = 0;
      playerRig.rotation.y = -targetPanoYaw - localHeadYaw;
    } else {
      playerRig.rotation.set(0, 0, 0);
      simYaw = targetPanoYaw;
      simPitch = Math.max(-1.2, Math.min(1.2, targetPanoPitch));
      camera.rotation.set(simPitch, -simYaw, 0);
    }
    recenterHudToGaze(true);
  }

  function panSimulatorToward(targetYaw: number, targetPitch: number, durationMs = 460) {
    if (renderer.xr.isPresenting) return;
    const token = ++panAnimToken;
    const smooth = options.getOverlaySettings().smoothMotion;
    const clampedPitch = Math.max(-1.15, Math.min(1.15, targetPitch));
    if (!smooth || durationMs <= 0) {
      simYaw = normalizeAngleRad(targetYaw);
      simPitch = clampedPitch;
      camera.rotation.set(simPitch, -simYaw, 0);
      camera.updateMatrixWorld(true);
      recenterHudToGaze(false);
      return;
    }
    const startYaw = simYaw;
    const startPitch = simPitch;
    const deltaYaw = normalizeAngleRad(targetYaw - startYaw);
    const startMs = performance.now();
    const tick = (now: number) => {
      if (token !== panAnimToken || !isActive() || renderer.xr.isPresenting || simPointerDown) {
        return;
      }
      const rawT = Math.min(1, (now - startMs) / durationMs);
      const eased = easeInOutCubic(rawT);
      simYaw = normalizeAngleRad(startYaw + deltaYaw * eased);
      simPitch = startPitch + (clampedPitch - startPitch) * eased;
      camera.rotation.set(simPitch, -simYaw, 0);
      camera.updateMatrixWorld(true);
      recenterHudToGaze(false);
      if (rawT < 1) {
        window.requestAnimationFrame(tick);
      }
    };
    window.requestAnimationFrame(tick);
  }

  function panViewToward(targetYaw: number, targetPitch: number, durationMs = 550) {
    if (!renderer.xr.isPresenting) {
      panSimulatorToward(targetYaw, targetPitch, durationMs);
      return;
    }
    const token = ++panAnimToken;
    const smooth = options.getOverlaySettings().smoothMotion;
    const xrCam = renderer.xr.getCamera();
    tempCamDir.set(0, 0, -1).applyQuaternion(xrCam.quaternion);
    const localHeadYaw = Math.atan2(tempCamDir.x, -tempCamDir.z);
    const desiredRigY = normalizeAngleRad(-targetYaw - localHeadYaw);

    if (!smooth || durationMs <= 0) {
      playerRig.rotation.y = desiredRigY;
      playerRig.updateMatrixWorld(true);
      recenterHudToGaze(false);
      return;
    }
    const startRigY = playerRig.rotation.y;
    const deltaRigY = normalizeAngleRad(desiredRigY - startRigY);
    const startMs = performance.now();
    const tick = (now: number) => {
      if (token !== panAnimToken || !isActive() || !renderer.xr.isPresenting) {
        return;
      }
      const rawT = Math.min(1, (now - startMs) / durationMs);
      const eased = easeInOutCubic(rawT);
      playerRig.rotation.y = normalizeAngleRad(startRigY + deltaRigY * eased);
      playerRig.updateMatrixWorld(true);
      recenterHudToGaze(false);
      if (rawT < 1) {
        window.requestAnimationFrame(tick);
      }
    };
    window.requestAnimationFrame(tick);
  }

  function applyGuidedRouteAndPan(targetSceneId: SceneId) {
    const prevGuided = options.getGuidedTargetId();
    options.onGuideToScene(targetSceneId);
    if (options.getGuidedTargetId() === prevGuided) {
      rebuildWorldNodes();
    }
    const allScenes = options.getScenes();
    const curScene = allScenes[options.getActiveSceneIndex()] ?? allScenes[0];
    const step = resolveRouteGuideStep(curScene.id, targetSceneId, allScenes);
    if (step && !renderer.xr.isPresenting) {
      const stepYaw = parseAngleRad(step.linkPosition.yaw);
      const stepPitch = parseAngleRad(step.linkPosition.pitch);
      const aimPitch = simPitch * 0.35 + Math.max(-0.24, Math.min(0.05, stepPitch * 0.45)) * 0.65;
      panSimulatorToward(stepYaw, aimPitch, 480);
    }
  }

  function pointAtInVr(pt: ScenePoint, preserveAudio = false, shouldPan = true) {
    closeVolumePopover(true);
    pointPickerOpen = false;
    if (pt.screenId) {
      panelOpen = false;
      activePoint = null;
      worldNodes.setActivePoint(null);
      markUiDirty();
      worldNodes.focusScreen(pt.screenId);
      if (renderer.xr.isPresenting) {
        panViewToward(parseAngleRad(pt.position.yaw), parseAngleRad(pt.position.pitch), 520);
      }
      return;
    }
    worldNodes.unfocusScreen();
    panelOpen = false;
    activePoint = pt;
    worldNodes.setActivePoint(pt);
    cardScrollY = 0;
    if (!preserveAudio) {
      if (pt.audioSrc) {
        worldNodes.pauseAllMedia();
        options.onMediaDuckChange(false);
        narratingPoint = pt;
        options.onPlayPointVoice(pt);
      } else {
        options.onStopVoice();
      }
    }
    if (shouldPan) {
      panViewToward(parseAngleRad(pt.position.yaw), parseAngleRad(pt.position.pitch), 550);
    }
    markUiDirty();
  }

  function openGaiaDetailTab(opts: { product?: SceneProduct | null; presentation?: boolean }) {
    closeVolumePopover(true);
    worldNodes.unfocusScreen();
    activePoint = null;
    activeProduct = opts.product ?? null;
    activeSlideIndex = opts.presentation ? (activeSlideIndex ?? 0) : null;
    checkoutConfirmMessage = null;
    panelOpen = true;
    activeTab = 'card';
    scrollY = 0;
    markUiDirty();
  }

  const worldNodes = createVrWorldNodes({
    assetCache,
    onPosterTextureReady: () => {
      markUiDirty();
    },
    onNavigateScene: (id) => {
      void navigateToSceneInVr(id);
    },
    onGuideToScene: (id) => {
      panelOpen = false;
      activePoint = null;
      applyGuidedRouteAndPan(id);
      markUiDirty();
    },
    onSelectPoint: (pt) => {
      if (pt.screenId) {
        worldNodes.interactWithScreen(pt.screenId);
        return;
      }
      pointAtInVr(pt);
    },
    onSelectProduct: (prod) => {
      options.onStopVoice();
      openGaiaDetailTab({ product: prod });
    },
    onScreenFocusChange: (focused) => {
      if (focused) {
        panelOpen = false;
        activePoint = null;
        options.onStopVoice();
        if (!renderer.xr.isPresenting) {
          lastFocusedPrePitch = simPitch;
          panSimulatorToward(
            parseAngleRad(focused.position.yaw),
            parseAngleRad(focused.position.pitch),
            520,
          );
        }
      } else if (!renderer.xr.isPresenting && !exiting) {
        panSimulatorToward(simYaw, lastFocusedPrePitch * 0.35, 380);
      }
      markUiDirty();
    },
    onMediaPlayChange: (playing) => {
      if (playing) options.onStopVoice();
      options.onMediaDuckChange(playing);
      markUiDirty();
    },
    onOpenGaiaKiosk: () => {
      activePoint = null;
      panelOpen = true;
      activeTab = 'products';
      productSubView = 'cart';
      scrollY = 0;
      markUiDirty();
    },
    onOpenGaiaPresentation: () => {
      openGaiaDetailTab({ presentation: true });
      syncTotemVisuals();
    },
  });
  scene3d.add(worldNodes.root);

  function syncTotemVisuals() {
    const totals = cartStore.getTotals();
    worldNodes.syncGaiaTotemState({
      itemCount: totals.itemCount,
      totalUsd: totals.total,
      paidOrderCode: lastPaidOrderCode,
      slideIndex: activeSlideIndex ?? 0,
    });
  }

  function easeInOutCubic(t: number): number {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function animateVrWalkApproach(targetYawRad: number, durationMs = 430): Promise<{ walkX: number; walkZ: number }> {
    const startYaw = simYaw;
    const startPitch = simPitch;
    const targetPitch = startPitch * 0.45;
    const deltaYaw = normalizeAngleRad(targetYawRad - startYaw);
    const dirX = Math.sin(targetYawRad);
    const dirZ = -Math.cos(targetYawRad);
    const nodeWalkDist = 2.35;
    const sphereWalkDist = 3.5;
    const startMs = performance.now();

    return new Promise((resolve) => {
      const step = (now: number) => {
        if (!isActive()) {
          worldNodes.setWalkOffset(0, 0, 0, 0);
          panoSphere.setWalkOffset(0, 0);
          camera.fov = simBaseFov;
          camera.updateProjectionMatrix();
          resolve({ walkX: 0, walkZ: 0 });
          return;
        }
        const rawT = Math.min(1, (now - startMs) / durationMs);
        const eased = easeInOutCubic(rawT);

        if (!renderer.xr.isPresenting) {
          simYaw = normalizeAngleRad(startYaw + deltaYaw * eased);
          simPitch = startPitch + (targetPitch - startPitch) * eased;
          camera.rotation.set(simPitch, -simYaw, 0);
          camera.fov = simBaseFov - 10 * eased;
          camera.updateProjectionMatrix();
        }

        const curNodeWalkX = dirX * nodeWalkDist * eased;
        const curNodeWalkZ = dirZ * nodeWalkDist * eased;
        const curSphereWalkX = dirX * sphereWalkDist * eased;
        const curSphereWalkZ = dirZ * sphereWalkDist * eased;
        worldNodes.setWalkOffset(curNodeWalkX, curNodeWalkZ, curSphereWalkX, curSphereWalkZ);
        panoSphere.setWalkOffset(curSphereWalkX, curSphereWalkZ);

        if (rawT < 1) {
          window.requestAnimationFrame(step);
        } else {
          resolve({ walkX: dirX * sphereWalkDist, walkZ: dirZ * sphereWalkDist });
        }
      };
      window.requestAnimationFrame(step);
    });
  }

  async function navigateToSceneInVr(targetId: SceneId) {
    if (transitioningScene) return;
    const allScenes = options.getScenes();
    const fromScene = allScenes[options.getActiveSceneIndex()];
    if (fromScene?.id === targetId) return;

    transitioningScene = true;
    let walkResult = { walkX: 0, walkZ: 0 };
    try {
      const link = fromScene?.links.find((l) => l.nodeId === targetId);
      const smooth = options.getOverlaySettings().smoothMotion;
      worldNodes.unfocusScreen();
      worldNodes.pauseAllMedia();
      options.onMediaDuckChange(false);

      // Preload target preview & front-facing 6K tiles in parallel with the 3D directional walk-in
      const targetLinkYaw = link ? link.arrivalYaw : computeCurrentGazeYaw();
      const previewPreload = Promise.race([
        panoSphere.preloadScenePreview(targetId, options.getExperience().tileLevels, targetLinkYaw),
        new Promise<void>((r) => window.setTimeout(r, 950)),
      ]);

      if (smooth && link) {
        const linkYaw = parseAngleRad(link.position.yaw);
        const [walked] = await Promise.all([
          animateVrWalkApproach(linkYaw, 430),
          previewPreload,
        ]);
        walkResult = walked;
      } else {
        await previewPreload;
      }

      const oldGazeYaw = computeCurrentGazeYaw();
      const moved = await options.onNavigateScene(targetId);
      worldNodes.setWalkOffset(0, 0, 0, 0);
      camera.fov = simBaseFov;
      camera.updateProjectionMatrix();

      if (!moved) {
        panoSphere.setWalkOffset(0, 0);
        return;
      }

      if (link) {
        alignPlayerToPanoramaYaw(link.arrivalYaw);
      }
      const newGazeYaw = computeCurrentGazeYaw();
      const gazeDelta = normalizeAngleRad(newGazeYaw - oldGazeYaw);

      panoSphere.beginCrossfade(
        gazeDelta,
        walkResult.walkX,
        walkResult.walkZ,
        smooth ? 0.58 : 0.24,
      );
      syncSceneToVr(false);
      if (smooth) {
        worldNodes.triggerEntranceReveal();
      }
    } finally {
      worldNodes.setWalkOffset(0, 0, 0, 0);
      camera.fov = simBaseFov;
      camera.updateProjectionMatrix();
      transitioningScene = false;
    }
  }

  function resolveStepSceneId(delta: -1 | 1): SceneId | null {
    const exp = options.getExperience();
    const allScenes = options.getScenes();
    const curId = allScenes[options.getActiveSceneIndex()]?.id;
    const cat = exp.categories?.find((c) => c.id === selectedCategoryId);
    if (cat) {
      const idx = cat.sceneIds.indexOf(curId);
      if (idx === -1) return cat.sceneIds[0] ?? null;
      return cat.sceneIds[idx + delta] ?? null;
    }
    const nextIdx = options.getActiveSceneIndex() + delta;
    return allScenes[nextIdx]?.id ?? null;
  }

  const panelActions: VrPanelActions = {
    // Exact PC behavior of clicking Uni's orbital avatar (#gaia-heart-button)
    onClickAgentOrbit() {
      closeVolumePopover(true);
      if (panelOpen) {
        panelOpen = false;
        pointPickerOpen = false;
        markUiDirty();
        return;
      }
      if (activePoint) {
        activePoint = null;
        worldNodes.setActivePoint(null);
        markUiDirty();
        return;
      }
      if (narratingPoint && options.getVoiceStatus() !== 'idle') {
        pointAtInVr(narratingPoint, true, false);
        return;
      }
      worldNodes.unfocusScreen();
      panelOpen = true;
      pointPickerOpen = false;
      if (activeTab === 'card' && !activeProduct && activeSlideIndex === null) {
        activeTab = 'map';
      }
      markUiDirty();
    },
    // Exact PC behavior of clicking "Preguntar a Uni" (#gaia-button) -> opens directly on Chat con Uni!
    onClickAskAgent() {
      closeVolumePopover(true);
      worldNodes.unfocusScreen();
      activePoint = null;
      worldNodes.setActivePoint(null);
      pointPickerOpen = false;
      panelOpen = true;
      activeTab = 'qa';
      scrollY = 0;
      markUiDirty();
    },
    onClosePanel() {
      panelOpen = false;
      pointPickerOpen = false;
      markUiDirty();
    },
    onDismissTourCard() {
      activePoint = null;
      worldNodes.setActivePoint(null);
      markUiDirty();
    },
    onSelectTab(tab) {
      activeTab = tab;
      pointPickerOpen = false;
      scrollY = 0;
      checkoutConfirmMessage = null;
      markUiDirty();
    },
    onSelectCategory(cat: SceneCategory | null) {
      selectedCategoryId = cat?.id ?? null;
      pointPickerOpen = false;
      scrollY = 0;
      markUiDirty();
    },
    onTogglePointPicker() {
      pointPickerOpen = !pointPickerOpen;
      markUiDirty();
    },
    onNavigateScene(sceneId) {
      panelOpen = false;
      activePoint = null;
      markUiDirty();
      void navigateToSceneInVr(sceneId);
    },
    onGuideToScene(sceneId) {
      panelOpen = false;
      activePoint = null;
      applyGuidedRouteAndPan(sceneId);
      markUiDirty();
    },
    onCancelGuide() {
      options.onGuideToScene(null);
      rebuildWorldNodes();
      markUiDirty();
    },
    onPrevScene() {
      const prev = resolveStepSceneId(-1);
      if (prev) void navigateToSceneInVr(prev);
    },
    onNextScene() {
      const next = resolveStepSceneId(1);
      if (next) void navigateToSceneInVr(next);
    },
    onSelectPoint(point) {
      pointAtInVr(point);
    },
    onSelectProduct(product) {
      openGaiaDetailTab({ product });
    },
    onSetProductSubView(view) {
      productSubView = view;
      scrollY = 0;
      markUiDirty();
    },
    onAddToCart(product) {
      const curScene = options.getScenes()[options.getActiveSceneIndex()];
      lastPaidOrderCode = null;
      cartStore.updateQuantity(product, curScene?.name ?? '', 1);
      checkoutConfirmMessage = `${product.label} agregado al carrito.`;
      syncTotemVisuals();
      markUiDirty();
    },
    onAdjustCartQty(product, sceneName, delta) {
      lastPaidOrderCode = null;
      cartStore.updateQuantity(product, sceneName, delta);
      syncTotemVisuals();
      markUiDirty();
    },
    onQuickCheckout() {
      const totals = cartStore.getTotals();
      if (totals.itemCount <= 0) return;
      const code = `GW-${Math.floor(100000 + Math.random() * 900000)}`;
      const paidTotal = formatUsd(totals.total);
      lastPaidOrderCode = code;
      cartStore.clear();
      checkoutConfirmMessage = `Orden ${code} (${paidTotal}). Ticket en Tótem 3D.`;
      syncTotemVisuals();
      markUiDirty();
    },
    onClearCart() {
      lastPaidOrderCode = null;
      cartStore.clear();
      checkoutConfirmMessage = null;
      syncTotemVisuals();
      markUiDirty();
    },
    onOpenGalleryItem(id) {
      activeGalleryItemId = id;
      scrollY = 0;
      markUiDirty();
    },
    onQuizChoose(point, qIndex, optIndex) {
      const cur = quizStateByPoint.get(point) ?? { selected: [-1, -1] as [number, number], submitted: false };
      if (cur.submitted) return;
      const nextSel: [number, number] = [cur.selected[0], cur.selected[1]];
      nextSel[qIndex] = optIndex;
      quizStateByPoint.set(point, { selected: nextSel, submitted: false });
      markUiDirty();
    },
    onQuizSubmit(point) {
      const cur = quizStateByPoint.get(point);
      if (!cur || cur.selected[0] < 0 || cur.selected[1] < 0) return;
      quizStateByPoint.set(point, { ...cur, submitted: true });
      markUiDirty();
    },
    onToggleVoice(point) {
      if (options.getVoiceStatus() !== 'idle') {
        options.onStopVoice();
      } else if (point?.audioSrc) {
        worldNodes.pauseAllMedia();
        options.onMediaDuckChange(false);
        narratingPoint = point;
        options.onPlayPointVoice(point);
      }
      markUiDirty();
    },
    onToggleMute() {
      const { muted, volume } = options.getVolumeState();
      options.onSetMuted(!(muted || volume <= 0));
      markUiDirty();
    },
    onSetVolume(nextVolume) {
      const clamped = Math.max(0, Math.min(1, Math.round(nextVolume * 100) / 100));
      options.onSetVolume(clamped);
      markUiDirty();
    },
    onAdjustVolume(delta) {
      const { volume, muted } = options.getVolumeState();
      const base = muted ? 0 : volume;
      const next = Math.max(0, Math.min(1, Math.round((base + delta) * 100) / 100));
      options.onSetVolume(next);
      markUiDirty();
    },
    onSelectQaCategory(cat) {
      qaCategory = cat;
      scrollY = 0;
      markUiDirty();
    },
    onToggleQaItem(id) {
      expandedQaId = expandedQaId === id ? null : id;
      markUiDirty();
    },
    onAskGaiaPreset(question) {
      const answer = options.askGaiaQuestion(question);
      const userAuthor = options.getVisitorName() || 'Tú';
      gaiaChatHistory = [
        ...gaiaChatHistory.slice(-4),
        { author: userAuthor, text: question, isBot: false },
        { author: options.getExperience().agentName, text: answer, isBot: true },
      ];
      markUiDirty();
    },
    onToggleSetting(key) {
      options.onToggleSetting(key);
      rebuildWorldNodes();
      markUiDirty();
    },
    onToggleCleanView() {
      options.onToggleCleanView();
      rebuildWorldNodes();
      markUiDirty();
    },
    onResetSettings() {
      options.onResetSettings();
      rebuildWorldNodes();
      markUiDirty();
    },
    onTogglePresenter() {
      options.onStopVoice();
      const playing = worldNodes.togglePresenterPlayback();
      options.onMediaDuckChange(playing);
      markUiDirty();
    },
    onSlideStep(delta) {
      const cur = activeSlideIndex ?? 0;
      activeSlideIndex = (cur + delta + GAIA_VR_SLIDES.length) % GAIA_VR_SLIDES.length;
      syncTotemVisuals();
      markUiDirty();
    },
    onScroll(deltaPx) {
      if (panelOpen && maxScrollY > 0) {
        const clamped = Math.max(0, Math.min(maxScrollY, scrollY + deltaPx));
        if (Math.abs(clamped - scrollY) > 0.5) {
          scrollY = clamped;
          markUiDirty();
        }
      } else if (activePoint && maxCardScrollY > 0) {
        panelActions.onScrollCard(deltaPx);
      }
    },
    onScrollCard(deltaPx) {
      if (!activePoint || maxCardScrollY <= 0) return;
      const clamped = Math.max(0, Math.min(maxCardScrollY, cardScrollY + deltaPx));
      if (Math.abs(clamped - cardScrollY) > 0.5) {
        cardScrollY = clamped;
        markUiDirty();
      }
    },
    onToggleStereo() {
      if (renderer.xr.isPresenting) return;
      stereoSplit = !stereoSplit;
      markUiDirty();
    },
    onExitVr() {
      void exitVr();
    },
  };

  function findHitAtUv(
    hits: readonly VrHitRegion[],
    uv: Vector2 | null,
    canvasW: number,
    canvasH: number,
  ): VrHitRegion | null {
    if (!uv) return null;
    const px = uv.x * canvasW;
    const py = (1 - uv.y) * canvasH;
    for (let i = hits.length - 1; i >= 0; i--) {
      const r = hits[i];
      if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
        return r;
      }
    }
    return null;
  }

  const eyeLeftCam = new PerspectiveCamera(78, 1, 0.05, 110);
  const eyeRightCam = new PerspectiveCamera(78, 1, 0.05, 110);

  const locTarget: VrInteractiveTarget = {
    id: 'vr-hud-location',
    object: locPlane.mesh,
    isPanel: true,
    panelWidthM: LOC_W_M,
    panelHeightM: LOC_H_M,
    canInteractAt(uv) {
      return findHitAtUv(locHits, uv, LOC_CANVAS_W, LOC_CANVAS_H) !== null;
    },
    onHover(uv) {
      const hit = findHitAtUv(locHits, uv, LOC_CANVAS_W, LOC_CANVAS_H);
      const nextId = hit?.id ?? null;
      if (nextId !== hoveredLocId) {
        hoveredLocId = nextId;
        markUiDirty();
      }
    },
    onSelect(uv) {
      closeVolumePopover(true);
      findHitAtUv(locHits, uv, LOC_CANVAS_W, LOC_CANVAS_H)?.onSelect();
    },
  };

  const agentTarget: VrInteractiveTarget = {
    id: 'vr-hud-agent',
    object: agentPlane.mesh,
    isPanel: true,
    panelWidthM: AGENT_W_M,
    panelHeightM: AGENT_H_M,
    canInteractAt(uv) {
      return findHitAtUv(agentHits, uv, AGENT_CANVAS_W, AGENT_CANVAS_H) !== null;
    },
    onHover(uv) {
      const hit = findHitAtUv(agentHits, uv, AGENT_CANVAS_W, AGENT_CANVAS_H);
      const nextId = hit?.id ?? null;
      const nowInsideVolume =
        isVolumeHoverId(nextId) &&
        options.getVoiceStatus() === 'idle' &&
        !panelOpen &&
        !activePoint;
      if (nowInsideVolume) {
        volumePointerInside = true;
        clearVolumeCloseTimer();
        if (!volumePopoverOpen) {
          volumePopoverOpen = true;
          markUiDirty();
        }
      } else if (volumePointerInside) {
        volumePointerInside = false;
        scheduleVolumeClose(VOLUME_HOVER_CLOSE_MS);
      }
      if (nextId !== hoveredAgentId) {
        hoveredAgentId = nextId;
        markUiDirty();
      }
    },
    onPointerDown(uv) {
      const hit = findHitAtUv(agentHits, uv, AGENT_CANVAS_W, AGENT_CANVAS_H);
      if (hit?.id === 'agent-volume-slider' && agentSliderBounds) {
        volumeSliderDragging = true;
        clearVolumeCloseTimer();
        volumePopoverOpen = true;
        applyVolumeFromUv(uv);
        return true;
      }
      return false;
    },
    onPointerDrag(uv) {
      if (!volumeSliderDragging) return;
      clearVolumeCloseTimer();
      volumePopoverOpen = true;
      applyVolumeFromUv(uv);
    },
    onPointerUp() {
      if (!volumeSliderDragging) return;
      volumeSliderDragging = false;
      markUiDirty();
      if (!volumePointerInside) {
        scheduleVolumeClose(VOLUME_INTERACT_CLOSE_MS);
      }
    },
    onSelect(uv) {
      const hit = findHitAtUv(agentHits, uv, AGENT_CANVAS_W, AGENT_CANVAS_H);
      if (!hit) return;
      if (hit.id === 'agent-volume-slider') {
        clearVolumeCloseTimer();
        volumePopoverOpen = true;
        applyVolumeFromUv(uv);
        if (!volumePointerInside) {
          scheduleVolumeClose(VOLUME_INTERACT_CLOSE_MS);
        }
        return;
      }
      if (!isVolumeHoverId(hit.id)) {
        closeVolumePopover(true);
      }
      hit.onSelect();
      if (hit.id === 'agent-audio' && volumePopoverOpen && !volumePointerInside) {
        scheduleVolumeClose(VOLUME_INTERACT_CLOSE_MS);
      }
    },
  };

  const cardTarget: VrInteractiveTarget = {
    id: 'vr-hud-tour-card',
    object: cardPlane.mesh,
    isPanel: true,
    panelWidthM: CARD_W_M,
    panelHeightM: CARD_H_M,
    canInteractAt(uv) {
      if (!activePoint || panelOpen || !uv) return false;
      const py = (1 - uv.y) * CARD_CANVAS_H;
      return py >= 4 && py <= cardUsedHeightPx + 10;
    },
    onHover(uv) {
      if (!activePoint || panelOpen) return;
      const hit = findHitAtUv(cardHits, uv, CARD_CANVAS_W, CARD_CANVAS_H);
      const nextId = hit?.id ?? null;
      if (nextId !== hoveredCardId) {
        hoveredCardId = nextId;
        markUiDirty();
      }
    },
    onSelect(uv) {
      if (!activePoint || panelOpen) return;
      findHitAtUv(cardHits, uv, CARD_CANVAS_W, CARD_CANVAS_H)?.onSelect();
    },
  };

  const panelTarget: VrInteractiveTarget = {
    id: 'vr-hud-panel',
    object: panelPlane.mesh,
    isPanel: true,
    panelWidthM: PANEL_W_M,
    panelHeightM: PANEL_H_M,
    canInteractAt(uv) {
      return panelOpen && uv !== null;
    },
    onHover(uv) {
      if (!panelOpen) return;
      const hit = findHitAtUv(panelHits, uv, PANEL_CANVAS_W, PANEL_CANVAS_H);
      const nextId = hit?.id ?? null;
      if (nextId !== hoveredPanelId) {
        hoveredPanelId = nextId;
        markUiDirty();
      }
    },
    onSelect(uv) {
      if (!panelOpen) return;
      findHitAtUv(panelHits, uv, PANEL_CANVAS_W, PANEL_CANVAS_H)?.onSelect();
    },
  };

  const controllers = createVrControllers(renderer, playerRig, camera, renderer.domElement, {
    isActive,
    getTargets: () => {
      if (worldNodes.isScreenFocused()) {
        return worldNodes.getTargets();
      }
      const list: VrInteractiveTarget[] = [locTarget, agentTarget];
      if (panelOpen) list.push(panelTarget);
      else if (activePoint) list.push(cardTarget);
      list.push(...worldNodes.getTargets());
      return list;
    },
    getStereoCameras: () => ({
      enabled: stereoSplit,
      leftCam: eyeLeftCam,
      rightCam: eyeRightCam,
    }),
    onSelectMiss() {
      closeVolumePopover(true);
      if (worldNodes.isScreenFocused()) {
        worldNodes.unfocusScreen();
      }
    },
    onSnapTurn(deltaRad) {
      if (options.getOverlaySettings().smoothMotion) {
        panoSphere.pulseBlink(0.45, 55);
      }
      if (renderer.xr.isPresenting) {
        playerRig.rotation.y -= deltaRad;
      } else {
        simYaw += deltaRad;
        camera.rotation.set(simPitch, -simYaw, 0);
      }
      recenterHudToGaze(false);
    },
    onScroll(deltaPx) {
      panelActions.onScroll(deltaPx);
    },
    onSummonMenu() {
      panelActions.onClickAgentOrbit();
      recenterHudToGaze(false);
    },
  });

  function rebuildWorldNodes() {
    const exp = options.getExperience();
    const allScenes = options.getScenes();
    const curScene = allScenes[options.getActiveSceneIndex()] ?? allScenes[0];
    const guidedTarget = options.getGuidedTargetId();
    const step = guidedTarget ? resolveRouteGuideStep(curScene.id, guidedTarget, allScenes) : null;
    worldNodes.buildScene(
      exp,
      curScene,
      allScenes,
      step?.nextStepId ?? null,
      options.getOverlaySettings(),
    );
    syncTotemVisuals();
  }

  function buildPanelState(nowSec: number): VrPanelState {
    const exp = options.getExperience();
    const allScenes = options.getScenes();
    const sceneIndex = options.getActiveSceneIndex();
    const curScene = allScenes[sceneIndex] ?? allScenes[0];
    const guidedId = options.getGuidedTargetId();
    const guidedName = guidedId ? (allScenes.find((s) => s.id === guidedId)?.name ?? guidedId) : null;
    const vol = options.getVolumeState();
    const totals = cartStore.getTotals();

    return {
      experience: exp,
      panoramaPath,
      currentScene: curScene,
      sceneIndex,
      totalScenes: allScenes.length,
      zoneName: resolveUniversalZoneName(exp, curScene),
      visitorName: options.getVisitorName(),
      animTimeSec: nowSec,
      panelOpen,
      activeTab,
      selectedCategoryId,
      pointPickerOpen,
      productSubView,
      activeGalleryItemId,
      qaCategory,
      expandedQaId,
      gaiaChatHistory,
      overlaySettings: options.getOverlaySettings(),
      scrollY,
      maxScrollY,
      cardScrollY,
      maxCardScrollY,
      activePoint,
      activeProduct,
      activePresentation: activeSlideIndex !== null ? { slideIndex: activeSlideIndex } : null,
      checkoutConfirmMessage,
      quizStateByPoint,
      guidedTargetId: guidedId,
      guidedTargetName: guidedName,
      volume: vol.volume,
      muted: vol.muted,
      volumePopoverMorph,
      volumeSliderDragging,
      voiceStatus: options.getVoiceStatus(),
      presenterPlaying: worldNodes.isPresenterPlaying(),
      cartItems: cartStore.getEntries(),
      cartCount: totals.itemCount,
      cartSubtotalFormatted: formatUsd(totals.subtotal),
      cartTaxFormatted: formatUsd(totals.tax),
      cartTotalFormatted: formatUsd(totals.total),
      isSimulator: simulatorActive,
      stereoSplit,
    };
  }

  function redrawHud(nowMs: number) {
    const smooth = options.getOverlaySettings().smoothMotion;
    if (!uiDirty && !smooth) return;

    const state = buildPanelState(smooth ? nowMs * 0.001 : 0);

    // Repaint Uni's 3D orbital flashes every frame so motion matches normal CSS 1:1
    agentPlane.ctx.setTransform(HUD_DPR, 0, 0, HUD_DPR, 0, 0);
    const agentRes = renderVrAgentFloatCanvas(agentPlane.ctx, state, panelActions, hoveredAgentId);
    agentHits = agentRes.hits;
    agentSliderBounds = agentRes.sliderBounds;
    agentPlane.tex.needsUpdate = true;

    if (!uiDirty) return;
    uiDirty = false;

    const showBrand = state.experience.id !== 'universal';
    brandPlane.mesh.visible = showBrand;
    if (showBrand) {
      brandPlane.ctx.setTransform(HUD_DPR, 0, 0, HUD_DPR, 0, 0);
      renderVrBrandCanvas(brandPlane.ctx, state, assetCache);
      brandPlane.tex.needsUpdate = true;
    }

    locPlane.ctx.setTransform(HUD_DPR, 0, 0, HUD_DPR, 0, 0);
    locHits = renderVrLocationHudCanvas(locPlane.ctx, state, panelActions, hoveredLocId);
    locPlane.tex.needsUpdate = true;

    if (panelOpen) {
      panelPlane.ctx.setTransform(HUD_DPR, 0, 0, HUD_DPR, 0, 0);
      const res = renderVrMainPanelCanvas(
        panelPlane.ctx,
        state,
        panelActions,
        assetCache,
        hoveredPanelId,
      );
      panelHits = res.hits;
      maxScrollY = res.maxScrollY;
      if (scrollY > maxScrollY) scrollY = maxScrollY;
      panelPlane.tex.needsUpdate = true;
      cardHits = [];
    } else if (activePoint) {
      cardPlane.ctx.setTransform(HUD_DPR, 0, 0, HUD_DPR, 0, 0);
      const cardRes = renderVrTourCardCanvas(cardPlane.ctx, state, panelActions, hoveredCardId);
      cardHits = cardRes.hits;
      maxCardScrollY = cardRes.maxCardScrollY;
      cardUsedHeightPx = cardRes.usedHeight;
      if (cardScrollY > maxCardScrollY) cardScrollY = maxCardScrollY;
      cardPlane.tex.needsUpdate = true;
      panelHits = [];
    } else {
      panelHits = [];
      cardHits = [];
    }
  }

  let simYaw = 0;
  let simPitch = 0;
  let simPointerDown = false;
  let simDragging = false;
  let simDownStartX = 0;
  let simDownStartY = 0;
  let simLastX = 0;
  let simLastY = 0;

  const onStagePointerDown = (e: PointerEvent) => {
    if (entering || exiting || controllers.isPointerCaptured()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!controllers.isViewportPointerEvent(e)) return;
    simPointerDown = true;
    simDragging = false;
    simDownStartX = e.clientX;
    simDownStartY = e.clientY;
    simLastX = e.clientX;
    simLastY = e.clientY;
  };
  const onStagePointerMove = (e: PointerEvent) => {
    if (
      !simPointerDown ||
      entering ||
      exiting ||
      !isActive() ||
      document.pointerLockElement ||
      controllers.isPointerCaptured()
    ) {
      return;
    }
    if (!simDragging) {
      if (Math.hypot(e.clientX - simDownStartX, e.clientY - simDownStartY) < getVrPointerSlopPx(6, tourRoot)) return;
      simDragging = true;
      simLastX = e.clientX;
      simLastY = e.clientY;
    }
    const dx = e.clientX - simLastX;
    const dy = e.clientY - simLastY;
    simLastX = e.clientX;
    simLastY = e.clientY;
    if (renderer.xr.isPresenting) {
      playerRig.rotation.y += dx * 0.0032;
      playerRig.rotation.x = Math.max(-1.15, Math.min(1.15, playerRig.rotation.x + dy * 0.0032));
      playerRig.updateMatrixWorld(true);
    } else {
      simYaw = normalizeAngleRad(simYaw - dx * 0.0032);
      simPitch = Math.max(-1.25, Math.min(1.25, simPitch + dy * 0.0032));
      camera.rotation.set(simPitch, -simYaw, 0);
      camera.updateMatrixWorld(true);
    }
  };
  const onStagePointerEnd = () => {
    simPointerDown = false;
    simDragging = false;
  };
  window.addEventListener('pointerdown', onStagePointerDown, { capture: true, passive: true });
  window.addEventListener('pointermove', onStagePointerMove, { capture: true, passive: true });
  window.addEventListener('pointerup', onStagePointerEnd, { capture: true });
  window.addEventListener('pointercancel', onStagePointerEnd, { capture: true });

  const onDeviceOrientation = (e: DeviceOrientationEvent) => {
    if (!simulatorActive || !stereoSplit || renderer.xr.isPresenting || e.alpha === null) return;
    const alpha = (e.alpha * Math.PI) / 180;
    const beta = ((e.beta ?? 90) * Math.PI) / 180;
    simYaw = -alpha;
    simPitch = Math.max(-1.2, Math.min(1.2, beta - Math.PI / 2));
    camera.rotation.set(simPitch, -simYaw, 0);
  };

  window.addEventListener('keydown', (e) => {
    if (!isActive()) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (worldNodes.isScreenFocused()) {
        worldNodes.unfocusScreen();
      } else if (panelOpen) {
        panelOpen = false;
        markUiDirty();
      } else if (activePoint) {
        activePoint = null;
        markUiDirty();
      } else {
        void exitVr();
      }
    } else if (e.key === 'ArrowLeft') {
      simYaw = normalizeAngleRad(simYaw - 0.14);
      camera.rotation.set(simPitch, -simYaw, 0);
    } else if (e.key === 'ArrowRight') {
      simYaw = normalizeAngleRad(simYaw + 0.14);
      camera.rotation.set(simPitch, -simYaw, 0);
    }
  });

  let lastFrameMs = performance.now();

  function renderTick(nowMs: number) {
    const dtSec = Math.min(0.1, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    const activeCam = getActiveViewerCamera();
    tempCamPos.setFromMatrixPosition(activeCam.matrixWorld);
    hudRig.position.set(tempCamPos.x, tempCamPos.y, tempCamPos.z);

    const smooth = options.getOverlaySettings().smoothMotion;
    const gazeYaw = computeCurrentGazeYaw();
    const desiredHudYaw = -gazeYaw;
    if (!hudYawInitialized) {
      hudTargetYaw = desiredHudYaw;
      hudRig.rotation.y = desiredHudYaw;
      hudYawInitialized = true;
    } else {
      const drift = normalizeAngleRad(desiredHudYaw - hudTargetYaw);
      if (Math.abs(drift) > 0.88) {
        hudTargetYaw = normalizeAngleRad(desiredHudYaw - Math.sign(drift) * 0.28);
      }
      const stepDiff = normalizeAngleRad(hudTargetYaw - hudRig.rotation.y);
      const speed = smooth ? Math.min(1, dtSec * 6.5) : 1;
      hudRig.rotation.y = normalizeAngleRad(hudRig.rotation.y + stepDiff * speed);
    }

    // Exact normal-mode .gaia-controls float (4.8s ease-in-out translateY(-6px) rotate(1.5deg), paused on hover or open card/panel)
    const hasSubSurface = panelOpen || Boolean(activePoint);
    const targetVolMorph =
      volumePopoverOpen && !hasSubSurface && options.getVoiceStatus() === 'idle' ? 1 : 0;
    if (Math.abs(targetVolMorph - volumePopoverMorph) > 0.002) {
      if (smooth) {
        const rate = targetVolMorph > volumePopoverMorph ? 16 : 15;
        volumePopoverMorph += (targetVolMorph - volumePopoverMorph) * Math.min(1, dtSec * rate);
        if (Math.abs(targetVolMorph - volumePopoverMorph) <= 0.004) {
          volumePopoverMorph = targetVolMorph;
        }
      } else {
        volumePopoverMorph = targetVolMorph;
      }
      markUiDirty();
    } else {
      volumePopoverMorph = targetVolMorph;
    }

    const pauseAgentFloat =
      hoveredAgentId !== null ||
      volumePopoverOpen ||
      volumePopoverMorph > 0.01 ||
      volumeSliderDragging;
    if (smooth && !hasSubSurface && !pauseAgentFloat) {
      agentFloatTimeSec += dtSec;
    }
    const floatWave =
      !hasSubSurface && smooth
        ? 0.5 - 0.5 * Math.cos((agentFloatTimeSec / 4.8) * Math.PI * 2)
        : 0;
    const targetAgentY = (hasSubSurface ? 0.47 : 0.34) - AGENT_Y_SHIFT_M;
    agentYCurrent += (targetAgentY - agentYCurrent) * (smooth ? Math.min(1, dtSec * 12) : 1);
    agentPlane.mesh.position.y = agentYCurrent + floatWave * 0.011;
    agentPlane.mesh.rotation.z = -floatWave * ((1.5 * Math.PI) / 180);

    const targetPanelMorph = panelOpen ? 1 : 0;
    panelMorph += (targetPanelMorph - panelMorph) * (smooth ? Math.min(1, dtSec * 14) : 1);
    if (panelMorph > 0.01) {
      panelPlane.mesh.visible = true;
      const s = 0.34 + 0.66 * panelMorph;
      panelPlane.mesh.scale.setScalar(s);
      panelPlane.mesh.position.y = 0.36 + (-0.05 - 0.36) * panelMorph;
      panelPlane.mat.opacity = Math.min(1, panelMorph * 1.15);
    } else {
      panelPlane.mesh.visible = false;
    }

    const showCard = !panelOpen && Boolean(activePoint);
    const targetCardMorph = showCard ? 1 : 0;
    cardMorph += (targetCardMorph - cardMorph) * (smooth ? Math.min(1, dtSec * 14) : 1);
    if (cardMorph > 0.01) {
      cardPlane.mesh.visible = true;
      const cs = 0.72 + 0.28 * cardMorph;
      cardPlane.mesh.scale.setScalar(cs);
      cardPlane.mesh.position.y = 0.24 + (0.04 - 0.24) * cardMorph;
      cardPlane.mat.opacity = Math.min(1, cardMorph * 1.15);
    } else {
      cardPlane.mesh.visible = false;
    }

    // Hide Location, Salir VR & Uni completely while a 3D screen is approached in focus so they never pierce it
    hudRig.visible = !worldNodes.isScreenFocused();

    if (presenceAnim === 'entering') {
      presenceElapsedSec += dtSec;
      const t = Math.min(1, presenceElapsedSec / 0.56);
      const eased = 1 - Math.pow(1 - t, 3);
      hudRig.scale.setScalar(smooth ? 0.9 + 0.1 * eased : 1);
      if (t >= 1) {
        presenceAnim = 'idle';
        hudRig.scale.setScalar(1);
      }
    } else if (presenceAnim === 'exiting') {
      presenceElapsedSec += dtSec;
      const t = Math.min(1, presenceElapsedSec / 0.44);
      const eased = t * t;
      hudRig.scale.setScalar(smooth ? 1 - 0.08 * eased : 1);
    }

    panoSphere.updateFade(dtSec);
    controllers.update(dtSec, nowMs, stereoSplit);
    worldNodes.setActivePoint(!panelOpen ? activePoint : null);
    worldNodes.update(dtSec, nowMs * 0.001, activeCam);
    redrawHud(nowMs);

    if (renderer.xr.isPresenting) {
      renderer.render(scene3d, camera);
    } else if (simulatorActive) {
      const w = stageOverlay.clientWidth || window.innerWidth;
      const h = stageOverlay.clientHeight || window.innerHeight;
      if (
        renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio()) ||
        renderer.domElement.height !== Math.floor(h * renderer.getPixelRatio())
      ) {
        renderer.setSize(w, h, false);
      }

      if (stereoSplit) {
        const halfW = Math.floor(w / 2);
        camera.updateMatrixWorld(true);
        eyeLeftCam.fov = camera.fov + 4;
        eyeLeftCam.aspect = halfW / Math.max(1, h);
        eyeLeftCam.updateProjectionMatrix();
        eyeLeftCam.matrixWorld.copy(camera.matrixWorld);
        eyeLeftCam.position.setFromMatrixPosition(camera.matrixWorld);
        eyeLeftCam.quaternion.setFromRotationMatrix(camera.matrixWorld);
        eyeLeftCam.translateX(-0.032);
        eyeLeftCam.updateMatrixWorld(true);

        eyeRightCam.fov = camera.fov + 4;
        eyeRightCam.aspect = halfW / Math.max(1, h);
        eyeRightCam.updateProjectionMatrix();
        eyeRightCam.position.setFromMatrixPosition(camera.matrixWorld);
        eyeRightCam.quaternion.setFromRotationMatrix(camera.matrixWorld);
        eyeRightCam.translateX(0.032);
        eyeRightCam.updateMatrixWorld(true);

        renderer.setScissorTest(true);
        renderer.setViewport(0, 0, halfW, h);
        renderer.setScissor(0, 0, halfW, h);
        renderer.render(scene3d, eyeLeftCam);

        renderer.setViewport(halfW, 0, w - halfW, h);
        renderer.setScissor(halfW, 0, w - halfW, h);
        renderer.render(scene3d, eyeRightCam);
        renderer.setScissorTest(false);
      } else {
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
        renderer.setViewport(0, 0, w, h);
        renderer.render(scene3d, camera);
      }
    }
  }

  function syncSceneToVr(withBlink = false) {
    if (!isActive() && !entering) return;
    closeVolumePopover(true);
    const exp = options.getExperience();
    const allScenes = options.getScenes();
    const curScene = allScenes[options.getActiveSceneIndex()] ?? allScenes[0];
    activePoint = null;
    narratingPoint = null;
    activeProduct = null;
    activeSlideIndex = null;
    pointPickerOpen = false;
    scrollY = 0;
    cardScrollY = 0;
    void panoSphere.loadScene(
      curScene.id,
      exp.tileLevels,
      withBlink,
      computeCurrentGazeYaw(),
      Boolean(curScene.videoPanorama),
    );
    rebuildWorldNodes();
    markUiDirty();
  }

  function isActive(): boolean {
    return Boolean(activeSession) || simulatorActive;
  }

  function syncButtonDom() {
    const active = isActive();
    vrButton.dataset.vrSupport = supportMode;
    vrButton.dataset.active = String(active);
    vrButton.setAttribute('aria-pressed', String(active));
    vrButtonLabel.textContent = active ? 'Salir VR' : 'Modo VR';
    const hint = active
      ? 'Salir del modo de Realidad Virtual'
      : supportMode === 'webxr'
        ? 'Entrar en Realidad Virtual (Visor WebXR conectado)'
        : 'Entrar en Modo VR 3D interactivo';
    vrButton.title = hint;
    vrButton.setAttribute('aria-label', hint);
  }

  function getCurrentSceneName(): string {
    const allScenes = options.getScenes();
    return (allScenes[options.getActiveSceneIndex()] ?? allScenes[0])?.name ?? 'Recorrido 360°';
  }

  function computeExitYawPitch(): { yaw: number; pitch: number } {
    const exitYaw = computeCurrentGazeYaw();
    const activeCam = getActiveViewerCamera();
    extractCameraForward(activeCam, tempCamDir);
    const exitPitch = Math.asin(Math.max(-1, Math.min(1, tempCamDir.y)));
    return { yaw: exitYaw, pitch: exitPitch };
  }

  function activateSharedVrState(
    initialYaw: number,
    initialPitch: number,
    isWebXr: boolean,
    scenePreloaded = false,
  ) {
    tourRoot.dataset.vrActive = 'true';
    viewerContainer.dataset.vrActive = 'true';
    panAnimToken++;
    controllers.resetPointerState();
    const vol = options.getVolumeState();
    const smooth = options.getOverlaySettings().smoothMotion;
    worldNodes.setMasterVolume(vol.volume, vol.muted);
    hudYawInitialized = false;
    panelOpen = false;
    panelMorph = 0;
    cardMorph = 0;
    activeTab = 'map';
    presenceAnim = 'entering';
    presenceElapsedSec = 0;
    hudRig.scale.setScalar(smooth ? 0.9 : 1);
    if (!isWebXr) {
      camera.fov = simBaseFov;
      camera.updateProjectionMatrix();
    } else {
      panoSphere.triggerEntryFade(smooth ? 0.92 : 0.65);
    }
    alignPlayerToPanoramaYaw(initialYaw, initialPitch);
    if (!scenePreloaded) {
      syncSceneToVr(false);
    } else {
      markUiDirty();
    }
    if (smooth) {
      worldNodes.triggerEntranceReveal();
    }
    const nowMs = performance.now();
    lastFrameMs = nowMs;
    if (!isWebXr) {
      renderTick(nowMs);
    }
    renderer.setAnimationLoop(renderTick);
    if (isWebXr) {
      window.setTimeout(() => alignPlayerToPanoramaYaw(initialYaw, initialPitch), 60);
    }
    syncButtonDom();
  }

  function cleanupSharedVrState() {
    const { yaw: exitYaw, pitch: exitPitch } = computeExitYawPitch();

    closeVolumePopover(true);
    panAnimToken++;
    renderer.setAnimationLoop(null);
    controllers.bindXrSession(null);
    controllers.resetPointerState();
    if (document.pointerLockElement && typeof document.exitPointerLock === 'function') {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore pointer lock exit errors
      }
    }
    simPointerDown = false;
    simDragging = false;
    playerRig.rotation.set(0, 0, 0);
    panoSphere.setFadeTarget(0);
    presenceAnim = 'idle';
    camera.fov = simBaseFov;
    camera.updateProjectionMatrix();
    hudRig.scale.setScalar(1);
    worldNodes.pauseAllMedia();
    options.onMediaDuckChange(false);
    simulatorActive = false;
    stereoSplit = false;
    stageOverlay.hidden = true;
    delete tourRoot.dataset.vrActive;
    delete viewerContainer.dataset.vrActive;
    window.removeEventListener('deviceorientation', onDeviceOrientation);
    options.onSyncExitView(exitYaw, exitPitch);
    syncButtonDom();
  }

  async function enterVr() {
    if (entering || exiting || isActive() || vrTransition.isTransitioning()) return;
    entering = true;
    options.onBeforeEnterVr?.();
    const { yaw: initialYaw, pitch: initialPitch, vFovDeg } = options.getCameraYawPitch();
    simBaseFov = Number.isFinite(vFovDeg) ? Math.max(52, Math.min(82, vFovDeg!)) : 72;
    const smooth = options.getOverlaySettings().smoothMotion;
    const exp = options.getExperience();
    const allScenes = options.getScenes();
    const curScene = allScenes[options.getActiveSceneIndex()] ?? allScenes[0];
    const sceneName = curScene?.name ?? 'Recorrido 360°';

    try {
      const xr = (navigator as Navigator & { xr?: XRSystem }).xr;
      if (xr && supportMode === 'webxr') {
        const finishXrOverlay = vrTransition.beginWebXrEnter({ smooth, sceneName });
        if (curScene) {
          void panoSphere.preloadScenePreview(curScene.id, exp.tileLevels, initialYaw);
        }
        try {
          const session = await xr.requestSession('immersive-vr', {
            optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking', 'layers'],
          });
          activeSession = session;
          controllers.bindXrSession(session);
          stageOverlay.hidden = false;
          session.addEventListener('end', () => {
            const wasActive = activeSession === session || exiting;
            activeSession = null;
            exiting = false;
            cleanupSharedVrState();
            if (wasActive) {
              vrTransition.playWebXrExitSettle({
                smooth: options.getOverlaySettings().smoothMotion,
                sceneName: getCurrentSceneName(),
              });
            }
          });
          await renderer.xr.setSession(session);
          activateSharedVrState(initialYaw, initialPitch, true, false);
          finishXrOverlay(true);
          return;
        } catch {
          activeSession = null;
          controllers.bindXrSession(null);
          finishXrOverlay(false);
        }
      }

      // Pre-align VR camera, build 3D world nodes & mount front-facing 6K tiles while covered by the portal visor
      const initW = viewerContainer.clientWidth || window.innerWidth;
      const initH = viewerContainer.clientHeight || window.innerHeight;
      renderer.setSize(initW, initH, false);
      camera.fov = simBaseFov;
      camera.aspect = initW / Math.max(1, initH);
      camera.updateProjectionMatrix();
      alignPlayerToPanoramaYaw(initialYaw, initialPitch);
      activePoint = null;
      narratingPoint = null;
      activeProduct = null;
      activeSlideIndex = null;
      pointPickerOpen = false;
      scrollY = 0;
      cardScrollY = 0;
      rebuildWorldNodes();

      const preload = curScene
        ? panoSphere.loadScene(curScene.id, exp.tileLevels, false, initialYaw, Boolean(curScene.videoPanorama))
        : Promise.resolve();
      await vrTransition.playSimulatorEnter({
        smooth,
        sceneName,
        preload,
        onActivateVr: () => {
          simulatorActive = true;
          stageOverlay.hidden = false;
          const w = stageOverlay.clientWidth || window.innerWidth;
          const h = stageOverlay.clientHeight || window.innerHeight;
          if (
            renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio()) ||
            renderer.domElement.height !== Math.floor(h * renderer.getPixelRatio())
          ) {
            renderer.setSize(w, h, false);
          }
          window.addEventListener('deviceorientation', onDeviceOrientation, { passive: true });
          activateSharedVrState(initialYaw, initialPitch, false, Boolean(curScene));
        },
      });
    } finally {
      entering = false;
    }
  }

  async function exitVr() {
    if (exiting || entering || !isActive()) return;
    const smooth = options.getOverlaySettings().smoothMotion;

    if (activeSession) {
      exiting = true;
      const s = activeSession;
      activeSession = null;
      if (smooth) {
        panoSphere.setFadeTarget(0.92);
        await new Promise<void>((r) => window.setTimeout(r, 130));
      }
      try {
        await s.end();
      } catch {
        exiting = false;
        cleanupSharedVrState();
        vrTransition.playWebXrExitSettle({ smooth, sceneName: getCurrentSceneName() });
      }
      return;
    }
    if (simulatorActive) {
      exiting = true;
      panAnimToken++;
      simPointerDown = false;
      simDragging = false;
      try {
        await vrTransition.playSimulatorExit({
          smooth,
          sceneName: getCurrentSceneName(),
          onBeginPullback: () => {
            worldNodes.unfocusScreen();
            presenceAnim = 'exiting';
            presenceElapsedSec = 0;
            // Pre-sync 2D viewer behind stageOverlay so 6K tiles & projection settle 820ms before reveal
            const { yaw: exitYaw, pitch: exitPitch } = computeExitYawPitch();
            options.onSyncExitView(exitYaw, exitPitch);
          },
          onDeactivateVr: () => {
            cleanupSharedVrState();
          },
        });
      } finally {
        exiting = false;
      }
    }
  }

  vrButton.addEventListener('click', (e) => {
    e.stopPropagation();
    if (isActive()) {
      void exitVr();
    } else {
      void enterVr();
    }
  });

  cartStore.subscribe(() => {
    syncTotemVisuals();
    if (isActive()) markUiDirty();
  });

  const stopCapsObserver = observeVrCapabilities(({ mode, isVrBrowser }) => {
    supportMode = mode;
    if (isVrBrowser) {
      tourRoot.dataset.vrDevice = 'true';
    } else {
      delete tourRoot.dataset.vrDevice;
    }
    syncButtonDom();
  });

  return {
    isActive,
    enterVr,
    exitVr,
    notifySceneChanged() {
      if (isActive() && !transitioningScene) syncSceneToVr(false);
    },
    notifyVolumeChanged(volume: number, muted: boolean) {
      worldNodes.setMasterVolume(volume, muted);
      if (isActive()) markUiDirty();
    },
    notifyVoiceStatusChanged() {
      if (options.getVoiceStatus() !== 'idle') {
        closeVolumePopover(true);
      }
      if (isActive()) markUiDirty();
    },
    notifyRouteChanged() {
      if (isActive()) {
        rebuildWorldNodes();
        markUiDirty();
      }
    },
    notifySettingsChanged() {
      if (isActive()) {
        rebuildWorldNodes();
        markUiDirty();
      }
    },
    dispose() {
      clearVolumeCloseTimer();
      stopCapsObserver();
      vrTransition.dispose();
      window.removeEventListener('pointerdown', onStagePointerDown, true);
      window.removeEventListener('pointermove', onStagePointerMove, true);
      window.removeEventListener('pointerup', onStagePointerEnd, true);
      window.removeEventListener('pointercancel', onStagePointerEnd, true);
      if (activeSession) {
        const s = activeSession;
        activeSession = null;
        void s.end().catch(() => {});
      }
      if (simulatorActive) {
        cleanupSharedVrState();
      }
      assetCache.dispose();
      controllers.dispose();
      worldNodes.dispose();
      panoSphere.dispose();
      for (const p of [brandPlane, locPlane, agentPlane, cardPlane, panelPlane]) {
        p.tex.dispose();
        p.mesh.geometry.dispose();
        p.mat.dispose();
      }
      renderer.dispose();
      stageOverlay.remove();
    },
  };
}
