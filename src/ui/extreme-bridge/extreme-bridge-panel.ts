import type { SceneId } from '../../tour/manifest';
import type { createPanorama } from '../../viewer/panorama';
import { projectSphericalCorners } from '../../viewer/surface-quad';
import {
  EXTREME_BRIDGE_SCENE_ID,
  EXTREME_FOCUS_POSITION,
  EXTREME_LEVELS,
  EXTREME_MOSAIC_URL,
  EXTREME_QUESTION,
  EXTREME_SPORTS,
  EXTREME_TRIGGER_POSITION,
  getExtremeSportAudio,
  getMosaicPosition,
} from './extreme-bridge-data';
import './extreme-bridge.css';

export interface ExtremeBridgeOptions {
  tourRoot: HTMLElement;
  panorama: ReturnType<typeof createPanorama>;
  onBeforeOpen?: () => void;
  onOpenChange?: (open: boolean) => void;
  onPlayVoice?: (audioSrc: string | readonly string[]) => void;
  onStopVoice?: () => void;
}

const STEP_W = 320;
const STEP_H = 96;

function buildGaugeTicks(): string {
  const parts: string[] = [];
  for (let i = 0; i <= 40; i++) {
    const len = i % 4 === 0 ? 8 : 4;
    const angle = i * 4.5 - 90;
    parts.push(`<path stroke="rgba(255,241,215,0.62)" stroke-width="${i % 4 === 0 ? 1.4 : 1}" d="M130 41v${len}" transform="rotate(${angle} 130 134)"/>`);
  }
  return parts.join('');
}

