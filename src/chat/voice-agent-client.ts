import { Conversation } from '@elevenlabs/client';
import type { GaiaClientToolHandler } from './gaia-tour-tools';

export type VoiceAgentState = 'idle' | 'connecting' | 'listening' | 'speaking' | 'error';
export type VoiceAgentMode = 'voice' | 'text';

export interface VoiceTranscriptMessage {
  source: 'user' | 'ai';
  text: string;
}

export interface VoiceAgentClientOptions {
  tokenUrl?: string;
  agentId?: string;
  supabaseAnonKey?: string;
  clientTools: Record<string, GaiaClientToolHandler>;
  getInitialContext?: () => string;
  onStateChange?: (state: VoiceAgentState, detail?: string, mode?: VoiceAgentMode | null) => void;
  onMessage?: (message: VoiceTranscriptMessage) => void;
  onMuteChange?: (muted: boolean) => void;
}

export interface VoiceAgentClient {
  isConfigured(): boolean;
  getState(): VoiceAgentState;
  getMode(): VoiceAgentMode | null;
  isActive(): boolean;
  isVoiceActive(): boolean;
  isMuted(): boolean;
  start(mode?: VoiceAgentMode): Promise<boolean>;
  stop(): Promise<void>;
  setMuted(muted: boolean): void;
  toggleMute(): boolean;
  setOutputVolume(volume: number, muted: boolean): void;
  sendText(text: string): boolean;
  sendContext(text: string): void;
}

function readEnvTokenUrl(): string {
  const value = import.meta.env.VITE_GAIA_VOICE_TOKEN_URL;
  return typeof value === 'string' ? value.trim() : '';
}

function readEnvAgentId(): string {
  const value = import.meta.env.VITE_GAIA_AGENT_ID;
  return typeof value === 'string' ? value.trim() : '';
}

function readEnvSupabaseAnonKey(): string {
  const value = import.meta.env.VITE_SUPABASE_ANON_KEY;
  return typeof value === 'string' ? value.trim() : '';
}

