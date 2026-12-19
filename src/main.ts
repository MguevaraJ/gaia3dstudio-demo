import './audio/ambient-music.css';
import './chat/gaia-voice.css';
import './chat/uni-qa.css';
import './checkout/kiosk.css';
import './presentation/presentation.css';
import './screens/universal-screens.css';
import './stores/store-showcase.css';
import './tablet/tablet.css';
import './ui/scene-loader.css';
import './ui/universal-theme.css';
import { createAmbientMusicController } from './audio/ambient-music';
import { createVoiceNarrator, type VoiceNarratorStatus } from './audio/voice-narrator';
import { createVolumeControl } from './audio/volume-control';
import { createChatWelcomeVoice } from './chat/chat-welcome-voice';
import { createGaiaVoiceUi } from './chat/gaia-voice-ui';
import { createUniQaController } from './chat/uni-qa';
import { createEditModeController } from './editor/edit-mode';
import { createPointsDatabase } from './editor/points-db';
import { createKioskStage } from './checkout/kiosk-stage';
import { createKioskUi } from './checkout/kiosk-ui';
import { createPresentationStage } from './presentation/presentation-stage';
import { createPresentationUi } from './presentation/presentation-ui';
import { createPresenterStage } from './presenter/presenter-stage';
import { createUniversalScreensStage } from './screens/universal-screens-stage';
import { createStoreProductsStage } from './stores/store-products-stage';
import { createStoreShowcase } from './stores/store-showcase';
import { findStoreProductByModel } from './tour/store-products';
import { createTabletStage } from './tablet/tablet-stage';
import { createCartStore, formatUsd } from './tour/cart-store';
import {
  gaiaExperience,
  PRESENTATION_PEDESTAL,
  SELF_CHECKOUT_KIOSK,
  type ExperienceConfig,
  type ExperienceId,
  type Scene,
  type SceneId,
  type ScenePoint,
  type SceneProduct,
} from './tour/manifest';
import { universalExperience } from './tour/universal-manifest';
import { createAgentWelcomeController } from './ui/agent-welcome';
import { createExperienceMenu } from './ui/experience-menu';
import { createPanelMorphController } from './ui/panel-morph';
import { createPointExperiencePanel } from './ui/point-experiences/point-experience-panel';
import { createPointQuizController } from './ui/point-quiz';
import { createProductsController } from './ui/products';
import { createRouteGuideController } from './ui/route-guide';
import { createGroupedSceneNav, type GroupedSceneNavController } from './ui/scene-categories';
import { createWorldsDockController } from './ui/gaia-worlds/worlds-dock';
import { createWorldsMinimap } from './ui/gaia-worlds/worlds-minimap';
import type { GaiaWorldConfig } from './ui/gaia-worlds/gaia-worlds-data';
import { createSceneLoader } from './ui/scene-loader';
import { createSettingsController } from './ui/settings';
import {
  resolveUniversalZoneName,
  syncExperienceAgentDom,
} from './ui/universal-brand';
import { bindLazyImage } from './viewer/network-loader';
import { createElevatorRideController, GAIA_AQUARIUM_ELEVATOR } from './viewer/elevator-ride';
import { createTourismLagunaController } from './ui/tourism-laguna/tourism-laguna-panel';
import { createExtremeBridgeController } from './ui/extreme-bridge/extreme-bridge-panel';
import { createFlavorIslandController } from './ui/flavor-island/flavor-island-panel';
import { createSuiteStayController } from './ui/suite-stay/suite-stay-panel';
import { createRobotDogController } from './ui/robot-dog/robot-dog-panel';
import { createVehicleShowcaseController } from './ui/vehicle-showcase/vehicle-panel';
import { createBuildingShowcaseController } from './ui/building-showcase/building-panel';
import { createMeditationSanctuaryController } from './ui/meditation-sanctuary/meditation-panel';
import type { SuiteCelebration } from './ui/suite-stay/suite-stay-data';
import { createPanorama, panoramaPath } from './viewer/panorama';
import { getVrPointerSlopPx } from './vr/vr-capabilities';
import { createVrStage } from './vr/vr-stage';

function element<T extends HTMLElement>(id: string) {
  return document.getElementById(id) as T;
}

const experienceMenuEl = element('experience-menu');
const tour = element('tour');
const sceneLoader = createSceneLoader(tour);
const tourBrand = element('tour-brand');
const tourLocation = element('tour-location');
const tourLocationName = element('tour-location-name');
const vrModeButton = element<HTMLButtonElement>('vr-mode-button');
const vrModeLabel = element('vr-mode-label');
const viewer = element('viewer');
const sceneNav = element('scene-nav');
const sceneOverlineLabel = element('scene-overline-label');
const title = element('scene-title');
const progress = element('scene-progress');
const status = element('viewer-status');
const previous = element<HTMLButtonElement>('previous-scene');
const next = element<HTMLButtonElement>('next-scene');
const gaiaFloat = element('gaia-float');
const gaiaOrbit = element<HTMLButtonElement>('gaia-heart-button');
const gaiaAvatarHeart = document.getElementById('gaia-avatar-heart') as unknown as SVGElement;
const gaiaAvatarUni = document.getElementById('gaia-avatar-uni') as unknown as SVGElement;
const gaiaButton = element<HTMLButtonElement>('gaia-button');
const gaiaButtonLabel = element('gaia-button-label');
const volumeControlEl = element('volume-control');
const ambientAudioToggle = element<HTMLButtonElement>('ambient-audio-toggle');
const volumePopover = element('volume-popover');
const volumeSlider = element<HTMLInputElement>('volume-slider');
const volumeValue = element('volume-value');
let presenterPlaying = false;
let voicePlaying = false;
let voiceAgentActive = false;
let welcomeSpeaking = false;
let screenVideoPlaying = false;
let vrMediaPlaying = false;
let narratingPoint: ScenePoint | undefined;

function syncAmbientDucking() {
  ambientMusic.setDucking(presenterPlaying || voicePlaying || voiceAgentActive || welcomeSpeaking || screenVideoPlaying || vrMediaPlaying);
}

