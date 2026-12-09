import { createRmtPerformanceRuntime } from '@ccslabs/xtend/rmt/performance-runtime';
import { createRmtPerformanceRuntime as createScopedRuntime } from '@ccslabs/xtend-rmt/performance-runtime';
import { createRmtPerformanceReporting } from '@ccslabs/xtend-compiler/performance-reporting';
import type { RmtKernelScheduler, RmtJobHandle } from '../../xtendrmt/rmt-kernel-scheduler.js';

declare const scheduler: RmtKernelScheduler;
const runtime = createRmtPerformanceRuntime({ scheduler, collectBrowserSignals: false });
const scoped = createScopedRuntime({ scheduler, now: () => 1 });
const handle: RmtJobHandle<number> = runtime.scheduleEndpoint('visible_commit', 'consumer', context => {
    context.shouldYield();
    return 42;
});
const report = createRmtPerformanceReporting(runtime).exportRunReport();
// @ts-expect-error Reporting does not ship in the productive measurement entry.
runtime.exportRunReport();
// @ts-expect-error Harness automation is compiler tooling.
scoped.runAutomationHarness([], () => null);
void handle; void report;
