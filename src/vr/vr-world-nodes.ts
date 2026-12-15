import {
  Box3,
  BufferGeometry,
  CanvasTexture,
  CubicBezierCurve3,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  VideoTexture,
  type Camera,
} from 'three';
import { createKioskModel, type KioskModelHandle } from '../checkout/kiosk-model';
import { createPresentationModel, type PresentationModelHandle } from '../presentation/presentation-model';
import { createPresenterModel } from '../presenter/presenter-shader';
import { createUniversalPosterTextureSampler } from '../screens/universal-poster-sampler';
import {
  createUniversalScreenInstance,
  loadUniversalScreenPrototype,
  UNIVERSAL_SCREEN_FRONT_Z,
  UNIVERSAL_SCREEN_HEIGHT,
  type UniversalScreenInstanceModel,
} from '../screens/universal-screen-model';
import { formatUsd } from '../tour/cart-store';
import {
  PRESENTATION_PEDESTAL,
  SELF_CHECKOUT_KIOSK,
  type ExperienceConfig,
  type Scene,
  type SceneId,
  type ScenePoint,
  type SceneProduct,
} from '../tour/manifest';
import {
  getUniversalScreenTopEdge3D,
  UNIVERSAL_SCREENS_BY_SCENE,
  type UniversalPosterTopic,
  type UniversalScreenConfig,
} from '../tour/universal-posters';
import { VR_PANORAMA_SPHERE_RADIUS_M } from './vr-panorama-sphere';
import type { OverlaySettingsState } from '../ui/settings';
import { parseAngleRad, resolveHotspotPlacement } from '../viewer/hotspot-perspective';
import { createSphericalAnchor } from '../viewer/spatial-overlays';
import type { VrAssetCache } from './vr-assets';
import type { VrInteractiveTarget } from './vr-controllers';
import { GAIA_VR_SLIDES } from './vr-panel-types';
import {
  makeGuidedDashedRingTexture,
  makeHotspotChevronTexture,
  makeHotspotDiscBaseTexture,
  makeOrbPinTexture,
  makeRouteOriginTexture,
  makeRouteRibbonBaseTexture,
  makeRouteRibbonPulseTexture,
  makeScreenPosterBadgeTexture,
  makeSpatialPillTexture,
  makeWorldCategoryBadgeTexture,
  renderFocusedScreenHudTexture,
  renderKioskScreenTexture,
  renderPedestalSlideTexture,
} from './vr-world-textures';

export interface VrWorldNodesCallbacks {
  assetCache: VrAssetCache;
  onPosterTextureReady: () => void;
  onNavigateScene: (id: SceneId) => void;
  onGuideToScene: (id: SceneId) => void;
  onSelectPoint: (point: ScenePoint) => void;
  onSelectProduct: (product: SceneProduct) => void;
  onScreenFocusChange: (focused: UniversalScreenConfig | null) => void;
  onMediaPlayChange: (playing: boolean) => void;
  onOpenGaiaKiosk: () => void;
  onOpenGaiaPresentation: () => void;
}

interface AnimatedNode {
  mesh: Group;
  baseScale: number;
  hovered: boolean;
  hoverProgress: number;
  pointRef?: ScenePoint;
  billboard?: Group;
  hoverLabel?: Mesh;
  pulseRing?: Mesh;
  pulsePeriodSec?: number;
  isHotspotPortal?: boolean;
  isFloorPortal?: boolean;
  discGroup?: Group;
  hoverDiscMesh?: Mesh;
  chevronIdleMesh?: Mesh;
  chevronHoverMesh?: Mesh;
  guidedSpinRing?: Mesh;
  categoryBadgeGroup?: Group;
  categoryBadgeBaseY?: number;
  categoryBadgeIdleMesh?: Mesh;
  categoryBadgeHoverMesh?: Mesh;
  isPosterBadge?: boolean;
  posterBadgeGroup?: Group;
  posterBadgeBaseY?: number;
  posterHoverLiftM?: number;
  posterIdleMesh?: Mesh;
  posterHoverMesh?: Mesh;
}

interface ActiveRoutePulse {
  texture: CanvasTexture;
}

interface MountedScreenEntry {
  cfg: UniversalScreenConfig;
  isClosestScene: boolean;
  yaw: number;
  pitch: number;
  wallRotY: number;
  origin: Vector3;
  unitRay: Vector3;
  posterTex: CanvasTexture;
  model: UniversalScreenInstanceModel;
  focusProgress: number;
  focusTarget: 0 | 1;
}

