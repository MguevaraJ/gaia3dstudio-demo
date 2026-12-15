import {
  BackSide,
  CanvasTexture,
  ClampToEdgeWrapping,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
  VideoTexture,
  type WebGLRenderer,
} from 'three';
import type { SceneId, TileLevel } from '../tour/manifest';
import { withPanoramaVersion } from '../viewer/network-loader';

export const VR_PANORAMA_SPHERE_RADIUS_M = 48;
const SPHERE_RADIUS_M = VR_PANORAMA_SPHERE_RADIUS_M;
const TILE_SHELL_RADIUS_M = 47.92;
const VIDEO_SPHERE_RADIUS_M = 47.82;
const OUTGOING_SPHERE_RADIUS_M = 47.2;
const OUTGOING_TILE_SHELL_RADIUS_M = 47.14;
const BASE_SPHERE_ROT_Y = -Math.PI / 2;
const MAX_CACHED_BASE_TEXTURES = 5;
const MAX_CACHED_TILE_IMAGES = 64;
const TILE_LOAD_CONCURRENCY = 8;
const FRONT_BATCH_TILE_COUNT = 14;

const tileImageCache = new Map<string, HTMLImageElement>();

function rememberTileImage(url: string, img: HTMLImageElement) {
  if (tileImageCache.has(url)) {
    tileImageCache.delete(url);
  }
  tileImageCache.set(url, img);
  while (tileImageCache.size > MAX_CACHED_TILE_IMAGES) {
    const oldest = tileImageCache.keys().next().value;
    if (oldest !== undefined) tileImageCache.delete(oldest);
  }
}

interface CachedBaseEntry {
  sceneId: SceneId;
  texture: Texture;
  baseTilesReady: boolean;
}

interface MountedTilePatch {
  mesh: Mesh;
  mat: MeshBasicMaterial;
  tex: Texture;
}

interface ActiveTileShell {
  sceneId: SceneId;
  levelWidth: number;
  group: Group;
  patches: MountedTilePatch[];
}

function loadHtmlImage(url: string, highPriority = false): Promise<HTMLImageElement> {
  const cached = tileImageCache.get(url);
  if (cached) {
    rememberTileImage(url, cached);
    return Promise.resolve(cached);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    if (highPriority && 'fetchPriority' in img) {
      (img as HTMLImageElement & { fetchPriority: string }).fetchPriority = 'high';
    }
    img.onload = () => {
      rememberTileImage(url, img);
      resolve(img);
    };
    img.onerror = () => reject(new Error(`Error cargando imagen VR: ${url}`));
    img.src = url;
  });
}

