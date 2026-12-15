import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const OUTPUT_DIR = path.join(ROOT_DIR, 'public', 'audios', 'gaia', 'coffee-voices');
const MANIFEST_PATH = path.join(OUTPUT_DIR, 'manifest.json');

const DEFAULT_MODEL_ID = 'eleven_multilingual_v2';
const OUTPUT_FORMAT = 'mp3_44100_128';
const CONCURRENCY = 2;

const COFFEE_VOICE_CLIPS = [
  // Etapa 1 · Siembra y germinación
  { id: 'cafe-0-step-1', text: 'Semilla. La semilla absorbe agua a través de su cubierta.' },
  { id: 'cafe-0-step-2', text: 'Germinación. La primera raíz rompe la cubierta y crece hacia abajo.' },
  { id: 'cafe-0-step-3', text: 'Emergencia. El tallo eleva la semilla y toma la forma de un fósforo.' },
  { id: 'cafe-0-step-4', text: 'Chapola. Los dos cotiledones se abren y captan la luz.' },
  { id: 'cafe-0-step-5', text: 'Plántula. Por encima de los cotiledones crecen las hojas verdaderas.' },

  // Etapa 2 · Almácigo y crecimiento
  { id: 'cafe-1-step-1', text: 'Chapola en bolsa. La chapola se adapta al sustrato. La bolsa protege sus raíces durante el crecimiento.' },
  { id: 'cafe-1-step-2', text: 'Primeras hojas verdaderas. Las hojas nuevas se despliegan sobre los cotiledones y captan más luz.' },
  { id: 'cafe-1-step-3', text: 'Desarrollo del follaje. Aparecen más pares de hojas mientras las raíces ocupan el sustrato.' },
  { id: 'cafe-1-step-4', text: 'Cafeto desarrollado. El cafeto ya tiene varios pares de hojas. Retira la bolsa y conserva la tierra alrededor de las raíces.' },
  { id: 'cafe-1-step-5', text: 'Trasplante completado. El cafeto queda en el terreno con sus raíces protegidas. Ahora puede extender sus ramas.' },

  // Etapa 3 · Floración
  { id: 'cafe-2-step-1', text: 'Botones florales. En los nudos de la rama se agrupan los botones. Las lluvias tras un periodo seco pueden estimular su apertura.' },
  { id: 'cafe-2-step-2', text: 'Flores abiertas. Las flores blancas se abren en grupos. En el centro de cada flor se encuentran sus órganos reproductores.' },
  { id: 'cafe-2-spot-petalos', text: 'Pétalos. Los pétalos blancos forman la corola y ayudan a atraer a los polinizadores.' },
  { id: 'cafe-2-spot-estambres', text: 'Estambres. Son los órganos que producen polen. El filamento sostiene la antera en su extremo.' },
  { id: 'cafe-2-spot-anteras', text: 'Anteras. En los extremos alargados de los estambres se forma y se libera el polen.' },
  { id: 'cafe-2-spot-pistilo', text: 'Pistilo. La parte central visible es el estilo, que conecta el estigma con el ovario.' },
  { id: 'cafe-2-spot-estigma', text: 'Estigma. Las puntas curvas del pistilo reciben el polen.' },
  { id: 'cafe-2-spot-base', text: 'Base floral. La parte verde situada bajo la corola une la flor al resto de la planta.' },

  // Etapa 4 · Maduración del fruto
  { id: 'cafe-3-step-1', text: 'Formación del fruto. Tras la fecundación, el ovario de cada flor empieza a crecer.' },
  { id: 'cafe-3-step-2', text: 'Frutos verdes. Las cerezas aumentan de tamaño mientras las semillas se desarrollan en su interior.' },
  { id: 'cafe-3-step-3', text: 'Maduración intermedia. En una misma rama conviven tonos verdes, naranjas y rojos.' },
  { id: 'cafe-3-step-4', text: 'Frutos maduros. El rojo intenso señala las cerezas listas para la recolección selectiva.' },

  // Etapa 5 · Cosecha selectiva
  { id: 'cafe-4-intro', text: 'Recolección selectiva. Selecciona solo las cerezas rojas. Deja que las demás maduren en la rama.' },
  { id: 'cafe-4-overgreen', text: 'La cereza verde todavía está en desarrollo. Espera a que madure.' },
  { id: 'cafe-4-unripe', text: 'La cereza naranja aún está madurando. Déjala en la rama hasta que se vuelva roja.' },
  { id: 'cafe-4-completed', text: 'Cosecha completada. Recolectaste las nueve cerezas maduras y dejaste las demás para la siguiente pasada.' },

  // Etapa 6 · Casa cafetera · Beneficio y producción
  { id: 'cafe-5-recepcion', text: 'Recepción. Se reciben las cerezas y se separan los frutos defectuosos antes de procesar el lote.' },
  { id: 'cafe-5-despulpado', text: 'Despulpado. La despulpadora separa la piel y la pulpa del grano, que aún conserva el mucílago.' },
  { id: 'cafe-5-fermentacion', text: 'Fermentación. Durante el reposo, la actividad microbiana ayuda a descomponer el mucílago que rodea el grano.' },
  { id: 'cafe-5-lavado', text: 'Lavado. El agua retira los restos de mucílago y deja el grano cubierto por el pergamino.' },
  { id: 'cafe-5-secado', text: 'Secado. El café pierde humedad de manera gradual. El pergamino protege la semilla.' },
  { id: 'cafe-5-trilla', text: 'Trilla. Se retira la cascarilla seca para obtener el grano verde listo para tostar.' },
  { id: 'cafe-5-tostion', text: 'Tostión. El calor transforma el color, el aroma y la estructura del grano.' },
  { id: 'cafe-5-molienda', text: 'Molienda. El molino fragmenta el grano tostado. El tamaño de las partículas influye en la extracción.' },

  // Etapa 7 · Preparación del café (V60)
  { id: 'cafe-6-molido', text: 'Café molido. Elige el café recién molido para preparar un filtrado con el método V60.' },
  { id: 'cafe-6-filtro', text: 'Filtro V60. El café se distribuye en el filtro de papel. El agua atravesará esta capa de manera gradual.' },
  { id: 'cafe-6-extraccion', text: 'Extracción. El agua disuelve compuestos del café y el filtro retiene las partículas de la molienda.' },
  { id: 'cafe-6-finale', text: 'De la semilla a la taza. Has descubierto el viaje del café. Completaste el recorrido interactivo del Cafetal de Origen.' },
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

  const tasks = COFFEE_VOICE_CLIPS.map((clip) => ({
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
  console.log(`Clips Cafetal de Origen: ${tasks.length} (${totalChars} caracteres) · Modelo: ${modelId}`);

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
  console.error('Error generando voces del café:', err.message || err);
  process.exit(1);
});
