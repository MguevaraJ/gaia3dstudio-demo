import {
  CanvasTexture,
  DirectionalLight,
  HemisphereLight,
  LinearFilter,
  PerspectiveCamera,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  VideoTexture,
  WebGLRenderer,
  type Object3D,
} from 'three';
import type { KioskPanoramaPort } from '../checkout/kiosk-stage';
import type { PanoramaCameraState } from '../viewer/panorama';
import type { SceneId } from '../tour/manifest';
import {
  UNIVERSAL_SCREENS_BY_SCENE,
  type UniversalScreenConfig,
} from '../tour/universal-posters';
import {
  createUniversalPosterTextureSampler,
} from './universal-poster-sampler';
import { getVrPointerSlopPx } from '../vr/vr-capabilities';
import {
  createUniversalScreenInstance,
  loadUniversalScreenPrototype,
  UNIVERSAL_SCREEN_FRONT_Z,
  type UniversalScreenInstanceModel,
} from './universal-screen-model';

export interface UniversalScreensStageOptions {
  viewerContainer: HTMLElement;
  tourRoot: HTMLElement;
  panorama: KioskPanoramaPort & { requestRender?: () => void };
  onFocusChange?: (focused: boolean, screen: UniversalScreenConfig | null) => void;
  onNavigateToClosestScene?: (screen: UniversalScreenConfig) => void;
  onPlaybackChange?: (playing: boolean) => void;
}

interface ScreenEntry {
  config: UniversalScreenConfig;
  isClosestScene: boolean;
  yaw: number;
  pitch: number;
  wallRotY: number;
  origin: Vector3;
  unitRay: Vector3;
  posterTexture: CanvasTexture;
  model: UniversalScreenInstanceModel | null;
  progress: number;
  animStart: number;
  animTarget: number;
  animStartTime: number;
  animDuration: number;
  animating: boolean;
}

