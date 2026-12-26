// What the three users of match history show — the Day Numbers panel (exact, family and power numbers, advice, badges), the
// head-to-head average and the scorebox — compared with what 2.27.1 showed (fixtures/history-uses-2.27.1.json).
// (Since 3.2.0 the page knows Sunderland v Forest without a kick-off, so its average lists the home team first.)
// The file is a record, not a target: RECORD=1 rewrites it, only when a change on screen is wanted.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { launch, fbrefContext, open } from './helpers/browser.js';

const FILE = new URL('./fixtures/history-uses-2.27.1.json', import.meta.url);
const WF = 'https://www.worldfootball.net';
const H2H = '/match-report/co50/netherlands-eerste-divisie/ma12136399/fc-emmen_helmond-sport/head-to-head/';
const PAGES = {
    'Sunderland–Forest': ['/en/stathead/matchup/teams/e4a775cb/8ef52968/x', 'matchup-sunderland-forest.html'],
    'Trabzonspor–Kocaelispor': ['/en/stathead/matchup/teams/c8ad3091/37fcbb73/x', 'matchup-trabzonspor-kocaelispor.html'],
    'Oxford–Doncaster': ['/en/stathead/matchup/teams/aaaaaaaa/bbbbbbbb/x', 'matchup-oxford-doncaster.html'],
    'Braga–Egnatia (never met)': ['/en/stathead/matchup/teams/69d84c29/3ae11b52/x', 'matchup-braga-egnatia.html'],
    'Helmond–Emmen': ['/en/stathead/matchup/teams/9eb5fbc7/01888db1/x', 'matchup-helmond-emmen.html'],
    'Helmond–Emmen with worldfootball': ['/en/stathead/matchup/teams/9eb5fbc7/01888db1/x', 'matchup-helmond-emmen.html', true],
};

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

// Everything the three users show on one page: every day 1–31, both analyses.
function collect() {
    const text = n => (n ? n.innerText.replace(/\s+/g, ' ').trim() : null);
    const $ = s => document.querySelector(s);
    const sides = () => ({
        average: text($('.fd-h2h-avg')),
        averageTips: [...document.querySelectorAll('.fd-h2h-avg [title]')].map(n => n.getAttribute('title')),
        scorebox: text($('#sb_h2h')),
        scoreboxTips: [...document.querySelectorAll('#sb_h2h [title]')].map(n => n.getAttribute('title')),
    });
    const out = { before: sides() };
    $('#fd-btn').click();
    out.parsed = text($('.fd-parsed'));
    out.line = text($('#fd-wf'));
    out.badges = [...document.querySelectorAll('.fd-badge')].map(b => `${b.textContent} ${b.title}`);
    out.days = {};
    for (let d = 1; d <= 31; d++) {
        for (const [mode, btn] of [
            ['exact', '#fd-analyze-exact-btn'],
            ['family', '#fd-analyze-btn'],
        ]) {
            $('#fd-input').value = String(d);
            $(btn).click();
            $('#fd-spatial').remove(); // newer than the record (3.10.0)
            const cards = [...document.querySelectorAll('.fd-team-card')];
            const details = cards.map(c => {
                c.click();
                return text($('#fd-team-details'));
            });
            const venues = [...document.querySelectorAll('.fd-hist .fd-venue')].map(v => v.title);
            out.days[`${d} ${mode}`] = [text($('#fd-results-area')), text($('#fd-power')), $('#fd-power').title, details, venues];
        }
    }
    out.after = sides();
    out.power = JSON.parse(window.__gm.fbt_powerDates || 'null');
    return out;
}

test('DD numbers, averages and scorebox show what 2.27.1 showed, for every day on six pages', async () => {
    const now = {};
    for (const [name, [path, file, older]] of Object.entries(PAGES)) {
        const ctx = await fbrefContext(browser, { [path]: file, [WF + H2H]: 'wf-h2h-emmen-helmond.html' }, { now: '2026-12-14T09:00:00' });
        if (older) await (await open(ctx, WF + H2H)).page.close();
        const { page, errors } = await open(ctx, 'https://fbref.com' + path);
        now[name] = await page.evaluate(collect);
        assert.deepEqual(errors, []);
        await ctx.close();
    }
    if (process.env.RECORD) writeFileSync(FILE, `${JSON.stringify(now, null, 1)}\n`);
    const then = JSON.parse(readFileSync(FILE, 'utf8'));
    for (const name of Object.keys(PAGES)) assert.deepEqual(now[name], then[name], name);
});
