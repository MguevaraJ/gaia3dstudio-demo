import type { SceneId } from '../../tour/manifest';
import { panoramaPath, type createPanorama } from '../../viewer/panorama';
import { projectSphericalQuad } from '../../viewer/surface-quad';
import {
  LAGUNA_DESK_QUAD,
  LAGUNA_FOCUS_POSITION,
  LAGUNA_QUESTION,
  LAGUNA_TRIGGER_POSITION,
  LAGUNA_WELCOME_AUDIO,
  LAGUNA_WORLDS,
  TOURISM_LOBBY_SCENE_ID,
  TOURISM_SUBSCENE_IDS,
  findLagunaWorldByScene,
} from './tourism-laguna-data';
import './tourism-laguna.css';

export interface TourismLagunaOptions {
  tourRoot: HTMLElement;
  panorama: ReturnType<typeof createPanorama>;
  onSelectScene: (sceneId: SceneId) => void;
  onPlayVoice: (audioSrc: string) => void;
  onStopVoice: () => void;
  isVoiceCallActive?: () => boolean;
  onBeforeOpen?: () => void;
  onOpenChange?: (open: boolean) => void;
}

const DESK_PAD_W = 280;
const DESK_PAD_H = 120;

const GAIA_HEART_ICON = `<svg class="laguna-heart-svg" viewBox="0 0 20 18" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="laguna-heart-grad" x1="16%" y1="6%" x2="82%" y2="94%">
      <stop offset="0" stop-color="#fffdfa"/>
      <stop offset=".48" stop-color="#c2f2ef"/>
      <stop offset=".85" stop-color="#ffe2b6"/>
    </linearGradient>
  </defs>
  <path d="M10 18C8 16 0 11 0 6C0 1 6 -1 10 4C14 -1 20 1 20 6C20 11 12 16 10 18Z" fill="url(#laguna-heart-grad)"/>
</svg>`;

