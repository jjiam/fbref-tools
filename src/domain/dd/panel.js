// The DD Sum Match Predictor panel, inserted above the history table when "Analyze" is clicked. Drawing only: the
// meetings come from domain/history, what they mean from analysis.js.
// Layout as in DD v15.6–v15.9; power dates added in FBref Tools v1.1.
import { esc, readTheme } from '../../infrastructure/dom/index.js';
import { historyTable, historyDates, readUpcoming, isWomenMatchup } from '../../adapters/fbref/index.js';
import { matchHistory, historyChanged, worldfootballLine } from '../history/index.js';
import { getDDDigitSum, reduceToRoot } from './numbers.js';
import { analyze, powerDate, readDay } from './analysis.js';
import { Power } from './power-store.js';
import { injectStyles } from './styles.js';
import { womenBadge } from '../../shared/index.js';

// The date badge: [DD:23→5].
function badge(dateStr) {
    const dd = dateStr.split(/[-/]/).pop();
    const sum = getDDDigitSum(dd);
    if (sum === null) return null;
    const root = reduceToRoot(sum);
    const b = document.createElement('span');
    b.className = 'fd-badge'; // styled by injectStyles
    b.innerText = sum > 9 ? `[DD:${sum}→${root}]` : `[DD:${root}]`;
    b.title = `${dateStr} → DD: ${dd} → ${sum} → root ${root}`;
    return b;
}

