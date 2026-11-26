import {CLUB_CREST_SRC} from '../data/clubData.ts';
import {
  BELARUS_LEAGUE_STANDINGS,
  NEXT_MATCH_PREVIEW,
  SLAVIA_MATCH_CALENDAR,
  type FormLetter,
  type LeagueStandingRow,
  type MatchFixture,
} from '../data/matchCenterData.ts';
import {triggerLightSweep} from './animations.ts';

type CalendarFilter = 'all' | 'upcoming' | 'finished' | 'home' | 'away';
type TableSortKey = 'position' | 'points' | 'gd' | 'gf';

const FORM_LABEL_MAP: Record<FormLetter, {ru: string; title: string; cls: string}> = {
  W: {ru: 'В', title: 'Победа', cls: 'is-win'},
  D: {ru: 'Н', title: 'Ничья', cls: 'is-draw'},
  L: {ru: 'П', title: 'Поражение', cls: 'is-loss'},
};

const OUTCOME_LABEL_MAP: Record<'win' | 'draw' | 'loss', string> = {
  win: 'Победа',
  draw: 'Ничья',
  loss: 'Поражение',
};

/**
 * Manages the Match Center section:
 * - Live countdown & .ics reminder export for FC «Славия-Мозырь»'s upcoming match
 * - Interactive Belarusian Premier League standings table (sorting, zone filter, opponent cross-filtering)
 * - Filterable & expandable Match Calendar
 */
export class MatchCenterController {
  private readonly announceHost: HTMLElement | null;
  private readonly standingsBody: HTMLElement | null;
  private readonly calendarList: HTMLElement | null;
  private readonly calendarFilterNote: HTMLElement | null;

  private countdownTimer: number | null = null;
  private reducedMotion = false;

  private activeFilter: CalendarFilter = 'all';
  private activeSort: TableSortKey = 'position';
  private selectedOpponentId: string | null = null;
  private expandedMatchId: string | null = SLAVIA_MATCH_CALENDAR[0]?.id ?? null;

