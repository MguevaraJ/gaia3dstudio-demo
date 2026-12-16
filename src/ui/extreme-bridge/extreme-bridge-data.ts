import type { SceneId } from '../../tour/manifest';
import type { SphericalCorners } from '../../viewer/surface-quad';

export interface ExtremeDestination {
  city: string;
  country: string;
}

export interface ExtremeSport {
  index: number;
  name: string;
  levelIndex: number;
  description: string;
  destinations: readonly [ExtremeDestination, ExtremeDestination, ExtremeDestination];
}

export interface ExtremeLevel {
  index: number;
  code: string;
  name: string;
  tone: string;
  bpm: number;
  corners: SphericalCorners;
}

export const EXTREME_BRIDGE_SCENE_ID: SceneId = 'gaia-13';
export const EXTREME_VOICE_BASE = '/audios/gaia/extreme-bridge-voices';
export const EXTREME_QUESTION = '¿Qué tan lejos estás dispuesto a llevar tus emociones?';
export const EXTREME_MOSAIC_URL = '/images/extreme-bridge/sports-mosaic.webp';

export const EXTREME_FOCUS_POSITION = {
  yaw: '-0.8deg',
  pitch: '-10deg',
} as const;

export const EXTREME_TRIGGER_POSITION = {
  yaw: '-0.8deg',
  pitch: '-14deg',
} as const;

export const EXTREME_LEVELS: readonly ExtremeLevel[] = [
  {
    index: 0,
    code: '01',
    name: 'Curiosidad',
    tone: '#8ecbff',
    bpm: 62,
    corners: {
      tl: { yawDeg: -15.7, pitchDeg: -24.5 },
      tr: { yawDeg: 14.5, pitchDeg: -24.5 },
      br: { yawDeg: 21.2, pitchDeg: -33.0 },
      bl: { yawDeg: -22.6, pitchDeg: -33.0 },
    },
  },
  {
    index: 1,
    code: '02',
    name: 'Emoción',
    tone: '#7de8dc',
    bpm: 80,
    corners: {
      tl: { yawDeg: -10.6, pitchDeg: -16.2 },
      tr: { yawDeg: 9.3, pitchDeg: -16.2 },
      br: { yawDeg: 13.6, pitchDeg: -23.2 },
      bl: { yawDeg: -14.8, pitchDeg: -23.2 },
    },
  },
  {
    index: 2,
    code: '03',
    name: 'Vértigo',
    tone: '#ffd782',
    bpm: 98,
    corners: {
      tl: { yawDeg: -8.2, pitchDeg: -9.5 },
      tr: { yawDeg: 6.5, pitchDeg: -9.5 },
      br: { yawDeg: 9.4, pitchDeg: -15.1 },
      bl: { yawDeg: -10.6, pitchDeg: -15.1 },
    },
  },
  {
    index: 3,
    code: '04',
    name: 'Adrenalina',
    tone: '#ff9c5c',
    bpm: 116,
    corners: {
      tl: { yawDeg: -6.8, pitchDeg: -3.8 },
      tr: { yawDeg: 4.1, pitchDeg: -3.8 },
      br: { yawDeg: 6.0, pitchDeg: -8.6 },
      bl: { yawDeg: -8.1, pitchDeg: -8.6 },
    },
  },
  {
    index: 4,
    code: '05',
    name: 'Extremo',
    tone: '#ff675c',
    bpm: 134,
    corners: {
      tl: { yawDeg: -5.8, pitchDeg: 1.2 },
      tr: { yawDeg: 2.3, pitchDeg: 1.2 },
      br: { yawDeg: 3.7, pitchDeg: -3.0 },
      bl: { yawDeg: -6.6, pitchDeg: -3.0 },
    },
  },
];

