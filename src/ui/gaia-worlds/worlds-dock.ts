import type { SceneId } from '../../tour/manifest';
import {
  GAIA_HOME_SCENE_ID,
  GAIA_WORLDS,
  renderWorldIconSvg,
  resolveWorldByScene,
  type GaiaWorldConfig,
} from './gaia-worlds-data';
import './gaia-worlds.css';

export interface WorldsDockOptions {
  tourRoot: HTMLElement;
  onSelectWorld: (world: GaiaWorldConfig) => void;
}

export interface WorldsDockController {
  setScene: (sceneId: SceneId) => void;
  setGuidedTarget: (targetId: SceneId | null) => void;
  dispose: () => void;
}

export function createWorldsDockController({
  tourRoot,
  onSelectWorld,
}: WorldsDockOptions): WorldsDockController {
  let currentSceneId: SceneId = GAIA_HOME_SCENE_ID;
  let guidedTargetId: SceneId | null = null;
  let expanded = false;

  const root = document.createElement('nav');
  root.className = 'gaia-worlds-dock';
  root.setAttribute('aria-label', 'Mundos de Gaia World');
  root.dataset.pinned = 'true';
  root.dataset.expanded = 'true';
  root.dataset.visible = 'true';

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'gaia-worlds-toggle';
  toggleBtn.setAttribute('aria-label', 'Mostrar mundos');
  toggleBtn.setAttribute('aria-expanded', 'false');
  toggleBtn.title = 'Mostrar mundos';
  toggleBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m6 14 6-6 6 6"/></svg>`;

  const tray = document.createElement('div');
  tray.className = 'gaia-worlds-tray';

  const buttonByWorld = new Map<GaiaWorldConfig['id'], HTMLButtonElement>();

  for (const world of GAIA_WORLDS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gaia-world-btn';
    btn.dataset.worldId = world.id;
    btn.style.setProperty('--world-accent', world.accent);
    btn.style.setProperty('--world-accent-soft', world.accentSoft);
    if (!world.available) {
      btn.dataset.upcoming = 'true';
      btn.setAttribute('aria-disabled', 'true');
      btn.title = `${world.name} · ${world.subtitle}`;
    } else {
      btn.title = `${world.name} — ${world.subtitle}`;
    }

    btn.innerHTML = `
      <span class="gaia-world-btn-icon">${renderWorldIconSvg(world.icon)}</span>
      <span class="gaia-world-btn-text">
        <span class="gaia-world-btn-name">${world.name}</span>
        ${!world.available ? '<span class="gaia-world-btn-tag">Muy pronto</span>' : ''}
      </span>
    `;

    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      if (!world.available) return;
      onSelectWorld(world);
      if (currentSceneId !== GAIA_HOME_SCENE_ID) {
        expanded = false;
        syncVisibility();
      }
    });

    buttonByWorld.set(world.id, btn);
    tray.append(btn);
  }

  toggleBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    if (currentSceneId === GAIA_HOME_SCENE_ID) return;
    expanded = !expanded;
    syncVisibility();
  });

  root.append(toggleBtn, tray);
  tourRoot.append(root);

  function syncVisibility() {
    const isHome = currentSceneId === GAIA_HOME_SCENE_ID;
    const isVisible = isHome || expanded;
    root.dataset.pinned = String(isHome);
    root.dataset.expanded = String(expanded);
    root.dataset.visible = String(isVisible);
    toggleBtn.hidden = isHome;
    toggleBtn.setAttribute('aria-expanded', String(expanded));
    const label = expanded ? 'Ocultar mundos' : 'Mostrar mundos';
    toggleBtn.setAttribute('aria-label', label);
    toggleBtn.title = label;
    tray.inert = !isVisible;
  }

  function syncStates() {
    const activeWorld = resolveWorldByScene(currentSceneId);
    for (const world of GAIA_WORLDS) {
      const btn = buttonByWorld.get(world.id);
      if (!btn) continue;
      const isCurrent = activeWorld?.id === world.id;
      const isGuided = Boolean(
        guidedTargetId &&
        (world.targetSceneId === guidedTargetId || world.sceneIds.includes(guidedTargetId)),
      );
      if (isCurrent) btn.dataset.current = 'true';
      else delete btn.dataset.current;
      if (isGuided) btn.dataset.guided = 'true';
      else delete btn.dataset.guided;
    }
  }

  syncVisibility();
  syncStates();

  return {
    setScene(sceneId) {
      currentSceneId = sceneId;
      if (sceneId !== GAIA_HOME_SCENE_ID) {
        expanded = false;
      }
      syncVisibility();
      syncStates();
    },
    setGuidedTarget(targetId) {
      guidedTargetId = targetId;
      syncStates();
    },
    dispose() {
      root.remove();
    },
  };
}
