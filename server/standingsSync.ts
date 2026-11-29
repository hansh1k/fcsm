import {GoogleGenAI} from '@google/genai';
import {fetchLiveBelarusStandings} from '../src/services/liveStandingsFetcher.ts';

export type StandingZone = 'champion' | 'europe' | 'playoff' | 'relegation' | 'mid';

export interface StandingRowPayload {
  position: number;
  clubId: string;
  team: string;
  city: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  zone: StandingZone;
  isSlavia?: boolean;
}

export interface GroundingSource {
  title: string;
  url: string;
}

export interface StandingsSyncPayload {
  seasonLabel: string;
  roundLabel: string;
  lastSyncedIso: string;
  sourceNote: string;
  sources: GroundingSource[];
  rows: StandingRowPayload[];
}

const KNOWN_CLUB_META: Array<{
  match: RegExp;
  clubId: string;
  city: string;
  isSlavia?: boolean;
}> = [
  {match: /слави[яи]/i, clubId: 'slavia', city: 'Мозырь', isSlavia: true},
  {match: /мл\s*витебск|максилайн|maxline/i, clubId: 'ml-vitebsk', city: 'Витебск'},
  {match: /ислоч/i, clubId: 'isloch', city: 'Минский р-н'},
  {match: /динамо[\s-]*минск/i, clubId: 'dinamo-minsk', city: 'Минск'},
  {match: /динамо[\s-]*брест/i, clubId: 'dinamo-brest', city: 'Брест'},
  {match: /неман/i, clubId: 'neman', city: 'Гродно'},
  {match: /гомел/i, clubId: 'gomel', city: 'Гомель'},
  {match: /^фк\s*витебск|^витебск$/i, clubId: 'vitebsk', city: 'Витебск'},
  {match: /торпедо/i, clubId: 'torpedo-belaz', city: 'Жодино'},
  {match: /^фк\s*минск|^минск$/i, clubId: 'minsk', city: 'Минск'},
  {match: /баранович/i, clubId: 'baranovichi', city: 'Барановичи'},
  {match: /белшин/i, clubId: 'belshina', city: 'Бобруйск'},
  {match: /арсенал/i, clubId: 'arsenal', city: 'Дзержинск'},
  {match: /днепр/i, clubId: 'dnepr', city: 'Могилёв'},
  {match: /батэ|bate/i, clubId: 'bate', city: 'Борисов'},
  {match: /нафтан/i, clubId: 'naftan', city: 'Новополоцк'},
  {match: /слуцк/i, clubId: 'slutsk', city: 'Слуцк'},
  {match: /сморгон/i, clubId: 'smorgon', city: 'Сморгонь'},
  {match: /молодечн/i, clubId: 'molodechno', city: 'Молодечно'},
  {match: /шахт[её]р/i, clubId: 'shakhtyor', city: 'Солигорск'},
];

const TRANSLIT_MAP: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'e',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

function slugifyTeamName(name: string): string {
  const lower = name.toLowerCase();
  let out = '';
  for (const ch of lower) {
    if (TRANSLIT_MAP[ch] !== undefined) {
      out += TRANSLIT_MAP[ch];
    } else if (/[a-z0-9]/.test(ch)) {
      out += ch;
    } else {
      out += '-';
    }
  }
  const clean = out.replace(/-+/g, '-').replace(/^-|-$/g, '');
  return clean || 'club';
}

function clampInt(val: unknown, min: number, max: number, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function resolveZone(pos: number, totalRows: number): StandingZone {
  if (pos === 1) return 'champion';
  if (pos === 2 || pos === 3) return 'europe';
  if (totalRows >= 16) {
    if (pos === 14) return 'playoff';
    if (pos >= 15) return 'relegation';
  }
  return 'mid';
}

function extractJsonObject(text: string): Record<string, unknown> | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text.trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function isGoogleSyncConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

let aiClient: GoogleGenAI | null = null;
let lastApiKey = '';

function getAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey) return null;
  if (!aiClient || lastApiKey !== apiKey) {
    lastApiKey = apiKey;
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {'User-Agent': 'aistudio-build'},
      },
    });
  }
  return aiClient;
}

function formatSyncError(err: unknown): Error {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (/API_KEY_INVALID|PERMISSION_DENIED|403/i.test(raw)) {
    return new Error(
      'Недействительный или ограниченный ключ GEMINI_API_KEY. Проверьте ключ в разделе Settings > Secrets (или переменных окружения хостинга).'
    );
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return new Error(
      'Превышен лимит запросов Google Search API (429). Попробуйте позже или подключите ключ с увеличенной квотой в Settings > Secrets.'
    );
  }
  return err instanceof Error
    ? err
    : new Error('Ошибка синхронизации таблицы из Google Search.');
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err ?? '');
      const isTransient = /500|502|503|504|ETIMEDOUT|ECONNRESET|fetch failed/i.test(msg);
      if (!isTransient || attempt === maxRetries) {
        throw formatSyncError(err);
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * Math.pow(2, attempt)));
    }
  }
  throw formatSyncError(lastErr);
}

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
let cachedStandings: {data: StandingsSyncPayload; fetchedAt: number} | null = null;
let inflightSync: Promise<StandingsSyncPayload> | null = null;

