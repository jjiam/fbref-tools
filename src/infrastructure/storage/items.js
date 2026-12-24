// Everything the script saves: each item's name, what it holds, and how to tell a good value from a damaged one.
// Reading (storage.js) leaves out what doesn't fit, so code elsewhere can rely on the shapes below, whatever is in
// Violentmonkey. All of it is per installation: a new computer starts with the defaults.

// ── What a value may be ──
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const text = v => typeof v === 'string';
const number = v => typeof v === 'number' && Number.isFinite(v);
const flag = v => typeof v === 'boolean';
const optional = fits => v => v === undefined || v === null || fits(v);
const oneOf =
    (...values) =>
    v =>
        values.includes(v);
const listOf = fits => v => Array.isArray(v) && v.every(entry => fits(entry));
const mapOf = fits => v => isMap(v) && Object.values(v).every(entry => fits(entry));
// An object with at least these fields.
const shape = fields => v => isMap(v) && Object.entries(fields).every(([name, fits]) => fits(v[name]));

// ── Kinds of items: read(value) → what is good of it ──
// Entries by key; a bad entry is left out.
const entries = fits => ({
    read: v => (isMap(v) ? Object.fromEntries(Object.entries(v).filter(([, entry]) => fits(entry))) : {}),
});
// A list; a bad entry is left out.
const list = fits => ({ read: v => (Array.isArray(v) ? v.filter(entry => fits(entry)) : []) });
// A default that is a list is copied, so nobody changes the original. (Not structuredClone: in Firefox a script may get
// an object of the page back from it, which it is not allowed to use.)
const fresh = standard => (Array.isArray(standard) ? [...standard] : standard);
// Settings: { field: [default, fits] }; a bad or missing field gets its default, an unknown one is left out.
const settings = fields => ({
    read: v =>
        Object.fromEntries(
            Object.entries(fields).map(([name, [standard, fits]]) => [name, isMap(v) && fits(v[name]) ? v[name] : fresh(standard)]),
        ),
});
// One thing that is there or not: null unless it is whole.
const single = fits => ({ read: v => (fits(v) ? v : null) });

const prices = names => optional(shape(Object.fromEntries(names.map(n => [n, number]))));
const ODDS = { h2h: prices(['home', 'draw', 'away']), dc: prices(['homeDraw', 'homeAway', 'drawAway']) };
const teamLink = shape({ id: text, name: text, path: text });

export const ITEMS = {
    // ── Yours ──
    // Saved matches; id = "<date>|<competition>|<home>|<away>"
    // (never expires: damaged extras are left out, not the match)
    watchlist: {
        read: v => {
            const texts = ['date', 'comp', 'home', 'away', 'time', 'score', 'notes', 'url'];
            const extras = {
                ...Object.fromEntries(texts.map(n => [n, text])),
                power: shape({ date: text, count: number }),
                odds: shape(ODDS),
            };
            const good = m => Object.fromEntries(Object.entries(m).filter(([name, value]) => !extras[name] || extras[name](value)));
            return list(shape({ id: text }))
                .read(v)
                .map(good);
        },
    },
    // "<match id>": "1" | "X" | "2" | "1X" | "12" | "X2"
    selectedOdds: entries(text),
    // "<team id>/<team id>": head-to-head pages with a power date (7 days)
    powerDates: entries(shape({ powerDate: text, count: number, savedAt: number })),
    oddsSettings: settings({
        enabled: [true, flag],
        autoFetch: [false, flag],
        // The keys are kept in Violentmonkey only.
        apiKey: ['', text],
        oddspapiKey: ['', text],
        // Bookmaker for both providers; the other one is the fallback.
        book: ['1xbet', oneOf('1xbet', 'marathonbet')],
        // Exceptions: leagues never fetched, whatever the switches say.
        disabled: [[], listOf(text)],
        // "All leagues on the page": Fetch odds covers every covered league on the page (exceptions aside).
        // Off: leagues are bought one at a time with the Odds button on their headings.
        allLeagues: [true, flag],
        // Women's competitions are fetched too, unless switched off.
        includeWomen: [true, flag],
    }),
    // Which xG columns: 'full' = HxG, AxG, xGdiff; 'basic' = HxG, AxG; 'off' = none (and nothing is asked from xGaura)
    xgSettings: settings({ show: ['full', oneOf('full', 'basic', 'off')] }),
    worldfootballSettings: settings({ include: [true, flag] }),
    placeSettings: settings({ osm: [true, flag] }),
    matchBrowser: settings({ on: [false, flag] }),
    // "<FBref name, lower case>": the names you taught the script for it
    teamNames: entries(listOf(text)),
    // "<venue, lower case>": your own coordinates for it
    venueFixes: entries(shape({ lat: number, lon: number })),

    // ── Bought ──
    // "<league key>": all its upcoming games and those of the last 7 days; dates: the page dates it was bought for
    // (paid for: one damaged game must not cost the whole league)
    keptOdds: {
        read: v => {
            const leagues = entries(shape({ at: number, dates: listOf(text), events: Array.isArray })).read(v);
            const game = shape({ home: text, away: text, start: text, source: text, ...ODDS });
            return Object.fromEntries(Object.entries(leagues).map(([key, lg]) => [key, { ...lg, events: lg.events.filter(game) }]));
        },
    },
    oddsCredits: single(shape({ remaining: number, at: number })),
    oddspapiCredits: single(shape({ limit: number, used: number, at: number })),

    // ── Read from other sites, and read again when needed ──
    // "<date>": worldfootball day lists (7 days)
    worldfootballDays: entries(shape({ at: number, games: listOf(shape({ id: text, h: text, a: text, u: text })) })),
    // "<their team id>/<their team id>": worldfootball head-to-head lists, the FBref pages they belong to, your decisions
    worldfootballLists: entries(
        shape({
            at: number,
            url: text,
            teams: v => Array.isArray(v) && v.length === 2 && v.every(shape({ id: text, name: text })),
            matches: listOf(shape({ date: text, home: text, away: text, hg: number, ag: number })),
            fbrefPairs: optional(listOf(text)),
            accepted: optional(mapOf(mapOf(text))),
        }),
    ),
    // The trip to worldfootball in progress (3 hours)
    worldfootballTrip: single(shape({ at: number, pairKey: optional(text), teams: listOf(text) })),
    // "<date>": xGaura lists (7 days)
    xgDays: entries(shape({ at: number, from: text, games: listOf(shape({ id: text, h: text, a: text, xh: number, xa: number })) })),
    // "<team id>/<team id>": both teams' links, from the day's matches (7 days)
    teamLinks: entries(shape({ at: number, home: teamLink, away: teamLink })),
    // "<team id>": results read from its FBref page
    teamForm: entries(shape({ at: number, path: text, games: listOf(shape({ date: text, result: text })), next: optional(number) })),
    // "<team id>": its home grounds, from Wikidata
    venueTeams: entries(shape({ at: number, team: optional(shape({ grounds: listOf(shape({ names: listOf(text) })) })) })),
    // "<venue>|<team id>": where it was found
    venues: entries(shape({ level: text, at: number })),

    // ── The script's own ──
    // Spacing and pause of requests to FBref
    fbrefRequests: settings({ lastAt: [0, number], pausedUntil: [0, number] }),
    install: settings({ schema: [0, number], version: ['', text] }),
};
