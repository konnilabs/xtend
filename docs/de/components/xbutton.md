# x-button

x-button ist eine öffentliche XTend Komponentenreferenz für Drittanbieter, die die Komponente ohne internes Projektwissen einbinden müssen.

## Was es löst

x-button ist als interactive klassifiziert. Die dokumentierten Attribute, Ereignisse und Methoden bilden den stabilen Vertrag. Die Komponente wird aus `components/xbutton.js` geladen, über `components/manifest.json` deklariert und über `components/xbutton.d.ts` typisiert. Damit ist diese Seite ein praktischer Vertrag: Ein Host sieht, welche Attribute stabil sind, welche Events abonniert werden können, welche Methoden aufrufbar sind und welche CSS-Hooks zur Anpassung vorgesehen sind.

Nutze diese Seite, wenn du XTend in eine Produktshell, ein Micro Frontend, eine CMS-Seite oder eine RMT Surface integrierst. Der Fokus liegt auf der öffentlichen Oberfläche und nicht auf internen Details; externe Teams können die Hinweise deshalb direkt als Integrationsbasis verwenden.

## Einsatz

Setze `x-button` ein, wenn du das Verhalten aus dem Profil `interactive` brauchst und eine lokale Web Component mit XTend Theming, Accessibility und Scheduling-Konventionen verwenden möchtest. Das passt besonders gut, wenn der Host framework-neutral bleiben, Komponenten lokal laden und CDN-Abhängigkeiten vermeiden soll.

Drittanbieter sollten zuerst die dokumentierten Attribute, Slots, Events und Methoden verwenden. Wrapper sind möglich, sollten die öffentliche API aber durchreichen und nicht in den Shadow DOM greifen.

## Nicht einsetzen, wenn

Vermeide `x-button`, wenn du Verhalten brauchst, das nicht durch die dokumentierte API abgedeckt ist, oder wenn dein Host `xtend-loader.js` und `components/manifest.json` nicht laden kann. Verlasse dich nicht auf private Klassennamen, erzeugte interne Knoten oder nicht gelistete State-Keys. Für Designvarianten sind Tokens, CSS Parts oder Slots stabiler als ein Fork der Laufzeitdatei.

## Laden und registrieren

Lade den XTend Loader einmal pro Seite. Der Loader liest das lokale Manifest und löst `x-button` auf `./xbutton.js` auf. Die Manifest-URL sollte same-origin bleiben, sofern deine Sicherheitsrichtlinie keine andere Quelle erlaubt.

```html
<script type="module" src="/xtend-loader.js" data-manifest="/components/manifest.json"></script>
<x-button id="demo-xbutton"
  disabled
  label="Demo"
  variant="primary"
  size="large">
  x-button content
</x-button>
```

## Beispiele

Das Integrationsbeispiel zeigt das Host-Muster: Element abfragen, das erste öffentliche Event abonnieren, sofern eines existiert, und eine öffentliche Methode erst nach dem Upgrade aufrufen. So bleiben Hydration und RMT-Materialisierung nachvollziehbar.

```js
const component = document.querySelector('x-button');
component.addEventListener('loading-start', (event) => {
  console.log('loading-start', event.detail);
});
if ('getPerformanceBudget' in component) {
  component.getPerformanceBudget();
}
```

Für produktive Oberflächen sollten IDs stabil bleiben, wenn State-Keys oder Diagnoseeinträge `<id>` enthalten. Stabile IDs machen Ereignisprotokolle, RMT Schedules und Browser-Tests zwischen Deployments vergleichbar.

## API-Referenz

Attribute:
- `disabled`
- `label`
- `data-label`
- `variant`
- `size`
- `icon`
- `icon-name`
- `icon-pack`
- `loading`
- `overlay`
- `aria-label`
- `aria-busy`

Events:
- `loading-start`
- `loading-end`
- `click`
- `focus`
- `blur`
- `button-interaction`
- `button-performance-measured`
- `xtend-command`

Methoden:
- `getPerformanceBudget()`
- `getInteractionBudget()`
- `snapshotPerformance()`
- `setLoading(loading: boolean, options?: { sync?: boolean })`

Slots:
- `default`

CSS Parts:
- `button`
- `icon`
- `label`
- `label-fallback`
- `spinner`

