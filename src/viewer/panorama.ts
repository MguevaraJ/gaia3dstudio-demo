import { Viewer, type utils } from '@photo-sphere-viewer/core';
import { EquirectangularTilesAdapter } from '@photo-sphere-viewer/equirectangular-tiles-adapter';
import { VirtualTourPlugin } from '@photo-sphere-viewer/virtual-tour-plugin';
import '@photo-sphere-viewer/core/index.css';
import '@photo-sphere-viewer/virtual-tour-plugin/index.css';
import { gaiaExperience, type ExperienceConfig, type Scene, type SceneId, type ScenePoint, type SceneProduct } from '../tour/manifest';
import { computeFloorHotspotHomography, resolveHotspotPlacement } from './hotspot-perspective';
import {
  getAdaptiveTileLevels,
  preloadImage,
  scheduleAdjacentPreload,
  warmSceneOnIntent,
  withPanoramaVersion,
} from './network-loader';
import {
  createOutgoingOverlayDissolver,
  createSphericalAnchor,
  projectAnchor,
  unprojectScreenToSpherical,
  type OverlayMargins,
  type PanoramaWalkState,
  type WorldPoint3D,
} from './spatial-overlays';
import { createPointHotspotsController, type PointHotspotEditCallbacks } from './point-hotspots';
import { createTourHotspotsController, type TourHotspotEditCallbacks } from './tour-hotspots';
import {
  createPanoramaVideoOverlay,
  type OverrideVideoLoopRange,
  type OverrideVideoOptions,
} from './panorama-video';
import {
  createPanoramaImageOverlay,
  type ImageOverrideOptions,
} from './panorama-image-override';

export interface PanoramaCameraState {
  yaw: number;
  pitch: number;
  vFovDeg: number;
  width: number;
  height: number;
}

export interface PanoramaTransitionLoader {
  schedule(label?: string, delayMs?: number): number;
  complete(token: number): void;
}

export function panoramaPath(id: SceneId) {
  const base = (import.meta.env.VITE_PANORAMA_BASE_URL || `${import.meta.env.BASE_URL}panoramas`).replace(/\/+$/, '');
  return `${base}/${id}`;
}

