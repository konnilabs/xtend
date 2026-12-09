# RMT Kernel Topography Map

Stand: 2026-12-09 · Mainline-Architektur für XTend 1.0, Paketlinie 0.9.1.

Diese Karte unterscheidet den eigenständigen Scheduler-Kernel, Runtime-Services und Host-/Produkt-Komposition. Der Microkernel ist `@ccslabs/xtend-rmt-kernel`; seine kanonischen Quellen liegen in `rmt-kernel/src/`, seine Ausgaben in `rmt-kernel/dist/`. `xtendrmt/rmt-kernel-scheduler.js` ist eine Kompatibilitätsfassade. Die vollständigen `rmt-runtime.esm.js`-, `rmt-core.esm.js`- und `rmt-runtime.browser.js`-Bundles sind Runtime-Ausgaben und keine Kernel-Build-Eingaben.

Source of Truth ist das lokale `xtendrmt/kernel/rmt-kernel-sources.json` mit den dort deklarierten unabhängigen Quellen. KernelLab ist der Source-Assembler und das verbindliche Architektur-/MVC-Gate. `xt kernel-lab analyze --json` verändert keine Ausgaben; `xt kernel-lab build --profile clean --write --json` erzeugt die synchronisierten Ausgaben, `--check` weist Drift nach. Manuelles Bundle-Patching ist kein produktiver Buildpfad. Die frühere externe Upstream-/Patchregel ist durch [ADR RMT-KERNEL-009](../../development/ADR-RMT-KERNEL-009-Scheduler-Only-Mainline.md) ersetzt.

Die [Mainline-Migration](./rmt-kernel-mainline-migration.md) beschreibt neue und erhaltene Exporte. Der [Mainline-Contract](../../development/XTendRMT-Kernel-Mainline-Contract.md) dokumentiert die Architektur und die zugehörigen Prüfnachweise.

## Drei verbindliche Ebenen

| Ebene | Besitz und Einstieg | Grenze |
| --- | --- | --- |
| Scheduler-Kernel | `@ccslabs/xtend-rmt-kernel`; Queue, Priorität, Job-/Handle-Lifecycle, Yield, Cancellation, Timeout, Coalescing und begrenzte Scheduler-Diagnosen | Keine Runtime-Service-, DOM-, Template-, Rich-Text-, Motion-, Performance-Reporting-, Prewarm-, Worker-, SSR- oder Produktabhängigkeit |
| Runtime-Services | RMT-State, Actions/Commands, Resources, Templates, Trust/Panic/Recovery, Performance-Messung, Renderer, Rich Text, Motion und Surface-Lifecycle | Explizite Ports; der Kernel erhält generische Jobs und Signale, keine fachlichen Modelle |
| Host-/Produkt-Komposition | `scheduler-host`, Browser/Detached/Worker/SSR, Registry, Fabric, Maraca, Page Client und App Shell | Genau eine injizierte Scheduler-Instanz; keine zweite Queue und kein zusätzlicher ungeprüfter Commit-Pfad |

## Zweck

Die Map beantwortet drei Fragen:

- Welche Funktionsflächen gehören zum Scheduler und welche zu Runtime-Services?
- Welche davon werden im XTend-Stack bereits direkt genutzt?
- Wo liegen noch nicht ausgeschöpfte Potenziale für Maraca, Fabric, App Runtime und Surface Manager?

Die Modulbewertung blendet generierte Produkt-Bundles und Build-Kopien aus. Diese belegen Artefakt-Parität, aber keine eigenständige Framework-Integration.

Modulzahl, Reihenfolge, Targets, Exports und Hashes werden aus dem Source-Manifest abgeleitet. Es gibt keine separat gepflegte historische Modulzahl. Jeder Eintrag deklariert genau eine MVC-Rolle (`shared`, `model`, `view`, `controller`, `adapter` oder `composition`), seine Ports, Adapterrichtung, Capabilities und Ownership-Domänen. Illegale Schichtkanten, Zyklen, doppelte Provider, konkurrierende Owner und nicht deklarierte Fähigkeiten blockieren den Release-Build.

## Kanonische Source-Topologie und Service-Inventar

