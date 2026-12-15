import type {
  ExperienceVisual,
  MacroHotspotsExperience,
  StepActionExperience,
} from '../../tour/point-experiences';
import { getIllustrationMarkup } from './coffee-illustrations';

export interface ExperienceRendererCallbacks {
  onNextStage: () => void;
  onSelectStage: (index: number) => void;
  onClose: () => void;
  onSpeak?: (audioSrc: string | undefined) => void;
}

export interface ExperienceInstance {
  destroy(): void;
  onExpandChange?(expanded: boolean): void;
}

interface StepperHandle {
  el: HTMLElement;
  sync(activeIndex: number): void;
}

function createStepper(
  host: HTMLElement,
  steps: readonly { title: string }[],
  onSelect: (index: number) => void,
  options: {
    onFinish: () => void;
    finishLabel: string;
    variant?: 'default' | 'ripeness';
  },
): StepperHandle {
  const { onFinish, finishLabel, variant = 'default' } = options;
  const wrap = document.createElement('div');
  wrap.className = `point-exp-stepper${variant === 'ripeness' ? ' is-ripeness' : ''}`;
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', 'Pasos de la etapa');

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'point-exp-stepper-arrow';
  prevBtn.setAttribute('aria-label', 'Paso anterior');
  prevBtn.title = 'Paso anterior';
  prevBtn.textContent = '←';

  const track = document.createElement('ol');
  track.className = 'point-exp-stepper-track';

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'point-exp-stepper-arrow';
  nextBtn.setAttribute('aria-label', 'Paso siguiente');
  nextBtn.title = 'Paso siguiente';
  nextBtn.textContent = '→';

  let current = 0;

  const nodeBtns = steps.map((step, idx) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'point-exp-stepper-node';
    btn.title = step.title;
    btn.setAttribute('aria-label', `Paso ${idx + 1}: ${step.title}`);
    btn.textContent = String(idx + 1);
    btn.addEventListener('click', () => onSelect(idx));
    li.append(btn);
    track.append(li);
    return btn;
  });

  prevBtn.addEventListener('click', () => {
    if (current > 0) onSelect(current - 1);
  });
  nextBtn.addEventListener('click', () => {
    if (current < steps.length - 1) onSelect(current + 1);
    else onFinish();
  });

  wrap.append(prevBtn, track, nextBtn);
  host.replaceWith(wrap);

  return {
    el: wrap,
    sync(activeIndex: number) {
      current = activeIndex;
      const isLast = activeIndex >= steps.length - 1;
      const ratio = steps.length > 1 ? activeIndex / (steps.length - 1) : 1;
      track.style.setProperty('--step-ratio', ratio.toFixed(4));
      prevBtn.disabled = activeIndex <= 0;
      nextBtn.disabled = false;
      nextBtn.classList.toggle('is-finish', isLast);
      nextBtn.title = isLast ? finishLabel : 'Paso siguiente';
      nextBtn.setAttribute('aria-label', isLast ? finishLabel : 'Paso siguiente');
      nodeBtns.forEach((btn, idx) => {
        const isActive = idx === activeIndex;
        const isDone = idx < activeIndex;
        btn.classList.toggle('is-active', isActive);
        btn.classList.toggle('is-done', isDone);
        btn.textContent = isDone ? '✓' : String(idx + 1);
        if (isActive) btn.setAttribute('aria-current', 'step');
        else btn.removeAttribute('aria-current');
      });
    },
  };
}

export function createPlates(
  host: HTMLElement,
  visuals: ExperienceVisual[],
  stepIds?: (string | undefined)[],
): HTMLElement[] {
  const wrap = document.createElement('div');
  wrap.className = 'point-exp-plates';
  const items = visuals.map((visual, idx) => {
    const layer = document.createElement('div');
    layer.className = `point-exp-plate${idx === 0 ? ' is-shown' : ''}`;
    const stepId = stepIds?.[idx];
    if (stepId) layer.dataset.stepId = stepId;
    if (visual.imageSrc) {
      const img = document.createElement('img');
      img.src = visual.imageSrc;
      img.alt = visual.alt;
      img.draggable = false;
      layer.append(img);
    } else {
      layer.innerHTML = getIllustrationMarkup(visual.illustration);
    }
    wrap.append(layer);
    return layer;
  });
  host.replaceChildren(wrap);
  return items;
}

export function setActivePlate(plates: HTMLElement[], activeIndex: number) {
  plates.forEach((plate, idx) => {
    plate.classList.toggle('is-shown', idx === activeIndex);
  });
}

