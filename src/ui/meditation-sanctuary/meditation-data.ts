import type { SceneId } from '../../tour/manifest';

export const MEDITATION_SANCTUARY_SCENE_ID: SceneId = 'gaia-18';

export type MeditationExperienceId = 'personal' | 'corporate';

export type MeditationPhase = 'idle' | 'entering' | 'active';

export interface MeditationExperienceConfig {
  id: MeditationExperienceId;
  title: string;
  subtitle: string;
  kicker: string;
  durationSec: number;
  orbPosition: { yaw: string; pitch: string };
  accent: string;
  accentSecondary: string;
  glowRgb: string;
  videoSrc: string;
  loopRange: {
    start: number;
    end: number;
    crossfadeSec: number;
  };
  floatDelaySec: number;
}

export const MEDITATION_WELCOME_VOICE = './audios/gaia/meditation-voices/welcome.mp3';
export const MEDITATION_SHORE_AUDIO = './audios/gaia/meditation/shore.mp3';

export const MEDITATION_CUES = {
  posture: './audios/gaia/meditation-voices/cue-posture.mp3',
  rhythm: './audios/gaia/meditation-voices/cue-rhythm.mp3',
  inhale: './audios/gaia/meditation-voices/cue-inhale.mp3',
  exhale: './audios/gaia/meditation-voices/cue-exhale.mp3',
  feet: './audios/gaia/meditation-voices/cue-feet.mp3',
  return: './audios/gaia/meditation-voices/cue-return.mp3',
  thanks: './audios/gaia/meditation-voices/cue-thanks.mp3',
  sevenIntro: './audios/gaia/meditation-voices/cue-seven-intro.mp3',
} as const;

export const SEVEN_LIGHTS_COLORS = [
  '#ff6262',
  '#ff994e',
  '#ffdf64',
  '#4be6a5',
  '#4ecbff',
  '#818aff',
  '#c38bff',
] as const;

export const AMBIENT_CHORD_HZ = [146.83, 220, 293.66, 294.02, 369.99] as const;

export const MEDITATION_EXPERIENCES: readonly MeditationExperienceConfig[] = [
  {
    id: 'personal',
    title: 'Océano',
    subtitle: 'Respiración · 80 s',
    kicker: 'GAIA · OCÉANO · 80 S',
    durationSec: 80,
    orbPosition: { yaw: '-17deg', pitch: '2deg' },
    accent: '#38e8d5',
    accentSecondary: '#3b82f6',
    glowRgb: '56, 232, 213',
    videoSrc: './videos/meditation/oceano.mp4',
    loopRange: { start: 0, end: 19.6, crossfadeSec: 1.6 },
    floatDelaySec: 0,
  },
  {
    id: 'corporate',
    title: 'Serenidad',
    subtitle: 'Siete luces · 1:47',
    kicker: 'GAIA · SERENIDAD · 1:47',
    durationSec: 107,
    orbPosition: { yaw: '17deg', pitch: '2deg' },
    accent: '#f5c27b',
    accentSecondary: '#c084fc',
    glowRgb: '245, 194, 123',
    videoSrc: './videos/meditation/serenidad.mp4',
    loopRange: { start: 0, end: 10.6, crossfadeSec: 1.5 },
    floatDelaySec: -2.4,
  },
];

export function findMeditationExperience(id: MeditationExperienceId): MeditationExperienceConfig {
  return MEDITATION_EXPERIENCES.find((item) => item.id === id) ?? MEDITATION_EXPERIENCES[0];
}
