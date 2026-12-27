import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createRmtMotionPolicyRuntime } from '../../xtendrmt/rmt-motion-policy-runtime.js';
import { XUtils } from '../../components/xutils.definition.js';
import { createRmtAnimationEngineRuntime } from '../../xtendrmt/rmt-animation-engine-runtime.js';
import { createRmtSurfaceTransitionRuntime } from '../../xtendrmt/rmt-surface-transition-runtime.js';
import { createPageClient } from '../../xtendrmt/page-client.mjs';
import { RMT_ANIMATION_ENGINE_SCHEMA } from '../../tools/rmt-language/vnext-compiler.js';
import { JSDOM } from 'jsdom';
import { createManualSource, createMotionScene } from './source.mjs';
import { plan as motionPlan } from '../../examples/xtend-motion/plan.mjs';

function host() {
  let time = 0, id = 0;
  const frames = new Map(), environments = new Set(), signals = new Set();
  const state = { visible: true, systemReduced: false, autoAvailable: true };
  return {
    now: () => time, requestFrame: cb => { frames.set(++id, cb); return id; }, cancelFrame: h => frames.delete(h),
    readEnvironment: () => ({ ...state }),
    subscribeEnvironment: cb => { environments.add(cb); return () => environments.delete(cb); },
    subscribeSignals: cb => { signals.add(cb); return () => signals.delete(cb); },
    step(ms) { time += ms; const work = [...frames.values()]; frames.clear(); work.forEach(cb => cb()); },
    change(patch) { Object.assign(state, patch); environments.forEach(cb => cb()); },
    signal(durationMs) { signals.forEach(cb => cb({ durationMs })); },
    counts: () => ({ frames: frames.size, environments: environments.size, signals: signals.size })
  };
}
const advance = (h, ms, step = 16) => { for (let t = 0; t < ms; t += step) h.step(step); };
function target(native = false) {
  const attributes = new Map();
  const animations = [];
  const element = {
    localName: 'div', style: {}, isConnected: true,
    hasAttribute: key => attributes.has(key), getAttribute: key => attributes.get(key) ?? null,
    setAttribute: (key, value) => attributes.set(key, value), removeAttribute: key => attributes.delete(key),
    getAnimations() { throw new Error('Unscoped animation enumeration is forbidden'); },
    animations
  };
  if (native) element.animate = (keyframes, options) => {
    const a = { keyframes, options, finish() { a.onfinish?.(); }, cancel() { a.cancelled = true; a.oncancel?.(); } };
    animations.push(a); return a;
  };
  return element;
}
const renderer = { commit({ target: element, descriptor }) {
  for (const [key, value] of Object.entries(descriptor.attributes || {})) {
    if (key === 'style') Object.assign(element.style, value);
    else if (value === null) element.removeAttribute(key);
    else element.setAttribute(key, value);
  }
} };
const transition = { id: 'motion', durationMs: 2000, effect: 'slide-left', from: ['a'], to: ['b'] };
function engine(policy, extra = {}) {
  return createRmtAnimationEngineRuntime({ animationPlan: { transitions: [transition] }, motionPolicy: policy,
    xUtils: XUtils, domRenderer: renderer, strict: true, ...extra });
}

test('auto detects sustained load and single severe frames, recovers after minimum hold', () => {
  const h = host(), policy = createRmtMotionPolicyRuntime({ mode: 'auto', hostPort: h });
  assert.equal(h.counts().frames, 1);
  advance(h, 650, 50);
  assert.equal(policy.getSnapshot().reason, 'sustained-frame-pressure');
  advance(h, 4900);
  assert.equal(policy.getSnapshot().reduced, true);
  advance(h, 300);
  assert.equal(policy.getSnapshot().reduced, false);
  h.step(80);
  assert.equal(policy.getSnapshot().reason, 'critical-frame-pressure');
  policy.dispose(); policy.dispose();
  assert.deepEqual(h.counts(), { frames: 0, environments: 0, signals: 0 });
});

