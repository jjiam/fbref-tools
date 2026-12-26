// Module dependency graph of src/, read from the import statements (docs/refactor.md).
//   node tools/mdg.js           report
//   node tools/mdg.js --names   also list the fd- names (CSS classes, element IDs) that modules share
//   node tools/mdg.js --check   exit 1 on import cycles between modules or files, or broken boundaries
//   --root <folder>             another checkout
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ascending } from '../src/shared/order.js';

const args = process.argv.slice(2);
const at = args.indexOf('--root');
const root = at >= 0 ? path.resolve(args[at + 1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'src');

// The module a file belongs to. features/<name> is the layout before the refactor.
const GROUPED = ['domain', 'adapters', 'infrastructure', 'features'];
function moduleOf(file) {
    const p = file.split('/');
    if (file === 'main.js') return 'pages';
    return GROUPED.includes(p[0]) && p.length > 2 ? `${p[0]}/${p[1]}` : p[0];
}

// What each group, or a single module, may import besides itself. Folders not listed here are not checked.
// domain/past-meetings is data: it may not know the features that use it.
const MAY_USE = {
    infrastructure: ['infrastructure'],
    shared: ['infrastructure'],
    adapters: ['infrastructure', 'shared'],
    'match-browser': ['infrastructure', 'shared', 'adapters'],
    'domain/past-meetings': ['infrastructure', 'shared', 'adapters'],
    'domain/hidden-names': ['infrastructure', 'shared', 'adapters'],
    'domain/form': ['infrastructure', 'shared', 'adapters'],
    'domain/day-numbers': ['infrastructure', 'shared', 'adapters', 'domain/past-meetings'],
    'domain/meetings-summary': ['infrastructure', 'shared', 'adapters', 'domain/past-meetings'],
    domain: ['infrastructure', 'shared', 'adapters', 'match-browser', 'domain'],
    astro: ['infrastructure', 'shared', 'adapters'],
    pages: ['infrastructure', 'shared', 'adapters', 'match-browser', 'domain', 'astro'],
};
const groupOf = module => module.split('/')[0];

// FBref's addresses and markup are known to adapters/fbref only, so a change on their side is one place to fix.
const FBREF_ONLY =
    /data-stat|data-venue|stats_table|table_wrapper|section_heading|scorebox_|sb_h2h|matchlogs_for|\/en\\?\/(?:matches|squads|comps|stathead)/;
const withoutComments = code => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

// ── Read the files ──
const files = readdirSync(src, { recursive: true })
    .map(f => String(f).split(path.sep).join('/'))
    .filter(f => f.endsWith('.js'))
    .sort(ascending);
const known = new Set(files);
const text = new Map(files.map(f => [f, readFileSync(path.join(src, f), 'utf8')]));
const edges = [];
for (const file of files) {
    const seen = new Set();
    const imports = [
        ...text.get(file).matchAll(/^(?:import|export)\b[^;'"=(]*['"](\.[^'"]+)['"]/gm),
        ...text.get(file).matchAll(/\bimport\(\s*['"](\.[^'"]+)['"]/g),
    ];
    for (const [, spec] of imports) {
        const to = path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
        if (!known.has(to)) throw new Error(`${file} imports ${spec}: no such file`);
        if (!seen.has(to)) edges.push([file, to]);
        seen.add(to);
    }
}

// ── Graph ──
// Groups of nodes that can all reach each other (Tarjan); only groups of two or more are cycles.
function cycles(nodes, links) {
    const next = new Map(nodes.map(n => [n, []]));
    links.forEach(([a, b]) => a !== b && next.get(a).push(b));
    const index = new Map();
    const low = new Map();
    const stack = [];
    const found = [];
    const visit = n => {
        index.set(n, index.size);
        low.set(n, index.get(n));
        stack.push(n);
        for (const m of next.get(n)) {
            if (!index.has(m)) {
                visit(m);
                low.set(n, Math.min(low.get(n), low.get(m)));
            } else if (stack.includes(m)) low.set(n, Math.min(low.get(n), index.get(m)));
        }
        if (low.get(n) !== index.get(n)) return;
        const group = stack.splice(stack.indexOf(n));
        if (group.length > 1) found.push(group.sort(ascending));
    };
    nodes.forEach(n => index.has(n) || visit(n));
    return found;
}

// Do a module's files hang together through their own imports?
function pieces(members, links) {
    const left = new Set(members);
    let n = 0;
    while (left.size) {
        n++;
        const todo = [left.values().next().value];
        left.delete(todo[0]);
        while (todo.length) {
            const f = todo.pop();
            for (const [a, b] of links) {
                const other = a === f ? b : b === f ? a : null;
                if (other && left.delete(other)) todo.push(other);
            }
        }
    }
    return n;
}

// index.js files only pass names on: they count for the checks, not for the measurements.
const isIndex = f => path.posix.basename(f) === 'index.js';
const real = files.filter(f => !isIndex(f));
const modules = new Map();
real.forEach(f => modules.set(moduleOf(f), [...(modules.get(moduleOf(f)) || []), f]));

// "a, b as c," → ['a', 'b']
const listed = names =>
    names
        .split(',')
        .map(n => n.trim().split(/\s/)[0])
        .filter(Boolean);

// An import of a name through an index.js is counted as an import of the file the name comes from.
function direct() {
    const out = new Map();
    const add = (a, b) => out.set(`${a} ${b}`, [a, b]);
    for (const [a, b] of edges) {
        if (isIndex(a)) continue;
        if (!isIndex(b)) {
            add(a, b);
            continue;
        }
        const from = new Map();
        for (const [, names, spec] of text.get(b).matchAll(/export\s*\{([^}]*)\}\s*from\s*'([^']+)'/g))
            listed(names).forEach(n => from.set(n, path.posix.join(path.posix.dirname(b), spec)));
        for (const [, names, spec] of text.get(a).matchAll(/(?:import|export)\s*\{([^}]*)\}\s*from\s*'([^']+)'/g)) {
            if (path.posix.normalize(path.posix.join(path.posix.dirname(a), spec)) !== b) continue;
            for (const n of listed(names)) if (from.has(n)) add(a, from.get(n));
        }
    }
    return [...out.values()];
}
const links = direct();
const inside = links.filter(([a, b]) => moduleOf(a) === moduleOf(b));

