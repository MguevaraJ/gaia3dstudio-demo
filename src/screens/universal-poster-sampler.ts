import {
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
} from 'three';
import {
  POSTER_TOPICS,
  UNIVERSAL_SCREENS_BY_SCENE,
  type UniversalPosterTopic,
  type UniversalPosterTopicKey,
  type UniversalScreenConfig,
} from '../tour/universal-posters';
import { runWhenIdle } from '../viewer/network-loader';
import { panoramaPath } from '../viewer/panorama';
import { withPanoramaVersion } from '../viewer/network-loader';
import {
  createTopicPosterTexture,
  UNIVERSAL_SCREEN_FRONT_Z,
  UNIVERSAL_SCREEN_HEIGHT,
  UNIVERSAL_SCREEN_WIDTH,
} from './universal-screen-model';

const OUT_WIDTH = 512;
const OUT_HEIGHT = 1024;
const TILE_LEVEL_WIDTH = 6144;
const TILE_LEVEL_HEIGHT = 3072;
const TILE_SIZE = 768;
const INV_PI = 1 / Math.PI;
const INV_TWO_PI = 1 / (Math.PI * 2);

export interface UniversalPosterSamplerOptions {
  parsePosition: (position: { yaw: string; pitch: string }) => { yaw: number; pitch: number };
  maxAnisotropy?: number;
  onTextureUpdated?: () => void;
}

interface ScreenWorldPlane {
  cx: number;
  cy: number;
  cz: number;
  ux: number;
  uz: number;
  vy: number;
}

interface PanoramaCropPatch {
  panoW: number;
  panoH: number;
  minPx: number;
  minPy: number;
  cropW: number;
  cropH: number;
  data: Uint8ClampedArray;
}

function findClosestScreenConfigs(): Map<UniversalPosterTopicKey, UniversalScreenConfig> {
  const map = new Map<UniversalPosterTopicKey, UniversalScreenConfig>();
  for (const list of Object.values(UNIVERSAL_SCREENS_BY_SCENE)) {
    for (const cfg of list) {
      if (cfg.sceneId === cfg.closestSceneId) {
        map.set(cfg.topic.key, cfg);
      }
    }
  }
  return map;
}

function projectPlanePoint(plane: ScreenWorldPlane, s: number, t: number): { eu: number; ev: number } {
  const wx = plane.cx + s * plane.ux;
  const wy = plane.cy + t * plane.vy;
  const wz = plane.cz + s * plane.uz;
  const r = Math.hypot(wx, wy, wz) || 1;
  const rayYaw = Math.atan2(wx, -wz);
  const rayPitch = Math.asin(Math.max(-1, Math.min(1, wy / r)));
  let eu = rayYaw * INV_TWO_PI + 0.5;
  if (eu < 0) eu += 1;
  else if (eu >= 1) eu -= 1;
  const ev = Math.max(0, Math.min(1, 0.5 - rayPitch * INV_PI));
  return { eu, ev };
}

function computeEquirectBounds(plane: ScreenWorldPlane) {
  let minEu = 1;
  let maxEu = 0;
  let minEv = 1;
  let maxEv = 0;
  for (let gy = 0; gy <= 4; gy++) {
    const t = 0.5 - gy * 0.25;
    for (let gx = 0; gx <= 4; gx++) {
      const s = gx * 0.25 - 0.5;
      const { eu, ev } = projectPlanePoint(plane, s, t);
      if (eu < minEu) minEu = eu;
      if (eu > maxEu) maxEu = eu;
      if (ev < minEv) minEv = ev;
      if (ev > maxEv) maxEv = ev;
    }
  }
  return { minEu, maxEu, minEv, maxEv };
}

