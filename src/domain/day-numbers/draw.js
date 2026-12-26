// The Day Numbers panel's markup, from an analysis to HTML text. Pure: what is shown depends on what comes in only.
// Every name, date and score goes through esc().
import { esc } from '../../infrastructure/dom/index.js';
import { adviceText, errorText, historyText, lastText, recordsText, rowsText, sourceText, sumText, WEIGHTED_HINT } from './texts.js';

// The panel before anything is analysed. history: matchHistory().
export function shellHTML(history) {
    const [teamA, teamB] = history.teams;
    return `
        <h3 class="fd-title">📅 Day Numbers</h3>
        <p class="fd-help">
            <strong>Analyze Exact Date</strong> = only that exact day (5 → only DD 5).<br>
            <strong>Analyze Date</strong> = all days sharing the fully-reduced digit sum
            (5 → 5, 14, 23 | 1 → 1, 10, 19, 28 | 2 → 2, 11, 20, 29).<br>
            Sums reduce fully: <code>28 → 2+8 = 10 → 1</code>, <code>29 → 2+9 = 11 → 2</code>.<br>
            <strong>Click a team</strong> for its Win / Draw / Loss date details.
        </p>
        <p class="fd-parsed">
            Parsed <strong id="fd-count">${history.meetings.length} matches</strong><span id="fd-count-src">${sourceText(history)}</span>.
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
}

// Spatial Domination as one table: the counts on the left, the weighted percentages on the right; a row for the rows picked in
// FBref's table (left out when none are) and one for the last games. exact, any: spatial(), or null.
export function spatialHTML({ exact, any }, teams) {
    const classes = ['fd-team-a', 'fd-team-b', 'fd-drawn'];
    // Three cells: first team, second team, draw. The first cell of the right half has the line between the halves.
    const three = (texts, half = '') => texts.map((s, i) => `<strong class="${classes[i]} ${i ? '' : half}">${s}</strong>`).join('');
    const names = [esc(teams[0]), esc(teams[1]), 'Draw'];
    const row = (name, games, { wins, draws, weighted }) => `
                <span class="fd-sp-row"><strong>${name}</strong> <span class="fd-muted">(${games})</span></span>
                ${three([...wins, draws])}
                ${three(
                    [...weighted.wins, weighted.draws].map(n => `${n}%`),
                    'fd-sp-right',
                )}`;
    return `
            <div class="fd-sp">
                <span></span><span class="fd-sp-head">Count</span>
                <span class="fd-sp-head fd-sp-right" title="${WEIGHTED_HINT}">🧪 Weighted</span>
                <span></span>${three(names)}${three(names, 'fd-sp-right')}
                ${exact ? row('Spatial exact', rowsText(exact.count), exact) : ''}
                ${any ? row('Spatial any', lastText(any.count), any) : ''}
            </div>`;
}

export const errorHTML = error => `<span class="fd-error">${errorText(error)}</span>`;

export const powerHTML = ({ label, hits }) => `Power dates found <strong>${hits.length}</strong> <span class="fd-muted">(${label})</span>.`;

// Which days the analysis looked at.
function modeHTML({ mode, day }) {
    return mode === 'exact'
        ? `→ exact day <strong>${day.dd}</strong> <span class="fd-muted fd-tiny">(Only DD: ${day.dd})</span>`
        : `→ ${sumText(day)} → Checking records where reduced DD sum = <strong>${day.root}</strong> <span class="fd-muted fd-tiny">(Matches DD: ${day.family.join(', ')})</span>`;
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

function historyRow(m) {
    const cls = team => (m.winner === 'Draw' ? 'fd-drawn' : m.winner === team ? 'fd-won' : 'fd-lost');
    const fromWf = m.source === 'wf';
    const tip = fromWf ? `From worldfootball.net${m.comp ? ' · ' + m.comp : ''}` : m.venue || '';
    const venue = m.venue ? esc(m.venue) : fromWf ? '<span class="fd-src">WF</span>' : '—';
    return `
                <div class="fd-date">${esc(m.dateStr)}</div>
                <div class="fd-teams"><span class="${cls(m.home)}">${esc(m.home)}</span> <span class="fd-muted">vs</span> <span class="${cls(m.away)}">${esc(m.away)}</span></div>
                <div class="fd-score">${esc(m.score)}</div>
                <div class="fd-venue" title="${esc(tip)}">${venue}</div>`;
}

const historyCard = result => `
            <div class="fd-box">
                <div class="fd-box-title fd-caps">${historyText(result)}</div>
                <div class="fd-hist-scroll">
                    <div class="fd-hist">
                        <div class="fd-hhead">Date</div>
                        <div class="fd-hhead">Teams</div>
                        <div class="fd-hhead fd-score">Score</div>
                        <div class="fd-hhead">Venue</div>
                        ${result.meetings.map(historyRow).join('')}
                    </div>
                </div>
            </div>`;

// The results of one analysis (analysis.js, analyze). input: what was typed; colors: of the two teams.
export function resultsHTML(result, { input, teams, colors }) {
    if (!result.meetings.length)
        return `
                <div class="fd-mode">Input <strong>"${esc(input)}"</strong> ${modeHTML(result)}</div>
                <div class="fd-error">⚠️ No records found for this selection. Cannot quote a probability.</div>
            `;
    const advice = adviceText(result, teams[0]);
    return `
            <div class="fd-mode">Input <strong>"${esc(input)}"</strong> ${modeHTML(result)}</div>

            <div class="fd-inner">
                <div class="fd-label">${recordsText(result)}${result.meetings.length} total matches</div>
                <div class="fd-cards">
                    ${teamCard('A', teams[0], result.records[0], colors[0])}
                    ${teamCard('B', teams[1], result.records[1], colors[1])}
                </div>
                <div id="fd-team-details"></div>
                ${historyCard(result)}
            </div>

            ${advice ? `<div class="fd-advice">${esc(advice)}</div>` : ''}
        `;
}

// Beside a power date in a list. The arrow is drawn by its style, so it adds no text.
const POWER_MARK = '<span class="fd-power-mark" role="img" aria-label="Power date" title="Power date: this month and this day"></span>';

const column = (title, icon, cls, list) => `
            <div class="fd-col fd-col-${cls}">
                <div class="fd-col-title">${icon} ${title} (${list.length})</div>
                ${
                    list.length
                        ? list
                              .map(
                                  e => `
                    <div class="fd-col-item">
                        <strong>${esc(e.date)}</strong>${e.power ? POWER_MARK : ''}<br>
                        <span class="fd-muted">vs ${esc(e.opp)}</span>
                        <span class="fd-col-score">${esc(e.score)}</span>
                    </div>`,
                              )
                              .join('')
                        : '<div class="fd-muted fd-tiny"><em>None</em></div>'
                }
            </div>`;

// The dates behind one team's card. key: 'A' or 'B'; powerDates: marked with an arrow.
export function detailsHTML(key, name, rec, powerDates = []) {
    const marked = list => list.map(e => ({ ...e, power: powerDates.includes(e.date) }));
    return `
            <div class="fd-box">
                <div class="fd-box-title">
                    📋 Date details for <span class="fd-team-${key === 'A' ? 'a' : 'b'}">${esc(name)}</span>
                    <span class="fd-tiny">(click team again to collapse)</span>
                </div>
                <div class="fd-cols">
                    ${column('Win', '✅', 'w', marked(rec.wins))}
                    ${column('Draw', '🤝', 'd', marked(rec.draws))}
                    ${column('Loss', '❌', 'l', marked(rec.losses))}
                </div>
            </div>`;
}
