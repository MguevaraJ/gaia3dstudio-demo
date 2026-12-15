import type { SceneId, ScenePoint } from './manifest';

export type UniversalPosterTopicKey =
  | 'inicio'
  | 'quienesSomos'
  | 'metodologia'
  | 'nuestrosServicios'
  | 'certificaciones'
  | 'testimonios'
  | 'ubicaciones';

export interface UniversalPosterTopic {
  key: UniversalPosterTopicKey;
  badge: string;
  label: string;
  tagline: string;
  bullets: readonly [string, string, string];
  description: string;
  accentHex: string;
  videoSrc?: string;
}

export interface UniversalScreenConfig {
  id: string;
  sceneId: SceneId;
  topic: UniversalPosterTopic;
  /** 3D center direction of the frame in panorama spherical coordinates */
  position: { yaw: string; pitch: string };
  /** Floating pill hotspot anchor above the top edge of the 3D frame */
  labelPosition: { yaw: string; pitch: string };
  /** Distance in meters from camera origin (0,0,0) to Line034 frame center */
  distance: number;
  /** World Y rotation in degrees so local +Z aligns with the wall outward normal */
  wallRotYDeg: number;
  /** Closest scene from which the visitor can directly focus and play this screen */
  closestSceneId: SceneId;
}

export const POSTER_TOPICS: Readonly<Record<UniversalPosterTopicKey, UniversalPosterTopic>> = {
  inicio: {
    key: 'inicio',
    badge: 'BIENVENIDA · INICIO',
    label: 'Inicio',
    tagline: 'Bienvenidos a la experiencia inmersiva de Universal Centro de Idiomas.',
    bullets: [
      'Explora los domos temáticos de cada idioma alrededor de la plaza',
      'Interactúa con datos curiosos y trivias culturales en 360°',
      'Consulta a Uni en cualquier momento durante tu recorrido',
    ],
    description:
      'Pantalla interactiva 3D: Inicio. Punto central de bienvenida desde donde puedes elegir los mundos de idiomas de Universal.',
    accentHex: '#38bdf8',
  },
  quienesSomos: {
    key: 'quienesSomos',
    badge: 'INSTITUCIONAL · 01',
    label: '¿Quiénes somos?',
    tagline: 'Historia, misión y visión global de Universal Idiomas.',
    bullets: [
      'Formación multilingüe con proyección internacional',
      'Comunidad académica activa e inmersiva',
      'Acompañamiento docente en cada etapa',
    ],
    description:
      'Pantalla interactiva 3D: ¿Quiénes somos? Conoce la historia, misión y visión de Universal Idiomas.',
    accentHex: '#4fd8ff',
  },
  metodologia: {
    key: 'metodologia',
    badge: 'APRENDIZAJE · 02',
    label: 'Metodología',
    tagline: 'Enfoque práctico, conversacional y natural desde el primer día.',
    bullets: [
      'Práctica comunicativa en contextos reales',
      'Inmersión cultural guiada por niveles',
      'Recursos digitales e interacción continua',
    ],
    description:
      'Pantalla interactiva 3D: Metodología. Descubre nuestro enfoque práctico y comunicativo para aprender idiomas.',
    accentHex: '#5eead4',
  },
  nuestrosServicios: {
    key: 'nuestrosServicios',
    badge: 'PROGRAMAS · 03',
    label: 'Nuestros servicios',
    tagline: 'Cursos, asesorías académicas y rutas personalizadas.',
    bullets: [
      'Programas para jóvenes, adultos y empresas',
      'Club de conversación y tutorías focalizadas',
      'Modalidades presenciales, híbridas y online',
    ],
    description:
      'Pantalla interactiva 3D: Nuestros servicios. Explora nuestros cursos, asesorías académicas y programas personalizados.',
    accentHex: '#60a5fa',
  },
  certificaciones: {
    key: 'certificaciones',
    badge: 'AVALES · 04',
    label: 'Certificaciones',
    tagline: 'Preparación alineada al Marco Común Europeo (MCER A1–C2).',
    bullets: [
      'Entrenamiento para exámenes oficiales internacionales',
      'Simulacros diagnósticos por competencia',
      'Certificación progresiva por nivel alcanzado',
    ],
    description:
      'Pantalla interactiva 3D: Certificaciones. Infórmate sobre los avales internacionales y certificaciones oficiales.',
    accentHex: '#ff7b6b',
  },
  testimonios: {
    key: 'testimonios',
    badge: 'COMUNIDAD · 05',
    label: 'Testimonios',
    tagline: 'Historias reales de estudiantes y egresados alrededor del mundo.',
    bullets: [
      'Becas, intercambios y movilidad académica',
      'Crecimiento profesional bilingüe y multilingüe',
      'Experiencias de aprendizaje en 6 idiomas',
    ],
    description:
      'Pantalla interactiva 3D: Testimonios. Escucha las experiencias de estudiantes y egresados de Universal Idiomas.',
    accentHex: '#fbbf24',
  },
  ubicaciones: {
    key: 'ubicaciones',
    badge: 'SEDES & CONTACTO · 06',
    label: 'Ubicaciones',
    tagline: 'Sedes físicas, campus virtual 360° y horarios flexibles.',
    bullets: [
      'Atención personalizada en recepción y en línea',
      'Horarios adaptados entre semana y sábados',
      'Acceso global desde nuestro campus virtual',
    ],
    description:
      'Pantalla interactiva 3D: Ubicaciones. Conoce nuestras sedes, horarios de atención y modalidades disponibles.',
    accentHex: '#a78bfa',
  },
};

