import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { createRmtKernelScheduler } from '../../rmt-kernel/src/scheduler.js';
import { createRmtKernelScheduler as createCompatScheduler } from '../../xtendrmt/rmt-kernel-scheduler.js';
import { createRmtSchedulerHostPort } from '../../xtendrmt/rmt-scheduler-host.js';
import { createRmtBrowserScheduler } from '../../xtendrmt/rmt-browser-scheduler.js';
import { isLegacyRmtSchedulerLane, normalizeRmtSchedulerLane, normalizeRmtSchedulerRequest } from '../../xtendrmt/rmt-scheduler-compat.js';

const require = createRequire(import.meta.url);
const { createDeterministicHost } = require('../rmt-language/rmt_kernel_scheduler_suite.js');

const rootDir = fileURLToPath(new URL('../..', import.meta.url));

function pinnedConsumerToolchains() {
  const candidates = [
    process.execPath,
    process.env.XTEND_KERNEL_NODE24,
    process.env.XTEND_KERNEL_NODE26,
    '/workspace/.xtend-cloud/node-v24.18.0-linux-x64/bin/node',
    '/workspace/.xtend-cloud/node-v26.5.0-linux-x64/bin/node'
  ].filter((candidate) => candidate && fs.existsSync(candidate));
  const lanes = new Map();
  for (const candidate of candidates) {
    const version = execFileSync(candidate, ['-p', 'process.versions.node'], { encoding: 'utf8' }).trim();
    if (['24.18.0', '26.5.0'].includes(version)) lanes.set(version, candidate);
  }
  assert.ok(lanes.size > 0, 'Kernel installed-consumer qualification needs pinned Node 24.18.0 or 26.5.0; set XTEND_KERNEL_NODE24/XTEND_KERNEL_NODE26 when needed.');
  const npmCandidates = [
    process.env.XTEND_KERNEL_NPM_CLI,
    '/workspace/.xtend-cloud/npm/node_modules/npm/bin/npm-cli.js',
    process.env.npm_execpath,
    path.resolve(path.dirname(process.execPath), '../lib/node_modules/npm/bin/npm-cli.js')
  ].filter((candidate) => candidate && fs.existsSync(candidate));
  for (const npmCli of npmCandidates) {
    const version = execFileSync(lanes.values().next().value, [npmCli, '--version'], { encoding: 'utf8' }).trim();
    if (version === '11.17.0') return { lanes, npmCli };
  }
  assert.fail('Kernel installed-consumer qualification needs npm 11.17.0; set XTEND_KERNEL_NPM_CLI when needed.');
}

