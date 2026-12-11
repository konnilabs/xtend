/** Compatibility facade. Scheduling authority lives only in the independent kernel package. */
import {
  RMT_KERNEL_SCHEDULER_SCHEMA,
  RMT_KERNEL_WORK_REQUEST_SCHEMA,
  RMT_KERNEL_JOB_SCHEMA,
  RMT_KERNEL_JOB_EVENT_SCHEMA,
  RMT_SCHEDULER_LANES,
  RMT_SCHEDULER_JOB_STATUSES,
  createRmtKernelScheduler as createKernelScheduler
} from '@ccslabs/xtend-rmt-kernel';
import { createRmtSchedulerHostPort } from './rmt-scheduler-host.js';
import { normalizeRmtSchedulerRequest } from './rmt-scheduler-compat.js';

export {
  RMT_KERNEL_SCHEDULER_SCHEMA,
  RMT_KERNEL_WORK_REQUEST_SCHEMA,
  RMT_KERNEL_JOB_SCHEMA,
  RMT_KERNEL_JOB_EVENT_SCHEMA,
  RMT_SCHEDULER_LANES,
  RMT_SCHEDULER_JOB_STATUSES
};

export function createRmtKernelScheduler(options = {}) {
  const hostPort = createRmtSchedulerHostPort({
    hostPort: options.hostPort || options.host || {},
    globalTarget: options.globalTarget,
    preferPostTask: options.preferPostTask
  });
  const isBlocked = (request) => {
    if (typeof options.isBlocked === 'function') return options.isBlocked(request) === true;
    if (typeof options.isPanicBlocked === 'function') return options.isPanicBlocked(request) === true;
    const monitor = options.panicMonitor;
    if (!monitor || typeof monitor.getSnapshot !== 'function') return false;
    const snapshot = monitor.getSnapshot();
    return Boolean(snapshot && ['active', 'panic', 'quarantined'].includes(snapshot.state));
  };
  const authority = createKernelScheduler({
    hostPort,
    observer: options.observer || options.observerPort || null,
    isBlocked,
    maxCompletedJobs: options.maxCompletedJobs,
    maxDiagnostics: options.maxDiagnostics,
    maxMicrotaskTurns: options.maxMicrotaskTurns
  });
  let disposed = false;
  // strict remains an accepted no-op in the compatibility contract.
  function schedule(request, work) {
    if (disposed) throw new Error('RMT kernel scheduler is disposed.');
    if (typeof work !== 'function') throw new TypeError('scheduler.schedule() requires a work callback.');
    return authority.schedule(normalizeRmtSchedulerRequest(request, options), work);
  }
  function scheduleEndpoint(endpointName, scope, work, request = {}) {
    return schedule({ ...request, endpointName, scope }, work);
  }
  function dispose(reason) {
    disposed = true;
    return authority.dispose(reason);
  }
  return Object.freeze({ ...authority, schedule, scheduleEndpoint, dispose });
}

export default Object.freeze({
  RMT_KERNEL_SCHEDULER_SCHEMA,
  RMT_KERNEL_WORK_REQUEST_SCHEMA,
  RMT_KERNEL_JOB_SCHEMA,
  RMT_KERNEL_JOB_EVENT_SCHEMA,
  RMT_SCHEDULER_LANES,
  RMT_SCHEDULER_JOB_STATUSES,
  createRmtKernelScheduler
});
