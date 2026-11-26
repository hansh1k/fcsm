import {
  CLUB_NAME_CHRONOLOGY,
  CLUB_NEWS,
  CLUB_PARTNERS,
  CLUB_RECORDS,
  HISTORY_ERAS,
  PARTNERSHIP_DIRECTIONS,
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

const PAGE_TITLES: Record<PageId, string> = {
  home: 'ФК «Славия-Мозырь» — Интерактивный портал',
  news: 'Новости — ФК «Славия-Мозырь»',
  history: 'История клуба — ФК «Славия-Мозырь»',
  partners: 'Партнёры — ФК «Славия-Мозырь»',
};

const VALID_PAGES: PageId[] = ['home', 'news', 'history', 'partners'];

/**
 * Multi-page router and interactive renderer for News, Club History, and Partners pages.
 * Keeps the persistent WebGL 3D background stage, custom cursor, and shared navigation alive
 * while transitioning smoothly between full pages with URL hash sync and browser Back/Forward support.
 */
export class PagesController {
  private readonly callbacks: PagesControllerCallbacks;
  private readonly pageAnims = new AnimationRegistry();

  private currentPage: PageId = 'home';
  private reducedMotion = false;

  // News page state
  private newsCategory: 'all' | NewsCategory = 'all';
  private newsQuery = '';

  // History page state
  private activeEraId = 'all';

  private readonly boundHashChange: () => void;

  constructor(callbacks: PagesControllerCallbacks) {
    this.callbacks = callbacks;

    this.renderNewsPageShell();
    this.renderHistoryPageShell();
    this.renderPartnersPageShell();

    this.boundHashChange = () => {
      const target = this.resolvePageFromHash();
      if (target !== this.currentPage) {
        this.navigateTo(target, {updateHash: false});
      }
    };
    window.addEventListener('hashchange', this.boundHashChange);

    // Apply initial page from URL hash if user opened a deep link directly
    const initial = this.resolvePageFromHash();
    this.navigateTo(initial, {updateHash: false, animate: false});
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  public getCurrentPage(): PageId {
    return this.currentPage;
  }

  private resolvePageFromHash(): PageId {
    const raw = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
    if (VALID_PAGES.includes(raw as PageId)) {
      return raw as PageId;
    }
    return 'home';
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

    if (updateHash) {
      const desiredHash =
        page === 'home'
          ? scrollTargetId
            ? `#${scrollTargetId}`
            : '#/'
          : `#/${page}`;
      if (window.location.hash !== desiredHash) {
        window.history.pushState(null, '', desiredHash);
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
     PAGE: НОВОСТИ (fcslavia.by/ru/novosti)
     ============================================================ */
  private renderNewsPageShell(): void {
    const host = document.getElementById('page-news');
    if (!host) return;

    const leadArticle = CLUB_NEWS.find((a) => a.featured) ?? CLUB_NEWS[0];

    host.innerHTML = `
      <section class="section subpage-section">
        <header class="subpage-hero">
          <div class="subpage-kicker-row">
            <span class="section-index">Официальная хроника событий · Сезон 2026</span>
            <a
              href="https://fcslavia.by/ru/novosti"
              target="_blank"
              rel="noopener noreferrer"
              class="subpage-source-link"
              data-cursor="hover"
            >
              fcslavia.by/ru/novosti
            </a>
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
          <div class="chronicle-media-frame sweep-host news-featured-media" data-cursor="hover" data-open-news="${leadArticle.id}">
            <img
              src="${leadArticle.imageSrc}"
              alt="${leadArticle.imageAlt}"
              referrerpolicy="no-referrer"
            />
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
          <p>По запросу «${this.newsQuery}» материалов не найдено.</p>
          <button type="button" id="btn-reset-news-search" class="btn-ghost" data-cursor="hover">
            Сбросить фильтр
          </button>
        </div>
      `;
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
          <div class="news-card-thumb">
            <img
              src="${article.imageSrc}"
              alt="${article.imageAlt}"
              style="object-position: ${article.imagePosition ?? '50% 42%'}"
              referrerpolicy="no-referrer"
            />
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
              <span>${article.keyFact ? article.keyFact.value : 'Официальный репортаж'}</span>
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
      const card = target?.closest<HTMLElement>('.news-card[data-open-news]');
      if (card) {
        e.preventDefault();
        openArticleById(card.dataset.openNews);
      }
    });
  }

  /* ============================================================
     PAGE: ИСТОРИЯ КЛУБА (fcslavia.by/ru/content/istoriya-kluba)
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
            <a
              href="https://fcslavia.by/ru/content/istoriya-kluba"
              target="_blank"
              rel="noopener noreferrer"
              class="subpage-source-link"
              data-cursor="hover"
            >
              fcslavia.by/ru/content/istoriya-kluba
            </a>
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
     PAGE: ПАРТНЁРЫ (fcslavia.by/ru/partners)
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

    const directionsHtml = PARTNERSHIP_DIRECTIONS.map(
      (d) => `
      <article class="stadium-card sweep-host">
        <div class="stadium-meta-row">
          <span class="mono-accent">${d.index}</span>
          <span class="meta-sep" aria-hidden="true">·</span>
          <span>Формат сотрудничества</span>
        </div>
        <h3 class="partner-dir-title">${d.title}</h3>
        <p class="stadium-note">${d.description}</p>
        <p class="partner-dir-deliverable">${d.deliverables}</p>
      </article>`
    ).join('');

    host.innerHTML = `
      <section class="section subpage-section">
        <header class="subpage-hero">
          <div class="subpage-kicker-row">
            <span class="section-index">Официальные спонсоры и бизнес-экосистема</span>
            <a
              href="https://fcslavia.by/ru/partners"
              target="_blank"
              rel="noopener noreferrer"
              class="subpage-source-link"
              data-cursor="hover"
            >
              fcslavia.by/ru/partners
            </a>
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
              <button
                type="button"
                class="btn-ghost"
                id="btn-scroll-partner-form"
                data-cursor="hover"
              >
                Стать партнёром клуба
              </button>
            </div>
          </div>
        </article>

        <!-- Official & Ecosystem Partners Grid -->
        <div class="partners-grid">
          ${otherPartnersHtml}
        </div>

        <!-- Partnership Opportunities & Verified Inquiry Form -->
        <section class="partners-business-split" id="partner-inquiry-section">
          <div class="partners-directions-col">
            <div class="section-heading-block">
              <span class="section-index">Сотрудничество с клубом</span>
              <h2 class="mc-panel-title partners-sub-heading">
                Направления коммерческого партнёрства
              </h2>
            </div>
            <div class="partners-directions-list">
              ${directionsHtml}
            </div>
          </div>

          <div class="mc-panel partner-form-panel">
            <div class="mc-panel-head">
              <div>
                <h3 class="mc-panel-title">Запрос на партнёрство</h3>
                <p class="mc-panel-sub">
                  Оставьте контакты вашей компании — коммерческий отдел клуба свяжется с вами
                </p>
              </div>
            </div>

            <form id="partner-inquiry-form" class="partner-form" novalidate>
              <div class="form-field">
                <label for="pf-company">Название компании</label>
                <input
                  type="text"
                  id="pf-company"
                  name="company"
                  required
                  placeholder="Например, ООО «Полесье-Инвест»"
                />
              </div>

              <div class="form-field-row">
                <div class="form-field">
                  <label for="pf-name">Контактное лицо</label>
                  <input
                    type="text"
                    id="pf-name"
                    name="contactName"
                    required
                    placeholder="Имя и фамилия"
                  />
                </div>
                <div class="form-field">
                  <label for="pf-email">Электронная почта</label>
                  <input
                    type="email"
                    id="pf-email"
                    name="email"
                    required
                    placeholder="name@company.by"
                  />
                </div>
              </div>

              <div class="form-field">
                <label for="pf-format">Интересующий формат</label>
                <select id="pf-format" name="format">
                  <option value="stadium">Брендирование стадиона «Юность»</option>
                  <option value="digital">Цифровые интеграции и медиа</option>
                  <option value="academy">Поддержка молодёжного футбола</option>
                  <option value="custom">Индивидуальный спонсорский пакет</option>
                </select>
              </div>

              <div class="form-field">
                <label for="pf-message">Комментарий</label>
                <textarea
                  id="pf-message"
                  name="message"
                  rows="3"
                  placeholder="Кратко опишите задачи вашей компании..."
                ></textarea>
              </div>

              <p id="pf-feedback" class="partner-form-feedback" aria-live="polite" hidden></p>

              <button type="submit" class="btn-primary sweep-host" data-cursor="hover">
                <span>Отправить обращение</span>
              </button>
            </form>
          </div>
        </section>
      </section>
    `;

    this.callbacks.onBindMediaFrames(host);

    host
      .querySelector('#btn-scroll-partner-form')
      ?.addEventListener('click', () => {
        host.querySelector('#partner-inquiry-section')?.scrollIntoView({
          behavior: this.reducedMotion ? 'auto' : 'smooth',
          block: 'start',
        });
      });

    const form = host.querySelector<HTMLFormElement>('#partner-inquiry-form');
    const feedback = host.querySelector<HTMLElement>('#pf-feedback');
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!feedback) return;

      const company = (
        form.querySelector('#pf-company') as HTMLInputElement
      ).value.trim();
      const contactName = (
        form.querySelector('#pf-name') as HTMLInputElement
      ).value.trim();
      const email = (
        form.querySelector('#pf-email') as HTMLInputElement
      ).value.trim();

      if (!company || !contactName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        feedback.hidden = false;
        feedback.className = 'partner-form-feedback is-error';
        feedback.textContent =
          'Пожалуйста, укажите название компании, имя и корректный адрес электронной почты.';
        return;
      }

      feedback.hidden = false;
      feedback.className = 'partner-form-feedback is-success';
      feedback.textContent = `Спасибо, ${contactName}! Запрос от «${company}» подготовлен — дублирующие контакты также доступны на fcslavia.by/ru/partners.`;
      form.reset();
    });
  }

  public dispose(): void {
    window.removeEventListener('hashchange', this.boundHashChange);
    this.pageAnims.commitAndCancelAll();
  }
}
