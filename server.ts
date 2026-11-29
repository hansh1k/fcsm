import express, {type Request, type Response} from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {getMatchCenterSynced} from './server/matchCenterSync.ts';
import {
  getStandingsSynced,
  isGoogleSyncConfigured,
} from './server/standingsSync.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({limit: '1mb'}));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ok: true, googleSyncConfigured: isGoogleSyncConfigured()});
  });

  app.get('/api/standings/auto', async (_req: Request, res: Response) => {
    try {
      const data = await getStandingsSynced(false);
      res.json(data);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Ошибка синхронизации таблицы.';
      res.status(503).json({error: msg});
    }
  });

  const handleForceSync = async (_req: Request, res: Response) => {
    try {
      const data = await getStandingsSynced(true);
      res.json(data);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Ошибка синхронизации таблицы.';
      res.status(503).json({error: msg});
    }
  };

  app.post('/api/standings/sync', handleForceSync);
  app.get('/api/standings/sync', handleForceSync);

  app.get('/api/matchcenter/auto', async (_req: Request, res: Response) => {
    try {
      const data = await getMatchCenterSynced(false);
      res.json(data);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Ошибка синхронизации матч-центра.';
      res.status(503).json({error: msg});
    }
  });

  const handleMatchCenterSync = async (_req: Request, res: Response) => {
    try {
      const data = await getMatchCenterSynced(true);
      res.json(data);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Ошибка синхронизации матч-центра.';
      res.status(503).json({error: msg});
    }
  };

  app.post('/api/matchcenter/sync', handleMatchCenterSync);
  app.get('/api/matchcenter/sync', handleMatchCenterSync);

  // Guarantee JSON responses for any unmatched /api/* route instead of falling through to SPA HTML
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({error: 'Серверный API-маршрут не найден.'});
  });

  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true, hmr: false},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `FC Slavia-Mozyr portal server running on http://0.0.0.0:${PORT}`
    );
  });
}

void startServer();
