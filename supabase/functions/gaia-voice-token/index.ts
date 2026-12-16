// Supabase Edge Function: gaia-voice-token
// Emite un conversation_token efímero de ElevenLabs Agents (WebRTC) sin exponer API keys en el frontend.
// Secrets requeridos en Supabase:
//   - ELEVENLABS_API_KEY (permiso ElevenLabs Agents / ConvAI)
//   - ELEVENLABS_AGENT_ID (agent_...)
// Opcional:
//   - ALLOWED_ORIGINS (lista separada por comas, ej: "https://tudominio.com,http://localhost:5173")

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

const LOCAL_ORIGIN_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

function resolveCorsOrigin(requestOrigin: string | null): string {
  const configured = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (!requestOrigin) return configured[0] ?? '*';
  if (LOCAL_ORIGIN_PATTERN.test(requestOrigin)) return requestOrigin;
  if (!configured.length || configured.includes('*')) return requestOrigin;
  if (configured.includes(requestOrigin)) return requestOrigin;
  return configured[0];
}

function corsHeaders(requestOrigin: string | null): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': resolveCorsOrigin(requestOrigin),
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey, x-client-info',
    'Vary': 'Origin',
  };
}

function jsonResponse(body: unknown, status: number, requestOrigin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(requestOrigin),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('Origin');

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed. Use POST.' }, 405, origin);
  }

  const apiKey = Deno.env.get('ELEVENLABS_API_KEY')?.trim();
  const agentId = Deno.env.get('ELEVENLABS_AGENT_ID')?.trim();

  if (!apiKey || !agentId) {
    return jsonResponse(
      { error: 'Voice agent credentials are not configured on the server.' },
      500,
      origin,
    );
  }

  try {
    const endpoint = `https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=${encodeURIComponent(agentId)}`;
    const upstream = await fetch(endpoint, {
      method: 'GET',
      headers: {
        'xi-api-key': apiKey,
        'Accept': 'application/json',
      },
    });

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => '');
      return jsonResponse(
        {
          error: 'Failed to issue ElevenLabs conversation token.',
          status: upstream.status,
          detail: detail.slice(0, 240),
        },
        502,
        origin,
      );
    }

    const payload = (await upstream.json()) as { token?: string };
    if (!payload.token) {
      return jsonResponse({ error: 'ElevenLabs returned an empty token.' }, 502, origin);
    }

    return jsonResponse({ token: payload.token }, 200, origin);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected server error';
    return jsonResponse({ error: message }, 500, origin);
  }
});
