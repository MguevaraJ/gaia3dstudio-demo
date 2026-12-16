import type { Viewer } from '@photo-sphere-viewer/core';
import {
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  NoColorSpace,
  SphereGeometry,
  SRGBColorSpace,
  TextureLoader,
  type ColorSpace,
  type Texture,
} from 'three';

export interface ImageOverrideOptions {
  fadeMs?: number;
  onReady?: () => void;
  onError?: () => void;
}

export function createPanoramaImageOverlay(viewer: Viewer) {
  const v0 = viewer.dataHelper.sphericalCoordsToVector3({ yaw: 0, pitch: 0 });
  const rotY = Math.atan2(v0.z, -v0.x);

  const rendererInternal = viewer.renderer as unknown as {
    addObject?: (obj: Mesh) => void;
    removeObject?: (obj: Mesh) => void;
    scene?: { add: (obj: Mesh) => void };
    renderer?: { outputColorSpace?: ColorSpace };
  };
  const targetColorSpace: ColorSpace =
    rendererInternal.renderer?.outputColorSpace === SRGBColorSpace ? SRGBColorSpace : NoColorSpace;

  const baseGeo = new SphereGeometry(9.45, 64, 40);
  baseGeo.scale(-1, 1, 1);
  const baseMat = new MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
    transparent: true,
    opacity: 0,
    depthTest: false,
    depthWrite: false,
  });
  const baseMesh = new Mesh(baseGeo, baseMat);
  baseMesh.name = 'PanoramaImageOverrideBase';
  baseMesh.rotation.y = rotY;
  baseMesh.renderOrder = 103;
  baseMesh.visible = false;

  const fadeGeo = new SphereGeometry(9.42, 64, 40);
  fadeGeo.scale(-1, 1, 1);
  const fadeMat = new MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
    transparent: true,
    opacity: 0,
    depthTest: false,
    depthWrite: false,
  });
  const fadeMesh = new Mesh(fadeGeo, fadeMat);
  fadeMesh.name = 'PanoramaImageOverrideFade';
  fadeMesh.rotation.y = rotY;
  fadeMesh.renderOrder = 104;
  fadeMesh.visible = false;

  if (typeof rendererInternal.addObject === 'function') {
    rendererInternal.addObject(baseMesh);
    rendererInternal.addObject(fadeMesh);
  } else {
    rendererInternal.scene?.add(baseMesh);
    rendererInternal.scene?.add(fadeMesh);
  }

  const loader = new TextureLoader();
  loader.setCrossOrigin('anonymous');

  const textureCache = new Map<string, Texture>();
  const inflight = new Map<string, Promise<Texture>>();

  let activeSrc: string | null = null;
  let opToken = 0;
  let rafId = 0;
  let disposed = false;

  function stopAnim() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function loadTexture(src: string): Promise<Texture> {
    const cached = textureCache.get(src);
    if (cached) return Promise.resolve(cached);
    const pending = inflight.get(src);
    if (pending) return pending;

    const promise = loader.loadAsync(src).then((tex) => {
      inflight.delete(src);
      if (disposed) {
        tex.dispose();
        throw new Error('disposed');
      }
      tex.colorSpace = targetColorSpace;
      tex.minFilter = LinearFilter;
      tex.magFilter = LinearFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      textureCache.set(src, tex);
      return tex;
    }).catch((err) => {
      inflight.delete(src);
      throw err;
    });

    inflight.set(src, promise);
    return promise;
  }

  function preload(src: string) {
    if (disposed || textureCache.has(src) || inflight.has(src)) return;
    void loadTexture(src).catch(() => {});
  }

  function easeOutCubic(t: number): number {
    const inv = 1 - t;
    return 1 - inv * inv * inv;
  }

  function setImage(src: string, options: ImageOverrideOptions = {}) {
    if (disposed) return;
    const token = ++opToken;
    const fadeMs = Math.max(0, options.fadeMs ?? 420);

    if (activeSrc === src && baseMesh.visible && baseMat.opacity >= 0.99 && !fadeMesh.visible) {
      options.onReady?.();
      return;
    }

    void loadTexture(src).then((texture) => {
      if (disposed || token !== opToken) return;
      stopAnim();
      activeSrc = src;

      const hasBase = baseMesh.visible && baseMat.map !== null && baseMat.opacity > 0.02;

      if (fadeMs === 0) {
        fadeMesh.visible = false;
        fadeMat.map = null;
        fadeMat.opacity = 0;
        baseMat.map = texture;
        baseMat.opacity = 1;
        baseMat.needsUpdate = true;
        baseMesh.visible = true;
        viewer.needsUpdate();
        options.onReady?.();
        return;
      }

      const startMs = performance.now();

      if (hasBase) {
        fadeMat.map = texture;
        fadeMat.opacity = 0;
        fadeMat.needsUpdate = true;
        fadeMesh.visible = true;

        const step = (now: number) => {
          if (disposed || token !== opToken) return;
          const progress = Math.min(1, (now - startMs) / fadeMs);
          fadeMat.opacity = easeOutCubic(progress);
          viewer.needsUpdate();
          if (progress < 1) {
            rafId = window.requestAnimationFrame(step);
          } else {
            rafId = 0;
            baseMat.map = texture;
            baseMat.opacity = 1;
            baseMat.needsUpdate = true;
            baseMesh.visible = true;
            fadeMesh.visible = false;
            fadeMat.map = null;
            fadeMat.opacity = 0;
            viewer.needsUpdate();
            options.onReady?.();
          }
        };
        rafId = window.requestAnimationFrame(step);
      } else {
        fadeMesh.visible = false;
        fadeMat.map = null;
        fadeMat.opacity = 0;
        baseMat.map = texture;
        baseMat.opacity = 0;
        baseMat.needsUpdate = true;
        baseMesh.visible = true;

        const step = (now: number) => {
          if (disposed || token !== opToken) return;
          const progress = Math.min(1, (now - startMs) / fadeMs);
          baseMat.opacity = easeOutCubic(progress);
          viewer.needsUpdate();
          if (progress < 1) {
            rafId = window.requestAnimationFrame(step);
          } else {
            rafId = 0;
            baseMat.opacity = 1;
            viewer.needsUpdate();
            options.onReady?.();
          }
        };
        rafId = window.requestAnimationFrame(step);
      }
    }).catch(() => {
      if (disposed || token !== opToken) return;
      options.onError?.();
    });
  }

  function clearImage(fadeOutMs = 340) {
    if (disposed) return;
    const token = ++opToken;
    stopAnim();
    activeSrc = null;

    if (!baseMesh.visible && !fadeMesh.visible) return;

    if (fadeOutMs <= 0) {
      baseMesh.visible = false;
      baseMat.opacity = 0;
      baseMat.map = null;
      fadeMesh.visible = false;
      fadeMat.opacity = 0;
      fadeMat.map = null;
      viewer.needsUpdate();
      return;
    }

    if (fadeMesh.visible && fadeMat.map && fadeMat.opacity > 0.45) {
      baseMat.map = fadeMat.map;
      baseMat.opacity = fadeMat.opacity;
      baseMat.needsUpdate = true;
      baseMesh.visible = true;
    }
    fadeMesh.visible = false;
    fadeMat.opacity = 0;
    fadeMat.map = null;

    const fromOpacity = baseMat.opacity;
    const startMs = performance.now();

    const step = (now: number) => {
      if (disposed || token !== opToken) return;
      const progress = Math.min(1, (now - startMs) / fadeOutMs);
      baseMat.opacity = fromOpacity * (1 - easeOutCubic(progress));
      viewer.needsUpdate();
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        rafId = 0;
        baseMesh.visible = false;
        baseMat.opacity = 0;
        baseMat.map = null;
        viewer.needsUpdate();
      }
    };
    rafId = window.requestAnimationFrame(step);
  }

  function dispose() {
    disposed = true;
    opToken++;
    stopAnim();
    activeSrc = null;
    for (const tex of textureCache.values()) {
      tex.dispose();
    }
    textureCache.clear();
    inflight.clear();
    if (typeof rendererInternal.removeObject === 'function') {
      rendererInternal.removeObject(baseMesh);
      rendererInternal.removeObject(fadeMesh);
    } else {
      baseMesh.removeFromParent();
      fadeMesh.removeFromParent();
    }
    baseGeo.dispose();
    baseMat.dispose();
    fadeGeo.dispose();
    fadeMat.dispose();
  }

  return {
    preload,
    setImage,
    clearImage,
    dispose,
  };
}
