import { coffeeOriginPoints } from '../tour/coffee-origin-points';
import type { PointQuizQuestion, ScenePoint } from '../tour/manifest';
import type { PointExperience, PointExperienceIcon } from '../tour/point-experiences';

export type EditablePointKind =
  | 'interest'
  | 'curiosity'
  | 'trivia'
  | 'poster'
  | 'exp-step-action'
  | 'exp-macro-hotspots'
  | 'exp-harvest-game'
  | 'exp-process-production'
  | 'exp-process-brew';

export interface PointKindOption {
  kind: EditablePointKind;
  label: string;
  shortLabel: string;
  group: 'Estándar' | 'Experiencias interactivas';
}

export const POINT_KIND_OPTIONS: readonly PointKindOption[] = [
  { kind: 'interest', label: 'Punto de interés', shortLabel: 'Interés', group: 'Estándar' },
  { kind: 'curiosity', label: '¿Sabías que…?', shortLabel: '¿Sabías que…?', group: 'Estándar' },
  { kind: 'trivia', label: 'Trivia interactiva', shortLabel: 'Trivia', group: 'Estándar' },
  { kind: 'poster', label: 'Cartel / Video', shortLabel: 'Cartel', group: 'Estándar' },
  { kind: 'exp-step-action', label: 'Pasos con acción', shortLabel: 'Pasos + acción', group: 'Experiencias interactivas' },
  { kind: 'exp-macro-hotspots', label: 'Vista macro (Floración)', shortLabel: 'Vista macro', group: 'Experiencias interactivas' },
  { kind: 'exp-harvest-game', label: 'Minijuego cosecha (Cafetal)', shortLabel: 'Juego cosecha', group: 'Experiencias interactivas' },
  { kind: 'exp-process-production', label: 'Flujo de proceso (Beneficio)', shortLabel: 'Proceso beneficio', group: 'Experiencias interactivas' },
  { kind: 'exp-process-brew', label: 'Flujo de preparación (V60)', shortLabel: 'Preparación V60', group: 'Experiencias interactivas' },
];

export const EXPERIENCE_ICON_OPTIONS: readonly { value: PointExperienceIcon; label: string }[] = [
  { value: 'seed', label: 'Semilla' },
  { value: 'sprout', label: 'Brote' },
  { value: 'flower', label: 'Flor' },
  { value: 'cherry', label: 'Cereza' },
  { value: 'basket', label: 'Canasta' },
  { value: 'roast', label: 'Tostión' },
  { value: 'cup', label: 'Taza' },
];

export function getPointKindMeta(kind: EditablePointKind): PointKindOption {
  return POINT_KIND_OPTIONS.find((item) => item.kind === kind) ?? POINT_KIND_OPTIONS[0];
}

export function detectScenePointKind(point: Pick<ScenePoint, 'curiosity' | 'trivia' | 'posterLabel' | 'experience'>): EditablePointKind {
  if (point.experience) {
    switch (point.experience.type) {
      case 'step-action': return 'exp-step-action';
      case 'macro-hotspots': return 'exp-macro-hotspots';
      case 'harvest-game': return 'exp-harvest-game';
      case 'process-flow':
        return point.experience.variant === 'brew' ? 'exp-process-brew' : 'exp-process-production';
    }
  }
  if (point.trivia) return 'trivia';
  if (point.curiosity) return 'curiosity';
  if (point.posterLabel) return 'poster';
  return 'interest';
}

export function createDefaultQuiz(): [PointQuizQuestion, PointQuizQuestion] {
  return [
    {
      question: '¿Cuál es la respuesta correcta de esta primera pregunta?',
      options: ['Opción A', 'Opción B', 'Opción C'],
      correctIndex: 0,
    },
    {
      question: '¿Cuál es la respuesta correcta de esta segunda pregunta?',
      options: ['Opción A', 'Opción B', 'Opción C'],
      correctIndex: 1,
    },
  ];
}

function findCoffeeTemplate(kind: EditablePointKind): ScenePoint | undefined {
  return coffeeOriginPoints.find((pt) => detectScenePointKind(pt) === kind);
}

function cloneExperienceForKind(kind: EditablePointKind, stageNumber: number): PointExperience | undefined {
  const template = findCoffeeTemplate(kind);
  if (!template?.experience) return undefined;
  const cloned = structuredClone(template.experience);
  cloned.id = `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  cloned.stageNumber = stageNumber;
  return cloned;
}

export function createScenePointFromKind(
  kind: EditablePointKind,
  yawDeg: number,
  pitchDeg: number,
  nextIndex: number,
): ScenePoint {
  const position = { yaw: `${yawDeg}deg`, pitch: `${pitchDeg}deg` };
  const template = findCoffeeTemplate(kind);
  if (template?.experience) {
    return {
      label: template.label,
      description: template.description,
      position,
      experience: cloneExperienceForKind(kind, nextIndex),
    };
  }

  switch (kind) {
    case 'curiosity':
      return {
        label: `Dato curioso #${nextIndex}`,
        description: 'Escribe aquí un dato interesante sobre este lugar.',
        position,
        curiosity: true,
      };
    case 'trivia':
      return {
        label: `Trivia #${nextIndex}`,
        description: 'Pon a prueba tus conocimientos sobre esta zona.',
        position,
        trivia: true,
        quiz: createDefaultQuiz(),
      };
    case 'poster':
      return {
        label: `Cartel #${nextIndex}`,
        description: 'Descripción breve del cartel o contenido multimedia.',
        position,
        posterLabel: true,
      };
    case 'interest':
    default:
      return {
        label: `Punto de interés #${nextIndex}`,
        description: 'Describe qué puede observar el visitante en este punto.',
        position,
      };
  }
}

export function applyPointKindChange(
  base: Omit<ScenePoint, 'position'>,
  nextKind: EditablePointKind,
  stageNumber: number,
): Omit<ScenePoint, 'position'> {
  const clean: Omit<ScenePoint, 'position'> = {
    label: base.label,
    description: base.description,
  };

  if (nextKind.startsWith('exp-')) {
    const existingKind = detectScenePointKind(base);
    if (existingKind === nextKind && base.experience) {
      clean.experience = structuredClone(base.experience);
    } else {
      clean.experience = cloneExperienceForKind(nextKind, stageNumber);
    }
    return clean;
  }

  switch (nextKind) {
    case 'curiosity':
      clean.curiosity = true;
      if (base.audioSrc) clean.audioSrc = base.audioSrc;
      return clean;
    case 'trivia':
      clean.trivia = true;
      clean.quiz = base.quiz ? structuredClone(base.quiz) : createDefaultQuiz();
      if (base.audioSrc) clean.audioSrc = base.audioSrc;
      return clean;
    case 'poster':
      clean.posterLabel = true;
      if (base.videoSrc) clean.videoSrc = base.videoSrc;
      if (base.screenId) clean.screenId = base.screenId;
      return clean;
    case 'interest':
    default:
      return clean;
  }
}
