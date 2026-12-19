import {
  AMBIENT_CHORD_HZ,
  MEDITATION_CUES,
  MEDITATION_SHORE_AUDIO,
  SEVEN_LIGHTS_COLORS,
  type MeditationExperienceId,
} from './meditation-data';

export interface MeditationSessionControls {
  togglePause(): void;
  toggleAmbient(): void;
  dispose(): void;
}

export interface MeditationSessionHudState {
  pauseLabel: string;
  ambientLabel: string;
  ambientActive: boolean;
  running: boolean;
}

export interface MeditationSessionOptions {
  host: HTMLElement;
  type: MeditationExperienceId;
  onSpeak: (audioSrc: string) => void;
  onStopVoice: () => void;
  onHudChange: (state: MeditationSessionHudState) => void;
}

function isReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function createMeditationSession(options: MeditationSessionOptions): MeditationSessionControls {
  return options.type === 'personal'
    ? createPersonalSession(options)
    : createCorporateSession(options);
}

function createPersonalSession({
  host,
  onSpeak,
  onStopVoice,
  onHudChange,
}: MeditationSessionOptions): MeditationSessionControls {
  const INTRO_1_END = 8;
  const INTRO_2_END = 16;
  const BREATH_CYCLE_SEC = 12;
  const BREATH_INHALE_SEC = 6;
  const BREATH_END = 64;
  const FEET_END = 72;
  const DURATION = 80;
  const reduced = isReducedMotion();

  const root = document.createElement('div');
  root.className = 'med-session med-session--personal';
  root.innerHTML = `
    <span class="med-session-kicker">GAIA · OCÉANO · 80 S</span>
    <h2 class="med-session-cue" aria-live="polite"></h2>
    <div class="med-breath-wrap" aria-hidden="true">
      <div class="med-breath-halo"></div>
      <div class="med-breath-orb">
        <span class="med-breath-clock">80 s</span>
      </div>
    </div>
  `;
  host.replaceChildren(root);

  const cueEl = root.querySelector('.med-session-cue') as HTMLElement;
  const orbEl = root.querySelector('.med-breath-orb') as HTMLElement;
  const haloEl = root.querySelector('.med-breath-halo') as HTMLElement;
  const clockEl = root.querySelector('.med-breath-clock') as HTMLElement;

  const water = new Audio(MEDITATION_SHORE_AUDIO);
  water.loop = true;
  water.volume = 0.42;

  let elapsed = 0;
  let last = performance.now();
  let running = true;
  let sound = true;
  let rafId = 0;
  let prevCueKey = '';

  function syncAudio() {
    if (running && sound) {
      void water.play().catch(() => {
        sound = false;
        emitHud();
      });
    } else {
      water.pause();
    }
  }

  function emitHud() {
    root.classList.toggle('is-paused', !running);
    onHudChange({
      pauseLabel: elapsed >= DURATION ? 'Repetir' : running ? 'Pausar' : 'Continuar',
      ambientLabel: sound ? 'Silenciar agua' : 'Activar agua',
      ambientActive: sound,
      running,
    });
  }

  function resolveCue(sec: number): { key: string; text: string; voice: string } {
    if (sec >= DURATION) {
      return { key: 'thanks', text: 'Gracias por este momento.', voice: MEDITATION_CUES.thanks };
    }
    if (sec < INTRO_1_END) {
      return { key: 'posture', text: 'Encuentra una postura cómoda.', voice: MEDITATION_CUES.posture };
    }
    if (sec < INTRO_2_END) {
      return { key: 'rhythm', text: 'Deja que el aire fluya a tu ritmo.', voice: MEDITATION_CUES.rhythm };
    }
    if (sec >= FEET_END) {
      return { key: 'return', text: 'Vuelve lentamente a tu entorno.', voice: MEDITATION_CUES.return };
    }
    if (sec >= BREATH_END) {
      return { key: 'feet', text: 'Siente el apoyo de tus pies.', voice: MEDITATION_CUES.feet };
    }
    const breathSec = sec - INTRO_2_END;
    const phase = breathSec % BREATH_CYCLE_SEC;
    const cycle = Math.floor(breathSec / BREATH_CYCLE_SEC);
    return phase < BREATH_INHALE_SEC
      ? { key: `inhale-${cycle}`, text: 'Inhala suavemente', voice: MEDITATION_CUES.inhale }
      : { key: `exhale-${cycle}`, text: 'Exhala sin esfuerzo', voice: MEDITATION_CUES.exhale };
  }

  function tick(now: number) {
    if (running) {
      elapsed = Math.min(DURATION, elapsed + Math.max(0, now - last) / 1000);
      clockEl.textContent = `${Math.ceil(DURATION - elapsed)} s`;

      const cue = resolveCue(elapsed);
      if (cue.key !== prevCueKey) {
        prevCueKey = cue.key;
        cueEl.textContent = cue.text;
        onSpeak(cue.voice);
      }

      if (!reduced) {
        const inBreath = elapsed >= INTRO_2_END && elapsed < BREATH_END;
        const phase = inBreath ? (elapsed - INTRO_2_END) % BREATH_CYCLE_SEC : 0;
        const scale = !inBreath
          ? 0.82
          : 0.94 - 0.14 * Math.cos((phase * Math.PI) / BREATH_INHALE_SEC);
        orbEl.style.transform = `scale(${scale.toFixed(4)})`;
        haloEl.style.transform = `scale(${(scale * 1.16).toFixed(4)})`;
      }

      if (elapsed >= DURATION) {
        running = false;
        syncAudio();
        emitHud();
      }
    }
    last = now;
    rafId = window.requestAnimationFrame(tick);
  }

  function onVisibilityChange() {
    if (document.hidden && running) {
      running = false;
      onStopVoice();
      syncAudio();
      emitHud();
    }
  }

  document.addEventListener('visibilitychange', onVisibilityChange);
  syncAudio();
  emitHud();
  rafId = window.requestAnimationFrame(tick);

  return {
    togglePause() {
      if (elapsed >= DURATION) {
        elapsed = 0;
        prevCueKey = '';
      }
      running = !running;
      if (!running) {
        onStopVoice();
      } else {
        prevCueKey = '';
      }
      last = performance.now();
      syncAudio();
      emitHud();
    },
    toggleAmbient() {
      sound = !sound;
      syncAudio();
      emitHud();
    },
    dispose() {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      water.pause();
      water.removeAttribute('src');
      water.load();
      host.replaceChildren();
    },
  };
}