export function openDDPanel() {
    if (document.getElementById('fd-dashboard')) return;

    const table = historyTable();
    if (!table) {
        alert('⚠️ No match history table found on this page.');
        return;
    }

    const theme = readTheme(table);
    injectStyles(theme);

    // Past meetings: FBref's, with the older ones from worldfootball.net when included (FBref's table is left alone).
    let history = matchHistory(table);
    const [teamA, teamB] = history.teams;
    const srcText = () => {
        const { fbref, meetings } = history;
        const older = meetings.length - fbref.length;
        return older > 0 ? ` (${fbref.length} FBref + ${older} worldfootball)` : '';
    };

    for (const { cell, dateStr } of historyDates(table)) {
        const b = cell.querySelector('.fd-badge') ? null : badge(dateStr);
        if (b) cell.appendChild(b);
    }

    let current = null; // the analysis on screen
    let currentDetailsKey = null;

    // ─── Power dates: current month + the DD typed in the input (any year) ───
    // Runs on every valid analysis. If any are found, this matchup page is saved
    // so the watchlist can mark the match with ⚡.
    function updatePower(dd) {
        const span = document.getElementById('fd-power');
        const { label, hits, record } = powerDate(history.meetings, dd, new Date().getMonth());

        if (span) {
            span.innerHTML = `Power dates found <strong>${hits.length}</strong> <span class="fd-muted">(${label})</span>.`;
            span.title = hits.length
                ? `Power date ${label}:\n` +
                  hits.map(m => `${m.dateStr}  ${m.home} ${m.score} ${m.away}`).join('\n') +
                  '\nSaved: matching watchlist entries get ⚡.'
                : `No matches on ${label} (current month + DD ${dd})`;
        }

        if (history.pairKey && record) {
            try {
                Power.set(history.pairKey, { url: location.pathname, powerDate: label, ...record, savedAt: Date.now() });
            } catch (err) {
                console.error('[FBref Tools] Could not save power date:', err);
            }
        }
    }

    // ─── Dashboard (v15.6 layout, page colors) ───
    const dashboard = document.createElement('div');
    dashboard.id = 'fd-dashboard';
    dashboard.innerHTML = `
        <h3 class="fd-title">📅 DD Sum Match Predictor</h3>
        <p class="fd-help">
            <strong>Analyze Exact Date</strong> = only that exact day (5 → only DD 5).<br>
            <strong>Analyze Date</strong> = all days sharing the fully-reduced digit sum
            (5 → 5, 14, 23 | 1 → 1, 10, 19, 28 | 2 → 2, 11, 20, 29).<br>
            Sums reduce fully: <code>28 → 2+8 = 10 → 1</code>, <code>29 → 2+9 = 11 → 2</code>.<br>
            <strong>Click a team</strong> for its Win / Draw / Loss date details.
        </p>
        <p class="fd-parsed">
            Parsed <strong id="fd-count">${history.meetings.length} matches</strong><span id="fd-count-src">${srcText()}</span>.
            Comparing <span class="fd-team-a">${esc(teamA)}</span> vs <span class="fd-team-b">${esc(teamB)}</span>.
            <span id="fd-power" title="Enter a DD and analyze: power date = current month + DD">Power dates found <strong>–</strong>.</span>
        </p>
        <div class="fd-wf" id="fd-wf"></div>

        <div class="fd-controls">
            <input type="text" id="fd-input" placeholder="DD (e.g. 23)">
            <button id="fd-analyze-exact-btn" class="fd-btn fd-secondary">Analyze Exact Date</button>
            <button id="fd-analyze-btn" class="fd-btn fd-primary">Analyze Date</button>
        </div>

        <div id="fd-results-area">
            <span class="fd-idle">Awaiting input…</span>
        </div>
    `;
    if (isWomenMatchup(table)) dashboard.querySelector('.fd-title')?.append(womenBadge());

    table.parentNode.insertBefore(dashboard, table);

    let lastMode = null; // last analysis run, so it can be redone when the history changes
    const redraw = () => {
        history = matchHistory(table);
        historyChanged(); // the scorebox and averages follow
        dashboard.querySelector('#fd-count').textContent = `${history.meetings.length} matches`;
        dashboard.querySelector('#fd-count-src').textContent = srcText();
        if (lastMode !== null) performAnalysis(lastMode);
    };
    const drawWfLine = () =>
        dashboard.querySelector('#fd-wf').replaceChildren(
            ...worldfootballLine(history, {
                upcoming: readUpcoming(table),
                onToggle: redraw,
                onDecide: () => {
                    redraw();
                    drawWfLine();
                },
            }),
        );
    drawWfLine();

    // ─── 3-column date details renderer ───
    function renderTeamDetails(key) {
        const details = document.getElementById('fd-team-details');
        if (!details || !current || !current.meetings.length) return;

        const cards = dashboard.querySelectorAll('.fd-team-card');
        if (currentDetailsKey === key) {
            details.innerHTML = '';
            currentDetailsKey = null;
            cards.forEach(c => c.classList.remove('fd-open'));
            return;
        }
        currentDetailsKey = key;
        cards.forEach(c => c.classList.toggle('fd-open', c.getAttribute('data-teamkey') === key));

        const rec = current.records[key === 'A' ? 0 : 1];
        const name = key === 'A' ? teamA : teamB;

        const col = (title, icon, cls, list) => `
            <div class="fd-col fd-col-${cls}">
                <div class="fd-col-title">${icon} ${title} (${list.length})</div>
                ${
                    list.length
                        ? list
                              .map(
                                  e => `
                    <div class="fd-col-item">
                        <strong>${esc(e.date)}</strong><br>
                        <span class="fd-muted">vs ${esc(e.opp)}</span>
                        <span class="fd-col-score">${esc(e.score)}</span>
                    </div>`,
                              )
                              .join('')
                        : '<div class="fd-muted fd-tiny"><em>None</em></div>'
                }
            </div>`;

        details.innerHTML = `
            <div class="fd-box">
                <div class="fd-box-title">
                    📋 Date details for <span class="fd-team-${key === 'A' ? 'a' : 'b'}">${esc(name)}</span>
                    <span class="fd-tiny">(click team again to collapse)</span>
                </div>
                <div class="fd-cols">
                    ${col('Win', '✅', 'w', rec.wins)}
                    ${col('Draw', '🤝', 'd', rec.draws)}
                    ${col('Loss', '❌', 'l', rec.losses)}
                </div>
            </div>`;
    }

    document.getElementById('fd-results-area').addEventListener('click', e => {
        const card = e.target instanceof Element && e.target.closest('.fd-team-card');
        if (card) renderTeamDetails(card.getAttribute('data-teamkey'));
    });

    // ─── Analysis: mode 'exact' or 'family' ───
    const ERRORS = {
        'not a number': '⚠️ Please enter a day number (1–31).',
        'out of range': '⚠️ Day must be between 1 and 31.',
    };
    function performAnalysis(mode) {
        lastMode = mode;
        const inputVal = /** @type {HTMLInputElement} */ (document.getElementById('fd-input')).value.trim();
        const resultsArea = document.getElementById('fd-results-area');

        const { dd, error } = readDay(inputVal);
        if (error) {
            resultsArea.classList.remove('fd-has-results');
            resultsArea.innerHTML = `<span class="fd-error">${ERRORS[error]}</span>`;
            return;
        }

        updatePower(dd);

        const exact = mode === 'exact';
        const res = analyze(history.meetings, [teamA, teamB], dd, mode);
        const { sum, root, family } = res.day;
        const sumExpr = String(dd).split('').join('+');
        const chain = sum > 9 ? `${sumExpr} = ${sum} → ${root}` : `${sumExpr} = ${sum}`;

        const modeLabel = exact
            ? `→ exact day <strong>${dd}</strong> <span class="fd-muted fd-tiny">(Only DD: ${dd})</span>`
            : `→ ${chain} → Checking records where reduced DD sum = <strong>${root}</strong> <span class="fd-muted fd-tiny">(Matches DD: ${family.join(', ')})</span>`;
        const recordsLabel = exact ? `Records on exact day ${dd} — ` : `Records with reduced DD sum ${root} — `;
        const historyLabel = `📜 Chronological Match History (${exact ? `exact DD ${dd}` : `reduced DD sum ${root}`})`;

        current = res;
        currentDetailsKey = null;
        resultsArea.classList.add('fd-has-results');

        if (!res.meetings.length) {
            resultsArea.innerHTML = `
                <div class="fd-mode">Input <strong>"${esc(inputVal)}"</strong> ${modeLabel}</div>
                <div class="fd-error">⚠️ No records found for this selection. Cannot quote a probability.</div>
            `;
            return;
        }

        const scopeTxt = exact ? `on exact day ${dd}` : `on days with this reduced DD sum`;
        const v = res.verdict;
        const advice = !v
            ? ''
            : v.kind === 'edge'
              ? `${esc(teamA)} has a strong historical edge ${scopeTxt} (${v.rate.toFixed(1)}% win rate).`
              : v.kind === 'struggles'
                ? `${esc(teamA)} historically struggles ${scopeTxt} (${v.rate.toFixed(1)}% loss rate).`
                : `${esc(teamA)} has mixed results ${scopeTxt}.`;

        const teamCard = (key, name, rec, color) => `
            <div class="fd-team-card" data-teamkey="${key}" style="--team:${color}">
                <span class="fd-team-name">${esc(name)}</span>
                <span class="fd-muted fd-tiny">(${rec.count} matches)</span>
                <span class="fd-click-hint">click for dates ▾</span><br>
                <span class="fd-wtext">${rec.wins.length} Wins</span> •
                <span class="fd-dtext">${rec.draws.length} Draws</span> •
                <span class="fd-ltext">${rec.losses.length} Losses</span>
            </div>`;

        // ─── Historical card: compact chronological grid ───
        const historyRows = res.meetings
            .map(m => {
                const cls = team => (m.winner === 'Draw' ? 'fd-drawn' : m.winner === team ? 'fd-won' : 'fd-lost');
                return `
                <div class="fd-date">${esc(m.dateStr)}</div>
                <div class="fd-teams"><span class="${cls(m.home)}">${esc(m.home)}</span> <span class="fd-muted">vs</span> <span class="${cls(m.away)}">${esc(m.away)}</span></div>
                <div class="fd-score">${esc(m.score)}</div>
                <div class="fd-venue" title="${m.source === 'wf' ? esc(`From worldfootball.net${m.comp ? ' · ' + m.comp : ''}`) : esc(m.venue || '')}">${m.venue ? esc(m.venue) : m.source === 'wf' ? '<span class="fd-src">WF</span>' : '—'}</div>`;
            })
            .join('');

        const historyCard = `
            <div class="fd-box">
                <div class="fd-box-title fd-caps">${historyLabel}</div>
                <div class="fd-hist-scroll">
                    <div class="fd-hist">
                        <div class="fd-hhead">Date</div>
                        <div class="fd-hhead">Teams</div>
                        <div class="fd-hhead fd-score">Score</div>
                        <div class="fd-hhead">Venue</div>
                        ${historyRows}
                    </div>
                </div>
            </div>`;

        resultsArea.innerHTML = `
            <div class="fd-mode">Input <strong>"${esc(inputVal)}"</strong> ${modeLabel}</div>

            <div class="fd-inner">
                <div class="fd-label">${recordsLabel}${res.meetings.length} total matches</div>
                <div class="fd-cards">
                    ${teamCard('A', teamA, res.records[0], theme.teamA)}
                    ${teamCard('B', teamB, res.records[1], theme.teamB)}
                </div>
                <div id="fd-team-details"></div>
                ${historyCard}
            </div>

            ${advice ? `<div class="fd-advice">${advice}</div>` : ''}
        `;
    }

    document.getElementById('fd-analyze-exact-btn').addEventListener('click', () => performAnalysis('exact'));
    document.getElementById('fd-analyze-btn').addEventListener('click', () => performAnalysis('family'));
}
