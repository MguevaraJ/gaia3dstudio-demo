import './agent-welcome.css';
import { UNIVERSAL_MINI_U_SVG } from './universal-brand';

export interface AgentWelcomeOptions {
  panel: HTMLElement;
  getVisitorName: () => string;
  onComplete: (visitorName: string) => void;
}

export interface AgentWelcomeController {
  setExperience(config: { agentName: string; isUniversal: boolean; worldName: string }): void;
  shouldPrompt(): boolean;
  isShowing(): boolean;
  show(): void;
  hide(): void;
  focusInput(): void;
}

const HEART_MINI_SVG = `<svg viewBox="0 0 20 19" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M10 18C8 16 0 11 0 6C0 1 6 -1 10 4C14 -1 20 1 20 6C20 11 12 16 10 18Z" fill="currentColor"/></svg>`;

export function createAgentWelcomeController({
  panel,
  getVisitorName,
  onComplete,
}: AgentWelcomeOptions): AgentWelcomeController {
  let dismissed = false;

  const section = document.createElement('section');
  section.className = 'agent-welcome';
  section.hidden = true;
  section.setAttribute('aria-labelledby', 'agent-welcome-title');

  const avatar = document.createElement('div');
  avatar.className = 'agent-welcome-avatar';
  avatar.innerHTML = UNIVERSAL_MINI_U_SVG;

  const copy = document.createElement('div');
  copy.className = 'agent-welcome-copy';

  const kicker = document.createElement('p');
  kicker.className = 'overline';
  kicker.textContent = 'Bienvenida · Guía Virtual';

  const heading = document.createElement('h2');
  heading.id = 'agent-welcome-title';
  heading.className = 'agent-welcome-title';
  heading.textContent = '¡Hola! Soy Uni';

  const body = document.createElement('p');
  body.className = 'agent-welcome-body';
  body.textContent =
    'Te acompañaré durante todo el recorrido 360° de Universal. Antes de comenzar, ¿cómo te llamas?';

  copy.append(kicker, heading, body);

  const form = document.createElement('form');
  form.className = 'agent-welcome-form';
  form.noValidate = true;

  const label = document.createElement('label');
  label.htmlFor = 'agent-welcome-name';
  label.className = 'sr-only';
  label.textContent = 'Tu nombre';

  const input = document.createElement('input');
  input.id = 'agent-welcome-name';
  input.className = 'agent-welcome-input';
  input.type = 'text';
  input.maxLength = 40;
  input.autocomplete = 'given-name';
  input.placeholder = 'Escribe tu nombre…';

  const submitBtn = document.createElement('button');
  submitBtn.type = 'submit';
  submitBtn.className = 'agent-welcome-submit';
  submitBtn.textContent = '¡Mucho gusto! Continuar →';

  const skipBtn = document.createElement('button');
  skipBtn.type = 'button';
  skipBtn.className = 'agent-welcome-skip';
  skipBtn.textContent = 'Continuar sin nombre';

  form.append(label, input, submitBtn, skipBtn);
  section.append(avatar, copy, form);
  panel.prepend(section);

  function hide() {
    delete panel.dataset.welcome;
    section.hidden = true;
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const cleaned = input.value.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      input.focus();
      return;
    }
    dismissed = true;
    hide();
    onComplete(cleaned);
  });

  skipBtn.addEventListener('click', () => {
    dismissed = true;
    hide();
    onComplete('');
  });

  return {
    setExperience({ agentName, isUniversal, worldName }) {
      avatar.innerHTML = isUniversal ? UNIVERSAL_MINI_U_SVG : HEART_MINI_SVG;
      heading.textContent = `¡Hola! Soy ${agentName}`;
      body.textContent = `Te acompañaré durante todo el recorrido 360° de ${worldName}. Antes de comenzar, ¿cómo te llamas?`;
    },
    shouldPrompt() {
      return !dismissed && !getVisitorName().trim();
    },
    isShowing() {
      return panel.dataset.welcome === 'true' && !section.hidden;
    },
    show() {
      input.value = getVisitorName();
      panel.dataset.welcome = 'true';
      section.hidden = false;
    },
    hide,
    focusInput() {
      input.focus({ preventScroll: true });
    },
  };
}
