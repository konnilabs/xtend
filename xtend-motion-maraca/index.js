import { createStyleOutput } from '@ccslabs/xtend-animation-engine';
import { createMotionScene } from '@ccslabs/xtend-motion';
import { createScrollSource } from '@ccslabs/xtend-motion/scroll';
import { validateMotionScenePlan } from '@ccslabs/xtend-motion/scene-plan';
import { motionChannel, validateMotionGrants } from './grants.js';

// Separate documents can use the same DOM id and borrow the same scheduler.
let nextInstance = 0;

// The generated composition owns boot, resume, renderer and scheduler. Its facade
// exposes the presentation boundary only after promoting a completed boot.
export function createMaracaMotionHost(factory, ports = {}) {
  if (typeof factory !== 'function') throw new TypeError('Expected the Maraca Plan runtime factory');
  const applications = new WeakMap();
  function createPlanRuntime(options) {
    const runtime = factory(options);
    const lifetime = runtime.getSurfaceBoundary('');
    const application = { options, runtime, lifetime, instance: ++nextInstance, slots: new Set(), ids: new Set() };
    applications.set(lifetime, application);
    lifetime.onInvalidate(() => {
      if (lifetime.disposed) applications.delete(lifetime);
    });
    return runtime;
  }

  function application(facade) {
    const app = applications.get(facade.getSurfaceBoundary(''));
    if (!app || app.lifetime.disposed || app.runtime.snapshot().phase !== 'ready') {
      throw new Error('Expected the booted facade of this Maraca Motion host');
    }
    const { kernelController, root, domRenderer, viewProjectionPort, adoptExisting, rmtxSSRSession } = app.options;
    if (adoptExisting || rmtxSSRSession || app.options.xtensionCompositionPort?.ssrSession) {
      throw new Error('Motion bindings require a client-rendered application');
    }
    if (!root?.id || root.isConnected === false || !kernelController?.enabled ||
        typeof kernelController.scheduler?.schedule !== 'function' ||
        typeof domRenderer?.commit !== 'function' || typeof viewProjectionPort?.resolveSurface !== 'function') {
      throw new Error('Motion requires a connected, named root and the Maraca scheduler, renderer and projection ports');
    }
    return app;
  }

  function mount(facade, spec) {
    return bind(application(facade), ports, spec);
  }

  function mountPlan(facade, document, spec) {
    // Validate the entire untrusted document before consulting any host capability.
    const plan = validateMotionScenePlan(document).scenes.find(scene => scene.id === spec?.id);
    if (!plan) throw new TypeError('Unknown Motion scene');
    const targets = validateMotionGrants(plan, spec.targets);
    const { manualSource, scrollContainer, signal, onChapter } = spec;
    const { id, source } = plan;
    if (source.kind === 'manual') {
      if (scrollContainer !== undefined || typeof manualSource?.read !== 'function' ||
          typeof manualSource.subscribe !== 'function') throw new TypeError('Expected a manual Motion source');
    } else if (manualSource !== undefined || (source.root === 'app' && !scrollContainer)) {
      throw new TypeError('Expected a scroll container for the selected Motion root');
    }
    const app = application(facade);
    if (scrollContainer !== undefined && (scrollContainer?.nodeType !== 1 ||
        !app.options.root.ownerDocument.contains(scrollContainer))) {
      throw new TypeError('Expected a scroll container in the application document');
    }
    return bind(app, ports, { id, plan, source, targets, signal, onChapter }, { manualSource, scrollContainer });
  }
  return Object.freeze({ createPlanRuntime, mount, mountPlan });
}

