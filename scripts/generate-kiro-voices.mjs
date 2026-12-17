import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const OUTPUT_DIR = path.join(ROOT_DIR, 'public', 'audios', 'gaia', 'kiro-voices');
const MANIFEST_PATH = path.join(OUTPUT_DIR, 'manifest.json');

const DEFAULT_MODEL_ID = 'eleven_multilingual_v2';
const OUTPUT_FORMAT = 'mp3_44100_128';

const KIRO_CLIPS = [
  {
    id: 'welcome',
    text: 'Toca cualquier pieza iluminada en la mesa para comenzar a ensamblar a Kiro.',
  },
  {
    id: 'auto-start',
    text: 'Iniciando ensamblado rápido. Los brazos robóticos están acoplando los módulos de Kiro.',
  },
  {
    id: 'awake',
    text: 'Kiro está completo y activo. Puedes probar sus movimientos o activar la vista explosiva.',
  },
  {
    id: 'disassembled',
    text: 'Kiro ha sido desarmado. Toca cualquier pieza en la mesa para volver a montarlo.',
  },
  {
    id: 'part-0',
    text: 'Chasis central. Es la estructura principal que une las cuatro patas y protege la electrónica de control y energía.',
  },
  {
    id: 'part-1',
    text: 'Pata trasera izquierda. Módulo de locomoción diseñado para impulsar el cuerpo y estabilizar el paso en distintas superficies.',
  },
  {
    id: 'part-2',
    text: 'Pata delantera izquierda. Guía la dirección del movimiento y amortigua el impacto en cada apoyo frontal.',
  },
  {
    id: 'part-3',
    text: 'Pata trasera derecha. Aporta tracción y equilibrio dinámico durante los giros y cambios de inclinación.',
  },
  {
    id: 'part-4',
    text: 'Pata delantera derecha. Coordina la pisada frontal y absorbe vibraciones mediante actuadores de precisión.',
  },
  {
    id: 'part-5',
    text: 'Cola articulada. Un apéndice móvil de un eje que expresa el estado de Kiro y ayuda al balanceo en marcha.',
  },
  {
    id: 'part-6',
    text: 'Cabeza y sensores. Aloja las cámaras ópticas, los sensores de proximidad y los indicadores luminosos de estado.',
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

  for (const clip of KIRO_CLIPS) {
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
