import universalLogoUrl from '../assets/universal-logo.svg';
import type { SceneId, SceneProduct } from '../tour/manifest';
import { withPanoramaVersion } from '../viewer/network-loader';
import { getProductPreview } from '../viewer/product-model';

export interface VrAssetCache {
  getImage(url: string): HTMLImageElement | null;
  getSceneThumb(panoramaPath: (id: SceneId) => string, sceneId: SceneId): HTMLImageElement | null;
  getScenePreview(panoramaPath: (id: SceneId) => string, sceneId: SceneId): HTMLImageElement | null;
  getProductThumb(model: SceneProduct['model']): HTMLImageElement | null;
  getUniversalLogo(): HTMLImageElement | null;
  dispose(): void;
}

const UNI_STEM_PATH =
  'M7 14C7 8.8 10.5 6 16 6C21.5 6 25 8.8 25 14V34.5C25 43.2 30.8 46.8 39.2 45.8C43.8 45.2 47.8 43.5 51 41.2Q52.8 42.2 52.2 44C47.6 52.8 39.4 58 29 58C15.6 58 7 49.4 7 35.5Z';
const UNI_SHEEN_PATH = 'M9.5 34.5V14.2C9.5 10.4 12.1 8.4 16 8.4C18.5 8.4 20.6 9.2 21.8 10.8';
const GAIA_HEART_PATH = 'M10 18C8 16 0 11 0 6C0 1 6 -1 10 4C14 -1 20 1 20 6C20 11 12 16 10 18Z';

export function createVrAssetCache(onAssetReady: () => void): VrAssetCache {
  const entries = new Map<string, { img: HTMLImageElement | null; failed: boolean }>();
  const productUrls = new Map<SceneProduct['model'], string>();
  let disposed = false;

  function getImage(rawUrl: string): HTMLImageElement | null {
    if (!rawUrl || disposed) return null;
    const url = rawUrl.includes('/panoramas/') ? withPanoramaVersion(rawUrl) : rawUrl;
    const existing = entries.get(url);
    if (existing) return existing.img;

    const record = { img: null as HTMLImageElement | null, failed: false };
    entries.set(url, record);

    const img = new Image();
    if (/^https?:\/\//i.test(url)) {
      img.crossOrigin = 'anonymous';
    }
    img.decoding = 'async';
    img.onload = () => {
      if (disposed) return;
      record.img = img;
      onAssetReady();
    };
    img.onerror = () => {
      record.failed = true;
    };
    img.src = url;
    return null;
  }

  return {
    getImage,
    getSceneThumb(panoramaPath, sceneId) {
      return getImage(`${panoramaPath(sceneId)}/thumb.jpg`);
    },
    getScenePreview(panoramaPath, sceneId) {
      return getImage(`${panoramaPath(sceneId)}/preview.jpg`);
    },
    getProductThumb(model) {
      let dataUrl = productUrls.get(model);
      if (dataUrl === undefined) {
        dataUrl = getProductPreview(model);
        productUrls.set(model, dataUrl);
      }
      return dataUrl ? getImage(dataUrl) : null;
    },
    getUniversalLogo() {
      return getImage(universalLogoUrl);
    },
    dispose() {
      disposed = true;
      entries.clear();
      productUrls.clear();
    },
  };
}

export function drawCoverImageRounded(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  imgW: number,
  imgH: number,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
) {
  if (imgW <= 0 || imgH <= 0) return;
  const targetRatio = w / h;
  const srcRatio = imgW / imgH;
  let sx = 0;
  let sy = 0;
  let sw = imgW;
  let sh = imgH;
  if (srcRatio > targetRatio) {
    sw = imgH * targetRatio;
    sx = (imgW - sw) * 0.5;
  } else {
    sh = imgW / targetRatio;
    sy = (imgH - sh) * 0.5;
  }

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
}

