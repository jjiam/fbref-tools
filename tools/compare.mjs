// What a change does to the pages: npm run compare                  (your files against the last commit)
//                                  npm run compare -- origin/main   (against another branch, tag or commit)
//                                  npm run compare -- --shots       (also pictures, in a new temporary folder)
//                                  npm run compare -- --all         (every line, not the 12 that say most)
// Both scripts run on the saved pages. Every element of the script, and FBref's tables and headings, is measured: place, size,
// colours, fonts, borders. A line per difference; use it for every change of how something looks, to see that only that changed.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { SCRIPT, fbrefContext, fixture, gmSet, launch, open, settled } from '../test/helpers/browser.js';
import { layoutDiff } from './layout-diff.mjs';

const MOST_LINES = 12; // for each page
const { values, positionals } = parseArgs({ allowPositionals: true, options: { shots: { type: 'boolean' }, all: { type: 'boolean' } } });

// The version to compare with is looked up among git's own branches, tags and commits: nothing typed goes to git as it is.
const GIT = ['/usr/bin/git', '/usr/local/bin/git', '/opt/homebrew/bin/git'].find(file => existsSync(file));
if (!GIT) throw new Error('git not found');
const git = (...args) => execFileSync(GIT, args, { encoding: 'utf8', maxBuffer: 2 ** 26 });
function findVersion(name) {
    if (!name) return 'HEAD';
    const refs = git('for-each-ref', '--format=%(refname:short)').split('\n');
    const commit =
        /^[0-9a-f]{7,40}$/.test(name) &&
        git('rev-list', '--all')
            .split('\n')
            .find(id => id.startsWith(name));
    const found = refs.find(r => r === name) || commit;
    if (!found) throw new Error('No such branch, tag or commit');
    return found;
}
const ref = findVersion(positionals[0]);
const before = git('show', `${ref}:dist/fbref-tools.user.js`);

// ── The pages: a game with form, xG, odds and past meetings; a day with odds ──
const DAY = '/en/matches/2026-12-17';
const GAME = '/en/stathead/matchup/teams/69d84c29/3ae11b52/x';
const PAST = '/en/stathead/matchup/teams/9eb5fbc7/01888db1/x';
const ROUTES = { [DAY]: 'daily-2026-12-17.html', [GAME]: 'matchup-braga-egnatia.html', [PAST]: 'matchup-helmond-emmen.html' };
const NOW = '2026-12-17T14:30:00';
const KICK_OFF = '2026-12-17T20:00:00.000Z';
const MOCK = [
    ['xgaura\\.com/today-predictions', fixture('xgaura-today-2026-12-17.html')],
    ['xgaura\\.com/', '<html></html>'],
];
const played = result => ({ date: '2026-12-10', utc: null, comp: 'League', venue: 'H', result, gf: '1', ga: '0', opp: 'Opponent' });
const HOME = { id: '69d84c29', name: 'Braga', path: '/en/squads/69d84c29/Braga-Stats' };
const AWAY = { id: '3ae11b52', name: 'FK Egnatia', path: '/en/squads/3ae11b52/FK-Egnatia-Stats' };
const h2h = { home: 1.85, draw: 3.05, away: 4.21 };
const dc = { homeDraw: 1.15, homeAway: 1.29, drawAway: 1.77 };
const odds = { id: '1', home: 'Braga', away: 'FK Egnatia', start: KICK_OFF, source: '1xBet', h2h, dc };

async function seed(page) {
    const at = Date.parse(`${NOW}Z`) - 36e5;
    const form = ({ path: at_, id }, results) => [id, { at, path: at_, games: [...results].map(played), next: null }];
    await gmSet(page, 'fbt_teamForm', Object.fromEntries([form(HOME, 'LWDWW'), form(AWAY, 'DDDLD')]));
    const link = { home: HOME, away: AWAY, utc: Date.parse(KICK_OFF), date: '2026-12-17', matchId: 'm', at };
    await gmSet(page, 'fbt_teamLinks', { '3ae11b52/69d84c29': link });
    await gmSet(page, 'fbt_keptOdds', { soccer_uefa_europa_conference_league: { at, dates: ['2026-12-17'], events: [odds] } });
}

// FBref's own styles are not in the saved pages: its indent, and the colours of a dark page.
const INDENT = 'body{margin:0;font-family:Arial,sans-serif}.table_wrapper{padding:0 20px}';
const DARK = 'body,table,td,th{background:#181818!important;color:#ddd!important}a{color:#8ab4ff!important}';