| Modul / Ebene | Primäre Factory | Funktionsfläche |
| --- | --- | --- |
| `rmt-kernel/src/scheduler.js` → `rmt-kernel/dist/scheduler.js` (Kernel) | `createRmtKernelScheduler` | Hostneutrale Queue und Jobvertrag über einen explizit gelieferten Host-Port |
| `rmt-scheduler-host.js` (Host-Adapter) | `createRmtSchedulerHostPort` | Portable Host-Defaults und optionale Browser-Schedulerfähigkeiten außerhalb des Kernels |
| `rmt-engine.js`, `rmt-engine-controller.js`, `rmt-engine-host-adapter.js` | `createRmtEngine` | Root-, Ressourcen-, Command- und Binding-Services, die UI-Arbeit an den injizierten Microkernel-Scheduler delegieren |
| `rmt-diagnostics-hub.js` | `createRmtDiagnosticsHub` | Diagnostics-Publikation, Subscription und begrenzte Event-Flüsse |
| `rmt-command-bus.js` | `createRmtCommandBus` | Command Dispatch |
| `rmt-reactivity.js` | `createRmtReactivity` | State- und Resource-Reaktivität |
| `rmt-policy-parity.js` | `createRmtKernelPolicyParity` | Compile-/Runtime-Policy-Parität und Security-Regressionen |
| `rmt-browser-host-adapter.js` | `createRmtBrowserHostAdapter` | Host Timer, Idle Callbacks, Animation Frames, DOM Events und AbortController |
| RMT `performance-runtime` / Compiler `performance-reporting` (Services) | `createRmtPerformanceRuntime`, `createRmtPerformanceReportingFactory` | Live-Signals, Budgets und Pressure getrennt von Reports, Baselines, Trends, CI, Dateien und Persistenz; Legacy-Fassade komponiert beide |
| RMT `dom-renderer` / `rich-text-adapter` (Services) | `createRmtDomRenderer`, `createRmtRichTextAdapter` | Allgemeine DOM-Projektion und ausdrücklich komponierte Rich-Text-Projektion außerhalb des Kernels |
| `rmt-motion-policy-model.js`, `rmt-motion-policy-controller.js`, `rmt-motion-policy-browser-adapter.js`, `rmt-motion-policy-runtime.js` (optionales Standalone-Modul) | `createRmtMotionPolicyRuntime` | App-eigene Adaptive Motion Policy über getrennte Model-, Control- und Host-Ports; Verbraucher erhalten nur den lesenden Port |
| `rmt-dom-descriptor-renderer.js` (Kompatibilitätskomposition) | `createRmtDomDescriptorRenderer` | Generischer Renderer mit Default-Rich-Text-Adapter; der Renderer behält den validierten DOM-Commit-Port und Application-Binding-Records |
| `rmt-format.js` | `createRmtFormat` | Reines Format-Model für RMT-Normalisierung und Referenzgraphen |
| `rmt-input-routing-controller.js` | `createRmtXRouterAdapter` | Input-/Routing-Controller über Route- und Navigation-Ports |
| `rmt-xtend-component-adapter.js` | `createRmtXtendComponentAdapter` | Component-Output-Adapter und Lifecycle-Telemetry |
| `rmt-surface-adapter.js` | `createRmtSurfaceAdapter` | Surface-Projektion über Descriptor- und Lifecycle-Ports |
| `rmt-state-telemetry-adapter.js` | `createRmtStateSchedulerDiagnosticsBridge` | State-/Scheduler-Telemetry als Output-Adapter |
| `rmt-template-registry.js` | `createRmtTemplateRegistry` | Template- und Document-Registry |
| `rmt-template-loader.js` | `createRmtTemplateLoader` | RMT-Source-Laden |
| `rmt-template-binding-model.js` | `createRmtTemplateBindingModel` | Host- und DOM-freie Binding-Normalisierung |
| `rmt-template-compiler.js` | `createRmtTemplateCompiler` | Prepared Documents, Templates, Fingerprints und Dependency Refs über Binding-/Clock-Ports |
| `rmt-template-artifacts.js` | `createRmtTemplateArtifacts` | Deterministische Artifact Bundles und Runtime Profile Hints |
| `rmt-template-runtime-renderer.js` | `createRmtTemplateRuntimeRenderer` | Runtime Bindings, Trusted DOM, Panic und Recovery |
| `rmt-template-trust-model.js`, `rmt-template-recovery-model.js` | Trust-/Recovery-Ports | Deterministische Trust-, Sanitize-, Panic- und Recovery-Modelle |
| `rmt-template-execution-model.js` | Execution-Model-Port | Host- und DOM-freie Execution- und Hydration-Pläne |
| `rmt-template-interaction-adapter.js` | Interaction-/DOM-Ports | DOM- und Host-Interaktionen als Adapter |
| `rmt-template-execution-controller.js` | Execution-Controller-Port | Orchestriert Model und Adapter ohne konkrete View-Abhängigkeit |
| `rmt-template-execution-path.js` | `createRmtTemplateExecutionPath` | Schlanker Composition Root für Execution, Trust, Recovery und Interaction |
| `rmt-template-transport-adapters.js` | `createRmtTemplateWorkerAdapter`, `createRmtTemplateServerAdapter` | Worker-/Server-Prerender-Envelopes, Supersession und Hydrate Response Handling |
| `rmt-prewarm-worker-source.js` | `createRmtPrewarmWorkerSourceBuilder` | Browser Worker Source für Template Prewarm |
| `rmt-prewarm-worker-runtime.js` | `createRmtPrewarmWorkerRuntime` | Template Sync, Worker Health, Prerender Dispatch und Topologie-Snapshots |
| `rmt-dom-compat-view-adapter.js` | `createRmtDomCompat` | DOM-Compatibility als expliziter View-Adapter |
| `rmt-public-island-controller.js` | Island-/Root-Lifecycle-Ports | Controller für öffentliche Island-Lifecycle-Operationen |
| `rmt-public-api.js` | `createRmtCore`, `createRmtTemplateApi` | Schlanke Public-API-Composition ohne eigene DOM- oder Host-Logik |
| `rmt-browser-runtime.js` | `createRmtBrowserRuntime`, `createRmtRuntime` | Browser Runtime, Mount, Hydrate, Render, Prerender, Performance Delegation und Prewarm-Integration |
| `rmt-detached-dom-runtime.js` | `createRmtDetachedRuntime` | Detached DOM Runtime für hostneutrale Ausführung |
| `rmt-worker-prerender-runtime.js` | `createRmtWorkerPrerenderRuntime`, `createRmtWorkerRuntime` | Worker-Prerender- und Hydration-Runtime |
| `rmt-server-prerender-runtime.js` | `createRmtServerPrerenderRuntime`, `createRmtServerRuntime` | Server-Prerender- und Hydration-Runtime |
| `rmt-product-surface.js` | `createRmtProductSurface`, `installRmtProductSurface` | Produktfassade, Entry-Point-Inventar und Browser Global Installer |

