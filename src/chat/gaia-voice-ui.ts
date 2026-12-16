import { createGaiaTourTools, type GaiaTourToolsDeps } from './gaia-tour-tools';
import {
  createVoiceAgentClient,
  type VoiceAgentMode,
  type VoiceAgentState,
  type VoiceTranscriptMessage,
} from './voice-agent-client';

export type GaiaVoiceCallState = 'idle' | 'connecting' | 'listening' | 'speaking' | 'muted';

export interface GaiaVoiceUiOptions {
  banner: HTMLElement;
  triggerButton: HTMLButtonElement;
  chatHeader?: HTMLElement;
  chatMessages: HTMLElement;
  toolsDeps: GaiaTourToolsDeps;
  onActiveChange?: (active: boolean) => void;
  onVoiceStateChange?: (state: GaiaVoiceCallState) => void;
  onBeforeStart?: () => void;
}

export interface GaiaVoiceUiController {
  setEnabled(enabled: boolean): void;
  isConfigured(): boolean;
  isCallActive(): boolean;
  sendChatMessage(text: string): Promise<boolean>;
  syncContext(): void;
  setOutputVolume(volume: number, muted: boolean): void;
  stop(): Promise<void>;
}

const VOICE_WAVE_ICON = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  <path d="M12 4v16"/>
  <path d="M8 8v8"/>
  <path d="M16 8v8"/>
  <path d="M4 11v2"/>
  <path d="M20 11v2"/>
</svg>`;

const HANGUP_ICON = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  <path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"/>
  <line x1="22" y1="2" x2="2" y2="22"/>
</svg>`;

const MIC_ON_ICON = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  <rect x="9" y="2" width="6" height="12" rx="3"/>
  <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3"/>
</svg>`;

const MIC_OFF_ICON = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  <line x1="2" y1="2" x2="22" y2="22"/>
  <path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2"/>
  <path d="M5 10v2a7 7 0 0 0 12 5"/>
  <path d="M15 9.34V5a3 3 0 0 0-5.68-1.33"/>
  <path d="M9 9v3a3 3 0 0 0 5.12 2.12"/>
  <line x1="12" y1="19" x2="12" y2="22"/>
</svg>`;

const CLOSE_ICON = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false">
  <path d="M18 6 6 18M6 6l12 12"/>
