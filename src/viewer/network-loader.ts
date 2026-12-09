import { scenes, tileLevels, type Scene, type SceneId, type TileLevel } from '../tour/manifest';

const PANORAMA_CACHE_VERSION = '20261209-1805';

export function withPanoramaVersion(url: string): string {
  return url.includes('?') ? `${url}&v=${PANORAMA_CACHE_VERSION}` : `${url}?v=${PANORAMA_CACHE_VERSION}`;
}

export type NetworkTier = 'constrained' | 'moderate' | 'fast';

interface NetworkInformation {
  saveData?: boolean;
  effectiveType?: string;
  downlink?: number;
}

function getConnection(): NetworkInformation | undefined {
  return (navigator as Navigator & { connection?: NetworkInformation }).connection;
}

export function getNetworkTier(): NetworkTier {
  const conn = getConnection();
  if (!conn) return 'fast';
  if (conn.saveData || conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g') {
    return 'constrained';
  }
  if (conn.effectiveType === '3g' || (typeof conn.downlink === 'number' && conn.downlink > 0 && conn.downlink < 1.5)) {
    return 'constrained';
  }
  if (typeof conn.downlink === 'number' && conn.downlink > 0 && conn.downlink < 4) {
    return 'moderate';
  }
  return 'fast';
}

export function getAdaptiveTileLevels(levels: TileLevel[] = tileLevels): TileLevel[] {
  return [...levels];
}

export function shouldAutoPreload(): boolean {
  return getNetworkTier() !== 'constrained';
}

const imageCache = new Map<string, Promise<void>>();

export function preloadImage(
  url: string,
  priority: 'high' | 'low' | 'auto' = 'low',
): Promise<void> {
  const existing = imageCache.get(url);
  if (existing) return existing;

  const promise = new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    if ('fetchPriority' in img) {
      (img as HTMLImageElement & { fetchPriority: string }).fetchPriority = priority;
    }
    const done = () => {
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {}).finally(resolve);
      } else {
        resolve();
      }
    };
    img.onload = done;
    img.onerror = () => {
      imageCache.delete(url);
      resolve();
    };
    img.src = url;
  });

  imageCache.set(url, promise);
  return promise;
}

export function runWhenIdle(task: () => void, timeout = 1200): () => void {
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (typeof win.requestIdleCallback === 'function') {
    const id = win.requestIdleCallback(task, { timeout });
    return () => win.cancelIdleCallback?.(id);
  }
  const id = window.setTimeout(task, 180);
  return () => window.clearTimeout(id);
}

function getCentralArrivalTiles(basePath: string, arrivalYaw = 0, levels: TileLevel[] = tileLevels): string[] {
  const level0 = levels[0];
  const normYaw = ((arrivalYaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const centerCol = Math.floor((normYaw / (Math.PI * 2)) * level0.cols) % level0.cols;
  const prevCol = (centerCol - 1 + level0.cols) % level0.cols;
  const nextCol = (centerCol + 1) % level0.cols;
  const cols = [centerCol, prevCol, nextCol];
  const urls: string[] = [];
  for (const col of cols) {
    for (let row = 0; row < level0.rows; row++) {
      urls.push(withPanoramaVersion(`${basePath}/${level0.width}/${col}-${row}.jpg`));
    }
  }
  return urls;
}

export function warmSceneOnIntent(
  _sceneId: SceneId,
  basePath: string,
  arrivalYaw = 0,
  levels: TileLevel[] = tileLevels,
): void {
  void preloadImage(withPanoramaVersion(`${basePath}/preview.jpg`), 'high').then(() => {
    if (getNetworkTier() === 'constrained') return;
    for (const tileUrl of getCentralArrivalTiles(basePath, arrivalYaw, levels).slice(0, 2)) {
      void preloadImage(tileUrl, 'low');
    }
  });
}

let cancelActiveQueue: (() => void) | undefined;

export function scheduleAdjacentPreload(
  currentId: SceneId,
  getPath: (id: SceneId) => string,
  activeScenes: readonly Scene[] = scenes,
  levels: TileLevel[] = tileLevels,
): void {
  cancelActiveQueue?.();
  if (!shouldAutoPreload()) return;

  const currentScene = activeScenes.find((s) => s.id === currentId);
  if (!currentScene) return;

  const linkedIds = currentScene.links.map((l) => ({
    id: l.nodeId,
    arrivalYaw: l.arrivalYaw,
  }));
  const remainingIds = activeScenes
    .filter((s) => s.id !== currentId && !linkedIds.some((l) => l.id === s.id))
    .map((s) => ({ id: s.id, arrivalYaw: 0 }));

  const queue: string[] = [];
  for (const { id, arrivalYaw } of [...linkedIds, ...remainingIds]) {
    const base = getPath(id);
    queue.push(withPanoramaVersion(`${base}/preview.jpg`), withPanoramaVersion(`${base}/thumb.jpg`));
    if (getNetworkTier() === 'fast') {
      queue.push(...getCentralArrivalTiles(base, arrivalYaw, levels).slice(0, 4));
    }
  }

  let cancelled = false;
  let cancelIdle: (() => void) | undefined;

  const step = () => {
    if (cancelled || !queue.length) return;
    const nextUrl = queue.shift()!;
    cancelIdle = runWhenIdle(() => {
      if (cancelled) return;
      void preloadImage(nextUrl, 'low').then(() => {
        if (!cancelled) step();
      });
    }, 2000);
  };

  cancelActiveQueue = () => {
    cancelled = true;
    cancelIdle?.();
  };

  step();
}

export function bindLazyImage(img: HTMLImageElement, src: string): void {
  if (img.dataset.loaded === 'true' && img.getAttribute('src') === src) return;
  img.dataset.loaded = 'false';
  const markLoaded = () => {
    img.dataset.loaded = 'true';
  };
  img.addEventListener('load', markLoaded, { once: true });
  img.addEventListener('error', markLoaded, { once: true });
  img.src = src;
  if (img.complete && img.naturalWidth > 0) {
    img.dataset.loaded = 'true';
  }
}
