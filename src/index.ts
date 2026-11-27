import heritageTunnelImg from './assets/images/club_heritage_tunnel_1795674872466.jpg';
import stadiumYunostImg from './assets/images/stadium_yunost_night_1795674870952.jpg';
import {
  CLUB_CREST_SRC,
  CLUB_HISTORY,
  CLUB_SOCIALS,
  CLUB_TROPHIES,
  STADIUM_FACTS,
  type TrophyData,
} from './data/clubData.ts';
import type {PageId} from './data/pagesData.ts';
import {Stage3D} from './scene/Stage3D.ts';
import {signInWithGoogle} from './services/firebase.ts';
import {SiteContentStore} from './services/siteContentStore.ts';
import {AdminPanelController} from './ui/AdminPanelController.ts';
import {
  AnimationRegistry,
  observeSectionMaskReveals,
  playHeroIntroSequence,
  triggerLightSweep,
} from './ui/animations.ts';
import {CustomCursor} from './ui/CustomCursor.ts';
import {IntroSplashController} from './ui/IntroSplashController.ts';
import {MatchCenterController} from './ui/MatchCenterController.ts';
import {ModalController} from './ui/ModalController.ts';
import {PagesController} from './ui/PagesController.ts';
import {PlayerCarousel} from './ui/PlayerCarousel.ts';

class SlaviaPortalApp {
  private readonly stageEl: HTMLElement;
  private readonly webglContainer: HTMLElement;
  private readonly introAnimations = new AnimationRegistry();

  private readonly contentStore: SiteContentStore;
  private readonly adminPanel: AdminPanelController;
  private readonly stage3D: Stage3D;
  private readonly introSplash: IntroSplashController;
  private readonly matchCenter: MatchCenterController;
  private readonly pages: PagesController;
  private readonly modal: ModalController;
  private readonly carousel: PlayerCarousel;
  private readonly cursor: CustomCursor;
  private unsubscribeContentStore: (() => void) | null = null;

