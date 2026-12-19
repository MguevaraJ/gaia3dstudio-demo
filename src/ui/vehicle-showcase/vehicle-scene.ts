import {
  ACESFilmicToneMapping,
  Box3,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { PanoramaCameraState, createPanorama } from '../../viewer/panorama';
import { getVrPointerSlopPx } from '../../vr/vr-capabilities';
import {
  isVehiclePartId,
  VEHICLE_MODEL_URL,
  VEHICLE_NARRATION,
  VEHICLE_PART_BY_ID,
  VEHICLE_VITRINE_ANCHOR,
  type VehicleNarrationCue,
  type VehiclePartId,
} from './vehicle-data';

export interface VehicleStageState {
  loading: boolean;
  ready: boolean;
  error: string | null;
  interactive: boolean;
  explodeAmount: number;
  animatingExplode: boolean;
  selectedPart: VehiclePartId | null;
  selectedLabel: string | null;
  autoSpin: boolean;
  showGuides: boolean;
}

export interface VehicleStageOptions {
  viewerContainer: HTMLElement;
  panorama: ReturnType<typeof createPanorama>;
  onActivate: () => void;
  onStateChange: (state: VehicleStageState) => void;
  onNarrationCue?: (cue: VehicleNarrationCue) => void;
}

export interface VehicleStageController {
  setActiveScene: (active: boolean) => void;
  setTransitioning: (value: boolean) => void;
  setInteractive: (value: boolean) => void;
  toggleExplode: () => void;
  setExplodeAmount: (value: number) => void;
  selectPart: (partId: VehiclePartId | null, narrate?: boolean) => void;
  toggleAutoSpin: () => void;
  toggleGuides: () => void;
  resetView: () => void;
  dispose: () => void;
}

interface ExplodableNode {
  object: Object3D;
  group: VehiclePartId | 'guides';
  label: string;
  origin: Vector3;
  delta: Vector3;
  materials: MeshStandardMaterial[];
  guideMaterials: MeshBasicMaterial[];
  baseEmissive: Color[];
  baseEmissiveIntensity: number[];
  baseOpacity: number[];
  baseTransparent: boolean[];
}

interface GuideSegmentSpec {
  origin: Vector3;
  startLocal: Vector3;
  endLocal: Vector3;
}

interface WheelShadowEntry {
  mesh: Mesh;
  originX: number;
  originZ: number;
  deltaX: number;
  deltaZ: number;
}

const UI_IGNORE_SELECTOR =
  '.gaia-panel, .gaia-float, .veh-panel, .tablet-screen, .kiosk-screen, .tour-hotspot, .point-hotspot, .product-hotspot, .editor-hud, .suite-stay-dock, aside, dialog';

const MOUSE_SLOP_PX = 7;
const TOUCH_SLOP_PX = 14;
const HIGHLIGHT_EMISSIVE = new Color(0x28b8c8);

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function createStudioEnvironment(renderer: WebGLRenderer): {
  texture: THREE.Texture;
  dispose: () => void;
} {
  const studio = new Scene();
  studio.background = new Color(0x141a20);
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

  // Match Gaia 5D Studio warm architectural ceiling & cyan studio backdrop reflections
  addPanel(0, 7, 0, 16, 12, 0xffe4b8, 1.85);
  addPanel(-6, 4, 4, 5, 8, 0xffdfb0, 1.9);
  addPanel(6, 3, 4, 5, 8, 0xffd59e, 2.2);
  addPanel(0, 2.5, -7, 14, 4, 0x62d4ff, 1.65);
  addPanel(0, -6, 0, 18, 18, 0x5c4a38, 0.72);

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

import type * as THREE from 'three';

function createContactShadowTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 126);
  grad.addColorStop(0, 'rgba(6, 10, 12, 0.68)');
  grad.addColorStop(0.55, 'rgba(6, 10, 12, 0.34)');
  grad.addColorStop(1, 'rgba(6, 10, 12, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return new CanvasTexture(canvas);
}

export function createVehicleStage({
  viewerContainer,
  panorama,
  onActivate,
  onStateChange,
  onNarrationCue,
}: VehicleStageOptions): VehicleStageController {
  const abort = new AbortController();
  const { signal } = abort;

  const stageEl = document.createElement('div');
  stageEl.className = 'veh-stage';
  stageEl.hidden = true;

  const renderer = new WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.className = 'veh-canvas';

  stageEl.append(renderer.domElement);
  viewerContainer.append(stageEl);

  const scene = new Scene();
  const camera = new PerspectiveCamera(55, 1, 0.05, 80);
  camera.rotation.order = 'YXZ';

  const studioEnv = createStudioEnvironment(renderer);
  scene.environment = studioEnv.texture;

  scene.add(new HemisphereLight(0xffeed4, 0x705c48, 1.55));
  const keyLight = new DirectionalLight(0xffe6c2, 2.35);
  keyLight.position.set(5, 9, 5);
  const rimLight = new DirectionalLight(0x7be0ff, 1.35);
  rimLight.position.set(-4, 4, -6);
  const frontFill = new PointLight(0xffebd0, 13, 24, 1.4);
  frontFill.position.set(0, 1.1, 0);
  scene.add(keyLight, rimLight, frontFill);

  // Anchor placed directly over the circular vitrine platform in gaia-16
  const vitrineYawRad = (VEHICLE_VITRINE_ANCHOR.yawDeg * Math.PI) / 180;
  const anchorRoot = new Group();
  anchorRoot.position.set(
    VEHICLE_VITRINE_ANCHOR.distance * Math.sin(vitrineYawRad),
    VEHICLE_VITRINE_ANCHOR.floorY,
    -VEHICLE_VITRINE_ANCHOR.distance * Math.cos(vitrineYawRad),
  );
  scene.add(anchorRoot);

  // Soft contact shadow + 4 wheel contact shadows sitting on the vitrine circle
  const shadowTex = createContactShadowTexture();
  const shadowGeo = new PlaneGeometry(2.85, 5.35);
  const shadowMat = new MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.92,
  });
  const shadowMesh = new Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.008;

  const wheelShadowGeo = new PlaneGeometry(0.72, 1.12);
  const wheelShadowMat = new MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.96,
  });

  // Rotatable vehicle pivot inside the vitrine (always flush with vitrine floor when !isolated)
  const carPivot = new Group();
  carPivot.rotation.order = 'YXZ';
  carPivot.rotation.y = VEHICLE_VITRINE_ANCHOR.initialCarYaw;
  anchorRoot.add(carPivot);

  const groundShadowsGroup = new Group();
  groundShadowsGroup.add(shadowMesh);
  carPivot.add(groundShadowsGroup);

  const wheelShadowCoords: ReadonlyArray<[number, number, number, number]> = [
    [-0.833, -1.474, -0.712, -0.663],
    [0.833, -1.474, 0.712, -0.663],
    [-0.833, 1.474, -0.712, 0.663],
    [0.833, 1.474, 0.712, 0.663],
  ];
  const wheelShadows: WheelShadowEntry[] = wheelShadowCoords.map(([ox, oz, dx, dz]) => {
    const mesh = new Mesh(wheelShadowGeo, wheelShadowMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(ox, 0.012, oz);
    groundShadowsGroup.add(mesh);
    return { mesh, originX: ox, originZ: oz, deltaX: dx, deltaZ: dz };
  });

  const carOffsetGroup = new Group();
  carPivot.add(carOffsetGroup);

  const guideLineGeo = new BufferGeometry();
  const guideLineMat = new LineBasicMaterial({
    color: 0x7af5ff,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const guideLinesMesh = new LineSegments(guideLineGeo, guideLineMat);
  guideLinesMesh.visible = false;
  carOffsetGroup.add(guideLinesMesh);

  let modelRoot: Group | null = null;
  let explodableNodes: ExplodableNode[] = [];
  let guideSegments: GuideSegmentSpec[] = [];
  let guideLinePositions: Float32Array | null = null;
  let loading = false;
  let ready = false;
  let loadError: string | null = null;
  let activeScene = false;
  let transitioning = false;
  let interactive = false;

  let explodeAmount = 0;
  let explodeAnim: { start: number; dur: number; from: number; to: number } | null = null;
  let selectedPart: VehiclePartId | null = null;
  let selectedLabel: string | null = null;
  let autoSpin = false;
  let showGuides = true;

  let carYaw = VEHICLE_VITRINE_ANCHOR.initialCarYaw;
  let carZoom = 1;
  let hoveredVitrine = false;
  let hoveredPart: VehiclePartId | null = null;

  let lastW = 0;
  let lastH = 0;
  let syncedCam: PanoramaCameraState | null = null;
  let rafId = 0;
  let lastFrameMs = performance.now();
  let disposed = false;

  const raycaster = new Raycaster();
  const pointerNdc = new Vector2();
  const tmpBox = new Box3();
  const tmpCenter = new Vector3();
  const tmpSize = new Vector3();

  function emitState() {
    onStateChange({
      loading,
      ready,
      error: loadError,
      interactive,
      explodeAmount,
      animatingExplode: Boolean(explodeAnim),
      selectedPart,
      selectedLabel,
      autoSpin,
      showGuides,
    });
  }

  function loadModelOnce() {
    if (ready || loading) return;
    loading = true;
    loadError = null;
    emitState();

    const loader = new GLTFLoader();
    loader.load(
      VEHICLE_MODEL_URL,
      (gltf) => {
        if (disposed) return;
        const root = gltf.scene;
        const nodes: ExplodableNode[] = [];
        const segments: GuideSegmentSpec[] = [];

        root.traverse((obj) => {
          const extras = obj.userData as {
            grupo?: string;
            origen?: [number, number, number];
            recorrido?: [number, number, number];
          };
          if (!extras?.grupo) return;
          const grp = extras.grupo;
          if (grp !== 'guides' && !isVehiclePartId(grp)) return;

          const origin = Array.isArray(extras.origen)
            ? new Vector3(extras.origen[0], extras.origen[1], extras.origen[2])
            : obj.position.clone();
          const delta = Array.isArray(extras.recorrido)
            ? new Vector3(extras.recorrido[0], extras.recorrido[1], extras.recorrido[2])
            : new Vector3();

          const materials: MeshStandardMaterial[] = [];
          const guideMaterials: MeshBasicMaterial[] = [];
          const baseEmissive: Color[] = [];
          const baseEmissiveIntensity: number[] = [];
          const baseOpacity: number[] = [];
          const baseTransparent: boolean[] = [];

          obj.traverse((child) => {
            if (child instanceof Mesh) {
              child.userData.vehicleGroup = grp;
              child.userData.vehicleLabel = obj.name || grp;
              if (grp === 'guides') {
                const posAttr = child.geometry.getAttribute('position');
                if (posAttr && posAttr.count >= 2) {
                  let minX = Infinity, minY = Infinity, minZ = Infinity;
                  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
                  for (let i = 0; i < posAttr.count; i++) {
                    const vx = posAttr.getX(i);
                    const vy = posAttr.getY(i);
                    const vz = posAttr.getZ(i);
                    if (vx < minX) minX = vx;
                    if (vy < minY) minY = vy;
                    if (vz < minZ) minZ = vz;
                    if (vx > maxX) maxX = vx;
                    if (vy > maxY) maxY = vy;
                    if (vz > maxZ) maxZ = vz;
                  }
                  // Pick the two endpoints furthest apart along the guide cylinder
                  let ax = minX, ay = minY, az = minZ;
                  let bx = maxX, by = maxY, bz = maxZ;
                  const sx = maxX - minX, sy = maxY - minY, sz = maxZ - minZ;
                  if (sx < 0.02) { ax = bx = (minX + maxX) * 0.5; }
                  if (sy < 0.02) { ay = by = (minY + maxY) * 0.5; }
                  if (sz < 0.02) { az = bz = (minZ + maxZ) * 0.5; }
                  // Match actual mesh polarity by picking vertices closest to min/max extremes
                  let bestLo = new Vector3(ax, ay, az);
                  let bestHi = new Vector3(bx, by, bz);
                  let bestDist = -1;
                  const first = new Vector3(posAttr.getX(0), posAttr.getY(0), posAttr.getZ(0));
                  for (let i = 1; i < posAttr.count; i++) {
                    const cand = new Vector3(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
                    const d = cand.distanceToSquared(first);
                    if (d > bestDist) {
                      bestDist = d;
                      bestHi = cand;
                    }
                  }
                  bestDist = -1;
                  for (let i = 0; i < posAttr.count; i++) {
                    const cand = new Vector3(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
                    const d = cand.distanceToSquared(bestHi);
                    if (d > bestDist) {
                      bestDist = d;
                      bestLo = cand;
                    }
                  }
                  segments.push({
                    origin: origin.clone(),
                    startLocal: bestLo,
                    endLocal: bestHi,
                  });
                }
                const gMat = new MeshBasicMaterial({
                  color: 0x7af5ff,
                  transparent: true,
                  opacity: 0.9,
                  depthWrite: false,
                });
                child.material = gMat;
                guideMaterials.push(gMat);
                return;
              }

              const rawMats = Array.isArray(child.material) ? child.material : [child.material];
              const clonedMats = rawMats.map((m: Material) => m.clone());
              child.material = Array.isArray(child.material) ? clonedMats : clonedMats[0];
              for (const m of clonedMats) {
                if (m instanceof MeshStandardMaterial) {
                  m.envMapIntensity = Math.max(m.envMapIntensity ?? 1, 1.15);
                  materials.push(m);
                  baseEmissive.push(m.emissive.clone());
                  baseEmissiveIntensity.push(m.emissiveIntensity);
                  baseOpacity.push(m.opacity);
                  baseTransparent.push(m.transparent);
                }
              }
            }
          });

          nodes.push({
            object: obj,
            group: grp,
            label: obj.name || grp,
            origin,
            delta,
            materials,
            guideMaterials,
            baseEmissive,
            baseEmissiveIntensity,
            baseOpacity,
            baseTransparent,
          });
        });

        modelRoot = root;
        explodableNodes = nodes;
        guideSegments = segments;
        if (segments.length > 0) {
          guideLinePositions = new Float32Array(segments.length * 6);
          guideLineGeo.setAttribute('position', new Float32BufferAttribute(guideLinePositions, 3));
        }
        carOffsetGroup.add(root);
        loading = false;
        ready = true;
        applyExplodeAndSelection();
        emitState();
        renderFrame();
      },
      undefined,
      () => {
        if (disposed) return;
        loading = false;
        loadError = 'No se pudo cargar el modelo 3D del Gaia GT.';
        emitState();
      },
    );
  }

  function applyExplodeAndSelection() {
    if (!modelRoot) return;
    const amt = clamp(explodeAmount, 0, 1);

    const guidesVisible = showGuides && amt > 0.01;
    const guideOpacity = selectedPart ? 0.32 : 0.88;

    for (const node of explodableNodes) {
      if (node.group === 'guides') {
        node.object.visible = guidesVisible;
        if (guidesVisible) {
          node.object.position.copy(node.origin);
          node.object.scale.setScalar(amt);
          for (const gm of node.guideMaterials) {
            gm.opacity = guideOpacity;
          }
        }
        continue;
      }

      const isSelected = selectedPart === node.group;
      const isHovered = interactive && hoveredPart === node.group && !selectedPart;
      node.object.visible = true;

      node.object.position.set(
        node.origin.x + node.delta.x * amt,
        node.origin.y + node.delta.y * amt,
        node.origin.z + node.delta.z * amt,
      );

      for (let i = 0; i < node.materials.length; i++) {
        const mat = node.materials[i];
        if (selectedPart) {
          if (isSelected) {
            mat.emissive.copy(node.baseEmissive[i]).lerp(HIGHLIGHT_EMISSIVE, 0.28);
            mat.emissiveIntensity = Math.max(node.baseEmissiveIntensity[i], 0.45);
            mat.opacity = node.baseOpacity[i];
            mat.transparent = node.baseTransparent[i];
          } else {
            mat.emissive.copy(node.baseEmissive[i]);
            mat.emissiveIntensity = node.baseEmissiveIntensity[i] * 0.2;
            mat.transparent = true;
            mat.opacity = Math.min(node.baseOpacity[i], 0.22);
          }
        } else if (isHovered || (!interactive && hoveredVitrine)) {
          mat.emissive.copy(node.baseEmissive[i]).lerp(HIGHLIGHT_EMISSIVE, 0.14);
          mat.emissiveIntensity = Math.max(node.baseEmissiveIntensity[i], 0.24);
          mat.opacity = node.baseOpacity[i];
          mat.transparent = node.baseTransparent[i];
        } else {
          mat.emissive.copy(node.baseEmissive[i]);
          mat.emissiveIntensity = node.baseEmissiveIntensity[i];
          mat.opacity = node.baseOpacity[i];
          mat.transparent = node.baseTransparent[i];
        }
      }
    }

    // Crisp 1px WebGL guide lines connecting exploded parts
    guideLinesMesh.visible = guidesVisible && Boolean(guideLinePositions);
    if (guideLinesMesh.visible && guideLinePositions) {
      guideLineMat.opacity = guideOpacity;
      for (let i = 0; i < guideSegments.length; i++) {
        const seg = guideSegments[i];
        const idx = i * 6;
        guideLinePositions[idx] = seg.origin.x + seg.startLocal.x * amt;
        guideLinePositions[idx + 1] = seg.origin.y + seg.startLocal.y * amt;
        guideLinePositions[idx + 2] = seg.origin.z + seg.startLocal.z * amt;
        guideLinePositions[idx + 3] = seg.origin.x + seg.endLocal.x * amt;
        guideLinePositions[idx + 4] = seg.origin.y + seg.endLocal.y * amt;
        guideLinePositions[idx + 5] = seg.origin.z + seg.endLocal.z * amt;
      }
      guideLineGeo.attributes.position.needsUpdate = true;
      guideLineGeo.computeBoundingSphere();
    }

    // Scale and keep tires flush with the vitrine floor (never penetrating the ground)
    const baseScale =
      VEHICLE_VITRINE_ANCHOR.assembledScale +
      (VEHICLE_VITRINE_ANCHOR.explodedScale - VEHICLE_VITRINE_ANCHOR.assembledScale) * amt;
    const finalScale = baseScale * carZoom;
    carPivot.scale.setScalar(finalScale);
    carOffsetGroup.position.set(0, 0, 0);
    carPivot.rotation.set(0, carYaw, 0, 'YXZ');

    groundShadowsGroup.visible = true;
    shadowMat.opacity = 0.88 - 0.45 * amt;
    shadowMesh.scale.set(1 + 0.18 * amt, 1 + 0.22 * amt, 1);
    wheelShadowMat.opacity = 0.94 - 0.18 * amt;
    for (const ws of wheelShadows) {
      ws.mesh.position.set(
        ws.originX + ws.deltaX * amt,
        0.012,
        ws.originZ + ws.deltaZ * amt,
      );
    }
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
  }

  function hitTestPart(clientX: number, clientY: number): {
    group: VehiclePartId;
    label: string;
  } | null {
    if (!ready || !modelRoot || stageEl.hidden || transitioning) return null;
    const rect = viewerContainer.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObject(modelRoot, true);
    for (const hit of hits) {
      const grp = hit.object.userData.vehicleGroup;
      if (isVehiclePartId(grp)) {
        const label =
          typeof hit.object.userData.vehicleLabel === 'string'
            ? hit.object.userData.vehicleLabel
            : VEHICLE_PART_BY_ID[grp].title;
        return { group: grp, label };
      }
    }
    return null;
  }

  function isIgnoredTarget(target: EventTarget | null): boolean {
    return target instanceof Element && Boolean(target.closest(UI_IGNORE_SELECTOR));
  }

  // Ambient vitrine click/hover listeners (when interactive === false)
  let vitrineDownId = -1;
  let vitrineDownX = 0;
  let vitrineDownY = 0;
  let vitrineDownType = 'mouse';

  viewerContainer.addEventListener(
    'pointerdown',
    (event) => {
      if (!activeScene || interactive || transitioning || event.button > 0) return;
      if (isIgnoredTarget(event.target)) return;
      if (!hitTestPart(event.clientX, event.clientY)) return;
      vitrineDownId = event.pointerId;
      vitrineDownX = event.clientX;
      vitrineDownY = event.clientY;
      vitrineDownType = event.pointerType;
    },
    { passive: true, signal },
  );

  viewerContainer.addEventListener(
    'pointermove',
    (event) => {
      if (!activeScene || interactive || transitioning) {
        if (hoveredVitrine) {
          hoveredVitrine = false;
          viewerContainer.style.cursor = '';
          applyExplodeAndSelection();
          renderFrame();
        }
        return;
      }
      if (event.buttons !== 0 || isIgnoredTarget(event.target)) {
        if (hoveredVitrine) {
          hoveredVitrine = false;
          viewerContainer.style.cursor = '';
          applyExplodeAndSelection();
          renderFrame();
        }
        return;
      }
      const hit = Boolean(hitTestPart(event.clientX, event.clientY));
      if (hit !== hoveredVitrine) {
        hoveredVitrine = hit;
        viewerContainer.style.cursor = hit ? 'pointer' : '';
        applyExplodeAndSelection();
        renderFrame();
      }
    },
    { passive: true, signal },
  );

  viewerContainer.addEventListener(
    'pointerup',
    (event) => {
      if (event.pointerId !== vitrineDownId) return;
      vitrineDownId = -1;
      if (!activeScene || interactive || transitioning) return;
      const slop = getVrPointerSlopPx(vitrineDownType === 'touch' ? TOUCH_SLOP_PX : MOUSE_SLOP_PX);
      if (Math.hypot(event.clientX - vitrineDownX, event.clientY - vitrineDownY) > slop) return;
      if (isIgnoredTarget(event.target)) return;
      if (hitTestPart(event.clientX, event.clientY)) {
        onActivate();
      }
    },
    { passive: true, signal },
  );

  // Interactive 3D orbit / zoom / pick listeners on canvas (when interactive === true)
  const pointers = new Map<number, PointerEvent>();
  let tapStart: { x: number; y: number; type: string } | null = null;

  const pinchDist = () => {
    const [a, b] = Array.from(pointers.values());
    if (!a || !b) return 1;
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1;
  };

  renderer.domElement.addEventListener(
    'pointerdown',
    (event) => {
      if (!interactive) return;
      event.stopPropagation();
      autoSpin = false;
      renderer.domElement.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, event);
      tapStart =
        pointers.size === 1
          ? { x: event.clientX, y: event.clientY, type: event.pointerType }
          : null;
      emitState();
    },
    { signal },
  );

  renderer.domElement.addEventListener(
    'pointermove',
    (event) => {
      if (!interactive) return;
      if (!pointers.has(event.pointerId)) {
        const hit = hitTestPart(event.clientX, event.clientY);
        const nextHover = hit?.group ?? null;
        if (nextHover !== hoveredPart) {
          hoveredPart = nextHover;
          renderer.domElement.style.cursor = nextHover ? 'pointer' : 'grab';
          applyExplodeAndSelection();
          renderFrame();
        }
        return;
      }

      event.stopPropagation();
      const prev = pointers.get(event.pointerId)!;
      const prevPinch = pointers.size === 2 ? pinchDist() : 1;
      pointers.set(event.pointerId, event);

      if (tapStart) {
        const slop = tapStart.type === 'touch' ? TOUCH_SLOP_PX : MOUSE_SLOP_PX;
        if (Math.hypot(event.clientX - tapStart.x, event.clientY - tapStart.y) > slop) {
          tapStart = null;
        }
      }

      if (pointers.size === 2) {
        carZoom = clamp(carZoom * (pinchDist() / prevPinch), 0.72, 1.85);
      } else if (!tapStart) {
        carYaw += (event.clientX - prev.clientX) * 0.0085;
      }

      applyExplodeAndSelection();
      renderFrame();
    },
    { signal },
  );

  renderer.domElement.addEventListener(
    'pointerup',
    (event) => {
      if (!interactive) return;
      event.stopPropagation();
      pointers.delete(event.pointerId);
      if (tapStart && event.button === 0) {
        const hit = hitTestPart(event.clientX, event.clientY);
        if (hit) {
          selectPart(hit.group, true, hit.label);
        } else if (selectedPart) {
          selectPart(null, false);
        }
      }
      tapStart = null;
    },
    { signal },
  );

  renderer.domElement.addEventListener(
    'pointercancel',
    (event) => {
      pointers.delete(event.pointerId);
      tapStart = null;
    },
    { signal },
  );

  renderer.domElement.addEventListener(
    'wheel',
    (event) => {
      if (!interactive) return;
      event.preventDefault();
      event.stopPropagation();
      carZoom = clamp(carZoom * Math.exp(-event.deltaY * 0.0012), 0.72, 1.85);
      applyExplodeAndSelection();
      renderFrame();
    },
    { passive: false, signal },
  );

  function selectPart(partId: VehiclePartId | null, narrate = true, customLabel?: string) {
    if (partId === null) {
      selectedPart = null;
      selectedLabel = null;
      applyExplodeAndSelection();
      emitState();
      renderFrame();
      return;
    }

    const changed = selectedPart !== partId;
    selectedPart = partId;
    selectedLabel = customLabel ?? VEHICLE_PART_BY_ID[partId].title;
    applyExplodeAndSelection();
    emitState();
    renderFrame();

    if (narrate && changed) {
      const spec = VEHICLE_PART_BY_ID[partId];
      onNarrationCue?.({ text: spec.narration, audioSrc: spec.audioSrc });
    }
  }

  function startLoop() {
    if (rafId) return;
    lastFrameMs = performance.now();
    const tick = (now: number) => {
      if (disposed || !activeScene) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, (now - lastFrameMs) / 1000);
      lastFrameMs = now;
      let dirty = false;

      if (explodeAnim) {
        const rawT = (now - explodeAnim.start) / explodeAnim.dur;
        const t = smoothstep(rawT);
        explodeAmount = explodeAnim.from + (explodeAnim.to - explodeAnim.from) * t;
        if (rawT >= 1) {
          explodeAmount = explodeAnim.to;
          explodeAnim = null;
        }
        dirty = true;
        emitState();
      }

      if (autoSpin && interactive) {
        carYaw += dt * 0.42;
        dirty = true;
      }

      if (dirty) {
        applyExplodeAndSelection();
        renderFrame();
      }

      if (explodeAnim || (autoSpin && interactive)) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };
    rafId = requestAnimationFrame(tick);
  }

  const unsubscribeRender = panorama.onRender(() => {
    renderFrame(true);
  });

  return {
    setActiveScene(active) {
      activeScene = active;
      stageEl.hidden = !active;
      stageEl.style.opacity = '';
      if (!active) {
        interactive = false;
        stageEl.dataset.interactive = 'false';
        hoveredVitrine = false;
        hoveredPart = null;
        viewerContainer.style.cursor = '';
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
      hoveredPart = null;
      viewerContainer.style.cursor = '';
      renderer.domElement.style.cursor = value ? 'grab' : '';
      if (!value) {
        autoSpin = false;
        explodeAnim = null;
        explodeAmount = 0;
        selectedPart = null;
        selectedLabel = null;
        carYaw = VEHICLE_VITRINE_ANCHOR.initialCarYaw;
        carZoom = 1;
      }
      applyExplodeAndSelection();
      emitState();
      renderFrame();
    },

    toggleExplode() {
      if (!ready) return;
      if (explodeAnim) {
        explodeAnim = null;
        emitState();
        return;
      }
      const to = explodeAmount >= 0.5 ? 0 : 1;
      explodeAnim = {
        start: performance.now(),
        dur: Math.max(520, 1900 * Math.abs(explodeAmount - to)),
        from: explodeAmount,
        to,
      };
      onNarrationCue?.(to === 1 ? VEHICLE_NARRATION.exploded : VEHICLE_NARRATION.assembled);
      emitState();
      startLoop();
    },

    setExplodeAmount(value) {
      explodeAnim = null;
      explodeAmount = clamp(value, 0, 1);
      applyExplodeAndSelection();
      emitState();
      renderFrame();
    },

    selectPart(partId, narrate = true) {
      selectPart(partId, narrate);
    },

    toggleAutoSpin() {
      autoSpin = !autoSpin;
      emitState();
      if (autoSpin) startLoop();
    },

    toggleGuides() {
      showGuides = !showGuides;
      applyExplodeAndSelection();
      emitState();
      renderFrame();
    },

    resetView() {
      autoSpin = false;
      explodeAnim = null;
      explodeAmount = 0;
      selectedPart = null;
      selectedLabel = null;
      carYaw = VEHICLE_VITRINE_ANCHOR.initialCarYaw;
      carZoom = 1;
      applyExplodeAndSelection();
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
      shadowGeo.dispose();
      shadowMat.dispose();
      wheelShadowGeo.dispose();
      wheelShadowMat.dispose();
      guideLineGeo.dispose();
      guideLineMat.dispose();
      shadowTex.dispose();
      studioEnv.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      stageEl.remove();
    },
  };
}