test('hidden time does not count towards recovery; resuming never creates a stale frame gap', () => {
  const h = host(), policy = createRmtMotionPolicyRuntime({ mode: 'auto', hostPort: h });
  h.signal(100); h.change({ visible: false }); h.step(20000);
  assert.equal(h.counts().frames, 0);
  h.change({ visible: true }); advance(h, 2500);
  assert.equal(policy.getSnapshot().reduced, true);
  advance(h, 2700); assert.equal(policy.getSnapshot().reduced, false);
  h.change({ visible: false }); h.step(20000); h.change({ visible: true }); h.step(16);
  assert.equal(policy.getSnapshot().reduced, false);
  policy.dispose();
});

test('manual/system preferences, unsupported hosts, app isolation, bounded history and observers', () => {
  const a = host(), b = host();
  const p = createRmtMotionPolicyRuntime({ hostPort: a }), q = createRmtMotionPolicyRuntime({ mode: 'auto', hostPort: b });
  assert.equal(a.counts().frames, 0);
  a.change({ systemReduced: true }); assert.equal(p.getSnapshot().reason, 'system');
  p.setMode('reduced'); a.change({ systemReduced: false }); assert.equal(p.getSnapshot().reason, 'user');
  assert.equal(q.getSnapshot().reduced, false);
  p.setMode('auto'); a.change({ autoAvailable: false });
  assert.equal(p.getSnapshot().reason, 'unavailable');
  p.subscribe(() => { throw new Error('consumer'); });
  for (let i = 0; i < 80; i++) p.setMode(i % 2 ? 'full' : 'reduced');
  assert.equal(p.getSnapshot().history.length, 50);
  assert.throws(() => p.setMode('invalid'), TypeError);
  p.dispose(); q.dispose();
  const ssr = createRmtMotionPolicyRuntime({ mode: 'auto', windowTarget: null });
  assert.equal(ssr.getSnapshot().reason, 'unavailable'); ssr.dispose();
});

test('steady 60/120Hz delivery stays full; system reduction suspends the auto monitor', () => {
  for (const interval of [1000 / 60, 1000 / 120]) {
    const h = host(), policy = createRmtMotionPolicyRuntime({ mode: 'auto', hostPort: h });
    advance(h, 6000, interval); assert.equal(policy.getSnapshot().reduced, false);
    h.change({ systemReduced: true }); assert.equal(h.counts().frames, 0);
    assert.equal(policy.getSnapshot().reason, 'system');
    h.change({ systemReduced: false }); assert.equal(h.counts().frames, 1);
    policy.dispose();
  }
});

test('CSS fallback is finalized by the same policy-driven engine lifecycle', async () => {
  const h = host(), policy = createRmtMotionPolicyRuntime({ hostPort: h }), runtime = engine(policy), element = target();
  element.style.opacity = '.6';
  const pending = runtime.runTransition({ target: element, transition });
  policy.setMode('reduced');
  const result = await pending;
  assert.equal(result.status, 'complete'); assert.equal(result.effectiveDurationMs, 0);
  assert.equal(element.style.opacity, '.6'); assert.equal(runtime.listActiveAnimations().length, 0);
  runtime.dispose(); policy.dispose();
});

test('browser signal port ignores epoch timestamps, stale buffered entries and non-render pressure', () => {
  let sample;
  let detached = 0;
  const windowTarget = { performance: { now: () => 10000 }, requestAnimationFrame: () => 1, cancelAnimationFrame() {} };
  const policy = createRmtMotionPolicyRuntime({ mode: 'auto', windowTarget,
    performancePort: { subscribeBrowserSignals(cb) { sample = cb; return () => detached++; } } });
  sample({ nativeEntryType: 'longtask', durationMs: 100, at: Date.now(), metadata: { startTime: 0 } });
  assert.equal(policy.getSnapshot().reduced, false);
  sample({ nativeEntryType: 'memory', durationMs: 100, metadata: { startTime: 9900 } });
  assert.equal(policy.getSnapshot().reduced, false);
  sample({ nativeEntryType: 'long-animation-frame', durationMs: 100, at: Date.now(), metadata: { startTime: 9900 } });
  assert.equal(policy.getSnapshot().reduced, true);
  policy.dispose(); assert.equal(detached, 1);
});

