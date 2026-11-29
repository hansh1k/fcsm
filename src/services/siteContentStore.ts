import {onAuthStateChanged, type User} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  fetchLiveMatchCenterClientFallback,
  formatStandingMeta,
  resolveClubCatalog,
  type LiveMatchCenterResult,
} from './liveMatchCenterFetcher.ts';
import {fetchLiveBelarusStandings} from './liveStandingsFetcher.ts';
import {
  CLUB_SOCIALS,
  SQUAD_PLAYERS,
  type PlayerData,
  type SocialLinkItem,
} from '../data/clubData.ts';
import {
  BELARUS_LEAGUE_STANDINGS,
  NEXT_MATCH_PREVIEW,
  SLAVIA_MATCH_CALENDAR,
  type FormLetter,
  type LeagueStandingRow,
  type MatchFixture,
  type NextMatchPreview,
} from '../data/matchCenterData.ts';
import {
  CLUB_NEWS,
  CLUB_PARTNERS,
  type NewsArticle,
  type NewsCategory,
  type PartnerProfile,
} from '../data/pagesData.ts';
import {
  CLUB_SHOP_INFO,
  STORE_KITS,
  type KitType,
  type StoreKitItem,
} from '../data/storeData.ts';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  handleFirestoreError,
  testFirestoreConnection,
} from './firebase.ts';

export interface GroundingSource {
  title: string;
  url: string;
}

export interface StandingsMeta {
  seasonLabel: string;
  roundLabel: string;
  autoSyncEnabled: boolean;
  lastSyncedIso: string;
  sourceNote: string;
  sources: GroundingSource[];
}

export interface ShopInfoData {
  address: string;
  schedule: string;
  matchdayPoint: string;
  brandPartner: string;
}

export interface ClubContactsData {
  stadiumName: string;
  stadiumAddress: string;
  capacity: string;
  footerSub: string;
}

export interface StoreOrderLine {
  kitId: string;
  name: string;
  size: string;
  qty: number;
  priceByn: number;
}

export type OrderStatus = 'new' | 'confirmed' | 'completed' | 'cancelled';

export interface StoreOrderRecord {
  id: string;
  orderCode: string;
  userId: string;
  customerName: string;
  customerContact: string;
  pickupPoint: 'fanshop' | 'stadium';
  items: StoreOrderLine[];
  totalByn: number;
  status: OrderStatus;
  createdAtIso?: string;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  displayName: string;
  role: 'admin';
  createdBy: string;
}

export type ContentChangeDomain =
  | 'all'
  | 'players'
  | 'news'
  | 'matchCenter'
  | 'store'
  | 'partners'
  | 'siteConfig'
  | 'auth'
  | 'orders'
  | 'admins';

type Listener = (domain: ContentChangeDomain) => void;

const AUTO_SYNC_STALE_MS = 6 * 60 * 60 * 1000; // 6 hours

export function normalizeAssetPathForCloud(src: string): string {
  const trimmed = src.trim();
  if (trimmed.startsWith('./')) {
    return `/${trimmed.slice(2)}`;
  }
  return trimmed;
}

export function buildPlayerFromFields(input: {
  id: string;
  fullName: string;
  firstName: string;
  lastName: string;
  jerseyLabel: string;
  number: string;
  role: string;
  birthDate: string;
  accentHue: string;
  photoSrc: string;
  photoPosition: string;
}): PlayerData {
  const roleShort = input.role.toLowerCase().includes('врат')
    ? 'ВР'
    : input.role.toLowerCase().includes('защ')
      ? 'ЗАЩ'
      : input.role.toLowerCase().includes('нап')
        ? 'НАП'
        : 'ПЗ';
  const yearMatch = input.birthDate.match(/(\d{4})/);
  const birthYear = yearMatch ? yearMatch[1] : input.birthDate.slice(-4);
  const cleanNum = input.number.replace(/^0+/, '') || input.number;

  return {
    ...input,
    dossier: [
      {key: 'role', title: 'Амплуа', value: input.role},
      {key: 'number', title: 'Игровой номер', value: `№ ${cleanNum}`},
      {key: 'birthDate', title: 'Дата рождения', value: input.birthDate},
    ],
    pins: [
      {id: 'p1', dossierKey: 'role', label: input.role, shortTag: roleShort, x: 18, y: 20},
      {id: 'p2', dossierKey: 'number', label: `Номер № ${cleanNum}`, shortTag: input.number, x: 75, y: 68},
      {id: 'p3', dossierKey: 'birthDate', label: input.birthDate, shortTag: birthYear, x: 82, y: 24},
    ],
  };
}

