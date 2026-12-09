# RMT Kernel Topography Map

Updated: 2026-12-09 · mainline architecture for XTend 1.0, package line 0.9.1.

This map separates the standalone scheduler kernel, runtime services and host/product composition. The microkernel is `@ccslabs/xtend-rmt-kernel`; its canonical sources live in `rmt-kernel/src/` and its outputs in `rmt-kernel/dist/`. `xtendrmt/rmt-kernel-scheduler.js` is a compatibility facade. The complete `rmt-runtime.esm.js`, `rmt-core.esm.js` and `rmt-runtime.browser.js` bundles are runtime outputs, not kernel build inputs.

The local `xtendrmt/kernel/rmt-kernel-sources.json` and its declared independent sources are the source of truth. KernelLab is the source assembler and mandatory architecture/MVC gate. `xt kernel-lab analyze --json` changes no outputs; `xt kernel-lab build --profile clean --write --json` creates synchronized outputs and `--check` detects drift. Manual bundle patching is not a production build path. [ADR RMT-KERNEL-009](../../development/ADR-RMT-KERNEL-009-Scheduler-Only-Mainline.md) replaces the historical external-upstream/patch rule.

The package move does not authorize release. [Mainline migration](./rmt-kernel-mainline-migration.md) describes new and retained exports; the [mainline contract](../../development/XTendRMT-Kernel-Mainline-Contract.md) separates implementation, workpackage status and pending qualification.

## Three required layers

| Layer | Ownership and entry | Boundary |
| --- | --- | --- |
| Scheduler kernel | `@ccslabs/xtend-rmt-kernel`; queue, priority, job/handle lifecycle, yield, cancellation, timeout, coalescing and bounded scheduler diagnostics | No runtime-service, DOM, template, rich-text, motion, performance-reporting, prewarm, worker, SSR or product dependency |
| Runtime services | RMT state, actions/commands, resources, templates, trust/panic/recovery, performance measurement, renderer, rich text, motion and surface lifecycle | Explicit ports; the kernel receives generic jobs and signals, not application models |
| Host/product composition | `scheduler-host`, browser/detached/worker/SSR, registry, Fabric, Maraca, Page Client and app shell | Exactly one injected scheduler instance; no second queue or additional unchecked commit path |

## Purpose

The map answers three questions:

- Which surfaces belong to the scheduler and which to runtime services?
- Which of them are currently used directly by the XTend stack?
- Which underused surfaces could improve Maraca, Fabric, App Runtime and Surface Manager?

Generated product bundles and build copies are excluded from the adoption assessment. They prove artifact parity, but not separate framework integration.

Module count, order, targets, exports, and hashes are derived from the source manifest. There is no separately maintained historical module count. Every entry declares exactly one MVC role (`shared`, `model`, `view`, `controller`, `adapter`, or `composition`), its ports, adapter direction, capabilities, and ownership domains. Illegal layer edges, cycles, duplicate providers, competing owners, and undeclared capabilities block a release build.

## Canonical Source Topology and Service Inventory

