// Test helpers: open the built userscript on fixture pages in a real browser (Playwright).
// No site is contacted: requests to fbref.com and worldfootball.net are answered from
// test/fixtures, and every other request is blocked. The Odds API is replaced by a stand-in.
//
// Violentmonkey storage belongs to the script, not to a site, so the stand-in keeps it in
// Node (one store per browser context) and hands a copy to every page the script runs on.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';

// Every page test runs in one time zone, here and in the page, whatever the computer's: "now" and shown times are local.
// A test about time zones asks for another one (fbrefContext, tz).
process.env.TZ = 'UTC';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const SCRIPT = readFileSync(path.join(root, 'dist/fbref-tools.user.js'), 'utf8');
export const fixture = name => readFileSync(path.join(root, 'test/fixtures', name), 'utf8');

// What the script still has to do on this page: its timers, its own requests to FBref, and saves on their way to the store
// (answers of other sites come by timer, see below). __quiet(ms) waits until none of that is left; timers longer than ms
// don't count, nor do intervals. Three calm looks in a row, each after the tab locks have had their turn.
const WATCH = `
if (!window.__quiet) {
  const start = window.setTimeout.bind(window), stop = window.clearTimeout.bind(window), load = window.fetch.bind(window);
  const timers = new Map(), others = new Set();
  const until = promise => { others.add(promise); const done = () => others.delete(promise); promise.then(done, done); return promise; };
  window.setTimeout = (fn, ms = 0, ...args) => {
    const id = start(() => { timers.delete(id); fn(...args); }, ms);
    timers.set(id, ms);
    return id;
  };
  window.clearTimeout = id => { timers.delete(id); stop(id); };
  window.fetch = (...args) => until(load(...args).then(res => {
    const text = res.text.bind(res);
    res.text = () => until(text());
    return res;
  }));
  const push = window.__gmPush;
  window.__gmPush = (k, s) => until(push(k, s));
  window.__quiet = async longest => {
    const busy = () => others.size || [...timers.values()].some(ms => ms <= longest);
    const end = performance.now() + 20000;
    for (let calm = 0; calm < 3; calm = busy() ? 0 : calm + 1) {
      if (performance.now() > end) throw new Error('Still busy after 20 s: ' + others.size + ' requests or saves, timers of ' + [...timers.values()] + ' ms');
      await navigator.locks.query();
      await new Promise(r => start(r, 5));
    }
  };
}`;

