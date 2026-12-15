import type { PanoramaCameraState } from './panorama';

export interface SphericalQuad {
  yawMinDeg: number;
  yawMaxDeg: number;
  pitchMinDeg: number;
  pitchMaxDeg: number;
}

export interface QuadProjectionResult {
  visible: boolean;
  matrix3d: string;
}

const DEG_TO_RAD = Math.PI / 180;

function projectSphericalPoint(
  yawDeg: number,
  pitchDeg: number,
  cam: PanoramaCameraState,
  fovPx: number,
): { x: number; y: number; depth: number } {
  const yaw = yawDeg * DEG_TO_RAD;
  const pitch = pitchDeg * DEG_TO_RAD;
  const cosP = Math.cos(pitch);
  const ux = cosP * Math.sin(yaw);
  const uy = Math.sin(pitch);
  const uz = -cosP * Math.cos(yaw);

  const cy = Math.cos(cam.yaw);
  const sy = Math.sin(cam.yaw);
  const cp = Math.cos(cam.pitch);
  const sp = Math.sin(cam.pitch);

  const x1 = ux * cy + uz * sy;
  const z1 = -ux * sy + uz * cy;
  const py = cp * uy + sp * z1;
  const pz = -sp * uy + cp * z1;
  const depth = -pz;

  if (depth <= 0.08) {
    return { x: 0, y: 0, depth };
  }

  return {
    x: cam.width * 0.5 + (x1 / depth) * fovPx,
    y: cam.height * 0.5 - (py / depth) * fovPx,
    depth,
  };
}

/**
 * Computes a CSS matrix3d homography mapping a canonical DOM rectangle (0..width, 0..height)
 * directly onto a spherical surface quad in the 360° panorama.
 */
export function projectSphericalQuad(
  quad: SphericalQuad,
  width: number,
  height: number,
  cam: PanoramaCameraState,
): QuadProjectionResult {
  if (!cam.width || !cam.height || width <= 0 || height <= 0) {
    return { visible: false, matrix3d: '' };
  }

  const vFovRad = (Math.max(20, Math.min(120, cam.vFovDeg || 65)) * Math.PI) / 180;
  const fovPx = (cam.height * 0.5) / Math.tan(vFovRad * 0.5);

  const tl = projectSphericalPoint(quad.yawMinDeg, quad.pitchMaxDeg, cam, fovPx);
  const tr = projectSphericalPoint(quad.yawMaxDeg, quad.pitchMaxDeg, cam, fovPx);
  const br = projectSphericalPoint(quad.yawMaxDeg, quad.pitchMinDeg, cam, fovPx);
  const bl = projectSphericalPoint(quad.yawMinDeg, quad.pitchMinDeg, cam, fovPx);

  if (tl.depth <= 0.08 || tr.depth <= 0.08 || br.depth <= 0.08 || bl.depth <= 0.08) {
    return { visible: false, matrix3d: '' };
  }

  const minX = Math.min(tl.x, tr.x, br.x, bl.x);
  const maxX = Math.max(tl.x, tr.x, br.x, bl.x);
  const minY = Math.min(tl.y, tr.y, br.y, bl.y);
  const maxY = Math.max(tl.y, tr.y, br.y, bl.y);
  const margin = 80;
  if (maxX < -margin || minX > cam.width + margin || maxY < -margin || minY > cam.height + margin) {
    return { visible: false, matrix3d: '' };
  }

  const x0 = tl.x;
  const y0 = tl.y;
  const x1 = tr.x;
  const y1 = tr.y;
  const x2 = br.x;
  const y2 = br.y;
  const x3 = bl.x;
  const y3 = bl.y;

  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(det) < 1e-6) {
    return { visible: false, matrix3d: '' };
  }

  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const h = (dx1 * dy3 - dx3 * dy1) / det;
  const a = (x1 - x0 + g * x1) / width;
  const b = (x3 - x0 + h * x3) / height;
  const d = (y1 - y0 + g * y1) / width;
  const e = (y3 - y0 + h * y3) / height;
  const gw = g / width;
  const hh = h / height;

  const matrix3d = `matrix3d(${a.toFixed(6)},${d.toFixed(6)},0,${gw.toFixed(8)},${b.toFixed(6)},${e.toFixed(6)},0,${hh.toFixed(8)},0,0,1,0,${x0.toFixed(2)},${y0.toFixed(2)},0,1)`;
  return { visible: true, matrix3d };
}
