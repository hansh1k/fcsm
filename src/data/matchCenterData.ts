export type StandingZone = 'champion' | 'europe' | 'playoff' | 'relegation' | 'mid';
export type FormLetter = 'W' | 'D' | 'L';

export interface LeagueStandingRow {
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

export interface NextMatchPreview {
  tournament: string;
  round: string;
  kickoffIso: string; // ISO-8601 Minsk time (+03:00)
  dateLabel: string;
  timeLabel: string;
  venue: string;
  venueAddress: string;
  homeTeam: string;
  homeCity: string;
  homeMeta: string;
  homeForm: FormLetter[];
  awayTeam: string;
  awayShort: string;
  awayCity: string;
  awayMeta: string;
  awayForm: FormLetter[];
  intrigue: string;
  stadiumNote: string;
  formNote: string;
}

export interface MatchFixture {
  id: string;
  clubId: string; // opponent clubId matching LeagueStandingRow.clubId
  status: 'upcoming' | 'finished';
  tournament: string;
  round: string;
  dateLabel: string;
  timeLabel: string;
  kickoffIso?: string;
  homeTeam: string;
  awayTeam: string;
  isHome: boolean;
  venue: string;
  homeScore?: number;
  awayScore?: number;
  outcome?: 'win' | 'draw' | 'loss';
  summary: string;
}

export const NEXT_MATCH_PREVIEW: NextMatchPreview = {
  tournament: 'Беларусбанк — Высшая лига 2026',
  round: '30-й тур · Заключительный матч сезона',
  kickoffIso: '2026-11-29T14:00:00+03:00',
  dateLabel: '29 ноября 2026',
  timeLabel: '14:00',
  venue: 'Стадион «Юность», Мозырь',
  venueAddress: 'ул. Янки Купалы, 26А · 5 253 места',
  homeTeam: 'Славия-Мозырь',
  homeCity: 'Мозырь',
  homeMeta: '10-е место · 34 очка',
  homeForm: ['W', 'W', 'L', 'W', 'L'],
  awayTeam: 'Динамо-Брест',
  awayShort: 'ДБ',
  awayCity: 'Брест',
  awayMeta: '4-е место · 54 очка',
  awayForm: ['W', 'D', 'W', 'W', 'L'],
  intrigue:
    'Домашнее закрытие чемпионата перед трибунами «Юности»: победа позволяет «Славии-Мозырь» обойти «Минск» и «Торпедо-БелАЗ» и финишировать в топ-8.',
  stadiumNote:
    'Стадион «Юность», ул. Янки Купалы, 26А. Открытие входных групп за 1 час до стартового свистка.',
  formNote:
    'В двух последних домашних турах мозыряне забили 6 мячей: обыграли «Торпедо-БелАЗ» (4:2) и «Барановичи» (2:0).',
};

/**
 * Беларусбанк — Высшая лига Беларуси, сезон 2026 (положение перед 30-м туром).
 */
export const BELARUS_LEAGUE_STANDINGS: LeagueStandingRow[] = [
  {
    position: 1,
    clubId: 'ml-vitebsk',
    team: 'МЛ Витебск',
    city: 'Витебск',
    played: 29,
    won: 19,
    drawn: 8,
    lost: 2,
    goalsFor: 63,
    goalsAgainst: 20,
    points: 65,
    zone: 'champion',
  },
  {
    position: 2,
    clubId: 'isloch',
    team: 'Ислочь',
    city: 'Минский р-н',
    played: 29,
    won: 19,
    drawn: 7,
    lost: 3,
    goalsFor: 58,
    goalsAgainst: 26,
    points: 64,
    zone: 'europe',
  },
  {
    position: 3,
    clubId: 'dinamo-minsk',
    team: 'Динамо Минск',
    city: 'Минск',
    played: 29,
    won: 20,
    drawn: 4,
    lost: 5,
    goalsFor: 55,
    goalsAgainst: 23,
    points: 64,
    zone: 'europe',
  },
  {
    position: 4,
    clubId: 'dinamo-brest',
    team: 'Динамо-Брест',
    city: 'Брест',
    played: 29,
    won: 16,
    drawn: 6,
    lost: 7,
    goalsFor: 54,
    goalsAgainst: 30,
    points: 54,
    zone: 'mid',
  },
  {
    position: 5,
    clubId: 'neman',
    team: 'Неман',
    city: 'Гродно',
    played: 29,
    won: 16,
    drawn: 4,
    lost: 9,
    goalsFor: 38,
    goalsAgainst: 28,
    points: 52,
    zone: 'mid',
  },
  {
    position: 6,
    clubId: 'gomel',
    team: 'Гомель',
    city: 'Гомель',
    played: 29,
    won: 13,
    drawn: 7,
    lost: 9,
    goalsFor: 43,
    goalsAgainst: 30,
    points: 46,
    zone: 'mid',
  },
  {
    position: 7,
    clubId: 'vitebsk',
    team: 'Витебск',
    city: 'Витебск',
    played: 29,
    won: 11,
    drawn: 7,
    lost: 11,
    goalsFor: 30,
    goalsAgainst: 29,
    points: 40,
    zone: 'mid',
  },
  {
    position: 8,
    clubId: 'torpedo-belaz',
    team: 'Торпедо-БелАЗ',
    city: 'Жодино',
    played: 29,
    won: 10,
    drawn: 6,
    lost: 13,
    goalsFor: 38,
    goalsAgainst: 40,
    points: 36,
    zone: 'mid',
  },
  {
    position: 9,
    clubId: 'minsk',
    team: 'Минск',
    city: 'Минск',
    played: 29,
    won: 10,
    drawn: 5,
    lost: 14,
    goalsFor: 35,
    goalsAgainst: 46,
    points: 35,
    zone: 'mid',
  },
  {
    position: 10,
    clubId: 'slavia',
    team: 'Славия-Мозырь',
    city: 'Мозырь',
    played: 29,
    won: 9,
    drawn: 7,
    lost: 13,
    goalsFor: 37,
    goalsAgainst: 40,
    points: 34,
    zone: 'mid',
    isSlavia: true,
  },
  {
    position: 11,
    clubId: 'baranovichi',
    team: 'Барановичи',
    city: 'Барановичи',
    played: 29,
    won: 8,
    drawn: 7,
    lost: 14,
    goalsFor: 30,
    goalsAgainst: 46,
    points: 31,
    zone: 'mid',
  },
  {
    position: 12,
    clubId: 'belshina',
    team: 'Белшина',
    city: 'Бобруйск',
    played: 29,
    won: 7,
    drawn: 6,
    lost: 16,
    goalsFor: 31,
    goalsAgainst: 53,
    points: 27,
    zone: 'mid',
  },
  {
    position: 13,
    clubId: 'arsenal',
    team: 'Арсенал',
    city: 'Дзержинск',
    played: 29,
    won: 6,
    drawn: 9,
    lost: 14,
    goalsFor: 27,
    goalsAgainst: 49,
    points: 27,
    zone: 'mid',
  },
  {
    position: 14,
    clubId: 'dnepr',
    team: 'Днепр-Могилёв',
    city: 'Могилёв',
    played: 29,
    won: 5,
    drawn: 11,
    lost: 13,
    goalsFor: 29,
    goalsAgainst: 43,
    points: 26,
    zone: 'playoff',
  },
  {
    position: 15,
    clubId: 'bate',
    team: 'БАТЭ',
    city: 'Борисов',
    played: 29,
    won: 5,
    drawn: 9,
    lost: 15,
    goalsFor: 21,
    goalsAgainst: 37,
    points: 24,
    zone: 'relegation',
  },
  {
    position: 16,
    clubId: 'naftan',
    team: 'Нафтан',
    city: 'Новополоцк',
    played: 29,
    won: 4,
    drawn: 5,
    lost: 20,
    goalsFor: 25,
    goalsAgainst: 74,
    points: 17,
    zone: 'relegation',
  },
];

/**
 * Актуальный календарь ближайших матчей и результатов осеннего отрезка сезона 2026 / 2027.
 */
export const SLAVIA_MATCH_CALENDAR: MatchFixture[] = [
  {
    id: 'vl-30-brest',
    clubId: 'dinamo-brest',
    status: 'upcoming',
    tournament: 'Высшая лига',
    round: '30-й тур',
    dateLabel: '29 ноя 2026',
    timeLabel: '14:00',
    kickoffIso: '2026-11-29T14:00:00+03:00',
    homeTeam: 'Славия-Мозырь',
    awayTeam: 'Динамо-Брест',
    isHome: true,
    venue: 'Стадион «Юность», Мозырь',
    summary:
      'Заключительный тур Высшей лиги 2026 в Мозыре. Победа позволит «Славии» завершить чемпионат в верхней половине таблицы.',
  },
  {
    id: 'cup-qf-1-dnepr',
    clubId: 'dnepr',
    status: 'upcoming',
    tournament: 'Кубок Беларуси 2026/27',
    round: '1/4 финала · 1-й матч',
    dateLabel: 'Весна 2027',
    timeLabel: 'Уточняется',
    homeTeam: 'Днепр-Могилёв',
    awayTeam: 'Славия-Мозырь',
    isHome: false,
    venue: 'Стадион «Спартак», Могилёв',
    summary:
      'По итогам жеребьёвки 25 ноября 2026 года соперником мозырян в четвертьфинале Кубка стал могилёвский «Днепр». Первый матч пройдёт на выезде.',
  },
  {
    id: 'cup-qf-2-dnepr',
    clubId: 'dnepr',
    status: 'upcoming',
    tournament: 'Кубок Беларуси 2026/27',
    round: '1/4 финала · Ответный',
    dateLabel: 'Весна 2027',
    timeLabel: 'Уточняется',
    homeTeam: 'Славия-Мозырь',
    awayTeam: 'Днепр-Могилёв',
    isHome: true,
    venue: 'Стадион «Юность», Мозырь',
    summary:
      'Ответная встреча четвертьфинала Betera-Кубка Беларуси на родном газоне «Юности» за путёвку в полуфинал.',
  },
  {
    id: 'vl-29-ml',
    clubId: 'ml-vitebsk',
    status: 'finished',
    tournament: 'Высшая лига',
    round: '29-й тур',
    dateLabel: '22 ноя 2026',
    timeLabel: 'Завершён',
    homeTeam: 'МЛ Витебск',
    awayTeam: 'Славия-Мозырь',
    isHome: false,
    venue: 'ЦСК «Витебский», Витебск',
    homeScore: 2,
    awayScore: 1,
    outcome: 'loss',
    summary:
      'Упорный выездной поединок против лидера чемпионата: мозыряне навязали борьбу и забили на выезде, уступив с минимальным счётом.',
  },
  {
    id: 'vl-28-baranovichi',
    clubId: 'baranovichi',
    status: 'finished',
    tournament: 'Высшая лига',
    round: '28-й тур',
    dateLabel: '08 ноя 2026',
    timeLabel: 'Завершён',
    homeTeam: 'Славия-Мозырь',
    awayTeam: 'Барановичи',
    isHome: true,
    venue: 'Стадион «Юность», Мозырь',
    homeScore: 2,
    awayScore: 0,
    outcome: 'win',
    summary:
      'Уверенная домашняя победа «на ноль» на стадионе «Юность» с полным контролем темпа во втором тайме.',
  },
  {
    id: 'vl-27-isloch',
    clubId: 'isloch',
    status: 'finished',
    tournament: 'Высшая лига',
    round: '27-й тур',
    dateLabel: '01 ноя 2026',
    timeLabel: 'Завершён',
    homeTeam: 'Ислочь',
    awayTeam: 'Славия-Мозырь',
    isHome: false,
    venue: 'СОК «Олимпийский», Минск',
    homeScore: 3,
    awayScore: 1,
    outcome: 'loss',
    summary:
      'Выездная встреча против претендента на медали чемпионата: высокий темп с обеих сторон и гол престижа мозырян.',
  },
  {
    id: 'vl-26-torpedo',
    clubId: 'torpedo-belaz',
    status: 'finished',
    tournament: 'Высшая лига',
    round: '26-й тур',
    dateLabel: '25 окт 2026',
    timeLabel: 'Завершён',
    homeTeam: 'Славия-Мозырь',
    awayTeam: 'Торпедо-БелАЗ',
    isHome: true,
    venue: 'Стадион «Юность», Мозырь',
    homeScore: 4,
    awayScore: 2,
    outcome: 'win',
    summary:
      'Яркий результативный триллер в Мозыре: четыре забитых мяча и мощная поддержка трибун «Юности».',
  },
  {
    id: 'vl-25-belshina',
    clubId: 'belshina',
    status: 'finished',
    tournament: 'Высшая лига',
    round: '25-й тур',
    dateLabel: '19 окт 2026',
    timeLabel: 'Завершён',
    homeTeam: 'Белшина',
    awayTeam: 'Славия-Мозырь',
    isHome: false,
    venue: 'Стадион «Спартак», Бобруйск',
    homeScore: 2,
    awayScore: 4,
    outcome: 'win',
    summary:
      'Результативный выезд в Бобруйск: «Славия-Мозырь» четырежды поразила ворота хозяев и увезла три очка.',
  },
  {
    id: 'vl-16-dinamo-minsk',
    clubId: 'dinamo-minsk',
    status: 'finished',
    tournament: 'Высшая лига',
    round: '16-й тур (перен.)',
    dateLabel: '15 окт 2026',
    timeLabel: 'Завершён',
    homeTeam: 'Динамо Минск',
    awayTeam: 'Славия-Мозырь',
    isHome: false,
    venue: 'Стадион «Динамо», Минск',
    homeScore: 3,
    awayScore: 1,
    outcome: 'loss',
    summary:
      'Перенесённый матч первого круга в столице против минского «Динамо».',
  },
  {
    id: 'vl-24-bate',
    clubId: 'bate',
    status: 'finished',
    tournament: 'Высшая лига',
    round: '24-й тур',
    dateLabel: '10 окт 2026',
    timeLabel: 'Завершён',
    homeTeam: 'БАТЭ',
    awayTeam: 'Славия-Мозырь',
    isHome: false,
    venue: '«Борисов-Арена», Борисов',
    homeScore: 2,
    awayScore: 1,
    outcome: 'loss',
    summary:
      'Напряжённая игра на «Борисов-Арене», решившаяся в концовке встречи.',
  },
  {
    id: 'vl-23-naftan',
    clubId: 'naftan',
    status: 'finished',
    tournament: 'Высшая лига',
    round: '23-й тур',
    dateLabel: '19 сен 2026',
    timeLabel: 'Завершён',
    homeTeam: 'Славия-Мозырь',
    awayTeam: 'Нафтан',
    isHome: true,
    venue: 'Стадион «Юность», Мозырь',
    homeScore: 0,
    awayScore: 1,
    outcome: 'loss',
    summary:
      'Закрытый поединок в Мозыре с минимумом моментов и единственным голом гостей.',
  },
  {
    id: 'vl-22-minsk',
    clubId: 'minsk',
    status: 'finished',
    tournament: 'Высшая лига',
    round: '22-й тур',
    dateLabel: '11 сен 2026',
    timeLabel: 'Завершён',
    homeTeam: 'Минск',
    awayTeam: 'Славия-Мозырь',
    isHome: false,
    venue: 'Стадион ФК «Минск», Минск',
    homeScore: 1,
    awayScore: 0,
    outcome: 'loss',
    summary:
      'Плотная выездная встреча в столице с равной борьбой в центре поля.',
  },
  {
    id: 'vl-21-vitebsk',
    clubId: 'vitebsk',
    status: 'finished',
    tournament: 'Высшая лига',
    round: '21-й тур',
    dateLabel: '04 сен 2026',
    timeLabel: 'Завершён',
    homeTeam: 'Славия-Мозырь',
    awayTeam: 'Витебск',
    isHome: true,
    venue: 'Стадион «Юность», Мозырь',
    homeScore: 3,
    awayScore: 0,
    outcome: 'win',
    summary:
      'Разгромная домашняя победа 3:0 на «Юности» — образцовая реализация и надёжная игра в обороне.',
  },
];
