import type { PointQuizQuestion, ScenePoint } from '../tour/manifest';

export function createPointQuizController(
  form: HTMLFormElement,
  getVisitorName?: () => string,
) {
  const answersByPoint = new Map<ScenePoint, number[]>();
  let currentPoint: ScenePoint | undefined;

  function applyEvaluation(
    questions: [PointQuizQuestion, PointQuizQuestion],
    selectedAnswers: number[],
    optionRows: HTMLLabelElement[][],
    inputs: HTMLInputElement[],
    submitButton: HTMLButtonElement,
    summary: HTMLElement,
  ) {
    let correctCount = 0;
    for (const input of inputs) input.disabled = true;
    submitButton.hidden = true;

    questions.forEach((item, qIndex) => {
      const chosen = selectedAnswers[qIndex];
      const isCorrect = chosen === item.correctIndex;
      if (isCorrect) correctCount++;

      optionRows[qIndex].forEach((row, optIndex) => {
        const tag = row.querySelector<HTMLElement>('.gaia-quiz-tag');
        if (optIndex === chosen) {
          row.dataset.state = isCorrect ? 'correct' : 'wrong';
          if (tag) {
            tag.textContent = isCorrect ? 'Correcta' : 'Incorrecta';
            tag.hidden = false;
          }
        } else if (!isCorrect && optIndex === item.correctIndex) {
          row.dataset.state = 'answer';
          if (tag) {
            tag.textContent = 'Respuesta correcta';
            tag.hidden = false;
          }
        }
      });
    });

    const name = getVisitorName?.().trim() ?? '';
    summary.dataset.score = correctCount === questions.length ? 'full' : correctCount > 0 ? 'partial' : 'none';
    if (correctCount === questions.length) {
      summary.textContent = `Resultado: ${correctCount} / ${questions.length} correctas · ${name ? `¡Excelente, ${name}!` : '¡Excelente!'}`;
    } else if (correctCount > 0) {
      summary.textContent = name
        ? `Resultado: ${correctCount} / ${questions.length} correctas · ¡Muy cerca, ${name}!`
        : `Resultado: ${correctCount} / ${questions.length} correctas`;
    } else {
      summary.textContent = name
        ? `Resultado: 0 / ${questions.length} correctas · ¡Sigue explorando, ${name}!`
        : `Resultado: 0 / ${questions.length} correctas`;
    }
    summary.hidden = false;
  }

  function render(point?: ScenePoint, isAutoTour = false) {
    if (!point?.quiz || isAutoTour) {
      currentPoint = undefined;
      form.hidden = true;
      form.replaceChildren();
      return;
    }

    if (currentPoint === point && !form.hidden) return;
    currentPoint = point;

    const questions = point.quiz;
    const savedAnswers = answersByPoint.get(point);
    const optionRows: HTMLLabelElement[][] = [];
    const inputs: HTMLInputElement[] = [];

    const name = getVisitorName?.().trim() ?? '';
    const heading = document.createElement('p');
    heading.className = 'gaia-quiz-overline';
    heading.textContent = name ? `Desafío educativo · ${name}` : 'Desafío educativo';

    const fieldsets = questions.map((item, qIndex) => {
      const fieldset = document.createElement('fieldset');
      fieldset.className = 'gaia-quiz-question';

      const legend = document.createElement('legend');
      legend.textContent = `${qIndex + 1}. ${item.question}`;
      fieldset.append(legend);

      const rows: HTMLLabelElement[] = [];
      item.options.forEach((optionText, optIndex) => {
        const label = document.createElement('label');
        label.className = 'gaia-quiz-option';

        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = `gaia-quiz-q-${qIndex}`;
        radio.value = String(optIndex);
        if (savedAnswers?.[qIndex] === optIndex) radio.checked = true;

        const text = document.createElement('span');
        text.className = 'gaia-quiz-text';
        text.textContent = optionText;

        const tag = document.createElement('span');
        tag.className = 'gaia-quiz-tag';
        tag.hidden = true;

        label.append(radio, text, tag);
        fieldset.append(label);
        rows.push(label);
        inputs.push(radio);
      });

      optionRows.push(rows);
      return fieldset;
    });

    const submitButton = document.createElement('button');
    submitButton.type = 'submit';
    submitButton.className = 'gaia-quiz-submit';
    submitButton.textContent = 'Aceptar';
    submitButton.disabled = true;

    const summary = document.createElement('p');
    summary.className = 'gaia-quiz-result';
    summary.setAttribute('role', 'status');
    summary.hidden = true;

    function getSelectedAnswers() {
      return questions.map((_, qIndex) => {
        const checked = form.querySelector<HTMLInputElement>(`input[name="gaia-quiz-q-${qIndex}"]:checked`);
        return checked ? Number(checked.value) : -1;
      });
    }

    form.onchange = () => {
      if (answersByPoint.has(point)) return;
      const selected = getSelectedAnswers();
      submitButton.disabled = selected.some((val) => val < 0);
    };

    form.onsubmit = (event) => {
      event.preventDefault();
      if (answersByPoint.has(point)) return;
      const selected = getSelectedAnswers();
      if (selected.some((val) => val < 0)) return;
      answersByPoint.set(point, selected);
      applyEvaluation(questions, selected, optionRows, inputs, submitButton, summary);
    };

    form.replaceChildren(heading, ...fieldsets, submitButton, summary);
    form.hidden = false;

    if (savedAnswers) {
      applyEvaluation(questions, savedAnswers, optionRows, inputs, submitButton, summary);
    }
  }

  return { render };
}
