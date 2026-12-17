import type { SceneId } from '../../tour/manifest';

export type GaiaWorldId =
  | 'comercio'
  | 'turismo'
  | 'experiencias'
  | 'proximamente-1'
  | 'proximamente-2';

export type GaiaWorldIcon = 'commerce' | 'tourism' | 'experiences' | 'spark' | 'compass';

export type GaiaMapStyle = 'minimal' | 'aerial';

export interface GaiaWorldMapGeometry {
  readonly anchor: { readonly x: number; readonly y: number };
  readonly callout: {
    readonly x: number;
    readonly y: number;
    readonly elbowX: number;
    readonly elbowY: number;
    readonly align: 'left' | 'right' | 'center';
  };
}

export interface GaiaWorldConfig {
  readonly id: GaiaWorldId;
  readonly name: string;
  readonly shortName: string;
  readonly subtitle: string;
  readonly available: boolean;
  readonly targetSceneId?: SceneId;
  readonly sceneIds: readonly SceneId[];
  readonly accent: string;
  readonly accentSoft: string;
  readonly icon: GaiaWorldIcon;
  readonly minimal: GaiaWorldMapGeometry;
  readonly aerial: GaiaWorldMapGeometry;
}

export const GAIA_HOME_SCENE_ID: SceneId = 'portico';

export const GAIA_WORLDS: readonly GaiaWorldConfig[] = [
  {
    id: 'comercio',
    name: 'Mundo Comercio',
    shortName: 'Comercio',
    subtitle: 'Paseo central, Café de Origen y Boutique Gaia',
    available: true,
    targetSceneId: 'punto-2',
    sceneIds: ['punto-2', 'gaia-5', 'gaia-6', 'gaia-7'],
    accent: '#ffd48a',
    accentSoft: 'rgba(255, 212, 138, 0.26)',
    icon: 'commerce',
    minimal: {
      anchor: { x: 96, y: 174 },
      callout: { x: 102, y: 242, elbowX: 82, elbowY: 218, align: 'center' },
    },
    aerial: {
      anchor: { x: 82, y: 138 },
      callout: { x: 94, y: 222, elbowX: 82, elbowY: 196, align: 'center' },
    },
  },
  {
    id: 'turismo',
    name: 'Mundo Turismo',
    shortName: 'Turismo',
    subtitle: 'Lobby de Turismo, Laguna, Suite y Cascada',
    available: true,
    targetSceneId: 'gaia-8',
    sceneIds: ['gaia-8', 'gaia-9', 'gaia-10', 'gaia-11', 'gaia-12', 'gaia-13', 'gaia-14'],
    accent: '#55f6e3',
    accentSoft: 'rgba(85, 246, 227, 0.26)',
    icon: 'tourism',
    minimal: {
      anchor: { x: 324, y: 172 },
      callout: { x: 318, y: 242, elbowX: 338, elbowY: 218, align: 'center' },
    },
    aerial: {
      anchor: { x: 338, y: 132 },
      callout: { x: 324, y: 222, elbowX: 338, elbowY: 196, align: 'center' },
    },
  },
  {
    id: 'experiencias',
    name: 'Sala de Experiencias',
    shortName: 'Experiencias',
    subtitle: 'Laboratorio de Experiencias y Estaciones 5D',
    available: true,
    targetSceneId: 'gaia-15',
    sceneIds: ['gaia-4', 'gaia-15', 'gaia-16', 'gaia-17', 'gaia-18', 'gaia-20'],
    accent: '#8cb8ff',
    accentSoft: 'rgba(140, 184, 255, 0.28)',
    icon: 'experiences',
    minimal: {
      anchor: { x: 210, y: 72 },
      callout: { x: 210, y: 20, elbowX: 210, elbowY: 40, align: 'center' },
    },
    aerial: {
      anchor: { x: 298, y: 42 },
      callout: { x: 298, y: 102, elbowX: 298, elbowY: 78, align: 'center' },
    },
  },
  {
    id: 'proximamente-1',
    name: 'Próximamente',
    shortName: 'Próximamente',
    subtitle: 'Nuevo mundo en expansión',
    available: false,
    sceneIds: [],
    accent: '#c8b8a4',
    accentSoft: 'rgba(200, 184, 164, 0.2)',
    icon: 'spark',
    minimal: {
      anchor: { x: 74, y: 78 },
      callout: { x: 78, y: 24, elbowX: 66, elbowY: 46, align: 'left' },
    },
    aerial: {
      anchor: { x: 116, y: 42 },
      callout: { x: 116, y: 102, elbowX: 116, elbowY: 80, align: 'center' },
    },
  },
  {
    id: 'proximamente-2',
    name: 'Próximamente',
    shortName: 'Próximamente',
    subtitle: 'Nuevo mundo en expansión',
    available: false,
    sceneIds: [],
    accent: '#c8b8a4',
    accentSoft: 'rgba(200, 184, 164, 0.2)',
    icon: 'compass',
    minimal: {
      anchor: { x: 346, y: 78 },
      callout: { x: 342, y: 24, elbowX: 354, elbowY: 46, align: 'right' },
    },
    aerial: {
      anchor: { x: 210, y: 30 },
      callout: { x: 210, y: 80, elbowX: 210, elbowY: 58, align: 'center' },
    },
  },
];

