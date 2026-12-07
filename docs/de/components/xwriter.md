# x-writer

x-writer ist eine öffentliche XTend Komponentenreferenz für Drittanbieter, die die Komponente ohne internes Projektwissen einbinden müssen.

## Was es löst

x-writer ist auf Formularlogik ausgerichtet. Validierungsereignisse, formulargebundener Zustand sowie Attribute wie disabled oder required sind Teil der öffentlichen Integrationsfläche. Die Komponente wird aus `components/xwriter.js` geladen, über `components/manifest.json` deklariert und über `components/xwriter.d.ts` typisiert. Damit ist diese Seite ein praktischer Vertrag: Ein Host sieht, welche Attribute stabil sind, welche Events abonniert werden können, welche Methoden aufrufbar sind und welche CSS-Hooks zur Anpassung vorgesehen sind.

Nutze diese Seite, wenn du XTend in eine Produktshell, ein Micro Frontend, eine CMS-Seite oder eine RMT Surface integrierst. Der Fokus liegt auf der öffentlichen Oberfläche und nicht auf internen Details; externe Teams können die Hinweise deshalb direkt als Integrationsbasis verwenden.

## Einsatz

Setze `x-writer` ein, wenn du das Verhalten aus dem Profil `form, stateful` brauchst und eine lokale Web Component mit XTend Theming, Accessibility und Scheduling-Konventionen verwenden möchtest. Das passt besonders gut, wenn der Host framework-neutral bleiben, Komponenten lokal laden und CDN-Abhängigkeiten vermeiden soll.

Drittanbieter sollten zuerst die dokumentierten Attribute, Slots, Events und Methoden verwenden. Wrapper sind möglich, sollten die öffentliche API aber durchreichen und nicht in den Shadow DOM greifen.

## Nicht einsetzen, wenn

Vermeide `x-writer`, wenn du Verhalten brauchst, das nicht durch die dokumentierte API abgedeckt ist, oder wenn dein Host `xtend-loader.js` und `components/manifest.json` nicht laden kann. Verlasse dich nicht auf private Klassennamen, erzeugte interne Knoten oder nicht gelistete State-Keys. Für Designvarianten sind Tokens, CSS Parts oder Slots stabiler als ein Fork der Laufzeitdatei.

## Laden und registrieren

Lade den XTend Loader einmal pro Seite. Der Loader liest das lokale Manifest und löst `x-writer` auf `./xwriter.js` auf. Die Manifest-URL sollte same-origin bleiben, sofern deine Sicherheitsrichtlinie keine andere Quelle erlaubt.

```html
<script type="module" src="/xtend-loader.js" data-manifest="/components/manifest.json"></script>
<x-writer id="demo-xwriter"
  storage-key="demo"
  api="demo"
  method="demo"
  autosave="demo">
  <span slot="label">Demo label</span>
  <span slot="hint">Helpful context</span>
  <span slot="error">Validation message</span>
</x-writer>
```

## Beispiele

Das Integrationsbeispiel zeigt das Host-Muster: Element abfragen, das erste öffentliche Event abonnieren, sofern eines existiert, und eine öffentliche Methode erst nach dem Upgrade aufrufen. So bleiben Hydration und RMT-Materialisierung nachvollziehbar.

```js
const component = document.querySelector('x-writer');
component.addEventListener('writer:change', (event) => {
  console.log('writer:change', event.detail);
});
if ('getHTML' in component) {
  component.getHTML();
}
```

Für produktive Oberflächen sollten IDs stabil bleiben, wenn State-Keys oder Diagnoseeinträge `<id>` enthalten. Stabile IDs machen Ereignisprotokolle, RMT Schedules und Browser-Tests zwischen Deployments vergleichbar.

## API-Referenz

Attribute:
- `storage-key`
- `api`
- `method`
- `autosave`

Events:
- `writer:change`
- `writer:save`
- `writer:error`
- `writer:autosave`
- `writer:export`

Methoden:
- `getHTML()`
- `getText()`
- `getMarkdown()`
- `reset()`
- `focus()`
- `exportMarkdown()`
- `exportHTML()`
- `save(isAutosave?: boolean)`

Slots:
- `label`
- `hint`
- `error`

CSS Parts:
- Keine öffentlichen CSS Parts in der aktuellen Laufzeit erkannt.

CSS Custom Properties:
- `--form-background`
- `--text-color`
- `--primary-color`
- `--editor-bg`

## Integrationshinweise

- UX-Profil: `xtend.component.form-control-ux-profile.v1`.
- State-Key: `xwriter-content`.
- RMT contract: `xtend.rmt.component-contract.v1`.
- Performance profile: `xtend.performance.component-profile.v1`.
- RMT schedules: `component.visible.mount`, `component.idle.hydrate`, `ui.user-blocking.input`, `a11y.announce`, `diagnostics.snapshot`.

RMT Hosts sollten die Komponente als Custom-Element-Grenze behandeln: Attribute werden als Component Props gesetzt, DOM-Events werden an Commands gebunden, und Scheduling-Metadaten bleiben außerhalb der Komponente. Reine HTML-Hosts verwenden dieselben Attribute und Events ohne RMT Compiler.

Theming sollte zuerst über XTend Design Tokens laufen. CSS Parts sind für gezieltes Skinning freigegebener Controls gedacht, während CSS Custom Properties breitere Anpassungen an Farbe, Abstand, Radius und Bewegung abdecken. Accessibility-Hooks wie Labels, Live-Regionen und Fokusverhalten sollten beim Komponieren erhalten bleiben.

## Fehlerbehebung

- Wenn `x-writer` nicht upgradet, prüfe, ob `xtend-loader.js` geladen wurde und `components/manifest.json` `x-writer` enthält.
- Wenn Events fehlen, lausche erst nach `customElements.whenDefined('x-writer')` und prüfe, ob die Interaktion deaktiviert oder durch Validierung blockiert ist.
- Wenn Styling nicht greift, nutze dokumentierte CSS Variablen und Parts; Shadow-DOM-Interna sind absichtlich nicht stabil.
- Wenn ein RMT Host veralteten Zustand rendert, prüfe zuerst State-Key und Schedule Records aus dieser Seite.

## Nächste Schritte

- [Komponenten-Entwicklung](../components.md)
- [Public Component Types](../public-component-types.md)
- [RMT Component Primitives](../rmt-vnext-component-primitives.md)


## Native RMTX-Integration (Profil 8)

`x-writer` hat im verwalteten Katalog die Rolle **ui**. Werte und Events bleiben an den tatsächlichen Surfacebesitzer und dessen Generation gebunden.

| Bereich | Zugelassene Member |
| --- | --- |
| Attribute | — |
| Properties | `value` |
| Events | `writer:change`, `writer:save`, `writer:error`, `writer:autosave`, `writer:export`, `writer:link-requested` |
| Commands | `focus`, `reset`, `save`, `exportHTML`, `exportMarkdown`, `getHTML`, `getText`, `getMarkdown` |
| Slots | — |
| Hostfähigkeiten | `component.command`, `component.snapshot`, `focus.request`, `html.sanitize`, `writer.export`, `writer.markdown`, `writer.save`, `writer.storage`, `resource.image` |

Ausschnitt innerhalb einer `RMT.View` mit einem tatsächlichen verwalteten Host:

```rmtx-fragment
<RMT.Component tag="x-writer" ref="view" properties={{ value: 'Draft text' }} />
```

Kontrollierte Felder: `value`. Weitere Anforderungen und ein vollständiges Beispiel stehen unter [native RMTX-Komponenten](../rmtx-native-components.md).
