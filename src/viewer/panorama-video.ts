import type { Viewer } from '@photo-sphere-viewer/core';
import {
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  NoColorSpace,
  SphereGeometry,
  SRGBColorSpace,
  VideoTexture,
  type ColorSpace,
} from 'three';
import type { Scene, SceneId } from '../tour/manifest';
import { withPanoramaVersion } from './network-loader';

type VideoWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: () => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

interface CachedVideoEntry {
  sceneId: SceneId;
  video: VideoWithFrameCallback;
  texture: VideoTexture;
  ready: boolean;
}

export interface OverrideVideoLoopRange {
  start: number;
  end: number;
  crossfadeSec?: number;
}

export interface OverrideVideoOptions {
  fadeInMs?: number;
  loopRange?: OverrideVideoLoopRange | null;
  onReady?: () => void;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  onEnded?: () => void;
  onError?: () => void;
}

interface ActiveOverrideState {
  token: number;
  video: VideoWithFrameCallback;
  texture: VideoTexture;
  standbyVideo?: VideoWithFrameCallback;
  standbyTexture?: VideoTexture;
  standbyReady: boolean;
  crossfadeActive: boolean;
  crossfadeStartMs: number;
  crossfadeDurationMs: number;
  loopRange: OverrideVideoLoopRange | null;
  fadeMode: 'in' | 'none' | 'out';
  fadeStartMs: number;
  fadeDurationMs: number;
  fadeFromOpacity: number;
  rafId: number;
  readyNotified: boolean;
  endedNotified: boolean;
  onReady?: () => void;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  onEnded?: () => void;
  onError?: () => void;
  onFadeOutDone?: () => void;
  cleanupListeners: () => void;
}

const MAX_CACHED_VIDEOS = 2;
const FADE_IN_DURATION_MS = 380;

