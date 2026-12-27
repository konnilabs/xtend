function finite(value) {
  if (!Number.isFinite(value)) throw new TypeError('Expected a finite animation number');
  return value;
}

function unit(value) {
  return Math.max(0, Math.min(1, finite(value)));
}

function interpolate(a, b, t) {
  if (t === 0 || a === b) return a;
  if (t === 1) return b;
  // Opposite finite extremes can have an infinite difference.
  const delta = b - a;
  return finite(Number.isFinite(delta) ? a + delta * t : a * (1 - t) + b * t);
}

function compileEasing(easing = 'linear') {
  if (easing === 'linear') return t => t;
  if (easing === 'ease-in-out') return t => t * t * (3 - 2 * t);
  if (!Array.isArray(easing)) throw new TypeError('Unknown animation easing');
  const curve = Array.from(easing, finite);
  if (curve[0] !== 0 || curve.at(-1) !== 1) throw new RangeError('Easing samples must start at 0 and end at 1');
  return t => {
    const position = t * (curve.length - 1);
    const index = Math.min(Math.floor(position), curve.length - 2);
    return interpolate(curve[index], curve[index + 1], position - index);
  };
}

export function createAnimationSampler(frames, options = {}) {
  if (!Array.isArray(frames) || !options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('Expected numeric keyframes and an options object');
  }
  const ease = compileEasing(options.easing);
  const points = Array.from(frames, frame => ({ offset: finite(frame?.offset), value: finite(frame?.value) }));
  if (points[0]?.offset !== 0 || points.at(-1)?.offset !== 1) {
    throw new RangeError('Keyframes must start at 0 and end at 1');
  }
  for (let i = 1; i < points.length; i++) {
    if (points[i].offset <= points[i - 1].offset) throw new RangeError('Offsets must strictly increase');
  }
  return Object.freeze({
    sample(progress) {
      const position = unit(progress);
      let left = 0, right = points.length - 1;
      while (right - left > 1) {
        const mid = Math.floor((left + right) / 2);
        if (points[mid].offset <= position) left = mid;
        else right = mid;
      }
      const a = points[left], b = points[right];
      return interpolate(a.value, b.value, ease((position - a.offset) / (b.offset - a.offset)));
    }
  });
}

export function bindAnimation(sampler, output) {
  if (typeof sampler?.sample !== 'function' || typeof output?.write !== 'function' ||
      (output.release !== undefined && typeof output.release !== 'function')) {
    throw new TypeError('Expected an animation sampler and numeric output');
  }
  return Object.freeze({
    setProgress(progress) {
      if (!output) return;
      const value = finite(sampler.sample(unit(progress)));
      // A host sampler may release this binding during evaluation.
      output?.write(value);
    },
    release() {
      if (!output) return;
      const owned = output;
      sampler = output = null;
      owned.release?.();
    }
  });
}

// Individual CSS transform properties compose with the existing transform declaration.
const channels = new Map([
  ['opacity', ['opacity', value => String(unit(value))]],
  ['rotate', ['rotate', value => `${value}deg`]],
  ['translateX', ['translate', value => `${value}px 0px`]],
  ['translateY', ['translate', value => `0px ${value}px`]],
  ['scale', ['scale', String]]
]);
const owners = new WeakMap();

export function createStyleOutput(element, property) {
  let style = element?.style;
  if (!channels.has(property) || !style ||
      !['getPropertyValue', 'getPropertyPriority', 'setProperty', 'removeProperty'].every(key => typeof style[key] === 'function')) {
    throw new TypeError('Expected an explicit style target and supported animation property');
  }
  const [name, format] = channels.get(property);
  let previous, priority, last;
  return Object.freeze({
    write(value) {
      if (!style) return;
      const next = format(finite(value));
      if (last === undefined) {
        const active = owners.get(style) ?? new Set();
        if (active.has(name)) throw new Error(`Animation already owns CSS ${name}`);
        previous = style.getPropertyValue(name);
        priority = style.getPropertyPriority(name);
        active.add(name);
        owners.set(style, active);
      }
      // An observed style attribute can synchronously trigger release during a write.
      last = next;
      style.setProperty(name, next);
      // Read back the CSSOM serialization, which can differ from the input.
      if (style) last = style.getPropertyValue(name);
    },
    release() {
      if (!style) return;
      const target = style;
      style = null;
      if (last === undefined) return;
      owners.get(target).delete(name);
      if (target.getPropertyValue(name) !== last || target.getPropertyPriority(name)) return;
      if (previous) target.setProperty(name, previous, priority);
      else target.removeProperty(name);
    }
  });
}
