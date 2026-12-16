import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const OUTPUT_DIR = path.join(ROOT_DIR, 'public', 'audios', 'gaia', 'extreme-bridge-voices');
const MANIFEST_PATH = path.join(OUTPUT_DIR, 'manifest.json');

const DEFAULT_MODEL_ID = 'eleven_multilingual_v2';
const OUTPUT_FORMAT = 'mp3_44100_128';
const CONCURRENCY = 2;

const EXTREME_SPORT_CLIPS = [
  {
    id: 'sport-00',
    text: 'Paseo en remo. Cruza el lago de Bled en una barca de madera con la isla y su campanario al frente.',
  },
  {
    id: 'sport-01',
    text: 'Paddle surf. Contempla el castillo desde el agua, con los Alpes Julianos al fondo.',
  },
  {
    id: 'sport-02',
    text: 'Ciclismo recreativo. Explora en bicicleta los pueblos y praderas de los alrededores del lago.',
  },
  {
    id: 'sport-03',
    text: 'Kayak de mar. Descubre la costa de la península del Cabo desde el agua.',
  },
  {
    id: 'sport-04',
    text: 'Esnórquel. Asómate a un bosque submarino de algas gigantes en las aguas del Cabo.',
  },
  {
    id: 'sport-05',
    text: 'Senderismo en altura. Camina por puentes suspendidos entre las copas de los árboles de la selva del Arenal.',
  },
  {
    id: 'sport-06',
    text: 'Surf. En Muizenberg, las olas llegan a la playa frente a las casetas de colores.',
  },
  {
    id: 'sport-07',
    text: 'Tirolesa. Sobrevuela las copas de los árboles en la región del volcán Arenal.',
  },
  {
    id: 'sport-08',
    text: 'Lancha a reacción. Siente los giros de una lancha entre las paredes del cañón del río Shotover.',
  },
  {
    id: 'sport-09',
    text: 'Parapente. Vuela en tándem sobre Queenstown y contempla el lago entre las montañas.',
  },
  {
    id: 'sport-10',
    text: 'Rafting. Recorre en equipo los rápidos del río Balsa, entre bosques tropicales.',
  },
  {
    id: 'sport-11',
    text: 'Barranquismo. Desciende por cascadas y cañones entre las paredes verdes del bosque tropical.',
  },
  {
    id: 'sport-12',
    text: 'Puenting. El puente Kawarau es uno de los escenarios más conocidos del salto con cuerda elástica.',
  },
  {
    id: 'sport-13',
    text: 'Paracaidismo. Mira cómo se extienden las montañas y el lago bajo tus pies durante la caída libre.',
  },
  {
    id: 'sport-14',
    text: 'Alpinismo de gran altitud. El Himalaya nepalí es escenario de expediciones de alta montaña para alpinistas experimentados.',
  },
];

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

  const tasks = EXTREME_SPORT_CLIPS.map((clip) => ({
    ...clip,
    fileName: `${clip.id}.mp3`,
  }));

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
  console.log(`Clips Puente de la Cascada: ${tasks.length} (${totalChars} caracteres) · Modelo: ${modelId}`);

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

  console.log(`Completado: ${generatedCount} generados, ${reusedCount} reutilizados, ${skippedCount} en caché.`);
}

main().catch((err) => {
  console.error('Error generando voces de Puente de la Cascada:', err.message || err);
  process.exit(1);
});
