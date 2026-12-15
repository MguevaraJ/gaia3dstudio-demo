# Plan de Implementación: Agente de Voz Conversacional de Gaia

Documento de referencia para implementar el chat conversacional por voz (hablar y escuchar en tiempo real) con **Gaia** en **Gaia World**, usando **ElevenLabs Agents (Conversational AI)**, **Supabase Edge Functions** (backend temporal de tokens) y **Client Tools** integrados al recorrido 360°.

---

## 1. Arquitectura General

- **Canal en tiempo real:** WebRTC directo navegador ↔ ElevenLabs mediante `@elevenlabs/client` (`Conversation.startSession`).
- **Backend mínimo de seguridad:** Supabase Edge Function (`gaia-voice-token`) que guarda las credenciales en *Secrets* y emite un `conversation_token` efímero (nunca expone API keys en el frontend).
- **Conocimiento híbrido (3 capas):**
  1. **Knowledge Base (ElevenLabs):** info del negocio (descripción, servicios, horarios, contacto, FAQs) en `.md`/`.pdf`/URL.
  2. **System Prompt (ElevenLabs):** personalidad de Gaia, tono breve para voz (1–3 frases) y reglas de uso de herramientas.
  3. **Contexto en vivo (Frontend):** escena actual, nombre del visitante, catálogo de productos y carrito vía `sendContextualUpdate` + `get_current_context()`.
- **Integración con audio existente:** *audio ducking* automático en `src/audio/ambient-music.ts` mientras la sesión de voz esté activa.
- **Alcance inicial:** exclusivo de la experiencia **Gaia World** (mantiene a **Uni** intacto en **Universal**).

---

## 2. Configuración Previa en el Panel de ElevenLabs

1. **Crear el agente:** `ElevenLabs → Agents → Create Agent` (en blanco), nombre `Gaia World`.
   - **Language:** `Spanish`
   - **Voice:** voz de Gaia con modelo **Eleven Flash v2.5** (baja latencia).
   - **LLM:** **Gemini 2.5 Flash**.
   - **First Message (sugerido):** `"¡Hola! Soy Gaia, tu guía en Gaia World. ¿Sobre qué te gustaría saber o a qué parte del recorrido te llevo?"`
2. **Knowledge Base:** subir `docs/gaia-knowledge-base.md` (una vez completado con los datos del negocio) y/o agregar la URL del sitio web.
3. **Client Tools (`Tools → Add Tool → Client`):** activar **Wait for response** en los 5:
   - `guide_to_scene` — parámetro: `sceneId` (`string`, required)
   - `show_product` — parámetro: `productId` (`string`, required)
   - `add_to_cart` — parámetros: `productId` (`string`, required), `quantity` (`number`, optional)
   - `go_to_checkout` — sin parámetros
   - `get_current_context` — sin parámetros
4. **Seguridad (`Security`):** activar **Enable authentication** para exigir tokens efímeros generados desde backend.
5. **Credenciales a guardar en Supabase Secrets:**
   - `ELEVENLABS_AGENT_ID` (`agent_...`, visible arriba en el panel del agente)
   - `ELEVENLABS_API_KEY` (con permiso de **ElevenLabs Agents / ConvAI**)

---

## 3. Plan de Archivos a Implementar

### Backend temporal (Supabase)
- `supabase/functions/gaia-voice-token/index.ts`
  - Endpoint `POST` con CORS configurado (`localhost` + dominio de producción).
  - Consulta `/v1/convai/conversation/token?agent_id=...` en ElevenLabs usando `Deno.env.get("ELEVENLABS_API_KEY")` y `Deno.env.get("ELEVENLABS_AGENT_ID")`.
  - Devuelve `{ token }` al cliente.
- Variable de entorno frontend: `VITE_GAIA_VOICE_TOKEN_URL` (permite migrar de Supabase a otro backend sin cambiar código).

### Frontend modular (SRP / DIP)
- `package.json`: añadir `@elevenlabs/client`.
- `src/chat/gaia-tour-tools.ts`: adaptador tipado que conecta los 5 *Client Tools* con `guideToScene`, visor 3D de productos (`products.ts`), carrito (`cart-store.ts`), `goToSelfCheckout` y estado actual del recorrido.
- `src/chat/voice-agent-client.ts`: wrapper sobre `@elevenlabs/client` para obtener el token, gestionar la sesión WebRTC, estados (`idle`, `connecting`, `listening`, `speaking`, `error`), mute/unmute, fallback de mensajes de texto en la misma sesión y `sendContextualUpdate` al cambiar de escena o carrito.
- `src/chat/gaia-voice-ui.ts` & `src/chat/gaia-voice.css`: controles dentro de `#gaia-chat` (botón iniciar/colgar llamada, silenciar micrófono, indicador visual de escucha/habla y transcripción en vivo).
- `src/main.ts` & `src/audio/ambient-music.ts`: cableado del controlador solo en `gaiaExperience` y *ducking* automático de música ambiental durante la llamada.

### Base de conocimiento
- `docs/gaia-knowledge-base.md`: plantilla pre-llenada con las escenas y productos de Gaia World + secciones editables del negocio (historia, servicios, horarios, contacto, FAQs) lista para subir a ElevenLabs.

---

## 4. Checklist de Verificación para Mañana

- [ ] Crear agente en ElevenLabs + 5 Client Tools + activar *Authentication*.
- [ ] Desplegar `gaia-voice-token` en Supabase y cargar `ELEVENLABS_API_KEY` y `ELEVENLABS_AGENT_ID` en *Secrets*.
- [ ] Configurar `VITE_GAIA_VOICE_TOKEN_URL` en `.env.local` (y entorno de build).
- [ ] Probar flujo completo en navegador: voz ida/vuelta, interrupción (*barge-in*), *ducking* de música ambiental y los 5 Client Tools en vivo.
- [ ] Ejecutar `npx tsc --noEmit` y `npm run build`.
