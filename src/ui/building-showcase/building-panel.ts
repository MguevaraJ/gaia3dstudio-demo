import type { SceneId } from '../../tour/manifest';
import type { createPanorama } from '../../viewer/panorama';
import { projectSphericalCorners } from '../../viewer/surface-quad';
import type { RobotDogMorphAnchor } from '../robot-dog/robot-dog-panel';
import {
  BUILDING_FOCUS_POSITION,
  BUILDING_SCENE_ID,
  BUILDING_SCREEN_CORNERS,
  BUILDING_SCREEN_HEIGHT,
  BUILDING_SCREEN_WIDTH,
  BUILDING_UNITS,
  CAMERA_PRESETS,
  COMPARISON_FINISH_CATS,
  ROOM_LABELS,
  SANTA_MONICA_POIS,
  STAGE_BUTTON_LABELS,
  STAGE_LABELS,
  UPHOLSTERY_FALLBACK_VARIANTS,
  formatBuildingUsd,
  getRoomDetail,
  getRoomName,
  type BuildingCameraPreset,
  type BuildingLightMode,
  type BuildingPanelTab,
} from './building-data';
import {
  createBuildingStage,
  type BuildingMarkerPosition,
  type BuildingStageController,
  type BuildingStageState,
} from './building-scene';
import './building-showcase.css';

export interface BuildingShowcaseOptions {
  tourRoot: HTMLElement;
  viewerContainer: HTMLElement;
  panorama: ReturnType<typeof createPanorama>;
  morphAnchor: RobotDogMorphAnchor;
  onBeforeOpen?: () => void;
  onOpenChange?: (open: boolean) => void;
}

export interface BuildingShowcaseController {
  setScene: (sceneId: SceneId) => void;
  setTransitioning: (value: boolean) => void;
  open: () => void;
  close: (immediate?: boolean) => void;
  syncOrigin: () => void;
  isOpen: () => boolean;
  dispose: () => void;
}

type DropdownId = 'camera' | 'light' | 'upholstery';

const SANTA_MONICA_MAP_SVG = `
<svg viewBox="0 0 700 425" preserveAspectRatio="none" role="img" aria-label="Plano esquemático de la costa y del centro de Santa Mónica">
  <defs>
    <pattern id="bld-sm-grid" width="68" height="43" patternUnits="userSpaceOnUse" patternTransform="rotate(-20)">
      <rect width="64" height="39" x="2" y="2" fill="#23322e" rx="3"/>
      <path d="M0 0H68V43" stroke="#15211e" stroke-width="6" fill="none"/>
    </pattern>
  </defs>
  <rect width="700" height="425" fill="url(#bld-sm-grid)"/>
  <path d="M155 0 325 425H0V0Z" fill="#3f4338"/>
  <path d="M116 0 283 425H0V0Z" fill="#1e4a52"/>
  <path d="M163 0 325 425" stroke="#476664" stroke-width="11"/>
  <path d="m159 0 62 164 20-8L178 0" fill="#2f5644"/>
  <path d="m321 230 75-22 28 59-76 31Z" fill="#2f5644"/>
  <path d="m127 275 145-53" stroke="#85745a" stroke-width="11"/>
  <text x="30" y="348" fill="#82cfd8" font-family="system-ui,sans-serif" font-size="18" font-weight="600" letter-spacing="2">PACÍFICO</text>
</svg>`;

