import { scenes as defaultScenes, type Scene, type SceneId } from '../tour/manifest';
import type { FloorHotspotHomography } from '../viewer/hotspot-perspective';
import './route-guide.css';

export interface RouteGuideStep {
  fromId: SceneId;
  nextStepId: SceneId;
  targetId: SceneId;
  pathIds: SceneId[];
  linkPosition: { yaw: string; pitch: string };
}

export function computeRoutePath(
  fromId: SceneId,
  targetId: SceneId,
  sceneList: readonly Scene[] = defaultScenes,
): SceneId[] {
  if (fromId === targetId) return [fromId];
  const byId = new Map(sceneList.map((s) => [s.id, s]));
  if (!byId.has(fromId) || !byId.has(targetId)) return [];

  const visited = new Set<SceneId>([fromId]);
  const parent = new Map<SceneId, SceneId>();
  const queue: SceneId[] = [fromId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const scene = byId.get(current);
    if (!scene) continue;
    for (const link of scene.links) {
      if (visited.has(link.nodeId) || !byId.has(link.nodeId)) continue;
      visited.add(link.nodeId);
      parent.set(link.nodeId, current);
      if (link.nodeId === targetId) {
        const path: SceneId[] = [targetId];
        let step = current;
        while (step !== fromId) {
          path.push(step);
          step = parent.get(step)!;
        }
        path.push(fromId);
        return path.reverse();
      }
      queue.push(link.nodeId);
    }
  }
  return [];
}

export function resolveRouteGuideStep(
  fromId: SceneId,
  targetId: SceneId,
  sceneList: readonly Scene[] = defaultScenes,
): RouteGuideStep | null {
  if (fromId === targetId) return null;
  const pathIds = computeRoutePath(fromId, targetId, sceneList);
  if (pathIds.length < 2) return null;
  const nextStepId = pathIds[1];
  const fromScene = sceneList.find((s) => s.id === fromId);
  const link = fromScene?.links.find((l) => l.nodeId === nextStepId);
  if (!link) return null;
  return {
    fromId,
    nextStepId,
    targetId,
    pathIds,
    linkPosition: link.position,
  };
}

export interface RouteGuideProjection {
  targetX: number;
  targetY: number;
  isEdge: boolean;
  width: number;
  height: number;
  floorHomography?: FloorHotspotHomography | null;
}

const FLOOR_RING_LOCAL_RADIUS = 46;
const FLOATING_RING_RADIUS = 35.5;
const EDGE_RING_RADIUS = 18;

function resolveFloorRingPerimeterOffset(
  h: FloorHotspotHomography,
  dirX: number,
  dirY: number,
): { rimX: number; rimY: number; topExtent: number } {
  let bestDot = -Infinity;
  let rimX = 0;
  let rimY = 0;
  let minY = 0;
  const steps = 24;
  for (let i = 0; i < steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const lx = Math.cos(theta) * FLOOR_RING_LOCAL_RADIUS;
    const ly = Math.sin(theta) * FLOOR_RING_LOCAL_RADIUS;
    const w = 1 + h.m14 * lx + h.m24 * ly;
    if (w <= 0.08) continue;
    const sx = (h.m11 * lx + h.m21 * ly) / w;
    const sy = (h.m12 * lx + h.m22 * ly) / w;
    if (sy < minY) minY = sy;
    const len = Math.hypot(sx, sy) || 1;
    const dot = (sx / len) * dirX + (sy / len) * dirY;
    if (dot > bestDot) {
      bestDot = dot;
      rimX = sx;
      rimY = sy;
    }
  }
  return { rimX, rimY, topExtent: Math.max(20, -minY) };
}

