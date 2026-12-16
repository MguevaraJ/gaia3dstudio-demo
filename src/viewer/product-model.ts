import {
  ACESFilmicToneMapping,
  Box3,
  BoxGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { SceneProduct } from '../tour/manifest';
import { findStoreProductByModel } from '../tour/store-products';

export type ProductColorVariantId = 'bronze' | 'aqua' | 'coral' | 'graphite';

export interface ProductColorVariant {
  id: ProductColorVariantId;
  label: string;
  swatch: string;
  metal: number;
  stone: number;
  light: number;
  emissive: number;
  fabric: number;
  blooms: number;
  signBg: string;
  signFg: string;
}

export const PRODUCT_COLOR_VARIANTS: readonly ProductColorVariant[] = [
  {
    id: 'bronze',
    label: 'Original',
    swatch: '#d6a456',
    metal: 0xc78c46,
    stone: 0xc6aa84,
    light: 0xffedc6,
    emissive: 0xffc570,
    fabric: 0xdfcba2,
    blooms: 0xce4d83,
    signBg: '#735032',
    signFg: '#ffe8b6',
  },
  {
    id: 'aqua',
    label: 'Turquesa',
    swatch: '#5cd6c8',
    metal: 0x3ba89c,
    stone: 0x89bdb6,
    light: 0xd4fff9,
    emissive: 0x4de2d0,
    fabric: 0x5ec7ba,
    blooms: 0x48e0cf,
    signBg: '#1c5650',
    signFg: '#b8fff6',
  },
  {
    id: 'coral',
    label: 'Coral',
    swatch: '#e06d53',
    metal: 0xc85a42,
    stone: 0xc98b78,
    light: 0xffdfd6,
    emissive: 0xff7b5a,
    fabric: 0xd96b52,
    blooms: 0xff6b4a,
    signBg: '#6e2c1e',
    signFg: '#ffd2c4',
  },
  {
    id: 'graphite',
    label: 'Grafito',
    swatch: '#73828c',
    metal: 0x4f5b63,
    stone: 0x626e75,
    light: 0xe0ecff,
    emissive: 0x82b4ff,
    fabric: 0x566570,
    blooms: 0xa57ee6,
    signBg: '#232b30',
    signFg: '#d4e6f5',
  },
];

const gltfLoader = new GLTFLoader();
const glbCache = new Map<string, Promise<Group>>();

export function loadProductGlbPrototype(url: string): Promise<Group> {
  let cached = glbCache.get(url);
  if (!cached) {
    cached = gltfLoader
      .loadAsync(url)
      .then((gltf) => {
        const root = gltf.scene;
        root.updateMatrixWorld(true);
        const box = new Box3().setFromObject(root);
        const center = box.getCenter(new Vector3());
        root.position.sub(center);
        const wrapper = new Group();
        wrapper.add(root);
        wrapper.updateMatrixWorld(true);
        return wrapper;
      })
      .catch((err) => {
        glbCache.delete(url);
        throw err;
      });
    glbCache.set(url, cached);
  }
  return cached;
}

export function cloneGlbWithMaterials(prototype: Group): {
  group: Group;
  materials: MeshStandardMaterial[];
  baseColors: Map<MeshStandardMaterial, Color>;
} {
  const clone = prototype.clone(true);
  const materials: MeshStandardMaterial[] = [];
  const baseColors = new Map<MeshStandardMaterial, Color>();

  clone.traverse((obj) => {
    const mesh = obj as Mesh;
    if (!mesh.isMesh) return;
    const matList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const clonedMats = matList.map((mat) => {
      const copy = mat.clone();
      if ((copy as MeshStandardMaterial).isMeshStandardMaterial) {
        const std = copy as MeshStandardMaterial;
        materials.push(std);
        baseColors.set(std, std.color.clone());
      }
      return copy;
    });
    mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
  });

  return { group: clone, materials, baseColors };
}

function buildFallbackModel(_model: SceneProduct['model']) {
  const group = new Group();
  const metal = new MeshStandardMaterial({ color: 0xc78c46, metalness: 0.58, roughness: 0.29 });
  const materials = new Set<MeshStandardMaterial | MeshBasicMaterial>([metal]);

  function add(geometry: BufferGeometry, material: MeshStandardMaterial | MeshBasicMaterial, x = 0, y = 0, z = 0) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    materials.add(material);
    return mesh;
  }

  add(new BoxGeometry(0.8, 0.8, 0.8), metal);

  function applyVariant(variant: ProductColorVariant) {
    metal.color.setHex(variant.metal);
  }

  return { group, materials, applyVariant };
}

const previewCache = new Map<SceneProduct['model'], string>();
let sharedPreviewRenderer: WebGLRenderer | undefined;

function getSharedPreviewRenderer(): WebGLRenderer {
  if (!sharedPreviewRenderer) {
    sharedPreviewRenderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    sharedPreviewRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    sharedPreviewRenderer.setSize(260, 195, false);
  }
  return sharedPreviewRenderer;
}

export function getProductPreview(model: SceneProduct['model']): string {
  const storeProduct = findStoreProductByModel(model);
  if (storeProduct?.thumbUrl) return storeProduct.thumbUrl;

  const cached = previewCache.get(model);
  if (cached !== undefined) return cached;
  try {
    const renderer = getSharedPreviewRenderer();
    const scene = new Scene();
    scene.add(new HemisphereLight(0xfff2d5, 0x64827c, 2.3));
    const key = new DirectionalLight(0xffe0aa, 3.3);
    key.position.set(3, 5, 4);
    const rim = new DirectionalLight(0x8dd9d0, 2.2);
    rim.position.set(-3, 1, -4);
    const { group, materials } = buildFallbackModel(model);
    const bounds = new Box3().setFromObject(group);
    group.position.sub(bounds.getCenter(new Vector3()));
    scene.add(group, key, rim);

    const size = bounds.getSize(new Vector3()).length();
    const camera = new PerspectiveCamera(36, 260 / 195, 0.01, size * 12);
    camera.position.set(0.34, 0.22, 1).setLength(size * 1.65);
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);

    const url = renderer.domElement.toDataURL('image/webp', 0.86);
    group.children.forEach((child) => (child as Mesh).geometry.dispose());
    for (const material of materials) {
      material.map?.dispose();
      material.dispose();
    }
    previewCache.set(model, url);
    return url;
  } catch {
    previewCache.set(model, '');
    return '';
  }
}

