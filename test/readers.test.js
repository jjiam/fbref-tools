// What every reader gets from its saved pages (FBref, xGaura, worldfootball.net), compared with what 2.31.0 read from them
// (fixtures/readers-2.31.0.json). When a site changes its pages: save a new page as fixture, fix the reader, and record.
// To record again after a change you want: RECORD=1 node --test test/readers.test.js
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { launch, fbrefContext } from './helpers/browser.js';

const src = fileURLToPath(new URL('../src', import.meta.url));
const FILE = new URL('./fixtures/readers-2.31.0.json', import.meta.url);

// One reading per kind of page, run in the page itself.
const READERS = `
import * as fbref from './adapters/fbref/index.js';
import { matchOf } from './domain/odds/watchlist/saved-matches.js';
import { readDay } from './domain/form/xgaura.js';
import { readDayPage, readH2HPage } from './domain/history/worldfootball.js';

export const daily = () => {
    const pageDate = fbref.getPageDate();
    const rows = fbref.scheduleTables().flatMap(table => {
        const compId = fbref.compIdOf(table);
        const about = { pageDate, comp: fbref.compNameOf(table), compId, women: fbref.isWomenTable(table, compId) };
        return [...table.querySelectorAll('tbody tr')].map(row => {
            const read = fbref.readRow(row, about);
            return read && matchOf(read);
        });
    });
    return { pageDate, competitions: fbref.pageCompetitions(), rows };
};
export const matchup = () => {
    const table = fbref.historyTable();
    return {
        history: fbref.readHistory(table),
        dates: fbref.historyDates(table).map(d => d.dateStr),
        upcoming: fbref.readUpcoming(table),
        women: fbref.isWomenMatchup(table),
        switcher: !!fbref.fbrefSwitcher(),
        spot: !!fbref.switcherSpot(table),
        scorebox: fbref.readScorebox().boxes.map(({ name, counts }) => ({ name, counts: counts.map(({ kind, n }) => [kind, n]) })),
    };
};
export const team = () => fbref.readTeamGames(document);
export const xgaura = () => readDay(document);
export const wfDay = () => readDayPage();
export const wfH2h = () => readH2HPage();
`;
// Saved page → its reader and the address it is opened at.
const PAGES = [
    [/^daily-(.*)\.html$/, 'daily', date => `https://fbref.com/en/matches/${date}`],
    [/^matchup-(.*)\.html$/, 'matchup', () => 'https://fbref.com/en/stathead/matchup/teams/aaaaaaaa/bbbbbbbb/x'],
    [/^team-(.*)\.html$/, 'team', () => 'https://fbref.com/en/squads/aaaaaaaa/x-Stats'],
    [/^xgaura-(.*)\.html$/, 'xgaura', () => 'https://fbref.com/xgaura'],
    [/^wf-today-(.*)\.html$/, 'wfDay', date => `https://www.worldfootball.net/matches-today/dn${date}/`],
    [/^wf-h2h-(.*)\.html$/, 'wfH2h', () => 'https://www.worldfootball.net/match-report/co1/x/ma1/a_b/head-to-head/'],
];
const files = readdirSync(new URL('./fixtures/', import.meta.url)).filter(f => f.endsWith('.html'));

let browser, bundle;
before(async () => {
    const built = await esbuild.build({
        stdin: { contents: READERS, resolveDir: src },
        bundle: true,
        write: false,
        format: 'iife',
        globalName: 'READ',
        define: { __VERSION__: '"test"' },
    });
    bundle = built.outputFiles[0].text;
    browser = await launch();
});
after(async () => {
    await browser.close();
});

const recorded = process.env.RECORD ? {} : JSON.parse(readFileSync(FILE, 'utf8'));
for (const file of files) {
    const [pattern, reader, url] = PAGES.find(([p]) => p.test(file)) || [];
    test(`reads ${file} as recorded`, async () => {
        assert.ok(reader, 'every saved page has a reader');
        const address = new URL(url(file.match(pattern)[1]));
        const route = address.hostname === 'fbref.com' ? address.pathname : address.href;
        const ctx = await fbrefContext(browser, { [route]: file });
        const page = await ctx.newPage();
        await page.goto(address.href);
        await page.evaluate(code => (0, eval)(code.replace(/^var READ/m, 'window.READ')), bundle);
        const read = await page.evaluate(name => window.READ[name](), reader);
        await ctx.close();
        if (process.env.RECORD) recorded[file] = read;
        else assert.deepEqual(JSON.parse(JSON.stringify(read)), recorded[file]);
    });
}
after(() => {
    if (!process.env.RECORD) return;
    // One line per game, so a change shows up as a readable difference.
    const lines = v => JSON.stringify(v, (k, x) => x, 0).replace(/(\{"(?:h2hKey|date|dateStr|id|compId)":)/g, '\n$1');
    writeFileSync(
        FILE,
        `{\n${Object.entries(recorded)
            .map(([f, v]) => `${JSON.stringify(f)}: ${lines(v)}`)
            .join(',\n')}\n}\n`,
    );
});
