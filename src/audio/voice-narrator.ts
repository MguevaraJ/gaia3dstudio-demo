export type VoiceNarratorStatus = 'idle' | 'loading' | 'playing';

export interface VoiceNarratorOptions {
  maxVolume?: number;
  initialVolume?: number;
  initialMuted?: boolean;
  onPlaybackChange?: (playing: boolean) => void;
  onStatusChange?: (status: VoiceNarratorStatus) => void;
}

export interface VoiceNarratorController {
  play(src: string | readonly string[]): void;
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
  let pendingQueue: string[] = [];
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
    pendingQueue = [];
    disposeCurrent();
    setStatus('idle');
  }

  function startTrack(src: string) {
    disposeCurrent();

    const audio = new Audio(src);
    audio.preload = 'auto';
    audio.volume = effectiveVolume();
    currentAudio = audio;

    const advanceOrFinish = (advance: boolean) => {
      if (currentAudio !== audio) return;
      if (advance && pendingQueue.length > 0 && !isEffectivelyMuted()) {
        const nextSrc = pendingQueue.shift()!;
        startTrack(nextSrc);
        return;
      }
      pendingQueue = [];
      disposeCurrent();
      setStatus('idle');
    };

    audio.onplaying = () => {
      if (currentAudio === audio) setStatus('playing');
    };
    audio.onwaiting = () => {
      if (currentAudio === audio) setStatus('loading');
    };
    audio.onended = () => advanceOrFinish(true);
    audio.onerror = () => advanceOrFinish(false);

    setStatus('loading');
    void audio.play().catch(() => {
      advanceOrFinish(false);
    });
  }

  function play(src: string | readonly string[]) {
    const tracks = (Array.isArray(src) ? src : [src]).filter(Boolean);
    if (tracks.length === 0 || isEffectivelyMuted()) {
      stop();
      return;
    }

    pendingQueue = tracks.slice(1);
    startTrack(tracks[0]);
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
