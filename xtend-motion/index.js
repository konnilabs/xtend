import { createAnimationSampler } from '@ccslabs/xtend-animation-engine';

function position(value) {
  if (!Number.isFinite(value)) throw new TypeError('Expected finite progress');
  return Math.max(0, Math.min(1, value));
}

export function createManualSource(initial = 0) {
  let progress = position(initial);
  const listeners = new Set();
  return Object.freeze({
    read: () => progress,
    subscribe(notify) {
      if (typeof notify !== 'function') throw new TypeError('Expected a progress listener');
      const entry = () => notify();
      listeners.add(entry);
      return () => { listeners.delete(entry); };
    },
    setProgress(value) {
      const next = position(value);
      if (progress === next) return;
      progress = next;
      const errors = [];
      for (const listener of [...listeners]) {
        if (!listeners.has(listener)) continue;
        try { listener(); } catch (error) { errors.push(error); }
      }
      if (errors.length) throw new AggregateError(errors, 'Motion listener failed');
    }
  });
}

function intervals(entries, label) {
  if (!Array.isArray(entries) || !entries.length) throw new TypeError('Missing ' + label);
  const ids = new Set();
  return Array.from(entries, entry => {
    const { id, range } = entry;
    if (typeof id !== 'string' || !id.trim() || ids.has(id)) throw new TypeError('Invalid or duplicate ' + label + ' id');
    ids.add(id);
    if (!Array.isArray(range) || range.length !== 2) throw new TypeError('Expected [start, end]');
    const [start, end] = range;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= end || end > 1) {
      throw new RangeError('Invalid range for ' + id);
    }
    return { entry, id, start, end };
  }).sort((a, b) => a.start - b.start);
}

function compile(plan, targets) {
  const chapters = intervals(plan.chapters, 'chapter');
  let edge = 0;
  for (const { start, end } of chapters) {
    if (start !== edge) throw new RangeError('Chapters must partition [0, 1]');
    edge = end;
  }
  if (edge !== 1) throw new RangeError('Last chapter must end at 1');

  const groups = new Map();
  for (const { entry, start, end } of intervals(plan.tracks, 'track')) {
    const { target, frames, easing } = entry;
    if (typeof target !== 'string' || !target.trim() || !Object.hasOwn(targets, target) ||
        typeof targets[target] !== 'function') throw new TypeError('Unknown motion target');
    if (!groups.has(target)) groups.set(target, { open: targets[target], segments: [] });
    const { segments } = groups.get(target);
    if (segments.length && start < segments.at(-1).end) throw new RangeError('Overlapping tracks for ' + target);
    segments.push({ start, end, sampler: createAnimationSampler(frames, { easing }) });
  }
  return { chapters, groups: [...groups.values()] };
}

// Hold the first value before the first track, then the previous endpoint in gaps.
// A new segment owns its left edge, including when two intervals touch.
function evaluate(segments, progress) {
  let selected = segments[0];
  for (const segment of segments) {
    if (segment.start > progress) break;
    selected = segment;
  }
  const { start, end, sampler } = selected;
  const local = progress <= start ? 0 : progress >= end ? 1 : (progress - start) / (end - start);
  return sampler.sample(local);
}

function cleanup(actions) {
  const errors = [];
  for (const action of actions) {
    try { action?.(); } catch (error) { errors.push(error); }
  }
  if (errors.length) throw new AggregateError(errors, 'Motion cleanup failed');
}

