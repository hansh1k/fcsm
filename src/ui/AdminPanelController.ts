import type {PlayerData} from '../data/clubData.ts';
import type {
  FormLetter,
  LeagueStandingRow,
  MatchFixture,
  StandingZone,
} from '../data/matchCenterData.ts';
import type {
  NewsArticle,
  NewsCategory,
  PartnerProfile,
} from '../data/pagesData.ts';
import type {KitType, StoreKitItem} from '../data/storeData.ts';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  firebaseApp,
  signInWithGoogle,
  signOutUser,
} from '../services/firebase.ts';
import {processImageFileForUpload} from '../services/imageUpload.ts';
import {
  buildPlayerFromFields,
  slugifyId,
  type OrderStatus,
  type SiteContentStore,
} from '../services/siteContentStore.ts';

type AdminTab =
  | 'players'
  | 'news'
  | 'matchcenter'
  | 'standings'
  | 'store'
  | 'partners'
  | 'settings';

type StoreSubTab = 'kits' | 'orders' | 'shopInfo';

const CATEGORY_LABELS: Record<NewsCategory, string> = {
  team: 'Основная команда',
  cup: 'Кубок Беларуси',
  academy: 'Академия и люди',
};

const TIER_LABELS: Record<'general' | 'official' | 'league', string> = {
  general: 'Генеральный партнёр',
  official: 'Официальный партнёр',
  league: 'Турнирная экосистема',
};

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'Новая',
  confirmed: 'Подтверждена',
  completed: 'Выдана',
  cancelled: 'Отменена',
};

function esc(value: string | number | undefined | null): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseFormString(raw: string): FormLetter[] {
  const letters = raw
    .toUpperCase()
    .replace(/[^WDLВНП]/g, '')
    .split('')
    .map((ch): FormLetter => {
      if (ch === 'W' || ch === 'В') return 'W';
      if (ch === 'D' || ch === 'Н') return 'D';
      return 'L';
    })
    .slice(0, 5);
  return letters.length > 0 ? letters : ['W', 'D', 'W', 'L', 'W'];
}

export class AdminPanelController {
  private readonly host: HTMLElement | null;
  private readonly store: SiteContentStore;
  private unsubscribe: (() => void) | null = null;

  private activeTab: AdminTab = 'players';
  private storeSubTab: StoreSubTab = 'kits';

  // Active editing IDs (null = create new)
  private editingPlayerId: string | null = null;
  private editingNewsId: string | null = null;
  private editingFixtureId: string | null = null;
  private editingKitId: string | null = null;
  private editingPartnerId: string | null = null;

  // Pending uploaded data URLs for active editors
  private pendingPlayerPhoto = '';
  private pendingNewsPhoto = '';
  private pendingKitPhoto = '';

  // Editable draft copy of standings table
  private standingsDraft: LeagueStandingRow[] = [];

  // Inline feedback toast & delete confirmation state
  private notice: {type: 'ok' | 'err' | 'info'; text: string} | null = null;
  private unauthorizedDomainHost: string | null = null;
  private busyAction: string | null = null;
  private pendingDeleteKey: string | null = null;

  constructor(store: SiteContentStore) {
    this.store = store;
    this.host = document.getElementById('page-admin');
    this.standingsDraft = this.store.standings.map((r) => ({...r}));

    this.bindHostEvents();
    this.render();

    this.unsubscribe = this.store.subscribe((domain) => {
      if (domain === 'matchCenter' || domain === 'all') {
        this.standingsDraft = this.store.standings.map((r) => ({...r}));
      }
      this.render();
    });
  }

  private setNotice(type: 'ok' | 'err' | 'info', text: string): void {
    this.notice = {type, text};
    this.render();
  }

  private parseErrorMessage(error: unknown): string {
    if (error instanceof Error) {
      const msg = error.message || '';
      if (msg.includes('auth/unauthorized-domain')) {
        const host = window.location.hostname || 'текущий домен';
        return `Домен «${host}» не добавлен в список разрешённых доменов Firebase Auth. Добавьте его в Firebase Console → Authentication → Settings → Authorized domains.`;
      }
      if (msg.includes('auth/popup-blocked')) {
        return 'Браузер заблокировал всплывающее окно входа Google. Разрешите всплывающие окна или откройте сайт в отдельной вкладке.';
      }
      if (msg.includes('auth/popup-closed-by-user')) {
        return 'Окно входа Google было закрыто до завершения авторизации.';
      }
      try {
        const parsed = JSON.parse(msg) as {error?: string};
        if (parsed.error) return parsed.error;
      } catch {
        // plain error string
      }
      return msg;
    }
    return 'Произошла ошибка при сохранении данных.';
  }

  public render(): void {
    if (!this.host) return;

    if (!this.store.authReady) {
      this.host.innerHTML = `
        <section class="section subpage-section admin-section">
          <div class="admin-auth-card">
            <span class="section-index">Панель управления порталом</span>
            <h1 class="subpage-title">Проверка авторизации...</h1>
            <p class="admin-muted">Подключение к облачному хранилищу клуба.</p>
          </div>
        </section>
      `;
      return;
    }

    if (!this.store.currentUser) {
      const projectId = firebaseApp.options.projectId || '';
      const consoleAuthUrl = projectId
        ? `https://console.firebase.google.com/project/${encodeURIComponent(projectId)}/authentication/settings`
        : 'https://console.firebase.google.com/';
      const domainBoxHtml = this.unauthorizedDomainHost
        ? `
          <div class="admin-uid-box">
            <span class="admin-uid-label">Текущий домен браузера:</span>
            <code class="mono-accent">${esc(this.unauthorizedDomainHost)}</code>
            <button type="button" class="btn-ghost admin-btn-sm" data-copy-text="${esc(this.unauthorizedDomainHost)}">
              Копировать домен
            </button>
            <a
              href="${esc(consoleAuthUrl)}"
              target="_blank"
              rel="noopener noreferrer"
              class="btn-secondary admin-btn-sm"
              style="text-decoration:none;"
            >
              Открыть Firebase Auth ↗
            </a>
          </div>
        `
        : '';

      this.host.innerHTML = `
        <section class="section subpage-section admin-section">
          <div class="admin-auth-card">
            <span class="section-index">CMS · ФК «Славия-Мозырь»</span>
            <h1 class="admin-auth-title">Вход в админ-панель</h1>
            <p class="admin-muted">
              Управляйте составом и фото игроков, новостями, календарём матчей, автообновлением
              турнирной таблицы из Google, 3D-магазином экипировки, заявками и партнёрами.
            </p>
            ${this.renderNoticeHtml()}
            ${domainBoxHtml}
            <div class="admin-auth-actions">
              <button type="button" id="btn-admin-google-login" class="btn-primary sweep-host" data-cursor="hover">
                <span>Войти через Google</span>
              </button>
              <button type="button" class="btn-ghost" data-page-link="home" data-cursor="hover">
                Вернуться на сайт
              </button>
            </div>
          </div>
        </section>
      `;
      return;
    }

    if (!this.store.isAdmin) {
      this.host.innerHTML = `
        <section class="section subpage-section admin-section">
          <div class="admin-auth-card">
            <span class="section-index">Доступ ограничен</span>
            <h1 class="admin-auth-title">У этого аккаунта нет прав администратора</h1>
            <p class="admin-muted">
              Вы вошли как <strong>${esc(this.store.currentUser.email)}</strong>.
              Чтобы выдать этому аккаунту доступ (например, при передаче сайта новому владельцу),
              скопируйте UID ниже и добавьте его во вкладке «Клуб и админы» из основного аккаунта администратора.
            </p>
            <div class="admin-uid-box">
              <span class="admin-uid-label">Ваш UID:</span>
              <code class="mono-accent">${esc(this.store.currentUser.uid)}</code>
              <button type="button" class="btn-ghost admin-btn-sm" data-copy-text="${esc(this.store.currentUser.uid)}">
                Копировать UID
              </button>
            </div>
            ${this.renderNoticeHtml()}
            <div class="admin-auth-actions">
              <button type="button" id="btn-admin-logout" class="btn-secondary" data-cursor="hover">
                Выйти и сменить аккаунт
              </button>
              <button type="button" class="btn-ghost" data-page-link="home" data-cursor="hover">
                На главную
              </button>
            </div>
          </div>
        </section>
      `;
      return;
    }

    const tabs: Array<{id: AdminTab; label: string; count?: number}> = [
      {id: 'players', label: 'Игроки', count: this.store.players.length},
      {id: 'news', label: 'Новости', count: this.store.news.length},
      {id: 'matchcenter', label: 'Матч-центр', count: this.store.fixtures.length},
      {id: 'standings', label: 'Таблица (Авто)', count: this.store.standings.length},
      {id: 'store', label: 'Магазин 3D', count: this.store.storeKits.length},
      {id: 'partners', label: 'Партнёры', count: this.store.partners.length},
      {id: 'settings', label: 'Клуб и админы'},
    ];

    const tabsHtml = tabs
      .map(
        (t) => `
        <button
          type="button"
          class="admin-tab-btn${this.activeTab === t.id ? ' is-active' : ''}"
          data-admin-tab="${t.id}"
          data-cursor="hover"
        >
          <span>${t.label}</span>
          ${t.count !== undefined ? `<em class="mono-accent">${t.count}</em>` : ''}
        </button>`
      )
      .join('');

    this.host.innerHTML = `
      <section class="section subpage-section admin-section">
        <header class="admin-header">
          <div class="admin-header-copy">
            <span class="section-index">Система управления контентом · ФК «Славия-Мозырь»</span>
            <h1 class="admin-title">Админ-панель портала</h1>
            <p class="admin-user-meta">
              Администратор: <strong>${esc(this.store.currentUser.email)}</strong>
              <span class="meta-sep">·</span>
              <span class="mono-accent">Облачная синхронизация активна</span>
            </p>
          </div>
          <div class="admin-header-actions">
            <button
              type="button"
              id="btn-admin-seed"
              class="btn-secondary admin-btn-sm"
              data-cursor="hover"
              ${this.busyAction ? 'disabled' : ''}
            >
              ${this.busyAction === 'seed' ? 'Синхронизация...' : 'Сохранить стартовую базу в облако'}
            </button>
            <button type="button" class="btn-ghost admin-btn-sm" data-page-link="home" data-cursor="hover">
              На сайт
            </button>
            <button type="button" id="btn-admin-logout" class="btn-ghost admin-btn-sm" data-cursor="hover">
              Выйти
            </button>
          </div>
        </header>

        ${this.renderNoticeHtml()}

        <nav class="admin-tabs-bar" aria-label="Разделы админ-панели">
          ${tabsHtml}
        </nav>

        <div class="admin-workspace">
          ${this.renderActiveTabContent()}
        </div>
      </section>
    `;
  }

  private renderNoticeHtml(): string {
    if (!this.notice) return '';
    return `
      <div class="admin-notice is-${this.notice.type}" role="status">
        <span>${esc(this.notice.text)}</span>
        <button type="button" class="admin-notice-close" data-dismiss-notice="1" aria-label="Закрыть">✕</button>
      </div>
    `;
  }

  private renderActiveTabContent(): string {
    switch (this.activeTab) {
      case 'players':
        return this.renderPlayersTab();
      case 'news':
        return this.renderNewsTab();
      case 'matchcenter':
        return this.renderMatchCenterTab();
      case 'standings':
        return this.renderStandingsTab();
      case 'store':
        return this.renderStoreTab();
      case 'partners':
        return this.renderPartnersTab();
      case 'settings':
        return this.renderSettingsTab();
    }
  }

