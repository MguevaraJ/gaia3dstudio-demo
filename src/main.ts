import './checkout/kiosk.css';
import './presentation/presentation.css';
import './tablet/tablet.css';
import './ui/entrance-intro.css';
import { createKioskStage } from './checkout/kiosk-stage';
import { createKioskUi } from './checkout/kiosk-ui';
import { createPresentationStage } from './presentation/presentation-stage';
import { createPresentationUi } from './presentation/presentation-ui';
import { createTabletStage } from './tablet/tablet-stage';
import { createCartStore, formatUsd } from './tour/cart-store';
import { scenes, SELF_CHECKOUT_KIOSK, type SceneId, type ScenePoint, type SceneProduct } from './tour/manifest';
import { createEntranceIntro } from './ui/entrance-intro';
import { createGalleryController } from './ui/gallery';
import { createPointQuizController } from './ui/point-quiz';
import { createProductsController } from './ui/products';
import { createRouteGuideController } from './ui/route-guide';
import { createSettingsController } from './ui/settings';
import { bindLazyImage } from './viewer/network-loader';
import { createPanorama, panoramaPath } from './viewer/panorama';

function element<T extends HTMLElement>(id: string) {
  return document.getElementById(id) as T;
}

const entrance = element('entrance');
const entranceForm = element<HTMLFormElement>('entrance-form');
const entranceNameInput = element<HTMLInputElement>('entrance-name');
const entranceSubmit = element<HTMLButtonElement>('entrance-submit');
const entranceImage = element<HTMLImageElement>('entrance-image');
const tour = element('tour');
const viewer = element('viewer');
const sceneNav = element('scene-nav');
const title = element('scene-title');
const progress = element('scene-progress');
const status = element('viewer-status');
const previous = element<HTMLButtonElement>('previous-scene');
const next = element<HTMLButtonElement>('next-scene');
const gaiaFloat = element('gaia-float');
const gaiaOrbit = element<HTMLButtonElement>('gaia-heart-button');
const gaiaButton = element<HTMLButtonElement>('gaia-button');
const gaiaPanel = element('gaia-panel');
const gaiaTabs = element('gaia-tabs');
const mapTab = element<HTMLButtonElement>('gaia-tab-map');
const productsTab = element<HTMLButtonElement>('gaia-tab-products');
const galleryTab = element<HTMLButtonElement>('gaia-tab-gallery');
const chatTab = element<HTMLButtonElement>('gaia-tab-chat');
const settingsTab = element<HTMLButtonElement>('gaia-tab-settings');
const tabs = Array.from(gaiaTabs.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
const panels = tabs.map((tab) => element(tab.getAttribute('aria-controls')!));
const gaiaScene = element('gaia-scene');
const gaiaDescription = element('gaia-description');
const gaiaPoint = element<HTMLSelectElement>('gaia-point');
const gaiaPointControl = element('gaia-point-control');
const gaiaPointPlaceholder = gaiaPoint.options[0];
const gaiaRoute = element<HTMLButtonElement>('gaia-route');
const gaiaRouteLabel = element('gaia-route-label');
const gaiaRouteIcon = document.getElementById('gaia-route-icon')!;
const gaiaTourCard = element('gaia-tour-card');
const gaiaTourTitle = element('gaia-tour-title');
const gaiaTourDescription = element('gaia-tour-description');
const gaiaPointQuiz = element<HTMLFormElement>('gaia-point-quiz');
const gaiaStop = element<HTMLButtonElement>('gaia-stop');
const gaiaRetry = element<HTMLButtonElement>('gaia-retry');
const productCatalog = element('gaia-product-catalog');
const productScene = element('gaia-product-scene');
const productStatus = element('gaia-product-status');
const productList = element('gaia-product-list');
const productDetail = element('gaia-product-detail');
const productTitle = element('gaia-product-title');
const productDescription = element('gaia-product-description');
const productMaterial = element('gaia-product-material');
const productFigure = element('gaia-product-figure');
const productModel = element('gaia-product-model');
const productFallback = element('gaia-product-fallback');
const chatForm = element<HTMLFormElement>('gaia-chat-form');
const chatInput = element<HTMLInputElement>('gaia-question');
const chatMessages = element('gaia-messages');
const chatGreeting = element('gaia-chat-greeting');
const chatSuggestions = element('gaia-chat-suggestions');
const dictateButton = element<HTMLButtonElement>('gaia-dictate');
const dictationStatus = element('gaia-dictation-status');

const VISITOR_STORAGE_KEY = 'gaia-visitor-name';
let visitorName = '';

function setVisitorName(rawName: string) {
  visitorName = rawName.trim().replace(/\s+/g, ' ');
  try {
    if (visitorName) localStorage.setItem(VISITOR_STORAGE_KEY, visitorName);
  } catch {
    // Ignorar restricciones de almacenamiento
  }
  chatGreeting.textContent = visitorName
    ? `¡Hola, ${visitorName}! Soy Gaia, tu guía en el recorrido.`
    : '¡Hola! Soy Gaia, tu guía en el recorrido.';
}

try {
  const savedName = localStorage.getItem(VISITOR_STORAGE_KEY);
  if (savedName) {
    entranceNameInput.value = savedName;
    setVisitorName(savedName);
  }
} catch {
  // Ignorar restricciones de almacenamiento
}

interface Dictation extends EventTarget {
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
}

type DictationConstructor = new () => Dictation;
const { SpeechRecognition, webkitSpeechRecognition } = window as Window & {
  SpeechRecognition?: DictationConstructor;
  webkitSpeechRecognition?: DictationConstructor;
};
const Recognition = SpeechRecognition ?? webkitSpeechRecognition;
let dictation: Dictation | undefined;
if (!Recognition) {
  dictateButton.disabled = true;
  dictateButton.setAttribute('aria-label', 'El dictado no está disponible en este navegador.');
  dictateButton.removeAttribute('aria-pressed');
}

let panorama: ReturnType<typeof createPanorama>;
let activeIndex = 0;
let opening = false;
let failedScene: SceneId | undefined;
let guidedTargetScene: SceneId | null = null;
let autoTour: AbortController | undefined;
let activePoint: ScenePoint | undefined;
let gaiaRest: number | undefined;
let gaiaBounce: Animation | undefined;
let gaiaMorph: Animation | undefined;
let gaiaTrigger = gaiaButton;
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

const pointQuiz = createPointQuizController(gaiaPointQuiz);

const gallery = createGalleryController({
  gridView: element('gaia-gallery-grid-view'),
  list: element('gaia-gallery-list'),
  viewerView: element('gaia-gallery-viewer'),
  stage: element('gaia-gallery-stage'),
  title: element('gaia-gallery-title'),
  caption: element('gaia-gallery-caption'),
  badge: element('gaia-gallery-badge'),
  toggleButton: element<HTMLButtonElement>('gaia-gallery-toggle'),
  closeButtons: [element<HTMLButtonElement>('gaia-gallery-close')],
});

const cartStore = createCartStore();
const allCatalogProducts = scenes.flatMap((s) =>
  s.products.map((product) => ({ product, sceneName: s.name })),
);
let kioskStage: ReturnType<typeof createKioskStage> | undefined;
let presentationStage: ReturnType<typeof createPresentationStage> | undefined;
let tabletStage: ReturnType<typeof createTabletStage> | undefined;

function isGaiaOpen() {
  if (tabletStage?.isEnabled()) {
    return tabletStage.isRaised();
  }
  return gaiaPanel.matches(':popover-open') && !gaiaPanel.inert;
}

async function goToSelfCheckout() {
  if (!panorama || opening) return;
  stopAutoTour();
  closeGaia(false);
  delete tour.dataset.hideKiosk;
  if (scenes[activeIndex].id !== SELF_CHECKOUT_KIOSK.sceneId) {
    const moved = await openScene(SELF_CHECKOUT_KIOSK.sceneId);
    if (!moved) return;
  }
  kioskStage?.setScene(SELF_CHECKOUT_KIOSK.sceneId);
  await kioskStage?.enterFocus();
}

const products = createProductsController({
  panel: gaiaPanel,
  tab: productsTab,
  catalog: productCatalog,
  sceneHeading: productScene,
  statusText: productStatus,
  list: productList,
  cartStore,
  cartView: element('gaia-product-cart'),
  cartOpenButton: element<HTMLButtonElement>('gaia-cart-open'),
  cartCountBadge: element('gaia-cart-count'),
  cartBackButton: element<HTMLButtonElement>('gaia-cart-back'),
  cartTitle: element('gaia-cart-title'),
  cartEmpty: element('gaia-cart-empty'),
  cartList: element('gaia-cart-list'),
  cartSummary: element('gaia-cart-summary'),
  cartCheckoutButton: element<HTMLButtonElement>('gaia-cart-checkout'),
  detail: productDetail,
  backButton: element<HTMLButtonElement>('gaia-product-back'),
  detailAddButton: element<HTMLButtonElement>('gaia-product-detail-add'),
  title: productTitle,
  description: productDescription,
  material: productMaterial,
  figure: productFigure,
  modelContainer: productModel,
  fallback: productFallback,
  canOpen: () => Boolean(panorama && !opening && status.dataset.state === 'ready'),
  onSelectProduct(product) {
    panorama?.setActiveProduct(product);
    if (product) {
      stopAutoTour();
      void kioskStage?.exitFocus(false);
      void presentationStage?.exitFocus(false);
      void pointAt(product, undefined, product.zoom, true);
    } else {
      panorama?.clearPoint();
    }
  },
  onGoToCheckout: () => { void goToSelfCheckout(); },
});

function isMotionReduced() {
  return motion.matches || tour.dataset.reducedMotion === 'true';
}

function onViewMove(yaw: number, pitch: number) {
  if (opening || isMotionReduced() || (yaw === 0 && pitch === 0)) return;
  if (tabletStage?.isEnabled()) {
    tabletStage.onViewMove(yaw, pitch);
    return;
  }
  if (gaiaButton.inert) return;

  gaiaFloat.style.setProperty('--gaia-x', `${Math.max(-24, Math.min(24, -yaw * 255))}px`);
  gaiaFloat.style.setProperty('--gaia-y', `${Math.max(-16, Math.min(16, pitch * 190))}px`);

  window.clearTimeout(gaiaRest);
  gaiaRest = window.setTimeout(() => {
    gaiaFloat.style.removeProperty('--gaia-x');
    gaiaFloat.style.removeProperty('--gaia-y');
  }, 190);
}

let mapThumbsHydrated = false;
const mapThumbnails: Array<{ img: HTMLImageElement; src: string }> = [];

function hydrateMapThumbnails() {
  if (mapThumbsHydrated) return;
  mapThumbsHydrated = true;
  for (const { img, src } of mapThumbnails) {
    bindLazyImage(img, src);
  }
}

const buttons = scenes.map((scene) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'scene-button';
  const thumbnail = document.createElement('img');
  thumbnail.alt = '';
  thumbnail.width = 384;
  thumbnail.height = 216;
  thumbnail.loading = 'lazy';
  thumbnail.decoding = 'async';
  mapThumbnails.push({ img: thumbnail, src: `${panoramaPath(scene.id)}/thumb.jpg` });
  const name = document.createElement('span');
  name.textContent = scene.name;
  button.append(thumbnail, name);
  const warm = () => panorama?.warmScene(scene.id);
  button.addEventListener('pointerenter', warm, { passive: true });
  button.addEventListener('focus', warm, { passive: true });
  button.addEventListener('touchstart', warm, { passive: true });
  button.addEventListener('click', () => guideToScene(scene.id));
  sceneNav.append(button);
  return button;
});

