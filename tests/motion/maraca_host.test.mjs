import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { setImmediate as drain } from 'node:timers/promises';
import { JSDOM } from 'jsdom';
import { createRmtKernelScheduler } from '../../rmt-kernel/dist/scheduler.js';
import { createRmtSchedulerHostPort } from '../../xtendrmt/rmt-scheduler-host.js';
import { createMaracaAbortBoundary } from '../../xtend-maraca/abort-boundary.mjs';
import { createRmtMaracaViewProjectionAdapter } from '../../xtendrmt/rmt-maraca-view-projection-adapter.js';
import { createRmtDomDescriptorRenderer } from '../../xtendrmt/rmt-dom-descriptor-renderer.js';
import { createRmtMotionPolicyRuntime } from '../../xtendrmt/rmt-motion-policy-runtime.js';
import { plan } from '../../examples/xtend-motion/plan.mjs';
import { MOTION_SCENE_PLAN_SCHEMA } from '../../xtend-motion/scene-plan.js';
import { validateMotionGrants } from '../../xtend-motion-maraca/grants.js';
import { createManualSource } from './source.mjs';

// Only this source checkout needs aliases. The pack test uses real npm resolution.
const adapter = new URL('../../xtend-motion-maraca/index.js', import.meta.url);
const aliases = new Map([
  ['@ccslabs/xtend-motion', '../../xtend-motion/index.js'],
  ['@ccslabs/xtend-motion/scroll', '../../xtend-motion/scroll.js'],
  ['@ccslabs/xtend-motion/scene-plan', '../../xtend-motion/scene-plan.js'],
  ['@ccslabs/xtend-animation-engine', '../../xtend-animation-engine/index.js']
]);
const hooks = registerHooks({
  resolve(name, context, next) {
    return next(context.parentURL === adapter.href && aliases.has(name)
      ? new URL(aliases.get(name), import.meta.url).href : name, context);
  }
});
const { createMaracaMotionHost } = await import(adapter).finally(() => hooks.deregister());

function authority(t, isBlocked) {
  const events = [];
  const scheduler = createRmtKernelScheduler({ hostPort: createRmtSchedulerHostPort(), isBlocked,
    observer: event => events.push(event) });
  t.after(() => scheduler.dispose());
  return { scheduler, events };
}

// The unit harness controls lifetime and admission. Separate Chromium tests use
// the complete generated application, including its real composition and boot.
function fixture(t, { rootId = 'shop', scheduler = authority(t).scheduler, transitions = false, ...ports } = {}) {
  const dom = new JSDOM('<main><article data-maraca-surface="wrapper"><i data-maraca-surface="dial"></i><b data-maraca-surface="halo"></b></article></main>');
  const document = dom.window.document, root = document.querySelector('main');
  root.id = rootId;
  const projection = createRmtMaracaViewProjectionAdapter({ root });
  projection.reindexSurfaces();
  const dial = projection.resolveSurface('dial'), halo = projection.resolveSurface('halo');
  const renderer = createRmtDomDescriptorRenderer({ documentTarget: document });
  const policy = createRmtMotionPolicyRuntime({ windowTarget: dom.window, documentTarget: document });
  const lifetime = createMaracaAbortBoundary(), boundaries = new Map();
  const ids = ['wrapper', 'dial', 'halo'];
  for (const id of ids) boundaries.set(id, createMaracaAbortBoundary({ id, parent: lifetime }));
  let phase = 'booting';
  const runtime = {
    snapshot: () => ({ phase }),
    getSurfaceBoundary: id => id ? boundaries.get(id) : lifetime
  };
  const host = createMaracaMotionHost(() => runtime, ports);
  const quarantine = new Set();
  const options = {
    root, windowTarget: dom.window, viewProjectionPort: projection, domRenderer: renderer, motionPolicy: policy,
    kernelController: { enabled: true, scheduler, runtime: { listQuarantinedScopes: () => [...quarantine] } },
    plan: { surfaces: ids.map(id => ({ id })), transitions: { enabled: transitions } }
  };
  assert.equal(host.createPlanRuntime(options), runtime);
  const source = createManualSource(0.42), chapters = [];
  const targets = { angle: { surfaceId: 'dial', property: 'rotate' }, glow: { surfaceId: 'halo', property: 'scale' } };
  const mount = (overrides = {}) => host.mount(runtime, {
    id: 'orbit', plan, source, targets, onChapter: id => chapters.push(id), ...overrides
  });
  assert.throws(() => mount(), /booted/);
  phase = 'ready';
  t.after(() => { lifetime.dispose(); policy.dispose(); dom.window.close(); });
  return { root, projection, dial, halo, policy, lifetime, boundaries, options, quarantine, mount, source, targets, chapters,
    host, runtime };
}