  /* ============================================================
     TAB 1: ИГРОКИ (СОСТАВ КОМАНДЫ + ПРЯМАЯ ЗАГРУЗКА ФОТО)
     ============================================================ */
  private renderPlayersTab(): string {
    const editing = this.editingPlayerId
      ? this.store.players.find((p) => p.id === this.editingPlayerId) ?? null
      : null;
    const previewSrc = this.pendingPlayerPhoto || editing?.photoSrc || '';
    const orderIdx = editing
      ? Math.max(0, this.store.players.findIndex((p) => p.id === editing.id))
      : this.store.players.length;

    const listHtml = this.store.players
      .map((p, idx) => {
        const delKey = `player:${p.id}`;
        return `
          <div class="admin-item-row${this.editingPlayerId === p.id ? ' is-editing' : ''}">
            <div class="admin-item-thumb">
              <img src="${esc(p.photoSrc)}" alt="${esc(p.fullName)}" referrerpolicy="no-referrer" />
            </div>
            <div class="admin-item-info">
              <div class="admin-item-title">
                <span class="mono-accent">№ ${esc(p.number)}</span> · ${esc(p.fullName)}
              </div>
              <div class="admin-item-sub">${esc(p.role)} · ${esc(p.birthDate)} · Порядок: ${idx + 1}</div>
            </div>
            <div class="admin-item-actions">
              <button type="button" class="btn-ghost admin-btn-xs" data-edit-player="${esc(p.id)}">
                Изменить
              </button>
              ${
                this.pendingDeleteKey === delKey
                  ? `<button type="button" class="btn-danger admin-btn-xs" data-confirm-delete-player="${esc(p.id)}">Подтвердить</button>
                     <button type="button" class="btn-ghost admin-btn-xs" data-cancel-delete="1">Отмена</button>`
                  : `<button type="button" class="btn-ghost admin-btn-xs is-danger-text" data-ask-delete="${delKey}">Удалить</button>`
              }
            </div>
          </div>`;
      })
      .join('');

    return `
      <div class="admin-split-grid">
        <div class="admin-card">
          <div class="admin-card-head">
            <h2 class="admin-card-title">Состав команды (${this.store.players.length})</h2>
            <button type="button" class="btn-secondary admin-btn-xs" data-new-player="1">
              + Новый игрок
            </button>
          </div>
          <div class="admin-item-list">${listHtml}</div>
        </div>

        <div class="admin-card">
          <div class="admin-card-head">
            <h2 class="admin-card-title">
              ${editing ? `Редактирование: ${esc(editing.fullName)}` : 'Добавить нового игрока'}
            </h2>
          </div>

          <form id="form-admin-player" class="admin-form">
            <div class="admin-upload-row">
              <div class="admin-photo-preview">
                ${
                  previewSrc
                    ? `<img src="${esc(previewSrc)}" alt="Превью фото игрока" referrerpolicy="no-referrer" />`
                    : `<span class="admin-photo-empty">Нет фото</span>`
                }
              </div>
              <div class="admin-upload-controls">
                <label class="admin-field-label">Фотография игрока (автосжатие под сайт)</label>
                <label class="admin-file-btn">
                  <input type="file" id="input-player-photo-file" accept="image/png,image/jpeg,image/webp" hidden />
                  <span>Загрузить фото с устройства</span>
                </label>
                <input
                  type="text"
                  name="photoSrc"
                  class="admin-input"
                  placeholder="Или вставьте URL / путь к фото"
                  value="${esc(previewSrc)}"
                  required
                />
              </div>
            </div>

            <div class="admin-form-row-2">
              <label class="admin-field">
                <span>Имя</span>
                <input type="text" name="firstName" class="admin-input" value="${esc(editing?.firstName ?? '')}" required />
              </label>
              <label class="admin-field">
                <span>Фамилия</span>
                <input type="text" name="lastName" class="admin-input" value="${esc(editing?.lastName ?? '')}" required />
              </label>
            </div>

            <div class="admin-form-row-3">
              <label class="admin-field">
                <span>Игровой номер</span>
                <input type="text" name="number" class="admin-input" placeholder="09" value="${esc(editing?.number ?? '')}" maxlength="4" required />
              </label>
              <label class="admin-field">
                <span>Амплуа</span>
                <select name="role" class="admin-input">
                  ${['Вратарь', 'Защитник', 'Полузащитник', 'Нападающий']
                    .map(
                      (r) =>
                        `<option value="${r}" ${editing?.role === r ? 'selected' : ''}>${r}</option>`
                    )
                    .join('')}
                </select>
              </label>
              <label class="admin-field">
                <span>Дата рождения</span>
                <input type="text" name="birthDate" class="admin-input" placeholder="14.09.1991" value="${esc(editing?.birthDate ?? '')}" required />
              </label>
            </div>

            <div class="admin-form-row-3">
              <label class="admin-field">
                <span>Надпись на майке</span>
                <input type="text" name="jerseyLabel" class="admin-input" placeholder="БАТИЩЕВ" value="${esc(editing?.jerseyLabel ?? '')}" />
              </label>
              <label class="admin-field">
                <span>Акцентный цвет</span>
                <input type="color" name="accentHue" class="admin-input admin-color-input" value="${esc(editing?.accentHue ?? '#d91e2a')}" />
              </label>
              <label class="admin-field">
                <span>Порядок в карусели</span>
                <input type="number" name="sortOrder" class="admin-input" min="0" max="999" value="${orderIdx}" />
              </label>
            </div>

            <div class="admin-form-actions">
              <button type="submit" class="btn-primary" ${this.busyAction ? 'disabled' : ''}>
                <span>${this.busyAction === 'player' ? 'Сохранение...' : editing ? 'Сохранить игрока' : 'Добавить игрока'}</span>
              </button>
              ${
                editing
                  ? `<button type="button" class="btn-ghost" data-new-player="1">Сбросить</button>`
                  : ''
              }
            </div>
          </form>
        </div>
      </div>
    `;
  }

