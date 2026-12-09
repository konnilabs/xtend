/** Platform discovery and compatibility defaults live outside the scheduler kernel. */
export function createRmtSchedulerHostPort(options = {}) {
  const target = options.globalTarget || globalThis;
  const injected = options.hostPort && typeof options.hostPort === 'object' ? options.hostPort : {};
  const performanceTarget = target && target.performance;
  const schedulerTarget = target && target.scheduler;
  const bound = (name) => target && typeof target[name] === 'function' ? target[name].bind(target) : null;
  const defaults = {
    now: () => performanceTarget && typeof performanceTarget.now === 'function' ? performanceTarget.now() : Date.now(),
    queueMicrotask: bound('queueMicrotask') || ((callback) => Promise.resolve().then(callback)),
    setTimeout: (callback, delay) => target.setTimeout(callback, delay),
    clearTimeout: (handle) => target.clearTimeout(handle),
    requestAnimationFrame: bound('requestAnimationFrame'),
    cancelAnimationFrame: bound('cancelAnimationFrame'),
    requestIdleCallback: bound('requestIdleCallback'),
    cancelIdleCallback: bound('cancelIdleCallback'),
    postTask: schedulerTarget && typeof schedulerTarget.postTask === 'function' ? schedulerTarget.postTask.bind(schedulerTarget) : null,
    createAbortController: () => typeof target.AbortController === 'function'
      ? new target.AbortController()
      : (typeof AbortController === 'function' ? new AbortController() : null)
  };
  const aliases = {
    setTimeout: 'scheduleTimeout',
    requestAnimationFrame: 'scheduleAnimationFrame',
    requestIdleCallback: 'scheduleIdleCallback'
  };
  const port = { schema: String(injected.schema || 'xtend.rmt.scheduler-host-port.v1') };
  Object.keys(defaults).forEach((name) => {
    const alias = aliases[name];
    const method = typeof injected[name] === 'function' ? injected[name]
      : alias && typeof injected[alias] === 'function' ? injected[alias] : null;
    const value = method ? method.bind(injected) : defaults[name];
    // Absent optional capabilities are omitted, so strict host validation has no sentinel values.
    if (typeof value === 'function') port[name] = value;
  });
  if (options.preferPostTask === false) delete port.postTask;
  return Object.freeze(port);
}
