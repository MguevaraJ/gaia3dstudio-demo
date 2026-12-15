import type { UniQaCategoryId } from '../chat/uni-qa-data';
import type { CartEntry } from '../tour/cart-store';
import type {
  ExperienceConfig,
  Scene,
  SceneCategory,
  SceneId,
  ScenePoint,
  SceneProduct,
} from '../tour/manifest';
import type { OverlaySettingKey, OverlaySettingsState } from '../ui/settings';

export type VrPanelTab = 'map' | 'products' | 'gallery' | 'qa' | 'settings' | 'card';

export interface VrHitRegion {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  onSelect: () => void;
}

export interface VrQuizProgress {
  selected: [number, number];
  submitted: boolean;
}

export interface VrPresentationState {
  slideIndex: number;
}

export interface VrChatMessage {
  author: string;
  text: string;
  isBot: boolean;
}

export interface VrGalleryEntry {
  id: string;
  title: string;
  caption: string;
  kind: 'video' | 'image';
  sceneId: SceneId;
  accent: string;
}

export const GAIA_VR_GALLERY: readonly VrGalleryEntry[] = [
  {
    id: 'video-portico',
    title: 'Recorrido cinemático: Pórtico',
    caption: 'Secuencia aérea por el arco de entrada y la línea luminosa turquesa.',
    kind: 'video',
    sceneId: 'portico',
    accent: '#8cf0e4',
  },
  {
    id: 'img-portico',
    title: 'Vista general · Pórtico de entrada',
    caption: 'Fotografía panorámica del acceso principal a Gaia World.',
    kind: 'image',
    sceneId: 'portico',
    accent: '#9ef5ea',
  },
  {
    id: 'video-paseo',
    title: 'Atmósfera en Paseo central',
    caption: 'Movimiento del agua junto a la cúpula de cristal y estación de Autopago.',
    kind: 'video',
    sceneId: 'punto-2',
    accent: '#f7c873',
  },
  {
    id: 'img-paseo',
    title: 'Cúpula y jardines · Paseo central',
    caption: 'Senderos ajardinados y cascada lateral bajo la cubierta orgánica.',
    kind: 'image',
    sceneId: 'punto-2',
    accent: '#9ef5ea',
  },
  {
    id: 'video-plaza',
    title: 'Show de luces en Plaza Gaia',
    caption: 'Escultura de anillos dorados sobre la fuente circular central.',
    kind: 'video',
    sceneId: 'punto-3',
    accent: '#e8a87c',
  },
  {
    id: 'img-plaza',
    title: 'Escultura central · Plaza Gaia',
    caption: 'Fuente circular, pabellones curvos y pedestal de presentación.',
    kind: 'image',
    sceneId: 'punto-3',
    accent: '#9ef5ea',
  },
];

export const GAIA_VR_SLIDES: readonly {
  kicker: string;
  title: string;
  summary: string;
  metrics: readonly [string, string, string];
  accentHex: number;
}[] = [
  {
    kicker: 'ARQUITECTURA INMERSIVA · 01/03',
    title: 'Ecosistema Comercial 360° & WebXR',
    summary:
      'Recorridos espaciales de carga instantánea con comercio 3D integrado, audio reactivo y soporte nativo para visores de Realidad Virtual.',
    metrics: ['60–90 FPS en visores VR', 'Carga adaptativa por teselas', 'Interacción espacial 6DoF'],
    accentHex: 0x7ef5e7,
  },
  {
    kicker: 'CONVERSIÓN EN TIEMPO REAL · 02/03',
    title: 'Catálogo 3D y Autopago Integrado',
    summary:
      'Inspección de productos dentro del espacio arquitectónico, carrito sincronizado en USD y flujo de compra directo sin abandonar la experiencia.',
    metrics: ['Precios claros + IVA 16%', 'Carrito persistente', 'Recibo físico 3D en tótem'],
    accentHex: 0xf5cb7e,
  },
  {
    kicker: 'ASISTENCIA INTELIGENTE · 03/03',
    title: 'Guía Contextual y Rutas Luminosas',
    summary:
      'Orientación paso a paso entre zonas, narración por voz con atenuación musical automática y desafíos educativos interactivos.',
    metrics: ['Rutas curvas 3D en suelo', 'Locución sincronizada', 'Trivias culturales en vivo'],
    accentHex: 0x8db8ff,
  },
];