  /* ============================================================
     TAB 2: НОВОСТИ (+ ЗАГРУЗКА ОБЛОЖКИ)
     ============================================================ */
  private renderNewsTab(): string {
    const editing = this.editingNewsId
      ? this.store.news.find((n) => n.id === this.editingNewsId) ?? null
      : null;
    const previewSrc =
      this.pendingNewsPhoto !== '__CLEARED__'
        ? this.pendingNewsPhoto || editing?.imageSrc || ''
        : '';

    const listHtml = this.store.news
      .map((a) => {
        const delKey = `news:${a.id}`;
        return `
          <div class="admin-item-row${this.editingNewsId === a.id ? ' is-editing' : ''}">
            <div class="admin-item-thumb admin-thumb-wide">
              ${
                a.imageSrc
                  ? `<img src="${esc(a.imageSrc)}" alt="" referrerpolicy="no-referrer" />`
                  : `<span class="admin-thumb-placeholder">Фото</span>`
              }
            </div>
            <div class="admin-item-info">
              <div class="admin-item-title">
                ${a.featured ? '<span class="admin-badge-gold">Главная</span> ' : ''}${esc(a.title)}
              </div>
              <div class="admin-item-sub">${esc(a.date)} · ${esc(a.categoryLabel)}</div>
            </div>
            <div class="admin-item-actions">
              <button type="button" class="btn-ghost admin-btn-xs" data-edit-news="${esc(a.id)}">Изменить</button>
              ${
                this.pendingDeleteKey === delKey
                  ? `<button type="button" class="btn-danger admin-btn-xs" data-confirm-delete-news="${esc(a.id)}">Подтвердить</button>
                     <button type="button" class="btn-ghost admin-btn-xs" data-cancel-delete="1">Отмена</button>`
                  : `<button type="button" class="btn-ghost admin-btn-xs is-danger-text" data-ask-delete="${delKey}">Удалить</button>`
              }
            </div>
          </div>`;
      })
      .join('');

    const todayIso = new Date().toISOString().slice(0, 10);

    return `
      <div class="admin-split-grid">
        <div class="admin-card">
          <div class="admin-card-head">
            <h2 class="admin-card-title">Лента новостей (${this.store.news.length})</h2>
            <button type="button" class="btn-secondary admin-btn-xs" data-new-news="1">+ Новая статья</button>
          </div>
          <div class="admin-item-list">${listHtml}</div>
        </div>

        <div class="admin-card">
          <div class="admin-card-head">
            <h2 class="admin-card-title">${editing ? 'Редактирование новости' : 'Создать новость'}</h2>
          </div>

          <form id="form-admin-news" class="admin-form">
            <div class="admin-upload-row">
              <div class="admin-photo-preview admin-preview-wide">
                ${
                  previewSrc
                    ? `<img src="${esc(previewSrc)}" alt="Обложка новости" referrerpolicy="no-referrer" />`
                    : `<span class="admin-photo-empty">Окно для фото</span>`
                }
              </div>
              <div class="admin-upload-controls">
                <label class="admin-field-label">Фотография новости (заменяет заглушку «Окно для фото»)</label>
                <div class="admin-upload-btns">
                  <label class="admin-file-btn">
                    <input type="file" id="input-news-photo-file" accept="image/png,image/jpeg,image/webp" hidden />
                    <span>Загрузить фото</span>
                  </label>
                  ${
                    previewSrc
                      ? `<button type="button" class="btn-ghost admin-btn-xs" data-clear-news-photo="1">Убрать фото</button>`
                      : ''
                  }
                </div>
                <input
                  type="text"
                  name="imageSrc"
                  class="admin-input"
                  placeholder="Оставьте пустым для стандартного окна фото"
                  value="${esc(previewSrc)}"
                />
              </div>
            </div>

            <label class="admin-field">
              <span>Заголовок новости</span>
              <input type="text" name="title" class="admin-input" value="${esc(editing?.title ?? '')}" required />
            </label>

            <div class="admin-form-row-3">
              <label class="admin-field">
                <span>Отображаемая дата</span>
                <input type="text" name="date" class="admin-input" placeholder="27 ноября 2026" value="${esc(editing?.date ?? '')}" required />
              </label>
              <label class="admin-field">
                <span>Дата сортировки (ISO)</span>
                <input type="date" name="isoDate" class="admin-input" value="${esc(editing?.isoDate ?? todayIso)}" required />
              </label>
              <label class="admin-field">
                <span>Рубрика</span>
                <select name="category" class="admin-input">
                  <option value="team" ${editing?.category === 'team' ? 'selected' : ''}>Основная команда</option>
                  <option value="cup" ${editing?.category === 'cup' ? 'selected' : ''}>Кубок Беларуси</option>
                  <option value="academy" ${editing?.category === 'academy' ? 'selected' : ''}>Академия и люди</option>
                </select>
              </label>
            </div>

            <label class="admin-checkbox-field">
              <input type="checkbox" name="featured" ${editing?.featured ? 'checked' : ''} />
              <span>Закрепить как «Главное событие» вверху страницы новостей</span>
            </label>

            <label class="admin-field">
              <span>Лид (краткое описание)</span>
              <textarea name="lead" class="admin-textarea" rows="2" required>${esc(editing?.lead ?? '')}</textarea>
            </label>

            <label class="admin-field">
              <span>Текст статьи (каждый абзац с новой строки)</span>
              <textarea name="paragraphs" class="admin-textarea" rows="5" required>${esc((editing?.paragraphs ?? []).join('\n\n'))}</textarea>
            </label>

            <div class="admin-form-row-2">
              <label class="admin-field">
                <span>Ключевой факт (подпись)</span>
                <input type="text" name="keyFactLabel" class="admin-input" placeholder="Напр.: Итог матча" value="${esc(editing?.keyFact?.label ?? '')}" />
              </label>
              <label class="admin-field">
                <span>Ключевой факт (значение)</span>
                <input type="text" name="keyFactValue" class="admin-input" placeholder="Напр.: 2 : 0 · Стадион «Юность»" value="${esc(editing?.keyFact?.value ?? '')}" />
              </label>
            </div>

            <div class="admin-form-actions">
              <button type="submit" class="btn-primary" ${this.busyAction ? 'disabled' : ''}>
                <span>${this.busyAction === 'news' ? 'Сохранение...' : editing ? 'Обновить новость' : 'Опубликовать новость'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  /* ============================================================
     TAB 3: МАТЧ-ЦЕНТР (АНОНС БЛИЖАЙШЕГО МАТЧА + КАЛЕНДАРЬ)
     ============================================================ */
  private renderMatchCenterTab(): string {
    const nm = this.store.nextMatch;
    const editingFix = this.editingFixtureId
      ? this.store.fixtures.find((f) => f.id === this.editingFixtureId) ?? null
      : null;

    const fixturesHtml = this.store.fixtures
      .map((f) => {
        const delKey = `fixture:${f.id}`;
        const scoreLabel =
          f.status === 'finished'
            ? `${f.homeScore ?? 0} : ${f.awayScore ?? 0}`
            : f.timeLabel;
        return `
          <div class="admin-item-row${this.editingFixtureId === f.id ? ' is-editing' : ''}">
            <div class="admin-item-info">
              <div class="admin-item-title">
                <span class="admin-status-pill is-${f.status}">${f.status === 'upcoming' ? 'Скоро' : 'Итог'}</span>
                ${esc(f.homeTeam)} — ${esc(f.awayTeam)}
                <span class="mono-accent">(${esc(scoreLabel)})</span>
              </div>
              <div class="admin-item-sub">${esc(f.dateLabel)} · ${esc(f.tournament)} · ${esc(f.round)}</div>
            </div>
            <div class="admin-item-actions">
              <button type="button" class="btn-ghost admin-btn-xs" data-edit-fixture="${esc(f.id)}">Изменить</button>
              ${
                this.pendingDeleteKey === delKey
                  ? `<button type="button" class="btn-danger admin-btn-xs" data-confirm-delete-fixture="${esc(f.id)}">Подтвердить</button>
                     <button type="button" class="btn-ghost admin-btn-xs" data-cancel-delete="1">Отмена</button>`
                  : `<button type="button" class="btn-ghost admin-btn-xs is-danger-text" data-ask-delete="${delKey}">Удалить</button>`
              }
            </div>
          </div>`;
      })
      .join('');

    const lastMatchSyncText = this.store.matchLastSyncedIso
      ? new Date(this.store.matchLastSyncedIso).toLocaleString('ru-RU')
      : 'Ещё не синхронизировался';
    const matchSourcesHtml =
      this.store.matchSources.length > 0
        ? `<div class="admin-sources-row">
            <span>Источники:</span>
            ${this.store.matchSources
              .map(
                (s) =>
                  `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)} ↗</a>`
              )
              .join('')}
           </div>`
        : '';

    return `
      <div class="admin-stack">
        <div class="admin-card admin-google-sync-card">
          <div class="admin-sync-top">
            <div>
              <span class="section-index">Автоматическое обновление матч-центра</span>
              <h2 class="admin-card-title">Автосинхронизация игр ФК «Славия-Мозырь»</h2>
              <p class="admin-muted">
                Сайт сам подтягивает расписание, точные счета, даты, форму команд и матчи Кубка Беларуси
                без API-ключей. Нажмите кнопку справа, чтобы мгновенно обновить календарь и ближайшую игру.
              </p>
              <p class="admin-sync-meta mono-accent">Последняя синхронизация: ${esc(lastMatchSyncText)}</p>
              ${matchSourcesHtml}
            </div>
            <div class="admin-sync-controls">
              <button
                type="button"
                id="btn-sync-matchcenter-online"
                class="btn-primary sweep-host"
                data-cursor="hover"
                ${this.store.matchSyncInProgress || this.busyAction ? 'disabled' : ''}
              >
                <span>${this.store.matchSyncInProgress ? 'Загрузка матчей...' : 'Обновить матчи сейчас'}</span>
              </button>
              <label class="admin-checkbox-field">
                <input type="checkbox" id="chk-matchcenter-autosync" ${this.store.standingsMeta.autoSyncEnabled ? 'checked' : ''} />
                <span>Автообновление при заходе на сайт (раз в 6 ч.)</span>
              </label>
            </div>
          </div>
        </div>

        <div class="admin-card">
          <div class="admin-card-head">
            <h2 class="admin-card-title">Ближайший матч и таймер обратного отсчёта</h2>
          </div>

          <form id="form-admin-nextmatch" class="admin-form">
            <div class="admin-form-row-3">
              <label class="admin-field">
                <span>Турнир</span>
                <input type="text" name="tournament" class="admin-input" value="${esc(nm.tournament)}" required />
              </label>
              <label class="admin-field">
                <span>Тур / Стадия</span>
                <input type="text" name="round" class="admin-input" value="${esc(nm.round)}" required />
              </label>
              <label class="admin-field">
                <span>Дата и время (ISO для таймера)</span>
                <input type="text" name="kickoffIso" class="admin-input mono-accent" value="${esc(nm.kickoffIso)}" placeholder="2026-11-29T14:00:00+03:00" required />
              </label>
            </div>

            <div class="admin-form-row-3">
              <label class="admin-field">
                <span>Подпись даты</span>
                <input type="text" name="dateLabel" class="admin-input" value="${esc(nm.dateLabel)}" required />
              </label>
              <label class="admin-field">
                <span>Время начала</span>
                <input type="text" name="timeLabel" class="admin-input" value="${esc(nm.timeLabel)}" required />
              </label>
              <label class="admin-field">
                <span>Стадион</span>
                <input type="text" name="venue" class="admin-input" value="${esc(nm.venue)}" required />
              </label>
            </div>

            <div class="admin-form-row-2">
              <div class="admin-subbox">
                <h3 class="admin-subbox-title">Хозяева</h3>
                <div class="admin-form-row-2">
                  <label class="admin-field"><span>Команда</span><input type="text" name="homeTeam" class="admin-input" value="${esc(nm.homeTeam)}" required /></label>
                  <label class="admin-field"><span>Город</span><input type="text" name="homeCity" class="admin-input" value="${esc(nm.homeCity)}" required /></label>
                </div>
                <div class="admin-form-row-2">
                  <label class="admin-field"><span>Позиция / Очки</span><input type="text" name="homeMeta" class="admin-input" value="${esc(nm.homeMeta)}" /></label>
                  <label class="admin-field"><span>Форма (5 игр: W/D/L)</span><input type="text" name="homeForm" class="admin-input mono-accent" value="${esc(nm.homeForm.join(','))}" /></label>
                </div>
              </div>

              <div class="admin-subbox">
                <h3 class="admin-subbox-title">Гости</h3>
                <div class="admin-form-row-3">
                  <label class="admin-field"><span>Команда</span><input type="text" name="awayTeam" class="admin-input" value="${esc(nm.awayTeam)}" required /></label>
                  <label class="admin-field"><span>Аббревиатура</span><input type="text" name="awayShort" class="admin-input" maxlength="6" value="${esc(nm.awayShort)}" required /></label>
                  <label class="admin-field"><span>Город</span><input type="text" name="awayCity" class="admin-input" value="${esc(nm.awayCity)}" required /></label>
                </div>
                <div class="admin-form-row-2">
                  <label class="admin-field"><span>Позиция / Очки</span><input type="text" name="awayMeta" class="admin-input" value="${esc(nm.awayMeta)}" /></label>
                  <label class="admin-field"><span>Форма (5 игр: W/D/L)</span><input type="text" name="awayForm" class="admin-input mono-accent" value="${esc(nm.awayForm.join(','))}" /></label>
                </div>
              </div>
            </div>

            <label class="admin-field">
              <span>Заметка об арене и проходе болельщиков</span>
              <input type="text" name="stadiumNote" class="admin-input" value="${esc(nm.stadiumNote)}" />
            </label>

            <div class="admin-form-actions">
              <button type="submit" class="btn-primary" ${this.busyAction ? 'disabled' : ''}>
                <span>${this.busyAction === 'nextMatch' ? 'Сохранение...' : 'Сохранить анонс матча'}</span>
              </button>
            </div>
          </form>
        </div>

        <div class="admin-split-grid">
          <div class="admin-card">
            <div class="admin-card-head">
              <h2 class="admin-card-title">Календарь матчей (${this.store.fixtures.length})</h2>
              <button type="button" class="btn-secondary admin-btn-xs" data-new-fixture="1">+ Добавить матч</button>
            </div>
            <div class="admin-item-list">${fixturesHtml}</div>
          </div>

          <div class="admin-card">
            <div class="admin-card-head">
              <h2 class="admin-card-title">${editingFix ? 'Редактировать матч' : 'Новый матч в календаре'}</h2>
            </div>
            <form id="form-admin-fixture" class="admin-form">
              <div class="admin-form-row-3">
                <label class="admin-field">
                  <span>Статус</span>
                  <select name="status" class="admin-input">
                    <option value="upcoming" ${editingFix?.status !== 'finished' ? 'selected' : ''}>Предстоящий</option>
                    <option value="finished" ${editingFix?.status === 'finished' ? 'selected' : ''}>Завершён</option>
                  </select>
                </label>
                <label class="admin-field">
                  <span>Турнир</span>
                  <input type="text" name="tournament" class="admin-input" value="${esc(editingFix?.tournament ?? 'Высшая лига')}" required />
                </label>
                <label class="admin-field">
                  <span>Тур</span>
                  <input type="text" name="round" class="admin-input" value="${esc(editingFix?.round ?? '')}" required />
                </label>
              </div>

              <div class="admin-form-row-3">
                <label class="admin-field">
                  <span>Дата (текст)</span>
                  <input type="text" name="dateLabel" class="admin-input" placeholder="29 ноя 2026" value="${esc(editingFix?.dateLabel ?? '')}" required />
                </label>
                <label class="admin-field">
                  <span>Время / Метка</span>
                  <input type="text" name="timeLabel" class="admin-input" placeholder="14:00" value="${esc(editingFix?.timeLabel ?? '14:00')}" required />
                </label>
                <label class="admin-field">
                  <span>ISO (для .ics)</span>
                  <input type="text" name="kickoffIso" class="admin-input mono-accent" placeholder="2026-11-29T14:00:00+03:00" value="${esc(editingFix?.kickoffIso ?? '')}" />
                </label>
              </div>

              <div class="admin-form-row-2">
                <label class="admin-field">
                  <span>Хозяева</span>
                  <input type="text" name="homeTeam" class="admin-input" value="${esc(editingFix?.homeTeam ?? 'Славия-Мозырь')}" required />
                </label>
                <label class="admin-field">
                  <span>Гости</span>
                  <input type="text" name="awayTeam" class="admin-input" value="${esc(editingFix?.awayTeam ?? '')}" required />
                </label>
              </div>

              <div class="admin-form-row-3">
                <label class="admin-field">
                  <span>Соперник из таблицы</span>
                  <select name="clubId" class="admin-input">
                    ${this.store.standings
                      .filter((r) => !r.isSlavia)
                      .map(
                        (r) =>
                          `<option value="${esc(r.clubId)}" ${editingFix?.clubId === r.clubId ? 'selected' : ''}>${esc(r.team)}</option>`
                      )
                      .join('')}
                  </select>
                </label>
                <label class="admin-field">
                  <span>Матч «Славии»</span>
                  <select name="isHome" class="admin-input">
                    <option value="true" ${editingFix?.isHome !== false ? 'selected' : ''}>Дома</option>
                    <option value="false" ${editingFix?.isHome === false ? 'selected' : ''}>В гостях</option>
                  </select>
                </label>
                <label class="admin-field">
                  <span>Стадион</span>
                  <input type="text" name="venue" class="admin-input" value="${esc(editingFix?.venue ?? 'Стадион «Юность», Мозырь')}" required />
                </label>
              </div>

              <div class="admin-form-row-3">
                <label class="admin-field">
                  <span>Голы хозяев (если завершён)</span>
                  <input type="number" name="homeScore" class="admin-input" min="0" max="99" value="${editingFix?.homeScore ?? ''}" />
                </label>
                <label class="admin-field">
                  <span>Голы гостей (если завершён)</span>
                  <input type="number" name="awayScore" class="admin-input" min="0" max="99" value="${editingFix?.awayScore ?? ''}" />
                </label>
                <label class="admin-field">
                  <span>Исход для «Славии»</span>
                  <select name="outcome" class="admin-input">
                    <option value="" ${!editingFix?.outcome ? 'selected' : ''}>—</option>
                    <option value="win" ${editingFix?.outcome === 'win' ? 'selected' : ''}>Победа</option>
                    <option value="draw" ${editingFix?.outcome === 'draw' ? 'selected' : ''}>Ничья</option>
                    <option value="loss" ${editingFix?.outcome === 'loss' ? 'selected' : ''}>Поражение</option>
                  </select>
                </label>
              </div>

              <label class="admin-field">
                <span>Описание / итог встречи</span>
                <textarea name="summary" class="admin-textarea" rows="3">${esc(editingFix?.summary ?? '')}</textarea>
              </label>

              <div class="admin-form-actions">
                <button type="submit" class="btn-primary" ${this.busyAction ? 'disabled' : ''}>
                  <span>${this.busyAction === 'fixture' ? 'Сохранение...' : editingFix ? 'Обновить матч' : 'Добавить в календарь'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    `;
  }

  /* ============================================================
     TAB 4: ТУРНИРНАЯ ТАБЛИЦА (АВТООБНОВЛЕНИЕ ИЗ GOOGLE + ПРАВКА)
     ============================================================ */
  private renderStandingsTab(): string {
    const meta = this.store.standingsMeta;
    const lastSyncText = meta.lastSyncedIso
      ? new Date(meta.lastSyncedIso).toLocaleString('ru-RU')
      : 'Ещё не синхронизировалась из Google';

    const sourcesHtml =
      meta.sources && meta.sources.length > 0
        ? `<div class="admin-sources-row">
            <span>Источники Google:</span>
            ${meta.sources
              .map(
                (s) =>
                  `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)} ↗</a>`
              )
              .join('')}
           </div>`
        : '';

    const rowsHtml = this.standingsDraft
      .map(
        (row, idx) => `
        <tr class="${row.isSlavia ? 'is-slavia-admin-row' : ''}">
          <td><input type="number" class="admin-tbl-input is-tiny" data-st-idx="${idx}" data-st-field="position" value="${row.position}" min="1" max="24" /></td>
          <td><input type="text" class="admin-tbl-input is-wide" data-st-idx="${idx}" data-st-field="team" value="${esc(row.team)}" /></td>
          <td><input type="text" class="admin-tbl-input is-mid" data-st-idx="${idx}" data-st-field="city" value="${esc(row.city)}" /></td>
          <td><input type="number" class="admin-tbl-input is-tiny" data-st-idx="${idx}" data-st-field="played" value="${row.played}" min="0" max="60" /></td>
          <td><input type="number" class="admin-tbl-input is-tiny" data-st-idx="${idx}" data-st-field="won" value="${row.won}" min="0" max="60" /></td>
          <td><input type="number" class="admin-tbl-input is-tiny" data-st-idx="${idx}" data-st-field="drawn" value="${row.drawn}" min="0" max="60" /></td>
          <td><input type="number" class="admin-tbl-input is-tiny" data-st-idx="${idx}" data-st-field="lost" value="${row.lost}" min="0" max="60" /></td>
          <td><input type="number" class="admin-tbl-input is-tiny" data-st-idx="${idx}" data-st-field="goalsFor" value="${row.goalsFor}" min="0" max="200" /></td>
          <td><input type="number" class="admin-tbl-input is-tiny" data-st-idx="${idx}" data-st-field="goalsAgainst" value="${row.goalsAgainst}" min="0" max="200" /></td>
          <td><input type="number" class="admin-tbl-input is-tiny is-bold" data-st-idx="${idx}" data-st-field="points" value="${row.points}" min="0" max="180" /></td>
          <td>
            <select class="admin-tbl-input is-zone" data-st-idx="${idx}" data-st-field="zone">
              <option value="champion" ${row.zone === 'champion' ? 'selected' : ''}>ЛЧ (1)</option>
              <option value="europe" ${row.zone === 'europe' ? 'selected' : ''}>ЕК (2–3)</option>
              <option value="mid" ${row.zone === 'mid' ? 'selected' : ''}>Середина</option>
              <option value="playoff" ${row.zone === 'playoff' ? 'selected' : ''}>Переход</option>
              <option value="relegation" ${row.zone === 'relegation' ? 'selected' : ''}>Вылет</option>
            </select>
          </td>
        </tr>`
      )
      .join('');

    return `
      <div class="admin-stack">
        <div class="admin-card admin-google-sync-card">
          <div class="admin-sync-top">
            <div>
              <span class="section-index">Автоматическое обновление таблицы</span>
              <h2 class="admin-card-title">Автосинхронизация Высшей лиги Беларуси (АБФФ)</h2>
              <p class="admin-muted">
                Сайт сам подтягивает актуальную турнирную таблицу чемпионата Беларуси (данные АБФФ, кэш 6 часов)
                без API-ключей и настроек. Вы можете обновить её в один клик прямо сейчас или поправить любую строку ниже.
              </p>
              <p class="admin-sync-meta mono-accent">Последняя синхронизация: ${esc(lastSyncText)}</p>
              ${sourcesHtml}
            </div>
            <div class="admin-sync-controls">
              <button
                type="button"
                id="btn-sync-standings-google"
                class="btn-primary sweep-host"
                data-cursor="hover"
                ${this.store.syncInProgress || this.busyAction ? 'disabled' : ''}
              >
                <span>${this.store.syncInProgress ? 'Загрузка таблицы...' : 'Обновить таблицу сейчас'}</span>
              </button>
              <label class="admin-checkbox-field">
                <input type="checkbox" id="chk-standings-autosync" ${meta.autoSyncEnabled ? 'checked' : ''} />
                <span>Автообновление при заходе на сайт (раз в 6 ч.)</span>
              </label>
            </div>
          </div>
        </div>

        <div class="admin-card">
          <div class="admin-card-head">
            <h2 class="admin-card-title">Редактор турнирной таблицы (${this.standingsDraft.length} клубов)</h2>
            <div class="admin-head-btns">
              <button type="button" id="btn-sort-standings-pts" class="btn-ghost admin-btn-xs">
                Сортировать по очкам
              </button>
              <button
                type="button"
                id="btn-save-standings"
                class="btn-primary admin-btn-sm"
                ${this.busyAction ? 'disabled' : ''}
              >
                <span>${this.busyAction === 'standings' ? 'Сохранение...' : 'Сохранить таблицу'}</span>
              </button>
            </div>
          </div>

          <div class="admin-form-row-2 admin-standings-meta-inputs">
            <label class="admin-field">
              <span>Подпись сезона</span>
              <input type="text" id="input-standings-season" class="admin-input" value="${esc(meta.seasonLabel)}" />
            </label>
            <label class="admin-field">
              <span>Подпись тура</span>
              <input type="text" id="input-standings-round" class="admin-input" value="${esc(meta.roundLabel)}" />
            </label>
          </div>

          <div class="standings-table-wrap admin-standings-wrap">
            <table class="admin-standings-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Команда</th>
                  <th>Город</th>
                  <th>И</th>
                  <th>В</th>
                  <th>Н</th>
                  <th>П</th>
                  <th>З</th>
                  <th>Пр</th>
                  <th>О</th>
                  <th>Зона</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  /* ============================================================
     TAB 5: МАГАЗИН 3D (ФОРМА + ЗАЯВКИ + ИНФО ФАН-ШОПА)
     ============================================================ */
  private renderStoreTab(): string {
    const subNav = `
      <div class="admin-subtabs">
        <button type="button" class="mc-seg-btn${this.storeSubTab === 'kits' ? ' is-active' : ''}" data-store-subtab="kits">
          Каталог 3D-формы (${this.store.storeKits.length})
        </button>
        <button type="button" class="mc-seg-btn${this.storeSubTab === 'orders' ? ' is-active' : ''}" data-store-subtab="orders">
          Заявки болельщиков (${this.store.storeOrders.length})
        </button>
        <button type="button" class="mc-seg-btn${this.storeSubTab === 'shopInfo' ? ' is-active' : ''}" data-store-subtab="shopInfo">
          Адрес и график фан-шопа
        </button>
      </div>
    `;

    if (this.storeSubTab === 'orders') {
      const ordersHtml =
        this.store.storeOrders.length === 0
          ? `<p class="admin-muted">Пока нет сохранённых заявок из магазина. Когда болельщик оформит резерв с контактами, заявка появится здесь.</p>`
          : this.store.storeOrders
              .map((o) => {
                const itemsText = o.items
                  .map((i) => `${i.name} (${i.size}) × ${i.qty}`)
                  .join('; ');
                const delKey = `order:${o.id}`;
                return `
                  <div class="admin-order-row">
                    <div class="admin-order-main">
                      <div class="admin-item-title">
                        <span class="mono-accent">${esc(o.orderCode)}</span>
                        · <strong>${o.totalByn.toFixed(2)} BYN</strong>
                        · <span class="admin-order-status is-${o.status}">${ORDER_STATUS_LABELS[o.status]}</span>
                      </div>
                      <div class="admin-item-sub">
                        Клиент: <strong>${esc(o.customerName)}</strong> · Контакт: <strong>${esc(o.customerContact)}</strong>
                        · Выдача: ${o.pickupPoint === 'fanshop' ? 'Фан-шоп' : 'Стадион «Юность»'}
                      </div>
                      <div class="admin-order-items">${esc(itemsText)}</div>
                    </div>
                    <div class="admin-order-actions">
                      <select class="admin-input admin-order-select" data-order-status-id="${esc(o.id)}">
                        ${(['new', 'confirmed', 'completed', 'cancelled'] as OrderStatus[])
                          .map(
                            (st) =>
                              `<option value="${st}" ${o.status === st ? 'selected' : ''}>${ORDER_STATUS_LABELS[st]}</option>`
                          )
                          .join('')}
                      </select>
                      ${
                        this.pendingDeleteKey === delKey
                          ? `<button type="button" class="btn-danger admin-btn-xs" data-confirm-delete-order="${esc(o.id)}">Удалить</button>`
                          : `<button type="button" class="btn-ghost admin-btn-xs is-danger-text" data-ask-delete="${delKey}">✕</button>`
                      }
                    </div>
                  </div>`;
              })
              .join('');

      return `
        <div class="admin-stack">
          ${subNav}
          <div class="admin-card">
            <div class="admin-card-head">
              <h2 class="admin-card-title">Заявки на экипировку</h2>
              <button type="button" id="btn-refresh-orders" class="btn-ghost admin-btn-xs">Обновить список</button>
            </div>
            <div class="admin-item-list">${ordersHtml}</div>
          </div>
        </div>
      `;
    }

    if (this.storeSubTab === 'shopInfo') {
      const info = this.store.shopInfo;
      return `
        <div class="admin-stack">
          ${subNav}
          <div class="admin-card">
            <div class="admin-card-head">
              <h2 class="admin-card-title">Информация клубного фан-шопа</h2>
            </div>
            <form id="form-admin-shopinfo" class="admin-form">
              <label class="admin-field">
                <span>Адрес фан-шопа</span>
                <input type="text" name="address" class="admin-input" value="${esc(info.address)}" required />
              </label>
              <label class="admin-field">
                <span>График работы</span>
                <input type="text" name="schedule" class="admin-input" value="${esc(info.schedule)}" required />
              </label>
              <label class="admin-field">
                <span>Точка продаж в дни матчей</span>
                <input type="text" name="matchdayPoint" class="admin-input" value="${esc(info.matchdayPoint)}" required />
              </label>
              <label class="admin-field">
                <span>Технический партнёр экипировки</span>
                <input type="text" name="brandPartner" class="admin-input" value="${esc(info.brandPartner)}" required />
              </label>
              <div class="admin-form-actions">
                <button type="submit" class="btn-primary" ${this.busyAction ? 'disabled' : ''}>
                  <span>Сохранить инфо фан-шопа</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      `;
    }

    // Default sub-tab: 3D Kits catalog
    const editing = this.editingKitId
      ? this.store.storeKits.find((k) => k.id === this.editingKitId) ?? null
      : null;
    const previewSrc = this.pendingKitPhoto || editing?.imageSrc || '';
    const orderIdx = editing
      ? Math.max(0, this.store.storeKits.findIndex((k) => k.id === editing.id))
      : this.store.storeKits.length;

    const listHtml = this.store.storeKits
      .map((k) => {
        const delKey = `kit:${k.id}`;
        return `
          <div class="admin-item-row${this.editingKitId === k.id ? ' is-editing' : ''}">
            <div class="admin-item-thumb admin-thumb-kit">
              <img src="${esc(k.imageSrc)}" alt="${esc(k.shortName)}" referrerpolicy="no-referrer" />
            </div>
            <div class="admin-item-info">
              <div class="admin-item-title">
                <span class="mono-accent">${esc(k.indexLabel)}</span> · ${esc(k.name)}
              </div>
              <div class="admin-item-sub">
                <strong class="mono-accent">${k.priceByn.toFixed(2)} BYN</strong>
                · Арт. ${esc(k.sku)}
                · ${k.inStock === false ? 'Под заказ' : 'В наличии'}
              </div>
            </div>
            <div class="admin-item-actions">
              <button type="button" class="btn-ghost admin-btn-xs" data-edit-kit="${esc(k.id)}">Изменить</button>
              ${
                this.pendingDeleteKey === delKey
                  ? `<button type="button" class="btn-danger admin-btn-xs" data-confirm-delete-kit="${esc(k.id)}">Подтвердить</button>
                     <button type="button" class="btn-ghost admin-btn-xs" data-cancel-delete="1">Отмена</button>`
                  : `<button type="button" class="btn-ghost admin-btn-xs is-danger-text" data-ask-delete="${delKey}">Удалить</button>`
              }
            </div>
          </div>`;
      })
      .join('');

    const specsText = (editing?.specs ?? [
      {label: 'Комплектация', value: 'Игровая майка'},
      {label: 'Ткань', value: '100% полиэстер Micro-Mesh'},
      {label: 'Бренд', value: 'Joma · оригинал'},
    ])
      .map((s) => `${s.label}: ${s.value}`)
      .join('\n');

    return `
      <div class="admin-stack">
        ${subNav}
        <div class="admin-split-grid">
          <div class="admin-card">
            <div class="admin-card-head">
              <h2 class="admin-card-title">Позиции на 3D-кольце (${this.store.storeKits.length})</h2>
              <button type="button" class="btn-secondary admin-btn-xs" data-new-kit="1">+ Новая форма</button>
            </div>
            <div class="admin-item-list">${listHtml}</div>
          </div>

          <div class="admin-card">
            <div class="admin-card-head">
              <h2 class="admin-card-title">${editing ? `Редактирование: ${esc(editing.shortName)}` : 'Добавить форму в 3D-магазин'}</h2>
            </div>

            <form id="form-admin-kit" class="admin-form">
              <div class="admin-upload-row">
                <div class="admin-photo-preview admin-preview-kit">
                  ${
                    previewSrc
                      ? `<img src="${esc(previewSrc)}" alt="Превью 3D-формы" referrerpolicy="no-referrer" />`
                      : `<span class="admin-photo-empty">PNG без фона</span>`
                  }
                </div>
                <div class="admin-upload-controls">
                  <label class="admin-field-label">PNG-изображение формы (сохраняет прозрачность для 3D-кольца)</label>
                  <label class="admin-file-btn">
                    <input type="file" id="input-kit-photo-file" accept="image/png,image/webp,image/jpeg" hidden />
                    <span>Загрузить PNG формы</span>
                  </label>
                  <input type="text" name="imageSrc" class="admin-input" value="${esc(previewSrc)}" placeholder="/assets/kits/..." required />
                </div>
              </div>

              <div class="admin-form-row-2">
                <label class="admin-field">
                  <span>Полное название</span>
                  <input type="text" name="name" class="admin-input" value="${esc(editing?.name ?? '')}" required />
                </label>
                <label class="admin-field">
                  <span>Короткое название (для миниатюры)</span>
                  <input type="text" name="shortName" class="admin-input" value="${esc(editing?.shortName ?? '')}" required />
                </label>
              </div>

              <div class="admin-form-row-3">
                <label class="admin-field">
                  <span>Цена (BYN)</span>
                  <input type="number" name="priceByn" class="admin-input mono-accent" step="0.5" min="1" max="10000" value="${editing?.priceByn ?? 55}" required />
                </label>
                <label class="admin-field">
                  <span>Артикул (SKU)</span>
                  <input type="text" name="sku" class="admin-input mono-accent" value="${esc(editing?.sku ?? 'SLV-JM-300')}" required />
                </label>
                <label class="admin-field">
                  <span>Тип</span>
                  <select name="type" class="admin-input">
                    <option value="kit" ${editing?.type === 'kit' ? 'selected' : ''}>Комплект (майка + шорты)</option>
                    <option value="jersey" ${editing?.type !== 'kit' ? 'selected' : ''}>Игровая футболка</option>
                  </select>
                </label>
              </div>

              <div class="admin-form-row-3">
                <label class="admin-field">
                  <span>Коллекция</span>
                  <input type="text" name="collection" class="admin-input" value="${esc(editing?.collection ?? 'Официальная линия ФК «Славия-Мозырь»')}" required />
                </label>
                <label class="admin-field">
                  <span>Цвет</span>
                  <input type="text" name="colorLabel" class="admin-input" value="${esc(editing?.colorLabel ?? 'Красный / чёрный')}" required />
                </label>
                <label class="admin-field">
                  <span>Бейдж</span>
                  <input type="text" name="badge" class="admin-input" value="${esc(editing?.badge ?? 'Новинка')}" />
                </label>
              </div>

              <div class="admin-form-row-3">
                <label class="admin-field">
                  <span>Размеры (через запятую)</span>
                  <input type="text" name="sizes" class="admin-input mono-accent" value="${esc((editing?.sizes ?? ['XS', 'S', 'M', 'L', 'XL', 'XXL']).join(', '))}" required />
                </label>
                <label class="admin-field">
                  <span>Порядок в кольце</span>
                  <input type="number" name="sortOrder" class="admin-input" min="0" max="999" value="${orderIdx}" />
                </label>
                <label class="admin-checkbox-field admin-checkbox-inline">
                  <input type="checkbox" name="inStock" ${editing?.inStock !== false ? 'checked' : ''} />
                  <span>В наличии</span>
                </label>
              </div>

              <label class="admin-field">
                <span>Описание товара</span>
                <textarea name="description" class="admin-textarea" rows="3" required>${esc(editing?.description ?? '')}</textarea>
              </label>

              <label class="admin-field">
                <span>Характеристики (формат «Название: Значение», по одной на строку)</span>
                <textarea name="specs" class="admin-textarea" rows="4">${esc(specsText)}</textarea>
              </label>

              <div class="admin-form-actions">
                <button type="submit" class="btn-primary" ${this.busyAction ? 'disabled' : ''}>
                  <span>${this.busyAction === 'kit' ? 'Сохранение...' : editing ? 'Обновить форму в 3D' : 'Добавить в 3D-магазин'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    `;
  }

  /* ============================================================
     TAB 6: ПАРТНЁРЫ И СПОНСОРЫ
     ============================================================ */
  private renderPartnersTab(): string {
    const editing = this.editingPartnerId
      ? this.store.partners.find((p) => p.id === this.editingPartnerId) ?? null
      : null;
    const orderIdx = editing
      ? Math.max(0, this.store.partners.findIndex((p) => p.id === editing.id))
      : this.store.partners.length;

    const listHtml = this.store.partners
      .map((p) => {
        const delKey = `partner:${p.id}`;
        return `
          <div class="admin-item-row${this.editingPartnerId === p.id ? ' is-editing' : ''}">
            <div class="admin-partner-mark">${esc(p.shortMark)}</div>
            <div class="admin-item-info">
              <div class="admin-item-title">${esc(p.name)}</div>
              <div class="admin-item-sub">${esc(p.tierLabel)} · ${esc(p.websiteLabel)}</div>
            </div>
            <div class="admin-item-actions">
              <button type="button" class="btn-ghost admin-btn-xs" data-edit-partner="${esc(p.id)}">Изменить</button>
              ${
                this.pendingDeleteKey === delKey
                  ? `<button type="button" class="btn-danger admin-btn-xs" data-confirm-delete-partner="${esc(p.id)}">Подтвердить</button>
                     <button type="button" class="btn-ghost admin-btn-xs" data-cancel-delete="1">Отмена</button>`
                  : `<button type="button" class="btn-ghost admin-btn-xs is-danger-text" data-ask-delete="${delKey}">Удалить</button>`
              }
            </div>
          </div>`;
      })
      .join('');

    return `
      <div class="admin-split-grid">
        <div class="admin-card">
          <div class="admin-card-head">
            <h2 class="admin-card-title">Партнёры клуба (${this.store.partners.length})</h2>
            <button type="button" class="btn-secondary admin-btn-xs" data-new-partner="1">+ Новый партнёр</button>
          </div>
          <div class="admin-item-list">${listHtml}</div>
        </div>

        <div class="admin-card">
          <div class="admin-card-head">
            <h2 class="admin-card-title">${editing ? 'Редактирование партнёра' : 'Добавить партнёра'}</h2>
          </div>
          <form id="form-admin-partner" class="admin-form">
            <div class="admin-form-row-2">
              <label class="admin-field">
                <span>Название организации</span>
                <input type="text" name="name" class="admin-input" value="${esc(editing?.name ?? '')}" required />
              </label>
              <label class="admin-field">
                <span>Короткий знак / монограмма</span>
                <input type="text" name="shortMark" class="admin-input" maxlength="24" value="${esc(editing?.shortMark ?? '')}" required />
              </label>
            </div>

            <div class="admin-form-row-3">
              <label class="admin-field">
                <span>Уровень</span>
                <select name="tier" class="admin-input">
                  <option value="general" ${editing?.tier === 'general' ? 'selected' : ''}>Генеральный партнёр</option>
                  <option value="official" ${editing?.tier === 'official' || !editing ? 'selected' : ''}>Официальный партнёр</option>
                  <option value="league" ${editing?.tier === 'league' ? 'selected' : ''}>Турнирная экосистема</option>
                </select>
              </label>
              <label class="admin-field">
                <span>Город / Регион</span>
                <input type="text" name="city" class="admin-input" value="${esc(editing?.city ?? 'Мозырь, Республика Беларусь')}" required />
              </label>
              <label class="admin-field">
                <span>Акцент карточки</span>
                <select name="accent" class="admin-input">
                  <option value="gold" ${editing?.accent === 'gold' ? 'selected' : ''}>Золото</option>
                  <option value="crimson" ${editing?.accent === 'crimson' || !editing ? 'selected' : ''}>Красный</option>
                  <option value="copper" ${editing?.accent === 'copper' ? 'selected' : ''}>Медь</option>
                </select>
              </label>
            </div>

            <div class="admin-form-row-3">
              <label class="admin-field">
                <span>Отрасль</span>
                <input type="text" name="sector" class="admin-input" value="${esc(editing?.sector ?? '')}" required />
              </label>
              <label class="admin-field">
                <span>Подпись сайта</span>
                <input type="text" name="websiteLabel" class="admin-input" placeholder="company.by" value="${esc(editing?.websiteLabel ?? '')}" required />
              </label>
              <label class="admin-field">
                <span>URL сайта (https://...)</span>
                <input type="url" name="websiteUrl" class="admin-input" placeholder="https://company.by" value="${esc(editing?.websiteUrl ?? 'https://')}" required />
              </label>
            </div>

            <label class="admin-field">
              <span>Описание компании</span>
              <textarea name="description" class="admin-textarea" rows="3" required>${esc(editing?.description ?? '')}</textarea>
            </label>

            <div class="admin-form-row-2">
              <label class="admin-field">
                <span>Вклад в развитие клуба</span>
                <textarea name="contribution" class="admin-textarea" rows="2" required>${esc(editing?.contribution ?? '')}</textarea>
              </label>
              <label class="admin-field">
                <span>Порядок отображения</span>
                <input type="number" name="sortOrder" class="admin-input" min="0" max="999" value="${orderIdx}" />
              </label>
            </div>

            <div class="admin-form-actions">
              <button type="submit" class="btn-primary" ${this.busyAction ? 'disabled' : ''}>
                <span>${this.busyAction === 'partner' ? 'Сохранение...' : editing ? 'Сохранить партнёра' : 'Добавить партнёра'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  /* ============================================================
     TAB 7: КЛУБ, СОЦСЕТИ И АДМИНИСТРАТОРЫ (ПЕРЕДАЧА ПОКУПАТЕЛЮ)
     ============================================================ */
  private renderSettingsTab(): string {
    const contacts = this.store.clubContacts;
    const socialsHtml = this.store.socials
      .map(
        (s) => `
        <label class="admin-field">
          <span>${esc(s.label)}</span>
          <input type="url" name="social_${esc(s.id)}" class="admin-input" value="${esc(s.url)}" required />
        </label>`
      )
      .join('');

    const adminsHtml = this.store.admins
      .map(
        (a) => `
        <div class="admin-item-row">
          <div class="admin-item-info">
            <div class="admin-item-title">${esc(a.displayName)} · <span class="mono-accent">${esc(a.email)}</span></div>
            <div class="admin-item-sub">UID: ${esc(a.uid)}</div>
          </div>
          <div class="admin-item-actions">
            ${
              a.uid !== this.store.currentUser?.uid
                ? `<button type="button" class="btn-ghost admin-btn-xs is-danger-text" data-remove-admin="${esc(a.uid)}">Удалить</button>`
                : `<span class="admin-badge-gold">Вы</span>`
            }
          </div>
        </div>`
      )
      .join('');

    return `
      <div class="admin-stack">
        <div class="admin-split-grid">
          <div class="admin-card">
            <div class="admin-card-head">
              <h2 class="admin-card-title">Социальные сети клуба</h2>
            </div>
            <form id="form-admin-socials" class="admin-form">
              <div class="admin-form-row-2">${socialsHtml}</div>
              <div class="admin-form-actions">
                <button type="submit" class="btn-primary" ${this.busyAction ? 'disabled' : ''}>
                  <span>Сохранить соцсети</span>
                </button>
              </div>
            </form>
          </div>

          <div class="admin-card">
            <div class="admin-card-head">
              <h2 class="admin-card-title">Контакты и подвал сайта</h2>
            </div>
            <form id="form-admin-contacts" class="admin-form">
              <label class="admin-field">
                <span>Название домашней арены</span>
                <input type="text" name="stadiumName" class="admin-input" value="${esc(contacts.stadiumName)}" required />
              </label>
              <label class="admin-field">
                <span>Адрес стадиона</span>
                <input type="text" name="stadiumAddress" class="admin-input" value="${esc(contacts.stadiumAddress)}" required />
              </label>
              <label class="admin-field">
                <span>Вместимость</span>
                <input type="text" name="capacity" class="admin-input" value="${esc(contacts.capacity)}" required />
              </label>
              <label class="admin-field">
                <span>Подпись в подвале (Footer)</span>
                <input type="text" name="footerSub" class="admin-input" value="${esc(contacts.footerSub)}" required />
              </label>
              <div class="admin-form-actions">
                <button type="submit" class="btn-primary" ${this.busyAction ? 'disabled' : ''}>
                  <span>Сохранить контакты</span>
                </button>
              </div>
            </form>
          </div>
        </div>

        <div class="admin-card">
          <div class="admin-card-head">
            <h2 class="admin-card-title">Администраторы портала (передача сайта покупателю)</h2>
          </div>
          <p class="admin-muted">
            Главный владелец системы: <strong class="mono-accent">${esc(BOOTSTRAPPED_ADMIN_EMAIL)}</strong>.
            Вы можете выдать права администратора новому владельцу сайта или сотрудникам пресс-службы:
            пусть человек откроет страницу <code>#/admin</code>, войдёт через Google и передаст вам свой UID.
          </p>

          <div class="admin-uid-box">
            <span class="admin-uid-label">Ваш текущий UID:</span>
            <code class="mono-accent">${esc(this.store.currentUser?.uid)}</code>
            <button type="button" class="btn-ghost admin-btn-xs" data-copy-text="${esc(this.store.currentUser?.uid)}">Копировать</button>
          </div>

          <div class="admin-item-list">
            ${adminsHtml || '<p class="admin-muted">Дополнительные администраторы пока не добавлены.</p>'}
          </div>

          <form id="form-admin-add-user" class="admin-form admin-add-admin-form">
            <div class="admin-form-row-3">
              <label class="admin-field">
                <span>Firebase UID нового админа</span>
                <input type="text" name="uid" class="admin-input mono-accent" placeholder="Например: aB3xY9..." required />
              </label>
              <label class="admin-field">
                <span>Email (Google)</span>
                <input type="email" name="email" class="admin-input" placeholder="manager@club.by" required />
              </label>
              <label class="admin-field">
                <span>Имя / Должность</span>
                <input type="text" name="displayName" class="admin-input" placeholder="Пресс-служба клуба" required />
              </label>
            </div>
            <div class="admin-form-actions">
              <button type="submit" class="btn-secondary" ${this.busyAction ? 'disabled' : ''}>
                <span>Выдать доступ администратора</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  /* ============================================================
     DELEGATED EVENTS & FORM SUBMISSIONS
     ============================================================ */
  private bindHostEvents(): void {
    if (!this.host) return;

    this.host.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      if (target.closest('[data-dismiss-notice]')) {
        this.notice = null;
        this.render();
        return;
      }

      if (target.closest('#btn-admin-google-login')) {
        void this.handleLogin();
        return;
      }

      if (target.closest('#btn-admin-logout')) {
        void signOutUser().then(() => {
          this.notice = null;
          this.render();
        });
        return;
      }

      if (target.closest('#btn-admin-seed')) {
        void this.handleSeedDatabase();
        return;
      }

      const copyBtn = target.closest<HTMLElement>('[data-copy-text]');
      if (copyBtn?.dataset.copyText) {
        void navigator.clipboard?.writeText(copyBtn.dataset.copyText);
        this.setNotice('info', 'UID скопирован в буфер обмена.');
        return;
      }

      const tabBtn = target.closest<HTMLButtonElement>('[data-admin-tab]');
      if (tabBtn?.dataset.adminTab) {
        this.activeTab = tabBtn.dataset.adminTab as AdminTab;
        this.pendingDeleteKey = null;
        if (this.activeTab === 'standings') {
          this.standingsDraft = this.store.standings.map((r) => ({...r}));
        }
        this.render();
        return;
      }

      const subTabBtn = target.closest<HTMLButtonElement>('[data-store-subtab]');
      if (subTabBtn?.dataset.storeSubtab) {
        this.storeSubTab = subTabBtn.dataset.storeSubtab as StoreSubTab;
        this.pendingDeleteKey = null;
        this.render();
        return;
      }

      if (target.closest('[data-cancel-delete]')) {
        this.pendingDeleteKey = null;
        this.render();
        return;
      }

      const askDelBtn = target.closest<HTMLElement>('[data-ask-delete]');
      if (askDelBtn?.dataset.askDelete) {
        this.pendingDeleteKey = askDelBtn.dataset.askDelete;
        this.render();
        return;
      }

      // Players actions
      if (target.closest('[data-new-player]')) {
        this.editingPlayerId = null;
        this.pendingPlayerPhoto = '';
        this.render();
        return;
      }
      const editPlayerBtn = target.closest<HTMLElement>('[data-edit-player]');
      if (editPlayerBtn?.dataset.editPlayer) {
        this.editingPlayerId = editPlayerBtn.dataset.editPlayer;
        this.pendingPlayerPhoto = '';
        this.render();
        return;
      }
      const delPlayerBtn = target.closest<HTMLElement>('[data-confirm-delete-player]');
      if (delPlayerBtn?.dataset.confirmDeletePlayer) {
        void this.runAction('deletePlayer', async () => {
          await this.store.deletePlayer(delPlayerBtn.dataset.confirmDeletePlayer!);
          if (this.editingPlayerId === delPlayerBtn.dataset.confirmDeletePlayer) {
            this.editingPlayerId = null;
          }
          this.pendingDeleteKey = null;
          this.setNotice('ok', 'Игрок удалён из состава.');
        });
        return;
      }

      // News actions
      if (target.closest('[data-new-news]')) {
        this.editingNewsId = null;
        this.pendingNewsPhoto = '';
        this.render();
        return;
      }
      if (target.closest('[data-clear-news-photo]')) {
        this.pendingNewsPhoto = '__CLEARED__';
        this.render();
        return;
      }
      const editNewsBtn = target.closest<HTMLElement>('[data-edit-news]');
      if (editNewsBtn?.dataset.editNews) {
        this.editingNewsId = editNewsBtn.dataset.editNews;
        this.pendingNewsPhoto = '';
        this.render();
        return;
      }
      const delNewsBtn = target.closest<HTMLElement>('[data-confirm-delete-news]');
      if (delNewsBtn?.dataset.confirmDeleteNews) {
        void this.runAction('deleteNews', async () => {
          await this.store.deleteNewsArticle(delNewsBtn.dataset.confirmDeleteNews!);
          if (this.editingNewsId === delNewsBtn.dataset.confirmDeleteNews) {
            this.editingNewsId = null;
          }
          this.pendingDeleteKey = null;
          this.setNotice('ok', 'Новость удалена.');
        });
        return;
      }

      // Fixtures actions
      if (target.closest('[data-new-fixture]')) {
        this.editingFixtureId = null;
        this.render();
        return;
      }
      const editFixBtn = target.closest<HTMLElement>('[data-edit-fixture]');
      if (editFixBtn?.dataset.editFixture) {
        this.editingFixtureId = editFixBtn.dataset.editFixture;
        this.render();
        return;
      }
      const delFixBtn = target.closest<HTMLElement>('[data-confirm-delete-fixture]');
      if (delFixBtn?.dataset.confirmDeleteFixture) {
        void this.runAction('deleteFixture', async () => {
          await this.store.deleteFixture(delFixBtn.dataset.confirmDeleteFixture!);
          if (this.editingFixtureId === delFixBtn.dataset.confirmDeleteFixture) {
            this.editingFixtureId = null;
          }
          this.pendingDeleteKey = null;
          this.setNotice('ok', 'Матч удалён из календаря.');
        });
        return;
      }

      // Match center online sync & Standings actions
      if (target.closest('#btn-sync-matchcenter-online')) {
        void this.handleOnlineMatchCenterSync();
        return;
      }
      if (target.closest('#btn-sync-standings-google')) {
        void this.handleGoogleStandingsSync();
        return;
      }
      if (target.closest('#btn-sort-standings-pts')) {
        this.standingsDraft.sort((a, b) => {
          if (b.points !== a.points) return b.points - a.points;
          return b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst);
        });
        this.standingsDraft.forEach((r, i) => {
          r.position = i + 1;
        });
        this.render();
        return;
      }
      if (target.closest('#btn-save-standings')) {
        void this.handleSaveStandings();
        return;
      }

      // Store Kits & Orders actions
      if (target.closest('[data-new-kit]')) {
        this.editingKitId = null;
        this.pendingKitPhoto = '';
        this.render();
        return;
      }
      const editKitBtn = target.closest<HTMLElement>('[data-edit-kit]');
      if (editKitBtn?.dataset.editKit) {
        this.editingKitId = editKitBtn.dataset.editKit;
        this.pendingKitPhoto = '';
        this.render();
        return;
      }
      const delKitBtn = target.closest<HTMLElement>('[data-confirm-delete-kit]');
      if (delKitBtn?.dataset.confirmDeleteKit) {
        void this.runAction('deleteKit', async () => {
          await this.store.deleteStoreKit(delKitBtn.dataset.confirmDeleteKit!);
          if (this.editingKitId === delKitBtn.dataset.confirmDeleteKit) {
            this.editingKitId = null;
          }
          this.pendingDeleteKey = null;
          this.setNotice('ok', 'Позиция удалена из 3D-магазина.');
        });
        return;
      }
      if (target.closest('#btn-refresh-orders')) {
        void this.store.loadAdminOrders().then(() => {
          this.setNotice('info', 'Список заявок обновлён.');
        });
        return;
      }
      const delOrderBtn = target.closest<HTMLElement>('[data-confirm-delete-order]');
      if (delOrderBtn?.dataset.confirmDeleteOrder) {
        void this.runAction('deleteOrder', async () => {
          await this.store.deleteOrder(delOrderBtn.dataset.confirmDeleteOrder!);
          this.pendingDeleteKey = null;
          this.setNotice('ok', 'Заявка удалена.');
        });
        return;
      }

      // Partners actions
      if (target.closest('[data-new-partner]')) {
        this.editingPartnerId = null;
        this.render();
        return;
      }
      const editPartnerBtn = target.closest<HTMLElement>('[data-edit-partner]');
      if (editPartnerBtn?.dataset.editPartner) {
        this.editingPartnerId = editPartnerBtn.dataset.editPartner;
        this.render();
        return;
      }
      const delPartnerBtn = target.closest<HTMLElement>('[data-confirm-delete-partner]');
      if (delPartnerBtn?.dataset.confirmDeletePartner) {
        void this.runAction('deletePartner', async () => {
          await this.store.deletePartner(delPartnerBtn.dataset.confirmDeletePartner!);
          if (this.editingPartnerId === delPartnerBtn.dataset.confirmDeletePartner) {
            this.editingPartnerId = null;
          }
          this.pendingDeleteKey = null;
          this.setNotice('ok', 'Партнёр удалён.');
        });
        return;
      }

      // Admin user removal
      const remAdminBtn = target.closest<HTMLElement>('[data-remove-admin]');
      if (remAdminBtn?.dataset.removeAdmin) {
        void this.runAction('removeAdmin', async () => {
          await this.store.removeAdminUser(remAdminBtn.dataset.removeAdmin!);
          this.setNotice('ok', 'Права администратора отозваны.');
        });
      }
    });

    // File uploads, standings edits, and order status dropdowns
    this.host.addEventListener('change', (e) => {
      const target = e.target as HTMLInputElement | HTMLSelectElement | null;
      if (!target) return;

      if (target.id === 'input-player-photo-file' && target instanceof HTMLInputElement && target.files?.[0]) {
        void this.handleImageFileSelect(target.files[0], 'portrait');
        return;
      }
      if (target.id === 'input-news-photo-file' && target instanceof HTMLInputElement && target.files?.[0]) {
        void this.handleImageFileSelect(target.files[0], 'news');
        return;
      }
      if (target.id === 'input-kit-photo-file' && target instanceof HTMLInputElement && target.files?.[0]) {
        void this.handleImageFileSelect(target.files[0], 'kit-png');
        return;
      }

      if (
        (target.id === 'chk-standings-autosync' ||
          target.id === 'chk-matchcenter-autosync') &&
        target instanceof HTMLInputElement
      ) {
        this.store.standingsMeta = {
          ...this.store.standingsMeta,
          autoSyncEnabled: target.checked,
        };
        void this.handleSaveStandings();
        return;
      }

      if (target.dataset.orderStatusId && target instanceof HTMLSelectElement) {
        const orderId = target.dataset.orderStatusId;
        const status = target.value as OrderStatus;
        void this.runAction('orderStatus', async () => {
          await this.store.updateOrderStatus(orderId, status);
          this.setNotice('ok', `Статус заявки обновлён: ${ORDER_STATUS_LABELS[status]}.`);
        });
        return;
      }

      if (target.dataset.stIdx !== undefined && target.dataset.stField) {
        const idx = Number(target.dataset.stIdx);
        const field = target.dataset.stField as keyof LeagueStandingRow;
        const row = this.standingsDraft[idx];
        if (!row) return;
        if (
          field === 'position' ||
          field === 'played' ||
          field === 'won' ||
          field === 'drawn' ||
          field === 'lost' ||
          field === 'goalsFor' ||
          field === 'goalsAgainst' ||
          field === 'points'
        ) {
          row[field] = Number(target.value) || 0;
        } else if (field === 'zone') {
          row.zone = target.value as StandingZone;
        } else if (field === 'team' || field === 'city') {
          row[field] = target.value;
        }
      }
    });

    // Form submissions
    this.host.addEventListener('submit', (e) => {
      const form = e.target as HTMLFormElement | null;
      if (!form) return;
      e.preventDefault();

      if (form.id === 'form-admin-player') {
        void this.handleSubmitPlayer(form);
      } else if (form.id === 'form-admin-news') {
        void this.handleSubmitNews(form);
      } else if (form.id === 'form-admin-nextmatch') {
        void this.handleSubmitNextMatch(form);
      } else if (form.id === 'form-admin-fixture') {
        void this.handleSubmitFixture(form);
      } else if (form.id === 'form-admin-kit') {
        void this.handleSubmitKit(form);
      } else if (form.id === 'form-admin-shopinfo') {
        void this.handleSubmitShopInfo(form);
      } else if (form.id === 'form-admin-partner') {
        void this.handleSubmitPartner(form);
      } else if (form.id === 'form-admin-socials') {
        void this.handleSubmitSocials(form);
      } else if (form.id === 'form-admin-contacts') {
        void this.handleSubmitContacts(form);
      } else if (form.id === 'form-admin-add-user') {
        void this.handleSubmitAddAdmin(form);
      }
    });
  }

