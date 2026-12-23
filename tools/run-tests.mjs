// Runs part of the test suite: node tools/run-tests.mjs unit|browser
// A test file belongs to "browser" when it uses test/helpers/browser.js, else to "unit" (no Chromium, a few seconds),
// so a new file always lands in one of them. `npm test` runs everything.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const kind = process.argv[2];
if (kind !== 'unit' && kind !== 'browser') {
    console.error('Usage: node tools/run-tests.mjs unit|browser');
    process.exit(2);
}

const files = readdirSync(path.join(root, 'test'))
    .filter(f => f.endsWith('.test.js'))
    .map(f => `test/${f}`)
    .filter(f => readFileSync(path.join(root, f), 'utf8').includes('helpers/browser.js') === (kind === 'browser'));

const run = spawnSync(process.execPath, ['--test', ...process.argv.slice(3), ...files], { cwd: root, stdio: 'inherit' });
process.exit(run.status ?? 1);
