# x-masonry

x-masonry ist eine öffentliche XTend Komponentenreferenz für Drittanbieter, die die Komponente ohne internes Projektwissen einbinden müssen.

## Was es löst

x-masonry prägt sichtbares Layout oder Medienflächen. Attribute, Slots und Tokens sind stabiler als DOM-Umschreibungen und halten responsive Messungen nachvollziehbar. Die Komponente wird aus `components/xmasonry.js` geladen, über `components/manifest.json` deklariert und über `components/xmasonry.d.ts` typisiert. Damit ist diese Seite ein praktischer Vertrag: Ein Host sieht, welche Attribute stabil sind, welche Events abonniert werden können, welche Methoden aufrufbar sind und welche CSS-Hooks zur Anpassung vorgesehen sind.

Nutze diese Seite, wenn du XTend in eine Produktshell, ein Micro Frontend, eine CMS-Seite oder eine RMT Surface integrierst. Der Fokus liegt auf der öffentlichen Oberfläche und nicht auf internen Details; externe Teams können die Hinweise deshalb direkt als Integrationsbasis verwenden.

## Einsatz

Setze `x-masonry` ein, wenn du das Verhalten aus dem Profil `display` brauchst und eine lokale Web Component mit XTend Theming, Accessibility und Scheduling-Konventionen verwenden möchtest. Das passt besonders gut, wenn der Host framework-neutral bleiben, Komponenten lokal laden und CDN-Abhängigkeiten vermeiden soll.

Drittanbieter sollten zuerst die dokumentierten Attribute, Slots, Events und Methoden verwenden. Wrapper sind möglich, sollten die öffentliche API aber durchreichen und nicht in den Shadow DOM greifen.

## Nicht einsetzen, wenn

Vermeide `x-masonry`, wenn du Verhalten brauchst, das nicht durch die dokumentierte API abgedeckt ist, oder wenn dein Host `xtend-loader.js` und `components/manifest.json` nicht laden kann. Verlasse dich nicht auf private Klassennamen, erzeugte interne Knoten oder nicht gelistete State-Keys. Für Designvarianten sind Tokens, CSS Parts oder Slots stabiler als ein Fork der Laufzeitdatei.

## Laden und registrieren

Lade den XTend Loader einmal pro Seite. Der Loader liest das lokale Manifest und löst `x-masonry` auf `./xmasonry.js` auf. Die Manifest-URL sollte same-origin bleiben, sofern deine Sicherheitsrichtlinie keine andere Quelle erlaubt.

```html
<script type="module" src="/xtend-loader.js" data-manifest="/components/manifest.json"></script>
<x-masonry id="demo-xmasonry"
  columns="demo"
  gap="demo"
  save-positions="demo">
  x-masonry content
</x-masonry>
```

## Beispiele

Das Integrationsbeispiel zeigt das Host-Muster: Element abfragen, das erste öffentliche Event abonnieren, sofern eines existiert, und eine öffentliche Methode erst nach dem Upgrade aufrufen. So bleiben Hydration und RMT-Materialisierung nachvollziehbar.

```js
const component = document.querySelector('x-masonry');
component.addEventListener('masonry-layout', (event) => {
  console.log('masonry-layout', event.detail);
});
if ('snapshot' in component) {
  component.snapshot();
}
```

Für produktive Oberflächen sollten IDs stabil bleiben, wenn State-Keys oder Diagnoseeinträge `<id>` enthalten. Stabile IDs machen Ereignisprotokolle, RMT Schedules und Browser-Tests zwischen Deployments vergleichbar.

## API-Referenz

Attribute:
- `columns`
- `gap`
- `save-positions`

Events:
- `masonry-layout`

Methoden:
- `snapshot()`

Slots:
- Keine benannten Slots; nutze den Standardinhalt, wenn die Komponente Kinder rendert.

CSS Parts:
- `root`
- `grid`
- `toggle-icon`
- `control`
- `icon`

CSS Custom Properties:
- `--masonry-reserved-block-size`
- `--xtend-layout-reserved-block-size`
- `--masonry-columns`
- `--masonry-gap`
- `--xtend-layout-gap`
- `--card-bg`
- `--xtend-layout-surface`
- `--card-border`
- `--xtend-layout-border-color`
- `--card-padding`
- `--xtend-layout-spacing`
- `--card-shadow`
- `--xtend-layout-elevation`
- `--card-shadow-hover`
- `--xtend-layout-elevation-hover`
- `--border-radius`

## Integrationshinweise

- UX-Profil: `xtend.component.layout-display-media-ux-profile.v1`.
- State-Key: `xmasonry-state-<id>`.
- RMT contract: `xtend.rmt.component-contract.v1`.
- Performance profile: `xtend.performance.component-profile.v1`.

RMT Hosts sollten die Komponente als Custom-Element-Grenze behandeln: Attribute werden als Component Props gesetzt, DOM-Events werden an Commands gebunden, und Scheduling-Metadaten bleiben außerhalb der Komponente. Reine HTML-Hosts verwenden dieselben Attribute und Events ohne RMT Compiler.

Theming sollte zuerst über XTend Design Tokens laufen. CSS Parts sind für gezieltes Skinning freigegebener Controls gedacht, während CSS Custom Properties breitere Anpassungen an Farbe, Abstand, Radius und Bewegung abdecken. Accessibility-Hooks wie Labels, Live-Regionen und Fokusverhalten sollten beim Komponieren erhalten bleiben.

## Fehlerbehebung

- Wenn `x-masonry` nicht upgradet, prüfe, ob `xtend-loader.js` geladen wurde und `components/manifest.json` `x-masonry` enthält.
- Wenn Events fehlen, lausche erst nach `customElements.whenDefined('x-masonry')` und prüfe, ob die Interaktion deaktiviert oder durch Validierung blockiert ist.
- Wenn Styling nicht greift, nutze dokumentierte CSS Variablen und Parts; Shadow-DOM-Interna sind absichtlich nicht stabil.
- Wenn ein RMT Host veralteten Zustand rendert, prüfe zuerst State-Key und Schedule Records aus dieser Seite.

## Nächste Schritte

- [Komponenten-Entwicklung](../components.md)
- [Public Component Types](../public-component-types.md)
- [RMT Component Primitives](../rmt-vnext-component-primitives.md)


## Native RMTX-Integration (Profil 8)

`x-masonry` hat im verwalteten Katalog die Rolle **ui**. Werte und Events bleiben an den tatsächlichen Surfacebesitzer und dessen Generation gebunden.

| Bereich | Zugelassene Member |
| --- | --- |
| Attribute | `columns`, `gap`, `save-positions` |
| Properties | `items`, `order`, `collapsed` |
| Events | `masonry-layout`, `masonry-change-requested`, `masonry-persist-requested` |
| Commands | `snapshot` |
| Slots | `default` |
| Hostfähigkeiten | `component.snapshot`, `layout.measure`, `layout.bind` |

Ausschnitt innerhalb einer `RMT.View` mit einem tatsächlichen verwalteten Host:

```rmtx-fragment
<RMT.Component tag="x-masonry" ref="view" attributes={{ columns: '2', gap: '1rem' }} properties={{ items: [] }} />
```

Kontrollierte Felder: `items`, `order`, `collapsed`. Weitere Anforderungen und ein vollständiges Beispiel stehen unter [native RMTX-Komponenten](../rmtx-native-components.md).
