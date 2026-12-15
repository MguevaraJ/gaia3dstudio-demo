import type { PointQuizQuestion } from '../tour/manifest';
import type { PointExperienceIcon } from '../tour/point-experiences';
import {
  applyPointKindChange,
  createDefaultQuiz,
  detectScenePointKind,
  EXPERIENCE_ICON_OPTIONS,
  getPointKindMeta,
  POINT_KIND_OPTIONS,
  type EditablePointKind,
} from './point-presets';
import { clampPitchDeg, normalizeYawDeg, type StoredScenePoint } from './points-db';

export interface PointInspectorOptions {
  host: HTMLElement;
  onChange: (updated: StoredScenePoint) => void;
  onDelete: () => void;
  onPreview: (point: StoredScenePoint) => void;
  onClose: () => void;
}

export function populatePointKindSelect(select: HTMLSelectElement, selectedKind: EditablePointKind) {
  select.replaceChildren();
  const groups = ['Estándar', 'Experiencias interactivas'] as const;
  for (const group of groups) {
    const optgroup = document.createElement('optgroup');
    optgroup.label = group;
    for (const item of POINT_KIND_OPTIONS) {
      if (item.group !== group) continue;
      const opt = new Option(item.label, item.kind);
      opt.selected = item.kind === selectedKind;
      optgroup.append(opt);
    }
    select.append(optgroup);
  }
}

