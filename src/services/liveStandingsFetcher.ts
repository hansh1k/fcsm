import type {LeagueStandingRow, StandingZone} from '../data/matchCenterData.ts';
import type {GroundingSource} from './siteContentStore.ts';

export interface LiveStandingsResult {
  seasonLabel: string;
  roundLabel: string;
  lastSyncedIso: string;
  sourceNote: string;
  sources: GroundingSource[];
  rows: LeagueStandingRow[];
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
  return out.replace(/-+/g, '-').replace(/^-|-$/g, '') || 'club';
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

function cleanWikiLabel(raw: string): string {
  let s = raw
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/'''?/g, '')
    .trim();

  // Convert [[Target|Display]] -> Display, [[Display]] -> Display
  s = s.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2');
  s = s.replace(/\[\[([^\]]+)\]\]/g, '$1');
  // Remove leftover templates like {{Флаг|...}}
  s = s.replace(/\{\{[^}]*\}\}/g, '');
  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Extracts top-level `key=value` parameters from a MediaWiki template/invoke block
 * without splitting on `|` inside nested `[[Page|Display]]` links or `{{...}}` templates.
 */
function extractWikiParams(wikitext: string): Map<string, string> {
  const params = new Map<string, string>();
  const invokeStart = wikitext.indexOf('{{#invoke:');
  const text = invokeStart >= 0 ? wikitext.slice(invokeStart) : wikitext;

  const chunks: string[] = [];
  let braceDepth = 0;
  let linkDepth = 0;
  let current = '';

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (ch === '{' && next === '{') {
      braceDepth++;
      current += '{{';
      i++;
      continue;
    }
    if (ch === '}' && next === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
      if (braceDepth === 0) {
        chunks.push(current);
        break;
      }
      current += '}}';
      i++;
      continue;
    }
    if (ch === '[' && next === '[') {
      linkDepth++;
      current += '[[';
      i++;
      continue;
    }
    if (ch === ']' && next === ']') {
      linkDepth = Math.max(0, linkDepth - 1);
      current += ']]';
      i++;
      continue;
    }
    if (ch === '|' && braceDepth === 1 && linkDepth === 0) {
      chunks.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  if (current) chunks.push(current);

  for (const chunk of chunks) {
    const eqIdx = chunk.indexOf('=');
    if (eqIdx === -1) continue;
    const key = chunk.slice(0, eqIdx).trim();
    const val = chunk.slice(eqIdx + 1).trim();
    if (/^[a-zA-Z0-9_]+$/.test(key)) {
      params.set(key, val);
    }
  }
  return params;
}

/**
 * Parses Wikimedia `{{#invoke:Sports table|main|...}}` template wikitext used for
 * `Шаблон:Таблица чемпионата Беларуси по футболу YYYY` (sourced directly from ABFF).
 */
export function parseWikipediaSportsTable(
  wikitext: string,
  seasonYear: number
): LiveStandingsResult | null {
  const stripped = wikitext.replace(/<!--[\s\S]*?-->/g, '');
  const params = extractWikiParams(stripped);

  const orderRaw = params.get('team_order');
  if (!orderRaw) return null;

  const teamCodes = orderRaw
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);

  if (teamCodes.length < 8) return null;

  let maxPlayed = 0;
  const rows: LeagueStandingRow[] = [];

  teamCodes.forEach((code, idx) => {
    const rawName = params.get(`name_${code}`) ?? code;
    const team = cleanWikiLabel(rawName) || code;
    const known = KNOWN_CLUB_META.find((m) => m.match.test(team));

    const won = Number.parseInt(params.get(`win_${code}`) ?? '0', 10) || 0;
    const drawn = Number.parseInt(params.get(`draw_${code}`) ?? '0', 10) || 0;
    const lost = Number.parseInt(params.get(`loss_${code}`) ?? '0', 10) || 0;
    const goalsFor = Number.parseInt(params.get(`gf_${code}`) ?? '0', 10) || 0;
    const goalsAgainst = Number.parseInt(params.get(`ga_${code}`) ?? '0', 10) || 0;
    const adjustPts =
      Number.parseInt(
        params.get(`adjust_points_${code}`) ??
          params.get(`startpoints_${code}`) ??
          '0',
        10
      ) || 0;

    const played = won + drawn + lost;
    if (played > maxPlayed) maxPlayed = played;

    const points = Math.max(0, won * 3 + drawn + adjustPts);
    const position = idx + 1;

    rows.push({
      position,
      clubId: known?.clubId ?? slugifyTeamName(team),
      team,
      city: known?.city ?? 'Беларусь',
      played,
      won,
      drawn,
      lost,
      goalsFor,
      goalsAgainst,
      points,
      zone: resolveZone(position, teamCodes.length),
      ...(known?.isSlavia ? {isSlavia: true} : {}),
    });
  });

  if (rows.length < 8) return null;

  const updateRaw = (params.get('update') ?? '').trim();
  let roundLabel: string;
  if (/^complete$/i.test(updateRaw)) {
    roundLabel =
      maxPlayed > 0 ? `Итоги сезона (${maxPlayed} туров)` : 'Итоги сезона';
  } else if (updateRaw && !/^future$/i.test(updateRaw)) {
    roundLabel =
      maxPlayed > 0
        ? `После ${maxPlayed} туров (${cleanWikiLabel(updateRaw)})`
        : `Обновлено: ${cleanWikiLabel(updateRaw)}`;
  } else {
    roundLabel = maxPlayed > 0 ? `После ${maxPlayed} туров` : 'Сезон не начался';
  }

  const sources: GroundingSource[] = [];
  const sourceParam = params.get('source') ?? '';
  const extLinkMatch = sourceParam.match(/\[(https?:\/\/[^\s\]]+)(?:\s+([^\]]+))?\]/);
  if (extLinkMatch) {
    sources.push({
      title: (extLinkMatch[2] || 'Официальный сайт АБФФ').trim(),
      url: extLinkMatch[1].trim(),
    });
  } else {
    sources.push({
      title: 'АБФФ — Высшая лига Беларуси',
      url: 'https://championship.abff.by/male/tournaments/1/',
    });
  }
  sources.push({
    title: `Таблица чемпионата Беларуси ${seasonYear}`,
    url: `https://ru.wikipedia.org/wiki/${encodeURIComponent(
      `Чемпионат_Беларуси_по_футболу_${seasonYear}`
    )}`,
  });

  return {
    seasonLabel: `Сезон ${seasonYear}`,
    roundLabel,
    lastSyncedIso: new Date().toISOString(),
    sourceNote: 'Автообновление по официальной таблице АБФФ (Высшая лига Беларуси)',
    sources,
    rows,
  };
}

/**
 * Fetches live Belarusian Premier League standings directly via the public CORS-enabled
 * Wikimedia API (`origin=*`) with ZERO API keys and ZERO server dependency.
 * Works identically in browser (even on pure static hosting / Vercel) and Node.js.
 */
export async function fetchLiveBelarusStandings(): Promise<LiveStandingsResult> {
  const currentYear = new Date().getFullYear();
  const candidateYears = [currentYear, currentYear - 1];
  let lastError: string | null = null;

  for (const year of candidateYears) {
    const pageTitle = `Шаблон:Таблица чемпионата Беларуси по футболу ${year}`;
    const apiUrl =
      `https://ru.wikipedia.org/w/api.php?action=parse` +
      `&page=${encodeURIComponent(pageTitle)}` +
      `&prop=wikitext&format=json&origin=*`;

    try {
      const res = await fetch(apiUrl, {
        headers: {Accept: 'application/json'},
      });
      if (!res.ok) {
        lastError = `HTTP ${res.status}`;
        continue;
      }
      const json = (await res.json()) as {
        error?: {info?: string};
        parse?: {wikitext?: {'*'?: string}};
      };
      const wikitext = json.parse?.wikitext?.['*'];
      if (!wikitext) {
        lastError = json.error?.info || 'Шаблон таблицы не найден';
        continue;
      }
      const parsed = parseWikipediaSportsTable(wikitext, year);
      if (parsed && parsed.rows.length >= 8) {
        return parsed;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  throw new Error(
    `Не удалось загрузить актуальную таблицу чемпионата (${lastError ?? 'источник временно недоступен'}).`
  );
}