export function slugifyId(text: string, prefix: string): string {
  const map: Record<string, string> = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
    и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
    с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch',
    ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  };
  let out = '';
  for (const ch of text.toLowerCase()) {
    if (map[ch] !== undefined) out += map[ch];
    else if (/[a-z0-9]/.test(ch)) out += ch;
    else out += '-';
  }
  const clean = out.replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${prefix}-${clean || 'item'}-${suffix}`;
}

export class SiteContentStore {
  public players: PlayerData[] = [...SQUAD_PLAYERS];
  public news: NewsArticle[] = [...CLUB_NEWS];
  public nextMatch: NextMatchPreview = {...NEXT_MATCH_PREVIEW};
  public standings: LeagueStandingRow[] = [...BELARUS_LEAGUE_STANDINGS];
  public standingsMeta: StandingsMeta = {
    seasonLabel: 'Сезон 2026',
    roundLabel: 'После 29 туров',
    autoSyncEnabled: true,
    lastSyncedIso: '',
    sourceNote: 'Нажмите на клуб, чтобы отфильтровать матчи в календаре',
    sources: [],
  };
  public fixtures: MatchFixture[] = [...SLAVIA_MATCH_CALENDAR];
  public storeKits: StoreKitItem[] = STORE_KITS.map((k) => ({
    ...k,
    inStock: k.inStock ?? true,
  }));
  public partners: PartnerProfile[] = [...CLUB_PARTNERS];
  public shopInfo: ShopInfoData = {...CLUB_SHOP_INFO};
  public socials: SocialLinkItem[] = CLUB_SOCIALS.map((s) => ({...s}));
  public clubContacts: ClubContactsData = {
    stadiumName: 'Стадион «Юность»',
    stadiumAddress: 'г. Мозырь, ул. Янки Купалы, 26А',
    capacity: '5 253 места',
    footerSub: 'Мозырь · Стадион «Юность» · Основан в 1987 году',
  };

  public storeOrders: StoreOrderRecord[] = [];
  public admins: AdminUserRecord[] = [];

  public currentUser: User | null = null;
  public isAdmin = false;
  public authReady = false;
  public cloudHydrated = false;
  public syncInProgress = false;
  public matchSyncInProgress = false;
  public matchLastSyncedIso = '';
  public matchSources: GroundingSource[] = [];

  private readonly listeners = new Set<Listener>();
  private unsubAuth: (() => void) | null = null;
  private autoSyncAttempted = false;
  private autoMatchSyncAttempted = false;

  constructor() {
    this.unsubAuth = onAuthStateChanged(auth, (user) => {
      void this.handleAuthChange(user);
    });
    void this.initCloudSync();
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(domain: ContentChangeDomain): void {
    this.listeners.forEach((fn) => fn(domain));
  }

  private async handleAuthChange(user: User | null): Promise<void> {
    this.currentUser = user;
    this.isAdmin = false;

    if (user && user.emailVerified) {
      if (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
        this.isAdmin = true;
      } else {
        try {
          const snap = await getDoc(doc(db, 'admins', user.uid));
          this.isAdmin = snap.exists() && snap.data()?.role === 'admin';
        } catch {
          this.isAdmin = false;
        }
      }
    }

    this.authReady = true;
    this.emit('auth');

    if (this.isAdmin) {
      await Promise.all([this.loadAdminOrders(), this.loadAdmins()]);
    } else {
      this.storeOrders = [];
      this.admins = [];
    }
  }

  private async initCloudSync(): Promise<void> {
    await testFirestoreConnection();
    await this.hydrateFromFirestore();
    await Promise.allSettled([
      this.maybeAutoSyncStandings(),
      this.maybeAutoSyncMatchCenter(),
    ]);
  }

  public async hydrateFromFirestore(): Promise<void> {
    const tasks: Array<Promise<void>> = [
      this.loadPlayers(),
      this.loadNews(),
      this.loadMatchCenter(),
      this.loadFixtures(),
      this.loadStoreKits(),
      this.loadPartners(),
      this.loadSiteConfig(),
    ];
    await Promise.allSettled(tasks);
    this.cloudHydrated = true;
    this.emit('all');
  }

  private async loadPlayers(): Promise<void> {
    const snap = await getDocs(
      query(collection(db, 'players'), orderBy('sortOrder', 'asc'))
    );
    if (snap.empty) return;
    const loaded: PlayerData[] = [];
    snap.forEach((d) => {
      const data = d.data();
      loaded.push(
        buildPlayerFromFields({
          id: String(data.id ?? d.id),
          fullName: String(data.fullName ?? ''),
          firstName: String(data.firstName ?? ''),
          lastName: String(data.lastName ?? ''),
          jerseyLabel: String(data.jerseyLabel ?? ''),
          number: String(data.number ?? '00'),
          role: String(data.role ?? 'Полузащитник'),
          birthDate: String(data.birthDate ?? ''),
          accentHue: String(data.accentHue ?? '#d91e2a'),
          photoSrc: String(data.photoSrc ?? ''),
          photoPosition: String(data.photoPosition ?? '50% 10%'),
        })
      );
    });
    if (loaded.length > 0) {
      this.players = loaded;
      this.emit('players');
    }
  }

  private async loadNews(): Promise<void> {
    const snap = await getDocs(
      query(collection(db, 'news'), orderBy('isoDate', 'desc'))
    );
    if (snap.empty) return;
    const loaded: NewsArticle[] = [];
    snap.forEach((d) => {
      const data = d.data();
      loaded.push({
        id: String(data.id ?? d.id),
        date: String(data.date ?? ''),
        isoDate: String(data.isoDate ?? ''),
        category: (data.category as NewsCategory) || 'team',
        categoryLabel: String(data.categoryLabel ?? 'Основная команда'),
        title: String(data.title ?? ''),
        lead: String(data.lead ?? ''),
        paragraphs: Array.isArray(data.paragraphs)
          ? data.paragraphs.map(String)
          : [],
        featured: Boolean(data.featured),
        keyFact:
          data.keyFactLabel && data.keyFactValue
            ? {
                label: String(data.keyFactLabel),
                value: String(data.keyFactValue),
              }
            : undefined,
        imageSrc: data.imageSrc ? String(data.imageSrc) : undefined,
      });
    });
    if (loaded.length > 0) {
      this.news = loaded;
      this.emit('news');
    }
  }

  private async loadMatchCenter(): Promise<void> {
    const [nextSnap, standingsSnap] = await Promise.all([
      getDoc(doc(db, 'matchCenter', 'nextMatch')),
      getDoc(doc(db, 'matchCenter', 'standings')),
    ]);

    if (nextSnap.exists()) {
      const d = nextSnap.data();
      this.nextMatch = {
        tournament: String(d.tournament ?? NEXT_MATCH_PREVIEW.tournament),
        round: String(d.round ?? NEXT_MATCH_PREVIEW.round),
        kickoffIso: String(d.kickoffIso ?? NEXT_MATCH_PREVIEW.kickoffIso),
        dateLabel: String(d.dateLabel ?? NEXT_MATCH_PREVIEW.dateLabel),
        timeLabel: String(d.timeLabel ?? NEXT_MATCH_PREVIEW.timeLabel),
        venue: String(d.venue ?? NEXT_MATCH_PREVIEW.venue),
        venueAddress: String(d.venueAddress ?? NEXT_MATCH_PREVIEW.venueAddress),
        homeTeam: String(d.homeTeam ?? NEXT_MATCH_PREVIEW.homeTeam),
        homeCity: String(d.homeCity ?? NEXT_MATCH_PREVIEW.homeCity),
        homeMeta: String(d.homeMeta ?? NEXT_MATCH_PREVIEW.homeMeta),
        homeForm: Array.isArray(d.homeForm)
          ? (d.homeForm as FormLetter[])
          : NEXT_MATCH_PREVIEW.homeForm,
        awayTeam: String(d.awayTeam ?? NEXT_MATCH_PREVIEW.awayTeam),
        awayShort: String(d.awayShort ?? NEXT_MATCH_PREVIEW.awayShort),
        awayCity: String(d.awayCity ?? NEXT_MATCH_PREVIEW.awayCity),
        awayMeta: String(d.awayMeta ?? NEXT_MATCH_PREVIEW.awayMeta),
        awayForm: Array.isArray(d.awayForm)
          ? (d.awayForm as FormLetter[])
          : NEXT_MATCH_PREVIEW.awayForm,
        stadiumNote: String(d.stadiumNote ?? NEXT_MATCH_PREVIEW.stadiumNote),
      };
    }

    if (standingsSnap.exists()) {
      const d = standingsSnap.data();
      if (Array.isArray(d.rows) && d.rows.length > 0) {
        this.standings = d.rows as LeagueStandingRow[];
      }
      this.standingsMeta = {
        seasonLabel: String(d.seasonLabel ?? 'Сезон 2026'),
        roundLabel: String(d.roundLabel ?? 'Актуальное положение'),
        autoSyncEnabled: d.autoSyncEnabled !== false,
        lastSyncedIso: String(d.lastSyncedIso ?? ''),
        sourceNote: String(
          d.sourceNote ??
            'Нажмите на клуб, чтобы отфильтровать матчи в календаре'
        ),
        sources: Array.isArray(d.sources)
          ? (d.sources as GroundingSource[])
          : [],
      };
    }
    this.emit('matchCenter');
  }

  private async loadFixtures(): Promise<void> {
    const snap = await getDocs(
      query(collection(db, 'fixtures'), orderBy('sortOrder', 'asc'))
    );
    if (snap.empty) return;
    const loaded: MatchFixture[] = [];
    snap.forEach((d) => {
      const data = d.data();
      loaded.push({
        id: String(data.id ?? d.id),
        clubId: String(data.clubId ?? 'slavia'),
        status: data.status === 'finished' ? 'finished' : 'upcoming',
        tournament: String(data.tournament ?? ''),
        round: String(data.round ?? ''),
        dateLabel: String(data.dateLabel ?? ''),
        timeLabel: String(data.timeLabel ?? ''),
        kickoffIso: data.kickoffIso ? String(data.kickoffIso) : undefined,
        homeTeam: String(data.homeTeam ?? ''),
        awayTeam: String(data.awayTeam ?? ''),
        isHome: Boolean(data.isHome),
        venue: String(data.venue ?? ''),
        homeScore:
          typeof data.homeScore === 'number' ? data.homeScore : undefined,
        awayScore:
          typeof data.awayScore === 'number' ? data.awayScore : undefined,
        outcome:
          data.outcome === 'win' ||
          data.outcome === 'draw' ||
          data.outcome === 'loss'
            ? data.outcome
            : undefined,
        summary: String(data.summary ?? ''),
      });
    });
    if (loaded.length > 0) {
      this.fixtures = loaded;
      this.emit('matchCenter');
    }
  }

  private async loadStoreKits(): Promise<void> {
    const snap = await getDocs(
      query(collection(db, 'storeKits'), orderBy('sortOrder', 'asc'))
    );
    if (snap.empty) return;
    const loaded: StoreKitItem[] = [];
    snap.docs.forEach((d, idx) => {
      const data = d.data();
      const priceByn = Number(data.priceByn ?? 50);
      loaded.push({
        id: String(data.id ?? d.id),
        indexLabel: String(data.indexLabel ?? String(idx + 1).padStart(2, '0')),
        sku: String(data.sku ?? 'SLV-001'),
        type: (data.type as KitType) === 'kit' ? 'kit' : 'jersey',
        typeLabel: String(data.typeLabel ?? 'Игровая футболка'),
        name: String(data.name ?? ''),
        shortName: String(data.shortName ?? ''),
        collection: String(data.collection ?? ''),
        priceByn,
        priceFormatted: `${priceByn.toFixed(2)} BYN`,
        imageSrc: String(data.imageSrc ?? ''),
        colorLabel: String(data.colorLabel ?? ''),
        accentHex: String(data.accentHex ?? '#d91e2a'),
        secondaryHex: String(data.secondaryHex ?? '#18181a'),
        description: String(data.description ?? ''),
        specs: Array.isArray(data.specs)
          ? (data.specs as Array<{label: string; value: string}>)
          : [],
        sizes: Array.isArray(data.sizes)
          ? data.sizes.map(String)
          : ['S', 'M', 'L', 'XL'],
        badge: String(data.badge ?? ''),
        inStock: data.inStock !== false,
      });
    });
    if (loaded.length > 0) {
      this.storeKits = loaded;
      this.emit('store');
    }
  }

  private async loadPartners(): Promise<void> {
    const snap = await getDocs(
      query(collection(db, 'partners'), orderBy('sortOrder', 'asc'))
    );
    if (snap.empty) return;
    const loaded: PartnerProfile[] = [];
    snap.forEach((d) => {
      const data = d.data();
      loaded.push({
        id: String(data.id ?? d.id),
        tier:
          data.tier === 'general' || data.tier === 'league'
            ? data.tier
            : 'official',
        tierLabel: String(data.tierLabel ?? 'Официальный партнёр'),
        name: String(data.name ?? ''),
        shortMark: String(data.shortMark ?? ''),
        sector: String(data.sector ?? ''),
        city: String(data.city ?? ''),
        description: String(data.description ?? ''),
        contribution: String(data.contribution ?? ''),
        websiteLabel: String(data.websiteLabel ?? ''),
        websiteUrl: String(data.websiteUrl ?? 'https://fcslavia.by'),
        accent:
          data.accent === 'gold' || data.accent === 'copper'
            ? data.accent
            : 'crimson',
      });
    });
    if (loaded.length > 0) {
      this.partners = loaded;
      this.emit('partners');
    }
  }

  private async loadSiteConfig(): Promise<void> {
    const [shopSnap, socialsSnap, contactsSnap] = await Promise.all([
      getDoc(doc(db, 'siteConfig', 'shopInfo')),
      getDoc(doc(db, 'siteConfig', 'socials')),
      getDoc(doc(db, 'siteConfig', 'clubContacts')),
    ]);

    if (shopSnap.exists()) {
      const d = shopSnap.data();
      this.shopInfo = {
        address: String(d.address ?? CLUB_SHOP_INFO.address),
        schedule: String(d.schedule ?? CLUB_SHOP_INFO.schedule),
        matchdayPoint: String(d.matchdayPoint ?? CLUB_SHOP_INFO.matchdayPoint),
        brandPartner: String(d.brandPartner ?? CLUB_SHOP_INFO.brandPartner),
      };
      this.emit('store');
    }

    if (socialsSnap.exists()) {
      const d = socialsSnap.data();
      if (Array.isArray(d.links) && d.links.length > 0) {
        const urlById = new Map<string, string>();
        for (const entry of d.links as Array<{id?: string; url?: string}>) {
          if (entry.id && entry.url) urlById.set(entry.id, entry.url);
        }
        this.socials = CLUB_SOCIALS.map((base) => ({
          ...base,
          url: urlById.get(base.id) ?? base.url,
        }));
      }
    }

    if (contactsSnap.exists()) {
      const d = contactsSnap.data();
      this.clubContacts = {
        stadiumName: String(d.stadiumName ?? this.clubContacts.stadiumName),
        stadiumAddress: String(
          d.stadiumAddress ?? this.clubContacts.stadiumAddress
        ),
        capacity: String(d.capacity ?? this.clubContacts.capacity),
        footerSub: String(d.footerSub ?? this.clubContacts.footerSub),
      };
    }

    this.emit('siteConfig');
  }

  private async parseStandingsApiResponse<T>(
    res: Response
  ): Promise<{data: T | null; rawText: string}> {
    const rawText = await res.text();
    if (!rawText.trim()) {
      return {data: null, rawText: ''};
    }
    try {
      return {data: JSON.parse(rawText) as T, rawText};
    } catch {
      return {data: null, rawText};
    }
  }

  private async maybeAutoSyncStandings(): Promise<void> {
    if (this.autoSyncAttempted || !this.standingsMeta.autoSyncEnabled) return;
    this.autoSyncAttempted = true;

    const lastMs = this.standingsMeta.lastSyncedIso
      ? Date.parse(this.standingsMeta.lastSyncedIso)
      : 0;
    const isStale = !lastMs || Date.now() - lastMs > AUTO_SYNC_STALE_MS;
    if (!isStale) return;

    try {
      const data = await this.fetchFreshStandings(false);
      if (!data || !Array.isArray(data.rows) || data.rows.length < 8) return;

      this.standings = data.rows;
      this.standingsMeta = {
        ...this.standingsMeta,
        seasonLabel: data.seasonLabel,
        roundLabel: data.roundLabel,
        lastSyncedIso: data.lastSyncedIso,
        sourceNote: data.sourceNote,
        sources: data.sources ?? [],
      };
      this.emit('matchCenter');

      if (this.isAdmin) {
        await this.saveStandings(this.standings, this.standingsMeta);
      }
    } catch {
      // Quietly keep Firestore/fallback standings if offline
    }
  }

  private async fetchFreshStandings(forceServerPost: boolean): Promise<{
    seasonLabel: string;
    roundLabel: string;
    lastSyncedIso: string;
    sourceNote: string;
    sources: GroundingSource[];
    rows: LeagueStandingRow[];
  }> {
    // 1. Primary: direct keyless live table (official ABFF data via CORS-enabled API — works on any host!)
    try {
      return await fetchLiveBelarusStandings();
    } catch (directErr) {
      // 2. Fallback: server API endpoint (/api/standings/sync or /api/standings/auto) if available
      try {
        const res = await fetch(
          forceServerPost ? '/api/standings/sync' : '/api/standings/auto',
          {
            method: forceServerPost ? 'POST' : 'GET',
            headers: {Accept: 'application/json'},
          }
        );
        const {data: payload} = await this.parseStandingsApiResponse<{
          error?: string;
          seasonLabel: string;
          roundLabel: string;
          lastSyncedIso: string;
          sourceNote: string;
          sources: GroundingSource[];
          rows: LeagueStandingRow[];
        }>(res);

        if (payload && res.ok && Array.isArray(payload.rows) && payload.rows.length >= 8) {
          return payload;
        }
      } catch {
        // Ignore fallback error and throw primary error below
      }
      throw directErr instanceof Error
        ? directErr
        : new Error('Не удалось загрузить актуальную турнирную таблицу.');
    }
  }

  public async syncStandingsFromGoogle(persistToFirestore = true): Promise<StandingsMeta> {
    this.syncInProgress = true;
    this.emit('matchCenter');
    try {
      const payload = await this.fetchFreshStandings(true);
      if (!Array.isArray(payload.rows) || payload.rows.length === 0) {
        throw new Error('Источник вернул пустую таблицу чемпионата.');
      }

      const nextMeta: StandingsMeta = {
        seasonLabel: payload.seasonLabel,
        roundLabel: payload.roundLabel,
        autoSyncEnabled: this.standingsMeta.autoSyncEnabled,
        lastSyncedIso: payload.lastSyncedIso,
        sourceNote: payload.sourceNote,
        sources: payload.sources ?? [],
      };
      this.standings = payload.rows;
      this.standingsMeta = nextMeta;
      if (persistToFirestore && this.isAdmin) {
        await this.saveStandings(payload.rows, nextMeta);
      } else {
        this.emit('matchCenter');
      }
      return nextMeta;
    } finally {
      this.syncInProgress = false;
      this.emit('matchCenter');
    }
  }

  private async maybeAutoSyncMatchCenter(): Promise<void> {
    if (this.autoMatchSyncAttempted || !this.standingsMeta.autoSyncEnabled) {
      return;
    }
    this.autoMatchSyncAttempted = true;

    let cachedTs = 0;
    try {
      const raw = window.localStorage.getItem('fcsm_mc_last_sync_iso');
      if (raw) {
        this.matchLastSyncedIso = raw;
        cachedTs = Date.parse(raw) || 0;
      }
    } catch {
      // ignore storage restrictions
    }

    const isStale =
      !cachedTs ||
      Date.now() - cachedTs > AUTO_SYNC_STALE_MS ||
      this.fixtures.length <= SLAVIA_MATCH_CALENDAR.length;
    if (!isStale) return;

    try {
      const payload = await this.fetchFreshMatchCenter(false);
      if (!payload || !Array.isArray(payload.fixtures) || payload.fixtures.length === 0) {
        return;
      }

      this.nextMatch = {...payload.nextMatch};
      this.fixtures = [...payload.fixtures];
      this.matchLastSyncedIso = payload.lastSyncedIso;
      this.matchSources = payload.sources ?? [];
      try {
        window.localStorage.setItem('fcsm_mc_last_sync_iso', payload.lastSyncedIso);
      } catch {
        // ignore storage errors
      }
      this.emit('matchCenter');

      if (this.isAdmin) {
        await this.replaceSyncedMatchCenter(this.nextMatch, this.fixtures);
      }
    } catch {
      // Quietly keep Firestore/default match center data if offline
    }
  }

  private async fetchFreshMatchCenter(
    forceServerPost: boolean
  ): Promise<LiveMatchCenterResult> {
    // 1. Primary: keyless server/serverless route (/api/matchcenter/sync or /auto)
    //    Fetches exact dates, Minsk times, scores, rounds, Cup & 5-match form directly from football.by
    try {
      const res = await fetch(
        forceServerPost ? '/api/matchcenter/sync' : '/api/matchcenter/auto',
        {
          method: forceServerPost ? 'POST' : 'GET',
          headers: {Accept: 'application/json'},
        }
      );
      const {data: payload} =
        await this.parseStandingsApiResponse<LiveMatchCenterResult>(res);

      if (
        payload &&
        res.ok &&
        payload.nextMatch &&
        Array.isArray(payload.fixtures) &&
        payload.fixtures.length > 0
      ) {
        return this.enrichMatchCenterMeta(payload);
      }
    } catch {
      // Fall through to pure browser CORS fallback
    }

    // 2. Fallback: 100% browser-only keyless CORS fetch (Wikipedia API, works on any static host)
    return this.enrichMatchCenterMeta(
      await fetchLiveMatchCenterClientFallback(this.standings)
    );
  }

  private enrichMatchCenterMeta(
    payload: LiveMatchCenterResult
  ): LiveMatchCenterResult {
    if (this.standings.length === 0) return payload;
    const homeInfo = resolveClubCatalog(payload.nextMatch.homeTeam);
    const awayInfo = resolveClubCatalog(payload.nextMatch.awayTeam);
    return {
      ...payload,
      nextMatch: {
        ...payload.nextMatch,
        homeMeta: formatStandingMeta(homeInfo.clubId, this.standings),
        awayMeta: formatStandingMeta(awayInfo.clubId, this.standings),
      },
    };
  }

  public async syncMatchCenterOnline(
    persistToFirestore = true
  ): Promise<LiveMatchCenterResult> {
    this.matchSyncInProgress = true;
    this.emit('matchCenter');
    try {
      const payload = await this.fetchFreshMatchCenter(true);
      if (!Array.isArray(payload.fixtures) || payload.fixtures.length === 0) {
        throw new Error('Источник вернул пустой календарь матчей.');
      }

      this.nextMatch = {...payload.nextMatch};
      this.fixtures = [...payload.fixtures];
      this.matchLastSyncedIso = payload.lastSyncedIso;
      this.matchSources = payload.sources ?? [];
      try {
        window.localStorage.setItem('fcsm_mc_last_sync_iso', payload.lastSyncedIso);
      } catch {
        // ignore
      }

      if (persistToFirestore && this.isAdmin) {
        await this.replaceSyncedMatchCenter(this.nextMatch, this.fixtures);
      } else {
        this.emit('matchCenter');
      }
      return payload;
    } finally {
      this.matchSyncInProgress = false;
      this.emit('matchCenter');
    }
  }

  public async replaceSyncedMatchCenter(
    nextMatch: NextMatchPreview,
    fixtures: MatchFixture[]
  ): Promise<void> {
    const path = 'matchCenter/nextMatch';
    try {
      const existingSnap = await getDocs(collection(db, 'fixtures'));
      const batch = writeBatch(db);

      const safeNextMatch: NextMatchPreview = {
        tournament: nextMatch.tournament.slice(0, 120) || 'Высшая лига',
        round: nextMatch.round.slice(0, 120) || 'Матч',
        kickoffIso:
          nextMatch.kickoffIso.length >= 10
            ? nextMatch.kickoffIso.slice(0, 40)
            : '2027-03-07T14:00:00+03:00',
        dateLabel: nextMatch.dateLabel.slice(0, 48) || 'Уточняется',
        timeLabel: nextMatch.timeLabel.slice(0, 24) || 'Уточняется',
        venue: nextMatch.venue.slice(0, 140) || 'Стадион «Юность», Мозырь',
        venueAddress:
          nextMatch.venueAddress.slice(0, 160) || 'г. Мозырь, ул. Янки Купалы, 26А',
        homeTeam: nextMatch.homeTeam.slice(0, 80) || 'Славия-Мозырь',
        homeCity: nextMatch.homeCity.slice(0, 60) || 'Мозырь',
        homeMeta: nextMatch.homeMeta.slice(0, 80),
        homeForm: nextMatch.homeForm.slice(0, 5),
        awayTeam: nextMatch.awayTeam.slice(0, 80) || 'Соперник',
        awayShort: (nextMatch.awayShort || 'ФК').slice(0, 6),
        awayCity: nextMatch.awayCity.slice(0, 60) || 'Беларусь',
        awayMeta: nextMatch.awayMeta.slice(0, 80),
        awayForm: nextMatch.awayForm.slice(0, 5),
        stadiumNote: nextMatch.stadiumNote.slice(0, 320),
      };

      batch.set(doc(db, 'matchCenter', 'nextMatch'), {
        ...safeNextMatch,
        updatedAt: serverTimestamp(),
      });

      const keepIds = new Set<string>();
      const trimmedFixtures = fixtures.slice(0, 60);
      trimmedFixtures.forEach((f, idx) => {
        const safeId =
          f.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120) || `fix-${idx}`;
        const safeClubId =
          f.clubId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64) || 'club';
        keepIds.add(safeId);

        const payload: Record<string, unknown> = {
          id: safeId,
          clubId: safeClubId,
          status: f.status === 'finished' ? 'finished' : 'upcoming',
          tournament: f.tournament.slice(0, 100) || 'Высшая лига',
          round: f.round.slice(0, 80) || 'Тур',
          dateLabel: f.dateLabel.slice(0, 48) || 'Уточняется',
          timeLabel: f.timeLabel.slice(0, 32) || 'Уточняется',
          homeTeam: f.homeTeam.slice(0, 80) || 'Славия-Мозырь',
          awayTeam: f.awayTeam.slice(0, 80) || 'Соперник',
          isHome: Boolean(f.isHome),
          venue: f.venue.slice(0, 140) || 'Стадион «Юность», Мозырь',
          summary: f.summary.slice(0, 500),
          sortOrder: idx,
          updatedAt: serverTimestamp(),
        };
        if (f.kickoffIso) {
          payload.kickoffIso = f.kickoffIso.slice(0, 40);
        }
        if (f.status === 'finished') {
          payload.homeScore = Math.max(0, Math.min(99, Math.round(Number(f.homeScore ?? 0))));
          payload.awayScore = Math.max(0, Math.min(99, Math.round(Number(f.awayScore ?? 0))));
          payload.outcome =
            f.outcome === 'win' || f.outcome === 'draw' || f.outcome === 'loss'
              ? f.outcome
              : '';
        }
        batch.set(doc(db, 'fixtures', safeId), payload);
      });

      existingSnap.forEach((d) => {
        if (!keepIds.has(d.id)) {
          batch.delete(d.ref);
        }
      });

      await batch.commit();
      this.nextMatch = safeNextMatch;
      this.fixtures = trimmedFixtures;
      this.emit('matchCenter');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  // ── Admin CRUD Operations ─────────────────────────────────────────────

  public async savePlayer(player: PlayerData, sortOrder: number): Promise<void> {
    const path = `players/${player.id}`;
    try {
      const normalizedPhoto = normalizeAssetPathForCloud(player.photoSrc);
      await setDoc(doc(db, 'players', player.id), {
        id: player.id,
        fullName: player.fullName,
        firstName: player.firstName,
        lastName: player.lastName,
        jerseyLabel: player.jerseyLabel,
        number: player.number,
        role: player.role,
        birthDate: player.birthDate,
        accentHue: player.accentHue,
        photoSrc: normalizedPhoto,
        photoPosition: player.photoPosition || '50% 10%',
        sortOrder: Math.max(0, Math.round(sortOrder)),
        updatedAt: serverTimestamp(),
      });
      await this.loadPlayers();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  public async deletePlayer(playerId: string): Promise<void> {
    const path = `players/${playerId}`;
    try {
      await deleteDoc(doc(db, 'players', playerId));
      this.players = this.players.filter((p) => p.id !== playerId);
      this.emit('players');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  public async saveNewsArticle(article: NewsArticle): Promise<void> {
    const path = `news/${article.id}`;
    try {
      const payload: Record<string, unknown> = {
        id: article.id,
        date: article.date,
        isoDate: article.isoDate,
        category: article.category,
        categoryLabel: article.categoryLabel,
        title: article.title,
        lead: article.lead,
        paragraphs: article.paragraphs.slice(0, 20),
        featured: Boolean(article.featured),
        keyFactLabel: article.keyFact?.label ?? '',
        keyFactValue: article.keyFact?.value ?? '',
        imageSrc: article.imageSrc
          ? normalizeAssetPathForCloud(article.imageSrc)
          : '',
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'news', article.id), payload);
      await this.loadNews();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  public async deleteNewsArticle(articleId: string): Promise<void> {
    const path = `news/${articleId}`;
    try {
      await deleteDoc(doc(db, 'news', articleId));
      this.news = this.news.filter((n) => n.id !== articleId);
      this.emit('news');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  public async saveNextMatch(nextMatch: NextMatchPreview): Promise<void> {
    const path = 'matchCenter/nextMatch';
    try {
      await setDoc(doc(db, 'matchCenter', 'nextMatch'), {
        ...nextMatch,
        updatedAt: serverTimestamp(),
      });
      this.nextMatch = {...nextMatch};
      this.emit('matchCenter');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  public async saveStandings(
    rows: LeagueStandingRow[],
    meta: StandingsMeta
  ): Promise<void> {
    const path = 'matchCenter/standings';
    try {
      const sortedRows = [...rows]
        .sort((a, b) => a.position - b.position)
        .map((r, i) => ({
          position: i + 1,
          clubId: r.clubId,
          team: r.team,
          city: r.city,
          played: Number(r.played) || 0,
          won: Number(r.won) || 0,
          drawn: Number(r.drawn) || 0,
          lost: Number(r.lost) || 0,
          goalsFor: Number(r.goalsFor) || 0,
          goalsAgainst: Number(r.goalsAgainst) || 0,
          points: Number(r.points) || 0,
          zone: r.zone,
          ...(r.isSlavia ? {isSlavia: true} : {}),
        }));

      await setDoc(doc(db, 'matchCenter', 'standings'), {
        seasonLabel: meta.seasonLabel,
        roundLabel: meta.roundLabel,
        autoSyncEnabled: Boolean(meta.autoSyncEnabled),
        lastSyncedIso: meta.lastSyncedIso || new Date().toISOString(),
        sourceNote: meta.sourceNote,
        sources: (meta.sources ?? []).slice(0, 8),
        rows: sortedRows.slice(0, 24),
        updatedAt: serverTimestamp(),
      });
      this.standings = sortedRows;
      this.standingsMeta = {...meta};
      this.emit('matchCenter');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  public async saveFixture(
    fixture: MatchFixture,
    sortOrder: number
  ): Promise<void> {
    const path = `fixtures/${fixture.id}`;
    try {
      const payload: Record<string, unknown> = {
        id: fixture.id,
        clubId: fixture.clubId,
        status: fixture.status,
        tournament: fixture.tournament,
        round: fixture.round,
        dateLabel: fixture.dateLabel,
        timeLabel: fixture.timeLabel,
        homeTeam: fixture.homeTeam,
        awayTeam: fixture.awayTeam,
        isHome: Boolean(fixture.isHome),
        venue: fixture.venue,
        summary: fixture.summary,
        sortOrder: Math.max(0, Math.round(sortOrder)),
        updatedAt: serverTimestamp(),
      };
      if (fixture.kickoffIso) payload.kickoffIso = fixture.kickoffIso;
      if (fixture.status === 'finished') {
        payload.homeScore = Number(fixture.homeScore ?? 0);
        payload.awayScore = Number(fixture.awayScore ?? 0);
        payload.outcome = fixture.outcome ?? '';
      }
      await setDoc(doc(db, 'fixtures', fixture.id), payload);
      await this.loadFixtures();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  public async deleteFixture(fixtureId: string): Promise<void> {
    const path = `fixtures/${fixtureId}`;
    try {
      await deleteDoc(doc(db, 'fixtures', fixtureId));
      this.fixtures = this.fixtures.filter((f) => f.id !== fixtureId);
      this.emit('matchCenter');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  public async saveStoreKit(
    kit: StoreKitItem,
    sortOrder: number
  ): Promise<void> {
    const path = `storeKits/${kit.id}`;
    try {
      await setDoc(doc(db, 'storeKits', kit.id), {
        id: kit.id,
        indexLabel: kit.indexLabel,
        sku: kit.sku,
        type: kit.type,
        typeLabel: kit.typeLabel,
        name: kit.name,
        shortName: kit.shortName,
        collection: kit.collection,
        priceByn: Number(kit.priceByn),
        imageSrc: normalizeAssetPathForCloud(kit.imageSrc),
        colorLabel: kit.colorLabel,
        accentHex: kit.accentHex,
        secondaryHex: kit.secondaryHex,
        description: kit.description,
        specs: kit.specs.slice(0, 8),
        sizes: kit.sizes.slice(0, 10),
        badge: kit.badge,
        inStock: kit.inStock !== false,
        sortOrder: Math.max(0, Math.round(sortOrder)),
        updatedAt: serverTimestamp(),
      });
      await this.loadStoreKits();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  public async deleteStoreKit(kitId: string): Promise<void> {
    const path = `storeKits/${kitId}`;
    try {
      await deleteDoc(doc(db, 'storeKits', kitId));
      this.storeKits = this.storeKits.filter((k) => k.id !== kitId);
      this.emit('store');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  public async savePartner(
    partner: PartnerProfile,
    sortOrder: number
  ): Promise<void> {
    const path = `partners/${partner.id}`;
    try {
      await setDoc(doc(db, 'partners', partner.id), {
        id: partner.id,
        tier: partner.tier,
        tierLabel: partner.tierLabel,
        name: partner.name,
        shortMark: partner.shortMark,
        sector: partner.sector,
        city: partner.city,
        description: partner.description,
        contribution: partner.contribution,
        websiteLabel: partner.websiteLabel,
        websiteUrl: partner.websiteUrl,
        accent: partner.accent,
        sortOrder: Math.max(0, Math.round(sortOrder)),
        updatedAt: serverTimestamp(),
      });
      await this.loadPartners();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  public async deletePartner(partnerId: string): Promise<void> {
    const path = `partners/${partnerId}`;
    try {
      await deleteDoc(doc(db, 'partners', partnerId));
      this.partners = this.partners.filter((p) => p.id !== partnerId);
      this.emit('partners');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  public async saveShopInfo(info: ShopInfoData): Promise<void> {
    const path = 'siteConfig/shopInfo';
    try {
      await setDoc(doc(db, 'siteConfig', 'shopInfo'), {
        kind: 'shopInfo',
        address: info.address,
        schedule: info.schedule,
        matchdayPoint: info.matchdayPoint,
        brandPartner: info.brandPartner,
        updatedAt: serverTimestamp(),
      });
      this.shopInfo = {...info};
      this.emit('store');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  public async saveSocialLinks(
    links: Array<{id: string; label: string; url: string}>
  ): Promise<void> {
    const path = 'siteConfig/socials';
    try {
      await setDoc(doc(db, 'siteConfig', 'socials'), {
        kind: 'socials',
        links: links.slice(0, 12),
        updatedAt: serverTimestamp(),
      });
      const urlMap = new Map(links.map((l) => [l.id, l.url]));
      this.socials = CLUB_SOCIALS.map((s) => ({
        ...s,
        url: urlMap.get(s.id) ?? s.url,
      }));
      this.emit('siteConfig');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  public async saveClubContacts(contacts: ClubContactsData): Promise<void> {
    const path = 'siteConfig/clubContacts';
    try {
      await setDoc(doc(db, 'siteConfig', 'clubContacts'), {
        kind: 'clubContacts',
        stadiumName: contacts.stadiumName,
        stadiumAddress: contacts.stadiumAddress,
        capacity: contacts.capacity,
        footerSub: contacts.footerSub,
        updatedAt: serverTimestamp(),
      });
      this.clubContacts = {...contacts};
      this.emit('siteConfig');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  // ── Fan Shop Orders (PII Isolated) ────────────────────────────────────

  public async submitStoreOrder(input: {
    orderCode: string;
    customerName: string;
    customerContact: string;
    pickupPoint: 'fanshop' | 'stadium';
    items: StoreOrderLine[];
    totalByn: number;
  }): Promise<string> {
    const user = auth.currentUser;
    if (!user || !user.emailVerified) {
      throw new Error('Требуется вход через Google для сохранения заявки в базе клуба.');
    }
    const orderId = slugifyId(input.orderCode, 'ord');
    const path = `storeOrders/${orderId}`;
    try {
      await setDoc(doc(db, 'storeOrders', orderId), {
        orderCode: input.orderCode,
        userId: user.uid,
        customerName: input.customerName.trim().slice(0, 100),
        customerContact: input.customerContact.trim().slice(0, 120),
        pickupPoint: input.pickupPoint,
        items: input.items.slice(0, 20),
        totalByn: Number(input.totalByn.toFixed(2)),
        status: 'new',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (this.isAdmin) {
        await this.loadAdminOrders();
      }
      return orderId;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  public async loadAdminOrders(): Promise<void> {
    if (!this.isAdmin && !auth.currentUser) return;
    const path = 'storeOrders';
    try {
      const q = this.isAdmin
        ? query(collection(db, 'storeOrders'), orderBy('createdAt', 'desc'))
        : query(
            collection(db, 'storeOrders'),
            where('userId', '==', auth.currentUser!.uid)
          );
      const snap = await getDocs(q);
      const loaded: StoreOrderRecord[] = [];
      snap.forEach((d) => {
        const data = d.data();
        const ts = data.createdAt as {toDate?: () => Date} | undefined;
        loaded.push({
          id: d.id,
          orderCode: String(data.orderCode ?? ''),
          userId: String(data.userId ?? ''),
          customerName: String(data.customerName ?? ''),
          customerContact: String(data.customerContact ?? ''),
          pickupPoint: data.pickupPoint === 'stadium' ? 'stadium' : 'fanshop',
          items: Array.isArray(data.items)
            ? (data.items as StoreOrderLine[])
            : [],
          totalByn: Number(data.totalByn ?? 0),
          status: (data.status as OrderStatus) || 'new',
          createdAtIso: ts?.toDate ? ts.toDate().toISOString() : undefined,
        });
      });
      this.storeOrders = loaded;
      this.emit('orders');
    } catch (error) {
      console.warn('Could not load storeOrders:', error);
    }
  }

  public async updateOrderStatus(
    orderId: string,
    status: OrderStatus
  ): Promise<void> {
    const path = `storeOrders/${orderId}`;
    try {
      await updateDoc(doc(db, 'storeOrders', orderId), {
        status,
        updatedAt: serverTimestamp(),
      });
      this.storeOrders = this.storeOrders.map((o) =>
        o.id === orderId ? {...o, status} : o
      );
      this.emit('orders');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  public async deleteOrder(orderId: string): Promise<void> {
    const path = `storeOrders/${orderId}`;
    try {
      await deleteDoc(doc(db, 'storeOrders', orderId));
      this.storeOrders = this.storeOrders.filter((o) => o.id !== orderId);
      this.emit('orders');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  // ── Admin Accounts Management ─────────────────────────────────────────

  public async loadAdmins(): Promise<void> {
    if (!this.isAdmin) return;
    try {
      const snap = await getDocs(collection(db, 'admins'));
      const loaded: AdminUserRecord[] = [];
      snap.forEach((d) => {
        const data = d.data();
        loaded.push({
          uid: String(data.uid ?? d.id),
          email: String(data.email ?? ''),
          displayName: String(data.displayName ?? ''),
          role: 'admin',
          createdBy: String(data.createdBy ?? ''),
        });
      });
      this.admins = loaded;
      this.emit('admins');
    } catch (error) {
      console.warn('Could not load admins:', error);
    }
  }

  public async addAdminUser(input: {
    uid: string;
    email: string;
    displayName: string;
  }): Promise<void> {
    if (!auth.currentUser) {
      throw new Error('Необходимо войти в аккаунт.');
    }
    const uid = input.uid.trim();
    const path = `admins/${uid}`;
    try {
      await setDoc(doc(db, 'admins', uid), {
        uid,
        email: input.email.trim(),
        displayName: input.displayName.trim(),
        role: 'admin',
        createdBy: auth.currentUser.uid,
        createdAt: serverTimestamp(),
      });
      await this.loadAdmins();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  public async removeAdminUser(uid: string): Promise<void> {
    const path = `admins/${uid}`;
    try {
      await deleteDoc(doc(db, 'admins', uid));
      this.admins = this.admins.filter((a) => a.uid !== uid);
      this.emit('admins');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  // ── One-Click Cloud Database Initialization (Seed Defaults) ───────────

  public async seedDefaultDataToFirestore(): Promise<void> {
    if (!this.isAdmin) {
      throw new Error('Требуются права администратора.');
    }
    const batch = writeBatch(db);

    this.players.forEach((p, idx) => {
      batch.set(doc(db, 'players', p.id), {
        id: p.id,
        fullName: p.fullName,
        firstName: p.firstName,
        lastName: p.lastName,
        jerseyLabel: p.jerseyLabel,
        number: p.number,
        role: p.role,
        birthDate: p.birthDate,
        accentHue: p.accentHue,
        photoSrc: normalizeAssetPathForCloud(p.photoSrc),
        photoPosition: p.photoPosition || '50% 10%',
        sortOrder: idx,
        updatedAt: serverTimestamp(),
      });
    });

    this.news.forEach((a) => {
      batch.set(doc(db, 'news', a.id), {
        id: a.id,
        date: a.date,
        isoDate: a.isoDate,
        category: a.category,
        categoryLabel: a.categoryLabel,
        title: a.title,
        lead: a.lead,
        paragraphs: a.paragraphs,
        featured: Boolean(a.featured),
        keyFactLabel: a.keyFact?.label ?? '',
        keyFactValue: a.keyFact?.value ?? '',
        imageSrc: a.imageSrc ? normalizeAssetPathForCloud(a.imageSrc) : '',
        updatedAt: serverTimestamp(),
      });
    });

    batch.set(doc(db, 'matchCenter', 'nextMatch'), {
      ...this.nextMatch,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'matchCenter', 'standings'), {
      seasonLabel: this.standingsMeta.seasonLabel,
      roundLabel: this.standingsMeta.roundLabel,
      autoSyncEnabled: this.standingsMeta.autoSyncEnabled,
      lastSyncedIso: this.standingsMeta.lastSyncedIso || new Date().toISOString(),
      sourceNote: this.standingsMeta.sourceNote,
      sources: this.standingsMeta.sources,
      rows: this.standings,
      updatedAt: serverTimestamp(),
    });

    this.fixtures.forEach((f, idx) => {
      const payload: Record<string, unknown> = {
        id: f.id,
        clubId: f.clubId,
        status: f.status,
        tournament: f.tournament,
        round: f.round,
        dateLabel: f.dateLabel,
        timeLabel: f.timeLabel,
        homeTeam: f.homeTeam,
        awayTeam: f.awayTeam,
        isHome: Boolean(f.isHome),
        venue: f.venue,
        summary: f.summary,
        sortOrder: idx,
        updatedAt: serverTimestamp(),
      };
      if (f.kickoffIso) payload.kickoffIso = f.kickoffIso;
      if (f.status === 'finished') {
        payload.homeScore = f.homeScore ?? 0;
        payload.awayScore = f.awayScore ?? 0;
        payload.outcome = f.outcome ?? '';
      }
      batch.set(doc(db, 'fixtures', f.id), payload);
    });

    this.storeKits.forEach((k, idx) => {
      batch.set(doc(db, 'storeKits', k.id), {
        id: k.id,
        indexLabel: k.indexLabel,
        sku: k.sku,
        type: k.type,
        typeLabel: k.typeLabel,
        name: k.name,
        shortName: k.shortName,
        collection: k.collection,
        priceByn: k.priceByn,
        imageSrc: normalizeAssetPathForCloud(k.imageSrc),
        colorLabel: k.colorLabel,
        accentHex: k.accentHex,
        secondaryHex: k.secondaryHex,
        description: k.description,
        specs: k.specs,
        sizes: k.sizes,
        badge: k.badge,
        inStock: k.inStock !== false,
        sortOrder: idx,
        updatedAt: serverTimestamp(),
      });
    });

    this.partners.forEach((p, idx) => {
      batch.set(doc(db, 'partners', p.id), {
        id: p.id,
        tier: p.tier,
        tierLabel: p.tierLabel,
        name: p.name,
        shortMark: p.shortMark,
        sector: p.sector,
        city: p.city,
        description: p.description,
        contribution: p.contribution,
        websiteLabel: p.websiteLabel,
        websiteUrl: p.websiteUrl,
        accent: p.accent,
        sortOrder: idx,
        updatedAt: serverTimestamp(),
      });
    });

    batch.set(doc(db, 'siteConfig', 'shopInfo'), {
      kind: 'shopInfo',
      ...this.shopInfo,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'siteConfig', 'socials'), {
      kind: 'socials',
      links: this.socials.map((s) => ({id: s.id, label: s.label, url: s.url})),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'siteConfig', 'clubContacts'), {
      kind: 'clubContacts',
      ...this.clubContacts,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      await this.hydrateFromFirestore();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'batch-seed');
    }
  }

  public dispose(): void {
    this.unsubAuth?.();
    this.listeners.clear();
  }
}