export function createPanoramaVideoOverlay(
  viewer: Viewer,
  container: HTMLElement,
  panoramaPathFn: (id: SceneId) => string,
) {
  const v0 = viewer.dataHelper.sphericalCoordsToVector3({ yaw: 0, pitch: 0 });
  const rotY = Math.atan2(v0.z, -v0.x);

  const geometry = new SphereGeometry(9.5, 64, 40);
  geometry.scale(-1, 1, 1);

  const material = new MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
    transparent: true,
    opacity: 0,
    depthTest: false,
    depthWrite: false,
  });

  const mesh = new Mesh(geometry, material);
  mesh.name = 'PanoramaVideoOverlaySphere';
  mesh.rotation.y = rotY;
  mesh.renderOrder = 100;
  mesh.visible = false;

  const overrideGeometry = new SphereGeometry(9.4, 64, 40);
  overrideGeometry.scale(-1, 1, 1);
  const overrideMaterial = new MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
    transparent: true,
    opacity: 0,
    depthTest: false,
    depthWrite: false,
  });
  const overrideMesh = new Mesh(overrideGeometry, overrideMaterial);
  overrideMesh.name = 'PanoramaVideoOverrideSphere';
  overrideMesh.rotation.y = rotY;
  overrideMesh.renderOrder = 101;
  overrideMesh.visible = false;

  const overrideBlendGeometry = new SphereGeometry(9.35, 64, 40);
  overrideBlendGeometry.scale(-1, 1, 1);
  const overrideBlendMaterial = new MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
    transparent: true,
    opacity: 0,
    depthTest: false,
    depthWrite: false,
  });
  const overrideBlendMesh = new Mesh(overrideBlendGeometry, overrideBlendMaterial);
  overrideBlendMesh.name = 'PanoramaVideoOverrideBlendSphere';
  overrideBlendMesh.rotation.y = rotY;
  overrideBlendMesh.renderOrder = 102;
  overrideBlendMesh.visible = false;

  const rendererInternal = viewer.renderer as unknown as {
    addObject?: (obj: Mesh) => void;
    removeObject?: (obj: Mesh) => void;
    scene?: { add: (obj: Mesh) => void };
    renderer?: { outputColorSpace?: ColorSpace };
  };
  const targetColorSpace: ColorSpace =
    rendererInternal.renderer?.outputColorSpace === SRGBColorSpace ? SRGBColorSpace : NoColorSpace;
  if (typeof rendererInternal.addObject === 'function') {
    rendererInternal.addObject(mesh);
    rendererInternal.addObject(overrideMesh);
    rendererInternal.addObject(overrideBlendMesh);
  } else {
    rendererInternal.scene?.add(mesh);
    rendererInternal.scene?.add(overrideMesh);
    rendererInternal.scene?.add(overrideBlendMesh);
  }

  const cache: CachedVideoEntry[] = [];
  let activeEntry: CachedVideoEntry | null = null;
  let activeSceneId: SceneId | null = null;
  let loadToken = 0;
  let overrideToken = 0;
  let activeOverride: ActiveOverrideState | null = null;
  let rafId = 0;
  let vfcId = 0;
  let vfcVideo: VideoWithFrameCallback | null = null;
  let fadeStartMs = 0;
  let gestureUnlockCleanup: (() => void) | null = null;

  function clearGestureUnlock() {
    gestureUnlockCleanup?.();
    gestureUnlockCleanup = null;
  }

  function stopFramePump() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (vfcId && vfcVideo?.cancelVideoFrameCallback) {
      vfcVideo.cancelVideoFrameCallback(vfcId);
    }
    vfcId = 0;
    vfcVideo = null;
  }

  function disposeEntry(entry: CachedVideoEntry) {
    entry.video.pause();
    entry.video.removeAttribute('src');
    entry.video.load();
    entry.texture.dispose();
  }

  function touchCache(sceneId: SceneId): CachedVideoEntry | undefined {
    const idx = cache.findIndex((item) => item.sceneId === sceneId);
    if (idx === -1) return undefined;
    const [entry] = cache.splice(idx, 1);
    cache.push(entry);
    return entry;
  }

  function getOrCreateEntry(sceneId: SceneId): CachedVideoEntry {
    const existing = touchCache(sceneId);
    if (existing) return existing;

    const video = document.createElement('video') as VideoWithFrameCallback;
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    video.preload = 'auto';
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    video.src = withPanoramaVersion(`${panoramaPathFn(sceneId)}/video.mp4`);

    const texture = new VideoTexture(video);
    texture.colorSpace = targetColorSpace;
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    texture.generateMipmaps = false;

    const entry: CachedVideoEntry = { sceneId, video, texture, ready: false };
    cache.push(entry);

    while (cache.length > MAX_CACHED_VIDEOS) {
      const evicted = cache.shift();
      if (evicted && evicted !== activeEntry) {
        disposeEntry(evicted);
      }
    }
    return entry;
  }

  function pumpFrames(entry: CachedVideoEntry, token: number) {
    stopFramePump();
    const isVrActive = () => container.dataset.vrActive === 'true';

    const tickRaf = (now: number) => {
      rafId = 0;
      if (token !== loadToken || activeEntry !== entry) return;
      if (document.hidden || isVrActive()) {
        if (!entry.video.paused) entry.video.pause();
        rafId = window.requestAnimationFrame(tickRaf);
        return;
      }
      if (entry.video.paused) {
        void entry.video.play().catch(() => {});
      }

      if (material.opacity < 1) {
        const t = Math.min(1, (now - fadeStartMs) / FADE_IN_DURATION_MS);
        material.opacity = 1 - Math.pow(1 - t, 3);
        if (material.opacity >= 0.999) {
          material.opacity = 1;
        }
      }

      viewer.needsUpdate();

      if (material.opacity < 1 || !entry.video.requestVideoFrameCallback) {
        rafId = window.requestAnimationFrame(tickRaf);
      } else {
        scheduleVfc();
      }
    };

    const scheduleVfc = () => {
      if (token !== loadToken || activeEntry !== entry || !entry.video.requestVideoFrameCallback) return;
      vfcVideo = entry.video;
      vfcId = entry.video.requestVideoFrameCallback(() => {
        vfcId = 0;
        if (token !== loadToken || activeEntry !== entry) return;
        if (document.hidden || isVrActive()) {
          if (!entry.video.paused) entry.video.pause();
          rafId = window.requestAnimationFrame(tickRaf);
          return;
        }
        viewer.needsUpdate();
        scheduleVfc();
      });
    };

    rafId = window.requestAnimationFrame(tickRaf);
  }

  function revealEntry(entry: CachedVideoEntry, token: number) {
    if (token !== loadToken || activeEntry !== entry) return;
    entry.ready = true;
    material.map = entry.texture;
    material.transparent = true;
    material.opacity = 0;
    material.needsUpdate = true;
    mesh.visible = true;
    fadeStartMs = performance.now();
    pumpFrames(entry, token);
  }

  function tryStartPlayback(entry: CachedVideoEntry, token: number) {
    if (token !== loadToken || activeEntry !== entry) return;
    if (container.dataset.vrActive === 'true') return;

    const attempt = entry.video.play();
    if (!attempt || typeof attempt.then !== 'function') {
      revealEntry(entry, token);
      return;
    }

    attempt
      .then(() => {
        clearGestureUnlock();
        revealEntry(entry, token);
      })
      .catch(() => {
        if (token !== loadToken || activeEntry !== entry) return;
        clearGestureUnlock();
        const retry = () => {
          clearGestureUnlock();
          tryStartPlayback(entry, token);
        };
        window.addEventListener('pointerdown', retry, { once: true, passive: true });
        window.addEventListener('keydown', retry, { once: true });
        gestureUnlockCleanup = () => {
          window.removeEventListener('pointerdown', retry);
          window.removeEventListener('keydown', retry);
        };
      });
  }

  function hideActive() {
    clearGestureUnlock();
    stopFramePump();
    if (activeEntry) {
      activeEntry.video.pause();
      activeEntry = null;
    }
    mesh.visible = false;
    material.opacity = 0;
    material.transparent = true;
    material.map = null;
    material.needsUpdate = true;
    viewer.needsUpdate();
  }

  function cancelCrossfade(state: ActiveOverrideState) {
    if (!state.crossfadeActive) return;
    state.crossfadeActive = false;
    overrideBlendMesh.visible = false;
    overrideBlendMaterial.opacity = 0;
    overrideBlendMaterial.map = null;
    overrideBlendMaterial.needsUpdate = true;
    state.standbyVideo?.pause();
  }

  function cleanupOverrideImmediate() {
    const current = activeOverride;
    if (!current) return;
    activeOverride = null;
    if (current.rafId) {
      window.cancelAnimationFrame(current.rafId);
      current.rafId = 0;
    }
    current.cleanupListeners();
    current.video.pause();
    current.video.removeAttribute('src');
    current.video.load();
    current.texture.dispose();
    if (current.standbyVideo) {
      current.standbyVideo.pause();
      current.standbyVideo.removeAttribute('src');
      current.standbyVideo.load();
    }
    current.standbyTexture?.dispose();
    overrideMesh.visible = false;
    overrideMaterial.opacity = 0;
    overrideMaterial.map = null;
    overrideMaterial.needsUpdate = true;
    overrideBlendMesh.visible = false;
    overrideBlendMaterial.opacity = 0;
    overrideBlendMaterial.map = null;
    overrideBlendMaterial.needsUpdate = true;
    viewer.needsUpdate();
  }

  function resumeBackgroundVideoIfReady() {
    if (!activeEntry || !activeEntry.ready || container.dataset.vrActive === 'true' || document.hidden) return;
    void activeEntry.video.play().catch(() => {});
    if (mesh.visible && !rafId && !vfcId) {
      pumpFrames(activeEntry, loadToken);
    }
  }

  function pumpOverride(state: ActiveOverrideState) {
    const tick = (now: number) => {
      state.rafId = 0;
      if (activeOverride !== state || state.token !== overrideToken) return;

      if (document.hidden || container.dataset.vrActive === 'true') {
        if (!state.video.paused) state.video.pause();
        if (state.standbyVideo && !state.standbyVideo.paused) state.standbyVideo.pause();
        state.rafId = window.requestAnimationFrame(tick);
        return;
      }

      if (state.fadeMode === 'in') {
        const t = state.fadeDurationMs <= 0 ? 1 : Math.min(1, (now - state.fadeStartMs) / state.fadeDurationMs);
        const eased = 1 - Math.pow(1 - t, 3);
        overrideMaterial.opacity = state.fadeFromOpacity + (1 - state.fadeFromOpacity) * eased;
        if (t >= 1) {
          overrideMaterial.opacity = 1;
          state.fadeMode = 'none';
          if (activeEntry && !activeEntry.video.paused) {
            stopFramePump();
            activeEntry.video.pause();
          }
        }
      } else if (state.fadeMode === 'out') {
        const t = state.fadeDurationMs <= 0 ? 1 : Math.min(1, (now - state.fadeStartMs) / state.fadeDurationMs);
        const eased = 1 - Math.pow(1 - t, 3);
        overrideMaterial.opacity = Math.max(0, state.fadeFromOpacity * (1 - eased));
        if (t >= 1) {
          const done = state.onFadeOutDone;
          cleanupOverrideImmediate();
          done?.();
          return;
        }
      }

      if (state.fadeMode !== 'out') {
        if (state.video.paused && !state.video.ended) {
          void state.video.play().catch(() => {});
        }
        const loop = state.loopRange;
        if (loop) {
          const xfadeSec = loop.crossfadeSec ?? 0;
          if (xfadeSec > 0 && state.standbyVideo && state.standbyTexture) {
            if (!state.crossfadeActive) {
              if (state.standbyReady && state.video.currentTime >= loop.end - xfadeSec) {
                state.crossfadeActive = true;
                state.crossfadeStartMs = now;
                state.crossfadeDurationMs = xfadeSec * 1000;
                overrideBlendMaterial.map = state.standbyTexture;
                overrideBlendMaterial.opacity = 0;
                overrideBlendMaterial.needsUpdate = true;
                overrideBlendMesh.visible = true;
                void state.standbyVideo.play().catch(() => {});
              } else if (state.video.currentTime >= loop.end) {
                state.video.currentTime = loop.start;
              }
            } else {
              const t = Math.min(1, (now - state.crossfadeStartMs) / Math.max(100, state.crossfadeDurationMs));
              const smooth = t * t * (3 - 2 * t);
              overrideBlendMaterial.opacity = smooth;
              if (t >= 1) {
                const prevVideo = state.video;
                const prevTexture = state.texture;
                state.video = state.standbyVideo;
                state.texture = state.standbyTexture;
                state.standbyVideo = prevVideo;
                state.standbyTexture = prevTexture;

                overrideMaterial.map = state.texture;
                overrideMaterial.opacity = 1;
                overrideMaterial.needsUpdate = true;

                overrideBlendMesh.visible = false;
                overrideBlendMaterial.opacity = 0;
                overrideBlendMaterial.map = null;
                overrideBlendMaterial.needsUpdate = true;
                state.crossfadeActive = false;

                state.standbyReady = false;
                state.standbyVideo.pause();
                state.standbyVideo.currentTime = loop.start;
              }
            }
          } else if (state.video.currentTime >= loop.end) {
            state.video.currentTime = loop.start;
          }
        }
        state.onTimeUpdate?.(state.video.currentTime, state.video.duration || 0);
      }

      viewer.needsUpdate();
      state.rafId = window.requestAnimationFrame(tick);
    };

    state.rafId = window.requestAnimationFrame(tick);
  }

  function startOverride(src: string, options: OverrideVideoOptions = {}) {
    cleanupOverrideImmediate();
    const token = ++overrideToken;

    const video = document.createElement('video') as VideoWithFrameCallback;
    video.muted = true;
    video.defaultMuted = true;
    video.loop = false;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    video.preload = 'auto';
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    video.src = withPanoramaVersion(src);

    const texture = new VideoTexture(video);
    texture.colorSpace = targetColorSpace;
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    texture.generateMipmaps = false;

    const onCanPlay = () => {
      if (activeOverride?.token !== token) return;
      if (state.readyNotified) return;
      state.readyNotified = true;
      overrideMaterial.map = texture;
      overrideMaterial.opacity = 0;
      overrideMaterial.needsUpdate = true;
      overrideMesh.visible = true;
      state.fadeMode = 'in';
      state.fadeStartMs = performance.now();
      state.fadeFromOpacity = 0;
      void video.play().catch(() => {});
      state.onReady?.();
      pumpOverride(state);
    };

    const onEnded = (event: Event) => {
      if (activeOverride?.token !== token || state.endedNotified) return;
      if (event.target !== state.video) return;
      if (state.loopRange) {
        state.video.currentTime = state.loopRange.start;
        void state.video.play().catch(() => {});
        return;
      }
      state.endedNotified = true;
      state.onEnded?.();
    };

    const onError = () => {
      if (activeOverride?.token !== token) return;
      const errCb = state.onError;
      cleanupOverrideImmediate();
      resumeBackgroundVideoIfReady();
      errCb?.();
    };

    let standbyVideo: VideoWithFrameCallback | undefined;
    let standbyTexture: VideoTexture | undefined;
    let cleanupStandby: (() => void) | undefined;

    if (options.loopRange?.crossfadeSec && options.loopRange.crossfadeSec > 0) {
      const loopStart = options.loopRange.start;
      const bv = document.createElement('video') as VideoWithFrameCallback;
      bv.muted = true;
      bv.defaultMuted = true;
      bv.loop = false;
      bv.playsInline = true;
      bv.crossOrigin = 'anonymous';
      bv.preload = 'auto';
      bv.setAttribute('playsinline', '');
      bv.setAttribute('muted', '');
      bv.src = withPanoramaVersion(src);

      const bt = new VideoTexture(bv);
      bt.colorSpace = targetColorSpace;
      bt.minFilter = LinearFilter;
      bt.magFilter = LinearFilter;
      bt.generateMipmaps = false;

      let parkedOnce = false;
      const onStandbyMeta = () => {
        if (activeOverride?.token !== token || parkedOnce) return;
        parkedOnce = true;
        bv.pause();
        bv.currentTime = loopStart;
      };
      const onStandbySeeked = (event: Event) => {
        if (activeOverride?.token !== token) return;
        if (event.target === state.standbyVideo) {
          state.standbyReady = true;
        }
      };

      bv.addEventListener('loadedmetadata', onStandbyMeta);
      bv.addEventListener('canplay', onStandbyMeta);
      bv.addEventListener('seeked', onStandbySeeked);
      bv.addEventListener('ended', onEnded);
      video.addEventListener('seeked', onStandbySeeked);
      bv.load();

      standbyVideo = bv;
      standbyTexture = bt;
      cleanupStandby = () => {
        bv.removeEventListener('loadedmetadata', onStandbyMeta);
        bv.removeEventListener('canplay', onStandbyMeta);
        bv.removeEventListener('seeked', onStandbySeeked);
        bv.removeEventListener('ended', onEnded);
        video.removeEventListener('seeked', onStandbySeeked);
      };
    }

    const state: ActiveOverrideState = {
      token,
      video,
      texture,
      standbyVideo,
      standbyTexture,
      standbyReady: false,
      crossfadeActive: false,
      crossfadeStartMs: 0,
      crossfadeDurationMs: 0,
      loopRange: options.loopRange ?? null,
      fadeMode: 'none',
      fadeStartMs: 0,
      fadeDurationMs: options.fadeInMs ?? 420,
      fadeFromOpacity: 0,
      rafId: 0,
      readyNotified: false,
      endedNotified: false,
      onReady: options.onReady,
      onTimeUpdate: options.onTimeUpdate,
      onEnded: options.onEnded,
      onError: options.onError,
      cleanupListeners: () => {
        video.removeEventListener('canplay', onCanPlay);
        video.removeEventListener('loadeddata', onCanPlay);
        video.removeEventListener('ended', onEnded);
        video.removeEventListener('error', onError);
        cleanupStandby?.();
      },
    };

    activeOverride = state;
    video.addEventListener('canplay', onCanPlay);
    video.addEventListener('loadeddata', onCanPlay);
    video.addEventListener('ended', onEnded);
    video.addEventListener('error', onError);
    video.load();
  }

  function setOverrideLoop(loopRange: OverrideVideoLoopRange | null) {
    if (!activeOverride) return;
    activeOverride.loopRange = loopRange;
    if (!loopRange) {
      cancelCrossfade(activeOverride);
    }
  }

  function seekOverride(seconds: number) {
    if (!activeOverride) return;
    cancelCrossfade(activeOverride);
    activeOverride.endedNotified = false;
    activeOverride.video.currentTime = Math.max(0, seconds);
    if (activeOverride.video.paused) {
      void activeOverride.video.play().catch(() => {});
    }
    viewer.needsUpdate();
  }

  function stopOverride(fadeOutMs = 460): Promise<void> {
    const current = activeOverride;
    if (!current) return Promise.resolve();
    cancelCrossfade(current);
    resumeBackgroundVideoIfReady();
    if (fadeOutMs <= 0 || !overrideMesh.visible || overrideMaterial.opacity <= 0.01) {
      cleanupOverrideImmediate();
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      current.loopRange = null;
      current.fadeMode = 'out';
      current.fadeStartMs = performance.now();
      current.fadeDurationMs = fadeOutMs;
      current.fadeFromOpacity = overrideMaterial.opacity;
      current.onFadeOutDone = resolve;
      if (!current.rafId) {
        pumpOverride(current);
      }
    });
  }

  function setScene(scene: Scene | undefined) {
    cleanupOverrideImmediate();
    const nextId = scene?.videoPanorama ? scene.id : null;
    if (nextId === activeSceneId && nextId !== null && activeEntry) {
      return;
    }

    const token = ++loadToken;
    activeSceneId = nextId;
    hideActive();

    if (!scene?.videoPanorama) return;

    const entry = getOrCreateEntry(scene.id);
    activeEntry = entry;

    if (entry.ready && entry.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      tryStartPlayback(entry, token);
      return;
    }

    const onCanPlay = () => {
      cleanupListeners();
      tryStartPlayback(entry, token);
    };
    const onError = () => {
      cleanupListeners();
      const idx = cache.indexOf(entry);
      if (idx !== -1) cache.splice(idx, 1);
      if (token === loadToken && activeEntry === entry) {
        hideActive();
      }
      disposeEntry(entry);
    };
    const cleanupListeners = () => {
      entry.video.removeEventListener('canplay', onCanPlay);
      entry.video.removeEventListener('loadeddata', onCanPlay);
      entry.video.removeEventListener('error', onError);
    };

    entry.video.addEventListener('canplay', onCanPlay);
    entry.video.addEventListener('loadeddata', onCanPlay);
    entry.video.addEventListener('error', onError);
    if (entry.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      onCanPlay();
    } else if (entry.video.networkState === HTMLMediaElement.NETWORK_EMPTY) {
      entry.video.load();
    }
  }

  function onVisibilityChange() {
    if (!activeEntry) return;
    if (document.hidden) {
      activeEntry.video.pause();
    } else if (container.dataset.vrActive !== 'true') {
      void activeEntry.video.play().catch(() => {});
      if (mesh.visible && !rafId && !vfcId) {
        pumpFrames(activeEntry, loadToken);
      }
    }
  }

  document.addEventListener('visibilitychange', onVisibilityChange);

  function dispose() {
    loadToken++;
    overrideToken++;
    document.removeEventListener('visibilitychange', onVisibilityChange);
    cleanupOverrideImmediate();
    hideActive();
    for (const entry of cache) {
      disposeEntry(entry);
    }
    cache.length = 0;
    if (typeof rendererInternal.removeObject === 'function') {
      rendererInternal.removeObject(mesh);
      rendererInternal.removeObject(overrideMesh);
      rendererInternal.removeObject(overrideBlendMesh);
    } else {
      mesh.removeFromParent();
      overrideMesh.removeFromParent();
      overrideBlendMesh.removeFromParent();
    }
    geometry.dispose();
    material.dispose();
    overrideGeometry.dispose();
    overrideMaterial.dispose();
    overrideBlendGeometry.dispose();
    overrideBlendMaterial.dispose();
  }

  return {
    setScene,
    startOverride,
    setOverrideLoop,
    seekOverride,
    stopOverride,
    dispose,
  };
}
