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
} from '../data/pagesData.ts';
import {AnimationRegistry, EASINGS, triggerLightSweep} from './animations.ts';

interface PagesControllerCallbacks {
  onOpenNews: (article: NewsArticle) => void;
  onPageChange: (page: PageId) => void;
  onBindMediaFrames: (root: HTMLElement) => void;
}

interface ResolvedRoute {
  page: PageId;
  scrollTargetId?: string;
}

const PAGE_TITLES: Record<PageId, string> = {
  home: 'ФК «Славия-Мозырь» — Интерактивный портал',
  news: 'Новости — ФК «Славия-Мозырь»',
  history: 'История клуба — ФК «Славия-Мозырь»',
  partners: 'Партнёры — ФК «Славия-Мозырь»',
  'not-found': '404 — Страница не найдена · ФК «Славия-Мозырь»',
};

const SUBPAGE_IDS = new Set<PageId>(['news', 'history', 'partners']);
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

  // News page state
  private newsCategory: 'all' | NewsCategory = 'all';
  private newsQuery = '';

  // History page state
  private activeEraId = 'all';

  private readonly boundRouteSync: () => void;

  constructor(callbacks: PagesControllerCallbacks) {
    this.callbacks = callbacks;

    this.renderNewsPageShell();
    this.renderHistoryPageShell();
    this.renderPartnersPageShell();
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

    const leadArticle = CLUB_NEWS.find((a) => a.featured) ?? CLUB_NEWS[0];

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
            class="chronicle-media-frame sweep-host news-featured-media photo-slot-frame"
            data-cursor="hover"
            data-open-news="${leadArticle.id}"
            role="button"
            tabindex="0"
            aria-label="Окно для фото: ${leadArticle.title}"
          >
            ${PHOTO_SLOT_MARKUP}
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
    const filtered = CLUB_NEWS.filter((article) => {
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
          <div class="news-card-thumb photo-slot-frame">
            ${PHOTO_SLOT_MARKUP}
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
    host.querySelectorAll<HTMLButtonElement>('[data-news-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = btn.dataset.newsCat as 'all' | NewsCategory | undefined;
        if (!cat) return;
        this.newsCategory = cat;
        this.syncNewsCatButtons();
        this.renderNewsGrid();
      });
    });

    const searchInput = host.querySelector<HTMLInputElement>('#news-search-input');
    searchInput?.addEventListener('input', () => {
      this.newsQuery = searchInput.value;
      this.renderNewsGrid();
    });

    const openArticleById = (id: string | undefined) => {
      if (!id) return;
      const found = CLUB_NEWS.find((a) => a.id === id);
      if (found) this.callbacks.onOpenNews(found);
    };

    host.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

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

    const generalPartner = CLUB_PARTNERS.find((p) => p.tier === 'general')!;
    const otherPartners = CLUB_PARTNERS.filter((p) => p.tier !== 'general');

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
          </div>
        </div>
      </section>
    `;
  }

  public dispose(): void {
    window.removeEventListener('hashchange', this.boundRouteSync);
    window.removeEventListener('popstate', this.boundRouteSync);
    this.pageAnims.commitAndCancelAll();
  }
}