const routeGuide = createRouteGuideController({
  viewerContainer: viewer,
  mapNav: sceneNav,
  sceneButtons: buttons,
  onCancelGuide: () => {
    guidedTargetScene = null;
    routeGuide.setGuide(scenes[activeIndex].id, null);
    panorama?.requestRender();
  },
});

function guideToScene(targetId: SceneId) {
  if (!panorama || opening || status.dataset.state !== 'ready') return;
  stopAutoTour();
  const currentId = scenes[activeIndex].id;
  if (targetId === currentId) {
    guidedTargetScene = null;
    routeGuide.setGuide(currentId, null);
    panorama.requestRender();
    return;
  }
  guidedTargetScene = targetId;
  const step = routeGuide.setGuide(currentId, targetId);
  if (!step) return;
  panorama.warmScene(step.nextStepId);
  void kioskStage?.exitFocus(false);
  void presentationStage?.exitFocus(false);
  void panorama.panToward(step.linkPosition);
  panorama.requestRender();
  const targetName = scenes.find((s) => s.id === targetId)?.name ?? targetId;
  const nextName = scenes.find((s) => s.id === step.nextStepId)?.name ?? step.nextStepId;
  status.textContent = step.nextStepId === targetId
    ? `Línea guía trazada hacia ${targetName}.`
    : `Línea guía hacia ${targetName} (pasando por ${nextName}).`;
}