// GM_* stand-ins. Reads come from window.__gm (filled from the context's store);
// writes go to both. GM_xmlhttpRequest answers like The Odds API from window.__API.
const GM_STUB = `
${WATCH}
window.__gm = window.__gm || {};
window.GM_getValue = (k, d) => (k in window.__gm ? JSON.parse(window.__gm[k]) : d);
window.GM_setValue = (k, v) => { const s = JSON.stringify(v); window.__gm[k] = s; window.__gmPush(k, s); };
window.GM_deleteValue = k => { delete window.__gm[k]; window.__gmPush(k, null); };
window.GM_listValues = () => Object.keys(window.__gm);
window.__heard = [];
window.GM_addValueChangeListener = (key, fn) => window.__heard.push([key, fn]);
window.GM_openInTab = (u, o) => { (window.__tabs = window.__tabs || []).push({ u, o }); };
window.__reqs = []; window.__credits = 500; window.__API = window.__API || {};
window.__MOCK = window.__MOCK || [];
window.__OPAPI = window.__OPAPI || {}; window.__opUsed = 0;
window.GM_xmlhttpRequest = o => {
  const u = new URL(o.url);
  // xGaura lists (asked by every daily page) are kept apart, so request counts in odds tests stay as they were.
  (u.host === 'www.xgaura.com' ? (window.__xgReqs = window.__xgReqs || []) : window.__reqs).push({ host: u.host, path: u.pathname, params: Object.fromEntries(u.searchParams), key: o.headers['x-api-key'] || null, url: decodeURIComponent(o.url) });
  if (u.host === 'api.oddspapi.io') {
    const p = Object.fromEntries(u.searchParams);
    if (u.pathname === '/v4/account') {
      const sub = { subscription_id: 's1', request_limit: 250, request_count: window.__opUsed, bookmakers: { pinnacle: {}, bet365: {}, williamhill: {} } };
      setTimeout(() => o.onload({ status: 200, responseText: JSON.stringify({ current_subscription_id: 's1', subscriptions: [sub] }), responseHeaders: '' }), 5);
      return;
    }
    window.__opUsed += 1;
    const ids = String(p.tournamentIds || '').split(',').map(Number);
    // A fixture prices every bookmaker asked for, unless it lists only some (f.only).
    const list = ids.flatMap(id => (window.__OPAPI[id] || []).map(f => ({ ...f, bookmakerOdds: !f.only || f.only.includes(p.bookmaker) ? { [p.bookmaker]: f.bookmakerOdds.pinnacle } : {} })));
    setTimeout(() => o.onload({ status: 200, responseText: JSON.stringify(list), responseHeaders: '' }), 5);
    return;
  }
  if (u.host !== 'api.the-odds-api.com') {
    const hit = window.__MOCK.find(([re]) => new RegExp(re).test(decodeURIComponent(o.url)));
    setTimeout(() => o.onload({ status: hit ? 200 : 404, responseText: hit && typeof hit[1] === 'string' ? hit[1] : JSON.stringify(hit ? hit[1] : {}), responseHeaders: '' }), 5);
    return;
  }
  const league = u.pathname.split('/')[3];
  const cost = u.pathname === '/v4/sports' ? 0 : (u.searchParams.get('markets') || '').split(',').length; // the list of sports is free
  window.__credits -= cost;
  setTimeout(() => o.onload({
    status: 200,
    responseText: JSON.stringify(window.__API[league] || []),
    responseHeaders: 'x-requests-remaining: ' + window.__credits + '\\r\\nx-requests-used: ' + (500 - window.__credits),
  }), 5);
};
`;

export async function launch() {
    const executablePath = process.env.CHROME_PATH || (process.env.CI ? undefined : '/usr/bin/google-chrome');
    return chromium.launch({
        executablePath,
        args: ['--no-sandbox', '--disable-background-networking', '--no-pings', '--disable-component-update'],
    });
}

// A browser context where pages come from fixtures.
//   routes: { '/en/matches/2026-12-13': 'daily-….html', 'https://www.worldfootball.net/matches-today/': 'wf-….html' }
//   (fbref.com paths on their own; other sites with their origin)
export async function fbrefContext(browser, routes, { now = '2026-12-13T09:00:00', tz = 'UTC', acceptDownloads = false } = {}) {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, timezoneId: tz, locale: 'en-US', acceptDownloads });
    ctx.__gm = {};
    await ctx.exposeBinding('__gmPush', (src, k, s) => {
        if (s === null) delete ctx.__gm[k];
        else ctx.__gm[k] = s;
    });
    // Statements run in the page, for `npm run coverage` (tools/coverage.mjs).
    if (process.env.COVERAGE_HITS) await ctx.exposeBinding('__hit', (src, n) => globalThis.__hit(n));
    await ctx.route('**/*', route => {
        const u = new URL(route.request().url());
        const known = ['fbref.com', 'www.worldfootball.net', 'cdn.jsdelivr.net'];
        if (!known.includes(u.hostname)) return route.abort();
        const name = routes[u.hostname === 'fbref.com' ? u.pathname : u.origin + u.pathname];
        if (!name && u.hostname !== 'fbref.com' && u.hostname !== 'www.worldfootball.net')
            return route.fulfill({ status: 404, body: 'not found' });
        const type = name && name.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8';
        return route.fulfill({
            status: 200,
            contentType: type,
            headers: { 'access-control-allow-origin': '*' },
            body: name ? fixture(name) : '<!doctype html><html><body><h1>Not in fixtures</h1></body></html>',
        });
    });
    ctx.__now = now;
    return ctx;
}

