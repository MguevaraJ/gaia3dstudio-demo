import './settings.css';
import { PRESENTATION_PEDESTAL, SELF_CHECKOUT_KIOSK } from '../tour/manifest';

export interface OverlaySettingsState {
  products: boolean;
  points: boolean;
  arrows: boolean;
  kiosk: boolean;
  routeGuide: boolean;
  quiz: boolean;
  smoothMotion: boolean;
  tabletMode: boolean;
}

export type OverlaySettingKey = keyof OverlaySettingsState;

export interface SettingsControllerOptions {
  container: HTMLElement;
  tourRoot: HTMLElement;
  getVisitorName: () => string;
  onVisitorNameChange: (name: string) => void;
  onSettingChange: (key: OverlaySettingKey, enabled: boolean, state: OverlaySettingsState) => void;
  onToggleEditMode?: () => void;
}

const STORAGE_KEY = 'gaia-overlay-settings-v1';

const GAIA_ONLY_KEYS = new Set<OverlaySettingKey>(['products', 'kiosk']);

const OVERLAY_KEYS: OverlaySettingKey[] = [
  'products',
  'points',
  'arrows',
  'kiosk',
  'routeGuide',
  'quiz',
];

const DEFAULT_SETTINGS: OverlaySettingsState = {
  products: true,
  points: true,
  arrows: true,
  kiosk: true,
  routeGuide: true,
  quiz: true,
  smoothMotion: true,
  tabletMode: false,
};

const OVERLAY_ITEMS: Array<{ key: OverlaySettingKey; label: string; desc: string }> = [
  {
    key: 'products',
    label: 'Pines de productos 3D',
    desc: 'Etiquetas flotantes e indicadores de borde en el panorama.',
  },
  {
    key: 'points',
    label: 'Puntos de interés y ¿Sabías que?',
    desc: 'Marcadores interactivos y tarjetas de datos curiosos en 360°.',
  },
  {
    key: 'arrows',
    label: 'Flechas de desplazamiento',
    desc: 'Controles en el suelo para avanzar entre escenas.',
  },
  {
    key: 'kiosk',
    label: 'Tótem 3D de Autopago',
    desc: 'Estación física interactiva de pago en Paseo central.',
  },
  {
    key: 'routeGuide',
    label: 'Línea guía de navegación',
    desc: 'Trazado curvo animado en 360° hacia el destino elegido.',
  },
  {
    key: 'quiz',
    label: 'Cuestionarios educativos',
    desc: 'Trivias interactivas en la tarjeta de puntos de interés.',
  },
];

const DATA_ATTR_MAP: Partial<Record<OverlaySettingKey, string>> = {
  products: 'hideProducts',
  points: 'hidePoints',
  arrows: 'hideArrows',
  kiosk: 'hideKiosk',
  routeGuide: 'hideRouteGuide',
  quiz: 'hideQuiz',
  smoothMotion: 'reducedMotion',
};

function loadSavedSettings(): OverlaySettingsState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<OverlaySettingsState>;
    return { ...DEFAULT_SETTINGS, ...parsed, tabletMode: false };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(state: OverlaySettingsState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignorar restricciones de almacenamiento
  }
}

