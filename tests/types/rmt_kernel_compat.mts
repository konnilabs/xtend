import { createRmtKernelScheduler } from '@ccslabs/xtend-rmt-kernel';
import { createRmtSchedulerHostPort } from '../../xtendrmt/rmt-scheduler-host.js';
import {
  createRmtKernelScheduler as createCompatScheduler,
  type RmtKernelScheduler as CompatScheduler
} from '../../xtendrmt/rmt-kernel-scheduler.js';

const hostPort = createRmtSchedulerHostPort({ preferPostTask: false });
const scheduler = createRmtKernelScheduler({ hostPort });
const compatible: CompatScheduler = scheduler;
const old = createCompatScheduler({
  strict: true,
  panicMonitor: { getSnapshot: () => ({ state: 'idle' }) },
  allowLegacyLanes: true,
  maxDiagnostics: 200,
  observerPort: { onJobEvent: () => undefined }
});
old.schedule({ lane: 'critical_input', endpoint: 'legacy', delay: 3, kind: 'delay', budget: { class: 'old' }, chunking: { maxChunkMs: 4 } }, () => 'legacy');
const signal: AbortSignal | null = compatible.schedule({}, () => 'direct').signal;
void [old, compatible, signal];
