// A copy of the project in a temporary folder, for tools that change the code to measure something. Your files stay as they are.
import { cpSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function scratchCopy(name) {
    const copy = mkdtempSync(path.join(os.tmpdir(), `fbref-tools-${name}-`));
    for (const part of ['src', 'test', 'build', 'tools', 'docs', 'package.json', 'README.md'])
        cpSync(path.join(root, part), path.join(copy, part), { recursive: true });
    symlinkSync(path.join(root, 'node_modules'), path.join(copy, 'node_modules'));
    return { copy, remove: () => rmSync(copy, { recursive: true, force: true }) };
}
