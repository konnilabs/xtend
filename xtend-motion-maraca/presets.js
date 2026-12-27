// The build step selects one normalized animation from the compiler. Motion owns
// progress and adaptive reduction, so only the explicit numeric curve is portable.
const animationFields = [
  'id', 'name', 'sourceRef', 'preset', 'effect', 'durationMs', 'easing', 'reducedMotion',
  'allowFilter', 'timeline', 'spring', 'springSamples', 'keyframes'
];

function checkFields(record, fields, label) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    throw new TypeError('Expected a compiled ' + label);
  }
  for (const key of Object.keys(record)) {
    if (!fields.includes(key)) throw new TypeError('Unsupported ' + label + ' field: ' + key);
  }
}

export function resolveMotionPreset(preset, property) {
  checkFields(preset, animationFields, 'animation preset');
  if (typeof preset.id !== 'string' || !preset.id.trim() || preset.name !== preset.id) {
    throw new TypeError('Expected a named RMT animation preset');
  }
  if (property !== 'opacity' || preset.effect !== 'fade' || ![null, 'fade'].includes(preset.preset)) {
    throw new TypeError('Only a fade preset targeting opacity is supported');
  }
  if (preset.spring !== null || !Array.isArray(preset.springSamples) || preset.springSamples.length) {
    throw new TypeError('Cannot convert a spring or spring samples to a Motion preset');
  }
  if (preset.timeline !== null || preset.allowFilter !== false) {
    throw new TypeError('Motion presets do not support timelines or filters');
  }
  // CSS ease-in-out uses a cubic Bézier. The portable easing of that name uses smoothstep.
  if (preset.easing !== 'linear') throw new TypeError('Motion presets require linear easing');
  if (!Number.isInteger(preset.durationMs) || preset.durationMs <= 0 ||
      !['instant', 'none', 'fade'].includes(preset.reducedMotion)) {
    throw new TypeError('Expected a positive duration and a recognized reduction policy');
  }
  if (!Array.isArray(preset.keyframes) || preset.keyframes.length < 2) {
    throw new TypeError('Motion presets require explicit enter keyframes');
  }
  const frames = [];
  for (const frame of preset.keyframes) {
    checkFields(frame, ['phase', 'offset', 'properties'], 'keyframe');
    checkFields(frame.properties, ['opacity'], 'keyframe property');
    const { phase, offset, properties: { opacity } } = frame;
    if (phase !== 'enter') throw new TypeError('Only enter keyframes are supported');
    if (!Number.isFinite(opacity) || opacity < 0 || opacity > 1) {
      throw new TypeError('Expected numeric opacity in [0, 1]');
    }
    if (!Number.isFinite(offset) || (frames.length ? offset <= frames.at(-1).offset : offset !== 0)) {
      throw new TypeError('Expected strictly increasing keyframe offsets starting at 0');
    }
    frames.push({ offset, value: opacity });
  }
  if (frames.at(-1).offset !== 1) throw new TypeError('The final keyframe offset must be 1');
  return { frames, easing: preset.easing };
}