test('pinned tarball installs alone offline and runs in clean Node and worker consumers', { timeout: 90000 }, (t) => {
  const { lanes, npmCli } = pinnedConsumerToolchains();
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-kernel-isolated-'));
  const env = { ...process.env, NODE_PATH: '', NODE_OPTIONS: '' };
  const run = (binary, args, cwd) => execFileSync(binary, args, { cwd, env, encoding: 'utf8', timeout: 30000, maxBuffer: 8 * 1024 * 1024 });
  try {
    const packed = JSON.parse(run(lanes.values().next().value, [npmCli, 'pack', '--json', '--ignore-scripts', '--offline', '--pack-destination', temporary], path.join(rootDir, 'rmt-kernel')))[0];
    const files = packed.files.map((entry) => entry.path).sort();
    const allowed = new Set(['README.md', 'LICENSE', 'package.json', 'dist/scheduler.js', 'dist/scheduler.d.ts', 'dist/output-manifest.json']);
    for (const file of files) assert.ok(allowed.has(file), `Unexpected packed kernel file ${file}`);
    for (const file of ['LICENSE', 'package.json', 'dist/scheduler.js', 'dist/scheduler.d.ts', 'dist/output-manifest.json']) assert.ok(files.includes(file), `Missing packed kernel file ${file}`);
    const archive = path.join(temporary, packed.filename);
    const archiveDigest = createHash('sha256').update(fs.readFileSync(archive)).digest('hex');
    const importProbe = `
import assert from 'node:assert/strict';
const keys = ['window','document','AppModules','xtend','performance','scheduler','setTimeout','clearTimeout','queueMicrotask','AbortController'];
const descriptors = new Map(keys.map(key => [key, Object.getOwnPropertyDescriptor(globalThis,key)]));
const original = { setTimeout, clearTimeout, queueMicrotask, AbortController };
let result;
try {
  for (const key of keys) Object.defineProperty(globalThis,key,{configurable:true,get(){throw new Error('ambient host read: '+key);}});
  const api = await import('@ccslabs/xtend-rmt-kernel');
  assert.throws(()=>api.createRmtKernelScheduler(), TypeError);
  const scheduler = api.createRmtKernelScheduler({hostPort:{now:()=>0,
    queueMicrotask:original.queueMicrotask,setTimeout:original.setTimeout,clearTimeout:original.clearTimeout,
    createAbortController:()=>new original.AbortController()}});
  const handle = scheduler.schedule({lane:'visible'},()=>42);
  result = await handle.result;
  assert.equal(result,42);
  assert.equal(scheduler.getJob(handle.id),handle);
  scheduler.dispose();
} finally {
  for(const [key,descriptor] of descriptors) {if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}
}
`;
    for (const [version, binary] of lanes) {
      const consumer = path.join(temporary, `consumer-${version}`);
      fs.mkdirSync(consumer);
      fs.writeFileSync(path.join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module', dependencies: { '@ccslabs/xtend-rmt-kernel': `file:${archive}` } }));
      run(binary, [npmCli, 'install', '--ignore-scripts', '--offline', '--no-audit', '--fund=false', '--cache', path.join(consumer, 'empty-cache')], consumer);
      const lock = JSON.parse(fs.readFileSync(path.join(consumer, 'package-lock.json')));
      assert.deepEqual(Object.keys(lock.packages).sort(), ['', 'node_modules/@ccslabs/xtend-rmt-kernel']);
      const installed = path.join(consumer, 'node_modules/@ccslabs/xtend-rmt-kernel');
      assert.equal(fs.lstatSync(installed).isSymbolicLink(), false);
      const manifest = JSON.parse(fs.readFileSync(path.join(installed, 'package.json')));
      for (const kind of ['dependencies', 'optionalDependencies', 'peerDependencies']) assert.equal(Object.keys(manifest[kind] || {}).length, 0);
      for (const file of files) assert.deepEqual(fs.readFileSync(path.join(installed, file)), fs.readFileSync(path.join(rootDir, 'rmt-kernel', file)), `Installed kernel bytes differ: ${file}`);
      fs.writeFileSync(path.join(consumer, 'node-probe.mjs'), `${importProbe}\nassert.ok(import.meta.resolve('@ccslabs/xtend-rmt-kernel').startsWith(new URL('./node_modules/',import.meta.url).href));\nconsole.log(JSON.stringify({result,kind:'node'}));\n`);
      fs.writeFileSync(path.join(consumer, 'worker-probe.mjs'), `import {parentPort} from 'node:worker_threads';\n${importProbe}\nparentPort.postMessage({result,kind:'worker'});\n`);
      fs.writeFileSync(path.join(consumer, 'worker-main.mjs'), `import assert from 'node:assert/strict';import {Worker} from 'node:worker_threads';\nconst worker=new Worker(new URL('./worker-probe.mjs',import.meta.url));let message;\nawait new Promise((resolve,reject)=>{worker.on('message',value=>{message=value;});worker.on('error',reject);worker.on('exit',code=>code===0?resolve():reject(new Error('worker exit '+code)));});\nassert.deepEqual(message,{result:42,kind:'worker'});console.log(JSON.stringify(message));\n`);
      assert.equal(JSON.parse(run(binary, ['node-probe.mjs'], consumer)).result, 42);
      assert.equal(JSON.parse(run(binary, ['worker-main.mjs'], consumer)).result, 42);
      fs.writeFileSync(path.join(consumer, 'consumer.mts'), `import {createRmtKernelScheduler,type RmtSchedulerHostPort,type RmtAbortSignal} from '@ccslabs/xtend-rmt-kernel';\nconst host:RmtSchedulerHostPort={now:()=>0,queueMicrotask:()=>{},setTimeout:()=>0,clearTimeout:()=>{},createAbortController:()=>({signal:{aborted:false},abort(){}})};\nconst scheduler=createRmtKernelScheduler({hostPort:host});const job=scheduler.schedule({lane:'visible'},ctx=>{const signal:RmtAbortSignal|null=ctx.signal;return signal?.aborted||false;});const result:Promise<boolean>=job.result;void result;\n// @ts-expect-error no default host\ncreateRmtKernelScheduler();\n// @ts-expect-error no legacy lane\nscheduler.schedule({lane:'visible_commit'},()=>0);\n`);
      fs.writeFileSync(path.join(consumer, 'tsconfig.json'), JSON.stringify({ compilerOptions: { noEmit: true, strict: true, module: 'NodeNext', moduleResolution: 'NodeNext', target: 'ES2022', lib: ['ES2022'], types: [] }, files: ['consumer.mts'] }));
      run(binary, [require.resolve('typescript/bin/tsc'), '-p', 'tsconfig.json'], consumer);
      t.diagnostic(`Node ${version} / npm 11.17.0: offline standalone install, no-ambient Node+worker import and no-DOM installed types passed; tarball sha256 ${archiveDigest}`);
    }
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
});

test('independent package types compile without DOM libraries and infer native signals', () => {
  execFileSync(process.execPath, [
    require.resolve('typescript/bin/tsc'),
    '--noEmit', '--strict', '--module', 'nodenext', '--moduleResolution', 'nodenext',
    '--lib', 'es2022', '--types', 'node', 'tests/types/rmt_kernel_package.mts', 'tests/types/rmt_kernel_host.mts'
  ], { cwd: fileURLToPath(new URL('../..', import.meta.url)), stdio: 'pipe' });
});

test('direct kernel and native host remain structurally compatible with runtime consumers', () => {
  execFileSync(process.execPath, [
    require.resolve('typescript/bin/tsc'),
    '--noEmit', '--strict', '--module', 'nodenext', '--moduleResolution', 'nodenext',
    '--lib', 'es2022,dom', '--types', 'node', 'tests/types/rmt_kernel_compat.mts'
  ], { cwd: fileURLToPath(new URL('../..', import.meta.url)), stdio: 'pipe' });
});

test('independent source has no host discovery, imports, or runtime dependency', () => {
  const source = fs.readFileSync(new URL('../../rmt-kernel/src/scheduler.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\bglobalThis\b|\bwindow\b|\bdocument\b|Date\.now|\bnew AbortController\b|^\s*import\s/mu);
  assert.doesNotMatch(source, /panicMonitor|allowLegacyLanes|LEGACY_LANES|preferPostTask/u);
  const manifest = JSON.parse(fs.readFileSync(new URL('../../rmt-kernel/package.json', import.meta.url)));
  assert.equal(manifest.name, '@ccslabs/xtend-rmt-kernel');
  for (const kind of ['dependencies', 'optionalDependencies', 'peerDependencies']) assert.equal(Object.keys(manifest[kind] || {}).length, 0);
  for (const file of ['scheduler.js', 'scheduler.d.ts']) assert.deepEqual(fs.readFileSync(new URL(`../../rmt-kernel/src/${file}`, import.meta.url)), fs.readFileSync(new URL(`../../rmt-kernel/dist/${file}`, import.meta.url)), `Stale kernel output ${file}`);
});

test('strict kernel requires all five host methods and validates requests atomically', () => {
  assert.throws(() => createRmtKernelScheduler(), TypeError);
  assert.throws(() => createRmtKernelScheduler({}), TypeError);
  for (const name of ['now', 'queueMicrotask', 'setTimeout', 'clearTimeout', 'createAbortController']) {
    const host = { ...createDeterministicHost() };
    delete host[name];
    assert.throws(() => createRmtKernelScheduler({ hostPort: host }), new RegExp(name, 'u'));
  }
  const host = createDeterministicHost();
  const scheduler = createRmtKernelScheduler({ hostPort: host });
  let runs = 0;
  for (const request of [null, [], { schema: 'unknown' }, { lane: 'critical_input' }, { lane: null }, { strategy: 'delay' }, { strategy: '' }, { priority: -1 }, { priority: 101 }, { priority: NaN }, { priority: Infinity }, { priority: '80' }, { priority: null }]) {
    assert.throws(() => scheduler.schedule(request, () => ++runs), TypeError);
  }
  assert.equal(runs, 0);
  assert.equal(scheduler.snapshot().telemetry.scheduled, 0);
  assert.deepEqual(scheduler.snapshot().pendingJobIds, []);
  assert.throws(() => createRmtKernelScheduler({ hostPort: host, isBlocked: true }), TypeError);
  const rejecting = createRmtKernelScheduler({ hostPort: host, isBlocked() { throw new Error('admission'); } });
  assert.throws(() => rejecting.schedule({}, () => ++runs), /admission/u);
  assert.equal(rejecting.snapshot().telemetry.scheduled, 0);
  assert.deepEqual(rejecting.snapshot().pendingJobIds, []);
  scheduler.dispose();
  rejecting.dispose();
});

test('admission reentrancy cannot overwrite a job with the same explicit ID', async () => {
  const host = createDeterministicHost();
  let reentered = false;
  let inner;
  let scheduler;
  scheduler = createRmtKernelScheduler({ hostPort: host, isBlocked(request) {
    if (!reentered) {
      reentered = true;
      inner = scheduler.schedule(request, () => 'inner');
    }
    return false;
  } });
  assert.throws(() => scheduler.schedule({ id: 'shared' }, () => 'outer'), /Duplicate scheduler job id/u);
  assert.equal(scheduler.getJob('shared'), inner);
  assert.equal(scheduler.snapshot().telemetry.scheduled, 1);
  await host.flushMicrotasks();
  assert.equal(await inner, 'inner');
  scheduler.dispose();
});

test('reentrant admission and host disposal cannot leave an unregistered job pending', () => {
  for (const phase of ['admission', 'clock', 'abort-controller']) {
    const host = createDeterministicHost();
    let scheduler;
    let controller;
    const port = { ...host,
      now() { if (phase === 'clock' && scheduler) scheduler.dispose(); return host.now(); },
      createAbortController() {
        controller = new AbortController();
        if (phase === 'abort-controller') scheduler.dispose();
        return controller;
      }
    };
    scheduler = createRmtKernelScheduler({ hostPort: port,
      isBlocked() { if (phase === 'admission') scheduler.dispose(); return false; } });
    assert.throws(() => scheduler.schedule({}, () => assert.fail('disposed work ran')), /disposed/u);
    assert.equal(scheduler.snapshot().disposed, true);
    assert.equal(scheduler.snapshot().telemetry.scheduled, 0);
    assert.deepEqual(scheduler.snapshot().pendingJobIds, []);
    if (controller) assert.equal(controller.signal.aborted, true);
  }
});

test('canonical scheduler retains ordering, async release, cancellation and admission', async () => {
  const host = createDeterministicHost();
  const scheduler = createRmtKernelScheduler({ hostPort: host });
  const seen = [];
  const low = scheduler.schedule({ lane: 'background' }, () => seen.push('background'));
  const high = scheduler.schedule({ lane: 'user-blocking' }, () => seen.push('blocking'));
  const visible = scheduler.schedule({ lane: 'visible' }, async (ctx) => {
    seen.push('before-yield');
    await ctx.yield();
    seen.push('after-yield');
    return 17;
  });
  await host.flushMicrotasks();
  assert.equal(await visible, 17);
  await Promise.all([high, low]);
  assert.deepEqual(seen, ['blocking', 'before-yield', 'after-yield', 'background']);
  assert.equal(scheduler.getJob(visible.id), visible);
  let release;
  const waiting = scheduler.schedule({}, () => new Promise((resolve) => { release = resolve; }));
  const follower = scheduler.schedule({ lane: 'background' }, () => 'follower');
  await host.flushMicrotasks();
  assert.equal(waiting.status, 'waiting');
  assert.equal(await follower, 'follower');
  waiting.cancel('test');
  release('late');
  await assert.rejects(waiting.result, { name: 'AbortError' });
  const blockedScheduler = createRmtKernelScheduler({ hostPort: host, isBlocked: () => true });
  const blocked = blockedScheduler.schedule({}, () => assert.fail('blocked callback ran'));
  assert.equal(blocked.status, 'panic_blocked');
  await assert.rejects(blocked.result, { name: 'AbortError' });
  blockedScheduler.dispose();
  scheduler.dispose();
});

for (const strategy of ['after_paint', 'idle', 'postTask']) {
  test(`new kernel ${strategy} host barriers preserve authority, yield and stale-callback cancellation`, async () => {
    const host = createDeterministicHost();
    const callbacks = [];
    const cancelled = [];
    const register = (callback, options) => {
      const entry = { callback, options };
      callbacks.push(entry);
      return entry;
    };
    host.requestAnimationFrame = register;
    host.cancelAnimationFrame = (entry) => cancelled.push(entry);
    host.requestIdleCallback = register;
    host.cancelIdleCallback = (entry) => cancelled.push(entry);
    if (strategy === 'postTask') host.postTask = (callback, options) => { register(callback, options); return Promise.resolve(); };
    const scheduler = createRmtKernelScheduler({ hostPort: host });
    const request = { lane: 'background', strategy: strategy === 'postTask' ? 'microtask' : strategy };
    const seen = [];
    const background = scheduler.schedule(request, () => seen.push('background'));
    await host.flushMicrotasks();
    assert.equal(scheduler.snapshot().activeJobId, null);
    assert.equal(background.status, 'waiting');
    const input = scheduler.schedule({ lane: 'user-blocking' }, () => seen.push('input'));
    await host.flushMicrotasks();
    if (strategy === 'postTask') {
      assert.equal(callbacks[0].options.priority, 'background');
      assert.equal(callbacks[1].options.priority, 'user-blocking');
      callbacks.pop().callback();
      await host.flushMicrotasks();
    }
    assert.equal(input.status, 'completed');
    assert.deepEqual(seen, ['input']);
    callbacks.shift().callback();
    if (strategy === 'after_paint') callbacks.shift().callback();
    await host.flushMicrotasks();
    assert.equal(background.status, 'completed');
    assert.deepEqual(seen, ['input', 'background']);
    assert.equal(callbacks.length, 0);

    const stale = scheduler.schedule(request, () => seen.push('stale'));
    await host.flushMicrotasks();
    const late = callbacks.shift();
    stale.cancel('test-cancel');
    late.callback();
    await host.flushMicrotasks();
    await assert.rejects(stale.result, { name: 'AbortError' });
    assert.equal(callbacks.length, 0);
    assert.ok(!seen.includes('stale'));
    assert.ok(strategy === 'postTask' ? late.options.signal.aborted : cancelled.includes(late));

    const timed = scheduler.schedule({ ...request, timeoutMs: 1 }, () => seen.push('expired'));
    await host.flushMicrotasks();
    const expired = callbacks.shift();
    await host.advance(2);
    expired.callback();
    await host.flushMicrotasks();
    await assert.rejects(timed.result, { name: 'AbortError' });
    assert.ok(!seen.includes('expired'));

    let starts = 0;
    let resumed = 0;
    const yielding = scheduler.schedule(request, async (context) => {
      starts++;
      await context.yield();
      resumed++;
      return 'continued';
    });
    await host.flushMicrotasks();
    for (let count = 0; count < 8 && yielding.status !== 'completed'; count++) {
      assert.ok(callbacks.length > 0);
      callbacks.shift().callback();
      await host.flushMicrotasks();
    }
    assert.equal(await yielding, 'continued');
    assert.equal(starts, 1);
    assert.equal(resumed, 1);

    const cancelledYield = scheduler.schedule(request, async (context) => {
      starts++;
      await context.yield();
      resumed++;
    });
    await host.flushMicrotasks();
    callbacks.shift().callback();
    if (strategy === 'after_paint') callbacks.shift().callback();
    await host.flushMicrotasks();
    assert.equal(cancelledYield.status, 'yielded');
    const staleContinuation = callbacks.shift();
    cancelledYield.cancel('cancel-continuation');
    staleContinuation.callback();
    await host.flushMicrotasks();
    await assert.rejects(cancelledYield.result, { name: 'AbortError' });
    assert.equal(starts, 2);
    assert.equal(resumed, 1);
    assert.equal(callbacks.length, 0);

    const disposing = scheduler.schedule(request, () => seen.push('disposed'));
    await host.flushMicrotasks();
    const staleAfterDispose = callbacks.shift();
    scheduler.dispose();
    staleAfterDispose.callback();
    await host.flushMicrotasks();
    await assert.rejects(disposing.result, { name: 'AbortError' });
    assert.ok(!seen.includes('disposed'));
    assert.equal(callbacks.length, 0);
  });
}

test('new kernel falls back to supplied portable ports without native capabilities', async () => {
  const host = createDeterministicHost();
  host.createAbortController = () => null;
  const scheduler = createRmtKernelScheduler({ hostPort: host });
  for (const strategy of ['after_paint', 'idle', 'microtask']) {
    const handle = scheduler.schedule({ strategy }, () => strategy);
    await host.flushMicrotasks();
    assert.equal(await handle, strategy);
    assert.equal(handle.signal, null);
  }
  const cancelled = scheduler.schedule({ delayMs: 2 }, () => assert.fail('logical cancellation failed'));
  cancelled.cancel('logical-only');
  await host.advance(3);
  await assert.rejects(cancelled.result, { name: 'AbortError' });
  scheduler.dispose();
});

for (const mode of ['paint-throw', 'idle-throw', 'postTask-throw', 'postTask-reject']) {
  test(`new kernel settles ${mode} host failures`, async () => {
    const host = createDeterministicHost();
    const fail = () => { throw new Error(mode); };
    if (mode.startsWith('paint')) host.requestAnimationFrame = fail;
    else if (mode.startsWith('idle')) host.requestIdleCallback = fail;
    else host.postTask = mode.endsWith('reject') ? () => Promise.reject(new Error(mode)) : fail;
    const scheduler = createRmtKernelScheduler({ hostPort: host });
    const handle = scheduler.schedule({ strategy: mode.startsWith('paint') ? 'after_paint' : mode.startsWith('idle') ? 'idle' : 'microtask' }, () => assert.fail('failed dispatch ran work'));
    await host.flushMicrotasks();
    await assert.rejects(handle.result, new RegExp(mode, 'u'));
    assert.equal(handle.status, 'failed');
    assert.equal(scheduler.snapshot().activeJobId, null);
    scheduler.dispose();
  });
}

test('observer diagnostics are bounded FIFO with cumulative counters and isolated payloads', async () => {
  for (const capacity of [0, 2, 200, Infinity, undefined, -1, 0.5, '2', null, NaN]) {
    const host = createDeterministicHost();
    const scheduler = createRmtKernelScheduler({ hostPort: host, maxDiagnostics: capacity, maxCompletedJobs: 2, observer() { throw new Error('secret observer payload'); } });
    for (let index = 0; index < 70; index++) {
      const handle = scheduler.schedule({ id: `job-${index}` }, () => index);
      await host.flushMicrotasks();
      // Reaching maxMicrotaskTurns intentionally uses a host timer.
      await host.advance(0);
      assert.equal(await handle, index);
    }
    const expectedCapacity = capacity === Infinity ? Infinity : Number.isSafeInteger(capacity) && capacity >= 0 ? capacity : 200;
    const expectedRetained = Math.min(210, expectedCapacity);
    const snapshot = scheduler.snapshot();
    assert.equal(snapshot.diagnosticCount, expectedRetained);
    assert.equal(snapshot.telemetry.observerErrors, 210);
    assert.equal(snapshot.telemetry.diagnosticsDropped, 210 - expectedRetained);
    assert.equal(snapshot.counts.completed, 2);
    assert.equal(snapshot.telemetry.completed, 70);
    const diagnostics = scheduler.listDiagnostics();
    assert.equal(diagnostics.length, expectedRetained);
    assert.doesNotMatch(JSON.stringify(diagnostics), /secret observer payload/u);
    if (expectedRetained) {
      assert.equal(diagnostics.at(-1).jobId, 'job-69');
      diagnostics[0].jobId = 'mutated';
      assert.notEqual(scheduler.listDiagnostics()[0].jobId, 'mutated');
    }
    if (capacity === 2) assert.deepEqual(scheduler.listDiagnostics().map((entry) => entry.jobId), ['job-69', 'job-69']);
    scheduler.dispose();
    assert.equal(scheduler.snapshot().telemetry.observerErrors, 210);
    assert.equal(scheduler.snapshot().telemetry.diagnosticsDropped, 210 - expectedRetained);
  }
});

test('host provider binds partial hosts and optional native capabilities outside kernel', async () => {
  const deterministic = createDeterministicHost();
  const target = {
    offset: 13,
    performance: { now() { return 7; } },
    setTimeout: deterministic.setTimeout,
    clearTimeout: deterministic.clearTimeout,
    queueMicrotask: deterministic.queueMicrotask,
    AbortController,
    requestAnimationFrame() { assert.equal(this, target); return 42; },
    scheduler: { postTask() { return Promise.resolve(); } }
  };
  const injected = { value: 31, now() { return this.value + deterministic.now(); }, scheduleTimeout: deterministic.setTimeout };
  const port = createRmtSchedulerHostPort({ globalTarget: target, hostPort: injected, preferPostTask: false });
  assert.equal(port.now(), 31);
  assert.equal(port.requestAnimationFrame(() => {}), 42);
  assert.equal(port.postTask, undefined);
  const scheduler = createRmtKernelScheduler({ hostPort: port });
  const job = scheduler.schedule({}, () => 'partial');
  await deterministic.flushMicrotasks();
  assert.equal(await job, 'partial');
  scheduler.dispose();
  const compat = createCompatScheduler({ globalTarget: target, hostPort: injected, preferPostTask: false });
  const delayed = compat.schedule({ delay: 2 }, () => 'compat-partial');
  await deterministic.flushMicrotasks();
  assert.equal(delayed.status, 'queued');
  await deterministic.advance(2);
  assert.equal(await delayed, 'compat-partial');
  compat.dispose();
});

test('compatibility factory preserves no-argument boot and legacy normalization', async () => {
  const defaultScheduler = createCompatScheduler();
  assert.equal(await defaultScheduler.schedule({}, () => 'default-host'), 'default-host');
  defaultScheduler.dispose();
  const host = createDeterministicHost();
  const scheduler = createCompatScheduler({ host, strict: true, allowLegacyLanes: true, preferPostTask: false });
  const seen = [];
  const handle = scheduler.schedule({ endpoint: 'legacy.endpoint', lane: 'critical_input', priority: 420, kind: 'delay', delay: 4, budget: { class: 'legacy' }, chunking: { maxChunkMs: 3 } }, (ctx) => { seen.push(ctx); return 'done'; });
  assert.equal(handle.snapshot().request.lane, 'user-blocking');
  assert.equal(handle.snapshot().request.endpointName, 'legacy.endpoint');
  assert.equal(handle.snapshot().request.priority, 100);
  assert.equal(handle.snapshot().request.budgetClass, 'legacy');
  assert.equal(handle.snapshot().request.maxChunkMs, 3);
  await host.flushMicrotasks();
  assert.equal(seen.length, 0);
  await host.advance(4);
  assert.equal(await handle, 'done');
  assert.equal(scheduler.getJob(handle.id), handle);
  const browser = createRmtBrowserScheduler({ scheduler });
  assert.equal(browser.kernelScheduler, scheduler);
  browser.dispose();
  const after = scheduler.schedule({}, () => 'still alive');
  await host.flushMicrotasks();
  assert.equal(await after, 'still alive');
  scheduler.dispose();
  assert.throws(() => scheduler.schedule({}, () => {}), /disposed/u);
});

test('compatibility monitor adapter preserves predicate precedence and observer alias', async () => {
  const host = createDeterministicHost();
  const monitor = { getSnapshot: () => ({ state: 'quarantined' }) };
  const blockedScheduler = createCompatScheduler({ hostPort: host, panicMonitor: monitor });
  const blocked = blockedScheduler.schedule({}, () => assert.fail('monitor was ignored'));
  await assert.rejects(blocked.result, { name: 'AbortError' });
  assert.equal(blocked.status, 'panic_blocked');
  const events = [];
  const scheduler = createCompatScheduler({ hostPort: host, panicMonitor: monitor, isPanicBlocked: () => false, observerPort: { onJobEvent(event) { events.push(event); } } });
  const job = scheduler.schedule({}, () => 'predicate');
  await host.flushMicrotasks();
  assert.equal(await job, 'predicate');
  assert.deepEqual(events.map((event) => event.phase), ['queued', 'running', 'completed']);
  assert.equal(scheduler.snapshot().telemetry.observerErrors, 0);
  scheduler.dispose();
  blockedScheduler.dispose();
});

test('one external lane mapper serves browser and injected Engine composition', async () => {
  const expected = [
    ['critical_input', 'user-blocking'], ['visible_commit', 'visible'],
    ['hydration_followup', 'visible'], ['background_prepare', 'background'],
    ['idle_maintenance', 'idle']
  ];
  const host = createDeterministicHost();
  const scheduler = createRmtKernelScheduler({ hostPort: host });
  const browser = createRmtBrowserScheduler({ scheduler });
  for (const [legacy, canonical] of expected) {
    assert.equal(isLegacyRmtSchedulerLane(legacy), true);
    assert.equal(normalizeRmtSchedulerLane(legacy), 'visible');
    assert.equal(normalizeRmtSchedulerLane(legacy, { allowLegacy: true }), canonical);
    const handle = browser.scheduleEndpoint('browser.compat', 'mapping', (context) => context.lane, { lane: legacy });
    await host.flushMicrotasks();
    assert.equal(await handle, canonical);
  }
  for (const unknown of ['__proto__', 'constructor', 'toString', 'unknown']) {
    assert.equal(isLegacyRmtSchedulerLane(unknown), false);
    assert.equal(normalizeRmtSchedulerLane(unknown, { allowLegacy: true, fallback: 'background' }), 'background');
  }
  const engineSource = fs.readFileSync(new URL('../../xtendrmt/runtime/modules/rmt-engine-controller.js', import.meta.url), 'utf8');
  const scope = { __XTENDRMT_GLOBAL__: { AppModules: {} } };
  vm.runInNewContext(engineSource, scope);
  const calls = [];
  const engine = scope.__XTENDRMT_GLOBAL__.AppModules.createRmtEngineController({
    scheduler,
    hostAdapter: { now: host.now, createAbortController: host.createAbortController },
    schedulerCompatPort: {
      normalizeRmtSchedulerLane(value, options) {
        calls.push({ value, options });
        return normalizeRmtSchedulerLane(value, options);
      },
      normalizeRmtSchedulerRequest
    }
  });
  const handle = engine.deferred('engine.mapping', () => 42, { lane: 'background_prepare' });
  await host.flushMicrotasks();
  assert.equal(await handle, 42);
  assert.equal(handle.snapshot().request.lane, 'background');
  assert.ok(calls.length >= 1);
  assert.ok(calls.every((call) => call.value === 'background_prepare' && call.options.allowLegacy === true && call.options.fallback === 'background'));
  const missing = scope.__XTENDRMT_GLOBAL__.AppModules.createRmtEngineController({ scheduler, hostAdapter: {} });
  assert.throws(() => missing.deferred('missing-port', () => {}), /schedulerCompatPort.normalizeRmtSchedulerLane/u);
  browser.dispose();
  scheduler.dispose();
});

test('browser and Engine preserve permissive legacy requests with a strict injected authority', async () => {
  const host = createDeterministicHost();
  const kernel = createRmtKernelScheduler({ hostPort: host });
  const delegated = [];
  const authority = Object.freeze({ ...kernel, schedule(request, callback) {
    const handle = kernel.schedule(request, callback);
    delegated.push({ request, handle });
    return handle;
  } });
  const browser = createRmtBrowserScheduler({ scheduler: authority });
  for (const [priority, expected] of [[500, 100], ['80', 80]]) {
    const direct = browser.schedule({ lane: 'unknown-old-lane', priority, strategy: 'unknown-old-strategy' }, () => 'browser-direct');
    assert.equal(direct, delegated.at(-1).handle);
    assert.equal(delegated.at(-1).request.priority, expected);
    assert.equal(delegated.at(-1).request.lane, 'visible');
    assert.equal(delegated.at(-1).request.strategy, 'microtask');
    const endpoint = browser.scheduleEndpoint('browser.endpoint', 'legacy', () => 'browser-endpoint', { lane: 'unknown-old-lane', priority, strategy: 'unknown-old-strategy' });
    assert.equal(endpoint, delegated.at(-1).handle);
    assert.equal(delegated.at(-1).request.priority, expected);
    assert.equal(delegated.at(-1).request.lane, 'visible');
    assert.equal(delegated.at(-1).request.strategy, 'microtask');
    await host.flushMicrotasks();
    assert.equal(await direct, 'browser-direct');
    assert.equal(await endpoint, 'browser-endpoint');
  }
  const scope = { __XTENDRMT_GLOBAL__: { AppModules: { normalizeRmtSchedulerLane, normalizeRmtSchedulerRequest } } };
  vm.runInNewContext(fs.readFileSync(new URL('../../xtendrmt/runtime/modules/rmt-engine-controller.js', import.meta.url), 'utf8'), scope);
  const engine = scope.__XTENDRMT_GLOBAL__.AppModules.createRmtEngineController({ scheduler: authority, hostAdapter: { now: host.now, createAbortController: host.createAbortController } });
  for (const [priority, expected] of [[500, 100], ['80', 80], ['invalid', 50], [Infinity, 50], [undefined, 50], [null, 50], [-10, 0]]) {
    const handle = engine.schedule('engine.legacy', () => 'engine', { lane: 'unknown-old-lane', priority, strategy: 'unknown-old-strategy' });
    assert.equal(handle, delegated.at(-1).handle);
    assert.equal(delegated.at(-1).request.priority, expected);
    assert.equal(delegated.at(-1).request.lane, 'background');
    assert.equal(delegated.at(-1).request.strategy, 'microtask');
    await host.flushMicrotasks();
    assert.equal(await handle, 'engine');
  }
  const visible = engine.afterPaint('engine.paint', () => 'paint', { lane: 'unknown-old-lane', priority: 500 });
  assert.equal(visible, delegated.at(-1).handle);
  assert.equal(delegated.at(-1).request.lane, 'visible');
  assert.equal(delegated.at(-1).request.strategy, 'after_paint');
  await host.flushMicrotasks();
  assert.equal(await visible, 'paint');
  const timed = engine.deferred('engine.timeout-alias', () => new Promise(() => {}), { timeout: 2 });
  assert.equal(timed, delegated.at(-1).handle);
  assert.equal(delegated.at(-1).request.timeoutMs, 2);
  await host.flushMicrotasks();
  assert.equal(timed.status, 'waiting');
  await host.advance(2);
  await assert.rejects(timed.result, { name: 'AbortError' });
  assert.equal(timed.status, 'aborted');
  assert.equal(timed.signal.aborted, true);
  browser.dispose();
  assert.equal(authority.snapshot().disposed, false);
  kernel.dispose();
});
