import { UNIVERSAL_MINI_U_SVG } from '../ui/universal-brand';
import {
  UNI_QA_CATEGORIES,
  UNI_QA_ITEMS,
  type UniQaCategoryId,
  type UniQaContext,
  type UniQaItem,
} from './uni-qa-data';

interface RenderedQaCard {
  item: UniQaItem;
  card: HTMLElement;
  trigger: HTMLButtonElement;
  answerPanel: HTMLElement;
  authorLabel: HTMLSpanElement;
  answerText: HTMLParagraphElement;
}

export interface UniQaController {
  setActive(enabled: boolean): void;
  syncContext(ctx: UniQaContext): void;
}

const CHEVRON_SVG = `<svg class="uni-qa-chevron" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m5 7.5 5 5 5-5"/></svg>`;

export function createUniQaController(container: HTMLElement): UniQaController {
  let activeCategory: UniQaCategoryId = 'all';
  let openItemId: string | null = UNI_QA_ITEMS[0]?.id ?? null;
  let lastContext: UniQaContext | null = null;

  const hero = document.createElement('header');
  hero.className = 'uni-qa-hero';

  const avatar = document.createElement('div');
  avatar.className = 'uni-qa-avatar';
  avatar.innerHTML = UNIVERSAL_MINI_U_SVG;

  const heroCopy = document.createElement('div');
  heroCopy.className = 'uni-qa-hero-copy';

  const overline = document.createElement('p');
  overline.className = 'overline uni-qa-overline';
  overline.textContent = 'Preguntas frecuentes · Uni';

  const greetingEl = document.createElement('p');
  greetingEl.className = 'uni-qa-greeting';
  greetingEl.textContent = 'Elige una pregunta para recibir la respuesta de Uni.';

  const locationChip = document.createElement('p');
  locationChip.className = 'uni-qa-location';

  heroCopy.append(overline, greetingEl, locationChip);
  hero.append(avatar, heroCopy);

  const filterBar = document.createElement('div');
  filterBar.className = 'uni-qa-filters';
  filterBar.setAttribute('role', 'group');
  filterBar.setAttribute('aria-label', 'Filtrar preguntas por tema');

  const filterButtons = new Map<UniQaCategoryId, HTMLButtonElement>();
  for (const cat of UNI_QA_CATEGORIES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'uni-qa-filter';
    btn.textContent = cat.label;
    btn.setAttribute('aria-pressed', String(cat.id === activeCategory));
    btn.addEventListener('click', () => selectCategory(cat.id));
    filterButtons.set(cat.id, btn);
    filterBar.append(btn);
  }

  const list = document.createElement('div');
  list.className = 'uni-qa-list';
  list.setAttribute('role', 'region');
  list.setAttribute('aria-label', 'Preguntas y respuestas de Uni');

  const cards: RenderedQaCard[] = UNI_QA_ITEMS.map((item) => {
    const card = document.createElement('article');
    card.className = 'uni-qa-card';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'uni-qa-question';
    const panelId = `uni-qa-panel-${item.id}`;
    trigger.setAttribute('aria-controls', panelId);

    const tag = document.createElement('span');
    tag.className = 'uni-qa-q-tag';
    tag.textContent = item.tag;

    const qText = document.createElement('span');
    qText.className = 'uni-qa-q-text';
    qText.textContent = item.question;

    trigger.append(tag, qText);
    trigger.insertAdjacentHTML('beforeend', CHEVRON_SVG);

    const answerPanel = document.createElement('div');
    answerPanel.id = panelId;
    answerPanel.className = 'uni-qa-answer-wrap';

    const answerInner = document.createElement('div');
    answerInner.className = 'uni-qa-answer-inner';

    const answerBox = document.createElement('div');
    answerBox.className = 'uni-qa-answer';

    const author = document.createElement('span');
    author.className = 'uni-qa-author';
    author.innerHTML = UNIVERSAL_MINI_U_SVG;
    const authorLabel = document.createElement('span');
    authorLabel.textContent = 'Uni responde';
    author.append(authorLabel);

    const answerText = document.createElement('p');
    answerText.className = 'uni-qa-answer-text';
    if (typeof item.answer === 'string') {
      answerText.textContent = item.answer;
    }

    answerBox.append(author, answerText);
    answerInner.append(answerBox);
    answerPanel.append(answerInner);
    card.append(trigger, answerPanel);

    trigger.addEventListener('click', () => {
      openItemId = openItemId === item.id ? null : item.id;
      syncExpansion(item.id);
    });

    list.append(card);
    return { item, card, trigger, answerPanel, authorLabel, answerText };
  });

  container.replaceChildren(hero, filterBar, list);

  function syncExpansion(scrollTargetId?: string) {
    for (const entry of cards) {
      const visible = activeCategory === 'all' || entry.item.categoryId === activeCategory;
      entry.card.hidden = !visible;
      const isOpen = visible && entry.item.id === openItemId;
      entry.card.dataset.open = String(isOpen);
      entry.trigger.setAttribute('aria-expanded', String(isOpen));
      entry.answerPanel.inert = !isOpen;

      if (scrollTargetId === entry.item.id && isOpen) {
        window.requestAnimationFrame(() => {
          entry.card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        });
      }
    }
  }

  function selectCategory(categoryId: UniQaCategoryId) {
    activeCategory = categoryId;
    for (const [id, btn] of filterButtons) {
      btn.setAttribute('aria-pressed', String(id === categoryId));
    }
    const matching = cards.filter(
      ({ item }) => categoryId === 'all' || item.categoryId === categoryId,
    );
    if (!matching.some(({ item }) => item.id === openItemId)) {
      openItemId = matching[0]?.item.id ?? null;
    }
    list.scrollTop = 0;
    syncExpansion();
  }

  syncExpansion();

  return {
    setActive(enabled) {
      container.hidden = !enabled;
    },
    syncContext(ctx) {
      lastContext = ctx;
      const name = ctx.visitorName.trim();
      greetingEl.textContent = name
        ? `¡Hola, ${name}! Toca cualquier consulta y te respondo al instante.`
        : '¡Hola! Toca una consulta para ver la respuesta al instante.';
      locationChip.textContent = `Ubicación actual: ${ctx.scene.name}`;

      for (const entry of cards) {
        entry.authorLabel.textContent = name ? `Uni responde a ${name}` : 'Uni responde';
        if (typeof entry.item.answer === 'function') {
          entry.answerText.textContent = entry.item.answer(lastContext);
        }
      }
    },
  };
}