test('performance subscription is live-only and isolated from diagnostics/history and listener errors', async () => {
  const { createRmtPerformanceMeasurementRuntime } = await import('../../xtendrmt/runtime/modules/rmt-performance-runtime.js');
  const runtime = createRmtPerformanceMeasurementRuntime({ collectBrowserSignals: false });
  runtime.recordBrowserSignalSample({ durationMs: 130 });
  const received = [];
  const offBad = runtime.subscribeBrowserSignals(() => { throw Error('subscriber'); });
  const off = runtime.subscribeBrowserSignals(s => received.push(s.durationMs));
  assert.equal(received.length, 0);
  runtime.recordBrowserSignalSample({ durationMs: 90 }); off(); offBad();
  runtime.recordBrowserSignalSample({ durationMs: 100 });
  assert.deepEqual(received, [90]);
  assert.equal(runtime.getBackpressureProfile().pressureLevel, 'critical');
});

test('native handles finish, cancel and release only their own animation; zero is instant', async () => {
  const element = target(true);
  let handle;
  const pending = XUtils.runUiTransition({ target: element, effect: 'slide-left', durationMs: 2000, onHandle: h => { handle = h; } });
  handle.finish(); handle.finish();
  assert.equal((await pending).status, 'complete');
  handle.release(); handle.cancel();
  assert.equal(element.animations[0].cancelled, true);
  const zero = await XUtils.runUiTransition({ target: element, effect: 'fade', durationMs: 0 });
  assert.equal(zero.status, 'instant'); assert.equal(element.animations.length, 1);
});

test('CSS fallback finish/cancel clear deferred frames and restore owned styles once', async () => {
  const before = { raf: globalThis.requestAnimationFrame, cancel: globalThis.cancelAnimationFrame };
  const frames = new Map(); let id = 0;
  globalThis.requestAnimationFrame = cb => { frames.set(++id, cb); return id; };
  globalThis.cancelAnimationFrame = key => frames.delete(key);
  try {
    const element = target(); element.style.opacity = '.7';
    let handle;
    const pending = XUtils.runUiTransition({ target: element, effect: 'fade', durationMs: 2000, onHandle: h => { handle = h; } });
    handle.finish();
    assert.equal((await pending).status, 'complete'); assert.equal(element.style.opacity, '.7'); assert.equal(frames.size, 0);
    const cancelled = XUtils.runUiTransition({ target: element, effect: 'fade', durationMs: 2000, onHandle: h => { handle = h; } });
    const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(cb => cb());
    handle.cancel(); assert.equal((await cancelled).status, 'cancelled'); assert.equal(element.style.opacity, '.7');
  } finally { globalThis.requestAnimationFrame = before.raf; globalThis.cancelAnimationFrame = before.cancel; }
});

test('engine reduces an active effect without disposing app-owned policy or touching foreign animations', async () => {
  const h = host(), policy = createRmtMotionPolicyRuntime({ mode: 'full', hostPort: h }), runtime = engine(policy), element = target(true);
  const running = runtime.runTransition({ target: element, transition });
  policy.setMode('reduced');
  const result = await running;
  assert.equal(result.status, 'complete'); assert.equal(result.motionReason, 'user'); assert.equal(result.effectiveDurationMs, 0);
  assert.equal(runtime.listActiveAnimations().length, 0);
  assert.equal((await runtime.runTransition({ target: element, transition })).status, 'complete');
  assert.equal(element.animations.length, 1); assert.equal(runtime.snapshot().fallbackCount, 0);
  runtime.dispose(); assert.equal(policy.getSnapshot().disposed, false); policy.dispose();
});

