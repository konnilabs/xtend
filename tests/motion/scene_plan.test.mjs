import test from 'node:test';
import assert from 'node:assert/strict';
import { createManualSource, createMotionScene } from './source.mjs';
import { plan } from '../../examples/xtend-motion/plan.mjs';
import { MOTION_SCENE_PLAN_SCHEMA, MotionScenePlanError, validateMotionScenePlan } from '../../xtend-motion/scene-plan.js';

function orbit() {
  return { schema: 'xtend.motion.scene-plan.v1', scenes: [{
    id: 'orbit', source: { kind: 'scroll', root: 'document' }, reducedMotion: 'static',
    targets: ['glow', 'angle'],
    chapters: [{ id: 'intro', range: [0, 0.2] }, { id: 'product', range: [0.2, 0.6] }, { id: 'details', range: [0.6, 1] }],
    tracks: [
      { id: 'turn', target: 'angle', property: 'rotate', unit: 'deg', range: [0.2, 0.6], from: -0, to: 180 },
      { id: 'illuminate', target: 'glow', property: 'opacity', unit: 'number', range: [0, 1], easing: 'ease-in-out',
        frames: [{ offset: 0, value: 0.24 }, { offset: 0.6, value: 1 }, { offset: 1, value: 0.42 }] }
    ]
  }] };
}

function rejects(code, path, change) {
  const input = orbit();
  change(input.scenes[0], input);
  assert.throws(() => validateMotionScenePlan(input), {
    name: MotionScenePlanError.name, code: 'xtend.motion.' + code, path
  });
}

test('scene order, slot order, track ties and shorthand produce identical immutable JSON', () => {
  const input = orbit();
  const second = orbit().scenes[0];
  second.tracks[0].range = [0, 1];
  second.tracks[0].easing = [0, 0.25, 1];
  input.scenes.push({ ...second, id: 'alternate', source: { kind: 'manual' } });
  const result = validateMotionScenePlan(input);
  const bytes = JSON.stringify(result);
  assert.equal(result.schema, MOTION_SCENE_PLAN_SCHEMA);
  assert.deepEqual(result.scenes.map(s => s.id), ['alternate', 'orbit']);
  function checkFrozen(value) {
    if (typeof value !== 'object') return;
    assert.ok(Object.isFrozen(value));
    Object.values(value).forEach(checkFrozen);
  }
  checkFrozen(result);
  assert.deepEqual(validateMotionScenePlan(JSON.parse(bytes)), result);
  input.scenes[0].tracks[0] = { frames: [{ value: 0, offset: 0 }, { value: 180, offset: 1 }],
    range: [0.2, 0.6], property: 'rotate', easing: 'linear', unit: 'deg', target: 'angle', id: 'turn' };
  for (const scene of input.scenes.reverse()) {
    scene.targets.reverse();
    scene.tracks.reverse();
    scene.chapters.reverse();
  }
  assert.equal(JSON.stringify(validateMotionScenePlan(input)), bytes);
  assert.equal(JSON.stringify(result), bytes);
});

test('the validated scene drives the same numerical outputs as the standalone Orbit example', () => {
  function sample(document) {
    const source = createManualSource(), values = {};
    const slot = key => () => ({ write(value) { values[key] = value; } });
    const scene = createMotionScene(document, { source, targets: { angle: slot('angle'), glow: slot('glow') } });
    try {
      return [0, 0.42, 0.85, 0.2, 0.6, 1].map(p => {
        source.setProgress(p);
        return { ...values, chapter: scene.chapter };
      });
    } finally { scene.release(); }
  }
  const actual = sample(validateMotionScenePlan(orbit()).scenes[0]);
  assert.deepEqual(actual, sample(plan));
  assert.deepEqual(actual.map(row => Math.round(row.angle)), [0, 99, 180, 0, 180, 180]);
  assert.equal(actual[2].glow, 0.603515625);
});

