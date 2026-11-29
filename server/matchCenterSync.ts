import type {
  FormLetter,
  LeagueStandingRow,
  MatchFixture,
  NextMatchPreview,
} from '../src/data/matchCenterData.ts';
import {
  buildNextMatchFromFixture,
  fetchLiveMatchCenterClientFallback,
  formatRuDateShort,
  resolveClubCatalog,
  slugifyClubId,
  type LiveMatchCenterResult,
} from '../src/services/liveMatchCenterFetcher.ts';
import {fetchLiveBelarusStandings} from '../src/services/liveStandingsFetcher.ts';

interface RawParsedMatch {
  tournament: string;
  roundNum: number;
  roundLabel: string;
  dateStr: string;
  timeStr: string;
  kickoffIso?: string;
  sortTs: number;
  homeRaw: string;
  awayRaw: string;
  homeClubId: string;
  awayClubId: string;
  homeTeam: string;
  awayTeam: string;
  homeVenue: string;
  isSlavia: boolean;
  isSlaviaHome: boolean;
  status: 'upcoming' | 'finished';
  homeScore?: number;
  awayScore?: number;
  isCup: boolean;
}

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
let cachedMatchCenter: {data: LiveMatchCenterResult; fetchedAt: number} | null =
  null;
let inflightMatchSync: Promise<LiveMatchCenterResult> | null = null;

