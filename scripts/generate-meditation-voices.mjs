import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const OUTPUT_DIR = path.join(ROOT_DIR, 'public', 'audios', 'gaia', 'meditation-voices');
const MANIFEST_PATH = path.join(OUTPUT_DIR, 'manifest.json');

const DEFAULT_MODEL_ID = 'eleven_multilingual_v2';
const OUTPUT_FORMAT = 'mp3_44100_128';

const VOICE_SETTINGS = {
  stability: 0.82,
  similarity_boost: 0.72,
  style: 0.0,
  speed: 0.82,
  use_speaker_boost: false,
};

const MEDITATION_CLIPS = [
  {
    id: 'welcome',
    text: 'Bienvenido al Santuario de Meditación... Frente a ti flotan dos orbes de calma... Océano, y Serenidad... Elige uno para comenzar.',
  },
  {
    id: 'cue-posture',
    text: 'Encuentra una postura cómoda... y suelta los hombros.',
  },
  {
    id: 'cue-rhythm',
    text: 'Deja que el aire fluya... suavemente, a tu ritmo.',
  },
  {
    id: 'cue-inhale',
    text: 'Inhala... suavemente.',
  },
  {
    id: 'cue-exhale',
    text: 'Exhala... sin esfuerzo.',
  },
  {
    id: 'cue-feet',
    text: 'Siente el apoyo tranquilo de tus pies.',
  },
  {
    id: 'cue-return',
    text: 'Vuelve lentamente... a tu entorno.',
  },
  {
    id: 'cue-thanks',
    text: 'Gracias... por regalarte este momento de calma.',
  },
  {
    id: 'cue-seven-intro',
    text: 'Este momento es para ti... Una pausa serena para aliviar el estrés y la ansiedad... Relaja los hombros... y lleva tu atención a la respiración.',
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
    .update(`${voiceId}|${modelId}|${JSON.stringify(VOICE_SETTINGS)}|${text}`)
    .digest('hex')
    .slice(0, 16);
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
      voice_settings: VOICE_SETTINGS,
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

  for (const clip of MEDITATION_CLIPS) {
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
  }

  await fs.writeFile(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`[meditation-voices] generated=${generated} skipped=${skipped} total=${MEDITATION_CLIPS.length}`);
}

main().catch((err) => {
  console.error('[meditation-voices] Error:', err.message);
  process.exit(1);
});