function setStatus(state: 'loading' | 'ready' | 'error', message: string) {
  status.dataset.state = state;
  status.textContent = message;
  viewer.setAttribute('aria-busy', String(state === 'loading'));
  gaiaPoint.disabled = !panorama || state !== 'ready';
  products.syncState(state);
  updateTourControls();
  gaiaRetry.hidden = state !== 'error' || !failedScene;
}

function showTourDetails(name: string, description = '') {
  gaiaTourTitle.textContent = name;
  gaiaTourDescription.textContent = description;
  gaiaTourDescription.hidden = !description;
  return description ? `${name}. ${description}` : name;
}

function showScene(id: SceneId) {
  activeIndex = scenes.findIndex((scene) => scene.id === id);
  const scene = scenes[activeIndex];
  title.textContent = scene.name;
  progress.textContent = `${String(activeIndex + 1).padStart(2, '0')} / ${String(scenes.length).padStart(2, '0')}`;
  previous.disabled = activeIndex === 0;
  next.disabled = activeIndex === scenes.length - 1;
  gaiaScene.textContent = scene.name;
  gaiaDescription.textContent = scene.description;
  gaiaPointControl.hidden = scene.points.length === 0;
  gaiaPoint.replaceChildren(gaiaPointPlaceholder, ...scene.points.map(({ label }) => new Option(label)));
  gaiaPoint.selectedIndex = 0;
  products.setScene(scene.name, scene.products);
  kioskStage?.setScene(id);
  presentationStage?.setScene(id);
  if (guidedTargetScene === id) {
    guidedTargetScene = null;
  }
  const activeStep = routeGuide.setGuide(id, guidedTargetScene);
  if (activeStep && panorama) {
    void panorama.panToward(activeStep.linkPosition);
    panorama.requestRender();
  }
  buttons.forEach((button, index) => {
    const active = index === activeIndex;
    if (active) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  });
  setStatus(
    'ready',
    autoTour
      ? showTourDetails(scene.name, scene.description)
      : visitorName
        ? `${scene.name} listo para explorar, ${visitorName}.`
        : `${scene.name} listo para explorar.`,
  );
}

async function openScene(id: SceneId, automatic = false) {
  if (!automatic) stopAutoTour();
  if (!panorama || opening) return false;
  const retry = status.dataset.state === 'error';
  if (status.dataset.state === 'ready' && id === scenes[activeIndex].id) return true;
  const name = scenes.find((scene) => scene.id === id)?.name ?? id;
  opening = true;
  kioskStage?.setTransitioning(true);
  presentationStage?.setTransitioning(true);
  const message = `Cargando ${name}…`;
  if (automatic) showTourDetails(message);
  setStatus('loading', message);
  try {
    if (!await panorama.goTo(id, retry)) throw new Error('Carga interrumpida');
    failedScene = undefined;
    return true;
  } catch {
    failedScene = id;
    gaiaRetry.textContent = `Reintentar cargar ${name}`;
    setStatus('error', `No se pudo cargar ${name}. Toca el corazón para reintentar desde el mapa.`);
    return false;
  } finally {
    opening = false;
    kioskStage?.setTransitioning(false);
    presentationStage?.setTransitioning(false);
  }
}

previous.addEventListener('pointerenter', () => {
  if (activeIndex > 0) panorama?.warmScene(scenes[activeIndex - 1].id);
}, { passive: true });
previous.addEventListener('click', () => openScene(scenes[activeIndex - 1].id));

next.addEventListener('pointerenter', () => {
  if (activeIndex < scenes.length - 1) panorama?.warmScene(scenes[activeIndex + 1].id);
}, { passive: true });
next.addEventListener('click', () => openScene(scenes[activeIndex + 1].id));

function bounceGaia() {
  if (isMotionReduced()) return;
  gaiaBounce?.cancel();
  gaiaBounce = gaiaOrbit.animate([
    { translate: '0 0', easing: 'ease-out' },
    { translate: '0 -12px', offset: .3, easing: 'ease-in' },
    { translate: '0 0', offset: .6, easing: 'ease-out' },
    { translate: '0 -4px', offset: .8, easing: 'ease-in' },
    { translate: '0 0' },
  ], 420);
}

const settings = createSettingsController({
  container: element('gaia-settings'),
  tourRoot: tour,
  getVisitorName: () => visitorName,
  onVisitorNameChange(name) {
    setVisitorName(name);
    entranceNameInput.value = visitorName;
  },
  onSettingChange(key, enabled) {
    if (key === 'kiosk') {
      if (!enabled && kioskStage?.isFocused()) {
        void kioskStage.exitFocus(true);
      }
      if (!enabled && presentationStage?.isFocused()) {
        void presentationStage.exitFocus(true);
      }
      kioskStage?.setScene(scenes[activeIndex].id);
      presentationStage?.setScene(scenes[activeIndex].id);
    } else if (key === 'points' && !enabled) {
      clearActivePoint();
    } else if (key === 'products' && !enabled) {
      panorama?.setActiveProduct(undefined);
    } else if (key === 'tabletMode') {
      applyTabletMode(enabled, true);
    }
    panorama?.requestRender();
  },
  onCenterCamera() {
    if (!panorama || opening) return;
    stopAutoTour();
    void kioskStage?.exitFocus(false);
    void presentationStage?.exitFocus(false);
    panorama.showOverview();
    status.textContent = 'Vista 360° centrada.';
  },
  onResetGaiaPosition() {
    delete gaiaFloat.dataset.customPos;
    gaiaFloat.style.removeProperty('--gaia-user-left');
    gaiaFloat.style.removeProperty('--gaia-user-top');
    if (gaiaPanel.matches(':popover-open')) {
      window.requestAnimationFrame(setGaiaOrigin);
    }
    status.textContent = 'Posición del botón Gaia restaurada.';
  },
});

