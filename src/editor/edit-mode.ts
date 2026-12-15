import './edit-mode.css';
import type { ExperienceConfig, Scene, SceneId, ScenePoint } from '../tour/manifest';
import type { PointHotspotEditCallbacks } from '../viewer/point-hotspots';
import type { TourHotspotEditCallbacks } from '../viewer/tour-hotspots';
import { createPointInspector, populatePointKindSelect } from './point-inspector';
import { createScenePointFromKind, getPointKindMeta, type EditablePointKind } from './point-presets';
import {
  clampPitchDeg,
  normalizeYawDeg,
  scenePointToStored,
  storedToScenePoint,
  type PointsDatabase,
  type StoredLinkPoint,
  type StoredScenePoint,
} from './points-db';

export interface EditModePanoramaBridge {
  refreshHotspots: (sceneId?: SceneId) => void;
  refreshPointHotspots: (sceneId?: SceneId) => void;
  setHotspotEditMode: (enabled: boolean, callbacks?: TourHotspotEditCallbacks) => void;
  setPointHotspotEditMode: (enabled: boolean, callbacks?: PointHotspotEditCallbacks) => void;
  setSelectedEditHotspot: (linkIndex: number | null) => void;
  setSelectedEditPoint: (pointIndex: number | null) => void;
  unprojectClientPoint: (clientX: number, clientY: number) => { yawDeg: number; pitchDeg: number };
  getCameraState: () => { yaw: number; pitch: number };
}

export interface EditModeControllerOptions {
  tourRoot: HTMLElement;
  viewerContainer: HTMLElement;
  pointsDb: PointsDatabase;
  getExperience: () => ExperienceConfig;
  getCurrentScene: () => Scene;
  getPanorama: () => EditModePanoramaBridge | undefined;
  onNavigateScene: (sceneId: SceneId) => void;
  onLinksChanged: (sceneId: SceneId) => void;
  onPointsChanged: (sceneId: SceneId) => void;
  onPreviewPoint?: (point: ScenePoint) => void;
  onActiveChange?: (active: boolean) => void;
}

type Selection =
  | { kind: 'link'; index: number }
  | { kind: 'point'; index: number }
  | null;

type PlacingMode = null | 'link' | 'point';

