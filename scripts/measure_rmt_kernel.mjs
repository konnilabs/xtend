#!/usr/bin/env node
// Developer qualification of the actual independent scheduler. Timing is
// observational; this is not a hardware, display, or application certification.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { gzipSync } from 'node:zlib';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const argument = (name, fallback) => {
  const index = args.indexOf(name);
  return index < 0 ? fallback : args[index + 1];
};
const iterations = Number(argument('--iterations', '7'));
const warmups = Number(argument('--warmups', '2'));
if (!Number.isSafeInteger(iterations) || iterations < 1 || !Number.isSafeInteger(warmups) || warmups < 0) {
  throw new TypeError('Use positive --iterations and nonnegative --warmups.');
}
const output = path.resolve(root, argument('--output', '.xtend-test-results/kernel-mainline/measurement.json'));
const sourcePath = path.join(root, 'rmt-kernel/dist/scheduler.js');
const bytes = await fs.readFile(sourcePath);
const api = await import(pathToFileURL(sourcePath).href);
const percentile = (values, fraction) => {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)];
};
const summary = (values) => ({ p50: percentile(values, 0.5), p95: percentile(values, 0.95) });

function deterministicHost() {
  let now = 1;
  const microtasks = [];
  const timers = new Set();
  return {
    now: () => now,
    queueMicrotask: (callback) => microtasks.push(callback),
    setTimeout(callback, delay = 0) {
      const handle = { callback, at: now + delay };
      timers.add(handle);
      return handle;
    },
    clearTimeout: (handle) => timers.delete(handle),
    createAbortController: () => new AbortController(),
    async drain() {
      let turns = 0;
      while (microtasks.length || timers.size) {
        if (++turns > 1000000) throw new Error('Host did not settle.');
        if (microtasks.length) microtasks.shift()();
        else {
          const first = [...timers].sort((a, b) => a.at - b.at)[0];
          timers.delete(first);
          now = Math.max(now, first.at);
          first.callback();
        }
        await Promise.resolve();
      }
    }
  };
}

async function queueSample(size) {
  globalThis.gc?.();
  const initialHeap = process.memoryUsage().heapUsed;
  const host = deterministicHost();
  const scheduler = api.createRmtKernelScheduler({ hostPort: host, maxCompletedJobs: 200 });
  let handles = [];
  const latency = [];
  const start = performance.now();
  for (let index = 0; index < size; index++) {
    const queuedAt = performance.now();
    handles.push(scheduler.schedule({ id: `queue-${index}`, lane: index % 5 === 0 ? 'user-blocking' : 'background' }, () => {
      latency.push(performance.now() - queuedAt);
      return index;
    }));
  }
  await host.drain();
  await Promise.all(handles);
  const durationMs = performance.now() - start;
  const snapshot = scheduler.snapshot();
  assert.equal(snapshot.telemetry.completed, size);
  assert.equal(snapshot.pendingJobIds.length, 0);
  assert.equal(snapshot.counts.completed, Math.min(size, 200));
  handles = null;
  globalThis.gc?.();
  const retainedHeapDeltaBytes = process.memoryUsage().heapUsed - initialHeap;
  scheduler.dispose();
  return { durationMs, latencyP95Ms: percentile(latency, 0.95), retainedHeapDeltaBytes };
}

const queues = [];
for (const size of [10, 100, 1000, 10000]) {
  for (let index = 0; index < warmups; index++) await queueSample(size);
  const samples = [];
  for (let index = 0; index < iterations; index++) samples.push(await queueSample(size));
  queues.push({ size, durationMs: summary(samples.map((sample) => sample.durationMs)),
    queueLatencyP95Ms: summary(samples.map((sample) => sample.latencyP95Ms)),
    retainedHeapDeltaBytes: summary(samples.map((sample) => sample.retainedHeapDeltaBytes)), samples });
}