// Modularization quality (Mancoridis et al. 1998): average density inside modules minus average density between them.
function quality() {
    const k = modules.size;
    const count = m => modules.get(m).length;
    let within = 0;
    for (const m of modules.keys()) within += inside.filter(([a]) => moduleOf(a) === m).length / count(m) ** 2;
    let between = 0;
    for (const [a, b] of links) if (moduleOf(a) !== moduleOf(b)) between += 1 / (2 * count(moduleOf(a)) * count(moduleOf(b)));
    return within / k - (k > 1 ? between / ((k * (k - 1)) / 2) : 0);
}

// ── Checks ──
const moduleLinks = edges.map(([a, b]) => [moduleOf(a), moduleOf(b)]);
const problems = [
    ...cycles([...new Set(files.map(moduleOf))], moduleLinks).map(c => `cycle between modules: ${c.join(', ')}`),
    ...cycles(files, edges).map(c => `cycle between files: ${c.join(', ')}`),
];
for (const [a, b] of edges) {
    const [from, to] = [moduleOf(a), moduleOf(b)];
    if (from === to) continue;
    const allowed = MAY_USE[from] || MAY_USE[groupOf(from)];
    if (allowed && MAY_USE[groupOf(to)] && !allowed.includes(groupOf(to)) && !allowed.includes(to))
        problems.push(`${a} may not import ${b}`);
    if (known.has(`${to}/index.js`) && b !== `${to}/index.js`) problems.push(`${a} must import ${to}/index.js, not ${b}`);
}
for (const f of real) {
    if (moduleOf(f) === 'adapters/fbref') continue;
    const found = withoutComments(text.get(f)).match(FBREF_ONLY);
    if (found) problems.push(`${f} knows a detail of FBref's pages (${found[0]}): it belongs in adapters/fbref`);
}

