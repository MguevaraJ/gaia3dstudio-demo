import type { Scene, SceneId, TileLevel } from '../tour/manifest';
import {
  computeFloorHotspotMatrix,
  parseAngleRad,
  resolveHotspotPlacement,
  type HotspotPlacement,
} from './hotspot-perspective';
import { warmSceneOnIntent } from './network-loader';
import type { PanoramaCameraState } from './panorama';
import {
  createSphericalAnchor,
  projectAnchor,
  unprojectScreenToSpherical,
  type OverlayMargins,
  type PanoramaWalkState,
  type WorldPoint3D,
} from './spatial-overlays';

export interface TourHotspotEditCallbacks {
  onSelect: (sceneId: SceneId, linkIndex: number) => void;
  onMove: (sceneId: SceneId, linkIndex: number, yawDeg: number, pitchDeg: number) => void;
}

export interface TourHotspotsOptions {
  container: HTMLElement;
  scenes: readonly Scene[];
  tileLevels: TileLevel[];
  panoramaPath: (id: SceneId) => string;
  getCameraState: () => PanoramaCameraState;
  getWalkState: () => PanoramaWalkState;
  onHotspot: (id: SceneId) => void;
}

interface TourHotspotEntry {
  linkIndex: number;
  button: HTMLButtonElement;
  plane: HTMLElement;
  anchor: WorldPoint3D;
  placement: HotspotPlacement;
  margins: OverlayMargins;
}

const DEFAULT_MARGINS: OverlayMargins = { x: 58, top: 58, bottom: 58 };
const CATEGORY_MARGINS: OverlayMargins = { x: 104, top: 92, bottom: 58 };