CSS Custom Properties:
- `--xtend-button-surface`
- `--xtend-surface-control`
- `--xtend-surface-panel`
- `--xtend-surface-muted`
- `--xtend-button-text`
- `--button-text-color`
- `--xtend-text-primary`
- `--xtend-text`
- `--xtend-button-primary-surface`
- `--xtend-color-action`
- `--xtend-color-primary`
- `--xtend-button-primary-text`
- `--xtend-text-on-action`
- `--xtend-color-accent`
- `--xtend-button-secondary-surface`
- `--xtend-surface-inset`

## Integrationshinweise

- RMT contract: `xtend.rmt.component-contract.v1`.
- Performance profile: `xtend.performance.component-profile.v1`.
- RMT schedules: `component.visible.mount`, `component.visible.hydrate`, `ui.user-blocking.interaction`, `a11y.user-blocking.preference`, `diagnostics.snapshot`.

RMT Hosts sollten die Komponente als Custom-Element-Grenze behandeln: Attribute werden als Component Props gesetzt, DOM-Events werden an Commands gebunden, und Scheduling-Metadaten bleiben außerhalb der Komponente. Reine HTML-Hosts verwenden dieselben Attribute und Events ohne RMT Compiler.

Theming sollte zuerst über XTend Design Tokens laufen. CSS Parts sind für gezieltes Skinning freigegebener Controls gedacht, während CSS Custom Properties breitere Anpassungen an Farbe, Abstand, Radius und Bewegung abdecken. Accessibility-Hooks wie Labels, Live-Regionen und Fokusverhalten sollten beim Komponieren erhalten bleiben.

## Fehlerbehebung

- Wenn `x-button` nicht upgradet, prüfe, ob `xtend-loader.js` geladen wurde und `components/manifest.json` `x-button` enthält.
- Wenn Events fehlen, lausche erst nach `customElements.whenDefined('x-button')` und prüfe, ob die Interaktion deaktiviert oder durch Validierung blockiert ist.
- Wenn Styling nicht greift, nutze dokumentierte CSS Variablen und Parts; Shadow-DOM-Interna sind absichtlich nicht stabil.
- Wenn ein RMT Host veralteten Zustand rendert, prüfe zuerst State-Key und Schedule Records aus dieser Seite.

## Nächste Schritte

- [Komponenten-Entwicklung](../components.md)
- [Public Component Types](../public-component-types.md)
- [RMT Component Primitives](../rmt-vnext-component-primitives.md)

## Sicherheit und Aktualisierung von Icon-Eingaben

Für lokale Icons sind `icon-name` und `icon-pack` vorgesehen. Ältere SVG-Eingaben über `icon` verwenden dieselbe Geometrie-Allowlist wie XIcon; beliebiges HTML, Event-Handler und externe SVG-Ressourcen werden nicht übernommen. Root-Präsentationsattribute wie `fill` und `stroke` bleiben unterstützt. Bild-URLs werden an einem nativen Bildelement gesetzt und nicht in HTML interpoliert. Ausführbare Schemes und Data-URLs ohne Bildformat werden abgewiesen.

Die Button-Hülle entsteht nativ im DOM. Die Icon-Auswahl ist synchron; Änderungen an Label, Variante oder Busy-State erhalten Icon, natives Steuerelement und Default-Slot. Kein verzögerter Import überschreibt eine neuere Auswahl. Labels bleiben Text. Öffentliche Parts, Slots, Events und RMT-Commands bleiben unverändert.


## Native RMTX-Integration (Profil 8)

`x-button` hat im verwalteten Katalog die Rolle **ui**. Werte und Events bleiben an den tatsächlichen Surfacebesitzer und dessen Generation gebunden.

| Bereich | Zugelassene Member |
| --- | --- |
| Attribute | `label`, `data-label`, `text`, `variant`, `size`, `icon`, `icon-name`, `icon-pack`, `aria-label`, `aria-busy`, `disabled`, `loading`, `overlay` |
| Properties | `title` |
| Events | `loading-start`, `loading-end`, `click`, `focus`, `blur`, `button-interaction` |
| Commands | `focus`, `setLoading` |
| Slots | `default` |
| Hostfähigkeiten | `component.command`, `focus.request`, `resource.icon` |

Ausschnitt innerhalb einer `RMT.View` mit einem tatsächlichen verwalteten Host:

```rmtx-fragment
<RMT.Component tag="x-button" ref="view" attributes={{ label: 'Save', variant: 'primary' }} />
```

Kontrollierte Felder: `disabled`, `loading`. Weitere Anforderungen und ein vollständiges Beispiel stehen unter [native RMTX-Komponenten](../rmtx-native-components.md).