  private async runAction(
    key: string,
    fn: () => Promise<void>
  ): Promise<void> {
    if (this.busyAction) return;
    this.busyAction = key;
    this.render();
    try {
      await fn();
    } catch (error) {
      this.setNotice('err', this.parseErrorMessage(error));
    } finally {
      this.busyAction = null;
      this.render();
    }
  }

  private async handleLogin(): Promise<void> {
    try {
      await signInWithGoogle();
      this.notice = null;
      this.unauthorizedDomainHost = null;
    } catch (error) {
      const code = (error as {code?: string})?.code ?? '';
      const msg = error instanceof Error ? error.message : String(error);
      if (
        code === 'auth/unauthorized-domain' ||
        msg.includes('auth/unauthorized-domain')
      ) {
        this.unauthorizedDomainHost =
          window.location.hostname || window.location.origin || 'unknown';
      } else {
        this.unauthorizedDomainHost = null;
      }
      this.setNotice('err', this.parseErrorMessage(error));
    }
  }

  private async handleSeedDatabase(): Promise<void> {
    await this.runAction('seed', async () => {
      await this.store.seedDefaultDataToFirestore();
      this.setNotice(
        'ok',
        'Все разделы портала (игроки, новости, матч-центр, таблица, 3D-магазин, партнёры, соцсети) сохранены в облачной базе Firestore.'
      );
    });
  }

