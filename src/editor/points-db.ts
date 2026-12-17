import { LowSync, type SyncAdapter } from 'lowdb';
import type { ExperienceConfig, ExperienceId, SceneId, SceneLink, ScenePoint } from '../tour/manifest';
import { parseAngleRad } from '../viewer/hotspot-perspective';

export interface StoredLinkPoint {
  id: string;
  nodeId: SceneId;
  yaw: number;
  pitch: number;
  arrivalYaw: number;
  categoryLabel?: string;
}

export type StoredScenePoint = Omit<ScenePoint, 'position'> & {
  id: string;
  yaw: number;
  pitch: number;
};

export interface PointsDatabaseSchema {
  version: 1;
  updatedAt: string;
  experiences: Partial<Record<ExperienceId, Record<SceneId, StoredLinkPoint[]>>>;
  scenePoints?: Partial<Record<ExperienceId, Record<SceneId, StoredScenePoint[]>>>;
}

const STORAGE_KEY = 'gaia-points-db-v1';
const API_ENDPOINT = '/api/points-db';

function emptyDb(): PointsDatabaseSchema {
  return {
    version: 1,
    updatedAt: '',
    experiences: {},
    scenePoints: {},
  };
}

function roundDeg(value: number): number {
  return Math.round(value * 100) / 100;
}

function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function normalizeYawDeg(deg: number): number {
  let wrapped = ((deg + 180) % 360 + 360) % 360 - 180;
  if (wrapped === -180) wrapped = 180;
  return roundDeg(wrapped);
}

export function clampPitchDeg(deg: number): number {
  return roundDeg(Math.max(-85, Math.min(85, deg)));
}

export function sceneLinkToStored(link: SceneLink, index: number): StoredLinkPoint {
  const yawDeg = normalizeYawDeg(radToDeg(parseAngleRad(link.position.yaw)));
  const pitchDeg = clampPitchDeg(radToDeg(parseAngleRad(link.position.pitch)));
  const stored: StoredLinkPoint = {
    id: `pt-${link.nodeId}-${index + 1}`,
    nodeId: link.nodeId,
    yaw: yawDeg,
    pitch: pitchDeg,
    arrivalYaw: roundDeg(radToDeg(link.arrivalYaw ?? 0)),
  };
  if (link.categoryLabel) stored.categoryLabel = link.categoryLabel;
  return stored;
}

export function storedToSceneLink(point: StoredLinkPoint): SceneLink {
  const link: SceneLink = {
    nodeId: point.nodeId,
    position: {
      yaw: `${roundDeg(point.yaw)}deg`,
      pitch: `${roundDeg(point.pitch)}deg`,
    },
    arrivalYaw: degToRad(point.arrivalYaw),
  };
  if (point.categoryLabel?.trim()) {
    link.categoryLabel = point.categoryLabel.trim();
  }
  return link;
}

export function scenePointToStored(point: ScenePoint, index: number): StoredScenePoint {
  const yawDeg = normalizeYawDeg(radToDeg(parseAngleRad(point.position.yaw)));
  const pitchDeg = clampPitchDeg(radToDeg(parseAngleRad(point.position.pitch)));
  const { position: _pos, ...rest } = point;
  return {
    ...structuredClone(rest),
    id: `sp-${index + 1}`,
    yaw: yawDeg,
    pitch: pitchDeg,
  };
}

