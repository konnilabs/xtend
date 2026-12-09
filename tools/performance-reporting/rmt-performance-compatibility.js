/* modules/rmt-performance-compatibility.js */
// Legacy aggregate entry: one productive service plus optional compiler reporting.
(function registerRmtPerformanceCompatibilityModule(global) {
    const appModules = global.AppModules || (global.AppModules = {});

    appModules.createRmtPerformanceRuntime = function createRmtPerformanceRuntime(deps = {}) {
        const runtime = appModules.createRmtPerformanceMeasurementRuntime(deps);
        let reporting;
        try {
            reporting = appModules.createRmtPerformanceReportingFactory(runtime, deps);
        } catch (error) {
            runtime.stopBrowserSignalCollection('reporting_composition_failed');
            throw error;
        }
        // Historical callers accepted numeric coercion and clamped priorities.
        // Only preset priorities were rescaled from 120..500 to 24..100.
        function legacyOptions(options = {}) {
            const normalized = { ...options };
            if (options.priority !== undefined) {
                const priority = Number(options.priority);
                if (Number.isFinite(priority)) normalized.priority = Math.max(0, Math.min(100, priority));
                else delete normalized.priority;
            }
            if (options.endpointPlan && typeof options.endpointPlan === 'object') {
                normalized.endpointPlan = legacyOptions(options.endpointPlan);
            }
            return normalized;
        }
        return Object.freeze({
            ...runtime,
            ...reporting,
            resolveEndpointPlan: (name, options) => runtime.resolveEndpointPlan(name, legacyOptions(options)),
            runEndpoint: (name, work, options) => runtime.runEndpoint(name, work, legacyOptions(options)),
            reportEndpointSample: (name, sample, options) => runtime.reportEndpointSample(name, sample, legacyOptions(options)),
            scheduleEndpoint: (name, scope, work, options) => runtime.scheduleEndpoint(name, scope, work, legacyOptions(options))
        });
    };
})(__XTENDRMT_GLOBAL__);
