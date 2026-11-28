import {
  Box3, BoxGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight,
  Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PerspectiveCamera, PlaneGeometry, Scene, SphereGeometry, SRGBColorSpace,
  TorusGeometry, Vector3, WebGLRenderer, type BufferGeometry,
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

// shortcut: hand-built approximations of the panorama objects, replace when product models are available.
function buildModel(model: SceneProduct['model']) {
  const group = new Group();
  const metal = new MeshStandardMaterial({ color: 0xc78c46, metalness: .58, roughness: .29 });
  const stone = new MeshStandardMaterial({ color: 0xc6aa84, roughness: .88 });
  const light = new MeshStandardMaterial({ color: 0xffedc6, emissive: 0xffc570, emissiveIntensity: .5 });
  const fabric = new MeshStandardMaterial({ color: 0xdfcba2, roughness: .94 });
  const blooms = new MeshStandardMaterial({ color: 0xce4d83 });
  const materials = new Set<MeshStandardMaterial | MeshBasicMaterial>([metal, stone, light, fabric, blooms]);
  let updateSign: ((bg: string, fg: string) => void) | undefined;

  function add(geometry: BufferGeometry, material: MeshStandardMaterial | MeshBasicMaterial, x = 0, y = 0, z = 0) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    materials.add(material);
    return mesh;
  }

  switch (model) {
    case 'lamp':
      add(new CylinderGeometry(.16, .21, .16), metal);
      add(new CylinderGeometry(.068, .092, 1.85), metal, 0, 1);
      add(new CylinderGeometry(.108, .108, .6, 12), light, 0, 2.21);
      add(new CylinderGeometry(.12, .12, .055), metal, 0, 2.53);
      add(new CylinderGeometry(.12, .12, .055), metal, 0, 1.9);
      for (let index = 0; index < 4; index++) {
        const angle = index * Math.PI / 2;
        add(new BoxGeometry(.021, .61, .021), metal, .108 * Math.sin(angle), 2.21, .108 * Math.cos(angle));
      }
      break;
    case 'planter': {
      add(new CylinderGeometry(1.02, .87, .42, 40), stone).scale.z = .7;
      const rim = add(new TorusGeometry(.99, .052, 10, 48), stone, 0, .21);
      rim.rotation.x = Math.PI / 2;
      rim.scale.y = .7;
      const leaves = new MeshStandardMaterial({ color: 0x527840 });
      for (let index = 0; index < 14; index++) {
        const angle = index * 2.4;
        const radius = Math.sqrt(index / 14) * .78;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius * .66;
        add(new SphereGeometry(.24, 10, 8), leaves, x, .27, z).scale.y = 1.15 + (index % 3) * .2;
        add(new SphereGeometry(.1, 10, 8), blooms, x, .54 + (index % 3) * .045, z);
      }
      break;
    }
    case 'pendant':
      add(new CylinderGeometry(.11, .11, .09), metal, 0, 1.8);
      add(new CylinderGeometry(.014, .014, .94), metal, 0, 1.31);
      add(new CylinderGeometry(.105, .17, .15), metal, 0, .82);
      add(new SphereGeometry(.46, 32, 20), light, 0, .39);
      break;
    case 'parasol':
      add(new CylinderGeometry(.24, .28, .14), stone);
      add(new CylinderGeometry(.042, .059, 2.02), metal, 0, 1.04);
      add(new CylinderGeometry(.055, 1.26, .42, 8), fabric, 0, 2.03);
      add(new CylinderGeometry(1.26, 1.26, .045, 8), fabric, 0, 1.81);
      add(new SphereGeometry(.069, 16, 12), metal, 0, 2.25);
      break;
    case 'sculpture':
      add(new CylinderGeometry(.74, .85, .17, 40), stone);
      for (const [tilt, turn] of [[.43, .15], [-.54, 1.12], [.79, 2.18]]) {
        const ring = add(new TorusGeometry(.69, .055, 12, 64), metal, 0, .88);
        ring.scale.y = 1.16;
        ring.rotation.set(tilt, turn, -.3);
      }
      break;
    case 'sign': {
      add(new BoxGeometry(2.35, .39, .24), metal);
      const canvas = document.createElement('canvas');
      canvas.width = 768;
      canvas.height = 128;
      const context = canvas.getContext('2d')!;
      const map = new CanvasTexture(canvas);
      map.colorSpace = SRGBColorSpace;
      updateSign = (bg: string, fg: string) => {
        context.fillStyle = bg;
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.fillStyle = fg;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.font = '600 56px system-ui';
        context.fillText('GAIA 5D STUDIO', canvas.width / 2, canvas.height / 2);
        map.needsUpdate = true;
      };
      updateSign('#735032', '#ffe8b6');
      add(new PlaneGeometry(2.32, .37), new MeshBasicMaterial({ map }), 0, 0, .121);
      break;
    }
  }

  function applyVariant(variant: ProductColorVariant) {
    metal.color.setHex(variant.metal);
    stone.color.setHex(variant.stone);
    light.color.setHex(variant.light);
    light.emissive.setHex(variant.emissive);
    fabric.color.setHex(variant.fabric);
    blooms.color.setHex(variant.blooms);
    updateSign?.(variant.signBg, variant.signFg);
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
