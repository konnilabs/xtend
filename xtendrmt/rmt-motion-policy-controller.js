/** Coordinates injected model and host ports; owns no browser resources directly. */
export function createRmtMotionPolicyController({ model, host, publishDiagnostic } = {}) {
  const listeners = new Set();
  let frame = null, disposed = false;
  function publish() {
    const snapshot = model.getSnapshot();
    for (const listener of listeners) {
      try { listener(snapshot); } catch (_) { /* A consumer cannot interrupt policy delivery. */ }
    }
    try { publishDiagnostic?.(snapshot); } catch (_) { /* Diagnostics are observational. */ }
  }
  function update(event) { if (model.apply(event)) publish(); }
  function schedule() {
    const running = !disposed && model.shouldMonitor();
    if (!running && frame !== null) { host.cancelFrame(frame); frame = null; }
    if (running && frame === null) frame = host.requestFrame(tick);
  }
  function tick() {
    frame = null;
    if (disposed) return;
    update({ type: 'frame', now: host.now() });
    // The host schedules at most one callback; a mode change inside a listener
    // may already have scheduled it.
    schedule();
  }
  function environment() {
    if (disposed) return;
    update({ type: 'environment', ...host.readEnvironment(), now: host.now() });
    schedule();
  }
  const detachEnvironment = host.subscribeEnvironment(environment);
  const detachSignals = host.subscribeSignals(sample => {
    if (!disposed) update({ type: 'signal', ...sample, now: host.now() });
  });
  environment();
  return Object.freeze({
    setMode(mode) {
      if (disposed) return model.getSnapshot();
      if (mode === model.getSnapshot().mode) return model.getSnapshot();
      update({ type: 'mode', mode, now: host.now() }); schedule();
      return model.getSnapshot();
    },
    getSnapshot: model.getSnapshot,
    subscribe(listener) {
      if (typeof listener !== 'function') throw new TypeError('Motion policy subscriber must be a function.');
      if (!disposed) listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (frame !== null) host.cancelFrame(frame);
      frame = null; detachEnvironment(); detachSignals();
      update({ type: 'dispose', now: host.now() }); listeners.clear();
    }
  });
}