| Module / layer | Primary factory | Function surface |
| --- | --- | --- |
| `rmt-kernel/src/scheduler.js` → `rmt-kernel/dist/scheduler.js` (kernel) | `createRmtKernelScheduler` | Host-neutral queue and job contract through an explicitly supplied host port |
| `rmt-scheduler-host.js` (host adapter) | `createRmtSchedulerHostPort` | Portable host defaults and optional browser scheduler capabilities outside the kernel |
| `rmt-engine.js`, `rmt-engine-controller.js`, `rmt-engine-host-adapter.js` | `createRmtEngine` | Root, resource, command and binding services that delegate UI work to the injected microkernel scheduler |
| `rmt-diagnostics-hub.js` | `createRmtDiagnosticsHub` | Diagnostics publication, subscription and bounded event flow |
| `rmt-command-bus.js` | `createRmtCommandBus` | Command dispatch |
| `rmt-reactivity.js` | `createRmtReactivity` | State and resource reactivity |
| `rmt-policy-parity.js` | `createRmtKernelPolicyParity` | Compile/runtime policy parity and security regression surface |
| `rmt-browser-host-adapter.js` | `createRmtBrowserHostAdapter` | Host timers, idle callbacks, animation frames, DOM events and AbortController |
| RMT `performance-runtime` / compiler `performance-reporting` (services) | `createRmtPerformanceRuntime`, `createRmtPerformanceReportingFactory` | Live signals, budgets and pressure separated from reports, baselines, trends, CI, files and persistence; legacy facade composes both |
| RMT `dom-renderer` / `rich-text-adapter` (services) | `createRmtDomRenderer`, `createRmtRichTextAdapter` | General DOM projection and explicitly composed rich-text projection outside the kernel |
| `rmt-motion-policy-model.js`, `rmt-motion-policy-controller.js`, `rmt-motion-policy-browser-adapter.js`, `rmt-motion-policy-runtime.js` (optional standalone service) | `createRmtMotionPolicyRuntime` | Application-owned adaptive motion policy through separate model, control and host ports; consumers receive only its read port |
| `rmt-dom-descriptor-renderer.js` (compatibility composition) | `createRmtDomDescriptorRenderer` | Generic renderer with a default rich-text adapter; the renderer retains its validated DOM commit port and application binding records |
| `rmt-format.js` | `createRmtFormat` | Pure format model for RMT normalization and reference graphs |
| `rmt-input-routing-controller.js` | `createRmtXRouterAdapter` | Input/routing controller over route and navigation ports |
| `rmt-xtend-component-adapter.js` | `createRmtXtendComponentAdapter` | Component output adapter and lifecycle telemetry |
| `rmt-surface-adapter.js` | `createRmtSurfaceAdapter` | Surface projection through descriptor and lifecycle ports |
| `rmt-state-telemetry-adapter.js` | `createRmtStateSchedulerDiagnosticsBridge` | State/scheduler telemetry output adapter |
| `rmt-template-registry.js` | `createRmtTemplateRegistry` | Template and document registry |
| `rmt-template-loader.js` | `createRmtTemplateLoader` | RMT source loading |
| `rmt-template-binding-model.js` | `createRmtTemplateBindingModel` | Host- and DOM-free binding normalization |
| `rmt-template-compiler.js` | `createRmtTemplateCompiler` | Prepared documents, templates, fingerprints, and dependency refs over binding/clock ports |
| `rmt-template-artifacts.js` | `createRmtTemplateArtifacts` | Deterministic artifact bundles and runtime profile hints |
| `rmt-template-runtime-renderer.js` | `createRmtTemplateRuntimeRenderer` | Runtime bindings, Trusted DOM, panic and recovery |
| `rmt-template-trust-model.js`, `rmt-template-recovery-model.js` | Trust/recovery ports | Deterministic trust, sanitize, panic, and recovery models |
| `rmt-template-execution-model.js` | Execution model port | Host- and DOM-free execution and hydration plans |
| `rmt-template-interaction-adapter.js` | Interaction/DOM ports | DOM and host interactions as adapters |
| `rmt-template-execution-controller.js` | Execution controller port | Orchestrates model and adapters without a concrete View dependency |
| `rmt-template-execution-path.js` | `createRmtTemplateExecutionPath` | Thin composition root for execution, trust, recovery, and interaction |
| `rmt-template-transport-adapters.js` | `createRmtTemplateWorkerAdapter`, `createRmtTemplateServerAdapter` | Worker/server prerender envelopes, supersession and hydrate response handling |
| `rmt-prewarm-worker-source.js` | `createRmtPrewarmWorkerSourceBuilder` | Browser worker source for template prewarm |
| `rmt-prewarm-worker-runtime.js` | `createRmtPrewarmWorkerRuntime` | Template sync, worker health, prerender dispatch and topology snapshots |
| `rmt-dom-compat-view-adapter.js` | `createRmtDomCompat` | DOM compatibility as an explicit View adapter |
| `rmt-public-island-controller.js` | Island/root lifecycle ports | Controller for public island lifecycle operations |
| `rmt-public-api.js` | `createRmtCore`, `createRmtTemplateApi` | Thin public API composition without its own DOM or host logic |
| `rmt-browser-runtime.js` | `createRmtBrowserRuntime`, `createRmtRuntime` | Browser runtime, mount, hydrate, render, prerender, performance delegation and prewarm integration |
| `rmt-detached-dom-runtime.js` | `createRmtDetachedRuntime` | Detached DOM runtime for host-neutral execution |
| `rmt-worker-prerender-runtime.js` | `createRmtWorkerPrerenderRuntime`, `createRmtWorkerRuntime` | Worker prerender and hydration runtime |
| `rmt-server-prerender-runtime.js` | `createRmtServerPrerenderRuntime`, `createRmtServerRuntime` | Server prerender and hydration runtime |
| `rmt-product-surface.js` | `createRmtProductSurface`, `installRmtProductSurface` | Product facade, entry-point inventory and browser global installer |

Other manifest-declared service groups include state selectors/host/binding projection, app runtime, action/effect and event routing, form validation, animation/surface transitions, resource graph, native shell, presentation effects, portable render, resume and Maraca plan/browser/native-host composition. This selection is not a separately maintained complete module count: read order, files, targets, exports and hashes from the current source manifest and KernelLab report.