function bind(app, ports, { id, plan, source, targets, onChapter, signal }, { manualSource, scrollContainer } = {}) {
  const { options, runtime, lifetime, ids, slots } = app;
  const { root, plan: build, kernelController: controller, domRenderer, viewProjectionPort, windowTarget } = options;
  const scheduler = controller.scheduler, rootId = root.id;
  const scope = 'maraca.motion.' + rootId;
  const transitions = build.transitions?.enabled === true;
  const ownership = { mode: 'strict', domains: { visibility: transitions ? 'transition-runtime' : 'descriptor-renderer' } };
  const declared = build.orchestration?.artifact?.surfaces;
  const surfaces = new Set((declared?.length ? declared : build.surfaces || []).map(s => s.id));
  const refs = new Map(), claims = new Set(), outputs = Object.create(null);
  if (typeof id !== 'string' || !id.trim() || ids.has(id)) throw new TypeError('Invalid or already mounted scene id');
  if (onChapter !== undefined && typeof onChapter !== 'function') throw new TypeError('Expected a chapter callback');

  function resolve(surfaceId) {
    if (refs.has(surfaceId)) return refs.get(surfaceId);
    // getSurfaceBoundary alone can create a boundary for an unknown name.
    if (!surfaces.has(surfaceId)) throw new RangeError('Undeclared Motion surface: ' + surfaceId);
    const node = viewProjectionPort.resolveSurface(surfaceId);
    if (!node || !root.contains(node)) throw new Error('Motion surface is outside the committed root');
    const boundary = runtime.getSurfaceBoundary(surfaceId);
    if (boundary.disposed) throw new Error('Motion surface was destroyed');
    const entry = { surfaceId, node, boundary };
    refs.set(surfaceId, entry);
    return entry;
  }

  // Capture the grants before reserving anything. Never accept selectors or
  // raw element handles from a plan. Translation axes share one CSS slot.
  for (const name of new Set(plan.tracks.map(track => track.target))) {
    if (!Object.hasOwn(targets, name)) throw new TypeError('Missing Motion target: ' + name);
    const { surfaceId, property } = targets[name];
    const channel = motionChannel(property, transitions, '/targets/' + name + '/property');
    const ref = resolve(surfaceId);
    const slot = JSON.stringify([surfaceId, channel]);
    if (slots.has(slot) || claims.has(slot)) throw new Error('Motion property already reserved');
    claims.add(slot);
    const grant = Object.freeze({ surfaceId, property });
    outputs[name] = () => openOutput(ref, grant, channel);
  }

  const counters = { jobs: 0, frames: 0, pendingFrames: 0, chapterChanges: 0, updates: 0, cancellations: 0 };
  const jobs = new Set(), removers = [];
  let progress = null, chapter = null, current = null, paused = false, disposed = false;
  const clock = ports.frame ?? {
    requestFrame: fn => windowTarget.requestAnimationFrame(fn),
    cancelFrame: token => windowTarget.cancelAnimationFrame(token)
  };
  const frame = {
    requestFrame(fn) {
      const ticket = { pending: true };
      counters.pendingFrames++;
      try {
        ticket.handle = clock.requestFrame(() => {
          if (!ticket.pending) return;
          ticket.pending = false;
          counters.pendingFrames--;
          counters.frames++;
          fn();
        });
      } catch (error) {
        if (ticket.pending) counters.pendingFrames--;
        throw error;
      }
      return ticket;
    },
    cancelFrame(ticket) {
      if (!ticket.pending) return;
      ticket.pending = false;
      counters.pendingFrames--;
      clock.cancelFrame(ticket.handle);
    }
  };
  let input = manualSource ?? source;
  if (source.kind === 'scroll') {
    if (!['document', 'app'].includes(source.root)) throw new TypeError('Invalid Motion scroll root');
    const container = scrollContainer ?? (source.containerId === undefined ? root : resolve(source.containerId).node);
    input = createScrollSource({ container, root: source.root === 'app' ? root : root.ownerDocument, frame });
  }
  const motionPolicy = options.motionPolicy ?? input.motionPolicy;
  // Initial errors belong to the admission job. A later source or renderer
  // error must also retire the host binding when the portable scene releases.
  function guarded(run, work) {
    try { return work(); } catch (error) {
      if (run?.scene && live(run)) fail(error);
      throw error;
    }
  }

  function connected({ node, surfaceId }) {
    return root.id === rootId && root.isConnected !== false && root.contains(node) &&
      viewProjectionPort.resolveSurface(surfaceId) === node;
  }
  function live(run) {
    return run && run === current && !disposed && !paused &&
      run.tokens.every(([boundary, token]) => boundary.isCurrent(token));
  }
  function blocked() {
    // Panic can precede quarantine. The current scope, not the history of
    // previously affected scopes, determines whether this write is allowed.
    const matches = key => key === rootId || refs.has(key) || key === 'kernel' || key === scope;
    const panic = controller.runtime?.getPanicSnapshot?.() ?? controller.core?.getPanicSnapshot?.();
    if (panic && ['active', 'recovering', 'failed'].includes(panic.state) &&
        (!panic.scope || matches(panic.scope))) return true;
    const quarantine = controller.runtime?.listQuarantinedScopes?.() ?? controller.core?.listQuarantinedScopes?.() ?? [];
    return quarantine.some(matches);
  }
  function authorized(grant) {
    return !blocked() && (!ports.canCommit || ports.canCommit(grant) === true);
  }
  function openOutput(ref, grant, channel) {
    const run = current;
    const target = ref.node;
    const style = target.style;
    guarded(run, () => {
      if (!authorized(grant) || !connected(ref)) throw new Error('Motion write outside the active grant');
      if (style.getPropertyPriority(channel)) throw new Error('Motion requires an unprioritized CSS property');
    });
    let closing = false;
    function write(key, value) {
      if (channel !== key || style.getPropertyPriority(channel) || !authorized(grant) ||
          !connected(ref) || (!closing && !live(run))) {
        if (closing) return;
        throw new Error('Motion write outside the active grant');
      }
      domRenderer.commit({
        operation: 'merge-element', target, ownership,
        descriptor: { type: 'element', tag: target.localName, attributes: { style: { [key]: value } } }
      });
    }
    const output = createStyleOutput({ style: {
      getPropertyValue: key => style.getPropertyValue(key),
      getPropertyPriority: key => style.getPropertyPriority(key),
      setProperty: write, removeProperty: key => write(key, '')
    } }, grant.property);
    return {
      write(value) { guarded(run, () => output.write(value)); },
      release() { closing = true; output.release(); }
    };
  }

  function snapshot() {
    const info = current?.scene?.getDiagnostics();
    return Object.freeze({
      id, rootId, chapter, progress, ...counters, updates: counters.updates + (info?.updates ?? 0),
      pendingJobs: jobs.size, activeBindings: info?.activeBindings ?? 0,
      reductionReason: info?.reductionReason ?? null,
      status: disposed ? 'disposed' : !current ? 'suspended' : current.scene ? 'active' : 'pending'
    });
  }
  function retire() {
    const old = current;
    current = null;
    for (const job of jobs) if (job.cancel('Motion generation retired')) counters.cancellations++;
    jobs.clear();
    if (old?.scene) {
      counters.updates += old.scene.getDiagnostics().updates;
      old.scene.release();
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    try { retire(); } finally {
      for (const remove of removers) remove();
      ids.delete(id);
      for (const slot of claims) slots.delete(slot);
    }
  }
  function fail(error) {
    if (disposed) return;
    dispose();
    ports.onError?.(error);
  }

  function schedule(run, lane, work) {
    const job = scheduler.schedule({
      lane, scope, rootId,
      ...(lane === 'visible' ? { coalesceKey: app.instance + '.' + id } : {})
    }, context => {
      if (!live(run) || context.signal?.aborted) return;
      if (blocked()) throw new Error('Motion scope blocked by the kernel');
      work();
    });
    counters.jobs++;
    jobs.add(job);
    return job.result.catch(error => {
      if (live(run)) { fail(error); throw error; }
    }).finally(() => jobs.delete(job));
  }
  function report(run, next) {
    if (!live(run)) return;
    const notify = () => {
      if (next === chapter) return;
      chapter = next;
      counters.chapterChanges++;
      onChapter?.(next);
    };
    if (onChapter) schedule(run, 'transition', notify).catch(() => {});
    else notify();
  }
  function activate() {
    if (disposed || paused || current || [...refs.values()].some(ref => !ref.boundary.active)) {
      return current?.ready ?? Promise.resolve(snapshot());
    }
    const run = { tokens: [...refs.values()].map(({ boundary }) => [boundary, boundary.capture()]) };
    current = run;
    run.ready = schedule(run, 'visible', () => {
      if (![...refs.values()].every(connected)) throw new Error('Motion target was replaced');
      const positions = {
        read() { return guarded(run, () => (progress = input.read())); },
        subscribe(notify) { return guarded(run, () => input.subscribe(() => guarded(run, notify))); }
      };
      const scene = createMotionScene(plan, { source: positions, targets: outputs, motionPolicy,
        diagnostics: true, onChapter: next => report(run, next) });
      if (live(run)) run.scene = scene;
      else scene.release();
    }).then(snapshot);
    return run.ready;
  }
  function invalidate(reason) {
    if (disposed) return;
    if (lifetime.disposed || reason === 'target-replaced' || reason === 'surface-recreated' ||
        [...refs.values()].some(ref => ref.boundary.disposed)) {
      dispose();
      return;
    }
    retire();
    activate().catch(() => {});
  }

  ids.add(id);
  for (const slot of claims) slots.add(slot);
  try {
    for (const { boundary } of refs.values()) removers.push(boundary.onInvalidate(invalidate));
    if (signal) {
      signal.addEventListener('abort', dispose, { once: true });
      removers.push(() => signal.removeEventListener('abort', dispose));
      if (signal.aborted) dispose();
    }
    const ready = activate();
    return Object.freeze({
      ready, snapshot, dispose,
      suspend() { paused = true; retire(); },
      resume() { paused = false; return activate(); },
      refresh() { if (current?.scene) guarded(current, () => current.scene.refresh()); }
    });
  } catch (error) { dispose(); throw error; }
}
