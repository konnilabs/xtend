import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import { resolveNpmCli } from '../../scripts/release/toolchain.cjs';

const root = path.resolve(import.meta.dirname, '../..');
const release = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
const engine = '@ccslabs/xtend-animation-engine';
const motion = '@ccslabs/xtend-motion';
const adapter = '@ccslabs/xtend-motion-maraca';
const kernel = '@ccslabs/xtend-rmt-kernel';
const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');

// Check every shipped module and declaration, including code not reached on import.
const allowedImports = {
  [engine]: [],
  [kernel]: [],
  [motion]: [engine, './index.js'],
  [adapter]: [engine, motion, motion + '/scroll']
};
function checkEdges(name, file, code) {
  const refs = ts.preProcessFile(code, true, true);
  assert.deepEqual([...refs.referencedFiles, ...refs.typeReferenceDirectives], []);
  for (const { fileName } of refs.importedFiles) {
    assert.ok(allowedImports[name].includes(fileName), `Unexpected import in ${name}/${file}: ${fileName}`);
  }
  if (name === kernel) assert.doesNotMatch(code, /xtend-motion|xtend-animation-engine|createMotionScene|createScrollSource|createAnimationSampler/);
}

test('portable entry points reject an injected host dependency even when it is type-only', () => {
  const code = fs.readFileSync(path.join(root, 'xtend-motion/index.d.ts'), 'utf8');
  checkEdges(motion, 'index.d.ts', code);
  const injected = code + `\nimport type { createMaracaMotionHost } from '${adapter}';`;
  assert.throws(() => checkEdges(motion, 'index.d.ts', injected), /Unexpected import .*xtend-motion-maraca/);
});

// Compile and run this same example from the installed packages, with no repository aliases.
const example = `
import { bindAnimation, createAnimationSampler, createStyleOutput } from '@ccslabs/xtend-animation-engine';
import { createManualSource, createMotionScene, type MotionPlan } from '@ccslabs/xtend-motion';
import { createScrollSource } from '@ccslabs/xtend-motion/scroll';

const plan: MotionPlan = {
  chapters: [{ id: 'hero', range: [0, 1] }],
  tracks: [{ id: 'turn', target: 'angle', range: [0.2, 0.6],
    frames: [{ offset: 0, value: 0 }, { offset: 1, value: 180 }] }]
};
const source = createManualSource();
const angles: number[] = [];
const scene = createMotionScene(plan, { source, targets: { angle: () => ({ write: angle => angles.push(angle) }) } });
for (const p of [0.42, 0.85, 0.42]) source.setProgress(p);
scene.release();
source.setProgress(0);
if (angles.length !== 4 || !angles.every((a, i) => Math.abs(a - [0, 99, 180, 99][i]) < 1e-9)) {
  throw Error('Unexpected angle sequence ' + angles);
}
const sampler = createAnimationSampler(plan.tracks[0].frames);
const binding = bindAnimation(sampler, { write: angle => angles.push(angle) });
binding.setProgress(0.5);
binding.release();
if (angles.at(-1) !== 90) throw Error('Expected the midpoint of the standalone engine track');
export function attach(container: HTMLElement, target: HTMLElement) {
  return createMotionScene(plan, {
    source: createScrollSource({ container }),
    targets: { angle: () => createStyleOutput(target, 'rotate') }
  });
}
`;

const adapterExample = `
import { createMaracaMotionHost } from '@ccslabs/xtend-motion-maraca';
const host = createMaracaMotionHost(() => { throw Error('Unexpected Plan runtime creation before boot'); });
if (typeof host.createPlanRuntime !== 'function' || typeof host.mount !== 'function') throw Error('Missing host adapter');
export async function attachMaraca(facade: Parameters<typeof host.mount>[0]) {
  const handle = host.mount(facade, {
    id: 'orbit', plan, source: { kind: 'scroll', root: 'document' },
    targets: { angle: { surfaceId: 'demo.dial', property: 'rotate' } },
    onChapter(id) { void id.toUpperCase(); }
  });
  await handle.ready;
  handle.snapshot();
  handle.suspend();
  await handle.resume();
  handle.dispose();
}
`;

const checkImports = entries => `
import assert from 'node:assert/strict';
assert.equal(typeof window, 'undefined');
assert.equal(typeof document, 'undefined');
const calls = [];
for (const name of ['setTimeout', 'setInterval', 'setImmediate', 'queueMicrotask', 'requestAnimationFrame', 'addEventListener']) {
  globalThis[name] = () => calls.push(name);
}
const globals = Reflect.ownKeys(globalThis);
for (const name of ${JSON.stringify(entries)}) {
  const file = name.endsWith('/scroll') ? '${motion}/scroll.js' : name + '/index.js';
  assert.equal(import.meta.resolve(name), new URL('node_modules/' + file, import.meta.url).href);
  await import(name);
}
assert.deepEqual(calls, []);
assert.deepEqual(Reflect.ownKeys(globalThis), globals);
await import('./example.mjs');
`;

