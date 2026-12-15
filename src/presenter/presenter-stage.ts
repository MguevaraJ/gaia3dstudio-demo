import {
  LinearFilter,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  VideoTexture,
  WebGLRenderer,
} from 'three';
import type { PresenterVideoConfig, SceneId } from '../tour/manifest';
import type { PanoramaCameraState } from '../viewer/panorama';
import { applyWalkClearance, type PanoramaWalkState } from '../viewer/spatial-overlays';
import { getVrPointerSlopPx } from '../vr/vr-capabilities';
import { computeChromaAlpha, createPresenterModel } from './presenter-shader';

export interface PresenterPanoramaPort {
  parsePosition(pos: { yaw: string; pitch: string }): { yaw: number; pitch: number };
  getCameraState(): PanoramaCameraState;
  getWalkState?: () => PanoramaWalkState;
  onRender(listener: () => void): () => void;
}

export interface PresenterStageOptions {
  viewerContainer: HTMLElement;
  panorama: PresenterPanoramaPort;
  config: PresenterVideoConfig;
  onPlaybackChange?: (playing: boolean) => void;
}

const HIT_W = 72;
const HIT_H = 128;
const MOUSE_CLICK_SLOP_PX = 8;
const TOUCH_TAP_SLOP_PX = 16;
const TOUCH_HIT_PAD = 2;
const TOUCH_CLICK_GUARD_MS = 450;
const UI_IGNORE_SELECTOR =
  '.gaia-panel, .gaia-float, .tablet-screen, .kiosk-screen, .psv-marker, .tour-hotspot, .product-hotspot, .point-hotspot';