Weitere manifestierte Servicegruppen sind State Selectors/Host-/Binding-Projektion, App Runtime, Action/Effect und Event Routing, Form Validation, Animation/Surface Transitions, Resource Graph, Native Shell, Presentation Effects, Portable Render, Resume sowie Maraca Plan-/Browser-/Native-Host-Komposition. Diese Auswahl ist keine separat gepflegte vollständige Modulzahl: Reihenfolge, Dateien, Ziele, Exporte und Hashes werden aus dem aktuellen Source-Manifest und dem KernelLab-Report gelesen.

## Aktuelle Nutzung

| Interface | Aktueller XTend-Status |
| --- | --- |
| `createRmtRuntime`, `createRmtCore` | Aktiv in Maraca, Kernel-Orchestration und Kompatibilitätstests |
| `createRmtFormat` und getrennte native Adapter | Stark genutzt in Parsing-, Surface-, Component- und Lifecycle-Suites; Model, Controller und Output-Adapter sind physisch getrennt |
| `createRmtStateSchedulerDiagnosticsBridge` | Aktiv in Maraca, Fabric Diagnostics, Telemetry und Backpressure-Tests |
| `createRmtPerformanceRuntime` | Aktiv in Maraca, Kernel-Orchestration, Fabric-Backpressure und der Retained-Warm-Reuse-Release-Baseline |
| `createRmtTemplateExecutionPath` | Aktiv in Security-Gates; redigierte Panic-/Recovery-Lifecycles werden in Fabric Diagnostics projiziert |
| `createRmtKernelPolicyParity` | Aktiv in Strict-Maraca- und Release-Parity-Gates |
| `createRmtProductSurface` | Expliziter Opt-in-Service; direkte Microkernel-Composition bleibt Default und ESM-Importe haben keinen Boot-Side-Effect |
| `createRmtTemplateArtifacts` | Exportiert, typisiert und in Maraca Build-/Report-Evidence abgebildet |
| Worker-/Server-Prerender-Runtimes | Exportiert, typisiert und capability-gated optionale Services |
| `createRmtPrewarmWorkerRuntime` | Explizites Opt-in, standardmaessig deaktiviert, bei kritischer Backpressure pausiert und invalidiert |
| `createRmtDetachedRuntime` | In deterministischen Lifecycle-, Telemetry- und Resource-Release-Gates aktiv |
| `createRmtDomCompat` | Als eigener View-Adapter aktiv; Surface-Lifecycle bleibt beim Surface Controller und DOM-Ownership beim Descriptor Renderer |

## Abschluss der Adoption

