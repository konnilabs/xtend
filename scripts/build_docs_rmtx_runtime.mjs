#!/usr/bin/env node
import { build } from 'esbuild';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const target = path.join(root, 'docs/generated/rmtx-playground/runtime.mjs');
const result = await build({
  absWorkingDir: root, entryPoints: ['docs/utils/rmtx-runtime-entry.mjs'],
  bundle: true, platform: 'browser', format: 'esm', target: 'es2022',
  minify: true, legalComments: 'none', write: false, metafile: true
});
if (result.outputFiles.length !== 1 || Object.values(result.metafile.outputs).some(output => output.imports.length)) throw new Error('RMTX playground runtime must be a closed ESM bundle.');
const expected = result.outputFiles[0].text;
if (process.argv.includes('--write')) {
  await mkdir(path.dirname(target), { recursive: true }); await writeFile(target, expected);
} else if (await readFile(target, 'utf8').catch(() => '') !== expected) {
  throw new Error('Docs RMTX runtime drift; run build_docs_rmtx_runtime.mjs --write.');
}
console.log(`Docs RMTX runtime ${Buffer.byteLength(expected)} bytes; ${Object.keys(result.metafile.inputs).length} framework inputs.`);