  private readonly reducedMotionQuery = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  );
  private reducedMotion = this.reducedMotionQuery.matches;

  private activeTrophy: TrophyData = CLUB_TROPHIES[0];
  private sectionObserver: IntersectionObserver | null = null;
  private navObserver: IntersectionObserver | null = null;
  private siteRevealed = false;

  private boundDocClick: ((e: MouseEvent) => void) | null = null;
  private boundWindowKeyDown: ((e: KeyboardEvent) => void) | null = null;
  private boundWindowResize: (() => void) | null = null;
  private boundReducedMotionChange: ((e: MediaQueryListEvent) => void) | null =
    null;

  constructor() {
    this.stageEl = document.getElementById('stage')!;
    this.webglContainer = document.getElementById('webgl-stage')!;

    this.contentStore = new SiteContentStore();

    this.cursor = new CustomCursor();
    this.cursor.setReducedMotion(this.reducedMotion);

    this.introSplash = new IntroSplashController();

    this.matchCenter = new MatchCenterController();
    this.matchCenter.setReducedMotion(this.reducedMotion);

    this.modal = new ModalController((open) => {
      if (open) {
        this.cursor.setOverrideMode(null);
      }
    });
    this.modal.setReducedMotion(this.reducedMotion);

    this.stage3D = new Stage3D(this.webglContainer, {
      onTrophyHover: (trophy) => {
        if (trophy) {
          this.updateTrophyInspector(trophy, false);
          this.cursor.setOverrideMode('inspect');
        } else {
          this.updateTrophyInspector(this.activeTrophy, false);
          this.cursor.setOverrideMode(null);
        }
      },
      onTrophySelect: (trophy) => {
        this.activeTrophy = trophy;
        this.updateTrophyInspector(trophy, true);
        this.modal.openTrophy(trophy);
      },
    });

    this.carousel = new PlayerCarousel({
      onOpenModal: (player) => this.modal.openPlayer(player),
    });
    this.carousel.setReducedMotion(this.reducedMotion);

    this.pages = new PagesController({
      onOpenNews: (article) => this.modal.openNews(article),
      onPageChange: (page) => {
        this.cursor.setOverrideMode(null);
        const stageMode =
          page === 'home' ? 'home' : page === 'store' ? 'store' : 'subpage';
        this.stage3D.setPageMode(stageMode);
        if (page === 'admin') {
          this.adminPanel.render();
        }
      },
      onBindMediaFrames: (root) => this.bindInteractiveMediaFrames(root),
      onSubmitStoreOrder: async (payload) => {
        try {
          if (!this.contentStore.currentUser) {
            await signInWithGoogle();
          }
          await this.contentStore.submitStoreOrder(payload);
          return true;
        } catch (err) {
          console.warn('Cloud reservation skipped:', err);
          return false;
        }
      },
    });
    this.pages.setReducedMotion(this.reducedMotion);
    const initialPage = this.pages.getCurrentPage();
    this.stage3D.setPageMode(
      initialPage === 'home'
        ? 'home'
        : initialPage === 'store'
          ? 'store'
          : 'subpage'
    );

    this.adminPanel = new AdminPanelController(this.contentStore);

    this.bindContentStoreSubscriptions();
    this.hydrateHomeMediaAssets();
    this.renderSocialLinks();
    this.applyClubContacts();
    this.renderTrophyDock();
    this.renderChronicle();
    this.bindNavigationAndControls();
    this.bindTrophyStageInteraction();
    this.bindReducedMotionListener();

    this.bootSequence();
  }

  private bindContentStoreSubscriptions(): void {
    this.unsubscribeContentStore = this.contentStore.subscribe((domain) => {
      if (domain === 'all' || domain === 'players') {
        this.carousel.setPlayers(this.contentStore.players);
      }
      if (domain === 'all' || domain === 'news') {
        this.pages.setNews(this.contentStore.news);
      }
      if (domain === 'all' || domain === 'matchCenter') {
        this.matchCenter.setData({
          nextMatch: this.contentStore.nextMatch,
          standings: this.contentStore.standings,
          standingsMeta: this.contentStore.standingsMeta,
          fixtures: this.contentStore.fixtures,
        });
      }
      if (domain === 'all' || domain === 'store') {
        this.pages.setStoreData(
          this.contentStore.storeKits,
          this.contentStore.shopInfo
        );
      }
      if (domain === 'all' || domain === 'partners') {
        this.pages.setPartners(this.contentStore.partners);
      }
      if (domain === 'all' || domain === 'siteConfig') {
        this.renderSocialLinks();
        this.applyClubContacts();
      }
    });
  }

  private applyClubContacts(): void {
    const footerSub = document.getElementById('footer-sub-copy');
    if (footerSub && this.contentStore.clubContacts.footerSub) {
      footerSub.textContent = this.contentStore.clubContacts.footerSub;
    }
  }

  private hydrateHomeMediaAssets(): void {
    const bgPhoto = document.getElementById(
      'bg-stadium-photo'
    ) as HTMLImageElement | null;
    if (bgPhoto) bgPhoto.src = stadiumYunostImg;

    const historyPhoto = document.getElementById(
      'chronicle-history-photo'
    ) as HTMLImageElement | null;
    if (historyPhoto) historyPhoto.src = heritageTunnelImg;

    const stadiumPhoto = document.getElementById(
      'chronicle-stadium-photo'
    ) as HTMLImageElement | null;
    if (stadiumPhoto) stadiumPhoto.src = stadiumYunostImg;

    document
      .querySelectorAll<HTMLImageElement>('.brand-crest, .footer-crest')
      .forEach((img) => {
        img.src = CLUB_CREST_SRC;
      });
  }

  private renderSocialLinks(): void {
    const socials =
      this.contentStore.socials.length > 0
        ? this.contentStore.socials
        : CLUB_SOCIALS;
    const buildLinks = (withTooltip: boolean): string =>
      socials
        .map(
          (item) => `
        <a
          href="${item.url.replace(/&/g, '&amp;')}"
          target="_blank"
          rel="noopener noreferrer"
          class="social-icon-btn"
          style="--social-accent: ${item.brandAccent};"
          data-cursor="hover"
          aria-label="${item.label} — ФК «Славия-Мозырь»"
          title="${item.label}"
        >
          ${item.svg}
          ${withTooltip ? `<span class="social-tooltip" aria-hidden="true">${item.label}</span>` : ''}
        </a>`
        )
        .join('');

    const railEl = document.getElementById('social-rail');
    if (railEl) {
      railEl.innerHTML = `<span class="social-rail-line" aria-hidden="true"></span>${buildLinks(true)}<span class="social-rail-line" aria-hidden="true"></span>`;
    }

    const footerEl = document.getElementById('footer-socials');
    if (footerEl) {
      footerEl.innerHTML = buildLinks(false);
    }

    const mobileEl = document.getElementById('mobile-socials');
    if (mobileEl) {
      mobileEl.innerHTML = buildLinks(false);
    }
  }

  private async bootSequence(): Promise<void> {
    // Initialize background 3D trophy & ember stage
    this.stage3D.start(this.reducedMotion);

    // Preload Cyrillic Google Fonts while the video splash plays
    const fontWait = document.fonts ? document.fonts.ready : Promise.resolve();
    const fontsReady = Promise.race([
      fontWait,
      new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
    ]);

    if (
      this.reducedMotion ||
      this.pages.getCurrentPage() === 'not-found' ||
      this.pages.getCurrentPage() === 'admin'
    ) {
      this.introSplash.finish();
      const splashEl = document.getElementById('intro-splash');
      if (splashEl) splashEl.hidden = true;
      document.body.classList.remove('intro-active');
      await fontsReady;
      this.revealSite();
      return;
    }

    // Play the club crest assembly video first as a full-screen splash,
    // then smoothly reveal the website once it finishes or is skipped.
    this.introSplash.play({
      unmute: false,
      onComplete: () => {
        void fontsReady.then(() => this.revealSite());
      },
    });
  }

  private revealSite(): void {
    if (this.siteRevealed) return;
    this.siteRevealed = true;
    requestAnimationFrame(() => {
      playHeroIntroSequence(
        this.stageEl,
        this.introAnimations,
        this.reducedMotion
      );
      this.sectionObserver = observeSectionMaskReveals(this.reducedMotion);

      const initialTarget = this.pages.consumeInitialScrollTarget();
      if (initialTarget && this.pages.getCurrentPage() === 'home') {
        const targetEl = document.getElementById(initialTarget);
        targetEl?.scrollIntoView({
          behavior: this.reducedMotion ? 'auto' : 'smooth',
          block: 'start',
        });
      }
    });
  }

  private renderTrophyDock(): void {
    const dock = document.getElementById('trophy-dock');
    if (!dock) return;
    dock.innerHTML = '';

    CLUB_TROPHIES.forEach((trophy, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `trophy-dock-btn${idx === 0 ? ' is-active' : ''}`;
      btn.dataset.trophyId = trophy.id;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(idx === 0));
      btn.setAttribute('data-cursor', 'hover');
      btn.innerHTML = `
        <span class="dock-season">${trophy.season}</span>
        <span class="dock-name">${trophy.shortTitle}</span>
      `;

      btn.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'mouse') return;
        this.stage3D.hoverTrophyById(trophy.id);
        this.updateTrophyInspector(trophy, false);
      });
      btn.addEventListener('pointerleave', (e) => {
        if (e.pointerType !== 'mouse') return;
        this.stage3D.hoverTrophyById(null);
        this.updateTrophyInspector(this.activeTrophy, false);
      });
      btn.addEventListener('focus', () => {
        this.stage3D.hoverTrophyById(trophy.id);
        this.updateTrophyInspector(trophy, false);
      });
      btn.addEventListener('click', () => {
        this.activeTrophy = trophy;
        this.stage3D.selectTrophyById(trophy.id);
        this.updateTrophyInspector(trophy, true);
      });

      dock.appendChild(btn);
    });

    this.updateTrophyInspector(this.activeTrophy, false);
  }

  private updateTrophyInspector(trophy: TrophyData, highlightActive: boolean): void {
    const seasonEl = document.getElementById('trophy-season');
    const categoryEl = document.getElementById('trophy-category');
    const titleEl = document.getElementById('trophy-title');
    const factEl = document.getElementById('trophy-fact');
    const inspectorEl = document.getElementById('trophy-inspector');

    if (seasonEl) seasonEl.textContent = trophy.season;
    if (categoryEl) categoryEl.textContent = trophy.category;
    if (titleEl) titleEl.textContent = trophy.title;
    if (factEl) factEl.textContent = trophy.fact;

    if (highlightActive) {
      triggerLightSweep(inspectorEl, this.reducedMotion);
      const dockBtns =
        document.querySelectorAll<HTMLButtonElement>('.trophy-dock-btn');
      dockBtns.forEach((btn) => {
        const isCurrent = btn.dataset.trophyId === trophy.id;
        btn.classList.toggle('is-active', isCurrent);
        btn.setAttribute('aria-selected', String(isCurrent));
      });
    }
  }

  private bindTrophyStageInteraction(): void {
    const hitZone = document.getElementById('trophy-hit-zone');
    const detailsBtn = document.getElementById('btn-trophy-details');
    const prevBtn = document.getElementById('btn-trophy-prev');
    const nextBtn = document.getElementById('btn-trophy-next');

    const stepTrophy = (delta: number) => {
      const idx = CLUB_TROPHIES.findIndex((t) => t.id === this.activeTrophy.id);
      const nextIdx =
        (idx + delta + CLUB_TROPHIES.length) % CLUB_TROPHIES.length;
      const nextTrophy = CLUB_TROPHIES[nextIdx];
      if (!nextTrophy) return;
      this.activeTrophy = nextTrophy;
      this.stage3D.selectTrophyById(nextTrophy.id);
      this.updateTrophyInspector(nextTrophy, true);
    };

    prevBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      stepTrophy(-1);
    });
    nextBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      stepTrophy(1);
    });

    let swipeStartX = 0;
    let swipeStartY = 0;
    let swipeActive = false;
    let suppressNextClick = false;

    hitZone?.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('.trophy-mobile-controls')) return;
      swipeActive = true;
      swipeStartX = e.clientX;
      swipeStartY = e.clientY;
    });

    hitZone?.addEventListener('pointerup', (e) => {
      if (!swipeActive) return;
      swipeActive = false;
      const dx = e.clientX - swipeStartX;
      const dy = e.clientY - swipeStartY;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        stepTrophy(dx < 0 ? 1 : -1);
        suppressNextClick = true;
        window.setTimeout(() => {
          suppressNextClick = false;
        }, 320);
      }
    });

    hitZone?.addEventListener('pointercancel', () => {
      swipeActive = false;
    });

    hitZone?.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.stage3D.handleTrophyStagePointerMove(e.clientX, e.clientY);
    });

    hitZone?.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.stage3D.hoverTrophyById(null);
      this.cursor.setOverrideMode(null);
      this.updateTrophyInspector(this.activeTrophy, false);
    });

    hitZone?.addEventListener('click', (e) => {
      if (suppressNextClick) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('.trophy-mobile-controls')) return;
      const hit = this.stage3D.handleTrophyStageClick(e.clientX, e.clientY);
      if (!hit) {
        this.modal.openTrophy(this.activeTrophy);
      }
    });

    detailsBtn?.addEventListener('click', () => {
      this.modal.openTrophy(this.activeTrophy);
    });
  }

  private renderChronicle(): void {
    const timelineEl = document.getElementById('history-timeline');
    if (timelineEl) {
      timelineEl.innerHTML = CLUB_HISTORY.map(
        (m) => `
        <article class="milestone-card sweep-host">
          <div class="milestone-year-col">
            <div class="milestone-year">${m.year}</div>
            <span class="milestone-era">${m.era}</span>
          </div>
          <div class="milestone-body">
            <h3 class="milestone-title">${m.title}</h3>
            <p class="milestone-desc">${m.description}</p>
          </div>
        </article>`
      ).join('');
    }

    const stadiumEl = document.getElementById('stadium-grid');
    if (stadiumEl) {
      stadiumEl.innerHTML = STADIUM_FACTS.map(
        (f) => `
        <article class="stadium-card sweep-host">
          <div class="stadium-meta-row">
            <span class="mono-accent">${f.index}</span>
            <span class="meta-sep">·</span>
            <span>${f.label}</span>
          </div>
          <div class="stadium-val">${f.value}</div>
          <p class="stadium-note">${f.note}</p>
        </article>`
      ).join('');
    }

    // Tabs switching between Club History and Stadium «Юность»
    const tabBtns = document.querySelectorAll<HTMLButtonElement>(
      '[data-chronicle-tab]'
    );
    const historyPanel = document.getElementById('chronicle-history-panel')!;
    const stadiumPanel = document.getElementById('chronicle-stadium-panel')!;

    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.chronicleTab;
        tabBtns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', String(active));
        });
        historyPanel.hidden = target !== 'history';
        stadiumPanel.hidden = target !== 'stadium';
      });
    });

    this.bindInteractiveMediaFrames(document.getElementById('chronicle') ?? document);
  }

  private bindInteractiveMediaFrames(root: ParentNode): void {
    const frames = root.querySelectorAll<HTMLElement>('.chronicle-media-frame');
    frames.forEach((frame) => {
      if (frame.dataset.tiltBound === '1') return;
      frame.dataset.tiltBound = '1';

      frame.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'mouse' || this.reducedMotion) return;
        frame.classList.add('is-interacting');
        triggerLightSweep(frame, false);
      });

      frame.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse' || this.reducedMotion) return;
        const rect = frame.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;

        const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
        const rx = (0.5 - ny) * 8.5;
        const ry = (nx - 0.5) * 10.5;
        const px = (0.5 - nx) * 10;
        const py = (0.5 - ny) * 7;

        frame.style.setProperty('--mx', `${(nx * 100).toFixed(1)}%`);
        frame.style.setProperty('--my', `${(ny * 100).toFixed(1)}%`);
        frame.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
        frame.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
        frame.style.setProperty('--px', `${px.toFixed(1)}px`);
        frame.style.setProperty('--py', `${py.toFixed(1)}px`);
      });

      frame.addEventListener('pointerleave', () => {
        frame.classList.remove('is-interacting');
        frame.style.setProperty('--rx', '0deg');
        frame.style.setProperty('--ry', '0deg');
        frame.style.setProperty('--px', '0px');
        frame.style.setProperty('--py', '0px');
      });
    });
  }

  private bindNavigationAndControls(): void {
    const mobileMenuBtn = document.getElementById(
      'btn-mobile-menu'
    ) as HTMLButtonElement | null;
    const mobileDrawer = document.getElementById('mobile-drawer');
    const mobileDrawerBackdrop = document.getElementById(
      'mobile-drawer-backdrop'
    );

    const setDrawerOpen = (open: boolean) => {
      if (!mobileMenuBtn || !mobileDrawer) return;
      mobileMenuBtn.setAttribute('aria-expanded', String(open));
      mobileDrawer.hidden = !open;
      if (mobileDrawerBackdrop) {
        mobileDrawerBackdrop.hidden = !open;
      }
      document.body.classList.toggle('drawer-open', open);
    };

    const closeDrawer = () => setDrawerOpen(false);

    mobileMenuBtn?.addEventListener('click', () => {
      if (!mobileDrawer) return;
      const expanded = mobileMenuBtn.getAttribute('aria-expanded') === 'true';
      setDrawerOpen(!expanded);
    });

    mobileDrawerBackdrop?.addEventListener('click', closeDrawer);

    this.boundWindowResize = () => {
      if (window.innerWidth > 760) {
        closeDrawer();
      }
    };
    window.addEventListener('resize', this.boundWindowResize);

    // Multi-page & internal anchor navigation (delegated so dynamic links also work)
    this.boundDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const navTrigger = target.closest<HTMLElement>(
        '[data-page-link], [data-scroll-target]'
      );
      if (!navTrigger) return;

      const pageTarget = navTrigger.dataset.pageLink as PageId | undefined;
      const scrollTarget = navTrigger.dataset.scrollTarget;
      if (!pageTarget && !scrollTarget) return;

      e.preventDefault();
      closeDrawer();

      if (pageTarget) {
        this.pages.navigateTo(pageTarget, {scrollTargetId: scrollTarget});
      } else if (scrollTarget) {
        this.pages.navigateTo('home', {scrollTargetId: scrollTarget});
      }
    };
    document.addEventListener('click', this.boundDocClick);

    // Replay Intro Splash triggers (topbar, hero & mobile drawer)
    const triggerIntroReplay = () => {
      closeDrawer();
      window.scrollTo({
        top: 0,
        behavior: 'auto',
      });
      this.introSplash.play({
        unmute: true,
        onComplete: () => {
          if (!this.reducedMotion) {
            const heroHeading = document.querySelector('.hero-title');
            if (heroHeading instanceof HTMLElement) {
              triggerLightSweep(heroHeading, false);
            }
          }
        },
      });
    };

    document
      .getElementById('btn-replay-crest')
      ?.addEventListener('click', triggerIntroReplay);
    document
      .getElementById('btn-hero-replay')
      ?.addEventListener('click', triggerIntroReplay);
    document
      .getElementById('btn-drawer-replay')
      ?.addEventListener('click', triggerIntroReplay);

    // Highlight active section on Home page while scrolling
    const homeSections = document.querySelectorAll<HTMLElement>(
      '#page-home > section[id]'
    );
    const navLinks = document.querySelectorAll<HTMLAnchorElement>('.nav-link');
    if (typeof IntersectionObserver !== 'undefined') {
      this.navObserver = new IntersectionObserver(
        (entries) => {
          if (this.pages.getCurrentPage() !== 'home') return;
          for (const entry of entries) {
            if (entry.isIntersecting) {
              const id = entry.target.id;
              navLinks.forEach((link) => {
                if (link.dataset.pageLink !== 'home') return;
                if (link.dataset.scrollTarget) {
                  link.classList.toggle(
                    'is-active',
                    link.dataset.scrollTarget === id
                  );
                } else {
                  link.classList.toggle('is-active', id !== 'matchcenter');
                }
              });
            }
          }
        },
        {rootMargin: '-38% 0px -48% 0px'}
      );
      homeSections.forEach((s) => this.navObserver?.observe(s));
    }

    // Discreet 5-tap trigger on the footer club crest to open Admin Panel on mobile/preview
    const footerCrest = document.querySelector<HTMLElement>('.footer-crest');
    let crestTapCount = 0;
    let crestTapResetTimer: number | null = null;
    footerCrest?.addEventListener('click', () => {
      crestTapCount += 1;
      if (crestTapResetTimer !== null) {
        window.clearTimeout(crestTapResetTimer);
      }
      if (crestTapCount >= 5) {
        crestTapCount = 0;
        closeDrawer();
        this.pages.navigateTo('admin');
        return;
      }
      crestTapResetTimer = window.setTimeout(() => {
        crestTapCount = 0;
        crestTapResetTimer = null;
      }, 1800);
    });

    // Global keyboard controls (Ctrl+Shift+A opens Admin; Escape closes drawer; arrows navigate Squad)
    this.boundWindowKeyDown = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        (e.code === 'KeyA' || e.key.toLowerCase() === 'a' || e.key.toLowerCase() === 'ф')
      ) {
        const activeTag = (document.activeElement?.tagName || '').toLowerCase();
        if (activeTag !== 'input' && activeTag !== 'textarea') {
          e.preventDefault();
          closeDrawer();
          this.pages.navigateTo('admin');
          return;
        }
      }
      if (e.key === 'Escape' && document.body.classList.contains('drawer-open')) {
        e.preventDefault();
        closeDrawer();
        return;
      }
      if (
        this.pages.getCurrentPage() !== 'home' ||
        this.introSplash.isActive() ||
        this.modal.getIsOpen()
      ) {
        return;
      }
      const activeTag = (document.activeElement?.tagName || '').toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea') return;
      const squadSection = document.getElementById('squad');
      if (!squadSection) return;
      const rect = squadSection.getBoundingClientRect();
      const inView =
        rect.top < window.innerHeight * 0.65 &&
        rect.bottom > window.innerHeight * 0.25;
      if (!inView) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.carousel.next();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.carousel.prev();
      }
    };
    window.addEventListener('keydown', this.boundWindowKeyDown);
  }

  private bindReducedMotionListener(): void {
    this.boundReducedMotionChange = (e: MediaQueryListEvent) => {
      this.reducedMotion = e.matches;
      this.stage3D.setReducedMotion(this.reducedMotion);
      this.matchCenter.setReducedMotion(this.reducedMotion);
      this.pages.setReducedMotion(this.reducedMotion);
      this.carousel.setReducedMotion(this.reducedMotion);
      this.modal.setReducedMotion(this.reducedMotion);
      this.cursor.setReducedMotion(this.reducedMotion);
      this.stageEl.classList.toggle('rm', this.reducedMotion);
    };
    this.reducedMotionQuery.addEventListener(
      'change',
      this.boundReducedMotionChange
    );
  }

  public dispose(): void {
    if (this.boundDocClick) {
      document.removeEventListener('click', this.boundDocClick);
    }
    if (this.boundWindowKeyDown) {
      window.removeEventListener('keydown', this.boundWindowKeyDown);
    }
    if (this.boundWindowResize) {
      window.removeEventListener('resize', this.boundWindowResize);
    }
    if (this.boundReducedMotionChange) {
      this.reducedMotionQuery.removeEventListener(
        'change',
        this.boundReducedMotionChange
      );
    }
    this.unsubscribeContentStore?.();
    this.sectionObserver?.disconnect();
    this.navObserver?.disconnect();
    this.introAnimations.commitAndCancelAll();
    this.introSplash.dispose();
    this.matchCenter.dispose();
    this.pages.dispose();
    this.adminPanel.dispose();
    this.contentStore.dispose();
    this.modal.dispose();
    this.stage3D.dispose();
    this.carousel.dispose();
    this.cursor.dispose();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const app = new SlaviaPortalApp();
  window.addEventListener('beforeunload', () => app.dispose());
});