async function fetchStandingsFromGoogle(): Promise<StandingsSyncPayload> {
  // 1. Primary keyless source: official ABFF standings template via Wikimedia API
  try {
    const live = await fetchLiveBelarusStandings();
    if (live.rows.length >= 8) {
      cachedStandings = {data: live, fetchedAt: Date.now()};
      return live;
    }
  } catch {
    // Fall through to Gemini Google Search if configured
  }

  const ai = getAIClient();
  if (!ai) {
    throw new Error(
      'Не удалось загрузить таблицу напрямую и не настроен резервный GEMINI_API_KEY.'
    );
  }

  const prompt = `Найди через Google Search самую актуальную на сегодняшний день турнирную таблицу чемпионата Беларуси по футболу — Высшая лига (Беларусбанк / Betera Высшая лига, все 16 команд).
Верни СТРОГО валидный JSON-объект без лишних пояснений со следующей структурой:
{
  "seasonLabel": "Сезон 2026" (или актуальный сезон из таблицы),
  "roundLabel": "После N туров" (или "Итоги сезона" / актуальный тур),
  "rows": [
    {
      "position": 1,
      "team": "Название команды на русском",
      "city": "Город",
      "played": 0,
      "won": 0,
      "drawn": 0,
      "lost": 0,
      "goalsFor": 0,
      "goalsAgainst": 0,
      "points": 0
    }
  ]
}
Убедись, что все числа — целые, команды отсортированы по месту с 1 по 16, а клуб «Славия-Мозырь» присутствует в списке.`;

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        tools: [{googleSearch: {}}],
      },
    })
  );

  const rawText = response.text ?? '';
  const parsed = extractJsonObject(rawText);
  if (!parsed || !Array.isArray(parsed.rows) || parsed.rows.length < 8) {
    throw new Error(
      'Не удалось распознать актуальную турнирную таблицу из ответа Google Search.'
    );
  }

  const rawRows = parsed.rows.slice(0, 20) as Array<Record<string, unknown>>;
  const normalizedRows: StandingRowPayload[] = rawRows.map((raw, idx) => {
    const team = String(raw.team ?? '').trim().slice(0, 60) || `Клуб ${idx + 1}`;
    const known = KNOWN_CLUB_META.find((m) => m.match.test(team));
    const position = clampInt(raw.position, 1, 24, idx + 1);
    const played = clampInt(raw.played, 0, 60, 0);
    const won = clampInt(raw.won, 0, 60, 0);
    const drawn = clampInt(raw.drawn, 0, 60, 0);
    const lost = clampInt(raw.lost, 0, 60, Math.max(0, played - won - drawn));
    const goalsFor = clampInt(raw.goalsFor, 0, 200, 0);
    const goalsAgainst = clampInt(raw.goalsAgainst, 0, 200, 0);
    const points = clampInt(raw.points, 0, 180, won * 3 + drawn);

    return {
      position,
      clubId: known?.clubId ?? slugifyTeamName(team),
      team,
      city: String(raw.city ?? '').trim().slice(0, 48) || known?.city || 'Беларусь',
      played,
      won,
      drawn,
      lost,
      goalsFor,
      goalsAgainst,
      points,
      zone: resolveZone(position, rawRows.length),
      ...(known?.isSlavia ? {isSlavia: true} : {}),
    };
  });

  normalizedRows.sort((a, b) => a.position - b.position);
  normalizedRows.forEach((row, idx) => {
    row.position = idx + 1;
    row.zone = resolveZone(row.position, normalizedRows.length);
  });

  const sources: GroundingSource[] = [];
  const seenUrls = new Set<string>();
  const chunks =
    response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title;
    if (
      typeof uri === 'string' &&
      /^https?:\/\//i.test(uri) &&
      !seenUrls.has(uri)
    ) {
      seenUrls.add(uri);
      sources.push({
        title: (title || new URL(uri).hostname).slice(0, 80),
        url: uri.slice(0, 240),
      });
      if (sources.length >= 6) break;
    }
  }

  const nowIso = new Date().toISOString();
  const payload: StandingsSyncPayload = {
    seasonLabel: String(parsed.seasonLabel ?? 'Сезон 2026').trim().slice(0, 60),
    roundLabel: String(parsed.roundLabel ?? 'Актуальное положение').trim().slice(0, 90),
    lastSyncedIso: nowIso,
    sourceNote: 'Автообновление через Google Search (Высшая лига Беларуси)',
    sources,
    rows: normalizedRows,
  };

  cachedStandings = {data: payload, fetchedAt: Date.now()};
  return payload;
}

export async function getStandingsSynced(
  forceFresh: boolean
): Promise<StandingsSyncPayload> {
  if (
    !forceFresh &&
    cachedStandings &&
    Date.now() - cachedStandings.fetchedAt < CACHE_TTL_MS
  ) {
    return cachedStandings.data;
  }
  if (!inflightSync) {
    inflightSync = fetchStandingsFromGoogle().finally(() => {
      inflightSync = null;
    });
  }
  return inflightSync;
}