const volumeControl = createVolumeControl({
  root: volumeControlEl,
  toggleButton: ambientAudioToggle,
  popover: volumePopover,
  slider: volumeSlider,
  valueLabel: volumeValue,
  onChange({ volume, muted }) {
    ambientMusic.setVolume(volume);
    ambientMusic.setMuted(muted);
    presenterStage?.setMasterVolume(volume, muted);
    universalScreensStage?.setMasterVolume(volume, muted);
    voiceNarrator.setMasterVolume(volume, muted);
    gaiaVoiceUi?.setOutputVolume(volume, muted);
    chatWelcomeVoice?.setVolume(volume, muted);
    vrStage?.notifyVolumeChanged(volume, muted);
  },
  onStop() {
    voiceNarrator.stop();
    chatWelcomeVoice?.stop();
  },
});
const initialVolumeState = volumeControl.getState();
const ambientMusic = createAmbientMusicController({
  initialVolume: initialVolumeState.volume,
  initialMuted: initialVolumeState.muted,
});
const voiceNarrator = createVoiceNarrator({
  initialVolume: initialVolumeState.volume,
  initialMuted: initialVolumeState.muted,
  onPlaybackChange(playing) {
    voicePlaying = playing;
    syncAmbientDucking();
  },
  onStatusChange: updateVoiceAudioStatus,
});
const gaiaPanel = element('gaia-panel');
const gaiaTabs = element('gaia-tabs');
const mapTab = element<HTMLButtonElement>('gaia-tab-map');
const productsTab = element<HTMLButtonElement>('gaia-tab-products');
const chatTab = element<HTMLButtonElement>('gaia-tab-chat');
const gaiaTabChatSuffix = element('gaia-tab-chat-suffix');
const settingsTab = element<HTMLButtonElement>('gaia-tab-settings');
const tabs = Array.from(gaiaTabs.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
const panels = tabs.map((tab) => element(tab.getAttribute('aria-controls')!));
const gaiaScene = element('gaia-scene');
const gaiaPoint = element<HTMLSelectElement>('gaia-point');
const gaiaPointControl = element('gaia-point-control');
const gaiaPointPlaceholder = gaiaPoint.options[0];
const gaiaTourCard = element('gaia-tour-card');
const gaiaTourTitle = element('gaia-tour-title');
const gaiaTourAudioStatus = element('gaia-tour-audio-status');
const gaiaTourAudioLabel = element('gaia-tour-audio-label');
const gaiaTourDescription = element('gaia-tour-description');
const gaiaSuiteBadge = document.createElement('p');
gaiaSuiteBadge.className = 'gaia-suite-badge';
gaiaSuiteBadge.textContent = 'Gaia Stay · Tu paquete';
gaiaSuiteBadge.hidden = true;
gaiaTourTitle.before(gaiaSuiteBadge);
const gaiaSuiteList = document.createElement('ul');
gaiaSuiteList.className = 'gaia-suite-list';
gaiaSuiteList.hidden = true;
gaiaTourDescription.after(gaiaSuiteList);

function updateVoiceAudioStatus(state: VoiceNarratorStatus) {
  vrStage?.notifyVoiceStatusChanged();
  pointExperiencePanel?.setAudioState(state);
  if (state === 'idle') {
    narratingPoint = undefined;
    volumeControl.setStopMode(false);
    gaiaTourAudioStatus.hidden = true;
    delete gaiaTourAudioStatus.dataset.state;
    gaiaTourAudioLabel.textContent = '';
    return;
  }
  volumeControl.setStopMode(true);
  gaiaTourAudioStatus.dataset.state = state;
  gaiaTourAudioLabel.textContent = state === 'loading' ? 'Descargando audio de voz…' : 'Reproduciendo audio de voz';
  gaiaTourAudioStatus.hidden = false;
}
const gaiaPointQuiz = element<HTMLFormElement>('gaia-point-quiz');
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
const chatHead = element('gaia-chat-head');
const chatDock = element('gaia-chat-dock');
const chatForm = element<HTMLFormElement>('gaia-chat-form');
const chatInput = element<HTMLInputElement>('gaia-question');
const chatQuestionLabel = element('gaia-question-label');
const chatMessages = element('gaia-messages');
const chatGreeting = element('gaia-chat-greeting');
const welcomeReplayBtn = element<HTMLButtonElement>('gaia-welcome-replay');
const uniQa = createUniQaController(element('uni-qa'));

const chatWelcomeVoice = createChatWelcomeVoice({
  initialVolume: initialVolumeState.volume,
  initialMuted: initialVolumeState.muted,
  onSpeakingChange(speaking) {
    welcomeSpeaking = speaking;
    syncAmbientDucking();
    chatHead.dataset.welcomeSpeaking = String(speaking);
    welcomeReplayBtn.dataset.speaking = String(speaking);
    welcomeReplayBtn.setAttribute('aria-pressed', String(speaking));
    welcomeReplayBtn.title = speaking ? 'Detener lectura' : 'Escuchar bienvenida';
  },
});
welcomeReplayBtn.hidden = !chatWelcomeVoice.isSupported();

let chatWelcomePlayed = false;

function speakChatWelcome(manualReplay = false) {
  if (activeExperience.id !== 'gaia' || gaiaVoiceUi.isCallActive()) return;
  if (!manualReplay && chatWelcomePlayed) return;
  chatWelcomePlayed = true;
  if (manualReplay) {
    const vol = volumeControl.getState();
    if (vol.muted || vol.volume <= 0) {
      volumeControl.setMuted(false);
    }
  }
  voiceNarrator.stop();
  chatWelcomeVoice.speak(chatGreeting.textContent ?? '');
}

welcomeReplayBtn.addEventListener('click', () => {
  if (chatWelcomeVoice.isSpeaking()) {
    chatWelcomeVoice.stop();
    return;
  }
  speakChatWelcome(true);
});

let visitorName = '';

function syncUniQaContext() {
  if (activeExperience.id !== 'universal') return;
  const currentScene = scenes[activeIndex] ?? scenes[0];
  uniQa.syncContext({
    scene: currentScene,
    scenes,
    categories: activeExperience.categories ?? [],
    visitorName,
  });
}

function syncChatGreeting() {
  const agent = activeExperience.agentName;
  sceneOverlineLabel.textContent = visitorName
    ? `Hola, ${visitorName} · Recorrido 360°`
    : 'Recorrido 360°';
  chatGreeting.textContent = visitorName
    ? `¡Hola, ${visitorName}! Soy ${agent}, tu guía en el recorrido. Puedes escribirme o tocar el botón de voz para conversar en vivo.`
    : `¡Hola! Soy ${agent}, tu guía en el recorrido. Puedes escribirme o tocar el botón de voz para conversar en vivo.`;
  syncUniQaContext();
}

function setVisitorName(rawName: string) {
  visitorName = rawName.trim().replace(/\s+/g, ' ');
  syncChatGreeting();
  gaiaVoiceUi?.syncContext();
  if (guidedTargetScene) {
    routeGuide?.setGuide(scenes[activeIndex].id, guidedTargetScene);
  }
}

let activeExperience: ExperienceConfig = universalExperience;

let scenes: [Scene, ...Scene[]] = activeExperience.scenes;
let panorama: ReturnType<typeof createPanorama>;
let activeIndex = 0;
let opening = false;
let failedScene: SceneId | undefined;
let guidedTargetScene: SceneId | null = null;
let activePoint: ScenePoint | undefined;
let activeSuiteCelebration: SuiteCelebration | null = null;
let gaiaRest: number | undefined;
let gaiaBounce: Animation | undefined;
let gaiaTrigger = gaiaButton;
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

const pointQuiz = createPointQuizController(gaiaPointQuiz, () => visitorName);

const agentWelcome = createAgentWelcomeController({
  panel: gaiaPanel,
  getVisitorName: () => visitorName,
  onComplete(name) {
    if (name) {
      setVisitorName(name);
      settings.syncVisitorName();
      status.textContent = `¡Mucho gusto, ${visitorName}! ${activeExperience.agentName} te acompaña en el recorrido.`;
    }
    hydrateActiveTabContent();
    if (!tabletStage?.isEnabled() && gaiaPanel.matches(':popover-open')) {
      panelMorph.syncOrigin(gaiaTrigger);
    }
    const activeTab = tabs.find((t) => t.getAttribute('aria-selected') === 'true') ?? mapTab;
    activeTab.focus({ preventScroll: true });
    if (activeTab === chatTab) speakChatWelcome();
  },
});

const cartStore = createCartStore();
const pointsDb = createPointsDatabase();
const pointsDbReady = pointsDb.load();
const allCatalogProducts = gaiaExperience.scenes.flatMap((s) =>
  s.products.map((product) => ({ product, sceneName: s.name })),
);
let kioskStage: ReturnType<typeof createKioskStage> | undefined;
let presentationStage: ReturnType<typeof createPresentationStage> | undefined;
let elevatorRide: ReturnType<typeof createElevatorRideController> | undefined;
let tourismLaguna: ReturnType<typeof createTourismLagunaController> | undefined;
let extremeBridge: ReturnType<typeof createExtremeBridgeController> | undefined;
let flavorIsland: ReturnType<typeof createFlavorIslandController> | undefined;
let suiteStay: ReturnType<typeof createSuiteStayController> | undefined;
let robotDog: ReturnType<typeof createRobotDogController> | undefined;
let vehicleShowcase: ReturnType<typeof createVehicleShowcaseController> | undefined;
let buildingShowcase: ReturnType<typeof createBuildingShowcaseController> | undefined;
let meditationSanctuary: ReturnType<typeof createMeditationSanctuaryController> | undefined;
let presenterStage: ReturnType<typeof createPresenterStage> | undefined;
let universalScreensStage: ReturnType<typeof createUniversalScreensStage> | undefined;
let storeProductsStage: ReturnType<typeof createStoreProductsStage> | undefined;
let storeShowcase: ReturnType<typeof createStoreShowcase> | undefined;
let tabletStage: ReturnType<typeof createTabletStage> | undefined;
let vrStage: ReturnType<typeof createVrStage> | undefined;
let routeGuide: ReturnType<typeof createRouteGuideController> | undefined;
let buttons: HTMLButtonElement[] = [];
let groupedSceneNav: GroupedSceneNavController | undefined;
let worldsDock: ReturnType<typeof createWorldsDockController> | undefined;
let worldsMinimap: ReturnType<typeof createWorldsMinimap> | undefined;
let firstScene: Promise<boolean> | undefined;

function isGaiaOpen() {
  if (tabletStage?.isEnabled()) {
    return tabletStage.isRaised();
  }
  return gaiaPanel.matches(':popover-open') && !gaiaPanel.inert;
}

async function goToSelfCheckout() {
  if (!SELF_CHECKOUT_KIOSK.enabled || !panorama || opening) return;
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
      const storeProduct = findStoreProductByModel(product.model);
      if (storeProduct && storeShowcase && !storeShowcase.isOpen()) {
        products.reset(false, false);
        storeShowcase.open(storeProduct, scenes[activeIndex]?.name ?? '');
        return;
      }
      void kioskStage?.exitFocus(false);
      void presentationStage?.exitFocus(false);
      void pointAt(product, product.zoom, true);
    } else {
      panorama?.clearPoint();
    }
  },
  onGoToCheckout: () => { void goToSelfCheckout(); },
});

const gaiaVoiceUi = createGaiaVoiceUi({
  banner: element('gaia-voice-banner'),
  triggerButton: element<HTMLButtonElement>('gaia-voice-trigger'),
  chatHeader: chatHead,
  chatMessages,
  toolsDeps: {
    getCurrentScene: () => scenes[activeIndex] ?? scenes[0],
    getScenes: () => scenes,
    getVisitorName: () => visitorName,
    cartStore,
    guideToScene(sceneId) {
      if (!panorama || opening || status.dataset.state !== 'ready') return false;
      guideToScene(sceneId);
      return true;
    },
    showProduct(product) {
      if (!panorama || opening || status.dataset.state !== 'ready') return false;
      const storeProduct = findStoreProductByModel(product.model);
      if (storeProduct && storeShowcase) {
        storeShowcase.open(storeProduct, scenes[activeIndex]?.name ?? '');
        return true;
      }
      openGaiaTab(productsTab, gaiaOrbit, false);
      products.open(product);
      return true;
    },
    async goToCheckout() {
      if (!SELF_CHECKOUT_KIOSK.enabled || !panorama || opening) return false;
      await goToSelfCheckout();
      return true;
    },
  },
  onBeforeStart() {
    chatWelcomePlayed = true;
    chatWelcomeVoice.stop();
    voiceNarrator.stop();
  },
  onActiveChange(active) {
    voiceAgentActive = active;
    if (active) {
      chatWelcomeVoice.stop();
      voiceNarrator.stop();
    }
    syncAmbientDucking();
  },
  onVoiceStateChange(callState) {
    if (callState === 'idle') {
      delete gaiaFloat.dataset.voiceState;
      delete gaiaButton.dataset.voiceState;
      gaiaButtonLabel.textContent = `Preguntar a ${activeExperience.agentName}`;
      return;
    }
    gaiaFloat.dataset.voiceState = callState;
    gaiaButton.dataset.voiceState = callState;
    if (callState === 'connecting') {
      gaiaButtonLabel.textContent = 'Conectando…';
    } else if (callState === 'speaking') {
      gaiaButtonLabel.textContent = `${activeExperience.agentName} hablando…`;
    } else if (callState === 'muted') {
      gaiaButtonLabel.textContent = 'En llamada · Mute';
    } else {
      gaiaButtonLabel.textContent = 'En llamada · Escuchando';
    }
  },
});
gaiaVoiceUi.setOutputVolume(initialVolumeState.volume, initialVolumeState.muted);
cartStore.subscribe(() => gaiaVoiceUi.syncContext());