export function createTourHotspotsController(options: TourHotspotsOptions) {
  const {
    container,
    scenes,
    tileLevels,
    panoramaPath,
    getCameraState,
    getWalkState,
    onHotspot,
  } = options;

  const sceneById = new Map<SceneId, Scene>(scenes.map((scene) => [scene.id, scene]));
  const pools = new Map<SceneId, TourHotspotEntry[]>();
  let currentSceneId: SceneId | undefined;
  let editMode = false;
  let editCallbacks: TourHotspotEditCallbacks | undefined;
  let selectedLinkIndex: number | null = null;

  function applySelectedHighlight() {
    if (!currentSceneId) return;
    const entries = pools.get(currentSceneId);
    if (!entries) return;
    for (const entry of entries) {
      if (editMode && selectedLinkIndex === entry.linkIndex) {
        entry.button.dataset.editSelected = 'true';
      } else {
        delete entry.button.dataset.editSelected;
      }
    }
  }

  function ensurePool(sceneId: SceneId): TourHotspotEntry[] {
    const existing = pools.get(sceneId);
    if (existing) return existing;

    const scene = sceneById.get(sceneId);
    if (!scene || !scene.links.length) {
      pools.set(sceneId, []);
      return [];
    }

    const entries = scene.links.map<TourHotspotEntry>((link, linkIndex) => {
      const targetId = link.nodeId;
      const yawRad = parseAngleRad(link.position.yaw);
      const pitchRad = parseAngleRad(link.position.pitch);
      const placement = resolveHotspotPlacement(pitchRad);
      const anchor = createSphericalAnchor(yawRad, pitchRad, placement === 'floor');
      const categoryLabel = link.categoryLabel;

      const arrow = document.createElement('button');
      arrow.type = 'button';
      arrow.className = 'tour-hotspot';
      arrow.hidden = true;
      arrow.dataset.targetNode = targetId;
      arrow.dataset.placement = placement;
      arrow.dataset.linkIndex = String(linkIndex);

      const targetName = sceneById.get(targetId)?.name ?? targetId;
      const label = categoryLabel ? `Ir a ${categoryLabel} (${targetName})` : `Ir a ${targetName}`;
      arrow.title = label;
      arrow.setAttribute('aria-label', label);

      if (categoryLabel) {
        arrow.dataset.hasCategory = 'true';
        const badge = document.createElement('span');
        badge.className = 'tour-hotspot-category';
        badge.textContent = categoryLabel;
        arrow.append(badge);
      }

      const zoomWrap = document.createElement('span');
      zoomWrap.className = 'tour-hotspot-zoom';
      zoomWrap.setAttribute('aria-hidden', 'true');

      const plane = document.createElement('span');
      plane.className = 'tour-hotspot-plane';
      plane.innerHTML =
        '<span class="tour-hotspot-disc"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m5 15 7-7 7 7"/></svg></span>';
      zoomWrap.append(plane);
      arrow.append(zoomWrap);

      const entry: TourHotspotEntry = {
        linkIndex,
        button: arrow,
        plane,
        anchor,
        placement,
        margins: categoryLabel ? CATEGORY_MARGINS : DEFAULT_MARGINS,
      };

      const warmTarget = () => {
        if (!editMode) warmSceneOnIntent(targetId, panoramaPath(targetId), link.arrivalYaw, tileLevels);
      };
      arrow.addEventListener('pointerenter', warmTarget, { passive: true });
      arrow.addEventListener('focus', warmTarget, { passive: true });

      let dragPointerId: number | null = null;
      let dragStartX = 0;
      let dragStartY = 0;
      let didDrag = false;
      let suppressClick = false;
      let lastYawDeg = (yawRad * 180) / Math.PI;
      let lastPitchDeg = (pitchRad * 180) / Math.PI;

      arrow.addEventListener('pointerdown', (event) => {
        warmTarget();
        event.stopPropagation();
        if (!editMode) return;
        if (event.button !== 0 && event.pointerType === 'mouse') return;
        event.preventDefault();
        dragPointerId = event.pointerId;
        dragStartX = event.clientX;
        dragStartY = event.clientY;
        didDrag = false;
        arrow.setPointerCapture?.(event.pointerId);
      });
      arrow.addEventListener('pointermove', (event) => {
        if (!editMode || dragPointerId !== event.pointerId) return;
        const dx = event.clientX - dragStartX;
        const dy = event.clientY - dragStartY;
        if (!didDrag && Math.hypot(dx, dy) < 5) return;
        if (!didDrag) {
          didDrag = true;
          arrow.dataset.editDragging = 'true';
        }
        event.preventDefault();
        event.stopPropagation();
        const rect = container.getBoundingClientRect();
        const spherical = unprojectScreenToSpherical(
          event.clientX - rect.left,
          event.clientY - rect.top,
          getCameraState(),
        );
        lastYawDeg = spherical.yawDeg;
        lastPitchDeg = spherical.pitchDeg;
        const nextYawRad = (spherical.yawDeg * Math.PI) / 180;
        const nextPitchRad = (spherical.pitchDeg * Math.PI) / 180;
        const nextPlacement = resolveHotspotPlacement(nextPitchRad);
        entry.placement = nextPlacement;
        entry.anchor = createSphericalAnchor(nextYawRad, nextPitchRad, nextPlacement === 'floor');
        arrow.dataset.placement = nextPlacement;
        if (nextPlacement !== 'floor') {
          entry.plane.style.transform = '';
        }
        sync();
      });
      const finishDrag = (event: PointerEvent) => {
        if (dragPointerId !== event.pointerId) return;
        dragPointerId = null;
        delete arrow.dataset.editDragging;
        if (arrow.hasPointerCapture?.(event.pointerId)) {
          arrow.releasePointerCapture(event.pointerId);
        }
        if (didDrag) {
          didDrag = false;
          suppressClick = true;
          editCallbacks?.onMove(sceneId, entry.linkIndex, lastYawDeg, lastPitchDeg);
        }
      };
      arrow.addEventListener('pointerup', finishDrag);
      arrow.addEventListener('pointercancel', finishDrag);
      arrow.addEventListener('touchstart', (event) => {
        warmTarget();
        event.stopPropagation();
      }, { passive: true });
      arrow.addEventListener('mousedown', (event) => event.stopPropagation());
      arrow.addEventListener('click', (event) => {
        if (suppressClick) {
          suppressClick = false;
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        if (editMode) {
          event.preventDefault();
          event.stopPropagation();
          editCallbacks?.onSelect(sceneId, entry.linkIndex);
          return;
        }
        if (document.activeElement === arrow) container.focus({ preventScroll: true });
        onHotspot(targetId);
      });

      container.append(arrow);
      return entry;
    });

    pools.set(sceneId, entries);
    return entries;
  }

  function sync() {
    if (!currentSceneId) return;
    const entries = pools.get(currentSceneId);
    if (!entries?.length) return;

    const cam = getCameraState();
    const walk = getWalkState();

    for (const entry of entries) {
      const proj = projectAnchor(entry.anchor, cam, walk, entry.margins);
      if (!proj.visible) {
        entry.button.hidden = true;
        continue;
      }
      entry.button.hidden = false;
      entry.button.style.transform = `translate3d(${proj.x.toFixed(2)}px, ${proj.y.toFixed(2)}px, 0) translate(-50%, -50%)`;
      entry.button.style.opacity = proj.opacity < 0.999 ? proj.opacity.toFixed(3) : '';
      if (entry.placement === 'floor') {
        entry.plane.style.transform = computeFloorHotspotMatrix(
          proj.relYaw,
          proj.relPitch,
          cam,
          proj.distanceScale,
        );
      }
    }
  }

  function destroyPool(sceneId: SceneId) {
    const existing = pools.get(sceneId);
    if (!existing) return;
    for (const entry of existing) {
      entry.button.remove();
    }
    pools.delete(sceneId);
  }

  return {
    activateScene(id: SceneId) {
      if (currentSceneId && currentSceneId !== id) {
        pools.get(currentSceneId)?.forEach(({ button }) => {
          button.hidden = true;
          button.style.opacity = '';
          delete button.dataset.editSelected;
        });
      }
      currentSceneId = id;
      ensurePool(id);
      applySelectedHighlight();
      sync();
    },
    refreshScene(id?: SceneId) {
      const targetId = id ?? currentSceneId;
      if (!targetId) return;
      destroyPool(targetId);
      if (targetId === currentSceneId) {
        ensurePool(targetId);
        applySelectedHighlight();
        sync();
      }
    },
    setEditMode(enabled: boolean, callbacks?: TourHotspotEditCallbacks) {
      editMode = enabled;
      editCallbacks = enabled ? callbacks : undefined;
      if (!enabled) selectedLinkIndex = null;
      applySelectedHighlight();
    },
    setSelectedIndex(index: number | null) {
      selectedLinkIndex = index;
      applySelectedHighlight();
    },
    sync,
  };
}
