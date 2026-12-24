// How much of src/ the tests run, counted in statements: npm run coverage            (all tests)
//                                                         npm run coverage -- unit    (fast tests only)
// A copy of the project is made in a temporary folder, every statement there reports when it runs, and the tests run on
// that copy; your files are not touched. (Chromium's own coverage loses its numbers when a page navigates away.)
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import * as acorn from 'acorn';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const onlyUnit = process.argv[2] === 'unit';
const copy = mkdtempSync(path.join(os.tmpdir(), 'fbref-tools-coverage-'));
const hits = path.join(copy, 'hits');

// Each statement gets a number, and reports it the first time it runs.
const PRELUDE = 'const __S=new Set(),__C=n=>{if(!__S.has(n)){__S.add(n);globalThis.__hit?.(n);}};';
const statements = []; // { file, line, text }

function instrument(file) {
    const code = readFileSync(path.join(copy, 'src', file), 'utf8');
    const inserts = []; // [position, text]
    const number = node => {
        const text = code.slice(node.start, node.start + 70).replace(/\s+/g, ' ');
        return statements.push({ file, line: node.loc.start.line, text }) - 1;
    };
    const wrap = (node, open, close) => inserts.push([node.start, open], [node.end, close]);

    const visit = node => {
        const list = { Program: node.body, BlockStatement: node.body, SwitchCase: node.consequent }[node.type] || [];
        for (const s of list)
            if (!/^(Import|Export|FunctionDecl|ClassDecl)/.test(s.type) && !s.directive) inserts.push([s.start, `__C(${number(s)});`]);
        // "if (x) return;" and "x => y" have no block: they get one, or a comma.
        if (/^(If|For|ForOf|ForIn|While)Statement$/.test(node.type))
            for (const branch of [node.consequent, node.alternate, node.body])
                if (branch && branch.type !== 'BlockStatement') wrap(branch, `{__C(${number(branch)});`, '}');
        if (node.type === 'ArrowFunctionExpression' && node.body.type !== 'BlockStatement')
            wrap(node.body, `(__C(${number(node.body)}),`, ')');
        for (const child of Object.values(node).flat()) if (child && typeof child.type === 'string') visit(child);
    };
    visit(acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'module', locations: true }));

    // From the end backwards, so positions stay right. At one position the outer opening comes first, the inner closing first.
    let out = code;
    inserts
        .map(([at, text], order) => ({ at, text, order, closes: /^[)}]$/.test(text) }))
        .sort((a, b) => b.at - a.at || Number(a.closes) - Number(b.closes) || (a.closes ? a.order - b.order : b.order - a.order))
        .forEach(({ at, text }) => (out = out.slice(0, at) + text + out.slice(at)));
    writeFileSync(path.join(copy, 'src', file), PRELUDE + out);
}

const percent = (n, of) => `${((100 * n) / of).toFixed(1)}%`;

function report(ran) {
    const total = statements.length;
    console.log(`\nStatements run by ${onlyUnit ? 'the fast tests' : 'the tests'}: ${percent(ran.size, total)} of ${total}`);
    const files = new Map();
    statements.forEach(({ file }, n) => {
        const f = files.get(file) || { all: 0, run: 0 };
        f.all++;
        if (ran.has(n)) f.run++;
        files.set(file, f);
    });
    console.log('\nFiles with the most left out:');
    [...files]
        .sort(([, a], [, b]) => b.all - b.run - (a.all - a.run))
        .slice(0, 15)
        .forEach(([file, f]) => console.log(`  ${percent(f.run, f.all).padStart(6)}  ${file} (${f.all - f.run} of ${f.all})`));
    if (process.argv.includes('--lines')) {
        console.log('\nNot run:');
        statements.forEach((s, n) => ran.has(n) || console.log(`  ${s.file}:${s.line}  ${s.text}`));
    } else console.log('\n(--lines lists every statement not run)');
}

try {
    for (const name of ['src', 'test', 'build', 'tools', 'docs', 'package.json', 'README.md'])
        cpSync(path.join(root, name), path.join(copy, name), { recursive: true });
    symlinkSync(path.join(root, 'node_modules'), path.join(copy, 'node_modules'));
    mkdirSync(hits);
    readdirSync(path.join(copy, 'src'), { recursive: true })
        .map(String)
        .filter(f => f.endsWith('.js') && path.basename(f) !== 'index.js')
        .forEach(instrument);

    const node = (...args) =>
        spawnSync(process.execPath, args, { cwd: copy, encoding: 'utf8', env: { ...process.env, COVERAGE_HITS: hits }, maxBuffer: 1e9 });
    const built = node('build/build.mjs');
    if (built.status) throw new Error(built.stderr);
    const flags = ['--import', path.join(copy, 'tools/coverage-hits.mjs')];
    const kinds = onlyUnit ? ['unit'] : ['unit', 'browser'];
    const runs = kinds.map(kind => node('tools/run-tests.mjs', kind, ...flags));
    runs.forEach(r => console.log(r.stdout.match(/^(not ok|. (tests|pass|fail) \d).*/gm).join('\n')));

    const ran = new Set(readdirSync(hits).flatMap(f => JSON.parse(readFileSync(path.join(hits, f), 'utf8'))));
    report(ran);
    process.exitCode = runs.some(r => r.status) ? 1 : 0;
} finally {
    rmSync(copy, { recursive: true, force: true });
}