export function createPresenterStage(options: PresenterStageOptions) {
  const { viewerContainer, panorama, config, onPlaybackChange } = options;

  const stage = document.createElement('div');
  stage.className = 'kiosk-stage presenter-stage';
  stage.hidden = true;

  const glRenderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  glRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  glRenderer.domElement.className = 'kiosk-webgl-layer';
  stage.append(glRenderer.domElement);
  viewerContainer.append(stage);

  const video = document.createElement('video');
  let masterVolume = 0.75;
  let masterMuted = false;

  function applyVideoVolume(transitionFactor = 1) {
    const effective = masterMuted || masterVolume <= 0 ? 0 : masterVolume * transitionFactor;
    video.muted = effective <= 0;
    video.volume = Math.max(0, Math.min(1, effective));
  }

  video.src = config.src;
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  if (/^https?:\/\//i.test(config.src)) {
    video.crossOrigin = 'anonymous';
  }
  video.loop = false;

  const videoTexture = new VideoTexture(video);
  videoTexture.minFilter = LinearFilter;
  videoTexture.magFilter = LinearFilter;
  videoTexture.generateMipmaps = false;

  const scene = new Scene();
  const camera = new PerspectiveCamera(50, 1, 0.1, 25);
  camera.rotation.order = 'YXZ';

  const worldWidth = config.height * config.aspectRatio;
  const model = createPresenterModel(videoTexture, worldWidth, config.height);
  const { yaw: anchorYaw } = panorama.parsePosition(config.position);
  const anchorX = Math.sin(anchorYaw) * config.distance;
  const anchorZ = -Math.cos(anchorYaw) * config.distance;

  model.group.position.set(anchorX, config.floorY, anchorZ);
  model.group.rotation.set(0, -anchorYaw, 0);
  scene.add(model.group);

  const halfQuadW = worldWidth * 0.5 + 0.14;
  const rightOffX = Math.cos(anchorYaw) * halfQuadW;
  const rightOffZ = Math.sin(anchorYaw) * halfQuadW;
  const quadCorners = [
    new Vector3(anchorX - rightOffX, config.floorY - 0.08, anchorZ - rightOffZ),
    new Vector3(anchorX + rightOffX, config.floorY - 0.08, anchorZ + rightOffZ),
    new Vector3(anchorX - rightOffX, config.floorY + config.height + 0.06, anchorZ - rightOffZ),
    new Vector3(anchorX + rightOffX, config.floorY + config.height + 0.06, anchorZ + rightOffZ),
  ];
  const scratchCamCorner = new Vector3();
  const scratchNdcCorner = new Vector3();

  const hitCanvas = document.createElement('canvas');
  hitCanvas.width = HIT_W;
  hitCanvas.height = HIT_H;
  const hitCtx = hitCanvas.getContext('2d', { willReadFrequently: true });

  const raycaster = new Raycaster();
  const pointer = new Vector2();

  let activeScene: SceneId = '';
  let transitioning = false;
  let exitedViewDuringTransition = false;
  let hasFrame = false;
  let silhouetteDirty = true;
  let playbackFrame = 0;
  let lastW = 0;
  let lastH = 0;

  function syncCamera(): boolean {
    const { yaw, pitch, vFovDeg, width, height } = panorama.getCameraState();
    if (!width || !height) return false;

    if (width !== lastW || height !== lastH) {
      lastW = width;
      lastH = height;
      glRenderer.setSize(width, height, false);
    }

    const walk = panorama.getWalkState?.();
    if (walk?.active && walk.progress > 0) {
      const pos = applyWalkClearance(walk, anchorX, anchorZ, 0.78);
      camera.position.set(pos.x, pos.y, pos.z);
    } else {
      camera.position.set(0, 0, 0);
    }

    camera.fov = vFovDeg;
    camera.aspect = width / height;
    camera.rotation.set(pitch, -yaw, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    return true;
  }

  function isPresenterInView(): boolean {
    let frontCount = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const corner of quadCorners) {
      scratchCamCorner.copy(corner).applyMatrix4(camera.matrixWorldInverse);
      if (scratchCamCorner.z >= -0.05) continue;
      frontCount++;
      scratchNdcCorner.copy(corner).project(camera);
      if (scratchNdcCorner.x < minX) minX = scratchNdcCorner.x;
      if (scratchNdcCorner.x > maxX) maxX = scratchNdcCorner.x;
      if (scratchNdcCorner.y < minY) minY = scratchNdcCorner.y;
      if (scratchNdcCorner.y > maxY) maxY = scratchNdcCorner.y;
    }

    if (frontCount === 0) return false;
    return maxX >= -1.06 && minX <= 1.06 && maxY >= -1.06 && minY <= 1.06;
  }

  function renderFrame() {
    if (activeScene !== config.sceneId || stage.hidden || exitedViewDuringTransition) return;
    if (!syncCamera()) return;

    if (!hasFrame) {
      glRenderer.clear();
      return;
    }

    if (transitioning) {
      const walk = panorama.getWalkState?.();
      if (walk?.active && walk.progress > 0 && !isPresenterInView()) {
        exitedViewDuringTransition = true;
        if (!video.paused) video.pause();
        applyVideoVolume(1);
        stopPlaybackLoop();
        glRenderer.clear();
        return;
      }
      if (!video.paused && !video.ended) {
        applyVideoVolume(Math.max(0, 1 - (walk?.progress ?? 0) * 1.65));
      }
    }

    if (!video.paused && !video.ended) {
      videoTexture.needsUpdate = true;
      silhouetteDirty = true;
    }
    glRenderer.render(scene, camera);
  }

  function stopPlaybackLoop() {
    if (playbackFrame) {
      window.cancelAnimationFrame(playbackFrame);
      playbackFrame = 0;
    }
  }

  function startPlaybackLoop() {
    stopPlaybackLoop();
    const tick = () => {
      renderFrame();
      if (!video.paused && !video.ended && activeScene === config.sceneId) {
        playbackFrame = window.requestAnimationFrame(tick);
      } else {
        playbackFrame = 0;
      }
    };
    playbackFrame = window.requestAnimationFrame(tick);
  }

  function notifyFrameReady() {
    if (video.readyState < 2) return;
    hasFrame = true;
    videoTexture.needsUpdate = true;
    silhouetteDirty = true;
    renderFrame();
  }

  video.addEventListener('loadedmetadata', () => {
    if (video.currentTime === 0) {
      try {
        video.currentTime = 0.001;
      } catch {
        // Ignore seek restrictions prior to buffer
      }
    }
  });
  video.addEventListener('loadeddata', notifyFrameReady);
  video.addEventListener('seeked', notifyFrameReady);
  video.addEventListener('canplay', notifyFrameReady);

  video.addEventListener('play', () => {
    startPlaybackLoop();
    onPlaybackChange?.(true);
  });
  video.addEventListener('pause', () => {
    stopPlaybackLoop();
    videoTexture.needsUpdate = true;
    silhouetteDirty = true;
    renderFrame();
    onPlaybackChange?.(false);
  });
  video.addEventListener('ended', () => {
    stopPlaybackLoop();
    videoTexture.needsUpdate = true;
    silhouetteDirty = true;
    renderFrame();
    onPlaybackChange?.(false);
  });

  video.load();

  function hitsPresenter(clientX: number, clientY: number, isTouch = false): boolean {
    if (activeScene !== config.sceneId || transitioning || !hasFrame || stage.hidden) return false;
    const rect = viewerContainer.getBoundingClientRect();
    if (!rect.width || !rect.height || !syncCamera()) return false;
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObject(model.videoMesh, false)[0];
    if (!hit?.uv) return false;

    if (hitCtx && video.readyState >= 2) {
      try {
        if (silhouetteDirty) {
          hitCtx.clearRect(0, 0, HIT_W, HIT_H);
          hitCtx.drawImage(video, 0, 0, HIT_W, HIT_H);
          silhouetteDirty = false;
        }
        const px = Math.min(HIT_W - 1, Math.max(0, Math.floor(hit.uv.x * HIT_W)));
        const py = Math.min(HIT_H - 1, Math.max(0, Math.floor((1 - hit.uv.y) * HIT_H)));
        const pad = isTouch ? TOUCH_HIT_PAD : 0;
        const x0 = Math.max(0, px - pad);
        const y0 = Math.max(0, py - pad);
        const w = Math.min(HIT_W - x0, pad * 2 + 1);
        const h = Math.min(HIT_H - y0, pad * 2 + 1);
        const { data } = hitCtx.getImageData(x0, y0, w, h);
        let painted = false;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] > 0) {
            painted = true;
            if (computeChromaAlpha(data[i], data[i + 1], data[i + 2]) > 0.22) {
              return true;
            }
          }
        }
        if (painted) return false;
        silhouetteDirty = true;
      } catch {
        // Fallback to central silhouette bounds
      }
    }
    const minUvX = isTouch ? 0.18 : 0.22;
    const maxUvX = isTouch ? 0.82 : 0.78;
    return hit.uv.x >= minUvX && hit.uv.x <= maxUvX;
  }

  function togglePlayback() {
    if (video.paused || video.ended) {
      if (video.ended) {
        video.currentTime = 0;
      }
      applyVideoVolume(1);
      void video.play().catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          video.muted = true;
          void video.play().catch(() => {});
        }
      });
    } else {
      video.pause();
    }
  }

  const listenerAbort = new AbortController();
  const { signal } = listenerAbort;

  let hitOnDown = false;
  let downX = 0;
  let downY = 0;
  let lastTouchToggleAt = 0;
  let activeTouch: {
    id: number;
    startX: number;
    startY: number;
    moved: boolean;
    hit: boolean;
  } | null = null;

  viewerContainer.addEventListener('touchstart', (event) => {
    if (event.touches.length !== 1) {
      activeTouch = null;
      return;
    }
    const target = event.target as Element | null;
    if (target?.closest(UI_IGNORE_SELECTOR)) {
      activeTouch = null;
      return;
    }
    const touch = event.touches[0];
    activeTouch = {
      id: touch.identifier,
      startX: touch.clientX,
      startY: touch.clientY,
      moved: false,
      hit: hitsPresenter(touch.clientX, touch.clientY, true),
    };
  }, { capture: true, passive: true, signal });

  viewerContainer.addEventListener('touchmove', (event) => {
    if (!activeTouch) return;
    if (event.touches.length !== 1) {
      activeTouch = null;
      return;
    }
    const touch = event.touches[0];
    if (touch.identifier !== activeTouch.id) return;
    if (Math.hypot(touch.clientX - activeTouch.startX, touch.clientY - activeTouch.startY) > TOUCH_TAP_SLOP_PX) {
      activeTouch.moved = true;
    }
  }, { capture: true, passive: true, signal });

  viewerContainer.addEventListener('touchcancel', () => {
    activeTouch = null;
  }, { capture: true, passive: true, signal });

  viewerContainer.addEventListener('touchend', (event) => {
    if (!activeTouch) return;
    let endedTouch: Touch | undefined;
    for (let i = 0; i < event.changedTouches.length; i++) {
      const candidate = event.changedTouches[i];
      if (candidate.identifier === activeTouch.id) {
        endedTouch = candidate;
        break;
      }
    }
    if (!endedTouch) return;
    const state = activeTouch;
    activeTouch = null;
    if (event.touches.length > 0 || state.moved) return;
    if (Math.hypot(endedTouch.clientX - state.startX, endedTouch.clientY - state.startY) > TOUCH_TAP_SLOP_PX) return;
    const target = event.target as Element | null;
    if (target?.closest(UI_IGNORE_SELECTOR)) return;
    if (!state.hit && !hitsPresenter(endedTouch.clientX, endedTouch.clientY, true)) return;

    lastTouchToggleAt = performance.now();
    hitOnDown = false;
    if (event.cancelable) event.preventDefault();
    togglePlayback();
  }, { capture: true, passive: false, signal });

  viewerContainer.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch') return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    const target = event.target as Element | null;
    if (target?.closest(UI_IGNORE_SELECTOR)) {
      hitOnDown = false;
      return;
    }
    downX = event.clientX;
    downY = event.clientY;
    hitOnDown = hitsPresenter(event.clientX, event.clientY, false);
  }, { capture: true, passive: true, signal });

  viewerContainer.addEventListener('click', (event) => {
    if (performance.now() - lastTouchToggleAt < TOUCH_CLICK_GUARD_MS) return;
    if (!hitOnDown) return;
    hitOnDown = false;
    if (Math.hypot(event.clientX - downX, event.clientY - downY) > getVrPointerSlopPx(MOUSE_CLICK_SLOP_PX)) return;
    const target = event.target as Element | null;
    if (target?.closest(UI_IGNORE_SELECTOR)) return;
    event.stopPropagation();
    event.preventDefault();
    togglePlayback();
  }, { capture: true, signal });

  function setHoverCursor(active: boolean) {
    if (active) {
      viewerContainer.dataset.presenterHover = 'true';
    } else if (viewerContainer.dataset.presenterHover) {
      delete viewerContainer.dataset.presenterHover;
    }
  }

  viewerContainer.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' || event.buttons !== 0) return;
    if (activeScene !== config.sceneId || transitioning || stage.hidden) {
      setHoverCursor(false);
      return;
    }
    const target = event.target as Element | null;
    setHoverCursor(!target?.closest(UI_IGNORE_SELECTOR) && hitsPresenter(event.clientX, event.clientY, false));
  }, { capture: true, passive: true, signal });

  viewerContainer.addEventListener('pointerleave', () => {
    setHoverCursor(false);
  }, { passive: true, signal });

  const offRender = panorama.onRender(renderFrame);
  glRenderer.compile(scene, camera);

  return {
    setScene(id: SceneId) {
      activeScene = id;
      exitedViewDuringTransition = false;
      const visible = id === config.sceneId;
      stage.hidden = !visible;
      if (!visible) {
        if (!video.paused) video.pause();
        applyVideoVolume(1);
        stopPlaybackLoop();
        setHoverCursor(false);
      } else {
        applyVideoVolume(1);
        renderFrame();
      }
    },
    setTransitioning(isTransitioning: boolean) {
      transitioning = isTransitioning;
      if (isTransitioning) {
        exitedViewDuringTransition = false;
        setHoverCursor(false);
        renderFrame();
      } else {
        exitedViewDuringTransition = false;
        applyVideoVolume(1);
        renderFrame();
      }
    },
    setMasterVolume(volume: number, muted: boolean) {
      masterVolume = Math.max(0, Math.min(1, volume));
      masterMuted = muted;
      applyVideoVolume(1);
    },
    pause() {
      if (!video.paused) video.pause();
    },
    isPlaying: () => !video.paused && !video.ended,
    dispose() {
      listenerAbort.abort();
      stopPlaybackLoop();
      offRender();
      video.pause();
      video.removeAttribute('src');
      video.load();
      videoTexture.dispose();
      model.dispose();
      glRenderer.dispose();
      stage.remove();
    },
  };
}