test('serial surface gates finish correctly when reduced during exit', async () => {
  const h = host(), policy = createRmtMotionPolicyRuntime({ hostPort: h }), animation = engine(policy);
  const runtime = createRmtSurfaceTransitionRuntime({ transitionPlan: { transitions: [transition] }, animationEngine: animation, motionPolicy: policy, domRenderer: renderer, strict: true });
  const a = target(true), b = target(true); b.setAttribute('hidden', '');
  const exit = runtime.applyVisibilityPatch({ surface: 'a', element: a, previousHidden: false, nextHidden: true, transition });
  const enter = runtime.applyVisibilityPatch({ surface: 'b', element: b, previousHidden: true, nextHidden: false, transition });
  policy.setMode('reduced');
  const results = await Promise.all([exit, enter]);
  assert.ok(results.every(r => r.status === 'complete'));
  assert.equal(a.hasAttribute('hidden'), true); assert.equal(b.hasAttribute('hidden'), false);
  assert.equal(b.animations.length, 0); assert.equal(animation.listActiveAnimations().length, 0);
  runtime.dispose(); animation.dispose(); policy.dispose();
});

test('standalone surface fallback also owns controllable XUtils handles', async () => {
  const saved = globalThis.XTendRmtAnimationEngineRuntime;
  const h = host(), policy = createRmtMotionPolicyRuntime({ hostPort: h });
  let runtime;
  try {
    delete globalThis.XTendRmtAnimationEngineRuntime;
    runtime = createRmtSurfaceTransitionRuntime({ transitionPlan: { transitions: [transition] }, xUtils: XUtils, motionPolicy: policy, domRenderer: renderer, strict: true });
  } finally { globalThis.XTendRmtAnimationEngineRuntime = saved; }
  const element = target(true);
  const pending = runtime.applyVisibilityPatch({ surface: 'a', element, previousHidden: false, nextHidden: true, transition });
  policy.setMode('reduced');
  assert.equal((await pending).status, 'complete'); assert.equal(element.hasAttribute('hidden'), true);
  assert.equal(element.animations[0].cancelled, true);
  runtime.dispose(); policy.dispose();
});

test('replace/cancelTarget/dispose release handles; strict failures leave no active record', async () => {
  const runtime = engine(null), element = target(true);
  const old = runtime.runTransition({ target: element, transition });
  const next = runtime.runTransition({ target: element, transition });
  runtime.cancelTarget(element);
  assert.equal((await old).status, 'cancelled'); assert.equal((await next).status, 'cancelled');
  assert.ok(element.animations.every(a => a.cancelled));
  runtime.dispose();
  const failed = engine(null, { xUtils: { runUiTransition() { throw Error('runner'); } } });
  await assert.rejects(failed.runTransition({ target: element, transition }), /runner/);
  assert.equal(failed.listActiveAnimations().length, 0); failed.dispose();
});

test('a policy change in an animation-start consumer cannot create new native motion', async () => {
  const h = host(), policy = createRmtMotionPolicyRuntime({ hostPort: h });
  const events = new EventTarget(); events.CustomEvent = CustomEvent;
  events.addEventListener('xtend-rmt:animation-start', () => policy.setMode('reduced'));
  const runtime = engine(policy, { windowTarget: events }), element = target(true);
  const result = await runtime.runTransition({ target: element, transition });
  assert.equal(result.status, 'complete'); assert.equal(result.effectiveDurationMs, 0);
  assert.equal(element.animations.length, 0);
  runtime.dispose(); policy.dispose();
});

test('interrupt finish waits for the previous owner; disposal cannot resurrect the waiting request', async () => {
  const runtime = engine(null), element = target(true);
  const first = runtime.runTransition({ target: element, transition });
  const second = runtime.runTransition({ target: element, transition: { ...transition, interrupt: 'finish' } });
  assert.equal(element.animations.length, 1);
  runtime.dispose();
  assert.equal((await first).status, 'cancelled'); assert.equal((await second).status, 'cancelled');
  assert.equal(element.animations.length, 1); assert.equal(runtime.listActiveAnimations().length, 0);
});

test('promise-only custom runner degrades in-flight finishing and still skips new motion', async () => {
  const h = host(), policy = createRmtMotionPolicyRuntime({ hostPort: h }); let release;
  const runtime = engine(policy, { xUtils: { runUiTransition: () => new Promise(resolve => { release = resolve; }) } });
  const work = runtime.runTransition({ target: target(), transition }); policy.setMode('reduced');
  assert.ok(runtime.listDiagnostics().some(d => d.code.endsWith('motion_handle_unavailable')));
  release({ status: 'complete' }); await work;
  assert.equal((await runtime.runTransition({ target: target(), transition })).effectiveDurationMs, 0);
  runtime.dispose(); policy.dispose();
});