export const UNIVERSAL_SCREENS_BY_SCENE: Readonly<Record<string, readonly UniversalScreenConfig[]>> = {
  'escena-2_1': [
    {
      id: 'escena-2_1:quienesSomos',
      sceneId: 'escena-2_1',
      topic: POSTER_TOPICS.quienesSomos,
      position: { yaw: '-60.68deg', pitch: '-0.18deg' },
      labelPosition: { yaw: '-60.88deg', pitch: '6.6deg' },
      distance: 8.16,
      wallRotYDeg: 35.5,
      closestSceneId: 'escena-4_1',
    },
    {
      id: 'escena-2_1:metodologia',
      sceneId: 'escena-2_1',
      topic: POSTER_TOPICS.metodologia,
      position: { yaw: '-45.99deg', pitch: '-0.31deg' },
      labelPosition: { yaw: '-46.23deg', pitch: '7.2deg' },
      distance: 7.08,
      wallRotYDeg: 25.8,
      closestSceneId: 'escena-4_1',
    },
    {
      id: 'escena-2_1:nuestrosServicios',
      sceneId: 'escena-2_1',
      topic: POSTER_TOPICS.nuestrosServicios,
      position: { yaw: '45.78deg', pitch: '-0.27deg' },
      labelPosition: { yaw: '45.96deg', pitch: '7.2deg' },
      distance: 7.203,
      wallRotYDeg: -26.45,
      closestSceneId: 'escena-3_1',
    },
    {
      id: 'escena-2_1:certificaciones',
      sceneId: 'escena-2_1',
      topic: POSTER_TOPICS.certificaciones,
      position: { yaw: '60.25deg', pitch: '-0.23deg' },
      labelPosition: { yaw: '60.44deg', pitch: '6.6deg' },
      distance: 8.022,
      wallRotYDeg: -36.27,
      closestSceneId: 'escena-3_1',
    },
  ],
  'escena-4_1': [
    {
      id: 'escena-4_1:quienesSomos',
      sceneId: 'escena-4_1',
      topic: POSTER_TOPICS.quienesSomos,
      position: { yaw: '-13.80deg', pitch: '4.75deg' },
      labelPosition: { yaw: '-14.09deg', pitch: '15.6deg' },
      distance: 4.951,
      wallRotYDeg: -7.98,
      closestSceneId: 'escena-4_1',
    },
    {
      id: 'escena-4_1:metodologia',
      sceneId: 'escena-4_1',
      topic: POSTER_TOPICS.metodologia,
      position: { yaw: '11.32deg', pitch: '5.24deg' },
      labelPosition: { yaw: '11.37deg', pitch: '16.4deg' },
      distance: 4.609,
      wallRotYDeg: -7.98,
      closestSceneId: 'escena-4_1',
    },
  ],
  'escena-3_1': [
    {
      id: 'escena-3_1:nuestrosServicios',
      sceneId: 'escena-3_1',
      topic: POSTER_TOPICS.nuestrosServicios,
      position: { yaw: '-13.05deg', pitch: '5.36deg' },
      labelPosition: { yaw: '-12.89deg', pitch: '18.8deg' },
      distance: 3.864,
      wallRotYDeg: 22.13,
      closestSceneId: 'escena-3_1',
    },
    {
      id: 'escena-3_1:certificaciones',
      sceneId: 'escena-3_1',
      topic: POSTER_TOPICS.certificaciones,
      position: { yaw: '13.71deg', pitch: '4.43deg' },
      labelPosition: { yaw: '14.01deg', pitch: '15.8deg' },
      distance: 4.754,
      wallRotYDeg: 8.23,
      closestSceneId: 'escena-3_1',
    },
  ],
  'escena-5_1': [
    {
      id: 'escena-5_1:testimonios',
      sceneId: 'escena-5_1',
      topic: POSTER_TOPICS.testimonios,
      position: { yaw: '-47.49deg', pitch: '3.18deg' },
      labelPosition: { yaw: '-47.83deg', pitch: '19.6deg' },
      distance: 3.22,
      wallRotYDeg: 30.92,
      closestSceneId: 'escena-5_1',
    },
    {
      id: 'escena-5_1:ubicaciones',
      sceneId: 'escena-5_1',
      topic: POSTER_TOPICS.ubicaciones,
      position: { yaw: '35.55deg', pitch: '3.65deg' },
      labelPosition: { yaw: '35.95deg', pitch: '22.7deg' },
      distance: 2.755,
      wallRotYDeg: -18.94,
      closestSceneId: 'escena-5_1',
    },
    {
      id: 'escena-5_1:inicio',
      sceneId: 'escena-5_1',
      topic: POSTER_TOPICS.inicio,
      position: { yaw: '1.42deg', pitch: '0.86deg' },
      labelPosition: { yaw: '1.43deg', pitch: '6.2deg' },
      distance: 10.82,
      wallRotYDeg: 0,
      closestSceneId: 'escena-1_1',
    },
  ],
  'escena-1_1': [
    {
      id: 'escena-1_1:inicio',
      sceneId: 'escena-1_1',
      topic: POSTER_TOPICS.inicio,
      position: { yaw: '0.31deg', pitch: '-0.22deg' },
      labelPosition: { yaw: '0.33deg', pitch: '17.0deg' },
      distance: 2.99,
      wallRotYDeg: 0.5,
      closestSceneId: 'escena-1_1',
    },
  ],
};

