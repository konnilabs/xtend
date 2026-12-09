# Migrating to the standalone RMT microkernel

Updated: 9 December 2026 · package line 0.9.1 · architecture target XTend 1.0.

The scheduler ships as `@ccslabs/xtend-rmt-kernel`. It owns the queue and generic job contract. Host detection, runtime services, rendering, rich text, performance reports and motion live outside that package. Existing Root/RMT scheduler entries remain compatible facades. Implementation and release qualification are recorded separately; this guide does not authorize publication.

## Compose the direct kernel

The new direct entry requires an explicit host port. The RMT adapter supplies portable timer/microtask/abort capabilities and optional browser optimizations:

```js
import { createRmtKernelScheduler } from '@ccslabs/xtend-rmt-kernel';
import { createRmtSchedulerHostPort } from '@ccslabs/xtend-rmt/scheduler-host';

const scheduler = createRmtKernelScheduler({
  hostPort: createRmtSchedulerHostPort()
});
const handle = scheduler.schedule({ scope: 'editor', lane: 'visible' }, async ({ signal }) => {
  return loadEditorData(signal);
});
const result = await handle;
```

Implement the same typed port for a custom host. The direct kernel detects neither `window` nor `document` and installs no browser listeners. Missing required capabilities surface during composition. Importing a package creates no scheduler instance; the composition root creates one and passes it to the registry, Fabric, Maraca and runtime services.

## Migrate entry points

| Existing entry | Recommended mainline entry | Compatibility |
| --- | --- | --- |
| `@ccslabs/xtend-rmt/kernel-scheduler` | `@ccslabs/xtend-rmt-kernel` plus an explicit host port | The existing entry retains its signature and default-host composition |
| `@ccslabs/xtend/rmt/kernel-scheduler` | The same direct kernel or existing Root facade | Root facade delegates to the same kernel implementation |
| Host detection in the scheduler module | `@ccslabs/xtend-rmt/scheduler-host` or `@ccslabs/xtend/rmt/scheduler-host` | `createRmtSchedulerHostPort()` remains outside the kernel |
| Broad performance factory in the runtime bundle | `@ccslabs/xtend-rmt/performance-runtime` for runtime signals | The existing bundle factory continues composing measurement and reporting |
| Performance reports and baselines | `@ccslabs/xtend-compiler/performance-reporting` | Reporting takes an existing measurement instance; no second observer installation |
| DOM projection through the broad runtime | `@ccslabs/xtend-rmt/dom-renderer` | Existing descriptor entries remain available |
| Rich-text/Markdown projection | `@ccslabs/xtend-rmt/rich-text-adapter` | The application composes the adapter explicitly |
| `@ccslabs/xtend-rmt` or `@ccslabs/xtend/rmt` | Remains the full runtime composition | Not a scheduler-only import; never use it as kernel build input |

The RMT service entries are also available at Root under `@ccslabs/xtend/rmt/...`. The direct kernel is a separate package using the same exact version as its Root/RMT consumers. Update versions, exports and declarations together; do not copy or patch generated files individually.

## Compose rich text explicitly

The generic renderer contains no Markdown or LLM-product projection. Supply the adapter explicitly for rich-text descriptors:

```js
import { createRmtDomRenderer } from '@ccslabs/xtend-rmt/dom-renderer';
import { createRmtRichTextAdapter } from '@ccslabs/xtend-rmt/rich-text-adapter';

const renderer = createRmtDomRenderer({
  richTextAdapter: createRmtRichTextAdapter()
});
```

Without an adapter, a rich-text request fails with `rmt.dom.rich-text.adapter_missing` before DOM mutation. The renderer still owns validated text carriers and the safe commit port; arbitrary caller-supplied templates gain no trust authorization. The existing `dom-descriptor-renderer` remains a compatibility composition with a default adapter.

## Performance measurement and reporting

`createRmtPerformanceRuntime()` from the new service entry provides live signals, budgets, pressure and endpoint measurement. Reports, baseline/trend comparisons, CI summaries, file/export artifacts, harness/automation and persistence belong to the compiler reporting service. `createRmtPerformanceReportingFactory(runtime, options)` or `createRmtPerformanceReporting` receives an existing measurement instance. The old broad runtime factory remains a composition facade. Motion consumes the same read-only signals; extraction installs no additional browser observers.

## Job and diagnostic limits

The six canonical lanes, thenable `RmtJobHandle`, cooperative cancellation, host waits, timeouts, continuations and bounded terminal history remain in effect. An adapter cannot forcibly stop arbitrary synchronous JavaScript. Panic blocking remains a generic job outcome; trust verdicts and safe DOM commits remain runtime-service responsibilities.

`maxDiagnostics` retains at most 200 scheduler diagnostics by default. Accepted values are nonnegative safe integers including `0`, or explicit `Infinity`; invalid values use 200. The limit evicts the oldest diagnostic records. `diagnosticsDropped` and `observerErrors` remain cumulative telemetry. `maxCompletedJobs` independently limits terminal job history; existing handles remain valid after eviction.

## Preserve serialized contracts

The package move changes no renderer, portable, page-manifest, page-response, page-wire or resume schema ID. Legacy contracts remain supported throughout at least 0.9 and 0.10. Removal is possible only in 1.0 or later after documented migration; 0.11 is not an automatic sunset.

New incompatible wire shapes receive new IDs. Do not relabel v1 artifacts as v2. Rebuild the manifest and client together before selecting a new initial-resume shape; old clients retain matching v1 manifests. Historical released hashes remain intact. The [0.9 SSR migration](./ssr-pages.md#attribute-bindings) and [renderer/SSR ADR](../../development/ADR-XTend-0.9-Renderer-SSR-Resume.md) still apply.

## Build and evidence

KernelLab builds from `rmt-kernel/src/` and service sources declared by the local source manifest. `rmt-kernel/dist/` and runtime bundles are outputs; the old scheduler factories are external compatibility sources composing the same kernel. `xt kernel-lab analyze --json` changes no outputs; `xt kernel-lab build --profile clean --write --json` produces synchronized artifacts and `--check` detects drift. Manual bundle patching is not a production build path.

Before cutover, run kernel/host/consumer/service/type/export/artifact gates and the browser/worker/SSR paths actually used. Core-only release evidence binds a clean final commit and identical candidate bytes to pinned Node lanes and all mandatory Core, browser-security, PHP/Laravel and MCP gates. Green local partial checks do not replace that qualification. Authority review, the FirstRelease guard and separate publication authorization remain in force.

[Kernel topography](./rmt-kernel-topography-map.md) · [Mainline contract and WP status](../../development/XTendRMT-Kernel-Mainline-Contract.md) · [0.8 migration](./rmt-kernel-0-8-migration.md)
