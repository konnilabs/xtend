import test from 'node:test';
import assert from 'node:assert/strict';
import { createManualSource, createMotionScene } from './source.mjs';
import { plan } from '../../examples/xtend-motion/plan.mjs';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' expected ' + b);
const record = values => () => ({ write: value => values.push(value) });

test('the example is random access, including exact chapter boundaries and seeded jumps', () => {
  const chapters = [], angles = [], lights = [];
  const source = createManualSource();
  const scene = createMotionScene(plan, {
    source, targets: { angle: record(angles), glow: record(lights) },
    onChapter: id => chapters.push(id), diagnostics: true
  });
  for (const p of [0.42, 0.85, 0.42, 0, 1, 0.6, 0.2, 0.4]) source.setProgress(p);
  assert.deepEqual(angles.map(Math.round), [0, 99, 180, 99, 0, 180, 180, 0, 90]);
  assert.deepEqual(chapters, ['intro', 'product', 'details', 'product', 'intro', 'details', 'product']);
  near(lights[2], 0.603515625);
  assert.equal(lights[1], lights[3]);
  let seed = 43;
  for (let i = 0; i < 500; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const p = seed / 2 ** 32;
    source.setProgress(p);
    near(angles.at(-1), Math.min(180, Math.max(0, 450 * p - 90)));
    assert.equal(scene.chapter, p < 0.2 ? 'intro' : p < 0.6 ? 'product' : 'details');
  }
  assert.equal(scene.getDiagnostics().activeBindings, 2);
  assert.equal(scene.getDiagnostics().chapterChanges, chapters.length);
  scene.release();
  assert.equal(scene.getDiagnostics().activeBindings, 0);
});

test('one writer per slot holds gaps and hands off at the exact next left edge', () => {
  const source = createManualSource();
  const segment = (id, range, value) => ({ id, range, target: 'x',
    frames: [{ offset: 0, value }, { offset: 1, value: value + 1 }] });
  const values = [];
  const tracks = [segment('b', [0.4, 0.5], 5), segment('a', [0, Number.MIN_VALUE], 1), segment('c', [0.5, 0.9], 7)];
  const scene = createMotionScene({ ...plan, tracks }, { source, targets: { x: record(values) } });
  for (const p of [0.3, 0.4, 0.5, 1, 0.45, 0.1]) source.setProgress(p);
  assert.deepEqual(values, [1, 2, 5, 7, 8, 5.5, 2]);
  assert.equal(scene.getDiagnostics(), null);
  scene.release();
});

test('validate all slots, offsets and ranges before opening an output or subscribing', () => {
  let touched = 0;
  const source = { read: () => 0, subscribe: () => { touched++; return () => {}; } };
  const open = () => { touched++; return { write() {} }; };
  const [a, b] = plan.tracks;
  const options = { source, targets: { angle: open, glow: open } };
  for (const tracks of [
    [], [a, a], [a, { ...b, target: a.target }], [a, { ...b, target: 'toString' }],
    [a, { ...b, frames: [] }], [a, { ...b, range: [0.5, 0.5] }], [a, { ...b, range: [NaN, 1] }],
    [a, { ...b, range: [0, 2] }], [a, { ...b, range: [-1, 1] }]
  ]) assert.throws(() => createMotionScene({ ...plan, tracks }, options));
  for (const chapters of [[], [...plan.chapters, plan.chapters[0]], [{ id: 'a', range: [0.1, 1] }],
    [{ id: 'a', range: [0, 0.5] }, { id: 'b', range: [0.4, 1] }]]) {
    assert.throws(() => createMotionScene({ ...plan, chapters }, options));
  }
  assert.equal(touched, 0);
  const control = createManualSource(0.42);
  for (const p of [NaN, Infinity, '0', null]) assert.throws(() => control.setProgress(p));
  assert.equal(control.read(), 0.42);
});

