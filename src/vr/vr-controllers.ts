import {
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Raycaster,
  RingGeometry,
  SphereGeometry,
  Vector2,
  Vector3,
  type Camera,
  type Intersection,
  type Object3D,
  type WebGLRenderer,
} from 'three';
import { getVrPointerSlopPx } from './vr-capabilities';

export interface VrInteractiveTarget {
  id: string;
  object: Object3D;
  isPanel?: boolean;
  panelWidthM?: number;
  panelHeightM?: number;
  canInteractAt?: (uv: Vector2 | null, point: Vector3) => boolean;
  onHover?: (uv: Vector2 | null, point: Vector3 | null) => void;
  onPointerDown?: (uv: Vector2 | null, point: Vector3) => boolean;
  onPointerDrag?: (uv: Vector2 | null, point: Vector3 | null) => void;
  onPointerUp?: () => void;
  onSelect: (uv: Vector2 | null, point: Vector3) => void;
}

export interface VrStereoCameras {
  enabled: boolean;
  leftCam: Camera;
  rightCam: Camera;
}

export interface VrControllersCallbacks {
  isActive: () => boolean;
  getTargets: () => readonly VrInteractiveTarget[];
  getStereoCameras?: () => VrStereoCameras;
  onSelectMiss?: () => void;
  onSnapTurn: (deltaRad: number) => void;
  onScroll: (deltaPx: number) => void;
  onSummonMenu: () => void;
}

interface ControllerSlot {
  index: number;
  raySpace: Group;
  wandGroup: Group;
  triggerCap: Mesh;
  laserLine: Line;
  laserPositions: Float32BufferAttribute;
  laserMat: LineBasicMaterial;
  reticle: Mesh;
  inputSource: XRInputSource | null;
  selecting: boolean;
  hoveredTargetId: string | null;
  capturedTarget: VrInteractiveTarget | null;
  pokeCapturedTarget: VrInteractiveTarget | null;
  suppressNextSelect: boolean;
  pokeLatch: boolean;
  menuBtnLatch: boolean;
}

const DEFAULT_RAY_LEN = 7.5;
const SNAP_TURN_RAD = (32 * Math.PI) / 180;
const SNAP_COOLDOWN_MS = 290;
const POKE_ACTIVATE_DIST_M = 0.065;
const POKE_RELEASE_DIST_M = 0.11;
const MOUSE_CLICK_SLOP_PX = 10;
const POINTER_LOCK_CLICK_SLOP_PX = 42;
const TOUCH_CLICK_SLOP_PX = 26;
const XR_SELECT_GUARD_MS = 380;
const UI_INTERACTIVE_SELECTOR =
  'button, input, select, textarea, a, label, summary, [role="button"], [role="slider"], [role="tab"], [contenteditable="true"]';