export interface VrVolumeSliderBounds {
  minX: number;
  maxX: number;
}

export interface VrPanelState {
  experience: ExperienceConfig;
  panoramaPath: (id: SceneId) => string;
  currentScene: Scene;
  sceneIndex: number;
  totalScenes: number;
  zoneName: string;
  visitorName: string;
  animTimeSec: number;
  panelOpen: boolean;
  activeTab: VrPanelTab;
  selectedCategoryId: string | null;
  pointPickerOpen: boolean;
  productSubView: 'catalog' | 'cart';
  activeGalleryItemId: string | null;
  qaCategory: UniQaCategoryId;
  expandedQaId: string | null;
  gaiaChatHistory: readonly VrChatMessage[];
  overlaySettings: OverlaySettingsState;
  scrollY: number;
  maxScrollY: number;
  cardScrollY: number;
  maxCardScrollY: number;
  activePoint: ScenePoint | null;
  activeProduct: SceneProduct | null;
  activePresentation: VrPresentationState | null;
  checkoutConfirmMessage: string | null;
  quizStateByPoint: Map<ScenePoint, VrQuizProgress>;
  guidedTargetId: SceneId | null;
  guidedTargetName: string | null;
  volume: number;
  muted: boolean;
  volumePopoverMorph: number;
  volumeSliderDragging: boolean;
  voiceStatus: 'idle' | 'loading' | 'playing';
  presenterPlaying: boolean;
  cartItems: readonly CartEntry[];
  cartCount: number;
  cartSubtotalFormatted: string;
  cartTaxFormatted: string;
  cartTotalFormatted: string;
  isSimulator: boolean;
  stereoSplit: boolean;
}

export interface VrPanelActions {
  onClickAgentOrbit(): void;
  onClickAskAgent(): void;
  onClosePanel(): void;
  onDismissTourCard(): void;
  onSelectTab(tab: VrPanelTab): void;
  onSelectCategory(category: SceneCategory | null): void;
  onTogglePointPicker(): void;
  onNavigateScene(sceneId: SceneId): void;
  onGuideToScene(sceneId: SceneId): void;
  onCancelGuide(): void;
  onPrevScene(): void;
  onNextScene(): void;
  onSelectPoint(point: ScenePoint): void;
  onSelectProduct(product: SceneProduct): void;
  onSetProductSubView(view: 'catalog' | 'cart'): void;
  onAddToCart(product: SceneProduct): void;
  onAdjustCartQty(product: SceneProduct, sceneName: string, delta: number): void;
  onQuickCheckout(): void;
  onClearCart(): void;
  onOpenGalleryItem(id: string | null): void;
  onQuizChoose(point: ScenePoint, qIndex: 0 | 1, optIndex: number): void;
  onQuizSubmit(point: ScenePoint): void;
  onToggleVoice(point?: ScenePoint): void;
  onToggleMute(): void;
  onSetVolume(volume: number): void;
  onAdjustVolume(delta: number): void;
  onSelectQaCategory(cat: UniQaCategoryId): void;
  onToggleQaItem(id: string): void;
  onAskGaiaPreset(question: string): void;
  onToggleSetting(key: OverlaySettingKey): void;
  onToggleCleanView(): void;
  onResetSettings(): void;
  onTogglePresenter(): void;
  onSlideStep(delta: -1 | 1): void;
  onScroll(deltaPx: number): void;
  onScrollCard(deltaPx: number): void;
  onToggleStereo(): void;
  onExitVr(): void;
}
