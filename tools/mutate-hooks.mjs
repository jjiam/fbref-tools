// Loaded into every test process by mutate.mjs. The changed code asks here which fault is on (MUTANT), or, when none is,
// reports which faults each test reaches (MUTANT_REACH: folder for the answers).
import { beforeEach } from 'node:test';
import { writeFileSync } from 'node:fs';
import path from 'node:path';

const { MUTANT, MUTANT_REACH } = process.env;

if (MUTANT_REACH) {
    const reached = new Map([['', new Set()]]); // test name ('' = while the file loads) → faults
    let test = '';
    const note = new Proxy({}, { get: () => 0, set: (_, id) => !!reached.get(test).add(id) });
    globalThis.__stryker__ = { mutantCoverage: { static: note, perTest: {} } };
    beforeEach(t => {
        test = t.name;
        if (!reached.has(test)) reached.set(test, new Set());
    });
    process.on('exit', () => {
        const file = path.join(MUTANT_REACH, `${path.basename(process.argv[1])}.json`);
        writeFileSync(file, JSON.stringify([...reached].map(([name, ids]) => [name, [...ids]])));
    });
} else globalThis.__stryker__ = { activeMutant: MUTANT, hitCount: 0, hitLimit: 3e6 }; // the limit ends endless loops
