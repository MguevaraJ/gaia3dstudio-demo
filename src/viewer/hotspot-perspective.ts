import type { PanoramaCameraState } from './panorama';

export type HotspotPlacement = 'floor' | 'floating';

/**
 * Links pitched at or below -12° intersect the walkable foreground floor;
 * shallower or positive pitches sit on portals, archways, or mid-air vistas.
 */
export const FLOOR_PITCH_THRESHOLD_RAD = (-12 * Math.PI) / 180;

const REF_VFOV_RAD = (65 * Math.PI) / 180;
const MIN_SCALE = 0.78;
const MAX_SCALE = 1.26;

export interface FloorHotspotEntry {
  button: HTMLButtonElement;
  plane: HTMLElement;
  yawRad: number;
  pitchRad: number;
  mounted: boolean;
}

export function parseAngleRad(value: string | number): number {
  if (typeof value === 'number') return value;
  const trimmed = value.trim().toLowerCase();
  if (trimmed.endsWith('deg')) {
    return (parseFloat(trimmed) * Math.PI) / 180;
  }
  if (trimmed.endsWith('rad')) {
    return parseFloat(trimmed);
  }
  return parseFloat(trimmed) || 0;
}

export function resolveHotspotPlacement(pitchRad: number): HotspotPlacement {
  return pitchRad <= FLOOR_PITCH_THRESHOLD_RAD ? 'floor' : 'floating';
}

export interface FloorHotspotHomography {
  m11: number;
  m12: number;
  m14: number;
  m21: number;
  m22: number;
  m24: number;
  css: string;
}

/**
 * Projects a horizontal floor disc (normal = +Y world, forward = link yaw)
 * onto the viewer's rectilinear image plane as a local CSS matrix3d homography.
 */
export function computeFloorHotspotHomography(
  yawRad: number,
  pitchRad: number,
  cam: PanoramaCameraState,
  distanceScale = 1,
): FloorHotspotHomography | null {
  const vFovRad = (Math.max(20, Math.min(120, cam.vFovDeg || 65)) * Math.PI) / 180;
  const halfH = (cam.height > 0 ? cam.height : 720) * 0.5;
  const fovPx = halfH / Math.tan(vFovRad * 0.5);
  const refFovPx = halfH / Math.tan(REF_VFOV_RAD * 0.5);

  const deltaYaw = yawRad - cam.yaw;
  const sDelta = Math.sin(deltaYaw);
  const cDelta = Math.cos(deltaYaw);
  const cosTheta = Math.cos(pitchRad);
  const sinTheta = Math.sin(pitchRad);
  const sp = Math.sin(cam.pitch);
  const cp = Math.cos(cam.pitch);

  const px = cosTheta * sDelta;
  const py = cp * sinTheta - sp * cosTheta * cDelta;
  const pz = -sp * sinTheta - cp * cosTheta * cDelta;
  const depth = -pz;

  if (depth <= 0.08) {
    return null;
  }

  const nx = px / depth;
  const ny = -py / depth;
  const rawScale = ((fovPx / refFovPx) / Math.max(0.72, depth)) * distanceScale;
  const k = Math.max(MIN_SCALE, Math.min(MAX_SCALE * distanceScale, rawScale));

  const rx = cDelta;
  const ry = sp * sDelta;
  const rz = cp * sDelta;

  const ux = sDelta;
  const uy = -sp * cDelta;
  const uz = -cp * cDelta;

  const m11 = k * (rx + nx * rz);
  const m12 = k * (-ry + ny * rz);
  const m14 = (-k * rz) / fovPx;

  const m21 = k * (-ux - nx * uz);
  const m22 = k * (uy - ny * uz);
  const m24 = (k * uz) / fovPx;

  const css = `matrix3d(${m11.toFixed(5)},${m12.toFixed(5)},0,${m14.toFixed(7)},${m21.toFixed(5)},${m22.toFixed(5)},0,${m24.toFixed(7)},0,0,1,0,0,0,0,1)`;
  return { m11, m12, m14, m21, m22, m24, css };
}

export function computeFloorHotspotMatrix(
  yawRad: number,
  pitchRad: number,
  cam: PanoramaCameraState,
  distanceScale = 1,
): string {
  return computeFloorHotspotHomography(yawRad, pitchRad, cam, distanceScale)?.css ?? 'scale(0)';
}

export function syncFloorHotspots(
  entries: Set<FloorHotspotEntry>,
  cam: PanoramaCameraState,
): void {
  for (const entry of entries) {
    if (entry.button.isConnected) {
      entry.mounted = true;
      entry.plane.style.transform = computeFloorHotspotMatrix(entry.yawRad, entry.pitchRad, cam);
    } else if (entry.mounted) {
      entries.delete(entry);
    }
  }
}
