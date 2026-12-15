import type { Scene, SceneId, ScenePoint } from '../tour/manifest';
import { getUniversalScreenTopEdge3D } from '../tour/universal-posters';
import { getExperienceIconSvg } from '../ui/point-experiences/coffee-illustrations';
import { parseAngleRad, resolveHotspotPlacement } from './hotspot-perspective';
import type { PanoramaCameraState } from './panorama';
import {
  createSphericalAnchor,
  projectAnchor,
  unprojectScreenToSpherical,
  type OverlayMargins,
  type PanoramaWalkState,
  type WorldPoint3D,
} from './spatial-overlays';

export interface PointHotspotEditCallbacks {
  onSelect: (sceneId: SceneId, pointIndex: number) => void;
  onMove: (sceneId: SceneId, pointIndex: number, yawDeg: number, pitchDeg: number) => void;
}

export interface PointHotspotsOptions {
  container: HTMLElement;
  scenes: readonly Scene[];
  getCameraState: () => PanoramaCameraState;
  getWalkState: () => PanoramaWalkState;
  onPointHotspot?: (point: ScenePoint) => void;
}

interface PointHotspotEntry {
  pointIndex: number;
  point: ScenePoint;
  anchor: WorldPoint3D;
  screenTopAnchors?: readonly [WorldPoint3D, WorldPoint3D, WorldPoint3D];
  dot: HTMLButtonElement;
}

const POINT_MARGINS: OverlayMargins = { x: 48, top: 56, bottom: 48 };
const STATIC_WALK_STATE: PanoramaWalkState = { active: false, progress: 0, x: 0, y: 0, z: 0 };

function toWorldAnchor(v: { x: number; y: number; z: number }): WorldPoint3D {
  return { x: v.x, y: v.y, z: v.z, initialDist: Math.hypot(v.x, v.y, v.z), isFloor: false };
}

function buildPointDot(point: ScenePoint, pointIndex: number): HTMLButtonElement {
  const dot = document.createElement('button');
  dot.type = 'button';
  dot.className = 'point-hotspot';
  dot.hidden = true;
  dot.dataset.pointIndex = String(pointIndex);

  if (point.curiosity) {
    dot.dataset.kind = 'curiosity';
    const label = `¿Sabías que…?: ${point.label}`;
    dot.title = label;
    dot.setAttribute('aria-label', label);
    dot.innerHTML =
      '<span class="point-hotspot-badge" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="7.2" r="1.75" fill="currentColor"/><path d="M10.3 11.2h2.2v6.2h1.2" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
    const tip = document.createElement('span');
    tip.className = 'point-hotspot-tip';
    tip.setAttribute('aria-hidden', 'true');
    tip.textContent = `¿Sabías que…? · ${point.label}`;
    dot.append(tip);
  } else if (point.trivia) {
    dot.dataset.kind = 'trivia';
    const label = `Trivia: ${point.label}`;
    dot.title = label;
    dot.setAttribute('aria-label', label);
    dot.innerHTML =
      '<span class="point-hotspot-badge" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M9.3 9.1a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.4-2.7 4" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="17.8" r="1.5" fill="currentColor"/></svg></span>';
    const tip = document.createElement('span');
    tip.className = 'point-hotspot-tip';
    tip.setAttribute('aria-hidden', 'true');
    tip.textContent = `Trivia · ${point.label}`;
    dot.append(tip);
  } else if (point.posterLabel) {
    dot.dataset.kind = 'poster';
    const label = `${point.label} (Ver información y video)`;
    dot.title = label;
    dot.setAttribute('aria-label', label);
    dot.innerHTML =
      '<span class="point-hotspot-poster-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5Z"/></svg></span>' +
      '<span class="point-hotspot-poster-text"></span>';
    const textEl = dot.querySelector('.point-hotspot-poster-text');
    if (textEl) textEl.textContent = point.label;
  } else if (point.experience) {
    dot.dataset.kind = 'experience';
    dot.dataset.experienceType = point.experience.type;
    const stageNum = String(point.experience.stageNumber).padStart(2, '0');
    const label = `Estación ${stageNum}: ${point.label}`;
    dot.title = label;
    dot.setAttribute('aria-label', label);
    dot.innerHTML = `<span class="point-hotspot-exp-ring" aria-hidden="true">${getExperienceIconSvg(point.experience.icon)}</span>`;
    const tip = document.createElement('span');
    tip.className = 'point-hotspot-tip';
    tip.setAttribute('aria-hidden', 'true');
    tip.textContent = `${stageNum} · ${point.label}`;
    dot.append(tip);
  } else {
    const label = `Señalar: ${point.label}`;
    dot.title = label;
    dot.setAttribute('aria-label', label);
  }

  return dot;
}

