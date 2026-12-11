// Public compatibility composition; application orchestration remains host-free.
import { createRmtOrchestrationController,
  RMT_KERNEL_ORCHESTRATION_CONTROLLER_SCHEMA,
  RMT_KERNEL_ORCHESTRATION_DIAGNOSTIC_SCHEMA
} from './rmt-orchestration-controller.js';
import { createRmtSchedulerHostPort } from './rmt-scheduler-host.js';
import { normalizeRmtSchedulerLane, normalizeRmtSchedulerRequest } from './rmt-scheduler-compat.js';

export { RMT_KERNEL_ORCHESTRATION_CONTROLLER_SCHEMA, RMT_KERNEL_ORCHESTRATION_DIAGNOSTIC_SCHEMA };

export function createRmtKernelOrchestrationController(options = {}) {
  const panicMonitor = options.panicMonitor || options.kernelPanicMonitor;
  const isBlocked = typeof options.isBlocked === 'function' ? options.isBlocked
    : typeof options.isPanicBlocked === 'function' ? options.isPanicBlocked
      : panicMonitor && typeof panicMonitor.getSnapshot === 'function'
        ? () => ['active', 'panic', 'quarantined'].includes((panicMonitor.getSnapshot() || {}).state)
        : undefined;
  return createRmtOrchestrationController({
    ...options,
    schedulerHostPort: createRmtSchedulerHostPort({
      hostPort: options.schedulerHostPort,
      globalTarget: options.windowTarget || options.schedulerTarget,
      preferPostTask: options.preferPostTask
    }),
    schedulerCompatPort: options.schedulerCompatPort || { normalizeRmtSchedulerLane, normalizeRmtSchedulerRequest },
    isBlocked
  });
}

export default Object.freeze({ RMT_KERNEL_ORCHESTRATION_CONTROLLER_SCHEMA,
  RMT_KERNEL_ORCHESTRATION_DIAGNOSTIC_SCHEMA, createRmtKernelOrchestrationController });