## Current Utilization

| Interface | Current XTend status |
| --- | --- |
| `createRmtRuntime`, `createRmtCore` | Active in Maraca, kernel orchestration and compatibility tests |
| `createRmtFormat` and split native adapters | Heavily used by parsing, surface, component, and lifecycle suites; Model, Controller, and output adapters are physically separate |
| `createRmtStateSchedulerDiagnosticsBridge` | Active in Maraca, Fabric diagnostics, telemetry and backpressure tests |
| `createRmtPerformanceRuntime` | Active in Maraca, kernel orchestration, Fabric backpressure and the retained-warm-reuse release baseline |
| `createRmtTemplateExecutionPath` | Active in security gates; redacted panic/recovery lifecycle is projected into Fabric diagnostics |
| `createRmtKernelPolicyParity` | Active in strict Maraca and release parity gates |
| `createRmtProductSurface` | Optional service facade; direct microkernel composition remains the default and ESM imports have no boot side effect |
| `createRmtTemplateArtifacts` | Exported, typed and represented in Maraca build/report evidence |
| Worker/server prerender runtimes | Exported, typed and capability-gated optional services |
| `createRmtPrewarmWorkerRuntime` | Explicit opt-in, disabled by default, paused and invalidated under critical backpressure |
| `createRmtDetachedRuntime` | Used by deterministic lifecycle, telemetry and resource-release gates |
| `createRmtDomCompat` | Active as its own View adapter; Surface lifecycle belongs to the Surface Controller and DOM ownership to the descriptor renderer |

## Adoption Closure

| Closed track | Runtime capability | Evidence / current scope |
| --- | --- | --- |
| Product-surface bootstrap | `createRmtProductSurface()` inventories runtime, core, performance, template and transport factories | Completed as an explicit opt-in service; direct Microkernel composition is the default |
| Source-to-Sea template artifacts | `createRmtTemplateArtifacts()` creates fingerprints and runtime profile hints | Completed: Maraca build/bundle reports contain artifact/source fingerprints and runtime profile hints (RKFA-02) |
| Warm Reentry | Prewarm worker, worker topology and performance backpressure profiles | Completed with a 32-entry/two-generation LRU, critical-pressure invalidation and a Chromium p95 release gate |
| Detached runtime testing | `createRmtDetachedRuntime()` provides browser-runtime semantics without live DOM | Completed: detached harness checks mount/hydrate/unmount, destroy, resource release and tombstones (RKFA-04) |
| DOM compatibility | `createRmtDomCompat()` knows ownership modes and island mount/unmount | Completed: DOM-compat gates cover four ownership modes and destroy parity (RKFA-05) |
| Performance evidence | CI summaries, baselines, trendlines and file artifacts | Completed: performance and production-closure reports contain this evidence (RKFA-03/RKFA-13); reporting is now a separate service |
| Panic and recovery | Execution path and runtime renderer expose trust verdicts, panic events and recovery outcomes | Completed with redacted diagnostics-lane projection; sensitive payloads stay in the responsible trust/recovery services |

The earlier feature-adoption and security-hardening work is complete. Its decisions remain available in the [feature-adoption evaluation](./rmt-kernel-feature-adoption-evaluation.md). A capability status of `available` does not mean the capability is active in every app.

## Layer Map

| XTend layer | Preferred kernel interface | Why it matters |
| --- | --- | --- |
| RMT tooling | `createRmtFormat()`, `createRmtTemplateCompiler()`, `createRmtTemplateArtifacts()` | Normalized records, prepared templates and stable artifacts |
| Scheduler kernel | `createRmtKernelScheduler({ hostPort })` | Sole queue and job authority |
| Runtime services | `createRmtCore()`, `createRmtRuntime()`, `createRmtPerformanceRuntime()` | Lifecycle, state, rendering, trust and measurement through injected ports |
| Fabric | `createRmtStateSchedulerDiagnosticsBridge()`, performance samples | Compatible lane, fiber and backpressure telemetry |
| UI/surface layer | `createRmtSurfaceAdapter()`, `createRmtDomCompat()` | Contract-driven open/close/destroy/focus and ownership modes |
| Maraca | `createMaracaPlanRuntime()`, injected scheduler, template and performance APIs | Composition root with bundle evidence; Product Surface only as an explicit opt-in service |
| SSR/worker/prewarm | Worker/server transport adapters, prerender runtimes, prewarm worker runtime | Moves expensive template work out of visible lanes |
| App Runtime | `createRmtAppRuntime()`, command, stream and reducer APIs | Connects host services and app actions to Fabric and kernel diagnostics |