const KIOSK_WALK_DIST = 2.25;
const PEDESTAL_WALK_DIST = 2.2;
const FOCUSED_SCREEN_DIST_M = 1.56;
const SCREEN_HUD_W = 0.76;
const SCREEN_HUD_H = SCREEN_HUD_W * (104 / 680);
const SCREEN_HUD_GAP_M = 0.095;

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export function createVrWorldNodes(callbacks: VrWorldNodesCallbacks) {
  const root = new Group();
  root.name = 'VrWorldNodes';

  const dynamicNodesGroup = new Group();
  const screensGroup = new Group();
  const gaiaTotemsGroup = new Group();

  const hemiLight = new HemisphereLight(0xe6f4ff, 0x16264c, 1.9);
  const keyLeft = new DirectionalLight(0xdaf1ff, 1.45);
  keyLeft.position.set(-2.6, 3.6, 2.2);
  const keyRight = new DirectionalLight(0xfff0dd, 1.45);
  keyRight.position.set(2.6, 3.5, 2.1);

  root.add(hemiLight, keyLeft, keyRight, dynamicNodesGroup, screensGroup, gaiaTotemsGroup);

  let targets: VrInteractiveTarget[] = [];
  let animatedNodes: AnimatedNode[] = [];
  let routePulses: ActiveRoutePulse[] = [];
  let sceneEntranceAlpha = 1;
  const disposableTextures: CanvasTexture[] = [];
  const disposableGeos: Array<{ dispose(): void }> = [];
  const disposableMats: Array<{ dispose(): void }> = [];

  const activeScreenEntries: MountedScreenEntry[] = [];
  const lockedPosterHolders: Array<{ holder: Group; origin: Vector3; distance: number }> = [];
  let currentSphereWalkX = 0;
  let currentSphereWalkZ = 0;
  let presenterBasePos = new Vector3();
  let focusedScreenId: string | null = null;
  let activePointRef: ScenePoint | null = null;
  let screenHudHoverPart: 'back' | 'play' | null = null;
  let sceneBuildGen = 0;

  // Floating 3D HUD bar below focused Universal 3D screen (matching .universal-screen-hud on PC)
  const screenHudTex = renderFocusedScreenHudTexture(null, '', false, false, null);
  const screenHudMesh = new Mesh(
    new PlaneGeometry(SCREEN_HUD_W, SCREEN_HUD_H),
    new MeshBasicMaterial({ map: screenHudTex, transparent: true, depthWrite: false, depthTest: false }),
  );
  screenHudMesh.renderOrder = 480;
  screenHudMesh.visible = false;
  root.add(screenHudMesh);

  const posterSampler = createUniversalPosterTextureSampler({
    parsePosition: (pos) => ({
      yaw: parseAngleRad(pos.yaw),
      pitch: parseAngleRad(pos.pitch),
    }),
    maxAnisotropy: 8,
    onTextureUpdated: () => {
      for (const entry of activeScreenEntries) {
        entry.posterTex.needsUpdate = true;
        if (playingScreenId !== entry.cfg.id) {
          entry.model.setScreenTexture(entry.posterTex);
        }
      }
      callbacks.onPosterTextureReady();
    },
  });

  let presenterVideo: HTMLVideoElement | null = null;
  let presenterTex: VideoTexture | null = null;
  let presenterModel: ReturnType<typeof createPresenterModel> | null = null;
  let presenterSceneId: SceneId | null = null;
  let presenterPlaying = false;

  let screenPrototype: Group | null = null;
  let screenProtoBottomY = -(UNIVERSAL_SCREEN_HEIGHT * 0.5 + 0.06);
  let screenProtoFrontZ = UNIVERSAL_SCREEN_FRONT_Z;
  let screenVideo: HTMLVideoElement | null = null;
  let screenVideoTex: VideoTexture | null = null;
  let playingScreenId: string | null = null;

  let kioskModel: KioskModelHandle | null = null;
  let kioskScreenTex: CanvasTexture | null = null;
  let kioskScreenMesh: Mesh | null = null;
  let presentationModel: PresentationModelHandle | null = null;
  let presentationScreenTex: CanvasTexture | null = null;
  let presentationScreenMesh: Mesh | null = null;

  let masterVolume = 0.75;
  let masterMuted = false;

  let smoothMotionEnabled = true;

  const uniDiscIdleTex = makeHotspotDiscBaseTexture(true, 'idle');
  const uniDiscHoverTex = makeHotspotDiscBaseTexture(true, 'hover');
  const uniDiscGuidedTex = makeHotspotDiscBaseTexture(true, 'guided');
  const gaiaDiscIdleTex = makeHotspotDiscBaseTexture(false, 'idle');
  const gaiaDiscHoverTex = makeHotspotDiscBaseTexture(false, 'hover');
  const gaiaDiscGuidedTex = makeHotspotDiscBaseTexture(false, 'guided');

  const uniChevronIdleTex = makeHotspotChevronTexture(true, false);
  const uniChevronHoverTex = makeHotspotChevronTexture(true, true);
  const gaiaChevronIdleTex = makeHotspotChevronTexture(false, false);
  const gaiaChevronHoverTex = makeHotspotChevronTexture(false, true);

  const uniGuidedRingTex = makeGuidedDashedRingTexture(true);
  const gaiaGuidedRingTex = makeGuidedDashedRingTexture(false);

  const uniRouteBaseTex = makeRouteRibbonBaseTexture(true);
  const gaiaRouteBaseTex = makeRouteRibbonBaseTexture(false);
  const uniRouteOriginTex = makeRouteOriginTexture(true);
  const gaiaRouteOriginTex = makeRouteOriginTexture(false);

  const curiosityOrbTex = makeOrbPinTexture('curiosity');
  const triviaOrbTex = makeOrbPinTexture('trivia');

  function syncMediaVolumes() {
    const vol = masterMuted || masterVolume <= 0 ? 0 : Math.max(0, Math.min(1, masterVolume));
    for (const vid of [presenterVideo, screenVideo]) {
      if (vid) {
        vid.muted = vol <= 0;
        vid.volume = vol;
      }
    }
  }

  function refreshScreenHud() {
    const entry = activeScreenEntries.find((e) => e.cfg.id === focusedScreenId);
    if (!entry) {
      screenHudMesh.visible = false;
      return;
    }
    const hasVideo = Boolean(entry.cfg.topic.videoSrc);
    const playing =
      playingScreenId === entry.cfg.id && Boolean(screenVideo && !screenVideo.paused);
    renderFocusedScreenHudTexture(
      screenHudTex,
      entry.cfg.topic.label,
      hasVideo,
      playing,
      screenHudHoverPart,
    );
    screenHudMesh.visible = true;
  }

  function restoreScreenPosterTexture(screenId: string | null) {
    if (!screenId) return;
    const found = activeScreenEntries.find((e) => e.cfg.id === screenId);
    if (found) {
      found.model.setScreenTexture(found.posterTex);
    }
  }

  function stopScreenVideo() {
    const prevId = playingScreenId;
    if (screenVideo && !screenVideo.paused) {
      screenVideo.pause();
    }
    playingScreenId = null;
    restoreScreenPosterTexture(prevId);
    refreshScreenHud();
  }

  function unfocusScreen() {
    if (!focusedScreenId) return;
    stopScreenVideo();
    callbacks.onMediaPlayChange(false);
    for (const entry of activeScreenEntries) {
      entry.focusTarget = 0;
      entry.model.setHighlight('idle');
    }
    focusedScreenId = null;
    screenHudHoverPart = null;
    screenHudMesh.visible = false;
    callbacks.onScreenFocusChange(null);
  }

  function interactWithScreen(screenId: string) {
    const entry = activeScreenEntries.find((e) => e.cfg.id === screenId);
    if (!entry) return;

    if (!entry.isClosestScene) {
      unfocusScreen();
      callbacks.onGuideToScene(entry.cfg.closestSceneId);
      return;
    }

    if (focusedScreenId === entry.cfg.id) {
      if (entry.cfg.topic.videoSrc) {
        const playing = toggleScreenVideo(entry.cfg);
        callbacks.onMediaPlayChange(playing);
      } else {
        unfocusScreen();
      }
      return;
    }

    stopScreenVideo();
    if (presenterVideo && !presenterVideo.paused) {
      presenterVideo.pause();
      presenterPlaying = false;
    }
    for (const other of activeScreenEntries) {
      other.focusTarget = other === entry ? 1 : 0;
      other.model.setHighlight(other === entry ? 'focused' : 'idle');
    }
    focusedScreenId = entry.cfg.id;
    screenHudHoverPart = null;
    refreshScreenHud();
    callbacks.onScreenFocusChange(entry.cfg);

    if (entry.cfg.topic.videoSrc) {
      const playing = toggleScreenVideo(entry.cfg);
      callbacks.onMediaPlayChange(playing);
    }
  }

  function focusScreen(screenId: string) {
    const entry = activeScreenEntries.find((e) => e.cfg.id === screenId);
    if (!entry) return;

    if (!entry.isClosestScene) {
      unfocusScreen();
      callbacks.onGuideToScene(entry.cfg.closestSceneId);
      return;
    }

    if (focusedScreenId === entry.cfg.id) {
      callbacks.onScreenFocusChange(entry.cfg);
      return;
    }

    interactWithScreen(screenId);
  }

  const screenHudTarget: VrInteractiveTarget = {
    id: 'vr-screen-focus-hud',
    object: screenHudMesh,
    isPanel: true,
    panelWidthM: SCREEN_HUD_W,
    panelHeightM: SCREEN_HUD_H,
    canInteractAt(uv: Vector2 | null) {
      if (!uv || !focusedScreenId) return false;
      const px = uv.x * 680;
      if (px <= 110) return true;
      if (px >= 470) {
        const entry = activeScreenEntries.find((e) => e.cfg.id === focusedScreenId);
        return Boolean(entry?.cfg.topic.videoSrc);
      }
      return false;
    },
    onHover(uv: Vector2 | null) {
      let nextPart: 'back' | 'play' | null = null;
      if (uv) {
        const px = uv.x * 680;
        if (px <= 110) nextPart = 'back';
        else if (px >= 470) nextPart = 'play';
      }
      if (nextPart !== screenHudHoverPart) {
        screenHudHoverPart = nextPart;
        refreshScreenHud();
      }
    },
    onSelect(uv: Vector2 | null) {
      if (!uv || !focusedScreenId) return;
      const px = uv.x * 680;
      if (px <= 110) {
        unfocusScreen();
      } else if (px >= 470) {
        const entry = activeScreenEntries.find((e) => e.cfg.id === focusedScreenId);
        if (entry?.cfg.topic.videoSrc) {
          const playing = toggleScreenVideo(entry.cfg);
          callbacks.onMediaPlayChange(playing);
          refreshScreenHud();
        }
      }
    },
  };

  function clearDynamicNodes() {
    sceneBuildGen++;
    focusedScreenId = null;
    screenHudHoverPart = null;
    screenHudMesh.visible = false;
    stopScreenVideo();
    targets = [];
    animatedNodes = [];
    routePulses = [];
    lockedPosterHolders.length = 0;
    dynamicNodesGroup.clear();
    screensGroup.clear();
    while (activeScreenEntries.length) {
      activeScreenEntries.pop()?.model.dispose();
    }
    while (disposableTextures.length) {
      disposableTextures.pop()?.dispose();
    }
    while (disposableGeos.length) {
      disposableGeos.pop()?.dispose();
    }
    while (disposableMats.length) {
      disposableMats.pop()?.dispose();
    }
  }

  function ensureGaiaTotems(enabled: boolean) {
    if (!enabled) {
      if (kioskModel) kioskModel.group.visible = false;
      if (presentationModel) presentationModel.group.visible = false;
      return;
    }
    if (SELF_CHECKOUT_KIOSK.enabled && !kioskModel) {
      kioskModel = createKioskModel();
      const yaw = parseAngleRad(SELF_CHECKOUT_KIOSK.position.yaw);
      kioskModel.group.position.set(Math.sin(yaw) * KIOSK_WALK_DIST, 0, -Math.cos(yaw) * KIOSK_WALK_DIST);
      kioskModel.group.rotation.set(0, -yaw, 0);
      kioskScreenTex = renderKioskScreenTexture(null, 0, 0, null);
      kioskScreenMesh = new Mesh(
        new PlaneGeometry(kioskModel.screenWorldWidth, kioskModel.screenWorldHeight),
        new MeshBasicMaterial({ map: kioskScreenTex }),
      );
      kioskScreenMesh.position.set(0, kioskModel.screenCenterY, kioskModel.screenFrontZ + 0.002);
      kioskModel.group.add(kioskScreenMesh);
      gaiaTotemsGroup.add(kioskModel.group);
    }
    if (PRESENTATION_PEDESTAL.enabled && !presentationModel) {
      presentationModel = createPresentationModel();
      const yaw = parseAngleRad(PRESENTATION_PEDESTAL.position.yaw);
      presentationModel.group.position.set(
        Math.sin(yaw) * PEDESTAL_WALK_DIST,
        0,
        -Math.cos(yaw) * PEDESTAL_WALK_DIST,
      );
      presentationModel.group.rotation.set(0, -yaw, 0);
      presentationScreenTex = renderPedestalSlideTexture(null, 0);
      presentationScreenMesh = new Mesh(
        new PlaneGeometry(presentationModel.screenWorldWidth, presentationModel.screenWorldHeight),
        new MeshBasicMaterial({ map: presentationScreenTex }),
      );
      presentationScreenMesh.position.set(0, presentationModel.screenCenterY, presentationModel.screenFrontZ + 0.002);
      presentationModel.group.add(presentationScreenMesh);
      gaiaTotemsGroup.add(presentationModel.group);
    }
  }

  function syncGaiaTotemState(opts: {
    itemCount: number;
    totalUsd: number;
    paidOrderCode: string | null;
    slideIndex: number;
  }) {
    if (kioskModel && kioskScreenTex) {
      renderKioskScreenTexture(kioskScreenTex, opts.itemCount, opts.totalUsd, opts.paidOrderCode);
      kioskModel.setLedState(opts.paidOrderCode ? 'success' : opts.itemCount > 0 ? 'active' : 'idle');
      kioskModel.setReceiptVisible(Boolean(opts.paidOrderCode));
    }
    if (presentationModel && presentationScreenTex) {
      renderPedestalSlideTexture(presentationScreenTex, opts.slideIndex);
      const slide = GAIA_VR_SLIDES[opts.slideIndex] ?? GAIA_VR_SLIDES[0];
      presentationModel.setAccentColor(slide.accentHex);
    }
  }

  function ensurePresenter(experience: ExperienceConfig) {
    const cfg = experience.presenterVideo;
    if (!cfg) {
      if (presenterModel) {
        presenterModel.group.removeFromParent();
        presenterModel.dispose();
        presenterModel = null;
      }
      if (presenterVideo) {
        presenterVideo.pause();
        presenterVideo.removeAttribute('src');
        presenterVideo = null;
      }
      presenterTex?.dispose();
      presenterTex = null;
      presenterSceneId = null;
      presenterPlaying = false;
      return;
    }

    if (presenterModel && presenterSceneId === cfg.sceneId) return;

    presenterModel?.dispose();
    const vid = document.createElement('video');
    vid.src = cfg.src;
    vid.preload = 'auto';
    vid.playsInline = true;
    vid.loop = false;
    if (/^https?:\/\//i.test(cfg.src)) vid.crossOrigin = 'anonymous';
    vid.addEventListener('ended', () => {
      presenterPlaying = false;
      callbacks.onMediaPlayChange(false);
    });
    presenterVideo = vid;
    syncMediaVolumes();

    const vTex = new VideoTexture(vid);
    vTex.minFilter = LinearFilter;
    vTex.magFilter = LinearFilter;
    vTex.generateMipmaps = false;
    presenterTex = vTex;

    const width = cfg.height * cfg.aspectRatio;
    const model = createPresenterModel(vTex, width, cfg.height);
    const yaw = parseAngleRad(cfg.position.yaw);
    presenterBasePos.set(Math.sin(yaw) * cfg.distance, cfg.floorY, -Math.cos(yaw) * cfg.distance);
    model.group.position.copy(presenterBasePos);
    model.group.rotation.set(0, -yaw, 0);
    root.add(model.group);
    presenterModel = model;
    presenterSceneId = cfg.sceneId;
  }

  function togglePresenterPlayback(): boolean {
    if (!presenterVideo) return false;
    if (presenterVideo.paused || presenterVideo.ended) {
      unfocusScreen();
      if (presenterVideo.ended) presenterVideo.currentTime = 0;
      syncMediaVolumes();
      void presenterVideo.play().catch(() => {});
      presenterPlaying = true;
    } else {
      presenterVideo.pause();
      presenterPlaying = false;
    }
    callbacks.onMediaPlayChange(presenterPlaying);
    return presenterPlaying;
  }

  function toggleScreenVideo(screen: UniversalScreenConfig): boolean {
    const src = screen.topic.videoSrc;
    if (!src) return false;
    if (!screenVideo) {
      screenVideo = document.createElement('video');
      screenVideo.playsInline = true;
      screenVideo.loop = false;
      screenVideo.addEventListener('ended', () => {
        const endedId = playingScreenId;
        playingScreenId = null;
        restoreScreenPosterTexture(endedId);
        refreshScreenHud();
        callbacks.onMediaPlayChange(false);
        callbacks.onPosterTextureReady();
      });
      screenVideoTex = new VideoTexture(screenVideo);
      screenVideoTex.colorSpace = SRGBColorSpace;
      screenVideoTex.minFilter = LinearFilter;
      screenVideoTex.magFilter = LinearFilter;
    }

    if (playingScreenId === screen.id && !screenVideo.paused) {
      stopScreenVideo();
      return false;
    }

    if (playingScreenId && playingScreenId !== screen.id) {
      restoreScreenPosterTexture(playingScreenId);
    }

    if (presenterVideo && !presenterVideo.paused) {
      presenterVideo.pause();
      presenterPlaying = false;
    }

    if (screenVideo.dataset.screenId !== screen.id) {
      screenVideo.src = src;
      screenVideo.dataset.screenId = screen.id;
    }
    syncMediaVolumes();
    playingScreenId = screen.id;
    void screenVideo.play().catch(() => {
      restoreScreenPosterTexture(screen.id);
      playingScreenId = null;
      refreshScreenHud();
    });

    const entry = activeScreenEntries.find((e) => e.cfg.id === screen.id);
    if (entry && screenVideoTex) {
      entry.model.setScreenTexture(screenVideoTex);
    }
    refreshScreenHud();
    return true;
  }

  function createRibbonStripGeometry(
    points: readonly Vector3[],
    halfWidth: number,
  ): BufferGeometry {
    const n = points.length;
    const positions = new Float32BufferAttribute(n * 2 * 3, 3);
    const uvs = new Float32BufferAttribute(n * 2 * 2, 2);
    const indices: number[] = [];

    const tangent = new Vector3();
    const toEye = new Vector3();
    const side = new Vector3();

    let totalLen = 0;
    const cumLen = [0];
    for (let i = 1; i < n; i++) {
      totalLen += points[i].distanceTo(points[i - 1]);
      cumLen.push(totalLen);
    }
    const invTotal = totalLen > 1e-4 ? 1 / totalLen : 1;

    for (let i = 0; i < n; i++) {
      const p = points[i];
      if (i === 0) tangent.subVectors(points[1], points[0]);
      else if (i === n - 1) tangent.subVectors(points[n - 1], points[n - 2]);
      else tangent.subVectors(points[i + 1], points[i - 1]);
      tangent.normalize();

      // Orient ribbon normal toward viewer eye (0, 0, 0) so stroke width stays crisp on floor and mid-air
      toEye.set(-p.x, -p.y, -p.z).normalize();
      side.crossVectors(tangent, toEye);
      if (side.lengthSq() < 1e-5) {
        side.set(-tangent.z, 0, tangent.x);
      }
      side.normalize().multiplyScalar(halfWidth);

      const u = cumLen[i] * invTotal;
      const vi = i * 2;
      positions.setXYZ(vi, p.x - side.x, p.y - side.y, p.z - side.z);
      positions.setXYZ(vi + 1, p.x + side.x, p.y + side.y, p.z + side.z);
      uvs.setXY(vi, u, 0);
      uvs.setXY(vi + 1, u, 1);

      if (i < n - 1) {
        const a = vi;
        const b = vi + 1;
        const c = vi + 2;
        const d = vi + 3;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new BufferGeometry();
    geo.setAttribute('position', positions);
    geo.setAttribute('uv', uvs);
    geo.setIndex(indices);
    return geo;
  }

  function buildCurvedRouteFloorTrail(
    anchor: { x: number; y: number; z: number },
    isFloor: boolean,
    isUniversal: boolean,
  ) {
    const horizDist = Math.hypot(anchor.x, anchor.z) || 1;
    const dirX = anchor.x / horizDist;
    const dirZ = anchor.z / horizDist;
    const perpX = -dirZ;
    const perpZ = dirX;

    // Start near foreground floor in front of viewer (matching .viewer-route-origin)
    const startDist = Math.min(0.55, horizDist * 0.24);
    const p0 = new Vector3(dirX * startDist, -1.46, dirZ * startDist);

    // Stop cleanly at the outer rim of the guided arrow's spinning dashed ring
    const total3d = Math.hypot(anchor.x - p0.x, anchor.y - p0.y, anchor.z - p0.z) || 1;
    const rimRadius = isFloor ? 0.39 : 0.26;
    const stopRatio = Math.max(0.25, (total3d - rimRadius) / total3d);
    const p3 = new Vector3(
      p0.x + (anchor.x - p0.x) * stopRatio,
      p0.y + (anchor.y - p0.y) * stopRatio + (isFloor ? 0.014 : 0),
      p0.z + (anchor.z - p0.z) * stopRatio,
    );

    const lateralArch = 0.24 * Math.min(1.1, horizDist / 2.8);
    const p1 = new Vector3(
      p0.x + (p3.x - p0.x) * 0.28 + perpX * lateralArch,
      p0.y + (p3.y - p0.y) * 0.22 + 0.015,
      p0.z + (p3.z - p0.z) * 0.28 + perpZ * lateralArch,
    );
    const p2 = new Vector3(
      p0.x + (p3.x - p0.x) * 0.72 + perpX * lateralArch * 0.45,
      p0.y + (p3.y - p0.y) * 0.74 + 0.015,
      p0.z + (p3.z - p0.z) * 0.72 + perpZ * lateralArch * 0.45,
    );

    const curve = new CubicBezierCurve3(p0, p1, p2, p3);
    const samplePts = curve.getPoints(44);
    const curveLen = curve.getLength();

    // 1. Continuous glowing gradient ribbon (.viewer-route-glow + .viewer-route-base)
    const baseGeo = createRibbonStripGeometry(samplePts, 0.11);
    const baseMat = new MeshBasicMaterial({
      map: isUniversal ? uniRouteBaseTex : gaiaRouteBaseTex,
      transparent: true,
      depthWrite: false,
      side: 2,
    });
    const baseRibbon = new Mesh(baseGeo, baseMat);
    baseRibbon.renderOrder = 14;
    dynamicNodesGroup.add(baseRibbon);
    disposableGeos.push(baseGeo);
    disposableMats.push(baseMat);

    // 2. Animated white flowing light dashes (.viewer-route-pulse, 820ms cycle)
    const pulseTex = makeRouteRibbonPulseTexture(isUniversal);
    const repeats = Math.max(2, Math.round(curveLen / 0.58));
    pulseTex.repeat.set(repeats, 1);
    disposableTextures.push(pulseTex);

    const pulseGeo = createRibbonStripGeometry(samplePts, 0.085);
    const pulseMat = new MeshBasicMaterial({
      map: pulseTex,
      transparent: true,
      depthWrite: false,
      side: 2,
    });
    const pulseRibbon = new Mesh(pulseGeo, pulseMat);
    pulseRibbon.renderOrder = 15;
    dynamicNodesGroup.add(pulseRibbon);
    disposableGeos.push(pulseGeo);
    disposableMats.push(pulseMat);
    routePulses.push({ texture: pulseTex });

    // 3. Glowing origin node (.viewer-route-origin)
    const originGeo = new PlaneGeometry(0.16, 0.16);
    const originMat = new MeshBasicMaterial({
      map: isUniversal ? uniRouteOriginTex : gaiaRouteOriginTex,
      transparent: true,
      depthWrite: false,
      side: 2,
    });
    const originMesh = new Mesh(originGeo, originMat);
    originMesh.rotation.x = -Math.PI / 2;
    originMesh.position.set(p0.x, p0.y + 0.004, p0.z);
    originMesh.renderOrder = 16;
    dynamicNodesGroup.add(originMesh);
    disposableGeos.push(originGeo);
    disposableMats.push(originMat);
  }

  function buildScene(
    experience: ExperienceConfig,
    scene: Scene,
    _allScenes: readonly Scene[],
    guidedNextStepId: SceneId | null,
    overlaySettings: OverlaySettingsState,
  ) {
    clearDynamicNodes();
    const buildGen = sceneBuildGen;
    ensurePresenter(experience);
    ensureGaiaTotems(experience.enableGaiaExtras);
    smoothMotionEnabled = overlaySettings.smoothMotion;

    const isUni = experience.id === 'universal';

    // 1. Navigation Portals (always circular .tour-hotspot-disc buttons with chevron only, floor or floating)
    if (overlaySettings.arrows) {
      for (const link of scene.links) {
        const yaw = parseAngleRad(link.position.yaw);
        const pitch = parseAngleRad(link.position.pitch);
        const isFloor = resolveHotspotPlacement(pitch) === 'floor';
        const anchor = createSphericalAnchor(yaw, pitch, isFloor);
        const isGuided = overlaySettings.routeGuide && guidedNextStepId === link.nodeId;

        const portalGroup = new Group();
        portalGroup.position.set(anchor.x, anchor.y, anchor.z);

        const planeMount = new Group();
        if (isFloor) {
          planeMount.rotation.x = -Math.PI / 2;
          planeMount.rotation.z = -yaw;
        }
        portalGroup.add(planeMount);

        const discGroup = new Group();
        planeMount.add(discGroup);

        const radius = isFloor ? 0.34 : 0.22;
        const size = radius * 2;

        const baseTex = isUni
          ? isGuided
            ? uniDiscGuidedTex
            : uniDiscIdleTex
          : isGuided
            ? gaiaDiscGuidedTex
            : gaiaDiscIdleTex;
        const hoverTex = isUni ? uniDiscHoverTex : gaiaDiscHoverTex;

        const discGeo = new PlaneGeometry(size, size);
        const baseDiscMat = new MeshBasicMaterial({
          map: baseTex,
          transparent: true,
          side: 2,
          depthWrite: false,
        });
        const baseDiscMesh = new Mesh(discGeo, baseDiscMat);
        baseDiscMesh.renderOrder = 20;
        discGroup.add(baseDiscMesh);
        disposableGeos.push(discGeo);
        disposableMats.push(baseDiscMat);

        const hoverDiscMat = new MeshBasicMaterial({
          map: hoverTex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const hoverDiscMesh = new Mesh(discGeo, hoverDiscMat);
        hoverDiscMesh.position.z = 0.001;
        hoverDiscMesh.renderOrder = 21;
        hoverDiscMesh.visible = false;
        discGroup.add(hoverDiscMesh);
        disposableMats.push(hoverDiscMat);

        // Crisp SVG chevron (explicitly layered above base & hover discs so it NEVER vanishes on hover)
        const chevSize = size * (isFloor ? 0.56 : 0.6);
        const chevGeo = new PlaneGeometry(chevSize, chevSize);
        const chevIdleMat = new MeshBasicMaterial({
          map: isUni ? uniChevronIdleTex : gaiaChevronIdleTex,
          transparent: true,
          depthWrite: false,
        });
        const chevronIdleMesh = new Mesh(chevGeo, chevIdleMat);
        chevronIdleMesh.position.z = 0.005;
        chevronIdleMesh.renderOrder = 24;
        discGroup.add(chevronIdleMesh);

        const chevHoverMat = new MeshBasicMaterial({
          map: isUni ? uniChevronHoverTex : gaiaChevronHoverTex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const chevronHoverMesh = new Mesh(chevGeo, chevHoverMat);
        chevronHoverMesh.position.z = 0.006;
        chevronHoverMesh.renderOrder = 25;
        chevronHoverMesh.visible = false;
        discGroup.add(chevronHoverMesh);
        disposableGeos.push(chevGeo);
        disposableMats.push(chevIdleMat, chevHoverMat);

        // Expanding 3.2s sonar pulse ring matching .tour-hotspot-disc::before (@keyframes tour-hotspot-pulse)
        const discVisualR = radius * (88 / 128);
        const ringGeo = new RingGeometry(discVisualR * 1.07, discVisualR * 1.12, 40);
        const ringMat = new MeshBasicMaterial({
          color: isUni ? (isGuided ? 0x5ad4ff : 0x79dcff) : isGuided ? 0xc2f2ef : 0xffe2b6,
          transparent: true,
          opacity: 0,
          side: 2,
          depthWrite: false,
        });
        const pulseRing = new Mesh(ringGeo, ringMat);
        pulseRing.position.z = 0.002;
        pulseRing.renderOrder = 22;
        pulseRing.visible = overlaySettings.smoothMotion;
        discGroup.add(pulseRing);
        disposableGeos.push(ringGeo);
        disposableMats.push(ringMat);

        // 6s spinning dashed route ring matching .viewer-route-hotspot-ring when guided
        let guidedSpinRing: Mesh | undefined;
        if (isGuided) {
          const gRingSize = size * 1.18;
          const gRingGeo = new PlaneGeometry(gRingSize, gRingSize);
          const gRingMat = new MeshBasicMaterial({
            map: isUni ? uniGuidedRingTex : gaiaGuidedRingTex,
            transparent: true,
            depthWrite: false,
          });
          guidedSpinRing = new Mesh(gRingGeo, gRingMat);
          guidedSpinRing.position.z = 0.003;
          guidedSpinRing.renderOrder = 23;
          discGroup.add(guidedSpinRing);
          disposableGeos.push(gRingGeo);
          disposableMats.push(gRingMat);
          buildCurvedRouteFloorTrail(anchor, isFloor, isUni);
        }

        // World / Zone category badge above arrow ONLY when crossing into another world (matching .tour-hotspot-category)
        let categoryBadgeGroup: Group | undefined;
        let categoryBadgeIdleMesh: Mesh | undefined;
        let categoryBadgeHoverMesh: Mesh | undefined;
        const categoryBadgeBaseY = isFloor ? 0.34 : 0.33;
        if (link.categoryLabel) {
          categoryBadgeGroup = new Group();
          categoryBadgeGroup.position.y = categoryBadgeBaseY;

          const idleBadge = makeWorldCategoryBadgeTexture(link.categoryLabel, isUni, false);
          const hoverBadge = makeWorldCategoryBadgeTexture(link.categoryLabel, isUni, true);
          disposableTextures.push(idleBadge.texture, hoverBadge.texture);

          const badgeH = isFloor ? 0.19 : 0.18;
          const badgeGeo = new PlaneGeometry(badgeH * idleBadge.aspect, badgeH);
          const badgeIdleMat = new MeshBasicMaterial({
            map: idleBadge.texture,
            transparent: true,
            depthWrite: false,
          });
          categoryBadgeIdleMesh = new Mesh(badgeGeo, badgeIdleMat);
          categoryBadgeIdleMesh.renderOrder = 26;

          const badgeHoverMat = new MeshBasicMaterial({
            map: hoverBadge.texture,
            transparent: true,
            opacity: 0,
            depthWrite: false,
          });
          categoryBadgeHoverMesh = new Mesh(badgeGeo, badgeHoverMat);
          categoryBadgeHoverMesh.position.z = 0.001;
          categoryBadgeHoverMesh.renderOrder = 27;
          categoryBadgeHoverMesh.visible = false;

          categoryBadgeGroup.add(categoryBadgeIdleMesh, categoryBadgeHoverMesh);
          if (isFloor) {
            portalGroup.add(categoryBadgeGroup);
          } else {
            planeMount.add(categoryBadgeGroup);
          }
          disposableGeos.push(badgeGeo);
          disposableMats.push(badgeIdleMat, badgeHoverMat);
        }

        const anim: AnimatedNode = {
          mesh: portalGroup,
          baseScale: 1,
          hovered: false,
          hoverProgress: 0,
          billboard: isFloor ? categoryBadgeGroup : planeMount,
          pulseRing,
          pulsePeriodSec: 3.2,
          isHotspotPortal: true,
          isFloorPortal: isFloor,
          discGroup,
          hoverDiscMesh,
          chevronIdleMesh,
          chevronHoverMesh,
          guidedSpinRing,
          categoryBadgeGroup,
          categoryBadgeBaseY,
          categoryBadgeIdleMesh,
          categoryBadgeHoverMesh,
        };
        animatedNodes.push(anim);
        targets.push({
          id: `portal-${link.nodeId}`,
          object: portalGroup,
          onHover: (uv, pt) => {
            anim.hovered = Boolean(uv || pt);
          },
          onSelect: () => callbacks.onNavigateScene(link.nodeId),
        });

        dynamicNodesGroup.add(portalGroup);
      }
    }

    // 2. Points of Interest & Top Labels for 3D Screens
    if (overlaySettings.points) {
      scene.points.forEach((point, idx) => {
        const yaw = parseAngleRad(point.position.yaw);
        const pitch = parseAngleRad(point.position.pitch);
        const anchor = createSphericalAnchor(yaw, pitch, false);

        const holder = new Group();
        holder.position.set(anchor.x, anchor.y, anchor.z);
        const billboard = new Group();

        if (point.posterLabel) {
          const topEdge = point.screenId ? getUniversalScreenTopEdge3D(point.screenId) : undefined;
          const labelDist = topEdge ? topEdge.distance : 4.2;
          const distScale = labelDist / 4.2;
          const posterOrigin = topEdge
            ? new Vector3(topEdge.center.x, topEdge.center.y, topEdge.center.z)
            : new Vector3(anchor.x, anchor.y, anchor.z);
          holder.position.copy(posterOrigin);

          const idleBadge = makeScreenPosterBadgeTexture(point.label, false);
          const hoverBadge = makeScreenPosterBadgeTexture(point.label, true);
          disposableTextures.push(idleBadge.texture, hoverBadge.texture);

          const pillVisibleH = 0.162 * distScale;
          const planeH = pillVisibleH / idleBadge.pillHeightRatio;
          const planeW = planeH * idleBadge.aspect;
          const gapM = 0.068 * distScale;
          const posterBadgeBaseY = pillVisibleH * 0.5 + gapM;
          const posterHoverLiftM = 0.01 * distScale;

          const geo = new PlaneGeometry(planeW, planeH);
          const idleMat = new MeshBasicMaterial({
            map: idleBadge.texture,
            transparent: true,
            depthWrite: false,
          });
          const posterIdleMesh = new Mesh(geo, idleMat);
          posterIdleMesh.renderOrder = 28;

          const hoverMat = new MeshBasicMaterial({
            map: hoverBadge.texture,
            transparent: true,
            opacity: 0,
            depthWrite: false,
          });
          const posterHoverMesh = new Mesh(geo, hoverMat);
          posterHoverMesh.position.z = 0.001;
          posterHoverMesh.renderOrder = 29;
          posterHoverMesh.visible = false;

          const posterBadgeGroup = new Group();
          posterBadgeGroup.position.set(0, posterBadgeBaseY, 0.012 * distScale);
          posterBadgeGroup.add(posterIdleMesh, posterHoverMesh);
          billboard.add(posterBadgeGroup);
          disposableGeos.push(geo);
          disposableMats.push(idleMat, hoverMat);

          holder.add(billboard);
          screensGroup.add(holder);
          lockedPosterHolders.push({ holder, origin: posterOrigin, distance: labelDist });
          const anim: AnimatedNode = {
            mesh: holder,
            baseScale: 1,
            hovered: false,
            hoverProgress: 0,
            pointRef: point,
            billboard,
            isPosterBadge: true,
            posterBadgeGroup,
            posterBadgeBaseY,
            posterHoverLiftM,
            posterIdleMesh,
            posterHoverMesh,
          };
          animatedNodes.push(anim);
          const padX = idleBadge.padRatioX;
          const padY = idleBadge.padRatioY;
          targets.push({
            id: `point-${idx}`,
            object: holder,
            canInteractAt: (uv) =>
              Boolean(uv && uv.x >= padX && uv.x <= 1 - padX && uv.y >= padY && uv.y <= 1 - padY),
            onHover: (uv, pt) => {
              const isHov = Boolean(uv || pt);
              anim.hovered = isHov;
              if (point.screenId && focusedScreenId !== point.screenId) {
                const screenEntry = activeScreenEntries.find((e) => e.cfg.id === point.screenId);
                screenEntry?.model.setHighlight(isHov ? 'hover' : 'idle');
              }
            },
            onSelect: () => {
              if (point.screenId) interactWithScreen(point.screenId);
              else callbacks.onSelectPoint(point);
            },
          });
        } else {
          const orbTex = point.trivia ? triviaOrbTex : curiosityOrbTex;
          const orbGeo = new PlaneGeometry(0.24, 0.24);
          const orbMat = new MeshBasicMaterial({ map: orbTex, transparent: true, depthWrite: false });
          billboard.add(new Mesh(orbGeo, orbMat));
          disposableGeos.push(orbGeo);
          disposableMats.push(orbMat);

          const { texture: tipTex, aspect } = makeSpatialPillTexture({
            isUniversal: isUni,
            title: point.label,
            subtitle: point.trivia ? 'Desafío de trivia' : '¿Sabías que…?',
            accent: point.trivia ? 'default' : 'coral',
          });
          disposableTextures.push(tipTex);
          const tipH = 0.19;
          const tipGeo = new PlaneGeometry(tipH * aspect, tipH);
          const tipMat = new MeshBasicMaterial({
            map: tipTex,
            transparent: true,
            opacity: 0,
            depthWrite: false,
          });
          const tipMesh = new Mesh(tipGeo, tipMat);
          tipMesh.position.y = 0.23;
          tipMesh.visible = false;
          billboard.add(tipMesh);
          disposableGeos.push(tipGeo);
          disposableMats.push(tipMat);

          // 2.8s pulse ring matching .point-hotspot:is([data-kind="curiosity"], [data-kind="trivia"])::before
          const orbPulseGeo = new RingGeometry(0.105, 0.114, 32);
          const orbPulseMat = new MeshBasicMaterial({
            color: point.trivia ? 0x82e0ff : 0xff988c,
            transparent: true,
            opacity: 0,
            side: 2,
            depthWrite: false,
          });
          const orbPulseRing = new Mesh(orbPulseGeo, orbPulseMat);
          orbPulseRing.position.z = -0.001;
          orbPulseRing.visible = overlaySettings.smoothMotion;
          billboard.add(orbPulseRing);
          disposableGeos.push(orbPulseGeo);
          disposableMats.push(orbPulseMat);

          holder.add(billboard);
          dynamicNodesGroup.add(holder);
          const anim: AnimatedNode = {
            mesh: holder,
            baseScale: 1,
            hovered: false,
            hoverProgress: 0,
            pointRef: point,
            billboard,
            hoverLabel: tipMesh,
            pulseRing: orbPulseRing,
            pulsePeriodSec: 2.8,
          };
          animatedNodes.push(anim);
          targets.push({
            id: `point-${idx}`,
            object: holder,
            onHover: (uv, pt) => {
              anim.hovered = Boolean(uv || pt);
            },
            onSelect: () => callbacks.onSelectPoint(point),
          });
        }
      });
    }

    // 3. Gaia 3D Products & Totems
    if (overlaySettings.products) {
      scene.products.forEach((product, idx) => {
        const yaw = parseAngleRad(product.position.yaw);
        const pitch = parseAngleRad(product.position.pitch);
        const anchor = createSphericalAnchor(yaw, pitch, false);

        const holder = new Group();
        holder.position.set(anchor.x, anchor.y, anchor.z);
        const billboard = new Group();

        const thumb = callbacks.assetCache.getProductThumb(product.model);
        const { texture, aspect } = makeSpatialPillTexture({
          isUniversal: false,
          title: product.label,
          subtitle: `${formatUsd(product.price)} · Ver detalle`,
          accent: 'product',
          thumb,
        });
        disposableTextures.push(texture);
        const h = 0.26;
        const geo = new PlaneGeometry(h * aspect, h);
        const mat = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
        billboard.add(new Mesh(geo, mat));
        holder.add(billboard);
        dynamicNodesGroup.add(holder);
        disposableGeos.push(geo);
        disposableMats.push(mat);

        const anim: AnimatedNode = { mesh: holder, baseScale: 1, hovered: false, hoverProgress: 0, billboard };
        animatedNodes.push(anim);
        targets.push({
          id: `product-${idx}`,
          object: holder,
          onHover: (uv, pt) => {
            anim.hovered = Boolean(uv || pt);
          },
          onSelect: () => callbacks.onSelectProduct(product),
        });
      });
    }

    const showKiosk =
      SELF_CHECKOUT_KIOSK.enabled &&
      experience.enableGaiaExtras &&
      overlaySettings.kiosk &&
      scene.id === SELF_CHECKOUT_KIOSK.sceneId;
    if (kioskModel) {
      kioskModel.group.visible = showKiosk;
      if (showKiosk) {
        targets.push({
          id: 'totem-kiosk-3d',
          object: kioskModel.group,
          onSelect: () => callbacks.onOpenGaiaKiosk(),
        });
      }
    }

    const showPedestal =
      PRESENTATION_PEDESTAL.enabled &&
      experience.enableGaiaExtras &&
      overlaySettings.kiosk &&
      scene.id === PRESENTATION_PEDESTAL.sceneId;
    if (presentationModel) {
      presentationModel.group.visible = showPedestal;
      if (showPedestal) {
        targets.push({
          id: 'totem-presentation-3d',
          object: presentationModel.group,
          onSelect: () => callbacks.onOpenGaiaPresentation(),
        });
      }
    }

    // 4. Presenter 3D Chroma Key
    if (presenterModel) {
      const showPresenter = presenterSceneId === scene.id;
      presenterModel.group.visible = showPresenter;
      if (!showPresenter && presenterVideo && !presenterVideo.paused) {
        presenterVideo.pause();
        presenterPlaying = false;
      }
      if (showPresenter) {
        targets.push({
          id: 'presenter-3d',
          object: presenterModel.videoMesh,
          canInteractAt: (uv) => Boolean(uv && uv.x >= 0.24 && uv.x <= 0.76 && uv.y <= 0.94),
          onSelect: () => togglePresenterPlayback(),
        });
      }
    }

    // 5. Universal 3D GLB Screens with rectified photographic posters & approach focus
    if (isUni) {
      const screenConfigs = UNIVERSAL_SCREENS_BY_SCENE[scene.id] ?? [];
      if (screenConfigs.length > 0) {
        // Pre-bind topic textures BEFORE prioritizing hydration
        for (const cfg of screenConfigs) {
          posterSampler.getTopicTexture(cfg.topic);
        }
        posterSampler.prioritizeTopics(screenConfigs.map((c) => c.topic.key));

        const mountScreens = (proto: Group) => {
          if (buildGen !== sceneBuildGen || activeScreenEntries.length > 0) return;
          for (const cfg of screenConfigs) {
            const yaw = parseAngleRad(cfg.position.yaw);
            const pitch = parseAngleRad(cfg.position.pitch);
            const wallRotY = (cfg.wallRotYDeg * Math.PI) / 180;
            const origin = new Vector3(
              Math.cos(pitch) * Math.sin(yaw) * cfg.distance,
              Math.sin(pitch) * cfg.distance,
              -Math.cos(pitch) * Math.cos(yaw) * cfg.distance,
            );
            const posterTex = posterSampler.getTopicTexture(cfg.topic);
            posterTex.needsUpdate = true;
            const inst = createUniversalScreenInstance(proto, posterTex);
            inst.group.rotation.order = 'YXZ';
            inst.group.position.copy(origin);
            inst.group.rotation.set(0, wallRotY, 0);
            screensGroup.add(inst.group);

            const entry: MountedScreenEntry = {
              cfg,
              isClosestScene: cfg.closestSceneId === scene.id,
              yaw,
              pitch,
              wallRotY,
              origin,
              unitRay: origin.clone().normalize(),
              posterTex,
              model: inst,
              focusProgress: 0,
              focusTarget: 0,
            };
            activeScreenEntries.push(entry);

            targets.push({
              id: `screen-${cfg.id}`,
              object: inst.group,
              onHover: (uv, pt) => {
                if (focusedScreenId === cfg.id) return;
                inst.setHighlight(uv || pt ? 'hover' : 'idle');
              },
              onSelect: () => interactWithScreen(cfg.id),
            });
          }
        };

        if (screenPrototype) {
          mountScreens(screenPrototype);
        } else {
          void loadUniversalScreenPrototype()
            .then((proto) => {
              screenPrototype = proto;
              const protoBox = new Box3().setFromObject(proto);
              if (Number.isFinite(protoBox.min.y)) {
                screenProtoBottomY = Math.min(screenProtoBottomY, protoBox.min.y);
              }
              if (Number.isFinite(protoBox.max.z)) {
                screenProtoFrontZ = Math.max(screenProtoFrontZ, protoBox.max.z);
              }
              if (buildGen === sceneBuildGen) {
                mountScreens(proto);
              }
            })
            .catch(() => {});
        }
      }
    }
  }

  const camWorldPos = new Vector3();
  const focusPos = new Vector3();
  const hudLocalOffset = new Vector3();

  function triggerEntranceReveal() {
    sceneEntranceAlpha = 0.01;
  }

  function update(dtSec: number, elapsedSec: number, activeCamera: Camera) {
    activeCamera.getWorldPosition(camWorldPos);
    if (sceneEntranceAlpha < 1) {
      sceneEntranceAlpha = Math.min(1, sceneEntranceAlpha + dtSec * 3.2);
    }
    const entranceScale = 0.86 + 0.14 * (1 - Math.pow(1 - sceneEntranceAlpha, 3));

    for (const node of animatedNodes) {
      if (node.billboard) {
        node.billboard.lookAt(camWorldPos);
      }

      if (node.isHotspotPortal && node.discGroup) {
        const targetHov = node.hovered ? 1 : 0;
        node.hoverProgress += (targetHov - node.hoverProgress) * (smoothMotionEnabled ? Math.min(1, dtSec * 11) : 1);
        const h = node.hoverProgress;

        // Exact CSS hover scale & lift: floor scale(1.09), floating translateY(-2.5px) scale(1.08)
        const discScale = (node.isFloorPortal ? 1 + 0.09 * h : 1 + 0.08 * h) * entranceScale;
        node.discGroup.scale.setScalar(discScale);
        node.discGroup.position.y = node.isFloorPortal ? 0 : 0.018 * h;

        if (node.categoryBadgeGroup && node.categoryBadgeBaseY !== undefined) {
          node.categoryBadgeGroup.scale.setScalar((1 + 0.04 * h) * entranceScale);
          node.categoryBadgeGroup.position.y = node.categoryBadgeBaseY + 0.016 * h;
          if (node.categoryBadgeIdleMesh && node.categoryBadgeHoverMesh) {
            (node.categoryBadgeIdleMesh.material as MeshBasicMaterial).opacity = 1 - h;
            (node.categoryBadgeHoverMesh.material as MeshBasicMaterial).opacity = h;
            node.categoryBadgeHoverMesh.visible = h > 0.01;
          }
        }

        if (node.hoverDiscMesh) {
          (node.hoverDiscMesh.material as MeshBasicMaterial).opacity = h;
          node.hoverDiscMesh.visible = h > 0.01;
        }
        if (node.chevronIdleMesh && node.chevronHoverMesh) {
          const chevShift = (node.isFloorPortal ? 0.026 : 0.016) * h;
          const chevScale = 1 + (node.isFloorPortal ? 0.07 : 0.06) * h;
          node.chevronIdleMesh.position.y = chevShift;
          node.chevronHoverMesh.position.y = chevShift;
          node.chevronIdleMesh.scale.setScalar(chevScale);
          node.chevronHoverMesh.scale.setScalar(chevScale);
          (node.chevronIdleMesh.material as MeshBasicMaterial).opacity = 1 - h;
          (node.chevronHoverMesh.material as MeshBasicMaterial).opacity = h;
          node.chevronHoverMesh.visible = h > 0.01;
        }
        if (node.guidedSpinRing && smoothMotionEnabled) {
          node.guidedSpinRing.rotation.z = -(elapsedSec / 6) * Math.PI * 2;
        }
      } else if (node.isPosterBadge && node.posterBadgeGroup) {
        const isPointActive = Boolean(node.pointRef && node.pointRef === activePointRef);
        const targetHov = node.hovered || isPointActive ? 1 : 0;
        node.hoverProgress += (targetHov - node.hoverProgress) * (smoothMotionEnabled ? Math.min(1, dtSec * 12) : 1);
        const h = node.hoverProgress;
        node.posterBadgeGroup.scale.setScalar((1 + 0.06 * h) * entranceScale);
        node.posterBadgeGroup.position.y = (node.posterBadgeBaseY ?? 0) + (node.posterHoverLiftM ?? 0) * h;
        if (node.posterIdleMesh && node.posterHoverMesh) {
          (node.posterIdleMesh.material as MeshBasicMaterial).opacity = 1 - h;
          (node.posterHoverMesh.material as MeshBasicMaterial).opacity = h;
          node.posterHoverMesh.visible = h > 0.01;
        }
      } else {
        const isPointActive = Boolean(node.pointRef && node.pointRef === activePointRef);
        const targetScale = node.hovered || isPointActive ? node.baseScale * 1.14 : node.baseScale;
        const cur = node.mesh.scale.x;
        const next = cur + (targetScale - cur) * (smoothMotionEnabled ? Math.min(1, dtSec * 12) : 1);
        node.mesh.scale.setScalar(next);
      }

      if (node.hoverLabel) {
        const isPointActive = Boolean(node.pointRef && node.pointRef === activePointRef);
        const mat = node.hoverLabel.material as MeshBasicMaterial;
        const targetOp = node.hovered || isPointActive ? 1 : 0;
        mat.opacity += (targetOp - mat.opacity) * (smoothMotionEnabled ? Math.min(1, dtSec * 14) : 1);
        node.hoverLabel.visible = mat.opacity > 0.02;
      }

      // Exact @keyframes tour-hotspot-pulse (0%: scale 0.94, opacity 0.36 -> 75..100%: scale 1.15, opacity 0)
      if (node.pulseRing) {
        if (!smoothMotionEnabled) {
          node.pulseRing.visible = false;
        } else {
          const period = node.pulsePeriodSec ?? 3.2;
          const cycle = (elapsedSec % period) / period;
          if (cycle < 0.75) {
            const u = cycle / 0.75;
            const eased = 1 - Math.pow(1 - u, 2.4);
            node.pulseRing.visible = true;
            node.pulseRing.scale.setScalar(0.94 + (1.15 - 0.94) * eased);
            (node.pulseRing.material as MeshBasicMaterial).opacity = 0.36 * (1 - eased);
          } else {
            node.pulseRing.visible = false;
          }
        }
      }
    }

    // Continuous 820ms flowing pulse dashes matching @keyframes gaia-route-flow
    const pulseOffset = -((elapsedSec / 0.82) % 1);
    for (const rp of routePulses) {
      rp.texture.offset.x = pulseOffset;
    }

    // Smooth 3D approach animation for Universal GLB Screens (matching PC universal-screens-stage)
    for (const entry of activeScreenEntries) {
      const diff = entry.focusTarget - entry.focusProgress;
      if (Math.abs(diff) > 0.0008) {
        entry.focusProgress += diff * Math.min(1, dtSec * 7.5);
        if (Math.abs(entry.focusTarget - entry.focusProgress) <= 0.001) {
          entry.focusProgress = entry.focusTarget;
        }
      }
      const p = entry.focusProgress;
      if (p > 0.0005) {
        focusPos
          .copy(camWorldPos)
          .addScaledVector(entry.unitRay, FOCUSED_SCREEN_DIST_M);
        entry.model.group.position.lerpVectors(entry.origin, focusPos, p);
        entry.model.group.rotation.set(
          entry.pitch * p,
          lerpAngle(entry.wallRotY, -entry.yaw, p),
          0,
        );
        entry.model.group.renderOrder = entry.cfg.id === focusedScreenId ? 460 : 10;

        if (entry.cfg.id === focusedScreenId) {
          // Place HUD capsule in the screen's front bezel plane, separated cleanly BELOW the lowest frame edge
          hudLocalOffset
            .set(
              0,
              screenProtoBottomY - SCREEN_HUD_H * 0.5 - SCREEN_HUD_GAP_M,
              screenProtoFrontZ + 0.012,
            )
            .applyEuler(entry.model.group.rotation)
            .add(entry.model.group.position);
          screenHudMesh.position.copy(hudLocalOffset);
          screenHudMesh.lookAt(camWorldPos);
        }
      } else {
        const ratio = entry.cfg.distance / VR_PANORAMA_SPHERE_RADIUS_M;
        entry.model.group.position.set(
          entry.origin.x - currentSphereWalkX * ratio,
          entry.origin.y,
          entry.origin.z - currentSphereWalkZ * ratio,
        );
        entry.model.group.rotation.set(0, entry.wallRotY, 0);
        entry.model.group.renderOrder = 0;
      }
    }

    for (const item of lockedPosterHolders) {
      item.holder.visible = !focusedScreenId;
      const ratio = item.distance / VR_PANORAMA_SPHERE_RADIUS_M;
      item.holder.position.set(
        item.origin.x - currentSphereWalkX * ratio,
        item.origin.y,
        item.origin.z - currentSphereWalkZ * ratio,
      );
    }
  }

  function setWalkOffset(
    nodeWalkX: number,
    nodeWalkZ: number,
    sphereWalkX: number,
    sphereWalkZ: number,
  ) {
    currentSphereWalkX = sphereWalkX;
    currentSphereWalkZ = sphereWalkZ;
    dynamicNodesGroup.position.set(-nodeWalkX, 0, -nodeWalkZ);
    gaiaTotemsGroup.position.set(-nodeWalkX, 0, -nodeWalkZ);
    if (presenterModel) {
      presenterModel.group.position.set(
        presenterBasePos.x - nodeWalkX,
        presenterBasePos.y,
        presenterBasePos.z - nodeWalkZ,
      );
    }
    for (const entry of activeScreenEntries) {
      if (entry.focusProgress <= 0.0005) {
        const ratio = entry.cfg.distance / VR_PANORAMA_SPHERE_RADIUS_M;
        entry.model.group.position.set(
          entry.origin.x - sphereWalkX * ratio,
          entry.origin.y,
          entry.origin.z - sphereWalkZ * ratio,
        );
      }
    }
    for (const item of lockedPosterHolders) {
      const ratio = item.distance / VR_PANORAMA_SPHERE_RADIUS_M;
      item.holder.position.set(
        item.origin.x - sphereWalkX * ratio,
        item.origin.y,
        item.origin.z - sphereWalkZ * ratio,
      );
    }
  }

  function pauseAllMedia() {
    if (presenterVideo && !presenterVideo.paused) {
      presenterVideo.pause();
      presenterPlaying = false;
    }
    stopScreenVideo();
  }

  function setMasterVolume(volume: number, muted: boolean) {
    masterVolume = volume;
    masterMuted = muted;
    syncMediaVolumes();
  }

  function getPosterSource(topic: UniversalPosterTopic): CanvasImageSource | null {
    const tex = posterSampler.getTopicTexture(topic);
    return (tex.image as CanvasImageSource | undefined) ?? null;
  }

  function getInteractiveTargets(): readonly VrInteractiveTarget[] {
    if (screenHudMesh.visible) {
      return [screenHudTarget, ...targets];
    }
    return targets;
  }

  function dispose() {
    pauseAllMedia();
    clearDynamicNodes();
    posterSampler.dispose();
    screenHudMesh.geometry.dispose();
    (screenHudMesh.material as MeshBasicMaterial).dispose();
    screenHudTex.dispose();
    uniDiscIdleTex.dispose();
    uniDiscHoverTex.dispose();
    uniDiscGuidedTex.dispose();
    gaiaDiscIdleTex.dispose();
    gaiaDiscHoverTex.dispose();
    gaiaDiscGuidedTex.dispose();
    uniChevronIdleTex.dispose();
    uniChevronHoverTex.dispose();
    gaiaChevronIdleTex.dispose();
    gaiaChevronHoverTex.dispose();
    uniGuidedRingTex.dispose();
    gaiaGuidedRingTex.dispose();
    uniRouteBaseTex.dispose();
    gaiaRouteBaseTex.dispose();
    uniRouteOriginTex.dispose();
    gaiaRouteOriginTex.dispose();
    curiosityOrbTex.dispose();
    triviaOrbTex.dispose();
    kioskScreenMesh?.geometry.dispose();
    (kioskScreenMesh?.material as MeshBasicMaterial | undefined)?.dispose();
    kioskScreenTex?.dispose();
    kioskModel?.dispose();
    presentationScreenMesh?.geometry.dispose();
    (presentationScreenMesh?.material as MeshBasicMaterial | undefined)?.dispose();
    presentationScreenTex?.dispose();
    presentationModel?.dispose();
    presenterModel?.dispose();
    presenterTex?.dispose();
    screenVideoTex?.dispose();
  }

  return {
    root,
    getTargets: getInteractiveTargets,
    buildScene,
    syncGaiaTotemState,
    getPosterSource,
    interactWithScreen,
    focusScreen,
    setActivePoint: (point: ScenePoint | null) => {
      activePointRef = point;
    },
    unfocusScreen,
    isScreenFocused: () => Boolean(focusedScreenId),
    triggerEntranceReveal,
    setWalkOffset,
    update,
    togglePresenterPlayback,
    isPresenterPlaying: () => presenterPlaying,
    toggleScreenVideo,
    isScreenVideoPlaying: (id: string) =>
      playingScreenId === id && Boolean(screenVideo && !screenVideo.paused),
    pauseAllMedia,
    setMasterVolume,
    dispose,
  };
}
