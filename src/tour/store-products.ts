import type { SceneId, SceneProduct } from './manifest';

export interface StoreProductConfig extends SceneProduct {
  id: string;
  sceneId: SceneId;
  modelUrl: string;
  thumbUrl: string;
  /** Horizontal radial distance from camera origin to the model's front face (meters) */
  distance: number;
  /** Measured top pitch angle in degrees in the equirectangular panorama */
  pitchTopDeg: number;
  /** Measured bottom pitch angle in degrees in the equirectangular panorama */
  pitchBottomDeg: number;
  /** Fine scale multiplier (1.0 = exact fit inside shelf/frame) */
  coverScale: number;
  /** Optional horizontal width multiplier to match perspective foreshortening */
  scaleX?: number;
  /** Additional Y rotation in degrees relative to facing the camera directly */
  rotYOffsetDeg: number;
  /** Optional subtle X tilt in degrees */
  rotXDeg?: number;
  /** Optional material brightness boost for dark-textured models under shelf lighting */
  brightnessBoost?: number;
  /** Optional matte override to suppress specular glare on paper/kraft packaging */
  matte?: boolean;
}

const BASE = import.meta.env.BASE_URL;

function assetModel(slug: string): string {
  return `${BASE}models/stores/${slug}.glb`;
}

function assetThumb(slug: string): string {
  return `${BASE}models/stores/thumbs/${slug}.webp`;
}

export const CAFE_STORE_PRODUCTS: StoreProductConfig[] = [
  {
    id: 'cafe-capsulas',
    sceneId: 'gaia-5',
    label: 'Cápsulas Café de Colombia',
    description:
      'Estuche de 10 cápsulas descafeinadas de tueste medio con notas suaves a caramelo y cacao, compatibles con cafeteras espresso.',
    material: '100% Café arábica colombiano · Cápsulas reciclables',
    model: 'cafe-bolsa-01',
    modelUrl: assetModel('cafe-bolsa-01'),
    thumbUrl: assetThumb('cafe-bolsa-01'),
    position: { yaw: '-39.75deg', pitch: '8.1deg' },
    hotspotPosition: { yaw: '-39.75deg', pitch: '11.4deg' },
    zoom: 62,
    price: 18,
    distance: 3.6,
    pitchTopDeg: 10.9,
    pitchBottomDeg: 5.25,
    coverScale: 0.96,
    scaleX: 0.96,
    rotYOffsetDeg: -8,
  },
  {
    id: 'cafe-huila',
    sceneId: 'gaia-5',
    label: 'Café de Origen Huila',
    description:
      'Café de montaña cultivado en el Huila con perfil balanceado, acidez cítrica brillante y notas dulces a panela y frutos rojos.',
    material: 'Grano entero 340 g · Tueste artesanal',
    model: 'cafe-bolsa-huila',
    modelUrl: assetModel('cafe-bolsa-huila'),
    thumbUrl: assetThumb('cafe-bolsa-huila'),
    position: { yaw: '-2.15deg', pitch: '-14.0deg' },
    hotspotPosition: { yaw: '-2.15deg', pitch: '-7.2deg' },
    zoom: 56,
    price: 24,
    distance: 3.1,
    pitchTopDeg: -7.5,
    pitchBottomDeg: -20.5,
    coverScale: 1.0,
    scaleX: 1.06,
    rotYOffsetDeg: 0,
    matte: true,
  },
  {
    id: 'cafe-premium',
    sceneId: 'gaia-5',
    label: 'Café Línea Premium',
    description:
      'Microlote reserva especial de cosecha seleccionada a mano, con cuerpo sedoso, aroma floral y empaque hermético dorado.',
    material: 'Reserva de altura 340 g · Empaque con válvula',
    model: 'cafe-bolsa-verde',
    modelUrl: assetModel('cafe-bolsa-verde'),
    thumbUrl: assetThumb('cafe-bolsa-verde'),
    position: { yaw: '42.15deg', pitch: '-12.3deg' },
    hotspotPosition: { yaw: '42.15deg', pitch: '-6.1deg' },
    zoom: 58,
    price: 32,
    distance: 3.3,
    pitchTopDeg: -6.4,
    pitchBottomDeg: -18.15,
    coverScale: 1.01,
    scaleX: 1.05,
    rotYOffsetDeg: 14,
    brightnessBoost: 1.48,
  },
  {
    id: 'cafe-cafetera',
    sceneId: 'gaia-5',
    label: 'Cafetera Espresso Gaia',
    description:
      'Máquina espresso compacta de 19 bares con calentamiento rápido, cuerpo en aluminio cepillado y bandeja desmontable.',
    material: 'Acero cepillado y polímero térmico · 19 bares',
    model: 'cafe-cafetera',
    modelUrl: assetModel('cafe-cafetera'),
    thumbUrl: assetThumb('cafe-cafetera'),
    position: { yaw: '-28.45deg', pitch: '-14.1deg' },
    hotspotPosition: { yaw: '-28.45deg', pitch: '-7.8deg' },
    zoom: 58,
    price: 189,
    distance: 3.2,
    pitchTopDeg: -8.1,
    pitchBottomDeg: -20.1,
    coverScale: 1.01,
    scaleX: 1.06,
    rotYOffsetDeg: 6,
  },
  {
    id: 'cafe-hoodie',
    sceneId: 'gaia-5',
    label: 'Hoodie Colección Cafetera',
    description:
      'Sudadera beige de corte relajado en algodón orgánico peinado con bordado oficial de Café de Colombia y bolsillo canguro.',
    material: 'Algodón orgánico 380 gsm · Bordado de alta densidad',
    model: 'cafe-hoodie-beige',
    modelUrl: assetModel('cafe-hoodie-beige'),
    thumbUrl: assetThumb('cafe-hoodie-beige'),
    position: { yaw: '-80.45deg', pitch: '-5.4deg' },
    hotspotPosition: { yaw: '-80.45deg', pitch: '5.6deg' },
    zoom: 50,
    price: 68,
    distance: 3.2,
    pitchTopDeg: 5.3,
    pitchBottomDeg: -16.1,
    coverScale: 1.01,
    scaleX: 0.9,
    rotYOffsetDeg: -12,
  },
];

