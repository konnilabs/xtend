# Migration zum eigenständigen RMT-Microkernel

Stand: 9. Dezember 2026 · Paketlinie 0.9.1 · Architekturziel XTend 1.0.

Der Scheduler wird als `@ccslabs/xtend-rmt-kernel` ausgeliefert. Er besitzt die Queue und den generischen Jobvertrag. Host-Erkennung, Runtime-Services, Rendering, Rich Text, Performance-Berichte und Motion liegen außerhalb dieses Pakets. Die bisherigen Root-/RMT-Scheduler-Einstiege bleiben kompatible Fassaden. Die Umsetzung und ihre Releasequalifikation werden getrennt nachgewiesen; diese Anleitung ist keine Veröffentlichungsfreigabe.

## Direkten Kernel komponieren

Der neue direkte Einstieg erwartet ausdrücklich einen Host-Port. Der RMT-Adapter stellt portable Timer-/Microtask-/Abort-Fähigkeiten und optionale Browser-Optimierungen bereit:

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

Für einen eigenen Host implementiere denselben typisierten Port. Der direkte Kernel erkennt weder `window` noch `document` und installiert keine Browser-Listener. Fehlende Pflichtfähigkeiten werden bei der Composition sichtbar. Ein Import erzeugt keine Scheduler-Instanz; der Composition Root erstellt eine Instanz und reicht sie an Registry, Fabric, Maraca und Runtime-Services weiter.

## Einstiegspunkte umstellen

| Vorhandener Einstieg | Empfohlener Mainline-Einstieg | Kompatibilität |
| --- | --- | --- |
| `@ccslabs/xtend-rmt/kernel-scheduler` | `@ccslabs/xtend-rmt-kernel` plus expliziter Host-Port | Alter Einstieg behält seine Signatur und Default-Host-Komposition |
| `@ccslabs/xtend/rmt/kernel-scheduler` | Derselbe direkte Kernel oder bestehende Root-Fassade | Root-Fassade delegiert an dieselbe Kernel-Implementierung |
| Host-Erkennung im Scheduler-Modul | `@ccslabs/xtend-rmt/scheduler-host` oder `@ccslabs/xtend/rmt/scheduler-host` | `createRmtSchedulerHostPort()` bleibt außerhalb des Kernels |
| Breite Performance-Factory im Runtime-Bundle | `@ccslabs/xtend-rmt/performance-runtime` für Laufzeitsignale | Vorhandene Bundle-Factory komponiert weiterhin Messung und Reporting |
| Performance-Reports und Baselines | `@ccslabs/xtend-compiler/performance-reporting` | Reporting erhält eine vorhandene Messinstanz; keine zweite Observer-Installation |
| DOM-Projektion über breite Runtime | `@ccslabs/xtend-rmt/dom-renderer` | Bestehende Descriptor-Einstiege bleiben erhalten |
| Rich-Text-/Markdown-Projektion | `@ccslabs/xtend-rmt/rich-text-adapter` | Anwendung komponiert den Adapter ausdrücklich |
| `@ccslabs/xtend-rmt` oder `@ccslabs/xtend/rmt` | Weiterhin vollständige Runtime-Komposition | Kein Scheduler-only-Import; niemals als Kernel-Buildquelle verwenden |

Die entsprechenden RMT-Service-Einstiege sind auch am Root unter `@ccslabs/xtend/rmt/...` verfügbar. Der direkte Kernel ist ein eigenes Paket und trägt dieselbe exakte Version wie seine Root-/RMT-Verbraucher. Versions-, Export- und Typänderungen gemeinsam übernehmen; generierte Dateien nicht einzeln kopieren oder patchen.

## Rich Text ausdrücklich komponieren

Der generische Renderer kennt keine Markdown- oder LLM-Produktprojektion. Für Rich-Text-Deskriptoren erhält er den Adapter ausdrücklich:

```js
import { createRmtDomRenderer } from '@ccslabs/xtend-rmt/dom-renderer';
import { createRmtRichTextAdapter } from '@ccslabs/xtend-rmt/rich-text-adapter';

const renderer = createRmtDomRenderer({
  richTextAdapter: createRmtRichTextAdapter()
});
```

Ohne Adapter wird ein Rich-Text-Auftrag vor DOM-Mutationen mit `rmt.dom.rich-text.adapter_missing` abgewiesen. Der Renderer besitzt weiterhin die validierten Text-Carrier und den sicheren Commit-Port; beliebige vom Aufrufer gelieferte Templates erhalten dadurch keine Trust-Freigabe. Der bisherige `dom-descriptor-renderer` bleibt eine Kompatibilitätskomposition mit Default-Adapter.