export function createSettingsController(options: SettingsControllerOptions) {
  const {
    container,
    tourRoot,
    getVisitorName,
    onVisitorNameChange,
    onSettingChange,
    onToggleEditMode,
  } = options;

  let state = loadSavedSettings();
  let visibleOverlayKeys: OverlaySettingKey[] = [...OVERLAY_KEYS];
  const switches = new Map<OverlaySettingKey, HTMLInputElement>();
  const overlayRows = new Map<OverlaySettingKey, HTMLLabelElement>();

  container.innerHTML = `
    <div class="gaia-product-header">
      <div>
        <p class="overline">Preferencias del visor</p>
        <h2>Configuración</h2>
      </div>
      <span id="gaia-settings-count" class="overline"></span>
    </div>
    <div class="gaia-settings-body">
      <section class="gaia-settings-group" aria-labelledby="gaia-settings-overlays-title">
        <div class="gaia-settings-group-head">
          <h3 id="gaia-settings-overlays-title" class="gaia-settings-group-title">Agregados superpuestos</h3>
          <button type="button" id="gaia-settings-toggle-all" class="gaia-settings-pill-btn"></button>
        </div>
        <div id="gaia-settings-overlay-list"></div>
      </section>
      <section class="gaia-settings-group" aria-labelledby="gaia-settings-exp-title">
        <div class="gaia-settings-group-head">
          <h3 id="gaia-settings-exp-title" class="gaia-settings-group-title">Experiencia e interfaz</h3>
        </div>
        <label class="gaia-settings-item">
          <span class="gaia-settings-text">
            <span class="gaia-settings-label">Transiciones y efectos suaves</span>
            <span id="gaia-settings-motion-desc" class="gaia-settings-desc">Animaciones de cámara, caminata 3D y flotación de Gaia.</span>
          </span>
          <input type="checkbox" class="gaia-switch" data-setting-key="smoothMotion">
        </label>
        <div class="gaia-settings-item">
          <label for="gaia-settings-visitor" class="gaia-settings-text">
            <span class="gaia-settings-label">Nombre de visitante</span>
            <span id="gaia-settings-visitor-desc" class="gaia-settings-desc">Usado por Gaia en el chat y en el recibo de Autopago.</span>
          </label>
        </div>
        <div class="gaia-settings-field">
          <input id="gaia-settings-visitor" class="gaia-settings-input" type="text" maxlength="40" placeholder="Tu nombre…">
        </div>
        <div class="gaia-settings-actions">
          <button type="button" id="gaia-settings-edit-mode" class="gaia-settings-btn gaia-settings-btn-wide gaia-settings-btn-edit" aria-pressed="false">Modo edición</button>
          <button type="button" id="gaia-settings-reset" class="gaia-settings-btn gaia-settings-btn-wide">Restablecer valores por defecto</button>
        </div>
      </section>
    </div>
  `;

  const overlayList = container.querySelector<HTMLElement>('#gaia-settings-overlay-list')!;
  const toggleAllBtn = container.querySelector<HTMLButtonElement>('#gaia-settings-toggle-all')!;
  const countBadge = container.querySelector<HTMLElement>('#gaia-settings-count')!;
  const visitorInput = container.querySelector<HTMLInputElement>('#gaia-settings-visitor')!;
  const motionDesc = container.querySelector<HTMLElement>('#gaia-settings-motion-desc')!;
  const visitorDesc = container.querySelector<HTMLElement>('#gaia-settings-visitor-desc')!;

  for (const item of OVERLAY_ITEMS) {
    const label = document.createElement('label');
    label.className = 'gaia-settings-item';
    label.innerHTML = `
      <span class="gaia-settings-text">
        <span class="gaia-settings-label">${item.label}</span>
        <span class="gaia-settings-desc">${item.desc}</span>
      </span>
      <input type="checkbox" class="gaia-switch" data-setting-key="${item.key}">
    `;
    overlayRows.set(item.key, label);
    overlayList.append(label);
  }

  container.querySelectorAll<HTMLInputElement>('input[data-setting-key]').forEach((input) => {
    const key = input.dataset.settingKey as OverlaySettingKey;
    switches.set(key, input);
    input.addEventListener('change', () => {
      updateKey(key, input.checked);
    });
  });

  function applyDomAttributes() {
    for (const [key, attr] of Object.entries(DATA_ATTR_MAP) as Array<[OverlaySettingKey, string]>) {
      if (!attr) continue;
      if (!state[key]) tourRoot.dataset[attr] = 'true';
      else delete tourRoot.dataset[attr];
    }
    const activeCount = visibleOverlayKeys.filter((k) => state[k]).length;
    countBadge.textContent = `${activeCount}/${visibleOverlayKeys.length} capas`;
    toggleAllBtn.textContent = activeCount === visibleOverlayKeys.length ? 'Vista limpia (ocultar)' : 'Mostrar todas';
    for (const [key, input] of switches) {
      input.checked = state[key];
    }
  }

  function updateKey(key: OverlaySettingKey, enabled: boolean) {
    state = { ...state, [key]: enabled };
    saveSettings(state);
    applyDomAttributes();
    onSettingChange(key, enabled, state);
  }

  function toggleCleanView() {
    const allEnabled = visibleOverlayKeys.every((k) => state[k]);
    const nextValue = !allEnabled;
    for (const key of visibleOverlayKeys) {
      state[key] = nextValue;
    }
    saveSettings(state);
    applyDomAttributes();
    for (const key of visibleOverlayKeys) {
      onSettingChange(key, nextValue, state);
    }
  }

  function resetDefaults() {
    state = { ...DEFAULT_SETTINGS };
    saveSettings(state);
    applyDomAttributes();
    (Object.keys(DEFAULT_SETTINGS) as OverlaySettingKey[]).forEach((key) => {
      onSettingChange(key, state[key], state);
    });
  }

  toggleAllBtn.addEventListener('click', toggleCleanView);

  visitorInput.addEventListener('input', () => {
    onVisitorNameChange(visitorInput.value);
  });

  const editModeBtn = container.querySelector<HTMLButtonElement>('#gaia-settings-edit-mode')!;
  editModeBtn.addEventListener('click', () => {
    onToggleEditMode?.();
  });

  container.querySelector('#gaia-settings-reset')?.addEventListener('click', resetDefaults);

  applyDomAttributes();

  return {
    getState: () => ({ ...state }),
    setSetting(key: OverlaySettingKey, enabled: boolean) {
      updateKey(key, enabled);
    },
    setEditModeActive(active: boolean) {
      editModeBtn.setAttribute('aria-pressed', String(active));
      editModeBtn.textContent = active ? 'Salir de Modo edición' : 'Modo edición';
    },
    toggleCleanView,
    resetDefaults,
    setExperience(config: { agentName: string; enableGaiaExtras: boolean }) {
      const { agentName, enableGaiaExtras } = config;
      const showKioskSetting = enableGaiaExtras && (SELF_CHECKOUT_KIOSK.enabled || PRESENTATION_PEDESTAL.enabled);
      visibleOverlayKeys = OVERLAY_KEYS.filter((key) => {
        if (key === 'kiosk') return showKioskSetting;
        return enableGaiaExtras || !GAIA_ONLY_KEYS.has(key);
      });
      for (const [key, row] of overlayRows) {
        row.hidden = key === 'kiosk'
          ? !showKioskSetting
          : !enableGaiaExtras && GAIA_ONLY_KEYS.has(key);
      }
      motionDesc.textContent = `Animaciones de cámara, desplazamiento 3D y flotación de ${agentName}.`;
      visitorDesc.textContent = enableGaiaExtras && SELF_CHECKOUT_KIOSK.enabled
        ? `Usado por ${agentName} en el chat y en el recibo de Autopago.`
        : `Usado por ${agentName} para saludarte y guiarte durante el recorrido.`;
      applyDomAttributes();
    },
    syncVisitorName() {
      if (document.activeElement !== visitorInput) {
        visitorInput.value = getVisitorName();
      }
    },
  };
}
