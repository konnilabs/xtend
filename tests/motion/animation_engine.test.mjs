import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { bindAnimation, createAnimationSampler, createStyleOutput } from '../../xtend-animation-engine/index.js';

const frame = (offset, value = offset) => ({ offset, value });
const pair = [frame(0), frame(1)];

test('direct sampling clamps finite inputs, honors uneven offsets and allows reverse seeks', () => {
  const frames = [frame(0, 0), frame(0.25, 10), frame(0.75, -10), frame(1, 0)];
  const sampler = createAnimationSampler(frames);
  frames[1].value = 999;
  frames.length = 0;
  assert.deepEqual([-1, 0.125, 0.25, 0.5, 0.75, 0.875, 2, 0.25].map(sampler.sample),
    [0, 5, 10, 0, -10, -5, 0, 10]);
  const extreme = createAnimationSampler([frame(0, -Number.MAX_VALUE), frame(1, Number.MAX_VALUE)]);
  assert.equal(extreme.sample(0.5), 0);
});

test('smoothstep and explicit spring samples operate locally on each segment', () => {
  const frames = [frame(0, 2), frame(0.5, 6), frame(1, 2)];
  const eased = createAnimationSampler(frames, { easing: 'ease-in-out' });
  assert.equal(eased.sample(0.125), 2.625);
  assert.equal(eased.sample(0.625), 5.375);
  const easing = [0, 1.25, 1];
  const spring = createAnimationSampler(frames, { easing });
  easing.fill(0);
  assert.deepEqual([0, 0.125, 0.25, 0.375, 0.5, 0.75, 1, 0.375].map(spring.sample),
    [2, 4.5, 7, 6.5, 6, 1, 2, 6.5]);
});

test('rejects invalid keyframes, timing and easing samples at construction', () => {
  for (const frames of [
    null, [], [frame(0)], [frame(0.1), frame(1)], [frame(0), frame(0.9)],
    [frame(0), frame(0.8), frame(0.3), frame(1)], [frame(0), frame(0), frame(1)],
    [frame(0), frame(-1), frame(1)], [frame(0), frame(1.1), frame(1)],
    [frame(0), frame(NaN), frame(1)], [frame(0), frame(1, Infinity)],
    [frame(0), { value: 1 }], [frame(0), , frame(1)], [frame(0), frame(1, '1')]
  ]) assert.throws(() => createAnimationSampler(frames));
  for (const easing of [null, 'unknown', [], [0], [1, 0], [0, , 1], [0, Infinity, 1], [0, '1', 1]]) {
    assert.throws(() => createAnimationSampler(pair, { easing }));
  }
});

test('rejects invalid progress and non-finite output before any write', () => {
  const sampler = createAnimationSampler(pair);
  const writes = [];
  const sink = { write: value => writes.push(value) };
  const binding = bindAnimation(sampler, sink);
  for (const p of [undefined, null, NaN, -Infinity, Infinity, '0.5']) {
    assert.throws(() => sampler.sample(p), TypeError);
    assert.throws(() => binding.setProgress(p), TypeError);
  }
  assert.throws(() => bindAnimation({ sample: () => NaN }, sink).setProgress(0.5), TypeError);
  const overflow = createAnimationSampler([frame(0, 0), frame(1, Number.MAX_VALUE)], { easing: [0, 2, 1] });
  assert.throws(() => bindAnimation(overflow, sink).setProgress(0.5), TypeError);
  assert.throws(() => bindAnimation(sampler, { write: sink.write, release: true }), TypeError);
  assert.deepEqual(writes, []);
  binding.setProgress(0.6);
  assert.deepEqual(writes, [0.6]);
});

test('numeric binding survives long pauses and endpoints, then ignores late work', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const writes = [];
  const binding = bindAnimation(createAnimationSampler(pair), {
    write: value => writes.push(value),
    release: () => writes.push('released')
  });
  binding.setProgress(1);
  t.mock.timers.tick(60_000);
  binding.setProgress(0);
  binding.setProgress(0.42);
  setTimeout(() => binding.setProgress(0.99), 1);
  binding.release();
  binding.release();
  t.mock.timers.tick(2);
  assert.deepEqual(writes, [1, 0, 0.42, 'released']);
});

test('release during sampling prevents even the pending synchronous write', () => {
  const binding = bindAnimation({ sample() { binding.release(); return 1; } }, { write: assert.fail });
  binding.setProgress(0.5);
});

test('CSS outputs own individual properties and preserve priority, unrelated styles and foreign changes', () => {
  const element = new JSDOM('<div style="opacity: 0.7 !important; transform: scale(2)"></div>').window.document.querySelector('div');
  const opacity = createStyleOutput(element, 'opacity');
  const rotation = createStyleOutput(element, 'rotate');
  const scale = createStyleOutput(element, 'scale');
  opacity.write(1.4);
  rotation.write(-45);
  scale.write(1.1);
  assert.equal(element.style.opacity, '1');
  assert.equal(element.style.rotate, '-45deg');
  assert.equal(element.style.scale, '1.1');
  element.style.rotate = '5deg';
  element.style.setProperty('scale', '1.1', 'important');
  for (const output of [opacity, rotation, scale]) {
    output.release();
    output.release();
    output.write(0);
  }
  assert.equal(element.style.opacity, '0.7');
  assert.equal(element.style.getPropertyPriority('opacity'), 'important');
  assert.equal(element.style.rotate, '5deg');
  assert.equal(element.style.getPropertyPriority('scale'), 'important');
  assert.equal(element.style.transform, 'scale(2)');
});

test('explicit style targets reject arbitrary properties, non-numeric values and concurrent translations', () => {
  const element = new JSDOM('').window.document.createElement('span');
  assert.throws(() => createStyleOutput(null, 'opacity'), TypeError);
  for (const property of ['transform', 'filter', 'background', '__proto__']) {
    assert.throws(() => createStyleOutput(element, property), TypeError);
  }
  const x = createStyleOutput(element, 'translateX');
  const y = createStyleOutput(element, 'translateY');
  for (const value of ['1px', NaN, Infinity]) assert.throws(() => x.write(value), TypeError);
  assert.equal(element.style.cssText, '');
  x.write(9);
  assert.throws(() => y.write(20), /translate/);
  assert.equal(element.style.translate, '9px 0px');
  x.release();
  y.write(-8);
  assert.equal(element.style.translate, '0px -8px');
  y.release();
  assert.equal(element.style.cssText, '');
});
