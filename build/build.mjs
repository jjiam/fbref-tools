// Builds src/ into one Violentmonkey userscript: dist/fbref-tools.user.js
//   node build/build.mjs
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const header = (await readFile(path.join(root, 'src/header.txt'), 'utf8')).replace('{{VERSION}}', pkg.version).trimEnd();

const outfile = path.join(root, 'dist/fbref-tools.user.js');
await mkdir(path.dirname(outfile), { recursive: true });

await esbuild.build({
    entryPoints: [path.join(root, 'src/main.js')],
    outfile,
    bundle: true,
    format: 'iife',
    target: 'es2020',
    charset: 'utf8', // keep emoji and "—" readable instead of \u escapes
    legalComments: 'none',
    minify: false, // keep the built file readable in Violentmonkey's editor
    banner: { js: `${header}\n'use strict';` },
    define: { __VERSION__: JSON.stringify(pkg.version) },
    logLevel: 'warning',
});

console.log(`Built ${path.relative(root, outfile)} (v${pkg.version})`);