function selectTab(selectedTab: HTMLButtonElement) {
  if (selectedTab !== chatTab) cancelDictation();
  if (selectedTab !== productsTab) products.reset();
  if (selectedTab !== galleryTab) gallery.reset();
  if (selectedTab === mapTab) hydrateMapThumbnails();
  if (selectedTab === productsTab) products.ensurePreviews();
  if (selectedTab === galleryTab) gallery.ensureRendered();
  if (selectedTab === settingsTab) settings.syncVisitorName();
  tabs.forEach((tab, index) => {
    const selected = tab === selectedTab;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    panels[index].hidden = !selected;
  });
  gaiaPanel.scrollTop = 0;
}

function morphGaia(expanding: boolean, returningFrom?: DOMRect) {
  const style = getComputedStyle(gaiaPanel);
  const current = {
    transform: style.transform,
    borderRadius: style.borderRadius,
    '--gaia-details': style.getPropertyValue('--gaia-details'),
  };
  gaiaMorph?.cancel();
  if (isMotionReduced()) return;

  const panel = gaiaPanel.getBoundingClientRect();
  function frameAt(rect: DOMRect, details: string) {
    const scaleX = rect.width / panel.width;
    const scaleY = rect.height / panel.height;
    const radius = Math.min(18, rect.height / 2);
    return {
      transform: `translate(${rect.left - panel.left}px, ${rect.top - panel.top}px) scale(${scaleX}, ${scaleY})`,
      borderRadius: `${radius / scaleX}px / ${radius / scaleY}px`,
      '--gaia-details': details,
    };
  }
  const anchor = gaiaPanel.dataset.placement === 'above' ? gaiaOrbit : gaiaButton;
  const compact = frameAt(anchor.getBoundingClientRect(), '0');
  const expanded = { transform: 'none', borderRadius: '18px', '--gaia-details': '1' };
  const start = returningFrom ? frameAt(returningFrom, current['--gaia-details']) : compact;
  gaiaMorph = gaiaPanel.animate(expanding ? [start, expanded] : [current, compact], {
    duration: 260,
    easing: 'cubic-bezier(.2, .7, .25, 1)',
    fill: expanding ? 'none' : 'forwards',
  });
  return gaiaMorph;
}

function clampGaiaPosition(x: number, y: number) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const floatRect = gaiaFloat.getBoundingClientRect();
  const halfW = (floatRect.width || 120) / 2;
  const halfH = (floatRect.height || 120) / 2;
  const edgePad = 14;
  const minX = halfW + edgePad;
  const maxX = Math.max(minX, vw - halfW - edgePad);
  const minY = halfH + edgePad;
  const maxY = Math.max(minY, vh - halfH - edgePad);
  return {
    x: Math.min(maxX, Math.max(minX, x)),
    y: Math.min(maxY, Math.max(minY, y)),
  };
}

function applyGaiaCustomPos(x: number, y: number) {
  gaiaFloat.dataset.customPos = 'true';
  gaiaFloat.style.setProperty('--gaia-user-left', `${Math.round(x)}px`);
  gaiaFloat.style.setProperty('--gaia-user-top', `${Math.round(y)}px`);
}

function setGaiaOrigin() {
  const heartRect = gaiaOrbit.getBoundingClientRect();
  const btnRect = gaiaButton.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const gap = 8;
  const edgePad = 16;
  const spaceAbove = heartRect.top - gap - edgePad;
  const spaceBelow = vh - (heartRect.bottom + gap) - edgePad;
  const placeAbove = spaceAbove > spaceBelow;
  const originX = Math.max(12, Math.min(btnRect.x, vw - Math.min(480, vw - 24) - 12));
  const originY = placeAbove
    ? Math.max(edgePad + 120, heartRect.top - gap)
    : Math.min(vh - edgePad - 120, heartRect.bottom + gap);
  gaiaPanel.dataset.placement = placeAbove ? 'above' : 'below';
  gaiaPanel.style.setProperty('--gaia-origin-x', `${Math.round(originX)}px`);
  gaiaPanel.style.setProperty('--gaia-origin-y', `${Math.round(originY)}px`);
}

window.addEventListener('resize', () => {
  if (gaiaFloat.dataset.customPos === 'true') {
    const floatRect = gaiaFloat.getBoundingClientRect();
    const clamped = clampGaiaPosition(
      floatRect.left + floatRect.width / 2,
      floatRect.top + floatRect.height / 2,
    );
    applyGaiaCustomPos(clamped.x, clamped.y);
  }
  if (gaiaPanel.matches(':popover-open')) setGaiaOrigin();
});

let gaiaDragPointerId: number | null = null;
let gaiaDragStartX = 0;
let gaiaDragStartY = 0;
let gaiaInitialCenterX = 0;
let gaiaInitialCenterY = 0;
let gaiaLastMoveX = 0;
let gaiaLastMoveY = 0;
let gaiaTiltAngle = 0;
let gaiaDragged = false;

function settleGaiaDrag(finalTilt: number) {
  if (isMotionReduced()) return;
  gaiaBounce?.cancel();
  const rebound = Math.max(-10, Math.min(10, -finalTilt * 0.45 || -4));
  gaiaBounce = gaiaOrbit.animate([
    { scale: '1.1', rotate: `${finalTilt.toFixed(1)}deg`, translate: '0 -4px', easing: 'cubic-bezier(.22, 1, .36, 1)' },
    { scale: '0.93 1.06', rotate: `${rebound.toFixed(1)}deg`, translate: '0 3px', offset: 0.42, easing: 'ease-out' },
    { scale: '1.03 0.97', rotate: `${(-rebound * 0.4).toFixed(1)}deg`, translate: '0 -2px', offset: 0.72, easing: 'ease-in-out' },
    { scale: '1', rotate: '0deg', translate: '0 0' },
  ], 460);
}