export function showProductModel(container: HTMLElement, model: SceneProduct['model']) {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Modelo 3D. Usa las flechas para girar y + o - para acercar.');

  const scene = new Scene();
  scene.background = new Color(0x172622);
  scene.add(new HemisphereLight(0xfff5e4, 0x5c7570, 2.1));
  const key = new DirectionalLight(0xffe6bc, 2.6);
  key.position.set(2.8, 4.4, 3.8);
  const fill = new DirectionalLight(0xdff4ef, 1.2);
  fill.position.set(-3.2, 1.2, 2.5);
  const rim = new DirectionalLight(0x8dd9d0, 1.5);
  rim.position.set(-2.5, 2.0, -3.5);
  scene.add(key, fill, rim);

  const camera = new PerspectiveCamera(36, 1, 0.01, 30);
  let defaultDistance = 2.4;
  camera.position.set(0.28, 0.14, 1).setLength(defaultDistance);

  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableZoom = true;
  controls.minDistance = 0.8;
  controls.maxDistance = 5.5;

  let disposed = false;
  let activeVariant: ProductColorVariant = PRODUCT_COLOR_VARIANTS[0];
  let applyVariantFn: (variant: ProductColorVariant) => void = () => {};
  const disposableMaterials: Material[] = [];
  const disposableGeometries: BufferGeometry[] = [];

  function render() {
    if (disposed) return;
    renderer.render(scene, camera);
  }

  function frameObject(target: Group) {
    const bounds = new Box3().setFromObject(target);
    const center = bounds.getCenter(new Vector3());
    target.position.sub(center);
    const sizeVec = bounds.getSize(new Vector3());
    const radius = Math.max(sizeVec.length() * 0.5, 0.25);
    defaultDistance = radius * 3.1;
    camera.near = Math.max(0.01, radius * 0.05);
    camera.far = radius * 24;
    camera.position.set(0.26, 0.12, 1).setLength(defaultDistance);
    camera.updateProjectionMatrix();
    controls.minDistance = radius * 1.55;
    controls.maxDistance = radius * 5.2;
    controls.target.set(0, 0, 0);
    controls.update();
    render();
  }

  const storeProduct = findStoreProductByModel(model);
  if (storeProduct) {
    void loadProductGlbPrototype(storeProduct.modelUrl)
      .then((prototype) => {
        if (disposed) return;
        const { group, materials, baseColors } = cloneGlbWithMaterials(prototype);
        disposableMaterials.push(...materials);
        scene.add(group);
        applyVariantFn = (variant) => {
          const tint = new Color(variant.metal);
          for (const mat of materials) {
            const orig = baseColors.get(mat);
            if (!orig) continue;
            if (variant.id === 'bronze') {
              mat.color.copy(orig);
            } else {
              mat.color.copy(orig).lerp(tint, 0.34);
            }
          }
        };
        applyVariantFn(activeVariant);
        frameObject(group);
      })
      .catch(() => {
        if (disposed) return;
        const fallback = buildFallbackModel(model);
        scene.add(fallback.group);
        fallback.group.children.forEach((child) => disposableGeometries.push((child as Mesh).geometry));
        disposableMaterials.push(...fallback.materials);
        applyVariantFn = fallback.applyVariant;
        frameObject(fallback.group);
      });
  } else {
    const fallback = buildFallbackModel(model);
    scene.add(fallback.group);
    fallback.group.children.forEach((child) => disposableGeometries.push((child as Mesh).geometry));
    disposableMaterials.push(...fallback.materials);
    applyVariantFn = fallback.applyVariant;
    frameObject(fallback.group);
  }

  function setVariant(variant: ProductColorVariant) {
    activeVariant = variant;
    applyVariantFn(variant);
    render();
  }

  function zoomBy(factor: number) {
    const distance = Math.min(controls.maxDistance, Math.max(controls.minDistance, camera.position.length() * factor));
    camera.position.setLength(distance);
    controls.update();
  }

  controls.addEventListener('change', render);
  canvas.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const step = Math.PI / 12;
    switch (event.key) {
      case 'ArrowLeft': controls.rotateLeft(step); break;
      case 'ArrowRight': controls.rotateLeft(-step); break;
      case 'ArrowUp': controls.rotateUp(step); break;
      case 'ArrowDown': controls.rotateUp(-step); break;
      case '+': case '=': zoomBy(0.88); break;
      case '-': case '_': zoomBy(1.14); break;
      case '0':
        camera.position.set(0.26, 0.12, 1).setLength(defaultDistance);
        controls.update();
        break;
      default: return;
    }
    event.preventDefault();
  });

  container.replaceChildren(canvas);
  function resize() {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    const aspect = width / height;
    camera.aspect = aspect;
    camera.zoom = Math.min(1, aspect);
    camera.updateProjectionMatrix();
    render();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  return {
    setVariant,
    dispose() {
      disposed = true;
      observer.disconnect();
      controls.dispose();
      for (const geom of disposableGeometries) geom.dispose();
      for (const mat of disposableMaterials) mat.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
