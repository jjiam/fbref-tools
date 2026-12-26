// The Day Numbers panel, inserted above the history table when "Analyze" is clicked. This file handles the
// clicks and what is saved: the meetings come from domain/past-meetings, what they mean from analysis.js, the markup from draw.js.
import { el, readTheme } from '../../infrastructure/dom/index.js';
import { historyTable, historyDates, onSelection, readUpcoming, isWomenMatchup, selectedMatches } from '../../adapters/fbref/index.js';
import { matchHistory, historyChanged, meeting, settleWorldfootballDetour, worldfootballLine } from '../past-meetings/index.js';
import { womenBadge } from '../../shared/index.js';
import { digitSum, reduceToRoot } from './numbers.js';
import { analyze, lastMeetings, powerDate, readDay, spatial } from './analysis.js';
import { detailsHTML, errorHTML, powerHTML, resultsHTML, shellHTML, spatialHTML } from './draw.js';
import { badgeText, powerText, sourceText, SPATIAL_HINT } from './texts.js';
import { Power } from './power-store.js';
import { injectStyles } from './styles.js';

// A badge beside each date in FBref's table.
function addBadges(table) {
    for (const { cell, dateStr } of historyDates(table)) {
        const dd = dateStr.split(/[-/]/).pop();
        const sum = digitSum(dd);
        if (sum === null || cell.querySelector('.fd-badge')) continue;
        const root = reduceToRoot(sum);
        const badge = document.createElement('span');
        badge.className = 'fd-badge'; // styled by injectStyles
        badge.innerText = badgeText({ sum, root });
        badge.title = `${dateStr} → DD: ${dd} → ${sum} → root ${root}`;
        cell.appendChild(badge);
    }
}

// This page has power dates: saved, so the watchlist can mark the match with ⚡.
function savePower(pairKey, { label, record }) {
    if (!pairKey || !record) return;
    try {
        Power.set(pairKey, { url: location.pathname, powerDate: label, ...record, savedAt: Date.now() });
    } catch (err) {
        console.error('[FBref Tools] Could not save power date:', err);
    }
}

function createDashboard(history, table) {
    const dashboard = document.createElement('div');
    dashboard.id = 'fd-dashboard';
    dashboard.innerHTML = shellHTML(history);
    if (isWomenMatchup(table)) dashboard.querySelector('.fd-title')?.append(womenBadge());
    table.parentNode.insertBefore(dashboard, table);
    return dashboard;
}

export function openDayNumbers() {
    if (document.getElementById('fd-dashboard')) return;
    const table = historyTable();
    if (!table) {
        alert('⚠️ No match history table found on this page.');
        return;
    }
    const theme = readTheme(table);
    injectStyles(theme);
    addBadges(table);

    // Past meetings: FBref's, with the older ones from worldfootball.net when included (FBref's table is left alone).
    let history = matchHistory(table);
    const { teams } = history;
    const dashboard = createDashboard(history, table);
    const part = id => dashboard.querySelector(id);
    const results = part('#fd-results-area');

    // Spatial Domination, the last part of the results: the last games always, the rows picked in FBref's table while it shows
    // only those. FBref's meetings only.
    const spatialPart = el('div', { id: 'fd-spatial', class: 'fd-advice', title: SPATIAL_HINT });
    function showSpatial() {
        const count = meetings => (meetings.length ? spatial(meetings, teams) : null);
        const picked = selectedMatches(table) || [];
        const lines = { exact: count(picked.map(meeting).filter(Boolean)), any: count(lastMeetings(history.fbref)) };
        spatialPart.hidden = !lines.any;
        if (lines.any) spatialPart.innerHTML = spatialHTML(lines, teams);
    }
    const showResults = html => {
        results.innerHTML = html;
        results.append(spatialPart);
    };

    let mode = null; // of the last analysis run, so it can be redone when the history changes
    let result = null; // the analysis on screen
    let openTeam = null; // 'A' or 'B': whose dates are shown
    let powerDates = []; // of the last analysis

    function run(nextMode) {
        mode = nextMode;
        const input = /** @type {HTMLInputElement} */ (part('#fd-input')).value.trim();
        const { dd, error } = readDay(input);
        if (error) {
            results.classList.remove('fd-has-results');
            showResults(errorHTML(error));
            return;
        }
        findPower(dd);
        result = analyze(history.meetings, teams, dd, mode);
        openTeam = null;
        results.classList.add('fd-has-results');
        showResults(resultsHTML(result, { input, teams, colors: [theme.teamA, theme.teamB] }));
    }

    // Power dates: this month + the day typed, any year. Looked for on every analysis.
    function findPower(dd) {
        const power = powerDate(history.meetings, dd, new Date().getMonth());
        part('#fd-power').innerHTML = powerHTML(power);
        part('#fd-power').title = powerText(power, dd);
        savePower(history.pairKey, power);
        powerDates = power.hits.map(m => m.dateStr);
    }

    // A click on a team shows its dates; another click on it hides them.
    function toggleTeam(key) {
        openTeam = openTeam === key ? null : key;
        const n = key === 'A' ? 0 : 1;
        part('#fd-team-details').innerHTML = openTeam ? detailsHTML(key, teams[n], result.records[n], powerDates) : '';
        results.querySelectorAll('.fd-team-card').forEach(c => c.classList.toggle('fd-open', c.getAttribute('data-teamkey') === openTeam));
    }

    // Older meetings were switched on or off, accepted or rejected.
    function reload() {
        history = matchHistory(table);
        historyChanged(); // the scorebox and averages follow
        part('#fd-count').textContent = `${history.meetings.length} matches`;
        part('#fd-count-src').textContent = sourceText(history);
        if (mode !== null) run(mode);
    }
    function showWorldfootball() {
        settleWorldfootballDetour(history);
        const onDecide = () => {
            reload();
            showWorldfootball();
        };
        part('#fd-wf').replaceChildren(...worldfootballLine(history, { upcoming: readUpcoming(table), onToggle: reload, onDecide }));
    }

    showWorldfootball();
    results.append(spatialPart);
    showSpatial();
    onSelection(table, showSpatial);
    results.addEventListener('click', e => {
        const card = e.target instanceof Element && e.target.closest('.fd-team-card');
        if (card) toggleTeam(card.getAttribute('data-teamkey'));
    });
    part('#fd-analyze-exact-btn').addEventListener('click', () => run('exact'));
    part('#fd-analyze-btn').addEventListener('click', () => run('family'));
}
