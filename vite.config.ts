import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { JSONFilePreset } from 'lowdb/node';
import { defineConfig, type Plugin } from 'vite';

interface PointsDbFile {
  version: number;
  updatedAt: string;
  experiences: Record<string, Record<string, unknown[]>>;
  scenePoints?: Record<string, Record<string, unknown[]>>;
}

const DEFAULT_DB: PointsDbFile = {
  version: 1,
  updatedAt: '',
  experiences: {},
  scenePoints: {},
};

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolveBody, rejectBody) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolveBody(Buffer.concat(chunks).toString('utf8')));
    req.on('error', rejectBody);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function pointsDbPlugin(): Plugin {
  const dbPath = resolve(__dirname, 'public/data/points-db.json');

  async function openDb() {
    await mkdir(dirname(dbPath), { recursive: true });
    return JSONFilePreset<PointsDbFile>(dbPath, structuredClone(DEFAULT_DB));
  }

  return {
    name: 'gaia-points-db',
    configureServer(server) {
      server.middlewares.use('/api/points-db', async (req, res, next) => {
        try {
          if (req.method === 'GET') {
            const db = await openDb();
            await db.read();
            sendJson(res, 200, db.data);
            return;
          }
          if (req.method === 'PUT' || req.method === 'POST') {
            const raw = await readBody(req);
            const parsed = JSON.parse(raw) as Partial<PointsDbFile>;
            if (!parsed || typeof parsed !== 'object' || typeof parsed.experiences !== 'object') {
              sendJson(res, 400, { error: 'Formato de base de datos inválido.' });
              return;
            }
            const db = await openDb();
            db.data = {
              version: 1,
              updatedAt: new Date().toISOString(),
              experiences: parsed.experiences ?? {},
              scenePoints: parsed.scenePoints ?? db.data.scenePoints ?? {},
            };
            await db.write();
            sendJson(res, 200, { ok: true, updatedAt: db.data.updatedAt });
            return;
          }
          next();
        } catch (err) {
          sendJson(res, 500, {
            error: err instanceof Error ? err.message : 'Error al persistir la base de datos JSON.',
          });
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [pointsDbPlugin()],
  optimizeDeps: {
    include: ['lowdb'],
  },
});
