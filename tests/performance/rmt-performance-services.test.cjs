const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const reporting = require('../../tools/performance-reporting');
const { assembleRmtKernelModuleSource } = require('../../xtend-builder/generators/rmt-kernel-lab');
const sourceManifest = require('../../xtendrmt/kernel/rmt-kernel-sources.json');
const serviceModule = () => import('../../xtendrmt/rmt-performance-runtime.js');

function legacyFactory() {
    const global = { AppModules: {} };
    const context = vm.createContext({ __XTENDRMT_GLOBAL__: global });
    for (const file of ['xtendrmt/runtime/modules/rmt-performance-runtime.js',
        'tools/performance-reporting/rmt-performance-reporting.js',
        'tools/performance-reporting/rmt-performance-compatibility.js']) {
        const entry = sourceManifest.modules.find(module => module.sourcePath === file);
        const source = assembleRmtKernelModuleSource(fs.readFileSync(path.join(root, file), 'utf8'), entry);
        vm.runInContext(source, context, { filename: file });
    }
    return global.AppModules.createRmtPerformanceRuntime;
}
const json = value => JSON.parse(JSON.stringify(value));

test('a clean ESM import creates no ambient factory mirror or browser monitor', () => {
    const run = spawnSync(process.execPath, ['--input-type=module', '--eval', `
        import assert from 'node:assert/strict';
        let observers = 0;
        globalThis.PerformanceObserver = class { constructor() { observers++; } };
        assert.equal(Object.hasOwn(globalThis, 'AppModules'), false);
        const api = await import('./xtendrmt/rmt-performance-runtime.js');
        assert.equal(typeof api.createRmtPerformanceRuntime, 'function');
        assert.equal(Object.hasOwn(globalThis, 'AppModules'), false);
        const sentinel = Object.freeze({ existing: true });
        globalThis.AppModules = sentinel;
        await import('./xtendrmt/runtime/modules/rmt-performance-runtime.js?isolated-import');
        assert.strictEqual(globalThis.AppModules, sentinel);
        assert.deepEqual(Object.keys(globalThis.AppModules), ['existing']);
        assert.equal(observers, 0);
    `], { cwd: root, encoding: 'utf8', timeout: 10000 });
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
    assert.equal(run.error, undefined);
});

test('private imports and CommonJS exports ignore mutable and frozen ambient build-macro sentinels', () => {
    const run = spawnSync(process.execPath, ['--input-type=module', '--eval', `
        import assert from 'node:assert/strict';
        import { createRequire } from 'node:module';
        const require = createRequire(process.cwd() + '/package.json');
        let observers = 0;
        globalThis.PerformanceObserver = class { constructor() { observers++; } };
        const sentinel = Object.freeze({ existing: true });
        globalThis.AppModules = sentinel;
        for (const frozen of [false, true]) {
            const modules = { existing: true };
            const macro = { AppModules: frozen ? Object.freeze(modules) : modules };
            globalThis.__XTENDRMT_GLOBAL__ = frozen ? Object.freeze(macro) : macro;
            const api = await import('./xtendrmt/rmt-performance-runtime.js?macro=' + frozen);
            const measurement = await import('./xtendrmt/runtime/modules/rmt-performance-runtime.js?macro=' + frozen);
            const compat = await import('./xtendrmt/rmt-scheduler-compat.js?macro=' + frozen);
            const generic = await import('./xtendrmt/rmt-dom-renderer.js?macro=' + frozen);
            assert.equal(typeof api.createRmtPerformanceRuntime, 'function');
            assert.equal(typeof measurement.createRmtPerformanceMeasurementRuntime, 'function');
            assert.equal(typeof compat.normalizeRmtSchedulerRequest, 'function');
            assert.equal(compat.normalizeRmtSchedulerLane('critical_input', { allowLegacy: true }), 'user-blocking');
            assert.equal(typeof generic.createRmtDomRenderer, 'function');
            for (const file of ['./tools/performance-reporting', './tools/performance-reporting/rmt-performance-reporting.js']) {
                delete require.cache[require.resolve(file)];
            }
            const reporting = require('./tools/performance-reporting');
            assert.equal(typeof reporting.createRmtPerformanceReportingFactory, 'function');
            assert.equal(typeof reporting.createRmtPerformanceReporting, 'function');
            assert.strictEqual(globalThis.AppModules, sentinel);
            assert.deepEqual(Object.keys(sentinel), ['existing']);
            assert.strictEqual(globalThis.__XTENDRMT_GLOBAL__, macro);
            assert.strictEqual(macro.AppModules, modules);
            assert.deepEqual(Object.keys(macro), ['AppModules']);
            assert.deepEqual(Object.keys(modules), ['existing']);
            assert.equal(observers, 0);
        }
    `], { cwd: root, encoding: 'utf8', timeout: 10000 });
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
    assert.equal(run.error, undefined);
});