function documentPlan(source = { kind: 'manual' }) {
  const { angle, glow } = Object.fromEntries(structuredClone(plan.tracks).map(track => [track.target, track]));
  return { schema: MOTION_SCENE_PLAN_SCHEMA, scenes: [{
    id: 'orbit', source, reducedMotion: 'static', targets: ['angle', 'glow'], chapters: plan.chapters,
    tracks: [{ ...angle, property: 'rotate', unit: 'deg' }, { ...glow, property: 'scale', unit: 'number' }]
  }] };
}

test('mountPlan rejects invalid documents, scene ids and mismatched grants before touching the facade', t => {
  const a = fixture(t);
  let lookups = 0;
  const facade = { getSurfaceBoundary() { lookups++; return a.lifetime; } };
  const mount = (doc, opts) => a.host.mountPlan(facade, doc, {
    id: 'orbit', manualSource: a.source, targets: a.targets, ...opts
  });
  assert.throws(() => mount({ ...documentPlan(), schema: 'xtend.motion.scene-plan.v2' }),
    { code: 'xtend.motion.unsupported_schema' });
  const invalid = documentPlan();
  invalid.scenes.push({ ...invalid.scenes[0], id: 'unused', selector: '#dial' });
  assert.throws(() => mount(invalid), TypeError);
  assert.throws(() => mount(documentPlan(), { id: 'missing' }), /Unknown Motion scene/);
  assert.throws(() => mount(documentPlan(), { manualSource: undefined }), /manual/);
  const { angle, glow } = a.targets;
  assert.throws(() => mount(documentPlan(), { targets: {
    angle, get glow() { assert.fail('Grant accessors must never run'); }
  } }), { path: '/targets/glow' });
  assert.throws(() => mount(documentPlan(), { targets: { angle, glow, 'extra~/': glow } }), { path: '/targets/extra~0~1' });
  for (const targets of [
    { angle }, { angle, glow, extra: glow }, { angle, glow: { ...glow, selector: '#halo' } },
    { angle, glow: { ...glow, surfaceId: '#halo' } }, { angle, glow: { ...glow, property: 'opacity' } }
  ]) assert.throws(() => mount(documentPlan(), { targets }), TypeError);
  const doc = documentPlan();
  Object.assign(doc.scenes[0].tracks[0], { property: 'translateX', unit: 'px' });
  Object.assign(doc.scenes[0].tracks[1], { property: 'translateY', unit: 'px' });
  assert.throws(() => mount(doc, { targets: {
    angle: { surfaceId: 'dial', property: 'translateX' }, glow: { surfaceId: 'dial', property: 'translateY' }
  } }), /already reserved/);
  assert.equal(lookups, 0);
});

test('build and runtime restrict plan grants to declared surfaces and non-reserved channels', t => {
  const a = fixture(t, { transitions: true });
  const scope = { surfaces: new Set(['dial', 'halo']), transitions: true };
  const doc = documentPlan(), scene = doc.scenes[0];
  const mount = () => a.host.mountPlan(a.runtime, doc, { id: 'orbit', manualSource: a.source, targets: a.targets });
  a.targets.glow.surfaceId = 'unknown';
  assert.throws(() => validateMotionGrants(scene, a.targets, scope), { path: '/targets/glow/surfaceId' });
  assert.throws(mount, /Undeclared/);
  a.targets.glow.surfaceId = 'halo';
  a.targets.glow.property = scene.tracks[1].property = 'opacity';
  assert.throws(() => validateMotionGrants(scene, a.targets, scope), { path: '/targets/glow/property' });
  assert.throws(mount, /reserved/);
  assert.equal(a.options.kernelController.scheduler.snapshot().pendingJobIds.length, 0);
});

