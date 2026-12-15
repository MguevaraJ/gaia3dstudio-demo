import type { PanoramaCameraState } from './panorama';

export interface PanoramaWalkState {
  x: number;
  y: number;
  z: number;
  progress: number;
  active: boolean;
}

export interface WorldPoint3D {
  x: number;
  y: number;
  z: number;
  initialDist: number;
  isFloor: boolean;
}

export interface OverlayMargins {
  x: number;
  top: number;
  bottom: number;
}

export interface ProjectedOverlayPoint {
  visible: boolean;
  x: number;
  y: number;
  depth: number;
  relYaw: number;
  relPitch: number;
  distanceScale: number;
  opacity: number;
}

const EYE_HEIGHT_M = 1.5;
const FLOATING_RADIUS_M = 4.2;

export function createSphericalAnchor(yawRad: number, pitchRad: number, isFloor: boolean): WorldPoint3D {
  if (isFloor) {
    const tanDown = Math.max(0.18, Math.tan(-pitchRad));
    const r = Math.min(6.0, Math.max(1.6, EYE_HEIGHT_M / tanDown));
    const y = -r * Math.tan(-pitchRad);
    const x = r * Math.sin(yawRad);
    const z = -r * Math.cos(yawRad);
    return { x, y, z, initialDist: Math.hypot(x, y, z), isFloor: true };
  }
  const cosP = Math.cos(pitchRad);
  const x = FLOATING_RADIUS_M * cosP * Math.sin(yawRad);
  const y = FLOATING_RADIUS_M * Math.sin(pitchRad);
  const z = -FLOATING_RADIUS_M * cosP * Math.cos(yawRad);
  return { x, y, z, initialDist: FLOATING_RADIUS_M, isFloor: false };
}

export function projectAnchor(
  anchor: WorldPoint3D,
  cam: PanoramaCameraState,
  walk: PanoramaWalkState,
  margins: OverlayMargins,
): ProjectedOverlayPoint {
  if (!cam.width || !cam.height) {
    return { visible: false, x: 0, y: 0, depth: 0, relYaw: 0, relPitch: 0, distanceScale: 1, opacity: 0 };
  }

  const dx = anchor.x - (walk.active ? walk.x : 0);
  const dy = anchor.y - (walk.active ? walk.y : 0);
  const dz = anchor.z - (walk.active ? walk.z : 0);

  const cy = Math.cos(cam.yaw);
  const sy = Math.sin(cam.yaw);
  const cp = Math.cos(cam.pitch);
  const sp = Math.sin(cam.pitch);

  const x1 = dx * cy + dz * sy;
  const z1 = -dx * sy + dz * cy;
  const py = cp * dy + sp * z1;
  const pz = -sp * dy + cp * z1;
  const depth = -pz;

  if (depth <= 0.12) {
    return { visible: false, x: 0, y: 0, depth, relYaw: 0, relPitch: 0, distanceScale: 1, opacity: 0 };
  }

  const vFovRad = (Math.max(20, Math.min(120, cam.vFovDeg || 65)) * Math.PI) / 180;
  const fovPx = (cam.height * 0.5) / Math.tan(vFovRad * 0.5);
  const x = cam.width * 0.5 + (x1 / depth) * fovPx;
  const y = cam.height * 0.5 - (py / depth) * fovPx;

  const inBounds =
    x >= -margins.x &&
    x <= cam.width + margins.x &&
    y >= -margins.top &&
    y <= cam.height + margins.bottom;

  let opacity = 1;
  if (walk.active && !anchor.isFloor && depth < 1.85) {
    opacity = Math.max(0, Math.min(1, (depth - 0.9) / 0.95));
  }

  if (!inBounds || opacity <= 0.01) {
    return { visible: false, x, y, depth, relYaw: 0, relPitch: 0, distanceScale: 1, opacity: 0 };
  }

  const horiz = Math.hypot(dx, dz);
  const dist3d = Math.hypot(dx, dy, dz);
  const relYaw = Math.atan2(dx, -dz);
  const relPitch = Math.atan2(dy, Math.max(1e-4, horiz));
  const distanceScale = walk.active
    ? Math.min(1.38, Math.max(0.86, anchor.initialDist / Math.max(0.65, dist3d)))
    : 1;

  return { visible: true, x, y, depth, relYaw, relPitch, distanceScale, opacity };
}

