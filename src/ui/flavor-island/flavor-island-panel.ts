import type { SceneId } from '../../tour/manifest';
import type { createPanorama, PanoramaCameraState } from '../../viewer/panorama';
import { createFlavor3DStage } from './flavor-island-3d';
import {
  FLAVOR_COUNTRIES,
  FLAVOR_ISLAND_SCENE_ID,
  MESON_FOCUS,
  MESON_FRONT_CORNERS,
  MESON_STAGE_ANCHOR,
  getCountryById,
  getFlavorRecipeDescAudio,
  getFlavorStepClueAudio,
  getFlavorWelcomeAudio,
  getIngredientVisualStyle,
  getMosaicBackgroundStyle,
  type CountryId,
  type RecipeKind,
  type RecipeStep,
} from './flavor-island-data';
import {
  loadFlavorState,
  markRecipeCompleted,
  type FlavorIslandState,
} from './flavor-island-store';
import './flavor-island.css';

export interface FlavorIslandOptions {
  tourRoot: HTMLElement;
  panorama: ReturnType<typeof createPanorama>;
  onBeforeFocus?: () => void;
  onPlayVoice?: (audioSrc: string | readonly string[]) => void;
  onStopVoice?: () => void;
}

interface TableCalloutEntry {
  key: string;
  kind: RecipeKind;
  countryId: CountryId;
  yawDeg: number;
  pitchDeg: number;
  button: HTMLButtonElement;
}

const FRONT_W = 860;
const STAGE_3D_BASE_SIZE = 330;
const DEG_TO_RAD = Math.PI / 180;

// Exact 3D plane geometry derived from MESON_FRONT_CORNERS so CSS 3D clips smoothly at viewport edges
const HALF_YAW_RAD = Math.abs(MESON_FRONT_CORNERS.tr.yawDeg) * DEG_TO_RAD;
const MESON_PLANE_D = (FRONT_W * 0.5) / Math.tan(HALF_YAW_RAD);
const MESON_TOP_Y = (MESON_PLANE_D / Math.cos(HALF_YAW_RAD)) * Math.tan(MESON_FRONT_CORNERS.tr.pitchDeg * DEG_TO_RAD);
const MESON_BOT_Y = (MESON_PLANE_D / Math.cos(HALF_YAW_RAD)) * Math.tan(MESON_FRONT_CORNERS.br.pitchDeg * DEG_TO_RAD);
const FRONT_H = Math.round(MESON_TOP_Y - MESON_BOT_Y);
const MESON_CENTER_Y_CSS = -((MESON_TOP_Y + MESON_BOT_Y) * 0.5);

function projectPointUnclamped(
  yawDeg: number,
  pitchDeg: number,
  cam: PanoramaCameraState,
  fovPx: number,
): { x: number; y: number; depth: number } {
  const yaw = yawDeg * DEG_TO_RAD;
  const pitch = pitchDeg * DEG_TO_RAD;
  const cosP = Math.cos(pitch);
  const ux = cosP * Math.sin(yaw);
  const uy = Math.sin(pitch);
  const uz = -cosP * Math.cos(yaw);

  const cy = Math.cos(cam.yaw);
  const sy = Math.sin(cam.yaw);
  const cp = Math.cos(cam.pitch);
  const sp = Math.sin(cam.pitch);

  const x1 = ux * cy + uz * sy;
  const z1 = -ux * sy + uz * cy;
  const py = cp * uy + sp * z1;
  const depth = -(-sp * uy + cp * z1);

  if (depth <= 0.05) {
    return { x: 0, y: 0, depth };
  }
  return {
    x: cam.width * 0.5 + (x1 / depth) * fovPx,
    y: cam.height * 0.5 - (py / depth) * fovPx,
    depth,
  };
}

