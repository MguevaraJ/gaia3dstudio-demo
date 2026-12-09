import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const MAPPING_PATH = path.join(ROOT_DIR, 'docs', 'universal-mapping.json');
const OUTPUT_DIR = path.join(ROOT_DIR, 'public', 'audios', 'universal', 'voices');
const MANIFEST_PATH = path.join(OUTPUT_DIR, 'manifest.json');

const TRIVIA_CHALLENGE_TEXT = 'Ahora vamos por un desafío de conocimiento.';
const DEFAULT_MODEL_ID = 'eleven_multilingual_v2';
const OUTPUT_FORMAT = 'mp3_44100_128';
const CONCURRENCY = 2;

function parseEnv(raw) {
  const env = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1).trim();
    }
    env[key] = value;
  }
  return env;
}

function computeHash(voiceId, modelId, text) {
  return crypto
    .createHash('sha256')
    .update(`${voiceId}|${modelId}|${text}`)
    .digest('hex');
}

function ensureCuriosityPrefix(rawText) {
  const text = rawText.trim();
  if (/^¿?\s*sab[ií]as\s+que\b/i.test(text)) {
    return text.startsWith('¿') ? text : `¿${text}`;
  }
  const clean = text.replace(/^[¡!¿?\s]+/, '');
  const lowered = clean.charAt(0).toLowerCase() + clean.slice(1);
  return `¿Sabías que ${lowered}`;
}

async function fileExistsWithContent(filePath) {
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile() && stat.size > 512;
  } catch {
    return false;
  }
}

async function synthesizeSpeech({ apiKey, voiceId, modelId, text }) {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=${OUTPUT_FORMAT}`;
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text,
        model_id: modelId,
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
          style: 0.12,
          use_speaker_boost: true,
        },
      }),
    });

    if (response.ok) {
      const arrayBuffer = await response.arrayBuffer();
      return Buffer.from(arrayBuffer);
    }

    const errorBody = await response.text().catch(() => '');
    const retryable = response.status === 429 || response.status >= 500;
    if (retryable && attempt < maxAttempts) {
      const waitMs = 1500 * attempt;
      console.warn(`  [reintento ${attempt}/${maxAttempts}] HTTP ${response.status}, esperando ${waitMs}ms...`);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      continue;
    }

    throw new Error(`ElevenLabs HTTP ${response.status}: ${errorBody.slice(0, 280)}`);
  }

  throw new Error('No se pudo sintetizar el audio tras varios intentos.');
}

async function main() {
  let fileEnv = {};
  try {
    fileEnv = parseEnv(await fs.readFile(ENV_PATH, 'utf8'));
  } catch {
    // Permite variables de entorno del sistema si no existe .env
  }

  const apiKey = process.env.ELEVENLABS_API_KEY || fileEnv.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID || fileEnv.ELEVENLABS_VOICE_ID;
  const modelId = process.env.ELEVENLABS_MODEL_ID || fileEnv.ELEVENLABS_MODEL_ID || DEFAULT_MODEL_ID;

  if (!apiKey) {
    throw new Error('Falta ELEVENLABS_API_KEY en .env');
  }
  if (!voiceId) {
    throw new Error('Falta ELEVENLABS_VOICE_ID en .env');
  }

  const rawMapping = JSON.parse(await fs.readFile(MAPPING_PATH, 'utf8'));
  const tasks = [];

  for (const entry of rawMapping) {
    const popups = entry.popups ?? [];
    popups.forEach((popup, index) => {
      const id = `${entry.slug}-curiosity-${index + 1}`;
      tasks.push({
        id,
        fileName: `${id}.mp3`,
        label: `${entry.slug} · ${popup.label}`,
        text: ensureCuriosityPrefix(popup.description),
      });
    });
  }

  tasks.push({
    id: 'trivia-challenge',
    fileName: 'trivia-challenge.mp3',
    label: 'Trivias Universal · Desafío',
    text: TRIVIA_CHALLENGE_TEXT,
  });

  await fs.mkdir(OUTPUT_DIR, { recursive: true });

  let previousManifest = { items: {} };
  try {
    previousManifest = JSON.parse(await fs.readFile(MANIFEST_PATH, 'utf8'));
  } catch {
    // Sin caché previa
  }

  const nextItems = { ...(previousManifest.items ?? {}) };
  const inFlightByHash = new Map();
  let generatedCount = 0;
  let skippedCount = 0;
  let reusedCount = 0;
  let cursor = 0;

  const totalChars = tasks.reduce((acc, item) => acc + item.text.length, 0);
  console.log(`Clips totales: ${tasks.length} (${totalChars} caracteres) · Modelo: ${modelId}`);

  async function worker() {
    while (cursor < tasks.length) {
      const index = cursor++;
      const task = tasks[index];
      const outPath = path.join(OUTPUT_DIR, task.fileName);
      const hash = computeHash(voiceId, modelId, task.text);
      const cached = nextItems[task.id];

      if (cached?.hash === hash && (await fileExistsWithContent(outPath))) {
        skippedCount++;
        continue;
      }

      let reused = true;
      let bufferPromise = inFlightByHash.get(hash);
      if (!bufferPromise) {
        reused = false;
        bufferPromise = synthesizeSpeech({
          apiKey,
          voiceId,
          modelId,
          text: task.text,
        });
        inFlightByHash.set(hash, bufferPromise);
      }

      const audioBuffer = await bufferPromise;
      await fs.writeFile(outPath, audioBuffer);
      nextItems[task.id] = {
        fileName: task.fileName,
        hash,
        bytes: audioBuffer.byteLength,
      };
      if (reused) reusedCount++;
      else generatedCount++;
      console.log(
        `[${generatedCount + reusedCount + skippedCount}/${tasks.length}] ${reused ? 'Reutilizado' : 'Generado'}: ${task.fileName} (${audioBuffer.byteLength} B)`,
      );
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  await fs.writeFile(
    MANIFEST_PATH,
    `${JSON.stringify({ modelId, updatedAt: new Date().toISOString(), items: nextItems }, null, 2)}\n`,
    'utf8',
  );

  console.log(`Completado: ${generatedCount} generados, ${reusedCount} reutilizados por texto idéntico, ${skippedCount} en caché.`);
}

main().catch((err) => {
  console.error('Error generando voces:', err.message || err);
  process.exit(1);
});