gaiaFloat.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 && event.pointerType === 'mouse') return;
  const target = event.target as Element;
  if (!gaiaOrbit.contains(target) && !gaiaButton.contains(target)) return;
  if (gaiaPanel.matches(':popover-open') && !gaiaPanel.inert) return;
  event.stopPropagation();
  const rect = gaiaFloat.getBoundingClientRect();
  gaiaDragPointerId = event.pointerId;
  gaiaDragStartX = event.clientX;
  gaiaDragStartY = event.clientY;
  gaiaLastMoveX = event.clientX;
  gaiaLastMoveY = event.clientY;
  gaiaTiltAngle = 0;
  gaiaInitialCenterX = rect.left + rect.width / 2;
  gaiaInitialCenterY = rect.top + rect.height / 2;
  gaiaDragged = false;
  gaiaFloat.dataset.pressed = 'true';
});

window.addEventListener('pointermove', (event) => {
  if (gaiaDragPointerId === null || event.pointerId !== gaiaDragPointerId) return;
  const dx = event.clientX - gaiaDragStartX;
  const dy = event.clientY - gaiaDragStartY;
  if (!gaiaDragged && Math.hypot(dx, dy) > 6) {
    gaiaDragged = true;
    gaiaFloat.dataset.dragging = 'true';
  }
  if (gaiaDragged) {
    event.preventDefault();
    const vx = event.clientX - gaiaLastMoveX;
    const vy = event.clientY - gaiaLastMoveY;
    gaiaLastMoveX = event.clientX;
    gaiaLastMoveY = event.clientY;
    const targetTilt = Math.max(-20, Math.min(20, vx * 1.15));
    gaiaTiltAngle = gaiaTiltAngle * 0.55 + targetTilt * 0.45;
    const liftY = Math.max(-7, Math.min(7, vy * 0.35 - 3));
    gaiaFloat.style.setProperty('--gaia-drag-tilt', `${gaiaTiltAngle.toFixed(1)}deg`);
    gaiaFloat.style.setProperty('--gaia-drag-lift', `${liftY.toFixed(1)}px`);
    const clamped = clampGaiaPosition(gaiaInitialCenterX + dx, gaiaInitialCenterY + dy);
    applyGaiaCustomPos(clamped.x, clamped.y);
  }
});

function endGaiaDrag(event: PointerEvent) {
  if (gaiaDragPointerId === null || event.pointerId !== gaiaDragPointerId) return;
  const wasDragging = gaiaDragged;
  const lastTilt = gaiaTiltAngle;
  gaiaDragPointerId = null;
  gaiaTiltAngle = 0;
  delete gaiaFloat.dataset.pressed;
  delete gaiaFloat.dataset.dragging;
  gaiaFloat.style.removeProperty('--gaia-drag-tilt');
  gaiaFloat.style.removeProperty('--gaia-drag-lift');
  if (wasDragging) settleGaiaDrag(lastTilt);
}
window.addEventListener('pointerup', endGaiaDrag);
window.addEventListener('pointercancel', endGaiaDrag);

function applyTabletMode(enabled: boolean, keepOpenOnSwitch = false) {
  if (!tabletStage) return;
  const wasOpen = isGaiaOpen();
  const activeTab = tabs.find((t) => t.getAttribute('aria-selected') === 'true') ?? mapTab;
  gaiaMorph?.cancel();
  if (enabled) {
    gaiaPanel.inert = false;
    gaiaFloat.style.removeProperty('translate');
    gaiaButton.setAttribute('aria-expanded', 'false');
    gaiaOrbit.setAttribute('aria-expanded', 'false');
    tabletStage.setEnabled(true);
    selectTab(activeTab);
    if (keepOpenOnSwitch && wasOpen) {
      tabletStage.setRaised(true);
    }
    status.textContent = 'Modo Tablet en mano 3D activado.';
  } else {
    tabletStage.setEnabled(false);
    gaiaPanel.inert = false;
    if (keepOpenOnSwitch && wasOpen) {
      openGaiaTab(activeTab, gaiaOrbit, true);
    }
    status.textContent = 'Menú flotante clásico de Gaia activado.';
  }
  updateTourControls();
}

function openGaiaTab(tab: HTMLButtonElement, trigger = gaiaOrbit, focusTab = true) {
  if (tabletStage?.isEnabled()) {
    gaiaPanel.inert = false;
    selectTab(tab);
    if (!tabletStage.isRaised()) {
      tabletStage.setRaised(true);
    }
    updateTourControls();
    if (focusTab) tab.focus({ preventScroll: true });
    return;
  }
  const alreadyOpen = gaiaPanel.matches(':popover-open');
  const returningFrom = gaiaPanel.inert ? gaiaPanel.getBoundingClientRect() : undefined;
  gaiaTrigger = trigger;
  gaiaPanel.inert = false;
  selectTab(tab);
  if (!alreadyOpen) {
    gaiaFloat.style.translate = getComputedStyle(gaiaFloat).translate;
    gaiaButton.inert = true;
    gaiaButton.setAttribute('aria-expanded', 'true');
    gaiaOrbit.setAttribute('aria-expanded', 'true');
    setGaiaOrigin();
    gaiaPanel.showPopover();
  }
  if (focusTab) tab.focus({ preventScroll: true });
  if (!alreadyOpen || returningFrom) morphGaia(true, returningFrom);
}

for (const [trigger, tab] of [[gaiaOrbit, mapTab], [gaiaButton, chatTab]]) {
  trigger.addEventListener('click', (event) => {
    if (gaiaDragged) {
      gaiaDragged = false;
      event.stopPropagation();
      event.preventDefault();
      return;
    }
    if (trigger.inert) return;
    const alreadyOpen = isGaiaOpen();
    bounceGaia();
    if (alreadyOpen) {
      closeGaia();
      return;
    }
    openGaiaTab(tab, trigger);
  });
}

function closeGaia(restoreFocus = true) {
  if (tabletStage?.isEnabled()) {
    if (!tabletStage.isRaised()) return;
    cancelDictation();
    activePoint = undefined;
    panorama?.setActiveProduct(undefined);
    panorama?.clearPoint();
    tabletStage.setRaised(false);
    products.reset();
    gallery.reset();
    updateTourControls();
    if (restoreFocus) {
      viewer.focus({ preventScroll: true });
    }
    return;
  }
  if (!gaiaPanel.matches(':popover-open') || gaiaPanel.inert) return;
  cancelDictation();
  activePoint = undefined;
  panorama?.setActiveProduct(undefined);
  panorama?.clearPoint();
  gaiaPanel.inert = true;
  const exit = morphGaia(false);
  const finish = () => {
    if (exit && gaiaMorph !== exit) return;
    gaiaPanel.hidePopover();
    products.reset();
    gallery.reset();
    exit?.cancel();
    gaiaPanel.inert = false;
    updateTourControls();
    gaiaFloat.style.removeProperty('translate');
    gaiaButton.setAttribute('aria-expanded', 'false');
    gaiaOrbit.setAttribute('aria-expanded', 'false');
    if (restoreFocus && (document.activeElement === document.body || gaiaPanel.contains(document.activeElement))) {
      gaiaTrigger.focus({ preventScroll: true });
    }
  };
  if (exit) exit.onfinish = finish;
  else finish();
}

