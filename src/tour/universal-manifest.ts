import rawCategories from '../../docs/universal-categories.json';
import rawMapping from '../../docs/universal-mapping.json';
import type { ExperienceConfig, Scene, SceneCategory, ScenePoint, TileLevel } from './manifest';
import { UNIVERSAL_POSTERS_BY_SCENE } from './universal-posters';
import { UNIVERSAL_TRIVIAS_BY_SCENE } from './universal-trivias';

interface RawUniversalLink {
  target: string;
  yaw: number;
  pitch: number;
}

interface RawUniversalPopup {
  label: string;
  description: string;
  sourceFile: string;
  yaw: number;
  pitch: number;
}

interface RawUniversalEntry {
  slug: string;
  file: string;
  links: RawUniversalLink[];
  popups?: RawUniversalPopup[];
}

interface RawCategoryScene {
  slug: string;
  file: string;
  label: string;
}

interface RawUniversalCategory {
  id: string;
  name: string;
  scenes: RawCategoryScene[];
}

const sceneMetaBySlug = new Map<string, { label: string; categoryId: string; categoryName: string }>();
for (const category of rawCategories as RawUniversalCategory[]) {
  for (const scene of category.scenes) {
    sceneMetaBySlug.set(scene.slug, {
      label: scene.label,
      categoryId: category.id,
      categoryName: category.name,
    });
  }
}

function formatFallbackName(file: string): string {
  const baseName = file.split('/').pop() ?? file;
  return baseName.replace(/\.(?:png|jpe?g|webp)$/i, '').replace(/_/g, '.');
}

const INITIAL_SCENE_ID = 'escena-2_1';

/**
 * Anchors the initial Reception promenade ('escena-2_1') hotspots onto the
 * foreground walkway pavement and centers the primary forward arrow horizontally.
 */
const INITIAL_SCENE_LINK_OVERRIDES: Readonly<Record<string, { yaw?: number; pitch: number }>> = {
  'escena-5_1': { yaw: 5.77, pitch: -23 },
  'escena-3_1': { pitch: -21 },
  'escena-4_1': { pitch: -21 },
};

function universalAudioPath(fileName: string): string {
  const base = (import.meta.env.VITE_AUDIO_BASE_URL || `${import.meta.env.BASE_URL}audios/universal`).replace(/\/+$/, '');
  return `${base}/${fileName}`;
}

function universalVoicePath(fileName: string): string {
  return universalAudioPath(`voices/${fileName}`);
}

function universalVideoPath(fileName: string): string {
  const base = (import.meta.env.VITE_VIDEO_BASE_URL || `${import.meta.env.BASE_URL}videos/universal`).replace(/\/+$/, '');
  return `${base}/${fileName}`;
}

const TRIVIA_CHALLENGE_AUDIO_SRC = universalVoicePath('trivia-challenge.mp3');