function angularDistanceRad(a: number, b: number): number {
  let diff = ((a - b + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff);
}

export function createVrPanoramaSphere(
  renderer: WebGLRenderer,
  panoramaPathFn: (id: SceneId) => string,
) {
  const sphereGeo = new SphereGeometry(SPHERE_RADIUS_M, 64, 40);
  sphereGeo.scale(-1, 1, 1);

  const sphereMat = new MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
  });

  const sphereMesh = new Mesh(sphereGeo, sphereMat);
  // Aligns equirectangular center (u = 0.5) with yaw = 0 (-Z) and u = 0.75 with yaw = +90deg (+X)
  sphereMesh.rotation.y = BASE_SPHERE_ROT_Y;
  sphereMesh.name = 'VrPanoramaSphere';
  sphereMesh.renderOrder = -12;

  const videoSphereGeo = new SphereGeometry(VIDEO_SPHERE_RADIUS_M, 64, 40);
  videoSphereGeo.scale(-1, 1, 1);
  const videoMat = new MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const videoSphereMesh = new Mesh(videoSphereGeo, videoMat);
  videoSphereMesh.name = 'VrPanoramaVideoSphere';
  videoSphereMesh.renderOrder = -10.2;
  videoSphereMesh.visible = false;
  sphereMesh.add(videoSphereMesh);

  // Secondary inner sphere for seamless 3D crossfade + directional walk dissolve between scenes
  const outgoingGeo = new SphereGeometry(OUTGOING_SPHERE_RADIUS_M, 64, 40);
  outgoingGeo.scale(-1, 1, 1);
  const outgoingMat = new MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const outgoingSphereMesh = new Mesh(outgoingGeo, outgoingMat);
  outgoingSphereMesh.rotation.y = BASE_SPHERE_ROT_Y;
  outgoingSphereMesh.name = 'VrOutgoingPanoramaSphere';
  outgoingSphereMesh.renderOrder = -9;
  outgoingSphereMesh.visible = false;

  const fadeGeo = new SphereGeometry(0.32, 16, 12);
  const fadeMat = new MeshBasicMaterial({
    color: 0x040914,
    side: BackSide,
    transparent: true,
    opacity: 0,
    depthTest: false,
    depthWrite: false,
  });
  const comfortFadeMesh = new Mesh(fadeGeo, fadeMat);
  comfortFadeMesh.renderOrder = 999;
  comfortFadeMesh.visible = false;

  const maxAnisotropy = Math.min(16, Math.max(4, renderer.capabilities.getMaxAnisotropy()));
  const maxTexSize = renderer.capabilities.maxTextureSize || 4096;
  const baseCache: CachedBaseEntry[] = [];
  const patchGeoCache = new Map<string, SphereGeometry>();

  let activeTileShell: ActiveTileShell | null = null;
  let outgoingTileShell: ActiveTileShell | null = null;
  let activeLoadToken = 0;
  let currentLoadingSceneId: SceneId | null = null;
  let activeFrontReadyPromise: Promise<void> = Promise.resolve();
  let activeVideoEl: HTMLVideoElement | null = null;
  let activeVideoTex: VideoTexture | null = null;
  let activeVideoSceneId: SceneId | null = null;
  let videoFadeTarget = 0;
  let videoFadeOpacity = 0;
  let fadeTarget = 0;
  let fadeOpacity = 0;

  let crossfadeActive = false;
  let crossfadeElapsedSec = 0;
  let crossfadeDurationSec = 0.58;
  let crossfadeWalkX = 0;
  let crossfadeWalkZ = 0;

  function configureTexture(tex: Texture, useMipmaps = true) {
    tex.colorSpace = SRGBColorSpace;
    tex.wrapS = ClampToEdgeWrapping;
    tex.wrapT = ClampToEdgeWrapping;
    tex.magFilter = LinearFilter;
    tex.minFilter = useMipmaps ? LinearMipmapLinearFilter : LinearFilter;
    tex.generateMipmaps = useMipmaps;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
  }

  function applyBaseTexture(tex: Texture) {
    configureTexture(tex, true);
    sphereMat.map = tex;
    sphereMat.needsUpdate = true;
  }

  function getTilePatchGeometry(
    radius: number,
    cols: number,
    rows: number,
    col: number,
    row: number,
  ): SphereGeometry {
    const key = `${radius.toFixed(2)}:${cols}x${rows}:${col},${row}`;
    let geo = patchGeoCache.get(key);
    if (!geo) {
      const segW = Math.max(4, Math.ceil(64 / cols));
      const segH = Math.max(4, Math.ceil(40 / rows));
      const phiStart = (col / cols) * Math.PI * 2;
      const phiLength = (Math.PI * 2) / cols;
      const thetaStart = (row / rows) * Math.PI;
      const thetaLength = Math.PI / rows;
      geo = new SphereGeometry(radius, segW, segH, phiStart, phiLength, thetaStart, thetaLength);
      geo.scale(-1, 1, 1);
      patchGeoCache.set(key, geo);
    }
    return geo;
  }

  function disposeTileShell(shell: ActiveTileShell | null) {
    if (!shell) return;
    shell.group.removeFromParent();
    for (const patch of shell.patches) {
      patch.mat.dispose();
      patch.tex.dispose();
    }
    shell.patches.length = 0;
  }

  function touchBaseCache(sceneId: SceneId): CachedBaseEntry | undefined {
    const idx = baseCache.findIndex((item) => item.sceneId === sceneId);
    if (idx === -1) return undefined;
    const [entry] = baseCache.splice(idx, 1);
    baseCache.push(entry);
    return entry;
  }

  function storeBaseCache(entry: CachedBaseEntry) {
    const existingIdx = baseCache.findIndex((item) => item.sceneId === entry.sceneId);
    if (existingIdx !== -1) {
      const [old] = baseCache.splice(existingIdx, 1);
      if (old.texture !== entry.texture && old.texture !== outgoingMat.map) {
        old.texture.dispose();
      }
    }
    baseCache.push(entry);
    while (baseCache.length > MAX_CACHED_BASE_TEXTURES) {
      const evicted = baseCache.shift();
      if (
        evicted &&
        evicted.texture !== sphereMat.map &&
        evicted.texture !== outgoingMat.map
      ) {
        evicted.texture.dispose();
      }
    }
  }

  function selectNativeTileLevels(tileLevels: readonly TileLevel[]): {
    baseLevel: TileLevel | null;
    sharpLevels: TileLevel[];
  } {
    if (!tileLevels.length) return { baseLevel: null, sharpLevels: [] };
    const sorted = [...tileLevels].sort((a, b) => a.width - b.width);
    const baseLevel = sorted[0];
    // Load every higher level natively via per-tile GPU textures (6144 in Universal, 6144 -> 12288 in Gaia)
    const higher = sorted.slice(1);
    const deviceMem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
    const filteredHigher =
      deviceMem < 4 && higher.length > 1 ? [higher[0]] : higher;
    return {
      baseLevel,
      sharpLevels: filteredHigher.length > 0 ? filteredHigher : [baseLevel],
    };
  }

  function buildGazeOrderedTiles(level: TileLevel, gazeYawRad: number): Array<{ col: number; row: number }> {
    const coords: Array<{ col: number; row: number; score: number }> = [];
    const midRow = (level.rows - 1) * 0.5;
    for (let row = 0; row < level.rows; row++) {
      const rowDist = Math.abs(row - midRow) / Math.max(1, level.rows);
      for (let col = 0; col < level.cols; col++) {
        // u = 0.5 corresponds to yaw = 0; u increases clockwise with yaw
        const uCenter = (col + 0.5) / level.cols;
        const tileYaw = (uCenter - 0.5) * Math.PI * 2;
        const yawDist = angularDistanceRad(tileYaw, gazeYawRad);
        coords.push({ col, row, score: yawDist + rowDist * 0.35 });
      }
    }
    coords.sort((a, b) => a.score - b.score);
    return coords;
  }

  async function preloadScenePreview(
    sceneId: SceneId,
    tileLevels?: readonly TileLevel[],
    gazeYawRad = 0,
  ): Promise<void> {
    const base = panoramaPathFn(sceneId);
    const { baseLevel, sharpLevels } = selectNativeTileLevels(tileLevels ?? []);
    if (!touchBaseCache(sceneId)) {
      try {
        const previewImg = await loadHtmlImage(withPanoramaVersion(`${base}/preview.jpg`), true);
        if (!touchBaseCache(sceneId)) {
          const previewTex = new Texture(previewImg);
          configureTexture(previewTex, true);
          const coversBase = Boolean(baseLevel && previewImg.naturalWidth >= baseLevel.width);
          storeBaseCache({ sceneId, texture: previewTex, baseTilesReady: coversBase });
        }
      } catch {
        // Fallback handled in loadScene
      }
    }

    // Warm the front-facing high-resolution tiles into decoded image cache
    const targetLevel = sharpLevels[0] ?? baseLevel;
    if (targetLevel) {
      const frontTiles = buildGazeOrderedTiles(targetLevel, gazeYawRad).slice(0, 10);
      await Promise.all(
        frontTiles.map(({ col, row }) =>
          loadHtmlImage(
            withPanoramaVersion(`${base}/${targetLevel.width}/${col}-${row}.jpg`),
            true,
          ).catch(() => undefined),
        ),
      );
    }
  }

  async function stitchBaseLevel(
    sceneId: SceneId,
    level: TileLevel,
    token: number,
    gazeYawRad: number,
    seedImage?: CanvasImageSource | null,
  ): Promise<void> {
    const outW = Math.min(level.width, maxTexSize, 4096);
    const outH = Math.round(outW / 2);
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const base = panoramaPathFn(sceneId);
    const cellW = outW / level.cols;
    const cellH = outH / level.rows;

    if (seedImage) {
      try {
        ctx.drawImage(seedImage, 0, 0, outW, outH);
      } catch {
        // Ignore non-drawable seed
      }
    }

    const ordered = buildGazeOrderedTiles(level, gazeYawRad);
    await Promise.all(
      ordered.map(({ col, row }, idx) => {
        const url = withPanoramaVersion(`${base}/${level.width}/${col}-${row}.jpg`);
        return loadHtmlImage(url, idx < 4)
          .then((tileImg) => {
            if (token !== activeLoadToken) return;
            ctx.drawImage(
              tileImg,
              Math.floor(col * cellW),
              Math.floor(row * cellH),
              Math.ceil(cellW),
              Math.ceil(cellH),
            );
          })
          .catch(() => {});
      }),
    );

    if (token !== activeLoadToken) return;
    const stitchedTex = new CanvasTexture(canvas);
    storeBaseCache({ sceneId, texture: stitchedTex, baseTilesReady: true });
    applyBaseTexture(stitchedTex);
  }

  async function streamSharpTileShell(
    sceneId: SceneId,
    level: TileLevel,
    renderOrder: number,
    radius: number,
    token: number,
    gazeYawRad: number,
    replacePreviousOnFirstBatch: ActiveTileShell | null,
    onFrontBatchReady?: () => void,
  ): Promise<ActiveTileShell | null> {
    const shellGroup = new Group();
    shellGroup.name = `VrTileShell_${sceneId}_${level.width}`;
    sphereMesh.add(shellGroup);

    const shell: ActiveTileShell = {
      sceneId,
      levelWidth: level.width,
      group: shellGroup,
      patches: [],
    };
    activeTileShell = shell;

    const base = panoramaPathFn(sceneId);
    const ordered = buildGazeOrderedTiles(level, gazeYawRad);
    const frontGoal = Math.min(FRONT_BATCH_TILE_COUNT, ordered.length);
    let cursor = 0;
    let settledCount = 0;
    let frontResolved = false;
    let disposedPrevious = false;

    const markFrontProgress = () => {
      if (!frontResolved && settledCount >= frontGoal) {
        frontResolved = true;
        onFrontBatchReady?.();
      }
    };
    if (frontGoal === 0) {
      frontResolved = true;
      onFrontBatchReady?.();
    }

    const worker = async () => {
      while (cursor < ordered.length && token === activeLoadToken) {
        const idx = cursor++;
        const { col, row } = ordered[idx];
        const url = withPanoramaVersion(`${base}/${level.width}/${col}-${row}.jpg`);
        try {
          const tileImg = await loadHtmlImage(url, idx < FRONT_BATCH_TILE_COUNT);
          if (token !== activeLoadToken || activeTileShell !== shell) {
            return;
          }
          const tex = new Texture(tileImg);
          configureTexture(tex, true);
          const mat = new MeshBasicMaterial({
            map: tex,
            color: 0xffffff,
            toneMapped: false,
            depthWrite: false,
          });
          const geo = getTilePatchGeometry(radius, level.cols, level.rows, col, row);
          const mesh = new Mesh(geo, mat);
          mesh.renderOrder = renderOrder;
          shellGroup.add(mesh);
          shell.patches.push({ mesh, mat, tex });
        } catch {
          // Keep base sphere fallback underneath any missing tile
        } finally {
          settledCount++;
          markFrontProgress();
        }
      }
    };

    const workers: Promise<void>[] = [];
    const workerCount = Math.min(TILE_LOAD_CONCURRENCY, ordered.length);
    for (let i = 0; i < workerCount; i++) {
      workers.push(worker());
    }
    await Promise.all(workers);
    if (!frontResolved) {
      frontResolved = true;
      onFrontBatchReady?.();
    }

    if (replacePreviousOnFirstBatch && !disposedPrevious) {
      disposedPrevious = true;
      if (replacePreviousOnFirstBatch !== outgoingTileShell) {
        disposeTileShell(replacePreviousOnFirstBatch);
      }
    }

    if (token !== activeLoadToken) {
      if (shell !== activeTileShell && shell !== outgoingTileShell) {
        disposeTileShell(shell);
      }
      return null;
    }
    return shell;
  }

  function stopActiveVideo() {
    videoFadeTarget = 0;
    videoFadeOpacity = 0;
    videoSphereMesh.visible = false;
    videoMat.opacity = 0;
    videoMat.map = null;
    videoMat.needsUpdate = true;
    if (activeVideoEl) {
      activeVideoEl.pause();
      activeVideoEl.removeAttribute('src');
      activeVideoEl.load();
      activeVideoEl = null;
    }
    if (activeVideoTex) {
      activeVideoTex.dispose();
      activeVideoTex = null;
    }
    activeVideoSceneId = null;
  }

  function startSceneVideo(sceneId: SceneId, token: number) {
    stopActiveVideo();
    const video = document.createElement('video');
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    video.preload = 'auto';
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    video.src = withPanoramaVersion(`${panoramaPathFn(sceneId)}/video.mp4`);

    const tex = new VideoTexture(video);
    tex.colorSpace = SRGBColorSpace;
    tex.minFilter = LinearFilter;
    tex.magFilter = LinearFilter;
    tex.generateMipmaps = false;

    activeVideoEl = video;
    activeVideoTex = tex;
    activeVideoSceneId = sceneId;

    const onReady = () => {
      cleanup();
      if (token !== activeLoadToken || activeVideoEl !== video) return;
      void video
        .play()
        .then(() => {
          if (token !== activeLoadToken || activeVideoEl !== video) return;
          videoMat.map = tex;
          videoMat.opacity = 0;
          videoMat.needsUpdate = true;
          videoFadeOpacity = 0;
          videoFadeTarget = 1;
          videoSphereMesh.visible = true;
        })
        .catch(() => {
          // Keep static tiled panorama as fallback
        });
    };
    const onError = () => {
      cleanup();
      if (token === activeLoadToken && activeVideoEl === video) {
        stopActiveVideo();
      }
    };
    const cleanup = () => {
      video.removeEventListener('canplay', onReady);
      video.removeEventListener('loadeddata', onReady);
      video.removeEventListener('error', onError);
    };

    video.addEventListener('canplay', onReady);
    video.addEventListener('loadeddata', onReady);
    video.addEventListener('error', onError);
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      onReady();
    }
  }

  function loadScene(
    sceneId: SceneId,
    tileLevels: readonly TileLevel[],
    _withComfortBlink = false,
    gazeYawRad = 0,
    hasVideo = false,
  ): Promise<void> {
    const { baseLevel, sharpLevels } = selectNativeTileLevels(tileLevels);
    const targetShellWidth = sharpLevels[sharpLevels.length - 1]?.width ?? 0;

    if (
      activeTileShell &&
      activeTileShell.sceneId === sceneId &&
      targetShellWidth > 0 &&
      activeTileShell.levelWidth >= targetShellWidth &&
      currentLoadingSceneId === sceneId
    ) {
      if (hasVideo && activeVideoSceneId !== sceneId) {
        startSceneVideo(sceneId, activeLoadToken);
      } else if (!hasVideo && activeVideoEl) {
        stopActiveVideo();
      }
      return activeFrontReadyPromise;
    }

    const token = ++activeLoadToken;
    currentLoadingSceneId = sceneId;
    if (hasVideo) {
      startSceneVideo(sceneId, token);
    } else {
      stopActiveVideo();
    }

    if (activeTileShell && activeTileShell !== outgoingTileShell) {
      disposeTileShell(activeTileShell);
    }
    activeTileShell = null;

    let resolveFrontReady!: () => void;
    const frontReady = new Promise<void>((resolve) => {
      resolveFrontReady = resolve;
    });
    activeFrontReadyPromise = frontReady;

    void (async () => {
      try {
        let seedImg: CanvasImageSource | null = null;
        let cached = touchBaseCache(sceneId);
        if (cached) {
          applyBaseTexture(cached.texture);
          seedImg = (cached.texture.image as CanvasImageSource | undefined) ?? null;
        } else {
          const base = panoramaPathFn(sceneId);
          try {
            const previewImg = await loadHtmlImage(withPanoramaVersion(`${base}/preview.jpg`), true);
            if (token !== activeLoadToken) {
              resolveFrontReady();
              return;
            }
            seedImg = previewImg;
            const previewTex = new Texture(previewImg);
            const coversBase = Boolean(baseLevel && previewImg.naturalWidth >= baseLevel.width);
            cached = { sceneId, texture: previewTex, baseTilesReady: coversBase };
            storeBaseCache(cached);
            applyBaseTexture(previewTex);
          } catch {
            // Proceed straight to native tiles
          }
        }

        if (token !== activeLoadToken || tileLevels.length === 0) {
          resolveFrontReady();
          return;
        }

        const basePromise =
          baseLevel && (!cached || !cached.baseTilesReady)
            ? stitchBaseLevel(sceneId, baseLevel, token, gazeYawRad, seedImg)
            : Promise.resolve();

        if (sharpLevels.length === 0) {
          await basePromise;
          resolveFrontReady();
          return;
        }

        let prevShell: ActiveTileShell | null = null;
        for (let i = 0; i < sharpLevels.length; i++) {
          if (token !== activeLoadToken) break;
          const lvl = sharpLevels[i];
          const nextShell = await streamSharpTileShell(
            sceneId,
            lvl,
            -11 + i * 0.2,
            TILE_SHELL_RADIUS_M - i * 0.03,
            token,
            gazeYawRad,
            prevShell,
            i === 0 ? resolveFrontReady : undefined,
          );
          if (!nextShell) break;
          prevShell = nextShell;
        }

        resolveFrontReady();
        await basePromise;
      } finally {
        resolveFrontReady();
      }
    })();

    return frontReady;
  }

  function setWalkOffset(offsetX: number, offsetZ: number) {
    sphereMesh.position.set(-offsetX, 0, -offsetZ);
  }

  function beginCrossfade(
    gazeYawDeltaRad: number,
    walkOffsetX: number,
    walkOffsetZ: number,
    durationSec = 0.58,
  ) {
    if (!sphereMat.map && !activeTileShell) return;

    if (outgoingTileShell) {
      disposeTileShell(outgoingTileShell);
      outgoingTileShell = null;
    }

    outgoingMat.map = sphereMat.map;
    outgoingMat.opacity = sphereMat.map ? 1 : 0;
    outgoingMat.needsUpdate = true;

    // Preserve the outgoing 6K/12K native tile shell during the crossfade so sharpness never drops!
    if (activeTileShell) {
      outgoingTileShell = activeTileShell;
      activeTileShell = null;
      outgoingSphereMesh.add(outgoingTileShell.group);
      const radiusScale = OUTGOING_TILE_SHELL_RADIUS_M / TILE_SHELL_RADIUS_M;
      outgoingTileShell.group.scale.setScalar(radiusScale);
      for (const patch of outgoingTileShell.patches) {
        patch.mat.transparent = true;
        patch.mat.opacity = 1;
        patch.mat.needsUpdate = true;
        patch.mesh.renderOrder = -8.5;
      }
    }

    outgoingSphereMesh.rotation.y = BASE_SPHERE_ROT_Y - gazeYawDeltaRad;
    outgoingSphereMesh.position.set(-walkOffsetX, 0, -walkOffsetZ);
    outgoingSphereMesh.scale.setScalar(1);
    outgoingSphereMesh.visible = true;

    sphereMesh.position.set(0, 0, 0);
    crossfadeWalkX = walkOffsetX;
    crossfadeWalkZ = walkOffsetZ;
    crossfadeElapsedSec = 0;
    crossfadeDurationSec = Math.max(0.18, durationSec);
    crossfadeActive = true;
  }

  function pulseBlink(peak = 0.55, holdMs = 70) {
    fadeTarget = Math.max(fadeTarget, peak);
    window.setTimeout(() => {
      if (fadeTarget <= peak) fadeTarget = 0;
    }, holdMs);
  }

  function triggerEntryFade(initialOpacity = 0.9) {
    fadeOpacity = initialOpacity;
    fadeTarget = 0;
    comfortFadeMesh.visible = true;
    fadeMat.opacity = fadeOpacity;
  }

  function setFadeTarget(target: number) {
    fadeTarget = Math.max(0, Math.min(1, target));
  }

  function updateFade(dtSec: number) {
    if (crossfadeActive) {
      crossfadeElapsedSec += dtSec;
      const t = Math.min(1, crossfadeElapsedSec / crossfadeDurationSec);
      const eased = 1 - Math.pow(1 - t, 3);
      const alpha = 1 - eased;
      outgoingMat.opacity = alpha;
      if (outgoingTileShell) {
        for (const patch of outgoingTileShell.patches) {
          patch.mat.opacity = alpha;
        }
      }
      const s = 1 - 0.065 * eased;
      outgoingSphereMesh.scale.setScalar(s);
      outgoingSphereMesh.position.set(
        -crossfadeWalkX * (1 + 0.35 * eased),
        0,
        -crossfadeWalkZ * (1 + 0.35 * eased),
      );
      if (t >= 1) {
        crossfadeActive = false;
        outgoingSphereMesh.visible = false;
        outgoingMat.opacity = 0;
        outgoingSphereMesh.scale.setScalar(1);
        outgoingSphereMesh.position.set(0, 0, 0);
        if (outgoingTileShell) {
          disposeTileShell(outgoingTileShell);
          outgoingTileShell = null;
        }
      }
    }

    const speed = fadeTarget > fadeOpacity ? 11 : 7.5;
    fadeOpacity += (fadeTarget - fadeOpacity) * Math.min(1, dtSec * speed);
    if (fadeOpacity < 0.008 && fadeTarget === 0) {
      fadeOpacity = 0;
      comfortFadeMesh.visible = false;
    } else {
      comfortFadeMesh.visible = true;
      fadeMat.opacity = fadeOpacity;
    }

    if (videoSphereMesh.visible && videoFadeOpacity < videoFadeTarget) {
      videoFadeOpacity = Math.min(videoFadeTarget, videoFadeOpacity + dtSec * 2.8);
      videoMat.opacity = videoFadeOpacity;
    }
  }

  function dispose() {
    activeLoadToken++;
    currentLoadingSceneId = null;
    stopActiveVideo();
    tileImageCache.clear();
    disposeTileShell(activeTileShell);
    activeTileShell = null;
    disposeTileShell(outgoingTileShell);
    outgoingTileShell = null;
    for (const geo of patchGeoCache.values()) {
      geo.dispose();
    }
    patchGeoCache.clear();
    for (const entry of baseCache) {
      entry.texture.dispose();
    }
    baseCache.length = 0;
    videoSphereGeo.dispose();
    videoMat.dispose();
    sphereGeo.dispose();
    sphereMat.dispose();
    outgoingGeo.dispose();
    outgoingMat.dispose();
    fadeGeo.dispose();
    fadeMat.dispose();
  }

  return {
    sphereMesh,
    outgoingSphereMesh,
    comfortFadeMesh,
    preloadScenePreview,
    loadScene,
    setWalkOffset,
    beginCrossfade,
    pulseBlink,
    triggerEntryFade,
    setFadeTarget,
    updateFade,
    dispose,
  };
}
