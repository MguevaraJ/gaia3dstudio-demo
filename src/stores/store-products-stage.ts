import {
  ACESFilmicToneMapping,
  Box3,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  PointLight,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from 'three';
import type { KioskPanoramaPort } from '../checkout/kiosk-stage';
import type { SceneId } from '../tour/manifest';
import {
  STORE_PRODUCTS_BY_SCENE,
  type StoreProductConfig,
} from '../tour/store-products';
import type { PanoramaCameraState } from '../viewer/panorama';
import {
  cloneGlbWithMaterials,
  loadProductGlbPrototype,
} from '../viewer/product-model';
import { getVrPointerSlopPx } from '../vr/vr-capabilities';

export interface StoreProductsStageOptions {
  viewerContainer: HTMLElement;
  panorama: KioskPanoramaPort;
  onSelectProduct: (product: StoreProductConfig) => void;
}

interface StoreProductEntry {
  config: StoreProductConfig;
  yaw: number;
  yCenter: number;
  exactHeight: number;
  group: Group | null;
  loading: boolean;
}

const MOUSE_SLOP_PX = 8;
const TOUCH_SLOP_PX = 16;
const UI_IGNORE_SELECTOR =
  '.gaia-panel, .gaia-float, .tablet-screen, .kiosk-screen, .tour-hotspot, .point-hotspot, .product-hotspot, .editor-hud, .suite-stay-dock, aside, dialog';

export function createStoreProductsStage(options: StoreProductsStageOptions) {
  const { viewerContainer, panorama, onSelectProduct } = options;
  const listenerAbort = new AbortController();
  const { signal } = listenerAbort;

  const stage = document.createElement('div');
  stage.className = 'kiosk-stage store-products-stage';
  stage.hidden = true;

  const glRenderer = new WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  });
  glRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  glRenderer.outputColorSpace = SRGBColorSpace;
  glRenderer.toneMapping = ACESFilmicToneMapping;
  glRenderer.toneMappingExposure = 1.16;
  glRenderer.domElement.className = 'kiosk-webgl-layer';

  stage.append(glRenderer.domElement);
  viewerContainer.append(stage);

  const scene = new Scene();
  const camera = new PerspectiveCamera(60, 1, 0.05, 60);
  camera.rotation.order = 'YXZ';

  // Even omnidirectional warm boutique lighting centered on the camera so every shelf item
  // around 360° receives frontal illumination matching the photographed environment
  scene.add(new HemisphereLight(0xfff7ea, 0x9b836b, 2.35));
  const cameraFrontLight = new PointLight(0xfff3de, 18, 22, 1.4);
  cameraFrontLight.position.set(0, 0.35, 0);
  const topLight = new DirectionalLight(0xfff0d4, 1.45);
  topLight.position.set(0.5, 6, 0.5);
  scene.add(cameraFrontLight, topLight);

  const entriesByScene = new Map<SceneId, StoreProductEntry[]>();
  for (const [sceneId, configs] of Object.entries(STORE_PRODUCTS_BY_SCENE)) {
    const list = configs.map<StoreProductEntry>((cfg) => {
      const { yaw } = panorama.parsePosition(cfg.position);
      const r = cfg.distance;
      const yTop = r * Math.tan((cfg.pitchTopDeg * Math.PI) / 180);
      const yBottom = r * Math.tan((cfg.pitchBottomDeg * Math.PI) / 180);
      const yCenter = (yTop + yBottom) * 0.5;
      const exactHeight = Math.max(0.05, yTop - yBottom);
      return {
        config: cfg,
        yaw,
        yCenter,
        exactHeight,
        group: null,
        loading: false,
      };
    });
    entriesByScene.set(sceneId, list);
  }

  let activeScene: SceneId = '';
  let activeEntries: StoreProductEntry[] = [];
  let hoveredEntry: StoreProductEntry | null = null;
  let hiddenProductId: string | null = null;
  let isTransitioning = false;
  let syncedCamState: PanoramaCameraState | null = null;
  let lastW = 0;
  let lastH = 0;
  let disposed = false;

  const raycaster = new Raycaster();
  const pointerNdc = new Vector2();

  function loadEntriesForScene(sceneId: SceneId) {
    const entries = entriesByScene.get(sceneId);
    if (!entries) return;
    for (const entry of entries) {
      if (entry.group || entry.loading) continue;
      entry.loading = true;
      void loadProductGlbPrototype(entry.config.modelUrl)
        .then((prototype) => {
          if (disposed) return;
          const { group, materials } = cloneGlbWithMaterials(prototype);
          const bounds = new Box3().setFromObject(group);
          const size = bounds.getSize(new Vector3());
          const rawHeight = Math.max(size.y, 0.01);
          const rawDepth = Math.max(size.z, 0.01);
          const baseScale = (entry.exactHeight / rawHeight) * entry.config.coverScale;
          const depthWorld = rawDepth * baseScale;
          // Push center back by half depth so the front face sits cleanly at config.distance
          const centerRadius = entry.config.distance + depthWorld * 0.5;

          if (entry.config.brightnessBoost && entry.config.brightnessBoost !== 1) {
            const boost = entry.config.brightnessBoost;
            for (const mat of materials) {
              mat.color.multiplyScalar(boost);
              if (mat.map && boost > 1.2) {
                mat.emissiveMap = mat.map;
                mat.emissive.setRGB(1, 1, 1);
                mat.emissiveIntensity = (boost - 1.15) * 0.65;
              }
            }
          }
          if (entry.config.matte) {
            for (const mat of materials) {
              mat.roughness = Math.max(mat.roughness, 0.94);
              mat.metalness = Math.min(mat.metalness, 0.03);
            }
          }

          group.scale.set(
            baseScale * (entry.config.scaleX ?? 1),
            baseScale,
            baseScale,
          );
          group.position.set(
            centerRadius * Math.sin(entry.yaw),
            entry.yCenter,
            -centerRadius * Math.cos(entry.yaw),
          );
          group.rotation.order = 'YXZ';
          group.rotation.set(
            ((entry.config.rotXDeg ?? 0) * Math.PI) / 180,
            -entry.yaw + (entry.config.rotYOffsetDeg * Math.PI) / 180,
            0,
          );
          group.visible =
            entry.config.sceneId === activeScene && entry.config.id !== hiddenProductId;
          group.userData.storeProductId = entry.config.id;
          scene.add(group);

          entry.group = group;
          entry.loading = false;
          renderFrame();
        })
        .catch(() => {
          entry.loading = false;
        });
    }
  }

  function setHovered(next: StoreProductEntry | null) {
    if (hoveredEntry === next) return;
    hoveredEntry = next;
    viewerContainer.style.cursor = hoveredEntry ? 'pointer' : '';
  }

  function syncCamera(cam: PanoramaCameraState) {
    const width = cam.width || viewerContainer.clientWidth;
    const height = cam.height || viewerContainer.clientHeight;
    if (!width || !height) return;

    if (width !== lastW || height !== lastH) {
      lastW = width;
      lastH = height;
      glRenderer.setSize(width, height, false);
    }

    camera.fov = cam.vFovDeg;
    camera.aspect = width / height;
    camera.position.set(0, 0, 0);
    camera.rotation.set(cam.pitch, -cam.yaw, 0, 'YXZ');
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    const walk = panorama.getWalkState?.();
    if (walk?.active && walk.progress > 0.0001) {
      stage.style.opacity = String(Math.max(0, 1 - walk.progress * 1.4));
    } else {
      stage.style.opacity = '';
    }
  }

  function renderFrame(fromPanoramaRender = false) {
    if (fromPanoramaRender) {
      syncedCamState = { ...panorama.getCameraState() };
    }
    if (disposed || stage.hidden || !activeEntries.length) return;
    const cam = syncedCamState ?? panorama.getCameraState();
    syncCamera(cam);
    glRenderer.render(scene, camera);
  }

  function hitTest(clientX: number, clientY: number): StoreProductEntry | null {
    if (stage.hidden || isTransitioning || !activeEntries.length) return null;
    const rect = viewerContainer.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointerNdc, camera);

    const targets: Object3D[] = [];
    for (const entry of activeEntries) {
      if (entry.group?.visible) targets.push(entry.group);
    }
    if (!targets.length) return null;

    const hits = raycaster.intersectObjects(targets, true);
    if (!hits.length) return null;

    let obj: Object3D | null = hits[0].object;
    while (obj) {
      if (obj.userData.storeProductId) {
        return activeEntries.find((e) => e.config.id === obj!.userData.storeProductId) ?? null;
      }
      obj = obj.parent;
    }
    return null;
  }

  function isIgnoredTarget(target: EventTarget | null): boolean {
    return target instanceof Element && Boolean(target.closest(UI_IGNORE_SELECTOR));
  }

  let pointerDownX = 0;
  let pointerDownY = 0;
  let pointerDownId = -1;
  let pointerDownEntry: StoreProductEntry | null = null;
  let pointerDownType = 'mouse';

  viewerContainer.addEventListener(
    'pointerdown',
    (event) => {
      if (stage.hidden || isTransitioning || event.button > 0) return;
      if (isIgnoredTarget(event.target)) return;
      const entry = hitTest(event.clientX, event.clientY);
      if (!entry) return;
      pointerDownId = event.pointerId;
      pointerDownX = event.clientX;
      pointerDownY = event.clientY;
      pointerDownType = event.pointerType;
      pointerDownEntry = entry;
    },
    { passive: true, signal },
  );

  viewerContainer.addEventListener(
    'pointermove',
    (event) => {
      if (stage.hidden || isTransitioning) {
        if (hoveredEntry) setHovered(null);
        return;
      }
      if (event.buttons !== 0) {
        if (hoveredEntry) setHovered(null);
        return;
      }
      if (isIgnoredTarget(event.target)) {
        if (hoveredEntry) setHovered(null);
        return;
      }
      const entry = hitTest(event.clientX, event.clientY);
      setHovered(entry);
    },
    { passive: true, signal },
  );

  viewerContainer.addEventListener(
    'pointerup',
    (event) => {
      if (event.pointerId !== pointerDownId || !pointerDownEntry) return;
      const entry = pointerDownEntry;
      pointerDownId = -1;
      pointerDownEntry = null;
      const slop = getVrPointerSlopPx(pointerDownType === 'touch' ? TOUCH_SLOP_PX : MOUSE_SLOP_PX);
      const moved = Math.hypot(event.clientX - pointerDownX, event.clientY - pointerDownY);
      if (moved > slop) return;
      if (isIgnoredTarget(event.target)) return;
      onSelectProduct(entry.config);
    },
    { passive: true, signal },
  );

  viewerContainer.addEventListener(
    'pointercancel',
    () => {
      pointerDownId = -1;
      pointerDownEntry = null;
    },
    { passive: true, signal },
  );

  viewerContainer.addEventListener(
    'pointerleave',
    () => {
      if (hoveredEntry) setHovered(null);
    },
    { passive: true, signal },
  );

  const unsubscribeRender = panorama.onRender(() => {
    renderFrame(true);
  });

  function syncEntriesVisibility() {
    for (const entries of entriesByScene.values()) {
      for (const entry of entries) {
        if (entry.group) {
          entry.group.visible =
            entry.config.sceneId === activeScene && entry.config.id !== hiddenProductId;
        }
      }
    }
  }

  function setHiddenProductId(id: string | null) {
    if (hiddenProductId === id) return;
    hiddenProductId = id;
    if (hoveredEntry?.config.id === id) setHovered(null);
    syncEntriesVisibility();
    renderFrame();
  }

  function setScene(sceneId: SceneId) {
    activeScene = sceneId;
    hiddenProductId = null;
    setHovered(null);
    activeEntries = entriesByScene.get(sceneId) ?? [];

    syncEntriesVisibility();

    const hasModels = activeEntries.length > 0;
    stage.hidden = !hasModels;
    stage.style.opacity = '';
    if (hasModels) {
      loadEntriesForScene(sceneId);
      renderFrame();
    }
  }

  function setTransitioning(transitioning: boolean) {
    isTransitioning = transitioning;
    if (transitioning && hoveredEntry) setHovered(null);
  }

  function dispose() {
    disposed = true;
    listenerAbort.abort();
    unsubscribeRender();
    if (hoveredEntry) viewerContainer.style.cursor = '';
    for (const entries of entriesByScene.values()) {
      for (const entry of entries) {
        if (entry.group) {
          scene.remove(entry.group);
          entry.group.traverse((obj) => {
            const mesh = obj as Mesh;
            if (mesh.isMesh) {
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              mats.forEach((m) => m.dispose());
            }
          });
        }
      }
    }
    glRenderer.dispose();
    glRenderer.forceContextLoss();
    stage.remove();
  }

  return {
    setScene,
    setHiddenProductId,
    setTransitioning,
    dispose,
  };
}