export interface RouteGuideOverlayOptions {
  viewerContainer: HTMLElement;
  mapNav: HTMLElement;
  sceneButtons: HTMLButtonElement[];
  scenes?: readonly Scene[];
  getVisitorName?: () => string;
  onCancelGuide: () => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

export function createRouteGuideController({
  viewerContainer,
  mapNav,
  sceneButtons,
  scenes = defaultScenes,
  getVisitorName,
  onCancelGuide,
}: RouteGuideOverlayOptions) {
  let activeStep: RouteGuideStep | null = null;

  // 1. Panel Map Route SVG & Status Banner
  const mapSvg = document.createElementNS(SVG_NS, 'svg');
  mapSvg.classList.add('map-route-line-svg');
  mapSvg.setAttribute('aria-hidden', 'true');
  mapSvg.setAttribute('hidden', '');

  const mapTrackPath = document.createElementNS(SVG_NS, 'path');
  mapTrackPath.classList.add('map-route-track');
  const mapFlowPath = document.createElementNS(SVG_NS, 'path');
  mapFlowPath.classList.add('map-route-flow');
  const mapStartDot = document.createElementNS(SVG_NS, 'circle');
  mapStartDot.classList.add('map-route-dot', 'map-route-dot-start');
  mapStartDot.setAttribute('r', '5.5');
  mapStartDot.setAttribute('cy', '13');
  const mapMidDot = document.createElementNS(SVG_NS, 'circle');
  mapMidDot.classList.add('map-route-dot', 'map-route-dot-mid');
  mapMidDot.setAttribute('r', '4.5');
  mapMidDot.setAttribute('cy', '13');
  const mapEndDot = document.createElementNS(SVG_NS, 'circle');
  mapEndDot.classList.add('map-route-dot', 'map-route-dot-end');
  mapEndDot.setAttribute('r', '6.5');
  mapEndDot.setAttribute('cy', '13');

  mapSvg.append(mapTrackPath, mapFlowPath, mapStartDot, mapMidDot, mapEndDot);
  mapNav.after(mapSvg);

  const mapBanner = document.createElement('div');
  mapBanner.className = 'map-route-banner';
  mapBanner.hidden = true;
  const mapBannerText = document.createElement('span');
  mapBannerText.className = 'map-route-banner-text';
  const mapBannerClose = document.createElement('button');
  mapBannerClose.type = 'button';
  mapBannerClose.className = 'map-route-banner-close';
  mapBannerClose.textContent = 'Cancelar guía';
  mapBannerClose.addEventListener('click', onCancelGuide);
  mapBanner.append(mapBannerText, mapBannerClose);
  mapSvg.after(mapBanner);

  // 2. 360° Viewer Guide Line SVG + HUD Chip
  const viewerOverlay = document.createElement('div');
  viewerOverlay.className = 'viewer-route-guide';
  viewerOverlay.hidden = true;
  viewerOverlay.setAttribute('aria-hidden', 'true');

  const viewerSvg = document.createElementNS(SVG_NS, 'svg');
  viewerSvg.classList.add('viewer-route-svg');

  const defs = document.createElementNS(SVG_NS, 'defs');
  const grad = document.createElementNS(SVG_NS, 'linearGradient');
  grad.id = 'gaia-route-grad';
  grad.setAttribute('x1', '0%');
  grad.setAttribute('y1', '100%');
  grad.setAttribute('x2', '0%');
  grad.setAttribute('y2', '0%');

  const stop1 = document.createElementNS(SVG_NS, 'stop');
  stop1.setAttribute('offset', '0%');
  stop1.style.stopColor = 'var(--route-grad-start, #55f6e3)';
  stop1.setAttribute('stop-opacity', '0.15');
  const stop2 = document.createElementNS(SVG_NS, 'stop');
  stop2.setAttribute('offset', '45%');
  stop2.style.stopColor = 'var(--route-grad-start, #55f6e3)';
  stop2.setAttribute('stop-opacity', '0.9');
  const stop3 = document.createElementNS(SVG_NS, 'stop');
  stop3.setAttribute('offset', '100%');
  stop3.style.stopColor = 'var(--route-grad-end, #ffd48a)';
  stop3.setAttribute('stop-opacity', '1');
  grad.append(stop1, stop2, stop3);
  defs.append(grad);

  const glowPath = document.createElementNS(SVG_NS, 'path');
  glowPath.classList.add('viewer-route-glow');
  const basePath = document.createElementNS(SVG_NS, 'path');
  basePath.classList.add('viewer-route-base');
  const pulsePath = document.createElementNS(SVG_NS, 'path');
  pulsePath.classList.add('viewer-route-pulse');
  const originDot = document.createElementNS(SVG_NS, 'circle');
  originDot.classList.add('viewer-route-origin');
  originDot.setAttribute('r', '5');

  viewerSvg.append(defs, glowPath, basePath, pulsePath, originDot);

  const ringAnchor = document.createElement('div');
  ringAnchor.className = 'viewer-route-ring-anchor';
  ringAnchor.dataset.mode = 'edge';
  const ringPlane = document.createElement('div');
  ringPlane.className = 'viewer-route-ring-plane';
  const ringSvg = document.createElementNS(SVG_NS, 'svg');
  ringSvg.classList.add('viewer-route-ring-svg');
  ringSvg.setAttribute('viewBox', '-46 -46 92 92');
  const targetRing = document.createElementNS(SVG_NS, 'circle');
  targetRing.classList.add('viewer-route-ring');
  targetRing.setAttribute('cx', '0');
  targetRing.setAttribute('cy', '0');
  targetRing.setAttribute('r', '43');
  targetRing.setAttribute('vector-effect', 'non-scaling-stroke');
  ringSvg.append(targetRing);
  ringPlane.append(ringSvg);
  ringAnchor.append(ringPlane);

  // Dedicated ring mounted directly inside the guided `.tour-hotspot-plane`
  // so it shares the exact box center and matrix3d floor homography of `.tour-hotspot-disc`.
  const hotspotRingSvg = document.createElementNS(SVG_NS, 'svg');
  hotspotRingSvg.classList.add('viewer-route-hotspot-ring');
  hotspotRingSvg.setAttribute('viewBox', '-50 -50 100 100');
  hotspotRingSvg.setAttribute('aria-hidden', 'true');
  const hotspotRingCircle = document.createElementNS(SVG_NS, 'circle');
  hotspotRingCircle.classList.add('viewer-route-ring');
  hotspotRingCircle.setAttribute('cx', '0');
  hotspotRingCircle.setAttribute('cy', '0');
  hotspotRingCircle.setAttribute('r', '46.8');
  hotspotRingCircle.setAttribute('vector-effect', 'non-scaling-stroke');
  hotspotRingSvg.append(hotspotRingCircle);

  const targetBadge = document.createElement('div');
  targetBadge.className = 'viewer-route-badge';

  const hudChip = document.createElement('div');
  hudChip.className = 'viewer-route-hud';
  hudChip.hidden = true;
  const hudText = document.createElement('span');
  hudText.className = 'viewer-route-hud-text';
  const hudCancel = document.createElement('button');
  hudCancel.type = 'button';
  hudCancel.className = 'viewer-route-hud-close';
  hudCancel.setAttribute('aria-label', 'Ocultar línea guía');
  hudCancel.title = 'Ocultar línea guía';
  hudCancel.textContent = '✕';
  hudCancel.addEventListener('mousedown', (e) => e.stopPropagation());
  hudCancel.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  hudCancel.addEventListener('click', (e) => {
    e.stopPropagation();
    onCancelGuide();
  });
  hudChip.append(hudText, hudCancel);

  viewerOverlay.append(viewerSvg, ringAnchor, targetBadge);
  viewerContainer.append(viewerOverlay, hudChip);

  function updateMapLineGeometry() {
    if (!activeStep) return;
    const { fromId, targetId, pathIds } = activeStep;
    const fromIdx = scenes.findIndex((s) => s.id === fromId);
    const toIdx = scenes.findIndex((s) => s.id === targetId);
    const navWidth = mapNav.clientWidth || 360;
    const h = 26;
    const cy = 13;
    mapSvg.setAttribute('viewBox', `0 0 ${navWidth} ${h}`);

    const centerPx = (idx: number) => {
      const btn = sceneButtons[idx];
      if (btn && btn.offsetWidth > 0) {
        return btn.offsetLeft + btn.offsetWidth / 2;
      }
      return ((idx + 0.5) / scenes.length) * navWidth;
    };

    const x1 = centerPx(fromIdx);
    const x2 = centerPx(toIdx);

    const d = `M ${x1.toFixed(1)} ${cy} L ${x2.toFixed(1)} ${cy}`;
    mapTrackPath.setAttribute('d', d);
    mapFlowPath.setAttribute('d', d);
    mapStartDot.setAttribute('cx', x1.toFixed(1));
    mapEndDot.setAttribute('cx', x2.toFixed(1));

    if (pathIds.length > 2) {
      const midIdx = scenes.findIndex((s) => s.id === pathIds[1]);
      mapMidDot.setAttribute('cx', centerPx(midIdx).toFixed(1));
      mapMidDot.style.display = '';
    } else {
      mapMidDot.style.display = 'none';
    }
  }

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => updateMapLineGeometry()).observe(mapNav);
  }

  function syncMapVisuals() {
    if (!activeStep) {
      mapSvg.setAttribute('hidden', '');
      mapBanner.hidden = true;
      sceneButtons.forEach((btn) => {
        delete btn.dataset.routeRole;
      });
      return;
    }

    const { fromId, nextStepId, targetId } = activeStep;
    const toIdx = scenes.findIndex((s) => s.id === targetId);

    sceneButtons.forEach((btn, idx) => {
      const id = scenes[idx].id;
      if (id === targetId) btn.dataset.routeRole = 'target';
      else if (id === nextStepId) btn.dataset.routeRole = 'via';
      else if (id === fromId) btn.dataset.routeRole = 'start';
      else delete btn.dataset.routeRole;
    });

    const targetName = scenes[toIdx]?.name ?? targetId;
    const nextName = scenes.find((s) => s.id === nextStepId)?.name ?? nextStepId;
    const visitor = getVisitorName?.().trim() ?? '';
    const prefix = visitor ? `${visitor}, ruta` : 'Ruta';
    mapBannerText.textContent = nextStepId === targetId
      ? `${prefix} activa hacia ${targetName}: sigue la línea en el visor 360°`
      : `${prefix} hacia ${targetName}: avanza primero a ${nextName}`;

    mapSvg.removeAttribute('hidden');
    mapBanner.hidden = false;
    updateMapLineGeometry();
  }

  let closeTimer = 0;

  function hideGuideSmoothly() {
    if (viewerOverlay.hidden && hudChip.hidden) return;
    if (closeTimer) return;
    viewerOverlay.dataset.closing = 'true';
    hudChip.dataset.closing = 'true';
    closeTimer = window.setTimeout(() => {
      closeTimer = 0;
      if (!activeStep) {
        viewerOverlay.hidden = true;
        hudChip.hidden = true;
        delete viewerOverlay.dataset.closing;
        delete hudChip.dataset.closing;
      }
    }, 240);
  }

  function cancelHideGuide() {
    if (closeTimer) {
      window.clearTimeout(closeTimer);
      closeTimer = 0;
    }
    delete viewerOverlay.dataset.closing;
    delete hudChip.dataset.closing;
  }

  function updateHotspotHighlight(nextStepId?: SceneId): HTMLButtonElement | null {
    let guidedBtn: HTMLButtonElement | null = null;
    const hotspots = viewerContainer.querySelectorAll<HTMLButtonElement>('.tour-hotspot');
    hotspots.forEach((btn) => {
      if (nextStepId && !btn.hidden && btn.dataset.targetNode === nextStepId) {
        btn.dataset.guided = 'true';
        guidedBtn = btn;
      } else {
        delete btn.dataset.guided;
      }
    });
    const plane = (guidedBtn as HTMLButtonElement | null)?.querySelector<HTMLElement>('.tour-hotspot-plane') ?? null;
    if (plane) {
      if (hotspotRingSvg.parentElement !== plane) {
        plane.prepend(hotspotRingSvg);
      }
    } else if (hotspotRingSvg.parentElement) {
      hotspotRingSvg.remove();
    }
    return guidedBtn;
  }

  return {
    getActiveStep() {
      return activeStep;
    },
    setGuide(fromId: SceneId, targetId: SceneId | null): RouteGuideStep | null {
      if (!targetId || fromId === targetId) {
        activeStep = null;
        hideGuideSmoothly();
        updateHotspotHighlight(undefined);
        syncMapVisuals();
        return null;
      }

      activeStep = resolveRouteGuideStep(fromId, targetId, scenes);
      if (!activeStep) {
        hideGuideSmoothly();
        updateHotspotHighlight(undefined);
        syncMapVisuals();
        return null;
      }

      const targetName = scenes.find((s) => s.id === activeStep!.targetId)?.name ?? activeStep.targetId;
      const nextName = scenes.find((s) => s.id === activeStep!.nextStepId)?.name ?? activeStep.nextStepId;
      const multiHop = activeStep.nextStepId !== activeStep.targetId;
      const visitor = getVisitorName?.().trim() ?? '';

      targetBadge.textContent = multiHop
        ? `Paso 1: ${nextName} → ${targetName}`
        : `Sigue hacia ${targetName}`;
      hudText.textContent = multiHop
        ? `${visitor ? `${visitor} · ` : ''}Guía activa a ${targetName} (vía ${nextName})`
        : `${visitor ? `${visitor} · ` : ''}Guía activa hacia ${targetName}`;

      cancelHideGuide();
      viewerOverlay.hidden = false;
      hudChip.hidden = false;
      updateHotspotHighlight(activeStep.nextStepId);
      syncMapVisuals();
      return activeStep;
    },
    renderProjection(proj: RouteGuideProjection | null) {
      if (!activeStep || !proj) {
        if (!closeTimer) viewerOverlay.hidden = true;
        return;
      }
      cancelHideGuide();
      viewerOverlay.hidden = false;
      const guidedBtn = updateHotspotHighlight(activeStep.nextStepId);

      const { width, height, targetX, targetY, isEdge, floorHomography } = proj;
      viewerSvg.setAttribute('viewBox', `0 0 ${width} ${height}`);

      const startX = width * 0.5;
      const startY = height - Math.min(54, height * 0.11);
      const rawDx = targetX - startX;
      const rawDy = targetY - startY;

      const approachGuessX = startX + rawDx * 0.72 - targetX;
      const approachGuessY = startY + rawDy * 0.88 - targetY;
      const approachLen = Math.hypot(approachGuessX, approachGuessY) || 1;
      const approachDirX = approachGuessX / approachLen;
      const approachDirY = approachGuessY / approachLen;

      let endX = targetX;
      let endY = targetY;
      let badgeOffset = isEdge ? 26 : 48;

      if (isEdge || !guidedBtn) {
        ringAnchor.hidden = false;
        ringAnchor.dataset.mode = 'edge';
        ringAnchor.style.transform = `translate3d(${targetX.toFixed(2)}px, ${targetY.toFixed(2)}px, 0) translate(-50%, -50%)`;
        ringPlane.style.transform = '';
        const rad = isEdge ? EDGE_RING_RADIUS : FLOATING_RING_RADIUS;
        endX = targetX + approachDirX * rad;
        endY = targetY + approachDirY * rad;
      } else if (floorHomography) {
        ringAnchor.hidden = true;
        const { rimX, rimY, topExtent } = resolveFloorRingPerimeterOffset(
          floorHomography,
          approachDirX,
          approachDirY,
        );
        endX = targetX + rimX;
        endY = targetY + rimY;
        badgeOffset = topExtent + 22;
      } else {
        ringAnchor.hidden = true;
        endX = targetX + approachDirX * FLOATING_RING_RADIUS;
        endY = targetY + approachDirY * FLOATING_RING_RADIUS;
      }

      const dx = endX - startX;
      const dy = endY - startY;
      const cp1X = startX + dx * 0.18;
      const cp1Y = startY + dy * 0.45;
      const cp2X = startX + dx * 0.72;
      const cp2Y = startY + dy * 0.88;

      const pathD = `M ${startX.toFixed(1)} ${startY.toFixed(1)} C ${cp1X.toFixed(1)} ${cp1Y.toFixed(1)}, ${cp2X.toFixed(1)} ${cp2Y.toFixed(1)}, ${endX.toFixed(1)} ${endY.toFixed(1)}`;
      glowPath.setAttribute('d', pathD);
      basePath.setAttribute('d', pathD);
      pulsePath.setAttribute('d', pathD);

      originDot.setAttribute('cx', startX.toFixed(1));
      originDot.setAttribute('cy', startY.toFixed(1));

      const guidedHasCategory = guidedBtn?.dataset.hasCategory === 'true';
      if (!isEdge && guidedHasCategory) {
        badgeOffset = Math.max(badgeOffset, 82);
      }

      const badgeX = Math.min(width - 110, Math.max(110, targetX));
      const badgeY = Math.min(height - 36, Math.max(44, targetY - badgeOffset));
      targetBadge.style.left = `${badgeX.toFixed(1)}px`;
      targetBadge.style.top = `${badgeY.toFixed(1)}px`;
      if (isEdge) targetBadge.dataset.edge = 'true';
      else delete targetBadge.dataset.edge;
    },
  };
}
