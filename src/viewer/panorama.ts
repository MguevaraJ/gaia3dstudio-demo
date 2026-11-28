import { Viewer, type utils } from '@photo-sphere-viewer/core';
import { EquirectangularTilesAdapter } from '@photo-sphere-viewer/equirectangular-tiles-adapter';
import { VirtualTourPlugin } from '@photo-sphere-viewer/virtual-tour-plugin';
import '@photo-sphere-viewer/core/index.css';
import '@photo-sphere-viewer/virtual-tour-plugin/index.css';
import { homeView, scenes, type SceneId, type ScenePoint, type SceneProduct } from '../tour/manifest';
import {
  getAdaptiveTileLevels,
  preloadImage,
  scheduleAdjacentPreload,
  shouldAutoPreload,
  warmSceneOnIntent,
} from './network-loader';

export interface PanoramaCameraState {
  yaw: number;
  pitch: number;
  vFovDeg: number;
  width: number;
  height: number;
}

export function panoramaPath(id: SceneId) {
  return `${import.meta.env.BASE_URL}panoramas/${id}`;
}

export function createPanorama(
  container: HTMLElement,
  onHotspot: (id: SceneId) => void,
  onSceneChange: (id: SceneId) => void,
  onViewChange: (yawDelta: number, pitchDelta: number) => void,
  onProductHotspot?: (product: SceneProduct) => void,
  onPointHotspot?: (point: ScenePoint) => void,
) {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const activeLevels = getAdaptiveTileLevels();
  const nodes = new Map(scenes.map((scene) => {
    const path = panoramaPath(scene.id);
    return [scene.id, {
      ...scene,
      panorama: {
        baseUrl: `${path}/preview.jpg`,
        levels: activeLevels,
        tileUrl: (col: number, row: number, level: number) =>
          `${path}/${activeLevels[level].width}/${col}-${row}.jpg`,
      },
    }];
  }));

  const viewer = new Viewer({
    container,
    adapter: EquirectangularTilesAdapter.withConfig({ baseBlur: false, showErrorTile: false }),
    defaultYaw: homeView.yaw,
    defaultPitch: homeView.pitch,
    defaultZoomLvl: homeView.zoom,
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
      preload: (node, link) => shouldAutoPreload() && Boolean(node.links?.some((l) => l.nodeId === link.nodeId)),
      showLinkTooltip: false,
      arrowStyle: {
        className: 'tour-hotspot',
        size: { width: 58, height: 58 },
        element(link) {
          const id = link.nodeId as SceneId;
          const arrow = document.createElement('button');
          arrow.type = 'button';
          arrow.dataset.targetNode = id;
          const label = `Ir a ${nodes.get(id)?.name ?? id}`;
          arrow.title = label;
          arrow.setAttribute('aria-label', label);
          arrow.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 15 7-7 7 7"/></svg>';
          const arrivalYaw = (link as typeof link & { arrivalYaw?: number }).arrivalYaw;
          const warmTarget = () => warmSceneOnIntent(id, panoramaPath(id), arrivalYaw);
          arrow.addEventListener('pointerenter', warmTarget, { passive: true });
          arrow.addEventListener('focus', warmTarget, { passive: true });
          arrow.addEventListener('touchstart', (event) => {
            warmTarget();
            event.stopPropagation();
          }, { passive: true });
          // Let the button handle pointer and keyboard activation through the same click.
          arrow.addEventListener('mousedown', (event) => event.stopPropagation());
          arrow.addEventListener('click', () => {
            if (document.activeElement === arrow) container.focus({ preventScroll: true });
            onHotspot(id);
          });
          return arrow;
        },
      },
      transitionOptions(toNode, fromNode) {
        const link = nodes.get(fromNode?.id as SceneId)?.links.find(({ nodeId }) => nodeId === toNode.id);
        return {
          showLoader: false,
          effect: 'none',
          rotation: false,
          speed: 0,
          rotateTo: { yaw: link?.arrivalYaw ?? homeView.yaw, pitch: homeView.pitch },
          zoomTo: homeView.zoom,
        };
      },
    })],
  });

  const tour = viewer.getPlugin<VirtualTourPlugin>(VirtualTourPlugin);
  if (!tour) throw new Error('El navegador no permite mostrar la vista 360°.');

  const crossfadeCanvas = document.createElement('canvas');
  crossfadeCanvas.className = 'scene-crossfade';
  crossfadeCanvas.setAttribute('aria-hidden', 'true');
  const crossfadeCtx = crossfadeCanvas.getContext('2d');

  container.append(crossfadeCanvas);
  let crossfadeAnim: Animation | undefined;
  let capturingTransitionFrame = false;
  let hasCapturedFrame = false;

  function copyGlToCrossfade(): boolean {
    if (!crossfadeCtx) return false;
    const glCanvas = container.querySelector<HTMLCanvasElement>('.psv-canvas');
    if (!glCanvas || !glCanvas.width || !glCanvas.height) return false;
    try {
      if (crossfadeCanvas.width !== glCanvas.width) crossfadeCanvas.width = glCanvas.width;
      if (crossfadeCanvas.height !== glCanvas.height) crossfadeCanvas.height = glCanvas.height;
      crossfadeCtx.drawImage(glCanvas, 0, 0);
      const kioskStage = container.querySelector<HTMLElement>('.kiosk-stage');
      const kioskGl = container.querySelector<HTMLCanvasElement>('.kiosk-webgl-layer');
      if (kioskStage && !kioskStage.hidden && kioskGl && kioskGl.width && kioskGl.height) {
        crossfadeCtx.drawImage(kioskGl, 0, 0, crossfadeCanvas.width, crossfadeCanvas.height);
      }
      hasCapturedFrame = true;
      return true;
    } catch {
      return false;
    }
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

  // Only preload the initial scene preview at boot; adjacent scenes load in idle waterfall after ready.
  void preloadImage(`${panoramaPath(scenes[0].id)}/preview.jpg`, 'high');

  interface ProductHotspotEntry {
    product: SceneProduct;
    vector: ReturnType<typeof viewer.dataHelper.sphericalCoordsToVector3>;
    unitVector: ReturnType<typeof viewer.dataHelper.sphericalCoordsToVector3>;
    pin: HTMLButtonElement;
    halfWidth: number;
    halfHeight: number;
    x: number;
    y: number;
    isEdge: boolean;
  }

  interface PointHotspotEntry {
    point: ScenePoint;
    vector: ReturnType<typeof viewer.dataHelper.sphericalCoordsToVector3>;
    dot: HTMLButtonElement;
  }

  const productPools = new Map<SceneId, ProductHotspotEntry[]>();
  const pointPools = new Map<SceneId, PointHotspotEntry[]>();

  for (const scene of scenes) {
    if (onProductHotspot && scene.products.length) {
      const entries = scene.products.map((product) => {
        const position = viewer.dataHelper.cleanPosition(product.position);
        const vector = viewer.dataHelper.sphericalCoordsToVector3(position);
        const unitVector = vector.clone().normalize();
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
        return { product, vector, unitVector, pin, halfWidth: 84, halfHeight: 19, x: 0, y: 0, isEdge: false };
      });
      productPools.set(scene.id, entries);
    }

    if (onPointHotspot && scene.points.length) {
      const entries = scene.points.map((point) => {
        const position = viewer.dataHelper.cleanPosition(point.position);
        const vector = viewer.dataHelper.sphericalCoordsToVector3(position);
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'point-hotspot';
        dot.hidden = true;
        const label = `Señalar: ${point.label}`;
        dot.title = label;
        dot.setAttribute('aria-label', label);
        dot.addEventListener('mousedown', (event) => event.stopPropagation());
        dot.addEventListener('touchstart', (event) => event.stopPropagation(), { passive: true });
        dot.addEventListener('click', () => {
          if (document.activeElement === dot) container.focus({ preventScroll: true });
          onPointHotspot(point);
        });
        container.append(dot);
        return { point, vector, dot };
      });
      pointPools.set(scene.id, entries);
    }
  }

  let currentSceneId: SceneId | undefined;
  let activeProduct: SceneProduct | undefined;
  let activePoint: ScenePoint | undefined;

  function drawHotspots() {
    const entries = currentSceneId ? productPools.get(currentSceneId) : undefined;
    if (!entries?.length) return;
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;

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
      if (product === activeProduct) {
        pin.hidden = true;
        continue;
      }
      pin.hidden = false;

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

  function drawPointHotspots() {
    const entries = currentSceneId ? pointPools.get(currentSceneId) : undefined;
    if (!entries?.length) return;
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;

    for (const { point, vector, dot } of entries) {
      if (point === activePoint || !viewer.renderer.isObjectVisible(vector)) {
        dot.hidden = true;
        continue;
      }
      const { x, y } = viewer.dataHelper.vector3ToViewerCoords(vector);
      if (x < 24 || x > width - 24 || y < 24 || y > height - 24) {
        dot.hidden = true;
        continue;
      }
      dot.hidden = false;
      dot.style.left = `${x}px`;
      dot.style.top = `${y}px`;
    }
  }

  function activateSceneHotspots(id: SceneId) {
    if (currentSceneId && currentSceneId !== id) {
      productPools.get(currentSceneId)?.forEach(({ pin }) => { pin.hidden = true; });
      pointPools.get(currentSceneId)?.forEach(({ dot }) => { dot.hidden = true; });
    }
    currentSceneId = id;
    activeProduct = undefined;
    activePoint = undefined;

    const prodEntries = productPools.get(id);
    if (prodEntries) {
      for (const entry of prodEntries) {
        entry.pin.hidden = false;
        entry.halfWidth = Math.ceil(entry.pin.offsetWidth / 2) || 84;
        entry.halfHeight = Math.ceil(entry.pin.offsetHeight / 2) || 19;
      }
    }
    drawHotspots();
    drawPointHotspots();
    viewer.needsUpdate();
  }

  const postRenderListeners = new Set<() => void>();

  viewer.addEventListener('render', () => {
    for (const listener of postRenderListeners) listener();
    if (capturingTransitionFrame) {
      copyGlToCrossfade();
    }
    drawHotspots();
    drawPointHotspots();
  });

  tour.addEventListener('node-changed', ({ node }) => {
    const id = node.id as SceneId;
    activateSceneHotspots(id);
    onSceneChange(id);
    scheduleAdjacentPreload(id, panoramaPath);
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

  let clearPoint: (() => void) | undefined;

  async function pointAt(point: ScenePoint, zoom?: number, persistent = false, onClear?: () => void) {
    clearPoint?.();
    activePoint = point;
    drawPointHotspots();
    const position = viewer.dataHelper.cleanPosition(point.position);
    const vector = viewer.dataHelper.sphericalCoordsToVector3(position);
    const marker = document.createElement('div');
    marker.className = 'gaia-marker';
    marker.hidden = true;
    marker.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.textContent = point.label;
    marker.append(label);

    let animation: utils.Animation | undefined;
    function draw() {
      if (!viewer.renderer.isObjectVisible(vector)) {
        marker.hidden = true;
        return;
      }
      const { x, y } = viewer.dataHelper.vector3ToViewerCoords(vector);
      marker.hidden = x < 72 || x > container.clientWidth - 72 || y < 56 || y > container.clientHeight - 16;
      marker.style.left = `${x}px`;
      marker.style.top = `${y}px`;
    }
    function remove() {
      clearPoint = undefined;
      if (activePoint === point) activePoint = undefined;
      animation?.cancel();
      viewer.removeEventListener('render', draw);
      marker.remove();
      onClear?.();
      drawPointHotspots();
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

  return {
    async goTo(id: SceneId, retry: boolean) {
      activeProduct = undefined;
      clearPoint?.();
      const targetPath = panoramaPath(id);
      warmSceneOnIntent(id, targetPath);

      const fromId = currentSceneId;
      const shouldTransition = Boolean(fromId && fromId !== id);

      if (shouldTransition) {
        crossfadeAnim?.cancel();
        crossfadeAnim = undefined;
        hasCapturedFrame = false;
        capturingTransitionFrame = true;
        viewer.needsUpdate();

        const previewReady = preloadImage(`${targetPath}/preview.jpg`, 'high');

        if (!motion.matches && fromId) {
          const link = nodes.get(fromId)?.links.find((l) => l.nodeId === id);
          await viewer.stopAnimation();
          const currentPos = viewer.getPosition();
          const targetPos = link
            ? viewer.dataHelper.cleanPosition(link.position)
            : currentPos;
          const walkZoom = Math.min(72, viewer.getZoomLevel() + 18);
          await Promise.all([
            previewReady,
            viewer.animate({
              yaw: targetPos.yaw,
              pitch: currentPos.pitch * 0.5,
              zoom: walkZoom,
              speed: 220,
            }),
          ]);
        } else {
          await previewReady;
        }

        if (!hasCapturedFrame) {
          await waitForNextRender(90);
        }
        capturingTransitionFrame = false;
        if (hasCapturedFrame) {
          crossfadeCanvas.dataset.active = 'true';
        }
      }

      try {
        return await tour.setCurrentNode(id, { forceUpdate: retry });
      } finally {
        capturingTransitionFrame = false;
        if (shouldTransition && crossfadeCanvas.dataset.active === 'true') {
          await waitForNextRender(120);
          if (!motion.matches && typeof crossfadeCanvas.animate === 'function') {
            const anim = crossfadeCanvas.animate(
              [
                { opacity: 1, transform: 'scale(1)' },
                { opacity: 0, transform: 'scale(1.1)' },
              ],
              { duration: 520, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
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
          }
        }
      }
    },
    warmScene(id: SceneId) {
      warmSceneOnIntent(id, panoramaPath(id));
    },
    showOverview() {
      activeProduct = undefined;
      drawHotspots();
      clearPoint?.();
      viewer.rotate(homeView);
      viewer.zoom(homeView.zoom);
    },
    setActiveProduct(product?: SceneProduct) {
      activeProduct = product;
      drawHotspots();
      viewer.needsUpdate();
    },
    clearPoint() {
      clearPoint?.();
    },
    pointAt,
    parsePosition(pos: { yaw: string; pitch: string }) {
      return viewer.dataHelper.cleanPosition(pos);
    },
    projectPosition(pos: { yaw: string; pitch: string }) {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (!width || !height) return null;
      const clean = viewer.dataHelper.cleanPosition(pos);
      const vector = viewer.dataHelper.sphericalCoordsToVector3(clean);
      const unitVector = vector.clone().normalize();
      const camPos = viewer.getPosition();
      const forward = viewer.dataHelper.sphericalCoordsToVector3(camPos).normalize();
      const right = viewer.dataHelper.sphericalCoordsToVector3({ yaw: camPos.yaw + Math.PI / 2, pitch: 0 }).normalize();
      const up = viewer.dataHelper.sphericalCoordsToVector3({ yaw: camPos.yaw, pitch: camPos.pitch + Math.PI / 2 }).normalize();

      const edgeInset = 44;
      const cx = width / 2;
      const cy = height / 2;
      const maxDx = Math.max(1, cx - edgeInset);
      const maxDy = Math.max(1, cy - edgeInset);
      const zCam = unitVector.dot(forward);
      const xCam = unitVector.dot(right);
      const yCam = unitVector.dot(up);

      if (zCam > 0 && viewer.renderer.isObjectVisible(vector)) {
        const coords = viewer.dataHelper.vector3ToViewerCoords(vector);
        const dx = coords.x - cx;
        const dy = coords.y - cy;
        const scale = Math.max(Math.abs(dx) / maxDx, Math.abs(dy) / maxDy);
        if (scale <= 1) {
          return { targetX: coords.x, targetY: coords.y, isEdge: false, width, height };
        }
        return { targetX: cx + dx / scale, targetY: cy + dy / scale, isEdge: true, width, height };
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
      const width = container.clientWidth;
      const height = container.clientHeight;
      const { yaw, pitch } = viewer.getPosition();
      const vFovDeg = viewer.state.vFov;
      return { yaw, pitch, vFovDeg, width, height };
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
    async stepBack(zoom = homeView.zoom) {
      await viewer.stopAnimation();
      const { yaw } = viewer.getPosition();
      if (motion.matches) {
        viewer.rotate({ yaw, pitch: homeView.pitch });
        viewer.zoom(zoom);
        return;
      }
      await viewer.animate({ yaw, pitch: homeView.pitch, zoom, speed: 560, easing: 'outCubic' });
    },
  };
}