  private async handleImageFileSelect(
    file: File,
    mode: 'portrait' | 'news' | 'kit-png'
  ): Promise<void> {
    try {
      const dataUrl = await processImageFileForUpload(file, mode);
      if (mode === 'portrait') {
        this.pendingPlayerPhoto = dataUrl;
      } else if (mode === 'news') {
        this.pendingNewsPhoto = dataUrl;
      } else {
        this.pendingKitPhoto = dataUrl;
      }
      this.setNotice(
        'info',
        `Изображение оптимизировано (${Math.round(dataUrl.length / 1024)} КБ). Нажмите «Сохранить», чтобы опубликовать на сайте.`
      );
    } catch (error) {
      this.setNotice('err', this.parseErrorMessage(error));
    }
  }

  private async handleSubmitPlayer(form: HTMLFormElement): Promise<void> {
    const fd = new FormData(form);
    const firstName = String(fd.get('firstName') ?? '').trim();
    const lastName = String(fd.get('lastName') ?? '').trim();
    const fullName = `${firstName} ${lastName}`.trim();
    const number = String(fd.get('number') ?? '00').trim();
    const role = String(fd.get('role') ?? 'Полузащитник').trim();
    const birthDate = String(fd.get('birthDate') ?? '').trim();
    const jerseyLabel =
      String(fd.get('jerseyLabel') ?? '').trim() || lastName.toUpperCase();
    const accentHue = String(fd.get('accentHue') ?? '#d91e2a').trim();
    const photoSrc =
      this.pendingPlayerPhoto || String(fd.get('photoSrc') ?? '').trim();
    const sortOrder = Number(fd.get('sortOrder') ?? this.store.players.length);

    if (!photoSrc) {
      this.setNotice('err', 'Загрузите фото игрока или укажите ссылку.');
      return;
    }

    const id = this.editingPlayerId ?? slugifyId(lastName || fullName, 'pl');
    const player: PlayerData = buildPlayerFromFields({
      id,
      fullName,
      firstName,
      lastName,
      jerseyLabel,
      number,
      role,
      birthDate,
      accentHue,
      photoSrc,
      photoPosition: '50% 10%',
    });

    await this.runAction('player', async () => {
      await this.store.savePlayer(player, sortOrder);
      this.editingPlayerId = player.id;
      this.pendingPlayerPhoto = '';
      this.setNotice('ok', `Игрок «${player.fullName}» сохранён и обновлён в карусели.`);
    });
  }