function playPointNarration(src: string | readonly string[], point?: ScenePoint, userInitiated = false) {
  if (gaiaVoiceUi.isCallActive()) {
    if (!userInitiated) return;
    void gaiaVoiceUi.stop();
  }
  chatWelcomeVoice.stop();
  if (userInitiated) {
    const vol = volumeControl.getState();
    if (vol.volume <= 0) {
      volumeControl.setVolume(0.75);
    }
    if (vol.muted) {
      volumeControl.setMuted(false);
    }
  }
  narratingPoint = point;
  voiceNarrator.play(src);
}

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

const panelMorph = createPanelMorphController({
  panel: gaiaPanel,
  floatEl: gaiaFloat,
  orbitTrigger: gaiaOrbit,
  dockElement: gaiaButton.parentElement ?? gaiaButton,
  isMotionReduced,
  onMoveFloat(x, y) {
    gaiaFloat.style.removeProperty('translate');
    applyGaiaCustomPos(x, y);
  },
});

const gaiaMorphAnchor = {
  floatEl: gaiaFloat,
  orbitTrigger: gaiaOrbit,
  dockElement: gaiaButton.parentElement ?? gaiaButton,
  isMotionReduced,
  onMoveFloat(x: number, y: number) {
    gaiaFloat.style.removeProperty('translate');
    applyGaiaCustomPos(x, y);
  },
  onOpenStart(floatTranslate: string) {
    gaiaFloat.dataset.panelOpen = 'true';
    if (floatTranslate) gaiaFloat.style.translate = floatTranslate;
    else gaiaFloat.style.removeProperty('translate');
    gaiaButton.inert = true;
    volumeControl.setInert(true);
    gaiaButton.setAttribute('aria-expanded', 'true');
    gaiaOrbit.setAttribute('aria-expanded', 'true');
  },
  onCloseFinish() {
    if (!isGaiaOpen() && !pointExperiencePanel.isOpen() && !robotDog?.isOpen() && !vehicleShowcase?.isOpen() && !buildingShowcase?.isOpen()) {
      delete gaiaFloat.dataset.panelOpen;
      gaiaFloat.style.removeProperty('translate');
      gaiaButton.setAttribute('aria-expanded', 'false');
      gaiaOrbit.setAttribute('aria-expanded', 'false');
      updateTourControls();
      if (gaiaFloat.dataset.customPos === 'true') {
        const savedX = Number.parseFloat(gaiaFloat.style.getPropertyValue('--gaia-user-left'));
        const savedY = Number.parseFloat(gaiaFloat.style.getPropertyValue('--gaia-user-top'));
        if (Number.isFinite(savedX) && Number.isFinite(savedY)) {
          const clamped = clampGaiaPosition(savedX, savedY);
          applyGaiaCustomPos(clamped.x, clamped.y);
        }
      }
    }
  },
};

const pointExperiencePanel = createPointExperiencePanel({
  tourRoot: tour,
  morphAnchor: gaiaMorphAnchor,
  onSelectPoint(point) {
    if (!panorama || opening || status.dataset.state !== 'ready') return;
    void pointAt(point);
  },
  onClose() {
    clearActivePoint();
  },
  onSpeakAudio(src, userInitiated) {
    playPointNarration(src, activePoint, Boolean(userInitiated));
  },
  onStopAudio() {
    voiceNarrator.stop();
  },
});

const mapThumbnailByScene = new Map<SceneId, { img: HTMLImageElement; src: string; hydrated: boolean }>();

function hydrateSceneThumbnails(sceneIds?: readonly SceneId[]) {
  if (sceneIds) {
    for (const id of sceneIds) {
      const entry = mapThumbnailByScene.get(id);
      if (entry && !entry.hydrated) {
        entry.hydrated = true;
        bindLazyImage(entry.img, entry.src);
      }
    }
    return;
  }
  for (const entry of mapThumbnailByScene.values()) {
    if (!entry.hydrated) {
      entry.hydrated = true;
      bindLazyImage(entry.img, entry.src);
    }
  }
}

function buildSceneButtons(sceneList: readonly Scene[], categories?: ExperienceConfig['categories']) {
  worldsMinimap?.dispose();
  worldsMinimap = undefined;
  sceneNav.replaceChildren();
  delete sceneNav.dataset.grouped;
  groupedSceneNav = undefined;
  mapThumbnailByScene.clear();

  if (activeExperience.id === 'gaia') {
    buttons = [];
    worldsMinimap = createWorldsMinimap({
      container: sceneNav,
      initialStyle: settings.getMapStyle(),
      onSelectWorld: (world) => guideToWorld(world, true),
    });
  } else {
    const buttonBySceneId = new Map<SceneId, HTMLButtonElement>();
    buttons = sceneList.map((scene) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'scene-button';
      const thumbnail = document.createElement('img');
      thumbnail.alt = '';
      thumbnail.width = 384;
      thumbnail.height = 216;
      thumbnail.loading = 'lazy';
      thumbnail.decoding = 'async';
      mapThumbnailByScene.set(scene.id, {
        img: thumbnail,
        src: `${panoramaPath(scene.id)}/thumb.jpg`,
        hydrated: false,
      });
      const name = document.createElement('span');
      name.textContent = scene.name;
      button.append(thumbnail, name);
      const warm = () => panorama?.warmScene(scene.id);
      button.addEventListener('pointerenter', warm, { passive: true });
      button.addEventListener('focus', warm, { passive: true });
      button.addEventListener('touchstart', warm, { passive: true });
      button.addEventListener('click', () => guideToScene(scene.id));
      buttonBySceneId.set(scene.id, button);
      if (!categories?.length) sceneNav.append(button);
      return button;
    });

    if (categories?.length) {
      groupedSceneNav = createGroupedSceneNav({
        container: sceneNav,
        categories,
        buttonBySceneId,
        initialSceneId: sceneList[0].id,
        onCategoryExpand: hydrateSceneThumbnails,
        onViewChange: syncNavArrows,
      });
    }
  }
  syncNavArrows();

  routeGuide = createRouteGuideController({
    viewerContainer: viewer,
    mapNav: sceneNav,
    sceneButtons: buttons,
    scenes: sceneList,
    getVisitorName: () => visitorName,
    onCancelGuide: () => {
      guidedTargetScene = null;
      routeGuide?.setGuide(scenes[activeIndex].id, null);
      worldsDock?.setGuidedTarget(null);
      worldsMinimap?.setGuidedTarget(null);
      vrStage?.notifyRouteChanged();
      panorama?.requestRender();
    },
  });
}

function guideToWorld(world: GaiaWorldConfig, closePanel = false) {
  if (!world.available || !world.targetSceneId) return;
  if (closePanel) returnToViewer();
  guideToScene(world.targetSceneId);
}