test('productive service has no reporting code or compiler import', async () => {
    const { createRmtPerformanceRuntime } = await serviceModule();
    const runtime = createRmtPerformanceRuntime({ collectBrowserSignals: false });
    assert.equal(runtime.exportRunReport, undefined);
    assert.equal(runtime.createRunBaseline, undefined);
    const entry = fs.readFileSync(path.join(root, 'xtendrmt/rmt-performance-runtime.js'), 'utf8');
    const source = fs.readFileSync(path.join(root, 'xtendrmt/runtime/modules/rmt-performance-runtime.js'), 'utf8');
    assert.doesNotMatch(entry, /import\s+.*(?:tools|reporting)/);
    assert.doesNotMatch(source, /function (?:createRunBaseline|createTrendSeries|writeArtifact|runAutomationHarness|createCiSummary)\b/);
    assert.equal(runtime.evaluateBudget('visible_commit', { durationMs: 99 }).withinBudget, false);
});

test('missing scheduler authority fails closed without invoking work or recording work', async () => {
    const { createRmtPerformanceRuntime } = await serviceModule();
    const runtime = createRmtPerformanceRuntime({ collectBrowserSignals: false,
        rmt: { deferred() { throw new Error('Legacy implicit dispatch is not an authority'); } } });
    let calls = 0;
    assert.throws(() => runtime.scheduleEndpoint('visible_commit', 'test', () => ++calls),
        error => error instanceof TypeError && error.code === 'rmt.performance.scheduler_missing');
    assert.equal(calls, 0);
    assert.equal(runtime.getSnapshot().history.length, 0);
});

test('endpoint requests use scaled presets and preserve the scheduler handle and cancellation', async () => {
    const { createRmtPerformanceRuntime } = await serviceModule();
    const { createRmtKernelScheduler } = await import('../../xtendrmt/rmt-kernel-scheduler.js');
    const scheduler = createRmtKernelScheduler({ hostPort: { now: () => 1, queueMicrotask,
        setTimeout, clearTimeout, requestAnimationFrame: callback => setTimeout(() => callback(1), 0),
        cancelAnimationFrame: clearTimeout }, isBlocked: () => false });
    let authorityHandle, request;
    const runtime = createRmtPerformanceRuntime({ collectBrowserSignals: false,
        scheduler: { schedule(input, callback) { request = input; return authorityHandle = scheduler.schedule(input, callback); } } });
    let ran = false;
    const handle = runtime.scheduleEndpoint('render_prepared', 'surface', () => { ran = true; return 42; });
    assert.strictEqual(handle, authorityHandle);
    assert.equal(request.priority, 88);
    assert.equal(request.lane, 'visible');
    assert.equal(await handle, 42);
    assert.equal(ran, true);
    assert.equal(runtime.getSnapshot().history.length, 1);
    assert.equal(runtime.getEndpointProfile('idle_maintenance').priority, 24);
    assert.equal(runtime.getEndpointProfile('critical_input').priority, 100);
    assert.equal(runtime.resolveEndpointPlan('visible_commit', { priority: 61 }).priority, 61);
    assert.throws(() => runtime.resolveEndpointPlan('visible_commit', { priority: 420 }), TypeError);
    const policyRuntime = createRmtPerformanceRuntime({ collectBrowserSignals: false,
        schedulerDiagnostics: { resolveSchedulingPolicy: () => ({ priority: 420 }) } });
    assert.equal(policyRuntime.resolveEndpointPlan('visible_commit').priority, 84);
    const cancelled = runtime.scheduleEndpoint('background_prepare', 'later', () => { throw new Error('cancelled callback ran'); }, { delay: 100 });
    assert.equal(cancelled.cancel('test'), true);
    await assert.rejects(cancelled.result);
    scheduler.dispose();
});