const importTimes = [];
for (let index = 0; index < warmups + iterations; index++) {
  const start = performance.now();
  await import(pathToFileURL(sourcePath).href + `?kernel-measurement=${index}`);
  if (index >= warmups) importTimes.push(performance.now() - start);
}
const policyHost = deterministicHost();
const policyScheduler = api.createRmtKernelScheduler({ hostPort: policyHost });
let highJobs = 0;
const highJobLimit = 200;
let highDrain;
const highFinished = new Promise(resolve => { highDrain = resolve; });
function enqueueHigh() {
  policyScheduler.schedule({ lane: 'user-blocking' }, () => {
    highJobs += 1;
    if (highJobs < highJobLimit) enqueueHigh();
    else highDrain();
  });
}
const low = policyScheduler.schedule({ lane: 'background' }, () => highJobs);
enqueueHigh();
await policyHost.drain();
await highFinished;
const lowRanAfterHighJobs = await low;
assert.equal(lowRanAfterHighJobs, highJobLimit);
let releaseAsync;
const waiting = policyScheduler.schedule({ lane: 'visible' }, () => new Promise(resolve => { releaseAsync = resolve; }));
const follower = policyScheduler.schedule({ lane: 'background' }, () => 'follower');
await policyHost.drain();
assert.equal(await follower, 'follower');
assert.equal(waiting.status, 'waiting');
releaseAsync('async-result');
assert.equal(await waiting, 'async-result');
const cooperative = policyScheduler.schedule({ lane: 'visible' }, async context => {
  await context.yield('measurement');
  return 'resumed';
});
await policyHost.drain();
assert.equal(await cooperative, 'resumed');
const cancelled = policyScheduler.schedule({ lane: 'visible', delayMs: 1 }, () => assert.fail('cancelled callback ran'));
cancelled.cancel('measurement');
await assert.rejects(cancelled.result, { name: 'AbortError' });
const timedOut = policyScheduler.schedule({ timeoutMs: 1 }, () => new Promise(() => {}));
const timeoutResult = assert.rejects(timedOut.result, { name: 'AbortError' });
await policyHost.drain();
await timeoutResult;
assert.equal(timedOut.status, 'aborted');
const lifecycle = policyScheduler.snapshot();
policyScheduler.dispose();
const host = deterministicHost();
const scheduler = api.createRmtKernelScheduler({ hostPort: host, maxCompletedJobs: 2, maxDiagnostics: 200,
  observer() { throw new Error('measurement observer'); } });
const observerJobs = Array.from({ length: 10000 }, (_, index) => scheduler.schedule({}, () => index));
await host.drain();
await Promise.all(observerJobs);
const retention = scheduler.snapshot();
assert.equal(retention.diagnosticCount, 200);
assert.equal(retention.telemetry.observerErrors, 30000);
assert.equal(retention.telemetry.diagnosticsDropped, 29800);
assert.equal(retention.counts.completed, 2);
scheduler.dispose();

const report = {
  schema: 'xtend.rmt.kernel-measurement.v1',
  sourceSha256: createHash('sha256').update(bytes).digest('hex'), node: process.version,
  gcAvailable: typeof globalThis.gc === 'function', iterations, warmups,
  artifact: { rawBytes: bytes.length, gzipBytes: gzipSync(bytes, { level: 9 }).length },
  importAndModuleInitMs: summary(importTimes), queues, observerRetention: retention,
  lanePolicy: { highJobLimit, lowRanAfterHighJobs, policy: 'strict lane priority; finite high-priority producer drains before background' },
  lifecycle: { asyncWaitingReleasesSlot: true, cooperativeYieldResumes: true,
    queuedCancellationPreventsExecution: true, runningTimeoutAborts: true, telemetry: lifecycle.telemetry },
  limitations: ['Deterministic portable host, synchronous queue work and warm filesystem imports.',
    'Heap deltas include the retained scheduler and V8 variation; no browser, GPU, display or end-to-end app claim.',
    'Timings are observations, not a portable performance threshold or comparison with another revision.']
};
assert.ok(report.artifact.rawBytes <= 32768 && report.artifact.gzipBytes <= 8192);
await fs.mkdir(path.dirname(output), { recursive: true });
await fs.writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(`Kernel measurement passed: four queue sizes, bounded 10000-job observer retention; ${output}`);