const mappedScenes = (rawMapping as RawUniversalEntry[]).map<Scene>((entry) => {
  const linkCount = entry.links.length;
  const curiosityPoints: ScenePoint[] = (entry.popups ?? []).map((popup, index) => ({
    label: popup.label,
    description: popup.description,
    position: { yaw: `${popup.yaw}deg`, pitch: `${popup.pitch}deg` },
    curiosity: true,
    audioSrc: universalVoicePath(`${entry.slug}-curiosity-${index + 1}.mp3`),
  }));
  const posterPoints = UNIVERSAL_POSTERS_BY_SCENE[entry.slug] ?? [];
  const triviaPoints: ScenePoint[] = (UNIVERSAL_TRIVIAS_BY_SCENE[entry.slug] ?? []).map((point) => ({
    ...point,
    audioSrc: point.audioSrc ?? TRIVIA_CHALLENGE_AUDIO_SRC,
  }));
  const points: ScenePoint[] = [...posterPoints, ...curiosityPoints, ...triviaPoints];
  const extras: string[] = [];
  if (curiosityPoints.length > 0) {
    extras.push(`${curiosityPoints.length} ${curiosityPoints.length === 1 ? 'dato curioso «¿Sabías que…?»' : 'datos curiosos «¿Sabías que…?»'}`);
  }
  if (triviaPoints.length > 0) {
    extras.push(`${triviaPoints.length} ${triviaPoints.length === 1 ? 'trivia interactiva' : 'trivias interactivas'}`);
  }
  const curiositySuffix = extras.length > 0 ? ` Incluye ${extras.join(' y ')}.` : '';
  const meta = sceneMetaBySlug.get(entry.slug);
  const friendlyName = meta?.label ?? formatFallbackName(entry.file);
  const categoryPrefix = meta ? `${meta.categoryName} · ` : '';
  const isInitialScene = entry.slug === INITIAL_SCENE_ID;

  return {
    id: entry.slug,
    name: friendlyName,
    description: (linkCount > 0
      ? `${categoryPrefix}${friendlyName} con ${linkCount} ${linkCount === 1 ? 'conexión' : 'conexiones'} disponibles.`
      : `${categoryPrefix}${friendlyName} (vista independiente).`) + curiositySuffix,
    points,
    products: [],
    links: entry.links.map((link) => {
      const override = isInitialScene ? INITIAL_SCENE_LINK_OVERRIDES[link.target] : undefined;
      const yaw = override?.yaw ?? link.yaw;
      const pitch = override?.pitch ?? link.pitch;
      const targetMeta = sceneMetaBySlug.get(link.target);
      const categoryLabel = meta && targetMeta && meta.categoryId !== targetMeta.categoryId
        ? targetMeta.categoryName
        : undefined;
      return {
        nodeId: link.target,
        position: { yaw: `${yaw}deg`, pitch: `${pitch}deg` },
        arrivalYaw: 0,
        ...(categoryLabel ? { categoryLabel } : {}),
      };
    }),
  };
});

const startIndex = mappedScenes.findIndex((s) => s.id === INITIAL_SCENE_ID);
if (startIndex > 0) {
  const [startScene] = mappedScenes.splice(startIndex, 1);
  mappedScenes.unshift(startScene);
}

const universalScenes = mappedScenes as [Scene, ...Scene[]];

const UNIVERSAL_CATEGORY_AUDIO: Readonly<Record<string, string>> = {
  recepcion: 'recepcion.mp3',
  francia: 'francia.mp3',
  portugal: 'portugal.mp3',
  alemania: 'alemania.mp3',
  'inglaterra-eeuu': 'inglaterra-eeuu.mp3',
  ninos: 'ninos.mp3',
  espanol: 'espanol.mp3',
};

const universalCategories: SceneCategory[] = (rawCategories as RawUniversalCategory[]).map((cat) => {
  const audioFile = UNIVERSAL_CATEGORY_AUDIO[cat.id];
  return {
    id: cat.id,
    name: cat.name,
    sceneIds: cat.scenes.map((s) => s.slug),
    ...(audioFile ? { audioSrc: universalAudioPath(audioFile) } : {}),
  };
});

const universalTileLevels: TileLevel[] = [
  { width: 3072, cols: 4, rows: 2 },
  { width: 6144, cols: 8, rows: 4 },
];

export const universalExperience: ExperienceConfig = {
  id: 'universal',
  name: 'Universal',
  brandText: 'Universal',
  brandSubtext: 'IDIOMAS · 360°',
  agentName: 'Uni',
  avatar: 'universal-u',
  tabletTitle: 'UNI PAD',
  tabletSubtitle: 'UNIVERSO DE IDIOMAS',
  scenes: universalScenes,
  categories: universalCategories,
  tileLevels: universalTileLevels,
  homeView: { yaw: 0, pitch: 0, zoom: 30 },
  enableGaiaExtras: false,
  presenterVideo: {
    sceneId: INITIAL_SCENE_ID,
    src: universalVideoPath('avatar-presentacion.mp4'),
    position: { yaw: '20deg', pitch: '0deg' },
    distance: 2.55,
    height: 1.32,
    floorY: -1.06,
    aspectRatio: 9 / 16,
  },
};