function clearActivePoint() {
  if (!activePoint || autoTour) return;
  activePoint = undefined;
  panorama?.clearPoint();
  updateTourControls();
}

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  if (isGaiaOpen()) {
    if (gaiaPoint.matches(':is(:open)')) return;
    event.preventDefault();
    closeGaia();
  } else if (activePoint && !autoTour) {
    event.preventDefault();
    clearActivePoint();
  }
});
function dismissGaiaOutside(event: Event) {
  const target = event.target as Element;
  if (target.closest?.('.product-hotspot, .point-hotspot, .kiosk-hotspot, .tablet-screen')) return;
  if (!gaiaPanel.contains(target) && !gaiaTourCard.contains(target) && !gaiaOrbit.contains(target) && !gaiaButton.contains(target)) {
    closeGaia();
    clearActivePoint();
  }
}
document.addEventListener('click', dismissGaiaOutside, true);
document.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'touch' || (activePoint && !autoTour && !isGaiaOpen())) {
    dismissGaiaOutside(event);
  }
}, { capture: true, passive: true });

gaiaTabs.addEventListener('click', (event) => {
  const tab = (event.target as Element).closest('button');
  if (tab && tabs.includes(tab)) selectTab(tab);
});

gaiaTabs.addEventListener('keydown', (event) => {
  const index = tabs.indexOf(event.target as HTMLButtonElement);
  if (index < 0) return;
  let target: number;
  switch (event.key) {
    case 'ArrowLeft': target = (index + tabs.length - 1) % tabs.length; break;
    case 'ArrowRight': target = (index + 1) % tabs.length; break;
    case 'Home': target = 0; break;
    case 'End': target = tabs.length - 1; break;
    default: return;
  }
  event.preventDefault();
  selectTab(tabs[target]);
  tabs[target].focus();
});

function returnToViewer() {
  closeGaia(false);
  viewer.focus({ preventScroll: true });
}

async function pointAt(point: ScenePoint, signal?: AbortSignal, zoom?: number, persistent = false) {
  if (signal?.aborted) return false;
  const { id } = scenes[activeIndex];
  panorama.clearPoint();
  const message = persistent ? `Gaia señala ${point.label}.` : showTourDetails(point.label, point.description);
  if (!persistent) {
    activePoint = point;
    gaiaFloat.style.removeProperty('translate');
    updateTourControls();
  }
  const clearCard = () => {
    if (activePoint === point && !isGaiaOpen()) {
      activePoint = undefined;
      updateTourControls();
    }
  };
  if (!await panorama.pointAt(point, zoom, persistent, clearCard) || signal?.aborted || opening || id !== scenes[activeIndex].id) {
    clearCard();
    return false;
  }
  status.textContent = message;
  return true;
}

gaiaPoint.addEventListener('change', () => {
  const { points } = scenes[activeIndex];
  const point = points[gaiaPoint.selectedIndex - 1];
  gaiaPoint.selectedIndex = 0;
  if (!point || !panorama || opening || status.dataset.state !== 'ready') return;
  stopAutoTour();
  returnToViewer();
  void pointAt(point);
});

function updateTourControls() {
  const showCard = Boolean(autoTour || activePoint);
  pointQuiz.render(activePoint, Boolean(autoTour));
  gaiaRouteLabel.textContent = autoTour ? 'Detener tour automático' : 'Iniciar tour automático';
  gaiaRouteIcon.setAttribute('d', autoTour ? 'M5 5h14v14H5z' : 'M7 4v16l13-8z');
  gaiaRoute.disabled = !autoTour && (!panorama || status.dataset.state !== 'ready');
  gaiaStop.hidden = !autoTour;
  const panelOpen = isGaiaOpen();
  gaiaButton.inert = showCard || panelOpen;
  const cardWasHidden = gaiaTourCard.hidden;
  gaiaTourCard.hidden = !showCard;
  if (!tabletStage?.isEnabled() && panelOpen && cardWasHidden !== gaiaTourCard.hidden) setGaiaOrigin();
}

function stopAutoTour(message = 'Tour automático detenido.') {
  if (!autoTour) return;
  autoTour.abort();
  autoTour = undefined;
  panorama.clearPoint();
  if (document.activeElement === gaiaStop) viewer.focus({ preventScroll: true });
  updateTourControls();
  if (status.dataset.state === 'ready') status.textContent = message;
}

function waitForTour(milliseconds: number, signal: AbortSignal) {
  if (signal.aborted) return;
  return new Promise<void>((resolve) => {
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    }, milliseconds);
    function cancel() {
      window.clearTimeout(timer);
      resolve();
    }
    signal.addEventListener('abort', cancel, { once: true });
  });
}

gaiaRoute.addEventListener('click', async () => {
  if (autoTour) {
    stopAutoTour();
    return;
  }
  if (!panorama || opening || status.dataset.state !== 'ready') return;

  const start = activeIndex;
  const { signal } = autoTour = new AbortController();
  const { name, description } = scenes[start];
  status.textContent = showTourDetails(name, description);
  gaiaFloat.style.removeProperty('translate');
  updateTourControls();
  closeGaia(false);
  gaiaStop.focus({ preventScroll: true });
  let completed = false;

  try {
    panorama.showOverview();
    for (let offset = 0; offset < scenes.length; offset++) {
      if (signal.aborted) return;
      const scene = scenes[(start + offset) % scenes.length];
      // shortcut: a pending scene load can finish after stopping, cancel it when the viewer exposes a public API.
      if (offset && !await openScene(scene.id, true)) return;
      await waitForTour(2500, signal);
      if (signal.aborted) return;
      for (const point of scene.points) {
        if (!await pointAt(point, signal)) return;
        await waitForTour(3000, signal);
        if (signal.aborted) return;
      }
    }
    completed = true;
  } finally {
    if (!signal.aborted) stopAutoTour(completed ? 'Tour automático completado.' : undefined);
  }
});
gaiaStop.addEventListener('click', () => stopAutoTour());

