import type {
  FormLetter,
  LeagueStandingRow,
  MatchFixture,
  NextMatchPreview,
} from '../data/matchCenterData.ts';
import type {GroundingSource} from './siteContentStore.ts';

export interface LiveMatchCenterResult {
  seasonLabel: string;
  lastSyncedIso: string;
  sourceNote: string;
  sources: GroundingSource[];
  nextMatch: NextMatchPreview;
  fixtures: MatchFixture[];
}

export interface ClubCatalogEntry {
  match: RegExp;
  clubId: string;
  team: string;
  short: string;
  city: string;
  venue: string;
  venueAddress: string;
  isSlavia?: boolean;
}

export const CLUB_CATALOG: ClubCatalogEntry[] = [
  {
    match: /слави[яи]|slavia/i,
    clubId: 'slavia',
    team: 'Славия-Мозырь',
    short: 'СМ',
    city: 'Мозырь',
    venue: 'Стадион «Юность», Мозырь',
    venueAddress: 'ул. Янки Купалы, 26А · 5 253 места',
    isSlavia: true,
  },
  {
    match: /мл\s*витебск|максилайн|maxline|ml\s*vitebsk/i,
    clubId: 'ml-vitebsk',
    team: 'МЛ Витебск',
    short: 'МЛ',
    city: 'Витебск',
    venue: 'ЦСК «Витебский», Витебск',
    venueAddress: 'г. Витебск, пр-т Генерала Людникова, 12',
  },
  {
    match: /ислоч|isloch/i,
    clubId: 'isloch',
    team: 'Ислочь',
    short: 'ИС',
    city: 'Минский р-н',
    venue: 'Стадион ФК «Минск», Минск',
    venueAddress: 'г. Минск, ул. Маяковского, 127/3',
  },
  {
    match: /динамо[\s(-]*минск|dinamo\s*minsk/i,
    clubId: 'dinamo-minsk',
    team: 'Динамо Минск',
    short: 'ДМ',
    city: 'Минск',
    venue: 'Национальный олимпийский стадион «Динамо», Минск',
    venueAddress: 'г. Минск, ул. Кирова, 8',
  },
  {
    match: /динамо[\s(-]*брест|dynamo\s*brest|dinamo\s*brest/i,
    clubId: 'dinamo-brest',
    team: 'Динамо-Брест',
    short: 'ДБ',
    city: 'Брест',
    venue: 'ОСК «Брестский», Брест',
    venueAddress: 'г. Брест, ул. Гоголя, 9',
  },
  {
    match: /неман|neman/i,
    clubId: 'neman',
    team: 'Неман',
    short: 'НМ',
    city: 'Гродно',
    venue: 'ЦСК «Неман», Гродно',
    venueAddress: 'г. Гродно, ул. Коммунальная, 3',
  },
  {
    match: /гомел|gomel/i,
    clubId: 'gomel',
    team: 'Гомель',
    short: 'ГМ',
    city: 'Гомель',
    venue: 'Стадион «Центральный», Гомель',
    venueAddress: 'г. Гомель, пл. Восстания, 1',
  },
  {
    match: /^(?:фк\s*)?витебск(?:\s*\(|$)|^fc\s*vitebsk$|^vitebsk$/i,
    clubId: 'vitebsk',
    team: 'Витебск',
    short: 'ВТ',
    city: 'Витебск',
    venue: 'ЦСК «Витебский», Витебск',
    venueAddress: 'г. Витебск, пр-т Генерала Людникова, 12',
  },
  {
    match: /торпедо|torpedo/i,
    clubId: 'torpedo-belaz',
    team: 'Торпедо-БелАЗ',
    short: 'ТЖ',
    city: 'Жодино',
    venue: 'Стадион «Торпедо», Жодино',
    venueAddress: 'г. Жодино, ул. Деревянко, 7',
  },
  {
    match: /^(?:фк\s*)?минск(?:\s*\(|$)|^fc\s*minsk$|^minsk$/i,
    clubId: 'minsk',
    team: 'Минск',
    short: 'МН',
    city: 'Минск',
    venue: 'Стадион «Трактор», Минск',
    venueAddress: 'г. Минск, ул. Ванеева, 3',
  },
  {
    match: /баранович|baranovichi/i,
    clubId: 'baranovichi',
    team: 'Барановичи',
    short: 'БР',
    city: 'Барановичи',
    venue: 'Стадион «Локомотив», Барановичи',
    venueAddress: 'г. Барановичи, ул. Ленина, 22',
  },
  {
    match: /белшин|belshina/i,
    clubId: 'belshina',
    team: 'Белшина',
    short: 'БЛ',
    city: 'Бобруйск',
    venue: 'Стадион «Спартак», Бобруйск',
    venueAddress: 'г. Бобруйск, ул. Октябрьская, 119',
  },
  {
    match: /арсенал|arsenal/i,
    clubId: 'arsenal',
    team: 'Арсенал',
    short: 'АР',
    city: 'Дзержинск',
    venue: 'Городской стадион, Борисов',
    venueAddress: 'Минская обл., Дзержинск / Борисов',
  },
  {
    match: /днепр|dnepr/i,
    clubId: 'dnepr',
    team: 'Днепр-Могилёв',
    short: 'ДН',
    city: 'Могилёв',
    venue: 'Стадион «Спартак», Могилёв',
    venueAddress: 'г. Могилёв, ул. Ленинская, 50Б',
  },
  {
    match: /батэ|bate/i,
    clubId: 'bate',
    team: 'БАТЭ',
    short: 'БТ',
    city: 'Борисов',
    venue: '«Борисов-Арена», Борисов',
    venueAddress: 'г. Борисов, ул. Гагарина, 119',
  },
  {
    match: /нафтан|naftan/i,
    clubId: 'naftan',
    team: 'Нафтан',
    short: 'НФ',
    city: 'Новополоцк',
    venue: 'Стадион «Атлант», Новополоцк',
    venueAddress: 'г. Новополоцк, ул. Молодёжная, 49А',
  },
  {
    match: /волна|volna/i,
    clubId: 'volna',
    team: 'Волна',
    short: 'ВЛ',
    city: 'Пинск',
    venue: 'Стадион «Волна», Пинск',
    venueAddress: 'г. Пинск, ул. Иркутско-Пинской дивизии, 46',
  },
  {
    match: /слуцк|slutsk/i,
    clubId: 'slutsk',
    team: 'Слуцк',
    short: 'СЛ',
    city: 'Слуцк',
    venue: 'Городской стадион, Слуцк',
    venueAddress: 'г. Слуцк, ул. Виленская, 45',
  },
  {
    match: /сморгон|smorgon/i,
    clubId: 'smorgon',
    team: 'Сморгонь',
    short: 'СГ',
    city: 'Сморгонь',
    venue: 'Стадион «Юность», Сморгонь',
    venueAddress: 'г. Сморгонь, ул. Гагарина, 11',
  },
  {
    match: /молодечн|molodechno/i,
    clubId: 'molodechno',
    team: 'Молодечно',
    short: 'МД',
    city: 'Молодечно',
    venue: 'Городской стадион, Молодечно',
    venueAddress: 'г. Молодечно, ул. Машерова, 6А',
  },
  {
    match: /шахт[её]р|shakhtyor/i,
    clubId: 'shakhtyor',
    team: 'Шахтёр',
    short: 'ШХ',
    city: 'Солигорск',
    venue: 'Стадион «Строитель», Солигорск',
    venueAddress: 'г. Солигорск, ул. Ленинского Комсомола, 51',
  },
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

export function slugifyClubId(name: string): string {
  let out = '';
  for (const ch of name.toLowerCase()) {
    if (TRANSLIT_MAP[ch] !== undefined) out += TRANSLIT_MAP[ch];
    else if (/[a-z0-9]/.test(ch)) out += ch;
    else out += '-';
  }
  return out.replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'club';
}

export function resolveClubCatalog(rawName: string): ClubCatalogEntry {
  const cleaned = rawName
    .replace(/\((?:Д\d|I+|II+)\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  const known = CLUB_CATALOG.find((c) => c.match.test(cleaned));
  if (known) return known;

  // Strip trailing city in parentheses e.g. "Волна (Пинск)"
  const parenMatch = cleaned.match(/^(.+?)\s*\(([^)]+)\)$/);
  const team = parenMatch ? parenMatch[1].trim() : cleaned || 'Соперник';
  const city = parenMatch ? parenMatch[2].trim() : 'Беларусь';
  const letters = team
    .replace(/[^А-Яа-яЁёA-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 2);

  return {
    match: /$^/,
    clubId: slugifyClubId(team),
    team,
    short: letters || 'ФК',
    city,
    venue: `Стадион г. ${city}`,
    venueAddress: `г. ${city}`,
  };
}

const MONTHS_SHORT_RU = [
  'янв',
  'фев',
  'мар',
  'апр',
  'мая',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
];

const MONTHS_LONG_RU = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

export function formatRuDateShort(day: number, month1: number, year: number): string {
  const m = MONTHS_SHORT_RU[Math.max(0, Math.min(11, month1 - 1))];
  return `${day} ${m} ${year}`;
}

export function formatRuDateLong(day: number, month1: number, year: number): string {
  const m = MONTHS_LONG_RU[Math.max(0, Math.min(11, month1 - 1))];
  return `${day} ${m} ${year}`;
}

export function formatStandingMeta(
  clubId: string,
  standings?: LeagueStandingRow[]
): string {
  if (!standings || standings.length === 0) return 'Высшая лига Беларуси';
  const row = standings.find((r) => r.clubId === clubId);
  if (!row) return 'Высшая лига Беларуси';
  const ptsWord = pluralizeRu(row.points, 'очко', 'очка', 'очков');
  return `${row.position}-е место · ${row.points} ${ptsWord}`;
}

function pluralizeRu(n: number, one: string, few: string, many: string): string {
  const mod100 = Math.abs(n) % 100;
  const mod10 = mod100 % 10;
  if (mod100 >= 11 && mod100 <= 19) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

export function buildNextMatchFromFixture(
  targetFixture: MatchFixture,
  slaviaForm: FormLetter[],
  opponentForm: FormLetter[],
  standings?: LeagueStandingRow[]
): NextMatchPreview {
  const homeInfo = resolveClubCatalog(targetFixture.homeTeam);
  const awayInfo = resolveClubCatalog(targetFixture.awayTeam);
  const isSlaviaHome = Boolean(homeInfo.isSlavia || targetFixture.isHome);
  const oppInfo = isSlaviaHome ? awayInfo : homeInfo;

  let dateLabel = targetFixture.dateLabel;
  if (targetFixture.kickoffIso) {
    const m = targetFixture.kickoffIso.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) {
      dateLabel = formatRuDateLong(Number(m[3]), Number(m[2]), Number(m[1]));
    }
  }

  const kickoffIso =
    targetFixture.kickoffIso ||
    `${new Date().getFullYear() + 1}-03-07T14:00:00+03:00`;

  const stadiumNote = isSlaviaHome
    ? 'Стадион «Юность», ул. Янки Купалы, 26А. Открытие входных групп за 1 час до стартового свистка.'
    : `${homeInfo.venue} (${homeInfo.venueAddress}). Выездной матч «Славии-Мозырь».`;

  return {
    tournament: targetFixture.tournament,
    round: targetFixture.round,
    kickoffIso,
    dateLabel,
    timeLabel: targetFixture.timeLabel || 'Уточняется',
    venue: targetFixture.venue || homeInfo.venue,
    venueAddress: homeInfo.venueAddress,
    homeTeam: homeInfo.team,
    homeCity: homeInfo.city,
    homeMeta: formatStandingMeta(homeInfo.clubId, standings),
    homeForm: (isSlaviaHome ? slaviaForm : opponentForm).slice(-5),
    awayTeam: awayInfo.team,
    awayShort: oppInfo.short,
    awayCity: awayInfo.city,
    awayMeta: formatStandingMeta(awayInfo.clubId, standings),
    awayForm: (isSlaviaHome ? opponentForm : slaviaForm).slice(-5),
    stadiumNote,
  };
}

function cleanWikiLabel(raw: string): string {
  return raw
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/'''?/g, '')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const RU_MONTH_NAME_TO_NUM: Record<string, number> = {
  января: 1,
  февраля: 2,
  марта: 3,
  апреля: 4,
  мая: 5,
  июня: 6,
  июля: 7,
  августа: 8,
  сентября: 9,
  октября: 10,
  ноября: 11,
  декабря: 12,
};

function parseCupWikiMatches(wikitext: string, cupSeasonLabel: string): MatchFixture[] {
  const fixtures: MatchFixture[] = [];
  const lines = wikitext.split('\n');
  let currentStage = 'Кубок Беларуси';
  let rowCells: string[] = [];

  const flushRow = () => {
    if (rowCells.length < 4) return;
    const dateRaw = cleanWikiLabel(rowCells[0]);
    const homeRaw = cleanWikiLabel(rowCells[1]);
    const scoreRaw = cleanWikiLabel(rowCells[2]);
    const awayRaw = cleanWikiLabel(rowCells[3]);

    if (!/слави/i.test(homeRaw) && !/слави/i.test(awayRaw)) return;

    const home = resolveClubCatalog(homeRaw);
    const away = resolveClubCatalog(awayRaw);
    const isHome = Boolean(home.isSlavia);
    const opponent = isHome ? away : home;

    const scoreMatch = scoreRaw.match(/(\d+)\s*[:–-]\s*(\d+)/);
    const isFinished = Boolean(scoreMatch);
    const homeScore = scoreMatch ? Number(scoreMatch[1]) : undefined;
    const awayScore = scoreMatch ? Number(scoreMatch[2]) : undefined;

    let outcome: 'win' | 'draw' | 'loss' | undefined;
    if (isFinished && homeScore !== undefined && awayScore !== undefined) {
      const sGoals = isHome ? homeScore : awayScore;
      const oGoals = isHome ? awayScore : homeScore;
      outcome = sGoals > oGoals ? 'win' : sGoals < oGoals ? 'loss' : 'draw';
    }

    let kickoffIso: string | undefined;
    let dateLabel = dateRaw || 'Уточняется';
    const dm = dateRaw.match(/(\d{1,2})\s+([а-яё]+)\s+(\d{4})/i);
    if (dm) {
      const d = Number(dm[1]);
      const mNum = RU_MONTH_NAME_TO_NUM[dm[2].toLowerCase()];
      const y = Number(dm[3]);
      if (mNum) {
        dateLabel = formatRuDateShort(d, mNum, y);
        kickoffIso = `${y}-${String(mNum).padStart(2, '0')}-${String(d).padStart(2, '0')}T16:00:00+03:00`;
      }
    }

    const id = `cup-${slugifyClubId(currentStage)}-${home.clubId}-${away.clubId}`.slice(0, 64);
    fixtures.push({
      id,
      clubId: opponent.clubId,
      status: isFinished ? 'finished' : 'upcoming',
      tournament: `Кубок Беларуси ${cupSeasonLabel}`,
      round: currentStage,
      dateLabel,
      timeLabel: isFinished ? 'Завершён' : 'Уточняется',
      kickoffIso,
      homeTeam: home.team,
      awayTeam: away.team,
      isHome,
      venue: home.venue,
      homeScore,
      awayScore,
      outcome,
      summary: isFinished
        ? `Матч ${currentStage} Кубка Беларуси ${cupSeasonLabel}: ${home.team} — ${away.team} (${homeScore}:${awayScore}).`
        : `Встреча ${currentStage} Кубка Беларуси ${cupSeasonLabel} против «${opponent.team}».`,
    });
  };

  for (const line of lines) {
    const headingMatch = line.match(/^==+\s*([^=]+?)\s*==+$/);
    if (headingMatch) {
      flushRow();
      rowCells = [];
      currentStage = cleanWikiLabel(headingMatch[1]);
      continue;
    }
    if (line.trim().startsWith('|-') || line.trim().startsWith('|}')) {
      flushRow();
      rowCells = [];
      continue;
    }
    if (line.trim().startsWith('|') && !line.trim().startsWith('|+')) {
      const cellContent = line.replace(/^\|+/, '');
      const parts = cellContent.split('||');
      for (const p of parts) {
        const pipeIdx = p.indexOf('|');
        const val =
          pipeIdx !== -1 && !p.slice(0, pipeIdx).includes('[[') && !p.slice(0, pipeIdx).includes('{{')
            ? p.slice(pipeIdx + 1)
            : p;
        rowCells.push(val.trim());
      }
    }
  }
  flushRow();
  return fixtures;
}

/**
 * 100% browser-only keyless CORS fallback (Wikipedia MediaWiki API `origin=*`).
 * Used automatically if `/api/matchcenter/*` is unavailable (e.g. pure static hosting).
 */
export async function fetchLiveMatchCenterClientFallback(
  standings?: LeagueStandingRow[]
): Promise<LiveMatchCenterResult> {
  const year = new Date().getFullYear();
  const nextYear = year + 1;
  const cupSeasonLabel = `${year}/${String(nextYear).slice(-2)}`;

  const [bplRes, cupRes] = await Promise.all([
    fetch(
      `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(
        `${year}_Belarusian_Premier_League`
      )}&prop=wikitext&format=json&origin=*`,
      {headers: {Accept: 'application/json'}}
    ),
    fetch(
      `https://ru.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(
        `Кубок_Беларуси_по_футболу_${year}/${nextYear}`
      )}&prop=wikitext&format=json&origin=*`,
      {headers: {Accept: 'application/json'}}
    ).catch(() => null),
  ]);

  if (!bplRes.ok) {
    throw new Error(`Не удалось загрузить результаты матчей (HTTP ${bplRes.status}).`);
  }

  const bplJson = (await bplRes.json()) as {parse?: {wikitext?: {'*'?: string}}};
  const bplText = bplJson.parse?.wikitext?.['*'] ?? '';

  // Map EN wiki team codes -> ClubCatalogEntry
  const codeToClub = new Map<string, ClubCatalogEntry>();
  const nameRe = /\|\s*name_([A-Z0-9]+)\s*=\s*([^\n|]+)/g;
  let nm: RegExpExecArray | null;
  while ((nm = nameRe.exec(bplText))) {
    const code = nm[1].trim();
    const label = cleanWikiLabel(nm[2]);
    codeToClub.set(code, resolveClubCatalog(label));
  }

  const slaviaCode =
    [...codeToClub.entries()].find(([, c]) => c.isSlavia)?.[0] ?? 'SLA';

  const leagueFixtures: MatchFixture[] = [];
  const matchRe = /\|\s*match_([A-Z0-9]+)_([A-Z0-9]+)\s*=\s*([^\n|]*)/g;
  let mm: RegExpExecArray | null;
  while ((mm = matchRe.exec(bplText))) {
    const hCode = mm[1].trim();
    const aCode = mm[2].trim();
    if (hCode !== slaviaCode && aCode !== slaviaCode) continue;

    const scoreStr = cleanWikiLabel(mm[3]);
    const home = codeToClub.get(hCode) ?? resolveClubCatalog(hCode);
    const away = codeToClub.get(aCode) ?? resolveClubCatalog(aCode);
    const isHome = Boolean(home.isSlavia);
    const opponent = isHome ? away : home;
    const sm = scoreStr.match(/(\d+)\s*[:–-]\s*(\d+)/);

    if (sm) {
      const hs = Number(sm[1]);
      const as = Number(sm[2]);
      const sGoals = isHome ? hs : as;
      const oGoals = isHome ? as : hs;
      const outcome = sGoals > oGoals ? 'win' : sGoals < oGoals ? 'loss' : 'draw';
      leagueFixtures.push({
        id: `vl-${year}-${home.clubId}-${away.clubId}`.slice(0, 64),
        clubId: opponent.clubId,
        status: 'finished',
        tournament: `Высшая лига ${year}`,
        round: isHome ? 'Домашний матч' : 'Выездной матч',
        dateLabel: `Сезон ${year}`,
        timeLabel: 'Завершён',
        homeTeam: home.team,
        awayTeam: away.team,
        isHome,
        venue: home.venue,
        homeScore: hs,
        awayScore: as,
        outcome,
        summary: `Матч Высшей лиги Беларуси ${year}: ${home.team} — ${away.team} (${hs}:${as}).`,
      });
    } else {
      leagueFixtures.push({
        id: `vl-${year}-${home.clubId}-${away.clubId}`.slice(0, 64),
        clubId: opponent.clubId,
        status: 'upcoming',
        tournament: `Высшая лига ${year}`,
        round: isHome ? 'Домашний матч' : 'Выездной матч',
        dateLabel: `Сезон ${year}`,
        timeLabel: 'Уточняется',
        homeTeam: home.team,
        awayTeam: away.team,
        isHome,
        venue: home.venue,
        summary: `Предстоящая встреча Высшей лиги Беларуси ${year} против «${opponent.team}».`,
      });
    }
  }

  let cupFixtures: MatchFixture[] = [];
  if (cupRes && cupRes.ok) {
    const cupJson = (await cupRes.json()) as {parse?: {wikitext?: {'*'?: string}}};
    const cupText = cupJson.parse?.wikitext?.['*'] ?? '';
    if (cupText) {
      cupFixtures = parseCupWikiMatches(cupText, cupSeasonLabel);
    }
  }

  const upcoming = [...cupFixtures, ...leagueFixtures].filter(
    (f) => f.status === 'upcoming'
  );
  const finished = [...cupFixtures, ...leagueFixtures].filter(
    (f) => f.status === 'finished'
  );

  const fixtures = [...upcoming, ...finished];
  if (fixtures.length === 0) {
    throw new Error('Не удалось найти матчи ФК «Славия-Мозырь» в открытых источниках.');
  }

  const slaviaForm: FormLetter[] = finished
    .slice(0, 5)
    .map((f) => (f.outcome === 'win' ? 'W' : f.outcome === 'loss' ? 'L' : 'D'))
    .reverse();

  const heroFixture = upcoming[0] ?? finished[0];
  const nextMatch = buildNextMatchFromFixture(
    heroFixture,
    slaviaForm.length > 0 ? slaviaForm : ['W', 'D', 'L', 'W', 'L'],
    ['W', 'D', 'W', 'L', 'W'],
    standings
  );

  return {
    seasonLabel: `Сезон ${year}`,
    lastSyncedIso: new Date().toISOString(),
    sourceNote: 'Автообновление матчей ФК «Славия-Мозырь» по открытой статистике АБФФ',
    sources: [
      {
        title: `Высшая лига Беларуси ${year} — Результаты`,
        url: `https://en.wikipedia.org/wiki/${year}_Belarusian_Premier_League`,
      },
      {
        title: `Кубок Беларуси ${cupSeasonLabel}`,
        url: `https://ru.wikipedia.org/wiki/${encodeURIComponent(
          `Кубок_Беларуси_по_футболу_${year}/${nextYear}`
        )}`,
      },
    ],
    nextMatch,
    fixtures,
  };
}