export function unprojectScreenToSpherical(
  screenX: number,
  screenY: number,
  cam: PanoramaCameraState,
): { yawDeg: number; pitchDeg: number } {
  const width = Math.max(1, cam.width);
  const height = Math.max(1, cam.height);
  const vFovRad = (Math.max(20, Math.min(120, cam.vFovDeg || 65)) * Math.PI) / 180;
  const fovPx = (height * 0.5) / Math.tan(vFovRad * 0.5);

  const x1 = (screenX - width * 0.5) / fovPx;
  const yCam = (height * 0.5 - screenY) / fovPx;
  const zCam = -1;

  const cp = Math.cos(cam.pitch);
  const sp = Math.sin(cam.pitch);
  const dy = cp * yCam - sp * zCam;
  const z1 = sp * yCam + cp * zCam;

  const cy = Math.cos(cam.yaw);
  const sy = Math.sin(cam.yaw);
  const dx = x1 * cy - z1 * sy;
  const dz = x1 * sy + z1 * cy;

  const yawRad = Math.atan2(dx, -dz);
  const pitchRad = Math.atan2(dy, Math.max(1e-5, Math.hypot(dx, dz)));
  const radToDeg = 180 / Math.PI;
  return {
    yawDeg: Math.round(yawRad * radToDeg * 100) / 100,
    pitchDeg: Math.round(Math.max(-85, Math.min(85, pitchRad * radToDeg)) * 100) / 100,
  };
}

export function applyWalkClearance(
  walk: PanoramaWalkState,
  anchorX: number,
  anchorZ: number,
  minRadius = 0.78,
): { x: number; y: number; z: number } {
  if (!walk.active || walk.progress <= 0) {
    return { x: 0, y: 0, z: 0 };
  }
  const dx = walk.x - anchorX;
  const dz = walk.z - anchorZ;
  const dist = Math.hypot(dx, dz);
  if (dist >= minRadius) {
    return { x: walk.x, y: walk.y, z: walk.z };
  }
  if (dist < 1e-4) {
    return { x: anchorX + minRadius, y: walk.y, z: anchorZ };
  }
  const scale = minRadius / dist;
  return {
    x: anchorX + dx * scale,
    y: walk.y,
    z: anchorZ + dz * scale,
  };
}

export function createOutgoingOverlayDissolver(container: HTMLElement) {
  const layer = document.createElement('div');
  layer.className = 'scene-crossfade-overlays';
  layer.setAttribute('aria-hidden', 'true');
  container.append(layer);
  let activeAnim: Animation | undefined;

  function clear() {
    activeAnim?.cancel();
    activeAnim = undefined;
    delete layer.dataset.active;
    layer.replaceChildren();
  }

  return {
    capture(selector: string): boolean {
      clear();
      const box = container.getBoundingClientRect();
      if (!box.width || !box.height) return false;
      const candidates = container.querySelectorAll<HTMLElement>(selector);
      let count = 0;

      candidates.forEach((el) => {
        if (layer.contains(el)) return;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) <= 0.02) {
          return;
        }
        const rect = el.getBoundingClientRect();
        if (
          rect.width <= 0 ||
          rect.height <= 0 ||
          rect.right <= box.left ||
          rect.left >= box.right ||
          rect.bottom <= box.top ||
          rect.top >= box.bottom
        ) {
          return;
        }
        const clone = el.cloneNode(true) as HTMLElement;
        clone.removeAttribute('id');
        clone.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
        clone.inert = true;
        clone.style.pointerEvents = 'none';
        layer.append(clone);
        count++;
      });

      if (count > 0) {
        layer.dataset.active = 'true';
        return true;
      }
      return false;
    },
    dissolve(reducedMotion: boolean, durationMs = 640) {
      if (layer.dataset.active !== 'true') return;
      if (typeof layer.animate !== 'function') {
        clear();
        return;
      }
      const anim = layer.animate(
        [
          { opacity: 1, transform: 'scale(1)' },
          { opacity: 0, transform: reducedMotion ? 'scale(1)' : 'scale(1.06)' },
        ],
        {
          duration: reducedMotion ? 280 : durationMs,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        },
      );
      activeAnim = anim;
      void anim.finished
        .catch(() => {})
        .finally(() => {
          if (activeAnim === anim) clear();
        });
    },
    clear,
  };
}
