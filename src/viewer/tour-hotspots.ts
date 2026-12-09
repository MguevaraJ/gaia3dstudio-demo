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
  type OverlayMargins,
  type PanoramaWalkState,
  type WorldPoint3D,
} from './spatial-overlays';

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

  function ensurePool(sceneId: SceneId): TourHotspotEntry[] {
    const existing = pools.get(sceneId);
    if (existing) return existing;

    const scene = sceneById.get(sceneId);
    if (!scene || !scene.links.length) {
      pools.set(sceneId, []);
      return [];
    }

    const entries = scene.links.map<TourHotspotEntry>((link) => {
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

      const plane = document.createElement('span');
      plane.className = 'tour-hotspot-plane';
      plane.setAttribute('aria-hidden', 'true');
      plane.innerHTML =
        '<span class="tour-hotspot-disc"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 15 7-7 7 7" vector-effect="non-scaling-stroke"/></svg></span>';
      arrow.append(plane);

      const warmTarget = () => warmSceneOnIntent(targetId, panoramaPath(targetId), link.arrivalYaw, tileLevels);
      arrow.addEventListener('pointerenter', warmTarget, { passive: true });
      arrow.addEventListener('focus', warmTarget, { passive: true });
      arrow.addEventListener('touchstart', (event) => {
        warmTarget();
        event.stopPropagation();
      }, { passive: true });
      arrow.addEventListener('mousedown', (event) => event.stopPropagation());
      arrow.addEventListener('click', () => {
        if (document.activeElement === arrow) container.focus({ preventScroll: true });
        onHotspot(targetId);
      });

      container.append(arrow);
      return {
        button: arrow,
        plane,
        anchor,
        placement,
        margins: categoryLabel ? CATEGORY_MARGINS : DEFAULT_MARGINS,
      };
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

  return {
    activateScene(id: SceneId) {
      if (currentSceneId && currentSceneId !== id) {
        pools.get(currentSceneId)?.forEach(({ button }) => {
          button.hidden = true;
          button.style.opacity = '';
        });
      }
      currentSceneId = id;
      ensurePool(id);
      sync();
    },
    sync,
  };
}