export function createVrControllers(
  renderer: WebGLRenderer,
  playerRig: Group,
  camera: Camera,
  domSurface: HTMLElement,
  callbacks: VrControllersCallbacks,
) {
  const raycaster = new Raycaster();
  raycaster.near = 0.03;
  raycaster.far = 30;

  const tempMatrix = new Matrix4();
  const tempOrigin = new Vector3();
  const tempDir = new Vector3();
  const tempQuat = new Quaternion();
  const tempLocal = new Vector3();
  const tempLocalEnd = new Vector3();
  const tempWorldHit = new Vector3();
  const tempUv = new Vector2();
  const pointerNdc = new Vector2(0, 0);
  const clickNdc = new Vector2(0, 0);

  let hasPointerMoved = false;
  let hasMouseMoved = false;
  let anyTrackedControllerActive = false;
  let lastSnapTime = 0;
  let lastPointerSelectAt = 0;
  let lastPointerUpHandledAt = 0;
  let lastXrSelectStartAt = -10000;
  let lastXrSelectAt = -10000;
  let gazeDwellTargetId: string | null = null;
  let gazeDwellElapsed = 0;
  let boundSession: XRSession | null = null;
  let activePointerSurface: HTMLElement | null = null;

  const gazeReticle = new Mesh(
    new RingGeometry(0.011, 0.017, 24),
    new MeshBasicMaterial({
      color: 0x7ee6ff,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
      depthWrite: false,
    }),
  );
  gazeReticle.position.set(0, 0, -1.15);
  gazeReticle.renderOrder = 950;
  gazeReticle.visible = false;
  camera.add(gazeReticle);

  function pulseHaptics(source: XRInputSource | null, intensity = 0.45, durationMs = 28) {
    const actuators = (
      source?.gamepad as (Gamepad & {
        hapticActuators?: Array<{ pulse?: (v: number, d: number) => Promise<boolean> | void }>;
      }) | undefined
    )?.hapticActuators;
    const actuator = actuators?.[0];
    if (actuator && typeof actuator.pulse === 'function') {
      try {
        void actuator.pulse(intensity, durationMs);
      } catch {
        // Ignore unsupported haptic implementations
      }
    }
  }

  function isRayCapableSource(src: XRInputSource | null): boolean {
    if (!src) return false;
    return (
      src.targetRayMode === 'tracked-pointer' ||
      src.targetRayMode === 'transient-pointer'
    );
  }

  function resolveHitTarget(
    targets: readonly VrInteractiveTarget[],
    intersections: Intersection[],
  ): { target: VrInteractiveTarget; intersection: Intersection; uv: Vector2 | null } | null {
    for (const hit of intersections) {
      for (const candidate of targets) {
        if (!candidate.object.visible) continue;
        let cur: Object3D | null = hit.object;
        while (cur) {
          if (cur === candidate.object) {
            const uv = hit.uv ? hit.uv.clone() : null;
            if (candidate.canInteractAt && !candidate.canInteractAt(uv, hit.point)) {
              break;
            }
            return {
              target: candidate,
              intersection: hit,
              uv,
            };
          }
          cur = cur.parent;
        }
      }
    }
    return null;
  }

  function intersectTargetsWithCurrentRay(targets: readonly VrInteractiveTarget[]) {
    const objects: Object3D[] = [];
    for (const t of targets) {
      if (t.object.visible) {
        t.object.updateMatrixWorld(true);
        objects.push(t.object);
      }
    }
    if (!objects.length) return null;
    const hits = raycaster.intersectObjects(objects, true);
    return resolveHitTarget(targets, hits);
  }

  function projectCurrentRayOntoPanelUv(
    target: VrInteractiveTarget,
    outUv: Vector2,
    outWorldPoint: Vector3,
  ): boolean {
    if (!target.isPanel || !target.panelWidthM || !target.panelHeightM || !target.object.visible) {
      return false;
    }
    target.object.updateMatrixWorld(true);
    tempLocal.copy(raycaster.ray.origin);
    tempLocalEnd.copy(raycaster.ray.origin).add(raycaster.ray.direction);
    target.object.worldToLocal(tempLocal);
    target.object.worldToLocal(tempLocalEnd);
    const dz = tempLocalEnd.z - tempLocal.z;
    if (Math.abs(dz) < 1e-6) return false;
    const t = -tempLocal.z / dz;
    if (t < 0) return false;
    const lx = tempLocal.x + (tempLocalEnd.x - tempLocal.x) * t;
    const ly = tempLocal.y + (tempLocalEnd.y - tempLocal.y) * t;
    outUv.set(lx / target.panelWidthM + 0.5, ly / target.panelHeightM + 0.5);
    outWorldPoint.set(lx, ly, 0);
    target.object.localToWorld(outWorldPoint);
    return true;
  }

  function syncXrCameraWorldMatrix(cam: Camera) {
    playerRig.updateMatrixWorld(true);
    if (cam.parent === null) {
      cam.matrixWorld.multiplyMatrices(playerRig.matrixWorld, cam.matrix);
    } else {
      cam.updateMatrixWorld(true);
    }
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }

  function castFromRayObject(
    rayObject: Object3D,
    targets: readonly VrInteractiveTarget[],
  ) {
    playerRig.updateMatrixWorld(true);
    rayObject.updateMatrixWorld(true);
    tempMatrix.identity().extractRotation(rayObject.matrixWorld);
    tempOrigin.setFromMatrixPosition(rayObject.matrixWorld);
    tempDir.set(0, 0, -1).applyMatrix4(tempMatrix).normalize();

    raycaster.set(tempOrigin, tempDir);
    return intersectTargetsWithCurrentRay(targets);
  }

  function castFromCenterGaze(targets: readonly VrInteractiveTarget[]) {
    if (renderer.xr.isPresenting) {
      const xrCam = renderer.xr.getCamera() as Camera & { cameras?: Camera[] };
      const primaryCam = xrCam.cameras && xrCam.cameras.length > 0 ? xrCam.cameras[0] : xrCam;
      syncXrCameraWorldMatrix(primaryCam);
      tempOrigin.setFromMatrixPosition(primaryCam.matrixWorld);
      tempMatrix.identity().extractRotation(primaryCam.matrixWorld);
      tempDir.set(0, 0, -1).applyMatrix4(tempMatrix).normalize();
      raycaster.set(tempOrigin, tempDir);
      return intersectTargetsWithCurrentRay(targets);
    }
    camera.updateMatrixWorld(true);
    camera.getWorldPosition(tempOrigin);
    camera.getWorldDirection(tempDir);
    raycaster.set(tempOrigin, tempDir);
    return intersectTargetsWithCurrentRay(targets);
  }

  function buildControllerSlot(index: number): ControllerSlot {
    const raySpace = renderer.xr.getController(index);
    playerRig.add(raySpace);

    const wandGroup = new Group();
    const bodyGeo = new CylinderGeometry(0.013, 0.017, 0.125, 14);
    bodyGeo.rotateX(Math.PI / 2);
    const bodyMesh = new Mesh(
      bodyGeo,
      new MeshBasicMaterial({ color: 0x10275e }),
    );
    bodyMesh.position.z = 0.055;

    const ringGeo = new RingGeometry(0.015, 0.02, 20);
    const ringMesh = new Mesh(
      ringGeo,
      new MeshBasicMaterial({ color: 0x5ad4ff, side: 2 }),
    );
    ringMesh.position.z = -0.008;

    const triggerCap = new Mesh(
      new SphereGeometry(0.008, 10, 10),
      new MeshBasicMaterial({ color: 0xff6b5e }),
    );
    triggerCap.position.set(0, -0.006, 0.012);

    wandGroup.add(bodyMesh, ringMesh, triggerCap);
    wandGroup.visible = false;
    raySpace.add(wandGroup);

    const positions = new Float32BufferAttribute([0, 0, 0, 0, 0, -DEFAULT_RAY_LEN], 3);
    const lineGeo = new BufferGeometry();
    lineGeo.setAttribute('position', positions);
    const laserMat = new LineBasicMaterial({
      color: 0x62dcff,
      transparent: true,
      opacity: 0.78,
    });
    const laserLine = new Line(lineGeo, laserMat);
    laserLine.frustumCulled = false;
    laserLine.visible = false;
    raySpace.add(laserLine);

    const reticle = new Mesh(
      new RingGeometry(0.016, 0.026, 24),
      new MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.94,
        side: 2,
        depthTest: false,
      }),
    );
    reticle.renderOrder = 920;
    reticle.visible = false;
    playerRig.parent?.add(reticle);

    const slot: ControllerSlot = {
      index,
      raySpace,
      wandGroup,
      triggerCap,
      laserLine,
      laserPositions: positions,
      laserMat,
      reticle,
      inputSource: null,
      selecting: false,
      hoveredTargetId: null,
      capturedTarget: null,
      pokeCapturedTarget: null,
      suppressNextSelect: false,
      pokeLatch: false,
      menuBtnLatch: false,
    };

    raySpace.addEventListener('connected', (event: { data?: XRInputSource }) => {
      const src = event.data ?? null;
      slot.inputSource = src;
      const isTracked = src?.targetRayMode === 'tracked-pointer';
      wandGroup.visible = Boolean(isTracked && !src?.hand);
      laserLine.visible = Boolean(isTracked);
      if (reticle.parent === null && playerRig.parent) {
        playerRig.parent.add(reticle);
      }
    });

    raySpace.addEventListener('disconnected', () => {
      if (slot.capturedTarget) {
        const rel = slot.capturedTarget;
        slot.capturedTarget = null;
        rel.onPointerUp?.();
      }
      if (slot.pokeCapturedTarget) {
        const rel = slot.pokeCapturedTarget;
        slot.pokeCapturedTarget = null;
        rel.onPointerUp?.();
      }
      slot.suppressNextSelect = false;
      slot.inputSource = null;
      slot.selecting = false;
      wandGroup.visible = false;
      laserLine.visible = false;
      reticle.visible = false;
    });

    raySpace.addEventListener('selectstart', (event: { data?: XRInputSource }) => {
      const src = slot.inputSource ?? event.data ?? null;
      if (!slot.inputSource && src) {
        slot.inputSource = src;
      }
      lastXrSelectStartAt = performance.now();
      slot.selecting = true;
      slot.triggerCap.scale.setScalar(1.35);
      slot.laserMat.color.setHex(0xff7f6e);
      const targets = callbacks.getTargets();
      const hit = isRayCapableSource(src)
        ? castFromRayObject(slot.raySpace, targets)
        : castFromCenterGaze(targets);
      if (hit?.target.onPointerDown?.(hit.uv, hit.intersection.point)) {
        slot.capturedTarget = hit.target;
        slot.suppressNextSelect = true;
        pulseHaptics(src, 0.35, 22);
      }
    });

    raySpace.addEventListener('selectend', () => {
      slot.selecting = false;
      slot.triggerCap.scale.setScalar(1);
      slot.laserMat.color.setHex(0x62dcff);
      if (slot.capturedTarget) {
        const rel = slot.capturedTarget;
        slot.capturedTarget = null;
        rel.onPointerUp?.();
      }
    });

    raySpace.addEventListener('select', (event: { data?: XRInputSource }) => {
      const src = slot.inputSource ?? event.data ?? null;
      if (!slot.inputSource && src) {
        slot.inputSource = src;
      }
      if (slot.suppressNextSelect) {
        slot.suppressNextSelect = false;
        lastXrSelectAt = performance.now();
        return;
      }
      const targets = callbacks.getTargets();
      const hit = isRayCapableSource(src)
        ? castFromRayObject(slot.raySpace, targets)
        : castFromCenterGaze(targets);
      if (hit) {
        lastXrSelectAt = performance.now();
        pulseHaptics(src, 0.6, 36);
        hit.target.onSelect(hit.uv, hit.intersection.point);
      } else {
        lastXrSelectAt = performance.now();
        callbacks.onSelectMiss?.();
      }
    });

    raySpace.addEventListener('squeezestart', () => {
      pulseHaptics(slot.inputSource, 0.4, 30);
      callbacks.onSummonMenu();
    });

    return slot;
  }

  // Support up to 4 WebXR input slots (e.g. left/right controllers + left/right tracked hands)
  const slots = [
    buildControllerSlot(0),
    buildControllerSlot(1),
    buildControllerSlot(2),
    buildControllerSlot(3),
  ];

  const onSessionSelect = (event: XRInputSourceEvent) => {
    if (performance.now() - lastXrSelectAt < 45) return;
    const src = event.inputSource;
    const matchedSlot = slots.find((s) => s.inputSource === src);
    if (matchedSlot?.suppressNextSelect) {
      matchedSlot.suppressNextSelect = false;
      lastXrSelectAt = performance.now();
      return;
    }
    const targets = callbacks.getTargets();
    const hit =
      matchedSlot && isRayCapableSource(src)
        ? castFromRayObject(matchedSlot.raySpace, targets)
        : castFromCenterGaze(targets);
    if (hit) {
      lastXrSelectAt = performance.now();
      pulseHaptics(src, 0.55, 32);
      hit.target.onSelect(hit.uv, hit.intersection.point);
    } else {
      lastXrSelectAt = performance.now();
      callbacks.onSelectMiss?.();
    }
  };

  function bindXrSession(session: XRSession | null) {
    if (boundSession) {
      boundSession.removeEventListener('select', onSessionSelect);
    }
    boundSession = session;
    if (boundSession) {
      boundSession.addEventListener('select', onSessionSelect);
    }
  }

  function checkDirectPoke(
    slot: ControllerSlot,
    targets: readonly VrInteractiveTarget[],
  ): boolean {
    if (!isRayCapableSource(slot.inputSource)) return false;
    slot.raySpace.updateMatrixWorld(true);
    slot.raySpace.getWorldPosition(tempOrigin);

    for (const target of targets) {
      if (!target.isPanel || !target.panelWidthM || !target.panelHeightM || !target.object.visible) {
        continue;
      }
      target.object.updateMatrixWorld(true);
      tempLocal.copy(tempOrigin);
      target.object.worldToLocal(tempLocal);

      const halfW = target.panelWidthM * 0.5;
      const halfH = target.panelHeightM * 0.5;
      const insideBounds =
        Math.abs(tempLocal.x) <= halfW && Math.abs(tempLocal.y) <= halfH;
      const absZ = Math.abs(tempLocal.z);

      if (insideBounds && absZ <= POKE_RELEASE_DIST_M) {
        tempUv.set(tempLocal.x / target.panelWidthM + 0.5, tempLocal.y / target.panelHeightM + 0.5);
        if (target.canInteractAt && !target.canInteractAt(tempUv, tempOrigin)) {
          continue;
        }
        target.onHover?.(tempUv, tempOrigin);
        if (!slot.pokeLatch && absZ <= POKE_ACTIVATE_DIST_M) {
          slot.pokeLatch = true;
          pulseHaptics(slot.inputSource, 0.65, 40);
          if (target.onPointerDown?.(tempUv, tempOrigin.clone())) {
            slot.pokeCapturedTarget = target;
          } else {
            target.onSelect(tempUv, tempOrigin.clone());
          }
        } else if (slot.pokeLatch && slot.pokeCapturedTarget === target) {
          target.onPointerDrag?.(tempUv, tempOrigin);
        }
        return true;
      }
    }

    if (slot.pokeCapturedTarget) {
      const rel = slot.pokeCapturedTarget;
      slot.pokeCapturedTarget = null;
      rel.onPointerUp?.();
    }
    if (slot.pokeLatch) {
      slot.pokeLatch = false;
    }
    return false;
  }

  function pollGamepad(slot: ControllerSlot, dtSec: number, nowMs: number) {
    const gp = slot.inputSource?.gamepad;
    if (!gp) return;

    const axX = Math.abs(gp.axes[2] ?? 0) > Math.abs(gp.axes[0] ?? 0) ? (gp.axes[2] ?? 0) : (gp.axes[0] ?? 0);
    const axY = Math.abs(gp.axes[3] ?? 0) > Math.abs(gp.axes[1] ?? 0) ? (gp.axes[3] ?? 0) : (gp.axes[1] ?? 0);

    if (Math.abs(axX) > 0.62 && nowMs - lastSnapTime > SNAP_COOLDOWN_MS) {
      lastSnapTime = nowMs;
      pulseHaptics(slot.inputSource, 0.25, 18);
      callbacks.onSnapTurn(axX > 0 ? SNAP_TURN_RAD : -SNAP_TURN_RAD);
    }

    if (Math.abs(axY) > 0.24) {
      callbacks.onScroll(axY * 520 * dtSec);
    }

    const summonPressed = Boolean(gp.buttons[5]?.pressed);
    if (summonPressed && !slot.menuBtnLatch) {
      slot.menuBtnLatch = true;
      pulseHaptics(slot.inputSource, 0.35, 24);
      callbacks.onSummonMenu();
    } else if (!summonPressed) {
      slot.menuBtnLatch = false;
    }
  }

  function isXrControllerBusy(nowMs = performance.now()): boolean {
    if (
      nowMs - lastXrSelectAt < XR_SELECT_GUARD_MS ||
      nowMs - lastXrSelectStartAt < XR_SELECT_GUARD_MS
    ) {
      return true;
    }
    // Check live physical XR trigger button state (buttons[0]) so real VR triggers never double-fire
    return slots.some((s) => Boolean(s.inputSource?.gamepad?.buttons[0]?.pressed));
  }

  function canUseDesktopPointer(pointerType?: string): boolean {
    if (!callbacks.isActive()) return false;
    // During an active WebXR session with controllers, only accept desktop mouse input
    if (renderer.xr.isPresenting && anyTrackedControllerActive && pointerType && pointerType !== 'mouse') {
      return false;
    }
    return true;
  }

  function resolvePointerSurfaceFromEvent(
    event: PointerEvent | MouseEvent | WheelEvent,
  ): HTMLElement | null {
    if (document.pointerLockElement) {
      return domSurface;
    }
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [event.target];
    let matchedCanvas: HTMLCanvasElement | null = null;
    let leafElement: Element | null = null;

    for (const node of path) {
      if (!(node instanceof Element)) continue;
      if (!leafElement) leafElement = node;
      if (node.matches(UI_INTERACTIVE_SELECTOR)) {
        return null;
      }
      if (node === domSurface) {
        return domSurface;
      }
      if (!matchedCanvas && node instanceof HTMLCanvasElement) {
        const r = node.getBoundingClientRect();
        if (r.width >= window.innerWidth * 0.45 && r.height >= window.innerHeight * 0.45) {
          matchedCanvas = node;
        }
      }
    }

    if (matchedCanvas) {
      return matchedCanvas;
    }

    // Support WebXR Emulator / DevUI full-viewport Shadow DOM overlay divs sitting above domSurface
    if (renderer.xr.isPresenting && leafElement) {
      const leafRect = leafElement.getBoundingClientRect();
      if (
        leafRect.width >= window.innerWidth * 0.45 &&
        leafRect.height >= window.innerHeight * 0.45
      ) {
        return domSurface;
      }
    }
    return null;
  }

  function isViewportPointerEvent(event: PointerEvent | MouseEvent | WheelEvent): boolean {
    const pointerType = 'pointerType' in event ? event.pointerType : 'mouse';
    if (!canUseDesktopPointer(pointerType) || isXrControllerBusy()) return false;
    if (document.pointerLockElement) return false;
    return resolvePointerSurfaceFromEvent(event) !== null;
  }

  function getActiveViewportRect(): DOMRect | null {
    const surface =
      activePointerSurface && activePointerSurface.isConnected ? activePointerSurface : domSurface;
    const rect = surface.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return rect;
    const fallback = domSurface.getBoundingClientRect();
    if (fallback.width > 0 && fallback.height > 0) return fallback;
    return null;
  }

  function configureRayFromScreenPoint(clientX: number, clientY: number, outNdc: Vector2): boolean {
    const rect = getActiveViewportRect();
    if (!rect) return false;

    if (renderer.xr.isPresenting) {
      type XrSubCamera = Camera & { viewport?: { x: number; y: number; z: number; w: number } };
      const xrCam = renderer.xr.getCamera() as Camera & { cameras?: XrSubCamera[] };
      const subCams = xrCam.cameras;
      if (subCams && subCams.length >= 2) {
        const leftEye = subCams[0];
        const rightEye = subCams[1];
        const vpL = leftEye.viewport;
        const vpR = rightEye.viewport;
        const isSideBySide = Boolean(
          vpL && vpR && vpL.z > 0 && vpR.z > 0 && vpR.x >= vpL.x + vpL.z * 0.5,
        );
        if (isSideBySide) {
          const halfW = rect.width * 0.5;
          const localX = clientX - rect.left;
          const isRightEye = localX >= halfW;
          const eyeX = isRightEye ? localX - halfW : localX;
          const eyeCam = isRightEye ? rightEye : leftEye;
          outNdc.set(
            (eyeX / Math.max(1, halfW)) * 2 - 1,
            -(((clientY - rect.top) / rect.height) * 2 - 1),
          );
          syncXrCameraWorldMatrix(eyeCam);
          raycaster.setFromCamera(outNdc, eyeCam);
          return true;
        }
      }
      const monoXrCam = subCams && subCams.length >= 1 ? subCams[0] : xrCam;
      outNdc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -(((clientY - rect.top) / rect.height) * 2 - 1),
      );
      syncXrCameraWorldMatrix(monoXrCam);
      raycaster.setFromCamera(outNdc, monoXrCam);
      return true;
    }

    const stereo = callbacks.getStereoCameras?.();
    if (stereo?.enabled) {
      const halfW = rect.width * 0.5;
      const localX = clientX - rect.left;
      const isRightEye = localX >= halfW;
      const eyeX = isRightEye ? localX - halfW : localX;
      const eyeCam = isRightEye ? stereo.rightCam : stereo.leftCam;
      outNdc.set(
        (eyeX / Math.max(1, halfW)) * 2 - 1,
        -(((clientY - rect.top) / rect.height) * 2 - 1),
      );
      eyeCam.updateMatrixWorld(true);
      raycaster.setFromCamera(outNdc, eyeCam);
      return true;
    }

    outNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -(((clientY - rect.top) / rect.height) * 2 - 1),
    );
    camera.updateMatrixWorld(true);
    raycaster.setFromCamera(outNdc, camera);
    return true;
  }

  function executePointerLockedSelect() {
    if (!canUseDesktopPointer('mouse') || isXrControllerBusy()) return;
    const targets = callbacks.getTargets();
    // Under Pointer Lock (e.g. Meta Immersive Web Emulator), mouse movement aims the emulated VR laser or head gaze
    const orderedSlots = [...slots].sort((a, b) => {
      const aRight = a.inputSource?.handedness === 'right' ? 1 : 0;
      const bRight = b.inputSource?.handedness === 'right' ? 1 : 0;
      return bRight - aRight;
    });
    for (const slot of orderedSlots) {
      if (!isRayCapableSource(slot.inputSource)) continue;
      const rayHit = castFromRayObject(slot.raySpace, targets);
      if (rayHit) {
        lastPointerSelectAt = performance.now();
        rayHit.target.onSelect(rayHit.uv, rayHit.intersection.point);
        return;
      }
    }
    const gazeHit = castFromCenterGaze(targets);
    lastPointerSelectAt = performance.now();
    if (gazeHit) {
      gazeHit.target.onSelect(gazeHit.uv, gazeHit.intersection.point);
    } else {
      callbacks.onSelectMiss?.();
    }
  }

  function executeScreenPointSelect(clientX: number, clientY: number, pointerType = 'mouse') {
    if (!canUseDesktopPointer(pointerType) || isXrControllerBusy()) return;
    if (!configureRayFromScreenPoint(clientX, clientY, clickNdc)) return;
    const targets = callbacks.getTargets();
    const hit = intersectTargetsWithCurrentRay(targets);
    lastPointerSelectAt = performance.now();
    if (hit) {
      hit.target.onSelect(hit.uv, hit.intersection.point);
    } else {
      callbacks.onSelectMiss?.();
    }
  }

  // Simulator / Touch / Desktop WebXR Emulator pointer support
  let lastClientX = 0;
  let lastClientY = 0;
  let simDownX = 0;
  let simDownY = 0;
  let hasActivePointerDown = false;
  let wasPointerLockedOnDown = false;
  let pointerLockMoveDist = 0;
  let isPointerDragging = false;
  let capturedPointerTarget: VrInteractiveTarget | null = null;

  function releaseCapturedPointerTarget() {
    if (!capturedPointerTarget) return;
    const rel = capturedPointerTarget;
    capturedPointerTarget = null;
    rel.onPointerUp?.();
  }

  function findLockedRayHit(targets: readonly VrInteractiveTarget[]) {
    const orderedSlots = [...slots].sort((a, b) => {
      const aRight = a.inputSource?.handedness === 'right' ? 1 : 0;
      const bRight = b.inputSource?.handedness === 'right' ? 1 : 0;
      return bRight - aRight;
    });
    for (const slot of orderedSlots) {
      if (!isRayCapableSource(slot.inputSource)) continue;
      const rayHit = castFromRayObject(slot.raySpace, targets);
      if (rayHit) return rayHit;
    }
    return castFromCenterGaze(targets);
  }

  function setLaserVisualPress(pressed: boolean) {
    for (const slot of slots) {
      if (!isRayCapableSource(slot.inputSource) || slot.selecting) continue;
      slot.triggerCap.scale.setScalar(pressed ? 1.35 : 1);
      slot.laserMat.color.setHex(pressed ? 0xff7f6e : 0x62dcff);
    }
  }

  function resetPointerState() {
    releaseCapturedPointerTarget();
    hasPointerMoved = false;
    hasMouseMoved = false;
    hasActivePointerDown = false;
    wasPointerLockedOnDown = false;
    pointerLockMoveDist = 0;
    isPointerDragging = false;
    activePointerSurface = null;
    gazeDwellTargetId = null;
    gazeDwellElapsed = 0;
    domSurface.style.cursor = '';
  }

  const onPointerMove = (e: PointerEvent) => {
    if (!canUseDesktopPointer(e.pointerType)) return;
    if (document.pointerLockElement) {
      if (hasActivePointerDown) {
        pointerLockMoveDist += Math.hypot(e.movementX || 0, e.movementY || 0);
        if (pointerLockMoveDist > POINTER_LOCK_CLICK_SLOP_PX) {
          isPointerDragging = true;
        }
      }
      return;
    }
    const surface = hasActivePointerDown
      ? (activePointerSurface ?? resolvePointerSurfaceFromEvent(e))
      : resolvePointerSurfaceFromEvent(e);
    if (!surface) return;
    activePointerSurface = surface;
    const rect = surface.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    hasPointerMoved = true;
    if (e.pointerType === 'mouse') {
      hasMouseMoved = true;
    }
    lastClientX = e.clientX;
    lastClientY = e.clientY;
    const slop =
      e.pointerType === 'mouse'
        ? getVrPointerSlopPx(MOUSE_CLICK_SLOP_PX)
        : TOUCH_CLICK_SLOP_PX;
    if (hasActivePointerDown && Math.hypot(e.clientX - simDownX, e.clientY - simDownY) > slop) {
      isPointerDragging = true;
    }
    pointerNdc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -(((e.clientY - rect.top) / rect.height) * 2 - 1),
    );
    if (capturedPointerTarget && configureRayFromScreenPoint(e.clientX, e.clientY, clickNdc)) {
      if (projectCurrentRayOntoPanelUv(capturedPointerTarget, tempUv, tempWorldHit)) {
        capturedPointerTarget.onPointerDrag?.(tempUv, tempWorldHit);
      }
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!canUseDesktopPointer(e.pointerType) || isXrControllerBusy()) return;
    const surface = resolvePointerSurfaceFromEvent(e);
    if (!surface) return;
    activePointerSurface = surface;
    hasActivePointerDown = true;
    wasPointerLockedOnDown = Boolean(document.pointerLockElement);
    pointerLockMoveDist = 0;
    isPointerDragging = false;
    if (!wasPointerLockedOnDown) {
      hasPointerMoved = true;
      if (e.pointerType === 'mouse') {
        hasMouseMoved = true;
      }
      simDownX = e.clientX;
      simDownY = e.clientY;
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      if (configureRayFromScreenPoint(e.clientX, e.clientY, clickNdc)) {
        const hit = intersectTargetsWithCurrentRay(callbacks.getTargets());
        if (hit?.target.onPointerDown?.(hit.uv, hit.intersection.point)) {
          capturedPointerTarget = hit.target;
        }
      }
    } else {
      setLaserVisualPress(true);
      const hit = findLockedRayHit(callbacks.getTargets());
      if (hit?.target.onPointerDown?.(hit.uv, hit.intersection.point)) {
        capturedPointerTarget = hit.target;
      }
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!hasActivePointerDown) return;
    const lockedClick = wasPointerLockedOnDown;
    const lockedDist = pointerLockMoveDist;
    const downX = simDownX;
    const downY = simDownY;
    const slop =
      e.pointerType === 'mouse'
        ? getVrPointerSlopPx(MOUSE_CLICK_SLOP_PX)
        : TOUCH_CLICK_SLOP_PX;
    const moved = lockedClick ? lockedDist : Math.hypot(e.clientX - downX, e.clientY - downY);
    const wasDragging =
      isPointerDragging || moved > (lockedClick ? POINTER_LOCK_CLICK_SLOP_PX : slop);
    const hadCapturedTarget = capturedPointerTarget !== null;

    releaseCapturedPointerTarget();
    hasActivePointerDown = false;
    wasPointerLockedOnDown = false;
    pointerLockMoveDist = 0;
    isPointerDragging = false;
    lastPointerUpHandledAt = performance.now();
    if (lockedClick) {
      setLaserVisualPress(false);
    }
    if (hadCapturedTarget) {
      lastPointerSelectAt = lastPointerUpHandledAt;
      return;
    }
    if (wasDragging) return;

    if (lockedClick) {
      executePointerLockedSelect();
    } else {
      // Use downX/downY if pointer lock engaged mid-click, otherwise current release point
      const pickX = document.pointerLockElement ? downX : e.clientX;
      const pickY = document.pointerLockElement ? downY : e.clientY;
      executeScreenPointSelect(pickX, pickY, e.pointerType);
    }
  };

  const onPointerCancel = () => {
    releaseCapturedPointerTarget();
    if (wasPointerLockedOnDown) {
      setLaserVisualPress(false);
    }
    hasActivePointerDown = false;
    wasPointerLockedOnDown = false;
    pointerLockMoveDist = 0;
    isPointerDragging = false;
  };

  // Fallback native click handler for browsers/devices where click fires without pointerup selection
  const onClick = (e: MouseEvent) => {
    const now = performance.now();
    if (now - lastPointerSelectAt < 280 || now - lastPointerUpHandledAt < 280) return;
    const surface = resolvePointerSurfaceFromEvent(e);
    if (!surface) return;
    activePointerSurface = surface;
    if (document.pointerLockElement) {
      executePointerLockedSelect();
      return;
    }
    if (Math.hypot(e.clientX - simDownX, e.clientY - simDownY) > getVrPointerSlopPx(MOUSE_CLICK_SLOP_PX)) return;
    executeScreenPointSelect(e.clientX, e.clientY, 'mouse');
  };

  const onWheel = (e: WheelEvent) => {
    if (!canUseDesktopPointer('mouse')) return;
    if (!resolvePointerSurfaceFromEvent(e)) return;
    callbacks.onScroll(e.deltaY * 0.85);
  };

  window.addEventListener('pointermove', onPointerMove, { capture: true, passive: true });
  window.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
  window.addEventListener('pointerup', onPointerUp, { capture: true });
  window.addEventListener('pointercancel', onPointerCancel, { capture: true, passive: true });
  window.addEventListener('click', onClick, { capture: true });
  window.addEventListener('wheel', onWheel, { capture: true, passive: true });

  function update(dtSec: number, nowMs: number, stereoSimulator = false) {
    if (renderer.xr.isPresenting) {
      const xrSession = renderer.xr.getSession();
      if (xrSession?.inputSources) {
        const len = Math.min(slots.length, xrSession.inputSources.length);
        for (let i = 0; i < len; i++) {
          const src = xrSession.inputSources[i];
          const slot = slots[i];
          if (src && !slot.inputSource && !slots.some((s) => s.inputSource === src)) {
            slot.inputSource = src;
            const isTracked = src.targetRayMode === 'tracked-pointer';
            slot.wandGroup.visible = Boolean(isTracked && !src.hand);
            slot.laserLine.visible = Boolean(isTracked);
            if (slot.reticle.parent === null && playerRig.parent) {
              playerRig.parent.add(slot.reticle);
            }
          }
        }
      }
    }

    const targets = callbacks.getTargets();
    const touchedTargets = new Set<VrInteractiveTarget>();
    let anyTrackedController = false;

    for (const slot of slots) {
      if (!slot.inputSource) {
        slot.reticle.visible = false;
        continue;
      }

      pollGamepad(slot, dtSec, nowMs);

      if (!isRayCapableSource(slot.inputSource)) {
        slot.laserLine.visible = false;
        slot.reticle.visible = false;
        continue;
      }

      anyTrackedController = true;
      const showLaser = slot.inputSource.targetRayMode === 'tracked-pointer';
      slot.laserLine.visible = showLaser;

      if (slot.selecting && slot.capturedTarget) {
        playerRig.updateMatrixWorld(true);
        slot.raySpace.updateMatrixWorld(true);
        tempMatrix.identity().extractRotation(slot.raySpace.matrixWorld);
        tempOrigin.setFromMatrixPosition(slot.raySpace.matrixWorld);
        tempDir.set(0, 0, -1).applyMatrix4(tempMatrix).normalize();
        raycaster.set(tempOrigin, tempDir);
        if (projectCurrentRayOntoPanelUv(slot.capturedTarget, tempUv, tempWorldHit)) {
          touchedTargets.add(slot.capturedTarget);
          slot.capturedTarget.onPointerDrag?.(tempUv, tempWorldHit);
          slot.capturedTarget.onHover?.(tempUv, tempWorldHit);
          const len = Math.max(0.06, tempOrigin.distanceTo(tempWorldHit));
          slot.laserPositions.setZ(1, -len);
          slot.laserPositions.needsUpdate = true;
          slot.laserMat.opacity = 0.95;
          slot.reticle.visible = showLaser;
          slot.reticle.position.copy(tempWorldHit);
          slot.capturedTarget.object.getWorldQuaternion(tempQuat);
          slot.reticle.quaternion.copy(tempQuat);
          slot.reticle.translateZ(0.006);
          continue;
        }
      }

      if (checkDirectPoke(slot, targets)) {
        slot.laserPositions.setZ(1, -0.08);
        slot.laserPositions.needsUpdate = true;
        slot.reticle.visible = false;
        continue;
      }

      const hit = castFromRayObject(slot.raySpace, targets);
      if (hit) {
        touchedTargets.add(hit.target);
        hit.target.onHover?.(hit.uv, hit.intersection.point);

        if (slot.hoveredTargetId !== hit.target.id) {
          slot.hoveredTargetId = hit.target.id;
          pulseHaptics(slot.inputSource, 0.16, 14);
        }

        const len = Math.max(0.06, hit.intersection.distance);
        slot.laserPositions.setZ(1, -len);
        slot.laserPositions.needsUpdate = true;
        slot.laserMat.opacity = 0.95;

        slot.reticle.visible = showLaser;
        slot.reticle.position.copy(hit.intersection.point);
        hit.target.object.getWorldQuaternion(tempQuat);
        slot.reticle.quaternion.copy(tempQuat);
        slot.reticle.translateZ(0.006);
      } else {
        slot.hoveredTargetId = null;
        slot.laserPositions.setZ(1, -DEFAULT_RAY_LEN);
        slot.laserPositions.needsUpdate = true;
        slot.laserMat.opacity = 0.45;
        slot.reticle.visible = false;
      }
    }

    anyTrackedControllerActive = anyTrackedController;
    const controllerHoveredTargets = new Set(touchedTargets);
    const pointerLocked = Boolean(document.pointerLockElement);

    // Desktop mouse hover raycast: works in both VR Simulator and Desktop WebXR Emulators
    // without overriding any target actively hovered by a VR controller ray
    const allowMouseAlongsideXr =
      hasMouseMoved && !pointerLocked && !isXrControllerBusy(nowMs);
    const cursorSurface =
      activePointerSurface && activePointerSurface.isConnected ? activePointerSurface : domSurface;

    if (!anyTrackedController) {
      const useCenterGaze =
        pointerLocked ||
        (renderer.xr.isPresenting && !hasPointerMoved) ||
        (!hasPointerMoved && !stereoSimulator);
      gazeReticle.visible = useCenterGaze || (renderer.xr.isPresenting && !hasPointerMoved);

      let hit: ReturnType<typeof intersectTargetsWithCurrentRay> = null;
      if (useCenterGaze) {
        hit = castFromCenterGaze(targets);
      } else if (hasPointerMoved && canUseDesktopPointer()) {
        if (configureRayFromScreenPoint(lastClientX, lastClientY, pointerNdc)) {
          hit = intersectTargetsWithCurrentRay(targets);
        }
      }

      if (hit) {
        touchedTargets.add(hit.target);
        hit.target.onHover?.(hit.uv, hit.intersection.point);
        gazeReticle.scale.setScalar(1.32);
        (gazeReticle.material as MeshBasicMaterial).color.setHex(0xff7f6e);
        cursorSurface.style.cursor = isPointerDragging ? 'grabbing' : 'pointer';

        // Controllerless WebXR headset dwell activation (1.35s)
        if (renderer.xr.isPresenting && !hasPointerMoved && !pointerLocked) {
          if (gazeDwellTargetId === hit.target.id) {
            gazeDwellElapsed += dtSec;
            if (gazeDwellElapsed >= 1.35) {
              gazeDwellElapsed = 0;
              gazeDwellTargetId = null;
              hit.target.onSelect(hit.uv, hit.intersection.point);
            }
          } else {
            gazeDwellTargetId = hit.target.id;
            gazeDwellElapsed = 0;
          }
        }
      } else {
        gazeDwellTargetId = null;
        gazeDwellElapsed = 0;
        gazeReticle.scale.setScalar(1);
        (gazeReticle.material as MeshBasicMaterial).color.setHex(0x7ee6ff);
        cursorSurface.style.cursor = isPointerDragging ? 'grabbing' : 'grab';
      }
    } else {
      gazeReticle.visible = false;
      if (allowMouseAlongsideXr && configureRayFromScreenPoint(lastClientX, lastClientY, pointerNdc)) {
        const mouseHit = intersectTargetsWithCurrentRay(targets);
        if (mouseHit) {
          touchedTargets.add(mouseHit.target);
          if (!controllerHoveredTargets.has(mouseHit.target)) {
            mouseHit.target.onHover?.(mouseHit.uv, mouseHit.intersection.point);
          }
          cursorSurface.style.cursor = isPointerDragging ? 'grabbing' : 'pointer';
        } else {
          cursorSurface.style.cursor = isPointerDragging ? 'grabbing' : 'grab';
        }
      }
    }

    if (pointerLocked && hasActivePointerDown && capturedPointerTarget) {
      findLockedRayHit(targets);
      if (projectCurrentRayOntoPanelUv(capturedPointerTarget, tempUv, tempWorldHit)) {
        touchedTargets.add(capturedPointerTarget);
        capturedPointerTarget.onPointerDrag?.(tempUv, tempWorldHit);
        capturedPointerTarget.onHover?.(tempUv, tempWorldHit);
      }
    } else if (capturedPointerTarget) {
      touchedTargets.add(capturedPointerTarget);
    }

    for (const target of targets) {
      if (!touchedTargets.has(target)) {
        target.onHover?.(null, null);
      }
    }
  }

  function dispose() {
    bindXrSession(null);
    window.removeEventListener('pointermove', onPointerMove, true);
    window.removeEventListener('pointerdown', onPointerDown, true);
    window.removeEventListener('pointerup', onPointerUp, true);
    window.removeEventListener('pointercancel', onPointerCancel, true);
    window.removeEventListener('click', onClick, true);
    window.removeEventListener('wheel', onWheel, true);
    camera.remove(gazeReticle);
    gazeReticle.geometry.dispose();
    (gazeReticle.material as MeshBasicMaterial).dispose();
    for (const slot of slots) {
      slot.reticle.removeFromParent();
      slot.reticle.geometry.dispose();
      (slot.reticle.material as MeshBasicMaterial).dispose();
      slot.laserLine.geometry.dispose();
      slot.laserMat.dispose();
      playerRig.remove(slot.raySpace);
    }
  }

  return {
    bindXrSession,
    hasTrackedControllers: () => anyTrackedControllerActive,
    isPointerCaptured: () => capturedPointerTarget !== null,
    isViewportPointerEvent,
    resetPointerState,
    update,
    dispose,
  };
}