test('a replaced source and a released scene reject delayed measurements', () => {
  const values = [];
  let old, stops = 0, releases = 0;
  const first = { read: () => 0.42, subscribe(notify) { old = notify; return () => stops++; } };
  const second = createManualSource(0.85);
  const scene = createMotionScene(plan, { source: first, targets: {
    angle: () => ({ write: value => values.push(value), release: () => releases++ }), glow: record([])
  } });
  assert.equal(scene.chapter, 'product');
  scene.setSource(second);
  old();
  assert.equal(stops, 1);
  assert.equal(scene.chapter, 'details');
  second.setProgress(0.42);
  scene.release(); scene.release();
  scene.setSource(first); old(); second.setProgress(0.1); scene.refresh();
  assert.deepEqual(values.map(Math.round), [99, 180, 99]);
  assert.equal(releases, 1);
});

test('a static interval releases active outputs and resynchronizes when measurements recover', () => {
  let p = null, notify;
  const source = { read: () => p, subscribe(callback) { notify = callback; return () => {}; } };
  const values = [];
  const scene = createMotionScene(plan, { source, targets: {
    angle: () => ({ write: value => values.push(Math.round(value)), release: () => values.push('static') }),
    glow: record([])
  } });
  assert.equal(scene.chapter, null);
  p = 0.42; notify(); p = null; notify(); notify(); p = 0.9; notify();
  assert.deepEqual(values, [99, 'static', 180]);
  scene.release();
});

test('a failed target acquisition unwinds subscriptions and every acquired output', () => {
  const events = [];
  const source = { read: () => 0.4, subscribe: () => () => events.push('source') };
  const motionPolicy = { getSnapshot: () => ({ reduced: false, visible: true, reason: 'none' }),
    subscribe: () => () => events.push('policy') };
  const targets = {
    glow: () => ({ write: () => events.push('write'), release: () => events.push('cleanup') }),
    angle: () => { throw Error('unavailable'); }
  };
  assert.throws(() => createMotionScene(plan, { source, motionPolicy, targets }), /unavailable/);
  assert.deepEqual(events, ['source', 'policy', 'cleanup']);
});

test('releasing while a source is attaching or detaching keeps no late subscription', () => {
  for (const when of ['attach', 'detach', 'policy']) {
    let count = 0, scene;
    const subscribe = () => { count++; return () => count--; };
    const source = { read: () => 0, subscribe() {
      const stop = subscribe();
      return () => { stop(); if (when === 'detach') scene.release(); };
    } };
    scene = createMotionScene(plan, { source, targets: { angle: record([]), glow: record([]) } });
    scene.setSource({
      read: () => 0.9,
      subscribe() { if (when === 'attach') scene.release(); return subscribe(); },
      motionPolicy: {
        getSnapshot: () => ({ visible: true, reduced: false, reason: 'none' }),
        subscribe() { if (when === 'policy') scene.release(); return subscribe(); }
      }
    });
    assert.equal(count, 0);
    assert.equal(scene.chapter, 'intro');
  }
});

test('a nested seek during binding observes complete outputs and only reports the final chapter', () => {
  const values = [], chapters = [], source = createManualSource();
  const scene = createMotionScene(plan, { source, targets: {
    angle() { source.setProgress(0.42); return record(values)(); }, glow: record([])
  }, onChapter: id => chapters.push(id) });
  assert.deepEqual(chapters, ['product']);
  assert.deepEqual(values.map(Math.round), [99]);
  scene.release();
});

test('a failing writer cannot interrupt an independent scene on the same source', () => {
  const source = createManualSource();
  const bad = createMotionScene(plan, { source, targets: {
    glow: record([]), angle: () => ({ write(n) { if (n) throw Error('renderer unavailable'); } })
  }, diagnostics: true });
  const good = createMotionScene(plan, { source, targets: { angle: record([]), glow: record([]) } });
  assert.throws(() => source.setProgress(0.42), AggregateError);
  assert.equal(bad.getDiagnostics().activeBindings, 0);
  assert.equal(good.chapter, 'product');
  good.release();
});
