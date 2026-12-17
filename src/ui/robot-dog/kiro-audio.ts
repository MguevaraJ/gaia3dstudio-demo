export interface KiroAudioController {
  playServoGrab: () => void;
  playSnapLock: () => void;
  playBootUp: () => void;
  playActionCue: () => void;
  dispose: () => void;
}

export function createKiroAudio(): KiroAudioController {
  let ctx: AudioContext | null = null;

  function ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    if (!ctx) ctx = new AudioCtor();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    return ctx;
  }

  function tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number,
    delay = 0,
  ) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.02, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  return {
    playServoGrab() {
      tone(190, 310, 0.22, 'triangle', 0.055);
      tone(420, 520, 0.14, 'sine', 0.03, 0.04);
    },
    playSnapLock() {
      tone(160, 72, 0.08, 'square', 0.045);
      tone(640, 920, 0.14, 'sine', 0.06, 0.03);
    },
    playBootUp() {
      tone(330, 330, 0.16, 'sine', 0.06, 0.0);
      tone(440, 440, 0.16, 'sine', 0.065, 0.11);
      tone(587.3, 587.3, 0.18, 'sine', 0.07, 0.22);
      tone(880, 1046.5, 0.34, 'triangle', 0.075, 0.34);
    },
    playActionCue() {
      tone(520, 740, 0.12, 'sine', 0.05);
    },
    dispose() {
      if (ctx) {
        void ctx.close().catch(() => undefined);
        ctx = null;
      }
    },
  };
}
