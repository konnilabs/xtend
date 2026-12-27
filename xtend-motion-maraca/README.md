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
node xtend-builder/bin/xt maraca build examples/xtend-motion/orbit.rmt \
  --out examples/xtend-motion/.xtend-build --profile production --lazy none \
  --css external --kernel strict --orchestration strict --hydration strict \
  --validation off --transitions off
python3 -m http.server 8080 --bind 127.0.0.1
```

[Orbit 01 öffnen](http://127.0.0.1:8080/examples/xtend-motion/maraca.html).
Bei 42 % steht der Zeiger auf 99°, bei 85 % auf 180°. Zurückscrollen und
„Bewegung reduzieren“ einschalten. Die Kapitelanzeige folgt weiter der Position.
Die [RMT-Vorlage](../examples/xtend-motion/orbit.rmt) stellt zwei Surfaces bereit.
Die App verwendet den [Szenenplan der Standalone-Demo](../examples/xtend-motion/plan.mjs).

### Einbindung

Der Adapter startet beim Import keine App. Die [Demo](../examples/xtend-motion/maraca.mjs)
deaktiviert den automatischen Start vor dem Import des generierten Einstiegspunkts.
Das folgende Beispiel nutzt eine stabile App-Wurzel als Scrollbereich des Dokuments.
Die Demo misst stattdessen den umgebenden Artikel mit einer eigenen Quelle.

```js
import { createMaracaMotionHost } from '@ccslabs/xtend-motion-maraca';
import { createMaracaPlanRuntime } from './.xtend-build/runtime/xtend-maraca-plan-runtime.mjs';

export async function connect(createXtendMaraca, root, motionPolicy, plan) {
  const host = createMaracaMotionHost(createMaracaPlanRuntime);
  const app = createXtendMaraca({ createPlanRuntime: host.createPlanRuntime });
  try {
    const boot = await app.boot({ root, motionPolicy });
    if (!boot.ok) throw new Error('Maraca boot failed');
    const scene = host.mount(app.facade, {
      id: 'orbit', plan, source: { kind: 'scroll', root: 'document' },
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
- Für einen Scrollcontainer in der App `root: 'app'` und die `containerId` einer darin liegenden Surface angeben. Eine eigene `ProgressSource` kann alternativ die Position liefern.
- Der Scheduler startet die Szene auf `visible`. Ein vorhandenes `onChapter` läuft auf `transition`. Scrollereignisse teilen sich einen Host-Frame, ohne den Anwendungszustand pro Frame zu ändern.
- Pro Surface und CSS-Eigenschaft ist nur eine Bindung vorgesehen. `translateX` und `translateY` teilen sich `translate`. Bei aktiven klassischen Transitions ist `opacity` reserviert.
- `suspend()` pausiert, `await resume()` misst erneut und `refresh()` aktualisiert die Position nach einer Layoutänderung. `snapshot()` zählt Jobs, Kapitel und Bindungen. Frame-Zähler erfassen die vom Adapter angelegte Scrollquelle.
- `scene.dispose()` löst die Szene. Der App-Owner ruft `app.dispose()` auf und beendet die eigene Policy. Ohne Motion entfallen Adapterimport, Factory-Übergabe und `mount()`. Es gibt keine Änderungen am generierten Code.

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
The shorter example above measures a stable application root.

- Supply the host factory to the existing composition. Mount after successful boot on a named, connected root with kernel orchestration and declared surfaces. SSR adoption and declarative syntax are outside this version.
- Use `root: 'app'` with a nested surface's `containerId` or pass a custom progress source. The scheduler admits work on `visible` and delivers chapter callbacks on `transition`. Scroll events share a host frame without per-frame state patches.
- Reserve a single writer per property. Both translation axes share one CSS slot. Classic transitions reserve opacity when enabled.
- Call `suspend()`, `await resume()` or `refresh()` as needed. `snapshot()` reports jobs, bindings and chapter changes. Frame counts apply to adapter-created scroll sources.
- Release the binding with `scene.dispose()`. The application owns teardown of the composition and policy. Omit the adapter import, factory override and mount call to opt out.

### Lokale Prüfung / Local verification

```sh
npm run test:rmt-adaptive-motion
node --test tests/motion/packed_consumer.test.mjs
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
