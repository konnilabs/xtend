# RMT scheduler kernel

**English (primary)** | [Deutsch](#deutsch)

<a id="english"></a>

## English

`@ccslabs/xtend-rmt-kernel` contains one scheduler authority and no runtime dependencies. It does not discover host globals, create a default host, or import DOM, motion, application, or tooling services.

### Installation

```bash
npm install @ccslabs/xtend-rmt-kernel
```

Node.js 24 or newer is required. The package is ESM. Compose a host explicitly:

```js
import { createRmtKernelScheduler } from '@ccslabs/xtend-rmt-kernel';

const hostPort = {
  now: () => Date.now(),
  queueMicrotask,
  setTimeout,
  clearTimeout,
  createAbortController: () => new AbortController()
};
const scheduler = createRmtKernelScheduler({ hostPort });
const job = scheduler.schedule({ lane: 'visible', priority: 80 }, () => 'ready');
console.log(await job.result);
```

The host must provide `now`, `queueMicrotask`, `setTimeout`, `clearTimeout`, and `createAbortController`. Animation-frame, idle, and native task dispatch are optional host capabilities. The host owns platform discovery and fallback behavior. A null abort controller is permitted for hosts supporting logical cancellation without a native signal.

Work requests use the six canonical lanes and the `microtask`, `after_paint`, or `idle` strategies. Explicit priorities must be finite numbers from 0 to 100. Invalid lanes, strategies, and priorities fail before a job is created. `isBlocked(request)` supplies generic admission policy; policy objects and legacy option normalization belong in adapters.

`maxCompletedJobs` and `maxDiagnostics` default to 200. Both accept a nonnegative safe integer or explicit `Infinity`; invalid values use 200 and zero disables retention. Diagnostics evict the oldest entry first. `snapshot().telemetry.observerErrors` and `diagnosticsDropped` remain cumulative, including after disposal. Observer failures do not fail scheduled work and stored diagnostics contain no observer exception payload.

Existing `@ccslabs/xtend-rmt/kernel-scheduler` and `@ccslabs/xtend/rmt/kernel-scheduler` entry points provide compatibility for default hosts, legacy requests, and monitor options. New integrations inject a host port directly. Host helpers are available separately from the runtime package at `@ccslabs/xtend-rmt/scheduler-host`. See [mainline migration](../docs/en/rmt-kernel-mainline-migration.md).

The canonical sources are `src/scheduler.js` and `src/scheduler.d.ts`. KernelLab builds the published `dist` artifacts and their deterministic output manifest. Package generation does not authorize release or publication.

### Verification

From the repository checkout:

```bash
npm run test:scoped-package-readmes
```

<a id="deutsch"></a>

## Deutsch

[English](#english) | **Deutsch**

`@ccslabs/xtend-rmt-kernel` enthält eine einzige Scheduler-Autorität und keine Runtime-Abhängigkeiten. Das Paket erkennt keine Host-Globals, erzeugt keinen Default-Host und importiert keine DOM-, Motion-, App- oder Tooling-Services.

### Installation

```bash
npm install @ccslabs/xtend-rmt-kernel
```

Node.js 24 oder neuer wird benötigt. Das Paket verwendet ESM. Der Host wird ausdrücklich komponiert:

```js
import { createRmtKernelScheduler } from '@ccslabs/xtend-rmt-kernel';

const hostPort = {
  now: () => Date.now(),
  queueMicrotask,
  setTimeout,
  clearTimeout,
  createAbortController: () => new AbortController()
};
const scheduler = createRmtKernelScheduler({ hostPort });
const job = scheduler.schedule({ lane: 'visible', priority: 80 }, () => 'ready');
console.log(await job.result);
```

Der Host stellt `now`, `queueMicrotask`, `setTimeout`, `clearTimeout` und `createAbortController` bereit. Animation Frames, Idle Callbacks und native Task-Aufrufe sind optionale Hostfähigkeiten. Plattform-Erkennung und Fallbacks gehören dem Host. Ein null AbortController ist für Hosts mit logischem Abbruch ohne natives Signal zulässig.

Work Requests verwenden die sechs kanonischen Lanes und die Strategien `microtask`, `after_paint` oder `idle`. Explizite Prioritäten sind endliche Zahlen zwischen 0 und 100. Ungültige Lanes, Strategien und Prioritäten werden vor Erzeugung eines Jobs abgewiesen. `isBlocked(request)` liefert generische Admission-Policy; Policyobjekte und Legacy-Normalisierung gehören in Adapter.

`maxCompletedJobs` und `maxDiagnostics` verwenden standardmäßig 200. Beide akzeptieren eine nichtnegative sichere ganze Zahl oder ausdrücklich `Infinity`; ungültige Werte verwenden 200 und null Einträge werden mit `0` gewählt. Diagnoseeinträge werden in Reihenfolge ihres Eingangs verworfen, älteste zuerst. `snapshot().telemetry.observerErrors` und `diagnosticsDropped` bleiben auch nach Dispose kumulativ. Observer-Fehler lassen geplante Arbeit nicht fehlschlagen; gespeicherte Diagnosen enthalten keine Exception-Payload des Observers.

Die bisherigen Einstiege `@ccslabs/xtend-rmt/kernel-scheduler` und `@ccslabs/xtend/rmt/kernel-scheduler` erhalten Default-Hosts, Legacy-Requests und Monitoroptionen als Kompatibilitätskomposition. Neue Integrationen injizieren den Host-Port direkt. Host-Helfer sind getrennt im Runtime-Paket unter `@ccslabs/xtend-rmt/scheduler-host` verfügbar. Siehe [Mainline-Migration](../docs/de/rmt-kernel-mainline-migration.md).

Die kanonischen Quellen sind `src/scheduler.js` und `src/scheduler.d.ts`. KernelLab erzeugt die veröffentlichten `dist`-Artefakte und ihr deterministisches Ausgabemanifest. Paketgenerierung erteilt keine Release- oder Veröffentlichungsfreigabe.

### Verifikation

Im Repository-Checkout:

```bash
npm run test:scoped-package-readmes
```