test('schema, source, identifiers and target diagnostics address the original JSON data', () => {
  rejects('unsupported_schema', '/schema', (_, d) => d.schema = 'xtend.motion.scene-plan.v2');
  rejects('unknown_field', '/scenes/0/a~1b~0c', s => s['a/b~c'] = 1);
  rejects('missing_static', '/scenes/0/reducedMotion', s => delete s.reducedMotion);
  rejects('invalid_source', '/scenes/0/source/root', s => s.source.root = '#app');
  rejects('invalid_source', '/scenes/0/source/kind', s => s.source.kind = 'callback');
  rejects('duplicate_id', '/scenes/1/id', (s, d) => d.scenes.push(s));
  rejects('duplicate_id', '/scenes/0/targets/2', s => s.targets.push('glow'));
  rejects('duplicate_id', '/scenes/0/chapters/1/id', s => s.chapters[1].id = 'intro');
  rejects('duplicate_id', '/scenes/0/tracks/1/id', s => s.tracks[1].id = 'turn');
  for (const id of ['#dial', '__proto__', 'constructor', '']) rejects('invalid_id', '/scenes/0/id', s => s.id = id);
  rejects('unknown_target', '/scenes/0/tracks/0/target', s => s.tracks[0].target = 'other');
  rejects('unused_target', '/scenes/0/targets/2', s => s.targets.push('other'));
});

test('chapter coverage and competing writers retain input positions even after sorting', () => {
  for (const start of [0.5, 0.7]) rejects('chapter_partition', '/scenes/0/chapters/0/range', s => {
    s.chapters.reverse();
    s.chapters[0].range[0] = start;
  });
  for (const range of [[0, 0], [1, 0], [-1, 1], [0, 2], [0, 0.5, 1]]) {
    rejects('invalid_range', '/scenes/0/tracks/0/range', s => s.tracks[0].range = range);
  }
  const extra = { ...orbit().scenes[0].tracks[0], id: 'return', range: [0.6, 1] };
  const input = orbit();
  input.scenes[0].tracks.unshift(extra);
  assert.equal(validateMotionScenePlan(input).scenes[0].tracks.length, 3);
  for (const patch of [{ range: [0.59, 1] }, { property: 'scale', unit: 'number' }]) {
    rejects('write_conflict', '/scenes/0/tracks/0/target', s => s.tracks.unshift({ ...extra, ...patch }));
  }
});

test('units, keyframes, opacity and easing are checked before sampling', () => {
  for (const [property, unit] of [['rotate', 'deg'], ['scale', 'number'], ['translateX', 'px'], ['translateY', 'px']]) {
    const input = orbit();
    Object.assign(input.scenes[0].tracks[0], { property, unit });
    assert.equal(validateMotionScenePlan(input).scenes[0].tracks[1].unit, unit);
    rejects('invalid_unit', '/scenes/0/tracks/0/unit', s => Object.assign(s.tracks[0], { property, unit: '%' }));
  }
  rejects('unsupported_property', '/scenes/0/tracks/0/property', s => s.tracks[0].property = 'width');
  rejects('invalid_number', '/scenes/0/tracks/0/to', s => s.tracks[0].to = Infinity);
  rejects('invalid_frames', '/scenes/0/tracks/1', s => s.tracks[1].from = 0);
  rejects('invalid_offset', '/scenes/0/tracks/1/frames/1/offset', s => s.tracks[1].frames[1].offset = 0);
  rejects('invalid_offset', '/scenes/0/tracks/1/frames', s => s.tracks[1].frames.pop());
  rejects('invalid_opacity', '/scenes/0/tracks/1/frames/0/value', s => s.tracks[1].frames[0].value = 1.1);
  rejects('invalid_easing', '/scenes/0/tracks/0/easing', s => s.tracks[0].easing = [0, 0.5]);
  rejects('invalid_number', '/scenes/0/tracks/0/easing/1', s => s.tracks[0].easing = [0, NaN, 1]);
});

test('validation never calls accessors, inherited code, conversion hooks or callbacks', () => {
  let calls = 0;
  const trap = () => { calls++; };
  const getter = { get: trap, enumerable: true };
  rejects('invalid_data', '/scenes/0/id', s => Object.defineProperty(s, 'id', getter));
  rejects('invalid_data', '/scenes/0/targets/1', s => Object.defineProperty(s.targets, '1', getter));
  rejects('invalid_data', '/scenes/0/source', s => s.source = Object.create(Object.defineProperty({}, 'kind', getter)));
  rejects('invalid_list', '/scenes/0/tracks', s => s.tracks[Symbol.iterator] = trap);
  rejects('invalid_list', '/scenes/0/chapters', s => delete s.chapters[1]);
  rejects('invalid_number', '/scenes/0/tracks/0/from', s => s.tracks[0].from = { valueOf: trap });
  rejects('invalid_easing', '/scenes/0/tracks/1/easing', s => s.tracks[1].easing = trap);
  rejects('unknown_field', '/toJSON', (_, d) => d.toJSON = trap);
  assert.equal(calls, 0);
});