function normalizeStoredExperience(raw: unknown): ScenePoint['experience'] {
  if (!raw || typeof raw !== 'object') return undefined;
  const exp = structuredClone(raw) as Record<string, unknown>;
  if (exp.type === 'timeline') {
    const phases = Array.isArray(exp.phases) ? exp.phases : [];
    return {
      type: 'step-action',
      id: String(exp.id ?? ''),
      stageNumber: Number(exp.stageNumber ?? 1),
      stageTotal: Number(exp.stageTotal ?? 7),
      icon: (exp.icon ?? 'seed') as NonNullable<ScenePoint['experience']>['icon'],
      eyebrow: String(exp.eyebrow ?? ''),
      summary: String(exp.summary ?? ''),
      exploreLabel: String(exp.exploreLabel ?? 'Explorar'),
      focusZoom: typeof exp.focusZoom === 'number' ? exp.focusZoom : undefined,
      steps: phases as Extract<NonNullable<ScenePoint['experience']>, { type: 'step-action' }>['steps'],
      unlockedActionLabel: 'Continuar a almácigo',
    };
  }
  if (exp.type === 'compare') {
    const steps = Array.isArray(exp.steps) ? exp.steps : [];
    return {
      type: 'step-action',
      id: String(exp.id ?? ''),
      stageNumber: Number(exp.stageNumber ?? 4),
      stageTotal: Number(exp.stageTotal ?? 7),
      icon: (exp.icon ?? 'cherry') as NonNullable<ScenePoint['experience']>['icon'],
      eyebrow: String(exp.eyebrow ?? ''),
      summary: String(exp.summary ?? ''),
      exploreLabel: String(exp.exploreLabel ?? 'Explorar'),
      focusZoom: typeof exp.focusZoom === 'number' ? exp.focusZoom : undefined,
      rangeVariant: 'ripeness',
      steps: steps as Extract<NonNullable<ScenePoint['experience']>, { type: 'step-action' }>['steps'],
      unlockedActionLabel: 'Continuar a cosecha',
    };
  }
  if (exp.type === 'step-action' && exp.unlockedResult && typeof exp.unlockedResult === 'object') {
    const steps = Array.isArray(exp.steps) ? [...exp.steps, exp.unlockedResult] : [exp.unlockedResult];
    exp.steps = steps;
    delete exp.unlockedResult;
    delete exp.unlockActionLabel;
  }
  if (exp.type === 'macro-hotspots') {
    if (!exp.macroActionLabel) exp.macroActionLabel = 'Explorar una flor';
    if (!exp.nextStageLabel) exp.nextStageLabel = 'Continuar a maduración';
  }
  return exp as unknown as ScenePoint['experience'];
}

export function storedToScenePoint(stored: StoredScenePoint): ScenePoint {
  const { id: _id, yaw, pitch, ...rest } = stored;
  const point: ScenePoint = {
    ...structuredClone(rest),
    position: {
      yaw: `${roundDeg(yaw)}deg`,
      pitch: `${roundDeg(pitch)}deg`,
    },
  };
  if (point.experience) {
    point.experience = normalizeStoredExperience(point.experience);
  }
  return point;
}

function staticDbUrl(): string {
  const base = (import.meta.env.BASE_URL || './').replace(/\/+$/, '');
  return `${base}/data/points-db.json`;
}

function cloneLinks(links: readonly SceneLink[]): SceneLink[] {
  return links.map((link) => ({
    ...link,
    position: { ...link.position },
  }));
}

function cloneScenePoints(points: readonly ScenePoint[]): ScenePoint[] {
  return points.map((point) => structuredClone(point));
}

class BrowserStorageAdapter<T> implements SyncAdapter<T> {
  constructor(private readonly key: string) {}

