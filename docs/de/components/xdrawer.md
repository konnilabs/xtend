# x-drawer

x-drawer ist eine öffentliche XTend Komponentenreferenz für Drittanbieter, die die Komponente ohne internes Projektwissen einbinden müssen.

## Was es löst

x-drawer nimmt an Navigation teil. Route-Zustand, aktive Markierung und Router-Ereignisse bleiben explizit, damit ein Host Verlauf, Fokus und Ansagen synchron halten kann. Die Komponente wird aus `components/xdrawer.js` geladen, über `components/manifest.json` deklariert und über `components/xdrawer.d.ts` typisiert. Damit ist diese Seite ein praktischer Vertrag: Ein Host sieht, welche Attribute stabil sind, welche Events abonniert werden können, welche Methoden aufrufbar sind und welche CSS-Hooks zur Anpassung vorgesehen sind.

Nutze diese Seite, wenn du XTend in eine Produktshell, ein Micro Frontend, eine CMS-Seite oder eine RMT Surface integrierst. Der Fokus liegt auf der öffentlichen Oberfläche und nicht auf internen Details; externe Teams können die Hinweise deshalb direkt als Integrationsbasis verwenden.

## Einsatz

Setze `x-drawer` ein, wenn du das Verhalten aus dem Profil `overlay, routing` brauchst und eine lokale Web Component mit XTend Theming, Accessibility und Scheduling-Konventionen verwenden möchtest. Das passt besonders gut, wenn der Host framework-neutral bleiben, Komponenten lokal laden und CDN-Abhängigkeiten vermeiden soll.

Drittanbieter sollten zuerst die dokumentierten Attribute, Slots, Events und Methoden verwenden. Wrapper sind möglich, sollten die öffentliche API aber durchreichen und nicht in den Shadow DOM greifen.

## Nicht einsetzen, wenn

Vermeide `x-drawer`, wenn du Verhalten brauchst, das nicht durch die dokumentierte API abgedeckt ist, oder wenn dein Host `xtend-loader.js` und `components/manifest.json` nicht laden kann. Verlasse dich nicht auf private Klassennamen, erzeugte interne Knoten oder nicht gelistete State-Keys. Für Designvarianten sind Tokens, CSS Parts oder Slots stabiler als ein Fork der Laufzeitdatei.

## Laden und registrieren

Lade den XTend Loader einmal pro Seite. Der Loader liest das lokale Manifest und löst `x-drawer` auf `./xdrawer.js` auf. Die Manifest-URL sollte same-origin bleiben, sofern deine Sicherheitsrichtlinie keine andere Quelle erlaubt.

```html
<script type="module" src="/xtend-loader.js" data-manifest="/components/manifest.json"></script>
<x-drawer id="demo-xdrawer"
  open
  placement="end"
  modal
  label="Demo">
  <button slot="trigger" type="button">Open</button>
  <p>Projected content</p>
</x-drawer>
```

## Beispiele

Das Integrationsbeispiel zeigt das Host-Muster: Element abfragen, das erste öffentliche Event abonnieren, sofern eines existiert, und eine öffentliche Methode erst nach dem Upgrade aufrufen. So bleiben Hydration und RMT-Materialisierung nachvollziehbar.

```js
const component = document.querySelector('x-drawer');
component.addEventListener('drawer-opened', (event) => {
  console.log('drawer-opened', event.detail);
});
if ('toggle' in component) {
  component.toggle();
}
```

Für produktive Oberflächen sollten IDs stabil bleiben, wenn State-Keys oder Diagnoseeinträge `<id>` enthalten. Stabile IDs machen Ereignisprotokolle, RMT Schedules und Browser-Tests zwischen Deployments vergleichbar.

## API-Referenz

Attribute:
- `open`
- `placement`
- `modal`
- `label`
- `route-aware`

Events:
- `drawer-opened`
- `drawer-closed`
- `drawer-route-selected`

Methoden:
- `toggle()`
- `snapshot()`

Slots:
- `trigger`
- `header`
- `default`
- `footer`

CSS Parts:
- `trigger`
- `backdrop`
- `overlay`
- `root`
- `surface`
- `overlay-surface`
- `header`
- `close`
- `control`
- `close-icon`
- `icon`
- `content`
- `footer`
- `status`