## Release Reference

The [RMT Kernel Feature Adoption Evaluation](./rmt-kernel-feature-adoption-evaluation.md) records the closed tracks. [Mainline migration](./rmt-kernel-mainline-migration.md) extends the retained contracts from the [0.8 migration guide](./rmt-kernel-0-8-migration.md). Legacy renderer/page contracts remain supported throughout at least 0.9/0.10; removal requires documented migration and cannot occur before 1.0.

<!-- BEGIN GENERATED RMT TOPOGRAPHY -->
<!-- Generated by scripts/generate_rmt_topography.cjs --write; do not edit this block. -->

## Source inventory (generated)

Version: `0.9.1` · Input graph SHA-256: `f04f69e1c651b7495a662cd9189ec66fc553b9aa9e30f92431fd142410b4a835`

[Full hashes and graph data](../generated/rmt-topography.json)

| Kernel input | Path | Raw bytes | Gzip bytes |
| --- | --- | ---: | ---: |
| source | `rmt-kernel/src/scheduler.js` | 29177 | 6892 |
| types | `rmt-kernel/src/scheduler.d.ts` | 7022 | 1781 |

| Module | Layer | MVC role | Source | Targets | Declared dependencies | AST imports | Raw bytes | Gzip bytes |
| --- | --- | --- | --- | --- | --- | --- | ---: | ---: |
| `rmt-action-effect-runtime-source` | service | controller | `xtendrmt/rmt-action-effect-runtime.js` | standalone | — | — | 64481 | 12981 |
| `rmt-animation-engine-runtime-source` | service | adapter | `xtendrmt/rmt-animation-engine-runtime.js` | standalone | — | — | 26448 | 5845 |
| `rmt-app-host-adapter-source` | host | adapter | `xtendrmt/rmt-app-host-adapter.js` | standalone | — | — | 7080 | 2047 |
| `rmt-app-runtime-source` | service | controller | `xtendrmt/rmt-app-runtime.js` | standalone | — | — | 104004 | 21171 |
| `rmt-app-view-projector-source` | service | view | `xtendrmt/rmt-app-view-projector.js` | standalone | — | — | 8136 | 2185 |
| `rmt-browser-host-adapter` | host | adapter | `xtendrmt/runtime/modules/rmt-browser-host-adapter.js` | browser, core-esm, runtime-esm | — | — | 4690 | 1008 |
| `rmt-browser-runtime` | host | adapter | `xtendrmt/runtime/modules/rmt-browser-runtime.js` | browser, core-esm, runtime-esm | — | — | 51805 | 7471 |
| `rmt-browser-scheduler` | compatibility | adapter | `xtendrmt/rmt-browser-scheduler.js` | standalone | `rmt-scheduler-compat`, `rmt-scheduler-compatibility-entry` | `./rmt-kernel-scheduler.js`, `./rmt-scheduler-compat.js` | 4874 | 1500 |
| `rmt-command-bus` | service | controller | `xtendrmt/runtime/modules/rmt-command-bus.js` | browser, core-esm, runtime-esm | — | — | 44920 | 7441 |
| `rmt-component-capability-registry-source` | host | adapter | `xtendrmt/rmt-component-capability-registry.js` | standalone | — | — | 34599 | 7429 |
| `rmt-detached-dom-runtime` | service | adapter | `xtendrmt/runtime/modules/rmt-detached-dom-runtime.js` | browser, core-esm, runtime-esm | — | — | 3554 | 896 |
| `rmt-diagnostics` | service | shared | `xtendrmt/runtime/modules/rmt-diagnostics.js` | browser, core-esm, runtime-esm | — | — | 25180 | 4084 |
| `rmt-diagnostics-hub` | service | shared | `xtendrmt/runtime/modules/rmt-diagnostics-hub.js` | browser, core-esm, runtime-esm | — | — | 18032 | 3598 |
| `rmt-dom-compat-view-adapter` | service | adapter | `xtendrmt/runtime/modules/rmt-dom-compat-view-adapter.js` | browser, core-esm, runtime-esm | `rmt-generic-host-adapter` | — | 10250 | 2169 |
| `rmt-dom-descriptor-renderer` | compatibility | view | `xtendrmt/rmt-dom-descriptor-renderer.js` | browser, core-esm, runtime-esm, standalone | `rmt-dom-renderer`, `rmt-rich-text-adapter` | `./rmt-dom-renderer.js`, `./rmt-rich-text-adapter.js` | 2501 | 653 |
| `rmt-dom-renderer` | service | view | `xtendrmt/rmt-dom-renderer.js` | standalone | — | — | 221445 | 44583 |
| `rmt-engine` | compatibility | composition | `xtendrmt/runtime/modules/rmt-engine.js` | browser, core-esm, runtime-esm | `rmt-command-bus`, `rmt-diagnostics`, `rmt-engine-controller`, `rmt-engine-host-adapter`, `rmt-reactivity` | — | 2471 | 619 |
| `rmt-engine-controller` | compatibility | controller | `xtendrmt/runtime/modules/rmt-engine-controller.js` | browser, core-esm, runtime-esm | `rmt-scheduler-compat` | — | 67139 | 10827 |
| `rmt-engine-host-adapter` | host | adapter | `xtendrmt/runtime/modules/rmt-engine-host-adapter.js` | browser, core-esm, runtime-esm | — | — | 5195 | 1181 |
| `rmt-event-routing-runtime-source` | service | adapter | `xtendrmt/rmt-event-routing-runtime.js` | standalone | — | — | 67030 | 14113 |
| `rmt-form-validation-evaluator-source` | service | model | `xtendrmt/rmt-form-validation-evaluator.js` | standalone | — | — | 14590 | 3593 |
| `rmt-form-validation-model-command-adapter-source` | service | adapter | `xtendrmt/rmt-form-validation-model-command-adapter.js` | standalone | — | — | 2284 | 800 |
| `rmt-form-validation-runtime-source` | service | composition | `xtendrmt/rmt-form-validation-runtime.js` | standalone | `rmt-form-validation-evaluator-source`, `rmt-form-validation-model-command-adapter-source`, `rmt-form-validation-view-projector-source` | `./rmt-form-validation-evaluator.js`, `./rmt-form-validation-model-command-adapter.js`, `./rmt-form-validation-view-projector.js` | 10939 | 2778 |
| `rmt-form-validation-view-projector-source` | service | view | `xtendrmt/rmt-form-validation-view-projector.js` | standalone | — | — | 9875 | 2466 |
| `rmt-format-model` | service | model | `xtendrmt/runtime/modules/rmt-format.js` | browser, core-esm, runtime-esm | — | — | 55732 | 9255 |
| `rmt-generic-host-adapter` | host | adapter | `xtendrmt/runtime/modules/rmt-generic-host-adapter.js` | browser, core-esm, runtime-esm | — | — | 2784 | 807 |
| `rmt-html-sanitizer` | service | adapter | `xtendrmt/runtime/modules/rmt-html-sanitizer.js` | browser, core-esm, runtime-esm | — | — | 90375 | 24097 |
| `rmt-input-routing-controller` | service | controller | `xtendrmt/runtime/modules/rmt-input-routing-controller.js` | browser, core-esm, runtime-esm | `rmt-format-model` | — | 20551 | 4106 |
| `rmt-kernel-feature-adoption-registry-source` | service | model | `xtendrmt/rmt-kernel-feature-adoption-registry.js` | standalone | — | — | 12597 | 2467 |
| `rmt-kernel-orchestration-controller-source` | compatibility | composition | `xtendrmt/rmt-kernel-orchestration-controller.js` | standalone | `rmt-orchestration-controller`, `rmt-scheduler-compat`, `rmt-scheduler-host` | `./rmt-orchestration-controller.js`, `./rmt-scheduler-compat.js`, `./rmt-scheduler-host.js` | 1609 | 577 |
| `rmt-kernel-policy-parity` | service | shared | `xtendrmt/runtime/modules/rmt-policy-parity.js` | browser, core-esm, runtime-esm | — | — | 20562 | 4124 |
| `rmt-maraca-view-projection-adapter-source` | service | adapter | `xtendrmt/rmt-maraca-view-projection-adapter.js` | standalone | — | — | 20655 | 4829 |
| `rmt-motion-policy-browser-adapter` | host | adapter | `xtendrmt/rmt-motion-policy-browser-adapter.js` | standalone | — | — | 2055 | 878 |
| `rmt-motion-policy-controller` | service | controller | `xtendrmt/rmt-motion-policy-controller.js` | standalone | `rmt-motion-policy-model` | — | 2285 | 835 |
| `rmt-motion-policy-model` | service | model | `xtendrmt/rmt-motion-policy-model.js` | standalone | — | — | 4048 | 1331 |
| `rmt-motion-policy-runtime` | service | composition | `xtendrmt/rmt-motion-policy-runtime.js` | standalone | `rmt-motion-policy-browser-adapter`, `rmt-motion-policy-controller`, `rmt-motion-policy-model` | `./rmt-motion-policy-browser-adapter.js`, `./rmt-motion-policy-controller.js`, `./rmt-motion-policy-model.js` | 607 | 268 |
| `rmt-native-shell-runtime-source` | host | adapter | `xtendrmt/rmt-native-shell-runtime.js` | standalone | — | — | 11893 | 2696 |
| `rmt-node-ssr-adapter-source` | compatibility | adapter | `xtendrmt/rmt-node-ssr-adapter.js` | standalone | `rmt-component-capability-registry-source`, `rmt-dom-descriptor-renderer`, `rmt-ssr-stream-host` | `../tools/rmt-language/vnext-compiler.js`, `../tools/rmt-language/vnext-streaming.js`, `./html-sanitizer.mjs`, `./rmt-component-capability-registry.js`, `./rmt-dom-descriptor-renderer.js`, `./rmt-ssr-stream-host.js`, `jsdom`, `node:crypto`, `node:stream` | 70917 | 15936 |
| `rmt-orchestration-controller` | service | controller | `xtendrmt/rmt-orchestration-controller.js` | standalone | — | `@ccslabs/xtend-rmt-kernel` | 47847 | 9359 |
| `rmt-performance-compatibility` | compatibility | composition | `tools/performance-reporting/rmt-performance-compatibility.js` | browser, core-esm, runtime-esm | `rmt-performance-reporting`, `rmt-performance-runtime` | — | 2054 | 736 |
| `rmt-performance-reporting` | tooling | adapter | `tools/performance-reporting/rmt-performance-reporting.js` | browser, core-esm, runtime-esm | `rmt-performance-runtime` | — | 115246 | 14585 |
| `rmt-performance-runtime` | host | adapter | `xtendrmt/runtime/modules/rmt-performance-runtime.js` | browser, core-esm, runtime-esm | — | — | 109619 | 15445 |
| `rmt-performance-service-entry` | service | composition | `xtendrmt/rmt-performance-runtime.js` | standalone | `rmt-performance-runtime` | `./runtime/modules/rmt-performance-runtime.js` | 319 | 172 |
| `rmt-portable-render` | compatibility | adapter | `xtendrmt/rmt-portable-render.js` | standalone | `rmt-dom-descriptor-renderer`, `rmt-state-selector-runtime-source` | `./rmt-dom-descriptor-renderer.js`, `./rmt-state-selector-runtime.js` | 14260 | 4087 |
| `rmt-presentation-effect-adapter-source` | service | adapter | `xtendrmt/rmt-presentation-effect-adapter.js` | standalone | — | — | 26486 | 5605 |
| `rmt-prewarm-worker-runtime` | host | adapter | `xtendrmt/runtime/modules/rmt-prewarm-worker-runtime.js` | browser, core-esm, runtime-esm | `rmt-prewarm-worker-source` | — | 22679 | 4591 |
| `rmt-prewarm-worker-source` | service | model | `xtendrmt/runtime/modules/rmt-prewarm-worker-source.js` | browser, core-esm, runtime-esm | — | — | 14487 | 2652 |
| `rmt-product-surface` | compatibility | composition | `xtendrmt/runtime/modules/rmt-product-surface.js` | browser, core-esm, runtime-esm | `rmt-browser-host-adapter` | — | 17625 | 2505 |
| `rmt-public-api` | compatibility | composition | `xtendrmt/runtime/modules/rmt-public-api.js` | browser, core-esm, runtime-esm | `rmt-browser-host-adapter`, `rmt-command-bus`, `rmt-diagnostics`, `rmt-diagnostics-hub`, `rmt-dom-compat-view-adapter`, `rmt-engine`, `rmt-format-model`, `rmt-generic-host-adapter`, `rmt-public-island-controller`, `rmt-reactivity`, `rmt-template-artifacts`, `rmt-template-binding-model`, `rmt-template-compiler`, `rmt-template-execution-path`, `rmt-template-loader`, `rmt-template-registry`, `rmt-template-runtime-renderer`, `rmt-template-transport-adapters` | — | 50943 | 7166 |
| `rmt-public-island-controller` | service | controller | `xtendrmt/runtime/modules/rmt-public-island-controller.js` | browser, core-esm, runtime-esm | — | — | 10449 | 2275 |
| `rmt-reactivity` | service | model | `xtendrmt/runtime/modules/rmt-reactivity.js` | browser, core-esm, runtime-esm | — | — | 14792 | 2818 |
| `rmt-resume-capture-adapter-source` | service | adapter | `xtendrmt/rmt-resume-capture-adapter.js` | standalone | `rmt-resume-protocol-source` | `./rmt-resume-protocol.js` | 4815 | 1513 |
| `rmt-resume-command-adapter-source` | service | adapter | `xtendrmt/rmt-resume-command-adapter.js` | standalone | `rmt-resume-protocol-source` | `./rmt-resume-protocol.js` | 4440 | 1382 |
| `rmt-resume-command-controller-source` | service | controller | `xtendrmt/rmt-resume-command-controller.js` | standalone | `rmt-resume-protocol-source` | `./rmt-resume-protocol.js` | 16100 | 3461 |
| `rmt-resume-host-adapter-source` | host | adapter | `xtendrmt/rmt-resume-host-adapter.js` | standalone | `rmt-resume-protocol-source` | `./rmt-resume-protocol.js` | 3570 | 1219 |
| `rmt-resume-protocol-source` | service | shared | `xtendrmt/rmt-resume-protocol.js` | standalone | — | — | 3011 | 962 |
| `rmt-resume-runtime-source` | service | composition | `xtendrmt/rmt-resume-runtime.js` | standalone | `rmt-resume-capture-adapter-source`, `rmt-resume-command-adapter-source`, `rmt-resume-command-controller-source`, `rmt-resume-host-adapter-source`, `rmt-resume-protocol-source` | `./rmt-resume-capture-adapter.js`, `./rmt-resume-command-adapter.js`, `./rmt-resume-command-controller.js`, `./rmt-resume-host-adapter.js`, `./rmt-resume-protocol.js` | 2091 | 529 |
| `rmt-rich-text-adapter` | service | view | `xtendrmt/rmt-rich-text-adapter.js` | standalone | — | — | 9418 | 1988 |
| `rmt-safe-preview` | service | adapter | `xtendrmt/rmt-safe-preview.js` | standalone | — | — | 10643 | 3289 |
| `rmt-scheduler-compat` | compatibility | model | `xtendrmt/rmt-scheduler-compat.js` | browser, core-esm, runtime-esm, standalone | — | — | 3378 | 1150 |
| `rmt-scheduler-compatibility-entry` | compatibility | composition | `xtendrmt/rmt-kernel-scheduler.js` | standalone | `rmt-scheduler-compat`, `rmt-scheduler-host` | `./rmt-scheduler-compat.js`, `./rmt-scheduler-host.js`, `@ccslabs/xtend-rmt-kernel` | 2669 | 869 |
| `rmt-scheduler-host` | host | adapter | `xtendrmt/rmt-scheduler-host.js` | standalone | — | — | 2255 | 805 |
| `rmt-server-prerender-runtime` | service | adapter | `xtendrmt/runtime/modules/rmt-server-prerender-runtime.js` | browser, core-esm, runtime-esm | — | — | 11531 | 2101 |
| `rmt-ssr-stream-host` | host | adapter | `xtendrmt/rmt-ssr-stream-host.js` | standalone | — | — | 1692 | 654 |
| `rmt-state-binding-view-projector-source` | service | view | `xtendrmt/rmt-state-binding-view-projector.js` | standalone | — | — | 25521 | 5877 |
| `rmt-state-host-adapter-source` | service | adapter | `xtendrmt/rmt-state-host-adapter.js` | standalone | — | — | 6323 | 1661 |
| `rmt-state-selector-runtime-source` | service | model | `xtendrmt/rmt-state-selector-runtime.js` | standalone | — | — | 48591 | 9888 |
| `rmt-state-telemetry-adapter` | service | adapter | `xtendrmt/runtime/modules/rmt-state-telemetry-adapter.js` | browser, core-esm, runtime-esm | — | — | 42671 | 7166 |
| `rmt-surface-adapter` | compatibility | adapter | `xtendrmt/runtime/modules/rmt-surface-adapter.js` | browser, core-esm, runtime-esm | `rmt-dom-descriptor-renderer`, `rmt-format-model` | — | 81549 | 13423 |
| `rmt-surface-resource-graph-runtime-source` | service | adapter | `xtendrmt/rmt-surface-resource-graph-runtime.js` | standalone | — | — | 81545 | 15596 |
| `rmt-surface-transition-runtime-source` | service | adapter | `xtendrmt/rmt-surface-transition-runtime.js` | standalone | — | — | 32691 | 6775 |
| `rmt-template-artifacts` | service | model | `xtendrmt/runtime/modules/rmt-template-artifacts.js` | browser, core-esm, runtime-esm | `rmt-format-model`, `rmt-template-compiler`, `rmt-template-registry` | — | 12719 | 2605 |
| `rmt-template-binding-model` | service | model | `xtendrmt/runtime/modules/rmt-template-binding-model.js` | browser, core-esm, runtime-esm | — | — | 14156 | 2620 |
| `rmt-template-compiler` | service | model | `xtendrmt/runtime/modules/rmt-template-compiler.js` | browser, core-esm, runtime-esm | `rmt-format-model`, `rmt-template-binding-model`, `rmt-template-registry` | — | 20832 | 3604 |
| `rmt-template-execution-controller` | service | controller | `xtendrmt/runtime/modules/rmt-template-execution-controller.js` | browser, core-esm, runtime-esm | — | — | 7970 | 1525 |
| `rmt-template-execution-model` | service | model | `xtendrmt/runtime/modules/rmt-template-execution-model.js` | browser, core-esm, runtime-esm | — | — | 16890 | 3258 |
| `rmt-template-execution-path` | service | composition | `xtendrmt/runtime/modules/rmt-template-execution-path.js` | browser, core-esm, runtime-esm | `rmt-html-sanitizer`, `rmt-template-execution-controller`, `rmt-template-execution-model`, `rmt-template-interaction-adapter`, `rmt-template-recovery-model`, `rmt-template-runtime-renderer`, `rmt-template-trust-model` | — | 4284 | 942 |
| `rmt-template-interaction-adapter` | service | adapter | `xtendrmt/runtime/modules/rmt-template-interaction-adapter.js` | browser, core-esm, runtime-esm | — | — | 29846 | 5464 |
| `rmt-template-loader` | service | adapter | `xtendrmt/runtime/modules/rmt-template-loader.js` | browser, core-esm, runtime-esm | — | — | 5597 | 1189 |
| `rmt-template-recovery-model` | service | model | `xtendrmt/runtime/modules/rmt-template-recovery-model.js` | browser, core-esm, runtime-esm | — | — | 4569 | 1199 |
| `rmt-template-registry` | service | model | `xtendrmt/runtime/modules/rmt-template-registry.js` | browser, core-esm, runtime-esm | — | — | 11445 | 2083 |
| `rmt-template-runtime-renderer` | service | view | `xtendrmt/runtime/modules/rmt-template-runtime-renderer.js` | browser, core-esm, runtime-esm | — | — | 187074 | 25611 |
| `rmt-template-transport-adapters` | service | adapter | `xtendrmt/runtime/modules/rmt-template-transport-adapters.js` | browser, core-esm, runtime-esm | `rmt-template-execution-path` | — | 33511 | 4844 |
| `rmt-template-trust-model` | service | model | `xtendrmt/runtime/modules/rmt-template-trust-model.js` | browser, core-esm, runtime-esm | — | — | 2865 | 971 |
| `rmt-worker-prerender-runtime` | service | adapter | `xtendrmt/runtime/modules/rmt-worker-prerender-runtime.js` | browser, core-esm, runtime-esm | — | — | 12262 | 2203 |
| `rmt-xtend-component-adapter` | compatibility | adapter | `xtendrmt/runtime/modules/rmt-xtend-component-adapter.js` | browser, core-esm, runtime-esm | `rmt-dom-descriptor-renderer`, `rmt-format-model` | — | 63204 | 10465 |
| `xtend-maraca-browser-composition-runtime` | service | composition | `xtend-maraca/browser-composition-runtime.mjs` | maraca | `xtend-maraca-browser-host-adapter`, `xtend-maraca-plan-runtime` | `./browser-host-adapter.mjs`, `./fastpass.mjs` | 51955 | 11440 |
| `xtend-maraca-browser-host-adapter` | host | adapter | `xtend-maraca/browser-host-adapter.mjs` | maraca | — | — | 32650 | 8161 |
| `xtend-maraca-native-platform-host` | host | adapter | `xtend-maraca/native-platform-host.mjs` | maraca | — | — | 16310 | 4907 |
| `xtend-maraca-plan-runtime` | service | controller | `xtend-maraca/plan-runtime.mjs` | maraca | — | `./abort-boundary.mjs`, `./abort-boundary.mjs`, `./fastpass.mjs`, `./native-owned-io-runtime.mjs` | 218648 | 45694 |
| `xtend-surface-controller-source` | service | controller | `components/xsurfacemanager-controller.js` | standalone | — | `./surface-bounds-limits.js` | 46997 | 9249 |
| `xtend-surface-host-clock-adapter-source` | host | adapter | `components/xsurfacemanager-host-clock-adapter.js` | standalone | — | — | 501 | 324 |
| `xtend-surface-state-projection-adapter-source` | service | adapter | `components/xsurfacemanager-state-projection-adapter.js` | standalone | — | — | 1425 | 596 |

<!-- END GENERATED RMT TOPOGRAPHY -->