function guideToScene(targetId: SceneId) {
  if (!panorama || opening || status.dataset.state !== 'ready') return;
  const currentId = scenes[activeIndex].id;
  if (targetId === currentId) {
    guidedTargetScene = null;
    routeGuide?.setGuide(currentId, null);
    worldsDock?.setGuidedTarget(null);
    worldsMinimap?.setGuidedTarget(null);
    vrStage?.notifyRouteChanged();
    panorama.requestRender();
    return;
  }
  guidedTargetScene = targetId;
  const step = routeGuide?.setGuide(currentId, targetId);
  worldsDock?.setGuidedTarget(guidedTargetScene);
  worldsMinimap?.setGuidedTarget(guidedTargetScene);
  vrStage?.notifyRouteChanged();
  if (!step) {
    guidedTargetScene = null;
    worldsDock?.setGuidedTarget(null);
    worldsMinimap?.setGuidedTarget(null);
    void openScene(targetId);
    return;
  }
  panorama.warmScene(step.nextStepId);
  void kioskStage?.exitFocus(false);
  void presentationStage?.exitFocus(false);
  void universalScreensStage?.exitFocus(false);
  void panorama.panToward(step.linkPosition);
  panorama.requestRender();
  const targetName = scenes.find((s) => s.id === targetId)?.name ?? targetId;
  const nextName = scenes.find((s) => s.id === step.nextStepId)?.name ?? step.nextStepId;
  const vocative = visitorName ? `, ${visitorName}` : '';
  status.textContent = step.nextStepId === targetId
    ? `Línea guía trazada hacia ${targetName}${vocative}.`
    : `Línea guía hacia ${targetName} (pasando por ${nextName})${vocative}.`;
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

function resolveAdjacentScenes(): { prevId: SceneId | null; nextId: SceneId | null } {
  if (groupedSceneNav) {
    const selectedCategory = groupedSceneNav.getSelectedCategory();
    if (!selectedCategory) {
      return { prevId: null, nextId: null };
    }
    const list = selectedCategory.sceneIds;
    const currentId = scenes[activeIndex]?.id;
    const idx = list.indexOf(currentId);
    if (idx === -1) {
      return { prevId: null, nextId: list[0] ?? null };
    }
    return {
      prevId: idx > 0 ? list[idx - 1] : null,
      nextId: idx < list.length - 1 ? list[idx + 1] : null,
    };
  }
  return {
    prevId: activeIndex > 0 ? scenes[activeIndex - 1].id : null,
    nextId: activeIndex < scenes.length - 1 ? scenes[activeIndex + 1].id : null,
  };
}

function syncNavArrows() {
  const { prevId, nextId } = resolveAdjacentScenes();
  previous.disabled = !prevId;
  next.disabled = !nextId;
}

function syncScenePointOptions(scene: Scene) {
  gaiaPointControl.hidden = scene.points.length === 0;
  gaiaPoint.replaceChildren(
    gaiaPointPlaceholder,
    ...scene.points.map((p) =>
      new Option(
        p.experience
          ? `${String(p.experience.stageNumber).padStart(2, '0')} · ${p.label}`
          : p.trivia
            ? `Trivia · ${p.label}`
            : p.curiosity
              ? `¿Sabías que…? · ${p.label}`
              : p.label,
      ),
    ),
  );
  gaiaPoint.selectedIndex = 0;
}

function showScene(id: SceneId) {
  activeIndex = scenes.findIndex((scene) => scene.id === id);
  const scene = scenes[activeIndex];
  title.textContent = scene.name;
  tourLocationName.textContent = resolveUniversalZoneName(activeExperience, scene);
  progress.textContent = `${String(activeIndex + 1).padStart(2, '0')} / ${String(scenes.length).padStart(2, '0')}`;
  gaiaScene.textContent = scene.name;
  syncUniQaContext();
  gaiaVoiceUi.syncContext();
  ambientMusic.setScene(id);
  syncScenePointOptions(scene);
  products.setScene(scene.name, scene.products);
  kioskStage?.setScene(id);
  presentationStage?.setScene(id);
  elevatorRide?.setScene(id);
  tourismLaguna?.setScene(id);
  extremeBridge?.setScene(id);
  flavorIsland?.setScene(id);
  suiteStay?.setScene(id);
  robotDog?.setScene(id);
  vehicleShowcase?.setScene(id);
  buildingShowcase?.setScene(id);
  meditationSanctuary?.setScene(id);
  presenterStage?.setScene(id);
  universalScreensStage?.setScene(id);
  storeShowcase?.close();
  storeProductsStage?.setScene(id);
  if (guidedTargetScene === id) {
    guidedTargetScene = null;
  }
  const activeStep = routeGuide?.setGuide(id, guidedTargetScene);
  if (activeStep && panorama) {
    void panorama.panToward(activeStep.linkPosition);
    panorama.requestRender();
  }
  buttons.forEach((button, index) => {
    const active = index === activeIndex;
    if (active) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  });
  groupedSceneNav?.syncActiveScene(id);
  worldsDock?.setScene(id);
  worldsDock?.setGuidedTarget(guidedTargetScene);
  worldsMinimap?.syncActiveScene(id);
  worldsMinimap?.setGuidedTarget(guidedTargetScene);
  syncNavArrows();
  editMode.syncScene();
  vrStage?.notifySceneChanged();
  setStatus(
    'ready',
    visitorName
      ? `${scene.name} listo para explorar, ${visitorName}.`
      : `${scene.name} listo para explorar.`,
  );
}

async function openScene(id: SceneId) {
  if (!panorama || opening) return false;
  const retry = status.dataset.state === 'error';
  if (status.dataset.state === 'ready' && id === scenes[activeIndex].id) return true;
  const name = scenes.find((scene) => scene.id === id)?.name ?? id;
  opening = true;
  activePoint = undefined;
  pointExperiencePanel.close();
  voiceNarrator.stop();
  kioskStage?.setTransitioning(true);
  presentationStage?.setTransitioning(true);
  elevatorRide?.setTransitioning(true);
  tourismLaguna?.setTransitioning(true);
  extremeBridge?.setTransitioning(true);
  flavorIsland?.setTransitioning(true);
  suiteStay?.setTransitioning(true);
  robotDog?.setTransitioning(true);
  vehicleShowcase?.setTransitioning(true);
  buildingShowcase?.setTransitioning(true);
  meditationSanctuary?.setTransitioning(true);
  presenterStage?.setTransitioning(true);
  universalScreensStage?.setTransitioning(true);
  storeProductsStage?.setTransitioning(true);
  const message = `Cargando ${name}…`;
  setStatus('loading', message);
  try {
    if (!await panorama.goTo(id, retry)) throw new Error('Carga interrumpida');
    failedScene = undefined;
    return true;
  } catch {
    failedScene = id;
    gaiaRetry.textContent = `Reintentar cargar ${name}`;
    const retryCue = activeExperience.avatar === 'universal-u' ? 'la U de Uni' : 'el corazón';
    setStatus('error', `No se pudo cargar ${name}. Toca ${retryCue} para reintentar desde el mapa.`);
    return false;
  } finally {
    opening = false;
    kioskStage?.setTransitioning(false);
    presentationStage?.setTransitioning(false);
    elevatorRide?.setTransitioning(false);
    tourismLaguna?.setTransitioning(false);
    extremeBridge?.setTransitioning(false);
    flavorIsland?.setTransitioning(false);
    robotDog?.setTransitioning(false);
    vehicleShowcase?.setTransitioning(false);
    buildingShowcase?.setTransitioning(false);
    meditationSanctuary?.setTransitioning(false);
    presenterStage?.setTransitioning(false);
    universalScreensStage?.setTransitioning(false);
    storeProductsStage?.setTransitioning(false);
  }
}

previous.addEventListener('pointerenter', () => {
  const { prevId } = resolveAdjacentScenes();
  if (prevId) panorama?.warmScene(prevId);
}, { passive: true });
previous.addEventListener('click', () => {
  const { prevId } = resolveAdjacentScenes();
  if (prevId) void openScene(prevId);
});

next.addEventListener('pointerenter', () => {
  const { nextId } = resolveAdjacentScenes();
  if (nextId) panorama?.warmScene(nextId);
}, { passive: true });
next.addEventListener('click', () => {
  const { nextId } = resolveAdjacentScenes();
  if (nextId) void openScene(nextId);
});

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
  },
  onToggleEditMode() {
    const next = !editMode.isActive();
    if (next) closeGaia(false);
    editMode.setActive(next);
  },
  onSettingChange(key, enabled) {
    if (key === 'kiosk') {
      if (!enabled && kioskStage?.isFocused()) {
        void kioskStage.exitFocus(true);
      }
      if (!enabled && presentationStage?.isFocused()) {
        void presentationStage.exitFocus(true);
      }
      if (!enabled && universalScreensStage?.isFocused()) {
        void universalScreensStage.exitFocus(true);
      }
      if (!enabled && elevatorRide?.isActive()) {
        elevatorRide.exitImmediate();
      }
      kioskStage?.setScene(scenes[activeIndex].id);
      presentationStage?.setScene(scenes[activeIndex].id);
      elevatorRide?.setScene(scenes[activeIndex].id);
      universalScreensStage?.setScene(scenes[activeIndex].id);
    } else if (key === 'points' && !enabled) {
      clearActivePoint();
    } else if (key === 'quiz' && !enabled && activePoint?.trivia) {
      clearActivePoint();
    } else if (key === 'products' && !enabled) {
      panorama?.setActiveProduct(undefined);
    }
    vrStage?.notifySettingsChanged();
    panorama?.requestRender();
  },
  onMapStyleChange(style) {
    worldsMinimap?.setStyle(style);
  },
});

const editMode = createEditModeController({
  tourRoot: tour,
  viewerContainer: viewer,
  pointsDb,
  getExperience: () => activeExperience,
  getCurrentScene: () => scenes[activeIndex] ?? scenes[0],
  getPanorama: () => panorama,
  onNavigateScene(sceneId) {
    void openScene(sceneId);
  },
  onLinksChanged(sceneId) {
    if (guidedTargetScene) {
      routeGuide?.setGuide(sceneId, guidedTargetScene);
    }
    vrStage?.notifySceneChanged();
  },
  onPointsChanged(sceneId) {
    if (scenes[activeIndex]?.id === sceneId) {
      syncScenePointOptions(scenes[activeIndex]);
    }
    vrStage?.notifySceneChanged();
  },
  onPreviewPoint(point) {
    if (!panorama || opening || status.dataset.state !== 'ready') return;
    void pointAt(point);
  },
  onActiveChange(isActive) {
    settings.setEditModeActive(isActive);
    if (isActive) {
      clearActivePoint();
      const state = settings.getState();
      if (!state.arrows) settings.setSetting('arrows', true);
      if (!state.points) settings.setSetting('points', true);
      if (!state.quiz) settings.setSetting('quiz', true);
    }
    if (status.dataset.state === 'ready') {
      status.textContent = isActive
        ? 'Modo edición activo: arrastra flechas o puntos, o pulsa "+ Enlace" / "+ Punto".'
        : `${scenes[activeIndex].name} listo para explorar.`;
    }
  },
});

function hydrateActiveTabContent() {
  const activeTab = tabs.find((t) => t.getAttribute('aria-selected') === 'true') ?? mapTab;
  if (activeTab === mapTab && !groupedSceneNav) hydrateSceneThumbnails();
  if (activeTab === productsTab) products.ensurePreviews();
}

function selectTab(selectedTab: HTMLButtonElement, deferHeavyWork = false) {
  if (selectedTab !== chatTab) chatWelcomeVoice.stop();
  if (selectedTab !== productsTab) products.reset();
  if (selectedTab === settingsTab) settings.syncVisitorName();
  tabs.forEach((tab, index) => {
    const selected = tab === selectedTab;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    panels[index].hidden = !selected;
  });
  gaiaPanel.scrollTop = 0;
  if (!deferHeavyWork) {
    hydrateActiveTabContent();
    if (selectedTab === chatTab && isGaiaOpen() && !agentWelcome.isShowing()) {
      speakChatWelcome();
    }
  }
}

function clampGaiaPosition(x: number, y: number) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const floatRect = gaiaFloat.getBoundingClientRect();
  const floatW = floatRect.width || 120;
  const floatH = floatRect.height || 120;
  const cardOpen = !gaiaTourCard.hidden;
  const halfW = (cardOpen ? Math.max(floatW, gaiaTourCard.offsetWidth) : floatW) / 2;
  const topExtent = floatH / 2;
  const bottomExtent = cardOpen
    ? Math.max(topExtent, gaiaTourCard.offsetTop + gaiaTourCard.offsetHeight - topExtent)
    : topExtent;
  const edgePad = 14;
  const minX = halfW + edgePad;
  const maxX = Math.max(minX, vw - halfW - edgePad);
  const minY = topExtent + edgePad;
  const maxY = Math.max(minY, vh - bottomExtent - edgePad);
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