CSS Custom Properties:
- `--xtend-overlay-surface`
- `--xtend-surface`
- `--section-bg`
- `--xtend-overlay-text`
- `--xtend-text`
- `--text-color`
- `--xtend-overlay-border-color`
- `--xtend-border-color`
- `--border-color`
- `--xtend-overlay-elevation`
- `--xtend-shadow-overlay`
- `--xtend-overlay-backdrop`
- `--xtend-overlay-bg`
- `--xtend-overlay-focus-ring`
- `--xtend-focus-color`
- `--xtend-color-primary`

## Integrationshinweise

- UX-Profil: `xtend.component.overlay-interaction-ux-profile.v1`.
- State-Key: `xdrawer-open-<id>`.
- RMT contract: `xtend.rmt.component-contract.v1`.
- Performance profile: `xtend.performance.component-profile.v1`.
- RMT schedules: `component.visible.mount`, `component.lazy.hydrate`, `route.visible.render`, `overlay.drawer.transition`, `diagnostics.snapshot`.
- Theme und Tokens: `--drawer-bg-dark`, `--drawer-close-size`, `inert`, `openDrawer()`, `closeDrawer()`.

RMT Hosts sollten die Komponente als Custom-Element-Grenze behandeln: Attribute werden als Component Props gesetzt, DOM-Events werden an Commands gebunden, und Scheduling-Metadaten bleiben außerhalb der Komponente. Reine HTML-Hosts verwenden dieselben Attribute und Events ohne RMT Compiler.

Theming sollte zuerst über XTend Design Tokens laufen. CSS Parts sind für gezieltes Skinning freigegebener Controls gedacht, während CSS Custom Properties breitere Anpassungen an Farbe, Abstand, Radius und Bewegung abdecken. Accessibility-Hooks wie Labels, Live-Regionen und Fokusverhalten sollten beim Komponieren erhalten bleiben.

Die Tab-Reihenfolge umfasst Controls in zugewiesenen Slots und offenen Shadow Roots. Versteckte, inaktive und deaktivierte Controls werden ausgelassen; Tab und Shift-Tab bleiben innerhalb der geöffneten modalen Oberfläche.

## Fehlerbehebung

- Wenn `x-drawer` nicht upgradet, prüfe, ob `xtend-loader.js` geladen wurde und `components/manifest.json` `x-drawer` enthält.
- Wenn Events fehlen, lausche erst nach `customElements.whenDefined('x-drawer')` und prüfe, ob die Interaktion deaktiviert oder durch Validierung blockiert ist.
- Wenn Styling nicht greift, nutze dokumentierte CSS Variablen und Parts; Shadow-DOM-Interna sind absichtlich nicht stabil.
- Wenn ein RMT Host veralteten Zustand rendert, prüfe zuerst State-Key und Schedule Records aus dieser Seite.

## Nächste Schritte

- [Komponenten-Entwicklung](../components.md)
- [Public Component Types](../public-component-types.md)
- [RMT Component Primitives](../rmt-vnext-component-primitives.md)


## Native RMTX-Integration (Profil 8)

`x-drawer` hat im verwalteten Katalog die Rolle **ui**. Werte und Events bleiben an den tatsächlichen Surfacebesitzer und dessen Generation gebunden.

| Bereich | Zugelassene Member |
| --- | --- |
| Attribute | `placement`, `label`, `open`, `modal`, `route-aware` |
| Properties | `open` |
| Events | `drawer-opened`, `drawer-closed`, `drawer-route-selected` |
| Commands | `openDrawer`, `closeDrawer`, `toggle`, `snapshot` |
| Slots | `default`, `trigger`, `header`, `footer` |
| Hostfähigkeiten | `component.snapshot`, `overlay.acquire` |

Ausschnitt innerhalb einer `RMT.View` mit einem tatsächlichen verwalteten Host:

```rmtx-fragment
<RMT.Component tag="x-drawer" ref="view" attributes={{ placement: 'right', label: 'Settings' }} properties={{ open: false }} />
```

Kontrollierte Felder: `open`. Weitere Anforderungen und ein vollständiges Beispiel stehen unter [native RMTX-Komponenten](../rmtx-native-components.md).