export const EXTREME_SPORTS: readonly ExtremeSport[] = [
  {
    index: 0,
    name: 'Paseo en remo',
    levelIndex: 0,
    description: 'Cruza el lago de Bled en una barca de madera con la isla y su campanario al frente.',
    destinations: [
      { city: 'Bled', country: 'Eslovenia' },
      { city: 'Nueva York', country: 'Estados Unidos' },
      { city: 'Londres', country: 'Reino Unido' },
    ],
  },
  {
    index: 1,
    name: 'Paddle surf',
    levelIndex: 0,
    description: 'Contempla el castillo desde el agua, con los Alpes Julianos al fondo.',
    destinations: [
      { city: 'Bled', country: 'Eslovenia' },
      { city: 'Sevrier', country: 'Francia' },
      { city: 'Vancouver', country: 'Canadá' },
    ],
  },
  {
    index: 2,
    name: 'Ciclismo recreativo',
    levelIndex: 0,
    description: 'Explora en bicicleta los pueblos y praderas de los alrededores del lago.',
    destinations: [
      { city: 'Bled', country: 'Eslovenia' },
      { city: 'Annecy', country: 'Francia' },
      { city: 'Vancouver', country: 'Canadá' },
    ],
  },
  {
    index: 3,
    name: 'Kayak de mar',
    levelIndex: 1,
    description: 'Descubre la costa de la península del Cabo desde el agua.',
    destinations: [
      { city: 'Ciudad del Cabo', country: 'Sudáfrica' },
      { city: 'Byron Bay', country: 'Australia' },
      { city: 'Vancouver', country: 'Canadá' },
    ],
  },
  {
    index: 4,
    name: 'Esnórquel',
    levelIndex: 1,
    description: 'Asómate a un bosque submarino de algas gigantes en las aguas del Cabo.',
    destinations: [
      { city: 'Ciudad del Cabo', country: 'Sudáfrica' },
      { city: 'Honolulu', country: 'Estados Unidos' },
      { city: 'Byron Bay', country: 'Australia' },
    ],
  },
  {
    index: 5,
    name: 'Senderismo en altura',
    levelIndex: 1,
    description: 'Camina por puentes suspendidos entre las copas de los árboles de la selva del Arenal.',
    destinations: [
      { city: 'La Fortuna', country: 'Costa Rica' },
      { city: 'Monteverde', country: 'Costa Rica' },
      { city: 'North Vancouver', country: 'Canadá' },
    ],
  },
  {
    index: 6,
    name: 'Surf',
    levelIndex: 2,
    description: 'En Muizenberg, las olas llegan a la playa frente a las casetas de colores.',
    destinations: [
      { city: 'Ciudad del Cabo', country: 'Sudáfrica' },
      { city: 'Byron Bay', country: 'Australia' },
      { city: 'Honolulu', country: 'Estados Unidos' },
    ],
  },
  {
    index: 7,
    name: 'Tirolesa',
    levelIndex: 2,
    description: 'Sobrevuela las copas de los árboles en la región del volcán Arenal.',
    destinations: [
      { city: 'La Fortuna', country: 'Costa Rica' },
      { city: 'Whistler', country: 'Canadá' },
      { city: 'Monteverde', country: 'Costa Rica' },
    ],
  },
  {
    index: 8,
    name: 'Lancha a reacción',
    levelIndex: 2,
    description: 'Siente los giros de una lancha entre las paredes del cañón del río Shotover.',
    destinations: [
      { city: 'Queenstown', country: 'Nueva Zelanda' },
      { city: 'Montreal', country: 'Canadá' },
      { city: 'Niagara-on-the-Lake', country: 'Canadá' },
    ],
  },
  {
    index: 9,
    name: 'Parapente',
    levelIndex: 3,
    description: 'Vuela en tándem sobre Queenstown y contempla el lago entre las montañas.',
    destinations: [
      { city: 'Queenstown', country: 'Nueva Zelanda' },
      { city: 'Interlaken', country: 'Suiza' },
      { city: 'Fethiye', country: 'Turquía' },
    ],
  },
  {
    index: 10,
    name: 'Rafting',
    levelIndex: 3,
    description: 'Recorre en equipo los rápidos del río Balsa, entre bosques tropicales.',
    destinations: [
      { city: 'La Fortuna', country: 'Costa Rica' },
      { city: 'Baños de Agua Santa', country: 'Ecuador' },
      { city: 'Interlaken', country: 'Suiza' },
    ],
  },
  {
    index: 11,
    name: 'Barranquismo',
    levelIndex: 3,
    description: 'Desciende por cascadas y cañones entre las paredes verdes del bosque tropical.',
    destinations: [
      { city: 'La Fortuna', country: 'Costa Rica' },
      { city: 'Interlaken', country: 'Suiza' },
      { city: 'Baños de Agua Santa', country: 'Ecuador' },
    ],
  },
  {
    index: 12,
    name: 'Puenting',
    levelIndex: 4,
    description: 'El puente Kawarau es uno de los escenarios más conocidos del salto con cuerda elástica.',
    destinations: [
      { city: 'Queenstown', country: 'Nueva Zelanda' },
      { city: 'Victoria Falls', country: 'Zimbabue' },
      { city: 'Macao', country: 'China' },
    ],
  },
  {
    index: 13,
    name: 'Paracaidismo',
    levelIndex: 4,
    description: 'Mira cómo se extienden las montañas y el lago bajo tus pies durante la caída libre.',
    destinations: [
      { city: 'Queenstown', country: 'Nueva Zelanda' },
      { city: 'Dubái', country: 'Emiratos Árabes Unidos' },
      { city: 'Interlaken', country: 'Suiza' },
    ],
  },
  {
    index: 14,
    name: 'Alpinismo de gran altitud',
    levelIndex: 4,
    description: 'El Himalaya nepalí es escenario de expediciones de alta montaña para alpinistas experimentados.',
    destinations: [
      { city: 'Namche Bazaar', country: 'Nepal' },
      { city: 'Chamonix', country: 'Francia' },
      { city: 'Huaraz', country: 'Perú' },
    ],
  },
];

export function getMosaicPosition(index: number): string {
  return `${(index % 5) * 25}% ${Math.floor(index / 5) * 50}%`;
}

export function getExtremeSportAudio(sportIndex: number): string {
  return `${EXTREME_VOICE_BASE}/sport-${String(sportIndex).padStart(2, '0')}.mp3`;
}