export function createPointInspector(options: PointInspectorOptions) {
  const { host, onChange, onDelete, onPreview, onClose } = options;

  let currentPoint: StoredScenePoint | null = null;
  let currentIndex = 0;

  const aside = document.createElement('aside');
  aside.id = 'editor-point-inspector';
  aside.className = 'editor-inspector';
  aside.hidden = true;
  aside.setAttribute('aria-label', 'Propiedades del punto interactivo');
  aside.innerHTML = `
    <div class="editor-inspector-head">
      <div>
        <p id="editor-pt-overline" class="editor-overline">Punto interactivo</p>
        <h3 id="editor-pt-title">Editar punto</h3>
      </div>
      <button type="button" id="editor-pt-close" class="editor-icon-btn" aria-label="Cerrar inspector">✕</button>
    </div>
    <div class="editor-field">
      <label for="editor-pt-kind">Tipo de punto</label>
      <select id="editor-pt-kind" class="editor-select"></select>
    </div>
    <div class="editor-field">
      <label for="editor-pt-label">Título</label>
      <input id="editor-pt-label" type="text" maxlength="90" class="editor-input" placeholder="Título del punto">
    </div>
    <div class="editor-field">
      <label for="editor-pt-desc">Descripción</label>
      <textarea id="editor-pt-desc" rows="3" maxlength="500" class="editor-textarea" placeholder="Información básica del punto…"></textarea>
    </div>
    <div class="editor-coords-grid editor-coords-grid--two">
      <label class="editor-field">
        <span>Yaw (°)</span>
        <input id="editor-pt-yaw" type="number" step="0.5" min="-180" max="180" class="editor-input">
      </label>
      <label class="editor-field">
        <span>Pitch (°)</span>
        <input id="editor-pt-pitch" type="number" step="0.5" min="-85" max="85" class="editor-input">
      </label>
    </div>
    <div id="editor-pt-exp-fields" class="editor-subpanel" hidden>
      <div class="editor-coords-grid editor-coords-grid--two">
        <label class="editor-field">
          <span>Icono</span>
          <select id="editor-pt-exp-icon" class="editor-select"></select>
        </label>
        <label class="editor-field">
          <span>Etapa / Eyebrow</span>
          <input id="editor-pt-exp-eyebrow" type="text" maxlength="40" class="editor-input" placeholder="Ej. Etapa 01 / 07">
        </label>
      </div>
      <label class="editor-field">
        <span>Resumen de estación</span>
        <textarea id="editor-pt-exp-summary" rows="2" maxlength="240" class="editor-textarea"></textarea>
      </label>
      <label class="editor-field">
        <span>Texto del botón</span>
        <input id="editor-pt-exp-cta" type="text" maxlength="50" class="editor-input" placeholder="Explorar estación">
      </label>
    </div>
    <div id="editor-pt-media-field" class="editor-field" hidden>
      <label id="editor-pt-media-label" for="editor-pt-media">Audio / Video (opcional)</label>
      <input id="editor-pt-media" type="text" maxlength="240" class="editor-input" placeholder="./audios/… o ./videos/…">
    </div>
    <details id="editor-pt-quiz-wrap" class="editor-quiz-details" hidden>
      <summary>Preguntas de Trivia (2)</summary>
      <div id="editor-pt-quiz-list" class="editor-quiz-list"></div>
    </details>
    <p class="editor-tip">Arrastra cualquier punto en el panorama 360° para moverlo y guardarlo automáticamente.</p>
    <div class="editor-inspector-actions">
      <button type="button" id="editor-pt-preview" class="editor-btn">Probar punto</button>
      <button type="button" id="editor-pt-delete" class="editor-btn editor-btn-danger">Eliminar</button>
    </div>
  `;
  host.append(aside);

  const overlineEl = aside.querySelector<HTMLElement>('#editor-pt-overline')!;
  const titleEl = aside.querySelector<HTMLElement>('#editor-pt-title')!;
  const closeBtn = aside.querySelector<HTMLButtonElement>('#editor-pt-close')!;
  const kindSelect = aside.querySelector<HTMLSelectElement>('#editor-pt-kind')!;
  const labelInput = aside.querySelector<HTMLInputElement>('#editor-pt-label')!;
  const descInput = aside.querySelector<HTMLTextAreaElement>('#editor-pt-desc')!;
  const yawInput = aside.querySelector<HTMLInputElement>('#editor-pt-yaw')!;
  const pitchInput = aside.querySelector<HTMLInputElement>('#editor-pt-pitch')!;
  const expFields = aside.querySelector<HTMLElement>('#editor-pt-exp-fields')!;
  const expIconSelect = aside.querySelector<HTMLSelectElement>('#editor-pt-exp-icon')!;
  const expEyebrowInput = aside.querySelector<HTMLInputElement>('#editor-pt-exp-eyebrow')!;
  const expSummaryInput = aside.querySelector<HTMLTextAreaElement>('#editor-pt-exp-summary')!;
  const expCtaInput = aside.querySelector<HTMLInputElement>('#editor-pt-exp-cta')!;
  const mediaField = aside.querySelector<HTMLElement>('#editor-pt-media-field')!;
  const mediaLabel = aside.querySelector<HTMLElement>('#editor-pt-media-label')!;
  const mediaInput = aside.querySelector<HTMLInputElement>('#editor-pt-media')!;
  const quizWrap = aside.querySelector<HTMLDetailsElement>('#editor-pt-quiz-wrap')!;
  const quizList = aside.querySelector<HTMLElement>('#editor-pt-quiz-list')!;
  const previewBtn = aside.querySelector<HTMLButtonElement>('#editor-pt-preview')!;
  const deleteBtn = aside.querySelector<HTMLButtonElement>('#editor-pt-delete')!;

  for (const icon of EXPERIENCE_ICON_OPTIONS) {
    expIconSelect.append(new Option(icon.label, icon.value));
  }

  function renderQuizInputs(quiz: [PointQuizQuestion, PointQuizQuestion]) {
    quizList.replaceChildren();
    quiz.forEach((q, qIdx) => {
      const block = document.createElement('div');
      block.className = 'editor-quiz-block';
      block.innerHTML = `
        <label class="editor-field">
          <span>Pregunta ${qIdx + 1}</span>
          <input type="text" class="editor-input" data-quiz-q="${qIdx}" maxlength="180">
        </label>
        <div class="editor-quiz-opts">
          <input type="text" class="editor-input" data-quiz-opt="${qIdx}:0" placeholder="Opción A" maxlength="90">
          <input type="text" class="editor-input" data-quiz-opt="${qIdx}:1" placeholder="Opción B" maxlength="90">
          <input type="text" class="editor-input" data-quiz-opt="${qIdx}:2" placeholder="Opción C" maxlength="90">
        </div>
        <label class="editor-field">
          <span>Respuesta correcta</span>
          <select class="editor-select" data-quiz-ans="${qIdx}">
            <option value="0">Opción A</option>
            <option value="1">Opción B</option>
            <option value="2">Opción C</option>
          </select>
        </label>
      `;
      block.querySelector<HTMLInputElement>(`[data-quiz-q="${qIdx}"]`)!.value = q.question;
      block.querySelector<HTMLInputElement>(`[data-quiz-opt="${qIdx}:0"]`)!.value = q.options[0];
      block.querySelector<HTMLInputElement>(`[data-quiz-opt="${qIdx}:1"]`)!.value = q.options[1];
      block.querySelector<HTMLInputElement>(`[data-quiz-opt="${qIdx}:2"]`)!.value = q.options[2];
      block.querySelector<HTMLSelectElement>(`[data-quiz-ans="${qIdx}"]`)!.value = String(q.correctIndex);
      quizList.append(block);
    });
  }

  function readQuizFromDom(fallback: [PointQuizQuestion, PointQuizQuestion]): [PointQuizQuestion, PointQuizQuestion] {
    const result = structuredClone(fallback);
    ([0, 1] as const).forEach((qIdx) => {
      const qEl = quizList.querySelector<HTMLInputElement>(`[data-quiz-q="${qIdx}"]`);
      const opt0 = quizList.querySelector<HTMLInputElement>(`[data-quiz-opt="${qIdx}:0"]`);
      const opt1 = quizList.querySelector<HTMLInputElement>(`[data-quiz-opt="${qIdx}:1"]`);
      const opt2 = quizList.querySelector<HTMLInputElement>(`[data-quiz-opt="${qIdx}:2"]`);
      const ans = quizList.querySelector<HTMLSelectElement>(`[data-quiz-ans="${qIdx}"]`);
      if (qEl) result[qIdx].question = qEl.value.trim() || fallback[qIdx].question;
      result[qIdx].options = [
        opt0?.value.trim() || fallback[qIdx].options[0],
        opt1?.value.trim() || fallback[qIdx].options[1],
        opt2?.value.trim() || fallback[qIdx].options[2],
      ];
      const parsedAns = Number(ans?.value);
      result[qIdx].correctIndex = parsedAns === 1 ? 1 : parsedAns === 2 ? 2 : 0;
    });
    return result;
  }

  function emitChange(kindChanged = false) {
    if (!currentPoint) return;
    const nextKind = kindSelect.value as EditablePointKind;
    const nextYaw = Number(yawInput.value);
    const nextPitch = Number(pitchInput.value);

    const base = kindChanged
      ? applyPointKindChange(currentPoint, nextKind, currentIndex + 1)
      : structuredClone(currentPoint);

    const updated: StoredScenePoint = {
      ...base,
      id: currentPoint.id,
      label: labelInput.value.trim() || `Punto #${currentIndex + 1}`,
      description: descInput.value.trim(),
      yaw: Number.isFinite(nextYaw) ? normalizeYawDeg(nextYaw) : currentPoint.yaw,
      pitch: Number.isFinite(nextPitch) ? clampPitchDeg(nextPitch) : currentPoint.pitch,
    };

    if (!kindChanged && updated.experience) {
      updated.experience.icon = expIconSelect.value as PointExperienceIcon;
      updated.experience.eyebrow = expEyebrowInput.value.trim() || updated.experience.eyebrow;
      updated.experience.summary = expSummaryInput.value.trim() || updated.experience.summary;
      updated.experience.exploreLabel = expCtaInput.value.trim() || updated.experience.exploreLabel;
    }

    if (!kindChanged) {
      const mediaVal = mediaInput.value.trim();
      if (nextKind === 'poster') {
        updated.videoSrc = mediaVal || undefined;
      } else if (nextKind === 'curiosity' || nextKind === 'trivia') {
        updated.audioSrc = mediaVal || undefined;
      }
      if (nextKind === 'trivia') {
        updated.quiz = readQuizFromDom(updated.quiz ?? createDefaultQuiz());
      }
    }

    currentPoint = updated;
    onChange(updated);
  }

  kindSelect.addEventListener('change', () => emitChange(true));
  labelInput.addEventListener('change', () => emitChange(false));
  descInput.addEventListener('change', () => emitChange(false));
  yawInput.addEventListener('change', () => emitChange(false));
  pitchInput.addEventListener('change', () => emitChange(false));
  expIconSelect.addEventListener('change', () => emitChange(false));
  expEyebrowInput.addEventListener('change', () => emitChange(false));
  expSummaryInput.addEventListener('change', () => emitChange(false));
  expCtaInput.addEventListener('change', () => emitChange(false));
  mediaInput.addEventListener('change', () => emitChange(false));
  quizList.addEventListener('change', () => emitChange(false));

  closeBtn.addEventListener('click', onClose);
  deleteBtn.addEventListener('click', onDelete);
  previewBtn.addEventListener('click', () => {
    if (currentPoint) onPreview(currentPoint);
  });

  return {
    show(point: StoredScenePoint, index: number) {
      currentPoint = structuredClone(point);
      currentIndex = index;
      const kind = detectScenePointKind(point);
      const meta = getPointKindMeta(kind);

      overlineEl.textContent = `Punto · ${meta.shortLabel}`;
      titleEl.textContent = `#${index + 1} · ${point.label}`;
      populatePointKindSelect(kindSelect, kind);
      labelInput.value = point.label;
      descInput.value = point.description;
      yawInput.value = String(point.yaw);
      pitchInput.value = String(point.pitch);

      const isExp = Boolean(point.experience);
      expFields.hidden = !isExp;
      if (point.experience) {
        expIconSelect.value = point.experience.icon;
        expEyebrowInput.value = point.experience.eyebrow;
        expSummaryInput.value = point.experience.summary;
        expCtaInput.value = point.experience.exploreLabel;
      }

      if (kind === 'poster') {
        mediaField.hidden = false;
        mediaLabel.textContent = 'Video asociado (opcional)';
        mediaInput.placeholder = './videos/…';
        mediaInput.value = point.videoSrc ?? '';
      } else if (kind === 'curiosity' || kind === 'trivia') {
        mediaField.hidden = false;
        mediaLabel.textContent = 'Audio de locución (opcional)';
        mediaInput.placeholder = './audios/…';
        mediaInput.value = point.audioSrc ?? '';
      } else {
        mediaField.hidden = true;
      }

      quizWrap.hidden = kind !== 'trivia';
      if (kind === 'trivia') {
        renderQuizInputs(point.quiz ?? createDefaultQuiz());
      }

      aside.hidden = false;
    },
    hide() {
      currentPoint = null;
      aside.hidden = true;
    },
  };
}
