import type { SceneId } from '../../tour/manifest';
import type { SphericalCorners } from '../../viewer/surface-quad';

export const BUILDING_SCENE_ID: SceneId = 'gaia-20';

export const BUILDING_MODEL_URL = './models/building/residencias-pacifico.glb';

export const BUILDING_VITRINE_ANCHOR = {
  yawDeg: -46,
  distance: 3.6,
  floorY: -1.0,
  assembledScale: 0.145,
  explodedScale: 0.105,
  initialYaw: 0.34,
  initialPitch: 0.18,
} as const;

export const BUILDING_YAW_LIMIT = {
  min: BUILDING_VITRINE_ANCHOR.initialYaw - 0.62,
  max: BUILDING_VITRINE_ANCHOR.initialYaw + 0.62,
} as const;

export const BUILDING_FOCUS_POSITION = {
  yaw: '-20deg',
  pitch: '-8deg',
} as const;

// 4-corner spherical calibration covering 100% of the inner display in gaia-20
export const BUILDING_SCREEN_CORNERS: SphericalCorners = {
  tl: { yawDeg: -13.85, pitchDeg: 5.75 },
  tr: { yawDeg: 21.75, pitchDeg: 5.0 },
  br: { yawDeg: 21.75, pitchDeg: -11.85 },
  bl: { yawDeg: -13.85, pitchDeg: -12.05 },
};

export const BUILDING_SCREEN_WIDTH = 780;
export const BUILDING_SCREEN_HEIGHT = 382;

export type BuildingCameraPreset = 'orbit' | 'front' | 'above';
export type BuildingLightMode = 'studio' | 'dusk';
export type BuildingPanelTab = 'maqueta' | 'comparar' | 'entorno';

export interface BuildingUnitSpec {
  readonly name: string;
  readonly inside: number;
  readonly out: number;
  readonly outname: string;
  readonly beds: number;
  readonly baths: number;
  readonly price: number;
  readonly desc: string;
  readonly details: ReadonlyArray<readonly [string, string]>;
  readonly kitchen: string;
  readonly level: number;
  readonly areas: readonly number[];
  readonly currency: string;
  readonly illustrative: boolean;
}

export const BUILDING_UNITS: readonly BuildingUnitSpec[] = [
  {
    name: 'Jardín',
    inside: 112,
    out: 28,
    outname: 'Jardín privado',
    beds: 2,
    baths: 2,
    price: 1450000,
    desc: 'La sala se abre al jardín de la planta baja. El comedor queda junto a la cocina abierta.',
    details: [
      ['Cubierta de cuarzo marfil', 'Barra para tres puestos y placa de inducción.'],
      ['Porcelánico arena', 'Ducha a ras de piso y mueble suspendido de roble.'],
      ['Roble natural', 'Piso mate de tabla ancha y textiles de lino crudo.'],
    ],
    kitchen: 'Abierta con barra',
    level: 1,
    areas: [28, 14, 12, 7, 18, 28],
    currency: 'USD',
    illustrative: true,
  },
  {
    name: 'Terraza',
    inside: 126,
    out: 22,
    outname: 'Terraza',
    beds: 3,
    baths: 2,
    price: 1690000,
    desc: 'El comedor y la sala ocupan los extremos de la planta intermedia y se conectan con la terraza.',
    details: [
      ['Piedra sinterizada', 'Península de preparación y despensa integrada.'],
      ['Piedra gris perla', 'Lavamanos doble en el baño principal y ducha con mampara de vidrio.'],
      ['Fresno y piedra', 'Carpintería de fresno, pavimento de roble y barandas de vidrio.'],
    ],
    kitchen: 'Abierta con península',
    level: 2,
    areas: [32, 16, 15, 8, 21, 22],
    currency: 'USD',
    illustrative: true,
  },
  {
    name: 'Mirador',
    inside: 141,
    out: 35,
    outname: 'Terraza panorámica',
    beds: 3,
    baths: 3,
    price: 2090000,
    desc: 'La suite de la planta superior incorpora un rincón de lectura. El estudio se asoma a la terraza.',
    details: [
      ['Cuarcita clara', 'Isla central, horno en columna y carpintería en nogal.'],
      ['Travertino apomazado', 'Ducha amplia, nicho iluminado y grifería en bronce cepillado.'],
      ['Nogal y lino', 'Paneles de nogal, cortinas de lino y perfilería oscura.'],
    ],
    kitchen: 'Abierta con isla central',
    level: 3,
    areas: [35, 19, 17, 10, 26, 35],
    currency: 'USD',
    illustrative: true,
  },
];

