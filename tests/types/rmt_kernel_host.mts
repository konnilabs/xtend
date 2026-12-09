import { createRmtKernelScheduler } from '@ccslabs/xtend-rmt-kernel';
import { createRmtSchedulerHostPort } from '../../xtendrmt/rmt-scheduler-host.js';

const hostPort = createRmtSchedulerHostPort({ preferPostTask: false });
const scheduler = createRmtKernelScheduler({ hostPort });
const nativeSignal: AbortSignal | null = scheduler.schedule({}, () => 1).signal;
void nativeSignal;