// Runs the userscript on the page that is loaded now (after a navigation).
// mock: [[regex source, JSON body or page text], ...] answers for other sites (Wikidata, OpenStreetMap, xGaura).
// script: another version than the built one, for `npm run compare`.
export async function runScript(page, { before, api, mock, oddspapi, script = SCRIPT } = {}) {
    const ctx = page.context();
    await page.waitForLoadState('domcontentloaded');
    await page.evaluate(
        ([stub, store]) => {
            window.__gm = store;
            (0, eval)(stub);
        },
        [GM_STUB, ctx.__gm],
    );
    if (api)
        await page.evaluate(a => {
            window.__API = a;
        }, api);
    if (oddspapi)
        await page.evaluate(a => {
            window.__OPAPI = a;
        }, oddspapi);
    if (mock)
        await page.evaluate(m => {
            window.__MOCK = m;
        }, mock);
    if (before) await before(page);
    await page.addScriptTag({ content: script });
    await settled(page, 400);
}

// Waits until the script has nothing left to do on this page: nothing asked for, nothing about to start, all saved.
// Its longest pause between two requests is 3 seconds; timers longer than `longest` ms are not waited for.
export const settled = (page, longest = 3000) => page.evaluate(ms => window.__quiet(ms), longest);

// Opens a page and runs the userscript on it. `before(page)` can seed storage first.
export async function open(ctx, url, opts = {}) {
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.clock.setFixedTime(new Date(ctx.__now));
    await page.goto(url);
    await runScript(page, opts);
    return { page, errors };
}

// Clicks something that leaves the page, then runs the userscript on the new page.
export async function follow(page, locator) {
    await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), locator.click()]);
    await page.waitForLoadState('domcontentloaded');
    await runScript(page);
}

export const gmGet = (page, key) => page.evaluate(k => (k in window.__gm ? JSON.parse(window.__gm[k]) : null), key);
export const gmSet = (page, key, v) => page.evaluate(([k, val]) => window.GM_setValue(k, val), [key, v]);
// Another tab saves a value: it lands in storage and this page's listeners hear of it.
export const fromOtherTab = (page, key, v) =>
    page.evaluate(
        ([k, val]) => {
            const old = window.GM_getValue(k);
            window.GM_setValue(k, val);
            window.__heard.filter(([name]) => name === k).forEach(([, fn]) => fn(k, old, val, true));
        },
        [key, v],
    );
export const gmClear = page =>
    page.evaluate(() => {
        for (const k of Object.keys(window.__gm)) {
            delete window.__gm[k];
            window.__gmPush(k, 'null');
        }
    });

// The Odds API-style event with three bookmakers.
// An OddsPapi fixture (verbosity 3) with full-time result prices [1, X, 2] from "pinnacle".
export function opFixture(home, away, tournamentId, start, [h, d, a], i = 0, only = null) {
    const outcome = price => ({ price, players: { 0: { price, active: true } } });
    return {
        fixtureId: `id${tournamentId}${i}`,
        participant1Name: home,
        participant2Name: away,
        tournamentId,
        statusId: 0,
        startTime: start.replace('Z', '.000Z'),
        bookmakerOdds: { pinnacle: { markets: { 101: { outcomes: { 101: outcome(h), 102: outcome(d), 103: outcome(a) } } } } },
        ...(only ? { only } : {}),
    };
}

export function event(home, away, i, start = '2026-12-13T14:00:00Z') {
    const bookmakers = [
        ['onexbet', '1xBet', 0],
        ['marathonbet', 'Marathon Bet', 0.05],
        ['betfair', 'Betfair', 0.1],
    ].map(([key, title, k]) => ({
        key,
        title,
        markets: [
            {
                key: 'h2h',
                outcomes: [
                    { name: home, price: +(2.0 + i * 0.1 + k).toFixed(2) },
                    { name: away, price: +(3.5 + i * 0.1 + k).toFixed(2) },
                    { name: 'Draw', price: +(3.3 + k).toFixed(2) },
                ],
            },
        ],
    }));
    return { id: `ev${i}`, sport_key: 'x', commence_time: start, home_team: home, away_team: away, bookmakers };
}