  private async handleSubmitNews(form: HTMLFormElement): Promise<void> {
    const fd = new FormData(form);
    const title = String(fd.get('title') ?? '').trim();
    const date = String(fd.get('date') ?? '').trim();
    const isoDate = String(fd.get('isoDate') ?? '').trim();
    const category = (String(fd.get('category') ?? 'team') as NewsCategory) || 'team';
    const featured = fd.get('featured') === 'on';
    const lead = String(fd.get('lead') ?? '').trim();
    const paragraphs = String(fd.get('paragraphs') ?? '')
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const keyFactLabel = String(fd.get('keyFactLabel') ?? '').trim();
    const keyFactValue = String(fd.get('keyFactValue') ?? '').trim();
    const rawImg =
      this.pendingNewsPhoto === '__CLEARED__'
        ? ''
        : this.pendingNewsPhoto || String(fd.get('imageSrc') ?? '').trim();

    const id = this.editingNewsId ?? slugifyId(title, 'news');
    const article: NewsArticle = {
      id,
      date,
      isoDate,
      category,
      categoryLabel: CATEGORY_LABELS[category],
      title,
      lead,
      paragraphs: paragraphs.length > 0 ? paragraphs : [lead],
      featured,
      keyFact:
        keyFactLabel && keyFactValue
          ? {label: keyFactLabel, value: keyFactValue}
          : undefined,
      imageSrc: rawImg || undefined,
    };

    await this.runAction('news', async () => {
      await this.store.saveNewsArticle(article);
      this.editingNewsId = article.id;
      this.pendingNewsPhoto = '';
      this.setNotice('ok', 'Новость опубликована на сайте.');
    });
  }