window.addEventListener('resize', () => {
  if (gaiaFloat.dataset.customPos === 'true') {
    const floatRect = gaiaFloat.getBoundingClientRect();
    const clamped = clampGaiaPosition(
      floatRect.left + floatRect.width / 2,
      floatRect.top + floatRect.height / 2,
    );
    applyGaiaCustomPos(clamped.x, clamped.y);
  }
  if (gaiaPanel.matches(':popover-open')) panelMorph.syncOrigin(gaiaTrigger);
  if (pointExperiencePanel.isOpen()) pointExperiencePanel.syncOrigin();
  if (robotDog?.isOpen()) robotDog.syncOrigin();
  if (vehicleShowcase?.isOpen()) vehicleShowcase.syncOrigin();
  if (buildingShowcase?.isOpen()) buildingShowcase.syncOrigin();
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
  const dock = gaiaButton.parentElement ?? gaiaButton;
  if ((!gaiaOrbit.contains(target) && !dock.contains(target)) || volumeControlEl.contains(target)) return;
  if ((gaiaPanel.matches(':popover-open') && !gaiaPanel.inert) || pointExperiencePanel.isOpen() || robotDog?.isOpen() || vehicleShowcase?.isOpen() || buildingShowcase?.isOpen()) return;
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
  if (!gaiaDragged && Math.hypot(dx, dy) > getVrPointerSlopPx(6, tour)) {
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
  panelMorph.cancel();
  if (enabled) {
    delete gaiaFloat.dataset.panelOpen;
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
    status.textContent = `Menú flotante de ${activeExperience.agentName} activado.`;
  }
  updateTourControls();
}

function openGaiaTab(tab: HTMLButtonElement, trigger = gaiaOrbit, focusTab = true) {
  const askNameFirst = agentWelcome.shouldPrompt();
  if (tabletStage?.isEnabled()) {
    gaiaPanel.inert = false;
    selectTab(tab);
    if (askNameFirst) agentWelcome.show();
    else agentWelcome.hide();
    if (!tabletStage.isRaised()) {
      tabletStage.setRaised(true);
    }
    updateTourControls();
    if (askNameFirst) agentWelcome.focusInput();
    else {
      if (focusTab) tab.focus({ preventScroll: true });
      if (tab === chatTab) speakChatWelcome();
    }
    return;
  }
  const alreadyOpen = isGaiaOpen();
  if (pointExperiencePanel.isOpen()) pointExperiencePanel.close();
  if (robotDog?.isOpen()) robotDog.close(true);
  if (vehicleShowcase?.isOpen()) vehicleShowcase.close(true);
  if (buildingShowcase?.isOpen()) buildingShowcase.close(true);
  gaiaTrigger = trigger;
  panelMorph.open({
    trigger,
    prepareDom(floatTranslate) {
      gaiaFloat.dataset.panelOpen = 'true';
      gaiaPanel.inert = false;
      selectTab(tab, !alreadyOpen || askNameFirst);
      if (askNameFirst) agentWelcome.show();
      else agentWelcome.hide();
      if (floatTranslate) {
        gaiaFloat.style.translate = floatTranslate;
      } else {
        gaiaFloat.style.removeProperty('translate');
      }
      gaiaButton.inert = true;
      volumeControl.setInert(true);
      gaiaButton.setAttribute('aria-expanded', 'true');
      gaiaOrbit.setAttribute('aria-expanded', 'true');
    },
    onReady() {
      if (agentWelcome.isShowing()) {
        agentWelcome.focusInput();
      } else {
        hydrateActiveTabContent();
        if (tab === chatTab && !alreadyOpen) {
          speakChatWelcome();
        }
      }
    },
  });
  if (askNameFirst) {
    agentWelcome.focusInput();
  } else if (focusTab) {
    tab.focus({ preventScroll: true });
  }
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
    if (trigger === gaiaOrbit && !activePoint && narratingPoint && voiceNarrator.getStatus() !== 'idle') {
      void pointAt(narratingPoint, undefined, false, true);
      return;
    }
    openGaiaTab(tab, trigger);
  });
}

function closeGaia(restoreFocus = true) {
  if (tabletStage?.isEnabled()) {
    if (!tabletStage.isRaised()) return;
    chatWelcomeVoice.stop();
    activePoint = undefined;
    panorama?.setActiveProduct(undefined);
    panorama?.clearPoint();
    tabletStage.setRaised(false);
    products.reset();
    updateTourControls();
    if (restoreFocus) {
      viewer.focus({ preventScroll: true });
    }
    return;
  }
  if (!gaiaPanel.matches(':popover-open') || gaiaPanel.inert) return;
  chatWelcomeVoice.stop();
  activePoint = undefined;
  panorama?.setActiveProduct(undefined);
  panorama?.clearPoint();
  gaiaPanel.inert = true;
  panelMorph.close(() => {
    gaiaPanel.hidePopover();
    delete gaiaFloat.dataset.panelOpen;
    products.reset();
    gaiaPanel.inert = false;
    updateTourControls();
    gaiaFloat.style.removeProperty('translate');
    gaiaButton.setAttribute('aria-expanded', 'false');
    gaiaOrbit.setAttribute('aria-expanded', 'false');
    if (gaiaFloat.dataset.customPos === 'true') {
      const savedX = Number.parseFloat(gaiaFloat.style.getPropertyValue('--gaia-user-left'));
      const savedY = Number.parseFloat(gaiaFloat.style.getPropertyValue('--gaia-user-top'));
      if (Number.isFinite(savedX) && Number.isFinite(savedY)) {
        const clamped = clampGaiaPosition(savedX, savedY);
        applyGaiaCustomPos(clamped.x, clamped.y);
      }
    }
    if (restoreFocus && (document.activeElement === document.body || gaiaPanel.contains(document.activeElement))) {
      gaiaTrigger.focus({ preventScroll: true });
    }
  });
}

function clearActivePoint() {
  if (!activePoint && !pointExperiencePanel.isOpen()) return;
  activePoint = undefined;
  pointExperiencePanel.close();
  panorama?.clearPoint();
  updateTourControls();
}

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  if (isGaiaOpen()) {
    if (gaiaPoint.matches(':is(:open)')) return;
    event.preventDefault();
    closeGaia();
  } else if (activePoint) {
    event.preventDefault();
    clearActivePoint();
  } else if (activeSuiteCelebration) {
    event.preventDefault();
    activeSuiteCelebration = null;
    updateTourControls();
  }
});
function dismissGaiaOutside(event: Event) {
  const target = event.target as Element;
  if (target.closest?.('.product-hotspot, .point-hotspot, .kiosk-hotspot, .tablet-screen, .universal-screen-hud, .editor-hud, .laguna-desk-pad, .laguna-desk-orbit, .laguna-overlay, .suite-stay-dock, .kiro-beacon, .kiro-overlay, .kiro-panel')) return;
  if (pointExperiencePanel.contains(target)) return;
  if (target.closest?.('.tour-hotspot')) {
    closeGaia();
    if (activePoint) {
      activePoint = undefined;
      updateTourControls();
    }
    return;
  }
  if (!gaiaPanel.contains(target) && !gaiaTourCard.contains(target) && !gaiaOrbit.contains(target) && !gaiaButton.contains(target) && !volumeControlEl.contains(target)) {
    closeGaia();
    clearActivePoint();
  }
}
document.addEventListener('click', dismissGaiaOutside, true);
document.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'touch' || (activePoint && !isGaiaOpen())) {
    dismissGaiaOutside(event);
  }
}, { capture: true, passive: true });

gaiaTabs.addEventListener('click', (event) => {
  const tab = (event.target as Element).closest('button');
  if (tab && tabs.includes(tab)) selectTab(tab);
});

gaiaTabs.addEventListener('keydown', (event) => {
  const visibleTabs = tabs.filter((t) => !t.hidden);
  const index = visibleTabs.indexOf(event.target as HTMLButtonElement);
  if (index < 0) return;
  let target: number;
  switch (event.key) {
    case 'ArrowLeft': target = (index + visibleTabs.length - 1) % visibleTabs.length; break;
    case 'ArrowRight': target = (index + 1) % visibleTabs.length; break;
    case 'Home': target = 0; break;
    case 'End': target = visibleTabs.length - 1; break;
    default: return;
  }
  event.preventDefault();
  selectTab(visibleTabs[target]);
  visibleTabs[target].focus();
});

function returnToViewer() {
  closeGaia(false);
  viewer.focus({ preventScroll: true });
}

async function pointAt(point: ScenePoint, zoom?: number, persistent = false, preserveAudio = false) {
  if (!persistent && point.screenId && universalScreensStage) {
    clearActivePoint();
    return universalScreensStage.focusScreen(point.screenId);
  }
  const { id } = scenes[activeIndex];
  panorama.clearPoint();
  const heading = point.curiosity
    ? `${visitorName ? `¿Sabías que, ${visitorName}…?` : '¿Sabías que…?'} · ${point.label}`
    : point.trivia
      ? `${visitorName ? `Trivia para ${visitorName}` : 'Trivia'} · ${point.label}`
      : point.label;
  const message = persistent ? `${activeExperience.agentName} señala ${point.label}.` : showTourDetails(heading, point.description);
  if (!persistent) {
    activePoint = point;
    if (point.experience) {
      const wasExpOpen = pointExperiencePanel.isOpen();
      if (isGaiaOpen()) closeGaia(false);
      if (!wasExpOpen) bounceGaia();
      pointExperiencePanel.open(point, scenes[activeIndex].points, preserveAudio);
    } else {
      pointExperiencePanel.close();
      gaiaFloat.style.removeProperty('translate');
    }
    if (!preserveAudio && !point.experience) {
      if (point.audioSrc) {
        playPointNarration(point.audioSrc, point, false);
      } else {
        narratingPoint = undefined;
        voiceNarrator.stop();
      }
    }
    updateTourControls();
  }
  const clearCard = () => {
    if (activePoint === point && !isGaiaOpen()) {
      activePoint = undefined;
      pointExperiencePanel.close();
      updateTourControls();
    }
  };
  const targetZoom = zoom ?? point.experience?.focusZoom;
  if (!await panorama.pointAt(point, targetZoom, persistent, clearCard) || opening || id !== scenes[activeIndex].id) {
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
  returnToViewer();
  void pointAt(point);
});

