import type { RmtPerformanceRuntime as LegacyPerformanceRuntime, RmtPerformanceRuntimeOptions } from '@ccslabs/xtend-rmt';
import type { RmtPerformanceRuntime, RmtPerformanceReportingMethod } from '@ccslabs/xtend-rmt/performance-runtime';

/** Tooling consumes an existing service and never starts another observer or scheduler. */
export type RmtPerformanceReporting = Pick<LegacyPerformanceRuntime, RmtPerformanceReportingMethod>;
export type RmtPerformanceMeasurementReadPort = Pick<RmtPerformanceRuntime,
    'runtimeKind' | 'getSnapshot' | 'getEndpointProfile' | 'listEndpointProfiles'
    | 'evaluateBudgets' | 'getBrowserSignalSnapshot' | 'getBackpressureProfile' | 'reportEndpointSample'>;
export declare function createRmtPerformanceReportingFactory(runtime: RmtPerformanceMeasurementReadPort,
    options?: RmtPerformanceRuntimeOptions): RmtPerformanceReporting;
export { createRmtPerformanceReportingFactory as createRmtPerformanceReporting };
