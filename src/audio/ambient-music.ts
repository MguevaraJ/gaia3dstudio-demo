import type { ExperienceConfig, SceneCategory, SceneId } from '../tour/manifest';

export interface AmbientMusicOptions {
  maxVolume?: number;
  fadeMs?: number;
  initialVolume?: number;
  initialMuted?: boolean;
}

export interface AmbientMusicController {
  setExperience(experience: ExperienceConfig): void;
  setScene(sceneId: SceneId): void;
  hasAudio(): boolean;
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  toggleMute(): boolean;
  isMuted(): boolean;
  setDucking(ducked: boolean): void;
}

export function createAmbientMusicController({
  maxVolume = 0.48,
  fadeMs = 420,
  initialVolume = 0.75,
  initialMuted = false,
}: AmbientMusicOptions = {}): AmbientMusicController {
  const categoryByScene = new Map<SceneId, SceneCategory>();
  const fadeFrames = new Map<HTMLAudioElement, number>();

  let activeExperienceId: string | null = null;
  let hasCategoryAudio = false;
  let activeCategoryId: string | null = null;
  let activeSrc: string | null = null;
  let currentAudio: HTMLAudioElement | null = null;
  let masterVolume = Math.max(0, Math.min(1, initialVolume));
  let muted = initialMuted;
  let ducked = false;
  let gestureListenerBound = false;

  function isEffectivelyMuted(): boolean {
    return muted || masterVolume <= 0;
  }

  function effectiveVolume(): number {
    const base = maxVolume * masterVolume;
    return ducked ? base * 0.22 : base;
  }

  function cancelFade(audio: HTMLAudioElement) {
    const frame = fadeFrames.get(audio);
    if (frame !== undefined) {
      window.cancelAnimationFrame(frame);
      fadeFrames.delete(audio);
    }
  }

  function disposeAudio(audio: HTMLAudioElement) {
    cancelFade(audio);
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }

  function rampVolume(
    audio: HTMLAudioElement,
    toVolume: number,
    durationMs: number,
    onDone?: () => void,
  ) {
    cancelFade(audio);
    const fromVolume = audio.volume;
    if (durationMs <= 0 || Math.abs(toVolume - fromVolume) < 0.005) {
      audio.volume = Math.max(0, Math.min(1, toVolume));
      onDone?.();
      return;
    }
    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - (1 - progress) * (1 - progress);
      audio.volume = Math.max(0, Math.min(1, fromVolume + (toVolume - fromVolume) * eased));
      if (progress < 1) {
        fadeFrames.set(audio, window.requestAnimationFrame(step));
      } else {
        fadeFrames.delete(audio);
        onDone?.();
      }
    };
    fadeFrames.set(audio, window.requestAnimationFrame(step));
  }

  function fadeOutAndDispose(audio: HTMLAudioElement, durationMs = fadeMs) {
    if (audio.paused || audio.volume === 0) {
      disposeAudio(audio);
      return;
    }
    rampVolume(audio, 0, durationMs, () => disposeAudio(audio));
  }

  function bindUnlockOnNextGesture() {
    if (gestureListenerBound) return;
    gestureListenerBound = true;
    const unlock = () => {
      gestureListenerBound = false;
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      if (!isEffectivelyMuted() && currentAudio && currentAudio.paused) {
        void playAndFadeIn(currentAudio, fadeMs);
      }
    };
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true, passive: true });
  }

  async function playAndFadeIn(audio: HTMLAudioElement, durationMs = fadeMs) {
    try {
      await audio.play();
    } catch {
      if (audio === currentAudio && !isEffectivelyMuted()) {
        bindUnlockOnNextGesture();
      }
      return;
    }
    if (audio !== currentAudio) {
      disposeAudio(audio);
      return;
    }
    if (isEffectivelyMuted()) {
      audio.pause();
      audio.volume = 0;
      return;
    }
    rampVolume(audio, effectiveVolume(), durationMs);
  }

  function setExperience(experience: ExperienceConfig) {
    if (activeExperienceId === experience.id) return;
    activeExperienceId = experience.id;
    categoryByScene.clear();
    for (const category of experience.categories ?? []) {
      if (!category.audioSrc) continue;
      for (const sceneId of category.sceneIds) {
        categoryByScene.set(sceneId, category);
      }
    }
    hasCategoryAudio = categoryByScene.size > 0;
    activeCategoryId = null;
    activeSrc = null;
    if (currentAudio) {
      fadeOutAndDispose(currentAudio, 220);
      currentAudio = null;
    }
  }

  function setScene(sceneId: SceneId) {
    if (!hasCategoryAudio) return;
    const category = categoryByScene.get(sceneId);
    const nextCategoryId = category?.id ?? null;
    const nextSrc = category?.audioSrc ?? null;

    if (nextCategoryId === activeCategoryId && nextSrc === activeSrc) {
      if (!isEffectivelyMuted() && currentAudio && currentAudio.paused) {
        void playAndFadeIn(currentAudio, 260);
      }
      return;
    }

    activeCategoryId = nextCategoryId;
    activeSrc = nextSrc;

    if (currentAudio) {
      fadeOutAndDispose(currentAudio, fadeMs);
      currentAudio = null;
    }
    if (!nextSrc) return;

    const nextAudio = new Audio(nextSrc);
    nextAudio.loop = true;
    nextAudio.preload = 'auto';
    nextAudio.volume = 0;
    currentAudio = nextAudio;

    if (!isEffectivelyMuted()) {
      void playAndFadeIn(nextAudio, fadeMs);
    }
  }

  function syncPlaybackState() {
    if (!currentAudio) {
      if (!isEffectivelyMuted() && activeSrc) {
        const nextAudio = new Audio(activeSrc);
        nextAudio.loop = true;
        nextAudio.preload = 'auto';
        nextAudio.volume = 0;
        currentAudio = nextAudio;
        void playAndFadeIn(nextAudio, 240);
      }
      return;
    }

    if (isEffectivelyMuted()) {
      const target = currentAudio;
      rampVolume(target, 0, 180, () => {
        if (isEffectivelyMuted() && currentAudio === target) {
          target.pause();
        }
      });
    } else if (currentAudio.paused) {
      void playAndFadeIn(currentAudio, 240);
    } else {
      rampVolume(currentAudio, effectiveVolume(), 120);
    }
  }

  function setVolume(nextVolume: number) {
    masterVolume = Math.max(0, Math.min(1, nextVolume));
    syncPlaybackState();
  }

  function setMuted(nextMuted: boolean) {
    muted = nextMuted;
    syncPlaybackState();
  }

  function toggleMute(): boolean {
    setMuted(!muted);
    return isEffectivelyMuted();
  }

  function setDucking(nextDucked: boolean) {
    if (ducked === nextDucked) return;
    ducked = nextDucked;
    if (!isEffectivelyMuted() && currentAudio && !currentAudio.paused) {
      rampVolume(currentAudio, effectiveVolume(), 260);
    }
  }

  return {
    setExperience,
    setScene,
    hasAudio: () => hasCategoryAudio,
    setVolume,
    setMuted,
    toggleMute,
    isMuted: isEffectivelyMuted,
    setDucking,
  };
}
