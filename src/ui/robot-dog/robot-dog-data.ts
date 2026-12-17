import type { SceneId } from '../../tour/manifest';

export const ROBOT_DOG_SCENE_ID: SceneId = 'gaia-17';

export const ROBOT_DOG_FRAME_QUAD = {
  yawMinDeg: -8.9,
  yawMaxDeg: 2.5,
  pitchMinDeg: -7.6,
  pitchMaxDeg: 0.7,
} as const;

export const ROBOT_DOG_FOCUS_POSITION = {
  yaw: '-4deg',
  pitch: '0deg',
} as const;

const VOICE_BASE = '/audios/gaia/kiro-voices';

export interface KiroNarrationCue {
  readonly text: string;
  readonly audioSrc: string;
}

export const KIRO_NARRATION = {
  welcome: {
    text: 'Toca cualquier pieza iluminada en la mesa para comenzar a ensamblar a Kiro.',
    audioSrc: `${VOICE_BASE}/welcome.mp3`,
  },
  autoStart: {
    text: 'Iniciando ensamblado rápido. Los brazos robóticos están acoplando los módulos de Kiro.',
    audioSrc: `${VOICE_BASE}/auto-start.mp3`,
  },
  awake: {
    text: 'Kiro está completo y activo. Puedes probar sus movimientos o activar la vista explosiva.',
    audioSrc: `${VOICE_BASE}/awake.mp3`,
  },
  disassembled: {
    text: 'Kiro ha sido desarmado. Toca cualquier pieza en la mesa para volver a montarlo.',
    audioSrc: `${VOICE_BASE}/disassembled.mp3`,
  },
} as const satisfies Record<string, KiroNarrationCue>;

export interface KiroPartSpec {
  readonly index: number;
  readonly title: string;
  readonly description: string;
  readonly narration: string;
  readonly audioSrc: string;
  readonly component: string;
  readonly material: string;
  readonly weight: string;
  readonly configuration: string;
}

export const KIRO_PARTS_SPEC: readonly KiroPartSpec[] = [
  {
    index: 0,
    title: 'Chasis central',
    description: 'Sostiene las cuatro patas y protege la electrónica principal de control y energía.',
    narration:
      'Chasis central. Es la estructura principal que une las cuatro patas y protege la electrónica de control y energía.',
    audioSrc: `${VOICE_BASE}/part-0.mp3`,
    component: 'Bastidor y cubierta',
    material: 'Aluminio anodizado',
    weight: '1,25 kg',
    configuration: '6 conexiones',
  },
  {
    index: 1,
    title: 'Pata trasera izquierda',
    description: 'Impulsa el cuerpo hacia adelante y estabiliza el paso en distintas superficies.',
    narration:
      'Pata trasera izquierda. Módulo de locomoción diseñado para impulsar el cuerpo y estabilizar el paso en distintas superficies.',
    audioSrc: `${VOICE_BASE}/part-1.mp3`,
    component: 'Locomoción',
    material: 'Aluminio y acero',
    weight: '380 g',
    configuration: '3 articulaciones',
  },
  {
    index: 2,
    title: 'Pata delantera izquierda',
    description: 'Guía la dirección del movimiento y amortigua el impacto del apoyo frontal.',
    narration:
      'Pata delantera izquierda. Guía la dirección del movimiento y amortigua el impacto en cada apoyo frontal.',
    audioSrc: `${VOICE_BASE}/part-2.mp3`,
    component: 'Locomoción',
    material: 'Aluminio y acero',
    weight: '380 g',
    configuration: '3 articulaciones',
  },
  {
    index: 3,
    title: 'Pata trasera derecha',
    description: 'Aporta tracción y equilibrio dinámico durante giros y cambios de inclinación.',
    narration:
      'Pata trasera derecha. Aporta tracción y equilibrio dinámico durante los giros y cambios de inclinación.',
    audioSrc: `${VOICE_BASE}/part-3.mp3`,
    component: 'Locomoción',
    material: 'Aluminio y acero',
    weight: '380 g',
    configuration: '3 articulaciones',
  },
  {
    index: 4,
    title: 'Pata delantera derecha',
    description: 'Coordina la pisada frontal y absorbe vibraciones con actuadores de precisión.',
    narration:
      'Pata delantera derecha. Coordina la pisada frontal y absorbe vibraciones mediante actuadores de precisión.',
    audioSrc: `${VOICE_BASE}/part-4.mp3`,
    component: 'Locomoción',
    material: 'Aluminio y acero',
    weight: '380 g',
    configuration: '3 articulaciones',
  },
  {
    index: 5,
    title: 'Cola articulada',
    description: 'Apéndice móvil de un eje que expresa el estado de Kiro y ayuda al balanceo.',
    narration:
      'Cola articulada. Un apéndice móvil de un eje que expresa el estado de Kiro y ayuda al balanceo en marcha.',
    audioSrc: `${VOICE_BASE}/part-5.mp3`,
    component: 'Apéndice móvil',
    material: 'Polímero y aluminio',
    weight: '85 g',
    configuration: '1 eje de giro',
  },
  {
    index: 6,
    title: 'Cabeza y sensores',
    description: 'Aloja las cámaras ópticas, sensores de proximidad e indicadores luminosos.',
    narration:
      'Cabeza y sensores. Aloja las cámaras ópticas, los sensores de proximidad y los indicadores luminosos de estado.',
    audioSrc: `${VOICE_BASE}/part-6.mp3`,
    component: 'Módulo sensorial',
    material: 'Policarbonato',
    weight: '420 g',
    configuration: '2 indicadores LED',
  },
];