export function createExtremeBridgeController(options: ExtremeBridgeOptions) {
  const { tourRoot, panorama, onBeforeOpen, onOpenChange, onPlayVoice, onStopVoice } = options;

  let currentSceneId: SceneId | null = null;
  let transitioning = false;
  let opened = false;
  let activeLevel = 2;
  let stepLocked = false;
  let heartbeatCtx: AudioContext | null = null;
  let heartbeatTimer: number | null = null;
  let heartbeatOn = false;
  let closeTimer: number | null = null;
  let dialogClosing = false;

  // Perspective-locked 3D glass step plates spanning full bridge plank width
  const stepsLayer = document.createElement('div');
  stepsLayer.className = 'extreme-steps-layer';
  stepsLayer.hidden = true;

  const stepButtons: HTMLButtonElement[] = EXTREME_LEVELS.map((level) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'extreme-step-plate';
    btn.style.setProperty('--step-tone', level.tone);
    btn.style.setProperty('--step-delay', `${level.index * 55}ms`);
    btn.setAttribute('aria-label', `Nivel ${level.code}: ${level.name}`);
    btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = `
      <span class="extreme-step-glass" aria-hidden="true"></span>
      <span class="extreme-step-num">${level.code}</span>
    `;
    btn.addEventListener('pointerenter', (event) => {
      if (opened && !stepLocked && event.pointerType === 'mouse') {
        selectLevel(level.index);
      }
    });
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      stepLocked = true;
      selectLevel(level.index);
      if (!opened) open();
    });
    stepsLayer.append(btn);
    return btn;
  });

  stepsLayer.addEventListener('pointerleave', () => {
    stepLocked = false;
  });

  // Closed-state holographic Adrenaline Pulse Beacon hovering over the bridge
  const beaconBtn = document.createElement('button');
  beaconBtn.type = 'button';
  beaconBtn.className = 'extreme-beacon';
  beaconBtn.hidden = true;
  beaconBtn.setAttribute('aria-label', 'Desplegar Medidor de Adrenalina del Puente');
  beaconBtn.innerHTML = `
    <span class="extreme-beacon-beam" aria-hidden="true"></span>
    <span class="extreme-beacon-waves" aria-hidden="true">
      <span class="extreme-beacon-wave extreme-beacon-wave-1"></span>
      <span class="extreme-beacon-wave extreme-beacon-wave-2"></span>
    </span>
    <span class="extreme-beacon-core" aria-hidden="true">
      <svg class="extreme-beacon-dial" viewBox="0 0 120 120">
        <defs>
          <linearGradient id="extreme-beacon-grad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#8ecbff"/>
            <stop offset="28%" stop-color="#7de8dc"/>
            <stop offset="52%" stop-color="#ffd782"/>
            <stop offset="76%" stop-color="#ff9c5c"/>
            <stop offset="100%" stop-color="#ff675c"/>
          </linearGradient>
        </defs>
        <circle cx="60" cy="60" r="50" fill="rgba(22,38,33,0.58)" stroke="rgba(255,233,194,0.42)" stroke-width="1.2"/>
        <path d="M 22 72 A 40 40 0 1 1 98 72" fill="none" stroke="url(#extreme-beacon-grad)" stroke-width="5" stroke-linecap="round" pathLength="100" stroke-dasharray="18 2"/>
        <path class="extreme-beacon-needle" d="M58 62 L60 26 L62 62 Z" fill="#fffdf7"/>
        <circle cx="60" cy="62" r="5.5" fill="#ffd782" stroke="#fffdf7" stroke-width="1.5"/>
      </svg>
    </span>
    <span class="extreme-beacon-tag">
      <span class="extreme-beacon-kicker">Aventura Extrema</span>
      <span class="extreme-beacon-title">Activar Medidor de Adrenalina</span>
    </span>
  `;

  // Floating HUD overlay (pointer-events: none on backdrop so 360° drag stays live)
  const overlay = document.createElement('div');
  overlay.className = 'extreme-overlay';
  overlay.hidden = true;
  overlay.innerHTML = `
    <header class="extreme-hud-header">
      <div class="extreme-hud-title">
        <span class="extreme-hud-eyebrow">Puente de la Cascada · Medidor de Adrenalina</span>
        <p class="extreme-hud-desc">${EXTREME_QUESTION}</p>
      </div>
      <button type="button" class="extreme-voice-icon" aria-label="Escuchar a Gaia" title="Escuchar a Gaia">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M11 5 6 9H3v6h3l5 4V5Z"/>
          <path d="M15.5 8.5a5 5 0 0 1 0 7"/>
          <path d="M18.5 5.5a9 9 0 0 1 0 13"/>
        </svg>
      </button>
      <button type="button" class="extreme-close-icon" aria-label="Plegar medidor de adrenalina" title="Plegar experiencia">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12"/>
        </svg>
      </button>
    </header>

    <div class="extreme-level-banner" aria-live="polite">
      <span class="extreme-level-pill"></span>
    </div>

    <aside class="extreme-adventures-panel" aria-label="Experiencias por nivel">
      <div class="extreme-panel-head">
        <span class="extreme-panel-code"></span>
        <h3>Elige tu aventura</h3>
      </div>
      <div class="extreme-cards"></div>
    </aside>

    <section class="extreme-meter-panel" aria-label="Medidor de adrenalina">
      <svg class="extreme-gauge-svg" viewBox="0 0 260 153" aria-hidden="true">
        <defs>
          <linearGradient id="extreme-gauge-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#8ecbff"/>
            <stop offset="28%" stop-color="#7de8dc"/>
            <stop offset="52%" stop-color="#ffd782"/>
            <stop offset="76%" stop-color="#ff9c5c"/>
            <stop offset="100%" stop-color="#ff675c"/>
          </linearGradient>
          <path id="extreme-gauge-arc" d="M 15 134 A115 115 0 0 1 245 134"/>
        </defs>
        <text class="extreme-gauge-title" font-size="9.5" letter-spacing="2.2">
          <textPath href="#extreme-gauge-arc" startOffset="50%" text-anchor="middle">MEDIDOR DE ADRENALINA</textPath>
        </text>
        <path d="M26 134 A104 104 0 0 1 234 134" stroke="url(#extreme-gauge-grad)" stroke-width="7.5" fill="none" pathLength="100" stroke-dasharray="19 1"/>
        <g>${buildGaugeTicks()}</g>
        <path class="extreme-needle" d="M127.5 134 L130 44 L132.5 134Z" fill="#fff1d7"/>
        <circle class="extreme-needle-hub" cx="130" cy="134" r="6.5" stroke="#fff1d7" stroke-width="1.5"/>
      </svg>
      <div class="extreme-meter-readout">
        <strong class="extreme-meter-code"></strong>
        <span class="extreme-meter-name"></span>
      </div>
      <div class="extreme-meter-actions">
        <button type="button" class="extreme-heartbeat-btn" aria-pressed="false">
          <span class="extreme-pulse-dot" aria-hidden="true"></span>
          <span class="extreme-heartbeat-label">Latidos · off</span>
        </button>
      </div>
    </section>
  `;

  // Detail modal <dialog> emerging directly from Gaia's orb (#gaia-float)
  const detailDialog = document.createElement('dialog');
  detailDialog.className = 'extreme-detail-dialog';
  detailDialog.innerHTML = `
    <div class="extreme-detail-body">
      <div class="extreme-detail-media" role="img" aria-label="Ilustración de la experiencia"></div>
      <article class="extreme-detail-copy">
        <span class="extreme-detail-badge"></span>
        <h2 class="extreme-detail-title"></h2>
        <p class="extreme-detail-desc"></p>
        <button type="button" class="extreme-reveal-btn" aria-expanded="false">
          <span>Ver los tres destinos más increíbles del mundo</span>
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m5 7.5 5 5 5-5"/>
          </svg>
        </button>
      </article>
      <div class="extreme-detail-places" hidden></div>
    </div>
    <button type="button" class="extreme-dialog-close" aria-label="Cerrar detalle">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <path d="M18 6 6 18M6 6l12 12"/>
      </svg>
    </button>
  `;

  tourRoot.append(stepsLayer, beaconBtn, overlay, detailDialog);

  const levelPillEl = overlay.querySelector<HTMLElement>('.extreme-level-pill')!;
  const panelCodeEl = overlay.querySelector<HTMLElement>('.extreme-panel-code')!;
  const cardsEl = overlay.querySelector<HTMLElement>('.extreme-cards')!;
  const needleEl = overlay.querySelector<SVGPathElement>('.extreme-needle')!;
  const meterCodeEl = overlay.querySelector<HTMLElement>('.extreme-meter-code')!;
  const meterNameEl = overlay.querySelector<HTMLElement>('.extreme-meter-name')!;
  const heartbeatBtn = overlay.querySelector<HTMLButtonElement>('.extreme-heartbeat-btn')!;
  const heartbeatLabel = overlay.querySelector<HTMLElement>('.extreme-heartbeat-label')!;
  const voiceBtn = overlay.querySelector<HTMLButtonElement>('.extreme-voice-icon')!;
  const closeBtn = overlay.querySelector<HTMLButtonElement>('.extreme-close-icon')!;

  const detailMediaEl = detailDialog.querySelector<HTMLElement>('.extreme-detail-media')!;
  const detailBadgeEl = detailDialog.querySelector<HTMLElement>('.extreme-detail-badge')!;
  const detailTitleEl = detailDialog.querySelector<HTMLElement>('.extreme-detail-title')!;
  const detailDescEl = detailDialog.querySelector<HTMLElement>('.extreme-detail-desc')!;
  const revealBtn = detailDialog.querySelector<HTMLButtonElement>('.extreme-reveal-btn')!;
  const revealLabel = revealBtn.querySelector<HTMLSpanElement>('span')!;
  const placesEl = detailDialog.querySelector<HTMLElement>('.extreme-detail-places')!;
  const dialogCloseBtn = detailDialog.querySelector<HTMLButtonElement>('.extreme-dialog-close')!;

  function getGaiaOriginOffset(): { dx: number; dy: number } {
    const gaiaEl =
      tourRoot.querySelector<HTMLElement>('#gaia-float .gaia-orb') ??
      tourRoot.querySelector<HTMLElement>('#gaia-float');
    const dialogRect = detailDialog.getBoundingClientRect();
    if (!gaiaEl || !dialogRect.width || !dialogRect.height) {
      return { dx: 0, dy: -160 };
    }
    const gaiaRect = gaiaEl.getBoundingClientRect();
    return {
      dx: gaiaRect.left + gaiaRect.width / 2 - (dialogRect.left + dialogRect.width / 2),
      dy: gaiaRect.top + gaiaRect.height / 2 - (dialogRect.top + dialogRect.height / 2),
    };
  }

  function animateDialogFromGaia() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const { dx, dy } = getGaiaOriginOffset();
    detailDialog.animate(
      [
        {
          transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(0.08)`,
          opacity: 0,
          borderRadius: '999px',
        },
        {
          transform: 'translate3d(0, 0, 0) scale(1)',
          opacity: 1,
          borderRadius: '24px',
        },
      ],
      {
        duration: 420,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'none',
      },
    );
  }

  function closeDetailDialog(immediate = false) {
    if (!detailDialog.open || dialogClosing) return;
    onStopVoice?.();
    if (immediate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      detailDialog.close();
      return;
    }
    dialogClosing = true;
    const { dx, dy } = getGaiaOriginOffset();
    const anim = detailDialog.animate(
      [
        {
          transform: 'translate3d(0, 0, 0) scale(1)',
          opacity: 1,
          borderRadius: '24px',
        },
        {
          transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(0.08)`,
          opacity: 0,
          borderRadius: '999px',
        },
      ],
      {
        duration: 280,
        easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
        fill: 'forwards',
      },
    );
    anim.onfinish = () => {
      anim.cancel();
      dialogClosing = false;
      if (detailDialog.open) detailDialog.close();
    };
  }

  function setDestinationsExpanded(expanded: boolean) {
    placesEl.hidden = !expanded;
    revealBtn.setAttribute('aria-expanded', String(expanded));
    revealLabel.textContent = expanded
      ? 'Ocultar destinos recomendados'
      : 'Ver los tres destinos más increíbles del mundo';
  }

  function showSportDetail(sportIndex: number) {
    const sport = EXTREME_SPORTS[sportIndex];
    const level = EXTREME_LEVELS[sport?.levelIndex ?? activeLevel];
    if (!sport || !level) return;

    detailDialog.style.setProperty('--extreme-tone', level.tone);
    detailMediaEl.style.backgroundImage = `url('${EXTREME_MOSAIC_URL}')`;
    detailMediaEl.style.backgroundPosition = getMosaicPosition(sport.index);
    detailMediaEl.setAttribute('aria-label', sport.name);
    detailBadgeEl.textContent = `${level.code} · ${level.name.toUpperCase()}`;
    detailTitleEl.textContent = sport.name;
    detailDescEl.textContent = sport.description;
    placesEl.innerHTML = sport.destinations
      .map(
        (dest, idx) => `
          <div class="extreme-place-card">
            <small>DESTINO 0${idx + 1}</small>
            <strong>${dest.city}</strong>
            <span>${dest.country}</span>
          </div>
        `,
      )
      .join('');
    setDestinationsExpanded(false);
    stopSpeech();
    onPlayVoice?.(getExtremeSportAudio(sport.index));
    if (!detailDialog.open) {
      detailDialog.showModal();
      animateDialogFromGaia();
    }
  }

  function selectLevel(index: number, sweepNeedle = false) {
    const level = EXTREME_LEVELS[index];
    if (!level) return;
    activeLevel = index;
    overlay.style.setProperty('--extreme-tone', level.tone);
    stepsLayer.style.setProperty('--extreme-tone', level.tone);
    levelPillEl.textContent = `${level.code} · ${level.name}`;
    panelCodeEl.textContent = level.code;
    meterCodeEl.textContent = level.code;
    meterNameEl.textContent = level.name;

    const targetAngle = index * 36 - 72;
    if (sweepNeedle) {
      needleEl.style.transition = 'none';
      needleEl.style.transform = 'rotate(-90deg)';
      requestAnimationFrame(() => {
        needleEl.style.transition = '';
        needleEl.style.transform = `rotate(${targetAngle}deg)`;
      });
    } else {
      needleEl.style.transform = `rotate(${targetAngle}deg)`;
    }

    stepButtons.forEach((btn, idx) => {
      const active = idx === index;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    cardsEl.replaceChildren();
    const levelSports = EXTREME_SPORTS.filter((s) => s.levelIndex === index);
    levelSports.forEach((sport, idx) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'extreme-sport-card';
      card.style.setProperty('--card-delay', `${160 + idx * 65}ms`);
      card.innerHTML = `
        <span class="extreme-sport-thumb" style="background-image:url('${EXTREME_MOSAIC_URL}');background-position:${getMosaicPosition(sport.index)}" aria-hidden="true"></span>
        <span class="extreme-sport-name">${sport.name}</span>
        <span class="extreme-sport-chevron" aria-hidden="true">›</span>
      `;
      card.addEventListener('click', () => showSportDetail(sport.index));
      cardsEl.append(card);
    });
  }

  function stopHeartbeat() {
    heartbeatOn = false;
    if (heartbeatTimer !== null) {
      window.clearTimeout(heartbeatTimer);
      heartbeatTimer = null;
    }
    heartbeatBtn.classList.remove('active');
    heartbeatBtn.setAttribute('aria-pressed', 'false');
    heartbeatLabel.textContent = 'Latidos · off';
  }

  function pulseHeartbeat() {
    if (!heartbeatOn || !heartbeatCtx) return;
    if (!document.hidden && !detailDialog.open && opened) {
      for (const delay of [0, 0.16]) {
        const t = heartbeatCtx.currentTime + delay;
        const osc = heartbeatCtx.createOscillator();
        const gain = heartbeatCtx.createGain();
        osc.frequency.setValueAtTime(102, t);
        osc.frequency.exponentialRampToValueAtTime(44, t + 0.14);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(delay ? 0.07 : 0.13, t + 0.016);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        osc.connect(gain).connect(heartbeatCtx.destination);
        osc.start(t);
        osc.stop(t + 0.2);
      }
    }
    const bpm = EXTREME_LEVELS[activeLevel]?.bpm ?? 90;
    heartbeatTimer = window.setTimeout(pulseHeartbeat, 60000 / bpm);
  }

  function toggleHeartbeat() {
    if (heartbeatOn) {
      stopHeartbeat();
      return;
    }
    const AudioCtor = window.AudioContext;
    if (!AudioCtor) return;
    heartbeatCtx = heartbeatCtx ?? new AudioCtor();
    void heartbeatCtx.resume();
    heartbeatOn = true;
    heartbeatBtn.classList.add('active');
    heartbeatBtn.setAttribute('aria-pressed', 'true');
    heartbeatLabel.textContent = 'Latidos · on';
    pulseHeartbeat();
  }

  function stopSpeech() {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  function speakCurrentLevel() {
    onStopVoice?.();
    if (!('speechSynthesis' in window)) return;
    const level = EXTREME_LEVELS[activeLevel];
    if (!level) return;
    const names = EXTREME_SPORTS.filter((s) => s.levelIndex === activeLevel)
      .map((s) => s.name)
      .join('. ');
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      `${EXTREME_QUESTION} Nivel ${level.index + 1}. ${level.name}. ${names}.`,
    );
    utterance.lang = 'es-CO';
    window.speechSynthesis.speak(utterance);
  }

  function updateBridgeProjections() {
    const inBridge = currentSceneId === EXTREME_BRIDGE_SCENE_ID && !transitioning;
    if (!inBridge) {
      stepsLayer.hidden = true;
      beaconBtn.hidden = true;
      return;
    }

    stepsLayer.hidden = false;
    stepsLayer.classList.toggle('hud-open', opened);

    const cam = panorama.getCameraState();
    EXTREME_LEVELS.forEach((level, idx) => {
      const btn = stepButtons[idx];
      const proj = projectSphericalCorners(level.corners, STEP_W, STEP_H, cam);
      if (proj.visible) {
        btn.hidden = false;
        btn.style.transform = proj.matrix3d;
      } else {
        btn.hidden = true;
      }
    });

    if (opened) {
      beaconBtn.hidden = true;
      return;
    }

    const triggerProj = panorama.projectPosition(EXTREME_TRIGGER_POSITION);
    if (triggerProj && !triggerProj.isEdge) {
      beaconBtn.hidden = false;
      beaconBtn.style.transform = `translate3d(${triggerProj.targetX.toFixed(1)}px, ${triggerProj.targetY.toFixed(1)}px, 0) translate(-50%, -100%)`;
    } else {
      beaconBtn.hidden = true;
    }
  }

  function open() {
    if (opened || currentSceneId !== EXTREME_BRIDGE_SCENE_ID || transitioning) return;
    if (closeTimer !== null) {
      window.clearTimeout(closeTimer);
      closeTimer = null;
    }
    onBeforeOpen?.();
    opened = true;
    tourRoot.dataset.extremeOpen = 'true';
    beaconBtn.hidden = true;
    overlay.hidden = false;
    overlay.classList.remove('open');
    selectLevel(activeLevel, true);
    updateBridgeProjections();
    void panorama.focusAt(EXTREME_FOCUS_POSITION, 58).catch(() => {});
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (opened) overlay.classList.add('open');
      });
    });
    onOpenChange?.(true);
  }

  function close(immediate = false) {
    if (!opened) return;
    opened = false;
    stepLocked = false;
    stopHeartbeat();
    stopSpeech();
    onStopVoice?.();
    closeDetailDialog(true);
    delete tourRoot.dataset.extremeOpen;
    overlay.classList.remove('open');
    updateBridgeProjections();

    if (closeTimer !== null) {
      window.clearTimeout(closeTimer);
      closeTimer = null;
    }
    if (immediate) {
      overlay.hidden = true;
    } else {
      closeTimer = window.setTimeout(() => {
        closeTimer = null;
        if (!opened) overlay.hidden = true;
      }, 360);
    }
    onOpenChange?.(false);
  }

  beaconBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    open();
  });
  closeBtn.addEventListener('click', () => close());
  voiceBtn.addEventListener('click', speakCurrentLevel);
  heartbeatBtn.addEventListener('click', toggleHeartbeat);
  revealBtn.addEventListener('click', () => setDestinationsExpanded(placesEl.hidden));
  dialogCloseBtn.addEventListener('click', () => closeDetailDialog());
  detailDialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeDetailDialog();
  });
  detailDialog.addEventListener('click', (event) => {
    if (event.target === detailDialog) closeDetailDialog();
  });

  const onKeyDown = (event: KeyboardEvent) => {
    if (!opened) return;
    if (event.key === 'Escape' && !detailDialog.open) {
      event.preventDefault();
      close();
      return;
    }
    if (!detailDialog.open && /^[1-5]$/.test(event.key)) {
      selectLevel(Number(event.key) - 1);
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const offRender = panorama.onRender(updateBridgeProjections);
  selectLevel(activeLevel);

  return {
    setScene(sceneId: SceneId) {
      currentSceneId = sceneId;
      if (sceneId !== EXTREME_BRIDGE_SCENE_ID && opened) {
        close(true);
      }
      updateBridgeProjections();
    },
    setTransitioning(active: boolean) {
      transitioning = active;
      if (active && opened) close(true);
      updateBridgeProjections();
    },
    open,
    close: () => close(),
    isOpen: () => opened,
    dispose() {
      close(true);
      offRender();
      window.removeEventListener('keydown', onKeyDown);
      if (heartbeatCtx) {
        void heartbeatCtx.close().catch(() => {});
        heartbeatCtx = null;
      }
      stepsLayer.remove();
      beaconBtn.remove();
      overlay.remove();
      detailDialog.remove();
    },
  };
}