  constructor() {
    this.announceHost = document.getElementById('match-announcement');
    this.standingsBody = document.getElementById('standings-tbody');
    this.calendarList = document.getElementById('match-calendar-list');
    this.calendarFilterNote = document.getElementById('calendar-opponent-banner');

    this.renderAnnouncement();
    this.renderStandings();
    this.renderCalendar();
    this.bindControls();
    this.startCountdown();
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  private renderFormStrip(form: FormLetter[]): string {
    return form
      .map((f) => {
        const meta = FORM_LABEL_MAP[f];
        return `<span class="form-cell ${meta.cls}" title="${meta.title}">${meta.ru}</span>`;
      })
      .join('');
  }

  private renderAnnouncement(): void {
    if (!this.announceHost) return;
    const m = NEXT_MATCH_PREVIEW;

    this.announceHost.innerHTML = `
      <div class="announce-top-meta">
        <span class="announce-kicker">${m.tournament}</span>
        <span class="meta-sep" aria-hidden="true">·</span>
        <span>${m.round}</span>
        <span class="meta-sep" aria-hidden="true">·</span>
        <span class="mono-accent">${m.dateLabel}, ${m.timeLabel}</span>
      </div>

      <div class="announce-matchup">
        <div class="announce-club announce-club-home">
          <div class="announce-crest-wrap">
            <img
              src="${CLUB_CREST_SRC}"
              alt="Герб ФК «Славия-Мозырь»"
              class="announce-crest-img"
              referrerpolicy="no-referrer"
            />
          </div>
          <div class="announce-club-info">
            <span class="announce-side-label">Хозяева · ${m.homeCity}</span>
            <h3 class="announce-team-name">${m.homeTeam}</h3>
            <span class="announce-team-meta mono-accent">${m.homeMeta}</span>
            <div class="announce-form" aria-label="Последние 5 матчей Славии-Мозырь">
              ${this.renderFormStrip(m.homeForm)}
            </div>
          </div>
        </div>

        <div class="announce-center">
          <span class="announce-countdown-label">До стартового свистка</span>
          <div class="announce-countdown mono-accent" id="match-countdown" aria-live="off">
            <div class="cd-unit"><span id="cd-days">00</span><small>дн</small></div>
            <span class="cd-colon" aria-hidden="true">:</span>
            <div class="cd-unit"><span id="cd-hours">00</span><small>ч</small></div>
            <span class="cd-colon" aria-hidden="true">:</span>
            <div class="cd-unit"><span id="cd-mins">00</span><small>мин</small></div>
            <span class="cd-colon" aria-hidden="true">:</span>
            <div class="cd-unit"><span id="cd-secs">00</span><small>сек</small></div>
          </div>
          <p class="announce-venue">${m.venue}</p>
          <div class="announce-actions">
            <button
              type="button"
              id="btn-download-ics"
              class="btn-primary sweep-host"
              data-cursor="hover"
            >
              <span>Добавить в календарь</span>
              <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path
                  d="M6.5 3.5v2.2m7-2.2v2.2M3.8 8h12.4M5 4.8h10a1.2 1.2 0 0 1 1.2 1.2v9.2A1.2 1.2 0 0 1 15 16.4H5a1.2 1.2 0 0 1-1.2-1.2V6A1.2 1.2 0 0 1 5 4.8Z"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              id="btn-jump-calendar"
              class="btn-ghost"
              data-cursor="hover"
            >
              Весь календарь
            </button>
          </div>
        </div>

        <div class="announce-club announce-club-away">
          <div class="announce-club-info">
            <span class="announce-side-label">Гости · ${m.awayCity}</span>
            <h3 class="announce-team-name">${m.awayTeam}</h3>
            <span class="announce-team-meta mono-accent">${m.awayMeta}</span>
            <div class="announce-form" aria-label="Последние 5 матчей Динамо-Брест">
              ${this.renderFormStrip(m.awayForm)}
            </div>
          </div>
          <div class="announce-crest-wrap announce-crest-away" aria-hidden="true">
            <span class="away-monogram">${m.awayShort}</span>
          </div>
        </div>
      </div>

      <div class="announce-facts-grid">
        <div class="announce-fact">
          <span class="announce-fact-label">Арена и трибуны</span>
          <p>${m.stadiumNote}</p>
        </div>
        <div class="announce-fact">
          <span class="announce-fact-label">Турнирная интрига</span>
          <p>${m.intrigue}</p>
        </div>
        <div class="announce-fact">
          <span class="announce-fact-label">Домашний ритм</span>
          <p>${m.formNote}</p>
        </div>
      </div>
    `;
  }

  private startCountdown(): void {
    const targetMs = new Date(NEXT_MATCH_PREVIEW.kickoffIso).getTime();
    const update = () => {
      const daysEl = document.getElementById('cd-days');
      const hoursEl = document.getElementById('cd-hours');
      const minsEl = document.getElementById('cd-mins');
      const secsEl = document.getElementById('cd-secs');
      const labelEl = this.announceHost?.querySelector('.announce-countdown-label');
      if (!daysEl || !hoursEl || !minsEl || !secsEl) return;

      const diff = targetMs - Date.now();
      if (diff <= 0) {
        daysEl.textContent = '00';
        hoursEl.textContent = '00';
        minsEl.textContent = '00';
        secsEl.textContent = '00';
        if (labelEl) labelEl.textContent = 'День матча на «Юности»';
        return;
      }

      const totalSec = Math.floor(diff / 1000);
      const d = Math.floor(totalSec / 86400);
      const h = Math.floor((totalSec % 86400) / 3600);
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;

      daysEl.textContent = String(d).padStart(2, '0');
      hoursEl.textContent = String(h).padStart(2, '0');
      minsEl.textContent = String(m).padStart(2, '0');
      secsEl.textContent = String(s).padStart(2, '0');
    };

    update();
    this.countdownTimer = window.setInterval(update, 1000);
  }

  private getSortedStandings(): LeagueStandingRow[] {
    const rows = [...BELARUS_LEAGUE_STANDINGS];
    if (this.activeSort === 'gd') {
      rows.sort(
        (a, b) =>
          b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) ||
          b.points - a.points
      );
    } else if (this.activeSort === 'gf') {
      rows.sort((a, b) => b.goalsFor - a.goalsFor || b.points - a.points);
    } else if (this.activeSort === 'points') {
      rows.sort((a, b) => b.points - a.points || a.position - b.position);
    } else {
      rows.sort((a, b) => a.position - b.position);
    }
    return rows;
  }