const FRAME_WORLD_HEIGHT = 4.9956 * 0.3048;
const FRAME_WORLD_WIDTH = 3.3054 * 0.3048;
const FOCUS_ZOOM = 50;
const MOBILE_FOCUS_ZOOM = 42;
const APPROACH_IN_MS = 740;
const APPROACH_OUT_MS = 520;
const MOUSE_SLOP_PX = 8;
const TOUCH_SLOP_PX = 16;
const UI_IGNORE_SELECTOR =
  '.universal-screen-hud, .gaia-panel, .gaia-float, .tablet-screen, .kiosk-screen, .tour-hotspot, .point-hotspot, .product-hotspot, aside';

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export function createUniversalScreensStage(options: UniversalScreensStageOptions) {
  const {
    viewerContainer,
    tourRoot,
    panorama,
    onFocusChange,
    onNavigateToClosestScene,
    onPlaybackChange,
  } = options;
  const listenerAbort = new AbortController();
  const { signal } = listenerAbort;

  const stage = document.createElement('div');
  stage.className = 'kiosk-stage universal-screens-stage';
  stage.hidden = true;

  const glRenderer = new WebGLRenderer({
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  glRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  glRenderer.domElement.className = 'kiosk-webgl-layer';

  const hud = document.createElement('div');
  hud.className = 'universal-screen-hud';
  hud.hidden = true;
  hud.innerHTML =
    '<button type="button" class="universal-screen-hud-btn--close" aria-label="Alejar vista" title="Alejar vista">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>' +
    '</button>' +
    '<div class="universal-screen-hud-info">' +
      '<span class="universal-screen-hud-kicker">Pantalla 3D</span>' +
      '<span class="universal-screen-hud-title"></span>' +
    '</div>' +
    '<button type="button" class="universal-screen-hud-btn universal-screen-hud-play" hidden></button>';

  const hudKicker = hud.querySelector<HTMLElement>('.universal-screen-hud-kicker')!;
  const hudTitle = hud.querySelector<HTMLElement>('.universal-screen-hud-title')!;
  const hudPlayBtn = hud.querySelector<HTMLButtonElement>('.universal-screen-hud-play')!;
  const hudCloseBtn = hud.querySelector<HTMLButtonElement>('.universal-screen-hud-btn--close')!;

  stage.append(glRenderer.domElement, hud);
  viewerContainer.append(stage);

  const scene = new Scene();
  const camera = new PerspectiveCamera(50, 1, 0.08, 25);
  camera.rotation.order = 'YXZ';
  camera.position.set(0, 0, 0);

  const hemiLight = new HemisphereLight(0xe4f4ff, 0x0e2152, 1.9);
  const keyLightLeft = new DirectionalLight(0xd8f1ff, 1.45);
  keyLightLeft.position.set(-2.6, 3.6, 2.2);
  const keyLightRight = new DirectionalLight(0xfff0dd, 1.35);
  keyLightRight.position.set(2.6, 3.4, 2.2);
  scene.add(hemiLight, keyLightLeft, keyLightRight);

  const video = document.createElement('video');
  video.playsInline = true;
  video.preload = 'auto';
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  let masterVolume = 0.75;
  let masterMuted = false;
  let videoReady = false;
  let playbackFrame = 0;

  const videoTexture = new VideoTexture(video);
  videoTexture.colorSpace = SRGBColorSpace;
  videoTexture.minFilter = LinearFilter;
  videoTexture.magFilter = LinearFilter;
  videoTexture.generateMipmaps = false;

  function syncVideoVolume() {
    const effective = masterMuted || masterVolume <= 0 ? 0 : masterVolume;
    video.muted = effective <= 0;
    video.volume = Math.max(0, Math.min(1, effective));
  }

  function syncPlayButtonLabel() {
    const playing = !video.paused && !video.ended;
    hudPlayBtn.innerHTML = playing
      ? '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg><span>Pausar</span>'
      : '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5Z"/></svg><span>Reproducir</span>';
  }

  const entriesByScene = new Map<SceneId, ScreenEntry[]>();
  const entriesById = new Map<string, ScreenEntry>();
  const posterSampler = createUniversalPosterTextureSampler({
    parsePosition: (pos) => panorama.parsePosition(pos),
    maxAnisotropy: Math.min(8, glRenderer.capabilities.getMaxAnisotropy()),
    onTextureUpdated: () => renderFrame(),
  });

  for (const [sceneId, configs] of Object.entries(UNIVERSAL_SCREENS_BY_SCENE)) {
    const list = configs.map<ScreenEntry>((cfg) => {
      const { yaw, pitch } = panorama.parsePosition(cfg.position);
      const isClosestScene = cfg.closestSceneId === cfg.sceneId;
      const origin = new Vector3(
        Math.cos(pitch) * Math.sin(yaw) * cfg.distance,
        Math.sin(pitch) * cfg.distance,
        -Math.cos(pitch) * Math.cos(yaw) * cfg.distance,
      );
      const entry: ScreenEntry = {
        config: cfg,
        isClosestScene,
        yaw,
        pitch,
        wallRotY: (cfg.wallRotYDeg * Math.PI) / 180,
        origin,
        unitRay: origin.clone().normalize(),
        posterTexture: posterSampler.getTopicTexture(cfg.topic),
        model: null,
        progress: 0,
        animStart: 0,
        animTarget: 0,
        animStartTime: 0,
        animDuration: APPROACH_IN_MS,
        animating: false,
      };
      entriesById.set(cfg.id, entry);
      return entry;
    });
    entriesByScene.set(sceneId, list);
  }

  let activeScene: SceneId = '';
  let activeEntries: ScreenEntry[] = [];
  let focusedEntry: ScreenEntry | null = null;
  let hoveredEntry: ScreenEntry | null = null;
  let isTransitioning = false;
  let awaitingSceneFirstRender = false;
  let syncedCamState: PanoramaCameraState | null = null;
  let approachFrame = 0;
  let lastW = 0;
  let lastH = 0;
  let disposed = false;

  void loadUniversalScreenPrototype()
    .then((prototype) => {
      if (disposed) return;
      for (const entry of entriesById.values()) {
        const instance = createUniversalScreenInstance(prototype, entry.posterTexture);
        instance.group.rotation.order = 'YXZ';
        instance.group.position.copy(entry.origin);
        instance.group.rotation.set(0, entry.wallRotY, 0);
        instance.group.visible = entry.config.sceneId === activeScene;
        scene.add(instance.group);
        entry.model = instance;
      }
      glRenderer.compile(scene, camera);
      renderFrame();
    })
    .catch(() => {});

  function stopVideoPlayback() {
    if (playbackFrame) {
      window.cancelAnimationFrame(playbackFrame);
      playbackFrame = 0;
    }
    if (!video.paused) video.pause();
    videoReady = false;
  }

  function startVideoLoop() {
    if (playbackFrame) window.cancelAnimationFrame(playbackFrame);
    const tick = () => {
      renderFrame();
      if (!video.paused && !video.ended && focusedEntry) {
        playbackFrame = window.requestAnimationFrame(tick);
      } else {
        playbackFrame = 0;
      }
    };
    playbackFrame = window.requestAnimationFrame(tick);
  }

  video.addEventListener('loadeddata', () => {
    videoReady = true;
    if (focusedEntry?.model && focusedEntry.config.topic.videoSrc) {
      focusedEntry.model.setScreenTexture(videoTexture);
      videoTexture.needsUpdate = true;
      renderFrame();
    }
  });
  video.addEventListener('play', () => {
    syncPlayButtonLabel();
    startVideoLoop();
    onPlaybackChange?.(true);
  });
  video.addEventListener('pause', () => {
    syncPlayButtonLabel();
    renderFrame();
    onPlaybackChange?.(false);
  });
  video.addEventListener('ended', () => {
    syncPlayButtonLabel();
    renderFrame();
    onPlaybackChange?.(false);
  });

  function ensureApproachLoop() {
    if (approachFrame) return;
    function tick(now: number) {
      let anyAnimating = false;
      for (const entry of entriesById.values()) {
        if (!entry.animating) continue;
        const t = Math.min(1, Math.max(0, (now - entry.animStartTime) / entry.animDuration));
        const eased = entry.animTarget >= entry.animStart
          ? (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
          : 1 - Math.pow(1 - t, 3);
        entry.progress = entry.animStart + (entry.animTarget - entry.animStart) * eased;
        if (t >= 1) {
          entry.progress = entry.animTarget;
          entry.animating = false;
          if (entry.animTarget === 0 && entry !== focusedEntry) {
            entry.model?.setScreenTexture(entry.posterTexture);
            entry.model?.setHighlight(hoveredEntry === entry ? 'hover' : 'idle');
            if (entry.model) entry.model.group.renderOrder = 0;
          }
        } else {
          anyAnimating = true;
        }
      }
      renderFrame();
      approachFrame = anyAnimating ? window.requestAnimationFrame(tick) : 0;
    }
    approachFrame = window.requestAnimationFrame(tick);
  }

  function animateEntryApproach(entry: ScreenEntry, target: 0 | 1) {
    const span = Math.abs(target - entry.progress);
    if (span <= 0.0005) {
      entry.progress = target;
      entry.animTarget = target;
      entry.animating = false;
      if (target === 0 && entry !== focusedEntry) {
        entry.model?.setScreenTexture(entry.posterTexture);
        entry.model?.setHighlight(hoveredEntry === entry ? 'hover' : 'idle');
        if (entry.model) entry.model.group.renderOrder = 0;
      }
      renderFrame();
      return;
    }
    entry.animStart = entry.progress;
    entry.animTarget = target;
    entry.animStartTime = performance.now();
    entry.animDuration = target === 1
      ? Math.max(240, APPROACH_IN_MS * span)
      : Math.max(200, APPROACH_OUT_MS * span);
    entry.animating = true;
    ensureApproachLoop();
  }

  function resetEntryPose(entry: ScreenEntry) {
    entry.progress = 0;
    entry.animStart = 0;
    entry.animTarget = 0;
    entry.animating = false;
    if (entry.model) {
      entry.model.setScreenTexture(entry.posterTexture);
      entry.model.setHighlight('idle');
      entry.model.group.position.copy(entry.origin);
      entry.model.group.rotation.set(0, entry.wallRotY, 0);
      entry.model.group.renderOrder = 0;
    }
  }

  const focusedModelPos = new Vector3();

  function renderFrame(fromPanoramaRender = false) {
    if (fromPanoramaRender) {
      syncedCamState = { ...panorama.getCameraState() };
      awaitingSceneFirstRender = false;
    }
    if (!activeEntries.length || stage.hidden || tourRoot.dataset.hideKiosk === 'true' || awaitingSceneFirstRender) {
      return;
    }
    const { yaw, pitch, vFovDeg, width, height } = syncedCamState ?? panorama.getCameraState();
    if (!width || !height) return;

    if (width !== lastW || height !== lastH) {
      lastW = width;
      lastH = height;
      glRenderer.setSize(width, height, false);
    }

    const aspect = width / height;
    const tanHalfV = Math.tan((vFovDeg * Math.PI) / 360);
    const distByH = (FRAME_WORLD_HEIGHT * 0.5) / (0.78 * tanHalfV);
    const distByW = (FRAME_WORLD_WIDTH * 0.5) / (0.84 * tanHalfV * aspect);
    const targetDist = Math.max(0.95, distByH, distByW) + UNIVERSAL_SCREEN_FRONT_Z;

    for (const entry of activeEntries) {
      if (!entry.model) continue;
      if (!isTransitioning && entry.progress > 0.0005) {
        focusedModelPos.copy(entry.unitRay).multiplyScalar(targetDist);

        entry.model.group.position.lerpVectors(entry.origin, focusedModelPos, entry.progress);
        entry.model.group.rotation.set(
          entry.pitch * entry.progress,
          lerpAngle(entry.wallRotY, -entry.yaw, entry.progress),
          0,
        );
        entry.model.group.renderOrder = entry === focusedEntry ? 2 : 1;
      } else {
        entry.model.group.position.copy(entry.origin);
        entry.model.group.rotation.set(0, entry.wallRotY, 0);
        entry.model.group.renderOrder = 0;
      }
    }

    // Camera stays strictly concentric at (0,0,0) so non-focused screens and outgoing
    // screens during scene transitions remain 100% locked onto the panorama image.
    camera.fov = vFovDeg;
    camera.aspect = aspect;
    camera.position.set(0, 0, 0);
    camera.rotation.set(pitch, -yaw, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    if (videoReady && !video.paused && !video.ended) {
      videoTexture.needsUpdate = true;
    }
    glRenderer.render(scene, camera);
  }

  async function interactWithScreen(screenId: string): Promise<boolean> {
    const entry = entriesById.get(screenId);
    if (!entry || entry.config.sceneId !== activeScene || tourRoot.dataset.hideKiosk === 'true') {
      return false;
    }
    if (!entry.isClosestScene) {
      onNavigateToClosestScene?.(entry.config);
      return true;
    }
    if (focusedEntry === entry) return true;

    if (focusedEntry && focusedEntry !== entry) {
      const prev = focusedEntry;
      stopVideoPlayback();
      if (prev.config.topic.videoSrc) {
        prev.model?.setScreenTexture(prev.posterTexture);
      }
      prev.model?.setHighlight('idle');
      animateEntryApproach(prev, 0);
    }

    if (hoveredEntry === entry) {
      hoveredEntry = null;
    }
    focusedEntry = entry;
    stage.dataset.focused = 'true';
    tourRoot.dataset.screenFocused = 'true';
    setHoverCursor(false);

    entry.model?.setHighlight('focused');
    const videoSrc = entry.config.topic.videoSrc;
    hudKicker.textContent = entry.config.topic.badge;
    hudTitle.textContent = entry.config.topic.label;

    if (videoSrc) {
      hudPlayBtn.hidden = false;
      videoReady = false;
      if (video.getAttribute('data-src') !== videoSrc) {
        video.setAttribute('data-src', videoSrc);
        video.src = videoSrc;
      } else {
        video.currentTime = 0;
      }
      syncVideoVolume();
      void video.play().catch(() => {
        syncPlayButtonLabel();
      });
      syncPlayButtonLabel();
    } else {
      stopVideoPlayback();
      hudPlayBtn.hidden = true;
      entry.model?.setScreenTexture(entry.posterTexture);
    }

    hud.hidden = false;
    requestAnimationFrame(() => {
      hud.dataset.visible = 'true';
    });

    onFocusChange?.(true, entry.config);
    animateEntryApproach(entry, 1);
    const zoom = viewerContainer.clientWidth < 540 ? MOBILE_FOCUS_ZOOM : FOCUS_ZOOM;
    await panorama.focusAt(entry.config.position, zoom);
    renderFrame();
    return true;
  }

  async function exitFocus(stepBackCamera = true) {
    if (!focusedEntry) return;
    const prev = focusedEntry;
    focusedEntry = null;
    stopVideoPlayback();
    if (prev.config.topic.videoSrc) {
      prev.model?.setScreenTexture(prev.posterTexture);
    }
    delete stage.dataset.focused;
    delete tourRoot.dataset.screenFocused;
    delete hud.dataset.visible;
    hud.hidden = true;
    onFocusChange?.(false, null);
    animateEntryApproach(prev, 0);
    if (stepBackCamera && activeScene === prev.config.sceneId) {
      await panorama.stepBack();
    }
    renderFrame();
  }

  hudPlayBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!focusedEntry?.config.topic.videoSrc) return;
    syncVideoVolume();
    if (video.paused || video.ended) {
      if (video.ended) video.currentTime = 0;
      void video.play().catch(() => {});
    } else {
      video.pause();
    }
  });

  hudCloseBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    void exitFocus(true);
  });

  const raycaster = new Raycaster();
  const pointer = new Vector2();

  function pickScreen(clientX: number, clientY: number): ScreenEntry | null {
    if (!activeEntries.length || stage.hidden || tourRoot.dataset.hideKiosk === 'true') return null;
    const rect = viewerContainer.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const meshToEntry = new Map<Object3D, ScreenEntry>();
    const targets: Object3D[] = [];
    for (const entry of activeEntries) {
      if (!entry.model) continue;
      for (const m of entry.model.hitMeshes) {
        meshToEntry.set(m, entry);
        targets.push(m);
      }
    }
    const hits = raycaster.intersectObjects(targets, false);
    return hits.length > 0 ? (meshToEntry.get(hits[0].object) ?? null) : null;
  }

  let downId: number | null = null;
  let downX = 0;
  let downY = 0;
  let downEntry: ScreenEntry | null = null;
  let consumeNextClick = false;

  function setHoverCursor(active: boolean) {
    if (active) {
      viewerContainer.dataset.screenHover = 'true';
    } else if (viewerContainer.dataset.screenHover) {
      delete viewerContainer.dataset.screenHover;
    }
  }

  viewerContainer.addEventListener('pointerdown', (event) => {
    if (isTransitioning || !activeEntries.length || stage.hidden || tourRoot.dataset.hideKiosk === 'true') return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const target = event.target as Element | null;
    if (target?.closest(UI_IGNORE_SELECTOR)) return;

    const hit = pickScreen(event.clientX, event.clientY);
    if (focusedEntry) {
      consumeNextClick = true;
      event.stopPropagation();
      event.preventDefault();
      if (hit === focusedEntry) {
        if (focusedEntry.config.topic.videoSrc) {
          syncVideoVolume();
          if (video.paused || video.ended) {
            if (video.ended) video.currentTime = 0;
            void video.play().catch(() => {});
          } else {
            video.pause();
          }
        }
      } else if (hit && hit.isClosestScene) {
        void interactWithScreen(hit.config.id);
      } else {
        void exitFocus(true);
      }
      return;
    }

    if (!hit) return;
    downId = event.pointerId;
    downX = event.clientX;
    downY = event.clientY;
    downEntry = hit;
  }, { capture: true, signal });

  viewerContainer.addEventListener('pointerup', (event) => {
    if (downId === null || event.pointerId !== downId) return;
    const entry = downEntry;
    const slop = getVrPointerSlopPx(
      event.pointerType === 'touch' ? TOUCH_SLOP_PX : MOUSE_SLOP_PX,
      tourRoot,
    );
    const moved = Math.hypot(event.clientX - downX, event.clientY - downY);
    downId = null;
    downEntry = null;
    if (!entry || moved > slop) return;
    if (pickScreen(event.clientX, event.clientY) !== entry) return;

    consumeNextClick = true;
    event.stopPropagation();
    void interactWithScreen(entry.config.id);
  }, { capture: true, signal });

  viewerContainer.addEventListener('click', (event) => {
    if (!consumeNextClick) return;
    consumeNextClick = false;
    event.stopPropagation();
    event.preventDefault();
  }, { capture: true, signal });

  viewerContainer.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    if (
      isTransitioning ||
      event.buttons !== 0 ||
      !activeEntries.length ||
      stage.hidden ||
      tourRoot.dataset.hideKiosk === 'true'
    ) {
      if (hoveredEntry && hoveredEntry !== focusedEntry) hoveredEntry.model?.setHighlight('idle');
      hoveredEntry = null;
      setHoverCursor(false);
      return;
    }
    const target = event.target as Element | null;
    const rawHit = target?.closest(UI_IGNORE_SELECTOR) ? null : pickScreen(event.clientX, event.clientY);
    const hit = focusedEntry
      ? (rawHit && rawHit !== focusedEntry && rawHit.isClosestScene ? rawHit : null)
      : rawHit;
    if (hit !== hoveredEntry) {
      if (hoveredEntry && hoveredEntry !== focusedEntry) hoveredEntry.model?.setHighlight('idle');
      hoveredEntry = hit;
      if (hoveredEntry && hoveredEntry !== focusedEntry) hoveredEntry.model?.setHighlight('hover');
      renderFrame();
    }
    const clickable = Boolean(
      hit || (focusedEntry && rawHit === focusedEntry && focusedEntry.config.topic.videoSrc),
    );
    setHoverCursor(clickable);
  }, { capture: true, passive: true, signal });

  viewerContainer.addEventListener('pointerleave', () => {
    if (hoveredEntry && hoveredEntry !== focusedEntry) {
      hoveredEntry.model?.setHighlight('idle');
      renderFrame();
    }
    hoveredEntry = null;
    setHoverCursor(false);
  }, { passive: true, signal });

  for (const evt of ['mousedown', 'touchstart', 'wheel'] as const) {
    viewerContainer.addEventListener(evt, (event) => {
      if (!focusedEntry) return;
      const target = event.target as Element | null;
      if (!target?.closest(UI_IGNORE_SELECTOR)) {
        event.stopPropagation();
      }
    }, { capture: true, passive: true, signal });
  }

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && focusedEntry) {
      event.preventDefault();
      void exitFocus(true);
    }
  }, { signal });

  const offRender = panorama.onRender(() => renderFrame(true));

  return {
    setScene(id: SceneId) {
      const changed = activeScene !== id;
      activeScene = id;
      activeEntries = entriesByScene.get(id) ?? [];
      for (const entry of entriesById.values()) {
        if (entry.config.sceneId !== id) {
          resetEntryPose(entry);
        }
        if (entry.model) {
          entry.model.group.visible = entry.config.sceneId === id;
        }
      }
      const visible = activeEntries.length > 0 && tourRoot.dataset.hideKiosk !== 'true';
      stage.hidden = !visible;
      if (focusedEntry && focusedEntry.config.sceneId !== id) {
        void exitFocus(false);
      }
      if (!visible) {
        awaitingSceneFirstRender = false;
        window.cancelAnimationFrame(approachFrame);
        approachFrame = 0;
        hoveredEntry = null;
        setHoverCursor(false);
        for (const entry of activeEntries) resetEntryPose(entry);
        glRenderer.clear();
      } else {
        posterSampler.prioritizeTopics(activeEntries.map((entry) => entry.config.topic.key));
        if (changed && isTransitioning) {
          // Wait for PSV's first render of the incoming node so screens draw with the exact arrival camera
          awaitingSceneFirstRender = true;
          glRenderer.clear();
          panorama.requestRender?.();
        } else {
          awaitingSceneFirstRender = false;
          renderFrame();
        }
      }
    },
    setTransitioning(transitioning: boolean) {
      isTransitioning = transitioning;
      if (transitioning) {
        window.cancelAnimationFrame(approachFrame);
        approachFrame = 0;
        const hadFocus = focusedEntry !== null;
        focusedEntry = null;
        hoveredEntry = null;
        setHoverCursor(false);
        stopVideoPlayback();
        for (const entry of activeEntries) {
          resetEntryPose(entry);
        }
        if (hadFocus) {
          delete stage.dataset.focused;
          delete tourRoot.dataset.screenFocused;
          delete hud.dataset.visible;
          hud.hidden = true;
          onFocusChange?.(false, null);
        }
        panorama.requestRender?.();
      } else {
        awaitingSceneFirstRender = false;
        renderFrame();
      }
    },
    setMasterVolume(volume: number, muted: boolean) {
      masterVolume = Math.max(0, Math.min(1, volume));
      masterMuted = muted;
      syncVideoVolume();
    },
    focusScreen: interactWithScreen,
    exitFocus,
    isFocused: () => focusedEntry !== null,
    dispose() {
      disposed = true;
      delete tourRoot.dataset.screenFocused;
      setHoverCursor(false);
      listenerAbort.abort();
      window.cancelAnimationFrame(approachFrame);
      stopVideoPlayback();
      offRender();
      video.removeAttribute('src');
      video.load();
      videoTexture.dispose();
      posterSampler.dispose();
      for (const entry of entriesById.values()) {
        entry.model?.dispose();
      }
      glRenderer.dispose();
      stage.remove();
    },
  };
}
