import { scenes, type SceneId } from '../tour/manifest';
import './route-guide.css';

export interface RouteGuideStep {
  fromId: SceneId;
  nextStepId: SceneId;
  targetId: SceneId;
  pathIds: SceneId[];
  linkPosition: { yaw: string; pitch: string };
}

export function computeRoutePath(fromId: SceneId, targetId: SceneId): SceneId[] {
  const fromIdx = scenes.findIndex((s) => s.id === fromId);
  const toIdx = scenes.findIndex((s) => s.id === targetId);
  if (fromIdx < 0 || toIdx < 0) return [];
  const step = fromIdx <= toIdx ? 1 : -1;
  const path: SceneId[] = [];
  for (let i = fromIdx; ; i += step) {
    path.push(scenes[i].id);
    if (i === toIdx) break;
  }
  return path;
}

export function resolveRouteGuideStep(fromId: SceneId, targetId: SceneId): RouteGuideStep | null {
  if (fromId === targetId) return null;
  const pathIds = computeRoutePath(fromId, targetId);
  if (pathIds.length < 2) return null;
  const nextStepId = pathIds[1];
  const fromScene = scenes.find((s) => s.id === fromId);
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
}

export interface RouteGuideOverlayOptions {
  viewerContainer: HTMLElement;
  mapNav: HTMLElement;
  sceneButtons: HTMLButtonElement[];
  onCancelGuide: () => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

export function createRouteGuideController({
  viewerContainer,
  mapNav,
  sceneButtons,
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
  stop1.setAttribute('stop-color', '#55f6e3');
  stop1.setAttribute('stop-opacity', '0.15');
  const stop2 = document.createElementNS(SVG_NS, 'stop');
  stop2.setAttribute('offset', '45%');
  stop2.setAttribute('stop-color', '#55f6e3');
  stop2.setAttribute('stop-opacity', '0.9');
  const stop3 = document.createElementNS(SVG_NS, 'stop');
  stop3.setAttribute('offset', '100%');
  stop3.setAttribute('stop-color', '#ffd48a');
  stop3.setAttribute('stop-opacity', '1');
  grad.append(stop1, stop2, stop3);
  defs.append(grad);

  const glowPath = document.createElementNS(SVG_NS, 'path');
  glowPath.classList.add('viewer-route-glow');
  const basePath = document.createElementNS(SVG_NS, 'path');
  basePath.classList.add('viewer-route-base');
  const pulsePath = document.createElementNS(SVG_NS, 'path');
  pulsePath.classList.add('viewer-route-pulse');
  const targetRing = document.createElementNS(SVG_NS, 'circle');
  targetRing.classList.add('viewer-route-ring');
  targetRing.setAttribute('r', '28');
  const originDot = document.createElementNS(SVG_NS, 'circle');
  originDot.classList.add('viewer-route-origin');
  originDot.setAttribute('r', '5');

  viewerSvg.append(defs, glowPath, basePath, pulsePath, originDot, targetRing);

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

  viewerOverlay.append(viewerSvg, targetBadge);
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
    mapBannerText.textContent = nextStepId === targetId
      ? `Ruta activa hacia ${targetName}: sigue la línea en el visor 360°`
      : `Ruta hacia ${targetName}: avanza primero a ${nextName}`;

    mapSvg.removeAttribute('hidden');
    mapBanner.hidden = false;
    updateMapLineGeometry();
  }

  function updateHotspotHighlight(nextStepId?: SceneId) {
    const hotspots = viewerContainer.querySelectorAll<HTMLButtonElement>('.tour-hotspot');
    hotspots.forEach((btn) => {
      if (nextStepId && btn.dataset.targetNode === nextStepId) {
        btn.dataset.guided = 'true';
      } else {
        delete btn.dataset.guided;
      }
    });
  }

  return {
    getActiveStep() {
      return activeStep;
    },
    setGuide(fromId: SceneId, targetId: SceneId | null): RouteGuideStep | null {
      if (!targetId || fromId === targetId) {
        activeStep = null;
        viewerOverlay.hidden = true;
        hudChip.hidden = true;
        updateHotspotHighlight(undefined);
        syncMapVisuals();
        return null;
      }

      activeStep = resolveRouteGuideStep(fromId, targetId);
      if (!activeStep) {
        viewerOverlay.hidden = true;
        hudChip.hidden = true;
        updateHotspotHighlight(undefined);
        syncMapVisuals();
        return null;
      }

      const targetName = scenes.find((s) => s.id === activeStep!.targetId)?.name ?? activeStep.targetId;
      const nextName = scenes.find((s) => s.id === activeStep!.nextStepId)?.name ?? activeStep.nextStepId;
      const multiHop = activeStep.nextStepId !== activeStep.targetId;

      targetBadge.textContent = multiHop
        ? `Paso 1: ${nextName} → ${targetName}`
        : `Sigue hacia ${targetName}`;
      hudText.textContent = multiHop
        ? `Guía activa a ${targetName} (vía ${nextName})`
        : `Guía activa hacia ${targetName}`;

      viewerOverlay.hidden = false;
      hudChip.hidden = false;
      updateHotspotHighlight(activeStep.nextStepId);
      syncMapVisuals();
      return activeStep;
    },
    renderProjection(proj: RouteGuideProjection | null) {
      if (!activeStep || !proj) {
        viewerOverlay.hidden = true;
        return;
      }
      viewerOverlay.hidden = false;
      updateHotspotHighlight(activeStep.nextStepId);

      const { width, height, targetX, targetY, isEdge } = proj;
      viewerSvg.setAttribute('viewBox', `0 0 ${width} ${height}`);

      const startX = width * 0.5;
      const startY = height - Math.min(54, height * 0.11);
      const dx = targetX - startX;
      const dy = targetY - startY;

      const cp1X = startX + dx * 0.18;
      const cp1Y = startY + dy * 0.45;
      const cp2X = startX + dx * 0.72;
      const cp2Y = startY + dy * 0.88;

      const pathD = `M ${startX.toFixed(1)} ${startY.toFixed(1)} C ${cp1X.toFixed(1)} ${cp1Y.toFixed(1)}, ${cp2X.toFixed(1)} ${cp2Y.toFixed(1)}, ${targetX.toFixed(1)} ${targetY.toFixed(1)}`;
      glowPath.setAttribute('d', pathD);
      basePath.setAttribute('d', pathD);
      pulsePath.setAttribute('d', pathD);

      originDot.setAttribute('cx', startX.toFixed(1));
      originDot.setAttribute('cy', startY.toFixed(1));

      targetRing.setAttribute('cx', targetX.toFixed(1));
      targetRing.setAttribute('cy', targetY.toFixed(1));
      targetRing.setAttribute('r', isEdge ? '18' : '32');

      const badgeX = Math.min(width - 110, Math.max(110, targetX));
      const badgeY = Math.min(height - 36, Math.max(44, targetY - (isEdge ? 26 : 44)));
      targetBadge.style.left = `${badgeX.toFixed(1)}px`;
      targetBadge.style.top = `${badgeY.toFixed(1)}px`;
      if (isEdge) targetBadge.dataset.edge = 'true';
      else delete targetBadge.dataset.edge;
    },
  };
}