export function createMotionScene(plan, { source, targets, onChapter, motionPolicy, diagnostics = false }) {
  const { chapters, groups } = compile(plan, targets);
  if (onChapter !== undefined && typeof onChapter !== 'function') throw new TypeError('Invalid chapter listener');
  const stats = diagnostics ? { requests: 0, updates: 0, chapterChanges: 0, reductionReason: null } : null;
  let active, chapter = null, released = false, revision = 0;
  const outputs = [];

  function clearOutputs() {
    cleanup(outputs.splice(0).reverse().map(output => () => output.release?.()));
  }

  function detach() {
    const previous = active;
    active = null;
    revision++;
    if (previous) cleanup([previous.stopProgress, previous.stopPolicy]);
  }

  function release() {
    if (released) return;
    released = true;
    cleanup([detach, clearOutputs]);
  }

  function render(context) {
    if (context !== active || released) return;
    const token = ++revision;
    if (stats) stats.requests++;
    const state = context.policy?.getSnapshot();
    if (revision !== token) return;
    if (stats) stats.reductionReason = state?.reduced && typeof state.reason === 'string' ? state.reason.slice(0, 80) : null;
    if (state?.visible === false) {
      const stop = context.stopProgress;
      context.stopProgress = null;
      stop?.();
      if (state.reduced && token === revision) clearOutputs();
      return;
    }

    if (!context.stopProgress) {
      // Only a live subscription may request a new measurement after resume.
      const notify = () => {
        if (context.notify === notify && context.stopProgress) refreshContext(context);
      };
      context.notify = notify;
      const stop = context.source.subscribe(notify);
      if (typeof stop !== 'function') throw new TypeError('Expected progress cleanup');
      if (revision !== token) { stop(); return; }
      context.stopProgress = stop;
    }
    const raw = context.source.read();
    if (revision !== token) return;
    if (raw === null) {
      clearOutputs();
      return;
    }
    const progress = position(raw);
    const next = (chapters.find(item => progress < item.end) ?? chapters.at(-1)).id;
    if (state?.reduced) {
      clearOutputs();
    } else {
      const values = groups.map(group => evaluate(group.segments, progress));
      if (!outputs.length) {
        for (const group of groups) {
          const output = group.open();
          if (revision !== token) { output?.release?.(); return; }
          if (typeof output?.write !== 'function' || outputs.includes(output) ||
              (output.release !== undefined && typeof output.release !== 'function')) {
            throw new TypeError('Invalid or shared motion output');
          }
          outputs.push(output);
        }
      }
      for (let i = 0; i < values.length; i++) {
        if (revision !== token || context.dirty) return;
        outputs[i].write(values[i]);
      }
    }
    if (revision !== token || context.dirty) return;
    if (stats) stats.updates++;
    if (next !== chapter) {
      chapter = next;
      if (stats) stats.chapterChanges++;
      onChapter?.(next);
    }
  }

  function refreshContext(context) {
    if (active !== context || released) return;
    // A target or chapter callback may synchronously seek again. Finish
    // acquiring the current set of outputs before reading the latest position.
    if (context.rendering) { context.dirty = true; return; }
    context.rendering = true;
    try {
      do {
        context.dirty = false;
        render(context);
      } while (active === context && context.dirty);
    } catch (error) {
      if (active === context) release();
      throw error;
    } finally { context.rendering = false; }
  }

  function setSource(next) {
    if (released) return;
    if (typeof next?.read !== 'function' || typeof next.subscribe !== 'function') throw new TypeError('Invalid source');
    const policy = motionPolicy ?? next.motionPolicy;
    if (policy && (typeof policy.getSnapshot !== 'function' || typeof policy.subscribe !== 'function')) {
      throw new TypeError('Invalid motion policy');
    }
    const context = { source: next, policy };
    try {
      detach();
      if (released || active) return; // Cleanup may itself switch source.
      active = context;
      if (policy) {
        const stop = policy.subscribe(() => {
          if (context === active && context.stopPolicy) refreshContext(context);
        });
        if (typeof stop !== 'function') throw new TypeError('Expected policy cleanup');
        if (active !== context) { stop(); return; }
        context.stopPolicy = stop;
      }
      refreshContext(context);
    } catch (error) {
      if (!active || active === context) release();
      throw error;
    }
  }

  setSource(source);
  return Object.freeze({
    get chapter() { return chapter; },
    setSource,
    refresh() { if (active) refreshContext(active); },
    release,
    getDiagnostics: () => stats && Object.freeze({ ...stats, activeBindings: outputs.length })
  });
}