function updateTourControls() {
  const panelOpen = isGaiaOpen() || pointExperiencePanel.isOpen() || Boolean(robotDog?.isOpen()) || Boolean(vehicleShowcase?.isOpen()) || Boolean(buildingShowcase?.isOpen());
  const showSuiteCard = Boolean(activeSuiteCelebration && !activePoint && !panelOpen);
  const showCard = Boolean((activePoint && !activePoint.experience) || showSuiteCard);
  if (activePoint?.curiosity) gaiaTourCard.dataset.curiosity = 'true';
  else delete gaiaTourCard.dataset.curiosity;
  if (activePoint?.trivia) gaiaTourCard.dataset.trivia = 'true';
  else delete gaiaTourCard.dataset.trivia;
  if (showSuiteCard && activeSuiteCelebration) {
    gaiaTourCard.dataset.suiteStay = 'true';
    gaiaSuiteBadge.hidden = false;
    gaiaTourTitle.textContent = activeSuiteCelebration.name;
    gaiaTourDescription.textContent = activeSuiteCelebration.summary;
    gaiaTourDescription.hidden = false;
    gaiaSuiteList.replaceChildren(
      ...activeSuiteCelebration.highlights.map((item) => {
        const li = document.createElement('li');
        li.textContent = item;
        return li;
      }),
    );
    gaiaSuiteList.hidden = false;
  } else {
    delete gaiaTourCard.dataset.suiteStay;
    gaiaSuiteBadge.hidden = true;
    gaiaSuiteList.hidden = true;
  }
  pointQuiz.render(activePoint);
  gaiaButton.inert = showCard || panelOpen;
  volumeControl.setInert(panelOpen);
  const cardWasHidden = gaiaTourCard.hidden;
  gaiaTourCard.hidden = !showCard;
  if (!tabletStage?.isEnabled() && panelOpen && cardWasHidden !== gaiaTourCard.hidden) {
    panelMorph.syncOrigin(gaiaTrigger);
  }
}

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
  const agent = activeExperience.agentName;
  const isUniversal = activeExperience.id === 'universal';

  const matchedProduct = scene.products.find((product) =>
    query.includes(normalizeQuestion(product.label)) ||
    product.label.split(' ').some((word) => word.length > 3 && query.includes(normalizeQuestion(word))),
  );
  if (matchedProduct) {
    const checkoutHint = SELF_CHECKOUT_KIOSK.enabled
      ? ' Puedes agregarlo al carrito y pagarlo en el Autopago de Paseo central.'
      : ' Puedes agregarlo a tu carrito desde la pestaña Productos.';
    return `${lead}${matchedProduct.label} (${formatUsd(matchedProduct.price)}): ${matchedProduct.description} Material: ${matchedProduct.material}.${checkoutHint}`;
  }
  if (!isUniversal && SELF_CHECKOUT_KIOSK.enabled && /\b(autopago|pagar|pago|comprar|compra|carrito|precio\w*|cuest\w*|tarjeta)\b/.test(query)) {
    const { itemCount, total } = cartStore.getTotals();
    const cartInfo = itemCount > 0 ? `Llevas ${itemCount} en tu carrito (${formatUsd(total)} IVA incl.). ` : '';
    return `${lead}${cartInfo}En Paseo central encontrarás el tótem físico de Autopago Gaia junto al escaparate izquierdo: acércate y toca su pantalla para pagar con tarjeta.`;
  }
  if (/\b(hola|buenas|saludos|quien eres|mi nombre|como me llamo|uni\b)\b/.test(query)) {
    return isUniversal
      ? `¡Hola${vocative}! Soy ${agent}, tu guía en Universal · El Universo de los Idiomas. Estamos en ${scene.name}; pregúntame qué vemos aquí, qué zonas de idiomas visitar o cómo avanzar.`
      : `¡Hola${vocative}! Soy ${agent}, tu guía en este recorrido. Estamos en ${scene.name}; pregúntame qué vemos aquí, qué puntos destacan, qué productos 3D hay o adónde ir.`;
  }
  if (isUniversal && /\b(zonas?|categorias?|idiomas?|pabellon\w*|paises|visitar|areas?)\b/.test(query)) {
    const zoneNames = activeExperience.categories?.map((c) => c.name).join(', ') ?? 'Ingreso, Mundo Francés, Mundo Portugués, Mundo Alemán, Mundo Inglés, Mundo Niños y Mundo Español';
    return `${lead}En Universal puedes recorrer 7 zonas temáticas: ${zoneNames}. Abre la pestaña Mapa para elegir cualquier categoría y trazar la línea guía hasta allí.`;
  }
  if (scene.products.length && /\b(productos?|objetos?|modelos?|3d|material\w*|catalog\w*)\b/.test(query)) {
    return `${visitorName ? `${visitorName}, en` : 'En'} ${scene.name} puedes inspeccionar en 3D: ${scene.products.map((product) => `${product.label} (${product.material.toLowerCase()})`).join(' y ')}. Abre la pestaña Productos o toca sus iconos en el panorama.`;
  }
  if (/\b(ir|adonde|siguiente|ruta|destino|seguir|continuar)\b/.test(query)) {
    const nextPlaces = scene.links
      .map(({ nodeId }) => scenes.find(({ id }) => id === nodeId)?.name)
      .filter((n): n is string => Boolean(n));
    return nextPlaces.length
      ? `Desde ${scene.name}${vocative} tienes conexión directa hacia ${nextPlaces.join(', ')}. Toca los discos luminosos en el suelo o elige un destino en la pestaña Mapa.`
      : `${scene.name} es una vista independiente; abre la pestaña Mapa para saltar a cualquier otra ubicación del recorrido.`;
  }
  if (/\b(destaca\w*|puntos? de interes|senala\w*|sabias|curios\w*|datos?)\b/.test(query) ||
    (scene.points.length > 0 && scene.points.some((point) => query.includes(normalizeQuestion(point.label.split(' ')[0]))))) {
    return scene.points.length
      ? isUniversal
        ? `En ${scene.name}${vocative} puedes explorar puntos interactivos («¿Sabías que…?» y trivias) sobre: ${scene.points.map((point) => point.label).join(', ')}. Toca los marcadores en el panorama o elígelos en «Señalar» desde Mapa.`
        : `Puedes señalar estos puntos${vocative}: ${scene.points.map((point) => point.label).join(', ')}. Abre Mapa, toca «Señalar» y elige uno.`
      : `En ${scene.name}${vocative} puedes girar libremente en 360° o usar el Mapa por categorías para trazar una ruta guiada hacia cualquiera de las 45 escenas.`;
  }
  if (/\b(aqui|lugar|ver|describ\w*|donde|estoy|escena)\b/.test(query)) {
    return `Estás en ${scene.name}${vocative}. ${scene.description}`;
  }
  return isUniversal
    ? `${visitorName ? `${visitorName}, soy` : 'Soy'} ${agent}: puedo contarte en qué lugar estás, qué zonas de idiomas existen en Universal y cómo desplazarte entre sus 45 escenas.`
    : `${visitorName ? `${visitorName}, en` : 'En'} esta demo puedo contarte qué hay en el lugar, qué puntos destacan, qué productos 3D hay y adónde puedes ir.`;
}

function postQuestion(question: string) {
  chatWelcomePlayed = true;
  chatWelcomeVoice.stop();
  if (activeExperience.id === 'gaia' && gaiaVoiceUi.isConfigured()) {
    void gaiaVoiceUi.sendChatMessage(question);
    return;
  }
  function bubble(author: string, text: string, className: string) {
    const message = document.createElement('p');
    message.className = className;
    const label = document.createElement('span');
    label.className = 'sr-only';
    label.textContent = `${author}: `;
    message.append(label, text);
    return message;
  }

  const agent = activeExperience.agentName;
  const reply = answerQuestion(question);
  const userMessage = bubble(visitorName || 'Tú', question, 'gaia-user-message');
  const typing = document.createElement('p');
  typing.className = 'gaia-typing';
  typing.setAttribute('aria-label', `${agent} está escribiendo`);
  typing.innerHTML = '<span></span><span></span><span></span>';

  chatMessages.append(userMessage, typing);
  chatMessages.scrollTop = chatMessages.scrollHeight;

  window.setTimeout(() => {
    typing.replaceWith(bubble(agent, reply, 'gaia-bot-message'));
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }, 620);
}

chatForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const question = chatInput.value.trim();
  if (!question) return;

  postQuestion(question);
  chatForm.reset();
  chatInput.focus();
});

