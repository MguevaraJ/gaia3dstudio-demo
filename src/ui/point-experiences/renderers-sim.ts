import type {
  HarvestGameExperience,
  ProcessFlowExperience,
} from '../../tour/point-experiences';
import { getIllustrationMarkup } from './coffee-illustrations';
import {
  createPlates,
  setActivePlate,
  type ExperienceInstance,
  type ExperienceRendererCallbacks,
} from './renderers-basic';

export function renderHarvestGameExperience(
  host: HTMLElement,
  exp: HarvestGameExperience,
  callbacks: ExperienceRendererCallbacks,
): ExperienceInstance {
  const ripeTotal = exp.berries.filter((b) => b.state === 'ripe').length;
  const collectedOrder: string[] = [];
  let message = exp.instruction;
  let messageTone: 'neutral' | 'good' | 'warn' = 'neutral';

  host.innerHTML = `
    <div class="point-exp-lab-grid is-cosecha">
      <div class="point-exp-exhibit">
        <div class="point-exp-board">
          ${exp.branchVisual.imageSrc
            ? `<img class="point-exp-board-branch" src="${exp.branchVisual.imageSrc}" alt="${exp.branchVisual.alt}" draggable="false">`
            : `<div class="point-exp-board-branch">${getIllustrationMarkup(exp.branchVisual.illustration)}</div>`}
          ${exp.basketImageSrc
            ? `<img class="point-exp-board-basket" src="${exp.basketImageSrc}" alt="Canasta recolectora" draggable="false">`
            : `<div class="point-exp-basket-fallback" aria-hidden="true"><span>Canasta</span></div>`}
        </div>
      </div>
      <div class="point-exp-instructions">
        <small class="point-exp-kicker point-exp-harvest-count"></small>
        <progress class="point-exp-progress" max="${ripeTotal}" value="0"></progress>
        <div class="point-exp-reading" aria-live="polite">
          <h3 class="point-exp-step-title"></h3>
          <p class="point-exp-step-caption point-exp-feedback"></p>
        </div>
        <button type="button" class="point-exp-cta" data-act="continue" hidden>${exp.continueLabel} →</button>
      </div>
    </div>
  `;

  const boardEl = host.querySelector<HTMLElement>('.point-exp-board')!;
  const countEl = host.querySelector<HTMLElement>('.point-exp-harvest-count')!;
  const progressEl = host.querySelector<HTMLProgressElement>('.point-exp-progress')!;
  const titleEl = host.querySelector<HTMLElement>('.point-exp-step-title')!;
  const feedbackEl = host.querySelector<HTMLElement>('.point-exp-feedback')!;
  const continueBtn = host.querySelector<HTMLButtonElement>('[data-act="continue"]')!;

  // Montamos las 15 cerezas una sola vez para que la transición de caída a la canasta y el shake no se rompan
  const berryButtons = exp.berries.map((berry, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `point-exp-berry is-${berry.state}${exp.berryImages ? ' has-img' : ''}`;
    btn.style.rotate = `${(idx % 4) * 12 - 17}deg`;
    const label = berry.state === 'ripe' ? 'Cereza madura' : berry.state === 'unripe' ? 'Cereza naranja' : 'Cereza verde';
    btn.setAttribute('aria-label', label);
    btn.title = label;

    if (exp.berryImages) {
      const img = document.createElement('img');
      img.src = exp.berryImages[berry.state];
      img.alt = '';
      img.draggable = false;
      btn.append(img);
    }

    btn.addEventListener('click', () => {
      if (berry.state === 'ripe') {
        const wasDone = collectedOrder.length >= ripeTotal;
        if (!collectedOrder.includes(berry.id)) {
          collectedOrder.push(berry.id);
        }
        message = berry.feedback;
        messageTone = 'good';
        sync();
        if (!wasDone && collectedOrder.length >= ripeTotal) {
          callbacks.onSpeak?.(exp.completedAudioSrc);
        }
      } else {
        message = berry.feedback;
        messageTone = 'warn';
        btn.classList.remove('is-shake');
        void btn.offsetWidth;
        btn.classList.add('is-shake');
        syncHud();
        callbacks.onSpeak?.(exp.feedbackAudioSrc?.[berry.state]);
      }
    });

    boardEl.append(btn);
    return { berry, btn };
  });

  function syncHud() {
    const done = collectedOrder.length >= ripeTotal;
    countEl.textContent = `Frutos maduros · ${collectedOrder.length} / ${ripeTotal}`;
    progressEl.value = collectedOrder.length;
    titleEl.textContent = done ? 'Cosecha completada' : 'Recolección selectiva';
    feedbackEl.textContent = done ? exp.completedMessage : message;
    feedbackEl.dataset.tone = done ? 'good' : messageTone;
    continueBtn.hidden = !done;
  }

  function sync() {
    const done = collectedOrder.length >= ripeTotal;
    syncHud();

    for (const { berry, btn } of berryButtons) {
      const order = collectedOrder.indexOf(berry.id);
      const isCollected = order >= 0;
      const leftPct = isCollected
        ? (347 + (order % 5) * 26 + (order >= 5 ? 12 : 0)) / 8
        : berry.xPercent;
      const topPct = isCollected
        ? (523 - Math.floor(order / 5) * 17 + Math.sin(order * 2) * 6) / 6.2
        : berry.yPercent;

      btn.style.left = `${leftPct}%`;
      btn.style.top = `${topPct}%`;
      btn.disabled = isCollected || done;
      btn.classList.toggle('is-stored', isCollected);
    }
  }

  continueBtn.addEventListener('click', () => callbacks.onNextStage());

  sync();
  callbacks.onSpeak?.(exp.introAudioSrc);
  return {
    destroy() {},
  };
}