## Performance-Messung und Reporting

`createRmtPerformanceRuntime()` aus dem neuen Service-Einstieg enthält Live-Signals, Budgets, Pressure und Endpoint-Messung. Reports, Baseline-/Trendvergleiche, CI Summary, Datei-/Exportartefakte, Harness/Automation und Persistenz gehören zum Compiler-Reporting-Service. `createRmtPerformanceReportingFactory(runtime, options)` beziehungsweise `createRmtPerformanceReporting` bindet eine vorhandene Messinstanz ein. Die alte breite Runtime-Factory bleibt als Composition-Fassade verfügbar. Motion konsumiert dieselben lesenden Signale; die Auslagerung installiert keine zusätzlichen Browser-Observer.

## Job- und Diagnosegrenzen

Die sechs kanonischen Lanes, thenable `RmtJobHandle`, kooperative Cancellation, Host-Wartephasen, Timeout, Fortsetzungen und begrenzte terminale History gelten weiter. Ein Adapter kann laufendes synchrones JavaScript nicht zwangsweise abbrechen. Panic-Blocking bleibt ein generisches Jobergebnis; Trust-Verdicts und sichere DOM-Commits bleiben in den Runtime-Services.

`maxDiagnostics` begrenzt gespeicherte Scheduler-Diagnosen standardmäßig auf 200. Nichtnegative sichere ganze Zahlen einschließlich `0` sowie ausdrücklich `Infinity` sind zulässig; ungültige Werte verwenden 200. Die Begrenzung verwirft die ältesten Diagnoseeinträge. `diagnosticsDropped` und `observerErrors` bleiben als kumulative Telemetrie sichtbar. `maxCompletedJobs` begrenzt unabhängig davon die terminale Job-History; vorhandene Handles bleiben nach deren Eviction gültig.

## Serialisierte Verträge erhalten

Die Paketverschiebung ändert keine Renderer-, Portable-, Page-Manifest-, Page-Response-, Page-Wire- oder Resume-Schema-ID. Legacy-Verträge bleiben mindestens in 0.9 und 0.10 unterstützt. Eine Entfernung erfolgt frühestens mit 1.0 nach dokumentierter Migration; 0.11 ist kein automatischer Sunset.

Neue inkompatible Wireformen bekommen eigene IDs. V1-Artefakte werden nicht als V2 umetikettiert. Für neue Initial-Resume-Formen Manifest und Client gemeinsam neu bauen; alte Clients behalten ihre passenden V1-Manifeste. Historische Released-Hashes bleiben erhalten. Die [0.9-SSR-Migration](./ssr-pages.md#attribute-bindings) und das [Renderer-/SSR-ADR](../../development/ADR-XTend-0.9-Renderer-SSR-Resume.md) gelten weiter.

## Build und Nachweis

KernelLab baut aus `rmt-kernel/src/` und den im lokalen Source-Manifest deklarierten Servicequellen. `rmt-kernel/dist/` und Runtime-Bundles sind Ausgaben; die alten Scheduler-Factories sind externe Compat-Quellen, die denselben Kernel komponieren. `xt kernel-lab analyze --json` verändert keine Ausgaben; `xt kernel-lab build --profile clean --write --json` erzeugt die synchronisierten Artefakte, `--check` prüft Drift. Manuelles Bundle-Patching gehört nicht zum produktiven Buildpfad.

Vor dem Cutover sind Kernel-/Host-/Consumer-/Service-/Typ-/Export-/Artefaktgates und die tatsächlich verwendeten Browser-/Worker-/SSR-Pfade zu prüfen. Core-only-Release-Evidence bindet einen sauberen finalen Commit und identische Kandidatenbytes an die gepinnten Node-Lanes sowie alle vorgeschriebenen Core-, Browser-Security-, PHP-/Laravel- und MCP-Gates. Lokale grüne Teilprüfungen ersetzen diese Qualifikation nicht. Authority-Review, FirstRelease-Guard und separate Publish-Freigabe bleiben bestehen.

[Kernel-Topographie](./rmt-kernel-topography-map.md) · [Mainline-Contract und WP-Status](../../development/XTendRMT-Kernel-Mainline-Contract.md) · [0.8-Migration](./rmt-kernel-0-8-migration.md)