// XMOT-01: pin the v1 contract at the browser boundary before extracting shared animation code.
const { animationPlan } = JSON.parse(readFileSync(
  new URL('../../docs/generated/rmt-animation-engine-demo.plan.json', import.meta.url), 'utf8'
));
const demoTransition = effect => animationPlan.transitions.find(entry => entry.effect === effect);

// Each pair is [enter, exit]. Only symmetric presets reverse their keyframes.
function reversible(first, last) {
  return [[first, last], [last, first]];
}
const fadeFrames = reversible({ opacity: 0 }, { opacity: 1 });
const transformFrames = (from, to, out = from) => [
  [{ opacity: 0, transform: from }, { opacity: 1, transform: to }],
  [{ opacity: 1, transform: to }, { opacity: 0, transform: out }]
];
const expandFrames = reversible(
  { opacity: 0, transform: 'scaleY(0.96)', transformOrigin: 'top center' },
  { opacity: 1, transform: 'scaleY(1)', transformOrigin: 'top center' }
);
const layoutFrames = transformFrames('translate(0, 8px) scale(0.98)', 'translate(0, 0) scale(1)', 'translate(0, -8px) scale(0.98)');
const expectedFrames = {
  fade: fadeFrames,
  crossfade: fadeFrames,
  'slide-left': transformFrames('translateX(-16px)', 'translate(0, 0)'),
  'slide-right': transformFrames('translateX(16px)', 'translate(0, 0)'),
  'slide-up': transformFrames('translateY(-16px)', 'translate(0, 0)'),
  'slide-down': transformFrames('translateY(16px)', 'translate(0, 0)'),
  scale: transformFrames('scale(0.98)', 'scale(1)'),
  pop: [
    [{ opacity: 0, transform: 'scale(.92)', offset: 0 }, { opacity: 1, transform: 'scale(1)', offset: 1 }],
    [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.94)' }]
  ],
  zoom: transformFrames('scale(0.92)', 'scale(1)', 'scale(1.06)'),
  flip: transformFrames('perspective(800px) rotateY(-14deg)', 'perspective(800px) rotateY(0deg)', 'perspective(800px) rotateY(14deg)'),
  rotate: transformFrames('rotate(-4deg) scale(0.98)', 'rotate(0deg) scale(1)', 'rotate(4deg) scale(0.98)'),
  expand: expandFrames,
  collapse: [expandFrames[1], expandFrames[0]],
  'fade-blur': [
    [{ opacity: 0, filter: 'blur(6px)', offset: 0 }, { opacity: 1, filter: 'blur(0px)', offset: 1 }],
    [{ opacity: 1, filter: 'blur(0px)' }, { opacity: 0, filter: 'blur(6px)' }]
  ],
  'shared-element': layoutFrames,
  'layout-flip': layoutFrames,
  none: [null, null]
};

async function observePhase(record, phase) {
  const element = target(true), events = new EventTarget(), order = [];
  events.CustomEvent = CustomEvent;
  for (const name of ['start', 'phase', 'complete', 'fallback', 'interrupt']) {
    events.addEventListener(`xtend-rmt:animation-${name}`, () => order.push(name));
  }
  const runtime = engine(null, { animationPlan, windowTarget: events });
  try {
    const pending = runtime.runSurfaceTransitionPhase({ target: element, transition: record, phase });
    const [animation] = element.animations;
    animation?.finish();
    const result = await pending;
    assert.equal(result.transition, record.id);
    assert.equal(result.phase, phase);
    assert.equal(element.animations.length, record.effect === 'none' ? 0 : 1);
    assert.deepEqual(runtime.listActiveAnimations(), []);
    assert.deepEqual(runtime.listDiagnostics(), []);
    if (!animation) {
      assert.equal(result.status, 'fallback');
      assert.equal(result.result.disabledBy, 'xt-ui-effects');
      assert.deepEqual(order, ['start', 'phase', 'fallback']);
      return null;
    }
    assert.equal(result.status, 'complete');
    assert.equal(result.result.timedOut, false);
    assert.equal(animation.cancelled, true);
    assert.deepEqual(order, ['start', 'phase', 'complete']);
    return { keyframes: animation.keyframes, options: animation.options };
  } finally { runtime.dispose(); }
}

