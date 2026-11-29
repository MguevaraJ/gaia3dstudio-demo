import './settings.css';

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
  onCenterCamera: () => void;
  onResetGaiaPosition: () => void;
}

const STORAGE_KEY = 'gaia-overlay-settings-v1';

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
    label: 'Puntos de interés',
    desc: 'Marcadores interactivos sobre lugares destacados.',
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
    return { ...DEFAULT_SETTINGS, ...parsed };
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
    onCenterCamera,
    onResetGaiaPosition,
  } = options;

  let state = loadSavedSettings();
  const switches = new Map<OverlaySettingKey, HTMLInputElement>();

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
            <span class="gaia-settings-label">Modo Tablet en mano 3D (Prototipo)</span>
            <span class="gaia-settings-desc">Reemplaza el menú flotante de Gaia por una tablet 3D integrada abajo en mano.</span>
          </span>
          <input type="checkbox" class="gaia-switch" data-setting-key="tabletMode">
        </label>
        <label class="gaia-settings-item">
          <span class="gaia-settings-text">
            <span class="gaia-settings-label">Transiciones y efectos suaves</span>
            <span class="gaia-settings-desc">Animaciones de cámara, caminata 3D y flotación de Gaia.</span>
          </span>
          <input type="checkbox" class="gaia-switch" data-setting-key="smoothMotion">
        </label>
        <div class="gaia-settings-item">
          <label for="gaia-settings-visitor" class="gaia-settings-text">
            <span class="gaia-settings-label">Nombre de visitante</span>
            <span class="gaia-settings-desc">Usado por Gaia en el chat y en el recibo de Autopago.</span>
          </label>
        </div>
        <div class="gaia-settings-field">
          <input id="gaia-settings-visitor" class="gaia-settings-input" type="text" maxlength="40" placeholder="Tu nombre…">
        </div>
        <div class="gaia-settings-actions">
          <button type="button" id="gaia-settings-center" class="gaia-settings-btn">Centrar cámara 360°</button>
          <button type="button" id="gaia-settings-pos" class="gaia-settings-btn">Reubicar botón Gaia</button>
          <button type="button" id="gaia-settings-reset" class="gaia-settings-btn gaia-settings-btn-wide">Restablecer valores por defecto</button>
        </div>
      </section>
    </div>
  `;

  const overlayList = container.querySelector<HTMLElement>('#gaia-settings-overlay-list')!;
  const toggleAllBtn = container.querySelector<HTMLButtonElement>('#gaia-settings-toggle-all')!;
  const countBadge = container.querySelector<HTMLElement>('#gaia-settings-count')!;
  const visitorInput = container.querySelector<HTMLInputElement>('#gaia-settings-visitor')!;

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
    const activeCount = OVERLAY_KEYS.filter((k) => state[k]).length;
    countBadge.textContent = `${activeCount}/${OVERLAY_KEYS.length} capas`;
    toggleAllBtn.textContent = activeCount === OVERLAY_KEYS.length ? 'Vista limpia (ocultar)' : 'Mostrar todas';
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

  toggleAllBtn.addEventListener('click', () => {
    const allEnabled = OVERLAY_KEYS.every((k) => state[k]);
    const nextValue = !allEnabled;
    for (const key of OVERLAY_KEYS) {
      state[key] = nextValue;
    }
    saveSettings(state);
    applyDomAttributes();
    for (const key of OVERLAY_KEYS) {
      onSettingChange(key, nextValue, state);
    }
  });

  visitorInput.addEventListener('input', () => {
    onVisitorNameChange(visitorInput.value);
  });

  container.querySelector('#gaia-settings-center')?.addEventListener('click', onCenterCamera);
  container.querySelector('#gaia-settings-pos')?.addEventListener('click', onResetGaiaPosition);
  container.querySelector('#gaia-settings-reset')?.addEventListener('click', () => {
    state = { ...DEFAULT_SETTINGS };
    saveSettings(state);
    applyDomAttributes();
    (Object.keys(DEFAULT_SETTINGS) as OverlaySettingKey[]).forEach((key) => {
      onSettingChange(key, state[key], state);
    });
  });

  applyDomAttributes();

  return {
    getState: () => ({ ...state }),
    syncVisitorName() {
      if (document.activeElement !== visitorInput) {
        visitorInput.value = getVisitorName();
      }
    },
  };
}
