import test from 'node:test';
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { createScrollSource } from '../../xtend-motion/scroll.js';

function fixture() {
  const view = new EventTarget(), document = new EventTarget(), root = new EventTarget(), media = new EventTarget();
  const frames = new Map(), observers = new Set();
  let next = 0, reads = 0;
  const clock = {
    requestFrame(callback) { frames.set(next, callback); return next++; },
    cancelFrame(handle) { frames.delete(handle); }
  };
  const tick = () => {
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach(callback => callback());
  };
  Object.assign(view, {
    matchMedia(query) { assert.equal(query, '(prefers-reduced-motion: reduce)'); return media; },
    requestAnimationFrame: clock.requestFrame, cancelAnimationFrame: clock.cancelFrame,
    ResizeObserver: class {
      constructor(callback) { this.notify = callback; this.targets = new Set(); observers.add(this); }
      observe(target) { this.targets.add(target); }
      disconnect() { observers.delete(this); }
    }
  });
  Object.assign(document, { defaultView: view, visibilityState: 'visible', body: {},
    documentElement: { clientHeight: 500, scrollHeight: 2300 } });
  const container = {
    ownerDocument: document, top: -420, height: 1500, isConnected: true,
    getBoundingClientRect() { reads++; return { top: this.top, height: this.height }; }
  };
  Object.assign(root, {
    ownerDocument: document, clientTop: 4, clientHeight: 300, scrollHeight: 1600,
    getBoundingClientRect() { return { top: 76 }; }, contains: target => target === container
  });
  return { view, document, root, media, container, clock, frames, tick, observers, reads: () => reads };
}

test('a document entry uses the current position and coalesces changes until the next frame', () => {
  const { document, view, container, frames, tick, observers, reads } = fixture();
  const source = createScrollSource({ container });
  assert.equal(getEventListeners(document, 'scroll').length, 0);
  assert.equal(observers.size, 0);
  assert.equal(reads(), 0);
  assert.equal(source.read(), 0.42);
  const seen = [];
  const off = source.subscribe(() => seen.push(source.read()));
  const [observer] = observers;
  assert.deepEqual([...observer.targets], [container, document.documentElement, document.body]);
  assert.equal(frames.size, 0);
  for (let i = 0; i < 20; i++) document.dispatchEvent(new Event('scroll', { cancelable: true }));
  view.dispatchEvent(new Event('resize'));
  observer.notify();
  assert.equal(frames.size, 1);
  assert.equal(reads(), 1);
  container.top = -850;
  tick();
  assert.deepEqual(seen, [0.85]);
  assert.equal(frames.size, 0);
  container.top = -420;
  view.dispatchEvent(new Event('pageshow'));
  tick();
  container.height = 2500;
  document.dispatchEvent(new Event('resume'));
  tick();
  assert.deepEqual(seen, [0.85, 0.42, 0.21]);
  off();
  off();
  assert.equal(observers.size, 0);
  for (const [target, event] of [[document, 'scroll'], [document, 'resume'], [view, 'resize'], [view, 'pageshow']]) {
    assert.equal(getEventListeners(target, event).length, 0);
  }
});

test('nested viewport measures from the inner border and recovers after an empty range', () => {
  const { document, root, container, clock, view, tick, observers, frames } = fixture();
  view.requestAnimationFrame = () => assert.fail('ignores borrowed frame port');
  const source = createScrollSource({ container, root, frame: clock });
  const seen = [];
  const off = source.subscribe(() => seen.push(source.read()));
  assert.equal(getEventListeners(document, 'scroll').length, 0);
  const [observer] = observers;
  assert.deepEqual([...observer.targets], [container, root]);
  for (const position of [90, 80, -400, -1120, -1800]) {
    container.top = position;
    const event = new Event('scroll', { cancelable: true });
    root.dispatchEvent(event);
    assert.equal(event.defaultPrevented, false);
    tick();
  }
  assert.deepEqual(seen, [0, 0, 0.4, 1, 1]);
  container.top = -400;
  container.height = 300;
  observer.notify();
  tick();
  assert.equal(seen.at(-1), null);
  container.height = 1500;
  root.clientHeight = 700;
  observer.notify();
  tick();
  assert.equal(seen.at(-1), 0.6);
  root.scrollHeight = 700;
  assert.equal(source.read(), null);
  root.scrollHeight = NaN;
  assert.equal(source.read(), null);
  root.scrollHeight = 2000;
  container.top = NaN;
  assert.equal(source.read(), null);
  container.top = 0;
  container.isConnected = false;
  assert.equal(source.read(), null);
  off();
  assert.equal(getEventListeners(root, 'scroll').length, 0);
  assert.equal(frames.size, 0);
});

