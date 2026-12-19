import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const OUTPUT_DIR = path.join(ROOT_DIR, 'public', 'audios', 'gaia', 'vehicle-voices');
const MANIFEST_PATH = path.join(OUTPUT_DIR, 'manifest.json');

const DEFAULT_MODEL_ID = 'eleven_multilingual_v2';
const OUTPUT_FORMAT = 'mp3_44100_128';

const VEHICLE_CLIPS = [
  {
    id: 'welcome',
    text: 'Bienvenido al Gaia GT. Arrastra sobre la vitrina para rotarlo en 3D, activa la vista explosiva o toca cualquier conjunto para conocer sus detalles.',
  },
  {
    id: 'exploded',
    text: 'Vista explosiva activa. Ahora puedes observar cómo se separan los nueve conjuntos del Gaia GT y seleccionar cada pieza en la vitrina.',
  },
  {
    id: 'assembled',
    text: 'El Gaia GT vuelve a su configuración ensamblada sobre la vitrina de exhibición.',
  },
  {
    id: 'part-body',
    text: 'Carrocería. El techo panorámico, el capó, los guardabarros y las ópticas conforman la envolvente aerodinámica exterior del Gaia GT.',
  },
  {
    id: 'part-doors',
    text: 'Puertas. Cada puerta conserva su ventana, manija integrada y panel interior, mientras las delanteras incorporan los espejos retrovisores.',
  },
  {
    id: 'part-cabin',
    text: 'Habitáculo. Este módulo reúne los cuatro asientos, el piso plano, la consola central, el volante y las pantallas de conducción.',
  },
  {
    id: 'part-bumpers',
    text: 'Parachoques. Las dos piezas se separan en los extremos del vehículo, destacando en la zona trasera el difusor aerodinámico.',
  },
  {
    id: 'part-frame',
    text: 'Chasis. Los largueros y travesaños conectan los ejes y rodean el espacio protegido de la batería como columna vertebral del vehículo.',
  },
  {
    id: 'part-motors',
    text: 'Motores eléctricos. Este diseño muestra una unidad eléctrica en cada eje con sus conectores de alta tensión en color naranja.',
  },
  {
    id: 'part-suspension',
    text: 'Suspensión. Observa el resorte, el amortiguador, los brazos de control y el punto de unión independiente de cada rueda con el chasis.',
  },
  {
    id: 'part-wheels',
    text: 'Ruedas y frenos. Cada rueda incluye su rin de radios curvos, neumático deportivo, disco de freno y pinza de alto desempeño.',
  },
  {
    id: 'part-battery',
    text: 'Batería. La bandeja se separa por debajo del chasis y deja ver dos hileras de módulos que mantienen un centro de gravedad bajo.',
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
  return crypto.createHash('sha256').update(`${voiceId}|${modelId}|${text}`).digest('hex').slice(0, 16);
}

async function generateClip(apiKey, voiceId, modelId, text) {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=${OUTPUT_FORMAT}`;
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
  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`ElevenLabs HTTP ${response.status}: ${errText.slice(0, 260)}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

async function main() {
  let fileEnv = {};
  try {
    fileEnv = parseEnv(await fs.readFile(ENV_PATH, 'utf8'));
  } catch {
    // Allow system env vars
  }

  const apiKey = process.env.ELEVENLABS_API_KEY || fileEnv.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID || fileEnv.ELEVENLABS_VOICE_ID;
  const modelId = process.env.ELEVENLABS_MODEL_ID || fileEnv.ELEVENLABS_MODEL_ID || DEFAULT_MODEL_ID;

  if (!apiKey) throw new Error('Falta ELEVENLABS_API_KEY en .env');
  if (!voiceId) throw new Error('Falta ELEVENLABS_VOICE_ID en .env');

  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  let manifest = {};
  try {
    manifest = JSON.parse(await fs.readFile(MANIFEST_PATH, 'utf8'));
  } catch {
    manifest = {};
  }

  let generated = 0;
  let skipped = 0;

  for (const clip of VEHICLE_CLIPS) {
    const hash = computeHash(voiceId, modelId, clip.text);
    const outPath = path.join(OUTPUT_DIR, `${clip.id}.mp3`);
    let exists = false;
    try {
      await fs.access(outPath);
      exists = true;
    } catch {
      exists = false;
    }
    if (exists && manifest[clip.id] === hash) {
      skipped++;
      continue;
    }
    const buf = await generateClip(apiKey, voiceId, modelId, clip.text);
    await fs.writeFile(outPath, buf);
    manifest[clip.id] = hash;
    generated++;
    console.log(`Generado ${clip.id}.mp3 (${buf.length} bytes)`);
  }

  await fs.writeFile(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
  console.log(`Listo: ${generated} generados, ${skipped} en caché (voiceId=${voiceId}).`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