export function createPanorama(
  container: HTMLElement,
  onHotspot: (id: SceneId) => void,
  onSceneChange: (id: SceneId) => void,
  onViewChange: (yawDelta: number, pitchDelta: number) => void,
  onProductHotspot?: (product: SceneProduct) => void,
  onPointHotspot?: (point: ScenePoint) => void,
  experience: Pick<ExperienceConfig, 'scenes' | 'tileLevels' | 'homeView'> = gaiaExperience,
  transitionLoader?: PanoramaTransitionLoader,
) {
  const { scenes: activeScenes, tileLevels: activeTileLevels, homeView: activeHomeView } = experience;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const isReducedMotion = () =>
    motion.matches || container.closest<HTMLElement>('#tour')?.dataset.reducedMotion === 'true';
  interface ActiveTileTracker {
    sceneId: SceneId;
    collecting: boolean;
    settled: boolean;
    requestedCount: number;
    inFlightCount: number;
    trackedUrls: Set<string>;
    loaderSawTile: boolean;
    fallbackPreloads: Promise<void>[];
    listeners: Set<() => void>;
  }

  const activeLevels = getAdaptiveTileLevels(activeTileLevels);
  const initialSceneId = activeScenes[0].id;
  let initialTilesSettled = false;
  let activeTileTracker: ActiveTileTracker | undefined;
  let sceneGeneration = 0;
  let expectedSceneId: SceneId | undefined;
  let sceneAbortController = new AbortController();
  let navToken = 0;
  let activeSetNodePromise: Promise<unknown> | undefined;

  function createAbortError(): Error {
    return new DOMException('Stale scene tile request aborted', 'AbortError');
  }

  function advanceSceneGeneration(nextSceneId: SceneId) {
    sceneGeneration++;
    expectedSceneId = nextSceneId;
    sceneAbortController.abort();
    sceneAbortController = new AbortController();
  }

  function startTileTracking(sceneId: SceneId): ActiveTileTracker {
    if (activeTileTracker && !activeTileTracker.settled) {
      activeTileTracker.settled = true;
      activeTileTracker.collecting = false;
      for (const listener of activeTileTracker.listeners) listener();
      activeTileTracker.listeners.clear();
    }
    const tracker: ActiveTileTracker = {
      sceneId,
      collecting: true,
      settled: false,
      requestedCount: 0,
      inFlightCount: 0,
      trackedUrls: new Set(),
      loaderSawTile: false,
      fallbackPreloads: [],
      listeners: new Set(),
    };
    activeTileTracker = tracker;
    return tracker;
  }

  const sceneById = new Map<SceneId, Scene>(activeScenes.map((scene) => [scene.id, scene]));
  const panoramaRootPrefix = `${panoramaPath(initialSceneId).slice(0, -initialSceneId.length)}`;
  const scenePathPrefix = new Map<SceneId, string>(
    activeScenes.map((scene) => [scene.id, `${panoramaPath(scene.id)}/`]),
  );
  const nodes = new Map(activeScenes.map((scene) => {
    const path = panoramaPath(scene.id);
    return [scene.id, {
      ...scene,
      links: [],
      panorama: {
        baseUrl: withPanoramaVersion(`${path}/preview.jpg`),
        levels: activeLevels,
        tileUrl: (col: number, row: number, level: number) => {
          if (expectedSceneId && expectedSceneId !== scene.id) {
            return null;
          }
          const url = withPanoramaVersion(`${path}/${activeLevels[level].width}/${col}-${row}.jpg`);
          const tracker = activeTileTracker;
          if (tracker && !tracker.settled && tracker.collecting && tracker.sceneId === scene.id) {
            tracker.requestedCount++;
            tracker.trackedUrls.add(url);
            for (const listener of tracker.listeners) listener();
            queueMicrotask(() => {
              if (!tracker.settled && !tracker.loaderSawTile) {
                tracker.fallbackPreloads.push(preloadImage(url, 'high'));
              }
            });
          }
          return url;
        },
      },
    }];
  }));

  let viewerRef: Viewer | undefined;
  let walkAnimFrame = 0;
  const walkState: PanoramaWalkState = { x: 0, y: 0, z: 0, progress: 0, active: false };

  function resetWalkState() {
    if (walkAnimFrame) {
      window.cancelAnimationFrame(walkAnimFrame);
      walkAnimFrame = 0;
    }
    walkState.x = 0;
    walkState.y = 0;
    walkState.z = 0;
    walkState.progress = 0;
    walkState.active = false;
  }

  function readCameraState(): PanoramaCameraState {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!viewerRef) {
      return { yaw: activeHomeView.yaw, pitch: activeHomeView.pitch, vFovDeg: 65, width, height };
    }
    const { yaw, pitch } = viewerRef.getPosition();
    return { yaw, pitch, vFovDeg: viewerRef.state.vFov, width, height };
  }

  const viewer = new Viewer({
    container,
    rendererParameters: { alpha: false, antialias: true, preserveDrawingBuffer: true },
    adapter: EquirectangularTilesAdapter.withConfig({ baseBlur: false, showErrorTile: false }),
    defaultYaw: activeHomeView.yaw,
    defaultPitch: activeHomeView.pitch,
    defaultZoomLvl: activeHomeView.zoom,
    moveInertia: !motion.matches,
    navbar: false,
    keyboard: false,
    lang: {
      loading: 'Cargando panorama…',
      loadError: 'No se pudo cargar el panorama.',
      webglError: 'El navegador no permite mostrar la vista 360°.',
    },
    plugins: [VirtualTourPlugin.withConfig({
      dataMode: 'server',
      getNode(id) {
        const node = nodes.get(id as SceneId);
        if (!node) throw new Error(`Escena desconocida: ${id}`);
        return node;
      },
      renderMode: '2d',
      preload: false,
      showLinkTooltip: false,
      transitionOptions(toNode, fromNode) {
        const link = sceneById.get(fromNode?.id as SceneId)?.links.find(({ nodeId }) => nodeId === toNode.id);
        return {
          showLoader: false,
          effect: 'none',
          rotation: false,
          speed: 0,
          rotateTo: { yaw: link?.arrivalYaw ?? activeHomeView.yaw, pitch: activeHomeView.pitch },
          zoomTo: activeHomeView.zoom,
        };
      },
    })],
  });

  viewerRef = viewer;
  const textureLoader = viewer.textureLoader;
  const origLoadImage = textureLoader.loadImage.bind(textureLoader);
  textureLoader.loadImage = ((...args: Parameters<typeof textureLoader.loadImage>) => {
    const [url] = args;
    const isPanoramaAsset = typeof url === 'string' && url.startsWith(panoramaRootPrefix);
    if (isPanoramaAsset && expectedSceneId) {
      const expectedPrefix = scenePathPrefix.get(expectedSceneId);
      if (expectedPrefix && !url.startsWith(expectedPrefix)) {
        return Promise.reject(createAbortError());
      }
    }

    const requestGen = sceneGeneration;
    const signal = sceneAbortController.signal;
    const tracker = activeTileTracker;
    const isTrackedTile =
      tracker !== undefined &&
      !tracker.settled &&
      typeof url === 'string' &&
      tracker.trackedUrls.has(url);

    if (isTrackedTile && tracker) {
      tracker.loaderSawTile = true;
      tracker.inFlightCount++;
    }

    const rawPromise = origLoadImage(...args);
    const finalizeTracked = () => {
      if (isTrackedTile && tracker && typeof url === 'string') {
        tracker.trackedUrls.delete(url);
        tracker.inFlightCount = Math.max(0, tracker.inFlightCount - 1);
        for (const listener of tracker.listeners) listener();
      }
    };

    if (!isPanoramaAsset) {
      return isTrackedTile ? rawPromise.finally(finalizeTracked) : rawPromise;
    }

    return new Promise<Awaited<ReturnType<typeof origLoadImage>>>((resolve, reject) => {
      let settled = false;
      const onAbort = () => {
        if (settled) return;
        settled = true;
        finalizeTracked();
        reject(createAbortError());
      };

      if (signal.aborted || sceneGeneration !== requestGen) {
        onAbort();
        return;
      }

      signal.addEventListener('abort', onAbort, { once: true });
      rawPromise.then(
        (img) => {
          signal.removeEventListener('abort', onAbort);
          if (settled) return;
          settled = true;
          finalizeTracked();
          if (signal.aborted || sceneGeneration !== requestGen) {
            reject(createAbortError());
            return;
          }
          resolve(img);
        },
        (err) => {
          signal.removeEventListener('abort', onAbort);
          if (settled) return;
          settled = true;
          finalizeTracked();
          reject(signal.aborted || sceneGeneration !== requestGen ? createAbortError() : err);
        },
      );
    });
  }) as typeof textureLoader.loadImage;

  const tour = viewer.getPlugin<VirtualTourPlugin>(VirtualTourPlugin);
  if (!tour) throw new Error('El navegador no permite mostrar la vista 360°.');

  const videoOverlay = createPanoramaVideoOverlay(viewer, container, panoramaPath);
  const imageOverlay = createPanoramaImageOverlay(viewer);

  const tourHotspots = createTourHotspotsController({
    container,
    scenes: activeScenes,
    tileLevels: activeTileLevels,
    panoramaPath,
    getCameraState: readCameraState,
    getWalkState: () => walkState,
    onHotspot,
  });

  const pointHotspots = createPointHotspotsController({
    container,
    scenes: activeScenes,
    getCameraState: readCameraState,
    getWalkState: () => walkState,
    onPointHotspot,
  });

  const crossfadeCanvas = document.createElement('canvas');
  crossfadeCanvas.className = 'scene-crossfade';
  crossfadeCanvas.setAttribute('aria-hidden', 'true');
  const crossfadeCtx = crossfadeCanvas.getContext('2d');

  container.append(crossfadeCanvas);
  const overlayDissolver = createOutgoingOverlayDissolver(container);
  let crossfadeAnim: Animation | undefined;

  function copyGlToCrossfade(): boolean {
    if (!crossfadeCtx) return false;
    const glCanvas = container.querySelector<HTMLCanvasElement>('.psv-canvas');
    if (!glCanvas || !glCanvas.width || !glCanvas.height) return false;
    try {
      if (crossfadeCanvas.width !== glCanvas.width) crossfadeCanvas.width = glCanvas.width;
      if (crossfadeCanvas.height !== glCanvas.height) crossfadeCanvas.height = glCanvas.height;
      crossfadeCtx.clearRect(0, 0, crossfadeCanvas.width, crossfadeCanvas.height);
      crossfadeCtx.drawImage(glCanvas, 0, 0);
      const glStages = container.querySelectorAll<HTMLElement>('.kiosk-stage:not([hidden])');
      glStages.forEach((stageEl) => {
        const stageGl = stageEl.querySelector<HTMLCanvasElement>('.kiosk-webgl-layer');
        if (stageGl && stageGl.width && stageGl.height) {
          crossfadeCtx.drawImage(stageGl, 0, 0, crossfadeCanvas.width, crossfadeCanvas.height);
        }
      });
      return true;
    } catch {
      return false;
    }
  }

  function captureOutgoingFrame(maxWaitMs = 140): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      let done = false;
      const cleanup = () => {
        viewer.removeEventListener('render', onRender);
        window.clearTimeout(timer);
      };
      const onRender = () => {
        if (done) return;
        done = true;
        cleanup();
        queueMicrotask(() => {
          resolve(copyGlToCrossfade());
        });
      };
      const timer = window.setTimeout(() => {
        if (done) return;
        done = true;
        cleanup();
        resolve(copyGlToCrossfade());
      }, maxWaitMs);
      viewer.addEventListener('render', onRender);
      viewer.needsUpdate();
    });
  }

  function waitForNextRender(maxWaitMs = 120): Promise<void> {
    return new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        viewer.removeEventListener('render', finish);
        resolve();
      };
      viewer.addEventListener('render', finish);
      window.requestAnimationFrame(() => viewer.needsUpdate());
      window.setTimeout(finish, maxWaitMs);
    });
  }

  function nextAnimationFrame(): Promise<void> {
    return new Promise((resolve) => {
      window.requestAnimationFrame(() => resolve());
    });
  }

  async function waitForTrackedTiles(
    tracker: ActiveTileTracker,
    maxWaitMs: number,
    lockAfterFirstBatch: boolean,
  ): Promise<void> {
    if (tracker.settled) return;
    const deadline = performance.now() + maxWaitMs;

    await waitForNextRender(180);
    await nextAnimationFrame();
    if (!tracker.settled && tracker.requestedCount === 0 && performance.now() < deadline) {
      await waitForNextRender(180);
      await nextAnimationFrame();
    }
    if (lockAfterFirstBatch) {
      tracker.collecting = false;
    }

    while (!tracker.settled && performance.now() < deadline) {
      if (tracker.loaderSawTile) {
        if (tracker.inFlightCount > 0) {
          const remaining = Math.max(50, deadline - performance.now());
          await new Promise<void>((resolve) => {
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              tracker.listeners.delete(check);
              window.clearTimeout(timer);
              resolve();
            };
            const check = () => {
              if (tracker.settled || tracker.inFlightCount === 0) finish();
            };
            tracker.listeners.add(check);
            const timer = window.setTimeout(finish, remaining);
            check();
          });
        }
        if (tracker.settled) break;
        await nextAnimationFrame();
        await waitForNextRender(160);
        await nextAnimationFrame();
        if (tracker.inFlightCount === 0) break;
      } else if (tracker.fallbackPreloads.length > 0) {
        const snapshot = [...tracker.fallbackPreloads];
        await Promise.race([
          Promise.all(snapshot),
          new Promise<void>((resolve) => window.setTimeout(resolve, Math.max(50, deadline - performance.now()))),
        ]);
        await waitForNextRender(160);
        if (tracker.fallbackPreloads.length === snapshot.length) break;
      } else {
        break;
      }
    }

    tracker.settled = true;
    tracker.collecting = false;
    tracker.listeners.clear();
  }

  // Only preload the initial scene preview at boot; adjacent scenes load in idle waterfall after ready.
  void preloadImage(withPanoramaVersion(`${panoramaPath(activeScenes[0].id)}/preview.jpg`), 'high');

  interface ProductHotspotEntry {
    product: SceneProduct;
    vector: ReturnType<typeof viewer.dataHelper.sphericalCoordsToVector3>;
    unitVector: ReturnType<typeof viewer.dataHelper.sphericalCoordsToVector3>;
    anchor: WorldPoint3D;
    pin: HTMLButtonElement;
    halfWidth: number;
    halfHeight: number;
    x: number;
    y: number;
    isEdge: boolean;
  }

  const MARKER_MARGINS: OverlayMargins = { x: 136, top: 68, bottom: 36 };
  const productPools = new Map<SceneId, ProductHotspotEntry[]>();

  for (const scene of activeScenes) {
    if (onProductHotspot && scene.products.length) {
      const entries = scene.products.map((product) => {
        const position = viewer.dataHelper.cleanPosition(product.hotspotPosition ?? product.position);
        const vector = viewer.dataHelper.sphericalCoordsToVector3(position);
        const unitVector = vector.clone().normalize();
        const anchor = createSphericalAnchor(
          position.yaw,
          position.pitch,
          resolveHotspotPlacement(position.pitch) === 'floor',
        );
        const pin = document.createElement('button');
        pin.type = 'button';
        pin.className = 'product-hotspot';
        pin.hidden = true;
        const label = `Ver producto: ${product.label}`;
        pin.title = label;
        pin.setAttribute('aria-label', label);
        pin.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 2 3.5 6.8v10.4L12 22l8.5-4.8V6.8L12 2Z"/><path d="M3.5 6.8 12 11.6l8.5-4.8M12 11.6V22"/></svg>';
        const badge = document.createElement('span');
        badge.textContent = product.label;
        pin.append(badge);
        pin.addEventListener('mousedown', (event) => event.stopPropagation());
        pin.addEventListener('touchstart', (event) => event.stopPropagation(), { passive: true });
        pin.addEventListener('click', () => onProductHotspot(product));
        container.append(pin);
        return { product, vector, unitVector, anchor, pin, halfWidth: 84, halfHeight: 19, x: 0, y: 0, isEdge: false };
      });
      productPools.set(scene.id, entries);
    }
  }

  let currentSceneId: SceneId | undefined;
  let activeTransitionLoaderToken: number | undefined;
  let activeProduct: SceneProduct | undefined;
  let activePoint: ScenePoint | undefined;

  function drawHotspots() {
    const entries = currentSceneId ? productPools.get(currentSceneId) : undefined;
    if (!entries?.length) return;
    const cam = readCameraState();
    const { width, height } = cam;
    if (!width || !height) return;

    if (walkState.active && walkState.progress > 0) {
      const cx = width * 0.5;
      const cy = height * 0.5;
      for (const entry of entries) {
        const { product, anchor, pin, halfWidth, halfHeight } = entry;
        if (product === activeProduct) pin.dataset.suppressed = 'true';
        else delete pin.dataset.suppressed;

        if (entry.isEdge) {
          const outX = entry.x - cx;
          const outY = entry.y - cy;
          const len = Math.hypot(outX, outY) || 1;
          const push = walkState.progress * 76;
          const px = entry.x + (outX / len) * push;
          const py = entry.y + (outY / len) * push;
          if (px < -48 || px > width + 48 || py < -48 || py > height + 48) {
            pin.hidden = true;
            continue;
          }
          pin.hidden = false;
          pin.dataset.edge = 'true';
          pin.style.left = `${px.toFixed(2)}px`;
          pin.style.top = `${py.toFixed(2)}px`;
        } else {
          const proj = projectAnchor(anchor, cam, walkState, {
            x: halfWidth + 28,
            top: halfHeight + 28,
            bottom: halfHeight + 28,
          });
          if (!proj.visible) {
            pin.hidden = true;
            continue;
          }
          pin.hidden = false;
          delete pin.dataset.edge;
          pin.style.left = `${proj.x.toFixed(2)}px`;
          pin.style.top = `${proj.y.toFixed(2)}px`;
          pin.style.opacity = proj.opacity < 0.999 ? proj.opacity.toFixed(3) : '';
        }
      }
      return;
    }

    const edgeGap = 20;
    const edgeRadius = 19;
    const edgeInset = edgeGap + edgeRadius;
    const cx = width / 2;
    const cy = height / 2;
    const maxDx = Math.max(1, cx - edgeInset);
    const maxDy = Math.max(1, cy - edgeInset);

    const camPos = viewer.getPosition();
    const forward = viewer.dataHelper.sphericalCoordsToVector3(camPos).normalize();
    const right = viewer.dataHelper.sphericalCoordsToVector3({ yaw: camPos.yaw + Math.PI / 2, pitch: 0 }).normalize();
    const up = viewer.dataHelper.sphericalCoordsToVector3({ yaw: camPos.yaw, pitch: camPos.pitch + Math.PI / 2 }).normalize();

    for (const entry of entries) {
      const { product, vector, unitVector, pin, halfWidth, halfHeight } = entry;
      pin.hidden = false;
      pin.style.opacity = '';
      if (product === activeProduct) pin.dataset.suppressed = 'true';
      else delete pin.dataset.suppressed;

      const zCam = unitVector.dot(forward);
      const xCam = unitVector.dot(right);
      const yCam = unitVector.dot(up);

      if (zCam > 0 && viewer.renderer.isObjectVisible(vector)) {
        const coords = viewer.dataHelper.vector3ToViewerCoords(vector);
        const dx = coords.x - cx;
        const dy = coords.y - cy;
        const scale = Math.max(Math.abs(dx) / maxDx, Math.abs(dy) / maxDy);

        if (scale <= 1) {
          const minX = Math.min(cx, edgeGap + halfWidth);
          const maxX = Math.max(cx, width - edgeGap - halfWidth);
          const minY = Math.min(cy, edgeGap + halfHeight);
          const maxY = Math.max(cy, height - edgeGap - halfHeight);
          entry.x = Math.min(maxX, Math.max(minX, coords.x));
          entry.y = Math.min(maxY, Math.max(minY, coords.y));
          entry.isEdge = false;
        } else {
          entry.x = cx + dx / scale;
          entry.y = cy + dy / scale;
          entry.isEdge = true;
        }
      } else {
        const dirX = (xCam >= 0 ? 1 : -1) * Math.hypot(xCam, Math.min(0, zCam));
        const dirY = -yCam;
        const dirScale = Math.max(Math.abs(dirX) / maxDx, Math.abs(dirY) / maxDy) || 1;
        entry.x = cx + dirX / dirScale;
        entry.y = cy + dirY / dirScale;
        entry.isEdge = true;
      }
    }

    if (entries.length === 2 && !entries[0].pin.hidden && !entries[1].pin.hidden && entries[0].isEdge && entries[1].isEdge) {
      const [a, b] = entries;
      const minSep = 44;
      if (Math.abs(a.x - b.x) < 10 && Math.abs(a.y - b.y) < minSep) {
        const midY = Math.min(height - edgeInset - minSep / 2, Math.max(edgeInset + minSep / 2, (a.y + b.y) / 2));
        const sign = a.y <= b.y ? -1 : 1;
        a.y = midY + sign * (minSep / 2);
        b.y = midY - sign * (minSep / 2);
      } else if (Math.abs(a.y - b.y) < 10 && Math.abs(a.x - b.x) < minSep) {
        const midX = Math.min(width - edgeInset - minSep / 2, Math.max(edgeInset + minSep / 2, (a.x + b.x) / 2));
        const sign = a.x <= b.x ? -1 : 1;
        a.x = midX + sign * (minSep / 2);
        b.x = midX - sign * (minSep / 2);
      }
    }

    for (const { pin, x, y, isEdge } of entries) {
      if (pin.hidden) continue;
      if (isEdge) pin.dataset.edge = 'true';
      else delete pin.dataset.edge;
      pin.style.left = `${x}px`;
      pin.style.top = `${y}px`;
    }
  }

  function activateSceneHotspots(id: SceneId) {
    if (currentSceneId && currentSceneId !== id) {
      productPools.get(currentSceneId)?.forEach(({ pin }) => {
        pin.hidden = true;
        pin.style.opacity = '';
        delete pin.dataset.suppressed;
      });
    }
    currentSceneId = id;
    activeProduct = undefined;
    activePoint = undefined;

    const prodEntries = productPools.get(id);
    if (prodEntries) {
      for (const entry of prodEntries) {
        entry.pin.hidden = false;
        delete entry.pin.dataset.suppressed;
        entry.halfWidth = Math.ceil(entry.pin.offsetWidth / 2) || 84;
        entry.halfHeight = Math.ceil(entry.pin.offsetHeight / 2) || 19;
      }
    }
    tourHotspots.activateScene(id);
    pointHotspots.activateScene(id);
    drawHotspots();
    viewer.needsUpdate();
  }

  const postRenderListeners = new Set<() => void>();

  viewer.addEventListener('render', () => {
    tourHotspots.sync();
    pointHotspots.sync();
    for (const listener of postRenderListeners) listener();
    drawHotspots();
  });

  tour.addEventListener('node-changed', ({ node }) => {
    const id = node.id as SceneId;
    expectedSceneId = id;
    if (activeTransitionLoaderToken !== undefined) {
      transitionLoader?.complete(activeTransitionLoaderToken);
      activeTransitionLoaderToken = undefined;
    }
    activateSceneHotspots(id);
    imageOverlay.clearImage(0);
    videoOverlay.setScene(sceneById.get(id));
    onSceneChange(id);
    if (initialTilesSettled) {
      scheduleAdjacentPreload(id, panoramaPath, activeScenes, activeTileLevels);
    }
  });

  let previousPosition = viewer.getPosition();
  viewer.addEventListener('position-updated', ({ position }) => {
    const yaw = position.yaw - previousPosition.yaw;
    const pitch = position.pitch - previousPosition.pitch;
    previousPosition = position;
    onViewChange(Math.atan2(Math.sin(yaw), Math.cos(yaw)), pitch);
  });

  container.addEventListener('keydown', (event) => {
    if (event.target !== container || event.altKey || event.ctrlKey || event.metaKey || !tour.getCurrentNode()) return;

    const step = Math.PI / 24;
    const { yaw, pitch } = viewer.getPosition();
    switch (event.key) {
      case 'ArrowLeft': viewer.rotate({ yaw: yaw - step, pitch }); break;
      case 'ArrowRight': viewer.rotate({ yaw: yaw + step, pitch }); break;
      case 'ArrowUp': viewer.rotate({ yaw, pitch: pitch + step }); break;
      case 'ArrowDown': viewer.rotate({ yaw, pitch: pitch - step }); break;
      case '+': case '=': case 'PageUp': viewer.zoomIn(5); break;
      case '-': case 'PageDown': viewer.zoomOut(5); break;
      default: return;
    }
    event.preventDefault();
  });

  let clearPoint: ((immediate?: boolean) => void) | undefined;

  async function pointAt(point: ScenePoint, zoom?: number, persistent = false, onClear?: () => void) {
    clearPoint?.(true);
    activePoint = point;
    pointHotspots.setActivePoint(point);
    const position = viewer.dataHelper.cleanPosition(point.position);
    const anchor = createSphericalAnchor(
      position.yaw,
      position.pitch,
      resolveHotspotPlacement(position.pitch) === 'floor',
    );
    const marker = document.createElement('div');
    marker.className = 'gaia-marker';
    if (point.curiosity) marker.dataset.kind = 'curiosity';
    else if (point.trivia) marker.dataset.kind = 'trivia';
    marker.hidden = true;
    marker.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.textContent = point.label;
    marker.append(label);

    let animation: utils.Animation | undefined;
    function draw() {
      const proj = projectAnchor(anchor, readCameraState(), walkState, MARKER_MARGINS);
      if (!proj.visible) {
        marker.hidden = true;
        return;
      }
      marker.hidden = false;
      marker.style.left = `${proj.x.toFixed(2)}px`;
      marker.style.top = `${proj.y.toFixed(2)}px`;
      if (!marker.dataset.closing) {
        marker.style.opacity = proj.opacity < 0.999 ? proj.opacity.toFixed(3) : '';
      }
    }
    function remove(immediate = false) {
      clearPoint = undefined;
      if (activePoint === point) activePoint = undefined;
      animation?.cancel();
      onClear?.();
      pointHotspots.setActivePoint(activePoint);
      if (!immediate && !marker.hidden && !isReducedMotion()) {
        marker.dataset.closing = 'true';
        window.setTimeout(() => {
          viewer.removeEventListener('render', draw);
          marker.remove();
        }, 220);
      } else {
        viewer.removeEventListener('render', draw);
        marker.remove();
      }
      viewer.needsUpdate();
    }
    clearPoint = remove;

    container.append(marker);
    viewer.addEventListener('render', draw);
    viewer.needsUpdate();

    await viewer.stopAnimation();
    if (clearPoint !== remove) return false;
    if (motion.matches) {
      viewer.rotate(position);
      if (zoom !== undefined) viewer.zoom(zoom);
    } else {
      animation = viewer.animate({ ...position, zoom, speed: 550 });
      const completed = await animation;
      animation = undefined;
      if (clearPoint !== remove) return false;
      if (!completed && !persistent) {
        remove();
        return false;
      }
    }

    return true;
  }

  function easeInOutCubic(t: number): number {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function animateDirectionalWalk(targetYaw: number): Promise<void> {
    if (walkAnimFrame) {
      window.cancelAnimationFrame(walkAnimFrame);
      walkAnimFrame = 0;
    }
    const startPos = viewer.getPosition();
    const startZoom = viewer.getZoomLevel();
    const targetZoom = Math.min(72, startZoom + 18);
    const deltaYaw = Math.atan2(Math.sin(targetYaw - startPos.yaw), Math.cos(targetYaw - startPos.yaw));
    const absDelta = Math.abs(deltaYaw);
    const targetPitch = startPos.pitch * 0.45;
    const durationMs = Math.round(490 + (absDelta / Math.PI) * 190);
    const walkDistance = 3.15;
    const dirX = Math.sin(targetYaw);
    const dirZ = -Math.cos(targetYaw);
    const strideLead = absDelta > Math.PI * 0.5 ? 0.42 : 0;
    const startTime = performance.now();

    walkState.x = 0;
    walkState.y = 0;
    walkState.z = 0;
    walkState.progress = 0;
    walkState.active = true;

    return new Promise<void>((resolve) => {
      const tick = (now: number) => {
        const rawT = Math.min(1, (now - startTime) / durationMs);
        const camEased = easeInOutCubic(rawT);
        const strideRaw = strideLead > 0 ? Math.max(0, (rawT - strideLead) / (1 - strideLead)) : rawT;
        const strideEased = easeInOutCubic(strideRaw);

        walkState.progress = strideEased;
        walkState.x = dirX * walkDistance * strideEased;
        walkState.z = dirZ * walkDistance * strideEased;

        viewer.rotate({
          yaw: startPos.yaw + deltaYaw * camEased,
          pitch: startPos.pitch + (targetPitch - startPos.pitch) * camEased,
        });
        viewer.zoom(startZoom + (targetZoom - startZoom) * camEased);
        viewer.needsUpdate();

        if (rawT < 1) {
          walkAnimFrame = window.requestAnimationFrame(tick);
        } else {
          walkAnimFrame = 0;
          resolve();
        }
      };
      walkAnimFrame = window.requestAnimationFrame(tick);
    });
  }

  const OUTGOING_DOM_OVERLAYS =
    '.tour-hotspot:not([hidden]), .point-hotspot:not([hidden]), .product-hotspot:not([hidden]), .gaia-marker:not([hidden]), .kiosk-stage:not([hidden]) .kiosk-css3d-layer';

  return {
    async goTo(id: SceneId, retry: boolean) {
      const targetPath = panoramaPath(id);
      warmSceneOnIntent(id, targetPath, 0, activeTileLevels);

      const fromId = currentSceneId;
      if (fromId === id && !retry) {
        return true;
      }
      const token = ++navToken;
      const shouldTransition = Boolean(fromId && fromId !== id && container.dataset.vrActive !== 'true');
      const targetName = nodes.get(id)?.name;
      const reduced = isReducedMotion();

      try {
        if (shouldTransition) {
          container.dataset.sceneTransitioning = 'true';
          crossfadeAnim?.cancel();
          crossfadeAnim = undefined;
          overlayDissolver.clear();

          const previewReady = preloadImage(withPanoramaVersion(`${targetPath}/preview.jpg`), 'high');
          const link = fromId ? sceneById.get(fromId)?.links.find((l) => l.nodeId === id) : undefined;

          if (!reduced && fromId && link) {
            await viewer.stopAnimation();
            if (token !== navToken) return false;
            const targetPos = viewer.dataHelper.cleanPosition(link.position);
            await animateDirectionalWalk(targetPos.yaw);
            if (token !== navToken) return false;
            if (currentSceneId !== id) {
              activeTransitionLoaderToken = transitionLoader?.schedule(targetName, 260);
            }
            await previewReady;
          } else {
            await viewer.stopAnimation();
            if (token !== navToken) return false;
            if (currentSceneId !== id) {
              activeTransitionLoaderToken = transitionLoader?.schedule(targetName, 320);
            }
            await previewReady;
          }
          if (token !== navToken) return false;

          const captured = await captureOutgoingFrame(120);
          if (token !== navToken) return false;
          overlayDissolver.capture(OUTGOING_DOM_OVERLAYS);
          if (captured) {
            crossfadeCanvas.dataset.active = 'true';
          }
        }

        if (activeSetNodePromise) {
          await activeSetNodePromise.catch(() => {});
          if (token !== navToken) return false;
        }

        resetWalkState();
        clearPoint?.(true);

        const isInitialBootLoad = !fromId && id === initialSceneId && !initialTilesSettled;
        const tracker = isInitialBootLoad ? startTileTracking(id) : undefined;
        advanceSceneGeneration(id);
        const setNodePromise = tour.setCurrentNode(id, { forceUpdate: retry });
        activeSetNodePromise = setNodePromise;
        let moved = false;
        try {
          moved = await setNodePromise;
        } finally {
          if (activeSetNodePromise === setNodePromise) {
            activeSetNodePromise = undefined;
          }
        }
        if (!moved && token === navToken && currentSceneId) {
          expectedSceneId = currentSceneId;
        }
        if (token !== navToken) return false;
        if (moved && isInitialBootLoad && tracker) {
          await waitForTrackedTiles(tracker, 20000, false);
          initialTilesSettled = true;
          scheduleAdjacentPreload(id, panoramaPath, activeScenes, activeTileLevels);
        }
        return moved;
      } finally {
        if (token === navToken) {
          resetWalkState();
          if (activeTransitionLoaderToken !== undefined) {
            transitionLoader?.complete(activeTransitionLoaderToken);
            activeTransitionLoaderToken = undefined;
          }
          delete container.dataset.sceneTransitioning;
          if (shouldTransition && crossfadeCanvas.dataset.active === 'true') {
            await waitForNextRender(120);
            if (token === navToken) {
              overlayDissolver.dissolve(reduced, 640);
              if (typeof crossfadeCanvas.animate === 'function') {
                const anim = crossfadeCanvas.animate(
                  [
                    { opacity: 1, transform: 'scale(1)' },
                    { opacity: 0, transform: reduced ? 'scale(1)' : 'scale(1.06)' },
                  ],
                  { duration: reduced ? 280 : 640, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
                );
                crossfadeAnim = anim;
                void anim.finished
                  .catch(() => {})
                  .finally(() => {
                    if (crossfadeAnim === anim) {
                      delete crossfadeCanvas.dataset.active;
                      crossfadeAnim = undefined;
                    }
                  });
              } else {
                delete crossfadeCanvas.dataset.active;
                overlayDissolver.clear();
              }
            }
          } else {
            overlayDissolver.clear();
          }
        }
      }
    },
    warmScene(id: SceneId) {
      warmSceneOnIntent(id, panoramaPath(id), 0, activeTileLevels);
    },
    showOverview() {
      activeProduct = undefined;
      drawHotspots();
      clearPoint?.();
      viewer.rotate(activeHomeView);
      viewer.zoom(activeHomeView.zoom);
    },
    setActiveProduct(product?: SceneProduct) {
      activeProduct = product;
      drawHotspots();
      viewer.needsUpdate();
    },
    clearPoint(immediate = false) {
      clearPoint?.(immediate);
    },
    pointAt,
    parsePosition(pos: { yaw: string; pitch: string }) {
      return viewer.dataHelper.cleanPosition(pos);
    },
    projectPosition(pos: { yaw: string; pitch: string }) {
      const cam = readCameraState();
      const { width, height } = cam;
      if (!width || !height) return null;
      const clean = viewer.dataHelper.cleanPosition(pos);
      const isFloor = resolveHotspotPlacement(clean.pitch) === 'floor';
      const anchor = createSphericalAnchor(clean.yaw, clean.pitch, isFloor);
      const dx3 = anchor.x - (walkState.active ? walkState.x : 0);
      const dy3 = anchor.y - (walkState.active ? walkState.y : 0);
      const dz3 = anchor.z - (walkState.active ? walkState.z : 0);
      const len = Math.hypot(dx3, dy3, dz3) || 1;
      const ux = dx3 / len;
      const uy = dy3 / len;
      const uz = dz3 / len;

      const cy0 = Math.cos(cam.yaw);
      const sy0 = Math.sin(cam.yaw);
      const cp0 = Math.cos(cam.pitch);
      const sp0 = Math.sin(cam.pitch);
      const x1 = ux * cy0 + uz * sy0;
      const z1 = -ux * sy0 + uz * cy0;
      const yCam = cp0 * uy + sp0 * z1;
      const zCam = -(-sp0 * uy + cp0 * z1);
      const xCam = x1;

      const edgeInset = 44;
      const cx = width / 2;
      const cy = height / 2;
      const maxDx = Math.max(1, cx - edgeInset);
      const maxDy = Math.max(1, cy - edgeInset);

      if (zCam > 0.05) {
        const vFovRad = (Math.max(20, Math.min(120, cam.vFovDeg || 65)) * Math.PI) / 180;
        const fovPx = (height * 0.5) / Math.tan(vFovRad * 0.5);
        const px = cx + (xCam / zCam) * fovPx;
        const py = cy - (yCam / zCam) * fovPx;
        const dx = px - cx;
        const dy = py - cy;
        const scale = Math.max(Math.abs(dx) / maxDx, Math.abs(dy) / maxDy);
        if (scale <= 1) {
          let floorHomography = null;
          if (isFloor) {
            const horiz = Math.hypot(dx3, dz3);
            const relYaw = Math.atan2(dx3, -dz3);
            const relPitch = Math.atan2(dy3, Math.max(1e-4, horiz));
            const distanceScale = walkState.active
              ? Math.min(1.38, Math.max(0.86, anchor.initialDist / Math.max(0.65, len)))
              : 1;
            floorHomography = computeFloorHotspotHomography(relYaw, relPitch, cam, distanceScale);
          }
          return { targetX: px, targetY: py, isEdge: false, width, height, floorHomography };
        }
        return { targetX: cx + dx / scale, targetY: cy + dy / scale, isEdge: true, width, height, floorHomography: null };
      }

      const dirX = (xCam >= 0 ? 1 : -1) * Math.hypot(xCam, Math.min(0, zCam));
      const dirY = -yCam;
      const dirScale = Math.max(Math.abs(dirX) / maxDx, Math.abs(dirY) / maxDy) || 1;
      return {
        targetX: cx + dirX / dirScale,
        targetY: cy + dirY / dirScale,
        isEdge: true,
        width,
        height,
        floorHomography: null,
      };
    },
    async panToward(pos: { yaw: string; pitch: string }) {
      const target = viewer.dataHelper.cleanPosition(pos);
      const current = viewer.getPosition();
      const aimPitch = Math.max(-0.22, Math.min(0.05, target.pitch * 0.45));
      await viewer.stopAnimation();
      if (motion.matches) {
        viewer.rotate({ yaw: target.yaw, pitch: aimPitch });
        return true;
      }
      return viewer.animate({
        yaw: target.yaw,
        pitch: current.pitch * 0.35 + aimPitch * 0.65,
        speed: 520,
        easing: 'inOutCubic',
      });
    },
    requestRender() {
      viewer.needsUpdate();
    },
    getCameraState(): PanoramaCameraState {
      return readCameraState();
    },
    getWalkState(): PanoramaWalkState {
      return walkState;
    },
    onRender(listener: () => void) {
      postRenderListeners.add(listener);
      return () => postRenderListeners.delete(listener);
    },
    async focusAt(pos: { yaw: string; pitch: string }, zoom: number) {
      clearPoint?.();
      const target = viewer.dataHelper.cleanPosition(pos);
      await viewer.stopAnimation();
      if (motion.matches) {
        viewer.rotate(target);
        viewer.zoom(zoom);
        return true;
      }
      return viewer.animate({ ...target, zoom, speed: 820, easing: 'inOutCubic' });
    },
    async stepBack(zoom = activeHomeView.zoom) {
      await viewer.stopAnimation();
      const { yaw } = viewer.getPosition();
      if (motion.matches) {
        viewer.rotate({ yaw, pitch: activeHomeView.pitch });
        viewer.zoom(zoom);
        return;
      }
      await viewer.animate({ yaw, pitch: activeHomeView.pitch, zoom, speed: 560, easing: 'outCubic' });
    },
    setView(yaw: number, pitch: number) {
      viewer.rotate({ yaw, pitch });
    },
    stopMotion() {
      void viewer.stopAnimation();
      (viewer as unknown as { dynamics?: { position?: { stop?: () => void } } }).dynamics?.position?.stop?.();
      viewer.rotate(viewer.getPosition());
      viewer.needsUpdate();
    },
    refreshHotspots(sceneId?: SceneId) {
      tourHotspots.refreshScene(sceneId);
      viewer.needsUpdate();
    },
    refreshPointHotspots(sceneId?: SceneId) {
      pointHotspots.refreshScene(sceneId);
      viewer.needsUpdate();
    },
    setHotspotEditMode(enabled: boolean, callbacks?: TourHotspotEditCallbacks) {
      tourHotspots.setEditMode(enabled, callbacks);
    },
    setPointHotspotEditMode(enabled: boolean, callbacks?: PointHotspotEditCallbacks) {
      pointHotspots.setEditMode(enabled, callbacks);
    },
    setSelectedEditHotspot(linkIndex: number | null) {
      tourHotspots.setSelectedIndex(linkIndex);
    },
    setSelectedEditPoint(pointIndex: number | null) {
      pointHotspots.setSelectedIndex(pointIndex);
    },
    unprojectClientPoint(clientX: number, clientY: number) {
      const rect = container.getBoundingClientRect();
      return unprojectScreenToSpherical(clientX - rect.left, clientY - rect.top, readCameraState());
    },
    startVideoOverride(src: string, options?: OverrideVideoOptions) {
      videoOverlay.startOverride(src, options);
    },
    setVideoOverrideLoop(loopRange: OverrideVideoLoopRange | null) {
      videoOverlay.setOverrideLoop(loopRange);
    },
    seekVideoOverride(seconds: number) {
      videoOverlay.seekOverride(seconds);
    },
    stopVideoOverride(fadeOutMs?: number) {
      return videoOverlay.stopOverride(fadeOutMs);
    },
    preloadImageOverride(src: string) {
      imageOverlay.preload(src);
    },
    setImageOverride(src: string, options?: ImageOverrideOptions) {
      imageOverlay.setImage(src, options);
    },
    clearImageOverride(fadeOutMs?: number) {
      imageOverlay.clearImage(fadeOutMs);
    },
  };
}