function sanitizeAiTranscript(raw: string): string {
  return raw
    .replace(/\[[^\]\n]{1,40}\]/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function createVoiceAgentClient(options: VoiceAgentClientOptions): VoiceAgentClient {
  const tokenUrl = options.tokenUrl?.trim() || readEnvTokenUrl();
  const agentId = options.agentId?.trim() || readEnvAgentId();
  const supabaseAnonKey = options.supabaseAnonKey?.trim() || readEnvSupabaseAnonKey();

  let session: Conversation | null = null;
  let state: VoiceAgentState = 'idle';
  let activeMode: VoiceAgentMode | null = null;
  let micMuted = false;
  let outputVolume = 1;
  let outputMuted = false;
  let startGeneration = 0;

  function setState(next: VoiceAgentState, detail?: string) {
    state = next;
    if (next === 'idle' || next === 'error') {
      activeMode = null;
    }
    options.onStateChange?.(next, detail, activeMode);
  }

  function applyOutputVolume() {
    if (!session || activeMode !== 'voice') return;
    const clamped = outputMuted ? 0 : Math.max(0, Math.min(1, outputVolume));
    session.setVolume({ volume: clamped });
  }

  async function requestMicPermission(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Tu navegador no permite acceso al micrófono para llamadas de voz.');
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const track of stream.getTracks()) track.stop();
    } catch {
      throw new Error('Permite el acceso al micrófono para hablar con Gaia.');
    }
  }

  async function fetchSessionCredentials(
    mode: VoiceAgentMode,
  ): Promise<{ token?: string; signedUrl?: string }> {
    if (!tokenUrl) {
      throw new Error('Falta configurar VITE_GAIA_VOICE_TOKEN_URL en el entorno.');
    }
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (supabaseAnonKey) {
      headers.apikey = supabaseAnonKey;
      headers.Authorization = `Bearer ${supabaseAnonKey}`;
    }

    const response = await fetch(tokenUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(mode === 'text' ? { mode: 'text', textOnly: true } : {}),
    });

    if (!response.ok) {
      let detail = '';
      try {
        const body = (await response.json()) as { error?: string };
        detail = body.error ? ` (${body.error})` : '';
      } catch {
        // ignore parse error
      }
      throw new Error(`No se pudo iniciar la sesión con Gaia [${response.status}]${detail}.`);
    }

    const data = (await response.json()) as {
      token?: string;
      signedUrl?: string;
      signed_url?: string;
    };
    const signedUrl = data.signedUrl || data.signed_url;
    if (!data.token && !signedUrl) {
      throw new Error('El servidor no devolvió credenciales de conversación válidas.');
    }
    return { token: data.token, signedUrl };
  }

  async function start(mode: VoiceAgentMode = 'voice'): Promise<boolean> {
    if (state === 'connecting' || state === 'listening' || state === 'speaking') {
      if (activeMode === mode) return state !== 'connecting';
      await stop();
    }

    const generation = ++startGeneration;
    activeMode = mode;
    micMuted = false;
    options.onMuteChange?.(false);
    setState('connecting', mode === 'text' ? 'Conectando chat con Gaia…' : 'Conectando con Gaia…');

    try {
      if (mode === 'voice') {
        await requestMicPermission();
      }

      const sharedCallbacks = {
        clientTools: options.clientTools,
        onConnect: () => {
          if (generation !== startGeneration) return;
          setState('listening', mode === 'text' ? 'Conectada por chat' : 'Gaia te escucha');
        },
        onDisconnect: () => {
          if (generation !== startGeneration) return;
          session = null;
          micMuted = false;
          options.onMuteChange?.(false);
          if (state !== 'error') {
            setState('idle');
          }
        },
        onError: (message: unknown) => {
          if (generation !== startGeneration) return;
          const text = typeof message === 'string' && message.trim()
            ? message
            : 'Se interrumpió la conexión con Gaia.';
          setState('error', text);
        },
        onModeChange: ({ mode: agentMode }: { mode: string }) => {
          if (generation !== startGeneration) return;
          if (mode === 'text') return;
          setState(agentMode === 'speaking' ? 'speaking' : 'listening');
        },
        onMessage: (payload: { message?: string; source?: string }) => {
          if (generation !== startGeneration) return;
          const raw = payload.message?.trim();
          if (!raw) return;
          const source = payload.source === 'user' ? 'user' : 'ai';
          const text = source === 'ai' ? sanitizeAiTranscript(raw) : raw;
          if (!text) return;
          options.onMessage?.({ source, text });
        },
      };

      let activeSession: Conversation;
      if (mode === 'text' && !tokenUrl && agentId) {
        activeSession = await Conversation.startSession({
          agentId,
          connectionType: 'websocket',
          textOnly: true,
          ...sharedCallbacks,
        });
      } else {
        const creds = await fetchSessionCredentials(mode);
        if (generation !== startGeneration) return false;

        if (mode === 'text' && creds.signedUrl) {
          activeSession = await Conversation.startSession({
            signedUrl: creds.signedUrl,
            connectionType: 'websocket',
            textOnly: true,
            ...sharedCallbacks,
          });
        } else if (mode === 'text' && agentId) {
          activeSession = await Conversation.startSession({
            agentId,
            connectionType: 'websocket',
            textOnly: true,
            ...sharedCallbacks,
          });
        } else if (mode === 'text') {
          throw new Error(
            'El chat escrito requiere signedUrl (WebSocket) desde tu servidor o VITE_GAIA_AGENT_ID en .env.',
          );
        } else if (creds.token) {
          activeSession = await Conversation.startSession({
            conversationToken: creds.token,
            connectionType: 'webrtc',
            ...sharedCallbacks,
          });
        } else {
          throw new Error('El servidor no devolvió un token válido para esta sesión.');
        }
      }

      if (generation !== startGeneration) {
        await activeSession.endSession().catch(() => {});
        return false;
      }

      session = activeSession;
      applyOutputVolume();
      const initialContext = options.getInitialContext?.();
      if (initialContext) {
        activeSession.sendContextualUpdate(initialContext);
      }
      return true;
    } catch (error) {
      if (generation !== startGeneration) return false;
      session = null;
      const message = error instanceof Error ? error.message : 'No se pudo conectar con Gaia.';
      setState('error', message);
      return false;
    }
  }

  async function stop(): Promise<void> {
    startGeneration++;
    const active = session;
    session = null;
    micMuted = false;
    options.onMuteChange?.(false);
    setState('idle');
    if (active) {
      await active.endSession().catch(() => {});
    }
  }

  function setMuted(muted: boolean) {
    micMuted = muted;
    session?.setMicMuted(muted);
    options.onMuteChange?.(muted);
  }

  function toggleMute(): boolean {
    setMuted(!micMuted);
    return micMuted;
  }

  function setOutputVolume(volume: number, muted: boolean) {
    outputVolume = volume;
    outputMuted = muted;
    applyOutputVolume();
  }

  function sendText(text: string): boolean {
    const trimmed = text.trim();
    if (!session || !trimmed) return false;
    session.sendUserMessage(trimmed);
    return true;
  }

  function sendContext(text: string) {
    const trimmed = text.trim();
    if (!session || !trimmed) return;
    session.sendContextualUpdate(trimmed);
  }

  return {
    isConfigured: () => Boolean(tokenUrl || agentId),
    getState: () => state,
    getMode: () => activeMode,
    isActive: () => state === 'connecting' || state === 'listening' || state === 'speaking',
    isVoiceActive: () =>
      activeMode === 'voice' && (state === 'connecting' || state === 'listening' || state === 'speaking'),
    isMuted: () => micMuted,
    start,
    stop,
    setMuted,
    toggleMute,
    setOutputVolume,
    sendText,
    sendContext,
  };
}
