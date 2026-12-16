import {
  ACESFilmicToneMapping,
  Box3,
  CanvasTexture,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  RingGeometry,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type {
  ShowcaseFinishOption,
  ShowcaseHotspot3D,
} from '../tour/store-showcase-data';
import {
  cloneGlbWithMaterials,
  loadProductGlbPrototype,
} from '../viewer/product-model';

export type StudioLightingPreset = 'store' | 'daylight' | 'gala';

export interface ShowcaseViewerOptions {
  container: HTMLElement;
  hotspotsLayer: HTMLElement;
  onSelectHotspot: (hotspot: ShowcaseHotspot3D | null) => void;
  onAutoRotateChange?: (rotating: boolean) => void;
}

interface LightingRigValues {
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  keyColor: number;
  keyIntensity: number;
  keyPos: [number, number, number];
  fillColor: number;
  fillIntensity: number;
  rimColor: number;
  rimIntensity: number;
  exposure: number;
}

const LIGHTING_PRESETS: Record<StudioLightingPreset, LightingRigValues> = {
  store: {
    hemiSky: 0xfff4e0,
    hemiGround: 0x6f5842,
    hemiIntensity: 2.05,
    keyColor: 0xffe6bd,
    keyIntensity: 2.6,
    keyPos: [2.8, 4.4, 3.8],
    fillColor: 0xdff2ec,
    fillIntensity: 1.1,
    rimColor: 0xffd79e,
    rimIntensity: 1.4,
    exposure: 1.06,
  },
  daylight: {
    hemiSky: 0xffffff,
    hemiGround: 0x8ea4ad,
    hemiIntensity: 2.3,
    keyColor: 0xfffdf8,
    keyIntensity: 2.9,
    keyPos: [3.6, 5.2, 3.2],
    fillColor: 0xdceeff,
    fillIntensity: 1.35,
    rimColor: 0xb6e8ff,
    rimIntensity: 1.2,
    exposure: 1.12,
  },
  gala: {
    hemiSky: 0x9ec5c8,
    hemiGround: 0x261d24,
    hemiIntensity: 1.15,
    keyColor: 0xffcf88,
    keyIntensity: 3.1,
    keyPos: [2.4, 3.6, 3.6],
    fillColor: 0x66b8b0,
    fillIntensity: 0.9,
    rimColor: 0x5cd6c8,
    rimIntensity: 2.6,
    exposure: 1.08,
  },
};

function createShadowTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(6, 14, 12, 0.56)');
  grad.addColorStop(0.55, 'rgba(6, 14, 12, 0.24)');
  grad.addColorStop(1, 'rgba(6, 14, 12, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createShowcaseViewer(options: ShowcaseViewerOptions) {
  const { container, hotspotsLayer, onSelectHotspot, onAutoRotateChange } = options;

  const renderer = new WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const canvas = renderer.domElement;
  canvas.className = 'showcase-canvas';
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Visor 3D del producto. Arrastra para rotar y usa la rueda para acercar.');
  container.replaceChildren(canvas);

  const scene = new Scene();
  const hemiLight = new HemisphereLight(0xfff4e0, 0x6f5842, 2.05);
  const keyLight = new DirectionalLight(0xffe6bd, 2.6);
  keyLight.position.set(2.8, 4.4, 3.8);
  const fillLight = new DirectionalLight(0xdff2ec, 1.1);
  fillLight.position.set(-3.2, 1.4, 2.4);
  const rimLight = new DirectionalLight(0xffd79e, 1.4);
  rimLight.position.set(-2.4, 2.2, -3.6);
  scene.add(hemiLight, keyLight, fillLight, rimLight);

  // Subtle floating studio pedestal (shadow disc + thin gold ring)
  const pedestal = new Group();
  const shadowTex = createShadowTexture();
  const shadowPlane = new Mesh(
    new PlaneGeometry(1.5, 1.5),
    new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  const ringMat = new MeshBasicMaterial({
    color: 0xd6b06b,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const ringMesh = new Mesh(new RingGeometry(0.56, 0.585, 64), ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.002;
  pedestal.add(shadowPlane, ringMesh);
  pedestal.visible = false;
  scene.add(pedestal);

  const camera = new PerspectiveCamera(34, 1, 0.05, 40);
  let defaultDistance = 2.6;
  camera.position.set(0.32, 0.16, 1).setLength(defaultDistance);

  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.15;
  controls.minDistance = 0.9;
  controls.maxDistance = 5.5;

  controls.addEventListener('start', () => {
    cancelCameraTween();
    if (controls.autoRotate) {
      controls.autoRotate = false;
      onAutoRotateChange?.(false);
    }
  });

  const modelRoot = new Group();
  scene.add(modelRoot);

  let activeModelGroup: Group | null = null;
  let activeMaterials: MeshStandardMaterial[] = [];
  let baseColors = new Map<MeshStandardMaterial, Color>();
  let basePbr = new Map<MeshStandardMaterial, { metalness: number; roughness: number }>();
  let modelSize = new Vector3(1, 1, 1);

  let targetScaleMult = 1;
  let currentScaleMult = 1;
  let entranceProgress = 1;
  let loadSeq = 0;
  let disposed = false;
  let rafId = 0;

  let activeHotspots: Array<{
    data: ShowcaseHotspot3D;
    button: HTMLButtonElement;
    worldOffset: Vector3;
  }> = [];
  let selectedHotspotId: string | null = null;

  // Smooth camera tween for hotspot inspection / reset
  let camTween: {
    startPos: Vector3;
    endPos: Vector3;
    startTime: number;
    duration: number;
  } | null = null;

  function cancelCameraTween() {
    camTween = null;
  }

  function tweenCameraTo(dir: [number, number, number], distanceMult = 0.84, duration = 560) {
    const endPos = new Vector3(dir[0], dir[1], dir[2]).normalize().multiplyScalar(defaultDistance * distanceMult);
    camTween = {
      startPos: camera.position.clone(),
      endPos,
      startTime: performance.now(),
      duration,
    };
  }

  function clearActiveModel() {
    if (activeModelGroup) {
      modelRoot.remove(activeModelGroup);
      activeModelGroup = null;
    }
    for (const mat of activeMaterials) mat.dispose();
    activeMaterials = [];
    baseColors.clear();
    basePbr.clear();
    hotspotsLayer.replaceChildren();
    activeHotspots = [];
    selectedHotspotId = null;
  }

  function setHotspotSelection(hotspot: ShowcaseHotspot3D | null) {
    selectedHotspotId = hotspot?.id ?? null;
    for (const item of activeHotspots) {
      item.button.dataset.active = String(item.data.id === selectedHotspotId);
    }
    onSelectHotspot(hotspot);
  }

  function buildHotspots(hotspots: ShowcaseHotspot3D[]) {
    hotspotsLayer.replaceChildren();
    activeHotspots = hotspots.map((hs, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'showcase-hotspot';
      btn.setAttribute('aria-label', `Inspeccionar ${hs.label}`);
      btn.innerHTML = `<span class="showcase-hotspot-dot">${idx + 1}</span><span class="showcase-hotspot-label">${hs.label}</span>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (selectedHotspotId === hs.id) {
          setHotspotSelection(null);
          resetView();
        } else {
          if (controls.autoRotate) {
            controls.autoRotate = false;
            onAutoRotateChange?.(false);
          }
          setHotspotSelection(hs);
          tweenCameraTo(hs.cameraDir, 0.78, 560);
        }
      });
      hotspotsLayer.append(btn);
      return {
        data: hs,
        button: btn,
        worldOffset: new Vector3(
          hs.localPos[0] * modelSize.x,
          hs.localPos[1] * modelSize.y,
          hs.localPos[2] * modelSize.z,
        ),
      };
    });
  }

  const projVec = new Vector3();
  const camDirVec = new Vector3();
  const normalVec = new Vector3();

  function updateHotspotsProjection() {
    if (!activeHotspots.length || !activeModelGroup) return;
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;

    camDirVec.copy(camera.position).normalize();
    for (const item of activeHotspots) {
      projVec.copy(item.worldOffset).multiplyScalar(currentScaleMult);
      projVec.applyMatrix4(modelRoot.matrixWorld);

      normalVec.copy(item.worldOffset).normalize();
      const facing = normalVec.dot(camDirVec);

      projVec.project(camera);
      const x = (projVec.x * 0.5 + 0.5) * width;
      const y = (-projVec.y * 0.5 + 0.5) * height;
      item.button.style.left = `${x}px`;
      item.button.style.top = `${y}px`;
      item.button.dataset.behind = String(facing < -0.18);
    }
  }

  function applyFinish(finish: ShowcaseFinishOption) {
    const tint = finish.tintHex !== undefined ? new Color(finish.tintHex) : null;
    const strength = finish.tintStrength ?? 0.36;
    for (const mat of activeMaterials) {
      const origColor = baseColors.get(mat);
      const origPbr = basePbr.get(mat);
      if (origColor) {
        if (tint) mat.color.copy(origColor).lerp(tint, strength);
        else mat.color.copy(origColor);
      }
      if (origPbr) {
        mat.metalness = Math.min(1, Math.max(0, origPbr.metalness + (finish.metalnessDelta ?? 0)));
        mat.roughness = Math.min(1, Math.max(0.08, origPbr.roughness + (finish.roughnessDelta ?? 0)));
      }
    }
  }

  function setScaleMultiplier(mult: number) {
    targetScaleMult = mult;
  }

  function setLighting(preset: StudioLightingPreset) {
    const cfg = LIGHTING_PRESETS[preset];
    hemiLight.color.setHex(cfg.hemiSky);
    hemiLight.groundColor.setHex(cfg.hemiGround);
    hemiLight.intensity = cfg.hemiIntensity;
    keyLight.color.setHex(cfg.keyColor);
    keyLight.intensity = cfg.keyIntensity;
    keyLight.position.set(...cfg.keyPos);
    fillLight.color.setHex(cfg.fillColor);
    fillLight.intensity = cfg.fillIntensity;
    rimLight.color.setHex(cfg.rimColor);
    rimLight.intensity = cfg.rimIntensity;
    renderer.toneMappingExposure = cfg.exposure;
    ringMat.color.setHex(preset === 'gala' ? 0x5cd6c8 : 0xd6b06b);
  }

  function setAutoRotate(enabled: boolean) {
    controls.autoRotate = enabled;
    onAutoRotateChange?.(enabled);
  }

  function resetView() {
    setHotspotSelection(null);
    tweenCameraTo([0.28, 0.14, 1], 1, 500);
  }

  async function loadProduct(
    modelUrl: string,
    finish: ShowcaseFinishOption,
    scaleMult: number,
    hotspots: ShowcaseHotspot3D[],
  ) {
    const seq = ++loadSeq;
    clearActiveModel();
    pedestal.visible = false;
    targetScaleMult = scaleMult;
    currentScaleMult = scaleMult;

    try {
      const prototype = await loadProductGlbPrototype(modelUrl);
      if (disposed || seq !== loadSeq) return;

      const { group, materials, baseColors: clonedColors } = cloneGlbWithMaterials(prototype);
      const bounds = new Box3().setFromObject(group);
      const center = bounds.getCenter(new Vector3());
      group.position.sub(center);
      modelSize = bounds.getSize(new Vector3());

      activeModelGroup = group;
      activeMaterials = materials;
      baseColors = clonedColors;
      basePbr = new Map(
        materials.map((m) => [m, { metalness: m.metalness, roughness: m.roughness }]),
      );

      modelRoot.add(group);
      applyFinish(finish);

      // Frame camera cleanly around normalized model
      const radius = Math.max(modelSize.length() * 0.5, 0.25);
      defaultDistance = radius * 2.95;
      camera.near = Math.max(0.02, radius * 0.04);
      camera.far = radius * 24;
      camera.position.set(0.28, 0.14, 1).setLength(defaultDistance);
      camera.updateProjectionMatrix();
      controls.minDistance = radius * 1.45;
      controls.maxDistance = radius * 5.0;
      controls.target.set(0, 0, 0);
      controls.autoRotate = true;
      onAutoRotateChange?.(true);
      controls.update();

      // Position pedestal neatly beneath model
      const footY = -modelSize.y * 0.5 - 0.045;
      const pedScale = Math.max(0.55, Math.max(modelSize.x, modelSize.z) * 1.15);
      pedestal.position.set(0, footY, 0);
      pedestal.scale.setScalar(pedScale);
      pedestal.visible = true;

      // Smooth "lifted from shelf" entrance animation
      entranceProgress = 0;
      buildHotspots(hotspots);
    } catch {
      // Fail gracefully
    }
  }

  function resize() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);
  resize();

  let lastTime = performance.now();
  function animate(now: number) {
    if (disposed) return;
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (activeModelGroup) {
      if (entranceProgress < 1) {
        entranceProgress = Math.min(1, entranceProgress + dt * 2.4);
      }
      const ease = 1 - Math.pow(1 - entranceProgress, 3);
      currentScaleMult += (targetScaleMult - currentScaleMult) * Math.min(1, dt * 10);
      const s = currentScaleMult * (0.76 + 0.24 * ease);
      modelRoot.scale.setScalar(s);
      // Gentle breathing float + entrance lift
      const floatY = Math.sin(now * 0.0018) * 0.012;
      modelRoot.position.y = (1 - ease) * -0.14 + floatY;
      modelRoot.updateMatrixWorld(true);
    }

    if (camTween) {
      const t = Math.min(1, (now - camTween.startTime) / camTween.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(camTween.startPos, camTween.endPos, ease);
      if (t >= 1) camTween = null;
    }

    controls.update();
    renderer.render(scene, camera);
    updateHotspotsProjection();
    rafId = window.requestAnimationFrame(animate);
  }
  rafId = window.requestAnimationFrame(animate);

  return {
    loadProduct,
    applyFinish,
    setScaleMultiplier,
    setLighting,
    setAutoRotate,
    resetView,
    dispose() {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.dispose();
      clearActiveModel();
      shadowPlane.geometry.dispose();
      (shadowPlane.material as MeshBasicMaterial).dispose();
      shadowTex.dispose();
      ringMesh.geometry.dispose();
      ringMat.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