export function createEditModeController(options: EditModeControllerOptions) {
  const {
    tourRoot,
    viewerContainer,
    pointsDb,
    getExperience,
    getCurrentScene,
    getPanorama,
    onNavigateScene,
    onLinksChanged,
    onPointsChanged,
    onPreviewPoint,
    onActiveChange,
  } = options;

  let active = false;
  let placingMode: PlacingMode = null;
  let selectedKindToPlace: EditablePointKind = 'interest';
  let selection: Selection = null;
  let saveTimer: number | undefined;
  let downPos: { x: number; y: number } | null = null;

  const hud = document.createElement('div');
  hud.id = 'editor-hud';
  hud.className = 'editor-hud';
  hud.hidden = true;
  hud.innerHTML = `
    <div class="editor-bar" role="toolbar" aria-label="Herramientas de modo edición">
      <div class="editor-bar-status">
        <span class="editor-live-dot" aria-hidden="true"></span>
        <div class="editor-bar-meta">
          <strong class="editor-bar-title">Modo edición</strong>
          <span id="editor-scene-label" class="editor-bar-sub"></span>
        </div>
        <span id="editor-save-badge" class="editor-save-badge">JSON listo</span>
      </div>
      <div class="editor-bar-actions">
        <button type="button" id="editor-add-link-btn" class="editor-btn editor-btn-primary">+ Enlace</button>
        <button type="button" id="editor-add-point-btn" class="editor-btn editor-btn-primary">+ Punto</button>
        <button type="button" id="editor-export-btn" class="editor-btn">Exportar JSON</button>
        <button type="button" id="editor-reset-btn" class="editor-btn">Restablecer</button>
        <button type="button" id="editor-exit-btn" class="editor-btn editor-btn-danger">Salir</button>
      </div>
    </div>
    <div id="editor-place-banner" class="editor-place-banner" hidden>
      <span id="editor-place-text">Haz clic en el panorama para colocar el elemento</span>
      <select id="editor-place-kind" class="editor-select editor-place-select" aria-label="Tipo de punto a crear" hidden></select>
      <button type="button" id="editor-place-center" class="editor-btn editor-btn-primary">Colocar al centro</button>
      <button type="button" id="editor-place-cancel" class="editor-btn">Cancelar</button>
    </div>
    <aside id="editor-inspector" class="editor-inspector" hidden aria-label="Propiedades del enlace">
      <div class="editor-inspector-head">
        <div>
          <p class="editor-overline">Punto de navegación</p>
          <h3 id="editor-inspector-title">Editar enlace</h3>
        </div>
        <button type="button" id="editor-inspector-close" class="editor-icon-btn" aria-label="Cerrar inspector">✕</button>
      </div>
      <div class="editor-field" id="editor-filter-wrap" hidden>
        <label for="editor-scene-filter">Filtrar escena destino</label>
        <input id="editor-scene-filter" type="search" class="editor-input" placeholder="Buscar escena…">
      </div>
      <div class="editor-field">
        <label for="editor-target-select">Escena vinculada</label>
        <select id="editor-target-select" class="editor-select"></select>
      </div>
      <div class="editor-field">
        <label for="editor-label-input">Etiqueta de zona (opcional)</label>
        <input id="editor-label-input" type="text" maxlength="40" class="editor-input" placeholder="Ej. Recepción, Francia…">
      </div>
      <div class="editor-coords-grid">
        <label class="editor-field">
          <span>Yaw (°)</span>
          <input id="editor-yaw-input" type="number" step="0.5" min="-180" max="180" class="editor-input">
        </label>
        <label class="editor-field">
          <span>Pitch (°)</span>
          <input id="editor-pitch-input" type="number" step="0.5" min="-85" max="85" class="editor-input">
        </label>
        <label class="editor-field">
          <span>Llegada (°)</span>
          <input id="editor-arrival-input" type="number" step="1" min="-180" max="180" class="editor-input">
        </label>
      </div>
      <p class="editor-tip">Arrastra cualquier flecha en el visor 360° para reposicionarla y guardarla automáticamente.</p>
      <div class="editor-inspector-actions">
        <button type="button" id="editor-goto-btn" class="editor-btn">Ir a escena</button>
        <button type="button" id="editor-delete-btn" class="editor-btn editor-btn-danger">Eliminar</button>
      </div>
    </aside>
  `;
  tourRoot.append(hud);

  const sceneLabelEl = hud.querySelector<HTMLElement>('#editor-scene-label')!;
  const saveBadgeEl = hud.querySelector<HTMLElement>('#editor-save-badge')!;
  const addLinkBtn = hud.querySelector<HTMLButtonElement>('#editor-add-link-btn')!;
  const addPointBtn = hud.querySelector<HTMLButtonElement>('#editor-add-point-btn')!;
  const exportBtn = hud.querySelector<HTMLButtonElement>('#editor-export-btn')!;
  const resetBtn = hud.querySelector<HTMLButtonElement>('#editor-reset-btn')!;
  const exitBtn = hud.querySelector<HTMLButtonElement>('#editor-exit-btn')!;
  const placeBanner = hud.querySelector<HTMLElement>('#editor-place-banner')!;
  const placeTextEl = hud.querySelector<HTMLElement>('#editor-place-text')!;
  const placeKindSelect = hud.querySelector<HTMLSelectElement>('#editor-place-kind')!;
  const placeCenterBtn = hud.querySelector<HTMLButtonElement>('#editor-place-center')!;
  const placeCancelBtn = hud.querySelector<HTMLButtonElement>('#editor-place-cancel')!;
  const linkInspector = hud.querySelector<HTMLElement>('#editor-inspector')!;
  const inspectorTitle = hud.querySelector<HTMLElement>('#editor-inspector-title')!;
  const inspectorCloseBtn = hud.querySelector<HTMLButtonElement>('#editor-inspector-close')!;
  const filterWrap = hud.querySelector<HTMLElement>('#editor-filter-wrap')!;
  const filterInput = hud.querySelector<HTMLInputElement>('#editor-scene-filter')!;
  const targetSelect = hud.querySelector<HTMLSelectElement>('#editor-target-select')!;
  const labelInput = hud.querySelector<HTMLInputElement>('#editor-label-input')!;
  const yawInput = hud.querySelector<HTMLInputElement>('#editor-yaw-input')!;
  const pitchInput = hud.querySelector<HTMLInputElement>('#editor-pitch-input')!;
  const arrivalInput = hud.querySelector<HTMLInputElement>('#editor-arrival-input')!;
  const gotoBtn = hud.querySelector<HTMLButtonElement>('#editor-goto-btn')!;
  const deleteBtn = hud.querySelector<HTMLButtonElement>('#editor-delete-btn')!;

  populatePointKindSelect(placeKindSelect, selectedKindToPlace);

  const pointInspector = createPointInspector({
    host: hud,
    onChange(updated) {
      if (selection?.kind !== 'point') return;
      const markers = currentMarkers();
      if (!markers[selection.index]) return;
      markers[selection.index] = updated;
      void commitMarkers(markers, selection.index);
    },
    onDelete() {
      if (selection?.kind !== 'point') return;
      const markers = currentMarkers();
      markers.splice(selection.index, 1);
      void commitMarkers(markers, null);
    },
    onPreview(stored) {
      onPreviewPoint?.(storedToScenePoint(stored));
    },
    onClose() {
      selection = null;
      syncInspectors();
    },
  });

  function setSaveStatus(text: string, state: 'idle' | 'saving' | 'saved' = 'idle') {
    saveBadgeEl.textContent = text;
    saveBadgeEl.dataset.state = state;
  }

  function showSavedResult(persistedToDisk: boolean) {
    window.clearTimeout(saveTimer);
    setSaveStatus(persistedToDisk ? 'Guardado en JSON' : 'Guardado local', 'saved');
    saveTimer = window.setTimeout(() => {
      setSaveStatus(persistedToDisk ? 'JSON sincronizado' : 'Almacenamiento local', 'idle');
    }, 2200);
  }

  function currentLinks(): StoredLinkPoint[] {
    return pointsDb.getScenePoints(getExperience(), getCurrentScene().id);
  }

  function currentMarkers(): StoredScenePoint[] {
    return pointsDb.getSceneMarkers(getExperience(), getCurrentScene().id);
  }

  function populateTargetSelect(selectedNodeId: SceneId, query = '') {
    const exp = getExperience();
    const currentId = getCurrentScene().id;
    const normQuery = query.trim().toLowerCase();
    targetSelect.replaceChildren();
    filterWrap.hidden = exp.scenes.length <= 8;

    const scenesById = new Map(exp.scenes.map((s) => [s.id, s]));
    const matches = (scene: Scene) =>
      scene.id !== currentId &&
      (!normQuery ||
        scene.name.toLowerCase().includes(normQuery) ||
        scene.id.toLowerCase().includes(normQuery));

    if (exp.categories?.length) {
      for (const cat of exp.categories) {
        const groupScenes = cat.sceneIds
          .map((id) => scenesById.get(id))
          .filter((s): s is Scene => Boolean(s && matches(s)));
        if (!groupScenes.length) continue;
        const optgroup = document.createElement('optgroup');
        optgroup.label = cat.name;
        for (const scene of groupScenes) {
          const opt = new Option(`${scene.name} (${scene.id})`, scene.id);
          opt.selected = scene.id === selectedNodeId;
          optgroup.append(opt);
        }
        targetSelect.append(optgroup);
      }
    } else {
      for (const scene of exp.scenes) {
        if (!matches(scene)) continue;
        const opt = new Option(`${scene.name} (${scene.id})`, scene.id);
        opt.selected = scene.id === selectedNodeId;
        targetSelect.append(opt);
      }
    }

    if (selectedNodeId && !Array.from(targetSelect.options).some((o) => o.value === selectedNodeId)) {
      const fallback = scenesById.get(selectedNodeId);
      if (fallback) {
        targetSelect.prepend(new Option(`${fallback.name} (${fallback.id})`, fallback.id, true, true));
      }
    }
  }

  function syncInspectors() {
    const pano = getPanorama();
    if (!active || !selection) {
      linkInspector.hidden = true;
      pointInspector.hide();
      pano?.setSelectedEditHotspot(null);
      pano?.setSelectedEditPoint(null);
      return;
    }

    if (selection.kind === 'link') {
      pointInspector.hide();
      pano?.setSelectedEditPoint(null);
      const links = currentLinks();
      const point = links[selection.index];
      if (!point) {
        selection = null;
        linkInspector.hidden = true;
        pano?.setSelectedEditHotspot(null);
        return;
      }
      const exp = getExperience();
      const targetName = exp.scenes.find((s) => s.id === point.nodeId)?.name ?? point.nodeId;
      inspectorTitle.textContent = `Enlace #${selection.index + 1} → ${targetName}`;
      populateTargetSelect(point.nodeId, filterInput.value);
      labelInput.value = point.categoryLabel ?? '';
      yawInput.value = String(point.yaw);
      pitchInput.value = String(point.pitch);
      arrivalInput.value = String(point.arrivalYaw);
      linkInspector.hidden = false;
      pano?.setSelectedEditHotspot(selection.index);
      return;
    }

    linkInspector.hidden = true;
    pano?.setSelectedEditHotspot(null);
    const markers = currentMarkers();
    const marker = markers[selection.index];
    if (!marker) {
      selection = null;
      pointInspector.hide();
      pano?.setSelectedEditPoint(null);
      return;
    }
    pointInspector.show(marker, selection.index);
    pano?.setSelectedEditPoint(selection.index);
  }

  function syncHeader() {
    const scene = getCurrentScene();
    sceneLabelEl.textContent = `${scene.name} · ${scene.links.length} enlaces · ${scene.points.length} puntos`;
  }

  async function commitLinks(links: StoredLinkPoint[], keepIndex: number | null) {
    const exp = getExperience();
    const sceneId = getCurrentScene().id;
    setSaveStatus('Guardando…', 'saving');
    const result = await pointsDb.saveScenePoints(exp, sceneId, links);
    selection = keepIndex !== null && keepIndex < links.length ? { kind: 'link', index: keepIndex } : null;
    getPanorama()?.refreshHotspots(sceneId);
    onLinksChanged(sceneId);
    syncHeader();
    syncInspectors();
    showSavedResult(result.persistedToDisk);
  }

  async function commitMarkers(markers: StoredScenePoint[], keepIndex: number | null) {
    const exp = getExperience();
    const sceneId = getCurrentScene().id;
    setSaveStatus('Guardando…', 'saving');
    const result = await pointsDb.saveSceneMarkers(exp, sceneId, markers);
    selection = keepIndex !== null && keepIndex < markers.length ? { kind: 'point', index: keepIndex } : null;
    getPanorama()?.refreshPointHotspots(sceneId);
    onPointsChanged(sceneId);
    syncHeader();
    syncInspectors();
    showSavedResult(result.persistedToDisk);
  }

  function setPlacing(mode: PlacingMode) {
    placingMode = mode;
    placeBanner.hidden = !mode;
    addLinkBtn.setAttribute('aria-pressed', String(mode === 'link'));
    addPointBtn.setAttribute('aria-pressed', String(mode === 'point'));
    placeKindSelect.hidden = mode !== 'point';
    if (mode === 'link') {
      placeTextEl.textContent = 'Haz clic en el panorama para colocar el nuevo enlace';
    } else if (mode === 'point') {
      const meta = getPointKindMeta(selectedKindToPlace);
      placeTextEl.textContent = `Coloca un punto (${meta.shortLabel}) en el panorama:`;
    }
    if (mode) tourRoot.dataset.editorPlacing = 'true';
    else delete tourRoot.dataset.editorPlacing;
  }

  function pickDefaultTargetScene(): SceneId {
    const exp = getExperience();
    const currentId = getCurrentScene().id;
    const existingTargets = new Set(currentLinks().map((p) => p.nodeId));
    const unlinked = exp.scenes.find((s) => s.id !== currentId && !existingTargets.has(s.id));
    return unlinked?.id ?? exp.scenes.find((s) => s.id !== currentId)?.id ?? currentId;
  }

  function createLinkAt(yawDeg: number, pitchDeg: number) {
    const links = currentLinks();
    const nextLink: StoredLinkPoint = {
      id: `pt-${Date.now().toString(36)}`,
      nodeId: pickDefaultTargetScene(),
      yaw: normalizeYawDeg(yawDeg),
      pitch: clampPitchDeg(pitchDeg),
      arrivalYaw: 0,
    };
    setPlacing(null);
    filterInput.value = '';
    void commitLinks([...links, nextLink], links.length);
  }

  function createMarkerAt(yawDeg: number, pitchDeg: number) {
    const markers = currentMarkers();
    const rawPoint = createScenePointFromKind(
      selectedKindToPlace,
      normalizeYawDeg(yawDeg),
      clampPitchDeg(pitchDeg),
      markers.length + 1,
    );
    const stored = scenePointToStored(rawPoint, markers.length);
    stored.id = `sp-${Date.now().toString(36)}`;
    setPlacing(null);
    void commitMarkers([...markers, stored], markers.length);
  }

  const linkCallbacks: TourHotspotEditCallbacks = {
    onSelect(_sceneId, linkIndex) {
      setPlacing(null);
      selection = { kind: 'link', index: linkIndex };
      filterInput.value = '';
      syncInspectors();
    },
    onMove(_sceneId, linkIndex, yawDeg, pitchDeg) {
      const links = currentLinks();
      const target = links[linkIndex];
      if (!target) return;
      target.yaw = normalizeYawDeg(yawDeg);
      target.pitch = clampPitchDeg(pitchDeg);
      void commitLinks(links, linkIndex);
    },
  };

  const pointCallbacks: PointHotspotEditCallbacks = {
    onSelect(_sceneId, pointIndex) {
      setPlacing(null);
      selection = { kind: 'point', index: pointIndex };
      syncInspectors();
    },
    onMove(_sceneId, pointIndex, yawDeg, pitchDeg) {
      const markers = currentMarkers();
      const target = markers[pointIndex];
      if (!target) return;
      target.yaw = normalizeYawDeg(yawDeg);
      target.pitch = clampPitchDeg(pitchDeg);
      delete target.screenId;
      void commitMarkers(markers, pointIndex);
    },
  };

  function handleLinkInspectorChange() {
    if (selection?.kind !== 'link') return;
    const links = currentLinks();
    const link = links[selection.index];
    if (!link) return;
    if (targetSelect.value) link.nodeId = targetSelect.value;
    link.categoryLabel = labelInput.value.trim() || undefined;
    const yawVal = Number(yawInput.value);
    const pitchVal = Number(pitchInput.value);
    const arrivalVal = Number(arrivalInput.value);
    if (Number.isFinite(yawVal)) link.yaw = normalizeYawDeg(yawVal);
    if (Number.isFinite(pitchVal)) link.pitch = clampPitchDeg(pitchVal);
    if (Number.isFinite(arrivalVal)) link.arrivalYaw = normalizeYawDeg(arrivalVal);
    void commitLinks(links, selection.index);
  }

  viewerContainer.addEventListener('pointerdown', (event) => {
    if (!active || !placingMode) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    downPos = { x: event.clientX, y: event.clientY };
  });

  viewerContainer.addEventListener('pointerup', (event) => {
    if (!active || !placingMode || !downPos) return;
    const moved = Math.hypot(event.clientX - downPos.x, event.clientY - downPos.y);
    downPos = null;
    if (moved > 8) return;
    const target = event.target as Element;
    if (target.closest('.tour-hotspot, .point-hotspot, .editor-hud')) return;
    const pano = getPanorama();
    if (!pano) return;
    const { yawDeg, pitchDeg } = pano.unprojectClientPoint(event.clientX, event.clientY);
    if (placingMode === 'link') createLinkAt(yawDeg, pitchDeg);
    else createMarkerAt(yawDeg, pitchDeg);
  });

  addLinkBtn.addEventListener('click', () => setPlacing(placingMode === 'link' ? null : 'link'));
  addPointBtn.addEventListener('click', () => setPlacing(placingMode === 'point' ? null : 'point'));
  placeKindSelect.addEventListener('change', () => {
    selectedKindToPlace = placeKindSelect.value as EditablePointKind;
    if (placingMode === 'point') setPlacing('point');
  });
  placeCancelBtn.addEventListener('click', () => setPlacing(null));
  placeCenterBtn.addEventListener('click', () => {
    const cam = getPanorama()?.getCameraState();
    if (!cam) return;
    const radToDeg = 180 / Math.PI;
    if (placingMode === 'link') {
      createLinkAt(cam.yaw * radToDeg, Math.min(-16, cam.pitch * radToDeg));
    } else if (placingMode === 'point') {
      createMarkerAt(cam.yaw * radToDeg, cam.pitch * radToDeg);
    }
  });

  exportBtn.addEventListener('click', () => {
    const json = pointsDb.exportJson(getExperience());
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'points-db.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSaveStatus('JSON exportado', 'saved');
  });

  resetBtn.addEventListener('click', async () => {
    const exp = getExperience();
    const sceneId = getCurrentScene().id;
    setSaveStatus('Restableciendo…', 'saving');
    const result = await pointsDb.resetScenePoints(exp, sceneId);
    selection = null;
    setPlacing(null);
    getPanorama()?.refreshHotspots(sceneId);
    getPanorama()?.refreshPointHotspots(sceneId);
    onLinksChanged(sceneId);
    onPointsChanged(sceneId);
    syncHeader();
    syncInspectors();
    setSaveStatus(result.persistedToDisk ? 'Escena restablecida' : 'Restablecido local', 'saved');
  });

  exitBtn.addEventListener('click', () => setActive(false));
  inspectorCloseBtn.addEventListener('click', () => {
    selection = null;
    syncInspectors();
  });

  filterInput.addEventListener('input', () => {
    if (selection?.kind !== 'link') return;
    const link = currentLinks()[selection.index];
    if (link) populateTargetSelect(link.nodeId, filterInput.value);
  });

  targetSelect.addEventListener('change', handleLinkInspectorChange);
  labelInput.addEventListener('change', handleLinkInspectorChange);
  yawInput.addEventListener('change', handleLinkInspectorChange);
  pitchInput.addEventListener('change', handleLinkInspectorChange);
  arrivalInput.addEventListener('change', handleLinkInspectorChange);

  gotoBtn.addEventListener('click', () => {
    if (selection?.kind !== 'link') return;
    const link = currentLinks()[selection.index];
    if (!link) return;
    selection = null;
    syncInspectors();
    onNavigateScene(link.nodeId);
  });

  deleteBtn.addEventListener('click', () => {
    if (selection?.kind !== 'link') return;
    const links = currentLinks();
    links.splice(selection.index, 1);
    void commitLinks(links, null);
  });

  function setActive(next: boolean) {
    if (active === next) return;
    active = next;
    hud.hidden = !active;
    if (active) {
      tourRoot.dataset.editMode = 'true';
      getPanorama()?.setHotspotEditMode(true, linkCallbacks);
      getPanorama()?.setPointHotspotEditMode(true, pointCallbacks);
      syncHeader();
      setSaveStatus(pointsDb.isDiskSyncAvailable() ? 'JSON sincronizado' : 'Almacenamiento local', 'idle');
    } else {
      delete tourRoot.dataset.editMode;
      setPlacing(null);
      selection = null;
      linkInspector.hidden = true;
      pointInspector.hide();
      getPanorama()?.setHotspotEditMode(false);
      getPanorama()?.setPointHotspotEditMode(false);
    }
    onActiveChange?.(active);
  }

  return {
    isActive: () => active,
    setActive,
    toggle: () => setActive(!active),
    syncScene() {
      if (!active) return;
      selection = null;
      setPlacing(null);
      syncHeader();
      syncInspectors();
    },
    attachPanorama() {
      if (!active) return;
      getPanorama()?.setHotspotEditMode(true, linkCallbacks);
      getPanorama()?.setPointHotspotEditMode(true, pointCallbacks);
      syncHeader();
    },
  };
}

export type EditModeController = ReturnType<typeof createEditModeController>;
