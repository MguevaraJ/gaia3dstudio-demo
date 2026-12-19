import type { SceneId } from '../../tour/manifest';
import type { createPanorama } from '../../viewer/panorama';
import {
  findMeditationExperience,
  MEDITATION_EXPERIENCES,
  MEDITATION_SANCTUARY_SCENE_ID,
  MEDITATION_WELCOME_VOICE,
  type MeditationExperienceConfig,
  type MeditationExperienceId,
  type MeditationPhase,
} from './meditation-data';
import {
  createMeditationSession,
  type MeditationSessionControls,
} from './meditation-sessions';
import './meditation-sanctuary.css';

export interface MeditationSanctuaryOptions {
  tourRoot: HTMLElement;
  panorama: ReturnType<typeof createPanorama>;
  isVoiceCallActive?: () => boolean;
  onBeforeStart?: () => void;
  onPlayVoice?: (audioSrc: string, userInitiated: boolean) => void;
  onStopVoice?: () => void;
  onExperienceChange?: (experience: MeditationExperienceConfig | null) => void;
}

const WELCOME_VOICE_DELAY_MS = 480;
const PORTAL_MIN_MS = 860;
const PORTAL_FALLBACK_MS = 3800;

export function createMeditationSanctuaryController(options: MeditationSanctuaryOptions) {
  const {
    tourRoot,
    panorama,
    isVoiceCallActive,
    onBeforeStart,
    onPlayVoice,
    onStopVoice,
    onExperienceChange,
  } = options;

  let currentSceneId: SceneId | null = null;
  let transitioning = false;
  let phase: MeditationPhase = 'idle';
  let activeId: MeditationExperienceId | null = null;
  let activeSession: MeditationSessionControls | null = null;
  let sessionToken = 0;
  let welcomeTimer = 0;
  let portalTimer = 0;
  let fallbackTimer = 0;

  const stage = document.createElement('section');
  stage.className = 'meditation-stage';
  stage.setAttribute('aria-label', 'Experiencias de meditación');
  stage.hidden = true;

  const sessionHost = document.createElement('div');
  sessionHost.className = 'meditation-session-host';
  sessionHost.hidden = true;

  const portal = document.createElement('div');
  portal.className = 'meditation-portal';
  portal.setAttribute('aria-hidden', 'true');
  portal.innerHTML = `
    <div class="meditation-portal-veil"></div>
    <div class="meditation-portal-ring meditation-portal-ring--1"></div>
    <div class="meditation-portal-ring meditation-portal-ring--2"></div>
  `;

  const orbButtons = new Map<MeditationExperienceId, HTMLButtonElement>();
  for (const exp of MEDITATION_EXPERIENCES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'meditation-orb';
    btn.dataset.experienceId = exp.id;
    btn.style.setProperty('--med-accent', exp.accent);
    btn.style.setProperty('--med-accent-2', exp.accentSecondary);
    btn.style.setProperty('--med-glow-rgb', exp.glowRgb);
    btn.style.setProperty('--med-float-delay', `${exp.floatDelaySec}s`);
    btn.setAttribute('aria-label', `Iniciar meditación ${exp.title}: ${exp.subtitle}`);
    btn.innerHTML = `
      <span class="meditation-orb-float" aria-hidden="true">
        <span class="meditation-orb-aura"></span>
        <span class="meditation-orb-ring meditation-orb-ring--a"></span>
        <span class="meditation-orb-ring meditation-orb-ring--b"></span>
        <span class="meditation-orb-sphere">
          <span class="meditation-orb-core"></span>
        </span>
      </span>
      <span class="meditation-orb-label">
        <span class="meditation-orb-title">${exp.title}</span>
        <span class="meditation-orb-subtitle">${exp.subtitle}</span>
      </span>
    `;
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      const rect = btn.getBoundingClientRect();
      startExperience(exp, rect.left + rect.width * 0.5, rect.top + rect.height * 0.42);
    });
    orbButtons.set(exp.id, btn);
    stage.append(btn);
  }

  const hud = document.createElement('div');
  hud.className = 'meditation-hud';
  hud.hidden = true;

  const hudStatus = document.createElement('div');
  hudStatus.className = 'meditation-hud-status';
  hudStatus.innerHTML = `
    <span class="meditation-hud-dot" aria-hidden="true"></span>
    <span class="meditation-hud-copy">
      <span class="meditation-hud-kicker">Meditación activa</span>
      <span class="meditation-hud-title"></span>
    </span>
  `;
  const hudTitle = hudStatus.querySelector('.meditation-hud-title') as HTMLElement;

  const hudDivider = document.createElement('span');
  hudDivider.className = 'meditation-hud-divider';
  hudDivider.setAttribute('aria-hidden', 'true');

  const pauseBtn = document.createElement('button');
  pauseBtn.type = 'button';
  pauseBtn.className = 'meditation-hud-btn meditation-hud-btn--primary';
  pauseBtn.textContent = 'Pausar';
  pauseBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    activeSession?.togglePause();
  });

  const ambientBtn = document.createElement('button');
  ambientBtn.type = 'button';
  ambientBtn.className = 'meditation-hud-btn';
  ambientBtn.textContent = 'Activar ambiente';
  ambientBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    activeSession?.toggleAmbient();
  });

  const exitBtn = document.createElement('button');
  exitBtn.type = 'button';
  exitBtn.className = 'meditation-hud-btn meditation-hud-btn--exit';
  exitBtn.textContent = 'Volver';
  exitBtn.setAttribute('aria-label', 'Volver al Santuario de Meditación');
  exitBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    exitExperience(true);
  });

  hud.append(hudStatus, hudDivider, pauseBtn, ambientBtn, exitBtn);
  stage.append(sessionHost, portal, hud);
  tourRoot.append(stage);

  function clearTimers() {
    window.clearTimeout(welcomeTimer);
    window.clearTimeout(portalTimer);
    window.clearTimeout(fallbackTimer);
    welcomeTimer = 0;
    portalTimer = 0;
    fallbackTimer = 0;
  }

  function disposeSession() {
    activeSession?.dispose();
    activeSession = null;
    sessionHost.hidden = true;
  }

  function isInSanctuary(): boolean {
    return currentSceneId === MEDITATION_SANCTUARY_SCENE_ID && !transitioning;
  }

  function resetOrbStates() {
    for (const btn of orbButtons.values()) {
      delete btn.dataset.orbState;
    }
  }

  function syncOrbs() {
    const showOrbs = isInSanctuary() && phase === 'idle';
    if (!showOrbs) {
      for (const btn of orbButtons.values()) {
        if (phase === 'active') {
          btn.classList.remove('is-visible');
          btn.hidden = true;
        }
      }
      return;
    }

    for (const exp of MEDITATION_EXPERIENCES) {
      const btn = orbButtons.get(exp.id);
      if (!btn) continue;
      const projected = panorama.projectPosition(exp.orbPosition);
      const visible = Boolean(projected && !projected.isEdge);
      btn.hidden = false;
      if (visible && projected) {
        btn.style.setProperty('--orb-x', `${projected.targetX.toFixed(1)}px`);
        btn.style.setProperty('--orb-y', `${projected.targetY.toFixed(1)}px`);
        btn.classList.add('is-visible');
      } else {
        btn.classList.remove('is-visible');
      }
    }
  }

  function syncHud() {
    if (!isInSanctuary() || !activeId || phase === 'idle') {
      hud.hidden = true;
      return;
    }
    const current = findMeditationExperience(activeId);
    hud.style.setProperty('--med-accent', current.accent);
    hud.style.setProperty('--med-glow-rgb', current.glowRgb);
    hudTitle.textContent = current.title;
    hud.hidden = false;
  }

  function triggerPortal(exp: MeditationExperienceConfig, originX: number, originY: number) {
    portal.style.setProperty('--portal-x', `${Math.round(originX)}px`);
    portal.style.setProperty('--portal-y', `${Math.round(originY)}px`);
    portal.style.setProperty('--med-accent', exp.accent);
    portal.style.setProperty('--med-accent-2', exp.accentSecondary);
    portal.style.setProperty('--med-glow-rgb', exp.glowRgb);
    portal.classList.remove('is-active');
    void portal.offsetWidth;
    portal.classList.add('is-active');
  }

  function dismissPortal() {
    portal.classList.remove('is-active');
  }

  function scheduleWelcomeVoice() {
    window.clearTimeout(welcomeTimer);
    if (!isInSanctuary() || phase !== 'idle') return;
    welcomeTimer = window.setTimeout(() => {
      welcomeTimer = 0;
      if (!isInSanctuary() || phase !== 'idle' || isVoiceCallActive?.()) return;
      onPlayVoice?.(MEDITATION_WELCOME_VOICE, false);
    }, WELCOME_VOICE_DELAY_MS);
  }

  function mountSession(exp: MeditationExperienceConfig) {
    disposeSession();
    sessionHost.style.setProperty('--med-accent', exp.accent);
    sessionHost.style.setProperty('--med-accent-2', exp.accentSecondary);
    sessionHost.style.setProperty('--med-glow-rgb', exp.glowRgb);
    sessionHost.hidden = false;
    activeSession = createMeditationSession({
      host: sessionHost,
      type: exp.id,
      onSpeak(audioSrc) {
        if (!isVoiceCallActive?.()) {
          onPlayVoice?.(audioSrc, false);
        }
      },
      onStopVoice() {
        onStopVoice?.();
      },
      onHudChange(state) {
        pauseBtn.textContent = state.pauseLabel;
        ambientBtn.textContent = state.ambientLabel;
        ambientBtn.setAttribute('aria-pressed', String(state.ambientActive));
        hud.classList.toggle('is-paused', !state.running);
      },
    });
  }

  function startExperience(exp: MeditationExperienceConfig, originX: number, originY: number) {
    if (!isInSanctuary()) return;
    clearTimers();
    disposeSession();
    const token = ++sessionToken;
    phase = 'entering';
    activeId = exp.id;
    tourRoot.dataset.meditationActive = exp.id;

    onBeforeStart?.();
    onExperienceChange?.(exp);

    for (const [id, btn] of orbButtons) {
      btn.dataset.orbState = id === exp.id ? 'chosen' : 'dismissed';
    }

    triggerPortal(exp, originX, originY);

    let videoReady = false;
    let minElapsed = false;

    const finishEntering = () => {
      if (token !== sessionToken || !isInSanctuary()) return;
      window.clearTimeout(fallbackTimer);
      fallbackTimer = 0;
      phase = 'active';
      dismissPortal();
      syncOrbs();
      mountSession(exp);
      syncHud();
    };

    portalTimer = window.setTimeout(() => {
      portalTimer = 0;
      minElapsed = true;
      if (videoReady) finishEntering();
    }, PORTAL_MIN_MS);

    fallbackTimer = window.setTimeout(() => {
      fallbackTimer = 0;
      finishEntering();
    }, PORTAL_FALLBACK_MS);

    panorama.startVideoOverride(exp.videoSrc, {
      fadeInMs: 920,
      loopRange: exp.loopRange,
      onReady() {
        if (token !== sessionToken) return;
        videoReady = true;
        if (minElapsed) finishEntering();
      },
      onError() {
        if (token !== sessionToken) return;
        exitExperience(false);
      },
    });
  }

  function exitExperience(animateFade: boolean) {
    clearTimers();
    disposeSession();
    sessionToken++;
    const wasActive = activeId !== null || phase !== 'idle';
    activeId = null;
    phase = 'idle';
    delete tourRoot.dataset.meditationActive;
    dismissPortal();
    resetOrbStates();
    hud.hidden = true;
    hud.classList.remove('is-paused');
    if (wasActive) {
      onStopVoice?.();
      void panorama.stopVideoOverride(animateFade ? 720 : 0);
      onExperienceChange?.(null);
    }
    syncOrbs();
  }

  function syncVisibility() {
    const visible = isInSanctuary();
    stage.hidden = !visible;
    if (visible) {
      syncOrbs();
      syncHud();
    } else {
      dismissPortal();
      hud.hidden = true;
    }
  }

  function setScene(sceneId: SceneId) {
    const entering = sceneId === MEDITATION_SANCTUARY_SCENE_ID && currentSceneId !== MEDITATION_SANCTUARY_SCENE_ID;
    const leaving = currentSceneId === MEDITATION_SANCTUARY_SCENE_ID && sceneId !== MEDITATION_SANCTUARY_SCENE_ID;
    currentSceneId = sceneId;
    transitioning = false;
    if (leaving) {
      exitExperience(false);
    }
    syncVisibility();
    if (entering) {
      scheduleWelcomeVoice();
    }
  }

  function setTransitioning(isTransitioning: boolean) {
    transitioning = isTransitioning;
    if (isTransitioning && currentSceneId === MEDITATION_SANCTUARY_SCENE_ID) {
      exitExperience(false);
    }
    syncVisibility();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape' && isInSanctuary() && phase !== 'idle') {
      exitExperience(true);
    }
  }

  const unsubscribeRender = panorama.onRender(syncOrbs);
  window.addEventListener('keydown', onKeyDown);

  function close() {
    exitExperience(false);
  }

  function dispose() {
    unsubscribeRender();
    window.removeEventListener('keydown', onKeyDown);
    exitExperience(false);
    stage.remove();
  }

  return {
    setScene,
    setTransitioning,
    close,
    dispose,
    getActiveExperience: () => (activeId ? findMeditationExperience(activeId) : null),
  };
}