  private async handleSubmitNextMatch(form: HTMLFormElement): Promise<void> {
    const fd = new FormData(form);
    const nextMatch = {
      tournament: String(fd.get('tournament') ?? '').trim(),
      round: String(fd.get('round') ?? '').trim(),
      kickoffIso: String(fd.get('kickoffIso') ?? '').trim(),
      dateLabel: String(fd.get('dateLabel') ?? '').trim(),
      timeLabel: String(fd.get('timeLabel') ?? '').trim(),
      venue: String(fd.get('venue') ?? '').trim(),
      venueAddress: this.store.nextMatch.venueAddress,
      homeTeam: String(fd.get('homeTeam') ?? '').trim(),
      homeCity: String(fd.get('homeCity') ?? '').trim(),
      homeMeta: String(fd.get('homeMeta') ?? '').trim(),
      homeForm: parseFormString(String(fd.get('homeForm') ?? 'W,W,L,W,L')),
      awayTeam: String(fd.get('awayTeam') ?? '').trim(),
      awayShort: String(fd.get('awayShort') ?? 'ГС').trim().slice(0, 6),
      awayCity: String(fd.get('awayCity') ?? '').trim(),
      awayMeta: String(fd.get('awayMeta') ?? '').trim(),
      awayForm: parseFormString(String(fd.get('awayForm') ?? 'W,D,W,W,L')),
      stadiumNote: String(fd.get('stadiumNote') ?? '').trim(),
    };

    await this.runAction('nextMatch', async () => {
      await this.store.saveNextMatch(nextMatch);
      this.setNotice('ok', 'Анонс ближайшего матча и таймер обновлены.');
    });
  }

