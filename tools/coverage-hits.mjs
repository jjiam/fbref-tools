// Loaded into every test process by coverage.mjs: collects the statements that ran, and saves them at the end.
import { writeFileSync } from 'node:fs';
import path from 'node:path';

const ran = new Set();
globalThis.__hit = n => void ran.add(n);
process.on('exit', () => ran.size && writeFileSync(path.join(process.env.COVERAGE_HITS, `${process.pid}.json`), JSON.stringify([...ran])));