test('mountPlan snapshots the selected manual scene and grants, borrowing policy and abort lifetime', async t => {
  const a = fixture(t), stop = new AbortController(), doc = documentPlan();
  doc.scenes.unshift({ ...doc.scenes[0], id: 'other', source: { kind: 'scroll', root: 'app' } });
  const scene = a.host.mountPlan(a.runtime, doc, {
    id: 'orbit', targets: a.targets, manualSource: a.source, signal: stop.signal,
    onChapter: id => a.chapters.push(id)
  });
  doc.scenes[1].tracks[0].frames[1].value = 0;
  a.targets.angle.property = 'scale';
  await scene.ready;
  assert.equal(Math.round(parseFloat(a.dial.style.rotate)), 99);
  assert.throws(() => a.mount({ id: 'other', targets: {
    angle: { surfaceId: 'dial', property: 'rotate' }, glow: a.targets.glow
  } }), /already reserved/);
  a.policy.setMode('reduced');
  a.source.setProgress(0.85);
  await drain();
  assert.deepEqual(a.chapters, ['product', 'details']);
  assert.equal(a.dial.style.rotate, '');
  a.policy.setMode('full');
  assert.equal(a.dial.style.rotate, '180deg');
  stop.abort();
  assert.equal(scene.snapshot().status, 'disposed');
  assert.equal(a.dial.style.rotate, '');
});

for (const root of ['document', 'app']) {
  test('mountPlan measures the trusted ' + root + ' container with the host frame', async t => {
    const frames = new Set();
    const a = fixture(t, { frame: {
      requestFrame(fn) { frames.add(fn); return fn; }, cancelFrame(fn) { frames.delete(fn); }
    } });
    const doc = documentPlan({ kind: 'scroll', root });
    const mount = scrollContainer => a.host.mountPlan(a.runtime, doc, { id: 'orbit', targets: a.targets, scrollContainer });
    const document = a.root.ownerDocument, page = root === 'document';
    const container = page ? document.body : a.projection.resolveSurface('wrapper');
    Object.defineProperties(page ? document.documentElement : a.root,
      { clientHeight: { value: 300 }, scrollHeight: { value: 1300 } });
    let top = -420;
    container.getBoundingClientRect = () => ({ top, height: 1300 });
    if (!page) {
      assert.throws(() => mount(), /scroll container/);
      assert.throws(() => mount(document.body), /containing scroll element/);
    } else {
      a.root.getBoundingClientRect = container.getBoundingClientRect;
      const implicit = mount();
      await implicit.ready;
      assert.equal(implicit.snapshot().progress, 0.42);
      implicit.dispose();
    }
    const scene = mount(container);
    await scene.ready;
    const scroll = () => (page ? document : a.root).dispatchEvent(new document.defaultView.Event('scroll'));
    top = -850;
    scroll(); scroll();
    assert.equal(scene.snapshot().pendingFrames, 1);
    const [frame] = frames; frames.clear(); frame();
    assert.equal(a.dial.style.rotate, '180deg');
    assert.equal(scene.snapshot().frames, 1);
    scroll();
    scene.dispose();
    assert.equal(frames.size, 0);
  });
}

test('two roots borrow one scheduler and deliver only chapter changes, even with identical scene names', async t => {
  const { scheduler } = authority(t);
  const a = fixture(t, { rootId: 'first', scheduler }), b = fixture(t, { rootId: 'second', scheduler });
  const first = a.mount(), second = b.mount();
  assert.equal(a.dial.style.rotate, '');
  assert.equal(scheduler.snapshot().pendingJobIds.length, 2);
  await Promise.all([first.ready, second.ready]);
  await drain();
  assert.equal(scheduler.snapshot().telemetry.coalesced, 0);
  assert.equal(scheduler.snapshot().telemetry.completed, 4);
  for (let i = 0; i < 100; i++) a.source.setProgress(0.4 + i / 1000);
  assert.equal(first.snapshot().jobs, 2);
  assert.equal(first.snapshot().updates, 101);
  a.source.setProgress(0.85);
  await drain();
  assert.deepEqual(a.chapters, ['product', 'details']);
  assert.deepEqual(b.chapters, ['product']);
  assert.equal(a.dial.style.rotate, '180deg');
  assert.equal(Math.round(parseFloat(b.dial.style.rotate)), 99);
  a.lifetime.dispose();
  assert.equal(a.dial.style.rotate, '');
  assert.equal(first.snapshot().status, 'disposed');
  assert.equal(first.snapshot().activeBindings, 0);
  assert.equal(second.snapshot().activeBindings, 2);
  assert.equal(scheduler.snapshot().disposed, false);
  assert.equal(a.policy.getSnapshot().disposed, false);
});