test('packed ESM consumers run offline without workspace links or implicit host dependencies', { timeout: 90000 }, t => {
  const temp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-motion-consumer-')));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  assert.ok(!temp.startsWith(fs.realpathSync(root) + path.sep), 'Consumer must be outside the checkout');
  const env = { ...process.env };
  delete env.NODE_PATH;
  delete env.NODE_OPTIONS;
  const cli = resolveNpmCli({ env });
  const run = (cwd, ...args) => execFileSync(process.execPath, args, { cwd, env, encoding: 'utf8', timeout: 30000 });
  const npm = (cwd, ...args) => run(cwd, cli, ...args, '--ignore-scripts', '--no-audit', '--no-fund',
    '--offline', '--cache', path.join(temp, 'cache'));

  function pack(directory, name, files) {
    const [artifact] = JSON.parse(npm(temp, 'pack', path.join(root, directory), '--json'));
    assert.equal(artifact.name, name);
    assert.deepEqual(artifact.bundled, []);
    const code = artifact.files.map(f => f.path).filter(file => !['README.md', 'LICENSE'].includes(file));
    assert.deepEqual(code.sort(), ['package.json', ...files].sort());
    return path.join(temp, artifact.filename);
  }

  function install(folder, artifacts) {
    const cwd = path.join(temp, folder);
    fs.mkdirSync(cwd);
    fs.writeFileSync(path.join(cwd, 'package.json'), '{"private":true,"type":"module"}');
    npm(cwd, 'install', ...Object.values(artifacts), '--package-lock=true');
    const lock = JSON.parse(fs.readFileSync(path.join(cwd, 'package-lock.json'), 'utf8'));
    const paths = Object.keys(artifacts).map(name => 'node_modules/' + name);
    assert.deepEqual(Object.keys(lock.packages).sort(), ['', ...paths].sort());
    for (const entry of fs.readdirSync(path.join(cwd, 'node_modules'), { recursive: true, withFileTypes: true })) {
      assert.ok(!entry.isSymbolicLink(), 'Unexpected installed symlink ' + entry.name);
    }
    for (const relative of paths) {
      const location = path.join(cwd, relative);
      const manifest = JSON.parse(fs.readFileSync(path.join(location, 'package.json'), 'utf8'));
      assert.equal(relative, 'node_modules/' + manifest.name);
      if (manifest.name !== kernel) {
        assert.equal(manifest.private, true);
        assert.equal(manifest.sideEffects, false);
        assert.equal(manifest.version, release);
      }
      const dependencies = {
        [engine]: {}, [kernel]: {},
        [motion]: { [engine]: manifest.version },
        [adapter]: { [engine]: manifest.version, [motion]: manifest.version }
      };
      assert.deepEqual(manifest.dependencies ?? {}, dependencies[manifest.name]);
      for (const key of ['peerDependencies', 'optionalDependencies']) assert.deepEqual(manifest[key] ?? {}, {});
      for (const file of fs.readdirSync(location, { recursive: true }).filter(f => /\.(?:js|d\.ts)$/.test(f))) {
        const code = fs.readFileSync(path.join(location, file), 'utf8');
        checkEdges(manifest.name, file, code);
      }
    }
    return cwd;
  }

  function verifyConsumer(consumer, code, entries) {
    fs.writeFileSync(path.join(consumer, 'example.mts'), code);
    fs.writeFileSync(path.join(consumer, 'tsconfig.json'), JSON.stringify({
      compilerOptions: { strict: true, module: 'NodeNext', target: 'ES2023', types: [], noEmitOnError: true },
      files: ['example.mts']
    }));
    run(consumer, tsc, '-p', '.');
    fs.writeFileSync(path.join(consumer, 'check.mjs'), checkImports(entries));
    run(consumer, 'check.mjs');
  }

  const portable = {
    [engine]: pack('xtend-animation-engine', engine, ['index.js', 'index.d.ts']),
    [motion]: pack('xtend-motion', motion, ['index.js', 'index.d.ts', 'scroll.js', 'scroll.d.ts'])
  };
  const entries = [engine, motion, motion + '/scroll'];
  verifyConsumer(install('standalone', portable), example, entries);
  install('scheduler', {
    [kernel]: pack('rmt-kernel', kernel, ['dist/scheduler.js', 'dist/scheduler.d.ts', 'dist/output-manifest.json'])
  });
  const integrated = install('with-adapter', {
    ...portable,
    [adapter]: pack('xtend-motion-maraca', adapter, ['index.js', 'index.d.ts'])
  });
  verifyConsumer(integrated, example + adapterExample, [...entries, adapter]);
});
