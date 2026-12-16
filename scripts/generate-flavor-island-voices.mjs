import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const OUTPUT_DIR = path.join(ROOT_DIR, 'public', 'audios', 'gaia', 'flavor-island-voices');
const MANIFEST_PATH = path.join(OUTPUT_DIR, 'manifest.json');

const DEFAULT_MODEL_ID = 'eleven_multilingual_v2';
const OUTPUT_FORMAT = 'mp3_44100_128';
const CONCURRENCY = 2;

const FLAVOR_VOICE_CLIPS = [
  // Bienvenida al llegar a la Isla de los Sabores
  {
    id: 'welcome',
    text: 'Bienvenido a la Isla de los Sabores. Gira la vista y elige cualquier plato de la mesa izquierda o bebida de la mesa derecha para prepararlo paso a paso aquí en el mesón.',
  },

  // Colombia · Plato y Bebida
  {
    id: 'dish-colombia-desc',
    text: 'Arepa de la casa, de Quindío, Colombia. Maíz dorado crujiente por fuera, servido con queso campesino, hogao y abanico de aguacate.',
  },
  { id: 'dish-colombia-clue-0', text: 'Busca la base redonda hecha con un cereal amarillo.' },
  { id: 'dish-colombia-clue-1', text: 'Es blanco, suave y se elabora con leche.' },
  { id: 'dish-colombia-clue-2', text: '¿Qué salsa colombiana se prepara con tomate y cebolla?' },
  { id: 'dish-colombia-clue-3', text: 'Nos falta el fruto verde y cremoso.' },

  {
    id: 'drink-colombia-desc',
    text: 'Canelazo colombiano, de Bogotá, Colombia. Versión sin alcohol con panela, canela en rama y un toque cítrico de limón.',
  },
  { id: 'drink-colombia-clue-0', text: 'Primero, ¿qué necesitamos para disolver la panela?' },
  { id: 'drink-colombia-clue-1', text: 'Busca el ingrediente dulce que viene de la caña.' },
  { id: 'drink-colombia-clue-2', text: 'Añade la especia que le da su nombre y aroma.' },
  { id: 'drink-colombia-clue-3', text: 'Para equilibrar el dulzor, nos falta un cítrico.' },

  // Italia · Plato y Bebida
  {
    id: 'dish-italia-desc',
    text: 'Pizza margarita, de Nápoles, Italia. Sencillez napolitana donde destacan el borde tostado, el tomate triturado y la albahaca fresca.',
  },
  { id: 'dish-italia-clue-0', text: 'Empezamos con una base elástica de harina de trigo.' },
  { id: 'dish-italia-clue-1', text: 'Busca la salsa roja que va sobre la masa.' },
  { id: 'dish-italia-clue-2', text: 'Este queso italiano se funde con el calor del horno.' },
  { id: 'dish-italia-clue-3', text: 'Termina con una hierba verde y aromática.' },

  {
    id: 'drink-italia-desc',
    text: 'Limonata de albahaca, de Sicilia, Italia. Limón fresco, burbujas vivas y el perfume mediterráneo de la albahaca.',
  },
  { id: 'drink-italia-clue-0', text: 'Empieza con el jugo del cítrico amarillo.' },
  { id: 'drink-italia-clue-1', text: 'Suaviza la acidez con un jarabe ligero de azúcar.' },
  { id: 'drink-italia-clue-2', text: 'Enfría la base con los cubos transparentes.' },
  { id: 'drink-italia-clue-3', text: 'Ahora busca el ingrediente que aporta burbujas.' },
  { id: 'drink-italia-clue-4', text: 'Es la misma hierba aromática de la pizza margarita.' },

  // Japón · Plato y Bebida
  {
    id: 'dish-japon-desc',
    text: 'Nigiri de salmón, de Tokio, Japón. Arroz avinagrado moldeado a mano, coronado con lámina de salmón, cebollín y sésamo negro.',
  },
  { id: 'dish-japon-clue-0', text: 'Busca el cereal avinagrado que sostiene el nigiri.' },
  { id: 'dish-japon-clue-1', text: 'Ahora elige la pieza de pescado fresco.' },
  { id: 'dish-japon-clue-2', text: 'Busca el ingrediente verde de la familia de la cebolla.' },
  { id: 'dish-japon-clue-3', text: 'Son semillas oscuras de sabor tostado.' },

  {
    id: 'drink-japon-desc',
    text: 'Matcha con leche, de Kioto, Japón. Té verde japonés batido con delicadeza, servido con hielo y leche fría.',
  },
  { id: 'drink-japon-clue-0', text: 'Busca el polvo verde de hojas de té molidas.' },
  { id: 'drink-japon-clue-1', text: 'Elige el líquido tibio para batir el té sin grumos.' },
  { id: 'drink-japon-clue-2', text: 'Vamos a enfriar el té batido con unos cubos.' },
  { id: 'drink-japon-clue-3', text: 'Termina con el ingrediente blanco que suaviza el sabor.' },

  // México · Plato y Bebida
  {
    id: 'dish-mexico-desc',
    text: 'Tostada de frijol, de Oaxaca, México. Tres texturas en un bocado: tortilla crujiente de maíz, frijoles negros suaves y pico de gallo.',
  },
  { id: 'dish-mexico-clue-0', text: 'Necesitas la pieza dorada que cruje.' },
  { id: 'dish-mexico-clue-1', text: 'Busca la legumbre oscura y cremosa.' },
  { id: 'dish-mexico-clue-2', text: 'Es una salsa fresca de tomate, cebolla y limón.' },
  { id: 'dish-mexico-clue-3', text: 'Es verde, suave y tiene una semilla grande.' },

  {
    id: 'drink-mexico-desc',
    text: 'Horchata de arroz, de Oaxaca, México. Arroz colado, vainilla aromática y canela en una bebida fría y cremosa.',
  },
  { id: 'drink-mexico-clue-0', text: 'Busca la mezcla blanca de arroz licuado y colado.' },
  { id: 'drink-mexico-clue-1', text: 'Añade el extracto aromático que viene de una vaina.' },
  { id: 'drink-mexico-clue-2', text: 'Es el momento de endulzarla con un jarabe ligero.' },
  { id: 'drink-mexico-clue-3', text: 'Vamos a enfriar la horchata con unos cubos.' },
  { id: 'drink-mexico-clue-4', text: 'Nos queda la especia café para espolvorear al final.' },

  // Perú · Plato y Bebida
  {
    id: 'dish-peru-desc',
    text: 'Causa limeña, de Lima, Perú. Capas frías de papa amarilla con limón y ají, rellenas de palta y pollo, coronadas con aceituna.',
  },
  { id: 'dish-peru-clue-0', text: 'Empieza con el tubérculo amarillo sazonado con limón.' },
  { id: 'dish-peru-clue-1', text: 'Cubre con láminas del fruto verde y cremoso.' },
  { id: 'dish-peru-clue-2', text: 'Busca el relleno suave de carne blanca.' },
  { id: 'dish-peru-clue-3', text: 'Repite la capa amarilla antes de decorar.' },
  { id: 'dish-peru-clue-4', text: 'Es el fruto pequeño y oscuro del olivo.' },

  {
    id: 'drink-peru-desc',
    text: 'Chicha morada, de Lima, Perú. Infusión fría de maíz morado, jugo de piña y limón sobre un fondo de especias.',
  },
  { id: 'drink-peru-clue-0', text: 'Primero, busca la infusión violeta de maíz con especias.' },
  { id: 'drink-peru-clue-1', text: 'Agrega el jugo de la fruta tropical de pulpa amarilla.' },
  { id: 'drink-peru-clue-2', text: 'Para equilibrar el dulzor de la piña, busca el cítrico.' },
  { id: 'drink-peru-clue-3', text: 'Por último, enfría la bebida con unos cubos.' },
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

  const tasks = FLAVOR_VOICE_CLIPS.map((clip) => ({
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
  console.log(`Clips Isla de los Sabores: ${tasks.length} (${totalChars} caracteres) · Modelo: ${modelId}`);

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
  console.error('Error generando voces de Isla de los Sabores:', err.message || err);
  process.exit(1);
});