  private renderStandings(): void {
    if (!this.standingsBody) return;
    const rows = this.getSortedStandings();

    this.standingsBody.innerHTML = rows
      .map((row) => {
        const diff = row.goalsFor - row.goalsAgainst;
        const diffStr = diff > 0 ? `+${diff}` : String(diff);
        const hasMatchInCalendar =
          !row.isSlavia &&
          SLAVIA_MATCH_CALENDAR.some((f) => f.clubId === row.clubId);
        const isSelected = this.selectedOpponentId === row.clubId;

        const rowClasses = [
          'standings-row',
          `zone-${row.zone}`,
          row.isSlavia ? 'is-slavia' : '',
          hasMatchInCalendar ? 'is-clickable' : '',
          isSelected ? 'is-selected-opponent' : '',
        ]
          .filter(Boolean)
          .join(' ');

        const zoneMarker =
          row.zone === 'champion'
            ? 'ЛЧ'
            : row.zone === 'europe'
              ? 'ЕК'
              : row.zone === 'playoff'
                ? 'ПМ'
                : row.zone === 'relegation'
                  ? 'ВЛ'
                  : '';

        const teamMarkup = row.isSlavia
          ? `<img class="standings-crest" src="${CLUB_CREST_SRC}" alt="" referrerpolicy="no-referrer" /><strong>${row.team}</strong>`
          : `<span>${row.team}</span>`;

        return `
          <tr
            class="${rowClasses}"
            data-club-id="${row.clubId}"
            ${hasMatchInCalendar ? 'tabindex="0" data-cursor="hover" title="Показать матчи «Славии-Мозырь» против этой команды"' : ''}
          >
            <td class="col-pos mono-accent">
              <span>${row.position}</span>
              ${zoneMarker ? `<small class="zone-tag">${zoneMarker}</small>` : ''}
            </td>
            <td class="col-team">
              <div class="standings-team-cell">
                ${teamMarkup}
                <span class="standings-city">${row.city}</span>
              </div>
            </td>
            <td class="col-num mono-accent">${row.played}</td>
            <td class="col-num mono-accent">${row.won}</td>
            <td class="col-num mono-accent">${row.drawn}</td>
            <td class="col-num mono-accent">${row.lost}</td>
            <td class="col-goals mono-accent">${row.goalsFor}–${row.goalsAgainst}</td>
            <td class="col-gd mono-accent ${diff > 0 ? 'is-pos' : diff < 0 ? 'is-neg' : ''}">${diffStr}</td>
            <td class="col-pts mono-accent">${row.points}</td>
          </tr>
        `;
      })
      .join('');
  }

  private getFilteredFixtures(): MatchFixture[] {
    return SLAVIA_MATCH_CALENDAR.filter((f) => {
      if (this.selectedOpponentId && f.clubId !== this.selectedOpponentId) {
        return false;
      }
      if (this.activeFilter === 'upcoming') return f.status === 'upcoming';
      if (this.activeFilter === 'finished') return f.status === 'finished';
      if (this.activeFilter === 'home') return f.isHome;
      if (this.activeFilter === 'away') return !f.isHome;
      return true;
    });
  }

