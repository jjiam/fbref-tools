// The DD Sum Match Predictor panel, inserted above the history table when "Analyze" is clicked.
// Layout and logic as in DD v15.6–v15.9; power dates added in FBref Tools v1.1.
import { esc } from '../../infrastructure/dom/dom.js';
import { Power } from '../../shared/power.js';
import { historyTable, readHistory, readUpcoming } from '../../adapters/fbref/matchup-page.js';
import { olderMatches, wfLine } from './wf-history.js';
import { getDDDigitSum, reduceToRoot, getMatchingDDs, powerLabel } from '../../shared/dd-math.js';
import { readTheme } from '../../infrastructure/dom/theme.js';
import { isWomenMatchup, womenBadge } from '../../adapters/fbref/women.js';
import { injectStyles } from './styles.js';

export function openDDPanel() {
    if (document.getElementById('fd-dashboard')) return;

    const table = historyTable();
    if (!table) {
        alert('⚠️ No match history table found on this page.');
        return;
    }

    const theme = readTheme(table);
    injectStyles(theme);

    const {
        matches: fbData,
        teams: [teamA, teamB],
    } = readHistory(table);

    // Older meetings saved from worldfootball.net (shown in this panel only; FBref's table is left alone).
    let wf = olderMatches(fbData, [teamA, teamB]);
    let dataset = fbData;
    const setDataset = include => {
        dataset = include && wf.added.length ? fbData.concat(wf.added) : fbData;
    };
    setDataset(wf.include);
    const srcText = () =>
        dataset.length > fbData.length ? ` (${fbData.length} FBref + ${dataset.length - fbData.length} worldfootball)` : '';

    // DD badge after each date, e.g. [DD:23→5].
    fbData.forEach(m => {
        if (m.dateCell.querySelector('.fd-badge')) return;
        const badge = document.createElement('span');
        badge.className = 'fd-badge'; // styled by injectStyles
        badge.innerText = m.ddSum > 9 ? `[DD:${m.ddSum}→${m.ddRoot}]` : `[DD:${m.ddRoot}]`;
        badge.title = `${m.dateStr} → DD: ${m.recordDD} → ${m.ddSum} → root ${m.ddRoot}`;
        m.dateCell.appendChild(badge);
    });

    function buildRec(teamName, matches) {
        const tm = matches.filter(m => m.home === teamName || m.away === teamName);
        const wins = [],
            draws = [],
            losses = [];
        tm.forEach(m => {
            const opp = m.home === teamName ? m.away : m.home;
            const entry = { date: m.dateStr, opp, score: m.score };
            if (m.winner === teamName) wins.push(entry);
            else if (m.winner === 'Draw') draws.push(entry);
            else losses.push(entry);
        });
        const byDate = (a, b) => String(a.date).localeCompare(String(b.date));
        wins.sort(byDate);
        draws.sort(byDate);
        losses.sort(byDate);
        return { count: tm.length, wins, draws, losses };
    }

    function buildStats(matches) {
        if (matches.length === 0) return { empty: true, total: 0 };
        return {
            empty: false,
            total: matches.length,
            recA: buildRec(teamA, matches),
            recB: buildRec(teamB, matches),
        };
    }

    let currentStats = null;
    let currentDetailsKey = null;

    // ─── Power dates: current month + the DD typed in the input (any year) ───
    // Runs on every valid analysis. If any are found, this matchup page is saved
    // so the watchlist can mark the match with ⚡.
    function updatePower(dd) {
        const span = document.getElementById('fd-power');
        const mm = new Date().getMonth();
        const label = powerLabel(mm, dd);
        const hits = dataset.filter(
            m => m.dateObj instanceof Date && !isNaN(m.dateObj.getTime()) && m.dateObj.getMonth() === mm && m.dateObj.getDate() === dd,
        );

        if (span) {
            span.innerHTML = `Power dates found <strong>${hits.length}</strong> <span class="fd-muted">(${label})</span>.`;
            span.title = hits.length
                ? `Power date ${label}:\n` +
                  hits.map(m => `${m.dateStr}  ${m.home} ${m.score} ${m.away}`).join('\n') +
                  '\nSaved: matching watchlist entries get ⚡.'
                : `No matches on ${label} (current month + DD ${dd})`;
        }

        const key = Power.keyFromHref(location.pathname);
        if (key && hits.length) {
            try {
                Power.set(key, {
                    url: location.pathname,
                    powerDate: label,
                    count: hits.length,
                    dates: hits.map(m => m.dateStr),
                    savedAt: Date.now(),
                });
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
            Parsed <strong id="fd-count">${dataset.length} matches</strong><span id="fd-count-src">${srcText()}</span>.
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

    let lastExact = null; // last analysis run, so it can be redone when the data changes
    const applyOlder = include => {
        document.dispatchEvent(new Event('fbref-tools:wf-changed')); // the scorebox and averages follow
        setDataset(include);
        dashboard.querySelector('#fd-count').textContent = `${dataset.length} matches`;
        dashboard.querySelector('#fd-count-src').textContent = srcText();
        if (lastExact !== null) performAnalysis(lastExact);
    };
    const drawWfLine = () =>
        dashboard.querySelector('#fd-wf').replaceChildren(
            ...wfLine(wf, {
                upcoming: readUpcoming(table),
                onToggle: applyOlder,
                onDecide: () => {
                    wf = olderMatches(fbData, [teamA, teamB]);
                    drawWfLine();
                    applyOlder(wf.include);
                },
            }),
        );
    drawWfLine();

    // ─── 3-column date details renderer ───
    function renderTeamDetails(key) {
        const details = document.getElementById('fd-team-details');
        if (!details || !currentStats || currentStats.empty) return;

        const cards = dashboard.querySelectorAll('.fd-team-card');
        if (currentDetailsKey === key) {
            details.innerHTML = '';
            currentDetailsKey = null;
            cards.forEach(c => c.classList.remove('fd-open'));
            return;
        }
        currentDetailsKey = key;
        cards.forEach(c => c.classList.toggle('fd-open', c.getAttribute('data-teamkey') === key));

        const rec = key === 'A' ? currentStats.recA : currentStats.recB;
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

    // ─── Unified analysis: exact = true/false ───
    function performAnalysis(exact) {
        lastExact = exact;
        const inputVal = /** @type {HTMLInputElement} */ (document.getElementById('fd-input')).value.trim();
        const resultsArea = document.getElementById('fd-results-area');

        if (!/^\d{1,2}$/.test(inputVal)) {
            resultsArea.classList.remove('fd-has-results');
            resultsArea.innerHTML = `<span class="fd-error">⚠️ Please enter a day number (1–31).</span>`;
            return;
        }
        const dd = parseInt(inputVal, 10);
        if (dd < 1 || dd > 31) {
            resultsArea.classList.remove('fd-has-results');
            resultsArea.innerHTML = `<span class="fd-error">⚠️ Day must be between 1 and 31.</span>`;
            return;
        }

        updatePower(dd);

        const inputRawSum = getDDDigitSum(inputVal);
        const inputRoot = reduceToRoot(inputRawSum);
        const sumExpr = String(dd).split('').join('+');
        const chain = inputRawSum > 9 ? `${sumExpr} = ${inputRawSum} → ${inputRoot}` : `${sumExpr} = ${inputRawSum}`;

        let filtered, matchList, modeLabel, recordsLabel, historyLabel;
        if (exact) {
            filtered = dataset.filter(m => m.ddNum === dd);
            matchList = [dd];
            modeLabel = `→ exact day <strong>${dd}</strong> <span class="fd-muted fd-tiny">(Only DD: ${dd})</span>`;
            recordsLabel = `Records on exact day ${dd} — `;
            historyLabel = `📜 Chronological Match History (exact DD ${dd})`;
        } else {
            filtered = dataset.filter(m => m.ddRoot === inputRoot);
            matchList = getMatchingDDs(inputRoot);
            modeLabel = `→ ${chain} → Checking records where reduced DD sum = <strong>${inputRoot}</strong> <span class="fd-muted fd-tiny">(Matches DD: ${matchList.join(', ')})</span>`;
            recordsLabel = `Records with reduced DD sum ${inputRoot} — `;
            historyLabel = `📜 Chronological Match History (reduced DD sum ${inputRoot})`;
        }

        const s = buildStats(filtered);
        currentStats = s;
        currentDetailsKey = null;
        resultsArea.classList.add('fd-has-results');

        if (s.empty) {
            resultsArea.innerHTML = `
                <div class="fd-mode">Input <strong>"${esc(inputVal)}"</strong> ${modeLabel}</div>
                <div class="fd-error">⚠️ No records found for this selection. Cannot quote a probability.</div>
            `;
            return;
        }

        let advice = '';
        if (s.recA.count > 0) {
            const winRateA = (s.recA.wins.length / s.recA.count) * 100;
            const lossRateA = (s.recA.losses.length / s.recA.count) * 100;
            const scopeTxt = exact ? `on exact day ${dd}` : `on days with this reduced DD sum`;
            if (winRateA > lossRateA + 10) {
                advice = `${esc(teamA)} has a strong historical edge ${scopeTxt} (${winRateA.toFixed(1)}% win rate).`;
            } else if (lossRateA > winRateA + 10) {
                advice = `${esc(teamA)} historically struggles ${scopeTxt} (${lossRateA.toFixed(1)}% loss rate).`;
            } else {
                advice = `${esc(teamA)} has mixed results ${scopeTxt}.`;
            }
        }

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
        const matchedMatches = filtered.slice().sort((a, b) => a.dateObj - b.dateObj);
        const historyRows = matchedMatches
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
                <div class="fd-label">${recordsLabel}${s.total} total matches</div>
                <div class="fd-cards">
                    ${teamCard('A', teamA, s.recA, theme.teamA)}
                    ${teamCard('B', teamB, s.recB, theme.teamB)}
                </div>
                <div id="fd-team-details"></div>
                ${historyCard}
            </div>

            ${advice ? `<div class="fd-advice">${advice}</div>` : ''}
        `;
    }

    document.getElementById('fd-analyze-exact-btn').addEventListener('click', () => performAnalysis(true));
    document.getElementById('fd-analyze-btn').addEventListener('click', () => performAnalysis(false));
}
