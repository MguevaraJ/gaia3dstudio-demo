import type { SceneId } from '../../tour/manifest';

export const SUITE_STAY_SCENE_ID: SceneId = 'gaia-11';

export type SuiteCelebrationId = 'aniversario' | 'cumpleanos' | 'despedida' | 'luna-de-miel';

export interface SuiteCelebration {
  id: SuiteCelebrationId;
  name: string;
  tagline: string;
  summary: string;
  panoramaSrc: string;
  thumbSrc: string;
  accent: string;
  highlights: readonly string[];
}

const BASE = `${import.meta.env.BASE_URL}images/suite-stay`;

export const SUITE_CELEBRATIONS: readonly SuiteCelebration[] = [
  {
    id: 'aniversario',
    name: 'Aniversario',
    tagline: 'Velada íntima al atardecer',
    summary: 'Atmósfera romántica frente al lago con flores frescas, velas cálidas y cena privada.',
    panoramaSrc: `${BASE}/aniversario.jpg`,
    thumbSrc: `${BASE}/thumb-aniversario.jpg`,
    accent: '#f2be72',
    highlights: [
      'Rosas y pétalos sobre la cama',
      'Cena para dos al aire libre junto al lago',
      'Menú de tres tiempos con chef privado',
      'Brindis al atardecer',
    ],
  },
  {
    id: 'cumpleanos',
    name: 'Cumpleaños',
    tagline: 'Celebración luminosa frente al agua',
    summary: 'Decoración festiva en tonos pastel, repostería artesanal y detalles personalizados en terraza.',
    panoramaSrc: `${BASE}/cumpleanos.jpg`,
    thumbSrc: `${BASE}/thumb-cumpleanos.jpg`,
    accent: '#7de8dc',
    highlights: [
      'Arco de globos en tonos pastel',
      'Pastel de dos pisos con flores y velas',
      'Tarjeta con tu mensaje personalizado',
      'Desayuno de celebración en la terraza',
    ],
  },
  {
    id: 'despedida',
    name: 'Despedida de soltera',
    tagline: 'Brindis y diversión en grupo',
    summary: 'Montaje festivo pensado para compartir risas, brindis y juegos con vista panorámica a la laguna.',
    panoramaSrc: `${BASE}/despedida.jpg`,
    thumbSrc: `${BASE}/thumb-despedida.jpg`,
    accent: '#f3a6c8',
    highlights: [
      'Champaña en hielo y copas para el brindis',
      'Gorritos y antifaces para el grupo',
      'Juegos de mesa y tarjetas de retos',
      'Tabla de bocados para compartir',
    ],
  },
  {
    id: 'luna-de-miel',
    name: 'Luna de miel',
    tagline: 'Refugio sereno sobre la laguna',
    summary: 'Escenario envolvente con dosel de marfil, orquídeas blancas y ritual de descanso en pareja.',
    panoramaSrc: `${BASE}/luna-de-miel.jpg`,
    thumbSrc: `${BASE}/thumb-luna-de-miel.jpg`,
    accent: '#ffe3a3',
    highlights: [
      'Dosel de marfil y orquídeas blancas',
      'Velas cálidas y luz tenue en la terraza',
      'Masaje en pareja',
      'Desayuno para dos frente a la laguna',
    ],
  },
];
