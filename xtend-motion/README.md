# XTend Motion

[Deutsch](#deutsch) · [English](#english) · [Orbit 01](../examples/xtend-motion/index.html)

## Deutsch

Die [Animation Engine](../xtend-animation-engine/README.md) berechnet einzelne Zahlenwerte.
XTend Motion ordnet Spuren und Kapitel einer gemeinsamen Position zu. Beide Pakete sind
privat und eigenständig installierbar. Der RMT-Kernel und die vorhandene
AnimationEngine-Runtime laden diese Pakete nicht.

### Lokal ausprobieren

Im Repository mit Node 24.18.0 und npm 11.17.0 die folgenden Befehle ausführen.
Die beiden Tarballs an einen leeren Consumer übergeben. Die Versionsnummer folgt
dem Checkout und bezeichnet keine Veröffentlichung.

```sh
consumer=$(mktemp -d)
npm pack ./xtend-animation-engine ./xtend-motion --ignore-scripts --pack-destination "$consumer"
(cd "$consumer" && npm init -y && npm install --offline --ignore-scripts --no-audit --no-fund ./*.tgz)
python3 -m http.server 8080 --bind 127.0.0.1
```

Die Demo verwendet dieselben ESM-Dateien über eine lokale Import Map.
[Standalone](http://127.0.0.1:8080/examples/xtend-motion/),
[Scrollcontainer](http://127.0.0.1:8080/examples/xtend-motion/?root=element) und
[RMT-Host](http://127.0.0.1:8080/examples/xtend-motion/?host=rmt&start=0.42)
verwenden [denselben Szenenplan](../examples/xtend-motion/plan.mjs).
Bei 42 % steht der Zeiger auf 99°, bei 85 % auf 180°. Vier Sekunden warten und zu
42 % zurückscrollen. Die ursprüngliche Position kehrt direkt zurück. Im RMT-Beispiel
die Bewegung reduzieren, weiterscrollen und erneut einschalten. Kapitel und Fokus
bleiben nutzbar. Über einen Kapitel-Link und die Zurück-Taste den Restore prüfen.

### Portabler Szenenplan v1

`@ccslabs/xtend-motion/scene-plan` validiert reine JSON-Daten und liefert eine
tief eingefrorene Kopie. Die [Orbit-Quelle](../examples/xtend-motion/orbit.motion.json)
zeigt einen vollständigen Plan. Die Kapitel und Spuren einer validierten Szene
passen direkt zu `createMotionScene`. Die Anwendung stellt Quelle und Ziele bereit.

```js
import { validateMotionScenePlan } from '@ccslabs/xtend-motion/scene-plan';

const document = validateMotionScenePlan(JSON.parse(text));
const wire = JSON.stringify(document);
const orbit = document.scenes.find(scene => scene.id === 'orbit');
```

- `xtend.motion.scene-plan.v1` verlangt eindeutige Szenen-IDs. Jede Szene hat eine manuelle Quelle oder eine Scrollquelle mit `document` oder `app` als Root. `reducedMotion: "static"` belässt die Darstellung bei den statischen Host-Styles. Die Kapitel bleiben aktiv.
- `targets` benennt lokale Schreibziele. Jedes Ziel hat genau eine Eigenschaft. Direkt aneinander anschließende Spuren sind erlaubt. Kapitel teilen das gesamte Intervall von 0 bis 1 lückenlos auf.
- `rotate` verwendet `deg`, `translateX` und `translateY` verwenden `px`, `scale` und `opacity` verwenden `number`. Für Deckkraft gilt der Bereich 0 bis 1. `rotateY`, CSS-Ausdrücke, Selektoren, Callbacks und Host-Rechte sind ausgeschlossen.
- Entweder `from` und `to` oder numerische `frames` mit streng steigenden Offsets von 0 bis 1 angeben. Die Ausgabe enthält immer Frames. Easing unterstützt `linear`, `ease-in-out` (Smoothstep) und numerische Samples von 0 bis 1.
- `MotionScenePlanError.code` und `.path` zeigen auf die ursprüngliche Eingabe per JSON Pointer. Die [Maraca-Anbindung](../xtend-motion-maraca/README.md) ergänzt Quellbereiche und prüft die Surface-Freigaben.

### Manuelle Position

```js
import { createManualSource, createMotionScene } from '@ccslabs/xtend-motion';

const source = createManualSource();
const plan = {
  chapters: [
    { id: 'intro', range: [0, 0.2] },
    { id: 'product', range: [0.2, 0.6] },
    { id: 'details', range: [0.6, 1] }
  ],
  tracks: [{
    id: 'turn', target: 'angle', range: [0.2, 0.6],
    frames: [{ offset: 0, value: 0 }, { offset: 1, value: 180 }]
  }]
};
const scene = createMotionScene(plan, {
  source, targets: { angle: () => ({ write: angle => console.log(angle) }) },
  onChapter: id => console.log(id)
});
for (const p of [0.42, 0.85, 0.42]) source.setProgress(p);
scene.release();
```

Kapitel decken 0 bis 1 lückenlos ab. Der linke Rand gehört zum neuen Kapitel,
das letzte schließt 1 ein. Beim Binden wird das aktuelle Kapitel einmal gemeldet,
danach nur ein Wechsel. Jeder Zielname steht für genau eine lokal freigegebene
Eigenschaft. Pro Ziel sind überlappende Spuren unzulässig. Vor dem ersten Abschnitt
gilt sein Anfangswert. In Lücken und nach dem Ende bleibt der letzte Endwert
stehen. Bei gleichem Rand gewinnt die beginnende Spur. Zahlentoleranz in den
Tests ist 1e-9, im Browser wegen ganzzahliger Scrollpixel 1°.

### Scrollen und Anwendungsdienste

```js
import { createStyleOutput } from '@ccslabs/xtend-animation-engine';
import { createMotionScene } from '@ccslabs/xtend-motion';
import { createScrollSource } from '@ccslabs/xtend-motion/scroll';

export function mount(plan, container, dial, motionPolicy) {
  return createMotionScene(plan, {
    source: createScrollSource({ container }),
    motionPolicy,
    targets: { angle: () => createStyleOutput(dial, 'rotate') }
  });
}
```

`container` ist die stabile äußere Szene. Der optionale `root` ist das Dokument
oder ein umschließendes Scrollelement. Bei 0 liegt die Oberkante der Szene
an der inneren Oberkante des sichtbaren Bereichs, bei 1 treffen die Unterkanten
aufeinander. Ein leerer Bereich gibt die dekorativen Ausgaben frei. CSS und HTML
liefern die statische Darstellung. Die Quelle bündelt Änderungen pro Host-Frame.
`scene.setSource(source)` übernimmt sofort den neuen Stand, `scene.refresh()`
misst erneut. Bei einem Fehler im Ziel muss die Anwendung nach der Freigabe neu binden.

Die App kann direkt die Instanz aus `createRmtMotionPolicyRuntime()` übergeben.
Die Szene liest nur `getSnapshot()` und `subscribe()`. Ohne App-Policy beobachtet
die Scrollquelle die Systempräferenz. Bei Reduktion bleiben die Kapitel aktiv.
Eine Zielfabrik liefert bei Rückkehr eine neue Ausgabe. Ein eigenes Ziel sollte
den statischen Zustand in `release()` wiederherstellen. Der [Beispielhost](../examples/xtend-motion/rmt.mjs)
zeigt die Einbindung von Renderer, Page-Client und gemeinsamem Scheduler-Host.
Die Szene meldet mit `diagnostics: true` über `getDiagnostics()` nur Zähler und den
Reduktionsgrund. Zum Abbau `scene.release()` aufrufen. Für die Rückkehr zur alten
Anwendung genügen das Entfernen der optionalen Bindung und ihrer Importe.

## English

Use the [Animation Engine](../xtend-animation-engine/README.md) for a single numeric
track and XTend Motion to coordinate tracks, chapters and progress sources. The
private packages are separate from the RMT runtime and kernel. Run the shell block
above from the repo root to install both local tarballs offline in a fresh consumer
and serve Orbit 01. The demo maps the same ESM files locally. Open the standalone,
element or RMT links above. Seek to 42%, then 85%, wait four seconds and return to
42%. Expect 99°, 180°, 99°. Toggle reduced motion in the host, scroll, restore full
motion and check history navigation with Back.

### Portable scene plan v1

Use `validateMotionScenePlan` from `@ccslabs/xtend-motion/scene-plan` on parsed
JSON. See [Orbit](../examples/xtend-motion/orbit.motion.json) and the validation
snippet above. The result is a frozen, canonical `xtend.motion.scene-plan.v1`
document. Pass a selected scene directly to `createMotionScene` with local source
and output bindings. Scroll roots are `document` or `app`. Manual scenes use a
host-supplied source. Static reduction keeps the underlying styles and chapter
navigation. No host capabilities travel with a scene.

Each target represents a single property with disjoint track intervals. Use
`deg` for rotate, `px` for translateX/Y and `number` for scale or opacity (0–1).
Supply either endpoints or ordered numeric keyframes. Endpoint shorthand expands
to frames. Unsupported versions, selectors, 3D rotations and executable fields
fail with a diagnostic code and JSON Pointer into the original input. The
[Maraca adapter](../xtend-motion-maraca/README.md) checks host grants separately.

The manual example drives a scene without scrolling. Chapters partition the unit interval,
include their start and exclude their end except for 1. The initial chapter is
reported once. Jumps report only the destination if it changed. Each target is a
local factory for a single property. Tracks sharing one target must not overlap.
The initial value applies before the first track. Hold the previous endpoint in
gaps and after the last track. A new track wins at its exact start. Numeric tests
use a 1e-9 tolerance. Browser tests allow 1° for pixel rounding.

The second JS example uses the scroll entry. Measure an untransformed wrapper
against the document or a containing element supplied as `root`. Progress runs
from top alignment to bottom alignment. Empty ranges and reduced motion release
decorative outputs. Provide readable HTML and CSS and restore custom outputs in
`release()`. The scroll source observes the system preference unless the app
supplies a policy reader from `createRmtMotionPolicyRuntime()`. The host retains
ownership of its policy, renderer and clock. See the optional RMT example above.
Use `setSource()` to replace the current source, `refresh()` after layout changes
and `release()` on unmount. An output failure closes the scene. Bind it again
after fixing the target. Remove the optional imports and binding to revert.

## Tests

```sh
npm run test:rmt-adaptive-motion
node --test tests/motion/packed_consumer.test.mjs
node --test tests/motion/scene_browser.test.mjs
```

Der letzte Test benötigt Chromium und den passenden ChromeDriver.
The last test requires Chromium and a matching ChromeDriver.
