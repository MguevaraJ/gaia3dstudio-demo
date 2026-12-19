import type { SceneId } from '../../tour/manifest';

export const VEHICLE_SCENE_ID: SceneId = 'gaia-16';

export const VEHICLE_MODEL_URL = './models/vehicle/gaia-gt-despiece.glb';

export const VEHICLE_VITRINE_ANCHOR = {
  yawDeg: 0,
  distance: 4.65,
  floorY: -1.55,
  assembledScale: 0.98,
  explodedScale: 0.62,
  initialCarYaw: 1.18,
} as const;

export const VEHICLE_FOCUS_POSITION = {
  yaw: '0deg',
  pitch: '-11deg',
} as const;

const VOICE_BASE = '/audios/gaia/vehicle-voices';

export type VehiclePartId =
  | 'body'
  | 'doors'
  | 'cabin'
  | 'bumpers'
  | 'frame'
  | 'motors'
  | 'suspension'
  | 'wheels'
  | 'battery';

export interface VehicleNarrationCue {
  readonly text: string;
  readonly audioSrc: string;
}

export const VEHICLE_NARRATION = {
  welcome: {
    text: 'Bienvenido al Gaia GT. Arrastra sobre la vitrina para rotarlo en 3D, activa la vista explosiva o toca cualquier conjunto para conocer sus detalles.',
    audioSrc: `${VOICE_BASE}/welcome.mp3`,
  },
  exploded: {
    text: 'Vista explosiva activa. Ahora puedes observar cómo se separan los nueve conjuntos del Gaia GT y seleccionar cada pieza en la vitrina.',
    audioSrc: `${VOICE_BASE}/exploded.mp3`,
  },
  assembled: {
    text: 'El Gaia GT vuelve a su configuración ensamblada sobre la vitrina de exhibición.',
    audioSrc: `${VOICE_BASE}/assembled.mp3`,
  },
} as const satisfies Record<string, VehicleNarrationCue>;

export interface VehiclePartSpec {
  readonly id: VehiclePartId;
  readonly index: number;
  readonly code: string;
  readonly title: string;
  readonly description: string;
  readonly narration: string;
  readonly audioSrc: string;
  readonly system: string;
  readonly material: string;
  readonly functionLabel: string;
  readonly detail: string;
}