function normalizeAngleRad(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function renderFlagStrip(colors: [string, string, string]): string {
  return `<span class="fi-flag" aria-hidden="true"><i style="background:${colors[0]}"></i><i style="background:${colors[1]}"></i><i style="background:${colors[2]}"></i></span>`;
}

function deterministicOrder(steps: RecipeStep[], seed: number): Array<{ step: RecipeStep; idx: number }> {
  const indexed = steps.map((step, idx) => ({ step, idx }));
  const n = indexed.length;
  const shift = ((seed * 3) + 1) % n;
  return [...indexed.slice(shift), ...indexed.slice(0, shift)];
}

export function createFlavorIslandController(options: FlavorIslandOptions) {
  const { tourRoot, panorama, onBeforeFocus, onPlayVoice, onStopVoice } = options;

  let currentSceneId: SceneId | null = null;
  let transitioning = false;
  let isActiveScene = false;
  let state: FlavorIslandState = loadFlavorState();
  let hasSelection = false;
  let mode: RecipeKind = 'dish';
  let activeCountryId: CountryId = 'colombia';
  let feedbackTone: 'idle' | 'ok' | 'hint' = 'idle';
  let animatingPick = false;
  let rafId = 0;

  const stepProgress: Record<string, number> = {};

  function progressKey(kind: RecipeKind, countryId: CountryId): string {
    return `${kind}:${countryId}`;
  }

  function getStepIndex(kind: RecipeKind, countryId: CountryId): number {
    return stepProgress[progressKey(kind, countryId)] ?? 0;
  }

  function setStepIndex(kind: RecipeKind, countryId: CountryId, value: number): void {
    stepProgress[progressKey(kind, countryId)] = value;
  }

  const root = document.createElement('div');
  root.className = 'fi-root';
  root.hidden = true;

  // 1. Mesón Central: 3D Dish/Drink on stone countertop + CSS3D Embedded screen in green mosaic
  const mesonLayer = document.createElement('div');
  mesonLayer.className = 'fi-meson-layer';

  const css3dViewport = document.createElement('div');
  css3dViewport.className = 'fi-css3d-viewport';

  const css3dWorld = document.createElement('div');
  css3dWorld.className = 'fi-css3d-world';

  const frontScreen = document.createElement('div');
  frontScreen.className = 'fi-meson-screen';
  frontScreen.style.width = `${FRONT_W}px`;
  frontScreen.style.height = `${FRONT_H}px`;
  frontScreen.style.transform = `translate3d(0px, ${MESON_CENTER_Y_CSS.toFixed(1)}px, ${(-MESON_PLANE_D).toFixed(1)}px) translate(-50%, -50%)`;

  frontScreen.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button')) {
      e.stopPropagation();
    }
  });

  css3dWorld.append(frontScreen);
  css3dViewport.append(css3dWorld);

  const stage3d = createFlavor3DStage();
  stage3d.element.style.width = `${STAGE_3D_BASE_SIZE}px`;
  stage3d.element.style.height = `${STAGE_3D_BASE_SIZE}px`;
  stage3d.resize(STAGE_3D_BASE_SIZE, STAGE_3D_BASE_SIZE);

  const stage3dHint = document.createElement('span');
  stage3dHint.className = 'fi-3d-hint';
  stage3dHint.textContent = 'Arrastra para girar 3D';
  stage3d.element.append(stage3dHint);

  mesonLayer.append(css3dViewport, stage3d.element);

  // 2. Callout Pins: All 5 Dishes on Left Table, All 5 Drinks on Right Table
  const tablesLayer = document.createElement('div');
  tablesLayer.className = 'fi-tables-layer';

  const tableCallouts: TableCalloutEntry[] = [];
  for (const country of FLAVOR_COUNTRIES) {
    const dishBtn = document.createElement('button');
    dishBtn.type = 'button';
    dishBtn.className = 'fi-callout fi-callout-dish';
    dishBtn.style.setProperty('--fi-accent', country.accent);
    dishBtn.setAttribute('aria-label', `${country.dish.name} — ${country.name}`);
    dishBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    dishBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openRecipeOnMeson(country.id, 'dish', true);
    });
    tablesLayer.append(dishBtn);
    tableCallouts.push({
      key: `dish:${country.id}`,
      kind: 'dish',
      countryId: country.id,
      yawDeg: country.dishCallout.yawDeg,
      pitchDeg: country.dishCallout.pitchDeg,
      button: dishBtn,
    });

    const drinkBtn = document.createElement('button');
    drinkBtn.type = 'button';
    drinkBtn.className = 'fi-callout fi-callout-drink';
    drinkBtn.style.setProperty('--fi-accent', country.drink.liquidTone);
    drinkBtn.setAttribute('aria-label', `${country.drink.name} — ${country.name}`);
    drinkBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    drinkBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openRecipeOnMeson(country.id, 'drink', true);
    });
    tablesLayer.append(drinkBtn);
    tableCallouts.push({
      key: `drink:${country.id}`,
      kind: 'drink',
      countryId: country.id,
      yawDeg: country.drinkCallout.yawDeg,
      pitchDeg: country.drinkCallout.pitchDeg,
      button: drinkBtn,
    });
  }

  root.append(mesonLayer, tablesLayer);
  tourRoot.append(root);

  function focusMeson(): void {
    onBeforeFocus?.();
    void panorama.focusAt(
      { yaw: MESON_FOCUS.yaw, pitch: MESON_FOCUS.pitch },
      MESON_FOCUS.zoom,
    );
  }

  function openRecipeOnMeson(countryId: CountryId, targetMode: RecipeKind, shouldFocus: boolean): void {
    hasSelection = true;
    activeCountryId = countryId;
    mode = targetMode;
    feedbackTone = 'idle';
    animatingPick = false;
    renderAll();
    if (shouldFocus) focusMeson();
    const country = getCountryById(countryId);
    const steps = targetMode === 'dish' ? country.dish.steps : country.drink.steps;
    const currentStep = getStepIndex(targetMode, countryId);
    const descAudio = getFlavorRecipeDescAudio(targetMode, countryId);
    if (currentStep < steps.length) {
      onPlayVoice?.([descAudio, getFlavorStepClueAudio(targetMode, countryId, currentStep)]);
    } else {
      onPlayVoice?.(descAudio);
    }
  }

  function handleIngredientPick(pickedIndex: number, buttonEl: HTMLButtonElement): void {
    if (animatingPick) return;
    const country = getCountryById(activeCountryId);
    const steps = mode === 'dish' ? country.dish.steps : country.drink.steps;
    const currentStep = getStepIndex(mode, activeCountryId);
    if (currentStep >= steps.length) return;

    if (pickedIndex === currentStep) {
      animatingPick = true;
      const nextStep = currentStep + 1;

      buttonEl.classList.add('is-flying');
      setStepIndex(mode, activeCountryId, nextStep);
      stage3d.setStep(nextStep);

      if (nextStep >= steps.length) {
        state = markRecipeCompleted(state, mode, activeCountryId);
      }
      feedbackTone = 'ok';

      window.setTimeout(() => {
        animatingPick = false;
        renderAll();
        if (nextStep < steps.length) {
          onPlayVoice?.(getFlavorStepClueAudio(mode, activeCountryId, nextStep));
        }
      }, 360);
    } else {
      feedbackTone = 'hint';
      buttonEl.classList.remove('is-wrong');
      void buttonEl.offsetWidth;
      buttonEl.classList.add('is-wrong');
      const clueEl = frontScreen.querySelector('.fi-clue-text');
      if (clueEl) {
        clueEl.textContent = `Pista: ${steps[currentStep].clue}`;
        clueEl.classList.add('is-hint');
      }
      onPlayVoice?.(getFlavorStepClueAudio(mode, activeCountryId, currentStep));
    }
  }

  function renderTableCallouts(): void {
    for (const entry of tableCallouts) {
      const country = getCountryById(entry.countryId);
      const isDish = entry.kind === 'dish';
      const done = isDish
        ? state.completedDishes.includes(country.id)
        : state.completedDrinks.includes(country.id);
      const isActive = hasSelection && mode === entry.kind && activeCountryId === country.id;
      const name = isDish ? country.dish.name : country.drink.name;

      entry.button.classList.toggle('is-active', isActive);
      entry.button.classList.toggle('is-done', done);
      entry.button.innerHTML = `
        <span class="fi-callout-pill">
          ${renderFlagStrip(country.flagColors)}
          <span class="fi-callout-text">
            <span class="fi-callout-label">${name}</span>
            <span class="fi-callout-country">${country.name}</span>
          </span>
          ${done ? '<span class="fi-callout-check">✓</span>' : ''}
        </span>
        <span class="fi-callout-stem" aria-hidden="true"></span>
        <span class="fi-callout-dot" aria-hidden="true"></span>
      `;
    }
  }

  function sync3DStage(): void {
    const activeScene = currentSceneId === FLAVOR_ISLAND_SCENE_ID && !transitioning;
    stage3d.setActive(activeScene && hasSelection);
    if (!hasSelection) {
      stage3d.element.style.display = 'none';
      return;
    }
    const stepCount = getStepIndex(mode, activeCountryId);
    stage3d.setRecipe(mode, activeCountryId, stepCount);
  }

  function renderFrontScreen(): void {
    if (!hasSelection) {
      frontScreen.innerHTML = `
        <div class="fi-screen-inner fi-welcome">
          <span class="fi-kicker">Isla de los Sabores · Cocina en Vivo</span>
          <h2 class="fi-welcome-title">Explora las mesas a tu alrededor</h2>
          <p class="fi-welcome-copy">
            Gira la vista y haz clic en cualquier <strong>plato de la mesa izquierda</strong> o <strong>bebida de la mesa derecha</strong> para prepararlo paso a paso aquí en el mesón.
          </p>
          <div class="fi-welcome-cues">
            <span>← Mesa izquierda · 5 Comidas</span>
            <span>Mesa derecha · 5 Bebidas →</span>
          </div>
        </div>
      `;
      return;
    }

    const country = getCountryById(activeCountryId);
    const recipe = mode === 'dish' ? country.dish : country.drink;
    const steps = recipe.steps;
    const currentStep = getStepIndex(mode, activeCountryId);
    const isDone = currentStep >= steps.length;

    const remaining = deterministicOrder(steps, country.index + (mode === 'drink' ? 7 : 0))
      .filter(({ idx }) => idx >= currentStep);

    frontScreen.innerHTML = `
      <div class="fi-screen-inner">
        <div class="fi-topbar">
          <div class="fi-title-block">
            ${renderFlagStrip(country.flagColors)}
            <span class="fi-title-main">${recipe.name}</span>
            <span class="fi-title-sub">${country.name} · ${recipe.origin}</span>
            <span class="fi-progress-dots" aria-label="Progreso ${currentStep} de ${steps.length}">
              ${steps.map((_, i) => `<i class="${i < currentStep ? 'is-filled' : ''}"></i>`).join('')}
            </span>
          </div>
        </div>

        ${isDone ? `
          <div class="fi-done-strip">
            <div class="fi-done-photo" style="${mode === 'dish'
              ? getMosaicBackgroundStyle(country.dish.mosaicIndex)
              : getMosaicBackgroundStyle(country.drink.mosaicIndex, country.drink.imageUrl)}"></div>
            <div class="fi-done-copy">
              <span class="fi-kicker">✓ ${recipe.name} lista · ${country.name}</span>
              <p class="fi-done-desc">${recipe.summary}</p>
              <small class="fi-done-meta">${mode === 'dish'
                ? `Tiempo estimado: ${country.dish.minutes} min · Alérgenos: ${country.dish.allergens}`
                : country.drink.finishNote}</small>
            </div>
            <div class="fi-done-actions">
              <button type="button" class="fi-cta-ghost" data-fi-replay>Preparar otra vez</button>
            </div>
          </div>
        ` : `
          <p class="fi-clue-text ${feedbackTone === 'hint' ? 'is-hint' : ''}">
            ${steps[currentStep].clue}
          </p>
          <div class="fi-tray">
            ${remaining.map(({ step, idx }) => `
              <button type="button" class="fi-ing-card" data-fi-pick="${idx}">
                <span class="fi-ing-visual" style="${getIngredientVisualStyle(step)}"></span>
                <span class="fi-ing-title">${step.ingredient}</span>
                <span class="fi-ing-amt">${step.amount}</span>
              </button>
            `).join('')}
          </div>
        `}
      </div>
    `;
  }

  frontScreen.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
    if (!target) return;
    e.stopPropagation();

    if (target.dataset.fiPick !== undefined) {
      handleIngredientPick(Number(target.dataset.fiPick), target);
      return;
    }

    if ('fiReplay' in target.dataset) {
      setStepIndex(mode, activeCountryId, 0);
      feedbackTone = 'idle';
      renderAll();
      onPlayVoice?.(getFlavorStepClueAudio(mode, activeCountryId, 0));
    }
  });

  function renderAll(): void {
    renderFrontScreen();
    sync3DStage();
    renderTableCallouts();
  }

  function updateSpatialProjection(): void {
    const cam = panorama.getCameraState();
    if (!cam || !cam.width || !cam.height) return;

    const vFovRad = (Math.max(20, Math.min(120, cam.vFovDeg || 65)) * Math.PI) / 180;
    const fovPx = (cam.height * 0.5) / Math.tan(vFovRad * 0.5);

    // Keep embedded screen visible smoothly across side views via native CSS 3D frustum clipping
    const yawDiff = Math.abs(normalizeAngleRad(cam.yaw));
    if (yawDiff < 2.25) {
      css3dViewport.style.display = '';
      css3dViewport.style.perspective = `${fovPx.toFixed(2)}px`;
      css3dWorld.style.transform = `translate3d(0px, 0px, ${fovPx.toFixed(2)}px) rotateX(${cam.pitch.toFixed(5)}rad) rotateY(${cam.yaw.toFixed(5)}rad)`;
    } else {
      css3dViewport.style.display = 'none';
    }

    // Keep 3D dish/drink visible smoothly until completely off-screen (no premature edge hiding)
    if (hasSelection) {
      const stagePt = projectPointUnclamped(
        MESON_STAGE_ANCHOR.yawDeg,
        MESON_STAGE_ANCHOR.pitchDeg,
        cam,
        fovPx,
      );
      const pad = 320;
      if (
        stagePt.depth > 0.08 &&
        stagePt.x > -pad &&
        stagePt.x < cam.width + pad &&
        stagePt.y > -pad &&
        stagePt.y < cam.height + pad
      ) {
        const scale = Math.max(0.45, Math.min(1.45, fovPx / 760));
        stage3d.element.style.display = '';
        stage3d.element.style.transform = `translate3d(${stagePt.x.toFixed(1)}px, ${stagePt.y.toFixed(1)}px, 0) translate(-50%, -62%) scale(${scale.toFixed(3)})`;
      } else {
        stage3d.element.style.display = 'none';
      }
    } else {
      stage3d.element.style.display = 'none';
    }

    for (const entry of tableCallouts) {
      const pt = projectPointUnclamped(entry.yawDeg, entry.pitchDeg, cam, fovPx);
      if (pt.depth > 0.08 && pt.x > -160 && pt.x < cam.width + 160 && pt.y > -100 && pt.y < cam.height + 100) {
        entry.button.style.display = '';
        entry.button.style.transform = `translate3d(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      } else {
        entry.button.style.display = 'none';
      }
    }
  }

  function startLoop(): void {
    if (rafId) return;
    const tick = () => {
      if (currentSceneId !== FLAVOR_ISLAND_SCENE_ID || transitioning) {
        rafId = 0;
        return;
      }
      updateSpatialProjection();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  function stopLoop(): void {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function syncVisibility(): void {
    const active = currentSceneId === FLAVOR_ISLAND_SCENE_ID && !transitioning;
    const justEntered = active && !isActiveScene;
    isActiveScene = active;
    root.hidden = !active;
    if (active) {
      renderAll();
      startLoop();
      if (justEntered && !hasSelection) {
        onPlayVoice?.(getFlavorWelcomeAudio());
      }
    } else {
      stage3d.setActive(false);
      stopLoop();
      onStopVoice?.();
    }
  }

  return {
    setScene(sceneId: SceneId) {
      currentSceneId = sceneId;
      syncVisibility();
    },
    setTransitioning(isTransitioning: boolean) {
      transitioning = isTransitioning;
      syncVisibility();
    },
    close() {
      // Nothing modal to close
    },
    dispose() {
      stopLoop();
      onStopVoice?.();
      stage3d.dispose();
      root.remove();
    },
  };
}