gaiaRetry.addEventListener('click', () => {
  if (!failedScene || opening) return;
  returnToViewer();
  void openScene(failedScene);
});

function normalizeQuestion(text: string) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function answerQuestion(question: string) {
  const scene = scenes[activeIndex];
  const query = normalizeQuestion(question);
  const vocative = visitorName ? `, ${visitorName}` : '';
  const lead = visitorName ? `${visitorName}, ` : '';
  const matchedProduct = scene.products.find((product) =>
    query.includes(normalizeQuestion(product.label)) ||
    product.label.split(' ').some((word) => word.length > 3 && query.includes(normalizeQuestion(word))),
  );
  if (matchedProduct) {
    return `${lead}${matchedProduct.label} (${formatUsd(matchedProduct.price)}): ${matchedProduct.description} Material: ${matchedProduct.material}. Puedes agregarlo al carrito y pagarlo en el Autopago de Paseo central.`;
  }
  if (/\b(autopago|pagar|pago|comprar|compra|carrito|precio\w*|cuest\w*|tarjeta)\b/.test(query)) {
    const { itemCount, total } = cartStore.getTotals();
    const cartInfo = itemCount > 0 ? `Llevas ${itemCount} en tu carrito (${formatUsd(total)} IVA incl.). ` : '';
    return `${lead}${cartInfo}En Paseo central encontrarás el tótem físico de Autopago Gaia junto al escaparate izquierdo: acércate y toca su pantalla para pagar con tarjeta.`;
  }
  if (/\b(hola|buenas|saludos|quien eres|mi nombre|como me llamo)\b/.test(query)) {
    return `¡Hola${vocative}! Soy Gaia, tu guía en este recorrido. Estamos en ${scene.name}; pregúntame qué vemos aquí, qué puntos destacan, qué productos 3D hay o adónde ir.`;
  }
  if (scene.products.length && /\b(productos?|objetos?|modelos?|3d|material\w*|catalog\w*)\b/.test(query)) {
    return `${visitorName ? `${visitorName}, en` : 'En'} ${scene.name} puedes inspeccionar en 3D: ${scene.products.map((product) => `${product.label} (${product.material.toLowerCase()})`).join(' y ')}. Abre la pestaña Productos o toca sus iconos en el panorama.`;
  }
  if (/\b(ir|adonde|siguiente|ruta|destino|seguir|continuar)\b/.test(query)) {
    const nextPlaces = scene.links.map(({ nodeId }) => scenes.find(({ id }) => id === nodeId)?.name);
    return `Desde ${scene.name}${vocative} puedes ir a ${nextPlaces.join(' o ')} con las flechas del panorama. En la pestaña Mapa puedes elegir cualquier escena.`;
  }
  if (scene.points.length && (/\b(destaca\w*|puntos? de interes|senala\w*)\b/.test(query) ||
    scene.points.some((point) => query.includes(normalizeQuestion(point.label.split(' ')[0]))))) {
    return `Puedes señalar estos puntos${vocative}: ${scene.points.map((point) => point.label).join(', ')}. Abre Mapa, toca «Señalar» y elige uno.`;
  }
  if (/\b(aqui|lugar|ver|describ\w*|donde|estoy|escena)\b/.test(query)) {
    return `Estás en ${scene.name}${vocative}. ${scene.description}`;
  }
  return `${visitorName ? `${visitorName}, en` : 'En'} esta demo puedo contarte qué hay en el lugar, qué puntos destacan, qué productos 3D hay y adónde puedes ir.`;
}

function postQuestion(question: string) {
  function bubble(author: string, text: string, className: string) {
    const message = document.createElement('p');
    message.className = className;
    const label = document.createElement('span');
    label.className = 'sr-only';
    label.textContent = `${author}: `;
    message.append(label, text);
    return message;
  }

  const reply = answerQuestion(question);
  const userMessage = bubble(visitorName || 'Tú', question, 'gaia-user-message');
  const typing = document.createElement('p');
  typing.className = 'gaia-typing';
  typing.setAttribute('aria-label', 'Gaia está escribiendo');
  typing.innerHTML = '<span></span><span></span><span></span>';

  chatSuggestions.before(userMessage, typing);
  chatMessages.scrollTop = chatMessages.scrollHeight;

  window.setTimeout(() => {
    typing.replaceWith(bubble('Gaia', reply, 'gaia-bot-message'));
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }, 620);
}

chatForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const question = chatInput.value.trim();
  if (!question) return;

  cancelDictation();
  postQuestion(question);
  chatForm.reset();
  chatInput.focus();
});

chatSuggestions.addEventListener('click', (event) => {
  const button = (event.target as Element).closest('button');
  if (button?.textContent) postQuestion(button.textContent.trim());
});

function resetDictation(message?: string) {
  dictation = undefined;
  if (Recognition) dictateButton.setAttribute('aria-pressed', 'false');
  if (message !== undefined) dictationStatus.textContent = message;
}

function cancelDictation() {
  const current = dictation;
  resetDictation('');
  current?.abort();
}

window.addEventListener('pagehide', cancelDictation);

