# XTend Motion · Maraca

[Deutsch](#deutsch) · [English](#english) · [Orbit 01](../examples/xtend-motion/maraca.mjs)

## Deutsch

Der private ESM-Adapter verbindet eine [XTend-Motion-Szene](../xtend-motion/README.md)
mit einer bereits gestarteten Classic-Maraca-App. Die Animation Engine berechnet die
Einzelwerte. Die App besitzt die Adaptive Motion Policy, den Scheduler und den Renderer.
Der Adapter liest die Policy und gibt nur eigene Bindungen, Jobs und Abos frei.

### Demo starten

Im Repository mit installierten Entwicklungsabhängigkeiten ausführen.

```sh
node examples/xtend-motion/build.mjs
python3 -m http.server 8080 --bind 127.0.0.1
```

[Orbit 01 öffnen](http://127.0.0.1:8080/examples/xtend-motion/maraca.html).
Bei 42 % steht der Zeiger auf 99°, bei 85 % auf 180°. Zurückscrollen und
„Bewegung reduzieren“ einschalten. Die Kapitelanzeige folgt weiter der Position.
Die [RMT-Vorlage](../examples/xtend-motion/orbit.rmt) stellt zwei Surfaces bereit.
Beide Demos nutzen [dieselbe Quelle](../examples/xtend-motion/orbit.motion.json).
Die Maraca-App lädt ausschließlich den geprüften Plan aus dem Build.

### Optionaler Build

Der [Build der Demo](../examples/xtend-motion/build.mjs) nutzt die lokale Arbeitskopie.
Bei installierten Paketen werden Maraca und das Quellmodell des RMT-Compilers
über die öffentlichen Einstiegspunkte übergeben.

```js
import { buildMaracaMotionBundle } from '@ccslabs/xtend-motion-maraca/build';
import { buildMaracaBundleAsync } from '@ccslabs/xtend-maraca';
import { createRmtSourceModel } from '@ccslabs/xtend-compiler/rmt-language/source-model';
import { bindings } from './examples/xtend-motion/bindings.mjs';

const result = await buildMaracaMotionBundle(
  { buildMaracaBundleAsync, createRmtSourceModel },
  { source: 'examples/xtend-motion/orbit.rmt', out: 'examples/xtend-motion/.xtend-build',
    profile: 'production', kernel: 'strict', orchestration: 'strict', hydration: 'strict',
    validation: 'off', transitions: 'off', lazy: 'none', css: 'external' },
  { source: 'examples/xtend-motion/orbit.motion.json', bindings }
);
if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
```

Der Adapter ruft den regulären asynchronen Maraca-Build auf. Dessen Bericht und
Größenbudget gelten weiterhin für das Maraca-Bundle. Zusätzlich entstehen im
explizit angegebenen Ausgabeverzeichnis zwei Dateien.

| Datei | Inhalt |
| --- | --- |
| `xtend.motion.scene-plan.json` | Portabler Plan mit sortierten Kapiteln, Zielnamen und numerischen Keyframes |
| `xtend.motion.report.json` | Build-ID, Profil, Schemata, Quell- und Dateihashes, Größen, verwendete Presets und getrennte Surface-Zuordnungen |

Nur die Anwendung erteilt [lokale Freigaben](../examples/xtend-motion/bindings.mjs).
Der Bericht dient der Prüfung. Die Vorschau liest den Plan ohne HTTP-Cache.
Ein neuer Build entfernt zunächst die eigenen unveränderten Ausgaben und
veröffentlicht den Plan erst nach erfolgreicher Prüfung. Bei Fehlern zeigen
`diagnostics` auf den JSON Pointer und den ursprünglichen UTF-16-Quellbereich.
Ein eigener Ausgabeordner pro gleichzeitig laufendem Build vermeidet Konflikte.

Nur eine Quellspur mit explizitem `"preset": "orbit.fade"` kann statt Frames und
Easing eine kompilierte RMT-Animation übernehmen. Unterstützt sind lineare
Enter-Keyframes für die Deckkraft. Nicht darstellbare Effekte, Spring-Daten und
Timelines werden abgelehnt. Die portable Ausgabe enthält keine Preset-Referenzen.
Die erste Version unterstützt Classic CSR mit aktivem Kernel und Orchestrierung.
PWA-Precache, SSR-Adoption und deklarative RMT-/RMTX-Syntax bleiben außerhalb dieses Schritts.

### Einbindung

Der Adapter startet beim Import keine App. Die [Demo](../examples/xtend-motion/maraca.mjs)
deaktiviert den automatischen Start vor dem Import des generierten Einstiegspunkts.
Das folgende Beispiel nutzt eine stabile App-Wurzel als Scrollbereich des Dokuments.
Die Demo übergibt den umgebenden Artikel als `scrollContainer`.

```js
import { createMaracaMotionHost } from '@ccslabs/xtend-motion-maraca';
import { createMaracaPlanRuntime } from './.xtend-build/runtime/xtend-maraca-plan-runtime.mjs';

export async function connect(createXtendMaraca, root, motionPolicy, plan) {
  const host = createMaracaMotionHost(createMaracaPlanRuntime);
  const app = createXtendMaraca({ createPlanRuntime: host.createPlanRuntime });
  try {
    const boot = await app.boot({ root, motionPolicy });
    if (!boot.ok) throw new Error('Maraca boot failed');
    const scene = host.mountPlan(app.facade, plan, {
      id: 'orbit',
      targets: {
        angle: { surfaceId: 'orbit.dial', property: 'rotate' },
        glow: { surfaceId: 'orbit.glow', property: 'opacity' }
      }
    });
    await scene.ready;
    return { app, scene };
  } catch (error) {
    app.dispose();
    throw error;
  }
}
```

- Eine benannte, verbundene Wurzel, der aktive Kernel-Controller und deklarierte Surfaces sind erforderlich. SSR-Adoption und deklarative Motion-Syntax sind noch nicht unterstützt.
- Bei `root: 'app'` ein Element innerhalb der App als `scrollContainer` übergeben. Eine manuelle Szene erwartet `manualSource`. Die bisherige API `mount()` bleibt für direkt definierte Szenen erhalten.
- Der Scheduler startet die Szene auf `visible`. Ein vorhandenes `onChapter` läuft auf `transition`. Scrollereignisse teilen sich einen Host-Frame, ohne den Anwendungszustand pro Frame zu ändern.
- Pro Surface und CSS-Eigenschaft ist nur eine Bindung vorgesehen. `translateX` und `translateY` teilen sich `translate`. Bei aktiven klassischen Transitions ist `opacity` reserviert.
- `suspend()` pausiert, `await resume()` misst erneut und `refresh()` aktualisiert die Position nach einer Layoutänderung. `snapshot()` zählt Jobs, Kapitel und Bindungen. Frame-Zähler erfassen die vom Adapter angelegte Scrollquelle.
- `scene.dispose()` löst die Szene. Der App-Owner ruft `app.dispose()` auf und beendet die eigene Policy. Für den Rückbau den regulären Maraca-Build aufrufen und Adapterimport, Factory-Übergabe und `mountPlan()` entfernen. Es gibt keine Änderungen am generierten Code.

## English

This private ESM adapter connects an [XTend Motion](../xtend-motion/README.md) scene
to a client-rendered Classic Maraca application. The Animation Engine samples values.
Maraca lends the scheduler, renderer, presentation boundaries and the application's
read-only motion policy. Importing the adapter starts no runtime.

Run the build and HTTP server commands above from the repository root, then open
[Orbit 01](http://127.0.0.1:8080/examples/xtend-motion/maraca.html). Scroll from
42% (99°) to 85% (180°) and back. Reducing motion keeps chapter navigation active.
The [working example](../examples/xtend-motion/maraca.mjs) opts out of automatic
boot before importing the generated entry. It measures the containing article.
The host snippet above measures a stable application root.

The optional Node entry `@ccslabs/xtend-motion-maraca/build` takes the public
Maraca builder and RMT source model as shown above. A Classic CSR build writes
`xtend.motion.scene-plan.json` and an independent `xtend.motion.report.json`
to the explicit output directory. The report binds source, profile, versions,
resolved presets, grants and actual bundle bytes to a build ID. The original
Maraca report and budget still cover the Maraca bundle. The adapter removes
its own unchanged preview before rebuilding and publishes the new plan last.
JSON diagnostics retain the original pointer and zero-based UTF-16 range.
Use separate output directories for concurrent builds.

Only an explicit source-track `preset` can resolve a named compiled RMT fade
with linear enter opacity keyframes. Unsupported effects, springs and timelines
fail validation. The wire plan contains numeric frames. This version excludes
PWA precaching, SSR adoption and declarative RMT/RMTX syntax.

- Supply the host factory to the existing composition. Mount after successful boot on a named, connected root with kernel orchestration and declared surfaces. SSR adoption and declarative syntax are outside this version.
- Pass an inner `scrollContainer` for `root: 'app'` or a `manualSource` for manual scenes. Directly authored scenes can still use `mount()`. The scheduler admits work on `visible` and delivers chapter callbacks on `transition`. Scroll events share a host frame without per-frame state patches.
- Reserve a single writer per property. Both translation axes share one CSS slot. Classic transitions reserve opacity when enabled.
- Call `suspend()`, `await resume()` or `refresh()` as needed. `snapshot()` reports jobs, bindings and chapter changes. Frame counts apply to adapter-created scroll sources.
- Release the binding with `scene.dispose()`. The application owns teardown of the composition and policy. Use the standard Maraca build and omit the adapter import, factory override and mount call to opt out.

### Lokale Prüfung / Local verification

```sh
npm run test:rmt-adaptive-motion
node --test tests/motion/packed_consumer.test.mjs tests/motion/scene_build.test.mjs
# Chromium + ChromeDriver
node --test tests/motion/scene_browser.test.mjs tests/motion/maraca_browser.test.mjs
```

The example resolves the three private packages through a local import map. To
test the same packages from an empty consumer outside the repository, run the
following commands from the repository root.

```sh
consumer=$(mktemp -d)
npm pack ./xtend-animation-engine ./xtend-motion ./xtend-motion-maraca --ignore-scripts --pack-destination "$consumer"
(cd "$consumer" && npm init -y && npm install --offline --ignore-scripts --no-audit --no-fund ./*.tgz)
```