export function createPointHotspotsController(options: PointHotspotsOptions) {
  const { container, scenes, getCameraState, getWalkState, onPointHotspot } = options;

  const sceneById = new Map<SceneId, Scene>(scenes.map((scene) => [scene.id, scene]));
  const pools = new Map<SceneId, PointHotspotEntry[]>();
  let currentSceneId: SceneId | undefined;
  let activePoint: ScenePoint | undefined;
  let editMode = false;
  let editCallbacks: PointHotspotEditCallbacks | undefined;
  let selectedPointIndex: number | null = null;

  function applySelectedHighlight() {
    if (!currentSceneId) return;
    const entries = pools.get(currentSceneId);
    if (!entries) return;
    for (const entry of entries) {
      if (editMode && selectedPointIndex === entry.pointIndex) {
        entry.dot.dataset.editSelected = 'true';
      } else {
        delete entry.dot.dataset.editSelected;
      }
    }
  }

  function ensurePool(sceneId: SceneId): PointHotspotEntry[] {
    const existing = pools.get(sceneId);
    if (existing) return existing;

    const scene = sceneById.get(sceneId);
    if (!onPointHotspot || !scene || !scene.points.length) {
      pools.set(sceneId, []);
      return [];
    }

    const entries = scene.points.map<PointHotspotEntry>((point, pointIndex) => {
      const yawRad = parseAngleRad(point.position.yaw);
      const pitchRad = parseAngleRad(point.position.pitch);
      const anchor = createSphericalAnchor(yawRad, pitchRad, resolveHotspotPlacement(pitchRad) === 'floor');
      const dot = buildPointDot(point, pointIndex);
      const topEdge = point.posterLabel && point.screenId ? getUniversalScreenTopEdge3D(point.screenId) : undefined;
      const screenTopAnchors = topEdge
        ? ([toWorldAnchor(topEdge.left), toWorldAnchor(topEdge.center), toWorldAnchor(topEdge.right)] as const)
        : undefined;

      const entry: PointHotspotEntry = { pointIndex, point, anchor, screenTopAnchors, dot };

      let dragPointerId: number | null = null;
      let dragStartX = 0;
      let dragStartY = 0;
      let didDrag = false;
      let suppressClick = false;
      let lastYawDeg = (yawRad * 180) / Math.PI;
      let lastPitchDeg = (pitchRad * 180) / Math.PI;

      dot.addEventListener('pointerdown', (event) => {
        event.stopPropagation();
        if (!editMode) return;
        if (event.button !== 0 && event.pointerType === 'mouse') return;
        event.preventDefault();
        dragPointerId = event.pointerId;
        dragStartX = event.clientX;
        dragStartY = event.clientY;
        didDrag = false;
        dot.setPointerCapture?.(event.pointerId);
      });

      dot.addEventListener('pointermove', (event) => {
        if (!editMode || dragPointerId !== event.pointerId) return;
        const dx = event.clientX - dragStartX;
        const dy = event.clientY - dragStartY;
        if (!didDrag && Math.hypot(dx, dy) < 5) return;
        if (!didDrag) {
          didDrag = true;
          dot.dataset.editDragging = 'true';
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
        entry.screenTopAnchors = undefined;
        entry.anchor = createSphericalAnchor(
          nextYawRad,
          nextPitchRad,
          resolveHotspotPlacement(nextPitchRad) === 'floor',
        );
        sync();
      });

      const finishDrag = (event: PointerEvent) => {
        if (dragPointerId !== event.pointerId) return;
        dragPointerId = null;
        delete dot.dataset.editDragging;
        if (dot.hasPointerCapture?.(event.pointerId)) {
          dot.releasePointerCapture(event.pointerId);
        }
        if (didDrag) {
          didDrag = false;
          suppressClick = true;
          editCallbacks?.onMove(sceneId, entry.pointIndex, lastYawDeg, lastPitchDeg);
        }
      };

      dot.addEventListener('pointerup', finishDrag);
      dot.addEventListener('pointercancel', finishDrag);
      dot.addEventListener('mousedown', (event) => event.stopPropagation());
      dot.addEventListener('touchstart', (event) => event.stopPropagation(), { passive: true });
      dot.addEventListener('click', (event) => {
        if (suppressClick) {
          suppressClick = false;
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        if (editMode) {
          event.preventDefault();
          event.stopPropagation();
          editCallbacks?.onSelect(sceneId, entry.pointIndex);
          return;
        }
        if (document.activeElement === dot) container.focus({ preventScroll: true });
        onPointHotspot(point);
      });

      container.append(dot);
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
    if (!cam.width || !cam.height) return;
    const walk = getWalkState();

    for (const { point, anchor, screenTopAnchors, dot } of entries) {
      if (screenTopAnchors) {
        const projCenter = projectAnchor(screenTopAnchors[1], cam, STATIC_WALK_STATE, POINT_MARGINS);
        if (!projCenter.visible) {
          dot.hidden = true;
          continue;
        }
        const projLeft = projectAnchor(screenTopAnchors[0], cam, STATIC_WALK_STATE, POINT_MARGINS);
        const projRight = projectAnchor(screenTopAnchors[2], cam, STATIC_WALK_STATE, POINT_MARGINS);
        let topY = projCenter.y;
        if (projLeft.depth > 0.25 && projLeft.y < topY) topY = projLeft.y;
        if (projRight.depth > 0.25 && projRight.y < topY) topY = projRight.y;

        dot.hidden = false;
        if (point === activePoint && !editMode) dot.dataset.suppressed = 'true';
        else delete dot.dataset.suppressed;
        dot.style.left = `${projCenter.x.toFixed(2)}px`;
        dot.style.top = `${topY.toFixed(2)}px`;
        dot.style.opacity = '';
        continue;
      }

      const proj = projectAnchor(anchor, cam, point.posterLabel ? STATIC_WALK_STATE : walk, POINT_MARGINS);
      if (!proj.visible) {
        dot.hidden = true;
        continue;
      }
      dot.hidden = false;
      if (point === activePoint && !editMode) dot.dataset.suppressed = 'true';
      else delete dot.dataset.suppressed;
      dot.style.left = `${proj.x.toFixed(2)}px`;
      dot.style.top = `${proj.y.toFixed(2)}px`;
      dot.style.opacity = point !== activePoint && proj.opacity < 0.999 ? proj.opacity.toFixed(3) : '';
    }
  }

  function destroyPool(sceneId: SceneId) {
    const existing = pools.get(sceneId);
    if (!existing) return;
    for (const entry of existing) {
      entry.dot.remove();
    }
    pools.delete(sceneId);
  }

  return {
    activateScene(id: SceneId) {
      if (currentSceneId && currentSceneId !== id) {
        pools.get(currentSceneId)?.forEach(({ dot }) => {
          dot.hidden = true;
          dot.style.opacity = '';
          delete dot.dataset.suppressed;
          delete dot.dataset.editSelected;
        });
      }
      currentSceneId = id;
      activePoint = undefined;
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
    setActivePoint(point?: ScenePoint) {
      activePoint = point;
      sync();
    },
    setEditMode(enabled: boolean, callbacks?: PointHotspotEditCallbacks) {
      editMode = enabled;
      editCallbacks = enabled ? callbacks : undefined;
      if (!enabled) selectedPointIndex = null;
      applySelectedHighlight();
      sync();
    },
    setSelectedIndex(index: number | null) {
      selectedPointIndex = index;
      applySelectedHighlight();
    },
    sync,
  };
}