export function drawContainImageRounded(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  imgW: number,
  imgH: number,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  backdrop = 'rgba(5, 13, 36, 0.85)',
) {
  if (imgW <= 0 || imgH <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = backdrop;
  ctx.fill();
  ctx.clip();

  const scale = Math.min(w / imgW, h / imgH);
  const dw = imgW * scale;
  const dh = imgH * scale;
  const dx = x + (w - dw) * 0.5;
  const dy = y + (h - dh) * 0.5;
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

export function drawMiniUniGlyph(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  isUniversal: boolean,
) {
  if (typeof Path2D === 'undefined') return;
  ctx.save();
  if (isUniversal) {
    const scale = size / 64;
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.translate(-32, -32);
    ctx.fillStyle = '#2962ff';
    ctx.fill(new Path2D(UNI_STEM_PATH));
    ctx.fillStyle = '#ff4b3e';
    ctx.beginPath();
    ctx.roundRect(39, 6, 18, 31, 7.5);
    ctx.fill();
  } else {
    const scale = size / 20;
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.translate(-10, -9.5);
    ctx.fillStyle = '#7ef2da';
    ctx.fill(new Path2D(GAIA_HEART_PATH));
  }
  ctx.restore();
}

function lerpHex(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): string {
  const k = Math.max(0, Math.min(1, t));
  const r = Math.round(a[0] + (b[0] - a[0]) * k);
  const g = Math.round(a[1] + (b[1] - a[1]) * k);
  const bl = Math.round(a[2] + (b[2] - a[2]) * k);
  return `rgb(${r}, ${g}, ${bl})`;
}

function sampleKeyframes(
  keyframes: ReadonlyArray<readonly [number, number]>,
  tNorm: number,
): number {
  const t = ((tNorm % 1) + 1) % 1;
  for (let i = 0; i < keyframes.length - 1; i++) {
    const [t0, v0] = keyframes[i];
    const [t1, v1] = keyframes[i + 1];
    if (t >= t0 && t <= t1) {
      const span = Math.max(1e-5, t1 - t0);
      const u = (t - t0) / span;
      const eased = 0.5 - 0.5 * Math.cos(u * Math.PI);
      return v0 + (v1 - v0) * eased;
    }
  }
  return keyframes[0][1];
}

interface OrbitFlashSpec {
  sizeRatio: number;
  angleZ: number;
  cosTilt: number;
  startRad: number;
  periodSec: number;
  hoverScale: number;
  rgb: readonly [number, number, number];
}

const UNI_ORBITS: readonly OrbitFlashSpec[] = [
  {
    sizeRatio: 1,
    angleZ: (-34 * Math.PI) / 180,
    cosTilt: Math.cos((68 * Math.PI) / 180),
    startRad: (20 * Math.PI) / 180,
    periodSec: 5,
    hoverScale: 1.04,
    rgb: [79, 210, 255],
  },
  {
    sizeRatio: 102 / 114,
    angleZ: (27 * Math.PI) / 180,
    cosTilt: Math.cos((64 * Math.PI) / 180),
    startRad: (162 * Math.PI) / 180,
    periodSec: 6,
    hoverScale: 1.025,
    rgb: [255, 88, 75],
  },
  {
    sizeRatio: 92 / 114,
    angleZ: (59 * Math.PI) / 180,
    cosTilt: Math.cos((65 * Math.PI) / 180),
    startRad: (222 * Math.PI) / 180,
    periodSec: 7,
    hoverScale: 1.045,
    rgb: [91, 137, 255],
  },
];

const GAIA_ORBITS: readonly OrbitFlashSpec[] = [
  { ...UNI_ORBITS[0], rgb: [85, 246, 227] },
  { ...UNI_ORBITS[1], rgb: [255, 196, 108] },
  { ...UNI_ORBITS[2], rgb: [187, 156, 255] },
];

function drawOrbitFlashPass(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  orbits: readonly OrbitFlashSpec[],
  phaseSec: number,
  hovered: boolean,
  pass: 'back' | 'front',
) {
  const arcSpan = (105 * Math.PI) / 180;
  const steps = 24;
  const widthScale = radius / 57;

  for (const orb of orbits) {
    const r = radius * 1.08 * orb.sizeRatio * (hovered ? orb.hoverScale : 1);
    const cosZ = Math.cos(orb.angleZ);
    const sinZ = Math.sin(orb.angleZ);
    const head = orb.startRad + (phaseSec / orb.periodSec) * Math.PI * 2;

    ctx.save();
    if (hovered) {
      ctx.shadowColor = `rgba(${orb.rgb[0]}, ${orb.rgb[1]}, ${orb.rgb[2]}, 0.72)`;
      ctx.shadowBlur = 6 * widthScale;
    }

    for (let i = 0; i < steps; i++) {
      const u0 = i / steps;
      const u1 = (i + 1) / steps;
      const uMid = (u0 + u1) * 0.5;
      const a0 = head - arcSpan * (1 - u0);
      const a1 = head - arcSpan * (1 - u1);
      const aMid = (a0 + a1) * 0.5;

      // In CSS rotateX(+tilt), sin(theta) >= 0 projects to +Z (in front of avatar), < 0 behind avatar
      const isFront = Math.sin(aMid) >= 0;
      if ((pass === 'front') !== isFront) continue;

      let alpha: number;
      if (uMid < 0.42) {
        alpha = (uMid / 0.42) * 0.42;
      } else if (uMid < 0.8) {
        alpha = 0.42 + ((uMid - 0.42) / 0.38) * 0.58;
      } else if (uMid <= 0.94) {
        alpha = 1;
      } else {
        alpha = Math.max(0, 1 - (uMid - 0.94) / 0.06);
      }
      if (alpha <= 0.015) continue;

      const specMix = uMid > 0.8 ? Math.min(1, (uMid - 0.8) / 0.14) : 0;
      const cr = Math.round(orb.rgb[0] + (255 - orb.rgb[0]) * specMix);
      const cg = Math.round(orb.rgb[1] + (254 - orb.rgb[1]) * specMix);
      const cb = Math.round(orb.rgb[2] + (247 - orb.rgb[2]) * specMix);

      const lx0 = r * Math.cos(a0);
      const ly0 = r * orb.cosTilt * Math.sin(a0);
      const lx1 = r * Math.cos(a1);
      const ly1 = r * orb.cosTilt * Math.sin(a1);

      const x0 = cx + lx0 * cosZ - ly0 * sinZ;
      const y0 = cy + lx0 * sinZ + ly0 * cosZ;
      const x1 = cx + lx1 * cosZ - ly1 * sinZ;
      const y1 = cy + lx1 * sinZ + ly1 * cosZ;

      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${alpha.toFixed(3)})`;
      ctx.lineWidth = (1.5 + 2.5 * Math.pow(uMid, 0.75)) * widthScale * (hovered ? 1.12 : 1);
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    ctx.restore();
  }
}

export function drawAgentAvatar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  isUniversal: boolean,
  phaseSec = 0,
  hovered = false,
) {
  ctx.save();
  const centerCy = hovered ? cy - 1 : cy;

  // Radial bioluminescent halo matching .gaia-orbit (no orbital track lines)
  const glow = ctx.createRadialGradient(cx, centerCy, radius * 0.1, cx, centerCy, radius * 1.24);
  if (isUniversal) {
    glow.addColorStop(0, hovered ? 'rgba(96, 212, 255, 0.52)' : 'rgba(78, 198, 255, 0.44)');
    glow.addColorStop(0.46, 'rgba(29, 78, 216, 0.14)');
    glow.addColorStop(1, 'rgba(8, 24, 68, 0)');
  } else {
    glow.addColorStop(0, hovered ? 'rgba(156, 244, 236, 0.48)' : 'rgba(135, 227, 230, 0.36)');
    glow.addColorStop(0.64, 'rgba(16, 34, 29, 0)');
    glow.addColorStop(1, 'rgba(16, 34, 29, 0)');
  }
  ctx.fillStyle = glow;
  ctx.save();
  ctx.translate(cx, centerCy);
  ctx.scale(1.15, 0.82);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const orbits = isUniversal ? UNI_ORBITS : GAIA_ORBITS;

  // Back hemisphere of the 3D flashes (passes behind Uni / Gaia like CSS preserve-3d)
  drawOrbitFlashPass(ctx, cx, centerCy, radius, orbits, phaseSec, hovered, 'back');

  // Center Floating Glyph matching exact normal-mode CSS keyframes
  const pulse7 = (phaseSec % 7) / 7;
  if (isUniversal && typeof Path2D !== 'undefined') {
    const hoverPhase = phaseSec / 1.6;
    const rotDeg = hovered
      ? sampleKeyframes(
          [
            [0, -5],
            [0.24, -3],
            [0.46, -4.5],
            [0.68, -3.5],
            [1, -5],
          ],
          hoverPhase,
        )
      : -5;
    const hoverScale = hovered
      ? 1.025 *
        sampleKeyframes(
          [
            [0, 1.015],
            [0.24, 1.065],
            [0.46, 1.025],
            [0.68, 1.05],
            [1, 1.015],
          ],
          hoverPhase,
        )
      : 1;
    const capY = hovered
      ? sampleKeyframes(
          [
            [0, 0],
            [0.3, -2.2],
            [0.65, -1],
            [1, 0],
          ],
          hoverPhase,
        )
      : 0;
    const capScale = hovered
      ? sampleKeyframes(
          [
            [0, 1],
            [0.3, 1.03],
            [0.65, 1],
            [1, 1],
          ],
          hoverPhase,
        )
      : 1;

    const cobaltStop = lerpHex(
      [34, 81, 229],
      [59, 118, 255],
      sampleKeyframes(
        [
          [0, 0],
          [0.5, 1],
          [1, 0],
        ],
        pulse7,
      ),
    );
    const coralStop = lerpHex(
      [246, 65, 54],
      [255, 105, 89],
      sampleKeyframes(
        [
          [0, 0],
          [0.55, 1],
          [1, 0],
        ],
        pulse7,
      ),
    );

    const scale = ((radius * 1.2) / 64) * hoverScale;
    ctx.save();
    ctx.translate(cx, centerCy - 1.5);
    ctx.rotate((rotDeg * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.translate(-32, -32);

    ctx.shadowColor = hovered ? 'rgba(116, 224, 255, 0.85)' : 'rgba(86, 208, 255, 0.62)';
    ctx.shadowBlur = (hovered ? 18 : 13) * (radius / 57);

    const blueGrad = ctx.createLinearGradient(8, 4, 54, 58);
    blueGrad.addColorStop(0, '#8ec5ff');
    blueGrad.addColorStop(0.38, cobaltStop);
    blueGrad.addColorStop(0.92, '#0f2585');
    const stem = new Path2D(UNI_STEM_PATH);
    ctx.fillStyle = blueGrad;
    ctx.fill(stem);
    ctx.shadowBlur = 0;

    ctx.strokeStyle = 'rgba(174, 232, 255, 0.42)';
    ctx.lineWidth = 2.4;
    ctx.stroke(stem);

    const sheen = new Path2D(UNI_SHEEN_PATH);
    ctx.strokeStyle = 'rgba(230, 246, 255, 0.65)';
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.stroke(sheen);

    // Floating red/coral capsule piece (.uni-u-capsule)
    ctx.save();
    ctx.translate(48, 21.5 + capY);
    ctx.scale(capScale, capScale);
    ctx.translate(-48, -21.5);
    const redGrad = ctx.createLinearGradient(39, 6, 56, 37);
    redGrad.addColorStop(0, '#ffb199');
    redGrad.addColorStop(0.42, coralStop);
    redGrad.addColorStop(0.94, '#c41923');
    ctx.beginPath();
    ctx.roundRect(39, 6, 18, 31, 7.5);
    ctx.fillStyle = redGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 210, 203, 0.42)';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(42, 27);
    ctx.lineTo(42, 13.5);
    ctx.quadraticCurveTo(42, 8.6, 47.4, 8.6);
    ctx.strokeStyle = 'rgba(255, 240, 235, 0.68)';
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  } else if (typeof Path2D !== 'undefined') {
    const hoverPhase = phaseSec / 1.6;
    const rotDeg = hovered
      ? sampleKeyframes(
          [
            [0, -8],
            [0.22, -6],
            [0.42, -7.5],
            [0.62, -6.5],
            [1, -8],
          ],
          hoverPhase,
        )
      : -8;
    const hoverScale = hovered
      ? 1.025 *
        sampleKeyframes(
          [
            [0, 1.015],
            [0.22, 1.06],
            [0.42, 1.025],
            [0.62, 1.045],
            [1, 1.015],
          ],
          hoverPhase,
        )
      : 1;
    const aquaStop = lerpHex(
      [85, 246, 227],
      [128, 229, 217],
      sampleKeyframes(
        [
          [0, 0],
          [0.48, 1],
          [1, 0],
        ],
        pulse7,
      ),
    );
    const goldStop = lerpHex(
      [255, 196, 108],
      [255, 208, 143],
      sampleKeyframes(
        [
          [0, 0],
          [0.61, 1],
          [1, 0],
        ],
        pulse7,
      ),
    );
    const scale = ((radius * 1.32) / 20) * hoverScale;
    ctx.save();
    ctx.translate(cx, centerCy);
    ctx.rotate((rotDeg * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.translate(-10, -9.5);
    ctx.shadowColor = hovered ? 'rgba(85, 246, 227, 0.8)' : 'rgba(135, 242, 230, 0.62)';
    ctx.shadowBlur = hovered ? 16 : 12;
    const heartGrad = ctx.createLinearGradient(2, 0, 18, 19);
    heartGrad.addColorStop(0, '#fffdfa');
    heartGrad.addColorStop(0.46, aquaStop);
    heartGrad.addColorStop(0.82, goldStop);
    const heart = new Path2D(GAIA_HEART_PATH);
    ctx.fillStyle = heartGrad;
    ctx.fill(heart);
    ctx.restore();
  }

  // Front hemisphere of the 3D flashes (passes in front of Uni / Gaia)
  drawOrbitFlashPass(ctx, cx, centerCy, radius, orbits, phaseSec, hovered, 'front');

  ctx.restore();
}