// Each saved item has one file that reads and writes it; the others ask that file.
const savedIn = new Map();
for (const f of real) {
    if (groupOf(moduleOf(f)) === 'infrastructure') continue;
    // read('…'), write('…'), and keep('…'), place-store.js's own way to write
    for (const [, item] of withoutComments(text.get(f)).matchAll(/(?<![.\w])(?:read|write|keep)\(\s*'(\w+)'/g))
        savedIn.set(item, (savedIn.get(item) || new Set()).add(f));
}
for (const [item, users] of savedIn)
    if (users.size > 1) problems.push(`"${item}" is read or saved by ${[...users].join(' and ')}: one file should, for the others`);

// The table "Storage keys" in docs/guide.md names that file.
const guide = readFileSync(path.join(src, '../docs/guide.md'), 'utf8');
for (const [item, [file]] of [...savedIn].map(([name, users]) => /** @type {const} */ ([name, [...users]])))
    if (!new RegExp(`^\\| \`fbt_${item}\` .*\`${file}\` \\|$`, 'm').test(guide))
        problems.push(`docs/guide.md, Storage keys: "${item}" should name ${file}`);

// Colours used by more than one file, layers, and putting styles on a page are in look.js (theme.js reads FBref's colours).
const LOOK = 'infrastructure/dom/look.js';
const usedIn = new Map();
for (const f of real) {
    if (f === LOOK || f === 'infrastructure/dom/theme.js') continue;
    const code = withoutComments(text.get(f));
    for (const [colour] of code.matchAll(/#(?:[0-9a-f]{6}|[0-9a-f]{3})\b(?![\w-])/gi))
        if (!/^#(fff|000)$/.test(colour)) usedIn.set(colour, (usedIn.get(colour) || new Set()).add(f));
    if (/z-index:\s*\d{2,}/.test(code)) problems.push(`${f} has a layer number: use LAYER from ${LOOK}`);
    if (/\bstyle:\s*['"`]|\bstyle: [A-Z]|cssText/.test(code)) problems.push(`${f} writes styles on an element: give it a class and a rule`);
    if (/(?:createElement|el)\('style'/.test(code)) problems.push(`${f} adds styles itself: use addStyles from ${LOOK}`);
}
const look = readFileSync(path.join(src, LOOK), 'utf8');
for (const [colour, users] of usedIn)
    if (users.size > 1 || look.includes(`'${colour}'`))
        problems.push(`${colour} is written in ${[...users].join(' and ')}: colours that are shared belong in ${LOOK}`);

// docs/architecture.md says where each thing you can do happens.
const architecture = readFileSync(path.join(src, '../docs/architecture.md'), 'utf8');
for (const [, file] of architecture.matchAll(/`((?:pages|domain|astro|match-browser|adapters|shared|infrastructure)\/[\w/-]+\.js)`/g))
    if (!known.has(file)) problems.push(`docs/architecture.md names ${file}, which does not exist`);

// ── Report ──
const sign = n => `${n < 0 ? '−' : '+'}${Math.abs(n).toFixed(3)}`;
const split = [...modules]
    .filter(
        ([m, list]) =>
            pieces(
                list,
                inside.filter(([a]) => moduleOf(a) === m),
            ) > 1,
    )
    .map(([m]) => m);
const uses = new Map();
for (const f of real)
    for (const [name] of text.get(f).matchAll(/\bfd-[a-z0-9-]*[a-z0-9]/g)) uses.set(name, (uses.get(name) || new Set()).add(moduleOf(f)));
const shared = [...uses].filter(([, m]) => m.size > 1).sort(([a], [b]) => ascending(a, b));

console.log(`Files ${real.length} · imports ${links.length} (${inside.length} inside a module) · modules ${modules.size}`);
for (const [m, list] of [...modules].sort(([a], [b]) => ascending(a, b))) console.log(`  ${m.padEnd(24)} ${list.length}`);
console.log(`MQ ${sign(quality())} (information only)`);
console.log(`Modules whose files don't all connect: ${split.length ? split.join(', ') : 'none'} (information only)`);
console.log(
    `fd- names used by more than one module: ${shared.length} of ${uses.size}${args.includes('--names') ? '' : ' (--names lists them)'}`,
);
if (args.includes('--names')) shared.forEach(([n, m]) => console.log(`  ${n.padEnd(24)} ${[...m].sort(ascending).join(', ')}`));
console.log(problems.length ? `Problems: ${problems.length}\n  ${problems.join('\n  ')}` : 'No cycles, no broken boundaries');
if (problems.length && args.includes('--check')) process.exit(1);