| Abgeschlossener Track | Runtime-Fähigkeit | Nachweis / heutige Einordnung |
| --- | --- | --- |
| Product-Surface-Bootstrap | `createRmtProductSurface()` inventarisiert Runtime-, Core-, Performance-, Template- und Transport-Factories | Als expliziter Opt-in-Service abgeschlossen; direkte Microkernel-Composition ist Default |
| Source-to-Sea Template Artifacts | `createRmtTemplateArtifacts()` erzeugt Fingerprints und Runtime Profile Hints | Abgeschlossen: Maraca Build-/Bundle-Reports enthalten Artifact-/Source-Fingerprints und Runtime Profile Hints (RKFA-02) |
| Warm Reentry | Prewarm Worker, Worker Topology und Performance Backpressure Profile | Mit 32-Eintraegen/zwei Generationen, Critical-Pressure-Invalidierung und Chromium-p95-Release-Gate abgeschlossen |
| Detached Runtime Testing | `createRmtDetachedRuntime()` stellt Browser-Runtime-Semantik ohne Live-DOM bereit | Abgeschlossen: Detached Harness prüft Mount/Hydrate/Unmount, Destroy, Resource Release und Tombstones (RKFA-04) |
| DOM Compatibility | `createRmtDomCompat()` kennt Ownership Modes und Island Mount/Unmount | Abgeschlossen: vier Ownership Modes und Destroy-Parität sind durch DOM-Compat-Gates abgedeckt (RKFA-05) |
| Performance Evidence | CI Summary, Baselines, Trendlines und File Artifacts | Abgeschlossen: Performance- und Production-Closure-Reports enthalten die Evidence (RKFA-03/RKFA-13); Reporting ist jetzt ein separater Service |
| Panic und Recovery | Execution Path und Runtime Renderer liefern Trust Verdicts, Panic Events und Recovery Outcomes | Mit redigierter Diagnostics-Lane-Projektion abgeschlossen; sensitive Payloads verbleiben in den zuständigen Trust-/Recovery-Services |

Die frühere Feature-Adoption und Sicherheits-Härtung sind abgeschlossen. Ihre Entscheidungen bleiben in der [Feature-Adoption-Evaluation](./rmt-kernel-feature-adoption-evaluation.md) nachvollziehbar. Ein Capability-Status `available` bedeutet nicht, dass die Fähigkeit in jeder App aktiv ist.

## Layer Map

| XTend-Schicht | Bevorzugtes Kernel-Interface | Nutzen |
| --- | --- | --- |
| RMT Tooling | `createRmtFormat()`, `createRmtTemplateCompiler()`, `createRmtTemplateArtifacts()` | Normalisierte Records, Prepared Templates und stabile Artefakte |
| Scheduler-Kernel | `createRmtKernelScheduler({ hostPort })` | Einzige Queue- und Job-Autorität |
| Runtime-Services | `createRmtCore()`, `createRmtRuntime()`, `createRmtPerformanceRuntime()` | Lifecycle, State, Rendering, Trust und Messung über injizierte Ports |
| Fabric | `createRmtStateSchedulerDiagnosticsBridge()`, Performance Samples | Kompatible Lane-, Fiber- und Backpressure-Telemetry |
| UI/Surface Layer | `createRmtSurfaceAdapter()`, `createRmtDomCompat()` | Contract-driven Open/Close/Destroy/Focus und Ownership Modes |
| Maraca | `createMaracaPlanRuntime()`, injizierter Scheduler, Template- und Performance-APIs | Composition Root mit Bundle Evidence; Product Surface nur als expliziter Opt-in-Service |
| SSR/Worker/Prewarm | Worker-/Server-Transport-Adapter, Prerender-Runtimes, Prewarm Worker Runtime | Teure Template-Arbeit aus sichtbaren Lanes herauslösen |
| App Runtime | `createRmtAppRuntime()`, Command-, Stream- und Reducer-APIs | Host Services und App-Aktionen mit Fabric- und Kernel-Diagnostics verbinden |

## Release-Referenz

Die [RMT Kernel Feature Adoption Evaluation](./rmt-kernel-feature-adoption-evaluation.md) dokumentiert die abgeschlossenen Tracks. Die [Mainline-Migration](./rmt-kernel-mainline-migration.md) ergänzt die erhaltenen Verträge aus dem [0.8-Migrationsleitfaden](./rmt-kernel-0-8-migration.md). Legacy-Renderer-/Page-Verträge bleiben mindestens in 0.9/0.10 unterstützt; Entfernung frühestens mit 1.0 nach dokumentierter Migration.

<!-- BEGIN GENERATED RMT TOPOGRAPHY -->
<!-- Generated by scripts/generate_rmt_topography.cjs --write; do not edit this block. -->

## Source inventory (generated)

Version: `0.9.1` · Input graph SHA-256: `7a99a52dee7df8d52d94f184755416deef378c7b436ebee864b7dd4de4ba4918`

[Full hashes and graph data](../generated/rmt-topography.json)

| Kernel input | Path | Raw bytes | Gzip bytes |
| --- | --- | ---: | ---: |
| source | `rmt-kernel/src/scheduler.js` | 27831 | 6619 |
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