export const ROOM_LABELS = [
  'Sala',
  'Cocina',
  'Comedor',
  'Baño principal',
  'Dormitorio principal',
  'Terraza',
] as const;

export const ROOM_SPOTS: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>> = [
  [
    [-3.75, 0.94, 1.28],
    [4.43, 0.94, -1.95],
    [4.35, 0.94, 1.35],
    [-0.35, 0.94, -2.21],
    [-3.95, 0.94, -1.97],
    [7.15, 1.18, 1.67],
  ],
  [
    [4.34, 0.94, 1.22],
    [-4.2, 0.94, -2.33],
    [-3.94, 0.94, 1.2],
    [-0.35, 0.94, -2.21],
    [4.46, 0.94, -2.12],
    [7.15, 1.18, 1.67],
  ],
  [
    [-4.23, 0.94, -2.25],
    [4.55, 0.94, -2.3],
    [4.68, 0.94, 1.35],
    [-0.35, 0.94, -2.21],
    [-2.68, 0.94, 0.79],
    [7.15, 1.18, 1.67],
  ],
];

export const STAGE_LABELS = [
  'Edificio ensamblado',
  'Apartamento 1 descubierto',
  'Apartamento 2 descubierto',
  'Apartamento 3 descubierto',
] as const;

export const STAGE_BUTTON_LABELS = ['Ensamblar', 'Apto. 1', 'Apto. 2', 'Apto. 3'] as const;

export const COMPARISON_FINISH_CATS = ['Cocina', 'Baños', 'Acabados'] as const;

export const CAMERA_PRESETS: Readonly<
  Record<BuildingCameraPreset, { readonly label: string; readonly yaw: number; readonly pitch: number }>
> = {
  orbit: { label: 'Orbital', yaw: 0.34, pitch: 0.18 },
  front: { label: 'Frontal', yaw: 0.62, pitch: 0.08 },
  above: { label: 'Aérea', yaw: 0.28, pitch: 1.02 },
};

export const UPHOLSTERY_FALLBACK_VARIANTS = ['Lino natural', 'Azul petróleo', 'Terracota'] as const;

export interface SantaMonicaPoi {
  readonly name: string;
  readonly description: string;
  readonly x: number;
  readonly y: number;
}

export const SANTA_MONICA_POIS: readonly SantaMonicaPoi[] = [
  {
    name: 'Residencias Pacífico',
    description: 'Emplazamiento propuesto para explorar la relación entre la vivienda, la costa y el centro.',
    x: 64,
    y: 39,
  },
  {
    name: 'Santa Monica Pier',
    description: 'Muelle sobre el Pacífico al final de Colorado Avenue.',
    x: 21,
    y: 61,
  },
  {
    name: 'Tongva Park',
    description: 'Jardines, senderos y miradores para una salida al aire libre.',
    x: 52,
    y: 56,
  },
  {
    name: 'Palisades Park',
    description: 'Parque junto a Ocean Avenue con vistas hacia la costa.',
    x: 28,
    y: 23,
  },
  {
    name: 'Third Street Promenade',
    description: 'Paseo comercial del centro de Santa Mónica.',
    x: 66,
    y: 20,
  },
  {
    name: 'Santa Monica State Beach',
    description: 'Playa urbana a ambos lados del muelle.',
    x: 31,
    y: 81,
  },
];

const usdFormatter = new Intl.NumberFormat('es-CO');

export function formatBuildingUsd(value: number): string {
  return `USD ${usdFormatter.format(value)}`;
}

export function getRoomName(unit: BuildingUnitSpec, roomIndex: number): string {
  return roomIndex === 5 ? unit.outname : ROOM_LABELS[roomIndex] ?? 'Espacio';
}

export function getRoomDetail(unit: BuildingUnitSpec, roomIndex: number): readonly [string, string] {
  const details: ReadonlyArray<readonly [string, string]> = [
    ['Sala de estar', `${unit.details[2][0]}. Sofá tapizado y mesa baja junto al ventanal.`],
    unit.details[0],
    ['Comedor', 'Mesa de madera con seis puestos.'],
    unit.details[1],
    ['Dormitorio principal', 'Cabecero en madera y ropa de cama de lino.'],
    [unit.outname, 'Área exterior privada con vegetación y relación directa con el interior.'],
  ];
  return details[roomIndex] ?? ['Espacio interior', unit.desc];
}
