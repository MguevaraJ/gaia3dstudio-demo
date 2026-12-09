import gaiaPreviewUrl from '../../docs/concepts/area-completa.jpeg';
import type { ExperienceId } from '../tour/manifest';
import { panoramaPath } from '../viewer/panorama';
import './experience-menu.css';

export interface ExperienceMenuOptions {
  container: HTMLElement;
  onSelect: (id: ExperienceId) => void;
  initialPortal?: 'universal';
}

interface ExperienceCardData {
  id: ExperienceId;
  badge: string;
  title: string;
  subtitle: string;
  meta: string;
  previewSrc: string;
  accent: 'gaia' | 'universal';
}

const EXPERIENCES: ExperienceCardData[] = [
  {
    id: 'gaia',
    badge: 'Experiencia Interactiva',
    title: 'Gaia World',
    subtitle: 'Santuario inmersivo con guía virtual, productos 3D, autopago y presentación.',
    meta: '3 escenas · 360° HD',
    previewSrc: gaiaPreviewUrl,
    accent: 'gaia',
  },
  {
    id: 'universal',
    badge: 'Nuevo Recorrido',
    title: 'Universal',
    subtitle: 'Explora el complejo completo con navegación libre entre todas sus escenas conectadas.',
    meta: '45 escenas · 360° conectado',
    previewSrc: `${panoramaPath('escena-2_1')}/preview.jpg`,
    accent: 'universal',
  },
];

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function createExperienceMenu({ container, onSelect, initialPortal }: ExperienceMenuOptions) {
  let selected = initialPortal === 'universal';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (initialPortal === 'universal') {
    container.dataset.portal = 'universal';
  } else {
    delete container.dataset.portal;
    container.setAttribute('aria-label', 'Seleccionar experiencia');
  }

  const cardsMarkup = initialPortal === 'universal'
    ? ''
    : `
    <div class="exp-menu-content">
      <header class="exp-menu-header">
        <p class="exp-menu-eyebrow">Experiencias Inmersivas 360°</p>
        <h1 class="exp-menu-title">Elige tu recorrido</h1>
        <p class="exp-menu-lead">Selecciona el entorno que deseas explorar.</p>
      </header>
      <div class="exp-menu-grid" role="list">
        ${EXPERIENCES.map((exp) => `
          <button
            type="button"
            class="exp-card exp-card--${exp.accent}"
            data-experience="${exp.id}"
            role="listitem"
          >
            <img class="exp-card-bg" src="${exp.previewSrc}" alt="" decoding="async" />
            <span class="exp-card-scrim" aria-hidden="true"></span>
            <span class="exp-card-body">
              <span class="exp-card-badge">${exp.badge}</span>
              <strong class="exp-card-title">${exp.title}</strong>
              <span class="exp-card-subtitle">${exp.subtitle}</span>
              <span class="exp-card-footer">
                <span class="exp-card-meta">${exp.meta}</span>
                <span class="exp-card-cta">Ingresar <span aria-hidden="true">→</span></span>
              </span>
            </span>
          </button>
        `).join('')}
      </div>
    </div>`;

  container.innerHTML = `
    <div class="exp-menu-backdrop" aria-hidden="true"></div>${cardsMarkup}
    <div class="exp-uni-portal" aria-hidden="true"${initialPortal === 'universal' ? '' : ' hidden'}>
      <div class="exp-uni-portal-stage">
        <span class="exp-uni-ring exp-uni-ring--cyan"></span>
        <span class="exp-uni-ring exp-uni-ring--coral"></span>
        <span class="exp-uni-glow"></span>
        <svg class="exp-uni-emblem" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" focusable="false">
          <defs>
            <linearGradient id="exp-uni-blue" x1="14%" y1="4%" x2="84%" y2="96%">
              <stop offset="0" stop-color="#8ec5ff"/>
              <stop offset=".4" stop-color="#2558f0"/>
              <stop offset="1" stop-color="#0f2585"/>
            </linearGradient>
            <linearGradient id="exp-uni-red" x1="18%" y1="4%" x2="86%" y2="96%">
              <stop offset="0" stop-color="#ffb199"/>
              <stop offset=".44" stop-color="#f64136"/>
              <stop offset="1" stop-color="#c41923"/>
            </linearGradient>
          </defs>
          <path class="exp-uni-stem" d="M7 14C7 8.8 10.5 6 16 6C21.5 6 25 8.8 25 14V34.5C25 43.2 30.8 46.8 39.2 45.8C43.8 45.2 47.8 43.5 51 41.2Q52.8 42.2 52.2 44C47.6 52.8 39.4 58 29 58C15.6 58 7 49.4 7 35.5Z" fill="url(#exp-uni-blue)"/>
          <path class="exp-uni-stem-sheen" d="M9.6 34.5V14.2C9.6 10.4 12.1 8.4 16 8.4C18.5 8.4 20.6 9.2 21.8 10.8" fill="none" stroke="#e6f6ff" stroke-width="1.8" stroke-linecap="round" stroke-opacity=".68"/>
          <g class="exp-uni-pill">
            <rect x="39" y="6" width="18" height="31" rx="7.5" fill="url(#exp-uni-red)"/>
            <path d="M42 27V13.5C42 10.6 44.2 8.6 47.4 8.6" fill="none" stroke="#fff0eb" stroke-width="1.8" stroke-linecap="round" stroke-opacity=".7"/>
          </g>
        </svg>
      </div>
      <div class="exp-uni-portal-copy">
        <strong class="exp-uni-portal-brand">Universal</strong>
        <span class="exp-uni-portal-sub">IDIOMAS · RECORRIDO 360°</span>
        <span class="exp-uni-portal-bar"><span></span></span>
      </div>
    </div>
  `;

  const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('.exp-card'));
  const portalEl = container.querySelector<HTMLElement>('.exp-uni-portal')!;

  const handleClick = (event: Event) => {
    if (selected) return;
    const card = (event.target as Element).closest<HTMLButtonElement>('.exp-card');
    const id = card?.dataset.experience as ExperienceId | undefined;
    if (!card || !id) return;
    selected = true;
    for (const btn of buttons) btn.disabled = true;
    card.dataset.selected = 'true';
    onSelect(id);
  };

  container.addEventListener('click', handleClick);

  function dismiss() {
    container.removeEventListener('click', handleClick);
    container.remove();
  }

  return {
    dismiss,
    async playGaiaExit() {
      container.dataset.closing = 'true';
      await wait(reducedMotion.matches ? 120 : 380);
      dismiss();
    },
    async playUniversalPortal(sceneReady: Promise<unknown>) {
      portalEl.hidden = false;
      container.dataset.portal = 'universal';
      const safeReady = sceneReady.catch(() => undefined);
      if (reducedMotion.matches) {
        await Promise.all([safeReady, wait(280)]);
        container.dataset.closing = 'true';
        await wait(220);
        dismiss();
        return;
      }
      await Promise.all([safeReady, wait(960)]);
      container.dataset.portal = 'universal-reveal';
      await wait(560);
      dismiss();
    },
  };
}