test('abort before admission, then reuse the same ids without a stale job or chapter', async t => {
  const a = fixture(t), stop = new AbortController();
  const old = a.mount({ signal: stop.signal });
  stop.abort();
  const next = a.mount();
  await Promise.all([old.ready, next.ready]);
  await drain();
  assert.equal(old.snapshot().cancellations, 1);
  assert.equal(old.snapshot().pendingJobs, 0);
  assert.deepEqual(a.chapters, ['product']);
  a.source.setProgress(0.85);
  next.dispose();
  await drain();
  assert.deepEqual(a.chapters, ['product']);
  assert.equal(a.dial.style.rotate, '');
});

test('owner visibility and explicit suspension fence stale writes and re-read the current position', async t => {
  const a = fixture(t), owner = a.boundaries.get('dial');
  a.dial.style.rotate = '7deg';
  a.policy.setMode('reduced');
  const scene = a.mount();
  await scene.ready;
  await drain();
  assert.equal(a.dial.style.rotate, '7deg');
  assert.equal(scene.snapshot().reductionReason, 'user');
  a.policy.setMode('full');
  assert.equal(Math.round(parseFloat(a.dial.style.rotate)), 99);
  owner.setActive(false);
  assert.equal(a.dial.style.rotate, '7deg');
  a.source.setProgress(0.9);
  owner.setActive(true);
  await drain();
  assert.equal(a.dial.style.rotate, '180deg');
  for (let i = 0; i < 3; i++) {
    scene.suspend(); scene.suspend();
    assert.equal(scene.snapshot().activeBindings, 0);
    await scene.resume();
    assert.equal(scene.snapshot().activeBindings, 2);
  }
  await drain();
  assert.deepEqual(a.chapters, ['product', 'details']);
  const replacement = a.dial.cloneNode();
  replacement.style.rotate = '12deg';
  a.dial.replaceWith(replacement);
  a.projection.reindexSurfaces();
  owner.invalidate('target-replaced');
  a.source.setProgress(0.4);
  await scene.resume();
  assert.equal(scene.snapshot().status, 'disposed');
  assert.equal(replacement.style.rotate, '12deg');
});

test('nested scroll changes share the host frame and retirement cancels pending measurements', async t => {
  const frames = new Set();
  const a = fixture(t, { frame: {
    requestFrame(fn) { frames.add(fn); return fn; }, cancelFrame(fn) { frames.delete(fn); }
  } });
  const container = a.projection.resolveSurface('wrapper');
  Object.defineProperties(a.root, { clientHeight: { value: 300 }, scrollHeight: { value: 1300 } });
  let top = -400;
  container.getBoundingClientRect = () => ({ top, height: 1300 });
  const scene = a.mount({ source: { kind: 'scroll', root: 'app', containerId: 'wrapper' } });
  await scene.ready;
  const scroll = () => a.root.dispatchEvent(new a.root.ownerDocument.defaultView.Event('scroll'));
  for (let i = 0; i < 30; i++) scroll();
  assert.equal(frames.size, 1);
  top = -420;
  const [fn] = frames; frames.clear(); fn();
  assert.equal(scene.snapshot().frames, 1);
  assert.equal(Math.round(parseFloat(a.dial.style.rotate)), 99);
  scroll();
  const [late] = frames;
  scene.dispose();
  assert.equal(frames.size, 0);
  late();
  assert.equal(scene.snapshot().pendingFrames, 0);
  assert.equal(scene.snapshot().frames, 1);
  assert.equal(a.dial.style.rotate, '');
});

test('reject unknown or foreign surfaces, overlapping writers and reserved transition properties', async t => {
  const a = fixture(t, { transitions: true });
  const angle = (surfaceId, property) => ({ targets: { ...a.targets, angle: { surfaceId, property } } });
  assert.throws(() => a.mount(angle('missing', 'rotate')), /Undeclared/);
  assert.throws(() => a.mount(angle('dial', 'opacity')), /reserved/);
  assert.throws(() => a.mount(angle('dial', 'transform')), /Unsupported/);
  const handle = a.mount(angle('dial', 'translateX'));
  await handle.ready;
  assert.throws(() => a.mount({ ...angle('dial', 'translateY'), id: 'second' }), /already reserved/);
  handle.dispose();
  a.root.parentNode.appendChild(a.dial);
  assert.throws(() => a.mount(), /outside/);
});

