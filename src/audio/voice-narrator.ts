export type VoiceNarratorStatus = 'idle' | 'loading' | 'playing';

export interface VoiceNarratorOptions {
  maxVolume?: number;
  initialVolume?: number;
  initialMuted?: boolean;
  onPlaybackChange?: (playing: boolean) => void;
  onStatusChange?: (status: VoiceNarratorStatus) => void;
}

export interface VoiceNarratorController {
  play(src: string): void;
  stop(): void;
  setMasterVolume(volume: number, muted: boolean): void;
  isPlaying(): boolean;
  getStatus(): VoiceNarratorStatus;
}

export function createVoiceNarrator({
  maxVolume = 0.96,
  initialVolume = 0.75,
  initialMuted = false,
  onPlaybackChange,
  onStatusChange,
}: VoiceNarratorOptions = {}): VoiceNarratorController {
  let currentAudio: HTMLAudioElement | null = null;
  let masterVolume = Math.max(0, Math.min(1, initialVolume));
  let muted = initialMuted;
  let status: VoiceNarratorStatus = 'idle';

  function setStatus(next: VoiceNarratorStatus) {
    if (status === next) return;
    const wasPlaying = status === 'playing';
    status = next;
    onStatusChange?.(status);
    const isNowPlaying = status === 'playing';
    if (wasPlaying !== isNowPlaying) {
      onPlaybackChange?.(isNowPlaying);
    }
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
    target.onplaying = null;
    target.onwaiting = null;
    target.onended = null;
    target.onerror = null;
    target.pause();
    target.removeAttribute('src');
    target.load();
  }

  function stop() {
    disposeCurrent();
    setStatus('idle');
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
      setStatus('idle');
    };

    audio.onplaying = () => {
      if (currentAudio === audio) setStatus('playing');
    };
    audio.onwaiting = () => {
      if (currentAudio === audio) setStatus('loading');
    };
    audio.onended = handleFinish;
    audio.onerror = handleFinish;

    setStatus('loading');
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
    isPlaying: () => status === 'playing',
    getStatus: () => status,
  };
}