  private async handleSubmitFixture(form: HTMLFormElement): Promise<void> {
    const fd = new FormData(form);
    const status = fd.get('status') === 'finished' ? 'finished' : 'upcoming';
    const homeTeam = String(fd.get('homeTeam') ?? '').trim();
    const awayTeam = String(fd.get('awayTeam') ?? '').trim();
    const id =
      this.editingFixtureId ?? slugifyId(`${homeTeam}-${awayTeam}`, 'fix');
    const kickoffIso = String(fd.get('kickoffIso') ?? '').trim();
    const outcomeRaw = String(fd.get('outcome') ?? '').trim();
    const sortOrder = this.editingFixtureId
      ? Math.max(
          0,
          this.store.fixtures.findIndex((f) => f.id === this.editingFixtureId)
        )
      : this.store.fixtures.length;

    const fixture: MatchFixture = {
      id,
      clubId: String(fd.get('clubId') ?? 'dinamo-brest').trim(),
      status,
      tournament: String(fd.get('tournament') ?? '').trim(),
      round: String(fd.get('round') ?? '').trim(),
      dateLabel: String(fd.get('dateLabel') ?? '').trim(),
      timeLabel: String(fd.get('timeLabel') ?? '').trim(),
      kickoffIso: kickoffIso || undefined,
      homeTeam,
      awayTeam,
      isHome: fd.get('isHome') !== 'false',
      venue: String(fd.get('venue') ?? '').trim(),
      homeScore:
        status === 'finished' ? Number(fd.get('homeScore') ?? 0) : undefined,
      awayScore:
        status === 'finished' ? Number(fd.get('awayScore') ?? 0) : undefined,
      outcome:
        status === 'finished' &&
        (outcomeRaw === 'win' || outcomeRaw === 'draw' || outcomeRaw === 'loss')
          ? outcomeRaw
          : undefined,
      summary: String(fd.get('summary') ?? '').trim(),
    };

    await this.runAction('fixture', async () => {
      await this.store.saveFixture(fixture, sortOrder);
      this.editingFixtureId = fixture.id;
      this.setNotice('ok', 'Календарь матчей обновлён.');
    });
  }

  private async handleOnlineMatchCenterSync(): Promise<void> {
    try {
      const result = await this.store.syncMatchCenterOnline(true);
      this.editingFixtureId = null;
      this.setNotice(
        'ok',
        `Матч-центр обновлён: загружено ${result.fixtures.length} игр, ближайший матч — ${result.nextMatch.homeTeam} — ${result.nextMatch.awayTeam} (${result.nextMatch.dateLabel}).`
      );
    } catch (error) {
      this.setNotice('err', this.parseErrorMessage(error));
    }
  }

  private async handleGoogleStandingsSync(): Promise<void> {
    try {
      const meta = await this.store.syncStandingsFromGoogle(true);
      this.standingsDraft = this.store.standings.map((r) => ({...r}));
      this.setNotice(
        'ok',
        `Турнирная таблица обновлена (${meta.seasonLabel}, ${meta.roundLabel}) и сохранена в облаке.`
      );
    } catch (error) {
      this.setNotice('err', this.parseErrorMessage(error));
    }
  }

  private async handleSaveStandings(): Promise<void> {
    const seasonInput = document.getElementById(
      'input-standings-season'
    ) as HTMLInputElement | null;
    const roundInput = document.getElementById(
      'input-standings-round'
    ) as HTMLInputElement | null;
    const autoChk = document.getElementById(
      'chk-standings-autosync'
    ) as HTMLInputElement | null;

    const nextMeta = {
      ...this.store.standingsMeta,
      seasonLabel: seasonInput?.value.trim() || this.store.standingsMeta.seasonLabel,
      roundLabel: roundInput?.value.trim() || this.store.standingsMeta.roundLabel,
      autoSyncEnabled: autoChk ? autoChk.checked : this.store.standingsMeta.autoSyncEnabled,
      lastSyncedIso: new Date().toISOString(),
    };

    await this.runAction('standings', async () => {
      await this.store.saveStandings(this.standingsDraft, nextMeta);
      this.setNotice('ok', 'Турнирная таблица сохранена и обновлена на главной странице.');
    });
  }

  private async handleSubmitKit(form: HTMLFormElement): Promise<void> {
    const fd = new FormData(form);
    const name = String(fd.get('name') ?? '').trim();
    const shortName = String(fd.get('shortName') ?? '').trim();
    const priceByn = Number(fd.get('priceByn') ?? 55);
    const type = (String(fd.get('type') ?? 'jersey') as KitType) === 'kit' ? 'kit' : 'jersey';
    const imageSrc =
      this.pendingKitPhoto || String(fd.get('imageSrc') ?? '').trim();
    const sortOrder = Number(fd.get('sortOrder') ?? this.store.storeKits.length);
    const sizes = String(fd.get('sizes') ?? 'S, M, L, XL')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const specs = String(fd.get('specs') ?? '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const sepIdx = line.indexOf(':');
        if (sepIdx === -1) return {label: 'Характеристика', value: line};
        return {
          label: line.slice(0, sepIdx).trim(),
          value: line.slice(sepIdx + 1).trim(),
        };
      });

    if (!imageSrc) {
      this.setNotice('err', 'Загрузите PNG-изображение формы.');
      return;
    }

    const id = this.editingKitId ?? slugifyId(shortName || name, 'kit');
    const existing = this.store.storeKits.find((k) => k.id === id);
    const kit: StoreKitItem = {
      id,
      indexLabel: String(sortOrder + 1).padStart(2, '0'),
      sku: String(fd.get('sku') ?? 'SLV-JM-300').trim(),
      type,
      typeLabel:
        type === 'kit'
          ? 'Игровой комплект · Майка + шорты'
          : 'Игровая футболка',
      name,
      shortName,
      collection: String(fd.get('collection') ?? '').trim(),
      priceByn,
      priceFormatted: `${priceByn.toFixed(2)} BYN`,
      imageSrc,
      colorLabel: String(fd.get('colorLabel') ?? '').trim(),
      accentHex: existing?.accentHex ?? '#d91e2a',
      secondaryHex: existing?.secondaryHex ?? '#18181a',
      description: String(fd.get('description') ?? '').trim(),
      specs,
      sizes: sizes.length > 0 ? sizes : ['S', 'M', 'L', 'XL'],
      badge: String(fd.get('badge') ?? '').trim(),
      inStock: fd.get('inStock') === 'on',
    };

    await this.runAction('kit', async () => {
      await this.store.saveStoreKit(kit, sortOrder);
      this.editingKitId = kit.id;
      this.pendingKitPhoto = '';
      this.setNotice('ok', `Форма «${kit.shortName}» обновлена в 3D-магазине.`);
    });
  }

  private async handleSubmitShopInfo(form: HTMLFormElement): Promise<void> {
    const fd = new FormData(form);
    await this.runAction('shopInfo', async () => {
      await this.store.saveShopInfo({
        address: String(fd.get('address') ?? '').trim(),
        schedule: String(fd.get('schedule') ?? '').trim(),
        matchdayPoint: String(fd.get('matchdayPoint') ?? '').trim(),
        brandPartner: String(fd.get('brandPartner') ?? '').trim(),
      });
      this.setNotice('ok', 'Информация о фан-шопе обновлена.');
    });
  }

  private async handleSubmitPartner(form: HTMLFormElement): Promise<void> {
    const fd = new FormData(form);
    const tier = String(fd.get('tier') ?? 'official') as
      | 'general'
      | 'official'
      | 'league';
    const name = String(fd.get('name') ?? '').trim();
    const id = this.editingPartnerId ?? slugifyId(name, 'partner');
    const sortOrder = Number(fd.get('sortOrder') ?? this.store.partners.length);

    const partner: PartnerProfile = {
      id,
      tier,
      tierLabel: TIER_LABELS[tier],
      name,
      shortMark: String(fd.get('shortMark') ?? '').trim(),
      sector: String(fd.get('sector') ?? '').trim(),
      city: String(fd.get('city') ?? '').trim(),
      description: String(fd.get('description') ?? '').trim(),
      contribution: String(fd.get('contribution') ?? '').trim(),
      websiteLabel: String(fd.get('websiteLabel') ?? '').trim(),
      websiteUrl: String(fd.get('websiteUrl') ?? '').trim(),
      accent: (String(fd.get('accent') ?? 'crimson') as
        | 'gold'
        | 'crimson'
        | 'copper'),
    };

    await this.runAction('partner', async () => {
      await this.store.savePartner(partner, sortOrder);
      this.editingPartnerId = partner.id;
      this.setNotice('ok', `Партнёр «${partner.name}» сохранён.`);
    });
  }

  private async handleSubmitSocials(form: HTMLFormElement): Promise<void> {
    const fd = new FormData(form);
    const links = this.store.socials.map((s) => ({
      id: s.id,
      label: s.label,
      url: String(fd.get(`social_${s.id}`) ?? s.url).trim(),
    }));
    await this.runAction('socials', async () => {
      await this.store.saveSocialLinks(links);
      this.setNotice('ok', 'Ссылки на соцсети обновлены по всему сайту.');
    });
  }

  private async handleSubmitContacts(form: HTMLFormElement): Promise<void> {
    const fd = new FormData(form);
    await this.runAction('contacts', async () => {
      await this.store.saveClubContacts({
        stadiumName: String(fd.get('stadiumName') ?? '').trim(),
        stadiumAddress: String(fd.get('stadiumAddress') ?? '').trim(),
        capacity: String(fd.get('capacity') ?? '').trim(),
        footerSub: String(fd.get('footerSub') ?? '').trim(),
      });
      this.setNotice('ok', 'Контакты и подвал сайта обновлены.');
    });
  }

  private async handleSubmitAddAdmin(form: HTMLFormElement): Promise<void> {
    const fd = new FormData(form);
    const uid = String(fd.get('uid') ?? '').trim();
    const email = String(fd.get('email') ?? '').trim();
    const displayName = String(fd.get('displayName') ?? '').trim();

    await this.runAction('addAdmin', async () => {
      await this.store.addAdminUser({uid, email, displayName});
      form.reset();
      this.setNotice('ok', `Администратор ${email} успешно добавлен.`);
    });
  }

  public dispose(): void {
    this.unsubscribe?.();
  }
}