test('reporting and legacy composition share exactly one live measurement state and observer set', async () => {
    const { createRmtPerformanceRuntime } = await serviceModule();
    const observers = [];
    class Observer {
        static supportedEntryTypes = ['longtask', 'event', 'first-input', 'long-animation-frame'];
        constructor(callback) { this.callback = callback; observers.push(this); }
        observe() {}
        disconnect() { this.stopped = true; }
    }
    let time = 10;
    const options = { now: () => time, PerformanceObserverCtor: Observer, windowTarget: {} };
    const runtime = createRmtPerformanceRuntime(options);
    const count = observers.length;
    assert.equal(count, 4);
    const reports = reporting.createRmtPerformanceReporting(runtime, options);
    assert.equal(observers.length, count);
    runtime.reportEndpointSample('visible_commit', { durationMs: 10, measurementPhase: 'cold', rootId: 'one' });
    const before = reports.exportRunReport('before');
    time = 20;
    runtime.reportEndpointSample('visible_commit', { durationMs: 40, measurementPhase: 'warm', rootId: 'two' });
    const after = reports.exportRunReport('after');
    assert.equal(before.summary.sampleCount, 1);
    assert.equal(after.summary.sampleCount, 2);
    assert.equal(after.summary.violationCount, 1);
    const warm = reports.exportRunReport({ measurementPhases: ['warm'] });
    assert.equal(warm.summary.sampleCount, 1);
    assert.equal(warm.snapshot.metricComparison.internal.avgDurationMs, 40);
    const baseline = reports.createRunBaseline([before]);
    assert.equal(reports.compareRunReportToBaseline(after, baseline).kind, 'rmt_performance_baseline_comparison');
    assert.equal(reports.createTrendSeries([before, after]).kind, 'rmt_performance_trend_series');
    runtime.reset();
    assert.equal(reports.exportRunReport().summary.sampleCount, 0);
    runtime.stopBrowserSignalCollection();
    assert.equal(observers.filter(observer => observer.stopped).length, count);

    const createLegacy = legacyFactory();
    const legacy = createLegacy(options);
    assert.equal(observers.length, count * 2);
    legacy.reportEndpointSample('visible_commit', { durationMs: 7 }, { priority: 420 });
    assert.equal(legacy.resolveEndpointPlan('visible_commit', { priority: 420 }).priority, 100);
    assert.equal(legacy.exportRunReport().summary.sampleCount, legacy.getSnapshot().history.length);
    legacy.stopBrowserSignalCollection();
    assert.throws(() => createLegacy({ ...options, historyStorage: {
        readJson() { throw new Error('storage unavailable'); }, writeJson() {}
    } }), /storage unavailable/);
    assert.equal(observers.filter(observer => observer.stopped).length, observers.length);
});

test('compiler tooling preserves persisted history, CI artifacts and automation hooks', async () => {
    const { createRmtPerformanceRuntime } = await serviceModule();
    const records = new Map(), writes = [], hooks = [];
    const options = { now: () => 50, collectBrowserSignals: false,
        historyStorage: { readJson: (key, fallback) => records.get(key) || fallback,
            writeJson: (key, value) => records.set(key, json(value)) },
        artifactWriter: { writeText(file, text) { writes.push({ file, text }); return true; } } };
    const runtime = createRmtPerformanceRuntime(options);
    const reports = reporting.createRmtPerformanceReporting(runtime, options);
    const run = await reports.runAutomationHarness([{ outputId: 'first', batchId: 'batch' }], {
        beforeAll() { hooks.push('before'); },
        runScenario(input, index, context) {
            context.reportEndpointSample('visible_commit', { durationMs: 5 });
            return context.buildPerformanceRunReport('automation');
        }, afterAll() { hooks.push('after'); }
    }, { writeArtifacts: true, writeCiSummary: true });
    assert.equal(run.outputCount, 1);
    assert.deepEqual(hooks, ['before', 'after']);
    assert.equal(reports.listPersistedHarnessOutputs().length, 1);
    assert.ok(writes.some(write => write.file.endsWith('.json')));
    assert.ok(writes.some(write => write.file.endsWith('.md')));
    const restored = reporting.createRmtPerformanceReporting(runtime, options);
    assert.equal(restored.exportPersistedHistory().summary.outputCount, 1);
    const exports = [];
    const published = await reports.publishArtifactToTarget(reports.createFileArtifact(reports.exportRunReport()), {
        exportTarget: { publishArtifact(artifact) { exports.push(artifact); return true; } }
    });
    assert.equal(published.ok, true);
    assert.equal(exports.length, 1);
    assert.equal(reports.clearPersistedHistory(), true);
});