  private renderCalendar(): void {
    if (!this.calendarList) return;

    // Sync opponent filter banner if a rival was clicked in the standings table
    if (this.calendarFilterNote) {
      if (this.selectedOpponentId) {
        const rival = BELARUS_LEAGUE_STANDINGS.find(
          (r) => r.clubId === this.selectedOpponentId
        );
        this.calendarFilterNote.hidden = false;
        this.calendarFilterNote.innerHTML = `
          <span>Соперник из таблицы: <strong>${rival?.team ?? ''}</strong></span>
          <button type="button" id="btn-clear-opponent" class="opponent-clear-btn" data-cursor="hover">
            Показать все матчи
          </button>
        `;
        document
          .getElementById('btn-clear-opponent')
          ?.addEventListener('click', () => {
            this.selectedOpponentId = null;
            this.renderStandings();
            this.renderCalendar();
          });
      } else {
        this.calendarFilterNote.hidden = true;
        this.calendarFilterNote.innerHTML = '';
      }
    }

    const fixtures = this.getFilteredFixtures();
    if (fixtures.length === 0) {
      this.calendarList.innerHTML = `
        <div class="calendar-empty">
          <p>По выбранному фильтру матчей в календаре не найдено.</p>
          <button type="button" id="btn-reset-calendar-filters" class="btn-ghost" data-cursor="hover">
            Сбросить фильтры
          </button>
        </div>
      `;
      document
        .getElementById('btn-reset-calendar-filters')
        ?.addEventListener('click', () => {
          this.activeFilter = 'all';
          this.selectedOpponentId = null;
          this.syncFilterButtons();
          this.renderStandings();
          this.renderCalendar();
        });
      return;
    }

    this.calendarList.innerHTML = fixtures
      .map((m) => {
        const isExpanded = this.expandedMatchId === m.id;
        const isUpcoming = m.status === 'upcoming';
        const scoreBlock = isUpcoming
          ? `<span class="fixture-time mono-accent">${m.timeLabel}</span>`
          : `<span class="fixture-score mono-accent ${m.outcome ? `outcome-${m.outcome}` : ''}">${m.homeScore} : ${m.awayScore}</span>`;

        const outcomeText =
          !isUpcoming && m.outcome
            ? `<span class="fixture-outcome outcome-${m.outcome}">${OUTCOME_LABEL_MAP[m.outcome]}</span>`
            : `<span class="fixture-outcome is-upcoming">${m.isHome ? 'Дома' : 'В гостях'}</span>`;

        return `
          <article class="fixture-card ${isUpcoming ? 'is-upcoming' : ''} ${isExpanded ? 'is-expanded' : ''}">
            <button
              type="button"
              class="fixture-row-btn"
              data-match-id="${m.id}"
              data-cursor="hover"
              aria-expanded="${String(isExpanded)}"
            >
              <div class="fixture-meta-line">
                <span class="mono-accent">${m.dateLabel}</span>
                <span class="meta-sep" aria-hidden="true">·</span>
                <span>${m.tournament}</span>
                <span class="meta-sep" aria-hidden="true">·</span>
                <span>${m.round}</span>
              </div>

              <div class="fixture-main-row">
                <div class="fixture-teams">
                  <span class="fixture-team ${m.isHome ? 'is-slavia-name' : ''}">${m.homeTeam}</span>
                  <span class="fixture-dash" aria-hidden="true">—</span>
                  <span class="fixture-team ${!m.isHome ? 'is-slavia-name' : ''}">${m.awayTeam}</span>
                </div>
                <div class="fixture-right">
                  ${scoreBlock}
                  ${outcomeText}
                </div>
              </div>
            </button>

            <div class="fixture-details" ${isExpanded ? '' : 'hidden'}>
              <p class="fixture-summary">${m.summary}</p>
              <div class="fixture-detail-footer">
                <span class="fixture-venue-text">${m.venue}</span>
                ${
                  m.kickoffIso
                    ? `<button type="button" class="fixture-ics-link" data-ics-match="${m.id}" data-cursor="hover">Напомнить (.ics)</button>`
                    : ''
                }
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  private syncFilterButtons(): void {
    const btns = document.querySelectorAll<HTMLButtonElement>(
      '[data-calendar-filter]'
    );
    btns.forEach((btn) => {
      const isActive = btn.dataset.calendarFilter === this.activeFilter;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
  }

  private bindControls(): void {
    // Announcement buttons
    document.getElementById('btn-download-ics')?.addEventListener('click', () => {
      this.downloadMatchIcs(
        `${NEXT_MATCH_PREVIEW.homeTeam} — ${NEXT_MATCH_PREVIEW.awayTeam}`,
        NEXT_MATCH_PREVIEW.kickoffIso,
        NEXT_MATCH_PREVIEW.venue,
        `${NEXT_MATCH_PREVIEW.tournament}, ${NEXT_MATCH_PREVIEW.round}. ${NEXT_MATCH_PREVIEW.intrigue}`
      );
      const btn = document.getElementById('btn-download-ics');
      if (btn) triggerLightSweep(btn, this.reducedMotion);
    });

    document.getElementById('btn-jump-calendar')?.addEventListener('click', () => {
      const calEl = document.getElementById('match-calendar-panel');
      calEl?.scrollIntoView({
        behavior: this.reducedMotion ? 'auto' : 'smooth',
        block: 'nearest',
      });
    });

    // Standings sort buttons
    const sortBtns = document.querySelectorAll<HTMLButtonElement>(
      '[data-standings-sort]'
    );
    sortBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.standingsSort as TableSortKey | undefined;
        if (!key) return;
        this.activeSort = key;
        sortBtns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        this.renderStandings();
      });
    });

    // Clickable opponent rows in standings table -> cross-filter calendar
    const handleRowSelect = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return;
      const row = target.closest<HTMLTableRowElement>('tr.standings-row.is-clickable');
      if (!row) return;
      const clubId = row.dataset.clubId;
      if (!clubId) return;

      this.selectedOpponentId =
        this.selectedOpponentId === clubId ? null : clubId;
      if (this.selectedOpponentId) {
        this.activeFilter = 'all';
        this.syncFilterButtons();
      }
      this.renderStandings();
      this.renderCalendar();
    };

    this.standingsBody?.addEventListener('click', (e) =>
      handleRowSelect(e.target)
    );
    this.standingsBody?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const row = (e.target as HTMLElement)?.closest('tr.is-clickable');
        if (row) {
          e.preventDefault();
          handleRowSelect(row);
        }
      }
    });

    // Calendar filter tabs
    const filterBtns = document.querySelectorAll<HTMLButtonElement>(
      '[data-calendar-filter]'
    );
    filterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.calendarFilter as CalendarFilter | undefined;
        if (!next) return;
        this.activeFilter = next;
        this.syncFilterButtons();
        this.renderCalendar();
      });
    });

    // Expandable match rows & inline .ics reminder buttons
    this.calendarList?.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const icsBtn = target.closest<HTMLButtonElement>('[data-ics-match]');
      if (icsBtn) {
        const matchId = icsBtn.dataset.icsMatch;
        const fixture = SLAVIA_MATCH_CALENDAR.find((f) => f.id === matchId);
        if (fixture?.kickoffIso) {
          this.downloadMatchIcs(
            `${fixture.homeTeam} — ${fixture.awayTeam}`,
            fixture.kickoffIso,
            fixture.venue,
            `${fixture.tournament} (${fixture.round}). ${fixture.summary}`
          );
        }
        return;
      }

      const rowBtn = target.closest<HTMLButtonElement>('[data-match-id]');
      if (rowBtn) {
        const matchId = rowBtn.dataset.matchId;
        if (!matchId) return;
        this.expandedMatchId = this.expandedMatchId === matchId ? null : matchId;
        this.renderCalendar();
      }
    });
  }

  private downloadMatchIcs(
    title: string,
    kickoffIso: string,
    location: string,
    description: string
  ): void {
    const start = new Date(kickoffIso);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    const fmt = (d: Date) =>
      d
        .toISOString()
        .replace(/[-:]/g, '')
        .replace(/\.\d{3}Z$/, 'Z');

    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//FC Slavia-Mozyr//Match Center//RU',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:slavia-mozyr-${fmt(start)}@fcslavia.by`,
      `DTSTAMP:${fmt(new Date())}`,
      `DTSTART:${fmt(start)}`,
      `DTEND:${fmt(end)}`,
      `SUMMARY:${title}`,
      `LOCATION:${location}`,
      `DESCRIPTION:${description}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const blob = new Blob([ics], {type: 'text/calendar;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'slavia-mozyr-match.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  public dispose(): void {
    if (this.countdownTimer !== null) {
      window.clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
  }
}
