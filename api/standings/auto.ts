import {getStandingsSynced} from '../../server/standingsSync.ts';

interface ServerlessRes {
  setHeader?: (name: string, value: string) => void;
  status: (code: number) => {json: (body: unknown) => void};
}

export default async function handler(
  _req: {method?: string},
  res: ServerlessRes
): Promise<void> {
  res.setHeader?.('Content-Type', 'application/json; charset=utf-8');
  try {
    const data = await getStandingsSynced(false);
    res.status(200).json(data);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Ошибка синхронизации таблицы.';
    res.status(503).json({error: msg});
  }
}