function createCorporateSession({
  host,
  onSpeak,
  onStopVoice,
  onHudChange,
}: MeditationSessionOptions): MeditationSessionControls {
  const PREP_SEC = 16;
  const LIGHT_CYCLE_SEC = 12;
  const INHALE_SEC = 6;
  const EXHALE_SEC = LIGHT_CYCLE_SEC - INHALE_SEC;
  const DURATION = PREP_SEC + SEVEN_LIGHTS_COLORS.length * LIGHT_CYCLE_SEC + 7;
  const reduced = isReducedMotion();

  const sparksHtml = Array.from({ length: 22 }, (_, j) => {
    const left = ((j * 83) % 140) - 20;
    const top = (j * 47) % 104;
    const delay = -(j * 0.71);
    const dur = 4 + (j % 6);
    return `<span class="med-seven-spark" style="left:${left}%;top:${top}%;animation-delay:${delay.toFixed(2)}s;animation-duration:${dur}s"></span>`;
  }).join('');

  const lightsHtml = SEVEN_LIGHTS_COLORS.map(
    (c) => `<i class="med-seven-light" style="--light-c:${c}"></i>`,
  ).join('');

  const root = document.createElement('div');
  root.className = 'med-session med-session--corporate';
  root.innerHTML = `
    <div class="med-seven-track" aria-hidden="true">
      <b class="med-seven-orbit"></b>
      <b class="med-seven-orbit med-seven-orbit--alt"></b>
      <div class="med-seven-plinth"></div>
      ${sparksHtml}
      ${lightsHtml}
    </div>
    <div class="med-seven-guide">
      <span class="med-session-kicker">GAIA · SIETE LUCES</span>
      <h2 class="med-session-cue" aria-live="polite"></h2>
      <p class="med-seven-message"></p>
      <span class="med-seven-clock">1:47</span>
    </div>
  `;
  host.replaceChildren(root);

  const points = Array.from(root.querySelectorAll<HTMLElement>('.med-seven-light'));
  const stepEl = root.querySelector('.med-session-kicker') as HTMLElement;
  const cueEl = root.querySelector('.med-session-cue') as HTMLElement;
  const msgEl = root.querySelector('.med-seven-message') as HTMLElement;
  const clockEl = root.querySelector('.med-seven-clock') as HTMLElement;

  let elapsed = 0;
  let last = performance.now();
  let running = true;
  let sound = true;
  let ctx: AudioContext | null = null;
  let gain: GainNode | null = null;
  let rafId = 0;
  let prevState = '';

  function ensureAmbientAudio() {
    if (!ctx) {
      ctx = new AudioContext();
      gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(ctx.destination);
      for (const freq of AMBIENT_CHORD_HZ) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        osc.connect(gain);
        osc.start();
      }
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  }

  function syncAudio() {
    if (running && sound) {
      ensureAmbientAudio();
    }
    if (ctx && gain) {
      gain.gain.setTargetAtTime(running && sound ? 0.018 : 0, ctx.currentTime, 0.22);
    }
  }

  function emitHud() {
    root.classList.toggle('is-paused', !running);
    onHudChange({
      pauseLabel: elapsed >= DURATION ? 'Repetir' : running ? 'Pausar' : 'Continuar',
      ambientLabel: sound ? 'Apagar ambiente' : 'Activar ambiente',
      ambientActive: sound,
      running,
    });
  }

  function render() {
    const time = elapsed - PREP_SEC;
    const prep = time < 0;
    const index = prep ? -1 : Math.floor(time / LIGHT_CYCLE_SEC);
    const done = !prep && index >= SEVEN_LIGHTS_COLORS.length;
    const phase = prep ? 0 : ((time % LIGHT_CYCLE_SEC) + LIGHT_CYCLE_SEC) % LIGHT_CYCLE_SEC;
    const key = prep ? 'seven' : done ? 'thank' : phase < INHALE_SEC ? 'inhale' : 'exhale';
    const state = prep ? 'prep' : done ? 'done' : `${index}-${key}`;

    if (state !== prevState) {
      prevState = state;
      stepEl.textContent =
        prep || done ? 'GAIA · SIETE LUCES' : `LUZ 0${index + 1} / 07`;
      cueEl.textContent = prep
        ? 'Este momento es para ti.'
        : done
          ? 'Gracias por este momento.'
          : key === 'inhale'
            ? 'Inhala suavemente'
            : 'Exhala sin esfuerzo';
      msgEl.textContent = prep
        ? 'Una pausa para aliviar el estrés y la ansiedad. Relaja los hombros y lleva la atención a tu respiración.'
        : done
          ? 'Vuelve a tu día con calma.'
          : 'Sigue la luz a tu ritmo, sin forzar la respiración.';

      points.forEach((el, j) => {
        el.classList.toggle('is-lit', !prep && j <= index);
        el.classList.toggle('is-active', !prep && !done && j === index);
      });

      if (key === 'seven') onSpeak(MEDITATION_CUES.sevenIntro);
      else if (key === 'thank') onSpeak(MEDITATION_CUES.thanks);
      else if (key === 'inhale') onSpeak(MEDITATION_CUES.inhale);
      else onSpeak(MEDITATION_CUES.exhale);
    }

    if (!reduced && !prep && !done && points[index]) {
      const progress = phase < INHALE_SEC ? phase / INHALE_SEC : (LIGHT_CYCLE_SEC - phase) / EXHALE_SEC;
      const size = 0.65 + 0.65 * (1 - Math.cos(Math.PI * progress));
      points[index].style.setProperty('--size', size.toFixed(4));
    }

    const left = Math.max(0, Math.ceil(DURATION - elapsed));
    clockEl.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  }

  function tick(now: number) {
    elapsed = Math.min(DURATION, elapsed + Math.max(0, now - last) / 1000);
    last = now;
    render();
    if (elapsed >= DURATION) {
      running = false;
      syncAudio();
      emitHud();
      return;
    }
    rafId = window.requestAnimationFrame(tick);
  }

  function pause() {
    running = false;
    window.cancelAnimationFrame(rafId);
    onStopVoice();
    syncAudio();
    emitHud();
  }

  function onVisibilityChange() {
    if (document.hidden && running) pause();
  }

  document.addEventListener('visibilitychange', onVisibilityChange);
  syncAudio();
  emitHud();
  render();
  rafId = window.requestAnimationFrame(tick);

  return {
    togglePause() {
      if (running) {
        pause();
        return;
      }
      if (elapsed >= DURATION) {
        elapsed = 0;
        prevState = '';
      }
      running = true;
      last = performance.now();
      syncAudio();
      emitHud();
      rafId = window.requestAnimationFrame(tick);
    },
    toggleAmbient() {
      sound = !sound;
      syncAudio();
      emitHud();
    },
    dispose() {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (ctx) {
        void ctx.close();
        ctx = null;
        gain = null;
      }
      host.replaceChildren();
    },
  };
}
