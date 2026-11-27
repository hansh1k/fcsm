import {CLUB_CREST_SRC} from '../data/clubData.ts';
import {
  CLUB_NAME_CHRONOLOGY,
  CLUB_NEWS,
  CLUB_PARTNERS,
  CLUB_RECORDS,
  HISTORY_ERAS,
  type NewsArticle,
  type NewsCategory,
  type PageId,
  type PartnerProfile,
} from '../data/pagesData.ts';
import {
  CLUB_SHOP_INFO,
  STORE_KITS,
  type StoreKitItem,
} from '../data/storeData.ts';
import {KitRing3D} from '../scene/KitRing3D.ts';
import type {ShopInfoData, StoreOrderLine} from '../services/siteContentStore.ts';
import {AnimationRegistry, EASINGS, triggerLightSweep} from './animations.ts';

interface PagesControllerCallbacks {
  onOpenNews: (article: NewsArticle) => void;
  onPageChange: (page: PageId) => void;
  onBindMediaFrames: (root: HTMLElement) => void;
  onSubmitStoreOrder?: (payload: {
    orderCode: string;
    customerName: string;
    customerContact: string;
    pickupPoint: 'fanshop' | 'stadium';
    items: StoreOrderLine[];
    totalByn: number;
  }) => Promise<boolean>;
}

interface ResolvedRoute {
  page: PageId;
  scrollTargetId?: string;
}

interface StoreBagEntry {
  kitId: string;
  size: string;
  qty: number;
}

const PAGE_TITLES: Record<PageId, string> = {
  home: 'ФК «Славия-Мозырь» — Интерактивный портал',
  news: 'Новости — ФК «Славия-Мозырь»',
  history: 'История клуба — ФК «Славия-Мозырь»',
  partners: 'Партнёры — ФК «Славия-Мозырь»',
  store: 'Магазин атрибутики — ФК «Славия-Мозырь»',
  admin: 'Админ-панель — ФК «Славия-Мозырь»',
  'not-found': '404 — Страница не найдена · ФК «Славия-Мозырь»',
};

const SUBPAGE_IDS = new Set<PageId>(['news', 'history', 'partners', 'store', 'admin']);
const HOME_SECTION_ANCHORS = new Set([
  'hero',
  'trophies',
  'matchcenter',
  'squad',
  'chronicle',
]);

const PHOTO_SLOT_MARKUP = `
  <div class="photo-slot-inner" aria-hidden="true">
    <svg class="photo-slot-icon" viewBox="0 0 24 24" fill="none">
      <rect x="3" y="5" width="18" height="14" rx="1.5" stroke="currentColor" stroke-width="1.4" />
      <circle cx="8.5" cy="10" r="1.5" stroke="currentColor" stroke-width="1.4" />
      <path d="m21 16-4.8-4.8a1.2 1.2 0 0 0-1.7 0L8 17.7" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
    <span class="photo-slot-label">Окно для фото</span>
  </div>
`;

/**
 * Multi-page router and interactive renderer for News, Club History, Partners, and 404 pages.
 * Keeps the persistent WebGL 3D background stage, custom cursor, and shared navigation alive
 * while transitioning smoothly between full pages with URL hash/history sync.
 */
export class PagesController {
  private readonly callbacks: PagesControllerCallbacks;
  private readonly pageAnims = new AnimationRegistry();

  private currentPage: PageId = 'home';
  private reducedMotion = false;
  private initialScrollTargetId: string | undefined;

  // Live CMS data caches
  private newsArticles: NewsArticle[] = [...CLUB_NEWS];
  private partnerProfiles: PartnerProfile[] = [...CLUB_PARTNERS];
  private storeKits: StoreKitItem[] = [...STORE_KITS];
  private shopInfo: ShopInfoData = {...CLUB_SHOP_INFO};

  // News page state
  private newsCategory: 'all' | NewsCategory = 'all';
  private newsQuery = '';
  private newsControlsBound = false;

  // History page state
  private activeEraId = 'all';

  // Store page state (3D kit ring & order summary)
  private kitRing3D: KitRing3D | null = null;
  private readonly storeAnims = new AnimationRegistry();
  private selectedKitIndex = 0;
  private selectedKitSize = 'L';
  private storeBag: StoreBagEntry[] = [];
  private pickupPoint: 'fanshop' | 'stadium' = 'fanshop';
  private customerName = '';
  private customerContact = '';
  private orderConfirmedNote = '';
  private orderSubmitting = false;
  private storeControlsBound = false;

  private readonly boundRouteSync: () => void;
  private readonly boundStoreKeyDown: (e: KeyboardEvent) => void;

  constructor(callbacks: PagesControllerCallbacks) {
    this.callbacks = callbacks;

    this.renderNewsPageShell();
    this.renderHistoryPageShell();
    this.renderPartnersPageShell();
    this.renderStorePageShell();
    this.renderNotFoundPageShell();

    this.boundRouteSync = () => {
      const target = this.resolveRouteFromLocation();
      if (target.page !== this.currentPage || target.scrollTargetId) {
        this.navigateTo(target.page, {
          updateHash: false,
          scrollTargetId: target.scrollTargetId,
        });
      }
    };
    window.addEventListener('hashchange', this.boundRouteSync);
    window.addEventListener('popstate', this.boundRouteSync);

    this.boundStoreKeyDown = (e: KeyboardEvent) => {
      if (this.currentPage !== 'store' || !this.kitRing3D) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const modal = document.getElementById('detail-modal');
      if (modal && !modal.hidden) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.kitRing3D.setAutoRotate(false);
        this.syncAutoRotateButton();
        this.kitRing3D.step(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.kitRing3D.setAutoRotate(false);
        this.syncAutoRotateButton();
        this.kitRing3D.step(-1);
      }
    };
    window.addEventListener('keydown', this.boundStoreKeyDown);

    // Apply initial route from URL pathname & hash (supports deep links and custom 404)
    const initial = this.resolveRouteFromLocation();
    this.initialScrollTargetId = initial.scrollTargetId;
    this.navigateTo(initial.page, {
      updateHash: false,
      animate: false,
    });
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    this.kitRing3D?.setReducedMotion(reduced);
    this.syncAutoRotateButton();
  }

  public setNews(articles: NewsArticle[]): void {
    if (!articles.length) return;
    this.newsArticles = [...articles];
    this.renderNewsPageShell();
  }

  public setPartners(partners: PartnerProfile[]): void {
    if (!partners.length) return;
    this.partnerProfiles = [...partners];
    this.renderPartnersPageShell();
  }

  public setStoreData(kits: StoreKitItem[], shopInfo: ShopInfoData): void {
    if (kits.length > 0) {
      this.storeKits = [...kits];
      if (this.selectedKitIndex >= this.storeKits.length) {
        this.selectedKitIndex = 0;
      }
    }
    this.shopInfo = {...shopInfo};
    this.kitRing3D?.dispose();
    this.kitRing3D = null;
    this.renderStorePageShell();
    const activeRing = this.kitRing3D as KitRing3D | null;
    if (this.currentPage === 'store' && activeRing) {
      activeRing.setActive(true);
      requestAnimationFrame(() => activeRing.handleResize());
    }
  }

  public getCurrentPage(): PageId {
    return this.currentPage;
  }