test('scheduler panic, host revocation and target priority fail closed', async t => {
  const { scheduler } = authority(t, () => true);
  const a = fixture(t, { scheduler });
  const blocked = a.mount();
  await assert.rejects(blocked.ready, error => error.code === 'rmt.scheduler.panic_blocked');
  assert.equal(blocked.snapshot().status, 'disposed');
  assert.equal(a.dial.style.rotate, '');
  const b = fixture(t);
  b.dial.style.setProperty('rotate', '7deg', 'important');
  await assert.rejects(b.mount().ready, /unprioritized/);
  assert.equal(b.dial.style.rotate, '7deg');
  const c = fixture(t, { canCommit: () => false });
  await assert.rejects(c.mount().ready, /outside the active grant/);
  assert.equal(c.dial.style.rotate, '');
  const d = fixture(t);
  const scene = d.mount();
  await scene.ready;
  d.quarantine.add('shop');
  const before = d.dial.style.rotate;
  assert.throws(() => d.source.setProgress(0.85));
  assert.equal(d.dial.style.rotate, before);
  assert.equal(scene.snapshot().status, 'disposed');
  const e = fixture(t);
  const overridden = e.mount();
  await overridden.ready;
  e.dial.style.setProperty('rotate', '7deg', 'important');
  assert.throws(() => e.source.setProgress(0.85));
  assert.equal(e.dial.style.rotate, '7deg');
  assert.equal(e.dial.style.getPropertyPriority('rotate'), 'important');
  assert.equal(overridden.snapshot().status, 'disposed');
});

test('identical root ids in separate documents do not coalesce each other', async t => {
  const { scheduler } = authority(t);
  const a = fixture(t, { scheduler }), b = fixture(t, { scheduler });
  const first = a.mount(), second = b.mount();
  await Promise.all([first.ready, second.ready]);
  assert.equal(first.snapshot().activeBindings, 2);
  assert.equal(second.snapshot().activeBindings, 2);
  assert.equal(scheduler.snapshot().telemetry.coalesced, 0);
});

test('check every grant before writing and free the reservation after a failing source', async t => {
  let allowed = false;
  const a = fixture(t, { canCommit: grant => allowed || grant.surfaceId !== 'halo' });
  let writes = 0;
  const observer = new a.root.ownerDocument.defaultView.MutationObserver(records => { writes += records.length; });
  observer.observe(a.dial, { attributes: true });
  await assert.rejects(a.mount().ready, /outside the active grant/);
  assert.equal(writes + observer.takeRecords().length, 0);
  observer.disconnect();
  allowed = true;
  let notify, stops = 0, broken = false;
  const scene = a.mount({ source: {
    read() { if (broken) throw new Error('Lost input'); return 0.42; },
    subscribe(fn) { notify = fn; return () => { stops++; }; }
  } });
  await scene.ready;
  broken = true;
  assert.throws(notify, /Lost input/);
  assert.equal(scene.snapshot().status, 'disposed');
  assert.equal(stops, 1);
  assert.equal(a.dial.style.rotate, '');
  await a.mount().ready;
});

test('active panic stops a live scene before quarantine, without blocking unrelated scopes', async t => {
  const a = fixture(t);
  const panic = { state: 'active', scope: 'other', affectedScopes: ['shop'] };
  a.options.kernelController.runtime.getPanicSnapshot = () => panic;
  const scene = a.mount();
  await scene.ready;
  const before = a.dial.style.rotate;
  panic.scope = 'maraca.motion.shop';
  assert.throws(() => a.source.setProgress(0.85));
  assert.equal(a.dial.style.rotate, before);
  assert.equal(scene.snapshot().status, 'disposed');
  panic.state = 'recovered';
  await a.mount().ready;
  assert.equal(a.dial.style.rotate, '180deg');
});

test('reject adoption and SSR sessions before requesting work', t => {
  for (const options of [{ adoptExisting: true }, { rmtxSSRSession: {} }, { xtensionCompositionPort: { ssrSession: {} } }]) {
    const a = fixture(t);
    Object.assign(a.options, options);
    assert.throws(() => a.mount(), /client-rendered/);
    assert.equal(a.options.kernelController.scheduler.snapshot().pendingJobIds.length, 0);
  }
});

test('a quarantined scope cannot dispatch chapters even in reduced mode', async t => {
  const a = fixture(t);
  a.policy.setMode('reduced');
  a.quarantine.add('maraca.motion.shop');
  await assert.rejects(a.mount().ready, /blocked by the kernel/);
  assert.deepEqual(a.chapters, []);
});