export function createBuildingShowcaseController({
  tourRoot,
  viewerContainer,
  panorama,
  onBeforeOpen,
  onOpenChange,
}: BuildingShowcaseOptions): BuildingShowcaseController {
  let currentSceneId: SceneId | null = null;
  let transitioning = false;
  let autoFocusPending = false;
  let autoFocusRaf = 0;
  let activeTab: BuildingPanelTab = 'maqueta';
  let activePoiIndex = 0;
  let showFloorSheet = false;
  let openDropdown: DropdownId | null = null;

  let latestState: BuildingStageState = {
    loading: false,
    ready: false,
    error: null,
    interactive: false,
    units: BUILDING_UNITS,
    unitIndex: 0,
    roomIndex: -1,
    phase: 0,
    targetStage: 0,
    playingStage: false,
    spinning: false,
    solo: false,
    roofOn: true,
    cameraPreset: 'orbit',
    lightMode: 'studio',
    variants: UPHOLSTERY_FALLBACK_VARIANTS,
    variantIndex: 0,
  };

  // Floating 3D projected room marker over the table maquette
  const roomMarker = document.createElement('span');
  roomMarker.className = 'bld-room-marker';
  roomMarker.hidden = true;

  // Diegetic screen layer projected via CSS matrix3d onto the physical screen in gaia-20
  const screenLayer = document.createElement('div');
  screenLayer.className = 'bld-screen-layer';
  screenLayer.hidden = true;

  const screenEl = document.createElement('div');
  screenEl.className = 'bld-screen-surface';
  screenEl.style.width = `${BUILDING_SCREEN_WIDTH}px`;
  screenEl.style.height = `${BUILDING_SCREEN_HEIGHT}px`;
  screenEl.setAttribute('role', 'region');
  screenEl.setAttribute('aria-label', 'Pantalla interactiva Residencias Pacífico');
  screenEl.innerHTML = `
    <div class="bld-scr-glass-sheen" aria-hidden="true"></div>
    <header class="bld-scr-head">
      <div class="bld-scr-brand">
        <span class="bld-scr-live-dot" aria-hidden="true"></span>
        <div>
          <small class="bld-panel-kicker">GAIA 5D STUDIO · RESIDENCIAS PACÍFICO</small>
          <span class="bld-panel-state">Edificio ensamblado</span>
        </div>
      </div>
      <nav class="bld-tabs" aria-label="Secciones de la maqueta">
        <button type="button" class="bld-tab is-active" data-bld-tab="maqueta" aria-pressed="true">Maqueta</button>
        <button type="button" class="bld-tab" data-bld-tab="comparar" aria-pressed="false">Comparar</button>
        <button type="button" class="bld-tab" data-bld-tab="entorno" aria-pressed="false">Entorno</button>
      </nav>
    </header>
    <div class="bld-scr-body"></div>
  `;

  screenLayer.append(screenEl);
  viewerContainer.append(roomMarker, screenLayer);

  const panelStateEl = screenEl.querySelector<HTMLElement>('.bld-panel-state')!;
  const screenBody = screenEl.querySelector<HTMLElement>('.bld-scr-body')!;
  const tabButtons = Array.from(screenEl.querySelectorAll<HTMLButtonElement>('[data-bld-tab]'));

  const stage: BuildingStageController = createBuildingStage({
    viewerContainer,
    panorama,
    onActivate: () => {},
    onStateChange: handleStateChange,
    onMarkerUpdate: handleMarkerUpdate,
  });

  function handleMarkerUpdate(marker: BuildingMarkerPosition) {
    if (!marker.visible || currentSceneId !== BUILDING_SCENE_ID || activeTab !== 'maqueta') {
      roomMarker.hidden = true;
      return;
    }
    roomMarker.hidden = false;
    roomMarker.textContent = marker.label;
    roomMarker.style.left = `${marker.xPct}%`;
    roomMarker.style.top = `${marker.yPct}%`;
  }

  function renderDropdownHtml(
    id: DropdownId,
    label: string,
    options: ReadonlyArray<{ value: string; label: string; selected: boolean }>,
    disabled = false,
  ): string {
    const isOpen = openDropdown === id && !disabled;
    const listHtml = isOpen
      ? `<div class="bld-dd-menu" role="listbox">${options
          .map(
            (opt) => `
          <button type="button" class="bld-dd-option${opt.selected ? ' is-selected' : ''}" role="option" aria-selected="${opt.selected}" data-bld-dd-pick="${id}" data-bld-dd-value="${opt.value}">
            ${opt.label}
          </button>`,
          )
          .join('')}</div>`
      : '';

    return `
      <div class="bld-dd${isOpen ? ' is-open' : ''}">
        <button type="button" class="bld-select-special" data-bld-dd-toggle="${id}" aria-expanded="${isOpen}"${disabled ? ' disabled' : ''}>
          <span class="bld-dd-text">${label}</span>
          <span class="bld-dd-chevron" aria-hidden="true"></span>
        </button>
        ${listHtml}
      </div>
    `;
  }

  function renderMaquetaView() {
    const u = latestState.units[latestState.unitIndex] ?? BUILDING_UNITS[0];
    const roomIdx = latestState.roomIndex;
    const actualStage = latestState.playingStage
      ? latestState.targetStage
      : Math.round(latestState.phase);

    const unitButtonsHtml = latestState.units
      .map(
        (item, idx) => `
        <button type="button" class="bld-pill${idx === latestState.unitIndex ? ' is-on' : ''}" data-bld-unit="${idx}" aria-pressed="${idx === latestState.unitIndex}">
          0${idx + 1} · ${item.name}
        </button>`,
      )
      .join('');

    let leftDetailHtml = '';
    if (showFloorSheet) {
      const facts: ReadonlyArray<readonly [string, string]> = [
        ['Total', `${u.inside + u.out} m² (${u.inside} int. + ${u.out} ext.)`],
        ['Cocina', `${u.kitchen} · ${u.areas[1]} m²`],
        ['Mesón', u.details[0][0]],
        ['Sala / Comedor', `${u.areas[0]} m² / ${u.areas[2]} m²`],
        ['Baño principal', `${u.areas[3]} m² · ${u.details[1][0]}`],
        ['Acabados', u.details[2][0]],
      ];
      leftDetailHtml = `
        <div class="bld-floor-sheet">
          <div class="bld-sheet-head">
            <small class="bld-eyebrow">Ficha del piso ${u.level}</small>
            <button type="button" class="bld-inline-toggle" data-bld-action="toggle-sheet">Espacios ✕</button>
          </div>
          <dl class="bld-floor-dl">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
        </div>
      `;
    } else {
      const roomButtonsHtml = ROOM_LABELS.map(
        (_, j) => `
        <button type="button" class="bld-pill${roomIdx === j ? ' is-on' : ''}" data-bld-room="${j}" aria-pressed="${roomIdx === j}">
          ${getRoomName(u, j)}
        </button>`,
      ).join('');

      let roomCardHtml = `<p class="bld-floor-intro bld-compact-desc">${u.desc}</p>`;
      if (roomIdx >= 0) {
        const [detailTitle, detailDesc] = getRoomDetail(u, roomIdx);
        const area = u.areas[roomIdx] ?? 0;
        roomCardHtml = `
          <div class="bld-room-info" aria-live="polite">
            <div class="bld-room-info-head">
              <small class="bld-eyebrow">Apto. ${latestState.unitIndex + 1} · ${getRoomName(u, roomIdx)}</small>
              <strong class="bld-room-area">${area} m²</strong>
            </div>
            <p class="bld-room-sub"><b>${detailTitle}</b> — ${detailDesc}</p>
            <button type="button" class="bld-btn bld-focus-btn" data-bld-action="focus-room">Acercar al espacio ↗</button>
          </div>
        `;
      }

      leftDetailHtml = `
        <div class="bld-section">
          <div class="bld-sheet-head">
            <small class="bld-eyebrow">Espacios del apartamento</small>
            <button type="button" class="bld-inline-toggle" data-bld-action="toggle-sheet">Ficha piso ${u.level} ▸</button>
          </div>
          <div class="bld-pill-grid">${roomButtonsHtml}</div>
          ${roomCardHtml}
        </div>
      `;
    }

    const cameraDd = renderDropdownHtml(
      'camera',
      `Cámara: ${CAMERA_PRESETS[latestState.cameraPreset].label}`,
      (Object.keys(CAMERA_PRESETS) as BuildingCameraPreset[]).map((key) => ({
        value: key,
        label: CAMERA_PRESETS[key].label,
        selected: key === latestState.cameraPreset,
      })),
    );

    const lightDd = renderDropdownHtml(
      'light',
      `Luz: ${latestState.lightMode === 'dusk' ? 'Atardecer' : 'Estudio'}`,
      [
        { value: 'studio', label: 'Estudio', selected: latestState.lightMode === 'studio' },
        { value: 'dusk', label: 'Atardecer', selected: latestState.lightMode === 'dusk' },
      ],
    );

    const activeVariantName =
      latestState.variants[latestState.variantIndex] ?? UPHOLSTERY_FALLBACK_VARIANTS[0];
    const upholsteryDd = renderDropdownHtml(
      'upholstery',
      `Tapizado: ${activeVariantName}`,
      latestState.variants.map((name, idx) => ({
        value: String(idx),
        label: name,
        selected: idx === latestState.variantIndex,
      })),
      !latestState.ready,
    );

    const stagesHtml = STAGE_BUTTON_LABELS.map(
      (label, idx) => `
      <button type="button" class="bld-step-btn${actualStage === idx && !latestState.solo ? ' is-on' : ''}" data-bld-stage="${idx}" aria-pressed="${actualStage === idx && !latestState.solo}">
        ${label}
      </button>`,
    ).join('');

    screenBody.innerHTML = `
      <div class="bld-scr-grid">
        <div class="bld-scr-col">
          <div class="bld-section">
            <div class="bld-pill-group">${unitButtonsHtml}</div>
            <div class="bld-unit-header">
              <div>
                <h3>Apto. ${latestState.unitIndex + 1} · ${u.name}</h3>
                <p class="bld-unit-meta">${u.beds} dorm. · ${u.baths} baños · ${u.inside} m² int. + ${u.out} m² ext.</p>
              </div>
              <strong class="bld-price">${formatBuildingUsd(u.price)}</strong>
            </div>
          </div>
          ${leftDetailHtml}
        </div>

        <div class="bld-scr-col bld-scr-col-right">
          <div class="bld-section">
            <small class="bld-eyebrow">Vista y acabados</small>
            <div class="bld-select-row">
              ${cameraDd}
              ${lightDd}
            </div>
            ${upholsteryDd}
          </div>

          <div class="bld-controls-card">
            <small class="bld-eyebrow">Despiece vertical</small>
            <div class="bld-stage-row" role="group" aria-label="Despiece vertical">${stagesHtml}</div>
            <button type="button" class="bld-btn bld-btn-primary" data-bld-action="play">
              ${latestState.playingStage ? 'Pausar despiece' : 'Reproducir despiece'}
            </button>
            <div class="bld-tools-row">
              <button type="button" class="bld-btn bld-tool-btn" data-bld-action="spin" aria-pressed="${latestState.spinning}">
                ${latestState.spinning ? 'Detener giro' : 'Girar vista'}
              </button>
              <button type="button" class="bld-btn bld-tool-btn" data-bld-action="solo" aria-pressed="${latestState.solo}">
                ${latestState.solo ? 'Reunir niveles' : 'Aislar piso'}
              </button>
              <button type="button" class="bld-btn bld-tool-btn" data-bld-action="roof" aria-pressed="${!latestState.roofOn}"${latestState.solo ? ' disabled' : ''}>
                ${latestState.roofOn ? 'Quitar cubierta' : 'Poner cubierta'}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderCompararView() {
    const units = latestState.units;
    const rows: ReadonlyArray<readonly [string, (u: (typeof units)[number]) => string]> = [
      ['Cocina', (u) => u.kitchen],
      ['Área cocina / sala', (u) => `${u.areas[1]} m² / ${u.areas[0]} m²`],
      ['Interior / Exterior', (u) => `${u.inside} m² / ${u.out} m² (${u.inside + u.out} m² total)`],
      ['Dormitorios / baños', (u) => `${u.beds} dorm. · ${u.baths} baños`],
      ['Precio ilustrativo', (u) => formatBuildingUsd(u.price)],
      ...COMPARISON_FINISH_CATS.map(
        (cat, idx): readonly [string, (u: (typeof units)[number]) => string] => [
          cat,
          (u) => u.details[idx][0],
        ],
      ),
    ];

    const headCols = units
      .map((u, idx) => `<th>Apto. ${idx + 1} · ${u.name}</th>`)
      .join('');

    const bodyRows = rows
      .map(
        ([label, fn]) =>
          `<tr><th scope="row">${label}</th>${units.map((u) => `<td>${fn(u)}</td>`).join('')}</tr>`,
      )
      .join('');

    const actionCols = units
      .map(
        (_, idx) =>
          `<td><button type="button" class="bld-pill bld-table-btn" data-bld-jump-unit="${idx}">Ver apto. ${idx + 1}</button></td>`,
      )
      .join('');

    screenBody.innerHTML = `
      <div class="bld-table-wrap">
        <table class="bld-table">
          <thead><tr><th>Característica</th>${headCols}</tr></thead>
          <tbody>
            ${bodyRows}
            <tr><th scope="row">Explorar</th>${actionCols}</tr>
          </tbody>
        </table>
      </div>
    `;
  }

  function renderEntornoView() {
    const activePoi = SANTA_MONICA_POIS[activePoiIndex] ?? SANTA_MONICA_POIS[0];
    const pinsHtml = SANTA_MONICA_POIS.map(
      (poi, idx) => `
      <button type="button" class="bld-map-pin${idx === activePoiIndex ? ' is-on' : ''}" style="left:${poi.x}%;top:${poi.y}%" data-bld-poi="${idx}" aria-label="${poi.name}" aria-pressed="${idx === activePoiIndex}">
        ${idx === 0 ? '⌂' : String(idx)}
      </button>`,
    ).join('');

    const listHtml = SANTA_MONICA_POIS.map(
      (poi, idx) => `
      <button type="button" class="bld-poi-btn${idx === activePoiIndex ? ' is-on' : ''}" data-bld-poi="${idx}" aria-pressed="${idx === activePoiIndex}">
        ${idx === 0 ? '⌂ · ' : `${idx} · `}${poi.name}
      </button>`,
    ).join('');

    const mapLinkHtml =
      activePoiIndex > 0
        ? `<a class="bld-poi-link" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${activePoi.name} Santa Monica CA`)}" target="_blank" rel="noopener">Abrir en mapa ↗</a>`
        : '';

    screenBody.innerHTML = `
      <div class="bld-entorno-grid">
        <div class="bld-map-box">
          ${SANTA_MONICA_MAP_SVG}
          ${pinsHtml}
        </div>
        <div class="bld-entorno-side">
          <div class="bld-poi-card">
            <div class="bld-poi-head">
              <h4>${activePoi.name}</h4>
              ${mapLinkHtml}
            </div>
            <p>${activePoi.description}</p>
          </div>
          <div class="bld-poi-list">${listHtml}</div>
          <p class="bld-footnote">Santa Mónica · Plano esquemático sin escala.</p>
        </div>
      </div>
    `;
  }

  function renderScreen() {
    const actualStage = latestState.playingStage
      ? latestState.targetStage
      : Math.round(latestState.phase);

    screenEl.dataset.exploded = String(latestState.phase > 0.1 || latestState.solo);

    if (latestState.solo) {
      const u = latestState.units[latestState.unitIndex];
      panelStateEl.textContent = `Piso ${latestState.unitIndex + 1} aislado · ${u?.name ?? ''}`;
    } else {
      panelStateEl.textContent = STAGE_LABELS[actualStage] ?? STAGE_LABELS[0];
    }

    if (activeTab === 'maqueta') renderMaquetaView();
    else if (activeTab === 'comparar') renderCompararView();
    else renderEntornoView();
  }

  function handleStateChange(state: BuildingStageState) {
    latestState = state;
    if (currentSceneId === BUILDING_SCENE_ID) {
      renderScreen();
    }
  }

  function setActiveTab(tab: BuildingPanelTab) {
    activeTab = tab;
    openDropdown = null;
    for (const btn of tabButtons) {
      const on = btn.dataset.bldTab === tab;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
    if (tab !== 'maqueta') roomMarker.hidden = true;
    renderScreen();
  }

  function syncScreenProjection() {
    if (currentSceneId !== BUILDING_SCENE_ID) {
      screenLayer.hidden = true;
      return;
    }
    const cam = panorama.getCameraState();
    const proj = projectSphericalCorners(
      BUILDING_SCREEN_CORNERS,
      BUILDING_SCREEN_WIDTH,
      BUILDING_SCREEN_HEIGHT,
      cam,
    );
    if (!proj.visible) {
      screenLayer.hidden = true;
      return;
    }
    screenLayer.hidden = false;
    screenEl.style.transform = proj.matrix3d;

    const walk = panorama.getWalkState?.();
    if (walk?.active && walk.progress > 0.0001) {
      screenLayer.style.opacity = String(Math.max(0, 1 - walk.progress * 1.4));
    } else {
      screenLayer.style.opacity = '';
    }
  }

  function open() {
    if (currentSceneId !== BUILDING_SCENE_ID) return;
    onBeforeOpen?.();
    void panorama.focusAt(BUILDING_FOCUS_POSITION, 62);
    onOpenChange?.(true);
  }

  function close(_immediate = false) {
    openDropdown = null;
    if (currentSceneId === BUILDING_SCENE_ID) renderScreen();
  }

  // Prevent 360 panorama drag when clicking interactive controls on the physical screen
  screenEl.addEventListener('pointerdown', (event) => {
    const target = event.target as Element;
    if (target.closest('button, a')) {
      event.stopPropagation();
    }
  });

  screenEl.addEventListener('click', (event) => {
    const target = event.target as Element;

    const ddToggle = target.closest<HTMLButtonElement>('[data-bld-dd-toggle]');
    if (ddToggle?.dataset.bldDdToggle) {
      event.stopPropagation();
      const id = ddToggle.dataset.bldDdToggle as DropdownId;
      openDropdown = openDropdown === id ? null : id;
      renderScreen();
      return;
    }

    const ddPick = target.closest<HTMLButtonElement>('[data-bld-dd-pick]');
    if (ddPick?.dataset.bldDdPick && ddPick.dataset.bldDdValue !== undefined) {
      event.stopPropagation();
      const id = ddPick.dataset.bldDdPick as DropdownId;
      const val = ddPick.dataset.bldDdValue;
      openDropdown = null;
      if (id === 'camera') stage.setCameraPreset(val as BuildingCameraPreset);
      else if (id === 'light') stage.setLightMode(val as BuildingLightMode);
      else if (id === 'upholstery') stage.setUpholsteryVariant(Number(val));
      renderScreen();
      return;
    }

    if (openDropdown) {
      openDropdown = null;
      renderScreen();
    }

    const tabBtn = target.closest<HTMLButtonElement>('[data-bld-tab]');
    if (tabBtn?.dataset.bldTab) {
      event.stopPropagation();
      setActiveTab(tabBtn.dataset.bldTab as BuildingPanelTab);
      return;
    }

    const unitBtn = target.closest<HTMLButtonElement>('[data-bld-unit]');
    if (unitBtn?.dataset.bldUnit !== undefined) {
      event.stopPropagation();
      stage.selectUnit(Number(unitBtn.dataset.bldUnit));
      return;
    }

    const jumpBtn = target.closest<HTMLButtonElement>('[data-bld-jump-unit]');
    if (jumpBtn?.dataset.bldJumpUnit !== undefined) {
      event.stopPropagation();
      stage.selectUnit(Number(jumpBtn.dataset.bldJumpUnit));
      setActiveTab('maqueta');
      return;
    }

    const roomBtn = target.closest<HTMLButtonElement>('[data-bld-room]');
    if (roomBtn?.dataset.bldRoom !== undefined) {
      event.stopPropagation();
      showFloorSheet = false;
      stage.pickRoom(latestState.unitIndex, Number(roomBtn.dataset.bldRoom));
      return;
    }

    const stageBtn = target.closest<HTMLButtonElement>('[data-bld-stage]');
    if (stageBtn?.dataset.bldStage !== undefined) {
      event.stopPropagation();
      stage.moveStage(Number(stageBtn.dataset.bldStage), false);
      return;
    }

    const poiBtn = target.closest<HTMLButtonElement>('[data-bld-poi]');
    if (poiBtn?.dataset.bldPoi !== undefined) {
      event.stopPropagation();
      activePoiIndex = Number(poiBtn.dataset.bldPoi);
      renderScreen();
      return;
    }

    const actionBtn = target.closest<HTMLButtonElement>('[data-bld-action]');
    if (!actionBtn) return;
    event.stopPropagation();

    switch (actionBtn.dataset.bldAction) {
      case 'play':
        stage.togglePlayStage();
        break;
      case 'spin':
        stage.toggleSpin();
        break;
      case 'solo':
        stage.toggleSolo();
        break;
      case 'roof':
        stage.toggleRoof();
        break;
      case 'focus-room':
        stage.focusSelectedRoom();
        break;
      case 'toggle-sheet':
        showFloorSheet = !showFloorSheet;
        renderScreen();
        break;
    }
  });

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !openDropdown) return;
    openDropdown = null;
    renderScreen();
  };
  window.addEventListener('keydown', onKeyDown, true);

  const unsubscribeRender = panorama.onRender(() => {
    syncScreenProjection();
  });

  function scheduleAutoFocus() {
    if (!autoFocusPending || transitioning || currentSceneId !== BUILDING_SCENE_ID) return;
    autoFocusPending = false;
    cancelAnimationFrame(autoFocusRaf);
    autoFocusRaf = requestAnimationFrame(() => {
      autoFocusRaf = 0;
      if (!transitioning && currentSceneId === BUILDING_SCENE_ID) {
        void panorama.focusAt(BUILDING_FOCUS_POSITION, 62);
      }
    });
  }

  return {
    setScene(sceneId) {
      const prevSceneId = currentSceneId;
      currentSceneId = sceneId;
      const isTarget = sceneId === BUILDING_SCENE_ID;
      stage.setActiveScene(isTarget);
      if (!isTarget) {
        autoFocusPending = false;
        cancelAnimationFrame(autoFocusRaf);
        autoFocusRaf = 0;
        openDropdown = null;
        screenLayer.hidden = true;
        roomMarker.hidden = true;
      } else {
        renderScreen();
        syncScreenProjection();
        if (prevSceneId !== BUILDING_SCENE_ID) {
          autoFocusPending = true;
          scheduleAutoFocus();
        }
      }
    },

    setTransitioning(value) {
      transitioning = value;
      stage.setTransitioning(value);
      if (!value) scheduleAutoFocus();
    },

    open,
    close,

    syncOrigin() {
      syncScreenProjection();
    },

    isOpen() {
      return false;
    },

    dispose() {
      autoFocusPending = false;
      cancelAnimationFrame(autoFocusRaf);
      unsubscribeRender();
      window.removeEventListener('keydown', onKeyDown, true);
      stage.dispose();
      roomMarker.remove();
      screenLayer.remove();
    },
  };
}
