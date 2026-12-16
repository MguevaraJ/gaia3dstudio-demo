export interface ChatWelcomeVoiceOptions {
  audioSrc?: string;
  maxVolume?: number;
  initialVolume?: number;
  initialMuted?: boolean;
  onSpeakingChange?: (speaking: boolean) => void;
}

export interface ChatWelcomeVoiceController {
  speak(_text?: string): void;
  stop(): void;
  isSpeaking(): boolean;
  setVolume(volume: number, muted: boolean): void;
  isSupported(): boolean;
}

const DEFAULT_WELCOME_AUDIO_SRC = './audios/gaia/chat-welcome.mp3';

export function createChatWelcomeVoice(
  options: ChatWelcomeVoiceOptions = {},
): ChatWelcomeVoiceController {
  const audioSrc = options.audioSrc ?? DEFAULT_WELCOME_AUDIO_SRC;
  const maxVolume = options.maxVolume ?? 0.96;

  let currentAudio: HTMLAudioElement | null = null;
  let volume = Math.max(0, Math.min(1, options.initialVolume ?? 0.75));
  let muted = Boolean(options.initialMuted);
  let speaking = false;

  function setSpeaking(next: boolean) {
    if (speaking === next) return;
    speaking = next;
    options.onSpeakingChange?.(next);
  }

  function effectiveVolume(): number {
    return muted || volume <= 0 ? 0 : Math.max(0, Math.min(1, maxVolume * volume));
  }

  function disposeCurrent() {
    if (!currentAudio) return;
    const target = currentAudio;
    currentAudio = null;
    target.onplaying = null;
    target.onended = null;
    target.onerror = null;
    target.pause();
    target.removeAttribute('src');
    target.load();
  }

  function stop() {
    disposeCurrent();
    setSpeaking(false);
  }

  function speak() {
    if (!audioSrc || muted || volume <= 0) {
      stop();
      return;
    }

    disposeCurrent();

    const audio = new Audio(audioSrc);
    audio.preload = 'auto';
    audio.volume = effectiveVolume();
    currentAudio = audio;

    const handleFinish = () => {
      if (currentAudio !== audio) return;
      disposeCurrent();
      setSpeaking(false);
    };

    audio.onplaying = () => {
      if (currentAudio === audio) setSpeaking(true);
    };
    audio.onended = handleFinish;
    audio.onerror = handleFinish;

    void audio.play().catch(() => {
      handleFinish();
    });
  }

  function setVolume(nextVolume: number, nextMuted: boolean) {
    volume = Math.max(0, Math.min(1, nextVolume));
    muted = nextMuted;
    if (muted || volume <= 0) {
      stop();
      return;
    }
    if (currentAudio) {
      currentAudio.volume = effectiveVolume();
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', stop);
  }

  return {
    speak,
    stop,
    isSpeaking: () => speaking,
    setVolume,
    isSupported: () => typeof Audio !== 'undefined',
  };
}
