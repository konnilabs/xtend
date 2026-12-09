'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { prepareRmtJitKernelCache } = require('../../../tools/rmt-jit-kernel-cache');
const assembler = require('../../../xtend-builder/generators/rmt-kernel-lab');
const { createRmtCompilationSession } = require('../../../tools/rmt-language/compilation-session');
const { rootDir, fixtures } = require('./contracts.cjs');
async function main() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hydrangea-cache-test-'));
  const fixtureRoot = path.join(directory, 'root');
  const cacheDir = path.join(directory, 'cache');
  fs.mkdirSync(fixtureRoot);
  const snapshot = assembler.createRmtKernelSourceSnapshot({ rootDir });
  const paths = Object.keys(snapshot.sources).concat(['xtendrmt/rmt-manifest.json', 'xtendrmt/rmt-core.esm.js']);
  for (const file of paths) {
    if (!fs.existsSync(path.join(rootDir, file))) continue;
    fs.mkdirSync(path.dirname(path.join(fixtureRoot, file)), { recursive: true });
    fs.copyFileSync(path.join(rootDir, file), path.join(fixtureRoot, file));
  }
  const options = { rootDir: fixtureRoot, cacheDir };
  try {
    const cold = await prepareRmtJitKernelCache(options);
    assert.equal(cold.architectureChecks, 1);
    for (const target of Object.keys(cold.artifacts)) {
      assert.deepStrictEqual(cold.artifacts[target], assembler.createRmtKernelSourceArtifact({ rootDir: fixtureRoot, artifactPath: target }));
    }
    const build = assembler.createRmtKernelSourceArtifacts;
    assembler.createRmtKernelSourceArtifacts = () => { throw new Error('Warm cache must not assemble'); };
    let warm;
    try { warm = await prepareRmtJitKernelCache(options); } finally { assembler.createRmtKernelSourceArtifacts = build; }
    assert.equal(warm.cacheStatus, 'hit'); assert.equal(warm.architectureChecks, 0);
    assert.deepStrictEqual(warm.artifacts, JSON.parse(JSON.stringify(cold.artifacts)));
    const kernelPackagePath = path.join(fixtureRoot, 'rmt-kernel/package.json');
    const kernelPackageBytes = fs.readFileSync(kernelPackagePath);
    const kernelPackageStat = fs.statSync(kernelPackagePath);
    const kernelPackage = JSON.parse(kernelPackageBytes);
    const parts = kernelPackage.version.match(/^(\d+)\.(\d+)\.(\d+)/);
    const nextVersion = `${parts[1]}.${parts[2]}.${Number(parts[3]) + 1}`;
    const existingGenerations = fs.readdirSync(cacheDir).sort();
    await assert.rejects(prepareRmtJitKernelCache({ ...options, version: nextVersion }),
      error => error.code === 'xtend.rmt.kernel_lab.kernel_version_mismatch');
    assert.deepStrictEqual(fs.readdirSync(cacheDir).sort(), existingGenerations,
      'A conflicting version must not read or publish a relabeled cache generation');
    try {
      fs.writeFileSync(kernelPackagePath, JSON.stringify({ ...kernelPackage, version: nextVersion }, null, 2) + '\n');
      fs.utimesSync(kernelPackagePath, kernelPackageStat.atime, kernelPackageStat.mtime);
      const versioned = await prepareRmtJitKernelCache({ ...options, version: nextVersion });
      assert.notEqual(versioned.key, cold.key);
      assert.equal(versioned.architectureChecks, 1);
      for (const artifact of Object.values(versioned.artifacts)) assert.equal(artifact.kernelVersion, nextVersion);
      const versionedManifest = JSON.parse(versioned.artifacts['xtendrmt/rmt-manifest.json'].content);
      assert.equal(versionedManifest.version, nextVersion);
      assert.equal(versionedManifest.apiVersion, nextVersion);
      assert.notEqual(versioned.artifacts['xtendrmt/rmt-runtime.browser.js'].sha256,
        cold.artifacts['xtendrmt/rmt-runtime.browser.js'].sha256);
    } finally {
      fs.writeFileSync(kernelPackagePath, kernelPackageBytes);
      fs.utimesSync(kernelPackagePath, kernelPackageStat.atime, kernelPackageStat.mtime);
    }
    assert.equal((await prepareRmtJitKernelCache(options)).key, cold.key,
      'Restoring canonical source bytes selects the original cache generation');
    const dead = spawnSync(process.execPath, ['-e', ''], { encoding: 'utf8' });
    assert.equal(dead.status, 0);
    fs.writeFileSync(path.join(cacheDir, cold.key + '.json'), '{}');
    fs.writeFileSync(path.join(cacheDir, cold.key + '.json.lock'), JSON.stringify({ pid: dead.pid }), { mode: 0o600 });
    assert.equal((await prepareRmtJitKernelCache(options)).architectureChecks, 1);
    console.log('passed shared assembly parity and disk cache reuse');
    const file = path.join(fixtureRoot, 'xtendrmt/runtime/templates/rmt-browser-preamble.js');
    const original = fs.readFileSync(file); const stat = fs.statSync(file);
    fs.appendFileSync(file, '\n// changed with preserved timestamps\n'); fs.utimesSync(file, stat.atime, stat.mtime);
    const changed = await prepareRmtJitKernelCache(options);
    assert.notEqual(changed.key, cold.key); assert.equal(changed.architectureChecks, 1);
    fs.writeFileSync(path.join(cacheDir, changed.key + '.json'), '{}');
    assert.equal((await prepareRmtJitKernelCache(options)).cacheStatus, 'miss');
    const manifestPath = path.join(fixtureRoot, 'xtendrmt/kernel/rmt-kernel-sources.json');
    const manifest = fs.readFileSync(manifestPath, 'utf8');
    fs.writeFileSync(manifestPath, manifest.replace('"strict": true', '"strict": false'));
    await assert.rejects(prepareRmtJitKernelCache(options), /strict MVC/);
    fs.writeFileSync(manifestPath, manifest);
    fs.unlinkSync(manifestPath);
    await assert.rejects(prepareRmtJitKernelCache(options));
    fs.writeFileSync(manifestPath, manifest);
    fs.unlinkSync(file);
    await assert.rejects(prepareRmtJitKernelCache(options));
    fs.writeFileSync(file, original);
    console.log('passed source invalidation, corruption and fail-closed validation after cache hits');
    fs.chmodSync(cacheDir, 0o500);
    // A different fingerprint forces publication rather than a read-only hit.
    fs.appendFileSync(file, '\n// read-only cache\n');
    const unavailable = await prepareRmtJitKernelCache(options);
    assert.equal(unavailable.cacheStatus, 'unavailable'); assert.equal(unavailable.artifacts['xtendrmt/rmt-manifest.json'].ok, true);
    fs.chmodSync(cacheDir, 0o700);
    fs.appendFileSync(file, '\n// parallel generation\n');
    const script = `require(${JSON.stringify(path.join(rootDir, 'tools/rmt-jit-kernel-cache.js'))}).prepareRmtJitKernelCache(${JSON.stringify(options)}).then(r=>console.log(JSON.stringify({key:r.key,checks:r.architectureChecks,cacheStatus:r.cacheStatus}))).catch(e=>{if(e.code==='xtend.rmt.jit.cache_busy')console.log(JSON.stringify({busy:true,code:e.code}));else{console.error(e);process.exitCode=1}})`;
    const fork = () => new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['-e', script]); let out = '', err = '';
      child.stdout.on('data', data => out += data); child.stderr.on('data', data => err += data);
      child.on('error', reject); child.on('close', code => code ? reject(new Error(err)) : resolve(JSON.parse(out)));
    });
    const initial = await Promise.all([fork(), fork(), fork()]);
    assert.ok(initial.some(entry => !entry.busy), 'A cold-cache owner must finish successfully');
    for (const entry of initial.filter(entry => entry.busy)) assert.equal(entry.code, 'xtend.rmt.jit.cache_busy');
    // Cold assembly may exceed the bounded lock-wait window under CI load.
    // Retry only that explicit transient response after the owner has finished;
    // this must reuse its published generation, never perform another assembly.
    const concurrent = await Promise.all(initial.map(async entry => {
      if (!entry.busy) return entry;
      const retried = await fork();
      assert.equal(retried.busy, undefined);
      assert.equal(retried.cacheStatus, 'hit');
      assert.equal(retried.checks, 0);
      return retried;
    }));
    assert.equal(new Set(concurrent.map(entry => entry.key)).size, 1);
    assert.equal(concurrent.reduce((sum, entry) => sum + entry.checks, 0), 1);
    console.log('passed read-only fallback and one assembly across competing processes');
    const session = createRmtCompilationSession({ root: rootDir, applyDefaultDocumentId: false, readonlyResults: true });
    const input = { text: fixtures[0].source, filePath: 'inline.rmt' };
    const first = session.compileSource(input, { documentId: 'one', source: 'test' });
    assert.strictEqual(first, session.compileSource(input, { source: 'test', documentId: 'one' }));
    const second = session.compileSource(input, { documentId: 'two', source: 'test' });
    assert.notStrictEqual(first, second);
    assert.throws(() => { first.coreDocument.manifest.documentId = 'mutated'; }, TypeError);
    assert.deepStrictEqual(session.snapshot(), { compilations: 2, hits: 1, documents: 2 });
    session.dispose(); assert.equal(session.snapshot().documents, 0);
    console.log('passed option isolation, immutable facts and session cleanup');
  } finally { fs.chmodSync(cacheDir, 0o700); if (fs.rmSync) fs.rmSync(directory, { recursive: true }); else fs.rmdirSync(directory, { recursive: true }); }
}
main().catch(error => { console.error(error.message, error.stack); process.exitCode = 1; });
