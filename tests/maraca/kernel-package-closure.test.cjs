'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const ts = require('typescript');
const { buildMaracaBundleAsync } = require('../../xtend-maraca');

const rootDir = path.resolve(__dirname, '../..');
const controllerName = 'runtime/xtendrmt-kernel-orchestration-controller.mjs';
const schedulerName = 'runtime/rmt-kernel-scheduler.mjs';
const hash = value => crypto.createHash('sha256').update(value).digest('hex');

function importEdges(source, fileName) {
  const ast = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);
  const edges = [];
  function visit(node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      assert.ok(ts.isStringLiteralLike(node.moduleSpecifier), 'native imports use literal specifiers');
      edges.push({ kind: 'static', specifier: node.moduleSpecifier.text });
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      assert.ok(node.arguments.length === 1 && ts.isStringLiteralLike(node.arguments[0]), 'dynamic native imports use closed literal specifiers');
      edges.push({ kind: 'dynamic', specifier: node.arguments[0].text });
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return edges;
}

function schedulerFactoryCount(source, fileName) {
  const ast = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);
  let count = 0;
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === 'createRmtKernelScheduler') count += 1;
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return count;
}

test('a real Maraca build emits a closed, hash-bound scheduler graph that imports without node_modules', { timeout: 120000 }, async () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-kernel-package-closure-'));
  try {
    const outputDir = path.join(tempRoot, 'output');
    const result = await buildMaracaBundleAsync({
      source: 'tests/rmt-language/fixtures/maraca-orchestration-app.rmt',
      out: outputDir,
      profile: 'debug',
      lazy: 'component',
      css: 'external',
      orchestration: 'strict',
      kernel: 'strict'
    }, { rootDir });
    assert.equal(result.ok, true, JSON.stringify(result.plan?.diagnostics || result));
    const files = result.bundleReport.bundleFiles;
    const assets = new Map(files.map(file => [file.fileName, file]));
    assert.ok(assets.has('runtime/xtendrmt-runtime.esm.mjs'), `enabled kernel builds require the actual runtime asset: ${JSON.stringify(result.plan.diagnostics)}`);
    const canonicalKernelPath = require.resolve('@ccslabs/xtend-rmt-kernel');
    const sourcePaths = new Map([
      [controllerName, path.join(rootDir, 'xtendrmt/rmt-kernel-orchestration-controller.js')],
      ['runtime/rmt-orchestration-controller.mjs', path.join(rootDir, 'xtendrmt/rmt-orchestration-controller.js')],
      ['runtime/rmt-scheduler-host.mjs', path.join(rootDir, 'xtendrmt/rmt-scheduler-host.js')],
      ['runtime/rmt-scheduler-compat.mjs', path.join(rootDir, 'xtendrmt/rmt-scheduler-compat.js')],
      [schedulerName, canonicalKernelPath]
    ]);
    const seen = new Set();
    const queue = [controllerName];
    while (queue.length) {
      const name = queue.shift();
      if (seen.has(name)) continue;
      seen.add(name);
      const asset = assets.get(name);
      assert.ok(asset, `reported closure member ${name} exists`);
      const source = fs.readFileSync(path.join(outputDir, name), 'utf8');
      const sourcePath = sourcePaths.get(name);
      assert.ok(sourcePath, `closure source is explicitly attributable: ${name}`);
      assert.equal(asset.bytes, Buffer.byteLength(source));
      assert.equal(asset.sha256, hash(source), `${name} binds actual emitted bytes`);
      assert.equal(asset.sourceSha256, hash(fs.readFileSync(sourcePath)), `${name} binds actual original source bytes`);
      const edges = importEdges(source, name);
      const names = { static: [], dynamic: [] };
      for (const edge of edges) {
        assert.match(edge.specifier, /^\.{1,2}\//u, `${name} has no unresolved package imports`);
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(name), edge.specifier));
        assert.ok(!target.startsWith('../') && !path.posix.isAbsolute(target), `${name} stays inside the emitted output`);
        names[edge.kind].push(target);
        queue.push(target);
      }
      assert.deepEqual([...new Set(asset.imports)].sort(), [...new Set(names.static)].sort(), `${name} declares every static import`);
      assert.deepEqual([...new Set(asset.dynamicImports)].sort(), [...new Set(names.dynamic)].sort(), `${name} declares every dynamic import`);
    }
    assert.deepEqual([...seen].sort(), [...sourcePaths.keys()].sort(), 'the real controller closure contains the canonical kernel and both external service adapters');
    assert.equal(files.filter(file => file.sourceSha256 === hash(fs.readFileSync(canonicalKernelPath))).length, 1, 'canonical scheduler bytes are emitted once');
    assert.equal(files.filter(file => /\.m?js$/u.test(file.fileName)).reduce((count, file) => count + schedulerFactoryCount(fs.readFileSync(path.join(outputDir, file.fileName), 'utf8'), file.fileName), 0), 1, 'all emitted JavaScript contains only one scheduler implementation');
    for (const asset of files.filter(file => file.sourceSha256 && /\.m?js$/u.test(file.fileName))) {
      const source = fs.readFileSync(path.join(outputDir, asset.fileName), 'utf8');
      assert.equal(asset.sha256, hash(source), `${asset.fileName} has truthful output provenance`);
      const edges = importEdges(source, asset.fileName);
      const targets = kind => [...new Set(edges.filter(edge => edge.kind === kind).map(edge =>
        path.posix.normalize(path.posix.join(path.posix.dirname(asset.fileName), edge.specifier))))].sort();
      assert.deepEqual([...new Set(asset.imports)].sort(), targets('static'), `${asset.fileName} declares its actual static closure`);
      assert.deepEqual([...new Set(asset.dynamicImports)].sort(), targets('dynamic'), `${asset.fileName} declares its actual dynamic closure`);
      for (const target of [...targets('static'), ...targets('dynamic')]) assert.ok(assets.has(target), `emitted dependency ${target} exists`);
    }
    assert.equal(fs.existsSync(path.join(tempRoot, 'node_modules')), false);
    assert.equal(fs.existsSync(path.join(outputDir, 'node_modules')), false);
    fs.writeFileSync(path.join(tempRoot, 'plan.json'), JSON.stringify(result.plan.kernel));
    const probe = spawnSync(process.execPath, ['--input-type=module', '--eval', `
      import assert from 'node:assert/strict';
      import fs from 'node:fs';
      const kernel = await import(${JSON.stringify(pathToFileURL(path.join(outputDir, schedulerName)).href)});
      const controllerApi = await import(${JSON.stringify(pathToFileURL(path.join(outputDir, controllerName)).href)});
      const hostApi = await import(${JSON.stringify(pathToFileURL(path.join(outputDir, 'runtime/rmt-scheduler-host.mjs')).href)});
      const runtime = await import(${JSON.stringify(pathToFileURL(path.join(outputDir, 'runtime/xtendrmt-runtime.esm.mjs')).href)});
      await import(${JSON.stringify(pathToFileURL(path.join(outputDir, 'runtime/xtend-maraca-browser-composition-runtime.mjs')).href)});
      await import(${JSON.stringify(pathToFileURL(path.join(outputDir, 'runtime/xtend-maraca-plan-runtime.mjs')).href)});
      const plan = JSON.parse(fs.readFileSync(${JSON.stringify(path.join(tempRoot, 'plan.json'))}, 'utf8'));
      const hostPort = hostApi.createRmtSchedulerHostPort();
      const scheduler = kernel.createRmtKernelScheduler({ hostPort });
      const hostAdapter = runtime.createRmtBrowserHostAdapter({ windowTarget: globalThis, documentTarget: null });
      const controller = controllerApi.createRmtKernelOrchestrationController({
        kernelApi: runtime, artifact: plan.artifact, plan, kernelScheduler: scheduler,
        schedulerHostPort: hostPort, hostAdapter, windowTarget: globalThis, documentTarget: null
      });
      assert.equal(controller.scheduler, scheduler);
      assert.equal(controller.boot().status, 'booted');
      const handle = controller.scheduleEndpoint('closure.probe', 'closure', () => 42, { lane: 'visible' });
      assert.equal(handle.schema, 'xtend.rmt.kernel-job.v1');
      assert.equal(await handle, 42);
      controller.dispose();
      assert.equal(scheduler.snapshot().disposed, false);
      assert.equal(await scheduler.schedule({ lane: 'visible' }, () => 'owner-still-running'), 'owner-still-running');
      scheduler.dispose();
    `], { cwd: tempRoot, encoding: 'utf8', env: { ...process.env, NODE_PATH: '' }, timeout: 30000 });
    assert.equal(probe.status, 0, String(probe.stderr || probe.stdout || probe.error));
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('a failed source gate cannot produce a successful enabled-kernel bundle with missing assets', { timeout: 120000 }, async () => {
  const { copyCanonicalKernelSourceCheckout } = require('./maraca_suite.js');
  const fixture = copyCanonicalKernelSourceCheckout(rootDir);
  try {
    fs.appendFileSync(path.join(fixture, 'rmt-kernel/src/scheduler.js'), "\nimport './forbidden-motion-service.js';\n");
    let result;
    try {
      result = await buildMaracaBundleAsync({
        sourceText: fs.readFileSync(path.join(rootDir, 'tests/rmt-language/fixtures/maraca-orchestration-app.rmt'), 'utf8'),
        virtualSourcePath: 'tests/rmt-language/fixtures/maraca-orchestration-app.rmt',
        out: path.join(fixture, 'output'), profile: 'debug', orchestration: 'strict', kernel: 'strict'
      }, { rootDir: fixture });
    } catch (error) {
      assert.match(error.message, /Microkernel|microkernel|forbidden|source|assembly|gate|import/iu);
      return;
    }
    assert.equal(result.ok, false, 'source gate rejection must not become a successful partial bundle');
  } finally { fs.rmSync(fixture, { recursive: true, force: true }); }
});

test('the actual Registry keeps an injected canonical scheduler alive after disposal', async () => {
  const { createRmtKernelScheduler } = await import('@ccslabs/xtend-rmt-kernel');
  const { createRmtSchedulerHostPort } = await import('../../xtendrmt/rmt-scheduler-host.js');
  const { createXTendRegistry } = await import('../../xtend-registry.mjs');
  const scheduler = createRmtKernelScheduler({ hostPort: createRmtSchedulerHostPort() });
  const registry = createXTendRegistry({ orchestration: 'lightweight', kernelScheduler: scheduler });
  try {
    await registry.readyXTend();
    const handle = registry.schedule(() => 'registry-job', { lane: 'visible' });
    assert.equal(handle.schema, 'xtend.rmt.kernel-job.v1');
    assert.equal(scheduler.getJob(handle.id), handle, 'the Registry forwards the original authority handle');
    assert.equal(await handle, 'registry-job');
    const ownerJob = scheduler.schedule({ lane: 'visible', delayMs: 5 }, () => 'borrowed-owner-job');
    registry.disposeXTend();
    assert.equal(scheduler.snapshot().disposed, false);
    assert.equal(await ownerJob, 'borrowed-owner-job');
    assert.equal(await scheduler.schedule({ lane: 'visible' }, () => 'still-live'), 'still-live');
  } finally {
    registry.disposeXTend();
    scheduler.dispose();
  }
});

test('injected legacy scheduler factories preserve canonical orchestration admission', async () => {
  const { createRmtKernelOrchestrationController } = await import('../../xtendrmt/rmt-kernel-orchestration-controller.js');
  const { createRmtKernelScheduler: schedulerFactory } = await import('../../xtendrmt/rmt-kernel-scheduler.js');
  const controller = createRmtKernelOrchestrationController({ schedulerFactory,
    panicMonitor: { getSnapshot: () => ({ state: 'active' }) } });
  try {
    const handle = controller.scheduleEndpoint('admission.probe', 'test', () => assert.fail('blocked work ran'));
    assert.equal(handle.status, 'panic_blocked');
    await assert.rejects(handle.result, { name: 'AbortError' });
  } finally { controller.dispose(); }
});
