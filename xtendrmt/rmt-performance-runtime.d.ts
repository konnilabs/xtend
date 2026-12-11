import type {
    RmtPerformanceRuntime as LegacyPerformanceRuntime,
    RmtPerformanceRuntimeOptions as LegacyPerformanceRuntimeOptions
} from './rmt-core.js';
import type { RmtKernelScheduler, RmtJobHandle, RmtJobContext } from './rmt-kernel-scheduler.js';

export type RmtPerformanceReportingMethod =
    | 'exportRunReport' | 'compareRunReports' | 'createRunBaseline' | 'createTrendSeries'
    | 'compareRunReportToBaseline' | 'createHarnessOutput' | 'createBatchSeries'
    | 'createNightlyTrendlines' | 'createCiSummary' | 'createFileArtifact'
    | 'publishArtifactToTarget' | 'publishBatchToTarget' | 'writeArtifact'
    | 'writeBatchArtifacts' | 'writeCiSummary' | 'persistHarnessOutput'
    | 'exportPersistedHistory' | 'listPersistedHarnessOutputs' | 'clearPersistedHistory'
    | 'getHistoryStorageStatus' | 'runBatchHarness' | 'runAutomationHarness';

/** Live measurement service. Reporting and harnesses are supplied by compiler tooling. */
export interface RmtPerformanceRuntime extends Omit<LegacyPerformanceRuntime, RmtPerformanceReportingMethod | 'scheduleEndpoint'> {
    /** Returns the scheduler authority's original handle; never executes without one. */
    scheduleEndpoint<T>(endpointName: string, scope: string,
        callback: (context: RmtJobContext & { endpointPlan: ReturnType<LegacyPerformanceRuntime['resolveEndpointPlan']> }) => T | Promise<T>,
        options?: Record<string, unknown>): RmtJobHandle<T>;
}
export interface RmtPerformanceRuntimeOptions extends Omit<LegacyPerformanceRuntimeOptions,
    'historyStorage' | 'harnessOutputHistoryLimit' | 'harnessOutputStorageKey'
    | 'performanceHarnessOutputStorageKey' | 'artifactWriter' | 'externalExportTarget' | 'exportTarget'> {
    scheduler?: Pick<RmtKernelScheduler, 'schedule'>;
    schedulerAuthority?: Pick<RmtKernelScheduler, 'schedule'>;
    kernelScheduler?: Pick<RmtKernelScheduler, 'schedule'>;
}
export declare function createRmtPerformanceMeasurementRuntime(options?: RmtPerformanceRuntimeOptions): RmtPerformanceRuntime;
export { createRmtPerformanceMeasurementRuntime as createRmtPerformanceRuntime };
export default createRmtPerformanceMeasurementRuntime;