export function renderStepActionExperience(
  host: HTMLElement,
  exp: StepActionExperience,
  callbacks: ExperienceRendererCallbacks,
): ExperienceInstance {
  let stepIndex = 0;

  host.innerHTML = `
    <div class="point-exp-lab-grid is-almacigo">
      <div class="point-exp-exhibit"></div>
      <div class="point-exp-instructions">
        <div class="point-exp-reading" aria-live="polite">
          <h3 class="point-exp-step-title"></h3>
          <p class="point-exp-step-caption"></p>
        </div>
        <div class="point-exp-stepper-slot"></div>
      </div>
    </div>
  `;

  const exhibitEl = host.querySelector<HTMLElement>('.point-exp-exhibit')!;
  const titleEl = host.querySelector<HTMLElement>('.point-exp-step-title')!;
  const captionEl = host.querySelector<HTMLElement>('.point-exp-step-caption')!;
  const stepperSlot = host.querySelector<HTMLElement>('.point-exp-stepper-slot')!;

  const plates = createPlates(exhibitEl, exp.steps);

  const stepper = createStepper(
    stepperSlot,
    exp.steps,
    (idx) => {
      stepIndex = idx;
      sync();
    },
    {
      variant: exp.rangeVariant ?? 'default',
      finishLabel: exp.unlockedActionLabel,
      onFinish: () => callbacks.onNextStage(),
    },
  );

  function sync() {
    const item = exp.steps[stepIndex];
    setActivePlate(plates, stepIndex);
    titleEl.textContent = item.title;
    captionEl.textContent = item.caption;
    stepper.sync(stepIndex);
    callbacks.onSpeak?.(item.audioSrc);
  }

  sync();
  return { destroy() {} };
}

export function renderMacroHotspotsExperience(
  host: HTMLElement,
  exp: MacroHotspotsExperience,
  callbacks: ExperienceRendererCallbacks,
): ExperienceInstance {
  const macroStepIndex = exp.introSteps.length;
  let stepIndex = 0;
  let activeSpotId = exp.hotspots[0]?.id ?? '';

  host.innerHTML = `
    <div class="point-exp-lab-grid is-floracion">
      <div class="point-exp-exhibit">
        <div class="point-exp-intro-wrap"></div>
        <div class="point-exp-macro" hidden>
          ${exp.macroVisual.imageSrc
            ? `<img class="point-exp-macro-img" src="${exp.macroVisual.imageSrc}" alt="${exp.macroVisual.alt}" draggable="false">`
            : `<div class="point-exp-macro-img">${getIllustrationMarkup(exp.macroVisual.illustration)}</div>`}
          <svg class="point-exp-callout" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <polyline points=""></polyline>
          </svg>
          <div class="point-exp-subpins"></div>
        </div>
      </div>
      <div class="point-exp-instructions">
        <div class="point-exp-reading" aria-live="polite">
          <h3 class="point-exp-step-title"></h3>
          <p class="point-exp-step-caption"></p>
        </div>
        <div class="point-exp-stepper-slot"></div>
      </div>
    </div>
  `;

  const introWrap = host.querySelector<HTMLElement>('.point-exp-intro-wrap')!;
  const macroEl = host.querySelector<HTMLElement>('.point-exp-macro')!;
  const calloutLine = host.querySelector<SVGPolylineElement>('.point-exp-callout polyline')!;
  const subpinsEl = host.querySelector<HTMLElement>('.point-exp-subpins')!;
  const titleEl = host.querySelector<HTMLElement>('.point-exp-step-title')!;
  const captionEl = host.querySelector<HTMLElement>('.point-exp-step-caption')!;
  const stepperSlot = host.querySelector<HTMLElement>('.point-exp-stepper-slot')!;

  const introPlates = createPlates(introWrap, exp.introSteps);

  const stepper = createStepper(
    stepperSlot,
    [...exp.introSteps, { title: exp.macroTitle }],
    (idx) => {
      stepIndex = idx;
      sync();
    },
    {
      finishLabel: exp.nextStageLabel,
      onFinish: () => callbacks.onNextStage(),
    },
  );

  const pinBtns = exp.hotspots.map((spot) => {
    const pin = document.createElement('button');
    pin.type = 'button';
    pin.className = 'point-exp-subpin';
    pin.style.left = `${spot.xPercent}%`;
    pin.style.top = `${spot.yPercent}%`;
    pin.title = spot.label;
    pin.setAttribute('aria-label', spot.label);
    pin.innerHTML = '<i></i>';
    pin.addEventListener('click', () => {
      activeSpotId = spot.id;
      sync();
    });
    subpinsEl.append(pin);
    return { id: spot.id, el: pin };
  });

  function sync() {
    const isMacro = stepIndex >= macroStepIndex;
    introWrap.hidden = isMacro;
    macroEl.hidden = !isMacro;
    stepper.sync(stepIndex);

    if (!isMacro) {
      const step = exp.introSteps[stepIndex];
      setActivePlate(introPlates, stepIndex);
      titleEl.textContent = step.title;
      captionEl.textContent = step.caption;
      callbacks.onSpeak?.(step.audioSrc);
      return;
    }

    const active = exp.hotspots.find((h) => h.id === activeSpotId) ?? exp.hotspots[0];
    titleEl.textContent = active ? active.label : exp.macroTitle;
    captionEl.textContent = active ? active.description : exp.macroCaption;
    callbacks.onSpeak?.(active?.audioSrc);

    if (active) {
      const midX = active.xPercent < 50 ? 20 : 80;
      const edgeX = active.xPercent < 50 ? 2 : 98;
      const targetY = active.yPercent < 50 ? 22 : 78;
      calloutLine.setAttribute('points', `${active.xPercent},${active.yPercent} ${midX},${targetY} ${edgeX},${targetY}`);
    }

    pinBtns.forEach(({ id, el }) => {
      const isSelected = id === active?.id;
      el.classList.toggle('is-active', isSelected);
      el.setAttribute('aria-pressed', String(isSelected));
    });
  }

  sync();
  return { destroy() {} };
}
