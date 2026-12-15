export type PointExperienceType =
  | 'step-action'
  | 'macro-hotspots'
  | 'harvest-game'
  | 'process-flow';

export type PointExperienceIcon =
  | 'seed'
  | 'sprout'
  | 'flower'
  | 'cherry'
  | 'basket'
  | 'roast'
  | 'cup';

export interface ExperienceVisual {
  illustration: string;
  imageSrc?: string;
  alt: string;
}

export interface StepActionItem extends ExperienceVisual {
  title: string;
  caption: string;
  audioSrc?: string;
}

export interface StepActionExperience {
  type: 'step-action';
  id: string;
  stageNumber: number;
  stageTotal: number;
  icon: PointExperienceIcon;
  eyebrow: string;
  summary: string;
  exploreLabel: string;
  focusZoom?: number;
  steps: StepActionItem[];
  rangeVariant?: 'default' | 'ripeness';
  unlockedActionLabel: string;
}

export interface MacroSubHotspot {
  id: string;
  label: string;
  description: string;
  xPercent: number;
  yPercent: number;
  audioSrc?: string;
}

export interface MacroHotspotsExperience {
  type: 'macro-hotspots';
  id: string;
  stageNumber: number;
  stageTotal: number;
  icon: PointExperienceIcon;
  eyebrow: string;
  summary: string;
  exploreLabel: string;
  focusZoom?: number;
  introSteps: StepActionItem[];
  macroActionLabel: string;
  nextStageLabel: string;
  macroTitle: string;
  macroCaption: string;
  macroVisual: ExperienceVisual;
  hotspots: MacroSubHotspot[];
}

export interface HarvestBerry {
  id: string;
  xPercent: number;
  yPercent: number;
  state: 'ripe' | 'unripe' | 'overgreen';
  feedback: string;
}

export interface HarvestGameExperience {
  type: 'harvest-game';
  id: string;
  stageNumber: number;
  stageTotal: number;
  icon: PointExperienceIcon;
  eyebrow: string;
  summary: string;
  exploreLabel: string;
  focusZoom?: number;
  branchVisual: ExperienceVisual;
  basketImageSrc?: string;
  berryImages?: {
    ripe: string;
    unripe: string;
    overgreen: string;
  };
  instruction: string;
  completedMessage: string;
  continueLabel: string;
  introAudioSrc?: string;
  completedAudioSrc?: string;
  feedbackAudioSrc?: Partial<Record<HarvestBerry['state'], string>>;
  berries: HarvestBerry[];
}

export interface ProcessFlowStep extends ExperienceVisual {
  id: string;
  title: string;
  actionLabel: string;
  runningLabel: string;
  caption: string;
  yieldLabel: string;
  durationMs: number;
  brewDrip?: boolean;
  audioSrc?: string;
}

export interface ProcessFlowExperience {
  type: 'process-flow';
  id: string;
  stageNumber: number;
  stageTotal: number;
  icon: PointExperienceIcon;
  eyebrow: string;
  summary: string;
  exploreLabel: string;
  focusZoom?: number;
  variant: 'production' | 'brew';
  subtitle?: string;
  steps: ProcessFlowStep[];
  finale?: {
    title: string;
    description: string;
    imageSrc?: string;
    audioSrc?: string;
    restartLabel: string;
    backLabel: string;
  };
}

export type PointExperience =
  | StepActionExperience
  | MacroHotspotsExperience
  | HarvestGameExperience
  | ProcessFlowExperience;