export interface ScreenWorldVertex3D {
  x: number;
  y: number;
  z: number;
}

export interface UniversalScreenTopEdge3D {
  left: ScreenWorldVertex3D;
  center: ScreenWorldVertex3D;
  right: ScreenWorldVertex3D;
  distance: number;
}

const FRAME_OUTER_HALF_W_M = (3.3054 * 0.3048) * 0.5;
const FRAME_OUTER_HALF_H_M = (4.9956 * 0.3048) * 0.5;
const FRAME_FRONT_BEZEL_Z_M = 0.085;
const DEG_TO_RAD = Math.PI / 180;

function parseDegRad(angle: string): number {
  const trimmed = angle.trim().toLowerCase();
  return trimmed.endsWith('rad') ? parseFloat(trimmed) || 0 : (parseFloat(trimmed) || 0) * DEG_TO_RAD;
}

const SCREEN_TOP_EDGE_BY_ID: ReadonlyMap<string, UniversalScreenTopEdge3D> = new Map(
  Object.values(UNIVERSAL_SCREENS_BY_SCENE)
    .flat()
    .map((cfg) => {
      const yaw = parseDegRad(cfg.position.yaw);
      const pitch = parseDegRad(cfg.position.pitch);
      const rotY = cfg.wallRotYDeg * DEG_TO_RAD;
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      const ox = Math.cos(pitch) * Math.sin(yaw) * cfg.distance;
      const oy = Math.sin(pitch) * cfg.distance;
      const oz = -Math.cos(pitch) * Math.cos(yaw) * cfg.distance;

      const toWorld = (lx: number): ScreenWorldVertex3D => ({
        x: ox + lx * cosR + FRAME_FRONT_BEZEL_Z_M * sinR,
        y: oy + FRAME_OUTER_HALF_H_M,
        z: oz - lx * sinR + FRAME_FRONT_BEZEL_Z_M * cosR,
      });

      return [
        cfg.id,
        {
          left: toWorld(-FRAME_OUTER_HALF_W_M),
          center: toWorld(0),
          right: toWorld(FRAME_OUTER_HALF_W_M),
          distance: cfg.distance,
        },
      ] as const;
    }),
);

export function getUniversalScreenTopEdge3D(screenId: string): UniversalScreenTopEdge3D | undefined {
  return SCREEN_TOP_EDGE_BY_ID.get(screenId);
}

export const UNIVERSAL_POSTERS_BY_SCENE: Readonly<Record<string, ScenePoint[]>> = Object.fromEntries(
  Object.entries(UNIVERSAL_SCREENS_BY_SCENE).map(([sceneId, list]) => [
    sceneId,
    list.map<ScenePoint>((screen) => ({
      label: screen.topic.label,
      description: screen.topic.description,
      position: screen.labelPosition,
      posterLabel: true,
      screenId: screen.id,
      ...(screen.topic.videoSrc ? { videoSrc: screen.topic.videoSrc } : {}),
    })),
  ]),
);