export function resolveWorldByScene(sceneId: SceneId): GaiaWorldConfig | undefined {
  return GAIA_WORLDS.find((world) => world.sceneIds.includes(sceneId));
}

export function resolveMinimapLocationPoint(
  sceneId: SceneId,
  style: GaiaMapStyle = 'minimal',
): { x: number; y: number; label: string } {
  if (sceneId === 'portico') {
    return style === 'aerial'
      ? { x: 210, y: 204, label: 'Pórtico' }
      : { x: 210, y: 246, label: 'Pórtico' };
  }
  if (sceneId === 'punto-3') {
    return style === 'aerial'
      ? { x: 210, y: 88, label: 'Plaza Gaia' }
      : { x: 210, y: 148, label: 'Plaza Gaia' };
  }
  const world = resolveWorldByScene(sceneId);
  if (world) {
    const geom = style === 'aerial' ? world.aerial : world.minimal;
    return { x: geom.anchor.x, y: geom.anchor.y, label: world.shortName };
  }
  return style === 'aerial'
    ? { x: 210, y: 204, label: 'Gaia World' }
    : { x: 210, y: 246, label: 'Gaia World' };
}

export function renderWorldIconSvg(icon: GaiaWorldIcon): string {
  switch (icon) {
    case 'commerce':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 8h12l-1 12H7L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/><path d="M9.5 12.5h5"/></svg>`;
    case 'tourism':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M3.6 15.2c2.1-1.3 4.3-1.3 6.4 0 2.1 1.3 4.3 1.3 6.4 0 1.3-.8 2.6-1.1 4-.8"/><path d="M12 6.5c2.2 0 3.8 1.5 3.8 3.6 0 2.5-3.8 5.4-3.8 5.4s-3.8-2.9-3.8-5.4c0-2.1 1.6-3.6 3.8-3.6Z"/></svg>`;
    case 'experiences':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3 4.5 7.2v9.6L12 21l7.5-4.2V7.2L12 3Z"/><path d="M12 12 4.5 7.2M12 12l7.5-4.8M12 12v9"/></svg>`;
    case 'spark':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3.5 14.2 9.8 20.5 12l-6.3 2.2L12 20.5l-2.2-6.3L3.5 12l6.3-2.2L12 3.5Z"/></svg>`;
    case 'compass':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.5"/><polygon points="15.5 8.5 13.6 13.6 8.5 15.5 10.4 10.4 15.5 8.5"/></svg>`;
  }
}