export const VEHICLE_PARTS_SPEC: readonly VehiclePartSpec[] = [
  {
    id: 'body',
    index: 0,
    code: '01',
    title: 'Carrocería',
    description:
      'El techo panorámico, el capó, los guardabarros y las ópticas forman la envolvente exterior aerodinámica del Gaia GT.',
    narration:
      'Carrocería. El techo panorámico, el capó, los guardabarros y las ópticas conforman la envolvente aerodinámica exterior del Gaia GT.',
    audioSrc: `${VOICE_BASE}/part-body.mp3`,
    system: 'Envolvente exterior',
    material: 'Compuesto ligero y vidrio',
    functionLabel: 'Aerodinámica y protección',
    detail: 'Techo panorámico continuo',
  },
  {
    id: 'doors',
    index: 1,
    code: '02',
    title: 'Puertas',
    description:
      'Cada puerta conserva su ventana, manija integrada y panel interior. Las delanteras incorporan los espejos retrovisores.',
    narration:
      'Puertas. Cada puerta conserva su ventana, manija integrada y panel interior, mientras las delanteras incorporan los espejos retrovisores.',
    audioSrc: `${VOICE_BASE}/part-doors.mp3`,
    system: 'Acceso y cerramiento',
    material: 'Aluminio y cristal laminado',
    functionLabel: 'Ingreso y aislamiento',
    detail: '4 puertas + espejos',
  },
  {
    id: 'cabin',
    index: 2,
    code: '03',
    title: 'Habitáculo',
    description:
      'El módulo interior reúne los cuatro asientos deportivos, el piso plano, la consola central, el volante y las pantallas digitales.',
    narration:
      'Habitáculo. Este módulo reúne los cuatro asientos, el piso plano, la consola central, el volante y las pantallas de conducción.',
    audioSrc: `${VOICE_BASE}/part-cabin.mp3`,
    system: 'Interfaz y confort',
    material: 'Cuero sintético y polímero',
    functionLabel: 'Ergonomía y control',
    detail: '4 plazas · consola digital',
  },
  {
    id: 'bumpers',
    index: 3,
    code: '04',
    title: 'Parachoques',
    description:
      'Las dos piezas se separan desde los extremos frontal y posterior. En la parte trasera se distingue el difusor aerodinámico.',
    narration:
      'Parachoques. Las dos piezas se separan en los extremos del vehículo, destacando en la zona trasera el difusor aerodinámico.',
    audioSrc: `${VOICE_BASE}/part-bumpers.mp3`,
    system: 'Defensa y flujo de aire',
    material: 'Polímero reforzado',
    functionLabel: 'Absorción y canalización',
    detail: 'Difusor trasero integrado',
  },
  {
    id: 'frame',
    index: 4,
    code: '05',
    title: 'Chasis',
    description:
      'Los largueros y travesaños conectan ambos ejes y rodean el alojamiento central de la batería con rigidez estructural.',
    narration:
      'Chasis. Los largueros y travesaños conectan los ejes y rodean el espacio protegido de la batería como columna vertebral del vehículo.',
    audioSrc: `${VOICE_BASE}/part-frame.mp3`,
    system: 'Estructura portante',
    material: 'Aluminio extruido y acero',
    functionLabel: 'Rigidez torsional',
    detail: 'Plataforma tipo monopatín',
  },
  {
    id: 'motors',
    index: 5,
    code: '06',
    title: 'Motores eléctricos',
    description:
      'Configuración conceptual de doble tracción con una unidad eléctrica en cada eje y cableado de alta tensión en color naranja.',
    narration:
      'Motores eléctricos. Este diseño muestra una unidad eléctrica en cada eje con sus conectores de alta tensión en color naranja.',
    audioSrc: `${VOICE_BASE}/part-motors.mp3`,
    system: 'Propulsión dual AWD',
    material: 'Cobre y aleación de aluminio',
    functionLabel: 'Tracción instantánea',
    detail: '2 unidades · eje del. y tras.',
  },
  {
    id: 'suspension',
    index: 6,
    code: '07',
    title: 'Suspensión',
    description:
      'Integra resorte helicoidal, amortiguador, brazos de control y los puntos de unión independientes de cada rueda con el chasis.',
    narration:
      'Suspensión. Observa el resorte, el amortiguador, los brazos de control y el punto de unión independiente de cada rueda con el chasis.',
    audioSrc: `${VOICE_BASE}/part-suspension.mp3`,
    system: 'Dinámica y estabilidad',
    material: 'Acero forjado y elastómeros',
    functionLabel: 'Amortiguación independiente',
    detail: '4 conjuntos independientes',
  },
  {
    id: 'wheels',
    index: 7,
    code: '08',
    title: 'Ruedas y frenos',
    description:
      'Cada esquina combina un rin de radios curvos, neumático de perfil deportivo, disco de freno ventilado y pinza de alto desempeño.',
    narration:
      'Ruedas y frenos. Cada rueda incluye su rin de radios curvos, neumático deportivo, disco de freno y pinza de alto desempeño.',
    audioSrc: `${VOICE_BASE}/part-wheels.mp3`,
    system: 'Rodaje y frenado',
    material: 'Aleación ligera y caucho',
    functionLabel: 'Adherencia y detención',
    detail: 'Discos + pinzas en 4 ruedas',
  },
  {
    id: 'battery',
    index: 8,
    code: '09',
    title: 'Batería',
    description:
      'La bandeja inferior se desacopla bajo el chasis dejando visibles dos hileras de módulos energéticos que bajan el centro de gravedad.',
    narration:
      'Batería. La bandeja se separa por debajo del chasis y deja ver dos hileras de módulos que mantienen un centro de gravedad bajo.',
    audioSrc: `${VOICE_BASE}/part-battery.mp3`,
    system: 'Almacenamiento energético',
    material: 'Celdas de ion-litio en carcasa',
    functionLabel: 'Autonomía y balance',
    detail: '2 hileras modulares',
  },
];

export const VEHICLE_PART_BY_ID: Readonly<Record<VehiclePartId, VehiclePartSpec>> =
  Object.fromEntries(VEHICLE_PARTS_SPEC.map((spec) => [spec.id, spec])) as Record<
    VehiclePartId,
    VehiclePartSpec
  >;

export function isVehiclePartId(value: unknown): value is VehiclePartId {
  return typeof value === 'string' && value in VEHICLE_PART_BY_ID;
}