export function createTourismLagunaController(options: TourismLagunaOptions) {
  const {
    tourRoot,
    panorama,
    onSelectScene,
    onPlayVoice,
    onStopVoice,
    isVoiceCallActive,
    onBeforeOpen,
    onOpenChange,
  } = options;

  let currentSceneId: SceneId | null = null;
  let transitioning = false;
  let opened = false;
  let pendingAutoOpen = false;
  let welcomePlayed = false;
  let readyTimer: number | null = null;

  // Perspective-projected holographic emitter pad flush on the wooden TOURISM desk
  const deskPad = document.createElement('button');
  deskPad.type = 'button';
  deskPad.className = 'laguna-desk-pad';
  deskPad.hidden = true;
  deskPad.setAttribute('aria-label', 'Desplegar portales holográficos de la Laguna');
  deskPad.innerHTML = `
    <span class="laguna-desk-ring laguna-desk-ring-outer" aria-hidden="true"></span>
    <span class="laguna-desk-ring laguna-desk-ring-inner" aria-hidden="true"></span>
    <span class="laguna-desk-core" aria-hidden="true"></span>
  `;

  // Compact orbital core hovering above the desk emitter when the portal arc is closed
  const deskOrbit = document.createElement('button');
  deskOrbit.type = 'button';
  deskOrbit.className = 'laguna-desk-orbit';
  deskOrbit.hidden = true;
  deskOrbit.setAttribute('aria-label', 'Desplegar portales de la Zona de Turismo');
  deskOrbit.innerHTML = `
    <span class="laguna-orbit-beam" aria-hidden="true"></span>
    <span class="laguna-orbit-ring" aria-hidden="true">
      ${LAGUNA_WORLDS.map(
        (world) => `
          <span class="laguna-orbit-orb" style="--angle:${world.orbitAngleDeg}deg;background-image:url('${panoramaPath(world.entrySceneId)}/thumb.jpg')"></span>
        `,
      ).join('')}
    </span>
    <span class="laguna-orbit-nucleus" aria-hidden="true"></span>
    <span class="laguna-orbit-hint">Explorar portales de la Laguna</span>
  `;

  // Discreet return-to-lobby pill shown inside tourism sub-scenes (gaia-9..gaia-14)
  const returnBtn = document.createElement('button');
  returnBtn.type = 'button';
  returnBtn.className = 'laguna-return-btn';
  returnBtn.hidden = true;
  const returnBtnLabel = document.createElement('span');
  returnBtnLabel.textContent = 'Recepción · Laguna de las Islas';
  returnBtn.innerHTML = GAIA_HEART_ICON;
  returnBtn.append(returnBtnLabel);

  // Open 3D holographic portal arc rising directly out of the reception desk
  const overlay = document.createElement('div');
  overlay.className = 'laguna-overlay';
  overlay.hidden = true;
  overlay.innerHTML = `
    <header class="laguna-hud-header">
      <div class="laguna-hud-title">
        <span class="laguna-hud-eyebrow">Laguna de las Islas</span>
        <p class="laguna-hud-desc">${LAGUNA_QUESTION}</p>
      </div>
      <button type="button" class="laguna-close-icon" aria-label="Plegar portales de la Laguna">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12"/>
        </svg>
      </button>
    </header>
    <div class="laguna-arc-stage" role="dialog" aria-modal="true" aria-label="Portales holográficos de la Zona de Turismo">
      <div class="laguna-volumetric-beam" aria-hidden="true"></div>
      <svg class="laguna-arc-filaments" viewBox="0 0 1000 320" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="laguna-fil-grad" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stop-color="#ffe2b6" stop-opacity="0.72"/>
            <stop offset="65%" stop-color="#c2f2ef" stop-opacity="0.34"/>
            <stop offset="100%" stop-color="#c2f2ef" stop-opacity="0.04"/>
          </linearGradient>
        </defs>
        <path d="M500 318 Q300 260 112 156" stroke="url(#laguna-fil-grad)" stroke-width="1.5" fill="none"/>
        <path d="M500 318 Q400 245 306 132" stroke="url(#laguna-fil-grad)" stroke-width="1.5" fill="none"/>
        <path d="M500 318 L500 120" stroke="url(#laguna-fil-grad)" stroke-width="1.8" fill="none"/>
        <path d="M500 318 Q600 245 694 132" stroke="url(#laguna-fil-grad)" stroke-width="1.5" fill="none"/>
        <path d="M500 318 Q700 260 888 156" stroke="url(#laguna-fil-grad)" stroke-width="1.5" fill="none"/>
      </svg>
      <div class="laguna-portals" inert></div>
    </div>
  `;

  tourRoot.append(deskPad, deskOrbit, returnBtn, overlay);

  const stage = overlay.querySelector<HTMLElement>('.laguna-arc-stage')!;
  const portalsEl = overlay.querySelector<HTMLElement>('.laguna-portals')!;
  const eyebrowEl = overlay.querySelector<HTMLElement>('.laguna-hud-eyebrow')!;
  const descEl = overlay.querySelector<HTMLElement>('.laguna-hud-desc')!;
  const closeIconBtn = overlay.querySelector<HTMLButtonElement>('.laguna-close-icon')!;

  const portalCards: HTMLButtonElement[] = [];

  function highlight(index: number) {
    portalsEl.classList.toggle('has-focus', index >= 0);
    portalCards.forEach((card, idx) => card.classList.toggle('hot', idx === index));
    const world = LAGUNA_WORLDS[index];
    if (world) {
      const scenesSummary = world.scenes.map((s) => s.label).join(' · ');
      eyebrowEl.textContent = `${world.name} · ${scenesSummary}`;
      descEl.textContent = world.description;
    } else {
      eyebrowEl.textContent = 'Laguna de las Islas';
      descEl.textContent = LAGUNA_QUESTION;
    }
  }

  function selectDestination(index: number) {
    const world = LAGUNA_WORLDS[index];
    if (!world) return;
    close();
    onSelectScene(world.entrySceneId);
  }

  LAGUNA_WORLDS.forEach((world, index) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'laguna-portal-card';
    card.style.setProperty('--arc-ry', `${world.arcRotateY}deg`);
    card.style.setProperty('--arc-lift', `${world.arcLiftPx}px`);
    card.style.setProperty('--arc-z', `${world.arcDepthPx}px`);
    card.style.setProperty('--delay', `${90 + index * 60}ms`);
    card.style.setProperty('--pan-start', `${world.panStartPct}%`);
    const badgeText =
      world.scenes.length > 1
        ? `${world.scenes.length} escenas`
        : world.scenes[0]?.label ?? world.name;
    card.innerHTML = `
      <span class="laguna-portal-frame">
        <span class="laguna-portal-view" style="background-image:url('${panoramaPath(world.entrySceneId)}/preview.jpg')"></span>
        <span class="laguna-portal-glare" aria-hidden="true"></span>
        <span class="laguna-portal-zone">${badgeText}</span>
        <span class="laguna-portal-enter" aria-hidden="true">Entrar →</span>
      </span>
      <span class="laguna-portal-label">${world.name}</span>
    `;

    card.addEventListener('pointerenter', () => highlight(index));
    card.addEventListener('pointerleave', () => highlight(-1));
    card.addEventListener('focus', () => highlight(index));
    card.addEventListener('blur', () => highlight(-1));
    card.addEventListener('click', (event) => {
      event.stopPropagation();
      selectDestination(index);
    });

    portalsEl.append(card);
    portalCards.push(card);
  });

  // Subtle 3D parallax tilt as the pointer glides across the holographic arc
  const onPointerMove = (event: PointerEvent) => {
    if (!opened || event.pointerType === 'touch') return;
    const rect = overlay.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    portalsEl.style.setProperty('--tilt-y', `${(nx * 5.5).toFixed(2)}deg`);
    portalsEl.style.setProperty('--tilt-x', `${(-ny * 3.5).toFixed(2)}deg`);
  };
  overlay.addEventListener('pointermove', onPointerMove);

  function updateDeskProjections() {
    const inLobby = currentSceneId === TOURISM_LOBBY_SCENE_ID && !transitioning;
    if (!inLobby) {
      deskPad.hidden = true;
      deskPad.classList.remove('active');
      deskOrbit.hidden = true;
      return;
    }

    const cam = panorama.getCameraState();
    const quad = projectSphericalQuad(LAGUNA_DESK_QUAD, DESK_PAD_W, DESK_PAD_H, cam);
    if (quad.visible) {
      deskPad.hidden = false;
      deskPad.classList.toggle('active', opened);
      deskPad.style.transform = quad.matrix3d;
    } else {
      deskPad.hidden = true;
    }

    const proj = panorama.projectPosition(LAGUNA_TRIGGER_POSITION);
    if (opened) {
      deskOrbit.hidden = true;
      if (proj && !proj.isEdge) {
        stage.style.setProperty('--desk-x', `${proj.targetX.toFixed(1)}px`);
        stage.style.setProperty('--desk-y', `${proj.targetY.toFixed(1)}px`);
      }
      return;
    }

    if (proj && !proj.isEdge) {
      deskOrbit.hidden = false;
      deskOrbit.style.transform = `translate3d(${proj.targetX.toFixed(1)}px, ${proj.targetY.toFixed(1)}px, 0) translate(-50%, -100%)`;
    } else {
      deskOrbit.hidden = true;
    }
  }

  function syncReturnButton() {
    const show = !transitioning && Boolean(currentSceneId && TOURISM_SUBSCENE_IDS.has(currentSceneId));
    returnBtn.hidden = !show;
    if (show) {
      const world = findLagunaWorldByScene(currentSceneId);
      returnBtnLabel.textContent = world
        ? `${world.name} · Volver a Recepción`
        : 'Recepción · Laguna de las Islas';
    }
  }

  function open() {
    if (opened || currentSceneId !== TOURISM_LOBBY_SCENE_ID || transitioning) return;
    onBeforeOpen?.();
    opened = true;
    tourRoot.dataset.lagunaOpen = 'true';
    deskOrbit.hidden = true;
    overlay.hidden = false;
    portalsEl.inert = false;
    highlight(-1);
    updateDeskProjections();
    void panorama.focusAt(LAGUNA_FOCUS_POSITION, 54).catch(() => {});
    requestAnimationFrame(() => {
      stage.classList.add('open');
      overlay.classList.add('open');
      if (readyTimer !== null) window.clearTimeout(readyTimer);
      readyTimer = window.setTimeout(() => {
        readyTimer = null;
        if (opened) stage.classList.add('ready');
      }, 620);
    });
    if (!welcomePlayed && !isVoiceCallActive?.()) {
      welcomePlayed = true;
      onPlayVoice(LAGUNA_WELCOME_AUDIO);
    }
    onOpenChange?.(true);
  }

  function close() {
    if (!opened) return;
    opened = false;
    pendingAutoOpen = false;
    if (readyTimer !== null) {
      window.clearTimeout(readyTimer);
      readyTimer = null;
    }
    delete tourRoot.dataset.lagunaOpen;
    onStopVoice();
    highlight(-1);
    stage.classList.remove('open', 'ready');
    overlay.classList.remove('open');
    portalsEl.inert = true;
    portalsEl.style.removeProperty('--tilt-x');
    portalsEl.style.removeProperty('--tilt-y');
    overlay.hidden = true;
    updateDeskProjections();
    onOpenChange?.(false);
  }

  const handleOpenClick = (event: MouseEvent) => {
    event.stopPropagation();
    open();
  };
  deskPad.addEventListener('click', handleOpenClick);
  deskOrbit.addEventListener('click', handleOpenClick);

  returnBtn.addEventListener('click', () => {
    pendingAutoOpen = true;
    onSelectScene(TOURISM_LOBBY_SCENE_ID);
  });

  closeIconBtn.addEventListener('click', close);
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay || event.target === stage) close();
  });

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && opened) {
      event.preventDefault();
      close();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const offRender = panorama.onRender(updateDeskProjections);

  function tryAutoOpen() {
    if (!pendingAutoOpen || opened || transitioning || currentSceneId !== TOURISM_LOBBY_SCENE_ID) {
      return;
    }
    pendingAutoOpen = false;
    requestAnimationFrame(() => open());
  }

  return {
    setScene(sceneId: SceneId) {
      const enteringLobby =
        sceneId === TOURISM_LOBBY_SCENE_ID && currentSceneId !== TOURISM_LOBBY_SCENE_ID;
      currentSceneId = sceneId;
      if (sceneId !== TOURISM_LOBBY_SCENE_ID) {
        pendingAutoOpen = false;
        if (opened) close();
      } else if (enteringLobby) {
        pendingAutoOpen = true;
      }
      syncReturnButton();
      updateDeskProjections();
      tryAutoOpen();
    },
    setTransitioning(active: boolean) {
      transitioning = active;
      if (active && opened) close();
      syncReturnButton();
      updateDeskProjections();
      if (!active) tryAutoOpen();
    },
    open,
    close,
    isOpen: () => opened,
    dispose() {
      close();
      offRender();
      overlay.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('keydown', onKeyDown);
      deskPad.remove();
      deskOrbit.remove();
      returnBtn.remove();
      overlay.remove();
    },
  };
}
