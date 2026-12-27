// The same closed data contract is used by source frontends and by consumers of
// serialized artifacts. No DOM, host capabilities, compiler or sampler at import.
export const MOTION_SCENE_PLAN_SCHEMA = 'xtend.motion.scene-plan.v1';

const units = new Map([
  ['rotate', 'deg'], ['translateX', 'px'], ['translateY', 'px'],
  ['opacity', 'number'], ['scale', 'number']
]);

export class MotionScenePlanError extends TypeError {
  constructor(code, path, message) {
    super((path || '/') + ': ' + message);
    this.name = 'MotionScenePlanError';
    this.code = 'xtend.motion.' + code;
    this.path = path;
  }
}
function fail(code, path, message) { throw new MotionScenePlanError(code, path, message); }

// Read only own enumerable data properties. In particular, never invoke getters,
// toJSON, iterators or callbacks supplied by a document.
function field(object, key, path) {
  const descriptor = Object.getOwnPropertyDescriptor(object, key);
  if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value') || descriptor.value === undefined) {
    fail('invalid_data', path, 'Expected an enumerable data property');
  }
  return descriptor.value;
}
function record(value, path, allowed) {
  if (!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    fail('invalid_data', path, 'Expected a plain object');
  }
  const result = Object.create(null);
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string') fail('invalid_data', path, 'Symbols are not data fields');
    const child = path + '/' + key.replaceAll('~', '~0').replaceAll('/', '~1');
    if (!allowed.includes(key)) fail('unknown_field', child, 'Unknown field');
    result[key] = field(value, key, child);
  }
  return result;
}
function list(value, path, visit) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype || !value.length ||
      Reflect.ownKeys(value).length !== value.length + 1) {
    fail('invalid_list', path, 'Expected a non-empty dense array');
  }
  const copy = [];
  for (let i = 0; i < value.length; i++) {
    const child = path + '/' + i;
    copy.push(visit(field(value, String(i), child), child));
  }
  return copy;
}
function identifier(value, path, seen) {
  if (typeof value !== 'string' || !/^[A-Za-z_][A-Za-z0-9_-]*(?:\.[A-Za-z_][A-Za-z0-9_-]*)*$/.test(value) ||
      ['__proto__', 'prototype', 'constructor'].includes(value)) fail('invalid_id', path, 'Expected a local identifier');
  if (seen?.has(value)) fail('duplicate_id', path, 'Duplicate identifier');
  seen?.add(value);
  return value;
}
function finite(value, path) {
  if (!Number.isFinite(value)) fail('invalid_number', path, 'Expected a finite number');
  return value === 0 ? 0 : value;
}
function range(value, path) {
  const pair = list(value, path, finite);
  if (pair.length !== 2 || pair[0] < 0 || pair[0] >= pair[1] || pair[1] > 1) {
    fail('invalid_range', path, 'Expected 0 <= start < end <= 1');
  }
  return Object.freeze(pair);
}
function source(value, path) {
  const input = record(value, path, ['kind', 'root']);
  if (input.kind === 'manual' && !Object.hasOwn(input, 'root')) return Object.freeze({ kind: 'manual' });
  if (input.kind !== 'scroll') fail('invalid_source', path + '/kind', 'Expected manual or scroll');
  if (!['document', 'app'].includes(input.root)) fail('invalid_source', path + '/root', 'Expected document or app');
  return Object.freeze({ kind: 'scroll', root: input.root });
}
function easing(value, path) {
  if (value === undefined || value === 'linear') return 'linear';
  if (value === 'ease-in-out') return value;
  if (!Array.isArray(value)) fail('invalid_easing', path, 'Unsupported easing');
  const samples = list(value, path, finite);
  if (samples[0] !== 0 || samples.at(-1) !== 1) fail('invalid_easing', path, 'Samples must start at 0 and end at 1');
  return Object.freeze(samples);
}
function frames(track, path) {
  function number(value, where) {
    const result = finite(value, where);
    if (track.property === 'opacity' && (result < 0 || result > 1)) fail('invalid_opacity', where, 'Expected opacity in [0, 1]');
    return result;
  }
  // Endpoint shorthand is expanded once. Only numeric keyframes reach the wire.
  if (!Object.hasOwn(track, 'frames')) return Object.freeze([
    Object.freeze({ offset: 0, value: number(track.from, path + '/from') }),
    Object.freeze({ offset: 1, value: number(track.to, path + '/to') })
  ]);
  if (Object.hasOwn(track, 'from') || Object.hasOwn(track, 'to')) fail('invalid_frames', path, 'Ambiguous frame data');
  let previous = -1;
  const points = list(track.frames, path + '/frames', (raw, at) => {
    const point = record(raw, at, ['offset', 'value']);
    const offset = finite(point.offset, at + '/offset');
    if (offset <= previous || offset > 1 || (previous < 0 && offset !== 0)) {
      fail('invalid_offset', at + '/offset', 'Offsets must increase from 0 to 1');
    }
    previous = offset;
    return Object.freeze({ offset, value: number(point.value, at + '/value') });
  });
  if (previous !== 1) fail('invalid_offset', path + '/frames', 'Last offset must equal 1');
  return Object.freeze(points);
}