test('v1 demo covers the complete animation preset matrix', () => {
  assert.equal(animationPlan.schema, RMT_ANIMATION_ENGINE_SCHEMA);
  assert.match(animationPlan.schema, /\.v1$/);
  assert.deepEqual(animationPlan.transitions.map(entry => entry.effect).sort(), Object.keys(expectedFrames).sort());
});

for (const [effect, frames] of Object.entries(expectedFrames)) {
  test(`v1 ${effect} preserves enter/exit keyframes, timing, events and release`, async () => {
    const record = demoTransition(effect);
    for (const [index, phase] of ['enter', 'exit'].entries()) {
      const observed = await observePhase(record, phase);
      assert.deepEqual(observed, frames[index] && {
        keyframes: frames[index], options: { duration: record.durationMs, easing: record.easing, fill: 'both' }
      }, phase);
    }
  });
}

test('v1 built-in pop and blur keyframes remain distinct from the demo overrides', async () => {
  const pop = await observePhase({ ...demoTransition('pop'), keyframes: [] }, 'enter');
  assert.deepEqual(pop.keyframes, [
    { opacity: 0, transform: 'scale(0.88)' },
    { opacity: 1, transform: 'scale(1.03)', offset: 0.7 },
    { opacity: 1, transform: 'scale(1)' }
  ]);
  const blur = await observePhase({ ...demoTransition('fade-blur'), keyframes: [] }, 'enter');
  assert.deepEqual(blur.keyframes, [
    { opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'blur(0px)' }
  ]);
  const fade = await observePhase({ ...demoTransition('fade'), keyframes: demoTransition('fade-blur').keyframes }, 'enter');
  assert.deepEqual(fade.keyframes, [{ opacity: 0, offset: 0 }, { opacity: 1, offset: 1 }]);
});

test('v1 timeline and spring metadata do not retime or resample the native animation', async () => {
  const crossfade = demoTransition('crossfade'), pop = demoTransition('pop');
  assert.equal(crossfade.timeline.mode, 'parallel');
  assert.equal(pop.springSamples.length, 13);
  for (const phase of ['enter', 'exit']) {
    assert.deepEqual(await observePhase(crossfade, phase), await observePhase({ ...crossfade, timeline: null }, phase));
    assert.deepEqual(await observePhase(pop, phase), await observePhase({ ...pop, spring: null, springSamples: [] }, phase));
  }
});

for (const effect of ['fade', 'crossfade']) {
  test(`v1 ${effect} preserves surface visibility and phase ordering`, async t => {
    const record = demoTransition(effect), animation = engine(null, { animationPlan });
    const surfaces = createRmtSurfaceTransitionRuntime({
      transitionPlan: animationPlan, animationEngine: animation, domRenderer: renderer, strict: true
    });
    t.after(() => { surfaces.dispose(); animation.dispose(); });
    const outgoing = target(true), incoming = target(true);
    incoming.setAttribute('hidden', '');
    const exit = surfaces.applyVisibilityPatch({
      surface: record.from[0], element: outgoing, previousHidden: false, nextHidden: true, transition: record
    });
    const enter = surfaces.applyVisibilityPatch({
      surface: record.to[0], element: incoming, previousHidden: true, nextHidden: false, transition: record
    });
    // Let pending work start, but keep the exit animation under test control.
    await Promise.resolve();
    assert.equal(outgoing.hasAttribute('hidden'), false);
    assert.equal(outgoing.getAttribute('data-xt-surface-transitioning'), 'true');
    assert.equal(incoming.hasAttribute('hidden'), effect !== 'crossfade');
    assert.equal(incoming.animations.length, effect === 'crossfade' ? 1 : 0);
    outgoing.animations[0].finish();
    assert.equal((await exit).status, 'complete');
    assert.equal(outgoing.hasAttribute('hidden'), true);
    assert.equal(incoming.animations.length, 1);
    assert.equal(incoming.getAttribute('data-xt-surface-transitioning'), 'true');
    incoming.animations[0].finish();
    assert.equal((await enter).status, 'complete');
    assert.equal(incoming.hasAttribute('hidden'), false);
    for (const element of [outgoing, incoming]) {
      assert.equal(element.hasAttribute('data-xt-surface-transitioning'), false);
      assert.equal(element.animations[0].cancelled, true);
    }
    assert.deepEqual(animation.listActiveAnimations(), []);
  });
}

