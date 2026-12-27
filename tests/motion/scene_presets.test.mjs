import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { XUtils } from '../../components/xutils.definition.js';
import { compileRmtVNextSource } from '../../tools/rmt-language/vnext-compiler.js';
import { createAnimationSampler } from '../../xtend-animation-engine/index.js';
import { resolveMotionPreset } from '../../xtend-motion-maraca/presets.js';

function compileFade(declaration = 'preset fade') {
  const text = `template demo.motion {
    animation demo.fade {
      ${declaration}
      durationMs 260
      easing "linear"
      keyframe enter {
        opacity 0
        offset 0
      }
      keyframe enter {
        opacity 0.6
        offset 0.5
      }
      keyframe enter {
        opacity 1
        offset 1
      }
      reducedMotion instant
    }
  }`;
  const result = compileRmtVNextSource({ text, filePath: 'demo-motion.rmt' });
  assert.deepEqual(result.diagnostics, []);
  assert.equal(result.ok, true);
  return result.orchestrationArtifacts.animationEngine.animations[0];
}

test('a compiled RMT fade retains the exact XUtils enter curve in a portable sampler', async () => {
  const preset = compileFade();
  const before = structuredClone(preset);
  const curve = resolveMotionPreset(preset, 'opacity');
  assert.deepEqual(curve, resolveMotionPreset(compileFade('effect fade'), 'opacity'));
  let observed;
  await XUtils.runUiTransition({
    ...preset, phase: 'enter',
    target: { animate(frames, options) {
      observed = { frames, easing: options.easing };
      return { finish() {}, cancel() {} };
    } },
    onHandle(handle) { handle.finish(); handle.release(); }
  });
  assert.deepEqual(observed, {
    frames: curve.frames.map(({ offset, value }) => ({ offset, opacity: value })),
    easing: curve.easing
  });
  const sampler = createAnimationSampler(curve.frames, { easing: curve.easing });
  assert.deepEqual([0, 0.25, 0.5, 0.75, 1].map(sampler.sample), [0, 0.3, 0.6, 0.8, 1]);
  assert.deepEqual(preset, before);
});

test('reject implicit effects, unsupported timing and non-opacity targets without guessing', () => {
  const preset = compileFade();
  for (const property of ['rotate', 'scale', 'translateX', 'translateY', 'transform']) {
    assert.throws(() => resolveMotionPreset(preset, property), { name: 'TypeError', message: /opacity/ });
  }
  for (const change of [
    { keyframes: [] }, { preset: 'pop' }, { effect: 'crossfade' }, { durationMs: 0 },
    { easing: 'ease-in-out' }, { easing: [0, 0.5, 1] }, { spring: { stiffness: 170 } },
    { springSamples: [0, 1] }, { timeline: { mode: 'parallel' } }, { allowFilter: true },
    { interrupt: 'finish' }
  ]) {
    assert.throws(() => resolveMotionPreset({ ...preset, ...change }, 'opacity'), TypeError);
  }
  const { animationPlan } = JSON.parse(readFileSync(
    new URL('../../docs/generated/rmt-animation-engine-demo.plan.json', import.meta.url), 'utf8'
  ));
  for (const effect of ['pop', 'fade-blur', 'crossfade', 'rotate']) {
    const example = animationPlan.animations.find(item => item.effect === effect);
    assert.ok(example);
    assert.throws(() => resolveMotionPreset(example, 'opacity'), TypeError);
  }
});

test('reject mixed phases, hidden properties, implicit offsets and invalid opacity values', () => {
  const preset = compileFade();
  for (const change of [
    { phase: 'exit' }, { easing: 'ease' }, { offset: null }, { offset: 0 }, { offset: 1 },
    { properties: { opacity: 0.5, transform: 'scale(1)' } },
    ...['0.5', NaN, Infinity, -0.01, 1.01].map(opacity => ({ properties: { opacity } }))
  ]) {
    const copy = structuredClone(preset);
    Object.assign(copy.keyframes[1], change);
    assert.throws(() => resolveMotionPreset(copy, 'opacity'), TypeError);
  }
  assert.throws(() => resolveMotionPreset({ ...preset, keyframes: preset.keyframes.slice(1) }, 'opacity'), /starting at 0/);
  assert.throws(() => resolveMotionPreset({ ...preset, keyframes: preset.keyframes.slice(0, 2) }, 'opacity'), /final keyframe/);
});