test('shared subscriptions detach independently and stale callbacks cannot reach a new cycle', () => {
  const { document, container, frames, tick, observers } = fixture();
  const source = createScrollSource({ container, root: document });
  let calls = 0;
  const count = () => calls++;
  const a = source.subscribe(count), b = source.subscribe(count);
  assert.equal(getEventListeners(document, 'scroll').length, 1);
  const [oldObserver] = observers;
  oldObserver.notify();
  const late = frames.get(0);
  a();
  assert.equal(frames.size, 1);
  b();
  assert.equal(frames.size, 0);
  const c = source.subscribe(count);
  oldObserver.notify();
  assert.equal(frames.size, 0);
  document.dispatchEvent(new Event('scroll'));
  late();
  a();
  b();
  assert.equal(calls, 0);
  tick();
  assert.equal(calls, 1);
  c();
  assert.equal(observers.size, 0);
});

test('browser preference and visibility are independent of geometry subscriptions', () => {
  const { container, media, document, frames } = fixture();
  media.matches = true;
  const { motionPolicy } = createScrollSource({ container });
  assert.deepEqual(motionPolicy.getSnapshot(), { reduced: true, reason: 'system', visible: true });
  assert.equal(getEventListeners(media, 'change').length, 0);
  const events = [];
  const off = motionPolicy.subscribe(state => events.push(state));
  const [late] = getEventListeners(media, 'change');
  document.visibilityState = 'hidden';
  document.dispatchEvent(new Event('visibilitychange'));
  media.matches = false;
  media.dispatchEvent(new Event('change'));
  off();
  off();
  late();
  assert.deepEqual(events, [
    { reduced: true, reason: 'system', visible: false },
    { reduced: false, reason: 'none', visible: false }
  ]);
  assert.equal(getEventListeners(media, 'change').length, 0);
  assert.equal(getEventListeners(document, 'visibilitychange').length, 0);
  assert.equal(frames.size, 0);
});

test('invalid roots and failed observer installation leave no listeners', () => {
  const { container, document, view, root } = fixture();
  assert.throws(() => createScrollSource({ container, root: container }), TypeError);
  assert.throws(() => createScrollSource({ container, root: fixture().root }), TypeError);
  assert.throws(() => createScrollSource({ container, frame: {} }), TypeError);
  let disconnected = false;
  view.ResizeObserver = class {
    observe() { throw new Error('observe failed'); }
    disconnect() { disconnected = true; }
  };
  const source = createScrollSource({ container, root });
  assert.throws(() => source.subscribe(() => {}), /observe failed/);
  assert.equal(disconnected, true);
  assert.equal(getEventListeners(root, 'scroll').length, 0);
  assert.equal(getEventListeners(document, 'resume').length, 0);
  assert.equal(getEventListeners(view, 'resize').length, 0);
  assert.equal(getEventListeners(view, 'pageshow').length, 0);
});

test('a restricted media host still supports geometry updates after a transient frame failure', () => {
  const { container, view, tick, observers, clock } = fixture();
  view.matchMedia = () => { throw new Error('restricted'); };
  view.requestAnimationFrame = () => { throw new Error('busy'); };
  const source = createScrollSource({ container });
  assert.deepEqual(source.motionPolicy.getSnapshot(), { reduced: false, visible: true, reason: 'none' });
  let position;
  const off = source.subscribe(() => { position = source.read(); });
  const [observer] = observers;
  assert.throws(observer.notify, /busy/);
  view.requestAnimationFrame = clock.requestFrame;
  observer.notify();
  tick();
  assert.equal(position, 0.42);
  off();
});

test('a failing scroll listener cannot interrupt independent subscribers', () => {
  const { container, tick, observers } = fixture();
  const source = createScrollSource({ container });
  let calls = 0;
  const offA = source.subscribe(() => { throw Error('unavailable'); });
  const offB = source.subscribe(() => { calls++; });
  const [observer] = observers; observer.notify();
  assert.throws(tick, AggregateError);
  assert.equal(calls, 1);
  offA(); offB();
});