test('v1 replay restores the original presentation and releases both animations', async t => {
  const runtime = engine(null, { animationPlan });
  t.after(() => runtime.dispose());
  const element = target(true), exitTarget = target(true);
  element.style.opacity = '.65';
  element.style.transform = 'scale(.9)';
  const replay = runtime.replaySurfaceTransition({
    target: element, exitTarget, transition: demoTransition('pop')
  });
  element.style.opacity = '0';
  element.style.transform = 'none';
  exitTarget.animations[0].finish();
  element.animations[0].finish();
  const result = await replay;
  assert.equal(result.exit.status, 'complete');
  assert.equal(result.enter.status, 'complete');
  assert.equal(element.style.opacity, '.65');
  assert.equal(element.style.transform, 'scale(.9)');
  assert.ok(element.animations[0].cancelled && exitTarget.animations[0].cancelled);
  assert.deepEqual(runtime.listActiveAnimations(), []);
});

test('v1 cancel interrupt releases the previous target without cancelling its replacement', async t => {
  const runtime = engine(null, { animationPlan }), element = target(true);
  t.after(() => runtime.dispose());
  const first = runtime.runTransition({ target: element, transitionId: demoTransition('fade').id });
  const next = runtime.runTransition({ target: element, transition: { ...demoTransition('pop'), interrupt: 'cancel' } });
  assert.equal((await first).status, 'cancelled');
  assert.equal(element.animations[0].cancelled, true);
  assert.equal(runtime.listActiveAnimations().length, 1);
  element.animations[1].finish();
  assert.equal((await next).status, 'complete');
  assert.deepEqual(runtime.listActiveAnimations(), []);
});

test('v1 late runner completion after dispose cannot publish a successful transition', async () => {
  const deferred = Promise.withResolvers(), events = new EventTarget();
  events.CustomEvent = CustomEvent;
  const completed = [];
  events.addEventListener('xtend-rmt:animation-complete', event => completed.push(event.detail));
  const runtime = engine(null, { windowTarget: events, xUtils: { runUiTransition: () => deferred.promise } });
  const work = runtime.runTransition({ target: target(), transition });
  assert.equal(runtime.dispose().cancelledCount, 1);
  deferred.resolve({ status: 'complete' });
  assert.equal((await work).status, 'cancelled');
  assert.deepEqual(completed, []);
  assert.deepEqual(runtime.listActiveAnimations(), []);
});

const page = name => ({ schema: 'xtend.page-response.v1', kind: 'page', version: '1', contextKey: 'alice',
  page: name, url: `/${name}`, props: {}, head: [], errors: {}, flash: {}, shared: {}, deferred: {}, once: {}, merge: {}, partial: false, layout: null });

