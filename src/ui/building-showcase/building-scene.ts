import {
  ACESFilmicToneMapping,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Raycaster,
  Scene,
  Shape,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { PanoramaCameraState, createPanorama } from '../../viewer/panorama';
import { getVrPointerSlopPx } from '../../vr/vr-capabilities';
import {
  BUILDING_MODEL_URL,
  BUILDING_UNITS,
  BUILDING_VITRINE_ANCHOR,
  BUILDING_YAW_LIMIT,
  CAMERA_PRESETS,
  ROOM_SPOTS,
  UPHOLSTERY_FALLBACK_VARIANTS,
  getRoomName,
  type BuildingCameraPreset,
  type BuildingLightMode,
  type BuildingUnitSpec,
} from './building-data';

export interface BuildingMarkerPosition {
  visible: boolean;
  label: string;
  xPct: number;
  yPct: number;
}

export interface BuildingStageState {
  loading: boolean;
  ready: boolean;
  error: string | null;
  interactive: boolean;
  units: readonly BuildingUnitSpec[];
  unitIndex: number;
  roomIndex: number;
  phase: number;
  targetStage: number;
  playingStage: boolean;
  spinning: boolean;
  solo: boolean;
  roofOn: boolean;
  cameraPreset: BuildingCameraPreset;
  lightMode: BuildingLightMode;
  variants: readonly string[];
  variantIndex: number;
}

export interface BuildingStageOptions {
  viewerContainer: HTMLElement;
  panorama: ReturnType<typeof createPanorama>;
  onActivate: () => void;
  onStateChange: (state: BuildingStageState) => void;
  onMarkerUpdate: (marker: BuildingMarkerPosition) => void;
}

export interface BuildingStageController {
  setActiveScene: (active: boolean) => void;
  setTransitioning: (value: boolean) => void;
  setInteractive: (value: boolean) => void;
  selectUnit: (index: number) => void;
  pickRoom: (unitIdx: number, roomIdx: number) => void;
  moveStage: (stage: number, autoPlay?: boolean) => void;
  togglePlayStage: () => void;
  toggleSpin: () => void;
  toggleSolo: () => void;
  toggleRoof: () => void;
  setCameraPreset: (preset: BuildingCameraPreset) => void;
  setLightMode: (mode: BuildingLightMode) => void;
  setUpholsteryVariant: (index: number) => void;
  focusSelectedRoom: () => void;
  zoomBy: (factor: number) => void;
  resetView: () => void;
  dispose: () => void;
}

interface VariantMeshEntry {
  mesh: Mesh;
  options: Material[];
}

interface CameraTween {
  startMs: number;
  fromYaw: number;
  fromPitch: number;
  fromZoom: number;
  fromFocus: Vector3;
  toFocus: Vector3;
  deltaYaw: number;
  deltaPitch: number;
  toZoom: number;
  centered: boolean;
}

const UI_IGNORE_SELECTOR =
  '.gaia-panel, .gaia-float, .bld-screen-surface, .bld-panel, .bld-vitrine-chip, .veh-panel, .tablet-screen, .kiosk-screen, .tour-hotspot, .point-hotspot, .product-hotspot, .editor-hud, .suite-stay-dock, aside, dialog';

const MOUSE_SLOP_PX = 7;
const TOUCH_SLOP_PX = 14;
const FLOOR_STEP_Y = 3.12;
const EXPLODE_GAP_Y = 3.2;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function createStudioEnvironment(renderer: WebGLRenderer): {
  texture: Texture;
  dispose: () => void;
} {
  const studio = new Scene();
  studio.background = new Color(0x182026);
  const geos: PlaneGeometry[] = [];
  const mats: MeshBasicMaterial[] = [];

  const addPanel = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    colorHex: number,
    intensity: number,
  ) => {
    const geo = new PlaneGeometry(w, h);
    const mat = new MeshBasicMaterial({
      color: new Color(colorHex).multiplyScalar(intensity),
      side: DoubleSide,
    });
    const mesh = new Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    studio.add(mesh);
    geos.push(geo);
    mats.push(mat);
  };

  addPanel(0, 8, 0, 16, 12, 0xfff0d4, 1.75);
  addPanel(-6, 4, 4, 6, 8, 0xffe4be, 1.6);
  addPanel(6, 3.5, 4, 6, 8, 0xdcf4ff, 1.45);
  addPanel(0, 2.5, -7, 14, 5, 0x7fd6ff, 1.3);
  addPanel(0, -6, 0, 18, 18, 0x5c4f42, 0.65);

  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(studio, 0.02);
  pmrem.dispose();

  return {
    texture: target.texture,
    dispose() {
      target.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

function createContactShadowTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(6, 10, 12, 0.65)');
  grad.addColorStop(0.6, 'rgba(6, 10, 12, 0.3)');
  grad.addColorStop(1, 'rgba(6, 10, 12, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return new CanvasTexture(canvas);
}

function createExhibitionBase(): { group: Group; dispose: () => void } {
  const group = new Group();
  const geos: ExtrudeGeometry[] = [];
  const mats: MeshStandardMaterial[] = [];

  const outline = new Shape();
  const x = 8.75;
  const z = 4.65;
  const r = 1.65;
  outline.moveTo(-x + r, -z);
  outline.lineTo(x - r, -z);
  outline.quadraticCurveTo(x, -z, x, -z + r);
  outline.lineTo(x, z - r);
  outline.quadraticCurveTo(x, z, x - r, z);
  outline.lineTo(-x + r, z);
  outline.quadraticCurveTo(-x, z, -x, z - r);
  outline.lineTo(-x, -z + r);
  outline.quadraticCurveTo(-x, -z, -x + r, -z);

  const addTier = (y: number, h: number, color: number, metalness: number, emissive = 0) => {
    const geo = new ExtrudeGeometry(outline, {
      depth: h,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 16,
    });
    geo.rotateX(-Math.PI / 2);
    const mat = new MeshStandardMaterial({
      color,
      metalness,
      roughness: 0.35,
      emissive,
      envMapIntensity: 0.75,
    });
    const mesh = new Mesh(geo, mat);
    mesh.position.y = y;
    mesh.receiveShadow = true;
    group.add(mesh);
    geos.push(geo);
    mats.push(mat);
  };

  addTier(-0.48, 0.18, 0x222831, 0.65);
  addTier(-0.29, 0.017, 0x86bed4, 0.15, 0x477c93);
  addTier(-0.26, 0.11, 0x30363e, 0.5);

  return {
    group,
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

async function collectMaterialVariants(gltf: GLTF): Promise<{
  names: string[];
  entries: VariantMeshEntry[];
}> {
  const json = gltf.parser?.json as
    | {
        extensions?: { KHR_materials_variants?: { variants?: Array<{ name: string }> } };
        meshes?: Array<{
          primitives?: Array<{
            material?: number;
            extensions?: {
              KHR_materials_variants?: {
                mappings?: Array<{ material: number; variants: number[] }>;
              };
            };
          }>;
        }>;
      }
    | undefined;

  const rawVariants = json?.extensions?.KHR_materials_variants?.variants;
  if (!rawVariants?.length) {
    return { names: [...UPHOLSTERY_FALLBACK_VARIANTS], entries: [] };
  }

  const names = rawVariants.map((v) => v.name);
  const entries: VariantMeshEntry[] = [];
  const tasks: Promise<void>[] = [];

  gltf.scene.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    const assoc = gltf.parser.associations.get(obj) as
      | { meshes?: number; primitives?: number }
      | undefined;
    if (assoc?.meshes === undefined) return;
    const prim = json?.meshes?.[assoc.meshes]?.primitives?.[assoc.primitives ?? 0];
    const mappings = prim?.extensions?.KHR_materials_variants?.mappings;
    if (!mappings?.length) return;

    const hasVertexColors = Boolean(obj.geometry.getAttribute('color'));
    const baseMat = obj.material as Material;
    const options: Material[] = [];

    const task = Promise.all(
      mappings.map(async (m) => {
        const dep = (await gltf.parser.getDependency('material', m.material)) as Material;
        const mat = m.material === prim?.material ? baseMat : dep.clone();
        if (mat instanceof MeshStandardMaterial) {
          mat.vertexColors = hasVertexColors;
          mat.side = DoubleSide;
          mat.envMapIntensity = mat.transparent ? 1.2 : mat.metalness > 0.25 ? 0.91 : 0.47;
        }
        for (const variantIdx of m.variants) {
          options[variantIdx] = mat;
        }
      }),
    ).then(() => {
      entries.push({ mesh: obj, options });
    });

    tasks.push(task);
  });

  await Promise.all(tasks);
  return { names, entries };
}

export function createBuildingStage({
  viewerContainer,
  panorama,
  onActivate,
  onStateChange,
  onMarkerUpdate,
}: BuildingStageOptions): BuildingStageController {
  const abort = new AbortController();
  const { signal } = abort;

  const stageEl = document.createElement('div');
  stageEl.className = 'bld-stage';
  stageEl.hidden = true;

  const renderer = new WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.99;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.className = 'bld-canvas';

  stageEl.append(renderer.domElement);
  viewerContainer.append(stageEl);

  const scene = new Scene();
  const camera = new PerspectiveCamera(55, 1, 0.05, 80);
  camera.rotation.order = 'YXZ';

  const studioEnv = createStudioEnvironment(renderer);
  scene.environment = studioEnv.texture;

  const ambientLight = new HemisphereLight(0xfff6e8, 0x997760, 0.72);
  const keyLight = new DirectionalLight(0xffe9cd, 1.55);
  keyLight.position.set(-4, 12, 6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -4;
  keyLight.shadow.camera.right = 4;
  keyLight.shadow.camera.top = 4;
  keyLight.shadow.camera.bottom = -4;
  keyLight.shadow.camera.far = 28;
  keyLight.shadow.normalBias = 0.025;
  keyLight.shadow.bias = -0.0002;

  const fillLight = new DirectionalLight(0xdaf2ff, 0.55);
  fillLight.position.set(5, 5, -3);
  scene.add(ambientLight, keyLight, fillLight);

  const vitrineYawRad = (BUILDING_VITRINE_ANCHOR.yawDeg * Math.PI) / 180;
  const anchorRoot = new Group();
  anchorRoot.position.set(
    BUILDING_VITRINE_ANCHOR.distance * Math.sin(vitrineYawRad),
    BUILDING_VITRINE_ANCHOR.floorY,
    -BUILDING_VITRINE_ANCHOR.distance * Math.cos(vitrineYawRad),
  );
  scene.add(anchorRoot);

  const shadowTex = createContactShadowTexture();
  const shadowGeo = new PlaneGeometry(22.5, 13.5);
  const shadowMat = new MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.76,
  });
  const shadowMesh = new Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = -0.51;

  const buildingPivot = new Group();
  buildingPivot.rotation.order = 'YXZ';
  anchorRoot.add(buildingPivot);

  const tiltGroup = new Group();
  tiltGroup.rotation.order = 'XYZ';
  buildingPivot.add(tiltGroup);

  const focusGroup = new Group();
  tiltGroup.add(focusGroup);

  const base = createExhibitionBase();
  focusGroup.add(shadowMesh, base.group);

  let modelRoot: Object3D | null = null;
  let levelGroups: Object3D[] = [];
  let pickableParts: Mesh[] = [];
  let interiorLights: PointLight[] = [];
  let variantMeshes: VariantMeshEntry[] = [];
  let units: readonly BuildingUnitSpec[] = BUILDING_UNITS;
  let variants: readonly string[] = UPHOLSTERY_FALLBACK_VARIANTS;

  let loading = false;
  let ready = false;
  let loadError: string | null = null;
  let activeScene = false;
  let transitioning = false;
  let interactive = false;

  let unitIndex = 0;
  let roomIndex = -1;
  let phase = 0;
  let targetStage = 0;
  let stageTransition: { from: number; startMs: number; duration: number } | null = null;
  let playingStage = false;
  let holdUntilMs = 0;
  let spinning = false;
  let solo = false;
  let roofOn = true;
  let cameraPreset: BuildingCameraPreset = 'orbit';
  let lightMode: BuildingLightMode = 'studio';
  let variantIndex = 0;

  let modelYaw: number = BUILDING_VITRINE_ANCHOR.initialYaw;
  let modelPitch: number = BUILDING_VITRINE_ANCHOR.initialPitch;
  let modelZoom = 1;
  let spinDir = 1;
  const focusOffset = new Vector3();
  let homeAim = true;
  let cameraTween: CameraTween | null = null;
  let hoveredVitrine = false;
  let lastShadowKey = '';

  let lastW = 0;
  let lastH = 0;
  let syncedCam: PanoramaCameraState | null = null;
  let rafId = 0;
  let lastFrameMs = performance.now();
  let disposed = false;

  const raycaster = new Raycaster();
  const pointerNdc = new Vector2();
  const tmpMarkerPos = new Vector3();

  function emitState() {
    onStateChange({
      loading,
      ready,
      error: loadError,
      interactive,
      units,
      unitIndex,
      roomIndex,
      phase,
      targetStage,
      playingStage,
      spinning,
      solo,
      roofOn,
      cameraPreset,
      lightMode,
      variants,
      variantIndex,
    });
  }

  function levelY(index: number): number {
    let y = index * FLOOR_STEP_Y;
    for (let k = 0; k < index; k++) {
      y += EXPLODE_GAP_Y * clamp(phase - k, 0, 1);
    }
    return y;
  }

  function applyLighting() {
    const dusk = lightMode === 'dusk';
    renderer.toneMappingExposure = dusk ? 0.9 : 1.02;
    ambientLight.intensity = dusk ? 0.3 : 0.72;
    keyLight.intensity = dusk ? 0.62 : 1.55;
    fillLight.intensity = dusk ? 0.24 : 0.55;
    for (const light of interiorLights) {
      light.intensity = dusk ? 3.2 : 1.65;
    }
  }

  function applyBuildingTransform() {
    if (levelGroups.length >= 4) {
      for (let i = 0; i < 4; i++) {
        const g = levelGroups[i];
        g.position.y = solo ? 0 : levelY(i);
        g.visible = solo ? i === unitIndex : i < 3 || roofOn;
      }
    }

    const explodeRatio = clamp(phase / 3, 0, 1);
    const baseScale =
      BUILDING_VITRINE_ANCHOR.assembledScale +
      (BUILDING_VITRINE_ANCHOR.explodedScale - BUILDING_VITRINE_ANCHOR.assembledScale) *
        (solo ? 0.15 : explodeRatio);
    const finalScale = baseScale * modelZoom;

    buildingPivot.scale.setScalar(finalScale);
    // Keep base flush on the vitrine shelf when assembled; slight lift when tilted for aerial view
    const tiltLift = Math.max(0, modelPitch - BUILDING_VITRINE_ANCHOR.initialPitch) * 0.22;
    buildingPivot.position.set(0, tiltLift, 0);
    buildingPivot.rotation.set(0, modelYaw, 0, 'YXZ');
    tiltGroup.rotation.set(modelPitch - BUILDING_VITRINE_ANCHOR.initialPitch, 0, 0);

    if (homeAim) {
      focusGroup.position.set(0, 0, 0);
    } else {
      focusGroup.position.set(-focusOffset.x, -focusOffset.y * 0.35, -focusOffset.z);
    }

    const shadowKey = `${solo}|${unitIndex}|${roofOn}|${phase.toFixed(1)}`;
    if (shadowKey !== lastShadowKey) {
      renderer.shadowMap.needsUpdate = true;
      lastShadowKey = shadowKey;
    }
  }

  function updateMarkerProjection() {
    if (!activeScene || !ready || roomIndex < 0 || !levelGroups[unitIndex]) {
      onMarkerUpdate({ visible: false, label: '', xPct: 50, yPct: 50 });
      return;
    }
    const spot = ROOM_SPOTS[unitIndex]?.[roomIndex];
    if (!spot) {
      onMarkerUpdate({ visible: false, label: '', xPct: 50, yPct: 50 });
      return;
    }
    tmpMarkerPos.set(spot[0], spot[1], spot[2]);
    levelGroups[unitIndex].updateWorldMatrix(true, false);
    tmpMarkerPos.applyMatrix4(levelGroups[unitIndex].matrixWorld);
    tmpMarkerPos.project(camera);

    const visible = tmpMarkerPos.z >= -1 && tmpMarkerPos.z <= 1;
    const xPct = clamp((tmpMarkerPos.x + 1) * 50, 10, 90);
    const yPct = clamp((1 - tmpMarkerPos.y) * 50, 8, 92);
    const u = units[unitIndex];
    const area = u.areas[roomIndex] ?? 0;
    onMarkerUpdate({
      visible,
      label: `${getRoomName(u, roomIndex)} · ${area} m²`,
      xPct,
      yPct,
    });
  }

  function syncCamera(cam: PanoramaCameraState) {
    const width = cam.width || viewerContainer.clientWidth;
    const height = cam.height || viewerContainer.clientHeight;
    if (!width || !height) return;

    if (width !== lastW || height !== lastH) {
      lastW = width;
      lastH = height;
      renderer.setSize(width, height, false);
    }

    camera.fov = cam.vFovDeg;
    camera.aspect = width / height;
    camera.position.set(0, 0, 0);
    camera.rotation.set(cam.pitch, -cam.yaw, 0, 'YXZ');
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    const walk = panorama.getWalkState?.();
    if (!interactive && walk?.active && walk.progress > 0.0001) {
      stageEl.style.opacity = String(Math.max(0, 1 - walk.progress * 1.4));
    } else {
      stageEl.style.opacity = '';
    }
  }

  function renderFrame(fromPanorama = false) {
    if (fromPanorama) {
      syncedCam = { ...panorama.getCameraState() };
    }
    if (disposed || stageEl.hidden || !activeScene) return;
    const cam = syncedCam ?? panorama.getCameraState();
    syncCamera(cam);
    renderer.render(scene, camera);
    updateMarkerProjection();
  }

  function startLoop() {
    if (rafId) return;
    lastFrameMs = performance.now();
    const tick = (now: number) => {
      if (disposed || !activeScene) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.06, (now - lastFrameMs) / 1000);
      lastFrameMs = now;
      let dirty = false;

      if (spinning) {
        modelYaw += dt * 0.26 * spinDir;
        if (modelYaw >= BUILDING_YAW_LIMIT.max) {
          modelYaw = BUILDING_YAW_LIMIT.max;
          spinDir = -1;
        } else if (modelYaw <= BUILDING_YAW_LIMIT.min) {
          modelYaw = BUILDING_YAW_LIMIT.min;
          spinDir = 1;
        }
        dirty = true;
      }

      if (stageTransition) {
        const rawT = clamp((now - stageTransition.startMs) / stageTransition.duration, 0, 1);
        const eased = smoothstep(rawT);
        phase = stageTransition.from + (targetStage - stageTransition.from) * eased;
        dirty = true;
        if (rawT >= 1) {
          phase = targetStage;
          stageTransition = null;
          holdUntilMs = now + 1100;
          if (targetStage === 3) playingStage = false;
          emitState();
        }
      } else if (playingStage && now >= holdUntilMs) {
        moveStage(Math.min(3, targetStage + 1), true);
        dirty = true;
      }

      if (cameraTween) {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const dur = reduced ? 1 : 560;
        const rawT = clamp((now - cameraTween.startMs) / dur, 0, 1);
        const s = smoothstep(rawT);
        modelYaw = cameraTween.fromYaw + cameraTween.deltaYaw * s;
        modelPitch = cameraTween.fromPitch + cameraTween.deltaPitch * s;
        modelZoom = cameraTween.fromZoom + (cameraTween.toZoom - cameraTween.fromZoom) * s;
        focusOffset.lerpVectors(cameraTween.fromFocus, cameraTween.toFocus, s);
        dirty = true;
        if (rawT >= 1) {
          homeAim = cameraTween.centered;
          cameraTween = null;
        }
      }

      if (dirty) {
        applyBuildingTransform();
        renderFrame();
      }

      if (stageTransition || playingStage || cameraTween || spinning) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };
    rafId = requestAnimationFrame(tick);
  }

  function flyTo(targetYaw: number, targetPitch: number, targetZoom: number, targetFocus: Vector3, centered: boolean) {
    spinning = false;
    const clampedYaw = clamp(targetYaw, BUILDING_YAW_LIMIT.min, BUILDING_YAW_LIMIT.max);
    const fromFocus = homeAim ? new Vector3(0, 0, 0) : focusOffset.clone();
    const deltaYaw = clampedYaw - modelYaw;
    cameraTween = {
      startMs: performance.now(),
      fromYaw: modelYaw,
      fromPitch: modelPitch,
      fromZoom: modelZoom,
      fromFocus,
      toFocus: targetFocus.clone(),
      deltaYaw,
      deltaPitch: targetPitch - modelPitch,
      toZoom: targetZoom,
      centered,
    };
    homeAim = false;
    focusOffset.copy(fromFocus);
    emitState();
    startLoop();
  }

  function stopStage() {
    playingStage = false;
    stageTransition = null;
  }

  function moveStage(stage: number, autoPlay = false) {
    cameraTween = null;
    homeAim = true;
    focusOffset.set(0, 0, 0);
    modelZoom = 1;
    playingStage = autoPlay;
    targetStage = clamp(stage, 0, 3);
    solo = false;
    roofOn = true;
    unitIndex = Math.max(0, targetStage - 1);
    roomIndex = -1;
    stageTransition = {
      from: phase,
      startMs: performance.now(),
      duration: Math.max(680, Math.abs(targetStage - phase) * 1100),
    };
    applyBuildingTransform();
    emitState();
    startLoop();
  }

  function loadModelOnce() {
    if (ready || loading) return;
    loading = true;
    loadError = null;
    emitState();

    const loader = new GLTFLoader();
    loader.load(
      BUILDING_MODEL_URL,
      async (gltf) => {
        if (disposed) return;

        // GLB wraps levels under its single root node
        const root = gltf.scene.children.length === 1 && gltf.scene.children[0].children.length >= 4
          ? gltf.scene.children[0]
          : gltf.scene;

        const levels = root.children.slice(0, 4);
        const extractedUnits: BuildingUnitSpec[] = [];
        for (let i = 0; i < 3; i++) {
          const extraRes = levels[i]?.userData?.residencia as BuildingUnitSpec | undefined;
          if (extraRes?.name) extractedUnits.push(extraRes);
        }
        if (extractedUnits.length === 3) {
          units = extractedUnits;
        }

        const meshes: Mesh[] = [];
        root.traverse((obj) => {
          if (obj instanceof Mesh) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              if (m instanceof MeshStandardMaterial) {
                m.side = DoubleSide;
                m.envMapIntensity = m.transparent ? 1.2 : m.metalness > 0.25 ? 0.91 : 0.47;
                if (m.transparent) m.depthWrite = false;
              }
            }
            const firstMat = mats[0] as MeshStandardMaterial | undefined;
            const opaque = !firstMat?.transparent;
            obj.castShadow = opaque;
            obj.receiveShadow = opaque;
            meshes.push(obj);
          }
        });

        const lights: PointLight[] = [];
        for (let i = 0; i < Math.min(3, levels.length); i++) {
          for (const lx of [-4.7, 4.65]) {
            const light = new PointLight(0xffcd8e, 1.65, 8.2, 1.45);
            light.position.set(lx, 2.65, -0.03);
            levels[i].add(light);
            lights.push(light);
          }
        }

        const variantData = await collectMaterialVariants(gltf);
        if (disposed) return;

        modelRoot = gltf.scene;
        levelGroups = levels;
        pickableParts = meshes;
        interiorLights = lights;
        variants = variantData.names;
        variantMeshes = variantData.entries;

        focusGroup.add(gltf.scene);
        loading = false;
        ready = true;
        applyLighting();
        applyBuildingTransform();
        emitState();
        renderFrame();
      },
      undefined,
      () => {
        if (disposed) return;
        loading = false;
        loadError = 'No se pudo cargar la maqueta 3D de Residencias Pacífico.';
        emitState();
      },
    );
  }

  function hitTestMesh(clientX: number, clientY: number): Mesh | null {
    if (!ready || !modelRoot || stageEl.hidden || transitioning) return null;
    const rect = viewerContainer.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointerNdc, camera);
    const activeMeshes = pickableParts.filter((m) => {
      const mat = Array.isArray(m.material) ? m.material[0] : m.material;
      return Boolean(m.parent?.visible) && !(mat as MeshStandardMaterial)?.transparent;
    });
    const hits = raycaster.intersectObjects(activeMeshes, false);
    return (hits[0]?.object as Mesh) ?? null;
  }

  function isIgnoredTarget(target: EventTarget | null): boolean {
    return target instanceof Element && Boolean(target.closest(UI_IGNORE_SELECTOR));
  }

  // Always-active direct 3D interaction when pointer hits the building on the table
  // (leaving the rest of the 360° panorama and the physical screen completely free)
  const pointers = new Map<number, PointerEvent>();
  let tapStart: { x: number; y: number; type: string } | null = null;
  let draggingBuilding = false;

  const pinchDist = () => {
    const [a, b] = Array.from(pointers.values());
    if (!a || !b) return 1;
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1;
  };

  viewerContainer.addEventListener(
    'pointerdown',
    (event) => {
      if (!activeScene || transitioning || event.button > 0) return;
      if (isIgnoredTarget(event.target)) return;
      const alreadyGrabbing = pointers.size > 0;
      const hit = alreadyGrabbing ? null : hitTestMesh(event.clientX, event.clientY);
      if (!alreadyGrabbing && !hit) return;

      event.stopImmediatePropagation();
      event.preventDefault();
      cameraTween = null;
      if (spinning) {
        spinning = false;
        emitState();
      }
      draggingBuilding = true;
      pointers.set(event.pointerId, event);
      tapStart =
        pointers.size === 1
          ? { x: event.clientX, y: event.clientY, type: event.pointerType }
          : null;
      viewerContainer.style.cursor = 'grabbing';
    },
    { capture: true, signal },
  );

  viewerContainer.addEventListener(
    'pointermove',
    (event) => {
      if (!activeScene || transitioning) {
        if (hoveredVitrine) {
          hoveredVitrine = false;
          viewerContainer.style.cursor = '';
        }
        return;
      }

      if (pointers.has(event.pointerId)) {
        event.stopImmediatePropagation();
        event.preventDefault();
        const prev = pointers.get(event.pointerId)!;
        const prevPinch = pointers.size === 2 ? pinchDist() : 1;
        pointers.set(event.pointerId, event);

        if (tapStart) {
          const slop = getVrPointerSlopPx(tapStart.type === 'touch' ? TOUCH_SLOP_PX : MOUSE_SLOP_PX);
          if (Math.hypot(event.clientX - tapStart.x, event.clientY - tapStart.y) > slop) {
            tapStart = null;
          }
        }

        if (pointers.size === 2) {
          modelZoom = clamp(modelZoom * (pinchDist() / prevPinch), 0.65, 2.35);
        } else if (!tapStart) {
          modelYaw = clamp(
            modelYaw + (event.clientX - prev.clientX) * 0.008,
            BUILDING_YAW_LIMIT.min,
            BUILDING_YAW_LIMIT.max,
          );
          modelPitch = clamp(modelPitch + (event.clientY - prev.clientY) * 0.006, 0.02, 1.15);
        }

        applyBuildingTransform();
        renderFrame();
        return;
      }

      if (draggingBuilding || event.buttons !== 0 || isIgnoredTarget(event.target)) {
        if (hoveredVitrine) {
          hoveredVitrine = false;
          viewerContainer.style.cursor = '';
        }
        return;
      }

      const hit = hitTestMesh(event.clientX, event.clientY);
      const isHit = Boolean(hit);
      if (isHit) {
        const room = typeof hit?.userData?.room === 'number' ? hit.userData.room : -1;
        viewerContainer.style.cursor = room >= 0 ? 'pointer' : 'grab';
        hoveredVitrine = true;
      } else if (hoveredVitrine) {
        hoveredVitrine = false;
        viewerContainer.style.cursor = '';
      }
    },
    { capture: true, signal },
  );

  const finishBuildingPointer = (event: PointerEvent, allowPick: boolean) => {
    if (!pointers.has(event.pointerId)) return;
    event.stopImmediatePropagation();
    pointers.delete(event.pointerId);
    if (allowPick && tapStart && event.button === 0) {
      const hit = hitTestMesh(event.clientX, event.clientY);
      const u = hit?.userData?.unit;
      const r = hit?.userData?.room;
      if (typeof u === 'number' && u >= 0 && u < 3 && typeof r === 'number' && r >= 0) {
        stopStage();
        unitIndex = u;
        roomIndex = r;
        applyBuildingTransform();
        emitState();
        renderFrame();
      }
    }
    if (pointers.size === 0) {
      draggingBuilding = false;
      tapStart = null;
      const hit = hitTestMesh(event.clientX, event.clientY);
      viewerContainer.style.cursor = hit ? 'grab' : '';
      hoveredVitrine = Boolean(hit);
    }
  };

  viewerContainer.addEventListener(
    'pointerup',
    (event) => finishBuildingPointer(event, true),
    { capture: true, signal },
  );

  viewerContainer.addEventListener(
    'pointercancel',
    (event) => finishBuildingPointer(event, false),
    { capture: true, signal },
  );

  viewerContainer.addEventListener(
    'wheel',
    (event) => {
      if (!activeScene || transitioning) return;
      if (isIgnoredTarget(event.target)) return;
      if (!hitTestMesh(event.clientX, event.clientY)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      modelZoom = clamp(modelZoom * Math.exp(-event.deltaY * 0.0011), 0.65, 2.35);
      applyBuildingTransform();
      renderFrame();
    },
    { capture: true, passive: false, signal },
  );

  const unsubscribeRender = panorama.onRender(() => {
    renderFrame(true);
  });

  return {
    setActiveScene(active) {
      activeScene = active;
      interactive = active;
      stageEl.hidden = !active;
      stageEl.style.opacity = '';
      pointers.clear();
      draggingBuilding = false;
      tapStart = null;
      if (!active) {
        interactive = false;
        stageEl.dataset.interactive = 'false';
        hoveredVitrine = false;
        viewerContainer.style.cursor = '';
        stopStage();
        spinning = false;
        cameraTween = null;
        homeAim = true;
        focusOffset.set(0, 0, 0);
        phase = 0;
        targetStage = 0;
        solo = false;
        roofOn = true;
        roomIndex = -1;
        modelYaw = BUILDING_VITRINE_ANCHOR.initialYaw;
        modelPitch = BUILDING_VITRINE_ANCHOR.initialPitch;
        modelZoom = 1;
        applyBuildingTransform();
        onMarkerUpdate({ visible: false, label: '', xPct: 50, yPct: 50 });
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        return;
      }
      loadModelOnce();
      renderFrame();
    },

    setTransitioning(value) {
      transitioning = value;
      if (value && hoveredVitrine) {
        hoveredVitrine = false;
        viewerContainer.style.cursor = '';
      }
    },

    setInteractive(value) {
      interactive = value;
      stageEl.dataset.interactive = String(value);
      hoveredVitrine = false;
      viewerContainer.style.cursor = '';
      renderer.domElement.style.cursor = value ? 'grab' : '';
      applyBuildingTransform();
      emitState();
      renderFrame();
    },

    selectUnit(index) {
      cameraTween = null;
      homeAim = true;
      focusOffset.set(0, 0, 0);
      stopStage();
      unitIndex = clamp(index, 0, 2);
      roomIndex = -1;
      applyBuildingTransform();
      emitState();
      renderFrame();
    },

    pickRoom(unitIdx, roomIdx) {
      stopStage();
      unitIndex = clamp(unitIdx, 0, 2);
      roomIndex = roomIdx;
      applyBuildingTransform();
      emitState();
      renderFrame();
    },

    moveStage(stage, autoPlay = false) {
      moveStage(stage, autoPlay);
    },

    togglePlayStage() {
      if (!ready) return;
      if (playingStage || stageTransition) {
        stopStage();
        emitState();
        return;
      }
      if (phase > 2.999) {
        phase = 0;
        applyBuildingTransform();
      }
      moveStage(Math.min(3, Math.floor(phase + 0.0001) + 1), true);
    },

    toggleSpin() {
      spinning = !spinning;
      emitState();
      if (spinning) startLoop();
    },

    toggleSolo() {
      stopStage();
      cameraTween = null;
      homeAim = true;
      focusOffset.set(0, 0, 0);
      modelZoom = 1;
      solo = !solo;
      applyBuildingTransform();
      emitState();
      renderFrame();
    },

    toggleRoof() {
      if (solo) return;
      roofOn = !roofOn;
      applyBuildingTransform();
      emitState();
      renderFrame();
    },

    setCameraPreset(preset) {
      cameraPreset = preset;
      const spec = CAMERA_PRESETS[preset];
      flyTo(spec.yaw, spec.pitch, 1, new Vector3(0, 0, 0), true);
    },

    setLightMode(mode) {
      lightMode = mode;
      applyLighting();
      emitState();
      renderFrame();
    },

    setUpholsteryVariant(index) {
      variantIndex = clamp(index, 0, Math.max(0, variants.length - 1));
      for (const entry of variantMeshes) {
        const nextMat = entry.options[variantIndex];
        if (nextMat) entry.mesh.material = nextMat;
      }
      emitState();
      renderFrame();
    },

    focusSelectedRoom() {
      if (roomIndex < 0) return;
      stopStage();
      solo = true;
      applyBuildingTransform();
      const spot = ROOM_SPOTS[unitIndex]?.[roomIndex];
      if (!spot) return;
      flyTo(-0.25, 0.56, 1.72, new Vector3(spot[0], 0.95, spot[2]), false);
    },

    zoomBy(factor) {
      modelZoom = clamp(modelZoom * factor, 0.65, 2.35);
      applyBuildingTransform();
      renderFrame();
    },

    resetView() {
      cameraPreset = 'orbit';
      cameraTween = null;
      homeAim = true;
      focusOffset.set(0, 0, 0);
      stopStage();
      spinning = false;
      phase = 0;
      targetStage = 0;
      solo = false;
      roofOn = true;
      unitIndex = 0;
      roomIndex = -1;
      modelYaw = BUILDING_VITRINE_ANCHOR.initialYaw;
      modelPitch = BUILDING_VITRINE_ANCHOR.initialPitch;
      modelZoom = 1;
      applyBuildingTransform();
      emitState();
      renderFrame();
    },

    dispose() {
      disposed = true;
      abort.abort();
      unsubscribeRender();
      if (rafId) cancelAnimationFrame(rafId);
      viewerContainer.style.cursor = '';
      if (modelRoot) {
        modelRoot.traverse((obj) => {
          if (obj instanceof Mesh) {
            obj.geometry?.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => m?.dispose());
          }
        });
      }
      base.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      studioEnv.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      stageEl.remove();
    },
  };
}
