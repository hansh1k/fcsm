import {CLUB_CREST_SRC, type PlayerData, type TrophyData} from '../data/clubData.ts';
import type {NewsArticle} from '../data/pagesData.ts';
import {AnimationRegistry, EASINGS} from './animations.ts';

/**
 * Accessible Lightbox / Detail Modal for Players, Club Trophies, and News Articles.
 * Supports smooth masked open/close, backdrop click, close button, Escape key,
 * and focus restoration.
 */
export class ModalController {
  private readonly modalEl: HTMLElement;
  private readonly backdropEl: HTMLElement;
  private readonly dialogEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly anims = new AnimationRegistry();

  private isOpen = false;
  private reducedMotion = false;
  private lastFocused: HTMLElement | null = null;
  private onStateChange?: (open: boolean) => void;
  private readonly boundKeyDown: (e: KeyboardEvent) => void;

  // Mobile bottom-sheet swipe-down-to-close state
  private sheetDragging = false;
  private sheetStartY = 0;
  private sheetDeltaY = 0;
  private readonly boundTouchStart: (e: TouchEvent) => void;
  private readonly boundTouchMove: (e: TouchEvent) => void;
  private readonly boundTouchEnd: () => void;

  constructor(onStateChange?: (open: boolean) => void) {
    this.onStateChange = onStateChange;
    this.modalEl = document.getElementById('detail-modal')!;
    this.backdropEl = document.getElementById('modal-backdrop')!;
    this.dialogEl = document.getElementById('modal-dialog')!;
    this.bodyEl = document.getElementById('modal-body')!;
    this.closeBtn = document.getElementById('modal-close') as HTMLButtonElement;

    this.closeBtn.addEventListener('click', () => this.close());
    this.backdropEl.addEventListener('click', () => this.close());
    this.boundKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.isOpen) {
        e.preventDefault();
        this.close();
      }
    };
    window.addEventListener('keydown', this.boundKeyDown);

    this.boundTouchStart = (e: TouchEvent) => {
      if (!this.isOpen || window.innerWidth > 640 || e.touches.length !== 1) {
        return;
      }
      if (this.dialogEl.scrollTop > 0) return;
      this.sheetDragging = true;
      this.sheetStartY = e.touches[0].clientY;
      this.sheetDeltaY = 0;
    };

    this.boundTouchMove = (e: TouchEvent) => {
      if (!this.sheetDragging || e.touches.length !== 1) return;
      if (this.dialogEl.scrollTop > 0) {
        this.sheetDragging = false;
        this.dialogEl.style.transform = '';
        return;
      }
      const dy = e.touches[0].clientY - this.sheetStartY;
      if (dy < -10) {
        this.sheetDragging = false;
        this.dialogEl.style.transform = '';
        return;
      }
      if (dy > 0) {
        this.sheetDeltaY = dy;
        this.dialogEl.style.transition = 'none';
        this.dialogEl.style.transform = `translateY(${Math.min(dy, 260)}px)`;
      }
    };

    this.boundTouchEnd = () => {
      if (!this.sheetDragging) return;
      this.sheetDragging = false;
      this.dialogEl.style.transition = '';
      if (this.sheetDeltaY > 75) {
        this.dialogEl.style.transform = '';
        this.sheetDeltaY = 0;
        this.close();
      } else {
        this.dialogEl.style.transform = '';
        this.sheetDeltaY = 0;
      }
    };

    this.dialogEl.addEventListener('touchstart', this.boundTouchStart, {
      passive: true,
    });
    this.dialogEl.addEventListener('touchmove', this.boundTouchMove, {
      passive: true,
    });
    this.dialogEl.addEventListener('touchend', this.boundTouchEnd, {
      passive: true,
    });
    this.dialogEl.addEventListener('touchcancel', this.boundTouchEnd, {
      passive: true,
    });
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  public getIsOpen(): boolean {
    return this.isOpen;
  }

  public openPlayer(player: PlayerData): void {
    const dossierRows = player.dossier
      .map(
        (d) => `
        <div class="modal-stat-item">
          <span class="modal-stat-label">${d.title}</span>
          <strong class="modal-stat-val">${d.value}</strong>
        </div>`
      )
      .join('');

    this.bodyEl.innerHTML = `
      <div class="modal-eyebrow">Карточка игрока · ФК «Славия-Мозырь»</div>
      <div class="modal-player-header">
        <div class="modal-player-portrait">
          <img
            src="${player.photoSrc}"
            alt="${player.fullName}"
            referrerpolicy="no-referrer"
          />
        </div>
        <div class="modal-player-id">
          <div class="modal-jersey-badge mono-accent">№ ${player.number}</div>
          <h2 id="modal-title" class="modal-title">${player.fullName}</h2>
          <p class="modal-subtitle">${player.role} · Дата рождения: ${player.birthDate}</p>
        </div>
      </div>
      <div class="modal-stats-grid modal-player-stats-grid">${dossierRows}</div>
    `;
    this.show();
  }

  public openTrophy(trophy: TrophyData): void {
    const statsHtml = trophy.stats
      .map(
        (s) => `
        <div class="modal-stat-item">
          <span class="modal-stat-label">${s.label}</span>
          <strong class="modal-stat-val">${s.value}</strong>
        </div>`
      )
      .join('');

    this.bodyEl.innerHTML = `
      <div class="modal-trophy-head">
        <img
          class="modal-trophy-crest"
          src="${CLUB_CREST_SRC}"
          alt="Герб ФК «Славия-Мозырь»"
          referrerpolicy="no-referrer"
        />
        <div>
          <div class="modal-eyebrow">${trophy.category} · Сезон ${trophy.season}</div>
          <h2 id="modal-title" class="modal-title">${trophy.title}</h2>
        </div>
      </div>
      <p class="modal-lead">${trophy.details}</p>
      <p class="modal-fact-quote">${trophy.fact}</p>
      <div class="modal-stats-grid">${statsHtml}</div>
    `;
    this.show();
  }

  public openNews(article: NewsArticle): void {
    const bodyParagraphs = article.paragraphs
      .map((p) => `<p class="modal-news-paragraph">${p}</p>`)
      .join('');

    const keyFactHtml = article.keyFact
      ? `
        <div class="modal-stat-item">
          <span class="modal-stat-label">${article.keyFact.label}</span>
          <strong class="modal-stat-val">${article.keyFact.value}</strong>
        </div>`
      : '';

    const coverHtml = article.imageSrc
      ? `
      <div class="modal-news-cover modal-news-photo-wrap">
        <img
          src="${article.imageSrc}"
          alt="${article.title.replace(/"/g, '&quot;')}"
          class="modal-news-photo"
          referrerpolicy="no-referrer"
        />
      </div>`
      : `
      <div class="modal-news-cover photo-slot-frame" role="img" aria-label="Окно для фотографии материала">
        <div class="photo-slot-inner">
          <svg class="photo-slot-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="3" y="5" width="18" height="14" rx="1.5" stroke="currentColor" stroke-width="1.4" />
            <circle cx="8.5" cy="10" r="1.5" stroke="currentColor" stroke-width="1.4" />
            <path d="m21 16-4.8-4.8a1.2 1.2 0 0 0-1.7 0L8 17.7" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <span class="photo-slot-label">Окно для фото</span>
        </div>
      </div>`;

    this.bodyEl.innerHTML = `
      <div class="modal-eyebrow">${article.categoryLabel} · <span class="mono-accent">${article.date}</span></div>
      <h2 id="modal-title" class="modal-title">${article.title}</h2>
      ${coverHtml}
      <p class="modal-lead">${article.lead}</p>
      <div class="modal-news-body">${bodyParagraphs}</div>
      ${keyFactHtml ? `<div class="modal-stats-grid modal-news-meta-grid">${keyFactHtml}</div>` : ''}
    `;
    this.show();
  }

  private show(): void {
    this.lastFocused = document.activeElement as HTMLElement | null;
    this.isOpen = true;
    this.modalEl.hidden = false;
    this.dialogEl.style.transform = '';
    this.dialogEl.scrollTop = 0;
    document.body.classList.add('modal-open');
    this.onStateChange?.(true);

    const isMobileSheet = window.innerWidth <= 640;

    this.anims.commitAndCancelAll();
    this.anims.run(
      this.backdropEl,
      [{opacity: 0}, {opacity: 1}],
      {duration: 260, easing: EASINGS.COUT},
      this.reducedMotion
    );
    this.anims.run(
      this.dialogEl,
      isMobileSheet
        ? [
            {opacity: 0.6, transform: 'translateY(100%)'},
            {opacity: 1, transform: 'translateY(0)'},
          ]
        : [
            {opacity: 0, transform: 'translateY(26px) scale(0.96)'},
            {opacity: 1, transform: 'translateY(0) scale(1)'},
          ],
      {duration: isMobileSheet ? 360 : 420, easing: EASINGS.EASE_OUT},
      this.reducedMotion
    );

    requestAnimationFrame(() => {
      this.closeBtn.focus();
    });
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    document.body.classList.remove('modal-open');
    this.onStateChange?.(false);

    if (this.reducedMotion) {
      this.modalEl.hidden = true;
      this.dialogEl.style.transform = '';
      this.lastFocused?.focus();
      return;
    }

    const isMobileSheet = window.innerWidth <= 640;

    this.anims.commitAndCancelAll();
    this.anims.run(
      this.backdropEl,
      [{opacity: 1}, {opacity: 0}],
      {duration: 220, easing: EASINGS.CIN}
    );
    const anim = this.anims.run(
      this.dialogEl,
      isMobileSheet
        ? [
            {opacity: 1, transform: 'translateY(0)'},
            {opacity: 0.4, transform: 'translateY(100%)'},
          ]
        : [
            {opacity: 1, transform: 'translateY(0) scale(1)'},
            {opacity: 0, transform: 'translateY(18px) scale(0.97)'},
          ],
      {duration: isMobileSheet ? 250 : 240, easing: EASINGS.CIN}
    );
    if (anim) {
      anim.addEventListener('finish', () => {
        if (!this.isOpen) {
          this.modalEl.hidden = true;
          this.dialogEl.style.transform = '';
          this.lastFocused?.focus();
        }
      });
    } else {
      this.modalEl.hidden = true;
      this.dialogEl.style.transform = '';
      this.lastFocused?.focus();
    }
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.boundKeyDown);
    this.dialogEl.removeEventListener('touchstart', this.boundTouchStart);
    this.dialogEl.removeEventListener('touchmove', this.boundTouchMove);
    this.dialogEl.removeEventListener('touchend', this.boundTouchEnd);
    this.dialogEl.removeEventListener('touchcancel', this.boundTouchEnd);
    this.anims.commitAndCancelAll();
  }
}