test('page commit never waits for decorative animation and borrows the same policy across visits', async () => {
  const dom = new JSDOM('<main id="xtend-page"></main>', { url: 'http://localhost/start' });
  const h = host(), policy = createRmtMotionPolicyRuntime({ hostPort: h });
  const root = dom.window.document.getElementById('xtend-page');
  const animations = [];
  root.animate = () => { const a = { finish() { a.onfinish?.(); }, cancel() { a.cancelled = true; a.oncancel?.(); } }; animations.push(a); return a; };
  root.getAnimations = () => { throw Error('Must not cancel foreign animation handles'); };
  dom.window.XUtils = XUtils;
  const client = createPageClient({ initialPage: page('start'), window: dom.window, root, renderer, motionPolicy: policy,
    viewTransitions: true, render() {} });
  try {
    await client.commit(page('after'), { transition: true });
    assert.equal(client.page.page, 'after'); assert.equal(animations.length, 1);
    policy.setMode('reduced'); await Promise.resolve(); await Promise.resolve();
    await client.commit(page('last'), { transition: true });
    assert.equal(client.page.page, 'last'); assert.equal(animations.length, 1);
    assert.equal(animations[0].cancelled, true);
    client.dispose(); assert.equal(policy.getSnapshot().disposed, false);
  } finally { client.dispose(); policy.dispose(); dom.window.close(); }
});

test('reduced pages bypass new custom transition hooks without replaying commits', async () => {
  const h = host(), policy = createRmtMotionPolicyRuntime({ hostPort: h });
  let hooks = 0, renders = 0;
  const client = createPageClient({ initialPage: page('start'), window: { matchMedia: () => ({ matches: false }), addEventListener() {}, removeEventListener() {} },
    motionPolicy: policy, render() { renders++; }, transition: async update => { hooks++; await update(); } });
  try {
    await client.commit(page('first'), { transition: true }); policy.setMode('reduced');
    await client.commit(page('second'), { transition: true });
    assert.equal(hooks, 1); assert.equal(renders, 2);
  } finally { client.dispose(); policy.dispose(); }
});

test('two portable scenes and a real transition share one app policy across reduction, pressure and resume', async () => {
  const h = host();
  const policy = createRmtMotionPolicyRuntime({ mode: 'reduced', hostPort: h });
  const runtime = engine(policy);
  const source = createManualSource(0.42), angles = [], chapters = [];
  const options = {
    motionPolicy: policy, source, diagnostics: true,
    targets: {
      angle: () => ({ write: angle => angles.push(Math.round(angle)), release: () => angles.push('static') }),
      glow: () => ({ write() {} })
    }
  };
  const scene = createMotionScene(motionPlan, { ...options, onChapter: id => chapters.push(id) });
  const other = createMotionScene(motionPlan, { ...options, targets: {
    ...options.targets, angle: () => ({ write() {} })
  } });
  try {
    assert.deepEqual(angles, []);
    assert.deepEqual(chapters, ['product']);
    policy.setMode('full');
    assert.deepEqual(angles, [99]);
    const element = target(true);
    const running = runtime.runTransition({ target: element, transition });
    policy.setMode('reduced');
    assert.equal((await running).motionReason, 'user');
    assert.equal(runtime.listActiveAnimations().length, 0);
    source.setProgress(0.85);
    assert.deepEqual(angles, [99, 'static']);
    assert.equal(scene.chapter, 'details');
    policy.setMode('full');
    assert.equal(angles.at(-1), 180);
    h.change({ systemReduced: true });
    assert.equal(scene.getDiagnostics().reductionReason, 'system');
    assert.equal(angles.at(-1), 'static');
    h.change({ systemReduced: false });
    policy.setMode('auto');
    advance(h, 650, 50);
    assert.equal(scene.getDiagnostics().reductionReason, 'sustained-frame-pressure');
    assert.equal(h.counts().frames, 1);
    source.setProgress(0.42);
    advance(h, 5200);
    assert.equal(angles.at(-1), 99);
    h.change({ visible: false });
    source.setProgress(0);
    assert.equal(angles.at(-1), 99);
    h.change({ visible: true });
    assert.equal(angles.at(-1), 0);
    scene.release();
    source.setProgress(0.85);
    assert.equal(other.chapter, 'details');
    assert.equal(policy.getSnapshot().disposed, false);
    assert.equal(angles.at(-1), 'static');
    policy.setMode('reduced');
    assert.equal(other.getDiagnostics().activeBindings, 0);
    assert.equal((await runtime.runTransition({ target: target(true), transition })).effectiveDurationMs, 0);
  } finally { scene.release(); other.release(); runtime.dispose(); policy.dispose(); }
  assert.deepEqual(h.counts(), { frames: 0, environments: 0, signals: 0 });
});
