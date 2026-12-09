export interface VoiceNarratorOptions {
  maxVolume?: number;
  initialVolume?: number;
  initialMuted?: boolean;
  onPlaybackChange?: (playing: boolean) => void;
}

export interface VoiceNarratorController {
  play(src: string): void;
  stop(): void;
  setMasterVolume(volume: number, muted: boolean): void;
  isPlaying(): boolean;
}

export function createVoiceNarrator({
  maxVolume = 0.96,
  initialVolume = 0.75,
  initialMuted = false,
  onPlaybackChange,
}: VoiceNarratorOptions = {}): VoiceNarratorController {
  let currentAudio: HTMLAudioElement | null = null;
  let masterVolume = Math.max(0, Math.min(1, initialVolume));
  let muted = initialMuted;
  let playing = false;

  function setPlaying(next: boolean) {
    if (playing === next) return;
    playing = next;
    onPlaybackChange?.(playing);
  }

  function isEffectivelyMuted(): boolean {
    return muted || masterVolume <= 0;
  }

  function effectiveVolume(): number {
    return isEffectivelyMuted() ? 0 : Math.max(0, Math.min(1, maxVolume * masterVolume));
  }

  function disposeCurrent() {
    if (!currentAudio) return;
    const target = currentAudio;
    currentAudio = null;
    target.onended = null;
    target.onerror = null;
    target.pause();
    target.removeAttribute('src');
    target.load();
  }

  function stop() {
    disposeCurrent();
    setPlaying(false);
  }

  function play(src: string) {
    if (!src || isEffectivelyMuted()) {
      stop();
      return;
    }

    disposeCurrent();

    const audio = new Audio(src);
    audio.preload = 'auto';
    audio.volume = effectiveVolume();
    currentAudio = audio;

    const handleFinish = () => {
      if (currentAudio !== audio) return;
      disposeCurrent();
      setPlaying(false);
    };

    audio.onended = handleFinish;
    audio.onerror = handleFinish;

    setPlaying(true);
    void audio.play().catch(() => {
      handleFinish();
    });
  }

  function setMasterVolume(nextVolume: number, nextMuted: boolean) {
    masterVolume = Math.max(0, Math.min(1, nextVolume));
    muted = nextMuted;
    if (!currentAudio) return;
    if (isEffectivelyMuted()) {
      stop();
      return;
    }
    currentAudio.volume = effectiveVolume();
  }

  return {
    play,
    stop,
    setMasterVolume,
    isPlaying: () => playing,
  };
}
