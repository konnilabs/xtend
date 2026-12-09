/* modules/rmt-performance-runtime.js */
const __RMT_PERFORMANCE_MODULE__ = {};
(function registerRmtPerformanceRuntimeModule(global) {
    const appModules = global.AppModules || (global.AppModules = {});

    const ENDPOINT_EVENT_CHANNEL = 'rmt.performance.endpoint';
    const BUDGET_EVALUATION_CHANNEL = 'rmt.performance.budget';
    const SNAPSHOT_CHANNEL = 'rmt.performance.snapshot';
    const BROWSER_SIGNAL_CHANNEL = 'rmt.performance.browser_signal';
    const BACKPRESSURE_PROFILE_CHANNEL = 'rmt.performance.backpressure';
    const HISTORY_LIMIT = 160;
    const BROWSER_SIGNAL_HISTORY_LIMIT = 160;
    const PRESSURE_LEVEL_ORDER = Object.freeze([
        'idle',
        'normal',
        'elevated',
        'constrained',
        'critical'
    ]);
    const BROWSER_SIGNAL_ENTRY_TYPES = Object.freeze([
        'longtask',
        'event',
        'first-input',
        'long-animation-frame'
    ]);
    const BACKPRESSURE_PROFILE_MAP = Object.freeze({
        idle: Object.freeze({
            chunkScale: 1,
            followupChunkScale: 1,
            prewarmFootprintRatio: 1,
            prewarmMaxItems: 100000,
            prewarmMaxDomNodes: 250000,
            preferIdle: false,
            delayMultiplier: 1
        }),
        normal: Object.freeze({
            chunkScale: 1,
            followupChunkScale: 1,
            prewarmFootprintRatio: 1,
            prewarmMaxItems: 100000,
            prewarmMaxDomNodes: 250000,
            preferIdle: false,
            delayMultiplier: 1
        }),
        elevated: Object.freeze({
            chunkScale: 0.75,
            followupChunkScale: 0.7,
            prewarmFootprintRatio: 0.7,
            prewarmMaxItems: 320,
            prewarmMaxDomNodes: 12000,
            preferIdle: true,
            delayMultiplier: 1.15
        }),
        constrained: Object.freeze({
            chunkScale: 0.5,
            followupChunkScale: 0.45,
            prewarmFootprintRatio: 0.45,
            prewarmMaxItems: 180,
            prewarmMaxDomNodes: 7200,
            preferIdle: true,
            delayMultiplier: 1.35
        }),
        critical: Object.freeze({
            chunkScale: 0.3,
            followupChunkScale: 0.25,
            prewarmFootprintRatio: 0.25,
            prewarmMaxItems: 96,
            prewarmMaxDomNodes: 3600,
            preferIdle: true,
            delayMultiplier: 1.75
        })
    });
    const MEASUREMENT_PHASES = Object.freeze([
        'cold',
        'warm',
        'retained',
        'unknown'
    ]);
    const BUDGET_PROFILE_MAP = Object.freeze({
        visible_commit: Object.freeze({
            budgetId: 'visible_commit',
            label: 'Visible Commit',
            maxDurationMs: 24,
            maxWaitMs: 48,
            maxTotalMs: 56,
            maxLongTaskMs: 50
        }),
        hydration_followup: Object.freeze({
            budgetId: 'hydration_followup',
            label: 'Hydration Follow-up',
            maxDurationMs: 40,
            maxWaitMs: 160,
            maxTotalMs: 180,
            maxLongTaskMs: 80
        }),
        background_prepare: Object.freeze({
            budgetId: 'background_prepare',
            label: 'Background Prepare',
            maxDurationMs: 90,
            maxWaitMs: 900,
            maxTotalMs: 980,
            maxLongTaskMs: 120
        }),
        idle_maintenance: Object.freeze({
            budgetId: 'idle_maintenance',
            label: 'Idle Maintenance',
            maxDurationMs: 120,
            maxWaitMs: 1600,
            maxTotalMs: 1750,
            maxLongTaskMs: 160
        }),
        critical_input: Object.freeze({
            budgetId: 'critical_input',
            label: 'Critical Input',
            maxDurationMs: 16,
            maxWaitMs: 32,
            maxTotalMs: 36,
            maxLongTaskMs: 32
        }),
        command_turnaround: Object.freeze({
            budgetId: 'command_turnaround',
            label: 'Command Turnaround',
            maxDurationMs: 18,
            maxWaitMs: 28,
            maxTotalMs: 36,
            maxLongTaskMs: 32
        }),
        retained_warm_reuse: Object.freeze({
            budgetId: 'retained_warm_reuse',
            label: 'Retained Warm Reuse',
            maxDurationMs: 12,
            maxWaitMs: 24,
            maxTotalMs: 28,
            maxLongTaskMs: 24
        })
    });
    const ENDPOINT_BUDGET_OVERRIDES = Object.freeze({
        command_turnaround: Object.freeze({
            budgetId: 'command_turnaround'
        }),
        dispatch_command: Object.freeze({
            budgetId: 'command_turnaround'
        }),
        critical_input: Object.freeze({
            budgetId: 'critical_input'
        })
    });

    const ENDPOINT_PROFILE_MAP = Object.freeze({
        visible_commit: Object.freeze({
            endpointName: 'visible_commit',
            endpointGroup: 'visible_commit',
            requestedKind: 'after_paint',
            executionMode: 'scheduled',
            lane: 'visible_commit',
            priority: 84,
            budgetClass: 'visible_commit',
            isVisible: true,
            preferIdle: false,
            userBlocking: false
        }),
        hydration_followup: Object.freeze({
            endpointName: 'hydration_followup',
            endpointGroup: 'hydration_followup',
            requestedKind: 'deferred',
            executionMode: 'scheduled',
            lane: 'hydration_followup',
            priority: 64,
            budgetClass: 'hydration_followup',
            isVisible: true,
            preferIdle: true,
            userBlocking: false
        }),
        background_prepare: Object.freeze({
            endpointName: 'background_prepare',
            endpointGroup: 'background_prepare',
            requestedKind: 'deferred',
            executionMode: 'scheduled',
            lane: 'background_prepare',
            priority: 44,
            budgetClass: 'background_prepare',
            isVisible: false,
            preferIdle: true,
            userBlocking: false
        }),
        idle_maintenance: Object.freeze({
            endpointName: 'idle_maintenance',
            endpointGroup: 'idle_maintenance',
            requestedKind: 'deferred',
            executionMode: 'scheduled',
            lane: 'idle_maintenance',
            priority: 24,
            budgetClass: 'idle_maintenance',
            isVisible: false,
            preferIdle: true,
            userBlocking: false
        }),
        critical_input: Object.freeze({
            endpointName: 'critical_input',
            endpointGroup: 'critical_input',
            requestedKind: 'deferred',
            executionMode: 'scheduled',
            lane: 'critical_input',
            priority: 100,
            budgetClass: 'critical_input',
            isVisible: true,
            preferIdle: false,
            userBlocking: true
        }),
        command_turnaround: Object.freeze({
            endpointName: 'command_turnaround',
            endpointGroup: 'command_turnaround',
            requestedKind: 'deferred',
            executionMode: 'immediate',
            lane: 'critical_input',
            priority: 100,
            budgetClass: 'critical_input',
            isVisible: true,
            preferIdle: false,
            userBlocking: true
        }),
        render: Object.freeze({
            endpointName: 'render',
            endpointGroup: 'template_render',
            requestedKind: 'after_paint',
            executionMode: 'immediate',
            lane: 'visible_commit',
            priority: 86,
            budgetClass: 'visible_commit',
            isVisible: true,
            preferIdle: false,
            userBlocking: false
        }),
        render_template: Object.freeze({
            endpointName: 'render_template',
            endpointGroup: 'template_render',
            requestedKind: 'after_paint',
            executionMode: 'immediate',
            lane: 'visible_commit',
            priority: 86,
            budgetClass: 'visible_commit',
            isVisible: true,
            preferIdle: false,
            userBlocking: false
        }),
        render_prepared: Object.freeze({
            endpointName: 'render_prepared',
            endpointGroup: 'template_render',
            requestedKind: 'after_paint',
            executionMode: 'immediate',
            lane: 'visible_commit',
            priority: 88,
            budgetClass: 'visible_commit',
            isVisible: true,
            preferIdle: false,
            userBlocking: false
        }),
        hydrate: Object.freeze({
            endpointName: 'hydrate',
            endpointGroup: 'template_hydration',
            requestedKind: 'after_paint',
            executionMode: 'immediate',
            lane: 'hydration_followup',
            priority: 68,
            budgetClass: 'hydration_followup',
            isVisible: true,
            preferIdle: false,
            userBlocking: false
        }),
        hydrate_template: Object.freeze({
            endpointName: 'hydrate_template',
            endpointGroup: 'template_hydration',
            requestedKind: 'after_paint',
            executionMode: 'immediate',
            lane: 'hydration_followup',
            priority: 68,
            budgetClass: 'hydration_followup',
            isVisible: true,
            preferIdle: false,
            userBlocking: false
        }),
        hydrate_prepared: Object.freeze({
            endpointName: 'hydrate_prepared',
            endpointGroup: 'template_hydration',
            requestedKind: 'after_paint',
            executionMode: 'immediate',
            lane: 'hydration_followup',
            priority: 70,
            budgetClass: 'hydration_followup',
            isVisible: true,
            preferIdle: false,
            userBlocking: false
        }),
        prerender: Object.freeze({
            endpointName: 'prerender',
            endpointGroup: 'template_prepare',
            requestedKind: 'deferred',
            executionMode: 'immediate',
            lane: 'background_prepare',
            priority: 46,
            budgetClass: 'background_prepare',
            isVisible: false,
            preferIdle: true,
            userBlocking: false
        }),
        prerender_template: Object.freeze({
            endpointName: 'prerender_template',
            endpointGroup: 'template_prepare',
            requestedKind: 'deferred',
            executionMode: 'immediate',
            lane: 'background_prepare',
            priority: 46,
            budgetClass: 'background_prepare',
            isVisible: false,
            preferIdle: true,
            userBlocking: false
        }),
        prerender_prepared: Object.freeze({
            endpointName: 'prerender_prepared',
            endpointGroup: 'template_prepare',
            requestedKind: 'deferred',
            executionMode: 'immediate',
            lane: 'background_prepare',
            priority: 48,
            budgetClass: 'background_prepare',
            isVisible: false,
            preferIdle: true,
            userBlocking: false
        }),
        prepare_document: Object.freeze({
            endpointName: 'prepare_document',
            endpointGroup: 'template_prepare',
            requestedKind: 'deferred',
            executionMode: 'immediate',
            lane: 'background_prepare',
            priority: 44,
            budgetClass: 'background_prepare',
            isVisible: false,
            preferIdle: true,
            userBlocking: false
        }),
        prepare_template: Object.freeze({
            endpointName: 'prepare_template',
            endpointGroup: 'template_prepare',
            requestedKind: 'deferred',
            executionMode: 'immediate',
            lane: 'background_prepare',
            priority: 44,
            budgetClass: 'background_prepare',
            isVisible: false,
            preferIdle: true,
            userBlocking: false
        }),
        load_document: Object.freeze({
            endpointName: 'load_document',
            endpointGroup: 'template_prepare',
            requestedKind: 'deferred',
            executionMode: 'immediate',
            lane: 'background_prepare',
            priority: 40,
            budgetClass: 'background_prepare',
            isVisible: false,
            preferIdle: true,
            userBlocking: false
        }),
        load_rmt_document: Object.freeze({
            endpointName: 'load_rmt_document',
            endpointGroup: 'template_prepare',
            requestedKind: 'deferred',
            executionMode: 'immediate',
            lane: 'background_prepare',
            priority: 40,
            budgetClass: 'background_prepare',
            isVisible: false,
            preferIdle: true,
            userBlocking: false
        }),
        load_template_source: Object.freeze({
            endpointName: 'load_template_source',
            endpointGroup: 'template_prepare',
            requestedKind: 'deferred',
            executionMode: 'immediate',
            lane: 'background_prepare',
            priority: 40,
            budgetClass: 'background_prepare',
            isVisible: false,
            preferIdle: true,
            userBlocking: false
        }),
        register_document: Object.freeze({
            endpointName: 'register_document',
            endpointGroup: 'template_prepare',
            requestedKind: 'deferred',
            executionMode: 'immediate',
            lane: 'background_prepare',
            priority: 40,
            budgetClass: 'background_prepare',
            isVisible: false,
            preferIdle: true,
            userBlocking: false
        }),
        register_template: Object.freeze({
            endpointName: 'register_template',
            endpointGroup: 'template_prepare',
            requestedKind: 'deferred',
            executionMode: 'immediate',
            lane: 'background_prepare',
            priority: 40,
            budgetClass: 'background_prepare',
            isVisible: false,
            preferIdle: true,
            userBlocking: false
        }),
        create_artifact_bundle: Object.freeze({
            endpointName: 'create_artifact_bundle',
            endpointGroup: 'template_prepare',
            requestedKind: 'deferred',
            executionMode: 'immediate',
            lane: 'background_prepare',
            priority: 42,
            budgetClass: 'background_prepare',
            isVisible: false,
            preferIdle: true,
            userBlocking: false
        }),
        register_artifact_bundle: Object.freeze({
            endpointName: 'register_artifact_bundle',
            endpointGroup: 'template_prepare',
            requestedKind: 'deferred',
            executionMode: 'immediate',
            lane: 'background_prepare',
            priority: 42,
            budgetClass: 'background_prepare',
            isVisible: false,
            preferIdle: true,
            userBlocking: false
        }),
        request_prerender: Object.freeze({
            endpointName: 'request_prerender',
            endpointGroup: 'remote_prerender',
            requestedKind: 'deferred',
            executionMode: 'immediate',
            lane: 'background_prepare',
            priority: 46,
            budgetClass: 'background_prepare',
            isVisible: false,
            preferIdle: true,
            userBlocking: false
        }),
        hydrate_response: Object.freeze({
            endpointName: 'hydrate_response',
            endpointGroup: 'template_hydration',
            requestedKind: 'after_paint',
            executionMode: 'immediate',
            lane: 'hydration_followup',
            priority: 68,
            budgetClass: 'hydration_followup',
            isVisible: true,
            preferIdle: false,
            userBlocking: false
        }),
        execute: Object.freeze({
            endpointName: 'execute',
            endpointGroup: 'template_render',
            requestedKind: 'after_paint',
            executionMode: 'immediate',
            lane: 'visible_commit',
            priority: 86,
            budgetClass: 'visible_commit',
            isVisible: true,
            preferIdle: false,
            userBlocking: false
        }),
        execute_template: Object.freeze({
            endpointName: 'execute_template',
            endpointGroup: 'template_render',
            requestedKind: 'after_paint',
            executionMode: 'immediate',
            lane: 'visible_commit',
            priority: 86,
            budgetClass: 'visible_commit',
            isVisible: true,
            preferIdle: false,
            userBlocking: false
        }),
        dispatch_command: Object.freeze({
            endpointName: 'dispatch_command',
            endpointGroup: 'command_turnaround',
            requestedKind: 'deferred',
            executionMode: 'immediate',
            lane: 'critical_input',
            priority: 100,
            budgetClass: 'critical_input',
            isVisible: true,
            preferIdle: false,
            userBlocking: true
        })
    });

    function clampString(value, fallbackValue = '') {
        const safeValue = String(value || '').trim();
        return safeValue || fallbackValue;
    }

    function normalizeMeasurementPhase(value, fallbackValue = 'unknown') {
        const safeValue = String(value || '')
            .trim()
            .toLowerCase();
        if (!safeValue) return fallbackValue;
        if (safeValue === 'retained' || safeValue.includes('retained')) return 'retained';
        if (
            safeValue === 'warm'
            || safeValue.includes('warm')
            || safeValue.includes('reuse')
            || safeValue.includes('visible-switch')
            || safeValue.includes('fast-path')
            || safeValue.includes('ready')
        ) {
            return 'warm';
        }
        if (
            safeValue === 'cold'
            || safeValue.includes('cold')
            || safeValue.includes('materialize')
            || safeValue.includes('initial')
            || safeValue.includes('standard')
            || safeValue.includes('built')
            || safeValue.includes('first-paint')
        ) {
            return 'cold';
        }
        if (safeValue === 'unknown') return 'unknown';
        return fallbackValue;
    }

    function normalizeBudgetId(value, fallbackValue = 'visible_commit') {
        const safeValue = String(value || '')
            .trim()
            .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
            .replace(/[^a-zA-Z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .toLowerCase();
        return safeValue || fallbackValue;
    }

    function cloneSerializable(value, fallbackValue = null) {
        if (value === undefined) return fallbackValue;
        try {
            return JSON.parse(JSON.stringify(value));
        } catch (_error) {
            return fallbackValue;
        }
    }

    function isObjectLike(value) {
        return !!value && typeof value === 'object';
    }

    function resolveMeasurementPhase(sample = {}, options = {}) {
        const sampleMetadata = isObjectLike(sample.metadata) ? sample.metadata : {};
        const optionMetadata = isObjectLike(options.metadata) ? options.metadata : {};
        const candidates = [
            sample.measurementPhase,
            options.measurementPhase,
            sample.cacheState,
            options.cacheState,
            sample.interactionMode,
            options.interactionMode,
            sampleMetadata.measurementPhase,
            optionMetadata.measurementPhase,
            sampleMetadata.cacheState,
            optionMetadata.cacheState,
            sampleMetadata.temperature,
            optionMetadata.temperature,
            sampleMetadata.interactionMode,
            optionMetadata.interactionMode,
            sampleMetadata.source,
            optionMetadata.source,
            sampleMetadata.reason,
            optionMetadata.reason,
            sampleMetadata.renderMode,
            optionMetadata.renderMode
        ];

        for (let index = 0; index < candidates.length; index += 1) {
            const normalized = normalizeMeasurementPhase(candidates[index], '');
            if (normalized) return normalized;
        }

        return normalizeMeasurementPhase(
            options.defaultMeasurementPhase || sample.defaultMeasurementPhase,
            'unknown'
        );
    }

    function normalizeFilterValues(values, normalizeValue) {
        const normalizedValues = new Set();
        const sourceValues = Array.isArray(values)
            ? values
            : (values !== undefined && values !== null ? [values] : []);
        sourceValues.forEach((value) => {
            const normalized = normalizeValue(value, '');
            if (normalized) normalizedValues.add(normalized);
        });
        return normalizedValues;
    }

    function matchesHistoryFilters(entry, options = {}) {
        const measurementPhaseFilter = normalizeFilterValues(
            options.measurementPhases,
            normalizeMeasurementPhase
        );
        if (measurementPhaseFilter.size > 0) {
            const measurementPhase = normalizeMeasurementPhase(entry && entry.measurementPhase, 'unknown');
            if (!measurementPhaseFilter.has(measurementPhase)) return false;
        }

        const renderPackageFilter = normalizeFilterValues(
            options.renderPackageIds,
            clampString
        );
        if (renderPackageFilter.size > 0) {
            const renderPackageId = clampString(entry && entry.renderPackageId, '');
            if (!renderPackageFilter.has(renderPackageId)) return false;
        }

        const rootFilter = normalizeFilterValues(
            options.rootIds,
            clampString
        );
        if (rootFilter.size > 0) {
            const rootId = clampString(entry && entry.rootId, '');
            if (!rootFilter.has(rootId)) return false;
        }

        return true;
    }

    function normalizeEndpointName(value, fallbackValue = 'visible_commit') {
        const safeValue = String(value || '')
            .trim()
            .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
            .replace(/[^a-zA-Z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .toLowerCase();
        if (!safeValue) return fallbackValue;
        switch (safeValue) {
        case 'renderprepared':
            return 'render_prepared';
        case 'rendertemplate':
            return 'render_template';
        case 'hydrateprepared':
            return 'hydrate_prepared';
        case 'hydratetemplate':
            return 'hydrate_template';
        case 'prerenderprepared':
            return 'prerender_prepared';
        case 'prerendertemplate':
            return 'prerender_template';
        case 'preparedocument':
            return 'prepare_document';
        case 'preparetemplate':
            return 'prepare_template';
        case 'loaddocument':
            return 'load_document';
        case 'loadrmtdocument':
            return 'load_rmt_document';
        case 'loadtemplatesource':
            return 'load_template_source';
        case 'registerdocument':
            return 'register_document';
        case 'registertemplate':
            return 'register_template';
        case 'createartifactbundle':
            return 'create_artifact_bundle';
        case 'registerartifactbundle':
            return 'register_artifact_bundle';
        case 'requestprerender':
            return 'request_prerender';
        case 'hydrateresponse':
            return 'hydrate_response';
        case 'executetemplate':
            return 'execute_template';
        case 'dispatchcommand':
            return 'dispatch_command';
        case 'command':
            return 'dispatch_command';
        case 'commit':
            return 'visible_commit';
        case 'followup':
            return 'hydration_followup';
        case 'prepare':
            return 'background_prepare';
        default:
            return ENDPOINT_PROFILE_MAP[safeValue] ? safeValue : fallbackValue;
        }
    }

    function toNonNegativeNumber(value, fallbackValue = 0) {
        return Number.isFinite(value) && value >= 0 ? value : fallbackValue;
    }

    function toFiniteNumber(value, fallbackValue = 0) {
        const numericValue = Number(value);
        return Number.isFinite(numericValue) ? numericValue : fallbackValue;
    }

    function toNonNegativeFiniteNumber(value, fallbackValue = 0) {
        const numericValue = toFiniteNumber(value, fallbackValue);
        return numericValue >= 0 ? numericValue : fallbackValue;
    }

    function normalizePressureLevel(value, fallbackValue = 'normal') {
        const safeValue = String(value || '')
            .trim()
            .toLowerCase();
        if (PRESSURE_LEVEL_ORDER.includes(safeValue)) return safeValue;
        return PRESSURE_LEVEL_ORDER.includes(fallbackValue) ? fallbackValue : 'normal';
    }

    function getPressureLevelRank(value) {
        const pressureLevel = normalizePressureLevel(value, 'normal');
        const pressureIndex = PRESSURE_LEVEL_ORDER.indexOf(pressureLevel);
        return pressureIndex >= 0 ? pressureIndex : PRESSURE_LEVEL_ORDER.indexOf('normal');
    }

    function maxPressureLevel(...levels) {
        return levels.reduce((currentLevel, nextLevel) => (
            getPressureLevelRank(nextLevel) > getPressureLevelRank(currentLevel)
                ? normalizePressureLevel(nextLevel, currentLevel)
                : currentLevel
        ), 'idle');
    }

    function clampRatio(value, fallbackValue = 1) {
        const numericValue = toFiniteNumber(value, fallbackValue);
        if (!Number.isFinite(numericValue)) return fallbackValue;
        return Math.max(0, Math.min(numericValue, 1));
    }

    function summarizeMetricValues(entries = [], fieldName) {
        const values = (Array.isArray(entries) ? entries : [])
            .map((entry) => toNonNegativeFiniteNumber(entry && entry[fieldName], 0))
            .filter((value) => value > 0);
        const total = values.reduce((sum, value) => sum + value, 0);
        return {
            count: values.length,
            avg: values.length > 0 ? total / values.length : 0,
            max: values.length > 0 ? Math.max(...values) : 0
        };
    }

    function getBaseEndpointProfile(endpointName) {
        const safeEndpointName = normalizeEndpointName(endpointName, 'visible_commit');
        const profile = ENDPOINT_PROFILE_MAP[safeEndpointName] || ENDPOINT_PROFILE_MAP.visible_commit;
        return {
            ...profile,
            metadata: cloneSerializable(profile.metadata, {})
        };
    }

    function getBaseBudgetProfile(endpointName, options = {}) {
        const safeEndpointName = normalizeEndpointName(endpointName, 'visible_commit');
        const endpointProfile = getBaseEndpointProfile(safeEndpointName);
        const endpointOverride = cloneSerializable(ENDPOINT_BUDGET_OVERRIDES[safeEndpointName], {});
        const fallbackBudgetId = normalizeBudgetId(
            options.budgetId
            || endpointOverride.budgetId
            || endpointProfile.budgetClass,
            normalizeBudgetId(endpointProfile.budgetClass, 'visible_commit')
        );
        const preset = cloneSerializable(
            BUDGET_PROFILE_MAP[fallbackBudgetId]
            || BUDGET_PROFILE_MAP[normalizeBudgetId(endpointProfile.budgetClass, 'visible_commit')]
            || BUDGET_PROFILE_MAP.visible_commit,
            {}
        );
        return Object.freeze({
            budgetId: fallbackBudgetId,
            label: clampString(options.label || endpointOverride.label || preset.label, fallbackBudgetId),
            endpointName: safeEndpointName,
            endpointGroup: clampString(endpointProfile.endpointGroup, 'visible_commit'),
            budgetClass: clampString(options.budgetClass || endpointProfile.budgetClass, fallbackBudgetId),
            maxDurationMs: toNonNegativeNumber(options.maxDurationMs, toNonNegativeNumber(endpointOverride.maxDurationMs, toNonNegativeNumber(preset.maxDurationMs, 0))),
            maxWaitMs: toNonNegativeNumber(options.maxWaitMs, toNonNegativeNumber(endpointOverride.maxWaitMs, toNonNegativeNumber(preset.maxWaitMs, 0))),
            maxTotalMs: toNonNegativeNumber(options.maxTotalMs, toNonNegativeNumber(endpointOverride.maxTotalMs, toNonNegativeNumber(preset.maxTotalMs, 0))),
            maxLongTaskMs: toNonNegativeNumber(options.maxLongTaskMs, toNonNegativeNumber(endpointOverride.maxLongTaskMs, toNonNegativeNumber(preset.maxLongTaskMs, 0))),
            metadata: {
                ...cloneSerializable(preset.metadata, {}),
                ...cloneSerializable(endpointOverride.metadata, {}),
                ...cloneSerializable(options.metadata, {})
            }
        });
    }

    function evaluateBudgetSample(endpointName, sample = {}, options = {}) {
        const budgetProfile = getBaseBudgetProfile(endpointName, options);
        const durationMs = toNonNegativeNumber(sample.durationMs, 0);
        const waitMs = toNonNegativeNumber(sample.waitMs, 0);
        const totalMs = durationMs + waitMs;
        const longTaskMs = toNonNegativeNumber(sample.longTaskMs, durationMs);
        const violations = [];

        if (budgetProfile.maxDurationMs > 0 && durationMs > budgetProfile.maxDurationMs) {
            violations.push('duration_ms');
        }
        if (budgetProfile.maxWaitMs > 0 && waitMs > budgetProfile.maxWaitMs) {
            violations.push('wait_ms');
        }
        if (budgetProfile.maxTotalMs > 0 && totalMs > budgetProfile.maxTotalMs) {
            violations.push('total_ms');
        }
        if (budgetProfile.maxLongTaskMs > 0 && longTaskMs > budgetProfile.maxLongTaskMs) {
            violations.push('long_task_ms');
        }

        return Object.freeze({
            budgetId: budgetProfile.budgetId,
            label: budgetProfile.label,
            endpointName: normalizeEndpointName(endpointName, 'visible_commit'),
            endpointGroup: clampString(sample.endpointGroup || options.endpointGroup || budgetProfile.endpointGroup, budgetProfile.endpointGroup),
            budgetClass: clampString(options.budgetClass || sample.budgetClass || budgetProfile.budgetClass, budgetProfile.budgetClass),
            measurementPhase: resolveMeasurementPhase(sample, options),
            renderPackageId: clampString(sample.renderPackageId || options.renderPackageId, ''),
            rootId: clampString(sample.rootId || options.rootId, ''),
            durationMs,
            waitMs,
            totalMs,
            longTaskMs,
            withinBudget: violations.length === 0,
            status: violations.length === 0 ? 'within_budget' : 'budget_exceeded',
            violations,
            thresholds: {
                maxDurationMs: budgetProfile.maxDurationMs,
                maxWaitMs: budgetProfile.maxWaitMs,
                maxTotalMs: budgetProfile.maxTotalMs,
                maxLongTaskMs: budgetProfile.maxLongTaskMs
            },
            metadata: cloneSerializable(sample.metadata || options.metadata || budgetProfile.metadata, {})
        });
    }

    appModules.createRmtPerformanceMeasurementRuntime = function createRmtPerformanceMeasurementRuntime(deps = {}) {
        const hostAdapter = deps.hostAdapter && typeof deps.hostAdapter === 'object'
            ? deps.hostAdapter
            : null;
        const rmtCore = deps.rmtCore && typeof deps.rmtCore === 'object'
            ? deps.rmtCore
            : null;
        const publicApi = deps.publicApi && typeof deps.publicApi === 'object'
            ? deps.publicApi
            : null;
        const rmt = deps.rmt
            || (publicApi && typeof publicApi.getRmt === 'function' ? publicApi.getRmt() : null)
            || (rmtCore && typeof rmtCore.getRmt === 'function' ? rmtCore.getRmt() : rmtCore && rmtCore.rmt);
        const schedulerAuthority = deps.scheduler || deps.schedulerAuthority || deps.kernelScheduler
            || (rmt && typeof rmt.getScheduler === 'function' ? rmt.getScheduler() : null)
            || (rmtCore && typeof rmtCore.getScheduler === 'function' ? rmtCore.getScheduler() : null);
        const diagnosticsHub = deps.diagnosticsHub
            || (rmt && typeof rmt.getDiagnosticsHub === 'function' ? rmt.getDiagnosticsHub() : null)
            || (rmtCore && typeof rmtCore.getDiagnosticsHub === 'function' ? rmtCore.getDiagnosticsHub() : null);
        const schedulerDiagnostics = deps.schedulerDiagnostics
            || (rmtCore && typeof rmtCore.getDiagnostics === 'function' ? rmtCore.getDiagnostics() : null)
            || (publicApi && typeof publicApi.getCore === 'function' && publicApi.getCore() && typeof publicApi.getCore().getDiagnostics === 'function'
                ? publicApi.getCore().getDiagnostics()
                : null)
            || (rmt && typeof rmt.getSchedulerDiagnostics === 'function' ? rmt.getSchedulerDiagnostics() : null);
        const now = typeof deps.now === 'function'
            ? deps.now
            : (hostAdapter && typeof hostAdapter.now === 'function'
                ? hostAdapter.now.bind(hostAdapter)
                : (() => Date.now()));
        const runtimeKind = clampString(
            deps.runtimeKind
            || deps.hostKind
            || (hostAdapter && hostAdapter.hostKind)
            || 'generic',
            'generic'
        );
        const endpointHistory = [];
        const endpointStats = Object.create(null);
        const browserSignalTarget = deps.windowTarget
            || (hostAdapter && hostAdapter.windowTarget)
            || (typeof globalThis !== 'undefined' ? globalThis : null);
        const browserSignalHistory = [];
        const browserSignalSubscribers = new Set();
        const browserSignalObserverRecords = [];
        const browserSignalObserverErrors = [];
        let browserSignalCollectionStarted = false;
        let browserSignalFallbackActive = false;
        let browserSignalFrameProbeScheduled = false;
        let browserSignalCapabilities = null;
        let browserSignalLastMemory = null;
        let browserSignalLastInputPending = null;
        function ensureEndpointStats(endpointName) {
            const safeEndpointName = normalizeEndpointName(endpointName, 'visible_commit');
            if (!endpointStats[safeEndpointName]) {
                endpointStats[safeEndpointName] = {
                    endpointName: safeEndpointName,
                    endpointGroup: clampString(getBaseEndpointProfile(safeEndpointName).endpointGroup, 'visible_commit'),
                    totalCount: 0,
                    scheduledCount: 0,
                    syncCount: 0,
                    asyncCount: 0,
                    errorCount: 0,
                    totalDurationMs: 0,
                    totalWaitMs: 0,
                    maxDurationMs: 0,
                    maxWaitMs: 0,
                    lastAt: 0,
                    lastDurationMs: 0,
                    lastWaitMs: 0,
                    lastStatus: 'idle',
                    budgetViolationCount: 0,
                    lastBudgetStatus: 'idle',
                    lastMeasurementPhase: 'unknown',
                    measurementPhaseCounts: {},
                    lastRenderPackageId: '',
                    lastRootId: ''
                };
            }
            return endpointStats[safeEndpointName];
        }

        function buildEndpointStatsSnapshot() {
            return Object.keys(endpointStats)
                .sort((left, right) => left.localeCompare(right))
                .map((endpointName) => {
                    const stats = endpointStats[endpointName];
                    return {
                        endpointName,
                        endpointGroup: stats.endpointGroup,
                        totalCount: stats.totalCount,
                        scheduledCount: stats.scheduledCount,
                        syncCount: stats.syncCount,
                        asyncCount: stats.asyncCount,
                        errorCount: stats.errorCount,
                        avgDurationMs: stats.totalCount > 0 ? stats.totalDurationMs / stats.totalCount : 0,
                        avgWaitMs: stats.totalCount > 0 ? stats.totalWaitMs / stats.totalCount : 0,
                        maxDurationMs: stats.maxDurationMs,
                        maxWaitMs: stats.maxWaitMs,
                        lastAt: stats.lastAt,
                        lastDurationMs: stats.lastDurationMs,
                        lastWaitMs: stats.lastWaitMs,
                        lastStatus: stats.lastStatus,
                        budgetViolationCount: stats.budgetViolationCount,
                        lastBudgetStatus: stats.lastBudgetStatus,
                        lastMeasurementPhase: stats.lastMeasurementPhase,
                        measurementPhaseCounts: cloneSerializable(stats.measurementPhaseCounts, {}),
                        lastRenderPackageId: stats.lastRenderPackageId,
                        lastRootId: stats.lastRootId
                    };
                });
        }

        function resolvePressureLevel() {
            if (schedulerDiagnostics && schedulerDiagnostics.pressureLevel) {
                return normalizePressureLevel(schedulerDiagnostics.pressureLevel, 'normal');
            }
            if (schedulerDiagnostics && typeof schedulerDiagnostics.getPressureLevel === 'function') {
                return normalizePressureLevel(schedulerDiagnostics.getPressureLevel(), 'normal');
            }
            if (schedulerDiagnostics && typeof schedulerDiagnostics.getSnapshot === 'function') {
                return normalizePressureLevel((schedulerDiagnostics.getSnapshot() || {}).pressureLevel, 'normal');
            }
            if (rmt && typeof rmt.getSchedulerDiagnostics === 'function') {
                return normalizePressureLevel((rmt.getSchedulerDiagnostics() || {}).pressureLevel, 'normal');
            }
            return 'normal';
        }

        function getBrowserPerformanceTarget() {
            if (deps.performanceTarget && typeof deps.performanceTarget === 'object') {
                return deps.performanceTarget;
            }
            if (browserSignalTarget && browserSignalTarget.performance) {
                return browserSignalTarget.performance;
            }
            if (typeof globalThis !== 'undefined' && globalThis.performance) {
                return globalThis.performance;
            }
            return null;
        }

        function getBrowserNavigatorTarget() {
            if (deps.navigatorTarget && typeof deps.navigatorTarget === 'object') {
                return deps.navigatorTarget;
            }
            if (browserSignalTarget && browserSignalTarget.navigator) {
                return browserSignalTarget.navigator;
            }
            if (typeof globalThis !== 'undefined' && globalThis.navigator) {
                return globalThis.navigator;
            }
            return null;
        }

        function getPerformanceObserverCtor() {
            if (typeof deps.PerformanceObserverCtor === 'function') return deps.PerformanceObserverCtor;
            if (browserSignalTarget && typeof browserSignalTarget.PerformanceObserver === 'function') {
                return browserSignalTarget.PerformanceObserver;
            }
            if (typeof globalThis !== 'undefined' && typeof globalThis.PerformanceObserver === 'function') {
                return globalThis.PerformanceObserver;
            }
            return null;
        }

        function getSupportedPerformanceEntryTypes(observerCtor) {
            const supportedEntryTypes = observerCtor && Array.isArray(observerCtor.supportedEntryTypes)
                ? observerCtor.supportedEntryTypes
                : [];
            return supportedEntryTypes
                .map((entryType) => String(entryType || '').trim())
                .filter(Boolean);
        }

        function getScheduleAnimationFrame() {
            if (hostAdapter && typeof hostAdapter.scheduleAnimationFrame === 'function') {
                return hostAdapter.scheduleAnimationFrame.bind(hostAdapter);
            }
            if (browserSignalTarget && typeof browserSignalTarget.requestAnimationFrame === 'function') {
                return browserSignalTarget.requestAnimationFrame.bind(browserSignalTarget);
            }
            if (browserSignalTarget && typeof browserSignalTarget.setTimeout === 'function') {
                return (callback) => browserSignalTarget.setTimeout(() => callback(now()), 16);
            }
            if (typeof globalThis !== 'undefined' && typeof globalThis.requestAnimationFrame === 'function') {
                return globalThis.requestAnimationFrame.bind(globalThis);
            }
            if (typeof globalThis !== 'undefined' && typeof globalThis.setTimeout === 'function') {
                return (callback) => globalThis.setTimeout(() => callback(now()), 16);
            }
            return null;
        }

        function normalizeBrowserSignalType(value, fallbackValue = 'fallback') {
            const safeValue = String(value || '')
                .trim()
                .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
                .replace(/[^a-zA-Z0-9]+/g, '_')
                .replace(/^_+|_+$/g, '')
                .toLowerCase();
            switch (safeValue) {
            case 'longtask':
            case 'long_task':
                return 'long_task';
            case 'event':
            case 'event_timing':
                return 'event_timing';
            case 'first_input':
            case 'firstinput':
                return 'first_input';
            case 'long_animation_frame':
            case 'longanimationframe':
                return 'long_animation_frame';
            case 'frame':
            case 'frame_lag':
            case 'raf':
            case 'request_animation_frame':
                return 'frame_lag';
            case 'memory':
            case 'heap':
                return 'memory';
            case 'input_pending':
            case 'is_input_pending':
                return 'input_pending';
            default:
                return fallbackValue;
            }
        }

        function buildBrowserSignalCapabilities() {
            const observerCtor = getPerformanceObserverCtor();
            const supportedEntryTypes = getSupportedPerformanceEntryTypes(observerCtor);
            const performanceTarget = getBrowserPerformanceTarget();
            const navigatorTarget = getBrowserNavigatorTarget();
            const schedulingTarget = navigatorTarget && navigatorTarget.scheduling;
            const scheduleAnimationFrame = getScheduleAnimationFrame();
            const capabilities = {
                performanceObserver: typeof observerCtor === 'function',
                supportedEntryTypes,
                longTask: supportedEntryTypes.includes('longtask'),
                eventTiming: supportedEntryTypes.includes('event'),
                firstInput: supportedEntryTypes.includes('first-input'),
                longAnimationFrame: supportedEntryTypes.includes('long-animation-frame'),
                animationFrame: typeof scheduleAnimationFrame === 'function',
                schedulerIsInputPending: !!(schedulingTarget && typeof schedulingTarget.isInputPending === 'function'),
                performanceMemory: !!(performanceTarget && performanceTarget.memory && typeof performanceTarget.memory === 'object'),
                measureUserAgentSpecificMemory: !!(performanceTarget && typeof performanceTarget.measureUserAgentSpecificMemory === 'function')
            };
            capabilities.anyNativeSignal = capabilities.performanceObserver
                || capabilities.animationFrame
                || capabilities.schedulerIsInputPending
                || capabilities.performanceMemory
                || capabilities.measureUserAgentSpecificMemory;
            capabilities.observerSignal = capabilities.longTask
                || capabilities.eventTiming
                || capabilities.firstInput
                || capabilities.longAnimationFrame;
            return Object.freeze(capabilities);
        }

        function getBrowserSignalCapabilities() {
            if (!browserSignalCapabilities) {
                browserSignalCapabilities = buildBrowserSignalCapabilities();
            }
            return browserSignalCapabilities;
        }

        function rememberBrowserSignalError(entryType, error) {
            browserSignalObserverErrors.push({
                at: now(),
                entryType: clampString(entryType, 'unknown'),
                name: clampString(error && error.name, 'Error'),
                message: clampString(error && error.message, '')
            });
            if (browserSignalObserverErrors.length > 12) {
                browserSignalObserverErrors.splice(0, browserSignalObserverErrors.length - 12);
            }
        }

        function readEntryNumber(entry, fieldName, fallbackValue = 0) {
            return toNonNegativeFiniteNumber(entry && entry[fieldName], fallbackValue);
        }

        function buildMemorySnapshotFromPerformanceMemory(memorySource) {
            if (!memorySource || typeof memorySource !== 'object') return null;
            const usedJSHeapSize = toNonNegativeFiniteNumber(memorySource.usedJSHeapSize, 0);
            const totalJSHeapSize = toNonNegativeFiniteNumber(memorySource.totalJSHeapSize, 0);
            const jsHeapSizeLimit = toNonNegativeFiniteNumber(memorySource.jsHeapSizeLimit, 0);
            const usageRatio = totalJSHeapSize > 0
                ? usedJSHeapSize / totalJSHeapSize
                : (jsHeapSizeLimit > 0 ? usedJSHeapSize / jsHeapSizeLimit : 0);
            return {
                usedJSHeapSize,
                totalJSHeapSize,
                jsHeapSizeLimit,
                usageRatio: clampRatio(usageRatio, 0)
            };
        }

        function recordBrowserSignalSample(sample = {}, options = {}) {
            const signalType = normalizeBrowserSignalType(
                sample.signalType
                || sample.type
                || sample.entryType
                || sample.nativeEntryType,
                'fallback'
            );
            const durationMs = toNonNegativeFiniteNumber(sample.durationMs, 0);
            const inputDelayMs = toNonNegativeFiniteNumber(
                sample.inputDelayMs,
                toNonNegativeFiniteNumber(sample.waitMs, 0)
            );
            const waitMs = toNonNegativeFiniteNumber(sample.waitMs, inputDelayMs);
            const frameIntervalMs = toNonNegativeFiniteNumber(
                sample.frameIntervalMs,
                signalType === 'frame_lag' || signalType === 'long_animation_frame' ? durationMs : 0
            );
            const droppedFrameCount = Number.isFinite(sample.droppedFrameCount)
                ? Math.max(0, Math.trunc(sample.droppedFrameCount))
                : (Math.max(durationMs, frameIntervalMs) > 16.7
                    ? Math.max(0, Math.floor(Math.max(durationMs, frameIntervalMs) / 16.7) - 1)
                    : 0);
            const memory = sample.memory && typeof sample.memory === 'object'
                ? cloneSerializable(sample.memory, null)
                : null;
            const entry = {
                at: toNonNegativeFiniteNumber(sample.at, now()),
                runtimeKind,
                signalType,
                nativeEntryType: clampString(sample.nativeEntryType || sample.entryType, signalType),
                source: clampString(sample.source, 'browser-native'),
                reason: clampString(sample.reason || options.reason, 'sample'),
                durationMs,
                waitMs,
                inputDelayMs,
                frameIntervalMs,
                droppedFrameCount,
                longTask: sample.longTask === true || durationMs >= 50 || frameIntervalMs >= 50,
                inputPending: sample.inputPending === true,
                fallback: sample.fallback === true || options.fallback === true,
                memory,
                metadata: cloneSerializable(sample.metadata || options.metadata, {})
            };

            if (entry.memory) {
                browserSignalLastMemory = cloneSerializable(entry.memory, null);
            }
            if (signalType === 'input_pending') {
                browserSignalLastInputPending = entry.inputPending;
            }

            browserSignalHistory.push(entry);
            if (browserSignalHistory.length > BROWSER_SIGNAL_HISTORY_LIMIT) {
                browserSignalHistory.splice(0, browserSignalHistory.length - BROWSER_SIGNAL_HISTORY_LIMIT);
            }

            const shouldReportToScheduler = entry.durationMs > 0
                || entry.waitMs > 0
                || entry.droppedFrameCount > 0
                || entry.longTask
                || entry.inputPending;
            if (shouldReportToScheduler && rmt && typeof rmt.reportPerformanceSample === 'function') {
                rmt.reportPerformanceSample({
                    source: 'browser-native',
                    sampleType: `native_${entry.signalType}`,
                    endpointName: entry.signalType === 'input_pending' || entry.signalType === 'event_timing' || entry.signalType === 'first_input'
                        ? 'critical_input'
                        : 'background_prepare',
                    endpointGroup: 'browser_native',
                    runtimeKind,
                    lane: entry.signalType === 'input_pending' || entry.signalType === 'event_timing' || entry.signalType === 'first_input'
                        ? 'critical_input'
                        : 'background_prepare',
                    durationMs: Math.max(entry.durationMs, entry.frameIntervalMs),
                    waitMs: entry.waitMs,
                    droppedFrameCount: entry.droppedFrameCount,
                    longTask: entry.longTask
                });
            }

            if (diagnosticsHub && typeof diagnosticsHub.publish === 'function') {
                diagnosticsHub.publish(BROWSER_SIGNAL_CHANNEL, entry, {
                    source: 'rmt-performance-runtime',
                    runtimeKind
                });
                diagnosticsHub.publish(BACKPRESSURE_PROFILE_CHANNEL, buildBackpressureProfile('browser_signal_recorded'), {
                    source: 'rmt-performance-runtime',
                    runtimeKind
                });
                publishSnapshot('browser_signal_recorded');
            }

            const recorded = Object.freeze(cloneSerializable(entry, {}));
            for (const listener of browserSignalSubscribers) {
                try { listener(recorded); } catch (_) { /* Consumers must not interrupt collection. */ }
            }
            return recorded;
        }

        function subscribeBrowserSignals(listener) {
            if (typeof listener !== 'function') throw new TypeError('Browser signal subscriber must be a function.');
            browserSignalSubscribers.add(listener);
            return () => browserSignalSubscribers.delete(listener);
        }

        function recordPerformanceObserverEntry(entry, fallbackEntryType = '') {
            if (!entry || typeof entry !== 'object') return null;
            const nativeEntryType = clampString(entry.entryType || fallbackEntryType, fallbackEntryType || 'performance_entry');
            const signalType = normalizeBrowserSignalType(nativeEntryType, 'fallback');
            const processingStart = toFiniteNumber(entry.processingStart, 0);
            const startTime = toFiniteNumber(entry.startTime, 0);
            const inputDelayMs = processingStart > 0 && startTime >= 0
                ? Math.max(processingStart - startTime, 0)
                : 0;
            return recordBrowserSignalSample({
                signalType,
                nativeEntryType,
                reason: 'performance_observer',
                durationMs: readEntryNumber(entry, 'duration', 0),
                waitMs: inputDelayMs,
                inputDelayMs,
                frameIntervalMs: signalType === 'long_animation_frame'
                    ? readEntryNumber(entry, 'duration', 0)
                    : 0,
                longTask: signalType === 'long_task' || readEntryNumber(entry, 'duration', 0) >= 50,
                metadata: {
                    name: clampString(entry.name, ''),
                    startTime: readEntryNumber(entry, 'startTime', 0),
                    interactionId: toNonNegativeFiniteNumber(entry.interactionId, 0),
                    renderStart: toNonNegativeFiniteNumber(entry.renderStart, 0),
                    styleAndLayoutStart: toNonNegativeFiniteNumber(entry.styleAndLayoutStart, 0)
                }
            });
        }

        function observeBrowserSignalEntryType(entryType, observerCtor) {
            if (!observerCtor) return false;
            let observer = null;
            try {
                observer = new observerCtor((list) => {
                    const entries = list && typeof list.getEntries === 'function'
                        ? list.getEntries()
                        : [];
                    (Array.isArray(entries) ? entries : []).forEach((entry) => {
                        recordPerformanceObserverEntry(entry, entryType);
                    });
                });
            } catch (error) {
                rememberBrowserSignalError(entryType, error);
                return false;
            }

            const observeOptions = {
                type: entryType,
                buffered: true
            };
            if (entryType === 'event') {
                observeOptions.durationThreshold = 16;
            }

            try {
                observer.observe(observeOptions);
                browserSignalObserverRecords.push({
                    entryType,
                    observer
                });
                return true;
            } catch (primaryError) {
                try {
                    observer.observe({ entryTypes: [entryType] });
                    browserSignalObserverRecords.push({
                        entryType,
                        observer
                    });
                    return true;
                } catch (fallbackError) {
                    rememberBrowserSignalError(entryType, fallbackError || primaryError);
                    if (observer && typeof observer.disconnect === 'function') {
                        observer.disconnect();
                    }
                }
            }

            return false;
        }

        function sampleBrowserMemory(reason = 'manual') {
            const performanceTarget = getBrowserPerformanceTarget();
            if (!performanceTarget) return null;
            const memorySnapshot = buildMemorySnapshotFromPerformanceMemory(performanceTarget.memory);
            if (memorySnapshot) {
                recordBrowserSignalSample({
                    signalType: 'memory',
                    nativeEntryType: 'performance.memory',
                    reason,
                    memory: memorySnapshot,
                    metadata: {
                        usageRatio: memorySnapshot.usageRatio
                    }
                });
            }
            if (typeof performanceTarget.measureUserAgentSpecificMemory === 'function') {
                try {
                    const memoryPromise = performanceTarget.measureUserAgentSpecificMemory();
                    if (memoryPromise && typeof memoryPromise.then === 'function') {
                        memoryPromise.then((result) => {
                            const bytes = toNonNegativeFiniteNumber(result && result.bytes, 0);
                            if (bytes > 0) {
                                recordBrowserSignalSample({
                                    signalType: 'memory',
                                    nativeEntryType: 'measureUserAgentSpecificMemory',
                                    reason,
                                    memory: {
                                        bytes,
                                        breakdownCount: Array.isArray(result && result.breakdown) ? result.breakdown.length : 0
                                    }
                                });
                            }
                        }).catch((error) => {
                            rememberBrowserSignalError('measureUserAgentSpecificMemory', error);
                        });
                    }
                } catch (error) {
                    rememberBrowserSignalError('measureUserAgentSpecificMemory', error);
                }
            }
            return memorySnapshot;
        }

        function sampleInputPending(reason = 'manual') {
            const navigatorTarget = getBrowserNavigatorTarget();
            const schedulingTarget = navigatorTarget && navigatorTarget.scheduling;
            if (!schedulingTarget || typeof schedulingTarget.isInputPending !== 'function') return null;
            try {
                const inputPending = schedulingTarget.isInputPending();
                browserSignalLastInputPending = inputPending === true;
                recordBrowserSignalSample({
                    signalType: 'input_pending',
                    nativeEntryType: 'navigator.scheduling.isInputPending',
                    reason,
                    inputPending: inputPending === true,
                    durationMs: inputPending === true ? 16.7 : 0,
                    waitMs: inputPending === true ? 16.7 : 0
                });
                return inputPending === true;
            } catch (error) {
                rememberBrowserSignalError('isInputPending', error);
                return null;
            }
        }

        function sampleFrameLag(reason = 'manual', options = {}) {
            const scheduleAnimationFrame = getScheduleAnimationFrame();
            if (!scheduleAnimationFrame || browserSignalFrameProbeScheduled) return false;
            browserSignalFrameProbeScheduled = true;
            const requestedAt = now();
            try {
                scheduleAnimationFrame((frameTimestamp) => {
                    browserSignalFrameProbeScheduled = false;
                    const observedAt = Number.isFinite(frameTimestamp) ? frameTimestamp : now();
                    const frameRequestMs = Math.max(observedAt - requestedAt, 0);
                    if (frameRequestMs >= 24 || options.recordAllFrames === true) {
                        recordBrowserSignalSample({
                            signalType: 'frame_lag',
                            nativeEntryType: 'requestAnimationFrame',
                            reason,
                            durationMs: frameRequestMs,
                            frameIntervalMs: frameRequestMs,
                            longTask: frameRequestMs >= 50
                        });
                    }
                });
                return true;
            } catch (error) {
                browserSignalFrameProbeScheduled = false;
                rememberBrowserSignalError('requestAnimationFrame', error);
                return false;
            }
        }

        function sampleBrowserNativeState(reason = 'manual', options = {}) {
            sampleBrowserMemory(reason);
            sampleInputPending(reason);
            if (options.probeFrame === true) {
                sampleFrameLag(reason, options);
            }
            return getBrowserSignalSnapshot(reason);
        }

        function startBrowserSignalCollection(options = {}) {
            if (browserSignalCollectionStarted) {
                return getBrowserSignalSnapshot(options.reason || 'browser_signal_collection_started');
            }
            browserSignalCollectionStarted = true;
            browserSignalCapabilities = buildBrowserSignalCapabilities();
            const observerCtor = getPerformanceObserverCtor();
            const supportedEntryTypes = getSupportedPerformanceEntryTypes(observerCtor);
            let observedCount = 0;
            if (observerCtor && supportedEntryTypes.length > 0) {
                BROWSER_SIGNAL_ENTRY_TYPES.forEach((entryType) => {
                    if (!supportedEntryTypes.includes(entryType)) return;
                    if (observeBrowserSignalEntryType(entryType, observerCtor)) {
                        observedCount += 1;
                    }
                });
            }
            browserSignalFallbackActive = observedCount <= 0;
            if (options.sampleInitial !== false) {
                sampleBrowserNativeState(options.reason || 'browser_signal_collection_started', {
                    probeFrame: options.probeFrame === true,
                    recordAllFrames: false
                });
            }
            return getBrowserSignalSnapshot(options.reason || 'browser_signal_collection_started');
        }

        function stopBrowserSignalCollection(reason = 'browser_signal_collection_stopped') {
            browserSignalObserverRecords.splice(0, browserSignalObserverRecords.length).forEach((record) => {
                if (record && record.observer && typeof record.observer.disconnect === 'function') {
                    record.observer.disconnect();
                }
            });
            browserSignalCollectionStarted = false;
            browserSignalFallbackActive = true;
            return getBrowserSignalSnapshot(reason);
        }

        function buildBrowserSignalSummary(sourceHistory = browserSignalHistory) {
            const history = Array.isArray(sourceHistory) ? sourceHistory : [];
            const durationSummary = summarizeMetricValues(history, 'durationMs');
            const waitSummary = summarizeMetricValues(history, 'waitMs');
            const frameSummary = summarizeMetricValues(history, 'frameIntervalMs');
            const inputDelaySummary = summarizeMetricValues(history, 'inputDelayMs');
            const longTaskCount = history.filter((entry) => entry && entry.longTask === true).length;
            const longFrameCount = history.filter((entry) => {
                if (!entry) return false;
                return entry.signalType === 'long_animation_frame'
                    || entry.signalType === 'frame_lag'
                    || toNonNegativeFiniteNumber(entry.frameIntervalMs, 0) >= 34;
            }).length;
            const eventTimingCount = history.filter((entry) => entry && entry.signalType === 'event_timing').length;
            const firstInputCount = history.filter((entry) => entry && entry.signalType === 'first_input').length;
            const inputPendingCount = history.filter((entry) => entry && entry.inputPending === true).length;
            const memorySampleCount = history.filter((entry) => entry && entry.signalType === 'memory').length;
            const maxMemoryUsageRatio = history.reduce((maxValue, entry) => {
                const usageRatio = entry && entry.memory
                    ? toFiniteNumber(entry.memory.usageRatio, 0)
                    : 0;
                return Math.max(maxValue, usageRatio);
            }, 0);
            const lastAt = history.reduce((maxValue, entry) => Math.max(maxValue, toNonNegativeFiniteNumber(entry && entry.at, 0)), 0);
            const summary = {
                sampleCount: history.length,
                longTaskCount,
                longFrameCount,
                eventTimingCount,
                firstInputCount,
                inputPendingCount,
                memorySampleCount,
                avgDurationMs: durationSummary.avg,
                maxDurationMs: durationSummary.max,
                avgWaitMs: waitSummary.avg,
                maxWaitMs: waitSummary.max,
                avgFrameRequestMs: frameSummary.avg,
                maxFrameRequestMs: frameSummary.max,
                avgInputDelayMs: inputDelaySummary.avg,
                maxInputDelayMs: inputDelaySummary.max,
                maxMemoryUsageRatio,
                lastAt
            };
            summary.pressureLevel = resolveBrowserPressureLevelFromSummary(summary);
            return Object.freeze(summary);
        }

        function resolveBrowserPressureLevelFromSummary(summary = {}) {
            const maxLongTaskMs = Math.max(
                toNonNegativeFiniteNumber(summary.maxDurationMs, 0),
                toNonNegativeFiniteNumber(summary.maxFrameRequestMs, 0)
            );
            const maxInputDelayMs = toNonNegativeFiniteNumber(summary.maxInputDelayMs, 0);
            const maxWaitMs = toNonNegativeFiniteNumber(summary.maxWaitMs, 0);
            const longTaskCount = toNonNegativeFiniteNumber(summary.longTaskCount, 0);
            const longFrameCount = toNonNegativeFiniteNumber(summary.longFrameCount, 0);
            const inputPendingCount = toNonNegativeFiniteNumber(summary.inputPendingCount, 0);
            const memoryRatio = toFiniteNumber(summary.maxMemoryUsageRatio, 0);

            if (
                maxLongTaskMs >= 120
                || maxInputDelayMs >= 120
                || maxWaitMs >= 160
                || longTaskCount >= 4
                || longFrameCount >= 3
                || inputPendingCount >= 4
                || memoryRatio >= 0.92
            ) {
                return 'critical';
            }
            if (
                maxLongTaskMs >= 80
                || maxInputDelayMs >= 80
                || maxWaitMs >= 96
                || longTaskCount >= 2
                || longFrameCount >= 2
                || inputPendingCount >= 2
                || memoryRatio >= 0.82
            ) {
                return 'constrained';
            }
            if (
                maxLongTaskMs >= 50
                || maxInputDelayMs >= 24
                || maxWaitMs >= 48
                || longTaskCount >= 1
                || longFrameCount >= 1
                || inputPendingCount >= 1
                || memoryRatio >= 0.72
            ) {
                return 'elevated';
            }
            return 'normal';
        }

        function getBrowserPressureLevel() {
            return normalizePressureLevel(buildBrowserSignalSummary().pressureLevel, 'normal');
        }

        function getCombinedPressureLevel() {
            return maxPressureLevel(resolvePressureLevel(), getBrowserPressureLevel());
        }

        function buildInternalMetricComparison(sourceHistory = endpointHistory) {
            const history = Array.isArray(sourceHistory) ? sourceHistory : [];
            const durationSummary = summarizeMetricValues(history, 'durationMs');
            const waitSummary = summarizeMetricValues(history, 'waitMs');
            return {
                sampleCount: history.length,
                avgDurationMs: durationSummary.avg,
                maxDurationMs: durationSummary.max,
                avgWaitMs: waitSummary.avg,
                maxWaitMs: waitSummary.max,
                longTaskCount: history.filter((entry) => toNonNegativeFiniteNumber(entry && entry.durationMs, 0) >= 50).length,
                pressureLevel: resolvePressureLevel()
            };
        }

        function buildMetricComparison(reason = 'read', sourceHistory = endpointHistory) {
            const browserSummary = buildBrowserSignalSummary();
            const internalSummary = buildInternalMetricComparison(sourceHistory);
            const combinedPressureLevel = maxPressureLevel(internalSummary.pressureLevel, browserSummary.pressureLevel);
            return Object.freeze({
                kind: 'rmt_metric_comparison',
                runtimeKind,
                updatedAt: now(),
                reason: clampString(reason, 'read'),
                internal: internalSummary,
                browserNative: {
                    sampleCount: browserSummary.sampleCount,
                    avgDurationMs: browserSummary.avgDurationMs,
                    maxHangMs: browserSummary.maxDurationMs,
                    avgWaitMs: browserSummary.avgWaitMs,
                    maxWaitMs: browserSummary.maxWaitMs,
                    maxFrameRequestMs: browserSummary.maxFrameRequestMs,
                    maxInputDelayMs: browserSummary.maxInputDelayMs,
                    longTaskCount: browserSummary.longTaskCount,
                    longFrameCount: browserSummary.longFrameCount,
                    inputPendingCount: browserSummary.inputPendingCount,
                    memorySampleCount: browserSummary.memorySampleCount,
                    pressureLevel: browserSummary.pressureLevel
                },
                pressureDelta: getPressureLevelRank(browserSummary.pressureLevel) - getPressureLevelRank(internalSummary.pressureLevel),
                combinedPressureLevel
            });
        }

        function buildBackpressureProfile(reason = 'read') {
            const internalPressureLevel = resolvePressureLevel();
            const browserPressureLevel = getBrowserPressureLevel();
            const pressureLevel = maxPressureLevel(internalPressureLevel, browserPressureLevel);
            const baseProfile = BACKPRESSURE_PROFILE_MAP[pressureLevel] || BACKPRESSURE_PROFILE_MAP.normal;
            const browserSummary = buildBrowserSignalSummary();
            const capabilities = getBrowserSignalCapabilities();
            return Object.freeze({
                kind: 'rmt_backpressure_profile',
                runtimeKind,
                updatedAt: now(),
                reason: clampString(reason, 'read'),
                pressureLevel,
                internalPressureLevel,
                browserPressureLevel,
                fallbackActive: browserSignalFallbackActive || !capabilities.observerSignal,
                chunkScale: baseProfile.chunkScale,
                followupChunkScale: baseProfile.followupChunkScale,
                prewarmFootprintRatio: baseProfile.prewarmFootprintRatio,
                prewarmMaxItems: baseProfile.prewarmMaxItems,
                prewarmMaxDomNodes: baseProfile.prewarmMaxDomNodes,
                preferIdle: baseProfile.preferIdle === true,
                delayMultiplier: baseProfile.delayMultiplier,
                signals: {
                    browserSampleCount: browserSummary.sampleCount,
                    longTaskCount: browserSummary.longTaskCount,
                    longFrameCount: browserSummary.longFrameCount,
                    inputPendingCount: browserSummary.inputPendingCount,
                    maxHangMs: browserSummary.maxDurationMs,
                    maxFrameRequestMs: browserSummary.maxFrameRequestMs,
                    maxInputDelayMs: browserSummary.maxInputDelayMs,
                    maxMemoryUsageRatio: browserSummary.maxMemoryUsageRatio
                }
            });
        }

        function getBrowserSignalSnapshot(reason = 'read') {
            const capabilities = getBrowserSignalCapabilities();
            const fallbackActive = browserSignalFallbackActive || !capabilities.observerSignal;
            const summary = buildBrowserSignalSummary();
            return Object.freeze({
                kind: 'rmt_browser_native_metrics',
                runtimeKind,
                updatedAt: now(),
                reason: clampString(reason, 'read'),
                available: capabilities.anyNativeSignal === true,
                started: browserSignalCollectionStarted === true,
                fallbackActive,
                capabilities: cloneSerializable(capabilities, {}),
                observers: browserSignalObserverRecords.map((record) => ({
                    entryType: clampString(record && record.entryType, 'unknown')
                })),
                observerErrors: browserSignalObserverErrors.map((entry) => cloneSerializable(entry, {})),
                lastMemory: cloneSerializable(browserSignalLastMemory, null),
                lastInputPending: browserSignalLastInputPending,
                pressureLevel: summary.pressureLevel,
                summary,
                history: browserSignalHistory.map((entry) => cloneSerializable(entry, {}))
            });
        }

        function buildBudgetSnapshot(reason = 'read', options = {}) {
            const sourceHistory = (Array.isArray(options.history)
                ? options.history
                : endpointHistory)
                .filter((entry) => matchesHistoryFilters(entry, options));
            const budgetBuckets = Object.create(null);
            const phaseBuckets = Object.create(null);
            const violations = [];

            sourceHistory.forEach((rawEntry) => {
                if (!rawEntry || typeof rawEntry !== 'object') return;
                const entry = rawEntry;
                const evaluation = entry.budgetId && Array.isArray(entry.budgetViolations)
                    ? {
                        budgetId: normalizeBudgetId(entry.budgetId, 'visible_commit'),
                        status: clampString(entry.budgetStatus, 'within_budget'),
                        withinBudget: clampString(entry.budgetStatus, 'within_budget') === 'within_budget',
                        violations: entry.budgetViolations.slice(),
                        durationMs: toNonNegativeNumber(entry.durationMs, 0),
                        waitMs: toNonNegativeNumber(entry.waitMs, 0),
                        totalMs: toNonNegativeNumber(entry.totalMs, toNonNegativeNumber(entry.durationMs, 0) + toNonNegativeNumber(entry.waitMs, 0)),
                        thresholds: cloneSerializable(entry.budgetThresholds, {}),
                        measurementPhase: normalizeMeasurementPhase(entry.measurementPhase, 'unknown'),
                        renderPackageId: clampString(entry.renderPackageId, ''),
                        rootId: clampString(entry.rootId, ''),
                        endpointName: normalizeEndpointName(entry.endpointName, 'visible_commit')
                    }
                    : evaluateBudgetSample(entry.endpointName, entry, {
                        budgetId: entry.budgetId || entry.budgetClass,
                        budgetClass: entry.budgetClass,
                        rootId: entry.rootId,
                        renderPackageId: entry.renderPackageId,
                        endpointGroup: entry.endpointGroup,
                        metadata: entry.metadata
                    });
                const bucketKey = evaluation.budgetId;
                if (!budgetBuckets[bucketKey]) {
                    budgetBuckets[bucketKey] = {
                        budgetId: bucketKey,
                        label: clampString((BUDGET_PROFILE_MAP[bucketKey] || {}).label, bucketKey),
                        totalCount: 0,
                        withinBudgetCount: 0,
                        violationCount: 0,
                        maxDurationMs: 0,
                        maxWaitMs: 0,
                        maxTotalMs: 0,
                        lastStatus: 'within_budget',
                        lastMeasurementPhase: 'unknown',
                        measurementPhaseCounts: {},
                        lastRenderPackageId: '',
                        lastRootId: '',
                        endpointNames: new Set(),
                        renderPackageIds: new Set()
                    };
                }
                const bucket = budgetBuckets[bucketKey];
                bucket.totalCount += 1;
                if (evaluation.withinBudget) bucket.withinBudgetCount += 1;
                else bucket.violationCount += 1;
                bucket.maxDurationMs = Math.max(bucket.maxDurationMs, evaluation.durationMs);
                bucket.maxWaitMs = Math.max(bucket.maxWaitMs, evaluation.waitMs);
                bucket.maxTotalMs = Math.max(bucket.maxTotalMs, evaluation.totalMs);
                bucket.lastStatus = evaluation.status;
                bucket.lastMeasurementPhase = evaluation.measurementPhase;
                bucket.lastRenderPackageId = evaluation.renderPackageId;
                bucket.lastRootId = evaluation.rootId;
                bucket.endpointNames.add(evaluation.endpointName);
                bucket.measurementPhaseCounts[evaluation.measurementPhase] = (bucket.measurementPhaseCounts[evaluation.measurementPhase] || 0) + 1;
                if (evaluation.renderPackageId) {
                    bucket.renderPackageIds.add(evaluation.renderPackageId);
                }
                if (!phaseBuckets[evaluation.measurementPhase]) {
                    phaseBuckets[evaluation.measurementPhase] = {
                        measurementPhase: evaluation.measurementPhase,
                        totalCount: 0,
                        withinBudgetCount: 0,
                        violationCount: 0,
                        maxDurationMs: 0,
                        maxWaitMs: 0,
                        maxTotalMs: 0,
                        lastStatus: 'within_budget',
                        budgetIds: new Set(),
                        renderPackageIds: new Set()
                    };
                }
                const phaseBucket = phaseBuckets[evaluation.measurementPhase];
                phaseBucket.totalCount += 1;
                if (evaluation.withinBudget) phaseBucket.withinBudgetCount += 1;
                else phaseBucket.violationCount += 1;
                phaseBucket.maxDurationMs = Math.max(phaseBucket.maxDurationMs, evaluation.durationMs);
                phaseBucket.maxWaitMs = Math.max(phaseBucket.maxWaitMs, evaluation.waitMs);
                phaseBucket.maxTotalMs = Math.max(phaseBucket.maxTotalMs, evaluation.totalMs);
                phaseBucket.lastStatus = evaluation.status;
                phaseBucket.budgetIds.add(evaluation.budgetId);
                if (evaluation.renderPackageId) {
                    phaseBucket.renderPackageIds.add(evaluation.renderPackageId);
                }
                if (!evaluation.withinBudget) {
                    violations.push({
                        at: toNonNegativeNumber(entry.at, 0),
                        budgetId: evaluation.budgetId,
                        endpointName: evaluation.endpointName,
                        measurementPhase: evaluation.measurementPhase,
                        renderPackageId: evaluation.renderPackageId,
                        rootId: evaluation.rootId,
                        durationMs: evaluation.durationMs,
                        waitMs: evaluation.waitMs,
                        totalMs: evaluation.totalMs,
                        violations: evaluation.violations.slice()
                    });
                }
            });

            const budgets = Object.keys(budgetBuckets)
                .sort((left, right) => left.localeCompare(right))
                .map((budgetId) => {
                    const bucket = budgetBuckets[budgetId];
                    return {
                        budgetId: bucket.budgetId,
                        label: bucket.label,
                        totalCount: bucket.totalCount,
                        withinBudgetCount: bucket.withinBudgetCount,
                        violationCount: bucket.violationCount,
                        maxDurationMs: bucket.maxDurationMs,
                        maxWaitMs: bucket.maxWaitMs,
                        maxTotalMs: bucket.maxTotalMs,
                        lastStatus: bucket.lastStatus,
                        lastMeasurementPhase: bucket.lastMeasurementPhase,
                        measurementPhaseCounts: cloneSerializable(bucket.measurementPhaseCounts, {}),
                        lastRenderPackageId: bucket.lastRenderPackageId,
                        lastRootId: bucket.lastRootId,
                        endpointNames: Array.from(bucket.endpointNames).sort((left, right) => left.localeCompare(right)),
                        renderPackageIds: Array.from(bucket.renderPackageIds).sort((left, right) => left.localeCompare(right))
                    };
                });
            const phases = Object.keys(phaseBuckets)
                .sort((left, right) => {
                    const leftIndex = MEASUREMENT_PHASES.indexOf(left);
                    const rightIndex = MEASUREMENT_PHASES.indexOf(right);
                    if (leftIndex >= 0 && rightIndex >= 0) return leftIndex - rightIndex;
                    if (leftIndex >= 0) return -1;
                    if (rightIndex >= 0) return 1;
                    return left.localeCompare(right);
                })
                .map((measurementPhase) => {
                    const phaseBucket = phaseBuckets[measurementPhase];
                    return {
                        measurementPhase: phaseBucket.measurementPhase,
                        totalCount: phaseBucket.totalCount,
                        withinBudgetCount: phaseBucket.withinBudgetCount,
                        violationCount: phaseBucket.violationCount,
                        maxDurationMs: phaseBucket.maxDurationMs,
                        maxWaitMs: phaseBucket.maxWaitMs,
                        maxTotalMs: phaseBucket.maxTotalMs,
                        lastStatus: phaseBucket.lastStatus,
                        budgetIds: Array.from(phaseBucket.budgetIds).sort((left, right) => left.localeCompare(right)),
                        renderPackageIds: Array.from(phaseBucket.renderPackageIds).sort((left, right) => left.localeCompare(right))
                    };
                });
            const totals = budgets.reduce((acc, bucket) => {
                acc.totalCount += bucket.totalCount;
                acc.withinBudgetCount += bucket.withinBudgetCount;
                acc.violationCount += bucket.violationCount;
                return acc;
            }, {
                totalCount: 0,
                withinBudgetCount: 0,
                violationCount: 0
            });
            const phaseTotals = phases.reduce((acc, phaseBucket) => {
                acc.totalCount += phaseBucket.totalCount;
                acc.withinBudgetCount += phaseBucket.withinBudgetCount;
                acc.violationCount += phaseBucket.violationCount;
                return acc;
            }, {
                totalCount: 0,
                withinBudgetCount: 0,
                violationCount: 0
            });

            return {
                runtimeKind,
                updatedAt: now(),
                reason: clampString(reason, 'read'),
                pressureLevel: getCombinedPressureLevel(),
                totals,
                budgets,
                phaseTotals,
                phases,
                violations: violations
                    .sort((left, right) => left.at - right.at)
                    .slice(Math.max(violations.length - 24, 0))
            };
        }

        function buildSnapshot(reason = 'read') {
            const budgetSnapshot = buildBudgetSnapshot(reason);
            const metricComparison = buildMetricComparison(reason);
            return {
                runtimeKind,
                updatedAt: now(),
                reason: clampString(reason, 'read'),
                pressureLevel: getCombinedPressureLevel(),
                endpoints: buildEndpointStatsSnapshot(),
                history: endpointHistory.map((entry) => cloneSerializable(entry, {})),
                budgets: budgetSnapshot.budgets,
                budgetTotals: budgetSnapshot.totals,
                phaseTotals: budgetSnapshot.phaseTotals,
                phases: budgetSnapshot.phases,
                budgetViolations: budgetSnapshot.violations,
                browserSignals: getBrowserSignalSnapshot(reason),
                metricComparison,
                backpressureProfile: buildBackpressureProfile(reason)
            };
        }

        function publishSnapshot(reason) {
            if (!diagnosticsHub || typeof diagnosticsHub.publish !== 'function') return null;
            const snapshot = buildSnapshot(reason);
            diagnosticsHub.publish(SNAPSHOT_CHANNEL, snapshot, {
                source: 'rmt-performance-runtime',
                runtimeKind
            });
            return snapshot;
        }

        function recordEndpointEvent(plan, sample = {}) {
            const endpointName = normalizeEndpointName(
                sample.endpointName
                || (plan && plan.endpointName)
                || 'visible_commit',
                'visible_commit'
            );
            const entry = {
                at: now(),
                endpointName,
                endpointGroup: clampString(
                    sample.endpointGroup
                    || (plan && plan.endpointGroup)
                    || getBaseEndpointProfile(endpointName).endpointGroup,
                    'visible_commit'
                ),
                runtimeKind,
                rootId: clampString(sample.rootId || (plan && plan.rootId), ''),
                lane: clampString(sample.lane || (plan && plan.lane), 'visible_commit'),
                durationMs: toNonNegativeNumber(sample.durationMs, 0),
                waitMs: toNonNegativeNumber(sample.waitMs, 0),
                scheduled: sample.scheduled === true,
                async: sample.async === true,
                status: clampString(sample.status, 'ok'),
                renderPackageId: clampString(sample.renderPackageId || (plan && plan.renderPackageId), ''),
                metadata: cloneSerializable(sample.metadata || (plan && plan.metadata), {})
            };
            const budgetEvaluation = evaluateBudgetSample(endpointName, entry, {
                budgetId: sample.budgetId || (plan && plan.budgetId),
                budgetClass: sample.budgetClass || (plan && plan.budgetClass),
                measurementPhase: sample.measurementPhase,
                metadata: entry.metadata
            });
            entry.budgetId = budgetEvaluation.budgetId;
            entry.totalMs = budgetEvaluation.totalMs;
            entry.budgetStatus = budgetEvaluation.status;
            entry.budgetViolations = budgetEvaluation.violations.slice();
            entry.budgetThresholds = cloneSerializable(budgetEvaluation.thresholds, {});
            entry.measurementPhase = budgetEvaluation.measurementPhase;

            const stats = ensureEndpointStats(endpointName);
            stats.endpointGroup = entry.endpointGroup;
            stats.totalCount += 1;
            if (entry.scheduled) stats.scheduledCount += 1;
            if (entry.async) stats.asyncCount += 1;
            else stats.syncCount += 1;
            if (entry.status !== 'ok') stats.errorCount += 1;
            stats.totalDurationMs += entry.durationMs;
            stats.totalWaitMs += entry.waitMs;
            stats.maxDurationMs = Math.max(stats.maxDurationMs, entry.durationMs);
            stats.maxWaitMs = Math.max(stats.maxWaitMs, entry.waitMs);
            stats.lastAt = entry.at;
            stats.lastDurationMs = entry.durationMs;
            stats.lastWaitMs = entry.waitMs;
            stats.lastStatus = entry.status;
            if (entry.budgetStatus === 'budget_exceeded') stats.budgetViolationCount += 1;
            stats.lastBudgetStatus = entry.budgetStatus;
            stats.lastMeasurementPhase = entry.measurementPhase;
            stats.measurementPhaseCounts[entry.measurementPhase] = (stats.measurementPhaseCounts[entry.measurementPhase] || 0) + 1;
            stats.lastRenderPackageId = entry.renderPackageId;
            stats.lastRootId = entry.rootId;

            endpointHistory.push(entry);
            if (endpointHistory.length > HISTORY_LIMIT) {
                endpointHistory.splice(0, endpointHistory.length - HISTORY_LIMIT);
            }

            if (rmt && typeof rmt.reportPerformanceSample === 'function') {
                rmt.reportPerformanceSample({
                    source: 'rmt-performance-runtime',
                    sampleType: entry.scheduled ? 'scheduled_endpoint' : 'endpoint',
                    endpointName: entry.endpointName,
                    endpointGroup: entry.endpointGroup,
                    runtimeKind,
                    rootId: entry.rootId,
                    lane: entry.lane,
                    durationMs: entry.durationMs,
                    waitMs: entry.waitMs,
                    droppedFrameCount: entry.durationMs > 16.7
                        ? Math.max(0, Math.floor(entry.durationMs / 16.7) - 1)
                        : 0,
                    longTask: entry.durationMs >= 50,
                    renderPackageId: entry.renderPackageId
                });
            }

            if (diagnosticsHub && typeof diagnosticsHub.publish === 'function') {
                diagnosticsHub.publish(ENDPOINT_EVENT_CHANNEL, entry, {
                    source: 'rmt-performance-runtime',
                    runtimeKind
                });
                diagnosticsHub.publish(BUDGET_EVALUATION_CHANNEL, {
                    ...budgetEvaluation,
                    at: entry.at,
                    runtimeKind,
                    lane: entry.lane,
                    measurementPhase: entry.measurementPhase,
                    scheduled: entry.scheduled,
                    async: entry.async,
                    status: entry.status
                }, {
                    source: 'rmt-performance-runtime',
                    runtimeKind
                });
                publishSnapshot(entry.status === 'ok' ? 'endpoint_recorded' : 'endpoint_error');
            }

            return entry;
        }

        function resolveEndpointPlan(endpointName, options = {}) {
            const baseProfile = getBaseEndpointProfile(endpointName);
            const endpointPlan = isObjectLike(options.endpointPlan) ? options.endpointPlan : {};
            for (const priority of [options.priority, endpointPlan.priority]) {
                if (priority !== undefined && (typeof priority !== 'number' || !Number.isFinite(priority) || priority < 0 || priority > 100)) {
                    throw new TypeError('Performance endpoint priority must be a finite number from 0 to 100.');
                }
            }
            const requestedKind = clampString(
                options.requestedKind || endpointPlan.requestedKind || baseProfile.requestedKind,
                'deferred'
            ) === 'after_paint'
                ? 'after_paint'
                : 'deferred';
            const fallbackExecutionStrategy = requestedKind === 'after_paint'
                ? 'after_paint'
                : ((options.preferIdle !== undefined ? !!options.preferIdle : (endpointPlan.preferIdle !== undefined ? !!endpointPlan.preferIdle : !!baseProfile.preferIdle))
                    ? 'idle'
                    : 'timeout');
            const diagnosticsPolicy = schedulerDiagnostics && typeof schedulerDiagnostics.resolveSchedulingPolicy === 'function'
                ? schedulerDiagnostics.resolveSchedulingPolicy({
                    requestedKind,
                    kind: requestedKind,
                    lane: options.lane || endpointPlan.lane || baseProfile.lane,
                    rootId: options.rootId || endpointPlan.rootId || '',
                    isVisible: Object.prototype.hasOwnProperty.call(options, 'isVisible')
                        ? !!options.isVisible
                        : (Object.prototype.hasOwnProperty.call(endpointPlan, 'isVisible')
                            ? !!endpointPlan.isVisible
                            : baseProfile.isVisible !== false),
                    userBlocking: options.userBlocking === true || endpointPlan.userBlocking === true || baseProfile.userBlocking === true,
                    delay: options.delay,
                    timeout: options.timeout,
                    preferIdle: Object.prototype.hasOwnProperty.call(options, 'preferIdle')
                        ? !!options.preferIdle
                        : (Object.prototype.hasOwnProperty.call(endpointPlan, 'preferIdle')
                            ? !!endpointPlan.preferIdle
                            : !!baseProfile.preferIdle),
                    priority: Number.isFinite(options.priority) ? options.priority : endpointPlan.priority,
                    budgetClass: options.budgetClass || endpointPlan.budgetClass || baseProfile.budgetClass,
                    coalesceKey: options.coalesceKey || endpointPlan.coalesceKey || baseProfile.coalesceKey,
                    deadlineMs: Number.isFinite(options.deadlineMs) ? options.deadlineMs : endpointPlan.deadlineMs
                })
                : null;

            return Object.freeze({
                endpointName: normalizeEndpointName(baseProfile.endpointName, 'visible_commit'),
                endpointGroup: clampString(
                    options.endpointGroup || endpointPlan.endpointGroup || baseProfile.endpointGroup,
                    'visible_commit'
                ),
                requestedKind,
                executionMode: clampString(
                    options.executionMode || endpointPlan.executionMode || baseProfile.executionMode,
                    'scheduled'
                ),
                executionStrategy: clampString(
                    diagnosticsPolicy && diagnosticsPolicy.executionStrategy
                        ? diagnosticsPolicy.executionStrategy
                        : (endpointPlan.executionStrategy || fallbackExecutionStrategy),
                    fallbackExecutionStrategy
                ),
                scope: clampString(options.scope || endpointPlan.scope || baseProfile.endpointName, baseProfile.endpointName),
                rootId: clampString(options.rootId || endpointPlan.rootId, ''),
                renderPackageId: clampString(options.renderPackageId || endpointPlan.renderPackageId, ''),
                lane: clampString(
                    diagnosticsPolicy && diagnosticsPolicy.lane
                        ? diagnosticsPolicy.lane
                        : (options.lane || endpointPlan.lane || baseProfile.lane),
                    baseProfile.lane
                ),
                priority: Number.isFinite(options.priority)
                    ? options.priority
                    : (Number.isFinite(endpointPlan.priority)
                        ? endpointPlan.priority
                        : (diagnosticsPolicy && Number.isFinite(diagnosticsPolicy.priority)
                            // Diagnostics still exposes historical endpoint preset weights.
                            ? (diagnosticsPolicy.priority > 100 ? diagnosticsPolicy.priority / 5 : diagnosticsPolicy.priority)
                            : baseProfile.priority)),
                budgetClass: clampString(
                    options.budgetClass
                    || endpointPlan.budgetClass
                    || (diagnosticsPolicy && diagnosticsPolicy.budgetClass)
                    || baseProfile.budgetClass,
                    baseProfile.budgetClass
                ),
                delayMs: Number.isFinite(options.delay)
                    ? Math.max(options.delay, 0)
                    : (Number.isFinite(endpointPlan.delayMs)
                        ? Math.max(endpointPlan.delayMs, 0)
                        : (diagnosticsPolicy && Number.isFinite(diagnosticsPolicy.delayMs)
                            ? Math.max(diagnosticsPolicy.delayMs, 0)
                            : 0)),
                timeoutMs: Number.isFinite(options.timeout)
                    ? Math.max(options.timeout, 0)
                    : (Number.isFinite(endpointPlan.timeoutMs)
                        ? Math.max(endpointPlan.timeoutMs, 0)
                        : (diagnosticsPolicy && Number.isFinite(diagnosticsPolicy.timeoutMs)
                            ? Math.max(diagnosticsPolicy.timeoutMs, 0)
                            : 220)),
                preferIdle: Object.prototype.hasOwnProperty.call(options, 'preferIdle')
                    ? !!options.preferIdle
                    : (Object.prototype.hasOwnProperty.call(endpointPlan, 'preferIdle')
                        ? !!endpointPlan.preferIdle
                        : !!baseProfile.preferIdle),
                isVisible: Object.prototype.hasOwnProperty.call(options, 'isVisible')
                    ? !!options.isVisible
                    : (Object.prototype.hasOwnProperty.call(endpointPlan, 'isVisible')
                        ? !!endpointPlan.isVisible
                        : baseProfile.isVisible !== false),
                userBlocking: options.userBlocking === true || endpointPlan.userBlocking === true || baseProfile.userBlocking === true,
                pressureLevel: clampString(
                    maxPressureLevel(
                        diagnosticsPolicy && diagnosticsPolicy.pressureLevel
                            ? diagnosticsPolicy.pressureLevel
                            : (schedulerDiagnostics && schedulerDiagnostics.pressureLevel),
                        getBrowserPressureLevel()
                    ),
                    'normal'
                ),
                coalesceKey: clampString(options.coalesceKey || endpointPlan.coalesceKey || baseProfile.coalesceKey, ''),
                deadlineMs: Number.isFinite(options.deadlineMs)
                    ? Math.max(options.deadlineMs, 0)
                    : (Number.isFinite(endpointPlan.deadlineMs)
                        ? Math.max(endpointPlan.deadlineMs, 0)
                        : (diagnosticsPolicy && Number.isFinite(diagnosticsPolicy.deadlineMs)
                            ? Math.max(diagnosticsPolicy.deadlineMs, 0)
                            : 0)),
                metadata: {
                    ...cloneSerializable(baseProfile.metadata, {}),
                    ...cloneSerializable(endpointPlan.metadata, {}),
                    ...cloneSerializable(options.metadata, {})
                }
            });
        }

        function runEndpoint(endpointName, callback, options = {}) {
            const endpointPlan = resolveEndpointPlan(endpointName, options);
            if (typeof callback !== 'function') {
                throw new Error(`RmtPerformanceRuntime.runEndpoint(${endpointPlan.endpointName}) benoetigt einen gueltigen Callback.`);
            }
            const queuedAt = Number.isFinite(options.queuedAt) ? options.queuedAt : null;
            const startedAt = now();
            const waitMs = Number.isFinite(options.waitMs)
                ? Math.max(options.waitMs, 0)
                : (Number.isFinite(queuedAt) ? Math.max(startedAt - queuedAt, 0) : 0);

            try {
                const result = callback(endpointPlan);
                if (result && typeof result.then === 'function') {
                    return result.then((resolvedValue) => {
                        recordEndpointEvent(endpointPlan, {
                            status: 'ok',
                            async: true,
                            scheduled: options.scheduled === true,
                            durationMs: now() - startedAt,
                            waitMs,
                            rootId: options.rootId || endpointPlan.rootId,
                            renderPackageId: options.renderPackageId || endpointPlan.renderPackageId,
                            metadata: options.metadata || endpointPlan.metadata
                        });
                        return resolvedValue;
                    }).catch((error) => {
                        recordEndpointEvent(endpointPlan, {
                            status: 'error',
                            async: true,
                            scheduled: options.scheduled === true,
                            durationMs: now() - startedAt,
                            waitMs,
                            rootId: options.rootId || endpointPlan.rootId,
                            renderPackageId: options.renderPackageId || endpointPlan.renderPackageId,
                            metadata: {
                                ...(cloneSerializable(options.metadata || endpointPlan.metadata, {})),
                                errorName: clampString(error && error.name, 'Error')
                            }
                        });
                        throw error;
                    });
                }

                recordEndpointEvent(endpointPlan, {
                    status: 'ok',
                    async: false,
                    scheduled: options.scheduled === true,
                    durationMs: now() - startedAt,
                    waitMs,
                    rootId: options.rootId || endpointPlan.rootId,
                    renderPackageId: options.renderPackageId || endpointPlan.renderPackageId,
                    metadata: options.metadata || endpointPlan.metadata
                });
                return result;
            } catch (error) {
                recordEndpointEvent(endpointPlan, {
                    status: 'error',
                    async: false,
                    scheduled: options.scheduled === true,
                    durationMs: now() - startedAt,
                    waitMs,
                    rootId: options.rootId || endpointPlan.rootId,
                    renderPackageId: options.renderPackageId || endpointPlan.renderPackageId,
                    metadata: {
                        ...(cloneSerializable(options.metadata || endpointPlan.metadata, {})),
                        errorName: clampString(error && error.name, 'Error')
                    }
                });
                throw error;
            }
        }

        function scheduleEndpoint(endpointName, scope, callback, options = {}) {
            if (!schedulerAuthority || typeof schedulerAuthority.schedule !== 'function') {
                const error = new TypeError('Performance endpoints require an injected scheduler authority.');
                error.code = 'rmt.performance.scheduler_missing';
                throw error;
            }
            if (typeof callback !== 'function') throw new TypeError('Performance endpoint requires a work callback.');
            const safeScope = clampString(scope, normalizeEndpointName(endpointName, 'visible_commit'));
            const endpointPlan = resolveEndpointPlan(endpointName, {
                ...options,
                scope: safeScope
            });
            const queuedAt = now();
            const scheduledCallback = (jobContext = {}) => runEndpoint(endpointPlan.endpointName, () => callback({
                ...jobContext,
                endpointPlan
            }), {
                ...options,
                endpointPlan,
                scope: safeScope,
                scheduled: true,
                queuedAt,
                waitMs: now() - queuedAt,
                rootId: options.rootId || endpointPlan.rootId,
                renderPackageId: options.renderPackageId || endpointPlan.renderPackageId,
                metadata: options.metadata || endpointPlan.metadata
            });

            const scheduleOptions = {
                ...options,
                rootId: options.rootId || endpointPlan.rootId,
                lane: endpointPlan.lane,
                priority: endpointPlan.priority,
                budgetClass: endpointPlan.budgetClass,
                delay: Number.isFinite(options.delay) ? options.delay : endpointPlan.delayMs,
                timeout: Number.isFinite(options.timeout) ? options.timeout : endpointPlan.timeoutMs,
                preferIdle: Object.prototype.hasOwnProperty.call(options, 'preferIdle')
                    ? !!options.preferIdle
                    : endpointPlan.preferIdle,
                coalesceKey: clampString(options.coalesceKey, endpointPlan.coalesceKey),
                deadlineMs: Number.isFinite(options.deadlineMs) ? options.deadlineMs : endpointPlan.deadlineMs,
                isVisible: Object.prototype.hasOwnProperty.call(options, 'isVisible')
                    ? !!options.isVisible
                    : endpointPlan.isVisible,
                userBlocking: options.userBlocking === true || endpointPlan.userBlocking === true
            };

            const lanes = { critical_input: 'user-blocking', visible_commit: 'visible', hydration_followup: 'visible',
                background_prepare: 'background', idle_maintenance: 'idle' };
            return schedulerAuthority.schedule({
                ...scheduleOptions,
                endpointName: endpointPlan.endpointName,
                scope: safeScope,
                lane: lanes[endpointPlan.lane] || endpointPlan.lane,
                strategy: endpointPlan.executionStrategy === 'timeout' ? 'microtask' : endpointPlan.executionStrategy,
                delayMs: scheduleOptions.delay,
                timeoutMs: scheduleOptions.timeout,
                metadata: cloneSerializable(options.metadata || endpointPlan.metadata, {})
            }, scheduledCallback);
        }

        function listEndpointProfiles() {
            return Object.keys(ENDPOINT_PROFILE_MAP)
                .sort((left, right) => left.localeCompare(right))
                .map((endpointName) => cloneSerializable(getBaseEndpointProfile(endpointName), {}));
        }

        function listBudgetProfiles() {
            return Object.keys(BUDGET_PROFILE_MAP)
                .sort((left, right) => left.localeCompare(right))
                .map((budgetId) => cloneSerializable(BUDGET_PROFILE_MAP[budgetId], {}));
        }

        function listMeasurementPhases() {
            return MEASUREMENT_PHASES.slice();
        }

        function getEndpointProfile(endpointName) {
            return cloneSerializable(getBaseEndpointProfile(endpointName), {});
        }

        function resolveBudgetProfile(endpointName, options = {}) {
            return cloneSerializable(getBaseBudgetProfile(endpointName, options), {});
        }

        function evaluateBudget(endpointName, sample = {}, options = {}) {
            return cloneSerializable(evaluateBudgetSample(endpointName, sample, options), {});
        }

        function evaluateBudgets(reasonOrOptions = 'read', maybeOptions = {}) {
            const reason = typeof reasonOrOptions === 'string'
                ? reasonOrOptions
                : 'read';
            const options = isObjectLike(reasonOrOptions)
                ? reasonOrOptions
                : maybeOptions;
            return cloneSerializable(buildBudgetSnapshot(reason, options), {});
        }

        function reportEndpointSample(endpointName, sample = {}, options = {}) {
            const endpointPlan = resolveEndpointPlan(endpointName, options);
            return recordEndpointEvent(endpointPlan, {
                ...sample,
                rootId: sample.rootId || options.rootId || endpointPlan.rootId,
                renderPackageId: sample.renderPackageId || options.renderPackageId || endpointPlan.renderPackageId,
                metadata: sample.metadata || options.metadata || endpointPlan.metadata
            });
        }

        function reset() {
            Object.keys(endpointStats).forEach((endpointName) => {
                delete endpointStats[endpointName];
            });
            endpointHistory.splice(0, endpointHistory.length);
            browserSignalHistory.splice(0, browserSignalHistory.length);
            browserSignalLastMemory = null;
            browserSignalLastInputPending = null;
            publishSnapshot('reset');
            return true;
        }

        if (deps.collectBrowserSignals !== false) {
            startBrowserSignalCollection({
                reason: 'runtime_init',
                sampleInitial: true,
                probeFrame: deps.probeBrowserFrameOnInit === true
            });
        }

        return Object.freeze({
            runtimeKind,
            endpointEventChannel: ENDPOINT_EVENT_CHANNEL,
            budgetEvaluationChannel: BUDGET_EVALUATION_CHANNEL,
            snapshotChannel: SNAPSHOT_CHANNEL,
            browserSignalChannel: BROWSER_SIGNAL_CHANNEL,
            backpressureProfileChannel: BACKPRESSURE_PROFILE_CHANNEL,
            evaluateBudget,
            evaluateBudgets,
            getEndpointProfile,
            getBudgetProfile: resolveBudgetProfile,
            getBackpressureProfile: buildBackpressureProfile,
            getBrowserSignalSnapshot,
            getRmt: () => rmt,
            getSnapshot: buildSnapshot,
            getDiagnosticsHub: () => diagnosticsHub,
            listBudgetProfiles,
            listEndpointProfiles,
            listMeasurementPhases,
            recordBrowserSignalSample,
            subscribeBrowserSignals,
            reportEndpointSample,
            resolveBudgetProfile,
            resolveEndpointPlan,
            reset,
            runEndpoint,
            sampleBrowserNativeState,
            scheduleEndpoint,
            startBrowserSignalCollection,
            stopBrowserSignalCollection
        });
    };
})(__RMT_PERFORMANCE_MODULE__);

export const createRmtPerformanceMeasurementRuntime = __RMT_PERFORMANCE_MODULE__.AppModules.createRmtPerformanceMeasurementRuntime;
