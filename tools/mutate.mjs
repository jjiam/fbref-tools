// Do the fast tests notice faults in a file?   npm run mutate -- src/shared/same-match.js [more files]
// Small faults are put into the code one at a time (">" for ">=", a condition always true, a call left out), and the fast
// tests that reach the place are run. A fault they don't notice is a missing check, or one that makes no difference: look
// at the list, not at the score. Everything happens in a copy of the project; your files are not touched.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { Instrumenter } from '@stryker-mutator/instrumenter';
import { root, scratchCopy } from './scratch-copy.mjs';

const tooLong = usual => 2000 + 5 * usual; // ms; a test process still running by then is stuck: the fault is noticed
const files = process.argv.slice(2).map(f => path.relative(root, path.resolve(f)).split(path.sep).join('/'));
const wrong = files.find(f => !/^src\/.*\.js$/.test(f) || !existsSync(path.join(root, f)));
if (!files.length || wrong) {
    console.error(`${wrong ? `Not a file in src/: ${wrong}\n` : ''}Usage: npm run mutate -- src/<file>.js [more files]`);
    process.exit(2);
}

// Puts every fault into the copy, each behind a switch → [{ id, file, line, column, kind, to }]
async function addFaults(copy) {
    const quiet = () => {};
    const off = () => false;
    const logger = { debug: quiet, info: quiet, trace: quiet, warn: console.warn, error: console.error, fatal: console.error };
    Object.assign(logger, { isDebugEnabled: off, isInfoEnabled: off, isTraceEnabled: off });
    const sources = files.map(name => ({ name, mutate: true, content: readFileSync(path.join(root, name), 'utf8') }));
    const options = { plugins: null, excludedMutations: [], ignorers: [], noHeader: false };
    const changed = await new Instrumenter(/** @type {any} */ (logger)).instrument(sources, options);
    changed.files.forEach(f => writeFileSync(path.join(copy, f.name), f.content));
    return changed.mutants.map(m => ({
        id: m.id,
        file: m.fileName,
        line: m.location.start.line + 1,
        column: m.location.start.column,
        kind: m.mutatorName,
        to: m.replacement.replace(/\s+/g, ' '),
    }));
}

const escaped = s => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

// Runs tests of one file (all of them without `names`) → did they pass? Stops at the first failure.
function pass(copy, testFile, names, env, limit = 60000) {
    const only = names ? names.map(n => `--test-name-pattern=/^${escaped(n)}$/`) : [];
    const args = ['--import', path.join(copy, 'tools/mutate-hooks.mjs'), ...only, `test/${testFile}`];
    return new Promise(resolve => {
        const run = spawn(process.execPath, args, { cwd: copy, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'ignore'] });
        const timer = setTimeout(() => run.kill('SIGKILL'), limit);
        run.stdout.on('data', text => /^ *(?:not ok \d|✖ )/m.test(String(text)) && run.kill('SIGKILL'));
        run.on('close', code => {
            clearTimeout(timer);
            resolve(code === 0);
        });
    });
}

// Runs `job` for every item, a few at a time.
async function each(items, job) {
    const waiting = [...items];
    const worker = async () => {
        while (waiting.length) await job(waiting.shift());
    };
    await Promise.all(Array.from({ length: os.availableParallelism() }, worker));
}

// Which fast tests reach which fault → Map(id → [{ file, names (null: the whole file), usual: ms the file takes }, …]), quickest first
async function findReach(copy) {
    const folder = path.join(copy, 'reach');
    mkdirSync(folder);
    const tests = readdirSync(path.join(copy, 'test')).filter(
        f => f.endsWith('.test.js') && !readFileSync(path.join(copy, 'test', f), 'utf8').includes('helpers/browser.js'),
    );
    const usual = {};
    await each(tests, async f => {
        const start = Date.now();
        if (!(await pass(copy, f, null, { MUTANT_REACH: folder })))
            throw new Error(`${f} fails without any fault: run npm run test:unit first`);
        usual[f] = Date.now() - start;
    });
    const reach = new Map();
    for (const f of tests.sort((a, b) => usual[a] - usual[b])) {
        const byFault = new Map();
        for (const [name, ids] of JSON.parse(readFileSync(path.join(folder, `${f}.json`), 'utf8')))
            for (const id of ids) byFault.set(id, [...(byFault.get(id) || []), name]);
        for (const [id, names] of byFault)
            reach.set(id, [...(reach.get(id) || []), { file: f, names: names.includes('') ? null : names, usual: usual[f] }]);
    }
    return reach;
}

const lines = Object.fromEntries(files.map(f => [f, readFileSync(path.join(root, f), 'utf8').split('\n')]));
const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

// One line of code, then what it can be changed to without any test failing.
function show(title, list) {
    if (!list.length) return;
    console.log(`\n${title}`);
    let last = '';
    for (const m of list) {
        const place = `${m.file}:${m.line}`;
        if (place !== last) console.log(`  ${place}  ${short(lines[m.file][m.line - 1].trim(), 110)}`);
        last = place;
        console.log(`      column ${m.column + 1} → ${short(m.to || '(nothing)', 100)}`);
    }
}

const { copy, remove } = scratchCopy('mutate');
try {
    const faults = await addFaults(copy);
    const reach = await findReach(copy);
    const reached = faults.filter(m => reach.has(m.id));
    const missed = [];
    await each(reached, async m => {
        for (const { file, names, usual } of reach.get(m.id))
            if (!(await pass(copy, file, names, { MUTANT: m.id }, tooLong(usual)))) return;
        missed.push(m);
    });
    missed.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column);

    for (const file of files) {
        const [all, known, not] = [faults, reached, missed].map(list => list.filter(m => m.file === file).length);
        const score = known ? ` (${Math.round((100 * (known - not)) / known)}%)` : '';
        const rest = all - known ? `; ${all - known} more where no fast test comes` : '';
        console.log(`${file}: the fast tests notice ${known - not} of ${known} faults${score}${rest}`);
    }
    const isText = m => m.kind === 'StringLiteral';
    show('Not noticed:', missed.filter(m => !isText(m))); // prettier-ignore
    show('Not noticed, texts (wording needs no test, a name or key may):', missed.filter(isText));
} finally {
    remove();
}