function byId(a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; }
function byStart(a, b) { return a.item.range[0] - b.item.range[0] || byId(a.item, b.item); }

function scene(value, path, sceneIds) {
  const input = record(value, path, ['id', 'source', 'reducedMotion', 'targets', 'chapters', 'tracks']);
  const id = identifier(input.id, path + '/id', sceneIds);
  const origin = source(input.source, path + '/source');
  if (input.reducedMotion !== 'static') fail('missing_static', path + '/reducedMotion', 'Expected the static CSS fallback');
  const slots = new Set(), chapterIds = new Set(), trackIds = new Set();
  const targets = list(input.targets, path + '/targets', (slot, at) => identifier(slot, at, slots));
  const chapters = list(input.chapters, path + '/chapters', (entry, at) => {
    const item = record(entry, at, ['id', 'range']);
    return { at, item: Object.freeze({ id: identifier(item.id, at + '/id', chapterIds), range: range(item.range, at + '/range') }) };
  }).sort(byStart);
  let edge = 0;
  for (const { at, item } of chapters) {
    if (item.range[0] !== edge) fail('chapter_partition', at + '/range', 'Chapters must partition [0, 1]');
    edge = item.range[1];
  }
  if (edge !== 1) fail('chapter_partition', chapters.at(-1).at + '/range', 'Last chapter must end at 1');

  const tracks = list(input.tracks, path + '/tracks', (entry, at) => {
    const t = record(entry, at, ['id', 'target', 'property', 'unit', 'range', 'frames', 'from', 'to', 'easing']);
    const trackId = identifier(t.id, at + '/id', trackIds);
    const target = identifier(t.target, at + '/target');
    if (!slots.has(target)) fail('unknown_target', at + '/target', 'Target is not declared in this scene');
    if (!units.has(t.property)) fail('unsupported_property', at + '/property', 'Unsupported animation property');
    if (units.get(t.property) !== t.unit) fail('invalid_unit', at + '/unit', 'Expected ' + units.get(t.property));
    const item = Object.freeze({ id: trackId, target, property: t.property, unit: t.unit,
      range: range(t.range, at + '/range'), frames: frames(t, at), easing: easing(t.easing, at + '/easing') });
    return { at, item };
  }).sort(byStart);
  const last = new Map();
  for (const { at, item } of tracks) {
    const prior = last.get(item.target);
    if (prior && (prior.property !== item.property || prior.range[1] > item.range[0])) {
      fail('write_conflict', at + '/target', 'One slot requires one property and disjoint intervals');
    }
    last.set(item.target, item);
  }
  targets.forEach((name, i) => {
    if (!last.has(name)) fail('unused_target', path + '/targets/' + i, 'No track writes this target');
  });
  return Object.freeze({ id, source: origin, reducedMotion: 'static', targets: Object.freeze(targets.sort()),
    chapters: Object.freeze(chapters.map(c => c.item)), tracks: Object.freeze(tracks.map(t => t.item)) });
}

/** Validate before resolving any host reference. Paths always address the original input. */
export function validateMotionScenePlan(value) {
  const input = record(value, '', ['schema', 'scenes']);
  if (input.schema !== MOTION_SCENE_PLAN_SCHEMA) fail('unsupported_schema', '/schema', 'Unsupported Motion scene plan version');
  const ids = new Set();
  const scenes = list(input.scenes, '/scenes', (entry, path) => scene(entry, path, ids));
  return Object.freeze({ schema: MOTION_SCENE_PLAN_SCHEMA, scenes: Object.freeze(scenes.sort(byId)) });
}
