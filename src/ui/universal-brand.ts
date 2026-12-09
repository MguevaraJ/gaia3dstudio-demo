import type { ExperienceConfig, Scene } from '../tour/manifest';
import universalLogoUrl from '../assets/universal-logo.svg';

export const UNIVERSAL_MINI_U_SVG = `<svg class="uni-brand-svg" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
  <path d="M7 14C7 8.8 10.5 6 16 6C21.5 6 25 8.8 25 14V34.5C25 43.2 30.8 46.8 39.2 45.8C43.8 45.2 47.8 43.5 51 41.2Q52.8 42.2 52.2 44C47.6 52.8 39.4 58 29 58C15.6 58 7 49.4 7 35.5Z" fill="#2962ff"/>
  <rect x="39" y="6" width="18" height="31" rx="7.5" fill="#ff4b3e"/>
</svg>`;

export function resolveUniversalZoneName(experience: ExperienceConfig, scene: Scene): string {
  return experience.categories?.find((cat) => cat.sceneIds.includes(scene.id))?.name ?? scene.name;
}

export interface AgentDomElements {
  brandEl: HTMLElement;
  locationHud: HTMLElement;
  orbitBtn: HTMLButtonElement;
  avatarHeart: SVGElement;
  avatarUni: SVGElement;
  captionLabel: HTMLElement;
  panel: HTMLElement;
  tabsList: HTMLElement;
  chatTab: HTMLButtonElement;
  chatTabSuffix: HTMLElement;
  chatMessages: HTMLElement;
  chatForm: HTMLFormElement;
  chatIntroAuthor: HTMLElement;
  chatIntroBody: HTMLElement;
  chatSuggestContext: HTMLButtonElement;
  questionLabel: HTMLElement;
}

export function syncExperienceAgentDom(experience: ExperienceConfig, dom: AgentDomElements) {
  const isUni = experience.avatar === 'universal-u';
  const agent = experience.agentName;

  dom.brandEl.innerHTML = isUni
    ? `<img class="uni-brand-logo" src="${universalLogoUrl}" alt="${experience.name} Centro de Idiomas">`
    : `<span class="brand-icon" aria-hidden="true">${experience.brandText.charAt(0)}</span> ${experience.brandText} <small>${experience.brandSubtext}</small>`;
  dom.brandEl.setAttribute('aria-label', experience.name);
  dom.locationHud.hidden = !isUni;

  dom.avatarHeart.toggleAttribute('hidden', isUni);
  dom.avatarUni.toggleAttribute('hidden', !isUni);

  dom.orbitBtn.setAttribute('aria-label', `Menú de ${agent}`);
  dom.captionLabel.textContent = `Preguntar a ${agent}`;
  dom.panel.setAttribute('aria-label', `Menú de ${agent}`);
  dom.tabsList.setAttribute('aria-label', `Opciones de ${agent}`);
  dom.chatTab.setAttribute('aria-label', `Chat con ${agent}`);
  dom.chatTabSuffix.textContent = ` con ${agent}`;
  dom.chatMessages.hidden = isUni;
  dom.chatForm.hidden = isUni;
  dom.chatMessages.setAttribute('aria-label', `Conversación con ${agent}`);
  dom.chatIntroAuthor.textContent = `${agent}: `;
  dom.chatIntroBody.textContent =
    'En este chat de demostración puedes preguntar por el lugar, sus puntos de interés o adónde ir.';
  dom.chatSuggestContext.textContent = '¿Qué productos hay?';
  dom.questionLabel.textContent = `Tu pregunta para ${agent}`;
}
