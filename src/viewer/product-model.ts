import {
  Box3, BoxGeometry, Color, DirectionalLight,
  Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PerspectiveCamera, Scene, Vector3, WebGLRenderer, type BufferGeometry,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { SceneProduct } from '../tour/manifest';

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
    label: 'Bronce',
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

function buildModel(_model: SceneProduct['model']) {
  const group = new Group();
  const metal = new MeshStandardMaterial({ color: 0xc78c46, metalness: .58, roughness: .29 });
  const materials = new Set<MeshStandardMaterial | MeshBasicMaterial>([metal]);

  function add(geometry: BufferGeometry, material: MeshStandardMaterial | MeshBasicMaterial, x = 0, y = 0, z = 0) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    materials.add(material);
    return mesh;
  }

  add(new BoxGeometry(.8, .8, .8), metal);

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
    const { group, materials } = buildModel(model);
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
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Modelo 3D. Usa las flechas para girar y + o - para acercar.');
  const scene = new Scene();
  scene.background = new Color(0x172622);
  scene.add(new HemisphereLight(0xfff2d5, 0x64827c, 2.2));
  const key = new DirectionalLight(0xffe0aa, 3.2);
  key.position.set(3, 5, 4);
  const rim = new DirectionalLight(0x8dd9d0, 2.2);
  rim.position.set(-3, 1, -4);
  const { group, materials, applyVariant } = buildModel(model);
  const bounds = new Box3().setFromObject(group);
  group.position.sub(bounds.getCenter(new Vector3()));
  scene.add(group, key, rim);

  const size = bounds.getSize(new Vector3()).length();
  const camera = new PerspectiveCamera(36, 1, .01, size * 12);
  const defaultDistance = size * 1.85;
  camera.position.set(.32, .2, 1).setLength(defaultDistance);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableZoom = true;
  controls.minDistance = size * 1.05;
  controls.maxDistance = size * 3.1;
  function render() {
    renderer.render(scene, camera);
  }
  function setVariant(variant: ProductColorVariant) {
    applyVariant(variant);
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
        camera.position.set(.32, .2, 1).setLength(defaultDistance);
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
      observer.disconnect();
      controls.dispose();
      group.children.forEach((child) => (child as Mesh).geometry.dispose());
      for (const material of materials) {
        material.map?.dispose();
        material.dispose();
      }
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
