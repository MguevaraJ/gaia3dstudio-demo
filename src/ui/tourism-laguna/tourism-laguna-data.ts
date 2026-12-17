import type { SceneId } from '../../tour/manifest';
import type { SphericalQuad } from '../../viewer/surface-quad';

export interface LagunaWorldScene {
  id: SceneId;
  label: string;
}

export interface LagunaWorld {
  id: 'manglar' | 'aventura' | 'sabores' | 'hotel' | 'submarino';
  /** Nombre oficial del mundo en la demo de Recepción Turismo. */
  name: string;
  /** Escena de llegada principal y vista panorámica representativa del mundo. */
  entrySceneId: SceneId;
  /** Conjunto de escenas que integran este mundo. */
  scenes: readonly LagunaWorldScene[];
  description: string;
  /** Ángulo de giro 3D del portal en el arco semicilíndrico (grados). */
  arcRotateY: number;
  /** Elevación vertical en el arco para formar una curva armónica (px). */
  arcLiftPx: number;
  /** Profundidad Z inicial para dar curvatura espacial real (px). */
  arcDepthPx: number;
  /** Ángulo inicial en el núcleo orbital compacto (grados). */
  orbitAngleDeg: number;
  /** Punto inicial horizontal del paneo panorámico dentro del portal (%). */
  panStartPct: number;
}

export const TOURISM_LOBBY_SCENE_ID: SceneId = 'gaia-8';

export const TOURISM_SUBSCENE_IDS: ReadonlySet<SceneId> = new Set([
  'gaia-9',
  'gaia-10',
  'gaia-11',
  'gaia-12',
  'gaia-13',
  'gaia-14',
]);

/** Superficie superior del mostrador curvo TOURISM en gaia-8 para anclar el emisor holográfico en perspectiva. */
export const LAGUNA_DESK_QUAD: SphericalQuad = {
  yawMinDeg: -1.5,
  yawMaxDeg: 9.5,
  pitchMinDeg: -9.5,
  pitchMaxDeg: -8.1,
};

export const LAGUNA_TRIGGER_POSITION = {
  yaw: '4deg',
  pitch: '-8.8deg',
} as const;

export const LAGUNA_FOCUS_POSITION = {
  yaw: '4deg',
  pitch: '0.4deg',
} as const;

export const LAGUNA_WELCOME_AUDIO = '/audios/gaia/laguna-welcome.mp3';
export const LAGUNA_QUESTION = '¿Qué isla quieres conocer?';

export const LAGUNA_WORLDS: readonly LagunaWorld[] = [
  {
    id: 'manglar',
    name: 'Manglar',
    entrySceneId: 'gaia-9',
    scenes: [{ id: 'gaia-9', label: 'Pasarela de Fauna' }],
    description: 'Recorre las pasarelas entre raíces y descubre la fauna tropical sobre la laguna.',
    arcRotateY: 18,
    arcLiftPx: 8,
    arcDepthPx: -34,
    orbitAngleDeg: 0,
    panStartPct: 22,
  },
  {
    id: 'aventura',
    name: 'Aventura extrema',
    entrySceneId: 'gaia-13',
    scenes: [{ id: 'gaia-13', label: 'Puente de la Cascada' }],
    description: 'Cruza el puente colgante sobre las cascadas y domina las vistas del parque.',
    arcRotateY: 9,
    arcLiftPx: 30,
    arcDepthPx: -12,
    orbitAngleDeg: 72,
    panStartPct: 45,
  },
  {
    id: 'sabores',
    name: 'Isla de los Sabores',
    entrySceneId: 'gaia-14',
    scenes: [{ id: 'gaia-14', label: 'Cafetería del Lago' }],
    description: 'Acércate a la cafetería frente al agua y descubre su experiencia culinaria.',
    arcRotateY: 0,
    arcLiftPx: 42,
    arcDepthPx: 14,
    orbitAngleDeg: 144,
    panStartPct: 50,
  },
  {
    id: 'hotel',
    name: 'Hotel boutique',
    entrySceneId: 'gaia-10',
    scenes: [
      { id: 'gaia-10', label: 'Muelle de la Isla' },
      { id: 'gaia-11', label: 'Suite del Lago' },
    ],
    description: 'Llega al muelle frente al ascensor y accede a la suite panorámica sobre la laguna.',
    arcRotateY: -9,
    arcLiftPx: 30,
    arcDepthPx: -12,
    orbitAngleDeg: 216,
    panStartPct: 35,
  },
  {
    id: 'submarino',
    name: 'Mundo submarino',
    entrySceneId: 'gaia-10',
    scenes: [{ id: 'gaia-10', label: 'Muelle de la Isla' }],
    description: 'Llega al muelle de la isla para descender al acuario submarino bajo la laguna.',
    arcRotateY: -18,
    arcLiftPx: 8,
    arcDepthPx: -34,
    orbitAngleDeg: 288,
    panStartPct: 60,
  },
];

export function findLagunaWorldByScene(sceneId: SceneId | null): LagunaWorld | undefined {
  if (!sceneId) return undefined;
  return (
    LAGUNA_WORLDS.find((w) => w.entrySceneId === sceneId) ??
    LAGUNA_WORLDS.find((w) => w.scenes.some((s) => s.id === sceneId))
  );
}