export function createUniversalPosterTextureSampler(options: UniversalPosterSamplerOptions) {
  const { parsePosition, maxAnisotropy = 4, onTextureUpdated } = options;
  const closestByTopic = findClosestScreenConfigs();
  const imageCache = new Map<string, Promise<HTMLImageElement>>();
  const textures = new Map<UniversalPosterTopicKey, { canvas: HTMLCanvasElement; texture: CanvasTexture }>();
  const started = new Set<UniversalPosterTopicKey>();
  const completed = new Set<UniversalPosterTopicKey>();
  let cancelIdleWarmup: (() => void) | undefined;
  let disposed = false;

  function loadImage(url: string): Promise<HTMLImageElement> {
    const cached = imageCache.get(url);
    if (cached) return cached;
    const promise = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => {
        imageCache.delete(url);
        reject(new Error(`No se pudo cargar ${url}`));
      };
      img.src = url;
    });
    imageCache.set(url, promise);
    return promise;
  }

  function createInitialEntry(topic: UniversalPosterTopic) {
    const canvas = document.createElement('canvas');
    canvas.width = OUT_WIDTH;
    canvas.height = OUT_HEIGHT;
    const ctx = canvas.getContext('2d')!;
    const fallback = createTopicPosterTexture(topic, 'idle');
    ctx.drawImage(fallback.image as HTMLCanvasElement, 0, 0, OUT_WIDTH, OUT_HEIGHT);
    fallback.dispose();

    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = maxAnisotropy;
    return { canvas, texture };
  }

  function ensureEntry(topic: UniversalPosterTopic) {
    let record = textures.get(topic.key);
    if (!record) {
      record = createInitialEntry(topic);
      textures.set(topic.key, record);
    }
    return record;
  }

  async function loadPatchFromTiles(baseUrl: string, plane: ScreenWorldPlane): Promise<PanoramaCropPatch> {
    const { minEu, maxEu, minEv, maxEv } = computeEquirectBounds(plane);
    const minPx = Math.max(0, Math.floor(minEu * TILE_LEVEL_WIDTH) - 4);
    const maxPx = Math.min(TILE_LEVEL_WIDTH - 1, Math.ceil(maxEu * TILE_LEVEL_WIDTH) + 4);
    const minPy = Math.max(0, Math.floor(minEv * TILE_LEVEL_HEIGHT) - 4);
    const maxPy = Math.min(TILE_LEVEL_HEIGHT - 1, Math.ceil(maxEv * TILE_LEVEL_HEIGHT) + 4);
    const colMin = Math.floor(minPx / TILE_SIZE);
    const colMax = Math.floor(maxPx / TILE_SIZE);
    const rowMin = Math.floor(minPy / TILE_SIZE);
    const rowMax = Math.floor(maxPy / TILE_SIZE);

    const jobs: Promise<{ col: number; row: number; img: HTMLImageElement }>[] = [];
    for (let row = rowMin; row <= rowMax; row++) {
      for (let col = colMin; col <= colMax; col++) {
        jobs.push(loadImage(withPanoramaVersion(`${baseUrl}/${TILE_LEVEL_WIDTH}/${col}-${row}.jpg`)).then((img) => ({ col, row, img })));
      }
    }
    const tiles = await Promise.all(jobs);
    const cropW = maxPx - minPx + 1;
    const cropH = maxPy - minPy + 1;
    const patch = document.createElement('canvas');
    patch.width = cropW;
    patch.height = cropH;
    const pCtx = patch.getContext('2d')!;
    for (const { col, row, img } of tiles) {
      pCtx.drawImage(img, col * TILE_SIZE - minPx, row * TILE_SIZE - minPy, TILE_SIZE, TILE_SIZE);
    }
    return {
      panoW: TILE_LEVEL_WIDTH,
      panoH: TILE_LEVEL_HEIGHT,
      minPx,
      minPy,
      cropW,
      cropH,
      data: pCtx.getImageData(0, 0, cropW, cropH).data,
    };
  }

  async function loadPatchFromPreview(baseUrl: string, plane: ScreenWorldPlane): Promise<PanoramaCropPatch> {
    const img = await loadImage(withPanoramaVersion(`${baseUrl}/preview.jpg`));
    const panoW = img.naturalWidth || 3072;
    const panoH = img.naturalHeight || 1536;
    const { minEu, maxEu, minEv, maxEv } = computeEquirectBounds(plane);
    const minPx = Math.max(0, Math.floor(minEu * panoW) - 3);
    const maxPx = Math.min(panoW - 1, Math.ceil(maxEu * panoW) + 3);
    const minPy = Math.max(0, Math.floor(minEv * panoH) - 3);
    const maxPy = Math.min(panoH - 1, Math.ceil(maxEv * panoH) + 3);
    const cropW = maxPx - minPx + 1;
    const cropH = maxPy - minPy + 1;
    const patch = document.createElement('canvas');
    patch.width = cropW;
    patch.height = cropH;
    const pCtx = patch.getContext('2d')!;
    pCtx.drawImage(img, -minPx, -minPy, panoW, panoH);
    return { panoW, panoH, minPx, minPy, cropW, cropH, data: pCtx.getImageData(0, 0, cropW, cropH).data };
  }

  function rectifyOntoCanvas(canvas: HTMLCanvasElement, plane: ScreenWorldPlane, patch: PanoramaCropPatch) {
    const ctx = canvas.getContext('2d')!;
    const outImg = ctx.createImageData(OUT_WIDTH, OUT_HEIGHT);
    const dst = outImg.data;
    const { data: src, panoW, panoH, minPx, minPy, cropW, cropH } = patch;
    const maxSx = Math.max(0, cropW - 1.001);
    const maxSy = Math.max(0, cropH - 1.001);

    for (let py = 0; py < OUT_HEIGHT; py++) {
      const t = 0.5 - (py + 0.5) / OUT_HEIGHT;
      const wy = plane.cy + t * plane.vy;
      const wy2 = wy * wy;
      const rowOffset = py * OUT_WIDTH * 4;

      for (let px = 0; px < OUT_WIDTH; px++) {
        const s = (px + 0.5) / OUT_WIDTH - 0.5;
        const wx = plane.cx + s * plane.ux;
        const wz = plane.cz + s * plane.uz;
        const r = Math.sqrt(wx * wx + wy2 + wz * wz) || 1;
        let eu = Math.atan2(wx, -wz) * INV_TWO_PI + 0.5;
        if (eu < 0) eu += 1;
        else if (eu >= 1) eu -= 1;
        const ev = 0.5 - Math.asin(Math.max(-1, Math.min(1, wy / r))) * INV_PI;

        const sx = Math.max(0, Math.min(maxSx, eu * panoW - 0.5 - minPx));
        const sy = Math.max(0, Math.min(maxSy, ev * panoH - 0.5 - minPy));
        const x0 = sx | 0;
        const y0 = sy | 0;
        const fx = sx - x0;
        const fy = sy - y0;
        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;

        const i00 = (y0 * cropW + x0) * 4;
        const i10 = i00 + 4;
        const i01 = i00 + cropW * 4;
        const i11 = i01 + 4;
        const outIdx = rowOffset + px * 4;

        dst[outIdx] = src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11;
        dst[outIdx + 1] = src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11;
        dst[outIdx + 2] = src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11;
        dst[outIdx + 3] = 255;
      }
    }
    ctx.putImageData(outImg, 0, 0);
  }

  async function hydrateTopic(key: UniversalPosterTopicKey): Promise<void> {
    if (disposed || started.has(key)) return;
    const cfg = closestByTopic.get(key);
    if (!cfg) return;
    started.add(key);
    const record = ensureEntry(cfg.topic);

    const { yaw, pitch } = parsePosition(cfg.position);
    const ox = Math.cos(pitch) * Math.sin(yaw) * cfg.distance;
    const oy = Math.sin(pitch) * cfg.distance;
    const oz = -Math.cos(pitch) * Math.cos(yaw) * cfg.distance;
    const theta = (cfg.wallRotYDeg * Math.PI) / 180;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const plane: ScreenWorldPlane = {
      cx: ox + sinT * UNIVERSAL_SCREEN_FRONT_Z,
      cy: oy,
      cz: oz + cosT * UNIVERSAL_SCREEN_FRONT_Z,
      ux: cosT * UNIVERSAL_SCREEN_WIDTH,
      uz: -sinT * UNIVERSAL_SCREEN_WIDTH,
      vy: UNIVERSAL_SCREEN_HEIGHT,
    };
    const baseUrl = panoramaPath(cfg.closestSceneId);

    try {
      const patch = await loadPatchFromTiles(baseUrl, plane).catch(() => loadPatchFromPreview(baseUrl, plane));
      if (disposed) return;
      // Use setTimeout instead of window.requestAnimationFrame so WebXR immersive-vr
      // sessions (which throttle/pause window rAF) never stall poster rectification.
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      if (disposed) return;
      rectifyOntoCanvas(record.canvas, plane, patch);
    } catch {
      if (disposed) return;
      const fallback = createTopicPosterTexture(cfg.topic, 'idle');
      const ctx = record.canvas.getContext('2d')!;
      ctx.drawImage(fallback.image as HTMLCanvasElement, 0, 0, OUT_WIDTH, OUT_HEIGHT);
      fallback.dispose();
    }

    completed.add(key);
    if (completed.size >= closestByTopic.size) {
      imageCache.clear();
    }
    record.texture.needsUpdate = true;
    onTextureUpdated?.();
  }

  function scheduleRemainingInIdle() {
    cancelIdleWarmup?.();
    const pending = (Object.keys(POSTER_TOPICS) as UniversalPosterTopicKey[]).filter((k) => !started.has(k));
    if (!pending.length || disposed) return;
    const [nextKey] = pending;
    cancelIdleWarmup = runWhenIdle(() => {
      if (disposed) return;
      void hydrateTopic(nextKey).finally(scheduleRemainingInIdle);
    }, 1500);
  }

  return {
    getTopicTexture(topic: UniversalPosterTopic): CanvasTexture {
      return ensureEntry(topic).texture;
    },
    prioritizeTopics(keys: readonly UniversalPosterTopicKey[]) {
      if (disposed) return;
      const jobs = keys.filter((k) => !started.has(k)).map((k) => hydrateTopic(k));
      if (jobs.length) {
        void Promise.all(jobs).finally(scheduleRemainingInIdle);
      } else {
        scheduleRemainingInIdle();
      }
    },
    dispose() {
      disposed = true;
      cancelIdleWarmup?.();
      imageCache.clear();
      for (const { texture } of textures.values()) {
        texture.dispose();
      }
      textures.clear();
    },
  };
}