export function renderProcessFlowExperience(
  host: HTMLElement,
  exp: ProcessFlowExperience,
  callbacks: ExperienceRendererCallbacks,
): ExperienceInstance {
  const isBrew = exp.variant === 'brew';
  const totalStates = isBrew && exp.finale ? exp.steps.length + 1 : exp.steps.length;
  let activeIndex = 0;
  let running = false;
  let timerId = 0;

  const isReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  host.innerHTML = `
    <div class="point-exp-lab-grid ${isBrew ? 'is-preparacion' : 'is-produccion'}">
      <div class="point-exp-exhibit">
        <div class="point-exp-visual-slot"></div>
        ${isBrew ? `<div class="point-exp-drop-zone" hidden aria-hidden="true"><i></i></div>` : ''}
      </div>
      <div class="point-exp-instructions">
        <div class="point-exp-step-body">
          <small class="point-exp-kicker"></small>
          <div class="point-exp-reading" aria-live="polite">
            <h3 class="point-exp-step-title"></h3>
            <p class="point-exp-step-caption"></p>
          </div>
          <div class="point-exp-action-slot">
            <div class="point-exp-processing" role="status" hidden>
              <span class="point-exp-processing-label"></span>
              <div class="point-exp-processing-track"><i class="point-exp-processing-fill"></i></div>
            </div>
            ${!isBrew ? `<div class="point-exp-yield"><span>✓</span><strong class="point-exp-yield-text"></strong></div>` : ''}
            <button type="button" class="point-exp-cta" data-act="run"></button>
          </div>
        </div>
        ${isBrew && exp.finale ? `
          <div class="point-exp-finale" hidden>
            <div class="point-exp-reading">
              <h3 class="point-exp-finale-title"></h3>
            </div>
            <div class="point-exp-finale-actions">
              <button type="button" class="point-exp-cta" data-act="from-seed"></button>
              <button type="button" class="point-exp-ghost-text" data-act="back-pano"></button>
            </div>
          </div>
        ` : ''}
      </div>
    </div>
  `;

  const visualSlot = host.querySelector<HTMLElement>('.point-exp-visual-slot')!;
  const dropZone = host.querySelector<HTMLElement>('.point-exp-drop-zone');
  const stepBody = host.querySelector<HTMLElement>('.point-exp-step-body')!;
  const finaleEl = host.querySelector<HTMLElement>('.point-exp-finale');
  const kickerEl = host.querySelector<HTMLElement>('.point-exp-kicker')!;
  const titleEl = host.querySelector<HTMLElement>('.point-exp-step-title')!;
  const captionEl = host.querySelector<HTMLElement>('.point-exp-step-caption')!;
  const processingEl = host.querySelector<HTMLElement>('.point-exp-processing')!;
  const processingLabel = host.querySelector<HTMLElement>('.point-exp-processing-label')!;
  const processingFill = host.querySelector<HTMLElement>('.point-exp-processing-fill')!;
  const yieldEl = host.querySelector<HTMLElement>('.point-exp-yield');
  const yieldText = host.querySelector<HTMLElement>('.point-exp-yield-text');
  const runBtn = host.querySelector<HTMLButtonElement>('[data-act="run"]')!;

  let brewPlates: HTMLElement[] = [];
  if (isBrew) {
    const visuals = [...exp.steps];
    if (exp.finale?.imageSrc) {
      visuals.push({
        id: 'finale',
        title: exp.finale.title,
        actionLabel: '',
        runningLabel: '',
        caption: '',
        yieldLabel: '',
        durationMs: 0,
        illustration: 'brew-3',
        imageSrc: exp.finale.imageSrc,
        alt: 'Taza de café servida',
      });
    }
    brewPlates = createPlates(visualSlot, visuals, visuals.map((v) => v.id));
  }

  if (isBrew && exp.finale && finaleEl) {
    finaleEl.querySelector('.point-exp-finale-title')!.textContent = exp.finale.title;
    finaleEl.querySelector('[data-act="from-seed"]')!.textContent = exp.finale.restartLabel;
    finaleEl.querySelector('[data-act="back-pano"]')!.textContent = exp.finale.backLabel;
  }

  let renderedProdIdx = -1;
  let lastSpokenKey = '';

  function clearTimer() {
    if (timerId) window.clearTimeout(timerId);
    timerId = 0;
    running = false;
  }

  function renderProductionVisual(idx: number) {
    if (idx === renderedProdIdx) return;
    renderedProdIdx = idx;
    const step = exp.steps[idx];
    if (step.imageSrc) {
      const img = document.createElement('img');
      img.className = 'point-exp-machine';
      img.src = step.imageSrc;
      img.alt = step.alt;
      img.draggable = false;
      visualSlot.replaceChildren(img);
    } else {
      visualSlot.innerHTML = getIllustrationMarkup(step.illustration);
    }
    const nextStep = exp.steps[idx + 1];
    if (nextStep?.imageSrc) {
      const preload = new Image();
      preload.src = nextStep.imageSrc;
    }
  }

  function sync() {
    const isFinale = isBrew && Boolean(exp.finale) && activeIndex >= exp.steps.length;
    stepBody.hidden = isFinale;
    if (finaleEl) finaleEl.hidden = !isFinale;

    if (isBrew) {
      setActivePlate(brewPlates, Math.min(activeIndex, brewPlates.length - 1));
    }

    if (isFinale) {
      if (dropZone) dropZone.hidden = true;
      if (lastSpokenKey !== 'finale') {
        lastSpokenKey = 'finale';
        callbacks.onSpeak?.(exp.finale?.audioSrc);
      }
      return;
    }

    const step = exp.steps[activeIndex];
    if (lastSpokenKey !== step.id) {
      lastSpokenKey = step.id;
      callbacks.onSpeak?.(step.audioSrc);
    }
    if (!isBrew) {
      renderProductionVisual(activeIndex);
    }

    const prefix = exp.subtitle ?? (isBrew ? 'Método V60' : 'Proceso');
    kickerEl.textContent = `${prefix} · ${String(activeIndex + 1).padStart(2, '0')} / ${String(totalStates).padStart(2, '0')}`;
    titleEl.textContent = step.title;
    captionEl.textContent = step.caption;

    if (yieldEl && yieldText) {
      yieldText.textContent = step.yieldLabel;
      yieldEl.hidden = running;
    }

    processingEl.hidden = !running;
    processingLabel.textContent = step.runningLabel;
    runBtn.hidden = running;
    runBtn.textContent = `${step.actionLabel} →`;

    if (dropZone) {
      dropZone.hidden = !(running && Boolean(step.brewDrip));
    }
  }

  runBtn.addEventListener('click', () => {
    if (running) return;
    const isLastProduction = !isBrew && activeIndex >= exp.steps.length - 1;
    if (isLastProduction) {
      callbacks.onNextStage();
      return;
    }

    const step = exp.steps[activeIndex];
    const duration = isReducedMotion() ? 80 : step.durationMs;
    running = true;
    processingFill.style.animation = 'none';
    void processingFill.offsetWidth;
    processingFill.style.animation = `point-exp-fillup ${duration}ms linear both`;
    sync();

    timerId = window.setTimeout(() => {
      running = false;
      activeIndex = Math.min(totalStates - 1, activeIndex + 1);
      sync();
    }, duration);
  });

  host.querySelector('[data-act="from-seed"]')?.addEventListener('click', () => callbacks.onSelectStage(0));
  host.querySelector('[data-act="back-pano"]')?.addEventListener('click', () => callbacks.onClose());

  sync();
  return {
    destroy: clearTimer,
  };
}