export const BOUTIQUE_STORE_PRODUCTS: StoreProductConfig[] = [
  {
    id: 'boutique-bolso-cafe',
    sceneId: 'gaia-7',
    label: 'Bolso Clásico Tierra',
    description:
      'Cartera estructurada en tono terracota cálido con solapa frontal, asa superior reforzada y broche metálico dorado.',
    material: 'Cuero vegano texturizado · Herrajes en bronce',
    model: 'boutique-bolso-cafe',
    modelUrl: assetModel('boutique-bolso-cafe'),
    thumbUrl: assetThumb('boutique-bolso-cafe'),
    position: { yaw: '39.25deg', pitch: '10.05deg' },
    hotspotPosition: { yaw: '39.25deg', pitch: '13.1deg' },
    zoom: 64,
    price: 145,
    distance: 4.5,
    pitchTopDeg: 12.75,
    pitchBottomDeg: 7.35,
    coverScale: 1.02,
    scaleX: 1.12,
    rotYOffsetDeg: -6,
  },
  {
    id: 'boutique-vestido-vinotinto',
    sceneId: 'gaia-7',
    label: 'Vestido de Noche Vinotinto',
    description:
      'Vestido midi de silueta fluida en tono borgoña profundo con escote en V, cintura ceñida y caída ligera.',
    material: 'Seda sostenible y viscosa orgánica',
    model: 'boutique-vestido-vinotinto',
    modelUrl: assetModel('boutique-vestido-vinotinto'),
    thumbUrl: assetThumb('boutique-vestido-vinotinto'),
    position: { yaw: '-14.8deg', pitch: '-5.9deg' },
    hotspotPosition: { yaw: '-14.8deg', pitch: '7.1deg' },
    zoom: 52,
    price: 210,
    distance: 4.4,
    pitchTopDeg: 6.6,
    pitchBottomDeg: -18.4,
    coverScale: 1.02,
    scaleX: 1.07,
    rotYOffsetDeg: 8,
  },
  {
    id: 'boutique-vestido-gala',
    sceneId: 'gaia-7',
    label: 'Vestido Gala Champagne',
    description:
      'Pieza de alta costura exhibida en maniquí: diseño drapeado en satén champaña con escote fluido y caída escultórica.',
    material: 'Satén de seda reciclada · Confección de autor',
    model: 'boutique-maniqui-vestido',
    modelUrl: assetModel('boutique-maniqui-vestido'),
    thumbUrl: assetThumb('boutique-maniqui-vestido'),
    position: { yaw: '74.9deg', pitch: '-10.8deg' },
    hotspotPosition: { yaw: '74.9deg', pitch: '21.8deg' },
    zoom: 42,
    price: 340,
    distance: 2.35,
    pitchTopDeg: 21.5,
    pitchBottomDeg: -43.0,
    coverScale: 1.02,
    scaleX: 1.08,
    rotYOffsetDeg: 4,
  },
  {
    id: 'boutique-bolso-acolchado',
    sceneId: 'gaia-7',
    label: 'Bolso Acolchado Ámbar',
    description:
      'Bolso de mano en acabado acolchado geométrico tono caramelo con cierre giratorio dorado e interior forrado.',
    material: 'Piel ecológica matelassé · Cierre dorado',
    model: 'boutique-bolso-04',
    modelUrl: assetModel('boutique-bolso-04'),
    thumbUrl: assetThumb('boutique-bolso-04'),
    position: { yaw: '55.1deg', pitch: '10.4deg' },
    hotspotPosition: { yaw: '55.1deg', pitch: '13.5deg' },
    zoom: 64,
    price: 165,
    distance: 4.5,
    pitchTopDeg: 13.15,
    pitchBottomDeg: 7.65,
    coverScale: 1.01,
    scaleX: 1.15,
    rotYOffsetDeg: -10,
  },
  {
    id: 'boutique-collar',
    sceneId: 'gaia-7',
    label: 'Collar Perlas Doradas',
    description:
      'Gargantilla artesanal de doble hilera con cuentas orgánicas luminosas y acabado dorado, exhibida en vitrina central.',
    material: 'Cuentas naturales pulidas · Baño de oro 18k',
    model: 'boutique-collar',
    modelUrl: assetModel('boutique-collar'),
    thumbUrl: assetThumb('boutique-collar'),
    position: { yaw: '14.3deg', pitch: '-15.9deg' },
    hotspotPosition: { yaw: '14.3deg', pitch: '-11.0deg' },
    zoom: 62,
    price: 128,
    distance: 2.8,
    pitchTopDeg: -11.3,
    pitchBottomDeg: -20.6,
    coverScale: 1.02,
    rotYOffsetDeg: -16,
  },
];

export const STORE_PRODUCTS_BY_SCENE: Record<SceneId, StoreProductConfig[]> = {
  'gaia-5': CAFE_STORE_PRODUCTS,
  'gaia-7': BOUTIQUE_STORE_PRODUCTS,
};

const STORE_PRODUCT_BY_MODEL = new Map<string, StoreProductConfig>(
  [...CAFE_STORE_PRODUCTS, ...BOUTIQUE_STORE_PRODUCTS].map((item) => [item.model, item]),
);

export function findStoreProductByModel(model: string): StoreProductConfig | undefined {
  return STORE_PRODUCT_BY_MODEL.get(model);
}