async function startExperience(experience: ExperienceConfig): Promise<boolean> {
  await pointsDbReady;
  pointsDb.applyToExperience(experience);
  activeExperience = experience;
  document.title = experience.id === 'universal'
    ? 'Universal Idiomas · Recorrido 360°'
    : 'Gaia World · Recorrido 360°';
  scenes = experience.scenes;
  activeIndex = 0;
  tour.dataset.experience = experience.id;
  syncExperienceAgentDom(experience, {
    brandEl: tourBrand,
    locationHud: tourLocation,
    orbitBtn: gaiaOrbit,
    avatarHeart: gaiaAvatarHeart,
    avatarUni: gaiaAvatarUni,
    captionLabel: gaiaButtonLabel,
    panel: gaiaPanel,
    tabsList: gaiaTabs,
    chatTab,
    chatTabSuffix: gaiaTabChatSuffix,
    chatHead,
    chatMessages,
    chatDock,
    chatForm,
    questionLabel: chatQuestionLabel,
  });
  uniQa.setActive(experience.id === 'universal');
  gaiaVoiceUi.setEnabled(experience.id === 'gaia');
  agentWelcome.setExperience({
    agentName: experience.agentName,
    isUniversal: experience.id === 'universal',
    worldName: experience.name,
  });
  ambientMusic.setExperience(experience);
  const hasNarratedPoints = experience.scenes.some((s) =>
    s.points.some((p) => Boolean(p.audioSrc || p.experience)),
  );
  volumeControl.setVisible(ambientMusic.hasAudio() || Boolean(experience.presenterVideo) || hasNarratedPoints);
  syncChatGreeting();
  settings.setExperience(experience);
  productsTab.hidden = !experience.enableGaiaExtras;
  if (
    !experience.enableGaiaExtras &&
    productsTab.getAttribute('aria-selected') === 'true'
  ) {
    selectTab(mapTab);
  }

  tour.hidden = false;

  worldsDock?.dispose();
  worldsDock = undefined;
  if (experience.id === 'gaia') {
    worldsDock = createWorldsDockController({
      tourRoot: tour,
      onSelectWorld: (world) => guideToWorld(world, true),
    });
  }

  buildSceneButtons(scenes, experience.categories);
  showScene(scenes[0].id);
  setStatus('loading', 'Cargando el recorrido…');
  sceneLoader.cancelAll();

  try {
    panorama = createPanorama(
      viewer,
      openScene,
      showScene,
      onViewMove,
      (product) => {
        if (!panorama || opening || status.dataset.state !== 'ready') return;
        const storeProduct = findStoreProductByModel(product.model);
        if (storeProduct && storeShowcase) {
          storeShowcase.open(storeProduct, scenes[activeIndex]?.name ?? '');
          return;
        }
        openGaiaTab(productsTab, gaiaOrbit, false);
        products.open(product);
      },
      (point) => {
        if (!panorama || opening || status.dataset.state !== 'ready') return;
        returnToViewer();
        void pointAt(point);
      },
      experience,
      sceneLoader,
    );
    editMode.attachPanorama();

    if (experience.enableGaiaExtras) {
      if (SELF_CHECKOUT_KIOSK.enabled) {
        const kioskUi = createKioskUi({
          cartStore,
          catalog: allCatalogProducts,
          getVisitorName: () => visitorName,
          isFocused: () => kioskStage?.isFocused() ?? false,
          onRequestFocus: () => {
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
        kioskStage.setScene(scenes[activeIndex].id);
      }
      if (PRESENTATION_PEDESTAL.enabled) {
        const presentationUi = createPresentationUi({
          isFocused: () => presentationStage?.isFocused() ?? false,
          onRequestFocus: () => {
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
        presentationStage.setScene(scenes[activeIndex].id);
      }
      elevatorRide?.dispose();
      elevatorRide = createElevatorRideController({
        viewerContainer: viewer,
        tourRoot: tour,
        panorama,
        config: {
          ...GAIA_AQUARIUM_ELEVATOR,
          videoSrc: `${panoramaPath(GAIA_AQUARIUM_ELEVATOR.sceneId)}/${GAIA_AQUARIUM_ELEVATOR.videoSrc}`,
        },
        onBeforeEnter() {
          closeGaia(false);
          clearActivePoint();
          pointExperiencePanel.close();
          voiceNarrator.stop();
        },
        onPhaseChange(phase) {
          if (status.dataset.state !== 'ready') return;
          if (phase === 'descending') {
            status.textContent = 'Descendiendo en el ascensor panorámico hacia el Acuario 360°…';
          } else if (phase === 'aquarium') {
            status.textContent = 'Acuario Submarino 360° activo. Gira libremente y pulsa «Subir al muelle» cuando quieras regresar.';
          } else if (phase === 'ascending') {
            status.textContent = 'Subiendo de regreso al Muelle de la Isla…';
          } else if (phase === 'idle') {
            status.textContent = visitorName
              ? `${scenes[activeIndex].name} listo para explorar, ${visitorName}.`
              : `${scenes[activeIndex].name} listo para explorar.`;
          }
        },
      });
      elevatorRide.setScene(scenes[activeIndex].id);
      tourismLaguna?.dispose();
      tourismLaguna = createTourismLagunaController({
        tourRoot: tour,
        panorama,
        isVoiceCallActive: () => gaiaVoiceUi.isCallActive(),
        onSelectScene(sceneId) {
          void openScene(sceneId);
        },
        onPlayVoice(audioSrc) {
          playPointNarration(audioSrc, undefined, false);
        },
        onStopVoice() {
          voiceNarrator.stop();
        },
        onBeforeOpen() {
          closeGaia(false);
          clearActivePoint();
          pointExperiencePanel.close();
          if (!gaiaVoiceUi.isCallActive()) {
            voiceNarrator.stop();
          }
        },
      });
      tourismLaguna.setScene(scenes[activeIndex].id);
      extremeBridge?.dispose();
      extremeBridge = createExtremeBridgeController({
        tourRoot: tour,
        panorama,
        onPlayVoice(audioSrc) {
          playPointNarration(audioSrc, undefined, true);
        },
        onStopVoice() {
          voiceNarrator.stop();
        },
        onBeforeOpen() {
          closeGaia(false);
          clearActivePoint();
          pointExperiencePanel.close();
          voiceNarrator.stop();
        },
      });
      extremeBridge.setScene(scenes[activeIndex].id);
      flavorIsland?.dispose();
      flavorIsland = createFlavorIslandController({
        tourRoot: tour,
        panorama,
        onPlayVoice(audioSrc) {
          playPointNarration(audioSrc, undefined, true);
        },
        onStopVoice() {
          voiceNarrator.stop();
        },
        onBeforeFocus() {
          closeGaia(false);
          clearActivePoint();
          pointExperiencePanel.close();
          voiceNarrator.stop();
        },
      });
      flavorIsland.setScene(scenes[activeIndex].id);
      suiteStay?.dispose();
      suiteStay = createSuiteStayController({
        tourRoot: tour,
        panorama,
        onSelectCelebration(celebration) {
          activeSuiteCelebration = celebration;
          if (celebration) {
            closeGaia(false);
            clearActivePoint();
            bounceGaia();
            if (status.dataset.state === 'ready') {
              status.textContent = `Suite del Lago · Ambientación ${celebration.name}.`;
            }
          } else if (status.dataset.state === 'ready') {
            status.textContent = visitorName
              ? `${scenes[activeIndex].name} listo para explorar, ${visitorName}.`
              : `${scenes[activeIndex].name} listo para explorar.`;
          }
          updateTourControls();
        },
      });
      suiteStay.setScene(scenes[activeIndex].id);
      robotDog?.dispose();
      robotDog = createRobotDogController({
        tourRoot: tour,
        panorama,
        morphAnchor: gaiaMorphAnchor,
        onBeforeOpen() {
          closeGaia(false);
          clearActivePoint();
          pointExperiencePanel.close();
          voiceNarrator.stop();
        },
        onPlayVoice(audioSrc) {
          playPointNarration(audioSrc, undefined, true);
        },
        onStopVoice() {
          voiceNarrator.stop();
        },
        onOpenChange(open) {
          if (open && status.dataset.state === 'ready') {
            status.textContent = 'Kiro · Perro robótico 3D activo. Pulsa «Ensamblar» o toca cualquier pieza para ver su ficha.';
          } else if (!open && status.dataset.state === 'ready') {
            status.textContent = visitorName
              ? `${scenes[activeIndex].name} listo para explorar, ${visitorName}.`
              : `${scenes[activeIndex].name} listo para explorar.`;
          }
        },
      });
      robotDog.setScene(scenes[activeIndex].id);
      vehicleShowcase?.dispose();
      vehicleShowcase = createVehicleShowcaseController({
        tourRoot: tour,
        viewerContainer: viewer,
        panorama,
        morphAnchor: gaiaMorphAnchor,
        onBeforeOpen() {
          closeGaia(false);
          clearActivePoint();
          pointExperiencePanel.close();
          robotDog?.close(true);
          voiceNarrator.stop();
        },
        onPlayVoice(audioSrc) {
          playPointNarration(audioSrc, undefined, true);
        },
        onStopVoice() {
          voiceNarrator.stop();
        },
        onOpenChange(open) {
          if (open && status.dataset.state === 'ready') {
            status.textContent = 'Gaia GT · Vitrina 3D activa. Arrastra para rotar, activa Explosión 3D o toca cualquier pieza.';
          } else if (!open && status.dataset.state === 'ready') {
            status.textContent = visitorName
              ? `${scenes[activeIndex].name} listo para explorar, ${visitorName}.`
              : `${scenes[activeIndex].name} listo para explorar.`;
          }
        },
      });
      vehicleShowcase.setScene(scenes[activeIndex].id);
      buildingShowcase?.dispose();
      buildingShowcase = createBuildingShowcaseController({
        tourRoot: tour,
        viewerContainer: viewer,
        panorama,
        morphAnchor: gaiaMorphAnchor,
        onBeforeOpen() {
          closeGaia(false);
          clearActivePoint();
          pointExperiencePanel.close();
          robotDog?.close(true);
          vehicleShowcase?.close(true);
          voiceNarrator.stop();
        },
        onOpenChange(open) {
          if (open && status.dataset.state === 'ready') {
            status.textContent = 'Residencias Pacífico · Maqueta 3D activa. Arrastra para rotar, despliega los niveles o toca un espacio.';
          } else if (!open && status.dataset.state === 'ready') {
            status.textContent = visitorName
              ? `${scenes[activeIndex].name} listo para explorar, ${visitorName}.`
              : `${scenes[activeIndex].name} listo para explorar.`;
          }
        },
      });
      buildingShowcase.setScene(scenes[activeIndex].id);
      meditationSanctuary?.dispose();
      meditationSanctuary = createMeditationSanctuaryController({
        tourRoot: tour,
        panorama,
        isVoiceCallActive: () => gaiaVoiceUi.isCallActive(),
        onBeforeStart() {
          closeGaia(false);
          clearActivePoint();
          pointExperiencePanel.close();
          voiceNarrator.stop();
        },
        onPlayVoice(audioSrc, userInitiated) {
          playPointNarration(audioSrc, undefined, userInitiated);
        },
        onStopVoice() {
          voiceNarrator.stop();
        },
        onExperienceChange(exp) {
          if (status.dataset.state !== 'ready') return;
          if (exp) {
            status.textContent = `Meditación · ${exp.title} (${exp.subtitle}) activa. Explora en 360° o pulsa «Volver» para regresar al santuario.`;
          } else {
            status.textContent = visitorName
              ? `${scenes[activeIndex].name} listo para explorar, ${visitorName}.`
              : `${scenes[activeIndex].name} listo para explorar.`;
          }
        },
      });
      meditationSanctuary.setScene(scenes[activeIndex].id);
    } else {
      elevatorRide?.dispose();
      elevatorRide = undefined;
      tourismLaguna?.dispose();
      tourismLaguna = undefined;
      extremeBridge?.dispose();
      extremeBridge = undefined;
      flavorIsland?.dispose();
      flavorIsland = undefined;
      suiteStay?.dispose();
      suiteStay = undefined;
      robotDog?.dispose();
      robotDog = undefined;
      vehicleShowcase?.dispose();
      vehicleShowcase = undefined;
      buildingShowcase?.dispose();
      buildingShowcase = undefined;
      meditationSanctuary?.dispose();
      meditationSanctuary = undefined;
      activeSuiteCelebration = null;
    }

    if (experience.presenterVideo) {
      presenterStage = createPresenterStage({
        viewerContainer: viewer,
        panorama,
        config: experience.presenterVideo,
        onPlaybackChange(playing) {
          presenterPlaying = playing;
          if (playing) voiceNarrator.stop();
          syncAmbientDucking();
          if (status.dataset.state === 'ready') {
            status.textContent = playing
              ? 'Reproduciendo presentación de bienvenida. Haz clic nuevamente para pausar.'
              : 'Presentación en pausa. Haz clic en la presentadora para reproducir.';
          }
        },
      });
      const currentVol = volumeControl.getState();
      presenterStage.setMasterVolume(currentVol.volume, currentVol.muted);
      presenterStage.setScene(scenes[activeIndex].id);
    }

    universalScreensStage?.dispose();
    universalScreensStage = undefined;
    if (experience.id === 'universal') {
      universalScreensStage = createUniversalScreensStage({
        viewerContainer: viewer,
        tourRoot: tour,
        panorama,
        onFocusChange(focused, screen) {
          if (focused && screen) {
            closeGaia(false);
            clearActivePoint();
            presenterStage?.pause();
            voiceNarrator.stop();
            status.textContent = `${screen.topic.label}: vista cercana activa${visitorName ? `, ${visitorName}` : ''}. Pulsa Esc o el botón de volver para salir.`;
          } else if (status.dataset.state === 'ready') {
            status.textContent = visitorName
              ? `${scenes[activeIndex].name} listo para explorar, ${visitorName}.`
              : `${scenes[activeIndex].name} listo para explorar.`;
          }
        },
        onNavigateToClosestScene(screen) {
          closeGaia(false);
          clearActivePoint();
          guideToScene(screen.closestSceneId);
          const targetName = scenes.find((s) => s.id === screen.closestSceneId)?.name ?? screen.closestSceneId;
          status.textContent = `Sigue la línea azul hacia ${targetName} para ver «${screen.topic.label}» de cerca.`;
        },
        onPlaybackChange(playing) {
          screenVideoPlaying = playing;
          if (playing) {
            presenterStage?.pause();
            voiceNarrator.stop();
          }
          syncAmbientDucking();
        },
      });
      const currentVol = volumeControl.getState();
      universalScreensStage.setMasterVolume(currentVol.volume, currentVol.muted);
      universalScreensStage.setScene(scenes[activeIndex].id);
    }

    storeShowcase?.dispose();
    storeShowcase = undefined;
    storeProductsStage?.dispose();
    storeProductsStage = undefined;
    if (experience.id === 'gaia') {
      storeShowcase = createStoreShowcase({
        tourRoot: tour,
        cartStore,
        onFocusProduct(product) {
          storeProductsStage?.setHiddenProductId(product?.id ?? null);
          if (product) {
            closeGaia(false);
            clearActivePoint();
            void kioskStage?.exitFocus(false);
            void presentationStage?.exitFocus(false);
            void pointAt(product, Math.max(40, product.zoom - 10), false);
          } else {
            panorama?.clearPoint();
          }
        },
        onOpenCart() {
          openGaiaTab(productsTab, gaiaOrbit, false);
          products.openCart();
        },
      });
      storeProductsStage = createStoreProductsStage({
        viewerContainer: viewer,
        panorama,
        onSelectProduct(product) {
          if (!panorama || opening || status.dataset.state !== 'ready') return;
          storeShowcase?.open(product, scenes[activeIndex]?.name ?? '');
        },
      });
      storeProductsStage.setScene(scenes[activeIndex].id);
    }

    tabletStage = createTabletStage({
      viewerContainer: viewer,
      tourRoot: tour,
      panorama,
      panelElement: gaiaPanel,
      variant: experience.id,
      agentName: experience.agentName,
      tabletTitle: experience.tabletTitle,
      tabletSubtitle: experience.tabletSubtitle,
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
    if (!vrStage) {
      vrStage = createVrStage({
        tourRoot: tour,
        viewerContainer: viewer,
        vrButton: vrModeButton,
        vrButtonLabel: vrModeLabel,
        cartStore,
        panoramaPath,
        getExperience: () => activeExperience,
        getScenes: () => scenes,
        getActiveSceneIndex: () => activeIndex,
        getVisitorName: () => visitorName,
        getGuidedTargetId: () => guidedTargetScene,
        getOverlaySettings: () => settings.getState(),
        getCameraYawPitch: () => {
          const cam = panorama.getCameraState();
          return { yaw: cam.yaw, pitch: cam.pitch, vFovDeg: cam.vFovDeg };
        },
        getVolumeState: () => volumeControl.getState(),
        getVoiceStatus: () => voiceNarrator.getStatus(),
        askGaiaQuestion: (q) => answerQuestion(q),
        onNavigateScene: (id) => openScene(id),
        onGuideToScene: (id) => {
          if (!id) {
            guidedTargetScene = null;
            routeGuide?.setGuide(scenes[activeIndex].id, null);
            panorama?.requestRender();
            return;
          }
          guideToScene(id);
        },
        onSyncExitView: (yaw, pitch) => {
          panorama?.setView(yaw, pitch);
          panorama?.requestRender();
        },
        onPlayPointVoice: (pt) => {
          if (pt.audioSrc) {
            playPointNarration(pt.audioSrc, pt, false);
          }
        },
        onStopVoice: () => {
          voiceNarrator.stop();
        },
        onSetMuted: (muted) => {
          volumeControl.setMuted(muted);
        },
        onSetVolume: (vol) => {
          volumeControl.setVolume(vol);
        },
        onToggleSetting: (key) => {
          const cur = settings.getState();
          settings.setSetting(key, !cur[key]);
        },
        onToggleCleanView: () => {
          settings.toggleCleanView();
        },
        onResetSettings: () => {
          settings.resetDefaults();
        },
        onMediaDuckChange: (playing) => {
          vrMediaPlaying = playing;
          syncAmbientDucking();
        },
        onBeforeEnterVr: () => {
          closeGaia(false);
          clearActivePoint();
          elevatorRide?.exitImmediate();
          tourismLaguna?.close();
          extremeBridge?.close();
          flavorIsland?.close();
          buildingShowcase?.close(true);
          vehicleShowcase?.close(true);
          meditationSanctuary?.close();
          presenterStage?.pause();
          void universalScreensStage?.exitFocus(false);
          void kioskStage?.exitFocus(false);
          void presentationStage?.exitFocus(false);
          panorama?.stopMotion();
        },
      });
    }
    panorama.onRender(() => {
      const step = routeGuide?.getActiveStep();
      routeGuide?.renderProjection(step ? panorama.projectPosition(step.linkPosition) : null);
    });
    firstScene = openScene(scenes[0].id);
  } catch {
    setStatus('error', 'No se pudo iniciar la vista 360°. Comprueba que WebGL esté disponible y recarga la página.');
    for (const button of [previous, next, ...buttons]) button.disabled = true;
  }

  return firstScene ?? Promise.resolve(false);
}

function applyExperienceHead(id: ExperienceId) {
  const isGaia = id === 'gaia';
  document.title = isGaia ? 'Gaia World · Recorrido 360°' : 'Universal Idiomas · Recorrido 360°';
  let iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!iconLink) {
    iconLink = document.createElement('link');
    iconLink.rel = 'icon';
    document.head.append(iconLink);
  }
  iconLink.type = isGaia ? 'image/png' : 'image/svg+xml';
  iconLink.href = isGaia ? './favicon-gaia.png' : './favicon.svg';
  const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.content = isGaia ? '#122622' : '#0b1d4d';
  }
}

function launchExperience(id: ExperienceId) {
  applyExperienceHead(id);
  const selected = id === 'universal' ? universalExperience : gaiaExperience;
  presenterPlaying = false;
  voiceNarrator.stop();
  ambientMusic.setExperience(selected);
  ambientMusic.setScene(selected.scenes[0].id);
  const ready = startExperience(selected);
  const finishPortal = () => {
    tour.inert = false;
    viewer.focus({ preventScroll: true });
  };
  if (id === 'universal') {
    void experienceMenu.playUniversalPortal(ready).then(finishPortal);
  } else {
    void experienceMenu.playGaiaPortal(ready).then(finishPortal);
  }
}

const normalizedPath = window.location.pathname.replace(/\/+$/, '');
const route: 'experiences' | ExperienceId = /\/gaia$/i.test(normalizedPath)
  ? 'gaia'
  : /\/universal$/i.test(normalizedPath)
    ? 'universal'
    : 'experiences';

if (route === 'experiences') {
  const rootPath = normalizedPath.replace(/\/experiences$/i, '') || '/';
  if (window.location.pathname !== rootPath) {
    window.history.replaceState(null, '', `${rootPath}${window.location.search}${window.location.hash}`);
  }
} else if (window.location.pathname !== normalizedPath && normalizedPath) {
  window.history.replaceState(null, '', `${normalizedPath}${window.location.search}${window.location.hash}`);
}
if (route === 'experiences') {
  document.title = 'Experiencias 360° · Gaia World & Universal';
} else {
  applyExperienceHead(route);
}

const experienceMenu = createExperienceMenu({
  container: experienceMenuEl,
  initialPortal: route === 'experiences' ? undefined : route,
  onSelect: launchExperience,
});

if (route === 'gaia') {
  launchExperience('gaia');
} else if (route === 'universal') {
  launchExperience('universal');
}