  public consumeInitialScrollTarget(): string | undefined {
    const target = this.initialScrollTargetId;
    this.initialScrollTargetId = undefined;
    return target;
  }

  private getAppBasePathname(): string {
    const pathname = window.location.pathname;
    if (window.location.hostname.endsWith('.github.io')) {
      const segments = pathname.split('/').filter(Boolean);
      if (segments.length >= 1) {
        return `/${segments[0]}/`;
      }
    }
    return '/';
  }

  private isValidRootPathname(pathname: string): boolean {
    const base = this.getAppBasePathname();
    const baseNoSlash = base.length > 1 ? base.slice(0, -1) : '';
    return (
      pathname === base ||
      pathname === `${base}index.html` ||
      (baseNoSlash !== '' && pathname === baseNoSlash)
    );
  }

  private resolveRouteFromLocation(): ResolvedRoute {
    const pathname = window.location.pathname;
    if (!this.isValidRootPathname(pathname)) {
      return {page: 'not-found'};
    }

    const rawHash = window.location.hash.trim();
    if (!rawHash || rawHash === '#' || rawHash === '#/') {
      return {page: 'home'};
    }

    const cleaned = rawHash.replace(/^#\/?/, '').replace(/\/+$/, '').toLowerCase();
    if (!cleaned || cleaned === 'home') {
      return {page: 'home'};
    }
    if (SUBPAGE_IDS.has(cleaned as PageId)) {
      return {page: cleaned as PageId};
    }
    if (HOME_SECTION_ANCHORS.has(cleaned)) {
      return {page: 'home', scrollTargetId: cleaned};
    }
    return {page: 'not-found'};
  }

  private updateNotFoundPathDisplay(): void {
    const pathEl = document.getElementById('notfound-path');
    if (!pathEl) return;
    const rawPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    pathEl.textContent = rawPath || '/404';
  }

  /**
   * Navigates cleanly to one of the portal's pages, optionally scrolling to an anchor on Home.
   */
  public navigateTo(
    page: PageId,
    options: {
      updateHash?: boolean;
      scrollTargetId?: string;
      animate?: boolean;
    } = {}
  ): void {
    const {updateHash = true, scrollTargetId, animate = true} = options;
    const prevPage = this.currentPage;
    this.currentPage = page;

    const views = document.querySelectorAll<HTMLElement>('.page-view[data-page]');
    let activeView: HTMLElement | null = null;

    views.forEach((view) => {
      const isMatch = view.dataset.page === page;
      view.hidden = !isMatch;
      view.classList.toggle('is-active', isMatch);
      if (isMatch) activeView = view;
    });

    if (page === 'not-found') {
      this.updateNotFoundPathDisplay();
    }

    // Update topbar & mobile active states
    const pageLinks = document.querySelectorAll<HTMLElement>('[data-page-link]');
    pageLinks.forEach((el) => {
      const linkPage = el.dataset.pageLink as PageId | undefined;
      const linkSection = el.dataset.scrollTarget;
      const isActive =
        linkPage === page &&
        (!linkSection ||
          (page === 'home' && scrollTargetId === linkSection));
      el.classList.toggle('is-active', isActive);
    });

    document.title = PAGE_TITLES[page];

    if (updateHash && page !== 'not-found') {
      const desiredHash =
        page === 'home'
          ? scrollTargetId
            ? `#${scrollTargetId}`
            : '#/'
          : `#/${page}`;
      const isNonRootPath = !this.isValidRootPathname(window.location.pathname);
      const basePath = this.getAppBasePathname();
      const targetUrl = isNonRootPath ? `${basePath}${desiredHash}` : desiredHash;
      if (isNonRootPath || window.location.hash !== desiredHash) {
        window.history.pushState(null, '', targetUrl);
      }
    }

    this.callbacks.onPageChange(page);

    if (this.kitRing3D) {
      const isStore = page === 'store';
      this.kitRing3D.setActive(isStore);
      if (isStore) {
        requestAnimationFrame(() => {
          this.kitRing3D?.handleResize();
        });
      }
    }

    if (scrollTargetId && page === 'home') {
      requestAnimationFrame(() => {
        const section = document.getElementById(scrollTargetId);
        section?.scrollIntoView({
          behavior: this.reducedMotion ? 'auto' : 'smooth',
          block: 'start',
        });
      });
    } else if (prevPage !== page || !scrollTargetId) {
      window.scrollTo({top: 0, behavior: 'auto'});
    }

    if (animate && activeView && !this.reducedMotion) {
      this.animatePageEntrance(activeView);
    }
  }

  private animatePageEntrance(view: HTMLElement): void {
    this.pageAnims.commitAndCancelAll();
    this.pageAnims.run(
      view,
      [
        {opacity: 0, transform: 'translateY(18px)'},
        {opacity: 1, transform: 'translateY(0)'},
      ],
      {duration: 520, easing: EASINGS.EASE_OUT},
      this.reducedMotion
    );

    const masks = view.querySelectorAll<HTMLElement>('.subpage-hero .mask-inner');
    masks.forEach((el, idx) => {
      this.pageAnims.run(
        el,
        [
          {opacity: 0, transform: 'translateY(105%)'},
          {opacity: 1, transform: 'translateY(0%)'},
        ],
        {duration: 640, delay: 70 + idx * 90, easing: EASINGS.EASE_OUT},
        this.reducedMotion
      );
    });
  }

  /* ============================================================
     PAGE: НОВОСТИ
     ============================================================ */
  private renderNewsPageShell(): void {
    const host = document.getElementById('page-news');
    if (!host) return;

    const leadArticle =
      this.newsArticles.find((a) => a.featured) ?? this.newsArticles[0];
    if (!leadArticle) return;

    const leadMediaContent = leadArticle.imageSrc
      ? `<img src="${leadArticle.imageSrc}" alt="${leadArticle.title.replace(/"/g, '&quot;')}" referrerpolicy="no-referrer" />`
      : PHOTO_SLOT_MARKUP;

    host.innerHTML = `
      <section class="section subpage-section">
        <header class="subpage-hero">
          <div class="subpage-kicker-row">
            <span class="section-index">Хроника событий · Сезон 2026</span>
          </div>
          <h1 class="subpage-title mask-box">
            <span class="mask-inner">Новости ФК «Славия-Мозырь»</span>
          </h1>
          <p class="subpage-lead mask-box">
            <span class="mask-inner">
              Матчи Betera-Высшей лиги и Кубка Беларуси, предматчевые анонсы со стадиона «Юность»,
              юбилеи игроков и достижения клубной академии.
            </span>
          </p>
        </header>

        <!-- Featured Editorial Lead Story -->
        <article class="news-featured-card sweep-host" id="news-featured-card">
          <div
            class="chronicle-media-frame sweep-host news-featured-media${leadArticle.imageSrc ? '' : ' photo-slot-frame'}"
            data-cursor="hover"
            data-open-news="${leadArticle.id}"
            role="button"
            tabindex="0"
            aria-label="Открыть материал: ${leadArticle.title.replace(/"/g, '&quot;')}"
          >
            ${leadMediaContent}
            <span class="chronicle-media-glare" aria-hidden="true"></span>
            <span class="chronicle-media-sheen" aria-hidden="true"></span>
            <span class="chronicle-media-corners" aria-hidden="true"></span>
          </div>

          <div class="news-featured-body">
            <div class="news-meta-line">
              <span class="news-meta-accent">Главное событие</span>
              <span class="meta-sep" aria-hidden="true">·</span>
              <span>${leadArticle.categoryLabel}</span>
              <span class="meta-sep" aria-hidden="true">·</span>
              <span class="mono-accent">${leadArticle.date}</span>
            </div>
            <h2 class="news-featured-title">${leadArticle.title}</h2>
            <p class="news-featured-lead">${leadArticle.lead}</p>
            ${
              leadArticle.keyFact
                ? `<div class="news-featured-fact"><span>${leadArticle.keyFact.label}</span><strong class="mono-accent">${leadArticle.keyFact.value}</strong></div>`
                : ''
            }
            <div class="news-featured-actions">
              <button
                type="button"
                class="btn-primary sweep-host"
                data-open-news="${leadArticle.id}"
                data-cursor="hover"
              >
                <span>Читать материал</span>
                <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path
                    d="M4 10h12m-5-5 5 5-5 5"
                    stroke="currentColor"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </button>
              <button
                type="button"
                class="btn-ghost"
                data-jump-matchcenter="true"
                data-cursor="hover"
              >
                Перейти в матч-центр
              </button>
            </div>
          </div>
        </article>

        <!-- Category Filters & Instant Search Toolbar -->
        <div class="news-toolbar">
          <div class="mc-segmented" role="group" aria-label="Фильтр новостей по рубрикам">
            <button type="button" class="mc-seg-btn is-active" data-news-cat="all" data-cursor="hover" aria-pressed="true">
              Все новости
            </button>
            <button type="button" class="mc-seg-btn" data-news-cat="team" data-cursor="hover" aria-pressed="false">
              Основная команда
            </button>
            <button type="button" class="mc-seg-btn" data-news-cat="cup" data-cursor="hover" aria-pressed="false">
              Кубок Беларуси
            </button>
            <button type="button" class="mc-seg-btn" data-news-cat="academy" data-cursor="hover" aria-pressed="false">
              Академия и люди
            </button>
          </div>

          <div class="news-search-wrap">
            <label for="news-search-input" class="sr-only">Поиск по новостям</label>
            <input
              type="search"
              id="news-search-input"
              class="news-search-input"
              placeholder="Поиск по новостям и соперникам..."
              autocomplete="off"
            />
          </div>
        </div>

        <div id="news-grid" class="news-grid"></div>
      </section>
    `;

    this.renderNewsGrid();
    this.bindNewsPageControls(host);
    this.callbacks.onBindMediaFrames(host);
  }

  private renderNewsGrid(): void {
    const grid = document.getElementById('news-grid');
    if (!grid) return;

    const q = this.newsQuery.trim().toLowerCase();
    const filtered = this.newsArticles.filter((article) => {
      if (this.newsCategory !== 'all' && article.category !== this.newsCategory) {
        return false;
      }
      if (!q) return true;
      const haystack = `${article.title} ${article.lead} ${article.categoryLabel} ${article.date}`.toLowerCase();
      return haystack.includes(q);
    });

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="subpage-empty">
          <p id="news-empty-msg"></p>
          <button type="button" id="btn-reset-news-search" class="btn-ghost" data-cursor="hover">
            Сбросить фильтр
          </button>
        </div>
      `;
      const emptyMsg = document.getElementById('news-empty-msg');
      if (emptyMsg) {
        emptyMsg.textContent = `По запросу «${this.newsQuery.trim()}» материалов не найдено.`;
      }
      document
        .getElementById('btn-reset-news-search')
        ?.addEventListener('click', () => {
          this.newsCategory = 'all';
          this.newsQuery = '';
          const input = document.getElementById(
            'news-search-input'
          ) as HTMLInputElement | null;
          if (input) input.value = '';
          this.syncNewsCatButtons();
          this.renderNewsGrid();
        });
      return;
    }

    grid.innerHTML = filtered
      .map(
        (article) => `
        <article class="news-card sweep-host" data-open-news="${article.id}" data-cursor="hover" tabindex="0" role="button">
          <div class="news-card-thumb${article.imageSrc ? '' : ' photo-slot-frame'}">
            ${
              article.imageSrc
                ? `<img src="${article.imageSrc}" alt="${article.title.replace(/"/g, '&quot;')}" referrerpolicy="no-referrer" loading="lazy" />`
                : PHOTO_SLOT_MARKUP
            }
          </div>
          <div class="news-card-content">
            <div class="news-meta-line">
              <span class="mono-accent">${article.date}</span>
              <span class="meta-sep" aria-hidden="true">·</span>
              <span>${article.categoryLabel}</span>
            </div>
            <h3 class="news-card-title">${article.title}</h3>
            <p class="news-card-lead">${article.lead}</p>
            <div class="news-card-footer">
              <span>${article.keyFact ? article.keyFact.value : 'Клубный репортаж'}</span>
              <span class="news-read-more">Читать →</span>
            </div>
          </div>
        </article>
      `
      )
      .join('');
  }

  private syncNewsCatButtons(): void {
    document
      .querySelectorAll<HTMLButtonElement>('[data-news-cat]')
      .forEach((btn) => {
        const active = btn.dataset.newsCat === this.newsCategory;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
  }

  private bindNewsPageControls(host: HTMLElement): void {
    const searchInput = host.querySelector<HTMLInputElement>('#news-search-input');
    if (searchInput) {
      searchInput.value = this.newsQuery;
      searchInput.addEventListener('input', () => {
        this.newsQuery = searchInput.value;
        this.renderNewsGrid();
      });
    }
    this.syncNewsCatButtons();

    if (this.newsControlsBound) return;
    this.newsControlsBound = true;

    const openArticleById = (id: string | undefined) => {
      if (!id) return;
      const found = this.newsArticles.find((a) => a.id === id);
      if (found) this.callbacks.onOpenNews(found);
    };

    host.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const catBtn = target.closest<HTMLButtonElement>('[data-news-cat]');
      if (catBtn) {
        const cat = catBtn.dataset.newsCat as 'all' | NewsCategory | undefined;
        if (cat) {
          this.newsCategory = cat;
          this.syncNewsCatButtons();
          this.renderNewsGrid();
        }
        return;
      }

      if (target.closest('[data-jump-matchcenter]')) {
        this.navigateTo('home', {scrollTargetId: 'matchcenter'});
        return;
      }

      const trigger = target.closest<HTMLElement>('[data-open-news]');
      if (trigger) {
        triggerLightSweep(trigger, this.reducedMotion);
        openArticleById(trigger.dataset.openNews);
      }
    });

    host.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const target = e.target as HTMLElement | null;
      const trigger = target?.closest<HTMLElement>('[data-open-news]');
      if (trigger && trigger.tagName !== 'BUTTON') {
        e.preventDefault();
        openArticleById(trigger.dataset.openNews);
      }
    });
  }

  /* ============================================================
     PAGE: ИСТОРИЯ КЛУБА
     ============================================================ */
  private renderHistoryPageShell(): void {
    const host = document.getElementById('page-history');
    if (!host) return;

    const recordsHtml = CLUB_RECORDS.map(
      (rec) => `
      <article class="history-record-card sweep-host">
        <div class="history-record-val mono-accent">${rec.value}</div>
        <div class="history-record-label">${rec.label}</div>
        <p class="history-record-detail">${rec.detail}</p>
      </article>`
    ).join('');

    const chronologyRows = CLUB_NAME_CHRONOLOGY.map(
      (row) => `
      <tr>
        <td class="mono-accent col-period">${row.period}</td>
        <td class="col-clubname"><strong>${row.name}</strong></td>
        <td class="col-note">${row.note}</td>
      </tr>`
    ).join('');

    const eraTabsHtml = [
      {id: 'all', label: 'Все эпохи (1987—2026)'},
      ...HISTORY_ERAS.map((era) => ({
        id: era.id,
        label: `${era.clubName} · ${era.years}`,
      })),
    ]
      .map(
        (tab, i) => `
        <button
          type="button"
          class="mc-seg-btn${i === 0 ? ' is-active' : ''}"
          data-history-era="${tab.id}"
          data-cursor="hover"
          aria-pressed="${String(i === 0)}"
        >
          ${tab.label}
        </button>`
      )
      .join('');

    host.innerHTML = `
      <section class="section subpage-section">
        <header class="subpage-hero">
          <div class="subpage-kicker-row">
            <span class="section-index">Летопись клуба · 1987 — 2026</span>
          </div>
          <h1 class="subpage-title mask-box">
            <span class="mask-inner">История ФК «Славия-Мозырь»</span>
          </h1>
          <p class="subpage-lead mask-box">
            <span class="mask-inner">
              От основания заводского «Полесья» в 1987 году и легендарных «золотых дублей» МПКЦ и «Славии»
              до возвращения красно-чёрных на пьедестал Высшей лиги Беларуси в 2025 году.
            </span>
          </p>
        </header>

        <!-- Quantitative Club Records Strip -->
        <div class="history-records-grid" aria-label="Ключевые рекорды клуба">
          ${recordsHtml}
        </div>

        <!-- Era Switcher -->
        <div class="history-era-toolbar">
          <div class="mc-segmented" role="group" aria-label="Фильтр исторических эпох">
            ${eraTabsHtml}
          </div>
        </div>

        <!-- Dynamic Era Chapters -->
        <div id="history-eras-container" class="history-eras-container"></div>

        <!-- Official Club Naming Evolution Table -->
        <section class="mc-panel history-names-panel" aria-labelledby="history-names-heading">
          <div class="mc-panel-head">
            <div>
              <h2 id="history-names-heading" class="mc-panel-title">
                Эволюция названий клуба с 1987 года
              </h2>
              <p class="mc-panel-sub">
                Официальная хронология переименований и ключевых вех мозырского футбола
              </p>
            </div>
          </div>
          <div class="standings-table-wrap">
            <table class="history-names-table">
              <thead>
                <tr>
                  <th scope="col">Период</th>
                  <th scope="col">Название клуба</th>
                  <th scope="col">Главные события этапа</th>
                </tr>
              </thead>
              <tbody>${chronologyRows}</tbody>
            </table>
          </div>
        </section>
      </section>
    `;

    this.renderHistoryEras();
    host
      .querySelectorAll<HTMLButtonElement>('[data-history-era]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const eraId = btn.dataset.historyEra;
          if (!eraId) return;
          this.activeEraId = eraId;
          host
            .querySelectorAll<HTMLButtonElement>('[data-history-era]')
            .forEach((b) => {
              const active = b === btn;
              b.classList.toggle('is-active', active);
              b.setAttribute('aria-pressed', String(active));
            });
          this.renderHistoryEras();
        });
      });
  }

  private renderHistoryEras(): void {
    const container = document.getElementById('history-eras-container');
    if (!container) return;

    const eras =
      this.activeEraId === 'all'
        ? HISTORY_ERAS
        : HISTORY_ERAS.filter((e) => e.id === this.activeEraId);

    container.innerHTML = eras
      .map(
        (era, idx) => `
        <article class="history-era-chapter">
          <div class="era-chapter-header">
            <div class="era-chapter-meta">
              <span class="mono-accent era-years">${era.years}</span>
              <span class="meta-sep" aria-hidden="true">·</span>
              <span class="era-name">${era.clubName}</span>
            </div>
            <h2 class="era-chapter-title">${era.title}</h2>
            <p class="era-chapter-lead">${era.lead}</p>
          </div>

          <div class="era-chapter-split ${idx % 2 === 1 ? 'is-reversed' : ''}">
            <figure class="chronicle-media era-media">
              <div class="chronicle-media-frame sweep-host" data-cursor="hover">
                <img
                  src="${era.imageSrc}"
                  alt="${era.title}"
                  referrerpolicy="no-referrer"
                />
                <span class="chronicle-media-glare" aria-hidden="true"></span>
                <span class="chronicle-media-sheen" aria-hidden="true"></span>
                <span class="chronicle-media-corners" aria-hidden="true"></span>
              </div>
              <figcaption>${era.imageCaption}</figcaption>
            </figure>

            <div class="era-milestones">
              ${era.highlights
                .map(
                  (h) => `
                  <div class="milestone-card sweep-host">
                    <div class="milestone-year-col">
                      <div class="milestone-year">${h.year}</div>
                      <span class="milestone-era">${era.clubName}</span>
                    </div>
                    <div class="milestone-body">
                      <h3 class="milestone-title">${h.heading}</h3>
                      <p class="milestone-desc">${h.text}</p>
                    </div>
                  </div>`
                )
                .join('')}
            </div>
          </div>
        </article>`
      )
      .join('');

    this.callbacks.onBindMediaFrames(container);
  }

  /* ============================================================
     PAGE: ПАРТНЁРЫ
     ============================================================ */
  private renderPartnersPageShell(): void {
    const host = document.getElementById('page-partners');
    if (!host) return;

    const generalPartner =
      this.partnerProfiles.find((p) => p.tier === 'general') ??
      this.partnerProfiles[0];
    if (!generalPartner) return;
    const otherPartners = this.partnerProfiles.filter(
      (p) => p.id !== generalPartner.id
    );

    const otherPartnersHtml = otherPartners
      .map(
        (p) => `
        <article class="partner-card sweep-host accent-${p.accent}">
          <div class="partner-card-top">
            <div class="partner-monogram" aria-hidden="true">${p.shortMark}</div>
            <div class="partner-meta">
              <span class="partner-tier">${p.tierLabel}</span>
              <span class="partner-city">${p.city}</span>
            </div>
          </div>
          <h3 class="partner-name">${p.name}</h3>
          <p class="partner-sector">${p.sector}</p>
          <p class="partner-desc">${p.description}</p>
          <p class="partner-contribution">${p.contribution}</p>
          <div class="partner-card-footer">
            <a
              href="${p.websiteUrl}"
              target="_blank"
              rel="noopener noreferrer"
              class="partner-ext-link"
              data-cursor="hover"
            >
              ${p.websiteLabel} ↗
            </a>
          </div>
        </article>`
      )
      .join('');

    host.innerHTML = `
      <section class="section subpage-section">
        <header class="subpage-hero">
          <div class="subpage-kicker-row">
            <span class="section-index">Официальные спонсоры и бизнес-экосистема</span>
          </div>
          <h1 class="subpage-title mask-box">
            <span class="mask-inner">Партнёры ФК «Славия-Мозырь»</span>
          </h1>
          <p class="subpage-lead mask-box">
            <span class="mask-inner">
              Ведущие предприятия Беларуси и региона, вместе с которыми клуб развивает большой футбол
              в Мозыре, поддерживает стадион «Юность» и растит новое поколение игроков.
            </span>
          </p>
        </header>

        <!-- General Partner Spotlight -->
        <article class="general-partner-hero sweep-host" id="general-partner-card">
          <div class="gp-brand-col">
            <div class="gp-monogram-plate chronicle-media-frame" data-cursor="hover">
              <div class="gp-monogram-inner">
                <span class="gp-badge-line">Генеральный партнёр</span>
                <strong class="gp-mark">${generalPartner.shortMark}</strong>
                <span class="gp-submark">Мозырский НПЗ · с 1975 года</span>
              </div>
              <span class="chronicle-media-glare" aria-hidden="true"></span>
              <span class="chronicle-media-sheen" aria-hidden="true"></span>
              <span class="chronicle-media-corners" aria-hidden="true"></span>
            </div>
          </div>

          <div class="gp-copy-col">
            <div class="news-meta-line">
              <span class="news-meta-accent">${generalPartner.tierLabel}</span>
              <span class="meta-sep" aria-hidden="true">·</span>
              <span>${generalPartner.city}</span>
            </div>
            <h2 class="gp-title">${generalPartner.name}</h2>
            <p class="gp-sector">${generalPartner.sector}</p>
            <p class="gp-desc">${generalPartner.description}</p>
            <p class="gp-contribution">${generalPartner.contribution}</p>
            <div class="gp-actions">
              <a
                href="${generalPartner.websiteUrl}"
                target="_blank"
                rel="noopener noreferrer"
                class="btn-primary sweep-host"
                data-cursor="hover"
              >
                <span>Официальный сайт ${generalPartner.websiteLabel}</span>
                <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path
                    d="M5.5 14.5 14.5 5.5m0 0H7.5m7 0v7"
                    stroke="currentColor"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </a>
            </div>
          </div>
        </article>

        <!-- Official & Ecosystem Partners Grid -->
        <div class="partners-grid">
          ${otherPartnersHtml}
        </div>
      </section>
    `;

    this.callbacks.onBindMediaFrames(host);
  }

  /* ============================================================
     PAGE: МАГАЗИН АТРИБУТИКИ (3D RING KIT SHOWCASE)
     ============================================================ */
  private renderStorePageShell(): void {
    const host = document.getElementById('page-store');
    if (!host) return;

    const activeKits = this.storeKits;
    if (!activeKits.length) return;
    const totalFormatted = String(activeKits.length).padStart(2, '0');
    const thumbsHtml = activeKits
      .map(
        (kit, idx) => `
      <button
        type="button"
        class="store-kit-thumb${idx === this.selectedKitIndex ? ' is-active' : ''}"
        data-kit-index="${idx}"
        data-cursor="hover"
        role="tab"
        aria-selected="${String(idx === this.selectedKitIndex)}"
        aria-label="${kit.name} — ${kit.priceFormatted}"
      >
        <span class="store-thumb-index mono-accent">${kit.indexLabel}</span>
        <span class="store-thumb-img-wrap">
          <img
            src="${kit.imageSrc}"
            alt="${kit.shortName}"
            referrerpolicy="no-referrer"
            loading="lazy"
          />
        </span>
        <span class="store-thumb-name">${kit.shortName}</span>
        <span class="store-thumb-price mono-accent">${kit.priceFormatted}</span>
      </button>`
      )
      .join('');

    host.innerHTML = `
      <section class="section subpage-section store-section" aria-labelledby="store-heading">
        <header class="subpage-hero store-hero">
          <div class="subpage-kicker-row">
            <span class="section-index">Официальный фан-шоп · Экипировка Joma</span>
          </div>
          <h1 id="store-heading" class="subpage-title mask-box">
            <span class="mask-inner">Магазин атрибутики ФК «Славия-Мозырь»</span>
          </h1>
          <p class="subpage-lead mask-box">
            <span class="mask-inner">
              Круговая 3D-витрина официальной игровой формы Joma: нажмите на любой комплект в кольце
              или вращайте сцену — выбранная форма выйдет на передний план, а справа откроются
              подробные характеристики и стоимость.
            </span>
          </p>
        </header>

        <!-- Primary Interactive 3D Ring Showcase + Side Price & Info Panel -->
        <div class="store-showcase-split">
          <div class="store-ring-column">
            <div class="store-ring-stage-wrap">
              <div class="store-ring-hud-top">
                <span id="store-ring-counter" class="store-ring-counter mono-accent">01 / ${totalFormatted}</span>
                <span id="store-ring-hover-hint" class="store-ring-hover-hint">
                  Нажмите на форму в кольце или потяните сцену ← / →
                </span>
              </div>

              <div
                id="kit-ring-stage"
                class="kit-ring-stage"
                data-cursor="drag"
                aria-label="Интерактивная 3D-витрина игровой формы в виде кольца"
              ></div>

              <div class="store-ring-controls">
                <button
                  type="button"
                  id="btn-kit-prev"
                  class="btn-circle store-ring-arrow"
                  data-cursor="hover"
                  aria-label="Предыдущая форма по кругу"
                >
                  <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path
                      d="M12.5 5 7.5 10l5 5"
                      stroke="currentColor"
                      stroke-width="1.8"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                  </svg>
                </button>

                <button
                  type="button"
                  id="btn-kit-autorotate"
                  class="btn-icon-text store-autorotate-btn"
                  data-cursor="hover"
                  aria-pressed="false"
                >
                  <span id="kit-autorotate-label">Автокруг: выкл</span>
                </button>

                <button
                  type="button"
                  id="btn-kit-next"
                  class="btn-circle store-ring-arrow"
                  data-cursor="hover"
                  aria-label="Следующая форма по кругу"
                >
                  <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path
                      d="M7.5 5 12.5 10l-5 5"
                      stroke="currentColor"
                      stroke-width="1.8"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                  </svg>
                </button>
              </div>
            </div>

            <!-- 6-Kit Direct Ring Selector Strip -->
            <div
              id="store-kit-thumbs"
              class="store-kit-thumbs"
              role="tablist"
              aria-label="Выбор модели игровой формы"
            >
              ${thumbsHtml}
            </div>
          </div>

          <!-- Side Info & Pricing Panel Linked to Foreground 3D Kit -->
          <aside
            id="store-info-panel"
            class="store-info-panel sweep-host"
            aria-live="polite"
            aria-label="Информация и стоимость выбранной формы"
          ></aside>
        </div>

        <!-- Interactive Reservation / Order Bag Panel (Revealed when items are added) -->
        <section
          id="store-bag-panel"
          class="mc-panel store-bag-panel"
          aria-labelledby="store-bag-heading"
          hidden
        ></section>

        <!-- Official Club Fan-Shop Info Cards -->
        <div class="store-shop-grid" aria-label="Информация о клубном фан-шопе">
          <article class="store-shop-card">
            <span class="store-shop-kicker mono-accent">01 · Фан-шоп в Мозыре</span>
            <h2 class="store-shop-title">Адрес клубного магазина</h2>
            <p class="store-shop-value">${this.shopInfo.address}</p>
            <p class="store-shop-note">${this.shopInfo.brandPartner}</p>
          </article>

          <article class="store-shop-card">
            <span class="store-shop-kicker mono-accent">02 · Режим работы</span>
            <h2 class="store-shop-title">График выдачи и примерки</h2>
            <p class="store-shop-value">${this.shopInfo.schedule}</p>
            <p class="store-shop-note">Доступна примерка игровой экипировки и подбор размера на месте.</p>
          </article>

          <article class="store-shop-card">
            <span class="store-shop-kicker mono-accent">03 · Дни матчей</span>
            <h2 class="store-shop-title">Стадион «Юность»</h2>
            <p class="store-shop-value">${this.shopInfo.matchdayPoint}</p>
            <p class="store-shop-note">Открыта за 1,5 часа до стартового свистка и во время перерыва.</p>
          </article>
        </div>
      </section>
    `;

    // Initialize the side panel immediately for current kit
    const initialKit = activeKits[this.selectedKitIndex] ?? activeKits[0];
    this.updateStoreInfoPanel(initialKit, false);
    this.renderStoreBag();

    // Mount the 3D circular ring inside #kit-ring-stage
    const stageEl = host.querySelector<HTMLElement>('#kit-ring-stage');
    if (stageEl) {
      this.kitRing3D = new KitRing3D(stageEl, activeKits, {
        onSelect: (kit, index) => {
          this.handleKitSelected(kit, index, true);
        },
        onHover: (hoveredKit) => {
          const hint = document.getElementById('store-ring-hover-hint');
          if (!hint) return;
          if (hoveredKit) {
            hint.textContent = `${hoveredKit.shortName} · ${hoveredKit.priceFormatted}`;
            hint.classList.add('is-highlighted');
          } else {
            hint.textContent = 'Нажмите на форму в кольце или потяните сцену ← / →';
            hint.classList.remove('is-highlighted');
          }
        },
      });
      this.kitRing3D.setReducedMotion(this.reducedMotion);
    }

    this.bindStoreControls(host);
  }

  private handleKitSelected(
    kit: StoreKitItem,
    index: number,
    animate: boolean
  ): void {
    this.selectedKitIndex = index;
    if (!kit.sizes.includes(this.selectedKitSize)) {
      this.selectedKitSize = kit.sizes[Math.min(3, kit.sizes.length - 1)] ?? 'L';
    }

    const counter = document.getElementById('store-ring-counter');
    if (counter) {
      counter.textContent = `${kit.indexLabel} / ${String(this.storeKits.length).padStart(2, '0')}`;
    }

    const thumbs = document.querySelectorAll<HTMLButtonElement>(
      '#store-kit-thumbs .store-kit-thumb'
    );
    thumbs.forEach((btn) => {
      const btnIdx = Number(btn.dataset.kitIndex);
      const isActive = btnIdx === index;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
      if (isActive && window.innerWidth <= 900) {
        btn.scrollIntoView({
          behavior: this.reducedMotion ? 'auto' : 'smooth',
          inline: 'center',
          block: 'nearest',
        });
      }
    });

    this.syncAutoRotateButton();
    this.updateStoreInfoPanel(kit, animate);
  }

  private updateStoreInfoPanel(kit: StoreKitItem, animate: boolean): void {
    const panel = document.getElementById('store-info-panel');
    if (!panel) return;

    const sizesHtml = kit.sizes
      .map(
        (size) => `
        <button
          type="button"
          class="store-size-btn${size === this.selectedKitSize ? ' is-active' : ''}"
          data-kit-size="${size}"
          data-cursor="hover"
          aria-pressed="${String(size === this.selectedKitSize)}"
        >
          ${size}
        </button>`
      )
      .join('');

    const specsHtml = kit.specs
      .map(
        (spec) => `
        <div class="store-spec-item">
          <span class="store-spec-label">${spec.label}</span>
          <span class="store-spec-value">${spec.value}</span>
        </div>`
      )
      .join('');

    const bagCount = this.storeBag.reduce((sum, item) => sum + item.qty, 0);

    panel.innerHTML = `
      <div class="store-info-inner">
        <div class="store-info-top">
          <span class="store-kit-badge">${kit.badge}</span>
          <span class="store-kit-sku mono-accent">Арт. ${kit.sku}</span>
        </div>

        <div class="store-info-kicker">${kit.typeLabel} · ${kit.colorLabel}</div>
        <h2 class="store-info-title">${kit.name}</h2>
        <p class="store-info-collection">${kit.collection}</p>

        <div class="store-price-block">
          <div class="store-price-main">
            <span class="store-price-value mono-accent">${kit.priceByn.toFixed(2)}</span>
            <span class="store-price-currency">BYN</span>
          </div>
          <span class="store-stock-note">${kit.inStock === false ? 'Под заказ · уточняйте в фан-шопе' : 'В наличии · фан-шоп Мозырь'}</span>
        </div>

        <p class="store-info-desc">${kit.description}</p>

        <div class="store-specs-grid">
          ${specsHtml}
        </div>

        <div class="store-size-block">
          <div class="store-size-head">
            <span class="store-size-label">Выберите размер</span>
            <span class="store-size-selected mono-accent">${this.selectedKitSize}</span>
          </div>
          <div class="store-sizes-row" role="group" aria-label="Размер игровой формы">
            ${sizesHtml}
          </div>
        </div>

        <div class="store-info-actions">
          <button
            type="button"
            id="btn-add-to-bag"
            class="btn-primary sweep-host store-add-btn"
            data-cursor="hover"
          >
            <span>Добавить в заявку${bagCount > 0 ? ` (${bagCount})` : ''}</span>
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path
                d="M10 4.5v11M4.5 10h11"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
              />
            </svg>
          </button>
        </div>
      </div>
    `;

    if (animate && !this.reducedMotion) {
      const inner = panel.querySelector<HTMLElement>('.store-info-inner');
      if (inner) {
        this.storeAnims.commitAndCancelAll();
        this.storeAnims.run(
          inner,
          [
            {opacity: 0, transform: 'translateX(16px)'},
            {opacity: 1, transform: 'translateX(0)'},
          ],
          {duration: 380, easing: EASINGS.EASE_OUT},
          this.reducedMotion
        );
      }
      triggerLightSweep(panel, this.reducedMotion);
    }
  }

  private bindStoreControls(host: HTMLElement): void {
    if (this.storeControlsBound) return;
    this.storeControlsBound = true;

    host.addEventListener('input', (e) => {
      const target = e.target as HTMLInputElement | null;
      if (!target) return;
      if (target.id === 'store-order-name') {
        this.customerName = target.value;
      } else if (target.id === 'store-order-contact') {
        this.customerContact = target.value;
      }
    });

    host.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      if (target.closest('#btn-kit-prev')) {
        if (!this.kitRing3D) return;
        this.kitRing3D.setAutoRotate(false);
        this.syncAutoRotateButton();
        this.kitRing3D.step(-1);
        return;
      }

      if (target.closest('#btn-kit-next')) {
        if (!this.kitRing3D) return;
        this.kitRing3D.setAutoRotate(false);
        this.syncAutoRotateButton();
        this.kitRing3D.step(1);
        return;
      }

      if (target.closest('#btn-kit-autorotate')) {
        if (!this.kitRing3D) return;
        const nextState = !this.kitRing3D.isAutoRotateEnabled();
        this.kitRing3D.setAutoRotate(nextState);
        this.syncAutoRotateButton();
        return;
      }

      // Thumbnail click -> rotate 3D ring to selected kit
      const thumbBtn = target.closest<HTMLButtonElement>('[data-kit-index]');
      if (thumbBtn && this.kitRing3D) {
        const idx = Number(thumbBtn.dataset.kitIndex);
        if (!Number.isNaN(idx) && this.storeKits[idx]) {
          this.kitRing3D.setAutoRotate(false);
          this.syncAutoRotateButton();
          if (idx === this.selectedKitIndex) {
            this.updateStoreInfoPanel(this.storeKits[idx], true);
          } else {
            this.kitRing3D.selectIndex(idx, true);
          }
        }
        return;
      }

      // Size button click
      const sizeBtn = target.closest<HTMLButtonElement>('[data-kit-size]');
      if (sizeBtn) {
        const size = sizeBtn.dataset.kitSize;
        if (size) {
          this.selectedKitSize = size;
          host
            .querySelectorAll<HTMLButtonElement>('[data-kit-size]')
            .forEach((b) => {
              const active = b.dataset.kitSize === size;
              b.classList.toggle('is-active', active);
              b.setAttribute('aria-pressed', String(active));
            });
          const label = host.querySelector<HTMLElement>('.store-size-selected');
          if (label) label.textContent = size;
        }
        return;
      }

      // Add selected kit to reservation bag
      if (target.closest('#btn-add-to-bag')) {
        const currentKit = this.storeKits[this.selectedKitIndex];
        if (!currentKit) return;
        this.orderConfirmedNote = '';
        const existing = this.storeBag.find(
          (item) =>
            item.kitId === currentKit.id && item.size === this.selectedKitSize
        );
        if (existing) {
          existing.qty += 1;
        } else {
          this.storeBag.push({
            kitId: currentKit.id,
            size: this.selectedKitSize,
            qty: 1,
          });
        }
        const addBtn = host.querySelector<HTMLElement>('#btn-add-to-bag');
        if (addBtn) triggerLightSweep(addBtn, this.reducedMotion);
        this.updateStoreInfoPanel(currentKit, false);
        this.renderStoreBag();
        return;
      }

      // Bag quantity adjust
      const qtyBtn = target.closest<HTMLButtonElement>('[data-bag-action]');
      if (qtyBtn) {
        const action = qtyBtn.dataset.bagAction;
        const idx = Number(qtyBtn.dataset.bagIndex);
        if (!Number.isNaN(idx) && this.storeBag[idx]) {
          this.orderConfirmedNote = '';
          if (action === 'inc') {
            this.storeBag[idx].qty += 1;
          } else if (action === 'dec') {
            this.storeBag[idx].qty -= 1;
            if (this.storeBag[idx].qty <= 0) {
              this.storeBag.splice(idx, 1);
            }
          } else if (action === 'remove') {
            this.storeBag.splice(idx, 1);
          }
          const activeKit = this.storeKits[this.selectedKitIndex];
          if (activeKit) this.updateStoreInfoPanel(activeKit, false);
          this.renderStoreBag();
        }
        return;
      }

      // Pickup point toggle
      const pickupBtn = target.closest<HTMLButtonElement>('[data-pickup-point]');
      if (pickupBtn) {
        const mode = pickupBtn.dataset.pickupPoint as 'fanshop' | 'stadium' | undefined;
        if (mode) {
          this.pickupPoint = mode;
          this.orderConfirmedNote = '';
          this.renderStoreBag();
        }
        return;
      }

      // Confirm reservation in fan-shop (also syncs to Firestore order queue for admins)
      if (target.closest('#btn-confirm-reserve')) {
        if (this.orderSubmitting) return;
        void this.handleConfirmReservation();
        return;
      }

      // Clear bag
      if (target.closest('#btn-clear-bag')) {
        this.storeBag = [];
        this.orderConfirmedNote = '';
        const activeKit = this.storeKits[this.selectedKitIndex];
        if (activeKit) this.updateStoreInfoPanel(activeKit, false);
        this.renderStoreBag();
      }
    });
  }

  private async handleConfirmReservation(): Promise<void> {
    const total = this.getStoreBagTotal();
    const code = `SLV-${String(Math.floor(1000 + Math.random() * 9000))}`;
    const locationLabel =
      this.pickupPoint === 'fanshop'
        ? this.shopInfo.address
        : 'фирменная палатка на стадионе «Юность» в день матча';

    const items: StoreOrderLine[] = this.storeBag
      .map((entry) => {
        const kit = this.storeKits.find((k) => k.id === entry.kitId);
        if (!kit) return null;
        return {
          kitId: kit.id,
          name: kit.name,
          size: entry.size,
          qty: entry.qty,
          priceByn: kit.priceByn,
        };
      })
      .filter((x): x is StoreOrderLine => x !== null);

    if (items.length === 0) return;

    this.orderSubmitting = true;
    this.renderStoreBag();

    let savedInCloud = false;
    if (this.callbacks.onSubmitStoreOrder && this.customerContact.trim().length >= 3) {
      try {
        savedInCloud = await this.callbacks.onSubmitStoreOrder({
          orderCode: code,
          customerName: this.customerName.trim() || 'Болельщик ФК «Славия-Мозырь»',
          customerContact: this.customerContact.trim(),
          pickupPoint: this.pickupPoint,
          items,
          totalByn: total,
        });
      } catch {
        savedInCloud = false;
      }
    }

    this.orderSubmitting = false;
    this.orderConfirmedNote = savedInCloud
      ? `Заявка ${code} на сумму ${total.toFixed(2)} BYN отправлена в систему клуба и видна администратору. Пункт выдачи: ${locationLabel}.`
      : `Предзаказ ${code} на сумму ${total.toFixed(2)} BYN сформирован. Пункт выдачи: ${locationLabel}. Примерка и оплата при получении.`;
    this.renderStoreBag();
  }

  private syncAutoRotateButton(): void {
    const autoBtn = document.getElementById('btn-kit-autorotate');
    const autoLabel = document.getElementById('kit-autorotate-label');
    if (!autoBtn || !autoLabel) return;
    const isOn = this.kitRing3D?.isAutoRotateEnabled() ?? false;
    autoBtn.setAttribute('aria-pressed', String(isOn));
    autoBtn.classList.toggle('is-active', isOn);
    autoLabel.textContent = isOn ? 'Автокруг: вкл' : 'Автокруг: выкл';
  }

  private getStoreBagTotal(): number {
    return this.storeBag.reduce((sum, entry) => {
      const kit = this.storeKits.find((k) => k.id === entry.kitId);
      return sum + (kit ? kit.priceByn * entry.qty : 0);
    }, 0);
  }

  private renderStoreBag(): void {
    const panel = document.getElementById('store-bag-panel');
    if (!panel) return;

    if (this.storeBag.length === 0) {
      panel.hidden = true;
      panel.innerHTML = '';
      return;
    }

    panel.hidden = false;
    const totalByn = this.getStoreBagTotal();
    const totalCount = this.storeBag.reduce((sum, item) => sum + item.qty, 0);

    const rowsHtml = this.storeBag
      .map((entry, idx) => {
        const kit = this.storeKits.find((k) => k.id === entry.kitId);
        if (!kit) return '';
        const subtotal = kit.priceByn * entry.qty;
        return `
          <div class="store-bag-row">
            <div class="store-bag-item-main">
              <div class="store-bag-thumb">
                <img src="${kit.imageSrc}" alt="${kit.shortName}" referrerpolicy="no-referrer" />
              </div>
              <div class="store-bag-copy">
                <div class="store-bag-name">${kit.name}</div>
                <div class="store-bag-meta">
                  <span>Размер: <strong class="mono-accent">${entry.size}</strong></span>
                  <span class="meta-sep" aria-hidden="true">·</span>
                  <span class="mono-accent">${kit.priceFormatted} / шт.</span>
                </div>
              </div>
            </div>

            <div class="store-bag-controls">
              <div class="store-qty-group">
                <button
                  type="button"
                  class="store-qty-btn"
                  data-bag-action="dec"
                  data-bag-index="${idx}"
                  data-cursor="hover"
                  aria-label="Уменьшить количество"
                >−</button>
                <span class="store-qty-val mono-accent">${entry.qty}</span>
                <button
                  type="button"
                  class="store-qty-btn"
                  data-bag-action="inc"
                  data-bag-index="${idx}"
                  data-cursor="hover"
                  aria-label="Увеличить количество"
                >+</button>
              </div>
              <span class="store-bag-subtotal mono-accent">${subtotal.toFixed(2)} BYN</span>
              <button
                type="button"
                class="store-bag-remove"
                data-bag-action="remove"
                data-bag-index="${idx}"
                data-cursor="hover"
                aria-label="Удалить позицию"
              >✕</button>
            </div>
          </div>`;
      })
      .join('');

    panel.innerHTML = `
      <div class="mc-panel-head">
        <div>
          <h2 id="store-bag-heading" class="mc-panel-title">
            Заявка на экипировку · ${totalCount} поз.
          </h2>
          <p class="mc-panel-sub">
            Соберите нужные комплекты и выберите удобный пункт получения в Мозыре
          </p>
        </div>
        <div class="store-bag-total-wrap">
          <span class="store-bag-total-label">Итого</span>
          <strong class="store-bag-total-val mono-accent">${totalByn.toFixed(2)} BYN</strong>
        </div>
      </div>

      <div class="store-bag-list">
        ${rowsHtml}
      </div>

      <div class="store-bag-contact-row">
        <input
          type="text"
          id="store-order-name"
          class="admin-input"
          placeholder="Ваше имя (для передачи заявки в фан-шоп)"
          value="${this.customerName.replace(/"/g, '&quot;')}"
          maxlength="100"
        />
        <input
          type="text"
          id="store-order-contact"
          class="admin-input"
          placeholder="Телефон или @telegram (для подтверждения резерва)"
          value="${this.customerContact.replace(/"/g, '&quot;')}"
          maxlength="120"
        />
      </div>

      <div class="store-bag-footer">
        <div class="mc-segmented" role="group" aria-label="Пункт выдачи">
          <button
            type="button"
            class="mc-seg-btn${this.pickupPoint === 'fanshop' ? ' is-active' : ''}"
            data-pickup-point="fanshop"
            data-cursor="hover"
            aria-pressed="${String(this.pickupPoint === 'fanshop')}"
          >
            Фан-шоп · ${this.shopInfo.address}
          </button>
          <button
            type="button"
            class="mc-seg-btn${this.pickupPoint === 'stadium' ? ' is-active' : ''}"
            data-pickup-point="stadium"
            data-cursor="hover"
            aria-pressed="${String(this.pickupPoint === 'stadium')}"
          >
            Палатка на стадионе «Юность»
          </button>
        </div>

        <div class="store-bag-actions">
          <button
            type="button"
            id="btn-confirm-reserve"
            class="btn-primary sweep-host"
            data-cursor="hover"
            ${this.orderSubmitting ? 'disabled' : ''}
          >
            <span>${this.orderSubmitting ? 'Отправка...' : 'Сформировать резерв'}</span>
          </button>
          <button
            type="button"
            id="btn-clear-bag"
            class="btn-ghost"
            data-cursor="hover"
          >
            Очистить
          </button>
        </div>
      </div>

      ${
        this.orderConfirmedNote
          ? `<div class="store-reserve-confirm" role="status">${this.orderConfirmedNote}</div>`
          : ''
      }
    `;
  }

  /* ============================================================
     PAGE: 404 — СТРАНИЦА НЕ НАЙДЕНА
     ============================================================ */
  private renderNotFoundPageShell(): void {
    const host = document.getElementById('page-404');
    if (!host) return;

    host.innerHTML = `
      <section class="section subpage-section notfound-section" aria-labelledby="notfound-heading">
        <div class="notfound-card">
          <div class="notfound-top">
            <img
              class="notfound-crest"
              src="${CLUB_CREST_SRC}"
              alt="Герб ФК «Славия-Мозырь»"
              referrerpolicy="no-referrer"
            />
            <span class="section-index notfound-kicker">Ошибка маршрута · Вне поля</span>
          </div>

          <div class="notfound-code" aria-hidden="true">404</div>

          <h1 id="notfound-heading" class="subpage-title notfound-title">
            Страница не найдена
          </h1>

          <p class="notfound-lead">
            Запрошенный адрес не существует или был перемещён. Вернитесь на главную страницу
            или перейдите в нужный раздел портала ФК «Славия-Мозырь».
          </p>

          <div class="notfound-path-row">
            <span class="notfound-path-label">Адрес:</span>
            <code id="notfound-path" class="notfound-path-code mono-accent">/404</code>
          </div>

          <div class="notfound-actions">
            <button
              type="button"
              class="btn-primary sweep-host"
              data-page-link="home"
              data-cursor="hover"
            >
              <span>На главную</span>
              <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path
                  d="M4 10h12m-5-5 5 5-5 5"
                  stroke="currentColor"
                  stroke-width="1.6"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              class="btn-ghost"
              data-page-link="home"
              data-scroll-target="matchcenter"
              data-cursor="hover"
            >
              Матч-центр
            </button>
            <button
              type="button"
              class="btn-ghost"
              data-page-link="news"
              data-cursor="hover"
            >
              Новости
            </button>
            <button
              type="button"
              class="btn-ghost"
              data-page-link="history"
              data-cursor="hover"
            >
              История клуба
            </button>
            <button
              type="button"
              class="btn-ghost"
              data-page-link="partners"
              data-cursor="hover"
            >
              Партнёры
            </button>
            <button
              type="button"
              class="btn-ghost"
              data-page-link="store"
              data-cursor="hover"
            >
              Магазин
            </button>
          </div>
        </div>
      </section>
    `;
  }

  public dispose(): void {
    window.removeEventListener('hashchange', this.boundRouteSync);
    window.removeEventListener('popstate', this.boundRouteSync);
    window.removeEventListener('keydown', this.boundStoreKeyDown);
    this.kitRing3D?.dispose();
    this.kitRing3D = null;
    this.storeAnims.commitAndCancelAll();
    this.pageAnims.commitAndCancelAll();
  }
}