dictateButton.addEventListener('click', () => {
  if (dictation) {
    dictation.stop();
    return;
  }
  if (!Recognition) return;

  const session = new Recognition();
  let reportedOutcome = false;
  session.lang = 'es-ES';
  session.addEventListener('start', () => {
    if (dictation === session) dictationStatus.textContent = 'Escuchando… Pulsa el botón de dictado para terminar.';
  });
  session.addEventListener('result', (event) => {
    if (dictation !== session) return;
    const { results, resultIndex } = event as Event & { results: SpeechRecognitionResultList; resultIndex: number };
    const transcript = results[resultIndex]?.[0]?.transcript.trim();
    if (!transcript) return;
    reportedOutcome = true;
    const draft = chatInput.value;
    const separator = draft && !/\s$/.test(draft) ? ' ' : '';
    const available = chatInput.maxLength - draft.length - separator.length;
    if (available <= 0) {
      dictationStatus.textContent = 'La pregunta alcanzó el límite de caracteres.';
      return;
    }
    chatInput.value = draft + separator + transcript.slice(0, available);
    dictationStatus.textContent = transcript.length > available
      ? 'El dictado se recortó al límite de caracteres.'
      : 'Dictado listo. Puedes editarlo y enviarlo.';
    if (document.activeElement === dictateButton) chatInput.focus();
  });
  session.addEventListener('error', (event) => {
    if (dictation !== session) return;
    reportedOutcome = true;
    const { error } = event as Event & { error: string };
    const messages: Record<string, string> = {
      'not-allowed': 'Permite el acceso al micrófono para dictar.',
      'service-not-allowed': 'El navegador bloqueó el servicio de dictado.',
      'audio-capture': 'No se pudo acceder al micrófono.',
      'no-speech': 'No se detectó voz. Puedes intentarlo otra vez.',
      network: 'El dictado perdió la conexión. Puedes intentarlo otra vez.',
    };
    dictationStatus.textContent = messages[error] ?? 'No se pudo completar el dictado. Puedes escribir tu pregunta.';
  });
  session.addEventListener('end', () => {
    if (dictation === session) resetDictation(reportedOutcome ? undefined : 'Dictado terminado.');
  });

  dictation = session;
  dictateButton.setAttribute('aria-pressed', 'true');
  dictationStatus.textContent = 'Activando el micrófono…';
  try {
    session.start();
  } catch {
    resetDictation('No se pudo iniciar el dictado. Puedes escribir tu pregunta.');
  }
});

showScene(scenes[0].id);
setStatus('loading', 'Cargando el recorrido…');
let firstScene: Promise<boolean> | undefined;
try {
  panorama = createPanorama(
    viewer,
    openScene,
    showScene,
    onViewMove,
    (product) => {
      if (!panorama || opening || status.dataset.state !== 'ready') return;
      stopAutoTour();
      openGaiaTab(productsTab, gaiaOrbit, false);
      products.open(product);
    },
    (point) => {
      if (!panorama || opening || status.dataset.state !== 'ready') return;
      stopAutoTour();
      returnToViewer();
      void pointAt(point);
    },
  );
  const kioskUi = createKioskUi({
    cartStore,
    catalog: allCatalogProducts,
    getVisitorName: () => visitorName,
    isFocused: () => kioskStage?.isFocused() ?? false,
    onRequestFocus: () => {
      stopAutoTour();
      closeGaia(false);
      void kioskStage?.enterFocus();
    },
    onRequestExit: () => { void kioskStage?.exitFocus(true); },
    onLedChange: (led) => kioskStage?.setLedState(led),
    onCardReaderChange: (active) => kioskStage?.setCardReaderActive(active),
    onReceiptChange: (visible) => kioskStage?.setReceiptVisible(visible),
  });
  kioskStage = createKioskStage({
    viewerContainer: viewer,
    tourRoot: tour,
    panorama,
    screenElement: kioskUi.element,
    onFocusChange: (isFocused) => kioskUi.handleFocusChange(isFocused),
  });
  const presentationUi = createPresentationUi({
    isFocused: () => presentationStage?.isFocused() ?? false,
    onRequestFocus: () => {
      stopAutoTour();
      closeGaia(false);
      void presentationStage?.enterFocus();
    },
    onRequestExit: () => { void presentationStage?.exitFocus(true); },
    onAccentChange: (hex) => presentationStage?.setAccentColor(hex),
  });
  presentationStage = createPresentationStage({
    viewerContainer: viewer,
    tourRoot: tour,
    panorama,
    screenElement: presentationUi.element,
    onFocusChange: () => presentationUi.handleFocusChange(),
  });
  tabletStage = createTabletStage({
    viewerContainer: viewer,
    tourRoot: tour,
    panorama,
    panelElement: gaiaPanel,
    onRequestOpen: () => {
      const currentTab = tabs.find((t) => t.getAttribute('aria-selected') === 'true') ?? mapTab;
      openGaiaTab(currentTab, gaiaOrbit, false);
    },
    onRequestClose: () => {
      closeGaia(true);
    },
  });
  if (settings.getState().tabletMode) {
    applyTabletMode(true, false);
  }
  panorama.onRender(() => {
    const step = routeGuide.getActiveStep();
    routeGuide.renderProjection(step ? panorama.projectPosition(step.linkPosition) : null);
  });
  kioskStage.setScene(scenes[activeIndex].id);
  presentationStage.setScene(scenes[activeIndex].id);
  firstScene = openScene(scenes[0].id);
} catch {
  setStatus('error', 'No se pudo iniciar la vista 360°. Comprueba que WebGL esté disponible y recarga la página.');
  for (const button of [previous, next, ...buttons]) button.disabled = true;
}

const entranceIntro = createEntranceIntro({
  entrance,
  image: entranceImage,
  form: entranceForm,
  input: entranceNameInput,
  tour,
  reducedMotion: motion,
});

entranceNameInput.addEventListener('invalid', () => {
  if (!entranceNameInput.value.trim()) {
    entranceNameInput.setCustomValidity('Por favor, escribe tu nombre para ingresar.');
  }
});

entranceNameInput.addEventListener('input', () => {
  entranceNameInput.setCustomValidity('');
});

let entering = false;
entranceForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (entering) return;
  const trimmedName = entranceNameInput.value.trim();
  if (!trimmedName) {
    entranceNameInput.setCustomValidity('Por favor, escribe tu nombre para ingresar.');
    entranceNameInput.reportValidity();
    return;
  }
  entering = true;
  setVisitorName(trimmedName);
  if (status.dataset.state === 'ready' && !autoTour) {
    status.textContent = `${scenes[activeIndex].name} listo para explorar, ${visitorName}.`;
  }
  entrance.setAttribute('aria-disabled', 'true');
  entranceNameInput.disabled = true;
  entranceSubmit.disabled = true;
  if (status.dataset.state === 'loading') entranceSubmit.setAttribute('aria-label', 'Cargando…');
  await firstScene;
  await entranceIntro.playPortalWarp();

  entrance.remove();
  tour.inert = false;
  viewer.focus({ preventScroll: true });
});