</svg>`;

export function createGaiaVoiceUi(options: GaiaVoiceUiOptions): GaiaVoiceUiController {
  const {
    banner,
    triggerButton,
    chatHeader,
    chatMessages,
    toolsDeps,
    onActiveChange,
    onVoiceStateChange,
    onBeforeStart,
  } = options;

  const tools = createGaiaTourTools(toolsDeps);
  let enabled = false;
  let lastVoiceActive = false;
  let lastCallState: GaiaVoiceCallState = 'idle';
  let typingBubble: HTMLElement | null = null;
  let lastSentUserText = '';
  let lastSentUserAt = 0;
  let pendingTextStart: Promise<boolean> | null = null;
  let awaitingInitialGreeting = false;
  let greetingFallbackTimer: number | undefined;
  let queuedTextMessages: string[] = [];

  banner.className = 'gaia-voice-banner';
  banner.dataset.state = 'idle';
  banner.hidden = true;
  banner.innerHTML = `
    <div class="gaia-voice-indicator" aria-hidden="true">
      <span class="gaia-voice-wave"></span>
      <span class="gaia-voice-wave"></span>
      <span class="gaia-voice-wave"></span>
      <span class="gaia-voice-wave"></span>
    </div>
    <div class="gaia-voice-copy">
      <span class="gaia-voice-status" role="status" aria-live="polite"></span>
    </div>
    <div class="gaia-voice-controls">
      <button type="button" class="gaia-voice-mute" aria-label="Silenciar micrófono" aria-pressed="false" hidden>
        ${MIC_ON_ICON}
      </button>
      <button type="button" class="gaia-voice-hangup" aria-label="Finalizar voz en vivo" hidden>
        ${HANGUP_ICON}
        <span>Colgar</span>
      </button>
      <button type="button" class="gaia-voice-dismiss" aria-label="Cerrar aviso" hidden>
        ${CLOSE_ICON}
      </button>
    </div>
  `;

  const statusEl = banner.querySelector<HTMLElement>('.gaia-voice-status')!;
  const muteBtn = banner.querySelector<HTMLButtonElement>('.gaia-voice-mute')!;
  const hangupBtn = banner.querySelector<HTMLButtonElement>('.gaia-voice-hangup')!;
  const dismissBtn = banner.querySelector<HTMLButtonElement>('.gaia-voice-dismiss')!;
  const headerBadge = chatHeader?.querySelector<HTMLElement>('#gaia-chat-status-badge') ?? null;

  function clearTypingIndicator() {
    typingBubble?.remove();
    typingBubble = null;
  }

  function showTypingIndicator() {
    clearTypingIndicator();
    const typing = document.createElement('p');
    typing.className = 'gaia-typing';
    typing.setAttribute('aria-label', 'Gaia está escribiendo');
    typing.innerHTML = '<span></span><span></span><span></span>';
    chatMessages.append(typing);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    typingBubble = typing;
  }

  function resetQueuedTextState() {
    awaitingInitialGreeting = false;
    window.clearTimeout(greetingFallbackTimer);
    queuedTextMessages = [];
  }

  function flushQueuedTextMessages() {
    if (!queuedTextMessages.length) return;
    const pending = queuedTextMessages.splice(0);
    const combined = pending.join('\n');
    const sent = client.sendText(combined);
    if (!sent) {
      clearTypingIndicator();
    }
  }

  function appendTranscriptBubble(msg: VoiceTranscriptMessage) {
    if (
      msg.source === 'user' &&
      msg.text === lastSentUserText &&
      Date.now() - lastSentUserAt < 4000
    ) {
      lastSentUserText = '';
      return;
    }
    if (msg.source === 'ai' && awaitingInitialGreeting && client.getMode() === 'text') {
      awaitingInitialGreeting = false;
      window.clearTimeout(greetingFallbackTimer);
      window.setTimeout(flushQueuedTextMessages, 80);
      return;
    }
    if (msg.source === 'ai') {
      clearTypingIndicator();
    }
    const bubble = document.createElement('p');
    bubble.className = msg.source === 'user' ? 'gaia-user-message' : 'gaia-bot-message';
    const author = document.createElement('span');
    author.className = 'sr-only';
    author.textContent = msg.source === 'user'
      ? `${toolsDeps.getVisitorName() || 'Tú'}: `
      : 'Gaia: ';
    bubble.append(author, msg.text);
    chatMessages.append(bubble);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function renderState(state: VoiceAgentState, detail?: string, mode: VoiceAgentMode | null = client.getMode()) {
    const voiceActive = mode === 'voice' && (state === 'connecting' || state === 'listening' || state === 'speaking');
    const textConnecting = mode === 'text' && state === 'connecting';

    banner.dataset.state = voiceActive || state === 'error' ? state : 'idle';
    if (chatHeader) {
      chatHeader.dataset.voiceState = voiceActive ? state : 'idle';
    }

    if (state === 'error' || state === 'idle') {
      clearTypingIndicator();
      resetQueuedTextState();
    }

    const showBanner = enabled && (voiceActive || state === 'error');
    banner.hidden = !showBanner;

    if (voiceActive !== lastVoiceActive) {
      lastVoiceActive = voiceActive;
      onActiveChange?.(voiceActive);
    }

    const callState: GaiaVoiceCallState = !voiceActive
      ? 'idle'
      : state === 'connecting'
        ? 'connecting'
        : state === 'speaking'
          ? 'speaking'
          : client.isMuted()
            ? 'muted'
            : 'listening';
    if (callState !== lastCallState) {
      lastCallState = callState;
      onVoiceStateChange?.(callState);
    }

    muteBtn.hidden = !voiceActive;
    hangupBtn.hidden = !voiceActive;
    dismissBtn.hidden = state !== 'error';

    triggerButton.dataset.voiceState = voiceActive ? state : 'idle';
    triggerButton.disabled = !enabled || (voiceActive && state === 'connecting');
    triggerButton.setAttribute('aria-pressed', String(voiceActive));
    triggerButton.innerHTML = voiceActive ? HANGUP_ICON : VOICE_WAVE_ICON;
    triggerButton.setAttribute(
      'aria-label',
      voiceActive ? 'Finalizar conversación por voz con Gaia' : 'Hablar en vivo con Gaia',
    );
    triggerButton.title = voiceActive
      ? 'Finalizar voz en vivo'
      : client.isConfigured()
        ? 'Hablar en vivo con Gaia'
        : 'Voz en vivo pendiente de configurar';

    if (voiceActive && state === 'connecting') {
      statusEl.textContent = detail || 'Conectando con Gaia…';
      if (headerBadge) headerBadge.textContent = 'Conectando';
    } else if (voiceActive && state === 'listening') {
      statusEl.textContent = client.isMuted()
        ? 'Micrófono silenciado'
        : (detail || 'Gaia te escucha…');
      if (headerBadge) headerBadge.textContent = client.isMuted() ? 'Silenciado' : 'Escuchando';
    } else if (voiceActive && state === 'speaking') {
      statusEl.textContent = 'Gaia está hablando…';
      if (headerBadge) headerBadge.textContent = 'Hablando';
    } else if (textConnecting) {
      statusEl.textContent = '';
      if (headerBadge) headerBadge.textContent = 'Conectando';
    } else if (state === 'error') {
      statusEl.textContent = detail || 'No se pudo conectar con Gaia.';
      if (headerBadge) headerBadge.textContent = 'En línea';
    } else {
      statusEl.textContent = '';
      if (headerBadge) headerBadge.textContent = 'En línea';
    }
  }

  function renderMute(muted: boolean) {
    muteBtn.setAttribute('aria-pressed', String(muted));
    muteBtn.setAttribute('aria-label', muted ? 'Activar micrófono' : 'Silenciar micrófono');
    muteBtn.innerHTML = muted ? MIC_OFF_ICON : MIC_ON_ICON;
    if (client.getState() === 'listening') {
      statusEl.textContent = muted ? 'Micrófono silenciado' : 'Gaia te escucha…';
      if (headerBadge) headerBadge.textContent = muted ? 'Silenciado' : 'Escuchando';
      if (client.isVoiceActive()) {
        const nextCallState: GaiaVoiceCallState = muted ? 'muted' : 'listening';
        if (nextCallState !== lastCallState) {
          lastCallState = nextCallState;
          onVoiceStateChange?.(nextCallState);
        }
      }
    }
  }

  const client = createVoiceAgentClient({
    clientTools: tools.clientTools,
    getInitialContext: tools.buildContextSnapshot,
    onStateChange: renderState,
    onMessage: appendTranscriptBubble,
    onMuteChange: renderMute,
  });

  function toggleVoiceSession() {
    if (!enabled) return;
    if (client.isVoiceActive()) {
      void client.stop();
      return;
    }
    clearTypingIndicator();
    resetQueuedTextState();
    onBeforeStart?.();
    void client.start('voice');
  }

  async function ensureTextSession(): Promise<boolean> {
    if (client.isActive()) {
      if (pendingTextStart) return pendingTextStart;
      return true;
    }
    if (!pendingTextStart) {
      awaitingInitialGreeting = true;
      window.clearTimeout(greetingFallbackTimer);
      pendingTextStart = client.start('text').finally(() => {
        pendingTextStart = null;
      });
    }
    const ok = await pendingTextStart;
    if (!ok) {
      resetQueuedTextState();
      return false;
    }
    if (awaitingInitialGreeting) {
      window.clearTimeout(greetingFallbackTimer);
      greetingFallbackTimer = window.setTimeout(() => {
        awaitingInitialGreeting = false;
        flushQueuedTextMessages();
      }, 1800);
    } else {
      flushQueuedTextMessages();
    }
    return true;
  }

  triggerButton.addEventListener('click', toggleVoiceSession);
  hangupBtn.addEventListener('click', () => {
    if (client.isActive()) void client.stop();
  });
  muteBtn.addEventListener('click', () => {
    if (!client.isActive()) return;
    client.toggleMute();
  });
  dismissBtn.addEventListener('click', () => {
    renderState('idle');
  });

  window.addEventListener('pagehide', () => {
    if (client.isActive()) void client.stop();
  });

  renderState('idle');

  return {
    setEnabled(nextEnabled: boolean) {
      enabled = nextEnabled;
      triggerButton.hidden = !nextEnabled;
      if (!nextEnabled) {
        banner.hidden = true;
        if (client.isActive()) {
          void client.stop();
        }
      } else {
        renderState(client.getState());
      }
    },
    isConfigured() {
      return client.isConfigured();
    },
    isCallActive() {
      return client.isVoiceActive();
    },
    async sendChatMessage(text: string) {
      const trimmed = text.trim();
      if (!enabled || !trimmed || !client.isConfigured()) return false;

      appendTranscriptBubble({ source: 'user', text: trimmed });
      lastSentUserText = trimmed;
      lastSentUserAt = Date.now();
      showTypingIndicator();

      if (client.isActive() && !pendingTextStart && !awaitingInitialGreeting) {
        const sent = client.sendText(trimmed);
        if (!sent) {
          clearTypingIndicator();
        }
        return true;
      }

      queuedTextMessages.push(trimmed);
      const connected = await ensureTextSession();
      if (!connected) {
        clearTypingIndicator();
        return true;
      }
      if (!awaitingInitialGreeting) {
        flushQueuedTextMessages();
      }
      return true;
    },
    syncContext() {
      if (!enabled || !client.isActive()) return;
      client.sendContext(tools.buildContextSnapshot());
    },
    setOutputVolume(volume: number, muted: boolean) {
      client.setOutputVolume(volume, muted);
    },
    stop() {
      return client.stop();
    },
  };
}