const star = page => page.locator('.fd-save-btn').nth(3).click();
const VIEWS = [
    { name: 'head-to-head', url: GAME },
    { name: 'head-to-head, narrow', url: GAME, width: 1000 },
    { name: 'head-to-head, dark', url: GAME, css: DARK },
    { name: 'Day Numbers', url: PAST, act: analyse },
    { name: 'Day Numbers, dark', url: PAST, act: analyse, css: DARK },
    { name: 'Astro', url: GAME, act: page => page.click('#fd-astro-btn') },
    { name: 'matches', url: DAY },
    { name: 'watchlist', url: DAY, act: page => star(page).then(() => page.click('#fd-watchlist-trigger')) },
    {
        name: 'settings',
        url: DAY,
        act: async page => {
            await page.click('#fd-watchlist-trigger');
            await page.click('#fd-saved-list-panel button[title^="Settings"]');
        },
    },
];

async function analyse(page) {
    await page.click('#fd-btn');
    await page.fill('#fd-input', '13');
    await page.click('#fd-analyze-btn');
}

// ── Measuring ──
// Runs in the page. An element's key is the way to it, by ids, classes and position among its like.
function measureAll() {
    const LOOKS = 'color backgroundColor backgroundImage font borderRadius textAlign opacity'.split(' ');
    const SIDES = ['Top', 'Right', 'Bottom', 'Left'];
    // The border, once when all sides are the same; an invisible one is "none", whatever its colour.
    const borderOf = style => {
        const sides = SIDES.map(s => (Number.parseFloat(style[`border${s}Width`]) ? style[`border${s}`] : 'none'));
        return new Set(sides).size === 1 ? sides[0] : SIDES.map((s, i) => `${s.toLowerCase()} ${sides[i]}`).join(', ');
    };
    const ours = '[id^="fd-"], [class^="fd-"], [class*=" fd-"], [id^="fa-"], [class^="fa-"], [class*=" fa-"]';
    const name = e => (e.id ? `#${e.id}` : e.tagName.toLowerCase() + [...e.classList].map(c => `.${c}`).join(''));
    const keys = new Map();
    const seen = new Map();
    const keyOf = e => {
        if (!keys.has(e)) {
            const parent = e.parentElement?.closest(ours);
            const key = e.id ? `#${e.id}` : `${parent ? `${keyOf(parent)} ` : ''}${name(e)}`;
            const n = (seen.get(key) || 0) + 1;
            seen.set(key, n);
            keys.set(e, n > 1 ? `${key}[${n}]` : key);
        }
        return keys.get(e);
    };
    const all = document.querySelectorAll(`${ours}, :is(${ours}) *, h1, h2, table`);
    const measured = new Set(all);
    // Its place within the measured element around it, so what only moves along with that one is not told again.
    const around = e => {
        let parent = e.parentElement;
        while (parent && !measured.has(parent)) parent = parent.parentElement;
        return parent ? parent.getBoundingClientRect() : { x: -window.scrollX, y: -window.scrollY };
    };
    return [...all].map(e => {
        const { x, y, width, height } = e.getBoundingClientRect();
        const from = around(e);
        const style = getComputedStyle(e);
        const look = { border: borderOf(style), ...Object.fromEntries(LOOKS.map(l => [l, style[l]])) };
        return { key: keyOf(e), box: [x - from.x, y - from.y, width, height], look };
    });
}

async function measure(browser, script, { url, act, css = '', width = 1400 }, shot) {
    const ctx = await fbrefContext(browser, ROUTES, { now: NOW });
    const start = async page => {
        await page.setViewportSize({ width, height: 1000 });
        await page.addStyleTag({ content: INDENT + css });
        await seed(page);
    };
    const { page, errors } = await open(ctx, `https://fbref.com${url}`, { before: start, mock: MOCK, script });
    if (errors.length) throw new Error(errors.join('\n'));
    await settled(page, 900);
    if (act) await act(page);
    await settled(page, 900);
    await page.addStyleTag({ content: '*{transition:none!important;animation:none!important;caret-color:transparent!important}' });
    await page.mouse.move(1, 1);
    const elements = await page.evaluate(measureAll);
    if (shot) await page.screenshot({ path: shot, fullPage: true });
    await ctx.close();
    return elements;
}

const shots = values.shots ? mkdtempSync(path.join(os.tmpdir(), 'compare-')) : null;
const picture = (view, when) => shots && path.join(shots, `${view.name.replace(/\W+/g, '-')}-${when}.png`);

const browser = await launch();
try {
    console.log(`Your files (built) against ${ref}:\n`);
    const results = await Promise.all(
        VIEWS.map(async view => {
            const [old, now] = await Promise.all([
                measure(browser, before, view, picture(view, 'before')),
                measure(browser, SCRIPT, view, picture(view, 'after')),
            ]);
            return { view, count: now.length, lines: layoutDiff(old, now) };
        }),
    );
    for (const { view, count, lines } of results) {
        console.log(`${view.name}: ${lines.length ? 'different' : `the same (${count} elements)`}`);
        const shown = values.all ? lines : lines.slice(0, MOST_LINES);
        for (const line of shown) console.log(`   ${line}`);
        if (lines.length > shown.length) console.log(`   … ${lines.length - shown.length} more (--all)`);
    }
    if (shots) console.log(`\nPictures: ${shots}`);
} finally {
    await browser.close();
}