function cleanHtmlText(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseFootballByScheduleHtml(
  html: string,
  options: {tournament: string; isCup: boolean; fallbackYear: number}
): RawParsedMatch[] {
  const matches: RawParsedMatch[] = [];
  // Scan sequentially for stage/round headers and match rows
  const tokenRe =
    /<tr[^>]*>[\s\S]*?<\/tr>|<h[1-6][^>]*>[\s\S]*?<\/h[1-6]>|<div[^>]*class="[^"]*(?:tour|stage|head)[^"]*"[^>]*>[\s\S]*?<\/div>/gi;
  const tokens = html.match(tokenRe) || [];

  let currentStage = options.isCup ? 'Кубок Беларуси' : 'Высшая лига';
  let currentRoundNum = 0;

  for (const token of tokens) {
    // Check if this is a match row with sch-date + sch-teams
    const dateM = token.match(/<td[^>]*sch-date[^>]*>([\s\S]*?)<\/td>/i);
    const timeM = token.match(/<td[^>]*sch-time[^>]*>([\s\S]*?)<\/td>/i);
    const teamsM = token.match(/<td[^>]*sch-teams[^>]*>([\s\S]*?)<\/td>/i);
    const scoreM = token.match(/<td[^>]*sch-score[^>]*>([\s\S]*?)<\/td>/i);

    if (!dateM || !teamsM || !scoreM) {
      const txt = cleanHtmlText(token);
      if (txt.length > 0 && txt.length < 80) {
        const tourMatch = txt.match(/^(\d+)\s*тур/i);
        if (tourMatch && !options.isCup) {
          currentRoundNum = Number(tourMatch[1]);
          currentStage = `${currentRoundNum}-й тур`;
        } else if (
          options.isCup &&
          /(?:1\/\d+|финал|раунд|квалификац)/i.test(txt)
        ) {
          currentStage = txt
            .replace(/\.\s*1\s*матчи?/i, ' · 1-й матч')
            .replace(/\.\s*2\s*матчи?/i, ' · Ответный');
        }
      }
      continue;
    }

    const dateStr = cleanHtmlText(dateM[1]);
    const timeStr = cleanHtmlText(timeM ? timeM[1] : '');
    const teamsStr = cleanHtmlText(teamsM[1]);
    const scoreStr = cleanHtmlText(scoreM[1]);

    // Extract round from protocol link e.g. href="30/7/"
    let roundNum = currentRoundNum;
    const protoM = token.match(/href="(\d+)\/\d+\/"/i);
    if (protoM && !options.isCup) {
      roundNum = Number(protoM[1]);
    }
    const roundLabel =
      !options.isCup && roundNum > 0 ? `${roundNum}-й тур` : currentStage;

    // Split "Home - Away" safely (football.by always uses " - " between <a> tags)
    const linkMatches = [...teamsM[1].matchAll(/<a[^>]*>([\s\S]*?)<\/a>/gi)];
    let homeRaw = '';
    let awayRaw = '';
    if (linkMatches.length >= 2) {
      homeRaw = cleanHtmlText(linkMatches[0][1]);
      awayRaw = cleanHtmlText(linkMatches[1][1]);
    } else {
      const sepIdx = teamsStr.indexOf(' - ');
      if (sepIdx === -1) continue;
      homeRaw = teamsStr.slice(0, sepIdx).trim();
      awayRaw = teamsStr.slice(sepIdx + 3).trim();
    }
    if (!homeRaw || !awayRaw) continue;

    const home = resolveClubCatalog(homeRaw);
    const away = resolveClubCatalog(awayRaw);
    const isSlaviaHome = Boolean(home.isSlavia);
    const isSlavia = isSlaviaHome || Boolean(away.isSlavia);

    const parsedScore = scoreStr.match(/^(\d+)\s*:\s*(\d+)/);
    const status: 'upcoming' | 'finished' = parsedScore
      ? 'finished'
      : 'upcoming';
    const homeScore = parsedScore ? Number(parsedScore[1]) : undefined;
    const awayScore = parsedScore ? Number(parsedScore[2]) : undefined;

    let kickoffIso: string | undefined;
    let sortTs = Date.UTC(options.fallbackYear + 1, 2, 10);
    const dm = dateStr.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
    if (dm) {
      const day = Number(dm[1]);
      const month = Number(dm[2]);
      const year = Number(dm[3]);
      const tm = timeStr.match(/^(\d{1,2}):(\d{2})$/);
      const hh = tm ? Number(tm[1]) : 14;
      const mm = tm ? Number(tm[2]) : 0;
      kickoffIso = `${year}-${String(month).padStart(2, '0')}-${String(
        day
      ).padStart(2, '0')}T${String(hh).padStart(2, '0')}:${String(mm).padStart(
        2,
        '0'
      )}:00+03:00`;
      sortTs = Date.parse(kickoffIso);
    } else if (options.isCup && /Ответный/i.test(roundLabel)) {
      sortTs = Date.UTC(options.fallbackYear + 1, 2, 17);
    }

    matches.push({
      tournament: options.tournament,
      roundNum,
      roundLabel,
      dateStr,
      timeStr,
      kickoffIso,
      sortTs,
      homeRaw,
      awayRaw,
      homeClubId: home.clubId,
      awayClubId: away.clubId,
      homeTeam: home.team,
      awayTeam: away.team,
      homeVenue: home.venue,
      isSlavia,
      isSlaviaHome,
      status,
      homeScore,
      awayScore,
      isCup: options.isCup,
    });
  }

  return matches;
}

function computeLast5Form(
  allMatches: RawParsedMatch[],
  clubId: string
): FormLetter[] {
  const clubFinished = allMatches
    .filter(
      (m) =>
        m.status === 'finished' &&
        (m.homeClubId === clubId || m.awayClubId === clubId) &&
        m.homeScore !== undefined &&
        m.awayScore !== undefined
    )
    .sort((a, b) => a.sortTs - b.sortTs);

  const last5 = clubFinished.slice(-5);
  return last5.map((m) => {
    const isHome = m.homeClubId === clubId;
    const gf = isHome ? m.homeScore! : m.awayScore!;
    const ga = isHome ? m.awayScore! : m.homeScore!;
    if (gf > ga) return 'W';
    if (gf < ga) return 'L';
    return 'D';
  });
}

function toMatchFixture(m: RawParsedMatch, seasonYear: number): MatchFixture {
  const isHome = m.isSlaviaHome;
  const opponentClubId = isHome ? m.awayClubId : m.homeClubId;
  const opponentName = isHome ? m.awayTeam : m.homeTeam;

  let dateLabel = `Весна ${seasonYear + 1}`;
  const dm = m.dateStr.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (dm) {
    dateLabel = formatRuDateShort(Number(dm[1]), Number(dm[2]), Number(dm[3]));
  }

  let outcome: 'win' | 'draw' | 'loss' | undefined;
  if (
    m.status === 'finished' &&
    m.homeScore !== undefined &&
    m.awayScore !== undefined
  ) {
    const gf = isHome ? m.homeScore : m.awayScore;
    const ga = isHome ? m.awayScore : m.homeScore;
    outcome = gf > ga ? 'win' : gf < ga ? 'loss' : 'draw';
  }

  const timeLabel =
    m.status === 'finished'
      ? 'Завершён'
      : m.timeStr && /^\d{1,2}:\d{2}$/.test(m.timeStr)
        ? m.timeStr
        : 'Уточняется';

  const idPrefix = m.isCup
    ? `cup-${seasonYear}-${slugifyClubId(m.roundLabel).slice(0, 18)}`
    : `vl-${seasonYear}-r${m.roundNum || 0}`;
  const id = `${idPrefix}-${opponentClubId}-${isHome ? 'h' : 'a'}`.slice(0, 64);

  let summary: string;
  if (m.status === 'finished') {
    const verdict =
      outcome === 'win'
        ? isHome
          ? `Домашняя победа «Славии-Мозырь» над «${opponentName}».`
          : `Выездная победа «Славии-Мозырь» в матче с «${opponentName}».`
        : outcome === 'draw'
          ? `Ничейный исход во встрече «${m.homeTeam}» — «${m.awayTeam}».`
          : `Поражение мозырян во встрече против «${opponentName}».`;
    summary = `${verdict} ${m.tournament}, ${m.roundLabel}.`;
  } else {
    summary = isHome
      ? `Домашний поединок «Славии-Мозырь» против «${opponentName}» на стадионе «Юность» (${m.tournament}, ${m.roundLabel}).`
      : `Выездная встреча «Славии-Мозырь» против «${opponentName}» (${m.tournament}, ${m.roundLabel}).`;
  }

  return {
    id,
    clubId: opponentClubId,
    status: m.status,
    tournament: m.tournament,
    round: m.roundLabel,
    dateLabel,
    timeLabel,
    kickoffIso: m.kickoffIso,
    homeTeam: m.homeTeam,
    awayTeam: m.awayTeam,
    isHome,
    venue: m.homeVenue,
    homeScore: m.homeScore,
    awayScore: m.awayScore,
    outcome,
    summary,
  };
}

async function fetchFootballByMatchCenter(): Promise<LiveMatchCenterResult> {
  const currentYear = new Date().getFullYear();
  const candidateYears = [currentYear, currentYear - 1];
  const headers = {
    'User-Agent':
      'Mozilla/5.0 (compatible; SlaviaMozyrPortal/1.0; +https://fcslavia.by)',
    Accept: 'text/html,application/xhtml+xml',
  };

  let leagueMatches: RawParsedMatch[] = [];
  let activeYear = currentYear;

  for (const year of candidateYears) {
    try {
      const res = await fetch(
        `https://stat.football.by/stat/belarus/${year}/schedule.html`,
        {headers}
      );
      if (!res.ok) continue;
      const html = await res.text();
      const parsed = parseFootballByScheduleHtml(html, {
        tournament: 'Высшая лига',
        isCup: false,
        fallbackYear: year,
      });
      if (parsed.some((m) => m.isSlavia)) {
        leagueMatches = parsed;
        activeYear = year;
        break;
      }
    } catch {
      // try previous season year
    }
  }

  if (leagueMatches.length === 0) {
    throw new Error('Не удалось загрузить календарь Высшей лиги с football.by.');
  }

  // Also fetch Belarusian Cup schedule for the active season (best-effort)
  const cupSeasonLabel = `${activeYear}/${String(activeYear + 1).slice(-2)}`;
  let cupMatches: RawParsedMatch[] = [];
  try {
    const cupRes = await fetch(
      `https://stat.football.by/stat/belarus/cup${activeYear}/schedule.html`,
      {headers}
    );
    if (cupRes.ok) {
      const cupHtml = await cupRes.text();
      cupMatches = parseFootballByScheduleHtml(cupHtml, {
        tournament: `Кубок Беларуси ${cupSeasonLabel}`,
        isCup: true,
        fallbackYear: activeYear,
      });
    }
  } catch {
    // Cup is optional enrichment
  }

  // Fetch current standings (keyless, fast) so NextMatchPreview shows real table positions & points
  let standingsRows: LeagueStandingRow[] | undefined;
  try {
    const st = await fetchLiveBelarusStandings();
    standingsRows = st.rows;
  } catch {
    standingsRows = undefined;
  }

  const allMatches = [...leagueMatches, ...cupMatches];
  const slaviaMatches = allMatches.filter((m) => m.isSlavia);

  const upcomingRaw = slaviaMatches
    .filter((m) => m.status === 'upcoming')
    .sort((a, b) => a.sortTs - b.sortTs);

  const finishedRaw = slaviaMatches
    .filter((m) => m.status === 'finished')
    .sort((a, b) => b.sortTs - a.sortTs);

  const upcomingFixtures = upcomingRaw.map((m) => toMatchFixture(m, activeYear));
  const finishedFixtures = finishedRaw.map((m) => toMatchFixture(m, activeYear));
  const fixtures = [...upcomingFixtures, ...finishedFixtures];

  if (fixtures.length === 0) {
    throw new Error('В расписании не найдено матчей ФК «Славия-Мозырь».');
  }

  const heroRaw = upcomingRaw[0] ?? finishedRaw[0];
  const heroFixture = upcomingFixtures[0] ?? finishedFixtures[0];
  const oppClubId = heroRaw.isSlaviaHome
    ? heroRaw.awayClubId
    : heroRaw.homeClubId;

  const slaviaForm = computeLast5Form(allMatches, 'slavia');
  const oppForm = computeLast5Form(allMatches, oppClubId);

  const nextMatch: NextMatchPreview = buildNextMatchFromFixture(
    heroFixture,
    slaviaForm.length > 0 ? slaviaForm : ['W', 'D', 'L', 'W', 'L'],
    oppForm.length > 0 ? oppForm : ['W', 'D', 'W', 'L', 'W'],
    standingsRows
  );

  // If hero is a league match, format tournament title nicely
  if (!heroRaw.isCup) {
    nextMatch.tournament = `Беларусбанк — Высшая лига ${activeYear}`;
  }

  const payload: LiveMatchCenterResult = {
    seasonLabel: `Сезон ${activeYear}`,
    lastSyncedIso: new Date().toISOString(),
    sourceNote:
      'Автообновление календаря и результатов ФК «Славия-Мозырь» (Высшая лига и Кубок Беларуси)',
    sources: [
      {
        title: `Календарь Высшей лиги ${activeYear} — football.by`,
        url: `https://stat.football.by/stat/belarus/${activeYear}/schedule.html`,
      },
      {
        title: `Кубок Беларуси ${cupSeasonLabel} — football.by`,
        url: `https://stat.football.by/stat/belarus/cup${activeYear}/schedule.html`,
      },
    ],
    nextMatch,
    fixtures,
  };

  cachedMatchCenter = {data: payload, fetchedAt: Date.now()};
  return payload;
}

export async function getMatchCenterSynced(
  forceFresh: boolean
): Promise<LiveMatchCenterResult> {
  if (
    !forceFresh &&
    cachedMatchCenter &&
    Date.now() - cachedMatchCenter.fetchedAt < CACHE_TTL_MS
  ) {
    return cachedMatchCenter.data;
  }

  if (!inflightMatchSync) {
    inflightMatchSync = (async () => {
      try {
        return await fetchFootballByMatchCenter();
      } catch {
        const fallback = await fetchLiveMatchCenterClientFallback();
        cachedMatchCenter = {data: fallback, fetchedAt: Date.now()};
        return fallback;
      }
    })().finally(() => {
      inflightMatchSync = null;
    });
  }

  return inflightMatchSync;
}
