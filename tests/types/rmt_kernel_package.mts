import {
  createRmtKernelScheduler,
  type RmtAbortSignal,
  type RmtSchedulerHostPort,
  type RmtKernelSchedulerSnapshot
} from '@ccslabs/xtend-rmt-kernel';

declare const abstractHost: RmtSchedulerHostPort;
const abstractScheduler = createRmtKernelScheduler({ hostPort: abstractHost, maxDiagnostics: 200 });
const abstractJob = abstractScheduler.schedule({ lane: 'visible', priority: 80 }, (context) => {
  const signal: RmtAbortSignal | null = context.signal;
  return signal?.aborted || false;
});
const result: Promise<boolean> = abstractJob.result;
const snapshot: RmtKernelSchedulerSnapshot = abstractScheduler.snapshot();
const errorCount: number = snapshot.telemetry.observerErrors;
const dropped: number = snapshot.telemetry.diagnosticsDropped;

const nativeScheduler = createRmtKernelScheduler({
  hostPort: {
    now: () => 0,
    queueMicrotask: (callback) => queueMicrotask(callback),
    setTimeout: (callback, delayMs) => setTimeout(callback, delayMs),
    clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    createAbortController: () => new AbortController()
  }
});
const nativeJob = nativeScheduler.schedule({}, (context) => {
  const nativeSignal: AbortSignal | null = context.signal;
  nativeSignal?.addEventListener('abort', () => undefined);
  return 42;
});
const nativeSignal: AbortSignal | null = nativeJob.signal;
const nativeResult: Promise<number> = nativeJob.result;

// @ts-expect-error hostPort is required by the independent package.
createRmtKernelScheduler();
// @ts-expect-error partial hosts are completed by the external helper, not the kernel.
createRmtKernelScheduler({ hostPort: { now: () => 0 } });
// @ts-expect-error legacy monitor objects belong in the compatibility facade.
createRmtKernelScheduler({ hostPort: abstractHost, panicMonitor: {} });
// @ts-expect-error the independent package accepts only canonical lanes.
abstractScheduler.schedule({ lane: 'critical_input' }, () => 0);
// @ts-expect-error strategy aliases belong in the compatibility facade.
abstractScheduler.schedule({ strategy: 'delay' }, () => 0);
// @ts-expect-error no host-global discovery option in the independent kernel.
createRmtKernelScheduler({ hostPort: abstractHost, globalTarget: {} });

void [result, errorCount, dropped, nativeSignal, nativeResult];
