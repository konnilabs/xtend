/* modules/rmt-scheduler-compat.js */
const __RMT_SCHEDULER_COMPAT_MODULE__ = {};
(function registerRmtSchedulerCompatModule(global) {
  const appModules = global.AppModules || (global.AppModules = {});
/** Migration-only work-request normalization. The kernel accepts canonical requests. */
const LEGACY_LANES = Object.freeze({
  critical_input: 'user-blocking',
  visible_commit: 'visible',
  hydration_followup: 'visible',
  background_prepare: 'background',
  idle_maintenance: 'idle'
});
const LANES = Object.freeze(['user-blocking', 'visible', 'transition', 'idle', 'background', 'diagnostics']);
const PRIORITIES = Object.freeze({ 'user-blocking': 100, visible: 80, transition: 65, idle: 35, background: 25, diagnostics: 20 });
const CHUNKS = Object.freeze({ 'user-blocking': 8, visible: 12, transition: 16, idle: 24, background: 32, diagnostics: 16 });
const text = (value, fallback = '') => String(value == null ? '' : value).trim() || fallback;
const finite = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const nonNegative = (value, fallback = 0) => Math.max(0, finite(value, fallback));

function isLegacyRmtSchedulerLane(value) {
  return Object.prototype.hasOwnProperty.call(LEGACY_LANES, text(value));
}

function normalizeRmtSchedulerLane(value, options = {}) {
  const requested = text(value);
  if (LANES.includes(requested)) return requested;
  if (options.allowLegacy === true && isLegacyRmtSchedulerLane(requested)) return LEGACY_LANES[requested];
  return LANES.includes(options.fallback) ? options.fallback : 'visible';
}

function normalizeRmtSchedulerRequest(input = {}, options = {}) {
  const lane = normalizeRmtSchedulerLane(input.lane, { allowLegacy: options.allowLegacyLanes === true });
  const requestedStrategy = text(input.strategy || input.kind, 'microtask');
  const defaultPriority = Number.isFinite(options.defaultPriority) ? options.defaultPriority : PRIORITIES[lane];
  return {
    id: text(input.id),
    endpointName: text(input.endpointName || input.endpoint, 'rmt.scheduler.work'),
    scope: text(input.scope, 'rmt.scheduler'),
    rootId: text(input.rootId),
    lane,
    priority: Math.max(0, Math.min(100, finite(input.priority, defaultPriority))),
    deadlineMs: nonNegative(input.deadlineMs),
    timeoutMs: nonNegative(input.timeoutMs),
    delayMs: nonNegative(input.delayMs != null ? input.delayMs : input.delay),
    budgetClass: text(input.budgetClass || (input.budget && input.budget.class), lane),
    maxChunkMs: nonNegative(input.maxChunkMs || (input.chunking && input.chunking.maxChunkMs), CHUNKS[lane]),
    coalesceKey: text(input.coalesceKey),
    strategy: ['microtask', 'after_paint', 'idle'].includes(requestedStrategy) ? requestedStrategy : 'microtask',
    metadata: input.metadata
  };
}

  appModules.isLegacyRmtSchedulerLane = isLegacyRmtSchedulerLane;
  appModules.normalizeRmtSchedulerLane = normalizeRmtSchedulerLane;
  appModules.normalizeRmtSchedulerRequest = normalizeRmtSchedulerRequest;
})(__RMT_SCHEDULER_COMPAT_MODULE__);

export const isLegacyRmtSchedulerLane = __RMT_SCHEDULER_COMPAT_MODULE__.AppModules.isLegacyRmtSchedulerLane;
export const normalizeRmtSchedulerLane = __RMT_SCHEDULER_COMPAT_MODULE__.AppModules.normalizeRmtSchedulerLane;
export const normalizeRmtSchedulerRequest = __RMT_SCHEDULER_COMPAT_MODULE__.AppModules.normalizeRmtSchedulerRequest;