  read(): T | null {
    try {
      const raw = window.localStorage.getItem(this.key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  write(data: T): void {
    try {
      window.localStorage.setItem(this.key, JSON.stringify(data));
    } catch {
      // Ignorar restricciones de almacenamiento del navegador
    }
  }
}

export function createPointsDatabase() {
  const browserDb = new LowSync<PointsDatabaseSchema>(
    new BrowserStorageAdapter<PointsDatabaseSchema>(STORAGE_KEY),
    emptyDb(),
  );
  const defaultSnapshots = new Map<string, SceneLink[]>();
  const defaultPointSnapshots = new Map<string, ScenePoint[]>();
  let loaded = false;
  let diskSyncAvailable = false;

  function snapshotKey(experienceId: ExperienceId, sceneId: SceneId): string {
    return `${experienceId}:${sceneId}`;
  }

  function ensureSnapshot(experience: ExperienceConfig) {
    for (const scene of experience.scenes) {
      const key = snapshotKey(experience.id, scene.id);
      if (!defaultSnapshots.has(key)) {
        defaultSnapshots.set(key, cloneLinks(scene.links));
      }
      if (!defaultPointSnapshots.has(key)) {
        defaultPointSnapshots.set(key, cloneScenePoints(scene.points));
      }
    }
  }

  async function load(): Promise<void> {
    if (loaded) return;
    loaded = true;
    browserDb.read();

    if (import.meta.env.DEV) {
      try {
        const res = await fetch(API_ENDPOINT, { cache: 'no-store' });
        if (res.ok) {
          const remote = (await res.json()) as PointsDatabaseSchema;
          if (remote && typeof remote === 'object' && remote.experiences) {
            diskSyncAvailable = true;
            browserDb.data = {
              version: 1,
              updatedAt: remote.updatedAt ?? '',
              experiences: remote.experiences,
              scenePoints: remote.scenePoints ?? {},
            };
            browserDb.write();
            return;
          }
        }
      } catch {
        diskSyncAvailable = false;
      }
    }

    try {
      const res = await fetch(staticDbUrl(), { cache: 'no-store' });
      if (res.ok) {
        const fileData = (await res.json()) as PointsDatabaseSchema;
        if (fileData && typeof fileData === 'object' && fileData.experiences) {
          const fileTs = Date.parse(fileData.updatedAt || '');
          const localTs = Date.parse(browserDb.data.updatedAt || '');
          const fileIsNewer = Number.isFinite(fileTs) && (!Number.isFinite(localTs) || fileTs > localTs);

          if (fileIsNewer) {
            browserDb.data = {
              version: 1,
              updatedAt: fileData.updatedAt ?? '',
              experiences: fileData.experiences,
              scenePoints: fileData.scenePoints ?? {},
            };
          } else {
            const merged: PointsDatabaseSchema = {
              version: 1,
              updatedAt: browserDb.data.updatedAt || fileData.updatedAt || '',
              experiences: { ...fileData.experiences },
              scenePoints: { ...(fileData.scenePoints ?? {}) },
            };
            for (const [expId, scenesMap] of Object.entries(browserDb.data.experiences) as Array<
              [ExperienceId, Record<SceneId, StoredLinkPoint[]> | undefined]
            >) {
              if (!scenesMap) continue;
              merged.experiences[expId] = {
                ...(merged.experiences[expId] ?? {}),
                ...scenesMap,
              };
            }
            for (const [expId, scenesMap] of Object.entries(browserDb.data.scenePoints ?? {}) as Array<
              [ExperienceId, Record<SceneId, StoredScenePoint[]> | undefined]
            >) {
              if (!scenesMap) continue;
              merged.scenePoints![expId] = {
                ...(merged.scenePoints![expId] ?? {}),
                ...scenesMap,
              };
            }
            browserDb.data = merged;
          }
          browserDb.write();
        }
      }
    } catch {
      // Continuar con datos locales de lowdb en navegador
    }
  }

  function applyToExperience(experience: ExperienceConfig) {
    ensureSnapshot(experience);
    const savedByScene = browserDb.data.experiences[experience.id];
    const savedPointsByScene = browserDb.data.scenePoints?.[experience.id];

    const validSceneIds = new Set(experience.scenes.map((scene) => scene.id));
    for (const scene of experience.scenes) {
      const savedLinks = savedByScene?.[scene.id];
      if (Array.isArray(savedLinks)) {
        scene.links = savedLinks
          .filter((item) => item && validSceneIds.has(item.nodeId))
          .map(storedToSceneLink);
      }
      const savedPoints = savedPointsByScene?.[scene.id];
      if (Array.isArray(savedPoints)) {
        const defaultPoints = defaultPointSnapshots.get(snapshotKey(experience.id, scene.id)) ?? [];
        const defaultByExpId = new Map(
          defaultPoints
            .filter((pt) => pt.experience?.id)
            .map((pt) => [pt.experience!.id, pt]),
        );
        scene.points = savedPoints
          .filter((item) => item && typeof item.label === 'string')
          .map((item) => {
            const point = storedToScenePoint(item);
            const fresh = point.experience?.id ? defaultByExpId.get(point.experience.id) : undefined;
            if (fresh?.experience) {
              point.experience = structuredClone(fresh.experience);
            }
            if (!point.audioSrc && fresh?.audioSrc) {
              point.audioSrc = fresh.audioSrc;
            }
            return point;
          });
      }
    }
  }

  function getScenePoints(experience: ExperienceConfig, sceneId: SceneId): StoredLinkPoint[] {
    const saved = browserDb.data.experiences[experience.id]?.[sceneId];
    if (Array.isArray(saved)) {
      return saved.map((item) => ({ ...item }));
    }
    const scene = experience.scenes.find((item) => item.id === sceneId);
    return (scene?.links ?? []).map(sceneLinkToStored);
  }

  function getSceneMarkers(experience: ExperienceConfig, sceneId: SceneId): StoredScenePoint[] {
    const saved = browserDb.data.scenePoints?.[experience.id]?.[sceneId];
    if (Array.isArray(saved)) {
      return saved.map((item) => structuredClone(item));
    }
    const scene = experience.scenes.find((item) => item.id === sceneId);
    return (scene?.points ?? []).map(scenePointToStored);
  }

  async function persistToDisk(): Promise<boolean> {
    if (!import.meta.env.DEV) return false;
    try {
      const res = await fetch(API_ENDPOINT, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(browserDb.data),
      });
      diskSyncAvailable = res.ok;
      return res.ok;
    } catch {
      diskSyncAvailable = false;
      return false;
    }
  }

  async function saveScenePoints(
    experience: ExperienceConfig,
    sceneId: SceneId,
    points: StoredLinkPoint[],
  ): Promise<{ persistedToDisk: boolean }> {
    ensureSnapshot(experience);
    const normalized = points.map((pt, index) => ({
      ...pt,
      id: pt.id || `pt-${pt.nodeId}-${index + 1}`,
      yaw: normalizeYawDeg(pt.yaw),
      pitch: clampPitchDeg(pt.pitch),
      arrivalYaw: normalizeYawDeg(pt.arrivalYaw),
      categoryLabel: pt.categoryLabel?.trim() || undefined,
    }));

    const expBucket = (browserDb.data.experiences[experience.id] ??= {});
    expBucket[sceneId] = normalized;
    browserDb.data.updatedAt = new Date().toISOString();
    browserDb.write();

    const scene = experience.scenes.find((item) => item.id === sceneId);
    if (scene) {
      scene.links = normalized.map(storedToSceneLink);
    }

    const persistedToDisk = await persistToDisk();
    return { persistedToDisk };
  }

  async function saveSceneMarkers(
    experience: ExperienceConfig,
    sceneId: SceneId,
    points: StoredScenePoint[],
  ): Promise<{ persistedToDisk: boolean }> {
    ensureSnapshot(experience);
    const normalized: StoredScenePoint[] = points.map((pt, index) => ({
      ...structuredClone(pt),
      id: pt.id || `sp-${index + 1}`,
      label: pt.label.trim() || `Punto #${index + 1}`,
      description: pt.description.trim(),
      yaw: normalizeYawDeg(pt.yaw),
      pitch: clampPitchDeg(pt.pitch),
    }));

    const root = (browserDb.data.scenePoints ??= {});
    const expBucket = (root[experience.id] ??= {});
    expBucket[sceneId] = normalized;
    browserDb.data.updatedAt = new Date().toISOString();
    browserDb.write();

    const scene = experience.scenes.find((item) => item.id === sceneId);
    if (scene) {
      scene.points = normalized.map(storedToScenePoint);
    }

    const persistedToDisk = await persistToDisk();
    return { persistedToDisk };
  }

  async function resetScenePoints(
    experience: ExperienceConfig,
    sceneId: SceneId,
  ): Promise<{ persistedToDisk: boolean }> {
    ensureSnapshot(experience);
    const expBucket = browserDb.data.experiences[experience.id];
    if (expBucket && sceneId in expBucket) {
      delete expBucket[sceneId];
    }
    const pointsBucket = browserDb.data.scenePoints?.[experience.id];
    if (pointsBucket && sceneId in pointsBucket) {
      delete pointsBucket[sceneId];
    }
    browserDb.data.updatedAt = new Date().toISOString();
    browserDb.write();

    const key = snapshotKey(experience.id, sceneId);
    const defaultLinks = defaultSnapshots.get(key);
    const defaultMarkers = defaultPointSnapshots.get(key);
    const scene = experience.scenes.find((item) => item.id === sceneId);
    if (scene) {
      if (defaultLinks) scene.links = cloneLinks(defaultLinks);
      if (defaultMarkers) scene.points = cloneScenePoints(defaultMarkers);
    }

    const persistedToDisk = await persistToDisk();
    return { persistedToDisk };
  }

  function exportJson(experience?: ExperienceConfig): string {
    const payload: PointsDatabaseSchema = structuredClone(browserDb.data);
    payload.updatedAt = new Date().toISOString();
    payload.scenePoints ??= {};
    if (experience) {
      const bucket = (payload.experiences[experience.id] ??= {});
      const markersBucket = (payload.scenePoints[experience.id] ??= {});
      for (const scene of experience.scenes) {
        if (!bucket[scene.id]) {
          bucket[scene.id] = scene.links.map(sceneLinkToStored);
        }
        if (!markersBucket[scene.id] && scene.points.length) {
          markersBucket[scene.id] = scene.points.map(scenePointToStored);
        }
      }
    }
    return JSON.stringify(payload, null, 2);
  }

  return {
    load,
    applyToExperience,
    getScenePoints,
    saveScenePoints,
    getSceneMarkers,
    saveSceneMarkers,
    resetScenePoints,
    exportJson,
    isDiskSyncAvailable: () => diskSyncAvailable,
  };
}

export type PointsDatabase = ReturnType<typeof createPointsDatabase>;
